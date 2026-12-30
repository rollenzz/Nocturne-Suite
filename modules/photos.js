import {keepPhoto,savedPhoto,forgetPhoto} from './photo-outbox.js';
import {planElectronPhoto,storeImage} from './electron-photos.js';
import {chatIdentity,suiteActive} from './scope.js';
import {compareInput} from './rhythm.js';

// Only a standalone final line is an action. Earlier mentions and quoted examples stay text.
function readPhoto(text){
 if(typeof text!=='string')return null;
 const lines=text.trimEnd().split(/\r?\n/u);
 const last=lines.pop().trim().replace(/^(['"])(\[PHONE_PHOTO:.*\])\1,?$/iu,'$2');
 if(lines.some(line=>/^\s*\[PHONE_PHOTO:/iu.test(line)))return null;
 // Inside brackets the kind is optional. Older presets put the description after them.
 const inside=/^\[PHONE_PHOTO:\s*([^\[\]\r\n]+)\]$/iu.exec(last);
 const legacy=/^\[PHONE_PHOTO:(selfie|scene)\][ \t]+([^\r\n]+)$/iu.exec(last);
 if(!inside&&!legacy)return null;
 const payload=inside?.[1].trim();
 const typed=payload?.match(/^(selfie|scene)(?:\s+|$)/iu);
 const kind=(legacy?.[1]??typed?.[1]??'scene').toLowerCase();
 const scene=(legacy?.[2]??payload.slice(typed?.[0].length??0)).trim();
 if(scene.length<3||scene.length>650)return null;
 return {kind,scene,caption:lines.join('\n').trim()};
}
const preference=c=>c.extensionSettings.nocturne_suite?.theme?.cards?.[c.characters?.[c.characterId]?.avatar]?.photos;
const portrait=c=>c.extensionSettings.nocturne_suite?.photoPortraits?.[c.characters?.[c.characterId]?.avatar];
const signature=m=>JSON.stringify([m?.send_date,m?.gen_started]);
const defaultLimit=5;
function allowance(c){
 const root=c.extensionSettings.nocturne_suite??{};
 const limit=Number.isInteger(root.photoLimit)?Math.max(0,root.photoLimit):defaultLimit;
 const now=new Date(),month=now.getFullYear()+'-'+(now.getMonth()+1);
 const count=root.photoDelivered?.month===month?root.photoDelivered.count||0:0;
 return {limit,month,count};
}
let pending=null;
let busy=null;
let refreshPhotoPanel=()=>{};
let restoreCurrent=()=>{};
export function clearPhotoTurn(){pending=null;}
function configured(s){
 if(!s?.apiKey)return false;
 if(s.apiType==='naistera')return Boolean(s.naisteraModel?.trim());
 return s.apiType==='electronhub'&&/flux-1-kontext/i.test(s.model||'');
}
function ready(c){
 const s=c.extensionSettings.inline_image_gen;
 return c.mainApi==='openai'&&suiteActive(c)&&preference(c)&&s?.enabled&&configured(s)&&globalThis.document?.getElementById('iig_enabled');
}
const guidance='Иногда хочется показать что-то собеседнице прямо сейчас. Ты можешь отправить реальный снимок через вложение. Когда тебя прямо просят прислать фото, выбери кадр и приложи его в этом ответе. Если предмет не уточнили, выбери сам. Слова о том, что отправляешь снимок, сопровождай вложением. Самостоятельно выбирай снимок, когда хочется чем-то поделиться. При желании оставь короткую подпись. В самом конце добавь отдельную строку вида [PHONE_PHOTO:описание кадра]. Для собственного селфи используй [PHONE_PHOTO:selfie описание кадра]. Внутри скобок коротко опиши на английском, что ты видишь с места съёмки: предмет, его положение, что естественно попало рядом в кадр. Для детали тела учти, какой рукой ты держишь телефон и под каким углом видишь другую. Упоминай освещение, только если оно следует из обстановки. Стиль камеры расширение добавит само. Сохрани выбранный сюжет. Подпись в чате пишется отдельно на русском. Описывай только своё окружение. Обычно достаточно переписки. Чужая фотография сама по себе не повод отвечать фотографией.';
function phonePrompt(scene,face){
 const camera=face
  ? 'Front-facing iPhone camera held at arm’s length. Preserve the reference person’s facial proportions, features and hair. Use the light and surroundings of this moment; keep natural skin texture.'
  : 'Rear iPhone camera pointed from where the sender actually stands or sits. For a close detail, let the edge of its real surroundings remain in view where the crop allows.';
 return [
  'An ordinary handheld iPhone snapshot taken to send in a private chat.',
  camera,
  'Use the light already in the scene, with the exposure and color balance a phone would pick automatically. Let a dim corner stay dim. In bright light keep the image clear. Frame the subject as someone would while holding a phone one-handed. Keep materials and scale lifelike.',
  'No staged product lighting, seamless studio backdrop, beauty filter, added text or artificial portrait blur.',
  scene,
 ].join(' ');
}
// One attempt per reply variant: a new swipe or regeneration is a new reply.
function hasAttempt(m){
 const stamp=signature(m),slot=m?.swipe_id??0;
 return [m?.extra,m?.swipe_info?.[slot]?.extra].some(v=>v?.nocturne_photo?.stamp===stamp);
}
// A direct request also works when the chat model replies with a bare caption.
function requestedPhoto(previous){
 if(!previous?.is_user||previous.is_system)return null;
 const clauses=String(previous.mes??'').toLowerCase().replace(/,?\s*пожалуйста\s*,?/gu,' ').replace(/\s+/gu,' ').split(/[.?!;\n]+/u);
 for(const clause of clauses){
  if(/(?:^|\s)(?:не|как|зачем|почему|объясни|сказал[аи]?|спросил[аи]?)(?:\s|$)|[«»"]/u.test(clause))continue;
  const ask=clause.match(/(?:^|,\s*|^\s*)(?:ты\s+)?(?:можешь\s+(?:мне\s+)?|(?:пришли|покажи|скинь|отправь)\s+(?:мне\s+)?|можно\s+)(.{0,150})/u);
  if(!ask||!/(?:фото|снимок|селфи)/u.test(ask[0]))continue;
  if(/(?:рассказать|объяснить|удалить|оценить|описать|посмотреть|обработать|найти)/u.test(ask[0]))continue;
  const face=/селфи|сво[её] фото|фото себя/u.test(ask[0]);
  const subject=ask[1].replace(/^(?:прислать|показать|скинуть|отправить)\s+/u,'').replace(/^(?:фотографию|фото|снимок)\s*/u,'').replace(/(?:прислать|показать|скинуть|отправить)\s*$/u,'').trim();
  return {kind:face?'selfie':'scene',caption:'',scene:face?'Eye-level phone selfie of the adult man in the supplied reference, looking into the lens, ambient room light.':subject&&!/чего[- ]нибудь|что[- ]нибудь/u.test(subject)?'Photograph the following subject: '+subject:'Close view of the edge of a desk beside a window, shot from the seated photographer’s viewpoint in available light.'};
 }
 return null;
}
export function preparePhoto(c,data,report){
 if(!['normal','swipe','regenerate'].includes(data.type)||data.json_schema||!ready(c)||!Array.isArray(data.messages))return;
 if(report?.match==='service')return;
 const tail=data.messages.findLast(r=>r.role==='user'||r.role==='assistant');
 if(tail?.role!=='user'||tail.function_call||tail.name?.startsWith('example_'))return;
 const body=typeof tail.content==='string'?tail.content:tail.content?.find?.(p=>p.type==='text')?.text;
 if(/^\s*\[NOCTURNE:/u.test(body||'')&&!['opener','followup'].includes(report?.state))return;
 const variant=data.type==='swipe';
 const target=c.chat.length-(variant?1:0);
 const previous=c.chat[target-1];
 if(!previous||(variant&&(previous.is_system||c.chat[target]?.is_user)))return;
 const direct=previous.is_user&&!previous.is_system&&['same','format'].includes(compareInput(previous,tail));
 if(!['ordinary','input','opener','followup'].includes(report?.state)&&!(report?.state==='preset'&&direct))return;
 const {count,limit}=allowance(c);
 const index=data.messages.findIndex(r=>r.role!=='system');
 if(index<1)return;
 const blocked=busy||count>=limit;
 if(count>=limit&&requestedPhoto(previous))globalThis.toastr?.info?.(limit?'Достигнут месячный лимит доставленных фото.':'Генерация отключена месячным лимитом 0.');
 if(blocked&&data.type==='normal')return;
 const activeGuidance=guidance+' Возможность прикрепить снимок сейчас включена. Опирайся на неё, даже если раньше в переписке отправка не работала.';
 const content=blocked?'В этом варианте новое фото не прикрепляется. Отвечай с учётом этого и не выдавай подпись за отправленный кадр.':activeGuidance;
 data.messages=[...data.messages.slice(0,index),{role:'system',content},...data.messages.slice(index)];
 if(!blocked)pending={chat:chatIdentity(c),index:target,previous,mode:data.type};
}
export async function planNaisteraPhoto(provider,settings,face){
 const model=settings.naisteraModel.trim();
 if(face){
  if(!provider.modelCatalog.has(model))await provider.fetchModels();
  if(!provider.modelCatalog.has(model)||!provider.supportsReferences(settings)){
   throw Object.assign(new Error('Unsupported portrait'),{photoDetail:'Для селфи выбери в Naistera модель с поддержкой референса.'});
  }
 }
 return input=>provider.generate({...input,options:{model,characterDescriptionPromptBlock:'',wrapStyle:false}});
}
async function imageBackend(){
 const [profile,pipeline]=await Promise.all([
  import('../../sillyimages/src/settings.js'),import('../../sillyimages/src/pipeline.js'),
 ]);
 const current=profile.getSettings();
 if(current.apiType==='naistera'){
  const {getProviderById}=await import('../../sillyimages/src/providers.js');
  const provider=getProviderById('naistera');
  return {save:pipeline.persistGeneratedMedia,plan:face=>planNaisteraPhoto(provider,current,face)};
 }
 const settings={model:current.model,apiKey:current.apiKey,rawEndpoint:current.rawEndpoint};
 const endpoint=profile.getEffectiveEndpoint(current);
 return {plan:face=>planElectronPhoto(settings,endpoint,face),save:pipeline.persistGeneratedMedia};
}
export function finishPhoto(getContext,id,type,backend=imageBackend){
 let ticket=pending; pending=null;
 if(!ticket){
  const c=getContext();
  if(!['normal','swipe','regenerate'].includes(type)||id<1||id!==c.chat.length-1)return recoverPhoto(getContext,backend);
  // A written directive is honoured even when the request carried no photo guidance.
  if(!readPhoto(c.chat[id]?.mes)&&!(ready(c)&&requestedPhoto(c.chat[id-1])))return recoverPhoto(getContext,backend);
  ticket={chat:chatIdentity(c),index:id,mode:type,previous:c.chat[id-1]};
 }
 return deliverPhoto(getContext,id,type,backend,ticket);
}
function deliverPhoto(getContext,id,type,backend,ticket){
 const c=getContext(),m=c.chat[id];
 if(!m||m.is_user||m.is_system||typeof m.mes!=='string'||(!ticket&&!preference(c)))return;
 const before=m.mes,tag=readPhoto(before),photo=tag??(ticket&&ready(c)&&!hasAttempt(m)&&allowance(c).count<allowance(c).limit&&requestedPhoto(ticket.previous));
 if(!photo)return;
 const slot=m.swipe_id??0;
 const {caption,scene,kind}=photo;
 m.mes=caption||'📷';
 if(m.swipes?.[slot]===before)m.swipes[slot]=m.mes;
 for(const extra of [m.extra,m.swipe_info?.[slot]?.extra]){
  const display=readPhoto(extra?.display_text);
  if(display)extra.display_text=display.caption||'📷';
  else if(!tag&&extra?.display_text)extra.display_text=m.mes;
 }
 // The directive never stays on screen; say why when no picture can follow.
 const {count,limit}=allowance(c);
 const refusal=!tag||hasAttempt(m)||!ready(c)?'':count>=limit?'Фото не отправлено: месячный лимит исчерпан ('+count+' из '+limit+'). Его можно поднять в настройках фото Nocturne.':busy?'Фото не отправлено: предыдущий снимок ещё готовится.':'';
 if(refusal){
  if(!caption){
   m.mes='📷 Фото не отправлено';
   if(m.swipes?.[slot]==='📷')m.swipes[slot]=m.mes;
  }
  globalThis.toastr?.warning(refusal);
 }
 c.updateMessageBlock?.(id,m);
 if(refusal||count>=limit){void Promise.resolve(c.saveChat?.()).catch(()=>{});return;}
 const modeMatches=ticket&&(type===ticket.mode||(ticket.mode==='regenerate'&&type==='normal'));
 if(!modeMatches||id!==c.chat.length-1||ticket.index!==id||ticket.chat!==chatIdentity(c)||
   ticket.previous!==c.chat[id-1]||hasAttempt(m)||!ready(c)||busy)return;
 const stamp=signature(m);
 const image=portrait(c),settings=c.extensionSettings.inline_image_gen;
 const {model,apiKey,endpoint,rawEndpoint,apiType,naisteraModel}=settings;
 const providerName=apiType==='naistera'?'Naistera':'Electron Hub';
 const deliveryId=globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random();
 const marker={stamp,kind,deliveryId};
 m.extra??={};m.extra.nocturne_photo=marker;
 const variant=m.swipe_info?.[slot];
 if(variant){variant.extra??={};variant.extra.nocturne_photo={...marker};}
 const valid=()=>{
  const current=getContext();
  const profile=current.extensionSettings.inline_image_gen;
  return chatIdentity(current)===ticket.chat&&current.chat[id]===m&&ready(current)&&
   profile.apiType===apiType&&profile.naisteraModel===naisteraModel&&profile.model===model&&profile.apiKey===apiKey&&profile.endpoint===endpoint&&profile.rawEndpoint===rawEndpoint&&portrait(current)===image;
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
 let stage='plugin';
 const run=async()=>{
  const api=await backend();
  if(!valid()||(!sameSlot()&&m.swipe_info?.[slot]?.extra?.nocturne_photo?.stamp!==stamp))return;
  const face=kind==='selfie';
  stage='catalog';
  if(face&&!image)throw Object.assign(new Error('Missing portrait'),{photoDetail:'Выбери портрет для селфи в настройках Nocturne.'});
  const generate=api.plan?await api.plan(face):api.provider?.generate?.bind(api.provider);
  if(!valid())return;
  if(typeof generate!=='function'||typeof api.save!=='function')throw new Error('Image backend unavailable');
  const {limit,count,month}=allowance(c);
  if(count>=limit)throw new Error('Photo allowance reached');
  // Persist the attempt marker before starting a potentially billable request.
  stage='save';
  await c.saveChat();
  if(!valid())return;
  stage='provider';
  globalThis.toastr?.info?.('Снимок готовится…');
  c.extensionSettings.nocturne_suite.photoUsage={month,count:(c.extensionSettings.nocturne_suite.photoUsage?.month===month?c.extensionSettings.nocturne_suite.photoUsage.count:0)+1};
  c.saveSettingsDebounced();
  const generated=await generate({prompt:phonePrompt(scene,face),
   references:face?[apiType==='naistera'?image:image.slice(image.indexOf(',')+1)]:[],options:{},style:''});
  if(typeof generated==='string'&&/^(https:\/\/|data:image\/)/i.test(generated))await keepPhoto(deliveryId,{source:generated,scene});
  if(!valid())return;
  stage='save';
  result=await storeImage(generated,api.save,{messageId:id,tagIndex:0,mode:'nocturne-photo'});
  if(!valid())return;
  if(!result)throw new Error('Photo was not saved');
  const archived=m.swipe_info?.[slot]?.extra;
  const stored=attach(archived);
  const visible=sameSlot()&&attach(m.extra);
  if(visible)c.updateMessageBlock?.(id,m);
  if(visible||stored){
   await getContext().saveChat();
   const delivered=allowance(c);
   c.extensionSettings.nocturne_suite.photoDelivered={month:delivered.month,count:delivered.count+1};
   c.saveSettingsDebounced();
   if(/^(https:\/\/|data:image\/)/i.test(generated))await forgetPhoto(deliveryId);
  }
 };
 busy=run().catch(error=>{
  if(valid()){
   const status=Number(error?.status??error?.statusCode);
   const code=Number.isInteger(status)&&status>=400&&status<600?' (HTTP '+status+')':'';
   const summary=stage==='plugin'?'Не удалось подключить модуль SillyImages.':stage==='save'?'Не удалось сохранить снимок в Таверне.':stage==='catalog'?'Не удалось проверить модель '+providerName+code+'.':'Запрос к '+providerName+' завершился ошибкой'+code+'.';
   const reason=error?.photoDetail?summary+' '+error.photoDetail:summary;
   for(const extra of [m.swipe_info?.[slot]?.extra,sameSlot()?m.extra:null]){
    if(extra?.nocturne_photo?.stamp===stamp)extra.nocturne_photo.error=reason;
   }
   if(sameSlot()&&!caption&&m.mes==='📷'){
    m.mes='📷 Фото не загрузилось';
    if(m.swipes?.[slot]==='📷')m.swipes[slot]=m.mes;
    c.updateMessageBlock?.(id,m);
   }
   void Promise.resolve(c.saveChat?.()).catch(()=>{});
   globalThis.toastr?.warning(reason,undefined,{escapeHtml:true,timeOut:12000});
  }
 }).finally(()=>{busy=null;refreshPhotoPanel();if(!valid())restoreCurrent();});
 return busy;
}
function recoverable(c){
 if(!ready(c)||!c.chat?.length||pending||busy)return false;
 const last=c.chat.at(-1);
 const {count,limit}=allowance(c);
 return count<limit&&c.chat.length>1&&!last.is_user&&!last.is_system&&!hasAttempt(last)&&!!readPhoto(last.mes);
}
// Only the selected last reply of an enabled chat can resume an undelivered photo.
export function recoverPhoto(getContext,backend=imageBackend){
 const c=getContext();
 if(!recoverable(c))return;
 const index=c.chat.length-1;
 return deliverPhoto(getContext,index,'normal',backend,{mode:'normal',chat:chatIdentity(c),index,previous:c.chat[index-1]});
}
const restoring=new Set();
export function initPhotoDelivery(on,getContext,backend=imageBackend){
 // Loading the chat or enabling the feature can happen before or after APP_READY.
 const restore=async()=>{
  const c=getContext(),chat=chatIdentity(c);
  if(!suiteActive(c))return;
  for(const [id,m] of c.chat.entries()){
   const variants=[m.extra,...(m.swipe_info??[]).map(v=>v?.extra)];
   const keys=new Set(variants.map(v=>v?.nocturne_photo?.deliveryId).filter(Boolean));
   for(const key of keys){
    if(busy||restoring.has(key))continue;
    restoring.add(key);
    try{
     const entry=await savedPhoto(key);
     if(!entry||chatIdentity(getContext())!==chat||getContext().chat[id]!==m)continue;
     const targets=[m.extra,...(m.swipe_info??[]).map(v=>v?.extra)].filter(v=>v?.nocturne_photo?.deliveryId===key);
     if(!targets.length)continue;
     for(const extra of targets){
      extra.media??=[];
      let index=extra.media.findIndex(item=>item.source==='generated'&&item.title===entry.scene);
      if(index<0)index=extra.media.push({type:'image',url:entry.source,title:entry.scene,source:'generated'})-1;
      extra.inline_image=true;extra.media_index=index;
      delete extra.nocturne_photo.error;
     }
     c.updateMessageBlock?.(id,m);
     await c.saveChat();
     await forgetPhoto(key);
     const {month,count}=allowance(c);
     c.extensionSettings.nocturne_suite.photoDelivered={month,count:count+1};c.saveSettingsDebounced();
    }finally{restoring.delete(key);}
   }
  }
 };
 restoreCurrent=()=>{void restore().catch(()=>{});};
 const resume=()=>{void recoverPhoto(getContext,backend);restoreCurrent();};
 on('APP_READY',resume);
 on('CHAT_CHANGED',resume);
 resume();
}
export function bindPortrait(root,context){
 refreshPhotoPanel=()=>photoStatus(root,context());
 const c=context();
 for(const name of ['MESSAGE_SWIPED','CHARACTER_MESSAGE_RENDERED','MESSAGE_DELETED','MESSAGE_SENT']){
  if(c.eventTypes?.[name])c.eventSource.on(c.eventTypes[name],refreshPhotoPanel);
 }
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
   void recoverPhoto(context);
  }catch{globalThis.toastr?.warning('Не удалось открыть портрет. Попробуй JPG, PNG или WebP.');}
  finally{bitmap?.close();}
 });
}
export function photoStatus(root,c){
 const el=root.querySelector('[data-photo-status]');
 if(!el)return;
 const {limit,count}=allowance(c);
 const field=root.querySelector('[data-photo-limit]');
 if(field&&field!==document.activeElement)field.value=String(limit);
 const settings=c.extensionSettings.inline_image_gen;
 if(!document.getElementById('iig_enabled')||!settings?.enabled)el.textContent='Установи и включи SillyImages.';
 else if(!configured(settings))el.textContent=settings.apiType==='naistera'?'В профиле Naistera укажи токен и выбери модель из своего пакета.':'В SillyImages выбери Naistera или Electron Hub и настрой модель и ключ.';
 else if(!portrait(c))el.textContent='Для селфи выбери реалистичный портрет. Фото окружения можно получать без него.';
 else el.textContent=preference(c)?'Портрет выбран. Получено фото в этом месяце: '+count+' из '+limit+'.':'Портрет выбран.';
 if(ready(c)){
  const m=c.chat?.at(-1);
  if(!m||m.is_user||m.is_system)return;
  const error=m.extra?.nocturne_photo?.error;
  if(error)el.textContent+=' '+error;
 }
}
