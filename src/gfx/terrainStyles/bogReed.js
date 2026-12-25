// Bog, Reeds: a floor of trodden sedge, pale gold and green, with a ragged straw fringe hanging over the edge. Stepped: tiers of thatch, each
// flaring out over the next. Strata: wattle, long rods woven round stakes. Reeds and bulrushes stand on top.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';
import { Shapes, stand, plantMaterial, groundMaterial, edges, lin, smooth } from './bogKit.js';

const SEDGE = '#dcc650', STRAW = { v1: '#a8794a', v2: '#d9b05c' };
const wrap = (S, H, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) draw(ox, oy); };

// Trodden sedge: flat bundles of long blades lying across one another every way, soft and close in tone
function laid() {
  return canvas(512, 512, (g, S) => {
    const R = rng(13); g.fillStyle = '#d2bd4a'; g.fillRect(0, 0, S, S); softField(g, S, 5, 40, 40, 100, ['#e6d162', '#bdb545'], '50'); g.lineCap = 'round';
    const tones = ['#dec852', '#e8d265', '#cdbf4a', '#f0dc7c', '#bfb947', '#e2cb58'];
    for (let i = 0; i < 520; i++) { const x = R() * S, y = R() * S, a = R() * 6.2832, n = 4 + (R() * 4 | 0), l = 34 + R() * 44, bend = (R() - 0.5) * 18, c = Math.cos(a), s = Math.sin(a);
      for (let k = 0; k < n; k++) { const o = (k - n / 2) * 4.2, d = (R() - 0.5) * 16, col = tones[R() * tones.length | 0], q = (t, w) => [x + c * t - s * w, y + s * t + c * w], p0 = q(d, o), p1 = q(l / 2 + d, o + bend), p2 = q(l + d, o * 0.7);
        wrap(S, S, (ox, oy) => { if (x + ox < -100 || x + ox > S + 100 || y + oy < -100 || y + oy > S + 100) return; g.globalAlpha = 0.13; g.strokeStyle = '#7c7422'; g.lineWidth = 5.4; g.beginPath(); g.moveTo(p0[0] + ox, p0[1] + oy + 1); g.quadraticCurveTo(p1[0] + ox, p1[1] + oy + 1, p2[0] + ox, p2[1] + oy + 1); g.stroke();
          g.globalAlpha = 0.62; g.strokeStyle = col; g.lineWidth = 3.2; g.beginPath(); g.moveTo(p0[0] + ox, p0[1] + oy); g.quadraticCurveTo(p1[0] + ox, p1[1] + oy, p2[0] + ox, p2[1] + oy); g.stroke(); }); } }
    g.globalAlpha = 1; soften(g, S, S, 0.9);
  });
}
// Thatch: a crowd of fine upright stems. They are drawn in the shader, from noise stretched up and down, so that they stand straight on every
// side and run round a corner without a seam or a smear; the painting under them is nearly plain. White = the tier's own colour
function thatch() { return canvas(256, 256, (g, S) => { g.fillStyle = '#f3ecdd'; g.fillRect(0, 0, S, S); softField(g, S, 17, 30, 20, 60, ['#ffffff', '#e2d3b4'], '50'); soften(g, S, S, 2); }); }
const STEMS = { key: 'thatchStems', glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float side = 1.0 - smoothstep(0.55, 0.9, abs(n.y)), px = length(fwidth(p)), far = 1.0 - smoothstep(0.012, 0.05, px);
  vec3 q = p + 0.05 * vec3(sin(p.y * 2.1 + p.z), 0.0, sin(p.y * 1.7 + p.x)); // the stems lean a little
  float a = tbN(q * vec3(5.3, 0.55, 5.3)), b = tbN(q * vec3(14.0, 0.6, 14.0) + 9.0), s = tbN(q * vec3(31.0, 0.8, 31.0) + 21.0);
  float k = (a - 0.5) * 0.24 + (smoothstep(0.15, 0.85, b) - 0.5) * 0.36 + far * (smoothstep(0.2, 0.8, s) - 0.5) * 0.44; return c * mix(vec3(1.0), vec3(1.0 + k * 0.85, 1.0 + k, 1.0 + k * 1.25), side); }` };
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
const straw = groundMaterial((shift) => { const m = terrainMaterial({ color: '#ecd06a', shift, shade: [0.8, 1, 1.3] }); m.emissive.set(0x3a2e0c); return m; });
function fringe(list, K, shift) {
  const S = new Shapes(), total = list.reduce((a, e) => a + e.end - e.start, 0), tooth = Math.max(0.17, total / 700);
  for (const e of list) { if (e.end - e.start < 0.4) continue; const R = rng(e.line), rings = [], cols = [], tips = [e.start]; // bundles of uneven width, wide ones long, thin ones short
    while (tips[tips.length - 1] < e.end) tips.push(tips[tips.length - 1] + tooth * (0.55 + 1.1 * R() * R() + 0.25 * R())); const k0 = (e.end - e.start) / (tips[tips.length - 1] - e.start), n = tips.length - 1;
    // tucked up inside the sedge at the top, out of sight; it leans back towards the wall as it hangs
    const at = (q, tip, d, c) => { rings.push([e.rim(q, -0.09, e.lip + 0.12), e.rim(q, -0.065, e.lip - 0.015), e.rim(tip, -0.08 - 0.10 * d, e.lip - d), e.rim(q, -0.15, e.lip + 0.06)]); cols.push([[0.75, 0.75, 0.75], [c, c, c], [c * 1.2, c * 1.2, c * 1.2], [0.5, 0.5, 0.5]]); };
    for (let i = 0; i <= n; i++) { const s = e.start + (tips[i] - e.start) * k0, wide = Math.min(1.6, ((tips[Math.min(n, i + 1)] - tips[Math.max(0, i - 1)]) / 2) / tooth), swell = 0.55 + 0.45 * Math.sin(s * 1.3 + e.line % 7) * Math.cos(s * 0.47), bare = i === 0 && !e.turns[0] || i === n && !e.turns[1] ? 0.3 : 1, long = Math.min(e.drop * 0.6, (0.12 + (0.10 + 0.20 * swell) * wide * (0.6 + 0.6 * R()) + (R() < 0.1 ? 0.16 : 0)) * bare);
      at(s, s + 0.07 * (R() - 0.5), long, 0.92 + 0.16 * R()); if (i < n) { const m = e.start + (tips[i] + (tips[i + 1] - tips[i]) * (0.35 + 0.3 * R()) - e.start) * k0; at(m, m, 0.045 + long * (0.12 + 0.16 * R()), 0.84); } }
    S.add(rings, cols); }
  for (let i = 0; i < S.nor.length; i += 3) { const [x, y, z] = [S.nor[i], 0.35 + 0.3 * Math.abs(S.nor[i + 1]), S.nor[i + 2]], l = Math.hypot(x, y, z); S.nor[i] = x / l; S.nor[i + 1] = y / l; S.nor[i + 2] = z / l; } // straw takes the light all along, even where it leans in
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
  cover: { paint: laid, patch: 4.6, tint: { warm: [1.08, 1.0, 0.95], cool: [0.74, 1.0, 0.86], soft: [0.2, 0.8] }, glow: 0x2a2208, material: { shade: [0.7, 0.92, 1.1] } },
  sides: { tint: { warm: [1.05, 1.02, 0.96], cool: [0.88, 0.86, 0.84], freq: [1 / 6, 1 / 3, 1 / 6] }, glow: 0x2a1c0c, grain: cutEnds,
    v1: { paint: () => wattle(), plain: () => wattle(true) },
    // each tier leans out towards its foot, like a skirt
    v2: { paint: thatch, material: { paint: STEMS }, layers: [[1.0, 0, '#d9b05c'], [0.95, 0.03, '#e3be6c'], [1.1, 0, '#cfa352'], [0.9, 0.03, '#ddb562']] },
    join: (f, h, b, y, layer) => { const g = layer < 0 ? f : f + b * 0.8 * smooth(y * 1.1); return Math.sqrt(g * g + h * h) - b; },
  },
  blades: { density: 0.11, max: 190, margin: 0.4, draw: reeds, material: plantMaterial },
  dress: ({ runs, K, seed, shift }) => fringe(edges(runs, K, seed, 0.3), K, shift.cover),
};
