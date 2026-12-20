import {suiteActive,chatIdentity,scopeRevision} from './scope.js';
// Empty Send and regeneration of its reply share a virtual user turn.
// Only the assembled request is changed. Nothing is written to chat history.
export const CONTINUATION_KEY='nocturne_suite_followup';
// The marker selects the turn. Character voice and relationship live in the preset.
const CONTEXT_RULE='Твоё последнее сообщение уже доставлено. Собеседница пока ничего не написала. Напиши только то, что захотелось дописать следом. Начни сразу с добавления, пропусти повторную реакцию на её слова. Сохрани настроение момента. Вопрос и новая информация необязательны.';
export const REQUEST='[NOCTURNE:FOLLOWUP] '+CONTEXT_RULE;
export const SWIPE_REQUEST='[NOCTURNE:RESWIPE] '+CONTEXT_RULE;

// Keep discarded text out of the virtual user turn. Only local features survive.
function clean(value){
 return typeof value==='string'?value.replace(/^[\s\S]*?<\/think>/i,'').replace(/\s+/g,' ').trim():'';
}
function draftProfile(row){
 const variants=Array.isArray(row.swipes)?row.swipes.slice(-12):[];
 const drafts=[...new Set([...variants,row.mes].map(clean).filter(x=>x&&x!=='...').reverse())].slice(0,5);
 return {count:drafts.length,question:drafts.some(x=>x.includes('?')),
  openings:drafts.map(opening).filter(Boolean),number:Number.isSafeInteger(row.swipe_id)?Math.max(0,row.swipe_id):drafts.length};
}
function opening(value){
 const words=clean(value).toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
 return words.length>=3?words.slice(0,3).join(' '):'';
}
// Deliberately separate from FOLLOWUP/RESWIPE: those markers tell older
// presets to append an immediate afterthought, even on a long pause.
function afterPause(job,timing){
 const choices=[
  'Можешь коротко окликнуть её, если хочется её внимания.',
  'Можешь написать, что тебе самому сейчас пришло в голову.',
  'Если это всё ещё интересно, можешь вернуться к вашей общей шутке.',
 ];
 const d=job.drafts;
 const alternative=job.mode==='normal'?'':choices[(d.number+d.count)%choices.length];
 return [
  '[NOCTURNE:REOPEN] Служебная отметка паузы. С твоего последнего сообщения прошло '+timing.elapsed,
  timing.sinceUser?'С её последнего сообщения прошло '+timing.sinceUser:'',
  'Она ничего нового не присылала. Предыдущий обмен завершён. Ты сам решил написать ей сейчас.',
  'Её прежние планы могли уже измениться или исполниться. Ты не знаешь, чем она сейчас занята, вернулась ли и в сети ли она. Оставь советы вдогонку и повтор прежнего ответа за кадром.',
  'Напиши одну реплику, уместную и если она ещё занята, и если уже освободилась. Иногда хватит одного слова.',
  alternative || 'Можно просто соскучиться, поделиться чем-то своим или вернуться к вашей шутке.',
  'Без отчёта о паузе, претензий за молчание и служебных пометок.',
 ].filter(Boolean).join(' ');
}
function buildRequest(job,timing){
 if(timing?.reopen)return afterPause(job,timing);
 const caution=timing?.staleUser?' С её последнего сообщения прошло '+timing.sinceUser+' Её занятие за это время могло измениться. Не исходи из того, что она всё ещё делает то же самое.':'';
 if(job.mode==='normal')return REQUEST+caution;
 const d=job.drafts;
 const hints=[
  'Если подходит, подхвати незамеченную деталь разговора.',
  'Если подходит, добавь собственную реакцию от первого лица.',
  'Если подходит, продолжи недосказанную мысль короткой репликой.',
  'Если подходит, вернись к тому, что тебя самого заинтересовало чуть раньше.'
 ];
 return [SWIPE_REQUEST+caution,
  d.openings.includes(opening(job.anchor))?'Предыдущая попытка дублировала начало. Оставь уже выраженную мысль за кадром.':'',
  hints[(d.number+d.count*2)%hints.length],
  d.question?'Попробуй обойтись без вопроса.':''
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
 if(reason==='ended'){
  if(job&&!job.checked)diagnostic=labels[job.mode]+': сборка запроса завершилась без проверки параметров API.';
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
 clearContinuation(ctx);
 const id=scope(ctx),mode=type??'normal';
 if(!id||!Array.isArray(ctx.chat))return skip('Nocturne выключен или нет личного чата Chat Completion');
 if(options?.automatic_trigger)return skip('автоматический запрос');
 const last=lastMessage(ctx.chat),previous=ctx.chat.at(-2);
 if(mode==='normal'){
  if(input.trim()!==''||!continuationPrompt(ctx.chat,mode))return skip('обычный ответ');
 }else if(mode==='swipe'||mode==='regenerate'){
  if(!isCharacter(last)||!isCharacter(previous))return skip('замена обычного ответа');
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
 if(!same(ctx)||(type??'normal')!==job.mode||!isCharacter(lastMessage(coreChat))){
  return skip('изменился чат или режим генерации');
 }
 const expectedIndex=ctx.chat.filter(m=>!m.is_system).length-1-(job.mode==='swipe'?1:0);
 const coreLast=lastMessage(coreChat);
 if(Number.isInteger(coreLast.index)&&coreLast.index!==expectedIndex){
  return skip('не совпала последняя реплика контекста');
 }
 job.anchor=clean(coreLast.mes);
 job.request=buildRequest(job,timing);
 job.pause=timing?(timing.reopen?' После паузы · ':' Вдогонку · ')+timing.elapsed:'';
 job.drafts={count:job.drafts.count};
 job.armed=true;return true;
}
export function finalizeContinuation(ctx,data,dryRun=false){
 if(dryRun||!job||job.applied)return false;
 if(!same(ctx))return skip('изменился чат или контекст');
 if(!job.armed||!Array.isArray(data?.prompt))return skip('нет подготовленного контекста Chat Completion');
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
 job.checked=true;
 diagnostic=labels[job.mode]+(verified?': подтверждён служебный ход в клиентском запросе. Проанализировано черновиков: '+job.drafts.count+'. Предыдущая реплика: '+anchorStatus(messages,job.anchor)+'.'+job.pause:': итоговый пользовательский ход не подтверждён в клиентском запросе.');
 return verified;
}
export function followupDiagnostic(){return diagnostic;}
