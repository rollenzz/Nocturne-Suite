import test from 'node:test';
import assert from 'node:assert/strict';
import {longRun} from '../modules/rhythm.js';

const her=mes=>({is_user:true,mes});
const his=mes=>({is_user:false,mes});
const long='Первый отклик.\n\nЗабота.\n\nКак впечатления?';

test('two developed replies in a row ask for a short one', () => {
 const chat=[her('а'),his(long),her('б'),his(long),her('мы смотрим кино')];
 assert.equal(longRun(chat,5,chat[4]),true);
});
test('a short reply or a long incoming message leaves the length free', () => {
 const chat=[her('а'),his(long),her('б'),his('Спи, котенок.'),her('ок')];
 assert.equal(longRun(chat,5,chat[4]),false);
 const told=[his(long),his(long),her('слово '.repeat(30))];
 assert.equal(longRun(told,3,told[2]),false);
});
