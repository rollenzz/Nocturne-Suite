import test from 'node:test';
import assert from 'node:assert/strict';
import {setChatAllowed} from '../modules/scope.js';
import {beginContinuation,applyContinuation,finalizeContinuation,verifyContinuation,clearContinuation,followupDiagnostic} from '../modules/continuation.js';
import {hasInitiative} from '../modules/initiative.js';
import {protectFlash} from '../modules/flash-prefix.js';
const marker='[NOCTURNE:THREAD]';
const base=Date.parse('2026-03-01T10:00:00Z');
const msg=(is_user,mes,send_date)=>({is_user,mes,send_date,swipe_id:0});
function fixture(t){
 // Select the thread path for the lifecycle tests.
 t.mock.method(Math,'random',()=>0);
 let now=base;
 t.mock.method(Date,'now',()=>now);
 const ctx={chat:[msg(true,'hi',now-2000000),msg(false,'ok',now-1800000)],
  chatId:'test',mainApi:'openai',characterId:0,characters:[{avatar:'test.png'}],
  extensionSettings:{},powerUserSettings:{user_prompt_bias:'<think>'},saveSettingsDebounced(){}};
 setChatAllowed(ctx,true);
 const advance=(ms=5000)=>now+=ms;
 const run=({input='',output='xyz',mode='normal',preset=marker,stop=false,verify=true,active=true,trim=false,auto=false,send=true}={})=>{
  advance();
  const swipe=mode==='swipe', regen=mode==='regenerate';
  const chat=ctx.chat;
  const last=chat.at(-1);
  if(swipe){last.swipes=[last.mes];last.swipe_id++;last.mes='...';}
  beginContinuation(ctx,mode,{automatic_trigger:auto},false,input);
  if(regen)chat.pop();
  if(input){
   const m=msg(true,input,now);
   if(input==='фото')Object.assign(m,{mes:'да',extra:{media:[{}]}});
   chat.push(m);
  }
  const history=swipe?chat.slice(0,-1):chat;
  const rows=history.map((m,index)=>({...m,index}));
  const fresh=!rows.at(-1).is_user;
  const saved=structuredClone(chat);
  applyContinuation(ctx,mode,rows,fresh?{reopen:true,elapsed:'30 мин.'}:null,active);
  const data={prompt:[{role:'system',content:preset},{role:'system',content:'[NOCTURNE:DIALOGUE]'},
   ...(trim?rows.slice(-1):rows).map(m=>({role:m.is_user?'user':'assistant',content:m.mes})),{role:'assistant',content:'<think>'}]};
  const before=structuredClone(data);
  finalizeContinuation(ctx,data,true);
  assert.deepEqual(data,before);
  finalizeContinuation(ctx,data,false);
  const api={messages:data.prompt,type:mode,model:'gemini-3.6-flash',chat_completion_source:'vertexai'};
  protectFlash(ctx,api);
  if(verify)verifyContinuation(ctx,api);
  assert.deepEqual(chat,saved);
  if(!fresh)assert.deepEqual(api.messages.at(-1),{role:'user',content:rows.at(-1).mes});
  const system=api.messages[0].content;
  if(send){
   const m=swipe?last:msg(false,output,now);
   if(!swipe)chat.push(m);
   m.mes=output;m.send_date=++now;
  }
  clearContinuation(ctx,stop?'stopped':'ended');
  return {system,api};
 };
 return {ctx,advance,run};
}
const motive=s=>s.split('ближайший обмен. ')[1]?.split(' Сделай только')[0];
test('a short acceptance carries the same plan for at most two replies, also on retries',t=>{
 const {run,ctx}=fixture(t);
 const first=run({output:'Есть пара секунд?'});
 const idea=motive(first.system);assert.ok(idea);
 const one=run({input:'конечно!',output:'PRIVATE'});
 assert.ok(one.system.includes(idea));
 assert.match(followupDiagnostic(),/ответ 1 из 2/);
 for(const mode of ['swipe','regenerate']){
  const retry=run({mode,output:'xyz'});
  assert.ok(retry.system.includes(idea));assert.notEqual(retry.system,one.system);
  assert.doesNotMatch(JSON.stringify(retry.api),/PRIVATE/);
 }
 assert.ok(run({input:'например?'}).system.includes(idea));
 assert.match(followupDiagnostic(),/ответ 2 из 2/);
 assert.equal(run({input:'ага'}).system,marker);
 assert.ok(!JSON.stringify(ctx.chat).includes(idea));
});
test('reselecting the original opener restores its purpose and skips rejected text',t=>{
 const {ctx,run}=fixture(t);
 const a=motive(run({output:'Первый'}).system);
 const m=ctx.chat.at(-1),saved={...m};
 const b=motive(run({mode:'swipe',output:'PRIVATE'}).system);
 assert.ok(a&&b&&a!==b);
 Object.assign(m,saved);
 const chosen=run({input:'да!'});
 assert.ok(chosen.system.includes(a)&&!chosen.system.includes(b));
 assert.doesNotMatch(JSON.stringify(chosen.api),/PRIVATE/);
});
test('boundaries, topic changes, requests and attachments release the plan',t=>{
 const {ctx,run}=fixture(t);
 for(const input of ['фото','занята','нет','да, но позже','мне плохо','хочу спать','что мне делать?','давай о другом','я дома','мне нужна помощь']){
  run({output:'Позвать?'});
  assert.equal(run({input}).system,marker,input);
  assert.ok(!hasInitiative(ctx.chat.at(-1)));
 }
});
test('different chat, expiry, edit, disabled clock, clipped context, old preset and stop all fail closed',t=>{
 const {ctx,run,advance}=fixture(t);
 for(const op of ['changed','edit','time','off','short','old','stop','unverified','auto','reset','dry']){
  const before=run({preset:op==='old'?'older':marker,stop:op==='stop',verify:op!=='unverified',send:op!=='dry'});
  if(op==='old')assert.equal(before.system,'older');
  if(op==='changed'){ctx.chatId+='2';setChatAllowed(ctx,true);}
  if(op==='time')advance(30*60000);
  if(op==='edit')ctx.chat.at(-1).mes='Edited';
  if(op==='reset')clearContinuation(ctx);
  assert.equal(run({input:'да',active:op!=='off',trim:op==='short',auto:op==='auto'}).system,marker,op);
 }
});
test('new slot with the same wording cannot inherit an old plan',t=>{
 const {ctx,run}=fixture(t);
 run({});
 ctx.chat.at(-1).swipe_id++;
 assert.equal(run({input:'конечно'}).system,marker);
});
test('a discarded instruction to rest diverts the retry without disclosing any draft',t=>{
 const {run}=fixture(t);
 const idea=motive(run({output:'Есть секунда?'}).system);
 run({input:'угу',output:'Отложи всё, выдохни. PRIVATE'});
 const different=run({mode:'swipe'});
 assert.ok(different.system.includes(idea));
 assert.match(different.system,/распоряжения/);
 assert.doesNotMatch(JSON.stringify(different.api),/PRIVATE/);
});
test('a free reopening has no hidden two-step plan and leaves a short reply alone',t=>{
 const {run,ctx}=fixture(t);
 Math.random.mock.mockImplementation(()=>0.7);
 const {system,api}=run({output:'Как день?'});
 assert.equal(system,marker);
 assert.match(api.messages.at(-1).content,/Обычный вопрос/);
 assert.doesNotMatch(JSON.stringify(api),/без расспросов|оставь за кадром.*местоположение|ближайший обмен/);
 assert.equal(hasInitiative(ctx.chat.at(-1)),false);
 assert.equal(run({input:'да'}).system,marker);
});
test('recent games and ordinary check-ins can be replaced without copying rejected wording',t=>{
 const {run}=fixture(t);
 run({output:'Предлагаю сделку. PRIVATE?'});
 const retry=run({mode:'swipe',output:'Ты дома? PRIVATE'});
 assert.equal(retry.system,marker);
 assert.match(retry.api.messages.at(-1).content,/обычный вопрос/);
 assert.doesNotMatch(JSON.stringify(retry.api),/PRIVATE|без расспросов/);
 const second=run({mode:'swipe'});
 assert.equal(second.system,marker);
 assert.match(second.api.messages.at(-1).content,/другую тему/);
 assert.doesNotMatch(JSON.stringify(second.api),/PRIVATE|без расспросов/);
});
