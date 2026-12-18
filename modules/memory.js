import {suiteActive,scopeRevision,chatIdentity,chatAllowed,globallyEnabled,setChatAllowed,setGlobalEnabled} from './scope.js';
import {mountTheme,refreshTheme} from './theme.js';
import {mountStickers} from './stickers.js';
import {mountCalendar,refreshCalendar} from './calendar.js';
import {DEFAULT_PROMPT,QUALITY_RULES,OUTPUT_RULES,collectMessages,validateResult,normalize,validateDrafts,filterRecords,snapshotEntry,canUpdate,analyzerMemories,queueInfo,makeCursor,nextBatch,fingerprint,memoryWindow,parseReview} from './memory-core.js';
const KEY='nocturne_suite';
const context=()=>globalThis.SillyTavern.getContext();
let busy=false, pending=null, panel=null, savedEntries=[];
let loadSeq=0, autoTimer=null, autoRetries=0;
const META='nocturne_memory_cursor_v2';
const core=await import('/script.js');
const generating=()=>typeof core.isGenerating==='function'?core.isGenerating():Boolean(core.is_send_press||document.body?.getAttribute('data-generating')==='true');
const char=ctx=>!ctx.groupId&&ctx.characterId!=null?ctx.characters?.[ctx.characterId]:null;
function config(ctx) {
  const root=ctx.extensionSettings;
  root[KEY]??={};
  root[KEY].memory??={};
  const s=root[KEY].memory;
  s.prompt??=DEFAULT_PROMPT; s.books??={}; s.auto??={}; s.pauses??={}; s.blocked??={};
  if(s.prompt.includes('обновления существующих записей в этой версии не выполняются.'))s.prompt=s.prompt.replace('обновления существующих записей в этой версии не выполняются.','явно подтверждённые изменения можно предложить как update по UID.');
  return s;
}
function scope(ctx){if(!suiteActive(ctx))return null;const c=char(ctx);const id=ctx.chatId??ctx.getCurrentChatId?.()??c?.chat;if(!c?.avatar||id==null||id===''||ctx.mainApi!=='openai')return null;return {avatar:c.avatar,chatId:String(id),name:c.name||'Character',revision:scopeRevision()};}
const same=(a,b)=>a&&b&&a.avatar===b.avatar&&a.chatId===b.chatId&&a.revision===b.revision;
const $=k=>panel.querySelector('[data-nm="'+k+'"]');
const status=t=>{if(panel)$('status').textContent=t;};
const allRows=ctx=>collectMessages(ctx.chat||[],Infinity);
const cursor=ctx=>ctx.chatMetadata?.[META];
const isAuto=(ctx,sc)=>!!sc&&config(ctx).auto[sc.avatar]===true;
const blocked=(ctx,sc)=>config(ctx).blocked[sc.avatar]||[];
function batchState(ctx){return nextBatch(allRows(ctx),cursor(ctx),50);}
async function advance(job){
  if(!job.progress)return;
  validateScope(job.scope);const ctx=context(),rows=allRows(ctx);
  if(fingerprint(rows.slice(0,job.progress.count))!==job.progress.hash)throw Error('История изменилась; курсор не обновлён.');
  if(!ctx.chatMetadata||typeof ctx.saveMetadata!=='function')throw Error('Недоступно сохранение метаданных чата.');
  const metadata=ctx.chatMetadata,previous=metadata[META];metadata[META]=job.progress;
  try{await ctx.saveMetadata();}catch(e){if(previous===undefined)delete metadata[META];else metadata[META]=previous;throw e;}
}
function pauseAuto(sc,error){
 const ctx=context();
 if(!same(sc,scope(ctx)))return;
 config(ctx).pauses[chatIdentity(ctx)]=true;
 status('Ошибка автопамяти: '+String(error).slice(0,350));
 ctx.saveSettingsDebounced();refresh();
}
function autoIssue(ctx,state){
 if(state?.changed)return 'После обработки история изменилась (правка, удаление или свайп). Верни изменённый участок в очередь или разбери последние сообщения вручную.';
 return config(ctx).pauses[chatIdentity(ctx)]?'Ошибка последнего анализа. Проверь подключение и ответ модели перед повтором.':'';
}
function discard(){pending=null;$('review-warning').hidden=true;$('review-warning').textContent='';$('summary').textContent='';$('result').value='';$('drafts').replaceChildren();$('save').disabled=true;}
function refresh(){
  if(!panel)return;
  const ctx=context(), sc=scope(ctx);
  $('scope').textContent=sc?'Карточка: '+sc.name+' · '+(config(ctx).books[sc.avatar]||'лорбук будет создан при сохранении'):'Nocturne выключен для этого чата или нет Chat Completion.';
  const currentBatch=sc?batchState(ctx):null;
  const count=currentBatch?.rows.length??0;
  const hasUser=!!currentBatch?.rows.some(r=>r.role==='user');
  const reason=busy?'Выполняется операция памяти.':generating()?'Идёт генерация ответа.':!sc?'Нет активного личного чата Chat Completion.':!hasUser?(currentBatch?.changed?'Изменена история: нужна новая точка отсчёта.':'Нет новых пользовательских сообщений.'):'Доступно сообщений: '+count+' из 50. Минимум — одно сообщение пользователя.';
  const recent=sc?collectMessages(ctx.chat||[],Number($('range').value)):[];
  const eligible=recent.some(r=>r.role==='user');
  const unavailable=busy||generating()||!sc||!!pending;
  $('recent').disabled=unavailable||!eligible;
  $('range').disabled=busy||!!pending;
  $('recent-info').textContent=pending?'Сохрани или отмени черновик.':busy||generating()?reason:!sc?$('scope').textContent:!eligible?'В выбранном диапазоне нет твоих сообщений.':'Будет разобрано сообщений: '+recent.length+'. Один платный запрос к модели. Сохранение после проверки.';
  $('availability').textContent=pending?'Ожидается проверка черновика.':reason;
  const issue=sc?autoIssue(ctx,currentBatch):'';
  $('pause').setAttribute?.('data-state',!isAuto(ctx,sc)?'off':issue?'paused':'on');
  $('pause').textContent=!sc?'':!isAuto(ctx,sc)?'Автопамять выключена.':issue?'Автопамять на паузе. '+issue:'Автопамять включена.';
  $('retry').hidden=!sc||!isAuto(ctx,sc)||!issue||currentBatch.changed;
  $('retry').disabled=unavailable;
  $('analyze').disabled=busy||generating()||!sc||!hasUser||!!pending;
  $('save').disabled=busy||generating()||!pending||!same(pending.scope,sc);
  $('book').disabled=busy||!sc||!!pending;
  $('import').disabled=busy||!sc||!!pending;
  $('discard').disabled=busy||!pending;
  $('reload').disabled=busy||!sc;
  const state=currentBatch;
  $('auto').checked=isAuto(ctx,sc);$('auto').disabled=busy||!sc;
  $('cursor-reset').disabled=unavailable;
  $('recover').hidden=!state?.changed;
  $('recover').disabled=unavailable;
  if(state?.changed)$('recover').textContent=state.recover?'Вернуть в очередь с сообщения №'+(state.recover+1):'Вернуть в очередь с начала';
  $('progress').textContent=!state?'Нет активного чата.':state.changed?'История изменилась. Сброс отсчёта пропустит текущую очередь.':'Не обработано сообщений: '+state.remaining+'.';
  $('queue-info').textContent=queueInfo(state,isAuto(ctx,sc)&&!issue);
  $('analyze').textContent=count?'Разобрать из очереди: '+count+' · 1 запрос':'Разобрать следующий пакет';
}
function validateScope(sc){if(!same(sc,scope(context())))throw Error('Чат изменился. Повтори анализ в нужном чате.');}
async function readBook(ctx,name){
  const data=await verifiedRead(ctx,name);
  if(!data?.entries||typeof data.entries!=='object'||Array.isArray(data.entries))throw Error('Не удалось прочитать лорбук. Запись отменена.');
  return data;
}
function makeJob(ctx,sc,range){
  const selection=memoryWindow(allRows(ctx),cursor(ctx),range);
  return {scope:sc,...selection,book:config(ctx).books[sc.avatar],recent:!!range};
}
function assertJob(job){
  validateScope(job.scope);
  const all=allRows(context());
  if(job.progress&&fingerprint(all.slice(0,job.progress.count))!==job.progress.hash)throw Error('Сообщения были изменены после анализа.');
  const ids=new Map(all.map(r=>[r.id,r]));
  if(job.rows.some(r=>JSON.stringify(r)!==JSON.stringify(ids.get(r.id))))throw Error('Источники были изменены после анализа.');
}
async function analyze(automatic=false,range=0){
  if(busy||generating()||(automatic&&pending))return;
  const ctx=context(),sc=scope(ctx);if(!sc)return;
  let job;
  try{job=makeJob(ctx,sc,range);}catch(e){if(automatic)pauseAuto(sc,e.message);else status(e.message);refresh();return;}
  if(automatic&&(!isAuto(ctx,sc)||job.rows.length<50))return;
  if(!job.rows.some(r=>r.role==='user')){status('Нет новых пользовательских сообщений для анализа.');if(automatic)pauseAuto(sc,'в очередном пакете нет сообщений пользователя');return;}
  if(!automatic&&pending){status('Сначала сохрани или отмени предыдущий черновик.');return;}
  if(!automatic){clearTimeout(autoTimer);autoTimer=null;discard();}
  busy=true;refresh();status((automatic?'Автоматический анализ ':'Анализ ')+job.rows.length+' сообщений текущей моделью…');
  try{
    const s=config(ctx),data=job.book?await readBook(ctx,job.book):{entries:{}};
    job.snapshots=Object.fromEntries(Object.entries(data.entries).map(([uid,e])=>[uid,snapshotEntry(e)]));
    const existing=analyzerMemories(data.entries);
    // Refuse huge unbounded inputs instead of silently dropping old memories.
    if(JSON.stringify(existing).length>180000)throw Error('Лорбук слишком большой для полного сравнения в этой сборке.');
    assertJob(job);
    const format=job.recent
      ? OUTPUT_RULES+'\nВ этот же объект добавь поле "summary" со сводкой последних сообщений на русском (2–4 предложения), даже если оба массива пусты. В сводке используй только переданные сообщения, без секретов, платёжных данных и предположений. Не включай сводку в записи памяти.'
      : OUTPUT_RULES;
    const raw=await ctx.generateRaw({systemPrompt:s.prompt+'\n\n'+QUALITY_RULES+'\n\n'+format,prompt:JSON.stringify({messages:job.rows,existing_memories:existing}),responseLength:3000,trimNames:false,prefill:''});
    assertJob(job);
    const parsed=job.recent?parseReview(raw,job.rows):{records:validateResult(raw,job.rows)};
    if(job.recent)$('summary').textContent=parsed.summary||'Модель пропустила сводку.';
    if(parsed.warning){
      $('review-warning').textContent='Ошибка карточек. '+parsed.warning;
      $('review-warning').hidden=false;
      status('Сводка готова. Ничего не записано в лорбук.');
      return;
    }
    const records=filterRecords(parsed.records,data.entries,blocked(ctx,sc));
    if(!records.length){await advance(job);status('Новых значимых воспоминаний нет. Обработано '+job.rows.length+' сообщений.');return;}
    if(automatic){
      const n=await commitRecords(job,records);
      await advance(job);status('Автопамять: сохранено или обновлено '+n+' записей. Обработано '+job.rows.length+' сообщений.');
      if(document.getElementById('nocturne-dashboard')?.open)await loadArchive();
    }else{
      pending=job;showDrafts(records);status('Найдено '+records.length+' операций. Проверь карточки и сохрани.');
    }
  }catch(e){if(automatic)pauseAuto(sc,e?.message||String(e));else if(same(sc,scope(context())))status('Ошибка: '+(e?.message||String(e)));}
  finally{busy=false;refresh();}
}
async function verifiedRead(ctx,name){
  const r=await fetch('/api/worldinfo/get',{method:'POST',headers:ctx.getRequestHeaders(),body:JSON.stringify({name}),cache:'no-cache'});
  if(!r.ok)throw Error('Чтение World Info: HTTP '+r.status);
  return await r.json();
}
async function commitRecords(job,records){
  const ctx=context();assertJob(job);
  const wi=await import('/scripts/world-info.js');
  if(typeof wi.createWorldInfoEntry!=='function'||typeof wi.charUpdateAddAuxWorld!=='function')throw Error('Нет необходимых функций World Info.');
  assertJob(job);
  let name=config(ctx).books[job.scope.avatar];
  if(name!==job.book)throw Error('Целевой лорбук изменился.');
  let data;
  if(!name){
    await ctx.updateWorldInfoList();assertJob(job);
    const base='Nocturne - '+job.scope.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,45)+' Memory';
    const names=new Set(ctx.getWorldInfoNames().map(n=>n.toLowerCase()));
    name=base;let i=2;while(names.has(name.toLowerCase()))name=base+' ('+i+++')';
    data={entries:{}};
  }else data=await readBook(ctx,name);
  assertJob(job);
  const next=structuredClone(data),fresh=filterRecords(records,next.entries,blocked(ctx,job.scope));
  const added=[];
  for(const m of fresh){
    let e;
    if(m.uid!==undefined){
      e=next.entries[String(m.uid)];
      if(!canUpdate(e)||job.snapshots?.[String(m.uid)]!==snapshotEntry(e))throw Error('Запись изменилась после анализа; обновление отменено.');
      Object.assign(e,{comment:'['+m.type.toUpperCase()+'] '+m.title,content:m.content,key:m.keywords});
      e.nocturne={...e.nocturne,type:m.type,updatedAt:new Date().toISOString(),chatId:job.scope.chatId,sources:m.sources};
    }else{
      e=wi.createWorldInfoEntry(name,next);if(!e)throw Error('Не удалось выделить UID.');
      Object.assign(e,{comment:'['+m.type.toUpperCase()+'] '+m.title,content:m.content,key:m.keywords,keysecondary:[],constant:false,selective:false,vectorized:false,position:0,order:100,disable:false,probability:100,useProbability:true,preventRecursion:true,excludeRecursion:true,matchWholeWords:false,caseSensitive:false});
      e.nocturne={type:m.type,chatId:job.scope.chatId,sources:m.sources,createdAt:new Date().toISOString()};
    }
    if(m.locked)e.nocturne.locked=true;
    added.push(e);
  }
  if(added.length){
    assertJob(job);await persist(ctx,name,next,added);
    config(ctx).books[job.scope.avatar]=name;job.book=name;ctx.saveSettingsDebounced();
  }
  assertJob(job);
  if(added.length||job.book){await wi.charUpdateAddAuxWorld(job.scope.avatar,name);ctx.saveSettingsDebounced();}
  assertJob(job);return added.length;
}
async function save(){
  if(busy||generating()||!pending)return;
  const job=pending;busy=true;refresh();
  try{
    const records=validateDrafts(readDrafts(),job.rows);
    const n=records.length?await commitRecords(job,records):0;
    await advance(job);const summary=$('summary').textContent;discard();$('summary').textContent=summary;status('Сохранено или обновлено записей: '+n+'.');await loadArchive();
  }catch(e){status('Ошибка: '+(e?.message||String(e)));}finally{busy=false;refresh();}
}
async function persist(ctx,name,data,expected){
  // Use native save (cache and event), then independent server readback and editor refresh.
  await ctx.saveWorldInfo(name,data,true);
  const saved=await verifiedRead(ctx,name);
  if(!saved?.entries||!expected.every(e=>{const actual=saved.entries[String(e.uid)];return actual&&actual.content===e.content&&actual.comment===e.comment&&JSON.stringify(actual.key)===JSON.stringify(e.key)&&Boolean(actual.disable)===Boolean(e.disable)&&Boolean(actual.nocturne?.locked)===Boolean(e.nocturne?.locked);}))throw Error('Сервер не подтвердил запись. Черновики сохранены в окне.');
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
    const type=document.createElement('small');type.textContent=(m.uid===undefined?'Новая · ':'Обновление #'+m.uid+' · ')+labels[m.type]+' · источники '+m.sources.join(', ');
    const title=field('input',m.title,'Заголовок'), content=field('textarea',m.content,'Воспоминание'), keys=field('input',m.keywords.join(', '),'Ключи через запятую');
    card.append(type,title,content,keys,button('Убрать из черновика',()=>card.remove()));
    card.read=()=>({...m,title:title.value,content:content.value,keywords:keys.value.split(',').map(k=>k.trim()).filter(Boolean)});
    card.original=m;
    const hint=document.createElement('small');hint.setAttribute?.('data-draft-lock','');
    hint.textContent='Твои правки защитят эту запись от автообновления.';
    card.append(hint);
    $('drafts').append(card);
  }
}
function readDrafts(){return Array.from($('drafts').children,x=>({original:x.original,value:x.read()}));}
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
    const title=document.createElement('b');title.textContent=(e.disable?'[Отключено] ':'')+(e.nocturne?.locked?'🔒 ':'')+(e.comment||'Воспоминание');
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
    if(patch){if(patch.content!==undefined&&(!patch.content.trim()||/\{\{|\}\}/.test(patch.content)))throw Error('Пустое или недопустимое содержание.');Object.assign(live,patch);if(patch.content!==undefined)live.nocturne={...live.nocturne,locked:true};}else delete data.entries[String(e.uid)];
    const saved=await persist(ctx,name,data,patch?[live]:[]);
    if(!patch&&Object.hasOwn(saved.entries,String(e.uid)))throw Error('Удаление не подтверждено.');
    if(!patch){const s=config(ctx);s.blocked[sc.avatar]=[...new Set([...blocked(ctx,sc),normalize(e.content)])];ctx.saveSettingsDebounced();}
    await loadArchive();
  }catch(e){$('archive-status').textContent='Ошибка: '+e.message;}finally{busy=false;refresh();}
}
function scheduleAuto(){
  if(autoTimer!==null)clearTimeout(autoTimer);
  const ctx=context(),sc=scope(ctx);
  if(!isAuto(ctx,sc)||pending||busy)return;
  autoRetries=0;
  const tick=()=>{
    autoTimer=null;const live=context();
    if(!same(sc,scope(live))||!isAuto(live,sc)||pending||busy)return;
    if(generating()){if(++autoRetries<15)autoTimer=setTimeout(tick,500);return;}
    const state=batchState(live);
    if(autoIssue(live,state)){refresh();return;}
    if(state.remaining>=50)void analyze(true);
  };
  autoTimer=setTimeout(tick,1000);
}
export function initMemory(){
  const parent=document.querySelector('#nocturne-suite-settings .inline-drawer-content');if(!parent||document.getElementById('nocturne-memory-alpha'))return;
  panel=document.createElement('section');panel.id='nocturne-memory-alpha';
  panel.innerHTML=`<div class="noc-memory-top"><h3>Память</h3><small data-nm="scope"></small></div>
  <small data-nm="memory-scope">У разрешённых чатов одной карточки общий лорбук. Отсчёт сообщений отдельный для каждого чата. Для сравнения модель получает все включённые записи лорбука.</small>
  <details><summary>Лорбук и сохранённые воспоминания</summary>
  <label>Лорбук памяти <select data-nm="book" class="text_pole"></select></label>
  <button type="button" class="menu_button" data-nm="reload">Обновить список и записи</button>
  <p data-nm="archive-status"></p><input data-nm="search" class="text_pole" placeholder="Поиск воспоминаний">
  <div data-nm="archive"></div></details>
  <hr><h3>Разобрать переписку</h3>
  <label>Последние сообщения <select class="text_pole" data-nm="range"><option>10</option><option>25</option><option selected>50</option></select></label>
  <button type="button" class="menu_button" data-nm="recent">Сводка и воспоминания</button>
  <small data-nm="recent-info"></small>
  <small>Повторный разбор не меняет отсчёт автопамяти. Сводка видна только здесь.</small>
  <p data-nm="summary" style="white-space:pre-wrap;overflow-wrap:anywhere" aria-live="polite"></p>
  <small data-nm="review-warning" data-state="warning" hidden role="alert"></small>
  <p data-nm="status" role="status">Готово к анализу.</p>
  <div data-nm="drafts"></div>
  <button type="button" class="menu_button" data-nm="save" disabled>Сохранить выбранные воспоминания</button><button type="button" class="menu_button" data-nm="discard" disabled>Отменить черновик</button>
  <hr><h3>Очередь новых сообщений</h3>
  <small role="status" data-nm="pause"></small><button type="button" class="menu_button" data-nm="retry" hidden>Повторить автопроверку · до 1 запроса</button>
  <label class="checkbox_label"><input type="checkbox" data-nm="auto"> Автопамять · каждые 50 новых сообщений для этой карточки</label>
  <small data-nm="progress"></small><small data-nm="queue-info"></small><button type="button" class="menu_button" data-nm="recover" hidden></button><button type="button" class="menu_button" data-nm="cursor-reset">Начать отсчёт с текущего момента</button>
  <button type="button" class="menu_button" data-nm="analyze">Проанализировать до 50 новых сообщений</button><small data-nm="availability"></small>
  <small>Один платный запрос к активной модели. Ручной режим — предпросмотр; автоматический — сохранение без подтверждения.</small>
  <details><summary>Восстановить предыдущий результат без API</summary><textarea data-nm="result" class="text_pole" rows="5" placeholder="Вставь JSON предыдущего анализа"></textarea><button type="button" class="menu_button" data-nm="import">Загрузить в предпросмотр</button></details>
  <details><summary>Промпт анализатора</summary><textarea data-nm="prompt" class="text_pole" rows="8"></textarea><button type="button" class="menu_button" data-nm="reset">Сбросить промпт</button></details>
  <small>Автоанализ работает только в открытом личном чате. Ошибка останавливает автоматический режим; ручные правки защищены.</small>`;
  const dlg=document.createElement('dialog');dlg.id='nocturne-dashboard';
  dlg.innerHTML='<header><b><i class="fa-solid fa-moon"></i> Nocturne Suite</b><button type="button" class="menu_button" data-close aria-label="Закрыть">✕</button></header><div class="noc-dashboard-body"></div>';
  const scopeBar=document.createElement('div');scopeBar.className='noc-scope-bar';scopeBar.innerHTML='<label class="checkbox_label"><span>Включить Nocturne в этом чате</span><input type="checkbox" data-noc-chat></label><label class="checkbox_label"><span>Общий выключатель</span><input type="checkbox" data-noc-global></label><small data-noc-scope-state></small>';dlg.querySelector('header').after(scopeBar);
  const localSwitch=scopeBar.querySelector('[data-noc-chat]'),globalSwitch=scopeBar.querySelector('[data-noc-global]');
  function refreshScopeUI(){const c=context();localSwitch.checked=chatAllowed(c);localSwitch.disabled=!chatIdentity(c);globalSwitch.checked=globallyEnabled(c);scopeBar.querySelector('[data-noc-scope-state]').textContent=suiteActive(c)?'Активен только в разрешённых чатах.':'Пауза: память и контекст не передаются.';const label=document.querySelector('#nocturne-wand span');if(label)label.textContent='Nocturne Suite · '+(suiteActive(c)?'вкл':'выкл');}
  function changed(){window.dispatchEvent(new Event('nocturne:scope-changed'));refreshScopeUI();}
  localSwitch.onchange=()=>{setChatAllowed(context(),localSwitch.checked);changed();};globalSwitch.onchange=()=>{setGlobalEnabled(context(),globalSwitch.checked);changed();};
  const body=dlg.querySelector('.noc-dashboard-body');body.append(panel);document.body.append(dlg);
  dlg.querySelector('[data-close]').onclick=()=>dlg.close();
  const open=()=>{if(!dlg.open)dlg.showModal();refreshScopeUI();refresh();loadArchive();refreshCalendar();refreshTheme();};
  const timePanel=document.getElementById('nocturne-suite-settings');
  const launch=document.createElement('button');launch.type='button';launch.className='menu_button';launch.textContent='Открыть Nocturne Suite';launch.onclick=open;timePanel.before(launch);
  const nav=document.createElement('nav');nav.className='noc-dashboard-nav';
  const memTab=button('Память',()=>selectTab('memory')),timeTab=button('Время',()=>selectTab('time'));
  const calTab=button('Календарь',()=>selectTab('calendar'));
  const themeTab=button('Оформление',()=>selectTab('theme'));
  nav.append(memTab,timeTab,calTab,themeTab);body.before(nav);
  body.append(timePanel);
  const calPanel=mountCalendar(body),themePanel=mountTheme(body);mountStickers();
  function selectTab(tab){for(const [key,view,btn] of [['memory',panel,memTab],['time',timePanel,timeTab],['calendar',calPanel,calTab],['theme',themePanel,themeTab]]){view.hidden=tab!==key;btn.setAttribute('aria-pressed',String(tab===key));}if(tab==='calendar')refreshCalendar();if(tab==='theme')refreshTheme();}
  selectTab('memory');
  const mountWand=()=>{const menu=document.querySelector('#extensionsMenu');if(!menu||document.getElementById('nocturne-wand'))return;const item=document.createElement('div');item.id='nocturne-wand';item.className='list-group-item flex-container flexGap5 interactable';item.tabIndex=0;item.setAttribute('role','button');item.innerHTML='<div class="fa-solid fa-moon extensionsMenuExtensionButton" aria-hidden="true"></div><span>Nocturne Suite</span>';item.addEventListener('click',open);item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});menu.append(item);refreshScopeUI();};
  mountWand();const ctx0=context();if(ctx0.eventTypes.APP_READY)ctx0.eventSource.on(ctx0.eventTypes.APP_READY,mountWand);
  $('range').onchange=refresh;
  $('recent').onclick=()=>analyze(false,Number($('range').value));
  $('retry').onclick=()=>{const ctx=context();if(!scope(ctx)||busy||pending)return;delete config(ctx).pauses[chatIdentity(ctx)];ctx.saveSettingsDebounced();refresh();scheduleAuto();};
  $('auto').onchange=()=>{const ctx=context(),sc=scope(ctx);if(!sc)return;config(ctx).auto[sc.avatar]=$('auto').checked;ctx.saveSettingsDebounced();refresh();if(isAuto(ctx,sc))scheduleAuto();};
  async function reposition(recover){
    const ctx=context(),sc=scope(ctx);
    if(!sc||busy||pending||generating())return;
    const all=allRows(ctx),state=nextBatch(all,cursor(ctx));
    if(recover&&!state.changed)return;
    const count=recover?state.recover:all.length;
    const question=recover
      ? 'В очереди будет сообщений: '+(all.length-count)+'. Сохранённые записи останутся, проверь их отдельно. Сейчас запроса к модели не будет.'+(isAuto(ctx,sc)?' При следующем ответе возможен платный автоанализ.':'')
      : 'Начать отсчёт с конца переписки? Вся текущая очередь будет пропущена. Ручной разбор и сохранённые записи останутся.';
    if(!confirm(question))return;
    clearTimeout(autoTimer);autoTimer=null;busy=true;refresh();
    try{
      await advance({scope:sc,progress:makeCursor(all,count)});validateScope(sc);
      delete config(ctx).pauses[chatIdentity(ctx)];ctx.saveSettingsDebounced();
      status(recover?'Очередь восстановлена. Записи в лорбуке не изменились.':'Новая точка отсчёта установлена.');
    }catch(e){if(same(sc,scope(context())))status('Ошибка: '+e.message);}
    finally{busy=false;refresh();}
  }
  $('recover').onclick=()=>reposition(true);
  $('cursor-reset').onclick=()=>reposition(false);
  $('reload').onclick=loadArchive;$('search').oninput=renderArchive;$('discard').onclick=()=>{discard();status('Черновик отменён. Отсчёт не изменился.');refresh();};
  $('book').onchange=async()=>{const ctx=context(),sc=scope(ctx);if(!sc||busy||pending)return;const name=$('book').value;if(name)config(ctx).books[sc.avatar]=name;else delete config(ctx).books[sc.avatar];ctx.saveSettingsDebounced();await loadArchive();};
  $('import').onclick=()=>{try{const ctx=context(),sc=scope(ctx);if(!sc||busy)return;const rows=collectMessages(ctx.chat||[],50);const records=validateResult($('result').value,rows);if(records.some(m=>m.uid!==undefined))throw Error('Импорт обновлений не поддерживается.');pending={scope:sc,rows,book:config(ctx).books[sc.avatar]};showDrafts(records);status('Загружено '+records.length+' записей без API.');refresh();}catch(e){status('Ошибка импорта: '+e.message);}};
  $('prompt').value=config(context()).prompt;
  $('prompt').addEventListener('change',()=>{const ctx=context();config(ctx).prompt=$('prompt').value;ctx.saveSettingsDebounced();});
  $('reset').addEventListener('click',()=>{const ctx=context();config(ctx).prompt=DEFAULT_PROMPT;$('prompt').value=DEFAULT_PROMPT;ctx.saveSettingsDebounced();});
  $('analyze').addEventListener('click',()=>analyze(false));$('save').addEventListener('click',save);
  const ctx=context(),on=(key,fn)=>{if(ctx.eventTypes[key])ctx.eventSource.on(ctx.eventTypes[key],fn);};
  window.addEventListener('nocturne:scope-changed',()=>{clearTimeout(autoTimer);autoTimer=null;loadSeq++;discard();savedEntries=[];renderArchive();status(suiteActive(context())?'Nocturne включён.':'Nocturne приостановлен.');refresh();refreshScopeUI();if(dlg.open&&suiteActive(context()))loadArchive();});
  on('CHAT_CHANGED',()=>{refreshScopeUI();clearTimeout(autoTimer);autoTimer=null;discard();savedEntries=[];renderArchive();status('Чат изменился.');refresh();if(dlg.open)loadArchive();scheduleAuto();});
  on('MAIN_API_CHANGED',()=>{clearTimeout(autoTimer);autoTimer=null;discard();refresh();});
  // Read ST's live state rather than latching GENERATION_STARTED (also emitted on dry runs).
  const deferRefresh=()=>{refresh();setTimeout(refresh,100);};
  for(const event of ['GENERATION_STARTED','GENERATION_AFTER_COMMANDS','GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_SENT','MESSAGE_RECEIVED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_EDITED','CHARACTER_SELECTED','CHATCOMPLETION_SOURCE_CHANGED'])on(event,deferRefresh);
  if(document.body)new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-generating']});
  on('GENERATION_ENDED',scheduleAuto);on('CHARACTER_MESSAGE_RENDERED',scheduleAuto);
  panel.addEventListener('pointerenter',refresh);
  refreshScopeUI();refresh();
}
