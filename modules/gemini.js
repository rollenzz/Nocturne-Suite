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
