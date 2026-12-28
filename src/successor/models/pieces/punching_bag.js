// Punching Bag: a plump leather bag, taped round the middle where everyone hits it, on a round weighted base that rocks and rights itself.
// Three meshes (leather, tape, base), two painted textures. `rock` tilts everything from the floor, `bag` bends the bag on the base.
import * as K from '../kit.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
export const COLOURS = { bag: '#d93a34', tape: '#f3e6c8', base: '#3d4a80' };
export const ROLL = 0.66;                  // radius of the round underside: the whole piece rolls on this ball
const SEG = 20, PIVOT = 0.36;              // sides of the outline; height where the bag meets the base

// close shades follow the maker's main colour: lighter or darker, a little richer, and turned a little in hue
const shade = (c, l, s = 0, h = 0) => { const q = new THREE.Color(c), o = {}; q.getHSL(o, THREE.SRGBColorSpace); const grey = o.s < 0.06; return '#' + q.setHSL((o.h + (grey ? 0 : h) + 1) % 1, clamp(o.s + (grey ? 0 : s), 0, 1), clamp(o.l * (1 + l), 0, 1), THREE.SRGBColorSpace).getHexString(); };

// ---------- shapes: turned rows [radius, height], heights from the pivot of the part
const TAPE = [0.5, 0.75], LEAN = 0.035;     // the tape sits a little crooked, and the leather gives way with it
const lean = (y, a) => LEAN * Math.sin(a + 0.5) * sstep(0.05, 0.4, y) * (1 - sstep(0.85, 1.02, y));
const puff = (i) => (i % 5 === 0 ? 0.972 : i % 5 === 1 || i % 5 === 4 ? 0.996 : 1.004); // four stuffed panels, drawn in at the seams
function turned(rows, { uv, soft = 40, wave = () => 1, tilt = () => 0 }) {
  const P = [], T = [], q = (j, i) => { const [r, y] = rows[j], a = (i / SEG + 0.125) * TAU, k = r * wave(i % SEG, y); return [Math.sin(a) * k, y + tilt(y, a), Math.cos(a) * k]; };
  const put = (j, i, u = i) => { P.push(...q(j, i)); T.push(...uv(u / SEG, j, rows[j])); };
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < SEG; i++) {
    if (rows[j][0] > 0) { put(j, i); put(j, i + 1); put(j + 1, i + 1); } if (rows[j + 1][0] > 0) { put(j, i); put(j + 1, i + 1); put(j + 1, i); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); return K.crease(g, soft);
}
// below the pivot the bag is a ball round it, sunk in the base: it can bend any way without opening a gap
const BALL = 0.35, ball = (d) => [BALL * Math.cos(d * Math.PI / 180), BALL * Math.sin(d * Math.PI / 180)];
const BAG = [[0, ball(-38)[1]], ball(-38), ball(-18), [0.352, 0.02], [0.382, 0.15], [0.398, 0.29], [0.39, 0.42], [0.366, TAPE[0]], [0.368, TAPE[1]], [0.402, 0.84], [0.41, 0.95], [0.394, 1.045], [0.352, 1.105], [0.25, 1.146], [0, 1.16]];
const LEN = [0]; for (let j = 1; j < BAG.length; j++) LEN.push(LEN[j - 1] + Math.hypot(BAG[j][0] - BAG[j - 1][0], BAG[j][1] - BAG[j - 1][1]));
const row = (j) => LEN[j] / LEN.at(-1);     // how far up the painting row j lies
const CAP = BAG.length - 3, TAPED = 7;      // the rows of the sewn-on lid and of the tape's lower edge
const bagGeo = () => turned(BAG, { uv: (u, j) => [u * 2, row(j)], wave: (i, y) => mix(1, puff(i), sstep(0, 0.14, y)), tilt: lean, soft: 50 });
const OUT = 0.386, tapeGeo = () => turned([[0.35, TAPE[0]], [OUT - 0.004, TAPE[0] - 0.004], [OUT, TAPE[0] + 0.02], [OUT, TAPE[1] - 0.02], [OUT - 0.004, TAPE[1] + 0.004], [0.35, TAPE[1]]], { uv: (u, j) => [u, [0, 0, 0.08, 0.92, 1, 1][j]], tilt: lean, soft: 50 });
const cap = (d) => [ROLL * Math.sin(d * Math.PI / 180), ROLL * (1 - Math.cos(d * Math.PI / 180))];
const BASE = [[0, 0], cap(22), cap(42), [0.503, 0.228], [0.53, 0.29], [0.512, 0.35], [0.44, 0.388], [0.32, 0.345]];
const baseGeo = () => turned(BASE, { uv: () => [0, 0], soft: 62 });

// ---------- paint
function paintBag(g, W, H, c, tape) {
  const dark = shade(c, -0.55, 0.05, -0.03), low = shade(c, -0.3, 0.04, -0.02), light = shade(c, 0.28, 0.05, 0.02);
  const Y = (j) => (1 - row(j)) * H, top = Y(CAP), t0 = Y(TAPED), t1 = Y(TAPED + 1), fade = (y0, y1, k, a) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, K.hex(k, a)); q.addColorStop(1, K.hex(k, 0)); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
  g.fillStyle = c; g.fillRect(0, 0, W, H);
  for (let p = 0; p < 2; p++) { // two of the four panels: a deeper red toward the seams, and the leather gathered where the tape pulls it in
    const x = p * W / 2, q = g.createLinearGradient(x, 0, x + W / 2, 0); for (const [t, a] of [[0, 0.75], [0.2, 0], [0.8, 0], [1, 0.75]]) q.addColorStop(t, K.hex(low, a)); g.fillStyle = q; g.fillRect(x, top, W / 2, H);
    for (const [y, d] of [[t0, 1], [t1, -1]]) for (const [f, l] of [[0.24, 26], [0.5, 36], [0.73, 22]]) for (const [w, a] of [[5, 0.16], [3, 0.24]]) { const m = x + f * W / 2; K.poly(g, [[m - w, y], [m + (f - 0.5) * 10, y + d * l * 0.5, m + (f - 0.5) * 16, y + d * l], [m + (f - 0.5) * 10 + 2, y + d * l * 0.5, m + w, y]], K.hex(dark, a * 0.8)); }
  }
  fade(t0, t0 + 14, low, 0.8); fade(t1, t1 - 14, low, 0.8); fade(Y(3), Y(4) - 6, low, 0.9); g.fillStyle = K.hex(low, 0.9); g.fillRect(0, Y(3), W, H); // darker down in the base, where a bend shows a little of it
  for (const x of [0, W / 2, W]) { K.line(g, [[x, top], [x, H]], K.hex(dark, 0.9), 5); K.line(g, [[x + 4, top], [x + 4, H]], K.hex(light, 0.6), 2.4); }
  g.fillStyle = c; g.fillRect(0, 0, W, top); fade(top, top - 12, low, 0.6); K.line(g, [[0, top], [W, top]], K.hex(dark, 0.9), 4.5); K.line(g, [[0, top + 4], [W, top + 4]], K.hex(light, 0.6), 2.4); // the lid, sewn on
  g.fillStyle = tape; g.fillRect(0, t1 + 7, W, t0 - t1 - 14); // hidden under the tape: no speck of red at its edges
}
function paintTape(g, W, H, c) {
  const dark = shade(c, -0.42, -0.22, -0.015), low = shade(c, -0.16, -0.12, -0.01);
  g.fillStyle = c; g.fillRect(0, 0, W, H);
  // its loose end, cut straight
  K.poly(g, [[0, H * 0.3], [7, H * 0.3], [7, H], [0, H]], K.hex(low, 0.6)); K.line(g, [[1, H * 0.3], [1, H]], K.hex(dark, 0.8), 3);
  // wound round twice: the lap climbs from the lower edge to the upper one
  K.poly(g, [[0, H * 0.72], [W, H * 0.3], [W, H * 0.42], [0, H * 0.84]], K.hex(low, 0.6)); K.line(g, [[-4, H * 0.72], [W, H * 0.3]], K.hex(dark, 0.8), 2.6);
}
const TEX = new Map(), once = (key, make) => { if (!TEX.has(key)) TEX.set(key, make()); return TEX.get(key); };
const leather = (c, tape) => once('bag' + c + tape, () => K.mat('#ffffff', { finish: 'satin', map: K.paint(256, 256, (g, w, h) => paintBag(g, w, h, c, tape)), spec: 0.16, sharp: 10 }));
const cloth = (c) => once('tape' + c, () => K.mat('#ffffff', { finish: 'cloth', map: K.paint(256, 64, (g, w, h) => paintTape(g, w, h, c)) }));
// its upper side casts the shadow: the underside lies so close to the ground that light would leak in under it
const rubber = (c) => once('base' + c, () => Object.assign(K.mat(c, { finish: 'rubber', spec: 0.16, sharp: 12, unique: true }), { shadowSide: THREE.FrontSide }));
const GEO = {};
function build(opts = {}) {
  const c = { ...COLOURS, ...Object.fromEntries(Object.entries(opts).filter(([k, v]) => k in COLOURS && v)) }, M = new K.Model('punching_bag');
  M.joint('rock'); M.joint('bag', 'rock', [0, PIVOT, 0]);
  M.add(GEO.base ??= K.tint(baseGeo(), (x, y, z) => { const r = Math.hypot(x, z); return y > 0.34 ? mix(0.5, 1, sstep(0.36, 0.44, r)) : mix(0.84, 1, sstep(0.1, 0.27, y)); }), rubber(c.base), 'rock', { name: 'base' });
  M.add(GEO.bag ??= bagGeo(), leather(c.bag, c.tape), 'bag', { name: 'leather' });
  M.add(GEO.tape ??= tapeGeo(), cloth(c.tape), 'bag', { name: 'tape' });
  return M.bake();
}

// ---------- movement
// Tilt everything by `angle` radians toward the direction (x, z), rolling on the round underside: it stays on the ground at any angle.
const axis = V3();
export function rockTo(rock, angle, x = 0, z = -1) {
  const n = Math.hypot(x, z) || 1; x /= n; z /= n; rock.quaternion.setFromAxisAngle(axis.set(z, 0, -x), angle);
  const s = ROLL * (angle - Math.sin(angle)); rock.position.set(x * s, ROLL * (1 - Math.cos(angle)), z * s);
}
export const bendTo = (bag, angle, x = 0, z = -1) => { const n = Math.hypot(x, z) || 1; bag.quaternion.setFromAxisAngle(axis.set(z / n, 0, -x / n), angle); };
const LOOP = { idle: 4, hit: 1.4, 'big hit': 3.6 }, HIT = 0.12;
// a push that jumps to 1 in `rise` seconds, then swings back and forth and dies away before `end`
const swing = (s, rise, hz, damp, end) => (s <= 0 ? 0 : s < rise ? Math.sin(s / rise * Math.PI / 2) : Math.cos((s - rise) * hz * TAU) * Math.exp(-(s - rise) * damp) * (1 - sstep(end * 0.7, end, s)));
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest(), L = LOOP[anim] || 4, u = ((t % L) + L) % L, s = u - HIT;
  if (anim === 'hit') { bendTo(J.bag, 0.2 * swing(s, 0.06, 2.6, 5, 1.2)); rockTo(J.rock, 0.07 * swing(s, 0.1, 1.5, 4, 1.2)); K.squash(J.bag, 0.07 * swing(s, 0.04, 5, 9, 0.7)); }
  else if (anim === 'big hit') { bendTo(J.bag, 0.36 * swing(s, 0.07, 1.9, 3.2, 2.2)); rockTo(J.rock, 0.66 * swing(s, 0.24, 0.95, 1.25, 3.3)); K.squash(J.bag, 0.12 * swing(s, 0.05, 4, 7, 0.9)); }
  else rockTo(J.rock, 0.008 * Math.sin(t * TAU / L), 1, 0.3);
}

export default {
  id: 'punching_bag', label: 'Punching Bag', family: 'Props',
  blurb: 'A plump leather punching bag, taped round the middle, on a round weighted base. It takes any number of hits, rocks over from a strong one and always rights itself.',
  build, animate, anims: ['idle', 'hit', 'big hit'],
  variants: [{ label: 'Red', opts: {} }, { label: 'Tan', opts: { bag: '#b9713a', tape: '#f3e6c8', base: '#4a4350' } }, { label: 'Blue', opts: { bag: '#2f7fd6', tape: '#ffffff', base: '#e0483c' } }],
  hitbox: [{ type: 'cylinder', size: [0.5, 0.36], note: 'solid: the weighted base' }, { type: 'cylinder', size: [0.4, 1.16], pos: [0, 0.36, 0], note: 'solid: the bag. Every attack lands here, from any side' }],
  bounce: 'Nothing: it is not bouncy. A hit bends the bag, a strong one rocks the whole piece.',
  notes: "1.52 m tall, base 1.06 m wide, origin at the bottom centre. The game looks up `rock` (pivot on the floor, carries everything) and `bag` (pivot 0.36 m up, where the bag meets the base). "
    + 'Use rockTo(rock, angle, x, z) and bendTo(bag, angle, x, z), angles in radians toward the world direction (x, z) of the unturned piece. rockTo also rolls the piece on its round underside; turning `rock` by itself sinks the low side up to 0.15 m into the floor at 40 degrees. '
    + 'Made for up to 40 degrees of rock and 25 of bend, in any direction, and for squashing `bag` with K.squash. '
    + "Proposed def.palette: [{ key: 'bag', label: 'Bag', design: '#d93a34' }, { key: 'tape', label: 'Tape', design: '#f3e6c8' }, { key: 'base', label: 'Base', design: '#3d4a80' }]. No `shades`: build({ bag, tape, base }) works the close shades out itself. Pass picks through pickedColour(), so that black stays charcoal. "
    + 'The base material casts its shadow from its front faces (shadowSide): keep that when swapping materials, or light leaks in under the round bottom.',
};
