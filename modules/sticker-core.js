// Names from https://loveanddeepspace.wiki.gg/wiki/Phone/Animated_Emojis
// Russian descriptions are provisional readings of the names, not verified animations.
export const CATALOG = [
  {
    "id": "exclaim",
    "name": "!",
    "meaning": "удивление, внезапная реакция"
  },
  {
    "id": "question",
    "name": "?",
    "meaning": "вопрос, недоумение"
  },
  {
    "id": "amazing",
    "name": "Amazing",
    "meaning": "восхищение"
  },
  {
    "id": "angy",
    "name": "Angy",
    "meaning": "шуточное возмущение"
  },
  {
    "id": "annoyed",
    "name": "Annoyed",
    "meaning": "недовольство, раздражение"
  },
  {
    "id": "boring",
    "name": "Boring",
    "meaning": "скука"
  },
  {
    "id": "comfy",
    "name": "Comfy",
    "meaning": "уют, спокойствие"
  },
  {
    "id": "coming",
    "name": "Coming",
    "meaning": "отклик, готовность продолжить разговор; не обещание физического прибытия"
  },
  {
    "id": "cuddle",
    "name": "Cuddle",
    "meaning": "нежность, виртуальное объятие"
  },
  {
    "id": "dont_wanna",
    "name": "Don't Wanna",
    "meaning": "нежелание, шутливый отказ"
  },
  {
    "id": "feather_bloom",
    "name": "Feather Bloom",
    "meaning": "цветы, нежность"
  },
  {
    "id": "for_you",
    "name": "For You",
    "meaning": "виртуальный знак внимания"
  },
  {
    "id": "gimme_everything",
    "name": "Gimme Everything",
    "meaning": "игривое желание получить всё"
  },
  {
    "id": "good_night",
    "name": "Good Night",
    "meaning": "пожелание спокойной ночи"
  },
  {
    "id": "graceful",
    "name": "Graceful",
    "meaning": "изящество, самодовольная элегантность"
  },
  {
    "id": "happy",
    "name": "Happy",
    "meaning": "радость"
  },
  {
    "id": "indifferent",
    "name": "Indifferent",
    "meaning": "безразличие, нарочитое равнодушие"
  },
  {
    "id": "no",
    "name": "No",
    "meaning": "отказ, несогласие"
  },
  {
    "id": "not_looking",
    "name": "Not Looking",
    "meaning": "демонстративно отворачивается"
  },
  {
    "id": "pondering",
    "name": "Pondering",
    "meaning": "размышление"
  },
  {
    "id": "proud",
    "name": "Proud",
    "meaning": "гордость"
  },
  {
    "id": "speechless",
    "name": "Speechless",
    "meaning": "нет слов"
  },
  {
    "id": "sure",
    "name": "Sure",
    "meaning": "согласие"
  },
  {
    "id": "that_it",
    "name": "That It?",
    "meaning": "скепсис, «и это всё?»"
  },
  {
    "id": "u_doing_what_now",
    "name": "U Doing What Now",
    "meaning": "удивлённый вопрос о происходящем"
  }
];
export const MARKER = /\[STICKER:([a-z0-9_]{1,40})\]/g;
export const tag=id=>'[STICKER:'+id+']';
export function filenameKey(name){
 const stem=String(name).replace(/\.(gif|webp|png)$/i,'').replace(/^file:/i,'').replace(/^grumpy[\s_:-]*crow[\s_:-]*/i,'').trim().toLowerCase();
 if(stem==='!')return 'exclaim';if(stem==='?')return 'question';
 return stem.replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
}
export function matchFile(name){const key=filenameKey(name);return CATALOG.find(x=>filenameKey(x.name)===key||x.id===key)?.id??null;}
export function splitMarkers(text,available){
 const pieces=[];let last=0;
 for(const m of String(text).matchAll(MARKER)){
  if(!available.has(m[1]))continue;
  if(m.index>last)pieces.push({text:text.slice(last,m.index)});
  pieces.push({id:m[1],marker:m[0]});last=m.index+m[0].length;
 }
 if(last<text.length)pieces.push({text:text.slice(last)});
 return pieces;
}
export function buildStickerPrompt(available){
 const items=CATALOG.filter(x=>available.has(x.id));
 if(!items.length)return '';
 return '[NOCTURNE STICKERS — служебный справочник]\n'+items.map(x=>tag(x.id)+' — '+x.meaning).join('\n')+'\nМаркеры обозначают виртуальные стикеры в переписке, а не реальные действия. Используй один подходящий стикер только если это естественно; можно вместо текста или отдельной строкой. Не повторяй автоматически стикер собеседницы. Не придумывай новые идентификаторы, не пиши HTML или ссылки. Обычный текст без стикеров всегда допустим.\n[/NOCTURNE STICKERS]';
}
export function imageKind(bytes){
 const s=(a,b)=>String.fromCharCode(...bytes.slice(a,b));
 if(bytes.length>=6&&['GIF87a','GIF89a'].includes(s(0,6)))return 'image/gif';
 if(bytes.length>=12&&s(0,4)==='RIFF'&&s(8,12)==='WEBP')return 'image/webp';
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return 'image/png';
 return null;
}
