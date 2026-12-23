// Satchel material: Wood. The tie, glint, float and drop that all satchel materials share live in satchel_stone.js.
// Ideas weighed: (a) a stout bundle of two round logs and one split half, pale face up, with a sprouting branch pushed under a scarf-cloth
// tie; (b) one fat log with a face-like knot; (c) a neat stack of planks. (b) looks like a creature and (c) like the Bricks, so (a).
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { SET, SENSOR, UV, uvAll, lin, dye, tie, pickup, floatIdle, buildDrop, animDrop, makeStone } from './satchel_stone.js';
const { V3, THREE, sstep, mix, TAU } = K;
const BARK = '#a35a2a';

// A plump log along X. half: split down the middle, flat pale face toward +Y. Bark has a few wide grooves, both ends are sawn and domed
function log({ R, len, half = false, seg = 14, p, r }) {
  const L = len / 2, st = [[-L, 0.9], [-L + 0.03, 1.03], [0, 0.95], [L - 0.03, 1.03], [L, 0.9]], n = half ? 7 : seg, parts = [], B = lin(BARK);
  const ang = (i) => (half ? Math.PI + (i / n) * Math.PI : i / n * TAU + 0.2), rad = (i, s) => R * s * (i % 4 === 2 ? 0.965 : 1), at = (i, s, x) => V3(x, Math.sin(ang(i)) * rad(i, s), Math.cos(ang(i)) * rad(i, s));
  const grid = (cols, rows, f, close) => { const pos = [], idx = [], w = cols; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pos.push(...f(i, j).toArray()); for (let j = 0; j < rows - 1; j++) for (let i = 0; i < (close ? cols : cols - 1); i++) { const a = j * w + i, b = j * w + (i + 1) % cols, c = a + w, d = b + w; idx.push(a, d, b, a, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
  const cols = half ? n + 1 : n, bark = K.smooth(grid(cols, 5, (i, j) => at(i, st[j][1], st[j][0]), !half)); uvAll(bark, (x, y, z, k) => { const i = k % cols, q = i / n; return UV.bark((x + L) / len, half ? q : 1 - Math.abs(2 * q - 1)); }); // mirrored round the log, so there is no seam
  { const c = new Float32Array(cols * 5 * 3); for (let j = 0; j < 5; j++) for (let i = 0; i < cols; i++) { const q = B, k = j === 0 || j === 4 ? 0.9 : 1; c.set(q.map((x) => x * k), (j * cols + i) * 3); } bark.setAttribute('color', new THREE.BufferAttribute(c, 3)); } parts.push(bark);
  for (const e of [0, 4]) { // sawn end: a rounded pale rim, then a slightly domed face with painted rings
    const s = e ? 1 : -1, ring = (k, dx) => Array.from({ length: cols }, (_, i) => at(i, st[e][1] * k, st[e][0] + s * dx)), a = ring(1, 0), b = ring(0.86, 0.013), mid = V3(st[e][0] + s * 0.02, half ? -R * 0.32 : 0, 0), pos = [...a, ...b, mid].flatMap((q) => q.toArray()), idx = [], m = cols * 2; const T = (x, y, z) => (s > 0 ? idx.push(x, z, y) : idx.push(x, y, z));
    for (let i = 0; i < (half ? cols - 1 : cols); i++) { const j = (i + 1) % cols; T(i, j, cols + j); T(i, cols + j, cols + i); T(m, cols + i, cols + j); } if (half) T(m, m - 1, cols);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); K.smooth(g); uvAll(g, (x, y, z) => UV.ring(z / R * 0.95, y / R * 0.95)); K.tint(g, () => [1, 1, 1]); parts.push(g);
    if (half) { const q = [a[0], a[n], b[n], b[0]], h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap((v) => v.toArray()), 3)); h.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); h.computeVertexNormals(); if (h.attributes.normal.getY(0) < 0) { K.flip(h); h.computeVertexNormals(); } uvAll(h, () => UV.ring(0.99, 0.99)); K.tint(h, () => [1.05, 1.05, 1.05]); parts.push(h); } // the worn edge between the split face and the sawn end
  }
  if (half) { const f = grid(3, 5, (i, j) => V3(st[j][0], (i === 1 && j % 4 ? 0.01 : 0), (1 - i) * R * st[j][1])); K.smooth(f); uvAll(f, (x, y, z) => UV.grain(0.03 + 0.94 * (x + L) / len, (z / R + 1) / 2)); K.tint(f, () => [1, 1, 1]); parts.push(f); }
  const g = K.place(K.merge(parts), { r, p }); return K.tint(g, (x, y) => mix(0.74, 1.04, sstep(0, 0.2, y)));
}
function leaf(a, b, up, w) { // a plump folded leaf, closed underneath
  const d = b.clone().sub(a), sd = d.clone().cross(up).normalize(), n = sd.clone().cross(d).normalize(), at = (t, s, h) => a.clone().addScaledVector(d, t).addScaledVector(sd, s * w).addScaledVector(n, h), rim = [[0, 0.12], [0.22, 0.72], [0.52, 1], [0.8, 0.62], [1, 0]], pos = [], f = (...q) => q.forEach((v) => pos.push(...v.toArray()));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const [t, k] = rim[i], [u, m] = rim[i + 1], A = at(t, s * k, 0.018), B = at(u, s * m, i === 3 ? 0 : 0.018), C = at(t, 0, 0), D = at(u, 0, 0), E = at(t, 0, -0.012), F = at(u, 0, i === 3 ? 0 : -0.012); if (s > 0) { f(A, D, C); if (i < 3) f(A, B, D); f(A, E, F); if (i < 3) f(A, F, B); } else { f(A, C, D); if (i < 3) f(A, D, B); f(A, F, E); if (i < 3) f(A, B, F); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex([...Array(pos.length / 3).keys()]); g.computeVertexNormals(); if (V3().fromBufferAttribute(g.attributes.normal, 0).dot(n) < 0) { K.flip(g); g.computeVertexNormals(); }
  { const N = g.attributes.normal, v = V3(); for (let i = 0; i < N.count; i++) { v.fromBufferAttribute(N, i); const up2 = Math.sign(v.dot(n)) || 1, sg = Math.sign(v.dot(sd)) || 1; v.copy(n).multiplyScalar(up2).addScaledVector(sd, sg * 0.35).normalize(); N.setXYZ(i, v.x, v.y, v.z); } } // two clean halves, one fold
  return dye(g, SET.green, (x, y, z, nx, ny, nz) => (nx * n.x + ny * n.y + nz * n.z < 0 ? 0.78 : nx * sd.x + ny * sd.y + nz * sd.z > 0 ? 1.06 : 0.94));
}
let geo = null;
export function woodGeo() {
  if (geo) return geo;
  const logs = K.merge([
    log({ R: 0.135, len: 0.6, p: [0.02, 0.138, 0.115], r: [0.3, 0.05, 0] }),
    log({ R: 0.118, len: 0.52, seg: 12, p: [-0.02, 0.122, -0.128], r: [1.1, -0.06, 0] }),
    log({ R: 0.142, len: 0.5, half: true, p: [-0.01, 0.335, -0.012], r: [0.5, -0.04, 0.03] }),
  ]);
  const pts = [V3(-0.31, 0.25, -0.2), V3(-0.1, 0.27, -0.185), V3(0.12, 0.285, -0.18), V3(0.32, 0.4, -0.15)], branch = K.tube(pts, (v) => 0.034 - 0.008 * v, (v) => 0.034 - 0.008 * v, { seg: 6, rings: 4 });
  const wood = K.merge([logs, K.tint(dye(branch, '#c98a45'), (x, y, z, nx) => (nx < -0.9 ? [1.55, 2.5, 4.6] : 1))]), tip = pts[3].clone().add(V3(-0.01, 0, 0));
  return (geo = K.merge([wood, tie(wood, { x: 0, w: 0.05, at: 0.62, sides: 12 }), leaf(tip, tip.clone().add(V3(0.14, 0.06, 0.05)), V3(-0.3, 1, 0.1).normalize(), 0.055), leaf(tip, tip.clone().add(V3(-0.05, 0.14, 0.02)), V3(-0.5, 0.2, 0.8).normalize(), 0.05)]));
}
export const makeWood = () => pickup('satchel_wood', woodGeo(), [-0.2, 0.41, -0.03]);

function buildSet() { const g = new THREE.Group(), pip = makePip(), a = makeWood(), b = makeStone(); a.position.set(-1.0, 0, 0.42); b.position.set(1.0, 0, 0.42); g.add(pip.root, a, b); Object.assign(g.userData, { pip, a, b }); return g; }
function animSet(g, t, { dt = 1 / 60 } = {}) { const { pip, a, b } = g.userData; pip.pose(t, 'stand', dt); floatIdle(a, t); floatIdle(b, t + TAU / SET.spin); }

export default {
  id: 'satchel_wood', label: 'Wood', family: 'Items', old: 'satchel_wood',
  blurb: 'A stout bundle of two round logs and one split log, with big bark grooves and painted rings on the pale ends. A strip of red scarf cloth ties it up, with a sprouting branch tucked underneath.',
  build: makeWood, anims: ['idle'], animate: floatIdle, hitbox: SENSOR,
  views: [
    { label: 'In the field', build: makeWood, animate: floatIdle, anims: ['idle'], ground: 'grass' },
    { label: 'Dropped', build: () => buildDrop(makeWood), animate: animDrop, anims: ['drop'], ground: 'grass' },
    { label: 'Set', build: buildSet, animate: animSet, anims: ['idle'], ground: 'grass', hitbox: [-1, 1].map((x) => ({ ...SENSOR[0], pos: [x, 0, 0.42] })) },
  ],
  notes: 'The look, size, float, tie and glint shared by all satchel materials are written up in the notes of satchel_stone and coded in satchel_stone.js, which this file imports. In short: '
    + 'every material has the red striped scarf tie, about 0.65 by 0.45 m, two main colours plus one green accent, a 0.18 m float, and one cream glint every 1.9 s in place of the coloured ring. '
    + 'The joint "spin" (rest y 0.18) is the node Collectible looks up; no other node is looked up by name. woodGeo() is the bare bundle for the Satchel Bench. Sensor unchanged: radius 0.55, height 0.9. The count prop does not change the look.',
};
