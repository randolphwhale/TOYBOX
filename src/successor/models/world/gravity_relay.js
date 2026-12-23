// Second round, plain: one fat arrow with a little moon running round it on a gold ring. The arrow says which way you will fall.
// It floats, and its origin is its CENTRE, as in the old part. Nodes: `needle` = everything that points (its +Y is the pull; the game
// sets its quaternion) > `halo` = the ring and the moon (turns about the arrow).
import { Model, TAU, ring, ball } from '../worldkit.js';
import { gold, shine, SKY } from './_plain.js';
import { arrow, aim, swing, PINK } from './_p_gravity.js';
const R = 0.76, Y = -0.2;
export default {
  id: 'gravity_relay', label: 'Orbit Relay', family: 'World effects and gravity', size: [2, 2, 2],
  build(opts = {}) {
    const m = new Model(), needle = m.node('needle'), halo = m.node('halo', [0, Y, 0], needle);
    m.add(arrow(-0.85, 0.98, 0.12, { shaft: 0.2, head: 0.52 }), shine(PINK), { in: needle });
    m.add(ring(0, R, R, 0.085, 0.085, { seg: 6, rings: 24 }), gold(), { in: halo });
    m.add(ball(0.24, 12, 8), shine(SKY), { in: halo, p: [R, 0, 0], ao: false });
    const g = m.done({ ground: false, ao: 0.3 }); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = g.getObjectByName('needle'); g.getObjectByName('halo').rotation.y = t * 1.7;
    if (opts.dir) return aim(n, opts.dir);
    const T = 2.4, i = Math.floor(t / T); n.rotation.set(0, 0, Math.PI * (1 + i + swing(t % T - 0.08)));
  },
  variants: [{ label: 'Flown through: it flips', opts: {} }, { label: 'Next pull: up', opts: { dir: 'up' } }, { label: 'Next pull: down', opts: { dir: 'down' } }, { label: 'Next pull: right', opts: { dir: 'right' } }, { label: 'Next pull: front', opts: { dir: 'front' } }],
  hitbox: [{ type: 'sphere', size: [1.4], pos: [0, 0, 0], sensor: true, note: 'touch only: fly through anywhere near it' }],
  notes: 'One fat pink arrow with a little blue moon running round it on a gold ring. The arrow shows which way you will fall when you fly through, and the whole thing tips over to point any of six ways. Nothing on it is solid, so it never knocks you off course.',
};
