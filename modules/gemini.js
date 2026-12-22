// Current instructions belong beside Main. Calendar summaries contain fixed vocabulary only.
// Positions in SillyTavern: IN_PROMPT=0, IN_CHAT=1, role SYSTEM=0.
const blocks = [
    ['time_current', 'TIME CONTEXT', 'время'],
    ['calendar', 'CALENDAR CONTEXT', 'календарь'],
    ['music', 'MUSIC', 'музыка'],
    ['stickers', 'STICKERS', 'стикеры'],
];
const routes = {makersuite:'Google AI Studio', vertexai:'Vertex AI', openrouter:'OpenRouter', custom:'Совместимый API'};
const flash = model => typeof model==='string' && /gemini[^\s/]*flash/i.test(model);
const direct = source => ['makersuite','vertexai'].includes(source);
const ordinary = type => ['normal','swipe','regenerate','continue'].includes(type || 'normal');

export function placeCurrentBlocks(ctx, type, history=[]) {
    if (ctx.mainApi !== 'openai' || !ordinary(type)) return;
    const cfg = ctx.chatCompletionSettings;
    const source = cfg?.chat_completion_source;
    if (!Object.hasOwn(routes, source)) return;
    const model = ctx.getChatCompletionModel?.() || cfg[{
        makersuite:'google_model',vertexai:'vertexai_model',openrouter:'openrouter_model',custom:'custom_model',
    }[source]];
    if (!flash(model)) return;
    const main = cfg.prompts?.find(p=>p.identifier==='main');
    const order = cfg.prompt_order?.find(g=>Number(g.character_id)===100001)?.order;
    // With no relative system Main, ST may drop relative extensions.
    if (main && (main.injection_position===1 || main.role!=='system' ||
        (main.injection_trigger?.length && !main.injection_trigger.includes(type||'normal')))) return;
    if (order && !order.some(p=>p.identifier==='main' && p.enabled)) return;

    for (const [suffix,tag] of blocks) {
        const key = 'nocturne_suite_'+suffix;
        const p = ctx.extensionPrompts?.[key];
        if (!p || p.position!==1 || p.depth!==0 || p.role!==0 || p.scan || p.filter ||
            !p.value?.startsWith('[NOCTURNE '+tag+' ')) continue;
        // Never promote external track metadata or user-supplied calendar titles into system instructions.
        const hasData = (suffix==='music' && p.value.includes('[NOCTURNE MUSICBRAINZ')) ||
                        (suffix==='calendar' && p.value.includes('"title":'));
        if (hasData) {
            // Keep dynamic records at chat level. On ordinary turns put them BEFORE the
            // incoming message. Leave continuations alone: their user turn is appended later.
            if (history.length>1 && history.at(-1)?.is_user===true) ctx.setExtensionPrompt(key,p.value,1,1,false,0);
        } else {
            ctx.setExtensionPrompt(key,p.value,0,0,false,0);
        }
    }
}

function asText(m) {
    if (typeof m?.content==='string') return m.content;
    if (!Array.isArray(m?.content)) return '';
    return m.content.filter(p=>p?.type==='text' && typeof p.text==='string').map(p=>p.text).join('\n');
}
const virtual = s => /^\s*\[NOCTURNE:(FOLLOWUP|RESWIPE|REOPEN|REACTION)\]/.test(s);
const hasCore = s => /Что тебе самому хочется ей сейчас сказать\?/i.test(s);
const hasExample = s => s.includes('вымышленный образец ритма переписки');

// The report contains fixed labels and aggregate lengths only. Do not retain messages,
// arbitrary preset names, endpoint strings, profile text, attachments or credentials.
export function describeRequest(messages, meta=null) {
    if (!Array.isArray(messages) || !messages.length) return 'Нет разбивки сообщений.';
    const texts = messages.map(asText);
    const last = messages.findLastIndex(m=>m?.role==='user');
    if (last<0) return 'Нет отдельной реплики пользователя.';
    const first = messages.findIndex(m=>m?.role!=='system');
    const labels = ['В начале','В истории','В последней реплике','После неё','Перед репликой'];
    const buckets = labels.map(()=>[]);
    for (const [i,s] of texts.entries()) {
        const bucket = i<first?0:i===last-1 && messages[i]?.role==='system'?4:i<last?1:i===last?2:3;
        for (const [,tag,name] of blocks) {
            const count = s.split('[NOCTURNE '+tag+' ').length-1;
            if (count) buckets[bucket].push(name+(count>1?' ×'+count:''));
        }
    }
    const lines = [];
    if (meta) {
        const src = meta.chat_completion_source;
        lines.push((Object.hasOwn(routes,src)?routes[src]:'Другой маршрут')+' · '+(flash(meta.model)?'Gemini Flash':'другая модель'));
        if (direct(src)) lines.push('Системный режим '+(meta.use_sysprompt?'включён':'выключен'));
        if (meta.custom_prompt_post_processing) lines.push('Настроена дополнительная обработка на сервере.');
    }
    const exampleAt = texts.findIndex(hasExample);
    let sampleTurns=0;
    for(let i=exampleAt+1;exampleAt>=0 && i<last && i<=exampleAt+14;i++){
        if(messages[i]?.role!==((i-exampleAt)%2?'user':'assistant'))break;
        sampleTurns++;
    }
    lines.push('Core Lab '+(texts.some(hasCore)?'обнаружен':'не распознан')+' · образец AB '+(exampleAt>=0?sampleTurns+'/14 по ролям':'не найден'));
    const roleNames={user:'вы',assistant:'бот',system:'система'};
    lines.push('Конец · '+messages.slice(-5).map(m=>Object.hasOwn(roleNames,m?.role)?roleNames[m.role]:'…').join(' → '));
    lines.push((texts[last].trimStart().startsWith('[NOCTURNE:REACTION]')?'Ответ на реакцию':texts[last].trimStart().startsWith('[NOCTURNE:REOPEN]')?'После паузы':virtual(texts[last])?'Продолжение':'Входящая реплика')+' · '+texts[last].length+' симв.');
    const tail = messages.slice(last+1);
    const n = tail.filter(m=>m?.role==='system').length;
    const size = texts.slice(last+1).reduce((a,s)=>a+s.length,0);
    lines.push(tail.length?'После неё · '+tail.length+' (системных '+n+') · '+size+' симв.':'После неё блоков нет.');
    if (texts[last-1]?.includes('[NOCTURNE TIME MARKER:')||texts[last-1]?.includes('Дата переписки · ')) lines.push('Перед репликой есть метка времени.');
    const work=texts.some((t,i)=>messages[i]?.role==='system'&&t.includes('По графику собеседницы рабочее время уже закончилось в '));
    const ended=texts.some(t=>t.includes('[NOCTURNE CALENDAR CONTEXT')&&t.includes('По расписанию уже закончилось ['));
    if(work)lines.push('График · конец рабочего дня передан в системном блоке.');
    else if(ended)lines.push('В графике учтены завершённые интервалы.');
    else lines.push('График · завершённые интервалы в этой сборке не обнаружены.');
    for (const [i,list] of buckets.entries()) {
        if (list.length) lines.push(labels[i]+' — '+list.join(', '));
    }
    if (!buckets.some(b=>b.length)) lines.push('Текущие блоки Nocturne не обнаружены.');
    if (tail.length && n===tail.length && meta && direct(meta.chat_completion_source) && !meta.custom_prompt_post_processing)
        lines.push('При стандартном преобразовании Google этот хвост может присоединиться к реплике.');
    return lines.join('\n');
}

// Use the current chat's last assistant message only, never fall back to another chat or
// a neighbouring message. ST keeps one snapshot per message slot, not one per swipe.
export function savedReport(chat, items) {
    if (!Array.isArray(chat) || !Array.isArray(items)) return null;
    const i = chat.findLastIndex(m=>m?.is_user===false && !m.is_system);
    if (i<1) return null;
    const a = items.find(row=>Number(row?.mesId)===i && row.main_api==='openai');
    if (!Array.isArray(a?.rawPrompt)) return null;
    const lastUser = a.rawPrompt.findLast(m=>m?.role==='user');
    const text = asText(lastUser);
    const prev = chat.slice(0,i).findLast(m=>!m?.is_system);
    if (!prev || !text || (virtual(text) ? prev.is_user!==false :
        !prev.is_user || !prev.mes?.trim() || !text.includes(prev.mes.trim()))) return null;
    return describeRequest(a.rawPrompt);
}
export function liveReport(data) {
    if (!ordinary(data?.type) || !flash(data?.model)) return '';
    return describeRequest(data.messages, data);
}
