// Final Chat Completion boundary. Never promote free-form text into system instructions.
import {suiteActive,chatIdentity,scopeRevision} from './scope.js';
import {scheduleState} from './calendar.js';
import {INTENT_MARKER,DIALOGUE_MARKER} from './variation.js';
import {VERSION} from './version.js';

const modes=new Set(['normal','regenerate','swipe']);
const timingLine=/^(?:Дата переписки\s*·\s*(?:смена дня с |далее )\d{4}-\d\d-\d\d[^\r\n]{0,380}·\s*(?:пауза |в следующей реплике )[^\r\n]{1,320}|\[NOCTURNE TIME MARKER:\s*(?:далее |смена дня с )[^\]\r\n]{1,580}\])$/iu;
export function removeClockLines(value){
 if(typeof value!=='string'||(!value.includes('Дата переписки')&&!value.includes('[NOCTURNE TIME MARKER:'))||value.includes('```'))return value;
 const rows=value.split(/\r?\n/),kept=rows.filter(s=>!timingLine.test(s.trim()));
 if(rows.length===kept.length)return value;
 const next=kept.join('\n').trim();
 return next||value;
}
function asText(m){
 if(typeof m?.content==='string')return m.content;
 return Array.isArray(m?.content)?m.content.map(t=>t?.text||'').join(' '):'';
}
function cleanHistorical(m){
 if(m?.role!=='assistant'||m.tool_calls||m.name?.startsWith('example_'))return m;
 if(typeof m.content==='string'){
  const content=removeClockLines(m.content);
  return content===m.content?m:{...m,content};
 }
 if(!Array.isArray(m.content))return m;
 return {...m,content:m.content.map(p=>p?.type==='text'?{...p,text:removeClockLines(p.text)}:p)};
}
let pending=null;
// A receipt describes client-side formatting only. It never contains prompt
// text, message excerpts, mood labels, model output or attachment identifiers.
export const release=VERSION;
const states={
 opener:'новый разговор',
 followup:'вдогонку',
 unverified:'продолжение не подтверждено',
 ordinary:'обычный ответ',
 input:'текст в запросе изменён',
 preset:'блок диалога не найден',
 skipped:'обработка пропущена'
};
export function trackContext(c,report){
 if(!pending||pending.id!==chatIdentity(c)||pending.rev!==scopeRevision())return;
 const prev=c.chat[pending.index-1];
 if(!prev||prev.is_system||(!prev.is_user&&!['opener','followup','unverified'].includes(report?.state)))return;
 const state=Object.hasOwn(states,report?.state)?report.state:'skipped';
 pending.receipt={version:release,state};
 if(report?.near===true)pending.receipt.near=true;
 if(state==='followup'&&['matched','unknown'].includes(report.anchor))pending.receipt.anchor=report.anchor;
 if(['call','brief','open','intent','flex','contact','single'].includes(report?.format))pending.receipt.format=report.format;
 if(['format','prefix','suffix','parts','other'].includes(report?.match))pending.receipt.match=report.match;
}
// This is a settings check, independent of the selected swipe's receipt.
// The global Chat Completion order is separate from the prompt definitions.
export function rhythmStatus(c){
 const cfg=c.chatCompletionSettings;
 const prompts=cfg?.prompts;
 const order=cfg?.prompt_order?.find?.(g=>String(g?.character_id)==='100001')?.order;
 if(!Array.isArray(prompts)||!Array.isArray(order))return 'Настройки пресета недоступны';
 const history=order.findIndex(r=>r?.identifier==='chatHistory'&&r.enabled);
 const active=order.slice(0,history<0?order.length:history).filter(r=>r?.enabled).map(r=>prompts.find(p=>p?.identifier===r.identifier))
  .filter(p=>p?.role==='system'&&p.injection_position!==1&&(!p.injection_trigger?.length||p.injection_trigger.includes('normal')));
 const has=(list,tag)=>list.some(p=>typeof p?.content==='string'&&p.content.includes(tag));
 if(!has(prompts,INTENT_MARKER))return 'В пресете нет блока ритма';
 if(!has(active,INTENT_MARKER)||!has(active,DIALOGUE_MARKER))return 'Проверь блоки 05 и 06 в пресете';
 return 'Включён в пресете';
}
export function contextLine(c){
 const m=c.chat?.at(-1);
 if(!m||m.is_user||m.is_system)return '';
 const slot=m.swipe_id??0;
 const t=m.swipe_info?.[slot]?.extra?.nocturne_context??m.extra?.nocturne_context;
 if(!t||t.slot!==slot||t.version!==release||!Object.hasOwn(states,t.state))return '';
 const parts=['Вариант '+(slot+1),states[t.state]];
 if(t.state==='followup')parts.push(t.anchor==='matched'?'прошлый ответ найден':'прошлый ответ не сверён');
 const formats={intent:'ритм по смыслу',call:'оклик',brief:'короткая входящая',open:'свободная длина',flex:'по смыслу',contact:'приветствие',single:'одна реплика'};
 if(Object.hasOwn(formats,t.format))parts.push(formats[t.format]);
 if(t.near)parts.push('подсказка рядом с репликой');
 return parts.join(' · ');
}
export function trackDayTags(count){if(pending)pending.days=count||0;}
export function cancelTurn(){pending=null;}
export function prepareTurn(c,data,now=new Date()){
 pending=null;
 if(c.mainApi!=='openai'||!suiteActive(c)||!modes.has(data?.type)||!Array.isArray(data.messages)||data.json_schema)return;
 const first=data.messages.findIndex(m=>m.role!=='system');
 if(first<1)return;
 const flash=['vertexai','makersuite'].includes(data.chat_completion_source)&&/gemini[^\s/]*flash/i.test(data.model);
 // Receipts apply to all supported chat routes. Keep text cleanup Flash-only.
 pending={id:chatIdentity(c),rev:scopeRevision(),index:c.chat.length-(data.type==='swipe'?1:0),mode:data.type,flash};
 if(!flash)return;
 const rows=data.messages.map(cleanHistorical);
 const head=rows.slice(0,first).map(asText).join('\n');
 const note=scheduleState(c,now).note;
 const hints=[];
 if(note)hints.push(note);
 const additions=hints.filter(h=>!head.includes(h));
 if(additions.length)rows.splice(first,0,{role:'system',content:additions.join(' ')});
 data.messages=rows;
}
// A pasted quote, old selected swipe or user message must never be edited.
// Restrict cleanup to the freshly completed model response for this request.
export function finishTurn(c,id,type){
 const p=pending;
 if(!p||!modes.has(type)||!Number.isInteger(id)||p.index!==id||id!==c.chat.length-1)return false;
 pending=null;
 if(c.mainApi!=='openai'||!suiteActive(c)||p.id!==chatIdentity(c)||p.rev!==scopeRevision())return false;
 if(type!==p.mode&&!(p.mode==='regenerate'&&type==='normal'))return false;
 const m=c.chat[id];
 if(m?.is_user!==false||m.is_system)return false;
 const slot=m.swipe_id??0;
 for(const entry of [m,m.swipe_info?.[slot]]){
  if(!entry)continue;
  if(p.receipt){
   entry.extra??={};
   entry.extra.nocturne_context={...p.receipt,slot};
  }else if(entry.extra)delete entry.extra.nocturne_context;
 }
 if(!p.flash)return false;
 const before=m.mes;
 let after=removeClockLines(before);
 // Only a prefix emitted for this request, on a fresh Flash reply.
 const tag=p.days&&typeof after==='string'&&after.match(/^\s*\[d([1-9]\d{0,2})\]\s+(?=\S)/u);
 if(tag&&Number(tag[1])<=p.days)after=after.slice(tag[0].length);
 if(after===before)return false;
 m.mes=after;
 if(Array.isArray(m.swipes)&&m.swipes[slot]===before)m.swipes[slot]=after;
 if(m.extra?.display_text===before)m.extra.display_text=after;
 c.updateMessageBlock?.(id,m);
 return true;
}
