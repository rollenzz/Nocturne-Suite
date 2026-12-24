import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placeCurrentBlocks} from '../modules/gemini.js';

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
test('calendar titles precede ordinary turns and keep their original role and text',()=>{
 const c=mock(),value='[NOCTURNE CALENDAR CONTEXT — x] [{"title":"x"}]';
 c.extensionPrompts.nocturne_suite_calendar=p(value);
 placeCurrentBlocks(c,'swipe',[{is_user:false},{is_user:true}]);
 assert.deepEqual(c.extensionPrompts.nocturne_suite_calendar,p(value,1));
});
