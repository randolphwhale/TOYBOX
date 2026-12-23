import { Model } from '../worldkit.js';
import { tones, line, elbow, socket, glass, shells, joint, dabs, chevron, fizz, drift, finish, lying, toy, COLOURS, DIR, AX, R, V3, TAU, lathe, extrude, ball, tube, THREE } from './_pipes.js';
const HX = 1.45, HY = 1.13, ENDS = ['back', 'left', 'right'];
const flow = () => [elbow(socket('back'), socket('left')), elbow(socket('back'), socket('right'))];
const meet = (a, r = R) => Math.sqrt(HX * HX * (1 - (Math.cos(a) * r / HY) ** 2) - (Math.sin(a) * r) ** 2); // where a branch meets the bubble, a = angle from the top
function bubble() { // squashed glass ball with three round holes cut exactly where the branches join
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, V = [], out = [], nor = []; const ax = ENDS.map((n) => V3(...DIR[n]));
  for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i).multiply(V3(HX, HY, HX)); let k = -1; ax.forEach((A, j) => { const al = v.dot(A); if (al > 0 && v.lengthSq() - al * al < R * R) k = j; }); V.push([v, k]); }
  for (let i = 0; i < V.length; i += 3) { const t = V.slice(i, i + 3); if (t.every(([, k]) => k >= 0)) continue;
    for (const [v, k] of t) { let q = v; if (k >= 0) { const A = ax[k], s = V3(0, 1, 0).cross(A), a = Math.atan2(v.dot(s), v.y); q = A.clone().multiplyScalar(meet(a)).addScaledVector(s, Math.sin(a) * R); q.y += Math.cos(a) * R; } out.push(q.x, q.y + AX, q.z); const n = V3(q.x / HX ** 2, q.y / HY ** 2, q.z / HX ** 2).normalize(); nor.push(n.x, n.y, n.z); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.length / 3 * 2), 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(out.length).fill(0.5), 3)); return o;
}
export default {
  id: 'glass_fork', label: 'Glass Pipe, Fork', family: 'Pipes', size: [4, 2.36, 4],
  build({ color = 'berry' } = {}) {
    const m = new Model(), T = tones(color);
    shells(m, T, bubble());
    for (const n of ENDS) {
      const P = line([0, AX, 0], socket(n)), A = V3(...DIR[n]), s = V3(0, 1, 0).cross(A);
      glass(m, T, P, { u0: 0.5, u1: 0.95, start: (a) => meet(a) / 2 }); joint(m, T, n, { nuts: 6 });
      m.add(tube(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, v = A.clone().multiplyScalar(meet(a)).addScaledVector(s, Math.sin(a) * R); v.y += AX + Math.cos(a) * R; return v; }), 0.042, 0.042, { closed: true, seg: 5, rings: 24 }), toy(), { tone: T.ice, ao: false });
      chevron(m, T, n === 'back' ? line(socket(n), [0, AX, 0]) : P, n === 'back' ? 0.36 : 0.64);
    }
    // sky reflection on the front of the bubble
    const cheek = (s) => ({ len: 2, at: null, surf: (u, a, off) => { const f = s * (0.7 - s * 0.38 + s * u * 0.76), e = 0.62 + (a - 0.8) * 0.9 + u * 0.12; return V3(Math.sin(f) * Math.cos(e) * (HX + off), AX + Math.sin(e) * (HY + off), Math.cos(f) * Math.cos(e) * (HX + off)); } });
    dabs(m, cheek(-1));
    // the lid: a cream button with a three way arrow, the first thing you see from above
    m.add(lathe([[0, 0], [0.5, 0], [0.5, 0.1, 0.05], [0.42, 0.15], [0, 0.17]], { seg: 22, steps: 2 }), toy(), { p: [0, AX + HY - 0.09, 0], tone: T.band });
    m.add(lathe([[0, 0], [0.4, 0], [0.4, 0.05], [0, 0.07]], { seg: 24, steps: 1, fillet: 0.02 }), toy(), { p: [0, AX + HY + 0.045, 0], tone: T.cream });
    const w = 0.055; m.add(extrude([[-w, -0.26], [w, -0.26], [w, -0.04], [0.16, -0.04], [0.16, -0.15], [0.35, 0.02], [0.16, 0.19], [0.16, 0.08], [-0.16, 0.08], [-0.16, 0.19], [-0.35, 0.02], [-0.16, -0.15], [-0.16, -0.04], [-w, -0.04]], 0.07, { bevel: 0.02, round: 0.02, steps: 1, bseg: 1 }).rotateX(Math.PI / 2), toy(), { p: [0, AX + HY + 0.12, 0], tone: T.dark });
    // dish under the bubble
    m.add(lathe([[0, 0], [1.0, 0], [0.98, 0.12], [0.8, 0.26], [0.7, 0.22], [0.5, 0.1]], { seg: 24, steps: 1 }), toy(), { tone: T.dark });
    fizz(m, T, 4); return finish(m.done());
  },
  animate(g, t) { drift(g, t, flow(), 4); },
  variants: COLOURS,
  hitbox: [lying('back', 1, 1), lying('left', -2, 4), { type: 'cylinder', size: [1.42, 2.3], pos: [0, 0, 0], note: 'the glass bubble' }],
  notes: 'Three pipes meet in a big glass bubble. The button on the lid shows the choice: come in at the back, leave to the left or to the right. The bubbles split and go both ways. The outside is solid.',
};
