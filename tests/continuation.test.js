import test from 'node:test';
import assert from 'node:assert/strict';
import {beginContinuation,applyContinuation,finalizeContinuation,verifyContinuation,clearContinuation,continuationPrompt,REQUEST,SWIPE_REQUEST,followupDiagnostic} from '../modules/continuation.js';
import {setChatAllowed} from '../modules/scope.js';
import {buildStickerPrompt} from '../modules/sticker-core.js';
const user={is_user:true,mes:'hello'},bot={is_user:false,mes:'hello'};
const context=()=>{const c={saveSettingsDebounced(){},chat:[user,bot],chatId:'one',mainApi:'openai',characterId:0,characters:[{avatar:'s.png'}],extensionSettings:{nocturne_suite:{time:{characters:['s.png']}}},extensionPrompts:{other:1}};setChatAllowed(c,true);return c;};
test('normal empty send appends exactly one final user-role message without changing history',()=>{
 const ctx=context(),history=JSON.stringify(ctx.chat);
 assert.equal(beginContinuation(ctx,'normal',{},false,''),true);
 assert.equal(applyContinuation(ctx,'normal',[...ctx.chat]),true);
 const data={prompt:[{role:'assistant',content:'hello'}]};
 assert.equal(finalizeContinuation(ctx,data),true);
 assert.equal(data.prompt.at(-1).role,'user');assert.ok(data.prompt.at(-1).content.startsWith(REQUEST));
 assert.equal(finalizeContinuation(ctx,data),false);
 assert.equal(data.prompt.length,2);
 assert.equal(verifyContinuation(ctx,{messages:data.prompt}),true);
 assert.equal(JSON.stringify(ctx.chat),history);
 assert.deepEqual(ctx.extensionPrompts,{other:1});
 clearContinuation(ctx);
});
test('other generation types, dry runs, automatic requests and nonempty input do not arm',()=>{
 const ctx=context();
 for(const type of ['swipe','regenerate','quiet','continue','impersonate'])assert.equal(beginContinuation(ctx,type),false);
 assert.equal(beginContinuation(ctx,'normal',{},true,''),false);
 assert.equal(beginContinuation(ctx,'normal',{automatic_trigger:true}),false);
 assert.equal(beginContinuation(ctx,'normal',{},false,'actual text'),false);
});
test('a newly sent user message and chat switch invalidate the job',()=>{
 const ctx=context();
 assert.equal(beginContinuation(ctx,'normal'),true);
 ctx.chat.push(user);
 assert.equal(applyContinuation(ctx,'normal',ctx.chat),false);
 ctx.chat.pop();
 assert.equal(beginContinuation(ctx,'normal'),true);
 assert.equal(applyContinuation(ctx,'normal',ctx.chat),true);
 ctx.chatId='two';
 assert.equal(finalizeContinuation(ctx,{prompt:[]}),false);
});
test('preview does not consume job, unbound character is excluded, mismatch is diagnosed',()=>{
 const ctx=context();
 beginContinuation(ctx,'normal');applyContinuation(ctx,'normal',ctx.chat);
 assert.equal(finalizeContinuation(ctx,{prompt:[]},true),false);
 assert.equal(finalizeContinuation(ctx,{prompt:[]}),true);
 assert.equal(verifyContinuation(ctx,{messages:[{role:'assistant'}]}),false);
 assert.match(followupDiagnostic(),/не подтверждён/);
 ctx.characters[0].avatar='other.png';
 assert.equal(beginContinuation(ctx,'normal'),false);
});
test('no continuation after a user turn or a system message',()=>{
 assert.equal(continuationPrompt([bot,user],'normal'),'');
 assert.equal(continuationPrompt([bot,{...bot,is_system:true}],'normal'),'');
});
test('sticker prompt requires final standalone line',()=>{assert.match(buildStickerPrompt(new Set(['happy'])),/с новой строки/);assert.match(buildStickerPrompt(new Set(['happy'])),/После маркера не пиши ничего/);});

test('swiping a follow-up restores the hidden user turn without modifying chat',()=>{
 const ctx=context(),followup={is_user:false,mes:'how are you?'};
 ctx.chat.push(followup);const history=JSON.stringify(ctx.chat);
 assert.equal(beginContinuation(ctx,'swipe'),true);
 // ST excludes the swipe target from coreChat.
 const core=ctx.chat.slice(0,-1).map((m,index)=>({...m,index}));
 assert.equal(applyContinuation(ctx,'swipe',core),true);
 const data={prompt:[{role:'assistant',content:'hello'}]};
 assert.equal(finalizeContinuation(ctx,data),true);
 assert.equal(data.prompt.at(-1).role,'user');assert.ok(data.prompt.at(-1).content.startsWith(SWIPE_REQUEST));
 assert.equal(finalizeContinuation(ctx,data),false);
 assert.equal(verifyContinuation(ctx,{messages:data.prompt}),true);
 assert.match(followupDiagnostic(),/Свайп продолжения: подтверждён/);
 assert.equal(JSON.stringify(ctx.chat),history);
 clearContinuation(ctx);
 // The next swipe reconstructs its context independently, even after reload.
 assert.equal(beginContinuation(ctx,'swipe'),true);
 assert.equal(applyContinuation(ctx,'swipe',core),true);
 assert.equal(finalizeContinuation(ctx,{prompt:[]}),true);
});
test('ordinary swipes, initial greeting and changed context are excluded',()=>{
 const ctx=context();
 assert.equal(beginContinuation(ctx,'swipe'),false);
 ctx.chat=[bot];assert.equal(beginContinuation(ctx,'swipe'),false);
 ctx.chat=[user,bot,{is_user:false,mes:'new'}];
 assert.equal(beginContinuation(ctx,'swipe'),true);
 assert.equal(applyContinuation(ctx,'swipe',ctx.chat.map((m,index)=>({...m,index}))),false);
 assert.equal(finalizeContinuation(ctx,{prompt:[]}),false);
});

test('follow-ups preserve emotional continuity while avoiding paraphrase',()=>{
 for(const prompt of [REQUEST,SWIPE_REQUEST]){
  assert.match(prompt,/сохрани этот тон и развей тот же момент/);
  assert.match(prompt,/Не перескакивай на случайную бытовую историю/);
  assert.match(prompt,/если тема естественно исчерпана/);
  assert.match(prompt,/Не перефразируй уже отправленный ответ/);
  assert.match(prompt,/не вынуждай её отвечать или оставаться в чате/);
  assert.match(prompt,/Не превращай нежность в совет или прощание/);
 }
 const ctx=context();ctx.chat.push({is_user:false,mes:'follow-up',swipe_id:2});
 assert.equal(beginContinuation(ctx,'swipe'),true);
 assert.equal(applyContinuation(ctx,'swipe',ctx.chat.slice(0,-1)),true);
 const data={prompt:[]};
 assert.equal(finalizeContinuation(ctx,data),true);
 assert.ok(data.prompt.at(-1).content.includes('"Отклонённые черновики":["follow-up"]'));
 assert.equal(verifyContinuation(ctx,{messages:data.prompt}),true);
});

function simulate(ctx,mode){
 const before=JSON.stringify(ctx.chat);
 assert.ok(beginContinuation(ctx,mode));
 const core=ctx.chat.filter(x=>!x.is_system);
 if(mode==='swipe')core.pop();
 assert.ok(applyContinuation(ctx,mode,core));
 const data={prompt:[]};
 assert.ok(finalizeContinuation(ctx,data));
 assert.ok(verifyContinuation(ctx,{messages:data.prompt}));
 assert.equal(JSON.stringify(ctx.chat),before);
 return JSON.parse(data.prompt.at(-1).content.split('\n').find(x=>x.startsWith('{')));
}
test('empty send anchors the delivered replies and ignores their unused alternatives',()=>{
 const ctx=context();
 ctx.chat=[{is_user:true,mes:'Есть минутка?'},{is_user:false,mes:'Да',swipes:['Да','secret']},{is_user:false,mes:'Слушаю'}];
 assert.deepEqual(simulate(ctx,'normal'),{'Уже отвечено':'Есть минутка?','Ты уже отправил':['Да','Слушаю']});
});
test('swipe candidates are distinct, bounded and isolated from the next chat',()=>{
 const ctx=context();
 const row={is_user:false,mes:'...',swipes:['a','b','c','d','e','f','f','<think>hidden</think>g'],swipe_id:8};
 ctx.chat.push(row);
 const first=simulate(ctx,'swipe');
 assert.deepEqual(first['Отклонённые черновики'],['c','d','e','f','g']);
 assert.deepEqual(first['Ты уже отправил'],['hello']);
 assert.match(followupDiagnostic(),/черновиков: 5/);
 row.swipe_id+=3;row.swipes.push('h','i','j');
 assert.notDeepEqual(first,simulate(ctx,'swipe'));
 const fresh=context();fresh.chatId='new';setChatAllowed(fresh,true);
 assert.equal(simulate(fresh,'normal')['Отклонённые черновики'],undefined);
});
test('no previous user after greeting, no hidden chat rows or reasoning metadata',()=>{
 const ctx=context();
 ctx.chat=[{is_user:true,is_system:true,mes:'hidden'},{...bot,extra:{reasoning:'hidden'}}];
 assert.deepEqual(simulate(ctx,'normal'),{'Уже отвечено':'','Ты уже отправил':['hello']});
});
