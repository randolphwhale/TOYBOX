import { Model, THREE, M, TAU, lathe, ball, clamp } from '../worldkit.js';
// Second round, plain: two plump posts like chess pawns with a red light beam between their red lamps. length = metres between the posts.
import { shine, BLUE, RED } from './_plain.js';
const BEAM_Y = 1, R = 0.2, lenOf = (o = {}) => clamp(o.length ?? 6, 1, 30);
function pose(g, t, opts = {}) {
  const n = (q) => g.getObjectByName(q), hit = opts.state === 'tripped';
  const b = n('beam'); if (b) { const s = 1 + 0.12 * Math.sin(t * TAU * 1.5); b.scale.set(1, s, s); }
  for (const k of ['A', 'B']) { const c = (t % 0.9) / 0.9, q = hit ? Math.sin(clamp(c / 0.5) * Math.PI) : 0; n('lamp' + k).scale.setScalar(1 + q * 0.18); n('post' + k).scale.set(1 + q * 0.05, 1 - q * 0.06, 1 + q * 0.05); }
}
export default {
  id: 'logic_tripwire', label: 'Tripwire', family: 'Logic', size: [6.5, 1.2, 0.5],
  build(opts = {}) {
    const m = new Model(), L = lenOf(opts), hit = opts.state === 'tripped';
    for (const [k, s] of [['A', -1], ['B', 1]]) {
      const P = m.node('post' + k, [s * L / 2, 0, 0]), lamp = m.node('lamp' + k, [0, BEAM_Y, 0], P);
      m.add(lathe([[0.27, 0], [0.27, 0.1], [0.13, 0.36, 0.2], [0.11, 0.62, 0.1], [0.2, 0.8, 0.05], [0.17, 0.87], [0, 0.87]], { seg: 12, fillet: 0.05, steps: 1, cos: 0.2 }), shine(BLUE), { in: P });
      m.add(ball(R, 12, 9), hit ? shine(0xffd84a, { glow: 0.62 }) : shine(RED, { glow: 0.4 }), { in: lamp, ao: false });
    }
    if (!hit) { const b = m.node('beam', [0, BEAM_Y, 0]);
      m.add(new THREE.CylinderGeometry(0.055, 0.055, L - R * 1.7, 8, 1, true).rotateZ(Math.PI / 2), M(0xff4a56, { kind: 'glow' }), { in: b, ao: false, shadow: false }); }
    const g = m.done({ ao: 0.35 }); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Armed, 6 m', opts: {} }, { label: 'Tripped', opts: { state: 'tripped' } }, { label: 'Shortest, 1 m', opts: { length: 1 } }, { label: 'Long, 12 m', opts: { length: 12 } }],
  hitbox: (opts = {}) => { const L = lenOf(opts); return [...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.23, 1.2], pos: [s * L / 2, 0, 0], note: 'solid post' })), { type: 'box', size: [L - 0.4, 0.16, 0.16], pos: [0, BEAM_Y - 0.08, 0], sensor: true, note: 'the beam: touching it trips the wire' }]; },
  notes: 'Two plump blue posts with a red beam of light between their red lamps. Touch the beam and it goes out while both lamps flash yellow. The posts are solid, the beam is only felt. It can be anything from 1 to 30 metres long.',
};
