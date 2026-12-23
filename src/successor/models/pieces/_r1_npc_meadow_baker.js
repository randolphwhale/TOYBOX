// Baker: a big, round, flour-dusted townsperson shaped like a proving bun. Risen-dough hat that slumps to one side, a croissant for a
// moustache, currant eyes, rolled sleeves, and an enamel tray with a hot loaf and a cup, balanced on one palm.
import * as K from '../kit.js';
import { folkRig, folkPose, blink } from '../folk.js';
const { V3, TAU, THREE, clamp, mix, sstep, loft, tube, ring, lathe, ball, place, tint, merge } = K;
const C = { white: '#fffaf0', cream: '#f8d890', creamDk: '#e2b566', blue: '#3f7fd6', blueDk: '#2f62b0', skin: '#ffc794', nose: '#ff8f76', brown: '#8f4a20', brownLt: '#bf6a2a', trouser: '#80502f', clog: '#dd9a4a', sole: '#7a4526', crust: '#d98a3a', crustDk: '#b5642a', crumb: '#ffe6b0', wood: '#d9a263', mouth: '#5a1626', tongue: '#f0707a', coffee: '#6b3a1e', ink: '#1c1420' };
const DIM = { hip: 0.38, neck: 0.98, shX: 0.35, shY: 0.88, upper: 0.2, fore: 0.19, hipX: 0.2, thigh: 0.11, ankle: 0.13, armOut: 0.6, lean: -0.04 };
const HY = 1.215, HEAD = [0.365, 0.275, 0.31]; // middle and radii of the head
const SCALE = 1.14; // a big person: drawn at 1.95 m, shown at 2.2 m
const TRAY = [-0.63, 0.9, 0.31];

// ---------- faces
const E = { open: 0, shut: 1, happy: 2, wide: 3, dizzy: 4 };
const faceTex = (mode) => K.sticker(128, (g) => { // 2:1, one unit = 0.18 m
  for (const s of [-1, 1]) K.oval(g, s * 1.42, -0.14, 0.35, 0.27, '#ff9c80');
  // a dab of flour on one cheek
  for (const [x, y, q] of [[1.36, 0.04, 0.1], [1.5, 0.1, 0.12], [1.64, 0.1, 0.08], [1.32, 0.2, 0.045]]) K.oval(g, x, y, q, q * 0.9, '#fff6e4');
  for (const s of [-1, 1]) {
    g.save(); g.translate(s * 0.66, 0.27);
    if (mode === E.shut) K.line(g, [[-0.21, 0.02], [0, -0.17, 0.21, 0.02]], C.ink, 0.11);
    else if (mode === E.happy) K.line(g, [[-0.24, -0.12], [0, 0.32, 0.24, -0.12]], C.ink, 0.125);
    else if (mode === E.dizzy) { g.strokeStyle = C.ink; g.lineWidth = 0.08; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 2.1 * s, r = 0.02 + i / 40 * 0.27; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.1); } g.stroke(); }
    else { const k = mode === E.wide ? 1.16 : 1; K.oval(g, 0, 0, 0.215 * k, 0.345 * k, C.ink); K.oval(g, 0.07, 0.14 * k, 0.085 * k, 0.11 * k, '#fff'); K.oval(g, -0.06, -0.17 * k, 0.045, 0.05, '#8f7480'); }
    g.restore();
    if (mode === E.open || mode === E.wide) K.line(g, [[s * 0.66 - 0.2, -0.16], [s * 0.66, -0.08, s * 0.66 + 0.2, -0.16]], '#e8946c', 0.05); // smiling lower lids
  }
}, 2);
let T; const tex = () => (T ??= {
  faces: Object.keys(E).map((k) => faceTex(E[k])),
  steam: K.sticker(64, (g) => { for (const [x, h, a] of [[-0.38, 0.55, 0.65], [0.1, 0.85, 0.85], [0.5, 0.45, 0.6]]) K.line(g, [[x, -0.85], [x - 0.25, -0.6 + h * 0.3, x, -0.45 + h * 0.35], [x + 0.25, -0.3 + h * 0.5, x, -0.85 + h * 1.75]], `rgba(255,255,255,${a})`, 0.13); }),
});

// ---------- the body: one bun-shaped surface that the tunic, apron, tie and pocket all share
const BODY = [[0.255, 0.3, 0.28, 0], [0.29, 0.42, 0.385, 0.01], [0.365, 0.505, 0.47, 0.03], [0.47, 0.54, 0.51, 0.045], [0.61, 0.52, 0.485, 0.04], [0.75, 0.445, 0.4, 0.015], [0.87, 0.365, 0.315, -0.005], [0.96, 0.27, 0.24, 0], [1.02, 0.17, 0.17, 0.01]];
const bodyR = (y) => { let i = 0; while (i < BODY.length - 2 && BODY[i + 1][0] < y) i++; const t = clamp((y - BODY[i][0]) / (BODY[i + 1][0] - BODY[i][0]), 0, 1), q = (j, k) => BODY[clamp(j, 0, BODY.length - 1)][k]; return [1, 2, 3].map((k) => K.cr(q(i - 1, k), q(i, k), q(i + 1, k), q(i + 2, k), t)); };
const onBody = (a, y, lift = 0) => { const [rx, rz, cz] = bodyR(y); return V3(Math.sin(a) * (rx + lift), y, cz + Math.cos(a) * (rz + lift)); }; // a = 0 is the front
const wBody = (x, y, z) => { const b = sstep(-0.05, 0.42, z) * Math.exp(-(((y - 0.5) / 0.24) ** 2)) * 0.85, h = sstep(0.5, 0.28, y); return [['belly', b], ['hips', (1 - b) * h], ['spine', (1 - b) * (1 - h)]]; };

function skinner(M) { // every part is tied to its joint and merged by material: a whole person in a handful of draws
  const names = Object.keys(M.J).filter((n) => M.J[n].isBone), bags = {};
  const put = (key, geo, color, joint, o) => { // geometry is given in standing pose, in metres from the floor
    if (o) place(geo, o); if (color) tint(geo, () => color); if (!geo.attributes.color) tint(geo, () => 1);
    const p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const l = typeof joint === 'string' ? [[joint, 1]] : joint(p.getX(i), p.getY(i), p.getZ(i)); l.forEach(([n, w], c) => { si[i * 4 + c] = names.indexOf(n); sw[i * 4 + c] = w; }); }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); (bags[key] ??= []).push(geo); return geo;
  };
  return { put, done(mats) { for (const k in bags) { const m = M.skin(merge(bags[k]), mats[k], names, { receive: k !== 'skin' }); m.updateWorldMatrix = function (u, d) { THREE.Object3D.prototype.updateWorldMatrix.call(this, u, d); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; } } };
}
// cloth laid on the body: angle half-width A(y), from y0 up to y1, with real thickness and a finished back
const cloth = (y0, y1, A, lift, { th = 0.022, seg = 32, rings = 12, at = onBody, shift = 0 } = {}) => K.skinGrid(seg, rings, (u, v) => {
  const y = mix(y0, y1, v), out = u < 0.5, q = out ? u * 2 : 2 - u * 2, a = mix(-1, 1, q) * A(y, v) + shift, e = Math.min(1, Math.min(q, 1 - q) * 7), ev = Math.min(1, Math.min(v, 1 - v) * 9);
  return at(a, y, lift(y, a) + (out ? th * Math.sqrt(e * (0.35 + 0.65 * ev)) : -0.004));
}, { capA: true, capB: true });

function build(opts = {}) {
  const accent = opts.accent || C.blue, M = new K.Model('baker'), t = tex(); folkRig(M, DIM); const D = M.D;
  M.joint('belly', 'spine', [0, 0.13, 0.1]); const sp = (x, y, z) => [x, y - D.hip - 0.02, z], hd = (x, y, z) => [x, y - D.neck, z];
  M.joint('tray', 'spine', sp(...TRAY)); M.joint('loaf', 'tray', [-0.075, 0.03, 0.05]); M.joint('cup', 'tray', [0.115, 0.03, -0.045]);
  M.joint('hat', 'head', hd(0, 1.36, -0.01)); M.joint('puff', 'hat', [0, 0.14, 0]); M.joint('stache', 'head', hd(0, 1.135, 0.31)); M.joint('mouth', 'head', hd(0, 1.055, 0.275)); M.joint('bow', 'spine', sp(0, 0.735, -0.5));
  M.each((s, k) => M.joint('brow' + k, 'head', hd(s * 0.115, 1.342, 0.285)));
  for (let i = 0; i < 6; i++) M.joint('dust' + i, null, [0, 1.5, 0]);
  const S = skinner(M), P = S.put;

  // ---- tunic, trousers
  P('cloth', tint(loft(BODY, { seg: 20, rings: 10 }), (x, y) => { const a = new THREE.Color(C.creamDk), b = new THREE.Color(C.cream), k = sstep(0.25, 0.5, y) * (1 - 0.35 * sstep(0.88, 0.99, y)); return [mix(a.r, b.r, k), mix(a.g, b.g, k), mix(a.b, b.b, k)]; }), null, wBody);
  // ---- apron: narrow bib, wide skirt that hangs clear of the belly
  const apA = (y) => mix(1.22, 0.5, sstep(0.58, 0.76, y)) - 0.05 * sstep(0.8, 0.95, y) - 0.12 * sstep(0.3, 0.16, y);
  const apAt = (a, y, l) => { const yy = Math.max(y, 0.42), p = onBody(a, yy, l + 0.05 * Math.max(0, 0.42 - y) * Math.cos(a * 9)); p.y = y; const k = sstep(0.42, 0.2, y); p.x *= 1 - 0.05 * k; p.z -= 0.03 * k; return p; };
  P('cloth', K.shadeBelow(cloth(0.225, 0.9, apA, () => 0.008, { at: apAt, seg: 28, rings: 7 }), 0.17, 0.42, 0.86), C.white, wBody);
  P('cloth', cloth(0.262, 0.302, apA, () => 0.022, { at: apAt, seg: 28, rings: 2, th: 0.018 }), accent, wBody);
  P('cloth', cloth(0.425, 0.6, (y) => 0.36 - 0.06 * sstep(0.48, 0.42, y), () => 0.04, { at: apAt, seg: 14, rings: 4, th: 0.02 }), '#fff3da', wBody);
  P('cloth', cloth(0.575, 0.61, () => 0.375, () => 0.047, { at: apAt, seg: 12, rings: 2, th: 0.022 }), accent, wBody);
  // straps over the shoulders, tie round the waist, bow behind
  const band = (pts, w, h, o) => tube(pts, w, h, { seg: 5, rings: 14, ...o });
  for (const s of [-1, 1]) P('cloth', K.skinGrid(4, 7, (u, v) => { const y = 0.87 + 0.12 * Math.sin(v * Math.PI), a = mix(0.42, Math.PI - 0.3, v), c = Math.cos(u * TAU), n = Math.sin(u * TAU), p = onBody(s * a, y, 0.012 + n * 0.012); return p.add(V3(0, 0, 0)).addScaledVector(V3(Math.cos(s * a), 0, -Math.sin(s * a)), 0).add(V3(s * c * 0.032, 0, 0)); }, { capA: true, capB: true }), C.white, 'spine');
  P('cloth', K.skinGrid(22, 3, (u, v) => { const a = u * TAU, y = mix(0.7, 0.76, v); return onBody(a, y, 0.004 + 0.016 * Math.sin(v * Math.PI)); }), C.white, wBody);
  for (const s of [-1, 1]) {
    P('cloth', K.skinGrid(7, 5, (u, v) => { const w = 0.02 + 0.06 * Math.sin(Math.min(1, v * 1.05) * Math.PI * 0.62); return V3(s * (0.02 + v * 0.16), 0.735 + 0.03 * v + Math.cos(u * TAU) * w, -0.525 + 0.06 * v * v + Math.sin(u * TAU) * 0.022 * (0.6 + v)); }, { capA: true, capB: true }), C.white, 'bow');
    P('cloth', band([V3(s * 0.01, 0.73, -0.525), V3(s * 0.06, 0.65, -0.525), V3(s * 0.1, 0.53, -0.52), V3(s * 0.12, 0.44, -0.505)], (v) => 0.02 + 0.02 * v, 0.01, { rings: 4, up: V3(0, 0, 1) }), C.white, 'bow');
  }
  P('cloth', ball(0.036, 0.04, 0.03, 7), C.white, 'bow', { p: [0, 0.735, -0.535] });
  // ---- neckerchief: a soft roll with a knotted pair of tails at the side of the throat
  P('cloth', ring(0.985, 0.235, 0.225, 0.052, 0.045, { cz: 0.02, seg: 6, rings: 18, tilt: 0.02 }), accent, 'spine');
  P('cloth', K.lumpy(ball(0.045, 0.04, 0.035, 7), () => {}), accent, 'spine', { p: [0, 0.955, 0.262] });
  for (const s of [-1, 1]) P('cloth', band([V3(0, 0.955, 0.265), V3(s * 0.06, 0.915, 0.31), V3(s * 0.105, 0.85, 0.35)], (v) => 0.014 + 0.04 * v, 0.012, { rings: 5, up: V3(0, 0.4, 1) }), accent, 'spine');

  // ---- arms: puffed sleeve, rolled cuff, strong bare forearm, floury hand
  const two = (hi, lo, y0, b) => (x, y) => { const k = x < 0 ? 'L' : 'R', q = sstep(y0 + b, y0 - b, y); return [[hi + k, 1 - q], [lo + k, q]]; };
  const flour = (g, y0, y1) => tint(g, (x, y) => { const a = new THREE.Color(C.skin), b = new THREE.Color('#fff0dc'), q = sstep(y1, y0, y); return [mix(a.r, b.r, q), mix(a.g, b.g, q), mix(a.b, b.b, q)]; });
  M.each((s, k) => {
    const x = s * D.shX, y = D.shY, el = y - D.upper, w = el - D.fore;
    P('cloth', loft([[el + 0.0, 0.1, 0.1], [el + 0.05, 0.125, 0.125], [el + 0.13, 0.135, 0.135], [y - 0.01, 0.12, 0.125], [y + 0.05, 0.075, 0.085], [y + 0.075, 0.02, 0.02]].map((q) => [...q, 0]), { seg: 11, rings: 5, capA: false }).translate(x, 0, 0), C.cream, two('arm', 'fore', el, 0.05));
    P('cloth', loft([[el - 0.022, 0.08, 0.08], [el - 0.03, 0.112, 0.112], [el + 0.005, 0.128, 0.128], [el + 0.04, 0.122, 0.122], [el + 0.045, 0.09, 0.09]], { seg: 10, rings: 3 }).translate(x, 0, 0), '#ffe9b8', two('arm', 'fore', el, 0.05));
    P('skin', flour(loft([[w - 0.03, 0.058, 0.056], [w + 0.015, 0.066, 0.064], [w + 0.08, 0.088, 0.09], [w + 0.14, 0.094, 0.095], [el + 0.02, 0.08, 0.08]], { seg: 10, rings: 4 }), w - 0.02, w + 0.07).translate(x, 0, 0), null, two('fore', 'hand', w, 0.03));
    // palm faces the body, thumb forward
    const h = K.sculpt([{ t: 'ball', p: [0, -0.055, 0], r: [0.05, 0.072, 0.075], k: 0.03 }, ...[-1, 0, 1].map((i) => ({ t: 'limb', a: [0, -0.085, i * 0.047], b: [-s * 0.012, -0.152 + Math.abs(i) * 0.014, i * 0.054], r: [0.033, 0.029], k: 0.018 })), { t: 'limb', a: [-s * 0.01, -0.03, 0.055], b: [-s * 0.035, -0.075, 0.108], r: [0.032, 0.027], k: 0.02 }], { res: 8 });
    P('skin', h.translate(x, w, 0), '#fff0dc', 'hand' + k);
    // ---- legs and clogs
    const lx = s * D.hipX;
    P('cloth', loft([[0.095, 0.105, 0.105], [0.1, 0.125, 0.125], [0.15, 0.13, 0.13], [0.27, 0.15, 0.15], [0.39, 0.15, 0.15]], { seg: 11, rings: 3, capB: false }).translate(lx, 0, 0), C.trouser, two('leg', 'shin', D.hip - D.thigh, 0.05));
    P('gloss', K.lumpy(loft([[0.028, 0.118, 0.17, 0.05, 2.2], [0.06, 0.132, 0.19, 0.055, 2.2], [0.1, 0.122, 0.17, 0.045], [0.135, 0.1, 0.115, 0.005], [0.15, 0.085, 0.09, -0.01]], { seg: 14, rings: 5, capA: false }).translate(lx, 0, 0), (v) => { const q = sstep(0.12, 0.25, v.z) * sstep(0.03, 0.09, v.y); v.y += q * 0.05; v.z += q * 0.02; }), C.clog, 'foot' + k);
    P('cloth', loft([[0, 0.108, 0.16, 0.045, 2.2], [0.004, 0.122, 0.178, 0.05, 2.2], [0.03, 0.126, 0.182, 0.052, 2.2], [0.036, 0.11, 0.165, 0.05, 2.2]], { seg: 16, rings: 3, capB: false }), C.sole, 'foot' + k, { p: [lx, 0, 0] });
  });

  // ---- head: a wide, low bun with jowls
  const head = K.headGeo({ r: HEAD, ws: 22, hs: 13, jaw: -0.05, cheek: 0.09, soft: 0.55 }); head.translate(0, HY, 0);
  P('skin', head.clone(), C.skin, 'head');
  P('skin', ball(0.24, 0.075, 0.2, 10), C.skin, 'head', { p: [0, 1.005, 0.035] });
  P('skin', K.lumpy(ball(0.088, 0.07, 0.078, 12), (v) => { v.x *= 1 - 0.9 * v.y; }), C.nose, 'head', { p: [0, HY - 0.012, 0.335] });
  for (const s of [-1, 1]) {
    P('skin', ball(0.04, 0.062, 0.05, 8), '#ffb783', 'head', { p: [s * 0.385, HY - 0.0, -0.02], r: [0, 0, -s * 0.2] });
  }
  P('skin', K.sculpt([{ t: 'ball', p: [0, 1.26, -0.12], r: [0.335, 0.17, 0.225], k: 0.05 }, { t: 'ball', p: [0.1, 1.135, -0.215], r: [0.125, 0.095, 0.09], k: 0.05 }, { t: 'ball', p: [0.255, 1.165, -0.165], r: [0.1, 0.1, 0.095], k: 0.05 }, { t: 'limb', a: [0.315, 1.36, -0.02], b: [0.345, 1.29, 0.045], r: [0.05, 0.026], k: 0.05 }], { res: 11, mirror: true }), C.brown, 'head');
  const face = M.add(place(K.decal(head, { from: [0, HY, 1], w: 0.72, h: 0.36, nx: 22, ny: 10, lift: 0.006 }), { p: [0, -D.neck, 0] }), K.stickerMat(t.faces[0], { finish: 'skin', unique: true }), 'head', { name: 'face', receive: false }); M.faceMesh = face; M.faces = t.faces;
  // mouth, tongue
  P('skin', ball(0.075, 0.055, 0.03, 9), C.mouth, 'mouth', { p: [0, 1.045, 0.272] }); P('skin', ball(0.045, 0.024, 0.02, 6), C.tongue, 'mouth', { p: [0, 1.018, 0.288] });
  // moustache: a croissant, plump in the middle, rolled in ridges, horns turned down
  const ridge = (v) => { const q = Math.abs(v - 0.5) * 2, f = (q * 3.5 + 0.5) % 1; return 0.72 + 0.28 * Math.sqrt(Math.sin(Math.max(0.0, f) * Math.PI)); }, fat = (v) => Math.pow(Math.sin(clamp(v * 0.96 + 0.02, 0, 1) * Math.PI), 0.62);
  const st = tube([V3(-0.272, 1.195, 0.235), V3(-0.245, 1.135, 0.27), V3(-0.13, 1.112, 0.322), V3(0, 1.13, 0.342), V3(0.13, 1.112, 0.322), V3(0.245, 1.135, 0.27), V3(0.272, 1.195, 0.235)], (v) => 0.07 * fat(v) * ridge(v), (v) => 0.05 * fat(v) * ridge(v), { seg: 6, rings: 32, up: V3(0, 0.1, 1) });
  { const a = new THREE.Color(C.brown), b = new THREE.Color(C.brownLt), uv = st.attributes.uv; let i = 0; tint(st, () => { const q = clamp((ridge(uv.getY(i++)) - 0.72) / 0.28, 0, 1); return [mix(a.r * 0.6, b.r, q), mix(a.g * 0.55, b.g, q), mix(a.b * 0.55, b.b, q)]; }); }
  P('skin', st, null, 'stache');
  for (const s of [-1, 1]) P('skin', tube([V3(s * 0.062, 1.352, 0.292), V3(s * 0.122, 1.366, 0.287), V3(s * 0.186, 1.325, 0.262)], (v) => 0.021 * Math.pow(Math.sin(clamp(v * 0.9 + 0.08, 0, 1) * Math.PI), 0.5), 0.018, { seg: 6, rings: 5, up: V3(0, 0, 1) }), C.brown, s < 0 ? 'browL' : 'browR');

  // ---- hat: a snug band, then dough that has risen far too much and slumped to one side
  P('cloth', loft([[1.385, 0.3, 0.27, -0.02], [1.38, 0.342, 0.3, -0.02], [1.4, 0.358, 0.316, -0.018], [1.45, 0.35, 0.315, -0.015], [1.49, 0.33, 0.3, -0.015]], { seg: 22, rings: 4 }), C.white, 'hat');
  const dough = K.sculpt([
    { t: 'ball', p: [0.0, 1.575, -0.02], r: [0.38, 0.14, 0.35], k: 0.05 }, { t: 'ball', p: [-0.21, 1.64, 0.1], r: [0.2, 0.17, 0.2], k: 0.05 }, { t: 'ball', p: [0.34, 1.57, 0.05], r: [0.2, 0.2, 0.21], k: 0.05 },
    { t: 'ball', p: [-0.17, 1.65, -0.17], r: [0.22, 0.18, 0.2], k: 0.05 }, { t: 'ball', p: [0.2, 1.62, -0.2], r: [0.22, 0.19, 0.19], k: 0.05 }, { t: 'ball', p: [0.05, 1.63, 0.2], r: [0.2, 0.16, 0.17], k: 0.045 },
    { t: 'ball', p: [-0.04, 1.8, -0.02], r: [0.26, 0.19, 0.24], k: 0.05 }, { t: 'ball', p: [0.13, 1.92, -0.01], r: [0.17, 0.12, 0.16], k: 0.06 },
  ], { res: 15 });
  P('cloth', tint(dough, (x, y, z, nx, ny) => { const k = sstep(-0.95, 0.1, ny); return [mix(0.93, 1, k), mix(0.84, 0.975, k), mix(0.7, 0.93, k)]; }), null, (x, y) => { const q = sstep(1.5, 1.72, y); return [['hat', 1 - q], ['puff', q]]; });

  // ---- tray, loaf, cup
  const [tx, ty, tz] = TRAY, at = (g) => g.translate(tx, ty, tz);
  P('gloss', at(lathe([[0, 0], [0.2, 0], [0.235, 0.012], [0.262, 0.045], [0.255, 0.05], [0.225, 0.028], [0.19, 0.02], [0, 0.02]], { seg: 18, smoothing: 1 })), '#7fb2ea', 'tray');
  P('gloss', at(ring(0.047, 0.259, 0.259, 0.011, 0.011, { seg: 4, rings: 18 })), '#ffffff', 'tray');
  const lx = tx - 0.075, ly = ty + 0.02, lz = tz + 0.05;
  const bread = K.lumpy(loft([[0, 0.09, 0.08], [0.012, 0.125, 0.105], [0.05, 0.142, 0.12], [0.09, 0.122, 0.102], [0.118, 0.07, 0.058], [0.125, 0.01, 0.01]], { seg: 14, rings: 6 }), (v) => { v.y += 0.009 * (1 - Math.abs(v.x) / 0.14) * Math.cos(v.x * 96) * sstep(0.06, 0.11, v.y); }).translate(lx, ly, lz);
  { const a = new THREE.Color(C.crustDk), b = new THREE.Color(C.crust); P('cloth', tint(bread, (x, y) => { const q = sstep(ly, ly + 0.07, y); return [mix(a.r, b.r, q), mix(a.g, b.g, q), mix(a.b, b.b, q)]; }), null, 'loaf'); }
  for (const i of [-1, 0, 1]) { const h = (z) => 0.125 * Math.pow(Math.max(0, 1 - (i * 0.062 / 0.146) ** 2 - (z / 0.125) ** 2), 0.42) + 0.002; P('cloth', tube([-0.062, 0, 0.062].map((z) => V3(i * 0.062 + z * 0.35, h(z), -z)), (v) => 0.019 * Math.sin(clamp(v, 0.06, 0.94) * Math.PI), 0.009, { seg: 5, rings: 5 }).translate(lx, ly, lz), C.crumb, 'loaf'); }
  const cx = tx + 0.115, cy = ty + 0.02, cz = tz - 0.045;
  P('gloss', lathe([[0, 0], [0.045, 0], [0.05, 0.012], [0.066, 0.04], [0.074, 0.105], [0.066, 0.108], [0.06, 0.09], [0, 0.088]], { seg: 12, smoothing: 1 }).translate(cx, cy, cz), '#ffffff', 'cup');
  P('gloss', lathe([[0.0, 0.0905], [0.061, 0.0905]], { seg: 12, smoothing: 1 }).translate(cx, cy + 0.002, cz), C.coffee, 'cup');
  P('gloss', ring(0.07, 0.071, 0.071, 0.005, 0.009, { seg: 4, rings: 12 }).translate(cx, cy, cz), accent, 'cup');
  P('gloss', tube([V3(0.062, 0.088, 0), V3(0.115, 0.085, 0), V3(0.11, 0.035, 0), V3(0.055, 0.03, 0)], 0.012, 0.01, { seg: 5, rings: 6, up: V3(0, 0, 1) }).translate(cx, cy, cz), '#ffffff', 'cup');
  const steam = M.add(new THREE.PlaneGeometry(0.17, 0.2), new THREE.MeshBasicMaterial({ map: t.steam, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }), 'cup', { p: [0, 0.21, 0], shadow: false, receive: false, name: 'steam', order: 3 }); M.steam = steam;
  steam.onBeforeRender = (r, sc, cam) => { steam.parent.getWorldQuaternion(qa).invert(); steam.quaternion.copy(qa).multiply(qb.setFromAxisAngle(K.Y, Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10]))); steam.updateMatrix(); steam.matrixWorld.multiplyMatrices(steam.parent.matrixWorld, steam.matrix); steam.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, steam.matrixWorld); };

  // ---- rolling pin tucked through the tie behind
  const pin = place(lathe([[0, -0.29], [0.022, -0.288], [0.028, -0.26], [0.018, -0.225], [0.02, -0.2], [0.05, -0.195], [0.056, -0.18], [0.056, 0.18], [0.05, 0.195], [0.02, 0.2], [0.018, 0.225], [0.028, 0.26], [0.022, 0.288], [0, 0.29]], { seg: 9, smoothing: 1 }), { p: [0.0, 0.72, -0.452], r: [0, 0, 1.2], s: [1.1, 1.12, 1.1] });
  P('gloss', pin, C.wood, 'spine');
  // puffs of flour, hidden until something shakes them loose
  for (let i = 0; i < 6; i++) P('cloth', new THREE.SphereGeometry(0.075, 7, 5), '#fffdf6', 'dust' + i, { p: [0, 1.5, 0] });
  S.done({ cloth: K.mat('#ffffff', { finish: 'cloth' }), skin: K.mat('#ffffff', { finish: 'skin' }), gloss: K.mat('#ffffff', { finish: 'satin' }) });
  M.bake(); const g = new THREE.Group(); g.name = 'baker'; M.root.scale.setScalar(SCALE); g.add(M.root); g.userData.model = M; g.userData.J = M.J; return g;
}

// ---------- movement: folkPose gives the walk, the nods and the bounce; everything a round person with a full tray does is added here
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), v1 = V3(), v2 = V3(), v3 = V3(), DOWN = V3(0, -1, 0);
const bump = (a, b, c, d, x) => sstep(a, b, x) * (1 - sstep(c, d, x)); // up between a and b, down between c and d
const SOLE = []; for (const z of [-0.12, 0.05, 0.23]) for (const x of [-0.1, 0.1]) SOLE.push(V3(x, -DIM.ankle, z));
function footY(J) { let y = 9; for (const k of ['L', 'R']) { mA.identity(); for (const n of ['hips', 'leg' + k, 'shin' + k, 'foot' + k]) { J[n].updateMatrix(); mA.multiply(mB.copy(J[n].matrix)); } for (const q of SOLE) y = Math.min(y, v1.copy(q).applyMatrix4(mA).y); } return y; }
// put a wrist at a point (metres from the floor, as if standing straight), elbow toward `pole`, fingers along `fin`, palm facing `palm`
function reach(J, k, to, fin, palm, pole) {
  const s = k === 'L' ? -1 : 1, a = DIM.upper, b = DIM.fore; v1.set(to[0] - s * DIM.shX, to[1] - DIM.shY, to[2]); const d = clamp(v1.length(), 0.12, a + b - 0.004); v1.normalize();
  const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), n = Math.sqrt(1 - c * c); v2.set(...(pole || [s, -0.5, -0.45])); v2.addScaledVector(v1, -v2.dot(v1)).normalize();
  v2.multiplyScalar(a * n).addScaledVector(v1, a * c); v3.copy(v1).multiplyScalar(d).sub(v2).normalize(); v2.normalize();
  const A = J['arm' + k].quaternion.setFromUnitVectors(DOWN, v2), F = qa.setFromUnitVectors(DOWN, v3); J['fore' + k].quaternion.copy(qb.copy(A).invert().multiply(F));
  v1.set(...palm).multiplyScalar(-s); v2.set(...fin).normalize().negate(); v1.addScaledVector(v2, -v1.dot(v2)).normalize(); v3.crossVectors(v1, v2); J['hand' + k].quaternion.setFromRotationMatrix(mA.makeBasis(v1, v2, v3)).premultiply(qb.copy(F).invert());
}
const lerp3 = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
const HIP = [0.53, 0.7, 0.2], HIPF = [-0.35, -0.35, 0.9], HIPP = [-0.9, -0.1, -0.2];
function pose(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, s = Math.sin, J = folkPose(M, t, anim === 'bake' ? 'idle' : anim, { speed: 0.95 }), br = s(t * 2.2);
  let eyes = blink(t) ? E.shut : E.open, mouth = 0, tray = [0, 0, 0], tilt = [0.05, 0, 0], loafY = 0, loafR = 0, cupY = 0, dust = -1, dustY = 1.75, brow = 0, hatK = br * 0.02, hatZ = s(t * 1.8 - 0.6) * 0.03, hatX = 0, belly = br * 0.022, bowR = 0;
  let wr = HIP, fin = HIPF, palm = HIPP, pole = [1, 0.1, -0.7];
  J.stache.rotation.z = s(t * 2.2 - 0.5) * 0.02;
  if (anim === 'idle') { // breathes, pats that belly, has a proud look at the loaf
    const u = t % 8, pat = bump(1.6, 2.0, 3.3, 3.7, u), tap = pat * Math.pow(Math.abs(s((u - 1.9) * 7)), 2), look = bump(4.6, 5.1, 6.6, 7.1, u), sn = look * s(u * 16) * 0.5;
    wr = lerp3(HIP, [0.4, 0.74 + tap * 0.03, 0.3 + tap * 0.055], pat); fin = lerp3(HIPF, [-0.75, -0.15, 0.55], pat); palm = lerp3(HIPP, [-0.4, -0.35, -0.85], pat); belly += pat * (0.03 * s((u - 1.9) * 14 - 0.7));
    J.head.rotation.y = J.head.rotation.y * (1 - look) - look * 0.5; J.head.rotation.x += look * 0.1; J.head.rotation.z += look * 0.08 + pat * 0.06; J.spine.rotation.z += look * 0.03; J.spine.rotation.x -= pat * 0.05;
    tray = [look * 0.05, look * 0.05 + br * 0.008, look * 0.03]; J.stache.rotation.z += sn * 0.07; J.stache.position.y += Math.abs(sn) * 0.008; brow = look * 0.012 + pat * 0.008; if (pat > 0.4 || (look > 0.5 && u > 5.7)) eyes = E.happy; hatZ += -look * 0.05;
  } else if (anim === 'talk') {
    const b = s(t * 7.5) * (0.5 + 0.5 * s(t * 1.9)), g = 0.5 + 0.5 * s(t * 2.4), chat = Math.abs(s(t * 8.5)) * (0.55 + 0.45 * s(t * 2.7)); mouth = 0.25 + 0.75 * chat;
    wr = [0.57 + g * 0.12, 0.8 + b * 0.05 + g * 0.18, 0.27 - g * 0.1]; fin = [0.45 + g * 0.5, 0.25 + b * 0.25, 0.75]; palm = [-0.35, 1, 0.1]; pole = [0.7, -1, -0.3];
    J.stache.position.y += chat * 0.012; J.stache.rotation.z = b * 0.06; brow = 0.008 + g * 0.012; tray = [0, b * 0.012, 0]; hatZ = -b * 0.05; hatX = s(t * 7.5 - 1) * 0.03; belly += chat * 0.015; if (s(t * 1.1) > 0.72) eyes = E.happy;
  } else if (anim === 'wave') {
    const w = s(t * 9); wr = [0.6 + w * 0.045, 1.17 - Math.abs(w) * 0.01, 0.12]; fin = [0.12 + w * 0.55, 1, 0.1]; palm = [0, 0.05, 1]; pole = [1, -0.7, 0];
    J.spine.rotation.z = 0.05 + s(t * 4.5) * 0.02; J.head.rotation.z = -0.08; eyes = E.happy; mouth = 0.75; brow = 0.018; hatZ = 0.05 + s(t * 9 - 1) * 0.035; tray = [0, s(t * 4.5) * 0.012, 0]; belly += Math.abs(s(t * 4.5)) * 0.02;
  } else if (anim === 'walk') { // a rolling waddle, tray kept perfectly level, everything soft arriving a little late
    const w = t * 8 * 0.95, a = s(w), c = Math.cos(w); J.hips.rotation.z = c * 0.085; J.hips.position.x -= c * 0.03; J.spine.rotation.z = -c * 0.05; J.spine.rotation.y = a * 0.13; J.head.rotation.z = -c * 0.03; J.head.rotation.y = -a * 0.05 + s(t * 0.9) * 0.1;
    wr = [0.6, 0.6 + Math.abs(a) * 0.03, 0.05 - a * 0.17]; fin = [0.25, -1, 0.25 - a * 0.4]; palm = [-1, -0.2, 0]; pole = [1, 0.2, -0.6]; tray = [0, Math.abs(c) * 0.012, a * 0.02]; tilt = [0.05, 0, c * 0.03];
    belly += s(w * 2 - 0.9) * 0.04; hatZ = s(w + 0.7) * 0.1; hatK = s(w * 2 - 1.2) * 0.05; bowR = s(w - 1) * 0.12; J.stache.rotation.z = s(w - 0.9) * 0.05; cupY = Math.max(0, s(w * 2)) * 0.006;
  } else if (anim === 'bake') { // smells the hot loaf, flips it, catches it, is very pleased
    const u = t % 4.8, sn = bump(0.15, 0.6, 1.45, 1.7, u), dip = bump(1.6, 1.86, 1.86, 1.96, u), air = clamp((u - 1.93) / 0.85, 0, 1), fly = air > 0 && air < 1, up = 4 * air * (1 - air), land = u > 2.78 ? K.jelly(u - 2.78, 2.6, 4.5) : 0, joy = bump(2.95, 3.2, 4.3, 4.7, u), watch = bump(1.8, 2.0, 2.65, 2.85, u), s2 = sn * (0.5 + 0.5 * s(u * 9 - 1.4));
    tray = [sn * 0.13 + watch * 0.05, sn * 0.07 - dip * 0.13 + (fly ? 0.09 * Math.exp(-air * 7) * s(air * 30) : 0) + watch * 0.03 - Math.max(0, land) * 0.11 + Math.min(0, land) * -0.03, sn * 0.1 + watch * 0.05]; tilt = [0.05 - sn * 0.05, 0, land * 0.12]; loafY = up * 0.86; loafR = -TAU * sstep(0, 1, air); cupY = fly ? Math.max(0, 1 - ((air - 0.16) / 0.16) ** 2) * 0.07 : Math.max(0, land < 0 ? -land : 0) * 0.05;
    J.head.rotation.set(sn * 0.16 - watch * 0.3 * (0.4 + up * 0.6) - joy * 0.05 + Math.max(0, land) * 0.1, -0.5 * sn - 0.42 * watch - 0.1 * joy, sn * 0.1 + joy * s((u - 3) * 7) * 0.05); J.spine.rotation.x += -s2 * 0.07 + dip * 0.12 - joy * 0.04; J.spine.rotation.y = -sn * 0.1; J.hips.position.y -= dip * 0.05 + Math.max(0, land) * 0.05;
    for (const k of ['L', 'R']) { const q = dip * 0.6 + Math.max(0, land) * 0.55; J['leg' + k].rotation.x = -q; J['shin' + k].rotation.x = q * 1.9; J['foot' + k].rotation.x = -q * 0.9; }
    belly += s2 * 0.07 + land * 0.06; hatK += s2 * 0.09 + land * -0.16 - dip * 0.06; hatX = watch * -0.06; J.stache.rotation.z += sn * s(u * 26) * 0.05; J.stache.position.y += s2 * 0.012; brow = sn * 0.014 + watch * 0.03 + joy * 0.012; mouth = watch * 0.7 + joy * 0.65;
    wr = lerp3(HIP, [0.62, 0.98, 0.16], watch); wr = lerp3(wr, [0.4, 0.74 + 0.04 * joy * Math.abs(s((u - 3) * 7)), 0.32], joy); fin = lerp3(lerp3(HIPF, [0.7, 0.8, 0.3], watch), [-0.75, -0.15, 0.55], joy); palm = lerp3(lerp3(HIPP, [0, 0.2, 1], watch), [-0.4, -0.35, -0.85], joy); if (watch > 0.5) pole = [0.6, -1, -0.2];
    eyes = sn > 0.3 ? E.shut : watch > 0.3 ? E.wide : joy > 0.1 ? E.happy : eyes; if (u > 2.78 && u < 3.4) { dust = (u - 2.78) / 0.62; dustY = -1; }
  } else if (anim === 'bounced') { // Pip lands on the dough
    const u = t % 1.6, q = K.jelly(u, 3.2, 3.6), dn = Math.max(0, q), fl = clamp(u / 0.62, 0, 1), up = 4 * fl * (1 - fl), late = u > 0.1 ? K.jelly(u - 0.1, 2.9, 3.2) : 0;
    hatK = -q * 0.5; hatZ = s(u * 15) * 0.13 * Math.exp(-u * 2.6); belly = late * 0.13; tray = [0, -dn * 0.16 + (u > 0.62 ? -Math.max(0, K.jelly(u - 0.62, 3, 6)) * 0.05 : 0), 0]; tilt = [0.05, 0, s(u * 16) * 0.12 * Math.exp(-u * 3)]; loafY = up * 0.34 + dn * 0.04; loafR = s(fl * Math.PI) * 0.5; cupY = 4 * clamp(u / 0.5, 0, 1) * (1 - clamp(u / 0.5, 0, 1)) * 0.22;
    wr = lerp3(HIP, [0.7, 0.98, 0.12], sstep(0, 0.05, u) * (1 - sstep(0.5, 1.1, u))); const o = sstep(0, 0.05, u) * (1 - sstep(0.5, 1.1, u)); fin = lerp3(HIPF, [1, 0.5 + s(u * 22) * 0.3, 0.2], o); palm = lerp3(HIPP, [0, -0.3, 1], o); if (o > 0.4) pole = [0.4, -1, -0.3];
    J.stache.scale.set(1 + dn * 0.12, 1 - q * 0.22, 1); J.stache.position.y += late * 0.015; J.stache.rotation.z = s(u * 18) * 0.12 * Math.exp(-u * 3); eyes = u < 0.75 ? E.dizzy : u < 1.4 ? E.happy : E.open; mouth = u < 0.75 ? 0.9 : 0.6 * (1 - sstep(1.3, 1.5, u)); brow = 0.03 * (1 - sstep(0.4, 0.9, u)); bowR = q * 0.3; dust = u < 0.95 ? u / 0.95 : -1;
  }
  // soft parts
  J.belly.scale.set(1 + belly * 0.6, 1 - belly * 0.25, 1 + belly * 1.3); J.hat.rotation.set(hatX, 0, hatZ * 0.35); J.puff.rotation.set(hatX, 0, hatZ); J.puff.scale.set(1 - hatK * 0.45, 1 + hatK, 1 - hatK * 0.45); J.bow.rotation.set(0, 0, bowR);
  J.mouth.scale.set(0.8 + mouth * 0.25, Math.max(0.3, mouth), 1); for (const k of ['L', 'R']) J['brow' + k].position.y += brow;
  // tray first (always level), then the hand that carries it
  J.tray.position.x += tray[0]; J.tray.position.y += tray[1]; J.tray.position.z += tray[2]; qa.copy(J.hips.quaternion).multiply(J.spine.quaternion).invert(); J.tray.quaternion.setFromEuler(J.tray.rotation.set(...tilt)).premultiply(qa);
  J.loaf.position.y += loafY; J.loaf.rotation.x = loafR; J.cup.position.y += cupY; M.steam.scale.set(1 + 0.12 * s(t * 2.1), 1 + 0.1 * s(t * 1.7 + 1), 1);
  const tp = [TRAY[0] + tray[0], TRAY[1] + tray[1], TRAY[2] + tray[2]], f = [-0.42, 0, 0.9]; reach(J, 'L', [tp[0] - f[0] * 0.075, tp[1] - 0.052, tp[2] - f[2] * 0.075], f, [0, 1, 0], [-1, -0.75, -0.3]); reach(J, 'R', wr, fin, palm, pole);
  for (let i = 0; i < 6; i++) { const j = J['dust' + i], a = i / 6 * TAU + 0.4, k = dust < 0 ? 0 : Math.sin(Math.min(1, dust * 1.15 + 0.12) * Math.PI) * (0.75 + 0.35 * ((i * 37) % 5) / 4), o = 1 - (1 - clamp(dust, 0, 1)) ** 2.4, low = dustY < 0; j.scale.setScalar(Math.max(0.0001, k * (low ? 0.5 : 1.25))); if (k > 0) low ? j.position.set(tp[0] + Math.sin(a) * (0.2 + o * 0.2), tp[1] + 0.02 + o * 0.1, tp[2] + Math.cos(a) * (0.2 + o * 0.2)) : j.position.set(Math.sin(a) * (0.36 + o * 0.42), 1.5 + o * (0.22 + (i % 2) * 0.12) - dust * dust * 0.2, Math.cos(a) * (0.33 + o * 0.42)); }
  J.hips.position.y -= footY(J); // the lower clog is always on the ground
  if (M.faceMesh.material.map !== M.faces[eyes]) M.faceMesh.material.map = M.faces[eyes];
}

export default {
  id: 'npc_meadow_baker', label: 'Baker', family: 'Townsfolk',
  blurb: 'The baker is now a big, round, flour-dusted person with a hat like dough that has risen too far and a moustache shaped like a croissant. The white hat, brown moustache, cream clothes, apron and tray with a cup are all kept, and a hot loaf now sits beside the cup.',
  build, animate: pose, anims: ['idle', 'talk', 'wave', 'bake', 'walk', 'bounced'],
  hitbox: [
    { type: 'cylinder', size: [0.4, 0.34], note: 'legs and clogs' },
    { type: 'cylinder', size: [0.6, 0.78], pos: [0, 0.32, 0.03], note: 'belly and apron' },
    { type: 'cylinder', size: [0.43, 0.5], pos: [0, 1.1, 0], note: 'head' },
    { type: 'cylinder', size: [0.46, 0.55], pos: [0.02, 1.6, 0], bouncy: true, note: 'dough hat: landing here bounces Pip' },
    { type: 'cylinder', size: [0.3, 0.24], pos: [-0.72, 0.98, 0.35], note: 'tray, loaf and cup' },
  ],
  variants: [{ label: 'Blue trim (standard)', opts: {} }, { label: 'Berry trim', opts: { accent: '#d9476a' } }, { label: 'Leaf trim', opts: { accent: '#3fa35c' } }],
  bounce: 'The dough hat is squashed flat and springs up tall again in a cloud of flour, the belly wobbles, and the loaf and cup hop off the tray and land back on it. A dizzy moment, then a laugh.',
  notes: 'Animations: idle repeats every 8 s, bake 4.8 s (smells the loaf, flips it, catches it), bounced 1.6 s; start bake and bounced from t = 0. The model is the group; its skeleton sits inside at 1.14 scale. Joints: "tray" always stays level and the left hand follows it, "loaf" and "cup" ride on the tray (hide the loaf by scaling its joint to nearly 0 after folkPose), "hat" and "puff" are the soft hat, "belly" the wobble, "dust0" to "dust5" the flour puffs. opts.accent recolours the neckerchief, apron trim and cup stripe. The right hand is free to give Pip something. There is no sit or cheer pose, because the tray hand is always busy.',
};
