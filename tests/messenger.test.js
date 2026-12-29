import test from 'node:test';
import assert from 'node:assert/strict';
import {setChatAllowed,setGlobalEnabled} from '../modules/scope.js';
import {emojis,feedback,pinVisibleReactions,savedEmoji,toggleReaction,info,indexChat,linkReply,prepareMessenger,finishMessenger,quickEmoji,cancelMessenger} from '../modules/messenger-core.js';

let clock=0;
function message(is_user,mes){
 const send_date=new Date(++clock*1000);
 return {is_user,mes,send_date,extra:{other:1},...is_user?{}:{swipe_id:0,swipes:[mes],swipe_info:[{send_date,extra:{other:1}}]}};
}
function setup(){
 const c={extensionSettings:{},characterId:0,characters:[{avatar:'test'}],chatId:'room',mainApi:'openai',
  chat:[message(true,'A'),message(false,'B'),message(true,'C')],saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 return c;
}
function request(c,type='normal'){
 const history=type==='swipe'?c.chat.slice(0,-1):c.chat;
 return {type,messages:[{role:'system',content:'main'},...history.map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))]};
}
function receive(c,value,type='normal'){
 c.chat.push(message(false,value));
 assert.ok(finishMessenger(c,c.chat.length-1,type));
 return c.chat.at(-1);
}
test('double tap toggles or replaces one reaction, user quote and reactions survive reload and reindex',()=>{
 const c=setup(),[,bot,user]=c.chat;
 assert.equal(quickEmoji(c),'❤');
 assert.equal(toggleReaction(bot,'<script>'),false);
 toggleReaction(bot,'❤️');toggleReaction(bot,'❤️');assert.equal(info(bot).mine,null);
 toggleReaction(bot,'😏');toggleReaction(bot,'😎');
 assert.ok(linkReply(user,bot));
 assert.deepEqual(bot.extra,bot.swipe_info[0].extra);
 const [b,u]=JSON.parse(JSON.stringify(c.chat.slice(1)));
 assert.equal(info(b).mine,'😎');assert.equal(info(b).id,info(u).reply);
 assert.equal(indexChat([b,u]).byId.get(info(u).reply),0);
 assert.equal(indexChat([u]).byId.has(info(u).reply),false);
 assert.equal(b.extra.other,1);
});
test('only request copies get temporary IDs, no conversation text in system, old incoming text is unchanged',()=>{
 const c=setup();
 c.chat[1].mes='PRIVATE BODY';toggleReaction(c.chat[1],'❤️');linkReply(c.chat[2],c.chat[1]);
 const before=structuredClone(c.chat),data=request(c),rows=data.messages;
 prepareMessenger(c,data);
 assert.deepEqual(c.chat,before);assert.equal(rows[2].content,'PRIVATE BODY');
 assert.equal(data.messages.at(-1).content,'C');
 assert.match(data.messages[1].content,/m1 ↪ m2/);
 assert.match(data.messages[1].content,/реакция на m2 ❤/);
 assert.doesNotMatch(data.messages[1].content,/PRIVATE/);
 const m=receive(c,'Ответ\n[REPLY:m3]\n[REACT:m1:👎🏻]');
 assert.equal(m.mes,'Ответ');assert.equal(m.swipes[0],m.mes);
 assert.equal(info(m).reply,info(c.chat[0]).id);
 assert.equal(indexChat(c.chat).hearts.get(info(c.chat[2]).id),'👎🏻');
 assert.deepEqual(m.extra,m.swipe_info[0].extra);
});
test('delivered reactions stay on their target through swipes, source deletion and reload',()=>{
 const c=setup();prepareMessenger(c,request(c));
 const m=receive(c,'[REACT:m1:❤]'),t=info(c.chat[2]).id;
 assert.equal(m.mes,'❤');assert.equal(info(m).only,true);
 toggleReaction(m,'😂');
 const old=structuredClone(m);
 assert.equal(indexChat(c.chat).hearts.get(t),'❤');
 const data=request(c,'swipe');prepareMessenger(c,data);
 assert.equal(data.messages.at(-1).content,'C');
 m.swipe_id=1;m.send_date=new Date(500000);m.mes='Текст';m.swipes.push(m.mes);m.swipe_info.push({extra:structuredClone(m.extra)});
 assert.equal(info(m),null);
 finishMessenger(c,3,'swipe');
 assert.equal(info(m),null);assert.equal(indexChat(JSON.parse(JSON.stringify(c.chat))).hearts.get(t),'❤');
 assert.deepEqual(m.swipe_info[0],old.swipe_info[0]);
 assert.equal(m.swipe_info[1].extra.nocturne_messenger,undefined);
 Object.assign(m,{swipe_id:0,mes:m.swipes[0],...structuredClone(m.swipe_info[0])});
 assert.equal(info(m).mine,'😂');assert.equal(indexChat(c.chat).hearts.get(t),'❤');
 c.chat.pop();assert.equal(indexChat(JSON.parse(JSON.stringify(c.chat))).hearts.get(t),'❤');
});
test('virtual follow-up is untouched and not addressable, multimodal parts preserved',()=>{
 const c=setup(),data=request(c);
 const img={type:'image_url',image_url:{url:'data:x'}};
 data.messages[1].content=[img,{type:'text',text:'A'}];
 data.messages.push({role:'user',content:'[NOCTURNE:FOLLOWUP] technical'});
 prepareMessenger(c,data);
 assert.equal(data.messages.at(-1).content,'[NOCTURNE:FOLLOWUP] technical');
 assert.deepEqual(data.messages[2].content,[img,{type:'text',text:'[m3] A'}]);
 const m=receive(c,'[m4] hi [REACT:m2:😈] [REPLY:m90]');
 assert.equal(m.mes,'hi');assert.equal(info(m),null);
});
test('explicit quote outside context is limited and stays inside user role',()=>{
 const c=setup();c.chat[0].mes='RAW'+('X'.repeat(500));linkReply(c.chat[2],c.chat[0]);
 const d=request(c);d.messages.splice(1,1);prepareMessenger(c,d);
 assert.doesNotMatch(d.messages[1].content,/RAW/);
 assert.equal(d.messages.at(-1).role,'user');
 assert.match(d.messages.at(-1).content,/RAW.+\nC$/);assert.ok(d.messages.at(-1).content.length<450);
});
test('disabled, unrelated and auxiliary calls receive no instructions',()=>{
 for(const fn of [
  c=>{c.groupId='g';},c=>setGlobalEnabled(c,false),c=>setChatAllowed(c,false),c=>{c.mainApi='textgenerationwebui';},
  c=>{c.extensionSettings.nocturne_suite.theme={cards:{test:{messenger:false}}};},
  (_,d)=>{d.type='quiet';},(_,d)=>{d.json_schema={};},(_,d)=>{d.messages=[{role:'user',content:'unrelated'}];}
 ]){
  const c=setup(),data=request(c);fn(c,data);const before=structuredClone(data);
  prepareMessenger(c,data);assert.deepEqual(data,before);
 }
});
test('cancelled, stale and cross-chat outputs cannot attach actions',()=>{
 for(const fn of [cancelMessenger,c=>{c.chatId='two';},c=>setGlobalEnabled(c,false),c=>setChatAllowed(c,false)]){
  const c=setup();prepareMessenger(c,request(c));fn(c);
  c.chat.push(message(false,'[REACT:m1:❤️]'));
  assert.equal(finishMessenger(c,3,'normal'),false);assert.equal(indexChat(c.chat).hearts.size,0);
 }
 const c=setup();prepareMessenger(c,request(c));c.chat[2].mes='edited';
 assert.equal(receive(c,'ok [REACT:m1:❤️]').mes,'ok');assert.equal(indexChat(c.chat).hearts.size,0);
});
test('regeneration accepts normal completion, leaves plain text, old swipes and pasted syntax alone',()=>{
 const c=setup();c.chat[0].mes='[REACT:m2:🔥]';prepareMessenger(c,request(c,'regenerate'));
 const m=receive(c,'OK\n[REPLY:m2]');
 assert.equal(info(m).reply,info(c.chat[1]).id);assert.equal(c.chat[0].mes,'[REACT:m2:🔥]');
 assert.equal(finishMessenger(c,3,'normal'),false);
 prepareMessenger(c,request(c));c.chat.push(message(false,'  Plain  '));
 assert.equal(finishMessenger(c,4,'normal'),false);assert.equal(c.chat[4].mes,'  Plain  ');
});
test('picker order, modifier normalization, old quick settings and removal of retired chips',()=>{
 const c=setup(),m=c.chat[1];
 assert.deepEqual(emojis,['❤','😏','😂','🥺','😭','💋','👍🏻','👎🏻','😡','😎']);
 const card={quickEmoji:'👍'};
 c.extensionSettings.nocturne_suite.theme={cards:{test:card}};
 assert.equal(quickEmoji(c),'👍🏻');
 card.quickEmoji='🔥';assert.equal(quickEmoji(c),'❤');
 assert.equal(toggleReaction(m,'🔥'),false);
 toggleReaction(m,'👍');assert.equal(info(m).mine,'👍🏻');
 info(m).mine='🔥';assert.equal(savedEmoji(info(m).mine),'🔥');
 assert.ok(toggleReaction(m,'🔥'));assert.equal(info(m).mine,null);
 prepareMessenger(c,request(c));receive(c,'[REACT:m1:👎]');
 assert.equal(info(c.chat[2]).theirs,'👎🏻');
});
test('a later explicit reaction replaces a pinned one; revisiting the first variant cannot roll it back',()=>{
 const c=setup();prepareMessenger(c,request(c));
 const first=receive(c,'Yes [REACT:m1:😏]'),id=info(c.chat[2]).id;
 const d=request(c,'swipe');prepareMessenger(c,d);
 assert.match(d.messages[1].content,/Твоя реакция на m1 😏/);
 c.chat.pop();receive(c,'OK [REACT:m1:🥺]','swipe');
 c.chat[3]=first;
 assert.equal(indexChat(c.chat).hearts.get(id),'🥺');
 c.chat.splice(2,1);assert.equal(indexChat(c.chat).hearts.size,0);
});
test('pin only visible legacy actions and never copy them to the adjacent message',()=>{
 const c=setup();prepareMessenger(c,request(c));
 const m=receive(c,'[REACT:m1:😂]'),target=c.chat[2];
 delete info(target).theirs;info(m).react.emoji='🖤';
 pinVisibleReactions(c);c.chat.pop();
 assert.equal(info(target).theirs,'🖤');
 assert.equal(info(c.chat[0]),null);
});
test('feedback follows the actual turn, can be removed, and does not repeat on a new empty send',()=>{
 const c=setup();c.chat.push(message(false,'D'));
 const first=c.chat[1],last=c.chat[3];
 toggleReaction(first,'😭',last);
 assert.equal(feedback(c).index,1);assert.equal(feedback(c).last,false);
 c.chat.push(message(false,'E'));assert.equal(feedback(c),null);
 assert.equal(feedback(c,4).emoji,'😭');c.chat.pop();
 toggleReaction(first,'😭',last);assert.equal(feedback(c),null);
 toggleReaction(last,'😭');assert.equal(feedback(c).last,true);
 setChatAllowed(c,false);assert.equal(feedback(c),null);
});

test('One generated series is one variant, keeps actions and survives a round trip',()=>{
 const c=setup();
 c.chat[2].mes='Расскажи мне об этом поподробнее';
 const d=request(c);
 d.messages[0].content='[NOCTURNE:DIALOGUE]';
 prepareMessenger(c,d);
 assert.equal(JSON.stringify(d.messages).split('[[BUBBLE]]').length,2);
 const m=receive(c,'Да.\r\n[[BUBBLE]]\r\n\r\nПодожди.\n\nЕщё кое-что.\n[REACT:m1:😎]\n[REPLY:m1]');
 assert.equal(c.chat.length,4);
 assert.equal(m.mes,'Да.\n\nПодожди.\n\nЕщё кое-что.');
 assert.equal(m.swipes[0],m.mes);
 assert.equal(info(m).reply,info(c.chat[2]).id);
 assert.equal(info(c.chat[2]).theirs,'😎');
 toggleReaction(m,'😂');
 const copy=JSON.parse(JSON.stringify(m));
 assert.deepEqual(info(copy).series,[1,2]);
 assert.deepEqual(copy.swipe_info[0].extra,copy.extra);
 const next=request(c,'swipe');
 next.messages[0].content='[NOCTURNE:DIALOGUE]';
 prepareMessenger(c,next);
 m.swipe_id=1;m.swipes.push('Один.');m.mes=m.swipes[1];
 m.swipe_info.push(structuredClone(m.swipe_info[0]));
 finishMessenger(c,3,'swipe');
 assert.equal(info(m),null);
 assert.deepEqual(m.swipe_info[0].extra,copy.extra);
 assert.deepEqual(m.swipes,[copy.mes,'Один.']);
});
test('Unmatched history still permits series without granting reactions or quote targets',()=>{
 const c=setup(),d=request(c);
 d.messages=[{role:'system',content:'[NOCTURNE:DIALOGUE]'},{role:'user',content:'edited input'}];
 prepareMessenger(c,d);
 assert.doesNotMatch(d.messages[1].content,/\[\[BUBBLE\]\]/);
 assert.doesNotMatch(d.messages[1].content,/REACT|REPLY/);
 const m=receive(c,'Раз\n[[BUBBLE]]\nДва\n[[BUBBLE]]\nТри');
 assert.deepEqual(info(m).series,[1,1,1]);
 assert.equal(m.mes,'Раз\n\nДва\n\nТри');
});
test('Plain paragraphs and other presets never opt in by accident',()=>{
 for(const use of [false,true]){
  const c=setup(),d=request(c);
  if(use)d.messages[0].content='[NOCTURNE:DIALOGUE]';
  prepareMessenger(c,d);
  const s=use?'Раз\n\nДва':'Раз\n[[BUBBLE]]\nДва';
  c.chat.push(message(false,s));
  assert.equal(finishMessenger(c,3,'normal'),false);
  assert.equal(info(c.chat[3]),null);
  assert.equal(c.chat[3].mes,s);
 }
});
test('A series is visible to the model but counts as one attempt to reach the user',async()=>{
 const {episode}=await import('../modules/presence.js');
 const c=setup(),d=request(c);
 d.messages[0].content='[NOCTURNE:DIALOGUE]';
 prepareMessenger(c,d);
 receive(c,'Раз\n[[BUBBLE]]\nДва');
 const next=request(c);next.messages[0].content='[NOCTURNE:DIALOGUE]';
 prepareMessenger(c,next);
 assert.match(next.messages[1].content,/m1 — серия из 2/);
 cancelMessenger();
 assert.equal(episode(c,c.chat.length,Date.now()).count,1);
});

test('A reply picks one send of the visible variant, including its own paragraphs',()=>{
 const c=setup(),d=request(c);
 d.messages[0].content='[NOCTURNE:DIALOGUE]';
 prepareMessenger(c,d);
 const target=receive(c,'First\n[[BUBBLE]]\nSecond\n\nMiddle\n[[BUBBLE]]\nThird');
 const m=message(true,'Why?');c.chat.push(m);
 assert.equal(linkReply(m,target,3),false);
 assert.equal(linkReply(m,target,1),true);
 c.chat=JSON.parse(JSON.stringify(c.chat));
 assert.equal(info(c.chat.at(-1)).replyPart,1);
 for(const visible of [true,false]){
  const req=request(c);
  if(!visible)req.messages.splice(4,1);
  prepareMessenger(c,req);
  const last=req.messages.at(-1);
  assert.equal(last.role,'user');
  assert.match(last.content,/Second Middle.+\nWhy\?$/);
  assert.doesNotMatch(last.content,/First|Third/);
  const meta=req.messages.find(x=>x.content.includes('NOC:MESSENGER')).content;
  assert.doesNotMatch(meta,/First|Second|Third/);
  if(visible)assert.match(meta,/m1 ↪ m2 .*реплика 2/);
 }
 c.chat[3].mes='Different message';
 const edited=request(c);
 prepareMessenger(c,edited);
 assert.equal(edited.messages.at(-1).content,'Why?');
 assert.doesNotMatch(edited.messages[1].content,/m1 ↪ m2/);
 cancelMessenger();
});

test('Hourly context follows the visible history, including on a later swipe',()=>{
 const c=setup(),day=new Date(2026,1,1,23,30).getTime(),minute=60000;
 const ages=[185,135,15];
 c.chat.forEach((m,i)=>m.send_date=day-ages[i]*minute);
 c.chat.push(message(false,'PRIVATE'));
 const d=request(c,'swipe');d.messages[0].content='[NOCTURNE:DIALOGUE]';
 const before=structuredClone(c.chat);
 prepareMessenger(c,d,day);
 const meta=d.messages[1].content;
 assert.match(meta,/23:30 \(ночь\).*m3 20:25 \(3 ч. 5 мин. назад\).*m2 21:15.*m1 23:15/);
 assert.doesNotMatch(JSON.stringify(d),/PRIVATE/);
 assert.deepEqual(c.chat,before);
 assert.equal(d.messages.at(-1).content,'C');
 cancelMessenger();
});
test('Timing omits unknown or future dates and labels an older match when the input differs',()=>{
 const c=setup(),d=request(c);
 const now=new Date(2026,2,2,0,15).getTime();
 c.chat[0].send_date=now+1000;c.chat[1].send_date=now-20*60000;c.chat[2].send_date=null;
 d.messages[0].content='[NOCTURNE:DIALOGUE]';
 d.messages[2].content='B\u200b';
 d.messages[3].content='changed input';
 prepareMessenger(c,d,now);
 assert.match(d.messages[1].content,/m1 2026-03-01 23:55/);
 assert.doesNotMatch(d.messages[1].content,/m2 00:|m1 — последнее/);
 assert.equal(d.messages.at(-2).content,'[m1] B\u200b');
 assert.equal(d.messages.at(-1).content,'changed input');
 cancelMessenger();
});

test('Implicit series persist on the selected swipe with no text rewrite',()=>{
 const c=setup(),d=request(c);
 d.messages[0].content='[NOCTURNE:DIALOGUE] [NOCTURNE:INTENT]';
 prepareMessenger(c,d);
 const value='First.\n\nSecond.',m=receive(c,value);
 assert.equal(m.mes,value);assert.equal(m.swipes[0],value);
 assert.deepEqual(info(m).series,[1,1]);
 assert.deepEqual(m.swipe_info[0].extra,m.extra);
 const next=request(c,'swipe');next.messages[0].content=d.messages[0].content;
 prepareMessenger(c,next);
 m.swipe_id=1;m.swipes.push('Another.');m.mes=m.swipes[1];
 m.swipe_info.push({extra:structuredClone(m.extra)});
 finishMessenger(c,c.chat.length-1,'swipe');
 assert.equal(info(m)?.series,undefined);
 assert.deepEqual(m.swipe_info[0].extra.nocturne_messenger.series,[1,1]);
});

test('Decorated incoming replies can point only to a verified visible part, without quoting into system',()=>{
 const c=setup(),d=request(c);
 const preset='[NOCTURNE:DIALOGUE] [NOCTURNE:INTENT]';
 d.messages[0].content=preset;
 prepareMessenger(c,d);
 const target=receive(c,'First\n[[BUBBLE]]\nSecond\n\nMiddle\n[[BUBBLE]]\nThird');
 const m=message(true,'Why this?');c.chat.push(m);
 assert.equal(linkReply(m,target,1),true);
 const original=structuredClone(c.chat);
 for(const variant of ['visible','missing','replaced','different','ambiguous']){
  const req=request(c);
  req.messages[0].content=preset;
  const text=variant==='different'?'Other input':'*Why this?*';
  req.messages.at(-1).content=text;
  if(variant==='missing')req.messages.splice(-2,1);
  if(variant==='replaced')req.messages.at(-2).content='Another variant';
  if(variant==='ambiguous')req.messages.splice(-1,0,{role:'assistant',content:'Interruption'});
  req.messages.push({role:'system',content:'Post-history'});
  assert.equal(prepareMessenger(c,req),true);
  const cue=req.messages.at(-3);
  assert.equal(cue.role,'system');
  assert.equal(cue.content.includes('абзацы 2–3'),variant==='visible');
  assert.doesNotMatch(cue.content,/First|Second|Third|Middle|Why this/);
  assert.deepEqual(req.messages.slice(-2),[{role:'user',content:text},{role:'system',content:'Post-history'}]);
  assert.deepEqual(c.chat,original);
  cancelMessenger();
 }
});

test('Post-history system rows do not require a previous assistant, and real tools still block proximity',()=>{
 const c=setup();
 for(const mode of ['first','empty','tool','service']){
  const req=request(c);
  req.messages[0].content='[NOCTURNE:DIALOGUE] [NOCTURNE:INTENT]';
  if(mode==='first')req.messages.splice(1,2);
  if(mode==='empty')req.messages.at(-2).tool_calls=[];
  if(mode==='service')req.messages.at(-1).content='[NOCTURNE:FOLLOWUP]';
  const trailing=[{role:'system',content:'One'},{role:mode==='tool'?'tool':'system',content:'Two'}];
  req.messages.push(...trailing);
  const near=prepareMessenger(c,req);
  assert.equal(near,mode==='first'||mode==='empty');
  assert.deepEqual(req.messages.slice(-2),trailing);
  assert.equal(req.messages.at(-4).content.startsWith('[NOC:NOW'),near);
  cancelMessenger();
 }
});
