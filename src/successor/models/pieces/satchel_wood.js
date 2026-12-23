// Wood, a building material for the satchel: two short, fat logs with pale cut ends. One mesh, one 128 px painted texture, one draw call.
// The float, sensor, finish and heap are shared with Stone and live in satchel_stone.js.
import * as K from '../kit.js';
import { SENSOR, finish, pickup, floatIdle, heap } from './satchel_stone.js';
const { V3, THREE, mix, sstep, TAU } = K;
const BARK = '#a0673a', DARK = '#6b3a1c', LIGHT = '#d39a60', PALE = '#f0cf98', RING = '#c58c4e';
const ROWS = 80, END = [24, 105, 21]; // texture: bark on rows 0 to 80 (x along the log, y once round it), cut end in a circle below

function paintWood(g) {
  g.fillStyle = PALE; g.fillRect(0, 0, 128, 128);
  g.save(); g.beginPath(); g.rect(0, 0, 128, ROWS); g.clip(); g.fillStyle = BARK; g.fillRect(0, 0, 128, ROWS);
  // broad strokes along the log, soft edged, pointed at both ends, repeated a turn away so the bark has no seam
  for (const [x, y, l, w, c, a, b] of [[46, 7, 78, 7, DARK, 0.4, 1.5], [88, 20, 66, 6, LIGHT, 0.55, -1], [40, 31, 62, 6, DARK, 0.34, -1.5], [84, 42, 74, 7, DARK, 0.36, 1], [38, 52, 60, 6, LIGHT, 0.5, 1], [80, 64, 72, 7, DARK, 0.36, -1], [34, 73, 46, 5, LIGHT, 0.4, 1]])
    for (const o of [-ROWS, 0, ROWS]) for (let k = 4; k > 0; k--) { const h = w * k / 4, m = l / 2 * (0.8 + k / 20); K.poly(g, [[x - m, y + o], [x, y + o + b * 2 + h, x + m, y + o], [x, y + o + b * 2 - h, x - m, y + o]], K.hex(c, a / 4)); }
  g.restore();
  const [cx, cy, r] = END; // two soft rings round a small heart
  for (const q of [0.68, 0.36]) for (const [w, a] of [[4, 0.25], [2.6, 0.35], [1.4, 0.4]]) { g.strokeStyle = K.hex(RING, a); g.lineWidth = w; g.beginPath(); g.arc(cx, cy, r * q, 0, TAU); g.stroke(); }
}
// a log along X: the bark rolls over the end and stops at the pale cut
function log({ R, len, seg = 14 }) {
  const L = len / 2, P = [], N = [], T = [], C = [], I = [], put = (x, y, z, n, u, v, c = 1) => { P.push(x, y, z); N.push(n.x, n.y, n.z); T.push(u / 128, 1 - v / 128); C.push(c, c, c); };
  const row = [[-L, 0.85, -0.75, 0.9], [-L + 0.03, 1, -0.3, 1], [L - 0.03, 1, 0.3, 1], [L, 0.85, 0.75, 0.9]], w = seg + 1;
  for (const [x, k, lean, c] of row) for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, y = Math.cos(a), z = Math.sin(a); put(x, y * R * k, z * R * k, V3(lean, y, z).normalize(), 64 + x / L * 62, i / seg * (ROWS - 1) + 0.5, c); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; I.push(a, b, c, b, d, c); }
  for (const s of [-1, 1]) { const o = P.length / 3; for (let i = 0; i < seg; i++) { const a = i / seg * TAU, y = Math.cos(a), z = Math.sin(a); put(s * L, y * R * 0.85, z * R * 0.85, V3(s, y * 0.12, z * 0.12).normalize(), END[0] + z * END[2], END[1] - y * END[2]); } for (let i = 1; i < seg - 1; i++) I.push(...(s > 0 ? [o, o + i, o + i + 1] : [o, o + i + 1, o + i])); }
  const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setAttribute('color', new F(C, 3)); g.setIndex(I); return g;
}
let GEO = null, MAT = null;
export function woodGeo() {
  if (GEO) return GEO;
  const R = 0.15, len = 0.58, g = K.merge([K.place(log({ R, len }), { p: [-0.03, R, R * 0.965], r: [0.4, 0, 0] }), K.place(log({ R, len }), { p: [0.03, R, -R * 0.965], r: [2.6, 0, 0] })]);
  return (GEO = K.tint(g, (x, y) => { const k = mix(0.86, 1, sstep(0, 0.2, y)); return [k, k * mix(0.9, 1, k), k * mix(0.8, 1, k)]; }));
}
const flat = () => pickup('satchel_wood', woodGeo(), MAT ??= finish(K.paint(128, 128, paintWood), '#ffa060', 0.015));
export function makeWood() { const g = flat(), m = g.userData.J.spin.children[0]; m.rotation.set(0.4, 0.75, 0.14, 'YZX'); m.position.y = 0.14; return g; } // afloat it leans, so the ends and both logs show

export default {
  id: 'satchel_wood', label: 'Wood', family: 'Items', old: 'satchel_wood',
  blurb: 'Two short, fat logs side by side, with warm brown bark and pale ringed ends.',
  build: makeWood, anims: ['idle'], animate: floatIdle, hitbox: SENSOR,
  views: [
    { label: 'In the field', build: makeWood, animate: floatIdle, anims: ['idle'], ground: 'grass' },
    { label: 'A heap of three', build: () => heap(flat, [[0, -0.015, 0.292, 0], [0.02, -0.015, -0.292, Math.PI], [0, 0.243, 0, 0]]), animate() {}, anims: ['idle'], ground: 'grass' },
  ],
  notes: 'Collectible looks up the joint "spin" (rest y 0.18). The mesh is satchel_wood_body. woodGeo() is the bare shape, bottom at 0, for the Satchel Bench. '
    + 'Bob 0.08 m, spin 2.2 rad/s and sensor (radius 0.55, height 0.9) as before; no ring. The count prop does not change the look. The float, sensor, finish and heap come from satchel_stone.js.',
};
