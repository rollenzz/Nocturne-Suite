import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyPresence,VOICE} from '../modules/presence.js';
import {setChatAllowed} from '../modules/scope.js';

const now=Date.parse('2026-03-05T12:00:00Z');
const row=(is_user,mes,min)=>({is_user,mes,send_date:now-min*60000});
function run(chat,head='[NOCTURNE:DIALOGUE]'){
 const c={mainApi:'openai',chatId:'t',characterId:0,characters:[{avatar:'a'}],chat,extensionSettings:{nocturne_suite:{}},saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const data={type:'normal',messages:[{role:'system',content:head},{role:'assistant',content:'x'},{role:'user',content:chat.at(-1).mes}]};
 const done=applyPresence(c,data,now);
 return {done,text:done?data.messages[1].content:''};
}
test('A direct reply gets the voice line and the facts, never a mood or a script',()=>{
 for(const mes of ['плохо мне очень','спокойной ночи','я в бешенстве']){
  const {text}=run([row(true,'привет',200),row(false,'ты как?',150),row(false,'эй',100),row(true,mes,0)]);
  assert.ok(text.includes(VOICE));
  assert.match(text,/3 ч\. 20 мин/);assert.match(text,/отправил сообщений: 2/);
  assert.doesNotMatch(text,new RegExp(mes));
 }
});
test('No facts for an ordinary quick exchange, nothing without the preset marker',()=>{
 const chat=[row(true,'привет',2),row(false,'привет',1),row(true,'как ты',0)];
 assert.equal(run(chat).text,'[NOCTURNE:PRESENCE]\n'+VOICE);
 assert.equal(run(chat,'other').done,false);
});
