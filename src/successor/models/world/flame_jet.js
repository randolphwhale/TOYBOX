import { Model, lathe, sstep } from '../worldkit.js';
// Second round, plain: a blue trumpet with a gold lip that blows one tall flame.
import { shine, plain, gold, BLUE } from './_plain.js';
import { addFlame, flicker } from './_p_fire.js';
const MOUTH = 0.5, HEIGHT = 3.5;
function build(opts = {}) {
  const m = new Model(), h = opts.height ?? HEIGHT;
  m.add(lathe([[0.68, 0], [0.68, 0.1, 0.05], [0.4, 0.2, 0.14], [0.42, 0.42, 0.1], [0.5, 0.46]], { seg: 14, fillet: 0.05, steps: 1, cos: 0 }), shine(BLUE));
  m.add(lathe([[0.44, 0.38], [0.58, 0.4, 0.05], [0.58, 0.55, 0.05], [0.4, 0.55, 0], [0.36, 0.38]], { seg: 14, steps: 1, cos: 0.1 }), gold(), { ao: false });
  m.add(lathe([[0.37, 0.4], [0, 0.4]], { seg: 12 }), plain(0x6a3a5c), { ao: false, shadow: false });
  addFlame(m, { p: [0, MOUTH, 0], r: 0.62, h: h + 0.1, full: 1 });
  const g = m.done({ ao: 0.35 }), s = opts.state || 'on'; g.getObjectByName('flame').userData.h = h; pose(g, { on: s === 'on' || s === 'timed', warn: s === 'warn', t: 0.6 }); return g;
}
// The one place that turns timer state into a look. grow 0..1 = how far the column has shot up; the warning is the same flame, small and coughing.
export function pose(group, { on, warn, grow = 1, t }) {
  const f = group.getObjectByName('flame'), H = f.userData.h; f.visible = (!!on && grow > 0.01) || !!warn;
  const cough = 0.24 + 0.07 * Math.sin(t / 2.4 * Math.PI * 2 * 9); on ? flicker(f, t, 0.6 + 0.4 * grow, grow) : flicker(f, t, 0.55, cough * HEIGHT / H);
}
export default {
  id: 'flame_jet', label: 'Flame Jet', family: 'Hazards', size: [1.4, 0.55, 1.4], build,
  animate(group, t, opts = {}) {
    group.getObjectByName('flame').userData.h = opts.height ?? HEIGHT;
    if (opts.state === 'timed') { const k = ((t % 4.8) + 4.8) % 4.8, on = k > 2.4, q = k - 2.4; // 2.4 s rest (last 0.6 s sputter), 2.4 s fire
      return pose(group, { on, warn: !on && k > 1.8, grow: on ? sstep(-0.04, 0.16, q) * (1 - sstep(2.2, 2.4, q)) : 0, t }); }
    const s = opts.state || 'on'; pose(group, { on: s === 'on', warn: s === 'warn', t });
  },
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Warning sputter', opts: { state: 'warn' } }, { label: 'Off', opts: { state: 'off' } }, { label: 'Timed loop', opts: { state: 'timed' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.68, 0.14], pos: [0, 0, 0], note: 'foot, solid' }, { type: 'cylinder', size: [0.56, 0.55], pos: [0, 0, 0], note: 'nozzle, solid, can be stood on while the fire is out' },
    ...((o.state || 'on') === 'on' ? [{ type: 'cylinder', size: [0.58, (o.height ?? HEIGHT) * 0.6], pos: [0, 0.55, 0], sensor: true, hurts: true, note: 'fire, only while it burns' }, { type: 'cylinder', size: [0.32, (o.height ?? HEIGHT) * 0.28], pos: [0, 0.55 + (o.height ?? HEIGHT) * 0.6, 0], sensor: true, hurts: true, note: 'its tip' }] : [])],
  notes: 'A shiny blue trumpet with a gold lip that blows one tall, fat flame. It coughs a small flame first as a warning. The nozzle is solid and safe to stand on while the fire is out.',
};
