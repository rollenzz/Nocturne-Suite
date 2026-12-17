// Names from https://loveanddeepspace.wiki.gg/wiki/Phone/Animated_Emojis
// Meanings based on frames of the 24 supplied original GIFs.
export const CATALOG = [
  {
    "id": "exclaim",
    "name": "!",
    "meaning": "резкое удивление, широко раскрытые глаза, внезапно обратил внимание"
  },
  {
    "id": "question",
    "name": "?",
    "meaning": "вопрос, любопытство или недоумение"
  },
  {
    "id": "amazing",
    "name": "Amazing",
    "meaning": "одобрение с суховатой усмешкой, большой палец вверх: «ну ты даёшь»"
  },
  {
    "id": "angy",
    "name": "Angy",
    "meaning": "ворон в огне со скрещёнными крыльями, сильное или шуточно преувеличенное возмущение"
  },
  {
    "id": "annoyed",
    "name": "Annoyed",
    "meaning": "ворон отворачивается и косится, раздражение или демонстративная обида"
  },
  {
    "id": "boring",
    "name": "Boring",
    "meaning": "подпирает щёку, скучает, теряет интерес"
  },
  {
    "id": "comfy",
    "name": "Comfy",
    "meaning": "feelin good, расслабленное довольство и комфорт"
  },
  {
    "id": "coming",
    "name": "Coming",
    "meaning": "here i am, появляется в луче прожектора; «вот и я» в чате"
  },
  {
    "id": "cuddle",
    "name": "Cuddle",
    "meaning": "белая птичка обнимает ворона, сердечки; нежность, виртуальные объятия"
  },
  {
    "id": "dont_wanna",
    "name": "Don't Wanna",
    "meaning": "отворачивается, скрестив крылья; упрямое «не хочу»"
  },
  {
    "id": "for_you",
    "name": "For You",
    "meaning": "протягивает красные розы, романтический виртуальный знак внимания"
  },
  {
    "id": "gimme_everything",
    "name": "Gimme Everything",
    "meaning": "mine now, сияет от удовольствия; шутливое «теперь моё»"
  },
  {
    "id": "good_night",
    "name": "Good Night",
    "meaning": "спит под одеялом в гнезде; спокойной ночи"
  },
  {
    "id": "graceful",
    "name": "Graceful",
    "meaning": "в шляпе с бокалом, изящный тост, ироничная элегантность"
  },
  {
    "id": "happy",
    "name": "Happy",
    "meaning": "довольно покачивается с нотками, тихая радость"
  },
  {
    "id": "indifferent",
    "name": "Indifferent",
    "meaning": "скрещивает крылья, надпись NO—, холодноватый отказ или невпечатлённость"
  },
  {
    "id": "no",
    "name": "No",
    "meaning": "поднимает табличку с красным крестом, категорическое «нет»"
  },
  {
    "id": "not_looking",
    "name": "Not Looking",
    "meaning": "закрывает лицо крылом, не хочет смотреть, смущение или неловкость"
  },
  {
    "id": "pondering",
    "name": "Pondering",
    "meaning": "крыло у клюва, думает, сомневается"
  },
  {
    "id": "proud",
    "name": "Proud",
    "meaning": "сидит на троне в короне, гордость и самодовольство"
  },
  {
    "id": "speechless",
    "name": "Speechless",
    "meaning": "три точки, дрожащий силуэт, молчаливое ошеломление"
  },
  {
    "id": "sure",
    "name": "Sure",
    "meaning": "сцепляет крылья на столе, сияет, уверенное согласие"
  },
  {
    "id": "that_it",
    "name": "That It?",
    "meaning": "капля пота, скепсис или разочарованное «и всё?»"
  },
  {
    "id": "u_doing_what_now",
    "name": "U Doing What Now",
    "meaning": "пристально смотрит через стекло, подозрительное любопытство, «ты что там делаешь?»"
  }
];
export const MARKER = /\[STICKER:([a-z0-9_]{1,40})\]/g;
export const tag=id=>'[STICKER:'+id+']';
export function filenameKey(name){
 const stem=String(name).replace(/\.(gif|webp|png)$/i,'').replace(/^file:/i,'').replace(/^grumpy[\s_:-]*crow[\s_:-]*/i,'').trim().toLowerCase();
 if(stem==='!')return 'exclaim';if(stem==='?'||/^_?\s*question$/.test(stem))return 'question';
 return stem.replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
}
export function matchFile(name){const key=filenameKey(name);return CATALOG.find(x=>filenameKey(x.name)===key||x.id===key)?.id??null;}
export function splitMarkers(text,available){
 text=String(text);const pieces=[];let last=0;
 for(const m of String(text).matchAll(MARKER)){
  if(!available.has(m[1]))continue;
  if(m.index>last)pieces.push({text:text.slice(last,m.index)});
  pieces.push({id:m[1],marker:m[0]});last=m.index+m[0].length;
 }
 if(last<text.length)pieces.push({text:text.slice(last)});
 return pieces;
}
// Use the actual generation history (the target of a swipe is already excluded).
export function stickerPolicy(history=[]){
 const turns=history.filter(m=>m&&!m.is_system&&typeof m.is_user==='boolean');
 const last=turns.at(-1),text=last?.is_user?String(last.mes||'').replace(MARKER,''):'';
 const explicit=/(?:отправь|пришли|скинь|покажи|кинь|пошли|дай|можно|хочу|давай|ответь|send|show)\s+(?:[\p{L}\p{N}]+\s+){0,4}(?:стикер\p{L}*|sticker\b)|(?:стикер\p{L}*|sticker)\s+(?:пожалуйста|please)/iu.test(text)
 &&!/(?:не\s+(?:надо\s+|нужно\s+)?(?:отправляй|присылай|скидывай|отправь|пришли)|без\s+стикер|don't send|no stickers)/iu.test(text);
 const recent=turns.filter(m=>!m.is_user).slice(-4);
 const cooldown=!explicit&&recent.some(m=>[...String(m.mes||'').matchAll(MARKER)].length>0);
 const incoming=new Set(turns.slice(-12).filter(m=>m.is_user).flatMap(m=>[...String(m.mes||'').matchAll(MARKER)].map(x=>x[1])));
 return {explicit,cooldown,incoming};
}
export function buildStickerPrompt(available,policy={}){
 const items=CATALOG.filter(x=>available.has(x.id));
 if(!items.length)return '';
 const {explicit=false,cooldown=false,incoming=new Set()}=policy;
 const base='[NOCTURNE STICKERS — служебные правила]\n';
 const end='\n[/NOCTURNE STICKERS]';
 const emoji='Обычный текст — основной формат. Не добавляй обычные эмодзи или текстовые смайлы по привычке; только если это действительно уместно или прямо запрошено.';
 if(cooldown){
  const meanings=items.filter(x=>incoming.has(x.id)).map(x=>x.id+' — '+x.meaning).join('; ');
  return base+'Недавно ты уже отправлял стикер. В этой реплике отвечай только текстом, без новых стикеров и их маркеров. Не копируй маркеры из истории. '+emoji+(meanings?' Значения недавних входящих стикеров (только для понимания): '+meanings+'.':'')+end;
 }
 return base+(explicit?'Собеседница прямо попросила стикер: выбери один подходящий.':'По умолчанию отвечай только текстом. Стикеры — редкое исключение, не украшение каждой реплики. Ориентир: не чаще одного на пять своих сообщений. Используй лишь при особом эмоциональном акценте, не ставь стикер к обычному приветствию, вопросу, комплименту или фразе из вежливости. Не отвечай автоматически стикером на стикер. При сомнении — без стикера.')+' '+emoji+'\nДопустимые маркеры и значения (справочник, не список обязательных действий):\n'+items.map(x=>tag(x.id)+' — '+x.meaning).join('\n')+'\nМаркеры обозначают виртуальные стикеры, а не реальные действия. Если есть текст, сначала напиши весь текст, затем с новой строки один маркер стикера. После маркера не пиши ничего. Никогда не вставляй маркер внутрь предложения. Можно ответить одним стикером без текста. Не придумывай новые идентификаторы, не пиши HTML или ссылки.'+end;
}
export function imageKind(bytes){
 const s=(a,b)=>String.fromCharCode(...bytes.slice(a,b));
 if(bytes.length>=6&&['GIF87a','GIF89a'].includes(s(0,6)))return 'image/gif';
 if(bytes.length>=12&&s(0,4)==='RIFF'&&s(8,12)==='WEBP')return 'image/webp';
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return 'image/png';
 return null;
}
