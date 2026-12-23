// The Fusion Tome: a thick leather-bound book lying open on a carved stone lectern. The pages show two elements joining into one. Over it
// hangs a gold hoop set with one stone per element, turning round a violet gem: when a fusion happens the stones rush in and merge with it.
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
// the page art. side 0 = left: two elements and their streams joining; 1 = right: the one they make
export function paintPage(g, side, { paper, gem, gold, ink = '#7a4a3a' }) {
  const w = PW, h = PH, L = side === 0, q = g.createLinearGradient(L ? w : 0, 0, L ? 0 : w, 0); for (const [t, k] of [[0, 0.55], [0.1, 0.24], [0.26, 0], [0.8, 0], [1, 0.12]]) q.addColorStop(t, toward(paper, '#b0703c', k)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const x0 = L ? 12 : 24, x1 = L ? w - 24 : w - 12, cx = (x0 + x1) / 2; g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = K.hex(gold, 0.9); g.lineWidth = 2.5; g.strokeRect(x0, 12, x1 - x0, h - 24);
  const bar = (y, a, b) => K.line(g, [[mix(x0, x1, a), y], [mix(x0, x1, b), y]], K.hex(ink, 0.55), 3.6);
  if (L) { // two comets, one of each element, run together into a small violet stone
    const fire = '#ff5a26', water = '#2b86f5';
    for (const [s, c] of [[-1, fire], [1, water]]) {
      const gr = g.createLinearGradient(0, 56, 0, 122); gr.addColorStop(0, c); gr.addColorStop(0.35, c); gr.addColorStop(1, gem);
      K.poly(g, [[cx + s * 37, 54], [cx + s * 40, 92, cx + s * 16, 108, cx, 122], [cx + s * 2, 100, cx + s * 9, 82, cx + s * 9, 54]], gr);
    }
    K.blob(g, cx, 122, 20, gem, 0.5); paintGem(g, cx, 122, 10, gem);
    for (const [s, n, c, k] of [[-1, 'fire', fire, '#ffc83c'], [1, 'water', water, '#c4ecff']]) { drawElement(g, n, cx + s * 23, 48, 26, [paper, paper]); drawElement(g, n, cx + s * 23, 48, 22, [c, k]); }
    bar(146, 0.16, 0.84); bar(156, 0.3, 0.7);
  } else {
    K.blob(g, cx, 74, 50, gem, 0.5); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; K.line(g, [[cx + Math.cos(a) * 38, 74 + Math.sin(a) * 42], [cx + Math.cos(a) * 45, 74 + Math.sin(a) * 50]], K.hex(gold, 0.95), 4); }
    paintGem(g, cx, 74, 31, gem); bar(136, 0.16, 0.84); bar(146, 0.16, 0.84); bar(156, 0.16, 0.56);
  }
}
function paintGem(g, x, y, s, c) { const P = (a, b) => [x + a * s, y + b * s], T = P(0, -1.15), B = P(0, 1.15), l = P(-0.8, -0.1), r = P(0.8, -0.1), m = P(-0.22, 0.12), n = P(0.4, 0.06); K.poly(g, [T, l, m], lite(c, 0.45, '#ffe0ff')); K.poly(g, [T, m, n], lite(c, 0.72, '#ffe8ff')); K.poly(g, [T, n, r], c); K.poly(g, [l, B, m], dark(c, 0.12)); K.poly(g, [m, B, n], c); K.poly(g, [n, B, r], dark(c, 0.36, '#3a10a0')); }
// book sheet, 256 x 256: the two pages, then leather, page edges and ribbon
const RECT = { left: [0, 0, 128, 180], right: [128, 0, 128, 180], leather: [0, 182, 126, 74], edge: [130, 182, 60, 74], ribbon: [194, 182, 32, 74], strap: [230, 182, 26, 74] };
const at = (k, u, v) => { const [x, y, w, h] = RECT[k]; return [(x + mix(0.7, w - 0.7, clamp(u, 0, 1))) / 256, 1 - (y + mix(0.7, h - 0.7, clamp(1 - v, 0, 1))) / 256]; };
const bookTex = (c) => once('book' + JSON.stringify(c), () => K.paint(256, 256, (g) => {
  for (const s of [0, 1]) { g.save(); g.translate(s * PW, 0); g.beginPath(); g.rect(0, 0, PW, PH + 1); g.clip(); paintPage(g, s, c); g.restore(); }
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
function pagesGeo() {
  const P = [], N = [], T = [], I = [], C = [], B = BOOK.board, z = BOOK.pd / 2, v = (p, n, t, c = 1) => { P.push(...p); N.push(...n); T.push(...t); C.push(c, c, c); return P.length / 3 - 1; };
  const quad = (a, b, c, d, s) => (s > 0 ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c));
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'left' : 'right', U = (i) => { const u = ARC[i] / ARC.at(-1); return s < 0 ? 1 - u : u; };
    const row = TOP.map((q, i) => [z, -z].map((e) => v([s * q[0], q[1], e], [s * NTOP[i][0], NTOP[i][1], 0], at(k, U(i), e > 0 ? 0 : 1)))); for (let i = 0; i < TOP.length - 1; i++) quad(row[i][0], row[i + 1][0], row[i + 1][1], row[i][1], s);
    for (const e of [-1, 1]) { const m = TOP.map((q, i) => [v([s * q[0], q[1], e * z], [0, 0, e], at('edge', q[0] / 0.6, 1)), v([s * (i === TOP.length - 1 ? 0.578 : q[0]), B - 0.01, e * z], [0, 0, e], at('edge', q[0] / 0.6, 0), 0.82)]); for (let i = 0; i < TOP.length - 1; i++) quad(m[i][1], m[i + 1][1], m[i + 1][0], m[i][0], s * e); }
    const n = [s * 0.95, 0.3, 0], q = TOP.at(-1), f = [[0.578, B - 0.01, z, 0, 0], [0.578, B - 0.01, -z, 1, 0], [q[0], q[1], -z, 1, 1], [q[0], q[1], z, 0, 1]].map(([x, y, e, a, b]) => v([s * x, y, e], n, at('edge', a, b), b ? 1 : 0.82)); quad(...f, s);
  }
  const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(T, 2)); g.setAttribute('color', F(C, 3)); g.setIndex(I); return g;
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
  L.push(pagesGeo());
  // corner pieces
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const l = 0.13, o = 0.008, X = s * (w + o), Z = e * (d / 2 + o), S = new Soup(), y0 = -0.001, y1 = b + 0.012, c = 0.014, out = [[X - s * l, Z], [X - s * 0.015, Z], [X, Z - e * 0.015], [X, Z - e * l]], mid = [X - s * l * 0.4, Z - e * l * 0.4], ins = out.map(([x, z]) => [x + (mid[0] - x) * 0.16, z + (mid[1] - z) * 0.16]);
    const put = (q, N, k) => { if (V3(...normalOf(q)).dot(V3(...N)) < 0) q.reverse(); S.face(q, q.map(() => [0, 0]), k); };
    put(ins.map(([x, z]) => [x, y1, z]), [0, 1, 0], 1); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, N = [out[i][0] + out[j][0] - 2 * mid[0], 0, out[i][1] + out[j][1] - 2 * mid[1]]; put([[out[i][0], y0, out[i][1]], [out[j][0], y0, out[j][1]], [out[j][0], y1 - c, out[j][1]], [out[i][0], y1 - c, out[i][1]]], N, 0.9); put([[out[i][0], y1 - c, out[i][1]], [out[j][0], y1 - c, out[j][1]], [ins[j][0], y1, ins[j][1]], [ins[i][0], y1, ins[i][1]]], [N[0], 0.1, N[2]], 1.15); } G.push(S.done(40)); }
  if (strapOn) { L.push(strap([[w - 0.01, 0.028, 0.02], [w + 0.05, 0.026, 0.02], [w + 0.1, 0.0, 0.02], [w + 0.118, -0.06, 0.02], [w + 0.12, -0.16, 0.02]], 0.12, 0.02, 'strap')); G.push(K.place(cbox(0.04, 0.09, 0.15, 0.01).done(), { p: [w + 0.13, -0.2, 0.02] })); G.push(K.place(cbox(0.05, 0.03, 0.1, 0.01).done(), { p: [-w - 0.012, 0.03, 0.02] })); }
  if (ribbon) L.push(strap([[0, 0.112, -0.395], [0, 0.112, 0.36], [0, 0.128, 0.42], [0, 0.116, 0.5], [0, 0.104, 0.555], [0, 0.082, 0.582], [0, 0.03, 0.592], [0, -0.06, 0.594]], 0.075, 0.008, 'ribbon', 0.05));
  return { L, G };
}

// ---------- gems: flat facets, lighter on top
const flat = (g, c, k = 0.35) => { g = g.toNonIndexed(); g.computeVertexNormals(); const A = C3(lite(c, 0.32, '#ffffff')), B = C3(c), D = C3(dark(c, k)), n = g.attributes.normal, p = g.attributes.position; let i = 0; return K.tint(g, (x, y, z, nx, ny, nz) => { const f = Math.floor(i++ / 3), j = ((f * 7) % 5) / 5 * 0.3 - 0.15, t = clamp(ny * 0.7 + nx * -0.25 + j, -1, 1), q = B.clone().lerp(t > 0 ? A : D, Math.abs(t)); return [q.r, q.g, q.b]; }); };
const cut = (r, h, n = 6) => new THREE.LatheGeometry([[0, -h], [r, -h * 0.12], [r * 0.94, h * 0.2], [r * 0.5, h * 0.62], [0, h * 0.7]].map((q) => new THREE.Vector2(...q)), n);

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
  const n = TOP.length, g = new THREE.BufferGeometry(), I = [], T = [], z = BOOK.pd / 2; for (const s of [0, 1]) for (let i = 0; i < n; i++) for (const e of [0, 1]) { const u = ARC[i] / ARC[n - 1]; T.push(...at(s ? 'left' : 'right', s ? 1 - u : u, e)); }
  for (let i = 0; i < n - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3, o = n * 2; I.push(a, c, d, a, d, b, o + a, o + d, o + c, o + a, o + b, o + d); }
  const F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(new Float32Array(n * 12), 3)); g.setAttribute('normal', F(new Float32Array(n * 12), 3)); g.setAttribute('uv', F(T, 2)); g.setAttribute('color', F(new Float32Array(n * 12).fill(1), 3)); g.setIndex(I); g.userData.z = z; g.boundingSphere = new THREE.Sphere(V3(0, 0.2, 0), 0.9); return g;
}
export function turnPage(M, k) {
  const m = M.leaf, on = k > 0.001 && k < 0.999; m.visible = on; if (!on) return;
  const p = m.geometry.attributes.position, N = m.geometry.attributes.normal, n = TOP.length, z = m.geometry.userData.z; let x = 0, y = TOP[0][1] + 0.006;
  for (let i = 0; i < n; i++) {
    const s = ARC[i] / ARC[n - 1], e = sstep(0, 1, clamp(k * 1.5 - s * 0.5, 0, 1)), th = mix(TH[i], Math.PI - TH[i], e); if (i) { const l = ARC[i] - ARC[i - 1]; x += Math.cos(th) * l; y += Math.sin(th) * l; }
    const nx = -Math.sin(th), ny = Math.cos(th), o = 0.003 * Math.sin(k * Math.PI) + 0.001; for (const sd of [0, 1]) for (const q of [0, 1]) { const j = (sd * n + i) * 2 + q, f = sd ? -1 : 1; p.setXYZ(j, x + nx * o * f, y + ny * o * f, q ? -z : z); N.setXYZ(j, nx * f, ny * f, 0); }
  }
  p.needsUpdate = N.needsUpdate = true;
}

// ---------- building
const MATTE = { finish: 'matte', vertexColors: true, rim: 0.04, spec: 0.03 };
const bookMat = (c) => once('mb' + JSON.stringify(c), () => K.mat('#ffffff', { ...MATTE, map: bookTex(c), emissive: '#ffdca8', glow: 0.1 }));
const goldMat = (c) => K.mat(c.gold, { finish: 'metal', vertexColors: true });
let gemMat = null; const stoneGem = () => gemMat ??= K.mat('#ffffff', { finish: 'gloss', vertexColors: true, spec: 0.55, sharp: 30, env: 0.16 });
// puts the open book (and its turning page) under a joint: lies on y = 0, reader at +Z. For reuse: addOpenBook(M, 'hand', { colors })
export function addOpenBook(M, joint, { colors = {}, strap: st = true, ribbon = true, leaf = true } = {}) {
  const c = { ...COLORS, ...colors }, { L, G } = bookGeos({ strapOn: st, ribbon });
  M.add(K.merge(L), bookMat(c), joint, { name: 'tome' }); M.add(K.merge(G), goldMat(c), joint, { name: 'fittings' });
  if (leaf) { M.leaf = M.add(leafGeo(), bookMat(c), joint, { name: 'leaf', shadow: false }); turnPage(M, 0); }
}
// the open book on its own
export function openBook(o = {}) { const M = new K.Model('open_book'); M.joint('book'); addOpenBook(M, 'book', o); return M.root; }

const CROWN = [0, 1.83, -0.38], HOOP = 0.47, lathe = (l, n) => new THREE.LatheGeometry(l.map((q) => new THREE.Vector2(...q)), n);
const band = (r, h, t, n) => K.tint(K.crease(lathe([[r - t, -h], [r, -h], [r + t * 0.35, 0], [r, h], [r - t, h], [r - t, -h]], n), 35), () => 1);
const glowTex = (c) => once('glow' + c, () => K.paint(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [t, a] of [[0, 1], [0.3, 0.6], [0.65, 0.18], [1, 0]]) q.addColorStop(t, K.hex(lite(c, 0.35, '#ffe6ff'), a)); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }));
export function build(o = {}) {
  const c = { ...COLORS, ...o.colors }, M = new K.Model('fusion_tome'), list = o.elements || ELEMENTS, n = list.length, gold = goldMat(c);
  M.add(standGeo(), once('ms' + c.stone, () => K.mat('#ffffff', { ...MATTE, map: stoneTex(c.stone), emissive: '#c9b4ff', glow: 0.15 })), null, { name: 'stand' });
  M.inlay = M.add(K.crease(lathe([[0.49, 0.088], [0.508, 0.096], [0.508, 0.112], [0.47, 0.122]], 8).rotateY(Math.PI / 8), 30), K.mat(lite(c.gem, 0.25, '#ffffff'), { emissive: c.gem, glow: 0.7, unique: true }), null, { name: 'inlay', shadow: false });
  M.joint('book', null, DESK, [SLOPE, 0, 0]); addOpenBook(M, 'book', { colors: o.colors });
  M.joint('crown', null, CROWN, [0.26, 0, 0]); M.joint('glyph', 'crown'); M.joint('ringTilt', 'glyph', [0, 0, 0], [0.55, 0, 0]); M.joint('orbit', 'crown');
  M.add(flat(cut(0.15, 0.25), c.gem), stoneGem(), 'glyph', { name: 'gem', shadow: false }); M.add(band(0.24, 0.024, 0.032, 24), gold, 'ringTilt', { shadow: false });
  M.add(K.merge([band(HOOP, 0.028, 0.036, 32), ...list.map((_, i) => K.place(K.tint(K.crease(lathe([[0, -0.05], [0.06, -0.045], [0.105, 0], [0.105, 0.03], [0.07, 0.03]], 8), 35), () => 1), { p: [Math.sin(i / n * TAU) * HOOP, 0, Math.cos(i / n * TAU) * HOOP], r: [0, i / n * TAU, 0] }))]), gold, 'orbit', { name: 'hoop', shadow: false });
  M.orbs = list.map((_, i) => { const a = i / n * TAU; return M.joint('orb' + i, 'orbit', [Math.sin(a) * HOOP, 0.03, Math.cos(a) * HOOP]); });
  const gs = list.map(([, e], i) => { const q = flat(cut(0.09, 0.14), e), m = q.attributes.position.count, si = new Uint16Array(m * 4), sw = new Float32Array(m * 4); for (let k = 0; k < m; k++) { si[k * 4] = i; sw[k * 4] = 1; } q.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); q.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); M.root.updateMatrixWorld(true); return q.applyMatrix4(M.orbs[i].matrixWorld); });
  M.skin(K.merge(gs), stoneGem(), M.orbs.map((b) => b.name), { name: 'stones', shadow: false });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(c.gem), transparent: true, depthWrite: false, opacity: 0.4 })); s.name = 'glow'; s.scale.setScalar(0.95); s.raycast = () => {}; M.J.crown.add(s); M.glow = s;
  return M.root;
}

// ---------- motion
export const FUSE = 1.2; // seconds
// call every frame while a fusion plays, after rest(): u = seconds since it happened. Returns how bright the flash is, 0 to 1
export function fuse(M, u) {
  const J = M.J; if (u < 0 || u > FUSE) return 0; const back = sstep(0, 0.16, u), rush = clamp((u - 0.14) / 0.3, 0, 1) ** 2, home = clamp((u - 0.62) / 0.42, 0, 1), pop = home ? 1 + 2.2 * (home - 1) ** 3 + 1.2 * (home - 1) ** 2 : 0, hit = u > 0.44 ? Math.exp(-(u - 0.44) * 4.2) : 0;
  const r = home > 0 ? pop : (1 + 0.16 * back) * (1 - rush), size = home > 0 ? clamp(home * 2, 0.001, 1) : 1 - 0.75 * rush;
  J.orbit.rotation.y += TAU * (0.1 * back + 0.9 * sstep(0.1, 1.1, u)); M.orbs.forEach((b) => { const q = b.userData.rest.p; b.position.set(q.x * r, q.y * r + Math.sin(rush * Math.PI) * 0.1 * (home ? 0 : 1), q.z * r); b.scale.setScalar(size); });
  J.glyph.scale.setScalar(1 - 0.12 * sstep(0.1, 0.4, u) * (hit ? 0 : 1) + 0.85 * hit * clamp((u - 0.44) / 0.05, 0, 1)); J.ringTilt.rotation.x += TAU * sstep(0.4, 1.2, u); return hit;
}
function light(M, k) { M.glow.material.opacity = 0.4 + 0.6 * k; M.glow.scale.setScalar(0.95 + 1.5 * k); M.inlay.material.emissiveIntensity = 0.7 + 0.9 * k; }
export function animate(g, t, { anim = 'idle' } = {}) {
  const M = g.userData.model, J = M.rest(); J.orbit.rotation.y = t * 0.8; J.glyph.rotation.y = -t * 1.5; J.crown.position.y += Math.sin(t * 2) * 0.03; let k = 0.06 * Math.sin(t * 3) + 0.06, page = 0;
  if (anim === 'fuse') { const u = (t % 2) - 0.2; k = Math.max(k, fuse(M, u)); page = clamp((u - 0.5) / 0.7, 0, 1); }
  else page = clamp(((t % 7) - 4) / 1.1, 0, 1);
  turnPage(M, page); light(M, k);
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
  blurb: 'A thick purple book lying open on a carved stone lectern, under a gold hoop set with one stone for each element.',
  build, animate, anims: ['idle', 'fuse'], hitbox: HIT,
  views: [{ label: 'On its stand' }, { label: 'Pip reads it', build: reading, anims: ['read'], hitbox: HIT, animate: (g, t, { dt = 1 / 60 } = {}) => { animate(g.userData.tome, t); g.userData.pip.pose(t, 'stand', dt); pose(g, t); } }],
  palette: [{ key: 'leather', label: 'Leather', design: COLORS.leather }, { key: 'stone', label: 'Stone', design: COLORS.stone }, { key: 'gold', label: 'Metal', design: COLORS.gold }, { key: 'paper', label: 'Paper', design: COLORS.paper }, { key: 'ribbon', label: 'Ribbon', design: COLORS.ribbon }, { key: 'gem', label: 'Magic', design: COLORS.gem }],
  notes: 'Joints `book`, `orbit` and `glyph` keep their names. The book now rests on the lectern, so DROP the old lines that set book.position.y and book.rotation.y. The old orbit and glyph lines still work. '
    + 'When a fusion happens call fuse(model, u) each frame after setting orbit.rotation.y, u = seconds since it happened (1.2 s long; keep it away from the old flash scaling); `animate` shows how. turnPage(model, k) turns a page, k 0 to 1. '
    + 'Colours: opts.colors = { leather, stone, gold, paper, ribbon, gem }. opts.elements = [[name, colour], ...] sets the stones, eight by default as in the game now. '
    + 'Walk-through on purpose: the hoop, gem, clasp strap and ribbon. Nothing in the hoop casts a shadow, so the pages stay clear. For reuse: openBook(), addOpenBook(M, joint), paintPage(g, side, colors), drawElement(g, name, x, y, size, colors), ELEMENTS.',
};
