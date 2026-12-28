// Rebuild from the selected branch on each request. Text is used locally
// for overlap only. A shared stem is a possible link, never proof of intent.
import {clean,terms,developed} from './variation.js';
import {shortInput} from './rhythm.js';

function sharedThread(refs){
 const introduced=new Map();
 let anchor=null;
 for(const {m,label} of refs.slice(0,8).reverse()){
  const hits=new Map();
  for(const term of terms(m.mes)){
   if(!introduced.has(term))introduced.set(term,m.is_user?null:label);
   const from=introduced.get(term);
   if(m.is_user&&from){
    hits.set(from,(hits.get(from)||0)+1);
    if(hits.get(from)>=2)anchor={from,to:label};
   }
  }
 }
 return anchor;
}
const own='Если разговор о тебе, чем тебе хочется поделиться? Даже в привычном деле ты можешь передумать, промахнуться, захотеть чего-то другого. Одного интересного тебе момента бывает достаточно.';
const opening='Можно просто захотеть её внимания. Если есть спорная мысль, выскажи собственную позицию и оставь место возражению. Выбери одно, только если хочется.';
// One invitation to speak per request. A new session and a retry of an
// overextended opener already have a purpose in the final service turn.
export function openingMode(timing,count,developedDraft){
 if(timing?.freshSession&&count===1)return 'contact';
 return developedDraft?'single':'open';
}
export function initiative(refs,opened=false){
 if(opened&&refs.length>1&&refs.slice(0,2).every(r=>!r.m.is_user)){
  return 'Если уже писал подряд, поделись своим без требования ответа.';
 }
 const link=sharedThread(refs);
 if(link&&(opened||link.to===refs[0]?.label)){
  return 'Если в '+link.to+' она подхватила твою мысль из '+link.from+', дай её ответу повлиять на то, чего тебе теперь хочется. Если тема закрыта, отпусти её.';
 }
 return opened?opening:own;
}

// Follow a distinctive subject that originated on the character side.
// Require a second speaker to have picked it up. A word shared by chance
// cannot establish a commitment or its outcome.
export function earlierThread(refs,opened,now,parse){
 const recent=refs[0];
 if(!recent||refs.length<3)return;
 const docs=refs.map(r=>terms(r.m.mes)),df=new Map();
 for(const set of docs)for(const token of set)df.set(token,(df.get(token)||0)+1);
 let best;
 for(let i=2;i<refs.length;i++){
  const src=refs[i];
  if(src.m.is_user||src.i===0)continue;
  const at=parse(src.m.send_date);
  if(!at||at>now||now-at>7*86400000)continue;
  const termsHere=[...docs[i]].filter(t=>df.get(t)<=4&&!docs.slice(i+1).some(d=>d.has(t)));
  if(termsHere.length<2)continue;
  // A new question referencing an old subject takes precedence. For a
  // spontaneous return require a gap and leave recent exchanges alone.
  if(!opened){
   if(termsHere.filter(t=>docs[0].has(t)).length>=2)return {src,asked:true};
   continue;
  }
  if(now-at<86400000||i<6||docs.slice(0,4).some(d=>termsHere.some(t=>d.has(t))))continue;
  for(let j=i-1;j>=Math.max(4,i-4);j--){
   if(!refs[j].m.is_user)continue;
   const overlap=termsHere.filter(t=>docs[j].has(t)).length;
   if(overlap>=2&&(!best||overlap>best.overlap))best={src,overlap};
  }
 }
 return best;
}

// Offering a split is separate from recognising it at delivery time.
// Never infer that a brief incoming message needs a brief explanation.
export function dialoguePlan({input,previousSplit,refs,opened,retry,service,intent=false}){
 if(service&&!opened)return {};
 if(opened==='contact'||opened==='single')return {};
 if(opened)return {cue:initiative(refs,true),explore:!(refs.length>1&&refs.slice(0,2).every(r=>!r.m.is_user))};
 const x=input?.extra;
 if(!input?.is_user||input.is_system||x?.media?.length||x?.file||x?.files?.length||
    clean(input.mes).startsWith('['))return {};
 if(shortInput(input)){
  if((clean(input.mes).match(/[\p{L}\p{N}]+/gu)||[]).length<2||!clean(input.mes).includes('?')||x?.nocturne_messenger?.reply)return {};
  return {explore:true};
 }
 const explore=!x?.nocturne_messenger?.reply;
 const recent=refs.filter(r=>!r.m.is_user).slice(0,2);
 const expanded=recent.length===2&&recent.every(r=>developed(r.m.mes));
 const crowded=previousSplit||expanded||retry?.extended||retry?.questionTail;
 // With an intent-aware preset, length may suppress optional formatting
 // help but cannot ask for a personal story or decide the response size.
 if(intent)return {explore,offerSplit:explore&&!crowded&&!retry?.repeated&&!retry?.overlap};
 // Do not invite a second topic when the character has been taking the floor.
 if(crowded)return {explore,cue:'Одна фраза может быть целым ответом. Если спросила о тебе, выбери то, что задело тебя самого, без отчёта обо всём подряд.'};
 const cue=initiative(refs);
 return {cue,explore,offerSplit:explore};
}
