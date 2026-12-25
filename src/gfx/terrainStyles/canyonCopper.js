// Copper canyon: jagged crags gone green with age, like an old copper roof, under a cap of warm bronze rock. Bright copper runs through both in thin cracks.
// Its two sides: Crags (big slanting facets, like a crumpled sheet) and Splinters (tall sharp blades of rock, leaning past each other).
import { canvas, soften } from '../terrainPaint.js';
import { blotches, scatter, stones, litterMaterial, brokenLip } from './canyon.js';
import { chipped } from './chip.js';
import { relief, spot, crease, gap } from './relief.js';

const TOP = '#db9266', WALL = '#62ad9c';
const plain = (c) => canvas(8, 8, (g, S) => { g.fillStyle = c; g.fillRect(0, 0, S, S); });
const stone = (base, light, dark, seed) => canvas(512, 512, (g, S) => { g.fillStyle = base; g.fillRect(0, 0, S, S); blotches(g, S, S, seed, 50, 24, 70, [light, dark], '2c'); blotches(g, S, S, seed + 1, 260, 2, 5, [light, dark], '34'); soften(g, S, S, 0.8); });

// Cracks: here and there the joints between big stones inside the rock hold ore. They run straight, turn sharply, thin out to nothing, and go on over the edge and down the wall
const VEINS = (key, share, ore, tone = 0.1) => ({ key, glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){
  vec3 s = p * vec3(0.33, 0.27, 0.33) + 0.06 * (tbN(p * 1.1) - 0.5), i = floor(s), f = s - i, a = vec3(0.0), b = vec3(0.0), ia = i, ib = i; float d1 = 99.0, d2 = 99.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(float(x), float(y), float(z)), q = i + g, r = g + 0.1 + 0.8 * fract(tbH(q + 3.0) * vec3(1.0, 57.31, 113.7)) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; b = a; ib = ia; d1 = d; a = r; ia = q; } else if (d < d2) { d2 = d; b = r; ib = q; } }
  vec3 m = normalize(b - a); float d = dot(0.5 * (a + b), m) / 0.33 / max(0.3, length(m - n * dot(m, n))), px = length(fwidth(p)) * 0.6, rich = smoothstep(${(0.72 - share).toFixed(2)}, ${(0.9 - share).toFixed(2)}, tbN(p * 0.19 + 11.0));
  vec3 w0 = abs(n), ax = w0.y > max(w0.x, w0.z) ? vec3(0.0, 1.0, 0.0) : w0.x > w0.z ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0); rich *= smoothstep(0.5, 0.75, length(m - ax * dot(m, ax))); // a crack lying almost flat in the wall would spread into a patch
  float w = 0.055 * (0.55 + 0.9 * tbN(p * 0.9 + 8.0)) * rich, fade = smoothstep(0.004, 0.02, w) * min(1.0, 0.1 / px), vein = (1.0 - smoothstep(w - px * 0.5, w + px * 0.5 + 0.008, d)) * fade, rim = (1.0 - smoothstep(w, w + 0.05 + px, d)) * fade;
  c *= ${(1 - tone / 2).toFixed(3)} + ${tone.toFixed(3)} * tbH(ia + 21.0);
  return mix(c * (1.0 - 0.32 * rim), vec3(${ore}) * (0.85 + 0.4 * tbN(p * 3.1 + 5.0)), vein);
}` });

const knots = (s) => (lo, hi) => { const o = []; for (let i = Math.ceil(lo / s); i * s <= hi; i++) o.push(...crease(i * s)); return o; }, A = 1.15, H = 1.05, knot = (i, j, s) => ((i + j) & 1 ? 0.28 + 0.27 * spot(i + s, j * 3 + 7) : 0.16 * spot(i + s, j * 3 + 7));
// flat facets, two to each square between four knots. rise: which way the edge between the two runs
const rise = (i, j, s) => ((i + j) & 1) !== (spot(i * 5 + s, j + 77) < 0.75 ? 0 : 1), cell = (t, h) => { const x = t / A, y = h / H, i = Math.floor(x + 1e-6), j = Math.floor(y + 1e-6); return [i, j, x - i, y - j]; };
const crags = relief({ trim: true, along: knots(A), up: knots(H), reach: 0.8, mean: 0.24,
  slide(t, h, side) { const [i, j, , g] = cell(t, h); return [(i + (rise(i, j, side * 57) ? g : 1 - g)) * A, i * A, (i + 1) * A]; },
  depth(t, h, side) { const [i, j, f, g] = cell(t, h), s = side * 57, a = knot(i, j, s), b = knot(i + 1, j, s), c = knot(i, j + 1, s), d = knot(i + 1, j + 1, s);
    if (rise(i, j, s)) return f > g ? a + (b - a) * f + (d - b) * g : a + (c - a) * g + (d - c) * f;
    return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g); } });
const at = (i) => (i + 0.7 * (spot(i, 51) - 0.5)) * 0.8, seat = (t) => { let i = Math.floor(t / 0.8); while (at(i) > t) i--; while (at(i + 1) <= t) i++; return i; };
const splinters = relief({ trim: true, along: (lo, hi) => { const o = []; for (let i = seat(lo) - 1; at(i) <= hi; i++) o.push(...gap(at(i))); return o.filter((x) => x > lo && x < hi); }, up: 1.1, reach: 0.85, mean: 0.22,
  depth(t, h, side) { const i = seat(t), a = at(i), f = (t - a) / (at(i + 1) - a), s = side * 57, back = 0.3 * spot(i + s, 52), turn = (spot(i + s, 53) < 0.5 ? -1 : 1) * (0.24 + 0.24 * spot(i + s, 56)), lean = (spot(i + s, 54) - 0.5) * 0.09, d = back + turn * (f - 0.5) + lean * ((h % 6) - 3); return [Math.max(0, Math.min(0.6, d + 0.06)), 0.84 + 0.32 * spot(i + s, 55)]; } });

export default {
  id: 'canyonCopper', label: 'Copper Canyon', words: { cover: 'Copper Rock', earth: 'Crags' },
  vary: { label: 'Crags', v1: { label: 'Facets' }, v2: { label: 'Splinters' } },
  design: { cover: TOP, earth: { v1: WALL, v2: WALL } },
  shape: { overhang: 0.18, capT: 0.42, capR: 0.24, capBevel: 0.12, bodyR: 0.22, bodyBevel: 0.06 },
  lipShade: 0.62, sideTop: 1.08, sideBottom: 0.82,
  cover: { paint: () => stone(TOP, '#ecab80', '#c47c58', 91), patch: 5, tint: { warm: [1.06, 1.02, 0.97], cool: [0.92, 0.92, 0.99], soft: [0.2, 0.8] }, material: { flat: true, paint: VEINS('copperTop', 0.17, '0.30, 0.58, 0.46') }, ...chipped({ joints: 1.5, depth: 0.12, wide: 0.3, wobble: 0.15, often: 0.5 }) },
  sides: {
    tint: { warm: [1.05, 1.0, 0.96], cool: [0.92, 0.9, 1.0], freq: [1 / 8, 1 / 5, 1 / 8] }, glow: 0x12302c, material: { flat: true, paint: VEINS('copperSide', 0.28, '1.0, 0.45, 0.17') }, curved: { paint: VEINS('copperHill', 0.42, '1.0, 0.45, 0.17', 0.26) }, // a hill has no crags, so its big stones differ more in shade
   
    v1: { paint: () => stone(WALL, '#7dc2b0', '#4c9486', 93), plain: () => plain(WALL), ...crags },
    v2: { paint: () => stone('#eef2f1', '#ffffff', '#ccd8d6', 95), layers: [[999, 0, WALL]], ...splinters },
  },
  curved: { flat: false }, hang: brokenLip,
  blades: { density: 0.03, draw: scatter([[1, stones(['#a9663f', '#d9986c', '#4a9488'])]]), material: litterMaterial },
};
