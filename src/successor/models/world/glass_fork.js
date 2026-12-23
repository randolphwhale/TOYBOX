import { Model, THREE, V3, extrude, warp } from '../worldkit.js';
import { shine } from './_plain.js';
import { tones, line, elbow, socket, pipe, addGlass, joint, puff, drift, finish, lying, COLOURS, DIR, AX, R } from './_p_pipes.js';
const HX = 1.52, HY = 1.17, ENDS = ['back', 'left', 'right'];
const flow = (n) => elbow(socket('back'), socket(n));
const meet = (a) => Math.sqrt(HX * HX * (1 - (Math.cos(a) * R / HY) ** 2) - (Math.sin(a) * R) ** 2); // where a branch joins the bubble, a = angle from the top
function bubble() { // squashed glass ball, open exactly where the three branches join, so no wall crosses the way through
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, V = [], out = [], nor = [], ax = ENDS.map((n) => V3(...DIR[n]));
  for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i).multiply(V3(HX, HY, HX)); let k = -1; ax.forEach((A, j) => { const al = v.dot(A); if (al > 0 && v.lengthSq() - al * al < R * R) k = j; }); V.push([v, k]); }
  for (let i = 0; i < V.length; i += 3) { const t = V.slice(i, i + 3); if (t.every(([, k]) => k >= 0)) continue;
    for (const [v, k] of t) { let q = v; if (k >= 0) { const A = ax[k], s = V3(0, 1, 0).cross(A), a = Math.atan2(v.dot(s), v.y); q = A.clone().multiplyScalar(meet(a)).addScaledVector(s, Math.sin(a) * R); q.y += Math.cos(a) * R; }
      out.push(q.x, q.y + AX, q.z); nor.push(...V3(q.x / HX ** 2, q.y / HY ** 2, q.z / HX ** 2).normalize().toArray()); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return o;
}
export default {
  id: 'glass_fork', label: 'Glass Pipe, Fork', family: 'Pipes', size: [4, 2.37, 3.52],
  build({ color = 'berry' } = {}) {
    const m = new Model(), T = tones(color);
    addGlass(m, bubble());
    for (const n of ENDS) { pipe(m, line([0, AX, 0], socket(n)), { u1: 0.98, start: (a) => meet(a) * 0.485, rings: 1 }); joint(m, T, n); }
    // one fat two-way arrow bowed over the dome: go left or go right
    const o = [[-0.78, 0], [-0.36, -0.4], [-0.36, -0.15], [0.36, -0.15], [0.36, -0.4], [0.78, 0], [0.36, 0.4], [0.36, 0.15], [-0.36, 0.15], [-0.36, 0.4]];
    m.add(warp(extrude(o, 0.12, { bevel: 0.04, round: 0.05, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2), (v) => { v.y += AX - 0.02 + HY * Math.sqrt(1 - (v.x ** 2 + v.z ** 2) / HX ** 2); }, 0.55), shine(T.door), { ao: false, shadow: false });
    puff(m); return finish(m.done());
  },
  animate(g, t) { const P = flow('left'), lap = P.len / 1.5; drift(g, t, Math.floor(t / lap) % 2 ? flow('right') : P); },
  variants: COLOURS,
  hitbox: [lying('back', 1, 1), lying('left', -2, 4), { type: 'cylinder', size: [1.5, 2.33], pos: [0, 0.01, 0], note: 'the glass bubble' }],
  notes: 'Three pipes meet in a round glass bubble. One yellow arrow on top says go left or go right, and the puff of bubbles tries each way in turn. The outside is solid.',
};
