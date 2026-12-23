import { Model, THREE, M, clamp, mix, sstep, lathe, smooth, TAU } from '../worldkit.js';
// Second round, plain: a fat gold rail and plump cloth folds that slide aside just where Pip walks through.
// The whole cloth is one mesh, node `cloth`. The game calls pose(group, { x, k, push }): x = Pip's place along the curtain (m),
// k = 0 shut .. 1 parted at x, push = -1..1 swing away from him. Keep x until k is back at 0, then the split never jumps to another fold.
import { gold, woodMat } from './_plain.js';
const SIZE = [4, 3.5, 0.3], LOOKS = ['drape', 'vines', 'hedge'], COLOR = { drape: 0xff4a70, vines: 0x74e04a, hedge: 0x3fd07a }, HEM = 0xffd23c, RAIL = 0.13;
const hexOf = (c, d) => { if (c == null || c === '') return d; const q = new THREE.Color(typeof c === 'string' && /^[0-9a-f]{6}$/i.test(c) ? '#' + c : c); return Number.isNaN(q.r) ? d : q.getHex(); };
function plan(opts = {}) {
  const [w, h, d] = (opts.size || SIZE).map((v, i) => Math.max([0.8, 1, 0.1][i], +v || SIZE[i])), look = LOOKS.includes(opts.look) ? opts.look : 'drape', hedge = look === 'hedge';
  const W = w - (hedge ? 0 : 0.2), n = Math.max(2, Math.round(W / (hedge ? 0.95 : look === 'vines' ? 0.62 : 0.52))); return { w, h, d, look, hedge, W, n, p: W / n, rail: h - RAIL, T: clamp(d / 2, 0.17, 0.34), color: hexOf(opts.color, COLOR[look]) };
}
// rows of the skin from bottom to top: [height, how plump 0..1, colour, brightness, drop at the middle of the fold]
function rows(P, i) {
  const c = P.color;
  if (P.look === 'drape') { const t = P.rail - 0.04; return [[0.02, 1.1, HEM, 0.9, 0], [0.24, 1.06, HEM, 1.05, 0], [0.24, 1.06, c, 0.86, 0], [t * 0.55, 0.92, c, 1, 0], [t, 0.6, c, 1.1, 0]]; }
  const t = P.hedge ? P.h - 0.3 : P.rail, k = Math.max(2, Math.round(t / (P.hedge ? 0.85 : 1))), st = t / k, out = [], off = i % 2 ? -st / 2 : 0; // vines and hedge: big leaves hang over each other, every second strand half a leaf lower
  for (let j = 0; j <= k; j++) { const y0 = Math.max(P.hedge ? 0.21 : 0.34, j * st + off + 0.3), top = (j + 1) * st + off + 0.2, hi = top + 0.25 > t ? t : top, f = 0.85 + 0.35 * y0 / t; if (hi - y0 < 0.15) continue; out.push([y0, 0.5, c, f * 0.55, 0.3], [y0, P.hedge ? 1 : 1.15, c, f * 1.2, 0.32], [hi, 0.6, c, f * 0.72, 0]); }
  if (P.hedge) out.push([t, 0.6, c, 1.2, -0.2], [P.h - 0.24, 0.1, c, 1.3, -0.24]); return out; // the hedge ends in round heads
}
function cloth(P) {
  const pos = [], col = [], seg = 4, Q = new THREE.Color();
  for (let i = 0; i < P.n; i++) {
    const R = rows(P, i), x0 = -P.W / 2 + i * P.p, at = (a, [y, k, , , drop], sd) => { const s = a / seg, q = Math.sin(s * Math.PI); return [x0 + s * P.p, y - drop * (P.look === 'vines' ? 1 - Math.abs(2 * s - 1) : q * (P.hedge && drop > 0 ? 0.6 : 1)), sd * (0.03 + (P.T - 0.03) * k * Math.pow(q, 0.8))]; };
    const cl = (a, [, , c, b]) => { Q.setHex(c); const v = b * mix(0.62, 1.04, Math.sin(a / seg * Math.PI)); return [Q.r * v, Q.g * v, Q.b * v]; };
    const quad = (v, k) => { for (const q of [0, 1, 2, 0, 2, 3]) { pos.push(...v[q]); col.push(...k[q]); } };
    for (let j = 0; j < R.length - 1; j++) { const A = R[j], B = R[j + 1]; if (A[0] === B[0] && A[1] === B[1] && A[4] === B[4]) continue; // only a change of colour
      for (let a = 0; a < seg; a++) for (const s of [1, -1]) { const v = [at(a, A, s), at(a + 1, A, s), at(a + 1, B, s), at(a, B, s)], k = [cl(a, A), cl(a + 1, A), cl(a + 1, B), cl(a, B)]; quad(s > 0 ? v : [v[1], v[0], v[3], v[2]], s > 0 ? k : [k[1], k[0], k[3], k[2]]); }
    }
    for (const [a, s] of [[0, -1], [seg, 1]]) { const A = R[0], B = R[R.length - 1], v = [at(a, A, 1), at(a, A, -1), at(a, B, -1), at(a, B, 1)], c = cl(a, R[R.length - 1]); quad(s > 0 ? v : [v[1], v[0], v[3], v[2]], [c, c, c, c]); }
    for (const [r, up] of [[R[0], 0], [R[R.length - 1], 1]]) for (let a = 0; a < seg; a++) { const v = [at(a, r, 1), at(a + 1, r, 1), at(a + 1, r, -1), at(a, r, -1)], c = cl(a, r); quad(up ? v : [v[3], v[2], v[1], v[0]], [c, c, c, c]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return smooth(g, 0.3);
}
export function pose(group, { x = 0, k = 0, push = 0, t = 0 } = {}) {
  const P = group.userData.curtain, mesh = group.getObjectByName('cloth').children[0], a = mesh.geometry.attributes.position, base = P.base || (P.base = a.array.slice()), W = P.W, out = a.array;
  const cut = clamp(Math.round((x + W / 2) / P.p), 1, P.n - 1), c = -W / 2 + cut * P.p, gap = 0.62 * clamp(k), H = P.rail;
  const L = [c + W / 2, W / 2 - c].map((e) => Math.min(2.4, e)), G = L.map((r) => Math.min(gap, r * 0.6));
  for (let i = 0; i < base.length; i += 9) {
    const left = (base[i] + base[i + 3] + base[i + 6]) / 3 < c, q = left ? 0 : 1, r = L[q], g = G[q];
    for (let j = i; j < i + 9; j += 3) { const X = base[j], y = base[j + 1], d = Math.abs(X - c), in_ = d < r, e = in_ ? g + d * (r - g) / r : d, near = Math.max(0, 1 - d / 2.4);
      out[j] = c + (left ? -e : e); out[j + 2] = base[j + 2] * (in_ ? 1 + 0.5 * g / r : 1) - (1 - y / H) * (push * 0.4 * near * near + (P.hedge ? 0 : 0.045 * Math.sin(t * TAU / 4 - X * 1.3))); }
  }
  a.needsUpdate = true;
}
export default {
  id: 'cam_curtain', label: 'Secret Curtain', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), P = plan(opts); m.add(cloth(P), M(0xffffff, { rim: 0.2 }), { in: m.node('cloth'), ao: false });
    if (!P.hedge) { const L = P.w / 2, r = 0.085, half = (s) => [[0, -L], [0.13, -L + 0.03], [0.17, -L + 0.13], [0.13, -L + 0.23], [r, -L + 0.27]].map(([a, b]) => [a, s * b]);
      m.add(lathe([...half(1), ...half(-1).reverse()], { seg: 8, fillet: 0, steps: 1, cos: 0.2 }), P.look === 'vines' ? woodMat() : gold(), { p: [0, P.rail - 0.04, 0], r: [0, 0, Math.PI / 2], ao: false }); }
    const g = m.done({ ao: 0 }); g.userData.curtain = P; pose(g); return g;
  },
  pose,
  animate(group, t, opts = {}) { // state 'walk': Pip steps through every five seconds
    const u = t % 5, k = opts.state === 'open' ? 1 : opts.state === 'walk' ? sstep(0.5, 1.2, u) * (1 - sstep(2.9, 3.8, u)) : 0; pose(group, { x: opts.x ?? 0, k, push: opts.state === 'walk' ? Math.sin(clamp((u - 0.4) / 1.6) * Math.PI) - 0.4 * Math.sin(clamp((u - 2.9) / 1.6) * TAU) : 0, t });
  },
  variants: [{ label: 'Curtain', opts: {} }, { label: 'Pip walks through', opts: { state: 'walk' } }, { label: 'Vines', opts: { look: 'vines' } }, { label: 'Hedge', opts: { look: 'hedge' } }, { label: 'Long', opts: { size: [10, 3.5, 0.3] } }],
  hitbox: (opts = {}) => { const P = plan(opts); return [{ type: 'box', size: [P.w, P.h - 0.05, P.T * 2], pos: [0, 0, 0], sensor: true, note: 'Pip walks straight through, but the camera never sees through it' }]; },
  notes: 'Plump red folds with a yellow hem on a fat gold rail. Pip walks straight through: the folds slide aside just where he is and close again behind him, so nobody sees the secret first. It can also be hanging vines or a hedge. A wider one gets more folds.',
};
