// The Fusion Tome: a thick purple book lying open on a plain stone lectern. The left page shows two elements, the right page what they
// make. A violet stone floats over it with one small round stone per element circling it, level with the pages: when a fusion happens they
// run into the big stone, it swells and flashes once, and the book turns to its next pair.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

export const COLORS = { stone: '#9a8fae', leather: '#6a2fb0', gold: '#f2b233', paper: '#fff1cf', gem: '#a94cf2' };
// in the order of the rainbow, so the circle reads as one thing
export const ELEMENTS = [['fire', '#f2452a'], ['earth', '#b8743a'], ['shock', '#ffc61f'], ['light', '#fff0b4'], ['wind', '#6fd69c'], ['ice', '#7fdcf7'], ['water', '#2f80f0'], ['shadow', '#5a3cc4']];

// ---------- colour helpers: every shade is worked out from a main colour
const C3 = (c) => new THREE.Color(c);
const toward = (c, d, k) => '#' + C3(c).lerp(C3(d), k).getHexString();
const dark = (c, k = 0.5, hue = '#2a0a3c') => toward(c, hue, k);
const lite = (c, k = 0.5, hue = '#fff2c8') => toward(c, hue, k);

// ---------- polygon soup: faces are lists of { p, t, c }, normals come from K.crease (big faces win, so narrow bevels stay crisp)
class Soup {
  constructor() { this.P = []; this.T = []; this.C = []; }
  face(pts, uvs, c = 1) { const col = (i) => { const q = Array.isArray(c) && Array.isArray(c[0]) || (Array.isArray(c) && typeof c[0] === 'object') ? c[i] : c; return typeof q === 'number' ? [q, q, q] : q; };
    for (let i = 1; i < pts.length - 1; i++) for (const k of [0, i, i + 1]) { this.P.push(...pts[k]); this.T.push(...(uvs[k] || uvs[0])); this.C.push(...col(k)); } return this; }
  done(deg = 50) { const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(this.P, 3)); g.setAttribute('uv', F(this.T, 2)); g.setAttribute('color', F(this.C, 3)); g.setAttribute('normal', F(new Float32Array(this.P.length), 3)); return K.crease(g, deg); }
}
// stone and leather brightness: shade slides toward violet instead of grey
const sh = (k) => (k < 1 ? [k, k * mix(0.93, 1, k), mix(k, 1, 0.18)] : [k, k, k]);
const boxUV = (p, n) => { const a = n.map(Math.abs); return a[1] >= a[0] && a[1] >= a[2] ? [p[0], p[2]] : a[0] >= a[2] ? [p[2] + 0.13, p[1]] : [p[0], p[1]]; }; // the stone sheet repeats every metre
const normalOf = (q) => { const a = V3(...q[0]), n = V3(...q[1]).sub(a).cross(V3(...q[2]).sub(a)).normalize(); return n.toArray(); };
// polygon with n sides and narrow cut corners, a flat side toward +Z. y may be a function of z, for a slanted top
const gon = (n, r, y, cut = 0.07) => { const o = [], R = r / Math.cos(Math.PI / n), Y = typeof y === 'function' ? y : () => y; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, at = (b) => [Math.sin(b) * R, 0, Math.cos(b) * R], A = at(a - TAU / n), B = at(a), C = at(a + TAU / n), L = (p, q) => { const v = p.map((w, z) => mix(w, q[z], cut)); v[1] = Y(v[2]); return v; }; o.push(L(B, A), L(B, C)); } return o; };
// faceted stone from a profile [[radius, y, brightness], ...]; the brightness runs smoothly from ring to ring
function drum(n, prof) {
  const S = new Soup(), R = prof.map(([r, y]) => gon(n, r, y)), m = n * 2;
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < m; i++) { const k = (i + 1) % m, q = [R[j][i], R[j][k], R[j + 1][k], R[j + 1][i]], N = normalOf(q), e = i % 2 ? 1 : 1.2, [a, b] = [sh(prof[j][2] * e), sh(prof[j + 1][2] * e)]; S.face(q, q.map((p) => boxUV(p, N)), [a, a, b, b]); }
  for (const [ring, d, k] of [[[...R[0]].reverse(), -1, 0.6], [R.at(-1), 1, 0.8]]) S.face(ring, ring.map((p) => boxUV(p, [0, d, 0])), sh(k));
  return S.done(12);
}
// box with narrow cut edges
function cbox(w, h, d, b = 0.015, { edge = 1.2, base = 1, under = 0.8 } = {}) {
  const S = new Soup(), H = [w / 2, h / 2, d / 2], v = (s, ax) => s.map((q, i) => q * (i === ax ? H[i] : H[i] - b)), ax3 = [0, 1, 2];
  const put = (q, n, c) => { if (V3(...normalOf(q)).dot(V3(...n)) < 0) q.reverse(); S.face(q, q.map((p) => boxUV(p, n)), sh(c)); };
  for (const a of ax3) { const u = (a + 1) % 3, w2 = (a + 2) % 3; for (const s of [-1, 1]) { const n = [0, 0, 0]; n[a] = s; put([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [0, 0, 0]; q[a] = s; q[u] = i; q[w2] = j; return v(q, a); }), n, a === 1 && s < 0 ? under : base); }
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const n = [0, 0, 0]; n[u] = s; n[w2] = t; const mk = (k, f) => { const q = [0, 0, 0]; q[a] = k; q[u] = s; q[w2] = t; return v(q, f); }; put([mk(-1, u), mk(1, u), mk(1, w2), mk(-1, w2)], n.map((q, i) => q || (i === a ? 0.001 : 0)), (u === 1 ? s : w2 === 1 ? t : 1) < 0 ? 0.85 : edge); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) put([v([x, y, z], 0), v([x, y, z], 1), v([x, y, z], 2)], [x, y, z], y < 0 ? 0.85 : edge);
  return S;
}
// ---------- painted textures
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
// one stone colour with a few broad, soft strokes, as on the crate's wood
const stoneTex = (c) => once('stone' + c, () => K.paint(128, 128, (g, W) => {
  const r = K.rng(8), D = dark(c, 0.5, '#3a2468'), L = lite(c, 0.5, '#fbeeff'); g.fillStyle = c; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 6; i++) { const x = r() * W, y = (i + r() * 0.6) * W / 6, l = 34 + r() * 34, h = 5 + r() * 4, b = 5 * (r() - 0.5); for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) for (const k of [1, 0.65, 0.35]) K.poly(g, [[x + ox - l, y + oy], [x + ox, y + oy + b - h * k * 2, x + ox + l, y + oy + b], [x + ox, y + oy + b + h * k * 2, x + ox - l, y + oy]], K.hex(i % 2 ? D : L, 0.035)); }
}, { wrap: true }));
// the elements as flat prints: one shape, at most one second tone. Drawn in a box from -1 to 1 with y up
const spin = (g, n, f) => { for (let i = 0; i < n; i++) { g.save(); g.rotate(i * TAU / n); f(i); g.restore(); } };
const ICON = {
  fire: (g, c) => { K.poly(g, [[0.08, 1], [0.7, 0.45, 0.7, -0.2], [0.68, -0.95, 0, -0.95], [-0.68, -0.95, -0.7, -0.25], [-0.7, 0.12, -0.42, 0.42], [-0.36, 0.16, -0.2, 0.1], [-0.2, 0.62, 0.08, 1]], c[0]); K.poly(g, [[0.06, 0.12], [0.36, -0.2, 0.34, -0.48], [0.3, -0.8, 0, -0.8], [-0.3, -0.8, -0.32, -0.5], [-0.28, -0.22, 0.06, 0.12]], c[1]); },
  water: (g, c) => K.poly(g, [[0, 1], [0.7, 0.12, 0.7, -0.26], [0.66, -0.95, 0, -0.95], [-0.66, -0.95, -0.7, -0.26], [-0.7, 0.12, 0, 1]], c[0]),
  ice: (g, c) => spin(g, 6, () => { K.line(g, [[0, 0], [0, 0.88]], c[0], 0.22); K.line(g, [[-0.27, 0.76], [0, 0.48], [0.27, 0.76]], c[0], 0.17); }),
  shock: (g, c) => K.poly(g, [[0.2, 0.95], [-0.58, -0.12], [-0.08, -0.12], [-0.24, -0.92], [0.58, 0.22], [0.08, 0.22]], c[0]),
  wind: (g, c) => { for (const [y, x, r, d] of [[0.28, 0.3, 0.26, 1], [-0.02, 0.5, 0.24, -1]]) { g.beginPath(); g.moveTo(-0.8, y); g.lineTo(x, y); g.arc(x, y + d * r, r, -d * Math.PI / 2, d * Math.PI * 0.75, d < 0); g.strokeStyle = c[0]; g.lineWidth = 0.19; g.stroke(); } },
  earth: (g, c) => { K.poly(g, [[-1, -0.7], [-0.22, 0.75], [0.18, 0.05], [0.42, 0.36], [1, -0.7]], c[0]); K.poly(g, [[-0.22, 0.75], [0.56, -0.7], [1, -0.7], [0.42, 0.36], [0.18, 0.05]], c[1]); },
  light: (g, c) => { K.oval(g, 0, 0, 0.5, 0.5, c[0]); spin(g, 8, () => K.line(g, [[0, 0.72], [0, 0.88]], c[0], 0.22)); },
  shadow: (g, c) => { g.beginPath(); g.arc(-0.05, 0, 0.8, 0.9, TAU - 0.9); g.arc(0.38, 0, 0.64, TAU - 1.35, 1.35, true); g.closePath(); g.fillStyle = c[0]; g.fill(); },
};
const inBox = (g, x, y, s, f, tall = 1) => { g.save(); g.translate(x, y); g.scale(s, -s * tall); g.lineCap = g.lineJoin = 'round'; f(); g.restore(); };
export const drawElement = (g, name, x, y, s, c, tall = 1) => inBox(g, x, y, s, () => ICON[name](g, c), tall);

const PW = 128, PH = 180, TALL = 1.6; // one page in pixels
const FIRE = '#f2552c', AMBER = '#ffbe3a', WATER = '#2f80e8', ICE = '#6fcdf0', EARTH = '#b06a34', CLAY = '#8e4f2a';
// the three openings of the book: the two elements, each [icon, colour, second tone], and the one shape they make
export const SPREADS = [
  { a: ['fire', FIRE, AMBER], b: ['water', WATER], make: (g, gem) => { K.poly(g, [[0, 1.05], [-0.78, 0.1], [0, -1.05], [0.78, 0.1]], gem); K.poly(g, [[0, 1.05], [0.78, 0.1], [0, -1.05]], dark(gem, 0.32, '#3a1090')); } }, // the violet stone
  { a: ['ice', ICE], b: ['water', WATER], make: (g) => { ICON.water(g, [WATER]); g.translate(0, -0.27); g.scale(0.5, 0.5); ICON.ice(g, ['#d6f4ff']); } }, // a frozen drop
  { a: ['earth', EARTH, CLAY], b: ['light', AMBER], make: (g) => { g.save(); g.translate(0.12, 0.28); g.scale(0.8, 0.8); ICON.light(g, [AMBER]); g.restore(); g.translate(0, -0.2); ICON.earth(g, [EARTH, CLAY]); } }, // sunrise behind the hill
];
// the page art. side 0 = left: the two elements; 1 = right: what they make. spread = which opening of the book
export function paintPage(g, side, { paper, gem }, spread = 0) {
  const w = PW, h = PH, L = side === 0, S = SPREADS[spread], q = g.createLinearGradient(L ? w : 0, 0, L ? 0 : w, 0); for (const [t, k] of [[0, 0.5], [0.09, 0.2], [0.24, 0], [1, 0]]) q.addColorStop(t, toward(paper, '#b0703c', k)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  // drawn taller than wide, because the slope of the lectern flattens them for the reader. Each sits in the middle of its half page
  const cx = L ? 59 : 69;
  if (L) for (const [[n, ...c], y] of [[S.a, 47], [S.b, 133]]) drawElement(g, n, cx, y, n === 'light' || n === 'ice' ? 26 : 25, c, TALL);
  else inBox(g, cx, 90, 38, () => S.make(g, gem), TALL);
}
// book sheet, 512 x 360: the six pages (p0 left, p1 right, p2 ...), then leather and page edges
const BW = 512, BH = 360, RECT = { p0: [0, 0, 128, 180], p1: [128, 0, 128, 180], p2: [256, 0, 128, 180], p3: [384, 0, 128, 180], p4: [0, 180, 128, 180], p5: [128, 180, 128, 180], leather: [257, 182, 126, 74], edge: [387, 182, 60, 74] };
const at = (k, u, v) => { const [x, y, w, h] = RECT[k]; return [(x + mix(0.7, w - 0.7, clamp(u, 0, 1))) / BW, 1 - (y + mix(0.7, h - 0.7, clamp(1 - v, 0, 1))) / BH]; };
const bookTex = (c) => once('book' + JSON.stringify(c), () => K.paint(BW, BH, (g) => {
  for (let i = 0; i < 6; i++) { const [x, y] = RECT['p' + i]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, PW, PH); g.clip(); g.lineCap = 'round'; paintPage(g, i % 2, c, i >> 1); g.restore(); }
  g.fillStyle = c.leather; g.fillRect(256, 180, 129, 180);
  const [x, y, w, h] = RECT.edge, d = toward(c.paper, '#c98a4c', 0.55); g.fillStyle = toward(c.paper, '#d89a58', 0.2); g.fillRect(x - 1, y - 1, w + 2, h + 2); for (const k of [0.25, 0.5, 0.75]) { g.fillStyle = K.hex(d, 0.35); g.fillRect(x - 1, y + h * k - 4, w + 2, 8); g.fillStyle = d; g.fillRect(x - 1, y + h * k - 1.5, w + 2, 3.5); }
}));

// ---------- the open book. Lies on y = 0 with its spine on Z, the reader at +Z
export const BOOK = { w: 0.68, d: 0.96, board: 0.05, pw: 0.555, pd: 0.8 };
const TOP = [[0, 0.105], [0.012, 0.128], [0.036, 0.157], [0.072, 0.18], [0.12, 0.194], [0.18, 0.198], [0.25, 0.193], [0.325, 0.181], [0.4, 0.167], [0.48, 0.151], [0.555, 0.136]]; // the page curve
const ARC = TOP.reduce((a, q, i) => { a.push(i ? a[i - 1] + Math.hypot(q[0] - TOP[i - 1][0], q[1] - TOP[i - 1][1]) : 0); return a; }, []);
const NTOP = (() => TOP.map((_, i) => { const a = TOP[Math.max(0, i - 1)], b = TOP[Math.min(TOP.length - 1, i + 1)], x = b[0] - a[0], y = (b[1] - a[1]) * mix(0.25, 1, sstep(0, 0.15, TOP[i][0])), l = Math.hypot(x, y); return [-y / l, x / l]; }))(); // lit as if the gutter were shallower: its steep walls fell into the toon shadow as a line of dark ticks
// remembers which corners carry page art, so another opening of the book can be shown later
const art = (list, P, side, u, v) => { list.push([P.length / 3, side, u, v]); return at('p' + side, u, v); };
function pagesGeo() {
  const P = [], N = [], T = [], I = [], C = [], LEAF = [], B = BOOK.board, z = BOOK.pd / 2, v = (p, n, t, c = 1) => { P.push(...p); N.push(...n); T.push(...t); C.push(c, c, c); return P.length / 3 - 1; };
  const quad = (a, b, c, d, s) => (s > 0 ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c));
  for (const s of [-1, 1]) {
    const k = s < 0 ? 0 : 1, U = (i) => { const u = ARC[i] / ARC.at(-1); return s < 0 ? 1 - u : u; };
    const row = TOP.map((q, i) => [z, -z].map((e) => v([s * q[0], q[1], e], [s * NTOP[i][0], NTOP[i][1], 0], art(LEAF, P, k, U(i), e > 0 ? 0 : 1)))); for (let i = 0; i < TOP.length - 1; i++) quad(row[i][0], row[i + 1][0], row[i + 1][1], row[i][1], s);
    for (const e of [-1, 1]) { const m = TOP.map((q, i) => [v([s * q[0], q[1], e * z], [0, 0, e], at('edge', q[0] / 0.6, 1)), v([s * (i === TOP.length - 1 ? 0.578 : q[0]), B - 0.01, e * z], [0, 0, e], at('edge', q[0] / 0.6, 0), 0.82)]); for (let i = 0; i < TOP.length - 1; i++) quad(m[i][1], m[i + 1][1], m[i + 1][0], m[i][0], s * e); }
    const n = [s * 0.95, 0.3, 0], q = TOP.at(-1), f = [[0.578, B - 0.01, z, 0, 0], [0.578, B - 0.01, -z, 1, 0], [q[0], q[1], -z, 1, 1], [q[0], q[1], z, 0, 1]].map(([x, y, e, a, b]) => v([s * x, y, e], n, at('edge', a, b), b ? 1 : 0.82)); quad(...f, s);
  }
  const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(T, 2)); g.setAttribute('color', F(C, 3)); g.setIndex(I); g.userData.art = LEAF; return g;
}
const remap = (g, k, f) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const [u, v] = f(p.getX(i), p.getY(i), p.getZ(i)); uv.setXY(i, ...at(k, u, v)); } return g; };
// one flat cover under both page blocks (no inner edges that could show through), and the clasp on its right edge
function bookGeos({ clasp = true } = {}) {
  const { w, d, board: b } = BOOK, cover = K.place(remap(cbox(w * 2, b, d, 0.012, { edge: 1.4 }).done(), 'leather', (x, y, z) => [0.5 + x * 0.6, 0.5 + z * 0.9]), { p: [0, b / 2, 0] }), pages = pagesGeo(), from = cover.attributes.position.count;
  return { L: [cover, pages], G: clasp ? K.place(cbox(0.075, 0.075, 0.2, 0.014).done(), { p: [w - 0.012, b / 2 + 0.006, 0] }) : null, art: pages.userData.art.map(([i, ...q]) => [i + from, ...q]) };
}

// ---------- the stones: flat colours, no texture. The big one is cut with six sides, long below and short above
function bigStone(c) {
  const S = new Soup(), R = 0.2, H = 0.21, D = -0.27, P = [...Array(6)].map((_, i) => { const a = (i + 0.5) / 6 * TAU; return [Math.sin(a) * R, 0, Math.cos(a) * R]; }), W = P.map(([x, , z]) => [x * 0.42, H, z * 0.42]), pick = (k) => (k > 1 ? C3(c).lerp(C3('#ffffff'), k - 1) : C3(dark(c, 1 - k, '#3a10a0'))).toArray();
  S.face(W, W, pick(1.5)); // table
  P.forEach((a, i) => { const j = (i + 1) % 6, b = P[j]; S.face([a, b, W[j], W[i]], [[0, 0]], pick([1.22, 1, 1.12, 0.94, 1.18, 1.04][i])); S.face([[0, D, 0], b, a], [[0, 0]], pick([0.78, 0.6, 0.72, 0.55, 0.75, 0.64][i])); });
  return S.done(5);
}
function roundStone(c, r) { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, n = g.attributes.normal, v = V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); v.y += 0.45; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } const q = C3(c); return K.tint(g, () => q.toArray()); }
function rigid(g, bone, matrix) { const m = g.attributes.position.count, si = new Uint16Array(m * 4), sw = new Float32Array(m * 4); for (let k = 0; k < m; k++) { si[k * 4] = bone; sw[k * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g.applyMatrix4(matrix); }

// ---------- the lectern: an eight-sided pedestal that opens out to carry a slanted slab with a plain lip. The book is wider than the slab
const SLOPE = 0.43, DESK = [0, 0.88, 0.02], FOOT = 0.45, SLAB = 1.2, THICK = 0.11, under = (z) => DESK[1] - (z - DESK[2]) * Math.tan(SLOPE) - THICK / Math.cos(SLOPE) + 0.02;
function standGeo() {
  const tilt = (g, p) => K.place(K.place(g, { p }), { p: DESK, r: [SLOPE, 0, 0] });
  // no face of the pedestal leans down into the toon shadow: a single dark wedge under the slab looked like a stain
  const even = (g) => { const n = g.attributes.normal, v = V3(); for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i); if (v.y > -0.9) { v.y = Math.max(v.y, 0.6); v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } } return g; };
  return K.merge([
    even(drum(8, [[FOOT, 0, 0.8], [FOOT, 0.1, 1], [FOOT - 0.025, 0.125, 1.12], [0.25, 0.185, 0.96], [0.2, 0.47, 1.06], [0.35, under, 0.86]])),
    tilt(cbox(SLAB, THICK, 0.98, 0.018).done(), [0, -THICK / 2, 0.02]),
    tilt(cbox(SLAB, 0.2, 0.1, 0.02).done(), [0, -THICK + 0.1, 0.535])]);
}

// ---------- a page that turns: k 0 = lying on the right, 1 = lying on the left. It follows the page curve at both ends.
// The free edge leads as it lifts and trails as it lands, so the sheet opens from its outer edge and never arches up off the spine. Both faces are lit from above, like thin paper
const TH = ARC.map((_, i) => { const a = TOP[Math.max(0, i - 1)], b = TOP[i || 1]; return Math.atan2(b[1] - a[1], b[0] - a[0]); });
function leafGeo() {
  const n = TOP.length, g = new THREE.BufferGeometry(), I = [], T = [], A = [], z = BOOK.pd / 2; for (const s of [0, 1]) for (let i = 0; i < n; i++) for (const e of [0, 1]) { const u = ARC[i] / ARC[n - 1]; T.push(0, 0); A.push([T.length / 2 - 1, s ? 0 : 1, s ? 1 - u : u, e]); }
  for (let i = 0; i < n - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3, o = n * 2; I.push(a, c, d, a, d, b, o + a, o + d, o + c, o + a, o + b, o + d); }
  const F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(new Float32Array(n * 12), 3)); g.setAttribute('normal', F(new Float32Array(n * 12), 3)); g.setAttribute('uv', F(T, 2)); g.setAttribute('color', F(new Float32Array(n * 12).fill(1), 3)); g.setIndex(I); g.userData.z = z; g.userData.art = A; g.boundingSphere = new THREE.Sphere(V3(0, 0.2, 0), 0.9); return g;
}
const show = (g, list, page) => { const uv = g.attributes.uv; for (const [i, side, u, v] of list) uv.setXY(i, ...at('p' + page(side), u, v)); uv.needsUpdate = true; };
// `spread` is the opening it turns away from; at k = 1 the next one lies open. The stones rise a little to let the page pass
export function turnPage(M, k, spread = 0) {
  const n3 = SPREADS.length, m = M.leaf, on = k > 0.001 && k < 0.999, a = ((spread % n3) + n3) % n3, b = (a + 1) % n3, [l, r] = on ? [a, b] : k < 0.5 ? [a, a] : [b, b], key = l * 9 + r; m.visible = on;
  if (M.opening !== key) { M.opening = key; show(M.tome.geometry, M.tome.geometry.userData.art, (side) => (side ? r * 2 + 1 : l * 2)); if (on) show(m.geometry, m.geometry.userData.art, (side) => (side ? a * 2 + 1 : b * 2)); } // the front of the leaf is the old right page, its back the new left page
  if (M.J.lift) M.J.lift.position.y = on ? 0.33 * sstep(0, 0.26, k) * (1 - sstep(0.6, 1, k)) : 0;
  if (!on) return;
  const p = m.geometry.attributes.position, N = m.geometry.attributes.normal, n = TOP.length, z = m.geometry.userData.z, e = sstep(0, 1, k), bend = 0.75 * Math.sin(k * TAU) - 0.3 * Math.sin(k * Math.PI) ** 2, air = 0.8 * Math.sin(k * Math.PI); let x = 0, y = TOP[0][1] + 0.006;
  for (let i = 0; i < n; i++) {
    const s = ARC[i] / ARC[n - 1], th = clamp(mix(TH[i], Math.PI - TH[i], e) + bend * s, TH[i], Math.PI - TH[i]); if (i) { const l = ARC[i] - ARC[i - 1]; x += Math.cos(th) * l; y += Math.sin(th) * l; }
    const nx = -Math.sin(th), ny = Math.cos(th), o = 0.003 * Math.sin(k * Math.PI) + 0.001; for (const sd of [0, 1]) for (const q of [0, 1]) { const j = (sd * n + i) * 2 + q, f = sd ? -1 : 1; p.setXYZ(j, x + nx * o * f, y + ny * o * f, q ? -z : z); N.setXYZ(j, nx * f, Math.abs(ny) + air, 0); }
  }
  p.needsUpdate = N.needsUpdate = true;
}
// ---------- building
const MATTE = { finish: 'matte', vertexColors: true, rim: 0.04, spec: 0.03 };
// a buried face seen edge-on is thinner than a pixel, and its depth there is so steep that single samples came out in front of the pages:
// dark ticks that flickered. The offset moves each face back by its own steepness, so those stay buried.
// Only a little: a full step pushed the steep gutter behind the cover and brought the ticks back from other sides
const steady = (m) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 0.3, polygonOffsetUnits: 0 });
const bookMat = (c) => once('mb' + JSON.stringify(c), () => steady(K.mat('#ffffff', { ...MATTE, map: bookTex(c), emissive: '#ffdca8', glow: 0.06 })));
// puts the open book (and its turning page) under a joint: lies on y = 0, reader at +Z. For reuse: addOpenBook(M, 'hand', { colors })
export function addOpenBook(M, joint, { colors = {}, clasp = true, leaf = true } = {}) {
  const c = { ...COLORS, ...colors }, { L, G, art: list } = bookGeos({ clasp });
  M.tome = M.add(K.merge(L), bookMat(c), joint, { name: 'tome' }); M.tome.geometry.userData.art = list; if (G) M.add(G, K.mat(c.gold, { finish: 'metal', vertexColors: true }), joint, { name: 'clasp' });
  if (leaf) { M.leaf = M.add(leafGeo(), bookMat(c), joint, { name: 'leaf', shadow: false }); turnPage(M, 0); }
}
// the open book on its own
export function openBook(o = {}) { const M = new K.Model('open_book'); M.joint('book'); addOpenBook(M, 'book', o); return M.root; }

const CROWN = [0, 1.58, -0.3], ORBIT = 0.43, DOT = 0.044, RISE = 0.15; // the circle lies level with the pages; the big stone stands upright, its middle a little above the circle
const calm = (c) => toward(c, '#cbbfae', 0.16);
export function build(o = {}) {
  const c = { ...COLORS, ...o.colors }, M = new K.Model('fusion_tome'), list = o.elements || ELEMENTS, n = list.length;
  M.add(standGeo(), once('ms' + c.stone, () => steady(K.mat('#ffffff', { ...MATTE, map: stoneTex(c.stone), emissive: c.stone, glow: 0.1 }))), null, { name: 'stand', receive: false }); // the shadow of the slab broke into streaks on the narrow faces: the shade is in the vertex colours instead
  M.joint('book', null, DESK, [SLOPE, 0, 0]); addOpenBook(M, 'book', { colors: o.colors });
  M.joint('crown', null, CROWN, [SLOPE, 0, 0]); M.joint('lift', 'crown'); M.joint('glyph', 'lift', [0, RISE * Math.cos(SLOPE), -RISE * Math.sin(SLOPE)], [-SLOPE, 0, 0]); M.joint('orbit', 'lift');
  M.orbs = list.map((_, i) => { const a = i / n * TAU; return M.joint('orb' + i, 'orbit', [Math.sin(a) * ORBIT, 0, Math.cos(a) * ORBIT]); });
  M.root.updateMatrixWorld(true);
  M.gemMat = K.mat('#ffffff', { finish: 'satin', vertexColors: true, emissive: '#ffffff', glow: 0.0001, rim: 0, unique: true });
  const stones = M.skin(K.merge([...M.orbs.map((b, i) => rigid(roundStone(calm(list[i][1]), DOT), i, b.matrixWorld)), rigid(bigStone(c.gem), n, M.J.glyph.matrixWorld)]), M.gemMat, [...M.orbs.map((b) => b.name), 'glyph'], { name: 'stones', shadow: false });
  M.gemMat = stones.material; light(M, 0); return M.root; // the kit may swap in its own copy of a material
}

// ---------- motion
export const FUSE = 1.2; // seconds
const HIT_AT = 0.42; // the dots reach the stone; it grows for 0.12 s, swells a little past its size, then sinks back
// call every frame while a fusion plays, after rest(): u = seconds since it happened. Returns how strong the flash is, 0 to 1
export function fuse(M, u) {
  const J = M.J; if (u < 0 || u > FUSE) return 0; const back = sstep(0, 0.16, u), rush = clamp((u - 0.14) / 0.3, 0, 1) ** 2, home = clamp((u - 0.7) / 0.42, 0, 1), pop = home ? 1 + 2.2 * (home - 1) ** 3 + 1.2 * (home - 1) ** 2 : 0, w = u - HIT_AT;
  const r = home > 0 ? pop : (1 + 0.16 * back) * (1 - rush), size = home > 0 ? clamp((home - 0.16) * 2.4, 0.001, 1) : Math.max(0.001, 1 - rush ** 2);
  J.orbit.rotation.y += TAU * (0.1 * back + 0.9 * sstep(0.1, 1.1, u)); M.orbs.forEach((b) => { const q = b.userData.rest.p; b.position.set(q.x * r, RISE * clamp(1 - r, 0, 1), q.z * r); b.scale.setScalar(size); });
  const grow = sstep(0, 0.12, w), over = 0.08 * Math.sin(Math.PI * clamp((w - 0.08) / 0.16, 0, 1)), sink = sstep(0.24, 0.72, w);
  J.glyph.scale.setScalar(1 - 0.1 * sstep(0.1, 0.4, u) * (1 - grow) + (0.34 * grow + over) * (1 - sink));
  return M.burst = sstep(-0.03, 0.03, w) * (1 - sstep(0.07, 0.26, w));
}
// the flash: the stone itself turns white for a moment
function light(M, f) { M.gemMat.emissiveIntensity = f * 0.9; }
export function animate(g, t, { anim = 'idle' } = {}) {
  const M = g.userData.model, J = M.rest(); M.burst = 0; J.orbit.rotation.y = t * 0.6; J.glyph.rotation.y = -t * 0.9; J.crown.position.y += Math.sin(t * 2) * 0.025; let page = 0, spread = 0;
  if (anim === 'fuse') { const u = (t % 2) - 0.2; fuse(M, u); page = clamp((u - 0.62) / 0.75, 0, 1); spread = Math.floor(t / 2); }
  else { page = clamp(((t % 7) - 4) / 1.1, 0, 1); spread = Math.floor(t / 7); }
  turnPage(M, page, spread); light(M, M.burst);
}

// ---------- Pip reads
const READ = [0, 0, 1.0], w0 = V3();
function reading(o) { const g = new THREE.Group(), pip = makePip(), tome = build(o); g.add(tome, pip.root); pip.root.position.set(...READ); pip.root.rotation.y = Math.PI; Object.assign(g.userData, { pip, tome }); pip.pose(0, 'stand', 9); pose(g, 0); return g; }
function pose(g, t) {
  const { pip, tome } = g.userData, J = pip.joints; J.spine.rotation.x += 0.1; J.head.rotation.set(0.2 + Math.sin(t * 2.1) * 0.01, Math.sin(t * 0.8) * 0.12, 0); g.updateMatrixWorld(true);
  for (const [k, s] of [['L', 1], ['R', -1]]) pip.reach(k, w0.set(s * 0.48, 0.1, 0.55).applyMatrix4(tome.userData.model.J.book.matrixWorld)); // mittens on the ledge
}const HIT = [{ type: 'cylinder', size: [FOOT, 0.13], note: 'solid foot, a low step' }, { type: 'cylinder', size: [0.27, 0.7], note: 'solid pedestal' }, { type: 'box', size: [BOOK.w * 2, 0.27, 1.08], pos: [0, 0.765, 0.084], rot: [SLOPE, 0, 0], note: 'solid slab and book, tilted' }];
export default {
  id: 'fusion_tome', label: 'Fusion Tome', family: 'Items', old: 'fusion_tome',
  blurb: 'A thick purple book lying open on a plain stone lectern, with a violet stone floating over it and one small round stone for each element circling round.',
  build, animate, anims: ['idle', 'fuse'], hitbox: HIT,
  views: [{ label: 'On its stand' }, { label: 'Pip reads it', build: reading, anims: ['read'], hitbox: HIT, animate: (g, t, { dt = 1 / 60 } = {}) => { animate(g.userData.tome, t); g.userData.pip.pose(t, 'stand', dt); pose(g, t); } }],
  palette: [{ key: 'leather', label: 'Leather', design: COLORS.leather }, { key: 'stone', label: 'Stone', design: COLORS.stone }, { key: 'paper', label: 'Paper', design: COLORS.paper }, { key: 'gem', label: 'Magic', design: COLORS.gem }, { key: 'gold', label: 'Clasp', design: COLORS.gold }],
  notes: 'Joints `book`, `orbit` and `glyph` keep their names. The book rests on the lectern, so DROP the old lines that set book.position.y and book.rotation.y. The old orbit and glyph lines still work. '
    + 'When a fusion happens call fuse(model, u) each frame after setting orbit.rotation.y, u = seconds since it happened (1.2 s long; keep it away from the old flash scaling); `animate` shows how. turnPage(model, k, spread) turns a page, k 0 to 1; add 1 to spread for every page turned and the three openings follow each other. '
    + 'Colours: opts.colors = { leather, stone, gold, paper, gem }. opts.elements = [[name, colour], ...] sets the small stones, eight by default as in the game now. '
    + 'Walk-through on purpose: the floating stones, which cast no shadow so the pages stay clear. For reuse: openBook(), addOpenBook(M, joint), paintPage(g, side, colors, spread), drawElement(g, name, x, y, size, colors), ELEMENTS.',
};
