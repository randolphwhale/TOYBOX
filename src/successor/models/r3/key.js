// The key: forged gold. A round bow with a crisp bevelled frame, and in its window a blue glass keyhole in a gold setting: the same shape
// as the hole in the Locked Door's padlock, so the key shows what it opens. Below it a turned collar, a slim shaft and a bit cut into two teeth.
// Two meshes (gold, glass) that share one small painted texture, two draw calls, ready for gfx/instancing.js.
import * as K from '../kit.js';
import { gold, shine, GOLD } from './_pickups_shine.js';
const { THREE, TAU } = K;

// main colours: gold (shared by all gold pickups) and glass; the rest are shades of the glass
const GLASS = { main: '#2f86ff', deep: '#1b55ea', pale: '#8fd0ff', low: '#4a3cd8', high: '#dcf4ff' };
const SPIN_Y = 0.12;
const BOW = { y: 0.79, r: 0.29, z: 0.066, bevel: 0.02, window: 0.199, up: 0.008 }; // the window sits a little high, so the ring is heavier at its foot
const HOLE = { y: 0.805, r: 0.077, neck: 0.042, foot: 0.068, low: 0.617, z: 0.034 };     // the glass keyhole: round part, neck, foot
const RIM = 0.026;                                                                 // width of its gold setting

// ---------- shape
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((q) => q / l); };
// outlines are counter-clockwise lists of [x, y]
const arc = (x, y, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
class Skin {
  crease = 0.8; p = []; n = []; uv = []; idx = [];
  v(P, N, uv) { this.p.push(...P); this.n.push(...unit(N)); this.uv.push(...uv); return this.p.length / 3 - 1; }
  tri(a, b, c) { const { p, n } = this, A = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]), B = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]), X = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; if (Math.hypot(...X) < 1e-9) return;
    const d = [0, 1, 2].reduce((s, k) => s + X[k] * (n[a * 3 + k] + n[b * 3 + k] + n[c * 3 + k]), 0); d < 0 ? this.idx.push(a, c, b) : this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // corners of an outline: mitred inset, and the outward direction on each side
  corners(o) { const N = o.length, d = o.map((q, i) => { const w = unit(sub(o[(i + 1) % N], q)); return [w[1], -w[0]]; });
    return o.map((q, i) => { const a = d[(i + N - 1) % N], b = d[i], c = a[0] * b[0] + a[1] * b[1], m = unit([a[0] + b[0], a[1] + b[1]]), soft = c > this.crease; return { q, step: [(a[0] + b[0]) / (1 + c), (a[1] + b[1]) / (1 + c)], a: soft ? m : a, b: soft ? m : b }; }); }
  // skin along an outline. stations: [inset, z, out, up]
  along(o, st, uv) { const c = this.corners(o), N = c.length, at = (k, s, w) => { const [i, z, out, up] = s, x = k.q[0] - k.step[0] * i, y = k.q[1] - k.step[1] * i, d = k[w]; return this.v([x, y, z], [d[0] * out, d[1] * out, up], uv(x, y)); };
    for (let j = 0; j < st.length - 1; j++) for (let i = 0; i < N; i++) { const A = c[i], B = c[(i + 1) % N]; this.quad(at(A, st[j], 'b'), at(B, st[j], 'a'), at(B, st[j + 1], 'a'), at(A, st[j + 1], 'b')); } }
  // flat plate with narrow bevels, both faces
  plate(o, z, bevel, { uv, wall }) {
    const c = this.corners(o).map((k) => [k.q[0] - k.step[0] * bevel, k.q[1] - k.step[1] * bevel]), T = THREE.ShapeUtils.triangulateShape(c.map((q) => new THREE.Vector2(...q)), []);
    for (const s of [1, -1]) { const I = c.map((q) => this.v([...q, z * s], [0, 0, s], uv(...q))); for (const t of T) this.tri(...t.map((i) => I[i])); this.along(o, [[bevel, z * s, 0.3, s], [0, (z - bevel) * s, 1, 0.3 * s]], uv); }
    this.along(o, [[0, z - bevel, 1, 0], [0, bevel - z, 1, 0]], wall);
  }
  // turned part: runs of [r, y, out, up]
  turn(runs, S, uv) { for (const st of runs) for (let j = 0; j < st.length - 1; j++) for (let i = 0; i < S; i++) { const at = (k, [r, y, o, u]) => { const a = k / S * TAU; return this.v([Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(a) * o, u, Math.cos(a) * o], uv(y)); }; this.quad(at(i, st[j]), at(i + 1, st[j]), at(i + 1, st[j + 1]), at(i, st[j + 1])); } }
  geo() { const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry(); g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.uv, 2)); g.setIndex(this.idx); return K.weld(g); }
}

// the keyhole's outline, grown by d. The round part has n sides
const keyhole = (d, n = 9) => { const { y, r, neck, foot, low } = HOLE, R = r + d, w = neck + d * 0.9, a = Math.acos(w / R); return [...arc(0, y, R, -a, Math.PI + a, n), [-foot - d * 1.25, low - d], [foot + d * 1.25, low - d]]; };

// ---------- where each part lies in the texture (0..1, up is up)
const bowUV = (x, y) => [(x / 0.62 + 0.5) * 0.5, (y - BOW.y) / 0.62 + 0.5];
const shaftUV = (y) => [0.532, 0.015 + y / 0.57 * 0.97];
const bitUV = (x, y) => [0.6 + (x - 0.03) / 0.27 * 0.21, 0.03 + (y - 0.03) / 0.33 * 0.44];
const glassUV = (x, y) => [0.875 + x / 0.3 * 0.23, 0.75 + (y - 0.77) / 0.3 * 0.47];
const PALE = [0.61, 0.9], MAIN = [0.61, 0.755], DEEP = [0.61, 0.6];

const BIT = [[0.012, 0.05], [0.262, 0.05], [0.28, 0.068], [0.28, 0.16], [0.154, 0.16], [0.154, 0.228], [0.232, 0.228], [0.232, 0.31], [0.214, 0.328], [0.012, 0.328]];

function goldGeo() {
  const s = new Skin(), { y, r, z, bevel, window: w, up } = BOW, set = keyhole(RIM);
  // the bow: a ring, a little thicker at its foot. Rings of points [radius, height of its middle, z, out, up, where in the texture], skinned one to the next
  const S = 24, b = bevel, o0 = [r, y], o1 = [r - b, y], i1 = [w + b, y + up], i0 = [w, y + up], edge = (px, py, z) => [0.69 + z / 0.12 * 0.05, 0.9], inner = () => DEEP;
  const skin = (st) => { for (let k = 0; k < st.length - 1; k++) for (let i = 0; i < S; i++) s.quad(...[[k, i], [k, i + 1], [k + 1, i + 1], [k + 1, i]].map(([a, c]) => { const [[R, cy], z, out, front, at] = st[a], t = (c + 0.5) / S * TAU, dx = Math.sin(t), dy = Math.cos(t), x = dx * R, yy = cy + dy * R; return s.v([x, yy, z], [dx * out, dy * out, front], at(x, yy, z)); })); };
  skin([[o0, z - b, 1, 0, edge], [o0, b - z, 1, 0, edge]]); skin([[i0, z - b, -1, 0, inner], [i0, b - z, -1, 0, inner]]);
  for (const q of [1, -1]) skin([[o0, (z - b) * q, 1, 0.3 * q, bowUV], [o1, z * q, 0.18, q, bowUV], [i1, z * q, -0.18, q, bowUV], [i0, (z - b) * q, -1, 0.3 * q, bowUV]]);
  // the setting of the glass: a keyhole-shaped frame that stands in the foot of the ring
  const h = HOLE.z; s.along(set, [[0, -h, 1, 0], [0, h, 1, 0]], () => DEEP);
  for (const q of [1, -1]) s.along(set, [[0, h * q, 1, 0.4 * q], [0.01, (h + 0.01) * q, 0.2, q], [RIM, (h + 0.01) * q, -0.15, q]], () => PALE);
  // shaft and collar, turned
  s.turn([[[0, 0, 0, -1], [0.036, 0, 0.2, -1]], [[0.036, 0, 0.6, -0.8], [0.058, 0.022, 1, -0.15], [0.055, 0.45, 1, 0]]], 10, shaftUV);
  s.turn([[[0.05, 0.442, 0.1, -1], [0.098, 0.442, 0.9, -0.45], [0.114, 0.46, 1, -0.05], [0.114, 0.508, 1, 0.12], [0.098, 0.526, 0.45, 1], [0.05, 0.526, 0.1, 1]]], 12, shaftUV);
  s.plate(BIT, 0.041, 0.013, { uv: bitUV, wall: () => MAIN });
  return s.geo();
}
function glassGeo() {
  const s = new Skin(), o = keyhole(0.003), z = HOLE.z, top = z + 0.038, e = 0.026; s.crease = -1;
  for (const q of [1, -1]) {
    s.along(o, [[0, z * q, 1, 0.5 * q], [e, top * q, 0.45, q]], glassUV);
    const c = s.corners(o).map((k) => ({ p: [k.q[0] - k.step[0] * e, k.q[1] - k.step[1] * e], d: k.a })), T = THREE.ShapeUtils.triangulateShape(c.map((k) => new THREE.Vector2(...k.p)), []), I = c.map(({ p, d }) => s.v([...p, top * q], [d[0] * 0.45, d[1] * 0.45, q], glassUV(...p)));
    for (const t of T) s.tri(...t.map((i) => I[i]));
  }
  return s.geo();
}

// ---------- the texture: only what the shape itself would do. Shade under the collar and beside the shaft, cut grooves, bright edges
const picture = () => K.paint(256, 128, (g) => {
  const C = GOLD, box = (u, v, w, h, c) => { g.fillStyle = c; g.fillRect(u * 256, (1 - v - h) * 128, w * 256, h * 128); };
  g.fillStyle = C.main; g.fillRect(0, 0, 256, 128); g.lineJoin = 'round';
  // the bow, in metres
  g.save(); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.translate(64, 64); g.scale(128 / 0.62, -128 / 0.62); g.translate(0, -BOW.y);
  const loop = (r, w, c) => { g.beginPath(); g.arc(0, BOW.y + (r < 0.21 ? BOW.up : 0), r, 0, TAU); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
  loop(0.246, 0.03, K.hex(C.deep, 0.95)); loop(0.253, 0.011, K.hex(C.low, 0.85)); loop(0.236, 0.006, K.hex(C.pale, 0.8)); // a channel cut round the frame
  g.restore();
  // shaft strip, from the foot up
  { const at = (y) => 0.015 + y / 0.57 * 0.97, y0 = (y, h, c) => box(0.5, at(y), 0.064, h / 0.57 * 0.97, c), q = g.createLinearGradient(0, (1 - at(0.442)) * 128, 0, (1 - at(0.3)) * 128); y0(0, 0.022, C.deep); q.addColorStop(0, C.low); q.addColorStop(0.35, C.deep); q.addColorStop(1, C.main); g.fillStyle = q; g.fillRect(128, (1 - at(0.442)) * 128, 16.4, (at(0.442) - at(0.3)) * 128);
    y0(0.442, 0.1, C.main); y0(0.462, 0.012, C.pale); y0(0.476, 0.016, C.low); y0(0.494, 0.012, C.pale); }
  // the bit: shade against the shaft, a milled groove
  { const X = (x) => bitUV(x, 0)[0] * 256, Y = (y) => (1 - bitUV(0, y)[1]) * 128, q = g.createLinearGradient(X(0.04), 0, X(0.082), 0); q.addColorStop(0, K.hex(C.low, 0.8)); q.addColorStop(1, K.hex(C.low, 0)); g.fillStyle = q; g.fillRect(X(0.014), Y(0.36), X(0.13) - X(0.014), Y(0.03) - Y(0.36)); }
  { g.save(); const X = (p) => { const t = bitUV(...p); return [t[0] * 256, (1 - t[1]) * 128]; }; K.poly(g, [[0.09, 0.09], [0.24, 0.09], [0.24, 0.12], [0.116, 0.12], [0.116, 0.268], [0.194, 0.268], [0.194, 0.29], [0.09, 0.29]].map(X), K.hex(C.deep, 0.95)); g.strokeStyle = K.hex(C.low, 0.8); g.lineWidth = 1.4; g.stroke(); g.restore(); }
  // the bow's outer edge, across its thickness: a deeper band down the middle
  { const q = g.createLinearGradient(0.64 * 256, 0, 0.74 * 256, 0); for (const [t, c] of [[0, C.main], [0.22, C.main], [0.34, C.deep], [0.5, C.deep], [0.66, C.deep], [0.78, C.main], [1, C.main]]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0.638 * 256, 0, 0.104 * 256, 32); }
  box(0.585, 0.83, 0.05, 0.17, C.pale); box(0.585, 0.68, 0.05, 0.15, C.main); box(0.585, 0.53, 0.05, 0.15, C.deep);
  // the glass: deep at the edge, light gathering low inside it
  { g.save(); g.beginPath(); g.rect(192, 0, 64, 64); g.clip(); g.fillStyle = GLASS.main; g.fillRect(192, 0, 64, 64); g.translate(224, 32); g.scale(0.23 * 256 / 0.3, -0.47 * 128 / 0.3); g.translate(0, -0.77);
    K.poly(g, keyhole(0), null); g.lineWidth = 0.034; g.strokeStyle = K.hex(GLASS.deep, 0.75); g.stroke(); K.blob(g, 0.012, HOLE.y - 0.03, 0.06, GLASS.pale, 0.85); K.blob(g, 0, 0.685, 0.05, GLASS.pale, 0.8); g.restore(); }
});

let shared = null; // every key in a level uses the same shapes and materials
const parts = () => (shared ??= (() => { const map = picture(); return { gold: [goldGeo(), gold({ map })], glass: [glassGeo(), shine('#ffffff', { env: 'gloss', map, low: GLASS.low, high: GLASS.high, glint: 0.9, spec: 0.7 })] }; })());

function build() {
  const M = new K.Model('key'), P = parts(); M.joint('spin', null, [0, SPIN_Y, 0]);
  M.add(...P.gold, 'spin', { name: 'keyMesh', receive: false }); M.add(...P.glass, 'spin', { name: 'keyGlass', receive: false });
  return M.bake();
}

export default {
  id: 'key', label: 'Key', family: 'Items', old: 'key',
  blurb: 'A forged gold key. The blue centre of the old key is now a glass keyhole set in the ring, the same shape as the hole in the Locked Door\'s padlock.',
  build, anims: ['idle'],
  animate(g, t) { const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.2; J.spin.position.y += Math.sin(t * 2.2) * 0.06; },
  hitbox: [{ type: 'cylinder', size: [0.5, 1.2], sensor: true, note: 'pickup area' }],
  views: [{ label: 'Key' }],
  notes: 'Two meshes (gold "keyMesh", glass "keyGlass") with one shared 256 x 128 texture, two draw calls; shapes and materials are shared by all keys, so do not dispose them with a single key. Joint "spin" is the game\'s spin node. The game only counts keys: Pip never holds one and it does not follow him, and there are no key colours, so there is no carried view and no variant.',
};
