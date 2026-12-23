import { THREE, paint, css, mix, clamp, sstep, TAU, V3, skinGrid } from '../worldkit.js';
import { shadeOf } from '../../../gfx/paletteShades.js';
// The checkpoint's painted sheet and its cloth. The cloth is one small grid with a front, a back and a hem, moved by formula: a wave runs from
// the pole to the tails, and `droop` lets it hang. Its colour is a place on the sheet, so grey turns to colour column by column with no second mesh.
export const LEN = 1.12, NOTCH = 0.32, H0 = 0.4, H1 = 0.33, X0 = 0.075;
export const MAIN = { flag: '#ff6a1f', wood: '#e8a558', pole: '#fff6e6' };
const S = 512, R = { on: [0, 0, 256, 183], back: [256, 0, 256, 183], idle: [0, 185, 256, 183], sleeveOn: [260, 187, 120, 100], sleeveIdle: [388, 187, 120, 100], edgeOn: [260, 292, 60, 60], edgeIdle: [388, 292, 60, 60], woodA: [0, 372, 254, 140], woodB: [258, 372, 254, 140] };
const at = (r, u, v) => { const [x, y, w, h] = R[r]; return [(x + 1.5 + clamp(u) * (w - 3)) / S, 1 - (y + 1.5 + (1 - clamp(v)) * (h - 3)) / S]; };
export const woodUV = (i, u, v) => at(i % 2 ? 'woodB' : 'woodA', u, v);

export function sheet(pal = {}) {
  const main = { ...MAIN, ...pal }, sh = (key, hex) => shadeOf(hex, MAIN[key], main[key]);
  return paint('checkpoint:' + main.flag + main.wood, S, S, 0, (g) => {
    g.fillStyle = main.flag; g.fillRect(0, 0, S, S);
    const F = (h) => sh('flag', h), W = (h) => sh('wood', h);
    cloth(g, 'on', [main.flag, F('#e8481c'), F('#ff9440'), F('#b82a22')], '#fff3d2', '#e9c48e', 1);
    cloth(g, 'back', [main.flag, F('#e8481c'), F('#ff9440'), F('#b82a22')], '#fff3d2', '#e9c48e', -1);
    cloth(g, 'idle', ['#b4b6c6', '#9a9bb2', '#c9cbd8', '#77768f'], '#e4e5ec', '#adaec1', 0);
    sleeve(g, 'sleeveOn', '#fff3d2', '#dba873', '#e9c48e'); sleeve(g, 'sleeveIdle', '#e4e5ec', '#9f9fb5', '#adaec1');
    fill(g, 'edgeOn', F('#d23c1c')); fill(g, 'edgeIdle', '#8382a0');
    wood(g, 'woodA', W, 3); wood(g, 'woodB', W, 8);
  }, { repeat: false });
}
const fill = (g, r, c) => { g.fillStyle = c; g.fillRect(...R[r]); };
const box = (g, r, fn) => { const [x, y, w, h] = R[r]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
function cloth(g, r, [base, low, high, deep], cream, creamLow, mark) {
  box(g, r, (w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, high); q.addColorStop(0.3, base); q.addColorStop(0.7, base); q.addColorStop(1, low); g.fillStyle = q; g.fillRect(0, 0, w, h);
    // broad soft folds fanning out of the two corners that are tied to the pole
    g.filter = 'blur(5px)'; g.lineCap = 'round';
    for (const [y0, y1, x1, c, k, a] of [[8, 62, 170, deep, 12, 0.6], [4, 34, 210, high, 12, 0.9], [h - 6, h - 52, 165, deep, 12, 0.55], [h - 4, h - 26, 215, low, 10, 0.7], [h - 12, h - 74, 120, high, 11, 0.8]]) { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = k; g.beginPath(); g.moveTo(-4, y0); g.quadraticCurveTo(x1 * 0.5, mix(y0, y1, 0.35), x1, y1); g.stroke(); }
    g.globalAlpha = 0.55; g.fillStyle = deep; g.fillRect(-6, 0, 20, h); g.globalAlpha = 1; g.filter = 'none';
    // hem: a turned edge with its own light line and a seam shadow inside it, all the way round the swallowtail
    const n = (LEN - NOTCH) / LEN * w, m = h / 2, tip = (h / 2) * (1 - H1 / H0), path = (o) => { g.beginPath(); g.moveTo(-9, o); g.lineTo(w - o * 1.6, tip + o); g.lineTo(n - o * 1.3, m); g.lineTo(w - o * 1.6, h - tip - o); g.lineTo(-9, h - o); };
    g.lineJoin = 'round'; path(6); g.strokeStyle = creamLow; g.lineWidth = 15; g.stroke(); path(5); g.strokeStyle = cream; g.lineWidth = 12; g.stroke(); path(14.5); g.strokeStyle = css(deep, 0.55); g.lineWidth = 3; g.stroke();
    if (mark) { // printed tick, always the right way round
      g.translate(0.36 * w, h * 0.5); g.scale(mark * 1.22, 1.22); g.lineJoin = 'miter'; g.lineCap = 'butt';
      const tick = (c, k, dy) => { g.strokeStyle = c; g.lineWidth = k; g.beginPath(); g.moveTo(-34, -1 + dy); g.lineTo(-10, 23 + dy); g.lineTo(33, -28 + dy); g.stroke(); };
      tick(css(deep, 0.5), 21, 4); tick(cream, 20, 0);
    }
  });
}
function sleeve(g, r, c, low, thread) { box(g, r, (w, h) => {
  g.fillStyle = c; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(low, 0.9)); q.addColorStop(0.14, css(low, 0)); q.addColorStop(0.82, css(low, 0)); q.addColorStop(1, css(low, 1)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = thread; for (const y of [0.13, 0.83]) g.fillRect(0, h * y, w, h * 0.035); }); }
function wood(g, r, W, seed) { box(g, r, (w, h) => { // one mitred side of the foot: the upright skirt below, the sloping board above
  const sk = h * 0.66; const board = (y, hh, a, b) => { const q = g.createLinearGradient(0, y, 0, y + hh); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, y, w, hh); };
  board(0, sk, W('#d08a44'), W('#f0b468')); board(sk, h - sk, W('#d58f48'), W('#b06a34')); g.lineCap = 'round';
  // long tapered grain strokes, a dark one with a light one under it
  const line = (x, y, l, k, c, a) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.4, y - k, x + l, y + 1); g.quadraticCurveTo(x + l * 0.5, y + k * 0.7, x, y); g.fill(); g.globalAlpha = 1; };
  for (const [y, k, x0, x1] of seed === 3 ? [[28, 7, 10, 205], [62, 8, 60, 248], [116, 6, 8, 210]] : [[44, 8, 30, 248], [114, 6, 60, 248]]) { line(x0, y, x1 - x0, k, W('#a8622e'), 0.75); line(x0 + 10, y + 6, x1 - x0 - 30, 5, W('#ffd296'), 0.7); }
  g.filter = 'blur(3px)'; g.fillStyle = W('#7c4424'); g.globalAlpha = 0.8; g.fillRect(-4, 0, 9, h); g.fillRect(w - 5, 0, 9, h); g.fillRect(0, h - 9, w, 14); g.fillRect(0, -4, w, 12); g.filter = 'none';
  g.globalAlpha = 0.9; g.fillStyle = W('#ffd9a0'); g.fillRect(6, sk - 8, w - 12, 5); g.globalAlpha = 0.55; g.fillStyle = W('#8a4d26'); g.fillRect(6, sk - 1, w - 12, 5); g.globalAlpha = 1; }); }

// Eight-sided turned shape: rows of [radius to the flat, y]. Every corner is a narrow cut face.
export function octagon(rows, cut = 0.05) {
  const c8 = Math.tan(Math.PI / 8); return skinGrid(16, rows.length - 1, (u, v) => { const [r, y] = rows[Math.round(v * (rows.length - 1))], i = Math.round(u * 16), a = -Math.floor(i / 2) * TAU / 8, t = (i % 2 ? -1 : 1) * r * c8 * (1 - cut * 2); return V3(Math.sin(a) * r + Math.cos(a) * t, y, Math.cos(a) * r - Math.sin(a) * t); }, { capA: false, capB: true });
}

// ------------------------------------------------------------------ cloth
const NU = 11, SV = [-1, -0.8, -0.4, 0, 0.4, 0.8, 1], NV = SV.length - 1, NS = 10, rowLen = (s) => LEN - NOTCH * (1 - Math.abs(s));
const refs = (() => { const o = []; // [i, j, side, kind, column]
  const quad = (a, b, c, d) => o.push(a, b, c, a, c, d);
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) for (const sd of [1, -1]) { const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a, b, sd, 0, i]); if (sd < 0) p.reverse(); quad(...p); }
  for (let i = 0; i < NU; i++) { quad([i, NV, 1, 1, i], [i + 1, NV, 1, 1, i], [i + 1, NV, -1, 1, i], [i, NV, -1, 1, i]); quad([i, 0, -1, 1, i], [i + 1, 0, -1, 1, i], [i + 1, 0, 1, 1, i], [i, 0, 1, 1, i]); }
  for (let j = 0; j < NV; j++) quad([NU, j, 1, 2, NU - 1], [NU, j, -1, 2, NU - 1], [NU, j + 1, -1, 2, NU - 1], [NU, j + 1, 1, 2, NU - 1]);
  return o; })();
const sleeveRows = [[0.1, -1], [0.09, -0.86], [0.09, 0.86], [0.1, 1]];
const sleeveV = (() => { const o = []; for (let j = 0; j < sleeveRows.length - 1; j++) for (let i = 0; i < NS; i++) { const a = [i, j], b = [i + 1, j], c = [i + 1, j + 1], d = [i, j + 1]; o.push(a, b, c, a, c, d); } return o; })();
export function clothGeometry() {
  const n = refs.length, N = n + sleeveV.length, g = new THREE.BufferGeometry(), on = new Float32Array(N * 2), off = new Float32Array(N * 2);
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * s).fill(k === 'color' ? 1 : 0), s));
  refs.forEach(([i, j, sd, kind], k) => { const s = SV[j], d = i / NU * rowLen(s), u = d / LEN, v = (s * mix(H0, H1, u) / H0 + 1) / 2; on.set(kind ? at('edgeOn', 0.5, 0.5) : at(sd > 0 ? 'on' : 'back', u, v), k * 2); off.set(kind ? at('edgeIdle', 0.5, 0.5) : at('idle', u, v), k * 2); });
  sleeveV.forEach(([i, j], q) => { const k = n + q, [r, y] = sleeveRows[j], a = i / NS * TAU; on.set(at('sleeveOn', i / NS, (y + 1) / 2), k * 2); off.set(at('sleeveIdle', i / NS, (y + 1) / 2), k * 2);
    g.attributes.position.setXYZ(k, Math.sin(a) * r, y * H0, Math.cos(a) * r); g.attributes.normal.setXYZ(k, Math.sin(a), Math.abs(y) > 1 ? Math.sign(y) * 1.5 : 0, Math.cos(a)); });
  Object.assign(CUV, { on, off }); return g;
}
const CUV = {}, P = Array.from({ length: (NU + 1) * (NV + 1) }, () => V3()), N3 = P.map(() => V3()), E = V3(), T = V3(), id = (i, j) => i * (NV + 1) + j, F = new Float32Array(P.length), TH = [0.019, 0.021, 0.013, 0.013, 0.013, 0.021, 0.019];
// droop 0 flying, 1 hanging, below 0 thrown upward. wipe 0 grey, 1 coloured.
export function shapeCloth(g, { droop = 0, wipe = 1, t = 0, wind = 1 }) {
  const D = clamp(droop, -0.6, 1.1), hang = clamp(D), steps = 26, X = [0], Y = [0], dl = LEN / steps;
  for (let k = 0; k < steps; k++) { const d = (k + 0.5) / steps, a = D * (0.5 + 0.3 * sstep(0, 0.45, d)) + (1 - hang) * 0.1 * Math.sin(d * 5 - t * 6.5 - 0.6) * d; const c = mix(0.95, 0.72, hang); X.push(X[k] + Math.cos(a) * dl * c); Y.push(Y[k] - Math.sin(a) * dl * mix(1, 0.62, hang)); }
  const look = (A, d) => { const x = clamp(d / LEN) * steps, i = Math.min(steps - 1, x | 0); return mix(A[i], A[i + 1], x - i); };
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const s = SV[j], d = i / NU * rowLen(s), u = d / LEN, h = mix(H0, H1, u), root = sstep(0, 0.4, u);
    const p1 = d * 8.2 - t * 6.5 + s * 0.45, p2 = d * 10.5 - s * 0.55 - 0.9 + Math.sin(t * 1.6) * 0.25, w1 = Math.sin(p1), w2 = Math.sin(p2);
    const z = root * ((1 - hang) * wind * mix(0.075, 0.13, u) * w1 + hang * 0.085 * w2); F[id(i, j)] = root * mix(w1, w2, hang);
    P[id(i, j)].set(X0 + look(X, d), look(Y, d) + s * h * mix(1, 0.94, hang * root), z); }
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { E.copy(P[id(Math.min(NU, i + 1), j)]).sub(P[id(Math.max(0, i - 1), j)]); T.copy(P[id(i, Math.min(NV, j + 1))]).sub(P[id(i, Math.max(0, j - 1))]); N3[id(i, j)].copy(E).cross(T).normalize(); }
  const { position: p, normal: nn, color: c, uv } = g.attributes, cols = wipe * (NU + 1.5) - 1;
  refs.forEach(([i, j, sd, kind, col], k) => { const q = id(i, j), n = N3[q], h = TH[j] * sd * (i === NU ? 1.2 : 1); p.setXYZ(k, P[q].x + n.x * h, P[q].y + n.y * h, P[q].z + n.z * h);
    if (kind) { E.copy(P[q]).sub(P[kind === 1 ? id(i, j ? NV - 1 : 1) : id(NU - 1, j)]).normalize(); nn.setXYZ(k, E.x, E.y, E.z); } else nn.setXYZ(k, n.x * sd, n.y * sd, n.z * sd);
    const dark = kind ? 0.15 : clamp(0.5 - F[q] * sd * 0.75) * 0.9; c.setXYZ(k, 1 - 0.5 * dark, 1 - 0.74 * dark, 1 - 0.4 * dark); // hollows go cooler and deeper
    const a = col < cols ? CUV.on : CUV.off; uv.setXY(k, a[k * 2], a[k * 2 + 1]); });
  const a = cols > -0.5 ? CUV.on : CUV.off; for (let k = refs.length; k < p.count; k++) uv.setXY(k, a[k * 2], a[k * 2 + 1]);
  for (const b of [p, nn, c, uv]) b.needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null;
}
