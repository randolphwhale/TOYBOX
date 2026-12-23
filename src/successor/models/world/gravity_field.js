// Second round, plain: violet box, the fat pink arrow of the gravity toys pointing the way you will fall.
//   direction 'down' | 'up' | 'left' | 'right' | 'front' | 'back'. strength 0.25 .. 3: how briskly it nudges.
import { TAU, clamp } from '../worldkit.js';
import { zone, ZONE } from './_p_zone.js';
import { arrow, aim, PINK } from './_p_gravity.js';
import { shine } from './_plain.js';
const VEC = { down: [0, -1, 0], up: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0], front: [0, 0, 1], back: [0, 0, -1] }, wayOf = (o) => (VEC[o.direction] ? o.direction : 'down');
export default zone({
  id: 'gravity_field', label: 'Gravity Field', size: [12, 10, 12], color: ZONE.gravity, touch: (o) => 'touch only: inside, you fall ' + ({ front: 'to the front', back: 'to the back' }[wayOf(o)] || wayOf(o)),
  emblem(add, e, opts, m) { const n = m.node('needle', [0, 0, 0], e); aim(n, wayOf(opts)); add(arrow(-0.6, 0.6, 0, { shaft: 0.17, head: 0.42 }), shine(PINK), { in: n }); },
  move(e, t, opts, group) { const v = VEC[wayOf(opts)], s = clamp(opts.strength ?? 1, 0.25, 3), k = 0.06 * Math.sqrt(s) * (1 - Math.cos(t * TAU / (s > 1.5 ? 0.8 : 1.6))); e.position.y = e.userData.y; group.getObjectByName('needle').position.set(v[0] * k, v[1] * k, v[2] * k); },
  variants: [{ label: 'Pull down, 12 x 10 x 12 m', opts: {} }, { label: 'Pull up', opts: { direction: 'up', size: [6, 5, 6] } }, { label: 'Pull right', opts: { direction: 'right', size: [6, 5, 6] } }, { label: 'Pull to the front', opts: { direction: 'front', size: [6, 5, 6] } }, { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }],
  notes: 'A clear violet box with one fat pink arrow, the same arrow as on the gravity dial. It nudges the way you will fall inside, and nudges harder when the pull is strong.',
});
