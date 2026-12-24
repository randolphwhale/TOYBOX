// The "New move" badge: every move of Lad's has its keys and its picture, so a new move cannot be added without them. And Shift with a mouse
// button is one picture, wherever keys are written: words for the drawn interface, page text, and only when the two are bound to those.
import assert from 'node:assert/strict';
import { MOVE_INFO } from '../../../src/play/player/moveset.js';
import { MOVE_KEYS, hasPicture } from '../../../src/ui/handheld/movePictures.js';
import { glyphSegs, glyphInfo, glyphText, shiftInfo } from '../../../src/input/glyphs.js';
import { keyWidth } from '../../../src/ui/handheld/style.js';
for (const m of Object.keys(MOVE_INFO)) { assert.ok(m in MOVE_KEYS, `${m}: MOVE_KEYS in src/ui/handheld/movePictures.js`); assert.ok(hasPicture(m) || /\+.*\+/.test(MOVE_KEYS[m]), `${m}: a picture in src/ui/handheld/movePictures.js (a row of presses may do without)`); }
const mouse = ['attack', 'spin', 'aim', 'cast'].find((a) => /^Mouse[02]$/.test(glyphInfo(a).code || '')); assert.ok(mouse && /^Shift/.test(glyphInfo('crouch').code), 'the standard keys');
const segs = glyphSegs(`{crouch}+{${mouse}} slide`); assert.equal(segs.length, 2); assert.ok(segs[0].key.shift && segs[0].key.kind === 'mouse'); assert.match(segs[0].key.label, /^Shift\+/); assert.ok(keyWidth(segs[0].key) > keyWidth(glyphInfo(mouse)));
assert.equal(glyphSegs(`{crouch} + {${mouse}}`).length, 3, 'one press after the other stays two pictures'); assert.equal(glyphSegs('{crouch}+{jump}').length, 3); assert.equal(shiftInfo('crouch', 'jump'), null);
assert.match(glyphText(`{crouch}+{${mouse}}`), /^<kbd[^>]*tb-key-shifted[^]*Shift\+[^]*<\/kbd>$/); assert.equal((glyphText('{crouch}+{jump}').match(/<kbd/g) || []).length, 2);
console.log('[movePictures] PASS:', Object.keys(MOVE_INFO).length, 'moves');
