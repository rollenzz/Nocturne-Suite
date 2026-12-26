import {adviceNote} from './chess-tactics.js';
import {chatter,makeMoment,voices} from './chess-talk.js';
import {suiteActive,chatIdentity} from './scope.js';
import {Engine} from './chess-engine.js';
import {live,position,keyFor,play,undoPair,markError,other,end} from './chess-core.js';
import {collection,current,stamp,userSent,decide,promptFor,receive} from './chess-bridge.js';
import {renderPanel,geometry,squareAt,card,button} from './chess-view.js';
import {piece} from './chess-art.js';

const ctx=()=>globalThis.SillyTavern.getContext();
const get=id=>document.getElementById(id);
const engine=new Engine(),cache=new Map();
const empty=()=>({page:'home',review:null,ply:null,selected:null,flip:false,hint:false,analysis:null});
let generation=0;
let v=empty(),panel,bar,launcher,scope=null,ticket=null,observer,observed,raf=0,token=0,running='',drag=null,manual=null;
const book=()=>collection(ctx());
const game=()=>current(book());
const visible=()=>panel&&!panel.hidden;
const viewing=()=>v.review||game();
const valid=()=>scope&&scope===chatIdentity(ctx())&&suiteActive(ctx());
const save=()=>ctx().saveSettingsDebounced();
const warn=msg=>globalThis.toastr?.warning(msg);
const comments=chatter({getContext:ctx,save,readUI:()=>({
 hidden:document.hidden,
 busy:document.body.dataset.generating==='true'||get('chat')?.classList.contains('noc-generating'),
 review:v.ply!=null||!!v.review||v.page==='resign',
 draft:!get('send_textarea')||get('send_textarea').value.length>0||!!get('noc-reply-bar')||
  !!document.querySelector('#chat .edit_textarea,#file_form input[type=file]:valid[required]:not(:disabled)')||
  !!get('file_form_input')?.files?.length
})});
let retryMoment=null,trigger=null;
export const staleChessComment=()=>comments.stale();
function clearBoard(){
 v.selected=null;v.promote=null;v.hint=false;v.analysis=null;v.notice='';v.error='';
}
function stop(){
 token++;running='';engine.close();cache.clear();cancelDrag();
}
function syncBar(){
 if(!bar)return;
 const g=valid()&&game();
 bar.hidden=visible()||g?.status!=='active';
 launcher.setAttribute('aria-expanded',String(visible()));
 if(bar.hidden)return;
 const pos=position(g),mine=pos.turn()===g.player;
 const label=mine?(pos.inCheck()?'Твой ход · Шах':'Твой ход'):'Ход соперника';
 bar.querySelector('span').textContent=label;
 bar.querySelector('small').textContent='Ход '+(1+Math.floor(g.moves.length/2));
 bar.setAttribute('aria-label','Развернуть доску. '+label);
}
function render(move){
 if(!valid()||!panel)return;
 const g=game(),c=ctx();
 launcher.classList.toggle('nch-live',!!live(g));
 launcher.title=g?.status==='active'?(position(g).turn()===g.player?'Шахматы · Твой ход':'Шахматы · Игра идёт'):'Шахматы';
 syncBar();
 if(!visible())return;
 const prev=panel.querySelector('.nch-grid')?.offsetWidth;
 const chat=get('chat'),bottom=chat&&chat.scrollHeight-chat.scrollTop-chat.clientHeight<10;
 panel.innerHTML=renderPanel(collection(c,true),v,c.characters[c.characterId]?.name||'Соперник');
 if(bottom)chat.scrollTop=chat.scrollHeight;
 if(move&&prev&&!v.review&&v.ply===null&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const black=(g.player==='b')!==v.flip;
  function animate(from,to){
   const el=panel.querySelector('[data-square="'+to+'"] svg');
   if(!el)return;
   const [x,y]=geometry(from,black),[u,w]=geometry(to,black);
   el.parentElement.style.zIndex='3';
   el.animate([{transform:'translate('+(x-u)*prev/8+'px,'+(y-w)*prev/8+'px)'},{transform:'translate(0,0)'}],{duration:195,easing:'cubic-bezier(.2,.8,.25,1)'});
  }
  animate(move.from,move.to);
  if(move.isKingsideCastle())animate('h'+move.to[1],'f'+move.to[1]);
  if(move.isQueensideCastle())animate('a'+move.to[1],'d'+move.to[1]);
 }
}
function resize(){
 if(!panel||!get('sheld'))return;
 const shell=get('sheld'),height=shell.clientHeight,width=shell.clientWidth;
 const side=visible()&&width>=680&&height>=325;
 shell.classList.toggle('nch-split',side);
 const size=side?Math.min(width*.47,height-129,510):Math.min(width-20,height*.45,height*.62-98,438);
 shell.style.setProperty('--nch-width',Math.max(164,Math.floor(size))+'px');
}
function pin(fn){
 const el=get('chat'),bottom=el&&el.scrollHeight-el.scrollTop-el.clientHeight<10;
 fn();
 if(bottom)el.scrollTop=el.scrollHeight;
}
function show(page,review=null){
 if(!valid())return;
 v=empty();v.page=page;v.review=review;
 if(review)v.ply=review.moves.length;
 pin(()=>{panel.hidden=false;resize();render();});
 if(page==='board')drive();
}
function open(){
 show(game()?.status==='active'?'board':'home');
}
function hide(){
 if(!panel)return;
 pin(()=>{panel.hidden=true;v=empty();syncBar();resize();});
 cancelDrag();
}
const shownAdvice=new WeakMap();
function paintCards(){
 raf=0;
 const chat=get('chat');if(!chat)return;
 const events=new Map(),c=ctx();
 if(valid())for(const g of book()?.games||[]){
  const add=(anchor,kind)=>{
   if(!anchor)return;
   if(!events.has(anchor))events.set(anchor,[]);
   events.get(anchor).push({g,kind});
  };
  if(g.invite!==g.decision||!['active','done'].includes(g.status))add(g.invite,'invite');
  if(g.decided&&g.status!=='declined'&&g.status!=='cancelled')add(g.decision,'start');
  if(g.status==='done')add(g.finish,'end');
 }
 pin(()=>{
  for(const row of chat.querySelectorAll('.mes[mesid]')){
   const id=Number(row.getAttribute('mesid')),block=row.querySelector(':scope > .mes_block');
   if(!block)continue;
   const existing=block.querySelector(':scope > .nch-card'),m=c.chat[id];
   const list=events.get(stamp(m))||m?.swipe_info?.map(sw=>events.get(stamp({...sw,is_user:m.is_user}))).find(Boolean)||[];
   const snap=m?.extra?.nocturne_position;
   const source=snap&&valid()&&book()?.games.find(x=>x.id===snap.id&&['active','done'].includes(x.status));
   const link=source&&(!snap.kind||snap.delayed)&&Number.isInteger(snap.ply)&&snap.ply>=0&&snap.ply<=source.moves.length&&keyFor(source,snap.ply)===snap.key;
   if(!list.length&&!link){existing?.remove();continue;}
   const verify=link&&!snap.kind&&source.mode!=='serious';
   const key=JSON.stringify([list.map(({g,kind})=>[g.id,g.status,g.mode,kind]),link?snap.key:null,!!verify]);
   if(existing?.dataset.version===key&&(!verify||shownAdvice.get(existing)===m.mes))continue;
   const el=document.createElement('div');el.className='nch-card';el.dataset.version=key;
   el.innerHTML=list.map(({g,kind})=>card(g,kind)).join('');
   if(link){
    const ply=snap.ply,pos=position(source,ply),move=ply?pos.history().at(-1):'';
    const title=ply?'К позиции после '+Math.ceil(ply/2)+(ply%2?'. ':'… ')+move:'К начальной позиции';
    el.innerHTML+=button('jump:'+source.id+':'+ply,title,'nch-jump');
    if(verify){
     shownAdvice.set(el,m.mes);
     const note=adviceNote(pos,m.mes);
     if(note){
      const label=document.createElement('small');label.className='nch-fact';
      label.textContent=note;el.append(label);
     }
    }
    if(!list.length)el.classList.add('nch-compact');
   }
   if(existing)existing.replaceWith(el);else block.append(el);
  }
 });
}
function schedule(){if(!raf)raf=requestAnimationFrame(paintCards);}
function store(move){save();schedule();render(move);}
function search(g,ply){
 const key=keyFor(g,ply);
 if(!cache.has(key)){
  if(cache.size>40)cache.delete(cache.keys().next().value);
  const task=engine.search(g,ply,3,true);
  cache.set(key,task);task.catch(()=>{if(cache.get(key)===task)cache.delete(key);});
 }
 return cache.get(key);
}
function unchanged(g,key,seq){
 return seq===token&&valid()&&game()===g&&g.status==='active'&&keyFor(g)===key;
}
function finish(g){
 g.finish=stamp(ctx().chat.at(-1));stop();v=empty();v.page='board';store();comments.offer(g);
}
async function drive(){
 const g=game();
 if(!valid()||g?.status!=='active')return;
 const n=g.moves.length,key=keyFor(g),seq=token;
 if(position(g).turn()===g.player){
  if(g.mode==='learn')search(g,n).catch(()=>{});
  return;
 }
 if(running===key)return;
 running=key;
 try{
  const learning=g.mode==='learn'&&n>0;
  if(learning){
   const before=await search(g,n-1);
   if(!unchanged(g,key,seq))return;
   const after=await search(g,n);
   if(!unchanged(g,key,seq))return;
   markError(g,n-1,before,after);
  }
  const action=await engine.search(g,n,g.mode==='serious'?3:g.level);
  if(!unchanged(g,key,seq))return;
  const move=play(g,'bot',action.best);
  if(!move)throw Error('Ход не прошёл проверку');
  running='';g.moveAnchor=stamp(ctx().chat.at(-1));delete g.insight;
  if(g.status==='done'){finish(g);return;}
  if(v.ply===null&&!v.review)clearBoard();
  store(move);
  if(g.mode==='learn'){
   const now=keyFor(g),found=await search(g,g.moves.length).catch(()=>null);
   if(!valid()||game()!==g||keyFor(g)!==now)return;
   if(found)g.insight=found;
  }
  comments.offer(g);
 }catch(e){
  if(unchanged(g,key,seq)){running='';v.error=e.message;render();warn(e.message);}
 }
}
async function hint(){
 const g=viewing(),ply=v.ply??g.moves.length;
 if(g.mode==='serious'&&g.status==='active'||position(g,ply).isGameOver())return;
 v.hint=!v.hint;v.error='';const state=v;
 render();if(!v.hint)return;
 try{
  const analysis=await search(g,ply);
  if(state!==v||!valid()||!v.hint||viewing()!==g||keyFor(g,v.ply??g.moves.length)!==analysis.key)return;
  v.analysis=analysis;render();
 }catch(e){if(v===state&&v.hint){v.hint=false;v.error=e.message;render();}}
}
function commit(uci,dragged=false){
 const g=game(),move=play(g,'user',uci);
 clearBoard();
 if(!move){render();return;}
 g.moveAnchor=stamp(ctx().chat.at(-1));
 if(g.status==='done'){finish(g);return;}
 comments.clear();store(dragged?null:move);void drive();
}
function canMove(){
 const g=game();
 return valid()&&visible()&&g?.status==='active'&&v.page==='board'&&!v.review&&v.ply===null&&!v.promote&&position(g).turn()===g.player;
}
function select(sq,from=v.selected,dragged=false){
 if(!canMove())return;
 const g=game(),p=position(g);
 if(from&&p.moves({square:from,verbose:true}).some(m=>m.to===sq)){
  if(p.get(from).type==='p'&&/[18]$/.test(sq)){v.promote=from+sq;render();}
  else commit(from+sq,dragged);
  return;
 }
 v.selected=from!==sq&&p.get(sq)?.color===g.player?sq:null;
 render();
}
function cancelDrag(){
 if(drag){drag.copy?.remove();drag.el.classList.remove('moving');drag=null;}
}
function startDrag(e){
 const el=e.target.closest('[data-square]');
 if(!el||!e.isPrimary||e.button!==0||!canMove())return;
 const from=el.dataset.square;
 if(position(game()).get(from)?.color!==game().player)return;
 drag={el,from,x:e.clientX,y:e.clientY,id:e.pointerId};
 el.setPointerCapture(e.pointerId);
}
function moveDrag(e){
 const d=drag;if(!d||d.id!==e.pointerId)return;
 if(!d.copy){
  if(Math.hypot(d.x-e.clientX,d.y-e.clientY)<6)return;
  d.copy=d.el.querySelector('svg').cloneNode(true);
  d.copy.classList.add('nch-floating');d.copy.style.width=d.el.clientWidth*1.18+'px';
  d.el.classList.add('moving');document.body.append(d.copy);
 }
 d.copy.style.left=e.clientX+'px';d.copy.style.top=e.clientY+'px';
}
function drop(e){
 if(!drag||drag.id!==e.pointerId)return;
 const {copy,el,from}=drag;cancelDrag();
 if(!copy)return;
 const r=el.parentElement.getBoundingClientRect(),black=(game().player==='b')!==v.flip;
 const sq=squareAt(Math.floor(8*(e.clientX-r.left)/r.width),Math.floor(8*(e.clientY-r.top)/r.height),black);
 if(sq)select(sq,from,true);else render();
}
function sendInvite(){
 const input=get('send_textarea'),send=get('send_but');
 if(!input||!send||input.value.trim()||get('noc-reply-bar'))return warn('Сначала отправь черновик или отмени цитату.');
 if(get('chat')?.classList.contains('noc-generating')||getComputedStyle(send).display==='none'||send.closest('.no-connection'))return warn('Дождись подключения и окончания ответа.');
 input.value='Сыграем в шахматы?';manual={scope,value:input.value};
 input.dispatchEvent(new Event('input',{bubbles:true}));
 send.click();hide();
}
function act(value){
 if(!valid())return;
 const [action,arg]=value.split(':'),b=collection(ctx(),true),g=current(b),board=viewing();
 if(action==='hide')return hide();
 if(action==='open'||action==='accept')return open();
 if(action==='history')return show('history');
 if(action==='jump'){
  const source=b.games.find(x=>x.id===arg),ply=Number(value.split(':')[2]);
  if(!source||!Number.isInteger(ply)||ply<0||ply>source.moves.length)return;
  show('board',source.status==='done'?source:null);
  v.ply=ply;render();return;
 }
 if(action==='review'){
  const past=b.games.find(x=>x.id===arg&&x.status==='done');
  if(past)show('board',past);return;
 }
 if(['player','level','mode'].includes(action)){
  const opts=g?.status==='pending'?g:b.options;
  opts[action]=action==='level'?Number(arg):arg;store();return;
 }
 if(action==='invite'&&!live(g))return sendInvite();
 if(['agree','decline','cancel'].includes(action)&&g?.status==='pending'){
  if(action==='cancel'&&g.by==='user'){g.status='cancelled';g.decided=Date.now();}
  else if(!decide(g,'user',action==='agree',null))return;
  save();schedule();if(g.status==='active')open();else hide();render();return;
 }
 if(!board)return;
 switch(action){
 case 'menu':v.page='menu';break;
 case 'back':v.page='board';break;
 case 'resign':v.page='resign';break;
 case 'confirm':if(board===g&&g.status==='active'){end(g,other(g.player),'Сдача');finish(g);}return;
 case 'undo':if(undoPair(g)){comments.clear();stop();save();open();}return;
 case 'flip':v.flip=!v.flip;break;
 case 'hint':return void hint();
 case 'retry':v.error='';render();if(board===g&&board.status==='active'&&position(g).turn()!==g.player)void drive();else void hint();return;
 case 'prev':case 'next':case 'end':case 'mistake':{
  const n=board.moves.length;
  const dest=action==='mistake'?Number(arg):action==='end'?n:(v.ply??n)+(action==='prev'?-1:1);
  clearBoard();v.ply=dest===n&&!v.review?null:Math.max(0,Math.min(n,dest));
  if(action==='mistake')return void hint();break;
 }
 case 'promote':if(v.promote)commit(v.promote+arg);return;
 }
 render();
}
function attach(){
 const chat=get('chat'),input=get('send_textarea');
 if(!chat||!input)return;
 if(!panel){
  panel=document.createElement('section');panel.id='nch';panel.hidden=true;panel.setAttribute('aria-label','Шахматная доска');
  panel.dataset.swipeIgnore='true';
  panel.addEventListener('pointerdown',startDrag);
  panel.addEventListener('pointermove',moveDrag);
  panel.addEventListener('pointerup',drop);
  panel.addEventListener('pointercancel',cancelDrag);
  panel.addEventListener('change',e=>{
   if(!valid())return;
   if(e.target.matches('[data-invites]')){book().invitations=e.target.checked;save();}
   if(e.target.matches('[data-chess-voice]')&&Object.hasOwn(voices,e.target.value)){
    comments.clear();book().voice=e.target.value;save();
   }
  });
  bar=document.createElement('button');bar.type='button';bar.id='nch-bar';bar.hidden=true;
  bar.dataset.swipeIgnore='true';bar.setAttribute('aria-controls','nch');
  bar.innerHTML=piece('n','w')+'<span></span><small></small><b>К доске</b><i aria-hidden="true"></i>';
  bar.onclick=()=>{if(valid()&&game()?.status==='active')open();};
  launcher=document.createElement('button');launcher.type='button';launcher.id='nch-launch';launcher.setAttribute('aria-label','Шахматы');launcher.innerHTML=piece('n','w');
  launcher.onclick=()=>visible()?hide():open();
 }
 if(panel.parentNode!==chat.parentNode)chat.before(panel);
 if(bar.parentNode!==chat.parentNode)chat.before(bar);
 if(launcher.parentNode!==input.parentNode)input.before(launcher);
 if(observed!==chat){
  observer?.disconnect();observed=chat;
  observer=new MutationObserver(records=>{if(records.some(r=>r.target===chat||r.target.classList?.contains('mes_block')))schedule();});
  observer.observe(chat,{childList:true,subtree:true});
 }
}
function refresh(){
 comments.reset();retryMoment=null;trigger=null;generation++;stop();scope=chatIdentity(ctx());ticket=null;manual=null;attach();hide();
 if(!launcher)return;
 launcher.hidden=!valid();schedule();
 if(valid()){render();void drive();}
}
function update(event){
 if(!event)return;
 save();schedule();
 if(event.status==='active')open();
 else{if(visible())hide();render();}
}
async function prepare(data){
 if(!valid()||!['normal','swipe','regenerate'].includes(data?.type)||data.json_schema)return;
 const moment=comments.prompt()||retryMoment;
 if(moment){ticket=promptFor(ctx(),data,{moment});return;}
 const c=ctx(),endIndex=c.chat.length-(data.type==='swipe'?1:0);
 const last=c.chat[endIndex-1],review=visible()&&v.page==='board'&&(v.review||v.ply!=null)?{game:viewing(),ply:v.ply}:null;
 const g=review?.game||game(),n=review?.ply??g?.moves?.length;
 let analysis=v.analysis;
 const seq=token,scopeAt=scope,request=++generation;
 if(g&&(review||g.status==='active')&&last?.is_user&&
  (g.mode!=='serious'||g.status==='done')&&!position(g,n).isGameOver()){
  // Bounded local analysis, so advice never depends on how she phrases the request.
  analysis=await Promise.race([search(g,n).catch(()=>null),new Promise(resolve=>setTimeout(resolve,1300))]);
 }
 if(!valid()||scope!==scopeAt||generation!==request)return;
 const stillReview=seq===token&&visible()&&v.page==='board'&&(v.review||v.ply!=null)?{game:viewing(),ply:v.ply}:null;
 ticket=promptFor(ctx(),data,{trigger,review:stillReview,analysis,activeBoard:visible()});
}
export function initChess(on){
 if(!document.createElement)return;
 refresh();
 window.addEventListener('resize',resize);
 if(globalThis.ResizeObserver&&get('sheld'))new ResizeObserver(resize).observe(get('sheld'));
 // Keep the composer and recent bubbles visible when a soft keyboard opens.
 const keyboard=()=>{if(visible()&&document.activeElement===get('send_textarea')&&window.visualViewport.height<window.innerHeight*.76&&get('sheld').clientWidth<680)hide();};
 window.visualViewport?.addEventListener('resize',keyboard);
 window.addEventListener('nocturne:scope-changed',refresh);
 document.addEventListener('click',e=>{
  if(!e.target.closest?.('#nch,.nch-card'))return;
  const btn=e.target.closest('button');
  if(btn?.dataset.board)act(btn.dataset.board);
  if(btn?.dataset.square)select(btn.dataset.square);
 });
 for(const name of ['CHAT_CHANGED','APP_READY','CHARACTER_SELECTED'])on(name,refresh);
 for(const name of ['MESSAGE_SWIPED','MESSAGE_UPDATED','MESSAGE_DELETED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED'])on(name,schedule);
 on('GENERATION_STARTED',(type,opts,dry)=>{
  if(dry)return;
  comments.started(type,opts,dry);
  trigger=opts?.automatic_trigger?'external_auto':type==='normal'&&get('send_textarea')?.value===''?'empty':null;
  generation++;ticket=null;retryMoment=null;
  if(valid()&&(type==='swipe'||type==='regenerate')){
   const snap=ctx().chat.at(-1)?.extra?.nocturne_position,g=game();
   if(snap?.kind&&g&&snap.id===g.id&&snap.key===keyFor(g)&&snap.done===(g.status==='done')){
    retryMoment=makeMoment(g,snap.kind);
   }
  }
 });
 on('GENERATE_AFTER_DATA',(data,dry)=>{
  const m=comments.prompt();
  if(!dry&&m&&Array.isArray(data?.prompt))data.prompt=[...data.prompt,{role:'user',content:m.cue}];
 });
 on('GENERATION_ENDED',()=>{comments.ended();retryMoment=null;});
 on('GENERATION_STOPPED',()=>{comments.ended();comments.clear();retryMoment=null;generation++;ticket=null;});
 for(const name of ['MESSAGE_SENT','MESSAGE_SWIPED','MESSAGE_DELETED','MAIN_API_CHANGED','CHATCOMPLETION_SOURCE_CHANGED'])on(name,comments.clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)comments.clear();});
 get('send_textarea')?.addEventListener('input',e=>{if(e.target.value)comments.clear();});
 on('MESSAGE_SENT',id=>{
  const c=ctx(),m=c.chat[id];
  const direct=!!manual&&manual.scope===scope&&m?.mes===manual.value;
  manual=null;
  if(id===c.chat.length-1)update(userSent(c,m,direct));
 });
 on('CHAT_COMPLETION_SETTINGS_READY',async data=>{
  try{await prepare(data);}catch{console.warn('[Nocturne] Chess context skipped');}
 });
 on('MESSAGE_RECEIVED',(id,type)=>{
  if(ticket?.index!==id)return;
  const pending=ticket;ticket=null;
  update(receive(ctx(),pending,id,type));schedule();
 });
}
