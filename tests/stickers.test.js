import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,matchFile,splitMarkers,buildStickerPrompt,stickerPolicy,imageKind} from '../modules/sticker-core.js';
test('all catalog names resolve',()=>{assert.equal(CATALOG.length,24);assert.equal(new Set(CATALOG.map(x=>x.id)).size,24);for(const s of CATALOG)assert.equal(matchFile('Grumpy Crow '+s.name+'.gif'),s.id);assert.equal(matchFile('unrelated.gif'),null);assert.equal(matchFile('Grumpy_Crow__ question.gif'),'question');assert.equal(matchFile('Grumpy_Crow_That_It_.gif'),'that_it');});
test('markers render only for available assets',()=>{assert.deepEqual(splitMarkers('a [STICKER:happy] b',new Set(['happy'])),[{text:'a '},{id:'happy',marker:'[STICKER:happy]'},{text:' b'}]);assert.deepEqual(splitMarkers('[STICKER:happy]',new Set()),[{text:'[STICKER:happy]'}]);});
test('prompt limited to loaded assets',()=>{assert.equal(buildStickerPrompt(new Set()),'');assert.match(buildStickerPrompt(new Set(['happy'])),/\[STICKER:happy\]/);assert.doesNotMatch(buildStickerPrompt(new Set(['happy'])),/\[STICKER:angy\]/);});
test('image magic bytes',()=>{assert.equal(imageKind(Uint8Array.from([71,73,70,56,57,97])),'image/gif');assert.equal(imageKind(Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80])),'image/webp');assert.equal(imageKind(Uint8Array.from([137,80,78,71,13,10,26,10])),'image/png');assert.equal(imageKind(Uint8Array.from([60,104,116,109,108,62])),null);});

test('sticker cooldown follows selected chat history and permits explicit requests',()=>{
 const b=mes=>({is_user:false,mes}),u=mes=>({is_user:true,mes});
 const sticker=b('hi [STICKER:happy]'),plain=b('hello');
 assert.equal(stickerPolicy([sticker,u('как дела?')]).cooldown,true);
 assert.equal(stickerPolicy([sticker,plain,plain,plain]).cooldown,true);
 assert.equal(stickerPolicy([sticker,plain,plain,plain,plain]).cooldown,false);
 assert.equal(stickerPolicy([sticker,u('пришли мне стикер')]).explicit,true);
 assert.equal(stickerPolicy([sticker,u('пришли мне стикер')]).cooldown,false);
 assert.equal(stickerPolicy([sticker,u('не отправь стикер')]).cooldown,true);
 assert.equal(stickerPolicy([u('[STICKER:cuddle]')]).cooldown,false);
 assert.equal(stickerPolicy([u('отправь стикер'),sticker]).explicit,false);
 const policy=stickerPolicy([sticker,u('[STICKER:cuddle]')]);
 const prompt=buildStickerPrompt(new Set(['happy','cuddle']),policy);
 assert.match(prompt,/только текстом/);
 assert.match(prompt,/cuddle —/);
 assert.doesNotMatch(prompt,/\[STICKER:/);
 assert.match(buildStickerPrompt(new Set(['happy']),stickerPolicy([sticker,u('отправь мне стикер')])),/\[STICKER:happy\]/);
});
