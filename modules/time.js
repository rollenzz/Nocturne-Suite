const MIN = 60000;
const HOUR = 60 * MIN;
// This interval controls empty sends only. The history marker cutoff is independent.
export const REOPEN_MINUTES = 10;
export const DEFAULT_TIME = Object.freeze({ enabled: false, history: true, gapHours: 3, maxMarkers: 6, historyLimit: 60 });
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
        period: hour < 5 ? 'ночь' : hour < 12 ? 'утро' : hour < 18 ? 'день' : hour < 23 ? 'вечер' : 'ночь',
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
const stamp = ms => { const p = localParts(ms); return `${p.date} ${p.time} (${p.weekday})`; };
export function buildTimeContext(chat, { now = Date.now(), legacyParser, settings = DEFAULT_TIME } = {}) {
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
        followup = {
            reopen: gap >= REOPEN_MINUTES * MIN,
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
        lines.push(`С последней реплики пользователя до текущего момента: ${valid(lastUser) ? duration(now-lastUser.ms) : 'неизвестно'}\nНового пользовательского сообщения в конце истории нет.`);
    } else lines.push('Длительность паузы пользователя неизвестна.');
    if (valid(users[0])) lines.push(`Первое пользовательское сообщение в этом чате: ${localParts(users[0].ms).date}.`);
    if (valid(lastAssistant)) lines.push(`Последняя сохранённая реплика персонажа: ${stamp(lastAssistant.ms)}.`);
    if (followup) lines.push(`После последней реплики персонажа прошло ${followup.elapsed}`);
    if (latest?.m.is_user && valid(lastAssistant) && valid(lastUser) && lastAssistant.ms <= lastUser.ms) lines.push(`Между предыдущей репликой персонажа и текущим входящим сообщением: ${elapsed(lastAssistant,lastUser)}`);
    lines.push('Это справочные метки переписки, не сведения о занятиях, сне, местоположении или причинах молчания. Не делай выводов об этом по времени. Используй данные только по смыслу разговора; не упоминай время без повода.');
    lines.push('[/NOCTURNE TIME CONTEXT]');
    const markers = [];
    if (cfg.history) {
        const max = Math.min(12,Math.max(0,Number(cfg.maxMarkers)||0));
        const limit = Math.min(120,Math.max(2,Number(cfg.historyLimit)||60));
        const threshold = Math.max(1,Number(cfg.gapHours)||3)*HOUR;
        const start = Math.max(1,rows.length-limit);
        for(let j=rows.length-1;j>=start && markers.length<max;j--) {
            const a=rows[j-1], b=rows[j];
            if (!valid(a)||!valid(b)||b.ms<a.ms || (a.i===0 && !a.m.is_user)) continue;
            const gap=b.ms-a.ms, newDay=localParts(a.ms).date!==localParts(b.ms).date;
            if (!newDay && gap<threshold) continue;
            const depth=chat.length-b.i;
            const bp=localParts(b.ms);
            markers.push({depth,text:`[NOCTURNE TIME MARKER: далее переписка от ${bp.date}, ${bp.weekday}, ${bp.time}; пауза между соседними репликами ${duration(gap)}]`});
        }
    }
    return { current:lines.join('\n'), markers:markers.reverse(), followup };
}
