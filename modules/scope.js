// Explicit chat opt-in. Never infer permission from character name or card binding.
export function chatIdentity(c){
 const card=!c.groupId&&c.characterId!=null?c.characters?.[c.characterId]:null;
 const id=c.chatId??c.getCurrentChatId?.()??card?.chat;
 return card?.avatar&&id!=null&&id!==''?JSON.stringify([card.avatar,String(id)]):null;
}
const root=c=>c.extensionSettings.nocturne_suite??={};
export function chatAllowed(c){const id=chatIdentity(c);return !!id&&root(c).allowedChats?.[id]===true;}
export function globallyEnabled(c){return root(c).paused!==true;}
export function suiteActive(c){return globallyEnabled(c)&&chatAllowed(c);}
let revision=0;
export function scopeRevision(){return revision;}
export function setChatAllowed(c,value){
 const id=chatIdentity(c);if(!id)return false;
 const s=root(c);s.allowedChats??={};
 if(value){s.allowedChats[id]=true;s.time??={};const avatar=c.characters[c.characterId].avatar;s.time.characters=[...new Set([...(Array.isArray(s.time.characters)?s.time.characters:[]),avatar])];}
 else delete s.allowedChats[id];
 revision++;c.saveSettingsDebounced();return true;
}
export function setGlobalEnabled(c,value){root(c).paused=!value;revision++;c.saveSettingsDebounced();}
export function filterMemoryLore(c,groups){
 const books=root(c).memory?.books||{},owned=new Set(Object.values(books).filter(Boolean));
 const permitted=suiteActive(c)?books[c.characters[c.characterId].avatar]:null;
 for(const rows of Object.values(groups||{})){
  if(!Array.isArray(rows))continue;
  for(let i=rows.length-1;i>=0;i--){const e=rows[i];if((owned.has(e?.world)||e?.nocturne?.chatId!=null)&&(!permitted||e.world!==permitted))rows.splice(i,1);}
 }
}
