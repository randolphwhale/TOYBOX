// Cloud, Billow: a fair-weather cloud heaped up in round lobes, cream where the sun falls and lilac underneath. The walls are lobes, never flat.
// Stepped ("Heaped"): big round lobes. Strata ("Drifting"): long low ones, lying on their side.
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { Puffs, openWalls, coverWalls, heap, rim, roundLobes, tuft, cloudLight, puffMaterial, smooth } from './cloudParts.js';

const TOP = '#fff6ea', SIDE = '#faf3fb';
// From above: broad soft swells that lie over each other, each with a faint lilac dip along one side and no outline
function billows() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = TOP; g.fillRect(0, 0, S, S); const R = rng(17);
    for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, r = 46 + R() * 58, a = 0.9 + (R() - 0.5) * 2.4, d = r * 0.3, dx = Math.cos(a) * d, dy = Math.sin(a) * d;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const X = x + ox, Y = y + oy; if (X < -r * 2 || Y < -r * 2 || X > S + r * 2 || Y > S + r * 2) continue;
        let h = g.createRadialGradient(X + dx, Y + dy, r * 0.55, X + dx, Y + dy, r * 1.05); h.addColorStop(0, 'rgba(206,184,226,0.62)'); h.addColorStop(1, 'rgba(206,184,226,0)'); g.fillStyle = h; g.fillRect(X - r * 2, Y - r * 2, r * 4, r * 4);
        h = g.createRadialGradient(X, Y, r * 0.5, X, Y, r); h.addColorStop(0, '#fffaf1'); h.addColorStop(0.7, '#fff7ecf0'); h.addColorStop(1, '#fff7ec00'); g.fillStyle = h; g.fillRect(X - r * 2, Y - r * 2, r * 4, r * 4); } }
    soften(g, S, S, 4);
  });
}
const quiet = () => canvas(256, 256, (g, S) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S); softField(g, S, 8, 30, 20, 60, ['#efe6f6', '#ffffff'], '40'); });
const bed = () => canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 41, 60, 40, 95, ['#96908e', '#6e6c78', '#9a9694'], '40'); });
const LIGHT = cloudLight('Billow', [1.0, 0.98, 1.36], [1.3, 1.22, 1.42], [1.0, 0.95, 0.86], 0.35), SHADE = [0.85, 1.05, 0.45];
const cover = { warm: [1.02, 1.01, 0.98], cool: [0.95, 0.94, 1.0], finish: LIGHT, shade: SHADE };

function dress(q) {
  const { runs, blocks, body, stretches, mode, base, shift, seed } = q, peak = Math.max(...blocks.map((b) => b.hi[1])), lie = mode === 'v1';
  const under = (up, k) => 0.66 + 0.38 * smooth((up + 0.75) / 1.25) - 0.05 * k * k, height = (y) => 0.86 + 0.16 * smooth((y - base) / Math.max(1, Math.min(6, peak - base))), W = new Puffs(), C = new Puffs();
  heap(W, openWalls(body, blocks), { size: lie ? 2.3 : 1.4, flat: lie ? 0.4 : 0.86, seed, shade: (p, k, up) => height(p[1]) * under(up, k) });
  const top = (p, k, up) => under(up, k); heap(C, coverWalls(stretches, blocks), { size: 1.4, out: 0.14, seed, shade: top }); rim(C, q, { seed, shade: top });
  return [W.mesh(puffMaterial('billow:side', SIDE, shift.earth, cover, 0x1c1726), 'cloud-side'), C.mesh(puffMaterial('billow:top', TOP, shift.cover, cover, 0x16110c), 'cloud-top')].filter(Boolean);
}
export default {
  id: 'cloud_billow', label: 'Cloud: Billow', words: { cover: 'Cloud top', earth: 'Cloud' }, looks: { v2: 'Heaped', v1: 'Drifting' },
  design: { cover: TOP, earth: { v1: SIDE, v2: SIDE } },
  shape: { overhang: 0.06, capT: 0.5, capR: 0.5, capBevel: 0.22, bodyR: 0.34, bodyBevel: 0.2 },
  lipShade: 0.72, sideTop: 0.98, sideBottom: 0.74,
  cover: { paint: billows, patch: 5, tint: { warm: cover.warm, cool: cover.cool, soft: [0.2, 0.8] }, glow: 0x16110c, material: { finish: LIGHT, shade: SHADE } },
  sides: { tint: { warm: [1.02, 1.0, 1.0], cool: [0.95, 0.94, 1.0], freq: [1 / 6, 1 / 4, 1 / 6] }, glow: 0x1c1726, grain: bed, outline: () => 0.13, material: { finish: LIGHT, shade: SHADE, color: SIDE }, v1: { paint: quiet, plain: null }, v2: { paint: quiet, layers: [[2, 0, SIDE], [2.2, 0.02, SIDE]] } },
  blades: { density: 0.07, max: 200, margin: 0.7, least: 2, draw: (B, s) => tuft(B, s) },
  dress,
  roundDress: (q) => roundLobes(q, { shade: (p, k) => 1.03 - 0.16 * k * k }).mesh(puffMaterial('billow:top', TOP, q.shift.cover, cover, 0x16110c), 'cloud-top'),
};
