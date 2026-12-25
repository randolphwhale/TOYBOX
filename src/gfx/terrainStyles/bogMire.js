// Bog, Mire: smooth, wet, plum-dark mud with shallow pools in it, so soft that it runs over the edge in fat drips. Stepped: the mud slumps in
// plump rolls. Strata: a firm bank with shelves of fungus. Small toadstools of the same kind stand on top.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';
import { Shapes, stand, plantMaterial, groundMaterial, edges, along, lin, smooth } from './bogKit.js';

const MUD = '#6d4b63', BANK = { v1: '#7d6a86', v2: '#7a6684' };
const wrap = (S, H, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) draw(ox, oy); };

function mud() { // smooth, with slow folds where it has crept
  return canvas(512, 512, (g, S) => {
    const R = rng(43); g.fillStyle = MUD; g.fillRect(0, 0, S, S); softField(g, S, 9, 44, 50, 120, ['#7b566d', '#5e4058', '#74505f'], '60'); g.lineCap = 'round';
    for (let i = 0; i < 90; i++) { const x = R() * S, y = R() * S, r = 16 + R() * 34, a = R() * 6.28, l = 1 + R() * 1.4; wrap(S, S, (ox, oy) => { g.strokeStyle = 'rgba(66,40,64,0.20)'; g.lineWidth = 7; g.beginPath(); g.arc(x + ox, y + oy, r, a, a + l); g.stroke(); g.strokeStyle = 'rgba(160,122,146,0.24)'; g.lineWidth = 4; g.beginPath(); g.arc(x + ox, y + oy, r + 5, a + 0.1, a + l - 0.1); g.stroke(); }); }
    soften(g, S, S, 3.2);
  });
}
function silt(plain = false) { // the bank: broad soft bands, violet-grey to blue-grey
  return canvas(plain ? 8 : 512, 1024, (g, S, H) => {
    const R = rng(47), tones = ['#7d6a86', '#6d5c7a', '#8a7690', '#756487', '#82707f', '#685874'], bands = []; let y = 0, prev = -1;
    while (y < H) { const h = 30 + R() * 48; let c; do { c = R() * tones.length | 0; } while (c === prev); prev = c; bands.push([y, tones[c], R() * 6.28, R() * 6.28]); y += h; } const k = H / y;
    g.fillStyle = tones[0]; g.fillRect(0, 0, S, H); for (const [y0, c, p, q] of bands) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= S; x += 8) g.lineTo(x, y0 * k + (plain ? 0 : Math.sin(x / S * 6.2832 + p) * 8 + Math.sin(x / S * 12.566 + q) * 3)); g.lineTo(S, H); g.closePath(); g.fill(); }
    if (!plain) soften(g, S, H, 3);
  });
}
function rolls() { return canvas(256, 256, (g, S) => { g.fillStyle = '#f2eef2'; g.fillRect(0, 0, S, S); softField(g, S, 51, 26, 24, 60, ['#ffffff', '#cfc4d2'], '55'); soften(g, S, S, 2); }); }
function cut() { return canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 57, 70, 30, 90, ['#9a949a', '#665f68', '#8e8890'], '44'); soften(g, S, S, 2); }); }

// Shallow pools: smooth dark hollows with a paler shore. The pools and their shine stay where they are; only the sky in them moves
const POOL = 'float mirePool(vec3 p, vec3 n){ vec3 q = p * vec3(0.42, 0.42, 0.42); float k = 0.72 * tbN(q + 5.0) + 0.28 * tbN(q * 2.3 + 17.0); return k * smoothstep(0.75, 0.97, n.y); }\n';
const PAINT = { key: 'mirePool', glsl: POOL + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float k = mirePool(p, n); c = mix(c, c * vec3(1.28, 1.24, 1.22), smoothstep(0.50, 0.565, k) * (1.0 - smoothstep(0.565, 0.60, k))); return mix(c, vec3(0.115, 0.135, 0.185), 0.86 * smoothstep(0.575, 0.60, k)); }` };
const WET = { key: 'mireWet', glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float k = dot(lit, vec3(0.3, 0.59, 0.11)) / max(0.03, dot(c, vec3(0.3, 0.59, 0.11))), f = 1.0 - facing, pool = smoothstep(0.575, 0.60, mirePool(p, n)); k = min(1.0, k);
  return lit + vec3(0.42, 0.56, 0.78) * k * (0.10 * f * f + pool * (0.10 + 0.62 * f * f)); }` };
const GLOSS = { key: 'mireGloss', glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float f = 1.0 - facing; return lit + vec3(0.42, 0.50, 0.70) * f * f * 0.16 * min(1.0, dot(lit, vec3(1.0)) * 1.5); }` };

const drip = groundMaterial((shift) => { const m = terrainMaterial({ color: MUD, shift, finish: GLOSS, shade: [0.9, 1, 0.95] }); m.emissive.set(shift ? shift.picked : '#6d4b63').multiplyScalar(0.12); return m; });
// Runs of mud: each spreads out of the lip, narrows, and ends in a heavy drop
function drips(list, K, shift) {
  const S = new Shapes(); let left = 130;
  for (const e of list) along(e, 0.62, 0.22, 5, (s, R) => {
    const crowd = 0.5 + 0.5 * Math.sin(s * 0.8 + e.line % 9) * Math.cos(s * 0.31 + 1); if (R() > 0.35 + 0.6 * crowd || !left--) return;
    const big = 0.7 + 0.5 * R(), L = Math.min(e.drop * 0.72, (0.22 + 0.75 * R() * R() + 0.25 * crowd * R()) * big + 0.12), w = Math.min(0.2, 0.1 + L * 0.09) * (0.9 + 0.3 * R()), o = K.overhang, sway = (R() - 0.5) * 0.08, N = 7;
    // [down 0..1, half width, how far it stands out, brightness]
    const row = [[-0.2, w * 1.9, 0.02, 0.9], [0, w * 1.75, o + 0.02, 0.86], [0.1, w * 1.25, o * 0.95, 0.9], [0.28, w * 0.86, o * 0.7, 0.95], [0.55, w * 0.74, o * 0.62, 1], [0.76, w * 0.9, o * 0.74, 1.08], [0.9, w * 0.84, o * 0.72, 1.12], [0.98, w * 0.45, o * 0.42, 1.05]];
    const rings = row.map(([t, a, d]) => Array.from({ length: N }, (_, i) => { const q = i / (N - 1) * Math.PI, y = t < 0 ? e.lip + 0.1 : e.lip + 0.03 - L * t; return i === 0 || i === N - 1 ? e.pt(s + Math.cos(q) * a + sway * t, -0.22, y) : e.pt(s + Math.cos(q) * a + sway * t, Math.max(0.01, d * Math.pow(Math.sin(q), 0.7)), y); }));
    rings.push([e.pt(s + sway, 0.0, e.lip + 0.03 - L)]); S.add(rings, [...row.map(([, , , c]) => [c, c, c]), [0.85, 0.85, 0.85]]); });
  return S.mesh(drip(shift), 'mud-runs');
}

const CAP = [lin('#e0763a'), lin('#f0a04c'), lin('#ffe2a6')], GILL = [lin('#f3dcb4'), lin('#c99a7c')], STEM = lin('#f0dfc4');
// Shelf fungus: a short stair of half-round shelves, bright at the rim, pale underneath
function shelves(list) {
  const S = new Shapes(); let left = 95;
  for (const e of list) along(e, 3.3, 0.5, 9, (s0, R) => { if (e.drop < 1.1 || R() < 0.18) return; const n = 2 + (R() * 3 | 0), side = R() < 0.5 ? -1 : 1, first = e.lip - 0.42 - R() * Math.max(0, e.drop - 1.5) * 0.6;
    for (let i = 0; i < n; i++) { const r = (0.36 - 0.05 * i) * (0.75 + 0.4 * R()), y = first - i * (0.25 + 0.05 * R()), s = s0 + side * (i & 1 ? 0.2 : -0.12) * (0.8 + 0.5 * R()); if (y - 0.2 < e.lip - e.drop || s - r < e.a - 0.1 || s + r > e.b + 0.1 || !left) continue; left--;
      const N = 8, th = r * 0.3, prof = [[0, th * 0.75, CAP[0]], [0.5, th * 0.72, CAP[0]], [0.78, th * 0.42, CAP[1]], [0.95, th * 0.05, CAP[2]], [0.97, -th * 0.2, CAP[2]], [0.7, -th * 0.42, GILL[0]], [0, -th * 1.05, GILL[1]]], rings = [], cols = [];
      for (let k = 0; k <= N; k++) { const q = (k / N - 0.5) * Math.PI, wave = 1 + 0.05 * Math.cos(q * 5 + s0); rings.push(prof.map(([u, h]) => e.pt(s + Math.sin(q) * r * u * wave * 1.08, -0.06 + Math.cos(q) * r * u * wave * 0.95, y + h - u * th * 0.15))); cols.push(prof.map((p) => p[2])); }
      S.add(rings, cols); } });
  return S.mesh(plantMaterial(), 'shelf-fungus');
}
const toadstools = stand((S, R) => { const n = 1 + (R() * 3 | 0), turn = R() * 6.28;
  for (let i = 0; i < n; i++) { const a = turn + i * 2.3, o = i ? 0.17 + 0.05 * R() : 0, x = Math.cos(a) * o, z = Math.sin(a) * o, k = (i ? 0.62 : 1) * (0.85 + 0.35 * R()), h = 0.25 * k, r = 0.17 * k, lx = x + Math.cos(a) * 0.04, lz = z + Math.sin(a) * 0.04;
    S.tube([[x, -0.05, z], [x, 0.04, z], [lx, h, lz]], [[0.062 * k, STEM], [0.052 * k, STEM], [0.04 * k, STEM]], 6);
    S.turned([lx, h, lz], [[0.01, r * 0.2, GILL[1]], [-0.02 * k, r * 0.86, GILL[0]], [0.0, r * 1.02, CAP[2]], [r * 0.3, r * 0.92, CAP[1]], [r * 0.62, r * 0.58, CAP[0]], [r * 0.76, 0, CAP[0]]], 9, a); }
}, 0.3);

export default {
  id: 'bogMire', label: 'Bog: Mire', words: { cover: 'Mud', earth: 'Silt', v2: 'Slumped', v1: 'Fungus' },
  design: { cover: MUD, earth: BANK },
  shape: { overhang: 0.17, capT: 0.44, capR: 0.44, capBevel: 0.21, bodyR: 0.34, bodyBevel: 0.24 },
  lipShade: 0.62, sideTop: 1.05, sideBottom: 0.8,
  cover: { paint: mud, patch: 5.5, tint: { warm: [1.12, 1.04, 0.96], cool: [0.86, 0.92, 1.06], soft: [0.2, 0.8] }, glow: 0x0c0810, material: { paint: PAINT, finish: WET, shade: [0.9, 1, 0.9] } },
  sides: { tint: { warm: [1.08, 1.0, 0.98], cool: [0.84, 0.92, 1.02], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: 0x1a1424, grain: cut, material: { shade: [1, 0.95, 0.75] },
    v1: { paint: () => silt(), plain: () => silt(true) },
    v2: { paint: rolls, layers: [[1.2, 0, '#7a6684'], [0.95, 0.12, '#8b7690'], [1.45, 0.02, '#6f5d7c'], [1.05, 0.14, '#83708c'], [1.3, 0.06, '#76637f']] } },
  blades: { density: 0.06, max: 130, margin: 0.5, draw: toadstools, material: plantMaterial, keep: null },
  dress: ({ runs, K, seed, shift, mode }) => { const list = edges(runs, K, seed); return [drips(list, K, shift.cover), mode === 'v1' && shelves(list)].filter(Boolean); },
};
