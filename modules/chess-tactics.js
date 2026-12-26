import {Chess} from '../vendor/chess/chess.js';

const value={q:9,r:5,b:3,n:3};
const subject={q:'ферзь',r:'ладья',b:'слон',n:'конь',p:'пешка',k:'король'};
const object={q:'ферзя',r:'ладью',b:'слона',n:'коня'};
const owner=(piece,mine)=>!mine?'её':piece==='p'||piece==='r'?'твоя':'твой';

// A geometric attack alone can be misleading (e.g. an absolutely pinned
// knight). Verify the capture on a disposable board with the attacker to move.
// No null move is played in the actual game or while a king is in check.
export function threats(pos,last){
 if(!last||pos.isCheck()||pos.isGameOver())return [];
 const candidates=[];
 for(const target of pos.board().flat()){
  if(!target||target.color===last.color||!value[target.type])continue;
  for(const from of pos.attackers(target.square,last.color)){
   candidates.push({from,piece:pos.get(from).type,target:target.type,to:target.square});
  }
 }
 if(!candidates.length)return [];
 const before=new Chess(last.before),probe=new Chess(pos.fen());
 probe.setTurn(last.color);
 const hits=[];
 for(const item of candidates){
  const {from,to,target}=item;
  const fresh=from===last.to||!before.attackers(to,last.color).includes(from);
  if(!fresh&&target!=='q')continue;
  if(!probe.moves({square:from,verbose:true}).some(m=>m.to===to&&m.captured===target))continue;
  hits.push({...item,fresh});
 }
 return hits.sort((a,b)=>Number(b.target==='q')-Number(a.target==='q')||Number(b.fresh)-Number(a.fresh)||value[b.target]-value[a.target]);
}

// Calculate an actual capture / recapture rather than claiming that a
// geometric defender can recapture. This line is hypothetical and opt-in.
export function exchange(pos,hit){
 const take=pos.moves({square:hit.to,verbose:true}).find(m=>m.to===hit.from&&m.captured);
 if(!take)return '';
 const after=new Chess(take.after);
 const reply=after.moves({verbose:true}).find(m=>m.to===hit.from&&m.captured===hit.target);
 if(!reply)return '';
 const warning=value[hit.target]>(value[take.captured]??1)&&!take.promotion
  ?' За менее ценную фигуру в этой линии отдаётся '+subject[hit.target]+'. Не выдавай это за спасение фигуры.':'';
 return 'Возможный размен, ещё не сыгран — '+take.san+' '+reply.san+
  '. На '+hit.from+' может взять в ответ '+subject[reply.piece]+' с '+reply.from+'.'+warning;
}

export function tactics(pos,last,player,{details=false,reaction=false,serious=false}={}){
 if(!last||pos.isGameOver())return '';
 const mine=last.color!==player;
 const facts=[];
 if(pos.isCheck())facts.push(mine?'Ты дал ей шах.':'Она дала тебе шах.');
 else{
  const hits=threats(pos,last).slice(0,2);
  for(const hit of hits){
   const {piece,from,target,to}=hit;
   const who=owner(piece,mine),whose=mine?'её':target==='r'?'твою':'твоего';
   facts.push(who[0].toUpperCase()+who.slice(1)+' '+subject[piece]+' на '+from+' атакует '+whose+' '+object[target]+' на '+to+'.');
  }
  if(hits.length){
   facts.push('Фигура под ударом всё ещё на доске. Не считай её потерянной.');
   if(details&&!serious)for(const hit of hits)facts.push(exchange(pos,hit));
  }
 }
 if(reaction&&mine&&(facts.length||last.captured)){
  facts.push('Её короткая реакция может относиться к твоему ходу. Ты видишь, что случилось. Откликнись как соперник, без расспросов о ходе и непрошеных советов.');
 }
 return facts.filter(Boolean).join(' ');
}

// A bare reaction is ambiguous. Only give it extra emphasis right after
// a move, with a matching chat anchor. Explicit chess questions work anytime.
export function freshBoard(g,previous,visible,now=Date.now()){
 if(!g?.moves?.length||g.status!=='active')return false;
 if(!g.movedAt)return visible;
 const age=now-g.movedAt;
 return age>=0&&age<=180000&&(!g.moveAnchor||g.moveAnchor===previous);
}
export function briefReaction(s){
 const t=String(s||'').trim().toLowerCase();
 if(!t||t.length>48)return false;
 const words=t.replace(/[^а-яёa-z0-9]+/gu,' ').trim();
 if(!words)return /[😱😭😵🥲😳😨😰🙈🫣🫠😩🥺😬😶🤨💀😢😫🙀😧]/u.test(t);
 return /^(?:(?:ой|блин|ну|ах|да|бля|аа+) )?(?:о+ не+т+|не+т+|да блин|нит+|нее+т*|ой|ой ой|упс|оу|ой ой ой|всё|все|кошмар|блин|бля(?:ть|дь)?|капец|пиздец|ну ты да[её]шь|ты чего|ты что|зачем|вот ты гад|ай|аа+|караул|жесть|вот это да|что ты (?:сделал|наделал)|ну спасибо)$/u.test(words);
}
export function quickHelp(s){
 const t=String(s||'').trim().toLowerCase().replace(/[^а-яёa-z0-9]+/gu,' ').trim();
 return /^(?:(?:ну|и|а|блин|ой|о нет) )*(?:(?:что|че|чё) (?:(?:мне|теперь|тут|здесь|сейчас) ){0,2}(?:делать|ходить)|как (?:мне )?(?:быть|спастись|выкрутиться)|куда (?:мне )?(?:идти|пойти)|(?:как|что) (?:тут |здесь )?(?:будет )?лучше|спасай|помоги|выручай|как е[её] спасти|есть выход)(?: пожалуйста)?$/u.test(t);
}

// Extract only board coordinates and piece types, never copy chat into instructions.
const files={'а':'a','б':'b','в':'b','с':'c','ц':'c','д':'d','е':'e','ф':'f','г':'g','н':'h','х':'h'};
const square=s=>(files[s[0]]||s[0])+s[1];
const coordinates=s=>Array.from(String(s||'').toLowerCase().matchAll(/(?<![а-яё])[a-hабвсцдефгнх][1-8](?![0-9])/gu));
const coords=s=>coordinates(s).map(m=>square(m[0]));
const types={b:/слон(?:а|ом|у|ы|ов|ами|е)?(?![а-яё])/u,q:/ферз[а-яё]*/u,n:/кон(?:ь|я|ю|ём|ем|и|ей|ями|е)(?![а-яё])/u,
 r:/ладь[а-яё]*/u,k:/корол[а-яё]*/u,p:/пеш(?:к[а-яё]*|ек)/u};
export function focusOf(s){
 const t=String(s||'').toLowerCase();
 return {squares:[...new Set(coords(t))],pieces:Object.keys(types).filter(k=>types[k].test(t))};
}
export function proposal(s){
 const found=coordinates(s);
 if(found.length!==2)return null;
 // Two named squares may be separate pieces, not a proposed move.
 const between=String(s).slice(found[0].index+2,found[1].index);
 if(!/^\s*(?:на|→|[-–—>]+|x|:|×|бер[её]т|бь[её]т|взять)?\s*$/iu.test(between))return null;
 return found.map(m=>square(m[0]));
}
const colorWord=p=>p.color==='w'?(p.type==='p'||p.type==='r'?'белая':'белый'):(p.type==='p'||p.type==='r'?'чёрная':'чёрный');
const occupied=(pos,sq)=>{const p=pos.get(sq);return sq+' — '+(p?colorWord(p)+' '+subject[p.type]:'свободно');};
export function proposalNote(pos,pair){
 if(!pair)return '';
 const [from,to]=pair;
 const candidate=pos.moves({square:from,verbose:true}).find(m=>m.to===to);
 if(!candidate)return 'Ход '+from+' → '+to+' сейчас недоступен. '+occupied(pos,from)+', '+occupied(pos,to)+'. Других причин не придумывай.';
 return 'Она рассматривает ход '+subject[candidate.piece]+' '+from+' → '+to+' ('+candidate.san+'). Он легален, ещё не сделан. Оцени именно его. Не меняй координаты.';
}

// Include the first friendly blocker in each ray of a piece under discussion.
// The full legal set below (including pins and check evasions) comes from chess.js.
function blocks(pos,unit){
 const hits=[];
 if(!'qbr'.includes(unit.type))return hits;
 for(const x of [-1,0,1])for(const y of [-1,0,1]){
  if((!x&&!y)||(unit.type==='b'&&(!x||!y))||(unit.type==='r'&&x&&y))continue;
  let f=unit.square.charCodeAt(0)+x,r=Number(unit.square[1])+y;
  while(f>=97&&f<=104&&r>=1&&r<=8){
   const sq=String.fromCharCode(f)+r,p=pos.get(sq);
   if(p){if(p.color===unit.color)hits.push(sq);break;}
   f+=x;r+=y;
  }
 }
 return hits;
}
function bySource(pos){
 const moves=new Map();
 for(const m of pos.moves({verbose:true})){
  if(!moves.has(m.from))moves.set(m.from,[]);
  moves.get(m.from).push(m.to+(m.promotion?'='+m.promotion.toUpperCase():''));
 }
 return moves;
}
function options(p,targets=[]){
 return subject[p.type]+' '+p.square+' → '+(!targets.length?'нет ходов':(targets.length===1?'только ':'')+targets.join(', '));
}
export function legalGuide(pos,focus={squares:[],pieces:[]}){
 if(pos.isGameOver())return 'В этой позиции игра окончена. Ходов нет.';
 const units=pos.board().flat().filter(Boolean),moves=bySource(pos),side=pos.turn();
 const asked=new Set(focus.squares),details=[],others=[];
 const specified=new Set(units.filter(p=>p.color===side&&asked.has(p.square)).map(p=>p.type));
 for(const p of units){
  const targeted=asked.has(p.square)||(p.color===side&&!specified.has(p.type)&&focus.pieces.includes(p.type));
  if(!targeted){
   if(moves.has(p.square))others.push(options(p,moves.get(p.square)));
   continue;
  }
  if(p.color!==side){details.push(occupied(pos,p.square)+', сейчас ход другого цвета');continue;}
  const blockers=blocks(pos,p).map(sq=>occupied(pos,sq));
  details.push(options(p,moves.get(p.square))+(blockers.length?'. Дальше мешают свои фигуры ('+blockers.join(', ')+')':''));
 }
 for(const p of asked)if(!pos.get(p))details.push(occupied(pos,p));
 return ['Легальные ходы сейчас по исходным полям. Для каждого хода используй только пару из одной строки. Не переноси ход на другую одноимённую фигуру или из будущей позиции.',
  ...others,details.length?'По вопросу о позиции — сначала ответь о названных фигурах.':'',...details].filter(Boolean).join('\n');
}

// A small, factual annotation for recognizable immediate recommendations.
// Resolve against the message's snapshot only. Never change a delivered swipe.
export function adviceNote(pos,text){
 if(typeof text!=='string'||pos.isGameOver())return '';
 const matches=coordinates(text);
 for(const [i,m] of matches.entries()){
  const to=square(m[0]),unit=pos.get(to);
  if(!unit||unit.color!==pos.turn())continue;
  const tail=text.slice(m.index+2,m.index+60).split(/[.!?;\n]/)[0];
  if(/не (?:по|с|вы|про|мо|хо|до|ту)|нельзя|занят|невозмож|недоступ|меша|стоит|закры|блокир|сво[яй]|после|если|когда/iu.test(tail))continue;
  const before=text.slice(Math.max(0,m.index-150),m.index).toLowerCase();
  const clause=before.split(/[.!?;\n]/).at(-1);
  if(/(?:^|\s)(?:не|нельзя|невозможно|если|после|потом|тогда|затем|когда|пока|позже|через)(?:\s|$)|невозмож|недоступ|занят|сто[ия]т|меша|закры|блокир|освобод|защи[тщ]|атаку/iu.test(clause))continue;
  const lead=clause.replace(/[a-hабвсцдефгнх][1-8]\s+или\s+(?:на\s+)?$/u,'');
  const direct=/(?:^|[\s,—])(?:выве(?:ди|сти)|постав(?:ить|ь)|переве(?:ди|сти)|передвин(?:ь|уть)|с?ходи|пой(?:ди|ти)|сыгра(?:й|ть)|двин(?:ь|уть)|отведи|уведи|увести|прыг(?:ни|нуть)|иди)\s+(?:(?:его|её|ее|им|ей|сво[а-яё]*|слон[а-яё]*|кон[а-яё]*|ферз[а-яё]*|корол[а-яё]*|ладь[а-яё]*|пешк[а-яё]*|с|[a-hабвсцдефгнх][1-8])\s+){0,4}на\s*$/u.test(lead);
  const prev=matches[i-1];
  const from=prev&&square(prev[0]);
  const between=prev&&text.slice(prev.index+2,m.index);
  const explicit=from&&pos.get(from)?.color===pos.turn()&&(!between||/^\s*(?:→|[-–—]|на)\s*$/iu.test(between));
  if(!direct&&!explicit)continue;
  let source;
  if(explicit)source=from;
  else if(lead===clause&&prev&&prev.index>=m.index-150&&pos.get(from)?.color===pos.turn()){
   const intro=text.slice(Math.max(0,prev.index-32),prev.index).toLowerCase();
   if(types[pos.get(from).type].test(intro))source=from;
  }
  const note=occupied(pos,to);
  if(!source||source===to)return note;
  const targets=bySource(pos).get(source)||[];
  const p={...pos.get(source),square:source};
  return note+' · '+(targets.length<=3?options(p,targets):subject[p.type]+' '+source+' → '+to+' не ходит');
 }
 return '';
}

// Словесный список фигур: модели часто путают FEN и «возвращают» снятые фигуры.
export function inventory(pos){
 const units=pos.board().flat().filter(Boolean);
 const list=color=>units.filter(p=>p.color===color).map(p=>subject[p.type]+' '+p.square).join(', ');
 return 'Сейчас на доске только эти фигуры. Белые: '+list('w')+'. Чёрные: '+list('b')+'. Остальные сняты.';
}
