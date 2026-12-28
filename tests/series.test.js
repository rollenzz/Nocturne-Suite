import test from 'node:test';
import assert from 'node:assert/strict';
import {readSeries,seriesSize} from '../modules/series.js';
import {opener,attachFormat} from '../modules/rhythm.js';

test('Delimiters are explicit, not punctuation, blank lines, inline quotes or fenced code',()=>{
 for(const body of ['Один. Два!','Один\n\nДва','Скопируй [[BUBBLE]] сюда','~~~\n[[BUBBLE]]\n~~~','> [[BUBBLE]]']){
  assert.deepEqual(readSeries(body),{body});
 }
 const a=readSeries('Один\n[[bubble]]\nДва\n[STICKER:test]');
 assert.deepEqual(a,{body:'Один\n\nДва\n[STICKER:test]',series:[1,1]});
 assert.equal(seriesSize({is_user:false,mes:a.body},a),2);
 assert.equal(seriesSize({is_user:false,mes:'Edit'},a),1);
 assert.equal(seriesSize({is_user:true,mes:a.body},a),1);
});
test('Extra or dangling sends never drop prose or create an empty bubble',()=>{
 assert.deepEqual(readSeries('[[BUBBLE]]\nОдин\n[[BUBBLE]]'),{body:'Один'});
 assert.deepEqual(readSeries(['A','B','C','D'].join('\n[[BUBBLE]]\n')),{body:'A\n\nB\n\nC\n\nD'});
});
test('A new turn has no retrospective repair or mandatory storytelling instruction',()=>{
 const d={messages:[{role:'system',content:'head'},{role:'user',content:'body'}]};
 attachFormat(d,1,'open');
 assert.doesNotMatch(d.messages[1].content+opener('',''),/отделался|в запрошенных подробностях|рассказать конкретный эпизод/);
});
test('A separate trailing sticker belongs to the last send',()=>{
 assert.deepEqual(readSeries('A\n[[BUBBLE]]\nB\n[[BUBBLE]]\n[STICKER:abc]'),{body:'A\n\nB\n[STICKER:abc]',series:[1,1]});
});

test('Opt-in plain paragraphs preserve bytes and keep the last sticker attached',()=>{
 const body='Один.\r\n\r\nДва.\r\n\r\nТри.';
 assert.deepEqual(readSeries(body),{body});
 assert.deepEqual(readSeries(body,true),{body,series:[1,1,1]});
 const sticker=body+'\n\n[STICKER:abc]';
 assert.deepEqual(readSeries(sticker,true),{body:sticker,series:[1,1,2]});
 for(const text of ['A\nB','A\n\n> B','A\n\n1. B','~~~\n\n~~~','A\n\n[STICKER:abc]','A\n\nB\n\nC\n\nD']){
  assert.deepEqual(readSeries(text,true),{body:text});
 }
});
