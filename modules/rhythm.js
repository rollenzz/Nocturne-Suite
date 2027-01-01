// Pick a turn format, never the character's words. No keyword dictionary,
// recalled hidden examples, changes to sampling or cropping after delivery.
import {clean,sameBody,intentHead} from './variation.js';

export const rhythmMark='[NOCTURNE:TURN]';
const stripControls=s=>s.replace(/[\u200B\u2060\uFEFF\u00AD]/gu,'').normalize('NFC');
const content=r=>typeof r.content==='string'?[r.content]:
 Array.isArray(r.content)?r.content.filter(p=>p?.type==='text'&&typeof p.text==='string').map(p=>p.text):[];
const key=s=>clean(stripControls(s)).toLocaleLowerCase('ru').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'');
const asText=s=>clean(stripControls(s));
// Match only text already in the request. Account for multipart text, a
// display name and invisible formatting. Never accept arbitrary suffixes.
export function compareInput(m,row){
 const raw=content(row);
 const source=clean(m.mes),joined=clean(raw.join(' '));
 if(!source||!joined||/^\[NOCTURNE:/.test(joined))return 'service';
 if(joined===source||joined.endsWith(': '+source))return 'same';
 const expected=asText(source);
 if(!expected)return 'service';
 for(const value of [joined,raw.join('')]){
  const t=asText(value);
  if(sameBody(t,expected))return 'format';
 }
 if(joined.trim().startsWith(source))return 'suffix';
 if(joined.trim().endsWith(source))return 'prefix';
 if(raw.length>1)return 'parts';
 return 'other';
}

// The same boundary applies to a single reply, a series and a later opener.
export const grounding='Доверяй её словам о себе. Деталь рассказа, эмодзи и твои догадки не подтверждают её самочувствие или потребности. Учитывай, сколько прошло времени с описанного события. Если она уже ответила и сменила тему, вопрос закрыт. Советы и проверки оставь для просьбы или явной опасности.';
// Emphasis changes which optional material we bring into a turn. It never
// labels an emotion or tells the character what the user is feeling.
export function expressiveTurn(m){
 const s=clean(m?.mes);
 return /(?:\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}\s]*){3}|[!?！？]{3}/u.test(s);
}
// This preference belongs to the leading system instructions. Google routes can
// present a later system row as part of the user's message.
export const restPreference='Собеседница сама выбирает, когда ей отдыхать. Предложение прилечь, отложить телефон или закончить вечер уместно по её просьбе, по вашей договорённости либо в ответ на её собственное желание отдохнуть сейчас. Когда она делится чувствами, останься с ней в разговоре до последней строки, без указаний и прощания. Если она продолжает делиться после твоего совета, оставь совет в прошлом. Когда она просит о помощи или есть опасность, помоги по существу.';
// The model copies the shape of its own recent turns. Measure only that shape:
// no topics or wording, and delivered text is never cut.
const wordCount=s=>(clean(s).replace(/\[(?:STICKER|REACT|REPLY):[^\]]+\]/giu,'').match(/[\p{L}\p{N}]+/gu)||[]).length;
const heavy=s=>/\S[ \t]*\r?\n\s*\S/u.test(String(s??'').trim())||wordCount(s)>25;
export function longRun(chat,end,input){
 if(wordCount(input?.mes)>25)return false;
 const own=chat.slice(Math.max(0,end-12),end).filter(m=>!m.is_user&&!m.is_system&&wordCount(m.mes)).slice(-2);
 return own.length===2&&own.every(m=>heavy(m.mes));
}
export const tighten='Два твоих прошлых ответа вышли развёрнутыми. Сейчас отправь одно короткое сообщение с одной мыслью, в одну строку. Если она прямо просит подробностей или помощи, ответь полно.';
export function responseFocus(emphasis,aside=''){
 const focus=emphasis
  ?'Если она растрогана или грустит, побудь с ней. Ответь одной короткой нежной репликой о том, что вас тронуло. Это весь ответ, дальше её ход. Если смысл другой, следуй ему.'
  :'Когда она делится чувствами, ответь на то, что её тронуло. Если тебе стало нежно или больно, можешь просто сказать об этом. На этом передай ей ход.';
 return '[NOC:NOW — служебная подсказка, не слова собеседницы] '+(aside?aside+' ':'')+focus+
  ' Её прямой вопрос или просьба важнее формы. [/NOC:NOW]';
}
const context='Смысл вопроса, просьба о подробностях, помощь и безопасность важнее длины.';
const handoff='В игре и флирте оставь ей следующий ход сразу после своей реплики. Объяснение шутки и догадки о её реакции оставь при себе.';
const brief='Если это только оклик, весь ответ — звук или слово. На короткую эмоциональную реакцию так же коротко отзовись. При прощании попрощайся.';
const pace={
 call:'Она позвала тебя по имени. Весь ответ — один звук или одно слово. Теперь её очередь.',
 brief,
 open:handoff+' Когда есть что рассказать, говори свободно. Остановись там, где уже ждёшь её реакции, даже если это первая фраза.',
 flex:brief+' '+handoff
};
export const shortInput=m=>(clean(m?.mes).match(/[\p{L}\p{N}]+/gu)||[]).length<=3;
function plainText(m,tail){
 if(m.extra?.media?.length||m.extra?.file||m.extra?.files?.length||
   m.extra?.nocturne_messenger?.reply||tail.tool_calls||tail.function_call||
   (Array.isArray(tail.content)&&tail.content.some(p=>p?.type!=='text')))return null;
 const s=clean(m.mes);
 return s&&!s.startsWith('[')?s:null;
}
function nameOnly(c,s){
 const name=c.characters?.[c.characterId]?.name;
 return typeof name==='string'&&key(name)&&key(s)===key(name);
}
// A single unfamiliar word can carry the whole message. Preserve name-only
// replies, sticker controls and service turns. No vocabulary list.
export function hasLanguage(c,m,tail){
 const s=clean(m?.mes).replace(/\[(?:STICKER|REACT|REPLY):[^\]]+\]/gi,'');
 return !!s&&!s.startsWith('[')&&!nameOnly(c,s)&&/\p{L}/u.test(s)&&!tail.tool_calls;
}
// No topic/keyword dictionary. The speaking model decides if the floor
// has actually been passed. Exclude attachments and bare contact signals.
export function canReserve(c,m,tail){
 if(!m?.is_user||m.is_system||tail?.role!=='user')return false;
 const s=plainText(m,tail);
 if(!s||nameOnly(c,s))return false;
 const words=s.match(/[\p{L}]+/gu)||[];
 return words.length>=2||(words[0]?.length>=5&&/[?？]/u.test(s));
}
export function directFormat(c,m,tail,match){
 if(match==='service')return null;
 const s=plainText(m,tail);
 if(!s)return null;
 // Only exact alignment can assert that this is a bare address. Unmatched
 // messages receive the conditional form, without any inferred user intent.
 if(match!=='same'&&match!=='format')return 'flex';
 if(nameOnly(c,s))return 'call';
 return shortInput(m)?'brief':'open';
}
// A preset can own the decision. Retain the verified name-only shortcut.
// No semantic category is inferred or logged from the user's text.
export function applyFormat(c,data,last,tail,match){
 const kind=directFormat(c,last,tail,match);
 if(!kind)return;
 if(kind!=='call'&&intentHead(data.messages)){
  // The host can decorate the input. Leave interpretation to the model.
  if(shortInput(last)){
   const first=data.messages.findIndex(r=>r.role!=='system');
   const cue='Если это только знак контакта, ответь одним словом и передай ей ход. Если есть содержательный вопрос, просьба или переживание, отзовись по существу.';
   data.messages=[...data.messages.slice(0,first),{role:'system',content:cue},...data.messages.slice(first)];
  }
  return 'intent';
 }
 const first=data.messages.findIndex(r=>r.role!=='system');
 if(attachFormat(data,first,kind,last))return kind;
}
export function attachFormat(data,first,kind,last){
 if(!Object.hasOwn(pace,kind)||first<1||data.messages.slice(0,first).some(r=>content(r).some(s=>s.includes(rhythmMark))))return false;
 const rows=data.messages.slice();
 const cue=kind==='flex'&&last&&shortInput(last)?brief:pace[kind];
 rows.splice(first,0,{role:'system',content:rhythmMark+'\n'+cue+' '+context});
 data.messages=rows;
 return true;
}

// The latest service turn is the only one that asks for an opener. No
// artificial response to the last inbound text, no topic roulette.
export function opener(facts,retry,mode='open'){
 const cue=mode==='contact'
  ?'Если осталось срочное дело, спроси о нём прямо. В обычной ситуации всё сообщение — одно короткое приветствие в твоём стиле. На этом передай ей слово.'
  :mode==='single'
   ?'Одна короткая реплика со своей стороны. Скажи главное и дождись её ответа.'
   :'Пиши со своей стороны. Одной реплики достаточно. Если поздоровался или позвал её, здесь можно остановиться.';
 return ['[NOCTURNE:REOPEN] Ты пишешь первым после паузы. Нового сообщения от неё нет.',facts,
  mode==='open'?retry:'','Мотив оставь за кадром. Прошлый обмен уже состоялся. Возвращайся к нему только по делу.',cue].filter(Boolean).join(' ');
}
