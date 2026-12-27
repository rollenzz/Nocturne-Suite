// Look at alternatives for this one message only. No rejected text goes into
// a request, a log, a memory entry, or a persistent index.
export function clean(value){
 return typeof value==='string'?value.replace(/^[\s\S]*?<\/think>/i,'').replace(/^\s*<think>/i,'').replace(/\s+/g,' ').trim():'';
}
function opening(t){
 const w=clean(t).toLowerCase().replace(/ё/g,'е').replace(/\[sticker:[^\]]+\]/gi,'').match(/[\p{L}\p{N}]+/gu)||[];
 return w.length>=2?w.slice(0,2).join(' '):'';
}
export function draftProfile(row){
 const drafts=[...new Set([...(Array.isArray(row.swipes)?row.swipes.slice(-12):[]),row.mes].map(clean).filter(x=>x&&x!=='...'))].slice(-5);
 const openings=drafts.map(opening).filter(Boolean);
 // Distinct openings can still all hand the conversation back with
 // a second, unsolicited question. Measure form only, never store texts.
 const more=drafts.slice(-3).map(s=>s.replace(/\[(?:STICKER|REACT|REPLY):[^\]]+\]/gi,'').trim());
 const questionTail=more.length>=2&&more.every(s=>/[.!?…]\s+[^.!?…]+\?+["»)]*$/u.test(s));
 return {count:drafts.length,repeated:new Set(openings).size<openings.length,questionTail};
}
export function retryCue(d){
 if(d?.questionTail)return 'В нескольких вариантах подряд после первой мысли шёл встречный вопрос. Если суть уже сказана, закончи на ней.';
 return d?.repeated?'Прошлые варианты этой реплики начинались одинаково. Зайди с другой стороны.':'';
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
