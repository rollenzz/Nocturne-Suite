import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTimeContext} from '../modules/time.js';

const hour=3600000,now=Date.parse('2026-12-27T16:00:00Z');
const at=ago=>new Date(now-ago).toISOString();
const chat=(user,bot)=>[{is_user:true,mes:'спокойной ночи',send_date:at(user)},{is_user:false,mes:'спи',send_date:at(bot)}];

test('пропажа считается от её сообщения, а не от его последней реплики',()=>{
 assert.equal(buildTimeContext(chat(20*60000,19*60000),{now}).followup.away,false);
 assert.equal(buildTimeContext(chat(16*hour,16*hour),{now}).followup.away,true);
 assert.equal(buildTimeContext(chat(16*hour,15*60000),{now}).followup.away,true);
});

test('Session break requires both a long pause and the start of a new local morning',()=>{
 const morning=+new Date(2026,1,2,9);
 const session=(start,end=morning,settings={})=>buildTimeContext([
  {is_user:true,send_date:start-1000},{is_user:false,send_date:start}
 ],{now:end,settings}).followup.freshSession;
 assert.ok(session(morning-7*hour));
 assert.ok(session(morning-24*hour));
 assert.equal(session(morning-3*hour),false);
 assert.equal(session(morning,morning+6*hour),false);
 assert.equal(session(morning-4*hour),false);
 assert.ok(session(morning-4*hour-1));
 assert.equal(session(morning-7*hour,morning,{gapHours:8}),false);
 assert.equal(session(+new Date(2026,1,1,23,55),+new Date(2026,1,2,0,10)),false);
 assert.equal(buildTimeContext(chat(10*hour,20*60000),{now}).followup.freshSession,false);
 assert.equal(buildTimeContext([{is_user:true,send_date:null},{is_user:false,send_date:morning-7*hour}],{now:morning}).followup.freshSession,false);
});
