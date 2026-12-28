// A browser-local grant is separate from the exported conversation. The
// active chat and its local settings must agree before any paid request.
import {chatIdentity,suiteActive} from './scope.js';
import {changeLife,readLife} from './offstage.js';
import {enabled} from './messenger-core.js';

export const interval=48*3600000;
const key=token=>'noc.life.refresh.'+token;
const prefs=c=>c.extensionSettings?.nocturne_suite?.life?.[chatIdentity(c)];
function settings(c){
 const chat=chatIdentity(c);
 if(!chat||!suiteActive(c))throw Error('Выбери активный чат.');
 const map=c.extensionSettings.nocturne_suite.life??={};
 return map[chat]??={};
}
export function setNight(c,value){
 settings(c).night=!!value;
 c.saveSettingsDebounced();
}
function load(token){
 if(!token)return null;
 try{return JSON.parse(globalThis.localStorage.getItem(key(token)));}catch{return null;}
}
function save(token,value){
 try{globalThis.localStorage.setItem(key(token),JSON.stringify(value));}
 catch{throw Error('Автообновлению нужно локальное хранилище браузера.');}
}
export function setAuto(c,value){
 const p=value?settings(c):prefs(c);
 if(!value&&!p?.token)return;
 if(!p.token)p.token=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
 const prev=load(p.token);
 save(p.token,{...prev,on:!!value});
 c.saveSettingsDebounced();
}
export function autoState(c,deck=readLife(c)){
 const token=prefs(c)?.token, grant=load(token);
 const last=Math.max(grant?.attempt||0,deck?.created||0);
 return {on:grant?.on===true,failed:!!grant?.failed&&grant.attempt>(deck?.created||0),due:last?last+interval:0};
}

let running=false;
export async function renewIfDue(context,idle){
 const token=prefs(context())?.token;
 if(!token||running)return false;
 const work=async()=>{
  const c=context(),state=autoState(c);
  if(!state.on||state.due>Date.now()||prefs(c)?.token!==token||!enabled(c)||c.mainApi!=='openai'||
     !c.chatMetadata||typeof c.saveMetadata!=='function'||typeof c.generateRaw!=='function'||!idle())return false;
  // Reserve before calling the provider, even if the request times out.
  const grant={on:true,attempt:Date.now(),failed:true};
  save(token,grant);
  try{
   await changeLife(context,false,()=>load(token)?.on&&prefs(context())?.token===token&&enabled(context()));
   const current=load(token);
   if(current?.attempt===grant.attempt)save(token,{...current,failed:false});
   return true;
  }catch{return false;}
 };
 const initial=autoState(context());
 if(!initial.on||initial.due>Date.now())return false;
 running=true;
 try{
  return await (globalThis.navigator?.locks?.request
   ?navigator.locks.request(key(token),{ifAvailable:true},lock=>lock?work():false)
   :work());
 }finally{running=false;}
}
