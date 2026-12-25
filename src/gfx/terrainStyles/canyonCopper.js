// Copper canyon: dark, jagged crags with thin veins of turquoise ore.
// Its two sides: Crags (big slanting facets, like a crumpled sheet) and Splinters (tall sharp blades of rock, leaning past each other).
import { canvas, soften } from '../terrainPaint.js';
import { blotches, scatter, stones, litterMaterial, brokenLip } from './canyon.js';
import { chipped } from './chip.js';
import { relief, spot } from './relief.js';

const TOP = '#b4695c', WALL = '#7d4244';
const plain = (c) => canvas(8, 8, (g, S) => { g.fillStyle = c; g.fillRect(0, 0, S, S); });
const stone = (base, light, dark, seed) => canvas(512, 512, (g, S) => { g.fillStyle = base; g.fillRect(0, 0, S, S); blotches(g, S, S, seed, 50, 24, 70, [light, dark], '2c'); blotches(g, S, S, seed + 1, 260, 2, 5, [light, dark], '34'); soften(g, S, S, 0.8); });

// Veins: thin sheets of ore through the solid rock, so they run on from the ground over the edge and down the wall
const VEINS = (key, amount) => ({ key, glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){
  vec3 q = p * vec3(0.21, 0.16, 0.21) + 0.22 * vec3(tbN(p * 0.55), tbN(p * 0.55 + 20.0), tbN(p * 0.55 + 50.0)); float px = max(length(fwidth(p)) * 0.6, 1e-5);
  float v = tbN(q + 12.0) - 0.5, slope = max(fwidth(v) / px, 0.03), d = abs(v) / slope, rich = smoothstep(${(0.62 - amount).toFixed(2)}, ${(0.80 - amount).toFixed(2)}, tbN(p * 0.17 + 33.0)), w = 0.075 * rich * (0.5 + tbN(p * 1.3 + 8.0));
  float ore = (1.0 - smoothstep(w - px * 0.5, w + px * 0.5 + 0.008, d)) * step(0.004, w) * min(1.0, 0.1 / px), rim = (1.0 - smoothstep(w, w + 0.06 + px, d)) * step(0.004, w) * min(1.0, 0.1 / px);
  vec3 blue = mix(vec3(0.03, 0.38, 0.36), vec3(0.16, 0.66, 0.56), smoothstep(0.3, 0.7, tbN(p * 3.1 + 5.0)));
  return mix(c * (1.0 - 0.3 * rim), blue, ore);
}` });

const A = 1.35, H = 1.2, knot = (i, j, s) => 0.5 * spot(i + s, j * 3 + 7) * ((i + j) & 1 ? 1 : 0.45);
const crags = relief({ trim: true, along: A, up: H, reach: 0.8, depth(t, h, side) { const x = t / A, y = h / H, i = Math.floor(x + 1e-6), j = Math.floor(y + 1e-6), f = x - i, g = y - j, s = side * 57, a = knot(i, j, s), b = knot(i + 1, j, s), c = knot(i, j + 1, s), d = knot(i + 1, j + 1, s);
  return [(a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g, 1]; } });
const at = (i) => (i + 0.7 * (spot(i, 51) - 0.5)) * 0.8, seat = (t) => { let i = Math.floor(t / 0.8); while (at(i) > t) i--; while (at(i + 1) <= t) i++; return i; };
const splinters = relief({ trim: true, along: (lo, hi) => { const o = []; for (let i = seat(lo) - 1; at(i) <= hi; i++) o.push(at(i) - 0.016, at(i) + 0.016); return o.filter((x) => x > lo && x < hi); }, up: 1.1, reach: 0.85,
  depth(t, h, side) { const i = seat(t), a = at(i), f = (t - a) / (at(i + 1) - a), s = side * 57, back = 0.3 * spot(i + s, 52), turn = (spot(i + s, 53) - 0.5) * 0.5, lean = (spot(i + s, 54) - 0.5) * 0.09, d = back + turn * (f - 0.5) + lean * ((h % 6) - 3); return [Math.max(0, Math.min(0.6, d + 0.06)), 0.88 + 0.24 * spot(i + s, 55)]; } });

export default {
  id: 'canyonCopper', label: 'Copper Canyon', words: { cover: 'Copper Rock', earth: 'Crags', v1: 'Crags', v2: 'Splinters' },
  design: { cover: TOP, earth: { v1: WALL, v2: WALL } },
  shape: { overhang: 0.18, capT: 0.42, capR: 0.24, capBevel: 0.12, bodyR: 0.22, bodyBevel: 0.06 },
  lipShade: 0.62, sideTop: 1.08, sideBottom: 0.82,
  cover: { paint: () => stone(TOP, '#c97e6c', '#9a5450', 91), patch: 5, tint: { warm: [1.06, 1.02, 0.97], cool: [0.92, 0.92, 0.99], soft: [0.2, 0.8] }, material: { flat: true, paint: VEINS('copperTop', 0.02) }, ...chipped({ joints: 1.3, depth: 0.2, wide: 0.3, wobble: 0.2, often: 0.5 }) },
  sides: {
    tint: { warm: [1.05, 1.0, 0.96], cool: [0.92, 0.9, 1.0], freq: [1 / 8, 1 / 5, 1 / 8] }, glow: 0x2e1418, material: { flat: true, paint: VEINS('copperSide', 0.12) },
    v1: { paint: () => stone(WALL, '#935257', '#693639', 93), plain: () => plain(WALL), ...crags },
    v2: { paint: () => stone('#f2eeee', '#ffffff', '#d8cccc', 95), layers: [[999, 0, WALL]], ...splinters },
  },
  curved: { flat: false }, hang: brokenLip,
  blades: { density: 0.03, draw: scatter([[1, stones(['#9a5450', '#c97e6c', '#3fb9a6'])]]), material: litterMaterial },
};
