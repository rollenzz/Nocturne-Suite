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
const stance='Если есть своя позиция, выскажи её и дай ей возразить. Ради спора спорить незачем.';
const bid='Если хочется её внимания, достаточно просто позвать.';
// One invitation to speak per request. A new session and a retry of an
// overextended opener already have a purpose in the final service turn.
export function openingMode(timing,count,developedDraft){
 if(timing?.freshSession&&count===1)return 'contact';
 return developedDraft?'single':'open';
}
export function initiative(refs,opened=false){
 const mine=refs.filter(r=>!r.m.is_user);
 if(opened&&refs.length>1&&refs.slice(0,2).every(r=>!r.m.is_user)){
  return 'Если уже писал подряд, поделись своим без требования ответа.';
 }
 const link=sharedThread(refs);
 if(link&&(opened||link.to===refs[0]?.label)){
  return 'Если в '+link.to+' она подхватила твою мысль из '+link.from+', дай её ответу повлиять на то, чего тебе теперь хочется. Если тема закрыта, отпусти её.';
 }
 if(mine.length>=2&&mine.slice(0,2).every(r=>clean(r.m.mes).includes('?'))){
  return opened?stance:'Если она спросила о тебе, останься на своей теме. Чем ты сам доволен или недоволен? Оставь место её ответу.';
 }
 if(opened&&mine.length&&!clean(mine[0].m.mes).includes('?'))return bid;
 return opened?'Если есть что обсудить, начни с того, что тебя самого зацепило.':own;
}

// Offering a split is separate from recognising it at delivery time.
// Never infer that a brief incoming message needs a brief explanation.
export function dialoguePlan({input,previousSplit,refs,opened,retry,service}){
 if(service&&!opened)return {};
 if(opened==='contact'||opened==='single')return {};
 if(opened)return {cue:initiative(refs,true)};
 const x=input?.extra;
 if(!input?.is_user||input.is_system||shortInput(input)||x?.media?.length||x?.file||x?.files?.length||
    clean(input.mes).startsWith('['))return {};
 const recent=refs.filter(r=>!r.m.is_user).slice(0,2);
 const expanded=recent.length===2&&recent.every(r=>developed(r.m.mes));
 const crowded=previousSplit||expanded||retry?.extended||retry?.questionTail;
 // Do not invite a second topic when the character has been taking the floor.
 if(crowded)return {cue:'Одна фраза может быть целым ответом. Если спросила о тебе, выбери то, что задело тебя самого, без отчёта обо всём подряд.'};
 const cue=initiative(refs);
 return {cue,offerSplit:!x?.nocturne_messenger?.reply};
}
