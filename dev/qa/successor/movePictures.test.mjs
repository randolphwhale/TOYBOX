// The "New move" badge: every move of Lad's has its keys and its picture, in the red and the dark only, and every
// screen that names moves takes them from the one set (w, 2026-12-24), so a new move cannot be added without them. And Shift with a mouse
// button is one picture, wherever keys are written: words for the drawn interface, page text, and only when the two are bound to those.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOVE_INFO, FOLLOW_FROM, FOLLOW_NEXT, JUMPS } from '../../../src/play/player/moveset.js';
import { MOVE_KEYS, RED, DARK, hasPicture, movePicture } from '../../../src/ui/handheld/movePictures.js';
import { glyphSegs, glyphInfo, glyphText, shiftInfo } from '../../../src/input/glyphs.js';
import { keyWidth } from '../../../src/ui/handheld/style.js';
for (const m of Object.keys(MOVE_INFO)) assert.ok(m in MOVE_KEYS, `${m}: MOVE_KEYS in src/ui/handheld/movePictures.js`);
// a stand-in for the canvas that notes every colour used and that something is drawn; a gradient, a shadow or see-through paint would be a third colour
const used = new Set(), bad = []; let strokes = 0, state = {};
const g = new Proxy({}, { get: (_, k) => (k in state ? state[k] : (...a) => { if (k === 'fill') { strokes++; used.add(state.fillStyle); } else if (k === 'stroke') { strokes++; used.add(state.strokeStyle); } else if (/Gradient|Pattern|drawImage|clearRect|fillRect|strokeRect|fillText/.test(k)) bad.push(k); }), set: (_, k, v) => { state[k] = v; if (/shadow|filter|globalAlpha|globalComposite/.test(k)) bad.push(k); return true; } });
for (const m of new Set([...Object.keys(MOVE_INFO), ...FOLLOW_FROM.map((r) => r[0]), ...FOLLOW_NEXT.map((r) => r[0]), ...Object.values(JUMPS).map((j) => j.move)])) {
  used.clear(); bad.length = strokes = 0; state = {}; assert.ok(hasPicture(m), `${m}: a picture in src/ui/handheld/movePictures.js`); movePicture(g, m, 0, 0); assert.ok(strokes, `${m}: draws something`); assert.deepEqual(bad, [], `${m}: only plain colour`);
  for (const c of used) assert.ok(c === RED || c === DARK, `${m}: only the red and the dark, not ${c}`);
}
// every screen that names moves draws them from the shared set
for (const f of ['src/ui/Hud.js', 'src/ui/PauseOverlay.js', 'src/editor/moves/MovesMenu.js']) assert.match(readFileSync(new URL('../../../' + f, import.meta.url), 'utf8'), /import \{[^}]*\b(movePicture|moveIcon|hasPicture)\b[^}]*\} from '[./a-z]*handheld\/movePictures\.js'/, f + ' takes its move pictures from the shared set');
const mouse = ['attack', 'spin', 'aim', 'cast'].find((a) => /^Mouse[02]$/.test(glyphInfo(a).code || '')); assert.ok(mouse && /^Shift/.test(glyphInfo('crouch').code), 'the standard keys');
const segs = glyphSegs(`{crouch}+{${mouse}} slide`); assert.equal(segs.length, 2); assert.ok(segs[0].key.shift && segs[0].key.kind === 'mouse'); assert.match(segs[0].key.label, /^Shift\+/); assert.ok(keyWidth(segs[0].key) > keyWidth(glyphInfo(mouse)));
assert.equal(glyphSegs(`{crouch} + {${mouse}}`).length, 3, 'one press after the other stays two pictures'); assert.equal(glyphSegs('{crouch}+{jump}').length, 3); assert.equal(shiftInfo('crouch', 'jump'), null);
assert.match(glyphText(`{crouch}+{${mouse}}`), /^<kbd[^>]*tb-key-shifted[^]*Shift\+[^]*<\/kbd>$/); assert.equal((glyphText('{crouch}+{jump}').match(/<kbd/g) || []).length, 2);
console.log('[movePictures] PASS:', Object.keys(MOVE_INFO).length, 'moves');
