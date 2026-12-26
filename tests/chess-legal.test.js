import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess/chess.js';
import {focusOf,legalGuide,adviceNote,proposal,proposalNote} from '../modules/chess-tactics.js';
import {createGame,agree,play,position,keyFor,chessTopic} from '../modules/chess-core.js';
import {collection,promptFor} from '../modules/chess-bridge.js';
import {setChatAllowed} from '../modules/scope.js';

const blocked=()=>new Chess('4k3/8/8/8/2B5/3P4/6P1/3QKB2 w - - 0 1');
test('Distinguish two bishops, a blocked ray and the available square',()=>{
 const p=blocked(),fen=p.fen();
 const guide=legalGuide(p,focusOf('Какие ходы у слона ф1 и ферзя? PRIVATE'));
 assert.match(guide,/слон f1 → только e2\..*d3 — белая пешка.*g2 — белая пешка/);
 assert.match(guide,/ферзь d1 →/);
 assert.match(guide,/слон c4 →/);
 assert.doesNotMatch(guide,/PRIVATE/);
 assert.equal(p.fen(),fen);
 assert.ok(chessTopic('а ф1?'));
 assert.ok(chessTopic('слон?'));
 assert.equal(proposal('c4 или f1?'),null);
 assert.deepEqual(proposal('ф1-д3'),['f1','d3']);
 assert.match(proposalNote(p,proposal('с f1 на д3?')),/недоступен.*d3 — белая пешка/);
});
test('Annotation is factual and limited to immediate advice landing on friendly material',()=>{
 const p=blocked();
 for(const t of ['Слон на f1. Выведи его на d3 или e2.', 'Поставь слона с ф1 на д3','f1-d3']){
  assert.match(adviceNote(p,t),/d3 — белая пешка · слон f1 → только e2/);
 }
 assert.match(adviceNote(p,'Выведи его на e2 или на d3.'),/d3 — белая пешка/);
 for(const t of ['Не ставь слона на d3','С f1 на d3 нельзя', 'Если освободишь d3, то сможешь поставить слона на d3','С f1 на e2','Пешка на d3','Слон f1, ферзь d1','Потом поставь его на d3','Поставь его на e2.']){
  assert.equal(adviceNote(p,t),'',t);
 }
 const black=new Chess('4kb2/6p1/3p4/8/8/8/8/4K3 b - - 0 1');
 assert.match(adviceNote(black,'f8-d6'),/чёрная пешка · слон f8 → только e7/);
 const capture=new Chess('4k3/8/8/8/8/3p4/6P1/4KB2 w - - 0 1');
 assert.equal(adviceNote(capture,'f1-d3'),'');
 assert.match(legalGuide(capture,focusOf('f1')),/слон f1 → e2, d3/);
});
test('The guide lists legal moves under pins, castling, promotion and en passant',()=>{
 const pinned=new Chess('k3r3/8/8/8/8/8/4N3/4K3 w - - 0 1');
 assert.match(legalGuide(pinned,focusOf('e2')),/конь e2 → нет ходов/);
 const special=new Chess('4k3/P7/8/3pP3/8/8/8/4K2R w K d6 0 1');
 const txt=legalGuide(special);
 assert.match(txt,/пешка a7 → .*a8=Q/);
 assert.match(txt,/пешка e5 → .*d6/);
 assert.match(txt,/король e1 → .*g1/);
});
test('Use the requested ply, honor serious mode, keep ordinary chat free of coaching',()=>{
 const c={mainApi:'openai',chatId:'test',characterId:0,characters:[{avatar:'test'}],extensionSettings:{},chat:[{is_user:true,mes:''}],saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const g=createGame('bot');agree(g,'user',true);collection(c,true).games.push(g);
 for(const move of ['e2e4','a7a5','d2d3','a5a4','d3d4','b7b6'])play(g,position(g).turn()==='w'?'user':'bot',move);
 const ask=(s,ply)=>{
  c.chat[0].mes=s;
  const data={type:'normal',messages:[{role:'user',content:s}]};
  const ticket=promptFor(c,data,{review:ply?{game:g,ply}:null,analysis:{key:keyFor(g),line:['f1d3']}});
  if(ply)assert.equal(ticket.snapshot.key,keyFor(g,ply));
  assert.equal(data.messages.at(-1).content,s);
  return data.messages[0].content;
 };
 assert.match(ask('слон на f1?',4),/слон f1 → только e2/);
 assert.doesNotMatch(ask('слон на f1?',4),/ещё НЕ сыгран/);
 assert.match(ask('слон на f1?'),/слон f1 → e2, d3/);
 assert.match(ask('как дела?'),/Легальные ходы/);
 assert.match(ask('как дела?'),/Если не просит, сама подсказка не нужна/);
 assert.doesNotMatch(ask('как дела?'),/просит намёк/);
 g.mode='serious';
 assert.doesNotMatch(ask('куда поставить слона с f1?'),/Легальные ходы|слон f1 →/);
});
