import {suiteActive} from './scope.js';
import {resolveMusicContext,recentMusicLinks,manualMusicRecord} from './musicbrainz.js';
import {parseSpotifyLink,parseMusicMarker,selectMatch,searchURL,metadata,imageURL,MUSIC_PROMPT} from './music-core.js';
import {connect,disconnect,forgetClient,finishCallback,redirectURI,getClient,connected,spotifyGet,rememberSession,setRememberSession} from './music-auth.js';
const KEY='nocturne_suite_music',ctx=()=>globalThis.SillyTavern.getContext();
function config(c=ctx()){const root=c.extensionSettings.nocturne_suite??={};return root.music??={enabled:false};}
function active(c=ctx()){
 const id=!c.groupId&&c.characterId!=null?c.characters?.[c.characterId]?.avatar:null;
 return suiteActive(c)&&!!id&&config(c).enabled===true&&c.extensionSettings.nocturne_suite.time?.characters?.includes(id);
}
let promptEpoch=0,lastContext='MusicBrainz: ещё не проверялся.';
export function clearMusic(c=ctx()){promptEpoch++;if(c.extensionPrompts)delete c.extensionPrompts[KEY];}
const scope=c=>String(c.characters?.[c.characterId]?.avatar)+'|'+String(c.chatId??c.getCurrentChatId?.()??'');
export async function applyMusic(c,type,history){
 clearMusic(c);
 if(!active(c)||c.mainApi!=='openai'||!['normal','regenerate','swipe','continue'].includes(type||'normal'))return;
 const version=promptEpoch,id=scope(c);
 c.setExtensionPrompt(KEY,MUSIC_PROMPT,1,0,false,0);
 const result=await resolveMusicContext(Array.isArray(history)?history:[],undefined,config(c).manualLabels||[]);
 const live=ctx();
 if(version!==promptEpoch||!active(live)||live.mainApi!=='openai'||scope(live)!==id)return;
 if(result.text)live.setExtensionPrompt(KEY,MUSIC_PROMPT+result.text,1,0,false,0);
 lastContext=result.count?'Музыкальный контекст: '+result.records.length+' из '+result.count+' ссылок передано в контекст. '+result.records.map(r=>r.title+(r.artist?' — '+r.artist:'')).join('; ')+(result.errors.length?' '+result.errors.join('; '):''):'MusicBrainz: недавних ссылок на треки или альбомы нет.';
 status();
}
const cache=new Map(),pending=new Map();
let lastLookup='Запросов к каталогу пока не было.';
function lookupStatus(value){lastLookup=value;status();}
async function publicPreview(link){
 const r=await fetch('https://open.spotify.com/oembed?url='+encodeURIComponent(link.url),{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('oEmbed HTTP '+r.status);
 const d=await r.json();
 if(d.provider_name!=='Spotify'||typeof d.title!=='string'||!d.title.trim())throw Error('oEmbed не вернул название');
 return {...link,title:d.title,artist:'',image:imageURL(d.thumbnail_url),explicit:false,preview:true};
}
let epoch=0,work=Promise.resolve();
function resetCache(){epoch++;cache.clear();pending.clear();work=Promise.resolve();}
async function resolve(request,link){
 const key=link?link.url:JSON.stringify(request),hit=cache.get(key);
 if(hit&&Date.now()-hit.at<600000)return hit.value;
 if(pending.has(key))return pending.get(key);
 if(!connected()&&!link)throw Error('Сессия Spotify не найдена в этой вкладке. Подключи аккаунт для поиска.');
 const version=epoch;
 const job=work.catch(()=>{}).then(async()=>{
  if(version!==epoch||!active())throw Error('Загрузка отменена');
  let result;
  if(link){
   let reason=connected()?'':'нет сессии Web API';
   if(connected())try{result=metadata(await spotifyGet('/'+link.type+'s/'+link.id));if(!result)reason='Web API не вернул необходимые поля';}catch(e){reason=e.message;}
   if(!result){try{result=await publicPreview(link);}catch(e){throw Error((reason?reason+'; ':'')+'превью: '+(e.name==='TypeError'?'сеть или CORS':e.message));}}
  }else{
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
 if(!data||data.started||!card.isConnected||!active())return;
 data.started=true;viewport?.unobserve(card);
 const {request,link}=data,version=epoch;
 lookupStatus('Загрузка карточки…');
 fill(card,request,link,null,'Загрузка…');
 resolve(request,link).then(meta=>{
  if(version!==epoch||!card.isConnected||!active())return;
  const note=!meta?'Точное совпадение не найдено.':'';
  lookupStatus(meta?(meta.preview?'Название и обложка получены через oEmbed.':'Данные получены через Web API.') : note);
  fill(card,request,link,meta,note);
 }).catch(e=>{if(version===epoch&&card.isConnected&&active()){const message=e.name==='TypeError'?'Не удалось связаться со Spotify (сеть или CORS).':e.message;lookupStatus(message);fill(card,request,link,null,message+' — ссылка остаётся доступной.');}});
}
function watchCard(card){
 if(!card.isConnected)return;
 const rect=card.getBoundingClientRect();
 if(rect.height>0&&rect.bottom>=-150&&rect.top<=window.innerHeight+150){hydrate(card);return;}
 if(typeof IntersectionObserver!=='function'){hydrate(card);return;}
 viewport??=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting)hydrate(entry.target);
 },{root:null,rootMargin:'150px'});
 viewport.observe(card);
}
function makeCard(source,request,link){
 const card=el('span','noc-music-card');
 originals.set(card,source);cardRequests.set(card,{request,link,started:false});
 fill(card,request,link,null,'Ожидание загрузки…');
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
 root.querySelector('[data-music="remember"]').checked=rememberSession();
 root.querySelector('[data-music="status"]').textContent=notice||(connected()?'Spotify подключён.':'Spotify не подключён.');
 root.querySelector('[data-music="redirect"]').textContent=redirectURI();
 root.querySelector('[data-music="lookup"]').textContent=lastLookup;
 root.querySelector('[data-music="context"]').textContent=lastContext;
 root.querySelector('[data-music="session"]').textContent=connected()?'Сессия Web API доступна (проверь запросом к каталогу).':'Сессии Web API в браузере нет. Прямые ссылки могут загрузиться через oEmbed.';
}
export function mountMusic(parent){
 if(root)return root;
 root=el('details','noc-music-settings');
 root.innerHTML='<summary>Music Sharing · Spotify</summary><label class="checkbox_label"><span>Музыкальные карточки</span><input type="checkbox" data-music="enabled"></label><small>Работает в привязанных чатах. При включении ссылки и запросы на конкретные песни отправляются в Spotify для получения карточек. Данные из Spotify не добавляются в память или промпт. Для обсуждения музыки ссылки на треки и альбомы из недавних сообщений отдельно проверяются в открытой базе MusicBrainz; найденные названия и исполнители передаются модели. Дополнительные запросы к LLM не выполняются.</small><label>Client ID<input type="text" class="text_pole" data-music="client" autocomplete="off" spellcheck="false" maxlength="32" placeholder="Client ID приложения"></label><small>Redirect URI для Developer Dashboard:</small><code data-music="redirect"></code><button type="button" class="menu_button" data-music="copy">Скопировать Redirect URI</button><label class="checkbox_label"><span>Запоминать подключение в этом браузере</span><input type="checkbox" data-music="remember"></label><small>При включении токены Spotify хранятся локально в браузере между вкладками и перезапусками. Включай только на личном устройстве с доверенными расширениями Tavern. Отключение и очистка сессии удаляет их.</small><button type="button" class="menu_button" data-music="connect">Подключить Spotify</button><button type="button" class="menu_button" data-music="disconnect">Отключить и очистить сессию</button><small data-music="status" role="status"></small><small data-music="session"></small><button type="button" class="menu_button" data-music="reload">Перезагрузить музыкальные карточки</button><small data-music="lookup" role="status"></small><small data-music="context" role="status"></small><details><summary>Подписать неизвестную ссылку для персонажа</summary><small>Введи название и исполнителя самостоятельно. Запись будет использоваться в контексте при совпадении ссылки, без изменения сообщения.</small><label>Ссылка<input class="text_pole" data-music="manual-url" placeholder="https://open.spotify.com/track/…"></label><button type="button" class="menu_button" data-music="manual-recent">Вставить последнюю ссылку из чата</button><label>Название<input class="text_pole" data-music="manual-title" maxlength="240"></label><label>Исполнитель<input class="text_pole" data-music="manual-artist" maxlength="240"></label><button type="button" class="menu_button" data-music="manual-save">Запомнить название</button><button type="button" class="menu_button" data-music="manual-delete">Удалить подпись этой ссылки</button><small data-music="manual-status" role="status"></small></details><a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">Spotify Developer Dashboard</a>';
 parent.append(root);
 const $=k=>root.querySelector('[data-music="'+k+'"]');
 $('client').value=getClient();
 $('remember').onchange=()=>{try{setRememberSession($('remember').checked);notice='Настройка хранения сохранена.';}catch(e){notice='Не удалось изменить хранение: '+e.message;}status();};
 const manualStatus=t=>{$('manual-status').textContent=t;};
 $('manual-recent').onclick=()=>{const l=recentMusicLinks(ctx().chat||[])[0];if(!l){manualStatus('В недавних сообщениях нет ссылки на трек или альбом.');return;}$('manual-url').value=l.url;const saved=(config().manualLabels||[]).find(x=>x.url===l.url);$('manual-title').value=saved?.title||'';$('manual-artist').value=saved?.artist||'';manualStatus('Вставлена последняя ссылка.');};
 $('manual-save').onclick=()=>{const record=manualMusicRecord($('manual-url').value,$('manual-title').value,$('manual-artist').value);if(!record){manualStatus('Нужны корректная ссылка и название.');return;}const c=ctx(),s=config(c);s.manualLabels=[record,...(s.manualLabels||[]).filter(x=>x.url!==record.url)].slice(0,100);c.saveSettingsDebounced();manualStatus('Подпись сохранена. Сделай новый ответ или свайп.');};
 $('manual-delete').onclick=()=>{const link=parseSpotifyLink($('manual-url').value);if(!link){manualStatus('Укажи ссылку.');return;}const c=ctx(),s=config(c);s.manualLabels=(s.manualLabels||[]).filter(x=>x.url!==link.url);c.saveSettingsDebounced();$('manual-title').value='';$('manual-artist').value='';manualStatus('Подпись удалена.');};
 $('enabled').onchange=()=>{const c=ctx();config(c).enabled=$('enabled').checked;c.saveSettingsDebounced();clearMusic(c);resetCache();rebuild();status();};
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(redirectURI());notice='Адрес скопирован.';}catch{notice='Скопируй адрес вручную.';}status();};
 $('connect').onclick=async()=>{try{notice='Открываю Spotify…';status();await connect($('client').value);}catch(e){notice=e.message;status();}};
 $('reload').onclick=()=>{resetCache();lastLookup='Повторная загрузка карточек…';rebuild();status();};
 $('disconnect').onclick=()=>{forgetClient();resetCache();$('client').value='';notice='Сессия очищена.';rebuild();status();};
 status();return root;
}
export function initMusic(){
 if(initialized)return;initialized=true;observe();queue();window.addEventListener('nocturne:scope-changed',()=>{clearMusic();resetCache();rebuild();status();});
 const c=ctx(),on=(name,fn)=>{if(c.eventTypes[name])c.eventSource.on(c.eventTypes[name],fn);};
 on('GENERATION_STARTED',(_type,_opts,dryRun)=>{if(!dryRun)generating=true;});
 for(const name of ['GENERATION_ENDED','GENERATION_STOPPED'])on(name,()=>{generating=false;clearMusic();queue();});
 on('CHAT_CHANGED',()=>{generating=false;lastContext='MusicBrainz: ещё не проверялся в этом чате.';clearMusic();resetCache();viewport?.disconnect();observe();rebuild();status();});
 on('APP_READY',()=>{observe();queue();status();});
 window.addEventListener('pageshow',()=>{observe();queue();status();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){observe();queue();status();}});
 for(const name of ['CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','MESSAGE_UPDATED','MESSAGE_SWIPED'])on(name,queue);
 const oauthReturn=/(?:[?&])(?:code|error)=/.test(location.search);
 finishCallback().then(ok=>{if(ok){notice='Spotify подключён.';const live=ctx();config(live).enabled=true;live.saveSettingsDebounced();resetCache();rebuild();}status();}).catch(e=>{notice=e.message;status();}).finally(()=>{if(oauthReturn)window.dispatchEvent(new Event('nocturne:spotify-return'));});
}
