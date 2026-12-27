// Pick a turn format, never the character's words. No keyword dictionary,
// recalled hidden examples, changes to sampling or cropping after delivery.
import {clean} from './variation.js';

export const rhythmMark='[NOCTURNE:TURN]';
const stripControls=s=>s.replace(/[\u200B\u2060\uFEFF\u00AD]/gu,'').normalize('NFC');
const content=r=>typeof r.content==='string'?[r.content]:
 Array.isArray(r.content)?r.content.filter(p=>p?.type==='text'&&typeof p.text==='string').map(p=>p.text):[];
const key=s=>clean(stripControls(s)).toLocaleLowerCase('ru').replace(/^[\s.!?…,]+|[\s.!?…,]+$/gu,'');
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
  if(t===expected||t.endsWith(': '+expected))return 'format';
 }
 if(joined.trim().startsWith(source))return 'suffix';
 if(joined.trim().endsWith(source))return 'prefix';
 if(raw.length>1)return 'parts';
 return 'other';
}

// The same boundary applies to a single reply, a series and a later opener.
export const grounding='Доверяй её словам о себе. Деталь рассказа сама по себе не подтверждает её самочувствие, привычки или потребности. Твои прежние догадки тоже. Если она ответила на твой вопрос и перевела разговор, считай вопрос закрытым. Прими её ответ без повторной проверки и следуй за новой темой до конца реплики или серии. Оставь бытовые рекомендации для прямой просьбы или явной опасности.';
const context='Прямая просьба и безопасность важнее формы.';
const pace={
 call:'Она позвала тебя по имени. Ей ещё предстоит сказать главное. Отзовись одним звуком или словом и дай ей договорить.',
 brief:'Короткая реплика может быть и переброской, и настоящим вопросом. Если слово за ней, хватит короткого отклика.',
 open:'Если она спрашивает о тебе, оставайся на своей теме до конца ответа. Подхвати то, что тебе самому хочется обсудить. Закончи, когда сказал своё.',
 flex:'Когда тебя только окликнули, хватит одного звука или слова. Если прозвучал вопрос, ответь по существу.'
};
export function directFormat(c,m,tail,match){
 if(match==='service'||m.extra?.media?.length||m.extra?.file||m.extra?.files?.length||
   m.extra?.nocturne_messenger?.reply||tail.tool_calls||tail.function_call||
   (Array.isArray(tail.content)&&tail.content.some(p=>p?.type!=='text')))return null;
 const s=clean(m.mes);
 if(!s||s.startsWith('['))return null;
 // Only exact alignment can assert that this is a bare address. Unmatched
 // messages receive the conditional form, without any inferred user intent.
 if(match!=='same'&&match!=='format')return 'flex';
 const name=c.characters?.[c.characterId]?.name;
 if(typeof name==='string'&&key(name)&&key(s)===key(name))return 'call';
 return s.split(/\s+/u).length<=3?'brief':'open';
}
export function attachFormat(data,first,kind){
 if(!Object.hasOwn(pace,kind)||first<1||data.messages.slice(0,first).some(r=>content(r).some(s=>s.includes(rhythmMark))))return false;
 const rows=data.messages.slice();
 rows.splice(first,0,{role:'system',content:rhythmMark+'\n'+pace[kind]+' '+context});
 data.messages=rows;
 return true;
}

// The latest service turn is the only one that asks for an opener. No
// artificial response to the last inbound text, no topic roulette.
export function opener(facts,retry){
 return ['[NOCTURNE:REOPEN] Новая исходящая реплика после перерыва. Последний обмен уже состоялся.',facts,retry,
  'Пиши со своей стороны. С чего тебе самому захотелось начать разговор сейчас? Подойдёт даже мимолётная мысль. К прошлой теме возвращайся, если она по-прежнему важна или появилось что-то новое. Её последний ответ остаётся в силе.'].filter(Boolean).join(' ');
}
