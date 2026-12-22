import test from 'node:test';
import assert from 'node:assert/strict';
import {agree,createGame,boardContext,play,position,undoPair,markError,keyFor,score,end,lesson,chessTopic} from '../modules/chess-core.js';
import {collection,current,invite,decide,userSent,receive,promptFor} from '../modules/chess-bridge.js';
import {geometry,squareAt,renderPanel,card} from '../modules/chess-view.js';
import {setChatAllowed} from '../modules/scope.js';

function start(options={}){
 const g=createGame('user',options);
 assert.ok(agree(g,'bot',true));return g;
}
function sequence(g,line){
 for(const uci of line.split(' ')){
  const who=position(g).turn()===g.player?'user':'bot';
  assert.ok(play(g,who,uci),uci);
 }
 return g;
}
function context(){
 const c={mainApi:'openai',chatId:'one',characterId:0,characters:[{avatar:'test'}],chat:[],extensionSettings:{},saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 return c;
}
function add(c,mes,is_user=true){
 const m={is_user,mes,extra:{},send_date:c.chat.length+1};
 c.chat.push(m);return m;
}
function request(c,type='normal'){
 const data={type,messages:[{role:'system',content:'original'},...c.chat.map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))]};
 const t=promptFor(c,data);
 return {t,sys:data.messages[1]?.content,data};
}
test('Only the recipient can decide. Messages never move pieces',()=>{
 const g=createGame('bot',{player:'b'});
 assert.equal(agree(g,'bot',true),false);
 assert.equal(play(g,'bot','e2e4'),null);
 assert.ok(agree(g,'user',true));assert.ok(!agree(g,'user',false));
 assert.equal(play(g,'user','e2e4'),null);
 assert.equal(play(g,'bot','e2e5'),null);
 assert.equal(play(g,'stranger','e2e4'),null);
 sequence(g,'e2e4 c7c5');
 assert.equal(position(g).turn(),'w');
 assert.equal(position(JSON.parse(JSON.stringify(g))).fen(),position(g).fen());
});
test('En passant, castling and choice of promotion survive replay',()=>{
 const ep=sequence(start(),'e2e4 h7h6 e4e5 d7d5 e5d6');
 assert.equal(position(ep).get('d5'),undefined);
 const castled=sequence(start(),'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1');
 assert.equal(position(castled).get('f1').type,'r');
 const promo=sequence(start(),'a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2');
 assert.equal(play(promo,'user','b7a8'),null);
 assert.equal(play(promo,'user','b7a8n').promotion,'n');
});
test('Mate and repetition stop the game and count once from the player perspective',()=>{
 const mate=sequence(start({player:'b'}),'f2f3 e7e5 g2g4 d8h4');
 assert.equal(mate.status,'done');assert.equal(mate.winner,'b');assert.equal(mate.reason,'Мат');
 assert.equal(play(mate,'bot','g4g5'),null);
 const draw=sequence(start(),'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
 assert.equal(draw.status,'done');assert.equal(draw.winner,null);
 assert.deepEqual(score({games:[mate,draw,start()]}),{won:1,lost:0,draw:1,total:2});
});
test('Undo as black preserves the opening. Serious mode has no hint or undo',()=>{
 const g=sequence(start({player:'b'}),'e2e4 e7e5 g1f3');
 assert.ok(undoPair(g));assert.deepEqual(g.moves,['e2e4']);assert.ok(!undoPair(g));
 sequence(g,'c7c5');assert.ok(undoPair(g));assert.deepEqual(g.moves,['e2e4']);
 g.mode='serious';sequence(g,'c7c5 g1f3');
 assert.ok(!undoPair(g));assert.doesNotMatch(boardContext(g,{topic:true,review:true}),/Легальные ходы/);
 const view=renderPanel({games:[g]},{page:'board',ply:null},'<img>');
 assert.match(view,/data-board="hint" disabled/);assert.doesNotMatch(view,/<img>/);
});
test('Teaching distinguishes a line from actual moves and drops stale analysis',()=>{
 const g=sequence(start({mode:'learn'}),'f2f3 e7e5 g2g4');
 const before={key:keyFor(g,2),best:'e2e4',cp:-40},after={key:keyFor(g),best:'d8h4',cp:10000,line:['d8h4']};
 markError(g,2,{...before,key:'stale'},after);assert.equal(g.errors.length,0);
 markError(g,2,before,after);assert.equal(g.errors[0].kind,'мат в один ход');
 assert.match(lesson(position(g),after.line),/мат/);
 assert.match(boardContext(g,{analysis:after,topic:true}),/ещё НЕ сыгран — Qh4#/);
 const past=boardContext(g,{ply:2,review:true,analysis:after});
 assert.doesNotMatch(past,/ещё НЕ сыгран/);assert.match(past,/Ходят белые/);
 assert.equal(g.moves.length,3);assert.ok(undoPair(g));assert.equal(g.errors.length,0);
 assert.ok(!chessTopic('подскажи, что приготовить?'));
});
test('All 64 cells work in either orientation. Board output escapes labels',()=>{
 for(const flip of [true,false])for(let x=0;x<8;x++)for(let y=0;y<8;y++)assert.deepEqual(geometry(squareAt(x,y,flip),flip),[x,y]);
 const html=renderPanel({games:[start({player:'b'})]},{page:'board',ply:null},'<b>name</b>');
 assert.equal(html.match(/data-square=/g).length,64);assert.match(html,/&lt;b&gt;/);
});
test('No state or extra instructions in unapproved chats, quiet calls or unrelated conversations',()=>{
 const c=context();userSent(c,add(c,'да'));
 assert.equal(collection(c),undefined);assert.equal(request(c).t,undefined);
 userSent(c,add(c,'Сыграем в шахматы?'));assert.ok(collection(c));
 assert.equal(request(c,'quiet').t,undefined);
 c.chatId='two';assert.equal(request(c).t,undefined);assert.equal(collection(c,true),null);
 setChatAllowed(c,true);assert.equal(current(collection(c)),undefined);
 c.groupId='group';assert.equal(collection(c,true),null);
});
test('A pending invitation accepts or declines once. Markup is removed from the selected swipe',()=>{
 for(const cmd of ['ACCEPT','DECLINE']){
  const c=context(),g=userSent(c,add(c,'Сыграем в шахматы?'));
  assert.ok(!invite(collection(c),'bot',c.chat[0]));
  const {t,sys,data}=request(c);assert.match(sys,/CHESS:ACCEPT/);assert.equal(data.messages.at(-1).content,c.chat.at(-1).mes);
  const m=add(c,'Ответ. [CHESS:'+cmd+']',false);m.swipes=['другая версия',m.mes];m.swipe_id=1;
  receive(c,t,1,'normal');assert.equal(m.mes,'Ответ.');assert.deepEqual(m.swipes,['другая версия','Ответ.']);
  assert.equal(g.status,cmd==='ACCEPT'?'active':'declined');
  m.mes='Ещё раз. [CHESS:INVITE]';receive(c,t,1,'normal');
  assert.equal(collection(c).games.length,1);
 }
});
test('Bot invitation can be declined or accepted. An unrelated yes later does nothing',()=>{
 for(const reply of ['давай','в другой раз','потом']){
  const c=context();add(c,'Как насчёт шахмат?');
  const {t}=request(c);assert.equal(t.allowed,'invite');
  const m=add(c,'Сыграем? [CHESS:INVITE]',false);
  const g=receive(c,t,1,'normal');assert.equal(g.by,'bot');assert.equal(g.status,'pending');
  assert.match(card(g,'invite'),/В другой раз/);assert.equal(m.mes,'Сыграем?');
  userSent(c,add(c,reply));
  if(reply==='потом'){add(c,'Чай?',false);userSent(c,add(c,'да'));assert.equal(g.status,'pending');}
  else assert.equal(g.status,reply==='давай'?'active':'declined');
 }
});
test('A late answer cannot start another game or make a move',()=>{
 const c=context(),b=collection(c,true),m=add(c,'Сыграем в шахматы?');
 const g=userSent(c,m),{t}=request(c);g.status='cancelled';
 const replacement=invite(b,'user',m);
 add(c,'Да. [CHESS:ACCEPT]',false);receive(c,t,1,'normal');
 assert.equal(replacement.status,'pending');assert.deepEqual(replacement.moves,[]);
 assert.equal(decide(replacement,'user',true,m),false);
});
test('Snapshot is bound to the exact prior position. Finished state reaches next request even after a long pause',()=>{
 const c=context(),b=collection(c,true),g=start();b.games.push(g);sequence(g,'e2e4 c7c5');
 add(c,'Подскажи ход?');const {t,sys}=request(c);
 assert.match(sys,/1. e4 c5/);assert.match(sys,/Ты играешь за чёрные/);
 sequence(g,'g1f3');const m=add(c,'Выводи коня.',false);receive(c,t,1,'normal');
 assert.equal(m.extra.nocturne_position.key,keyFor(g,2));
 end(g,'b','Сдача',1);g.finish=JSON.stringify([false,m.send_date,null]);
 add(c,'Привет');assert.match(request(c).sys,/Партия окончена/);
});
