// Second round, plain: the shared zone box in red, with the toy camera behind a "not allowed" ring. Nodes `emblem`, `sign`, `reel0`, `reel1`.
import { TAU, tube } from '../worldkit.js';
import { shine, RED } from './_plain.js';
import { zone } from './_p_zone.js';
import { toyCamera } from './_p_camera.js';
const SIZE = [4, 4, 4], R = 0.5, Z = 0.36;
export default zone({
  id: 'cam_blocker', label: 'Camera Blocker', size: SIZE, color: RED, touch: 'stops only the camera; Pip walks straight through',
  emblem(add, node, opts, m) {
    toyCamera(m, m.node('cam', [0, -0.05, -0.12], node), { k: 0.52 }); const red = shine(RED), sign = m.node('sign', [0, 0, Z], node), o = { in: sign };
    add(tube(Array.from({ length: 16 }, (_, i) => [Math.sin(i / 16 * TAU) * R, Math.cos(i / 16 * TAU) * R, 0]), 0.075, 0.075, { closed: true, seg: 5, rings: 16 }), red, o);
    add(tube([[-R * 0.7, R * 0.7, 0], [R * 0.7, -R * 0.7, 0]], 0.075, 0.075, { seg: 6, rings: 1, caps: false }), red, o);
  },
  move(e, t, opts, group) { // the camera nudges forward, the sign pushes it back
    e.rotation.y = 0.25 * Math.sin(t * TAU / 6); const q = t % 2, push = q < 0.8 ? Math.sin(q / 0.8 * Math.PI) : 0, back = q > 0.5 && q < 1.3 ? Math.sin((q - 0.5) / 0.8 * Math.PI) : 0;
    group.getObjectByName('cam').position.z = -0.12 + 0.05 * push - 0.14 * back; group.getObjectByName('sign').scale.setScalar(1 + 0.08 * back);
  },
  variants: [{ label: 'Normal', opts: {} }, { label: 'Small', opts: { size: [2, 2, 2] } }, { label: 'Long', opts: { size: [12, 3, 3] } }],
  notes: 'The camera can not enter this box or look through it, so nobody can peek at a secret. A big red "not allowed" sign keeps the toy camera back. Pip walks straight through, and players never see it.',
});
