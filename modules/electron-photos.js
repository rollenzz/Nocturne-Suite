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
 const base=endpoint.replace(/\/+$/,'').replace(/\/v1$/i,'');
 let edit=face;
 if(settings.rawEndpoint){
  const path=new URL(endpoint).pathname.replace(/\/+$/,'');
  if(path.endsWith('/images/edits'))edit=true;
  if(face&&path.endsWith('/images/generations'))throw Object.assign(new Error('Incompatible endpoint'),{photoDetail:'Для селфи профилю нужен адрес редактирования изображений.'});
 }else{
  const catalog=await request(base+'/v1/models',{},settings);
  const model=catalog?.data?.find(row=>row.id===settings.model);
  const routes=model?.endpoints;
  if(Array.isArray(routes)&&routes.length){
   const allows=route=>routes.some(item=>typeof item==='string'&&('/'+item.trim()).replace(/\/+$/,'').endsWith('/images/'+route));
   edit=face||!allows('generations');
   if(edit&&!allows('edits'))throw Object.assign(new Error('Incompatible model'),{photoDetail:'Выбранная модель не поддерживает нужный метод работы с изображениями.'});
  }
 }
 const url=settings.rawEndpoint?endpoint:base+'/v1/images/'+(edit?'edits':'generations');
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
  }else{
   body=JSON.stringify({model:settings.model,prompt});
   headers={'Content-Type':'application/json'};
  }
  const payload=await request(url,{method:'POST',body,headers},settings);
  const item=payload?.data?.[0];
  if(item?.b64_json)return 'data:image/png;base64,'+item.b64_json;
  if(typeof item?.url==='string'&&/^https?:\/\//i.test(item.url))return item.url;
  throw Object.assign(new Error('Missing image'),{photoDetail:'Сервис ответил, но не вернул изображение.'});
 };
}
