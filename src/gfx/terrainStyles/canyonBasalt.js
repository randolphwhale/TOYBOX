// Basalt gorge: a cliff of grey-violet stone columns, packed like pencils, under short golden prairie grass.
// Its two sides: Columns (one stone from top to bottom, each set back by its own amount) and Broken Columns (snapped across, so that they climb like stairs).
import { canvas, soften } from '../terrainPaint.js';
import { grassTop } from './meadow.js';
import { blotches, scatter, tuft, litterMaterial } from './canyon.js';
import { relief, spot, wander, crease, gap } from './relief.js';

const TOP = '#edc653', WALL = '#938e9d';
const plain = (c) => canvas(8, 8, (g, S) => { g.fillStyle = c; g.fillRect(0, 0, S, S); });
const stone = (base, light, dark, seed) => canvas(512, 512, (g, S) => { g.fillStyle = base; g.fillRect(0, 0, S, S); blotches(g, S, S, seed, 50, 24, 70, [light, dark], '30'); blotches(g, S, S, seed + 1, 220, 2, 5, [light, dark], '38'); soften(g, S, S, 0.7); });

const W = 0.95, at = (i) => (i + 0.5 * (spot(i, 11) - 0.5)) * W, seat = (t) => { let i = Math.floor(t / W); while (at(i) > t) i--; while (at(i + 1) <= t) i++; return i; };
const SHOULDER = 0.27, columns = (lo, hi) => { const o = []; for (let i = seat(lo) - 1; at(i) <= hi; i++) { const a = at(i), w = at(i + 1) - a; o.push(...gap(a), ...crease(a + w * SHOULDER), ...crease(a + w * (1 - SHOULDER))); } return o.filter((x) => x > lo && x < hi); };
// each column shows three of its faces: one square on and a slanting one either side
const column = (t, own) => { const i = seat(t), a = at(i), w = at(i + 1) - a, f = (t - a) / w, m = Math.min(f, 1 - f), out = m < SHOULDER ? (1 - m / SHOULDER) : 0; return [own(i) + 0.2 * out, i, out]; };
const upright = relief({ trim: true, along: columns, up: 3, reach: 0.65, mean: 0.17, depth(t, h, side) { const s = side * 40, [d, i, out] = column(t, (i) => 0.26 * spot(i, 12 + s)); return [d, (0.93 + 0.16 * spot(i, 13 + s)) * (1 - 0.2 * out)]; } });
const STEP = 0.85, levels = (lo, hi) => { const o = []; for (let j = Math.floor(lo / STEP); j * STEP <= hi; j++) o.push(...gap(j * STEP)); return o.filter((x) => x > lo && x < hi); };
const drum = (i, j, s) => { while (spot(i * 7 + s, j + 500) < 0.45) j--; return j; }; // a column is not snapped at every level
const broken = relief({ trim: true, along: columns, up: levels, reach: 0.75, mean: 0.25, depth(t, h, side) { const s = side * 40; let j = 0; const [d, i, out] = column(t, (i) => { j = drum(i, Math.floor(h / STEP), s); return 0.42 * spot(i + s * 3, j + 90); }); return [d, (0.9 + 0.2 * spot(i + s, j + 40)) * (1 - 0.18 * out)]; } });

// On ground that turns corners, on hills and where the stone is cut flat, the columns show as their six-sided ends
const cells = (key, all) => ({ key, glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){
  float up = ${all ? '1.0' : 'smoothstep(0.35, 0.75, abs(n.y))'}; if (up <= 0.0) return c;
  vec2 s = p.xz / 0.95, i = floor(s), f = s - i, a = vec2(0.0), b = vec2(0.0), id = i; float d1 = 99.0, d2 = 99.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), q = i + g; vec2 r = g + vec2(0.25 + 0.5 * tbH(vec3(q, 3.0)) + 0.5 * mod(q.y, 2.0) - 0.25, 0.3 + 0.4 * tbH(vec3(q, 8.0))) - f; float d = dot(r, r); if (d < d1) { d2 = d1; b = a; d1 = d; a = r; id = q; } else if (d < d2) { d2 = d; b = r; } }
  float d = dot(0.5 * (a + b), normalize(b - a)) * 0.95${all ? ' / max(0.3, length(vec3(normalize(b - a), 0.0).xzy - n * dot(vec3(normalize(b - a), 0.0).xzy, n)))' : ''}, px = length(fwidth(p)) * 0.7, joint = (1.0 - smoothstep(0.012, 0.03 + px, d)) * min(1.0, 0.03 / px) * ${all ? '1.0' : 'smoothstep(0.38, 0.62, tbN(p * 0.23 + 13.0))'};
  return mix(c, c * mix(1.0, ${all ? '0.87 + 0.24' : '0.95 + 0.1'} * tbH(vec3(id, 21.0)), min(1.0, 0.05 / px)) * (1.0 - ${all ? '0.5' : '0.3'} * joint), up);
}` }), ENDS = cells('basaltEnds', false), HILL = cells('basaltHill', true); // on a hill the same stones show all the way down

const GRASS = { base: TOP, warm: '#fbdf7c', cool: '#d9a349', n: 22000, w: [0.9, 1.45], l: [6, 12], a: 0.2, light: 0.14, spread: 0.88, blur: 0.5, seed: 14 };

export default {
  id: 'canyonBasalt', label: 'Basalt Gorge', words: { cover: 'Golden Grass', earth: 'Columns' },
  vary: { label: 'Stone', v1: { label: 'Columns' }, v2: { label: 'Broken Columns' } },
  design: { cover: TOP, earth: { v1: WALL, v2: WALL } },
  shape: { overhang: 0.24, capT: 0.46, bodyR: 0.16, bodyBevel: 0.05 },
  lipShade: 0.62, sideTop: 1.06, sideBottom: 0.8,
  cover: { paint: () => grassTop(GRASS), patch: 4.5, tint: { warm: [1.06, 1.04, 0.95], cool: [0.95, 0.9, 0.95], soft: [0.2, 0.8] }, material: { sheen: 0.5 },
    ...relief({ along: 0.24, up: 0.5, reach: 0.4, mean: 0.08, depth: (t) => 0.11 * Math.pow(Math.abs(Math.sin(t * 2.6 + 3 * wander(t * 0.35, 41))), 1.4) + 0.06 * wander(t * 0.7, 42) }) },
  sides: {
    tint: { warm: [1.05, 1.0, 0.97], cool: [0.93, 0.95, 1.02], freq: [1 / 9, 1 / 5, 1 / 9] }, glow: 0x20202e, curved: { paint: HILL }, material: { flat: true, paint: ENDS },
    v1: { paint: () => stone(WALL, '#a8a3b0', '#7d7889', 81), plain: () => plain(WALL), ...upright },
    v2: { paint: () => stone('#f0f0f3', '#ffffff', '#d2d2da', 83), layers: [[999, 0, WALL]], ...broken },
  },
  curved: { flat: false },
  blades: { density: 0.16, draw: scatter([[1, tuft(['#eccb62', '#d9a83c', '#f3dc84'], 1.15)]]), material: litterMaterial },
};
