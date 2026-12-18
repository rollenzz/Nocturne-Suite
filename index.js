import {suiteActive,chatIdentity,scopeRevision,filterMemoryLore} from './modules/scope.js';
import {initMusic,applyMusic,clearMusic} from './modules/music.js';
import {armReasoningProbe,cancelReasoningProbe} from './modules/reasoning-probe.js';
import {initTheme,refreshTheme} from './modules/theme.js';
import {applyContinuation,clearContinuation,beginContinuation,finalizeContinuation,verifyContinuation,followupDiagnostic} from './modules/continuation.js';
import {applyStickers,clearStickers} from './modules/stickers.js';
import {applyCalendar,clearCalendar} from './modules/calendar.js';
import { DEFAULT_TIME, buildTimeContext } from './modules/time.js';
const KEY='nocturne_suite';
const PREFIX='nocturne_suite_time_';
const CURRENT=PREFIX+'current';
const PANEL='nocturne-suite-settings';
const ALLOWED=new Set(['normal','regenerate','swipe']);
const context=()=>globalThis.SillyTavern.getContext();
const defaults=()=>({time:{...DEFAULT_TIME,characters:[]}});
function settings(ctx=context()) {
    const root=ctx.extensionSettings;
    if (!root[KEY] || typeof root[KEY]!=='object') root[KEY]=defaults();
    const s=root[KEY];
    s.time={...DEFAULT_TIME,characters:[],...s.time};
    if(!Array.isArray(s.time.characters)) s.time.characters=[];
    return s.time;
}
function character(ctx) {
    if(ctx.groupId || ctx.characterId === undefined || ctx.characterId === null) return null;
    const c=ctx.characters?.[ctx.characterId];
    return c?.avatar ? c : null;
}
function active(ctx) {
    if(!suiteActive(ctx))return false;
    const s=settings(ctx), c=character(ctx);
    return s.enabled===true && c && s.characters.includes(c.avatar) && ctx.mainApi==='openai';
}
export function clearTime(ctx=context()) {
    for(const key of Object.keys(ctx.extensionPrompts||{})) {
        if(key.startsWith(PREFIX)) delete ctx.extensionPrompts[key];
    }
}
function build(ctx,chat) {return buildTimeContext(chat,{settings:settings(ctx),legacyParser:ctx.timestampToMoment});}
function applyTime(ctx,chat,type) {
    clearTime(ctx);
    if(!active(ctx)||!ALLOWED.has(type||'normal')||!Array.isArray(chat)) return;
    const data=build(ctx,chat);
    ctx.setExtensionPrompt(CURRENT,data.current,1,0,false,0);
    for(const m of data.markers) ctx.setExtensionPrompt(PREFIX+'depth_'+m.depth,m.text,1,m.depth,false,0);
    updatePreview(data,'Последняя фактическая инъекция (до сборки API-запроса)');
}
function clearSuite(ctx=context()){clearTime(ctx);clearCalendar(ctx);clearStickers(ctx);clearMusic(ctx);clearContinuation(ctx);}
globalThis.nocturneSuiteGenerationInterceptor=async function(chat, _contextSize, _abort, type) {
    const ctx=context(),id=chatIdentity(ctx),rev=scopeRevision();
    const valid=()=>suiteActive(context())&&chatIdentity(context())===id&&scopeRevision()===rev;
    if(!valid()){clearSuite(ctx);return;}
    try { applyTime(ctx,chat,type); }
    catch(e) { clearTime(ctx); console.warn('[Nocturne] Time Awareness skipped:',e); }
    try { applyCalendar(ctx,type); } catch(e) {clearCalendar(ctx);console.warn('[Nocturne] Calendar skipped:',e);}
    try { await applyStickers(ctx,type,chat); } catch(e) {clearStickers(ctx);console.warn('[Nocturne] Stickers skipped:',e);}
    if(!valid()){clearSuite(context());return;}
    try { await applyMusic(ctx,type,chat); } catch(e) {clearMusic(ctx);console.warn('[Nocturne] Music skipped:',e);}
    if(!valid()){clearSuite(context());return;}
    try { applyContinuation(ctx,type,chat); } catch(e) {clearContinuation(ctx);console.warn('[Nocturne] Follow-up skipped:',e);}
};
function updatePreview(data,caption) {
    const el=document.getElementById(PANEL);
    if(!el)return;
    el.querySelector('[data-noc="preview-title"]').textContent=caption;
    el.querySelector('[data-noc="preview"]').textContent=data?data.current+'\n\n'+data.markers.map(m=>`Depth ${m.depth}: ${m.text}`).join('\n'):'Нет активной инъекции.';
}
function updateFollowupStatus(){const el=document.querySelector('[data-noc="followup-status"]');if(el)el.textContent=followupDiagnostic();}
function refreshPanel() {
    updateFollowupStatus();
    const el=document.getElementById(PANEL); if(!el)return;
    const ctx=context(), s=settings(ctx), c=character(ctx);
    el.querySelector('[data-noc="enabled"]').checked=s.enabled;
    el.querySelector('[data-noc="history"]').checked=s.history;
    const bind=el.querySelector('[data-noc="bind"]');
    bind.disabled=!c; bind.checked=!!c&&s.characters.includes(c.avatar);
    el.querySelector('[data-noc="character"]').textContent=c?`Карточка: ${c.name || ctx.name2 || c.avatar}`:'Открой личный чат персонажа.';
    el.querySelector('[data-noc="status"]').textContent=active(ctx)?'Активен в этом чате (Chat Completion).':'Неактивен в этом чате.';
}
function mount() {
    if(document.getElementById(PANEL))return;
    const parent=document.querySelector('#extensions_settings2')||document.querySelector('#extensions_settings');
    if(!parent){console.warn('[Nocturne] Extensions settings panel unavailable');return;}
    const el=document.createElement('div'); el.id=PANEL;
    el.innerHTML=`<div class="inline-drawer"><div class="inline-drawer-toggle inline-drawer-header"><b>Nocturne Suite · 0.7.0-beta.2</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content">
    <h4>Time Awareness</h4><label class="checkbox_label"><input type="checkbox" data-noc="enabled"> Включить временной контекст</label>
    <div data-noc="character"></div><label class="checkbox_label"><input type="checkbox" data-noc="bind"> Передавать время для этой карточки в разрешённых чатах</label>
    <label class="checkbox_label"><input type="checkbox" data-noc="history"> Разметка смены дней и пауз от 3 часов</label>
    <small data-noc="status"></small><h4>Продолжение переписки</h4><small data-noc="followup-status" role="status"></small><div><button type="button" class="menu_button" data-noc="check">Проверить контекст без API</button></div>
    <details><summary data-noc="preview-title">Диагностика</summary><pre data-noc="preview" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:280px;overflow:auto">Нет активной инъекции.</pre></details>
    <details data-noc="reasoning-probe"><summary>Диагностика DeepSeek</summary><small>Одноразово читает копию ответа текущего запроса Tavern. Не сохраняет и не отправляет данные дополнительно. Включай перед новым свайпом; streaming должен быть выключен.</small><button type="button" class="menu_button" data-noc="probe-start">Проверить следующий ответ DeepSeek</button><button type="button" class="menu_button" data-noc="probe-cancel">Очистить / отменить</button><pre data-noc="probe-result" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto">Нет проверки.</pre></details><small>Время берётся с устройства и из меток чата. Проверка продолжения показывает данные до преобразования на сервере Таверны.</small></div></div>`;
    parent.append(el);
    for(const k of ['enabled','history','bind']) el.querySelector(`[data-noc="${k}"]`).addEventListener('change',e=>{
        const ctx=context(),s=settings(ctx),c=character(ctx);
        if(k==='bind'&&c) s.characters=e.target.checked?[...new Set([...s.characters,c.avatar])]:s.characters.filter(a=>a!==c.avatar);
        else if(k!=='bind')s[k]=e.target.checked;
        ctx.saveSettingsDebounced();clearTime(ctx);refreshPanel();refreshTheme(true);updatePreview(null,'Диагностика');
    });
    el.querySelector('[data-noc="check"]').addEventListener('click',()=>{
        const ctx=context();
        const chat=(ctx.chat||[]).filter(m=>!m.is_system);
        updatePreview(active(ctx)?build(ctx,chat):null,'Предпросмотр (без API; не фактический запрос)');
        el.querySelector('details').open=true;
    });
    const report=t=>{el.querySelector('[data-noc="probe-result"]').textContent=t;};
    el.querySelector('[data-noc="probe-start"]').onclick=()=>{
        const c=context(),id=character(c)?.avatar,chatId=c.chatId??c.getCurrentChatId?.();
        if(!id||!suiteActive(c)){report('Включи Nocturne в этом личном чате.');return;}
        armReasoningProbe(report,()=>{const live=context();return suiteActive(live)&&character(live)?.avatar===id&&(live.chatId??live.getCurrentChatId?.())===chatId;});
    };
    el.querySelector('[data-noc="probe-cancel"]').onclick=()=>{cancelReasoningProbe();report('Нет проверки.');};
    refreshPanel();
}
function init(){
    const ctx=context();settings(ctx);mount();initTheme();initMusic();
    const on=(name,fn)=>{if(ctx.eventTypes[name])ctx.eventSource.on(ctx.eventTypes[name],fn);};
    on('WORLDINFO_ENTRIES_LOADED',groups=>filterMemoryLore(context(),groups));
    window.addEventListener('nocturne:scope-changed',()=>{clearSuite();cancelReasoningProbe();const p=document.querySelector('[data-noc="probe-result"]');if(p)p.textContent='Нет проверки.';refreshPanel();updatePreview(null,'Диагностика');});
    on('GENERATION_STARTED',(type,options,dryRun)=>{clearTime();clearCalendar();clearStickers();clearMusic();if(!dryRun)beginContinuation(context(),type,options,false,document.querySelector('#send_textarea')?.value??'');updateFollowupStatus();});
    on('GENERATE_AFTER_DATA',(data,dryRun)=>{if(suiteActive(context()))finalizeContinuation(context(),data,dryRun);updateFollowupStatus();});
    on('CHAT_COMPLETION_SETTINGS_READY',data=>{if(suiteActive(context()))verifyContinuation(context(),data);updateFollowupStatus();});
    on('GENERATION_ENDED',()=>{clearTime();clearCalendar();clearStickers();clearMusic();clearContinuation(context(),'ended');updateFollowupStatus();});
    on('GENERATION_STOPPED',()=>{clearTime();clearCalendar();clearStickers();clearMusic();clearContinuation(context(),'stopped');updateFollowupStatus();});
    on('CHAT_CHANGED',()=>{cancelReasoningProbe();const p=document.querySelector('[data-noc="probe-result"]');if(p)p.textContent='Нет проверки.';clearTime();clearCalendar();clearStickers();clearMusic();clearContinuation(context());refreshPanel();updatePreview(null,'Диагностика');});
    for(const event of ['MAIN_API_CHANGED','CHATCOMPLETION_SOURCE_CHANGED'])on(event,()=>{clearSuite();refreshPanel();updatePreview(null,'Диагностика');});
    on('APP_READY',()=>{mount();refreshPanel();});
    const mountMemory=()=>{if(document.querySelector('#nocturne-suite-settings .inline-drawer-content'))import('./modules/memory.js').then(m=>m.initMemory()).catch(e=>console.warn('[Nocturne] Memory module not loaded:',e));};
    mountMemory();on('APP_READY',mountMemory);
    console.info('[Nocturne] Suite 0.7.0-beta.2 loaded');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
