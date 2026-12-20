import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {refreshTheme} from '../modules/theme.js';
import {setChatAllowed} from '../modules/scope.js';

class Classes extends Set {
 contains(c){return this.has(c)}
 toggle(c,on){if(on)this.add(c);else this.delete(c)}
 remove(c){this.delete(c)}
}
class Element {
 classList=new Classes();
 style={getPropertyValue(){return ''},setProperty(){}};
 append(el){el.parentElement=this}
 after(el){el.parentElement=this.parentElement;el.previousElementSibling=this}
 remove(){this.parentElement=null}
 querySelector(){return null}
 querySelectorAll(){return []}
 addEventListener(){}
 removeEventListener(){}
}
const chat=new Element(),block=new Element(),bubble=new Element(),left=new Element(),right=new Element(),row=new Element(),clock=new Element();
const counter=new Element(),next=new Element(),stop=new Element();
stop.hidden=true;
const c={characterId:0,characters:[{avatar:'test'}],chatId:'test',saveSettingsDebounced(){},extensionSettings:{},
 chat:[{is_user:false,mes:'hi',send_date:Date.now()}]};
setChatAllowed(c,true);
const settings=c.extensionSettings.nocturne_suite;
let watch,frame,editing=false,user=false;
row.matches=()=>true;
row.getAttribute=name=>({is_user:String(user),is_system:'false',mesid:'0'})[name];
row.querySelector=s=>s.includes('noc-message-time')?(clock.parentElement===row?clock:null):s.includes('swipe_left')?left:s.includes('swipeRightBlock')?right:s.includes('mes_text')?bubble:block;
right.querySelector=s=>s.includes('swipe_right')?next:counter;
block.querySelector=s=>s.includes('noc-message-time')?(clock.parentElement===block?clock:null):bubble;
bubble.querySelector=()=>editing?{}:null;
block.append(bubble);chat.append(row);chat.lastElementChild=row;
chat.querySelectorAll=s=>s==='.mes[mesid]'?[row]:[];
globalThis.MutationObserver=class{constructor(fn){watch=fn}observe(){}};
globalThis.document={body:new Element(),querySelector:s=>s==='#chat'?chat:null,getElementById:s=>s==='mes_stop'?stop:null,createElement:()=>clock};
globalThis.SillyTavern={getContext:()=>c};
globalThis.requestAnimationFrame=fn=>{frame=fn;return 1};
globalThis.getComputedStyle=node=>({visibility:node.hidden?'hidden':'visible',display:'flex'});
function render(){refreshTheme();frame()}
const dock=()=>row.classList.contains('noc-swipe-docked');

test('timestamp shares a separate row with controls, with no geometry reads',()=>{
 render();assert.ok(dock());assert.equal(clock.parentElement,row);
 assert.match(clock.textContent,/^\d\d:\d\d$/);
 left.hidden=next.hidden=true;render();assert.ok(dock());
 counter.hidden=true;render();assert.ok(!dock());assert.equal(clock.parentElement,block);
 left.hidden=next.hidden=counter.hidden=false;
 settings.theme.cards.test={timestamps:false};render();assert.ok(dock());assert.equal(clock.parentElement,null);
 settings.theme.cards.test={timestamps:true,avatars:true};render();assert.equal(clock.parentElement,row);
 editing=true;render();assert.ok(!dock());editing=false;
 stop.hidden=false;render();assert.ok(!dock());stop.hidden=true;
 user=true;render();assert.ok(!dock());user=false;
 settings.paused=true;render();assert.ok(!dock());assert.equal(clock.parentElement,null);
 settings.paused=false;render();
});
test('a new outgoing message starts before the next layout frame, never on a swipe or history batch',()=>{
 const m=new Element();m.matches=()=>true;m.getAttribute=key=>key==='is_user'?'true':'false';chat.append(m);chat.lastElementChild=m;
 const notify=(target,...addedNodes)=>watch([{type:'childList',target,addedNodes}]);
 notify(chat,m);assert.ok(m.classList.contains('noc-arriving'));
 m.classList.remove('noc-arriving');notify(chat,m);notify(bubble,m);assert.ok(!m.classList.contains('noc-arriving'));
 const h=Object.assign(new Element(),{matches:m.matches,getAttribute:m.getAttribute});
 chat.append(h);chat.lastElementChild=h;notify(chat,m,h);assert.ok(!h.classList.contains('noc-arriving'));
});
test('footer uses independent grid tracks and respects reduced motion',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 for(const [selector,area] of [['mes_block','1/2/2/-1'],['swipe_left','2/3/3/4'],['swipeRightBlock','2/4/3/5'],['noc-message-time','2/2/3/3']]){
  assert.ok(css.split('}').some(rule=>rule.includes('noc-swipe-docked')&&rule.includes('>.'+selector+'{')&&rule.includes('grid-area:'+area)));
 }
 assert.ok(css.includes('@media (prefers-reduced-motion:no-preference)'));
 assert.doesNotMatch(css,/--noc-swipe-top|noc-in-right|noc-in-left/);
});
test('swiping preserves the host slide clock even with avatars hidden',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 const rule=selector=>css.split('}').find(x=>x.includes(selector+'{'));
 const hidden=rule('>.mesAvatarWrapper.slide');
 assert.match(hidden,/display:block!important;position:absolute!important/);
 assert.match(hidden,/visibility:hidden!important;pointer-events:none!important/);
 const clock=rule('#chat.noc-ios .mes>:is(.mesAvatarWrapper,.mes_block).slide');
 assert.match(clock,/animation-name:slide!important/);
 assert.match(clock,/animation-duration:var\(--noc-phase,1ms\)!important/);
 assert.match(clock,/transform:none!important/);
 assert.match(rule('.mes.last_mes[is_user="false"]:not(.noc-swipe-docked)>.mes_block>.noc-message-time'),/min-height:34px/);
});
test('only the chosen bubble moves, with bounded directional offsets on both legs',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 const motion=css.slice(css.indexOf('@media (prefers-reduced-motion:no-preference)'),css.indexOf('@keyframes noc-swipe-out'));
 for(const [zero,leg,offset,limit] of [['start','out','end',8],['end','in','start',12]]){
  const phase=motion.split('@container style(--slide-mes-x-'+zero+': 0px){')[1]?.split('}')[0];
  assert.ok(phase?.includes('--noc-turn:noc-swipe-'+leg));
  assert.ok(phase.includes('var(--slide-mes-x-duration,125ms)'));
  assert.ok(css.includes('clamp(-'+limit+'px,var(--slide-mes-x-'+offset+',0px),'+limit+'px)'));
 }
 assert.ok(motion.includes('.noc-ios-motion .mes[is_user="false"]'));
 assert.ok(motion.includes(':not(.mes:has(>.mes_block.slide)~.mes)>.mes_block.slide>.mes_text'));
 assert.doesNotMatch(motion,/swipeRightBlock|swipes-counter|noc-message-time/);
});
