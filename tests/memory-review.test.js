import test from 'node:test';
import assert from 'node:assert/strict';
import {collectMessages,makeCursor,memoryWindow,parseReview,filterRecords,nextBatch} from '../modules/memory-core.js';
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
 assert.throws(()=>read({sources:[1]}));assert.throws(()=>read({sources:[82]}));
 const r=read({});
 assert.equal(r.summary,'short');assert.equal(r.records[0].summary,undefined);
 assert.deepEqual(filterRecords(r.records,{0:{content:'example'}}),[]);
 assert.deepEqual(filterRecords([{...m,uid:1}],{1:{content:'old',nocturne:{locked:true}}}),[]);
 assert.equal(parseReview('{"summary":"ok","create":[]}',rows).records.length,0);
 assert.throws(()=>parseReview('oops',rows));
});
