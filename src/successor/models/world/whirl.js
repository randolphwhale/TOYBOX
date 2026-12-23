// Whirlpool: a turning funnel of water with a rolled foam lip. Its top sits at the water surface. The paint and the swell live in _flow.js.
import { THREE, M, Model, TAU, mix, clamp, sstep, smooth, tube } from '../worldkit.js';
import { tickWater, poolWater, boxOutline } from './_water.js';
import { whirlMat, leafGeo, ribbonGeo } from './_flow.js';
const SIZE = [8, 3, 8];
const plan = ({ size = SIZE, turn = 1.1, dir = 1 } = {}) => { const [w, h, d] = size, R = Math.max(w, d) / 2; return { R, h, turn, dir, arms: clamp(Math.round(R * 0.55 + 0.9), 2, 7), twist: 1.7 }; };
// side view: wide shallow shoulders that plunge into a narrow throat
const depthAt = (r, R, h) => { const x = clamp(1 - r / (R * 0.93)); return Math.min(h - 0.2, h * 0.93) * (0.3 * x + 0.7 * Math.pow(x, 2.6)); };
function profile(R, h) {
  const P = [], lip = Math.min(0.32, R * 0.13), r0 = Math.min(0.32, R * 0.12), n = 20, rl = R - lip * 1.5;
  P.push([0.02, h - depthAt(0, R, h), 0, 0, 1], [r0 * 0.6, h - depthAt(r0 * 0.6, R, h), 0, 0, 1]);
  for (let i = 0; i <= n; i++) { const v = i / n, r = mix(r0, rl, Math.pow(v, 1.25)), y = depthAt(r, R, h); P.push([r, h - y, 0, sstep(0.86, 1, v) * 0.5, y / h]); }
  for (const [a, b, k] of [[1.1, 0.15, 0.85], [0.75, 0.32, 1], [0.36, 0.3, 1], [0.08, 0.1, 0.95], [0.0, -0.18, 0.72], [0.12, -0.5, 0.4]]) P.push([R - lip * a, h + lip * b, b < 0 ? 0.6 : 0, k, 0]); // the rolled lip
  const m = 10; for (let i = 1; i <= m; i++) { const v = i / m, r = mix(R - lip * 0.35, 0.05, v), k = Math.min(0.3, R * 0.09), y = Math.min(h, depthAt(Math.max(0, r - k), R, h) + 0.16 + 0.04 * h); P.push([Math.max(r, i === m ? 0.01 : 0), i === m ? 0 : h - y, 1, 0, y / h]); }
  return P;
}
function funnel(R, h) {
  const seg = clamp(Math.round(R * 14), 40, 80), P = profile(R, h), pos = [], A = [], uv = [], idx = [], sw = Math.min(0.11, R * 0.035);
  P.forEach(([r, y, side, lip, dp], j) => { for (let i = 0; i <= seg; i++) { const a = (i % seg) / seg * TAU; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); A.push(side, lip, (side ? 0.5 : 1) * sw * (1 - lip) * sstep(0.15, side ? 2 : 1.1, r), dp); uv.push(0, 0); if (j && i < seg) { const o = (j - 1) * (seg + 1) + i, q = o + seg + 1; idx.push(o, o + 1, q, o + 1, q + 1, q); } } });
  const g = ribbonGeo({ position: [pos, 3], uv: [uv, 2], aA: [A, 4] }, idx); smooth(g, -1); g.computeBoundingBox(); return g;
}
export default {
  id: 'whirl', label: 'Whirlpool', family: 'Water', size: SIZE,
  build(opts = {}) {
    const p = plan(opts), { R, h } = p, lm = M(0xffa01f, { tex: 'paint', opacity: 1, depthWrite: true }), g = new THREE.Group(); g.userData.node = true;
    const m = new THREE.Mesh(funnel(R, h), whirlMat(p)); m.name = 'funnel'; m.renderOrder = 3; m.castShadow = true; m.receiveShadow = false; g.add(m);
    // the little passenger
    const L = clamp(R * 0.24, 0.45, 1.2), mo = new Model(), leaf = mo.node('leaf'); mo.add(leafGeo(L), lm, { in: leaf, shade: (x, y, z) => 1.12 - 0.35 * Math.exp(-((z / (L * 0.035)) ** 2)) }); mo.add(tube([[-L * 0.4, 0.05, 0], [-L * 0.58, 0.1, 0.02], [-L * 0.7, 0.2, 0]], 0.028, 0.028, { seg: 5, rings: 4 }), lm, { in: leaf, tone: 0xc87848 }); g.add(mo.done({ ao: 0 })); leaf.children[0].renderOrder = 3.1; // drawn after the water it floats on
    if (opts.water) g.add(poolWater({ outline: boxOutline(R * 2 + 3, R * 2 + 3), h })); this.animate(g, 0, opts); return g;
  },
  animate(group, t, opts = {}) {
    tickWater(t); const { R, h, turn, dir } = plan(opts), leaf = group.getObjectByName('leaf'); if (!leaf) return; const a = (t * turn * 1.15 + 0.9) * dir, r = R * (0.6 + 0.07 * Math.sin(t * 0.7)), e = 0.05, sl = (depthAt(r - e, R, h) - depthAt(r + e, R, h)) / (2 * e);
    leaf.position.set(Math.cos(a) * r, h - depthAt(r, R, h) + 0.13 + 0.03 * Math.sin(t * 2.6), Math.sin(a) * r); leaf.rotation.set(0, 0, 0); leaf.rotation.order = 'YZX'; leaf.rotation.y = -a; leaf.rotation.z = Math.atan(sl); leaf.rotateY(-dir * (Math.PI / 2 + 0.25) + 0.3 * Math.sin(t * 1.3));
  },
  variants: [{ label: 'Normal, 8 x 3 x 8 m', opts: {} }, { label: 'In a pool (how it looks in a level)', opts: { water: true } }, { label: 'Little plughole', opts: { size: [3, 1.5, 3] } }, { label: 'Giant maelstrom, turning the other way', opts: { size: [16, 5, 16], dir: -1, turn: 0.8 } }],
  hitbox: (opts = {}) => { const { R, h } = plan(opts); return [{ type: 'cylinder', size: [R, h], pos: [0, 0, 0], sensor: true, note: 'whirlpool: it spins you round, pulls you in and sucks you down' }]; },
  notes: 'A great funnel of water with a fat foam lip. Its spiral swells and white bands wind inwards as they turn, down to a dark eye, so you can see from far away which way it will drag you. A lost orange leaf rides round and round in it. Put its top at the water surface. Bigger ones gain more arms, and nothing in it is solid.',
};
