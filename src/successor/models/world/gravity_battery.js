// Second round, plain: a comet that is a cannon. A round body with a wide mouth in front (+Z), a swept tail behind, a glowing shot inside.
// The middle (where shots start) is at y = CY. Nodes: `capsule` (bob, recoil) > `halo` = the lip (swells before a shot),
// `comet` = the glowing shot, `tongue` = the tail.
import { Model, V3, TAU, lathe, warp, ring, ball, sstep, clamp, M } from '../worldkit.js';
import { shine, BLUE, YELLOW, INK } from './_plain.js';
import { PINK } from './_p_gravity.js';
export const CY = 1;
const FWD = [Math.PI / 2, 0, 0];
export function pose(group, { charge = 1, swell = 0, kick = 0, bob = 0, t = 0 } = {}) {
  const n = (k) => group.getObjectByName(k), c = n('capsule'); if (!c) return;
  c.position.set(0, CY + bob, -kick * 0.16); c.rotation.x = -kick * 0.12; c.scale.set(1 + swell * 0.06 - kick * 0.05, 1 + swell * 0.06 - kick * 0.05, 1 - swell * 0.06 + kick * 0.08);
  n('halo').scale.setScalar(1 + swell * 0.1);
  const k = sstep(0, 1, charge), s = n('comet'); s.visible = k > 0.02; s.scale.setScalar(Math.max(0.02, k * (1 + swell * 0.08)));
  n('tongue').rotation.set(Math.sin(t * TAU / 1.5) * 0.08, Math.sin(t * TAU / 3) * 0.12, 0);
}
export default {
  id: 'gravity_battery', label: 'Comet Battery', family: 'World effects and gravity', size: [2, 2, 2], centre: CY,
  build(opts = {}) {
    const m = new Model(), cap = m.node('capsule', [0, CY, 0]), halo = m.node('halo', [0, 0, 0.76], cap), shot = m.node('comet', [0, 0, 0.66], cap), tail = m.node('tongue', [0, 0, 0.02], cap);
    m.add(lathe([[0, -0.42], [0.36, -0.36], [0.6, -0.12], [0.66, 0.16], [0.56, 0.46], [0.5, 0.58], [0.6, 0.78]], { seg: 14, fillet: 0, steps: 1, cos: -1 }), shine(BLUE), { in: cap, r: FWD });
    m.add(lathe([[0.58, 0.74], [0, 0.52]], { seg: 16, fillet: 0, cos: 0 }), M(INK), { in: cap, r: FWD, ao: false });
    m.add(ring(0, 0.6, 0.6, 0.13, 0.13, { seg: 6, rings: 16 }), shine(PINK), { in: halo, r: FWD });
    m.add(ball(0.36, 12, 7), shine(YELLOW, { glow: 0.35 }), { in: shot, ao: false });
    // one plump tail, turned on the same axis as the body so they meet in a clean line, then swept up to a point
    m.add(warp(lathe([[0.5, 0], [0.53, 0.22], [0.42, 0.52], [0.22, 0.78], [0, 0.98]], { seg: 14, fillet: 0, steps: 1, cos: -1 }), (v) => { v.z += 1.15 * Math.max(0, v.y - 0.25) ** 2; }, -1), shine(YELLOW), { in: tail, r: [-Math.PI / 2, 0, 0], ao: false });
    const g = m.done({ ground: false, ao: 0.35 }); this.animate(g, 0, opts); return g;
  },
  animate(group, t, opts = {}) {
    const bob = Math.sin(t * TAU / 3) * 0.04;
    if (opts.state === 'empty') return pose(group, { charge: 0, bob, t });
    if (opts.state !== 'cycle') return pose(group, { charge: 1, bob, t, swell: 0.15 + 0.15 * Math.sin(t * TAU / 1.5) });
    const T = 3, u = ((t % T) + T) % T; // the shot leaves at u = 0, then a new one grows
    pose(group, { charge: clamp((u - 0.9) / 1.3), kick: Math.exp(-u * 4) * Math.cos(u * 9), swell: sstep(T - 0.5, T - 0.05, u) * 1.4, bob, t });
  },
  variants: [{ label: 'Charged', opts: { state: 'full' } }, { label: 'Empty', opts: { state: 'empty' } }, { label: 'Charging and firing', opts: { state: 'cycle' } }],
  hitbox: [{ type: 'sphere', size: [0.66], pos: [0, CY, 0.16], note: 'body' }, { type: 'cylinder', size: [0.72, 0.36], pos: [0, CY, 0.52], rot: FWD, note: 'mouth' }],
  notes: 'A comet that is also a cannon: a round blue body, a wide pink mouth that points the way it shoots and a swept yellow tail. A glowing ball grows in the mouth, the body puffs up, and out goes the shot with a kick. The body and mouth are solid; the tail is not.',
};
