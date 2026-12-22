import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess/chess.js';
import {quickHelp,exchange,proposal} from '../modules/chess-tactics.js';
import {collection,promptFor,receive} from '../modules/chess-bridge.js';
import {createGame,agree,play,position,boardContext,end} from '../modules/chess-core.js';
import {momentFor,makeMoment,markSpoken} from '../modules/chess-talk.js';
import {setChatAllowed} from '../modules/scope.js';

function fixture(moves='e2e4 d7d5 d1h5 g8f6'){
 const c={mainApi:'openai',chatId:'test',characterId:0,characters:[{avatar:'test'}],extensionSettings:{},
  chat:[{is_user:false,mes:'Играем.',send_date:1}],saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const g=createGame('bot');agree(g,'user',true);collection(c,true).games.push(g);
 for(const uci of moves.split(' '))assert.ok(play(g,position(g).turn()==='w'?'user':'bot',uci));
 return {c,g};
}
const request=(type='normal')=>({type,messages:[{role:'assistant',content:'Играем.'}]});
test('More frequent comments have a cooldown, deduplicate queen trouble, reserve the result',()=>{
 const {g}=fixture();
 g.speech={at:1000,ply:2,count:9,kind:'check'};
 assert.equal(momentFor(g,'natural',25999),null);
 assert.equal(momentFor(g,'natural',26000),'queenAttack');
 assert.equal(momentFor(g,'calm',99000),null);
 g.speech.kind='queenAttack';
 assert.equal(momentFor(g,'natural',99000),null);
 g.speech.kind='check';g.speech.count++;
 assert.equal(momentFor(g,'natural',99000),null);
 end(g,'b','Сдача');
 assert.equal(momentFor(g),'result');markSpoken(g,99000,'result');assert.equal(momentFor(g),null);
});
test('Captures and quiet asides open new opportunities without forcing a message on each turn',()=>{
 const {g}=fixture('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6');
 assert.equal(momentFor(g),'material');
 assert.equal(momentFor(g,'calm'),null);
 const quiet=fixture('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 d7d6').g;
 assert.equal(momentFor(quiet,'natural',quiet.decided+64999),null);
 assert.equal(momentFor(quiet,'natural',quiet.decided+65000),'aside');
});
test('Moves with Cyrillic files and short requests are recognized without playing the suggestion',()=>{
 assert.ok(quickHelp('А как здесь будет лучше?'));
 const {g}=fixture('e2e4 e7e5 d2d3 b8c6');
 const pair=proposal('пойти с1-f4?');
 assert.deepEqual(pair,['c1','f4']);
 assert.match(boardContext(g,{topic:true,pair}),/слон c1 → f4 .*легален/);
 assert.match(boardContext(g,{topic:true,pair:['c1','c5']}),/недоступен/);
 g.mode='serious';assert.doesNotMatch(boardContext(g,{topic:true,pair}),/легален/);
 assert.equal(g.moves.length,4);
});
test('A flashy capture with check can lose the queen to a recapture',()=>{
 const pos=new Chess('r1b2k2/8/8/8/6Q1/8/8/6K1 w - - 0 10');
 const text=exchange(pos,{from:'c8',to:'g4',piece:'b',target:'q'});
 assert.match(text,/Qxc8\+ Rxc8/);assert.match(text,/отдаётся ферзь/);
 assert.equal(pos.get('g4').type,'q');
});
test('Each saved alternate keeps its own origin and no rejected text enters the next prompt',()=>{
 const {c,g}=fixture();
 const moment=makeMoment(g,'queenAttack');
 const t=promptFor(c,request(),{moment,trigger:'external_auto'});
 const m={is_user:false,mes:'Неужели котёнок secret?',swipe_id:0,swipe_info:[{}],swipes:['Неужели котёнок secret?']};
 c.chat.push(m);receive(c,t,1,'normal');
 assert.equal(m.extra.nocturne_chess_turn.source,'chess_auto');
 const data=request('swipe'),swipe=promptFor(c,data,{moment});
 assert.match(data.messages[0].content,/без риторического вопроса/);
 assert.doesNotMatch(JSON.stringify(data),/secret/);
 m.swipe_id=1;m.swipe_info.push({});m.mes='Видишь?';receive(c,swipe,1,'swipe');
 assert.deepEqual(m.swipe_info.map(x=>x.extra.nocturne_chess_turn.source),['chess_auto','swipe']);
 assert.equal(m.extra.nocturne_chess_turn.ply,4);
 for(const trigger of ['empty','external_auto'])assert.equal(promptFor(c,request(),{trigger}).trace.source,trigger);
 assert.equal(promptFor(c,request()).trace.source,'continuation');
 c.chat.push({is_user:true,mes:'Я тут.'});
 assert.equal(promptFor(c,request(),{trigger:'empty'}).trace.source,'reply');
});
