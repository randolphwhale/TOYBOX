// Stone, a building material for the satchel: one chunky boulder with broad flat planes and soft edges, and a small one against it.
// The float, sensor, finish and heap that Wood shares live here too; satchel_wood.js imports them. One mesh, one 64 px texture, one draw call.
import * as K from '../kit.js';
const { V3, THREE, sstep, mix, TAU } = K;

// ---------- shared by the materials
export const SET = { float: 0.18, bob: 0.08, spin: 2.2 };
export const SENSOR = [{ type: 'cylinder', size: [0.55, 0.9], sensor: true, note: 'collect sensor, same as the game uses now' }];
export const finish = (map, warm, spec = 0.05) => K.mat('#ffffff', { finish: 'matte', map, vertexColors: true, rim: 0, spec, emissive: warm, glow: 0.12 }); // as on the crate
export const lin = (c) => new THREE.Color(c).toArray();
export function pickup(name, geo, material) { const M = new K.Model(name); M.joint('spin', null, [0, SET.float, 0]); M.add(geo, material, 'spin', { name: name + '_body' }); return M.root; }
export function floatIdle(g, t) { const J = g.userData.model.rest(); J.spin.position.y = SET.float + Math.sin(t * 2.6) * SET.bob; J.spin.rotation.y = t * SET.spin; }
// three lying together on the ground: seats are [x, y, z, turn about y, tilt x, tilt z]
export function heap(make, seats) { const g = new THREE.Group(); for (const [x, y, z, ry, rx = 0, rz = 0] of seats) { const m = make(); m.userData.J.spin.position.y = 0; m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); } return g; }

// ---------- the stone: flat planes [nx, ny, nz, distance], with every edge and corner rolled over at radius r in `seg` steps
function boulder({ planes, r, seg = 2 }) {
  const F = planes.map(([x, y, z, d]) => ({ n: V3(x, y, z).normalize(), d: d - r, v: [] })), P = [], N = [], T = [], q = V3();
  const tri = (a, b, c) => { const m = V3().add(a.n).add(b.n).add(c.n), l = q.copy(b.p).sub(a.p).cross(V3().copy(c.p).sub(a.p)).dot(m) > 0 ? [a, b, c] : [a, c, b]; for (const o of l) { P.push(...o.p.toArray()); N.push(...o.n.toArray()); T.push(...(o.t || [0.01, 0.01])); } };
  const roll = (v, ...w) => { const n = V3(); for (const [m, k] of w) n.addScaledVector(m, k); n.normalize(); return { p: v.clone().addScaledVector(n, r), n }; };
  for (let a = 0; a < F.length; a++) for (let b = a + 1; b < F.length; b++) for (let c = b + 1; c < F.length; c++) {
    const [A, B, C] = [F[a], F[b], F[c]], bc = B.n.clone().cross(C.n), det = A.n.dot(bc); if (Math.abs(det) < 1e-4) continue;
    const v = bc.multiplyScalar(A.d).addScaledVector(C.n.clone().cross(A.n), B.d).addScaledVector(A.n.clone().cross(B.n), C.d).divideScalar(det);
    if (F.some((f) => f.n.dot(v) > f.d + 1e-6)) continue;
    for (const f of [A, B, C]) f.v.push({ v, on: [a, b, c] });
    const at = (i, j) => roll(v, [A.n, (seg - i - j) / seg], [B.n, i / seg], [C.n, j / seg]); // the rounded corner
    for (let i = 0; i < seg; i++) for (let j = 0; j < seg - i; j++) { tri(at(i, j), at(i + 1, j), at(i, j + 1)); if (i + j < seg - 1) tri(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)); }
  }
  F.forEach((f, a) => {
    const c = V3(); f.v.forEach((o) => c.addScaledVector(o.v, 1 / f.v.length)); const X = (Math.abs(f.n.y) > 0.8 ? V3(1, 0, 0) : V3(0, 1, 0).cross(f.n)).projectOnPlane(f.n).normalize(), Y = f.n.clone().cross(X), xy = (v) => { q.copy(v).sub(c); return [q.dot(X), q.dot(Y)]; };
    f.v.sort((s, t) => { const [x, y] = xy(s.v), [z, w] = xy(t.v); return Math.atan2(y, x) - Math.atan2(w, z); });
    const R = Math.max(...f.v.map((o) => Math.hypot(...xy(o.v)))), k = f.v.map((o) => { const [x, y] = xy(o.v); return { p: o.v.clone().addScaledVector(f.n, r), n: f.n, t: [0.5 + x / R * 0.49, 0.5 + y / R * 0.49] }; });
    for (let i = 1; i < k.length - 1; i++) tri(k[0], k[i], k[i + 1]);
    f.v.forEach((o, i) => { const e = f.v[(i + 1) % f.v.length], b = o.on.find((m) => m !== a && e.on.includes(m)); if (!(b > a)) return; const at = (v, j) => roll(v, [f.n, 1 - j / seg], [F[b].n, j / seg]); for (let j = 0; j < seg; j++) { const s = [at(o.v, j), at(e.v, j), at(e.v, j + 1), at(o.v, j + 1)]; tri(s[0], s[1], s[2]); tri(s[0], s[2], s[3]); } }); // the rounded edge
  });
  const g = new THREE.BufferGeometry(), A = THREE.Float32BufferAttribute; g.setAttribute('position', new A(P, 3)); g.setAttribute('normal', new A(N, 3)); g.setAttribute('uv', new A(T, 2)); return K.weld(g);
}
// every flat plane wears this picture: a few broad strokes that fade out before its edge
const paintStone = (g) => {
  g.fillStyle = '#eeecea'; g.fillRect(0, 0, 64, 64);
  for (const [x, y, l, w, c, a] of [[27, 22, 20, 8, '#ffffff', 0.9], [40, 43, 15, 5.5, '#ffffff', 0.7]]) for (let k = 6; k > 0; k--) K.oval(g, x, y, l * (0.4 + k / 10), w * k / 6, K.hex(c, a / 6), -0.45);
};
const LOW = lin('#7f7d80'), MID = lin('#aeaba8'), TOP = lin('#d9d5cc');
const shade = (g, h) => K.tint(g, (x, y, z, nx, ny) => { const a = sstep(-0.1, 0.62, y / h * 0.75 + ny * 0.12), b = sstep(0.35, 1, ny) * sstep(0.3, 0.9, y / h); return [0, 1, 2].map((i) => mix(mix(LOW[i], MID[i], a), TOP[i], b)); });
let GEO = null, MAT = null;
export function stoneGeo() {
  if (GEO) return GEO;
  const side = (deg, up, d) => [Math.sin(deg * TAU / 360), up, Math.cos(deg * TAU / 360), d];
  const big = boulder({ r: 0.075, seg: 2, planes: [[-0.16, 1, 0.1, 0.225], [0, -1, 0, 0.2], side(22, 0.22, 0.225), side(98, 0.3, 0.26), side(165, 0.2, 0.22), side(232, 0.24, 0.26), side(300, 0.16, 0.262)] });
  const small = boulder({ r: 0.05, seg: 2, planes: [[0.2, 1, 0.12, 0.112], [0, -1, 0, 0.1], side(50, 0.25, 0.125), side(140, 0.2, 0.125), side(215, 0.2, 0.125), side(320, 0.25, 0.125)] });
  return (GEO = K.merge([K.place(shade(K.place(big, { p: [0, 0.2, 0] }), 0.44), { p: [-0.06, 0, -0.04] }), K.place(shade(K.place(small, { p: [0, 0.1, 0] }), 0.24), { p: [0.21, 0, 0.17] })]));
}
export const makeStone = () => pickup('satchel_stone', stoneGeo(), MAT ??= finish(K.paint(64, 64, paintStone), '#ffe8d4'));

export default {
  id: 'satchel_stone', label: 'Stone', family: 'Items', old: 'satchel_stone',
  blurb: 'A chunky, warm grey boulder with broad flat planes and soft edges, and a small stone beside it.',
  build: makeStone, anims: ['idle'], animate: floatIdle, hitbox: SENSOR,
  views: [
    { label: 'In the field', build: makeStone, animate: floatIdle, anims: ['idle'], ground: 'grass' },
    { label: 'A heap of three', build: () => heap(makeStone, [[-0.25, -0.01, -0.05, 4.4], [0.27, -0.01, 0.02, 0.5], [0.02, 0.405, -0.04, 1.2]]), animate() {}, anims: ['idle'], ground: 'grass' },
  ],
  notes: 'Collectible looks up the joint "spin" (rest y 0.18). The mesh is satchel_stone_body. stoneGeo() is the bare shape, bottom at 0, for the Satchel Bench. '
    + 'Bob 0.08 m, spin 2.2 rad/s and sensor (radius 0.55, height 0.9) as before; no ring. The count prop does not change the look. Wood shares the code for the float, sensor, finish and heap.',
};
