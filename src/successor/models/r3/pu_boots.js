// Zoom Boots. The pickup is one tall red boot, leaning forward as if pushing off: crimson tread with a heel block, white sole that sticks
// out, red leather with a toe cap and a strap up the back, a thick folded yellow cuff with a dark inside, and a raised yellow bolt each side.
//
// FOR WHOEVER MAKES THE WORN BOOT (wearBoots() below is still the round 2 one). To make it the same product, use:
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
import { makePip } from '../pip.js';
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
  [-0.276, 0.286, 0.234, 0.294, 0.135, 0.156, 2.3],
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
    const cap = p.z - (0.148 + 0.35 * (0.25 - p.y)); light += 0.8 * bump(cap - 0.012, 0.008); deep += 0.8 * bump(cap + 0.003, 0.0075); dark += 0.5 * (cap < 0 ? bump(cap, 0.035) : 0);
    // back stay: a strap up the heel
    if (p.z < -0.1) { const s = Math.abs(p.x) - 0.042; light += 0.6 * bump(s + 0.011, 0.007); deep += 0.75 * bump(s - 0.003, 0.007); dark += 0.35 * (s > 0 ? bump(s, 0.03) : 0); }
    if (Math.abs(p.x) > 0.05) { const d = boltGap(WRAP * Math.atan2(p.z - MID, Math.abs(p.x)), p.y - 0.006); dark += 0.6 * bump(Math.max(0, d), 0.028); deep += 0.45 * bump(Math.max(0, d), 0.01); }
    // the soft folds where it bends
    if (p.z > -0.02) for (const y of [0.345, 0.395]) { const f = p.y - y - 0.12 * Math.max(0, 0.05 - p.z), m = sstep(-0.03, 0.03, p.z); dark += 0.55 * m * bump(f, 0.011); light += 0.45 * m * bump(f - 0.02, 0.011); }
    const shine = 0.75 * sstep(-0.03, 0.05, 0.12 * Math.sqrt(Math.max(0, 1 - ((u - 0.5) / 0.125) ** 2)) - Math.abs(n.y - 0.74)) * sstep(0.175, 0.2, p.z);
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
  strip(g, MAP.cuff, [[0, S.yellowDeep], [0.10, S.yellowDeep], [0.14, S.yellowDark], [0.2, S.yellowLight], [0.225, S.yellowLight], [0.25, sh(YELLOW, S.yellowDark, 0.55)], [0.36, YELLOW], [0.56, S.yellowLight], [0.60, S.yellowLight], [0.64, YELLOW], [0.66, S.yellowDark], [0.68, S.redDark], [0.74, S.redDeep], [1, '#2e0620']]);
  { const [x, y, w, h] = MAP.tread; g.fillStyle = S.redDark; g.fillRect(x, y, w, h); g.fillStyle = S.redDeep; for (let i = 0; i < 12; i++) if (i !== 4) g.fillRect(x + 6 + i * 10, y, 4, h); }
  { const [X, Y, W, H] = MAP.bolt, im = g.createImageData(W, H), c = C(YELLOW), L = C(S.yellowLight), D = C(S.yellowDark), q = C(YELLOW);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const y = mix(BY[0], BY[1], i / (W - 1)), z = mix(BZ[1], BZ[0], j / (H - 1)), d = -boltGap(z, y);
      q.copy(c).lerp(L, 0.35 * sstep(0.3, 0.55, y)).lerp(D, 0.55 * sstep(0.36, 0.17, y)).lerp(L, 0.95 * bump(Math.max(0, d), 0.009)).lerp(D, 0.8 * bump(Math.min(0, y - 0.575), 0.02)).convertLinearToSRGB();
      if (j > H - 6 && i < 6) q.copy(C(S.yellowDark)).lerp(C(S.yellowDeep), 0.15).convertLinearToSRGB(); im.data.set([q.r * 255, q.g * 255, q.b * 255, 255], (j * W + i) * 4); }
    g.putImageData(im, X, Y); }
}
let TEX; export const bootMap = () => (TEX ??= K.paint(PX, PX, paintAll));

// ---------- the parts
export const upperGeo = () => skin(UPPER.map((r, j) => around.map((u) => [ringAt(r, u % 1), ...inMap(MAP.upper, u, VS[j])])));
// the sole: a crimson tread with a separate heel block, a white midsole that sticks out, a ledge the leather stands on. The toe springs up
const LINE = [-0.268, 0, 0.298, 0, 0.124, 0.162, 2.6];
const floorAt = (z) => (z < -0.14 ? 0 : mix(0.040, 0, sstep(-0.12, 0.07, z))) + 0.055 * clamp((z - 0.02) / 0.3, 0, 1) ** 2, topAt = (z) => 0.122 - 0.008 * sstep(-0.2, 0, z) + 0.022 * sstep(0.12, 0.33, z);
export function soleGeo() {
  const prof = [[0.020, 0, 0, 0.0], [0.028, 0.030, 0, 0.27], [0.036, 0.034, 0, 0.30], [0.040, 0, -0.026, 0.76], [0.028, 0, 0, 0.86], [-0.012, 0, 0.004, 1]];
  const rows = prof.map(([o, up, dn, v], j) => around.map((u) => { const p = ringAt(LINE, u % 1, o), q = ringAt(LINE, u % 1); p.y = j < 3 ? floorAt(q.z) + up : topAt(q.z) + dn; return [p, ...inMap(MAP.sole, u, v)]; }));
  const n = HALF.length, N = RIM.length, L = rows[0].map((q) => q[0]), P = [], T = [], I = [];
  for (let i = 0; i < n; i++) for (const p of [L[i], L[(N - i) % N]]) { P.push(p.x, p.y, p.z); T.push(...inMap(MAP.tread, clamp((p.z + 0.32) / 0.66, 0, 1), clamp(p.x / 0.4 + 0.5, 0, 1))); }
  for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); b.setIndex(I);
  return K.merge([skin(rows, 46), K.crease(b, 20)]);
}
// the cuff: folded over, so it has a lower edge, a thick top and a dark inside
export function cuffGeo(R = UPPER.at(-1), y = 0.60) {
  const A = [0, 0.065, 0.13, 0.195, 0.26, 0.325, 0.385, 0.45, 0.5, 0.55, 0.615, 0.675, 0.74, 0.805, 0.87, 0.935, 1];
  const row = [R[0], 0, R[2], 0, R[4], R[5], 2], mz = (R[0] + R[2]) / 2;
  const prof = [[-0.006, -0.018, 0], [0.036, -0.030, 0.12], [0.048, -0.008, 0.2], [0.034, 0.086, 0.5], [0.020, 0.108, 0.58], [-0.012, 0.108, 0.65], [-0.024, 0.088, 0.70], [-0.036, -0.07, 1]];
  const rows = prof.map(([o, h, v]) => A.map((u, i) => { const p = ringAt(row, u % 1, o); const f = clamp((h + 0.03) / 0.14, 0, 1); p.y = y + h - (p.z - mz) * mix(0.02, 0.17, f) + (u === 0.5 && h < 0 && v < 0.5 ? 0.045 : 0); return [p, ...inMap(MAP.cuff, u, v)]; }));
  const c = V3(0, y - 0.09, (R[0] + R[2]) / 2); rows.push(rows[0].map((_, i) => [c, ...inMap(MAP.cuff, A[i], 1)])); return skin(rows, 48);
}
// the bolt: a thick piece of yellow leather that runs from under the cuff to the sole, laid round the side of `on`. side: 1 outside, -1 inside
const BZ = [-0.108, 0.108], BY = [0.150, 0.594], boltUV = (z, y) => inMap(MAP.bolt, (y - BY[0]) / (BY[1] - BY[0]), (z - BZ[0]) / (BZ[1] - BZ[0]));
export function boltGeo(on, side, { thick = 0.017 } = {}) {
  const m = new THREE.Mesh(on, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(), N = on.attributes.normal; m.updateMatrixWorld(true);
  const lay = ([z, y]) => { const a = z / WRAP; rc.set(V3(0, y, MID), V3(side * Math.cos(a), 0, Math.sin(a))); const h = rc.intersectObject(m)[0], f = h.face, w = THREE.Triangle.getBarycoord(h.point, ...[f.a, f.b, f.c].map((i) => V3().fromBufferAttribute(on.attributes.position, i)), V3()); return [h.point, V3().addScaledVector(V3().fromBufferAttribute(N, f.a), w.x).addScaledVector(V3().fromBufferAttribute(N, f.b), w.y).addScaledVector(V3().fromBufferAttribute(N, f.c), w.z).normalize()]; };
  const mid = (a, b, t = 0.5) => [mix(a[0], b[0], t), mix(a[1], b[1], t)], [A, B, D, E, F, G, H] = BOLT, BD = mid(B, D), AH = mid(A, H, 0.4), EF = mid(E, F, 0.36), EF2 = mid(E, F, 0.68), GF = mid(G, F, 0.4);
  const rim = [A, B, BD, D, E, EF, EF2, F, GF, G, H, AH], c1 = mid(D, H, 0.5), P = [], NN = [], T = [];
  const put = (q, lift, out, u) => { const [p, n] = lay(q); p.addScaledVector(n, lift); P.push(p.x, p.y, p.z); const k = out || n; NN.push(k.x, k.y, k.z); T.push(...u); };
  const tri = (l) => { for (const f of side > 0 ? l : [l[0], l[2], l[1]]) f(); };
  for (const t of [[A, B, BD], [A, BD, AH], [AH, BD, c1], [BD, D, c1], [AH, c1, H], [H, c1, G], [G, c1, EF], [c1, D, EF], [D, E, EF], [G, EF, GF], [GF, EF, EF2], [GF, EF2, F]]) tri(t.map((q) => () => put(q, thick, null, boltUV(...q))));
  rim.forEach((q, i) => { const w = rim[(i + 1) % rim.length], n = lay(mid(q, w))[1], e = lay(w)[0].sub(lay(q)[0]).normalize(), o = e.cross(n).multiplyScalar(side).normalize(), v = (z, k) => [k ? 129 / PX : 129 / PX, 1 - (k ? 252 : 254) / PX], f = (r, l, k) => () => put(r, l, o, v(0, k)); tri([f(q, -0.01, 0), f(w, -0.01, 0), f(w, thick, 1)]); tri([f(q, -0.01, 0), f(w, thick, 1), f(q, thick, 1)]); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return K.weld(g);
}
let LEATHER, TRIM;
export const leatherMat = () => (LEATHER ??= K.mat('#ffffff', { finish: 'satin', map: bootMap(), spec: 0.05, sharp: 18, env: 0.05, rim: 0.05, emissive: '#6a0840', glow: 0.12, glowMap: false, offset: -4 }));
export const trimMat = () => (TRIM ??= K.mat('#ffffff', { finish: 'matte', map: bootMap(), spec: 0.04, emissive: '#ffc0a0', glow: 0.07 }));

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

// ---------- the boot Pip wears for now (round 2)
const W2 = '#fff6e4', Y2 = '#ffc928', INSIDE = '#8c1c30', SEG = 12, GROUND = -0.115;

// one small painted map: red leather with the bolt in the middle; the corner is plain white for the parts coloured by vertex
let tex; const map = () => (tex ??= K.paint(128, 128, (g, w) => {
  g.fillStyle = '#ec3038'; g.fillRect(0, 0, w, w);
  K.blob(g, 50, 40, 70, '#ff5a4c', 0.28); K.blob(g, 60, 124, 60, '#b4152c', 0.3);
  const B = [[0.12, 1], [0.66, 1], [0.3, 0.22], [0.74, 0.22], [-0.5, -1], [-0.1, -0.12], [-0.62, -0.12]].map(([x, y]) => [64 + x * 32, 64 - y * 40]);
  g.lineJoin = 'round'; K.poly(g, B, '#ffcf2e'); g.strokeStyle = '#ffcf2e'; g.lineWidth = 5; g.stroke();
  g.fillStyle = '#ffffff'; g.fillRect(104, 0, 24, 24);
}));

// rows: y, heel, toe, inner half width, outer half width, squareness
const at = ([y, z0, z1, wi, wo, e], u) => {
  const a = u * TAU, s = Math.sin(a), c = -Math.cos(a), r = Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), -1 / e);
  return V3(s * r * (s > 0 ? wo : wi), y + 0.014 * sstep(0.1, 0.26, z1 > 0.2 ? c * z1 : 0), (z0 + z1) / 2 + c * r * (z1 - z0) / 2);
};
const SOLE = [[GROUND, -0.139, 0.248, 0.11, 0.142, 2.5], [-0.076, -0.156, 0.272, 0.123, 0.158, 2.4], [-0.028, -0.126, 0.23, 0.102, 0.129, 2.4]];
const FOOT = [[-0.045, -0.132, 0.24, 0.107, 0.135, 2.35], [0.016, -0.136, 0.234, 0.111, 0.139, 2.2], [0.064, -0.126, 0.176, 0.106, 0.124, 2.1]];
// the inside of the pickup: a dark cone that faces inward, from the rim down to one point
function cone(rim) {
  const p = [0, 0, 0], idx = [], g = new THREE.BufferGeometry(); for (let i = 0; i < SEG; i++) { p.push(...at(rim, i / SEG).toArray()); idx.push(0, i + 1, (i + 1) % SEG + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return g.attributes.normal.getY(0) < 0 ? (K.flip(g).computeVertexNormals(), g) : g;
}
// tall: the pickup, with a long leg and an open top. Otherwise the worn boot, closed against his leg
function boot(tall) {
  const top = tall ? 0.215 : 0.09, r = tall ? 0.118 : 0.112, h = tall ? 0.04 : 0.036, cx = tall ? 0 : 0.01, parts = [];
  const skin = (T, o) => K.skinGrid(SEG, T.length - 1, (u, v) => at(T[Math.round(v * (T.length - 1))], u), o);
  const plain = (g, hex, fn = () => 1) => { const c = new THREE.Color(hex), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.92, 0.92); parts.push(K.tint(g, (...q) => { const k = fn(...q); return [c.r * mix(1, k, 0.7), c.g * k, c.b * k]; })); };
  const ring = (y, q) => [y, -q, q, q - cx, q + cx, 2];
  plain(skin(SOLE, { capA: true }), W2, (x, y) => mix(0.72, 1, sstep(GROUND, -0.085, y)));
  const up = skin([...FOOT.slice(0, 2), tall ? FOOT[2] : [0.054, -0.124, 0.152, 0.106, 0.124, 2.1], ...(tall ? [[0.11, -0.118, 0.124, 0.107, 0.113, 2]] : []), ring(top, r * 0.95)]);
  const [cz, cy, s] = tall ? [-0.004, 0.072, 0.31] : [-0.045, 0.012, 0.18], P = up.attributes.position, uv = up.attributes.uv;
  for (let i = 0; i < P.count; i++) uv.setXY(i, clamp(0.5 + (P.getZ(i) - cz) / s, 0.02, 0.78), clamp(0.5 + (P.getY(i) - cy) / s, 0.02, 0.98));
  parts.push(K.tint(up, (x, y) => mix(0.8, 1, sstep(-0.05, 0, y))));
  const lip = tall ? r * 0.86 : 0.082;
  plain(skin([ring(top - h, r * 0.95), ring(top - h * 0.62, r + 0.02), ring(top + h * 0.55, r + 0.02), ring(top + h, lip)]), Y2, (x, y) => mix(0.88, 1, sstep(top - h, top, y)));
  if (tall) plain(cone(ring(top + h, lip)), INSIDE, (x, y) => mix(0.35, 1, sstep(0, top, y)));
  return K.merge(parts);
}
const bootMat = () => K.mat('#ffffff', { finish: 'satin', spec: 0.09, vertexColors: true, map: map() });

// ---------- worn by Pip: hides his own boots and adds one skinned mesh for the pair. Call before the first pose()
export function wearBoots(pip) {
  const J = pip.rig.J, D = pip.D, bones = [], geo = [];
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    for (const c of J['foot' + k].children) if (c.isMesh) c.visible = false;
    let g = boot(false); if (s < 0) g = K.mirrorX(g); const P = g.attributes.position, si = [], sw = [], b = bones.length; bones.push(J['foot' + k], J['shin' + k]);
    for (let i = 0; i < P.count; i++) { const q = 0.55 * sstep(-0.01, 0.06, P.getY(i)); si.push(b, b + 1, 0, 0); sw.push(1 - q, q, 0, 0); } // the top follows his leg half way
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geo.push(g.translate(s * D.hipX, D.ankle, 0));
  }
  const m = new THREE.SkinnedMesh(K.merge(geo), bootMat()); m.name = 'zoomBoots'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  pip.rig.root.add(m); pip.root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones), m.matrixWorld); return m;
}
// lifts him by whatever a sole would sink into the floor
const LOW = [0, 1].flatMap((j) => Array.from({ length: SEG }, (_, i) => at(SOLE[j], i / SEG))), tmp = V3();
function keepUp(pip) {
  pip.root.position.y = 0; pip.root.updateMatrixWorld(true); let low = 0;
  for (const k of ['L', 'R']) for (const q of LOW) low = Math.min(low, tmp.set(k === 'L' ? -q.x : q.x, q.y, q.z).applyMatrix4(pip.rig.J['foot' + k].matrixWorld).y);
  pip.root.position.y = -low;
}
const RUN = 17;
// one plain soft puff of dust, thrown up behind him at each step, left and right in turn
function puffs(root) {
  const m = new THREE.Mesh(K.merge([[0, 0, 0, 0.19], [0.13, -0.04, -0.09, 0.12]].map(([x, y, z, r]) => new THREE.SphereGeometry(r, 7, 4).translate(x, y, z))), K.mat('#fff4dc', { finish: 'cloth', glow: 0.55, opacity: 0.85 })); m.name = 'puff'; root.add(m);
  return (t) => { const n = t * RUN / Math.PI + 0.35, i = Math.floor(n), a = n - i, k = Math.sin(Math.PI * Math.pow(a * 0.97 + 0.03, 0.55)); m.position.set((i % 2 ? 1 : -1) * 0.16, 0.1 * k + a * 0.06, -0.6 - a * 0.4); m.rotation.y = i * 2; m.scale.set(k, k * 0.85, k).addScalar(0.01); };
}
function buildWorn(run) {
  const pip = makePip(), g = new THREE.Group(); wearBoots(pip); g.add(pip.root); g.userData.pip = pip; if (run) { pip.rig.F.runSpeed = RUN; g.userData.puffs = puffs(g); } return g;
}
const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }];

export default {
  id: 'pu_boots', label: 'Zoom Boots', family: 'Powers', old: 'pu_boots',
  blurb: 'A tall red boot with a chunky white sole, a thick yellow cuff and a yellow lightning bolt on each side.',
  build: buildPickup, anims: ['idle'], animate: animatePickup,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect sensor, the same as now' }],
  views: [
    { label: 'In the field' },
    { label: 'Worn, standing', build: () => buildWorn(false), animate: (g, t, { dt }) => { g.userData.pip.pose(t, 'stand', dt); keepUp(g.userData.pip); }, anims: ['stand'], hitbox: PIP_BOX },
    { label: 'Worn, running', build: () => buildWorn(true), animate: (g, t, { dt }) => { const p = g.userData.pip; p.pose(t, 'run', dt); keepUp(p); g.userData.puffs(t); }, anims: ['run'], hitbox: PIP_BOX },
  ],
  notes: 'Joint "spin" is the game\'s spin node. There is no "halo" node any more (the lookup already allows for that). '
    + 'Meshes "leather" and "trim" carry a customDepthMaterial (a slightly thinner shadow): keep it when swapping materials or instancing. '
    + 'Worn: wearBoots(pip) hides the meshes on footL and footR and adds one skinned mesh, "zoomBoots", on the foot and shin joints. '
    + 'The run view lifts Pip a few centimetres (keepUp) so the thicker soles never sink in; the game needs the same. The puffs replace the "fire" particles: one per step, on the ground, at zoom speed only.',
};
