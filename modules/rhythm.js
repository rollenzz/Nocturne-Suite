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

const handoff='Если она только окликнула тебя, ей ещё предстоит сказать главное. Весь ответ в таком случае — одно междометие или одно слово. Дальше её очередь.';
const context='Прямая просьба и безопасность важнее формы.';
const pace={
 call:'Она позвала тебя по имени. Очередь сразу возвращается к ней. Отзовись одним коротким звуком или словом. Заверши на нём, без уточнения, вопроса вдогонку и подписи. Если контекст требует помощи, помоги.',
 brief:'Кому сейчас продолжать? '+handoff+' В переброске репликами оставь ей следующий ход. Когда она ждёт от тебя объяснения или истории, расскажи.',
 open:'Если спросили о тебе, побудь в центре разговора. Выбери то, что задело тебя самого, и расскажи в запрошенных подробностях. В остальных случаях остановись, когда мысль закончена. Можно оставить одну фразу.',
 flex:handoff+' Если тебе задали вопрос, даже одним словом, ответь по существу и с той подробностью, которой ждут. Если спросили о тебе, останься на своей истории. Не добавляй встречный вопрос по привычке.'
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
  'Что тебе самому захотелось ей написать за это время? Если осталась важная договорённость или тревога, можно вернуться к ней. В остальных случаях принеси в разговор что-то со своей стороны, о чём она ещё не знает. Если она хотела узнать о тебе больше, а ты отделался общей фразой, у тебя есть повод рассказать конкретный эпизод. Начни с самой мысли, желания или события.',
  'Её последний ответ остаётся в силе. Оставь за кадром повторные проверки её состояния и советы по прошлой ситуации. Достаточно одного повода. Выведи только сообщение.'].filter(Boolean).join(' ');
}
