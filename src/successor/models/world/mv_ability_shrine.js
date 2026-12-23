import { Model, TAU, lathe, ball, warp, mix, sstep } from '../worldkit.js';
// Second round, plain: a big stone flower opens and holds up a new ability, exactly the picture its gate shows.
import { shine, WHITE, YELLOW } from './_plain.js';
import { colorOf, picture, ABILITY } from './_p_ability.js';
const FLOAT = 1.78, BASE = 0.24;
function build(opts = {}) {
  const id = opts.ability || 'double_jump', m = new Model();
  m.add(lathe([[0, 0], [1.08, 0], [1.0, BASE], [0, BASE]], { seg: 16, fillet: 0.08, steps: 1, cos: 0.2 }), shine(0xcdbffa, { reflect: 0.03 }));
  const cup = m.node('petals', [0, BASE - 0.04, 0]);
  for (let i = 0; i < 5; i++) m.add(warp(ball(1, 7, 6, 0.44, 0.5, 0.13), (v) => { const y = (v.y + 0.5), k = 0.66 + 0.5 * y; v.x *= k; v.z += 0.3 + 0.62 * y - 0.16 * y * y - v.x * v.x * 0.55; v.y = y * 0.92; }, -1), shine(0xff86b4, { glow: 0.24 }), { in: cup, r: [0, i / 5 * TAU, 0], ao: false, shade: (x, y) => 0.8 + 0.24 * sstep(0, 0.7, y) });
  m.add(ball(0.42, 10, 5, 1, 0.5, 1), shine(YELLOW), { in: cup, p: [0, 0.24, 0], ao: false });
  const spin = m.node('spin', [0, 0, 0], m.node('float', [0, FLOAT, 0]));
  m.add(lathe([[0, -0.13], [0.6, -0.13], [0.6, 0.13], [0, 0.13]], { seg: 16, fillet: 0.09, steps: 1, cos: 0.6 }).rotateX(Math.PI / 2), shine(colorOf(id), { glow: 0.24 }), { in: spin, ao: false });
  m.add(picture(id, 0.42, 0.38), shine(WHITE, { glow: 0.26 }), { in: spin, ao: false });
  const g = m.done({ ao: 0.3 }); pose(g, opts.state === 'taken' ? 1 : 0); return g;
}
// k: 0 full .. 1 taken: the medal is gone and the petals lie down
export function pose(g, k) { g.getObjectByName('float').visible = k < 0.5; g.getObjectByName('petals').scale.set(mix(1, 1.13, k), mix(1, 0.62, k), mix(1, 1.13, k)); }
export default {
  id: 'mv_ability_shrine', label: 'Ability Shrine', family: 'Pets, quests and exploration', size: [2.4, 2.4, 2.4], build, pose,
  animate(g, t, { state } = {}) {
    pose(g, state === 'taken' ? 1 : 0); if (state === 'taken') return; const w = Math.sin(t * TAU / 2.8), c = g.getObjectByName('petals');
    g.getObjectByName('float').position.y = FLOAT + w * 0.07; g.getObjectByName('spin').rotation.y = Math.sin(t * TAU / 5.6) * 0.6; c.scale.set(1 + w * 0.03, 1 - w * 0.05, 1 + w * 0.03);
  },
  variants: [...['double_jump', 'dash', 'ground_pound', 'glide'].map((ability) => ({ label: ABILITY[ability][0], opts: { ability } })), { label: 'Taken', opts: { state: 'taken' } }],
  hitbox: (opts = {}) => [{ type: 'cylinder', size: [1.06, BASE], pos: [0, 0, 0], note: 'step' }, { type: 'cylinder', size: [0.9, opts.state === 'taken' ? 0.5 : 0.82], pos: [0, BASE, 0], note: 'flower' }, ...(opts.state === 'taken' ? [] : [{ type: 'sphere', size: [0.6], pos: [0, FLOAT, 0], sensor: true, note: 'touch to learn the ability' }])],
  notes: 'A big flower on a round stone holds up a medal. The medal has the colour and the picture of its ability, exactly as on the gate that wants it. When Pip takes it, the petals lie down.',
};
