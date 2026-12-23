// Bounder Toad: a broad, soft toad you ride. One skinned mesh carries the whole animal; the legs are solved from where the feet stand,
// so when the body sinks the haunches fold and load like springs, and when it leaps they snap straight.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, clamp, mix, sstep, TAU } = K;
const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const C = { top: '#93dd45', green: '#63c044', deep: '#46a83e', wart: '#4aa53d', cream: '#fff0c0', creamLo: '#e8c585', web: '#ffd45e', webLo: '#e0a23c', mouth: '#7c2340', lip: '#2c5a35', tongue: '#ff7f9c', pink: '#ff79b4', pinkHi: '#ff9ac8', trim: '#c4336f', thread: '#fff4d6', gold: '#ffc83a', blush: '#ff9d6b' };

// ---------- the two clay bodies: green back and head over a cream jaw and belly. Where they meet is the mouth and the belly line.
const GREEN = [
  { t: 'ball', p: [0, 0.6, -0.2], r: [0.56, 0.4, 0.56], rot: [-0.22, 0, 0], k: 0.1 },
  { t: 'ball', p: [0, 0.44, -0.5], r: [0.4, 0.28, 0.3], k: 0.2 },
  { t: 'ball', p: [0, 0.77, 0.3], r: [0.63, 0.235, 0.42], rot: [0.05, 0, 0], k: 0.16 },
  { t: 'ball', p: [0, 0.69, 0.5], r: [0.34, 0.15, 0.24], k: 0.12 },
  { t: 'ball', p: [0.36, 1.0, 0.27], r: [0.2, 0.21, 0.2], k: 0.13 },
  { t: 'ball', p: [-0.36, 1.0, 0.27], r: [0.2, 0.21, 0.2], k: 0.13 },
];
const CREAM = [
  { t: 'ball', p: [0, 0.39, -0.08], r: [0.53, 0.32, 0.54], k: 0.1 },
  { t: 'ball', p: [0, 0.49, 0.3], r: [0.55, 0.22, 0.4], k: 0.14 },
  { t: 'ball', p: [0, 0.38, 0.36], r: [0.4, 0.22, 0.31], k: 0.14 },
  { t: 'ball', p: [0.4, 0.57, 0.27], r: [0.19, 0.16, 0.24], k: 0.1 },
  { t: 'ball', p: [-0.4, 0.57, 0.27], r: [0.19, 0.16, 0.24], k: 0.1 },
];
// the same clay as a distance function, so straps, warts and lids can be laid exactly on the skin
const field = (parts) => {
  const L = parts.map((q) => ({ ...q, e: q.rot && new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...q.rot)).invert().elements }));
  return (X, Y, Z) => { let d = 1e3; for (const q of L) { let x = X - q.p[0], y = Y - q.p[1], z = Z - q.p[2]; const e = q.e; if (e) { const a = e[0] * x + e[4] * y + e[8] * z, b = e[1] * x + e[5] * y + e[9] * z; z = e[2] * x + e[6] * y + e[10] * z; x = a; y = b; } const [a, b, c] = q.r, k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c)), s = k1 < 1e-9 ? -0.2 : (k0 * (k0 - 1)) / k1, h = Math.max(q.k - Math.abs(s - d), 0) / q.k; d = Math.min(d, s) - h * h * q.k * 0.25; } return d; };
};
const fG = field(GREEN), fC = field(CREAM), fA = (x, y, z) => Math.min(fG(x, y, z), fC(x, y, z));
// from outside toward `c` along -dir: the first point on the skin
const hit = (f, c, dir) => { let s = 1.5; for (let i = 0; i < 40; i++) { const d = f(c.x + dir.x * s, c.y + dir.y * s, c.z + dir.z * s); if (d < 0.0008) break; s -= d * 0.9; if (s < 0) { s = 0; break; } } return s; };
const normal = (f, p) => { const e = 0.004; return V3(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize(); };
const onto = (f, p, n = 4) => { for (let i = 0; i < n; i++) p.addScaledVector(normal(f, p), -f(p.x, p.y, p.z)); return p; };

// drop triangles buried in the other body, which nobody can ever see
const cull = (g, f, deep = -0.07, keep = null) => { const p = g.attributes.position, d = [], I = g.index.array, o = []; for (let i = 0; i < p.count; i++) d.push(f(p.getX(i), p.getY(i), p.getZ(i))); for (let i = 0; i < I.length; i += 3) if (Math.max(d[I[i]], d[I[i + 1]], d[I[i + 2]]) > deep || (keep && keep(p, I[i]))) o.push(I[i], I[i + 1], I[i + 2]); g.setIndex(o); return g; };
const underBack = (x, y, z) => Math.min(fC(x, y, z), y > 0.8 && Math.abs(x) < 0.3 && Math.abs(z + 0.2) < 0.16 ? -1 : 1); // also hidden: the skin under the saddle
const paintC = (g, c) => K.tint(g, () => c);
const lerpC = (() => { const a = new THREE.Color(), b = new THREE.Color(); return (x, y, t) => { a.set(x); b.set(y); a.lerp(b, clamp(t, 0, 1)); return [a.r, a.g, a.b]; }; })();
const skinTone = (x, y, z, nx, ny) => { const t = clamp(sstep(0.0, 1.05, y) * 0.75 + ny * 0.3, 0, 1); return t < 0.5 ? lerpC(C.deep, C.green, 0.25 + t * 1.5) : lerpC(C.green, C.top, (t - 0.5) * 2); };
// soft domed spot lying on the skin: warts, blush, nostrils
function spot(f, at, rx, ry, h, color, { seg = 12, roll = 0, edge = null } = {}) {
  const c = onto(f, V3(...at), 6), n = normal(f, c), a = V3(0, 1, 0).cross(n); if (a.lengthSq() < 0.01) a.set(1, 0, 0); a.normalize(); const b = n.clone().cross(a); a.applyAxisAngle(n, roll); b.applyAxisAngle(n, roll);
  const g = K.skinGrid(seg, 3, (u, v) => { const r = [1, 0.82, 0.45, 0.001][Math.round(v * 3)], w = u * TAU, p = c.clone().addScaledVector(a, cos(w) * r * rx).addScaledVector(b, sin(w) * r * ry); onto(f, p, 2); return p.addScaledVector(normal(f, p), r === 1 ? -0.006 : h * [0, 0.55, 0.92, 1][Math.round(v * 3)]); });
  return K.tint(g, (x, y, z) => { const r = Math.hypot(x - c.x, y - c.y, z - c.z) / Math.max(rx, ry); return lerpC(color, edge || color, sstep(0.5, 1, r)); });
}
// webbed foot: three long round-tipped toes with a thin web slung between them. Heel at the origin, toes along +Z, sole on y = 0
function webFoot(len, spread, th) {
  const parts = [], arc = [-1, 0, 1].map((q) => q * spread * 0.72), tip = (a) => V3(sin(a) * len, 0, cos(a) * len * (a ? 0.92 : 1)), skinC = lerpC(C.green, C.top, 0.35);
  for (const a of arc) { const e = tip(a), h = (v) => th * mix(0.95, 0.44, sstep(0, 0.5, v)) + th * 0.3 * Math.exp(-(((v - 0.82) / 0.12) ** 2)), end = (v) => (v > 0.99 ? 0.5 : 1); parts.push(K.tint(K.tube([0, 0.3, 0.62, 1].map((v) => V3(e.x * v, h(v) * (v === 1 ? 0.55 : 0.8), e.z * v)), (v) => h(v) * 1.12 * end(v), (v) => h(v) * 0.8 * end(v), { seg: 6, rings: 5 }), () => skinC)); }
  parts.push(K.tint(K.place(K.ball(th * 1.25, th * 0.95, th * 1.2, 8), { p: [0, th * 0.92, 0] }), () => skinC));
  const NA = 6, web = K.skinGrid(NA * 2 + 2, 2, (u, v) => { const i = Math.round(u * (NA * 2 + 2)), top = i <= NA, q = (top ? i : NA * 2 + 1 - i) / NA * 2 - 1, a = q * spread * 0.72, sc = 0.85 - 0.13 * sin(Math.abs(q) * PI), r = len * sc * mix(0.12, 1, v); return V3(sin(a) * r, (top ? 0.045 : 0.012) * mix(1.3, 0.5, v), cos(a) * r * (1 - 0.08 * Math.abs(q))); }, { capB: true });
  parts.push(K.tint(web, (x, y, z) => lerpC(C.webLo, C.web, Math.hypot(x, z) / len * 1.3))); const g = K.merge(parts), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0); return g;
}
// fleshy limb piece with rounded ends; r(v) = thickness along it
const flesh = (pts, r, seg = 12, rings = 9) => K.tube(pts, (v) => r(v) * Math.sqrt(Math.max(0.004, 1 - Math.pow(Math.abs(v * 2 - 1), 7))), (v) => r(v) * Math.sqrt(Math.max(0.004, 1 - Math.pow(Math.abs(v * 2 - 1), 7))), { seg, rings, up: V3(1, 0.1, 0) });

// ---------- resting bones of the right side (+X); the left is mirrored. top = hip or shoulder, mid = knee or elbow, end = ankle or wrist
const LIMB = {
  back: { top: V3(0.4, 0.44, -0.36), mid: V3(0.72, 0.6, 0.02), end: V3(0.68, 0.12, -0.38), yaw: 0.42 },
  fore: { top: V3(0.4, 0.46, 0.2), mid: V3(0.62, 0.32, 0.14), end: V3(0.55, 0.1, 0.4), yaw: 0.12 },
};
const PIVOT = V3(0, 0.08, -0.12), HEAD = V3(0, 0.72, 0.05), JAW = V3(0, 0.62, -0.02), THROAT = V3(0, 0.44, 0.42), SAC = V3(0, 0.4, 0.43), EYE = V3(0.375, 1.06, 0.335), CHEEK = V3(0.5, 0.7, 0.32);
const JN = ['hop', 'body', 'head', 'jaw', 'throat', 'sac', 'cheekL', 'cheekR', 'eyeL', 'eyeR', 'lidL', 'lidR', ...['L', 'R'].flatMap((k) => ['thigh', 'shin', 'foot', 'arm', 'fore', 'hand'].map((n) => n + k))];
const rigid = (g, j) => { const n = g.attributes.position.count, i = JN.indexOf(j), a = new Uint16Array(n * 4), w = new Float32Array(n * 4); for (let q = 0; q < n; q++) { a[q * 4] = i; w[q * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g; };
const soft = (g, fn) => { const p = g.attributes.position, a = [], w = []; for (let i = 0; i < p.count; i++) { const l = Object.entries(fn(p.getX(i), p.getY(i), p.getZ(i))).filter((q) => q[1] > 0.002).sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((x, y) => x + y[1], 0); for (let c = 0; c < 4; c++) { a.push(l[c] ? JN.indexOf(l[c][0]) : 0); w.push(l[c] ? l[c][1] / s : 0); } } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4)); return g; };
const headW = (x, y, z) => sstep(0.02, 0.3, z) * sstep(0.45, 0.66, y);
const greenW = (x, y, z) => { const h = headW(x, y, z), c = 0.8 * h * Math.exp(-(((Math.abs(x) - 0.55) / 0.16) ** 2) - (((y - 0.7) / 0.13) ** 2) - (((z - 0.32) / 0.24) ** 2)); return { body: 1 - h, head: h - c, [x < 0 ? 'cheekL' : 'cheekR']: c }; };
const creamW = (x, y, z) => { const j = sstep(0.0, 0.32, z) * sstep(0.12, 0.36, y), c = j * 0.9 * Math.exp(-((x / 0.4) ** 2) - (((y - 0.37) / 0.17) ** 2)) * sstep(0.05, 0.55, z); return { body: 1 - j, jaw: j - c, throat: c }; };

// ---------- the saddle lies on the skin: angle across the back, distance along it, height off it
const SZ = -0.2, SP = V3();
const onBack = (f, phi, z, h) => { const c = V3(0, 0.56, z), d = V3(sin(phi), cos(phi), 0), s = hit(f, c, d); SP.copy(c).addScaledVector(d, s); return SP.clone().addScaledVector(normal(f, SP), h); };
const saddlePt = (th, r, h) => { const c = cos(th), s = sin(th), q = Math.pow(Math.pow(Math.abs(c), 2.6) + Math.pow(Math.abs(s), 2.6), -1 / 2.6) * r; return onBack(fG, c * q * 1.12, SZ + s * q * 0.29, h); };

function buildToad() {
  const M = new K.Model('bounder'); M.joint('hop'); const J = (n, p, at, from = V3()) => M.joint(n, p, [at.x - from.x, at.y - from.y, at.z - from.z]);
  J('body', 'hop', PIVOT); J('head', 'body', HEAD, PIVOT); J('jaw', 'body', JAW, PIVOT); J('throat', 'jaw', THROAT, JAW); J('sac', 'jaw', SAC, JAW);
  const mx = (v, s) => V3(v.x * s, v.y, v.z);
  M.each((s, k) => { J('cheek' + k, 'head', mx(CHEEK, s), HEAD); J('eye' + k, 'head', mx(EYE, s), HEAD); J('lid' + k, 'eye' + k, V3()); for (const [n, l] of [[['thigh', 'shin', 'foot'], LIMB.back], [['arm', 'fore', 'hand'], LIMB.fore]]) { J(n[0] + k, 'hop', mx(l.top, s)); J(n[1] + k, 'hop', mx(l.mid, s)); J(n[2] + k, 'hop', mx(l.end, s)); } });

  const S = [], E = [], L = [], G = []; // skin, eyes, leather, gold
  const put = (list, g, j) => list.push(typeof j === 'function' ? soft(g, j) : rigid(g, j));
  // --- body
  put(S, cull(K.tint(K.sculpt(GREEN, { res: 19 }), skinTone), underBack), greenW);
  put(S, cull(K.tint(K.sculpt(CREAM, { res: 15 }), (x, y) => lerpC(C.creamLo, C.cream, sstep(0.06, 0.36, y))), fG, -0.07, (p, i) => p.getZ(i) > 0.12 && p.getY(i) > 0.4), creamW);
  // --- the inside of the mouth, hidden until the jaw drops
  put(S, paintC(K.place(K.ball(0.5, 0.1, 0.38, 10), { p: [0, 0.64, 0.24] }), C.mouth), 'head');
  // --- throat balloon, tucked inside the chin until it puffs
  put(S, K.tint(K.place(K.ball(0.25, 0.185, 0.2, 12), { p: SAC }), (x, y) => lerpC(C.creamLo, C.cream, sstep(0.06, 0.36, y))), 'sac');
  // --- lip line: finds the seam between green and cream and follows it, then curls up into each cheek
  const seam = (a) => { const d = V3(sin(a), 0, cos(a)); let y = 0.74; for (; y > 0.45; y -= 0.005) { const c = V3(0, y, 0.1); if (hit(fC, c, d) >= hit(fG, c, d)) break; } const c = V3(0, y, 0.1), s = hit(fA, c, d); return c.addScaledVector(d, s + 0.006); };
  const mouth = []; for (let i = -9; i <= 9; i++) mouth.push(seam(i / 9 * 1.12)); const mEnd = (s) => { const p = mouth.at(s < 0 ? 0 : -1).clone(); p.y += 0.085; p.x += s * 0.01; p.z -= 0.02; return onto(fG, p, 6); };
  const floor = K.skinGrid(18, 4, (u, v) => { const i = Math.round(u * 18), e = Math.min(i, 17) / 17 * 18, p = mouth[Math.floor(e)].clone().lerp(mouth[Math.min(18, Math.floor(e) + 1)], e % 1).lerp(V3(0, 0.6, 0.1), mix(0.09, 0.9, v)), c = V3(p.x, 0.42, p.z); c.y += hit(fC, c, V3(0, 1, 0)) + 0.014; return c; });
  floor.setIndex([...floor.index.array].filter((_, i, a) => { const q = i - (i % 3); return ![0, 1, 2].some((k) => a[q + k] % 19 > 17); })); // open strip, not a closed ring
  put(S, K.tint(floor, (x, y, z) => lerpC('#e0607c', C.mouth, sstep(0.5, 0.2, z))), creamW);
  const mp = [mEnd(-1), ...mouth, mEnd(1)];
  put(S, paintC(K.tube(mp, (v) => 0.02 * (0.8 + 0.45 * Math.pow(Math.abs(v * 2 - 1), 5)), (v) => 0.02 * (0.8 + 0.45 * Math.pow(Math.abs(v * 2 - 1), 5)), { seg: 4, rings: 26 }), C.lip), greenW);
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'L' : 'R', N = (g) => (s < 0 ? K.mirrorX(g) : g);
    put(S, spot(fG, [s * 0.1, 0.82, 0.72], 0.019, 0.013, 0.004, C.lip, { seg: 8, roll: s * 0.5 }), 'head');
    put(S, spot(fG, [s * 0.555, 0.8, 0.44], 0.085, 0.058, 0.006, C.blush, { seg: 14 }), greenW);
    // --- limbs
    const b = LIMB.back, a = LIMB.fore, P = (g) => K.tint(g, skinTone);
    const bow = (p, q, x, y, z) => [p, p.clone().lerp(q, 0.5).add(V3(x, y, z)), q];
    const hq = bow(b.top.clone().add(V3(-0.02, -0.02, -0.1)), b.mid.clone().add(V3(0.02, 0, 0.08)), 0.03, 0.05, 0), hr = (v) => mix(0.285, 0.18, sstep(0.25, 1, v)), hc = new THREE.CatmullRomCurve3(hq, false, 'centripetal').getPoints(14), fH = (x, y, z) => { let d = 9; hc.forEach((c, i) => { d = Math.min(d, Math.hypot(x - c.x, y - c.y, z - c.z) - hr(clamp(i / 14, 0.12, 0.88))); }); return d; };
    for (const [x, y, z, q] of [[0.72, 0.72, -0.3, 0.085], [0.8, 0.6, -0.12, 0.055], [0.66, 0.86, -0.12, 0.05]]) put(S, N(spot(fH, [x, y, z], q, q * 0.85, 0.008, C.wart, { seg: 10 })), 'thigh' + k);
    put(S, N(P(flesh(bow(b.top.clone().add(V3(-0.02, -0.02, -0.1)), b.mid.clone().add(V3(0.02, 0, 0.08)), 0.03, 0.05, 0), (v) => mix(0.285, 0.18, sstep(0.25, 1, v)), 12, 7))), 'thigh' + k);
    put(S, N(P(flesh(bow(b.mid.clone().add(V3(0, 0.06, 0.06)), b.end.clone().add(V3(0, -0.02, -0.03)), 0.03, -0.03, 0.02), (v) => mix(0.16, 0.085, sstep(0, 0.9, v)), 10, 6))), 'shin' + k);
    put(S, N(P(flesh(bow(a.top.clone().add(V3(-0.05, 0.04, 0)), a.mid.clone().add(V3(0.03, -0.05, 0)), 0.02, 0.02, 0), (v) => mix(0.17, 0.125, v), 10, 5))), 'arm' + k);
    put(S, N(P(flesh(bow(a.mid.clone().add(V3(0, 0.07, -0.05)), a.end.clone().add(V3(0, -0.02, 0.02)), 0.03, 0, 0), (v) => mix(0.135, 0.085, v), 10, 6))), 'fore' + k);
    put(S, N(K.place(webFoot(0.52, 0.86, 0.086), { p: [b.end.x, 0, b.end.z], r: [0, b.yaw, 0] })), 'foot' + k);
    put(S, N(K.place(webFoot(0.31, 1.05, 0.066), { p: [a.end.x, 0, a.end.z], r: [0, a.yaw, 0] })), 'hand' + k);
    // --- eyes: gold-ringed ball in a green turret, with a heavy upper lid that turns over it
    const er = 0.198, eg = new THREE.SphereGeometry(er, 16, 10), ep = eg.attributes.position, uv = eg.attributes.uv; eg.rotateX(PI / 2);
    eg.setIndex([...eg.index.array].filter((_, i, a) => { const q = i - (i % 3); return Math.max(ep.getZ(a[q]), ep.getZ(a[q + 1]), ep.getZ(a[q + 2])) > -0.06; }));
    for (let i = 0; i < ep.count; i++) { const x = ep.getX(i), y = ep.getY(i), z = ep.getZ(i), ang = Math.acos(clamp(z / er, -1, 1)) / 1.75, m = Math.hypot(x, y) || 1; uv.setXY(i, 0.5 + x / m * Math.min(ang, 0.99) * 0.5, 0.5 + y / m * Math.min(ang, 0.99) * 0.5); }
    put(E, K.place(eg, { r: [-0.08, s * 0.2, 0], p: [s * EYE.x, EYE.y, EYE.z] }), 'eye' + k);
    const lid = K.merge([K.tint(new THREE.SphereGeometry(er * 1.045, 14, 5, 0, TAU, 0, PI / 2), (x, y) => lerpC(C.green, C.top, 0.4 + y * 3)), paintC(K.ring(0, er * 1.04, er * 1.04, 0.013, 0.013, { rings: 16, seg: 5 }), C.wart)]);
    put(S, K.place(lid, { r: [0, s * 0.22, s * -0.05], p: [s * EYE.x, EYE.y, EYE.z] }), 'lid' + k);
  }
  // --- warts: a few big soft ones, kept clear of the saddle
  for (const [x, y, z, r] of [[-0.06, 1, 0.24, 0.045], [0.07, 1, 0.16, 0.032], [0.3, 0.8, -0.62, 0.065], [-0.22, 0.8, -0.68, 0.085], [0.08, 0.7, -0.76, 0.055], [-0.4, 0.7, -0.55, 0.045], [-0.05, 0.85, -0.62, 0.04]]) put(S, spot(fG, [x, y, z], r, r * 0.92, r * 0.42, C.top, { seg: 8, edge: C.wart }), greenW);

  // --- saddle: one padded shape with a dished seat, raised back and front, piping, stitches
  const RR = [1.0, 0.985, 0.93, 0.8, 0.74, 0.66, 0.45, 0.22, 0.001], HH = [-0.008, 0.028, 0.042, 0.042, 0.03, 0.05, 0.062, 0.06, 0.06];
  const lift = (p) => 0.1 * Math.exp(-((p.x / 0.3) ** 4) - (((p.z - SZ + 0.2) / 0.085) ** 2)) + 0.05 * Math.exp(-((p.x / 0.2) ** 4) - (((p.z - SZ - 0.21) / 0.07) ** 2));
  const inner = new Set(), pad = K.skinGrid(24, RR.length - 1, (u, v) => { const j = Math.round(v * (RR.length - 1)), p = saddlePt(-u * TAU, RR[j], 0), q = saddlePt(-u * TAU, RR[j], HH[j]); q.y += lift(p) * sstep(0, 0.02, HH[j]); if (j > 4) inner.add(q.toArray().map((x) => x.toFixed(4)).join()); return q; });
  put(L, K.tint(pad, (x, y, z) => (inner.has([x, y, z].map((q) => q.toFixed(4)).join()) ? C.pinkHi : C.pink)), 'body');
  const rim = []; for (let i = 0; i < 28; i++) rim.push(saddlePt(i / 28 * TAU, 1, 0.012)); put(L, paintC(K.tube(rim, 0.021, 0.021, { closed: true, seg: 5, rings: 24 }), C.trim), 'body');
  const NS = 24; for (let i = 0; i < NS; i++) { const a = i / NS * TAU, w = 0.055, A = saddlePt(a - w, 0.87, 0.047), B = saddlePt(a + w, 0.87, 0.047); for (const q of [A, B]) q.y += lift(q); put(L, paintC(K.tube([A, B], 0.0095, 0.0095, { seg: 4, rings: 1 }), C.thread), 'body'); }
  // --- girth strap round the belly, with a gold buckle on each flap
  const gz = SZ + 0.02, g0 = 1.0, gw = 0.05, strap = K.skinGrid(7, 12, (u, v) => { const phi = mix(g0, TAU - g0, v), q = [[-1, -0.008], [-1, 0.016], [-0.6, 0.022], [0, 0.024], [0.6, 0.022], [1, 0.016], [1, -0.008]][Math.round(u * 7) % 7]; return onBack(fA, phi, gz + q[0] * gw, q[1] + 0.004); }, { capA: true, capB: true });
  put(L, paintC(strap, C.trim), 'body');
  for (const s of [-1, 1]) {
    const c = onBack(fG, s * 0.93, gz, 0.05), n = normal(fG, c), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(n, V3(), V3(0, 1, 0))), e = new THREE.Euler().setFromQuaternion(q), er = [e.x, e.y, e.z];
    const o = 0.062, i = 0.036; put(G, K.place(K.extrude([[-o, -o * 0.85], [o, -o * 0.85], [o, o * 0.85], [-o, o * 0.85]], 0.026, { bevel: 0.007, bevelSeg: 1, holes: [[[-i, -i * 0.8], [-i, i * 0.8], [i, i * 0.8], [i, -i * 0.8]]] }), { p: c, r: er }), 'body');
    put(L, paintC(K.place(K.rbox(0.05, 0.13, 0.016, 0.007, 1), { p: c.clone().addScaledVector(n, -0.004), r: er }), C.trim), 'body');
  }
  // --- grab handle: two gold feet and a wrapped arch
  const hy = onBack(fG, 0, 0.03, 0).y, H = [V3(-0.17, hy - 0.02, 0.0), V3(-0.185, hy + 0.12, 0.05), V3(-0.13, hy + 0.215, 0.08), V3(0, hy + 0.235, 0.088), V3(0.13, hy + 0.215, 0.08), V3(0.185, hy + 0.12, 0.05), V3(0.17, hy - 0.02, 0.0)];
  put(L, paintC(K.tube(H, 0.031, 0.031, { seg: 7, rings: 13, up: V3(0, 0, 1) }), C.trim), 'body');
  for (const s of [-1, 1]) { put(G, K.place(K.lathe([[0.06, -0.045], [0.062, -0.01], [0.044, 0.012], [0.042, 0.05], [0.032, 0.056]], { seg: 9, smoothing: 1 }), { p: [s * 0.174, hy + 0.045, 0.015], r: [0.3, 0, s * -0.08] }), 'body'); put(G, K.place(K.ring(0, 0.032, 0.032, 0.012, 0.014, { rings: 9, seg: 4 }), { p: [s * 0.075, hy + 0.231, 0.086], r: [0, 0, PI / 2] }), 'body'); }

  // --- one mesh per material
  const eyeTex = (small) => K.sticker(128, (g) => { K.oval(g, 0, 0, 1.05, 1.05, '#fffdf2'); K.oval(g, 0, -0.02, 0.5, 0.52, '#d8860e'); K.oval(g, 0, -0.02, 0.465, 0.485, C.gold); const k = small ? 0.5 : 1; K.oval(g, 0, -0.02, 0.345 * k, 0.36 * k, '#1b1626'); K.oval(g, 0.13, 0.15, 0.1, 0.11, '#ffffff'); if (!small) K.oval(g, -0.13, -0.17, 0.045, 0.045, '#ffffff'); });
  M.eyes = [eyeTex(false), eyeTex(true)]; const eyeM = K.mat('#ffffff', { finish: 'crisp', map: M.eyes[0], unique: true, spec: 0.25, sharp: 60, rim: 0.05 }); M.eyeMat = eyeM;
  M.skin(K.merge(S), K.mat('#ffffff', { finish: 'skin', spec: 0.06, sharp: 14 }), JN, { name: 'skin' });
  M.skin(K.merge(E), eyeM, JN, { name: 'eyes' }); M.skin(K.merge(L), K.mat('#ffffff', { finish: 'satin' }), JN, { name: 'saddle' }); M.skin(K.merge(G), K.mat(C.gold, { finish: 'metal' }), JN, { name: 'gold' });
  // --- tongue: rolled away until it is needed
  const TN = [0, 1, 2, 3, 4, 5].map((i) => { M.joint('tongue' + i, 'hop', [0, 0, i * 0.2]); return 'tongue' + i; });
  const tg = K.tube([V3(0, 0, -0.02), V3(0, 0, 0.3), V3(0, 0, 0.6), V3(0, 0, 1.0), V3(0, 0, 1.1)], (v) => (v > 0.99 ? 0.02 : 0.05 + 0.07 * Math.exp(-(((v - 0.9) / 0.09) ** 2))), (v) => (v > 0.99 ? 0.015 : 0.035 + 0.055 * Math.exp(-(((v - 0.9) / 0.09) ** 2))), { seg: 10, rings: 22 });
  M.tongue = M.skin(tg, K.mat(C.tongue, { finish: 'gloss', env: 0.04 }), TN, { name: 'tongue', weight: (x, y, z) => { const q = clamp(z / 0.2, 0, 5), i = Math.min(4, Math.floor(q)); return { ['tongue' + i]: 1 - (q - i), ['tongue' + (i + 1)]: q - i }; } }); M.tongue.visible = false;
  M.socket('seat', 'body', [0, hy + 0.065 - PIVOT.y, SZ - PIVOT.z]); M.socket('gripL', 'body', [-0.155, hy + 0.205 - PIVOT.y, 0.08 - PIVOT.z]); M.socket('gripR', 'body', [0.155, hy + 0.205 - PIVOT.y, 0.08 - PIVOT.z]); M.socket('mouth', 'head', [0, 0.6 - HEAD.y, 0.6 - HEAD.z]);
  // bone frames at rest, for the leg solver
  M.rig = {}; for (const [n, l, names, pole] of [['back', LIMB.back, ['thigh', 'shin', 'foot'], V3(0.35, 0.35, 1)], ['fore', LIMB.fore, ['arm', 'fore', 'hand'], V3(1, 0.1, -0.5)]]) M.each((s, k) => { const T = mx(l.top, s), D = mx(l.mid, s), Q = mx(l.end, s), nrm = D.clone().sub(T).cross(Q.clone().sub(D)).normalize(); M.rig[n + k] = { names: names.map((q) => q + k), T, D, Q, l1: T.distanceTo(D), l2: D.distanceTo(Q), pole: mx(pole, s).normalize(), f1: frame(D.clone().sub(T), nrm).invert(), f2: frame(Q.clone().sub(D), nrm).invert() }; });
  M.bake(); return M;
}
function frame(dir, nrm) { const y = dir.clone().normalize(), x = nrm.clone().addScaledVector(y, -nrm.dot(y)).normalize(), z = x.clone().cross(y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }

// ---------- pose: body numbers and four foot targets in, joints out
// sq > 0 squashes. feet: [x (outward), y, z, pitch, yaw] offsets from standing
const REST = () => ({ y: 0, z: 0, pitch: 0, roll: 0, sink: 0, tilt: 0, sq: 0, nod: 0, headY: 0, jaw: 0, puff: 0, cheek: 0, lid: 0.09, pop: 0, shock: false, tongue: 0, tw: 0, solid: true, back: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], fore: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]] });
const v1 = V3(), v2 = V3();
function apply(M, P) {
  const J = M.rest(); J.hop.position.set(0, P.y, P.z); J.hop.rotation.set(P.pitch, 0, P.roll);
  const w = 1 + P.sq * 0.42; J.body.position.y += P.sink; J.body.rotation.x = P.tilt; J.body.scale.set(w, 1 - P.sq, w);
  J.head.rotation.set(P.nod, P.headY, 0); J.jaw.rotation.x = P.jaw; J.throat.scale.set(1 + P.puff * 0.16, 1 + P.puff * 0.16, 1 + P.puff * 0.2); const f = Math.max(0.6, 1 + P.puff * 0.8); J.sac.scale.set(f, f, f); J.sac.position.y += P.puff * 0.012;
  for (const k of ['L', 'R']) { J['cheek' + k].scale.setScalar(1 + P.cheek * 0.4); const e = J['eye' + k]; e.scale.setScalar(1 + Math.max(-0.3, P.pop) * 0.22); e.position.y += Math.max(-0.3, P.pop) * 0.07; e.position.z += Math.max(-0.3, P.pop) * 0.03; J['lid' + k].rotation.x = mix(-0.75, 0.95, P.lid); }
  M.eyeMat.map = M.eyes[P.shock ? 1 : 0];
  J.body.updateMatrix(); const back = v1.copy(PIVOT).negate();
  for (const n of ['back', 'fore']) for (const [i, k] of [[0, 'L'], [1, 'R']]) {
    const r = M.rig[n + k], o = P[n][i], s = i ? 1 : -1, T = r.T.clone().add(back).applyMatrix4(J.body.matrix), Q = r.Q.clone().add(V3(s * o[0], o[1], o[2])); let pitch = o[3];
    if (P.solid) { const len = n === 'back' ? 0.56 : 0.34, c = cos(P.pitch), sn = sin(P.pitch), at = P.y + (Q.y - r.Q.y) * c - Q.z * sn; pitch = Math.min(o[3], Math.asin(clamp((at + 0.12) / len, 0, 1)) - P.pitch); const miss = Math.max(0, sin(pitch + P.pitch)) * len - at; if (miss > 0) Q.y += miss / c; } // toes never go through the floor
    const d = Q.clone().sub(T), max = (r.l1 + r.l2) * 0.985, min = Math.abs(r.l1 - r.l2) + 0.04; let len = d.length(); d.normalize();
    if (len > max) len = max; else if (len < min) len = min; Q.copy(T).addScaledVector(d, len);
    const a = (r.l1 * r.l1 + len * len - r.l2 * r.l2) / (2 * len), h = Math.sqrt(Math.max(0, r.l1 * r.l1 - a * a)), pole = v2.copy(r.pole).addScaledVector(d, -r.pole.dot(d)).normalize(), D = T.clone().addScaledVector(d, a).addScaledVector(pole, h);
    const A = J[r.names[0]], B = J[r.names[1]], F = J[r.names[2]], nr = D.clone().sub(T).cross(Q.clone().sub(D)); if (nr.lengthSq() < 1e-8) nr.set(1, 0, 0); nr.normalize();
    A.position.copy(T); A.quaternion.copy(frame(D.clone().sub(T), nr).multiply(r.f1)); B.position.copy(D); B.quaternion.copy(frame(Q.clone().sub(D), nr).multiply(r.f2)); F.position.copy(Q); F.rotation.set(pitch, s * o[4], 0, 'YXZ');
  }
  const out = P.tongue; M.tongue.visible = out > 0.03; if (M.tongue.visible) { const m = v1.set(0, 0.6, 0.42).sub(PIVOT).applyMatrix4(J.body.matrix); for (let i = 0; i < 6; i++) { const u = i / 5, b = J['tongue' + i]; b.position.set(sin(u * 4 + P.tw) * 0.05 * out * u, m.y + sin(u * PI) * 0.1 * out - u * 0.1 * out, m.z + u * out * 1.7); b.scale.setScalar(i === 5 ? 1 + 0.25 * sin(P.tw * 2) * (1 - out) : 1); } }
  return J;
}
const each4 = (P, n, fn) => { for (let i = 0; i < 2; i++) fn(P[n][i], i ? 1 : -1, i); };
const blinkAt = (t) => { const u = (t + 2.2) % 3.7; return u < 0.16 ? sin(u / 0.16 * PI) : 0; };
const hump = (u, a, b) => { const x = clamp((u - a) / (b - a), 0, 1); return sin(x * PI) ** 2; };

function pose(t, anim) {
  const P = REST(), br = sin(t * 2.4);
  P.lid = mix(0.09, 1, blinkAt(t));
  if (anim === 'walk') { // gather, shove off with both back legs, catch it on the hands, bring the feet in
    const T = 0.92, u = (t / T) % 1, V = 0.42, air = clamp((u - 0.3) / 0.5, 0, 1), y = 4 * air * (1 - air), load = hump(u, 0.02, 0.36), land = hump(u, 0.74, 1.0);
    P.y = y * 0.17; P.sink = -load * 0.05 - land * 0.04; P.sq = load * 0.13 + land * 0.1 - hump(u, 0.3, 0.55) * 0.1; P.tilt = -hump(u, 0.2, 0.58) * 0.2 + hump(u, 0.56, 0.95) * 0.17; P.nod = hump(u, 0.6, 1) * 0.12 - hump(u, 0.2, 0.55) * 0.08;
    const cyc = (off, lo, hi) => { const w = (u + 1 - off) % 1; return w < lo ? [mix(V * 0.5, -V * 0.5, w / lo), 0] : [mix(-V * 0.5, V * 0.5, K.ease((w - lo) / (1 - lo))), sin((w - lo) / (1 - lo) * PI) * hi]; };
    each4(P, 'back', (o) => { const [z, h] = cyc(0.9, 0.5, 0.1); o[2] = z; o[1] = Math.max(h - P.y * 0.3, -P.y); if (h === 0) o[1] = -P.y; o[3] = h * 4 * (u < 0.7 ? 1 : 0.2); });
    each4(P, 'fore', (o) => { const [z, h] = cyc(0.72, 0.58, 0.14); o[2] = z * 0.8; o[1] = h === 0 ? -P.y : h - P.y * 0.3; o[3] = h * 2; });
    P.puff = land * 0.5 + load * 0.15; P.cheek = land * 0.4; P.pop = -land * 0.2;
  } else if (anim === 'leap') {
    const T = 2.2, u = t % T, load = sstep(0, 0.36, u) * (1 - sstep(0.42, 0.5, u)), a = clamp((u - 0.44) / 0.96, 0, 1), up = 4 * a * (1 - a), H = 1.15, l = u - 1.4, q = l > 0 ? sstep(0, 0.07, l) * K.jelly(Math.max(0, l - 0.05), 2.6, 5) : 0, fly = sstep(0.0, 0.16, a) * (1 - sstep(0.62, 0.96, a)), shiver = load * sin(t * 46) * 0.004;
    P.y = up * H; P.sink = -load * 0.06 - q * 0.06 + shiver; P.sq = load * 0.32 + q * 0.3 - hump(u, 0.42, 0.85) * 0.17; P.pitch = -hump(a, -0.25, 0.55) * 0.42 + hump(a, 0.45, 1.1) * 0.24; if (a <= 0 || a >= 1) P.pitch = 0; P.tilt = load * 0.05; P.nod = -load * 0.12 + fly * 0.1;
    const reach = sstep(0.55, 0.92, a);
    each4(P, 'back', (o) => { o[1] = mix(-P.y, 0.02 - 0.12 * reach, sstep(0.08, 0.2, a)) * (a > 0 && a < 1 ? 1 : 0); o[2] = -fly * 0.72 + reach * (a < 1 ? 0.2 * (1 - sstep(0.92, 1, a)) : 0); o[0] = -fly * 0.16; o[3] = fly * 1.5 - reach * (1 - sstep(0.9, 1, a)) * 0.35; o[4] = -fly * 0.3; });
    each4(P, 'fore', (o) => { o[1] = fly * 0.2 + (a > 0 && a < 1 ? 0.02 : 0); o[2] = -fly * 0.36 + reach * (1 - sstep(0.94, 1, a)) * 0.16; o[0] = fly * 0.16; o[3] = fly * 1.2; });
    P.lid = load > 0.3 ? 0.42 : fly > 0.1 ? 0.12 : P.lid; P.puff = load * 0.35 + q * 0.4; P.cheek = load * 0.6 + q * 0.7; P.pop = q * 0.8 + fly * 0.15;
  } else if (anim === 'swim') { // draw the legs in, kick, glide
    const T = 1.5, u = (t / T) % 1, draw = sstep(0, 0.34, u) * (1 - sstep(0.36, 0.52, u)), kick = hump(u, 0.36, 0.7); const ext = 1 - draw;
    P.y = 0.2 + sin(t * TAU / T + 1) * 0.045; P.pitch = 0.1 - kick * 0.12; P.sq = draw * 0.07 - kick * 0.09; P.nod = -0.22; P.puff = 0.55 + 0.2 * sin(t * TAU / T); P.lid = Math.max(P.lid, 0.22);
    P.solid = false; each4(P, 'back', (o) => { o[0] = 0.16 * draw + 0.42 * hump(u, 0.34, 0.62) - ext * 0.1; o[1] = 0.12; o[2] = -ext * 0.68 + draw * 0.08; o[3] = ext * 1.35 + 0.25; o[4] = draw * 0.6 - ext * 0.25; });
    each4(P, 'fore', (o) => { const s = sstep(0.05, 0.4, u) * (1 - sstep(0.55, 0.95, u)); o[0] = 0.12 + s * 0.16; o[1] = 0.16; o[2] = mix(-0.34, 0.14, s); o[3] = mix(1.3, 0.2, s); o[4] = s * 0.4; });
  } else if (anim === 'tongue') {
    const T = 1.9, u = t % T, wind = hump(u, 0.05, 0.62), open = sstep(0.36, 0.45, u) * (1 - sstep(0.86, 0.96, u)), gulp = hump(u, 0.92, 1.4);
    P.tongue = u < 0.7 ? K.ease(clamp((u - 0.4) / 0.13, 0, 1)) : 1 - K.ease(clamp((u - 0.7) / 0.18, 0, 1)); P.tw = t * 22;
    P.sink = -wind * 0.05 - gulp * 0.03; P.sq = wind * 0.07 * (1 - open) - open * 0.05 + gulp * 0.1; P.tilt = -wind * 0.05 * (1 - open) + open * 0.03; P.nod = -open * 0.24 + gulp * 0.12; P.jaw = open * 0.52; P.puff = wind * 0.4 * (1 - open) + gulp * 1.0; P.cheek = gulp * 0.9; P.pop = open * 0.5 - gulp * 0.45; P.lid = mix(mix(P.lid, 0.5, wind * (1 - open)), 1, sstep(0.95, 1.05, u) * (1 - sstep(1.32, 1.44, u))); if (open > 0.5) P.lid = 0.08;
  } else if (anim === 'bounced') {
    const u = t % 1.6, on = sstep(0, 0.07, u), j = (d, hz, dp) => (u < d ? 0 : sstep(0, 0.07, u - d) * K.jelly(Math.max(0, u - d - 0.06), hz, dp)), q = j(0, 2.5, 2.7);
    P.sq = q * 0.36; P.sink = -q * 0.05; P.nod = -j(0.05, 2.5, 3.6) * 0.16; P.pop = j(0.06, 2.9, 2.2) * 1.5; P.cheek = j(0.08, 3.1, 1.9) * 1.4; P.puff = j(0.11, 2.8, 1.9) * 1.6; P.jaw = Math.max(0, j(0.03, 2.5, 4)) * 0.16; P.lid = u < 0.6 ? 0.02 : mix(0.02, P.lid, sstep(0.6, 0.9, u)); P.shock = on > 0.5 && u < 0.62;
    each4(P, 'back', (o) => { o[0] = Math.max(0, q) * 0.09; o[4] = Math.max(0, q) * 0.25; }); each4(P, 'fore', (o) => { o[0] = Math.max(0, q) * 0.09; o[4] = Math.max(0, q) * 0.3; });
  } else { // idle: breathing, a quick throat, now and then one big proud puff
    const w = t % 6, big = hump(w, 2.6, 4.0); P.sq = -br * 0.012 + big * 0.04; P.sink = big * 0.015; P.puff = 0.12 + 0.1 * sin(t * 9) * (1 - big) + big * 1.25; P.nod = br * 0.012 - big * 0.09; P.headY = sin(t * TAU / 6) * 0.05; P.lid = mix(P.lid, 0.62, big); P.cheek = big * 0.35;
  }
  return P;
}
const animate = (g, t, { anim = 'idle' } = {}) => { apply(g.userData.model, pose(t, anim)); };

// ---------- Pip in the saddle
function ridden() {
  const M = buildToad(), g = new THREE.Group(), pip = makePip(); g.add(M.root, pip.root); g.userData = { model: M, pip }; return g;
}
const wp = V3(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion();
function animateRidden(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const { model: M, pip } = g.userData, P = pose(t, anim); apply(M, P); const R = pip.joints; pip.pose(t, 'ride', dt);
  g.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(); M.J.seat.getWorldPosition(wp).applyMatrix4(inv);
  const lean = P.pitch + P.tilt; pip.root.rotation.set(lean * 0.7, 0, 0); pip.root.position.copy(wp).add(V3(0, -0.345 * 1.25 + 0.13, -0.02).applyEuler(pip.root.rotation));
  R.spine.rotation.x = 0.16 - lean * 0.4; R.head.rotation.x += -0.1 - lean * 0.3;
  for (const [k, s] of [['L', -1], ['R', 1]]) { R['leg' + k].rotation.set(-0.9, 0, s * 0.85); R['shin' + k].rotation.x = 0.95; R['foot' + k].rotation.set(0.05, s * -0.1, s * -0.7); }
  g.updateWorldMatrix(true, true); for (const k of ['L', 'R']) pip.reach(k, M.J['grip' + k].getWorldPosition(wp).clone());
}

const ANIMS = ['idle', 'walk', 'leap', 'swim', 'tongue', 'bounced'];
const HITBOX = [
  { type: 'cylinder', size: [0.6, 0.98], pos: [0, 0.04, -0.2], bouncy: true, note: 'body and saddle: the soft landing' },
  { type: 'box', size: [1.14, 1.08, 0.56], pos: [0, 0.14, 0.4], bouncy: true, note: 'head and eyes: also soft' },
  { type: 'box', size: [0.4, 0.8, 0.92], pos: [-0.76, 0, -0.14], note: 'folded back leg, solid' },
  { type: 'box', size: [0.4, 0.8, 0.92], pos: [0.76, 0, -0.14], note: 'folded back leg, solid' },
];
export default {
  id: 'travel_bounder', label: 'Bounder Toad', family: 'Mounts', old: 'mount_travel_bounder',
  blurb: 'Still the chubby green toad with a cream belly, warts and a pink saddle. It is now one soft animal with a wide smile, gold-ringed eyes with heavy lids, big folded back legs that load before a jump, webbed feet, and a stitched saddle with a handle to hold.',
  build: () => buildToad().root, anims: ANIMS, animate,
  views: [{ label: 'On its own' }, { label: 'Ridden by Pip', build: ridden, animate: animateRidden, anims: ['idle', 'walk', 'leap', 'swim', 'tongue'] },
    { label: 'Swimming with Pip', hitbox: HITBOX.map((h) => ({ ...h, pos: [h.pos[0], h.pos[1] - 0.42, h.pos[2]] })), ground: 'water', anims: ['swim'], build: () => { const w = new THREE.Group(), g = ridden(); g.position.y = -0.62; w.add(g); return w; }, animate: (w, t, o) => animateRidden(w.children[0], t, o) }],
  hitbox: HITBOX,
  bounce: 'The whole toad flattens like a cushion and the back legs fold up beside it. The eyes pop wide a moment later, then the cheeks and throat wobble until it settles.',
  notes: 'All movement comes from pose(t, anim), a list of plain numbers (sink, squash, jaw, throat puff, lids, eye pop, tongue 0 to 1, and where each foot stands); apply() solves the legs from it, so the game can blend real ground speed and jump height into the same numbers. Sockets: seat (saddle), gripL and gripR (handle), mouth. Tongue at full stretch reaches about 1.7 m past the mouth. Colours are painted into the model; change them in C at the top. In the leap the 1.15 m height is only for show: set y from the real jump. Swim sits about 0.6 m deep, so eyes, saddle and rider stay above the water.',
};
