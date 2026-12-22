import {suiteActive} from './scope.js';
import {localDate,dayNumber,cycleInfo,validatePeriod,validTime,dueEvents,calendarContext,monthCells,WEEKDAYS,validateRoutine,activeRoutines,sharedSchedule,upcomingEvents} from './calendar-core.js';
const KEY='nocturne_suite_calendar';
const ctx=()=>globalThis.SillyTavern.getContext();
const avatar=c=>!c.groupId&&c.characterId!=null?c.characters?.[c.characterId]?.avatar:null;
const makeId=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
function data(c=ctx()){
 const root=c.extensionSettings;root.nocturne_suite??={};
 const d=root.nocturne_suite.calendar??={};
 d.events??=[];d.periods??=[];d.routines??=[];d.sharing??={};d.defaultLength??=28;
 return d;
}
function sharing(c=ctx()){
 const id=avatar(c);return id?data(c).sharing[id]||{events:false,cycle:false}:{events:false,cycle:false};
}
function save(){ctx().saveSettingsDebounced();}
export function clearCalendar(c=ctx()){if(c.extensionPrompts)delete c.extensionPrompts[KEY];}
export function applyCalendar(c,type){
 clearCalendar(c);
 if(!suiteActive(c)||c.mainApi!=='openai'||!avatar(c)||!['normal','regenerate','swipe'].includes(type||'normal'))return;
 const share=sharing(c);if(!share.events&&!share.cycle&&!share.routine)return;
 const now=new Date();const text=calendarContext(data(c),share,localDate(now),now);
 if(text)c.setExtensionPrompt(KEY,text,1,0,false,0);
}
// Use a controlled work-hours signal. Free-form calendar labels never enter a system role.
const workName=/(?:^|[^\p{L}])(?:работа|работе|работаю|работы|рабоч(?:ий|ее|ие|ая)|офис(?:е)?|смена|work|office|shift)(?!\p{L})/iu;
export function scheduleState(c,now=new Date()){
 const none=status=>({status,note:''});
 if(!suiteActive(c)||c.mainApi!=='openai'||!avatar(c))return none('Нет активного личного чата Nocturne.');
 const share=sharing(c);
 if(share.routine!==true)return none('Календарь → Передача контекста → включи «Текущее Евино расписание» для этой карточки.');
 const routines=data(c).routines;
 if(!routines.length)return none('Нет записей в «Евином расписании».');
 if(!routines.some(r=>r?.share===true))return none('Нет разрешённых записей. Открой интервал и проверь «Разрешить передачу персонажу».');
 const {active,ended}=sharedSchedule(routines,share,now);
 const working=active.some(r=>workName.test(r.title));
 const finished=ended.find(r=>workName.test(r.title));
 if(working)return none('Сейчас по графику рабочее время. Фактическое занятие неизвестно.');
 if(!share.ended)return none('Передача завершённых интервалов выключена. В календаре включи «Учитывать завершённые интервалы до полуночи».');
 if(!ended.length)return none('На сегодня нет разрешённых завершённых интервалов. Проверь день недели, часы и доступ к записи.');
 const end=(finished??ended[0]).end.slice(-5);
 const status=finished?'Рабочее время по графику закончилось в '+end+'.':
  'Передаются завершённые интервалы. Название работы не распознано. Для распознавания можно назвать запись «Работа».';
 const clock=now.toTimeString().slice(0,5);
 const note=finished?'По графику собеседницы рабочее время уже закончилось в '+end+', сейчас '+clock+'.':
  'Сейчас '+clock+'. Последний завершённый интервал по графику собеседницы закончился в '+end+'.';
 // Only pass a local timestamp to the opener. Never copy a calendar title.
 const workEnd=finished&&!active.length?Date.parse(finished.end.replace(' ','T')):null;
 return {status,workEnd,note:note+' Фактическое занятие неизвестно. Не переноси дневные дела на вечер. Если она сообщает, что задержалась, верь её словам. Когда она спрашивает о твоей работе, отвечай про себя.'};
}
let root=null, selected=localDate(), month=new Date().getMonth(), year=new Date().getFullYear(), editEvent=null, editPeriod=null, editRoutine=null;
const $=k=>root.querySelector('[data-ncal="'+k+'"]');
const message=t=>{$('status').textContent=t;};
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const btn=(text,fn)=>{const b=el('button',text,'menu_button');b.type='button';b.onclick=fn;return b;};
function jump(d){selected=d;year=Number(d.slice(0,4));month=Number(d.slice(5,7))-1;render();}
function move(n){const d=new Date(year,month+n,1);year=d.getFullYear();month=d.getMonth();selected=localDate(d);render();}
function resetEvent(){editEvent=null;$('etitle').value='';$('etime').value='';$('edate').value=selected;$('eremind').checked=false;$('eshare').checked=true;$('esave').textContent='Добавить событие';}
function resetPeriod(){editPeriod=null;$('pstart').value=selected<=localDate()?selected:localDate();$('pend').value='';$('psave').textContent='Сохранить период';}
function setDay(d){selected=d;resetEvent();resetPeriod();render();}
function render(){
 if(!root)return;
 const c=ctx(),d=data(c),today=localDate(),share=sharing(c),id=avatar(c);
 $('month').textContent=new Date(year,month,1).toLocaleDateString('ru-RU',{month:'long',year:'numeric'});
 $('selected').textContent=new Date(selected+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',weekday:'long'});
 $('share-events').checked=!!share.events;$('share-cycle').checked=!!share.cycle;
 $('share-events').disabled=!id;$('share-cycle').disabled=!id;
 $('event-context-status').textContent=!id?'Выбери личный чат.':!share.events?'Передача событий выключена для этой карточки.':'В контекст попадёт событий: '+upcomingEvents(d.events,today).length+' (сегодня и следующие 7 дней).';
 $('share-routine').checked=!!share.routine;$('share-routine').disabled=!id;
 $('share-ended').checked=share.routine===true&&share.ended===true;
 $('share-ended').disabled=!id||share.routine!==true;
 renderRoutine();
 $('scope').textContent=id?'Передача текущей карточке: '+(c.characters?.[c.characterId]?.name||id):'Выбери личный чат для передачи контекста.';
 const cycle=cycleInfo(d.periods,today,d.defaultLength);
 $('cycle-info').textContent=cycle?'День цикла: '+cycle.day+' · '+(cycle.active?'начало отмечено, окончание '+(cycle.end||'не указано'):'менструация закончилась')+' · следующая ориентировочно '+cycle.next+(cycle.remaining<0?' (расчётная дата прошла)':'')+' · '+(cycle.samples?'среднее '+cycle.length+' дн. по '+cycle.samples+' интервалам':'заданная длина '+cycle.length+' дн.'):'Отметь дату начала первой менструации.';
 $('length').value=d.defaultLength;
 const grid=$('grid');grid.replaceChildren();
 for(const day of ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'])grid.append(el('span',day,'noc-cal-weekday'));
 for(const date of monthCells(year,month)){
  if(!date){grid.append(el('span'));continue;}
  const b=btn(String(Number(date.slice(-2))),()=>setDay(date));b.className='noc-cal-day';
  if(date===today)b.classList.add('today');if(date===selected)b.classList.add('selected');
  if(d.periods.some(p=>p.start<=date&&date<=(p.end||today)))b.classList.add('period');
  if(cycle&&cycle.remaining>=0&&date===cycle.next)b.classList.add('prediction');
  const events=d.events.filter(e=>e.date===date&&!e.done);
  if(events.length){b.append(el('span','•','noc-cal-dot'));b.title=events.length+' событий';}
  b.setAttribute('aria-label',date);b.setAttribute('aria-pressed',String(date===selected));grid.append(b);
 }
 const list=$('events');list.replaceChildren();
 const events=d.events.filter(e=>e.date===selected).sort((a,b)=>(a.time||'').localeCompare(b.time||''));
 if(!events.length)list.append(el('small','На этот день ничего не запланировано.'));
 for(const e of events){
  const card=el('article',null,'noc-memory-card');
  card.append(el('b',(e.time?e.time+' · ':'')+e.title),el('small',[e.done?'Выполнено':'Запланировано',e.remind?'Напоминание':'',e.share?'Можно передавать модели':'Личное'].filter(Boolean).join(' · ')));
  const actions=el('div',null,'noc-card-actions');
  actions.append(btn('Изменить',()=>{editEvent=e.id;$('etitle').value=e.title;$('edate').value=e.date;$('etime').value=e.time||'';$('eremind').checked=e.remind;$('eshare').checked=e.share;$('esave').textContent='Сохранить изменения';}),btn(e.done?'Вернуть':'Готово',()=>{e.done=!e.done;save();render();}),btn('Удалить',()=>{if(confirm('Удалить событие?')){d.events=d.events.filter(x=>x.id!==e.id);if(editEvent===e.id)resetEvent();save();render();}}));card.append(actions);list.append(card);
 }
 const periods=$('periods');periods.replaceChildren();
 for(const p of [...d.periods].sort((a,b)=>b.start.localeCompare(a.start))){
  const card=el('article',null,'noc-memory-card');card.append(el('b',p.start+' — '+(p.end||'окончание не отмечено')));
  const actions=el('div',null,'noc-card-actions');actions.append(btn('Изменить',()=>{editPeriod=p.id;$('pstart').value=p.start;$('pend').value=p.end||'';$('psave').textContent='Сохранить изменения';}),btn('Удалить',()=>{if(confirm('Удалить запись цикла?')){d.periods=d.periods.filter(x=>x.id!==p.id);if(editPeriod===p.id)resetPeriod();save();render();}}));card.append(actions);periods.append(card);
 }
 const due=d.events.filter(e=>e.remind&&!e.done&&(e.date<today||e.date===today&&(!e.time||e.time<=new Date().toTimeString().slice(0,5))));
 const reminders=$('reminders');reminders.replaceChildren();
 if(!due.length)reminders.append(el('small','Нет ожидающих напоминаний.'));
 for(const e of due.sort((a,b)=>a.date.localeCompare(b.date))){const row=el('div',null,'noc-cal-reminder');row.append(el('span',e.date+(e.time?' '+e.time:'')+' · '+e.title),btn('Готово',()=>{e.done=true;save();render();}));reminders.append(row);}
}
function resetRoutine(){
 editRoutine=null;$('rtitle').value='';$('rstart').value='10:00';$('rend').value='17:00';$('rshare').checked=true;
 for(const b of $('rdays').children)b.setAttribute('aria-pressed',String(Number(b.dataset.day)<=5));
 $('rsave').textContent='Добавить в расписание';
}
function renderRoutine(){
 const d=data(),now=new Date(),active=new Set(activeRoutines(d.routines,now).map(r=>r.id));
 const c=ctx(),share=sharing(c),schedule=sharedSchedule(d.routines,share,now);
 const count=schedule.active.length+schedule.ended.length;
 $('routine-context-status').textContent=!avatar(c)?'Открой личный чат.':!suiteActive(c)?'Nocturne выключен в этом чате.':!share.routine?'Расписание выключено для этой карточки.':!count?'Сейчас нет разрешённых интервалов для передачи.':'Сейчас по плану · '+schedule.active.length+'  /  Уже закончилось · '+schedule.ended.length;
 if(suiteActive(c)&&share.routine)$('routine-context-status').textContent+=' '+scheduleState(c,now).status;
 const list=$('rlist');list.replaceChildren();
 if(!d.routines.length)list.append(el('small','Пока нет регулярных дел. Добавь, например, рабочие часы.'));
 for(const r of [...d.routines].sort((a,b)=>a.start.localeCompare(b.start))){
  const card=el('article',null,'noc-routine-card'+(active.has(r.id)?' noc-routine-now':''));
  const header=el('div',null,'noc-routine-head');header.append(el('span',r.start+' — '+r.end,'noc-routine-hours'),el('span',active.has(r.id)?'Сейчас по плану':r.share?'По расписанию':'Личное','noc-routine-tag'));
  card.append(header,el('b',r.title),el('small',r.days.map(n=>WEEKDAYS[n-1]).join(' · ')+(r.end<r.start?' · до следующего дня':'')+(!r.share?' · не передаётся модели':'')));
  const actions=el('div',null,'noc-card-actions');
  actions.append(btn('Изменить',()=>{
   editRoutine=r.id;$('rtitle').value=r.title;$('rstart').value=r.start;$('rend').value=r.end;$('rshare').checked=r.share;
   for(const b of $('rdays').children)b.setAttribute('aria-pressed',String(r.days.includes(Number(b.dataset.day))));
   $('rsave').textContent='Сохранить изменения';$('rform').open=true;
  }),btn('Удалить',()=>{if(confirm('Удалить интервал расписания?')){d.routines=d.routines.filter(x=>x.id!==r.id);if(editRoutine===r.id)resetRoutine();save();renderRoutine();}}));card.append(actions);list.append(card);
 }
}
function saveRoutine(){
 try{
  const d=data(),r=validateRoutine({id:editRoutine||makeId(),title:$('rtitle').value,start:$('rstart').value,end:$('rend').value,days:[...$('rdays').children].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>Number(b.dataset.day)),share:$('rshare').checked});
  const old=d.routines.find(x=>x.id===r.id);
  if(!old&&d.routines.length>=100)throw Error('Максимум 100 интервалов расписания.');
  if(old)Object.assign(old,r);else d.routines.push(r);save();resetRoutine();$('rform').open=false;renderRoutine();message('Расписание сохранено.');
 }catch(e){message(e.message);}
}
function saveEvent(){
 try{
  const d=data(),title=$('etitle').value.trim(),date=$('edate').value,time=$('etime').value;
  if(!title||title.length>200||/[<>]|\{\{|\}\}/.test(title)||!Number.isFinite(dayNumber(date))||time&&!validTime(time))throw Error('Укажи название и корректную дату/время. Название — до 200 символов, без макросов и HTML.');
  const old=d.events.find(e=>e.id===editEvent);
  const e={id:old?.id||makeId(),title,date,time,remind:$('eremind').checked,share:$('eshare').checked,done:old?.done||false,notified:false};
  if(old)Object.assign(old,e);else d.events.push(e);save();jump(date);resetEvent();message('Событие сохранено.');checkReminders();
 }catch(e){message(e.message);}
}
function savePeriod(){
 try{
  const d=data(),p={id:editPeriod||makeId(),start:$('pstart').value,end:$('pend').value||null};
  validatePeriod(p,d.periods,localDate());
  const old=d.periods.find(x=>x.id===p.id);if(old)Object.assign(old,p);else d.periods.push(p);
  save();jump(p.start);resetPeriod();message('Даты цикла сохранены.');
 }catch(e){message(e.message);}
}
function checkReminders(){
 if(!suiteActive(ctx()))return;
 const d=data(),due=dueEvents(d.events);if(!due.length)return;
 // Generic notification to avoid exposing private event titles in overlays.
 if(globalThis.toastr?.info){globalThis.toastr.info('Открой календарь Nocturne: ожидают напоминания ('+due.length+').','Nocturne');for(const e of due)e.notified=true;save();}
 if(root&&!root.hidden)render();
}
export function mountCalendar(parent){
 if(root)return root;
 root=el('section');root.id='nocturne-calendar';
 root.innerHTML=`<h3>Календарь</h3><small data-ncal="scope"></small>
 <div class="noc-cal-head"><button type="button" class="menu_button" data-ncal="prev" aria-label="Предыдущий месяц">‹</button><b data-ncal="month"></b><button type="button" class="menu_button" data-ncal="next" aria-label="Следующий месяц">›</button></div>
 <div class="noc-cal-grid" data-ncal="grid"></div><small>● — события · цветная заливка — менструация · пунктир — прогноз</small>
 <button type="button" class="menu_button" data-ncal="today">Сегодня</button>
 <h3 data-ncal="selected"></h3><div data-ncal="events"></div>
 <details open><summary>Добавить / изменить событие</summary>
 <label>Название<input class="text_pole" data-ncal="etitle" maxlength="200" placeholder="Например, выставка"></label>
 <div class="noc-cal-fields"><label>Дата<input type="date" class="text_pole" data-ncal="edate"></label><label>Время (необязательно)<input type="time" class="text_pole" data-ncal="etime"></label></div>
 <label class="checkbox_label"><input type="checkbox" data-ncal="eremind"> Напоминание в открытой Tavern</label>
 <label class="checkbox_label"><input type="checkbox" data-ncal="eshare"> Разрешить передачу этого события персонажу</label>
 <div class="noc-card-actions"><button type="button" class="menu_button" data-ncal="esave">Добавить событие</button><button type="button" class="menu_button" data-ncal="ecancel">Очистить</button></div></details>
 <hr><h3>Евино расписание</h3><small>Повторяющиеся дела по дням недели. Время берётся с устройства.</small>
 <div data-ncal="rlist"></div>
 <details data-ncal="rform"><summary>Добавить / изменить интервал</summary>
 <label>Что запланировано<input class="text_pole" data-ncal="rtitle" maxlength="160" placeholder="Например, работа"></label>
 <div class="noc-cal-fields"><label>С<input type="time" class="text_pole" data-ncal="rstart"></label><label>До<input type="time" class="text_pole" data-ncal="rend"></label></div>
 <div class="noc-routine-days" data-ncal="rdays" role="group" aria-label="Дни недели"></div>
 <label class="checkbox_label"><input type="checkbox" data-ncal="rshare"> Разрешить передачу персонажу</label>
 <div class="noc-card-actions"><button type="button" class="menu_button" data-ncal="rsave">Добавить в расписание</button><button type="button" class="menu_button" data-ncal="rcancel">Очистить</button></div></details>
 <hr><h3>Напоминания</h3><div data-ncal="reminders"></div><small>При закрытой Tavern уведомления не приходят. Просроченные напоминания появятся при открытии.</small>
 <hr><h3>Цикл</h3><p data-ncal="cycle-info"></p><small>Прогноз приблизительный; не для контрацепции.</small>
 <label>Длина цикла до накопления истории (дни)<input type="number" min="1" max="120" class="text_pole" data-ncal="length"></label>
 <div class="noc-cal-fields"><label>Начало<input type="date" class="text_pole" data-ncal="pstart"></label><label>Окончание<input type="date" class="text_pole" data-ncal="pend"></label></div>
 <div class="noc-card-actions"><button type="button" class="menu_button" data-ncal="psave">Сохранить период</button><button type="button" class="menu_button" data-ncal="pcancel">Очистить</button></div>
 <details><summary>История цикла</summary><div data-ncal="periods"></div></details>
 <hr><h3>Передача контекста</h3><label class="checkbox_label"><input type="checkbox" data-ncal="share-events"> События сегодня и на 7 дней вперёд</label><small data-ncal="event-context-status"></small><label class="checkbox_label"><input type="checkbox" data-ncal="share-cycle"> Данные менструального цикла</label><label class="checkbox_label"><input type="checkbox" data-ncal="share-routine"> Текущее Евино расписание</label>
 <label class="checkbox_label"><input type="checkbox" data-ncal="share-ended"> Учитывать завершённые интервалы до полуночи</label>
 <small>Передаются только разрешённые записи. Для ночной смены учитывается день её окончания.</small>
 <small data-ncal="routine-context-status" role="status"></small>
 <small>По умолчанию выключено для каждой карточки. Включённые данные передаются в обычном запросе активному API. Хранятся в настройках ST на твоём сервере; в GitHub не отправляются.</small>
 <p role="status" data-ncal="status"></p>`;
 parent.append(root);resetEvent();resetPeriod();
 for(const [i,name] of WEEKDAYS.entries()){const b=btn(name,()=>b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true')));b.dataset.day=String(i+1);$('rdays').append(b);}resetRoutine();
 $('rsave').onclick=saveRoutine;$('rcancel').onclick=resetRoutine;
 $('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);$('today').onclick=()=>{jump(localDate());resetEvent();resetPeriod();};
 $('esave').onclick=saveEvent;$('ecancel').onclick=resetEvent;$('psave').onclick=savePeriod;$('pcancel').onclick=resetPeriod;
 $('length').onchange=()=>{const v=Number($('length').value);if(Number.isInteger(v)&&v>=1&&v<=120){data().defaultLength=v;save();render();}else{message('Длина цикла должна быть от 1 до 120 дней.');$('length').value=data().defaultLength;}};
 for(const key of ['events','cycle','routine','ended'])$('share-'+key).onchange=()=>{const c=ctx(),id=avatar(c);if(!id)return;const next={...sharing(c),[key]:$('share-'+key).checked};if(!next.routine)next.ended=false;data(c).sharing[id]=next;clearCalendar(c);save();render();};
 const c=ctx();if(c.eventTypes.CHAT_CHANGED)c.eventSource.on(c.eventTypes.CHAT_CHANGED,()=>{clearCalendar();if(!root.hidden)render();});
 setInterval(()=>{checkReminders();if(root&&!root.hidden)renderRoutine();},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkReminders();if(!root.hidden)render();}});
 checkReminders();render();return root;
}
export function refreshCalendar(){render();checkReminders();}
