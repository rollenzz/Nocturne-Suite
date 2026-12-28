import test from 'node:test';
import assert from 'node:assert/strict';
import {changeLife,chooseLife,readLife,LIFE_KEY,asksAboutCharacter,offeredCount,offerStamp,nightContext} from '../modules/offstage.js';
import {autoState,setAuto,setNight,renewIfDue,interval} from '../modules/life-refresh.js';
import {prepareMessenger,cancelMessenger,finishMessenger} from '../modules/messenger-core.js';
import {chatIdentity,setChatAllowed} from '../modules/scope.js';

const hour=3600000,now=Date.now();
const motives=['goal','opinion','closeness','goal','opinion','goal'].map((kind,i)=>({
 kind,want:'Желание номер '+i,tension:'Препятствие '+i,keys:i?['secretword'+String.fromCharCode(97+i),'anotherword','something']:['подзорная','труба','телескоп']
}));
const message=(is_user,mes,age=0)=>({is_user,mes,send_date:now-age*hour});
function build(){
 const c={extensionSettings:{},characterId:0,characters:[{name:'Alex',avatar:'test',description:'CHARACTER',first_mes:'EXCLUDED'}],
 chatId:'test',chatMetadata:{},mainApi:'openai',chat:[message(true,'PRIVATE',10),message(false,'OK',9),message(true,'Что ты сегодня делал?')],
 saveSettingsDebounced(){},saveMetadata:async()=>true};
 setChatAllowed(c,true);
 c.chatMetadata[LIFE_KEY]={motives,created:now-12*hour,chat:chatIdentity(c)};
 return c;
}
function assemble(c,opened=false,type='normal'){
 const history=type==='swipe'?c.chat.slice(0,-1):c.chat;
 const messages=[{role:'system',content:'[NOCTURNE:DIALOGUE]'},...history.filter(m=>!m.is_system).map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))];
 if(opened)messages.push({role:'user',content:'[NOCTURNE:REOPEN]'});
 const original=structuredClone(c.chat);
 const d={messages,type};
 prepareMessenger(c,d,now,opened);cancelMessenger();
 assert.deepEqual(c.chat,original);
 assert.equal(d.messages.at(-1).content,messages.at(-1).content);
 return d.messages;
}
const block=rows=>rows.filter(r=>r.content.startsWith('[NOCTURNE:FICTION]'));
test('One explicit authoring call gets only profile fields. Removing and ordinary chats never call the author',async t=>{
 t.mock.method(Date,'now',()=>now);
 const c=build();let n=0;
 c.generateRaw=async data=>{
  n++;
  assert.match(data.prompt,/CHARACTER/);
  assert.doesNotMatch(JSON.stringify(data),/EXCLUDED|PRIVATE/);
  return JSON.stringify({motives});
 };
 delete c.chatMetadata[LIFE_KEY];
 assert.equal(block(assemble(c)).length,0);
 await changeLife(()=>c);
 assert.equal(readLife(c).motives.length,6);
 const rows=assemble(c);
 assert.equal(block(rows).length,1);
 assert.ok(!rows.some(r=>r.role==='system'&&/Желание номер/.test(r.content)));
 await changeLife(()=>c,true);assert.equal(readLife(c),null);assert.equal(n,1);
});
test('Bad responses, unsafe markup, stale scope and save failure cannot replace the previous state',async()=>{
 const c=build(),old=c.chatMetadata[LIFE_KEY];
 for(const raw of ['garbage','{}',JSON.stringify({motives:[...motives.slice(1),{...motives[0],want:'<script>'}]})]){
  c.generateRaw=async()=>raw;
  await assert.rejects(changeLife(()=>c));assert.equal(c.chatMetadata[LIFE_KEY],old);
 }
 c.generateRaw=async()=>{c.chatId='other';return JSON.stringify({motives});};
 await assert.rejects(changeLife(()=>c));assert.equal(readLife(c),null);
 c.chatId='test';c.saveMetadata=async()=>false;
 await assert.rejects(changeLife(()=>c,true));assert.equal(c.chatMetadata[LIFE_KEY],old);
});
test('No ambient story on a call, greeting, reaction, ordinary unrelated question or repeated unanswered bids',()=>{
 const c=build();
 for(const input of ['Alex!!!','Почему?','Сколько времени осталось до конца?','Мне сейчас плохо.']){
  c.chat.at(-1).mes=input;assert.equal(block(assemble(c)).length,0);
 }
 c.chat.pop();
 for(const mode of ['contact','single'])assert.equal(block(assemble(c,mode)).length,0);
 assert.equal(block(assemble(c,'open')).length,1);
 assert.equal(block(assemble(c)).length,0);
 c.chat.push(message(false,'again'));
 assert.equal(block(assemble(c,'open')).length,0);
 setChatAllowed(c,false);assert.equal(block(assemble(c,'open')).length,0);
});
test('A later update points at the selected statement only. Never revive a trimmed story',()=>{
 const c=build();
 c.chatMetadata[LIFE_KEY].created=now-80*hour;
 c.chat=[message(true,'hi',70),message(false,'Моя подзорная труба сломалась',60),message(true,'OK',59),message(false,'пока',58)];
 const refs=[{m:c.chat[1],i:1}];
 assert.equal(chooseLife(c,4,refs,true,now).ref,refs[0]);
 assert.notEqual(chooseLife(c,4,[],true,now)?.detail.want,motives[0].want);
 c.chat[1].swipes=[c.chat[1].mes,'other'];c.chat[1].mes='other';c.chat[1].swipe_id=1;
 assert.equal(chooseLife(c,4,refs,true,now).ref,undefined);
 c.chat[1].mes=c.chat[1].swipes[0];c.chat[1].swipe_id=0;
 assert.equal(chooseLife(c,4,refs,true,now).ref,refs[0]);
 c.chat.push(message(false,'подзорная труба сломалась ещё раз',35));
 assert.notEqual(chooseLife(c,5,refs,true,now)?.detail.want,motives[0].want);
});
test('A character thread outside the 14 reply targets is dated and marked without importing raw text',()=>{
 const c=build();delete c.chatMetadata[LIFE_KEY];
 c.chat=[message(true,'hello',50),message(false,'Починю подзорную трубу для телескопа',48)];
 for(let i=0;i<18;i++)c.chat.push(message(i%2===0,'new '+i,20-i));
 c.chat.push(message(true,'Как там подзорная труба для телескопа?'));
 c.chat.push(message(false,'REJECTED'));
 const rows=assemble(c,false,'swipe');
 assert.match(rows[1].content,/m15 \(\d{4}-/);
 assert.doesNotMatch(rows[1].content,/телескоп|REJECTED/);
 assert.equal(rows.filter(r=>r.content.startsWith('[m15]')).length,1);
 c.chat[1].is_system=true;
 assert.doesNotMatch(assemble(c,false,'swipe')[1].content,/m15/);
});
test('An ignored suggestion is cooled down without becoming an event. Edits and discarded variants invalidate its receipt',()=>{
 const c=build();
 const d={type:'normal',messages:[{role:'system',content:'[NOCTURNE:DIALOGUE]'},...c.chat.map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))]};
 prepareMessenger(c,d,now);
 assert.equal(block(d.messages).length,1);
 const reply={...message(false,'OK'),swipe_id:0,swipes:['OK'],swipe_info:[{}]};
 c.chat.push(reply);
 finishMessenger(c,3,'normal');
 assert.equal(reply.mes,'OK');
 const stamp=reply.extra.nocturne_messenger.offer;
 assert.equal(stamp.index,0);assert.deepEqual(reply.swipe_info[0].extra.nocturne_messenger.offer,stamp);
 assert.doesNotMatch(JSON.stringify(stamp),/Желание|OK/);
 assert.equal(chooseLife(c,4,[],true,now+hour),undefined);
 assert.ok(chooseLife(c,4,[],true,now+5*hour).offer.index!==0);
 reply.swipe_id=1;assert.equal(chooseLife(c,4,[],true,now+hour).offer.index,0);
 reply.swipe_id=0;reply.mes='edited';
 assert.equal(chooseLife(c,4,[],true,now+hour).offer.index,0);
});
test('A direct question about the character and a turn that redirects to the speaker are different',()=>{
 const c=build();
 c.chat[2].mes='А ты?';
 assert.equal(block(assemble(c)).length,1);
 c.chat[2].mes='Как ты узнал, что я волнуюсь? Мне очень тяжело.';
 assert.equal(block(assemble(c)).length,0);
 c.chat[2].mes='А ты?';
 c.chat[2].extra={media:[{}]};
 assert.equal(block(assemble(c)).length,0);
});
test('A short query can pick up a distinctive key if a selected earlier turn used it',()=>{
 const c=build();
 c.chat[1].mes='Это моя подзорная труба, а не телескоп.';
 c.chat[2].mes='Как телескоп?';
 const rows=assemble(c);
 assert.equal(block(rows).length,1);
 assert.match(rows[1].content,/Твоя реплика m2/);
 c.chat[1].is_system=true;
 assert.equal(block(assemble(c)).length,0);
});

test('An earlier question about the character survives a change of subject',()=>{
 const c=build();
 c.chat.at(-1).mes='А у тебя как? Мне уже пора, но я ещё здесь.';
 assert.equal(asksAboutCharacter(c.chat.at(-1).mes),true);
 assert.equal(asksAboutCharacter('Как ты заметил, что я волнуюсь?'),false);
 assert.equal(block(assemble(c)).length,1);
});
test('Count distinct offers from the selected answers of this deck',()=>{
 const c=build(),deck=readLife(c);
 for(const index of [0,0,1]){
  const m=message(false,'Ответ '+index);
  m.extra={nocturne_messenger:{offer:offerStamp(m,{created:deck.created,index})}};
  c.chat.push(m);
 }
 assert.equal(offeredCount(c,deck),2);
 c.chat.at(-1).mes+='!';
 assert.equal(offeredCount(c,deck),1);
 assert.equal(offeredCount(c,{...deck,created:now}),0);
});
test('Local night phase is optional and available without authoring',()=>{
 const c=build(),at=(h,m=0)=>new Date(2026,1,1,h,m).getTime();
 delete c.chatMetadata[LIFE_KEY];
 assert.equal(nightContext(c,now),'');
 setNight(c,true);
 assert.match(nightContext(c,at(8)),/конец дня/);
 assert.match(nightContext(c,at(11)),/отдыхаешь/);
 assert.match(nightContext(c,at(17,9)),/отдыхаешь/);
 assert.match(nightContext(c,at(17,10)),/начало/);
 assert.match(nightContext(c,at(0)),/активности/);
 assert.ok(assemble(c).some(r=>r.content.includes('ритм ночной')));
 c.chatId='another';
 assert.equal(nightContext(c,now),'');
});
function browser(t){
 const map=new Map(),old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}});
 t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;});
 return map;
}
test('Renewal is opt-in, scoped, idle and one attempt per 48h including concurrent checks',async t=>{
 const store=browser(t),c=build(),due=readLife(c).created+48*hour;
 let clock=due-1,calls=0;
 t.mock.method(Date,'now',()=>clock);
 c.generateRaw=async()=>{calls++;return JSON.stringify({motives});};
 const check=(idle=true)=>renewIfDue(()=>c,()=>idle);
 assert.equal(autoState(c).on,false);
 setAuto(c,true);
 assert.equal(autoState(c).due,due);
 assert.equal(await check(),false);
 clock++;
 assert.equal(await check(false),false);
 setChatAllowed(c,false);
 assert.equal(await check(),false);
 setChatAllowed(c,true);
 assert.equal(calls,0);
 assert.deepEqual(await Promise.all([check(),check()]),[true,false]);
 assert.equal(readLife(c).created,clock);
 assert.equal(autoState(c).due,clock+interval);
 clock+=5*interval;
 assert.equal(await check(),true);
 assert.equal(await check(),false);
 assert.equal(calls,2);
 store.clear();
 clock+=interval;
 assert.equal(await check(),false);
});
test('Bad response keeps the deck and cooldown even across disabling and re-enabling',async t=>{
 browser(t);
 const c=build(),old=readLife(c);
 let clock=now+interval,calls=0;
 t.mock.method(Date,'now',()=>clock);
 c.generateRaw=async()=>{calls++;return '{}';};
 const check=()=>renewIfDue(()=>c,()=>true);
 setAuto(c,true);
 assert.equal(await check(),false);
 assert.deepEqual(readLife(c),old);
 assert.equal(autoState(c).failed,true);
 setAuto(c,false);setAuto(c,true);
 clock+=interval-1;
 assert.equal(await check(),false);
 assert.equal(calls,1);
});
test('First automatic set waits for consent and ignores late replies if revoked or chat changed',async t=>{
 browser(t);
 for(const changed of [true,false]){
  const c=build();
  delete c.chatMetadata[LIFE_KEY];
  let calls=0;
  c.generateRaw=async()=>{calls++;if(changed)c.chatId='other';else setAuto(c,false);return JSON.stringify({motives});};
  const check=()=>renewIfDue(()=>c,()=>true);
  assert.equal(await check(),false);
  assert.equal(calls,0);
  setAuto(c,true);
  assert.equal(await check(),false);
  assert.equal(calls,1);
  assert.equal(autoState(c).on,false);
  assert.equal(c.chatMetadata[LIFE_KEY],undefined);
 }
});
test('A new alternative can vary a tied idea without reviving or counting rejected text',()=>{
 const c=build(),deck=readLife(c);
 const alt=message(false,'DISCARDED');
 alt.swipe_info=[{extra:{nocturne_messenger:{offer:{created:deck.created,index:0}}}}];
 c.chat.push(alt);
 const rows=assemble(c,false,'swipe');
 assert.match(block(rows)[0].content,/Желание номер 1/);
 assert.doesNotMatch(JSON.stringify(rows),/DISCARDED/);
 assert.equal(offeredCount(c,deck),0);
 assert.equal(chooseLife(c,3,[],false,now).offer.index,0);
 c.chat[2].mes='Тебя интересует подзорная труба?';
 assert.match(block(assemble(c,false,'swipe'))[0].content,/Желание номер 0/);
});
