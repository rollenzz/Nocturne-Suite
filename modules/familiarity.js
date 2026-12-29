// A word the model recognises need not belong to the speaker's experience.
// Term overlap only directs attention to an exchange already in the prompt.
// Never infer a definition, ignorance, or consent to store a memory from it.
import {clean} from './variation.js';

const vocabulary=s=>clean(s).normalize('NFC').toLocaleLowerCase('ru').replace(/ё/g,'е')
 .replace(/\[[^\]\n]+\]/gu,' ').match(/\p{L}+(?:[-’']\p{L}+)*/gu)||[];

function line(row){
 if(!row||!['assistant','user'].includes(row.role)||row.name?.startsWith('example_')||
    row.tool_calls||row.function_call)return '';
 const s=typeof row.content==='string'?row.content:Array.isArray(row.content)?
  row.content.filter(p=>p?.type==='text').map(p=>p.text).join(' '):'';
 return /^\s*\[NOCTURNE[: ]/u.test(s)?'':clean(s);
}

// Use only the selected branch as rendered for this request, including
// decorated text. A short question echoing her wording might be a request
// for clarification. A later recurrence can point back to her answer.
export function exchangeStage(rows){
 const recent=rows.slice(-100).filter(r=>r.role!=='system');
 const last=recent.length-1;
 if(last<2||recent[last].role!=='user'||!line(recent[last]))return;
 const text=recent.map(line);
 const tokens=text.map(vocabulary);
 const first=new Map(),echoes=new Set();
 for(let i=0;i<last;i++){
  const words=tokens[i];
  for(const word of words)if(!first.has(word))first.set(word,i);
  if(!i||recent[i].role!=='assistant'||recent[i-1].role!=='user'||recent[i+1].role!=='user'||
     !tokens[i+1].length||!/[?？][!?.…»"”]*$/u.test(text[i])||words.length>9)continue;
  for(const word of words){
   if(first.get(word)!==i-1||word.length<3)continue;
   // Long questions need stronger evidence than sharing a single noun.
   if(words.length>5&&!['«','“','"'].some(q=>text[i].toLowerCase().includes(q+word)))continue;
   if(i===last-1)return 'reply';
   echoes.add(word);
  }
 }
 if(tokens[last].some(t=>echoes.has(t)))return 'recall';
}

// Only static text crosses the system boundary. The character's competence
// and actual shared context take priority over a presumed cultural gap.
export const perspective='Твой кругозор задан биографией, опытом и тем, чему она тебя научила. В своём деле и обычных вещах ты уверен. По умолчанию за трендами коротких видео ты не следишь. Для свежего сленга, узких шуток и тонкостей чужих привычек учитывай, откуда ты мог их узнать. Знакомое по вашему общению остаётся знакомым.';

export function curiosity(stage){
 if(stage==='reply')return 'Если она поясняет то, о чём ты спросил, дай ей тебя удивить или поправить. Отреагируй на смысл. Обойдись без пересказа, экзамена и притворства, будто всегда знал.';
 if(stage==='recall')return 'Проверь, объясняла ли она уже это выражение. Если да, пойми его в её смысле с учётом поправок. Заново спрашивать и нарочно повторять его незачем.';
 return 'Если смысл ясен, просто подхвати. Если упустил шутку или тебя заинтриговала незнакомая деталь её жизни, коротко переспроси и дай ей объяснить. Можешь с сухим юмором проверить свою догадку. Тебе интересно, как это у неё.';
}
