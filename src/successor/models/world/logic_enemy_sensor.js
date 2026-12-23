import { Model, TAU, V3, lathe, ball, tube, sstep } from '../worldkit.js';
// Second round, plain: a listening dish on a foot, with a horned lamp in the middle that stands for "enemy". Nodes: `turret` (turns), `lamp`.
import { shine, WHITE, RED } from './_plain.js';
import { LIT } from './_p_logicio.js';
const TEAL = 0x22c2ae, LAMP = { idle: [0xb7a6d8, 0.12], watch: [RED, 0.45], clear: [LIT, 0.62] }, stateOf = (o = {}) => (LAMP[o.state] ? o.state : 'watch');
function pose(g, t, opts = {}) {
  const st = stateOf(opts), T = g.getObjectByName('turret'), L = g.getObjectByName('lamp'), p = (t % 8) / 8;
  T.rotation.y = st === 'watch' ? 0.95 * (sstep(0.05, 0.2, p) - 2 * sstep(0.45, 0.62, p) + sstep(0.88, 1, p)) : 0; T.rotation.z = st === 'clear' ? Math.sin(t * TAU / 2) * 0.06 : 0;
  L.scale.setScalar(st === 'idle' ? 1 : 1 + 0.08 * Math.max(0, Math.sin(t * TAU * (st === 'watch' ? 1.5 : 0.75))));
}
export default {
  id: 'logic_enemy_sensor', label: 'Enemy Sensor', family: 'Logic', size: [1, 1.4, 0.9],
  build(opts = {}) {
    const m = new Model(), st = stateOf(opts), T = m.node('turret', [0, 0.82, 0]), H = m.node('head', [0, 0.06, 0], T, [-0.3, 0, 0]);
    m.add(lathe([[0.4, 0], [0.4, 0.1], [0.19, 0.3, 0.16], [0.13, 0.6], [0.15, 0.7], [0, 0.74]], { seg: 14, fillet: 0.06, steps: 1, cos: 0.1 }), shine(TEAL));
    // dish: one skin, back and front, with a fat lip
    m.add(lathe([[0, -0.2], [0.2, -0.17], [0.42, 0.04], [0.5, 0.2, 0.03], [0.43, 0.22, 0.03], [0.32, 0.07], [0, -0.05]], { seg: 16, fillet: 0.08, steps: 1, cos: 0 }).rotateX(Math.PI / 2), shine(WHITE), { in: H, ao: false });
    const L = m.node('lamp', [0, 0, 0.17], H), mat = shine(LAMP[st][0], { glow: LAMP[st][1] });
    m.add(ball(0.2, 10, 8), mat, { in: L, ao: false });
    for (const s of [-1, 1]) m.add(tube([[s * 0.1, 0.12, 0], [s * 0.2, 0.2, 0], [s * 0.2, 0.34, 0]], (v) => 0.075 * (1 - v * 0.75), undefined, { seg: 5, rings: 3, up: V3(0, 0, 1) }), mat, { in: L, ao: false });
    const g = m.done({ ao: 0.35 }); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Enemies near', opts: { state: 'watch' } }, { label: 'All clear (signal on)', opts: { state: 'clear' } }, { label: 'Waiting (no enemies yet)', opts: { state: 'idle' } }],
  hitbox: [{ type: 'cylinder', size: [0.4, 0.15], note: 'solid foot' }, { type: 'cylinder', size: [0.18, 0.7], pos: [0, 0.15, 0], note: 'solid post' }, { type: 'sphere', size: [0.46], pos: [0, 0.9, 0.05], note: 'solid dish' }],
  notes: 'A white dish that turns to and fro and listens for enemies. The horned lamp in the middle is red while enemies are near and turns yellow when they are gone and the signal is on. It is solid.',
};
