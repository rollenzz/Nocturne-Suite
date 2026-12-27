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
 const c=setup(),d=request(c);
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
 assert.match(d.messages[1].content,/\[\[BUBBLE\]\]/);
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
