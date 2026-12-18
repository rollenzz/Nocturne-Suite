import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setChatAllowed} from '../modules/scope.js';
const prompts={other:{value:'unrelated'}};
const handlers={};
const ctx={extensionSettings:{nocturne_suite:{time:{enabled:true,characters:['sylus.png']}}},characters:[{name:'Сайлас',avatar:'sylus.png'},{name:'Other',avatar:'other.png'}],chatId:'test',saveSettingsDebounced(){},characterId:0,mainApi:'openai',extensionPrompts:prompts,chat:[],eventTypes:{GENERATION_STARTED:'started',CHAT_CHANGED:'changed',MAIN_API_CHANGED:'api',APP_READY:'ready'},eventSource:{on:(n,fn)=>{(handlers[n]??=[]).push(fn)}},setExtensionPrompt:(key,value,position,depth,scan,role)=>{prompts[key]={value,position,depth,scan,role};}};
globalThis.SillyTavern={getContext:()=>ctx};
globalThis.document={readyState:'complete',body:{classList:{remove(){}}},addEventListener(){},getElementById:()=>null,querySelector:()=>null};
globalThis.window={addEventListener(){}};
globalThis.location=new URL('http://localhost/');
globalThis.requestAnimationFrame=()=>1;
globalThis.fetch=async url=>{
 assert.ok(url.pathname.endsWith('/Grumpy_Crow_.zip'));
 return new Response(readFileSync(new URL('../Grumpy_Crow_.zip',import.meta.url)));
};
setChatAllowed(ctx,true);
const nativeTimer=globalThis.setTimeout;
globalThis.setTimeout=()=>1;
try{await import('../index.js');}finally{globalThis.setTimeout=nativeTimer;}
const hook=globalThis.nocturneSuiteGenerationInterceptor;
const now=Date.now();
const chat=[{is_user:true,send_date:now-5*3600000,mes:'a'},{is_user:false,send_date:now-4*3600000,mes:'b'},{is_user:true,send_date:now-5000,mes:'c'}];
const prefix='nocturne_suite_time_';
const own=()=>Object.keys(prompts).filter(x=>x.startsWith(prefix));
test('native injection, reset, scope, and skip auxiliary requests',async()=>{
 await hook(chat,8000,()=>{},'normal'); assert.equal(own().length,2);assert.equal(prompts[prefix+'current'].role,0);assert.equal(prompts[prefix+'current'].scan,false);assert.equal(prompts[prefix+'depth_1'].depth,1);
 await hook(chat,8000,()=>{},'normal');assert.equal(own().length,2);
 await hook(chat.slice(-1),8000,()=>{},'swipe');assert.equal(own().length,1);
 await hook(chat,8000,()=>{},'quiet');assert.equal(own().length,0);
 await hook(chat,8000,()=>{},'normal');for(const fn of handlers.changed)fn();assert.equal(own().length,0);
 ctx.characterId=1;await hook(chat,8000,()=>{},'normal');assert.equal(own().length,0);
 ctx.characterId=0;ctx.groupId='g';await hook(chat,8000,()=>{},'normal');assert.equal(own().length,0);delete ctx.groupId;
 ctx.extensionSettings.nocturne_suite.time.enabled=false;await hook(chat,8000,()=>{},'normal');assert.equal(own().length,0);
 assert.equal(prompts.other.value,'unrelated');assert.deepEqual(chat.map(x=>x.mes),['a','b','c']);
});
test('Flash promotes active Nocturne instructions, leaves history and other extensions alone', async()=>{
 ctx.chatCompletionSettings={chat_completion_source:'makersuite',google_model:'gemini-3.6-flash',use_sysprompt:true};
 const s=ctx.extensionSettings.nocturne_suite;
 s.time.enabled=true;s.music.enabled=true;s.calendar={sharing:{'sylus.png':{events:true}}};
 for (const mode of ['normal','swipe','regenerate']) {
  await hook(chat,8000,()=>{},mode);
  for(const key of ['time_current','music','calendar','stickers']){
   const p=prompts['nocturne_suite_'+key];
   assert.ok(p?.value?.startsWith('[NOCTURNE '),key);
   assert.deepEqual([p.position,p.role,p.scan],[0,0,false],key);
  }
  assert.equal(prompts[prefix+'depth_1'].position,1);
  assert.deepEqual(prompts.other,{value:'unrelated'});
 }
 ctx.chatId='not-enabled';await hook(chat,8000,()=>{},'normal');
 assert.deepEqual(Object.keys(prompts),['other']);
});
