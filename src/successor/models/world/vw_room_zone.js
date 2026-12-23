// Second round, plain: magenta box, one fat picture frame with a doorway in it. The camera frames this one room.
//   camera 'level' | 'angled' | 'top' | 'side' | 'follow'; lock 'clear' puts the padlock of the Locked Door in the frame.
import { TAU } from '../worldkit.js';
import { zone, icon, ZONE } from './_p_zone.js';
import { shine, WHITE, YELLOW } from './_plain.js';
import { padlock } from './_p_levelgates.js';
const TILT = { angled: 0.6, top: 1.3 };
export default zone({
  id: 'vw_room_zone', label: 'View Room', size: [20, 8, 14], color: ZONE.viewRoom, touch: 'touch only: the camera frames this room while Pip is inside',
  emblem(add, e, opts, m) {
    const n = m.node('look', [0, 0, 0], e), R = (w, h, r) => [[-w, -h, r], [w, -h, r], [w, h, r], [-w, h, r]];
    add(icon(R(0.66, 0.5, 0.16), 0.24, { holes: [R(0.49, 0.33, 0.06).reverse()], steps: 2 }), shine(WHITE), { in: n });
    if (opts.lock === 'clear') { const l = m.node('lock', [0, 0.07, 0], n); for (const r of [0, Math.PI]) padlock(m, m.node(r ? 'lock2' : 'lock1', [0, 0, 0], l, [0, r, 0]), 0.5); }
    else add(icon([[-0.17, -0.38, 0.02], [0.17, -0.38, 0.02], [0.17, 0.17, 0.16], [-0.17, 0.17, 0.16]], 0.18, { steps: 3 }), shine(YELLOW), { in: n });
  },
  move(e, t, opts, group) { const n = group.getObjectByName('look'), k = opts.camera; n.rotation.x = -(TILT[k] || 0); n.position.x = k === 'follow' ? 0.25 * Math.sin(t * TAU / 4) : 0; e.rotation.y = 0.2 * Math.sin(t * TAU / 6); },
  variants: [{ label: 'Normal, 20 x 8 x 14 m', opts: {} }, { label: 'Top shot', opts: { camera: 'top' } }, { label: 'Locks until the room is clear', opts: { lock: 'clear' } }, { label: 'Small, 4 x 3 x 4 m', opts: { size: [4, 3, 4] } }],
  notes: 'A clear magenta box that is one room for the camera. A white picture frame with a yellow doorway in it tilts with the angle of the shot. A padlock in the frame means the room locks until it is clear.',
});
