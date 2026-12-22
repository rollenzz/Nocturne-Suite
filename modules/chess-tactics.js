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

// Normalize only coordinates, not arbitrary chat text. Some phones mix
// Cyrillic and Latin letters within one proposed move.
export function proposal(s){
 const map={'а':'a','в':'b','с':'c','е':'e','н':'h'};
 const coords=String(s||'').toLowerCase().match(/[a-hавсен][1-8](?![0-9])/gu);
 return coords?.length===2?coords.map(s=>(map[s[0]]||s[0])+s[1]):null;
}
export function proposalNote(pos,pair){
 if(!pair)return '';
 const [from,to]=pair;
 const candidate=pos.moves({square:from,verbose:true}).find(m=>m.to===to);
 if(!candidate)return 'Ход '+from+' → '+to+' сейчас недоступен. Не выдумывай причину.';
 return 'Она рассматривает ход '+subject[candidate.piece]+' '+from+' → '+to+' ('+candidate.san+'). Он легален, ещё не сделан. Оцени именно его. Не меняй координаты.';
}
