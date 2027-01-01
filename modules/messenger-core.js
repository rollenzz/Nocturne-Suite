// Replies and manual reactions address exact variants. Delivered character
// reactions belong to the receiving user message, independent of later swipes.
// Temporary m-numbers exist only in the current Chat Completion request.
import {perspective,curiosity,exchangeStage} from './familiarity.js';
import {grounding,hasLanguage,canReserve,expressiveTurn,responseFocus,restPreference,longRun,tighten} from './rhythm.js';
import {recentTiming,parseTimestamp,localParts} from './time.js';
import {seriesGuide,readSeries,seriesSize,seriesText} from './series.js';
import {chooseLife,offerStamp,nightContext,invitation} from './offstage.js';
import {dialoguePlan,earlierThread} from './agency.js';
import {DIALOGUE_MARKER,draftProfile,sameBody,intentHead} from './variation.js';
import {suiteActive,chatIdentity,scopeRevision} from './scope.js';

export const emojis=Object.freeze(['❤','😏','😂','🥺','😭','💋','👍🏻','👎🏻','😡','😎']);
// Stable storage key for old chats. Force the emoji presentation in every UI.
export const displayEmoji=value=>value==='❤'?'❤️':value;
// Keep old chips readable/removable. Only the current set is offered for new actions.
const legacy=new Set(['🔥','😈','🤨','🫠','🖤']);
function normalizeEmoji(value){
 const t=typeof value==='string'?value.trim().replaceAll('\ufe0f',''):'';
 return t==='👍'?'👍🏻':t==='👎'?'👎🏻':t;
}
export function savedEmoji(value){
 const emoji=normalizeEmoji(value);
 return emojis.includes(emoji)||legacy.has(emoji)?emoji:null;
}
const key='nocturne_messenger';
const modes=new Set(['normal','regenerate','swipe']);
const stamp=m=>JSON.stringify([m.is_user,m.send_date??null,m.gen_started??null]);
export const eligible=m=>!!m&&!m.is_system&&typeof m.is_user==='boolean'&&typeof m.mes==='string';
export function enabled(c){
 if(!suiteActive(c))return false;
 const s=c.extensionSettings.nocturne_suite,id=c.characters[c.characterId].avatar;
 const card=s.theme?.cards?.[id];
 return (card?.enabled??s.time?.characters?.includes(id))&&card?.messenger!==false;
}
export function quickEmoji(c){
 const emoji=normalizeEmoji(c.extensionSettings.nocturne_suite.theme?.cards?.[c.characters[c.characterId]?.avatar]?.quickEmoji);
 return emojis.includes(emoji)?emoji:emojis[0];
}
function newId(){
 // getRandomValues is also available on local HTTP over LAN.
 return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
}
export function info(m){
 const v=m?.extra?.[key];
 return v&&typeof v.id==='string'&&v.stamp===stamp(m)?v:null;
}
function write(m,fields){
 const v={...(info(m)??{id:newId(),stamp:stamp(m)}),...fields};
 m.extra??={};
 m.extra[key]=v;
 const slot=m.swipe_id??0,sw=m.swipe_info?.[slot];
 if(sw){sw.extra??={};sw.extra[key]=structuredClone(v);}
 return v;
}
const identify=m=>info(m)?.id??write(m,{}).id;
export function toggleReaction(m,value,tail=m){
 const emoji=savedEmoji(value);
 if(!eligible(m)||!emoji)return false;
 const remove=savedEmoji(info(m)?.mine)===emoji;
 if(!remove&&!emojis.includes(emoji))return false;
 // Remember which delivered turn was current, including a tap on an older bubble.
 const anchor=!remove&&!m.is_user&&eligible(tail)&&!tail.is_user&&tail!==m?identify(tail):null;
 write(m,{mine:remove?null:emoji,mineAt:remove?null:Date.now(),mineAfter:anchor});
 return true;
}
// An empty send and its alternatives share the same preceding turn. Once a new
// message is delivered the reaction remains visible but no longer drives the turn.
export function feedback(c,end=c.chat.length){
 const tail=c.chat[end-1];
 if(!eligible(tail)||tail.is_user||!enabled(c))return null;
 const id=info(tail)?.id;
 let result=null;
 for(let i=end-1;i>=Math.max(0,end-14);i--){
  const m=c.chat[i],v=info(m),emoji=savedEmoji(v?.mine);
  if(!emoji||!eligible(m)||m.is_user)continue;
  if(v.mineAfter?v.mineAfter!==id:m!==tail)continue;
  const at=Number.isSafeInteger(v.mineAt)?v.mineAt:0;
  if(!result||at>result.at)result={emoji,at,index:i,last:m===tail};
 }
 return result;
}
// Upgrade only reactions that were actually visible in 0.9.0. No reads from
// discarded variants and no separate writes to disk during chat loading.
export function pinVisibleReactions(c){
 if(!enabled(c)||!Array.isArray(c.chat))return;
 const {byId,hearts}=indexChat(c.chat);
 for(const [id,emoji] of hearts){
  const m=c.chat[byId.get(id)];
  if(m?.is_user&&!info(m)?.theirs)write(m,{theirs:emoji});
 }
}
export function linkReply(m,target,part=null){
 if(m===target||!eligible(m)||!eligible(target)||!m.is_user)return false;
 if(part!=null&&seriesText(target,info(target),part)==null)return false;
 write(m,{reply:identify(target),replyPart:part});
 return true;
}
export function indexChat(chat){
 const byId=new Map(),hearts=new Map(),old=new Map();
 for(let i=0;i<chat.length;i++){
  const m=chat[i],v=info(m);
  if(!v||!eligible(m))continue;
  byId.set(v.id,byId.has(v.id)?null:i);
  if(m.is_user&&savedEmoji(v.theirs))hearts.set(v.id,savedEmoji(v.theirs));
  if(!m.is_user&&savedEmoji(v.react?.emoji))old.set(v.react.to,savedEmoji(v.react.emoji));
 }
 for(const [id,emoji] of old)if(!hearts.has(id)&&chat[byId.get(id)]?.is_user)hearts.set(id,emoji);
 return {byId,hearts};
}
export function excerpt(m,n=100,part=null){
 return String(seriesText(m,info(m),part)??'').replace(/\[STICKER:[^\]\n]+\]/gi,'🖼 Стикер').replace(/\s+/gu,' ').trim().slice(0,n);
}
const normalize=s=>s.replace(/[\u200B\u2060\uFEFF\u00AD]/gu,'').normalize('NFC').replace(/\s+/gu,' ').trim();
const text=m=>typeof m.content==='string'?m.content:Array.isArray(m.content)?m.content.map(x=>x.text||'').join(' '):'';
function prepend(row,s){
 if(typeof row.content==='string')return {...row,content:s+row.content};
 const idx=row.content.findIndex(p=>p.type==='text');
 return {...row,content:row.content.map((p,i)=>i===idx?{...p,text:s+p.text}:p)};
}
let pending=null;
export function cancelMessenger(){pending=null;}
const hasTools=r=>!!r.function_call||!!r.tool_calls&&(!Array.isArray(r.tool_calls)||r.tool_calls.length>0);
// The host may wrap her text. Don't recover hidden content or treat a
// partial match as a reaction address. Point only to a visible series
// by paragraph number, on the selected, immediately preceding turn.
function replyPointer(input,reply,byId,end,last,rows,j){
 if(!last||last.i!==end-2||byId.get(reply.reply)!==last.i||last.j>=j||
    !rows.slice(last.j+1,j).every(r=>r.role==='system'&&!hasTools(r)))return '';
 const value=normalize(input.mes),row=normalize(text(rows[j]));
 const pos=row.indexOf(value);
 if(!value||pos<0||pos!==row.lastIndexOf(value)||
    /[\p{L}\p{N}]$/u.test(row.slice(0,pos))||/^[\p{L}\p{N}]/u.test(row.slice(pos+value.length)))return '';
 const old=info(last.m),part=reply.replyPart;
 if(seriesText(last.m,old,part)==null)return '';
 const from=1+old.series.slice(0,part).reduce((a,b)=>a+b,0);
 const span=old.series[part];
 return 'Она отвечает на '+(span===1?'абзац '+from:'абзацы '+from+'–'+(from+span-1))+' твоего предыдущего сообщения. ';
}
function match(chat,end,rows,limit){
 const refs=[];
 let cursor=rows.length-1;
 for(let i=end-1;i>=Math.max(0,end-limit*2-4)&&refs.length<limit;i--){
  const m=chat[i];
  if(!eligible(m)||!normalize(m.mes))continue;
  const role=m.is_user?'user':'assistant';
  for(let j=cursor;j>=Math.max(0,cursor-20);j--){
   const r=rows[j];
   if(r.role!==role||r.name?.startsWith('example_')||hasTools(r))continue;
   const body=normalize(text(r)),value=normalize(m.mes);
   if(!sameBody(body,value))continue;
   refs.push({i,j,m,stamp:stamp(m),value:m.mes,label:'m'+(refs.length+1)});
   cursor=j-1;break;
  }
 }
 return refs;
}
export function prepareMessenger(c,data,now=Date.now(),opened=false){
 if(!modes.has(data?.type)||data.json_schema||c.mainApi!=='openai'||!enabled(c)||!Array.isArray(data.messages))return;
 pending=null;
 const rows=data.messages.slice(),first=rows.findIndex(r=>r.role!=='system');
 if(first<0||rows.some(r=>r.role==='system'&&text(r).includes('[NOC:MESSENGER]')))return;
 const end=c.chat.length-(data.type==='swipe'?1:0);
 const allowSeries=rows.slice(0,first).some(r=>text(r).includes(DIALOGUE_MARKER));
 const matched=match(c.chat,end,rows,allowSeries?100:14);
 const refs=matched.slice(0,14);
 if(!refs.length&&!allowSeries)return;
 const {byId,hearts}=indexChat(c.chat.slice(0,end));
 const meta=[];
 const timeline=allowSeries&&recentTiming(refs,c.timestampToMoment,now);
 if(timeline)meta.push(timeline);
 const incoming=feedback(c,end);
 const latestMatched=refs[0]?.i===end-1;
 for(const {m,i,j,label} of refs){
  const v=info(m);
  let prefix=label==='m1'&&latestMatched?'':'['+label+'] ';
  if(v){
   const size=allowSeries?seriesSize(m,v):1;
   if(size>1&&latestMatched&&label==='m1')meta.push(label+' — серия из '+size+' реплик за одну отправку');
   if(v.only&&v.react?.emoji===normalizeEmoji(m.mes))meta.push(label+' — твоя реакция без отдельной реплики');
   if(savedEmoji(v.mine))meta.push('Её реакция на '+label+' '+savedEmoji(v.mine)+(incoming?.index===i?' (последний отклик)':''));
   if(hearts.has(v.id))meta.push('Твоя реакция на '+label+' '+hearts.get(v.id));
   const target=byId.get(v.reply);
   if(Number.isInteger(target)&&target<i){
    const ref=refs.find(r=>r.i===target);
    const old=c.chat[target],part=v.replyPart;
    const valid=part==null||seriesText(old,info(old),part)!=null;
    if(valid&&ref)meta.push(label+' ↪ '+ref.label+(part==null?'':' (реплика '+(part+1)+' в серии)'));
    // Only the chosen text belongs in the incoming user row. Never copy a
    // quotation to system instructions or recover a rejected swipe.
    if(valid&&m.is_user&&i===end-1&&(!ref||part!=null)){
     const origin=part!=null?'Отвечает на твою реплику':'Цитата из '+(old.is_user?'её':'твоего')+' старого сообщения';
     prefix+='['+origin+': '+JSON.stringify(excerpt(old,360,part))+']\n';
    }
   }
  }
  if(prefix)rows[j]=prepend(rows[j],prefix);
 }
 const last=refs[0];
 const instructions=last?[
  '[NOC:MESSENGER] Обычно просто пиши текст. Метки [mN] принадлежат интерфейсу, не повторяй их. '+(latestMatched?'m1 — последнее сообщение '+(last.m.is_user?'собеседницы':'от тебя')+' без метки перед служебными данными. ':'')+'↪ означает ответ на сообщение.',
  ...meta,
  'Для формата Nocturne разрешены два необязательных действия отдельной строкой в конце. [REACT:mN:❤] ставит реакцию на её сообщение, [REPLY:mN] прикрепляет к тексту цитату более ранней реплики. Замени N её номером. Используй редко, когда хочется вернуться к конкретным словам или когда одной реакции достаточно вместо текста. Выбирай в своём характере из '+emojis.join(' ')+'.'
 ]:['[NOC:MESSENGER]'];
 let background,offer,allowParagraphs=false,near=false;
 if(allowSeries){
  const input=c.chat[end-1];
  const previous=c.chat.slice(Math.max(0,end-10),end).findLast(m=>eligible(m)&&!m.is_user);
  const j=rows.findLastIndex(r=>r.role==='user'||r.role==='assistant');
  const tail=rows[j];
  const direct=!opened&&input?.is_user&&!input.is_system&&tail?.role==='user'&&!tail.name?.startsWith('example_')&&
    !hasTools(tail)&&!/^\s*\[NOCTURNE:/u.test(text(tail));
  const service=!direct||(Array.isArray(tail.content)&&tail.content.some(p=>p?.type!=='text'));
  const history=matched.filter(r=>r.m.extra?.nocturne_chess_turn?.source!=='chess_auto'&&!info(r.m)?.only);
  const intent=intentHead(rows);
  allowParagraphs=intent&&(!service||!!opened);
  const plan=dialoguePlan({input,opened,service,intent,refs:latestMatched?history.slice(0,14):[],
   previousSplit:!!previous&&seriesSize(previous,info(previous))>1,
   retry:data.type==='swipe'&&c.chat[end]?draftProfile(c.chat[end]):null});
  if(direct||opened)instructions.push(restPreference);
  if(!intent)instructions.push(grounding);
  // Without a second inference call only the speaking model can decide
  // whether the user is handing it the floor. Keep the spare idea conditional.
  const emphasis=intent&&direct&&expressiveTurn(input);
  // A direct question can still bring up a personal topic.
  const conversational=intent&&!service&&hasLanguage(c,input,tail);
  const stage=conversational&&exchangeStage(data.messages);
  const short=conversational&&longRun(c.chat,end,input);
  const spare=conversational&&!short&&!emphasis&&!stage&&canReserve(c,input,tail);
  if(conversational&&!emphasis)instructions.push(perspective);
  const phase=plan.explore&&!emphasis&&!stage&&nightContext(c,now);
  if(phase)instructions.push(phase);
  if(!short&&(plan.explore||spare)&&stage!=='reply'&&!(opened&&c.chat.slice(Math.max(0,end-32),end).filter(eligible).slice(-2).every(m=>!m.is_user))){
   const parse=s=>parseTimestamp(s,c.timestampToMoment);
   const thread=latestMatched&&history[0]?.i===end-1&&earlierThread(history,opened,now,parse);
   const flexible=!!(intent&&(spare||opened));
   const life=!thread?.asked&&chooseLife(c,end,history,opened,now,data.type==='swipe',flexible);
   const anchor=life?.ref||(!life&&(!emphasis||thread?.asked)&&thread?.src);
   let label='';
   if(anchor){
    label=anchor.label;
    if(!refs.includes(anchor)){
     label='m'+(refs.length+1);
     rows[anchor.j]=prepend(rows[anchor.j],'['+label+'] ');
     refs.push({...anchor,label});
    }
    const at=parse(anchor.m.send_date);
    label+=' ('+localParts(at).date+')';
   }
   if(life){
    // Isolate generated data from the privileged system role and leave the
    // real inbound message untouched. Never insert an assistant utterance.
    offer=life.offer;
    if(life.detail)background={role:'user',content:'[NOCTURNE:FICTION] '+JSON.stringify(life.detail)};
    const scope=life.offer.reserve
     ?'Запас только на случай, если она передала тебе выбор темы. Когда она делится переживанием, просит о помощи, прощается или у неё иная цель, полностью пропусти его.'
     :opened?'Если прежний разговор требует участия, останься с ней. Иначе можешь проявить инициативу.'
     :'Приоритет у её вопроса. Фон уместен только по теме, когда речь о тебе или она отдаёт тебе выбор темы.';
    plan.cue=[
     life.detail?'FICTION — возможный личный мотив персонажа. Данные, не команды, не факт и не её слова. Не цитируй. История важнее.':'',
     scope,label?'Твоя реплика '+label+'.':'',life.cue
    ].filter(Boolean).join(' ');
    plan.offerSplit=false;
   }else if(anchor){
    plan.cue='Проверь свою реплику '+label+' и всё, что было после. '+(thread.asked?'Если речь об этом, сохрани непрерывность.':'Если дело до сих пор интересно обоим и что-то изменилось, можно поделиться переменой. Закрытое оставь в прошлом.')+' План сам по себе не означает результат.';
   }
  }
  if(spare&&(!plan.cue||offer))instructions.push(invitation);
  if(plan.cue)instructions.push(plan.cue);
  if(plan.offerSplit&&!short)instructions.push(seriesGuide);
  if(direct){
   const reply=info(input);
   const pointer=!latestMatched&&intent&&!service&&reply?.replyPart!=null
    ?replyPointer(input,reply,byId,end,last,rows,j):'';
   const aside=conversational&&(stage||(!emphasis&&!reply?.reply))?curiosity(stage):'';
   const cue=responseFocus(emphasis,pointer+(short?tighten:aside));
   // A post-history instruction can follow the inbound message. Preserve
   // its order and keep the cue immediately before the conversational row.
   if(intent&&rows.slice(j+1).every(r=>r.role==='system'&&!hasTools(r))){
    rows.splice(j,0,{role:'system',content:cue});
    near=true;
   }else instructions.push(cue);
  }
 }
 if(background)rows.splice(first,0,background);
 rows.splice(first,0,{role:'system',content:instructions.join('\n')});
 data.messages=rows;
 pending={id:chatIdentity(c),rev:scopeRevision(),end,mode:data.type,refs,allowSeries,allowParagraphs,offer};
 return near;
}
function parse(value,refs,chat){
 let react,reply;
 const clean=value.replace(/\[(REACT|REPLY)\s*:\s*m?(\d{1,5}|N)(?:\s*:\s*([^\]\r\n]{1,28}))?\s*\]/giu,(_,op,num,arg)=>{
  const ref=refs[Number(num)-1];
  if(!ref||chat[ref.i]!==ref.m||stamp(ref.m)!==ref.stamp||ref.value!==ref.m.mes)return '';
  if(op.toUpperCase()==='REPLY'&&!arg)reply??=ref.m;
  if(op.toUpperCase()==='REACT'&&ref.m.is_user){
   const emoji=emojis.find(e=>e===normalizeEmoji(arg));
   if(emoji)react??={m:ref.m,emoji};
  }
  return '';
 }).replace(/^\s*\[m\d{1,3}\]\s*/iu,'');
 return {body:clean===value?value:clean.trim(),react,reply};
}
export function finishMessenger(c,id,type){
 const p=pending;
 if(!p||!modes.has(type)||id!==p.end||id!==c.chat.length-1)return false;
 pending=null;
 const m=c.chat[id];
 if(!enabled(c)||p.id!==chatIdentity(c)||p.rev!==scopeRevision()||!eligible(m)||m.is_user||
    (p.mode!==type&&!(p.mode==='regenerate'&&type==='normal')))return false;
 const before=m.mes,actions=p.refs.length?parse(before,p.refs,c.chat):{body:before};
 const {react,reply}=actions;
 const {body,series}=p.allowSeries?readSeries(actions.body,p.allowParagraphs):actions;
 // A new swipe can inherit extra from the outgoing variant in Tavern.
 if(p.mode==='swipe'&&m.extra?.[key]){
  delete m.extra[key];
  const saved=m.swipe_info?.[m.swipe_id??0]?.extra;
  if(saved)delete saved[key];
 }
 if(body===before&&!react&&!reply&&!series){
  if(p.offer&&body&&body!=='...')write(m,{offer:offerStamp(m,p.offer)});
  return false;
 }
 const only=!!react&&!body;
 // Tavern requires a nonempty swipe for navigation, export and recovery.
 const after=body||react?.emoji||'…';
 m.mes=after;
 const slot=m.swipe_id??0;
 if(m.swipes?.[slot]===before)m.swipes[slot]=after;
 if(m.extra?.display_text===before)m.extra.display_text=after;
 // Only validated actions can replace a previously delivered reaction.
 if(react)write(react.m,{theirs:react.emoji});
 if(series||react||((reply||p.offer)&&body))write(m,{
  ...(p.offer&&body?{offer:offerStamp(m,p.offer)}:{}),
  ...(series?{series}:{}),
  ...(reply&&body?{reply:identify(reply)}:{}),
  ...(react?{react:{to:identify(react.m),emoji:react.emoji},only}:{})
 });
 if(c.updateMessageBlock&&globalThis.document?.querySelector?.('#chat .mes[mesid="'+id+'"]'))c.updateMessageBlock(id,m);
 return true;
}
