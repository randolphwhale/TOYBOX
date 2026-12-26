// Cloud, Storm: a thundercloud. Heavy violet puffs with light caught inside them, shining gold through the folds.
// The maker's choice: Thunder (bolts strike down from under the lip) or Brewing (only the glow in the folds).
import * as THREE from 'three';
import { canvas, softField } from '../terrainPaint.js';
import { Skin, openWalls, coverWalls, puff, puffs, beads, swells, tuft, puffMaterial, smooth, hash, random } from './cloudParts.js';

const TOP = '#b3abda', SIDE = '#776da9';
const ground = () => puffs(512, { seed: 17, n: 16, r: [66, 126], dir: 0.9, spread: 1.7, head: '#c6c0e8', body: TOP, dip: '#8a7fbd', deep: 0.75, blur: 3 });
// The folds between these puffs are gold where the light gets out; the shader below lets it out only here and there
const heaped = () => puffs(512, { seed: 23, n: 30, r: [50, 108], dir: Math.PI / 2, spread: 0.7, head: '#8f86c2', body: SIDE, dip: '#ffc95c', deep: 0.95, off: 0.26, blur: 1.5 });
const bare = () => canvas(8, 8, (g) => { g.fillStyle = SIDE; g.fillRect(0, 0, 8, 8); });
const under = () => canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 41, 60, 40, 95, ['#8e8a96', '#6a6678', '#949098'], '50'); });
const tint = { warm: [1.05, 1.0, 1.0], cool: [0.9, 0.92, 1.02] }, SHADE = [1.0, 1.15, 0.55];
const FOLDS = { key: 'stormFolds', glsl: /* glsl */`
vec3 tbPaint(vec3 p, vec3 n, vec3 c){ float gold = smoothstep(-0.12, 0.25, c.r - c.b), here = smoothstep(0.42, 0.66, 0.65 * tbN(p * vec3(0.42, 0.55, 0.42) + 5.0) + 0.35 * tbN(p * 1.1)); vec3 fold = vec3(0.10, 0.075, 0.23); return mix(c, mix(fold, vec3(1.0, 0.62, 0.16), here), gold); }` };
const lit = (key, glow) => ({ key: 'storm' + key, glsl: /* glsl */`
vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ const vec3 L = vec3(0.3, 0.59, 0.11); float k = dot(lit, L) / max(0.03, dot(c, L)), f = 1.0 - facing; f *= f; lit = mix(lit, c * k, 0.7);
  lit *= mix(mix(vec3(1.0, 1.0, 1.35), vec3(1.2, 1.15, 1.35), smoothstep(0.3, 0.68, k)), vec3(1.0), smoothstep(0.55, 1.0, k));
  lit += (vec3(0.86, 0.80, 1.0) - 0.4 * lit) * f * f * 0.38 * min(1.0, k * k * 1.5);${glow ? `
  float gold = smoothstep(0.02, 0.4, c.r - c.b); lit = mix(lit, c * 1.45 + vec3(0.10, 0.05, 0.0), gold);` : ''} return lit; }` });
const LIGHT = lit('Soft', false), GLOW = lit('Glow', true), PUFF = { ...tint, finish: LIGHT, shade: [1.1, 1.25, 0.5] };
const tone = (h, up) => 0.78 + 0.2 * smooth(h * 1.4) + 0.08 * smooth((up + 0.6) / 1.1), bead = (up) => 0.66 + 0.4 * smooth((up + 0.85) / 1.3);

// A bolt: a thick flat zigzag with a point at each end, standing out from the wall. at: its head; s: along the wall; n: out of it
function bolt(M, at, s, n, len, w, hand) {
  const shape = [[0.55, 0], [0.24, 0.4], [0.86, 0.36], [-0.5, 1], [0.0, 0.56], [-0.62, 0.62]].map(([x, y]) => [x * w * hand, -y * len]); if (hand < 0) shape.reverse(); // the outline, one way round
  const flat = shape.map(([x, y]) => new THREE.Vector2(x, y)), area = THREE.ShapeUtils.area(flat), tris = THREE.ShapeUtils.triangulateShape(flat, []), turn = ((s[0] * n[2] - s[2] * n[0]) > 0) === (area > 0), N = flat.length, thick = Math.min(0.13, w * 0.4);
  const P = (i, z, k = 1) => { const mx = shape.reduce((a, q) => a + q[0], 0) / N, my = -len * 0.45, x = mx + (shape[i][0] - mx) * k, y = my + (shape[i][1] - my) * k; return [at[0] + s[0] * x + n[0] * z, at[1] + y, at[2] + s[2] * x + n[2] * z]; }, face = (a, b, c, bright) => { const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1, nn = m.map((q) => q / l), i = M.put(a, nn, bright); M.put(b, nn, bright); M.put(c, nn, bright); M.idx.push(i, i + 1, i + 2); };
  const tri = (a, b, c, k) => (turn ? face(a, b, c, k) : face(a, c, b, k));
  for (const [a, b, c] of tris) { const fw = THREE.ShapeUtils.area([flat[a], flat[b], flat[c]]) > 0 === area > 0, [q, r] = fw ? [b, c] : [c, b]; tri(P(a, thick, 0.84), P(q, thick, 0.84), P(r, thick, 0.84), 1.1); tri(P(a, -thick), P(r, -thick), P(q, -thick), 0.8); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; tri(P(i, -thick), P(j, -thick), P(j, thick * 0.4), 0.86); tri(P(i, -thick), P(j, thick * 0.4), P(i, thick * 0.4), 0.86); tri(P(i, thick * 0.4), P(j, thick * 0.4), P(j, thick, 0.84), 1.0); tri(P(i, thick * 0.4), P(j, thick, 0.84), P(i, thick, 0.84), 1.0); }
}
const GOLD = { key: 'stormBolt', glsl: 'vec3 tbFinish(vec3 p, vec3 n, vec3 lit, vec3 c, float facing){ return c * 1.12 + 0.12 * lit; }' };
const dress = (thunder) => (q) => {
  const { blocks, body, base, materials, shift, seed } = q, W = new Skin(), C = new Skin(), P = new Skin(), B = new Skin(), own = coverWalls(q, 0.25), walls = openWalls(body, blocks);
  puff(W, walls, { field: swells([1.8, 1.5, 1.8], 3), out: 0.2, back: 0.2, head: 0.5, base, shade: tone }); puff(C, own.up, { field: swells([1.5, 1.35, 1.5], 5), out: 0.16, back: 0.04, head: 0.4, shade: tone });
  beads(P, own.lip, { r: [0.42, 0.95], out: 0.36, lift: -0.1, flat: 0.8, every: 1.12, seed: 3, shade: bead });
  if (thunder) for (const w of walls) { const H = w.t1 - w.t0, L = w.s1 - w.s0; if (H < 1.3 || L < 1.6) continue; const s = 2 - w.a, S = [0, 0, 0], n = [0, 0, 0], R = random(hash(w.at * 40, w.a * 3 + w.sg, seed)), many = Math.max(1, Math.round(L / 6)); S[s] = 1; n[w.a] = w.sg;
    for (let i = 0; i < many; i++) { const len = Math.min(H * 0.66, 1.5 + 0.8 * R()), at = [0, w.t1 - 0.3, 0]; at[s] = w.s0 + (i + 0.3 + 0.4 * R()) * L / many; at[w.a] = w.at + w.sg * 0.1; bolt(B, at, S, n, len, len * 0.3, R() < 0.5 ? 1 : -1); } }
  return [W.mesh(materials.side('#ffffff'), 'cloud-side'), C.mesh(materials.cover, 'cloud-top'), P.mesh(puffMaterial('storm:top', TOP, shift.cover, PUFF, 0x0c0a18), 'cloud-lip'), B.mesh(puffMaterial('storm:bolt', '#ffd24a', null, { finish: GOLD }, 0x000000), 'cloud-bolts')].filter(Boolean);
};
export default {
  id: 'cloud_storm', label: 'Cloud: Storm', words: { cover: 'Cloud top', earth: 'Cloud' },
  design: { cover: TOP, earth: { v1: SIDE, v2: SIDE } },
  shape: { overhang: 0.05, capT: 0.5, capR: 0.5, capBevel: 0.22, bodyR: 0.44, bodyBevel: 0.14, bandM: 4 },
  lipShade: 0.8, sideTop: 1.0, sideBottom: 0.8,
  cover: { paint: ground, patch: 5, tint: { ...tint, soft: [0.2, 0.8] }, glow: 0x0c0a18, material: { finish: LIGHT, shade: SHADE } },
  sides: { tint: { ...tint, freq: [1 / 6, 1 / 4, 1 / 6] }, glow: 0x0c0a18, grain: under, inset: 0.3, material: { paint: FOLDS, finish: GLOW, shade: SHADE }, v1: { paint: heaped, plain: bare }, v2: { paint: heaped, plain: bare, layers: [[999, 0.3, '#ffffff']] } },
  blades: { density: 0.05, max: 180, margin: 0.9, least: 2.4, keep: (p, n) => n[1] > 0.9, round: false, draw: tuft },
  dress: dress(true),
  vary: { label: 'Cloud', v2: { label: 'Thunder' }, v1: { label: 'Brewing', dress: dress(false) } },
};
