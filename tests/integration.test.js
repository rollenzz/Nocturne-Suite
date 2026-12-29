import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {followupDiagnostic} from '../modules/continuation.js';
import {setChatAllowed} from '../modules/scope.js';
const prompts={other:{value:'unrelated'}};
const handlers={};
const ctx={extensionSettings:{nocturne_suite:{time:{enabled:true,characters:['sylus.png']}}},characters:[{name:'Сайлас',avatar:'sylus.png'},{name:'Other',avatar:'other.png'}],chatId:'test',saveSettingsDebounced(){},characterId:0,mainApi:'openai',extensionPrompts:prompts,chat:[],eventTypes:{MESSAGE_RECEIVED:'received',GENERATION_STARTED:'started',GENERATE_AFTER_DATA:'after',CHAT_COMPLETION_SETTINGS_READY:'request',GENERATION_ENDED:'end',CHAT_CHANGED:'changed',MAIN_API_CHANGED:'api',APP_READY:'ready'},eventSource:{on:(n,fn)=>{(handlers[n]??=[]).push(fn)}},setExtensionPrompt:(key,value,position,depth,scan,role)=>{prompts[key]={value,position,depth,scan,role};}};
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
 await hook(chat,8000,()=>{},'normal'); assert.equal(own().length,1);assert.equal(prompts[prefix+'current'].role,0);assert.equal(prompts[prefix+'current'].scan,false);assert.equal(prompts[prefix+'current'].position,0);
 await hook(chat,8000,()=>{},'normal');assert.equal(own().length,1);
 await hook(chat.slice(-1),8000,()=>{},'swipe');assert.equal(own().length,1);
 await hook(chat,8000,()=>{},'quiet');assert.equal(own().length,0);
 await hook(chat,8000,()=>{},'normal');for(const fn of handlers.changed)fn();assert.equal(own().length,0);
 ctx.characterId=1;await hook(chat,8000,()=>{},'normal');assert.equal(own().length,0);
 ctx.characterId=0;ctx.groupId='g';await hook(chat,8000,()=>{},'normal');assert.equal(own().length,0);delete ctx.groupId;
 ctx.extensionSettings.nocturne_suite.time.enabled=false;await hook(chat,8000,()=>{},'normal');assert.equal(own().length,1);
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
  assert.equal(prompts[prefix+'depth_1'],undefined);
  assert.deepEqual(prompts.other,{value:'unrelated'});
 }
 ctx.chatId='not-enabled';await hook(chat,8000,()=>{},'normal');
 assert.deepEqual(Object.keys(prompts),['other']);
});

test('empty send, swipe and regenerate share the delivered turn across midnight on Vertex',async t=>{
 const instant=Date.parse('2026-03-05T00:40:00+03:00');
 t.mock.method(Date,'now',()=>instant);
 const emit=(key,...args)=>{for(const fn of handlers[key])fn(...args)};
 ctx.chatId='test';
 ctx.chatCompletionSettings={chat_completion_source:'vertexai',vertexai_model:'gemini-3.6-flash',use_sysprompt:true};
 const s=ctx.extensionSettings.nocturne_suite;
 s.music.enabled=false;s.calendar={};s.time.enabled=true;s.time.history=false;
 const run=async(mode,gap)=>{
  const tail=[{is_user:true,send_date:instant-51*60000,mes:'old'},
   {is_user:false,send_date:instant-gap,mes:'delivered'}];
  ctx.chat=[...tail];
  if(mode!=='normal')ctx.chat.push({is_user:false,send_date:instant-1000,mes:'discarded',swipe_id:2,swipes:['discarded']});
  emit('started',mode,{},false);
  if(mode==='regenerate')ctx.chat.pop();
  const saved=structuredClone(ctx.chat);
  await hook(tail.map((m,index)=>({...m,index})),8000,()=>{},mode);
  const data={prompt:[{role:'assistant',content:'delivered'}]};
  emit('after',data,false);
  emit('request',{messages:data.prompt,type:mode,...ctx.chatCompletionSettings,model:'gemini-3.6-flash'});
  emit('end');
  assert.equal(data.prompt.length,2);
  assert.equal(data.prompt.at(-1).role,'user');
  assert.deepEqual(ctx.chat,saved);
  return data.prompt.at(-1).content;
 };
 for(const mode of ['normal','swipe','regenerate']){
  const content=await run(mode,26*60000);
  assert.match(content,/^\[NOCTURNE:REOPEN\]/);
  assert.match(content,/26 мин\./);assert.match(content,/51 мин\./);
  assert.doesNotMatch(content,/FOLLOWUP|RESWIPE|дописать следом|discarded|delivered|old/);
  assert.match(followupDiagnostic(),/подтверждён.*После паузы · 26 мин\./);
  const short=await run(mode,30*1000);
  assert.match(short,/^\[NOCTURNE:(FOLLOWUP|RESWIPE)\]/);
  assert.match(short,/51 мин\./);
  assert.match(followupDiagnostic(),/Вдогонку/);
 }
 s.time.enabled=false;
 assert.match(await run('normal',26*60000),/REOPEN/);
 s.time.enabled=true;s.time.characters=[];
 assert.match(await run('swipe',26*60000),/REOPEN/);
 s.time.characters=['sylus.png'];
});


test('system-only dates and the final scheduled-end signal survive a missing calendar prompt', async t=>{
 const emit=(key,...args)=>{for(const fn of handlers[key])fn(...args)};
 const now=new Date(2026,1,2,19,45);
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 ctx.chatId='test';
 const s=ctx.extensionSettings.nocturne_suite;
 s.time={enabled:true,history:true,characters:['sylus.png']};
 s.calendar={routines:[{title:'Смена PRIVATE',days:[1],start:'10:00',end:'16:45',share:true}],
 sharing:{'sylus.png':{routine:true,ended:true}}};
 ctx.chat=[{is_user:true,send_date:+now-87000000,mes:'hi'},
  {is_user:false,send_date:+now-86500000,mes:'Сегодня встречи'},
  {is_user:true,send_date:+now-2000,mes:'Как ты?'}];
 emit('started','normal',{},false);
 await hook(ctx.chat.map((m,index)=>({...m,index})),8000,()=>{},'normal');
 assert.deepEqual(own(),[prefix+'current']);
 const p=prompts[prefix+'current'];
 assert.equal(p.position,0);assert.match(p.value,/вчера.*встречи/);
 const messages=[{role:'system',content:p.value},{role:'user',content:'Как ты?'}];
 const api={messages,type:'normal',model:'gemini-3.5-flash-lite',chat_completion_source:'vertexai'};
 emit('request',api);
 assert.ok(api.messages.some(m=>m.role==='system'&&m.content.includes('закончилось в 16:45')));
 assert.doesNotMatch(JSON.stringify(api),/PRIVATE|Дата переписки ·/);
 assert.equal(api.messages.at(-1).content,'Как ты?');
 const mes='Хорошо.\n\nДата переписки · далее 2026-02-02 (сегодня), понедельник 17:18 · пауза 2 ч.';
 ctx.chat.push({is_user:false,mes,swipes:[mes],swipe_id:0});
 emit('end');emit('received',3,'normal');
 assert.equal(ctx.chat.at(-1).mes,'Хорошо.');
});
test('empty send and its alternatives treat a reaction as a response, even across a pause',async()=>{
 const {toggleReaction}=await import('../modules/messenger-core.js');
 const emit=(key,...args)=>{for(const fn of handlers[key])fn(...args)};
 ctx.chatId='test';ctx.characterId=0;setChatAllowed(ctx,true);
 const s=ctx.extensionSettings.nocturne_suite;
 s.time={enabled:true,characters:['sylus.png']};s.music.enabled=false;
 ctx.chatCompletionSettings={chat_completion_source:'vertexai',vertexai_model:'gemini-3.6-flash',use_sysprompt:true};
 for(const mode of ['normal','swipe','regenerate']){
  const now=Date.now();
  const tail=[{is_user:true,send_date:now-1800000,mes:'A'},{is_user:false,send_date:now-(mode==='normal'?4:25)*60000,mes:'B?'}];
  ctx.chat=[...tail];
  toggleReaction(tail[1],'😭');
  if(mode!=='normal')ctx.chat.push({is_user:false,mes:'rejected',send_date:now});
  emit('started',mode,{},false);
  if(mode==='regenerate')ctx.chat.pop();
  await hook(tail.map((m,index)=>({...m,index})),8000,()=>{},mode);
  const data={prompt:[{role:'system',content:prompts[prefix+'current'].value},{role:'user',content:'A'},{role:'assistant',content:'B?'}]};
  emit('after',data,false);
  const api={messages:data.prompt,type:mode,...ctx.chatCompletionSettings,model:'gemini-3.6-flash'};
  emit('request',api);
  assert.match(api.messages.at(-1).content,/^\[NOCTURNE:REACTION\].*😭/);
  assert.match(followupDiagnostic(),/Ответ на реакцию 😭/);
  assert.doesNotMatch(JSON.stringify(api.messages),/пока ничего не написала|Нового пользовательского сообщения|REOPEN|rejected|Молчание/);
  assert.equal(api.messages.at(-2).content,'B?');
  emit('end');
 }
});

test('only a pause crossing a shared work ending suggests asking, without treating arrival as a fact',async t=>{
 const now=new Date(2026,1,2,18,40);
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 t.mock.method(Math,'random',()=>0.8);
 const emit=(key,...args)=>{for(const fn of handlers[key])fn(...args)};
 ctx.chatId='test';setChatAllowed(ctx,true);
 const s=ctx.extensionSettings.nocturne_suite;
 s.time={enabled:true,characters:['sylus.png']};s.music.enabled=false;
 const run=async(variant)=>{
  const work={title:'Работа PRIVATE',days:[1],start:'10:00',end:'16:30',share:true};
  const profile={routine:true,ended:true};
  s.calendar={routines:[work],sharing:{'sylus.png':profile}};
  if(variant==='hidden')profile.ended=false;
  if(variant==='private')work.share=false;
  if(variant==='other')work.title='Учёба';
  if(variant==='busy')s.calendar.routines.push({...work,start:'18:00',end:'20:00'});
  if(variant==='late')work.end='15:00';
  const last=variant==='already'?new Date(2026,1,2,17,30):new Date(2026,1,2,14,30);
  ctx.chat=[{is_user:true,mes:'hi',send_date:+last-100000},{is_user:false,mes:'hey',send_date:+last}];
  const type=variant==='retry'?'swipe':'normal',history=ctx.chat.slice();
  if(type==='swipe')ctx.chat.push({is_user:false,mes:'Ты дома? DRAFT',send_date:+now-5000});
  emit('started',type,{},false);
  await hook(history.map((m,index)=>({...m,index})),8000,()=>{},type);
  const data={prompt:[{role:'system',content:'[NOCTURNE:DIALOGUE]\n[NOCTURNE:THREAD]'},{role:'assistant',content:'hey'}]};
  emit('after',data,false);
  const api={messages:data.prompt,type,model:'gemini-3.6-flash',chat_completion_source:'vertexai'};
  emit('request',api);emit('end');
  const end=api.messages.at(-1).content;
  assert.match(end,/REOPEN/);
  assert.doesNotMatch(JSON.stringify(api),/PRIVATE|DRAFT|уже дома|без расспросов/);
  return end;
 };
 assert.match(await run('normal'),/по её графику закончилась работа/);
 for(const variant of ['hidden','private','other','busy','late','already']){
  assert.doesNotMatch(await run(variant),/по её графику закончилась работа/,variant);
 }
});

test('A direct address, an explanation and reopening take different paths through the real handlers',async t=>{
 const emit=(key,...args)=>{for(const fn of handlers[key])fn(...args)};
 ctx.chatId='test';setChatAllowed(ctx,true);
 t.mock.method(Math,'random',()=>0.8);
 for(const type of ['normal','swipe','regenerate'])for(const kind of ['opener','call','brief','open','flex','legacy']){
  const now=Date.now(),sent=kind==='call'||kind==='flex'?ctx.characters[0].name+' ':kind==='brief'?'Почему?':'Расскажешь мне про свой день?';
  const empty=kind==='opener';
  const chat=[{is_user:true,mes:'ok',send_date:now-6000000},{is_user:false,mes:'ok',send_date:now-3960000}];
  if(!empty)chat.push({is_user:true,mes:sent,send_date:now-1000});
  ctx.chat=[...chat];
  if(type!=='normal')ctx.chat.push({is_user:false,mes:'PRIVATE',swipes:['PRIVATE']});
  emit('started',type,{},false);
  if(type==='regenerate')ctx.chat.pop();
  await hook(chat.map((m,index)=>({...m,index})),8000,()=>{},type);
  const source=chat.map(m=>({role:m.is_user?'user':'assistant',content:m.mes}));
  if(kind==='flex')source.at(-1).content+='EXTRA';
  const d={prompt:[{role:'system',content:kind==='legacy'?'Other':'[NOCTURNE:DIALOGUE]'},...source]};
  emit('after',d,false);
  const api={messages:d.prompt,type,model:'gemini-3.6-flash',chat_completion_source:'vertexai'};
  emit('request',api);
  const text=JSON.stringify(api.messages);
  assert.doesNotMatch(text,/PRIVATE/);
  if(empty){
   assert.match(api.messages.at(-1).content,/^\[NOCTURNE:REOPEN\].*1 ч\. 6 мин.*со своей стороны/);
   assert.doesNotMatch(api.messages.at(-1).content,/пока ничего|нет вестей/);
  }else assert.equal(api.messages.at(-1).content,source.at(-1).content);
  assert.equal(text.split('[NOCTURNE:TURN]').length-1,empty||kind==='legacy'?0:1);
  const id=chat.length,answer='Это полный ответ. Вторая фраза тоже останется.';
  ctx.chat[id]={is_user:false,swipe_id:0,mes:answer,extra:{}};
  emit('received',id,type);emit('end');
  const receipt=ctx.chat[id].extra.nocturne_context;
  assert.equal(ctx.chat[id].mes,answer);
  if(empty)assert.equal(receipt.state,'opener');
  else if(kind==='legacy')assert.equal(receipt.state,'preset');
  else assert.equal(receipt.format,kind);
 }
});

test('A new session gets a greeting without a second instruction to pick a topic or explain why',async t=>{
 const instant=+new Date(2026,1,5,9,10);
 t.mock.timers.enable({apis:['Date'],now:instant});
 const emit=(key,...args)=>{for(const fn of handlers[key])fn(...args)};
 ctx.chatId='test';setChatAllowed(ctx,true);
 const s=ctx.extensionSettings.nocturne_suite;
 s.time={enabled:true,characters:['sylus.png']};s.music.enabled=false;s.calendar={};
 const run=async(type,gapHours,extra=false)=>{
  const then=instant-gapHours*3600000;
  const history=[{is_user:true,mes:'ok',send_date:then-60000},{is_user:false,mes:'bye',send_date:then}];
  if(extra)history.push({is_user:false,mes:'again',send_date:then+1000});
  ctx.chat=structuredClone(history);
  if(type!=='normal')ctx.chat.push({is_user:false,send_date:instant-1000,mes:'REJECTED. '+'word '.repeat(42)});
  emit('started',type,{},false);
  if(type==='regenerate')ctx.chat.pop();
  await hook(history.map((m,index)=>({...m,index})),8000,()=>{},type);
  const d={prompt:[{role:'system',content:'[NOCTURNE:DIALOGUE]'},...history.map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))]};
  emit('after',d,false);
  const api={messages:d.prompt,type,model:'gemini-3.6-flash',chat_completion_source:'vertexai'};
  emit('request',api);
  const content=JSON.stringify(api.messages);
  assert.doesNotMatch(content,/REJECTED|Зачем тебе захотелось|почему тебе хочется|BUBBLE/);
  const id=history.length;
  ctx.chat[id]={is_user:false,mes:'Hi!',swipe_id:0,extra:{}};
  emit('received',id,type);emit('end');
  return {content,receipt:ctx.chat[id].extra.nocturne_context};
 };
 for(const type of ['normal','swipe','regenerate']){
  const {content,receipt}=await run(type,7);
  assert.match(content,/REOPEN.*одно короткое приветствие/);
  assert.doesNotMatch(content,/её внимания|своей позиции|она подхватила|ты уже писал|смени начало/i);
  assert.equal(receipt.state,'opener');assert.equal(receipt.format,'contact');
 }
 assert.equal((await run('normal',7,true)).receipt.format,undefined);
 assert.equal((await run('normal',1)).receipt.format,undefined);
 assert.equal((await run('swipe',1)).receipt.format,'single');
});

test('A fast second send and its alternatives advance past the selected answer',async t=>{
 const emit=(key,...args)=>{for(const fn of handlers[key])fn(...args)};
 const instant=new Date(2026,3,12,15,15).getTime();
 t.mock.method(Date,'now',()=>instant);
 ctx.chatId='test';ctx.characterId=0;setChatAllowed(ctx,true);
 for(const type of ['normal','swipe','regenerate']){
  const sent='Беру зелёный. Он мне больше нравится.';
  const history=[{is_user:true,mes:'Какой берём?',send_date:instant-190000},
    {is_user:false,mes:sent,send_date:instant-19000,swipes:['UNSELECTED',sent],swipe_id:1}];
  ctx.chat=[...history];
  if(type!=='normal')ctx.chat.push({is_user:false,mes:'...',swipes:['Беру зелёный. PRIVATE','Беру зелёный. PRIVATE2']});
  emit('started',type,{},false);
  if(type==='regenerate')ctx.chat.pop();
  const before=structuredClone(ctx.chat);
  await hook(history.map((m,index)=>({...m,index})),8000,()=>{},type);
  const d={prompt:[{role:'system',content:'[NOCTURNE:DIALOGUE] [NOCTURNE:INTENT]'},
   {role:'user',content:history[0].mes},{role:'assistant',content:sent}]};
  emit('after',d,false);
  const api={messages:d.prompt,type,model:'gemini-3.6-flash',chat_completion_source:'vertexai'};
  emit('request',api);
  assert.deepEqual(ctx.chat,before);
  assert.equal(api.messages.at(-2).content,sent);
  assert.match(api.messages.at(-1).content,/^\[NOCTURNE:FOLLOWUP\].*уже доставлен/);
  assert.equal(api.messages.at(-1).content.includes('следующей мысли'),type!=='normal');
  assert.doesNotMatch(JSON.stringify(api.messages),/RESWIPE|PRIVATE|UNSELECTED|пересмотри/);
  ctx.chat[2]={is_user:false,swipe_id:0,mes:'А тебе?',extra:{}};
  emit('received',2,type);emit('end');
  const receipt=ctx.chat[2].extra.nocturne_context;
  assert.equal(receipt.state,'followup');
  assert.equal(receipt.anchor,'matched');
 }
});

test('The final cue stays next to the actual incoming turn across direct replies and alternative drafts',async()=>{
 const emit=(key,...args)=>{for(const fn of handlers[key])fn(...args)};
 ctx.chatId='test';setChatAllowed(ctx,true);
 for(const type of ['normal','swipe','regenerate']){
  const sent='Что за чудо!!!',now=Date.now();
  const history=[{is_user:true,mes:'hi',send_date:now-5000},{is_user:false,mes:'hi',send_date:now-3000},{is_user:true,mes:sent,send_date:now-1000}];
  ctx.chat=structuredClone(history);
  if(type!=='normal')ctx.chat.push({is_user:false,mes:'UNSELECTED',swipes:['UNSELECTED']});
  emit('started',type,{},false);
  if(type==='regenerate')ctx.chat.pop();
  await hook(history.map((m,index)=>({...m,index})),8000,()=>{},type);
  const d={prompt:[{role:'system',content:'[NOCTURNE:DIALOGUE] [NOCTURNE:INTENT]'},
   ...history.map(m=>({role:m.is_user?'user':'assistant',content:m.mes}))]};
  d.prompt.at(-1).content='*'+sent+'*';
  const extra=type==='normal'?[]:[{role:'system',content:'Post-history'}];
  d.prompt.push(...extra);
  emit('after',d,false);
  const api={messages:d.prompt,type,model:'gemini-3.7-flash',chat_completion_source:'vertexai'};
  const before=structuredClone(ctx.chat);
  emit('request',api);
  assert.deepEqual(ctx.chat,before);
  assert.deepEqual(api.messages.slice(-1-extra.length),[{role:'user',content:'*'+sent+'*'},...extra]);
  assert.equal(api.messages.at(-2-extra.length).role,'system');
  assert.match(api.messages.at(-2-extra.length).content,/одной короткой нежной репликой/);
  const firstUser=api.messages.findIndex(row=>row.role!=='system');
  const rest=api.messages.filter(row=>typeof row.content==='string'&&row.content.includes('Собеседница сама выбирает, когда ей отдыхать'));
  assert.equal(rest.length,1);
  assert.ok(api.messages.indexOf(rest[0])<firstUser);
  assert.match(rest[0].content,/по вашей договорённости/);
  assert.equal(JSON.stringify(api.messages).split('[NOC:NOW').length,2);
  assert.doesNotMatch(JSON.stringify(api.messages),/UNSELECTED/);
  const answer='A. B. C.';
  ctx.chat[3]={is_user:false,mes:answer,swipe_id:0,extra:{}};
  emit('received',3,type);emit('end');
  assert.equal(ctx.chat[3].extra.nocturne_context.near,true);
  assert.equal(ctx.chat[3].mes,answer);
 }
});
