import {parseSpotifyLink,parseMusicMarker,selectMatch,searchURL,metadata,MUSIC_PROMPT} from './music-core.js';
import {connect,disconnect,forgetClient,finishCallback,redirectURI,getClient,connected,spotifyGet} from './music-auth.js';
const KEY='nocturne_suite_music',ctx=()=>globalThis.SillyTavern.getContext();
function config(c=ctx()){const root=c.extensionSettings.nocturne_suite??={};return root.music??={enabled:false};}
function active(c=ctx()){
 const id=!c.groupId&&c.characterId!=null?c.characters?.[c.characterId]?.avatar:null;
 return !!id&&config(c).enabled===true&&c.extensionSettings.nocturne_suite.time?.characters?.includes(id);
}
export function clearMusic(c=ctx()){if(c.extensionPrompts)delete c.extensionPrompts[KEY];}
export function applyMusic(c,type){
 clearMusic(c);
 if(active(c)&&c.mainApi==='openai'&&['normal','regenerate','swipe','continue'].includes(type||'normal'))c.setExtensionPrompt(KEY,MUSIC_PROMPT,1,0,false,0);
}
const cache=new Map(),pending=new Map();
let epoch=0,work=Promise.resolve();
function resetCache(){epoch++;cache.clear();pending.clear();work=Promise.resolve();}
async function resolve(request,link){
 const key=link?link.url:JSON.stringify(request),hit=cache.get(key);
 if(hit&&Date.now()-hit.at<600000)return hit.value;
 if(pending.has(key))return pending.get(key);
 if(!connected())return null;
 const version=epoch;
 const job=work.catch(()=>{}).then(async()=>{
  if(version!==epoch||!connected()||!active())return null;
  let result;
  if(link)result=metadata(await spotifyGet('/'+link.type+'s/'+link.id));
  else{
   const q=new URLSearchParams({q:request.artist+' '+request.title,type:request.type,limit:'10'});
   const response=await spotifyGet('/search?'+q);
   result=metadata(selectMatch(response?.[request.type+'s']?.items,request));
  }
  if(version!==epoch)return null;
  if(cache.size>=80)cache.delete(cache.keys().next().value);
  cache.set(key,{at:Date.now(),value:result});return result;
 });
 work=job.catch(()=>{});
 pending.set(key,job);
 job.finally(()=>{if(pending.get(key)===job)pending.delete(key);}).catch(()=>{});
 return job;
}
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const originals=new WeakMap();
function fill(card,request,link,meta,error){
 const destination=meta?.url||link?.url||searchURL(request);
 const a=el('a','noc-music-link');a.href=destination;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
 const top=el('span','noc-music-brand');const logo=el('i','fa-brands fa-spotify');logo.setAttribute('aria-hidden','true');top.append(logo,el('span',null,'Spotify'));
 const row=el('span','noc-music-row');
 const cover=el('span','noc-music-cover');
 if(meta?.image){const img=el('img');img.src=meta.image;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';cover.append(img);}
 else cover.append(el('i','fa-solid fa-music'));
 const details=el('span','noc-music-details');
 details.append(el('strong',null,meta?.title||request?.title||'Ссылка Spotify'));
 if(meta?.artist||request?.artist)details.append(el('span','noc-music-artist',meta?.artist||request.artist));
 if(meta?.explicit)details.append(el('span','noc-music-explicit','E · Explicit'));
 details.append(el('span','noc-music-action',meta||link?'Открыть в Spotify':'Найти в Spotify'));
 row.append(cover,details);a.append(top,row);card.replaceChildren(a);
 if(error)card.append(el('small','noc-music-note',error));
}
// Resolve only cards near the viewport; opening a long chat must not flood the API.
let viewport=null;
const cardRequests=new WeakMap();
function hydrate(card){
 const data=cardRequests.get(card);
 if(!data||data.started||!connected()||!card.isConnected||!active())return;
 data.started=true;viewport?.unobserve(card);
 const {request,link}=data,version=epoch;
 resolve(request,link).then(meta=>{
  if(version!==epoch||!card.isConnected||!active())return;
  fill(card,request,link,meta,!meta&&!link?'Точное совпадение не найдено.':'');
 }).catch(e=>{if(version===epoch&&card.isConnected&&active())fill(card,request,link,null,e.message+' — можно открыть ссылку.');});
}
function watchCard(card){
 if(!connected())return;
 if(typeof IntersectionObserver!=='function'){hydrate(card);return;}
 viewport??=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting)hydrate(entry.target);
 },{root:null,rootMargin:'150px'});
 viewport.observe(card);
}
function makeCard(source,request,link){
 const card=el('span','noc-music-card');
 originals.set(card,source);cardRequests.set(card,{request,link,started:false});
 fill(card,request,link,null,connected()?'':link?'':'Подключи Spotify для точного поиска.');
 return card;
}
function restore(chat){
 if(!chat)return;
 for(const card of chat.querySelectorAll('.noc-music-card')){
  viewport?.unobserve(card);const old=originals.get(card);if(old)card.replaceWith(old);
 }
}
let observed=null,observer=null,raf=0,generating=false,root=null,initialized=false,notice='';
function queue(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;render();});}
function render(){
 const chat=document.querySelector('#chat');if(!chat)return;
 if(!active()){restore(chat);return;}
 for(const box of chat.querySelectorAll('.mes[is_user] .mes_text')){
  const row=box.closest('.mes');
  if(row?.getAttribute('is_system')==='true'||(generating&&row?.classList.contains('last_mes'))||box.querySelector('textarea,[contenteditable="true"]'))continue;
  if(box.querySelectorAll('.noc-music-card').length>=5)continue;
  let remaining=5-box.querySelectorAll('.noc-music-card').length;
  // Native markdown linkification is preserved for everything except recognized Spotify URLs.
  for(const a of [...box.querySelectorAll('a[href]')]){
   if(remaining<=0)break;
   if(a.closest('.noc-music-card,code,pre,.mes_reasoning'))continue;
   const link=parseSpotifyLink(a.href);
   if(link){remaining--;a.replaceWith(makeCard(a,null,link));}
  }
  const walker=document.createTreeWalker(box,NodeFilter.SHOW_TEXT),nodes=[];
  while(walker.nextNode()){
   const n=walker.currentNode;
   if(n.parentElement?.closest('a,code,pre,textarea,.noc-music-card,.noc-sticker-render,.mes_reasoning'))continue;
   if(n.data.includes('[MUSIC:')||n.data.includes('https://open.spotify.com/'))nodes.push(n);
  }
  for(const n of nodes){
   if(remaining<=0)break;
   const pattern=/\[MUSIC:\s*[^\]\r\n]{1,360}\]|https:\/\/open\.spotify\.com\/[^\s<>"\]]+/gi;
   const frag=document.createDocumentFragment();let pos=0,changed=false;
   for(const m of n.data.matchAll(pattern)){
    if(remaining<=0)break;
    const raw=m[0],value=raw.startsWith('https:')?raw.replace(/[.,!?;)]+$/,''):raw;
    const request=parseMusicMarker(value),link=parseSpotifyLink(value);
    if(!request&&!link)continue;
    frag.append(document.createTextNode(n.data.slice(pos,m.index)),makeCard(document.createTextNode(value),request,link));
    pos=m.index+value.length;remaining--;changed=true;
   }
   if(changed){frag.append(document.createTextNode(n.data.slice(pos)));n.replaceWith(frag);}
  }
 }
 for(const card of chat.querySelectorAll('.noc-music-card'))if(!cardRequests.get(card)?.started)watchCard(card);
}
function observe(){
 const chat=document.querySelector('#chat');if(chat===observed)return;
 observer?.disconnect();viewport?.disconnect();observed=chat;
 if(chat){observer=new MutationObserver(queue);observer.observe(chat,{childList:true,subtree:true,characterData:true});}
}
function rebuild(){restore(document.querySelector('#chat'));queue();}
function status(){
 if(!root)return;
 root.querySelector('[data-music="enabled"]').checked=config().enabled===true;
 root.querySelector('[data-music="status"]').textContent=notice||(connected()?'Spotify подключён в этой вкладке.':'Spotify не подключён.');
 root.querySelector('[data-music="redirect"]').textContent=redirectURI();
}
export function mountMusic(parent){
 if(root)return root;
 root=el('details','noc-music-settings');
 root.innerHTML='<summary>Music Sharing · Spotify</summary><label class="checkbox_label"><span>Музыкальные карточки</span><input type="checkbox" data-music="enabled"></label><small>Работает в привязанных чатах. При включении ссылки и запросы на конкретные песни отправляются в Spotify для получения карточек. Данные из Spotify не добавляются в память или промпт.</small><label>Client ID<input type="text" class="text_pole" data-music="client" autocomplete="off" spellcheck="false" maxlength="32" placeholder="Client ID приложения"></label><small>Redirect URI для Developer Dashboard:</small><code data-music="redirect"></code><button type="button" class="menu_button" data-music="copy">Скопировать Redirect URI</button><button type="button" class="menu_button" data-music="connect">Подключить Spotify</button><button type="button" class="menu_button" data-music="disconnect">Отключить и очистить сессию</button><small data-music="status" role="status"></small><a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">Spotify Developer Dashboard</a>';
 parent.append(root);
 const $=k=>root.querySelector('[data-music="'+k+'"]');
 $('client').value=getClient();
 $('enabled').onchange=()=>{const c=ctx();config(c).enabled=$('enabled').checked;c.saveSettingsDebounced();clearMusic(c);resetCache();rebuild();status();};
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(redirectURI());notice='Адрес скопирован.';}catch{notice='Скопируй адрес вручную.';}status();};
 $('connect').onclick=async()=>{try{notice='Открываю Spotify…';status();await connect($('client').value);}catch(e){notice=e.message;status();}};
 $('disconnect').onclick=()=>{forgetClient();resetCache();$('client').value='';notice='Сессия очищена.';rebuild();status();};
 status();return root;
}
export function initMusic(){
 if(initialized)return;initialized=true;observe();queue();
 const c=ctx(),on=(name,fn)=>{if(c.eventTypes[name])c.eventSource.on(c.eventTypes[name],fn);};
 on('GENERATION_STARTED',(_type,_opts,dryRun)=>{if(!dryRun)generating=true;});
 for(const name of ['GENERATION_ENDED','GENERATION_STOPPED'])on(name,()=>{generating=false;clearMusic();queue();});
 on('CHAT_CHANGED',()=>{generating=false;clearMusic();viewport?.disconnect();observe();queue();status();});
 on('APP_READY',()=>{observe();queue();status();});
 for(const name of ['CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','MESSAGE_UPDATED','MESSAGE_SWIPED'])on(name,queue);
 finishCallback().then(ok=>{if(ok){notice='Spotify подключён.';const live=ctx();config(live).enabled=true;live.saveSettingsDebounced();resetCache();rebuild();}status();}).catch(e=>{notice=e.message;status();});
}
