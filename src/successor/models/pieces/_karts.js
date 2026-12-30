// What every successor kart is made with: a pressed body shell cut from cross-sections, painted wheels, pipes, an engine, and how a kart moves
// and carries its driver. A kart is a file of its own that uses these; nothing here decides what a kart looks like.
import * as K from '../kit.js';
const { V3, sstep, THREE, mix, TAU } = K;
export const CREAM = '#fff4de', DARK = '#2c2c38', YELLOW = '#ffc71f', STEEL = '#c3ccda';
export const BOUNCE_LOOP = 1.6;
const bump = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin((u - a) / (b - a) * Math.PI));
export function seatLad(M, lad) { lad.root.position.set(0, -.345 * 1.25, 0); M.J.seat.add(lad.root); return lad; }
function sitLad(M, lad, t, anim, dt = 1 / 60) {
  const R = lad.joints, w = V3(); lad.pose(t, 'drive', dt);
  for (const [k, s] of [['L', -1], ['R', 1]]) { R['leg' + k].rotation.set(-1.3, 0, s * .1); R['shin' + k].rotation.x = .95; R['foot' + k].rotation.set(.1, s * .1, 0); }
  const h = (t % BOUNCE_LOOP) - .12, sq = anim === 'bounced' && h > 0 ? (h < .09 ? K.ease(h / .09) : K.jelly(h - .09, 2.9, 3.6)) : 0, st = M.J.wheel.rotation.z;
  R.spine.rotation.set(.05 + .16 * sq - (anim === 'boost' ? .08 : 0), 0, -M.J.body.rotation.z * .9 - st * .05); R.head.rotation.x += .14 * sq; R.head.rotation.y = R.head.rotation.y * .4 - st * .28; R.head.rotation.z = -M.J.body.rotation.z * .6; R.head.scale.set(1 + .06 * sq, 1 - .1 * sq, 1 + .06 * sq); R.pom.scale.setScalar(1); R.pom.rotation.x += -.9 * sq; R.hips.position.y += .1 * (h > .2 && anim === 'bounced' ? bump(h, .2, .5) : 0);
  for (const [i, b] of lad.rig.tails.entries()) b.forEach((n, j) => { n.rotation.x = j ? -.16 + .16 * Math.sin(t * 9 - j * 1.2 + i) : 1.72 + .1 * Math.sin(t * 7 + i); });
  M.root.updateMatrixWorld(true); for (const k of ['L', 'R']) lad.reach(k, M.J['grip' + k].getWorldPosition(w));
}
const L1 = 0.11, L2 = 0.2, w = V3(), a = V3();
export function grip(M, p, k) { // palm exactly on the rim, elbow bent as much as it needs
  M.J['grip' + k].getWorldPosition(w); p.reach(k, w); const arm = p.joints['arm' + k], d = Math.min(L1 + L2 - 1e-4, arm.getWorldPosition(a).distanceTo(w) / 1.25);
  arm.rotateX(Math.acos(K.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1))); p.joints['fore' + k].rotation.x = Math.acos(K.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) - Math.PI;
}
export function driveLad(M, p, t, anim, dt) { sitLad(M, p, t, anim, dt); M.root.updateMatrixWorld(true); grip(M, p, 'L'); grip(M, p, 'R'); }
export const tone = (c, l, h = 0) => { const q = new THREE.Color(c), o = {}; q.getHSL(o); return '#' + q.setHSL((o.h + h + 1) % 1, o.s, K.clamp(o.l * l, 0, 1)).getHexString(); };
// The shell. A section is { z, p: nine [x, y] points from the keel, up over the side, to the middle of the top }. runs = [{ s: sections, fine, open }]:
// each run is smooth along its length, with an edge between runs. open: the points from there on are the inside of the cockpit.
// Its picture is laid out as the shell itself: across from keel to middle of the top, down from nose to tail (see shellAt).
export function shell(runs, { deg = 33, nose = 0.012, tail = 0 } = {}) {
  const Z1 = runs[0].s[0].z, Z0 = runs.at(-1).s.at(-1).z, paint = [], inner = [], U = (k) => 0.006 + k / 8 * 0.988, Vz = (z) => 0.004 + (z - Z0) / (Z1 - Z0) * 0.992;
  runs.forEach(({ s: run, fine = 1, open = 9 }) => {
    const n = run.length, rows = [];
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < fine; s++) {
      const t = s / fine, A = run[Math.max(0, i - 1)], B = run[i], C = run[i + 1], D = run[Math.min(n - 1, i + 2)], f = (g) => (fine === 1 ? g(B) : K.cr(g(A), g(B), g(C), g(D), t));
      rows.push({ z: mix(B.z, C.z, t), p: B.p.map((_, k) => [f((q) => q.p[k][0]), f((q) => q.p[k][1])]) });
    }
    rows.push(run[n - 1]);
    for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < 8; k++) {
      const v = (r, q) => [r.p[q][0], r.p[q][1], r.z, U(q), Vz(r.z)], A = v(rows[j], k), B = v(rows[j], k + 1), C = v(rows[j + 1], k), D = v(rows[j + 1], k + 1);
      (k >= open ? inner : paint).push(A, B, D, A, D, C);
    }
  });
  const end = (r, z, out) => { const y = (r.p[0][1] + r.p[8][1]) / 2, u = U(3.6), v = Vz(r.z); for (let k = 0; k < 8; k++) { const A = [r.p[k][0], r.p[k][1], r.z, U(k), v], B = [r.p[k + 1][0], r.p[k + 1][1], r.z, U(k + 1), v]; paint.push([0, y, z, u, v], ...(out ? [B, A] : [A, B])); } };
  end(runs[0].s[0], Z1 + nose, true); end(runs.at(-1).s.at(-1), Z0 - tail, false);
  const geo = (L) => {
    const P = [], T = []; for (const s of [1, -1]) for (let i = 0; i < L.length; i += 3) for (const q of s < 0 ? [L[i], L[i + 1], L[i + 2]] : [L[i], L[i + 2], L[i + 1]]) { P.push(q[0] * s, q[1], q[2]); T.push(q[3], q[4]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex([...Array(P.length / 3).keys()]); return K.crease(g, deg);
  };
  const o = { body: geo(paint), Z0, Z1 }; if (inner.length) o.inner = geo(inner); return o;
}
// the shell's picture: base colour, a darker belly that turns to light at the waistline (point 3), then the maker's own marks: marks(g, X, Y, W)
export const shellPaint = (c, { Z0, Z1 }, marks) => K.paint(256, 512, (g, W, H) => {
  const X = (k) => (0.006 + k / 8 * 0.988) * W, Y = (z) => H - (0.004 + (z - Z0) / (Z1 - Z0) * 0.992) * H; g.fillStyle = c; g.fillRect(0, 0, W, H);
  const q = g.createLinearGradient(0, 0, X(3), 0); q.addColorStop(0, tone(c, 0.42, -0.03)); q.addColorStop(0.7, tone(c, 0.62, -0.015)); q.addColorStop(1, tone(c, 0.7, -0.01)); g.fillStyle = q; g.fillRect(0, 0, X(3), H);
  g.fillStyle = tone(c, 1.3, 0.01); g.fillRect(X(3), 0, 5, H); marks?.(g, X, Y, W);
});
// ---------- wheels: tyre and dished rim. One painted picture carries the spokes and the light on the sidewall; spokes(g, R) draws the middle
export const wheelPic = (spokes, { tyre = '#2a2a34', wall = '#454658', rim = 0.6 } = {}) => K.paint(256, 256, (g, W) => {
  g.translate(W / 2, W / 2); const R = W / 2; g.fillStyle = tyre; g.fillRect(-R, -R, W, W);
  g.strokeStyle = wall; g.lineWidth = R * 0.05; g.beginPath(); g.arc(0, 0, R * 0.79, 0, TAU); g.stroke();
  K.oval(g, 0, 0, R * rim, R * rim, '#8b94a8'); K.oval(g, 0, 0, R * (rim - 0.05), R * (rim - 0.05), '#f1f4fa'); K.oval(g, 0, 0, R * (rim - 0.13), R * (rim - 0.13), '#22222c'); spokes(g, R);
});
export function wheelGeo({ r, w: W, fat = 0.8 }) { // axle along X, its face on +X. fat: how square the tread is
  const h = W / 2, prof = [[0, -h * 0.85], [r * 0.7, -h * 0.95], [r * 0.86, -h], [r * 0.965, -h * 0.8], [r, -h * (fat - 0.3), 1], [r, h * (fat - 0.3), 1], [r * 0.965, h * 0.8], [r * 0.86, h], [r * 0.64, h * 0.95, 1], [r * 0.56, h * 0.62], [r * 0.2, h * 0.5], [r * 0.17, h * 0.74], [0, h * 0.8]];
  const g = lay(K.lathe(prof, { seg: 20, smoothing: 1 }), (p) => { const q = Math.hypot(p.x, p.z) || 1, back = p.y < 0, m = back ? 0.92 * r / q : Math.min(1, 0.92 * r / q); return [0.5 + p.x * m / r / 2, 0.5 + p.z * m / r / 2]; });
  return K.place(g, { r: [0, 0, -Math.PI / 2] });
}
export const slab = (pts, depth, bevel, at) => crisp(K.place(K.extrude(pts, depth, { bevel, bevelSeg: 1 }), at || {}));
export const sideways = (pts, depth, bevel, x, extra = {}) => slab(pts, depth, bevel, { r: [0, -Math.PI / 2, 0], p: [x, 0, 0], ...extra }); // outline given as [z, y]
export const rod = (x, r, at) => K.place(K.tube([V3(-x, 0, 0), V3(x, 0, 0)], r, r, { seg: 6, rings: 1 }), { p: at });
// steering wheel, its joints, and the four wheels. ax = { F: { x, z, r, w }, R: {...} }
export function running(M, C, ax, { tyre, dark }) {
  M.joint('wheel', 'body', [0, 0.92, 0.03], [-0.55, 0, 0]); M.add(C.steer, dark, 'wheel'); M.add(C.column, dark, 'body'); M.radii = { F: ax.F.r, R: ax.R.r };
  M.each((s, k) => { M.socket('grip' + k, 'wheel', [s * 0.18, 0, 0]); for (const n of 'FR') { const q = ax[n]; M.joint('wheel' + n + k, null, [s * q.x, q.r, q.z]); M.add(s > 0 ? C.wheels[n] : K.place(C.wheels[n].clone(), { r: [0, Math.PI, 0] }), tyre, 'wheel' + n + k); } });
  M.joint('seat', 'body', [0, 0.63, -0.33]);
}
export const steering = () => ({
  steer: K.merge([K.place(K.ring(0, 0.18, 0.18, 0.03, 0.03, { n: 8, seg: 5, rings: 14 }), { r: [Math.PI / 2, 0, 0] }), K.rbox(0.32, 0.05, 0.025, 0.01, 1), K.ball(0.055, 0.055, 0.03, 10)]),
  column: K.tube([V3(0, 0.9, 0.05), V3(0, 0.78, 0.13), V3(0, 0.62, 0.24)], 0.035, 0.035, { seg: 6, rings: 2 }),
});
export const both = (M, g, m, j, o) => { M.add(g, m, j, o); M.add(K.mirrorX(g), m, j, o); };
// a pipe that opens into a trumpet at its end, and the dark inside of it
export function trumpet(path, r, open, from = 0.45) { const f = (v) => r + (open - r) * sstep(from, 1, v), a = V3(...path.at(-2)), b = V3(...path.at(-1)), d = b.clone().sub(a).normalize();
  const bore = K.ball(open * 0.76, open * 0.76, 0.012, 8); bore.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), d)); return [K.tube(path.map((q) => V3(...q)), f, f, { seg: 10, rings: 7, up: V3(1, 0, 0) }), K.place(bore, { p: b.addScaledVector(d, 0.006) })]; }
const none = new THREE.Object3D();
export function poseKart(M, t, anim = 'idle') {
  const J = M.rest(), roll = (v) => { for (const k of 'LR') { J['wheelF' + k].rotation.x = t * v / (M.radii?.F || 0.36); J['wheelR' + k].rotation.x = t * v / (M.radii?.R || 0.43); } }, steer = (a) => { for (const k of 'LR') { J['wheelF' + k].rotation.order = 'YXZ'; J['wheelF' + k].rotation.y = a; } J.wheel.rotation.z = -a * 2; };
  if (anim === 'drive') { roll(7); const a = Math.sin(t * 1.4) * 0.28; steer(a); J.body.position.y = 0.02 * Math.abs(Math.sin(t * 9)); J.body.rotation.z = a * 0.2; }
  else if (anim === 'drift') { roll(6); const s = Math.sin(t * 1.9), a = Math.sign(s) * Math.min(1, Math.abs(s) * 2); steer(-a * 0.45); J.body.rotation.z = a * 0.13; J.body.position.y = 0.03; }
  else if (anim === 'bounced') { const u = t % BOUNCE_LOOP - 0.12, q = u < 0 ? 0 : u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.9, 3.6); J.body.position.y = -0.1 * q; J.body.scale.set(1 + 0.08 * q, 1 - 0.18 * q, 1 + 0.04 * q); (J.wing || none).rotation.x = -0.35 * (u < 0.1 ? 0 : K.jelly(u - 0.1, 3.4, 3)); for (const [k, s] of [['L', -1], ['R', 1]]) for (const n of 'FR') J['wheel' + n + k].rotation.z = -s * 0.22 * q; }
  else { J.body.position.y = 0.006 * Math.sin(t * 40); (J.wing || none).rotation.x = 0.01 * Math.sin(t * 40 + 1); }
}
// ---------- from pieces/_craft.js: flat faces stay flat and only the bevel turns the light; a picture laid on a shape
export function crisp(g, cos = 0.3) {
  if (g.index) { const h = g.toNonIndexed(); g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(h.attributes)) g.setAttribute(k, a); }
  const p = g.attributes.position, n = p.count, out = new Float32Array(n * 3), F = [], at = new Map(), A = V3(), B = V3(), C = V3();
  for (let i = 0; i < n; i += 3) {
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); const f = B.clone().cross(C), area = f.length() / 2; if (area > 0) f.divideScalar(area * 2); F.push([f, area]);
    for (let j = 0; j < 3; j++) { const k = [p.getX(i + j), p.getY(i + j), p.getZ(i + j)].map((x) => Math.round(x * 2e4)).join(); (at.get(k) || at.set(k, []).get(k)).push(i / 3); }
  }
  // flat neighbours count as one face, however the triangles happen to be cut
  const big = F.map(([f, a]) => a); const plane = new Map(); F.forEach(([f, a], i) => { A.fromBufferAttribute(p, i * 3); const k = [f.x, f.y, f.z].map((x) => Math.round(x * 50)).join() + '|' + Math.round(A.dot(f) * 200); plane.set(k, (plane.get(k) || 0) + a); big[i] = k; });
  const W = big.map((k) => plane.get(k) ** 2);
  for (let i = 0; i < n; i++) {
    const me = F[(i / 3) | 0][0], k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join(), seen = new Set(); A.set(0, 0, 0);
    for (const t of at.get(k)) { if (seen.has(big[t])) continue; if (F[t][0].dot(me) > cos) { seen.add(big[t]); A.addScaledVector(F[t][0], W[t]); } }
    if (A.lengthSq() < 1e-20) A.copy(me); A.normalize(); out.set([A.x, A.y, A.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
// Lay a painted picture on a shape: fn(position, faceNormal) -> [u, v], both 0..1 on the picture. The normal is the face's, so a corner never smears.
export function lay(g, fn) {
  if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, uv = new Float32Array(p.count * 2), A = V3(), B = V3(), C = V3();
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); const f = B.clone().sub(A).cross(C.clone().sub(A)).normalize(); [A, B, C].forEach((q, j) => uv.set(fn(q, f), (i + j) * 2)); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
