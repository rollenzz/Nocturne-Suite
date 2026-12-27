import test from 'node:test';
import assert from 'node:assert/strict';
import {compareInput,directFormat,attachFormat,rhythmMark} from '../modules/rhythm.js';
import {draftProfile,retryCue} from '../modules/variation.js';
const c={characters:[{name:'Алекс'}],characterId:0};
const format=(mes,content=mes,extra={})=>{
 const msg={mes,extra},row={role:'user',content};
 return directFormat(c,msg,row,compareInput(msg,row));
};

test('Only a standalone address has the one-word format, with dynamic names',()=>{
 assert.equal(format('  алЕкС… '),'call');
 assert.equal(format('АЛЕКС?','Автор: АЛЕКС?'),'call');
 assert.equal(format('Алекс','Але\u200bкс'),'call');
 assert.equal(format('Алекс',[{type:'text',text:'Але'},{type:'text',text:'кс'}]),'call');
 assert.equal(format('Зачем?'),'brief');
 assert.equal(format('Алекс, зачем?'),'brief');
 assert.equal(format('Расскажи обо всём в подробностях.'),'open');
 assert.equal(format('Алекс','АЛЬТЕРНАТИВА'),'flex');
 assert.equal(format('Алекс','Алекс, помоги!'),'flex');
 assert.equal(format('Алекс','[NOCTURNE:CHESS_TURN]'),null);
 assert.equal(format('Алекс','Алекс',{media:[{}]}),null);
 assert.equal(format('Алекс','Алекс',{nocturne_messenger:{reply:'one'}}),null);
 assert.equal(format('Алекс',[{type:'text',text:'Алекс'},{type:'image_url'}]),null);
 assert.equal(format('[STICKER:test]'),null);
});
test('Turn format lives in the system head once. No user text, forced answer, or length limit',()=>{
 const rows=[{role:'system',content:'Main'},{role:'user',content:'PRIVATE'}];
 const data={messages:rows,max_tokens:4000},backup=structuredClone(data);
 assert.ok(attachFormat(data,1,'call'));
 assert.equal(attachFormat(data,2,'call'),false);
 assert.equal(data.messages[1].role,'system');
 assert.ok(data.messages[1].content.includes(rhythmMark));
 assert.doesNotMatch(data.messages[1].content,/PRIVATE|Алекс|м\?/i);
 assert.equal(data.messages.at(-1),rows[1]);
 assert.deepEqual(rows,backup.messages);assert.equal(data.max_tokens,4000);
});
test('Repeated questions are detectable across unlike openings without retaining old drafts',()=>{
 const a='PRIVATE. Продолжить?', b='HIDDEN! Что скажешь?';
 const d=draftProfile({mes:b,swipes:[a,b]});
 assert.equal(d.repeated,false);assert.equal(d.questionTail,true);
 assert.match(retryCue(d),/встречный вопрос/);
 assert.doesNotMatch(JSON.stringify(d)+retryCue(d),/PRIVATE|HIDDEN/);
 assert.equal(draftProfile({mes:a,swipes:[a]}).questionTail,false);
 assert.equal(draftProfile({mes:'Где?',swipes:['Зачем?','Где?']}).questionTail,false);
});
