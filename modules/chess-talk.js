import {threats} from './chess-tactics.js';
import {position,keyFor,describe,boardContext} from './chess-core.js';
import {suiteActive,chatIdentity} from './scope.js';

export const voices={natural:'Чаще',calm:'Спокойно',end:'Только итог',off:'Выкл.'};
export const voice=b=>Object.hasOwn(voices,b?.voice)?b.voice:'natural';
export const marker='[NOCTURNE:CHESS_TURN]';

// Called only after a fresh move. A quiet board has fewer openings for
// conversation. Never send several times for the same unchanged position.
export function momentFor(g,mode='natural',now=Date.now()){
 if(!g||mode==='off'||!['active','done'].includes(g.status))return null;
 const n=g.moves.length,last=g.speech,calm=mode==='calm';
 if(g.status==='done')return last?.finished?null:'result';
 if(!['natural','calm'].includes(mode)||!n)return null;
 // В обучении совет в плохой позиции не ждёт обычной паузы и лимита реплик.
 const a=g.insight;
 if(g.mode==='learn'&&a?.key===keyFor(g)&&a.cp<=-250&&n-(g.troubleAt??-99)>=6&&position(g).turn()===g.player)return 'trouble';
 if(last?.count>=(calm?5:10))return null;
 const apart=n-(last?.ply??0),elapsed=now-(last?.at??g.decided??now);
 if(last&&(apart<(calm?6:2)||elapsed<(calm?45000:25000)))return null;
 const p=position(g);
 if(p.turn()!==g.player)return null;
 const [bot,user]=p.history({verbose:true}).slice(-2).reverse();
 if(p.isCheck())return 'check';
 if(bot.captured==='q'||user?.captured==='q')return 'queen';
 if(bot.promotion||user?.promotion)return 'promotion';
 if(user?.san.endsWith('+'))return 'escape';
 const hits=threats(p,bot);
 if(hits.some(h=>h.target==='q'&&(h.fresh||!calm&&h.to===user?.to))){
  if(!calm&&last?.kind==='queenAttack'&&apart<6)return null;
  return 'queenAttack';
 }
 if(!calm&&apart<4)return null;
 if(g.mode==='learn'&&g.errors.some(e=>e.ply===n-2))return 'turn';
 if(!calm){
  if([bot,user].some(m=>m&&['r','b','n'].includes(m.captured)))return 'material';
  if(hits.some(h=>h.fresh&&h.target==='r'))return 'pressure';
  if(hits.some(h=>h.fresh&&h.piece==='p')&&last?.kind!=='pressure')return 'pressure';
 }
 if(apart>=(calm?12:8)&&elapsed>=(calm?90000:65000))return 'aside';
 return null;
}
export function markSpoken(g,now=Date.now(),kind){
 g.speech={at:now,ply:g.moves.length,count:(g.speech?.count||0)+1,finished:g.status==='done',kind};
 if(kind==='trouble')g.troubleAt=g.moves.length;
}
export function eventPrompt(g,kind){
 const p=position(g),history=p.history({verbose:true}),last=history.at(-1),prior=history.at(-2);
 const move=m=>(m.color===g.player?'Она сыграла':'Ты сыграл')+' — '+describe(m)+'.';
 const outcome=(!g.winner?'Ничья.':g.winner===g.player?'Она выиграла.':'Ты выиграл.')+
  (g.reason==='Сдача'?' Она сдалась.':g.reason==='Мат'?' Мат.':'');
 const why={
  check:'Ты дал ей шах. У неё есть защита, партия продолжается.',
  escape:'Она дала тебе шах, ты уже ответил.',
  promotion:'Только что было превращение пешки.',
  queenAttack:'Её ферзь под ударом, но всё ещё на доске. Ты видишь, какая фигура угрожает ему.',
  pressure:'Ты создал конкретную угрозу. Если она сама её заметит, ей будет интереснее. Можно ограничиться парой слов.',
  material:'Только что взяли фигуру. Отреагируй со своей стороны, особенно если она переиграла тебя.',
  queen:'На доске взяли ферзя. Учитывай возможный размен.',
  turn:'У неё был более сильный ход. Если хочется, слегка намекни, на что стоило обратить внимание. Без лекции.',
  trouble:'Сейчас режим обучения, и у неё очень невыгодная позиция. Помоги сама не дожидаясь вопроса: по-своему и по-доброму скажи, что под угрозой, и дай один совет по проверенному варианту. Коротко, без лекции.',
  aside:'Шахматы идут своим чередом. Если хочешь, подхвати ещё актуальную тему из недавних реплик. Доску можно вообще не упоминать.',
  result:'Партия закончилась. '+outcome+' Откликнись на итог, не продолжай игру.'
 }[kind];
 return [
  marker,'Пишешь ей сам по ходу вашей партии. Нового текста от неё нет. Твоё прошлое сообщение уже доставлено.',
  prior&&move(prior),last&&move(last),why,
  'Короткая живая реплика от себя. Одного слова иногда хватает. Без отчёта о ходе, спасения короля по команде, объявлений очереди и напоминаний об ожидании. Не уговаривай сдаться.',
  g.mode==='serious'&&g.status==='active'?'Без подсказок.':''
 ].filter(Boolean).join(' ');
}

// Freeze the triggering position. A later move must not change who gave check
// or turn a just-finished game into an invitation to start another one.
export function makeMoment(g,kind){
 return {key:keyFor(g),id:g.id,ply:g.moves.length,done:g.status==='done',kind,
  context:boardContext(g,kind==='trouble'?{analysis:g.insight}:{}),cue:eventPrompt(g,kind)};
}
export function addMoment(data,m){
 const rows=data.messages.slice(),first=rows.findIndex(r=>r.role!=='system');
 if(first<0)return false;
 rows.splice(first,0,{role:'system',content:m.context});
 const tail=rows.at(-1);
 if(tail?.role==='user'&&typeof tail.content==='string'&&/^\[NOCTURNE:(?:RESWIPE|FOLLOWUP|REOPEN|REACTION|CHESS_TURN)\]/.test(tail.content)){
  rows[rows.length-1]={role:'user',content:m.cue};
 }else rows.push({role:'user',content:m.cue});
 data.messages=rows;return true;
}

export function canSpeak(c,ui){
 const last=c?.chat?.at(-1);
 return !!(c&&c.mainApi==='openai'&&typeof c.generate==='function'&&suiteActive(c)&&
  c.onlineStatus!=='no_connection'&&last?.is_user===false&&!last.is_system&&typeof last.mes==='string'&&last.mes.trim()&&
  !ui.busy&&!ui.hidden&&!ui.draft&&!ui.review);
}

// Exclusively owns requests it started. No synthetic chat row, send-button
// click, unbounded retry, or direct connection to any model provider.
export function chatter({getContext,readUI,save,later=setTimeout,cancel=clearTimeout}){
 let timer=null,flight=null,busy=false,active=null;
 const book=c=>c.extensionSettings?.nocturne_suite?.chess?.[chatIdentity(c)];
 const clear=()=>{if(timer!==null)cancel(timer);timer=null;};
 const same=(c,f)=>{
  const b=book(c),g=b?.games.at(-1);
  return !!(suiteActive(c)&&chatIdentity(c)===f.scope&&g===f.game&&g.status===f.status&&keyFor(g)===f.moment.key&&
    voice(b)!=='off'&&(voice(b)!=='end'||g.status==='done')&&c.chat.at(-1)===f.tail&&f.tail?.mes===f.text);
 };
 function offer(g){
  clear();
  const c=getContext(),b=book(c);
  const view=readUI();
  if(!b||b.games.at(-1)!==g||!suiteActive(c)||view.hidden||view.draft||view.review||!c.chat.length)return;
  const kind=momentFor(g,voice(b));
  if(!kind)return;
  const moment=makeMoment(g,kind),scope=chatIdentity(c),tail=c.chat.at(-1),text=tail?.mes;
  const f={moment,scope,game:g,status:g.status,tail,text};
  // A fast finish can overtake our own streaming check comment. Allow only
  // that single assistant row to finish first. A user send clears the queue.
  const prior=moment.done&&flight?.game===g?flight:null;
  const length=c.chat.length;
  const until=Date.now()+(moment.done?22000:6500);
  const attempt=async()=>{
   timer=null;
   const now=getContext(),ui=readUI();
   if(Date.now()>until||ui.hidden||ui.draft||ui.review||chatIdentity(now)!==scope)return;
   if(prior&&flight===prior){timer=later(attempt,650);return;}
   if(prior&&now.chat[length-1]===tail&&now.chat.length<=length+1&&now.chat.at(-1)?.is_user===false){
    f.tail=now.chat.at(-1);f.text=f.tail.mes;
   }
   if(!same(now,f))return;
   if(busy||flight||ui.busy){
    timer=later(attempt,650);return;
   }
   if(!canSpeak(now,ui)||!momentFor(g,voice(book(now))))return;
   flight=f;
   try{
    markSpoken(g,Date.now(),kind);save();
    // ST skips both slash commands and textarea clearing at nested depth.
    // automatic_trigger also skips the configured send_if_empty text.
    await now.generate('normal',{automatic_trigger:true,depth:1});
   }catch{console.warn('[Nocturne] Chess comment skipped');}
   finally{if(active===f)active=null;if(flight===f){flight=null;busy=false;}}
  };
  timer=later(attempt,moment.done?700:voice(b)==='calm'?1450:850);
 }
 function started(type,opts,dry){
  if(dry)return;
  busy=true;
  active=type==='normal'&&opts?.automatic_trigger&&flight&&!flight.claimed?flight:null;
  if(active)active.claimed=true;
  else clear();
 }
 return {
  offer,clear,started,
  ended(){busy=false;active=null;},
  reset(){clear();busy=false;if(flight)flight.cancelled=true;},
  stale(){return !!active&&(active.cancelled||readUI().hidden||!same(getContext(),active));},
  prompt(){return active&&!active.cancelled&&active.scope===chatIdentity(getContext())?active.moment:null;}
 };
}
