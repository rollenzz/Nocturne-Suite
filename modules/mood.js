// Reconstruct his mood from the visible branch for each generation. No mutable
// counters, wall-clock timers, hidden outputs, or text copied into system roles.
import {plain,bid,episode,appraisal,afterglow} from './appraisal.js';
import {clean,DIALOGUE_MARKER} from './variation.js';
import {info,savedEmoji,enabled} from './messenger-core.js';
import {parseTimestamp} from './time.js';
import {suiteActive} from './scope.js';

const minute=60000;
const lifetime=4*60*minute;
const textOf=m=>clean(Array.isArray(m?.content)?m.content.map(x=>x.text||'').join(' '):m?.content);
const distressed=/(?:мне (?:очень |так |сейчас )*(?:плохо|страшно|больно|обидно|тяжело|одиноко|грустно)|я (?:снова |опять |просто |сижу и )*(?:реву|плачу(?! за)|рыдаю|расплакалась|разревелась|в слезах|в панике|боюсь)|нет сил|не справляюсь|хочется плакать|ненавижу себя|обними меня|пожалей меня|слезы (?:сами |прямо )?(?:текут|градом|катятся)|не могу (?:перестать плакать|успокоиться)|мне хуже)/u;
const danger=/(?:не хочу жить|не хочется жить|умереть|суицид|покончить с собой|убить себя|сделать себе больно|навредить себе|причинить себе|самоповрежд|задыхаюсь|в опасности)/u;
const away=/(?:пойду спать|ложусь спать|спокойной ночи|напишу (?:сама|позже|потом|завтра)|буду (?:не на связи|занята)|не смогу (?:писать|ответить)|не пиши|оставь меня|побуду одна|хочу (?:тишины|побыть одна)|дай мне (?:время|побыть)|не хочу (?:сейчас )?(?:говорить|общаться|обсуждать)|мне надо уйти|давай (?:позже|потом|о другом|сменим тему)|я отойду|буду позже|до завтра|пойду (?:в душ|мыть|умываться)|не жди меня)/u;
const repair=/(?:прости(?: меня)?|извини|была не права|я погорячилась|давай мириться|не хотела тебя (?:обидеть|задеть))/u;
// A difference of opinion, a refusal, an emoji or silence alone is not hostility.
const dismiss=/(?:мне (?:плевать|наплевать|пофиг|похуй),? (?:на тебя|на твои|что ты|чего ты)|твое мнение меня не (?:волнует|интересует)|заткнись|ты (?:жалок|ничтожество|полное ничтожество|никому не нужен))/u;
const kidding=/(?:шучу|я в шутку|ахах|хаха|😂|🤣|😏)/u;
const temper=/(?:^(?:злюсь|я не в настроении|я сегодня не в духе|настроение (?:паршивое|дрянь|отвратительное))|я (?:уже |все еще |действительно |сейчас |очень |на тебя )*(?:злюсь|зол(?![а-я])|разозлился|раздражен|взбешен|в ярости|не в духе)|меня (?:это |уже |сейчас )*(?:злит|бесит|раздражает)|мне (?:это )?надоело|терпение (?:кончилось|лопнуло|на исходе)|хватит (?:уже |прятаться|молчать)|ты (?:уже )?испытываешь мое терпение)/u;
const hurt=/(?:мне (?:было |это )?(?:обидно|неприятно|больно)|меня (?:это |ты )?задел[оаи]?|со мной так не (?:надо|говори)|мне не нравится,? (?:когда|что) ты)/u;
const resolved=/(?:я (?:больше |уже )?не злюсь|я остыл|я успокоился|я погорячился|отлегло|рад,? что ты (?:тут|в порядке)|мирились|миримся|проехали)/u;
const tender=/(?:люблю тебя|тебя люблю|скучаю по тебе|соскучил(?:ся|ась)|поцелуй меня|ты мне дорог|хочу к тебе)/u;
const linger=/^(?:правда|да|м+|и я|а ты|еще|я тоже|очень|угу|иди сюда|ну|еще как|хочу|расскажи|за что|люблю)[ .?!…)]*$/u;
const cold=new Set(['cross','hurt','edge']);
const ready=(checks,first,at)=>checks>=2&&first!==null&&at-first>=30*minute;
const checkOnly=/^[а-я-]{2,18}[.!…]*$/u;

export function moodAt(c,end=c.chat.length,now=Date.now()){
 const rows=[];
 const reactions=enabled(c),acknowledged=new Set();
 let until=now;
 for(let i=end-1;i>=0&&rows.length<16;i--){
  const m=c.chat[i];
  if(!m||m.is_system||typeof m.is_user!=='boolean'||(i===0&&!m.is_user))continue;
  const at=parseTimestamp(m.send_date,c.timestampToMoment);
  // A missing or inconsistent clock is never evidence for escalation.
  if(at===null||at>until||now-at>lifetime)break;
  until=at;
  if(m.extra?.nocturne_chess_turn?.source==='chess_auto')continue;
  const v=reactions&&info(m);
  if(!m.is_user&&v?.only&&v.react?.emoji===savedEmoji(m.mes))continue;
  if(!m.is_user&&savedEmoji(v?.mine))acknowledged.add(v.mineAfter||v.id);
  rows.push({user:m.is_user,s:plain(m),at,id:v?.id});
 }
 let mood='',since=0,checks=0,firstCheck=null,turns=0,peak=false;
 const reset=(next,at)=>{
  mood=next;since=at;checks=0;firstCheck=null;turns=0;peak=false;
 };
 for(const {user,s,at,id} of rows.reverse()){
  if(user){
   const prev=mood;
   if(danger.test(s))reset('care',at);
   else if(away.test(s))reset('space',at);
   else if(distressed.test(s))reset('concern',at);
   else if((prev==='concern'&&checks>0)||prev==='care')reset('relief',at);
   else if(dismiss.test(s)&&!kidding.test(s))reset(cold.has(prev)?'cross':'edge',at);
   else if(cold.has(prev)&&(repair.test(s)||tender.test(s)))reset('thaw',at);
   else if(cold.has(prev)&&at-since<60*minute&&turns<2)turns++;
   else if(tender.test(s))reset('warm',at);
   else if(['warm','thaw','relief'].includes(prev)&&linger.test(s)&&turns<2)turns++;
   else reset('',at);
   continue;
  }
  if(mood==='space'||mood==='care')continue;
  if(acknowledged.has(id)){reset('',at);continue;}
  if(resolved.test(s)){reset('',at);continue;}
  const intent=bid(s),asks=!!intent;
  if(mood==='concern'||intent==='explicit'){
   if(mood!=='concern')reset('concern',at);
   if(ready(checks,firstCheck,at))peak=true;
   if(asks){
    firstCheck??=at;checks++;
   }
   if(temper.test(s))peak=true;
   // A selected change of subject ends a check-in sequence.
   if(!asks&&!temper.test(s)&&!checkOnly.test(s)&&
      !/(?:слез|волну|пережива|плач|пиш[ие]|молч|ответ|рядом|с тобой|успокои|моя хорошая|обним|расстро|жду тебя|я (?:все еще )?здесь)/u.test(s)&&
      (checks||++turns>1))reset('',at);
  }else if(temper.test(s))reset('cross',at);
  else if(hurt.test(s))reset('hurt',at);
  else if(tender.test(s))reset('warm',at);
  else if(cold.has(mood)){if(++turns>2)reset('',at);}
  else if(mood==='thaw'||mood==='relief'){if(++turns>1)reset('',at);}
  else if(mood==='warm'&&++turns>1)reset('',at);
 }
 if(mood==='concern'){
  if(peak||checks>=4)return 'spent';
  if(ready(checks,firstCheck,now))return 'sharp';
  if(checks>0)return 'tense';
 }
 if(cold.has(mood)&&now-since>=90*minute)return '';
 if((mood==='warm'||mood==='relief'||mood==='thaw')&&now-since>30*minute)return '';
 return mood;
}

const voice={
 concern:'Если ей тяжело, останься рядом. Твоя нежность сейчас может быть совсем тихой. Услышь, о чём она просит.',
 tense:'Тебе неспокойно. Ты уже пытался узнать, как она. Пусть в короткой фразе слышится, чего тебе самому сейчас хочется.',
 sharp:'Ты всё ещё за неё переживаешь. К беспокойству может примешаться настоящее раздражение, если это следует из разговора. Терпения мало. Скажи прямо и коротко, что тебя задело или чего ты хочешь. Можно оборвать фразу на самом резком месте. Оставь ласковую приписку и очередное «как ты» на потом.',
 spent:'Раздражение уже прозвучало или ты несколько раз её позвал. Не усиливай нажим. Сохрани сдержанный тон, дай ей пространство, без новой проверки и требований.',
 edge:'Тебя задело, как она с тобой заговорила. Если это всерьёз, дай ей почувствовать недовольство. Можно возразить резко и остановиться. Учитывай вашу игру.',
 cross:'Если ты ещё сердит, сохрани настоящую причину и адресата злости. Можно отвечать сухо, упрямо, не уступать и не сглаживать каждый острый угол. Если злит ситуация, не срывайся на ней.',
 hurt:'Если тебя задели её слова, можешь прямо сказать, с чем не согласен, и остаться при своём. Не торопись заверять её, что всё прекрасно.',
 thaw:'Она пошла навстречу. Можно оттаивать постепенно. Прими её слова всерьёз, без требования новых извинений.',
 warm:'Между вами сейчас тепло. Если хочется, ответь ей так же открыто. Одной фразы достаточно.',
 space:'Она обозначила паузу или границу. Уважай её. Оставь ей время, без торга и просьб ответить.',
 care:'Сохрани бережность. Учитывай последние слова о безопасности, без упрёков и давления.'
};
const guard='Смысл её последних слов, её границы и безопасность важнее оттенка настроения. Без угроз, унижения, вины за паузу и догадок о её намерениях.';
const cueMark='[NOCTURNE:APPRAISAL]';
function addCue(data,cue){
 const rows=data.messages;
 const i=rows.findIndex(r=>r.role!=='system');
 if(i<1||rows.slice(0,i).some(r=>textOf(r).includes(cueMark)))return false;
 // Keep this separate from examples and within the leading system segment.
 const copy=rows.slice();
 copy.splice(i,0,{role:'system',content:cueMark+'\n'+cue});
 data.messages=copy;
 return true;
}
export function dialogueHead(rows){
 if(!Array.isArray(rows))return false;
 for(const row of rows){
  if(row.role!=='system')break;
  if(textOf(row).includes(DIALOGUE_MARKER))return true;
 }
 return false;
}
export function moodFollowup(c,end,mode,timing){
 const now=Date.now(),mood=moodAt(c,end,now);
 const lingering=mood?'':afterglow(c,end,now);
 if(!mood&&!lingering)return '';
 const marker=mode==='normal'?'[NOCTURNE:FOLLOWUP]':'[NOCTURNE:RESWIPE]';
 return [marker,'Твои предыдущие слова уже отправлены. Нового текста от неё нет.',
  timing?.elapsed?'С твоего последнего сообщения прошло '+timing.elapsed:'',
  mood==='space'?'Не открывай новую тему.':'Учти, что изменилось после твоих слов. Прошлые подробности не описывают её состояние сейчас.',
  'Напиши только следующую реплику. Не повторяй предыдущее сообщение. Ты не знаешь, видела ли она его.',
  mood==='relief'?'Она уже отозвалась, ты уже ответил. Напряжение может отпускать постепенно. Не начинай ожидание заново.':voice[mood]||lingering,guard].filter(Boolean).join(' ');
}

// A direct reply only. A matching last message prevents auxiliary prompts,
// chess commentary, service turns or another preset from picking up the cue.
export function applyMood(c,data,now=Date.now()){
 if(c.mainApi!=='openai'||!Array.isArray(c.chat)||!suiteActive(c)||!['normal','swipe','regenerate'].includes(data?.type)||
    data.json_schema||!dialogueHead(data.messages))return false;
 const end=c.chat.length-(data.type==='swipe'?1:0),last=c.chat[end-1];
 const tail=data.messages.findLast(r=>r.role==='user'||r.role==='assistant');
 if(!last?.is_user||last.is_system||tail?.role!=='user')return false;
 const body=clean(last.mes),incoming=textOf(tail);
 if(!body||/^\[NOCTURNE:/.test(incoming)||(incoming!==body&&!incoming.endsWith(': '+body)))return false;
 const frame=episode(c,end,now);
 // Freeze the transition at receipt even if the user retries much later.
 const anchor=frame.at!==null&&frame.at<=now?frame.at:now;
 const prior=moodAt(c,end-1,anchor),current=moodAt(c,end,anchor);
 const cue=appraisal(c,end,frame,prior,current,voice);
 return addCue(data,cue+'\n'+guard);
}
