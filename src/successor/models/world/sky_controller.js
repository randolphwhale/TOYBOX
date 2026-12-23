// Sky Controller, second round. A day and night wheel in a cloud: whatever stands on top is what the sky does.
// Nodes: `orbit` (rotation.z = -((hour - 6) / 24) * 2 PI: the sun comes up on the left at 6 and stands on top at 12), `moon` (kept upright), `sun`.
import { Model, THREE, TAU, ball, warp, extrude, starPts } from '../worldkit.js';
import { shine, GRAPE, SKY, WHITE, YELLOW } from './_plain.js';
const CY = 1.16, R = 0.8, D = 0.3, Q = 0.44;
const half = (s) => extrude(Array.from({ length: 10 }, (_, i) => { const a = s * TAU / 4 + (i / 9) * Math.PI; return [Math.cos(a) * R, Math.sin(a) * R, 0]; }), D, { bevel: 0.06, bseg: 1 });
export function pose(g, t, opts = {}) {
  const k = opts.hour != null ? (opts.hour - 6) / 24 : t / 16 + 0.13, z = -k * TAU; // one toy day in 16 seconds
  g.getObjectByName('orbit').rotation.z = z; g.getObjectByName('moon').rotation.z = -z + Math.sin(t * TAU / 4) * 0.12; g.getObjectByName('sun').rotation.z = -t * TAU / 16;
}
export default {
  id: 'sky_controller', label: 'Sky Controller', family: 'World effects', size: [1.6, 2, 1.6],
  build(opts = {}) {
    const m = new Model(), white = shine(WHITE), orbit = m.node('orbit', [0, CY, 0]);
    m.add(half(1), shine(SKY), { in: orbit, ao: false }); m.add(half(-1), shine(GRAPE), { in: orbit, ao: false });
    const o = (n, x) => ({ in: m.node(n, [x, 0, 0], orbit), ao: false });
    m.add(extrude(starPts(0.33, 0.235, 8), D + 0.16, { bevel: 0.05, round: 0, steps: 1, bseg: 1 }), shine(YELLOW), o('sun', -Q));
    const c = new THREE.Shape(); c.absarc(0, 0, 0.27, 0.95, TAU - 0.95 + 0, false); c.absarc(0.16, 0, 0.22, -1.65, 1.65, true);
    m.add(extrude(c, D + 0.16, { bevel: 0.03, bseg: 1, curve: 8 }), shine(0xfff0a8), o('moon', Q));
    for (const [x, y, z, r] of [[0, 0.26, 0.02, 0.5], [-0.5, 0.2, 0.04, 0.32], [0.5, 0.18, -0.02, 0.3]]) m.add(warp(ball(r, 12, 7), (v) => { v.y = Math.max(-y, v.y); }), white, { p: [x, y, z] });
    const g = m.done({ ao: 0.35 }); pose(g, 0, opts); return g;
  },
  pose, animate: pose,
  variants: [{ label: 'Running', opts: {} }, { label: 'Noon', opts: { hour: 12 } }, { label: 'Midnight', opts: { hour: 0 } }],
  hitbox: [{ type: 'box', size: [1.5, 0.5, 0.9], note: 'cloud foot' }, { type: 'box', size: [1.5, 1.5, D], pos: [0, CY - 0.75, 0], note: 'the wheel' }],
  notes: 'A big wheel, half day and half night, turning in a plump white cloud. The sun on top means noon and the moon on top means midnight, and the other one hides in the cloud. The wheel follows the hour of the level. The cloud and the wheel are solid.',
};
