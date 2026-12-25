import { Model, V3, TAU, lathe, tube, clamp } from '../worldkit.js';
// Second round, plain: the chunky toy camera on three fat legs. Node `cam` (pivot at the lens height, rotation.x = -pitch), in it `reel0`, `reel1`.
import { shine, SKY } from './_plain.js';
import { toyCamera, turnReels } from './_p_camera.js';
const num = (v, d) => (v == null || v === '' || !Number.isFinite(+v) ? d : +v), rad = (o) => -num(o.pitch, -10) * Math.PI / 180, high = (o) => Math.max(0.6, num(o.height, 1.6)), K = 0.8;
export default {
  id: 'camera_mark', label: 'Camera Mark', family: 'Zones and markers', size: [0.8, 1.8, 0.8],
  build(opts = {}) {
    const m = new Model(), h = high(opts), top = h - 0.27, cam = m.node('cam', [0, h, 0], m.root, [rad(opts), 0, 0]), blue = shine(SKY);
    toyCamera(m, cam, { k: K, number: Math.round(num(opts.order, 1)), wide: clamp(num(opts.fov, 55) / 55, 0.75, 1.35) });
    for (const a of [TAU / 6, -TAU / 6, Math.PI]) m.add(tube([[Math.sin(a) * 0.44, 0.05, Math.cos(a) * 0.44], [Math.sin(a) * 0.05, top - 0.02, Math.cos(a) * 0.05]], (v) => 0.11 - 0.035 * v, undefined, { seg: 6, rings: 1, up: V3(Math.sin(a), 0, Math.cos(a)) }), blue);
    m.add(lathe([[0, -0.12], [0.13, -0.12], [0.2, 0.05], [0, 0.1]], { seg: 10, fillet: 0.04, steps: 1 }), blue, { p: [0, top, 0] });
    return m.done({ ao: 0.3 });
  },
  animate(group, t, opts = {}) { turnReels(group, t); const c = group.getObjectByName('cam'); c.rotation.set(rad(opts) + 0.02 * Math.sin(t * Math.PI), 0, 0.02 * Math.sin(t * Math.PI / 2)); },
  variants: [{ label: 'Shot 1', opts: {} }, { label: 'Shot 2, high up, looks down', opts: { order: 2, height: 3, pitch: -35 } }, { label: 'Shot 3, low, looks up', opts: { order: 3, height: 0.8, pitch: 25 } }, { label: 'Shot 4, wide picture', opts: { order: 4, fov: 90 } }],
  hitbox: (opts = {}) => { const h = high(opts); return [{ type: 'cylinder', size: [0.45, h - 0.27], pos: [0, 0, 0], sensor: true, note: 'legs, to click on in the editor; never blocks Lad' }, { type: 'box', size: [0.6, 0.95, 1.1], pos: [0, h - 0.27, 0.08], rot: [rad(opts), 0, 0], sensor: true, note: 'camera, to click on' }]; },
  notes: 'A chunky toy film camera on three fat legs, with the shot number on its side. The big yellow lens points where the shot looks and gets wider when the picture is wider. The reels turn, the legs grow with the height. A marker for the maker: hidden in play, never in the way.',
};
