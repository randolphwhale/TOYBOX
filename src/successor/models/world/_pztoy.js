// Shared look of the Puzzle Room, Push Block and Sokoban Crate: a sunken temple built from toy blocks.
import { THREE, M, V3, TAU, smooth, roundPath, circlePts, starPts, ball, paint, softBlobs, warp, tube } from '../worldkit.js';
export const T = { cream: 0xffefcb, sand: 0xffd99a, sandDeep: 0xe8b873, plum: 0xa545c4, plumDeep: 0x71309a, jade: 0x2fd488, jadeLight: 0x8cebb4, jadeDeep: 0x1f9a6b, brass: 0xffc04a, coral: 0xff6f7d, ink: 0x3a2350 };
// clean warm sandstone: a few broad soft clouds and rare chisel dabs, no speckle. 2 m
const sandstone = () => paint('pz_sandstone', 256, 256, 2, (g, w, h) => { g.fillStyle = '#fbf8f2'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 14, 22, 30, 70, ['#e6cdb0', '#ffffff', '#efd8c8'], 0.2); softBlobs(g, w, h, 5, 12, 7, 14, ['#d8b894', '#ffffff'], 0.2); });
export const stoneMat = () => M(0xffffff, { tex: sandstone(), emissive: 0xb08c78, glow: 0.36 });
export const glossMat = () => M(0xffffff, { tex: 'paint', kind: 'gloss', emissive: 0x907088, glow: 0.22 });
export const brassMat = () => M(T.brass, { kind: 'metal', emissive: 0x9a5a10, glow: 0.35 });

// One solid block with rounded edges whose six faces can be carved in steps. Stands on y = 0, centred on x and z.
// faces: { 'z+': [[inset, cornerRadius, depth, tone], ...], ... } outlines from the rim inwards, each `depth` metres below the face.
export function carved(w, h, d, r, faces = {}, { steps = 4, bevel = 2, tone = 0xffffff, skip = [] } = {}) {
  const H = [w / 2, h / 2, d / 2], pos = [], uv = [], col = [], c = new THREE.Color(), par = [], names = ['x', 'y', 'z'];
  for (let q = 0; q < 4; q++) for (let i = 0; i <= steps; i++) { const t = i / steps, sx = [1, -1, -1, 1][q], sy = [1, 1, -1, -1][q], a = Math.min(1, 2 - 2 * t), b = Math.min(1, 2 * t), k = q % 2; par.push([sx * (k ? b : a), sy * (k ? a : b), sx, sy, (q + t) * Math.PI / 2]); }
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
    const name = names[ax] + (s > 0 ? '+' : '-'); if (skip.includes(name)) continue;
    const a = (ax + 1) % 3, b = (ax + 2) % 3, A = H[a], B = H[b], D = H[ax], rows = [];
    for (let k = bevel; k >= 0; k--) { const tk = Math.tan(k / bevel * Math.PI / 4); rows.push({ tone, p: par.map(([p, q, sx, sy]) => { const n = V3(p * tk, q * tk, 1).normalize().multiplyScalar(r); return [sx * (A - r) + n.x, sy * (B - r) + n.y, D - r + n.z]; }) }); }
    for (const [ins, cr, dep, tn] of faces[name] || []) rows.push({ tone: tn ?? tone, p: par.map(([, , sx, sy, th]) => [sx * (A - ins - cr) + Math.cos(th) * cr, sy * (B - ins - cr) + Math.sin(th) * cr, D - dep]) });
    const put = (P) => { const v = [0, 0, 0]; v[ax] = s * P[2]; v[a] = P[0]; v[b] = P[1]; pos.push(v[0], v[1] + H[1], v[2]); ax === 0 ? uv.push(-s * v[2], v[1]) : ax === 1 ? uv.push(v[0], -s * v[2]) : uv.push(s * v[0], v[1]); col.push(c.r, c.g, c.b); };
    const tri = (x, y, z) => { put(x); s > 0 ? (put(y), put(z)) : (put(z), put(y)); }, N = par.length, same = (x, y) => Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 1e-6;
    for (let k = 0; k < rows.length - 1; k++) { c.set(rows[k + 1].tone); const O = rows[k].p, I = rows[k + 1].p; for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (!same(O[i], O[j])) tri(O[i], O[j], I[j]); if (!same(I[i], I[j])) tri(O[i], I[j], I[i]); } }
    const L = rows[rows.length - 1]; c.set(L.tone); const pts = L.p.filter((p, i) => !same(p, L.p[(i + 1) % N])); for (let i = 1; i < pts.length - 1; i++) tri(pts[0], pts[i], pts[i + 1]);
  }
  const g = new THREE.BufferGeometry(); for (const [k, l, n] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, n)); return smooth(g, 0.6);
}
// Knock a flat chip off a block's corners: list of [cornerX, cornerY, cornerZ, size] in the block's own metres.
export const chipped = (g, list) => { const n = V3(), c = V3(), e = V3(0, g.boundingBox?.max.y / 2 || 0.8, 0); return warp(g, (v) => { for (const [x, y, z, s] of list) { c.set(x, y, z); n.copy(e).sub(c); n.set(Math.sign(n.x), Math.sign(n.y) * 0.8, Math.sign(n.z)).normalize(); const d = v.clone().sub(c).dot(n); if (d < s) v.addScaledVector(n, s - d); } }, 0.6); };
// Raised inlay: an outline lying in x-y, `h` thick towards +z with a rounded rim, no back. Any simple outline.
export function inlay(outline, h = 0.05, { bevel = 0.03, round = 0.03, steps = 2, dome = 0 } = {}) {
  const P = roundPath(outline, round, steps); let ar = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; ar += p[0] * q[1] - q[0] * p[1]; }); if (ar < 0) P.reverse();
  const n = P.length, I = P.map((p, i) => { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [p[0] - y / l * bevel, p[1] + x / l * bevel]; });
  const pos = [], v = (p, z) => pos.push(p[0], p[1], z), z1 = h - Math.min(bevel, h * 0.8);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (const [A, B, a, b] of [[P, P, 0, z1], [P, I, z1, h]]) { v(A[i], a); v(A[j], a); v(B[j], b); v(A[i], a); v(B[j], b); v(B[i], b); } }
  if (dome) { let cx = 0, cy = 0; for (const p of I) { cx += p[0] / n; cy += p[1] / n; } for (let i = 0; i < n; i++) { v(I[i], h); v(I[(i + 1) % n], h); v([cx, cy], h + dome); } }
  else for (const t of THREE.ShapeUtils.triangulateShape(I.map((p) => new THREE.Vector2(p[0], p[1])), [])) { const [a, b, c] = t.map((k) => I[k]), f = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; v(a, h); v(f ? b : c, h); v(f ? c : b, h); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i], pos[i + 1]); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, 0.5);
}
// The puzzle emblem, shared by the crate, the goal tile and the exit door: a fat star inside a circle. Radius R of the circle.
export const EMBLEM = { ring: 1, inner: 0.8, star: 0.7, waist: 0.42 };
export const emblemStar = (R) => starPts(R * EMBLEM.star, R * EMBLEM.waist);
export const emblemDisc = (R, n = 24) => circlePts(R, n);
// The temple guardian's face, on z = 0 looking along +z. Eyes sit s * 0.36 either side. Returns the node of the eyelids:
// scale.y 1 = shut, 0.42 = calm, 0.2 = wide open.
export function guardian(m, { node, p = [0, 0, 0], s = 1, lidName = 'lids', stone, gloss, tone = T.cream, lid = 0.22, brow = true, lash = false } = {}) {
  const at = (x, y, z = 0) => [p[0] + x * s, p[1] + y * s, p[2] + z * s], o = (x, y, z, e = {}) => ({ in: node, p: at(x, y, z), s, ...e });
  const lids = m.node(lidName, at(0, 0.36, 0), node);
  for (const k of [-1, 1]) {
    m.add(inlay(circlePts(0.235, 16), 0.03, { bevel: 0.02 }), gloss, o(k * 0.36, 0.155, 0, { tone: T.plumDeep }));
    m.add(ball(0.19, 12, 8, 1, 1, 0.45), gloss, o(k * 0.36, 0.155, 0.02, { tone: 0xffffff, ao: false }));
    m.add(ball(0.118, 12, 5, 0.95, 1.12, 0.35), gloss, o(k * 0.335, 0.14, 0.075, { tone: T.ink, ao: false })); m.add(ball(0.04, 6, 4, 1, 1, 0.5), gloss, o(k * 0.335 + 0.04, 0.195, 0.108, { tone: 0xffffff, ao: false }));
    // eyelid: a shell that hangs from the top of the eye; scaling the node in y draws it down like a blind
    m.add(ball(0.215, 12, 5, 1, 1, 0.64), stone, { in: lids, p: [k * 0.36 * s, -0.215 * s, 0.012 * s], s, tone, shade: 0.97, ao: false });
    if (lash) m.add(tube([[-0.165, -0.2, 0.085], [-0.09, -0.275, 0.125], [0.09, -0.275, 0.125], [0.165, -0.2, 0.085]], 0.032, 0.032, { seg: 5, rings: 5 }), gloss, { in: lids, p: [k * 0.36 * s, 0, 0.012 * s], s, tone: T.plumDeep, ao: false });
    m.add(inlay(circlePts(0.12, 10, 0, 0, 0.09), 0.035, { bevel: 0.03 }), gloss, o(k * 0.56, -0.12, 0, { tone: T.coral }));
  }
  if (brow) for (const k of [-1, 1]) m.add(tube([[k * 0.12, 0.38, 0.03], [k * 0.27, 0.5, 0.04], [k * 0.45, 0.5, 0.04], [k * 0.59, 0.38, 0.03]], (v) => 0.03 + 0.032 * Math.sin(v * Math.PI), (v) => 0.03 + 0.04 * Math.sin(v * Math.PI), { seg: 6, rings: 6 }), stone, o(0, 0, 0, { tone }));
  lids.scale.y = lid; return lids;
}
