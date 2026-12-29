// Look at alternatives for this one message only. No rejected text goes into
// a request, a log, a memory entry, or a persistent index.
export function clean(value){
 return typeof value==='string'?value.replace(/^[\s\S]*?<\/think>/i,'').replace(/^\s*<think>/i,'').replace(/\s+/g,' ').trim():'';
}
// Allow a display-name prefix and a formatter capitalising the first
// letter. No fuzzy matches or unmatched content after the message.
const foldInitial=s=>s.replace(/^\p{L}/u,c=>c.toLowerCase());
export function sameBody(value,source){
 if(!source)return false;
 const offset=value.length-source.length;
 if(offset!==0&&(offset<=2||value.slice(offset-2,offset)!==': '))return false;
 return foldInitial(value.slice(offset))===foldInitial(source);
}
const prose=s=>clean(s).replace(/\[(?:STICKER|REACT|REPLY):[^\]]+\]/gi,'').trim();
const words=s=>prose(s).toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{N}]+/gu)||[];
export function terms(s){
 return new Set(words(s).filter(x=>x.length>=5).map(x=>x.slice(0,5)));
}
function similar(a,b){
 if(Math.min(a.size,b.size)<5)return false;
 let shared=0;
 for(const t of a)if(b.has(t))shared++;
 return shared>=3&&shared>=Math.min(a.size,b.size)*0.25;
}
// A repeated shape is a signal to stop prompting for extra sends.
// It is not a limit on the next answer.
export const developed=s=>words(s).length>=32&&/[.!?…]\s+\S/u.test(prose(s));
// Compare outgoing alternatives with the selected, already delivered message.
// Only a boolean is used. Never reinsert an omitted reply or discarded draft.
export function echoesSent(row,sent){
 const start=words(sent).slice(0,2),body=terms(sent);
 if(!row||!start.length)return false;
 const variants=Array.isArray(row.swipes)?row.swipes.slice(-5):[];
 return [...variants,row.mes].some(value=>{
  const w=words(value);
  return (start.length===2&&w[0]===start[0]&&w[1]===start[1])||similar(body,terms(value));
 });
}
// Compare only add-ons after a first sentence. A reply can vary its opening
// while returning to the same sign-off. Keep only a flag, never the words.
function echoesEnding(drafts){
 const tails=drafts.slice(-4).map(s=>{
  const parts=s.split(/[.!?…]+\s+/u).slice(1).slice(-2);
  return terms(words(parts.join(' ')).slice(-20).join(' '));
 });
 return tails.some((a,i)=>tails.slice(0,i).some(b=>{
  if(Math.min(a.size,b.size)<2)return false;
  let common=0;
  for(const t of a)if(b.has(t))common++;
  return common>=2&&common>=Math.min(a.size,b.size)*0.3;
 }));
}
// Detect a closing borrowed from an earlier delivered turn even when the
// alternatives to the current reply differ. Only compare the closing section
// following a substantive response. A match never reproduces the text.
function closingPhrases(value){
 if(typeof value!=='string')return [];
 const visible=prose(value);
 const sentences=visible.split(/[.!?…]+\s+/u);
 if(sentences.length<2)return [];
 const tail=words(sentences.slice(1).slice(-2).join(' ')).slice(-32);
 const phrases=[];
 for(let i=0;i+4<=tail.length;i++){
  const group=tail.slice(i,i+4);
  if(group.filter(word=>word.length>=4).length>=2)phrases.push(group.join(' '));
 }
 return phrases;
}
function echoesHistory(drafts,history){
 if(!history?.length)return false;
 const phrases=new Set(drafts.slice(-4).flatMap(closingPhrases));
 if(!phrases.size)return false;
 return history.some(message=>message?.is_user===false&&!message.is_system&&
  closingPhrases(message.mes).some(phrase=>phrases.has(phrase)));
}
export function draftProfile(row,history){
 const drafts=[...new Set([...(Array.isArray(row.swipes)?row.swipes.slice(-12):[]),row.mes].map(prose).filter(x=>x&&x!=='...'))].slice(-5);
 const openings=drafts.map(words).filter(w=>w.length>=2).map(w=>w.slice(0,2).join(' '));
 const more=drafts.slice(-3);
 const questionTail=more.length>=2&&more.every(s=>/[.!?…]\s+[^.!?…]+\?+["»)]*$/u.test(s));
 const extended=more.length>=2&&more.every(developed);
 const historyEnding=echoesHistory(drafts,history);
 const sets=drafts.map(terms);
 const overlap=sets.slice(0,-1).some(a=>similar(a,sets.at(-1)));
 return {count:drafts.length,developedDraft:developed(drafts.at(-1)),repeated:new Set(openings).size<openings.length,questionTail,extended,overlap,historyEnding,ending:echoesEnding(drafts)||historyEnding};
}
export function retryCue(d){
 if(!d)return '';
 const shifts=[];
 if(d.repeated)shifts.push('Начни с самой мысли, пропусти вводную реакцию и пересказ её слов.');
 if(d.overlap)shifts.push('Сохрани факты переписки, пересмотри саму догадку или свой выбор.');
 if(d.questionTail)shifts.push('В конце уже повторялся встречный вопрос. Если суть сказана, закончи на ней.');
 else if(d.extended)shifts.push('Уже были развёрнутые варианты. Если это игра репликами, попробуй оставить только первую живую реакцию, вплоть до слова.');
 return shifts.join(' ');
}

export const DIALOGUE_MARKER='[NOCTURNE:DIALOGUE]';
// Only a preset in the leading system section may opt into intent-based pacing.
export const INTENT_MARKER='[NOCTURNE:INTENT]';
export function intentHead(rows){
 if(!Array.isArray(rows))return false;
 for(const row of rows){
  if(row?.role!=='system')break;
  const parts=Array.isArray(row.content)?row.content:[{type:'text',text:row.content}];
  if(parts.some(p=>p?.type==='text'&&typeof p.text==='string'&&p.text.includes(INTENT_MARKER)))return true;
 }
 return false;
}
export function attachCue(data,profile){
 if(profile?.historyEnding)return insertInstruction(data,DIALOGUE_MARKER,
  'Вариант вернулся к концовке из прежнего разговора. Выбери, чем откликнуться сейчас. Повторять прежнюю просьбу или распоряжение уместно, только если собеседница сама к нему вернулась или ещё ждёт помощи.');
 if(profile?.ending)return insertInstruction(data,DIALOGUE_MARKER,
  'Попробуй закончить сразу после самого отклика, без привычной концовки. Если это совет, проверка или прощание по твоей инициативе, опусти их целиком. Сохрани то, о чём она попросила, и важное для безопасности.');
 if(intentHead(data?.prompt)){
  if(!profile||!(profile.repeated||profile.overlap||profile.questionTail||profile.extended))return false;
  const cue=profile.extended
   ?'Если она не просила подробностей, оставь одну мысль, на которую ей захочется ответить. Прямой вопрос важнее вступления.'
   :'Если ей достаточно отклика, оставь его одного. Пропусти вступление и оцени, нужна ли ей встречная просьба.';
  return insertInstruction(data,DIALOGUE_MARKER,cue);
 }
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
