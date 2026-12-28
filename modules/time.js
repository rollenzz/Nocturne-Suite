import {sameBody} from './variation.js';
const MIN = 60000;
const MORNING_START = 5;
const HOUR = 60 * MIN;
// This interval controls empty sends only. The history marker cutoff is independent.
export const REOPEN_MINUTES = 10;
export const DEFAULT_TIME = Object.freeze({ enabled: true, history: true, gapHours: 3, maxMarkers: 6, historyLimit: 60 });
const pad = n => String(n).padStart(2, '0');
export function parseTimestamp(value, legacyParser) {
    if (value === null || value === undefined || value === '') return null;
    let result = NaN;
    if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) result = Number(value);
    else if (value instanceof Date) result = value.getTime();
    else if (typeof value === 'string') {
        if (/^\d{4}-\d{2}-\d{2}T/.test(value)) result = Date.parse(value);
        else if (legacyParser) {
            try { const m = legacyParser(value); if (m?.isValid?.()) result = m.valueOf(); } catch { /* missing timestamp */ }
        }
    }
    return Number.isFinite(result) && result > 0 && result <= 8.64e15 ? result : null;
}
export function localParts(ms) {
    const d = new Date(ms);
    const hour = d.getHours();
    const offset = -d.getTimezoneOffset();
    return {
        date: `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,
        time: `${pad(hour)}:${pad(d.getMinutes())}`,
        weekday: ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'][d.getDay()],
        period: hour < MORNING_START ? 'ночь' : hour < 12 ? 'утро' : hour < 18 ? 'день' : hour < 23 ? 'вечер' : 'ночь',
        offset: `UTC${offset < 0 ? '−' : '+'}${pad(Math.floor(Math.abs(offset)/60))}:${pad(Math.abs(offset)%60)}`,
    };
}
export function duration(ms) {
    if (!Number.isFinite(ms) || ms < 0) return 'неизвестно';
    const minutes = Math.floor(ms / MIN);
    if (minutes < 1) return 'менее минуты';
    const d = Math.floor(minutes / 1440), h = Math.floor(minutes % 1440 / 60), m = minutes % 60;
    return [d && `${d} дн.`, h && `${h} ч.`, m && `${m} мин.`].filter(Boolean).join(' ');
}
// These m-labels exist only on matched rows in the submitted request.
// Keep same-day context precise even if no day boundary was crossed.
export function recentTiming(refs,legacyParser,now=Date.now()){
 const current=localParts(now);
 const times=[];
 for(const {m,label,i} of refs.slice(0,6)){
  if(i===0&&!m.is_user)continue;
  const ms=parseTimestamp(m.send_date,legacyParser);
  if(ms===null||ms>now||now-ms>24*HOUR)continue;
  const p=localParts(ms);
  const when=(p.date===current.date?'':p.date+' ')+p.time;
  times.push(label+' '+when+(now-ms>=10*MIN?' ('+duration(now-ms)+' назад)':''));
 }
 return times.length?'Время отправки, сейчас '+current.time+' ('+current.period+'). '+times.reverse().join(' · '):'';
}
const stamp = ms => { const p = localParts(ms); return `${p.date} ${p.time} (${p.weekday})`; };
// Index by local civil date, not elapsed 24-hour periods. UTC arithmetic here
// operates on the date components only, including across DST and year boundaries.
function day(ms) {
    const d = new Date(ms);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}
const isoDay = n => new Date(n * 86400000).toISOString().slice(0,10);
const relation = (n,today) => ['сегодня','вчера','позавчера'][today-n] || ((today-n)<=4 ? (today-n)+' дня назад' : (today-n)<=20 ? (today-n)+' дней назад' : 'раньше');
const relatives = new Map([['позавчера',-2],['вчера',-1],['сегодня',0],['завтра',1],['послезавтра',2]]);
const wordRE = /(?<![\p{L}\p{N}_])(позавчера|вчера|сегодня|послезавтра|завтра)(?![\p{L}\p{N}_])/giu;
// A possible plan only warrants a timestamp. Never classify it as a fact.
const planRE = /(?:^|[^\p{L}])(?:планирую|собираюсь|намечен[оыа]?|назначен[оыа]?|предстоит|предстоят|во второй половине дня|к вечеру|на вечер|после обеда|у меня (?:через |в \d|на \d|с утра |пара ))/u;
function chronology(rows, length, now, cfg) {
    const today=day(now), result=[];
    const gapLimit=Math.min(120,Math.max(2,Number(cfg.historyLimit)||60));
    const maxGaps=Math.min(12,Math.max(0,Number(cfg.maxMarkers)||0));
    const threshold=Math.max(1,Number(cfg.gapHours)||3)*HOUR;
    const valid=x=>x && x.ms!==null && x.ms<=now && !(x.i===0&&!x.m.is_user);
    let boundaries=0,anchors=0,plans=0,gaps=0;
    for(let j=rows.length-1;j>=0;j--){
        const a=rows[j-1], b=rows[j], depth=length-b.i;
        if(depth>10000)break;
        if(!valid(b)||valid(a)&&a.ms>b.ms)continue;
        const n=day(b.ms),prev=valid(a)?day(a.ms):null;
        const change=prev!==null && n!==prev;
        const gap=prev!==null ? b.ms-a.ms : 0;
        const boundary=change && boundaries<12;
        const pause=!change && j>=rows.length-gapLimit && gap>=threshold && gaps<maxGaps;
        // Read only the chosen variant. Only fixed keys can enter a marker.
        const text=n<today&&(anchors<16||plans<6)?String(b.m.mes??'').toLowerCase().split('</think>').at(-1):'';
        const terms=new Set(text.match(wordRE)||[]);
        const anchor=terms.size>0 && anchors<16;
        const plan=!anchor && plans<6 && planRE.test(text);
        if(!boundary&&!pause&&!anchor&&!plan)continue;
        if(plan)plans++;
        if(boundary)boundaries++;
        if(pause)gaps++;
        if(anchor)anchors++;
        const p=localParts(b.ms);
        const parts=[];
        if(boundary)parts.push('смена дня с '+isoDay(prev)+' ('+relation(prev,today)+')');
        parts.push('далее '+p.date+' ('+relation(n,today)+'), '+p.weekday+' '+p.time);
        if(boundary||pause)parts.push('пауза '+duration(gap));
        if(anchor || (plan && terms.size)){
            const who=b.m.is_user?'пользователя':'персонажа';
            const refs=[...terms].map(word=>'«'+word+'» = '+isoDay(n+relatives.get(word)));
            parts.push('в следующей реплике '+who+' '+refs.join(', '));
        }
        // The detailed preview stays local. Only a fixed-vocabulary calendar goes to the model.
        const flags=[];
        if(/(?:^|[^\p{L}])встреч(?:а|у|е|и|ах|ами|ам)?(?!\p{L})/u.test(text))flags.push('встречи');
        if(/(?:^|[^\p{L}])(?:работ[аыеу]|офис[ае]?|отч[её]ты?)(?!\p{L})/u.test(text))flags.push('работа');
        const mention=flags.length?(b.m.is_user?'она упоминала ':'он упоминал ')+flags.join(', '):'';
        result.push({depth,text:parts.join(' · '),day:p.date,relative:relation(n,today),mention,
            refs:[...terms].map(word=>'«'+word+'» = '+isoDay(n+relatives.get(word)))});
    }
    return result.reverse();
}

export function buildTimeContext(chat, { now = Date.now(), legacyParser, reacted = false, settings = DEFAULT_TIME } = {}) {
    const p = localParts(now);
    const cfg = {...DEFAULT_TIME, ...settings};
    const rows = chat.map((m,i) => ({m,i,ms:parseTimestamp(m?.send_date,legacyParser)}))
        .filter(x => x.m && !x.m.is_system && typeof x.m.is_user === 'boolean');
    const users = rows.filter(x => x.m.is_user);
    const latest = rows.at(-1);
    const lastUser = users.at(-1);
    const lastAssistant = rows.filter(x => !x.m.is_user && (x.i !== 0 || users.some(u=>u.i<x.i))).at(-1);
    const valid = x => x && x.ms !== null && x.ms <= now;
    const elapsed = (a,b) => valid(a) && valid(b) && b.ms >= a.ms ? duration(b.ms-a.ms) : 'неизвестно';
    // coreChat has already excluded a replaced swipe/regeneration target.
    // A greeting, a future timestamp or an out-of-order clock cannot establish a pause.
    let followup = null;
    if (latest && latest === lastAssistant && lastUser && valid(latest) &&
        (lastUser.ms === null || lastUser.ms <= latest.ms)) {
        const gap = now - latest.ms;
        const userGap = valid(lastUser) ? now - lastUser.ms : null;
        // Local civil time, even on dates with a UTC offset change.
        const morning = new Date(now);
        morning.setHours(MORNING_START,0,0,0);
        if(morning.getTime()>now)morning.setDate(morning.getDate()-1);
        const longGap = Math.max(1, Number(cfg.gapHours) || 3) * HOUR;
        followup = {
            // A new conversation can start on the same calendar date.
            // Use the last delivered turn, not the age of her last text alone.
            freshSession: valid(lastUser) && gap >= longGap && latest.ms < morning.getTime(),
            reopen: gap >= REOPEN_MINUTES * MIN,
            // «Пропала» считается от её сообщения и тем же порогом, что долгий перерыв в истории.
            away: userGap !== null && userGap >= longGap,
            elapsed: duration(gap),
            sinceUser: userGap === null ? null : duration(userGap),
            staleUser: userGap !== null && userGap >= REOPEN_MINUTES * MIN,
        };
    }
    const lines = [
        '[NOCTURNE TIME CONTEXT — служебные данные]',
        `Сейчас у пользователя: ${p.date}, ${p.weekday}, ${p.time}, ${p.period} (${p.offset}).`,
        `Предыдущее пользовательское сообщение: ${valid(lastUser) ? stamp(lastUser.ms) : 'нет достоверной метки'}.`,
    ];
    if (latest?.m.is_user) {
        const prevUser = users.at(-2);
        lines[2] = `Текущее входящее сообщение: ${valid(lastUser) ? stamp(lastUser.ms) : 'нет достоверной метки'}.`;
        lines.push(`Интервал от предыдущего сообщения пользователя до текущего: ${prevUser ? elapsed(prevUser,lastUser) : 'нет предыдущего сообщения в этом чате'}`);
    } else if (lastUser) {
        if(reacted)lines.push('После последнего сообщения персонажа получена реакция собеседницы. Время её последнего текста относится только к тексту.');
        else lines.push(`С последней реплики пользователя до текущего момента: ${valid(lastUser) ? duration(now-lastUser.ms) : 'неизвестно'}\nНового пользовательского сообщения в конце истории нет.`);
    } else lines.push('Длительность паузы пользователя неизвестна.');
    if (valid(users[0])) lines.push(`Первое пользовательское сообщение в этом чате: ${localParts(users[0].ms).date}.`);
    if (valid(lastAssistant)) lines.push(`Последняя сохранённая реплика персонажа: ${stamp(lastAssistant.ms)}.`);
    if (followup) lines.push(`После последней реплики персонажа прошло ${followup.elapsed}`);
    if (latest?.m.is_user && valid(lastAssistant) && valid(lastUser) && lastAssistant.ms <= lastUser.ms) lines.push(`Между предыдущей репликой персонажа и текущим входящим сообщением: ${elapsed(lastAssistant,lastUser)}`);
    const today=day(now);
    lines.push(`Сегодня = ${p.date}, вчера = ${isoDay(today-1)}, позавчера = ${isoDay(today-2)}, завтра = ${isoDay(today+1)}.`);
    const markers = cfg.history ? chronology(rows,chat.length,now,cfg) : [];
    const days=new Map();
    for(const m of markers){
        if(m.day===p.date)continue;
        if(!days.has(m.day))days.set(m.day,{relative:m.relative,items:new Set()});
        const entry=days.get(m.day);
        if(m.mention)entry.items.add(m.mention);
        for(const ref of m.refs)entry.items.add(ref);
    }
    const dates=[];
    for(const [date,{relative,items}] of days){
        if(items.size)dates.push(date+' ('+relative+') — '+[...items].join(', '));
    }
    if(dates.length)lines.push('В прежних сообщениях относительные даты считаются от дня отправки. '+dates.join('. ')+'.');
    lines.push('Прошлый план не становится делом сегодняшнего дня и не подтверждает, что оно состоялось. Различай, кто о чьих делах говорит. «Сейчас» в истории относится к минуте отправки. Отдельно учитывай, когда произошло описанное событие. Давнее действие или самочувствие могло измениться. Время и пауза не говорят о её занятиях, местонахождении или желании закончить разговор. Для предложения лечь спать нужен актуальный повод с её стороны — она сама хочет отдохнуть, просит или вы так договорились. Твой прошлый совет таким поводом не служит. Оставь календарные сведения за кадром, если она о них не спрашивает.');
    lines.push('[/NOCTURNE TIME CONTEXT]');
    return { current:lines.join('\n'), markers, followup };
}

// Match actual submitted history after trimming. Fixed dates and interface
// tags only in the system role, no chat excerpts or rejected alternatives.
const messageText=r=>typeof r.content==='string'?r.content:
 Array.isArray(r.content)?r.content.filter(x=>x.type==='text').map(x=>x.text).join(' '):'';
const plain=s=>String(s||'').replace(/^\s*\[m\d+\]\s*/,'').replace(/^[\s\S]*?<\/think>/i,'')
 .replace(/^\s*<think>/i,'').replace(/\s+/gu,' ').trim();
function prefixDate(r,label){
 if(typeof r.content==='string')return {...r,content:label+r.content};
 const first=r.content.findIndex(x=>x.type==='text');
 return {...r,content:r.content.map((x,i)=>i===first?{...x,text:label+x.text}:x)};
}
export function attachDays(ctx,data,now=Date.now()){
 if(!['normal','swipe','regenerate'].includes(data?.type)||data.json_schema||!Array.isArray(data.messages))return;
 const chat=ctx.chat||[],rows=data.messages.slice();
 const first=rows.findIndex(r=>r.role!=='system');
 if(first<0||rows.some(r=>r.role==='system'&&messageText(r).includes('[NOC:DAYS]')))return;
 const end=chat.length-(data.type==='swipe'?1:0);
 const today=day(now),links=[];
 let cursor=end-1;
 // Work backwards by role and text, never by depth alone.
 for(let j=rows.length-1;j>=first&&cursor>=0&&links.length<600;j--){
  const r=rows[j];
  if(!['assistant','user'].includes(r.role)||r.name?.startsWith('example_')||r.tool_calls)continue;
  const text=plain(messageText(r));
  if(!text||/^\[NOCTURNE:/.test(text))continue;
  for(let i=cursor;i>=Math.max(0,cursor-12);i--){
   const m=chat[i];
   if(!m||m.is_system||m.is_user!==(r.role==='user'))continue;
   const body=plain(m.mes);
   if(!body||!sameBody(text,body))continue;
   cursor=i-1;
   const ms=parseTimestamp(m.send_date,ctx.timestampToMoment);
   if(ms!==null&&ms<=now&&!(i===0&&!m.is_user))links.push({j,n:day(ms),i,terms:body.toLowerCase().match(wordRE)||[]});
   break;
  }
 }
 if(!links.some(x=>x.n<today))return;
 const days=new Map();
 let previous,run=0;
 for(const {j,i,n,terms} of links.reverse()){
  if(i===end-1||j===rows.length-1)continue;
  if(!days.has(n))days.set(n,{tag:'[d'+(days.size+1)+']',terms:new Set()});
  const d=days.get(n);
  for(const term of terms)d.terms.add(term);
  if(previous!==n||run>=16||(n<today&&terms.length)){
   rows[j]=prefixDate(rows[j],d.tag+' ');run=0;
  }
  previous=n;run++;
 }
 if(!days.size)return;
 const lines=['[NOC:DAYS] В размеченной истории [dN] задаёт дату отправки до следующей метки. Последнюю реплику датируй отдельно по сводке времени. Не выводи коды. Сегодня '+isoDay(today)+'.'];
 for(const [n,{tag,terms}] of days){
  const refs=n<today?[...terms].map(t=>t+'='+isoDay(n+relatives.get(t))):[];
  lines.push(tag+' '+isoDay(n)+' ('+relation(n,today)+')'+(refs.length?' · '+refs.join(', '):''));
 }
 lines.push('Отличай первое обсуждение от позднего упоминания. Дата сообщения не доказывает дату события. Если точного дня в истории нет, обойдись без датировки.');
 rows.splice(first,0,{role:'system',content:lines.join('\n')});
 data.messages=rows;
 return days.size;
}
