// One-shot, opt-in inspection of the existing native DeepSeek response.
// No extra requests, storage, console logging, or changes to API parameters.
export function classifyResponse(data){
 const m=data?.choices?.[0]?.message;
 if(!m)return 'Ответ не содержит choices[0].message.';
 const content=typeof m.content==='string'?m.content:'';
 const reasoning=typeof m.reasoning_content==='string'?m.reasoning_content:'';
 const tagged=/<\/?think>|<\/?reasoning>|<｜(?:begin|end)▁of▁thinking｜>/i.test(content);
 const overlap=!!reasoning.trim()&&content.trimStart().startsWith(reasoning.trim());
 return 'content: '+content.length+' симв.\nreasoning_content: '+reasoning.length+' симв.\nМетки reasoning внутри content: '+(tagged?'да':'нет')+'\nСовпадение начала content с reasoning_content: '+(overlap?'да':'нет')+'\nНачало исходного content (до обработки Tavern):\n'+(content.slice(0,600)||'—');
}
let cancel=null,epoch=0;
export function cancelReasoningProbe(){epoch++;cancel?.();}
export function armReasoningProbe(report,isCurrent){
 cancelReasoningProbe();
 const token=epoch;
 const current=()=>token===epoch&&isCurrent();
 const original=globalThis.fetch;
 let timer;
 function restore(){clearTimeout(timer);if(globalThis.fetch===wrapped)globalThis.fetch=original;if(cancel===restore)cancel=null;}
 async function wrapped(input,init){
  let body=null,match=false;
  try{
   const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href);
   if(url.origin===location.origin&&url.pathname==='/api/backends/chat-completions/generate'&&typeof init?.body==='string'&&current()){
    body=JSON.parse(init.body);
    match=body.chat_completion_source==='deepseek'&&!body.json_schema&&body.stream!==true;
   }
  }catch{}
  if(!match)return original.call(this,input,init);
  restore();
  const header='Модель: '+String(body.model||'неизвестна')+'\ninclude_reasoning: '+String(body.include_reasoning)+'\nreasoning_effort: '+String(body.reasoning_effort??'не задан')+'\n';
  report(header+'Запрос отправлен; ожидается ответ.');
  try{
   const response=await original.call(this,input,init);
   if(current()){
    if(!response.ok)report(header+'HTTP '+response.status);
    else response.clone().json().then(data=>{if(current())report(header+classifyResponse(data));}).catch(()=>{if(current())report(header+'Не удалось разобрать JSON ответа.');});
   }
   return response;
  }catch(e){if(current())report(header+'Запрос завершился ошибкой или отменён.');throw e;}
 }
 globalThis.fetch=wrapped;
 cancel=restore;
 timer=setTimeout(()=>{restore();report('Диагностика истекла. Запусти её снова перед свайпом.');},120000);
 report('Готово. Закрой окно и сделай один новый свайп на нативном DeepSeek без streaming. Диагностика ждёт 2 минуты.');
}
