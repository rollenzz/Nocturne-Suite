import {voice,voices} from './chess-talk.js';
import {piece,icon} from './chess-art.js';
import {current} from './chess-bridge.js';
import {live,position,names,side,modes,levels,score,result,describe,lesson,lineFor,other} from './chess-core.js';
export const esc=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[k]);
export const button=(act,html,cls='',disabled=false,title='')=>'<button type="button" class="'+cls+'" data-board="'+esc(act)+'" '+(disabled?'disabled ':'')+(title?'title="'+esc(title)+'" aria-label="'+esc(title)+'"':'')+'>'+html+'</button>';
const tool=(act,img,title,disabled)=>button(act,icon(img),'nch-tool',disabled,title);
const header=(title,left='')=>'<div class="nch-row nch-head">'+left+'<strong>'+title+'</strong>'+tool('hide','down','Свернуть доску')+'</div>';
const date=t=>new Date(t).toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
const time=t=>new Date(t).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const options=(key,title,list,value)=>'<div class="nch-label">'+title+'</div><div class="nch-options">'+Object.entries(list).map(([v,s])=>button(key+':'+v,s,String(value)===v?'chosen':'')).join('')+'</div>';
const desc={casual:'Игра без часов. Можно попросить подсказку.',learn:'Разбираем неточности и ищем сильные ходы.',serious:'Максимальная сила. Без подсказок и возврата ходов.'};
const titleFor=g=>g.status==='done'?(g.winner?g.winner===g.player?'Победа':'Поражение':'Ничья')+' · '+result(g):'Игра идёт';
export function card(g,kind){
 const pending=g.status==='pending',incoming=g.by==='bot';
 const title=kind==='end'?titleFor(g):kind==='start'?'Партия началась':pending?'Шахматная партия':g.status==='declined'?'В другой раз':g.status==='cancelled'?'Приглашение отменено':g.invite===g.decision?'Приглашение принято':'Приглашение в шахматы';
 if(!pending&&kind!=='end')return '<div class="nch-row nch-tag">'+piece('n','w')+'<span>'+esc(title)+(kind==='start'?' · '+time(g.decided):'')+'</span>'+(kind==='start'&&g.status==='active'?button('open','К доске'):'')+'</div>';
 const detail=kind==='end'?g.reason+' · '+time(g.ended):incoming?'Выбери цвет и режим':'Ждём ответа';
 const control=kind==='end'?button('review:'+g.id,'Разобрать','nch-primary'):incoming?button('accept','Принять','nch-primary')+button('decline','В другой раз'):button('cancel','Отменить');
 return '<div class="nch-row">'+piece('n','w')+'<div><b>'+esc(title)+'</b><small>'+esc(detail)+'</small></div></div>'+(control?'<div class="nch-row">'+control+'</div>':'');
}
function talkControl(b){
 return '<label class="nch-talk"><span>Сам пишет<small>1 запрос за реплику</small></span><select data-chess-voice aria-label="Реплики во время партии">'+
  Object.entries(voices).map(([v,label])=>'<option value="'+v+'"'+(voice(b)===v?' selected':'')+'>'+label+(v==='natural'?' · 10+1':v==='calm'?' · 5+1':'')+'</option>').join('')+'</select></label>';
}
function setup(b,name,g){
 const incoming=g?.status==='pending'&&g.by==='bot',o=incoming?g:b.options;
 return header(incoming?'Приглашение':'Новая партия',tool('history','history','История партий'))+
 '<div class="nch-inner"><div class="nch-intro">'+piece('n','w')+'<div><b>'+esc(name)+'</b><small>Без часов · Stockfish 19</small></div></div>'+
 options('player','Твой цвет',{w:piece('k','w')+'Белые',b:piece('k','b')+'Чёрные'},o.player)+
 options('mode','Режим',modes,o.mode)+'<small class="nch-sub">'+desc[o.mode]+'</small>'+
 (o.mode==='serious'?'':options('level','Сложность',levels,o.level))+
 '<div class="nch-row nch-actions">'+(incoming?button('decline','Отказаться'):'')+button(incoming?'agree':'invite',incoming?'Начать партию':'Отправить приглашение','nch-primary')+'</div>'+
 talkControl(b)+(incoming?'':'<label class="nch-opt"><input type="checkbox" data-invites '+(b.invitations?'checked':'')+'> Может приглашать меня сам</label>')+'</div>';
}
function history(b){
 const sc=score(b);
 return header('История партий',tool('open','back','Назад'))+'<div class="nch-inner"><div class="nch-score">'+
 [['Победы',sc.won],['Ничьи',sc.draw],['Поражения',sc.lost]].map(([k,n])=>'<div><b>'+n+'</b>'+k+'</div>').join('')+'</div>'+
 (sc.total?b.games.slice().reverse().filter(g=>g.status==='done').map(g=>button('review:'+g.id,
 '<span>'+titleFor(g)+'</span><small>'+date(g.ended)+' · '+g.moves.length+' полуходов</small>'+icon('next'),'nch-entry')).join(''):'<p>Здесь появятся сыгранные партии.</p>')+'</div>';
}
export function geometry(s,black){
 const x=s.charCodeAt(0)-97,y=8-Number(s[1]);
 return black?[7-x,7-y]:[x,y];
}
export function squareAt(x,y,black){
 if(x<0||x>7||y<0||y>7)return '';
 return 'abcdefgh'[black?7-x:x]+(black?y+1:8-y);
}
function board(pos,g,v,black,last,hint){
 const dest=v.selected?pos.moves({square:v.selected,verbose:true}):[];
 let squares='';
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const sq=squareAt(x,y,black),p=pos.get(sq),move=dest.find(m=>m.to===sq);
  const mark=[(x+y)%2?'dark':'light',last&&[last.from,last.to].includes(sq)?'last':'',sq===v.selected?'selected':'',
   p?.type==='k'&&p.color===pos.turn()&&pos.isCheck()?'check':'',move?(move.captured?'take':'dot'):''].join(' ');
  squares+='<button type="button" class="nch-cell '+mark+'" data-square="'+sq+'" aria-label="'+sq+(p?' '+side(p.color)+' '+names[p.type]:'')+'">'+
   (x===0?'<i>'+sq[1]+'</i>':'')+(y===7?'<em>'+sq[0]+'</em>':'')+(p?piece(p.type,p.color):'')+'</button>';
 }
 let arrow='';
 if(hint){
  const [x,y]=geometry(hint.from,black),[u,w]=geometry(hint.to,black);
  const deg=Math.atan2(w-y,u-x)*180/Math.PI,len=Math.hypot(u-x,w-y)*100-15;
  arrow='<svg class="nch-arrow" viewBox="0 0 800 800"><g transform="translate('+(x*100+50)+' '+(y*100+50)+')rotate('+deg+')"><path d="M0 -9H'+(len-41)+'v-17L'+len+' 0l-41 26v-17H0Z"/></g></svg>';
 }
 return '<div class="nch-grid" data-swipe-ignore="true">'+squares+arrow+'</div>';
}
function menu(g,review,b){
 const active=g.status==='active';
 return header('Партия',tool('back','back','Назад'))+'<div class="nch-inner nch-list">'+
  '<small>'+modes[g.mode]+' · '+(g.mode==='serious'?levels[3]:levels[g.level])+' · Ты за '+side(g.player)+'</small>'+
  talkControl(b)+button('flip',icon('flip')+'Перевернуть доску')+
  (active&&g.mode!=='serious'?button('undo',icon('undo')+'Вернуть мой ход','',g.moves.length<1+(g.player==='b'?1:0)):'')+
  button('history',icon('history')+'История и счёт')+
  (active?button('resign',icon('flag')+'Сдаться','danger'):button('open',review?'К текущей партии':'Новая партия','nch-primary'))+'</div>';
}
export function renderPanel(b,v,name){
 const currentGame=current(b),g=v.review||currentGame;
 if(v.page==='history')return history(b);
 if(!v.review&&(!live(g)||g.status==='pending')&&v.page==='home'){
  if(g?.status==='pending'&&g.by==='user')return header('Приглашение')+'<div class="nch-inner"><p>Приглашение отправлено. Ждём ответа.</p>'+button('cancel','Отменить приглашение')+'</div>';
  return setup(b,name,g);
 }
 if(v.page==='menu')return menu(g,v.review,b);
 if(v.page==='resign')return header('Сдаться?',tool('back','back','Назад'))+'<div class="nch-inner"><p>Партия закончится поражением.</p><div class="nch-row">'+button('back','Продолжить')+button('confirm','Сдаться','danger')+'</div></div>';
 const ply=v.ply??g.moves.length,pos=position(g,ply),last=pos.history({verbose:true}).at(-1),black=(g.player==='b')!==v.flip;
 const review=!!v.review||v.ply!=null,ended=g.status==='done',myTurn=pos.turn()===g.player;
 const caption=review?'Разбор · '+ply+' / '+g.moves.length:ended?titleFor(g):myTurn?'Твой ход':esc(name)+' думает…';
 const status=caption+(pos.isCheck()&&!pos.isGameOver()?' · Шах':'');
 const hint=v.hint&&v.analysis?lineFor(pos,v.analysis.line)[0]:null;
 const error=g.errors.find(e=>e.ply===(review?ply:g.moves.length-2));
 let note='';
 if(v.error)note=button('retry','Повторить расчёт')+' '+esc(v.error);
 else if(v.hint)note=hint?esc(lesson(pos,v.analysis.line)):'Ищу продолжение…';
 else if(ended&&!review)note=esc(g.reason)+' · '+button('review:'+g.id,'Разобрать')+button('open','Новая партия');
 else if(error&&(review||g.mode==='learn'))note=button('mistake:'+error.ply,'Разбор · '+esc(error.kind));
 else if(v.notice)note=esc(v.notice);
 const trail=pos.history().map((s,i)=>(i%2?'':(1+i/2)+'. ')+s).slice(-5).join('  ');
 const canHelp=(g.mode!=='serious'||ended)&&(review||myTurn)&&!pos.isGameOver();
 const choose=v.promote?'<div class="nch-promote">'+['q','r','b','n'].map(t=>button('promote:'+t,piece(t,g.player),'',false,names[t])).join('')+'</div>':'';
 return '<div class="nch-row nch-head">'+(review?tool('open','back','Вернуться'):piece('k',other(g.player)))+'<strong aria-live="polite">'+status+'</strong>'+tool('menu','more','Действия')+tool('hide','down','Свернуть доску')+'</div>'+
  '<div class="nch-stage">'+board(pos,g,v,black,last,hint)+choose+'</div>'+
  (note?'<div class="nch-note">'+note+'</div>':'')+
  '<div class="nch-row nch-foot">'+button('hint',icon('hint'),'nch-tool'+(v.hint?' chosen':''),!canHelp,'Подсказка')+
  '<span>'+esc(trail||'Начальная позиция')+'</span>'+
  tool('prev','back','Назад на ход',ply===0)+tool('next','next','Вперёд на ход',ply===g.moves.length)+
  (review?tool('end','end','К последнему ходу'):tool('flip','flip','Перевернуть'))+'</div>';
}
