// Reconstruct his mood from the visible branch for each generation. No mutable
// counters, wall-clock timers, hidden outputs, or text copied into system roles.
import {plain,bid,episode,appraisal,afterglow,contactChange} from './appraisal.js';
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
      !/(?:слез|волну|пережива|плач|пиш[ие]|молч|ответ|рядом|с тобой|успокои|моя хорошая|обним|расстро|жду тебя|^(?:я )?жду[.!…]*$|я (?:все еще )?здесь)/u.test(s)&&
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

// Flash's alternating-role conversion can fuse several separately delivered
// check-ins into one long assistant message immediately before the reply.
// In a verified reconnection, represent older outreach as delivery events
// in THIS request only. Keep user text, links, roles and date tags.
const asksForDetail=/[?«»"“”]|(?:^|[^а-я])(?:почему|зачем|когда|где|как |что |помоги|повтори|напомни|ты (?:сказал|писал|говорил|спрашивал)|объясни|посоветуй|расскажи|покажи|можешь ли|пожалуйста|надо ли|совет|прошу|ты просил)/iu;
const tokenSet=t=>new Set(t.toLowerCase().replace(/ё/g,'е').match(/[а-яa-z0-9]{4,}/gu)?.filter(w=>!/^(?:чтобы|если|когда|меня|тебя|тебе|себя|хочу|хотела|просто|очень|можешь|сейчас|пока|тоже|только|снова|даже|здесь|рядом)$/u.test(w)).map(w=>w.slice(0,4)));
const photoReference=/(?:фото|сним[ок]|картинк|изображени|скрин|кадр|выгляжу|разгляди|посмотри|видишь|внешност)/iu;
const marks=/^(?:\[(?:d|m)\d+\]\s+)*/u;
function sameText(m,body){
 const stored=clean(m.mes);
 return stored&&(body===stored||m.name&&body===clean(m.name)+': '+stored);
}
function protectedRow(r){
 return !r||r.name?.startsWith('example_')||r.tool_calls?.length||r.function_call||r.signature||
  (Array.isArray(r.content)&&r.content.some(p=>!p||p.signature||p.thoughtSignature));
}
function changeText(r,text){
 return {...r,content:typeof r.content==='string'?text:[{type:'text',text}]};
}

// Only consider a single earlier photo with an exact caption match. Never
// alter the original upload, today's incoming turn, a quoted photo or a file.
function archivePhoto(m,row){
 if(protectedRow(row)||row.role!=='user'||!Array.isArray(row.content)||
    m.extra?.media?.length!==1||m.extra.media[0]?.type!=='image'||
    row.content.some(p=>!['text','image_url'].includes(p.type))||
    row.content.filter(p=>p.type==='image_url').length!==1||
    !sameText(m,textOf(row).replace(marks,'')))return null;
 const content=row.content.filter(p=>p.type==='text');
 return {...row,content};
}

function focusHistory(c,data,end,frame,at,report){
 if(!['vertexai','makersuite'].includes(data.chat_completion_source)||!/gemini[^\s/]*flash/i.test(data.model)){
  report.state='route';return;
 }
 report.state='kept';
 if(frame.span<30*minute||frame.waiting<10*minute||frame.count<3||frame.count>8||frame.reacted)return;
 const incoming=c.chat[end-1],raw=clean(incoming.mes);
 if(!raw||raw.length>180||asksForDetail.test(raw)||photoReference.test(raw)||info(incoming)?.reply||
    incoming.extra?.media?.length||incoming.extra?.file||incoming.extra?.files?.length)return;
 const rows=data.messages.slice();
 const last=rows.findLastIndex(r=>r.role==='user');
 const parent=end-frame.count-2;
 report.state='layout';
 if(last<frame.count||parent<0||!c.chat[parent]?.is_user||c.chat[parent].is_system)return;
 if(danger.test(plain(c.chat[parent]))){report.state='kept';return;}
 const fresh=tokenSet(raw);
 const pending=[];
 let cursor=last;
 for(let n=frame.count-1;n>=0;n--){
  // A date or service block can sit between the messages or after the turn.
  while(cursor>0&&rows[cursor-1].role==='system')cursor--;
  const m=c.chat[parent+1+n],j=--cursor,r=rows[j];
  if(!m||m.is_system||m.is_user!==false||m.extra?.nocturne_chess_turn||m.extra?.media?.length||
    protectedRow(r)||r.role!=='assistant'||
    Array.isArray(r.content)&&r.content.some(p=>p.type!=='text'))return;
  const text=textOf(r),prefix=text.match(marks)[0],body=text.slice(prefix.length);
  if(!body||!sameText(m,body))return;
  if(danger.test(plain(m))){report.state='kept';return;}
  const stamp=parseTimestamp(m.send_date,c.timestampToMoment);
  if(stamp===null)return;
  // Only summarize a final burst of pressure in an established check-in.
  // Explicit questions and quotes were excluded before matching this run.
  const pressure=n===frame.count-1&&frame.bids>=2&&frame.explicit&&temper.test(plain(m));
  const check=!!bid(plain(m));
  if(!pressure&&(n===frame.count-1||at-stamp<30*minute||body.length<24||
     (!check&&stamp>=at-frame.waiting)))continue;
  if(!pressure&&Array.from(tokenSet(body)).some(w=>fresh.has(w))){report.state='kept';return;}
  const note=pressure?'[Ранее отправлено · после нескольких попыток связаться тон стал резче]':
   check?'[Ранее отправлено · попытка связаться]':'[Ранее отправлено · подробности свёрнуты]';
  pending.push({j,r:changeText(r,prefix+note)});
 }
 if(!pending.length){report.state='kept';return;}
 for(const item of pending)rows[item.j]=item.r;
 while(cursor>0&&rows[cursor-1].role==='system')cursor--;
 const photo=archivePhoto(c.chat[parent],rows[cursor-1]);
 if(photo)rows[cursor-1]=photo;
 data.messages=rows;
 report.state='focused';
 report.folded=pending.length;
 report.photo=!!photo;
}
// A direct reply only. A matching last message prevents auxiliary prompts,
// chess commentary, service turns or another preset from picking up the cue.
export function applyMood(c,data,now=Date.now(),report={}){
 if(c.mainApi!=='openai'||!Array.isArray(c.chat)||!suiteActive(c)||!['normal','swipe','regenerate'].includes(data?.type)||
    data.json_schema)return false;
 if(!dialogueHead(data.messages)){report.state='preset';return false;}
 const end=c.chat.length-(data.type==='swipe'?1:0),last=c.chat[end-1];
 const tail=data.messages.findLast(r=>r.role==='user'||r.role==='assistant');
 if(!last?.is_user||last.is_system||tail?.role!=='user')return false;
 report.state='input';
 const body=clean(last.mes),incoming=textOf(tail);
 if(!body||/^\[NOCTURNE:/.test(incoming)||(incoming!==body&&!incoming.endsWith(': '+body)))return false;
 const frame=episode(c,end,now);
 // Freeze the transition at receipt even if the user retries much later.
 const anchor=frame.at!==null&&frame.at<=now?frame.at:now;
 const prior=moodAt(c,end-1,anchor),current=moodAt(c,end,anchor);
 const cue=appraisal(c,end,frame,prior,current,voice);
 if(!addCue(data,cue+'\n'+guard))return false;
 report.state='ordinary';
 if(contactChange(frame,plain(last),prior,current).reunion)focusHistory(c,data,end,frame,anchor,report);
 return true;
}
