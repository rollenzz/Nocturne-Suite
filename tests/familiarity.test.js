import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeStage,curiosity} from '../modules/familiarity.js';
import {setChatAllowed} from '../modules/scope.js';
import {cancelMessenger,prepareMessenger} from '../modules/messenger-core.js';
import {QUALITY_RULES} from '../modules/memory-core.js';

const user=content=>({role:'user',content}),bot=content=>({role:'assistant',content});
const intro=[user('Я заказала флюгерок'),bot('Что такое «флюгерок»?')];
const lesson=[...intro,user('Так мы зовём наш маленький вентилятор.')];
test('A possible explanation and a later reference are distinct, no terms enter the cue',()=>{
 assert.equal(exchangeStage(lesson),'reply');
 const later=[...lesson,bot('Понятно.'),user('Мой ФЛЮГЕРОК приехал!')];
 assert.equal(exchangeStage(later),'recall');
 assert.equal(exchangeStage([...later,bot('Ура!'),user('Что у тебя нового?')]),undefined);
 for(const rows of [lesson,later]){
  assert.doesNotMatch(curiosity(exchangeStage(rows)),/флюгер|вентилятор/iu);
 }
 assert.equal(exchangeStage([user('Про луноход'),bot('А что ты называешь «луноход» у себя?'),user('Наш автобус')]),'reply');
 assert.equal(exchangeStage([user('Смотри на ёжик'),bot('Ежик?'),user([{type:'text',text:'Да.'}])]),'reply');
});
test('A known word, ordinary coincidence, trimmed exchange, example or service turn is insufficient',()=>{
 const candidate=lesson.at(-1);
 for(const rows of [
  [user('Флюгерок'),...lesson],
  [intro[0],bot('Красивый флюгерок.'),candidate],
  [intro[0],bot('И как же твой флюгерок будет смотреться дома?'),candidate],
  [intro[1],candidate],[intro[0],{...intro[1],name:'example_assistant'},candidate],
  [intro[0],{...intro[1],tool_calls:[]},candidate],
  [...intro,user('[NOCTURNE:FOLLOWUP] internal')],
  [...intro,user('[STICKER:happy]')],
  [...lesson,...Array.from({length:100},()=>bot('Другая тема.')),user('Флюгерок')]
 ])assert.equal(exchangeStage(rows),undefined);
});

function request(rows,type='normal',intent=true){
 const chat=rows.map(({role,content})=>({is_user:role==='user',mes:content}));
 if(type==='swipe')chat.push({is_user:false,mes:'DISCARDED',swipes:['DISCARDED']});
 const ctx={chat,characterId:0,characters:[{name:'Alex',avatar:'test'}],chatId:'test',mainApi:'openai',extensionSettings:{},saveSettingsDebounced(){}};
 setChatAllowed(ctx,true);
 const h={role:'system',content:'[NOCTURNE:DIALOGUE]'+(intent?' [NOCTURNE:INTENT]':'')};
 const data={type,messages:[h,...rows]};
 const before=structuredClone(chat);
 prepareMessenger(ctx,data);cancelMessenger();
 assert.deepEqual(chat,before);
 assert.equal(data.messages.at(-1).content,rows.at(-1).content);
 return data.messages.filter(m=>m.role==='system').map(m=>m.content).join(' ');
}
test('Real direct turns use context, not a glossary or rejected draft',()=>{
 for(const mode of ['normal','swipe','regenerate']){
  const start=request([bot('Привет'),intro[0]],mode);
  assert.match(start,/кругозор/);assert.match(start,/переспроси/);
  const reply=request(lesson,mode);
  assert.match(reply,/поясняет/);
  assert.doesNotMatch(reply,/флюгер|вентилятор|DISCARDED|просит поболтать/iu);
  const again=request([...lesson,bot('Ага'),user('Где флюгерок?')],mode);
  assert.match(again,/объясняла ли она/);
  assert.doesNotMatch(again,/переспроси/);
 }
});
test('Names, controls, old presets and empty sends keep their own purpose',()=>{
 for(const input of ['Alex?!','[STICKER:happy]','[NOCTURNE:CHESS_TURN] service','[NOCTURNE:FOLLOWUP]','❤️'])
  assert.doesNotMatch(request([bot('OK'),user(input)]),/кругозор|переспроси/);
 assert.doesNotMatch(request(lesson,'normal',false),/кругозор|поясняет/);
 assert.match(request([bot('OK'),user('Это так трогательно!!!')]),/одной короткой нежной репликой/);
 assert.doesNotMatch(request([bot('OK'),user('Это так трогательно!!!')]),/переспроси/);
 assert.match(QUALITY_RULES,/её объяснение и подтверждение общего употребления/);
});
