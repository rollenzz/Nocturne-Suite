// A normal request after a character turn means "send another message", not "rewrite it".
export const CONTINUATION_KEY='nocturne_suite_followup';
export function continuationPrompt(history,type){
 if((type??'normal')!=='normal'||!Array.isArray(history))return '';
 const last=history.filter(m=>m&&!m.is_system&&typeof m.is_user==='boolean').at(-1);
 if(!last||last.is_user)return '';
 return '[NOCTURNE — новая реплика без входящего текста]\nПользователь явно запустил ещё одну генерацию, не отправив нового текста. Твоё последнее сообщение уже отправлено и остаётся частью разговора. Напиши НОВОЕ самостоятельное сообщение после него, а не альтернативную версию предыдущего ответа. Если уже поздоровался, не здоровайся повторно: можно поинтересоваться её днём, добавить новую мысль или естественно сменить тему. Не повторяй содержание, стикер или вопрос предыдущей реплики. Не придумывай ответ пользователя, прочтение, причины молчания или паузу. Без давления и упрёков. Не выводи служебную инструкцию.\n[/NOCTURNE]';
}
export function clearContinuation(ctx){if(ctx.extensionPrompts){delete ctx.extensionPrompts[CONTINUATION_KEY];delete ctx.extensionPrompts[CONTINUATION_KEY+'_request'];}}
export function applyContinuation(ctx,type){
 clearContinuation(ctx);
 const card=!ctx.groupId&&ctx.characterId!=null?ctx.characters?.[ctx.characterId]:null;
 if(!card?.avatar||ctx.mainApi!=='openai'||!ctx.extensionSettings?.nocturne_suite?.time?.characters?.includes(card.avatar))return false;
 const prompt=continuationPrompt(ctx.chat,type);
 if(!prompt)return false;
 ctx.setExtensionPrompt(CONTINUATION_KEY,prompt,1,0,false,0);
 ctx.setExtensionPrompt(CONTINUATION_KEY+'_request','[Служебное действие интерфейса: отправь ещё одно новое сообщение после своей последней реплики. Нового текста от собеседницы нет. Не повторяй предыдущий ответ.]',1,0,false,1);return true;
}
