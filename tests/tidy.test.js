import test from 'node:test';
import assert from 'node:assert/strict';
import {beaconWindow,collectMessages,makeCursor,reviewDrafts} from '../modules/memory-core.js';
import {attachDays} from '../modules/time.js';
import {displayEmoji,prepareMessenger} from '../modules/messenger-core.js';
import {finishTurn,prepareTurn,trackDayTags} from '../modules/turn.js';
import {collection,promptFor} from '../modules/chess-bridge.js';
import {createGame,agree} from '../modules/chess-core.js';
import {setChatAllowed} from '../modules/scope.js';

const now=+new Date(2027,0,2,0,15);
const history=n=>Array.from({length:n},(_,i)=>({is_user:i%2===0,mes:'text '+i,send_date:now-100000+i}));
const all=chat=>collectMessages(chat,Infinity);
test('One review spans all new rows including the tail. No chat text in bookmarks',()=>{
 const first=beaconWindow(all(history(82)));
 assert.equal(first.start,32);assert.equal(first.rows.length,50);
 const bookmark=JSON.parse(JSON.stringify(first.progress));
 assert.doesNotMatch(JSON.stringify(bookmark),/text /);
 assert.equal(beaconWindow(all(history(82)),[bookmark]).rows.length,0);
 const next=beaconWindow(all(history(187)),[bookmark]);
 assert.equal(next.number,2);
 assert.deepEqual(next.groups.map(g=>g.length),[50,50,5]);
 assert.deepEqual(next.groups.flat(),all(history(187)).slice(82));
});
test('Old swipes, deletions, edits to the endpoint and lost anchors',()=>{
 const data=history(100),mark=beaconWindow(all(data.slice(0,89))).progress;
 data[16].mes='changed';data.splice(7,1);
 let plan=beaconWindow(all(data),[mark]);
 assert.equal(plan.rows[0].text,'text 89');assert.equal(plan.mode,'next');
 data[87].mes='replacement';
 plan=beaconWindow(all(data),[mark]);
 assert.equal(plan.mode,'adjusted');assert.equal(plan.rows[0].text,'replacement');
 data.splice(85,3);
 plan=beaconWindow(all(data),[mark]);
 assert.equal(plan.mode,'date');assert.equal(plan.rows.length,11);
});
test('Valid cursor continues, an obsolete cursor cannot block the next review',()=>{
 const rows=all(history(101)),cursor=makeCursor(rows,16);
 assert.equal(beaconWindow(rows,[],cursor).rows[0].id,16);
 rows[0].text='edited';
 assert.equal(beaconWindow(rows,[],cursor).start,0);
});
test('Review validates each call and disallows conflicting updates',()=>{
 const groups=beaconWindow(all(history(110)),[beaconWindow(all(history(4))).progress]).groups;
 const card=(id,uid)=>{const entry={type:'personal',title:'Title',content:'Record '+id,keywords:['one','two','three'],sources:[id],...(uid==null?{}:{uid})};return {original:entry,value:entry};};
 const list=Array.from({length:12},(_,i)=>card(4+i*2));
 assert.equal(reviewDrafts([...list,card(54)],groups).length,13);
 assert.throws(()=>reviewDrafts([card(4,1),card(54,1)],groups),/один вариант/);
 const changed=card(4);changed.value={...changed.original,sources:[54]};
 assert.throws(()=>reviewDrafts([changed],groups),/источник/);
});

function fixture(){
 const chat=[
  {is_user:true,mes:'PRIVATE сегодня',send_date:+new Date(2026,11,31,23,55)},
  {is_user:false,mes:'<think>secret</think>Завтра',send_date:+new Date(2026,11,31,23,58)},
  {is_user:true,mes:'вчера',send_date:+new Date(2027,0,1,0,1)},
  {is_user:false,mes:'котёнок',send_date:now-5000},
  {is_user:true,mes:'обними меня',send_date:now-1000}
 ];
 const ctx={chat,mainApi:'openai',chatId:'test',characterId:0,characters:[{avatar:'test'}],extensionSettings:{},saveSettingsDebounced(){}};
 setChatAllowed(ctx,true);
 const data={type:'normal',model:'gemini-flash',chat_completion_source:'vertexai',messages:[
  {role:'system',content:'[NOCTURNE:DIALOGUE]'},
  {role:'user',name:'example_user',content:'PRIVATE сегодня'},
  ...chat.map(m=>({role:m.is_user?'user':'assistant',content:m.mes.replace(/^.*<\/think>/,'')}))
 ]};
 return {ctx,data};
}
test('New year across midnight and messenger refs survive without changing stored history',()=>{
 const {ctx,data}=fixture(),before=structuredClone(ctx.chat);
 prepareMessenger(ctx,data);
 const last=data.messages.at(-1),first=data.messages.find(m=>m.role==='user'&&!m.name);
 first.content=[{type:'text',text:first.content},{type:'image_url',image_url:{url:'x'}}];
 assert.equal(attachDays(ctx,data,now),3);
 const dates=data.messages.find(r=>r.content?.startsWith?.('[NOC:DAYS]')).content;
 assert.match(dates,/2026-12-31 \(позавчера\).*сегодня=2026-12-31.*завтра=2027-01-01/);
 assert.match(dates,/2027-01-01 \(вчера\).*вчера=2026-12-31/);
 assert.doesNotMatch(dates,/PRIVATE|secret/);
 const parts=data.messages.find(r=>Array.isArray(r.content)).content;
 assert.match(first.content[0].text,/^\[m\d+\]/);
 assert.equal(parts[0].text,'[d1] '+first.content[0].text);assert.equal(parts[1].image_url.url,'x');
 assert.equal(data.messages.find(r=>r.name).content,'PRIVATE сегодня');
 assert.deepEqual(ctx.chat,before);assert.equal(data.messages.at(-1),last);
 const submitted=structuredClone(data);attachDays(ctx,data,now);assert.deepEqual(data,submitted);
});
test('No date injection on technical or same-day turns, no rejected alternative in swipe',()=>{
 for(const option of [{json_schema:{}},{type:'quiet'},{}]){
  const {ctx,data}=fixture();Object.assign(data,option);
  if(!Object.keys(option).length)ctx.chat.forEach(m=>m.send_date=now-1);
  const old=structuredClone(data);attachDays(ctx,data,now);assert.deepEqual(data,old);
 }
 const {ctx,data}=fixture();
 ctx.chat.push({is_user:false,mes:'DRAFT',send_date:now-15,swipes:['SECRET']});
 data.type='swipe';attachDays(ctx,data,now);
 assert.doesNotMatch(JSON.stringify(data),/DRAFT|SECRET/);
 assert.equal(data.messages.at(-1).content,'обними меня');
});
test('Only fresh Flash echo of an assigned date tag is stripped',()=>{
 for(const tag of ['[d1]','[d9]']){
  const {ctx,data}=fixture();
  prepareTurn(ctx,data);trackDayTags(attachDays(ctx,data,now));
  const mes=tag+' ответ';
  ctx.chat.push({is_user:false,mes,swipes:[mes]});
  finishTurn(ctx,5,'normal');
  assert.equal(ctx.chat[5].mes,tag==='[d1]'?'ответ':mes);
  assert.equal(ctx.chat[5].swipes[0],ctx.chat[5].mes);
 }
});
test('A personal message during play receives no chess style instructions',()=>{
 const {ctx,data}=fixture(),game=createGame('bot',{player:'w'});
 agree(game,'user',true);collection(ctx,true).games.push(game);
 prepareTurn(ctx,data);promptFor(ctx,data,{activeBoard:true});
 const sys=data.messages.filter(r=>r.role==='system').map(r=>r.content).join(' ');
 assert.match(sys,/NOCTURNE:BOARD/);
 assert.doesNotMatch(sys,/повторного обращения|прозвищ|Можно спросить/);
});
test('Legacy hearts and emoji hearts look the same',()=>{
 assert.equal(displayEmoji('❤'),'❤️');assert.equal(displayEmoji('❤️'),'❤️');assert.equal(displayEmoji('👍🏻'),'👍🏻');
});

test('an old dated bookmark recovers all 500 later messages after its anchors were deleted',()=>{
 const rows=all(history(590)),mark=beaconWindow(rows.slice(0,90)).progress;
 const remaining=[...rows.slice(0,87),...rows.slice(90)];
 const plan=beaconWindow(remaining,[mark]);
 assert.equal(plan.rows.length,500);
 assert.equal(plan.rows[0].id,90);
 assert.equal(plan.groups.length,10);
 assert.deepEqual(beaconWindow(remaining,[{number:3,anchors:[]}]).rows,remaining);
});
