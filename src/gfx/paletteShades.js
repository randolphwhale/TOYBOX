// A few main colours for any piece. The maker sees and changes only the main ones; every close shade is stored as a difference from its
// main colour (hue, saturation, lightness) and moves with it. With nothing picked, a piece looks exactly as designed.
//
// A piece names its main colours in def.palette:
//   palette: [{ key: 'body', label: 'Body', design: '#d8463a', shades: ['#e8323c', '#b83028'] }, ...]
//     design : the main colour as the model uses it (a hex string, or a function of the part)
//     shades : the other material colours that follow it. dress() recolours design and shades; buildMesh stays unaware of the palette.
//     Without `shades` (not even []) the model reads part.props.$look.palette[key] itself, as terrain does. shadeOf() helps there,
//     for painted textures and vertex colours.
//   A colour in no slot keeps its designed colour: eyes, lamps, small signs. When such a colour is close to a slot's, list it in
//   def.paletteKeeps: ['#ffd2a6'] to say that this is meant.
// A successor piece without def.palette gets its main colours worked out by colourFamilies(). Those are stored under the hex they were
// picked for: $look.palette = { d8463a: '#3366ff' }.
// def.manyColours: 'why' is for the rare piece that needs more than MAX_COLOURS or every colour by itself. The reason is required.
// dev/qa/successor/paletteShort.test.mjs checks all of this for every successor piece, in the gate.
import * as THREE from 'three';

export const MAX_COLOURS = 6;
const CLOSE = 0.12, NEAR = 0.2; // how different two shades of one colour may be; the looser limit applies while there are too many
const DARKEST = 0.27; // black is drawn as charcoal: light and shade still show on it, so a black piece keeps its shape
const isHex = (k) => /^[0-9a-f]{6}$/.test(k);
const norm = (h) => { const s = typeof h === 'number' ? h.toString(16).padStart(6, '0') : String(h || '').replace('#', '').toLowerCase(); return isHex(s) ? s : null; };

// ---- OKLab
export function lab(hex) {
  const c = new THREE.Color(hex), f = Math.cbrt;
  const l = f(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = f(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = f(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromLab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const cl = (x) => Math.min(1, Math.max(0, x));
  return '#' + new THREE.Color(cl(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), cl(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), cl(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)).getHexString();
}
// A maker's colour for a model that uses it as it is, without shades: only near-black changes, as above
export const pickedColour = (hex) => { if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return hex; const c = lab(hex); return c[0] < DARKEST ? fromLab([DARKEST, c[1], c[2]]) : hex; };
// The step from a design colour to a maker's colour (both '#rrggbb'). Null when nothing changes.
export function paletteShift(designHex, pickedHex) {
  if (!/^#[0-9a-f]{6}$/i.test(pickedHex || '') || pickedHex.toLowerCase() === designHex.toLowerCase()) return null;
  const a = lab(designHex), b = lab(pickedHex); b[0] = Math.max(b[0], DARKEST); const d = a[1] * a[1] + a[2] * a[2] || 1e-6;
  let x = (b[1] * a[1] + b[2] * a[2]) / d, y = (b[2] * a[1] - b[1] * a[2]) / d; const k = Math.hypot(x, y); if (k > 1.3) { x *= 1.3 / k; y *= 1.3 / k; }
  return { from: a, to: b, turn: [x, y, Math.min(1.15, Math.max(0.45, b[0] / a[0]))], key: designHex + pickedHex.toLowerCase(), picked: pickedHex, design: designHex };
}
// one colour moved by such a step: the same sum terrainMaterial.js does per pixel
export function shiftColour(hex, s) {
  if (!s) return hex;
  const c = lab(hex), x = c[1] - s.from[1], y = c[2] - s.from[2];
  return fromLab([s.to[0] + (c[0] - s.from[0]) * s.turn[2], s.to[1] + x * s.turn[0] - y * s.turn[1], s.to[2] + x * s.turn[1] + y * s.turn[0]]);
}
// for models that paint their own textures or vertex colours: `hex` as it looks now, as a shade of `design` when the maker picked `picked`
export const shadeOf = (hex, design, picked) => shiftColour('#' + norm(hex), paletteShift('#' + norm(design), picked));

// ---- named slots
export const slotDesign = (slot, part) => norm(typeof slot.design === 'function' ? slot.design(part) : slot.design) || '888888';
export const paintedSlots = (def) => (Array.isArray(def?.palette) ? def.palette.filter((s) => Array.isArray(s.shades)) : []);

// ---- main colours worked out from a model's material colours
// how far apart two colours are as paints: a step in lightness matters less than one in hue or strength
function apart(p, q) {
  const c1 = Math.hypot(p[1], p[2]), c2 = Math.hypot(q[1], q[2]), dC = c1 - c2, dH2 = Math.max(0, (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 - dC * dC);
  return Math.sqrt((0.4 * (p[0] - q[0])) ** 2 + dC * dC + 2.25 * dH2);
}
const known = new Map();
// colours: hex strings without '#'. Returns [[hex, ...], ...]. Depends only on which colours there are, so every caller agrees.
export function colourFamilies(colours) {
  const keys = [...new Set(colours)].filter(isHex).sort(), id = keys.join();
  if (known.has(id)) return known.get(id);
  const labs = new Map(keys.map((k) => [k, lab('#' + k)])), fam = keys.map((k) => [k]);
  const gap = (a, b) => { let d = 0; for (const x of a) for (const y of b) d += apart(labs.get(x), labs.get(y)); return d / (a.length * b.length); };
  for (;;) {
    let best = null;
    for (let i = 0; i < fam.length; i++) for (let j = i + 1; j < fam.length; j++) { const d = gap(fam[i], fam[j]); if (!best || d < best[0]) best = [d, i, j]; }
    if (!best || best[0] > (fam.length > MAX_COLOURS ? NEAR : CLOSE)) break;
    fam[best[1]].push(...fam.splice(best[2], 1)[0]);
  }
  if (known.size > 2000) known.clear();
  known.set(id, fam); return fam;
}

// The groups of colours that move together on one piece: [{ main, members }]. A named slot's main is its design colour.
function groups(def, part, colours) {
  if (!Array.isArray(def?.palette)) return colourFamilies(colours).map((members) => ({ main: members[0], members }));
  return paintedSlots(def).map((s) => { const main = slotDesign(s, part); return { slot: s, main, members: [main, ...s.shades.map(norm).filter(Boolean)] }; });
}
// What $look.palette does to a model's material colours: Map(hex without '#' -> '#rrggbb'), or null for "as designed".
// colours: () => every material colour of the model.
export function recolouring(picks, def, part, colours) {
  if (!picks) return null;
  const to = new Map(), hexes = Object.keys(picks).filter(isHex);
  if (!hexes.length && !paintedSlots(def).some((s) => picks[s.key])) return null;
  for (const g of groups(def, part, colours())) {
    const from = g.slot && picks[g.slot.key] ? g.main : hexes.find((k) => g.members.includes(k));
    const shift = from && paletteShift('#' + from, g.slot && picks[g.slot.key] || picks[from]);
    if (shift) for (const m of g.members) to.set(m, m === from ? shift.picked : shiftColour('#' + m, shift));
  }
  for (const k of hexes) if (/^#[0-9a-f]{6}$/i.test(picks[k])) to.set(k, picks[k]); // set for this very colour, as when several pieces are recoloured together
  return to.size ? to : null;
}
// true when the model itself has already used everything in $look.palette (terrain), so dress() has nothing to add
export const paletteBuiltIn = (picks, def) => !Object.keys(picks || {}).some((k) => isHex(k) || paintedSlots(def).some((s) => s.key === k));
// close enough to be one paint in two shades, and (stricter) so alike that a maker could not tell two named colours apart
export const closeShades = (a, b) => apart(lab('#' + norm(a)), lab('#' + norm(b))) <= CLOSE;
export const lookAlike = (a, b) => { const p = lab('#' + norm(a)), q = lab('#' + norm(b)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.1; };
