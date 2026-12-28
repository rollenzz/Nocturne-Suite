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

test('service turns state facts without directing tone',()=>{
 for(const prompt of [REQUEST,SWIPE_REQUEST]){
  assert.match(prompt,/ничего не написала/);
  assert.doesNotMatch(prompt,/настроение|без вопроса|пропусти/);
 }
 assert.ok(REQUEST.startsWith('[NOCTURNE:FOLLOWUP]'));
 assert.ok(SWIPE_REQUEST.startsWith('[NOCTURNE:RESWIPE]'));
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
 return data.prompt.at(-1).content;
}
test('empty send anchors the delivered replies and ignores their unused alternatives',()=>{
 const ctx=context();
 ctx.chat=[{is_user:true,mes:'Есть минутка?'},{is_user:false,mes:'Да',swipes:['Да','secret']},{is_user:false,mes:'Слушаю'}];
 assert.ok(simulate(ctx,'normal').startsWith(REQUEST));
});
test('swipe candidates are distinct, bounded and isolated from the next chat',()=>{
 const ctx=context();
 const row={is_user:false,mes:'...',swipes:['a','b','c','d','e','f','f','<think>hidden</think>g'],swipe_id:8};
 ctx.chat.push(row);
 const first=simulate(ctx,'swipe');
 assert.ok(!first.includes('hidden'));
 assert.ok(!first.includes('hello'));
 assert.match(followupDiagnostic(),/черновиков: 5/);
 row.swipe_id+=3;row.swipes.push('h','i','j');
 assert.doesNotMatch(simulate(ctx,'swipe'),/hidden/);
 const fresh=context();fresh.chatId='new';setChatAllowed(fresh,true);
 assert.ok(simulate(fresh,'normal').startsWith(REQUEST));
});
test('no previous user after greeting, no hidden chat rows or reasoning metadata',()=>{
 const ctx=context();
 ctx.chat=[{is_user:true,is_system:true,mes:'hidden'},{...bot,extra:{reasoning:'hidden'}}];
 assert.ok(simulate(ctx,'normal').startsWith(REQUEST));
});


test('regenerate snapshots the discarded second turn before ST removes it',()=>{
 const ctx=context();
 ctx.chat=[{...user,mes:'Закрытый вопрос?'},{...bot,mes:'Уже ответил'},{...bot,mes:'Отменённый вариант',swipes:['Первый вариант','Отменённый вариант']}];
 assert.ok(beginContinuation(ctx,'regenerate'));
 ctx.chat.pop(); // ST removal after GENERATION_STARTED, before the interceptor
 const before=JSON.stringify(ctx.chat);
 assert.ok(applyContinuation(ctx,'regenerate',ctx.chat.map((m,index)=>({...m,index}))));
 const data={prompt:[{role:'assistant',content:'Уже ответил'}]};
 assert.ok(finalizeContinuation(ctx,data));
 const content=data.prompt.at(-1).content;
 assert.ok(content.startsWith(SWIPE_REQUEST));
 assert.doesNotMatch(content,/Закрытый вопрос|Уже ответил|Отменённый вариант|Первый вариант/);
 assert.ok(verifyContinuation(ctx,{messages:data.prompt}));
 assert.equal(JSON.stringify(ctx.chat),before);
 clearContinuation(ctx,'ended');
 assert.match(followupDiagnostic(),/Перегенерация продолжения: подтверждён/);
});
test('regenerate requires exactly the expected removal, with a matching remaining tail',()=>{
 for(const action of ['none','replace','switch']){
  const ctx=context();ctx.chat.push({...bot,mes:'discard'});
  assert.ok(beginContinuation(ctx,'regenerate'));
  if(action!=='none')ctx.chat.pop();
  if(action==='replace')ctx.chat[1]={...bot};
  if(action==='switch')ctx.chatId='other';
  assert.equal(applyContinuation(ctx,'regenerate',ctx.chat),false);
  assert.equal(finalizeContinuation(ctx,{prompt:[]}),false);
  assert.match(followupDiagnostic(),/изменился чат/);
 }
});
test('clock binding does not govern conversation turns, chat opt-in still does',()=>{
 const ctx=context();
 ctx.extensionSettings.nocturne_suite.time.characters=[];
 simulate(ctx,'normal');
 delete ctx.extensionSettings.nocturne_suite.time;
 ctx.chat.push({...bot,mes:'draft'});
 simulate(ctx,'swipe');
 setChatAllowed(ctx,false);
 assert.equal(beginContinuation(ctx,'swipe'),false);
 assert.match(followupDiagnostic(),/выключен/);
});
test('diagnostics survive completion but not a skip, stop or context reset',()=>{
 const ctx=context();simulate(ctx,'normal');
 clearContinuation(ctx,'ended');
 assert.match(followupDiagnostic(),/подтверждён/);
 assert.equal(beginContinuation(ctx,'normal',{},false,'text'),false);
 assert.match(followupDiagnostic(),/обычный ответ/);
 assert.ok(beginContinuation(ctx,'normal'));
 clearContinuation(ctx,'stopped');
 assert.match(followupDiagnostic(),/остановлена/);
 simulate(ctx,'normal');clearContinuation(ctx);
 assert.match(followupDiagnostic(),/ещё не проверялось/);
 assert.ok(beginContinuation(ctx,'normal'));
 clearContinuation(ctx,'ended');
 assert.match(followupDiagnostic(),/без проверки/);
});

test('third variant uses local features without replaying delivered or rejected text',()=>{
 const ctx=context();
 const anchor='Одобряю. До поезда ещё полчаса.';
 ctx.chat=[{...user,mes:'Поеду вечером'},{...bot,mes:anchor},{...bot,swipe_id:2,mes:'...',swipes:['Одобряю. До поезда ещё много времени','Хороший выбор. Возьмёшь книгу?']}];
 const content=simulate(ctx,'swipe');
 assert.doesNotMatch(content,/поезд|Одобряю|книгу|вечером/i);
 assert.doesNotMatch(content,/начинались одинаково/);
 assert.match(followupDiagnostic(),/черновиков: 2/);
 assert.match(followupDiagnostic(),/роль assistant отсутствует/);
});
test('diagnostic verifies content parts, distinguishes mismatch, never prints private text',()=>{
 for(const text of ['private','different']){
  const c=context();c.chat[1]={...bot,mes:'private'};
  beginContinuation(c,'normal');applyContinuation(c,'normal',c.chat);
  const d={prompt:[{role:'assistant',content:[{type:'text',text}]},{role:'system',content:'time'}]};
  finalizeContinuation(c,d);
  const marker=d.prompt.at(-1);marker.content=[{type:'text',text:marker.content}];
  assert.ok(verifyContinuation(c,{messages:d.prompt}));
  assert.match(followupDiagnostic(),text==='private'?/совпадает/:/не совпал/);
  assert.doesNotMatch(followupDiagnostic(),/private|different/);
 }
});

test('Rebuilt prompt recovers only a verified outgoing tail, once, with no copied content',()=>{
 for(const loss of ['after','final'])for(const mode of ['match','changed','user','example','tool','structured']){
  const c=context();
  const rows=[{role:'system',content:'[NOCTURNE:DIALOGUE]'},{role:'assistant',content:'hello'}];
  const tail=rows.at(-1);
  if(mode==='changed')tail.content='else';
  if(mode==='user')tail.role='user';
  if(mode==='example')tail.name='example_assistant';
  if(mode==='tool')tail.tool_calls=[{}];
  const d={type:'normal',messages:rows,json_schema:mode==='structured'?{}:undefined};
  assert.ok(beginContinuation(c,'normal'));assert.ok(applyContinuation(c,'normal',c.chat));
  if(loss==='final')finalizeContinuation(c,{prompt:rows});
  const report={};
  assert.equal(verifyContinuation(c,d,report),mode==='match');
  assert.equal(verifyContinuation(c,d),false);
  assert.equal(d.messages.length,mode==='match'?3:2);
  if(mode==='match')assert.deepEqual(report,{state:'followup',anchor:'matched'});
  clearContinuation(c);
 }
});
