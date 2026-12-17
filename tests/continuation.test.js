import test from 'node:test';
import assert from 'node:assert/strict';
import {beginContinuation,applyContinuation,finalizeContinuation,verifyContinuation,clearContinuation,continuationPrompt,REQUEST,followupDiagnostic} from '../modules/continuation.js';
import {buildStickerPrompt} from '../modules/sticker-core.js';
const user={is_user:true,mes:'hello'},bot={is_user:false,mes:'hello'};
const context=()=>({chat:[user,bot],chatId:'one',mainApi:'openai',characterId:0,characters:[{avatar:'s.png'}],extensionSettings:{nocturne_suite:{time:{characters:['s.png']}}},extensionPrompts:{other:1}});
test('normal empty send appends exactly one final user-role message without changing history',()=>{
 const ctx=context(),history=JSON.stringify(ctx.chat);
 assert.equal(beginContinuation(ctx,'normal',{},false,''),true);
 assert.equal(applyContinuation(ctx,'normal',[...ctx.chat]),true);
 const data={prompt:[{role:'assistant',content:'hello'}]};
 assert.equal(finalizeContinuation(ctx,data),true);
 assert.deepEqual(data.prompt.at(-1),{role:'user',content:REQUEST});
 assert.equal(finalizeContinuation(ctx,data),false);
 assert.equal(data.prompt.length,2);
 assert.equal(verifyContinuation(ctx,{messages:data.prompt}),true);
 assert.equal(JSON.stringify(ctx.chat),history);
 assert.deepEqual(ctx.extensionPrompts,{other:1});
 clearContinuation(ctx);
});
test('other generation types, dry runs, automatic requests and nonempty input do not arm',()=>{
 const ctx=context();
 for(const type of ['swipe','regenerate','quiet','continue','impersonate'])assert.equal(beginContinuation(ctx,type),false);
 assert.equal(beginContinuation(ctx,'normal',{},true,''),false);
 assert.equal(beginContinuation(ctx,'normal',{automatic_trigger:true}),false);
 assert.equal(beginContinuation(ctx,'normal',{},false,'actual text'),false);
});
test('a newly sent user message and chat switch invalidate the job',()=>{
 const ctx=context();
 assert.equal(beginContinuation(ctx,'normal'),true);
 ctx.chat.push(user);
 assert.equal(applyContinuation(ctx,'normal',ctx.chat),false);
 ctx.chat.pop();
 assert.equal(beginContinuation(ctx,'normal'),true);
 assert.equal(applyContinuation(ctx,'normal',ctx.chat),true);
 ctx.chatId='two';
 assert.equal(finalizeContinuation(ctx,{prompt:[]}),false);
});
test('preview does not consume job, unbound character is excluded, mismatch is diagnosed',()=>{
 const ctx=context();
 beginContinuation(ctx,'normal');applyContinuation(ctx,'normal',ctx.chat);
 assert.equal(finalizeContinuation(ctx,{prompt:[]},true),false);
 assert.equal(finalizeContinuation(ctx,{prompt:[]}),true);
 assert.equal(verifyContinuation(ctx,{messages:[{role:'assistant'}]}),false);
 assert.match(followupDiagnostic(),/не подтверждён/);
 ctx.characters[0].avatar='other.png';
 assert.equal(beginContinuation(ctx,'normal'),false);
});
test('no continuation after a user turn or a system message',()=>{
 assert.equal(continuationPrompt([bot,user],'normal'),'');
 assert.equal(continuationPrompt([bot,{...bot,is_system:true}],'normal'),'');
});
test('sticker prompt requires final standalone line',()=>{assert.match(buildStickerPrompt(new Set(['happy'])),/с новой строки/);assert.match(buildStickerPrompt(new Set(['happy'])),/После маркера не пиши ничего/);});
