// Third round: a joiner's bookcase. Panelled sides, a plinth cut into bracket feet, a coved cornice, dark board back. The shelves are let into
// the uprights with big dovetails that show on the front. Every part lies on one painted atlas, so the case is one draw and each shelf of books one more.
// Nodes: `shelf0` (bottom) .. `shelf3` (top) = everything standing on one shelf, to hide when it is taken. opts.fill: 'full' | 'half' | 'empty'.
import { THREE, Model, V3, smooth, ball, lathe, mix, clamp } from '../worldkit.js';
import { WOOD, atlasMat, rgba, grain, timber, boards, seam, innerShade, lay } from './_furniture_paint.js';

// For game code that stands its own books here. y = the top of each shelf board, bottom first; all in metres from the bottom centre of the case.
// Books stand with their backs against z = `back`; `clear` is the free height over a board (the top space is 0.05 lower at the very front).
export const SHELVES = { y: [0.16, 0.53, 0.9, 1.27], clear: 0.33, width: 0.82, back: -0.165, front: 0.165, depth: 0.33, board: 0.04 };
const { y: SY, back: BK, front: FR } = SHELVES, IN = 0.41, OUT = 0.46, TOP = 1.64, Z0 = -0.2; // inside and outside of the uprights, ceiling, back of everything
const DESIGN = { wood: WOOD.frame.base, inside: WOOD.deep.base, books: '#d94f3a', books2: '#1f958b' };

// ------------------------------------------------------------------ colours: every shade keeps its distance from the maker's colour
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
function shift(hex, from, to) {
  if (!to || to === from) return hex; const s = hsl(hex), a = hsl(from), b = hsl(to), l = s.l > a.l ? 1 - (1 - s.l) * (1 - b.l) / (1 - a.l) : s.l * b.l / a.l;
  return '#' + new THREE.Color().setHSL((s.h + b.h - a.h + 2) % 1, clamp(s.s * b.s / Math.max(a.s, 0.05)), clamp(l), THREE.SRGBColorSpace).getHexString();
}
function scheme(c = {}) {
  const w = (o, key) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shift(v, DESIGN[key], c[key])]));
  return { frame: w(WOOD.frame, 'wood'), panel: w(WOOD.panel, 'wood'), deep: w(WOOD.deep, 'inside'), cloth: { red: c.books || DESIGN.books, wine: shift('#a03352', DESIGN.books, c.books), teal: c.books2 || DESIGN.books2, navy: shift('#34599c', DESIGN.books2, c.books2), gold: '#efb23a', cream: '#f8e8bf' } };
}

// ------------------------------------------------------------------ the atlas
const A = 512;
const R = { stile: [2, 0, 22, 300], side: [28, 0, 76, 300], wall: [108, 0, 66, 300], back: [178, 0, 164, 300], rear: [346, 0, 164, 300], shelf: [2, 304, 164, 60], corn: [2, 368, 200, 40], plinth: [2, 412, 200, 36], nose: [2, 452, 200, 14], lid: [2, 470, 200, 40], dark: [170, 304, 30, 30], page: [170, 338, 30, 26], globe: [206, 304, 96, 48], brass: [206, 356, 44, 10], foot: [254, 356, 44, 10], cover: [306, 304, 204, 34], spine: [206, 370, 304, 140] };
const CLOTHS = ['red', 'wine', 'teal', 'navy', 'gold', 'cream'];
// [cloth, decoration]: one painted spine each
const SPINES = [['red', 'label'], ['wine', 'ribs'], ['teal', 'band'], ['navy', 'label'], ['gold', 'rules'], ['cream', 'band'], ['teal', 'vol1'], ['teal', 'vol2'], ['teal', 'vol3'], ['red', 'rules'], ['navy', 'ribs'], ['wine', 'long']];
const SW = 25; // px between spines
const yPx = (y) => 300 * (1 - (y - 0.13) / (TOP - 0.13)); // heights on the tall strips
function paintAtlas(g, K) {
  const { frame, panel, deep } = K, box = (r, c) => { g.fillStyle = c; g.fillRect(...r); }, line = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  box([0, 0, A, A], frame.base);
  { const [x, y, w, h] = R.stile; timber(g, x, y, w, h, { wood: frame, along: 'y', seed: 3, k: 1.4, edge: 0.5 }); line(x, y, w, h, rgba(panel.light, 0.16)); innerShade(g, x, y, w, h, { sides: 't', size: 16, a: 0.5 });
    for (const s of SY.slice(1)) { const c = yPx(s - 0.02); g.fillStyle = rgba(frame.dark, 0.55); g.beginPath(); g.moveTo(x, c - 5); g.lineTo(x + w, c - 11); g.lineTo(x + w, c + 14); g.lineTo(x, c + 9); g.fill(); } }
  { // side: two uprights, three rails, two honey panels
    const [x, y, w, h] = R.side, s = 13, rails = [[0.13, 0.235], [0.855, 0.93], [1.56, TOP]]; timber(g, x, y, w, h, { wood: frame, along: 'y', seed: 5, k: 1.4, edge: 0.4 });
    for (const [a, b] of rails) { const t = yPx(b), q = yPx(a) - t; timber(g, x + s, t, w - 2 * s, q, { wood: frame, seed: 6 + a * 9, k: 1.4, edge: 0.4 }); line(x + s - 1, t, 1.6, q, rgba(frame.dark, 0.75)); line(x + w - s - 0.6, t, 1.6, q, rgba(frame.dark, 0.75)); }
    for (const [a, b] of [[0.235, 0.855], [0.93, 1.56]]) { const r = [x + s, yPx(b), w - 2 * s, yPx(a) - yPx(b)]; boards(g, ...r, { n: 2, wood: panel, seed: 4 + a * 7 }); innerShade(g, ...r, { sides: 'tlr', size: 9, a: 0.5, color: frame.dark }); innerShade(g, ...r, { sides: 't', size: 16, a: 0.35, color: frame.dark }); }
    innerShade(g, x, y, w, h, { sides: 't', size: 14, a: 0.45 });
  }
  // inside: the light falls in from the front, every shelf throws a shadow on what is below it
  const bays = (r, sides) => SY.forEach((y0, i) => { const top = yPx(i < 3 ? SY[i + 1] - 0.04 : TOP), bot = yPx(y0); innerShade(g, r[0], top, r[2], bot - top, { sides: 't', size: 34, a: 0.72, color: deep.dark }); innerShade(g, r[0], top, r[2], bot - top, { sides, size: 14, a: 0.6, color: deep.dark }); });
  timber(g, ...R.wall, { wood: deep, along: 'y', seed: 8, edge: 0 }); { const q = g.createLinearGradient(R.wall[0], 0, R.wall[0] + R.wall[2], 0); q.addColorStop(0, rgba(deep.dark, 0.65)); q.addColorStop(1, rgba(panel.base, 0.3)); g.fillStyle = q; g.fillRect(...R.wall); } bays(R.wall, 'b');
  boards(g, ...R.back, { n: 6, wood: deep, seed: 9 }); bays(R.back, 'blr');
  boards(g, ...R.rear, { n: 5, wood: deep, seed: 12 }); innerShade(g, ...R.rear, { size: 12, a: 0.55, color: deep.dark });
  timber(g, ...R.shelf, { wood: panel, seed: 14, edge: 0 }); innerShade(g, ...R.shelf, { sides: 't', size: 46, a: 0.8, color: deep.dark }); innerShade(g, ...R.shelf, { sides: 'lr', size: 9, a: 0.5, color: deep.dark });
  { // cornice, drawn in the order of its mouldings (CORNICE), v downwards from the lid
    const [x, y, w, h] = R.corn; timber(g, x, y, w, h, { wood: frame, seed: 21, k: 1.6, edge: 0 }); line(x, y, w, h, rgba(panel.light, 0.14));
    line(x, y, w, 3, rgba(frame.light, 0.7)); line(x, y + 3, w, 2, rgba(frame.light, 0.25)); line(x, y + 17, w, 2, rgba(frame.dark, 0.35));
    const q = g.createLinearGradient(0, y + 19, 0, y + 34); q.addColorStop(0, rgba(frame.dark, 0.75)); q.addColorStop(1, rgba(frame.dark, 0.1)); g.fillStyle = q; g.fillRect(x, y + 19, w, 15); line(x, y + 33, w, 2, rgba(frame.light, 0.55)); line(x, y + 38, w, 2, rgba(frame.dark, 0.7)); line(x, y, 1.2, h, rgba(frame.dark, 0.6)); line(x + w - 1.2, y, 1.2, h, rgba(frame.dark, 0.6));
  }
  { const [x, y, w, h] = R.plinth; timber(g, x, y, w, h, { wood: frame, seed: 25, k: 1.5, edge: 0 }); line(x, y, w, h, rgba(panel.light, 0.12)); line(x, y, w, 4, rgba(frame.light, 0.45)); line(x, y + 4, w, 1.5, rgba(frame.dark, 0.35)); innerShade(g, x, y, w, h, { sides: 'b', size: 16, a: 0.5, color: frame.dark }); line(x, y, 1.2, h, rgba(frame.dark, 0.6)); line(x + w - 1.2, y, 1.2, h, rgba(frame.dark, 0.6)); }
  timber(g, ...R.nose, { wood: panel, seed: 31, k: 1.4, edge: 0 }); line(...R.nose, rgba(panel.light, 0.35)); line(R.nose[0], R.nose[1], R.nose[2], 3, rgba(panel.light, 0.8)); line(R.nose[0], R.nose[1] + 11, R.nose[2], 3, rgba(panel.dark, 0.35));
  boards(g, ...R.lid, { n: 3, wood: panel, along: 'x', seed: 33 }); innerShade(g, ...R.lid, { size: 4, a: 0.3, color: frame.dark });
  box(R.dark, deep.dark); box(R.foot, frame.dark); box(R.foot, 'rgba(50,10,24,0.4)'); vPages(g, R.page);
  CLOTHS.forEach((c, i) => { const x = R.cover[0] + i * 34; box([x, R.cover[1], 34, 34], K.cloth[c]); innerShade(g, x, R.cover[1], 34, 34, { size: 5, a: 0.28, color: '#4a1f3a' }); g.lineWidth = 1.3; g.strokeStyle = 'rgba(60,16,44,0.3)'; g.strokeRect(x + 5.5, R.cover[1] + 5.5, 23, 23); g.strokeStyle = 'rgba(255,236,200,0.28)'; g.strokeRect(x + 6.7, R.cover[1] + 6.7, 23, 23); });
  SPINES.forEach(([c, d], i) => spine(g, R.spine[0] + i * SW, R.spine[1], SW, R.spine[3], K.cloth, c, d));
  { const [x, y, w, h] = R.globe; box(R.globe, '#3f9fcb'); g.fillStyle = '#8cc152'; for (const [a, b, c, d, e] of [[14, 15, 10, 8, 0.4], [20, 30, 6, 10, -0.2], [48, 14, 12, 7, -0.3], [54, 25, 7, 9, 0.2], [76, 20, 9, 7, 0.5], [84, 35, 6, 4, 0]]) { g.beginPath(); g.ellipse(x + a, y + b, c, d, e, 0, 7); g.fill(); } line(x, y, w, 5, '#f4efdd'); innerShade(g, x, y, w, h, { sides: 'b', size: 24, a: 0.45, color: '#3b2f78' }); }
  box(R.brass, '#e0a53a'); line(R.brass[0], R.brass[1], 44, 3, '#ffe08a'); line(R.brass[0], R.brass[1] + 7, 44, 3, '#a8662a');
}
function vPages(g, [x, y, w, h]) { g.fillStyle = '#f4e5bd'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(176,122,66,0.4)'; for (let i = 2; i < w; i += 4) g.fillRect(x + i, y, 1.2, h); }
function spine(g, x, y, w, h, C, c, d) {
  const GILT = c === 'cream' || c === 'gold' ? C.wine : '#f3cd6b', b = (a, t, col) => { g.fillStyle = col; g.fillRect(x, y + a * h, w, t * h); }, rule = (a, t = 0.018) => { b(a + t, 0.012, 'rgba(60,20,40,0.35)'); b(a, t, GILT); };
  g.fillStyle = C[c]; g.fillRect(x, y, w, h);
  const label = (a, t, col = C.cream) => { b(a - 0.01, t + 0.02, 'rgba(60,20,40,0.35)'); b(a, t, col); };
  if (d === 'label') { rule(0.08); label(0.17, 0.2); b(0.245, 0.045, C.wine); rule(0.86, 0.03); }
  if (d === 'ribs') for (const a of [0.12, 0.34, 0.62, 0.84]) { b(a, 0.03, 'rgba(255,220,180,0.4)'); b(a + 0.03, 0.022, 'rgba(50,10,40,0.5)'); if (a === 0.12) { b(0.2, 0.1, GILT); } }
  if (d === 'band') { const k = c === 'cream' ? C.teal : C.cream; label(0.6, 0.2, k); b(0.62, 0.012, C.red); b(0.77, 0.012, C.red); rule(0.1); }
  if (d === 'rules') { rule(0.1, 0.05); rule(0.82, 0.05); }
  if (d === 'long') { label(0.18, 0.46); g.fillStyle = C.wine; g.fillRect(x + w / 2 - 1.5, y + 0.24 * h, 3, 0.34 * h); rule(0.86); }
  if (d.startsWith('vol')) { rule(0.1); rule(0.88); label(0.2, 0.16, GILT); g.fillStyle = GILT; for (let i = 0; i < +d[3]; i++) { g.beginPath(); g.ellipse(x + w / 2, y + h * (0.77 - i * 0.095), 2.9, 4.4, 0, 0, 7); g.fill(); } }
  const q = g.createLinearGradient(x, 0, x + w, 0); for (const [t, k] of [[0, 'rgba(50,14,52,0.4)'], [0.25, 'rgba(255,240,210,0.08)'], [0.42, 'rgba(255,240,210,0.26)'], [0.65, 'rgba(255,240,210,0)'], [1, 'rgba(50,14,52,0.42)']]) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(x, y, w, h);
  b(0, 0.012, 'rgba(255,240,210,0.4)'); innerShade(g, x, y, w, h, { sides: 'b', size: 22, a: 0.4, color: '#3a1838' });
}

// ------------------------------------------------------------------ a skin of quads with hand-placed picture coordinates (atlas pixels, y down)
class Skin {
  constructor() { this.p = []; this.t = []; }
  poly(P, T) { for (let i = 1; i < P.length - 1; i++) for (const k of [0, i, i + 1]) { this.p.push(...P[k]); this.t.push(T[k][0] / A, 1 - T[k][1] / A); } return this; } // counter-clockwise from outside
  map(P, f) { return this.poly(P, P.map((v) => f(...v))); }
  geo(cos = 0.85) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); return smooth(g, cos); }
}
const flip = (P, s) => (s > 0 ? P : P.slice().reverse()); // mirrored parts keep facing outwards
const into = ([x, y, w, h], u, v) => [x + 0.5 + clamp(u) * (w - 1), y + 0.5 + clamp(v) * (h - 1)];
const CORNICE = [[1.8, 0.488, 0.188, 0], [1.787, 0.5, 0.2, 3], [1.735, 0.5, 0.2, 17], [1.726, 0.493, 0.194, 19], [1.7, 0.479, 0.183, 27], [1.668, 0.473, 0.177, 33], [1.65, 0.473, 0.177, 36], [1.638, OUT, FR, 40]]; // height, half width, front, atlas row

function carcass() {
  const k = new Skin(), DK = () => into(R.dark, 0.5, 0.5), FT = () => into(R.foot, 0.5, 0.5);
  for (const s of [-1, 1]) {
    const X = (x) => s * x, q = (P, f) => k.map(flip(P, s), f), yb = 0.13, yt = 1.65, c = 0.012;
    const side = (x, y, z) => [into(R.side, (z - Z0) / (FR - Z0), 0)[0], clamp(yPx(y), 0.5, 299.5)], wall = (x, y, z) => [into(R.wall, (z - Z0) / (FR - Z0), 0)[0], clamp(yPx(y), 0.5, 299.5)];
    const zs = [Z0, Z0 + 0.062, FR - 0.062, FR - c], ys = [yb, 0.235, 0.855, 0.93, 1.56, yt], O = (z, y, d = 0) => [X(OUT - d), y, z];
    for (const [a, b] of [[0, 1], [2, 3]]) q([O(zs[b], yb), O(zs[a], yb), O(zs[a], yt), O(zs[b], yt)], side);
    for (const i of [0, 2, 4]) q([O(zs[2], ys[i]), O(zs[1], ys[i]), O(zs[1], ys[i + 1]), O(zs[2], ys[i + 1])], side);
    for (const i of [1, 3]) { const e = 0.008, d = 0.016, a = [O(zs[2], ys[i]), O(zs[1], ys[i]), O(zs[1], ys[i + 1]), O(zs[2], ys[i + 1])], b = [O(zs[2] - e, ys[i] + e, d), O(zs[1] + e, ys[i] + e, d), O(zs[1] + e, ys[i + 1] - e, d), O(zs[2] - e, ys[i + 1] - e, d)]; q(b, side); for (let j = 0; j < 4; j++) { const n = (j + 1) % 4; q([a[j], a[n], b[n], b[j]], side); } }
    const rear = (x, y) => [R.side[0] + 1 + (OUT - Math.abs(x)) / (OUT - IN) * 11, clamp(yPx(y), 0.5, 299.5)]; // the back edge wears the grain of the side's own upright
    const st = (x, y) => [into(R.stile, (Math.abs(x) - IN) / (OUT - IN), 0)[0], clamp(yPx(y), 0.5, 299.5)];
    q([[X(OUT - c), yb, FR], [X(OUT), yb, FR - c], [X(OUT), yt, FR - c], [X(OUT - c), yt, FR]], st); q([[X(IN + 0.006), yb, FR], [X(OUT - c), yb, FR], [X(OUT - c), yt, FR], [X(IN + 0.006), yt, FR]], st); q([[X(IN), yb, FR - 0.006], [X(IN + 0.006), yb, FR], [X(IN + 0.006), yt, FR], [X(IN), yt, FR - 0.006]], st);
    q([[X(IN), yb, BK], [X(IN), yb, FR - 0.006], [X(IN), yt, FR - 0.006], [X(IN), yt, BK]], wall);
    q([[X(OUT), yb, Z0], [X(IN), yb, Z0], [X(IN), yt, Z0], [X(OUT), yt, Z0]], rear); q([[X(IN), yb, Z0], [X(IN), yb, Z0 + 0.014], [X(IN), yt, Z0 + 0.014], [X(IN), yt, Z0]], rear);
  }
  const bk = (r) => (x, y) => [into(r, (x + IN) / (2 * IN), 0)[0], clamp(yPx(y), 0.5, 299.5)];
  k.map([[-IN, 0.13, BK], [IN, 0.13, BK], [IN, 1.65, BK], [-IN, 1.65, BK]], bk(R.back)); k.map([[IN, 0.13, Z0 + 0.014], [-IN, 0.13, Z0 + 0.014], [-IN, 1.65, Z0 + 0.014], [IN, 1.65, Z0 + 0.014]], bk(R.rear));
  // shelves: board, then its lipping with a dovetail at each end, standing a little proud of the uprights
  const sh = (x, y, z) => into(R.shelf, (x + IN) / (2 * IN), (z - BK) / (FR - BK));
  SY.forEach((y, i) => {
    k.map([[-IN, y, FR - (i ? 0 : 0.02)], [IN, y, FR - (i ? 0 : 0.02)], [IN, y, BK], [-IN, y, BK]], sh); if (!i) return;
    k.map([[-IN, y - 0.04, BK], [IN, y - 0.04, BK], [IN, y - 0.04, FR], [-IN, y - 0.04, FR]], DK);
    const m = y - 0.02, a = 0.02, b = 0.043, t = OUT - 0.009, e = 0.005, z = FR + 0.011, L = [[-IN, m - a], [IN, m - a], [t, m - b], [t, m + b], [IN, m + a], [-IN, m + a], [-t, m + b], [-t, m - b]], I = [[-IN, m - a + e], [IN, m - a + e], [t - e, m - b + e * 1.4], [t - e, m + b - e * 1.4], [IN, m + a - e], [-IN, m + a - e], [-t + e, m + b - e * 1.4], [-t + e, m - b + e * 1.4]];
    const nose = (x, yy) => into(R.nose, (x + t) / (2 * t), (m + b - yy) / (2 * b)), F = I.map(([x, yy]) => [x, yy, z]), B = L.map(([x, yy]) => [x, yy, z - e]), D = L.map(([x, yy]) => [x, yy, FR - 0.004]);
    for (const f of [[0, 1, 4, 5], [1, 2, 3, 4], [7, 0, 5, 6]]) k.map(f.map((j) => F[j]), nose);
    for (let j = 0; j < 8; j++) { const n = (j + 1) % 8; k.map([B[j], B[n], F[n], F[j]], nose); k.map([D[j], D[n], B[n], B[j]], nose); }
  });
  { // the shaped board under the cornice, and the ceiling behind it
    const za = FR - 0.012, zb = za - 0.024, f = (x, y) => into(R.corn, x + 0.5, y > 1.6 ? 0.8 : 0.35), xs = [-IN, -IN * 0.8, -IN * 0.72, -IN * 0.4, 0, IN * 0.4, IN * 0.72, IN * 0.8, IN].map((x) => { const u = Math.abs(x) / IN; return [x, u >= 0.8 ? 1.575 : 1.587 + 0.026 * (1 - (u / 0.8) ** 2)]; });
    for (let i = 0; i < 8; i++) { const [a, ya] = xs[i], [b, yb] = xs[i + 1]; k.map([[a, ya, za], [b, yb, za], [b, 1.65, za], [a, 1.65, za]], f); k.map([[a, ya, zb], [b, yb, zb], [b, yb, za], [a, ya, za]], f); }
    k.map([[-IN, TOP, BK], [IN, TOP, BK], [IN, TOP, FR], [-IN, TOP, FR]], DK);
  }
  const loop = (hw, f, y) => [[-hw, y, f], [hw, y, f], [hw, y, Z0], [-hw, y, Z0]];
  for (let j = 0; j < CORNICE.length - 1; j++) { const [y1, w1, f1, v1] = CORNICE[j], [y0, w0, f0, v0] = CORNICE[j + 1], a = loop(w0, f0, y0), b = loop(w1, f1, y1);
    for (let i = 0; i < 4; i++) { const n = (i + 1) % 4, u = (p) => (i % 2 === 0 ? p[0] + 0.5 : (0.2 - p[2])), T = (p, v) => [into(R.corn, u(p), 0)[0], R.corn[1] + clamp(v, 0.5, 39.5)]; k.poly([a[i], a[n], b[n], b[i]], [T(a[i], v0), T(a[n], v0), T(b[n], v1), T(b[i], v1)]); } }
  k.map(loop(0.488, 0.188, 1.8), (x, y, z) => into(R.lid, x + 0.5, (z + 0.2) / 0.39)); k.map(loop(OUT, FR, 1.638).reverse(), DK);
  // plinth: three boards cut into bracket feet; behind the cut it is dark
  const pl = (u, y) => into(R.plinth, u, 1 - y / 0.16), H = 0.142, cut = (w, foot) => { const o = [[0, 0], [foot, 0], [foot + 0.012, 0.02], [foot + 0.035, 0.042], [foot + 0.07, 0.052]]; return [...o, ...o.map(([a, b]) => [w - a, b]).reverse()]; };
  for (const [w, foot, at] of [[1, 0.12, (u, d) => [u - 0.5, 0.2 - d]], [0.4, 0.085, (u, d) => [0.5 - d, 0.2 - u]], [0.4, 0.085, (u, d) => [-0.5 + d, u - 0.2]], [1, 0.12, (u, d) => [0.5 - u, Z0 + d]]]) {
    const P = cut(w, foot), v = (u, y, d = 0) => { const [x, z] = at(u, d); return [x, y, z]; };
    for (let i = 0; i < P.length - 1; i++) { const [a, ya] = P[i], [b, yb] = P[i + 1]; k.poly([v(a, ya), v(b, yb), v(b, H), v(a, H)], [pl(a, ya), pl(b, yb), pl(b, H), pl(a, H)]); k.poly([v(a, ya, 0.035), v(b, yb, 0.035), v(b, yb), v(a, ya)], Array(4).fill(pl(0.5, 0.01))); }
    k.map([v(0.03, 0, 0.034), v(w - 0.03, 0, 0.034), v(w - 0.03, 0.1, 0.034), v(0.03, 0.1, 0.034)], FT);
  }
  k.map(loop(0.47, 0.17, 0.004).map(([x, y, z]) => [x, y, Math.max(z, -0.17)]).reverse(), FT);
  { const a = loop(0.5, 0.2, H), b = loop(0.482, 0.182, 0.16), c = loop(OUT - 0.02, FR - 0.02, 0.16); for (let i = 0; i < 4; i++) { const n = (i + 1) % 4, u = (p) => (i % 2 === 0 ? p[0] + 0.5 : 0.2 - p[2]), T = (p, y) => pl(clamp(u(p)), y); if (i === 2) { b[2][2] = b[3][2] = c[2][2] = c[3][2] = Z0; } k.poly([a[i], a[n], b[n], b[i]], [T(a[i], H), T(a[n], H), T(b[n], 0.158), T(b[i], 0.158)]); if (i !== 2) k.poly([b[i], b[n], c[n], c[i]], [T(b[i], 0.15), T(b[n], 0.15), T(c[n], 0.13), T(c[i], 0.13)]); } }
  return k.geo();
}

// ------------------------------------------------------------------ books
// One book standing on y = 0 from x = 0 to w, round spine at z = 0: cloth boards standing proud of a sunk block of pages.
function book([w, h, d, s], both) {
  const k = new Skin(), b = Math.min(0.016, w * 0.3), t = 0.007, sink = 0.011, zi = -b - 0.006, S = [[0, -b], [w * 0.24, 0], [w * 0.76, 0], [w, -b]], ci = CLOTHS.indexOf(SPINES[s][0]);
  const sp = (x, y) => [R.spine[0] + s * SW + 1 + x / w * (SW - 2), R.spine[1] + 0.5 + (1 - y / h) * 139], cv = (u, v) => [R.cover[0] + ci * 34 + 1 + u * 32, R.cover[1] + 1 + v * 32], c = (P) => k.map(P, (x, y, z) => cv(-z / d, 1 - y / h)), edge = (P) => k.poly(P, P.map(() => cv(0.5, 0.45)));
  for (let i = 0; i < 3; i++) { const [a, za] = S[i], [e, ze] = S[i + 1]; k.map([[a, 0, za], [e, 0, ze], [e, h, ze], [a, h, za]], sp); }
  c([[w, 0, -b], [w, 0, -d], [w, h, -d], [w, h, -b]]); c([[0, 0, -d], [0, 0, -b], [0, h, -b], [0, h, -d]]);
  for (const [y, m] of both ? [[h, 1], [0, -1]] : [[h, 1]]) {
    const F = (P) => flip(P, m), yi = y - m * sink;
    edge(F(S.map(([x, z]) => [x, y, z]))); edge(F([[0, y, -b], [t, y, zi], [t, y, -d], [0, y, -d]])); edge(F([[w, y, -b], [w, y, -d], [w - t, y, -d], [w - t, y, zi]])); edge(F([[0, y, -b], [w, y, -b], [w - t, y, zi], [t, y, zi]]));
    k.map(F([[t, yi, zi], [w - t, yi, zi], [w - t, yi, -d + 0.006], [t, yi, -d + 0.006]]), (x, yy, z) => into(R.page, (x - t) / (w - 2 * t), -z / d));
    edge(F([[t, y, -d], [t, y, zi], [t, yi, zi], [t, yi, -d]])); edge(F([[w - t, y, zi], [w - t, y, -d], [w - t, yi, -d], [w - t, yi, zi]])); 
  }
  return k.geo(0.6);
}
// a row: [width, height, depth, spine, lean?]; a leaning book has its foot on the board and its head on the book before it
const ROWS = [
  { row: [[0.092, 0.3, 0.23, 1], [0.08, 0.275, 0.22, 3], [0.092, 0.3, 0.23, 11], [0.07, 0.25, 0.2, 5], [0.086, 0.29, 0.22, 2], [0.066, 0.24, 0.2, 9], [0.08, 0.27, 0.21, 10], [0.066, 0.26, 0.2, 4, 0.2]] },
  { row: [[0.07, 0.255, 0.2, 9], [0.08, 0.275, 0.21, 2], [0.058, 0.235, 0.19, 4]], pile: [[0.07, 0.28, 0.22, 3, 0, 0], [0.058, 0.255, 0.2, 5, 0.012, 0.05], [0.054, 0.22, 0.18, 0, 0.02, -0.07]] },
  { row: [[0.074, 0.27, 0.21, 6], [0.074, 0.27, 0.21, 7], [0.074, 0.27, 0.21, 8], [0.06, 0.24, 0.2, 5], [0.088, 0.29, 0.22, 0], [0.062, 0.25, 0.2, 11], [0.078, 0.275, 0.21, 10], [0.06, 0.235, 0.19, 4], [0.084, 0.285, 0.22, 3], [0.066, 0.25, 0.2, 9]] },
  { row: [[0.082, 0.27, 0.21, 10], [0.066, 0.245, 0.2, 0], [0.074, 0.26, 0.2, 2, 0.24]], globe: 0.19 },
];
const HALF = [{ row: ROWS[0].row.slice(0, 5) }, { pile: ROWS[1].pile }, { row: ROWS[2].row.slice(0, 6) }, { globe: 0.2 }];

export default {
  id: 'home_f_base_bookcase', label: 'Bookcase', family: 'Furniture', size: [1, 1.8, 0.4],
  build(opts = {}) {
    const c = opts.colors, K = scheme(c), key = c ? '_' + Object.keys(DESIGN).map((n) => c[n] || '').join('_') : '', mat = atlasMat('bookcase' + key, A, A, (g) => paintAtlas(g, K), { rim: 0.08, glow: 0.17 }), m = new Model();
    m.add(carcass(), mat);
    const set = { full: ROWS, half: HALF }[opts.fill ?? 'full'];
    if (set) set.forEach(({ row = [], pile = [], globe }, i) => {
      const n = m.node('shelf' + i, [0, SY[i], 0]), z = 0.105, dim = (x, y, zz) => mix(0.8, 1, clamp(y / 0.14)) * mix(1, 0.7, clamp(-zz / 0.16)); let x = -IN + 0.006, hp = 1;
      for (const b of row) { const [w, h, , , a = 0] = b, foot = a ? x + h * Math.sin(a) : x; m.add(book(b), mat, { in: n, p: [foot, 0, z - ((b[3] * 7) % 4) * 0.006], r: [0, 0, a], shade: dim }); x = (a ? foot + w * Math.cos(a) : x + w) + 0.003; hp = h; }
      let y = 0; for (const [w, h, d, s, dx, yaw] of pile) { m.add(book([w, h, d, s], true), mat, { in: n, p: [0.115 + dx, y + w, z], r: [0, yaw, -Math.PI / 2], shade: (a, b, zz) => 0.94 * mix(1, 0.75, clamp(-zz / 0.2)) }); y += w; }
      if (globe) {
        const g0 = [globe, 0, 0.0], S = [A, A];
        m.add(lay(lathe([[0, 0], [0.062, 0], [0.062, 0.014], [0.016, 0.03], [0.012, 0.055], [0, 0.055]], { seg: 10, fillet: 0 }), R.nose, S), mat, { in: n, p: g0, tone: 0xb07a60 });
        m.add(lay(ball(0.082, 12, 8), R.globe, S), mat, { in: n, p: [globe, 0.142, 0], r: [0, 0.3, -0.4] });
        const k = new Skin(), N = 8, ri = 0.09, ro = 0.102, P = (a, r, zz) => [Math.sin(a) * r, 0.142 - Math.cos(a) * r, zz], T = (P4, v) => k.poly(P4, P4.map((q, j) => into(R.brass, j / 3, v)));
        for (let j = 0; j < N; j++) { const a = -0.4 + j / N * Math.PI, b = -0.4 + (j + 1) / N * Math.PI, e = 0.008; T([P(a, ro, e), P(b, ro, e), P(b, ri, e), P(a, ri, e)], 0.4); T([P(a, ri, -e), P(b, ri, -e), P(b, ro, -e), P(a, ro, -e)], 0.8); T([P(a, ro, -e), P(b, ro, -e), P(b, ro, e), P(a, ro, e)], 0.5); T([P(a, ri, e), P(b, ri, e), P(b, ri, -e), P(a, ri, -e)], 0.1); }
        m.add(k.geo(0.5), mat, { in: n, p: g0 });
      }
    });
    return m.done({ ao: 0 });
  },
  palette: [{ key: 'wood', label: 'Wood', design: DESIGN.wood }, { key: 'inside', label: 'Inside', design: DESIGN.inside }, { key: 'books', label: 'Books', design: DESIGN.books }, { key: 'books2', label: 'More books', design: DESIGN.books2 }],
  variants: [{ label: 'Full', opts: { fill: 'full' } }, { label: 'Half full', opts: { fill: 'half' } }, { label: 'Empty', opts: { fill: 'empty' } }],
  hitbox: [{ type: 'box', size: [1, 0.16, 0.4], pos: [0, 0, 0], note: 'plinth' }, { type: 'box', size: [0.92, 1.5, 0.375], pos: [0, 0.15, -0.0125], note: 'case' }, { type: 'box', size: [1, 0.16, 0.4], pos: [0, 1.64, 0], note: 'cornice, flat on top' }],
  notes: 'A tall wooden bookcase with panelled sides, a dark board back and four shelves. The shelves are locked into the uprights with big dovetails you can see from the front. It holds cloth-bound books, a small pile and a little globe; the things on each shelf can be taken away on their own.',
};
