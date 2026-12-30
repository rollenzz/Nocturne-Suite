import test from 'node:test';
import assert from 'node:assert/strict';
import { setChatAllowed } from '../modules/scope.js';
import { clearPhotoTurn, preparePhoto, finishPhoto, recoverPhoto, initPhotoDelivery } from '../modules/photos.js';

function setup() {
    clearPhotoTurn();
    globalThis.document = { getElementById: id => id === 'iig_enabled' ? {} : null };
    const c = {
        extensionSettings: { inline_image_gen: { enabled: true, apiType: 'electronhub', apiKey: 'test', model: 'flux-1-kontext-pro' } },
        characterId: 0, characters: [{ avatar: 'character.png' }], chatId: 'one', mainApi: 'openai',
        chat: [{ is_user: true, mes: 'Привет' }], saveSettingsDebounced() {}, saveChat() {}, updateMessageBlock() {},
    };
    setChatAllowed(c, true);
    Object.assign(c.extensionSettings.nocturne_suite, {
        theme: { cards: { 'character.png': { photos: true } } },
        photoPortraits: { 'character.png': 'data:image/png;base64,FACE' },
    });
    return c;
}

function prepare(c, state='ordinary', type='normal') {
    const data = { type, messages: [{ role: 'system', content: 'preset' }, { role: 'user', content: 'message' }] };
    preparePhoto(c, data, { state });
    return data.messages.length === 3;
}

function receive(c, kind) {
    const body = 'Подпись\n[PHONE_PHOTO:' + kind + '] Outside the window';
    const m = { mes: body, is_user: false, send_date: 'today', swipe_id: 0, swipes: [body], extra: {}, swipe_info: [{ extra: {} }] };
    c.chat.push(m);
    return m;
}

for (const kind of ['selfie', 'scene']) {
    test('delivers ' + kind + ' once with the intended references', async () => {
        const c = setup();
        assert.ok(prepare(c, kind === 'scene' ? 'opener' : 'ordinary'));
        const m = receive(c, kind);
        let calls = 0;
        const backend = async () => ({
            provider: { async generate({ prompt, references }) {
                calls++;
                assert.match(prompt, /Outside the window/);
                assert.match(prompt, /handheld iPhone/);
                assert.match(prompt, kind === 'selfie' ? /Front-facing.*arm’s length/ : /Rear iPhone camera/);
                assert.deepEqual(references, kind === 'selfie' ? ['FACE'] : []);
                return 'image';
            } },
            save: async () => ({ persistedSrc: '/user/images/test.png' }),
        });
        await finishPhoto(() => c, 1, 'normal', backend);
        await finishPhoto(() => c, 1, 'normal', backend);
        assert.equal(m.mes, 'Подпись');
        assert.equal(m.swipes[0], m.mes);
        assert.equal(m.extra.media[0].url, '/user/images/test.png');
        assert.deepEqual(m.swipe_info[0].extra.media, m.extra.media);
        assert.equal(calls, 1);
        assert.equal(c.extensionSettings.nocturne_suite.photoUsage.count, 1);
        assert.ok(prepare(c));
    });
}

test('honours opt-in, provider configuration, budget and generation type', () => {
    const c = setup(), settings = c.extensionSettings;
    for (const mode of ['swipe','quiet']) assert.equal(prepare(c,'ordinary',mode), false);
    assert.equal(prepare(c,'unverified'), false);
    settings.nocturne_suite.photoLimit = 0;
    assert.equal(prepare(c), false);
    settings.nocturne_suite.photoLimit = 5;
    settings.nocturne_suite.theme.cards['character.png'].photos = false;
    assert.equal(prepare(c), false);
    settings.nocturne_suite.theme.cards['character.png'].photos = true;
    settings.inline_image_gen.enabled = false;
    assert.equal(prepare(c), false);
});

test('a later swipe does not inherit the attachment or trigger another request', async () => {
    const c = setup();
    assert.ok(prepare(c));
    const m = receive(c,'selfie');
    let resolve, started;
    const spending = new Promise(r => { started = r; });
    const result = finishPhoto(() => c,1,'normal',async () => ({
        provider: { generate() { started(); return new Promise(r => { resolve = r; }); } },
        save: async () => ({ persistedSrc: '/picture.png' }),
    }));
    await spending;
    m.swipe_id = 1; m.extra = {}; m.swipe_info.push({ extra: {} });
    resolve('image');
    await result;
    assert.equal(m.extra.media, undefined);
    assert.equal(m.swipe_info[0].extra.media[0].url, '/picture.png');
});

test('a failed provider attempt keeps the caption and consumes one request', async () => {
    const c = setup();
    assert.ok(prepare(c));
    const m = receive(c,'selfie');
    await finishPhoto(() => c,1,'normal',async () => ({
        provider: { generate() { throw Error('offline'); } }, save() {},
    }));
    assert.equal(m.mes, 'Подпись');
    assert.equal(m.extra.media, undefined);
    assert.equal(c.extensionSettings.nocturne_suite.photoUsage.count, 1);
});

function queuedScene(c) {
    const m = receive(c, 'scene');
    m.mes = 'Посмотри.\r\n\r\n[PHONE_PHOTO:scene окно мастерской в вечернем свете]';
    m.swipes[0] = m.mes;
    m.extra.display_text = m.mes;
    return m;
}

for (const recovery of [false, true]) {
    test(recovery ? 'recovers a saved inline description once' : 'a fresh inline description produces an attachment', async () => {
        const c = setup();
        if (!recovery) assert.ok(prepare(c));
        const m = queuedScene(c);
        let calls = 0;
        const backend = async () => ({
            provider: { generate({prompt, references}) {
                calls++;
                assert.match(prompt, /окно мастерской в вечернем свете$/u);
                assert.deepEqual(references, []);
                return 'generated';
            } },
            save: async () => ({ persistedSrc: '/scene.png' }),
        });
        const job = recovery ? recoverPhoto(() => c,backend) : finishPhoto(() => c,1,'normal',backend);
        assert.equal(recoverPhoto(() => c,backend), undefined);
        await job;
        assert.equal(m.extra.media[0].url, '/scene.png');
        assert.equal(m.swipe_info[0].extra.media[0].url, '/scene.png');
        assert.equal(m.mes, 'Посмотри.');
        assert.equal(m.extra.display_text, m.mes);
        assert.equal(m.swipes[0], m.mes);
        assert.equal(recoverPhoto(() => c,backend), undefined);
        assert.equal(calls, 1);
    });
}

test('opening history does not spend quota and recovery is scoped to the selected latest reply', () => {
    const c = setup(), m = queuedScene(c), context = () => c;
    assert.equal(c.extensionSettings.nocturne_suite.photoUsage, undefined);
    m.is_user = true;
    assert.equal(recoverPhoto(context), undefined);
    m.is_user = false;
    c.extensionSettings.nocturne_suite.photoLimit = 0;
    assert.equal(recoverPhoto(context), undefined);
    c.extensionSettings.nocturne_suite.photoLimit = 5;
    c.chat.push({ mes:'Новая реплика', is_user:false });
    assert.equal(recoverPhoto(context), undefined);
    assert.equal(c.extensionSettings.nocturne_suite.photoUsage, undefined);
    assert.match(m.mes, /PHONE_PHOTO/);
});

test('a newly generated swipe can deliver the first photo exactly once per reply variant', async () => {
    const c = setup();
    const m = receive(c,'scene');
    m.mes = m.swipes[0] = 'Первый вариант';
    m.swipe_id = 1;
    assert.ok(prepare(c,'ordinary','swipe'));
    m.mes = 'Вот.\n[PHONE_PHOTO:scene окно мастерской]';
    m.swipes.push(m.mes); m.swipe_info.push({extra:{}});
    let calls = 0;
    const backend = async () => ({
        provider: { generate() { calls++; return 'pixels'; } },
        save: async () => ({persistedSrc:'/one.png'}),
    });
    await finishPhoto(() => c,1,'swipe',backend);
    assert.equal(m.extra.media[0].url, '/one.png');
    assert.equal(m.swipe_info[1].extra.media[0].url, '/one.png');
    assert.equal(m.swipe_info[0].extra.media, undefined);
    // Tavern may delete the whole reply before a regenerate request.
    c.chat.pop();
    assert.ok(prepare(c,'ordinary','regenerate'));
    const next=receive(c,'selfie');
    next.gen_started='again';
    await finishPhoto(() => c,1,'normal',backend);
    assert.equal(calls,2);
    assert.equal(next.mes,'Подпись');
});

test('a written directive is honoured on a swipe even without a preparation ticket', async () => {
    const c = setup();
    const m = receive(c,'scene');
    let calls=0;
    await finishPhoto(()=>c,1,'swipe',async()=>({provider:{generate(){calls++;return 'pixels';}},save:async()=>({persistedSrc:'/two.png'})}));
    assert.equal(calls,1);
    assert.equal(m.mes,'Подпись');
});

test('an exhausted limit hides the directive and says why', async () => {
    const c = setup();
    c.extensionSettings.nocturne_suite.photoLimit=0;
    const m = receive(c,'scene');
    const warnings=[];
    globalThis.toastr={warning:text=>warnings.push(text),info(){}};
    let calls=0;
    await finishPhoto(()=>c,1,'normal',async()=>{calls++;});
    delete globalThis.toastr;
    assert.equal(calls,0);
    assert.equal(m.mes,'Подпись');
    assert.match(warnings[0],/лимит/u);
});

test('regeneration may be reported as a normal received message by Tavern', async () => {
    const c=setup();
    assert.ok(prepare(c,'ordinary','regenerate'));
    const m=receive(c,'selfie');
    await finishPhoto(() => c,1,'normal',async () => ({
        provider:{generate:async()=> 'pixels'},save:async()=>({persistedSrc:'/regenerated.png'}),
    }));
    assert.equal(m.extra.media[0].url,'/regenerated.png');
});

test('an HTTP error remains legible after a captioned photo fails', async () => {
    const c=setup();
    assert.ok(prepare(c));
    const m=receive(c,'scene');
    await finishPhoto(() => c,1,'normal',async () => ({
        provider:{ generate(){throw Object.assign(Error('sensitive response body'),{status:403});} },save(){},
    }));
    assert.match(m.extra.nocturne_photo.error,/HTTP 403/u);
    assert.doesNotMatch(m.extra.nocturne_photo.error,/sensitive/u);
    assert.equal(m.swipe_info[0].extra.nocturne_photo.error,m.extra.nocturne_photo.error);
});

test('on opening the chat, recover selected swipe six with an untyped description once', async () => {
    const c=setup(), m=queuedScene(c);
    const body='Держи.\n[PHONE_PHOTO:вид на вечерний двор, фонарь у окна]';
    m.swipes=Array(5).fill('Другой ответ').concat(body);
    m.swipe_info=m.swipes.map(()=>({extra:{}}));
    m.mes=body; m.swipe_id=5; m.extra={};
    const handlers=new Map();
    let calls=0, saved=0, done;
    const completion=new Promise(r=>{done=r;});
    c.saveChat=async()=>{saved++;if(m.extra.media)done();};
    const backend=async()=>({
        provider:{generate({references,prompt}){
            calls++;
            assert.ok(saved>0);
            assert.deepEqual(references,[]);
            assert.match(prompt,/фонарь у окна$/u);
            return 'pixels';
        }},save:async()=>({persistedSrc:'/six.png'}),
    });
    initPhotoDelivery((event,fn)=>handlers.set(event,fn),()=>c,backend);
    handlers.get('APP_READY')(); handlers.get('CHAT_CHANGED')();
    await completion;
    handlers.get('CHAT_CHANGED')();
    assert.equal(calls,1);
    assert.equal(m.swipe_info[5].extra.media[0].url,'/six.png');
    assert.ok(m.swipe_info.slice(0,5).every(v=>!v.extra.media));
    assert.equal(m.swipes[5],'Держи.');
    assert.equal(c.extensionSettings.nocturne_suite.photoUsage.count,1);
});

test('a completed swipe can send a bare scene directive even without a preparation ticket',async()=>{
    const c=setup(),m=queuedScene(c);
    m.mes=m.swipes[0]='[PHONE_PHOTO:лампа у окна]';
    await finishPhoto(()=>c,1,'swipe',async()=>({
        provider:{generate:()=> 'pixels'},save:async()=>({persistedSrc:'/lamp.png'}),
    }));
    assert.equal(m.extra.media[0].url,'/lamp.png');
    assert.equal(m.mes,'📷');
});

test('loading a chat does not interpret ordinary text, pasted user commands or empty kinds as photos',()=>{
    const c=setup(),m=queuedScene(c);
    for(const body of ['Он сказал: [PHONE_PHOTO:вид из окна]','[PHONE_PHOTO:selfie]','[PHONE_PHOTO:scene]','[PHONE_PHOTO:лампа]\nпозже']){
        m.mes=body; assert.equal(recoverPhoto(()=>c),undefined);
    }
    m.mes='[PHONE_PHOTO:вид из окна]'; m.is_user=true;
    assert.equal(recoverPhoto(()=>c),undefined);
    assert.equal(c.extensionSettings.nocturne_suite.photoUsage,undefined);
});

test('a rejected photo consumes one attempt and allows a fresh incoming request', async()=>{
    const c=setup();
    assert.ok(prepare(c));
    receive(c,'scene');
    await finishPhoto(()=>c,1,'normal',async()=>({
        provider:{generate(){throw Object.assign(Error('bad request'),{status:400,photoDetail:'Invalid size'});}},save(){},
    }));
    assert.match(c.chat[1].extra.nocturne_photo.error,/Invalid size/);
    assert.equal(recoverPhoto(()=>c),undefined);
    c.chat.push({is_user:true,mes:'Ещё одно фото'});
    assert.ok(prepare(c));
    assert.equal(c.extensionSettings.nocturne_suite.photoUsage.count,1);
});

test('direct photo request triggers delivery when the chat model omits the directive',async()=>{
 const c=setup();c.chat[0].mes='Обновил приложение? Можешь мне фото чего-нибудь отправить?';
 const m=receive(c,'scene');m.mes=m.swipes[0]='Прикрепить не могу.';
 let calls=0;
 await finishPhoto(()=>c,1,'normal',async()=>({provider:{generate({prompt}){
  calls++;assert.doesNotMatch(prompt,/PHONE_PHOTO|приложение/u);return 'pixels';
 }},save:async()=>({persistedSrc:'/received.png'})}));
 assert.equal(calls,1);assert.equal(m.extra.media[0].url,'/received.png');
 assert.equal(c.extensionSettings.nocturne_suite.photoDelivered.count,1);
});
test('a refusal to receive photos does not spend a generation on a bare caption',async()=>{
 const c=setup();c.chat[0].mes='Не присылай мне фото';
 const m=receive(c,'scene');m.mes='Вот фото';
 let calls=0;await finishPhoto(()=>c,1,'normal',async()=>{calls++;});
 assert.equal(calls,0);
});

test('returning to the original chat recovers the paid result without another provider call',async()=>{
 const c=setup(),other={...c,chatId:'other',chat:[]};let current=c;
 const handlers=new Map();
 initPhotoDelivery((name,fn)=>handlers.set(name,fn),()=>current);
 assert.ok(prepare(c));const m=receive(c,'scene');let calls=0;
 const source='data:image/png;base64,cGl4ZWxz';
 await finishPhoto(()=>current,1,'normal',async()=>({provider:{generate(){
  calls++;current=other;return source;
 }},save(){throw Error('wrong chat');}}));
 assert.equal(m.extra.media,undefined);
 current=c;handlers.get('CHAT_CHANGED')();
 await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(m.extra.media[0].url,source);
 assert.equal(calls,1);
});

test('Naistera sends the stored portrait with its data URL when a polite request gets a refusal',async()=>{
 const {planNaisteraPhoto}=await import('../modules/photos.js');
 const c=setup(),s=c.extensionSettings.inline_image_gen;
 Object.assign(s,{apiType:'naistera',naisteraModel:'test-image',model:''});
 c.chat[0].mes='Можешь, пожалуйста, попробовать отправить мне селфи?';
 const m=receive(c,'scene');m.mes=m.swipes[0]='Не получается.';
 const requests=[];
 const provider={modelCatalog:new Map([['test-image',{}]]),supportsReferences:()=>true,generate(input){requests.push(input);return 'pixels';}};
 await finishPhoto(()=>c,1,'normal',async()=>({plan:face=>planNaisteraPhoto(provider,s,face),save:async()=>({persistedSrc:'/received.png'})}));
 assert.equal(requests.length,1);assert.deepEqual(requests[0].references,['data:image/png;base64,FACE']);
 assert.equal(requests[0].options.characterDescriptionPromptBlock,'');assert.equal(m.extra.media[0].url,'/received.png');
 assert.doesNotMatch(m.mes,/получается/);
 provider.supportsReferences=()=>false;
 await assert.rejects(planNaisteraPhoto(provider,s,true),e=>!!e.photoDetail);
});
