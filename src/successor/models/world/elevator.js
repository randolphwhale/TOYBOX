import { Model, lathe, sstep, mix } from '../worldkit.js';
// Second round, plain: a lift. Yellow rim with cut corners, blue deck, an up and a down button, one fat bellows.
import { shine, plain, YELLOW, BLUE, WHITE } from './_plain.js';
import { dims, cut, body, deck, emblem, signSize, machines, small, under } from './_p_platforms.js';
const H = 0.5; // bellows height at rest
const tri = (k) => emblem([[-0.8 * k, -0.42 * k], [0.8 * k, -0.42 * k], [0, 0.48 * k]], { round: 0.14 * k, steps: 2 });
export function pose(g, s, up) { // s: stretch of the bellows, up: which button is lit
  g.getObjectByName('bellows').scale.y = s; g.getObjectByName('arrow_up').visible = up; g.getObjectByName('arrow_down').visible = !up;
}
export default {
  id: 'elevator', label: 'Elevator', family: 'Contraptions', size: [3, 0.5, 3],
  build(opts = {}) {
    const [w, d] = dims(opts), corner = cut(0.5 * small(w, d)), m = new Model(), k = signSize(w, d), { at, k: q } = machines(w, d), yellow = shine(YELLOW), white = shine(WHITE);
    m.add(body(w, d, corner), yellow, { shade: under }); m.add(deck(w, d, corner), shine(BLUE));
    [['arrow_up', -1], ['arrow_down', 1]].forEach(([n, s]) => { const o = { p: [0, 0, s * 0.56 * k], r: [0, s > 0 ? Math.PI : 0, 0], ao: false, shadow: false };
      m.add(tri(k), shine(0x8fa6ff), o); m.add(tri(k), white, { ...o, p: [0, 0.006, o.p[2]], in: m.node(n) }); });
    const bel = m.node('bellows', [0, 0, 0]), P = [[0, -H], [0.6 * q, -H]]; for (let i = 0; i < 2; i++) P.push([0.8 * q, -H + 0.125 + i * 0.25], [0.6 * q, -H + 0.25 + i * 0.25]);
    for (const [x, z] of at) m.add(lathe(P, { seg: 14, fillet: 0.05, steps: 1, cos: 0.2 }), plain(WHITE, { glow: 0.25 }), { in: bel, p: [x, 0, z], ao: false, shade: (a, y, c, nx, ny) => 1 - 0.2 * Math.max(0, ny) });
    const g = m.done({ ground: false, ao: 0.35 }); pose(g, 1, true); return g;
  },
  animate(g, t) { const u = ((t % 5) + 5) % 5, up = u < 2.5; pose(g, up ? mix(0.65, 1.35, sstep(0.3, 1.6, u)) : mix(1.35, 0.65, sstep(2.8, 4.6, u)), up); },
  variants: [{ label: 'Standard 3 x 3 m', opts: {} }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5] } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts), { at, k } = machines(w, d); return [{ type: 'box', size: [w, 0.5, d], note: 'solid, stand on it' }, ...at.map(([x, z]) => ({ type: 'cylinder', size: [0.75 * k, H], pos: [x, -H, z], note: 'bellows' }))]; },
  notes: 'A lift with a sunny yellow rim, cut corners and a blue deck with an up and a down button. The button for the way it is going lights up. A fat white bellows underneath stretches as it rises and folds as it sinks.',
};
