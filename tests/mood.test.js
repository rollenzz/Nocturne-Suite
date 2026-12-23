import test from 'node:test';
import assert from 'node:assert/strict';
import {setChatAllowed,setGlobalEnabled} from '../modules/scope.js';
import {applyMood,moodAt} from '../modules/mood.js';
import {beginContinuation,applyContinuation,finalizeContinuation,verifyContinuation,clearContinuation} from '../modules/continuation.js';
import {toggleReaction} from '../modules/messenger-core.js';
import {buildTimeContext} from '../modules/time.js';

const at=min=>Date.UTC(2026,1,1,23,0)+min*60000;
const row=(is_user,mes,t)=>({is_user,mes,send_date:at(t)});
const u=(mes,t)=>row(true,mes,t),a=(mes,t)=>row(false,mes,t);
const marker='[NOCTURNE:DIALOGUE]\n[NOCTURNE:THREAD]';
function fixture(chat){
 const c={mainApi:'openai',chatId:'test',chat,characterId:0,characters:[{avatar:'test'}],extensionSettings:{},saveSettingsDebounced(){}};
 setChatAllowed(c,true);return c;
}
const sample=()=>[u('Мне очень тяжело.',0),a('Я здесь.',3),a('Дай мне знак.',9),a('Ты в порядке?',20),a('Эй.',22)];
const state=(c,t)=>moodAt(c,c.chat.length,at(t));
function follow(c,type='normal',preset=marker){
 const active=beginContinuation(c,type,{},false,'');
 assert.ok(active);
 if(type==='regenerate')c.chat.pop();
 const history=c.chat.slice(0,c.chat.length-(type==='swipe'?1:0));
 const timing=buildTimeContext(history).followup;
 assert.ok(applyContinuation(c,type,history,timing,true));
 const d={prompt:[{role:'system',content:preset},...history.map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))]};
 assert.ok(finalizeContinuation(c,d));
 const messages=d.prompt;
 assert.ok(verifyContinuation(c,{messages}));
 clearContinuation(c,'ended');
 return messages;
}
test('Concern has a cause, a time threshold and a ceiling. No escalation loop',()=>{
 const c=fixture(sample());
 assert.equal(moodAt(c,2,at(8)),'concern');
 assert.equal(moodAt(c,3,at(90)),'tense');
 assert.equal(state(c,38),'tense');assert.equal(state(c,39),'sharp');
 c.chat.push(a('Я всё ещё здесь.',52));
 assert.equal(state(c,70),'spent');
 c.chat.push(u('Вернулась.',72));
 assert.equal(state(c,72),'relief');
 c.chat.push(a('Рад, что ты в порядке.',73),u('Хочу чаю.',74));
 assert.equal(state(c,74),'');
});
test('Neutral silence, ordinary questions, a boundary and a safety concern do not become anger',()=>{
 assert.equal(state(fixture([u('Ладно',0),a('Как ты?',5),a('Ты тут?',15)]),120),'');
 for(const [text,expected] of [['Буду занята','space'],['Пойду спать','space'],['Оставь меня в покое','space'],['Я в опасности','care']]){
  const chat=sample();chat[0].mes=text;
  assert.equal(state(fixture(chat),90),expected);
 }
 const c=fixture(sample());c.chat[0].mes='Хорошо.';
 assert.equal(state(c,90),'sharp');
 c.chat[2].mes='Дай мне знать, когда будешь свободна.';
 assert.equal(state(c,90),'');
});
test('Mood follows selected replies, not discarded swipes or thoughts. A repair can take time',()=>{
 const chat=[u('Серьёзно?',0),a('Меня это злит.',1),u('Почему?',2)];
 const c=fixture(chat);
 assert.equal(state(c,2),'cross');
 chat[1].swipes=['Меня это злит.','<think>я зол</think>Соскучился.'];
 chat[1].mes=chat[1].swipes[1];
 assert.equal(moodAt(c,2,at(2)),'warm');
 assert.equal(state(c,2),'');
 chat[1].mes='Меня это задело.';
 assert.equal(state(c,2),'hurt');
 chat[2].mes='Прости меня.';
 assert.equal(state(c,2),'thaw');
 chat[2].mes='Мне плохо.';
 assert.equal(state(c,2),'concern');
 assert.equal(state(fixture([u('Я не согласна',0)]),1),'');
 assert.equal(state(fixture([u('Заткнись 😂',0)]),1),'');
 assert.equal(state(fixture([u('Он сказал «заткнись»',0)]),1),'');
 assert.equal(state(fixture([u('Заткнись.',0)]),1),'edge');
});
test('Clock gaps, canceled moods, chess events and hidden messages',()=>{
 const c=fixture(sample());
 assert.equal(state(c,400),'');
 c.chat[2].send_date=at(300);assert.notEqual(state(c,90),'sharp');
 c.chat=sample();c.chat[2].is_system=true;assert.notEqual(state(c,90),'sharp');
 c.chat=sample();c.chat[2].extra={nocturne_chess_turn:{source:'chess_auto'}};
 assert.notEqual(state(c,90),'sharp');
 c.chat=sample();c.chat.push(a('Я уже не злюсь.',60));
 assert.equal(state(c,61),'');
 c.chat=[u('Ого',0),a('Я зол.',1)];assert.equal(state(c,92),'');
});
test('A tense follow-up survives reopen, swipe and regeneration without random games',t=>{
 t.mock.method(Date,'now',()=>at(90));t.mock.method(Math,'random',()=>0);
 for(const mode of ['normal','swipe','regenerate']){
  const c=fixture(sample());
  if(mode!=='normal')c.chat.push({...a('DRAFT',89),swipes:Array(10).fill('Я зол. PRIVATE')});
  const messages=follow(c,mode);
  const end=messages.at(-1).content;
  assert.match(end,/раздражение/);assert.match(end,/Без угроз/);
  assert.doesNotMatch(JSON.stringify(messages),/REOPEN|замысел|DRAFT|PRIVATE|Отпусти законченный/);
  assert.equal(messages[0].content,marker);
 }
 const legacy=follow(fixture(sample()),'normal','Other preset');
 assert.match(legacy.at(-1).content,/REOPEN/);
});
test('A reaction takes priority even on an earlier bubble',t=>{
 t.mock.method(Date,'now',()=>at(90));
 const c=fixture(sample());
 assert.ok(toggleReaction(c.chat[2],'❤️',c.chat.at(-1)));
 assert.equal(state(c,90),'');
 assert.match(follow(c).at(-1).content,/NOCTURNE:REACTION/);
});
test('Direct cue is scoped, private and idempotent and only uses the correct generation boundary',()=>{
 for(const type of ['normal','regenerate','swipe']){
  const c=fixture([...sample(),u('Я вернулась PRIVATE',90)]);
  if(type==='swipe')c.chat.push(a('DRAFT',91));
  const tail={role:'user',content:[{type:'text',text:'Я вернулась PRIVATE'}]};
  const data={type,messages:[{role:'system',content:[{type:'text',text:marker}]},tail]};
  const old=structuredClone(c.chat);
  assert.equal(applyMood(c,data,at(92)),true);
  assert.equal(applyMood(c,data,at(92)),false);
  const sys=JSON.stringify(data.messages.filter(m=>m.role==='system'));
  assert.match(sys,/постепенно/);assert.doesNotMatch(sys,/PRIVATE|DRAFT/);
  assert.deepEqual(c.chat,old);assert.equal(data.messages.at(-1),tail);
 }
 const c=fixture([u('Привет',0)]);
 for(const overrides of [{type:'quiet'},{json_schema:{}},{messages:[{role:'system',content:marker},{role:'user',content:'[NOCTURNE:CHESS_TURN]'}]},{messages:[{role:'system',content:'Legacy'},{role:'user',content:'Привет'}]}]){
  assert.equal(applyMood(c,{type:'normal',messages:[{role:'system',content:marker},{role:'user',content:'Привет'}],...overrides},at(1)),false);
 }
 setGlobalEnabled(c,false);
 assert.equal(applyMood(c,{type:'normal',messages:[{role:'system',content:marker},{role:'user',content:'Привет'}]},at(1)),false);
});
test('Warmth persists across a short response, then yields to another subject',()=>{
 const c=fixture([u('Привет',0),a('Соскучился.',1),u('Правда?',2)]);
 assert.equal(state(c,2),'warm');
 c.chat[2].mes='Расскажи про шахматы';
 assert.equal(state(c,2),'');
 assert.equal(moodAt(c,2,at(50)),'');
});
