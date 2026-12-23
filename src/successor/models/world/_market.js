// Market goods shared by the shop pieces (vendor_stall, md_seller): cloth, coins, crates, fruit, sacks and bottles.
// Few materials on purpose: colours come from `tone`, so a whole stall stays at a handful of draw calls.
import { M, THREE, V3, TAU, rng, paint, softBlobs, lathe, tube, ball, extrude, ring, smooth, shiftUV } from '../worldkit.js';
import { timber } from './_doors.js';

export const wood = timber;
export const toy = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03 });
export const metal = () => M(0xffffff, { kind: 'metal', reflect: 0.42 });
const weave = () => paint('market_cloth', 128, 128, 0.64, (g, w, h) => { g.fillStyle = '#fefcf8'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 6, 10, 20, 44, ['#c9a0b8', '#ffffff'], 0.12); for (let i = 0; i < w; i += 8) { g.fillStyle = 'rgba(120,70,90,0.03)'; g.fillRect(i, 0, 3, h); g.fillRect(0, i, w, 3); } });
export const cloth = () => M(0xffffff, { tex: weave() });
export const W = { pale: 0xffd890, honey: 0xffb964, mid: 0xee9548, deep: 0xc46c38, cream: 0xfff3d9 };
export const GOLD = 0xffc02e;

// Thick cloth: a grid of points with a front, a back and a soft rolled rim. us, vs = parameter lists, tone(i, j) = colour of a cell.
// coarse: the hidden underside uses half the columns, except for that many rows at each end.
export function sheet(us, vs, pt, thick, tone, coarse = 0) {
  const nu = us.length, nv = vs.length, P = [], N = [], uv = [], e = 1e-3;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) P.push(pt(us[i], vs[j]));
  const at = (i, j) => P[j * nu + i];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = at(Math.min(nu - 1, i + 1), j).clone().sub(at(Math.max(0, i - 1), j)), b = at(i, Math.min(nv - 1, j + 1)).clone().sub(at(i, Math.max(0, j - 1)));
    N.push(a.cross(b).normalize());
  }
  const L = [[0]]; for (let j = 1; j < nv; j++) L.push([L[j - 1][0] + at(nu >> 1, j).distanceTo(at(nu >> 1, j - 1))]);
  const len = [0]; for (let i = 1; i < nu; i++) len.push(len[i - 1] + at(i, 0).distanceTo(at(i - 1, 0)));
  const pos = [], col = [], k = new THREE.Color();
  const back = (i, j) => at(i, j).clone().addScaledVector(N[j * nu + i], -thick);
  const mid = (i, j, di, dj) => { const m = at(i, j).clone().addScaledVector(N[j * nu + i], -thick / 2), q = at(i - di, j - dj); return m.add(m.clone().addScaledVector(N[j * nu + i], thick / 2).sub(q).normalize().multiplyScalar(thick * 0.45)); };
  const tri = (a, b, c, c0) => { k.set(c0); for (const [p, i, j] of [a, b, c]) { pos.push(p.x, p.y, p.z); uv.push(len[i], L[j][0]); col.push(k.r, k.g, k.b); } };
  const quad = (a, b, c, d, t) => { tri(a, b, c, t); tri(a, c, d, t); };
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const t = tone(i, j), f = (I, J) => [at(I, J), I, J], b = (I, J) => [back(I, J), I, J]; quad(f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1), t); if (!coarse || j < coarse || j >= nv - 1 - coarse) quad(b(i, j), b(i, j + 1), b(i + 1, j + 1), b(i + 1, j), t); else if (i % 2 === 0) { quad(b(i, j), b(i, j + 1), b(i + 2, j + 1), b(i + 2, j), t); if (j === coarse) tri(b(i, j), b(i + 2, j), b(i + 1, j), t); if (j === nv - 2 - coarse) tri(b(i, j + 1), b(i + 1, j + 1), b(i + 2, j + 1), t); } }
  const edge = (i0, j0, i1, j1, di, dj, t) => { const f = (I, J) => [at(I, J), I, J], m = (I, J) => [mid(I, J, di, dj), I, J], b = (I, J) => [back(I, J), I, J]; quad(f(i1, j1), f(i0, j0), m(i0, j0), m(i1, j1), t); quad(m(i1, j1), m(i0, j0), b(i0, j0), b(i1, j1), t); };
  for (let i = 0; i < nu - 1; i++) { edge(i, 0, i + 1, 0, 0, -1, tone(i, 0)); edge(i + 1, nv - 1, i, nv - 1, 0, 1, tone(i, nv - 2)); }
  for (let j = 0; j < nv - 1; j++) { edge(0, j + 1, 0, j, -1, 0, tone(0, j)); edge(nu - 1, j, nu - 1, j + 1, 1, 0, tone(nu - 2, j)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return smooth(g, 0.25);
}
// stripes with round tongues: sample points that are dense near each seam. Returns { us, q(u) -1..1 inside the stripe }
export const seams = (n, k = 6) => { const us = [0]; for (let s = 0; s < n; s++) for (let i = 1; i <= k; i++) us.push((s + 0.5 - 0.5 * Math.cos(i / k * Math.PI)) / n); return us; };

// Box with bevelled edges for 44 triangles: flat faces, and bevels whose normals blend, so the edges still catch the light. Stands on y = 0.
export function cbox(w, h, d, r = 0.03) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4); const H = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [];
  const P = (ax, s) => { const p = s.map((k, i) => k * (H[i] - (i === ax ? 0 : r))), n = [0, 0, 0]; n[ax] = s[ax]; return { p, n }; };
  const put = (l, ax) => { const A = V3(...l[0].p), nn = V3(...l[1].p).sub(A).cross(V3(...l[2].p).sub(A)), out = l.reduce((a, q) => a.add(V3(...q.n)), V3()); if (nn.dot(out) < 0) l = [l[0], l[2], l[1]];
    for (const q of l) { const [x, y, z] = q.p; pos.push(x, y + H[1], z); nor.push(...q.n); uv.push(ax === 0 ? -z : x, ax === 1 ? -z : y + H[1]); } };
  const S = [1, -1];
  for (let ax = 0; ax < 3; ax++) { const b = (ax + 1) % 3, c = (ax + 2) % 3, sg = (x, y, z) => { const o = [0, 0, 0]; o[ax] = x; o[b] = y; o[c] = z; return o; };
    for (const s of S) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([y, z]) => P(ax, sg(s, y, z))); put([q[0], q[1], q[2]], ax); put([q[0], q[2], q[3]], ax); }
    for (const y of S) for (const z of S) { const A = P(b, sg(-1, y, z)), B = P(b, sg(1, y, z)), D = P(c, sg(1, y, z)), E = P(c, sg(-1, y, z)); put([A, B, D], b); put([A, D, E], b); } }
  for (const x of S) for (const y of S) for (const z of S) put([0, 1, 2].map((a) => P(a, [x, y, z])), 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// Light rounded slat (cheap plank), centred. axis = direction of the length
export const slat = (len, wide, thick, axis = 'x', seed = 1, r = 0.025) => { const R = rng(seed * 91 + 3), g = shiftUV(cbox(wide, len, thick, r), R() * 3, R() * 5); g.translate(0, -len / 2, 0); if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); return g; };

// The Spark: a plump four-pointed twinkle, the mark of the market
export const sparkPts = (R, r = R * 0.42) => Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 2 + i / 8 * TAU, q = i % 2 ? r : R * (i % 4 ? 0.8 : 1); return [Math.cos(a) * q, Math.sin(a) * q]; });
// Big carved coin facing +Z and -Z, centred
export function bigCoin(m, o, r, depth, { rim = GOLD, mark = 0xfffbe0, seg = 20, mat = toy() } = {}) {
  const d = depth / 2, half = [[r, d * 0.55], [r * 0.95, d], [r * 0.83, d], [r * 0.76, d * 0.42], [0, d * 0.42]];
  m.add(lathe([...half.map(([a, b]) => [a, -b, 0]).reverse(), ...half.map((p) => [...p, 0])], { seg, fillet: 0, cos: 0.8 }).rotateX(Math.PI / 2), metal(), { ...o, tone: rim, shade: 1.1 });
  m.add(extrude(sparkPts(r * 0.62), depth * 0.92, { bevel: depth * 0.2, round: r * 0.05, steps: 1, bseg: 1 }), mat, { ...o, tone: mark, shade: 1.25 });
}
// round moulding that frames a coin, facing +-Z: ri..ro wide, d deep
export const hoop = (ri, ro, d, seg = 24) => { const h = d / 2, e = (ro - ri) * 0.28; return turned([[ri, -h * 0.4], [ri + e, -h], [ro - e, -h], [ro, -h * 0.55], [ro, h * 0.55], [ro - e, h], [ri + e, h], [ri, h * 0.4]], 1, seg, 0.2).rotateX(Math.PI / 2); };
export const coin = (r = 0.11, h = 0.05) => turned([[r * 0.95, 0], [r, h * 0.6], [r * 0.9, h], [r * 0.68, h], [r * 0.58, h * 0.65], [0, h * 0.65]], 1, 9, 0.6);
// n coins on top of each other as one turned shape, a little untidy
export function coinStack(m, n, r, h, o, seed = 1) {
  const R = rng(seed * 31), rows = []; for (let i = 0; i < n; i++) rows.push([r * 0.93, i * h], [r, (i + 0.5) * h]); rows.push([r * 0.92, n * h], [r * 0.7, n * h], [r * 0.6, n * h - h * 0.3], [0, n * h - h * 0.3]);
  const g = turned(rows, 1, 9, 0.3), p = g.attributes.position, off = Array.from({ length: n + 1 }, () => [(R() - 0.5) * r * 0.22, (R() - 0.5) * r * 0.22]); for (let i = 0; i < p.count; i++) { const q = off[Math.min(n - 1, Math.floor(p.getY(i) / h + 1e-3))]; p.setX(i, p.getX(i) + q[0]); p.setZ(i, p.getZ(i) + q[1]); }
  m.add(g, metal(), { tone: GOLD, shade: (x, y, z) => (Math.abs((y / h) % 1 - 0.5) < 0.1 ? 1.25 : y > n * h - h * 0.4 ? 1.2 : 0.72), ...o });
}
export const turned = (rows, k = 1, seg = 8, cos = -1) => lathe(rows.map(([a, b]) => [a * k, b * k, 0]), { seg, fillet: 0, cos });

// ---- sculpted fruit, each about `r` big, standing with the middle at the origin
const APPLE = (r) => turned([[0, -0.8], [0.42, -0.86], [0.8, -0.5], [1, 0.1], [0.86, 0.62], [0.42, 0.84], [0, 0.55]], r);
const leafG = (r) => { const g = ball(r * 0.42, 5, 3, 1, 0.28, 0.55); g.translate(r * 0.42, 0, 0); return g; };
export function fruit(m, kind, r, o = {}) {
  const T = toy(), [x, y, z] = o.p, a = (g, tone, p = [0, 0, 0], rr = [0, 0, 0]) => m.add(g, T, { in: o.in, tone, p: [x + p[0], y + p[1], z + p[2]], r: rr });
  const tilt = o.r || [0, 0, 0];
  if (kind === 'apple') { a(APPLE(r), o.tone ?? 0xff4438, [0, 0, 0], tilt); a(leafG(r), 0x58c83a, [0, r * 0.8, 0], [0, tilt[1] * 3, 0.5]); }
  else if (kind === 'orange') { a(ball(r, 8, 6), o.tone ?? 0xffa21f, [0, 0, 0], tilt); a(leafG(r), 0x58c83a, [0, r * 0.92, 0], [0, tilt[1] * 3, 0.3]); }
  else if (kind === 'pear') { a(turned([[0, -0.82], [0.62, -0.7], [0.96, -0.2], [0.8, 0.3], [0.46, 0.8], [0.36, 1.08], [0, 1.25]], r), o.tone ?? 0xb8e03c, [0, 0, 0], tilt); a(leafG(r), 0x46a838, [0, r * 1.22, 0], [0, 1 + tilt[1], 0.4]); }
  else if (kind === 'turnip') { a(turned([[0, -1.3], [0.2, -0.95], [0.75, -0.6], [1.04, 0], [0.8, 0.5], [0.3, 0.7], [0, 0.66]], r), 0xfffaf0, [0, 0, 0], tilt); for (const k of [-1, 0, 1]) a(ball(r * 0.6, 6, 4, 0.36, 1, 0.3), k ? 0x4cbc3c : 0x74d850, [k * r * 0.32, r * 1.05, 0], [0, 0.4, -k * 0.55]); }
}
// open slatted crate standing on y = 0, w x h x d
export function crate(m, w, h, d, { p = [0, 0, 0], r = [0, 0, 0], in: node, tone = W.honey, tone2 = W.pale, fill = 0x9a5a34, seed = 1, rows = 2 } = {}) {
  const T = wood(), t = 0.045, sh = h / rows, add = (g, q, c) => m.add(g, T, { in: node, p: rot(q, p, r), r, tone: c });
  for (let i = 0; i < rows; i++) { for (const s of [-1, 1]) { add(slat(w, sh - 0.022, t, 'x', seed + i, 0.018), [0, sh * (i + 0.5), s * (d / 2 - t / 2)], i % 2 ? tone2 : tone); add(slat(d - t * 1.6, sh - 0.022, t, 'z', seed + i + 5, 0.018), [s * (w / 2 - t / 2), sh * (i + 0.5), 0], i % 2 ? tone2 : tone); } }
  for (const sx of [-1, 1]) add(cbox(0.07, h + 0.025, 0.035, 0.015), [sx * (w / 2 - 0.045), 0, d / 2 + 0.012], W.mid);
  add(cbox(w - t * 1.5, h * 0.62, d - t * 1.5, 0.01), [0, 0.01, 0], fill);
}
export const rot = (q, p, r) => { const v = V3(...q).applyEuler(new THREE.Euler(...r, 'YXZ')); return [v.x + p[0], v.y + p[1], v.z + p[2]]; };
// round flask with a cork and a paper-white collar, standing on y = 0. h = whole height
export function potion(m, h, tone, o = {}) {
  const k = h / 0.42, P = o.p; m.add(turned([[0.11, 0], [0.152, 0.07], [0.145, 0.165], [0.09, 0.235], [0.05, 0.27], [0.05, 0.315], [0.068, 0.33], [0.05, 0.345]], k, 9, 0), toy(), { ...o, tone });
  m.add(turned([[0.036, 0], [0.05, 0.08], [0, 0.095]], k, 7, 0.5), wood(), { ...o, p: [P[0], P[1] + 0.335 * k, P[2]], tone: W.mid });
  m.add(ball(0.035 * k, 5, 3, 0.9, 1.5, 0.4), toy(), { ...o, p: [P[0] - 0.06 * k, P[1] + 0.18 * k, P[2] + 0.115 * k], r: [-0.3, -0.4, 0.4], tone: 0xffffff });
}
// slumped sack tied at the neck, standing on y = 0
export function sack(m, r, h, tone, o = {}, { tie = 0xff5a7a, patch = null } = {}) {
  const F = (u, v) => 1 + 0.05 * Math.sin(u * TAU * 4 + 1) * (0.4 + v);
  const body = turned([[0.7, 0], [0.98, 0.08], [1.08, 0.24], [1, 0.42], [0.8, 0.57], [0.5, 0.69], [0.32, 0.78], [0.36, 0.86], [0.54, 0.98], [0.42, 1.01], [0, 0.88]].map(([a, b]) => [a * r, b * h]), 1, 14, 0);
  const p = body.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), v = p.getY(i) / h, k = F(Math.atan2(x, z) / TAU + 0.5, v); p.setX(i, x * k); p.setZ(i, z * k); } smooth(body, 0);
  m.add(body, cloth(), { ...o, tone }); const P = o.p || [0, 0, 0];
  m.add(ring(h * 0.79, r * 0.34, r * 0.34, 0.035, 0.035, { seg: 6, rings: 12, n: 10 }), cloth(), { ...o, tone: tie });
  if (patch) m.add(extrude([[-0.08, -0.08], [0.08, -0.08], [0.08, 0.08], [-0.08, 0.08]], 0.03, { bevel: 0.012, bseg: 1, steps: 1 }), cloth(), { ...o, p: [P[0] + r * 0.32, P[1] + h * 0.33, P[2] + r * 0.98], r: [-0.05, 0.3, 0.2], tone: patch });
}
