import { THREE, M, paint, css, mix, clamp, sstep, rng, TAU, V3, skinGrid } from '../worldkit.js';
import { shadeOf } from '../../../gfx/paletteShades.js';
// The checkpoint's painted sheet and its cloth. The cloth is one small grid with a front, a back and a hem, moved by formula: a wave runs from
// the pole to the tails, and `droop` lets it hang. Its colour is a place on the sheet, so grey turns to colour column by column with no second mesh.
export const LEN = 1.12, NOTCH = 0.32, H0 = 0.4, H1 = 0.33, X0 = 0.075;
export const MAIN = { flag: '#ff6a1f', wood: '#e8a558', pole: '#fff6e6' };
const CREAM = '#fff6e0', S = 512, R = { on: [0, 0, 256, 183], back: [256, 0, 256, 183], idle: [0, 185, 256, 183], sleeveOn: [260, 187, 120, 100], sleeveIdle: [388, 187, 120, 100], edgeOn: [260, 292, 60, 60], edgeIdle: [388, 292, 60, 60], joint: [324, 292, 60, 60], pole: [452, 288, 60, 82], woodA: [0, 372, 254, 140], woodB: [258, 372, 254, 140] };
const at = (r, u, v) => { const [x, y, w, h] = R[r]; return [(x + 1.5 + clamp(u) * (w - 3)) / S, 1 - (y + 1.5 + (1 - clamp(v)) * (h - 3)) / S]; };
export const woodUV = (i, u, v) => at(i % 2 ? 'woodB' : 'woodA', u, v), jointUV = () => at('joint', 0.5, 0.5), poleUV = (u, v) => at('pole', u, v);

export function sheet(pal = {}) {
  const main = { ...MAIN, ...pal }, sh = (key, hex) => shadeOf(hex, MAIN[key], main[key]);
  return paint('checkpoint:' + main.flag + main.wood + main.pole, S, S, 0, (g) => {
    g.fillStyle = main.flag; g.fillRect(0, 0, S, S);
    const F = (h) => sh('flag', h), W = (h) => sh('wood', h);
    cloth(g, 'on', [main.flag, F('#e8481c'), F('#ff9440'), F('#b82a22')], CREAM, '#e8c795', 1);
    cloth(g, 'back', [main.flag, F('#e8481c'), F('#ff9440'), F('#b82a22')], CREAM, '#e8c795', -1);
    cloth(g, 'idle', ['#b4b6c6', '#9a9bb2', '#c9cbd8', '#77768f'], '#e4e5ec', '#adaec1', 0);
    sleeve(g, 'sleeveOn', CREAM, '#dba873', '#e9c48e'); sleeve(g, 'sleeveIdle', '#e4e5ec', '#9f9fb5', '#adaec1');
    fill(g, 'edgeOn', F('#d23c1c')); fill(g, 'edgeIdle', '#a9a8ba');
    fill(g, 'joint', W('#8f5128')); wood(g, 'woodA', W, 3); wood(g, 'woodB', W, 8); pole(g, (h) => sh('pole', h));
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
function wood(g, r, W, seed) { box(g, r, (w, h) => { // one side of the foot: the sloping board in the upper two thirds, the upright skirt below
  const sk = h * 0.66, R = rng(seed);
  const board = (y, hh, a, b) => { const q = g.createLinearGradient(0, y, 0, y + hh); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, y, w, hh); };
  board(0, sk, W('#d9944c'), W('#eaac62')); board(sk, h - sk, W('#d08a45'), W('#b87339'));
  // grain: long streaks along the board, soft at the sides, thinning to nothing at the ends, close to the board's own colour
  const streak = (y, x0, x1, k, c, a) => { const bow = (R() - 0.5) * 3; g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.moveTo(x0, y); g.bezierCurveTo(mix(x0, x1, 0.3), y - k + bow, mix(x0, x1, 0.7), y - k + bow, x1, y); g.bezierCurveTo(mix(x0, x1, 0.7), y + k + bow, mix(x0, x1, 0.3), y + k + bow, x0, y); g.fill(); };
  g.filter = 'blur(1.2px)';
  for (const [y0, y1, n] of [[7, sk - 7, 15], [sk + 7, h - 6, 8]]) for (let i = 0; i < n; i++) { const y = mix(y0, y1, (i + R()) / n), l = w * (0.35 + R() * 0.75), x = -40 + R() * (w - l + 80), dark = R() < 0.6; streak(y, x, x + l, 0.9 + R() * R() * 3.6, W(dark ? '#a8642f' : '#ffd096'), 0.16 + R() * 0.2); }
  // edges: warm shade where the board meets the socket and the ground, one light line along the skirt's upper edge
  g.filter = 'blur(4px)'; g.fillStyle = W('#8a4d26'); g.globalAlpha = 0.6; g.fillRect(-8, h - 7, w + 16, 16); g.fillRect(-8, -8, w + 16, 14); g.fillRect(-8, sk - 7, w + 16, 7);
  g.filter = 'blur(1px)'; g.globalAlpha = 0.75; g.fillStyle = W('#ffd9a0'); g.fillRect(-4, sk + 1, w + 8, 4); g.globalAlpha = 1; g.filter = 'none'; }); }
function pole(g, P) { box(g, 'pole', (w, h) => { // painted all the way round: a broad soft light on the sunny side, honey shade opposite, a little bounce inside the shade
  const q = g.createLinearGradient(0, 0, w, 0); for (const [t, c] of [[0, '#ecd3ab'], [0.2, '#ecd2a8'], [0.31, '#fffaf0'], [0.4, '#fffaf0'], [0.49, '#efd5ad'], [0.6, '#dcb486'], [0.72, '#d9b387'], [0.86, '#e8cda3'], [1, '#ecd3ab']]) q.addColorStop(t, P(c)); g.fillStyle = q; g.fillRect(0, 0, w, h); }); }

// The cloth has its own material: the light parts of the picture (hem, tick) glow warmly in the shade, so cream stays cream while the orange deepens.
export function clothMaterial(tex) {
  if (!tex) return M(0xffffff); if (MATS.has(tex)) return MATS.get(tex); const src = tex.image, H = S / 2, c = document.createElement('canvas'); c.width = c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, H, H); const im = g.getImageData(0, 0, H, H), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]), pale = sstep(0.55, 0.78, lo / (hi || 1)), k = mix(0.7, 1, pale), warm = pale * sstep(8, 26, d[i] - d[i + 2]); d[i] *= k; d[i + 1] *= mix(k, 0.96, warm); d[i + 2] *= mix(k, 0.9, warm); } g.putImageData(im, 0, 0);
  const glow = new THREE.CanvasTexture(c); glow.colorSpace = THREE.SRGBColorSpace; const base = M(0xffffff, { tex, glow: 0.24 }), m = base.clone(); m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey; m.emissiveMap = glow; m.emissiveIntensity = 0.45; MATS.set(tex, m); return m;
}
const MATS = new Map();

// Eight-sided turned shape: rows of [radius to the flat, y]. Every corner is a narrow cut face.
export function octagon(rows, cut = 0.022) {
  const c8 = Math.tan(Math.PI / 8); return skinGrid(16, rows.length - 1, (u, v) => { const [r, y] = rows[Math.round(v * (rows.length - 1))], i = Math.round(u * 16), a = -Math.floor(i / 2) * TAU / 8, t = (i % 2 ? -1 : 1) * r * c8 * (1 - cut * 2); return V3(Math.sin(a) * r + Math.cos(a) * t, y, Math.cos(a) * r - Math.sin(a) * t); }, { capA: false, capB: true });
}

// ------------------------------------------------------------------ cloth
const NU = 18, SV = [-1, -0.82, 0, 0.82, 1], NV = SV.length - 1, NS = 12, rowLen = (s) => LEN - NOTCH * (1 - Math.abs(s));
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
const CUV = {}, P = Array.from({ length: (NU + 1) * (NV + 1) }, () => V3()), N3 = P.map(() => V3()), E = V3(), T = V3(), id = (i, j) => i * (NV + 1) + j, F = new Float32Array(P.length), TH = [0.02, 0.022, 0.013, 0.022, 0.02], STEPS = 36, X = new Float32Array(STEPS + 1), Y = new Float32Array(STEPS + 1);
// droop 0 flying, 1 hanging, below 0 thrown upward. wipe 0 grey, 1 coloured. squash 0..1 bunches the hanging folds.
// Hanging, the two tails close up into one end. The cloth never stretches: whatever length a wave or a fold uses up sideways, and whatever falls, is taken off its reach from the pole.
export function shapeCloth(g, { droop = 0, wipe = 1, t = 0, wind = 1, squash = 0 }) {
  const D = clamp(droop, -0.6, 1.1), hang = clamp(D), dl = LEN / STEPS;
  const wave = (d, s) => { const u = d / LEN, root = sstep(0, 0.45, u); // flying: one broad wave. hanging: two broad folds that lean toward the upper corner, all but still
    const w1 = Math.sin(d * 5.6 - t * 5.6 + s * 0.35), w2 = Math.sin(d * 8.6 + s * 0.5 - 0.4 + Math.sin(t * 1.6) * 0.2); return [root * ((1 - hang) * wind * mix(0.07, 0.125, u) * w1 + hang * (0.08 + 0.035 * squash) * w2), root * mix(w1, w2, hang)]; };
  X[0] = Y[0] = 0; for (let k = 0; k < STEPS; k++) { const d = (k + 0.5) / STEPS, a = D * (0.6 + 0.5 * sstep(0, 0.3, d)) + (1 - hang) * 0.09 * Math.sin(d * 4 - t * 5.6 - 0.6) * d, dz = (wave((k + 1) * dl, 0)[0] - wave(k * dl, 0)[0]) / dl;
    X[k + 1] = X[k] + Math.sqrt(Math.max(0.1, Math.cos(a) ** 2 - dz * dz)) * dl; Y[k + 1] = Y[k] - Math.sin(a) * dl * mix(1, 0.72 - 0.2 * squash, hang); }
  const look = (A, d) => { const x = clamp(d / LEN) * STEPS, i = Math.min(STEPS - 1, x | 0); return mix(A[i], A[i + 1], x - i); };
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const s = SV[j], d = i / NU * mix(rowLen(s), 0.98 + 0.03 * s * s, hang), u = d / LEN, h = mix(H0, H1, u), [z, f] = wave(d, s); F[id(i, j)] = f;
    P[id(i, j)].set(X0 + look(X, d), look(Y, d) + s * h * mix(1, 0.4, hang * sstep(0.1, 1, u)), z); }
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { E.copy(P[id(Math.min(NU, i + 1), j)]).sub(P[id(Math.max(0, i - 1), j)]); T.copy(P[id(i, Math.min(NV, j + 1))]).sub(P[id(i, Math.max(0, j - 1))]); N3[id(i, j)].copy(E).cross(T).normalize(); }
  const { position: p, normal: nn, color: c, uv } = g.attributes, cols = wipe * (NU + 1.5) - 1;
  refs.forEach(([i, j, sd, kind, col], k) => { const q = id(i, j), n = N3[q], h = TH[j] * sd * (i === NU ? 1.2 : 1); p.setXYZ(k, P[q].x + n.x * h, P[q].y + n.y * h, P[q].z + n.z * h);
    if (kind) { E.copy(P[q]).sub(P[kind === 1 ? id(i, j ? NV - 1 : 1) : id(NU - 1, j)]).normalize(); nn.setXYZ(k, E.x, E.y, E.z); } else nn.setXYZ(k, n.x * sd, n.y * sd, n.z * sd);
    const dark = kind ? 0.15 : clamp(0.5 - F[q] * sd * 0.6) * 0.9, w = col < cols ? 1 : 0; c.setXYZ(k, 1 - mix(0.48, 0.08, w) * dark, 1 - mix(0.47, 0.17, w) * dark, 1 - mix(0.36, 0.18, w) * dark); // hollows go deeper red on the orange, slate on the grey
    const a = col < cols ? CUV.on : CUV.off; uv.setXY(k, a[k * 2], a[k * 2 + 1]); });
  const a = cols > -0.5 ? CUV.on : CUV.off; for (let k = refs.length; k < p.count; k++) uv.setXY(k, a[k * 2], a[k * 2 + 1]);
  for (const b of [p, nn, c, uv]) b.needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null;
}
