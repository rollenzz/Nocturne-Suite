import test from 'node:test';
import assert from 'node:assert/strict';
import {setChatAllowed} from '../modules/scope.js';
import {applyFormat,rhythmMark} from '../modules/rhythm.js';
import {DIALOGUE_MARKER,INTENT_MARKER,intentHead,draftProfile,attachCue} from '../modules/variation.js';
import {prepareMessenger,cancelMessenger} from '../modules/messenger-core.js';
import {applyPresence} from '../modules/presence.js';
import {prepareTurn,trackContext,finishTurn,contextLine} from '../modules/turn.js';

function assemble(mes,{intent=true,drafts,mode='normal'}={}){
 const chat=[{is_user:true,mes,extra:{}}];
 const c={extensionSettings:{},characterId:0,characters:[{name:'Алекс',avatar:'test'}],chatId:'room',mainApi:'openai',chat,saveSettingsDebounced(){}};
 setChatAllowed(c,true);
 const head=[DIALOGUE_MARKER,...(intent?[INTENT_MARKER]:[])];
 const data={type:mode,max_tokens:4000,model:'gemini-3.6-flash',chat_completion_source:'vertexai',
  messages:[...head.map(content=>({role:'system',content})),{role:'user',content:mes}]};
 if(drafts){
  const target={mes:drafts.at(-1),is_user:false,swipes:drafts,extra:{}};
  if(mode==='swipe')chat.push(target);
  const a={prompt:data.messages};
  attachCue(a,draftProfile(target));data.messages=a.prompt;
 }
 const snapshot=structuredClone(chat),report={};
 prepareTurn(c,data);
 applyPresence(c,data,Date.now(),report);
 report.format=applyFormat(c,data,chat[0],data.messages.at(-1),report.match);
 prepareMessenger(c,data);cancelMessenger();
 trackContext(c,report);
 assert.deepEqual(chat,snapshot);
 assert.equal(data.max_tokens,4000);
 assert.equal(data.messages.at(-1).content,mes);
 const system=data.messages.filter(r=>r.role==='system').map(r=>r.content).join('\n');
 chat[1]={is_user:false,mes:'Example.',extra:{}};
 finishTurn(c,1,mode);
 return {system,format:report.format,line:contextLine(c)};
}

test('Preset owns direct answer length for both a handoff and a brief question',()=>{
 for(const mode of ['normal','swipe','regenerate']){
  for(const s of ['Сегодня уже всё обсудили, я позже сама выйду на связь.','Объясни подробнее?']){
   const {system,format,line}=assemble(s,{mode,drafts:mode==='normal'?null:['PRIVATE']});
   assert.equal(format,'intent');
   assert.match(line,/ритм по смыслу/);
   assert.ok(!system.includes(rhythmMark));
   assert.doesNotMatch(system,/Когда есть что рассказать|Если разговор о тебе|PRIVATE/);
  }
 }
});
test('Verified calls keep a dedicated cue. Legacy prompts retain their own rhythm',()=>{
 assert.equal(assemble('алекс?!').format,'call');
 assert.match(assemble('алекс?!').system,/один звук/);
 assert.equal(assemble('Можно подробнее?',{intent:false}).format,'brief');
 assert.equal(assemble('Хочу узнать про твои планы',{intent:false}).format,'open');
});
test('Only leading system prompts can opt in, including multipart content',()=>{
 const part={role:'system',content:[{type:'text',text:INTENT_MARKER}]};
 assert.ok(intentHead([part]));
 assert.equal(intentHead([{role:'user',content:INTENT_MARKER},part]),false);
 assert.equal(intentHead([{role:'assistant',content:INTENT_MARKER}]),false);
 assert.equal(assemble('Тут текст '+INTENT_MARKER+' с продолжением',{intent:false}).format,'open');
});
test('Repeated short drafts drop split suggestion without putting rejected text in request',()=>{
 const drafts=['Отлично, договорились. PRIVATE','Отлично, договорились. HIDDEN'];
 const mes='Спасибо за разговор, напишу как освобожусь.';
 assert.match(assemble(mes).system,/BUBBLE/);
 const {system}=assemble(mes,{mode:'swipe',drafts});
 assert.match(system,/достаточно отклика/);
 assert.doesNotMatch(system,/BUBBLE|PRIVATE|HIDDEN/);
});
