import test from 'node:test';
import assert from 'node:assert/strict';
import {agree,createGame,play,position,end,undoPair} from '../modules/chess-core.js';
import {promptFor,receive,collection} from '../modules/chess-bridge.js';
import {chatter,makeMoment,canSpeak,momentFor,markSpoken,voice} from '../modules/chess-talk.js';
import {setChatAllowed} from '../modules/scope.js';

const queenCheck='e2e4 c7c5 g1f3 e7e6 d2d4 f8e7 d4c5 d8a5';
function game(line=queenCheck,player='w'){
 const g=createGame('bot',{player});agree(g,'user',true);
 for(const uci of line.split(' '))assert.ok(play(g,position(g).turn()===player?'user':'bot',uci));
 return g;
}
function setup(g=game()){
 let calls=0,next=null;
 const c={mainApi:'openai',chatId:'test',characterId:0,characters:[{avatar:'test'}],extensionSettings:{},
  chat:[{is_user:false,mes:'Играем.',send_date:1}],saveSettingsDebounced(){},
  async generate(type,opts){
   calls++;assert.equal(type,'normal');assert.deepEqual(opts,{automatic_trigger:true,depth:1});
   q.started(type,opts,false);assert.equal(q.stale(),false);assert.ok(q.prompt());
   q.ended();
  }};
 setChatAllowed(c,true);const b=collection(c,true);b.games.push(g);
 const ui={};
 const q=chatter({getContext:()=>c,readUI:()=>ui,save(){},later(fn){next=fn;return 0;},cancel(){next=null;}});
 return {g,c,b,q,ui,calls:()=>calls,async tick(){const f=next;next=null;await f?.();}};
}
test('A queen check prompts a personal aside, never claims checkmate or repeats a turn reminder',()=>{
 const {g,c}=setup();
 assert.equal(momentFor(g),'check');
 const m=makeMoment(g,'check');
 assert.match(m.cue,/Ты дал ей шах/);assert.match(m.cue,/ферзь d8 → a5/);assert.doesNotMatch(m.cue,/Мат\./);
 const data={type:'normal',messages:[{role:'assistant',content:'Играем.'},{role:'user',content:m.cue}]};
 const t=promptFor(c,data,{moment:m});
 assert.equal(data.messages.filter(r=>r.content.includes('CHESS_TURN')).length,1);
 assert.match(data.messages[0].content,/Qa5\+/);assert.equal(data.messages.at(-1).role,'user');
 assert.equal(c.chat.length,1);
 play(g,'user','b1c3');
 c.chat.push({is_user:false,mes:'Осторожнее.',extra:{}});
 receive(c,t,1,'normal');
 assert.equal(c.chat[1].extra.nocturne_position.delayed,true);
 assert.equal(c.chat[1].extra.nocturne_position.ply,8);
});
test('Both winners, surrender and threefold repetition have the correct outcome',()=>{
 for(const color of ['w','b']){
  const g=game('f2f3 e7e5 g2g4 d8h4',color);
  assert.equal(momentFor(g),'result');
  assert.match(makeMoment(g,'result').cue,color==='b'?/Она выиграла\. Мат/:/Ты выиграл\. Мат/);
 }
 const draw=game('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
 assert.match(makeMoment(draw,'result').cue,/Ничья/);
 const g=game();end(g,'b','Сдача');
 assert.match(makeMoment(g,'result').cue,/Она сдалась/);
});
test('Quiet openings stay quiet. A normal game leaves room for non-chess conversation',()=>{
 assert.equal(momentFor(game('e2e4 e7e5')),null);
 const g=game('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5');
 assert.equal(momentFor(g,'calm',g.decided+91000),'aside');
 assert.equal(momentFor(g,'natural',g.decided+91000),'pressure');
 assert.equal(momentFor(g,'end',g.decided+91000),null);
 assert.equal(momentFor(game('e2e4 e7e5 f1c4 b8c6 c4f7 e8f7')),'escape');
});
test('Limits, time and distance protect ordinary conversation, result still allowed once',()=>{
 const g=game(),now=Date.now();
 g.speech={at:now,ply:2,count:1};
 assert.equal(momentFor(g,'calm',now+44000),null);
 assert.equal(momentFor(g,'calm',now+46000),'check');
 g.speech.ply=4;assert.equal(momentFor(g,'calm',now+99000),null);
 g.speech={at:now-99000,ply:2,count:5};assert.equal(momentFor(g,'calm'),null);
 end(g,'b','Сдача');assert.equal(momentFor(g,'off'),null);
 assert.equal(momentFor(g,'end'),'result');markSpoken(g);assert.equal(momentFor(g),null);
});
test('One native generation per opportunity, no polling after delivery or extra user message',async()=>{
 const {g,q,tick,calls,c,b}=setup();
 assert.equal(voice(b),'natural');
 q.offer(g);q.offer(g);await tick();q.offer(g);await tick();
 assert.equal(calls(),1);assert.equal(c.chat.length,1);
 end(g,'b','Сдача');q.offer(g);await tick();q.offer(g);await tick();assert.equal(calls(),2);
});
test('Typing, review, undo, user send, disabled suite, off mode, hidden tab and chat changes all cancel pending events',async()=>{
 for(const change of [
  h=>h.ui.draft=true,h=>h.ui.review=true,h=>h.ui.hidden=true,h=>h.c.chatId='two',
  h=>h.c.chat.push({is_user:true,mes:'Ага'}),h=>h.c.onlineStatus='no_connection',
  h=>h.b.voice='off',h=>setChatAllowed(h.c,false),h=>undoPair(h.g),h=>h.q.clear(),
  h=>h.q.started('normal',{},false),h=>h.q.reset(),h=>h.c.chat[0].mes='Свайп',
 ]){
  const h=setup();h.q.offer(h.g);change(h);await h.tick();assert.equal(h.calls(),0);
 }
});
test('A busy composer never gets competing requests. A failure is not retried',async()=>{
 const h=setup();h.ui.busy=true;assert.ok(!canSpeak(h.c,h.ui));
 h.q.offer(h.g);await h.tick();assert.equal(h.calls(),0);h.ui.busy=false;await h.tick();assert.equal(h.calls(),1);
 const x=setup();let n=0;x.c.generate=async()=>{n++;throw Error('offline');};
 x.q.offer(x.g);await x.tick();x.q.offer(x.g);await x.tick();assert.equal(n,1);
});
test('A manual swipe can renew a comment but cannot start another game',()=>{
 const {g,c}=setup();
 const data={type:'swipe',messages:[{role:'assistant',content:'Играем.'},{role:'user',content:'[NOCTURNE:RESWIPE] …'}]};
 c.chat.push({is_user:false,mes:'Проба [CHESS:INVITE]'});
 const t=promptFor(c,data,{moment:makeMoment(g,'check')});
 assert.match(data.messages.at(-1).content,/CHESS_TURN/);
 assert.doesNotMatch(JSON.stringify(data),/RESWIPE/);
 receive(c,t,1,'swipe');assert.equal(collection(c).games.length,1);
 assert.equal(c.chat.at(-1).mes,'Проба');
});
