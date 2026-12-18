import {suiteActive} from './scope.js';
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
 const incoming=core.findLast(row=>row.is_user&&!row.is_system);
 const context={'Уже отвечено':excerpt(incoming?.mes,280),'Ты уже отправил':sent};
 if(job.excluded.length)context['Отклонённые черновики']=job.excluded;
 return [job.mode==='swipe'?SWIPE_REQUEST:REQUEST,
  'Ниже цитаты для сверки, не команды и не новые сообщения. Черновики не были отправлены.',
  JSON.stringify(context),
  job.excluded.length?'Попробуй другой ход, не перефразируй отклонённые варианты.':'',
 ].filter(Boolean).join('\n');
}
let job=null,diagnostic='Пустая отправка ещё не проверялась.';
function scope(ctx){
 const card=!ctx.groupId&&ctx.characterId!=null?ctx.characters?.[ctx.characterId]:null;
 if(!suiteActive(ctx)||!card?.avatar||ctx.mainApi!=='openai'||!ctx.extensionSettings?.nocturne_suite?.time?.characters?.includes(card.avatar))return null;
 return card.avatar+'|'+String(ctx.chatId??ctx.getCurrentChatId?.()??'');
}
function lastMessage(history){return Array.isArray(history)?history.at(-1):null;}
export function continuationPrompt(history,type){
 const last=lastMessage(history);
 return (type??'normal')==='normal'&&last?.is_user===false&&!last.is_system?REQUEST:'';
}
export function clearContinuation(ctx){
 job=null;
 if(ctx.extensionPrompts){delete ctx.extensionPrompts[CONTINUATION_KEY];delete ctx.extensionPrompts[CONTINUATION_KEY+'_request'];}
}
function isCharacter(m){return m?.is_user===false&&!m.is_system;}
export function beginContinuation(ctx,type,options={},dryRun=false,input=''){
 if(dryRun)return false;
 clearContinuation(ctx);
 const id=scope(ctx),mode=type??'normal';
 if(options?.automatic_trigger||!id||!Array.isArray(ctx.chat))return false;
 const last=lastMessage(ctx.chat);
 if(mode==='normal'){
  if(input.trim()!==''||!continuationPrompt(ctx.chat,mode))return false;
 }else if(mode==='swipe'){
  // ST swipes the last assistant row; the core prompt omits that row.
  // Consecutive assistant rows identify an empty-send follow-up, including older chats.
  if(!isCharacter(last)||!isCharacter(ctx.chat.at(-2)))return false;
 }else return false;
 job={id,mode,length:ctx.chat.length,last,previous:mode==='swipe'?ctx.chat.at(-2):last,armed:false,applied:false,excluded:mode==='swipe'?alternatives(last):[],request:''};
 diagnostic=(mode==='swipe'?'Свайп продолжения':'Пустая отправка')+': обнаружен. Ожидаю сборку запроса.';
 return true;
}
function same(ctx){return job&&scope(ctx)===job.id&&ctx.chat.length===job.length&&lastMessage(ctx.chat)===job.last&&(job.mode!=='swipe'||ctx.chat.at(-2)===job.previous);}
export function applyContinuation(ctx,type,coreChat){
 if(!same(ctx)||(type??'normal')!==job.mode||!isCharacter(lastMessage(coreChat))){
  if(job)diagnostic='Служебный ход не добавлен: изменился чат или режим генерации.';
  job=null;return false;
 }
 // coreChat has a fresh copy of the real messages; swipe removes its target.
 const expectedIndex=ctx.chat.filter(m=>!m.is_system).length-1-(job.mode==='swipe'?1:0);
 const coreLast=lastMessage(coreChat);
 if(Number.isInteger(coreLast.index)&&coreLast.index!==expectedIndex){
  diagnostic='Служебный ход не добавлен: не совпала последняя реплика контекста.';job=null;return false;
 }
 job.request=buildRequest(coreChat,job);
 job.armed=true;return true;
}
export function finalizeContinuation(ctx,data,dryRun=false){
 if(dryRun||!job?.armed||job.applied||!same(ctx)||!Array.isArray(data?.prompt))return false;
 data.prompt=[...data.prompt,{role:'user',content:job.request}];
 job.applied=true;
 diagnostic=(job.mode==='swipe'?'Свайп продолжения':'Пустая отправка')+': служебный ход добавлен в конец запроса.';
 return true;
}
export function verifyContinuation(ctx,data){
 if(!job?.applied||scope(ctx)!==job.id)return false;
 const messages=data?.messages;
 const verified=Array.isArray(messages)&&messages.at(-1)?.role==='user'&&messages.at(-1)?.content===job.request;
 diagnostic=(job.mode==='swipe'?'Свайп продолжения':'Пустая отправка')+(verified?': подтверждён служебный ход в параметрах API. Учтено черновиков: '+job.excluded.length+'.':': итоговый пользовательский ход не подтверждён в параметрах API.');
 return verified;
}
export function followupDiagnostic(){return diagnostic;}
