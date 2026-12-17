import test from 'node:test';
import assert from 'node:assert/strict';
import {suiteActive,setChatAllowed,setGlobalEnabled,filterMemoryLore,scopeRevision} from '../modules/scope.js';
const context=()=>({characterId:0,characters:[{avatar:'s.png'},{avatar:'other.png'}],chatId:'messenger',extensionSettings:{nocturne_suite:{time:{characters:['s.png']},memory:{books:{'s.png':'Personal','other.png':'OtherMemory'}}}},saveSettingsDebounced(){}});
test('permission is per chat, including chats using the same card',()=>{
 const c=context();assert.equal(suiteActive(c),false);
 setChatAllowed(c,true);assert.equal(suiteActive(c),true);
 c.chatId='roleplay';assert.equal(suiteActive(c),false);
 c.chatId='messenger';assert.equal(suiteActive(c),true);
 c.characterId=1;assert.equal(suiteActive(c),false);
 c.characterId=0;c.groupId='group';assert.equal(suiteActive(c),false);
});
test('global pause preserves permissions and invalidates scope',()=>{
 const c=context();setChatAllowed(c,true);const rev=scopeRevision();
 setGlobalEnabled(c,false);assert.equal(suiteActive(c),false);assert.notEqual(scopeRevision(),rev);
 setGlobalEnabled(c,true);assert.equal(suiteActive(c),true);
});
test('Nocturne lore is excluded in roleplay and while paused, ordinary lore remains',()=>{
 const c=context();setChatAllowed(c,true);
 const lore=()=>({globalLore:[{world:'Personal'},{world:'Global RP'}],characterLore:[{world:'Personal',nocturne:{chatId:'messenger'}},{world:'OtherMemory'},{world:'Canon'}],chatLore:[{world:'Roleplay lore'}],personaLore:[{world:'Persona'}]});
 c.chatId='roleplay';let l=lore();filterMemoryLore(c,l);
 assert.deepEqual(l,{globalLore:[{world:'Global RP'}],characterLore:[{world:'Canon'}],chatLore:[{world:'Roleplay lore'}],personaLore:[{world:'Persona'}]});
 c.chatId='messenger';l=lore();filterMemoryLore(c,l);assert.equal(l.characterLore.some(x=>x.world==='Personal'),true);assert.equal(l.characterLore.some(x=>x.world==='OtherMemory'),false);
 setGlobalEnabled(c,false);l=lore();filterMemoryLore(c,l);assert.equal(l.globalLore.some(x=>x.world==='Personal'),false);assert.equal(l.characterLore.some(x=>x.world==='Personal'),false);
});
