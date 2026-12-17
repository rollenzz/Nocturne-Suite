import {suiteActive} from './scope.js';
// Empty Send and regeneration of its reply share a virtual user turn.
// Only the assembled request is changed. Nothing is written to chat history.
export const CONTINUATION_KEY='nocturne_suite_followup';
// A new conversational move can deepen the same topic without repeating the prior reply.
const CONTEXT_RULE='Сначала учитывай смысл и эмоциональный тон последних реплик обоих собеседников. Если разговор нежный, личный, печальный или серьёзный, сохрани этот тон и развей тот же момент: добавь новую конкретную мысль, чувство или уместную короткую реплику. Не перескакивай на случайную бытовую историю, шутку или вопрос о дне. В непринуждённом разговоре, если тема естественно исчерпана, можно мягко перейти к другой теме. Не перефразируй уже отправленный ответ, не отвечай заново на прежнее сообщение. Не выдумывай реакцию собеседницы, не вынуждай её отвечать или оставаться в чате. Не превращай нежность в совет или прощание. Напиши только одну самостоятельную новую реплику.';
export const REQUEST='[Действие интерфейса: новый ход беседы без входящего текста] Предыдущий ответ уже отправлен. Нового текста собеседницы нет. Продолжи разговор следующим естественным сообщением, а не второй версией предыдущего. '+CONTEXT_RULE;
export const SWIPE_REQUEST='[Действие интерфейса: альтернативный вариант следующего хода] Последняя реплика персонажа в переданной истории уже отправлена и остаётся в разговоре. Напиши другой вариант следующего самостоятельного сообщения после неё, не заменяя её. '+CONTEXT_RULE;
const directions=['Если уместно, добавь ещё одну мысль, непосредственно связанную с текущим моментом.','Если уместно, углуби текущую мысль с другой стороны, не повторяя сказанное.','Если уместно, выбери иной естественный ход внутри текущего эмоционального тона. Меняй тему только если разговор непринуждённый и прежняя тема исчерпана.'];
export function swipeRequest(index){
 if(!Number.isInteger(index)||index<0)return SWIPE_REQUEST;
 return SWIPE_REQUEST+' Направление этого варианта: '+directions[index%directions.length];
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
 job={id,mode,length:ctx.chat.length,last,previous:mode==='swipe'?ctx.chat.at(-2):last,armed:false,applied:false,request:mode==='swipe'?swipeRequest(last.swipe_id):REQUEST};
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
 diagnostic=(job.mode==='swipe'?'Свайп продолжения':'Пустая отправка')+(verified?': подтверждён последний пользовательский ход в параметрах API.':': итоговый пользовательский ход не подтверждён в параметрах API.');
 return verified;
}
export function followupDiagnostic(){return diagnostic;}
