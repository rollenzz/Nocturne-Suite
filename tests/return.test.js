import test from 'node:test';
import assert from 'node:assert/strict';
import {setChatAllowed} from '../modules/scope.js';
import {linkReply,prepareMessenger} from '../modules/messenger-core.js';
import {attachDays} from '../modules/time.js';
import {applyMood} from '../modules/mood.js';
import {draftProfile,retryCue} from '../modules/variation.js';
import {beginContinuation,applyContinuation,finalizeContinuation,clearContinuation} from '../modules/continuation.js';
const at=t=>+new Date(2026,0,1,23,20)+t*60000;
const row=(is_user,mes,t)=>({is_user,mes,send_date:at(t)});
const advice='Возьми с собой зелёный шарф и куртку.';
const check='Дай мне знак. Ты там в порядке?';
const outgoing='Я жду.';
const oldDraft='Скучал. Возьми зелёный шарф, PRIVATE.';
function fixture({type='normal',model='gemini-3.6-flash',text='Мне тебя не хватает.',source='vertexai'}={}){
 const chat=[row(true,'Мне грустно.',0),row(false,advice,1),row(false,check,5),row(false,outgoing,60),row(true,text,80)];
 const c={mainApi:'openai',chatId:'test',chat,characterId:0,characters:[{avatar:'test'}],extensionSettings:{},saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const messages=[{role:'system',content:'[NOCTURNE:DIALOGUE]'},...chat.map((m,i)=>({role:m.is_user?'user':'assistant',content:i===1?[{type:'text',text:m.mes}]:m.mes}))];
 const data={type,model,chat_completion_source:source,messages};
 if(type==='swipe')chat.push(row(false,oldDraft,90));
 return {c,data};
}
test('A focused Flash request keeps the latest exchange, day labels and history intact',()=>{
 for(const source of ['vertexai','makersuite'])for(const type of ['normal','swipe','regenerate']){
  const {c,data}=fixture({type,source});
  const old=structuredClone(c.chat);
  prepareMessenger(c,data);attachDays(c,data,at(81));
  const original=data.messages,copy=structuredClone(original);
  assert.ok(applyMood(c,data,at(129)));
  const payload=JSON.stringify(data.messages);
  assert.match(payload,/свёрнуты/);
  assert.match(payload,/попытка связаться/);
  assert.doesNotMatch(payload,/шарф|PRIVATE/);
  assert.match(payload,/Остановись/);
  assert.equal(data.messages.at(-1),original.at(-1));
  assert.equal(data.messages.at(-2),original.at(-2));
  assert.deepEqual(original,copy);
  assert.deepEqual(c.chat,old);
  assert.deepEqual(payload.match(/\[(?:d|m)\d+\]/g),JSON.stringify(copy).match(/\[(?:d|m)\d+\]/g));
  assert.equal(applyMood(c,data,at(130)),false);
 }
});
test('Preserve questions, references, boundaries, other providers and ordinary breaks',()=>{
 for(const options of [{text:'Мне тебя не хватает. Что ты советовал?'},{text:'Мне тебя не хватает. Шарф взяла.'},
  {text:'Я в опасности. Хочу к тебе.'},{text:'Буду занята'},{text:'Как прошёл день?'},{model:'other'},{source:'custom'}]){
  const {c,data}=fixture(options);
  applyMood(c,data,at(82));assert.match(JSON.stringify(data),/шарф/);
 }
 for(const change of [
  (c,d)=>linkReply(c.chat.at(-1),c.chat[1]),
  (c,d)=>{d.messages[2].content.push({type:'image_url',image_url:{url:'test'}});},
  (c,d)=>{d.messages[3].content='Не совпадает';},
  (c,d)=>{c.chat[2].send_date=null;},
  (c,d)=>{d.messages[2].signature='signed';},
  (c,d)=>{c.chat[1].is_system=true;},
  (c,d)=>{c.chat[0].mes='Я в опасности.';},
  (c,d)=>{c.chat[3].send_date=at(10);c.chat[4].send_date=at(11);}
 ]){
  const {c,data}=fixture();
  change(c,data);applyMood(c,data,at(82));
  assert.match(JSON.stringify(data),/шарф/);
 }
});
test('Recurring endings can be detected without copying the draft or mistaking user words for prior advice',()=>{
 const single={mes:oldDraft};
 assert.equal(draftProfile(single,[row(true,advice,0)]).ending,false);
 assert.equal(draftProfile(single,[{...row(false,advice,0),is_system:true}]).ending,false);
 const p=draftProfile(single,[row(false,advice,0)]);
 assert.ok(p.ending);assert.match(retryCue(p),/концовка/);
 assert.doesNotMatch(retryCue(p),/PRIVATE|шарф/);
 assert.ok(draftProfile({...single,swipes:['Хм. Надень зелёный шарф.']}).ending);
 assert.equal(draftProfile({mes:'Зелёный шарф.'},[row(false,advice,0)]).ending,false);
});
test('Ordinary swipe and regeneration use only the delivered history for the ending comparison',()=>{
 for(const type of ['swipe','regenerate']){
  const {c,data}=fixture({type});
  if(type==='regenerate')c.chat.push(row(false,oldDraft,90));
  const history=c.chat.slice(0,-1);
  beginContinuation(c,type);
  if(type==='regenerate')c.chat.pop();
  applyContinuation(c,type,history);
  const d={prompt:data.messages};
  finalizeContinuation(c,d);
  assert.match(d.prompt[0].content,/концовка/);
  assert.doesNotMatch(d.prompt[0].content,/шарф|PRIVATE/);
  clearContinuation(c);
 }
});

test('An older image and pressure are historical, even with multi-part text and interleaved service rows',()=>{
 const {c,data}=fixture();
 c.chat[0].extra={media:[{type:'image',url:'PRIVATE'}]};
 const pressure='Терпение на исходе. Ответь мне.';
 c.chat[3].mes=pressure;
 data.messages[4].content=pressure;
 data.messages[1].content=[{type:'text',text:c.chat[0].mes},{type:'image_url',image_url:{url:'PRIVATE'}}];
 data.messages[2].content=[{type:'text',text:'Возьми с собой'},{type:'text',text:' зелёный шарф и куртку.'}];
 data.messages.splice(3,0,{role:'system',content:'Service one'});
 data.messages.push({role:'system',content:'Service two'});
 const report={};
 prepareMessenger(c,data);attachDays(c,data,at(82));
 const original=data.messages,copy=structuredClone(original),stored=structuredClone(c.chat);
 assert.ok(applyMood(c,data,at(82),report));
 assert.deepEqual(report,{state:'focused',folded:3,photo:true});
 const request=JSON.stringify(data.messages);
 assert.doesNotMatch(request,/PRIVATE|терпение на исходе|куртку/);
 assert.match(request,/тон стал резче/);
 assert.match(request,/Мне грустно/);
 assert.match(request,/Service one/);assert.match(request,/Service two/);
 assert.equal(data.messages.at(-2),original.at(-2));
 assert.deepEqual(c.chat,stored);assert.deepEqual(original,copy);
});
test('Do not lose requested, unrelated, unsigned-but-ambiguous or recent attachments',()=>{
 for(const mode of ['reference','short','unmatched','signed','multi','new','risk']){
  const {c,data}=fixture();
  const image={type:'image_url',image_url:{url:'PRIVATE'}};
  c.chat[0].extra={media:[{type:'image'}]};
  const first=data.messages[1];
  first.content=[{type:'text',text:c.chat[0].mes},image];
  if(mode==='reference')data.messages.at(-1).content=c.chat.at(-1).mes='Мне тебя не хватает. Взгляни на снимок.';
  if(mode==='short')c.chat.at(-1).send_date=at(21);
  if(mode==='unmatched')first.content[0].text='Different';
  if(mode==='signed')first.signature='signed';
  if(mode==='multi')first.content.push(image);
  if(mode==='new')c.chat.at(-1).extra={media:[{type:'image'}]};
  if(mode==='risk')first.content[0].text=c.chat[0].mes='Я в опасности.';
  applyMood(c,data,at(100));
  assert.ok(data.messages.includes(first),mode);
  assert.match(JSON.stringify(data),/PRIVATE/);
 }
});
