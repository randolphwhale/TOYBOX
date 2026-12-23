// The coin, and the mint that strikes it. big_coin.js uses the same tools (disc, hat, GOLD), so the two stay one currency.
// Everything is vertex coloured on one material: one mesh, one draw call, ready for gfx/instancing.js.
import * as K from '../kit.js';
const { V3, TAU } = K;

// lemon on the lit edges, warm amber in the hollows. The amber glow in goldMat keeps the shaded side golden instead of brown.
export const GOLD = { shine: '#fff04a', side: '#ffcf1a', deep: '#ec8c06', field: '#ffa50c' };
export const MARK = { top: '#fff586', low: '#ffdc3c', stripe: '#f08a08', brim: '#fff89c', brimLow: '#ffcb22', bobble: '#fffaa6' };
export const goldMat = () => K.mat('#ffffff', { finish: 'metal', env: 0.1, spec: 0.5, sharp: 26, rim: 0.07, vertexColors: true, emissive: '#d08400', glow: 0.34 });

// raw mesh with hand-set normals and colours (a small coin cannot afford the vertices that automatic smoothing needs)
class Press {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  v(p, n, c) { const k = new K.THREE.Color(c); n = n.clone().normalize(); this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); return this.p.length / 3 - 1; }
  f(...a) { this.i.push(...a); }
  geo() { const F = K.THREE.Float32BufferAttribute, g = new K.THREE.BufferGeometry(); g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('color', new F(this.c, 3)); g.setIndex(this.i); return g; }
}
// Turned blank facing +Z and -Z, centred on the origin. half = rings from the edge to the middle of the front:
// [radius, z, normal angle (0 = outward, 90 = to the front, 180 = inward), colour, 1 = hard edge here with (angle2, colour2) for the next strip]
// A last radius of 0 closes the face (a last radius of 'flat' closes it level, with no middle point, for two triangles less a side). shape(angle) scales the radius, fading out toward the middle by `shapeIn`.
export function disc(half, { seg = 22, shape = null, edge = true, shapeOf = () => 1, turn = 0.5 } = {}) {
  const P = new Press();
  for (const s of [1, -1]) {
    let prev = null;
    const row = ([r, z, a], ang, col) => { const l = []; for (let i = 0; i < seg; i++) { const t = (i + turn) / seg * TAU, q = 1 + (shape ? shape(t) * shapeOf(r) : 0), d = V3(Math.sin(t), Math.cos(t), 0), A = ang * Math.PI / 180;
      let o = d.clone(); if (shape) { const e = 1e-3, w = shapeOf(r), k = w * (shape(t + e) - shape(t - e)) / (2 * e) / q; o.add(V3(-Math.cos(t), Math.sin(t), 0).multiplyScalar(k)).normalize(); }
      l.push(P.v(V3(d.x * r * q, d.y * r * q, z * s), o.multiplyScalar(Math.cos(A)).add(V3(0, 0, Math.sin(A) * s)), col)); } return l; };
    half.forEach((h, j) => {
      if (h[0] === 'flat') { const l = row(half[j - 1], 90, h[3]); for (let i = 1; i < seg - 1; i++) s > 0 ? P.f(l[0], l[i + 1], l[i]) : P.f(l[0], l[i], l[i + 1]); return; }
      if (h[0] === 0) { const c = P.v(V3(0, 0, h[1] * s), V3(0, 0, s), h[3]); for (let i = 0; i < seg; i++) { const b = (i + 1) % seg; s > 0 ? P.f(prev[b], prev[i], c) : P.f(prev[i], prev[b], c); } return; }
      const cur = row(h, h[2], h[3]);
      if (prev) for (let i = 0; i < seg; i++) { const b = (i + 1) % seg; s > 0 ? P.f(prev[b], prev[i], cur[i], prev[b], cur[i], cur[b]) : P.f(prev[i], prev[b], cur[i], cur[i], prev[b], cur[b]); }
      prev = h[4] !== undefined ? row(h, h[4], h[5]) : cur;
      if (j === 0) { (P.first ??= []).push(cur); }
    });
  }
  if (edge) { const [a, b] = P.first; for (let i = 0; i < seg; i++) { const n = (i + 1) % seg; P.f(a[i], a[n], b[i], b[i], a[n], b[n]); } }
  return P.geo();
}
export const both = (g) => K.merge([g, K.place(g.clone(), { r: [0, Math.PI, 0] })]);
export const round = (x, y, r, n, ry = r, turn = 0.5) => Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * TAU; return [x - Math.sin(a) * r, y + Math.cos(a) * ry]; });

// Quilted lump: rows from the bottom up, each a list of { x, y, z, n, c } (n = [tilt right, tilt up], c = colour, or [below, above] for a hard
// colour change), sewn into one skin. A handful of triangles, but the hand-set normals make it light like a soft pillow.
export function quilt(rows) {
  const P = new Press(), put = (q, k) => P.v(V3(q.x, q.y, q.z), V3(q.n[0], q.n[1], 1), Array.isArray(q.c) ? q.c[k] : q.c);
  for (let j = 0; j < rows.length - 1; j++) { const a = rows[j].map((q) => put(q, 1)), b = rows[j + 1].map((q) => put(q, 0)), n = Math.max(a.length, b.length);
    for (let i = 0; i < n - 1; i++) { if (a.length > 1) P.f(a[i], a[i + 1], b[b.length > 1 ? i + 1 : 0]); if (b.length > 1) P.f(a[a.length > 1 ? i : 0], b[i + 1], b[i]); } }
  return P.geo();
}
export function button(x, y, r, n, z0, z1, top, base, fine = false) {
  const P = new Press(), c = P.v(V3(x, y, z1), V3(0, 0, 1), top), loop = (q, z, tilt, col) => round(x, y, r * q, n).map(([a, b]) => P.v(V3(a, b, z), V3((a - x) / r / q * tilt, (b - y) / r / q * tilt, 1), col));
  const fan = (l) => l.forEach((q, i) => P.f(c, q, l[(i + 1) % n]));
  const out = loop(1, z0, 1.7, base); if (!fine) fan(out); else { const l = loop(0.72, K.mix(z0, z1, 0.7), 0.8, top); fan(l); l.forEach((q, i) => { const j = (i + 1) % n; P.f(q, out[i], out[j], q, out[j], l[j]); }); }
  return P.geo();
}

// The mint mark: Pip's own bobble hat. A fat rolled brim, a knitted stripe, a peaked dome and a big bobble. Units of the coin's radius.
// fine: 1 for the small coin (54 triangles), 3 for the big one.
export function hat(R, z0, h, C, fine = 1) {
  const cols = fine > 1 ? [-1, -0.88, -0.62, -0.32, 0, 0.32, 0.62, 0.88, 1] : [-1, -0.42, 0.42, 1];
  // [y, half width, height, upward tilt]: under the brim, top of the stripe, shoulder, slope, tip
  const L = [[-0.22, 0.465, 0.35, 0.3], [-0.035, 0.46, 0.9, 0.25], [0.18, 0.39, 1, 0.5], [0.345, 0.24, 0.85, 0.8], [0.45, 0.1, 0.6, 0.8]], S = [[...L[0], C.stripe], [...L[1], [C.stripe, C.low]]];
  for (let i = 1; i < L.length - 1; i++) for (let k = 1; k <= fine; k++) S.push([...L[i].map((_, q) => K.cr(L[i - 1][q], L[i][q], L[i + 1][q], (L[i + 2] || L[i + 1])[q], k / fine)), i === L.length - 2 && k === fine ? C.low : C.top]);
  const crown = S.map(([y, w, z, up, c]) => cols.map((u) => { const a = Math.abs(u); return { x: u * w * R, y: (y - 0.09 * w * a * a) * R, z: z0 + h * 0.9 * z * (1 - a ** 2.5), n: [u * (0.7 + 0.8 * a ** 3), up * (0.55 + 0.25 * a * a)], c }; }));
  const E = 0.47, xs = fine > 1 ? [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1] : [-1, -0.43, 0.43, 1];
  const line = (y, a, b, up, c) => xs.map((t) => ({ x: t * E * R, y: (y + 0.027 * t * t) * R, z: z0 + K.mix(a, b, Math.abs(t) ** 3) * h, n: [t * 0.42, up], c }));
  const brim = [line(-0.555, 0, 0, -1.6, C.brimLow), line(-0.355, 1, 0.9, 0.1, C.brim), line(-0.165, 0.74, 0, 1.2, C.brim)];
  if (fine > 1) brim.splice(1, 0, line(-0.5, 0.6, 0.5, -0.8, C.brimLow)), brim.splice(3, 0, line(-0.23, 0.9, 0.65, 0.7, C.brim));
  // the rolled ends: a half circle of points round the last point of the brim's crest
  const end = (s) => {
    const P = new Press(), v = (q) => P.v(V3(q.x, q.y, q.z), V3(q.n[0], q.n[1], 1), q.c), k = s > 0 ? xs.length - 1 : 0, col = brim.map((b) => b[k]), h2 = col.length >> 1, m = v(col[h2]), l = col.slice(0, h2).reverse().map(v), n = fine * 3 + 1;
    for (let i = 1; i < n; i++) { const a = (i / n - 0.5) * Math.PI; l.push(v({ x: s * (E + 0.17 * Math.cos(a)) * R, y: (-0.333 + 0.195 * Math.sin(a)) * R, z: z0, n: [s * 1.5 * Math.cos(a), 1.3 * Math.sin(a)], c: C.brimLow })); }
    l.push(...col.slice(h2 + 1).reverse().map(v));
    for (let i = 0; i < l.length - 1; i++) s > 0 ? P.f(m, l[i], l[i + 1]) : P.f(m, l[i + 1], l[i]);
    return P.geo();
  };
  return K.merge([quilt(crown), quilt(brim), end(1), end(-1), button(0, 0.55 * R, 0.2 * R, fine > 1 ? 20 : 12, z0, z0 + h * 0.9, C.bobble, C.brimLow, fine > 1)]);
}

export const R = 0.4, SPIN_Y = 0.1;
export function coinGeo() {
  const G = GOLD, z0 = 0.05; // 26 sides: the outline is where the triangles go
  const blank = disc([[R, 0.05, 22, G.side], [R * 0.885, 0.09, 88, G.shine], [R * 0.785, z0, 150, G.deep], ['flat', 0, 0, G.field]], { seg: 26 });
  return K.merge([blank, both(hat(R, z0 - 0.001, 0.045, MARK))]);
}
export function coin(M, parent) { return M.add(coinGeo(), goldMat(), parent, { p: [0, R, 0], name: 'coinMesh', receive: false }); }

export function build() {
  const M = new K.Model('coin'); M.joint('spin', null, [0, SPIN_Y, 0]); coin(M, 'spin'); return M.bake();
}
// the game's own pickup motion: 4 rad/s and a 6 cm bob (looped to whole turns)
export const pickupSpin = (g, t, { rate = 4, phase = 0 } = {}) => { const J = g.userData.model.rest(); J.spin.rotation.y = t * rate + phase; J.spin.position.y += Math.sin(t * rate / 2 + phase) * 0.06; return J; };

export default {
  id: 'coin', label: 'Coin', family: 'Items', old: 'coin',
  blurb: 'A thick, sunny gold coin with a soft round rim. Pip\'s bobble hat stands out pale on both sides.',
  build,
  anims: ['idle'],
  animate: (g, t) => { pickupSpin(g, t); },
  hitbox: [{ type: 'cylinder', size: [0.45, 1], sensor: true, note: 'pickup area, the same as now' }],
  views: [
    { label: 'Coin' },
    { label: 'Turning', build() { const M = new K.Model('coinTurn'); for (let i = 0; i < 5; i++) { const j = M.joint('c' + i, null, [(i - 2) * 0.95, SPIN_Y, 0]); j.userData.rest.r.y = i * Math.PI / 8; coin(M, j); } M.rest(); return M.root; }, animate: (g, t, { anim } = {}) => { const J = g.userData.model.rest(); if (anim === 'spin') for (let i = 0; i < 5; i++) J['c' + i].rotation.y = t * 4 - i * 0.4; }, anims: ['still', 'spin'], hitbox: [] },
  ],
  notes: 'One mesh with vertex colours, one draw call. Joint "spin" is the game\'s spin node, at y 0.1 as now, and the coin\'s bottom sits on it. kit.coinMesh(r) can return coinGeo() scaled by r / 0.4 and lifted by r: that also covers coin_ring and coin_line (r 0.35). Keep the shared goldMat() when instancing.',
};
