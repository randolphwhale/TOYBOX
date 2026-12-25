// Bog, Peat: a carpet of wine-red bog moss, going to olive in places, over dark, wet peat. Stepped: the bank as turf cutters leave it, shelf by shelf, with the
// marks of the spade. Strata: the old bank, with the ends of trees that sank into it long ago. Cotton grass stands on top.
import * as THREE from 'three';
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { Shapes, stand, plantMaterial, edges, along, lin } from './bogKit.js';

const MOSS = '#b95345', PEAT = { v1: '#7a4c38', v2: '#7a4e3b' };
const wrap = (S, H, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) draw(ox, oy); };

// Bog moss from above: small soft stars, crowded so that they touch, each with a paler heart
function stars() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = '#a84a40'; g.fillRect(0, 0, S, S); softField(g, S, 7, 60, 30, 80, ['#bd5f45', '#984042', '#b25040'], '50');
    const R = rng(19), N = 27, c = S / N, tones = ['#ba5446', '#b44e45', '#c25c49', '#ae4a45', '#c6644b'], spots = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) spots.push([(i + 0.5 + (R() - 0.5) * 0.8) * c, (j + 0.5 + (R() - 0.5) * 0.8) * c, R()]);
    spots.sort((a, b) => a[2] - b[2]); g.lineCap = 'round';
    for (const [x, y] of spots) { const n = 7 + (R() * 3 | 0), r = 9.5 + R() * 5, turn = R() * 6.28, col = tones[R() * tones.length | 0], arms = Array.from({ length: n }, (_, i) => [turn + (i + (R() - 0.5) * 0.35) / n * 6.2832, r * (0.82 + 0.3 * R())]);
      wrap(S, S, (ox, oy) => { const X = x + ox, Y = y + oy; if (X < -24 || X > S + 24 || Y < -24 || Y > S + 24) return;
        g.fillStyle = 'rgba(104,26,44,0.15)'; g.beginPath(); g.arc(X, Y, r * 1.12, 0, 6.2832); g.fill();
        g.strokeStyle = col; g.lineWidth = 4.4; for (const [a, l] of arms) { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }
        g.fillStyle = 'rgba(214,128,104,0.30)'; g.beginPath(); g.arc(X, Y, r * 0.36, 0, 6.2832); g.fill(); }); }
    soften(g, S, S, 1.1);
  });
}
// The spade's marks: tall narrow cuts side by side, each a flat face a little lighter at its top, slipping up or down from its neighbour
function spade() {
  return canvas(512, 512, (g, S) => {
    const R = rng(29); g.fillStyle = '#e6e0de'; g.fillRect(0, 0, S, S); let x = 0; const cols = []; while (x < S - 34) { const w = 58 + R() * 30; cols.push([x, w]); x += w; } const k = S / x;
    for (const [x0, w0] of cols) { const X = x0 * k, w = w0 * k, n = 3 + (R() * 2 | 0), off = R() * S; let y = 0; const hs = Array.from({ length: n }, () => 0.7 + R() * 0.6), sum = hs.reduce((a, b) => a + b); 
      for (const h0 of hs) { const h = h0 / sum * S, Y = off + y, t = 226 + (R() - 0.5) * 24, lean = (R() - 0.5) * 7; y += h;
        for (const oy of [-S, 0, S]) for (const ox of [-S, 0, S]) { const gr = g.createLinearGradient(0, Y + oy, 0, Y + oy + h); gr.addColorStop(0, `rgb(${t + 20},${t + 15},${t + 11})`); gr.addColorStop(0.22, `rgb(${t},${t - 3},${t - 4})`); gr.addColorStop(1, `rgb(${t - 26},${t - 30},${t - 28})`);
          g.fillStyle = gr; g.beginPath(); g.moveTo(X + ox + 2, Y + oy + 3); g.lineTo(X + ox + w - 2, Y + oy + 3 + lean); g.lineTo(X + ox + w - 2, Y + oy + h - 1 + lean); g.quadraticCurveTo(X + ox + w / 2, Y + oy + h + 5, X + ox + 2, Y + oy + h - 1); g.closePath(); g.fill();
          g.fillStyle = 'rgba(60,36,40,0.20)'; g.fillRect(X + ox - 1.6, Y + oy, 3.2, h); } } }
    soften(g, S, S, 1.7);
  });
}
// The old bank: thick soft layers, almost black to warm brown, with pale threads of moss that never rotted away
function bank(plain = false) {
  return canvas(plain ? 8 : 512, 1024, (g, S, H) => {
    const R = rng(37), tones = ['#7a4c38', '#663e2f', '#8e5c40', '#5a372e', '#724734', '#855234'], bands = []; let y = 0, prev = -1;
    while (y < H) { const h = 24 + R() * 42; let c; do { c = R() * tones.length | 0; } while (c === prev); prev = c; bands.push([y, tones[c], R() * 6.28, R() * 6.28]); y += h; } const k = H / y;
    g.fillStyle = tones[0]; g.fillRect(0, 0, S, H); const wave = (x, p, q) => (plain ? 0 : Math.sin(x / S * 6.2832 + p) * 6 + Math.sin(x / S * 18.85 + q) * 2);
    for (const [y0, c, p, q] of bands) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= S; x += 8) g.lineTo(x, y0 * k + wave(x, p, q)); g.lineTo(S, H); g.closePath(); g.fill(); }
    if (plain) return; g.lineCap = 'round';
    for (let i = 0; i < 240; i++) { const x = R() * S, yy = R() * H, l = 26 + R() * 60, b = (R() - 0.5) * 8; g.strokeStyle = R() < 0.62 ? 'rgba(206,140,92,0.24)' : 'rgba(40,20,22,0.26)'; g.lineWidth = 1.6 + R() * 1.8; wrap(S, H, (ox, oy) => { g.beginPath(); g.moveTo(x + ox, yy + oy); g.quadraticCurveTo(x + ox + l / 2, yy + oy + b, x + ox + l, yy + oy); g.stroke(); }); }
    soften(g, S, H, 1.3);
  });
}
function crumb() { // peat cut flat. Mid grey changes nothing
  return canvas(512, 512, (g, S) => { g.fillStyle = '#7e7c7c'; g.fillRect(0, 0, S, S); softField(g, S, 53, 80, 26, 80, ['#a08c80', '#5c5456', '#8e8078'], '44');
    const R = rng(59); for (let i = 0; i < 70; i++) { const x = R() * S, y = R() * S, a = R() * 6.28, l = 12 + R() * 18; g.strokeStyle = R() < 0.6 ? 'rgba(190,156,128,0.32)' : 'rgba(52,40,44,0.3)'; g.lineWidth = 2.4; g.lineCap = 'round'; wrap(S, S, (ox, oy) => { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l / 2 + 4, y + oy + Math.sin(a) * l / 2 - 4, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }); }
    soften(g, S, S, 1.2); });
}

// Cotton grass: a few low leaves and one to three nodding white tufts
const LEAF = [lin('#7c7a2c'), lin('#b9b04a')], COTTON = [lin('#cfc6b4'), lin('#fbf6ea'), lin('#ffffff')];
const cotton = stand((S, R) => {
  const n = 3 + (R() * 2 | 0), turn = R() * 6.28; for (let i = 0; i < n; i++) S.leaf([0, 0, 0], turn + i / n * 6.28 + R() * 0.6, 0.26 + 0.16 * R(), 0.085, 0.5 + 0.4 * R(), ...LEAF);
  const m = 1 + (R() * 3 | 0); for (let i = 0; i < m; i++) { const a = turn + 1 + i * 2.3 + R(), h = 0.44 + 0.2 * R(), o = 0.06 + 0.16 * R(), c = Math.cos(a), s = Math.sin(a), top = [c * o, h, s * o];
    S.tube([[c * 0.03, -0.04, s * 0.03], [c * o * 0.4, h * 0.6, s * o * 0.4], top], [[0.024, LEAF[0]], [0.02, LEAF[1]], [0.018, LEAF[1]]], 4);
    const r = 0.095 + 0.03 * R(), down = r * 0.6; S.turned([top[0] + c * 0.03, top[1] - down, top[2] + s * 0.03], [[-r * 0.75, 0, COTTON[0]], [-r * 0.45, r * 0.72, COTTON[0]], [r * 0.1, r, COTTON[1]], [r * 0.75, r * 0.72, COTTON[2]], [r * 1.12, 0, COTTON[2]]], 7, R() * 6); }
}, 0.35);

// The end of a sunken tree sticking out of the bank: dark bark, pale wood with two rings
const BARK = lin('#4a3029'), WOOD = [lin('#c08d58'), lin('#8a5a38'), lin('#d3a368'), lin('#9c6a42')];
function oldWood(list) {
  const S = new Shapes(); let left = 70;
  for (const e of list) along(e, 2.3, 0.35, 3, (s, R) => { const deep = e.drop; if (deep < 1.1 || R() < 0.22 || !left--) return; const r = Math.min(0.16 + 0.17 * R(), deep * 0.17), y = e.lip - 0.35 - r - R() * (deep - 0.75 - 2 * r), out = 0.1 + 0.12 * R(), turn = R() * 6.28, tilt = (R() - 0.5) * 0.35, sag = 0.1 * R(), N = 11;
    const ring = (o, k) => Array.from({ length: N }, (_, i) => { const q = turn + i / N * 6.2832, w = r * k * (1 + 0.07 * Math.sin(q * 3 + turn)), a = Math.cos(q) * w, b = Math.sin(q) * w; return e.pt(s + a + tilt * o, o + a * tilt * 0.4 - b * sag, y + b - sag * o); });
    S.add([ring(-0.25, 1.08), ring(out - 0.02, 1), ring(out + 0.012, 0.9), ring(out + 0.02, 0.8), ring(out + 0.02, 0.56), ring(out + 0.022, 0.46), ring(out + 0.022, 0.2), [e.pt(s + tilt * out, out + 0.022, y - sag * out)]], [BARK, BARK, BARK, WOOD[0], WOOD[0], WOOD[1], WOOD[2], WOOD[3]]); });
  return S.mesh(plantMaterial(), 'old-wood');
}

export default {
  id: 'bogPeat', label: 'Bog: Peat', words: { cover: 'Moss', earth: 'Peat' }, vary: { label: 'Bank', v2: { label: 'Cut' }, v1: { label: 'Old wood' } },
  design: { cover: MOSS, earth: PEAT },
  shape: { overhang: 0.18, capT: 0.5, capR: 0.42, capBevel: 0.23, bodyR: 0.2, bodyBevel: 0.09 },
  lipShade: 0.6, sideTop: 1.08, sideBottom: 0.8,
  cover: { paint: stars, patch: 5, tint: { warm: [0.62, 2.75, 0.9], cool: [1.06, 0.86, 1.06], soft: [0.34, 0.86] }, glow: 0x160608, material: { shade: [0.75, 0.95, 0.9] } },
  sides: { tint: { warm: [1.06, 1.02, 0.96], cool: [0.86, 0.84, 0.9], freq: [1 / 7, 1 / 2, 1 / 7] }, glow: 0x2a1711, grain: crumb,
    v1: { paint: () => bank(), plain: () => bank(true) },
    v2: { paint: spade, layers: [[1.35, 0, '#865540'], [1.0, 0.1, '#986348'], [1.6, 0.02, '#7a4e3b'], [1.1, 0.11, '#8f5d44'], [1.45, 0.05, '#80513d']] } },
  blades: { density: 0.09, max: 170, margin: 0.4, draw: cotton, material: plantMaterial },
  dress: ({ runs, K, seed, mode }) => (mode === 'v1' ? oldWood(edges(runs, K, seed)) : null),
};
