import {episode} from './presence.js';
import {feedback} from './messenger-core.js';
import {parseTimestamp} from './time.js';
import {scheduleState} from './calendar.js';
import {clean,draftProfile,retryCue,attachCue} from './variation.js';
import {suiteActive,chatIdentity,scopeRevision} from './scope.js';
// Empty Send and regeneration of its reply share a virtual user turn.
// Only the assembled request is changed. Nothing is written to chat history.
export const CONTINUATION_KEY='nocturne_suite_followup';
// Служебный ход сообщает факты и передаёт ему очередь. Что и каким тоном писать, решает персонаж.
export const REQUEST='[NOCTURNE:FOLLOWUP] Она тебе пока ничего не написала. Напиши то, что сам сейчас захотел бы добавить к вашему разговору: по-прежнему о нём и о вас. Это мессенджер, хватает пары слов. Уже сыгранную шутку оставь в прошлом. Только само сообщение.';
// REOPEN — любой перерыв в разговоре. Беспокойство уместно только когда от неё давно нет вестей (AWAY).
export const REOPEN_REQUEST='[NOCTURNE:REOPEN] Она тебе пока ничего не написала. Был перерыв, и ты пишешь первым, потому что она тебе не безразлична. Что было у неё на душе, когда вы расстались, ты помнишь. Это мессенджер, хватает пары живых фраз. Только само сообщение.';
export const AWAY='От неё давно нет вестей. Близкому человеку естественно это заметить и спросить, всё ли в порядке, смотря по тому, как вы расстались и который сейчас час. Если уже спрашивал, не повторяйся.';
export const SWIPE_REQUEST=REQUEST.replace('FOLLOWUP','RESWIPE');

function silenceFacts(ctx,job){
 const e=episode(ctx,job.index,Date.now()),t=job.timing;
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
  ', текста не писала. Смысл эмодзи зависит от вашего разговора. Ответь так, как тебе сейчас хочется. Только само сообщение.'+
  (job.timing?.reopen?' С твоего последнего сообщения прошло '+job.timing.elapsed.replace(/\.$/,'')+'.':'');
}
function buildRequest(ctx,job){
 if(job.feedback)return reactionRequest(job);
 const base=job.timing?.reopen?REOPEN_REQUEST:job.mode==='normal'?REQUEST:SWIPE_REQUEST;
 return [base,job.timing?.away?AWAY:'',silenceFacts(ctx,job),retryCue(job.drafts)].filter(Boolean).join(' ');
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
    ordinary:true,drafts:draftProfile(last)};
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
 job.request=buildRequest(ctx,job);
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
 data.prompt=[...data.prompt,{role:'user',content:job.request}];
 job.applied=true;
 diagnostic=labels[job.mode]+': служебный ход добавлен в конец запроса.'+job.pause;
 return true;
}
export function verifyContinuation(ctx,data){
 if(!job?.applied||job.checked)return false;
 if(!sameScope(ctx))return skip('изменился чат или контекст');
 const messages=data?.messages;
 const verified=Array.isArray(messages)&&messages.at(-1)?.role==='user'&&textPart(messages.at(-1))===job.request;
 job.checked=true;job.verified=verified;
 diagnostic=labels[job.mode]+(verified?': подтверждён служебный ход в клиентском запросе. Проанализировано черновиков: '+job.drafts.count+'. Предыдущая реплика: '+anchorStatus(messages,job.anchor)+'.'+job.pause:': итоговый пользовательский ход не подтверждён в клиентском запросе.');
 return verified;
}
export function followupDiagnostic(){return diagnostic;}
