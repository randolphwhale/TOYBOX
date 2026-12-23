import { Model, THREE, extrude, rng, clamp, sstep } from '../worldkit.js';
// Second round, plain: a giant crinkled biscuit, already snapped into a few fat pieces. Every piece is a node ('chunk0'...) that can drop.
import { plain } from './_plain.js';
import { flatTop } from './_p_platforms.js';
const PALE = new THREE.Color(0xffe7a6), TOAST = new THREE.Color(0xf0a030); // baked: pale on top, toasted all round
const H = 0.5;
const sizeOf = (o = {}) => { const s = o.size || [2, H, 2]; return [Math.max(0.8, s[0]), Math.max(0.8, s[2])]; };
// Pieces as outlines seen from above: crinkled outside, one shared zigzag where they snapped.
function pieces(w, d) {
  const pitch = Math.max(1, Math.sqrt(w * d / 6)), nx = Math.max(d < 1.5 ? 2 : 1, Math.round(w / pitch)), nz = Math.max(1, Math.round(d / pitch)), R = rng(6), X = (i) => -w / 2 + w * i / nx, Y = (j) => -d / 2 + d * j / nz, memo = new Map(), LOBE = w * d > 9 ? 0.6 : 0.4;
  const node = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: nz + 1 }, (_, j) => [X(i) + (i % nx ? (R() - 0.5) * 0.2 : 0), Y(j) + (j % nz ? (R() - 0.5) * 0.2 : 0)]));
  const run = (a, b, out) => { // points after a, before b. out: which side is open air (its outward normal)
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, o = [];
    if (out) { const n = Math.max(1, Math.round(L / LOBE)); for (let k = 0; k < n; k++) for (const [f, i] of [[0, 0.1], [0.3, 0], [0.7, 0]]) { if (!k && !f) continue; const s = (k + f) * L / n; o.push([a[0] + dx * s - out[0] * i, a[1] + dy * s - out[1] * i, 0]); } return o; }
    const n = Math.max(2, Math.round(L / (LOBE * 0.9))); for (let k = 1; k < n; k++) { const s = k * L / n, i = (k % 2 ? 1 : -1) * 0.07; o.push([a[0] + dx * s - dy * i, a[1] + dy * s + dx * i, 0]); } return o;
  };
  const edge = (i, j, k, l, out) => { const id = [i, j, k, l].join(); if (!memo.has(id)) memo.set(id, run(node[i][j], node[k][l], out)); return memo.get(id); }, rev = (l) => [...l].reverse(), out = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c = (a, b) => { const ex = a % nx === 0, ey = b % nz === 0, p = node[a][b]; return ex && ey ? [p[0] - Math.sign(p[0]) * 0.03, p[1] - Math.sign(p[1]) * 0.03, 0.2] : [p[0] - (ex ? Math.sign(p[0]) * 0.09 : 0), p[1] - (ey ? Math.sign(p[1]) * 0.09 : 0), 0]; };
    out.push([c(i, j), ...edge(i, j, i + 1, j, j ? null : [0, -1]), c(i + 1, j), ...edge(i + 1, j, i + 1, j + 1, i + 1 < nx ? null : [1, 0]), c(i + 1, j + 1), ...rev(edge(i, j + 1, i + 1, j + 1, j + 1 < nz ? null : [0, 1])), c(i, j + 1), ...rev(edge(i, j, i, j + 1, i ? null : [-1, 0]))]);
  }
  return out;
}
export default {
  id: 'crumble_platform', label: 'Crumble Block', family: 'Contraptions', size: [2, H, 2],
  build(opts = {}) {
    const [w, d] = sizeOf(opts), m = new Model(), mat = plain(0xffffff), crack = opts.state === 'cracking', R = rng(12);
    pieces(w, d).forEach((P, i) => {
      const x = P.reduce((s, q) => s + q[0], 0) / P.length, z = -P.reduce((s, q) => s + q[1], 0) / P.length, home = [x * (crack ? 1.06 : 1), H / 2 - (crack ? R() * 0.1 : 0), z * (crack ? 1.06 : 1)], turn = crack ? [(R() - 0.5) * 0.2, (R() - 0.5) * 0.1, (R() - 0.5) * 0.2] : [0, 0, 0];
      const n = m.node('chunk' + i, home, m.root, turn); n.userData.home = home; n.userData.turn = turn;
      const g = extrude(P, H, { bevel: 0.07, bseg: 1, steps: 2, round: 0.05 }); g.rotateX(-Math.PI / 2); flatTop(g);
      const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(); for (let v = 0; v < p.count; v++) (p.getY(v) > H / 2 - 1e-3 ? c.copy(PALE) : c.copy(TOAST)).toArray(col, v * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      m.add(g, mat, { in: n, p: [-x, 0, -z], ao: false });
    });
    return m.done({ ground: false, ao: 0 });
  },
  // rests, shakes from 1.6, drops one piece after another from 2.3, pops back at 5
  animate(g, t, opts = {}) {
    const crack = opts.state === 'cracking', u = ((t % 6) + 6) % 6, shake = crack ? 1 : u < 1.6 || u > 2.6 ? 0 : sstep(1.6, 1.9, u);
    for (let i = 0, n; (n = g.getObjectByName('chunk' + i)); i++) {
      const h = n.userData.home, r = n.userData.turn, a = t * 38 + i * 2.1, f = crack ? 0 : Math.max(0, u - 2.3 - (i * 7 % 5) * 0.08), back = clamp((u - 5 - i * 0.05) / 0.45), up = !crack && back > 0;
      const s = up ? 1 + 2.7 * (back - 1) ** 3 + 1.7 * (back - 1) ** 2 : 1 - sstep(0.45, 0.65, f), k = up ? 0 : f;
      n.position.set(h[0] + Math.sin(a) * 0.015 * shake, h[1] - 8 * k * k, h[2] + Math.cos(a * 1.1) * 0.015 * shake); n.rotation.set(r[0] + Math.sin(a * 0.9) * 0.02 * shake + k * (i % 2 ? 1.2 : -0.9), r[1], r[2] + Math.cos(a) * 0.02 * shake + k * (i % 3 ? -0.7 : 1));
      n.scale.setScalar(Math.max(0.001, s)); n.visible = s > 0.002;
    }
  },
  variants: [{ label: 'Whole', opts: {} }, { label: 'Cracking', opts: { state: 'cracking' } }, { label: 'Small', opts: { size: [1, H, 1] } }, { label: 'Long', opts: { size: [6, H, 1.6] } }, { label: 'Big', opts: { size: [5, H, 4] } }],
  hitbox: (opts = {}) => { const [w, d] = sizeOf(opts); return [{ type: 'box', size: [w, H, d], note: 'solid until it drops, then gone until it returns' }]; },
  notes: 'A giant crinkled biscuit, already snapped into a few fat pieces. When Pip stands on it the pieces shake, drop one after another, and pop back later. A bigger one gets more pieces and more crinkles.',
};
