// Weather Machine, second round. A plump boiler with a horn that puffs out a cloud. The one emblem says which weather.
// Nodes: `horn` (squashes with each puff), `puff` (the cloud).
import { Model, TAU, lathe, ball, extrude, starPts, sstep } from '../worldkit.js';
import { shine, SKY, WHITE, YELLOW } from './_plain.js';
const HY = 1.18, MOUTH = 0.84;
const drop = [[0, 0.4, 0], ...Array.from({ length: 9 }, (_, i) => { const a = 2.65 + i / 8 * 4.12; return [Math.cos(a) * 0.26, Math.sin(a) * 0.26 - 0.1, 0]; })];
const flake = Array.from({ length: 24 }, (_, i) => { const a = (Math.floor(i / 4) + [-0.5, 0, 0, 0.5][i % 4]) / 6 * TAU + TAU / 12, e = i % 4 === 1 ? -1 : i % 4 === 2 ? 1 : 0, r = e ? 0.33 : 0.13; return [Math.cos(a) * r - Math.sin(a) * e * 0.065, Math.sin(a) * r + Math.cos(a) * e * 0.065, 0]; }).filter((_, i) => i % 4 !== 3);
const bolt = [[0.16, 0.4], [-0.3, -0.08], [-0.05, -0.08], [-0.16, -0.4], [0.3, 0.1], [0.05, 0.1]];
const ART = { sun: [starPts(0.35, 0.25, 8).map((p) => [...p, 0]), YELLOW], rain: [drop, WHITE], snow: [flake, WHITE], storm: [bolt.map((p) => [...p, 0.02]), YELLOW] };
export function pose(g, t) {
  const u = ((t / 2.4) % 1 + 1) % 1, k = Math.sin(sstep(0, 0.3, u) * Math.PI), p = g.getObjectByName('puff'), h = g.getObjectByName('horn');
  h.scale.set(1 + k * 0.06, 1 - k * 0.12, 1 + k * 0.06); p.position.y = HY + MOUTH + 0.15 + 0.1 * Math.sin((u - 0.15) * TAU); p.scale.setScalar(1 + 0.08 * Math.sin((u - 0.05) * TAU)); p.rotation.y = Math.sin(t * TAU / 9.6) * 0.3;
}
export default {
  id: 'weather_machine', label: 'Weather Machine', family: 'World effects', size: [2, 3, 2],
  build(opts = {}) {
    const m = new Model(), [art, tone] = ART[opts.weather] || ART.sun;
    m.add(lathe([[0.98, 0, 0.05], [0.98, 0.16, 0.08], [0.86, 0.26, 0.08], [0.78, 0.98, 0.25], [0.3, 1.24, 0.1], [0, 1.24]], { seg: 16, steps: 1, cos: 0.2 }), shine(SKY), { shade: (x, y) => 0.82 + 0.18 * sstep(0, 0.8, y) });
    m.add(lathe([[0.44, 0], [0.34, 0.4, 0.3], [0.66, MOUTH - 0.14], [0.66, MOUTH], [0.5, MOUTH], [0, MOUTH - 0.2]], { seg: 14, fillet: 0.07, steps: 1, cos: 0.2 }), shine(YELLOW), { in: m.node('horn', [0, HY, 0]) });
    m.add(extrude(art, 0.16, { bevel: 0.04, round: 0.03, steps: 1, bseg: 1 }), shine(tone), { p: [0, 0.64, 0.8], r: [-0.18, 0, 0], ao: false });
    const puff = m.node('puff', [0, HY + MOUTH + 0.15, 0]);
    for (const [x, y, z, r] of [[0, 0.22, 0, 0.44], [-0.42, 0.08, 0.02, 0.3], [0.42, 0.1, -0.02, 0.32]]) m.add(ball(r, 10, 7), shine(WHITE), { in: puff, p: [x, y, z], ao: false });
    const g = m.done({ ao: 0.35 }); pose(g, 0); return g;
  },
  pose, animate: pose,
  variants: [{ label: 'Sunshine', opts: { weather: 'sun' } }, { label: 'Rain', opts: { weather: 'rain' } }, { label: 'Snow', opts: { weather: 'snow' } }, { label: 'Storm', opts: { weather: 'storm' } }],
  hitbox: [{ type: 'cylinder', size: [0.9, 1.2], pos: [0, 0, 0], note: 'boiler' }, { type: 'cylinder', size: [0.56, 0.82], pos: [0, 1.2, 0], note: 'horn' }],
  notes: 'A plump blue boiler with a yellow horn that puffs out a fat white cloud. The one big emblem on its belly says which weather it makes: sun, raindrop, snowflake or lightning. The boiler and the horn are solid, the cloud is not.',
};
