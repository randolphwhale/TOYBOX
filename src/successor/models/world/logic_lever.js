import { Model, lathe, extrude, ball } from '../worldkit.js';
// Second round, plain: a fat arm with a ball grip in a half round foot. Leans left for off, right for on, where one lamp lights.
import { shine, GRAPE, RED, WHITE } from './_plain.js';
import { lit, show } from './_p_logicio.js';
const PIVOT = 0.34, THROW = 0.7;
export function poseLever(g, k) { g.getObjectByName('handle').rotation.x = -THROW + k * 2 * THROW; show(g, 'lampLit', k > 0.5); show(g, 'lampOff', k <= 0.5); }
const HOUSE = [[-0.8, 0, 0.06], [0.8, 0, 0.06], ...Array.from({ length: 11 }, (_, i) => { const a = i / 10 * Math.PI; return [Math.cos(a) * 0.8, 0.12 + Math.sin(a) * 0.44, 0]; })];
export default {
  id: 'logic_lever', label: 'Big Lever', family: 'Logic', size: [1.7, 2.1, 1.2],
  build({ state, color = RED } = {}) {
    const m = new Model(), swing = m.node('swing', [0, PIVOT, 0], m.root, [0, Math.PI / 2, 0]), h = m.node('handle', [0, 0, 0], swing); // `swing` turns the lever's own axis, so the game still drives handle.rotation.x from -0.7 to 0.7
    m.add(extrude(HOUSE, 1.1, { bevel: 0.12, bseg: 1, steps: 2 }), shine(GRAPE));
    m.add(lathe([[0.12, 0], [0.085, 1.2]], { seg: 10, fillet: 0 }), shine(WHITE), { in: h, ao: false });
    m.add(ball(0.32, 14, 10), shine(color), { in: h, p: [0, 1.38, 0], ao: false });
    for (const [n, mat] of [['lampOff', shine(0x6f3fb8)], ['lampLit', lit()]]) m.add(ball(0.2, 12, 7, 1, 0.75, 1), mat, { in: m.node(n), p: [0.6, 0.4, 0], r: [0, 0, -0.65], ao: false });
    const g = m.done({ ao: 0.35 }); poseLever(g, state === 'on' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) {
    if (state) return poseLever(g, state === 'on' ? 1 : 0);
    const P = 3.6, c = ((t % P) + P) % P, on = c < P / 2, u = on ? c : c - P / 2, d = 0.22, k = u < d ? (u / d) ** 2 : 1 - Math.abs(Math.sin((u - d) * 16)) * Math.exp(-(u - d) * 9) * 0.1; poseLever(g, on ? k : 1 - k);
  },
  variants: [{ label: 'Off', opts: { state: 'off' } }, { label: 'On (lit)', opts: { state: 'on' } }, { label: 'Another colour', opts: { state: 'on', color: 0x3f9bf0 } }],
  hitbox: ({ state } = {}) => { const s = state === 'on' ? 1 : -1, at = (d) => [s * Math.sin(THROW) * d, PIVOT + Math.cos(THROW) * d, 0]; return [{ type: 'box', size: [1.6, 0.2, 1.1], note: 'foot' }, { type: 'box', size: [1.1, 0.32, 1.1], pos: [0, 0.2, 0], note: 'top of the foot' },
    { type: 'box', size: [0.22, 0.85, 0.22], pos: at(0.28), rot: [0, 0, -s * THROW], note: 'the arm, moves with the handle' }, { type: 'sphere', size: [0.32], pos: at(1.38), note: 'the ball grip, moves with the handle' }]; },
  notes: 'A really big toy lever: a fat white arm with a ball grip in a round purple foot. It throws from left (off) to right (on) with a little bounce, and the lamp on the right lights up. The ball can take any colour, and everything is solid.',
};
