import { Model, M, THREE, ball, lathe, sstep } from '../worldkit.js';
import { crisp } from './_craft.js';
import { iron } from './_scenery_craft.js';
// A map pin as tall as Lad: a big glossy head, a steel needle stuck in the ground and a pennant in the head's own colour.
// Node: `pennant` (at the needle, moved vertex by vertex in animate()).
const PIN = 0xe8443a, STEEL = 0x8794ac, LEN = 0.86, HIGH = 0.5, Y = 1.36, TOP = 1.92;
const hex = (c, d) => new THREE.Color(c ?? d).getHex();
const cloth = () => { const g = new THREE.BoxGeometry(LEN, HIGH, 0.04, 10, 1, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) / LEN + 0.5; P.setXYZ(i, u * LEN + 0.03, P.getY(i) * (1 - u * 0.86), P.getZ(i)); } g.computeVertexNormals(); return g; };
export function pose(g, t) {
  const mesh = g.getObjectByName('pennant')?.children[0]; if (!mesh) return; const P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, B = (mesh.geometry.userData.base ||= { p: P.array.slice(), n: N.array.slice() });
  for (let i = 0; i < P.count; i++) {
    const x = B.p[i * 3], u = x / LEN, a = u * 5 - t * 4.2, amp = 0.09 * sstep(0, 0.5, u), dz = Math.cos(a) * amp * 5 / LEN, l = Math.hypot(1, dz), nz = B.n[i * 3 + 2];
    P.setXYZ(i, x, B.p[i * 3 + 1] - u * u * 0.05, B.p[i * 3 + 2] + Math.sin(a) * amp); if (Math.abs(nz) > 0.5) N.setXYZ(i, -dz / l * nz, 0, nz / l);
  }
  P.needsUpdate = N.needsUpdate = true;
}
export default {
  id: 'map_marker', old: 'rpg_map_marker', label: 'Map Marker', family: 'Signs and shops', size: [1.1, 2.2, 0.56],
  palette: [{ key: 'pin', label: 'Pin', design: '#e8443a' }, { key: 'needle', label: 'Needle', design: '#8794ac' }],
  build({ colors = {} } = {}) {
    const m = new Model(), c = hex(colors.pin, PIN), steel = iron(hex(colors.needle, STEEL));
    m.add(crisp(lathe([[0, 0], [0.05, 0], [0.05, TOP - 0.2], [0, TOP - 0.2]], { seg: 10, fillet: 0 })), steel, {});
    m.add(crisp(lathe([[0, 0], [0.2, 0], [0.2, 0.05], [0.09, 0.14], [0, 0.14]], { seg: 16, fillet: 0 })), steel, { ao: false });
    m.add(crisp(lathe([[0, 0], [0.13, 0], [0.13, 0.1], [0, 0.1]], { seg: 16, fillet: 0 })), M(c, { kind: 'gloss', reflect: 0.04, glow: 0.14 }), { p: [0, TOP - 0.27, 0], shade: 0.8, ao: false });
    m.add(ball(0.27, 22, 14), M(c, { kind: 'gloss', reflect: 0.05, glow: 0.14 }), { p: [0, TOP, 0], ao: false });
    m.add(cloth(), M(c, { rim: 0.12, glow: 0.2 }), { in: m.node('pennant', [0, Y, 0]), ao: false });
    const g = m.done({ ao: 0 }); g.getObjectByName('pennant').children[0].userData.noBatch = true; pose(g, 0); return g;
  },
  animate: (g, t) => pose(g, t),
  variants: [{ label: 'Red', opts: {} }, { label: 'Another colour', opts: { colors: { pin: '#2f8fe0' } } }],
  hitbox: [{ type: 'cylinder', size: [0.08, 1.65], pos: [0, 0, 0], note: 'needle' }, { type: 'cylinder', size: [0.25, 0.54], pos: [0, 1.65, 0], note: 'head' }],
  blurb: 'A map pin as tall as Lad, stuck in the ground, with a pennant in the same colour.',
  notes: 'The old one was a stick with a flat flag and a ring on the ground. The pole and the flag are kept. The head is new, so that it looks like a pin on a map and not like a Checkpoint. The pennant can be walked through.',
};
