// A short-lived purpose for one selected text. Never stored in the chat or settings.
import {clean,insertInstruction} from './variation.js';
import {parseTimestamp} from './time.js';

const marker='[NOCTURNE:THREAD]';
const lifetime=30*60*1000;
const motives=[
 'Тебе хочется провести с ней ещё немного времени. Попробуй выторговать себе больше, чем попросил, если она сама подыграет.',
 'Ты по ней соскучился. Сегодня можно дать ей почувствовать это прямо и коротко.',
 'Хочется с ней поспорить о вкусах. У тебя самого есть предпочтение, и тебе любопытно, совпадут ли ваши.',
 'Хочешь обменяться с ней одной неожиданной мелочью о себе. Свою скажи первым.',
 'Хочется отвлечься и обменяться парой коротких подколов. Дай ей удобный шанс поддеть тебя самого.',
 'Хочется сказать ей что-то тёплое, что обычно оставляешь при себе. Обойдись без красивой подводки.',
 'Хочешь поделиться собственным неожиданным вкусом или слабостью. Обойдись без вымышленного случая из прошлого.',
 'Тебе интересно, насколько хорошо она тебя знает. Предложи ей угадать один твой выбор из двух, а потом открой свой ответ.',
 'Хочется её рассмешить. Предложи ей маленькую сделку с шутливым условием, которую можно выполнить прямо здесь.',
 'Хочется немного нежности от неё. Можешь попросить сам, в своей манере, без проверки её чувств.',
 'Ты в настроении честно ответить на один нескромный вопрос о себе. Дай ей возможность его задать.',
];
let records=new WeakMap();
export function resetInitiatives(){records=new WeakMap();}
function slot(m){return m.swipe_id??0;}
function stamp(m){return parseTimestamp(m.send_date)??parseTimestamp(m.gen_started);}
function same(m,entry){
 return !!m && !!entry && slot(m)===entry.slot && stamp(m)===entry.ms && clean(m.mes)===entry.text;
}
function snapshot(m){return {slot:slot(m),ms:stamp(m),text:clean(m.mes)};}
function record(m){return m && records.get(m)?.get(slot(m));}

// Called only after confirming the corresponding outbound generation. At
// GENERATION_ENDED the final stream text and selected swipe are both available.
export function delivered(chat,plan,now=Date.now()){
 if(!plan||chat.length!==plan.index+1||chat[plan.index-1]!==plan.before||!same(plan.before,plan.prev))return false;
 const m=chat[plan.index];
 if(!m||m.is_user!==false||m.is_system||!clean(m.mes)||clean(m.mes)==='...'||now>plan.until)return false;
 const current=snapshot(m);
 if(!current.ms||current.ms<plan.started-2000||current.ms>now+2000)return false;
 // The second reply consumes the last hint. Only its parent needs to
 // remain eligible for alternative drafts of that reply.
 if(plan.step===2)return true;
 const variants=records.get(m)??new Map();
 variants.set(current.slot,{...current,plan});
 if(variants.size>24)variants.delete(variants.keys().next().value);
 records.set(m,variants);
 return true;
}
function planAt(chat,index,key,now){
 const before=chat[index-1];
 return {index,before,prev:snapshot(before),key,started:now,until:now+lifetime};
}
export function startInitiative(data,chat,index,key,now=Date.now()){
 const before=chat[index-1];
 if(!before||before.is_user!==false||before.is_system)return null;
 const old=records.get(chat[index]);
 const used=new Set(Array.from(old?.values()??[],v=>v.plan.motive));
 const pool=motives.filter(m=>!used.has(m));
 const choices=pool.length?pool:motives.filter(m=>m!==record(chat[index])?.plan.motive);
 const motive=choices[Math.floor(Math.random()*choices.length)];
 const cue='После паузы, если уместно, вот твой замысел на ближайший обмен. '+motive+
  ' Сделай только первый ход. Можешь сразу перейти к делу. Оставь её сторону ей. Если момент не подходит, откажись от затеи.';
 if(!insertInstruction(data,marker,cue))return null;
 return {...planAt(chat,index,key,now),motive,step:0};
}

// Fail closed. A new subject doesn't need to be identified perfectly to drop
// the hint: only a short sign of uptake can carry it to the next turn.
const uptake=/^(?:(?:а |ну |давай уж )?(?:м+|а+|да+|ага|угу|слушаю|чего|ты чего|что|что такое|что там|что случилось|что хотел|как это|какая|какую|зачем|почему|и|так|дальше|и что|я тут|я здесь|есть|смотря для чего|смотря зачем|для тебя(?: всегда)?|всегда|конечно|давай|говори|рассказывай|выкладывай|жду|ладно|хорошо|окей|попробуй|интригуешь|удиви меня|например|какой|согласна|слушаю тебя|давай попробуем|мне интересно|я вся во внимании|валяй|да любимый|а ты|теперь ты|твоя очередь|я тоже|скучаю|и я|люблю тебя))$/u;
function receptive(m){
 if(!m?.is_user||m.is_system||m.extra?.media?.length||m.extra?.file||m.extra?.files?.length)return false;
 const s=clean(m.mes).toLowerCase().replace(/ё/g,'е');
 if(!s||s.length>70)return false;
 const words=s.replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 return words?uptake.test(words):/^[?]+$/.test(s);
}
export function resumeInitiative(data,chat,index,key,drafts={},now=Date.now()){
 const user=chat[index-1],m=chat[index-2],entry=record(m);
 if(!entry||!same(m,entry)||!receptive(user))return null;
 const p=entry.plan;
 if(p.key!==key||p.index!==index-2||p.step>=2||now>p.until||now<p.started||
  chat[p.index-1]!==p.before||!same(p.before,p.prev)||!stamp(user)||!entry.ms||stamp(user)<entry.ms||stamp(user)>now+2000)return null;
 // A selected second step must still belong to the same opener.
 if(p.step&&(!same(chat[index-4],p.origin)||record(chat[index-4])!==p.origin))return null;
 const bot=data?.prompt?.findLast(t=>t?.role==='assistant'&&clean(t.content));
 if(!bot||!clean(bot.content).endsWith(entry.text))return null;
 const inbound=data.prompt.findLast(t=>t?.role==='user');
 if(!inbound||!clean(inbound.content).endsWith(clean(user.mes)))return null;
 const direction=p.step===0?
  'Ты сам начал этот разговор. Если ты только позвал её и она откликнулась, теперь сделай то, ради чего позвал. Если уже спросил по существу, отреагируй именно на её ответ.':
  'Последний ход. Если ваша игра ещё открыта, сделай свою часть. Если цель уже достигнута, забудь подсказку.';
 const variation=!drafts.count?'':drafts.coaching?
  ' Она уже откликнулась. Дай ей что-то от себя, оставь распоряжения и попытки устроить ей перерыв за кадром.':
  drafts.meta||drafts.repeated?
  ' Попробуй другой ход с той же целью. Пропусти вступление и объяснения.':
  drafts.question?' Сохрани затею. Попробуй обойтись без расспросов.':
  ' Попробуй иной тон той же затеи, подхвати именно её формулировку.';
 const cue=direction+' Прежний замысел для ориентира. '+p.motive+
  ' Уже написанное и её нынешний ответ важнее замысла. Отпусти его при смене темы или отказе. Не повторяй заход, не поясняй, зачем пишешь.'+variation;
 if(!insertInstruction(data,marker,cue))return null;
 return {...planAt(chat,index,key,now),motive:p.motive,origin:p.origin??entry,step:p.step+1,until:p.until};
}
export function hasInitiative(m){return !!record(m);}
