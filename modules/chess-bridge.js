import {VERSION} from './version.js';
import {freshBoard,briefReaction,quickHelp,proposal,focusOf} from './chess-tactics.js';
import {addMoment} from './chess-talk.js';
import {suiteActive,chatIdentity} from './scope.js';
import {agree,createGame,boardContext,live,chessTopic,modes,other,side,result,score,keyFor} from './chess-core.js';

export function collection(c,create=false){
 if(!suiteActive(c))return null;
 const root=c.extensionSettings.nocturne_suite,key=chatIdentity(c);
 if(create){
  root.chess??={};
  root.chess[key]??={games:[],options:{player:'w',level:1,mode:'casual'},invitations:true};
 }
 return root.chess?.[key];
}
export const current=b=>b?.games?.at(-1);
export const stamp=m=>m?.send_date!=null?JSON.stringify([m.is_user,m.send_date,m.gen_started??null]):null;
export function invite(b,by,m){
 if(live(current(b)))return null;
 const g=createGame(by,b.options);
 g.invite=stamp(m);b.games.push(g);
 return g;
}
export function decide(g,actor,yes,m){
 if(!agree(g,actor,yes))return false;
 g.decision=stamp(m)||g.invite;return true;
}
export function userAction(value){
 const t=value.trim().toLowerCase();
 if(/^(?:нет|не хочу|не сейчас|в другой раз|давай позже|откажусь)[.!, )]*$/u.test(t))return 'decline';
 if(/^(?:да|давай|согласна|сыграем|играем|поехали|хочу|погнали|принимаю)(?: в шахматы)?[.!, )]*$/u.test(t))return 'accept';
 if(/^(?:ну |а )?(?:давай(?: сыграем)?|сыграем|го|хочешь (?:сыграть|поиграть)|поиграем) (?:партию )?в шахматы[?!. )]*$/u.test(t))return 'invite';
 return null;
}
export function userSent(c,m,manual=false){
 if(!suiteActive(c)||!m?.is_user||m.is_system||typeof m.mes!=='string')return null;
 const action=manual?'invite':userAction(m.mes);
 if(!action)return null;
 const book=collection(c,action==='invite'),g=current(book);
 if(action==='invite')return invite(book,'user',m);
 if(g?.status==='pending'&&g.invite&&g.by==='bot'&&stamp(c.chat.at(-2))===g.invite&&decide(g,'user',action==='accept',m))return g;
 return null;
}
export function chessIntent(c,index,g,visible,review=false){
 const last=c.chat[index-1],s=last?.is_user?last.mes:'';
 const fresh=freshBoard(g,stamp(c.chat[index-2]),visible);
 return {topic:chessTopic(s)||((fresh||review||(visible&&g?.status==='active'))&&quickHelp(s)),reaction:fresh&&!review&&briefReaction(s)};
}
function voiceNote(c,index,mode){
 const prior=c.chat.slice(Math.max(0,index-7),index).filter(m=>m.is_user===false&&!m.is_system).slice(-3);
 const notes=[];
 if(prior.some(m=>/кот[её]нок/iu.test(m.mes)))notes.push('Можно обойтись без повторного обращения.');
 if(prior.some(m=>/сда[её]шься|спасать|спасай|разрешить переходить|ты наконец|неужели/iu.test(m.mes)))notes.push('Оставь прежнюю поддёвку в прошлом. Можно удивиться, признать её удачный ход или просто отозваться без вопроса.');
 if(mode==='swipe'||mode==='regenerate'){
  notes.push('Можешь сменить интонацию. Если у фигуры один ход, он остаётся тем же.');
  // Only pattern flags, never rejected text, enter the prompt.
  const drafts=mode==='swipe'?c.chat[index]?.swipes||[]:[];
  if(drafts.some(t=>/неужели|сда[её]шься|наконец|переходить/iu.test(t)))notes.push('Ответь прямо, без риторического вопроса, снисхождения и предложений сдаться или переиграть.');
  if(drafts.some(t=>/кот[её]нок/iu.test(t)))notes.push('Прозвище можно опустить.');
 }
 return notes.join(' ');
}
export function promptFor(c,data,{review,analysis,activeBoard=false,moment,trigger}={}){
 if(!suiteActive(c)||c.mainApi!=='openai'||!['normal','swipe','regenerate'].includes(data?.type)||data.json_schema||!Array.isArray(data.messages))return;
 const rows=data.messages,first=rows.findIndex(r=>r.role!=='system');
 if(first<0)return;
 const book=collection(c),g=current(book);
 const index=c.chat.length-(data.type==='swipe'?1:0);
 const note=voiceNote(c,index,data.type);
 const source=['swipe','regenerate'].includes(data.type)?data.type:moment?'chess_auto':
  trigger==='external_auto'?'external_auto':c.chat[index-1]?.is_user?'reply':trigger==='empty'?'empty':'continuation';
 const trace=(game,ply,kind)=>({id:game.id,ply,source,kind,version:VERSION});
 if(moment&&g?.id===moment.id&&addMoment(data,{...moment,context:[moment.context,note].filter(Boolean).join('\n')})){
  const {id,key,ply,kind,done}=moment;
  return {scope:chatIdentity(c),mode:data.type,index,id,allowed:'',trace:trace(g,moment.ply,moment.kind),snapshot:{id,key,ply,kind,done}};
 }
 const last=c.chat[index-1],s=last?.is_user?last.mes:'';
 const {topic,reaction}=chessIntent(c,index,g,activeBoard,!!review);
 const question=topic?{focus:focusOf(s),pair:proposal(s)}:{};
 const incoming=rows.findLast(r=>r.role==='user')?.content;
 const idle=typeof incoming==='string'&&incoming.trimStart().startsWith('[NOCTURNE:REOPEN]');
 const intent=/шахмат|сыграем партию|(?:позови|пригласи).*игр/iu.test(s)&&!live(g)&&!review;
 let hint='',allowed='',game=g,ply;
 if(review&&(review.game.status==='done'||review.game===g)){
  game=review.game;ply=review.ply;
  hint=boardContext(game,{ply,review:true,analysis,topic,book,...question});
  if(g!==game&&live(g))hint+='\nОтдельно есть другая незаконченная партия или приглашение.';
 }else if(g?.status==='active'){
  ply=g.moves.length;
  hint=boardContext(g,{analysis,topic,reaction,book,...question});
  if(!ply)hint+='\nПредложение уже принято, доска открыта. Повторно приглашать не нужно.';
 }else if(g?.status==='pending'){
  ply=0;
  if(g.by==='user'&&stamp(last)===g.invite){
   allowed='answer';
   hint='[NOCTURNE:CHESS] Она приглашает тебя сыграть в шахматы прямо в вашем чате. Ты вправе согласиться или отказаться. Реши сам, ответь ей в своей манере. Обязательно добавь последней строкой ровно одно действие интерфейса — [CHESS:ACCEPT] при согласии или [CHESS:DECLINE] при отказе. Доска откроется после согласия, ты играешь за '+side(other(g.player))+'. Пока ходов нет.';
  }else if(g.by==='user')hint='[NOCTURNE:CHESS] Партия ещё не началась. Не придумывай ходы.';
  else hint='[NOCTURNE:CHESS] Ты уже пригласил её в шахматы. Партия ещё не началась. Решение за ней, общайтесь дальше без напоминаний.';
 }else{
  const fresh=g&&Date.now()-(g.ended||g.decided||g.created)<30*60000;
  const justEnded=g?.finish&&c.chat.slice(Math.max(0,index-2),index).some(m=>stamp(m)===g.finish);
  if(g?.status==='done'&&(topic||fresh||activeBoard||justEnded)){
   ply=g.moves.length;
   const sc=score(book);
   hint='[NOCTURNE:CHESS] Партия окончена. '+result(g)+' · '+g.reason+'. Ты играл за '+side(other(g.player))+'. Победы у неё и у тебя — '+sc.won+' и '+sc.lost+', ничьих '+sc.draw+'. Не продолжай ходы. Если она о другом, просто поддержи разговор.';
   if(topic&&!intent){ply=g.moves.length;hint+='\n'+boardContext(g,{topic,book,...question});}
  }else if(fresh&&g.status!=='done')hint='[NOCTURNE:CHESS] Приглашение закрыто. Игра не началась. Не настаивай.';
  const opportunity=idle||/скучно|чем (?:займ[её]мся|заняться)|во что (?:сыграем|поиграем)/iu.test(s);
  if(book?.invitations!==false&&(intent||opportunity&&!fresh&&!justEnded&&(!g||Date.now()-(g.ended||g.decided||g.created)>86400000)&&Math.random()<0.12)){
   allowed='invite';
   hint+='\n[NOCTURNE:CHESS] Если сам хочешь позвать её сыграть в шахматы прямо в этом чате, можешь предложить партию своими словами. Только для настоящего приглашения добавь последней строкой [CHESS:INVITE]. Дождись её согласия. Можно просто продолжить разговор.';
  }
 }
 if(!hint)return;
 if(game&&(topic||reaction)&&(g?.status==='active'||review||g?.status==='done')&&note)hint+='\n'+note;
 const next=rows.slice();
 next.splice(first,0,{role:'system',content:hint.trim()});
 data.messages=next;
 return {scope:chatIdentity(c),mode:data.type,index,allowed,id:g?.id,trace:game&&Number.isInteger(ply)?trace(game,ply):null,snapshot:!intent&&topic&&Number.isInteger(ply)?{id:game.id,ply,key:keyFor(game,ply)}:null};
}
// Gemini has no command for playing, changing sides, or declaring a result.
export function receive(c,ticket,id,type){
 if(!ticket||ticket.index!==id||id!==c.chat.length-1||!suiteActive(c)||chatIdentity(c)!==ticket.scope||
    (ticket.mode!==type&&!(ticket.mode==='regenerate'&&type==='normal')))return;
 const m=c.chat[id];
 if(m?.is_user!==false||m.is_system||typeof m.mes!=='string')return;
 const before=m.mes,actions=[];
 const text=before.replace(/\[CHESS:(INVITE|ACCEPT|DECLINE)\]/gi,(_,cmd)=>{actions.push(cmd.toLowerCase());return '';}).trim();
 const book=collection(c),g=current(book);
 const slot=m.swipe_id??0;
 for(const entry of [m,m.swipe_info?.[slot]]){
  if(!entry)continue;
  if(ticket.trace){
   entry.extra??={};
   entry.extra.nocturne_chess_turn={...ticket.trace};
  }else if(entry.extra)delete entry.extra.nocturne_chess_turn;
  if(ticket.snapshot){
   entry.extra??={};
   entry.extra.nocturne_position=ticket.snapshot.kind
    ?{...ticket.snapshot,delayed:!!g&&ticket.snapshot.key!==keyFor(g)}:ticket.snapshot;
  }else if(entry.extra)delete entry.extra.nocturne_position;
 }
 let event=null,cmd=actions.length===1?actions[0]:null;
 if(ticket.id===g?.id&&ticket.allowed==='answer'&&g?.status==='pending'&&g.by==='user'){
  if(!actions.length&&/^(?:давай|согласен|сыграем|принимаю|играем|конечно|да|с удовольствием)(?:, (?:кот[её]нок|милая|хорошая моя))?[.! ]*$/iu.test(text))cmd='accept';
  if(!actions.length&&/^(?:нет|в другой раз|сейчас не могу|не сегодня)[.! ]*$/iu.test(text))cmd='decline';
  if(['accept','decline'].includes(cmd)&&decide(g,'bot',cmd==='accept',m))event=g;
 }else if((cmd==='invite'||!actions.length&&userAction(text)==='invite')&&ticket.allowed==='invite'&&ticket.id===g?.id&&!live(g)&&book?.invitations!==false){
  event=invite(collection(c,true),'bot',m);
 }
 if(actions.length){
  const fallback=event?{accept:'Играем.',decline:'В другой раз.',invite:'Сыграем в шахматы?'}[cmd]:'…';
  m.mes=text||fallback;
  if(m.swipes?.[slot]===before)m.swipes[slot]=m.mes;
  if(m.extra?.display_text===before)m.extra.display_text=m.mes;
  if(globalThis.document?.querySelector?.('#chat .mes[mesid="'+id+'"]'))c.updateMessageBlock?.(id,m);
 }
 return event;
}
