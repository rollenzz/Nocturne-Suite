// Empty Send is an explicit new turn, not native Continue or Swipe.
// Only the assembled request is changed. Nothing is written to chat history.
export const CONTINUATION_KEY='nocturne_suite_followup';
export const REQUEST='[Действие интерфейса: ещё одно сообщение] Нового текста от собеседницы нет. Твоя предыдущая реплика уже отправлена. Напиши следующую самостоятельную реплику, продолжая беседу. Не повторяй предыдущий ответ или приветствие. Не выдумывай её реакцию. Выведи только новое сообщение.';
let job=null,diagnostic='Пустая отправка ещё не проверялась.';
function scope(ctx){
 const card=!ctx.groupId&&ctx.characterId!=null?ctx.characters?.[ctx.characterId]:null;
 if(!card?.avatar||ctx.mainApi!=='openai'||!ctx.extensionSettings?.nocturne_suite?.time?.characters?.includes(card.avatar))return null;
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
export function beginContinuation(ctx,type,options={},dryRun=false,input=''){
 clearContinuation(ctx);
 const id=scope(ctx);
 if(dryRun||options?.automatic_trigger||!id||(type??'normal')!=='normal'||input.trim()!==''||!continuationPrompt(ctx.chat,type))return false;
 job={id,length:ctx.chat.length,last:lastMessage(ctx.chat),armed:false,applied:false};
 diagnostic='Пустая отправка обнаружена. Ожидаю сборку запроса.';
 return true;
}
function same(ctx){return job&&scope(ctx)===job.id&&ctx.chat.length===job.length&&lastMessage(ctx.chat)===job.last;}
export function applyContinuation(ctx,type,coreChat){
 if(!same(ctx)||(type??'normal')!=='normal'||!continuationPrompt(coreChat,type)){
  if(job)diagnostic='Служебный ход не добавлен: изменился чат или режим генерации.';
  job=null;return false;
 }
 job.armed=true;return true;
}
export function finalizeContinuation(ctx,data,dryRun=false){
 if(dryRun||!job?.armed||job.applied||!same(ctx)||!Array.isArray(data?.prompt))return false;
 // After ST has assembled and ordered all preset prompts. The last role is now user.
 data.prompt=[...data.prompt,{role:'user',content:REQUEST}];
 job.applied=true;
 diagnostic='Служебный ход добавлен в конец запроса. Ожидаю подтверждение параметров API.';
 return true;
}
export function verifyContinuation(ctx,data){
 if(!job?.applied||scope(ctx)!==job.id)return false;
 const messages=data?.messages;
 const verified=Array.isArray(messages)&&messages.at(-1)?.role==='user'&&messages.at(-1)?.content===REQUEST;
 diagnostic=verified?'Пустая отправка: подтверждён последний пользовательский ход в параметрах API.':'Пустая отправка: итоговый пользовательский ход не подтверждён в параметрах API.';
 return verified;
}
export function followupDiagnostic(){return diagnostic;}
