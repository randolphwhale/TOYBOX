import { Model, THREE, M, V3, TAU, lathe, ball, skinGrid, paint as canvas } from '../worldkit.js';
// Second round, plain: one big chequered cloth sagging between two red poles.
import { gold, shine, RED } from './_plain.js';
const PX = 3, HW = 2.92, COLS = 11, SQ = HW * 2 / COLS, TOP = 4.08, N = 22, sag = (x) => 0.3 * (1 - (x / HW) ** 2);
const chequer = () => M(0xffffff, { tex: canvas('finish_big', 128, 128, SQ * 2, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a3450'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2); }), glow: 0.34 });
const CUT = [[1, 0], [0.55, 0.5], [0, 1], [-0.55, 0.5], [-1, 0], [-0.55, -0.5], [0, -1], [0.55, -0.5]]; // [height, thickness]
function cloth() {
  const g = skinGrid(8, N, (u, v) => { const [h, k] = CUT[Math.round(u * 8) % 8], x = (v * 2 - 1) * HW; return V3(x, -sag(x) - SQ * (1 - h), k * 0.09); }, { capA: true, capB: true });
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i); uv.setXY(i, x + HW, p.getY(i) + sag(x)); }
  return g;
}
// a travelling wave is two fixed shapes mixed by sine and cosine, so the cloth costs the processor nothing
function ripple(mesh) {
  const p = mesh.geometry.attributes.position; mesh.geometry.morphAttributes.position = [0, 1].map((q) => { const d = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i); d[i * 3 + 2] = 0.17 * Math.sin(x * 2.2 + q * TAU / 4) * (1 - (x / HW) ** 4) * (0.4 - p.getY(i) * 0.5); } return new THREE.BufferAttribute(d, 3); });
  mesh.geometry.morphTargetsRelative = true; mesh.updateMorphTargets();
}
function pose(g, t) { const b = g.getObjectByName('banner').children[0]; b.morphTargetInfluences[0] = Math.cos(t * TAU / 2.4); b.morphTargetInfluences[1] = Math.sin(t * TAU / 2.4); }
export default {
  id: 'finish_line', label: 'Finish Line', family: 'Racing', size: [6.7, 4.7, 0.9],
  build() {
    const m = new Model(), red = shine(RED), au = gold(), ch = chequer();
    for (const s of [-1, 1]) {
      m.add(lathe([[0.4, 0], [0.36, 0.16], [0.2, 0.42], [0.15, 4.2], [0, 4.2]], { seg: 10, fillet: 0, cos: 0.3 }), red, { p: [s * PX, 0, 0] });
      m.add(ball(0.31, 12, 7), au, { p: [s * PX, 4.4, 0] });
    }
    m.add(cloth(), ch, { in: m.node('banner', [0, TOP, 0]), ao: false });
    const strip = new THREE.PlaneGeometry(COLS * SQ - 0.5, SQ * 2).rotateX(-Math.PI / 2), uv = strip.attributes.uv, P = strip.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, P.getX(i) + SQ / 2, P.getZ(i));
    m.add(strip, ch, { p: [0, 0.03, 0], ao: false, shadow: false });
    const g = m.done({ ao: 0.35 }); ripple(g.getObjectByName('banner').children[0]); pose(g, 0); return g;
  },
  animate: pose,
  hitbox: [-1, 1].map((s) => ({ type: 'cylinder', size: [0.24, 4.68], pos: [s * PX, 0, 0], note: 'pole' })),
  notes: 'One big black-and-white cloth sagging between two red poles with gold knobs. The cloth ripples in the wind. The same big squares are painted across the road, so the line also shows from above. Only the poles are solid; you run or drive under the cloth.',
};
