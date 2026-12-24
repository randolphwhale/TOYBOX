import { Model, THREE, M, V3, TAU, tube, lathe, picture, mix, sstep } from '../worldkit.js';
// Second round, plain: one fat crook of a post and one big glowing lantern swinging from it. Nodes: `lantern` (pivot at the hook), `halo` (only when lit).
import { shine } from './_plain.js';
const PX = -0.32, HOOK = [0.24, 3.02, 0], PAINT = 0x4a6fd8, WARM = 0xffd257;
const haloTex = () => picture('lamp_post_halo2', 64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [t, a] of [[0, 0.6], [0.4, 0.28], [0.75, 0.06], [1, 0]]) q.addColorStop(t, `rgba(255,255,255,${a})`); g.fillStyle = q; g.fillRect(0, 0, w, w); });
function pose(g, t) { const L = g.getObjectByName('lantern'); if (L) L.rotation.set(Math.sin(t * TAU / 4) * 0.05, 0, Math.sin(t * TAU / 4 + 1.1) * 0.09); }
export default {
  id: 'lamp_post', label: 'Lamp Post', family: 'Scenery', size: [0.8, 3.4, 0.8],
  build(opts = {}) {
    const lit = opts.state !== 'off', light = new THREE.Color(opts.color ?? WARM).getHex(), m = new Model(), paint = shine(PAINT);
    m.add(lathe([[0.35, 0], [0.35, 0.12], [0.19, 0.3, 0.14], [0.13, 0.62, 0.2], [0.115, 2.72]], { seg: 12, fillet: 0.05, steps: 1, cos: 0.2 }), paint, { p: [PX, 0, 0] });
    m.add(tube([[PX, 2.7, 0], [PX + 0.04, 3.02, 0], [PX + 0.28, 3.27, 0], [HOOK[0] - 0.04, 3.2, 0], [HOOK[0], 2.94, 0]], (v) => mix(0.117, 0.09, v), undefined, { seg: 8, rings: 9, up: V3(0, 0, 1), caps: false }), paint);
    const L = m.node('lantern', HOOK), I = { in: L, ao: false };
    m.add(lathe([[0, -0.88], [0.18, -0.88], [0.33, -0.62, 0.14], [0.28, -0.3], [0, -0.3]], { seg: 12, fillet: 0.08, steps: 1, cos: 0 }), lit ? M(light, { kind: 'glow' }) : shine(0xc4e6f4, { glow: 0.25 }), { ...I, shade: lit ? (x, y) => mix(0.9, 1.25, sstep(-0.3, -0.7, y)) : 1 });
    m.add(lathe([[0, -0.37], [0.39, -0.37], [0.39, -0.27], [0.17, -0.12, 0.1], [0.08, 0.02], [0, 0.03]], { seg: 12, fillet: 0.04, steps: 1, cos: 0.3 }), paint, I);
    const g = m.done({ ao: 0.35 });
    if (lit) { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: light, transparent: true, depthWrite: false, opacity: 0.6 })); h.name = 'halo'; h.position.set(0, -0.6, 0); h.scale.setScalar(1.8); g.getObjectByName('lantern').add(h); }
    return g;
  },
  animate: pose,
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Off', opts: { state: 'off' } }],
  hitbox: [
    { type: 'cylinder', size: [0.33, 0.2], pos: [PX, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.13, 2.8], pos: [PX, 0.2, 0], note: 'post' },
    { type: 'cylinder', size: [0.34, 0.9], pos: [HOOK[0], 2.16, 0], note: 'lantern, Lad walks under it' }, { type: 'box', size: [0.76, 0.36, 0.2], pos: [-0.04, 3.0, 0], note: 'crook' },
  ],
  notes: 'One fat blue post that curls over at the top, with one big glowing lantern swinging from it. It can be on or off, and the light can be any colour. The post and lantern are solid, and Lad can walk under the lantern.',
};
