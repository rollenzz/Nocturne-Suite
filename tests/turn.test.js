import assert from 'node:assert/strict';
import test from 'node:test';
import {scheduleState} from '../modules/calendar.js';
import {setChatAllowed} from '../modules/scope.js';
import {prepareTurn,finishTurn,removeClockLines,cancelTurn} from '../modules/turn.js';
import {buildTimeContext} from '../modules/time.js';
import {describeRequest} from '../modules/gemini.js';
import {draftProfile,retryCue} from '../modules/variation.js';

const clock=new Date(2026,1,2,20,15);
const line='Дата переписки · далее 2026-02-02 (сегодня), понедельник 15:10 · пауза 2 ч. 37 мин.';
function fixture(){
 const profile={routine:true,ended:true};
 const work={title:'Работа PRIVATE',share:true,days:[1],start:'10:00',end:'16:30'};
 const calendar={sharing:{one:profile},routines:[work]};
 const c={mainApi:'openai',chatId:'test',characterId:0,characters:[{avatar:'one'}],chat:[],
  extensionSettings:{nocturne_suite:{calendar}},saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const request={type:'normal',model:'gemini-3.6-flash',chat_completion_source:'vertexai',
  messages:[{role:'system',content:'[NOCTURNE:DIALOGUE]'},{role:'assistant',content:'Привет.\n\n'+line},{role:'user',content:'Ты устал?'}]};
 return {c,request,work,profile};
}
test('a missing calendar block does not discard the allowed work ending on either Flash route',()=>{
 for(const route of ['vertexai','makersuite'])for(const type of ['normal','swipe','regenerate']){
  const {c,request}=fixture();request.type=type;request.chat_completion_source=route;
  const before=structuredClone(request.messages);
  prepareTurn(c,request,clock);
  prepareTurn(c,request,clock);
  assert.equal(request.messages.length,4);
  assert.equal(request.messages[1].role,'system');
  assert.match(request.messages[1].content,/закончилось в 16:30, сейчас 20:15/);
  assert.match(request.messages[1].content,/твоём состоянии/);
  assert.equal(request.messages[2].content,'Привет.');
  assert.deepEqual(request.messages.at(-1),before.at(-1));
  assert.doesNotMatch(JSON.stringify(request),/PRIVATE|Дата переписки/);
  const report=describeRequest(request.messages);
  assert.match(report,/конец рабочего дня передан/);
  assert.doesNotMatch(report,/PRIVATE|16:30/);
 }
});
test('new signal respects privacy, concurrent shifts, day boundary, custom labels and opt-out',()=>{
 for(const what of ['disabled','hidden','off','current','other','unbound','tomorrow','unknown']){
  const {c,request,work,profile}=fixture();
  if(what==='disabled')profile.routine=false;
  if(what==='hidden')work.share=false;
  if(what==='off')profile.ended=false;
  if(what==='current')c.extensionSettings.nocturne_suite.calendar.routines.push({...work,start:'19:00',end:'22:00'});
  if(what==='other')c.chatId='another';
  if(what==='unbound')delete c.extensionSettings.nocturne_suite.calendar.sharing.one;
  if(what==='unknown')work.title='PRIVATE';
  const at=what==='tomorrow'?new Date(2026,1,3,0,0):clock;
  const info=scheduleState(c,at);
  assert.ok(info.status);
  if(what!=='unknown')assert.equal(info.note,'',what);
  prepareTurn(c,request,at);
  assert.doesNotMatch(JSON.stringify(request),/PRIVATE|рабочее время уже закончилось/);
 }
});
test('only a new selected reply loses the standalone technical line, other swipes remain unchanged',()=>{
 for(const type of ['normal','swipe','regenerate']){
  const {c,request}=fixture();request.type=type;
  const mes='Хорошо.\n\n'+line;
  const selected={is_user:false,mes,swipe_id:1,swipes:[mes,mes]};
  if(type==='swipe')c.chat.push(selected);
  prepareTurn(c,request,clock);
  if(type!=='swipe')c.chat.push(selected);
  assert.equal(finishTurn(c,0,type),true);
  assert.equal(selected.mes,'Хорошо.');
  assert.deepEqual(selected.swipes,[mes,'Хорошо.']);
  assert.equal(finishTurn(c,0,type),false);
 }
});
test('clock cleanup leaves quotes, code, plain dates, cancellation, user messages and different chats alone',()=>{
 for(const text of ['17:20 · жду','Дата переписки · какую выбрать?',line,'> '+line,'```\n'+line+'\n```'])assert.equal(removeClockLines(text),text);
 for(const op of ['user','cancel','switch']){
  const {c,request}=fixture();prepareTurn(c,request,clock);
  c.chat.push({is_user:op==='user',mes:line+'\nhi'});
  if(op==='cancel')cancelTurn();
  if(op==='switch')c.chatId='new';
  assert.equal(finishTurn(c,0,'normal'),false);
  assert.ok(c.chat[0].mes.includes(line));
 }
});
test('dates remain associated with older meetings without reproducing chat excerpts or markers',()=>{
 const rows=[{is_user:true,send_date:clock.getTime()-86401000},{is_user:false,mes:'Были встречи сегодня PRIVATE',send_date:clock.getTime()-86400000}];
 const result=buildTimeContext(rows,{now:clock.getTime()});
 assert.match(result.current,/2026-02-01 \(вчера\).*он упоминал встречи/);
 assert.doesNotMatch(result.current,/PRIVATE|Дата переписки ·|TIME MARKER/);
 assert.doesNotMatch(buildTimeContext(rows,{now:clock.getTime(),settings:{history:false}}).current,/упоминал встречи/);
});
test('retry hints catch role reversal and voice repetition without transmitting rejected words',()=>{
 for(const mes of ['Твой рабочий день уже закончился? PRIVATE','Хочу услышать твой голос PRIVATE']){
  const d=draftProfile({mes});
  assert.ok(d.voice||d.projection);
  assert.doesNotMatch(retryCue(d),/PRIVATE/);
 }
});

test('Flash permits an ordinary question while leaving whereabouts unknown on reopen',()=>{
 const {c,request}=fixture();
 request.messages.at(-1).content='[NOCTURNE:REOPEN] test';
 prepareTurn(c,request,clock);
 const sys=request.messages[1].content;
 assert.match(sys,/только с её слов. Можно спросить/);
 assert.doesNotMatch(sys,/Подхвати её слова|местоположение оставь|PRIVATE/);
});

test('Support is conditional in direct Evening turns and never duplicates private material',()=>{
 for(const route of ['vertexai','makersuite'])for(const type of ['normal','swipe','regenerate']){
  const {c,request}=fixture();
  request.type=type;request.chat_completion_source=route;
  request.messages.at(-1).content=[{type:'text',text:'Мне так обидно. PRIVATE. Объясни ошибку?'}];
  const before=structuredClone(request.messages.at(-1));
  prepareTurn(c,request,clock);prepareTurn(c,request,clock);
  const sys=request.messages.filter(m=>m.role==='system').map(m=>m.content).join(' ');
  assert.equal(sys.split('приласкай её словами').length,2);
  assert.match(sys,/опровержения, обидные ярлыки/);
  assert.match(sys,/Прямая просьба и безопасность/);
  assert.doesNotMatch(sys,/PRIVATE/);
  assert.deepEqual(request.messages.at(-1),before);
 }
});
test('Do not carry a previous disclosure into a virtual turn or another preset',()=>{
 for(const kind of ['CHESS_TURN','REOPEN','FOLLOWUP','RESWIPE','REACTION','legacy','history']){
  const {c,request}=fixture();
  request.messages.at(-1).content='Мне грустно.';
  if(kind==='legacy')request.messages[0].content='Other preset';
  else if(kind==='history')request.messages.push({role:'assistant',content:'Ответ.'});
  else request.messages.push({role:'user',content:'[NOCTURNE:'+kind+'] next'});
  prepareTurn(c,request,clock);
  assert.doesNotMatch(JSON.stringify(request),/приласкай её словами/);
 }
});
test('A discarded stock rebuttal gets a fresh approach, not the rejected text',()=>{
 for(const mes of ['Ты не слабая. Ты просто расстроилась.', 'Ты не ошиблась, а просто спешила.',
  'ты не проиграла! [[BUBBLE]] ты всего лишь уступила раунд.','Ты не слабая — просто не выспалась.']){
  const profile=draftProfile({mes:mes+' PRIVATE'});
  assert.equal(profile.reframing,true,mes);
  assert.match(retryCue(profile),/пропусти опровержение/);
  assert.doesNotMatch(retryCue(profile),/PRIVATE|слабая|уступила|ошиблась/);
 }
 for(const mes of ['Ты не спишь? Я просто спросил.','Просто так.','Ты не просто выиграла.']){
  assert.equal(draftProfile({mes}).reframing,false);
 }
});

test('A receipt contains formatting counters only and follows the selected variant',async()=>{
 const {contextLine,trackContext,release}=await import('../modules/turn.js');
 const {c,request}=fixture();
 const user={is_user:true,mes:'PRIVATE'};
 c.chat.push(user);
 request.type='normal';
 prepareTurn(c,request,clock);
 trackContext(c,{state:'focused',photo:true,folded:3,raw:'PRIVATE'});
 const m={is_user:false,mes:'Reply',swipe_id:0,swipe_info:[{}]};
 c.chat.push(m);
 finishTurn(c,1,'normal');
 assert.deepEqual(m.extra.nocturne_context,{version:release,slot:0,state:'focused',photo:true,folded:3});
 assert.match(contextLine(c),/свёрнуто 3 · без старого фото/);
 request.type='swipe';
 prepareTurn(c,request,clock);
 trackContext(c,{state:'kept'});
 m.swipe_id=1;m.swipe_info.push({});
 finishTurn(c,1,'swipe');
 assert.match(contextLine(c),/Вариант 2 · полный контекст/);
 m.swipe_id=0;
 assert.match(contextLine(c),/Вариант 1 · после ожидания/);
 m.swipe_id=2;
 assert.equal(contextLine(c),'');
});
