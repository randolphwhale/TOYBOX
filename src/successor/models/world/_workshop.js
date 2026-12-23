// Shared bench of the garage and the stable: curved roof sheets, cheap bevelled boards and doors that swing on a pin.
import { V3, THREE, skinGrid, M, paint, rng, TAU, shiftUV, clamp, mix, circlePts } from '../worldkit.js';

// A roof seen end on: a smooth line through [x, y] points, addressed by arc length. at(s, off) = the point `off` metres above it.
export function profile(pts, n = 160) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V3(x, y, 0)), false, 'centripetal'), P = c.getPoints(n), S = [0];
  for (let i = 1; i <= n; i++) S.push(S[i - 1] + P[i].distanceTo(P[i - 1]));
  const L = S[n];
  const at = (s, off = 0) => { const q = clamp(s, 0, L); let i = 1; while (i < n && S[i] < q) i++; const a = P[i - 1], b = P[i], t = (q - S[i - 1]) / (S[i] - S[i - 1]); const T = b.clone().sub(a).normalize(), p = a.clone().lerp(b, t).addScaledVector(T, s - q); return [p.x - T.y * off, p.y + T.x * off, T.x, T.y]; };
  const sAt = (x) => { let i = 1; while (i < n && P[i].x < x) i++; return S[i - 1] + (S[i] - S[i - 1]) * (x - P[i - 1].x) / (P[i].x - P[i - 1].x); };
  return { L, at, sAt };
}
// A thick sheet lying along a profile, from s0(z) to s1(z), between z0 and z1. Rounded all round; `puff(z)` swells the top.
export function roofSheet(pr, { z0, z1, s0, s1, th = 0.12, puff = () => 0, nz = 6, rings = 10, nose = th * 0.5, sag = 0 }) {
  const e = Math.min(th * 0.5, (z1 - z0) * 0.2), top = [[z0, 0]]; for (let i = 0; i <= nz; i++) top.push([mix(z0 + e, z1 - e, i / nz), th / 2, 1]); top.push([z1, 0]);
  const loop = [...top, [z1 - e, -th / 2], ...(nz > 8 ? Array.from({ length: nz / 2 - 1 }, (_, i) => [mix(z1 - e, z0 + e, (i + 1) / (nz / 2)), -th / 2]) : []), [z0 + e, -th / 2]];
  const rows = [[0, 0.02, 0], ...Array.from({ length: rings + 1 }, (_, i) => [i / rings, 1, i === 0 ? 1 : i === rings ? -1 : 0]), [1, 0.02, 0]];
  return skinGrid(loop.length, rows.length - 1, (u, v) => { const [z, o, t] = loop[Math.round(u * loop.length) % loop.length], [f, k, d] = rows[Math.round(v * (rows.length - 1))], a = s0(z), b = s1(z);
    const s = mix(a, b, f) + d * nose, q = pr.at(s, o * k + (t ? puff(z) * k : 0)); return V3(q[0], q[1] - sag * Math.sin(f * Math.PI), z); });
}
// round scallops along z: how far each tongue hangs
export const scallop = (z0, z1, n, deep) => (z) => { const k = clamp((z - z0) / (z1 - z0), 0, 0.99999) * n, q = (k % 1) * 2 - 1; return deep * Math.sqrt(Math.max(0, 1 - q * q)); };
// Box with one bevel step and soft edges in 44 triangles. For everything that is not a hero shape. Stands on y = 0.
export function block(w, h, d, r = 0.04) {
  r = Math.min(r, w * 0.45, h * 0.45, d * 0.45); const H = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [];
  const vert = (s, ax) => { const p = [0, 1, 2].map((k) => s[k] * (k === ax ? H[k] : H[k] - r)); const n = [0, 0, 0]; n[ax] = s[ax]; return { p, n }; };
  const tri = (a, b, c) => { const u = V3(...b.p).sub(V3(...a.p)).cross(V3(...c.p).sub(V3(...a.p))); if (u.x * (a.p[0] + b.p[0] + c.p[0]) + u.y * (a.p[1] + b.p[1] + c.p[1]) + u.z * (a.p[2] + b.p[2] + c.p[2]) < 0) [b, c] = [c, b];
    const X = Math.abs(u.x), Y = Math.abs(u.y), Z = Math.abs(u.z); for (const q of [a, b, c]) { pos.push(q.p[0], q.p[1] + h / 2, q.p[2]); nor.push(...q.n); uv.push(...(Z >= X * 0.99 && Z >= Y * 0.99 ? [q.p[0], q.p[1]] : X >= Y * 0.99 ? [q.p[2], q.p[1]] : [q.p[0], q.p[2]])); } };
  const quad = (a, b, c, e) => { tri(a, b, c); tri(a, c, e); };
  for (let ax = 0; ax < 3; ax++) { const a = (ax + 1) % 3, b = (ax + 2) % 3, S = (x, y, z) => { const o = [0, 0, 0]; o[ax] = x; o[a] = y; o[b] = z; return o; };
    for (const s of [-1, 1]) { quad(vert(S(s, -1, -1), ax), vert(S(s, 1, -1), ax), vert(S(s, 1, 1), ax), vert(S(s, -1, 1), ax)); for (const t of [-1, 1]) quad(vert(S(-1, s, t), a), vert(S(1, s, t), a), vert(S(1, s, t), b), vert(S(-1, s, t), b)); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(vert([x, y, z], 0), vert([x, y, z], 1), vert([x, y, z], 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// Board centred on the origin with its grain along the length
export function board(len, wide, thick, axis = 'x', seed = 1, r = 0.03) { const R = rng(seed * 91 + 7), g = shiftUV(block(wide, len, thick, r), R() * 3.7, R() * 5.3).translate(0, -len / 2, 0); return axis === 'x' ? g.rotateZ(Math.PI / 2) : axis === 'z' ? g.rotateX(Math.PI / 2) : g; }
// Rounded bar swept along points [x, y, z] in a plane that contains `up`
export function bar(pts, w, h, up = [0, 0, 1], { seg = Math.max(w, h) < 0.082 ? 6 : 8, square = seg === 6 ? 2 : 5 } = {}) {
  const P = pts.map((p) => V3(...p)), N = P.length - 1, n0 = V3(...up), rows = [[0, 0.72, 0], [0, 1, 1], ...P.slice(1, -1).map((_, i) => [i + 1, 1, 0]), [N, 1, -1], [N, 0.72, 0]], e = Math.min(w, h) * 0.45;
  return skinGrid(seg, rows.length - 1, (u, v) => { const [i, k, d] = rows[Math.round(v * (rows.length - 1))], T = P[Math.min(N, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(), n = n0.clone().addScaledVector(T, -n0.dot(T)).normalize(), sd = T.clone().cross(n), a = (u + 0.5 / seg) * TAU, x = Math.cos(a), y = Math.sin(a), r = 1 / Math.pow(Math.abs(x) ** square + Math.abs(y) ** square, 1 / square);
    return P[i].clone().addScaledVector(T, d * e).addScaledVector(sd, x * r * w * k).addScaledVector(n, y * r * h * k); }, { capA: true, capB: true });
}
// quiet wide painted grain for tinted timber (1 x 2 m)
export const grain = () => paint('ws_grain', 256, 256, [1, 2], (g, w, h) => {
  g.fillStyle = '#fffdf8'; g.fillRect(0, 0, w, h); const R = rng(52); g.lineCap = 'round'; g.filter = 'blur(1.4px)';
  for (let i = 0; i < 16; i++) { const x = R() * w, a = R() * TAU, amp = 3 + R() * 6; g.strokeStyle = i % 4 ? `rgba(164,92,44,${0.1 + R() * 0.13})` : 'rgba(255,255,255,0.8)'; g.lineWidth = 4 + R() * 9; for (const o of [-w, 0, w]) { g.beginPath(); for (let y = -16; y <= h + 16; y += 16) g.lineTo(x + o + Math.sin(y / h * TAU + a) * amp, y); g.stroke(); } }
  g.filter = 'none'; });
export const wood = () => M(0xffffff, { tex: grain() });
export const toy = () => M(0xffffff, { tex: 'paint', kind: 'gloss' });
export { circlePts };
