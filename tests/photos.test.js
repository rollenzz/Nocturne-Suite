import test from 'node:test';
import assert from 'node:assert/strict';
import { setChatAllowed } from '../modules/scope.js';
import { clearPhotoTurn, preparePhoto, finishPhoto } from '../modules/photos.js';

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
        assert.equal(prepare(c), false);
    });
}

test('honours opt-in, provider configuration, budget and generation type', () => {
    const c = setup(), settings = c.extensionSettings;
    for (const mode of ['regenerate','swipe','quiet']) assert.equal(prepare(c,'ordinary',mode), false);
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
