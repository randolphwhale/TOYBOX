// Ice, snowy rock: dark blue mountain rock under bright snow, with snow caught on every ledge. The strongest contrast of the ice designs.
// Deep: a heavy blanket that slides over the edge in long tongues. Light: a thin fall, with frosty grass coming through it.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { snow, planes, SNOW, COLD, heap } from './ice.js';
import { Solid, seeded, smallMat } from './iceKit.js';
import { addTuft } from '../grassBlades.js';

const ROCK = '#8296c6';
const stone = () => canvas(512, 512, (g, S) => { g.fillStyle = '#eef0f4'; g.fillRect(0, 0, S, S); planes(g, S, S, 17, 15, 1.25, 0.2, 0.3); softField(g, S, 9, 30, 30, 70, ['#ffffff', '#c6cee2'], '30'); soften(g, S, S, 1.2); });
const cut = () => canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); planes(g, S, S, 27, 20, 1, 0.3, 0.25); soften(g, S, S, 1.4); });
// Great blunt faces of rock, softly lit from above, and snow caught along every ledge
const FACES = (round = false) => ({ key: 'rockFaces' + (round ? 'R' : ''), glsl: /* glsl */`
vec3 tbCell(vec3 i){ return vec3(tbH(i), tbH(i + 17.3), tbH(i + 41.9)); }
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ vec3 q = p / vec3(1.7, 1.15, 1.7) + 0.16 * vec3(tbN(p * 1.6), tbN(p * 1.6 + 5.0), tbN(p * 1.6 + 11.0)), g = floor(q); float a = 9.0, b = 9.0; vec3 A = g, da = vec3(0.0), db = da;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 i = g + vec3(x, y, z), d = i + 0.15 + 0.7 * tbCell(i) - q; float l = dot(d, d); if (l < a) { b = a; db = da; a = l; da = d; A = i; } else if (l < b) { b = l; db = d; } }
  vec3 h = tbCell(A + 5.0), e3 = normalize(db - da); float e = dot(0.5 * (da + db), e3), w = max(fwidth(q.x), max(fwidth(q.y), fwidth(q.z)));
  float k = 0.86 + 0.22 * h.x - 0.34 * da.y; c *= vec3(pow(k, 1.2), k, pow(k, 0.75));
  float near = 1.0 - smoothstep(0.02, 0.11 + w, e); c = mix(c, c * (e3.y > 0.0 ? vec3(1.28, 1.26, 1.2) : vec3(0.62, 0.66, 0.78)), near * 0.75 * smoothstep(0.1, 0.5, abs(e3.y)));
  float lie = ${round ? 'smoothstep(0.45, 0.60, n.y) * (1.0 - smoothstep(0.88, 0.95, n.y)); return mix(c, vec3(0.84, 0.91, 1.0), lie); }' : `smoothstep(0.30, 0.55, n.y + 0.35 * (tbN(p * 2.2) - 0.5)); lie *= 1.0 - smoothstep(0.93, 0.985, n.y); return mix(c, vec3(0.84, 0.91, 1.0), lie); }`}` });
const HARD = { key: 'rockHard', glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ float k = dot(lit, vec3(0.3, 0.59, 0.11)) / max(0.05, dot(c, vec3(0.3, 0.59, 0.11))); return lit * mix(vec3(0.86, 0.96, 1.22), vec3(1.0), smoothstep(0.35, 0.9, k)); }` };

const white = (shift) => smallMat('tongue', shift, () => ({ color: SNOW, finish: COLD, shade: [1.1, 0.75, 0.4] }), '#0c1c36');
// Tongues of snow that slid over the edge: stretches of one thick sheet with a hanging, lobed hem, flush with the lip above it
function tongues({ runs, K, seed, shift }) {
  const S = new Solid(), T = 0.2, ROUND = 0.15;
  runs.forEach((q, n) => { if (q.face !== 'top' || q.kind !== 'free' || q.drop < 0.6) return; const k = q.out[0] ? 2 : 0, a = 2 - k, o = q.out[a], from = q.from[k] + Math.max(0.2, q.round[0] - 0.1), to = q.to[k] - Math.max(0.2, q.round[1] - 0.1), R = seeded(q.from[k] - q.from[a], n, seed), wall = q.from[a] - o * (K.overhang + 0.03);
    for (let x = from + R() * 1.2; x < to - 0.8;) { const lobes = [], big = Math.min(1, q.drop / 2.8) * (0.7 + 0.3 * R()), many = 2 + (R() * 4 | 0); let e = x;
      for (let i = 0; i < many; i++) { const w = 0.34 + 0.34 * R(); if (e + w * 1.6 > to) break; lobes.push([e + w, w * 1.12, (0.24 + (i % 2 ? 0.85 : 0.35) * (0.6 + 0.4 * R())) * big]); e += w * 1.75; }
      if (lobes.length) { const end = lobes[lobes.length - 1][0] + lobes[lobes.length - 1][1], start = lobes[0][0] - lobes[0][1], hem = (t) => Math.max(0.02, ...lobes.map(([c, w, l]) => { const u = Math.abs((t - c) / w); return u < 1 ? l * (1 - u ** 2.6) ** 0.7 : 0; })), m = Math.ceil((end - start) / 0.11), rings = [], nor = [];
        for (let i = 0; i <= m; i++) { const t = start + (end - start) * i / m, l = hem(t), slope = Math.max(-1.6, Math.min(1.6, (hem(t + 0.04) - hem(t - 0.04)) / 0.08)), round = Math.min(ROUND, l * 0.9), thick = T * Math.min(1, 0.35 + l * 2.2), ring = [], nr = [], put = (out, y, no, ny) => { const p = [], v = []; p[a] = wall + o * out; p[k] = t; p[1] = q.lip + y; v[a] = o * no; v[1] = ny; v[k] = -ny * slope; ring.push(p); nr.push(v); };
          put(0, 0.2, -1, 0); put(thick, 0.2, 1, 0); put(thick, -(l - round) * 0.5, 1, -0.05); put(thick, -(l - round), 1, -0.15); put(thick * 0.86, -l + round * 0.4, 0.75, -0.65); put(thick * 0.5, -l, 0.1, -1); put(0, -l + round * 0.3, -0.6, -0.8);
          if (o * (k ? 1 : -1) > 0) { ring.reverse(); nr.reverse(); } rings.push(ring); nor.push(nr); }
        S.skin(rings, (j, i) => nor[j][i], (j, i, p) => 0.84 + 0.16 * Math.min(1, Math.max(0, (q.lip - p[1]) / 0.25))); }
      x = Math.max(e, x + 1) + 0.6 + R() * 2.4; } });
  return S.mesh(white(shift.cover), 'tongues');
}
const LAYERS = [[1.3, 0, '#8296c6'], [0.8, 0.15, '#93a6d2'], [1.6, 0.02, '#7487b9'], [1.0, 0.17, '#8b9ecb'], [1.4, 0.05, '#7b8ec0']];

export default {
  id: 'ice-rock', label: 'Ice: snowy rock', words: { cover: 'Snow', earth: 'Rock' },
  design: { cover: SNOW, earth: { v1: ROCK, v2: ROCK } },
  shape: { overhang: 0.22, capT: 0.52, capR: 0.46, capBevel: 0.24, bodyR: 0.26, bodyBevel: 0.09 },
  lipShade: 0.7, sideTop: 1.06, sideBottom: 0.84,
  cover: { paint: snow, patch: 4.5, tint: { warm: [1.02, 1.01, 0.99], cool: [0.9, 0.96, 1.0], soft: [0.2, 0.8] }, glow: 0x0c1c36, material: { finish: COLD, shade: [1.1, 0.75, 0.4] } },
  sides: {
    tint: { warm: [1.08, 1.02, 0.98], cool: [0.88, 0.93, 1.03], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: 0x1f2d58, grain: cut, material: { finish: HARD, shade: [1.1, 0.95, 0.7] },
    v2: { paint: stone, layers: LAYERS }, v1: { paint: () => canvas(8, 8, (g) => { g.fillStyle = ROCK; g.fillRect(0, 0, 8, 8); }), plain: () => canvas(8, 8, (g) => { g.fillStyle = ROCK; g.fillRect(0, 0, 8, 8); }) },
  },
  vary: { label: 'Snowfall',
    v2: { label: 'Deep', sides: { material: { paint: FACES() }, crisp: { paint: FACES(true) } }, dress: tongues, blades: { density: 0.05, max: 220, margin: 0.8, least: 2.4, keep: (p, n) => n[1] > 0.9, round: false, draw: heap } },
    v1: { label: 'Light', shape: { overhang: 0.14, capT: 0.26, capR: 0.4, capBevel: 0.12 }, sides: { material: { paint: FACES() }, crisp: { paint: FACES(true) } }, dress: () => null,
      blades: { density: 0.2, margin: 0.3, keep: (p, n) => n[1] > 0.9, draw: addTuft, material: () => smallMat('frostgrass', null, () => ({ color: '#4fa58c', blades: true, sheen: 1 }), '#0a2a26') } } },
};
