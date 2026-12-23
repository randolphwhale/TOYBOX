// Wobbler: a grumpy plum on two fat feet. The plum's own crease runs from the stalk down the forehead and becomes his scowl,
// and fades out over the shoulder behind.
import * as K from '../kit.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

// ---------- the four ages. y and r in metres before the gallery scales them
const AGES = {
  m: {
    //     bottom ................................. belly ........ waist ........ brow ........ shoulder ... dimple
    prof: [[0, 0.14], [0.2, 0.14], [0.4, 0.215], [0.515, 0.37], [0.52, 0.53], [0.465, 0.69], [0.375, 0.82], [0.235, 0.895], [0.09, 0.88], [0, 0.825]],
    low: '#8a1f8e', body: '#9a3ee0', bloom: '#c39bf7', lid: '#7d2cc0', dark: '#3a1158', cheek: '#ff86b4', bloomY: 0.74, bloomA: 0.75,
    eye: { x: 0.148, y: 0.605, w: 0.24, h: 0.27, pupil: 0.62 }, lidT: 0.3, tilt: 0.16, brow: { x: 0.172, y: 0.768, len: 0.235, th: 0.052, tilt: 0.3, bend: 0.03 },
    mouth: { y: 0.43, w: 0.235 }, cheekAt: [0.3, 0.485, 0.064, 0.046], crease: 0.05, wrinkle: 0, jowl: 0.02,
    foot: 1, footX: 0.215, hz: 1.7, leaves: [[1, 1, 0.34, 0.1], [-1, 0.62, 0.25, 0.082]], stalk: 0.17, stalkR: 0.036, shift: [0.29, 0.46],
  },
};
AGES.s = { ...AGES.m,
  prof: [[0, 0.17], [0.2, 0.165], [0.385, 0.235], [0.48, 0.38], [0.49, 0.545], [0.45, 0.7], [0.36, 0.83], [0.22, 0.905], [0.08, 0.9], [0, 0.865]],
  low: '#d8359a', body: '#c04fe6', bloom: '#b9e26a', lid: '#a53bd0', dark: '#5a1a6e', cheek: '#ff9dbb', bloomY: 0.835, bloomA: 1, flatBloom: true,
  eye: { x: 0.15, y: 0.585, w: 0.265, h: 0.33, pupil: 0.68 }, lidT: 0.1, tilt: -0.1, brow: { x: 0.165, y: 0.79, len: 0.13, th: 0.034, tilt: -0.35, bend: 0.02 },
  mouth: { y: 0.385, w: 0.13 }, cheekAt: [0.305, 0.44, 0.062, 0.046], crease: 0.03, jowl: 0, foot: 1.12, footX: 0.2, hz: 2.5, leaves: [[1, 0.9, 0.17, 0.075], [-1, 0.9, 0.17, 0.075]], stalk: 0.2, stalkR: 0.03, seedling: true };
AGES.l = { ...AGES.m,
  prof: [[0, 0.125], [0.25, 0.125], [0.455, 0.2], [0.57, 0.35], [0.575, 0.52], [0.52, 0.68], [0.42, 0.8], [0.26, 0.87], [0.1, 0.855], [0, 0.795]],
  low: '#6a1580', body: '#7a35d6', bloom: '#a48cf5', lid: '#5f25b0', dark: '#2a0d4c', cheek: '#f0709f', bloomY: 0.72,
  eye: { x: 0.145, y: 0.61, w: 0.2, h: 0.215, pupil: 0.58 }, lidT: 0.4, tilt: 0.3, brow: { x: 0.18, y: 0.735, len: 0.3, th: 0.07, tilt: 0.36, bend: 0.03 },
  mouth: { y: 0.415, w: 0.29 }, cheekAt: [0.34, 0.49, 0.06, 0.042], crease: 0.062, jowl: 0.035, foot: 1.06, footX: 0.245, hz: 1.25, leaves: [[1, 1.05, 0.33, 0.105], [-1, 0.75, 0.3, 0.1], [0.12, 1.5, 0.26, 0.085]], stalk: 0.13, stalkR: 0.045, tooth: true, plaster: true };
AGES.xl = { ...AGES.m,
  prof: [[0, 0.125], [0.3, 0.12], [0.53, 0.175], [0.62, 0.3], [0.59, 0.46], [0.505, 0.63], [0.425, 0.77], [0.27, 0.86], [0.1, 0.85], [0, 0.79]],
  low: '#4c1660', body: '#6b33a8', bloom: '#a99be0', lid: '#57268c', dark: '#260c3c', cheek: '#d9689a', bloomY: 0.66, bloomA: 0.8,
  eye: { x: 0.142, y: 0.575, w: 0.185, h: 0.195, pupil: 0.6 }, lidT: 0.44, tilt: 0.12, brow: { x: 0.165, y: 0.69, len: 0.22, th: 0.06, tilt: 0.12, bend: 0.03, leafy: true },
  mouth: { y: 0.405, w: 0.25 }, cheekAt: [0.33, 0.45, 0.056, 0.038], crease: 0.062, wrinkle: 0.017, jowl: 0.045, foot: 1.12, footX: 0.29, hz: 0.85, leaves: [[1, 0.7, 0.24, 0.08], [-1, 0.9, 0.2, 0.07]], stalk: 0.24, stalkR: 0.05, blossom: true, shift: [0.23, 0.42] };

// ---------- the skin of the plum as a function, so face parts and brows can be laid on it exactly
function surface(C) {
  const P = C.prof, n = P.length - 1, FZ = 0.95;
  const prof = (v) => { const x = clamp(v, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)]; const a2 = i ? a : [-c[0], c[1]], d2 = i < n - 1 ? d : [-b[0], b[1]]; return [Math.max(0, K.cr(a2[0], b[0], c[0], d2[0], t)), K.cr(a2[1], b[1], c[1], d2[1], t)]; };
  const g = (x, s) => Math.exp(-((x / s) ** 2)), top = P[7][1];
  const groove = (x, y, front, v) => { // the crease: from the stalk to between the eyes in front, fading out over the shoulder behind
    const w = front ? sstep(C.eye.y - 0.02, C.eye.y + 0.14, y) : sstep(P[4][1], P[7][1], y); return w * Math.exp(-Math.abs(x) / 0.05) ; };
  const pt = (a, v) => { // a: angle from the front, + is +X
    const [r, y] = prof(v); let x = Math.sin(a) * r, z = Math.cos(a) * r * FZ, Y = y; const fr = Math.max(0, Math.cos(a)), l = Math.hypot(r, y - 0.5) || 1, nx = x / l, ny = (y - 0.5) / l, nz = z / l; let d = 0;
    d -= C.crease * groove(x, y, z > 0, v) * (v > 0.96 ? 0.4 : 1);
    if (z > 0) {
      const ax = Math.abs(x);
      d += 0.02 * g(ax - C.brow.x, 0.1) * g(y - C.brow.y, 0.055);                                      // brow ridge
      d += (0.02 + C.jowl) * g(ax - C.cheekAt[0] * 0.92, 0.1) * g(y - C.cheekAt[1] + 0.02, 0.075);       // cheeks, or jowls
      d += 0.016 * g(x, 0.09) * g(y - C.mouth.y + 0.055, 0.035) - 0.008 * g(x, 0.12) * g(y - C.mouth.y, 0.03);                // pouting lip
    }
    const lobe = 0.045 * g(Math.abs(x) - 0.17, 0.12) * sstep(P[5][1], P[7][1], y); d += lobe * 0.3; Y += lobe;                  // the two halves swell up either side of the crease
    if (C.wrinkle) d += C.wrinkle * Math.sin(a * 11 + Math.sin(y * 9) * 0.8) * sstep(0.05, 0.2, v) * (1 - sstep(0.86, 0.95, v)) * (1 - 0.85 * fr * fr * sstep(0.3, 0.42, y));
    return V3(x + nx * d, Y + ny * d, z + nz * d);
  };
  const at = (x, y) => { // point and normal of the front at (x, y)
    let v = 0.5, a = 0; const q = V3(); const find = (X, Yy) => { let lo = 0.2, hi = 7.4 / n; for (let i = 0; i < 16; i++) { v = (lo + hi) / 2; if (prof(v)[1] < Yy) lo = v; else hi = v; } let r = prof(v)[0]; a = Math.asin(clamp(X / r, -0.99, 0.99)); for (let i = 0; i < 4; i++) { q.copy(pt(a, v)); v = clamp(v + (Yy - q.y) / 1.1, 0.1, 0.78); a += (X - q.x) / Math.max(0.12, r * Math.cos(a)); } return pt(a, v); };
    const p = find(x, y), e = 0.006, A = find(x + e, y).sub(find(x - e, y)), B = find(x, y + e).sub(find(x, y - e)); return { p, n: A.cross(B).normalize() };
  };
  return { prof, pt, at, groove, top };
}

const cache = new Map(), once = (k, fn) => cache.get(k) || cache.set(k, fn()).get(k);
const bend = (f) => f - 0.25 * Math.sin(f); // more triangles in front, fewer behind
function skinPaint(C, S) { // ripe below, dusty bloom above, blushing cheeks, a dark line in the crease
  return K.paint(256, 256, (g, w, h) => {
    const im = g.createImageData(w, h), D = im.data, col = (c) => { const q = new THREE.Color(c).convertLinearToSRGB(); return [q.r * 255, q.g * 255, q.b * 255]; }, low = col(C.low), body = col(C.body), bloom = col(C.bloom), dark = col(C.dark), cheek = col(C.cheek), [cx, cy, cw, ch] = C.cheekAt;
    for (let j = 0; j < h; j++) { const v = 1 - (j + 0.5) / h, [r, y] = S.prof(v); for (let i = 0; i < w; i++) {
      const a = bend(((i + 0.5) / w) * TAU - Math.PI), x = Math.sin(a) * r, front = Math.cos(a) > 0, k = (j * w + i) * 4;
      const t = sstep(0.12, 0.56, y), edge = C.bloomY + 0.035 * Math.sin(a * 3 + 0.6) + 0.02 * Math.sin(a * 7 + 2) + (front ? 0.05 * Math.exp(-((x / 0.22) ** 2)) : 0), b = (v > 0.55 ? Math.max(sstep(edge - 0.02, edge + 0.02, y), v > 0.8 ? 1 : 0) : 0) * C.bloomA * (C.flatBloom ? 1 : 0.55 + 0.45 * sstep(edge, edge + 0.16, y));
      const gr = Math.pow(S.groove(x, y, front, v), 1.6) * 0.55 * (1 - sstep(0.93, 1, v) * 0.2), c = front ? 1 - sstep(0.9, 1.12, Math.hypot((Math.abs(x) - cx) / cw, (y - cy) / ch)) : 0, hole = sstep(0.93, 1, v) * 0.5;
      for (let q = 0; q < 3; q++) { let z = mix(low[q], body[q], t); z = mix(z, bloom[q], b); z = mix(z, dark[q], Math.max(gr, hole)); z = mix(z, cheek[q], c * 0.92); D[k + q] = z; } D[k + 3] = 255;
    } } g.putImageData(im, 0, 0);
  });
}
// ---------- both eyes on one picture (left half, right half). Moods: glare, mad, shut, wide, left, right, dizzy, wince
function eyesPaint(C, mood) {
  return K.paint(256, 128, (g) => { for (const s of [-1, 1]) {
    g.save(); g.translate(s < 0 ? 64 : 192, 64); g.scale(64, -64); g.lineCap = g.lineJoin = 'round'; const w = 0.84, h = 0.9, ink = '#1a1030';
    if (mood === 'shut') { K.line(g, [[-w * 0.85, 0.02 + s * C.tilt * 0.3], [0, -0.38, w * 0.85, 0.02 - s * C.tilt * 0.3 * -1]], C.dark, 0.17); g.restore(); continue; }
    if (mood === 'wince') { K.line(g, [[s * w * 0.7, 0.42], [-s * w * 0.62, 0], [s * w * 0.7, -0.42]], C.dark, 0.19); g.restore(); continue; }
    g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, TAU); g.save(); g.clip(); K.oval(g, 0, 0, w, h, '#ffffff');
    if (mood === 'dizzy') { g.strokeStyle = ink; g.lineWidth = 0.14; g.beginPath(); for (let i = 0; i <= 44; i++) { const a = (i / 44) * TAU * 2 * s, r = 0.04 + (i / 44) * 0.6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); g.restore(); g.restore(); continue; }
    const wide = mood === 'wide', pk = C.eye.pupil * (wide ? 0.6 : 1), lx = mood === 'left' ? -0.3 : mood === 'right' ? 0.3 : -s * 0.1, ly = wide ? 0 : mood === 'mad' ? -0.16 : -0.12;
    K.oval(g, lx, ly, w * pk, h * pk, ink); K.oval(g, lx + 0.16, ly + 0.27 * pk / 0.6, w * pk * 0.34, h * pk * 0.3, '#ffffff');
    if (!wide) { const t = C.lidT + (mood === 'mad' ? 0.14 : 0), k = mood === 'mad' ? Math.max(0.42, C.tilt) : C.tilt, y = h * (1 - t * 2 * 0.75), l = y - s * k, r = y + s * k; K.poly(g, [[-1.2, 1.3], [1.2, 1.3], [1.2, r], [0, y + 0.1, -1.2, l]], C.lid); K.line(g, [[-1.2, l], [0, y + 0.1, 1.2, r]], C.dark, 0.1); }
    g.restore(); g.restore();
  } });
}
// moods: pout, shout, gasp, wobble
function mouthPaint(C, mood) {
  return K.sticker(128, (g) => { const d = C.dark, tooth = (x, y) => { const q = [[x - 0.22, y - 0.02], [x - 0.17, y + 0.3], [x, y + 0.46, x + 0.16, y + 0.28], [x + 0.21, y - 0.06]]; K.poly(g, q, '#fffaf0'); K.line(g, q, d, 0.045); };
    if (mood === 'gasp') { K.oval(g, 0, 0, 0.36, 0.5, d); K.oval(g, 0, -0.24, 0.24, 0.2, '#e0567f'); return; }
    if (mood === 'shout') { g.beginPath(); g.moveTo(-0.82, -0.5); g.bezierCurveTo(-0.8, 0.75, 0.8, 0.75, 0.82, -0.5); g.bezierCurveTo(0.4, -0.3, -0.4, -0.3, -0.82, -0.5); g.closePath(); g.fillStyle = d; g.fill(); g.save(); g.clip(); K.oval(g, 0, -0.42, 0.42, 0.34, '#e0567f'); if (C.tooth) tooth(0.36, -0.42); g.restore(); g.strokeStyle = d; g.lineWidth = 0.13; g.stroke(); return; }
    if (mood === 'wobble') { K.line(g, [[-0.75, -0.05], [-0.5, 0.35, -0.25, 0], [0, -0.35, 0.25, 0], [0.5, 0.35, 0.75, -0.05]], d, 0.17); return; }
    if (C.seedling) { K.line(g, [[-0.7, -0.15], [-0.35, 0.45, 0, 0.05], [0.35, 0.45, 0.7, -0.15]], d, 0.22); return; }
    if (C.tooth) tooth(0.44, 0.17); K.line(g, [[-0.8, -0.3], [-0.62, 0.34, -0.22, 0.12], [0.06, -0.04, 0.26, 0.16], [0.56, 0.42, 0.8, -0.22]], d, C.tooth ? 0.15 : 0.19); K.line(g, [[-0.26, -0.44], [0, -0.3, 0.26, -0.44]], C.lid, 0.13);
  });
}
// ---------- a patch of the plum's own surface, for painted features
function patch(S, x0, y0, w, h, { nx = 8, ny = 7, u0 = 0, u1 = 1, lift = 0.005, roll = 0 } = {}) {
  const pos = [], nor = [], uv = [], idx = [], c = Math.cos(roll), s = Math.sin(roll);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = (i / nx - 0.5) * w, b = (j / ny - 0.5) * h, { p, n } = S.at(x0 + a * c - b * s, y0 + a * s + b * c); p.addScaledVector(n, lift); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(mix(u0, u1, i / nx), j / ny); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; idx.push(a, b, e, a, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// ---------- leaves: a folded blade with a pale rib, thick enough to catch light, skinned to a base and a tip bone
const bones = (g, fn) => { const n = g.attributes.position.count, I = [], W = []; for (let i = 0; i < n; i++) { const [a, b, t] = fn(g.attributes.uv.getY(i), i); I.push(a, b, 0, 0); W.push(1 - t, t, 0, 0); } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); return g; };
function leaf(pts, w, { up = V3(0, 1, 0), c0 = '#2f9e48', c1 = '#6fd257', rib = '#b9ee8b', fold = 0.3, th = 0.014, seg = 8, rings = 9, blunt = 0, brow = false } = {}) {
  const c = new THREE.CatmullRomCurve3(pts), W = (v) => w * (brow ? Math.min(1, Math.sqrt(v * 6 + 0.015)) : 1) * Math.max(0.03, Math.pow(Math.sin(Math.PI * Math.pow(mix(brow ? 0.1 : 0.04, 1, v), brow ? 0.55 : blunt ? 0.85 : 0.72)), blunt || brow ? 0.55 : 0.85));
  const g = K.skinGrid(seg, rings, (u, v) => { const p = c.getPoint(v), T = c.getTangent(v), sd = T.clone().cross(up).normalize(), n = sd.clone().cross(T).normalize(), a = u * TAU, x = Math.cos(a), y = Math.sin(a), k = W(v); return p.addScaledVector(sd, x * k).addScaledVector(n, y * Math.min(th, k * 0.7) + Math.abs(x) * k * fold); }, { capA: true, capB: true });
  const A = new THREE.Color(c0), B = new THREE.Color(c1), R = new THREE.Color(rib), col = [], uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const y = Math.sin(uv.getX(i) * TAU), v = uv.getY(i), q = y > 0.9 ? R.clone().lerp(B, v * 0.7) : y > -0.1 ? B.clone().lerp(A, 0.35 * (1 - v)) : A.clone(); col.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
function footGeo(C) {
  return once('foot' + C.foot, () => { const k = C.foot, g = K.sculpt([
    { t: 'limb', a: [0, 0.085, -0.09], b: [0.012, 0.07, 0.11], r: [0.088, 0.108], k: 0.05 }, { t: 'limb', a: [0, 0.1, -0.04], b: [0, 0.24, -0.045], r: [0.08, 0.07], k: 0.08 },
    { t: 'ball', p: [-0.076, 0.055, 0.2], r: [0.062, 0.057, 0.07], k: 0.026 }, { t: 'ball', p: [0.024, 0.058, 0.226], r: [0.06, 0.06, 0.07], k: 0.02 }, { t: 'ball', p: [0.112, 0.05, 0.182], r: [0.052, 0.052, 0.062], k: 0.022 },
    { t: 'box', p: [0, -0.1, 0.05], s: [0.6, 0.2, 0.8], round: 0.01, k: 0.02, cut: true }], { res: 13, k: 0.04 });
    g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y, 0); g.scale(k, k, k); return K.tint(g, (x, y, z) => { const d = mix(0.7, 1, sstep(0, 0.09, y)) * mix(1, 0.8, sstep(0.15, 0.24, y)); return [d, d * mix(0.86, 1, sstep(0, 0.1, y)), d * 0.95]; }); });
}

function build(opts = {}) {
  const C = AGES[opts.size] || AGES.m, key = AGES[opts.size] ? opts.size : 'm', S = surface(C), M = new K.Model('wobbler'), yB = C.prof[1][1];
  M.joint('hips', null, [0, yB, 0]); M.joint('body', 'hips'); const w = (y) => [0, y - yB, 0], cy = C.shift[0];
  M.joint('tum', 'body', w(C.prof[3][1])); M.joint('crown', 'body', w(cy)); const inCrown = (p) => [p.x, p.y - cy, p.z];
  // body
  const geo = K.skinGrid(C.wrinkle ? 50 : 40, 22, (u, v) => S.pt(bend(u * TAU - Math.PI), v)), wt = (x, y) => { const c = sstep(C.shift[0], C.shift[1], y), t = sstep(yB, yB + 0.16, y) * (1 - c); return { crown: c, tum: t, body: 1 - c - t }; }, J3 = ['body', 'tum', 'crown'];
  M.skin(geo, K.mat('#ffffff', { finish: 'satin', map: once(key + 'skin', () => skinPaint(C, S)), spec: 0.16, rim: 0.16 }), J3, { weight: wt, name: 'skin' });
  // face
  const tex = { eyes: (m) => once(key + 'e' + m, () => eyesPaint(C, m)), mouth: (m) => once(key + 'm' + m, () => mouthPaint(C, m)) }, dm = (m) => { const q = K.stickerMat(m).clone(); q.alphaTest = 0.02; return q; }, E = C.eye;
  const eyes = M.skin(K.merge([-1, 1].map((s) => patch(S, s * E.x, E.y, E.w, E.h, { u0: s < 0 ? 0 : 0.5, u1: s < 0 ? 0.5 : 1 }))), dm(tex.eyes('glare')), J3, { weight: wt, name: 'eyes', shadow: false }); eyes.renderOrder = 2;
  const mouth = M.skin(patch(S, 0, C.mouth.y, C.mouth.w, C.mouth.w, { nx: 7, ny: 5 }), dm(tex.mouth('pout')), J3, { weight: wt, name: 'mouth', shadow: false }); mouth.renderOrder = 2;
  if (C.plaster) { const pl = M.skin(patch(S, 0.375, 0.635, 0.2, 0.1, { nx: 7, ny: 4, roll: -0.6, lift: 0.006 }), K.stickerMat(once('plaster', () => K.sticker(64, (g) => { g.beginPath(); g.roundRect(-1.85, -0.8, 3.7, 1.6, 0.8); g.fillStyle = '#ffd9a8'; g.fill(); g.fillStyle = '#fff3df'; g.fillRect(-0.7, -0.8, 1.4, 1.6); for (const x of [-1.25, 1.25]) for (const y of [-0.3, 0.3]) K.oval(g, x, y, 0.13, 0.13, '#e0a870'); }, 2))), J3, { weight: wt, name: 'plaster', shadow: false }); pl.renderOrder = 1; }
  // brows: thick tapering strokes that sit on the ridge and move
  const B = C.brow; M.each((s, k) => {
    const mid = S.at(s * B.x, B.y); M.joint('brow' + k, 'crown', inCrown(mid.p)); const pts = [-0.5, -0.17, 0.17, 0.5].map((f) => { const x = s * (B.x + f * B.len * 0.92), y = B.y + f * B.len * B.tilt + (0.25 - f * f) * B.bend * 4, q = S.at(x, y); return q.p.addScaledVector(q.n, B.th * 0.12).sub(mid.p); });
    if (B.leafy) { const n = mid.n, L = (o, w2) => leaf(o.map(([x, y, l]) => { const q = S.at(s * x, B.y + y); return q.p.addScaledVector(q.n, l).sub(mid.p); }), w2, { up: n, fold: -0.3, th: 0.026, seg: 8, rings: 8, brow: true, c0: '#7f9266', c1: '#b3c088', rib: '#e6edbe' }); // long, pale and drooping
      M.add(L([[0.13, 0.035, 0.024], [0.22, 0.065, 0.034], [0.315, 0.035, 0.05], [0.385, -0.075, 0.07]], 0.05), K.mat('#ffffff'), 'brow' + k); M.add(L([[0.035, -0.018, 0.02], [0.12, 0.022, 0.036], [0.215, 0.022, 0.046], [0.3, -0.045, 0.06]], 0.056), K.mat('#ffffff'), 'brow' + k); }
    else { const tipOut = pts[3].clone().addScaledVector(mid.n, 0.018); tipOut.y += 0.012; M.add(leaf([pts[0], pts[1], pts[2], tipOut], B.th, { up: mid.n, fold: -0.25, th: B.th * 0.42, seg: 8, rings: 9, brow: true, c0: '#2b8a3f', c1: '#4fbf4a', rib: '#a4e07a' }), K.mat('#ffffff'), 'brow' + k); }
  });
  // feet
  M.each((s, k) => { M.joint('foot' + k, null, [s * C.footX, 0, 0.1], [0, s * 0.24, 0]); const g = footGeo(C); M.add(s > 0 ? g : K.mirrorX(g), K.mat('#ff9a2e', { finish: 'skin' }), 'foot' + k); });
  // sprout
  const y0 = C.prof[9][1] - 0.02, H = C.stalk, SJ = ['stem'], G = []; M.joint('stem', 'crown', [0, y0 - cy, 0]); const tip = V3(0.012, y0 + H, -0.02);
  G.push(bones(K.tint(K.tube([V3(0, y0 - 0.02, 0), V3(-0.012, y0 + H * 0.45, 0.008), tip], (v) => C.stalkR * (1 - 0.45 * v + 0.6 * Math.pow(1 - v, 5)), (v) => C.stalkR * (1 - 0.45 * v + 0.6 * Math.pow(1 - v, 5)), { seg: 7, rings: 6, up: V3(0, 0, 1) }), (x, y) => { const t = C.seedling ? 1 : sstep(y0 + H * 0.35, y0 + H, y), a = new THREE.Color('#7a4a2c').lerp(new THREE.Color(key === 'xl' ? '#8a6238' : '#63b944'), t); return [a.r, a.g, a.b]; }), () => [0, 0, 0]));
  C.leaves.forEach(([s, rise, len, wd], i) => { const n = 'leaf' + (i + 1), a = tip.clone().add(V3(0, -0.012, 0)), P = C.seedling ? [a, V3(a.x + s * len * 0.55, a.y + len * 0.42, 0.01), V3(a.x + s * len * 1.05, a.y + len * 0.25, 0.03)] : [a, V3(a.x + s * len * 0.42, a.y + len * 0.42 * rise, 0.0), V3(a.x + s * len * 0.82, a.y + len * 0.42 * rise, 0.03), V3(a.x + s * len * 1.05, a.y + len * 0.16 * rise, 0.06)];
    if (Math.abs(s) < 0.5) { P[1] = V3(a.x, a.y + len * 0.5, -0.05); P[2] = V3(a.x + 0.02, a.y + len * 0.85, -0.13); P[3] = V3(a.x + 0.03, a.y + len * 0.85, -0.24); }
    M.joint(n, 'stem', [a.x, a.y - y0, a.z]); M.joint(n + 'tip', n, P[C.seedling ? 1 : 2].clone().lerp(P[1], 0.5).sub(a).toArray()); const b = SJ.length; SJ.push(n, n + 'tip'); G.push(bones(leaf(P, wd, { up: Math.abs(s) < 0.5 ? V3(0, 0.6, 1) : V3(0, 1, 0.35), blunt: C.seedling }), (v) => [b, b + 1, sstep(0.25, 0.75, v)])); });
  if (C.blossom) { const o = tip.clone().add(V3(0.0, 0.02, 0.035)), n = V3(0.1, 0.45, 1).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), n), L = []; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; L.push(K.tint(K.place(K.ball(0.05, 0.058, 0.02, 9), { p: [Math.sin(a) * 0.06, Math.cos(a) * 0.06, 0.006], r: [0, 0, -a] }), (x, y) => { const d = sstep(0, 0.09, Math.hypot(x, y)); return [1, mix(0.45, 0.88, d), mix(0.62, 0.93, d)]; })); } L.push(K.tint(K.ball(0.028, 0.028, 0.026, 8).translate(0, 0, 0.02), () => '#ffcf3a')); const f = K.merge(L); f.applyQuaternion(q); f.translate(o.x, o.y, o.z); G.push(bones(f, () => [0, 0, 0])); }
  M.skin(K.merge(G), K.mat('#ffffff', { finish: 'skin' }), SJ, { name: 'sprout' });
  M.socket('hatTop', 'crown', [0, C.prof[7][1] - cy, 0]); M.root.userData.face = { eyes, mouth, tex, C, S };
  return M.bake();
}

// ---------- movement. Everything is a function of t, so it loops cleanly and can be scrubbed
const keys = (t, L) => { if (t <= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (t < L[i][0]) return mix(L[i - 1][1], L[i][1], K.ease((t - L[i - 1][0]) / (L[i][0] - L[i - 1][0]))); return L.at(-1)[1]; };
function animate(group, t, { anim = 'idle' } = {}) {
  const J = group.userData.model.rest(), { eyes, mouth, tex, C } = group.userData.face, n = C.leaves.length; let eye = 'glare', mo = 'pout';
  const brows = (up, tilt = 0) => { J.browL.position.y += up; J.browR.position.y += up; J.browL.rotation.z -= tilt; J.browR.rotation.z += tilt; };
  const sprout = (z, x, flap = 0, tipz = 0) => { J.stem.rotation.z += z; J.stem.rotation.x += x; for (let i = 1; i <= n; i++) { const s = Math.sign(C.leaves[i - 1][0]), a = J['leaf' + i], b = J['leaf' + i + 'tip']; a.rotation.z += s * flap + z * 0.5; b.rotation.z += s * flap * 1.3 + tipz + z * 0.8; a.rotation.x += x * 0.3; b.rotation.x += x * 0.5; } };
  const squash = (k) => { J.body.scale.set(1 + k * 0.55, 1 - k, 1 + k * 0.55); };
  const tum = (k, x = 0) => { J.tum.scale.set(1 + k, 1 - k * 0.3, 1 + k); J.tum.position.x += x; };
  if (anim === 'walk' || anim === 'chase') {
    const run = anim === 'chase', hz = C.hz * (run ? 1.7 : 1), A = run ? 0.7 : 1, ph = t * hz, side = (p) => Math.sin(p * TAU), roll = side(ph);
    for (const [k, o] of [['L', 0], ['R', 0.5]]) { const u = (((ph + o) % 1) + 1) % 1, st = run ? 0.13 : 0.1, f = J['foot' + k]; // on the ground for half the cycle, sliding back; then swings forward
      if (u < 0.5) { f.position.z += mix(st, -st, u / 0.5); f.rotation.x = u < 0.08 ? mix(-0.3, 0, u / 0.08) : u > 0.4 ? mix(0, 0.28, (u - 0.4) / 0.1) : 0; } else { const q = (u - 0.5) / 0.5; f.position.z += mix(-st, st, K.ease(q)); f.position.y += Math.sin(q * Math.PI) * (run ? 0.1 : 0.085); f.rotation.x = mix(0.28, -0.3, K.ease(q)); } }
    const land = Math.cos((ph * 2 - 0.12) * TAU); // twice a cycle, as each foot takes the weight
    J.hips.position.y += 0.022 - 0.022 * land; J.hips.position.x = -roll * 0.05 * A; J.hips.rotation.z = roll * 0.13 * A; J.hips.rotation.y = side(ph + 0.25) * 0.1; J.hips.rotation.x = run ? (C.wrinkle ? 0.11 : 0.2) : 0.03; if (run) J.hips.position.y += 0.025; squash(0.045 * land);
    J.crown.rotation.z = -side(ph - 0.1) * 0.13 * A; J.crown.rotation.x = run ? -0.08 : 0; tum(0.04 * Math.cos((ph * 2 - 0.3) * TAU), side(ph - 0.16) * 0.028);
    sprout(-side(ph - 0.17) * 0.24, run ? -0.5 + 0.1 * land : 0.07 * land, 0.2 * Math.cos((ph * 2 - 0.36) * TAU), -side(ph - 0.28) * 0.18);
    if (run) { eye = 'mad'; mo = 'shout'; brows(-0.018 + 0.006 * land, C.seedling ? 0.7 : 0.12); } else { eye = (t % 3.1) < 0.12 ? 'shut' : 'glare'; brows(0.004 * land); }
  } else if (anim === 'alert') { // a double take: crouch, jump clean off the ground, land, then the scowl slams shut
    const u = t % 2, y = u > 0.2 && u < 0.62 ? 4 * ((u - 0.2) / 0.42) * (1 - (u - 0.2) / 0.42) : 0, hit = K.jelly(u - 0.62, 4, 6), k = u < 0.2 ? keys(u, [[0, 0], [0.13, 0.2], [0.2, 0]]) : u < 0.62 ? -0.13 * Math.abs(1 - 2 * (u - 0.2) / 0.42) - 0.04 : 0.26 * hit;
    const mad = keys(u, [[0.8, 0], [0.92, 1], [1.8, 1], [1.95, 0]]), air = y > 0 ? 1 : 0; squash(k); J.hips.position.y += y * 0.3; tum(u > 0.62 ? 0.09 * K.jelly(u - 0.68, 3.4, 4.5) : 0);
    for (const [q, s] of [['L', -1], ['R', 1]]) { J['foot' + q].position.y += y * 0.2; J['foot' + q].rotation.x = 0.45 * y; J['foot' + q].rotation.z = s * 0.25 * y; }
    J.hips.rotation.x = 0.12 * mad - 0.1 * y; J.crown.rotation.x = -0.12 * y + 0.06 * mad; sprout(0, -0.1 * mad, u < 0.62 ? 0.5 * Math.min(1, u * 6) * (air ? 1 : -0.4) : -0.45 * K.jelly(u - 0.64, 3, 4));
    J.hips.position.x = u > 0.95 && u < 1.3 ? Math.sin(u * 60) * 0.008 : 0; eye = u > 0.1 && u < 0.86 ? 'wide' : mad > 0.5 ? 'mad' : 'glare'; mo = u > 0.1 && u < 0.86 ? 'gasp' : 'pout'; brows(keys(u, [[0.08, 0], [0.2, 0.055], [0.8, 0.045], [0.92, -0.022], [1.8, -0.018], [1.95, 0]]), mad * (C.seedling ? 0.7 : 0.12) - (u < 0.86 ? 0.25 : 0) * Math.min(1, u * 6));
  } else if (anim === 'stomped') { // flat as a plate, feet shoot out, sprout flops; then (only so the loop can start again) he pops back up
    const u = t % 2.6, d = u - 0.35, k = u < 0.35 ? keys(u, [[0, 0], [0.25, -0.06], [0.35, 0]]) : u < 2.15 ? 0.7 * Math.min(1, d / 0.07) - 0.1 * K.jelly(d - 0.07, 5, 7) * (d > 0.07 ? 1 : 0) : 0.7 * (1 - sstep(2.15, 2.27, u)) - 0.16 * K.jelly(u - 2.29, 4.5, 9);
    J.body.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); const f = clamp(k / 0.7, 0, 1); J.hips.position.y -= (J.hips.position.y - 0.035) * f; J.hips.rotation.x = -0.04 * f;  for (const [q, s] of [['L', -1], ['R', 1]]) { const p = J['foot' + q]; p.position.x += s * 0.15 * f; p.position.z += 0.26 * f; p.scale.set(1, 1 - 0.55 * f, 1 - 0.12 * f); p.rotation.y += s * 0.4 * f; p.rotation.x = -0.12 * f * (0.5 + 0.5 * Math.sin(u * 12 + s)); }
    J.stem.scale.set(mix(1, 0.72, f), mix(1, 2.6, f), mix(1, 0.72, f)); sprout(f * 0.12 * K.wave(u, 1.6), 0, d > 0 ? -0.55 * f + 0.6 * K.jelly(d - 0.05, 3, 4) : 0.12); eye = u < 0.3 ? 'wide' : d < 0.4 ? 'wince' : u < 2.2 ? 'dizzy' : 'glare'; mo = u < 0.3 ? 'gasp' : u < 2.2 ? 'wobble' : 'pout'; brows(u < 0.3 ? 0.04 : 0.02 * f, -0.2 * f);
  } else if (anim === 'bounced') { // takes the hit and springs back (for sizes that need more than one stomp)
    const u = t % 1.6, k = u < 0.08 ? 0.5 * (u / 0.08) : 0.5 * K.jelly(u - 0.08, 2.7, 4.2); squash(k > 0 ? k : k * 0.6); tum(0.16 * K.jelly(u - 0.12, 3.4, 3.4)); J.crown.rotation.z = 0.1 * K.jelly(u - 0.3, 2.2, 3); const s0 = 0.6 * K.jelly(u - 0.1, 3, 3.2);
    for (const [q, s] of [['L', -1], ['R', 1]]) { J['foot' + q].position.x += s * 0.05 * Math.max(0, k); J['foot' + q].rotation.x = -0.35 * Math.max(0, k); } sprout(0.2 * K.jelly(u - 0.2, 2.4, 3), 0, -s0); eye = u < 0.45 ? 'wince' : u < 0.62 ? 'wide' : 'mad'; mo = u < 0.62 ? 'wobble' : 'pout'; brows(u < 0.45 ? -0.01 : u < 0.62 ? 0.03 : -0.015, 0.05);
  } else { // idle: heavy breathing, a suspicious look each way, then a huff that shakes the sprout, and an impatient foot
    const u = t % 6, br = K.wave(t, 0.5), puff = keys(u, [[3.9, 0], [4.45, 1], [4.6, 1], [4.75, 0]]), huff = u > 4.7 ? K.jelly(u - 4.72, 2.6, 3.4) : 0, look = keys(u, [[0.9, 0], [1.15, -1], [1.9, -1], [2.2, 1], [3.1, 1], [3.4, 0]]);
    squash(-0.018 * br - 0.05 * puff + 0.09 * huff); tum(0.018 * br + 0.06 * puff + 0.03 * K.jelly(u - 4.85, 3.2, 3)); J.crown.rotation.y = look * 0.24; J.crown.rotation.z = -look * 0.05; J.hips.position.x = look * 0.018; J.hips.rotation.z = -look * 0.035; J.crown.rotation.x = -0.05 * puff + 0.1 * huff;
    const lag = keys(u - 0.1, [[0.9, 0], [1.15, -1], [1.9, -1], [2.2, 1], [3.1, 1], [3.4, 0]]); sprout((look - lag) * 0.25 + 0.05 * K.wave(t, 0.5, -0.1), 0.35 * huff, 0.06 * K.wave(t, 0.5, -0.2) + 0.25 * puff - 0.4 * huff); const tap = u > 1.2 && u < 3.1 ? Math.max(0, Math.sin((u - 1.2) * TAU * 2.6)) : 0; J.footR.rotation.x = -0.3 * tap;
    eye = (u > 0.5 && u < 0.62) || (u > 2.0 && u < 2.1) || (u > 4.3 && u < 4.72) ? 'shut' : look < -0.5 ? 'left' : look > 0.5 ? 'right' : 'glare'; mo = u > 4.72 && u < 5.1 ? 'gasp' : 'pout'; brows(0.012 * puff - 0.008 * Math.abs(look), 0);
  }
  for (const f of [J.footL, J.footR]) { const r = f.rotation.x; f.position.y += C.foot * f.scale.y * (r < 0 ? Math.sin(-r) * 0.165 : Math.sin(r) * 0.29); } // roll over the heel and toes, never through the ground
  if (eyes.material.map !== tex.eyes(eye)) eyes.material.map = tex.eyes(eye); if (mouth.material.map !== tex.mouth(mo)) mouth.material.map = tex.mouth(mo);
}

// what you bump into: belly, crown and feet, following each age's own outline (the sprout is soft, you pass through it)
const hitbox = ({ size = 'm' } = {}) => { const C = AGES[size] || AGES.m, P = C.prof, r = (x) => +x.toFixed(3); return [
  { type: 'cylinder', size: [r(P[4][0] * 0.98), r(P[5][1] - P[2][1] + 0.05)], pos: [0, r(P[2][1] - 0.05), 0], bouncy: true, note: 'the belly: landing on its shoulder counts as a stomp too' },
  { type: 'cylinder', size: [r(P[6][0] * 0.98), r(P[7][1] - P[5][1] + 0.04)], pos: [0, r(P[5][1]), 0], bouncy: true, note: 'the crown: stomp here' },
  { type: 'box', size: [r(C.footX * 2 + 0.24), 0.17, 0.46], pos: [0, 0, 0.12], note: 'the two feet' }]; };

export default {
  id: 'enemy_walker', label: 'Wobbler', family: 'Enemies',
  blurb: 'Still the round purple plum with a green sprout, pink cheeks and orange feet, but now it looks like a real plum: the crease runs down its forehead into a scowl above a heavy body that wobbles. It has leaf eyebrows, a sulky wavy mouth and feet with toes, and each size is a different age of the same family.',
  build, animate, anims: ['idle', 'walk', 'alert', 'chase', 'stomped', 'bounced'], hitbox,
  sizes: {
    s: { scale: 0.6, label: 'Tiny Wobbler', note: 'A seedling: pinker, still green and unripe on top, with huge worried eyes, stubs for eyebrows, a two-leaf shoot and feet it has not grown into. Quick pattering steps; it could follow a bigger Wobbler around.' },
    l: { scale: 1.6, label: 'Big Wobbler', note: 'The bruiser: broad and dark, thick eyebrows, one crooked tooth, three leaves, and a plaster from the last time someone stomped on it. Heavier, slower steps.' },
    xl: { scale: 2.5, label: 'Huge Wobbler', note: 'The grandparent: wrinkling into a prune, with drooping grey-green eyebrows, saggy cheeks, tired eyes, and a woody twig in blossom. Very slow; a good fit would be three stomps, using the "bounced" reaction for the first two.' },
  },
  bounce: 'The whole plum squashes under Pip with its eyes screwed shut, springs up tall, and its belly and sprout keep wobbling after the body has settled. Then it glares. A stomp that beats it flattens it on the grass with its feet poking out.',
  notes: 'Joints: hips (whole body), body (squash here), tum (belly wobble), crown (turn to look), browL/R, stem, leaf1.. and leaf1tip.., footL/R. Socket hatTop. Faces are swapped pictures: group.userData.face.tex.eyes("glare|mad|shut|wide|left|right|dizzy|wince") and .mouth("pout|shout|gasp|wobble"). '
    + 'The jump in "alert" is part of the animation, so do not also push the body up (or drop the hips and foot lift). "stomped" pops back up after 2.15 s only so the gallery can loop: in play, hold it at about 1.5 s and remove the enemy. Walk speed: the feet cover about 0.4 m per cycle (0.52 m in "chase") before size scaling, so scale animation time to the real speed.',
};
