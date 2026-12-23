import { M, THREE, lathe, rbox, picture, panel } from '../worldkit.js';
// The one chunky toy film camera of the Camera Mark, Camera Volume and Camera Blocker: loaf body, big flared lens, two fat reels.
// It looks along +Z, its middle is at the node's origin, about 0.8 m wide, 1.3 m tall and 1.5 m long at k = 1.
import { shine, YELLOW, WHITE } from './_plain.js';
export const LILAC = 0xa27cf0;
const PAINT = () => shine(0xffffff, { glow: 0 }), dot = () => new THREE.CircleGeometry(0.088, 7); // colour comes from the vertices, so a camera is one mesh plus its reels
// number: painted on both sides of the body. wide: lens mouth size, 1 = normal. body: colour.
export function toyCamera(m, node, { k = 1, number = null, wide = 1, body = LILAC } = {}) {
  const o = (p, r) => ({ in: node, p: p.map((q) => q * k), r, s: k, ao: false }), toy = PAINT();
  m.add(rbox(0.62, 0.62, 0.92, 0.15, { seg: 1 }), toy, { ...o([0, -0.31, -0.1]), tone: body, shade: (x, y) => 0.98 + y * 0.3 });
  const R = 0.36 * wide; // the lens: one flared trumpet with a dark glass
  m.add(lathe([[0.2, 0], [0.22, 0.12], [R, 0.36], [R, 0.46], [R - 0.09, 0.46], [R - 0.12, 0.36]], { seg: 12, fillet: 0, steps: 1, cos: 0.3 }), toy, { ...o([0, 0, 0.3], [Math.PI / 2, 0, 0]), tone: YELLOW, shade: 1.1 });
  m.add(lathe([[R - 0.1, 0.36], [(R - 0.1) * 0.6, 0.42], [0, 0.45]], { seg: 12, fillet: 0, steps: 1, cos: -1 }), toy, { ...o([0, 0, 0.3], [Math.PI / 2, 0, 0]), tone: 0x2b55d4 });
  for (const [i, z, y, r] of [[0, 0.1, 0.53, 0.29], [1, -0.4, 0.46, 0.22]]) { // reels: fat discs with three painted holes, they turn about x
    const n = m.node('reel' + i, [0, y * k, z * k], node), q = (p, rr) => ({ in: n, p: p.map((v) => v * k), r: rr, s: k * r / 0.29, ao: false });
    m.add(lathe([[0, -0.13], [0.29, -0.13], [0.29, 0.13], [0, 0.13]], { seg: 12, fillet: 0.05, steps: 1, cos: 0.4 }), toy, { ...q([0, 0, 0], [0, 0, Math.PI / 2]), tone: WHITE, shade: 1.12 });
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const a = j / 3 * Math.PI * 2; m.add(dot(), toy, { ...q([s * 0.133 * r / 0.29, Math.cos(a) * 0.15 * r / 0.29, Math.sin(a) * 0.15 * r / 0.29], [0, s * Math.PI / 2, 0]), tone: body, shade: 0.8 }); }
  }
  if (number != null) { const t = M(0xffffff, { tex: picture('p-camera-no-' + number, 128, 128, (g) => { g.clearRect(0, 0, 128, 128); g.fillStyle = '#ffffff'; g.font = '900 118px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(number), 64, 70); }), alphaTest: 0.5, glow: 0.2 });
    for (const s of [-1, 1]) m.add(panel(0.44, 0.44), t, { ...o([s * 0.313, -0.02, -0.12], [0, s * Math.PI / 2, 0]), shadow: false }); }
}
export const turnReels = (group, t) => { for (const i of [0, 1]) { const r = group.getObjectByName('reel' + i); if (r) r.rotation.x = t * Math.PI * 2 / (i ? 3 : 4); } };
