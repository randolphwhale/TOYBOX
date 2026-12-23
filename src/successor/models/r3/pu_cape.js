// Gilded Cape as it floats in the field: heavy purple cloth caught mid-swirl, three deep folds that open from a gold collar to a
// scalloped hem, a woven gold border, a plum lining and a round red clasp. Two meshes, two draw calls, two painted textures.
//
// SHARED WITH THE WORN CAPE (_pu_cape_worn.js), so that both are the same product:
//   PURPLE, RED, GOLD, SHADE     the three main colours and every shade made from them
//   clothMat(), clothTexture()   256 x 128: purple outside on the left half, lining on the right. The folds are painted in place, so model
//                                them where the painting has them: across the cloth, s runs from FOLDS[0] to FOLDS[1]; whole numbers are
//                                valleys (seen from outside), halves are ridges, short gathers lie between. v runs 0 (collar) to 1 (hem)
//   foldAt(s)                    the shape of those folds, about -1.1 to 0.9. Multiply by a depth that grows from 0 at the collar (0.075 m here)
//   goldMat(), goldTexture()     128 x 128 strips that wrap sideways (STRIP): woven border, its edge, collar metal, the jewel
//   new ClothSkin(M, joint, { cols, rows, trim, half, edge, extra })   thick two-sided cloth with the gold border fitted round both
//                                sides and the hem, corners mitred. cols = the s values, rows = the v values, extra = gold parts to merge
//   skin.update(at, refit)       at(s, v, out) gives the middle of the cloth for any pose, with +normal away from the wearer. Call it each
//                                frame; blend poses inside `at`. refit = true measures the border again when the cloth changes size
//   collarGeo(R, seg), claspGeo(R, seg)   the ring (lies flat, axis up) and the jewel in its bezel (faces up: turn it to face +Z)
//   turned(faces, seg)           the crisp-edged lathe behind both
// The two files import each other, so _pu_cape_worn.js may use these only inside functions, never while it loads.
import * as K from '../kit.js';
import { wornViews } from './_pu_cape_worn.js';
const { V3, TAU, THREE, sstep, mix, cr } = K;

export const PURPLE = '#8a45e6', RED = '#e3203c', GOLD = '#ffbf24';
export const SHADE = { // purple turns blue in the folds and magenta on the ridges; the lining is the purple pulled towards the red; gold turns orange
  fold: '#3f1fae', deep: '#24107c', ridge: '#cf56ee', glint: '#f0a0ff',
  lining: '#a02a9c', liningFold: '#571272', liningRidge: '#d455c4',
  goldDark: '#c8720c', goldDeep: '#8a4210', goldLight: '#ffe878', goldGlint: '#fffbd2',
  gemDark: '#8c0b3a', gemGlow: '#ff6a4a',
};
export const FOLDS = [0.35, 3.65]; // folds are counted along the cloth: whole numbers are valleys, halves are ridges

// ---------- textures
let CT; export const clothTexture = () => CT ??= K.paint(256, 128, (g) => {
  const X = (s) => (s - FOLDS[0]) / (FOLDS[1] - FOLDS[0]) * 128;
  const face = (x0, base, valley, deep, ridge, glint, flip) => {
    g.save(); g.beginPath(); g.rect(x0, 0, 128, 128); g.clip(); g.translate(x0, 0); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
    // a wedge that starts as a point under the collar and widens towards the hem
    const wedge = (x, w0, w1, c, a, y0 = 4) => K.poly(g, [[x - w0, y0], [x - w1 * 0.7, 60, x - w1, 130], [x + w1, 130], [x + w1 * 0.7, 60, x + w0, y0]], K.hex(c, a));
    const lit = flip ? 0 : 0.5, dark = flip ? 0.5 : 0;
    for (let k = 0; k <= 4; k++) {
      for (let i = 0; i < 7; i++) wedge(X(k + dark), 1 + i * 0.5, 2 + i * 1.9, valley, 0.19);
      K.poly(g, [[X(k + dark) - 0.8, 4], [X(k + dark) - 1, 60, X(k + dark) - 1.4, 130], [X(k + dark) + 5, 130], [X(k + dark) + 2.5, 60, X(k + dark) + 0.8, 4]], K.hex(deep, 0.6));
      for (let i = 0; i < 6; i++) wedge(X(k + lit) - 1.5, 0.4 + i * 0.3, 1.5 + i * 1.7, ridge, 0.17, 10);
      wedge(X(k + lit) - 3, 0.2, 1.2, glint, 0.35, 26);
    }
    if (!flip) for (let k = 0; k < 4; k++) for (const [o, y1] of [[0.27, 66], [0.74, 50]]) { // short gathers from the collar that die out in the cloth
      const x = X(k + o), pin = (w, c, a, dx) => K.poly(g, [[x + dx - w * 0.4, 2], [x + dx + w * 0.4, 2], [x + dx + w, y1 * 0.35, x + dx, y1], [x + dx - w, y1 * 0.35, x + dx - w * 0.4, 2]], K.hex(c, a));
      pin(3.4, valley, 0.2, 0); pin(2, valley, 0.3, 0); pin(1, deep, 0.4, -0.4); pin(1.6, ridge, 0.4, 2.6);
    }
    for (const [h, a] of [[8, 0.1], [5, 0.14], [2.5, 0.2]]) { g.fillStyle = K.hex(deep, a); g.fillRect(0, 128 - h, 128, h); g.fillRect(0, 0, h * 0.8, 128); g.fillRect(128 - h * 0.8, 0, h * 0.8, 128); } // the trim's own soft shadow on the cloth
    const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, K.hex(deep, 0.75)); q.addColorStop(0.1, K.hex(valley, 0.4)); q.addColorStop(0.3, K.hex(valley, 0)); if (flip) { q.addColorStop(0, K.hex(deep, 0.8)); q.addColorStop(0.45, K.hex(valley, 0.25)); } q.addColorStop(1, K.hex(valley, 0)); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    g.restore();
  };
  face(0, PURPLE, SHADE.fold, SHADE.deep, SHADE.ridge, SHADE.glint, false);
  face(128, SHADE.lining, SHADE.liningFold, SHADE.liningFold, SHADE.liningRidge, SHADE.liningRidge, true);
});
// strips that wrap sideways: [first row, last row]
export const STRIP = { trim: [0, 40], edge: [40, 52], collar: [52, 92], gem: [92, 128] };
let GT; export const goldTexture = () => GT ??= K.paint(128, 128, (g) => {
  const strip = ([a, b], stops) => { const q = g.createLinearGradient(0, a, 0, b); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, a, 128, b - a); };
  strip(STRIP.trim, [[0, SHADE.goldLight], [0.12, SHADE.goldGlint], [0.2, SHADE.goldLight], [0.22, SHADE.goldDark], [0.27, SHADE.goldDark], [0.3, GOLD], [0.82, GOLD], [0.85, SHADE.goldLight], [0.93, SHADE.goldLight], [0.95, SHADE.goldDeep], [1, SHADE.goldDeep]]);
  for (let i = 0; i < 6; i++) { // one row of woven lozenges, each with a lit upper half
    const x = (i + 0.5) * 128 / 6, y = 22.5, dia = (w, h, c, a, dy = 0) => K.poly(g, [[x - w, y + dy], [x, y - h + dy], [x + w, y + dy], [x, y + h + dy]], K.hex(c, a));
    dia(9.5, 9.5, SHADE.goldDark, 0.55); dia(7.2, 7.2, GOLD, 1); K.poly(g, [[x - 7.2, y], [x, y - 7.2], [x + 7.2, y]], SHADE.goldLight); dia(2.6, 2.6, SHADE.goldGlint, 0.8, -1);
  }
  strip(STRIP.edge, [[0, SHADE.goldLight], [0.3, GOLD], [0.5, SHADE.goldDark], [0.7, GOLD], [1, SHADE.goldLight]]); // a seam runs along the edge where outside and lining meet
  strip(STRIP.collar, [[0, SHADE.goldGlint], [0.12, SHADE.goldLight], [0.26, GOLD], [0.3, SHADE.goldLight], [0.46, SHADE.goldGlint], [0.5, SHADE.goldGlint], [0.53, GOLD], [0.6, SHADE.goldDark], [0.72, GOLD], [0.8, SHADE.goldLight], [0.83, GOLD], [0.92, SHADE.goldDark], [1, SHADE.goldDeep]]);
  strip(STRIP.gem, [[0, RED], [0.55, RED], [0.85, SHADE.gemDark], [1, SHADE.gemDark]]);
  const y = STRIP.gem[0]; K.oval(g, 90, y + 17, 11, 5, '#ffd9d2'); for (let i = 0; i < 5; i++) K.oval(g, 34, y + 22, 26 - i * 4, 9 - i, K.hex(SHADE.gemGlow, 0.18));
});
let CM, GM;
export const clothMat = () => CM ??= K.mat('#ffffff', { finish: 'cloth', map: clothTexture(), emissive: '#c4a8ff', glow: 0.28 });
export const goldMat = () => GM ??= K.mat('#ffffff', { finish: 'metal', map: goldTexture(), env: 0.16, spec: 0.55, sharp: 30, rim: 0.06, emissive: '#ffb45c', glow: 0.5 });

// ---------- cloth
export class ClothSkin {
  constructor(M, parent, { cols, rows, trim = 0.06, half = 0.007, edge = 0.0145, extra = [], names = ['capeCloth', 'capeGold'] }) {
    Object.assign(this, { cols, rows, trim, half, edge }); const nu = this.nu = cols.length - 1, nv = this.nv = rows.length - 1, W = this.W = nu + 1, n = W * (nv + 1);
    this.S = new Float32Array(n); this.T = new Float32Array(n); this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.ready = false;
    const C = [], ci = []; for (let j = 0; j < nv; j++) for (let i = 1; i < nu; i++) C.push(j * W + i); const cn = C.length, w = nu - 1; this.C = C;
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; ci.push(a, b, c, b, d, c); ci.push(a + cn, c + cn, b + cn, b + cn, c + cn, d + cn); }
    const g = this.cg = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(cn * 2 * s), s)); g.setIndex(ci);
    // trim: strips of [edge node, inner node] pairs, the corners mitred
    const E = [], at = (i, j) => j * W + i; for (let j = 0; j <= nv; j++) E.push([at(0, j), at(1, Math.min(j, nv - 1))]); for (let i = 1; i < nu; i++) E.push([at(i, nv), at(i, nv - 1), 1]); E.push([at(nu, nv), at(nu - 1, nv - 1), 1]); for (let j = nv - 1; j >= 0; j--) E.push([at(nu, j), at(nu - 1, j)]);
    this.E = E; const L = E.length, bi = []; this.L = L;
    for (let p = 0; p < L - 1; p++) { const a = p * 6, b = a + 6; for (const [e, f, g, h] of [[a, a + 1, b, b + 1], [a + 3, a + 2, b + 3, b + 2], [a + 5, a + 4, b + 5, b + 4]]) bi.push(e, f, g, f, h, g); }
    const band = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) band.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(L * 6 * s), s)); band.setIndex(bi);
    this.gg = K.merge([band, ...extra]); this.cloth = M.add(g, clothMat(), parent, { name: names[0] }); this.gold = M.add(this.gg, goldMat(), parent, { name: names[1] }); this.cloth.frustumCulled = this.gold.frustumCulled = false;
  }
  fit(at) { // place the inner line of the trim an even distance from the edge
    const { cols, rows, nu, nv, W, S, T, trim } = this, a = V3(), b = V3(), D = 0.02;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      let s = cols[i], v = rows[j]; const lo = cols[0], hi = cols[nu];
      if (j === nv - 1) { at(s, 1, a); at(s, 1 - D, b); v = 1 - trim * D / a.distanceTo(b); }
      if (i === 1 || i === nu - 1) { const e = i === 1 ? lo : hi, d = i === 1 ? D * 5 : -D * 5; at(e, v, a); at(e + d, v, b); s = e + d * mix(0.55, 1, sstep(0, 0.3, v)) * trim / a.distanceTo(b); }
      S[j * W + i] = s; T[j * W + i] = v;
    }
    const uv = this.cg.attributes.uv, n = this.C.length; this.C.forEach((o, k) => { const u = (S[o] - FOLDS[0]) / (FOLDS[1] - FOLDS[0]), y = 1 - mix(0.01, 0.99, T[o] / T[(nv - 1) * W]); uv.setXY(k, mix(0.003, 0.497, u), y); uv.setXY(n + k, mix(0.503, 0.997, u), y); }); uv.needsUpdate = true;
    let len = 0; const gu = this.gg.attributes.uv, y = (st, t) => 1 - mix(STRIP[st][0] + 0.5, STRIP[st][1] - 0.5, t) / 128;
    this.E.forEach(([o], p) => { at(S[o], T[o], a); if (p) len += a.distanceTo(b); b.copy(a); const u = len / 0.45, q = p * 6; gu.setXY(q, u, y('trim', 0)); gu.setXY(q + 1, u, y('trim', 1)); gu.setXY(q + 2, u, y('edge', 0)); gu.setXY(q + 3, u, y('edge', 1)); gu.setXY(q + 4, u, y('trim', 0)); gu.setXY(q + 5, u, y('trim', 1)); }); gu.needsUpdate = true; this.ready = true;
  }
  update(at, refit = false) {
    if (!this.ready || refit) this.fit(at); const { S, T, P, N, C, E, L, half } = this, a = V3(), b = V3(), c = V3(), d = V3(), h = 0.004, n = S.length;
    for (let o = 0; o < n; o++) { const s = S[o], v = T[o]; at(s, v, a).toArray(P, o * 3); at(s + h, v, b); at(s - h, v, c); b.sub(c); at(s, Math.min(1, v + h), c); at(s, Math.max(0, v - h), d); c.sub(d); b.cross(c).normalize().toArray(N, o * 3); }
    const cp = this.cg.attributes.position, cn = this.cg.attributes.normal, m = C.length;
    C.forEach((o, k) => { for (let q = 0; q < 3; q++) { const p = P[o * 3 + q], nn = N[o * 3 + q]; cp.array[k * 3 + q] = p + nn * half; cp.array[(m + k) * 3 + q] = p - nn * half; cn.array[k * 3 + q] = nn; cn.array[(m + k) * 3 + q] = -nn; } });
    const gp = this.gg.attributes.position, gn = this.gg.attributes.normal;
    for (let p = 0; p < L; p++) {
      const [o, i] = E[p]; a.fromArray(P, o * 3); b.fromArray(P, i * 3); d.copy(a).sub(b).normalize(); c.fromArray(N, o * 3); const y = p * 18, edge = mix(half * 0.5, this.edge, sstep(0.05, 0.16, T[o]));
      for (let q = 0; q < 3; q++) {
        const e = a.getComponent(q), f = b.getComponent(q), no = c.getComponent(q), ni = N[i * 3 + q], out = d.getComponent(q), A = gp.array, B = gn.array;
        A[y + q] = A[y + 6 + q] = e + no * edge; A[y + 3 + q] = f + ni * half; A[y + 9 + q] = A[y + 12 + q] = e - no * edge; A[y + 15 + q] = f - ni * half;
        B[y + q] = no * 0.94 + out * 0.34; B[y + 3 + q] = ni; B[y + 6 + q] = B[y + 9 + q] = out; B[y + 12 + q] = -no * 0.94 + out * 0.34; B[y + 15 + q] = -ni;
      }
    }
    for (const g of [this.cg, this.gg]) { g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.boundingBox = g.boundingSphere = null; }
  }
}

// ---------- metalwork: a turned shape whose faces each have a crisp edge. faces: [r0, y0, r1, y1, strip, t0, t1, lean] lean bends the normals
export function turned(faces, seg) {
  const P = [], N = [], T = [], I = [];
  for (const [r0, y0, r1, y1, st, t0, t1, n0, n1] of faces) {
    const o = P.length / 3, l = Math.hypot(r1 - r0, y1 - y0), nr = (y1 - y0) / l, ny = -(r1 - r0) / l, [A, B] = STRIP[st];
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = Math.sin(a), c = Math.cos(a); for (const [r, y, t, q] of [[r0, y0, t0, n0], [r1, y1, t1, n1]]) { const [R, Y] = q || [nr, ny], m = Math.hypot(R, Y); P.push(s * r, y, c * r); N.push(s * R / m, Y / m, c * R / m); T.push(i / seg, 1 - mix(A + 0.5, B - 0.5, t) / 128); } }
    for (let i = 0; i < seg; i++) { const a = o + i * 2, b = a + 1, c = a + 2, d = a + 3; if (r0 > 1e-5) I.push(a, c, b); if (r1 > 1e-5) I.push(b, c, d); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setIndex(I); return g;
}
export const collarGeo = (R = 0.2, seg = 18) => turned([
  [R - 0.022, -0.042, R + 0.004, -0.042, 'collar', 1, 0.95], [R + 0.004, -0.042, R + 0.014, -0.03, 'collar', 0.95, 0.8], [R + 0.014, -0.03, R + 0.002, 0.034, 'collar', 0.8, 0.3], [R + 0.002, 0.034, R - 0.01, 0.044, 'collar', 0.12, 0],
  [R - 0.01, 0.044, R - 0.03, 0.036, 'collar', 0, 0.1], [R - 0.03, 0.036, R - 0.022, -0.042, 'collar', 0.5, 0.95],
], seg);
export const claspGeo = (R = 0.095, seg = 16) => turned([
  [0, -0.024, R * 0.9, -0.03, 'collar', 1, 0.95], [R * 0.9, -0.03, R, 0.0, 'collar', 1, 0.8], [R, 0, R * 0.98, 0.02, 'collar', 0.8, 0.55], [R * 0.98, 0.02, R * 0.86, 0.038, 'collar', 0.4, 0], [R * 0.86, 0.038, R * 0.78, 0.026, 'collar', 0.6, 0.9],
  [R * 0.79, 0.024, R * 0.5, 0.062, 'gem', 1, 0.6, [1, 0.45], [0.6, 1]], [R * 0.5, 0.062, 0, 0.076, 'gem', 0.6, 0, [0.6, 1], [0, 1]],
], seg);

// ---------- the pose: a slow swirl. The collar end faces front, the hem has turned on; one front edge wraps across, the other blows open
// rows: v, height, radius, half angle, turn (degrees), drift to the side, drift back
const POSE = [
  [0, 1.09, 0.186, 160, 0, 0, 0], [0.045, 1.066, 0.2, 160, 0, 0, 0], [0.085, 1.044, 0.23, 160, 1, 0, 0], [0.12, 1.013, 0.257, 160, 3, 0, 0], [0.16, 0.975, 0.277, 159, 5, 0, 0],
  [0.21, 0.925, 0.291, 159, 8, 0, 0], [0.285, 0.853, 0.303, 158, 12, 0, 0], [0.45, 0.69, 0.322, 156, 22, 0.005, -0.01], [0.7, 0.42, 0.368, 154, 38, 0.015, -0.03], [1, 0.13, 0.475, 152, 60, 0.04, -0.07],
];
export const foldAt = (s) => 2 * Math.pow(Math.abs(Math.sin(Math.PI * s)), 0.8) - 1.1; // broad round ridges, narrow valleys
const row = [], SLOPE = POSE.map((r, i) => { const a = POSE[Math.max(0, i - 1)], b = POSE[Math.min(POSE.length - 1, i + 1)]; return r.map((_, k) => (b[k] - a[k]) / (b[0] - a[0])); }); // the rows are unevenly spaced: true slopes keep the shoulder round
function fieldAt(t) {
  const R = POSE, mid = (FOLDS[0] + FOLDS[1]) / 2, H = (FOLDS[1] - FOLDS[0]) / 2, T = TAU / 2;
  return (s, v, out) => {
    let q = 0; while (q < R.length - 2 && v > R[q + 1][0]) q++;
    const l = R[q + 1][0] - R[q][0], x = (v - R[q][0]) / l, x2 = x * x, x3 = x2 * x;
    for (let k = 1; k < 7; k++) row[k] = (2 * x3 - 3 * x2 + 1) * R[q][k] + (x3 - 2 * x2 + x) * l * SLOPE[q][k] + (3 * x2 - 2 * x3) * R[q + 1][k] + (x3 - x2) * l * SLOPE[q + 1][k];
    const u = (s - mid) / H; let a = (u * row[3] + row[4]) * Math.PI / 180; const f = foldAt(s), vv = v * v, edge = Math.pow(Math.abs(u), 6), open = sstep(0.4, 0.8, -u), roll = Math.pow(sstep(0.7, 1.06, Math.abs(u)), 1.4) * sstep(0.1, 1.05, v);
    let r = row[2] + f * 0.075 * sstep(0, 1, v);
    r -= roll * (u < 0 ? 0.17 : 0.13); a += roll * (u < 0 ? -0.06 : 0.05);                                   // both front edges curl in like a wave, so that cloth shows even where the border is seen edge-on
    r += edge * 0.02 * Math.sin(v * 5) * (1 - v) * sstep(0.04, 0.2, v);                   // the front edges curve instead of hanging straight
    r += open * 0.1 * vv;                                                               // the wind gets under one of them
    r += vv * 0.02 * Math.sin(T * t - v * 4 + u * 2);                                    // a slow ripple runs down to the hem
    let y = row[1] - 0.03 * f * vv + 0.02 * vv * u * Math.sin(T * t - v * 3);              // ridges hang lower: the scallops
    y += vv * (0.15 * sstep(0, 1, -u) - 0.015 * sstep(0.3, 1, u)) + 0.0228 * Math.cos(a) * Math.pow(1 - v, 6);       // that corner lifts, the other hangs; the top follows the tilted collar
    const wide = 0.13 * sstep(0.02, 0.34, v) * mix(1, 0.3, v);                             // shoulders: wider than deep
    return out.set(Math.sin(a) * r * (1 + wide) + row[5], y, -Math.cos(a) * r * (1 - wide) + row[6]);
  };
}
const COLS = [FOLDS[0], 0.5, 0.66, 0.84, 1, 1.15, 1.33, 1.5, 1.67, 1.85, 2, 2.15, 2.33, 2.5, 2.67, 2.85, 3, 3.15, 3.35, 3.5, FOLDS[1]]; // closest together in the valleys
const ROWS = [0, 0.045, 0.085, 0.12, 0.16, 0.21, 0.285, 0.44, 0.62, 0.79, 0.93, 1];

function build() {
  const M = new K.Model('pu_cape'), f = M.joint('float');
  const extra = [K.place(collarGeo(), { p: [0, 1.1, 0], r: [0.12, 0, 0] }), K.place(claspGeo(), { p: [0, 1.085, 0.215], r: [Math.PI / 2 - 0.25, 0, 0] })];
  M.cape = new ClothSkin(M, f, { cols: COLS, rows: ROWS, extra }); M.cape.cloth.receiveShadow = M.cape.gold.receiveShadow = false; /* the painted folds do the shading: a cast shadow only stains the lining */ M.cape.update(fieldAt(0)); return M.root;
}
export default {
  id: 'pu_cape', label: 'Gilded Cape', family: 'Powers', old: 'pu_cape',
  blurb: 'A heavy purple cape with deep folds, a gilded border, a plum lining and a gold collar set with a red jewel.',
  build, anims: ['idle'],
  animate(group, t) { const M = group.userData.model, J = M.rest(); J.float.position.y = 0.06 + 0.04 * Math.sin(TAU / 2 * t); J.float.rotation.y = t * TAU / 4; M.cape.update(fieldAt(t)); },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect it, same as the old one' }],
  get views() { return [{ label: 'In the field' }, ...wornViews]; }, // read late: the two files import each other
  notes: 'Nodes: joint `float`, meshes `capeCloth` and `capeGold`. The game finds no node of this piece by name. The cloth moves on the CPU (252 points a frame), so each cape has its own geometry; textures and materials are shared. '
    + 'WORN (views 1 to 3, _pu_cape_worn.js, 152 points): `const cape = wearCape(M, pip)` hangs it on the `cape` joint of his spine, in place of PlayerModel this.cape and capeX. After posing him, once a frame, call '
    + 'cape.follow(t, { stand, run, glide, fall }, { heading, pitch }): weights in any mix; heading = the way he faces in the world (turning swings the cloth), pitch = any forward tip of the whole body (flipX). It reads arms, legs and fists from his joints. '
    + 'Lower level: cape.update(t, weights, { yaw, hands, lean, heading, raise, touch }), all optional. Call it with rising t: it keeps a little memory for the swing and starts afresh after a gap over 0.25 s. The run ripple is timed to 13 rad/s, his stride. '
    + 'Hide the two scarf tails while it is worn; the scarf and the shirt button stay. Gliding pose: arms out at 1.72, body tipped 0.86, head back 0.42 (further back, scarf and collar look like a grin from the front).',
};
