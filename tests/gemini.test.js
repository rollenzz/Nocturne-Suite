import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placeCurrentBlocks,describeRequest,savedReport,liveReport} from '../modules/gemini.js';

const p=(value,depth=0)=>({position:1,depth,value,scan:false,role:0});
function mock(){
 return {mainApi:'openai',chatCompletionSettings:{chat_completion_source:'makersuite',google_model:'gemini-3.6-flash'},
   extensionPrompts:{nocturne_suite_stickers:p('[NOCTURNE STICKERS — test]'),nocturne_suite_time_depth_2:p('[NOCTURNE TIME MARKER: test]',2),foreign:p('x'),nocturne_suite_music:p('[NOCTURNE MUSIC — test]')},
   setExtensionPrompt(k,value,position,depth,scan,role){this.extensionPrompts[k]={value,position,depth,scan,role}}};
}
test('only allowlisted blocks move exactly once, same text and metadata',()=>{
 for(const src of ['makersuite','vertexai','openrouter','custom']){
  const c=mock(),before=structuredClone(c.extensionPrompts);
  c.getChatCompletionModel=()=>'google/gemini-3.6-flash';
  c.chatCompletionSettings.chat_completion_source=src;
  placeCurrentBlocks(c,'normal');placeCurrentBlocks(c,'normal');
  before.nocturne_suite_stickers.position=0;before.nocturne_suite_music.position=0;
  assert.deepEqual(c.extensionPrompts,before);
 }
});
test('preserve other models, disabled or absolute main, other API, quiet runs',()=>{
 for(const kv of [{google_model:'gemini-3.1-pro'},{prompts:[{identifier:'main',role:'system',injection_position:1}]},
  {chat_completion_source:'deepseek'},{prompt_order:[{character_id:100001,order:[]}]}]){
  const c=mock();Object.assign(c.chatCompletionSettings,kv);placeCurrentBlocks(c,'normal');
  assert.equal(c.extensionPrompts.nocturne_suite_music.position,1);
 }
 const c=mock();placeCurrentBlocks(c,'quiet');c.mainApi='textgenerationwebui';placeCurrentBlocks(c,'normal');
 assert.equal(c.extensionPrompts.nocturne_suite_music.position,1);
});
test('external metadata, calendar titles and filtered prompts are never promoted',()=>{
 const c=mock();c.extensionPrompts.nocturne_suite_music.value+='\n[NOCTURNE MUSICBRAINZ — x]';
 c.extensionPrompts.nocturne_suite_calendar=p('[NOCTURNE CALENDAR CONTEXT — x] [{"title":"x"}]');
 c.extensionPrompts.nocturne_suite_stickers.filter=()=>false;
 placeCurrentBlocks(c,'normal');assert.ok(Object.values(c.extensionPrompts).every(x=>x.position===1));
});
const user={role:'user',content:'PRIVATE USER'};
const sys={role:'system',content:'[NOCTURNE STICKERS — test] PRIVATE'};
const api={type:'normal',model:'gemini-3.6-flash',chat_completion_source:'makersuite',use_sysprompt:true,secret:'PRIVATE'};
test('diagnostic handles arrays, merges and tail, never prints private fields or mutates',()=>{
 const data={...api,messages:[{role:'assistant',content:'PRIVATE'},user,sys]};
 const copy=structuredClone(data);
 const report=liveReport(data);
 assert.match(report,/После неё — стикеры/);assert.match(report,/присоединиться/);
 assert.doesNotMatch(report,/PRIVATE/);assert.deepEqual(data,copy);
 const next=liveReport({...api,messages:[sys,{role:'user',content:[{type:'text',text:'PRIVATE'},{type:'image_url',image_url:{url:'PRIVATE'}}]}]});
 assert.match(next,/В начале — стикеры/);assert.match(next,/После неё блоков нет/);assert.doesNotMatch(next,/PRIVATE/);
 assert.equal(liveReport({...data,type:'quiet'}),'');
 assert.doesNotMatch(liveReport({...data,custom_prompt_post_processing:'merge'}),/присоединиться/);
 assert.doesNotMatch(liveReport({...data,chat_completion_source:'custom'}),/присоединиться/);
 assert.match(describeRequest([{role:'user',content:'[NOCTURNE:FOLLOWUP] x'}]),/Продолжение/);
});
test('only matching current chat slot, no fallback on missing or edited user message',()=>{
 const chat=[{is_user:true,mes:user.content},{is_user:false,mes:'ok'}];
 const item={mesId:1,main_api:'openai',rawPrompt:[user,sys]};
 assert.match(savedReport(chat,[item]),/стикеры/);
 assert.equal(savedReport(chat,[{...item,mesId:2}]),null);
 assert.equal(savedReport(chat,[{...item,rawPrompt:'string'}]),null);
 assert.equal(savedReport([...chat,{is_user:true,mes:'next'},{is_user:false,mes:'reply'}],[item]),null);
 chat[0].mes='changed';assert.equal(savedReport(chat,[item]),null);
});
test('calendar titles precede ordinary turns and keep their original role and text',()=>{
 const c=mock(),value='[NOCTURNE CALENDAR CONTEXT — x] [{"title":"x"}]';
 c.extensionPrompts.nocturne_suite_calendar=p(value);
 placeCurrentBlocks(c,'swipe',[{is_user:false},{is_user:true}]);
 assert.deepEqual(c.extensionPrompts.nocturne_suite_calendar,p(value,1));
 const q=describeRequest([{role:'assistant',content:'hi'},{role:'system',content:value},user]);
 assert.match(q,/Перед репликой — календарь/);
 assert.match(q,/После неё блоков нет/);
});
test('a delayed opener is a virtual turn in live and saved reports',()=>{
 const rawPrompt=[{role:'assistant',content:'sent'},{role:'user',content:'[NOCTURNE:REOPEN] hidden'}];
 const item={mesId:2,main_api:'openai',rawPrompt};
 const chat=[{is_user:true,mes:'q'},{is_user:false,mes:'sent'},{is_user:false,mes:'next'}];
 for(const report of [describeRequest(rawPrompt),savedReport(chat,[item])]){
  assert.match(report,/После паузы/);assert.doesNotMatch(report,/hidden|Входящая реплика/);
 }
});
