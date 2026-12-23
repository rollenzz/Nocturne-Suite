import {dialogueHead,moodFollowup} from './mood.js';
import {feedback} from './messenger-core.js';
import {REOPEN_MINUTES,parseTimestamp} from './time.js';
import {scheduleState} from './calendar.js';
import {startInitiative,resumeInitiative,resetInitiatives,delivered,hasInitiative} from './initiative.js';
import {clean,opening,draftProfile,attachCue} from './variation.js';
import {suiteActive,chatIdentity,scopeRevision} from './scope.js';
// Empty Send and regeneration of its reply share a virtual user turn.
// Only the assembled request is changed. Nothing is written to chat history.
export const CONTINUATION_KEY='nocturne_suite_followup';
// The marker selects the turn. Character voice and relationship live in the preset.
const CONTEXT_RULE='Твоё последнее сообщение уже доставлено. Собеседница пока ничего не написала. Напиши только то, что захотелось дописать следом. Начни сразу с добавления, пропусти повторную реакцию на её слова. Сохрани настроение момента. Вопрос и новая информация необязательны. Когда мысль закончена, можно просто начать другую, без пересказа и выдуманных происшествий.';
export const REQUEST='[NOCTURNE:FOLLOWUP] '+CONTEXT_RULE;
export const SWIPE_REQUEST='[NOCTURNE:RESWIPE] '+CONTEXT_RULE;

// Choose a conversational opening only for a verified long gap. Give a
// transition in the shared schedule one chance, without tracking her location.
function openingMode(ctx,job,now=Date.now()){
 const {workEnd}=scheduleState(ctx,new Date(now));
 const before=parseTimestamp(ctx.chat[job.index-1]?.send_date,ctx.timestampToMoment);
 const d=job.drafts;
 if(workEnd&&before&&before<workEnd&&workEnd<=now&&now-workEnd<=3*3600000&&
    job.mode==='normal')return 'afterWork';
 if(d.game)return 'ordinary';
 if(d.checkIn||d.echo||d.repeated)return 'open';
 // The thread module remains available for an occasional longer exchange.
 return Math.random()<1/3?'thread':'open';
}
function afterPause(job,timing){
 const d=job.drafts;
 let direction='Что тебе сейчас интересно про неё? Обычный вопрос, пара слов о себе или просто что-то личное могут быть всем сообщением. Выбери сам.';
 if(job.opening==='afterWork'){
  direction='За время паузы по её графику закончилась работа. Если уместно, поинтересуйся, как прошёл день, добралась ли она домой или чем занята сейчас. Выбери что-то одно, что тебе действительно любопытно. Учитывай её планы и то, что она уже рассказала.';
 }else if(job.opening==='ordinary'){
  direction='Просто напиши ей о том, что сейчас тебе интересно или чего хочется. Можно задать один обычный вопрос. Никаких заданий и условий.';
 }else if(job.plan){
  direction='Начни с первого хода, оставь место её ответу. Новости не обязательны.';
 }
 return [
  '[NOCTURNE:REOPEN] Ты сам пишешь первым. После твоей реплики прошло '+timing.elapsed,
  timing.sinceUser?'После её реплики прошло '+timing.sinceUser:'',
  'Нового сообщения от неё нет. Отпусти то, что уже завершилось. Если важное для тебя осталось открытым, учти, что теперь изменилось. Пауза ничего не говорит о её занятиях. Начни сразу с самой реплики.',
  direction,
  'Не выдумывай происшествие ради начала разговора. Старые события остаются в своём дне.',
  d.story?'Обойдись без историй о находках, подарках и чужих проделках.':'',
  d.echo?'Твоя реакция уже прозвучала. Смени предмет разговора, без оценки ваших отношений.':'',
  d.meta?'Само обращение уже показывает, что ты хочешь поговорить.':'',
  d.checkIn?'Выбери другую тему, оставь её дорогу и распорядок за кадром.':'',
  d.repeated?'Сверни привычный сюжет до короткого личного обращения.':'',
 ].filter(Boolean).join(' ');
}
function reactionRequest(job,timing){
 const {emoji,last,at}=job.feedback;
 const age=Date.now()-at;
 const late=timing?.reopen&&(!at||age<0||age>=REOPEN_MINUTES*60000);
 return [
  '[NOCTURNE:REACTION] Она уже ответила на '+(last?'твоё последнее сообщение':'одно из твоих предыдущих сообщений')+' реакцией '+emoji+'.',
  late?'С тех пор была пауза. Учти её отклик, когда пишешь снова.':'Теперь твой ход. Подхвати этот отклик в контексте ваших слов. Может хватить пары слов.',
  'Смысл эмодзи зависит от вашей игры. Не приписывай ей буквальные эмоции, намерения или согласие. Обойдись без пересказа, объяснения смайлика и напоминаний про ожидание.',
  job.mode==='normal'?'':'Попробуй другой ход в ответ на ту же реакцию.'
 ].filter(Boolean).join(' ');
}
function buildRequest(job,timing){
 if(job.feedback)return reactionRequest(job,timing);
 if(timing?.reopen)return afterPause(job,timing);
 const caution=timing?.staleUser?' С её последнего сообщения прошло '+timing.sinceUser+' Её занятие за это время могло измениться. Не исходи из того, что она всё ещё делает то же самое.':'';
 if(job.mode==='normal')return REQUEST+caution;
 const d=job.drafts;
 return [SWIPE_REQUEST+caution,
  d.openings.includes(opening(job.anchor))?'Предыдущая попытка дублировала начало. Оставь уже выраженную мысль за кадром.':'',
  d.question?'Попробуй обойтись без вопроса.':'',
  d.echo||d.repeated?'Отпусти повторяющуюся деталь. Можно сменить тему или просто окликнуть её.':'',
  d.story?'Обойдись без выдуманной новости.':''
 ].filter(Boolean).join(' ');
}
function textPart(message){
 const c=message?.content;
 return clean(Array.isArray(c)?c.map(p=>p?.text||'').join(' '):c);
}
function anchorStatus(messages,anchor){
 const last=messages.slice(0,-1).findLast(m=>m?.role==='assistant');
 if(!last)return 'роль assistant отсутствует';
 const text=textPart(last);
 if(!anchor||!text)return 'нет текста для сверки';
 return text===anchor||text.endsWith(' '+anchor)?'совпадает (assistant)':'текст не совпал (assistant)';
}
const idle='Продолжение ещё не проверялось в этом чате.';
const labels={normal:'Пустая отправка',swipe:'Свайп продолжения',regenerate:'Перегенерация продолжения'};
let job=null,diagnostic=idle;
function scope(ctx){
 return ctx.mainApi==='openai'&&suiteActive(ctx)?chatIdentity(ctx):null;
}
function lastMessage(history){return Array.isArray(history)?history.at(-1):null;}
export function continuationPrompt(history,type){
 const last=lastMessage(history);
 return (type??'normal')==='normal'&&isCharacter(last)?REQUEST:'';
}
export function clearContinuation(ctx,reason='reset'){
 if(reason==='reset')resetInitiatives();
 if(reason==='ended'){
  if(job?.verified&&job.plan&&sameScope(ctx)&&!delivered(ctx.chat,job.plan)){
   diagnostic='Ответ не удалось связать с замыслом. Дальше действует обычная переписка.';
  }
  if(job&&!job.ordinary&&!job.checked)diagnostic=labels[job.mode]+': сборка запроса завершилась без проверки параметров API.';
 }else if(reason==='stopped'){
  if(job)diagnostic=labels[job.mode]+': генерация остановлена.';
 }else diagnostic=idle;
 job=null;
 if(ctx.extensionPrompts){delete ctx.extensionPrompts[CONTINUATION_KEY];delete ctx.extensionPrompts[CONTINUATION_KEY+'_request'];}
}
function skip(message){
 job=null;diagnostic='Служебный ход не добавлен: '+message+'.';return false;
}
function isCharacter(m){return m?.is_user===false&&!m.is_system;}
export function beginContinuation(ctx,type,options={},dryRun=false,input=''){
 if(dryRun)return false;
 clearContinuation(ctx,'begin');
 const id=scope(ctx),mode=type??'normal';
 if(!id||!Array.isArray(ctx.chat))return skip('Nocturne выключен или нет личного чата Chat Completion');
 if(options?.automatic_trigger)return skip('автоматический запрос');
 const last=lastMessage(ctx.chat),previous=ctx.chat.at(-2);
 if(mode==='normal'){
  if(input.trim()!==''||!continuationPrompt(ctx.chat,mode)){
   // Normal sends begin before Tavern adds the user message to the chat.
   const parent=last?.is_user?previous:last;
   if(!hasInitiative(parent))return skip('обычный ответ');
   job={id,revision:scopeRevision(),mode,ordinary:true,parent,drafts:{count:0}};
   diagnostic='Обычный ответ после инициативы.';
   return false;
  }
 }else if(mode==='swipe'||mode==='regenerate'){
  if(!isCharacter(last)||!previous||previous.is_system||typeof previous.is_user!=='boolean')return skip('замена обычного ответа');
  if(previous.is_user){
   // Snapshot before ST removes a regeneration target. This is never a virtual user turn.
   job={id,revision:scopeRevision(),mode,length:ctx.chat.length-(mode==='regenerate'?1:0),
    tail:mode==='regenerate'?previous:last,prior:mode==='swipe'?previous:null,
    ordinary:true,drafts:draftProfile(last,ctx.chat.slice(-10,-1))};
   diagnostic='Другой вариант ответа на сообщение.';
   return false;
  }
 }else return skip('другой режим генерации');
 // GENERATION_STARTED sees the target. Before interception ST removes it from
 // live chat for regenerate, but only from coreChat for swipe.
 const deleted=mode==='regenerate';
 job={
  id,revision:scopeRevision(),mode,length:ctx.chat.length-(deleted?1:0),
  tail:deleted?previous:last,prior:mode==='swipe'?previous:null,
  drafts:mode==='normal'?{count:0}:draftProfile(last,ctx.chat.slice(-4,-1)),
  armed:false,applied:false,checked:false,request:'',
 };
 diagnostic=labels[mode]+': ожидаю сборку запроса.';
 return true;
}
function sameScope(ctx){return job&&scope(ctx)===job.id&&scopeRevision()===job.revision;}
function same(ctx){
 return sameScope(ctx)&&Array.isArray(ctx.chat)&&ctx.chat.length===job.length&&
  lastMessage(ctx.chat)===job.tail&&(!job.prior||ctx.chat.at(-2)===job.prior);
}
export function applyContinuation(ctx,type,coreChat,timing=null,allowInitiative=true){
 if(!job)return false;
 const coreLast=lastMessage(coreChat);
 if(job.parent){
  if(!sameScope(ctx)||ctx.chat.at(-2)!==job.parent||!ctx.chat.at(-1)?.is_user)return skip('изменился чат или ответ');
  job.length=ctx.chat.length;job.tail=ctx.chat.at(-1);job.prior=job.parent;
 }
 const validTail=job.ordinary?coreLast?.is_user===true&&!coreLast.is_system:isCharacter(coreLast);
 if(!same(ctx)||(type??'normal')!==job.mode||!validTail){
  return skip('изменился чат или режим генерации');
 }
 const expectedIndex=ctx.chat.filter(m=>!m.is_system).length-1-(job.mode==='swipe'?1:0);
 if(Number.isInteger(coreLast.index)&&coreLast.index!==expectedIndex){
  return skip('не совпала последняя реплика контекста');
 }
 job.index=ctx.chat.length-(job.mode==='swipe'?1:0);
 if(job.ordinary){
  job.armed=true;
  job.canResume=allowInitiative&&clean(coreLast.mes)===clean(ctx.chat[job.index-1]?.mes);
  return false;
 }
 job.feedback=feedback(ctx,job.index);
 job.timing=timing;job.allowMood=allowInitiative;
 job.reopen=!job.feedback&&allowInitiative&&timing?.reopen?timing:null;
 job.anchor=clean(coreLast.mes);
 job.request=buildRequest(job,timing);
 job.pause=job.feedback?' Ответ на реакцию '+job.feedback.emoji+'.':timing?(timing.reopen?' После паузы · ':' Вдогонку · ')+timing.elapsed:'';
 if(!job.reopen)job.drafts={count:job.drafts.count};
 job.armed=true;return true;
}
export function finalizeContinuation(ctx,data,dryRun=false){
 if(dryRun||!job||job.applied)return false;
 if(!same(ctx))return skip('изменился чат или контекст');
 if(!job.armed||!Array.isArray(data?.prompt))return skip('нет подготовленного контекста Chat Completion');
 if(job.ordinary){
  const plan=job.canResume&&resumeInitiative(data,ctx.chat,job.index,job.id,job.drafts);
  if(plan){
   job.plan=plan;job.applied=true;
   diagnostic='Свой замысел · ответ '+plan.step+' из 2.';
   return false;
  }
  const applied=attachCue(data,job.drafts);
  diagnostic=job.parent?'Обычный ответ · без привязки к замыслу.':applied?'Обычный ответ · учтены варианты без передачи их текста.':'Обычный ответ · нет блока Evening 2.';
  job=null;
  return false;
 }
 const carry=job.allowMood&&!job.feedback&&dialogueHead(data.prompt)&&
  moodFollowup(ctx,job.index,job.mode,job.timing);
 if(carry){
  job.request=carry;
  job.pause+=' · Текущий разговор';
 }else if(job.reopen){
  job.opening=openingMode(ctx,job);
  if(job.opening==='thread')job.plan=startInitiative(data,ctx.chat,job.index,job.id);
  job.pause+=job.plan?' · Свой замысел':job.opening==='afterWork'?' · После работы':' · Свободное начало';
  job.request=afterPause(job,job.reopen);
 }
 job.drafts={count:job.drafts.count};
 data.prompt=[...data.prompt,{role:'user',content:job.request}];
 job.applied=true;
 diagnostic=labels[job.mode]+': служебный ход добавлен в конец запроса.'+job.pause;
 return true;
}
export function verifyContinuation(ctx,data){
 if(!job?.applied||job.checked)return false;
 if(!sameScope(ctx))return skip('изменился чат или контекст');
 const messages=data?.messages;
 if(job.ordinary){
  job.checked=true;
  job.verified=Array.isArray(messages)&&messages.some(m=>m.role==='system'&&textPart(m).includes(job.plan.motive));
  if(!job.verified)diagnostic='Замысел в клиентском запросе не подтверждён.';
  return false;
 }
 const verified=Array.isArray(messages)&&messages.at(-1)?.role==='user'&&textPart(messages.at(-1))===job.request;
 job.checked=true;
 job.verified=verified&&!!job.plan&&messages.some(m=>m.role==='system'&&textPart(m).includes(job.plan.motive));
 if(job.plan&&!job.verified)job.pause=job.pause.replace(' · Свой замысел',' · Замысел не подтверждён');
 diagnostic=labels[job.mode]+(verified?': подтверждён служебный ход в клиентском запросе. Проанализировано черновиков: '+job.drafts.count+'. Предыдущая реплика: '+anchorStatus(messages,job.anchor)+'.'+job.pause:': итоговый пользовательский ход не подтверждён в клиентском запросе.');
 return verified;
}
export function followupDiagnostic(){return diagnostic;}
