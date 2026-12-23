// Second round, plain: one floating pink hoop, fat at the bottom and slim at the top, with a gold star riding on it.
import { Model, TAU, V3, tube, extrude, starPts, clamp, sstep } from '../worldkit.js';
import { shine, gold } from './_plain.js';
const CY = 1.4, R = 1.2, thick = (v) => 0.155 + 0.055 * Math.cos(v * TAU); // v = 0 at the bottom
function build() {
  const m = new Model(), hoop = m.node('hoop', [0, CY, 0]);
  m.add(tube(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [-Math.sin(a) * R, -Math.cos(a) * R, 0]; }), thick, thick, { closed: true, seg: 8, rings: 28, up: V3(0, 0, 1) }), shine(0xff4fa0), { in: hoop, ao: false });
  const st = m.node('star', [0, R - 0.06, 0], hoop); m.add(extrude(starPts(0.4, 0.23), 0.36, { bevel: 0.12, round: 0, steps: 1, bseg: 1 }), gold(), { in: st, ao: false });
  return m.done({ ao: 0 });
}
// k = 1 the moment someone flies through, fading to 0: the hoop swells and springs back while the star does one lap of it.
export function pose(g, t, k = 0) {
  const hoop = g.getObjectByName('hoop'), st = g.getObjectByName('star'); if (!hoop) return; const u = 1 - clamp(k), on = k > 0;
  hoop.position.y = CY + Math.sin(t * 2) * 0.04; hoop.scale.setScalar(1 + (on ? Math.sin(u * 15) * k * k * 0.14 : 0));
  const a = on ? sstep(0, 0.85, u) * TAU : 0; st.position.set(Math.sin(a) * (R - 0.06), Math.cos(a) * (R - 0.06), 0); st.rotation.z = -a * 2 + Math.sin(t * 1.6) * 0.12;
}
const N = 12;
export default {
  id: 'style_hoop', label: 'Trick Hoop', family: 'Sports and party', size: [2.7, 3, 0.4], build, pose,
  animate(g, t, opts = {}) { pose(g, t, opts.state === 'through' ? clamp(1 - (t % 2.4) / 1.3) : 0); },
  variants: [{ label: 'Ready', opts: {} }, { label: 'Someone jumps through', opts: { state: 'through' } }],
  hitbox: [
    ...Array.from({ length: N }, (_, i) => { const a = i / N * TAU, h = 0.3, x = Math.sin(a) * R, y = CY + Math.cos(a) * R; return { type: 'box', size: [2 * R * Math.tan(Math.PI / N) + 0.08, h, h], pos: [x - Math.sin(a) * h / 2, y - Math.cos(a) * h / 2, 0], rot: [0, 0, -a], ...(i ? {} : { note: 'solid hoop' }) }; }),
    { type: 'box', size: [1.7, 1.7, 0.3], pos: [0, CY - 0.85, 0], sensor: true, note: 'trick zone in the opening' },
  ],
  notes: 'A shiny pink hoop, fat at the bottom and slim at the top, with one gold star riding on it. It floats and bobs, on the ground or high in the air. Jump through and the hoop springs while the star races once round it. The hoop is solid and the opening is clear.',
};
