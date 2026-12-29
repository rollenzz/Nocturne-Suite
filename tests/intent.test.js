import test from 'node:test';
import assert from 'node:assert/strict';
import {setChatAllowed} from '../modules/scope.js';
import {applyFormat,rhythmMark} from '../modules/rhythm.js';
import {DIALOGUE_MARKER,INTENT_MARKER,intentHead,draftProfile,attachCue} from '../modules/variation.js';
import {prepareMessenger,cancelMessenger} from '../modules/messenger-core.js';
import {applyPresence} from '../modules/presence.js';
import {prepareTurn,trackContext,finishTurn,contextLine} from '../modules/turn.js';

function assemble(mes,{intent=true,drafts,mode='normal'}={}){
 const chat=[{is_user:true,mes,extra:{}}];
 const c={extensionSettings:{},characterId:0,characters:[{name:'Алекс',avatar:'test'}],chatId:'room',mainApi:'openai',chat,saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const head=[DIALOGUE_MARKER,...(intent?[INTENT_MARKER]:[])];
 const data={type:mode,max_tokens:4000,model:'gemini-3.6-flash',chat_completion_source:'vertexai',
  messages:[...head.map(content=>({role:'system',content})),{role:'user',content:mes}]};
 if(drafts){
  const target={mes:drafts.at(-1),is_user:false,swipes:drafts,extra:{}};
  if(mode==='swipe')chat.push(target);
  const a={prompt:data.messages};
  attachCue(a,draftProfile(target));data.messages=a.prompt;
 }
 const snapshot=structuredClone(chat),report={};
 prepareTurn(c,data);
 applyPresence(c,data,Date.now(),report);
 report.format=applyFormat(c,data,chat[0],data.messages.at(-1),report.match);
 prepareMessenger(c,data);cancelMessenger();
 trackContext(c,report);
 assert.deepEqual(chat,snapshot);
 assert.equal(data.max_tokens,4000);
 assert.equal(data.messages.at(-1).content,mes);
 const system=data.messages.filter(r=>r.role==='system').map(r=>r.content).join('\n');
 chat[1]={is_user:false,mes:'Example.',extra:{}};
 finishTurn(c,1,mode);
 return {system,format:report.format,line:contextLine(c)};
}

test('Preset owns direct answer length for both a handoff and a brief question',()=>{
 for(const mode of ['normal','swipe','regenerate']){
  for(const s of ['Сегодня уже всё обсудили, я позже сама выйду на связь.','Объясни подробнее?']){
   const {system,format,line}=assemble(s,{mode,drafts:mode==='normal'?null:['PRIVATE']});
   assert.equal(format,'intent');
   assert.match(line,/ритм по смыслу/);
   assert.ok(!system.includes(rhythmMark));
   assert.doesNotMatch(system,/Когда есть что рассказать|Если разговор о тебе|PRIVATE/);
  }
 }
});
test('Verified calls keep a dedicated cue. Legacy prompts retain their own rhythm',()=>{
 assert.equal(assemble('алекс?!').format,'call');
 assert.match(assemble('алекс?!').system,/один звук/);
 assert.equal(assemble('Можно подробнее?',{intent:false}).format,'brief');
 assert.equal(assemble('Хочу узнать про твои планы',{intent:false}).format,'open');
});
test('Only leading system prompts can opt in, including multipart content',()=>{
 const part={role:'system',content:[{type:'text',text:INTENT_MARKER}]};
 assert.ok(intentHead([part]));
 assert.equal(intentHead([{role:'user',content:INTENT_MARKER},part]),false);
 assert.equal(intentHead([{role:'assistant',content:INTENT_MARKER}]),false);
 assert.equal(assemble('Тут текст '+INTENT_MARKER+' с продолжением',{intent:false}).format,'open');
});
test('Repeated short drafts drop split suggestion without putting rejected text in request',()=>{
 const drafts=['Отлично, договорились. PRIVATE','Отлично, договорились. HIDDEN'];
 const mes='Спасибо за разговор, напишу как освобожусь.';
 assert.match(assemble(mes,{intent:false}).system,/BUBBLE/);
 assert.doesNotMatch(assemble(mes).system,/BUBBLE/);
 const {system}=assemble(mes,{mode:'swipe',drafts});
 assert.match(system,/достаточно отклика/);
 assert.doesNotMatch(system,/BUBBLE|PRIVATE|HIDDEN/);
});

test('Preset status is independent of receipts and respects main order, role and triggers',async()=>{
 const {rhythmStatus}=await import('../modules/turn.js');
 const prompts=[DIALOGUE_MARKER,INTENT_MARKER].map((content,i)=>({identifier:String(i),role:'system',content}));
 const order=prompts.map(p=>({identifier:p.identifier,enabled:true}));
 const c={chatCompletionSettings:{prompts,prompt_order:[{character_id:100000,order:[]},{character_id:'100001',order}]}};
 assert.match(rhythmStatus({}),/недоступны/);
 assert.equal(rhythmStatus(c),'Включён в пресете');
 order[1].enabled=false;
 assert.match(rhythmStatus(c),/Проверь/);
 order[1].enabled=true;prompts[1].role='user';
 assert.match(rhythmStatus(c),/Проверь/);
 prompts[1].role='system';prompts[1].injection_trigger=['swipe'];
 assert.match(rhythmStatus(c),/Проверь/);
 prompts[1].injection_trigger=[];order.unshift({identifier:'chatHistory',enabled:true});
 assert.match(rhythmStatus(c),/Проверь/);
 prompts.pop();assert.match(rhythmStatus(c),/нет блока/);
});
test('Switching providers records the new slot without applying Flash cleanup to other models',()=>{
 const chat=[{is_user:true,mes:'Question'},{is_user:false,mes:'First'}];
 const c={extensionSettings:{},characterId:0,characters:[{avatar:'test'}],chatId:'room',mainApi:'openai',chat,saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const m=chat[1],raw='[d1] Reply',extra={nocturne_context:{slot:0,version:'old'}};
 for(const [provider,model] of [['deepseek','deepseek-v4-pro'],['makersuite','gemini-4-helium']]){
  const request={type:'swipe',chat_completion_source:provider,model,messages:[{role:'system',content:DIALOGUE_MARKER},{role:'user',content:'Question'}]};
  const orig=structuredClone(request);
  prepareTurn(c,request);trackContext(c,{state:'ordinary',format:'intent'});
  Object.assign(m,{swipe_id:1,mes:raw,extra:structuredClone(extra),swipe_info:[{extra},{extra:structuredClone(extra)}]});
  finishTurn(c,1,'swipe');
  assert.equal(m.mes,raw);assert.deepEqual(request,orig);
  assert.match(contextLine(c),/Вариант 2 .*ритм по смыслу/);
  assert.equal(m.swipe_info[0].extra.nocturne_context.version,'old');
 }
});

test('Brief contact gets an explicit stopping point without clipping substantive questions',()=>{
 const cue=/только знак контакта, ответь одним словом/;
 assert.match(assemble('Я тут!').system,cue);
 assert.match(assemble('Мне плохо').system,/переживание, отзовись по существу/);
 assert.doesNotMatch(assemble('Что ты об этом думаешь?').system,cue);
});

test('Responding to feelings is conditional, across direct replies and retries',()=>{
 for(const mode of ['normal','swipe','regenerate']){
  const drafts=mode==='normal'?undefined:['PRIVATE'];
  const {system}=assemble('Это меня так тронуло',{mode,drafts});
  assert.match(system,/Когда она делится/);
  assert.match(system,/без указаний и прощания/);
  assert.match(system,/просит о помощи или есть опасность/);
  assert.doesNotMatch(system,/PRIVATE|Это меня так тронуло/);
 }
});
test('Similar add-ons after different reactions prompt a change without quoting drafts',()=>{
 const a='PRIVATE. Завтра пришли фотографию открытки.';
 const b='HIDDEN! Обязательно пришли мне фотографию.';
 const profile=draftProfile({swipes:[a,b]});
 assert.equal(profile.ending,true);
 assert.equal(profile.repeated,false);
 assert.equal(profile.overlap,false);
 assert.doesNotMatch(JSON.stringify(profile),/PRIVATE|HIDDEN|открытк/);
 for(const mode of ['swipe','regenerate']){
  const {system}=assemble('Мне очень понравилось!',{mode,drafts:[a,b]});
  assert.match(system,/без привычной концовки/);
  assert.doesNotMatch(system,/PRIVATE|HIDDEN|фотографию/);
 }
 assert.equal(draftProfile({swipes:[a,a]}).ending,false);
 assert.equal(draftProfile({swipes:['Оставь фотографию открытки.','Хочу фотографию открытки!']}).ending,false);
 assert.equal(draftProfile({swipes:[a,b,'Ага','Ой','Да','Что?']}).ending,false);
});

test('A direct retry checks earlier delivered endings, including when alternatives differ',()=>{
 const ending='Проверь свой новый почтовый ящик.';
 const active={swipes:['Я согласен. '+ending+' На сегодня всё.','Да, это важно. Наберу позднее.']};
 const selected={is_user:false,mes:'Отлично получилось! '+ending};
 assert.equal(draftProfile(active).ending,false);
 const positive=draftProfile(active,[selected]);
 assert.equal(positive.historyEnding,true);
 const data={prompt:[{role:'system',content:DIALOGUE_MARKER}]};
 assert.ok(attachCue(data,positive));
 assert.match(data.prompt[0].content,/из прежнего разговора/);
 assert.doesNotMatch(data.prompt[0].content,/ящик|Наберу|получилось/);
 for(const history of [[{...selected,is_user:true}],[{...selected,is_system:true}],
  [{is_user:false,mes:'Выбрал другой вариант.',swipes:[selected.mes]}],[{is_user:false,mes:ending}]]){
  assert.equal(draftProfile(active,history).historyEnding,false);
 }
});
