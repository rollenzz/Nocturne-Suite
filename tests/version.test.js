import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {VERSION} from '../modules/version.js';

test('Version is the same everywhere',()=>{
 for(const f of ['manifest.json','package.json'])assert.equal(JSON.parse(fs.readFileSync(new URL('../'+f,import.meta.url))).version,VERSION);
});
