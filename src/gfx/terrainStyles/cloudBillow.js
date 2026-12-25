// Cloud, Billow: a fair-weather cloud, cream on top and heaped up in soft white puffs with lilac under their bellies. No wall is flat: every one swells in and out.
// The maker's choice: Heaped (round puffs, piled up) or Drifting (long low banks, lying on the wind).
import { canvas, softField } from '../terrainPaint.js';
import { Skin, openWalls, coverWalls, puff, beads, puffs, swells, tuft, cloudLight, puffMaterial, smooth } from './cloudParts.js';

const TOP = '#fff6ea', SIDE = '#fbf6fd';
const ground = () => puffs(512, { seed: 17, n: 15, r: [66, 126], dir: 0.9, spread: 1.7, head: '#fffdf6', body: '#fff7ec', dip: '#d3c0e6', deep: 0.6, blur: 3 });
const heaped = () => puffs(512, { seed: 23, n: 34, r: [44, 104], dir: Math.PI / 2, spread: 0.7, head: '#ffffff', body: '#fbf6fd', dip: '#b3a4e0', deep: 0.85, off: 0.3, blur: 1.5 });
const banks = () => puffs(512, { seed: 29, n: 44, r: [22, 50], wide: 3, dir: Math.PI / 2, spread: 0.4, head: '#ffffff', body: '#fbf6fd', dip: '#b3a4e0', deep: 0.8, off: 0.32, blur: 1.5 });
const under = () => canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 41, 60, 40, 95, ['#96908e', '#6e6c78', '#9a9694'], '40'); });
const LIGHT = cloudLight('Billow', [1.4, 1.36, 1.78], [1.52, 1.46, 1.68], [1.0, 0.95, 0.86], 0.3), SHADE = [0.95, 1.15, 0.3], tint = { warm: [1.02, 1.01, 0.98], cool: [0.95, 0.94, 1.0] };

const tone = (h, up) => 0.8 + 0.14 * smooth(h * 1.4) + 0.08 * smooth((up + 0.6) / 1.1);
const PUFF = { ...tint, finish: LIGHT, shade: [1.1, 1.3, 0.12] }, bead = (up, k) => 0.78 + 0.26 * smooth((up + 0.85) / 1.2); // white heads, lilac bellies
const dress = (size, lobe) => (q) => {
  const { blocks, body, base, materials, shift } = q, W = new Skin(), C = new Skin(), P = new Skin(), walls = openWalls(body, blocks), peak = Math.max(...blocks.map((b) => b.hi[1])), low = (y) => 0.86 + 0.14 * smooth((y - base) / Math.max(1, Math.min(5, peak - base)));
  puff(W, walls, { field: swells(size, 3), out: 0.2, back: 0.2, head: 0.5, base, shade: (h, up, p) => low(p[1]) * tone(h, up) });
  const own = coverWalls(q, 0.2); puff(C, own.up, { field: swells([1.5, 1.35, 1.5], 5), out: 0.16, back: 0.04, head: 0.4, shade: tone });
  beads(P, own.lip, { ...lobe, lift: -0.1, shade: bead });
  return [W.mesh(materials.side(SIDE), 'cloud-side'), C.mesh(materials.cover, 'cloud-top'), P.mesh(puffMaterial('billow:top', TOP, shift.cover, PUFF, 0x16110c), 'cloud-lip')].filter(Boolean);
};
export default {
  id: 'cloud_billow', label: 'Cloud: Billow', words: { cover: 'Cloud top', earth: 'Cloud' },
  design: { cover: TOP, earth: { v1: '#e6daf6', v2: '#e6daf6' } },
  shape: { overhang: 0.05, capT: 0.5, capR: 0.5, capBevel: 0.22, bodyR: 0.44, bodyBevel: 0.14, bandM: 4 },
  lipShade: 0.8, sideTop: 0.98, sideBottom: 0.74,
  cover: { paint: ground, patch: 5, tint: { ...tint, soft: [0.2, 0.8] }, glow: 0x16110c, material: { finish: LIGHT, shade: SHADE } },
  sides: { tint: { ...tint, freq: [1 / 6, 1 / 4, 1 / 6] }, glow: 0x1c1726, grain: under, inset: 0.3, material: { finish: LIGHT, shade: SHADE }, v1: { paint: banks, plain: null }, v2: { paint: heaped, layers: [[999, 0.3, SIDE]] } },
  blades: { density: 0.06, max: 200, margin: 0.9, least: 2.4, keep: (p, n) => n[1] > 0.9, round: false, draw: tuft },
  dress: dress([1.7, 1.35, 1.7], { r: [0.34, 0.74], out: 0.34, flat: 0.84, every: 1.16 }),
  vary: { label: 'Cloud', v2: { label: 'Heaped' }, v1: { label: 'Drifting', dress: dress([3, 0.95, 3], { r: [0.6, 1.25], out: 0.34, flat: 0.42, every: 1.2 }) } },
};
