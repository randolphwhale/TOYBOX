// Raised flat shapes for the pal battle pieces (bt_arena, bt_starter): felt patches, ovals and the paw mark. Cheap: about 3 to 7 triangles per outline point.
import { THREE, V2, TAU, roundPath, smooth, metreUV } from '../worldkit.js';

// flat appliques, cut from felt: outline [x, y] seen from above with y towards the back of the pad (-z)
// Only the top and a sloping edge are built (nobody sees the underside). plump = how far the rounded shoulder comes in.
export function felt(pts, h = 0.03, { round = 0.05, plump = 0 } = {}) {
  let o = (round ? roundPath(pts, round, 2) : pts).map((p) => V2(p[0], p[1])); if (THREE.ShapeUtils.area(o) < 0) o.reverse();
  const n = o.length, N = o.map((p, i) => { const a = o[(i - 1 + n) % n], b = o[(i + 1) % n], d = V2(b.y - a.y, a.x - b.x); return d.normalize(); });
  const L = (k, y) => o.map((p, i) => [p.x + N[i].x * k, y, -p.y - N[i].y * k]), R = plump ? [L(0.012, -h / 2), L(0, h * 0.12), L(-plump * 0.45, h * 0.42), L(-plump, h / 2)] : [L(0.014, -h / 2), L(-0.012, h / 2)], pos = [], top = R[R.length - 1];
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; pos.push(...R[j][i], ...R[j][k], ...R[j + 1][k], ...R[j][i], ...R[j + 1][k], ...R[j + 1][i]); }
  for (const f of THREE.ShapeUtils.triangulateShape(top.map((q) => V2(q[0], -q[2])), [])) for (const i of f) pos.push(...top[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, plump ? 0.45 : 0.75);
}
export const oval = (rx, ry, cx, cy, tilt = 0, n = 16) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry; return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt), 0]; });
export function paw(s) { // one fat three-lobed pad and four toes
  const pad = Array.from({ length: 26 }, (_, i) => { const a = i / 26 * TAU - Math.PI / 2, r = 0.5 + 0.055 * Math.cos(a * 3 - Math.PI / 2 * 3) + 0.035 * Math.sin(-a); return [Math.cos(a) * r * 1.12 * s, (Math.sin(a) * r * 0.86 - 0.27) * s, 0]; });
  return [pad, oval(0.165 * s, 0.225 * s, -0.63 * s, 0.17 * s, 0.42), oval(0.18 * s, 0.25 * s, -0.235 * s, 0.5 * s, 0.13), oval(0.18 * s, 0.25 * s, 0.235 * s, 0.5 * s, -0.13), oval(0.165 * s, 0.225 * s, 0.63 * s, 0.17 * s, -0.42)];
}
// The same patch standing up, facing +Z (outline y stays up).
export const badge = (pts, h, o) => felt(pts, h, o).rotateX(Math.PI / 2);
// Every k-th point: small paws need no more
export const thin = (o, k = 2) => o.filter((_, i) => i % k === 0);
