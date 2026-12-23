import { Model, TAU, clamp, sstep, tint, smooth, extrude, lathe } from '../worldkit.js';
// Second round, plain: a cream stone round arch, two painted doors, and a crown disc with a flag: a level to play.
import { shine, plain, YELLOW } from './_plain.js';
import { spiral, padlock } from './_p_levelgates.js';
const FLOOR = 0.18, SPRING = 2.45, IN = 1.1, D = 0.9, HX = 1.0, OPEN = 1.5, CROWN = 3.92;
const arc = (cx, cy, r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r, 0]; });
function pose(g, k) { const l = g.getObjectByName('leafL'), r = g.getObjectByName('leafR'); if (l) l.rotation.y = -OPEN * k; if (r) r.rotation.y = OPEN * k; }
function build({ state = 'closed', color = 0x9b6bff } = {}) {
  const m = new Model(), stone = plain(0xffecc8, { glow: 0.24 }), paint = shine(color);
  m.add(extrude([[-1.9, -1.05], [1.9, -1.05], [1.9, 1.05], [-1.9, 1.05]], FLOOR, { bevel: 0.06, round: 0.45, steps: 2, bseg: 1 }), stone, { p: [0, FLOOR / 2, 0], r: [-Math.PI / 2, 0, 0] });
  // the arch is one piece: broad feet, slimmer shoulders
  m.add(smooth(extrude([[-1.82, FLOOR - 0.04, 0], [-IN, FLOOR - 0.04, 0], ...arc(0, SPRING, IN, 1, 0, 10), [IN, FLOOR - 0.04, 0], [1.82, FLOOR - 0.04, 0], ...arc(0, SPRING, 1.66, 0, 1, 10)], D, { bevel: 0.1, round: 0, bseg: 1 }), 0.6), stone);
  m.add(lathe([[0, -0.62], [0.38, -0.6], [0.52, -0.5], [0.52, 0.5], [0.38, 0.6], [0, 0.62]], { seg: 16, fillet: 0, steps: 1, cos: 0.1 }), shine(YELLOW), { p: [0, CROWN, 0], r: [Math.PI / 2, 0, 0], ao: false });
  for (const s of [1, -1]) m.add(extrude([[-0.24, -0.36], [-0.1, -0.36], [-0.1, -0.09], [0.36, 0.12], [-0.24, 0.37]], 0.1, { bevel: 0.03, round: 0.03, steps: 1, bseg: 1 }), paint, { p: [0, CROWN, s * 0.63], r: [0, s > 0 ? 0 : Math.PI, 0], ao: false });
  // back wall, and the slow spiral in front of it
  m.add(extrude([[-IN - 0.05, FLOOR - 0.04], [IN + 0.05, FLOOR - 0.04], ...arc(0, SPRING, IN + 0.05, 0, 1, 10)], 0.14, { bevel: 0.01, round: 0, bseg: 1 }), paint, { p: [0, 0, -0.32], ao: false });
  if (state !== 'locked') m.add(spiral(0.88), plain(tint(color, 0.2), { glow: 0.5 }), { in: m.node('swirl', [0, 2.0, -0.22]), ao: false, shadow: false });
  for (const s of [1, -1]) m.add(extrude([[HX - IN + 0.01, 0, 0], [HX - 0.005, 0, 0], ...arc(HX - 0.005, SPRING - FLOOR - 0.02, IN - 0.015, 0.5, 1, 5)], 0.18, { bevel: 0.045, round: 0, bseg: 1 }), paint, { in: m.node(s > 0 ? 'leafL' : 'leafR', [-s * HX, FLOOR + 0.02, 0.1]), s: [s, 1, 1], ao: false, shade: (x, y) => 0.84 + 0.16 * sstep(0, 1.8, y) });
  if (state === 'locked') padlock(m, m.node('lock', [0, 1.75, 0.19]), 1.1);
  const g = m.done({ ao: 0.4 }); pose(g, state === 'open' ? 1 : 0); return g;
}
export default {
  id: 'progress_door', label: 'Level Door', family: 'Level flow', size: [3.8, 4.44, 2.1], build,
  animate(g, t, { state } = {}) {
    const s = g.getObjectByName('swirl'), k = g.getObjectByName('lock'), c = t % 6;
    if (s) s.rotation.z = (t % 7) / 7 * TAU;
    if (state === 'cycle') pose(g, sstep(0.8, 1.7, c) * (1 - sstep(4.4, 5.2, c)) + Math.sin(clamp((c - 1.7) / 0.7) * Math.PI) * -0.05);
    if (k) { const u = t % 3; k.rotation.z = u < 0.5 ? Math.sin(u * 40) * 0.1 * (1 - u * 2) : 0; }
  },
  variants: [{ label: 'Closed', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Locked', opts: { state: 'locked' } }, { label: 'Opening and closing', opts: { state: 'cycle' } }, { label: 'Another level colour', opts: { color: 0x3f9bf0 } }],
  hitbox: ({ state } = {}) => [
    { type: 'box', size: [3.8, FLOOR, 2.1], pos: [0, 0, 0], note: 'step' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.62, SPRING + 0.4 - FLOOR, D], pos: [s * 1.44, FLOOR, 0], note: 'side of the arch' })),
    { type: 'box', size: [1.8, 0.85, D], pos: [0, 3.4, 0], note: 'top of the arch' },
    { type: 'box', size: [2.2, 3.2, 0.14], pos: [0, FLOOR, -0.32], note: 'back wall' },
    ...(state === 'open' ? [-1, 1].map((s) => ({ type: 'box', size: [0.18, 2.6, 1.0], pos: [s * 0.97, FLOOR, 0.6], note: 'open door' })) : [{ type: 'box', size: [2.2, 3.2, 0.18], pos: [0, FLOOR, 0.1], note: 'shut doors, switch off as they open' }]),
  ],
  notes: 'A round arch of cream stone with two painted doors and a flag on the crown, because there is a level to play behind it. The doors swing open on a slow spiral. A locked one wears the same padlock as the Locked Door, and the paint takes the colour of the level.',
};
