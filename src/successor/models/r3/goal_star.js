// The Goal Star: legacy's own design made crisp. One thick gold star with flat faces and one narrow bevel round the edge, a smaller pale-gold star
// raised on each face, and one plain thin ring of light at its feet. Two plain golds, no texture.
import * as K from '../kit.js';
import { gold, GOLD } from './_pickups_shine.js';
const { THREE, TAU } = K;

export const MID = 0.95;
const PALE = '#ffec86';
// R: how far the arms reach, r: how far the corners between them lie from the middle, cut: how much is taken off each point
const BIG = { R: 0.9, r: 0.465, cut: 0.055, z: 0.165, bevel: 0.036 }, SMALL = { R: 0.52, r: 0.269, cut: 0.032, z: 0.225, bevel: 0.024, small: true };

// The outline moved inward by d, every side staying parallel: four points an arm (blunt end right, middle, left, then the corner
// between two arms), three on the small star, whose blunt ends have no middle point. `out` is where the edge faces at the start and the end of the piece that begins there: straight sides are flat, blunt ends roll round.
function outline({ R, r, cut, small }, d) {
  const half = TAU / 10, L = Math.hypot(R - r * Math.cos(half), r * Math.sin(half)), s = r * Math.sin(half) / L, c = (R - r * Math.cos(half)) / L; // s, c: slope of an arm's side
  const tip = R - d / s, end = Math.min(tip, R - cut - d), w = (tip - end) * s / c, bump = w * 0.42, valley = r - d / Math.cos(Math.asin(c) - half), P = [];
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * TAU, at = (x, y, b = a) => [x * Math.cos(b) - y * Math.sin(b), x * Math.sin(b) + y * Math.cos(b)], up = at(0, 1), left = at(-c, s), right = at(c, s);
    P.push({ p: at(w, end), out: [right, small ? left : up] }); if (!small) P.push({ p: at(0, end + bump), out: [up, left] });
    P.push({ p: at(-w, end), out: [left, left] });
    const b = at(c, s, a + TAU / 5); P.push({ p: at(0, valley, a + half), out: [b, b] });
  }
  return P;
}

const p = [], n = [], col = [], lit = [], idx = [];
// lit: how the sun's highlight sees the star: one even dome over both faces, so the light is a single soft oval, as on the coin
const add = (s, [x, y], z, nx, ny, nz, c) => { const l = Math.hypot(nx, ny, nz); p.push(x * s, y, z * s); n.push(nx * s / l, ny / l, nz * s / l); col.push(c.r, c.g, c.b); lit.push(...(nz > 0.9 * l ? [x * 1.1 * s, y * 1.1, s] : [0, 0, 0])); return p.length / 3 - 1; };
// a band between two outlines A and B: [points, height, how far it faces outward, how far forward]. s = -1 is the back, the front turned round
function band(s, A, B, c) {
  for (let i = 0; i < A[0].length; i++) {
    const j = (i + 1) % A[0].length, [e, f] = A[0][i].out, at = (L, k, o) => add(s, L[0][k].p, L[1], o[0] * L[2], o[1] * L[2], L[3], c), a = at(A, i, e), b = at(A, j, f), q = at(B, j, f), t = at(B, i, e);
    idx.push(a, b, q, a, q, t);
  }
}
// the face: flat, with only a trace of roundness in its shading, as on the coin, so that one soft highlight glides over it
function face(s, P, z, c) { const m = add(s, [0, 0], z, 0, 0, 1, c), v = P.map((q) => add(s, q.p, z, q.p[0] * 0.12, q.p[1] * 0.12, 1, c)); v.forEach((q, i) => idx.push(m, q, v[(i + 1) % v.length])); }
function starGeo() {
  const main = new THREE.Color(GOLD.main), pale = new THREE.Color(PALE);
  for (const [S, z0, c] of [[BIG, 0, main], [SMALL, BIG.z, pale]]) {
    const O = outline(S, 0), I = outline(S, S.bevel), top = S.z - S.bevel;
    if (!z0) band(1, [O, -top, 1, 0], [O, top, 1, 0], c); // the big star's side goes straight through
    for (const s of [1, -1]) { if (z0) band(s, [O, z0, 1, 0], [O, top, 1, 0], c); band(s, [O, top, 1, 1], [I, S.z, 1, 1], c); face(s, I, S.z, c); }
  }
  return done();
}
// the ring of light: even all the way round, a low ridge of two sides, seen from above and below alike
function ringGeo(R = 0.9, w = 0.036, sides = 32) {
  for (let i = 0; i <= sides; i++) { const a = i / sides * TAU; for (const [d, y] of [[w, 0], [0, w], [-w, 0]]) { p.push(Math.sin(a) * (R + d), y, Math.cos(a) * (R + d)); n.push(0, 1, 0); col.push(1, 1, 1); lit.push(0, 0, 0); } }
  for (let i = 0; i < sides; i++) for (let k = 0; k < 2; k++) { const u = i * 3 + k; idx.push(u, u + 3, u + 4, u, u + 4, u + 1); }
  return done();
}
function done() { const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry(); for (const [k, a] of [['position', p], ['normal', n], ['color', col], ['aShine', lit]]) { g.setAttribute(k, new F(a, 3)); a.length = 0; } g.setIndex(idx.splice(0)); return g; }

let shared = null; // all copies share shapes and materials
const parts = () => (shared ??= { star: [starGeo(), gold({ vertexColors: true, fill: 0.7, glint: 0.2, round: true, spec: 0.7, sharp: 30 })], light: [ringGeo(), new THREE.MeshBasicMaterial({ color: '#fff2a8', side: THREE.DoubleSide })] });
function build() {
  const M = new K.Model('goal_star'), q = parts(); M.joint('spin', null, [0, MID, 0]); M.joint('goalHalo', 'spin', [0, -0.76, 0]);
  M.add(...q.star, 'spin', { name: 'star', receive: false }); M.add(...q.light, 'goalHalo', { name: 'light', shadow: false, receive: false });
  const g = M.bake(); g.getObjectByName('goalHalo').traverse((o) => { if (o.isMesh) o.castShadow = false; }); return g;
}
function animate(g, t) { const J = g.userData.model.rest(); J.spin.position.y = MID + Math.sin(t * 2) * 0.12; J.spin.rotation.y = t * 1.6; }
export default {
  id: 'goal_star', label: 'Goal Star', family: 'Items', old: 'goal_star',
  blurb: 'A thick gold star with a narrow bevelled edge, a smaller pale-gold star raised on both faces, and a thin ring of light at its feet.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.9, 2], sensor: true, note: 'touch to win, the same as now' }],
  views: [{ label: 'Goal Star' }],
  notes: 'Joint "spin" is what the game turns and bobs. Joint "goalHalo" holds the ring of light and hides with it. Shapes and materials are shared by all copies, so do not dispose them with a single star.',
};
