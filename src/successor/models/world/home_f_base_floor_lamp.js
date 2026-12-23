// Second round, plain: one big soft bell of a shade on a fat turned wooden stand.
// Node: `shade` (pivot at the top of the stand). opts: state 'on' | 'off', color = the shade.
import { Model, M, THREE, lathe, mix, sstep, TAU } from '../worldkit.js';
import { plain, woodMat } from './_plain.js';
const YELLOW = 0xffc52e, ROSE = 0xff6f91, MINT = 0x4fd6a0, PIVOT = 1.14, H = 0.54;
function build({ state = 'on', color = YELLOW } = {}) {
  const m = new Model(), lit = state !== 'off', S = m.node('shade', [0, PIVOT, 0]);
  m.add(lathe([[0.22, 0], [0.22, 0.08, 0.04], [0.07, 0.13, 0.04], [0.075, 0.2, 0.03], [0.125, 0.38, 0.1], [0.05, 0.7, 0.1], [0.05, 1.2]], { seg: 12, steps: 1 }), woodMat());
  const bell = lathe([[0, 0.03], [0.19, 0.03, 0], [0.235, 0, 0.02], [0.25, 0.05, 0.03], [0.165, 0.27, 0.12], [0.135, H, 0.03], [0, H]], { seg: 16, steps: 2, cos: 0.4 });
  if (lit) { // painted light: pale and warm at the hem, the true colour at the shoulders
    const p = bell.attributes.position, c = new Float32Array(p.count * 3), deep = new THREE.Color(color), hot = new THREE.Color(0xfff6c8), q = new THREE.Color();
    for (let i = 0; i < p.count; i++) q.copy(deep).lerp(hot, mix(0.85, 0, sstep(0, 0.42, p.getY(i)))).toArray(c, i * 3);
    bell.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  m.add(bell, lit ? M(0xffffff, { kind: 'glow' }) : plain(color, { glow: 0.3 }), { in: S, ao: false, shade: lit ? 1 : (x, y) => 0.82 + 0.18 * sstep(0, 0.3, y) });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'home_f_base_floor_lamp', label: 'Floor Lamp', family: 'Furniture', size: [0.5, 1.7, 0.5], build,
  animate(g, t) { // the shade nods as if somebody had just switched it, then settles
    const S = g.getObjectByName('shade'), k = ((t % 3) + 3) % 3, a = Math.exp(-2 * k) * (1 - sstep(2, 3, k)) * sstep(0, 0.12, k); if (S) { S.rotation.z = a * 0.16 * Math.sin(k * TAU * 1.5); S.scale.y = 1 - a * 0.14 * Math.cos(k * TAU * 1.5); }
  },
  variants: [{ label: 'Yellow, on', opts: {} }, { label: 'Yellow, off', opts: { state: 'off' } }, { label: 'Rose, on', opts: { color: ROSE } }, { label: 'Mint, on', opts: { color: MINT } }],
  hitbox: [{ type: 'cylinder', size: [0.25, 0.12], pos: [0, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.09, 1.04], pos: [0, 0.12, 0], note: 'stand' }, { type: 'cylinder', size: [0.25, H], pos: [0, PIVOT, 0], note: 'shade' }],
  notes: 'One big soft bell of a shade on a fat turned wooden stand. When it is on, the shade glows, palest at the hem. It nods when somebody switches it. The foot, stand and shade are solid.',
};
