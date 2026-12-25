// Ice, igloo: ground built by hand out of snow. Bricks: rounded blocks of packed snow, laid in courses like an igloo. Carved: one smooth
// mass of snow with long curling waves cut into it by the wind.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { snow, SNOW, COLD, heap } from './ice.js';
import { ALONG, AROUND } from './iceKit.js';

const PACKED = '#e6eefc', COURSE = 0.74;
const soft = (base) => canvas(512, 512, (g, S) => { g.fillStyle = base; g.fillRect(0, 0, S, S); softField(g, S, 5, 60, 24, 70, ['#ffffff', '#a9c3ee'], '26'); const R = rng(12); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc(6 + R() * (S - 12), 6 + R() * (S - 12), 1 + R(), 0, 6.2832); g.fill(); } soften(g, S, S, 1); });
const cut = () => canvas(512, 512, (g, S) => { g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, S, S); softField(g, S, 41, 90, 26, 74, ['#a4a4a4', '#727680'], '38'); soften(g, S, S, 1); });

// The upright joints. Two kinds of course take turns, each half a brick along from the other, so no two joints line up. The snow turns in
// towards a joint, lit on one side of it and blue on the other, and every brick has a tone of its own.
const JOINTS = (along, half) => ({ key: 'iglooJoints' + half + (along === AROUND ? 'R' : ''), glsl: along + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float side = 1.0 - smoothstep(0.75, 0.95, abs(n.y)), M = ${along === AROUND ? '1.2' : '1.4'}; float x = tbAlong(p, n)${along === AROUND ? '' : ' / 1.4'} + ${half ? '0.5' : '0.0'} + 0.02, i = floor(x + 0.5), d = (x - i - 0.10 * (tbH1(i) - 0.5)) * M, w = fwidth(x) * M; float b = d > 0.0 ? i : i - 1.0;
  c *= 1.0 + side * 0.16 * (tbH1(b + ${half ? '31.0' : '7.0'}) - 0.5);
  c = mix(c, c * vec3(1.10, 1.07, 1.02), side * smoothstep(0.17, 0.05, d) * step(0.0, d)); c = mix(c, c * vec3(0.76, 0.86, 0.98), side * smoothstep(0.17, 0.02, -d) * step(d, 0.0));
  c = mix(c, vec3(0.40, 0.54, 0.86), side * 0.9 * (1.0 - smoothstep(0.026, 0.055 + w, abs(d))));
  return c * mix(vec3(1.0), vec3(0.62, 0.74, 0.95), smoothstep(0.15, 0.95, -n.y)); }` });
// The edge of the top is a row of longer blocks
const COPING = { key: 'iglooCoping', glsl: ALONG + /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float side = 1.0 - smoothstep(0.80, 0.985, abs(n.y)), x = tbAlong(p, n) / 2.3 + 0.31, i = floor(x + 0.5), d = (x - i) * 2.3, w = fwidth(x) * 2.3;
  c = mix(c, c * vec3(0.80, 0.88, 0.98), side * smoothstep(0.16, 0.02, -d) * step(d, 0.0)); return mix(c, vec3(0.50, 0.64, 0.92), side * 0.8 * (1.0 - smoothstep(0.015, 0.04 + w, abs(d)))); }` };
// Waves cut by the wind: long ridges that swell and run into one another, bright along the crest and blue in the hollow under it
const CARVED = { key: 'iglooCarved', glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float side = 1.0 - smoothstep(0.6, 0.9, abs(n.y)); vec3 q = p * vec3(0.42, 0.55, 0.42);
  float y = p.y * 1.25 + 1.5 * tbN(q) + 0.55 * tbN(q * 2.1 + 5.0), f = fract(y), w = fwidth(y), t = f * f; t *= 1.0 - smoothstep(1.0 - 0.10 - w, 1.0, f);
  c = mix(c * vec3(0.72, 0.83, 0.98), c * vec3(1.13, 1.09, 1.03), mix(0.62, t, side)); return mix(c, vec3(1.0), 0.35 * side * smoothstep(0.80, 0.88, f) * (1.0 - smoothstep(0.90, 0.92 + w, f))); }` };

export default {
  id: 'ice-igloo', label: 'Ice: igloo', words: { cover: 'Snow', earth: 'Packed snow' },
  design: { cover: SNOW, earth: { v1: PACKED, v2: PACKED } },
  shape: { overhang: 0.14, capT: 0.56, capR: 0.42, capBevel: 0.2, bodyR: 0.34, bodyBevel: 0.17 },
  lipShade: 0.7, sideTop: 1.04, sideBottom: 0.8,
  cover: { paint: snow, patch: 4.5, tint: { warm: [1.02, 1.01, 0.99], cool: [0.9, 0.96, 1.0], soft: [0.2, 0.8] }, glow: 0x0c1c36, material: { finish: COLD, shade: [1.1, 0.75, 0.4] } },
  sides: {
    tint: { warm: [1.04, 1.01, 0.98], cool: [0.92, 0.96, 1.0], freq: [1 / 6, 1 / 3, 1 / 6] }, glow: 0x1c2e50, grain: cut, crisp: {}, material: { finish: COLD, shade: [1.0, 0.75, 0.35] },
    v2: { paint: () => soft('#eef2fa'), layers: [0, 1].map((h) => [COURSE, 0, ['#e6eefc', '#e2ebfb'][h], { paint: JOINTS(ALONG, h), crisp: { paint: JOINTS(AROUND, h) } }]) },
    v1: { paint: () => soft(PACKED), plain: () => soft(PACKED), material: { paint: CARVED } },
  },
  blades: { density: 0.05, max: 220, margin: 0.8, least: 2.4, keep: (p, n) => n[1] > 0.9, round: false, draw: heap },
  vary: { label: 'Snow', v2: { label: 'Bricks', cover: { level: { paint: COPING } } }, v1: { label: 'Carved', shape: { capBevel: 0.26, bodyBevel: 0.12 } } },
};
