// The Fusion Tome: a thick leather-bound book lying open on a carved stone lectern. The pages show two elements joining into one. Over it
// hangs a fine gold hoop with one cut stone per element in its claws, turning round a big violet jewel: when a fusion happens the stones
// rush in, merge with it, and the book turns to its next pair of elements.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

export const COLORS = { stone: '#9a8fae', leather: '#6a2fb0', gold: '#f2b233', paper: '#fff1cf', ribbon: '#e23b4e', gem: '#b05cff' };
export const ELEMENTS = [['fire', '#ff4a14'], ['ice', '#86e4ff'], ['water', '#2f8dff'], ['shock', '#ffdf3a'], ['wind', '#7fe0b0'], ['earth', '#b5763d'], ['light', '#fff0a8'], ['shadow', '#5b3bd0']];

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
 // stone faces are laid flat on the plain part of the stone sheet, 160 pixels a metre
const PXM = 160, SHEET = 256, PLAIN = 166;
const boxUV = (p, n) => { const a = n.map(Math.abs), q = a[1] >= a[0] && a[1] >= a[2] ? [p[0], p[2]] : a[0] >= a[2] ? [p[2] + 0.13, p[1]] : [p[0], p[1]]; return [clamp(0.5 + q[0] * PXM / SHEET, 0.004, 0.996), 1 - clamp(PLAIN / 2 - q[1] * PXM, 1, PLAIN - 1) / SHEET]; };
const normalOf = (q) => { const a = V3(...q[0]), n = V3(...q[1]).sub(a).cross(V3(...q[2]).sub(a)).normalize(); return n.toArray(); };
// convex solid from stacked rings of points (each ring anticlockwise seen from above), capped. col(ring, i) = brightness of a band
function stack(rings, { col = () => 1, capCol = [1, 1], caps = [1, 1], uvs = null } = {}) {
  const S = new Soup(), n = rings[0].length;
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, q = [rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]], N = normalOf(q[2].every((v, z) => Math.abs(v - q[1][z]) < 1e-6) ? [q[0], q[1], q[3]] : q); S.face(q, uvs ? uvs(j, i) : q.map((p) => boxUV(p, N)), col(j, i)); }
  if (caps[0]) S.face([...rings[0]].reverse(), [...rings[0]].reverse().map((p) => boxUV(p, [0, -1, 0])), capCol[0]);
  if (caps[1]) S.face(rings.at(-1), rings.at(-1).map((p) => boxUV(p, [0, 1, 0])), capCol[1]);
  return S;
}
// polygon with n sides and cut corners, a flat side toward +Z
const gon = (n, r, y, cut = 0.09) => { const o = [], R = r / Math.cos(Math.PI / n); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, at = (b) => [Math.sin(b) * R, y, Math.cos(b) * R], A = at(a - TAU / n), B = at(a), C = at(a + TAU / n), L = (p, q, k) => p.map((v, z) => mix(v, q[z], k)); o.push(L(B, A, cut), L(B, C, cut)); } return o; };
// turned or cut stone from a profile [[radius, y, brightness], ...]
const drum = (n, prof, cut = 0.09) => stack(prof.map(([r, y]) => gon(n, r, y, cut)), { col: (j, i) => { const k = prof[j][2] ?? 1, m = i % 2 ? 1 : 1.1; return [k * m, k * m * mix(0.96, 1, clamp(k, 0, 1)), k * m]; }, capCol: [0.6, 1] });
// box with narrow cut edges
function cbox(w, h, d, b = 0.015, { edge = 1.2, base = 1, under = 0.8, front = null } = {}) {
  const S = new Soup(), H = [w / 2, h / 2, d / 2], v = (s, ax) => s.map((q, i) => q * (i === ax ? H[i] : H[i] - b)), ax3 = [0, 1, 2];
  const put = (q, n, c) => { if (V3(...normalOf(q)).dot(V3(...n)) < 0) q.reverse(); S.face(q, q.map((p) => (front && n[2] === 1 && !n[0] && !n[1] ? cell(front, p[0] / w + 0.5, p[1] / h + 0.5) : boxUV(p, n))), c); };
  for (const a of ax3) { const u = (a + 1) % 3, w2 = (a + 2) % 3; for (const s of [-1, 1]) { const n = [0, 0, 0]; n[a] = s; put([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [0, 0, 0]; q[a] = s; q[u] = i; q[w2] = j; return v(q, a); }), n, a === 1 && s < 0 ? under : base); }
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const n = [0, 0, 0]; n[u] = s; n[w2] = t; const mk = (k, f) => { const q = [0, 0, 0]; q[a] = k; q[u] = s; q[w2] = t; return v(q, f); }; put([mk(-1, u), mk(1, u), mk(1, w2), mk(-1, w2)], n.map((q, i) => q || (i === a ? 0.001 : 0)), (u === 1 ? s : w2 === 1 ? t : 1) < 0 ? 0.85 : edge); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) put([v([x, y, z], 0), v([x, y, z], 1), v([x, y, z], 2)], [x, y, z], y < 0 ? 0.85 : edge);
  return S;
}
// flat outline [[a, b], ...] pulled along X, with narrow cut edges on both ends
function prism(outline, w, b = 0.015, c = 1, back = null) {
  const n = outline.length, mid = outline.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]), inn = outline.map((q) => { const l = Math.hypot(q[0] - mid[0], q[1] - mid[1]); return [q[0] + (mid[0] - q[0]) * b / l * 1.4, q[1] + (mid[1] - q[1]) * b / l * 1.4]; });
  const S = new Soup(), put = (q, N, k) => { if (V3(...normalOf(q)).dot(V3(...N)) < 0) q.reverse(); const m = normalOf(q), y = outline.map((o) => o[1]), y0 = Math.min(...y), y1 = Math.max(...y); S.face(q, q.map((p) => (back && !N[0] && m[2] < -0.8 ? cell(back, 0.5 - p[0] / w, (p[1] - y0) / (y1 - y0)) : boxUV(p, m))), k); };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = outline[i], B = outline[j], N = [0, (A[1] + B[1]) / 2 - mid[1], (A[0] + B[0]) / 2 - mid[0]]; put([[-w / 2 + b, A[1], A[0]], [w / 2 - b, A[1], A[0]], [w / 2 - b, B[1], B[0]], [-w / 2 + b, B[1], B[0]]], N, c);
    for (const s of [-1, 1]) put([[s * (w / 2 - b), A[1], A[0]], [s * (w / 2 - b), B[1], B[0]], [s * w / 2, inn[j][1], inn[j][0]], [s * w / 2, inn[i][1], inn[i][0]]], [s, N[1], N[2]], c * 1.2); }
  for (const s of [-1, 1]) put(inn.map((q) => [s * w / 2, q[1], q[0]]), [s, 0, 0], c);
  return S;
}

// ---------- painted textures
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
// long lens-shaped brush stroke that fades to a point at both ends
function stroke(g, x0, y0, x1, y1, w, c, a, bend = 0) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l; for (const [k, al] of [[1, 0.4], [0.6, 0.6], [0.3, 0.8]]) K.poly(g, [[x0, y0], [mx + nx * (bend + w * k), my + ny * (bend + w * k), x1, y1], [mx + nx * (bend - w * k), my + ny * (bend - w * k), x0, y0]], K.hex(c, a * al)); }
const LIP = [0, 168, 230, 36], NICHE = [0, 206, 40, 50], BACK = [44, 206, 110, 50]; // painted carving: the front of the ledge, and one side of the pillar
const cell = ([x, y, w, h], u, v) => [(x + mix(0.6, w - 0.6, u)) / SHEET, 1 - (y + mix(h - 0.6, 0.6, v)) / SHEET];
const stoneTex = (c) => once('stone' + c, () => K.paint(SHEET, SHEET, (g, W) => {
  const r = K.rng(5), D = dark(c, 0.6, '#33205e'), L = lite(c, 0.62, '#fbeeff');
  g.fillStyle = c; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 40; i++) K.blob(g, r() * W, r() * W, 20 + r() * 34, i % 2 ? D : L, 0.17);
  // a few chips: angular nicks, dark at the top with a lit lower edge
  for (let [x, y, a, q] of [[30, 30, 8, 0.2], [96, 58, 7, 2.1], [168, 26, 9, 1.1], [222, 74, 7, 0.6], [60, 104, 9, 2.7], [138, 128, 8, 0.1], [204, 140, 7, 1.7], [18, 146, 6, 0.9]]) {
    a *= 1.25; const pts = [[-1, -0.3], [-0.2, -0.55], [0.9, -0.35], [1, 0.1], [0.3, 0.5], [-0.6, 0.4]].map(([u, v], i) => { const k = 0.85 + 0.3 * Math.sin(q * 5 + i * 2.3); return [x + a * u * k, y + a * 0.62 * v * k]; });
    K.poly(g, pts.map(([u, v]) => [u + 0.6, v + 1.5]), K.hex(L, 0.85)); K.poly(g, pts, K.hex(D, 0.6));
  }
  // carving: a groove is dark along its top and left, lit along its bottom and right
  const groove = (path, w = 3) => { for (const [o, col, a] of [[1.6, L, 0.9], [0, D, 0.85]]) { g.save(); g.translate(o * 0.6, o); path(); g.strokeStyle = K.hex(col, a); g.lineWidth = w; g.stroke(); g.restore(); } };
  const [x, y, w, h] = LIP; groove(() => { g.beginPath(); g.roundRect(x + 8, y + 8, w - 16, h - 16, 5); }, 3);
  const [a, b, m, n] = NICHE, arch = (d) => { g.beginPath(); g.moveTo(a + 8 + d, b + n - 6 - d); g.lineTo(a + 8 + d, b + 20); g.quadraticCurveTo(a + 8 + d, b + 6 + d, a + m / 2, b + 6 + d); g.quadraticCurveTo(a + m - 8 - d, b + 6 + d, a + m - 8 - d, b + 20); g.lineTo(a + m - 8 - d, b + n - 6 - d); g.closePath(); };
  const q = g.createLinearGradient(0, b, 0, b + n); q.addColorStop(0, K.hex(D, 0.75)); q.addColorStop(0.6, K.hex(D, 0.35)); q.addColorStop(1, K.hex(D, 0.2)); arch(0); g.fillStyle = q; g.fill(); groove(() => arch(0), 2.4);
  { const [u, v, e, f] = BACK, X = u + e / 2, Z = v + f / 2; groove(() => { g.beginPath(); g.roundRect(u + 7, v + 6, e - 14, f - 12, 4); }, 2.6); groove(() => { g.beginPath(); g.moveTo(X, Z - 13); g.lineTo(X + 12, Z); g.lineTo(X, Z + 13); g.lineTo(X - 12, Z); g.closePath(); }, 2.6); }
}));
// icons, drawn in a box from -1 to 1 with y up
const ICON = {
  fire: (g, c) => { K.poly(g, [[-0.05, 0.95], [0.6, 0.45, 0.62, -0.15], [0.62, -0.85, 0, -0.85], [-0.62, -0.85, -0.62, -0.2], [-0.6, 0.15, -0.34, 0.4], [-0.3, 0.1, -0.16, 0.05], [-0.22, 0.6, -0.05, 0.95]], c[0]); K.poly(g, [[0.04, 0.25], [0.34, -0.1, 0.32, -0.4], [0.28, -0.74, 0, -0.74], [-0.32, -0.74, -0.32, -0.42], [-0.28, -0.15, 0.04, 0.25]], c[1]); },
  water: (g, c) => { K.poly(g, [[0, 0.95], [0.62, 0.1, 0.62, -0.28], [0.6, -0.85, 0, -0.86], [-0.6, -0.85, -0.62, -0.28], [-0.62, 0.1, 0, 0.95]], c[0]); K.poly(g, [[-0.4, -0.2], [-0.42, -0.6, -0.05, -0.66], [-0.22, -0.5, -0.24, -0.2], [-0.3, -0.05, -0.4, -0.2]], c[1]); },
  ice: (g, c) => { for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI / 3); K.line(g, [[0, -0.85], [0, 0.85]], c[0], 0.2); for (const s of [-1, 1]) K.line(g, [[-0.26, s * 0.72], [0, s * 0.44], [0.26, s * 0.72]], c[0], 0.15); g.restore(); } },
  shock: (g, c) => K.poly(g, [[0.2, 0.95], [-0.58, -0.12], [-0.08, -0.12], [-0.24, -0.92], [0.58, 0.22], [0.08, 0.22]], c[0]),
  wind: (g, c) => { for (const [y, x, r, d] of [[0.28, 0.3, 0.26, 1], [-0.02, 0.5, 0.24, -1]]) { g.beginPath(); g.moveTo(-0.8, y); g.lineTo(x, y); g.arc(x, y + d * r, r, -d * Math.PI / 2, d * Math.PI * 0.75, d < 0); g.strokeStyle = c[0]; g.lineWidth = 0.19; g.stroke(); } K.line(g, [[-0.5, -0.38], [0.05, -0.38]], c[0], 0.19); },
  earth: (g, c) => { K.poly(g, [[-0.85, -0.62], [-0.2, 0.7], [0.1, 0.35], [0.3, 0.55], [0.88, -0.62]], c[0]); K.poly(g, [[-0.2, 0.7], [-0.42, 0.22], [-0.18, 0.08], [0.1, 0.35]], c[1]); },
  light: (g, c) => { K.oval(g, 0, 0, 0.42, 0.42, c[0]); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; K.line(g, [[Math.cos(a) * 0.64, Math.sin(a) * 0.64], [Math.cos(a) * 0.86, Math.sin(a) * 0.86]], c[0], 0.2); } },
  shadow: (g, c) => { g.beginPath(); g.arc(-0.05, 0, 0.8, 0.9, TAU - 0.9); g.arc(0.38, 0, 0.64, TAU - 1.35, 1.35, true); g.closePath(); g.fillStyle = c[0]; g.fill(); },
};
export const drawElement = (g, name, x, y, s, c) => { g.save(); g.translate(x, y); g.scale(s, -s); g.lineCap = g.lineJoin = 'round'; ICON[name](g, c); g.restore(); };

const PW = 128, PH = 180; // one page in pixels
// the three openings of the book: the two elements, each [icon, colour, light part], and the colour of what they make (null = the magic colour)
export const SPREADS = [
  { a: ['fire', '#ff5a26', '#ffc83c'], b: ['water', '#2b86f5', '#c4ecff'], make: null },
  { a: ['ice', '#35bdf0', '#c4f4ff'], b: ['water', '#2b62e8', '#b4d8ff'], make: '#22a6ee' },
  { a: ['earth', '#a8622e', '#e2a868'], b: ['light', '#ffab14', '#ffe27a'], make: '#f0921e' },
];
// the page art. side 0 = left: two elements and their streams joining; 1 = right: what they make. spread = which opening of the book
export function paintPage(g, side, { paper, gem, gold, ink = '#7a4a3a' }, spread = 0) {
  const w = PW, h = PH, L = side === 0, S = SPREADS[spread], made = S.make || gem, q = g.createLinearGradient(L ? w : 0, 0, L ? 0 : w, 0); for (const [t, k] of [[0, 0.55], [0.1, 0.24], [0.26, 0], [0.8, 0], [1, 0.12]]) q.addColorStop(t, toward(paper, '#b0703c', k)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const x0 = L ? 12 : 24, x1 = L ? w - 24 : w - 12, cx = (x0 + x1) / 2; g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = K.hex(gold, 0.9); g.lineWidth = 2.5; g.strokeRect(x0, 12, x1 - x0, h - 24);
  const bar = (y, a, b) => K.line(g, [[mix(x0, x1, a), y], [mix(x0, x1, b), y]], K.hex(ink, 0.55), 3.6);
  if (L) { // two comets, one of each element, run together into a small stone
    for (const [s, [, c]] of [[-1, S.a], [1, S.b]]) {
      const gr = g.createLinearGradient(0, 56, 0, 122); gr.addColorStop(0, c); gr.addColorStop(0.35, c); gr.addColorStop(1, made);
      K.poly(g, [[cx + s * 37, 54], [cx + s * 40, 92, cx + s * 16, 108, cx, 122], [cx + s * 2, 100, cx + s * 9, 82, cx + s * 9, 54]], gr);
    }
    K.blob(g, cx, 122, 20, made, 0.5); paintGem(g, cx, 122, 10, made);
    for (const [s, [n, c, k]] of [[-1, S.a], [1, S.b]]) { if (n === 'ice' || n === 'light') K.oval(g, cx + s * 23, 48, 22, 22, paper); else drawElement(g, n, cx + s * 23, 48, 26, [paper, paper]); drawElement(g, n, cx + s * 23, 48, n === 'ice' ? 20 : 22, [c, k]); }
    bar(146, 0.16, 0.84); bar(156, 0.3, 0.7);
  } else {
    K.blob(g, cx, 74, 50, made, 0.5); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; K.line(g, [[cx + Math.cos(a) * 38, 74 + Math.sin(a) * 42], [cx + Math.cos(a) * 45, 74 + Math.sin(a) * 50]], K.hex(gold, 0.95), 4); }
    [paintGem, paintBloom, paintSundial][spread](g, cx, 74, 31, made); bar(136, 0.16, 0.84); bar(146, 0.16, 0.84); bar(156, 0.16, 0.56);
  }
}
// ice and water: a flower of ice seen from above, six cut petals round a drop of water
function paintBloom(g, x, y, s, c) { s *= 0.84;
  const petal = (a, l, w, f) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, -s); const t = l * 0.56; f(l, w, t); g.restore(); }, deep = dark(c, 0.42, '#2a30c8');
  for (let i = 0; i < 6; i++) petal((i + 0.5) * TAU / 6, 0.98, 0.26, (l, w, t) => { K.poly(g, [[0, 0], [-w, t], [0, l], [w, t]], deep); K.poly(g, [[0, 0], [-w, t], [0, l]], dark(c, 0.2, '#2a30c8')); });
  for (let i = 0; i < 6; i++) petal(i * TAU / 6, 1.24, 0.4, (l, w, t) => { const lit = i === 0 || i > 3; K.poly(g, [[0, 0], [-w - 0.05, t], [0, l + 0.08], [w + 0.05, t]], '#ffffff'); K.poly(g, [[0, 0], [-w, t], [0, l]], lit ? lite(c, 0.7, '#e4fcff') : c); K.poly(g, [[0, 0], [0, l], [w, t]], lit ? lite(c, 0.12) : dark(c, 0.26, '#2a30c8')); K.poly(g, [[-w, t], [0, l], [w, t], [0, t * 1.22]], K.hex('#ffffff', lit ? 0.6 : 0.3)); });
  K.oval(g, x, y, s * 0.27, s * 0.27, '#ffffff'); K.oval(g, x, y, s * 0.2, s * 0.2, lite(c, 0.45, '#e4fcff'));
}
// earth and light: a stone sundial with the sun behind its blade
function paintSundial(g, x, y, s, c) {
  const st = '#c08a58', y1 = y + s * 0.5, e = (dy, rx, f) => K.oval(g, x, y1 + dy * s, rx * s, rx * s * 0.42, f);
  K.oval(g, x + s * 0.32, y - s * 0.5, s * 0.5, s * 0.5, lite(c, 0.15, '#ffb01e')); K.oval(g, x + s * 0.32, y - s * 0.5, s * 0.4, s * 0.4, '#ffcb2e');
  e(0.32, 1.04, dark(st, 0.5, '#4a1838')); g.fillStyle = dark(st, 0.5, '#4a1838'); g.fillRect(x - s * 1.04, y1 + s * 0.02, s * 2.08, s * 0.3); g.fillStyle = dark(st, 0.2, '#4a1838'); g.fillRect(x - s * 1.04, y1 + s * 0.02, s * 1.2, s * 0.3); K.oval(g, x - s * 0.44, y1 + s * 0.32, s * 0.6, s * 0.3, dark(st, 0.2, '#4a1838'));
  e(0.02, 1.04, lite(st, 0.62)); e(0.04, 0.9, st); e(0.06, 0.88, lite(st, 0.32));
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; K.line(g, [[x + Math.cos(a) * s * 0.68, y1 + s * 0.05 + Math.sin(a) * s * 0.285], [x + Math.cos(a) * s * 0.8, y1 + s * 0.05 + Math.sin(a) * s * 0.336]], dark(st, 0.45, '#4a1838'), i % 3 ? 1.4 : 2.6); }
  K.poly(g, [[x - s * 0.1, y1 + s * 0.12], [x - s * 0.74, y1 + s * 0.2], [x - s * 0.42, y1 - s * 0.08]], K.hex('#5a2440', 0.6)); // its shadow
  K.poly(g, [[x - s * 0.42, y1 - s * 0.1], [x + s * 0.2, y1 - s * 1.18], [x + s * 0.34, y1 + s * 0.14]], c); K.poly(g, [[x + s * 0.34, y1 + s * 0.14], [x + s * 0.2, y1 - s * 1.18], [x + s * 0.5, y1 + s * 0.02]], dark(c, 0.45, '#8a2a10')); K.line(g, [[x - s * 0.42, y1 - s * 0.1], [x + s * 0.2, y1 - s * 1.18]], lite(c, 0.75), 2.4);
}
function paintGem(g, x, y, s, c) { const P = (a, b) => [x + a * s, y + b * s], T = P(0, -1.15), B = P(0, 1.15), l = P(-0.8, -0.1), r = P(0.8, -0.1), m = P(-0.22, 0.12), n = P(0.4, 0.06); K.poly(g, [T, l, m], lite(c, 0.45, '#ffe0ff')); K.poly(g, [T, m, n], lite(c, 0.72, '#ffe8ff')); K.poly(g, [T, n, r], c); K.poly(g, [l, B, m], dark(c, 0.12)); K.poly(g, [m, B, n], c); K.poly(g, [n, B, r], dark(c, 0.36, '#3a10a0')); }
// book sheet, 512 x 360: the six pages (p0 left, p1 right, p2 ...), then leather, page edges and ribbon
const BW = 512, BH = 360, RECT = { p0: [0, 0, 128, 180], p1: [128, 0, 128, 180], p2: [256, 0, 128, 180], p3: [384, 0, 128, 180], p4: [0, 180, 128, 180], p5: [128, 180, 128, 180], leather: [257, 182, 126, 74], edge: [387, 182, 60, 74], ribbon: [451, 182, 32, 74], strap: [486, 182, 25, 74] };
const at = (k, u, v) => { const [x, y, w, h] = RECT[k]; return [(x + mix(0.7, w - 0.7, clamp(u, 0, 1))) / BW, 1 - (y + mix(0.7, h - 0.7, clamp(1 - v, 0, 1))) / BH]; };
const bookTex = (c) => once('book' + JSON.stringify(c), () => K.paint(BW, BH, (g) => {
  for (let i = 0; i < 6; i++) { const [x, y] = RECT['p' + i]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, PW, PH); g.clip(); paintPage(g, i % 2, c, i >> 1); g.restore(); }
  const box = (k, f) => { const [x, y, w, h] = RECT[k]; g.save(); g.beginPath(); g.rect(x - 1, y - 1, w + 2, h + 2); g.clip(); g.translate(x, y); f(w, h); g.restore(); }, r = K.rng(4);
  box('leather', (w, h) => { g.fillStyle = c.leather; g.fillRect(-1, -1, w + 2, h + 2); g.fillStyle = K.hex(dark(c.leather, 0.6, '#1a0a4a'), 0.6); g.filter = 'blur(2px)'; g.fillRect(-1, 7, w - 7, h - 14); g.filter = 'none'; for (let i = 0; i < 26; i++) K.blob(g, r() * w, r() * h, 6 + r() * 14, i % 2 ? dark(c.leather, 0.5, '#1a0a4a') : lite(c.leather, 0.4, '#ff9ae0'), 0.22); });
  box('edge', (w, h) => { g.fillStyle = toward(c.paper, '#e0aa68', 0.25); g.fillRect(-1, -1, w + 2, h + 2); for (let i = 0; i < 8; i++) { const y = (i + 0.5) * h / 8; K.line(g, [[-4, y], [w + 4, y]], K.hex('#b87f48', i % 3 ? 0.45 : 0.8), 2.6); K.line(g, [[-4, y + 3], [w + 4, y + 3]], K.hex('#fffbe8', 0.7), 2.2); } });
  box('strap', (w, h) => { g.fillStyle = lite(c.leather, 0.12, '#ff9ae0'); g.fillRect(-1, -1, w + 2, h + 2); g.fillStyle = dark(c.leather, 0.5, '#1a0a4a'); for (const x of [3.5, w - 5.5]) g.fillRect(x, -1, 2, h + 2); });
  box('ribbon', (w, h) => { K.vgrad(g, w, h, [[0, c.ribbon], [1, c.ribbon]]); g.fillStyle = K.hex(dark(c.ribbon, 0.5, '#5a0838'), 0.5); g.fillRect(-1, -1, 5, h + 2); g.fillRect(w - 4, -1, 6, h + 2); g.fillStyle = K.hex(lite(c.ribbon, 0.6), 0.5); g.fillRect(w * 0.38, -1, w * 0.16, h + 2); });
}));

// ---------- the open book. Lies on y = 0 with its spine on Z, the reader at +Z
export const BOOK = { w: 0.62, d: 0.9, board: 0.045, pw: 0.555, pd: 0.8 };
const TOP = [[0, 0.052], [0.01, 0.092], [0.034, 0.136], [0.07, 0.162], [0.115, 0.175], [0.17, 0.179], [0.235, 0.174], [0.31, 0.161], [0.39, 0.143], [0.47, 0.122], [0.555, 0.1]]; // the page curve
const ARC = TOP.reduce((a, q, i) => { a.push(i ? a[i - 1] + Math.hypot(q[0] - TOP[i - 1][0], q[1] - TOP[i - 1][1]) : 0); return a; }, []);
const NTOP = (() => TOP.map((_, i) => { const a = TOP[Math.max(0, i - 1)], b = TOP[Math.min(TOP.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [-y / l, x / l]; }))();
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
const paintAll = (g, c) => K.tint(g, () => c);
// a strip of cloth or leather with thickness, along points [x, y, z] and `side` its width direction
function strap(pts, w, th, key, tail = 0) {
  const S = new Soup(), n = pts.length, ax = Math.abs(pts.at(-1)[0] - pts[0][0]) > Math.abs(pts.at(-1)[2] - pts[0][2]) ? 2 : 0, L = pts.map((p, i) => { const a = V3(...pts[Math.max(0, i - 1)]), b = V3(...pts[Math.min(n - 1, i + 1)]), t = b.sub(a).normalize(), sd = ax ? V3(0, 0, -1) : V3(1, 0, 0), u = sd.clone().cross(t).multiplyScalar(ax ? 1 : 1).normalize(); if (ax === 0) u.negate(); return [V3(...p), sd, u]; });
  const P = (i, s, h) => { const [p, sd, u] = L[i]; return p.clone().addScaledVector(sd, s * w / 2).addScaledVector(u, h * th).toArray(); }, V = (i) => i / (n - 1);
  const put = (q, uv, c, N) => { if (V3(...normalOf(q)).dot(N) < 0) { q.reverse(); uv.reverse(); } S.face(q, uv, c); };
  for (let i = 0; i < n - 1; i++) { const u = L[i][2].clone().add(L[i + 1][2]), a = V(i), b = V(i + 1); for (const h of [0, 1]) put([P(i, -1, h), P(i, 1, h), P(i + 1, 1, h), P(i + 1, -1, h)], [[0, a], [1, a], [1, b], [0, b]].map((q) => at(key, ...q)), h ? 1 : 0.7, u.clone().multiplyScalar(h ? 1 : -1)); for (const s of [-1, 1]) put([P(i, s, 0), P(i, s, 1), P(i + 1, s, 1), P(i + 1, s, 0)], [0, 0, 0, 0].map(() => at(key, 0.02, a)), 0.9, L[i][1].clone().multiplyScalar(s)); }
  const e = n - 1, t = L[e][0].clone().sub(L[e - 1][0]).normalize();
  if (tail) { // swallow-tail end
    const X = (s, h) => V3(...P(e, s, h)).addScaledVector(t, tail).toArray(), u = L[e][2], o = L[e][1], f = (q, N, c) => put(q, q.map(() => at(key, 0.25, 0.9)), c, N);
    for (const s of [-1, 1]) { for (const h of [0, 1]) f([P(e, 0, h), P(e, s, h), X(s, h)], u.clone().multiplyScalar(h ? 1 : -1), h ? 1 : 0.7); f([P(e, s, 0), P(e, s, 1), X(s, 1), X(s, 0)], o.clone().multiplyScalar(s), 0.9); f([P(e, 0, 0), P(e, 0, 1), X(s, 1), X(s, 0)], t.clone().addScaledVector(o, -s), 0.7); }
  } else put([P(e, -1, 0), P(e, 1, 0), P(e, 1, 1), P(e, -1, 1)], [0, 0, 0, 0].map(() => at(key, 0.02, 1)), 0.9, t);
  return S.done(40);
}
function bookGeos({ strapOn = true, ribbon = true } = {}) {
  const { w, d, board: b } = BOOK, L = [], G = [];
  for (const s of [-1, 1]) L.push(K.place(remap(cbox(w - 0.04, b, d, 0.012, { edge: 1.5, base: 1 }).done(), 'leather', (x, y, z) => [0.5 + s * x * 1.6, 0.5 + z * 1.08]), { p: [s * (w / 2 + 0.02), b / 2, 0] }));
  L.push(K.place(remap(cbox(0.1, 0.03, d, 0.01, { edge: 1.3, base: 0.85 }).done(), 'leather', (x, y, z) => [0.5 + x * 1.5, 0.5 + z]), { p: [0, 0.016, 0] }));
  // the back of the binding: a block of leather that fills the fold under the ribbon, from the cover up to the pages, and closes both ends
  { const z = BOOK.pd / 2 + 0.006, o = [[-0.045, 0.026], [0.045, 0.026], [0.045, 0.05], [0.03, 0.1], [0.018, 0.1095], [-0.018, 0.1095], [-0.03, 0.1], [-0.045, 0.05]], S = new Soup(), uv = (x, y) => at('leather', 0.35 + x * 2, 0.3 + y * 3);
    for (const e of [-1, 1]) { const q = o.map(([x, y]) => [x, y, e * z]); if (e < 0) q.reverse(); S.face(q, q.map((p) => uv(p[0], p[1])), q.map((p) => mix(0.62, 1.05, sstep(0.03, 0.1, p[1])))); }
    for (let i = 0; i < 8; i++) { const a = o[i], b = o[(i + 1) % 8]; S.face([[...a, z], [...a, -z], [...b, -z], [...b, z]], [uv(...a), uv(...a), uv(...b), uv(...b)], 0.7); } L.push(S.done(30)); }
  const pages = pagesGeo(), from = L.reduce((n, g) => n + g.attributes.position.count, 0); L.push(pages);
  // corner pieces
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const l = 0.13, o = 0.008, X = s * (w + o), Z = e * (d / 2 + o), S = new Soup(), y0 = -0.001, y1 = b + 0.012, c = 0.014, out = [[X - s * l, Z], [X - s * 0.015, Z], [X, Z - e * 0.015], [X, Z - e * l]], mid = [X - s * l * 0.4, Z - e * l * 0.4], ins = out.map(([x, z]) => [x + (mid[0] - x) * 0.16, z + (mid[1] - z) * 0.16]);
    const put = (q, N, k) => { if (V3(...normalOf(q)).dot(V3(...N)) < 0) q.reverse(); S.face(q, q.map(() => [0, 0]), k); };
    put(ins.map(([x, z]) => [x, y1, z]), [0, 1, 0], 1); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, N = [out[i][0] + out[j][0] - 2 * mid[0], 0, out[i][1] + out[j][1] - 2 * mid[1]]; put([[out[i][0], y0, out[i][1]], [out[j][0], y0, out[j][1]], [out[j][0], y1 - c, out[j][1]], [out[i][0], y1 - c, out[i][1]]], N, 0.9); put([[out[i][0], y1 - c, out[i][1]], [out[j][0], y1 - c, out[j][1]], [ins[j][0], y1, ins[j][1]], [ins[i][0], y1, ins[i][1]]], [N[0], 0.1, N[2]], 1.15); } G.push(S.done(40)); }
  if (strapOn) { L.push(strap([[w - 0.01, 0.028, 0.02], [w + 0.05, 0.026, 0.02], [w + 0.1, 0.0, 0.02], [w + 0.118, -0.06, 0.02], [w + 0.12, -0.16, 0.02]], 0.12, 0.02, 'strap')); G.push(K.place(cbox(0.04, 0.09, 0.15, 0.01).done(), { p: [w + 0.13, -0.2, 0.02] })); G.push(K.place(cbox(0.05, 0.03, 0.1, 0.01).done(), { p: [-w - 0.012, 0.03, 0.02] })); }
  if (ribbon) L.push(strap([[0, 0.112, -0.395], [0, 0.112, 0.36], [0, 0.128, 0.42], [0, 0.116, 0.5], [0, 0.104, 0.555], [0, 0.082, 0.582], [0, 0.03, 0.592], [0, -0.06, 0.594]], 0.075, 0.008, 'ribbon', 0.05));
  return { L, G, art: pages.userData.art.map(([i, ...q]) => [i + from, ...q]) };
}

// ---------- jewels. A stone is what is left inside a set of cutting planes; every facet is a flat piece of one painted sheet
const DEG = Math.PI / 180, plane = (az, el, d, tone) => ({ n: V3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)), d, tone });
const around = (n, off, el, d, tones) => tones.map((t, i) => plane(off + i * 360 / n, el, d, t));
// tone: 1 = the stone's own colour, above = lit, below = deep
const SMALL = { r: 0.05, h: 0.116, y: 0.012, px: 330, heart: 0.42, planes: [plane(24, 74, 0.6, 1.02), ...around(6, 0, 24, 0.86, [1.1, 0.72, 0.94, 0.58, 1.08, 0.8]), ...around(6, 0, -42, 0.67, [0.52, 0.3, 0.6, 0.26, 0.46, 0.36])] };
const BIG = { r: 0.195, h: 0.27, y: 0.0, px: 250, heart: 0.44, planes: [plane(24, 78, 0.8, 1.14), ...around(6, 12, 33, 0.84, [1.1, 0.5, 0.88, 0.36, 1.07, 0.62]), ...around(6, 12, 0, 0.88, [1.16, 0.7, 0.98, 0.52, 1.08, 0.8]), ...around(6, 12, -40, 0.74, [0.46, 0.2, 0.54, 0.16, 0.4, 0.28])] };
// the polygon each plane leaves on the stone, in metres, with a flat set of axes on it (u across, w up)
function facets({ planes, r, h, y }) {
  return planes.map((f, i) => {
    const u = V3(0, 1, 0).cross(f.n).normalize(), w = f.n.clone().cross(u), o = f.n.clone().multiplyScalar(f.d); let P = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([a, b]) => o.clone().addScaledVector(u, a).addScaledVector(w, b));
    planes.forEach((g, j) => { if (j === i) return; const out = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length], s = g.d - g.n.dot(a), t = g.d - g.n.dot(b); if (s >= 0) out.push(a); if (s * t < 0) out.push(a.clone().lerp(b, s / (s - t))); }); P = out; });
    P = P.map((q) => V3(q.x * r, q.y * h + y, q.z * r)).filter((a, k, l) => a.distanceTo(l[(k + 1) % l.length]) > 1e-5);
    const n = V3(f.n.x / r, f.n.y / h, f.n.z / r).normalize(), U = V3(0, 1, 0).cross(n).normalize(), W = n.clone().cross(U), flatten = (q) => [q.dot(U), q.dot(W)], F = P.map(flatten), x0 = Math.min(...F.map((q) => q[0])), y0 = Math.min(...F.map((q) => q[1]));
    return { P, n, tone: f.tone, flatten: (q) => { const [a, b] = flatten(q); return [a - x0, b - y0]; }, size: [Math.max(...F.map((q) => q[0])) - x0, Math.max(...F.map((q) => q[1])) - y0] };
  });
}
const CUTS = { small: facets(SMALL), big: facets(BIG) };
// where every facet of every stone lies on the sheet: rows of tiles, tallest first
const layout = (n) => once('lay' + n, () => {
  const T = []; for (let s = 0; s <= n; s++) { const big = s === n, S = big ? BIG : SMALL; CUTS[big ? 'big' : 'small'].forEach((f, i) => T.push({ s, i, f, S, w: Math.ceil(f.size[0] * S.px) + 6, h: Math.ceil(f.size[1] * S.px) + 6 })); }
  T.sort((a, b) => b.h - a.h || a.s - b.s); let x = 0, y = 0, row = 0; for (const t of T) { if (x + t.w > 512) { x = 0; y += row; row = 0; } t.x = x; t.y = y; x += t.w; row = Math.max(row, t.h); }
  return { T, H: Math.ceil((y + row) / 64) * 64, find: (s, i) => T.find((t) => t.s === s && t.i === i) };
});
// one shade of a stone: deep facets slide toward violet (or, on warm stones, toward red), lit ones toward white
function shade(c, t) { const h = {}, q = C3(c); q.getHSL(h); if (t >= 1) return q.lerp(C3('#ffffff'), Math.min(0.9, (t - 1) * 0.85)); const k = 1 - t, warm = h.h < 0.2 || h.h > 0.93; q.setHSL(warm ? (h.h > 0.5 ? h.h - k * 0.04 : Math.max(0, h.h - k * 0.09)) : h.h + (0.73 - h.h) * k * 0.45, Math.min(1, h.s * (1 + k * 0.1) + (h.s < 0.6 ? k * 0.15 : 0)), mix(h.l, h.l * 0.3, k)); return q; }
const css = (q) => '#' + q.getHexString();
const jewelTex = (cols) => once('jewels' + cols.join(), () => { const lay = layout(cols.length - 1); return K.paint(512, lay.H, (g) => {
  g.lineJoin = 'round'; g.fillStyle = cols.at(-1); g.fillRect(0, 0, 512, lay.H);
  for (const { s, i, f, S, x, y, w, h } of lay.T) {
    const c = cols[s], big = S === BIG, X = ([a, b]) => [x + 3 + a * S.px, y + h - 3 - b * S.px], pts = f.P.map((q) => X(f.flatten(q))), path = () => { g.beginPath(); pts.forEach((q, k) => (k ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); };
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const up = f.n.y > -0.1, q = g.createLinearGradient(x + w * 0.2, y, x + w * 0.5, y + h); q.addColorStop(0, css(shade(c, f.tone * 1.12))); q.addColorStop(0.55, css(shade(c, f.tone * (up ? 0.92 : 0.8)))); q.addColorStop(1, css(shade(c, f.tone * (up ? 0.62 : 1.5)))); g.fillStyle = q; g.fillRect(x, y, w, h);
    g.save(); path(); g.clip();
    // the lit heart: a small copy of the stone, seen square through this facet, so each facet shows its own view of it
    const mid = V3(0, S.y, 0), kin = CUTS[big ? 'big' : 'small'].filter((e) => e.n.dot(f.n) > 0.05); if (big) { const m = X(f.flatten(mid)); K.blob(g, ...m, S.r * S.heart * 1.7 * S.px, lite(c, 0.45, '#ffd8ff'), 0.3 * clamp(f.tone, 0.35, 1)); }
    if (!(big && Math.abs(f.n.y) < 0.2)) for (const e of kin) K.poly(g, e.P.map((p) => X(f.flatten(p.clone().sub(mid).multiplyScalar(S.heart).add(mid)))), K.hex(shade(big ? lite(c, 0.25, '#ff8cff') : c, clamp(e.tone * 0.9 + 0.35, 0.65, 1.6)), (big ? 0.88 : 0.4) * clamp(f.tone * 0.9 + (big ? 0.15 : 0), 0.3, 1)));
    if (f.tone > 1.06 && f.n.y < 0.9 && !(big && f.n.y < 0.2)) { const a = Math.min(...pts.map((p) => p[1])), l = Math.min(...pts.map((p) => p[0])), W = Math.max(...pts.map((p) => p[0])) - l, k = W * (big ? 0.2 : 0.3); // the glint: one hard slanted bar of white
      for (const [o, e] of big ? [[0.3, 1], [0.62, 0.3]] : [[0.34, 1]]) K.poly(g, [[l + W * o, a - 1], [l + W * o + k * e, a - 1], [l + W * o + k * e - h * 0.5, a + h], [l + W * o - h * 0.5, a + h]], K.hex('#ffffff', big ? 0.5 : 0.85)); }
    g.restore();
    // edge light: bright along the top and left edges, only a thin deep line along the others
    pts.forEach((a, k) => { const b = pts[(k + 1) % pts.length], mx = pts.reduce((t, e) => t + e[0], 0) / pts.length, my = pts.reduce((t, e) => t + e[1], 0) / pts.length, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = ((mx - (a[0] + b[0]) / 2) * Math.abs(b[1] - a[1]) * 0.5 + (my - (a[1] + b[1]) / 2) * Math.abs(b[0] - a[0])) / l / h, on = up && t > 0.02; K.line(g, [a, b], K.hex(shade(c, on ? 1.85 : up ? 1.25 : 0.95), on ? 1 : 0.8), (big ? 3 : 1.6) * (on ? 1.1 : 0.8)); }); g.restore();
  }
}); });
// stone number s of the sheet, ready for the skin: bone = which joint carries it
function jewel(n, s, bone, matrix) {
  const S = new Soup(), lay = layout(n); CUTS[s === n ? 'big' : 'small'].forEach((f, i) => { const t = lay.find(s, i); S.face(f.P.map((q) => q.toArray()), f.P.map((q) => { const [a, b] = f.flatten(q); return [(t.x + 3 + a * t.S.px) / 512, 1 - (t.y + t.h - 3 - b * t.S.px) / lay.H]; })); });
  const g = S.done(5), m = g.attributes.position.count, si = new Uint16Array(m * 4), sw = new Float32Array(m * 4); for (let k = 0; k < m; k++) { si[k * 4] = bone; sw[k * 4] = 1; }
  g.deleteAttribute('color'); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g.applyMatrix4(matrix);
}

// ---------- the lectern
const SLOPE = 0.43, DESK = [0, 0.88, 0.02], underDesk = (z) => DESK[1] - (z - DESK[2]) * Math.tan(SLOPE) - 0.1 / Math.cos(SLOPE);
const PLINTH = 0.6;
function standGeo() {
  const tilt = (g, p) => K.place(K.place(g, { p }), { p: DESK, r: [SLOPE, 0, 0] }), L = [];
  L.push(tilt(cbox(1.42, 0.1, 1.0, 0.018).done(), [0, -0.05, 0.01]));
  L.push(tilt(cbox(1.42, 0.21, 0.1, 0.02, { front: LIP }).done(), [0, -0.01, 0.53])); // the ledge that holds the book
  L.push(drum(8, [[PLINTH, 0, 0.72], [PLINTH, 0.07, 1.2], [PLINTH - 0.025, 0.095, 1], [0.49, 0.095, 0.8]]).done()); // foot
  L.push(drum(8, [[0.47, 0.115, 0.9], [0.47, 0.16, 1.2], [0.445, 0.185, 0.95], [0.31, 0.2, 1.05], [0.285, 0.22, 1]]).done());
  const lo = gon(8, 0.285, 0.22), hi = gon(8, 0.25, 0.54), S = stack([lo, hi], { caps: [0, 0], uvs: (j, i) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => cell(NICHE, i % 2 ? u : u * 0.08, v)), col: (j, i) => (i % 2 ? 1 : 1.15) }); L.push(S.done()); // the pillar, one arch cut into each side
  L.push(drum(8, [[0.25, 0.52, 0.8], [0.33, 0.575, 1.15], [0.35, 0.59, 1], [0.35, 0.606, 1]]).done());
  L.push(prism([[0.31, 0.6], [0.36, underDesk(0.36) + 0.03], [-0.36, underDesk(-0.36) + 0.03], [-0.33, 0.6]], 0.74, 0.02, 1, BACK).done());
  return K.merge(L);
}

// ---------- a page that turns: k 0 = lying on the right, 1 = lying on the left. It follows the page curve at both ends
const TH = ARC.map((_, i) => { const a = TOP[Math.max(0, i - 1)], b = TOP[i || 1]; return Math.atan2(b[1] - a[1], b[0] - a[0]); });
function leafGeo() {
  const n = TOP.length, g = new THREE.BufferGeometry(), I = [], T = [], A = [], z = BOOK.pd / 2; for (const s of [0, 1]) for (let i = 0; i < n; i++) for (const e of [0, 1]) { const u = ARC[i] / ARC[n - 1]; T.push(0, 0); A.push([T.length / 2 - 1, s ? 0 : 1, s ? 1 - u : u, e]); }
  for (let i = 0; i < n - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3, o = n * 2; I.push(a, c, d, a, d, b, o + a, o + d, o + c, o + a, o + b, o + d); }
  const F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(new Float32Array(n * 12), 3)); g.setAttribute('normal', F(new Float32Array(n * 12), 3)); g.setAttribute('uv', F(T, 2)); g.setAttribute('color', F(new Float32Array(n * 12).fill(1), 3)); g.setIndex(I); g.userData.z = z; g.userData.art = A; g.boundingSphere = new THREE.Sphere(V3(0, 0.2, 0), 0.9); return g;
}
const show = (g, list, page) => { const uv = g.attributes.uv; for (const [i, side, u, v] of list) uv.setXY(i, ...at('p' + page(side), u, v)); uv.needsUpdate = true; };
// `spread` is the opening it turns away from; at k = 1 the next one lies open. The hoop rises a little to let the page pass
export function turnPage(M, k, spread = 0) {
  const n3 = SPREADS.length, m = M.leaf, on = k > 0.001 && k < 0.999, a = ((spread % n3) + n3) % n3, b = (a + 1) % n3, [l, r] = on ? [a, b] : k < 0.5 ? [a, a] : [b, b], key = l * 9 + r; m.visible = on;
  if (M.opening !== key) { M.opening = key; show(M.tome.geometry, M.tome.geometry.userData.art, (side) => (side ? r * 2 + 1 : l * 2)); if (on) show(m.geometry, m.geometry.userData.art, (side) => (side ? a * 2 + 1 : b * 2)); } // the front of the leaf is the old right page, its back the new left page
  if (M.J.lift) M.J.lift.position.y = on ? 0.2 * sstep(0, 0.26, k) * (1 - sstep(0.6, 1, k)) : 0;
  if (!on) return;
  const p = m.geometry.attributes.position, N = m.geometry.attributes.normal, n = TOP.length, z = m.geometry.userData.z; let x = 0, y = TOP[0][1] + 0.006;
  for (let i = 0; i < n; i++) {
    const s = ARC[i] / ARC[n - 1], e = sstep(0, 1, clamp(k * 1.5 - s * 0.5, 0, 1)), th = mix(TH[i], Math.PI - TH[i], e); if (i) { const l = ARC[i] - ARC[i - 1]; x += Math.cos(th) * l; y += Math.sin(th) * l; }
    const nx = -Math.sin(th), ny = Math.cos(th), o = 0.003 * Math.sin(k * Math.PI) + 0.001; for (const sd of [0, 1]) for (const q of [0, 1]) { const j = (sd * n + i) * 2 + q, f = sd ? -1 : 1; p.setXYZ(j, x + nx * o * f, y + ny * o * f, q ? -z : z); N.setXYZ(j, nx * f, ny * f, 0); }
  }
  p.needsUpdate = N.needsUpdate = true;
}

// ---------- building
const MATTE = { finish: 'matte', vertexColors: true, rim: 0.04, spec: 0.03 };
// A buried face seen edge-on (inner sides of the covers, sides of the pillar) is thinner than a pixel, and its depth there is so steep that single
// samples came out in front of the pages: dark ticks that flickered. The offset moves each face back by its own steepness, so those stay buried
const steady = (m) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 0 });
const bookMat = (c) => once('mb' + JSON.stringify(c), () => steady(K.mat('#ffffff', { ...MATTE, map: bookTex(c), emissive: '#ffdca8', glow: 0.1 })));
const goldMat = (c) => K.mat(c.gold, { finish: 'metal', vertexColors: true });
// puts the open book (and its turning page) under a joint: lies on y = 0, reader at +Z. For reuse: addOpenBook(M, 'hand', { colors })
export function addOpenBook(M, joint, { colors = {}, strap: st = true, ribbon = true, leaf = true } = {}) {
  const c = { ...COLORS, ...colors }, { L, G, art: list } = bookGeos({ strapOn: st, ribbon });
  M.tome = M.add(K.merge(L), bookMat(c), joint, { name: 'tome' }); M.tome.geometry.userData.art = list; M.add(K.merge(G), goldMat(c), joint, { name: 'fittings' });
  if (leaf) { M.leaf = M.add(leafGeo(), bookMat(c), joint, { name: 'leaf', shadow: false }); turnPage(M, 0); }
}
// the open book on its own
export function openBook(o = {}) { const M = new K.Model('open_book'); M.joint('book'); addOpenBook(M, 'book', o); return M.root; }

const CROWN = [0, 1.61, -0.45], HOOP = 0.45, lathe = (l, n) => new THREE.LatheGeometry(l.map((q) => new THREE.Vector2(...q)), n);
const band = (r, h, t, n) => K.tint(K.crease(lathe([[r - t, 0], [r, -h], [r + t, 0], [r, h], [r - t, 0]], n), 35), () => 1);
// the setting of one stone: a small pointed cup on the hoop and three claws that fold over the stone's shoulder
const setting = () => K.merge([K.crease(lathe([[0, -0.078], [0.012, -0.068], [0.036, -0.036], [0.042, -0.026], [0.03, -0.022]], 8), 40),
  ...[0, 1, 2].map((i) => K.place(K.tube([V3(0, -0.034, 0.036), V3(0, 0.008, 0.058), V3(0, 0.042, 0.046)], (v) => mix(0.009, 0.005, v), 0.006, { seg: 4, rings: 3, up: V3(0, 0, 1) }), { r: [0, (i * 120 + 90) * DEG, 0] }))].map((g) => K.tint(g, () => 1)));
const glowTex = (c) => once('glow' + c, () => K.paint(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [t, a] of [[0, 1], [0.3, 0.7], [0.65, 0.2], [1, 0]]) q.addColorStop(t, K.hex(lite(c, 0.35, '#ffe6ff'), a)); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }));
// a soft round light. push = metres it is moved away from the camera (minus = toward it), so it stays behind (or before) all the stones
function halo(map, size, push, name) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); s.material.onBeforeCompile = (p) => { p.vertexShader = p.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `mvPosition.xyz += normalize(mvPosition.xyz) * ${push.toFixed(2)} * length(modelMatrix[1].xyz) / ${size.toFixed(2)};\ngl_Position = projectionMatrix * mvPosition;`); };
  s.material.customProgramCacheKey = () => name + push; s.name = name; s.scale.setScalar(size); s.raycast = () => {}; return s;
}
// eight-sided bands that hug the stand: rows of [distance, height, colour, alpha]
function hug(rows) { const S = [], N = []; const R = rows.map(([r, y]) => gon(8, r, y)), C = rows.map((q) => [...C3(q[2]).toArray(), q[3]]), I = []; R.forEach((ring, j) => ring.forEach((p) => { S.push(...p); N.push(...C[j]); })); for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < 16; i++) { const k = (i + 1) % 16, a = j * 16; I.push(a + i, a + k, a + 16 + k, a + i, a + 16 + k, a + 16 + i); } const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(S, 3)); g.setAttribute('color', F(N, 4)); g.setIndex(I); g.computeVertexNormals(); return g; }
export function build(o = {}) {
  const c = { ...COLORS, ...o.colors }, M = new K.Model('fusion_tome'), list = o.elements || ELEMENTS, n = list.length, gold = goldMat(c);
  M.add(standGeo(), once('ms' + c.stone, () => steady(K.mat('#ffffff', { ...MATTE, map: stoneTex(c.stone), emissive: '#c9b4ff', glow: 0.15 }))), null, { name: 'stand' });
  // a channel of light let into the step of the foot, and the shine it throws on the stone beside it
  const pale = lite(c.gem, 0.72, '#ffffff'), core = lite(c.gem, 0.3, '#ffb8ff'), deep = dark(c.gem, 0.12, '#5a10ff');
  M.inlay = M.add(hug([[0.557, 0.094, deep, 1], [0.55, 0.107, core, 1], [0.522, 0.111, pale, 1], [0.508, 0.111, pale, 1], [0.48, 0.113, core, 1], [0.466, 0.122, deep, 1]]), new THREE.MeshBasicMaterial({ vertexColors: true }), null, { name: 'inlay', shadow: false, receive: false });
  M.shine = M.add([hug([[0.608, 0.02, c.gem, 0], [0.606, 0.069, c.gem, 0.18], [0.579, 0.0985, core, 0.35], [0.55, 0.0985, core, 0.9]]), hug([[0.4735, 0.118, core, 0.85], [0.4735, 0.16, c.gem, 0.45], [0.448, 0.188, c.gem, 0.25], [0.38, 0.1965, c.gem, 0]])].map((g) => { g.setAttribute('rgba', g.attributes.color); g.deleteAttribute('color'); return g; }).reduce(join4s), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), null, { name: 'inlayShine', shadow: false, receive: false });
  M.joint('book', null, DESK, [SLOPE, 0, 0]); addOpenBook(M, 'book', { colors: o.colors });
  M.joint('crown', null, CROWN, [0.3, 0, 0]); M.joint('lift', 'crown'); M.joint('glyph', 'lift'); M.joint('ringTilt', 'glyph', [0, 0, 0], [0.5, 0, 0.12]); M.joint('orbit', 'lift');
  M.add(band(0.275, 0.011, 0.008, 28), K.mat(lite(c.gem, 0.5, '#ffe6ff'), { finish: 'gloss', emissive: c.gem, glow: 0.45 }), 'ringTilt', { name: 'halo', shadow: false });
  M.add(K.merge([band(HOOP, 0.013, 0.013, 40), ...list.map((_, i) => K.place(setting(), { p: [Math.sin(i / n * TAU) * HOOP, 0, Math.cos(i / n * TAU) * HOOP], r: [0, i / n * TAU, 0] }))]), gold, 'orbit', { name: 'hoop', shadow: false });
  M.orbs = list.map((_, i) => { const a = i / n * TAU; return M.joint('orb' + i, 'orbit', [Math.sin(a) * HOOP, 0.006, Math.cos(a) * HOOP], [0, a, 0]); });
  M.root.updateMatrixWorld(true); const tex = jewelTex([...list.map((e) => e[1]), c.gem]);
  M.gemMat = K.mat('#ffffff', { finish: 'gloss', map: tex, emissive: '#ffffff', glow: 0.3, spec: 0.25, sharp: 40, env: 0.05, rim: 0, unique: true });
  M.skin(K.merge([...M.orbs, M.J.glyph].map((b, i) => jewel(n, i, i, b.matrixWorld))), M.gemMat, [...M.orbs.map((b) => b.name), 'glyph'], { name: 'stones', shadow: false });
  M.glow = halo(glowTex(c.gem), 1, 0.7, 'glow'); M.flash = halo(glowTex(lite(c.gem, 0.6, '#ffffff')), 1, -0.4, 'flash'); M.J.lift.add(M.glow, M.flash); light(M, 0, 0);
  return M.root;
}
// joins two meshes that carry see-through colours
function join4s(a, b) { const g = new THREE.BufferGeometry(), n = a.attributes.position.count; for (const [to, from, s] of [['position', 'position', 3], ['normal', 'normal', 3], ['color', 'rgba', 4]]) g.setAttribute(to, new THREE.Float32BufferAttribute([...a.attributes[from].array, ...b.attributes[from].array], s)); g.setIndex([...a.index.array, ...[...b.index.array].map((i) => i + n)]); return g; }

// ---------- motion
export const FUSE = 1.2; // seconds
// call every frame while a fusion plays, after rest(): u = seconds since it happened. Returns how strong the light is, 0 to 1
const HIT_AT = 0.42; // the stones reach the jewel; it grows for 0.12 s, swells a little past its size, then sinks back
export function fuse(M, u) {
  const J = M.J; if (u < 0 || u > FUSE) return 0; const back = sstep(0, 0.16, u), rush = clamp((u - 0.14) / 0.3, 0, 1) ** 2, home = clamp((u - 0.66) / 0.42, 0, 1), pop = home ? 1 + 2.2 * (home - 1) ** 3 + 1.2 * (home - 1) ** 2 : 0, w = u - HIT_AT;
  const r = home > 0 ? pop : (1 + 0.16 * back) * (1 - rush), size = home > 0 ? clamp(home * 2, 0.001, 1) : 1 - 0.75 * rush;
  J.orbit.rotation.y += TAU * (0.1 * back + 0.9 * sstep(0.1, 1.1, u)); M.orbs.forEach((b) => { const q = b.userData.rest.p; b.position.set(q.x * r, q.y * r + Math.sin(rush * Math.PI) * 0.1 * (home ? 0 : 1), q.z * r); b.scale.setScalar(size); });
  const grow = sstep(0, 0.12, w), over = 0.07 * Math.sin(Math.PI * clamp((w - 0.08) / 0.16, 0, 1)), sink = sstep(0.24, 0.72, w);
  J.glyph.scale.setScalar(1 - 0.1 * sstep(0.1, 0.4, u) * (1 - grow) + (0.42 * grow + over) * (1 - sink)); J.ringTilt.rotation.x += TAU * sstep(0.4, 1.2, u);
  M.burst = sstep(-0.03, 0.03, w) * (1 - sstep(0.06, 0.2, w)); return sstep(-0.04, 0.05, w) * (1 - sstep(0.1, 0.75, w));
}
// k = how strongly the magic shines, f = the short white flash over the jewel as it grows
function light(M, k, f = 0) {
  M.glow.material.opacity = 0.5 + 0.5 * k; M.glow.scale.setScalar(1.05 + 0.9 * k); M.flash.visible = f > 0.01; M.flash.material.opacity = f; M.flash.scale.setScalar(0.55 + 0.5 * f);
  M.gemMat.emissiveIntensity = 0.3 + 0.35 * k + 0.5 * f; M.inlay.material.color.setScalar(0.92 + 0.3 * k); M.shine.material.opacity = 0.7 + 0.3 * k;
}
export function animate(g, t, { anim = 'idle' } = {}) {
  const M = g.userData.model, J = M.rest(); M.burst = 0; J.orbit.rotation.y = t * 0.8; J.glyph.rotation.y = -t * 1.5; J.crown.position.y += Math.sin(t * 2) * 0.03; let k = 0.08 * Math.sin(t * 3) + 0.08, page = 0, spread = 0;
  if (anim === 'fuse') { const u = (t % 2) - 0.2; k = Math.max(k, fuse(M, u)); page = clamp((u - 0.62) / 0.75, 0, 1); spread = Math.floor(t / 2); }
  else { page = clamp(((t % 7) - 4) / 1.1, 0, 1); spread = Math.floor(t / 7); }
  turnPage(M, page, spread); light(M, k, M.burst);
}

// ---------- Pip reads
const READ = [0, 0, 1.0], w0 = V3();
function reading(o) { const g = new THREE.Group(), pip = makePip(), tome = build(o); g.add(tome, pip.root); pip.root.position.set(...READ); pip.root.rotation.y = Math.PI; Object.assign(g.userData, { pip, tome }); pip.pose(0, 'stand', 9); pose(g, 0); return g; }
function pose(g, t) {
  const { pip, tome } = g.userData, J = pip.joints; J.spine.rotation.x += 0.1; J.head.rotation.set(0.2 + Math.sin(t * 2.1) * 0.01, Math.sin(t * 0.8) * 0.12, 0); g.updateMatrixWorld(true);
  for (const [k, s] of [['L', 1], ['R', -1]]) pip.reach(k, w0.set(s * 0.5, 0.1, 0.56).applyMatrix4(tome.userData.model.J.book.matrixWorld)); // mittens on the ledge
}
const HIT = [{ type: 'cylinder', size: [PLINTH, 0.11], note: 'solid foot, a low step' }, { type: 'cylinder', size: [0.33, 0.7], note: 'solid pillar' }, { type: 'box', size: [1.42, 0.24, 1.09], pos: [0, 0.78, 0.01], rot: [SLOPE, 0, 0], note: 'solid desk and book, tilted' }];
export default {
  id: 'fusion_tome', label: 'Fusion Tome', family: 'Items', old: 'fusion_tome',
  blurb: 'A thick purple book lying open on a carved stone lectern, under a fine gold hoop with one cut stone for each element, turning round a violet jewel.',
  build, animate, anims: ['idle', 'fuse'], hitbox: HIT,
  views: [{ label: 'On its stand' }, { label: 'Pip reads it', build: reading, anims: ['read'], hitbox: HIT, animate: (g, t, { dt = 1 / 60 } = {}) => { animate(g.userData.tome, t); g.userData.pip.pose(t, 'stand', dt); pose(g, t); } }],
  palette: [{ key: 'leather', label: 'Leather', design: COLORS.leather }, { key: 'stone', label: 'Stone', design: COLORS.stone }, { key: 'gold', label: 'Metal', design: COLORS.gold }, { key: 'paper', label: 'Paper', design: COLORS.paper }, { key: 'ribbon', label: 'Ribbon', design: COLORS.ribbon }, { key: 'gem', label: 'Magic', design: COLORS.gem }],
  notes: 'Joints `book`, `orbit` and `glyph` keep their names. The book now rests on the lectern, so DROP the old lines that set book.position.y and book.rotation.y. The old orbit and glyph lines still work. '
    + 'When a fusion happens call fuse(model, u) each frame after setting orbit.rotation.y, u = seconds since it happened (1.2 s long; keep it away from the old flash scaling); `animate` shows how. turnPage(model, k, spread) turns a page, k 0 to 1; add 1 to spread for every page turned and the three openings follow each other. '
    + 'Colours: opts.colors = { leather, stone, gold, paper, ribbon, gem }. opts.elements = [[name, colour], ...] sets the stones, eight by default as in the game now. '
    + 'Walk-through on purpose: the hoop, gem, clasp strap and ribbon. Nothing in the hoop casts a shadow, so the pages stay clear. For reuse: openBook(), addOpenBook(M, joint), paintPage(g, side, colors, spread), drawElement(g, name, x, y, size, colors), ELEMENTS.',
};
