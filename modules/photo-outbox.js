// Store provider results until Tavern confirms the matching chat attachment was saved.
const memory=new Map();
let database;
function openDatabase(){
 if(!globalThis.indexedDB)return Promise.resolve(null);
 if(!database)database=new Promise(resolve=>{
  const request=indexedDB.open('nocturne-photo-outbox',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('photos');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>resolve(null);
 });
 return database;
}
async function useStore(mode,action){
 const db=await openDatabase();
 if(!db)return;
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('photos',mode);
  const request=action(tx.objectStore('photos'));
  tx.oncomplete=()=>resolve(request.result);
  tx.onerror=tx.onabort=()=>reject(tx.error);
 });
}
export async function keepPhoto(id,value){
 memory.set(id,value);
 await useStore('readwrite',store=>store.put(value,id)).catch(()=>{});
}
export async function savedPhoto(id){
 return memory.get(id)??await useStore('readonly',store=>store.get(id)).catch(()=>null);
}
export async function forgetPhoto(id){
 memory.delete(id);
 await useStore('readwrite',store=>store.delete(id)).catch(()=>{});
}
