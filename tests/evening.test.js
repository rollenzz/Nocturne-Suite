import test from 'node:test';
import assert from 'node:assert/strict';
import {setChatAllowed} from '../modules/scope.js';
import {clearPrefix,protectFlash,prefixState,showPrefix} from '../modules/flash-prefix.js';
import {attachCue,draftProfile,retryCue,DIALOGUE_MARKER} from '../modules/variation.js';
import {beginContinuation,applyContinuation,finalizeContinuation,verifyContinuation,clearContinuation} from '../modules/continuation.js';
const tag='<think>';
function context(){
 const ctx={mainApi:'openai',chatId:'test',characterId:0,characters:[{avatar:'x'}],
  extensionSettings:{connectionManager:{selectedProfile:'one',profiles:['one','two'].map(id=>({id,'start-reply-with':tag,model:'other'}))}},
  powerUserSettings:{user_prompt_bias:tag},chat:[],saves:0,saveSettingsDebounced(){this.saves++}};
 setChatAllowed(ctx,true);ctx.saves=0;
 return ctx;
}
const msg=(role,content)=>({role,content});
const req=messages=>({messages,type:'normal',model:'gemini-3.6-flash',chat_completion_source:'vertexai'});
test('Flash cleans only orphan assistant prefixes in a new payload and leaves stored history untouched',()=>{
 const ctx=context(),before=structuredClone(ctx.extensionSettings);
 const list=[msg('system',tag+'rules'),msg('user',tag+'quote'),
  {...msg('assistant',tag+'reply'),signature:'xyz'},
  msg('assistant',[{type:'text',text:tag+'hi',signature:'s'},{type:'image_url',image_url:'image'}]),
  msg('assistant',tag+'paired</think>text'),msg('assistant','mention '+tag),
  msg('assistant',[{type:'text',text:tag+'abc'},{type:'text',text:'</think>'}]),
  {...msg('assistant',tag+'tool'),tool_calls:[]},msg('user','q'),msg('assistant',tag)];
 const snap=structuredClone(list);
 const data=req(list);const report=protectFlash(ctx,data);
 assert.deepEqual(list,snap);assert.deepEqual(ctx.extensionSettings,before);assert.equal(ctx.saves,0);
 assert.equal(data.messages.length,list.length-1);
 assert.equal(data.messages[2].content,'reply');assert.equal(data.messages[2].signature,'xyz');
 assert.equal(data.messages[3].content[0].text,'hi');
 assert.equal(data.messages[3].content[0].signature,'s');
 assert.equal(data.messages[3].content[1].image_url,'image');
 assert.deepEqual(data.messages.slice(0,2),list.slice(0,2));
 assert.deepEqual(data.messages.slice(4),list.slice(4,-1));assert.doesNotMatch(report,/xyz|quote|paired/);
 assert.equal(data.messages.at(-1).role,'user');
});
test('Flash guard respects chat, generation type, provider, prefill and schema boundaries',()=>{
 const ctx=context(),list=[msg('user','x'),msg('assistant',tag)];
 for(const patch of [{type:'quiet'},{type:'continue'},{json_schema:{}},{model:'other'},{chat_completion_source:'deepseek'}]){
  const data={...req(list),...patch};assert.equal(protectFlash(ctx,data),null);assert.equal(data.messages,list);
 }
 ctx.powerUserSettings.user_prompt_bias='another';
 const data=req(list);protectFlash(ctx,data);assert.equal(data.messages,list);
 setChatAllowed(ctx,false);assert.equal(protectFlash(ctx,req(list)),null);
});
test('clear action rechecks identity, scope, field content and changes only the selected profile',()=>{
 const c=context(),manager=c.extensionSettings.connectionManager,expected=prefixState(c);
 const input={value:tag,dispatchEvent:e=>assert.equal(e.type,'input')};
 manager.selectedProfile='two';assert.equal(clearPrefix(c,expected,input),false);
 manager.selectedProfile='one';c.powerUserSettings.user_prompt_bias=tag+'word';
 assert.equal(clearPrefix(c,expected,input),false);assert.equal(c.saves,0);
 c.powerUserSettings.user_prompt_bias=tag;assert.ok(clearPrefix(c,expected,input));
 assert.equal(manager.profiles[0]['start-reply-with'],'');assert.equal(manager.profiles[0].model,'other');
 assert.equal(manager.profiles[1]['start-reply-with'],tag);assert.equal(input.value,'');
 assert.equal(c.powerUserSettings.user_prompt_bias,'');assert.equal(c.saves,1);
 c.powerUserSettings.user_prompt_bias=tag;setChatAllowed(c,false);
 assert.equal(clearPrefix(c,prefixState(c),input),false);
});
test('profile warning appears even after the visible field was manually cleared',()=>{
 const c=context();c.powerUserSettings.user_prompt_bias='';
 const label={},button={},box={querySelector:s=>s==='span'?label:button},panel={querySelector:()=>box};
 showPrefix(c,panel);assert.equal(box.hidden,false);assert.match(label.textContent,/профиль/);
 assert.doesNotMatch(label.textContent,/общее поле/);
 assert.equal(c.saves,0);
});
test('retry hints use local features, independent of numbering and private text',()=>{
 const row={mes:'...',swipes:['Похоже, дирижабль улетел.','Похоже, дирижабль вернулся.'],swipe_id:2};
 const d=draftProfile(row);assert.ok(d.repeated&&d.latestGuess);
 assert.equal(retryCue(d),retryCue(draftProfile({...row,swipe_id:44})));
 assert.doesNotMatch(retryCue(d),/дирижабль|Похоже/);
 assert.notEqual(retryCue(d),retryCue(draftProfile({mes:'Как дела?'})));
 assert.equal(attachCue({prompt:[msg('system','legacy')]},d),false);
 assert.equal(attachCue({prompt:[msg('user',DIALOGUE_MARKER)]},d),false);
});
test('ordinary retry changes only the Evening system block, never the inbound turn',()=>{
 for(const mode of ['swipe','regenerate']){
  const c=context();c.chat=[{is_user:true,mes:'hi'},{is_user:false,mes:'PRIVATE?',swipes:['PRIVATE?']}];
  beginContinuation(c,mode);
  if(mode==='regenerate')c.chat.pop();
  applyContinuation(c,mode,c.chat.slice(0,1));
  const history=structuredClone(c.chat);
  const input=[msg('system','main'),msg('system',DIALOGUE_MARKER+'\nvoice'),msg('user','hi')];
  const data={prompt:input};
  assert.equal(finalizeContinuation(c,data,true),false);assert.equal(data.prompt,input);
  finalizeContinuation(c,data);
  assert.notEqual(data.prompt[1].content,input[1].content);
  assert.deepEqual(data.prompt.slice(2),input.slice(2));assert.equal(data.prompt.length,3);
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE|RESWIPE/);
  assert.deepEqual(c.chat,history);clearContinuation(c);
 }
});
test('continuation survives a hidden prefill and stale guesses never enter the prompt',()=>{
 const c=context();
 c.chat=[{is_user:true,mes:'ok'},{is_user:false,mes:tag+'hi'},{is_user:false,mes:'Похоже, PRIVATE.',swipes:['Похоже, PRIVATE.']}];
 assert.ok(beginContinuation(c,'swipe'));
 assert.ok(applyContinuation(c,'swipe',c.chat.slice(0,2),{reopen:true,elapsed:'18 мин.'}));
 const data={prompt:[msg('assistant',tag+'hi'),msg('assistant',tag)]};
 finalizeContinuation(c,data);
 const payload={...req(data.prompt),type:'swipe'};
 protectFlash(c,payload);
 assert.equal(payload.messages.length,2);
 assert.match(payload.messages[1].content,/REOPEN.*Отпусти/);
 assert.doesNotMatch(JSON.stringify(payload.messages),/PRIVATE|<think>/);
 assert.ok(verifyContinuation(c,payload));clearContinuation(c);
});
test('a multimodal system cue preserves siblings and article content without exposing drafts',()=>{
 const original=[msg('system',[{type:'text',text:DIALOGUE_MARKER},{type:'text',text:'article'}]),msg('user','ok')];
 const data={prompt:original};
 assert.ok(attachCue(data,draftProfile({mes:'PRIVATE?'})));
 assert.equal(original[0].content[0].text,DIALOGUE_MARKER);
 assert.equal(data.prompt[0].content[1].text,'article');
 assert.doesNotMatch(JSON.stringify(data),/PRIVATE/);
});
test('a new ordinary swipe has no effect after switching chats or a non-Evening prompt',()=>{
 const c=context();c.chat=[{is_user:true,mes:'hi'},{is_user:false,mes:'PRIVATE'}];
 beginContinuation(c,'swipe');applyContinuation(c,'swipe',c.chat.slice(0,1));
 const data={prompt:[msg('system',DIALOGUE_MARKER),msg('user','hi')]};
 c.chatId='two';setChatAllowed(c,true);finalizeContinuation(c,data);
 assert.equal(data.prompt[0].content,DIALOGUE_MARKER);
 clearContinuation(c);
});
test('new topics after silence do not require invented news or repeat the last exchange',()=>{
 const c=context();
 c.chat=[{is_user:true,mes:'Есть задумка?'},{is_user:false,mes:'Секретная.'},{is_user:true,mes:'Ладно.'},{is_user:false,mes:'До связи.'}];
 const previous=c.chat.slice();
 const swipes=['Нашёл сегодня PRIVATE.','Эта секретная идея PRIVATE.', 'Мне захотелось тебе написать.'];
 c.chat.push({is_user:false,mes:swipes[2],swipes});
 const saved=structuredClone(c.chat);
 assert.ok(beginContinuation(c,'swipe'));
 assert.ok(applyContinuation(c,'swipe',previous,{reopen:true,elapsed:'15 мин.'}));
 const data={prompt:[msg('assistant','До связи.')]};
 finalizeContinuation(c,data);
 const cue=data.prompt.at(-1).content;
 assert.match(cue,/REOPEN.*без историй.*реакция уже.*Само обращение/);
 assert.doesNotMatch(cue,/PRIVATE|секретная|захотелось/);
 assert.deepEqual(c.chat,saved);
 clearContinuation(c);
});
test('discarded news is recognized across different wording without raw draft injection',()=>{
 for(const mes of ['Только что попытался утащить PRIVATE','Вчера нашла PRIVATE','Наткнулся на PRIVATE','Притащили PRIVATE']){
  const d=draftProfile({mes});
  assert.equal(d.story,true);
  assert.doesNotMatch(retryCue(d),/PRIVATE/);
 }
 assert.equal(draftProfile({mes:'Ты как?'}).story,false);
});
