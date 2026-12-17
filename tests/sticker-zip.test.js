import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATALOG,matchFile,imageKind} from '../modules/sticker-core.js';
import {readStickerZip} from '../modules/sticker-zip.js';
const archive=readFileSync(new URL('../Grumpy_Crow_.zip',import.meta.url));
const ids=CATALOG.map(x=>x.id);
test('all 24 original GIFs in bundled archive are valid',async()=>{
 const result=await readStickerZip(archive,matchFile,ids);
 assert.equal(result.size,24);
 for(const id of ids)assert.equal(imageKind(result.get(id)),'image/gif',id);
});
test('incomplete archive and missing sticker are rejected',async()=>{
 await assert.rejects(readStickerZip(archive.subarray(0,100),matchFile,ids));
 await assert.rejects(readStickerZip(archive,matchFile,[...ids,'missing']));
});
