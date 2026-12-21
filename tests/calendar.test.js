import test from 'node:test';
import assert from 'node:assert/strict';
import {dayNumber,addDays,cycleInfo,validatePeriod,dueEvents,calendarContext,monthCells,validateRoutine,activeRoutines,upcomingEvents} from '../modules/calendar-core.js';
const periods=[{id:'1',start:'2026-11-10',end:'2026-11-14'},{id:'2',start:'2026-12-08',end:'2026-12-12'}];
test('valid calendar days and Monday-first layout',()=>{assert.ok(Number.isNaN(dayNumber('2026-02-30')));assert.equal(addDays('2024-02-28',1),'2024-02-29');assert.equal(addDays('2026-12-31',1),'2027-01-01');assert.equal(monthCells(2026,11)[1],'2026-12-01');});
test('cycle forecast, inclusive end and no assumed reset',()=>{const c=cycleInfo(periods,'2026-12-17');assert.equal(c.day,10);assert.equal(c.next,'2027-01-05');assert.equal(c.active,false);assert.equal(cycleInfo(periods,'2026-12-12').active,true);assert.ok(cycleInfo(periods,'2027-01-10').remaining<0);assert.throws(()=>validatePeriod({id:'3',start:'2026-12-09',end:'2026-12-10'},periods,'2026-12-17'));});
test('calendar sharing is opt-in and independent',()=>{const events=[{date:'2026-12-17',title:'Today',share:true},{date:'2026-12-18',title:'Tomorrow',share:true},{date:'2026-12-19',title:'Later',share:true},{date:'2026-12-17',title:'Private',share:false},{date:'2026-12-17',title:'Done',share:true,done:true}];const data={events,periods,defaultLength:28};assert.equal(calendarContext(data,{events:false,cycle:false},'2026-12-17'),'');const s=calendarContext(data,{events:true,cycle:false},'2026-12-17');assert.match(s,/Today/);assert.match(s,/Tomorrow/);assert.match(s,/Later/);assert.doesNotMatch(s,/Private|Done|Менструальный/);assert.doesNotMatch(calendarContext(data,{events:false,cycle:true},'2026-12-17'),/Today/);});
test('reminders due at local date/time, not repeated',()=>{const e={date:'2026-12-17',time:'18:00',remind:true};assert.equal(dueEvents([e],new Date(2026,11,17,17,59)).length,0);assert.equal(dueEvents([e],new Date(2026,11,17,18)).length,1);assert.equal(dueEvents([{...e,notified:true}],new Date(2026,11,18)).length,0);});

test('weekly routine boundaries, weekends and overnight intervals',()=>{
 const work=validateRoutine({title:'Работа',start:'10:00',end:'17:00',days:[1,2,3,4,5],share:true});
 const night=validateRoutine({title:'Рисование',start:'22:00',end:'02:00',days:[5],share:true});
 const at=(d,h,m=0)=>new Date(2026,11,d,h,m);
 assert.equal(activeRoutines([work],at(17,9,59)).length,0);
 assert.equal(activeRoutines([work],at(17,10)).length,1);
 assert.equal(activeRoutines([work],at(17,17)).length,0);
 assert.equal(activeRoutines([work],at(19,12)).length,0);
 assert.equal(activeRoutines([night],at(18,23)).length,1);
 assert.equal(activeRoutines([night],at(19,1,59)).length,1);
 assert.equal(activeRoutines([night],at(19,2)).length,0);
 assert.throws(()=>validateRoutine({...work,days:[]}));
 assert.throws(()=>validateRoutine({...work,end:work.start}));
});
test('routine context is active-only, separately authorized, and not a claim of actual activity',()=>{
 const work=validateRoutine({title:'Работа',start:'10:00',end:'17:00',days:[1,2,3,4,5],share:true});
 const data={events:[],periods:[],routines:[work,{...work,title:'PRIVATE',share:false}]};
 const noon=new Date(2026,11,17,12);
 const context=calendarContext(data,{routine:true},'2026-12-17',noon);
 assert.match(context,/Работа/);assert.doesNotMatch(context,/PRIVATE/);
 assert.match(context,/не подтверждение/);
 assert.equal(calendarContext(data,{},'2026-12-17',noon),'');
 assert.equal(calendarContext(data,{routine:true},'2026-12-17',new Date(2026,11,17,19)),'');
 assert.equal(calendarContext({events:[],periods:[]},{routine:true},'2026-12-17',noon),'');
});

test('calendar includes upcoming Saturday, weekdays, relative dates and seven-day boundary',()=>{
 const e=(date,title,other={})=>({date,title,share:true,...other});
 const events=[e('2026-12-19','Appointment'),e('2026-12-24','Boundary'),e('2026-12-25','Beyond'),e('2026-12-16','Past'),e('2026-12-20','Private',{share:false}),e('2026-12-21','Done',{done:true})];
 const data={events,periods:[]};
 const s=calendarContext(data,{events:true},'2026-12-17');
 assert.match(s,/"date":"2026-12-19","weekday":"суббота","daysUntil":2,"time":null,"title":"Appointment"/);
 assert.match(s,/Boundary/);assert.doesNotMatch(s,/Beyond|Past|Private|Done/);
 assert.equal(upcomingEvents(events,'2026-12-17').length,2);
 assert.equal(calendarContext(data,{events:false},'2026-12-17'),'');
 assert.match(calendarContext({events:[],periods:[]},{events:true},'2026-12-17'),/нет разрешённых незавершённых событий/);
 assert.equal(upcomingEvents([e('2027-01-02','New year')],'2026-12-29').length,1);
 assert.equal(upcomingEvents(Array.from({length:35},(_,i)=>e('2026-12-18','Event '+i)),'2026-12-17').length,30);
});
test('a shared ending is optional and expires at local midnight',()=>{
 const work=validateRoutine({title:'Смена',days:[1],start:'09:30',end:'17:00',share:true});
 const data={routines:[work,{...work,title:'HIDDEN',share:false},{...work,title:'LATER',start:'21:00',end:'22:00'}]};
 const at=(h,m=0,d=7)=>new Date(2026,11,d,h,m);
 const flags={routine:true,ended:true};
 function context(now,opts=flags){return calendarContext(data,opts,'2026-12-07',now);}
 assert.equal(context(at(9,29)),'');
 assert.match(context(at(16,59)),/Сейчас по плану/);
 assert.doesNotMatch(context(at(16,59)),/уже закончилось/);
 for(const now of [at(17),at(19,50)]){
  const c=context(now);
  assert.match(c,/уже закончилось .*Смена.*2026-12-07 17:00/);
  assert.doesNotMatch(c,/Сейчас по плану|HIDDEN|LATER/);
  for(const opts of [{routine:false,ended:true},{routine:true,ended:false},{ended:true},{routine:true}])assert.equal(context(now,opts),'');
 }
 assert.match(context(at(21)),/Сейчас по плану .*LATER.*\nПо расписанию уже закончилось .*Смена/);
 assert.equal(context(at(0,0,8)),'');
});
test('overnight and split shifts use distinct dates and active status wins no implicit claims',()=>{
 const data={routines:[{title:'Ночь',days:[1,2],start:'22:00',end:'03:00',share:true}]};
 const at=(h,m=0)=>calendarContext(data,{routine:true,ended:true},'2026-12-08',new Date(2026,11,8,h,m));
 assert.match(at(2,59),/Сейчас по плану .*2026-12-07 22:00.*2026-12-08 03:00/);
 assert.doesNotMatch(at(2,59),/закончилось/);
 assert.match(at(3),/уже закончилось .*2026-12-07 22:00.*2026-12-08 03:00/);
 assert.match(at(22),/Сейчас по плану .*2026-12-08 22:00.*2026-12-09 03:00/);
});
