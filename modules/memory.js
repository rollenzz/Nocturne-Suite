import {DEFAULT_PROMPT,OUTPUT_RULES,collectMessages,validateResult,newOnly} from './memory-core.js';
const KEY='nocturne_suite';
const context=()=>globalThis.SillyTavern.getContext();
let busy=false, pending=null, panel=null;
const core=await import('/script.js');
const generating=()=>typeof core.isGenerating==='function'?core.isGenerating():Boolean(core.is_send_press||document.body?.dataset?.generating);
const char=ctx=>!ctx.groupId&&ctx.characterId!=null?ctx.characters?.[ctx.characterId]:null;
function config(ctx) {
  const root=ctx.extensionSettings;
  root[KEY]??={};
  root[KEY].memory??={};
  const s=root[KEY].memory;
  s.prompt??=DEFAULT_PROMPT; s.books??={};
  return s;
}
function scope(ctx){const c=char(ctx);const id=ctx.chatId??ctx.getCurrentChatId?.()??c?.chat;if(!c?.avatar||id==null||id===''||ctx.mainApi!=='openai')return null;return {avatar:c.avatar,chatId:String(id),name:c.name||'Character'};}
const same=(a,b)=>a&&b&&a.avatar===b.avatar&&a.chatId===b.chatId;
const $=k=>panel.querySelector('[data-nm="'+k+'"]');
const status=t=>{$('status').textContent=t;};
function discard(){pending=null;$('result').value='';$('result').hidden=true;$('save').disabled=true;}
function refresh(){
  if(!panel)return;
  const ctx=context(), sc=scope(ctx);
  $('scope').textContent=sc?'Карточка: '+sc.name+' · '+(config(ctx).books[sc.avatar]||'лорбук будет создан при сохранении'):'Открой личный чат с Chat Completion.';
  const count=collectMessages(ctx.chat||[],50).length;
  const hasUser=collectMessages(ctx.chat||[],50).some(r=>r.role==='user');
  const reason=busy?'Выполняется операция памяти.':generating()?'Идёт генерация ответа.':!sc?'Нет активного личного чата Chat Completion.':!hasUser?'Напиши хотя бы одно сообщение.':'Доступно сообщений: '+count+' из 50. Минимум — одно сообщение пользователя.';
  $('availability').textContent=reason;
  $('analyze').disabled=busy||generating()||!sc||!hasUser;
  $('save').disabled=busy||generating()||!pending||!same(pending.scope,sc);
}
function validateScope(sc){if(!same(sc,scope(context())))throw Error('Чат изменился. Повтори анализ в нужном чате.');}
async function readBook(ctx,name){
  const data=await ctx.loadWorldInfo(name);
  if(!data?.entries||typeof data.entries!=='object'||Array.isArray(data.entries))throw Error('Не удалось прочитать лорбук. Запись отменена.');
  return data;
}
async function analyze(){
  if(busy||generating())return;
  discard(); const ctx=context(), sc=scope(ctx);
  if(!sc)return;
  const rows=collectMessages(ctx.chat||[],50);
  if(!rows.some(r=>r.role==='user')){status('Нет пользовательских сообщений для анализа.');return;}
  busy=true;refresh();status('Анализ последних '+rows.length+' сообщений текущей моделью…');
  try{
    const s=config(ctx),book=s.books[sc.avatar], data=book?await readBook(ctx,book):{entries:{}};
    const existing=Object.values(data.entries).map(e=>({title:e.comment,content:e.content})).slice(-100);
    validateScope(sc);
    const raw=await ctx.generateRaw({systemPrompt:s.prompt+'\n\n'+OUTPUT_RULES,prompt:JSON.stringify({messages:rows,existing_memories:existing}),responseLength:2500,trimNames:false,prefill:''});
    validateScope(sc);
    const records=newOnly(validateResult(raw,rows),data.entries);
    if(!records.length){status('Новых воспоминаний нет. Ничего не записано.');return;}
    pending={scope:sc,rows,book};
    $('result').value=JSON.stringify({create:records},null,2);$('result').hidden=false;
    status('Найдено '+records.length+' записей. Проверь JSON, при необходимости исправь или удали записи. Сохранение только по кнопке.');
  }catch(e){status('Ошибка: '+(e?.message||String(e)));}finally{busy=false;refresh();}
}
async function verifiedRead(ctx,name){
  const r=await fetch('/api/worldinfo/get',{method:'POST',headers:ctx.getRequestHeaders(),body:JSON.stringify({name}),cache:'no-cache'});
  if(!r.ok)throw Error('Сервер не подтвердил сохранение.');
  return await r.json();
}
async function save(){
  if(busy||generating()||!pending)return;
  const job=pending,ctx=context();busy=true;refresh();
  try{
    validateScope(job.scope);
    const records=validateResult($('result').value,job.rows);
    if(!records.length){discard();status('Ничего не сохранено.');return;}
    const wi=await import('/scripts/world-info.js');
    if(typeof wi.createWorldInfoEntry!=='function'||typeof wi.charUpdateAddAuxWorld!=='function'||typeof wi.createNewWorldInfo!=='function')throw Error('Эта версия ST не предоставляет необходимые функции World Info.');
    validateScope(job.scope);
    const s=config(ctx);
    let name=s.books[job.scope.avatar];
    if(name!==job.book)throw Error('Целевой лорбук изменился. Повтори анализ.');
    let data;
    if(!name){
      await ctx.updateWorldInfoList();
      validateScope(job.scope);
      const base='Nocturne - '+job.scope.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,45)+' Memory';
      const names=new Set(ctx.getWorldInfoNames().map(n=>n.toLowerCase()));
      name=base;let i=2;while(names.has(name.toLowerCase()))name=base+' ('+i+++')';
      if(!await wi.createNewWorldInfo(name))throw Error('Не удалось создать лорбук.');
      data=await verifiedRead(ctx,name);
      config(ctx).books[job.scope.avatar]=name;job.book=name;ctx.saveSettingsDebounced();
    }else data=await readBook(ctx,name);
    validateScope(job.scope);
    const next=structuredClone(data);
    const fresh=newOnly(records,next.entries);
    if(!fresh.length){discard();status('Все записи уже существуют. Ничего не добавлено.');return;}
    const added=[];
    for(const m of fresh){
      const e=wi.createWorldInfoEntry(name,next);
      if(!e)throw Error('Не удалось выделить UID.');
      Object.assign(e,{comment:'['+m.type.toUpperCase()+'] '+m.title,content:m.content,key:m.keywords,keysecondary:[],constant:false,selective:false,vectorized:false,position:0,order:100,disable:false,probability:100,useProbability:true,preventRecursion:true,excludeRecursion:true,matchWholeWords:false,caseSensitive:false});
      e.nocturne={type:m.type,chatId:job.scope.chatId,sources:m.sources,createdAt:new Date().toISOString()};
      added.push(e);
    }
    await ctx.saveWorldInfo(name,next,true);
    const saved=await verifiedRead(ctx,name);
    if(!added.every(e=>saved.entries?.[e.uid]?.content===e.content))throw Error('Сохранение не подтверждено. Проверь лорбук перед повторной попыткой.');
    await wi.charUpdateAddAuxWorld(job.scope.avatar,name);
    ctx.saveSettingsDebounced();
    await ctx.updateWorldInfoList();
    discard();status('Сохранено '+added.length+' записей в '+name+'. Лорбук привязан к карточке. Редактирование доступно в World Info.');
  }catch(e){status('Ошибка: '+(e?.message||String(e)));}finally{busy=false;refresh();}
}
export function initMemory(){
  const parent=document.querySelector('#nocturne-suite-settings .inline-drawer-content');if(!parent||document.getElementById('nocturne-memory-alpha'))return;
  panel=document.createElement('section');panel.id='nocturne-memory-alpha';
  panel.innerHTML=`<hr><h4>Memory System · alpha.1.1</h4>
  <small data-nm="scope"></small>
  <div><button type="button" class="menu_button" data-nm="analyze">Проанализировать до 50 сообщений</button></div><small data-nm="availability" role="status"></small>
  <small>Один платный запрос к активной модели. Только ручной запуск; ничего не сохраняется без подтверждения.</small>
  <p data-nm="status" role="status">Готово к анализу.</p>
  <textarea data-nm="result" class="text_pole" rows="12" hidden aria-label="Предпросмотр воспоминаний"></textarea>
  <button type="button" class="menu_button" data-nm="save" disabled>Сохранить в лорбук</button>
  <details><summary>Промпт анализатора</summary><textarea data-nm="prompt" class="text_pole" rows="8"></textarea><button type="button" class="menu_button" data-nm="reset">Сбросить промпт</button></details>
  <small>Автообработка, смысловое объединение и обновление старых записей появятся после проверки этой версии.</small>`;
  parent.append(panel);
  $('prompt').value=config(context()).prompt;
  $('prompt').addEventListener('change',()=>{const ctx=context();config(ctx).prompt=$('prompt').value;ctx.saveSettingsDebounced();});
  $('reset').addEventListener('click',()=>{const ctx=context();config(ctx).prompt=DEFAULT_PROMPT;$('prompt').value=DEFAULT_PROMPT;ctx.saveSettingsDebounced();});
  $('analyze').addEventListener('click',analyze);$('save').addEventListener('click',save);
  const ctx=context(),on=(key,fn)=>{if(ctx.eventTypes[key])ctx.eventSource.on(ctx.eventTypes[key],fn);};
  on('CHAT_CHANGED',()=>{discard();status('Чат изменился.');refresh();});
  on('MAIN_API_CHANGED',()=>{discard();refresh();});
  // Read ST's live state rather than latching GENERATION_STARTED (also emitted on dry runs).
  const deferRefresh=()=>{refresh();setTimeout(refresh,100);};
  for(const event of ['GENERATION_STARTED','GENERATION_AFTER_COMMANDS','GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_SENT','MESSAGE_RECEIVED','MESSAGE_DELETED','CHARACTER_SELECTED','CHATCOMPLETION_SOURCE_CHANGED'])on(event,deferRefresh);
  if(document.body)new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-generating']});
  panel.addEventListener('pointerenter',refresh);
  refresh();
}
