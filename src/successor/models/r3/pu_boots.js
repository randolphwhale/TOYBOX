// Zoom Boots. The pickup is one tall red boot, leaning forward as if pushing off: crimson tread with a heel block, white sole that sticks
// out, red leather with a toe cap and a strap up the back, a thick folded yellow cuff with a dark inside, and a raised yellow bolt each side.
//
// The boots on Pip are a separate model in _pu_boots_worn.js. What this file shares with it, and with anything else in the same style:
//   RED, WHITE, YELLOW, SHADE   the three main colours and every shade
//   bootMap()                   the one painted 256 px texture. MAP gives its areas in pixels from the top left, [x, y, w, h]:
//                               upper (across: heel, side, toe, side, heel; up: sole to cuff), sole (same way round; tread, white, ledge),
//                               cuff (up: underside, hem, face, fold, lining), tread (along: heel to toe), bolt (along: tip to top)
//   leatherMat(), trimMat()     leather (upper) and everything else. Two draws for a boot
//   UPPER, ringAt(row, u, out)  the form of the leather: rings from the heel line to the toe line, so a shorter boot can drop the top rows
//   upperGeo(), soleGeo(), cuffGeo(topRow, y), boltGeo(upper, side)   the parts, in metres, sole at y = 0, +Z the toe, +X the outside;
//                               K.mirrorX() makes the left boot. The whole boot is 0.67 long, 0.38 wide and 0.73 high before BIG
// The painted shadow round the bolt and under the cuff is in the `upper` area, so keep BOLT and the cuff height or repaint them.
import * as K from '../kit.js';
import { wornViews } from './_pu_boots_worn.js';
const { V3, THREE, sstep, mix, clamp, TAU } = K;
// ---------- main colours, and every shade made from them
export const RED = '#ee2630', WHITE = '#fff4e0', YELLOW = '#ffc51e';
const C = (h) => new THREE.Color(h), sh = (h, to, k) => '#' + C(h).lerp(C(to), k).getHexString();
export const SHADE = {
  redShine: '#ffb09a', redLight: '#ff6448', redDark: '#b30f33', redDeep: '#6e0a30',
  whiteDark: '#e8cdb4', whiteDeep: '#a9788a',
  yellowLight: '#ffe873', yellowDark: '#f39310', yellowDeep: '#b85410',
};

// ---------- the form. Metres, sole on y = 0, +Z the toe, +X the outside
// angles round the boot: 0 the heel, 0.5 the toe. Closer together where the outline turns
const HALF = [0, 0.05, 0.1, 0.152, 0.175, 0.262, 0.326, 0.366, 0.404, 0.45, 0.5], RIM = [...HALF, ...HALF.slice(1, -1).reverse().map((a) => 1 - a)];
// a ring may lean: it runs from a point on the heel line [z, y] to a point on the toe line [z, y], with a half width at the heel and at the ball
export const UPPER = [
  [-0.268, 0.112, 0.298, 0.122, 0.124, 0.164, 2.6],
  [-0.287, 0.160, 0.330, 0.162, 0.136, 0.180, 2.6],
  [-0.289, 0.200, 0.331, 0.212, 0.138, 0.181, 2.5],
  [-0.284, 0.242, 0.306, 0.261, 0.137, 0.174, 2.4],
  [-0.280, 0.264, 0.278, 0.281, 0.136, 0.167, 2.35],
  [-0.276, 0.286, 0.234, 0.296, 0.135, 0.156, 2.3],
  [-0.268, 0.335, 0.085, 0.322, 0.133, 0.130, 2.2],
  [-0.263, 0.395, 0.030, 0.378, 0.132, 0.124, 2.1],
  [-0.262, 0.480, 0.016, 0.460, 0.134, 0.128, 2.0],
  [-0.273, 0.594, 0.031, 0.628, 0.146, 0.143, 2.0],
];
export function ringAt([zb, yb, zf, yf, wb, wf, e], u, o = 0) {
  const a = u * TAU, s = Math.sin(a), c = -Math.cos(a), r = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e), k = (c * r + 1) / 2;
  const len = (zf - zb) / 2 + o, w = mix(wb, wf, sstep(0.1, 0.75, k)) + o;
  return V3(s * r * w - 0.022 * sstep(0.02, 0.32, mix(zb, zf, k)), mix(yb, yf, k), (zb + zf) / 2 + c * r * len);
}
const SOLE = [0, 0.05, 0.1, 0.152, 0.175, 0.225, 0.262, 0.296, 0.326, 0.347, 0.366, 0.385, 0.404, 0.45, 0.5], SRIM = [...SOLE, ...SOLE.slice(1, -1).reverse().map((a) => 1 - a)]; // the sole sticks out furthest, so it has more sides
const lerpRow = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const VS = (() => { const l = [0]; for (let i = 1; i < UPPER.length; i++) { const a = UPPER[i - 1], b = UPPER[i]; l.push(l[i - 1] + (Math.hypot(a[0] - b[0], a[1] - b[1]) + Math.hypot(a[2] - b[2], a[3] - b[3])) / 2); } return l.map((x) => x / l.at(-1)); })();
const rowAt = (v) => { let i = 0; while (i < VS.length - 2 && v > VS[i + 1]) i++; return [i, (v - VS[i]) / (VS[i + 1] - VS[i])]; };
const upperAt = (u, v) => { const [i, t] = rowAt(v), R = UPPER; return ringAt(R[i].map((_, k) => K.cr((R[i - 1] || R[i])[k], R[i][k], R[i + 1][k], (R[i + 2] || R[i + 1])[k], t)), u); }; // the smooth form, for shading
const meshAt = (u, v) => { const [i, t] = rowAt(v); let k = 0; while (k < RIM.length - 1 && u > (RIM[k + 1] ?? 1)) k++; const a0 = RIM[k], b0 = RIM[k + 1] ?? 1, f = (u - a0) / (b0 - a0), [A, B, C1, D] = [[i, a0], [i, b0 % 1], [i + 1, a0], [i + 1, b0 % 1]].map(([j, w]) => ringAt(UPPER[j], w)); return f > t ? A.clone().addScaledVector(B.clone().sub(A), f).addScaledVector(D.sub(B), t) : A.clone().addScaledVector(C1.clone().sub(A), t).addScaledVector(D.sub(C1), f); }; // the flat facets, so painted seams run true

// rings of points -> skin. rows: [[point, u, v], ...] with one point more than there are sides, so the texture can close
function skin(rows, deg) {
  const P = [], T = [], I = [], n = rows[0].length;
  for (const r of rows) for (const [p, u, v] of r) { P.push(p.x, p.y, p.z); T.push(u, v); }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; I.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  return deg ? K.crease(g, deg) : K.smooth(g);
}
const around = [...RIM, 1];

// ---------- the painted texture, 256 px: leather, sole, cuff with lining, tread, bolt
const PX = 256, uv = (x, y) => [x / PX, 1 - y / PX];
export const MAP = { upper: [0, 0, 256, 124], sole: [0, 126, 256, 34], cuff: [0, 162, 256, 40], tread: [0, 204, 124, 52], bolt: [128, 204, 128, 52] };
const inMap = ([x, y, w, h], u, v) => uv(x + 0.5 + u * (w - 1), y + h - 0.5 - v * (h - 1)); // v up
export const BOLT = [[-0.048, 0.588], [0.060, 0.588], [0.016, 0.432], [0.082, 0.432], [-0.060, 0.156], [-0.022, 0.348], [-0.100, 0.348]]; // [distance round the shaft from its middle, y]
const MID = -0.124, WRAP = 0.136; // the middle of the shaft and its radius
function boltGap(z, y) { let d = 9, inside = false; for (let i = 0, j = BOLT.length - 1; i < BOLT.length; j = i++) { const [ax, ay] = BOLT[j], [bx, by] = BOLT[i], t = clamp(((z - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1); d = Math.min(d, Math.hypot(z - ax - t * (bx - ax), y - ay - t * (by - ay))); if ((ay > y) !== (by > y) && z < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside; } return inside ? -d : d; }
const bump = (x, w) => Math.exp(-((x / w) ** 2));
function paintUpper(g) {
  const [X, Y, W, H] = MAP.upper, im = g.createImageData(W, H), c = C(RED), L = C(SHADE.redLight), D = C(SHADE.redDark), E = C(SHADE.redDeep), G = C(SHADE.redShine), q = C(RED), a = V3(), b = V3();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / (W - 1), v = 1 - j / (H - 1), p = meshAt(u, v), e = 0.006;
    a.copy(upperAt((u + e) % 1, v)).sub(upperAt((u - e + 1) % 1, v)); b.copy(upperAt(u % 1, Math.min(1, v + e))).sub(upperAt(u % 1, Math.max(0, v - e))); const n = b.cross(a).normalize(); if (n.x * p.x < 0 && Math.abs(p.x) > 0.05) n.negate();
    let dark = 0.8 * bump(Math.max(0, p.y - 0.118), 0.075) + 0.9 * bump(Math.min(0, p.y - 0.585), 0.05), deep = 0.55 * bump(Math.max(0, p.y - 0.118), 0.02) + 0.6 * bump(Math.min(0, p.y - 0.575), 0.028), light = 0;
    dark += 0.35 * clamp(-n.y + 0.1, 0, 1);
    light += 0.55 * sstep(0.35, 1, n.y) * sstep(0.02, 0.2, p.z);                       // the top of the toe
    // toe cap: an overlapping piece. Its edge catches light, the vamp beside it lies in shade
    const cap = p.z - (0.148 + 0.35 * (0.25 - p.y)); light += 0.8 * bump(cap - 0.012, 0.008); deep += 0.8 * bump(cap + 0.003, 0.0088); dark += 0.5 * (cap < 0 ? bump(cap, 0.035) : 0);
    // back stay: a strap up the heel
    if (p.z < -0.1) { const s = Math.abs(p.x) - 0.042; light += 0.6 * bump(s + 0.011, 0.007); deep += 0.75 * bump(s - 0.003, 0.007); dark += 0.35 * (s > 0 ? bump(s, 0.03) : 0); }
    if (Math.abs(p.x) > 0.05) { const d = boltGap(WRAP * Math.atan2(p.z - MID, Math.abs(p.x)), p.y - 0.006); dark += 0.6 * bump(Math.max(0, d), 0.028); deep += 0.45 * bump(Math.max(0, d), 0.01); }
    // the soft folds where it bends
    if (p.z > -0.02) for (const y of [0.345, 0.395]) { const f = p.y - y - 0.12 * Math.max(0, 0.05 - p.z), m = sstep(-0.03, 0.03, p.z); dark += 0.55 * m * bump(f, 0.011); light += 0.45 * m * bump(f - 0.02, 0.011); }
    const shine = 0.2 * bump(n.y - 0.80, 0.32) * bump(u - 0.5, 0.11) * sstep(0.15, 0.23, p.z); // only a faint, wide bloom: the sheen that moves is the material's
    q.copy(c).lerp(L, clamp(light, 0, 1)).lerp(G, shine).lerp(D, clamp(dark, 0, 1)).lerp(E, clamp(deep, 0, 0.9)); q.convertLinearToSRGB();
    const k = (j * W + i) * 4; im.data[k] = q.r * 255; im.data[k + 1] = q.g * 255; im.data[k + 2] = q.b * 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, X, Y);
}
const strip = (g, [x, y, w, h], stops) => { const q = g.createLinearGradient(0, y + h, 0, y); for (const [t, c] of stops) q.addColorStop(clamp(t, 0, 1), c); g.fillStyle = q; g.fillRect(x, y - 1, w, h + 2); };
function paintAll(g) {
  g.fillStyle = RED; g.fillRect(0, 0, PX, PX); paintUpper(g);
  const S = SHADE;
  const white = sh(WHITE, S.whiteDark, 0.3);
  strip(g, MAP.sole, [[0, S.redDeep], [0.10, S.redDark], [0.27, S.redDark], [0.29, S.whiteDeep], [0.34, S.whiteDark], [0.54, white], [0.76, white], [0.79, WHITE], [0.85, WHITE], [0.87, white], [0.91, S.whiteDark], [0.955, S.whiteDeep], [1, S.redDeep]]);
  { const [x, y, w, h] = MAP.sole, at = (v) => y + h - v * h; // lugs along the edge of the tread, and one groove round the white
    for (let i = 0; i < 32; i++) { g.fillStyle = S.redDeep; g.fillRect(x + i * 8, at(0.28), 2.5, h * 0.28); }
    g.fillStyle = K.hex(S.whiteDark, 0.9); g.fillRect(x, at(0.77), w, 1.6); g.fillStyle = '#ffffff'; g.fillRect(x, at(0.77) + 1.6, w, 1); }
  strip(g, MAP.cuff, [[0, S.yellowDeep], [0.10, S.yellowDeep], [0.14, S.yellowDark], [0.185, S.yellowLight], [0.215, S.yellowLight], [0.24, YELLOW], [0.47, YELLOW], [0.55, S.yellowLight], [0.61, S.yellowLight], [0.64, YELLOW], [0.66, S.yellowDark], [0.68, S.redDark], [0.74, S.redDeep], [1, '#2e0620']]);
  { const [x, y, w, h] = MAP.cuff, at = (v) => y + h - v * h, n = 32, d = w / n; // the hem: one line of stitches in a pressed groove
    g.fillStyle = K.hex(S.yellowDark, 0.75); g.fillRect(x, at(0.295) - 0.4, w, 2.2);
    g.fillStyle = WHITE; for (let i = 0; i < n; i++) g.fillRect(x + (i + 0.18) * d, at(0.295), d * 0.64, 1.3); }
  { const [x, y, w, h] = MAP.tread; g.fillStyle = S.redDark; g.fillRect(x, y, w, h); g.fillStyle = S.redDeep; for (let i = 0; i < 12; i++) if (i !== 4) g.fillRect(x + 6 + i * 10, y, 4, h); }
  { const [X, Y, W, H] = MAP.bolt, im = g.createImageData(W, H), c = C(YELLOW), L = C(S.yellowLight), D = C(S.yellowDark), q = C(YELLOW);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const y = mix(BY[0], BY[1], i / (W - 1)), z = mix(BZ[1], BZ[0], j / (H - 1)), d = -boltGap(z, y);
      q.copy(c).lerp(L, 0.35 * sstep(0.3, 0.55, y)).lerp(D, 0.55 * sstep(0.36, 0.17, y)).lerp(L, 0.95 * bump(Math.max(0, d), 0.009)).lerp(D, 0.8 * bump(Math.min(0, y - 0.575), 0.02)).convertLinearToSRGB();
      if (j > H - 6 && i < 6) q.copy(c).lerp(D, 0.6).convertLinearToSRGB(); im.data.set([q.r * 255, q.g * 255, q.b * 255, 255], (j * W + i) * 4); }
    g.putImageData(im, X, Y); }
}
let TEX; export const bootMap = () => (TEX ??= K.paint(PX, PX, paintAll));

// ---------- the parts
export const upperGeo = () => skin(UPPER.map((r, j) => around.map((u) => [ringAt(r, u % 1), ...inMap(MAP.upper, u, VS[j])])));
// the sole: a crimson tread with a separate heel block, a white midsole that sticks out, a ledge the leather stands on. The toe springs up
const LINE = [-0.268, 0, 0.298, 0, 0.124, 0.162, 2.6];
const floorAt = (z) => (z < -0.14 ? 0 : mix(0.040, 0, sstep(-0.12, 0.07, z))) + 0.055 * clamp((z - 0.02) / 0.3, 0, 1) ** 2, topAt = (z) => 0.122 - 0.008 * sstep(-0.2, 0, z) + 0.022 * sstep(0.12, 0.33, z);
export function soleGeo() {
  const prof = [[0.020, 0, 0, 0.0], [0.028, 0.030, 0, 0.27], [0.036, 0.034, 0, 0.30], [0.040, 0, -0.026, 0.76], [0.028, 0, 0, 0.86], [-0.021, 0, 0.004, 1]];
  const rows = prof.map(([o, up, dn, v], j) => [...SRIM, 1].map((u) => { const p = ringAt(LINE, u % 1, o), q = ringAt(LINE, u % 1); p.y = j < 3 ? floorAt(q.z) + up : topAt(q.z) + dn; return [p, ...inMap(MAP.sole, u, v)]; }));
  const n = SOLE.length, N = SRIM.length, L = rows[0].map((q) => q[0]), P = [], T = [], I = [];
  for (let i = 0; i < n; i++) for (const p of [L[i], L[(N - i) % N]]) { P.push(p.x, p.y, p.z); T.push(...inMap(MAP.tread, clamp((p.z + 0.32) / 0.66, 0, 1), clamp(p.x / 0.4 + 0.5, 0, 1))); }
  for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); b.setIndex(I);
  return K.merge([skin(rows, 46), K.crease(b, 20)]);
}
// the cuff: folded over, so it has a lower edge, a thick top and a dark inside
export function cuffGeo(R = UPPER.at(-1), y = 0.60) {
  const H0 = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.398, 0.444, 0.5], A = [...H0, ...H0.slice(0, -1).reverse().map((a) => 1 - a)];
  const row = [R[0], 0, R[2], 0, R[4], R[5], 2], mz = (R[0] + R[2]) / 2;
  const prof = [[-0.006, -0.018, 0], [0.036, -0.030, 0.12], [0.048, -0.008, 0.2], [0.044, 0.026, 0.33], [0.037, 0.078, 0.46], [0.030, 0.100, 0.53], [0.013, 0.112, 0.59], [-0.008, 0.108, 0.65], [-0.024, 0.088, 0.70], [-0.036, -0.07, 1]];
  const rows = prof.map(([o, h, v]) => A.map((u, i) => { const p = ringAt(row, u % 1, o); const f = clamp((h + 0.03) / 0.14, 0, 1); p.y = y + h - (p.z - mz) * mix(0.02, 0.17, f) + (u === 0.5 && h < 0.03 && v < 0.4 ? (h < 0 ? 0.058 : 0.046) : 0); return [p, ...inMap(MAP.cuff, u, v)]; }));
  const c = V3(0, y - 0.09, (R[0] + R[2]) / 2); rows.push(rows[0].map((_, i) => [c, ...inMap(MAP.cuff, A[i], 1)])); return skin(rows, 48);
}
// the bolt: a thick piece of yellow leather that runs from under the cuff to the sole, laid round the side of `on`. side: 1 outside, -1 inside
const BZ = [-0.108, 0.108], BY = [0.150, 0.594], boltUV = (z, y) => inMap(MAP.bolt, (y - BY[0]) / (BY[1] - BY[0]), (z - BZ[0]) / (BZ[1] - BZ[0]));
export function boltGeo(on, side, { thick = 0.009 } = {}) {
  const m = new THREE.Mesh(on, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(), N = on.attributes.normal; m.updateMatrixWorld(true);
  const lay = ([z, y]) => { const a = z / WRAP; rc.set(V3(0, y, MID), V3(side * Math.cos(a), 0, Math.sin(a))); const h = rc.intersectObject(m)[0], f = h.face, w = THREE.Triangle.getBarycoord(h.point, ...[f.a, f.b, f.c].map((i) => V3().fromBufferAttribute(on.attributes.position, i)), V3()); return [h.point, V3().addScaledVector(V3().fromBufferAttribute(N, f.a), w.x).addScaledVector(V3().fromBufferAttribute(N, f.b), w.y).addScaledVector(V3().fromBufferAttribute(N, f.c), w.z).normalize()]; };
  const mid = (a, b, t = 0.5) => [mix(a[0], b[0], t), mix(a[1], b[1], t)], [A, B, D, E, F, G, H] = BOLT, AH = mid(A, H, 0.5), BD = mid(B, D, 0.7), GH = mid(G, H), [e1, e2, e3, e4] = [0.18, 0.3, 0.55, 0.82].map((t) => mid(E, F, t)), [g1, g2] = [0.22, 0.75].map((t) => mid(G, F, t)); // extra points where the leather under it turns, so its edge stays parallel to the leather
  const AB = mid(A, B), rim = [A, AB, B, BD, D, E, e1, e2, e3, e4, F, g2, g1, G, GH, H, AH], c1 = mid(D, H, 0.5), M = mid(AH, BD), P = [], NN = [], T = [];
  const put = (q, lift, out, u) => { const [p, n] = lay(q); p.addScaledVector(n, lift > 0 ? lift * mix(0.3, 1, sstep(0.156, 0.27, q[1])) : lift); P.push(p.x, p.y, p.z); const k = out || n; NN.push(k.x, k.y, k.z); T.push(...u); };
  const tri = (l) => { for (const f of side > 0 ? l : [l[0], l[2], l[1]]) f(); };
  for (const t of [[A, AB, M], [A, M, AH], [AB, B, BD], [AB, BD, M], [AH, M, c1], [M, BD, c1], [BD, D, c1], [AH, c1, H], [H, c1, GH], [GH, c1, G], [D, E, e1], [c1, D, e1], [c1, e1, e2], [G, c1, e2], [G, e2, g1], [g1, e2, e3], [g1, e3, g2], [g2, e3, e4], [g2, e4, F]]) tri(t.map((q) => () => put(q, thick, null, boltUV(...q))));
  rim.forEach((q, i) => { const w = rim[(i + 1) % rim.length], n = lay(mid(q, w))[1], e = lay(w)[0].sub(lay(q)[0]).normalize(), o = e.cross(n).multiplyScalar(side).normalize(), v = (z, k) => [k ? 129 / PX : 129 / PX, 1 - (k ? 252 : 254) / PX], f = (r, l, k) => () => put(r, l, o.clone().addScaledVector(lay(r)[1], 2.2).normalize(), v(0, k)); // lit nearly like the face, so the thin edge stays calm
    tri([f(q, -0.01, 0), f(w, -0.01, 0), f(w, thick, 1)]); tri([f(q, -0.01, 0), f(w, thick, 1), f(q, thick, 1)]); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return K.weld(g);
}
let LEATHER, TRIM;
export const leatherMat = () => (LEATHER ??= K.mat('#ffffff', { finish: 'satin', map: bootMap(), spec: 0.055, sharp: 9, env: 0.03, rim: 0.05, emissive: '#6a0840', glow: 0.12, glowMap: false, offset: -4 }));
export const trimMat = () => (TRIM ??= K.mat('#ffffff', { finish: 'matte', map: bootMap(), spec: 0.012, env: 0, rim: 0.03, emissive: '#ff9a50', glow: 0.1 }));

// The boot casts its shadow as if a little thinner, and the cuff no wider than the shaft: no ragged stripes under the cuff or on the ledge
const caster = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `float q = position.y > 0.5 ? 0.74 : 0.9, c = position.y > 0.3 ? ${MID} : 0.02; vec3 transformed = vec3(position.x * q, position.y, c + (position.z - c) * q);`); }; m.customProgramCacheKey = () => 'pu_boots_shadow'; return m; };
let CAST;
// ---------- the pickup
const FLOAT = 0.24, BIG = 1.1, TILT = 0.15; // it leans forward, as if pushing off
function buildPickup() {
  const M = new K.Model('pu_boots'), up = upperGeo(); M.joint('spin', null, [0, FLOAT, 0]);
  const trim = K.merge([soleGeo(), cuffGeo(), boltGeo(up, 1), boltGeo(up, -1)]);
  for (const [g, m, name] of [[up, leatherMat(), 'leather'], [trim, trimMat(), 'trim']]) M.add(g, m, 'spin', { name, s: BIG, p: [0, 0, -0.02], r: [TILT, 0, 0] }).customDepthMaterial = CAST ??= caster();
  return M.bake();
}
function animatePickup(g, t) { const J = g.userData.model.rest(); J.spin.position.y = FLOAT + Math.sin(t * 2.4) * 0.05; J.spin.rotation.y = 0.35 + t * 1.8; }

// ---------- the boots on Pip: a separate model, in its own file
export { wearBoots, keepUp, zoomRun, zoomKick, KICK } from './_pu_boots_worn.js';

export default {
  id: 'pu_boots', label: 'Zoom Boots', family: 'Powers', old: 'pu_boots',
  blurb: 'A tall red boot with a chunky white sole, a thick yellow cuff and a yellow lightning bolt on each side.',
  build: buildPickup, anims: ['idle'], animate: animatePickup,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect sensor, the same as now' }],
  views: [
    { label: 'In the field' },
    ...wornViews(),
  ],
  notes: 'Joint "spin" is the game\'s spin node. There is no "halo" node any more (the lookup already allows for that). '
    + 'Meshes "leather" and "trim" carry a customDepthMaterial (a slightly thinner shadow): keep it when swapping materials or instancing. '
    + 'WORN (_pu_boots_worn.js): wearBoots(pip), before the first pose(), hides the meshes on footL and footR and adds one skinned mesh, "zoomBoots" (2 draws for the pair: leather and trim), on the foot, shin and leg joints plus two small "cuff" bones that move by themselves. mesh.userData.takeOff() undoes it. '
    + 'The soles are 0.0625 m thicker than his own, so wearBoots raises pip.D.hip by LIFT; a game rig that does not read D.hip must raise his hips by the same amount, and leave his hitbox alone. While he is on the ground call keepUp(pip) after each pose (it lifts him if a pitched toe would sink in); not in the air, on a seat or on a mount. '
    + 'Zoom run: zoomRun(pip, w) after pose("run") gives the legs of the running view (each sole lands flat, stays down, rolls over the toe); pip.js\'s own run also works, on tiptoe. '
    + 'Zoom kick, in place of the "fire" particles: one zoomKick() mesh (1 draw) for the scene. At each push-off, only on the ground and only at zoom speed (faster than 9 m/s), put it on the ground just behind that foot, turned the way he runs, leave it there, and call mesh.userData.play(age / KICK, side) each frame until it hides itself.',
};
