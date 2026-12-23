// Gilded Cape as it floats in the field: heavy purple cloth hanging from a gold collar ring, four wide folds that run out into the hem, one
// front corner lifted by the wind, one narrow flat gold band along the hem and both front edges, and a low red disc for a clasp.
// Two meshes, two draw calls, two small textures.
//
// SHARED WITH THE WORN CAPE (_pu_cape_worn.js):
//   - ClothSkin has three edges. Default: raised gold bands (worn). flush: true: one flat band of even width with clean corners (this pickup;
//     use the same trim, 0.036, and one thickness for edge and half). sides: false: gold on the hem only.
//   - One tone for each part. Cloth and gold are both matte. The lining is a plain darker violet.
//   PURPLE, RED, GOLD, SHADE     the three main colours and the two shades made from purple
//   clothMat(), clothTexture()   256 x 64: outside on the left half, lining on the right. s runs from FOLDS[0] to FOLDS[1]; whole numbers
//                                are valleys (seen from outside), halves are ridges. v runs 0 (collar) to 1 (hem)
//   foldAt(s)                    the shape of the folds, -1 to 1. Multiply by a depth that grows from 0 at the collar
//   goldMat(), goldTexture()     flat strips that wrap sideways (STRIP)
//   new ClothSkin(M, joint, { cols, rows, trim, half, edge, sides, flush, folds, extra })   thick two-sided cloth. cols = s values, rows = v values
//   skin.update(at, refit)       at(s, v, out) gives the middle of the cloth for any pose, with +normal away from the wearer
//   collarGeo(R, seg), claspGeo(R, seg, dome)   the ring (lies flat, axis up) and the red disc; with dome, the low one used here (faces up: turn it to face +Z)
// The two files import each other, so _pu_cape_worn.js may use these only inside functions, never while it loads.
import * as K from '../kit.js';
import { wornViews } from './_pu_cape_worn.js';
const { V3, TAU, THREE, sstep, mix } = K;

export const PURPLE = '#8a45e6', RED = '#e3203c', GOLD = '#ffbf24';
export const SHADE = { fold: '#5f2ac6', lining: '#5c28ac' }; // both are the purple, darker and a little bluer
export const FOLDS = [0.35, 3.65]; // folds are counted along the cloth: whole numbers are valleys, halves are ridges

// ---------- textures
const CT = {}, CM = {}; export const clothTexture = (folds = FOLDS) => CT[folds] ??= K.paint(256, 64, (g) => {
  g.fillStyle = PURPLE; g.fillRect(0, 0, 128, 64); g.fillStyle = SHADE.lining; g.fillRect(128, 0, 128, 64);
  for (let x = 0; x < 128; x++) { // one soft shade in the valleys, fading out towards the collar
    const s = mix(...folds, (x + 0.5) / 128), a = Math.pow(0.5 + 0.5 * Math.cos(TAU * s), 2.6) * 0.85, q = g.createLinearGradient(0, 0, 0, 64);
    q.addColorStop(0.06, K.hex(SHADE.fold, 0)); q.addColorStop(0.5, K.hex(SHADE.fold, a)); g.fillStyle = q; g.fillRect(x, 0, 1, 64);
  }
});
export const STRIP = { trim: [0, 40], edge: [40, 52], collar: [52, 84], gem: [84, 108], side: [108, 128] }; // [first row, last row]
let GT; export const goldTexture = () => GT ??= K.paint(8, 128, (g) => { for (const [k, c] of [['trim', GOLD], ['edge', GOLD], ['collar', GOLD], ['gem', RED], ['side', PURPLE]]) { g.fillStyle = c; g.fillRect(0, STRIP[k][0], 8, STRIP[k][1] - STRIP[k][0]); } });
let GM;
export const clothMat = (folds = FOLDS) => CM[folds] ??= K.mat('#ffffff', { finish: 'cloth', rim: 0.04, map: clothTexture(folds), emissive: '#c4a8ff', glow: 0.32 });
export const goldMat = () => GM ??= K.mat('#ffffff', { finish: 'matte', map: goldTexture(), emissive: '#ffffff', glow: 0.2 });

// ---------- cloth
export class ClothSkin {
  constructor(M, parent, { cols, rows, trim = 0.06, half = 0.012, edge = 0.012, sides = true, extra = [], flush = false, folds = FOLDS, names = ['capeCloth', 'capeGold'] }) {
    Object.assign(this, { cols, rows, trim, half, edge, flush, folds }); const nu = this.nu = cols.length - 1, nv = this.nv = rows.length - 1, W = this.W = nu + 1, n = W * (nv + 1);
    this.S = new Float32Array(n); this.T = new Float32Array(n); this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.ready = false;
    const C = [], ci = []; for (let j = 0; j < nv; j++) for (let i = 0; i <= nu; i++) C.push(j * W + i); const cn = C.length, w = W; this.C = C;
    for (let j = 0; j < nv - 1; j++) for (let i = flush ? 1 : 0; i < w - (flush ? 2 : 1); i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; ci.push(a, b, c, b, d, c); ci.push(a + cn, c + cn, b + cn, b + cn, c + cn, d + cn); }
    const g = this.cg = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(cn * 2 * s), s)); g.setIndex(ci);
    // edges: strips of [edge node, inner node] pairs. Front edge, end of the hem band, hem, end of the hem band, other front edge
    const E = [], bi = [], at = (i, j) => j * W + i; this.kind = [];
    const strip = (pairs, kind, wide) => { const o = E.length; for (const q of pairs) { E.push(q); this.kind.push(kind); } for (let p = o; p < E.length - 1; p++) { const a = p * 6, b = a + 6; for (const [e, f, g, h] of [[a + 3, a + 2, b + 3, b + 2], ...(wide ? [[a, a + 1, b, b + 1], [a + 5, a + 4, b + 5, b + 4]] : [])]) bi.push(e, f, g, f, h, g); } };
    const down = rows.map((_, j) => [at(0, j), at(1, j)]), up = rows.map((_, j) => [at(nu, nv - j), at(nu - 1, nv - j)]);
    if (flush) { // one flat band of even width: the front bands run through to the hem, the hem band fits between them, and nothing overlaps at the corners
      const hem = cols.map((_, i) => [at(i, nv), at(i, nv - 1)]);
      strip(down, 'trim', true); strip(hem.slice(0, 2), 'trim', false); strip(hem.slice(1, -1), 'trim', true); strip(hem.slice(-2), 'trim', false); strip(up, 'trim', true);
    } else {
    strip(down.slice(0, nv), 'side', sides); strip(down.slice(nv - 1), 'edge', false); strip(cols.map((_, i) => [at(i, nv), at(i, nv - 1)]), 'edge', true); strip(up.slice(0, 2), 'edge', false); strip(up.slice(1), 'side', sides); }
    this.E = E; const L = this.L = E.length;
    const band = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) band.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(L * 6 * s), s)); band.setIndex(bi);
    this.gg = K.merge([band, ...extra]); this.cloth = M.add(g, clothMat(folds), parent, { name: names[0] }); this.gold = M.add(this.gg, goldMat(), parent, { name: names[1] }); this.cloth.frustumCulled = this.gold.frustumCulled = false;
  }
  fit(at) { // the hem band keeps an even width
    const { cols, rows, nv, W, S, T, trim } = this, a = V3(), b = V3(), D = 0.02;
    for (let j = 0; j <= nv; j++) cols.forEach((s, i) => { let v = rows[j]; if (j === nv - 1) { at(s, 1, a); at(s, 1 - D, b); v = 1 - trim * D / a.distanceTo(b); } S[j * W + i] = s; T[j * W + i] = v; });
    if (this.flush) for (let j = 0; j <= nv; j++) for (const [e, i, g] of [[0, 1, 1], [W - 1, W - 2, -1]]) { const v = T[j * W + i], s = cols[e]; at(s, v, a); at(s + g * D, v, b); S[j * W + i] = s + g * trim * D / a.distanceTo(b); }
    this.uvs(); this.ready = true;
  }
  uvs() {
    const { S, T, C, nv, W, folds } = this, uv = this.cg.attributes.uv, gu = this.gg.attributes.uv, n = C.length;
    C.forEach((o, k) => { const u = (S[o] - folds[0]) / (folds[1] - folds[0]), y = 1 - mix(0.01, 0.99, T[o] / T[(nv - 1) * W]); uv.setXY(k, mix(0.003, 0.497, u), y); uv.setXY(n + k, mix(0.503, 0.997, u), y); });
    this.kind.forEach((k, p) => { for (let q = 0; q < 6; q++) gu.setXY(p * 6 + q, 0.5, midOf(k)); }); uv.needsUpdate = gu.needsUpdate = true;
  }
  update(at, refit = false) {
    if (!this.ready || refit) this.fit(at); const { S, T, P, N, C, E, L, half } = this, a = V3(), b = V3(), c = V3(), d = V3(), h = 0.004, n = S.length;
    for (let o = 0; o < n; o++) { const s = S[o], v = T[o]; at(s, v, a).toArray(P, o * 3); at(s + h, v, b); at(s - h, v, c); b.sub(c); at(s, Math.min(1, v + h), c); at(s, Math.max(0, v - h), d); c.sub(d); b.cross(c).normalize().toArray(N, o * 3); }
    const cp = this.cg.attributes.position, cn = this.cg.attributes.normal, m = C.length;
    C.forEach((o, k) => { for (let q = 0; q < 3; q++) { const p = P[o * 3 + q], nn = N[o * 3 + q]; cp.array[k * 3 + q] = p + nn * half; cp.array[(m + k) * 3 + q] = p - nn * half; cn.array[k * 3 + q] = nn; cn.array[(m + k) * 3 + q] = -nn; } });
    const gp = this.gg.attributes.position, gn = this.gg.attributes.normal;
    for (let p = 0; p < L; p++) {
      const [o, i] = E[p]; a.fromArray(P, o * 3); b.fromArray(P, i * 3); d.copy(a).sub(b).normalize(); c.fromArray(N, o * 3); const y = p * 18, edge = this.edge;
      for (let q = 0; q < 3; q++) {
        const e = a.getComponent(q), f = b.getComponent(q), no = c.getComponent(q), ni = N[i * 3 + q], out = d.getComponent(q), A = gp.array, B = gn.array;
        A[y + q] = A[y + 6 + q] = e + no * edge; A[y + 3 + q] = f + ni * half; A[y + 9 + q] = A[y + 12 + q] = e - no * edge; A[y + 15 + q] = f - ni * half;
        B[y + q] = no; B[y + 3 + q] = ni; B[y + 6 + q] = B[y + 9 + q] = out; B[y + 12 + q] = -no; B[y + 15 + q] = -ni;
      }
    }
    for (const g of [this.cg, this.gg]) { g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.boundingBox = g.boundingSphere = null; }
  }
}

// ---------- collar and clasp: a turned shape whose faces each have a crisp edge. faces: [r0, y0, r1, y1, lean0, lean1], lean bends the normals
const midOf = (k) => 1 - (STRIP[k][0] + STRIP[k][1]) / 256;
export function turned(faces, seg, strip) {
  const P = [], N = [], T = [], I = [];
  for (const [r0, y0, r1, y1, n0, n1] of faces) {
    const o = P.length / 3, flat = [y1 - y0, r0 - r1];
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = Math.sin(a), c = Math.cos(a); for (const [r, y, q] of [[r0, y0, n0], [r1, y1, n1]]) { const [R, Y] = q || flat, m = Math.hypot(R, Y); P.push(s * r, y, c * r); N.push(s * R / m, Y / m, c * R / m); T.push(0.5, midOf(strip)); } }
    for (let i = 0; i < seg; i++) { const a = o + i * 2, b = a + 1, c = a + 2, d = a + 3; if (r0 > 1e-5) I.push(a, c, b); if (r1 > 1e-5) I.push(b, c, d); }
  }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setIndex(I); return g;
}
export const collarGeo = (R = 0.2, seg = 24) => turned([
  [R - 0.03, -0.042, R + 0.012, -0.042], [R + 0.012, -0.042, R + 0.022, -0.03], [R + 0.022, -0.03, R + 0.014, 0.03], [R + 0.014, 0.03, R + 0.002, 0.042], [R + 0.002, 0.042, R - 0.03, 0.042], [R - 0.03, 0.042, R - 0.03, -0.042],
], seg, 'collar');
export const claspGeo = (R = 0.08, seg = 20, dome = 0) => turned(dome
  ? [[0, -0.02, R, -0.02], [R, -0.02, R, 0.006], [R, 0.006, R * 0.9, 0.013], [R * 0.9, 0.013, R * 0.5, 0.013 + dome * 0.75, [0.42, 1], [0.2, 1]], [R * 0.5, 0.013 + dome * 0.75, 0, 0.013 + dome, [0.2, 1], [0, 1]]] // a low dome with a narrow bevel: it sits in the collar
  : [[0, -0.03, R, -0.03], [R, -0.03, R, 0.012], [R, 0.012, R * 0.85, 0.03], [R * 0.85, 0.03, 0, 0.04, [0.15, 1], [0, 1]]], seg, 'gem');

// ---------- the pose: it hangs by its own weight from the collar, round over the shoulders, straight down, then out at the hem. One side is lifted a little
// rows: v, height, radius, half angle (180 would close the front)
const POSE = [
  [0, 1.085, 0.196, 161], [0.06, 1.042, 0.208, 163], [0.13, 0.985, 0.252, 166], [0.24, 0.885, 0.303, 168],
  [0.45, 0.68, 0.334, 169], [0.7, 0.44, 0.372, 168], [0.88, 0.285, 0.42, 167], [1, 0.19, 0.47, 166],
];
export const foldAt = (s) => -Math.cos(TAU * s); // round ridges and round valleys
const OWN = [0.35, 4.65]; // four folds, a ridge down the middle of the back
const drape = (s) => 2 * Math.pow(Math.sin(s * TAU / 2) ** 2, 0.62) - 1.1; // heavier cloth for this one: broad round ridges, narrow valleys
const row = [], SLOPE = POSE.map((r, i) => { const a = POSE[Math.max(0, i - 1)], b = POSE[Math.min(POSE.length - 1, i + 1)]; return r.map((_, k) => (b[k] - a[k]) / (b[0] - a[0])); }); // the rows are unevenly spaced: true slopes keep the shoulder round
function fieldAt(t) {
  const R = POSE, mid = (OWN[0] + OWN[1]) / 2, H = (OWN[1] - OWN[0]) / 2, T = TAU / 2;
  return (s, v, out) => {
    let q = 0; while (q < R.length - 2 && v > R[q + 1][0]) q++;
    const l = R[q + 1][0] - R[q][0], x = (v - R[q][0]) / l, x2 = x * x, x3 = x2 * x;
    for (let k = 1; k < 4; k++) row[k] = (2 * x3 - 3 * x2 + 1) * R[q][k] + (x3 - 2 * x2 + x) * l * SLOPE[q][k] + (3 * x2 - 2 * x3) * R[q + 1][k] + (x3 - x2) * l * SLOPE[q + 1][k];
    const u = (s - mid) / H, a = u * row[3] * Math.PI / 180, f = drape(s), vv = v * v, low = vv * v;
    const lift = sstep(-0.1, 1, u) * low * (1 + 0.12 * Math.sin(T * t));                                   // the wind takes one front corner
    const r = row[2] + f * 0.08 * sstep(0.06, 0.95, v) + 0.09 * lift + vv * 0.012 * Math.sin(T * t - v * 4 + u * 2); // folds, and a slow ripple that runs down to the hem
    const y = row[1] - 0.022 * f * low - 0.085 * Math.cos(a) * vv + 0.13 * lift + 0.0228 * Math.cos(a) * Math.pow(1 - v, 6); // the back hangs lower; the top follows the tilted collar
    const wide = 0.18 * sstep(0, 0.42, v) * mix(1, 0.2, v);                              // shoulders: wider than deep
    return out.set(Math.sin(a) * r * (1 + wide), y, -Math.cos(a) * r * (1 - wide));
  };
}
const COLS = [0.35, 0.37, 0.5, 0.64, 0.78, ...[1, 2, 3].flatMap((k) => [k - 0.1, k, k + 0.1, k + 0.22, k + 0.36, k + 0.5, k + 0.64, k + 0.78]), 3.9, 4, 4.1, 4.22, 4.36, 4.5, 4.63, 4.65]; // closest in the valleys
const ROWS = [0, 0.05, 0.1, 0.155, 0.215, 0.31, 0.47, 0.65, 0.81, 0.95, 1];

function build() {
  const M = new K.Model('pu_cape'), f = M.joint('float');
  const extra = [K.place(collarGeo(0.2, 28), { p: [0, 1.1, 0], r: [0.12, 0, 0] }), K.place(claspGeo(0.062, 24, 0.014), { p: [0, 1.074, 0.207], r: [Math.PI / 2 + 0.12, 0, 0] })];
  M.cape = new ClothSkin(M, f, { cols: COLS, rows: ROWS, trim: 0.036, flush: true, folds: OWN, extra }); M.cape.cloth.receiveShadow = M.cape.gold.receiveShadow = false; /* a cast shadow only stains the lining */ M.cape.update(fieldAt(0)); return M.root;
}
export default {
  id: 'pu_cape', label: 'Gilded Cape', family: 'Powers', old: 'pu_cape',
  blurb: 'A purple cape with wide folds and one narrow gold band round its edge, held by a gold collar and a red clasp.',
  build, anims: ['idle'],
  animate(group, t) { const M = group.userData.model, J = M.rest(); J.float.position.y = 0.06 + 0.04 * Math.sin(TAU / 2 * t); J.float.rotation.y = t * TAU / 4; M.cape.update(fieldAt(t)); },
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect it, same as the old one' }],
  get views() { return [{ label: 'In the field' }, ...wornViews]; }, // read late: the two files import each other
  notes: 'Nodes: joint `float`, meshes `capeCloth` and `capeGold`. The game finds no node of this piece by name. The cloth moves on the CPU (407 points a frame), so each cape has its own geometry; textures and materials are shared. '
    + 'WORN (views 1 to 3, _pu_cape_worn.js, 152 points): `const cape = wearCape(M, pip)` hangs it on the `cape` joint of his spine, in place of PlayerModel this.cape and capeX. After posing him, once a frame, call '
    + 'cape.follow(t, { stand, run, glide, fall }, { heading, pitch }): weights in any mix; heading = the way he faces in the world (turning swings the cloth), pitch = any forward tip of the whole body (flipX). It reads arms, legs and fists from his joints. '
    + 'Lower level: cape.update(t, weights, { yaw, hands, lean, heading, raise, touch }), all optional. Call it with rising t: it keeps a little memory for the swing and starts afresh after a gap over 0.25 s. The run ripple is timed to 13 rad/s, his stride. '
    + 'Hide the two scarf tails while it is worn; the scarf and the shirt button stay. Gliding pose: arms out at 1.72, body tipped 0.86, head back 0.42 (further back, scarf and collar look like a grin from the front).',
};
