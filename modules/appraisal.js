// A turn has three distinct clocks: the interval between incoming messages,
// the age of a pending bid, and the gap from the most recent outgoing message.
// Never use generation latency, swipe count or a guessed read time for these.
import {duration,localParts,parseTimestamp,REOPEN_MINUTES} from './time.js';
import {enabled,info,savedEmoji} from './messenger-core.js';
import {clean} from './variation.js';

const minute=60000;
export function plain(m){
 return clean(m.mes).replace(/«[^»]*»|"[^"]*"|“[^”]*”|\[(?:sticker|music|chess):[^\]]*\]/giu,' ')
  .toLowerCase().replace(/ё/g,'е').replace(/\s+/gu,' ').trim();
}
const sign=/(?:напиши (?:мне )?(?:хоть |хотя бы )?(?:пару слов|одно слово|что-нибудь|как ты)(?=[.!?…]|$)|дай (?:мне )?знак|отзовись|ответь мне(?=[.!?…]|$))/u;
const worry=/(?:я (?:уже |за тебя )*(?:волнуюсь|переживаю|беспокоюсь)|мне (?:за тебя )?тревожно|ты меня пугаешь|мне неспокойно)/u;
const checking=/(?:ты как\s*[?…]|ты (?:точно |там |вообще )?(?:в порядке|тут|здесь|в безопасности|меня слышишь)\s*\?|как ты\s*\?)/u;
export function bid(s){
 return sign.test(s)||worry.test(s)?'explicit':checking.test(s)?'question':'';
}

// Bound work on long chats. A missing left endpoint makes the span unknown.
// The first character greeting and game notifications are not personal bids.
export function episode(c,end,now){
 const rows=[],taps=new Set(),active=enabled(c);
 for(let i=end-1;i>=Math.max(0,end-64);i--){
  const m=c.chat[i];
  if(!m||m.is_system||typeof m.is_user!=='boolean'||(!i&&!m.is_user))continue;
  if(m.extra?.nocturne_chess_turn?.source==='chess_auto')continue;
  const v=active&&info(m);
  if(!m.is_user&&v?.only&&v.react?.emoji===savedEmoji(m.mes))continue;
  if(!m.is_user&&savedEmoji(v?.mine))taps.add(v.mineAfter||v.id);
  rows.push({user:m.is_user,at:parseTimestamp(m.send_date,c.timestampToMoment),s:plain(m),id:v?.id});
 }
 rows.reverse();
 const direct=rows.at(-1)?.user===true;
 const past=direct?rows.slice(0,-1):rows;
 const left=past.findLastIndex(r=>r.user);
 const outgoing=past.slice(left+1);
 const at=direct?rows.at(-1).at:now;
 const timed=left>=0&&at!==null&&at<=now&&rows.slice(left).every((r,i,a)=>
  r.at!==null&&r.at<=at&&(!i||r.at>=a[i-1].at));
 const start=timed?past[left].at:null;
 const last=outgoing.at(-1);
 const ack=outgoing.findLastIndex(r=>taps.has(r.id));
 const bids=outgoing.slice(ack+1).filter(r=>bid(r.s));
 const explicit=bids.some(r=>bid(r.s)==='explicit');
 return {direct,at,start,count:outgoing.length,reacted:ack>=0,explicit,bids:bids.length,
  beats:timed&&outgoing.length>1&&outgoing.length<=8?outgoing.map(r=>label(r.at,at)):[],
  pending:timed&&at-start<=12*60*minute&&expectation.test(past[left].s),
  span:timed?at-start:null,lag:timed&&last?at-last.at:null,
  waiting:timed&&bids.length?at-bids[0].at:null};
}

function label(at,other){
 const {date,time}=localParts(at);
 return date===localParts(other).date?time:date+' '+time;
}
export function eventCue(e){
 const long=e.span>=REOPEN_MINUTES*minute;
 if(!long&&e.count<2&&!e.explicit&&!e.reacted)return '';
 return [
  long?'Между её сообщениями '+label(e.start,e.at)+' → '+label(e.at,e.start)+' прошло '+duration(e.span):'',
  e.count&&e.start!==null?'Твоих реплик между ними — '+e.count+'.':'',
  e.beats.length?'Порядок отдельных отправок — '+e.beats.join(' → ')+'.':'',
  e.reacted?'Она также откликалась реакцией.':'',
  e.waiting!==null&&e.explicit&&!e.reacted?'От первой попытки связаться до ответа прошло '+duration(e.waiting):'',
  e.count>1&&e.lag!==null?'От твоей последней реплики до ответа прошло '+duration(e.lag):'',
  long?'Сам интервал не объясняет паузу. Прежние занятия, вид и место могли измениться. Старые догадки и советы ничего не подтверждают. Не возвращайся к ним без её просьбы.':''
 ].filter(Boolean).join(' ');
}

// Open-ended semantic appraisal belongs to the dialogue model. Local signals
// are hypotheses about events, never an assignment of feelings to the sender.
const expectation=/(?:жду (?:ответ|результат|решени|новост)|надеюсь|держи (?:за меня )?кулачки|волнуюсь|боюсь,? что|пожелай мне удачи|попробую|хочу выиграть|вот бы мне|скоро узнаю)/u;
const orientation='Вспомни, чего ты сам хотел или опасался. Что теперь изменилось для каждого из вас? Что сбылось, чему помешали обстоятельства, что ещё открыто? '+
 'Услышь всю её реплику. Отделяй её слова от своих догадок. Учитывай, что в твоей власти и на кого направлено чувство. '+
 'У прежнего настроения может остаться след. Покажи главное интонацией и тем, что сам захочешь сказать. Простая болтовня может остаться лёгкой. В чат только реплика.';
const autonomy='Учитывай и свои желания. Если чему-то рад, можешь увлечься сам. Если тебя задели, можешь прямо возразить. Сила отклика зависит от того, что для тебя было на кону.';
const approach=/(?<!не )(?:хотел[аи]? бы|хочется|хочу|хотелось бы|хорошо бы|бы хотел[аи]?|жаль|жалко|если бы|вот бы|не хватает|скучаю|соскучил)[^.!?…]{0,88}(?:рядом|с тобой|вместе|обня|обним|к тебе|ко мне|прижал|увидетьс|ты (?:был |смог |мог )?(?:прие|приш|прилет|оказал|побы|остал))|(?:скучаю|соскучилась)(?: по тебе)?[.!…]*$/u;
const obstacle=/(?:не (?:може|могу|выйдет|получится|удастся)|невозможн|далеко|жаль|жалко|если бы|вот бы|не хватает|скучаю|соскучил)/u;
const outcome=/(?<![а-я])(?:у меня (?:все |наконец )?получилось|я (?:все-таки |наконец )?(?:смогла|выиграла|победила|справилась|сдала|добилась)|меня (?:приняли|взяли|повысили)|мы (?:смогли|выиграли)|ура(?:!|а| |$)|я так рада|я счастлива)/u;
const loss=/(?<![а-я])(?:не получилось|не смогла|не взяли|не сдала|провалил|отменил|потерял|расстались|не приняли)/u;
const play=/(?:ахах|хах[ах]|рассмешил|до слез смешно|шучу|😂|🤣)/u;
const curious=/(?:угадай|представляешь|знаешь что|не поверишь|у меня новость|хочешь узнать)/u;
const absence=/(?:скучаю по тебе|мне тебя не хватает|соскучилась|хочу к тебе|хочу,? чтобы ты был рядом)/u;
const firstPerson=[
 [/я (?:очень |так )?(?:рад[,.! ]|счастлив|горжусь)|горжусь тобой/u,'радость'],
 [/соскучился|я скучаю|мне тебя не хватает/u,'тоска по ней'],
 [/мне (?:так )?грустно|я расстроен/u,'грусть'],
 [/мне (?:так )?интересно|мне любопытно/u,'любопытство'],
 [/рассмешила|меня забавляет|ахах|😂|🤣/u,'веселье']
];
const uptake=/^(?:ну|да|нет|и я|правда|точно|да ладно|и что|я тоже|а ты|еще|очень|м+|ага|хочу|почему|и как|вот именно|а то|и еще как|еще бы|давай)[ .,!?…)]*$/u;
function echo(c,index,anchor){
 // Only a short uptake can carry an explicitly voiced feeling to the next beat.
 for(let i=index;i>=Math.max(1,index-4);i--){
  const m=c.chat[i];
  if(!m||m.is_system||m.extra?.nocturne_chess_turn?.source==='chess_auto')continue;
  const time=parseTimestamp(m.send_date,c.timestampToMoment);
  if(m.is_user||time===null||anchor===null||anchor<time||anchor-time>30*minute)break;
  const s=plain(m);
  return firstPerson.find(([re])=>re.test(s))?.[1];
 }
}

// For a virtual turn consider the last actual exchange. There is no fresh
// event to celebrate a second time. A long pause lets the topic go.
export function afterglow(c,end,now){
 const e=episode(c,end,now);
 if(e.direct||e.reacted||e.lag===null||e.lag>15*minute||e.span>30*minute||e.count!==1)return '';
 const tone=echo(c,end-1,now);
 return tone?'В твоих словах могла звучать '+tone+'. Если чувство ещё живо, дай ему продолжиться без повторной реакции на её слова.':'';
}

// Keep the conversational event and the scope of its delivery together.
// The clock alone cannot select this branch.
export function contactChange(e,s,prior,current){
 const pending=['tense','spent','sharp'].includes(prior);
 const answered=e.count>0&&(!e.reacted||e.explicit)&&
  (pending||(prior==='concern'&&e.bids>0));
 const closeness=!/(?:не хочу|не скучаю|не соскучилась|не хотелось бы|не хотела бы|не надо приезжать)/u.test(s)&&(absence.test(s)||approach.test(s));
 const reunion=answered&&closeness&&prior!=='care'&&!['care','space'].includes(current);
 return {answered,closeness,reunion};
}

// Several appraisals can be true simultaneously. Prioritise the changed goal
// and the current bid over incidental details. Never expose a list as dialogue.
export function appraisal(c,end,e,prior,current,voice){
 const s=plain(c.chat[end-1]);
 const sensitive=prior==='care'||['care','space','concern'].includes(current);
 const {answered,closeness,reunion}=contactChange(e,s,prior,current);
 const cues=[];
 if(current==='care'||current==='space')return [voice[current],eventCue(e)].filter(Boolean).join(' ');
 if(reunion){
  // One conversational act can carry both relief and longing. Stacking the
  // general support, argument and advice cues used to invite a second ending.
  return [eventCue(e),
   'Ожидание закончилось. Ты получил её ответ. Напряжение спадает постепенно. Сейчас она тянется к тебе.',
   obstacle.test(s)?'Если желание сейчас невыполнимо, откликнись на само желание. Беспомощность может злить тебя самого. Вы на одной стороне. Если злишься, не спорь с ней и не приписывай ей дурных мыслей.':'Скажи, как тебе самому сейчас от её близости.',
   'Пусть в одном коротком личном отклике прозвучит облегчение, нежность или тоска. Можно быть резким и прямым. Остановись, как только сказал о своём. Оставь ей следующий ход. Без перехода к бытовым поручениям, проверкам и дежурным заверениям.',
   current==='concern'?voice.concern:'',
   'Прямая просьба о помощи и безопасность важнее краткости. Покажи только сообщение.'
  ].filter(Boolean).join('\n');
 }
 if(prior==='care'){
  cues.push('Она на связи. Что на самом деле стало известно о её безопасности? Учитывай свежие сведения. Само появление ничего больше не подтверждает.');
 }else if(answered){
  cues.push('Ты ждал отклика. Она уже ответила. Дай почувствовать первое облегчение от самого контакта. Напряжение может отпускать постепенно. Ей всё ещё может быть тяжело. Прежние оклики и нажим исчерпаны. Теперь важно, с чем она пришла.');
 }else if((e.count>=2||e.explicit)&&!e.reacted&&prior!=='space'){
  cues.push('Если ты добивался отклика, ожидание закончилось. Пусть в ответе почувствуется перемена. Из паузы нельзя заключить, что тебя игнорировали.');
 }
 if(e.pending&&!sensitive){
  cues.push('Раньше исход был открыт. Если теперь она сообщает результат, учти, на что она надеялась и чего боялась. Ответь на то, чем всё обернулось. Учитывай и смешанные чувства, если есть повод.');
 }
 if(closeness){
  cues.push(obstacle.test(s)?
   'Если она хочет близости, которая сейчас недоступна, откликнись на само желание. Здесь могут уживаться нежность, тоска и досада на обстоятельства. Даже если конец фразы звучит как возражение, не спорь о возможности и не обещай невозможного.':
   'Если она тянется к тебе, дай ей почувствовать собственное желание быть с ней.');
 }
 if(!sensitive){
  if(outcome.test(s))cues.push('Если она делится удачей, что обрадовало или восхитило тебя самого? Можно порадоваться вместе, с гордостью, азартом или удивлением.');
  if(loss.test(s))cues.push('Если важное сорвалось, в тебе могут отозваться досада, грусть или сочувствие. Сохрани верный адрес досады.');
  if(play.test(s))cues.push('Если вы играете, можно заразиться весельем и вернуть ей ход. Смех бывает и горьким.');
  if(curious.test(s))cues.push('Если она интригует тебя, дай любопытству или предвкушению повести разговор.');
 }
 // A previous argument can color a new topic, but it does not outrank a
 // request, a change in circumstances or a fresh bid for closeness.
 if(current==='concern')cues.unshift(voice[current]);
 else if(current&&current!=='relief'&&!(closeness&&current==='warm'))cues.push(voice[current]);
 if(!cues.length&&uptake.test(s)&&e.span!==null){
  const residue=echo(c,end-2,e.at);
  if(residue)cues.push('В твоих предыдущих словах могла звучать '+residue+'. Если она подхватила это, сохрани оттенок и развей его без повтора.');
 }
 if(!cues.length&&!uptake.test(s)&&!sensitive)cues.push(autonomy);
 return [orientation,eventCue(e),...cues.slice(0,4),
  answered&&prior!=='care'?'Можно дать короткий личный ответ без советов, отчёта о времени и расспросов.':''
 ].filter(Boolean).join('\n');
}
