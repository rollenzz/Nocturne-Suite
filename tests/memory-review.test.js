import test from 'node:test';
import assert from 'node:assert/strict';
import {collectMessages,makeCursor,memoryWindow,parseReview,filterRecords,nextBatch,validateDrafts,analyzerMemories,queueInfo,canUpdate,validateResult} from '../modules/memory-core.js';
const rows=collectMessages(Array.from({length:84},(_,i)=>({mes:String(i),is_user:i%2===1,is_system:i===11})),Infinity);
test('recent range uses last visible messages, independently from progress',()=>{
 const cursor=makeCursor(rows,60);
 for(const n of [10,25,50]){
  const review=memoryWindow(rows,cursor,n);
  assert.equal(review.progress,null);
  assert.deepEqual(review.rows,rows.slice(-n));
 }
 assert.equal(memoryWindow(rows,cursor).rows[0].id,rows[60].id);
 assert.equal(memoryWindow(rows.slice(-4),null,50).rows.length,4);
 assert.throws(()=>memoryWindow(rows,cursor,500));
});
test('swipe pauses queue, reread still works, no progress mutation',()=>{
 const cursor=makeCursor(rows,65),edited=structuredClone(rows);
 edited[30].text='changed';
 assert.throws(()=>memoryWindow(edited,cursor));
 assert.equal(memoryWindow(edited,cursor,25).rows.length,25);
 assert.equal(nextBatch(rows,cursor).remaining,rows.length-65);
});
test('summary is display only, validation still checks sources, locks and duplicates',()=>{
 const m={type:'personal',title:'Title',content:'Example',keywords:['one','two','three'],sources:[83]};
 const read=changes=>parseReview(JSON.stringify({summary:'short',create:[{...m,...changes}]}),rows.slice(-10));
 for(const invalid of [{sources:[1]},{sources:[82]},{keywords:['only']}]){
  const result=read(invalid);
  assert.equal(result.summary,'short');assert.ok(result.warning);assert.deepEqual(result.records,[]);
 }
 const r=read({});
 assert.equal(r.summary,'short');assert.equal(r.records[0].summary,undefined);
 assert.deepEqual(filterRecords(r.records,{0:{content:'example'}}),[]);
 assert.deepEqual(filterRecords([{...m,uid:1}],{1:{content:'old',nocturne:{locked:true}}}),[]);
 assert.equal(parseReview('{"summary":"ok","create":[]}',rows).records.length,0);
 assert.throws(()=>parseReview('oops',rows));
});
test('disabled entry leaves no fields in analyzer payload and remains blocked locally',()=>{
 const entries={1:{uid:1,disable:true,content:'secret',comment:'hidden',key:['foo'],nocturne:{chatId:'x'}},2:{uid:2,disable:false,content:'kept',comment:'visible',key:['bar'],nocturne:{locked:true}}};
 assert.deepEqual(analyzerMemories(entries),[{uid:2,title:'visible',content:'kept',keywords:['bar'],locked:true}]);
 assert.deepEqual(filterRecords([{content:'secret'},{uid:1,content:'new'}],entries),[]);
});
test('manual edits lock both new records and updates. Model flags do not control locks',()=>{
 const original={type:'personal',title:'Test',content:'Alpha',keywords:['a','b','c'],sources:[83]};
 const update={...original,uid:22};
 for(const patch of [{title:'Different'},{content:'Manual'},{keywords:['one','two','three']}]){
  const result=validateDrafts([{original:update,value:{...update,...patch}},{original,value:{...original,...patch}}],rows);
  assert.equal(result[1].uid,22);assert.ok(result.every(v=>v.locked));
  assert.equal(canUpdate({nocturne:{locked:result[0].locked}}),false);
 }
 assert.equal(validateDrafts([{original,value:{...original,locked:true}}],rows)[0].locked,undefined);
 assert.throws(()=>validateDrafts([{original,value:{...original,keywords:[]}}],rows));
});
test('preview keeps the summary when the batch is invalid, auto never accepts partial data',()=>{
 const create=[{type:'personal',title:'ok',content:'example',keywords:['a','b','c'],sources:[83]},{}];
 const r=parseReview(JSON.stringify({summary:'usable',create}),rows);
 assert.equal(r.summary,'usable');assert.ok(r.warning);assert.deepEqual(r.records,[]);
 assert.throws(()=>validateResult(JSON.stringify({create}),rows));
 assert.throws(()=>parseReview(JSON.stringify({create}),rows));
});
test('backlog reports remaining batches, partial progress and next action',()=>{
 assert.match(queueInfo({remaining:120},true),/по 50: 2/);
 assert.match(queueInfo({remaining:70},true),/после ответа/);
 assert.match(queueInfo({remaining:70},false),/вручную: 2/);
 assert.match(queueInfo({remaining:49},true),/сообщений: 1/);
 assert.equal(queueInfo({remaining:0},true),'');
 assert.equal(queueInfo({remaining:120,changed:true},true),'');
});

test('edited row 72 of 180 restores at 50 without skipping unprocessed messages',()=>{
 const all=Array.from({length:180},(_,id)=>({id,role:'user',text:String(id)}));
 const cursor=makeCursor(all,100);
 assert.equal(nextBatch(all,cursor).start,100);
 all[71].text='edited';
 const paused=nextBatch(all,cursor);
 assert.equal(paused.recover,50);
 const restored=nextBatch(all,makeCursor(all,paused.recover));
 assert.equal(restored.rows[0].id,50);
 assert.equal(restored.remaining,130);
 assert.equal(nextBatch(all.slice(0,40),cursor).recover,0);
 assert.equal(nextBatch(all.slice(0,65),cursor).recover,50);
});
test('new markers distinguish emoji, old markers still validate',()=>{
 const before=[{id:1,role:'user',date:null,text:'😀'}];
 const after=[{...before[0],text:'😢'}];
 const old={count:1,hash:'bee9f821'};
 assert.equal(nextBatch(before,old).changed,false);
 assert.equal(nextBatch(after,makeCursor(before,1)).changed,true);
 assert.equal(nextBatch(before,{count:1,hash:'bad'}).recover,0);
 assert.throws(()=>makeCursor(before,2));
});
