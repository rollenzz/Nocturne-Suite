import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTimeContext,parseTimestamp,localParts,duration} from '../modules/time.js';
const msg=(is_user,send_date,extra={})=>({is_user,send_date,mes:'test',...extra});
const now=Date.parse('2026-12-17T13:36:00Z');
const opt={now};
test('local date and day period',()=>{assert.deepEqual(localParts(now),{date:'2026-12-17',time:'16:36',weekday:'четверг',period:'день',offset:'UTC+03:00'});});
test('first greeting does not create invented absence',()=>{const r=buildTimeContext([msg(false,'2026-12-15T08:00:00Z'),msg(true,'2026-12-17T13:35:00Z')],opt);assert.match(r.current,/нет предыдущего сообщения/);assert.doesNotMatch(r.current,/Последняя сохранённая реплика/);assert.equal(r.markers.length,0);});
test('actual interval before new user message',()=>{const r=buildTimeContext([msg(true,'2026-12-17T09:00:00Z'),msg(false,'2026-12-17T09:05:00Z'),msg(true,'2026-12-17T13:35:00Z')],opt);assert.match(r.current,/4 ч\. 35 мин\./);assert.match(r.current,/4 ч\. 30 мин\./);assert.equal(r.markers[0].depth,1);});
test('midnight short gap still marked',()=>{const r=buildTimeContext([msg(true,'2026-12-16T20:59:00Z'),msg(false,'2026-12-16T21:01:00Z')],opt);assert.equal(r.markers.length,1);assert.match(r.markers[0].text,/2026-12-17/);assert.match(r.markers[0].text,/2 мин\./);});
test('short exchange no marker',()=>assert.equal(buildTimeContext([msg(true,now-2000),msg(false,now-1000)],opt).markers.length,0));
test('invalid and future timestamps not fabricated',()=>{const r=buildTimeContext([msg(true,'bad'),msg(false,now+10000),msg(true,now)],opt);assert.match(r.current,/неизвестно/);assert.equal(r.markers.length,0);});
test('no new user turn after character',()=>{const r=buildTimeContext([msg(true,now-3600000),msg(false,now-3500000)],opt);assert.match(r.current,/Нового пользовательского сообщения/);assert.match(r.current,/1 ч\./);});
test('system messages ignored, depth preserves positions',()=>{const r=buildTimeContext([msg(true,now-18000000),msg(false,now-1000),msg(false,now,{is_system:true})],opt);assert.equal(r.markers[0].depth,2);});
test('history disabled and bounded',()=>{const rows=Array.from({length:30},(_,i)=>msg(i%2===0,now-(30-i)*14400000));assert.equal(buildTimeContext(rows,{now,settings:{history:false}}).markers.length,0);const marked=buildTimeContext(rows,opt).markers;
 assert.equal(marked.filter(m=>!m.text.includes('смена дня')).length,6);
 assert.equal(marked.filter(m=>m.text.includes('смена дня')).length,5);
 assert.equal(new Set(marked.map(m=>m.depth)).size,marked.length);});
test('read-only input',()=>{const rows=Object.freeze([Object.freeze(msg(true,now-1000))]);buildTimeContext(rows,opt);assert.equal(rows[0].mes,'test');});
test('legacy parser and epoch formats',()=>{assert.equal(parseTimestamp(String(now)),now);assert.equal(parseTimestamp('old',()=>({isValid:()=>true,valueOf:()=>now})),now);assert.equal(parseTimestamp('bad'),null);assert.equal(duration(-1),'неизвестно');});
test('empty chat',()=>assert.match(buildTimeContext([],opt).current,/Длительность паузы пользователя неизвестна/));
test('empty send uses the delivered character timestamp at the exact ten minute boundary',()=>{
 for (const gap of [0,599999,600000,3600000,86400000]){
  const rows=[msg(true,now-gap-1200000),msg(false,now-gap),msg(true,now,{is_system:true})];
  const r=buildTimeContext(rows,{now,settings:{history:false}});
  assert.equal(r.followup.reopen,gap>=600000);
  assert.equal(r.followup.elapsed,duration(gap));
  assert.equal(r.followup.sinceUser,duration(gap+1200000));
  assert.equal(r.followup.staleUser,true);
  assert.equal(r.markers.length,0);
  assert.doesNotMatch(r.current,/мин\.\./);
 }
});
test('a clock anomaly, greeting or real inbound message never triggers a timed reopening',()=>{
 for(const rows of [
  [msg(false,now-3600000)],[msg(true,now-3600000),msg(false,'bad')],
  [msg(true,now-3600000),msg(false,now+60000)],
  [msg(true,now-30000),msg(false,now-3600000)],
  [msg(true,now-3600000),msg(false,now-1800000),msg(true,now)]
 ])assert.equal(buildTimeContext(rows,opt).followup,null);
 const legacyParser=()=>({isValid:()=>true,valueOf:()=>now-660000});
 const f=buildTimeContext([msg(true,null),msg(false,'legacy')],{now,legacyParser}).followup;
 assert.equal(f.reopen,true);assert.equal(f.sinceUser,null);
});
test('date relative words at the historical turn even deep in the thread',()=>{
 const first=new Date(2025,4,8,12).getTime();
 const history=[msg(true,first-1000),msg(false,first,{mes:'Сегодня событие. PRIVATE'})];
 for(const [depth,days,word] of [[96,1,'вчера'],[142,3,'3 дня назад']]){
  const now=first+days*86400000;
  const rows=history.concat(Array.from({length:depth-1},(_,i)=>msg(i%2===0,now-300000+i*1000)));
  const result=buildTimeContext(rows,{now});
  const marker=result.markers.find(m=>m.depth===depth);
  assert.ok(marker.text.includes('2025-05-08 ('+word+')'));
  assert.match(marker.text,/«сегодня» = 2025-05-08/);
  assert.doesNotMatch(marker.text,/PRIVATE/);
  assert.match(result.current,/план не становится/);
 }
});
test('leap day and year boundary use local civil dates, not elapsed duration',()=>{
 for(const [start,end,prev] of [['2024-02-29','2024-03-01','2024-02-28'],['2024-12-31','2025-01-01','2024-12-30']]){
  const before=Date.parse(start+'T23:59:59'),now=before+2000;
  const r=buildTimeContext([msg(true,before,{mes:'ВЧЕРА, сегодня. Завтра!'}),msg(false,now)],{now});
  for(const [term,date] of [['вчера',prev],['сегодня',start],['завтра',end]])assert.ok(r.markers[0].text.includes('«'+term+'» = '+date));
  assert.ok(r.current.includes('позавчера = '+prev));
  assert.equal(r.markers[1].depth,1);
 }
});
test('an additional calendar anchor dates a plan without assigning outcomes',()=>{
 const r=buildTimeContext([msg(true,now-90000000),msg(false,now-89000000,{mes:'После обеда собираюсь на PRIVATE.'})],opt);
 assert.equal(r.markers.length,1);assert.equal(r.markers[0].depth,1);
 assert.match(r.markers[0].text,/вчера/);assert.doesNotMatch(r.markers[0].text,/PRIVATE|план|состоял/);
});
test('ignore greetings, invalid dates, hidden reasoning, word fragments and rejected alternatives',()=>{
 const t=now-89000000;
 const x=buildTimeContext([msg(false,t-100,{mes:'Сегодня'}),msg(true,t,{mes:'<think>вчера</think> завтрак',swipes:['вчера']}),
  msg(false,t+1,{mes:'позавчерашний'}),msg(true,'bad',{mes:'завтра'}),msg(false,now+1,{mes:'сегодня'})],opt);
 assert.deepEqual(x.markers,[]);
});
test('bounded anchor budget is independent of midnight transitions and ordinary gaps',()=>{
 const rows=Array.from({length:100},(_,i)=>msg(true,now-(100-i)*86400000,{mes:'позавчера и послезавтра'}));
 const x=buildTimeContext(rows,opt).markers;
 assert.equal(x.filter(m=>m.text.includes('смена дня')).length,12);
 assert.equal(x.filter(m=>m.text.includes('«позавчера»')).length,16);
 assert.equal(new Set(x.map(m=>m.depth)).size,x.length);
 assert.match(x.at(-1).text,/«позавчера» = 2026-12-14, «послезавтра» = 2026-12-18/);
});
test('history dates retain calendar anchors without technical bracketed labels',()=>{
 const x=buildTimeContext([msg(true,now-90000000,{mes:'сегодня'}),msg(false,now)],opt);
 assert.equal(x.markers.length,2);
 for(const m of x.markers){assert.doesNotMatch(m.text,/NOCTURNE|TIME MARKER/);assert.doesNotMatch(m.text,/Дата переписки/);}
});
test('Late time and the character’s own prior advice cannot imply a wish to end the conversation',()=>{
 const late=Date.parse('2026-12-17T20:50:00Z');
 for(const user of [true,false]){
  const r=buildTimeContext([msg(true,late-1800000),msg(false,late-1200000),msg(user,late-60000)],{now:late});
  assert.match(r.current,/23:50/);
  assert.match(r.current,/актуальный повод с её стороны/);
  assert.match(r.current,/просит или вы так договорились/);
  assert.match(r.current,/Твой прошлый совет таким поводом не служит/);
 }
});
