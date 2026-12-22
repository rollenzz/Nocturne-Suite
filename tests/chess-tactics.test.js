import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess/chess.js';
import {briefReaction,exchange,threats,tactics} from '../modules/chess-tactics.js';
import {collection,stamp,promptFor} from '../modules/chess-bridge.js';
import {createGame,agree,play,position,boardContext} from '../modules/chess-core.js';
import {momentFor,makeMoment} from '../modules/chess-talk.js';
import {setChatAllowed} from '../modules/scope.js';

function setup(moves='e2e4 d7d5 d1h5 g8f6',player='w'){
 const c={mainApi:'openai',chatId:'test',characterId:0,characters:[{avatar:'test'}],extensionSettings:{},
  chat:[{is_user:false,mes:'Играем.',send_date:1},{is_user:true,mes:'ой..',send_date:2}],saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const g=createGame('bot',{player});agree(g,'user',true);collection(c,true).games.push(g);
 for(const uci of moves.split(' '))assert.ok(play(g,position(g).turn()===player?'user':'bot',uci));
 g.moveAnchor=stamp(c.chat[0]);
 function sys(s,type='normal',activeBoard=true){
  c.chat[1].mes=s;
  const data={type,messages:[{role:'assistant',content:'Играем.'},{role:'user',content:s}]};
  const text=promptFor(c,data,{activeBoard});assert.ok(text);
  assert.equal(data.messages.at(-1).content,s);
  return data.messages[0].content;
 }
 return {c,g,sys};
}
test('An attack on a queen can prompt a comment before capture. The reaction needs no advice or fake user row',()=>{
 const {c,g,sys}=setup();
 assert.equal(momentFor(g),'queenAttack');
 assert.match(makeMoment(g,'queenAttack').context,/Твой конь на f6 атакует её ферзя на h5/);
 for(const s of ['ой..','о нет...','😱','блин!','О НЕЕЕТ😭']){
  assert.ok(briefReaction(s));
  const ctx=sys(s);
  assert.match(ctx,/короткая реакция/);assert.match(ctx,/под ударом всё ещё на доске/);
  assert.doesNotMatch(ctx,/Легальные ходы|Возможный размен/);
 }
 assert.equal(c.chat.length,2);
 c.chat.push({is_user:false,mes:'Вариант'});
 assert.match(sys('ой..','swipe'),/короткая реакция/);
});
test('Role inversion, no stale emphasis and no coaching during a serious game',()=>{
 const {g,c,sys}=setup('e2e4 d7d5 e4d5 d8d5 b1c3','b');
 assert.match(sys('ой'),/Твой конь на c3 атакует её ферзя на d5/);
 assert.match(sys('что теперь делать?'),/Легальные ходы/);
 assert.doesNotMatch(sys('ой, у меня курьер'),/короткая реакция|Легальные ходы/);
 g.mode='serious';
 assert.doesNotMatch(sys('подскажи ход'),/Легальные ходы|Возможный размен/);
 c.chat[0].send_date=7;assert.doesNotMatch(sys('ой'),/короткая реакция/);
 c.chat[0].send_date=1;g.movedAt-=200000;assert.doesNotMatch(sys('ой'),/короткая реакция/);
 assert.doesNotMatch(sys('что делать?','normal',false),/Легальные ходы/);
 assert.doesNotMatch(boardContext(g,{ply:4,review:true}),/конь на c3/);
});
test('Countercapture is a checked hypothetical branch. The live board does not change',()=>{
 const p=new Chess('5k2/7r/5n2/6Q1/7P/8/8/6K1 b - - 0 1');
 const last=p.move('Rh5'),fen=p.fen(),hits=threats(p,last);
 assert.equal(hits[0].target,'q');
 assert.match(tactics(p,last,'w'),/Твоя ладья на h5 атакует её ферзя на g5/);
 assert.match(tactics(p,last,'b'),/Её ладья на h5 атакует твоего ферзя на g5/);
 assert.match(exchange(p,hits[0]),/Qxh5 Nxh5.*конь с f6/);
 assert.doesNotMatch(tactics(p,last,'w',{details:true,serious:true}),/Nxh5/);
 assert.equal(p.fen(),fen);assert.deepEqual(p.history(),['Rh5']);
});
test('A pinned attacker and a pinned recapturing knight cannot promise a capture',()=>{
 const p=new Chess('5k2/7r/5n2/6Q1/8/8/8/5RK1 b - - 0 1');
 const last=p.move('Rh5'),hits=threats(p,last);
 assert.equal(exchange(p,hits[0]),'');
 const z=new Chess('5k2/p4n2/8/6Q1/8/8/8/5RK1 b - - 0 1');
 const pawn=z.move('a6');
 assert.deepEqual(z.attackers('g5','b'),['f7']);
 assert.deepEqual(threats(z,pawn),[]);
});
test('A discovered rook attack is attributed to the rook and not the moved piece',()=>{
 const p=new Chess('r6k/8/n7/8/8/8/Q7/6K1 b - - 0 1');
 const last=p.move('Nb4');
 assert.match(tactics(p,last,'w'),/Твоя ладья на a8 атакует её ферзя на a2/);
});
