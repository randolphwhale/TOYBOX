// Second round, plain: the shared zone box with the chunky toy camera floating in it. The lens (+Z) points where the shot looks. Nodes `emblem`, `reel0`, `reel1`.
import { zone } from './_p_zone.js';
import { toyCamera, turnReels } from './_p_camera.js';
const SIZE = [8, 4, 8];
export default zone({
  id: 'cam_volume', label: 'Camera Volume', size: SIZE, color: 0x45b4ff, touch: 'touch only: directs the camera while Pip is inside',
  emblem(add, node, opts, m) { toyCamera(m, node, { k: 0.8 }); },
  move(e, t, opts, group) { e.rotation.set(0.05 * Math.sin(t * Math.PI / 1.5), 0.22 * Math.sin(t * Math.PI / 3), 0); turnReels(group, t); },
  variants: [{ label: 'Normal', opts: {} }, { label: 'Round', opts: { shape: 'round' } }, { label: 'Small', opts: { size: [2, 2, 2] } }, { label: 'Big', opts: { size: [14, 6, 10] } }],
  notes: 'While Pip is inside this box, the camera does what the maker chose. The same toy camera as the Camera Mark floats in the middle and looks along the shot. Its reels turn. Nothing is solid, and players never see it.',
});
