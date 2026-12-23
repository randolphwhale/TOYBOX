// Parts of the Elevator: painted sheet (hazard band + plain enamel), tread plate, and beams swept from a profile.
import { THREE, M, paint, smooth, clamp, mix, rng, wrapDraw } from '../worldkit.js';
export const YEL = '#ffc914', AMB = '#ffad14', INK = '#2a2342', STEEL = '#d9d5cd', DARK = '#4b5474';
// One sheet for everything painted: the lower half is the hazard band (0.5 m tall, stripes at 45 degrees, two pairs to a metre),
// the upper half is plain enamel that takes its colour from the vertex tone.
const sheet = () => paint('elev-sheet', 256, 256, 1, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h / 2);
  const q = g.createLinearGradient(0, 0, 0, h / 2); for (const [t, c] of [[0, 'rgba(150,120,170,0)'], [0.75, 'rgba(150,110,160,0.05)'], [1, 'rgba(120,80,150,0.12)']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h / 2);
  g.save(); g.beginPath(); g.rect(0, h / 2, w, h / 2); g.clip(); g.fillStyle = YEL; g.fillRect(0, h / 2, w, h / 2);
  for (let i = -2; i < 4; i++) { const x = i * 128; g.fillStyle = INK; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 64, h); g.lineTo(x + 192, h / 2); g.lineTo(x + 128, h / 2); g.fill(); }
  g.restore();
});
// Faces seen almost edge-on (case, guides, ribs under the deck) have so steep a depth that single antialiased pixels of them came through the
// deck as dark specks. A slope-scaled depth offset pushes just such faces back. Every solid material here has it, so they keep their order.
export const PUSH = -1;
export const enamel = () => M(0xffffff, { kind: 'gloss', tex: sheet(), reflect: 0.05, offset: PUSH });
// Tread plate: raised lozenges, alternately left and right, three to a metre each way. Light upper left, shadow lower right.
const tread = () => paint('elev-tread', 256, 256, 4 / 3, (g, w, h) => {
  g.fillStyle = '#d3d8e4'; g.fillRect(0, 0, w, h);
  const loz = (x, y, a, c, o, l = 25, b = 9) => { g.save(); g.translate(x + o, y + o); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.3, -b, 0, -b); g.quadraticCurveTo(l * 0.3, -b, l, 0); g.quadraticCurveTo(l * 0.3, b, 0, b); g.quadraticCurveTo(-l * 0.3, b, -l, 0); g.fill(); g.restore(); };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = 32 + i * 64, y = 32 + j * 64, a = (i + j) % 2 ? Math.PI / 4 : -Math.PI / 4; loz(x, y, a, '#8f98ba', 3.5); loz(x, y, a, '#ffffff', -0.5); loz(x, y, a, '#edf0f7', 1, 21, 6); }
});
export const plate = () => M(STEEL, { kind: 'metal', tex: tread(), reflect: 0.42, offset: PUSH });
// Colour a geometry by hand: fn(x, y, z, nx, ny, nz) -> hex or THREE.Color. Lets a shadow turn orange or violet, not only darker.
const K = new THREE.Color();
export function dye(g0, fn, gain = 1.12) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { K.set(fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i))); a.set([K.r * gain, K.g * gain, K.b * gain], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
export const blend = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), clamp(t)).getHexString();
// Put a geometry on the plain half of the sheet: v runs with its height, so the enamel is a touch deeper at the foot.
export function plain(g) { g.computeBoundingBox(); const { min, max } = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv, H = Math.max(0.3, max.y - min.y); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + p.getZ(i), 0.55 + 0.4 * clamp((p.getY(i) - min.y) / H)); return g; }
// Beam along x: profile [[z, y], ...] (outside facing +z, listed from the inner top edge over the outside to the bottom). uv(s) maps the
// arc length to v; u runs in metres, with whole repeats when `snap` is given. cos: faces softer than this share a smooth edge.
export function beam(len, prof, { v = () => 0.8, u = 1, cos = 0.8 } = {}) {
  const P = [], U = [], s = [0]; for (let i = 1; i < prof.length; i++) s.push(s[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  for (let i = 0; i < prof.length - 1; i++) { const [a, b] = [prof[i], prof[i + 1]], q = [[-len / 2, a, s[i]], [-len / 2, b, s[i + 1]], [len / 2, b, s[i + 1]], [len / 2, a, s[i]]]; for (const k of [0, 1, 2, 0, 2, 3]) { const [x, c, t] = q[k]; P.push(x, c[1], c[0]); U.push(x * u, v(t)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return smooth(g, cos);
}
// Flat plate in the xz plane at height y, cut into cells of about `cell` metres so tone and tile can follow the real size.
export function sheetPlate(w, d, y, cell = 1, up = true) {
  const nx = Math.max(1, Math.round(w / cell)), nz = Math.max(1, Math.round(d / cell)), P = [], U = [], N = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (const [a, b] of up ? [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] : [[0, 0], [1, 1], [0, 1], [0, 0], [1, 0], [1, 1]]) { P.push(-w / 2 + (i + a) * w / nx, y, -d / 2 + (j + b) * d / nz); U.push((i + a) * cell, (j + b) * cell); N.push(0, up ? 1 : -1, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
// Give a geometry one spot of the tread sheet that has no lozenge on it: plain steel, in the same draw call as the tread.
export const bare = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.003, 0.003); return g; };
// Turned shape like lathe(), but pulled apart along x and z by ex and ez: a disc when both are 0, a capsule otherwise. profile [[r, y], ...]
export function capsule(profile, ex = 0, ez = 0, seg = 28) {
  const o = [], P = []; for (let q = 0; q < 4; q++) for (let i = 0; i <= seg / 4; i++) { const a = (q + i / (seg / 4)) * Math.PI / 2; o.push([Math.sin(a), Math.cos(a), q < 2 ? ex : -ex, q === 0 || q === 3 ? ez : -ez]); }
  const at = (i, [r, y]) => { const [s, c, x, z] = o[i % o.length]; return [x + s * r, y, z + c * r]; };
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < o.length; i++) { const a = at(i, profile[j]), b = at(i + 1, profile[j]), c = at(i, profile[j + 1]), d = at(i + 1, profile[j + 1]); for (const t of [[a, b, d], [a, d, c]]) { const [p, q, r] = t, n = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) > 1e-5; if (n(p, q) && n(q, r) && n(p, r)) P.push(...p, ...q, ...r); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return plain(smooth(g, 0.85));
}
// Lift-indicator triangle: half width b, height h, standing on y = base, pulled in by t on all three sides.
export function tri(b, h, base, t = 0) { const L = Math.hypot(b, h), r = b * h / (b + L), k = (r - t) / r, c = base + r; return [[-b * k, c - r * k], [b * k, c - r * k], [0, c + (h - r) * k]]; }
// Leave out the triangles nobody can see: drop(centre, normal) -> true. Keeps the smoothed normals of the rest.
export function strip(g0, drop) {
  const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, keep = [], [a, b, c, n] = Array.from({ length: 4 }, () => new THREE.Vector3());
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.copy(b).sub(a).cross(c.clone().sub(a)).normalize(); if (!drop(a.add(b).add(c).divideScalar(3), n)) keep.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry(); for (const [k, q] of Object.entries(g.attributes)) { const v = new Float32Array(keep.length * q.itemSize); keep.forEach((i, j) => { for (let e = 0; e < q.itemSize; e++) v[j * q.itemSize + e] = q.array[i * q.itemSize + e]; }); o.setAttribute(k, new THREE.BufferAttribute(v, q.itemSize)); } return o;
}
