import {bindPortrait,photoStatus} from './photos.js';
import {BEACONS,collectMessages,locateBeacon} from './memory-core.js';
import {emojis,quickEmoji,displayEmoji} from './messenger-core.js';
import {renderMessenger,deferTools} from './messenger.js';
import {suiteActive} from './scope.js';
import {mountMusic} from './music.js';
import {parseTimestamp,localParts} from './time.js';
// Presentation only: never alters a saved message or an API request.
const ctx=()=>globalThis.SillyTavern.getContext();
export const DEFAULT_THEME={enabled:true,messenger:true,photos:false,quickEmoji:emojis[0],avatars:false,animations:true,timestamps:true,userColor:'#551616',characterColor:'#303033',background:'#141416'};
function config(c=ctx()){
 const root=c.extensionSettings;root.nocturne_suite??={};root.nocturne_suite.theme??={cards:{}};
 root.nocturne_suite.theme.cards??={};
 return root.nocturne_suite.theme;
}
function current(c=ctx()){
 const card=!c.groupId&&c.characterId!=null?c.characters?.[c.characterId]:null;
 if(!card?.avatar)return null;
 const root=config(c),bound=c.extensionSettings.nocturne_suite.time?.characters?.includes(card.avatar);
 return {id:card.avatar,name:card.name,settings:{...DEFAULT_THEME,enabled:!!bound,...root.cards[card.avatar]}};
}
const color=(s,fallback)=>/^#[0-9a-f]{6}$/i.test(s)?s:fallback;
let root=null,chat=null,observer=null,seen=new WeakSet(),lastId=null,initialized=false;
let layoutFrame=0,composerObserver=null,observedComposer=null;
function setVar(row,key,value){if(row.style.getPropertyValue(key)!==value)row.style.setProperty(key,value);}
function scheduleLayout(){if(layoutFrame)return;layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;observe();syncThemeClasses();layoutSwipes();});}
export function messageTime(value,legacyParser){
 const ms=parseTimestamp(value,legacyParser);
 return ms===null?'':localParts(ms).time;
}
function renderTimestamps(){
 if(!chat)return;
 const c=ctx(),show=chat.classList.contains('noc-ios-timestamps');
 const beacons=show&&suiteActive(c)?c.chatMetadata?.[BEACONS]:null;
 const flags=new Map();
 if(beacons?.length){
  const messages=collectMessages(c.chat,Infinity);
  for(const mark of beacons){
   const hit=locateBeacon(messages,mark);
   if(hit?.exact)flags.set(messages[hit.index].id,mark.number);
  }
 }
 for(const row of rows(chat)){
  const block=row.querySelector(':scope > .mes_block'),bubble=block?.querySelector(':scope > .mes_text');
  if(!block||!bubble)continue;
  let label=row.querySelector(':scope > .noc-message-time') || block.querySelector(':scope > .noc-message-time');
  const id=Number(row.getAttribute('mesid'));
  const m=Number.isInteger(id)&&id>=0?c.chat?.[id]:null;
  const time=show&&m&&!m.is_system&&typeof m.is_user==='boolean'?messageTime(m.send_date,c.timestampToMoment):'';
  if(!time){if(label)label.remove();continue;}
  if(!label){label=document.createElement('span');label.className='noc-message-time';}
  if(label.textContent!==time)label.textContent=time;
  if(flags.has(id))label.dataset.beacon=String(flags.get(id));
  else if(label.dataset?.beacon)delete label.dataset.beacon;
  // Only our own timestamp moves. Tavern owns the swipe controls and their listeners.
  if(row.classList.contains('noc-swipe-docked')){
   if(label.parentElement!==row)row.append(label);
  }else if(label.previousElementSibling!==bubble)bubble.after(label);
 }
}
function generationVisible(){
 const stop=document.getElementById('mes_stop');
 return !!stop&&!stop.hidden&&getComputedStyle(stop).display!=='none'&&getComputedStyle(stop).visibility!=='hidden';
}
function watchComposer(){
 const next=document.getElementById('rightSendForm');if(next===observedComposer)return;
 composerObserver?.disconnect();observedComposer=next;
 if(next){composerObserver=new MutationObserver(scheduleLayout);composerObserver.observe(next,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden']});}
}
function layoutSwipes(){
 if(!chat)return;
 watchComposer();
 const active=chat.classList.contains('noc-ios'),generating=active&&generationVisible();
 const height=chat.scrollHeight;
 const atBottom=active&&chat.clientHeight>0&&height-chat.clientHeight-chat.scrollTop<=2;
 chat.classList.toggle('noc-generating',generating);
 const visible=el=>el&&!el.hidden&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none';
 for(const row of rows(chat)){
  const enabled=active&&!generating&&row.getAttribute('is_user')==='false'&&row.getAttribute('is_system')!=='true'&&!row.classList.contains('smallSysMes');
  const bubble=enabled&&row.querySelector(':scope > .mes_block > .mes_text');
  const left=bubble&&row.querySelector(':scope > .swipe_left'),right=bubble&&row.querySelector(':scope > .swipeRightBlock');
  const dock=!!(left&&right&&!bubble.querySelector('textarea,[contenteditable="true"]')&&visible(bubble)&&
   (visible(left)||(visible(right)&&(visible(right.querySelector('.swipe_right'))||visible(right.querySelector('.swipes-counter'))))));
  row.classList.toggle('noc-swipe-docked',dock);
 }
 renderTimestamps();
 renderMessenger(chat);
 // Allow the footer to grow at the bottom, without pulling a reader out of history.
 if(atBottom&&chat.scrollHeight>height)chat.scrollTop=chat.scrollHeight;
}
function toggleMessageTools(e){
 if(!chat?.classList.contains('noc-ios')||e.defaultPrevented||e.target.closest('a,button,input,textarea,select,summary,[contenteditable="true"]')||globalThis.getSelection?.()?.isCollapsed===false)return;
 const bubble=e.target.closest('.mes_text'),row=bubble?.closest('.mes[is_user]');
 if(!row||row.getAttribute('is_system')==='true')return;
 deferTools(bubble,()=>{
  const open=!row.classList.contains('noc-tools-open');
  for(const other of chat.querySelectorAll('.noc-tools-open'))other.classList.remove('noc-tools-open');
  row.classList.toggle('noc-tools-open',open);scheduleLayout();
 });
}
function rows(el){return [...el.querySelectorAll('.mes[mesid]')];}
function markExisting(){if(chat)for(const m of rows(chat))seen.add(m);}
function observe(){
 const next=document.querySelector('#chat');if(next===chat)return;
 observer?.disconnect();chat?.removeEventListener('click',toggleMessageTools);chat=next;seen=new WeakSet();markExisting();
 if(!chat)return;
 chat.addEventListener('click',toggleMessageTools);
 // Start in the insertion microtask, before first paint. Ignore streamed text,
 // swipe replacements and batches of older history.
 observer=new MutationObserver(records=>{
  scheduleLayout();
  if(!chat?.classList.contains('noc-ios-motion'))return;
  for(const record of records){
   if(record.type!=='childList'||record.target!==chat)continue;
   const added=[...record.addedNodes].filter(n=>n.matches?.('.mes[mesid]'));
   for(const m of added){
    if(seen.has(m))continue;
    seen.add(m);
    if(added.length!==1||m.parentElement!==chat||m.getAttribute('is_system')==='true'||m.classList.contains('smallSysMes'))continue;
    if(!m.classList.contains('last_mes')&&m!==chat.lastElementChild)continue;
    m.classList.add('noc-arriving');
    const finish=()=>m.classList.remove('noc-arriving');
    setTimeout(finish,550);
   }
  }
 });
 observer.observe(chat,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','style']});
}
// Reconcile presentation with saved settings; never save or overwrite settings here.
function syncThemeClasses(sc=current()){
 if(chat){
  const s=sc?.settings,active=!!s?.enabled&&suiteActive(ctx());
  chat.classList.toggle('noc-ios',active);
  chat.classList.toggle('noc-ios-avatars',active&&s.avatars);
  chat.classList.toggle('noc-ios-motion',active&&s.animations);
  chat.classList.toggle('noc-ios-timestamps',active&&s.timestamps);
  document.body.classList.toggle('noc-ios-active',active);
  for(const [key,value] of [['user',s?.userColor],['character',s?.characterColor],['background',s?.background]]){
   const fallback=DEFAULT_THEME[key==='background'?'background':key+'Color'];
   const resolved=color(value,fallback);setVar(chat,'--noc-'+key,resolved);
   if(key==='user'||key==='background')setVar(document.body,'--noc-composer-'+key,resolved);
  }
 }
 if(!chat)document.body.classList.remove('noc-ios-active');
 updateThemeStatus(sc);
}
function updateThemeStatus(sc=current()){
 const node=root?.querySelector('[data-theme-status]');if(!node)return;
 let message;
 if(!sc)message='Нет открытой личной карточки.';
 else if(!suiteActive(ctx()))message='Nocturne выключен для этого чата.';
 else if(!sc.settings.enabled)message='Режим мессенджера выключен для этой карточки.';
 else if(!chat?.classList.contains('noc-ios'))message='Ожидается контейнер переписки.';
 else if(getComputedStyle(chat).getPropertyValue('--noc-theme-loaded').trim()!=='1')message='Тема включена, но CSS ещё не загрузился. Обнови страницу.';
 else message='Оформление применено к текущей карточке.';
 if(node.textContent!==message)node.textContent=message;
}
// Re-fetch the existing stylesheet after OAuth without resetting card settings.
let sheetSequence=0;
function reloadThemeSheet(){
 const previous=document.getElementById('noc-theme-recovery');
 const link=document.createElement('link'),seq=++sheetSequence;
 const url=new URL('../style.css',import.meta.url);url.searchParams.set('noc-reload',String(Date.now()));
 link.rel='stylesheet';link.href=url.href;
 const node=root?.querySelector('[data-theme-status]');
 if(node)node.textContent='Повторная загрузка CSS…';
 link.onload=()=>{
  if(seq!==sheetSequence){link.remove();return;}
  previous?.remove();link.id='noc-theme-recovery';refreshTheme(true);
 };
 link.onerror=()=>{link.remove();if(seq===sheetSequence&&node)node.textContent='Не удалось загрузить CSS. Проверь доступность Tavern.';};
 document.head.append(link);
}
export function refreshTheme(reset=false){
 observe();const c=ctx(),sc=current(c);
 const id=sc?.id+'|'+(c.chatId??c.getCurrentChatId?.()??'');
 if(reset||id!==lastId){markExisting();lastId=id;for(const row of chat?.querySelectorAll('.noc-tools-open')||[])row.classList.remove('noc-tools-open');}
 syncThemeClasses(sc);
 scheduleLayout();
 if(root){
  photoStatus(root,c);
  root.querySelector('[data-theme-scope]').textContent=sc?'Карточка: '+sc.name:'Открой личный чат персонажа.';
  for(const input of root.querySelectorAll('[data-theme-key]')){
   input.disabled=!sc;const value=sc?.settings[input.dataset.themeKey]??DEFAULT_THEME[input.dataset.themeKey];
   if(input.type==='checkbox')input.checked=!!value;else if(input.dataset.themeKey==='quickEmoji')input.value=sc?quickEmoji(c):emojis[0];else input.value=color(value,DEFAULT_THEME[input.dataset.themeKey]);
  }
 }
}
export function mountTheme(parent){
 if(root)return root;
 root=document.createElement('section');root.id='nocturne-appearance';
 root.innerHTML=`<h3>Оформление</h3><small data-theme-scope></small>
 <div class="noc-settings-group">
 <label class="checkbox_label"><span>Режим мессенджера</span><input type="checkbox" data-theme-key="enabled"></label>
 <label class="checkbox_label"><span>Реакции и ответы</span><input type="checkbox" data-theme-key="messenger"></label>
 <label class="checkbox_label"><span>Двойной тап</span><select data-theme-key="quickEmoji">${emojis.map(e=>'<option value="'+e+'">'+displayEmoji(e)+'</option>').join('')}</select></label>
 <small>Удерживай сообщение для выбора реакции. Коротко потяни влево, чтобы ответить. Длинный свайп листает варианты. Реакции и цитаты передаются модели при следующем запросе.</small>
 <label class="checkbox_label"><span>Показывать аватарки</span><input type="checkbox" data-theme-key="avatars"></label>
 <label class="checkbox_label"><span>Анимации сообщений</span><input type="checkbox" data-theme-key="animations"></label>
 <label class="checkbox_label"><span>Время под сообщениями</span><input type="checkbox" data-theme-key="timestamps"></label>
 </div><h3>Фото в переписке</h3><div class="noc-settings-group">
 <label class="checkbox_label"><span>Может сам присылать фото</span><input type="checkbox" data-theme-key="photos"></label>
 <label>Портрет для селфи <input type="file" accept="image/*" data-photo-file></label>
 <label>Запросов в месяц для всех чатов <input type="number" min="0" max="999" step="1" data-photo-limit></label>
 <small data-photo-status role="status"></small>
 <button type="button" class="menu_button" data-photo-recover style="display:none">Получить фото из последнего ответа</button>
 </div><h3>Цвета</h3><div class="noc-settings-group noc-color-group">
 <label>Мои сообщения<input type="color" data-theme-key="userColor"></label>
 <label>Сообщения персонажа<input type="color" data-theme-key="characterColor"></label>
 <label>Фон переписки<input type="color" data-theme-key="background"></label></div>
 <small data-theme-status role="status"></small><button type="button" class="menu_button" data-theme-reapply>Применить оформление заново</button>
 <button type="button" class="menu_button" data-theme-reset>Восстановить цвета и оформление</button>
 <small>Настройки отдельны для каждой карточки. Отключение возвращает стандартный вид Tavern. Нажми на бабл, чтобы открыть редактирование и служебные действия. Старый экспериментальный Custom CSS необходимо удалить вручную.</small>`;
 parent.append(root);mountMusic(root);
 bindPortrait(root,ctx);
 for(const input of root.querySelectorAll('[data-theme-key]'))input.addEventListener('change',()=>{
  const c=ctx(),sc=current(c);if(!sc)return;
  config(c).cards[sc.id]={...sc.settings,[input.dataset.themeKey]:input.type==='checkbox'?input.checked:input.value};
  c.saveSettingsDebounced();refreshTheme(true);
 });
 root.querySelector('[data-theme-reapply]').onclick=()=>{refreshTheme(true);reloadThemeSheet();};
 root.querySelector('[data-theme-reset]').onclick=()=>{const c=ctx(),sc=current(c);if(!sc)return;config(c).cards[sc.id]={...DEFAULT_THEME};c.saveSettingsDebounced();refreshTheme(true);};
 refreshTheme(true);return root;
}
export function initTheme(){
 if(initialized)return;initialized=true;refreshTheme(true);
 const c=ctx();window.addEventListener('nocturne:spotify-return',()=>{refreshTheme(true);reloadThemeSheet();});window.addEventListener('nocturne:scope-changed',()=>refreshTheme(true));window.addEventListener('resize',scheduleLayout);window.addEventListener('pageshow',scheduleLayout);window.addEventListener('focus',scheduleLayout);document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleLayout();});document.fonts?.ready?.then(scheduleLayout);
 // Startup and OAuth return can finish before the selected card/chat is restored.
 for(const delay of [100,500,1500,3500,7000])setTimeout(scheduleLayout,delay);
 for(const event of ['MESSAGE_SWIPED','MESSAGE_UPDATED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED'])if(c.eventTypes[event])c.eventSource.on(c.eventTypes[event],scheduleLayout);
 for(const event of ['CHAT_CHANGED','APP_READY','CHARACTER_SELECTED'])if(c.eventTypes[event])c.eventSource.on(c.eventTypes[event],()=>refreshTheme(true));
}
