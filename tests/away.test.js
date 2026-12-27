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
