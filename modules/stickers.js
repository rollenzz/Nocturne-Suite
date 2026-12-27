import {suiteActive,scopeRevision} from './scope.js';
import {CATALOG,tag,splitMarkers,buildStickerPrompt,stickerPolicy,imageKind,matchFile} from './sticker-core.js';
import {readStickerZip} from './sticker-zip.js';
const KEY='nocturne_suite_stickers';
const PACK=new URL('../Grumpy_Crow_.zip',import.meta.url);
const ctx=()=>globalThis.SillyTavern.getContext();
const avatar=c=>!c.groupId&&c.characterId!=null?c.characters?.[c.characterId]?.avatar:null;
const active=c=>{
 const id=avatar(c),s=c.extensionSettings?.nocturne_suite;
 return suiteActive(c)&&!!id&&c.mainApi==='openai'&&(s?.time?.characters?.includes(id)||s?.stickers?.enabled?.[id]===true);
};
const catalog=new Map(CATALOG.map(x=>[x.id,x]));
const urls=new Map(),ids=()=>new Set(urls.keys());
let loading=null,error='',initialized=false,launcher=null,picker=null,grid=null,notice=null,observer=null,observedChat=null,raf=0;
function loadPack(retry=false){
 if(urls.size===CATALOG.length)return Promise.resolve(true);
 if(loading)return loading;
 if(error&&!retry)return Promise.resolve(false);
 error='';
 loading=(async()=>{
  const next=new Map();
  try{
   const r=await fetch(PACK,{cache:'no-cache',credentials:'same-origin'});
   if(!r.ok)throw Error('Архив стикеров недоступен: HTTP '+r.status+' ('+PACK.pathname+').');
   const files=await readStickerZip(await r.arrayBuffer(),matchFile,CATALOG.map(x=>x.id));
   for(const [id,bytes] of files){
    if(imageKind(bytes)!=='image/gif')throw Error('Неверный GIF: '+id);
    next.set(id,URL.createObjectURL(new Blob([bytes],{type:'image/gif'})));
   }
   for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();
   for(const [id,u] of next)urls.set(id,u);
   return true;
  }catch(e){for(const u of next.values())URL.revokeObjectURL(u);error=e?.message||String(e);return false;}
 })().finally(()=>{loading=null;refreshStickers();});
 return loading;
}
export function clearStickers(c=ctx()){if(c.extensionPrompts)delete c.extensionPrompts[KEY];}
export async function applyStickers(c,type,history){
 clearStickers(c);if(!active(c)||!['normal','regenerate','swipe','continue'].includes(type||'normal'))return;
 const id=avatar(c),chatId=c.chatId??c.getCurrentChatId?.(),rev=scopeRevision();
 if(!await loadPack())return;
 const live=ctx();
 if(scopeRevision()!==rev||avatar(live)!==id||(live.chatId??live.getCurrentChatId?.())!==chatId||!active(live))return;
 const prompt=buildStickerPrompt(ids(),stickerPolicy(Array.isArray(history)?history:live.chat||[]));if(prompt)live.setExtensionPrompt(KEY,prompt,1,0,false,0);
}
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
function image(id){const el=make('img');el.src=urls.get(id);el.alt=catalog.get(id).name;el.title=catalog.get(id).meaning;el.draggable=false;return el;}
function renderChat(){
 const chat=document.querySelector('#chat');if(!chat)return;
 const allowed=active(ctx());
 for(const node of chat.querySelectorAll('.noc-sticker-render')){
  if(!allowed||!urls.has(node.dataset.sticker)||node.querySelector('img')?.src!==urls.get(node.dataset.sticker))node.replaceWith(document.createTextNode(tag(node.dataset.sticker)));
 }
 if(!allowed||!urls.size)return;
 const available=ids();
 for(const box of chat.querySelectorAll('.mes_text')){
  if(box.querySelector('textarea,[contenteditable="true"]'))continue;
  if(box.textContent.includes('[STICKER:')){
   const walker=document.createTreeWalker(box,NodeFilter.SHOW_TEXT),nodes=[];
   while(walker.nextNode()){const n=walker.currentNode;if(n.parentElement?.closest('code,pre,textarea,a,.noc-sticker-render,.mes_reasoning'))continue;if(n.data.includes('[STICKER:'))nodes.push(n);}
   for(const n of nodes){const parts=splitMarkers(n.data,available);if(!parts.some(x=>x.id))continue;
    const f=document.createDocumentFragment();
    for(const part of parts){if(part.id){const wrap=make('span',null,'noc-sticker-render');wrap.dataset.sticker=part.id;wrap.append(image(part.id));f.append(wrap);}else f.append(document.createTextNode(part.text));}
    n.replaceWith(f);
   }
  }
  const host=box.querySelector(':scope > .noc-part:last-child')||box;
  const stickers=[...box.querySelectorAll('.noc-sticker-render')];
  if(stickers.length){
   const significant=[...host.childNodes].filter(n=>n.nodeType!==3||n.textContent.trim());
   const tail=significant.slice(-stickers.length);
   if(!stickers.every((n,i)=>n===tail[i])){
    const parents=new Set(stickers.map(n=>n.parentElement));
    for(const sticker of stickers)host.append(sticker);
    for(const p of parents)if(p!==host&&p.tagName==='P'&&!p.textContent.trim()&&!p.querySelector('img,video,audio,svg,button,input'))p.remove();
   }
  }
 }
}
function queueRender(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;renderChat();});}
function insert(id){
 if(!active(ctx())||!urls.has(id))return;
 const input=document.querySelector('#send_textarea');if(!input)return;
 const value=input.value.trimEnd();
 input.value=value+(value?'\n':'')+tag(id);
 input.setSelectionRange(input.value.length,input.value.length);
 input.dispatchEvent(new Event('input',{bubbles:true}));
 if(picker?.open)picker.close();input.focus();
}
function renderPicker(){
 if(!grid)return;grid.replaceChildren();
 notice.textContent=error||(urls.size?'':'Загрузка стикеров…');notice.hidden=!notice.textContent;
 for(const x of CATALOG){if(!urls.has(x.id))continue;
  const b=make('button',null,'noc-sticker-preview');b.type='button';b.title=x.meaning;b.setAttribute('aria-label',x.name);b.append(image(x.id));b.onclick=()=>insert(x.id);grid.append(b);
 }
}
export function refreshStickers(){if(launcher)launcher.hidden=!active(ctx());if(picker?.open){if(!active(ctx()))picker.close();else renderPicker();}queueRender();}
function mountComposer(){
 const input=document.querySelector('#send_textarea');if(!input)return;
 launcher=document.getElementById('noc-sticker-launcher');
 if(!launcher){launcher=make('button',null,'noc-sticker-launcher');launcher.type='button';launcher.id='noc-sticker-launcher';launcher.title='Стикеры';launcher.setAttribute('aria-label','Стикеры');launcher.append(make('i',null,'fa-solid fa-face-smile'));input.before(launcher);}
 if(!picker){
  picker=make('dialog');picker.id='noc-sticker-picker';
  const head=make('header');const close=make('button','✕','menu_button');close.type='button';close.setAttribute('aria-label','Закрыть');close.onclick=()=>picker.close();
  head.append(make('b','Grumpy Crow'),close);
  notice=make('p');notice.setAttribute('role','status');
  grid=make('div',null,'noc-sticker-grid');picker.append(head,notice,grid);document.body.append(picker);
 }
 launcher.onclick=()=>{if(!active(ctx()))return;if(!picker.open)picker.showModal();renderPicker();void loadPack(true);};
 refreshStickers();
}
function observeChat(){const chat=document.querySelector('#chat');if(chat===observedChat)return;observer?.disconnect();observedChat=chat;if(chat){observer=new MutationObserver(queueRender);observer.observe(chat,{childList:true,subtree:true,characterData:true});}}
export function mountStickers(){
 mountComposer();observeChat();
 if(!initialized){initialized=true;const c=ctx();window.addEventListener('nocturne:scope-changed',()=>{refreshStickers();if(active(ctx()))void loadPack();});
  for(const name of ['CHAT_CHANGED','MAIN_API_CHANGED','APP_READY'])if(c.eventTypes[name])c.eventSource.on(c.eventTypes[name],()=>{mountComposer();observeChat();refreshStickers();if(active(ctx()))void loadPack();});
  for(const name of ['CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','MESSAGE_UPDATED','MESSAGE_SWIPED'])if(c.eventTypes[name])c.eventSource.on(c.eventTypes[name],queueRender);
 }
 if(active(ctx()))void loadPack();
}
