// A connection profile can reapply start-reply-with when Tavern switches APIs.
// Never save settings during generation. Only a visible, explicit click can clear a field.
import {suiteActive} from './scope.js';

const onlyTag=value=>typeof value==='string' && /^\s*<think>\s*$/i.test(value);
function selected(ctx){
 const cm=ctx.extensionSettings?.connectionManager;
 return cm?.selectedProfile && Array.isArray(cm.profiles)
  ? cm.profiles.find(p=>p?.id===cm.selectedProfile) : null;
}
export function prefixState(ctx){
 const profile=selected(ctx);
 const live=onlyTag(ctx.powerUserSettings?.user_prompt_bias);
 const stored=onlyTag(profile?.['start-reply-with']);
 return {live,stored,profileId:profile?.id??null};
}
export function clearPrefix(ctx,expected,field){
 if(!suiteActive(ctx)||typeof ctx.saveSettingsDebounced!=='function')return false;
 const s=prefixState(ctx);
 if(!expected||s.profileId!==expected.profileId||s.live!==expected.live||s.stored!==expected.stored||(!s.live&&!s.stored))return false;
 const profile=selected(ctx);
 if(s.stored)profile['start-reply-with']='';
 if(s.live){
  ctx.powerUserSettings.user_prompt_bias='';
  if(field && onlyTag(field.value)){
   field.value='';
   field.dispatchEvent(new Event('input',{bubbles:true}));
  }
 }
 ctx.saveSettingsDebounced();
 return true;
}
export function showPrefix(ctx,panel){
 const box=panel?.querySelector('[data-noc="prefix-warning"]');
 if(!box)return;
 const s=prefixState(ctx);
 box.hidden=!suiteActive(ctx)||(!s.live&&!s.stored);
 if(box.hidden)return;
 const where=[s.live&&'общее поле «Начинать ответ с»',s.stored&&'выбранный профиль подключения'].filter(Boolean).join(' и ');
 box.querySelector('span').textContent='Найден <think>. Кнопка очистит только этот тег. Изменится '+(s.live&&s.stored?'значение в двух местах. Будут затронуты ':'')+where+'. Это повлияет на все чаты с этими настройками.';
 const button=box.querySelector('button');
 button.onclick=()=>{
  const current=globalThis.SillyTavern.getContext();
  if(clearPrefix(current,s,document.getElementById('start_reply_with'))){
   box.hidden=false;
   box.querySelector('span').textContent='Префикс очищен. История сохранена.';
   button.hidden=true;
  }else showPrefix(current,panel);
 };
 button.hidden=false;
}

// Only the first text segment of a real assistant turn can carry a saved prefix.
// Never interpret paired tags or rewrite images, tools, signatures or role labels.
function firstText(m){
 if(m?.role!=='assistant'||m.tool_calls||m.function_call||m.name?.startsWith('example_'))return null;
 if(typeof m.content==='string')return m.content;
 const part=Array.isArray(m.content)&&m.content[0];
 return part?.type==='text'&&typeof part.text==='string'?part.text:null;
}
export function protectFlash(ctx,data){
 if(ctx.mainApi!=='openai'||!suiteActive(ctx)||!['normal','swipe','regenerate'].includes(data?.type)
  ||!['vertexai','makersuite'].includes(data.chat_completion_source)||!/gemini[^\s/]*flash/i.test(data.model)
  ||data.json_schema||!Array.isArray(data.messages))return null;
 const state=prefixState(ctx);
 const list=data.messages.slice();
 const last=list.at(-1);
 const endText=Array.isArray(last?.content)?last.content[0]?.text:last?.content;
 const marker=last?.role==='user'&&typeof endText==='string'&&/^\[NOCTURNE:(FOLLOWUP|RESWIPE|REOPEN|REACTION)\]/.test(endText);
 const pos=list.length-(marker?2:1);
 const candidate=list[pos];
 const prefill=!!(state.live&&pos>0&&onlyTag(firstText(candidate))&&
  (typeof candidate.content==='string'||candidate.content.length===1)&&!candidate.signature&&!candidate.content[0]?.signature);
 if(prefill)list.splice(pos,1);
 let cleaned=0;
 for(let i=0;i<list.length;i++){
  const m=list[i],t=firstText(m);
  if(!t||!/^\s*<think>\s*\S/i.test(t)||/<\/think>/i.test(t))continue;
  if(Array.isArray(m.content)&&m.content.some(p=>/<\/think>/i.test(p?.text||'')))continue;
  const text=t.replace(/^\s*<think>\s*/i,'');
  if(!text||/<think>/i.test(text))continue;
  list[i]={...m,content:typeof m.content==='string'?text:[{...m.content[0],text},...m.content.slice(1)]};
  cleaned++;
 }
 if(prefill||cleaned)data.messages=list;
 return 'Проверка <think> · поле '+(state.live?'с тегом':'без тега')+' · профиль '+(state.stored?'с тегом':'без тега')+
  '\nВ запросе убрано префиксов из истории · '+cleaned+' · отдельный префикс '+(prefill?'убран':'не менялся');
}
