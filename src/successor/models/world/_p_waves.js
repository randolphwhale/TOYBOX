import { THREE, TAU, extrude, starPts, heartPts, roundPath, mergeGeos } from '../worldkit.js';
import { shine } from './_plain.js';
// Shared by the wave pieces, the Mutator Dice and the sticker pieces: one white toy paint coloured per part, and one set of plump flat symbols.
export const toy = () => shine(0xffffff, { glow: 0 }); // give every part a tone; still parts share one draw call
const flip = (P) => P.map(([x, y, r]) => [-x, y, r]).reverse();
const moon = () => { const o = []; for (let i = 0; i <= 7; i++) { const a = -2.25 + i / 7 * 4.5; o.push([-Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0]); } for (let i = 1; i < 7; i++) { const a = 2.0 - i / 7 * 4.0; o.push([0.17 - Math.cos(a) * 0.32, Math.sin(a) * 0.37, 0]); } return o.map(([x, y, r]) => [x + 0.1, y, r]).reverse(); };
// Outlines about 1 x 1, centred, counter-clockwise.
export const MARK = {
  star: () => starPts(0.54, 0.3).map(([x, y]) => [x, y - 0.03, 0]),
  heart: () => heartPts(0.98, 14),
  bolt: () => [[-0.12, -0.52, 0.02], [0.34, 0.12, 0.04], [0.09, 0.12, 0.02], [0.22, 0.5, 0.04], [-0.17, 0.5, 0.04], [-0.33, -0.1, 0.04], [-0.05, -0.1, 0.02]],
  moon,
  up: () => [[-0.17, -0.48, 0.04], [0.17, -0.48, 0.04], [0.17, 0, 0], [0.46, 0, 0.05], [0, 0.5, 0.05], [-0.46, 0, 0.05], [-0.17, 0, 0]],
  flower: () => Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU, r = 0.3 + 0.21 * Math.abs(Math.cos(a * 2.5)) ** 0.8; return [Math.sin(-a) * r, Math.cos(a) * r, 0]; }),
  drop: () => [[0, 0.54, 0.04], ...Array.from({ length: 11 }, (_, i) => { const a = 2.75 + i / 10 * 3.93; return [Math.cos(a) * 0.36, -0.14 + Math.sin(a) * 0.36, 0]; })],
  tick: () => [[-0.5, 0.02], [-0.12, -0.36], [0.5, 0.26], [0.33, 0.43], [-0.12, -0.02], [-0.33, 0.19]].map(([x, y]) => [x, y, 0.03]),
  right: () => [[0.07, -0.36, 0.05], [0.5, 0, 0.05], [0.07, 0.36, 0.05]],
  left: () => flip([[0.07, -0.36, 0.05], [0.5, 0, 0.05], [0.07, 0.36, 0.05]]),
};
// The upper half of a flat symbol: z = 0 lies on the surface behind it, `h` is how far it stands out. The hidden back is left away.
export function half(outline, h = 0.05, k = 1, bevel = 0.03) {
  const g = extrude(outline.map(([x, y, r]) => [x * k, y * k, (r || 0) * k]), h * 2, { bevel: Math.min(bevel, h * 0.9), round: 0, steps: 1, bseg: 1 }), P = g.attributes.position, keep = [];
  for (let i = 0; i < P.count; i += 3) if (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2) > -1e-4) keep.push(i, i + 1, i + 2);
  const o = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) { const s = a.itemSize, q = new Float32Array(keep.length * s); keep.forEach((v, i) => { for (let j = 0; j < s; j++) q[i * s + j] = a.array[v * s + j]; }); o.setAttribute(n, new THREE.BufferAttribute(q, s)); }
  return o;
}
// One flat face of a symbol, facing +Z, its edge moved out by `grow`.
export function face(outline, k = 1, grow = 0) {
  const P = roundPath(outline, 0, 1).map(([x, y]) => [x * k, y * k]), N = P.length, e = (a, b) => { const x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  return new THREE.ShapeGeometry(new THREE.Shape(P.map((p, i) => { const a = e(P[(i + N - 1) % N], p), b = e(p, P[(i + 1) % N]), x = a[0] + b[0], y = a[1] + b[1], q = grow * 2 / Math.max(1.4, x * x + y * y); return new THREE.Vector2(p[0] + x * q, p[1] + y * q); })));
}
// A sticker: a flat bright symbol with a white edge.
export function sticker(outline, color, k = 1) {
  const paint = (g, c) => { const t = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) t.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  return mergeGeos([paint(face(outline, k, 0.045), 0xffffff), paint(face(outline, k).translate(0, 0, 0.012), color)]);
}
