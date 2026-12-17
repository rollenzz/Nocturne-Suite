// Pure parser and deterministic matching. No Spotify metadata enters the model prompt.
export const TYPES=new Set(['track','album','playlist']);
export function parseSpotifyLink(value){
 try{
  const u=new URL(String(value));
  if(u.protocol!=='https:'||u.hostname!=='open.spotify.com'||u.port||u.username||u.password)return null;
  const m=u.pathname.match(/^\/(?:intl-[a-zA-Z-]+\/)?(track|album|playlist)\/([A-Za-z0-9]{22})\/?$/);
  return m?{type:m[1],id:m[2],url:'https://open.spotify.com/'+m[1]+'/'+m[2]}:null;
 }catch{return null;}
}
export function parseMusicMarker(value){
 const m=String(value).match(/^\[MUSIC:\s*([^\]\r\n]{1,360})\]$/i);
 if(!m)return null;
 const fields=m[1].split('|').map(x=>x.trim());
 let type='track',artist,title;
 if(fields.length===2)[artist,title]=fields;
 else if(fields.length===3)[type,artist,title]=fields;
 else return null;
 type=type.toLowerCase();
 if(!['track','album'].includes(type)||!artist||!title||artist.length>160||title.length>160)return null;
 return {type,artist,title};
}
export function normalize(value){return String(value??'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();}
export function selectMatch(items,request){
 return (items||[]).find(x=>x&&x.type===request.type&&normalize(x.name)===normalize(request.title)&&x.artists?.some(a=>normalize(a.name)===normalize(request.artist))&&parseSpotifyLink(x.external_urls?.spotify))||null;
}
export function searchURL(r){return 'https://open.spotify.com/search/'+encodeURIComponent(r.artist+' '+r.title);}
export function imageURL(value){
 try{const u=new URL(value);return u.protocol==='https:'&&['i.scdn.co','mosaic.scdn.co','image-cdn-ak.spotifycdn.com','image-cdn-fa.spotifycdn.com','image-cdn-ak.spotifycdn.com'].includes(u.hostname)&&!u.port&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
export function metadata(item){
 const link=parseSpotifyLink(item?.external_urls?.spotify);
 if(!link||!item?.name)return null;
 const images=(item.type==='track'?item.album?.images:item.images)||[];
 return {...link,title:item.name,artist:item.artists?.map(x=>x.name).join(', ')||item.owner?.display_name||'',image:imageURL(images.find(x=>x?.width>=64&&x?.width<=640)?.url||images[0]?.url),explicit:item.explicit===true};
}
export const MUSIC_PROMPT='[NOCTURNE MUSIC — справка формата] Если ты естественно рекомендуешь конкретную песню или альбом, можешь добавить отдельной строкой [MUSIC: track | Artist | Song title] или [MUSIC: album | Artist | Album title] с оригинальным названием и исполнителем. Не выдумывай Spotify URL, ID или результаты поиска. Расширение само ищет запись после ответа. Не используй маркеры без музыкального повода. Если в отдельном блоке NOCTURNE MUSICBRAINZ есть сведения о ссылке пользователя, обсуждай указанную музыку естественно, не проси повторить известное название. Если сведений нет, не угадывай содержимое ссылки; при необходимости спроси название. Не утверждай, что реально прослушал запись. Маркер — не действие воспроизведения. [/NOCTURNE MUSIC]';
