// Zoomstrut: a vain, long-legged racing bird. Teardrop body in shingled feather tiers, S-shaped neck, fluffy shorts, enormous
// two-toed feet, a fountain of pink tail plumes and a racing saddle. Everything is weighted to one skeleton and merged by
// finish, so the whole bird is five draw calls.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix, sstep, THREE } = K;

const C = { deep: '#38264a', body: '#5a3b7a', light: '#8159ab', tip: '#a983d4', peach: '#ffc6a6', blush: '#ff9c8c', cream: '#fff1dc', beak: '#ff9330', beakD: '#e8701c', leg: '#ff9736', knob: '#f47a22', nail: '#5a3a5e',
  pink: '#ff4f9e', pinkD: '#d92f80', pinkL: '#ffa3cf', cloth: '#1fbfae', seat: '#0e8a84', seatL: '#18a89c', trim: '#fff1dc', rein: '#0e8a84', gold: '#ffc93c', ink: '#24152f' };

// ---------- the body as a surface: z along the bird, a around it (0 = up, positive toward +X)
const BODY = [[0.63, 0.02, 0.02, 0.02, 1.28], [0.59, 0.15, 0.13, 0.16, 1.29], [0.47, 0.275, 0.235, 0.27, 1.26], [0.26, 0.385, 0.285, 0.34, 1.225], [0, 0.42, 0.3, 0.355, 1.2], [-0.25, 0.4, 0.29, 0.325, 1.215], [-0.5, 0.325, 0.25, 0.26, 1.26], [-0.72, 0.205, 0.17, 0.17, 1.33], [-0.88, 0.1, 0.09, 0.09, 1.395], [-0.93, 0.015, 0.015, 0.015, 1.41]];
const prof = (z) => { let i = 0; while (i < BODY.length - 2 && z < BODY[i + 1][0]) i++; const b = BODY[i], c = BODY[i + 1], a = BODY[i - 1] || b, d = BODY[i + 2] || c, t = clamp((b[0] - z) / (b[0] - c[0]), 0, 1); return [1, 2, 3, 4].map((k) => K.cr(a[k], b[k], c[k], d[k], t)); };
const onBody = (z, a, lift = 0) => { const [rx, rt, rb, cy] = prof(z), s = Math.sin(a), c = Math.cos(a), ry = c > 0 ? rt : rb, n = V3(s / Math.max(rx, 0.05), c / Math.max(ry, 0.05), 0).normalize(); return V3(s * rx + n.x * lift, cy + c * ry + n.y * lift, z); };

const col = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const lerpC = (a, b, t) => [0, 1, 2].map((i) => mix(a[i], b[i], clamp(t, 0, 1)));
const stops = (list) => { const l = list.map(([t, c]) => [t, col(c)]); return (v) => { let i = 0; while (i < l.length - 2 && v > l[i + 1][0]) i++; return lerpC(l[i][1], l[i + 1][1], (v - l[i][0]) / (l[i + 1][0] - l[i][0])); }; };
// colour from the grid position (u around, v along) instead of from space
const paintUV = (g, fn) => { const uv = g.attributes.uv, a = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) a.set(fn(uv.getX(i), uv.getY(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const solid = (g, c) => { const q = col(c); return paintUV(g, () => q); };

// one tier of feathers: a skirt lying on surf(s, a), free at its lower edge, cut into n round lobes
function shingle(surf, { s0, s1, depth, n, lift = 0.05, per = 4, phase = 0, colors, liftAt = () => 1, thick = 0.02 }) {
  const seg = n * per, V = [0, 0.8, 1, 0.4], X = per === 5 ? [0, 0.1, 0.34, 0.66, 0.9] : [0, 0.13, 0.5, 0.87], dir = Math.sign(s1 - s0);
  const g = K.skinGrid(seg, V.length - 1, (u, w) => {
    const j = Math.round(w * (V.length - 1)), v = V[j], under = j > 2, i = Math.round(u * seg), x = X[i % per], a = (Math.floor(i / per) + x) / n * TAU + phase, lobe = Math.sqrt(1 - (2 * x - 1) ** 2);
    const s = mix(s0, s1, v) + dir * depth * (lobe - 1) * v * v, L = liftAt(s, a);
    return surf(s, a, under ? L * (lift * v - thick) - 0.02 : L * (lift * Math.pow(v, 0.8) * (0.72 + 0.28 * lobe)) - (j === 0 ? 0.012 : 0));
  }, { vOf: (w) => w });
  const pal = stops(colors); return paintUV(g, (u, w) => pal(Math.min(1, V[Math.round(w * 3)])).map((q) => q * (w > 0.8 ? 0.66 : 1)));
}
// a plume: narrow quill, broad rounded end
const plume = (pts, w, th, up, colors, { seg = 4, rings = 8, fat = 0.62 } = {}) => {
  const sh = (v) => (v < fat ? mix(0.3, 1, sstep(0, fat, v)) : Math.sqrt(Math.max(0.002, 1 - ((v - fat) / (1 - fat)) ** 2.1)));
  const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), at = (q) => 1 - Math.pow(1 - q, 1.55), fr = Array.from({ length: rings + 1 }, (_, j) => { const v = at(j / rings), T = cv.getTangent(v), sd = T.clone().cross(up).normalize(); return [cv.getPoint(v), sd, sd.clone().cross(T).normalize(), v]; });
  const g = K.skinGrid(seg, rings, (u, q) => { const [p, sd, n, v] = fr[Math.round(q * rings)], a = u * TAU, W = w * sh(v), H = th * (0.3 + 0.7 * sh(v)) * Math.sqrt(sh(v)), c = Math.cos(a); return p.clone().addScaledVector(sd, c * W).addScaledVector(n, Math.sin(a) * H - Math.abs(c) ** 2 * W * 0.22); }, { capA: true, vOf: at }), pal = stops(colors);
  return paintUV(g, (u, v) => pal(v));
};
// a sheet lying on the body: z0..z1, half angle A(v), rounded edge, coloured border
function sheet(z0, z1, A, { lift, th = 0.02, nu = 10, nv = 8, border = 0.1, c, bc, off = 0 }) {
  const E = [0, border * 0.9, border], us = [...E.map((q) => q), ...Array.from({ length: nu - 1 }, (_, i) => mix(border, 1 - border, (i + 1) / nu)), ...E.map((q) => 1 - q).reverse()], vs = [0, border * 0.9, border, ...Array.from({ length: nv - 1 }, (_, i) => mix(border, 1 - border, (i + 1) / nv)), 1 - border, 1 - border * 0.9, 1], m = us.length, seg = m * 2;
  const g = K.skinGrid(seg, vs.length - 1, (u, w) => { const i = Math.round(u * seg) % seg, v = vs[Math.round(w * (vs.length - 1))], top = i < m, q = top ? us[i] : us[seg - 1 - i], a = off + (q * 2 - 1) * A(v), e = Math.min(q, 1 - q, v, 1 - v) < 0.001 ? 0.55 : 1; return onBody(mix(z0, z1, v), a, top ? lift + th * e : lift - 0.012); }, { capA: true, capB: true, vOf: (w) => w });
  const cc = col(c), bb = col(bc || c); return paintUV(g, (u, w) => { const i = Math.round(u * seg) % seg, v = vs[Math.round(w * (vs.length - 1))], q = i < m ? us[i] : us[seg - 1 - i]; return Math.min(q, 1 - q, v, 1 - v) < border * 0.95 ? bb : cc; });
}

const UP = 0.13, BY = 1.2, HY = BY + UP; // everything above the legs is drawn with the hips at BY, then lifted by UP
const HIPX = 0.2, HIP = [1.29, -0.02], KNEE = [1.06, 0.15], ANK = [0.6, -0.08], FOOT = [0.09, 0.06]; // [y, z]
const NECK = [[1.4, 0.46], [1.58, 0.72], [1.82, 0.77], [2.05, 0.7], [2.27, 0.76]]; // neck joints and the head
const HS = 1.22, headT = new THREE.Matrix4().makeTranslation(0, NECK[4][0], NECK[4][1]).multiply(new THREE.Matrix4().makeScale(HS, HS, HS)).multiply(new THREE.Matrix4().makeTranslation(0, -NECK[4][0], -NECK[4][1])), inHead = (x, y, z) => V3(x, y, z).applyMatrix4(headT);
const EYES = {};
function eyeMap(mode) { // drawn for the eye on the right of the picture; the outer corner is +x
  return EYES[mode] ??= K.sticker(128, (g) => {
    const w = 0.7, h = 0.88, lash = (y0, y1, y2) => { K.poly(g, [[-0.78, y0], [-0.1, y1 + 0.12, 0.86, y2 + 0.08], [0.98, y2 + 0.16], [0.86, y2 - 0.1], [-0.05, y1 - 0.16, -0.78, y0]], C.ink); };
    if (mode === 'shut') { g.save(); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, TAU); g.clip(); K.oval(g, 0, 0, w, h, '#c56bb0'); g.restore(); g.save(); g.scale(1, -1); g.translate(0, 0.62); lash(0.28, -0.12, 0.3); g.restore(); return; }
    K.oval(g, 0, 0, w, h, '#ffffff'); g.save(); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, TAU); g.clip();
    if (mode === 'wide') { K.oval(g, -0.06, 0, 0.3, 0.4, C.ink); K.oval(g, 0.04, 0.16, 0.12, 0.14, '#ffffff'); g.restore(); K.line(g, [[-0.66, 0.44], [0, 1.24, 0.74, 0.5]], C.ink, 0.12); return; }
    K.oval(g, -0.12, -0.2, 0.42, 0.56, C.ink); K.oval(g, 0.04, -0.12, 0.13, 0.16, '#ffffff');
    const l = mode === 'fierce' ? [0.02, 0.12, 0.5] : [0.36, 0.26, 0.06]; K.poly(g, [[-1, 1.2], [1.2, 1.2], [1.2, l[2]], [-0.05, l[1] + 0.05, -1, l[0]]], '#c56bb0'); g.restore(); lash(...l);
  });
}

const IRON = [1.0, 0.03]; // where the stirrups hang when nobody rides
function build(opts = {}) {
  const M = new K.Model('zoomstrut');
  // ---------- skeleton
  const legs = /^(thigh|shin|meta|foot|toe)/, inH = /^(jaw|lash|crest)/;
  const jy = (n, p, y, z, x = 0) => { if (inH.test(n)) { const h = inHead(x, y, z); y = h.y; z = h.z; } if (n !== 'all' && n !== 'hips' && n !== 'body' && !legs.test(n)) y += UP; const q = JP[p] || [0, 0, 0]; JP[n] = [x, y, z]; M.joint(n, p, [x - q[0], y - q[1], z - q[2]]); }, JP = {};
  jy('all', null, 0, 0); jy('hips', 'all', HY, 0); jy('body', 'hips', HY, 0);
  NECK.forEach(([y, z], i) => jy(i < 4 ? 'neck' + i : 'head', i ? 'neck' + (i - 1) : 'body', y, z));
  jy('jaw', 'head', 2.3, 0.88); jy('lash', 'head', 2.44, 0.82); jy('crest0', 'head', 2.5, 0.77); jy('crest1', 'crest0', 2.63, 0.6);
  for (let i = 0; i < 3; i++) jy('tier' + i, 'body', 1.24, -0.1 - i * 0.2);
  jy('tail0', 'body', 1.38, -0.76); jy('tail1', 'tail0', 1.72, -1.02);
  jy('seatPad', 'body', 1.5, -0.12);
  M.each((s, k) => {
    jy('thigh' + k, 'hips', ...HIP, s * HIPX); jy('shin' + k, 'thigh' + k, ...KNEE, s * HIPX); jy('meta' + k, 'shin' + k, ...ANK, s * HIPX); jy('foot' + k, 'meta' + k, ...FOOT, s * HIPX); jy('toe' + k, 'foot' + k, 0.06, 0.2, s * HIPX);
    jy('wing' + k, 'body', 1.36, -0.16, s * 0.4); for (let i = 0; i < 4; i++) jy('wf' + i + k, 'wing' + k, 1.32, -0.24, s * 0.42);
    jy('iron' + k, 'body', ...IRON, s * 0.475); jy('rein' + k, 'body', 1.63, 0.17, s * 0.13);
  });
  for (let i = 0; i < 4; i++) jy('fly' + i, 'all', 1.45, 0);
  const names = Object.keys(JP), soft = [], satin = [], gold = [];
  const put = (list, g, j, raw = false) => { if (!raw) g.translate(0, UP, 0); const n = g.attributes.position.count, p = g.attributes.position, si = [], sw = []; for (let i = 0; i < n; i++) { const w = typeof j === 'string' ? [[j, 1]] : Object.entries(j(p.getX(i), p.getY(i) - (raw ? 0 : UP), p.getZ(i), g.attributes.uv.getX(i), g.attributes.uv.getY(i))).filter((q) => q[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((a, b) => a + b[1], 0); for (let c = 0; c < 4; c++) { si.push(w[c] ? names.indexOf(w[c][0]) : 0); sw.push(w[c] ? w[c][1] / t : 0); } } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); if (!g.attributes.color) solid(g, '#ffffff'); list.push(g); return g; };

  // ---------- body and its tiers of feathers. The tiers lie flat under the saddle
  const under = (z, a) => { a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return 1 - 0.85 * sstep(1.5, 1.15, a) * sstep(-0.56, -0.44, z); };
  put(soft, K.tint(K.skinGrid(20, 10, (u, v) => onBody(mix(0.63, -0.93, v), u * TAU), { capA: true, capB: true }), (x, y, z) => lerpC(col(C.deep), col(C.body), sstep(0.85, 1.3, y))), 'body');
  const tones = [[0, C.deep], [0.35, C.body], [0.8, C.body], [1, C.tip]];
  [[0.22, -0.14, 11, 0], [-0.06, -0.42, 11, 0.14], [-0.34, -0.7, 9, 0], [-0.6, -0.9, 7, 0.2]].forEach(([s0, s1, n, ph], i) => put(soft, shingle((z, a, l) => onBody(z, a, l), { s0, s1, depth: 0.12, n, lift: i > 1 ? 0.045 : 0.065, phase: ph, liftAt: under, colors: i > 1 ? [[0, C.body], [0.8, C.light], [1, C.tip]] : tones }), (x, y, z) => { const q = sstep(0.2, 0.95, under(z, Math.atan2(x, y - prof(clamp(z, -0.9, 0.6))[3]))); return { ['tier' + Math.min(i, 2)]: q, body: 1 - q }; })); // feathers under the saddle stay put when the rest puff up

  // ---------- neck: one bending skin, wide where it grows out of the chest
  const nk = new THREE.CatmullRomCurve3([V3(0, 1.27, 0.26), ...NECK.map(([y, z]) => V3(0, y, z)), V3(0, 2.36, 0.8)], false, 'centripetal'), nPts = nk.getPoints(14);
  const neckW = (x, y, z) => { const w = {}, ys = NECK.map((q) => q[0]), J = ['neck0', 'neck1', 'neck2', 'neck3', 'head']; let i = 0; while (i < 4 && y > ys[i + 1]) i++; const mid = i < 4 ? (ys[i] + ys[i + 1]) / 2 : 9; if (y < ys[0]) { w.body = 0.5 + 0.5 * sstep(ys[0], ys[0] - 0.12, y); w.neck0 = 1 - w.body; return w; } const t = (y - ys[i]) / ((ys[i + 1] ?? 9) - ys[i]); if (y < mid) { w[J[i]] = 0.5 + t; w[J[i - 1] || 'body'] = 0.5 - t; } else { w[J[i]] = 1.5 - t; w[J[i + 1]] = t - 0.5; } return w; };
  put(soft, K.tint(K.tube(nPts, (v) => mix(0.17, 0.083, sstep(0, 0.45, v)) + 0.025 * sstep(0.8, 1, v), (v) => mix(0.17, 0.083, sstep(0, 0.45, v)) + 0.025 * sstep(0.8, 1, v), { seg: 9, rings: 16, up: V3(1, 0, 0) }), (x, y) => lerpC(col('#f59a86'), col(C.peach), sstep(1.5, 1.85, y))), neckW);
  // feather boa where the neck meets the chest
  const inside = (q) => { if (q.z > 0.625) return false; const [rx, rt, rb, cy] = prof(q.z), y = q.y - cy; return (q.x / rx) ** 2 + (y / (y > 0 ? rt : rb)) ** 2 < 1; };
  const bT = nk.getTangentAt(0.2), bC = nk.getPointAt(0.24), bF = V3(0, bT.z, -bT.y), boa = (s, a, l) => { const p = bC.clone().addScaledVector(bT, 0.12).add(V3(Math.sin(a) * s, 0, 0)).addScaledVector(bF, Math.cos(a) * s); let i = 0; while (i++ < 60 && !inside(p)) p.addScaledVector(bT, -0.01); return p.addScaledVector(bT, l).addScaledVector(V3(Math.sin(a), 0, 0).addScaledVector(bF, Math.cos(a)), l * 0.5); };
  put(soft, shingle(boa, { s0: 0.09, s1: 0.285, depth: 0.07, n: 10, per: 5, lift: 0.075, thick: 0.055, colors: [[0, '#d99fae'], [0.55, C.cream], [1, '#ffffff']] }), () => ({ body: 0.75, neck0: 0.25 }));
  put(soft, shingle(boa, { s0: 0.07, s1: 0.2, depth: 0.055, n: 8, per: 5, phase: 0.3, lift: 0.12, thick: 0.06, colors: [[0, '#d99fae'], [0.55, C.cream], [1, '#ffffff']] }), () => ({ body: 0.5, neck0: 0.5 }));

  // ---------- head
  const hy = 2.4, hz = NECK[4][1] + 0.03, putH = (list, g, j) => put(list, g.applyMatrix4(headT), j);
  const skull = K.sculpt([{ t: 'ball', p: [0, hy, hz], r: [0.185, 0.165, 0.185] }, { t: 'ball', p: [0.085, hy - 0.05, hz + 0.05], r: [0.115, 0.1, 0.12], k: 0.08 }, { t: 'ball', p: [0, hy - 0.05, hz + 0.13], r: [0.12, 0.085, 0.1], k: 0.08 }, { t: 'limb', a: [0, hy - 0.05, hz - 0.02], b: [0, 2.24, hz - 0.045], r: [0.12, 0.085], k: 0.08 }], { res: 10, mirror: true, color: '#ffffff' });
  const skull0 = skull.clone();
  putH(soft, K.tint(skull, (x, y, z) => { const b = Math.exp(-(((Math.abs(x) - 0.17) / 0.055) ** 2) - (((y - hy + 0.085) / 0.045) ** 2) - (((z - hz - 0.09) / 0.07) ** 2)); return lerpC(col(C.peach), col(C.blush), b); }), 'head');
  const alongZ = (S, o) => K.place(K.loft(S, o), { r: [Math.PI / 2, 0, 0] }); // rings go forward along z; a positive offset is down
  putH(satin, K.tint(K.place(alongZ([[0, 0.125, 0.07, 0], [0.07, 0.13, 0.072, 0.004], [0.16, 0.122, 0.055, 0.014], [0.25, 0.1, 0.042, 0.022], [0.315, 0.062, 0.036, 0.034], [0.338, 0.02, 0.018, 0.046]], { seg: 14, rings: 7 }), { p: [0, hy - 0.035, hz + 0.1] }), (x, y, z) => lerpC(col(C.beakD), col(C.beak), sstep(hy - 0.1, hy - 0.05, y))), 'head');
  putH(satin, solid(K.place(alongZ([[0, 0.11, 0.035, 0], [0.12, 0.108, 0.036, 0.004], [0.22, 0.08, 0.03, 0.004], [0.28, 0.04, 0.02, 0]], { seg: 10, rings: 4 }), { p: [0, hy - 0.092, hz + 0.1] }), C.beakD), 'jaw');
  M.each((s) => { putH(satin, solid(K.place(K.ball(0.011, 0.008, 0.024, 6), { p: [s * 0.042, hy - 0.004, hz + 0.29], r: [0.25, s * 0.25, 0] }), '#a8450f'), 'head'); });
  // eyes: large, half shut, looking down the beak at you
  const sm = new THREE.Mesh(skull0, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(), hitSkull = (o, d, lift) => { rc.set(o, d); const h = rc.intersectObject(sm)[0]; return h ? h.point.clone().addScaledVector(d, -lift) : o.clone(); };
  const eyeAim = (s) => { const d = V3(-s * 0.62, -0.1, -1).normalize(); return { d, at: V3(s * 0.1, hy + 0.045, hz + 0.1).addScaledVector(d, -0.4) }; };
  const eyes = []; M.each((s) => { const { d, at } = eyeAim(s), g = K.decal(skull0, { from: at.toArray(), dir: d.toArray(), w: 0.2, h: 0.21, nx: 8, ny: 8, lift: 0.004 }); if (s < 0) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); } eyes.push(K.weld(g)); });
  const em = K.stickerMat(eyeMap('open'), { unique: true }), eg = K.merge(eyes); eg.applyMatrix4(headT); eg.translate(0, -NECK[4][0], -NECK[4][1]); M.add(eg, em, 'head', { name: 'eyes', shadow: false });
  M.root.userData.eyeMat = em;
  M.each((s) => { const { d, at } = eyeAim(s), sd = V3(-d.z * s, 0, d.x * s).normalize(); [[0.4, 0.3, 0.035, 0.09], [0.66, 0.24, 0.062, 0.08], [0.88, 0.16, 0.085, 0.055]].forEach(([u, v, ox, oy]) => { const a = hitSkull(at.clone().addScaledVector(sd, u * 0.1).add(V3(0, v * 0.105, 0)), d, 0.002), o = V3(0, oy, 0).addScaledVector(sd, ox).addScaledVector(d, -0.035); putH(soft, solid(K.lock([a, a.clone().addScaledVector(o, 0.55).add(V3(0, -0.012, 0)), a.clone().add(o).add(V3(0, 0.012, 0))], 0.0135, 0.0115, { seg: 5, rings: 4, c: V3(0, hy, hz) }), C.ink), 'lash'); }); });
  // crest: swept back as if it is always winning
  [[0, 0, 1, 0.07], [0.055, 0.012, 0.8, 0.055], [-0.055, 0.012, 0.8, 0.055], [0.02, 0.05, 0.62, 0.05], [-0.025, -0.05, 0.72, 0.055]].forEach(([x, f, l, w], i) => putH(soft, plume([V3(x * 0.6, hy + 0.12, hz + 0.07 + f), V3(x, hy + 0.12 + 0.2 * l, hz + 0.02 + f), V3(x * 1.6, hy + 0.13 + 0.32 * l, hz - 0.12 * l + f), V3(x * 2.2, hy + 0.14 + 0.29 * l, hz - 0.33 * l + f)], w, 0.028, V3(0, 1, 0.3), [[0, C.pinkD], [0.45, C.pink], [1, i % 2 ? C.pinkL : C.pink]], { rings: 7, fat: 0.5 }), (x2, y, z, u, v) => ({ crest0: 1 - sstep(0.3, 0.8, v), crest1: sstep(0.3, 0.8, v) })));

  // ---------- wings: folded against the flanks behind the rider's legs
  M.each((s, k) => {
    put(soft, K.tint(K.skinGrid(10, 6, (u, v) => { const t = Math.PI * v, r = Math.sin(t), z = -0.31 + Math.cos(t) * 0.2, a = 1.36 + Math.sin(u * TAU) * 0.4 * r * (1 - 0.2 * v); return onBody(z, s * a, 0.05 + 0.055 * r * Math.max(-0.7, Math.cos(u * TAU)) + 0.01); }), (x, y, z) => lerpC(col(C.light), col(C.body), sstep(-0.5, -0.15, z))), 'wing' + k);
    for (let i = 0; i < 4; i++) { const a = 1.1 + i * 0.24, L = 0.72 - Math.abs(i - 1) * 0.06, pts = [0, 0.33, 0.66, 1].map((v) => onBody(-0.3 - L * v, s * mix(1.36 + (i - 1.5) * 0.1, a, v), 0.075 + 0.01 * i + 0.05 * v)); put(soft, plume(pts, 0.098, 0.022, pts[1].clone().sub(V3(0, prof(-0.45)[3], pts[1].z)).normalize(), [[0, C.body], [0.52, C.light], [0.6, C.pink], [1, C.pinkL]], { rings: 6 }), 'wf' + i + k); }
  });
  // ---------- tail: a fountain of plumes
  const tw = (x, y, z, u, v) => ({ tail0: 1 - sstep(0.25, 0.8, v), tail1: sstep(0.25, 0.8, v) }), row = (list, w, z0, up, cs) => list.forEach(([a, l]) => { const s = Math.sin(a), c = Math.cos(a), q = (r, h, z) => V3(s * r * l, 1.38 + h * l * mix(1, c, 0.75) + up, z0 - z * l); put(soft, plume([q(0, 0, 0), q(0.2, 0.28, 0.07), q(0.47, 0.56, 0.2), q(0.72, 0.68, 0.42), q(0.86, 0.6, 0.62), q(0.92, 0.45, 0.72)], w, 0.04, V3(s * 0.6, 1, 0.4), cs, { rings: 9, fat: 0.68 }), tw); });
  row([[0, 1.12], [0.5, 1.08], [-0.5, 1.08], [1.0, 0.98], [-1.0, 0.98]], 0.15, -0.78, 0, [[0, C.pinkD], [0.45, C.pink], [0.78, C.pink], [0.88, C.pinkL], [1, C.pinkL]]);
  row([[0.26, 0.82], [-0.26, 0.82], [0.8, 0.76], [-0.8, 0.76]], 0.12, -0.74, 0.03, [[0, C.pinkD], [0.4, C.pinkD], [0.8, C.pink], [1, C.pink]]);
  [[0.25, 0.6], [-0.25, 0.6]].forEach(([a, l]) => { const s = Math.sin(a), q = (r, h, z) => V3(s * r * l, 1.36 + h * l, -0.78 - z * l); put(soft, plume([q(0, 0, 0), q(0.3, 0.06, 0.2), q(0.5, 0.0, 0.5), q(0.55, -0.16, 0.7)], 0.1, 0.035, V3(0, 1, 0.1), [[0, C.deep], [0.6, C.body], [1, C.tip]], { rings: 7 }), 'tail0'); });

  // ---------- legs
  M.each((s, k) => {
    const x = s * HIPX, sx = (y, z, dx = 0) => V3(x + dx, y, z), Jn = (n) => n + k;
    const R = (v) => 0.05 + 0.03 * Math.exp(-(((v - 0.5) / 0.055) ** 2)) + 0.03 * sstep(0.25, 0, v) + 0.012 * sstep(0.9, 1, v);
    const wl = (px, y) => { const f = sstep(0.17, 0.06, y), m = sstep(0.67, 0.53, y) * (1 - f), t = sstep(0.98, 1.12, y); return { [Jn('foot')]: f, [Jn('meta')]: m, [Jn('thigh')]: t, [Jn('shin')]: Math.max(0, 1 - f - m - t) }; };
    put(satin, K.tint(K.tube([sx(1.09, 0.14), sx(0.84, 0.03), sx(ANK[0], ANK[1] - 0.005), sx(0.34, 0.0), sx(0.08, 0.06)], R, R, { seg: 7, rings: 13, up: V3(1, 0, 0) }), (a, y) => lerpC(col(C.leg), col(C.knob), Math.exp(-(((y - ANK[0]) / 0.07) ** 2)))), wl, true);
    // two enormous toes and a heel
    const flat = (g) => K.lumpy(g, (v) => { v.y = Math.max(0.002, v.y); });
    const toe = (dx0, dx1, L, w) => { const e = (v) => Math.sqrt(Math.max(0.02, 1 - Math.max(0, (v - 0.8) / 0.2) ** 2)), pts = [sx(0.07, 0.03, dx0), sx(0.085, 0.14, mix(dx0, dx1, 0.4)), sx(0.062, L * 0.75, mix(dx0, dx1, 0.8)), sx(0.058, L, dx1)];
      put(satin, solid(flat(K.tube(pts, (v) => w * mix(0.75, 1.12, sstep(0.2, 0.8, v)) * e(v), (v) => mix(0.065, 0.072, v) * e(v), { seg: 8, rings: 6 })), C.leg), (a, y, z) => ({ [Jn('foot')]: 1 - sstep(0.12, 0.26, z), [Jn('toe')]: sstep(0.12, 0.26, z) }), true);
      put(satin, solid(K.place(K.ball(w * 0.62, 0.032, 0.06, 7), { p: [x + dx1, 0.075, L - 0.01], r: [0.35, 0, 0] }), C.nail), Jn('toe'), true); };
    toe(-s * 0.02, -s * 0.075, 0.46, 0.082); toe(s * 0.03, s * 0.125, 0.35, 0.066);
    put(satin, solid(flat(K.place(K.ball(0.095, 0.085, 0.11, 9), { p: [x, 0.07, 0.04] })), C.leg), Jn('foot'), true);
    // fluffy shorts
    const S = [[1.24, 0.12, 0], [1.1, 0.2, 0.0], [0.96, 0.225, 0.04], [0.82, 0.19, 0.07], [0.7, 0.13, 0.06]], sr = (y) => { let i = 0; while (i < 3 && y < S[i + 1][0]) i++; const t = clamp((S[i][0] - y) / (S[i][0] - S[i + 1][0]), 0, 1.3); return [mix(S[i][1], S[i + 1][1], K.ease(Math.min(1, t))), mix(S[i][2], S[i + 1][2], t)]; };
    const sh = (y, a, l) => { const [r, cz] = sr(y); return V3(x + s * 0.02 + Math.sin(a) * (r * 0.86 + l), y, cz + Math.cos(a) * (r * 1.12 + l)); }, sw = (a, y) => ({ [Jn('thigh')]: 1 - 0.5 * sstep(0.95, 0.72, y), [Jn('shin')]: 0.5 * sstep(0.95, 0.72, y) });
    put(soft, shingle(sh, { s0: 0.98, s1: 0.7, depth: 0.09, n: 8, lift: 0.05, colors: [[0, C.deep], [0.5, C.light], [1, C.tip]] }), sw);
    put(soft, shingle(sh, { s0: 1.24, s1: 0.86, depth: 0.09, n: 8, phase: 0.3, lift: 0.055, colors: [[0, C.deep], [0.3, C.body], [0.8, C.body], [1, C.tip]] }), sw);
  });

  // ---------- racing saddle, stirrups, bridle and reins
  const cloth = put(satin, sheet(0.17, -0.46, (v) => 1.24 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 5)), 0.3) * 0.96 + 0.04, { lift: 0.022, th: 0.022, nu: 8, nv: 5, border: 0.055, c: C.cloth, bc: C.trim }), 'body');
  put(satin, sheet(0.1, 0.0, () => Math.PI - 1.1, { lift: 0.058, th: 0.02, nu: 8, nv: 1, border: 0.2, c: C.seat, off: Math.PI }), 'body');
  const seatY = (z) => 1.5 + 0.075 + 0.075 * sstep(-0.02, 0.13, z) + 0.12 * sstep(-0.2, -0.4, z);
  put(satin, paintUV(K.skinGrid(14, 10, (u, v) => { const z = mix(0.17, -0.44, v), e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 4)), 0.5), w = mix(0.13, 0.2, sstep(0.15, 0.8, v)) * (0.35 + 0.65 * e), a = u * TAU, c = Math.cos(a), b = 1.48; return V3(Math.sin(a) * w, c > 0 ? mix(b, b + (seatY(z) - b) * (0.6 + 0.4 * e), Math.pow(c, 0.7)) : b + c * 0.05, z); }, { capA: true, capB: true }), (u, v) => (v < 0.12 || v > 0.88 ? col(C.trim) : col(C.seatL))), 'seatPad');
  M.each((s, k) => {
    put(satin, solid(K.tube([onBody(0.03, s * 1.05, 0.05), onBody(0.03, s * 1.3, 0.055), V3(s * 0.475, 1.26, 0.03)], 0.03, 0.01, { seg: 6, rings: 5, up: V3(s, 0.2, 0) }), C.seat), (x, y, z, u, v) => ({ body: 1 - v, ['iron' + k]: v }));
    // big stirrup irons for big boots: they hang flat against the flank until somebody steps in
    const D = [[0.035, 0.27], [0.12, 0.235], [0.205, 0.11], [0.19, 0.0], [-0.19, 0.0], [-0.205, 0.11], [-0.12, 0.235], [-0.035, 0.27]]; put(gold, K.tube(D.map(([a, b]) => V3(s * 0.475, IRON[0] - 0.012 + b, IRON[1] + a)), 0.018, 0.016, { seg: 5, rings: 14, closed: true, up: V3(1, 0, 0) }), 'iron' + k); put(gold, K.place(K.rbox(0.09, 0.022, 0.36, 0.01, 1), { p: [s * 0.475, IRON[0] - 0.012, IRON[1]] }), 'iron' + k);
    putH(gold, K.place(K.ball(0.024, 0.024, 0.016, 8), { p: [s * 0.142, hy - 0.05, hz + 0.23], r: [0, s * Math.PI / 2, 0] }), 'head');
    // cheek strap, then the rein down to the hand
    putH(satin, solid(K.tube([V3(s * 0.138, hy - 0.05, hz + 0.23), ...[[-0.085, 0.13], [-0.08, 0.05], [-0.05, -0.04], [-0.02, -0.11]].map(([y, z]) => hitSkull(V3(s, hy + y, hz + z), V3(-s, 0, 0), 0.006)), V3(s * 0.07, hy - 0.005, hz - 0.178), V3(0, hy, hz - 0.192)], 0.015, 0.008, { seg: 5, rings: 10, up: V3(s, 0, -0.15) }), C.rein), 'head');
    put(satin, solid(K.tube([inHead(s * 0.146, hy - 0.055, hz + 0.23), V3(s * 0.23, 2.08, 0.82), V3(s * 0.23, 1.8, 0.56), V3(s * 0.16, 1.66, 0.3), V3(s * 0.13, 1.63, 0.17)], 0.017, 0.01, { seg: 5, rings: 13, up: V3(s, 0, 0.1) }), C.rein), (x, y, z, u, v) => ({ head: 1 - v, ['rein' + k]: v }));
  });
  put(satin, solid(K.tube([V3(-0.13, 1.63, 0.17), V3(-0.08, 1.6, 0.09), V3(0, 1.6, 0.06), V3(0.08, 1.6, 0.09), V3(0.13, 1.63, 0.17)], 0.015, 0.009, { seg: 5, rings: 10 }), C.rein), (x) => ({ reinL: clamp(0.5 - x * 4, 0, 1), reinR: clamp(0.5 + x * 4, 0, 1) }));
  putH(satin, solid(K.place(K.ring(0, 0.134, 0.066, 0.017, 0.01, { rings: 16, seg: 5 }), { r: [Math.PI / 2, 0, 0], p: [0, hy - 0.048, hz + 0.23] }), C.rein), 'head');
  // loose feathers for the bounce, folded away to nothing the rest of the time
  for (let i = 0; i < 4; i++) { const c = V3(0, 1.45, 0); put(soft, plume([V3(0, -0.14, 0), V3(0.02, -0.04, 0.01), V3(0.02, 0.06, 0.01), V3(-0.02, 0.15, 0)].map((q) => q.add(c)), 0.06, 0.014, V3(0, 0, 1), i % 2 ? [[0, C.pinkD], [0.5, C.pink], [1, C.pinkL]] : [[0, C.body], [0.5, C.light], [1, C.tip]], { rings: 5 }), 'fly' + i); }

  // racing number on the cloth
  const num = K.sticker(64, (g) => { K.oval(g, 0, 0, 0.92, 0.92, C.trim); K.poly(g, [[-0.42, 0.56], [0.46, 0.56], [0.46, 0.3], [0.06, -0.58], [-0.3, -0.58], [0.08, 0.26], [-0.42, 0.26]], C.pink); });
  const nd = [1, -1].map((s) => { const p = onBody(-0.17, s * 0.84, 0.05), n = onBody(-0.17, s * 0.84, 0.45).sub(p).normalize(), o = p.clone().addScaledVector(n, 0.4); return K.weld(K.decal(cloth, { from: [o.x, o.y + UP, o.z], dir: n.negate().toArray(), w: 0.17, h: 0.17, nx: 5, ny: 5, lift: 0.004 })); }), ng = K.merge(nd); ng.translate(0, -HY, 0); M.add(ng, K.stickerMat(num), 'body', { shadow: false });

  const W = '#ffffff'; M.skin(K.merge(soft), K.mat(W, { finish: 'skin' }), names); M.skin(K.merge(satin), K.mat(W, { finish: 'satin' }), names); gold.forEach((g) => g.deleteAttribute('color')); M.skin(K.merge(gold), K.mat(C.gold, { finish: 'metal' }), names);
  M.socket('seat', 'body', [0, 1.56 - BY, -0.2]);
  return M.bake();
}

// ---------- legs: put a foot at (y, z) on the ground and the leg works out its own bends (hidden knee forward, big knob backward)
const ang = (a, b) => Math.atan2(b[1] - a[1], a[0] - b[0]); // angle from straight down, forward positive
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const L0 = len(HIP, KNEE), L1 = len(KNEE, ANK), L2 = len(ANK, FOOT), A0 = ang(HIP, KNEE), A1 = ang(KNEE, ANK), A2 = ang(ANK, FOOT);
function leg(J, k, y, z, pitch = 0, toe = 0, splay = 0) {
  const p = J.hips.rotation.x, c = Math.cos(p), s = Math.sin(p), oy = HIP[0] - HY, oz = HIP[1], H = [J.hips.position.y + oy * c - oz * s, J.hips.position.z + oy * s + oz * c], F = [y, z], aim = ang(H, F);
  let a = aim + 0.72 + 0.5 * clamp((1.0 - len(H, F)) / 0.5, 0, 1.4), Kn; for (let i = 0; i < 14; i++) { Kn = [H[0] - Math.cos(a) * L0, H[1] + Math.sin(a) * L0]; if (len(Kn, F) < (L1 + L2) * 0.99) break; a = mix(a, aim, 0.2); }
  const d = clamp(len(Kn, F), 0.12, (L1 + L2) * 0.995), b = ang(Kn, F), q = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), a1 = b - q, An = [Kn[0] - Math.cos(a1) * L1, Kn[1] + Math.sin(a1) * L1], a2 = ang(An, F);
  const r0 = -(a - A0) - p, r1 = -(a1 - A1), r2 = -(a2 - A2); J['thigh' + k].rotation.set(r0, 0, splay); J['shin' + k].rotation.x = r1 - (r0 + p); J['meta' + k].rotation.x = r2 - r1; J['foot' + k].rotation.set(pitch - r2, 0, -splay); J['toe' + k].rotation.x = toe;
}
const G = FOOT[0], Z = FOOT[1];
// neck: four bends (positive = forward) and where the beak points (positive = down), whatever the neck does
function neck(J, a, pitch = 0, yaw = 0, tilt = 0) { let s = J.hips.rotation.x + J.body.rotation.x; for (let i = 0; i < 4; i++) { J['neck' + i].rotation.x = a[i]; J['neck' + i].rotation.y = yaw * 0.12; s += a[i]; } J.head.rotation.set(pitch - s, yaw * 0.6, tilt); }
function wings(J, open, up, fan = open, sweep = 0) { for (const [k, s] of [['L', -1], ['R', 1]]) { J['wing' + k].rotation.set(0, -s * open * 1.25 + s * sweep, s * up, 'ZYX'); for (let i = 0; i < 4; i++) J['wf' + i + k].rotation.x = (1.5 - i) * -0.26 * fan; } }
const tailUp = (J, a, b = a * 0.6, side = 0) => { J.tail0.rotation.set(a, side, 0); J.tail1.rotation.set(b, side * 0.7, 0); };
const crest = (J, a, b = a) => { J.crest0.rotation.x = a; J.crest1.rotation.x = b; };
const look = (g, m) => { const e = g.userData.eyeMat, q = eyeMap(m); if (e.map !== q) e.map = q; };
const bump = (u, a, b, c, d) => sstep(a, b, u) * (1 - sstep(c, d, u));

function animate(group, t, { anim = 'idle', ridden = false } = {}) {
  const J = group.userData.model.rest(), S = Math.sin, W = (hz, ph = 0) => Math.sin((t * hz + ph) * TAU);
  for (let i = 0; i < 4; i++) J['fly' + i].scale.setScalar(0.001);
  let eye = (t % 3.4) < 0.13 || ((t + 0.3) % 6.8) < 0.1 ? 'shut' : 'open';
  if (anim === 'walk') {
    const hz = 1.05, u = t * hz, w = u * TAU; J.hips.position.y = HY - 0.035 + 0.028 * Math.cos(w * 2 + 0.5); J.hips.rotation.x = -0.03; J.body.rotation.z = 0.05 * S(w); J.body.rotation.y = 0.06 * Math.cos(w);
    ['L', 'R'].forEach((k, i) => { const p = (((u + i * 0.5) % 1) + 1) % 1; let z, y = G, pt = 0, toe = 0; if (p < 0.56) { const q = p / 0.56; z = mix(0.34, -0.3, q); pt = 0.55 * sstep(0.78, 1, q); toe = -pt; y += 0.05 * sstep(0.78, 1, q); } else { const q = (p - 0.56) / 0.44; z = mix(-0.3, 0.34, K.ease(q)); y = G + 0.05 * (1 - q) + 0.3 * S(q * Math.PI); pt = 0.55 * (1 - sstep(0, 0.4, q)) + 0.5 * S(q * Math.PI) - 0.3 * bump(q, 0.6, 0.85, 0.95, 1); toe = 0.75 * S(q * Math.PI); } leg(J, k, y, Z + z - 0.03, pt, toe); });
    const pk = S(w * 2 - 0.6); neck(J, [0.12 * pk, 0.1 * pk - 0.05, -0.12 * pk, -0.1 * pk], -0.14 + 0.05 * S(w * 2 + 0.6), 0.12 * S(w * 0.5)); wings(J, 0.03 + 0.03 * S(w * 2), 0.03, 0.1); tailUp(J, 0.06 * S(w * 2 - 1), 0.1 * S(w * 2 - 2), 0.16 * S(w - 0.6)); crest(J, 0.1 * S(w * 2 - 1.4), 0.16 * S(w * 2 - 2.2)); M2(J, w, 0.05);
  } else if (anim === 'run' || anim === 'charge') {
    const ch = anim === 'charge', P = 2.4, c = ((t % P) + P) % P, go = ch ? sstep(0.42, 0.62, c) * (1 - sstep(2.05, 2.35, c)) : 1, wind = ch ? bump(c, 0.02, 0.3, 0.4, 0.58) : 0, hz = ch ? 5 / P : 2.05, u = (ch ? c : t) * hz, w = u * TAU;
    J.hips.position.y = HY - 0.05 - 0.05 * go + 0.06 * go * Math.cos(w * 2 + 0.9) - 0.12 * wind; J.hips.position.z = -0.12 * wind; J.hips.rotation.x = (0.13 + (ch ? 0.1 : 0)) * go - 0.2 * wind + 0.045 * go * S(w * 2 + 1.7); J.body.rotation.z = 0.05 * go * S(w); J.body.rotation.y = 0.07 * go * Math.cos(w);
    ['L', 'R'].forEach((k, i) => { const p = (((u + i * 0.5) % 1) + 1) % 1; let z, y = G, pt = 0, toe = 0; if (p < 0.36) { const q = p / 0.36; z = mix(0.5, -0.6, q); const e = sstep(0.6, 1, q); pt = 0.8 * e; toe = -0.55 * e; y += 0.08 * e; } else { const q = (p - 0.36) / 0.64; z = K.cr(-0.2, -0.6, 0.2, 0.9, clamp(q / 0.6, 0, 1)); if (q > 0.6) z = mix(0.2, 0.5, S((q - 0.6) / 0.4 * Math.PI * 0.85) / S(Math.PI * 0.85) * 0.5 + (q - 0.6) / 0.4 * 0.5); y = G + 0.08 * (1 - q) + 0.5 * Math.pow(S(Math.pow(q, 0.8) * Math.PI), 1.1); pt = mix(0.8, 1.5, sstep(0, 0.25, q)) * (1 - sstep(0.35, 0.85, q)) - 0.25 * bump(q, 0.75, 0.9, 0.96, 1); toe = 0.8 * bump(q, 0, 0.25, 0.6, 0.9) - 0.55 * (1 - sstep(0, 0.15, q)); }
      const st = Z + (i ? 0.06 : -0.06); leg(J, k, mix(G + (i ? 0.16 * wind * Math.abs(S(c * 16)) : 0), y, go), mix(st, z, go), pt * go, toe * go); });
    const n = S(w * 2 - 0.4) * go; const wn = ridden ? 0.12 : 1; if (ch) neck(J, [0.5 * go - 0.5 * wind * wn + 0.05 * n, 0.42 * go - 0.25 * wind * wn, 0.25 * go + 0.35 * wind * wn, 0.05 * go + 0.3 * wind * wn - 0.05 * n], 0.12 * go + 0.25 * wind); else neck(J, [0.2 + 0.11 * n, 0.12 + 0.09 * n, -0.02 - 0.12 * n, -0.02 - 0.12 * n], -0.04 + 0.05 * S(w * 2 + 0.8));
    wings(J, (ch ? 0.62 : 0.3) * go + 0.25 * wind + 0.06 * n, 0.12 * go + 0.05 * n, 0.5 * go + 0.4 * wind); tailUp(J, -0.32 * go + 0.25 * wind + 0.07 * n, -0.3 * go + 0.14 * S(w * 2 - 1.6) * go, 0.07 * S(w) * go); crest(J, -0.35 * go + 0.4 * wind + 0.08 * n, -0.3 * go + 0.16 * S(w * 2 - 1.8) * go); M2(J, w, 0.14 * go); if (ch) { eye = 'fierce'; J.jaw.rotation.x = 0.3 * go; } else if (eye !== 'shut') eye = 'open';
  } else if (anim === 'jump') {
    const P = 2.1, c = ((t % P) + P) % P, a = 0.3, b = 0.82, d = 1.62; let y = 0, v = 0; if (c > a && c < b) { const q = (c - a) / (b - a); y = 0.62 * (1 - (1 - q * 1.35) ** 2); v = 1 - q * 1.35; } else if (c >= b && c < d) { const q = (c - b) / (d - b), y0 = 0.62 * (1 - 0.35 ** 2), pk = 1.05, r = Math.sqrt((pk - y0) / pk), m = r / (1 + r); y = pk - pk * ((q - m) / (1 - m)) ** 2; v = (m - q) / (1 - m); }
    const air = sstep(a - 0.03, a + 0.07, c) * (1 - sstep(d - 0.06, d + 0.03, c)), cr = bump(c, 0.0, 0.18, 0.24, 0.33), ld = Math.exp(-Math.max(0, c - d) * 7) * S(Math.max(0, c - d) * 12) * (c > d ? 1.4 : 0), kick = bump(c, b - 0.08, b, b + 0.05, b + 0.2), f1 = bump(c, a, a + 0.1, a + 0.12, a + 0.32);
    J.all.position.y = y; J.hips.position.y = HY - 0.26 * cr - 0.3 * ld; J.hips.rotation.x = 0.16 * cr - 0.2 * air * clamp(v, -0.5, 1) + 0.1 * ld; const tk = air * (0.55 + 0.45 * clamp(-v * 1.2 + 0.3, 0, 1)) * (1 - 0.8 * kick) * (1 - sstep(d - 0.28, d - 0.04, c)) * (1 - f1 * 0.9);
    leg(J, 'L', G + 0.4 * tk - 0.0, Z + 0.26 * tk + 0.05 * air, 0.55 * air * (1 - sstep(d - 0.2, d, c)), 0.35 * air); leg(J, 'R', G + 0.3 * tk, Z - 0.34 * tk - 0.12 * air * (1 - sstep(d - 0.2, d, c)), 0.95 * air * (1 - sstep(d - 0.2, d, c)), 0.35 * air);
    const flap = air * (0.62 - 0.75 * f1 - 0.95 * kick + 0.12 * S(c * 30) * (v < 0 ? 1 : 0)); wings(J, air * 1.0 + 0.15 * cr + 0.3 * Math.max(0, ld), flap, air * 1.15, 0.2 * cr); neck(J, [0.4 * cr - 0.1 * air * v + 0.35 * ld, 0.3 * cr + 0.12 * air + 0.2 * ld, -0.35 * cr - 0.25 * ld, -0.3 * cr - 0.12 * air - 0.2 * ld], -0.12 - 0.1 * air * v + 0.15 * cr); tailUp(J, 0.2 * cr - 0.3 * air * v + 0.4 * ld, -0.4 * air * v + 0.5 * ld); crest(J, -0.3 * air * v + 0.3 * ld, -0.4 * air * v + 0.4 * ld); J.jaw.rotation.x = 0.4 * kick + 0.25 * f1; if (kick > 0.3) eye = 'fierce'; else if (cr > 0.4) eye = 'open'; J.body.scale.set(1 + 0.05 * (cr + ld), 1 - 0.07 * (cr + ld), 1); M2(J, c * 14, 0.2 * air * (1 - sstep(d - 0.2, d, c)));
  } else if (anim === 'bounced') {
    const P = 1.6, u = ((t % P) + P) % P, sp = (hz, damp, dl = 0) => { const q = u - dl; return q < 0 ? 0 : Math.exp(-q * damp) * S(q * hz * TAU); }, d = sp(1.9, 3.6), n = sp(1.9, 3.0, 0.07), pf = bump(u, 0.0, 0.1, 0.4, 1.15);
    J.hips.position.y = HY - 0.46 * d; J.hips.rotation.x = 0.1 * d; J.body.scale.set(1 + 0.16 * d, 1 - 0.24 * d, 1 + 0.08 * d); J.seatPad.scale.y = 1 - 0.35 * d; J.body.rotation.z = 0.05 * sp(3, 4, 0.1);
    leg(J, 'L', G, Z + 0.05, 0, 0, -0.1 * d); leg(J, 'R', G, Z - 0.05, 0, 0, 0.1 * d);
    neck(J, [-0.55 * n, 0.95 * n, 0.6 * n, -0.75 * n], -0.1 - 0.35 * sp(1.9, 3, 0.12), 0, 0.14 * sp(2.6, 3, 0.1)); wings(J, 0.85 * pf, 0.5 * pf - 0.5 * n * pf + 0.14 * S(u * 34) * pf, pf); tailUp(J, 0.55 * pf - 0.5 * n, -0.7 * sp(1.9, 2.8, 0.12)); crest(J, 0.8 * pf - 0.5 * n, 0.4 * pf - 0.6 * sp(2.2, 2.8, 0.1));
    for (let i = 0; i < 3; i++) { const q = 0.1 * pf + 0.05 * sp(4, 4, 0.04 * i); J['tier' + i].scale.set(1 + q, 1 + q, 1 - q * 0.3); } J.jaw.rotation.x = 0.55 * bump(u, 0.02, 0.08, 0.35, 0.6); for (const [k, s] of [['L', -1], ['R', 1]]) J['iron' + k].position.y += 0.12 * n, J['iron' + k].position.x += s * 0.16 * Math.abs(n);
    eye = u > 0.03 && u < 0.62 ? 'wide' : u < 0.82 && u >= 0.62 ? 'shut' : 'fierce'; if (u > 1.35 || u < 0.03) eye = 'open';
    for (let i = 0; i < 4; i++) { const q = u - 0.05 - i * 0.03, f = J['fly' + i], a = [0.9, 2.5, 3.9, 5.4][i]; if (q > 0) { const o = 1 - Math.exp(-q * 3.2); f.position.set(S(a) * (0.35 + 0.75 * o) + 0.08 * S(q * 7 + i), 1.42 + 1.1 * o - 0.55 * q * q, Math.cos(a) * (0.3 + 0.75 * o) - 0.1); f.rotation.set(0.5 * S(q * 6 + i), q * 3 + i, a + 0.9 * S(q * 7 + i)); f.scale.setScalar(Math.max(0.001, sstep(0, 0.08, q) * (1 - sstep(1.05, 1.42, q)))); } }
  } else { // idle, 8 seconds: look about, shake the crest, preen a wing
    const P = 8, c = ((t % P) + P) % P, br = W(0.375), pr = ridden ? 0 : bump(c, 4.3, 4.95, 6.3, 6.9), nib = pr * S(c * 21) * bump(c, 4.9, 5.1, 6.1, 6.3), l1 = bump(c, 0.5, 0.8, 1.9, 2.15), l2 = bump(c, 2.15, 2.45, 3.5, 3.9), fl = bump(c, 7.0, 7.1, 7.35, 7.7), sh = fl * S(c * 42), wt = bump(c, 1.6, 2.3, 5.6, 6.6);
    J.hips.position.y = HY - 0.012 + 0.012 * br - 0.02 * pr; J.body.rotation.z = 0.035 * (wt - 0.5) + 0.02 * sh; J.body.rotation.y = 0.05 * sh - 0.05 * pr; J.body.scale.set(1 + 0.012 * br, 1 + 0.012 * br, 1); leg(J, 'L', G, Z + 0.04); leg(J, 'R', G, Z - 0.05);
    const yaw = (0.95 * l1 - 0.85 * l2) * (ridden ? 0.7 : 1); neck(J, [0.03 * br - 0.3 * pr, -0.03 * br - 0.1 * l1 + 0.25 * pr, -0.03 * br + 0.85 * pr, 0.03 * br + 0.7 * pr + 0.03 * nib], -0.12 - 0.08 * (l1 + l2) + 0.95 * pr + 0.08 * nib, yaw, 0.1 * l1 - 0.08 * l2 + 0.2 * sh); for (let i = 0; i < 4; i++) J['neck' + i].rotation.y += pr * 0.62; J.head.rotation.y += pr * 0.35;
    wings(J, 0.02 + 0.02 * br + 0.12 * fl, 0.12 * Math.abs(sh), 0.1); J.wingR.rotation.set(0, -0.35 * pr - 0.02, 0.3 * pr + 0.12 * Math.abs(sh), 'ZYX'); for (let i = 0; i < 4; i++) J['wf' + i + 'R'].rotation.x += (1.5 - i) * -0.18 * pr; tailUp(J, 0.03 * br + 0.25 * fl, 0.05 * W(0.375, -0.15), 0.12 * W(0.25) + 0.25 * sh); crest(J, 0.04 * W(0.5) + 0.35 * fl, 0.07 * W(0.5, -0.12) + 0.3 * sh); if (pr > 0.5 || (fl > 0.4)) eye = 'shut';
  }
  look(group, eye);
}
// stirrups and reins swing with the stride
function M2(J, w, a) { for (const [k, s] of [['L', -1], ['R', 1]]) { J['iron' + k].position.z += a * 0.4 * Math.sin(w * 2 + s); J['iron' + k].position.x += s * a * 0.4 * (1 + Math.sin(w * 2 - 1)); J['iron' + k].rotation.x = -a * 1.6 * Math.sin(w * 2 + s); J['rein' + k].position.y += a * 0.12 * Math.sin(w * 2 - 0.8); } }

// ---------- with Pip in the saddle
function buildRidden() {
  const g = build(), J = g.userData.J, pip = makePip(); J.seat.add(pip.root); g.userData.pip = pip; return g;
}
const v0 = V3(0, 0, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qt = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI / 2);
function animateRidden(g, t, o) {
  animate(g, t, { ...o, ridden: true }); const J = g.userData.J, pip = g.userData.pip, fast = o.anim === 'run' || o.anim === 'charge'; pip.pose(t, 'ride', o.dt || 1 / 60);
  pip.root.position.set(0, -0.36, 0); const P = pip.joints; P.spine.rotation.x += fast ? 0.08 : 0; P.head.rotation.x -= fast ? 0.12 : 0;
  J.neck0.rotation.x += 0.24; J.neck2.rotation.x -= 0.12; J.neck3.rotation.x -= 0.12; // carry the head further forward, clear of the rider
  for (const [k, s] of [['L', -1], ['R', 1]]) { P['leg' + k].rotation.set(-0.75, 0, s * 0.8); P['shin' + k].rotation.set(0.7, 0, -s * 0.3); P['foot' + k].rotation.set(0.05, s * 0.15, -s * 0.45); J['rein' + k].position.set(s * 0.2, 1.8 - BY, 0.2); } J.crest0.rotation.x += 0.3; J.crest1.rotation.x += 0.2;
  g.updateMatrixWorld(true); J.body.getWorldQuaternion(qa).invert();
  for (const k of ['L', 'R']) { pip.reach(k, J['rein' + k].getWorldPosition(v0)); const f = pip.J['foot' + k]; f.localToWorld(v0.set(0, 0, 0.09)); J['iron' + k].position.copy(J.body.worldToLocal(v0)); J['iron' + k].quaternion.copy(qa).multiply(f.getWorldQuaternion(qb)).multiply(qt); }
}

export default {
  id: 'travel_zoomstrut', label: 'Zoomstrut', family: 'Mounts', old: 'mount_travel_zoomstrut',
  blurb: 'Still the dark runner bird with a peach neck, pink crest and tail, orange legs and a teal saddle. It is now a vain racing champion, with long lashes, a feather collar, fluffy shorts, very large feet, a proper tail, and stirrups and reins that Pip really uses.',
  bounce: 'The body dips on bending legs and the saddle flattens, the neck folds down and springs back a moment later, the wings and every row of feathers puff out, and four loose feathers drift away. It ends with an offended glare.',
  notes: 'Size: the saddle top is about 0.15 m higher than the old seat. Use the "seat" socket (0, 1.69, -0.2), with the root of Pip 0.36 m below it; animateRidden shows the leg pose. Hands go to joints reinL and reinR, the stirrups (ironL, ironR) are placed under his boots each frame, and both spring back to hanging loose when nobody rides. ' +
    'Legs: the leg() function plants each foot at a height and distance and works out the bends, so feet can follow slopes. walk covers about 1.2 m per stride and is meant for about 1.2 m/s, so speed up its clock to match the ground speed. jump shows both jumps in one loop: the first leap, then a wing beat for the second. charge has a short wind-up, then the lowered neck: the neck and head hitboxes should follow their joints there. ' +
    'Faces are swapped on userData.eyeMat (open, shut, wide, fierce). Colours are painted on the surface from the list C, so a wild version needs its own list and no saddle parts.',
  build, animate, anims: ['idle', 'walk', 'run', 'jump', 'charge', 'bounced'],
  hitbox: [
    { type: 'capsule', size: [0.41, 1.4], pos: [0, 1.32, -0.76], rot: [Math.PI / 2, 0, 0], bouncy: true, note: 'body and saddle: landing here bounces Pip, or puts Pip in the saddle when they ask to ride' },
    { type: 'capsule', size: [0.13, 1.0], pos: [0, 1.5, 0.76], note: 'neck' },
    { type: 'sphere', size: [0.27], pos: [0, 2.55, 0.82], bouncy: true, note: 'head, follows the head joint' },
    { type: 'capsule', size: [0.11, 1.0], pos: [-0.2, 0, 0], note: 'left leg' }, { type: 'capsule', size: [0.11, 1.0], pos: [0.2, 0, 0], note: 'right leg' }],
  views: [{ label: 'On its own' }, { label: 'Ridden by Pip', build: buildRidden, animate: animateRidden, anims: ['idle', 'walk', 'run', 'jump', 'charge'] }],
};
