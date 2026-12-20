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
test('history disabled and bounded',()=>{const rows=Array.from({length:30},(_,i)=>msg(i%2===0,now-(30-i)*14400000));assert.equal(buildTimeContext(rows,{now,settings:{history:false}}).markers.length,0);assert.equal(buildTimeContext(rows,opt).markers.length,6);});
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
