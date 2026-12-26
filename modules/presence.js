// Расширение сообщает модели факты о переписке. Настроение и реакцию она выбирает сама:
// характер, отношения и историю видно из пресета и самого чата.
import {duration,parseTimestamp,REOPEN_MINUTES} from './time.js';
import {enabled,info,savedEmoji} from './messenger-core.js';
import {clean,DIALOGUE_MARKER} from './variation.js';
import {suiteActive} from './scope.js';

const minute=60000;
const mark='[NOCTURNE:PRESENCE]';
export const VOICE='Ты живой человек в этой переписке. Настроение, эмоции и реакция у тебя свои: они растут из твоего характера и из того, что между вами происходит, могут быть любыми и меняются. Разговор двигаешь и ты: можешь сам принести свою мысль, историю, затею или вопрос. Это мессенджер: пиши соразмерно её сообщению, на короткое или на прощание хватает пары слов. Отвечай на то, что она говорит сейчас, уже сыгранную шутку оставь в прошлом. Что она будет делать дальше, решает она. Пиши только само сообщение.';

// Что произошло между её сообщениями: паузы и твои сообщения без ответа.
// Реакция на сообщение тоже отклик. Шахматные автореплики не считаются.
export function episode(c,end,now){
 const rows=[],taps=new Set(),active=enabled(c);
 for(let i=end-1;i>=Math.max(0,end-64);i--){
  const m=c.chat[i];
  if(!m||m.is_system||typeof m.is_user!=='boolean'||(!i&&!m.is_user))continue;
  if(m.extra?.nocturne_chess_turn?.source==='chess_auto')continue;
  const v=active&&info(m);
  if(!m.is_user&&v?.only&&v.react?.emoji===savedEmoji(m.mes))continue;
  if(!m.is_user&&savedEmoji(v?.mine))taps.add(v.mineAfter||v.id);
  rows.push({user:m.is_user,at:parseTimestamp(m.send_date,c.timestampToMoment),id:v?.id});
 }
 rows.reverse();
 const direct=rows.at(-1)?.user===true;
 const past=direct?rows.slice(0,-1):rows;
 const left=past.findLastIndex(r=>r.user);
 const outgoing=past.slice(left+1);
 const at=direct?rows.at(-1).at:now;
 const timed=left>=0&&at!==null&&at<=now&&rows.slice(left).every((r,i,a)=>
  r.at!==null&&r.at<=at&&(!i||r.at>=a[i-1].at));
 const last=outgoing.at(-1);
 return {direct,count:outgoing.length,reacted:outgoing.some(r=>taps.has(r.id)),
  span:timed?at-past[left].at:null,lag:timed&&last?at-last.at:null};
}

export function facts(e){
 const long=e.span>=REOPEN_MINUTES*minute;
 return [
  long?'Между её прошлым и этим сообщением прошло '+duration(e.span)+'.':'',
  e.count>1?'За это время ты отправил сообщений: '+e.count+'.':'',
  e.count>1&&e.lag>=minute?'Она ответила через '+duration(e.lag)+' после твоего последнего.':'',
  e.reacted?'На твоё сообщение она ставила реакцию.':''
 ].filter(Boolean).join(' ');
}

const textOf=m=>clean(Array.isArray(m?.content)?m.content.map(x=>x.text||'').join(' '):m?.content);
export function dialogueHead(rows){
 if(!Array.isArray(rows))return false;
 for(const row of rows){
  if(row.role!=='system')break;
  if(textOf(row).includes(DIALOGUE_MARKER))return true;
 }
 return false;
}

// Только прямой ответ на её сообщение. Пустая отправка описана в continuation.js.
export function applyPresence(c,data,now=Date.now(),report={}){
 if(c.mainApi!=='openai'||!Array.isArray(c.chat)||!suiteActive(c)||!['normal','swipe','regenerate'].includes(data?.type)||
    data.json_schema)return false;
 if(!dialogueHead(data.messages)){report.state='preset';return false;}
 const end=c.chat.length-(data.type==='swipe'?1:0),last=c.chat[end-1];
 const tail=data.messages.findLast(r=>r.role==='user'||r.role==='assistant');
 if(!last?.is_user||last.is_system||tail?.role!=='user')return false;
 report.state='input';
 const body=clean(last.mes),incoming=textOf(tail);
 if(!body||/^\[NOCTURNE:/.test(incoming)||(incoming!==body&&!incoming.endsWith(': '+body)))return false;
 const i=data.messages.findIndex(r=>r.role!=='system');
 if(i<1||data.messages.slice(0,i).some(r=>textOf(r).includes(mark)))return false;
 const frame=episode(c,end,now);
 const rows=data.messages.slice();
 rows.splice(i,0,{role:'system',content:[mark,VOICE,facts(frame)].filter(Boolean).join('\n')});
 data.messages=rows;
 report.state='ordinary';
 return true;
}
