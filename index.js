import {initPhotoDelivery,clearPhotoTurn,preparePhoto,finishPhoto} from './modules/photos.js';
import {applyFormat} from './modules/rhythm.js';
import {applyPresence} from './modules/presence.js';
import {initChess,staleChessComment} from './modules/chess.js';
import {initMessenger,startDelivery} from './modules/messenger.js';
import {feedback,prepareMessenger,finishMessenger} from './modules/messenger-core.js';
import {finishTurn,prepareTurn,trackDayTags,cancelTurn,trackContext,contextLine,rhythmStatus,release} from './modules/turn.js';
import {protectFlash,showPrefix} from './modules/flash-prefix.js';
import {placeCurrentBlocks} from './modules/gemini.js';
import {suiteActive,chatIdentity,scopeRevision,filterMemoryLore} from './modules/scope.js';
import {initMusic,applyMusic,clearMusic} from './modules/music.js';
import {initTheme,refreshTheme} from './modules/theme.js';
import {applyContinuation,clearContinuation,beginContinuation,finalizeContinuation,verifyContinuation,verifiedOpener} from './modules/continuation.js';
import {applyStickers,clearStickers} from './modules/stickers.js';
import {applyCalendar,clearCalendar,scheduleState} from './modules/calendar.js';
import { DEFAULT_TIME, REOPEN_MINUTES, buildTimeContext, attachDays, localParts } from './modules/time.js';
import {VERSION} from './modules/version.js';
const KEY='nocturne_suite';
const PREFIX='nocturne_suite_time_';
const CURRENT=PREFIX+'current';
const PANEL='nocturne-suite-settings';
const ALLOWED=new Set(['normal','regenerate','swipe']);
const context=()=>globalThis.SillyTavern.getContext();
function settings(ctx=context()){
    return {...DEFAULT_TIME,...ctx.extensionSettings[KEY]?.time,enabled:true,history:true};
}
function character(ctx) {
    if(ctx.groupId || ctx.characterId === undefined || ctx.characterId === null) return null;
    const c=ctx.characters?.[ctx.characterId];
    return c?.avatar ? c : null;
}
function active(ctx) {
    return suiteActive(ctx)&&!!character(ctx)&&ctx.mainApi==='openai';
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
    refreshPanel();
    return data.followup;
}
function clearSuite(ctx=context()){clearPhotoTurn();cancelTurn();clearTime(ctx);clearCalendar(ctx);clearStickers(ctx);clearMusic(ctx);clearContinuation(ctx);}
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
    try { applyContinuation(ctx,type,chat,timing && active(ctx) ? timing : null); } catch(e) {clearContinuation(ctx);console.warn('[Nocturne] Follow-up skipped:',e);}
};
function refreshPanel() {
    const el=document.getElementById(PANEL);if(!el)return;
    const c=context(),on=active(c),now=new Date();
    showPrefix(c,el);
    el.querySelector('[data-noc="status"]').textContent=on?'Время устройства · '+localParts(+now).offset:'Включи Nocturne в личном чате с Chat Completion.';
    el.querySelector('[data-noc="days"]').hidden=!on;
    const receipt=el.querySelector('[data-noc="receipt"]');
    const line=on?contextLine(c):'';
    el.querySelector('[data-noc="rhythm"]').textContent=on?rhythmStatus(c):'';
    receipt.textContent=on?'Nocturne '+release+' · '+(line||'Нет данных для текущей реплики'):'';
    if(!on)return;
    for(const n of [0,1,2]){
        const d=new Date(now);d.setDate(d.getDate()-n);
        el.querySelector('[data-day="'+n+'"]').textContent=d.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long'});
    }
    el.querySelector('[data-noc="schedule"]').textContent=scheduleState(c,now).status;
}
function mount() {
    if(document.getElementById(PANEL))return;
    const parent=document.querySelector('#extensions_settings2')||document.querySelector('#extensions_settings');
    if(!parent){console.warn('[Nocturne] Extensions settings panel unavailable');return;}
    const el=document.createElement('div'); el.id=PANEL;
    el.innerHTML=`<div class="inline-drawer"><div class="inline-drawer-toggle inline-drawer-header"><b>Nocturne Suite · ${VERSION}</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content">
    <div data-noc="prefix-warning" hidden><span style="display:block;font-size:.95em;line-height:1.45"></span>
    <button type="button" class="menu_button" style="width:100%" >Очистить только &lt;think&gt;</button></div>
    <h3>Время переписки</h3><small data-noc="status"></small>
    <div data-noc="days"><div class="noc-days">
      <div>Сегодня <b data-day="0"></b></div>
      <div>Вчера <b data-day="1"></b></div>
      <div>Позавчера <b data-day="2"></b></div>
    </div><small data-noc="schedule"></small>
    <div class="noc-rhythm"><b>Ритм по смыслу</b><span data-noc="rhythm" role="status"></span></div>
    <small data-noc="receipt" style="display:block;margin-top:.35rem"></small>
    <h3>Пустая отправка</h3><p>До ${REOPEN_MINUTES} минут собеседник может дописать мысль. После паузы он может начать новую тему. Если разговор ещё волнует его, настроение сохранится.</p>
    <small>Реакция на сообщение тоже считается откликом.</small></div></div></div>`;
    parent.append(el);
    window.addEventListener('nocturne:clock',refreshPanel);
    refreshPanel();
}
function init(){
    const ctx=context();mount();initTheme();initMusic();
    const on=(name,fn)=>{if(ctx.eventTypes[name])ctx.eventSource.on(ctx.eventTypes[name],fn);};
    initMessenger(on);
    on('WORLDINFO_ENTRIES_LOADED',groups=>filterMemoryLore(context(),groups));
    window.addEventListener('nocturne:scope-changed',()=>{clearSuite();refreshPanel();});
    on('GENERATION_STARTED',(type,options,dryRun)=>{if(!dryRun){cancelTurn();clearPhotoTurn();}clearTime();clearCalendar();clearStickers();clearMusic();if(!dryRun)beginContinuation(context(),type,options,false,document.querySelector('#send_textarea')?.value??'');});
    on('GENERATE_AFTER_DATA',(data,dryRun)=>{if(suiteActive(context()))finalizeContinuation(context(),data,dryRun);});
    on('CHAT_COMPLETION_SETTINGS_READY',data=>{
        if(!suiteActive(context()))return;
        // Каждый шаг отдельно: ошибка в одном не отменяет остальные.
        const step=(name,fn)=>{try{fn();return true;}catch(e){console.warn('[Nocturne] '+name+' skipped:',e);return false;}};
        step('Think prefix',()=>protectFlash(context(),data));
        step('Turn',()=>prepareTurn(context(),data));
        let opened=false;
        const report={};
        step('Follow-up check',()=>{opened=verifyContinuation(context(),data,report)&&verifiedOpener();});
        // Inspect the original input before quote prefixes and calendar labels.
        const noted=step('Presence',()=>{if(!report.state)applyPresence(context(),data,Date.now(),report);});
        step('Turn format',()=>{
            if(opened){report.state='opener';if(opened!=='open')report.format=opened;return;}
            if(!noted||!report.match||report.match==='service')return;
            const c=context(),end=c.chat.length-(data.type==='swipe'?1:0);
            const tail=data.messages.findLast(r=>r.role==='user'||r.role==='assistant');
            const kind=applyFormat(c,data,c.chat[end-1],tail,report.match);
            if(kind)report.format=kind;
        });
        step('Reactions',()=>{report.near=prepareMessenger(context(),data,Date.now(),opened);});
        step('Prefix panel',()=>showPrefix(context(),document.getElementById(PANEL)));
        step('Photo',()=>preparePhoto(context(),data,report));
        step('Day tags',()=>{if(active(context()))trackDayTags(attachDays(context(),data));});
        step('Receipt',()=>trackContext(context(),noted?report:null));
    });
    on('MESSAGE_RECEIVED',(i,type)=>{
        try{finishTurn(context(),i,type);}catch{console.warn('[Nocturne] Reply format check skipped.');}
    });
    on('MESSAGE_RECEIVED',(i,type)=>{
        try{void finishPhoto(context,i,type);}catch{console.warn('[Nocturne] Photo skipped.');}
        try{const c=context();if(finishMessenger(c,i,type))startDelivery(c.chat[i]);}catch{console.warn('[Nocturne] Messenger skipped.');}
    });
    initChess(on);
    on('GENERATION_ENDED',()=>{clearTime();clearCalendar();clearStickers();clearMusic();clearContinuation(context(),'ended');});
    on('GENERATION_STOPPED',()=>{clearPhotoTurn();cancelTurn();clearTime();clearCalendar();clearStickers();clearMusic();clearContinuation(context(),'stopped');});
    for(const event of ['CHAT_CHANGED','MAIN_API_CHANGED','CHATCOMPLETION_SOURCE_CHANGED'])on(event,()=>{clearSuite();refreshPanel();});
    initPhotoDelivery(on,context);
    for(const event of ['MESSAGE_SWIPED','MESSAGE_RECEIVED','MESSAGE_DELETED','MESSAGE_SENT'])on(event,()=>refreshPanel());
    on('APP_READY',()=>{mount();refreshPanel();});
    const syncPrefix=()=>showPrefix(context(),document.getElementById(PANEL));
    on('CONNECTION_PROFILE_LOADED',syncPrefix);
    on('CONNECTION_PROFILE_UPDATED',syncPrefix);
    on('SETTINGS_UPDATED',syncPrefix);
    on('OAI_PRESET_CHANGED_AFTER',refreshPanel);
    document.addEventListener('input',e=>{if(e.target?.id==='start_reply_with')syncPrefix();});
    const mountMemory=()=>{if(document.querySelector('#nocturne-suite-settings .inline-drawer-content'))import('./modules/memory.js').then(m=>m.initMemory()).catch(e=>console.warn('[Nocturne] Memory module not loaded:',e));};
    mountMemory();on('APP_READY',mountMemory);
    console.info('[Nocturne] Suite '+VERSION+' loaded');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
