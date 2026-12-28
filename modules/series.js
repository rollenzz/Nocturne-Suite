// One generated variant, with explicit sends or opt-in plain paragraphs. The model picks the
// boundaries. Persist only paragraph counts, never markup or duplicate text.
export const seriesGuide='Только если после отправки возникла самостоятельная приписка вдогонку, отдели её строкой [[BUBBLE]].';

const paragraphs=s=>s.split(/\r?\n(?:[ \t]*\r?\n)+/u);
const marker=/^[ \t]*\[\[BUBBLE\]\][ \t]*\r?$/imu;
// The stored text stays byte-for-byte unchanged. Never guess a boundary
// within a paragraph, a list, a quote, a code block or a service message.
function chatParagraphs(body){
 const blocks=paragraphs(body.trim());
 if(blocks.length<2||blocks.length>4)return {body};
 const sticker=/^\[STICKER:[^\]\r\n]+\]$/iu.test(blocks.at(-1).trim());
 if(sticker)blocks.pop();
 if(blocks.length<2||blocks.length>3)return {body};
 const plain=blocks.map(s=>s.replace(/\s*\[STICKER:[^\]\r\n]+\]$/iu,''));
 if(plain.some(s=>!s.trim()||/[\r\n`<>|]|\[\[|\]\(|^\s*(?:[#*>+~-]|\d+[.)]\s|\[)/u.test(s)))return {body};
 const series=blocks.map(()=>1);
 if(sticker)series[series.length-1]++;
 return {body,series};
}
export function readSeries(value,allowParagraphs=false){
 if(!marker.test(value))return allowParagraphs?chatParagraphs(value):{body:value};
 const groups=[''];
 let fence='';
 for(const line of value.split('\n')){
  const code=line.match(/^ {0,3}(`{3,}|~{3,})/u)?.[1];
  if(code&&!fence)fence=code;
  else if(code?.startsWith(fence)&&line.trim()===code)fence='';
  if(!fence&&marker.test(line)){groups.push('');continue;}
  groups[groups.length-1]+=line+'\n';
 }
 if(groups.length===1)return {body:value};
 const parts=groups.map(s=>s.trim()).filter(Boolean);
 // Keep a final sticker attached to the preceding send.
 if(parts.length>1&&/^\[STICKER:[^\]]+\]$/iu.test(parts.at(-1))){
  const sticker=parts.pop();
  parts[parts.length-1]+='\n'+sticker;
 }
 const body=parts.join('\n\n');
 // Never discard extra prose.
 if(parts.length<2||parts.length>3)return {body};
 return {body,series:parts.map(s=>paragraphs(s).length)};
}

export function seriesSize(m,info){
 const counts=info?.series;
 if(!Array.isArray(counts)||counts.length<2||counts.length>3||
    !counts.every(n=>Number.isSafeInteger(n)&&n>0)||m?.is_user!==false||typeof m.mes!=='string')return 1;
 return paragraphs(m.mes.trim()).length===counts.reduce((a,b)=>a+b,0)?counts.length:1;
}

// Index into the selected variant only. Keep an invalidated quote unavailable
// when an edit has changed the paragraph structure.
export function seriesText(m,info,part){
 if(part==null)return m?.mes;
 const size=seriesSize(m,info);
 if(size===1||!Number.isInteger(part)||part<0||part>=size)return null;
 const start=info.series.slice(0,part).reduce((a,b)=>a+b,0);
 return paragraphs(m.mes.trim()).slice(start,start+info.series[part]).join('\n\n');
}

// Move the already formatted paragraphs. No second Markdown pass or innerHTML.
// Unsupported markup stays in the original single bubble, including on edit.
export function renderSeries(box,m,info){
 const counts=seriesSize(m,info)>1?info.series:null;
 const wrapped=Array.from(box.querySelectorAll(':scope > .noc-part'));
 if(wrapped.length){
  if(counts&&wrapped.length===counts.length&&wrapped.every((part,i)=>part.dataset.count===String(counts[i])))return;
  for(const part of wrapped)part.replaceWith(...part.childNodes);
 }
 if(!counts)return;
 let total=counts.reduce((a,b)=>a+b,0);
 const nodes=[...box.childNodes];
 const blocks=nodes.filter(n=>n.nodeType!==3||n.textContent.trim());
 const sticker=blocks.at(-1)?.classList?.contains('noc-sticker-render')?blocks.pop():null;
 // The sticker renderer can move a standalone sticker out of its last P.
 if(sticker&&blocks.length===total-1&&counts.at(-1)>1&&/^\[STICKER:[^\]]+\]$/iu.test(paragraphs(m.mes.trim()).at(-1).trim()))total--;
 if(blocks.length!==total||blocks.some(n=>n.nodeName!=='P')){
  // Some display modes supply one plain text node rather than Markdown.
  if(sticker||blocks.length!==1||blocks[0].nodeType!==3||blocks[0].data.trim()!==m.mes.trim())return;
  const lines=paragraphs(blocks[0].data.trim());
  blocks.length=0;
  for(const line of lines){
   const p=document.createElement('p');p.textContent=line;blocks.push(p);
  }
 }
 const parts=counts.map(count=>{
  const part=document.createElement('div');
  part.className='noc-part';
  part.dataset.count=String(count);
  part.append(...blocks.splice(0,count));
  return part;
 });
 if(sticker)parts.at(-1).append(sticker);
 box.replaceChildren(...parts);
}
