import test from 'node:test';
import assert from 'node:assert/strict';
import {episode,afterglow} from '../modules/appraisal.js';
import {applyMood} from '../modules/mood.js';
import {toggleReaction} from '../modules/messenger-core.js';
import {setChatAllowed} from '../modules/scope.js';

const at=t=>+new Date(2026,1,1,23,30)+t*60000;
const row=(is_user,mes,t)=>({is_user,mes,send_date:at(t)});
const u=(s,t)=>row(true,s,t),a=(s,t)=>row(false,s,t);
function make(...chat){
 const c={mainApi:'openai',chatId:'test',chat,characterId:0,characters:[{avatar:'test'}],extensionSettings:{},saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 return c;
}
function cue(c,now=at(600),type='normal'){
 const history=c.chat.slice(0,c.chat.length-Number(type==='swipe'));
 const data={type,messages:[{role:'system',content:'[NOCTURNE:DIALOGUE]'}, {role:'system',content:'other'},
  ...history.map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))]};
 const before=structuredClone(data.messages);
 assert.equal(applyMood(c,data,now),true);
 assert.equal(applyMood(c,data,now),false);
 const [extra]=data.messages.splice(2,1);
 assert.equal(extra.role,'system');
 assert.match(extra.content,/^\[NOCTURNE:APPRAISAL\]/);
 assert.deepEqual(data.messages,before);
 return extra.content;
}
const waiting=()=>make(u('',0),a('Я волнуюсь.',10),a('Ты там в порядке?',52),a('Эй.',76),u('Как жаль, что мы далеко. Хочу к тебе.',100));
test('A pending question is answered, while the reason for concern can persist',()=>{
 const c=waiting(),e=episode(c,c.chat.length,at(200));
 assert.equal(e.span,100*60000);
 assert.equal(e.waiting,90*60000);
 assert.equal(e.lag,24*60000);
 assert.equal(e.count,3);
 assert.deepEqual(e.beats,['2026-02-01 23:40','00:22','00:46']);
 const v=cue(c);
 for(const re of [/облегчение/,/тоска/,/не спорь/,/Прежние занятия/,/1 ч. 40 мин./,/1 ч. 30 мин./,/24 мин./])assert.match(v,re);
 c.chat.at(-1).mes='Мне плохо.';
 assert.match(cue(c),/облегчение/);assert.match(cue(c),/ей тяжело/);
 c.chat.at(-1).mes='Оставь меня в покое.';
 assert.doesNotMatch(cue(c),/облегчение|тоска/);
 c.chat.at(-1).mes='Я в опасности';
 assert.match(cue(c),/безопасност/);assert.doesNotMatch(cue(c),/облегчение/);
});
test('Retries cannot lengthen a wait, expose a rejected message or count it as a beat',()=>{
 const c=waiting(),first=cue(c,at(100));
 assert.equal(cue(c,at(1000),'regenerate'),first);
 c.chat.push({...a('PRIVATE',200),swipes:Array(12).fill('Я зол. PRIVATE')});
 assert.equal(cue(c,at(900),'swipe'),first);
 c.chat.splice(1,3,a('Ок.',50));
 assert.doesNotMatch(cue(c,at(900),'swipe'),/облегчение/);
});
test('Silence alone, planned breaks and reactions are different from an unanswered appeal',()=>{
 const c=make(u('Буду занята',0),a('Понял.',1),a('Уже вечер.',100),u('Привет',101));
 assert.doesNotMatch(cue(c),/облегчение|игнорировали|раздражение/);
 const idle=make(u('Так',0),a('Договорились',5),u('Я тут',340));
 assert.doesNotMatch(cue(idle),/облегчение|злость|тоска/);
 const reacted=waiting();toggleReaction(reacted.chat[1],'❤️',reacted.chat[3]);
 assert.match(cue(reacted),/реакцией/);assert.doesNotMatch(cue(reacted),/облегчение|до ответа прошло 1 ч/);
});
test('Chronology rejects untrustworthy clocks, system rows and automated board reports',()=>{
 const c=waiting();
 c.chat.splice(1,0,{...a('Я волнуюсь.',8),is_system:true},{...a('Шах.',9),extra:{nocturne_chess_turn:{source:'chess_auto'}}});
 assert.equal(episode(c,c.chat.length,at(200)).count,3);
 for(const invalid of [null,'bad',at(101),at(-1)]){
  c.chat[3].send_date=invalid;
  assert.equal(episode(c,c.chat.length,at(200)).span,null);
  assert.doesNotMatch(cue(c),/мин\.|прошло |отправок/);
 }
});
test('Expectations change how the same outcome is received, without quoting the chat',()=>{
 const c=make(u('Жду ответа. PRIVATE',0),a('Можешь потом рассказать?',1),u('Меня приняли!',60));
 const win=cue(c);
 assert.match(win,/исход был открыт/);assert.match(win,/порадоваться/);assert.doesNotMatch(win,/PRIVATE/);
 c.chat[0].mes='Доброе утро';
 assert.doesNotMatch(cue(c),/исход был открыт/);
 c.chat[2].mes='Меня не приняли. Хахаха.';
 const mixed=cue(c);
 assert.match(mixed,/сочувствие/);assert.match(mixed,/весельем/);assert.doesNotMatch(mixed,/порадоваться/);
 c.chat[2].mes='Не поверишь!';
 assert.match(cue(c),/любопытству/);
 c.chat[2].mes='Он написал «я выиграла»';
 assert.doesNotMatch(cue(c),/порадоваться/);
});
test('An expressed feeling can color a short uptake or follow-up without taking over a new subject',()=>{
 const c=make(u('Вот так',0),a('Я очень рад за нас.',5),u('Правда?',6));
 assert.match(cue(c),/звучать радость/);
 assert.match(afterglow(c,2,at(7)),/радость/);
 assert.equal(afterglow(c,2,at(50)),'');
 c.chat[1].mes='Ты меня рассмешила.';
 assert.match(cue(c),/звучать веселье/);
 c.chat[2].mes='А что на ужин?';
 assert.doesNotMatch(cue(c),/звучать веселье/);
 c.chat[2]=u('Правда?',100);
 assert.doesNotMatch(cue(c),/звучать веселье/);
});
test('A resolved wait does not restart when she answers again or asks for a different topic',()=>{
 const c=waiting();
 assert.match(cue(c),/облегчение/);
 c.chat.push(a('Я волновался.',101),u('Я хочу рассказать про музыку.',102));
 assert.doesNotMatch(cue(c),/облегчение|2 ч\.|исчерпаны/);
 c.chat.push(a('Слушаю',103),u('Не хочу, чтобы ты был рядом.',104));
 assert.doesNotMatch(cue(c),/желание быть с ней/);
});
