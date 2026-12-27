import {renderSeries,seriesSize,seriesText} from './series.js';
import {chatIdentity} from './scope.js';
import {enabled,eligible,emojis,displayEmoji,excerpt,indexChat,info,linkReply,quickEmoji,toggleReaction,cancelMessenger,savedEmoji,pinVisibleReactions} from './messenger-core.js';

const ctx=()=>globalThis.SillyTavern.getContext();
const byId=id=>document.getElementById(id);
const button=(cls,label,title)=>{
 const b=document.createElement('button');
 b.type='button';b.className=cls;b.textContent=label;b.title=title;b.setAttribute('aria-label',title);
 return b;
};
const rowOf=id=>document.querySelector('#chat .mes[mesid="'+id+'"]');
const sender=m=>m.is_user?'Ты':m.name||ctx().characters[ctx().characterId]?.name||'Собеседник';
const vibrate=()=>navigator.vibrate?.(9);
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
let mounted=false,menu=null,draft=null,bar=null,gesture=null,lastTap=null,blockClick=null,stopSwipe=0;
function ref(m,part=null){
 return {part,chat:chatIdentity(ctx()),m,date:JSON.stringify(m.send_date),slot:m.swipe_id??0};
}
function live(r,c=ctx()){
 return !!r&&r.chat===chatIdentity(c)&&enabled(c)&&c.chat.includes(r.m)&&eligible(r.m)&&
  JSON.stringify(r.m.send_date)===r.date&&(r.m.swipe_id??0)===r.slot&&seriesText(r.m,info(r.m),r.part)!=null;
}
// Single tap opens Tavern tools. Wait out a potential double tap before moving the bubble.
export function deferTools(el,open){
 const tap=lastTap;
 if(!tap||!el.contains(tap.el))return open();
 setTimeout(()=>{if(lastTap===tap&&el.isConnected&&live(tap.r)&&!menu)open();},305);
}
function closeMenu(){menu?.remove();menu=null;}
function clearDraft(){draft=null;bar?.remove();bar=null;}
function reset(){
 finishDelivery();closeMenu();clearDraft();cancelMessenger();endGesture();lastTap=null;blockClick=null;stopSwipe=0;
}
async function save(c){
 try{await c.saveChat();}
 catch{globalThis.toastr?.warning('Не удалось сохранить изменения переписки.');}
}
async function sent(id){
 const c=ctx(),m=c.chat[id];
 if(!draft||!m?.is_user||id!==c.chat.length-1)return;
 const target=draft;clearDraft();
 if(live(target,c)&&linkReply(m,target.m,target.part))await save(c);
}
async function jump(r){
 if(!live(r))return;
 const id=ctx().chat.indexOf(r.m);
 // Let Tavern render older history in its normal batches.
 for(let i=0;i<100&&!rowOf(id)&&live(r);i++){
  const more=byId('show_more_messages');if(!more)break;
  more.click();await frame();await frame();
 }
 const el=rowOf(id);
 if(!el||!live(r)||ctx().chat[id]!==r.m)return;
 const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const dest=r.part==null?el:el.querySelectorAll('.mes_text > .noc-part')[r.part]??el;
 dest.scrollIntoView({block:'center',behavior:animate?'smooth':'instant'});
 dest.classList.add('noc-jump');
 setTimeout(()=>dest.classList.remove('noc-jump'),1450);
}
function quote(m,part=null){
 if(seriesText(m,info(m),part)==null)m=null;
 const b=button('noc-quote','',m?'К сообщению':'Исходное сообщение недоступно');
 if(!m){b.disabled=true;b.textContent='Сообщение недоступно';return b;}
 const who=document.createElement('b'),line=document.createElement('span'),r=ref(m,part);
 who.textContent=sender(m);line.textContent=excerpt(m,100,part)||'Вложение';
 b.append(who,line);b.onclick=()=>jump(r);return b;
}
function reply(r){
 closeMenu();if(!live(r))return;
 const form=byId('send_form');if(!form)return;
 clearDraft();draft=r;
 bar=document.createElement('div');bar.id='noc-reply-bar';
 const cancel=button('noc-cancel','×','Отменить ответ');
 cancel.onclick=clearDraft;
 bar.append(quote(r.m,r.part),cancel);form.before(bar);
 const input=byId('send_textarea');
 input?.focus({preventScroll:true});
}
function react(r,emoji){
 closeMenu();
 const c=ctx();
 if(!live(r,c)||!toggleReaction(r.m,emoji,c.chat.at(-1)))return;
 vibrate();renderMessenger(byId('chat'));void save(c);
}
function picker(r,el){
 closeMenu();if(!live(r))return;
 menu=document.createElement('div');menu.id='noc-reactions';menu.setAttribute('role','group');
 menu.setAttribute('aria-label','Реакции и ответ');
 for(const emoji of emojis){
  const active=savedEmoji(info(r.m)?.mine)===emoji;
  const b=button('noc-option',displayEmoji(emoji),(active?'Снять ':'Поставить ')+emoji);
  b.setAttribute('aria-pressed',String(active));b.onclick=()=>react(r,emoji);menu.append(b);
 }
 const answer=button('noc-answer',r.part==null?'↩  Ответить':'↩  Ответить на эту реплику','Ответить на сообщение');
 answer.onclick=()=>reply(r);menu.append(answer);
 document.body.append(menu);
 const rect=el.getBoundingClientRect(),width=menu.offsetWidth,h=menu.offsetHeight;
 const vv=window.visualViewport,x=vv?.offsetLeft||0,y=vv?.offsetTop||0;
 const maxX=x+(vv?.width||innerWidth)-width-8,maxY=y+(vv?.height||innerHeight)-h-8;
 const above=rect.top-h-7;
 menu.style.left=Math.max(x+8,Math.min(maxX,(rect.right+rect.left-width)/2))+'px';
 menu.style.top=Math.max(y+8,Math.min(maxY,above>=y+8?above:rect.bottom+7))+'px';
}
function chips(m,mine,other){
 const box=document.createElement('div');box.className='noc-chips';
 for(const emoji of new Set([mine,other].filter(Boolean))){
  const own=emoji===mine,both=own&&mine===other;
  const label=both?'Вы оба':own?'Ты':sender({is_user:false});
  const b=button('noc-chip',displayEmoji(emoji)+(both?' 2':''),label+' · '+emoji+(own?' · снять':' · добавить'));
  b.setAttribute('aria-pressed',String(own));
  if(!own&&!emojis.includes(emoji)){b.disabled=true;b.title=label+' · '+emoji;b.setAttribute('aria-label',b.title);}
  const r=ref(m);b.onclick=()=>react(r,emoji);box.append(b);
 }
 return box;
}
// Playback belongs to a fresh generation only. History is already complete.
// Never schedule a generation, write to the conversation or lock the composer.
const interval=2000;
let delivery=null;
function finishDelivery(){
 const d=delivery;if(!d)return;
 delivery=null;
 clearTimeout(d.timer);
 for(const part of d.parts)part.classList.remove('noc-waiting','noc-reveal');
}
function motion(chat){
 return chat?.classList.contains('noc-ios-motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export function startDelivery(m){
 finishDelivery();
 const chat=byId('chat'),v=info(m),count=seriesSize(m,v);
 if(!mounted||count<2||!motion(chat)||!enabled(ctx()))return;
 const d=delivery={r:ref(m),key:v.id,count,shown:1,parts:[]};
 function advance(){
  if(delivery!==d)return;
  if(!live(d.r)||ctx().chat.at(-1)!==m||info(m)?.id!==d.key||!motion(chat)||!chat.isConnected)return finishDelivery();
  const bottom=chat.scrollHeight-chat.clientHeight-chat.scrollTop<=5;
  d.shown++;
  const part=d.parts[d.shown-1];
  if(part?.isConnected){
   part.classList.remove('noc-waiting');
   part.classList.add('noc-reveal');
   if(bottom)chat.scrollTop=chat.scrollHeight;
  }
  if(d.shown<d.count)d.timer=setTimeout(advance,interval);
  else d.timer=setTimeout(finishDelivery,300);
 }
 d.timer=setTimeout(advance,interval);
 renderMessenger(chat);
}
function syncDelivery(chat,m,bubble,v){
 const d=delivery;
 if(!d||d.r.m!==m)return;
 if(!motion(chat)||v?.id!==d.key||!live(d.r)||ctx().chat.at(-1)!==m)return finishDelivery();
 d.parts=[...bubble.querySelectorAll(':scope > .noc-part')];
 d.parts.forEach((part,i)=>part.classList.toggle('noc-waiting',i>=d.shown));
}

const rendered=new WeakMap();
export function renderMessenger(chat){
 if(!mounted||!chat)return;
 const c=ctx(),active=enabled(c)&&chat.classList.contains('noc-ios');
 chat.classList.toggle('noc-messenger',!!active);
 if(!active){finishDelivery();closeMenu();clearDraft();}
 if(draft&&!live(draft,c))clearDraft();
 const {byId:ids,hearts}=active?indexChat(c.chat):{byId:new Map(),hearts:new Map()};
 const bottom=chat.scrollHeight-chat.scrollTop-chat.clientHeight<=3;
 let changed=false;
 for(const row of chat.querySelectorAll('.mes[mesid]')){
  const id=Number(row.getAttribute('mesid')),m=c.chat[id];
  const block=row.querySelector(':scope > .mes_block'),bubble=block?.querySelector(':scope > .mes_text');
  if(!bubble)continue;
  const v=active&&eligible(m)&&!bubble.querySelector('textarea,[contenteditable="true"]')?info(m):null;
  if(v?.series||bubble.querySelector(':scope > .noc-part'))renderSeries(bubble,m,v);
  syncDelivery(chat,m,bubble,v);
  const old=rendered.get(block);
  if(!v&&!old&&!block.classList.contains('noc-react-only')&&!block.querySelector('.noc-quote,.noc-chips'))continue;
  const target=ids.get(v?.reply),source=Number.isInteger(target)?c.chat[target]:null;
  const mine=savedEmoji(v?.mine),other=hearts.get(v?.id);
  const only=!!(v?.only&&displayEmoji(v.react?.emoji)===displayEmoji(m.mes)&&Number.isInteger(ids.get(v.react.to)));
  const signature=JSON.stringify([v?.id,v?.reply,v?.replyPart,mine,other,source&&excerpt(source,100,v?.replyPart),only]);
  if(old?.signature===signature&&old.m===m&&old.source===source&&old.bubble===bubble&&(!old.chips||old.chips.isConnected)&&(!old.quote||old.quote.isConnected))continue;
  changed=true;
  block.querySelectorAll(':scope > .noc-quote,:scope > .noc-chips').forEach(el=>el.remove());
  block.classList.toggle('noc-react-only',only);
  const view={signature,m,source,bubble};
  if(v?.reply)bubble.before(view.quote=quote(source,v.replyPart));
  if(mine||other)block.append(view.chips=chips(m,mine,other));
  if(v)rendered.set(block,view);else rendered.delete(block);
 }
 if(bottom&&changed)chat.scrollTop=chat.scrollHeight;
}
function hit(target){
 if(!target.closest||target.closest('a,button,input,textarea,select,summary,[contenteditable="true"],.inline_media'))return;
 const el=target.closest('#chat.noc-messenger .mes_text'),row=el?.closest('.mes[mesid]');
 if(!row||el.querySelector('textarea')||row.matches('.smallSysMes,[is_system="true"]'))return;
 if(row.matches('.last_mes[is_user="false"]')&&row.closest('.noc-generating'))return;
 const m=ctx().chat[Number(row.getAttribute('mesid'))];
 if(!eligible(m))return;
 const part=target.closest('.noc-part');
 if(!part)return el.querySelector(':scope > .noc-part')?undefined:{el,row,r:ref(m)};
 const i=[...el.querySelectorAll(':scope > .noc-part')].indexOf(part);
 if(!part.classList.contains('noc-waiting')&&seriesText(m,info(m),i)!=null)return {el:part,row,r:ref(m,i)};
}
const short=dx=>dx>=32&&dx<112;
function endGesture(){
 const g=gesture;gesture=null;
 if(!g)return;
 clearTimeout(g.timer);
 if(g.drag){g.el.style.removeProperty('--noc-offset');g.el.classList.remove('noc-pulling','noc-armed');}
}
function down(e){
 if(!e.target.closest)return;
 if(menu&&!menu.contains(e.target))closeMenu();
 if(gesture)endGesture();
 stopSwipe=0;
 if(!e.isPrimary||e.button!==0)return;
 const h=hit(e.target);if(!h)return;
 const g=gesture={...h,x:e.clientX,y:e.clientY,id:e.pointerId};
 if(e.pointerType!=='mouse')g.timer=setTimeout(()=>{
  if(gesture!==g||!live(g.r))return;
  g.held=true;vibrate();picker(g.r,g.el);
 },440);
}
function move(e){
 const g=gesture;if(!g||g.id!==e.pointerId||g.held)return;
 const dx=g.x-e.clientX,dy=Math.abs(g.y-e.clientY);
 if(Math.max(Math.abs(dx),dy)<8&&!g.drag)return;
 clearTimeout(g.timer);g.moved=true;
 if(dx<0||dy>Math.abs(dx)*.8){endGesture();return;}
 if(e.pointerType==='mouse')return;
 g.drag=true;
 const ready=short(dx);
 if(ready&&!g.ready)vibrate();
 g.ready=ready;
 g.el.classList.add('noc-pulling');g.el.classList.toggle('noc-armed',ready);
 g.el.style.setProperty('--noc-offset',-(dx>=112?0:Math.min(54,dx*.85))+'px');
}
function up(e){
 const g=gesture;if(!g||g.id!==e.pointerId)return;
 const dx=g.x-e.clientX,dy=Math.abs(g.y-e.clientY);
 endGesture();
 if(!live(g.r))return;
 if(g.held||g.drag||short(dx)&&dy<dx*.8&&e.pointerType!=='mouse'){
  blockClick={el:g.el,until:performance.now()+450};lastTap=null;
  if(g.held||dx<112)stopSwipe=performance.now()+300;
  if(!g.held&&short(dx)&&dy<dx*.8)reply(g.r);
  return;
 }
 if(g.moved||Math.abs(dx)>9||dy>9||globalThis.getSelection?.()?.isCollapsed===false)return;
 if(lastTap?.el===g.el&&performance.now()-lastTap.time<300&&live(lastTap.r)){
  blockClick={el:g.el,until:performance.now()+400};lastTap=null;
  g.row.classList.remove('noc-tools-open');react(g.r,quickEmoji(ctx()));
 }else lastTap={el:g.el,r:g.r,time:performance.now()};
}
export function initMessenger(on){
 if(mounted||!document.createElement)return;
 mounted=true;
 const restore=()=>pinVisibleReactions(ctx());
 restore();
 for(const event of ['APP_READY','CHAT_CHANGED'])on(event,restore);
 window.addEventListener('nocturne:scope-changed',restore);
 on('MESSAGE_SENT',sent);
 for(const name of ['MESSAGE_SENT','MESSAGE_DELETED','MESSAGE_EDITED'])on(name,finishDelivery);
 for(const name of ['CHAT_CHANGED','CHARACTER_SELECTED'])on(name,reset);
 window.addEventListener('nocturne:scope-changed',reset);
 for(const name of ['MAIN_API_CHANGED','CHATCOMPLETION_SOURCE_CHANGED','GENERATION_STOPPED'])on(name,cancelMessenger);
 on('GENERATION_STARTED',(_t,_o,dry)=>{if(!dry){finishDelivery();cancelMessenger();}});
 on('MESSAGE_SWIPED',()=>{
  closeMenu();lastTap=null;
  // Some clients announce the newly generated swipe after MESSAGE_RECEIVED.
  if(delivery&&(!live(delivery.r)||info(delivery.r.m)?.id!==delivery.key))finishDelivery();
 });
 for(const [name,fn] of Object.entries({pointerdown:down,pointermove:move,pointerup:up,pointercancel:endGesture})){
  document.addEventListener(name,fn,{capture:true,passive:true});
 }
 document.addEventListener('click',e=>{
  if(blockClick?.el.contains(e.target)&&performance.now()<blockClick.until){
   e.stopImmediatePropagation();e.preventDefault();blockClick=null;
  }
 },true);
 document.addEventListener('swiped-left',e=>{
  if(performance.now()<stopSwipe||gesture?.ready||gesture?.held){e.stopImmediatePropagation();e.preventDefault();}
 },true);
 document.addEventListener('contextmenu',e=>{
  const h=hit(e.target);if(!h||e.shiftKey)return;
  e.preventDefault();if(!menu)picker(h.r,h.el);
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(menu)closeMenu();else clearDraft();}});
 document.addEventListener('scroll',e=>{if(e.target===byId('chat'))closeMenu();},true);
 window.addEventListener('resize',closeMenu);
}
