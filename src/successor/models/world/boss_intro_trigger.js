import { Model, THREE, V3, TAU, lathe, tube, warp, smooth, sstep } from '../worldkit.js';
// Second round, plain: the boss's horned crown on a plump cushion. Nodes `cushion`, `crown`.
import { shine, gold } from './_plain.js';
const TOP = 0.36;
function band() { // five fat points round a gently flaring ring, four columns to a point
  const n = 20, pos = [], P = (r, y, i) => { const a = i / n * TAU, q = r + y * 0.16; return [Math.sin(a) * q, y, Math.cos(a) * q]; }, peak = [0.55, 0.36, 0.22, 0.36];
  const rows = (i) => { const t = peak[(i + n) % 4]; return [P(0.43, 0, i), P(0.45, 0.1, i), P(0.43, t - 0.05, i), P(0.37, t, i), P(0.31, t - 0.05, i), P(0.31, 0, i)]; };
  for (let i = 0; i < n; i++) { const a = rows(i), b = rows(i + 1); for (let k = 0; k < 5; k++) pos.push(...a[k], ...b[k], ...b[k + 1], ...a[k], ...b[k + 1], ...a[k + 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return smooth(g, 0.35);
}
export default {
  id: 'boss_intro_trigger', label: 'Boss Intro Trigger', family: 'Zones and markers', size: [1.4, 1, 1.4],
  build() {
    const m = new Model(), cu = m.node('cushion'), cr = m.node('crown', [0, TOP - 0.05, 0]);
    m.add(warp(lathe([[0, 0], [0.5, 0], [0.62, 0.17], [0.5, TOP - 0.03], [0, TOP]], { seg: 16, fillet: 0.12, steps: 2, cos: 0 }), (v) => { const k = 1 - 0.13 * Math.cos(4 * Math.atan2(v.x, v.z)); v.x *= k; v.z *= k; }, 0), shine(0xe8468f), { in: cu, shade: (x, y) => 0.82 + 0.2 * sstep(0, 0.25, y) });
    m.add(band(), gold(), { in: cr, ao: false, shade: (x, y) => 0.86 + 0.16 * sstep(0, 0.3, y) });
    for (const s of [-1, 1]) m.add(tube([[s * 0.38, 0.17, 0], [s * 0.53, 0.18, 0], [s * 0.6, 0.38, 0], [s * 0.55, 0.66, 0]], (v) => 0.14 * (1 - v * 0.8), undefined, { seg: 7, rings: 5, up: V3(0, 0, 1) }), shine(0xffffff), { in: cr, ao: false });
    return m.done({ ao: 0.35 });
  },
  animate(group, t, opts = {}) { // boom, boom: the crown jumps and lands with a squash. Used: it lies tilted and still
    const cr = group.getObjectByName('crown'), cu = group.getObjectByName('cushion');
    if (opts.used) { cr.rotation.set(0.1, 0, 0.28); cr.position.y = TOP - 0.02; return; }
    const q = t % 1.2, h = q < 0.6 ? Math.sin(q / 0.6 * Math.PI) : 0, k = q >= 0.6 ? Math.exp(-(q - 0.6) * 9) * Math.cos((q - 0.6) * 18) : 0;
    cr.position.y = TOP - 0.05 + 0.2 * h - 0.05 * k; cr.rotation.set(0, 0, 0.14 * h * (t % 2.4 < 1.2 ? 1 : -1)); cr.scale.set(1 + 0.08 * k, 1 - 0.14 * k, 1 + 0.08 * k); cu.scale.set(1 + 0.05 * k, 1 - 0.16 * k, 1 + 0.05 * k);
  },
  variants: [{ label: 'Waiting for the player', opts: {} }, { label: 'Already played', opts: { used: true } }],
  hitbox: [{ type: 'cylinder', size: [0.72, 1], pos: [0, 0, 0], sensor: true, note: 'maker marker, never solid. The real trigger circle is the Radius setting' }],
  notes: "The boss's golden crown with two big horns, on a plump pink cushion. The crown jumps like a drum beat while it waits, and lies tilted once the intro has played. A marker for the maker: hidden in play.",
};
