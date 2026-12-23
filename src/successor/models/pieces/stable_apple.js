// Mount Apple: a fat, lopsided five-lobed apple dressed for a prize mount, with a satin ribbon round its middle and a gold horseshoe
// for a clasp. The horseshoe is what says "for your mount" and not "fruit".
// The apple is one polar surface r(phi, theta) round its middle, so a bite is just "stop where the mouth begins" and never leaves a hole.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
const RAD = Math.PI / 180;
const C = { teal: '#1fc4b2', tealLo: '#0d8d86', gold: '#ffc931', goldLo: '#e58a12', stem: '#8a4b22', stemLo: '#5a2f16', cream: '#fff1d0', cut: '#d9a05c', leaf: '#8fdc3a', leafLo: '#3f9a2c', flesh: '#fff3cf', fleshLo: '#f4d58c', seed: '#6a3315' };
const MID = 0.166;                       // height of the apple's middle above the floor
const SEG = 30, ROWS = [0, 12, 23, 34, 46, 60, 77, 100, 122, 141, 157, 170, 180];
const key = (l, x) => { let i = 0; while (i < l.length - 2 && x > l[i + 1][0]) i++; const a = l[Math.max(0, i - 1)], b = l[i], c = l[i + 1], d = l[Math.min(l.length - 1, i + 2)]; return K.cr(a[1], b[1], c[1], d[1], clamp((x - b[0]) / (c[0] - b[0]), 0, 1)); };

// ---------- the skin. p = degrees from the stem, u = 0..1 round (0.5 = front)
const PROF = [[0, 0.084], [10, 0.106], [20, 0.146], [31, 0.178], [45, 0.198], [62, 0.206], [82, 0.205], [104, 0.199], [124, 0.191], [142, 0.183], [157, 0.174], [169, 0.156], [180, 0.142]];
// five soft lobes: clear on the shoulder, gone by the middle, a hint of them again near the foot
const radius = (u, p) => { const a = u * TAU, lobe = 0.027 * sstep(4, 26, p) * sstep(84, 30, p) + 0.016 * sstep(105, 150, p) * sstep(180, 156, p); return key(PROF, p) * (1 + lobe * Math.cos(5 * a + Math.PI) + 0.035 * Math.cos(a - 0.9) * sstep(0, 40, p) * sstep(180, 140, p)); };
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
  ROWS.forEach((p, i) => { rows.push(p); if (balls.length && i >= 3 && i <= 8) rows.push((p + ROWS[i + 1]) / 2); });
  const H = rows.length, seg = cols.length - 1, W = seg + 1, G = []; for (const p of rows) for (const u of cols) G.push({ u, p, s: 0 });
  const f = (q) => (balls.length ? clamp(mouth(balls, dirOf(q.u, q.p)), -1, 0.4) - radius(q.u, q.p) : 1);
  if (balls.length) {
    for (const q of G) q.f = f(q);
    const pull = (a, b) => { if (a.s || b.s || a.f < 0 === b.f < 0) return; let lo = 0, hi = 1; const at = (t) => ({ u: mix(a.u, b.u, t), p: mix(a.p, b.p, t) }); for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; (f(at(m)) < 0) === (a.f < 0) ? (lo = m) : (hi = m); } const t = (lo + hi) / 2, w = t < 0.5 ? a : b, q = at(t); if (w.p === 0 || w.p === 180) return; w.nu = q.u; w.np = q.p; w.s = 1; };
    for (let j = 0; j < H; j++) for (let i = 0; i <= seg; i++) { const a = G[j * W + i]; if (i < seg) pull(a, G[j * W + i + 1]); if (j < H - 1) pull(a, G[(j + 1) * W + i]); if (i < seg && j < H - 1) pull(a, G[(j + 1) * W + i + 1]); }
    for (const q of G) if (q.s) { q.u = q.nu; q.p = q.np; q.f = 0; }
  }
  const pos = [], uv = [], A = [], B = []; for (const q of G) { const d = dirOf(q.u, q.p), r = radius(q.u, q.p), m = balls.length ? mouth(balls, d) : 9, v = lean(d.multiplyScalar(q.s ? r : Math.min(r, m))); pos.push(v.x, v.y, v.z); uv.push(q.u * 2, 1 - q.p / 180); }
  const tri = (a, b, c) => { const l = [G[a], G[b], G[c]]; (balls.length && l.reduce((s, q) => s + (q.s ? 0 : Math.sign(q.f)), 0) < 0 ? B : A).push(a, b, c); };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (j < H - 2) tri(a, c, d); if (j) tri(a, d, b); }
  const make = (I) => { if (!I.length) return null; const m = new Map(), P = [], T = [], X = []; for (const i of I) { if (!m.has(i)) { m.set(i, P.length / 3); P.push(...pos.slice(i * 3, i * 3 + 3)); T.push(uv[i * 2], uv[i * 2 + 1]); } X.push(m.get(i)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(X); return K.smooth(g); };
  return [make(A), make(B)];
}
let SKIN = null, LEAF = null, SHOE = null;
const skinMap = () => SKIN ??= K.paint(128, 128, (g, w, h) => { // goes round the apple twice, so the freckles stay fine
  K.vgrad(g, w, h, [[0, '#b99a2c'], [0.06, '#ffdc4a'], [0.13, '#ffc736'], [0.2, '#ff8a2a'], [0.29, '#f0392c'], [0.42, '#e01f2e'], [0.62, '#c4122c'], [0.86, '#8f0b2a'], [0.96, '#a8402a'], [1, '#7c5a22']]);
  // the gold runs down further in some places than in others
  for (const [u, len, a] of [[0.12, 0.3, 0.5], [0.42, 0.22, 0.35], [0.7, 0.34, 0.6]]) for (const o of [-1, 0, 1]) { g.save(); g.translate((u + o) * w, 0.18 * h); g.scale(0.7, 1.3); K.blob(g, 0, 0, len * h * 0.62, '#ffb03a', a); g.restore(); }
  const r = K.rng(11), n = 34; for (let i = 0; i < n; i++) { const x = ((i * 0.618) % 1) * w, y = mix(0.24, 0.84, (i + r() * 0.8) / n) * h, q = 0.62 + r() * 0.4; for (const o of [-w, 0, w]) K.oval(g, x + o, y, q, q, 'rgba(255,226,170,0.62)'); }
});
const leafMap = () => LEAF ??= K.paint(64, 128, (g, w, h) => { // across, and from the tip (top) to the stalk
  g.fillStyle = '#7fd136'; g.fillRect(0, 0, w, h);
  for (const x of [0, w]) { g.save(); g.translate(x, h / 2); g.scale(1, 5); K.blob(g, 0, 0, w * 0.5, '#2f8f2c', 0.85); g.restore(); }
  K.blob(g, w / 2, h * 0.98, w * 0.6, '#3f9a2c', 0.5);
  K.poly(g, [[w / 2 - 3.6, h], [w / 2 - 0.8, h * 0.13], [w / 2 + 0.8, h * 0.13], [w / 2 + 3.6, h]], '#dcf58c');
});
const shoeMap = () => SHOE ??= K.paint(128, 128, (g, w, h) => { // across the bar (front in the left half), and along it
  const q = g.createLinearGradient(0, 0, w, 0); for (const [t, c] of [[0, '#f0a01c'], [0.12, '#ffc931'], [0.38, '#ffc931'], [0.5, '#f0a01c'], [0.75, '#d97a10'], [1, '#f0a01c']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (const d of [0.293, 0.201, 0.112]) for (const v of [0.5 - d, 0.5 + d]) K.oval(g, w * 0.25, v * h, 3.2, 2.1, '#7a3a10');
});
const paintC = (g, fn) => K.tint(g, fn), blend = (a, b, t) => { const A = new THREE.Color(a), B = new THREE.Color(b); return [mix(A.r, B.r, t), mix(A.g, B.g, t), mix(A.b, B.b, t)]; };

// ---------- the parts that stay on the core as well
function stemGeo() { // round, gently bent, swelling to where it was cut
  const c = new THREE.CatmullRomCurve3([V3(0.004, 0.05, 0), V3(0.004, 0.13, 0), V3(-0.014, 0.205, 0.002), V3(-0.054, 0.276, 0.006)], false, 'centripetal'), R = [[0, 0.021], [0.25, 0.017], [0.48, 0.0168], [0.7, 0.021], [0.87, 0.0275], [0.97, 0.0305], [1, 0.0255]], seg = 8;
  const g = K.skinGrid(seg, R.length - 1, (u, v) => { const [t, r] = R[Math.round(v * (R.length - 1))], T = c.getTangent(t), a = V3(0, 0, 1).addScaledVector(T, -T.z).normalize(), b = T.clone().cross(a); return c.getPoint(t).addScaledVector(a, Math.cos(u * TAU) * r).addScaledVector(b, Math.sin(u * TAU) * r); }, { capB: true });
  let i = 0; const body = R.length * (seg + 1); return paintC(g, (x, y) => (i++ >= body ? blend(C.cut, C.cut, 0) : blend(C.stemLo, C.stem, sstep(0.09, 0.22, y))));
}
function leafGeo() { // one thick leaf: rises off the stem, arches over the shoulder and flicks up at the point
  const n = 12, c = new THREE.CatmullRomCurve3([V3(-0.004, 0.168, 0.004), V3(0.034, 0.222, 0.016), V3(0.095, 0.248, 0.036), V3(0.158, 0.224, 0.058), V3(0.212, 0.206, 0.08)], false, 'centripetal'), up = V3(0, -0.56, 0.83);
  const W = [[0, 0.006], [0.12, 0.024], [0.28, 0.058], [0.45, 0.07], [0.62, 0.062], [0.8, 0.036], [0.92, 0.013], [1, 0.0004]], X = [[-1, 1, 0], [-0.5, 1, 0.25], [0, 1, 0.5], [0.5, 1, 0.75], [1, 1, 1], [0.6, -1, 1.2], [-0.6, -1, 1.2], [-1, 1, 1]], P = [], T = [], I = [], m = X.length;
  for (let j = 0; j <= n; j++) { const v = j / n, p = c.getPoint(v), t = c.getTangent(v), sd = up.clone().addScaledVector(t, -up.dot(t)).normalize(), N = sd.clone().cross(t).normalize(), w = Math.max(0, key(W, v)), k = Math.min(1, w / 0.03); for (const [s, f, uu] of X) { const q = p.clone().addScaledVector(sd, s * w).addScaledVector(N, 0.3 * w * Math.pow(Math.abs(s), 1.5) + f * k * mix(0.001, 0.0105, 1 - s * s)); P.push(q.x, q.y, q.z); T.push(uu, v); } }
  for (let j = 0; j < n; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i, b = a + 1; I.push(a, b, a + m, b, b + m, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  let vol = 0; const a = V3(), b = V3(), d = V3(); for (let i = 0; i < I.length; i += 3) { a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3); d.fromArray(P, I[i + 2] * 3); vol += a.dot(b.cross(d)); } if (vol < 0) K.flip(g);
  return K.smooth(g);
}
const bandP = (u) => 93 + 6 * Math.cos((u - 0.5) * TAU); // the ribbon sits low at the front
function ribbonGeo() {
  const X = [[-8.6, -0.006], [-6.2, 0.0085], [0, 0.0135], [6.2, 0.0085], [8.6, -0.006]], P = [], I = [], w = X.length;
  for (let i = 0; i < SEG; i++) for (const [dp, o] of X) { const u = i / SEG, v = skinAt(u, bandP(u) + dp, o); P.push(v.x, v.y, v.z); }
  for (let i = 0; i < SEG; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k, b = ((i + 1) % SEG) * w + k; I.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I);
  const q = K.crease(g, 75).toNonIndexed(), a = q.attributes.position, CO = []; for (let i = 0; i < a.count; i += 3) { const h = [0, 1, 2].map((k) => a.getY(i + k)), f = ((i / 3) | 0) % 8; const c = f > 1 && f < 6 ? blend(C.teal, C.teal, 0) : blend(C.cream, C.cream, 0); for (const k of h) CO.push(...c); }
  q.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); return K.weld(q); // cream piping on both edges
}
function bowGeo() { // the ribbon is tied at the back: two plump loops, two tails and a knot, all lying on the skin
  const at = (du, dp, o) => skinAt(du, bandP(du) + dp, o), n = dirOf(0, bandP(0)), one = (c0, c1, u0, u1) => (x) => blend(c0, c1, sstep(u0, u1, Math.abs(x)));
  const loop = (s) => paintC(K.tube([at(0.004 * s, 0, 0.02), at(0.03 * s, -3, 0.027), at(0.062 * s, -6, 0.026), at(0.088 * s, -7.5, 0.017)], (v) => key([[0, 0.012], [0.3, 0.025], [0.65, 0.036], [0.88, 0.028], [1, 0.01]], v), (v) => key([[0, 0.012], [0.5, 0.016], [0.88, 0.012], [1, 0.005]], v), { seg: 6, rings: 5, up: n }), one(C.tealLo, C.teal, 0.012, 0.05));
  const tail = (s) => paintC(K.tube([at(0.003 * s, 2, 0.016), at(0.016 * s, 14, 0.016), at(0.036 * s, 25, 0.012)], (v) => mix(0.01, 0.019, v), 0.007, { seg: 4, rings: 2, up: n }), (x, y) => blend(C.teal, C.tealLo, 0.35));
  const k = at(0, 0, 0.024), knot = paintC(K.place(K.ball(0.018, 0.021, 0.015, 6), { p: k }), () => blend(C.cream, C.cream, 0));
  return K.merge([loop(1), loop(-1), tail(1), tail(-1), knot]);
}
function shoeGeo() { // a fat flat horseshoe, open end up, bent to the apple, with the ribbon running behind it
  const A = [-146, -141, -130]; for (let i = 0; i <= 10; i++) A.push(-112 + i * 22.4); A.push(130, 141, 146); // close rings at the ends, so they round off
  const L = A.map((d) => { const a = d * RAD, x = Math.sin(a) * 0.066, y = -Math.cos(a) * 0.072 + 0.002; return skinAt(0.5 + Math.asin(x / 0.205) / TAU, bandP(0.5) - y / 0.198 / RAD, 0.0165); });
  const n = A.length - 1, e = (v) => { const i = Math.round(v * n); return [0.5, 0.84, 1][Math.min(i, n - i)] ?? 1; }, w = (v) => 0.0225 * mix(1, 1.16, sstep(0.2, 0.5, Math.min(v, 1 - v))) * e(v);
  return K.tube(L, w, (v) => 0.0165 * e(v), { seg: 8, rings: n, up: V3(0, 0, 1) });
}
function coreGeo() { // what is left: a waisted core with a cap of skin top and bottom
  const L = [[0, 0.078], [0.05, 0.104], [0.088, 0.142], [0.1, 0.126, 1], [0.066, 0.088], [0.045, 0.02], [0.05, -0.05], [0.074, -0.112], [0.088, -0.13, 1], [0.076, -0.158], [0.044, -0.166], [0, -0.136]].reverse().map((q, i, a) => [q[0], q[1], q[2]]);
  const n = 20, P = [], I = [], CO = [], rows = []; L.forEach((q, i) => { rows.push([q[0], q[1], i]); if (q[2]) rows.push([q[0], q[1], i + 0.5]); });
  for (const [r, y, i] of rows) { const pale = i > 3 && i < 8.4, c = pale ? blend(C.fleshLo, C.flesh, sstep(0.05, 0.08, Math.abs(r)) * 0.5 + 0.5) : y > 0 ? blend('#ff9a34', '#f03a34', sstep(0.05, 0.1, r)) : blend('#8a5a24', '#b3152f', sstep(0.03, 0.075, r)); for (let k = 0; k < n; k++) { const a = k / n * TAU, w = 1 + 0.07 * Math.cos(5 * a) * sstep(0.02, 0.08, r); const v = lean(V3(Math.sin(a) * r * w, y, Math.cos(a) * r * w)); P.push(v.x, v.y, v.z); CO.push(...c); } }
  for (let j = 0; j < rows.length - 1; j++) { if (rows[j][2] === 3 && rows[j + 1][2] === 3.5) continue; for (let k = 0; k < n; k++) { const a = j * n + k, b = j * n + (k + 1) % n; I.push(a, b, b + n, a, b + n, a + n); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); g.setIndex(I); g.computeVertexNormals();
  const seeds = [0.35, -0.55, 2.4].map((a) => paintC(K.place(K.ball(0.0125, 0.024, 0.009, 6), { p: [Math.sin(a) * 0.045, -0.004, Math.cos(a) * 0.045], r: [0, a, 0] }), () => blend(C.seed, C.seed, 0)));
  return K.merge([g, ...seeds]);
}

// ---------- the apple. joints: spin (the node the game looks for) > apple > ribbon > clasp
const M_ = { skin: () => K.mat('#ffffff', { finish: 'gloss', map: skinMap(), spec: 0.8, sharp: 44, env: 0.12, rim: 0.26 }), pale: () => K.mat('#ffffff', { finish: 'satin', spec: 0.06 }), leaf: () => K.mat('#ffffff', { finish: 'satin', map: leafMap() }), trim: () => K.mat('#ffffff', { finish: 'satin' }), gold: () => K.mat('#ffffff', { finish: 'gloss', map: shoeMap(), spec: 0.55, sharp: 34, env: 0.12 }) };
export function apple({ states = false } = {}) {
  const M = new K.Model('mount_apple'), skin = M_.skin(); M.joint('spin', null, [0, 0.2, 0]); M.joint('apple', 'spin', [0, MID - 0.2, 0]);
  M.add(flesh([])[0], skin, M.joint('state0', 'apple'), { name: 'whole' });
  const top = M.joint('top', 'apple'); M.add(stemGeo(), M_.trim(), top, { name: 'stem' }); M.add(leafGeo(), M_.leaf(), top, { name: 'leaf' });
  const rib = M.joint('ribbon', 'apple'); M.add(K.merge([ribbonGeo(), bowGeo()]), M_.trim(), rib, { name: 'band' });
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
  blurb: 'A fat, lopsided apple blushing from gold to red, with a bent stem and one curling leaf. It wears a teal ribbon, tied in a bow at the back, with a gold horseshoe in front, so you know it is for your mount.',
  build: () => apple(), animate, anims: ['idle'],
  hitbox: [{ type: 'sphere', size: [0.2], pos: [0, 0.2, 0], note: 'the tossed prop, same radius as now' }],
  views: [
    { label: 'On the ground', build: () => apple({ states: true }), animate, anims: ['idle', 'eaten'] },
    { label: "In Pip's hand", build: buildHeld, animate: animateHeld, anims: ['idle'], hitbox: [] },
  ],
  notes: 'Prop: `spin` (y 0.2) is the node PhysProp looks up, as before. The bare model is apple() with no arguments; apple({ states: true }) adds the bitten states state1 to state3, the core (state4) and six flying bits, used only by the `eaten` animation. The game destroys the prop at the mouth today, so eating it bite by bite would need new code there. `ribbon` and `clasp` are separate joints so the ribbon can slip off.',
};
