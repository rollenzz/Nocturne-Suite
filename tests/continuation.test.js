import test from 'node:test';
import assert from 'node:assert/strict';
import {continuationPrompt,applyContinuation,CONTINUATION_KEY} from '../modules/continuation.js';
import {buildStickerPrompt} from '../modules/sticker-core.js';
const user={is_user:true,mes:'hello'},bot={is_user:false,mes:'hello'};
test('only normal generation after character receives follow-up instruction',()=>{
 assert.ok(continuationPrompt([user,bot],'normal'));
 assert.equal(continuationPrompt([bot,user],'normal'),'');
 for(const type of ['swipe','regenerate','quiet','continue'])assert.equal(continuationPrompt([bot],type),'');
});
test('scoped injection clears on next normal user message',()=>{
 const ctx={chat:[bot],mainApi:'openai',characterId:0,characters:[{avatar:'s.png'}],extensionSettings:{nocturne_suite:{time:{characters:['s.png']}}},extensionPrompts:{other:1},setExtensionPrompt(k,v){this.extensionPrompts[k]=v}};
 assert.equal(applyContinuation(ctx,'normal'),true);assert.ok(ctx.extensionPrompts[CONTINUATION_KEY]);
 ctx.chat.push(user);assert.equal(applyContinuation(ctx,'normal'),false);assert.deepEqual(ctx.extensionPrompts,{other:1});
});
test('sticker prompt requires final standalone line',()=>{assert.match(buildStickerPrompt(new Set(['happy'])),/с новой строки/);assert.match(buildStickerPrompt(new Set(['happy'])),/После маркера не пиши ничего/);});
