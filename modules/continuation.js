import {openingMode} from './agency.js';
import {opener} from './rhythm.js';
import {episode,dialogueHead} from './presence.js';
import {feedback} from './messenger-core.js';
import {parseTimestamp} from './time.js';
import {scheduleState} from './calendar.js';
import {clean,draftProfile,echoesSent,sameBody,attachCue} from './variation.js';
import {suiteActive,chatIdentity,scopeRevision} from './scope.js';
// Empty Send and regeneration of its reply share a virtual user turn.
// Only the assembled request is changed. Nothing is written to chat history.
export const CONTINUATION_KEY='nocturne_suite_followup';
// Общий формат. При сборке Evening после паузы получает отдельный ход для инициативы.
export const REQUEST='[NOCTURNE:FOLLOWUP] После твоей отправки она пока ничего не написала. Твой ответ уже доставлен целиком. Напиши вдогонку только то, чего ещё не сказал. Одной короткой мысли достаточно. Повторный ответ на её слова, даже в другой формулировке, не нужен.';
export const REOPEN_REQUEST='[NOCTURNE:REOPEN] Она тебе пока ничего не написала. Был перерыв, пишешь первым ты. Выведи только текст для неё.';
export const AWAY='От неё давно нет вестей.';
export const SWIPE_REQUEST=REQUEST.replace('FOLLOWUP','RESWIPE');

function silenceFacts(ctx,job,e=episode(ctx,job.index,Date.now())){
 const t=job.timing;
 const {workEnd}=scheduleState(ctx,new Date());
 const before=parseTimestamp(ctx.chat[job.index-1]?.send_date,ctx.timestampToMoment);
 return [
  t?'После твоего последнего сообщения прошло '+t.elapsed.replace(/\.$/,'')+'.':'',
  t?.sinceUser?'После её последнего сообщения прошло '+t.sinceUser.replace(/\.$/,'')+'.':'',
  e.count>1?'Твоих сообщений подряд без её ответа: '+e.count+'.':'',
  t?.reopen&&workEnd&&before&&before<workEnd&&Date.now()-workEnd<=3*3600000?'За это время по её графику закончилась работа.':''
 ].filter(Boolean).join(' ');
}
function reactionRequest(job){
 const {emoji,last}=job.feedback;
 return '[NOCTURNE:REACTION] Она поставила реакцию '+emoji+' на '+(last?'твоё последнее сообщение':'одно из твоих предыдущих сообщений')+
  ', текста не писала. Выведи только текст для неё.'+
  (job.timing?.reopen?' С твоего последнего сообщения прошло '+job.timing.elapsed.replace(/\.$/,'')+'.':'');
}
// A new draft can replace only the follow-up. A direct-reply retry cue
// could ask the model to change a conclusion already sent to the user.
function nextCue(job){
 if(job.echo)return 'Сразу к следующей мысли, без ещё одного вступления или обоснования.';
 if(job.drafts.repeated||job.drafts.overlap||job.drafts.extended)return 'Выбери одну новую деталь и оставь ей ход.';
 return '';
}
function buildRequest(ctx,job,evening=false){
 if(job.feedback)return reactionRequest(job);
 const base=job.timing?.reopen?REOPEN_REQUEST:(evening||job.mode==='normal')?REQUEST:SWIPE_REQUEST;
 return [base,job.timing?.away?AWAY:'',silenceFacts(ctx,job),nextCue(job)].filter(Boolean).join(' ');
}
function textPart(message){
 const c=message?.content;
 return clean(Array.isArray(c)?c.map(p=>p?.text||'').join(' '):c);
}
const matched='совпадает (assistant)';
function anchorStatus(messages,anchor){
 const last=messages.slice(0,-1).findLast(m=>m?.role==='assistant'&&!m.name?.startsWith('example_')&&!m.tool_calls&&!m.function_call);
 if(!last)return 'роль assistant отсутствует';
 const text=textPart(last);
 if(!anchor||!text)return 'нет текста для сверки';
 return sameBody(text,anchor)?matched:'текст не совпал (assistant)';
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
 if(reason==='ended'){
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
   return skip('обычный ответ');
  }
 }else if(mode==='swipe'||mode==='regenerate'){
  if(!isCharacter(last)||!previous||previous.is_system||typeof previous.is_user!=='boolean')return skip('замена обычного ответа');
  if(previous.is_user){
   // Snapshot before ST removes a regeneration target. This is never a virtual user turn.
   job={id,revision:scopeRevision(),mode,length:ctx.chat.length-(mode==='regenerate'?1:0),
    tail:mode==='regenerate'?previous:last,prior:mode==='swipe'?previous:null,
    ordinary:true,drafts:draftProfile(last,ctx.chat.slice(-162,-2))};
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
  drafts:mode==='normal'?{count:0}:draftProfile(last),
  echo:mode!=='normal'&&echoesSent(last,previous.mes),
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
export function applyContinuation(ctx,type,coreChat,timing=null){
 if(!job)return false;
 const coreLast=lastMessage(coreChat);
 const validTail=job.ordinary?coreLast?.is_user===true&&!coreLast.is_system:isCharacter(coreLast);
 if(!same(ctx)||(type??'normal')!==job.mode||!validTail){
  return skip('изменился чат или режим генерации');
 }
 const expectedIndex=ctx.chat.filter(m=>!m.is_system).length-1-(job.mode==='swipe'?1:0);
 if(Number.isInteger(coreLast.index)&&coreLast.index!==expectedIndex){
  return skip('не совпала последняя реплика контекста');
 }
 job.index=ctx.chat.length-(job.mode==='swipe'?1:0);
 if(job.ordinary){job.armed=true;return false;}
 job.feedback=feedback(ctx,job.index);
 job.timing=timing;
 job.anchor=clean(coreLast.mes);
 job.pause=job.feedback?' Ответ на реакцию '+job.feedback.emoji+'.':timing?(timing.reopen?' После паузы · ':' Вдогонку · ')+timing.elapsed:'';
 job.armed=true;return true;
}
export function finalizeContinuation(ctx,data,dryRun=false){
 if(dryRun||!job||job.applied)return false;
 if(!same(ctx))return skip('изменился чат или контекст');
 if(!job.armed||!Array.isArray(data?.prompt))return skip('нет подготовленного контекста Chat Completion');
 if(job.ordinary){
  attachCue(data,job.drafts);
  job=null;diagnostic='Другой вариант обычного ответа.';
  return false;
 }
 const evening=dialogueHead(data.prompt);
 if(job.timing?.reopen&&!job.feedback&&evening){
  const frame=episode(ctx,job.index,Date.now());
  job.opener=openingMode(job.timing,frame.count,job.drafts.developedDraft);
  job.request=opener(silenceFacts(ctx,job,frame),nextCue(job),job.opener);
 }else job.request=buildRequest(ctx,job,evening);
 data.prompt=[...data.prompt,{role:'user',content:job.request}];
 job.applied=true;
 diagnostic=labels[job.mode]+': служебный ход добавлен в конец запроса.'+job.pause;
 return true;
}
export function verifyContinuation(ctx,data,report={}){
 if(!job?.armed||job.ordinary||job.checked)return false;
 // Some clients rebuild the prompt between events. Recover only an armed
 // empty turn whose last real row is still the exact delivered answer.
 if(!sameScope(ctx))return skip('изменился чат или контекст');
 const rows=data?.messages,tail=rows?.at?.(-1);
 if(!data?.json_schema&&data?.type===job.mode&&same(ctx)&&dialogueHead(rows)&&
    tail?.role==='assistant'&&!tail.name?.startsWith('example_')&&!tail.tool_calls&&!tail.function_call&&
    sameBody(textPart(tail),job.anchor)&&!rows.some(r=>r.role==='user'&&/^\[NOCTURNE:/.test(textPart(r)))){
  if(!job.applied){
   const draft={prompt:rows};
   if(!finalizeContinuation(ctx,draft))return false;
   data.messages=draft.prompt;
  }else data.messages=[...rows,{role:'user',content:job.request}];
 }
 if(!job.applied)return false;
 const messages=data?.messages;
 const verified=Array.isArray(messages)&&messages.at(-1)?.role==='user'&&textPart(messages.at(-1))===job.request;
 const anchor=verified&&anchorStatus(messages,job.anchor);
 job.checked=true;job.verified=verified;
 if(!job.feedback&&!job.timing?.reopen){
  report.state=verified?'followup':'unverified';
  if(verified)report.anchor=anchor===matched?'matched':'unknown';
 }
 diagnostic=labels[job.mode]+(verified?': подтверждён служебный ход в клиентском запросе. Проанализировано черновиков: '+job.drafts.count+'. Предыдущая реплика: '+anchor+'.'+job.pause:': итоговый пользовательский ход не подтверждён в клиентском запросе.');
 return verified;
}
export function verifiedOpener(){return job?.verified ? job.opener || false : false;}
export function followupDiagnostic(){return diagnostic;}
