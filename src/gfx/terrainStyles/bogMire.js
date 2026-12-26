// Bog, Mire: smooth, wet, plum-dark mud with shallow pools in it, so soft that it runs over the edge in fat drips. Stepped: the mud slumps in
// plump rolls. Strata: a firm bank with shelves of fungus. Small toadstools of the same kind stand on top.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { terrainMaterial } from '../terrainMaterial.js';
import { Shapes, stand, plantMaterial, groundMaterial, edges, along, lin, smooth } from './bogKit.js';

const MUD = '#6f4662', BANK = { v1: '#7f7bb0', v2: '#7f7bb0' };
const wrap = (S, H, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) draw(ox, oy); };

function mud() { // smooth, with slow folds where it has crept
  return canvas(512, 512, (g, S) => {
    const R = rng(43); g.fillStyle = MUD; g.fillRect(0, 0, S, S); softField(g, S, 9, 44, 50, 120, ['#7f536f', '#5e3d59', '#784d62'], '60'); g.lineCap = 'round';
    for (let i = 0; i < 90; i++) { const x = R() * S, y = R() * S, r = 16 + R() * 34, a = R() * 6.28, l = 1 + R() * 1.4; wrap(S, S, (ox, oy) => { g.strokeStyle = 'rgba(56,32,54,0.16)'; g.lineWidth = 7; g.beginPath(); g.arc(x + ox, y + oy, r, a, a + l); g.stroke(); g.strokeStyle = 'rgba(156,116,142,0.17)'; g.lineWidth = 4; g.beginPath(); g.arc(x + ox, y + oy, r + 5, a + 0.1, a + l - 0.1); g.stroke(); }); }
    soften(g, S, S, 3.2);
  });
}
function silt(plain = false) { // the bank: broad soft bands, violet-grey to blue-grey
  return canvas(plain ? 8 : 512, 1024, (g, S, H) => {
    const R = rng(47), tones = ['#7f7bb0', '#6f6ca4', '#918dbb', '#7774aa', '#8882ae', '#68669d'], bands = []; let y = 0, prev = -1;
    while (y < H) { const h = 30 + R() * 48; let c; do { c = R() * tones.length | 0; } while (c === prev); prev = c; bands.push([y, tones[c], R() * 6.28, R() * 6.28]); y += h; } const k = H / y;
    g.fillStyle = tones[0]; g.fillRect(0, 0, S, H); for (const [y0, c, p, q] of bands) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= S; x += 8) g.lineTo(x, y0 * k + (plain ? 0 : Math.sin(x / S * 6.2832 + p) * 8 + Math.sin(x / S * 12.566 + q) * 3)); g.lineTo(S, H); g.closePath(); g.fill(); }
    if (!plain) soften(g, S, H, 3);
  });
}
function rolls() { return canvas(256, 256, (g, S) => { g.fillStyle = '#f2eef2'; g.fillRect(0, 0, S, S); softField(g, S, 51, 26, 24, 60, ['#ffffff', '#cfc4d2'], '55'); soften(g, S, S, 2); }); }
function cut() { return canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 57, 70, 30, 90, ['#9a949a', '#665f68', '#8e8890'], '44'); soften(g, S, S, 2); }); }

// Shallow pools: smooth hollows of dark, still water with a wet shore. The pools stay where they are; only the sky in them moves with the view.
// The place is bent by slower noise first and two grids are laid askew, so that the pools are round and follow no grid; slower noise still
// leaves whole stretches dry
const POOL = 'float mirePool(vec3 p, vec3 n){ vec3 w = p * 0.31 + 3.0, q = p + 1.5 * (vec3(tbN(w), 0.5, tbN(w + 40.0)) - 0.5); q = vec3(0.8 * q.x - 0.6 * q.z, q.y, 0.6 * q.x + 0.8 * q.z) * 0.44; vec3 r = vec3(0.6 * q.x - 0.8 * q.z, q.y, 0.8 * q.x + 0.6 * q.z) * 1.17; float k = 0.5 * tbN(q + 5.0) + 0.5 * tbN(r + 17.0) + 0.16 * (tbN(p * 0.085 + 2.0) - 0.5) + 0.038; return k * smoothstep(0.80, 0.98, n.y); }\n';
const PAINT = { key: 'mirePool', glsl: POOL + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float k = mirePool(p, n), w = max(0.012, fwidth(k)); c *= 1.0 - 0.34 * smoothstep(0.52, 0.66, k); return mix(c, vec3(0.012, 0.120, 0.150), 0.94 * smoothstep(0.665 - w, 0.665 + w, k)); }` };
const WET = { key: 'mireWet', glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float k = min(1.0, dot(lit, vec3(0.3, 0.59, 0.11)) / max(0.03, dot(c, vec3(0.3, 0.59, 0.11)))), f = 1.0 - facing, m = mirePool(p, n), w = max(0.012, fwidth(m)), pool = smoothstep(0.665 - w, 0.665 + w, m), shore = smoothstep(0.52, 0.66, m); f *= f;
  float rim = pool * (1.0 - smoothstep(0.672, 0.70, m)); vec3 sky = mix(vec3(0.10, 0.42, 0.52), vec3(0.42, 0.80, 0.95), smoothstep(0.15, 0.75, f)); // still water: deep below you, sky further off, and a thin bright line at the shore
  return lit + vec3(0.46, 0.46, 0.66) * k * (0.10 + 0.22 * shore) * f * (1.0 - pool) + sky * k * pool * (0.10 + 0.52 * f + 0.10 * rim); }` };
const GLOSS = { key: 'mireGloss', glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float f = 1.0 - facing; return lit + vec3(0.42, 0.50, 0.70) * f * f * 0.16 * min(1.0, dot(lit, vec3(1.0)) * 1.5); }` };

const drip = groundMaterial((shift) => { const m = terrainMaterial({ color: MUD, shift, finish: GLOSS, shade: [0.9, 1, 0.95] }); m.emissive.set(shift ? shift.picked : '#6d4b63').multiplyScalar(0.12); return m; });
// Runs of mud: each swells out of the lip itself, draws out thin, and ends in a heavy drop. Here and there one runs far down
function drips(list, K, shift) {
  const S = new Shapes(); let left = 120;
  for (const e of list) along(e, 0.7, 0.3, 5, (s, R) => {
    const crowd = 0.5 + 0.5 * Math.sin(s * 0.8 + e.line % 9) * Math.cos(s * 0.31 + 1); if (R() > 0.3 + 0.55 * crowd || !left--) return;
    const far = R() < 0.28 ? 0.55 + 0.75 * R() : 0.1 + 0.3 * R(), L = Math.min(e.drop * 0.74, 0.16 + far), w = Math.min(0.17, 0.095 + L * 0.075) * (0.85 + 0.4 * R()), o = K.overhang, sway = (R() - 0.5) * 0.12, N = 7;
    // [metres below the lip, half width, how far it stands out from the wall, brightness]. Down to the lip it follows the lip's own round edge, a little proud of it, so it grows out of the mud
    const t = Math.min(K.capBevel, (e.top - e.lip) / 2), skin = (h) => o - t + Math.sqrt(Math.max(0, t * t - (t - h) * (t - h)));
    const row = [[-t * 0.8, w * 2.5, skin(t * 0.8) - 0.05, 0.8], [-t * 0.3, w * 2.2, skin(t * 0.3) + 0.012, 0.82], [-0.012, w * 1.75, Math.max(0.075, skin(t * 0.1) + 0.03), 0.84], [0.04, w * 1.25, 0.092, 0.88], [0.06 + L * 0.18, w * 0.88, 0.088, 0.93], [L * 0.45, w * 0.78, 0.085, 0.98], [L * 0.7, w * 0.84, 0.1, 1.05], [L * 0.87, w * 0.98, 0.128, 1.14], [L * 0.965, w * 0.64, 0.085, 1.06]].filter((q, i, a) => !i || q[0] > a[i - 1][0] + 0.004);
    const rings = row.map(([d, a, out]) => Array.from({ length: N }, (_, i) => { const q = i / (N - 1) * Math.PI, end = i === 0 || i === N - 1, sh = sway * smooth(d / L); return e.pt(s + Math.cos(q) * a + sh, end ? -0.2 : Math.max(0.0, out * Math.pow(Math.sin(q), 0.75)), e.lip - d); }));
    rings.push([e.pt(s + sway, -0.02, e.lip - L)]); S.add(rings, [...row.map(([, , , c]) => [c, c, c]), [0.85, 0.85, 0.85]]); });
  return S.mesh(drip(shift), 'mud-runs');
}

const CAP = [lin('#c9552e'), lin('#e08a3e'), lin('#f2cf8c')], GILL = [lin('#dcc094'), lin('#a9795f')], STEM = lin('#dfcaa8');
// Shelf fungus: a short stair of half-round shelves, bright at the rim, pale underneath
function shelves(list) {
  const S = new Shapes(); let left = 100;
  for (const e of list) along(e, 2.5, 0.5, 9, (s0, R) => { if (e.drop < 1.1 || R() < 0.12) return; const n = 2 + (R() * 3 | 0), side = R() < 0.5 ? -1 : 1, first = e.lip - 0.42 - R() * Math.max(0, e.drop - 1.5) * 0.6;
    for (let i = 0; i < n; i++) { const r = (0.42 - 0.06 * i) * (0.8 + 0.35 * R()), y = first - i * (0.29 + 0.06 * R()), s = s0 + side * (i & 1 ? 0.2 : -0.12) * (0.8 + 0.5 * R()); if (y - 0.2 < e.lip - e.drop || s - r < e.a - 0.1 || s + r > e.b + 0.1 || !left) continue; left--;
      const N = 8, th = r * 0.42, prof = [[0, th * 0.75, CAP[0]], [0.5, th * 0.72, CAP[0]], [0.78, th * 0.42, CAP[1]], [0.95, th * 0.05, CAP[2]], [0.97, -th * 0.2, CAP[2]], [0.7, -th * 0.42, GILL[0]], [0, -th * 1.05, GILL[1]]], rings = [], cols = [];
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
  id: 'bogMire', label: 'Bog: Mire', words: { cover: 'Mud', earth: 'Silt' }, vary: { label: 'Bank', v2: { label: 'Slumped' }, v1: { label: 'Fungus' } },
  design: { cover: MUD, earth: BANK },
  shape: { overhang: 0.17, capT: 0.44, capR: 0.44, capBevel: 0.21, bodyR: 0.34, bodyBevel: 0.24 },
  lipShade: 0.62, sideTop: 1.05, sideBottom: 0.8,
  cover: { paint: mud, patch: 5.5, tint: { warm: [1.12, 1.04, 0.96], cool: [0.86, 0.92, 1.06], soft: [0.2, 0.8] }, glow: 0x0c0810, material: { paint: PAINT, finish: WET, shade: [0.9, 1, 0.9] } },
  sides: { tint: { warm: [1.08, 1.0, 0.98], cool: [0.84, 0.92, 1.02], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: 0x181733, grain: cut, material: { shade: [1, 0.95, 0.75] },
    v1: { paint: () => silt(), plain: () => silt(true) },
    v2: { paint: rolls, layers: [[1.2, 0, '#7f7bb0'], [0.95, 0.12, '#938fbd'], [1.45, 0.02, '#7370a7'], [1.05, 0.14, '#8985b6'], [1.3, 0.06, '#7a77ac']] } },
  blades: { density: 0.06, max: 130, margin: 0.5, draw: toadstools, material: plantMaterial, keep: null },
  dress: ({ runs, K, seed, shift, mode }) => { const list = edges(runs, K, seed); return [drips(list, K, shift.cover), mode === 'v1' && shelves(list)].filter(Boolean); },
};
