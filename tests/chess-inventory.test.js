import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess/chess.js';
import {inventory} from '../modules/chess-tactics.js';
import {boardContext,keyFor} from '../modules/chess-core.js';
import {momentFor,makeMoment,markSpoken} from '../modules/chess-talk.js';

test('возможные ходы передаются без распознавания формулировки',()=>{
 const text=boardContext({moves:['e2e4'],player:'w',mode:'normal',status:'active',errors:[]},{topic:false});
 assert.ok(text.includes('Легальные ходы сейчас'));
 assert.ok(!text.includes('Проверенный вариант'));
});

test('снятого ферзя нет в списке фигур',()=>{
 const text=inventory(new Chess('2r1kb1r/1p1n1ppp/p5b1/3pp3/8/N7/PPPK1BPP/R2Q3R b k - 0 1'));
 const black=text.split('Чёрные:')[1];
 assert.ok(black.includes('ладья c8'));
 assert.ok(!black.includes('ферзь'));
});

test('в обучении плохая позиция вызывает совет, в обычной партии нет',()=>{
 const g={id:'x',moves:['e2e4','e7e5'],player:'w',mode:'learn',status:'active',errors:[],decided:0};
 g.insight={key:keyFor(g),cp:-400,best:'g1f3',line:['g1f3']};
 assert.equal(momentFor(g),'trouble');
 assert.match(makeMoment(g,'trouble').context,/Проверенный вариант/);
 assert.equal(momentFor(g,'off'),null);
 markSpoken(g,Date.now(),'trouble');
 assert.notEqual(momentFor(g),'trouble');
 delete g.troubleAt;g.mode='casual';
 assert.notEqual(momentFor(g),'trouble');
});
