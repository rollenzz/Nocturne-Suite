import {chatIdentity,suiteActive} from './scope.js';

// Only a standalone final line is an action. Earlier mentions and quoted examples stay text.
function readPhoto(text){
 if(typeof text!=='string')return null;
 const lines=text.trimEnd().split(/\r?\n/u);
 const last=lines.pop().trim();
 const match=/^\[PHONE_PHOTO:(selfie|scene)(?:\][ \t]+([^\r\n]{3,650})|[ \t]+([^\[\]\r\n]{3,650})\])$/u.exec(last);
 if(!match||lines.some(line=>/^\s*\[PHONE_PHOTO:/u.test(line)))return null;
 const scene=(match[2]??match[3]).trim();
 return scene.length>=3?{kind:match[1],scene,caption:lines.join('\n').trim()}:null;
}
const preference=c=>c.extensionSettings.nocturne_suite?.theme?.cards?.[c.characters?.[c.characterId]?.avatar]?.photos;
const portrait=c=>c.extensionSettings.nocturne_suite?.photoPortraits?.[c.characters?.[c.characterId]?.avatar];
const signature=m=>JSON.stringify([m?.send_date,m?.gen_started]);
const defaultLimit=5;
function allowance(c){
 const root=c.extensionSettings.nocturne_suite??{};
 const limit=Number.isInteger(root.photoLimit)?Math.max(0,root.photoLimit):defaultLimit;
 const now=new Date(),month=now.getFullYear()+'-'+(now.getMonth()+1);
 const count=root.photoUsage?.month===month?root.photoUsage.count||0:0;
 return {limit,month,count};
}
let pending=null;
let busy=null;
export function clearPhotoTurn(){pending=null;}
function ready(c){
 const s=c.extensionSettings.inline_image_gen;
 return c.mainApi==='openai'&&suiteActive(c)&&preference(c)&&portrait(c)&&s?.enabled&&s.apiType==='electronhub'&&s.apiKey&&
  /flux-1-kontext/i.test(s.model||'')&&globalThis.document?.getElementById('iig_enabled');
}
const guidance='Иногда хочется показать что-то собеседнице прямо сейчас. Если в этой переписке действительно есть такой момент, можешь приложить один свежий снимок с телефона. При желании оставь короткую подпись. В самом конце добавь отдельную строку вида [PHONE_PHOTO:scene описание кадра]. Для селфи замени scene на selfie. Впиши своё краткое описание внутрь скобок. Описывай только своё окружение. Обычно достаточно переписки. Чужая фотография сама по себе не повод отвечать фотографией.';
export function preparePhoto(c,data,report){
 if(data.type!=='normal'||data.json_schema||!ready(c)||busy||!Array.isArray(data.messages))return;
 if(!['ordinary','input','opener','followup'].includes(report?.state)||report.match==='service')return;
 const tail=data.messages.findLast(r=>r.role==='user'||r.role==='assistant');
 if(tail?.role!=='user'||tail.function_call||tail.name?.startsWith('example_'))return;
 const body=typeof tail.content==='string'?tail.content:tail.content?.find?.(p=>p.type==='text')?.text;
 if(/^\s*\[NOCTURNE:/u.test(body||'')&&!['opener','followup'].includes(report.state))return;
 const {count,limit}=allowance(c);
 if(count>=limit)return;
 if(c.chat.slice(-12).some(m=>m.extra?.nocturne_photo||m.swipe_info?.some(v=>v?.extra?.nocturne_photo)))return;
 const index=data.messages.findIndex(r=>r.role!=='system');
 if(index<1)return;
 data.messages=[...data.messages.slice(0,index),{role:'system',content:guidance},...data.messages.slice(index)];
 pending={chat:chatIdentity(c),index:c.chat.length,previous:c.chat.at(-1)};
}
async function imageBackend(){
 const [providers,pipeline]=await Promise.all([
  import('../../sillyimages/src/providers.js'),import('../../sillyimages/src/pipeline.js'),
 ]);
 return {provider:providers.resolveActiveProvider(),save:pipeline.persistGeneratedMedia};
}
export function finishPhoto(getContext,id,type,backend=imageBackend){
 const ticket=pending; pending=null;
 return deliverPhoto(getContext,id,type,backend,ticket);
}
function deliverPhoto(getContext,id,type,backend,ticket){
 const c=getContext(),m=c.chat[id];
 if(!m||m.is_user||m.is_system||typeof m.mes!=='string'||(!ticket&&!preference(c)))return;
 const before=m.mes,photo=readPhoto(before);
 if(!photo)return;
 const slot=m.swipe_id??0;
 const {caption,scene,kind}=photo;
 m.mes=caption||'📷';
 if(m.swipes?.[slot]===before)m.swipes[slot]=m.mes;
 for(const extra of [m.extra,m.swipe_info?.[slot]?.extra]){
  const display=readPhoto(extra?.display_text);
  if(display)extra.display_text=display.caption||'📷';
 }
 c.updateMessageBlock?.(id,m);
 if(!ticket||type!=='normal'||id!==c.chat.length-1||ticket.index!==id||ticket.chat!==chatIdentity(c)||
   ticket.previous!==c.chat[id-1]||!ready(c)||busy)return;
 const stamp=signature(m);
 const image=portrait(c),settings=c.extensionSettings.inline_image_gen;
 const model=settings.model;
 const marker={stamp,kind};
 m.extra??={};m.extra.nocturne_photo=marker;
 const variant=m.swipe_info?.[slot];
 if(variant){variant.extra??={};variant.extra.nocturne_photo={...marker};}
 const valid=()=>{
  const current=getContext();
  return chatIdentity(current)===ticket.chat&&current.chat[id]===m&&ready(current)&&
   current.extensionSettings.inline_image_gen.model===model&&portrait(current)===image;
 };
 const sameSlot=()=>slot===(m.swipe_id??0)&&signature(m)===stamp;
 const attach=extra=>{
  if(!extra||extra.nocturne_photo?.stamp!==stamp)return false;
  const media={type:'image',url:result,title:scene,source:'generated'};
  const items=extra.media??[];
  if(!items.some(item=>item.url===result))extra.media=[...items,media];
  extra.inline_image=true;extra.media_index=extra.media.findIndex(item=>item.url===result);
  return true;
 };
 let result;
 const run=async()=>{
  const api=await backend();
  if(!valid()||!sameSlot())return;
  const style='Casual handheld smartphone photograph, available light, natural skin texture, candid framing. No text, borders or collage. ';
  const face=kind==='selfie';
  if(typeof api.provider?.generate!=='function'||typeof api.save!=='function')throw new Error('Image backend unavailable');
  const {limit,count,month}=allowance(c);
  if(count>=limit)throw new Error('Photo allowance reached');
  c.extensionSettings.nocturne_suite.photoUsage={month,count:count+1};
  c.saveSettingsDebounced();
  const generated=await api.provider.generate({prompt:style+(face?'Preserve the exact identity, face proportions and features of the person in the reference. ':'Camera points away from the photographer. ')+scene,
   references:face?[image.slice(image.indexOf(',')+1)]:[],options:{},style:''});
  if(!valid())return;
  const persisted=await api.save(generated,null,{messageId:id,tagIndex:0,mode:'nocturne-photo'});
  result=persisted?.persistedSrc;
  if(!valid())return;
  if(!result)throw new Error('Photo was not saved');
  const archived=m.swipe_info?.[slot]?.extra;
  const stored=attach(archived);
  const visible=sameSlot()&&attach(m.extra);
  if(visible)c.updateMessageBlock?.(id,m);
  if(visible||stored)await getContext().saveChat();
 };
 busy=run().catch(()=>{
  if(valid()){
   if(sameSlot()&&!caption&&m.mes==='📷'){
    m.mes='📷 Фото не загрузилось';
    if(m.swipes?.[slot]==='📷')m.swipes[slot]=m.mes;
    c.updateMessageBlock?.(id,m);
    void Promise.resolve(c.saveChat?.()).catch(()=>{});
   }
   globalThis.toastr?.warning('Фото не загрузилось. Проверь профиль и баланс Electron Hub в SillyImages.');
  }
 }).finally(()=>{busy=null;});
 return busy;
}
function recoverable(c){
 if(!ready(c)||!c.chat?.length||pending||busy)return false;
 const last=c.chat.at(-1);
 const {count,limit}=allowance(c);
 return count<limit&&!last.is_user&&!last.is_system&&!last.extra?.nocturne_photo&&
  !last.swipe_info?.[last.swipe_id??0]?.extra?.nocturne_photo&&!!readPhoto(last.mes);
}
// A fresh request for a previously unrecognized directive requires a deliberate tap.
export function recoverPhoto(getContext,backend=imageBackend){
 const c=getContext();
 if(!recoverable(c))return;
 const index=c.chat.length-1;
 return deliverPhoto(getContext,index,'normal',backend,{chat:chatIdentity(c),index,previous:c.chat[index-1]});
}
export function bindPortrait(root,context){
 const recover=root.querySelector('[data-photo-recover]');
 recover.addEventListener('click',async()=>{
  const task=recoverPhoto(context);
  photoStatus(root,context());
  await task;
  photoStatus(root,context());
 });
 const limitField=root.querySelector('[data-photo-limit]');
 limitField.addEventListener('change',()=>{
  const c=context(),value=limitField.valueAsNumber;
  if(Number.isSafeInteger(value)&&value>=0&&value<=999){
   c.extensionSettings.nocturne_suite.photoLimit=value;c.saveSettingsDebounced();
  }
  photoStatus(root,c);
 });
 const file=root.querySelector('[data-photo-file]');
 file.addEventListener('change',async()=>{
  const c=context(),avatar=c.characters?.[c.characterId]?.avatar,input=file.files?.[0];
  file.value='';
  if(!avatar||!input)return;
  let bitmap;
  try{
   bitmap=await createImageBitmap(input);
   const scale=Math.min(1,768/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   const portraits=c.extensionSettings.nocturne_suite.photoPortraits??={};
   portraits[avatar]=canvas.toDataURL('image/png');
   c.saveSettingsDebounced();photoStatus(root,context());
  }catch{globalThis.toastr?.warning('Не удалось открыть портрет. Попробуй JPG, PNG или WebP.');}
  finally{bitmap?.close();}
 });
}
export function photoStatus(root,c){
 const el=root.querySelector('[data-photo-status]');
 if(!el)return;
 const recover=root.querySelector('[data-photo-recover]');
 if(recover)recover.style.display=recoverable(c)?'':'none';
 const {limit,count}=allowance(c);
 const field=root.querySelector('[data-photo-limit]');
 if(field&&field!==document.activeElement)field.value=String(limit);
 const settings=c.extensionSettings.inline_image_gen;
 if(!document.getElementById('iig_enabled')||!settings?.enabled)el.textContent='Установи и включи SillyImages.';
 else if(settings.apiType!=='electronhub'||!settings.apiKey||!/flux-1-kontext/i.test(settings.model||''))el.textContent='В SillyImages выбери Electron Hub, укажи ключ и модель flux-1-kontext.';
 else if(!portrait(c))el.textContent='Выбери один реалистичный портрет для селфи.';
 else el.textContent=preference(c)?'Портрет выбран. Запросов в этом месяце: '+count+' из '+limit+'.':'Портрет выбран.';
}
