// Stable references live on the selected swipe, never on a mutable chat index.
// Temporary m-numbers exist only in the current Chat Completion request.
import {suiteActive,chatIdentity,scopeRevision} from './scope.js';

export const emojis=['❤️','😏','😂','🔥','🥺','💋','😈','🤨','🫠','🖤','😭','👍'];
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
 const emoji=c.extensionSettings.nocturne_suite.theme?.cards?.[c.characters[c.characterId]?.avatar]?.quickEmoji;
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
export function toggleReaction(m,emoji){
 if(!eligible(m)||!emojis.includes(emoji))return false;
 write(m,{mine:info(m)?.mine===emoji?null:emoji});
 return true;
}
export function linkReply(m,target){
 if(m===target||!eligible(m)||!eligible(target)||!m.is_user)return false;
 write(m,{reply:identify(target)});
 return true;
}
export function indexChat(chat){
 const byId=new Map(),hearts=new Map();
 for(let i=0;i<chat.length;i++){
  const m=chat[i],v=info(m);
  if(!v||!eligible(m))continue;
  byId.set(v.id,byId.has(v.id)?null:i);
  if(!m.is_user&&emojis.includes(v.react?.emoji))hearts.set(v.react.to,v.react.emoji);
 }
 return {byId,hearts};
}
export function excerpt(m,n=100){
 return String(m?.mes??'').replace(/\[STICKER:[^\]\n]+\]/gi,'🖼 Стикер').replace(/\s+/gu,' ').trim().slice(0,n);
}
const normalize=s=>s.replace(/\s+/gu,' ').trim();
const text=m=>typeof m.content==='string'?m.content:Array.isArray(m.content)?m.content.map(x=>x.text||'').join(' '):'';
function prepend(row,s){
 if(typeof row.content==='string')return {...row,content:s+row.content};
 const idx=row.content.findIndex(p=>p.type==='text');
 return {...row,content:row.content.map((p,i)=>i===idx?{...p,text:s+p.text}:p)};
}
let pending=null;
export function cancelMessenger(){pending=null;}
function match(chat,end,rows){
 const refs=[];
 let cursor=rows.length-1;
 for(let i=end-1;i>=Math.max(0,end-32)&&refs.length<14;i--){
  const m=chat[i];
  if(!eligible(m)||!normalize(m.mes))continue;
  const role=m.is_user?'user':'assistant';
  for(let j=cursor;j>=Math.max(0,cursor-20);j--){
   const r=rows[j];
   if(r.role!==role||r.name?.startsWith('example_')||r.tool_calls)continue;
   const body=normalize(text(r)),value=normalize(m.mes);
   if(body!==value&&!body.endsWith(': '+value))continue;
   refs.push({i,j,m,stamp:stamp(m),value:m.mes,label:'m'+(refs.length+1)});
   cursor=j-1;break;
  }
 }
 return refs;
}
export function prepareMessenger(c,data){
 if(!modes.has(data?.type)||data.json_schema||c.mainApi!=='openai'||!enabled(c)||!Array.isArray(data.messages))return;
 pending=null;
 const rows=data.messages.slice(),first=rows.findIndex(r=>r.role!=='system');
 if(first<0||rows.some(r=>r.role==='system'&&text(r).includes('[NOC:MESSENGER]')))return;
 const end=c.chat.length-(data.type==='swipe'?1:0);
 const refs=match(c.chat,end,rows);
 if(!refs.length)return;
 const {byId,hearts}=indexChat(c.chat.slice(0,end));
 const meta=[];
 for(const {m,i,j,label} of refs){
  const v=info(m);
  let prefix=label==='m1'?'':'['+label+'] ';
  if(v){
   if(v.only&&v.react?.emoji===m.mes)meta.push(label+' — твоя реакция без отдельной реплики');
   if(emojis.includes(v.mine))meta.push('Её реакция на '+label+' '+v.mine);
   if(hearts.has(v.id))meta.push('Твоя реакция на '+label+' '+hearts.get(v.id));
   const target=byId.get(v.reply);
   if(Number.isInteger(target)&&target<i){
    const ref=refs.find(r=>r.i===target);
    if(ref)meta.push(label+' ↪ '+ref.label);
    // A deliberate quote beyond the visible context stays untrusted user data.
    else if(m.is_user&&i===end-1){
     const old=c.chat[target];
     prefix+='[Цитата из '+(old.is_user?'её':'твоего')+' старого сообщения: '+JSON.stringify(excerpt(old,360))+']\n';
    }
   }
  }
  if(prefix)rows[j]=prepend(rows[j],prefix);
 }
 const last=refs[0];
 const instructions=[
  '[NOC:MESSENGER] Обычно просто пиши текст. Метки [mN] принадлежат интерфейсу, не повторяй их. m1 — последнее сообщение '+(last.m.is_user?'собеседницы':'от тебя')+' без метки перед служебными данными. ↪ означает ответ на сообщение.',
  ...meta,
  'Для формата Nocturne разрешены два необязательных действия отдельной строкой в конце. [REACT:mN:❤️] ставит реакцию на её сообщение, [REPLY:mN] прикрепляет к тексту цитату более ранней реплики. Замени N её номером. Используй редко, когда хочется вернуться к конкретным словам или когда одной реакции достаточно вместо текста. Выбирай в своём характере из '+emojis.join(' ')+'.'
 ];
 rows.splice(first,0,{role:'system',content:instructions.join('\n')});
 data.messages=rows;
 pending={id:chatIdentity(c),rev:scopeRevision(),end,mode:data.type,refs};
}
function parse(value,refs,chat){
 let react,reply;
 const clean=value.replace(/\[(REACT|REPLY)\s*:\s*m?(\d{1,5}|N)(?:\s*:\s*([^\]\r\n]{1,28}))?\s*\]/giu,(_,op,num,arg)=>{
  const ref=refs[Number(num)-1];
  if(!ref||chat[ref.i]!==ref.m||stamp(ref.m)!==ref.stamp||ref.value!==ref.m.mes)return '';
  if(op.toUpperCase()==='REPLY'&&!arg)reply??=ref.m;
  if(op.toUpperCase()==='REACT'&&ref.m.is_user){
   const emoji=emojis.find(e=>e.replaceAll('️','')===arg?.trim().replaceAll('️',''));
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
 const before=m.mes,{body,react,reply}=parse(before,p.refs,c.chat);
 // A new swipe can inherit extra from the outgoing variant in Tavern.
 if(p.mode==='swipe'&&m.extra?.[key]){
  delete m.extra[key];
  const saved=m.swipe_info?.[m.swipe_id??0]?.extra;
  if(saved)delete saved[key];
 }
 if(body===before&&!react&&!reply)return false;
 const only=!!react&&!body;
 // Tavern requires a nonempty swipe for navigation, export and recovery.
 const after=body||react?.emoji||'…';
 m.mes=after;
 const slot=m.swipe_id??0;
 if(m.swipes?.[slot]===before)m.swipes[slot]=after;
 if(m.extra?.display_text===before)m.extra.display_text=after;
 if(react||(reply&&body))write(m,{
  ...(reply&&body?{reply:identify(reply)}:{}),
  ...(react?{react:{to:identify(react.m),emoji:react.emoji},only}:{})
 });
 if(c.updateMessageBlock&&globalThis.document?.querySelector?.('#chat .mes[mesid="'+id+'"]'))c.updateMessageBlock(id,m);
 return true;
}
