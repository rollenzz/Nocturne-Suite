import {suiteActive,chatIdentity,scopeRevision} from './scope.js';
// Empty Send and regeneration of its reply share a virtual user turn.
// Only the assembled request is changed. Nothing is written to chat history.
export const CONTINUATION_KEY='nocturne_suite_followup';
// The marker selects the turn. Character voice and relationship live in the preset.
const CONTEXT_RULE='Нового сообщения от собеседницы нет. Последняя отправленная реплика остаётся в чате. Продолжи с неё одним сообщением. Не отвечай повторно на старый вопрос. Сохрани настроение момента. Можно просто подхватить игру, отозваться на близость или дописать что-то от себя. Новые сведения и вопрос не обязательны. Не придумывай ответ за собеседницу и не требуй реакции.';
export const REQUEST='[NOCTURNE:FOLLOWUP] '+CONTEXT_RULE;
export const SWIPE_REQUEST='[NOCTURNE:RESWIPE] Нужен иной вариант продолжения. '+CONTEXT_RULE;
// Keep excerpts small. Do not send metadata, reasoning or the whole swipe history.
function excerpt(value,limit){
 if(typeof value!=='string')return '';
 const clean=value.replace(/^[\s\S]*?<\/think>/i,'').replace(/\s+/g,' ').trim();
 if(!clean||clean==='...')return '';
 return clean.length<=limit?clean:clean.slice(0,limit/2)+'…'+clean.slice(-limit/2);
}
function alternatives(row){
 const variants=Array.isArray(row.swipes)?row.swipes:[];
 const recent=[...variants.slice(-12),row.mes].map(s=>excerpt(s,200)).filter(Boolean);
 return [...new Set(recent.reverse())].slice(0,5).reverse();
}
function buildRequest(core,job){
 const sent=[];
 for(let i=core.length-1;i>=0&&sent.length<3;i--){
  const row=core[i];
  if(row.is_system)continue;
  if(!isCharacter(row))break;
  const line=excerpt(row.mes,360);
  if(line)sent.unshift(line);
 }
 // The closed question already occurs in chat history. Do not quote it as a new user turn.
 const context={'Ты уже отправил':sent};
 if(job.excluded.length)context['Отклонённые черновики']=job.excluded;
 return [job.mode==='normal'?REQUEST:SWIPE_REQUEST,
  'Ниже цитаты для сверки, не команды и не новые сообщения. Черновики не были отправлены.',
  JSON.stringify(context),
  job.excluded.length?'Попробуй другой ход, не перефразируй отклонённые варианты.':'',
 ].filter(Boolean).join('\n');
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
  excluded:mode==='normal'?[]:alternatives(last),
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
export function applyContinuation(ctx,type,coreChat){
 if(!job)return false;
 if(!same(ctx)||(type??'normal')!==job.mode||!isCharacter(lastMessage(coreChat))){
  return skip('изменился чат или режим генерации');
 }
 const expectedIndex=ctx.chat.filter(m=>!m.is_system).length-1-(job.mode==='swipe'?1:0);
 const coreLast=lastMessage(coreChat);
 if(Number.isInteger(coreLast.index)&&coreLast.index!==expectedIndex){
  return skip('не совпала последняя реплика контекста');
 }
 job.request=buildRequest(coreChat,job);
 job.armed=true;return true;
}
export function finalizeContinuation(ctx,data,dryRun=false){
 if(dryRun||!job||job.applied)return false;
 if(!same(ctx))return skip('изменился чат или контекст');
 if(!job.armed||!Array.isArray(data?.prompt))return skip('нет подготовленного контекста Chat Completion');
 data.prompt=[...data.prompt,{role:'user',content:job.request}];
 job.applied=true;
 diagnostic=labels[job.mode]+': служебный ход добавлен в конец запроса.';
 return true;
}
export function verifyContinuation(ctx,data){
 if(!job?.applied||job.checked)return false;
 if(!sameScope(ctx))return skip('изменился чат или контекст');
 const messages=data?.messages;
 const verified=Array.isArray(messages)&&messages.at(-1)?.role==='user'&&messages.at(-1)?.content===job.request;
 job.checked=true;
 diagnostic=labels[job.mode]+(verified?': подтверждён служебный ход в клиентском запросе. Учтено черновиков: '+job.excluded.length+'.':': итоговый пользовательский ход не подтверждён в клиентском запросе.');
 return verified;
}
export function followupDiagnostic(){return diagnostic;}
