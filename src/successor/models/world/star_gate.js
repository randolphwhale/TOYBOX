// Star Gate. One idea: the big star in the gate belongs in the star-shaped window of the arch. When you have enough stars it
// leaps up and plugs the window, and the gate leaf sinks into its slot.
//
// Nodes: `bars` = what sinks; in it `leaf` = the ironwork and `star` = the star. The game should call pose(group, k), k = 0 shut .. 1 open.
// (Old code that only lowers `bars` still works: the star then sinks with the leaf.)
import { Model, mats, M, C, V3, TAU, THREE, rbox, loft, tube, extrude, starPts, roundPath, ball, smooth, metreUV, sstep, mix, clamp, paint, softBlobs } from '../worldkit.js';

const SHADE = 0xf0d4ac;                // tone of the darker trim stone
const PX = 2.26;                       // post centre; the clear path between the posts is 3.85 m at the bases, 4 m above
const KEY = 3.52, BOSS = 1.62;         // height of the star window in the arch, and of the star in the leaf
const SR = 0.47, BIG = 1.42, DROP = 3.3; // star radius in the window, how much bigger it is in the leaf, travel of the leaf
const RATIO = 0.56;
const star = (R, round = R * 0.2) => starPts(R, R * RATIO).map((p, i) => [...p, i % 2 ? round * 0.7 : round]);

// Plump sculpted star, the same front and back: rings of the outline shrink towards a domed middle, with a soft ridge down each arm.
function puffStar(R, thick) {
  const o = roundPath(star(R), 0, 2), n = o.length, prof = [[1, 0], [0.95, 0.42], [0.76, 0.72], [0.4, 0.93]], pos = [];
  const pt = (k, i, s) => { const [x, y] = o[i % n], [q, z] = prof[k], ridge = Math.cos(Math.atan2(x, y) * 5) * 0.5 + 0.5; return [x * q, y * q, s * thick * z * mix(0.8, 1, mix(1, ridge, sstep(0.2, 0.6, q)))]; };
  const tri = (a, b, c, s) => (s > 0 ? pos.push(...a, ...b, ...c) : pos.push(...a, ...c, ...b));
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    for (let k = 0; k < prof.length - 1; k++) { const a = pt(k, i, s), b = pt(k, i + 1, s), c = pt(k + 1, i, s), d = pt(k + 1, i + 1, s); tri(a, b, d, s); tri(a, d, c, s); }
    tri(pt(prof.length - 1, i, s), pt(prof.length - 1, i + 1, s), [0, 0, s * thick], s);
  }
  return soup(pos, -0.2);
}
const soup = (pos, cos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, cos); };
// Little pressed star with crisp facets, for the inlays: only a front.
function badge(R, h) {
  const o = starPts(R, R * RATIO), pos = [];
  for (let i = 0; i < 10; i++) { const [a, b] = o[i], [c, d] = o[(i + 1) % 10], k = 0.93, e = h * 0.55; pos.push(a, b, 0, c, d, 0, c * k, d * k, e, a, b, 0, c * k, d * k, e, a * k, b * k, e, a * k, b * k, e, c * k, d * k, e, 0, 0, h); }
  return soup(pos, 0.9);
}
// A frame round a star-shaped hole. sec = the cross-section as a loop of [outline, z] (front inner edge -> outer -> back -> inside),
// where every outline has the same number of points, so a star can blend into a circle.
function frame(sec, cos = 0.55) {
  const pos = [], n = sec[0][0].length;
  for (let k = 0; k < sec.length; k++) { const [A, za] = sec[k], [B, zb] = sec[(k + 1) % sec.length]; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = [...A[i], za], b = [...A[j], za], c = [...B[i], zb], d = [...B[j], zb]; pos.push(...a, ...c, ...d, ...a, ...d, ...b); } }
  return soup(pos, cos);
}
const line = (R) => roundPath(star(R), 0, 2);                                        // star outline, 30 points
const disc = (R) => line(1).map(([x, y]) => { const a = Math.atan2(y, x); return [Math.cos(a) * R, Math.sin(a) * R]; }); // the same 30 points on a circle
// clean warm limestone with a few big, soft, peachy clouds: 2 m
const limestone = () => M(0xffffff, { tex: paint('star_gate_stone', 128, 128, 2, (g, w, h) => { g.fillStyle = '#fff1d4'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 4, 14, 16, 40, ['#f3cf9a', '#ffffff'], 0.34); softBlobs(g, w, h, 9, 16, 4, 9, ['#eec48c', '#ffffff'], 0.4); }), glow: 0.1, emissive: 0xffe2b0 });
// Ironwork curl: runs from `a` to `b`, then winds up round the centre `c`.
function curl(from, c, r0, a0, turns, dir, w = 0.05) {
  const pts = from.map((p) => V3(...p, 0)), N = 11;
  for (let i = 0; i <= N; i++) { const t = i / N, a = a0 + dir * t * turns * TAU, r = mix(r0, r0 * 0.3, t); pts.push(V3(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 0)); }
  return tube(pts, (v) => w * mix(1, 0.8, v), undefined, { seg: 5, rings: 14, caps: false, up: V3(0, 0, 1) });
}
const arch = (x, y0, rise, half) => y0 + rise * (1 - (x / half) ** 2);
// half width / half depth of the post shaft at height y (a plump taper)
const SH = [[0.4, 0.3, 0.37], [0.9, 0.3, 0.37], [1.7, 0.27, 0.335], [2.4, 0.235, 0.295], [2.95, 0.22, 0.275]];

const LOW = { seg: 1 };
function posts(m, stone, blue, gold) {
  const L = (S, rings, seg = 20) => loft(S.map(([y, a, b, e = 6]) => [y - S[0][0], a, b, 0, e]), { seg, rings, capA: false, capB: false }).translate(0, S[0][0], 0); // from y = 0, or skinGrid may turn an open skin inside out
  for (const s of [-1, 1]) {
    const at = (y) => ({ p: [s * PX, y, 0] });
    m.add(rbox(0.7, 0.24, 0.9, 0.06, LOW), stone, { ...at(0), tone: SHADE });
    m.add(L([[0.22, 0.31, 0.4], [0.27, 0.345, 0.435], [0.35, 0.345, 0.435], [0.42, 0.295, 0.365]], 3), stone, at(0));
    m.add(L(SH, 2), stone, at(0));
    m.add(L([[2.78, 0.23, 0.285], [2.81, 0.285, 0.345], [2.91, 0.285, 0.345], [2.94, 0.23, 0.29]], 3), gold, at(0));
    m.add(L([[2.92, 0.23, 0.29], [3.02, 0.265, 0.33], [3.1, 0.3, 0.37]], 2), stone, at(0));
    m.add(rbox(0.64, 0.56, 0.8, 0.09, LOW), stone, at(3.01));
    m.add(rbox(0.76, 0.13, 0.9, 0.05, LOW), stone, { ...at(3.53), tone: SHADE });
    m.add(L([[3.64, 0.34, 0.41, 5], [3.7, 0.34, 0.41, 5], [3.8, 0.25, 0.3, 4], [3.9, 0.12, 0.14, 3], [3.95, 0.05, 0.05, 2]], 4, 16), blue, at(0));
    m.add(ball(0.13, 9, 6), gold, at(4.01));
    // inlaid panel with three stars climbing to the arch, front and back
    const tilt = -Math.atan(0.075 / 1.7);
    for (const f of [1, -1]) {
      const g = (geo, mat, y, z) => { const q = V3(0, y, z).applyEuler(new THREE.Euler(tilt, 0, 0)); m.add(geo, mat, { p: [s * PX, 1.63 + q.y, (0.342 + q.z) * f], r: [tilt, f > 0 ? 0 : Math.PI, 0] }); };
      g(extrude([[-0.19, -0.9], [0.19, -0.9], [0.15, 0.9], [-0.15, 0.9]], 0.08, { bevel: 0.03, round: 0.15, steps: 2, bseg: 1 }), blue, 0, 0);
      for (const [y, r] of [[-0.58, 0.1], [-0.1, 0.125], [0.47, 0.15]]) g(badge(r, 0.06), gold, y, 0.037);
    }
  }
}

function beam(m, stone, blue, gold) {
  for (const s of [-1, 1]) { // two halves: the window between them stays clear
    const pts = (dy) => Array.from({ length: 5 }, (_, i) => { const x = s * mix(0.42, 2.0, i / 4); return [x, arch(x, 3.3 + dy, 0.2, 2.05), 0]; }), o = (seg, square) => ({ seg, rings: 4, square, caps: false });
    m.add(tube(pts(0), 0.25, 0.15, o(10, 6)), blue);
    m.add(tube(pts(0.17), 0.33, 0.06, o(10, 5)), stone);
    m.add(tube(pts(-0.155), 0.29, 0.045, o(8, 4)), gold);
  }
  // the star window: gold frame, dark lining, open right through
  const [a, b, c, d] = [0.585, 0.63, 0.73, 0.77].map(line), H = line(SR - 0.004), Z = 0.36;
  m.add(frame([[a, Z - 0.04], [b, Z], [c, Z], [d, Z - 0.05], [d, 0.05 - Z], [c, -Z], [b, -Z], [a, 0.04 - Z]]), gold, { p: [0, KEY, 0] });
  m.add(frame([[H, Z - 0.13], [a, Z - 0.09], [a, 0.09 - Z], [H, 0.13 - Z]]), blue, { p: [0, KEY, 0], tone: 0x6a66b0 });
}

function leaf(m, blue, gold) {
  const bars = m.node('bars'), I = { in: m.node('leaf', [0, 0, 0], bars) }, dk = 0xffdcae, R = 0.83;
  const top = (x) => arch(x, 2.42, 0.18, 1.8), rail = (f, rings) => tube(Array.from({ length: 7 }, (_, i) => { const x = -1.8 + i * 0.6; return [x, f(x), 0]; }), 0.085, 0.085, { seg: 8, rings, square: 3, caps: false });
  for (const x of [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8]) {
    const r = Math.abs(x) > 1.7 ? 0.1 : 0.08, h = top(x), c = Math.abs(x) < R ? Math.sqrt(R * R - x * x) : 0; // bars stop at the medallion's hoop
    for (const [a, b] of c ? [[0.05, BOSS - c], [BOSS + c, h + 0.14]] : [[0.05, h + 0.14]]) m.add(tube([[x, a, 0], [x, b, 0]], r, r, { seg: 8, rings: c ? 1 : 3, up: V3(0, 0, 1), caps: false }), gold, I);
    m.add(loft([[0, 0.06, 0.06], [0.04, 0.115, 0.115], [0.13, 0.125, 0.125], [0.25, 0.065, 0.065], [0.33, 0.015, 0.015]], { seg: 7, rings: 4, capA: false }), gold, { ...I, p: [x, h + 0.1, 0] });
    for (const y of Math.abs(x) > 1.7 ? [0.32, h] : [h]) m.add(ball(0.135, 6, 4, 1, 0.8, 0.95), gold, { ...I, p: [x, y, 0], tone: dk });
  }
  m.add(rail(top, 7), gold, { ...I, tone: dk }); m.add(rail(() => 0.32, 3), gold, { ...I, tone: dk });
  // curled ironwork: a heart round each side bar, and its mirror image below
  for (const s of [-1, 1]) for (const v of [1, -1]) for (const q of [-1, 1])
    m.add(curl([[0, 0.12], [0.2, 0.26]], [0.24, 0.52], 0.22, -0.35, 0.86, 1, 0.058), gold, { ...I, p: [s * 1.2, 1.46, 0], s: [q, v, 1], tone: 0xffe2a8 });
  { const a = -0.35 + 0.86 * TAU, e = 0.22 * 0.3; for (const s of [-1, 1]) for (const v of [1, -1]) for (const q of [-1, 1]) m.add(ball(0.078, 6, 4), gold, { ...I, p: [s * 1.2 + q * (0.24 + Math.cos(a) * e), 1.46 + v * (0.52 + Math.sin(a) * e), 0], tone: dk }); }
  for (const s of [-1, 1]) m.add(ball(0.15, 8, 5), gold, { ...I, p: [s * 1.2, 1.46, 0], tone: dk });
  // medallion: a blue disc with a star cut right through it (a raised lip round the hole), held by a gold hoop
  const [h, l, e] = [-0.006, 0.035, 0.07].map((k) => line(SR * BIG + k)), o = disc(R);
  m.add(frame([[h, 0.11], [l, 0.13], [e, 0.065], [o, 0.065], [o, -0.065], [e, -0.065], [l, -0.13], [h, -0.11]]), blue, { ...I, p: [0, BOSS, 0] });
  m.add(tube(Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * TAU) * R, Math.sin(i / 16 * TAU) * R, 0]), 0.095, 0.095, { closed: true, seg: 6, rings: 24, up: V3(0, 0, 1) }), gold, { ...I, p: [0, BOSS, 0] });
  const st = m.node('star', [0, BOSS, 0], bars); st.scale.set(BIG, BIG, 1.2);
  m.add(puffStar(SR, 0.2), M(0xffd62e, { kind: 'gloss', glow: 0.3 }), { in: st, ao: false });
}

function sill(m, stone) {
  for (const s of [-1, 1]) m.add(rbox(3.86, 0.09, 0.22, 0.04, LOW), stone, { p: [0, 0, s * 0.25], tone: SHADE });
  m.add(new THREE.PlaneGeometry(3.86, 0.3), stone, { p: [0, 0.025, 0], r: [-Math.PI / 2, 0, 0], tone: 0x5a5480 }); // the dark slot the leaf sinks into
}

// k: 0 shut .. 1 open. First the star leaps forward, turns once and plugs the window; then the leaf sinks.
export function pose(group, k, sway = 0) {
  const bars = group.getObjectByName('bars'), st = group.getObjectByName('star'); if (!bars || !st) return;
  const a = sstep(0, 0.55, k), d = clamp((k - 0.45) / 0.55), drop = d * d * (3 - 2 * d) * DROP;
  const gone = k >= 1, y = gone ? 0 : drop;   // fully sunk: the leaf is hidden and parked, so nothing hangs below a thin floor
  bars.position.y = -y; group.getObjectByName('leaf').visible = !gone;
  st.position.set(0, mix(BOSS, KEY, a) + y, Math.sin(clamp(k / 0.55) * Math.PI) ** 0.7 * 0.85);
  st.scale.set(mix(BIG, 1, a), mix(BIG, 1, a), mix(1.2, 1.4, a)); st.rotation.set(0, a * TAU, sway);
}

export default {
  id: 'star_gate', label: 'Star Gate', family: 'Level flow', size: [5, 4, 1],
  build(opts = {}) {
    const m = new Model(), stone = limestone(), blue = mats.paint(0x3a6cf0), gold = M(0xffc632, { kind: 'metal', glow: 0.13, emissive: 0xffb020 });
    posts(m, stone, blue, gold); beam(m, stone, blue, gold); leaf(m, blue, gold); sill(m, stone);
    const g = m.done(); if (opts.state === 'open') pose(g, 1); return g;
  },
  pose,
  animate(group, t, opts = {}) {
    if (opts.state === 'moving') { const u = t % 7; pose(group, u < 1 ? 0 : u < 3 ? (u - 1) / 2 : u < 5 ? 1 : 1 - (u - 5) / 2); return; }
    // at rest the star rocks a little in its socket now and then
    const u = t % 4, w = u < 0.9 ? Math.sin(u / 0.9 * TAU * 2) * 0.045 * (1 - u / 0.9) : 0;
    pose(group, opts.state === 'open' ? 1 : 0, w);
  },
  variants: [{ label: 'Closed', opts: { state: 'closed' } }, { label: 'Open', opts: { state: 'open' } }, { label: 'Opening', opts: { state: 'moving' } }],
  hitbox: (opts = {}) => [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.66, 3.9, 0.84], pos: [s * PX, 0, 0], note: 'post' })),
    { type: 'box', size: [3.9, 0.55, 0.6], pos: [0, 3.15, 0], note: 'arch' },
    { type: 'box', size: [1.1, 1.1, 0.72], pos: [0, 3, 0], note: 'star window' },
    ...(opts.state === 'open' ? [] : [{ type: 'box', size: [3.86, 3.15, 0.3], pos: [0, 0, 0], note: 'gate leaf, solid only while shut' }]),
  ],
  notes: 'The big star sits in the golden gate, and the arch above has an empty window of the same shape. When you have enough stars, the star leaps up into the window and the gate sinks into the slot in the floor. The posts and arch are always solid; the gate is solid only while it is shut.',
};
