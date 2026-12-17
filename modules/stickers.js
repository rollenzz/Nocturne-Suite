import {CATALOG,tag,matchFile,splitMarkers,buildStickerPrompt,imageKind} from './sticker-core.js';
const KEY='nocturne_suite_stickers', DB='nocturne_stickers_v1', STORE='images', MAX=4*1024*1024;
const ctx=()=>globalThis.SillyTavern.getContext();
const avatar=c=>!c.groupId&&c.characterId!=null?c.characters?.[c.characterId]?.avatar:null;
const config=c=>{const r=c.extensionSettings;r.nocturne_suite??={};const s=r.nocturne_suite.stickers??={};s.enabled??={};return s;};
const active=c=>!!avatar(c)&&c.mainApi==='openai'&&config(c).enabled[avatar(c)]===true;
const urls=new Map(), ids=()=>new Set(urls.keys()), catalog=new Map(CATALOG.map(x=>[x.id,x]));
let root=null, initialized=false, loading=null, observer=null, raf=0, launcher=null, picker=null, ioBusy=false;
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Хранилище заблокировано другой вкладкой.'));});}
async function store(mode,fn){const db=await openDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode);let req;try{req=fn(tx.objectStore(STORE));}catch(e){reject(e);return;}tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error||req.error);tx.onabort=()=>reject(tx.error||Error('Хранилище прервано'));});}finally{db.close();}}
function setURL(id,blob){if(urls.has(id))URL.revokeObjectURL(urls.get(id));urls.set(id,URL.createObjectURL(blob));}
async function loadAssets(){
 if(loading)return loading;
 loading=(async()=>{const db=await openDB();try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).openCursor();req.onsuccess=()=>{const c=req.result;if(c){if(catalog.has(c.key)&&c.value instanceof Blob)setURL(c.key,c.value);c.continue();}};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}})();
 try{await loading;}catch(e){loading=null;throw e;}
}
export function clearStickers(c=ctx()){if(c.extensionPrompts)delete c.extensionPrompts[KEY];}
export async function applyStickers(c,type){
 clearStickers(c);if(!active(c)||!['normal','regenerate','swipe','continue'].includes(type||'normal'))return;
 const id=avatar(c),chatId=c.chatId??c.getCurrentChatId?.();await loadAssets();const live=ctx();if(avatar(live)!==id||(live.chatId??live.getCurrentChatId?.())!==chatId||!active(live))return;
 const p=buildStickerPrompt(ids());if(p)live.setExtensionPrompt(KEY,p,1,0,false,0);
}
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,fn)=>{const b=make('button',text,'menu_button');b.type='button';b.onclick=fn;return b;};
const $=k=>root.querySelector('[data-nst="'+k+'"]');
const status=t=>{if(root)$('status').textContent=t;};
const WIKI='https://loveanddeepspace.wiki.gg';
function img(id){const el=make('img');el.src=urls.get(id);el.alt=catalog.get(id).name;el.title=catalog.get(id).meaning;el.draggable=false;return el;}
function renderChat(){
 const chat=document.querySelector('#chat');if(!chat)return;
 const allowed=active(ctx());
 for(const node of chat.querySelectorAll('.noc-sticker-render')){
  if(!allowed||!urls.has(node.dataset.sticker)||node.querySelector('img')?.src!==urls.get(node.dataset.sticker))node.replaceWith(document.createTextNode(tag(node.dataset.sticker)));
 }
 if(!allowed||!urls.size)return;
 const available=ids();
 for(const box of chat.querySelectorAll('.mes_text')){
  if(!box.textContent.includes('[STICKER:'))continue;
  const walker=document.createTreeWalker(box,NodeFilter.SHOW_TEXT), nodes=[];
  while(walker.nextNode()){const n=walker.currentNode;if(n.parentElement?.closest('code,pre,textarea,a,.noc-sticker-render,.mes_reasoning'))continue;if(n.data.includes('[STICKER:'))nodes.push(n);}
  for(const n of nodes){const parts=splitMarkers(n.data,available);if(!parts.some(x=>x.id))continue;const f=document.createDocumentFragment();for(const part of parts){if(part.id){const wrap=make('span',null,'noc-sticker-render');wrap.dataset.sticker=part.id;wrap.append(img(part.id));f.append(wrap);}else f.append(document.createTextNode(part.text));}n.replaceWith(f);}
 }
}
function queueRender(){if(raf)return;raf=requestAnimationFrame(()=>{raf=0;renderChat();});}
function insert(id,close){if(!active(ctx())||!urls.has(id)){status('Включи стикеры для текущей карточки в настройках набора.');$('setup').open=true;return;}const input=document.querySelector('#send_textarea');if(!input)return;const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;const prefix=start>0&&!/\s/.test(input.value[start-1])?' ':'';input.setRangeText(prefix+tag(id),start,end,'end');input.dispatchEvent(new Event('input',{bubbles:true}));if(close)close();input.focus();}
function makeGrid(target,forPicker=false){
 target.replaceChildren();for(const x of CATALOG){if(forPicker&&!urls.has(x.id))continue;
 const card=make('div',null,'noc-sticker-card');
 if(urls.has(x.id)){const b=make('button',null,'noc-sticker-preview');b.type='button';b.title=x.name;b.append(img(x.id));b.onclick=()=>insert(x.id,()=>{if(picker?.open)picker.close();const dlg=document.getElementById('nocturne-dashboard');if(dlg?.open)dlg.close();});card.append(b);}
 else card.append(make('div','—','noc-sticker-placeholder'));
 card.append(make('small',x.name));
 if(!forPicker){card.append(make('small',x.meaning));const upload=make('input');upload.type='file';upload.accept='image/gif,image/webp,image/png';upload.hidden=true;upload.onchange=()=>{if(upload.files[0])void importFiles([upload.files[0]],x.id);};card.append(upload,button(urls.has(x.id)?'Заменить':'Добавить',()=>upload.click()));if(urls.has(x.id))card.append(button('Удалить',async()=>{if(ioBusy||!confirm('Удалить файл этого стикера с устройства?'))return;ioBusy=true;try{await store('readwrite',s=>s.delete(x.id));URL.revokeObjectURL(urls.get(x.id));urls.delete(x.id);refreshStickers();}catch(e){status(e.message);}finally{ioBusy=false;}}));}
 target.append(card);
 }
}
async function importFiles(files,forced){
 if(ioBusy)return;ioBusy=true;let ok=0;const errors=[];
 try{for(const file of files){try{const id=forced||matchFile(file.name);if(!id||!catalog.has(id))throw Error('имя не распознано');if(file.size<8||file.size>MAX)throw Error('размер не более 4 МБ');const kind=imageKind(new Uint8Array(await file.slice(0,12).arrayBuffer()));if(!kind)throw Error('только GIF/WebP/PNG');const blob=new Blob([file],{type:kind});await store('readwrite',s=>s.put(blob,id));setURL(id,blob);ok++;}catch(e){errors.push(file.name+': '+e.message);}}}
 finally{ioBusy=false;refreshStickers();status('Загружено: '+ok+(errors.length?'. Не приняты: '+errors.join('; '):''));}
}
export function refreshStickers(){
 if(!root)return;
 const c=ctx(),id=avatar(c);$('enabled').checked=!!id&&config(c).enabled[id]===true;$('enabled').disabled=!id;
 $('count').textContent='На устройстве: '+urls.size+' / '+CATALOG.length;
 makeGrid($('grid'),true);if(launcher)launcher.hidden=!avatar(c)||c.mainApi!=='openai';queueRender();
}
async function wikiFetch(url){
 const u=new URL(url);if(u.protocol!=='https:'||!(u.hostname==='wiki.gg'||u.hostname.endsWith('.wiki.gg')))throw Error('Неожиданный адрес источника');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);let r;try{r=await fetch(u.href,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});}finally{clearTimeout(timeout);}
 if(!r.ok)throw Error('Wiki: HTTP '+r.status);return r;
}
async function downloadPack(){
 if(ioBusy)return;ioBusy=true;
 const b=$('download');b.disabled=true;$('bulk').disabled=true;const initialAvatar=avatar(ctx());let added=0;const errors=[];
 try{
  await loadAssets();
  const missing=CATALOG.filter(x=>!urls.has(x.id));
  if(!missing.length){status('Набор уже загружен.');return;}
  status('Получаю список оригинальных GIF…');
  // A single MediaWiki request discovers exact file names and original image URLs.
  const query=new URLSearchParams({action:'query',generator:'allimages',gaiprefix:'Grumpy Crow',gailimit:'100',prop:'imageinfo',iiprop:'url|mime|size',format:'json',formatversion:'2',origin:'*',maxlag:'5'});
  let response;
  for(const path of ['/api.php','/w/api.php']){
   try{response=await (await wikiFetch(WIKI+path+'?'+query)).json();if(response?.query?.pages)break;}catch(e){errors.push(e.message);}
  }
  if(!Array.isArray(response?.query?.pages))throw Error('Wiki не вернула список файлов. Возможно, браузер блокирует межсайтовую загрузку.');
  const files=new Map();
  for(const p of response.query.pages){const info=p.imageinfo?.[0];if(!/\.gif$/i.test(p.title)||!info?.url||info.mime!=='image/gif')continue;const id=matchFile(p.title);if(id)files.set(id,info);}
  errors.length=0;
  for(const x of missing){
   const f=files.get(x.id);if(!f){errors.push(x.name+': GIF не найден');continue;}
   try{
    if(f.size>MAX)throw Error('файл слишком большой');
    status('Загружаю '+x.name+' · '+added+'/'+missing.length);
    const r=await wikiFetch(f.url),blob=await r.blob();
    if(blob.size>MAX||imageKind(new Uint8Array(await blob.slice(0,12).arrayBuffer()))!=='image/gif')throw Error('получен не GIF');
    const gif=new Blob([blob],{type:'image/gif'});await store('readwrite',s=>s.put(gif,x.id));setURL(x.id,gif);added++;
   }catch(e){errors.push(x.name+': '+e.message);if(e instanceof TypeError||e.name==='TimeoutError'||e.name==='AbortError')break;}
   await new Promise(resolve=>setTimeout(resolve,300));
  }
  status('Добавлено: '+added+'. '+(errors.length?'Не удалось: '+errors.join('; ')+'. Можно импортировать файлы пакетом.':'Готово.'));
 }catch(e){status(e.message+' Можно использовать пакетный импорт.');}
 finally{ioBusy=false;b.disabled=false;$('bulk').disabled=false;const live=ctx();if(added&&avatar(live)===initialAvatar&&initialAvatar&&config(live).enabled[initialAvatar]===undefined){config(live).enabled[initialAvatar]=true;live.saveSettingsDebounced();}refreshStickers();}
}
function mountComposer(){
 const input=document.querySelector('#send_textarea');if(!input)return;
 const existing=document.getElementById('noc-sticker-launcher');
 if(!existing){launcher=make('button',null,'noc-sticker-launcher');launcher.type='button';launcher.id='noc-sticker-launcher';launcher.title='Стикеры Nocturne';launcher.setAttribute('aria-label','Стикеры Nocturne');launcher.append(make('i',null,'fa-solid fa-face-smile'));input.before(launcher);}
 else launcher=existing;
 if(!picker){
  picker=make('dialog',null,'noc-sticker-picker');picker.id='noc-sticker-picker';
  const head=make('header');head.append(make('b','Grumpy Crow'),button('Закрыть',()=>picker.close()));picker.append(head);
  root=make('section');root.innerHTML='<div class="noc-sticker-grid" data-nst="grid"></div><p data-nst="count"></p><p role="status" data-nst="status"></p><details data-nst="setup"><summary>Настройка набора</summary><label class="checkbox_label"><input type="checkbox" data-nst="enabled"> Использовать для текущей карточки</label><button type="button" class="menu_button" data-nst="download">Загрузить оригиналы с Wiki</button><small>Однократная загрузка с Wiki. Файлы сохраняются только в этом браузере. <a href="https://loveanddeepspace.wiki.gg/wiki/Animated_Emojis#Grumpy_Crow" target="_blank" rel="noopener noreferrer">Источник</a></small><input type="file" multiple accept="image/gif,image/webp,image/png" data-nst="files" hidden><button type="button" class="menu_button" data-nst="bulk">Импортировать файлы пакетом</button></details>';
  picker.append(root);document.body.append(picker);
  $('enabled').onchange=()=>{const c=ctx(),id=avatar(c);if(id){config(c).enabled[id]=$('enabled').checked;c.saveSettingsDebounced();clearStickers(c);refreshStickers();}};
  $('download').onclick=downloadPack;$('bulk').onclick=()=>$('files').click();$('files').onchange=()=>{const files=Array.from($('files').files);$('files').value='';void importFiles(files);};
 }
 launcher.onclick=()=>{refreshStickers();$('setup').open=!urls.size||!active(ctx());if(!picker.open)picker.showModal();};
}
export function mountStickers(){
 mountComposer();
 if(!initialized){initialized=true;const chat=document.querySelector('#chat');if(chat){observer=new MutationObserver(queueRender);observer.observe(chat,{childList:true,subtree:true,characterData:true});}
 const c=ctx();for(const name of ['CHAT_CHANGED','MAIN_API_CHANGED','APP_READY'])if(c.eventTypes[name])c.eventSource.on(c.eventTypes[name],()=>{mountComposer();refreshStickers();});
 for(const name of ['CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','MESSAGE_UPDATED','MESSAGE_SWIPED'])if(c.eventTypes[name])c.eventSource.on(c.eventTypes[name],queueRender);
 }
 refreshStickers();loadAssets().then(refreshStickers).catch(e=>status('Хранилище недоступно: '+e.message));
}
