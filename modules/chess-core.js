import {tactics,focusOf,proposalNote,legalGuide,inventory} from './chess-tactics.js';
// Canonical game = initial position + legal UCI moves. Chat text has no write access.
import {Chess} from '../vendor/chess/chess.js';

export const modes={casual:'Обычная',learn:'Обучение',serious:'Серьёзная'};
export const levels=['Легко','Средне','Сложно','Максимум'];
export const names={p:'пешка',n:'конь',b:'слон',r:'ладья',q:'ферзь',k:'король'};
export const other=color=>color==='w'?'b':'w';
export const side=color=>color==='w'?'белые':'чёрные';
export const live=g=>g&&['pending','active'].includes(g.status);
export function createGame(by,opts={},now=Date.now()){
 return {id:Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join('-'),
  by,status:'pending',created:now,player:['w','b'].includes(opts.player)?opts.player:'w',
  mode:Object.hasOwn(modes,opts.mode)?opts.mode:'casual',
  level:Number.isInteger(opts.level)&&levels[opts.level]?opts.level:1,
  moves:[],errors:[]};
}
export function agree(game,who,yes,now=Date.now()){
 if(game?.status!=='pending'||!['user','bot'].includes(who)||game.by===who)return false;
 game.status=yes?'active':'declined';
 game.decided=now;
 return true;
}
export function moveUCI(pos,uci){
 if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci))throw Error('Некорректный ход');
 return pos.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
}
export function position(game,ply=game.moves.length){
 const pos=new Chess();
 for(const move of game.moves.slice(0,ply))moveUCI(pos,move);
 return pos;
}
export function end(game,winner,reason,now=Date.now()){
 if(game.status!=='active')return;
 game.status='done';game.winner=winner;game.reason=reason;game.ended=now;
}
export function play(game,who,uci,now=Date.now()){
 if(game?.status!=='active')return null;
 const pos=position(game);
 if(!['user','bot'].includes(who)||(who==='user')!==(pos.turn()===game.player)||pos.isGameOver())return null;
 let move;
 try{move=moveUCI(pos,uci);}catch{return null;}
 game.moves.push(move.lan);game.movedAt=now;delete game.moveAnchor;
 if(pos.isCheckmate())end(game,move.color,'Мат',now);
 else if(pos.isDraw())end(game,null,pos.isStalemate()?'Пат':pos.isThreefoldRepetition()?'Троекратное повторение':
  pos.isInsufficientMaterial()?'Недостаточно материала':'Правило 50 ходов',now);
 return move;
}
export function undoPair(game){
 if(game?.status!=='active'||game.mode==='serious')return false;
 const n=game.moves.length-(position(game).turn()===game.player?2:1);
 if(n<0)return false;
 game.moves.length=n;game.movedAt=-1;delete game.moveAnchor;
 game.errors=game.errors.filter(e=>e.ply<n);
 return true;
}
export function result(g){
 return g.winner==='w'?'1–0':g.winner==='b'?'0–1':'½–½';
}
export function score(book){
 const out={won:0,lost:0,draw:0,total:0};
 for(const g of book.games){
  if(g.status!=='done')continue;
  out.total++;out[!g.winner?'draw':g.winner===g.player?'won':'lost']++;
 }
 return out;
}
export function describe(move){
 if(!move)return '';
 return (move.isKingsideCastle()?'короткая рокировка':move.isQueensideCastle()?'длинная рокировка':
  names[move.piece]+' '+move.from+' → '+move.to+(move.captured?', взятие ('+names[move.captured]+')':'')+
  (move.isEnPassant()?' на проходе':'')+(move.promotion?', превращение ('+names[move.promotion]+')':''))+
  (move.san.endsWith('#')?', мат':move.san.endsWith('+')?', шах':'');
}
export function lineFor(pos,line){
 const p=new Chess(pos.fen()),moves=[];
 for(const uci of line.slice(0,4)){
  try{moves.push(moveUCI(p,uci));}catch{break;}
 }
 return moves;
}
export function lesson(pos,line){
 const [first,reply]=lineFor(pos,line);
 if(!first)return '';
 const after=new Chess(first.after);
 let why='';
 if(first.san.endsWith('#'))why='Это мат.';
 else if(first.isKingsideCastle()||first.isQueensideCastle())why='Король уходит из центра, ладья входит в игру.';
 else if(pos.isCheck())why='Так можно выйти из-под шаха.';
 else if(first.san.endsWith('+'))why='На шах придётся ответить.';
 else if(first.isEnPassant())why='Можно взять пешку на проходе.';
 else if(first.captured)why='Под боем '+names[first.captured]+' на '+first.to+'.';
 else{
  const targets=after.board().flat().filter(p=>p&&p.color!==first.color&&p.type!=='p'&&after.attackers(p.square,first.color).includes(first.to));
  if(targets.length)why='Под ударом '+targets.map(p=>names[p.type]+' '+p.square).join(', ')+'.';
  else if(['n','b'].includes(first.piece)&&['1','8'].includes(first.from[1]))why='Фигура выходит с начальной горизонтали.';
  else if(first.piece==='p'&&['e4','e5','d4','d5'].includes(first.to))why='Пешка занимает центр.';
 }
 return [describe(first)+'.',why,reply?'Возможный ответ — '+reply.san+'.':''].filter(Boolean).join(' ');
}
export function markError(g,ply,before,after){
 if(!before||!after||before.key!==keyFor(g,ply)||after.key!==keyFor(g,ply+1)||before.best===g.moves[ply]||!Number.isFinite(before.cp)||!Number.isFinite(after.cp))return;
 const loss=before.cp+after.cp;
 if(loss<130||g.errors.some(e=>e.ply===ply))return;
 const best=lineFor(position(g,ply),[before.best])[0],reply=lineFor(position(g,ply+1),[after.best])[0];
 if(!best||!reply)return;
 const kind=reply.san.endsWith('#')?'мат в один ход':reply.captured?'взятие в ответ':reply.san.endsWith('+')?'шах в ответ':'потеря преимущества';
 g.errors.push({ply,best:best.lan,reply:reply.lan,kind,loss:Math.round(loss)});
}
export function keyFor(game,ply=game.moves.length){
 return [game.id,ply,game.moves.slice(0,ply).join(' ')].join(':');
}
export function notation(pos){
 return pos.history().map((san,i)=>i%2?san:(1+i/2)+'. '+san).join(' ');
}
export function chessTopic(s){
 return focusOf(s).squares.length>0||/шахмат|шах(?:ом|а|у|\b|[?!. ]|$)|рокиров|ферз|пешк|кон[её]м|слон(?:ом|а|у|е|ы|ов)?(?![а-яё])|ладь[яёй]|(?:мой|твой|какой|этот|последний|лучший) ход|подска(?:ж(?:и|ешь)|зк[ау])(?: ход|[?!. ]*$)|нам[её]к|куда ходить|разбер[её]м ход|как (?:пойти|сыграть)|под боем|(?:моя|твоя) очередь|зевнул|партии|партия|доске|позици[яию]/iu.test(s||'');
}
// Interpolate only validated board data. No player names, calendar entries or chat excerpts.
export function boardContext(game,{ply=game.moves.length,review=false,analysis,topic=false,reaction=false,book,pair,focus}={}){
 const pos=position(game,ply),moves=pos.history({verbose:true}),last=moves.at(-1);
 const ended=game.status==='done',serious=game.mode==='serious'&&!ended;
 const parts=[
  '[NOCTURNE:BOARD] '+(ended?'Партия завершена. Итог '+result(game)+' · '+game.reason+'.': 'Партия идёт параллельно с перепиской.'),
  'Ты играешь за '+side(other(game.player))+', собеседница за '+side(game.player)+'. Режим «'+modes[game.mode]+'».',
  review?'Сейчас вместе разбираете позицию под номером '+ply+' (счёт в полуходах). Это просмотр, партия не меняется.':'',
  'На доске '+(notation(pos)||'начальная позиция')+'.',
  last?'Последний ход '+(last.color===game.player?'её':'твой')+' — '+describe(last)+'.':'',
  (!ended||review)&&!pos.isGameOver()?'Ходят '+side(pos.turn())+(pos.inCheck()?', король под шахом.':'.'):'',
  'FEN '+pos.fen(),
  inventory(pos),
  (!ended||review)&&last?tactics(pos,last,game.player,{details:topic||review,reaction,serious}):'',
  'Вы оба видите доску и все ходы. Не проси показать позицию или ход. Варианты обсуждай как возможные, ходы делаются на доске. Обычная беседа продолжается свободно. Если она о другом, шахматы оставь за кадром.'
 ];

 const line=analysis?.key===keyFor(game,ply)&&(topic||review||pos.turn()===game.player)&&!(ended&&!review)?lineFor(pos,analysis.line):[];
 if(serious)parts.push('До конца серьёзной партии сохраняй интригу, без подсказок.');
 if((topic||review)&&!serious){
  parts.push(proposalNote(pos,pair));
  if(!line.length)parts.push('Проверенного варианта сейчас нет, не называй ход лучшим.');
 }
 // Проверенный ход лежит про запас при любом сообщении: просьбу о совете не нужно угадывать по словам.
 if(!serious&&line.length){
   parts.push('Если она сейчас просит совет или помощь, в любых словах, опирайся на этот вариант. Если не просит, сама подсказка не нужна, просто поддерживай разговор.');
   parts.push('Проверенный вариант для разбора, ещё НЕ сыгран — '+line.map(m=>m.san).join(' ')+'. '+lesson(pos,analysis.line));
   parts.push('Если она просит выбрать ход за неё, опирайся на первый ход варианта ('+line[0].san+'). В вопросе о конкретной фигуре отличай её возможности от общего совета. Легальность остальных ходов не делает их хорошими советами. Не рекомендуй отдавать фигуру ради эффектного шаха.');
 }
 if((topic||review)&&!serious){
  parts.push('Если она просит намёк, дай одну короткую зацепку. Объясняй как партнёр. Прямой ответ давай по просьбе.');
  const error=game.errors.find(e=>e.ply===ply||(!review&&ply-e.ply<=2&&ply>e.ply));
  if(error)parts.push('Она сыграла '+game.moves[error.ply]+'. Сильнее было '+error.best+'. Возможный ответ на сыгранное — '+error.reply+'.');
  if(book){
   const counts=new Map();
   for(const g of book.games)for(const e of g.errors)counts.set(e.kind,(counts.get(e.kind)||0)+1);
   const frequent=[...counts].filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1])[0];
   if(frequent)parts.push('В ваших разборах повторялось — '+frequent[0]+'.');
  }
 }
 // Факты о ходах нужны при любой формулировке: по одному FEN модель угадывает.
 if(!serious&&(!ended||review))parts.push(legalGuide(pos,focus));
 return parts.filter(Boolean).join('\n');
}
