// Every successor piece offers a few main colours, and close shades follow them (src/gfx/paletteShades.js). Fails when a piece:
//   - shows more than MAX_COLOURS colours, or shows two close shades as separate colours;
//   - has a colour close to one of its named colours that neither follows it nor is listed in def.paletteKeeps;
//   - names a colour its model does not use (a typo, or left over from an older model).
// A piece that really needs more says why in def.manyColours. Pieces still to fix are listed in
// paletteShort.known.json under "colours", as in pieceRules.known.json. A listed piece that is fixed must come off, so it only gets shorter.
// It started empty: fix the piece, do not add it.
//   node dev/qa/successor/paletteShort.test.mjs [--list]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine, silence, flag } from '../lib.mjs';
import { palette, dress } from '../../../src/gfx/appearance.js';
import { MAX_COLOURS, colourFamilies, closeShades, lookAlike, slotDesign, paintedSlots, shiftColour, paletteShift } from '../../../src/gfx/paletteShades.js';

// what is wrong with a piece whose models use these colours: [] when all is well
export function complaints(def, colours, part) {
  const out = [], reason = typeof def.manyColours === 'string' && def.manyColours.trim().length >= 15, named = Array.isArray(def.palette);
  if (def.manyColours !== undefined && !reason) out.push('manyColours must say why, in a sentence');
  if (reason) return out;
  const n = named ? def.palette.length : colourFamilies(colours).length;
  if (n > MAX_COLOURS) out.push(`shows ${n} colours, at most ${MAX_COLOURS}: name its main colours in def.palette and list the others as their shades`);
  if (!named) return out;
  const hex = (h) => String(h).replace('#', '').toLowerCase(), slots = paintedSlots(def), keeps = (def.paletteKeeps || []).map(hex);
  for (const [i, a] of def.palette.entries()) for (const b of def.palette.slice(i + 1)) if (lookAlike(slotDesign(a, part), slotDesign(b, part))) out.push(`"${a.label}" and "${b.label}" are close shades: make one follow the other (shades)`);
  const covered = new Set(slots.flatMap((s) => [slotDesign(s, part), ...s.shades.map(hex)]));
  for (const c of covered) if (!colours.includes(c)) out.push(`#${c} is named, but the model does not use it`);
  if (slots.length === def.palette.length) for (const c of colours) if (!covered.has(c) && !keeps.includes(c)) { const s = slots.find((x) => closeShades(c, slotDesign(x, part))); if (s) out.push(`#${c} is close to "${s.label}": add it to that slot's shades, or to def.paletteKeeps`); }
  return out;
}

// ---- the rules themselves
{
  const say = (def, cols) => complaints(def, cols, {}).join('; ');
  const red = { key: 'a', label: 'A', design: '#d8463a', shades: [] };
  assert.equal(say({ palette: [red] }, ['d8463a']), '');
  assert.match(say({ palette: [red] }, ['d8463a', 'e8323c']), /add it to that slot's shades/);
  assert.equal(say({ palette: [red], paletteKeeps: ['#e8323c'] }, ['d8463a', 'e8323c']), '');
  assert.match(say({ palette: [red, { ...red, label: 'B', design: '#e8323c' }] }, ['d8463a', 'e8323c']), /close shades/);
  assert.match(say({ palette: [red] }, ['222233']), /does not use it/);
  const many = ['ff0000', '00ff00', '0000ff', 'ffff00', 'ff00ff', '00ffff', 'ffffff', '000000'];
  assert.match(say({}, many), /at most 6/); assert.match(say({ manyColours: true }, many), /say why/);
  assert.equal(say({ manyColours: 'It is a paint box: one pot for each colour.' }, many), '');
}

// ---- every successor piece, in every look its switches and choices give it
const { registry, kit } = await engine();
const known = JSON.parse(readFileSync(new URL('./paletteShort.known.json', import.meta.url), 'utf8')).colours;
const bad = []; let pieces = 0, moved = 0;
for (const def of registry.allDefs()) {
  if (registry.isLegacy(def.id)) continue;
  const base = Object.fromEntries(Object.entries(def.props || {}).map(([k, v]) => [k, v?.default])), ways = [{}];
  for (const [k, v] of Object.entries(def.props || {})) {
    if (v?.type === 'bool') ways.push({ [k]: !v.default });
    else if (v?.type === 'select') for (const o of (v.options || []).slice(0, 12)) ways.push({ [k]: Array.isArray(o) ? o[0] : o?.value ?? o });
  }
  const make = (props) => ({ id: 'p', type: def.id, pos: [0, 0, 0], scale: [1, 1, 1], yaw: 0, rot: 0, props: { ...base, ...props } });
  const q = silence(), used = new Set(); let worst = [], first = null;
  try {
    for (const w of def.buildMesh ? ways : []) {
      const part = make(w); let cols; try { cols = palette(def.buildMesh(part, kit)); } catch { continue; } // a choice that needs a browser
      first ||= cols; cols.forEach((c) => used.add(c));
      if (!Array.isArray(def.palette)) { const c = complaints(def, cols, part); if (c.length > worst.length) worst = c; }
    }
    if (Array.isArray(def.palette) || !def.buildMesh) worst = complaints(def, [...used], make({}));
    // recolouring one main colour moves its shades and nothing else, and leaves the shared materials alone
    const slot = paintedSlots(def)[0], fam = slot ? [slotDesign(slot, make({})), ...slot.shades.map((s) => s.slice(1).toLowerCase())] : !def.palette && first?.length ? colourFamilies(first)[0] : null;
    if (fam) {
      const part = make({}), root = def.buildMesh(part, kit), mats = () => { const s = []; root.traverse((o) => { if (o.material) for (const m of [o.material].flat()) if (m.color) s.push(m.color.getHexString()); }); return s; };
      const before = mats(), shift = paletteShift('#' + fam[0], '#3377cc'); dress(root, { palette: { [slot ? slot.key : fam[0]]: '#3377cc' } }, false, def, part); const after = mats();
      before.forEach((c, i) => assert.equal('#' + after[i], !fam.includes(c) ? '#' + c : c === fam[0] ? '#3377cc' : shiftColour('#' + c, shift), `${def.id} ${c}`));
      assert.deepEqual(palette(def.buildMesh(part, kit)), first, `${def.id}: shared materials untouched`); moved++;
    }
  } finally { q.restore(); }
  pieces++;
  if (flag('list')) console.log(def.id, Array.isArray(def.palette) ? def.palette.map((s) => s.label).join(', ') : colourFamilies(first || []).length);
  if (known.includes(def.id)) { if (!worst.length) bad.push(`${def.id} is fixed: take it out of paletteShort.known.json`); } else if (worst.length) bad.push(`${def.id}: ${worst.join('; ')}`);
}
for (const b of bad) console.log('  FAIL ' + b);
if (bad.length) console.log('How to fix: the top of src/gfx/paletteShades.js.');
console.log(`${bad.length ? 'FAIL' : 'PASS'} short palettes: ${pieces} successor pieces, ${moved} recoloured, ${bad.length} problems`);
process.exit(bad.length ? 1 : 0);
