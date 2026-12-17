import {DEFAULT_PROMPT,OUTPUT_RULES,collectMessages,validateResult,newOnly} from './memory-core.js';
const KEY='nocturne_suite';
const context=()=>globalThis.SillyTavern.getContext();
let busy=false, pending=null, panel=null, savedEntries=[];
let loadSeq=0;
const core=await import('/script.js');
const generating=()=>typeof core.isGenerating==='function'?core.isGenerating():Boolean(core.is_send_press||document.body?.getAttribute('data-generating')==='true');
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
function discard(){pending=null;$('result').value='';$('drafts').replaceChildren();$('save').disabled=true;}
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
  $('book').disabled=busy||!sc||!!pending;
  $('import').disabled=busy||!sc;
  $('discard').disabled=busy||!pending;
  $('reload').disabled=busy||!sc;
}
function validateScope(sc){if(!same(sc,scope(context())))throw Error('Чат изменился. Повтори анализ в нужном чате.');}
async function readBook(ctx,name){
  const data=await verifiedRead(ctx,name);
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
    showDrafts(records);
    status('Найдено '+records.length+' записей. Проверь карточки, при необходимости исправь или удали записи. Сохранение только по кнопке.');
  }catch(e){status('Ошибка: '+(e?.message||String(e)));}finally{busy=false;refresh();}
}
async function verifiedRead(ctx,name){
  const r=await fetch('/api/worldinfo/get',{method:'POST',headers:ctx.getRequestHeaders(),body:JSON.stringify({name}),cache:'no-cache'});
  if(!r.ok)throw Error('Чтение World Info: HTTP '+r.status);
  return await r.json();
}
async function save(){
  if(busy||generating()||!pending)return;
  const job=pending,ctx=context();busy=true;refresh();
  try{
    validateScope(job.scope);
    const records=validateResult(JSON.stringify({create:readDrafts()}),job.rows);
    if(!records.length){discard();status('Ничего не сохранено.');return;}
    const wi=await import('/scripts/world-info.js');
    if(typeof wi.createWorldInfoEntry!=='function'||typeof wi.charUpdateAddAuxWorld!=='function')throw Error('Эта версия ST не предоставляет необходимые функции World Info.');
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
      data={entries:{}};
      // Save populated book in one operation; never create an empty intermediate file.
    }else data=await readBook(ctx,name);
    validateScope(job.scope);
    const next=structuredClone(data);
    const fresh=newOnly(records,next.entries);
    if(!fresh.length){await wi.charUpdateAddAuxWorld(job.scope.avatar,name);ctx.saveSettingsDebounced();discard();status('Все записи уже существуют. Ничего не добавлено.');await loadArchive();return;}
    const added=[];
    for(const m of fresh){
      const e=wi.createWorldInfoEntry(name,next);
      if(!e)throw Error('Не удалось выделить UID.');
      Object.assign(e,{comment:'['+m.type.toUpperCase()+'] '+m.title,content:m.content,key:m.keywords,keysecondary:[],constant:false,selective:false,vectorized:false,position:0,order:100,disable:false,probability:100,useProbability:true,preventRecursion:true,excludeRecursion:true,matchWholeWords:false,caseSensitive:false});
      e.nocturne={type:m.type,chatId:job.scope.chatId,sources:m.sources,createdAt:new Date().toISOString()};
      added.push(e);
    }
    status('Записываю '+added.length+' воспоминаний в '+name+'…');
    await persist(ctx,name,next,added);
    config(ctx).books[job.scope.avatar]=name;job.book=name;ctx.saveSettingsDebounced();
    status('Запись подтверждена. Привязываю лорбук к карточке…');
    await wi.charUpdateAddAuxWorld(job.scope.avatar,name);
    ctx.saveSettingsDebounced();
    discard();status('Сервер подтвердил: сохранено '+added.length+' записей в '+name+'. Лорбук привязан к карточке.');await loadArchive();
  }catch(e){status('Ошибка: '+(e?.message||String(e)));}finally{busy=false;refresh();}
}
async function persist(ctx,name,data,expected){
  // Use native save (cache and event), then independent server readback and editor refresh.
  await ctx.saveWorldInfo(name,data,true);
  const saved=await verifiedRead(ctx,name);
  if(!saved?.entries||!expected.every(e=>{const actual=saved.entries[String(e.uid)];return actual&&actual.content===e.content&&actual.comment===e.comment&&JSON.stringify(actual.key)===JSON.stringify(e.key)&&Boolean(actual.disable)===Boolean(e.disable);}))throw Error('Сервер не подтвердил запись. Черновики сохранены в окне.');
  try{await ctx.updateWorldInfoList();ctx.reloadWorldInfoEditor?.(name,true);}catch(e){console.warn('[Nocturne] World Info editor refresh failed after verified write',e);}
  return saved;
}
const labels={personal:'Персональная',event:'Событийная',relationship:'Отношения',current:'Актуальная'};
function field(tag,value,placeholder){const el=document.createElement(tag);el.className='text_pole';el.value=value??'';el.placeholder=placeholder||'';if(tag==='textarea')el.rows=3;return el;}
function button(label,fn){const b=document.createElement('button');b.type='button';b.className='menu_button';b.textContent=label;b.onclick=fn;return b;}
function showDrafts(records){
  $('drafts').replaceChildren();
  for(const m of records){
    const card=document.createElement('article');card.className='noc-memory-card';
    const type=document.createElement('small');type.textContent=labels[m.type]+' · источники '+m.sources.join(', ');
    const title=field('input',m.title,'Заголовок'), content=field('textarea',m.content,'Воспоминание'), keys=field('input',m.keywords.join(', '),'Ключи через запятую');
    card.append(type,title,content,keys,button('Убрать из черновика',()=>card.remove()));
    card.read=()=>({...m,title:title.value,content:content.value,keywords:keys.value.split(',').map(k=>k.trim()).filter(Boolean)});
    $('drafts').append(card);
  }
}
function readDrafts(){return Array.from($('drafts').children,x=>x.read());}
async function loadArchive(){
  const seq=++loadSeq,ctx=context(),sc=scope(ctx);if(!sc){savedEntries=[];renderArchive();return;}
  try{
    await ctx.updateWorldInfoList();if(seq!==loadSeq||!same(sc,scope(context())))return;
    const names=ctx.getWorldInfoNames(),name=config(ctx).books[sc.avatar];
    const sel=$('book');sel.replaceChildren(new Option('Создать новый при сохранении',''));
    const used=new Set(Object.entries(config(ctx).books).filter(([avatar])=>avatar!==sc.avatar).map(([,book])=>book));
    const base='Nocturne - '+sc.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,45)+' Memory';
    for(const n of names.filter(n=>n===name||(!used.has(n)&&(n===base||n.startsWith(base+' (')))))sel.add(new Option(n,n));
    sel.value=name||'';
    if(name&&!names.includes(name))throw Error('Лорбук не найден. Выбери существующий или новый.');
    const data=name?await readBook(ctx,name):{entries:{}};
    if(seq!==loadSeq||!same(sc,scope(context())))return;
    savedEntries=Object.values(data.entries);$('archive-status').textContent='Записей на сервере: '+savedEntries.length;renderArchive();refresh();
  }catch(e){if(seq===loadSeq){savedEntries=[];renderArchive();$('archive-status').textContent='Ошибка: '+e.message;}}
}
function renderArchive(){
  if(!panel)return;
  const q=$('search').value.toLowerCase().trim();$('archive').replaceChildren();
  for(const e of savedEntries.filter(e=>[e.comment,e.content,...(e.key||[])].join(' ').toLowerCase().includes(q))){
    const card=document.createElement('article');card.className='noc-memory-card';
    const title=document.createElement('b');title.textContent=e.comment||'Воспоминание';
    const body=document.createElement('div');body.textContent=e.content;
    const keys=document.createElement('small');keys.textContent=(e.key||[]).join(', ');
    card.append(title,body,keys);
    const actions=document.createElement('div');actions.className='noc-card-actions';
    actions.append(button('Редактировать',()=>{
      const sc=scope(context());if(busy||!sc)return;
      const t=field('input',e.comment,'Заголовок'),c=field('textarea',e.content,'Воспоминание'),k=field('input',(e.key||[]).join(', '),'Ключи');
      const controls=document.createElement('div');controls.className='noc-card-actions';
      controls.append(button('Сохранить правку',()=>editEntry(e,sc,{comment:t.value,content:c.value,key:k.value.split(',').map(v=>v.trim()).filter(Boolean)})),button('Отмена',renderArchive));
      card.replaceChildren(t,c,k,controls);
    }),button(e.disable?'Включить':'Отключить',()=>editEntry(e,scope(context()),{disable:!e.disable})),button('Удалить',()=>{if(confirm('Удалить это воспоминание?'))editEntry(e,scope(context()),null);}));
    card.append(actions);
    $('archive').append(card);
  }
}
async function editEntry(e,sc,patch){
  if(busy||generating()||!sc)return;busy=true;refresh();
  try{
    validateScope(sc);const ctx=context(),name=config(ctx).books[sc.avatar];const data=await readBook(ctx,name);
    validateScope(sc);const live=data.entries[String(e.uid)];
    if(!live||live.content!==e.content||live.comment!==e.comment)throw Error('Запись изменилась. Обнови список.');
    if(patch){if(patch.content!==undefined&&(!patch.content.trim()||/\{\{|\}\}/.test(patch.content)))throw Error('Пустое или недопустимое содержание.');Object.assign(live,patch);}else delete data.entries[String(e.uid)];
    const saved=await persist(ctx,name,data,patch?[live]:[]);
    if(!patch&&Object.hasOwn(saved.entries,String(e.uid)))throw Error('Удаление не подтверждено.');
    await loadArchive();
  }catch(e){$('archive-status').textContent='Ошибка: '+e.message;}finally{busy=false;refresh();}
}
export function initMemory(){
  const parent=document.querySelector('#nocturne-suite-settings .inline-drawer-content');if(!parent||document.getElementById('nocturne-memory-alpha'))return;
  panel=document.createElement('section');panel.id='nocturne-memory-alpha';
  panel.innerHTML=`<div class="noc-memory-top"><h3>Память</h3><small data-nm="scope"></small></div>
  <label>Лорбук памяти <select data-nm="book" class="text_pole"></select></label>
  <button type="button" class="menu_button" data-nm="reload">Обновить список и записи</button>
  <p data-nm="archive-status"></p><input data-nm="search" class="text_pole" placeholder="Поиск воспоминаний">
  <div data-nm="archive"></div>
  <hr><h3>Новое запоминание</h3>
  <button type="button" class="menu_button" data-nm="analyze">Проанализировать до 50 сообщений</button><small data-nm="availability"></small>
  <small>Один платный запрос к активной модели. Сохранение только по подтверждению.</small>
  <p data-nm="status" role="status">Готово к анализу.</p>
  <div data-nm="drafts"></div>
  <button type="button" class="menu_button" data-nm="save" disabled>Сохранить выбранные воспоминания</button><button type="button" class="menu_button" data-nm="discard" disabled>Отменить черновик</button>
  <details><summary>Восстановить предыдущий результат без API</summary><textarea data-nm="result" class="text_pole" rows="5" placeholder="Вставь JSON предыдущего анализа"></textarea><button type="button" class="menu_button" data-nm="import">Загрузить в предпросмотр</button></details>
  <details><summary>Промпт анализатора</summary><textarea data-nm="prompt" class="text_pole" rows="8"></textarea><button type="button" class="menu_button" data-nm="reset">Сбросить промпт</button></details>
  <small>Автоматический режим пока отключён.</small>`;
  const dlg=document.createElement('dialog');dlg.id='nocturne-dashboard';
  dlg.innerHTML='<header><b><i class="fa-solid fa-moon"></i> Nocturne Suite</b><button type="button" class="menu_button" data-close aria-label="Закрыть">✕</button></header><div class="noc-dashboard-body"></div>';
  const body=dlg.querySelector('.noc-dashboard-body');body.append(panel);document.body.append(dlg);
  dlg.querySelector('[data-close]').onclick=()=>dlg.close();
  const open=()=>{if(!dlg.open)dlg.showModal();refresh();loadArchive();};
  const timePanel=document.getElementById('nocturne-suite-settings');
  const launch=document.createElement('button');launch.type='button';launch.className='menu_button';launch.textContent='Открыть Nocturne Suite';launch.onclick=open;timePanel.before(launch);
  const nav=document.createElement('nav');nav.className='noc-dashboard-nav';
  const memTab=button('Память',()=>selectTab('memory')),timeTab=button('Время',()=>selectTab('time'));
  nav.append(memTab,timeTab);body.before(nav);
  body.append(timePanel);
  function selectTab(tab){panel.hidden=tab!=='memory';timePanel.hidden=tab!=='time';memTab.setAttribute('aria-pressed',String(tab==='memory'));timeTab.setAttribute('aria-pressed',String(tab==='time'));}
  selectTab('memory');
  const mountWand=()=>{const menu=document.querySelector('#extensionsMenu');if(!menu||document.getElementById('nocturne-wand'))return;const item=document.createElement('div');item.id='nocturne-wand';item.innerHTML='<div class="list-group-item flex-container flexGap5 interactable extensionsMenuExtensionButton" tabindex="0" role="button"><i class="fa-solid fa-moon"></i> Nocturne Suite</div>';item.addEventListener('click',()=>{open();});item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});menu.append(item);};
  mountWand();const ctx0=context();if(ctx0.eventTypes.APP_READY)ctx0.eventSource.on(ctx0.eventTypes.APP_READY,mountWand);
  $('reload').onclick=loadArchive;$('search').oninput=renderArchive;$('discard').onclick=()=>{discard();status('Черновик отменён.');refresh();};
  $('book').onchange=async()=>{const ctx=context(),sc=scope(ctx);if(!sc||busy||pending)return;const name=$('book').value;if(name)config(ctx).books[sc.avatar]=name;else delete config(ctx).books[sc.avatar];ctx.saveSettingsDebounced();await loadArchive();};
  $('import').onclick=()=>{try{const ctx=context(),sc=scope(ctx);if(!sc||busy)return;const rows=collectMessages(ctx.chat||[],50);const records=validateResult($('result').value,rows);pending={scope:sc,rows,book:config(ctx).books[sc.avatar]};showDrafts(records);status('Загружено '+records.length+' записей без API.');refresh();}catch(e){status('Ошибка импорта: '+e.message);}};
  $('prompt').value=config(context()).prompt;
  $('prompt').addEventListener('change',()=>{const ctx=context();config(ctx).prompt=$('prompt').value;ctx.saveSettingsDebounced();});
  $('reset').addEventListener('click',()=>{const ctx=context();config(ctx).prompt=DEFAULT_PROMPT;$('prompt').value=DEFAULT_PROMPT;ctx.saveSettingsDebounced();});
  $('analyze').addEventListener('click',analyze);$('save').addEventListener('click',save);
  const ctx=context(),on=(key,fn)=>{if(ctx.eventTypes[key])ctx.eventSource.on(ctx.eventTypes[key],fn);};
  on('CHAT_CHANGED',()=>{discard();savedEntries=[];renderArchive();status('Чат изменился.');refresh();if(dlg.open)loadArchive();});
  on('MAIN_API_CHANGED',()=>{discard();refresh();});
  // Read ST's live state rather than latching GENERATION_STARTED (also emitted on dry runs).
  const deferRefresh=()=>{refresh();setTimeout(refresh,100);};
  for(const event of ['GENERATION_STARTED','GENERATION_AFTER_COMMANDS','GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_SENT','MESSAGE_RECEIVED','MESSAGE_DELETED','CHARACTER_SELECTED','CHATCOMPLETION_SOURCE_CHANGED'])on(event,deferRefresh);
  if(document.body)new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-generating']});
  panel.addEventListener('pointerenter',refresh);
  refresh();
}
