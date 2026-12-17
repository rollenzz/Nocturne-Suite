import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,matchFile,splitMarkers,buildStickerPrompt,imageKind} from '../modules/sticker-core.js';
test('all catalog names resolve',()=>{assert.equal(CATALOG.length,25);assert.equal(new Set(CATALOG.map(x=>x.id)).size,25);for(const s of CATALOG)assert.equal(matchFile('Grumpy Crow '+s.name+'.gif'),s.id);assert.equal(matchFile('unrelated.gif'),null);});
test('markers render only for available assets',()=>{assert.deepEqual(splitMarkers('a [STICKER:happy] b',new Set(['happy'])),[{text:'a '},{id:'happy',marker:'[STICKER:happy]'},{text:' b'}]);assert.deepEqual(splitMarkers('[STICKER:happy]',new Set()),[{text:'[STICKER:happy]'}]);});
test('prompt limited to loaded assets',()=>{assert.equal(buildStickerPrompt(new Set()),'');assert.match(buildStickerPrompt(new Set(['happy'])),/\[STICKER:happy\]/);assert.doesNotMatch(buildStickerPrompt(new Set(['happy'])),/\[STICKER:angy\]/);});
test('image magic bytes',()=>{assert.equal(imageKind(Uint8Array.from([71,73,70,56,57,97])),'image/gif');assert.equal(imageKind(Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80])),'image/webp');assert.equal(imageKind(Uint8Array.from([137,80,78,71,13,10,26,10])),'image/png');assert.equal(imageKind(Uint8Array.from([60,104,116,109,108,62])),null);});
