// Browser-only OAuth PKCE. Optional local browser persistence; never stored in Tavern settings or chat.
const KEY='noc.spotify.v1',PENDING=KEY+'.pending',CLIENT=KEY+'.client',TOKEN=KEY+'.token',REMEMBER=KEY+'.remember';
export const rememberSession=()=>localStorage.getItem(REMEMBER)==='1';
const read=k=>{try{return JSON.parse((rememberSession()?localStorage.getItem(k):sessionStorage.getItem(k))||'null');}catch{return null;}};
const remove=k=>{sessionStorage.removeItem(k);localStorage.removeItem(k);};
const write=(k,v)=>{const store=rememberSession()?localStorage:sessionStorage;store.setItem(k,JSON.stringify(v));};
export function setRememberSession(value){
 const token=read(TOKEN),pending=read(PENDING);
 if(value)localStorage.setItem(REMEMBER,'1');else localStorage.removeItem(REMEMBER);
 remove(TOKEN);remove(PENDING);
 if(token)write(TOKEN,token);
 if(pending&&Date.now()-pending.at<=600000)write(PENDING,pending);
}
export const redirectURI=()=>location.origin+location.pathname;
export const getClient=()=>sessionStorage.getItem(CLIENT)||localStorage.getItem(CLIENT)||'';
export const connected=()=>{const t=read(TOKEN);return !!(t?.refresh_token||(t?.access_token&&t.expires>Date.now()));};
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
let refreshJob=null,epoch=0;
if(typeof window!=='undefined')window.addEventListener('storage',e=>{if(e.key===TOKEN&&!e.newValue||e.key===REMEMBER){epoch++;refreshJob=null;}});
export function disconnect(){
 epoch++;refreshJob=null;remove(TOKEN);remove(PENDING);
}
export function forgetClient(){disconnect();remove(CLIENT);localStorage.removeItem(REMEMBER);}
export async function connect(client){
 client=client.trim();
 if(!/^[a-f0-9]{32}$/i.test(client))throw Error('Нужен Client ID приложения (32 символа), не Client Secret.');
 if(!globalThis.crypto?.subtle)throw Error('Для PKCE нужен HTTPS или локальный адрес 127.0.0.1.');
 const uri=redirectURI();
 if(location.protocol!=='https:'&&!['127.0.0.1','[::1]'].includes(location.hostname))throw Error('Открой Tavern через HTTPS или 127.0.0.1.');
 disconnect();localStorage.setItem(CLIENT,client);
 const verifier=random(),state=random();
 const challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 write(PENDING,{client,verifier,state,uri,at:Date.now()});
 const params=new URLSearchParams({client_id:client,response_type:'code',redirect_uri:uri,state,code_challenge_method:'S256',code_challenge:challenge});
 location.assign('https://accounts.spotify.com/authorize?'+params);
}
async function tokenRequest(params,previous,version){
 const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Spotify: авторизация HTTP '+r.status+'. Подключи аккаунт заново.');
 const t=await r.json();
 if(typeof t.access_token!=='string'||!Number.isFinite(t.expires_in))throw Error('Некорректный ответ авторизации.');
 if(epoch!==version)throw Error('Подключение отменено.');
 const result={access_token:t.access_token,refresh_token:t.refresh_token||previous?.refresh_token,expires:Date.now()+t.expires_in*1000};
 write(TOKEN,result);return result.access_token;
}
export async function finishCallback(){
 const u=new URL(location.href),pending=read(PENDING);
 if(!u.searchParams.has('code')&&!u.searchParams.has('error'))return false;
 if(!pending){for(const k of ['code','state','error','error_description'])u.searchParams.delete(k);history.replaceState(history.state,'',u.pathname+u.search+u.hash);throw Error('Не найдена ожидающая авторизация Spotify. Включи запоминание сессии и подключись снова.');}
 const code=u.searchParams.get('code'),state=u.searchParams.get('state'),error=u.searchParams.get('error');
 remove(PENDING);for(const k of ['code','state','error','error_description'])u.searchParams.delete(k);
 history.replaceState(history.state,'',u.pathname+u.search+u.hash);
 if(error||!code||state!==pending.state||Date.now()-pending.at>600000||pending.uri!==redirectURI())throw Error('Авторизация отменена или устарела. Попробуй подключиться снова.');
 await tokenRequest({grant_type:'authorization_code',code,redirect_uri:pending.uri,client_id:pending.client,code_verifier:pending.verifier},null,epoch);
 return true;
}
async function access(force=false){
 const t=read(TOKEN);
 if(!t?.access_token&&!t?.refresh_token)throw Error('Подключи Spotify в настройках Nocturne.');
 if(!force&&t.access_token&&t.expires>Date.now()+60000)return t.access_token;
 if(!t.refresh_token)throw Error('Сессия истекла. Подключи Spotify снова.');
 if(!refreshJob){const version=epoch,run=async()=>{if(version!==epoch)throw Error('Подключение отменено.');const current=read(TOKEN);if(!current?.refresh_token)throw Error('Сессия очищена.');if(current.access_token!==t.access_token&&current.expires>Date.now()+60000)return current.access_token;return tokenRequest({grant_type:'refresh_token',refresh_token:current.refresh_token,client_id:getClient()},current,version);};const job=(rememberSession()&&globalThis.navigator?.locks?navigator.locks.request(KEY+'.refresh',run):run()).finally(()=>{if(refreshJob===job)refreshJob=null;});refreshJob=job;}
 return refreshJob;
}
let blockedUntil=0;
export async function spotifyGet(path){
 if(!/^\/(?:search\?|(?:tracks|albums|playlists)\/[A-Za-z0-9]{22}(?:\?|$))/.test(path))throw Error('Неподдерживаемый запрос Spotify.');
 if(Date.now()<blockedUntil)throw Error('Лимит Spotify. Попробуй позже.');
 const version=epoch;
 for(let attempt=0;attempt<2;attempt++){
  const token=await access(attempt===1);
  if(version!==epoch)throw Error('Подключение отменено.');
  const r=await fetch('https://api.spotify.com/v1'+path,{headers:{Authorization:'Bearer '+token},credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(version!==epoch)throw Error('Подключение отменено.');
  if(r.status===401&&attempt===0)continue;
  if(r.status===429){blockedUntil=Date.now()+Math.max(1,Number(r.headers.get('Retry-After'))||60)*1000;throw Error('Лимит Spotify. Попробуй позже.');}
  if(!r.ok)throw Error('Spotify HTTP '+r.status);
  return r.json();
 }
 throw Error('Подключи Spotify снова.');
}
