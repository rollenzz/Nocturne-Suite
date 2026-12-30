import {autoState,renewIfDue,setAuto,setNight} from './life-refresh.js';
import {changeLife,readLife,LIFE_KEY,offeredCount,kinds} from './offstage.js';
import {enabled as messengerEnabled} from './messenger-core.js';
import {suiteActive,scopeRevision,chatIdentity,chatAllowed,globallyEnabled,setChatAllowed,setGlobalEnabled} from './scope.js';
import {mountTheme,refreshTheme} from './theme.js';
import {mountStickers} from './stickers.js';
import {mountCalendar,refreshCalendar} from './calendar.js';
import {DEFAULT_PROMPT,QUALITY_RULES,OUTPUT_RULES,collectMessages,normalize,filterRecords,snapshotEntry,canUpdate,analyzerMemories,BEACONS,beaconWindow,reviewDrafts,parseReview} from './memory-core.js';
import {parseTimestamp} from './time.js';
const KEY='nocturne_suite';
const context=()=>globalThis.SillyTavern.getContext();
let busy=false, pending=null, panel=null, savedEntries=[];
let loadSeq=0;
const META='nocturne_memory_cursor_v2';
const core=await import('/script.js');
const generating=()=>typeof core.isGenerating==='function'?core.isGenerating():Boolean(core.is_send_press||document.body?.getAttribute('data-generating')==='true');
const char=ctx=>!ctx.groupId&&ctx.characterId!=null?ctx.characters?.[ctx.characterId]:null;
function config(ctx) {
  const root=ctx.extensionSettings;
  root[KEY]??={};
  root[KEY].memory??={};
  const s=root[KEY].memory;
  s.prompt??=DEFAULT_PROMPT; s.books??={}; s.blocked??={};
  if(s.prompt.includes('обновления существующих записей в этой версии не выполняются.'))s.prompt=s.prompt.replace('обновления существующих записей в этой версии не выполняются.','явно подтверждённые изменения можно предложить как update по UID.');
  return s;
}
function scope(ctx){if(!suiteActive(ctx))return null;const c=char(ctx);const id=ctx.chatId??ctx.getCurrentChatId?.()??c?.chat;if(!c?.avatar||id==null||id===''||ctx.mainApi!=='openai')return null;return {avatar:c.avatar,chatId:String(id),name:c.name||'Character',revision:scopeRevision()};}
const same=(a,b)=>a&&b&&a.avatar===b.avatar&&a.chatId===b.chatId&&a.revision===b.revision;
const $=k=>panel.querySelector('[data-nm="'+k+'"]');
const status=t=>{if(panel)$('status').textContent=t;};
const allRows=ctx=>collectMessages(ctx.chat||[],Infinity);
const blocked=(ctx,sc)=>config(ctx).blocked[sc.avatar]||[];
const marks=ctx=>ctx.chatMetadata?.[BEACONS]||[];
const selection=ctx=>beaconWindow(allRows(ctx),marks(ctx),ctx.chatMetadata?.[META],ctx.timestampToMoment);
function countLabel(n){
 const forms=['сообщение','сообщения','сообщений'],unit=n%10;
 return n+' '+forms[n%100>=11&&n%100<=14?2:unit===1?0:unit>=2&&unit<=4?1:2];
}
function labelDate(ctx,date){
 const ms=parseTimestamp(date,ctx.timestampToMoment);
 return ms?new Date(ms).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
}
async function advance(job){
  assertJob(job);
  const ctx=context(),metadata=ctx.chatMetadata;
  const previous=metadata[BEACONS];
  metadata[BEACONS]=[...(previous||[]),job.progress].slice(-30);
  try{
   if(await ctx.saveMetadata()===false)throw Error('Не удалось сохранить маячок.');
  }catch(e){if(previous===undefined)delete metadata[BEACONS];else metadata[BEACONS]=previous;throw e;}
  if(same(job.scope,scope(context())))refreshTheme();
}
function discard(){
 pending=null;$('review-warning').hidden=true;$('review-warning').textContent='';
 $('summary').textContent='';$('drafts').replaceChildren();$('save').disabled=true;
}
let lifeError='',lifeBusy=false;
function refreshLife(ctx,sc){
  const deck=sc&&readLife(ctx);
  const ready=sc&&messengerEnabled(ctx)&&ctx.chatMetadata&&typeof ctx.saveMetadata==='function';
  const unavailable=!ready||generating()||busy||pending;
  const stored=sc&&ctx.chatMetadata?.[LIFE_KEY];
  const auto=autoState(ctx,deck);
  $('life-night').checked=!!ctx.extensionSettings?.nocturne_suite?.life?.[chatIdentity(ctx)]?.night;
  $('life-night').disabled=!ready;
  $('life-auto').checked=auto.on;
  $('life-auto').disabled=!auto.on&&(!ready||typeof ctx.generateRaw!=='function'||busy);
  const next=auto.due>Date.now()?'Не раньше '+new Date(auto.due).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+'.':'При первой паузе в открытом чате.';
  $('life-next').textContent=auto.on?(auto.failed&&!lifeBusy?'Последняя попытка не завершилась. ':'')+next:'Можно оставить текущий набор без ограничения по времени.';
  $('life-create').textContent=lifeBusy?'Подожди…':deck?'Заменить мотивы':'Создать мотивы';
  $('life-create').disabled=!!unavailable||typeof ctx.generateRaw!=='function';
  $('life-remove').hidden=!stored;
  $('life-remove').disabled=!!unavailable;
  $('life-state').textContent=lifeError||(!ready?'Нужен личный чат с Nocturne и мессенджером.':deck?'Набор от '+new Date(deck.created).toLocaleDateString('ru')+' · предложено модели '+offeredCount(ctx,deck)+' из '+deck.motives.length:'Без набора используются темы переписки.');
  const preview=$('life-preview');
  preview.hidden=!deck;
  if(!deck)preview.open=false;
  const text=deck?deck.motives.map(item=>kinds[item.kind]+'\n'+item.want+' '+item.tension).join('\n\n'):'';
  if($('life-text').textContent!==text)$('life-text').textContent=text;
}
async function editLife(remove){
  const c=context(),sc=scope(c);
  if(!sc||!messengerEnabled(c)||busy||pending||generating())return;
  if(remove&&!confirm('Убрать мотивы из этого чата? Переписка останется.'))return;
  if(!remove&&readLife(c)&&!confirm('Заменить мотивы одним платным запросом? Прежний набор будет заменён только после успешного ответа.'))return;
  busy=lifeBusy=true;lifeError='';$('life-preview').open=false;refresh();
  try{if(remove)setAuto(c,false);await changeLife(context,remove);}
  catch(e){if(same(sc,scope(context())))lifeError=e.message;}
  finally{busy=lifeBusy=false;refresh();}
}
// The interval is only a local eligibility check. Never initiate a chat turn.
async function autoCheck(){
 const c=context(),sc=scope(c);
 if(!sc||!messengerEnabled(c)||document.hidden||busy||pending||generating())return;
 const state=autoState(c);
 if(!state.on||state.due>Date.now())return;
 const idle=()=>same(sc,scope(context()))&&!document.hidden&&!pending&&!generating()&&
  context().onlineStatus!=='no_connection'&&navigator.onLine!==false&&!document.getElementById('send_textarea')?.value?.trim();
 if(!idle())return;
 busy=lifeBusy=true;lifeError='';
 try{refresh();await renewIfDue(context,idle);}
 catch(e){if(same(sc,scope(context())))lifeError=e.message;}
 finally{busy=lifeBusy=false;refresh();}
}
function refresh(){
  if(!panel)return;
  const ctx=context(),sc=scope(ctx);
  refreshLife(ctx,sc);
  const plan=sc?(pending||selection(ctx)):null,mark=sc&&marks(ctx).at(-1);
  const count=plan?.rows.length||0;
  $('scope').textContent=sc?(config(ctx).books[sc.avatar]||'Лорбук появится при первом сохранении'):'Нет активного чата';
  $('beacon').textContent=mark?'Маячок №'+mark.number+' · '+labelDate(ctx,mark.anchors?.[0]?.date):'Разбор переписки';
  $('count').textContent=!sc?'Память недоступна':!count?(mark||plan.mode==='legacy'?'Всё разобрано':'Жду сообщений'):countLabel(count);
  const issue=!sc?'Включи Nocturne в личном чате с Chat Completion.':
   !ctx.chatMetadata||typeof ctx.saveMetadata!=='function'?'Нельзя сохранить маячок в этом чате.':
   !count?'Здесь появятся новые сообщения.':
   !plan.rows.some(r=>r.role==='user')?'Жду твоего первого сообщения после отметки.':'';
  const hints={first:'Первый сбор охватывает до 50 последних сообщений. Дальше берём только новые.',
   legacy:'Продолжим с последней сохранённой позиции.',next:'Только новые сообщения после маячка.',
   adjusted:'История изменилась. Начнём с ближайшей целой отметки, возможны повторы.',
   date:'Граница восстановлена по времени маячка. Сообщения с совпадающим временем включены.',
   lost:'Границу восстановить не удалось. Доступна вся переписка, возможны повторы.'};
  const calls=plan?.groups.length;
  $('progress').textContent=pending?'Разбор готов. Проверь воспоминания.':issue||hints[plan.mode];
  $('recent-info').textContent=issue||pending?'':(calls===1?'Один платный запрос':'Платных запросов · '+calls)+' к модели. Записи проверишь перед сохранением.';
  $('recent').hidden=!!pending;
  $('recent').disabled=!!issue||busy||generating();
  $('recent').textContent=busy?'Подожди…':generating()?'Идёт ответ…':'Собрать воспоминания';
  $('save').disabled=busy||generating()||!pending||!same(pending.scope,sc);
  $('book').disabled=busy||!sc||!!pending;
  $('discard').disabled=busy||!pending;
  $('save').hidden=$('discard').hidden=!pending;
  $('save').textContent=$('drafts').children.length?'Сохранить выбранное':'Завершить без записей';
  $('reload').disabled=busy||!sc;
}
function validateScope(sc){if(!same(sc,scope(context())))throw Error('Чат изменился. Повтори анализ в нужном чате.');}
async function readBook(ctx,name){
  const data=await verifiedRead(ctx,name);
  if(!data?.entries||typeof data.entries!=='object'||Array.isArray(data.entries))throw Error('Не удалось прочитать лорбук. Запись отменена.');
  return data;
}
function assertJob(job){
 validateScope(job.scope);
 const ctx=context(),all=allRows(ctx);
 if((marks(ctx).at(-1)?.number||0)!==job.previous)throw Error('Маячок уже изменился.');
 if(job.rows.some((r,i)=>JSON.stringify(r)!==JSON.stringify(all[job.start+i])))throw Error('Сообщения изменились. Отмени черновик и повтори разбор.');
}
async function analyze(){
 const ctx=context(),sc=scope(ctx);
 if(!sc||busy||generating()||pending||!ctx.chatMetadata||typeof ctx.saveMetadata!=='function')return;
 const s=config(ctx),job={scope:sc,...selection(ctx),book:s.books[sc.avatar]};
 if(!job.rows.some(r=>r.role==='user'))return;
 const total=job.groups.length;
 if(total>1&&!confirm('После отметки сообщений — '+job.rows.length+'. Для разбора потребуется платных запросов — '+total+'. Продолжить?'))return;
 discard();busy=true;refresh();status('Подготавливаю разбор…');
 try{
  const data=job.book?await readBook(ctx,job.book):{entries:{}};
  job.snapshots=Object.fromEntries(Object.entries(data.entries).map(([uid,e])=>[uid,snapshotEntry(e)]));
  const existing=analyzerMemories(data.entries);
  if(JSON.stringify(existing).length>180000)throw Error('Лорбук слишком большой для полного сравнения.');
  const systemPrompt=s.prompt+'\n\n'+QUALITY_RULES+'\n\n'+OUTPUT_RULES+
   '\nВ этот же объект добавь поле "summary" со сводкой сообщений на русском (2–4 предложения), даже если оба массива пусты. Используй только переданные сообщения, без секретов, платёжных данных и предположений. Не включай сводку в записи памяти.';
  const summaries=[],all=[];
  for(const [i,rows] of job.groups.entries()){
   assertJob(job);
   status(total===1?'Собираю воспоминания…':'Разбираю переписку · '+(i+1)+' из '+total);
   const raw=await ctx.generateRaw({systemPrompt,prompt:JSON.stringify({messages:rows,existing_memories:existing}),responseLength:3000,trimNames:false,prefill:''});
   assertJob(job);
   const result=parseReview(raw,rows);
   if(result.summary)summaries.push(result.summary);
   $('summary').textContent=summaries.join('\n\n');
   if(result.warning){
    $('review-warning').textContent=result.warning;$('review-warning').hidden=false;
    status('Не удалось проверить карточки. Маячок остался на месте.');return;
   }
   all.push(...result.records);
  }
  const records=filterRecords(all,data.entries,blocked(ctx,sc));
  if(!records.length){
   await advance(job);validateScope(sc);
   status('Новых воспоминаний нет. Маячок №'+job.number+' установлен.');return;
  }
  pending=job;showDrafts(records);
  status('Лишнее можно убрать. После сохранения появится маячок №'+job.number+'.');
 }catch(e){if(same(sc,scope(context())))status('Разбор остановлен. '+e.message);}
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
    const records=reviewDrafts(readDrafts(),job.groups);
    const n=records.length?await commitRecords(job,records):0;
    await advance(job);validateScope(job.scope);const summary=$('summary').textContent;discard();$('summary').textContent=summary;status(n?'Сохранено записей · '+n:'Маячок установлен без новых записей.');await loadArchive();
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
    card.append(type,title,content,keys,button('Убрать из черновика',()=>{if(!busy){card.remove();refresh();}}));
    card.read=()=>({...m,title:title.value,content:content.value,keywords:keys.value.split(',').map(k=>k.trim()).filter(Boolean)});
    card.original=m;
    const hint=document.createElement('small');hint.setAttribute?.('data-draft-lock','');
    hint.textContent='Изменённая вручную запись будет защищена.';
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
export function initMemory(){
  const parent=document.querySelector('#nocturne-suite-settings .inline-drawer-content');if(!parent||document.getElementById('nocturne-memory-alpha'))return;
  panel=document.createElement('section');panel.id='nocturne-memory-alpha';
  panel.innerHTML=`<div class="noc-memory-top"><small data-nm="beacon"></small><h3 data-nm="count"></h3><small data-nm="progress"></small></div>
  <button type="button" class="menu_button" data-nm="recent">Собрать воспоминания</button>
  <small data-nm="recent-info"></small>
  <p data-nm="summary" style="white-space:pre-wrap;overflow-wrap:anywhere" aria-live="polite"></p>
  <small data-nm="review-warning" data-state="warning" hidden role="alert"></small>
  <p data-nm="status" role="status"></p>
  <div data-nm="drafts"></div>
  <button type="button" class="menu_button" data-nm="save" disabled>Сохранить выбранные воспоминания</button><button type="button" class="menu_button" data-nm="discard" disabled>Отменить черновик</button>
  <details><summary>За кадром</summary>
  <p>Интересы, желания и поводы для разговора. Когда отдаёшь персонажу выбор темы, у него есть запас идей. Счётчик показывает, сколько разных мотивов видела модель в выбранных вариантах. Она может их пропустить.</p>
  <small>Один платный запрос к активной модели по имени, описанию и характеру из карточки. Переписку в этот запрос Nocturne не добавляет. Набор хранится в метаданных чата и входит в экспорт.</small>
  <p><small data-nm="life-state" role="status"></small></p>
  <button type="button" class="menu_button" data-nm="life-create">Создать мотивы</button>
  <label class="checkbox_label"><span>Обновлять раз в 48 часов</span><input type="checkbox" data-nm="life-auto"></label>
  <small>Один платный запрос к активной модели в этом браузере, когда чат открыт и свободен. <span data-nm="life-next"></span></small>
  <label class="checkbox_label"><span>Ночной ритм персонажа</span><input type="checkbox" data-nm="life-night"></label>
  <small>Вечером день начинается, утром подходит к концу. Свободный распорядок по часам устройства. Без дополнительных запросов.</small>
  <details data-nm="life-preview" hidden><summary>Показать мотивы · спойлеры</summary><p data-nm="life-text" style="white-space:pre-line;overflow-wrap:anywhere"></p></details>
  <button type="button" class="menu_button" data-nm="life-remove" hidden>Убрать мотивы</button></details>
  <details><summary>Сохранённые воспоминания</summary><small data-nm="scope"></small>
  <label>Лорбук памяти <select data-nm="book" class="text_pole"></select></label>
  <button type="button" class="menu_button" data-nm="reload">Обновить список и записи</button>
  <p data-nm="archive-status"></p><input data-nm="search" class="text_pole" placeholder="Поиск воспоминаний">
  <div data-nm="archive"></div></details>
  <small>Лорбук общий для разрешённых чатов персонажа. Маячки у каждого чата свои. Модель сравнивает переписку со включёнными записями.</small>
  <details><summary>Промпт анализатора</summary><textarea data-nm="prompt" class="text_pole" rows="8"></textarea><button type="button" class="menu_button" data-nm="reset">Сбросить промпт</button></details>
`;
  const dlg=document.createElement('dialog');dlg.id='nocturne-dashboard';
  dlg.innerHTML='<header><b><i class="fa-solid fa-moon"></i> Nocturne Suite</b><button type="button" class="menu_button" data-close aria-label="Закрыть">✕</button></header><div class="noc-dashboard-body"></div>';
  const scopeBar=document.createElement('div');scopeBar.className='noc-scope-bar';scopeBar.innerHTML='<label class="checkbox_label"><span>Включить Nocturne в этом чате</span><input type="checkbox" data-noc-chat></label><label class="checkbox_label"><span>Общий выключатель</span><input type="checkbox" data-noc-global></label><small data-noc-scope-state></small>';dlg.querySelector('header').after(scopeBar);
  const localSwitch=scopeBar.querySelector('[data-noc-chat]'),globalSwitch=scopeBar.querySelector('[data-noc-global]');
  function refreshScopeUI(){const c=context();localSwitch.checked=chatAllowed(c);localSwitch.disabled=!chatIdentity(c);globalSwitch.checked=globallyEnabled(c);scopeBar.querySelector('[data-noc-scope-state]').textContent=suiteActive(c)?'Активен только в разрешённых чатах.':'Пауза: память и контекст не передаются.';const label=document.querySelector('#nocturne-wand span');if(label)label.textContent='Nocturne Suite · '+(suiteActive(c)?'вкл':'выкл');}
  function changed(){window.dispatchEvent(new Event('nocturne:scope-changed'));refreshScopeUI();}
  localSwitch.onchange=()=>{setChatAllowed(context(),localSwitch.checked);changed();};globalSwitch.onchange=()=>{setGlobalEnabled(context(),globalSwitch.checked);changed();};
  const body=dlg.querySelector('.noc-dashboard-body');body.append(panel);document.body.append(dlg);
  dlg.querySelector('[data-close]').onclick=()=>dlg.close();
  const open=()=>{if(!dlg.open){body.scrollTop=0;dlg.showModal();}window.dispatchEvent(new Event('nocturne:clock'));refreshScopeUI();refresh();loadArchive();refreshCalendar();refreshTheme();};
  const timePanel=document.getElementById('nocturne-suite-settings');
  const launch=document.createElement('button');launch.type='button';launch.className='menu_button';launch.textContent='Открыть Nocturne Suite';launch.onclick=open;timePanel.before(launch);
  const nav=document.createElement('nav');nav.className='noc-dashboard-nav';
  const memTab=button('Память',()=>selectTab('memory')),timeTab=button('Время',()=>selectTab('time'));
  const calTab=button('Календарь',()=>selectTab('calendar'));
  const themeTab=button('Оформление',()=>selectTab('theme'));
  nav.append(memTab,timeTab,calTab,themeTab);body.before(nav);
  body.append(timePanel);
  const calPanel=mountCalendar(body),themePanel=mountTheme(body);mountStickers();
  function selectTab(tab){body.scrollTop=0;if(tab==='time')window.dispatchEvent(new Event('nocturne:clock'));for(const [key,view,btn] of [['memory',panel,memTab],['time',timePanel,timeTab],['calendar',calPanel,calTab],['theme',themePanel,themeTab]]){view.hidden=tab!==key;btn.setAttribute('aria-pressed',String(tab===key));}if(tab==='time')window.dispatchEvent(new Event('nocturne:clock'));if(tab==='calendar')refreshCalendar();if(tab==='theme')refreshTheme();}
  selectTab('memory');
  const mountWand=()=>{const menu=document.querySelector('#extensionsMenu');if(!menu||document.getElementById('nocturne-wand'))return;const item=document.createElement('div');item.id='nocturne-wand';item.className='list-group-item flex-container flexGap5 interactable';item.tabIndex=0;item.setAttribute('role','button');item.innerHTML='<div class="fa-solid fa-moon extensionsMenuExtensionButton" aria-hidden="true"></div><span>Nocturne Suite</span>';item.addEventListener('click',open);item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});menu.append(item);refreshScopeUI();};
  mountWand();const ctx0=context();if(ctx0.eventTypes.APP_READY)ctx0.eventSource.on(ctx0.eventTypes.APP_READY,mountWand);
  $('life-night').onchange=e=>{setNight(context(),e.target.checked);refresh();};
  $('life-auto').onchange=e=>{
   const value=e.target.checked;
   if(value&&!confirm('Разрешить для этого чата один платный запрос к активной модели каждые 48 часов? Если набора нет или ему уже два дня, первая попытка будет при ближайшей паузе. Пропущенные обновления не накапливаются.')){refresh();return;}
   lifeError='';
   try{setAuto(context(),value);}catch(e){lifeError=e.message;}
   refresh();
   if(value)setTimeout(autoCheck,5000);
  };
  $('life-create').onclick=()=>editLife(false);
  $('life-remove').onclick=()=>editLife(true);
  $('recent').onclick=analyze;
  $('reload').onclick=loadArchive;$('search').oninput=renderArchive;$('discard').onclick=()=>{discard();status('Черновик отменён. Отсчёт не изменился.');refresh();};
  $('book').onchange=async()=>{const ctx=context(),sc=scope(ctx);if(!sc||busy||pending)return;const name=$('book').value;if(name)config(ctx).books[sc.avatar]=name;else delete config(ctx).books[sc.avatar];ctx.saveSettingsDebounced();await loadArchive();};
  $('prompt').value=config(context()).prompt;
  $('prompt').addEventListener('change',()=>{const ctx=context();config(ctx).prompt=$('prompt').value;ctx.saveSettingsDebounced();});
  $('reset').addEventListener('click',()=>{const ctx=context();config(ctx).prompt=DEFAULT_PROMPT;$('prompt').value=DEFAULT_PROMPT;ctx.saveSettingsDebounced();});
  $('save').addEventListener('click',save);
  const ctx=context(),on=(key,fn)=>{if(ctx.eventTypes[key])ctx.eventSource.on(ctx.eventTypes[key],fn);};
  window.addEventListener('nocturne:scope-changed',()=>{loadSeq++;discard();savedEntries=[];renderArchive();status(suiteActive(context())?'Nocturne включён.':'Nocturne приостановлен.');refresh();refreshScopeUI();if(dlg.open&&suiteActive(context()))loadArchive();});
  on('CHAT_CHANGED',()=>{lifeError='';$('life-preview').open=false;refreshScopeUI();discard();savedEntries=[];renderArchive();status('');refresh();if(dlg.open)loadArchive();});
  on('MAIN_API_CHANGED',()=>{lifeError='';discard();status('');refresh();});
  // Read ST's live state rather than latching GENERATION_STARTED (also emitted on dry runs).
  const whenIdle=()=>setTimeout(autoCheck,10000);
  on('CHAT_CHANGED',whenIdle);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)whenIdle();});
  setInterval(autoCheck,60000);
  whenIdle();
  const deferRefresh=()=>{refresh();setTimeout(refresh,100);};
  for(const event of ['GENERATION_STARTED','GENERATION_AFTER_COMMANDS','GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_SENT','MESSAGE_RECEIVED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_EDITED','CHARACTER_SELECTED','CHATCOMPLETION_SOURCE_CHANGED'])on(event,deferRefresh);
  if(document.body)new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-generating']});

  panel.addEventListener('pointerenter',refresh);
  refreshScopeUI();refresh();
}
