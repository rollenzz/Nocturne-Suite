// Look at alternatives for this one message only. No rejected text goes into
// a request, a log, a memory entry, or a persistent index.
export function clean(value){
 return typeof value==='string'?value.replace(/^[\s\S]*?<\/think>/i,'').replace(/^\s*<think>/i,'').replace(/\s+/g,' ').trim():'';
}
function words(t){
 return t.toLowerCase().replace(/ё/g,'е').replace(/\[sticker:[^\]]+\]/gi,'').match(/[\p{L}\p{N}]+/gu)||[];
}
export function opening(t){
 const w=words(clean(t));
 return w.length>=3?w.slice(0,3).join(' '):'';
}
const supposition=/(?:^|[.!?]\s+)(?:похоже|видимо|судя по|наверное|подозреваю|надеюсь, ты (?:уже|ещё)|ты (?:там|опять|уже|всё ещё)|значит,)/iu;
// Only classify discarded alternatives. Compare with the visible end of this
// exchange for empty sends. No names or chat-specific topics are hardcoded.
const story=/(?:^|[^\p{L}])(?:наш(?:[её]л|л[аи])|наткнул(?:ся|ась|ись)|притащил[аи]?|утащил[аи]?|подобрал[аи]?|украсть|утащить|стащить|стащил[аи]?|прибер[её]г|для твоей коллекции|только что (?:мне|у меня|(?:по)?пытал(?:ся|ась|ись)|решил[аи]?)|из моих людей)(?!\p{L})/iu;
const meta=/(?:хочется|захотелось|хочу|просто хотел).{0,55}(?:твоего внимания|тебя в этом разговоре|послушать тебя|тебе написать|продолжить разговор|услышать)/iu;
// Detect the stock rebuttal across punctuation, even when split across bubbles.
// The cue stays conditional. A factual correction can have similar syntax.
const reframing=/(?:^|[^\p{L}])ты\s+не\s+[^.!?…]{1,72}?(?:[.!?…,;:—–-]+\s*|\s+)(?:\[\[bubble\]\]\s*)?(?:а\s+)?(?:ты\s+)?(?:просто|всего лишь)(?!\p{L})/iu;
function themes(text){
 return words(clean(text)).filter(w=>w.length>=6&&!/^(?:котор|теперь|только|сейча|просто|твоег|потом|твоей|сегод|похож|кажет|почему|хорош|своег|однак|впрочем|котен)/u.test(w)).map(w=>w.slice(0,6));
}
// Compare endings by content words, independently of opening variation.
// Only a boolean leaves this function. Do not treat quoted user text or
// alternative swipes as messages that were actually delivered.
function repeatedEnding(drafts,exchange){
 const stems=s=>new Set(words(s).filter(w=>w.length>=4&&!/^(?:очень|только|себя|тебе|тебя|мне|меня|сейчас|теперь|тогда|просто|тоже|этот|этого|всего|когда|можно|чтобы|будет|если|свою|даже|потом|твою|снова|опять|здесь|там)$/u.test(w)).map(w=>w.slice(0,5)));
 const overlap=(a,b)=>{let n=0;for(const w of a)if(b.has(w)&&++n>=2)return true;return false;};
 const prior=exchange.filter(m=>m?.is_user===false&&!m.is_system&&m.extra?.nocturne_chess_turn?.source!=='chess_auto')
  .map(m=>stems(clean(m.mes)));
 const tails=[];
 for(const text of drafts.slice(0,3)){
  const parts=text.split(/(?:[.!?…]+\s+|\[\[bubble\]\])/iu).filter(Boolean);
  if(parts.length<2)continue;
  const last=stems(parts.slice(Math.max(1,parts.length-2)).join(' '));
  if(prior.some(w=>overlap(w,last))||tails.some(w=>overlap(w,last)))return true;
  tails.push(last);
 }
 return false;
}
export function draftProfile(row,exchange=[]){
 const variants=Array.isArray(row.swipes)?row.swipes.slice(-12):[];
 const recent=variants.map(clean).filter(x=>x&&x!=='...').slice(-5);
 const texts=[...variants,row.mes].map(clean).filter(x=>x&&x!=='...').reverse();
 const drafts=[...new Set(texts)].slice(0,5);
 const openings=drafts.map(opening).filter(Boolean);
 const stems=new Map();
 for(const draft of drafts){
  const unique=new Set(words(draft).filter(w=>w.length>=5).map(w=>w.slice(0,5)));
  for(const key of unique)stems.set(key,(stems.get(key)||0)+1);
 }
 const repeated=new Set(openings).size<openings.length ||
  [...stems.values()].some(n=>n>=Math.max(2,Math.ceil(drafts.length*.6))) ||
  new Set(recent).size<recent.length;
 const some=re=>drafts.some(t=>re.test(t));
 const delivered=new Set(exchange.filter(m=>m&&!m.is_system).flatMap(m=>themes(m.mes)));
 const echo=delivered.size>0&&drafts.some(t=>themes(t).some(w=>delivered.has(w)));
 return {count:drafts.length,openings,repeated,ending:repeatedEnding(drafts,exchange),reframing:drafts.slice(0,3).some(t=>reframing.test(t)),question:some(/\?/),echo,story:some(story),meta:some(meta),
  voice:some(/(?:услышать тебя|слышать тебя|тво(?:й|его|им|й же) голос|в этом интерфейсе)/iu),
  projection:some(/(?:ты (?:сама )?уже (?:закончила|освободилась|дома)|твой рабочий день|когда ты работаешь|собираешься (?:ли ты )?(?:уже )?домой)/iu),
  // Classify only the last few alternatives. A previous question about one
  // subject should not block all questions for the remainder of this turn.
  game:drafts.slice(0,2).some(t=>/(?:сделк[ауи]|условие|проверим|угада|твоя очередь|твой ход|нескромный вопрос|выбери|один из двух)/iu.test(t)),
  checkIn:drafts.slice(0,3).some(t=>/(?:дома|добралась|доехала|освободилась|на работе|после работы|закончила работу|в пути|по дороге|как день|как прош[её]л)/iu.test(t)),
  latestQuestion:drafts[0]?.includes('?')||false,
  latestGuess:supposition.test(drafts[0]||''),
  guess:some(supposition),
  coaching:some(/(?:^|[^\p{L}])(?:отложи|выдохни|откинься|переведи дыхание|закрой глаза|сделала перерыв|отвлекись|бросишь свои|отдыхай|ложись|иди уже|оставь работу)(?!\p{L})/iu),
  advice:some(/(?:^|\s)(?:не забудь|иди уже|тебе (?:надо|нужно|стоит)|ложись|отдохни|засыпай|не вздумай|отдыхай|поешь)(?:[\s,.!?]|$)/iu),
  long:drafts.length>0&&drafts.every(t=>words(t).length>=15)};
}

// Repetition and dialogue intent, never a variant number, determine the cue.
export function retryCue(d){
 if(!d?.count)return '';
 if(d.reframing)return 'Если она огорчена, пропусти опровержение и объяснение её чувств. Дай ей почувствовать, как она тебе дорога. На этом можно остановиться. Если она прямо попросила помощи, ответь по существу.';
 if(d.ending)return 'Если она просит разъяснений или помощи, ответь по существу. В личном разговоре смени сам ход. Дай одну собственную реакцию на новое в её словах и закончи на ней. Прежняя концовка, повторные советы и проверка их выполнения здесь лишние.';
 if(d.projection)return 'Опирайся на её последние слова. Если она интересуется тобой, дай ей ответ про себя без встречной проверки того, где она и что делает.';
 if(d.voice)return 'Попробуй выразить отношение прямо в паре слов. Останься в моменте переписки. Если она спросила о чувствах, можно ответить только на это.';
 if(d.coaching)return 'Если она просит помощи, ответь по существу. Иначе откликнись на её слова, оставив за кадром распоряжения и догадки о её занятиях.';
 if(d.meta)return 'Откликнись прямо на то, что она сказала. Сам диалог уже показывает твой интерес.';
 if(d.story&&d.repeated)return 'Если она спрашивает о твоём дне, придерживайся его даты. Можно поделиться впечатлением без новой истории о ком-то ещё.';
 if(d.repeated&&d.latestQuestion)return 'У неё может быть прямой вопрос. Ответь на него, если он есть. В болтовне можно самому добавить что-то вместо очередного расспроса.';
 if(d.repeated&&d.latestGuess)return 'Вместо догадки о ней ответь за себя. Если она дразнит, подыграй ей в самой шутке.';
 if(d.repeated&&d.advice)return 'Ты уже выразил заботу. Если она шутит или ластится, останься в этом моменте. Не заканчивай распоряжением.';
 if(d.repeated)return 'Оставь в стороне первую ассоциацию и знакомую историю о ком-то ещё. Если она спрашивает о тебе, ответь именно о том дне, который она имеет в виду. Не переноси в него дела из других дней. Если она шутит, сыграй свою часть.';
 if(d.guess)return 'Оставь догадки о ней за кадром. Что здесь задело тебя самого? Ответь ей своими словами.';
 if(d.advice)return 'Если она просто делится, оставь распоряжения при себе. Пусть прозвучит твоё собственное отношение.';
 if(d.question)return 'Вместо расспросов можно самому сделать ход в этой игре или прямо откликнуться на её слова.';
 if(d.long)return 'Для лёгкой переписки попробуй оставить только первую живую реакцию.';
 return 'Другой вариант той же реплики. Сохрани смысл её обращения и свободу ответить совсем коротко.';
}

export const DIALOGUE_MARKER='[NOCTURNE:DIALOGUE]';
export function attachCue(data,profile){
 return insertInstruction(data,DIALOGUE_MARKER,retryCue(profile));
}
export function insertInstruction(data,marker,cue){
 if(!Array.isArray(data?.prompt)||!cue)return false;
 // Attach only inside Evening 2's system section, before any user or assistant.
 for(const [i,m] of data.prompt.entries()){
  if(m?.role!=='system')break;
  const insert=text=>text.replace(marker,marker+'\n'+cue);
  let content=m.content;
  if(typeof content==='string'&&content.includes(marker))content=insert(content);
  else if(Array.isArray(content)){
   const j=content.findIndex(p=>p?.type==='text'&&p.text?.includes(marker));
   if(j<0)continue;
   content=content.slice();
   content[j]={...content[j],text:insert(content[j].text)};
  }else continue;
  const copy=data.prompt.slice();
  copy[i]={...m,content};
  data.prompt=copy;
  return true;
 }
 return false;
}
