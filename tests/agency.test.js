import test from 'node:test';
import assert from 'node:assert/strict';
import {setChatAllowed} from '../modules/scope.js';
import {compareInput,directFormat,attachFormat} from '../modules/rhythm.js';
import {draftProfile,retryCue,sameBody} from '../modules/variation.js';
import {prepareMessenger,cancelMessenger} from '../modules/messenger-core.js';
import {applyPresence} from '../modules/presence.js';
import {initiative,dialoguePlan} from '../modules/agency.js';

const row=(is_user,mes)=>({is_user,mes,extra:{}});
const ask=mes=>row(true,mes);
const say=mes=>row(false,mes);
const refs=(...messages)=>messages.reverse().map((m,i)=>({m,label:'m'+(i+1)}));
const long='Расскажи мне об этой затее подробнее';
function assemble(chat,type='normal',override){
 const c={extensionSettings:{},characterId:0,characters:[{name:'Алекс',avatar:'test'}],chatId:'room',mainApi:'openai',chat,saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const history=type==='swipe'?chat.slice(0,-1):chat;
 const data={type,max_tokens:4000,messages:[{role:'system',content:'[NOCTURNE:DIALOGUE]'},...history.filter(m=>!m.is_system).map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))]};
 if(override)data.messages.at(-1).content=override;
 const untouched=structuredClone(chat),report={};
 applyPresence(c,data,Date.now(),report);
 const kind=directFormat(c,history.at(-1),data.messages.at(-1),report.match);
 if(kind)attachFormat(data,1,kind,history.at(-1));
 prepareMessenger(c,data);
 cancelMessenger();
 assert.deepEqual(chat,untouched);
 assert.equal(data.max_tokens,4000);
 const system=data.messages.filter(r=>r.role==='system').map(r=>r.content).join('\n');
 return {kind,system,report};
}

test('Plain and decorated addresses, including changed first case, leave the floor open',()=>{
 for(const mode of ['normal','swipe','regenerate']){
  const chat=[ask('алекс!!! ><')];
  if(mode==='swipe')chat.push(say('PRIVATE'));
  const r=assemble(chat,mode,'Алекс!!! ><');
  assert.equal(r.kind,'call');
  assert.equal(r.report.state,'ordinary');
  assert.doesNotMatch(r.system,/BUBBLE|PRIVATE/);
  const fallback=assemble(chat,mode,'rewritten elsewhere');
  assert.equal(fallback.kind,'flex');
  assert.match(fallback.system,/Если это только оклик/);
  assert.doesNotMatch(fallback.system,/BUBBLE|Она позвала|PRIVATE/);
 }
 assert.equal(assemble([ask('Алекс, почему?')]).kind,'brief');
 assert.equal(assemble([ask('До встречи!!! 🌙')]).kind,'brief');
 assert.match(assemble([ask('Почему?')]).system,/важнее длины/);
});
test('Formatting tolerance never accepts additional meaning or arbitrary suffixes',()=>{
 assert.ok(sameBody('Имя: Вечер','вечер'));
 assert.equal(sameBody('ВечЕР','вечер'),false);
 assert.equal(sameBody('не вечер','вечер'),false);
 assert.equal(compareInput(ask('Вечер'),{content:'Вечер в городе'}),'suffix');
});
test('Offer a postscript selectively. No invitation after a recent series, tools or long retries',()=>{
 const last=say('A\n\nB');
 last.extra.nocturne_messenger={id:'1',series:[1,1],stamp:JSON.stringify([false,null,null])};
 const chat=[ask('Hi'),last,ask(long)];
 assert.doesNotMatch(assemble(chat).system,/BUBBLE|серия из/);
 assert.match(assemble([ask(long)]).system,/BUBBLE/);
 const m=ask(long);m.extra.media=[{}];
 assert.doesNotMatch(assemble([m]).system,/BUBBLE/);
 assert.doesNotMatch(assemble([ask(long)],'normal','[NOCTURNE:CHESS_TURN]').system,/BUBBLE/);
 const reply=say('PRIVATE. '+'phrase '.repeat(40));
 reply.swipes=['OTHER. '+'second '.repeat(38),reply.mes];
 assert.doesNotMatch(assemble([ask(long),reply],'swipe').system,/BUBBLE|PRIVATE|OTHER/);
 const hidden={...last,is_system:true};
 assert.match(assemble([hidden,ask(long)]).system,/BUBBLE/);
});
test('A possible shared topic requires multiple echoes of a character contribution',()=>{
 const first=say('Поставлю оранжевый парусник на полку');
 const reply=ask('Оранжевый парусник? Я бы взяла красный');
 const plan=initiative(refs(first,reply));
 assert.match(plan,/m1.*m2/);
 assert.doesNotMatch(plan,/оранжев|парусник/i);
 assert.doesNotMatch(initiative(refs(first,ask('Парусник?'))),/m1/);
 assert.doesNotMatch(initiative(refs(reply,first,reply)),/m1/);
 const switched=say('Другое дело');
 switched.swipes=[first.mes,switched.mes];
 assert.doesNotMatch(initiative(refs(switched,reply)),/m1/);
});
test('Reopening makes room for an opinion or a small bid based on selected turns',()=>{
 const askBack=refs(say('Первый?'),ask('Да'),say('Второй?'));
 assert.match(initiative(askBack,true),/позици/);
 assert.equal(initiative(askBack,true),initiative(refs(say('Первый.'),ask('Да'),say('Второй.')),true));
 assert.match(initiative(refs(ask('Да'),say('Точно.')),true),/внимания/);
 assert.match(initiative(refs(say('Первый'),say('Второй')),true),/без требования/);
 assert.deepEqual(dialoguePlan({service:true,refs:askBack}),{});
 assert.deepEqual(dialoguePlan({input:ask('А?'),refs:askBack}),{});
});
test('Similar bodies with new beginnings give a cue without transmitting any draft text',()=>{
 const a='Первая история. Зелёный парусник подошёл почти вплотную к причалу.';
 const b='Другая мысль. К причалу вплотную подошёл зелёный парусник.';
 const d=draftProfile({mes:b,swipes:[a,b]});
 assert.equal(d.repeated,false);assert.equal(d.overlap,true);
 assert.match(retryCue(d),/пересмотри/);
 assert.doesNotMatch(JSON.stringify(d)+retryCue(d),/парусник|причалу/);
 assert.equal(draftProfile({mes:a,swipes:[a,a]}).overlap,false);
 assert.equal(draftProfile({mes:a,swipes:['Пора домой.',a]}).overlap,false);
});
