import { Model, THREE, V3, TAU, rng, clamp, mix, sstep, metreUV } from '../worldkit.js';
// Second round, plain: one big boulder cut in broad flat facets with soft rolled edges, and one small one leaning on it.
import { stoneMat } from './_plain.js';
const dims = ({ size: s = [2, 1.2, 2] } = {}) => s.map((v) => Math.max(0.4, v));
// Convex stone from planes n.p = d, edges rolled with radius r: faces stay flat, edges and corners shade softly from one to the next.
function cut(planes, r) {
  const n = planes.map((p) => p.n), d = planes.map((p) => p.d - r), F = planes.map(() => []), corners = [];
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) for (let k = j + 1; k < n.length; k++) {
    const jk = n[j].clone().cross(n[k]), D = n[i].dot(jk); if (Math.abs(D) < 1e-5) continue;
    const p = jk.multiplyScalar(d[i]).addScaledVector(n[k].clone().cross(n[i]), d[j]).addScaledVector(n[i].clone().cross(n[j]), d[k]).divideScalar(D);
    if (n.some((q, a) => q.dot(p) > d[a] + 1e-5) || corners.some((q) => q.p.distanceTo(p) < 1e-4)) continue;
    const on = n.map((_, a) => a).filter((a) => Math.abs(n[a].dot(p) - d[a]) < 1e-4), c = { p, on }; corners.push(c); on.forEach((a) => F[a].push(c));
  }
  const pos = [], nor = [], tri = (...v) => { const [a, b, c] = v.map(([p, m]) => p.clone().addScaledVector(m, r)), flip = b.clone().sub(a).cross(c.clone().sub(a)).dot(v[0][1].clone().add(v[1][1]).add(v[2][1])) < 0; for (const [p, m] of flip ? [v[0], v[2], v[1]] : v) { const q = p.clone().addScaledVector(m, r); pos.push(q.x, q.y, q.z); nor.push(m.x, m.y, m.z); } };
  const round = (list, axis, c) => { const u = V3(axis.y, axis.z, axis.x).cross(axis).normalize(), v = axis.clone().cross(u); return list.map((x) => [x, Math.atan2(x.q.clone().sub(c).dot(v), x.q.clone().sub(c).dot(u))]).sort((a, b) => a[1] - b[1]).map((x) => x[0]); };
  const mid = (l) => l.reduce((s, x) => s.add(x.q), V3()).divideScalar(l.length), fan = (l) => { for (let i = 1; i < l.length - 1; i++) tri(l[0], l[i], l[i + 1]); };
  F.forEach((l, a) => { if (l.length < 3) return; const L = l.map((c) => ({ q: c.p, c })), o = round(L, n[a], mid(L)); fan(o.map((x) => [x.q, n[a]]));
    o.forEach((x, i) => { const y = o[(i + 1) % o.length], b = x.c.on.find((e) => e > a && y.c.on.includes(e)); if (b != null) { tri([x.q, n[a]], [y.q, n[a]], [y.q, n[b]]); tri([x.q, n[a]], [y.q, n[b]], [x.q, n[b]]); } }); });
  for (const c of corners) { const L = c.on.map((a) => ({ q: n[a].clone(), a })), ax = mid(L).normalize(); fan(round(L, ax, mid(L)).map((x) => [c.p, n[x.a]])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return metreUV(g);
}
// Boulder w x h x d standing on y = 0: a flat top to stand on, a ring of sloping shoulders, a ring of big sides, tucked in at the ground.
function boulder(w, h, d, seed) {
  const R = rng(seed * 977 + 11), a = w / 2, b = d / 2, turn = R() * TAU, P = [{ n: V3(0, 1, 0), d: h }, { n: V3(0, -1, 0), d: 0.07 }];
  // each facet passes through a point at `k` of the half width, height y
  const row = (N, off, up, y, k, j) => { for (let i = 0; i < N; i++) { const t = turn + (i + off + (R() - 0.5) * 0.35) / N * TAU, e = up + (R() - 0.5) * j, n = V3(Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)); P.push({ n, d: Math.hypot(n.x * a, n.z * b) * k + n.y * y }); } };
  row(6, 0, 0.1, h * 0.3, 0.97, 0.16); row(5, 0.5, 0.78, h, 0.62, 0.2); row(5, 0.3, -0.5, 0, 0.74, 0.1);
  if (h > 1.5 * Math.min(w, d)) row(3, 0.2, 0.22, h * 0.62, 0.88, 0.08); // a tall stone gets three long slanting cuts
  return cut(P, clamp(Math.min(w, h, d) * 0.07, 0.04, 0.13));
}
// Which stones, where: one for a normal rock; a wide or deep one becomes a heap of boulders, tallest at the back.
function compose(opts = {}) {
  const [w, h, d] = dims(opts), seed = opts.seed ?? 3, R = rng(seed * 31 + 7), nx = clamp(Math.round(w / 2.6), 1, 5), nz = clamp(Math.round(d / 2.6), 1, 5), out = [];
  if (nx * nz === 1) { const s = Math.min(0.46, 0.9 / Math.max(w, d)), k = seed % 2 ? 1 : -1; out.push({ x: -k * w * 0.05, z: -d * 0.05, w: w * 0.9, h, d: d * 0.9, s: seed }, { x: k * (w / 2 - w * s / 2), z: d / 2 - d * s / 2, w: w * s, h: Math.min(h * 0.42, 0.7), d: d * s, s: seed + 5, small: true }); return out; }
  const cw = w / nx, cd = d / nz, hi = Math.floor(R() * nx); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const W = cw * (nx > 1 ? 1.28 : 1), D = cd * (nz > 1 ? 1.28 : 1), top = j === 0 && i === hi; out.push({ x: clamp(-w / 2 + (i + 0.5) * cw, -(w - W) / 2, (w - W) / 2), z: clamp(-d / 2 + (j + 0.5) * cd, -(d - D) / 2, (d - D) / 2), w: W, d: D, h: top ? h : h * mix(0.84, 0.5, nz > 1 ? j / (nz - 1) : R()) * mix(0.85, 1, R()), s: seed + i * 3 + j * 7 }); }
  return out;
}
export default {
  id: 'rock', label: 'Boulder', family: 'Scenery', size: [2, 1.2, 2],
  build(opts = {}) {
    const m = new Model(), stone = stoneMat(0xc3bbe0);
    for (const s of compose(opts)) m.add(boulder(s.w, s.h, s.d, s.s), stone, { p: [s.x, 0, s.z], tone: s.small ? 0xfff6ff : 0xffffff, shade: (x, y, z, nx, ny) => mix(0.84, 1, sstep(-0.1, s.h * 0.7, y)) * mix(0.9, 1.14, sstep(-0.2, 1, ny)) });
    return m.done({ ao: 0.4 });
  },
  variants: [
    { label: 'Default 2 x 1.2 x 2 m', opts: {} }, { label: 'Another cut', opts: { seed: 2 } }, { label: 'Small 0.9 m', opts: { size: [0.9, 0.6, 0.9] } },
    { label: 'Large 5 x 3 x 4 m', opts: { size: [5, 3, 4], seed: 1 } }, { label: 'Tall 1.8 x 4 x 1.8 m', opts: { size: [1.8, 4, 1.8] } },
  ],
  hitbox: (opts = {}) => { const L = compose(opts); return L.flatMap((s) => {
    const single = L.some((q) => q.small), tall = s.h > 1.5 * Math.min(s.w, s.d), cap = !single || s.small ? 0 : tall ? s.h * 0.4 : Math.min(s.h * 0.3, Math.min(s.w, s.d) * 0.18); // one big rock gets a narrower top, so its edge is where it looks
    const shape = (k, h, y) => (Math.max(s.w, s.d) / Math.min(s.w, s.d) < 1.3 ? { type: 'cylinder', size: [(s.w + s.d) / 4 * k, h], pos: [s.x, y, s.z] } : { type: 'box', size: [s.w * k * 0.92, h, s.d * k * 0.92], pos: [s.x, y, s.z] });
    return cap ? [shape(0.92, s.h - cap, 0), shape(tall ? 0.66 : 0.72, cap, s.h - cap)] : [shape(single ? 0.9 : 0.8, s.h, 0)]; }); },
  notes: 'One big boulder cut in broad flat faces with soft rolled edges, and a small one leaning on it. The top is flat, so Pip can stand on it. A bigger rock becomes a heap of boulders, tallest at the back, and the seed option cuts a new shape. All of it is solid.',
};
