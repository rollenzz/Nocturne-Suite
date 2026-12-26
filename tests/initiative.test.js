import test from 'node:test';
import assert from 'node:assert/strict';
import {occasion,OCCASIONS} from '../modules/initiative.js';

test('соседние свайпы получают разные поводы, круг замыкается',()=>{
 for(let n=0;n<20;n++)assert.notEqual(occasion(n),occasion(n+1));
 assert.equal(occasion(OCCASIONS.length),occasion(0));
});
