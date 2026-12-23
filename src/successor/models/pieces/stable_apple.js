// Mount Apple: a fat, lopsided five-lobed apple dressed for a prize mount, with a satin ribbon round its middle and a gold horseshoe
// for a clasp. The horseshoe is what says "for your mount" and not "fruit".
// The apple is one polar surface r(phi, theta) round its middle, so a bite is just "stop where the mouth begins" and never leaves a hole.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
const RAD = Math.PI / 180;
const C = { teal: '#1fc4b2', tealLo: '#0d8d86', gold: '#ffc931', goldLo: '#e58a12', stem: '#8a4b22', stemLo: '#5a2f16', cream: '#fff1d0', cut: '#d9a05c', leaf: '#8fdc3a', leafLo: '#3f9a2c', flesh: '#fff3cf', fleshLo: '#f4d58c', seed: '#6a3315' };
const MID = 0.166;                       // height of the apple's middle above the floor
const SEG = 25, ROWS = [0, 11, 22, 33, 46, 62, 84, 108, 132, 153, 169, 180];
const key = (l, x) => { let i = 0; while (i < l.length - 2 && x > l[i + 1][0]) i++; const a = l[Math.max(0, i - 1)], b = l[i], c = l[i + 1], d = l[Math.min(l.length - 1, i + 2)]; return K.cr(a[1], b[1], c[1], d[1], clamp((x - b[0]) / (c[0] - b[0]), 0, 1)); };

// ---------- the skin. p = degrees from the stem, u = 0..1 round (0.5 = front)
const PROF = [[0, 0.078], [9, 0.098], [18, 0.142], [28, 0.176], [41, 0.196], [58, 0.203], [78, 0.202], [98, 0.196], [119, 0.187], [140, 0.18], [158, 0.172], [171, 0.15], [180, 0.136]];
const radius = (u, p) => { const a = u * TAU, lobe = 0.06 * sstep(8, 30, p) * (1 - 0.6 * sstep(32, 80, p)) * sstep(180, 164, p) + 0.045 * sstep(100, 160, p) * sstep(180, 164, p); return key(PROF, p) * (1 + lobe * Math.cos(5 * a + Math.PI) + 0.035 * Math.cos(a - 0.9) * sstep(0, 40, p) * sstep(180, 150, p)); };
const dirOf = (u, p) => V3(-Math.sin(u * TAU) * Math.sin(p * RAD), Math.cos(p * RAD), -Math.cos(u * TAU) * Math.sin(p * RAD));
const lean = (v) => { const s = sstep(-0.15, 0.17, v.y); v.x += v.y * 0.09; v.y += v.x * 0.11 * s; return v; }; // the lopsided bit: one shoulder up
const skinAt = (u, p, out = 0) => lean(dirOf(u, p).multiplyScalar(radius(u, p) + out));

// bites: rows of round "teeth", each a ball [u, p, distance from the middle, radius]
const BITES = [
  [[0.555, 78, 0.23, 0.08], [0.635, 66, 0.225, 0.084], [0.71, 80, 0.225, 0.08], [0.59, 104, 0.225, 0.078], [0.675, 106, 0.225, 0.078], [0.632, 90, 0.215, 0.085]],
  [[0.29, 80, 0.225, 0.08], [0.365, 66, 0.225, 0.084], [0.445, 78, 0.225, 0.08], [0.325, 106, 0.225, 0.078], [0.41, 105, 0.225, 0.078], [0.368, 90, 0.215, 0.085]],
  [[0.505, 88, 0.2, 0.08], [0.78, 80, 0.21, 0.09], [0.21, 82, 0.21, 0.09], [0.8, 108, 0.215, 0.08], [0.2, 110, 0.215, 0.08], [0.51, 64, 0.215, 0.07], [0.51, 114, 0.215, 0.07]],
].map((l) => l.map(([u, p, d, r]) => [dirOf(u, p).multiplyScalar(d), r]));
function mouth(balls, d) { let m = 9; for (const [c, r] of balls) { const b = d.dot(c), q = b * b - c.lengthSq() + r * r; if (q > 0 && b > 0) m = Math.min(m, b - Math.sqrt(q)); } return m; }

// one grid for every state. Points next to a bite slide onto its edge, so the edge is a clean line and not a staircase
function flesh(balls, fine = []) { // fine: spans [u0, u1] that get twice the columns
  const cols = [], rows = [], n0 = balls.length ? 20 : SEG, near = (u) => fine.some(([a, b]) => u >= a - 1e-6 && u < b - 1e-6);
  for (let i = 0; i < n0; i++) { cols.push(i / n0); if (near(i / n0)) cols.push((i + 0.5) / n0); } cols.push(1);
  ROWS.forEach((p, i) => { rows.push(p); if (balls.length && i >= 3 && i <= 7) rows.push((p + ROWS[i + 1]) / 2); });
  const H = rows.length, seg = cols.length - 1, W = seg + 1, G = []; for (const p of rows) for (const u of cols) G.push({ u, p, s: 0 });
  const f = (q) => (balls.length ? clamp(mouth(balls, dirOf(q.u, q.p)), -1, 0.4) - radius(q.u, q.p) : 1);
  if (balls.length) {
    for (const q of G) q.f = f(q);
    const pull = (a, b) => { if (a.s || b.s || a.f < 0 === b.f < 0) return; let lo = 0, hi = 1; const at = (t) => ({ u: mix(a.u, b.u, t), p: mix(a.p, b.p, t) }); for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; (f(at(m)) < 0) === (a.f < 0) ? (lo = m) : (hi = m); } const t = (lo + hi) / 2, w = t < 0.5 ? a : b, q = at(t); if (w.p === 0 || w.p === 180) return; w.nu = q.u; w.np = q.p; w.s = 1; };
    for (let j = 0; j < H; j++) for (let i = 0; i <= seg; i++) { const a = G[j * W + i]; if (i < seg) pull(a, G[j * W + i + 1]); if (j < H - 1) pull(a, G[(j + 1) * W + i]); if (i < seg && j < H - 1) pull(a, G[(j + 1) * W + i + 1]); }
    for (const q of G) if (q.s) { q.u = q.nu; q.p = q.np; q.f = 0; }
  }
  const pos = [], uv = [], A = [], B = []; for (const q of G) { const d = dirOf(q.u, q.p), r = radius(q.u, q.p), m = balls.length ? mouth(balls, d) : 9, v = lean(d.multiplyScalar(q.s ? r : Math.min(r, m))); pos.push(v.x, v.y, v.z); uv.push(q.u, 1 - q.p / 180); }
  const tri = (a, b, c) => { const l = [G[a], G[b], G[c]]; (balls.length && l.reduce((s, q) => s + (q.s ? 0 : Math.sign(q.f)), 0) < 0 ? B : A).push(a, b, c); };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (j < H - 2) tri(a, c, d); if (j) tri(a, d, b); }
  const make = (I) => { if (!I.length) return null; const m = new Map(), P = [], T = [], X = []; for (const i of I) { if (!m.has(i)) { m.set(i, P.length / 3); P.push(...pos.slice(i * 3, i * 3 + 3)); T.push(uv[i * 2], uv[i * 2 + 1]); } X.push(m.get(i)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(X); return K.smooth(g); };
  return [make(A), make(B)];
}
let SKIN = null;
const skinMap = () => SKIN ??= K.paint(128, 128, (g, w, h) => {
  K.vgrad(g, w, h, [[0, '#a8902a'], [0.05, '#ffd23e'], [0.13, '#ffbd30'], [0.21, '#fb7426'], [0.31, '#e62a2a'], [0.55, '#d0142c'], [0.85, '#960c2a'], [0.95, '#a8402a'], [1, '#7c5a22']]);
  // the golden cheek runs down further in some places than in others
  for (const [u, len, a] of [[0.12, 0.36, 0.55], [0.3, 0.26, 0.35], [0.52, 0.24, 0.3], [0.68, 0.42, 0.7], [0.9, 0.3, 0.4]]) { g.save(); g.translate(u * w, 0.2 * h); g.scale(0.36, 1.3); K.blob(g, 0, 0, len * h * 0.62, '#ffb03a', a); g.restore(); }
  // the window: a soft rounded pane and a small one under it, front left and back left
  for (const o of [0, 0.5]) { g.save(); g.translate((0.375 + o) % 1 * w, 0.315 * h); g.rotate(0.14); g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.roundRect(-9.5, -8.5, 19, 17, 6.5); g.fill(); g.fillStyle = 'rgba(255,252,240,0.93)'; g.beginPath(); g.roundRect(-7.5, -6.5, 15, 11.5, 5); g.fill(); g.beginPath(); g.ellipse(-4.5, 9.6, 2.7, 2.3, 0, 0, TAU); g.fill(); g.restore(); }
});
const paintC = (g, fn) => K.tint(g, fn), blend = (a, b, t) => { const A = new THREE.Color(a), B = new THREE.Color(b); return [mix(A.r, B.r, t), mix(A.g, B.g, t), mix(A.b, B.b, t)]; };

// ---------- the parts that stay on the core as well
function stemGeo() { // fat, bent, flared where it was cut
  const g = K.tube([V3(0, 0.055, 0), V3(0.004, 0.13, 0), V3(-0.018, 0.21, 0), V3(-0.062, 0.282, 0.004)], (v) => mix(0.02, 0.031, sstep(0.45, 1, v)), (v) => mix(0.02, 0.031, sstep(0.45, 1, v)), { seg: 6, rings: 4, up: V3(0, 0, 1) });
  return paintC(g, (x, y, z, nx, ny) => (y > 0.262 && ny > 0.6 ? blend(C.cut, C.cut, 0) : blend(C.stemLo, C.stem, sstep(0.09, 0.2, y))));
}
function leafGeo() { // one leaf, rising off the stem and curling over at the tip, folded a little along the middle
  const n = 7, P = [], I = [], c = new THREE.CatmullRomCurve3([V3(-0.006, 0.17, 0.004), V3(0.04, 0.228, 0.016), V3(0.105, 0.25, 0.04), V3(0.168, 0.226, 0.06), V3(0.196, 0.18, 0.066)]), up = V3(0, -0.62, 0.78);
  const put = (v) => P.push(v.x, v.y, v.z), W = (v) => 0.068 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.85))), 0.85) + mix(0.009, 0.002, v);
  for (let j = 0; j <= n; j++) { const v = j / n, p = c.getPoint(v), T = c.getTangent(v), sd = up.clone().addScaledVector(T, -up.dot(T)).normalize(), N = sd.clone().cross(T).normalize(); if (N.y < 0 && v < 0.5) N.negate(); if (v >= 0.5 && N.dot(V3(1, 1, 0)) < 0) N.negate(); const w = W(v), th = 0.009; put(p.clone().addScaledVector(sd, w).addScaledVector(N, 0.24 * w)); put(p.clone().addScaledVector(N, th)); put(p.clone().addScaledVector(sd, -w).addScaledVector(N, 0.24 * w)); put(p.clone().addScaledVector(N, -th)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) { const a = j * 4 + i, b = j * 4 + (i + 1) % 4; I.push(a, a + 4, b, b, a + 4, b + 4); } I.push(0, 1, 2, 0, 2, 3); const e = n * 4; I.push(e, e + 2, e + 1, e, e + 3, e + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I);
  let vol = 0; const a = V3(), b = V3(), d = V3(); for (let i = 0; i < I.length; i += 3) { a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3); d.fromArray(P, I[i + 2] * 3); vol += a.dot(b.cross(d)); } if (vol < 0) K.flip(g);
  const q = K.crease(g, 55); const mid = c.getPoints(24); return paintC(q, (x, y, z) => { let m = 9; for (const p of mid) m = Math.min(m, Math.hypot(p.x - x, p.y - y, p.z - z)); return blend(C.leaf, C.leafLo, sstep(0.004, 0.06, m) * 0.75); });
}
const bandP = (u) => 93 + 6 * Math.cos((u - 0.5) * TAU); // the ribbon sits low at the front
function ribbonGeo() {
  const X = [[-8.6, -0.004], [-6, 0.0095], [6, 0.0095], [8.6, -0.004]], P = [], I = [], w = X.length;
  for (let i = 0; i < SEG; i++) for (const [dp, o] of X) { const u = i / SEG, v = skinAt(u, bandP(u) + dp, o); P.push(v.x, v.y, v.z); }
  for (let i = 0; i < SEG; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k, b = ((i + 1) % SEG) * w + k; I.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I);
  const q = K.crease(g, 20).toNonIndexed(), a = q.attributes.position, CO = []; for (let i = 0; i < a.count; i += 3) { const h = [0, 1, 2].map((k) => a.getY(i + k)), f = ((i / 3) | 0) % 6; const c = f === 2 || f === 3 ? blend(C.teal, C.teal, 0) : blend(C.cream, C.cream, 0); for (const k of h) CO.push(...c); }
  q.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); return K.weld(q); // cream piping on both edges
}
function shoeGeo() { // a fat flat horseshoe, open end up, bent to the apple, with the ribbon running behind it
  const L = []; for (let i = 0; i <= 10; i++) { const a = (-140 + i * 28) * RAD, x = Math.sin(a) * 0.068, y = -Math.cos(a) * 0.074 + 0.002; L.push(skinAt(0.5 + Math.asin(x / 0.205) / TAU, bandP(0.5) - y / 0.198 / RAD, 0.014)); }
  const w = (v) => { const e = Math.min(v, 1 - v); return 0.0245 * mix(0.98, 1.14, sstep(0.1, 0.5, e)) * mix(0.6, 1, sstep(0, 0.09, e)); };
  const g = K.tube(L, w, (v) => 0.0165 * mix(0.6, 1, sstep(0, 0.09, Math.min(v, 1 - v))), { seg: 6, rings: 9, up: V3(0, 0, 1) });
  return paintC(g, (x, y, z, nx, ny, nz) => blend(C.goldLo, C.gold, sstep(-0.2, 0.4, nz + ny * 0.3)));
}
function coreGeo() { // what is left: a waisted core with a cap of skin top and bottom
  const L = [[0, 0.078], [0.05, 0.104], [0.088, 0.142], [0.1, 0.126, 1], [0.066, 0.088], [0.045, 0.02], [0.05, -0.05], [0.074, -0.112], [0.088, -0.13, 1], [0.076, -0.158], [0.044, -0.166], [0, -0.136]].reverse().map((q, i, a) => [q[0], q[1], q[2]]);
  const n = 12, P = [], I = [], CO = [], rows = []; L.forEach((q, i) => { rows.push([q[0], q[1], i]); if (q[2]) rows.push([q[0], q[1], i + 0.5]); });
  for (const [r, y, i] of rows) { const pale = i > 3 && i < 8.4, c = pale ? blend(C.fleshLo, C.flesh, sstep(0.05, 0.08, Math.abs(r)) * 0.5 + 0.5) : y > 0 ? blend('#ff9a34', '#f03a34', sstep(0.05, 0.1, r)) : blend('#8a5a24', '#b3152f', sstep(0.03, 0.075, r)); for (let k = 0; k < n; k++) { const a = k / n * TAU, w = 1 + 0.07 * Math.cos(5 * a) * sstep(0.02, 0.08, r); const v = lean(V3(Math.sin(a) * r * w, y, Math.cos(a) * r * w)); P.push(v.x, v.y, v.z); CO.push(...c); } }
  for (let j = 0; j < rows.length - 1; j++) { if (rows[j][2] === 3 && rows[j + 1][2] === 3.5) continue; for (let k = 0; k < n; k++) { const a = j * n + k, b = j * n + (k + 1) % n; I.push(a, b, b + n, a, b + n, a + n); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); g.setIndex(I); g.computeVertexNormals();
  const seeds = [0.35, -0.55, 2.4].map((a) => paintC(K.place(K.ball(0.0125, 0.024, 0.009, 6), { p: [Math.sin(a) * 0.045, -0.004, Math.cos(a) * 0.045], r: [0, a, 0] }), () => blend(C.seed, C.seed, 0)));
  return K.merge([g, ...seeds]);
}

// ---------- the apple. joints: spin (the node the game looks for) > apple > ribbon > clasp
const M_ = { skin: () => K.mat('#ffffff', { finish: 'gloss', map: skinMap(), spec: 0.28, sharp: 60, env: 0.1, rim: 0.2 }), pale: () => K.mat('#ffffff', { finish: 'satin', spec: 0.06 }), trim: () => K.mat('#ffffff', { finish: 'satin' }), gold: () => K.mat('#ffffff', { finish: 'gloss', spec: 0.55, sharp: 34, env: 0.12 }) };
export function apple({ states = false } = {}) {
  const M = new K.Model('mount_apple'), skin = M_.skin(); M.joint('spin', null, [0, 0.2, 0]); M.joint('apple', 'spin', [0, MID - 0.2, 0]);
  M.add(flesh([])[0], skin, M.joint('state0', 'apple'), { name: 'whole' });
  M.add(K.merge([stemGeo(), leafGeo()]), M_.trim(), M.joint('top', 'apple'), { name: 'stemAndLeaf' });
  const rib = M.joint('ribbon', 'apple'); M.add(ribbonGeo(), M_.trim(), rib, { name: 'band' });
  const piv = skinAt(0.5, bandP(0.5), 0.016), cl = M.joint('clasp', 'ribbon', piv.toArray()); M.add(shoeGeo().translate(-piv.x, -piv.y, -piv.z), M_.gold(), cl, { name: 'horseshoe' });
  if (states) {
    for (let s = 1; s <= 3; s++) { const [a, b] = flesh(BITES.slice(0, s).flat(), [[[0.5, 0.75]], [[0.25, 0.75]], [[0.15, 0.85]]][s - 1]), j = M.joint('state' + s, 'apple'); M.add(a, skin, j, { name: 'skin' + s }); M.add(paintC(b, (x, y, z) => blend(C.fleshLo, C.flesh, sstep(0.105, 0.175, Math.hypot(x, y, z)))), M_.pale(), j, { name: 'flesh' + s }); }
    M.add(coreGeo(), M_.pale(), M.joint('state4', 'apple'), { name: 'core' });
    for (let i = 0; i < 6; i++) M.add(paintC(K.lumpy(new THREE.IcosahedronGeometry(0.016 + (i % 3) * 0.004, 0), (v) => { v.y *= 0.7; }), () => blend(i % 3 ? C.flesh : '#ee3036', C.flesh, 0)), M_.pale(), M.joint('bit' + i), { name: 'bitMesh' + i });
    show(M.J, 0); for (let i = 0; i < 6; i++) M.J['bit' + i].removeFromParent();
  }
  return M.root;
}
// only the state you see is in the scene, so the rest cost nothing
function put(J, n, on) { const o = J[n]; if (!o) return; if (on && !o.parent) J.apple.add(o); else if (!on && o.parent) o.parent.remove(o); }
function show(J, s) { for (let i = 0; i <= 4; i++) put(J, 'state' + i, i === s); }

// ---------- 0: on the ground. It rests, as the game's prop does; only the leaf stirs
const LOOP = 4.6, BITE = [0.75, 1.35, 1.95, 2.5];
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest(), e = anim === 'eaten';
  J.top.rotation.z = K.wave(t, 0.4) * 0.03;
  if (!J.state1) { J.spin.rotation.z = K.wave(t, 0.2) * 0.012; return; }
  show(J, 0); for (let i = 0; i < 6; i++) J['bit' + i].removeFromParent(); if (!e) return;
  const u = ((t % LOOP) + LOOP) % LOOP; let s = 0; for (const b of BITE) if (u >= b) s++;
  show(J, u > 4.05 ? 0 : s); // back again, whole, for the next loop
  const last = s ? u - BITE[s - 1] : 9, jolt = Math.exp(-last * 9) * Math.sin(Math.min(last * 26, 30)); J.apple.rotation.z = jolt * 0.14 * (s % 2 ? 1 : -1); J.apple.rotation.x = -jolt * 0.1; J.apple.scale.set(1 + jolt * 0.06, 1 - jolt * 0.07, 1 + jolt * 0.06);
  // the ribbon slips off before the first bite and lies round the foot, horseshoe flat on the floor
  const f = sstep(0.25, 0.6, u), back = u > 4.05; if (!back) { J.ribbon.position.y = -0.123 * f * f; J.ribbon.rotation.x = -0.1 * f; J.ribbon.scale.set(1 + 0.06 * f, 1, 1 + 0.06 * f); J.clasp.rotation.x = -1.44 * f * f; J.clasp.position.y += 0.012 * f; J.clasp.position.z += 0.02 * f; }
  const out = sstep(3.75, 4.0, u), pop = back ? 1 - Math.exp(-(u - 4.05) * 11) * Math.cos((u - 4.05) * 20) : 1 - out; J.spin.scale.setScalar(Math.max(0.001, pop)); J.spin.position.y = 0.2 * Math.max(0.001, pop);
  for (let i = 0; i < 6; i++) { const b = BITE[(i / 2) | 0], q = u - b, j = J['bit' + i]; if (q < 0 || back) continue; const sd = i % 2 ? 1 : -1, a = [0.7, 0.2, -0.7, -0.2, 0.9, -0.95][i], d = 0.24 + Math.min(q, 0.42) * (0.3 + (i % 3) * 0.12), h = Math.max(0.012, 0.24 + q * 0.75 - q * q * 3.4); g.add(j); j.position.set(Math.sin(a) * d, h, Math.cos(a) * d); j.rotation.set(Math.min(q, 0.42) * 9 * sd, i, 0); j.scale.setScalar(1 - out); }
}

// ---------- 1: in Pip's hand, sitting on top of his mitten
const qh = new THREE.Quaternion(), qg = new THREE.Quaternion(), up = V3();
function buildHeld() { const pip = makePip(), g = new THREE.Group(), a = apple(); pip.J.handR.add(a); g.add(pip.root); g.userData.pip = pip; g.userData.item = a; animateHeld(g, 0, { dt: 9 }); return g; }
function animateHeld(g, t, { dt }) {
  const { pip, item } = g.userData; pip.pose(t, 'hold', dt); g.updateWorldMatrix(true, true); pip.J.handR.getWorldQuaternion(qh).invert(); g.getWorldQuaternion(qg);
  item.quaternion.copy(qh).multiply(qg).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.12, -0.05))); item.position.copy(up.set(0, 0.098, 0.03).applyQuaternion(qg).applyQuaternion(qh)); item.userData.J.top.rotation.z = K.wave(t, 0.4) * 0.03;
}

export default {
  id: 'stable_apple', label: 'Mount Apple', family: 'Food',
  blurb: 'A fat, lopsided apple blushing from gold to red, with a bent stem and one curling leaf. It wears a teal ribbon with a gold horseshoe, so you know it is for your mount.',
  build: () => apple(), animate, anims: ['idle'],
  hitbox: [{ type: 'sphere', size: [0.2], pos: [0, 0.2, 0], note: 'the tossed prop, same radius as now' }],
  views: [
    { label: 'On the ground', build: () => apple({ states: true }), animate, anims: ['idle', 'eaten'] },
    { label: "In Pip's hand", build: buildHeld, animate: animateHeld, anims: ['idle'], hitbox: [] },
  ],
  notes: 'Prop: `spin` (y 0.2) is the node PhysProp looks up, as before. The bare model is apple() with no arguments; apple({ states: true }) adds the bitten states state1 to state3, the core (state4) and six flying bits, used only by the `eaten` animation. The game destroys the prop at the mouth today, so eating it bite by bite would need new code there. `ribbon` and `clasp` are separate joints so the ribbon can slip off.',
};
