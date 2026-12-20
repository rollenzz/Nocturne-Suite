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
export function draftProfile(row){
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
 return {count:drafts.length,openings,repeated,question:some(/\?/),
  latestQuestion:drafts[0]?.includes('?')||false,
  latestGuess:supposition.test(drafts[0]||''),
  guess:some(supposition),
  advice:some(/(?:^|\s)(?:не забудь|иди уже|тебе (?:надо|нужно|стоит)|ложись|отдохни|засыпай|не вздумай|отдыхай|поешь)(?:[\s,.!?]|$)/iu),
  long:drafts.length>0&&drafts.every(t=>words(t).length>=15)};
}

// Repetition and dialogue intent, never a variant number, determine the cue.
export function retryCue(d){
 if(!d?.count)return '';
 if(d.repeated&&d.latestQuestion)return 'Для игры или болтовни ответь на её ход своим, без поиска ещё одной подробности.';
 if(d.repeated&&d.latestGuess)return 'Вместо догадки о ней ответь за себя. Если она дразнит, подыграй ей в самой шутке.';
 if(d.repeated&&d.advice)return 'Ты уже выразил заботу. Если она шутит или ластится, останься в этом моменте. Не заканчивай распоряжением.';
 if(d.repeated)return 'Оставь в стороне первую ассоциацию и знакомую историю о ком-то ещё. Если она спрашивает о тебе, расскажи, что лично тебя сегодня увлекло или задело. Если она шутит, сыграй свою часть.';
 if(d.guess)return 'Оставь догадки о ней за кадром. Что здесь задело тебя самого? Ответь ей своими словами.';
 if(d.advice)return 'Если она просто делится, оставь распоряжения при себе. Пусть прозвучит твоё собственное отношение.';
 if(d.question)return 'Вместо расспросов можно самому сделать ход в этой игре или прямо откликнуться на её слова.';
 if(d.long)return 'Для лёгкой переписки попробуй оставить только первую живую реакцию.';
 return 'Другой вариант той же реплики. Сохрани смысл её обращения и свободу ответить совсем коротко.';
}

export const DIALOGUE_MARKER='[NOCTURNE:DIALOGUE]';
export function attachCue(data,profile){
 if(!Array.isArray(data?.prompt))return false;
 const cue=retryCue(profile);
 if(!cue)return false;
 // Attach only inside Evening 2's system section, before any user or assistant.
 for(const [i,m] of data.prompt.entries()){
  if(m?.role!=='system')break;
  const insert=text=>text.replace(DIALOGUE_MARKER,DIALOGUE_MARKER+'\n'+cue);
  let content=m.content;
  if(typeof content==='string'&&content.includes(DIALOGUE_MARKER))content=insert(content);
  else if(Array.isArray(content)){
   const j=content.findIndex(p=>p?.type==='text'&&p.text?.includes(DIALOGUE_MARKER));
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
