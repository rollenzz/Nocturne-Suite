// Final Chat Completion boundary. Never promote free-form text into system instructions.
import {suiteActive,chatIdentity,scopeRevision} from './scope.js';
import {scheduleState} from './calendar.js';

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
// Conditional voice guidance belongs to the dialogue, not a stored mood.
// Leave the interpretation of jokes and vulnerable moments to the full exchange.
const closeness='Когда ей больно или она себя ругает, приласкай её словами. '+
 'Оставь за кадром опровержения, обидные ярлыки и догадки о причинах. '+
 'Если видишь её старания, ласково похвали за что-то конкретное, что она уже сделала. Ласковое обращение может родиться из её рассказа. '+
 'На этом можно остановиться без расспросов и урока. Прямая просьба и безопасность всегда важнее стиля.';
let pending=null;
// A receipt describes client-side formatting only. It never contains prompt
// text, message excerpts, mood labels, model output or attachment identifiers.
export const release='0.13.2';
const states={
 ordinary:'обычный ответ',
 focused:'после ожидания',
 input:'текст в запросе изменён',
 preset:'блок диалога не найден',
 layout:'история не совпала',
 kept:'полный контекст',
 skipped:'обработка пропущена'
};
export function trackContext(c,report){
 if(!pending||pending.id!==chatIdentity(c)||pending.rev!==scopeRevision())return;
 const prev=c.chat[pending.index-1];
 if(!prev?.is_user||prev.is_system)return;
 const state=Object.hasOwn(states,report?.state)?report.state:'skipped';
 pending.receipt={version:release,state};
 if(state==='focused'){
  pending.receipt.folded=Math.max(0,Math.min(8,Number(report.folded)||0));
  pending.receipt.photo=report.photo===true;
 }
}
export function contextLine(c){
 const m=c.chat?.at(-1);
 if(!m||m.is_user||m.is_system)return '';
 const slot=m.swipe_id??0;
 const t=m.swipe_info?.[slot]?.extra?.nocturne_context??m.extra?.nocturne_context;
 if(!t||t.slot!==slot||t.version!==release||!Object.hasOwn(states,t.state))return '';
 const parts=['Вариант '+(slot+1),states[t.state]];
 if(t.state==='focused'){
  parts.push('свёрнуто '+t.folded);
  if(t.photo)parts.push('без старого фото');
 }
 return parts.join(' · ');
}
export function trackDayTags(count){if(pending)pending.days=count||0;}
export function cancelTurn(){pending=null;}
export function prepareTurn(c,data,now=new Date()){
 pending=null;
 if(c.mainApi!=='openai'||!suiteActive(c)||!modes.has(data?.type)||!Array.isArray(data.messages)||data.json_schema||
    !['vertexai','makersuite'].includes(data.chat_completion_source)||!/gemini[^\s/]*flash/i.test(data.model))return;
 const rows=data.messages.map(cleanHistorical);
 const first=rows.findIndex(m=>m.role!=='system');
 if(first<0)return;
 const head=rows.slice(0,first).map(asText).join('\n');
 const personal=head.includes('[NOCTURNE:DIALOGUE]');
 const note=scheduleState(c,now).note;
 const hints=[];
 if(note)hints.push(note);
 if(personal){
  const tail=rows.findLast(m=>m.role==='user'||m.role==='assistant');
  const incoming=tail?.role==='user'?asText(tail):'';
  const service=/^\[NOCTURNE:[A-Z_]+\]/.test(incoming.trimStart());
  const direct=!!incoming.trim()&&!service;
  hints.push('Вы обмениваетесь текстом. Физические ощущения и другие способы связи оставь за кадром, если она сама об этом не заговорила. Где она сейчас, ты знаешь только с её слов.'+
   (incoming.trimStart().startsWith('[NOCTURNE:REOPEN]')?' Можно спросить, если это уместно.':'')+
   (direct?' Когда она ластится, короткий личный отклик может быть всей репликой.':''));
  if(direct)hints.push(closeness);
  if(direct&&/(?:отдохн[её]шь|передохн[её]шь|отвлеч[её]шься|устал(?:[?!. ,]|$)|ты.{0,30}работаешь|тебе.{0,20}перерыв)/iu.test(incoming)){
   hints.push('Она проявляет заботу о тебе. Речь о твоём состоянии и твоих делах. Скажи, чего сам хочешь сейчас. Дай ей побыть заботливой. Остановись, прежде чем переводить тему на её дела.');
  }
 }
 const additions=hints.filter(h=>!head.includes(h));
 if(additions.length)rows.splice(first,0,{role:'system',content:additions.join(' ')});
 data.messages=rows;
 pending={id:chatIdentity(c),rev:scopeRevision(),index:c.chat.length-(data.type==='swipe'?1:0),mode:data.type};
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
