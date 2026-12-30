// Use the same Electron Hub model and credentials as the active SillyImages profile.
function apiError(payload,status,settings){
 const error=payload?.error??payload;
 const info=typeof error==='string'?error:error?.message??error?.detail;
 const detail=Array.isArray(info)?info.slice(0,2).map(x=>[x?.loc?.join?.('.'),x?.msg].filter(Boolean).join(' ')).join(' · '):info??error?.code;
 const safe=typeof detail==='string'?detail.split(settings.apiKey).join('…')
  .replace(/(?:Bearer\s+\S+|(?:https?:\/\/|data:image\/)\S+|[\w+/=-]{36,})/gi,'…')
  .replace(/[\r\n\t]+/g,' ').slice(0,220):'';
 return Object.assign(new Error('Electron Hub'),{status,photoDetail:safe});
}

async function request(url,options,settings){
 const response=await fetch(url,{...options,headers:{...options.headers,Authorization:'Bearer '+settings.apiKey},signal:AbortSignal.timeout(150000)});
 if(!response.ok){
  const raw=await response.text();
  let error;
  try{error=JSON.parse(raw);}catch{error=raw.trim().startsWith('<')?'':raw;}
  throw apiError(error,response.status,settings);
 }
 return response.json();
}

function emptyFrame(){
 const canvas=document.createElement('canvas');
 canvas.width=1024;canvas.height=1024;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#808080';ctx.fillRect(0,0,canvas.width,canvas.height);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG unavailable')),'image/png'));
}

export async function planElectronPhoto(settings,endpoint,face){
 const path=new URL(endpoint).pathname.replace(/\/+$/,'');
 const explicit=path.match(/\/images\/(generations|edits)$/i)?.[1]?.toLowerCase();
 const base=endpoint.replace(/\/+$/,'').replace(/(?:\/v1)?\/images\/(?:edits|generations)$/i,'').replace(/\/v1$/i,'');
 // Kontext dev is an editing model. It needs one input even for an original scene.
 const edit=explicit?explicit==='edits':face||/kontext-dev(?:$|[:/])/i.test(settings.model);
 if(face&&!edit)throw Object.assign(new Error('Incompatible endpoint'),{photoDetail:'Для селфи нужен адрес редактирования изображений.'});
 const url=(explicit||settings.rawEndpoint&&!['','/v1'].includes(path))?endpoint:base+'/v1/images/'+(edit?'edits':'generations');
 return async ({prompt,references})=>{
  let body,headers;
  if(edit){
   let image;
   if(face){
    const bytes=Uint8Array.from(atob(references[0]),c=>c.charCodeAt(0));
    image=new Blob([bytes],{type:'image/png'});
   }else{
    image=await emptyFrame();
    prompt='Replace the entire blank canvas with the following photograph. '+prompt;
   }
   body=new FormData();
   body.append('model',settings.model);body.append('prompt',prompt);
   body.append('image',image,'reference.png');
   body.append('response_format','b64_json');
  }else{
   body=JSON.stringify({model:settings.model,prompt,response_format:'b64_json'});
   headers={'Content-Type':'application/json'};
  }
  const payload=await request(url,{method:'POST',body,headers},settings);
  const item=payload?.data?.[0];
  if(typeof item?.b64_json==='string'&&item.b64_json.length){
   const b64=item.b64_json;
   if(/^data:image\/(png|jpeg|webp);base64,/i.test(b64))return b64;
   const mime=b64.startsWith('/9j/')?'jpeg':b64.startsWith('UklGR')?'webp':'png';
   return 'data:image/'+mime+';base64,'+b64;
  }
  if(typeof item?.url==='string'&&/^https:\/\//i.test(item.url))return item.url;
  throw Object.assign(new Error('Missing image'),{photoDetail:'Сервис ответил, но не вернул изображение.'});
 };
}

// Keep an already billed image available when the CDN forbids fetch or upload fails.
export async function storeImage(source,save,metadata){
 let data=source;
 if(/^https:\/\//i.test(source)){
  try{
   const response=await fetch(source,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
   if(!response.ok)return source;
   const blob=await response.blob();
   if(!/^image\/(png|jpeg|webp)$/i.test(blob.type))return source;
   data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
   });
  }catch{return source;}
 }
 try{
  const result=await save(data,null,metadata);
  if(result?.persistedSrc)return result.persistedSrc;
 }catch(error){if(!/^data:image\/(png|jpeg|webp);base64,/i.test(data))throw error;}
 if(/^data:image\/(png|jpeg|webp);base64,/i.test(data))return data;
 throw new Error('Photo was not saved');
}
