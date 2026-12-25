// Bog, Reeds: a floor of trodden sedge, pale gold and green, with a ragged straw fringe hanging over the edge. Stepped: tiers of thatch, each
// flaring out over the next. Strata: wattle, long rods woven round stakes. Reeds and bulrushes stand on top.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';
import { Shapes, stand, plantMaterial, groundMaterial, edges, lin, smooth } from './bogKit.js';

const SEDGE = '#c4bb52', STRAW = { v1: '#a8794a', v2: '#d9b05c' };
const wrap = (S, H, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) draw(ox, oy); };

// Trodden sedge: flat bundles of long blades lying across one another every way, soft and close in tone
function laid() {
  return canvas(512, 512, (g, S) => {
    const R = rng(13); g.fillStyle = '#b8b04b'; g.fillRect(0, 0, S, S); softField(g, S, 5, 40, 40, 100, ['#cfc25c', '#a4a644'], '50'); g.lineCap = 'round';
    const tones = ['#c6bc53', '#d0c45f', '#b6b24a', '#dccc6e', '#a8aa45', '#cabd55'];
    for (let i = 0; i < 520; i++) { const x = R() * S, y = R() * S, a = R() * 6.2832, n = 4 + (R() * 4 | 0), l = 34 + R() * 44, bend = (R() - 0.5) * 18, c = Math.cos(a), s = Math.sin(a);
      for (let k = 0; k < n; k++) { const o = (k - n / 2) * 4.2, d = (R() - 0.5) * 16, col = tones[R() * tones.length | 0], q = (t, w) => [x + c * t - s * w, y + s * t + c * w], p0 = q(d, o), p1 = q(l / 2 + d, o + bend), p2 = q(l + d, o * 0.7);
        wrap(S, S, (ox, oy) => { if (x + ox < -100 || x + ox > S + 100 || y + oy < -100 || y + oy > S + 100) return; g.globalAlpha = 0.16; g.strokeStyle = '#5c6424'; g.lineWidth = 5.4; g.beginPath(); g.moveTo(p0[0] + ox, p0[1] + oy + 1); g.quadraticCurveTo(p1[0] + ox, p1[1] + oy + 1, p2[0] + ox, p2[1] + oy + 1); g.stroke();
          g.globalAlpha = 0.62; g.strokeStyle = col; g.lineWidth = 3.2; g.beginPath(); g.moveTo(p0[0] + ox, p0[1] + oy); g.quadraticCurveTo(p1[0] + ox, p1[1] + oy, p2[0] + ox, p2[1] + oy); g.stroke(); }); } }
    g.globalAlpha = 1; soften(g, S, S, 0.9);
  });
}
// Thatch: a crowd of fine upright stems, a little uneven, with a soft shade between one armful and the next. White = the tier's own colour
function thatch() {
  return canvas(512, 512, (g, S) => {
    const R = rng(17); g.fillStyle = '#e6dfd0'; g.fillRect(0, 0, S, S); let x = 0; const cols = []; while (x < S - 30) { const w = 44 + R() * 46; cols.push([x, w]); x += w; } const k = S / x; g.lineCap = 'round';
    for (let i = 0; i < 2600; i++) { const a = R() * S, y = R() * S, l = 26 + R() * 74, d = (R() - 0.5) * 9, t = R(); g.strokeStyle = t < 0.42 ? 'rgba(255,252,236,0.42)' : t < 0.8 ? 'rgba(196,160,104,0.30)' : 'rgba(120,78,44,0.26)'; g.lineWidth = 1.8 + R() * 1.6; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (y + oy > S + 5 || y + oy + l < -5 || a + ox < -14 || a + ox > S + 14) continue; g.beginPath(); g.moveTo(a + ox, y + oy); g.lineTo(a + ox + d, y + oy + l); g.stroke(); } }
    for (const [x0] of cols) for (const ox of [0, S]) { const X = x0 * k + ox, gr = g.createLinearGradient(X - 9, 0, X + 9, 0); gr.addColorStop(0, 'rgba(96,58,34,0)'); gr.addColorStop(0.5, 'rgba(96,58,34,0.26)'); gr.addColorStop(1, 'rgba(96,58,34,0)'); g.fillStyle = gr; g.fillRect(X - 9, 0, 18, S); }
    soften(g, S, S, 0.7);
  });
}
// Wattle: rods as thick as an arm, woven in front of one stake and behind the next, row by row the other way round
function wattle(plain = false) {
  if (plain) return canvas(8, 8, (g) => { g.fillStyle = '#a8794a'; g.fillRect(0, 0, 8, 8); });
  return canvas(512, 512, (g, S) => {
    const im = g.createImageData(S, S), D = im.data, R = rng(23), ROWS = 22, POSTS = 6, h = S / ROWS, w = S / POSTS, tone = Array.from({ length: ROWS }, () => [R(), R(), R() * 6.28]), wood = [[176, 126, 76], [150, 104, 64], [196, 148, 92]], stake = [128, 88, 58];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let best = -1, c = null;
      for (let d = -1; d <= 1; d++) { const row = Math.floor(y / h) + d, r = (row % ROWS + ROWS) % ROWS, [t, u, ph] = tone[r], over = Math.cos((x / w + 0.5 + r) * Math.PI), v = (y - (row + 0.5) * h - Math.sin(x / S * 6.2832 * 2 + ph) * 1.6) / (h * 0.62); if (Math.abs(v) >= 1) continue;
        const up = Math.sqrt(1 - v * v), z = up * 0.55 + over * 0.6; if (z > best) { best = z; const a = wood[(t * 3) | 0], grain = Math.sin(v * 7 + u * 9 + Math.sin(x / S * 6.2832 * 3 + ph) * 0.9) * 0.05, k = (0.62 + 0.36 * up - v * 0.16 + 0.1 * over + grain) * (0.94 + u * 0.12); c = a.map((q) => q * k); } }
      const px = (x / w) % 1, s = (px - 0.5) / 0.21; if (Math.abs(s) < 1) { const up = Math.sqrt(1 - s * s), z = 0.02 + up * 0.42; if (z > best) { best = z; c = stake.map((q) => q * (0.55 + 0.42 * up)); } }
      if (!c || best < -0.05) c = [74, 48, 38]; const i = (y * S + x) * 4; for (let k = 0; k < 3; k++) D[i + k] = c[k]; D[i + 3] = 255; }
    g.putImageData(im, 0, 0); soften(g, S, S, 0.9);
  });
}
// Stems cut across: a crowd of small pale rounds. Mid grey changes nothing
function cutEnds() {
  return canvas(512, 512, (g, S) => { const R = rng(31); g.fillStyle = '#6a6460'; g.fillRect(0, 0, S, S); const N = 26, c = S / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5 + (j & 1) * 0.5 + (R() - 0.5) * 0.35) * c, y = (j + 0.5 + (R() - 0.5) * 0.35) * c, r = 8 + R() * 2.4, m = 124 + R() * 24; wrap(S, S, (ox, oy) => { g.fillStyle = `rgb(${m},${m - 3},${m - 8})`; g.beginPath(); g.arc(x + ox, y + oy, r, 0, 6.2832); g.fill(); g.fillStyle = `rgb(${m - 22},${m - 26},${m - 30})`; g.beginPath(); g.arc(x + ox, y + oy, r * 0.34, 0, 6.2832); g.fill(); }); }
    soften(g, S, S, 1.3); });
}

// Straw hanging over the lip: one ragged strip along every free edge, in teeth of uneven length
const straw = groundMaterial((shift) => { const m = terrainMaterial({ color: '#c9bd5c', shift, shade: [0.9, 1, 1.2] }); m.emissive.set(0x1c1a08); return m; });
function fringe(list, K, shift) {
  const S = new Shapes(); const total = list.reduce((a, e) => a + e.end - e.start, 0), tooth = Math.max(0.18, total / 700);
  for (const e of list) { const L = e.end - e.start; if (L < 0.4) continue; const n = Math.max(4, Math.round(L / tooth)), w = L / n, rings = [], cols = [], R = rng(e.line);
    for (let i = 0; i <= n; i++) { const s = e.start + i * w, swell = 0.6 + 0.4 * Math.sin(s * 1.3 + e.line % 7) * Math.cos(s * 0.47), edge = i === 0 && !e.turns[0] || i === n && !e.turns[1] ? 0.25 : 1, long = Math.min(e.drop * 0.6, (0.16 + 0.3 * R() * swell + (R() < 0.14 ? 0.2 : 0)) * edge), k = 0.9 + 0.22 * R();
      // tucked up inside the sedge at the top, out of sight; it leans back towards the wall as it hangs
      const at = (q, d, c) => { const tip = q + (c ? 0.05 * (R() - 0.5) : 0); rings.push([e.rim(q, -0.07, e.lip + 0.1), e.rim(q, -0.055, e.lip - 0.02), e.rim(tip, -0.075 - 0.09 * d, e.lip - d), e.rim(q, -0.14, e.lip + 0.06)]); cols.push([[0.7, 0.7, 0.7], [0.88 * k, 0.88 * k, 0.88 * k], c ? [1.22, 1.22, 1.22] : [0.6, 0.6, 0.6], [0.45, 0.45, 0.45]]); };
      at(s, long, true); if (i < n) at(s + w * (0.4 + 0.2 * R()), 0.06 + 0.03 * R(), false); }
    S.add(rings, cols); }
  return S.mesh(straw(shift), 'straw-fringe');
}

// Reeds: a few tall blades, and now and then a bulrush among them
const GREEN = [lin('#5f7f2a'), lin('#a8bd4e')], DRY = [lin('#a08a3c'), lin('#dcc873')], HEAD = [lin('#5b3324'), lin('#7c4a30')], TIP = lin('#c9a35c');
const reeds = stand((S, R) => {
  const turn = R() * 6.28, n = 4 + (R() * 3 | 0), rush = R() < 0.5 ? 1 + (R() * 2 | 0) : 0;
  for (let i = 0; i < n; i++) { const a = turn + i / n * 6.28 + R() * 0.5; S.leaf([Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], a, 0.34 + 0.4 * R(), 0.095, 0.35 + 0.45 * R(), ...(R() < 0.3 ? DRY : GREEN)); }
  for (let i = 0; i < rush; i++) { const a = turn + 1.2 + i * 2.6, h = 0.78 + 0.22 * R(), o = 0.05 + 0.08 * R(), x = Math.cos(a) * o, z = Math.sin(a) * o; S.tube([[x * 0.3, -0.05, z * 0.3], [x, h, z]], [[0.026, GREEN[0]], [0.022, GREEN[1]]], 5);
    S.turned([x, h, z], [[-0.03, 0, HEAD[0]], [0, 0.056, HEAD[0]], [0.05, 0.07, HEAD[1]], [0.2, 0.07, HEAD[1]], [0.25, 0.05, HEAD[0]], [0.27, 0.018, TIP], [0.38, 0, TIP]], 7, a); }
}, 0.5);

export default {
  id: 'bogReed', label: 'Bog: Reeds', words: { cover: 'Sedge', earth: 'Straw' }, vary: { label: 'Sides', v2: { label: 'Thatch' }, v1: { label: 'Wattle' } },
  design: { cover: SEDGE, earth: STRAW },
  shape: { overhang: 0.2, capT: 0.44, capR: 0.36, capBevel: 0.16, bodyR: 0.3, bodyBevel: 0.17, bandM: 4 },
  lipShade: 0.64, sideTop: 1.04, sideBottom: 0.8,
  cover: { paint: laid, patch: 4.6, tint: { warm: [1.12, 1.0, 0.95], cool: [0.8, 0.96, 0.92], soft: [0.2, 0.8] }, glow: 0x100f04, material: { shade: [0.85, 0.9, 1.1] } },
  sides: { tint: { warm: [1.05, 1.02, 0.96], cool: [0.88, 0.86, 0.84], freq: [1 / 6, 1 / 3, 1 / 6] }, glow: 0x2a1c0c, grain: cutEnds,
    v1: { paint: () => wattle(), plain: () => wattle(true) },
    // each tier leans out towards its foot, like a skirt
    v2: { paint: thatch, layers: [[1.0, 0, '#d9b05c'], [0.95, 0.03, '#e3be6c'], [1.1, 0, '#cfa352'], [0.9, 0.03, '#ddb562']] },
    join: (f, h, b, y, layer) => { const g = layer < 0 ? f : f + b * 0.8 * smooth(y * 1.1); return Math.sqrt(g * g + h * h) - b; },
  },
  blades: { density: 0.11, max: 190, margin: 0.4, draw: reeds, material: plantMaterial },
  dress: ({ runs, K, seed, shift }) => fringe(edges(runs, K, seed, 0.3), K, shift.cover),
};
