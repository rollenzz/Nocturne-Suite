// Presentation only: never alters a saved message or an API request.
const ctx=()=>globalThis.SillyTavern.getContext();
export const DEFAULT_THEME={enabled:true,avatars:false,animations:true,userColor:'#551616',characterColor:'#303033',background:'#141416'};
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
let root=null,chat=null,observer=null,seen=new WeakSet(),lastId=null,initialized=false,frame=0;
function rows(el){return [...el.querySelectorAll('.mes[mesid]')];}
function markExisting(){if(chat)for(const m of rows(chat))seen.add(m);}
function observe(){
 const next=document.querySelector('#chat');if(next===chat)return;
 observer?.disconnect();chat=next;seen=new WeakSet();markExisting();
 if(!chat)return;
 observer=new MutationObserver(()=>{
  if(frame)return;frame=requestAnimationFrame(()=>{
   frame=0;if(!chat)return;
   for(const m of rows(chat)){
    if(seen.has(m))continue;seen.add(m);
    if(!chat.classList.contains('noc-ios-motion')||m.getAttribute('is_system')==='true'||!m.classList.contains('last_mes'))continue;
    m.classList.add('noc-arriving');setTimeout(()=>m.classList.remove('noc-arriving'),350);
   }
  });
 });
 observer.observe(chat,{childList:true,subtree:true});
}
export function refreshTheme(reset=false){
 observe();const c=ctx(),sc=current(c);
 const id=sc?.id+'|'+(c.chatId??c.getCurrentChatId?.()??'');
 if(reset||id!==lastId){markExisting();lastId=id;}
 if(chat){
  const s=sc?.settings,active=!!s?.enabled;
  chat.classList.toggle('noc-ios',active);
  chat.classList.toggle('noc-ios-avatars',active&&s.avatars);
  chat.classList.toggle('noc-ios-motion',active&&s.animations);
  document.body.classList.toggle('noc-ios-active',active);
  for(const [key,value] of [['user',s?.userColor],['character',s?.characterColor],['background',s?.background]]){
   const fallback=DEFAULT_THEME[key==='background'?'background':key+'Color'];
   chat.style.setProperty('--noc-'+key,color(value,fallback));
  }
 }
 if(root){
  root.querySelector('[data-theme-scope]').textContent=sc?'Карточка: '+sc.name:'Открой личный чат персонажа.';
  for(const input of root.querySelectorAll('[data-theme-key]')){
   input.disabled=!sc;const value=sc?.settings[input.dataset.themeKey]??DEFAULT_THEME[input.dataset.themeKey];
   if(input.type==='checkbox')input.checked=!!value;else input.value=color(value,DEFAULT_THEME[input.dataset.themeKey]);
  }
 }
}
export function mountTheme(parent){
 if(root)return root;
 root=document.createElement('section');root.id='nocturne-appearance';
 root.innerHTML=`<h3>Оформление</h3><small data-theme-scope></small>
 <div class="noc-settings-group">
 <label class="checkbox_label"><span>Режим мессенджера</span><input type="checkbox" data-theme-key="enabled"></label>
 <label class="checkbox_label"><span>Показывать аватарки</span><input type="checkbox" data-theme-key="avatars"></label>
 <label class="checkbox_label"><span>Анимации сообщений</span><input type="checkbox" data-theme-key="animations"></label>
 </div><h3>Цвета</h3><div class="noc-settings-group noc-color-group">
 <label>Мои сообщения<input type="color" data-theme-key="userColor"></label>
 <label>Сообщения персонажа<input type="color" data-theme-key="characterColor"></label>
 <label>Фон переписки<input type="color" data-theme-key="background"></label></div>
 <button type="button" class="menu_button" data-theme-reset>Восстановить цвета и оформление</button>
 <small>Настройки отдельны для каждой карточки. Отключение возвращает стандартный вид Tavern. Старый экспериментальный Custom CSS необходимо удалить вручную.</small>`;
 parent.append(root);
 for(const input of root.querySelectorAll('[data-theme-key]'))input.addEventListener('change',()=>{
  const c=ctx(),sc=current(c);if(!sc)return;
  config(c).cards[sc.id]={...sc.settings,[input.dataset.themeKey]:input.type==='checkbox'?input.checked:input.value};
  c.saveSettingsDebounced();refreshTheme(true);
 });
 root.querySelector('[data-theme-reset]').onclick=()=>{const c=ctx(),sc=current(c);if(!sc)return;config(c).cards[sc.id]={...DEFAULT_THEME};c.saveSettingsDebounced();refreshTheme(true);};
 refreshTheme(true);return root;
}
export function initTheme(){
 if(initialized)return;initialized=true;refreshTheme(true);
 const c=ctx();
 for(const event of ['CHAT_CHANGED','APP_READY','CHARACTER_SELECTED'])if(c.eventTypes[event])c.eventSource.on(c.eventTypes[event],()=>refreshTheme(true));
}
