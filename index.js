import {initChess,staleChessComment} from './modules/chess.js';
import {initMessenger} from './modules/messenger.js';
import {feedback,prepareMessenger,finishMessenger} from './modules/messenger-core.js';
import {finishTurn,prepareTurn,cancelTurn} from './modules/turn.js';
import {protectFlash,showPrefix} from './modules/flash-prefix.js';
import {placeCurrentBlocks,liveReport,savedReport} from './modules/gemini.js';
import {suiteActive,chatIdentity,scopeRevision,filterMemoryLore} from './modules/scope.js';
import {initMusic,applyMusic,clearMusic} from './modules/music.js';
import {armReasoningProbe,cancelReasoningProbe} from './modules/reasoning-probe.js';
import {initTheme,refreshTheme} from './modules/theme.js';
import {applyContinuation,clearContinuation,beginContinuation,finalizeContinuation,verifyContinuation,followupDiagnostic} from './modules/continuation.js';
import {applyStickers,clearStickers} from './modules/stickers.js';
import {applyCalendar,clearCalendar,scheduleState} from './modules/calendar.js';
import { DEFAULT_TIME, REOPEN_MINUTES, buildTimeContext } from './modules/time.js';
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
function build(ctx,chat,type) {
    const end=ctx.chat.length-(type==='swipe'?1:0);
    const reacted=chat.at(-1)?.is_user===false&&!!feedback(ctx,end);
    return buildTimeContext(chat,{settings:settings(ctx),legacyParser:ctx.timestampToMoment,reacted});
}
function applyTime(ctx,chat,type) {
    clearTime(ctx);
    if(!active(ctx)||!ALLOWED.has(type||'normal')||!Array.isArray(chat)) return;
    const data=build(ctx,chat,type);
    ctx.setExtensionPrompt(CURRENT,data.current,0,0,false,0);
    updatePreview(data,'Последняя фактическая инъекция (до сборки API-запроса)');
    return data.followup;
}
function clearSuite(ctx=context()){cancelTurn();clearTime(ctx);clearCalendar(ctx);clearStickers(ctx);clearMusic(ctx);clearContinuation(ctx);}
globalThis.nocturneSuiteGenerationInterceptor=async function(chat, _contextSize, _abort, type) {
    const ctx=context(),id=chatIdentity(ctx),rev=scopeRevision();
    const valid=()=>suiteActive(context())&&chatIdentity(context())===id&&scopeRevision()===rev;
    if(staleChessComment()){_abort(true);return;}
    if(!valid()){clearSuite(ctx);return;}
    let timing=null;
    try { timing=applyTime(ctx,chat,type); }
    catch(e) { clearTime(ctx); console.warn('[Nocturne] Time Awareness skipped:',e); }
    try { applyCalendar(ctx,type); } catch(e) {clearCalendar(ctx);console.warn('[Nocturne] Calendar skipped:',e);}
    try { await applyStickers(ctx,type,chat); } catch(e) {clearStickers(ctx);console.warn('[Nocturne] Stickers skipped:',e);}
    if(!valid()){clearSuite(context());return;}
    try { await applyMusic(ctx,type,chat); } catch(e) {clearMusic(ctx);console.warn('[Nocturne] Music skipped:',e);}
    if(!valid()){clearSuite(context());return;}
    if(staleChessComment()){_abort(true);return;}
    try { placeCurrentBlocks(context(),type,chat); }
    catch { console.warn('[Nocturne] Keeping default prompt positions.'); }
    try { applyContinuation(ctx,type,chat,timing && active(ctx) ? timing : null,active(ctx)); } catch(e) {clearContinuation(ctx);console.warn('[Nocturne] Follow-up skipped:',e);}
};
let reportRevision=0,lastClient=null;
function showRequest(text=''){
    if(!text)lastClient=null;
    reportRevision++;
    const el=document.querySelector('[data-noc="request-output"]');
    if(el){el.textContent=text;el.hidden=!text;}
}
async function inspectSaved(){
    const ctx=context(),id=chatIdentity(ctx),rev=scopeRevision();
    if(!id||!suiteActive(ctx))return showRequest('Открой личный чат с активным Nocturne.');
    if(lastClient?.id===id&&lastClient.rev===rev){
        return showRequest('Настройки сейчас · '+scheduleState(ctx).status+'\n'+lastClient.report);
    }
    showRequest('Читаю последнюю разбивку…');
    const ticket=reportRevision;
    const valid=()=>ticket===reportRevision && rev===scopeRevision() && suiteActive(context()) && chatIdentity(context())===id;
    try{
        const {itemizedPrompts}=await import('../../../itemized-prompts.js');
        if(!valid())return;
        const summary=savedReport(context().chat,itemizedPrompts);
        showRequest('Настройки сейчас · '+scheduleState(context()).status+'\n'+(summary?'Сохранённая сборка · до конвертации\n'+summary:'Нет совпадающей разбивки последнего ответа. Здесь появится разбор следующего обычного запроса Gemini Flash.'));
    }catch{if(valid())showRequest('Настройки сейчас · '+scheduleState(context()).status+'\nСохранённая разбивка недоступна. Новый запрос Gemini Flash будет разобран автоматически.');}
}
function updatePreview(data,caption) {
    const el=document.getElementById(PANEL);
    if(!el)return;
    el.querySelector('[data-noc="preview-title"]').textContent=caption;
    el.querySelector('[data-noc="preview"]').textContent='График · '+scheduleState(context()).status+'\n\n'+(data?.current||'Временной контекст выключен.');
}
function updateFollowupStatus(){const el=document.querySelector('[data-noc="followup-status"]');if(el)el.textContent=followupDiagnostic();}
function refreshPanel() {
    updateFollowupStatus();
    const el=document.getElementById(PANEL); if(!el)return;
    showPrefix(context(),el);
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
    el.innerHTML=`<div class="inline-drawer"><div class="inline-drawer-toggle inline-drawer-header"><b>Nocturne Suite · 0.10.4</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content">
    <h4>Gemini Flash</h4>
    <div data-noc="prefix-warning" hidden><span style="display:block;font-size:.95em;line-height:1.45"></span>
    <button type="button" class="menu_button" style="width:100%" >Очистить только &lt;think&gt;</button></div>
    <button type="button" class="menu_button" data-noc="request-check" style="width:100%;margin:5px 0">Разобрать последний запрос</button>
    <div data-noc="request-output" role="status" hidden style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55;padding:10px 0;font-size:.92em"></div>
    <small>Без вызова модели. Видны роли, размеры и расположение блоков на стороне Tavern. До перезагрузки видна последняя проверенная отправка. В сохранённой разбивке Tavern один снимок на все свайпы сообщения.</small>
    <h4>Time Awareness</h4><label class="checkbox_label"><input type="checkbox" data-noc="enabled"> Включить временной контекст</label>
    <div data-noc="character"></div><label class="checkbox_label"><input type="checkbox" data-noc="bind"> Передавать время для этой карточки в разрешённых чатах</label>
    <label class="checkbox_label"><input type="checkbox" data-noc="history"> Учитывать даты прошлых сообщений</label>
    <small data-noc="status"></small><h4>Продолжение переписки</h4><small>Если время включено, через ${REOPEN_MINUTES} минут после реплики персонажа пустая отправка просит его написать первым после паузы. До этого он может дописать вдогонку. С Evening 2.2 у нового разговора может быть общий замысел на два ответа, до 30 минут.</small><br><small data-noc="followup-status" role="status"></small><div><button type="button" class="menu_button" data-noc="check">Проверить контекст без API</button></div>
    <details><summary data-noc="preview-title">Диагностика</summary><pre data-noc="preview" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:280px;overflow:auto">Нет активной инъекции.</pre></details>
    <details data-noc="reasoning-probe"><summary>Диагностика DeepSeek</summary><small>Одноразово читает копию ответа текущего запроса Tavern. Не сохраняет и не отправляет данные дополнительно. Включай перед новым свайпом; streaming должен быть выключен.</small><button type="button" class="menu_button" data-noc="probe-start">Проверить следующий ответ DeepSeek</button><button type="button" class="menu_button" data-noc="probe-cancel">Очистить / отменить</button><pre data-noc="probe-result" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto">Нет проверки.</pre></details><small>Время берётся с устройства и из меток чата. Проверка продолжения показывает данные до преобразования на сервере Таверны.</small></div></div>`;
    parent.append(el);
    el.querySelector('[data-noc="request-check"]').onclick=inspectSaved;
    for(const k of ['enabled','history','bind']) el.querySelector(`[data-noc="${k}"]`).addEventListener('change',e=>{
        const ctx=context(),s=settings(ctx),c=character(ctx);
        if(k==='bind'&&c) s.characters=e.target.checked?[...new Set([...s.characters,c.avatar])]:s.characters.filter(a=>a!==c.avatar);
        else if(k!=='bind')s[k]=e.target.checked;
        ctx.saveSettingsDebounced();clearTime(ctx);if(!active(ctx))clearContinuation(ctx);refreshPanel();refreshTheme(true);updatePreview(null,'Диагностика');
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
    initMessenger(on);
    on('WORLDINFO_ENTRIES_LOADED',groups=>filterMemoryLore(context(),groups));
    window.addEventListener('nocturne:scope-changed',()=>{showRequest();clearSuite();cancelReasoningProbe();const p=document.querySelector('[data-noc="probe-result"]');if(p)p.textContent='Нет проверки.';refreshPanel();updatePreview(null,'Диагностика');});
    on('GENERATION_STARTED',(type,options,dryRun)=>{if(!dryRun){cancelTurn();lastClient=null;}clearTime();clearCalendar();clearStickers();clearMusic();if(!dryRun)beginContinuation(context(),type,options,false,document.querySelector('#send_textarea')?.value??'');updateFollowupStatus();});
    on('GENERATE_AFTER_DATA',(data,dryRun)=>{if(suiteActive(context()))finalizeContinuation(context(),data,dryRun);updateFollowupStatus();});
    on('CHAT_COMPLETION_SETTINGS_READY',data=>{
        if(!suiteActive(context()))return;
        try{
            const prefix=protectFlash(context(),data);
            prepareTurn(context(),data);
            verifyContinuation(context(),data);
            prepareMessenger(context(),data);
            updateFollowupStatus();
            showPrefix(context(),document.getElementById(PANEL));
            const report=liveReport(data);
            if(report){
                lastClient={id:chatIdentity(context()),rev:scopeRevision(),report:['Последний клиентский запрос · до конвертации',prefix,report].filter(Boolean).join('\n')};
                showRequest(lastClient.report);
            }
        }catch{showRequest('Разбор недоступен.');}
    });
    on('MESSAGE_RECEIVED',(i,type)=>{
        try{finishTurn(context(),i,type);}catch{console.warn('[Nocturne] Reply format check skipped.');}
    });
    on('MESSAGE_RECEIVED',(i,type)=>{
        try{finishMessenger(context(),i,type);}catch{console.warn('[Nocturne] Messenger skipped.');}
    });
    initChess(on);
    on('GENERATION_ENDED',()=>{clearTime();clearCalendar();clearStickers();clearMusic();clearContinuation(context(),'ended');updateFollowupStatus();});
    on('GENERATION_STOPPED',()=>{cancelTurn();clearTime();clearCalendar();clearStickers();clearMusic();clearContinuation(context(),'stopped');updateFollowupStatus();});
    on('CHAT_CHANGED',()=>{cancelTurn();showRequest();cancelReasoningProbe();const p=document.querySelector('[data-noc="probe-result"]');if(p)p.textContent='Нет проверки.';clearTime();clearCalendar();clearStickers();clearMusic();clearContinuation(context());refreshPanel();updatePreview(null,'Диагностика');});
    for(const event of ['MAIN_API_CHANGED','CHATCOMPLETION_SOURCE_CHANGED'])on(event,()=>{showRequest();clearSuite();refreshPanel();updatePreview(null,'Диагностика');});
    on('APP_READY',()=>{mount();refreshPanel();});
    const syncPrefix=()=>showPrefix(context(),document.getElementById(PANEL));
    on('CONNECTION_PROFILE_LOADED',syncPrefix);
    on('CONNECTION_PROFILE_UPDATED',syncPrefix);
    on('SETTINGS_UPDATED',syncPrefix);
    document.addEventListener('input',e=>{if(e.target?.id==='start_reply_with')syncPrefix();});
    const mountMemory=()=>{if(document.querySelector('#nocturne-suite-settings .inline-drawer-content'))import('./modules/memory.js').then(m=>m.initMemory()).catch(e=>console.warn('[Nocturne] Memory module not loaded:',e));};
    mountMemory();on('APP_READY',mountMemory);
    console.info('[Nocturne] Suite 0.10.4 loaded');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
