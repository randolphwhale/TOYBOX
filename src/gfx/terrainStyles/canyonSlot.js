// Slot canyon: sandstone worn smooth by water. Coral, rose and violet layers flow round soft shoulders, and nothing has a corner.
// Its two sides: Waves (the wall swells in and out from top to bottom) and Flutes (tall scoops side by side, with a crisp ridge between them).
import { canvas, soften } from '../terrainPaint.js';
import { blotches, scatter, stones, litterMaterial } from './canyon.js';
import { relief, wander, drift, spot } from './relief.js';

const TOP = '#fcc79e', WALL = '#e2745f', TAU = 6.2832;
const plain = (c) => canvas(8, 8, (g, S) => { g.fillStyle = c; g.fillRect(0, 0, S, S); });
const stone = (base, light, dark, seed) => canvas(512, 512, (g, S) => { g.fillStyle = base; g.fillRect(0, 0, S, S); blotches(g, S, S, seed, 60, 20, 60, [light, dark], '2c'); blotches(g, S, S, seed + 1, 260, 2.5, 6, [light, dark], '30'); soften(g, S, S, 0.8); });

// The layers, worked out from the place in the stone: they bend together, never repeat, and run on round every corner and through every cut.
const FLOW = /* glsl */`
float tbFlow(vec3 p){ return p.y + 2.6 * tbN(p * vec3(0.13, 0.05, 0.13) + 4.0) + 0.7 * tbN(p * vec3(0.37, 0.16, 0.37) + 9.0); }
float tbBed(float v, float px){ return mix(tbN(vec3(v, 3.0, 7.0)), 0.5, smoothstep(0.35, 0.9, px)); }`;
const WALLS = { key: 'slotWalls', glsl: FLOW + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){
  float v = tbFlow(p), px = fwidth(v), a = tbBed(v * 1.15, px), b = tbBed(v * 2.3 + 40.0, px * 2.0), t = a * 0.72 + b * 0.28;
  vec3 k = mix(vec3(0.60, 0.62, 1.20), vec3(0.90, 0.70, 0.98), smoothstep(0.24, 0.34, t)); // violet, then rose
  k = mix(k, vec3(1.0), smoothstep(0.38, 0.47, t)); k = mix(k, vec3(1.10, 1.55, 1.62), smoothstep(0.56, 0.68, t)); // coral, then cream
  float w = abs(fract(v * 1.7) - 0.5), line = (1.0 - smoothstep(0.03, 0.03 + max(px * 2.0, 0.03), w)) * (1.0 - smoothstep(0.1, 0.3, px)) * smoothstep(0.45, 0.65, tbN(p * vec3(0.3, 0.8, 0.3) + 60.0));
  return c * k * (1.0 - 0.13 * line);
}` };
// The ground: the same layers seen from above, so faint that they only show as broad, slow curves
const GROUND = { key: 'slotGround', glsl: FLOW + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){
  float v = 5.0 * tbN(p * 0.12 + 4.0) + 1.1 * tbN(p * 0.31 + 9.0), px = fwidth(v), t = tbBed(v * 1.5, px * 1.5);
  vec3 k = mix(vec3(0.965, 0.84, 0.85), vec3(1.0), smoothstep(0.28, 0.42, t)); k = mix(k, vec3(1.02, 1.06, 1.08), smoothstep(0.58, 0.76, t));
  return c * k;
}` };

const waves = relief({ along: 0.7, up: 0.19, reach: 0.7, mean: 0.24, depth: (t, h) => { const f = h * TAU / 1.75 + 5 * drift(t * 0.16, h * 0.12, 3), s = 0.5 + 0.5 * Math.sin(f + 0.55 * Math.sin(f)), d = 0.30 * s * (0.55 + 0.75 * wander(h * 0.31, 5)) + 0.12 * drift(t * 0.3, h * 0.2, 8); return [d, 1.06 - 0.30 * s]; } });
const at = (i) => (i + 0.55 * (spot(i, 21) - 0.5)) * 1.55;
const flutes = relief({ along: 0.17, up: 0.45, reach: 0.75, mean: 0.27, depth: (t, h) => { const x = t + 0.42 * Math.sin(h * 0.55 + 2 * wander(t * 0.1, 4)); let i = Math.floor(x / 1.55); while (at(i) > x) i--; while (at(i + 1) <= x) i++;
  const f = (x - at(i)) / (at(i + 1) - at(i)), s = Math.pow(Math.sin(Math.PI * Math.pow(f, 0.8 + 0.5 * spot(i, 22))), 0.75), big = 0.26 + 0.2 * spot(i, 23); return [0.02 + big * s, 1.1 - 0.42 * s * (0.75 + 0.25 * f)]; } });

export default {
  id: 'canyonSlot', label: 'Slot Canyon', words: { cover: 'Smooth Stone', earth: 'Walls' },
  vary: { label: 'Walls', v1: { label: 'Waves' }, v2: { label: 'Flutes' } },
  design: { cover: TOP, earth: { v1: WALL, v2: WALL } },
  shape: { overhang: 0.2, capT: 0.62, capR: 0.5, capBevel: 0.26, bodyR: 0.5, bodyBevel: 0.22 },
  lipShade: 0.74, sideTop: 1.06, sideBottom: 0.86,
  cover: { paint: () => stone(TOP, '#ffdcbc', '#eeaa86', 61), patch: 6, tint: { warm: [1.03, 1.02, 0.99], cool: [0.97, 0.955, 0.98], soft: [0.2, 0.8] }, material: { paint: GROUND, sheen: 0 },
    ...relief({ along: 0.45, up: 0.5, reach: 0.5, mean: 0.07, depth: (t) => 0.11 * wander(t * 0.42, 31) + 0.03 * wander(t * 1.1, 33) }) },
  sides: {
    tint: { warm: [1.03, 1.0, 0.97], cool: [0.95, 0.93, 0.98], freq: [1 / 8, 1 / 4, 1 / 8] }, glow: 0x4a1c1c, material: { paint: WALLS },
    v1: { paint: () => stone(WALL, '#f08a72', '#cf6352', 71), plain: () => plain(WALL), ...waves },
    v2: { paint: () => stone('#f4f0f0', '#ffffff', '#dccfd0', 73), layers: [[999, 0, WALL]], ...flutes },
  },
  blades: { density: 0.02, draw: scatter([[1, stones(['#d98a78', '#eaa58c', '#b8707e'])]]), material: litterMaterial },
};
