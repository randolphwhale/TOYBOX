// The coin, and the mint that strikes it. big_coin.js uses the same tools (disc, relief, HAT, GOLD), so the two stay one currency.
// Everything is vertex coloured on one material: one mesh, one draw call, ready for gfx/instancing.js.
import * as K from '../kit.js';
const { V3, TAU } = K;

export const GOLD = { shine: '#ffe04a', face: '#ffcd22', side: '#ffb010', field: '#fa9a0c', deep: '#dc760a', pit: '#bf5a06' };
export const goldMat = () => K.mat('#ffffff', { finish: 'metal', env: 0.1, spec: 0.5, sharp: 26, rim: 0.14, vertexColors: true, emissive: '#6b2e00', glow: 0.55 });

// raw mesh with hand-set normals and colours (a small coin cannot afford the vertices that automatic smoothing needs)
class Press {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  v(p, n, c) { const k = new K.THREE.Color(c); n = n.clone().normalize(); this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); return this.p.length / 3 - 1; }
  f(...a) { this.i.push(...a); }
  geo() { const F = K.THREE.Float32BufferAttribute, g = new K.THREE.BufferGeometry(); g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('color', new F(this.c, 3)); g.setIndex(this.i); return g; }
}
// Turned blank facing +Z and -Z, centred on the origin. half = rings from the edge to the middle of the front:
// [radius, z, normal angle (0 = outward, 90 = to the front, 180 = inward), colour, 1 = hard edge here with (angle2, colour2) for the next strip]
// A last radius of 0 closes the face. shape(angle) scales the radius, fading out toward the middle by `shapeIn`.
export function disc(half, { seg = 22, shape = null, edge = true, shapeOf = () => 1, turn = 0.5 } = {}) {
  const P = new Press();
  for (const s of [1, -1]) {
    let prev = null;
    const row = ([r, z, a], ang, col) => { const l = []; for (let i = 0; i < seg; i++) { const t = (i + turn) / seg * TAU, q = 1 + (shape ? shape(t) * shapeOf(r) : 0), d = V3(Math.sin(t), Math.cos(t), 0), A = ang * Math.PI / 180;
      let o = d.clone(); if (shape) { const e = 1e-3, w = shapeOf(r), k = w * (shape(t + e) - shape(t - e)) / (2 * e) / q; o.add(V3(-Math.cos(t), Math.sin(t), 0).multiplyScalar(k)).normalize(); }
      l.push(P.v(V3(d.x * r * q, d.y * r * q, z * s), o.multiplyScalar(Math.cos(A)).add(V3(0, 0, Math.sin(A) * s)), col)); } return l; };
    half.forEach((h, j) => {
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
// Raised pillow on a face: outline (counter-clockwise from the front) at z0, a smaller one at z1. open(i) skips a hidden wall.
export function relief(out, { z0, z1, inset = 0.02, top = GOLD.face, base = GOLD.deep, lean = 24, steep = 72, open = () => false, dome = 0, domeCol = null } = {}) {
  const P = new Press(), n = out.length, N = out.map((_, i) => { const a = out[(i + n - 1) % n], b = out[i], c = out[(i + 1) % n], u = V3(b[1] - a[1], a[0] - b[0], 0).normalize(), w = V3(c[1] - b[1], b[0] - c[0], 0).normalize(); const m = u.clone().add(w).normalize(); m.k = 1 / Math.max(0.6, m.dot(u)); return m; });
  const row = (z, d, a, col) => out.map((q, i) => { const A = a * Math.PI / 180; return P.v(V3(q[0] - N[i].x * d * N[i].k, q[1] - N[i].y * d * N[i].k, z), V3(N[i].x * Math.sin(A), N[i].y * Math.sin(A), Math.cos(A)), typeof col === 'function' ? col(q) : col); });
  const a = row(z0, 0, steep, base), b = row(z1, inset, lean, top);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (!open(i)) P.f(a[i], a[j], b[j], a[i], b[j], b[i]); }
  if (dome) { let x = 0, y = 0; for (const q of out) { x += q[0] / n; y += q[1] / n; } const c = P.v(V3(x, y, z1 + dome), V3(0, 0, 1), domeCol || (typeof top === 'function' ? top([x, y]) : top)); for (let i = 0; i < n; i++) P.f(b[i], b[(i + 1) % n], c); }
  else for (const t of K.THREE.ShapeUtils.triangulateShape(b.map((i) => new K.THREE.Vector2(P.p[i * 3], P.p[i * 3 + 1])), [])) P.f(b[t[0]], b[t[1]], b[t[2]]);
  return P.geo();
}
export const both = (g) => K.merge([g, K.place(g.clone(), { r: [0, Math.PI, 0] })]);
export const round = (x, y, r, n, ry = r, turn = 0.5) => Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * TAU; return [x - Math.sin(a) * r, y + Math.cos(a) * ry]; });

// The mint mark: Pip's bobble hat, three separate lumps. Sizes are in units of the coin's radius.
export const HAT = {
  bobble: { x: 0, y: 0.48, r: 0.2 },
  crown: [[-0.45, -0.25], [0.45, -0.25], [0.435, 0.03], [0.33, 0.25], [0.15, 0.385], [-0.15, 0.385], [-0.33, 0.25], [-0.435, 0.03]],
  cuff: [[-0.42, -0.47], [0, -0.52], [0.42, -0.47], [0.56, -0.32], [0.52, -0.12], [0, -0.18], [-0.52, -0.12], [-0.56, -0.32]],
};
export const scaled = (l, k) => l.map(([x, y]) => [x * k, y * k]);

export const R = 0.4, SPIN_Y = 0.1;
export function coinGeo() {
  const G = GOLD, z0 = 0.046;
  const blank = disc([
    [R, 0.046, 12, G.side],
    [R * 0.89, 0.09, 88, G.shine],
    [R * 0.76, z0, 150, G.deep, 100, G.deep],
    [0, z0 - 0.006, 90, G.field],
  ], { seg: 19 });
  const h = HAT, o = { z0: z0 - 0.004, z1: 0.089, inset: 0.02 };
  return K.merge([blank,
    both(relief(scaled(h.cuff, R), { ...o, inset: 0.018, top: G.shine, base: G.pit })),
    both(relief(scaled(h.crown, R), { ...o, z1: 0.079, top: (q) => (q[1] < -0.02 ? G.deep : G.face), base: G.pit, open: (i) => i === 0 || i === 4 })),
    both(relief(round(0, h.bobble.y * R, h.bobble.r * R, 8), { ...o, inset: 0.026, z1: 0.089, open: (i) => i === 3, top: G.shine, base: G.pit })),
  ]);
}
export function coin(M, parent) { return M.add(coinGeo(), goldMat(), parent, { p: [0, R, 0], name: 'coinMesh', receive: false }); }

export function build() {
  const M = new K.Model('coin'); M.joint('spin', null, [0, SPIN_Y, 0]); coin(M, 'spin'); return M.bake();
}
// the game's own pickup motion: 4 rad/s and a 6 cm bob (looped to whole turns)
export const pickupSpin = (g, t, { rate = 4, phase = 0 } = {}) => { const J = g.userData.model.rest(); J.spin.rotation.y = t * rate + phase; J.spin.position.y += Math.sin(t * rate / 2 + phase) * 0.06; return J; };

export default {
  id: 'coin', label: 'Coin', family: 'Items', old: 'coin',
  blurb: 'A thick gold coin with a soft raised rim and Pip\'s bobble hat struck on both sides.',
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
