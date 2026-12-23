import { extrude, smooth, roundPath, THREE, clamp, spread, sstep, tube, V3, TAU } from '../worldkit.js';
// Shared by the Travel Zone and the Signal Portal: one plump arch with round shoulders, the slow spiral and the veil behind it.
import { shine, WHITE } from './_plain.js';
const spiral = (R) => tube(Array.from({ length: 27 }, (_, i) => { const v = i / 26, a = v * 1.7 * TAU, r = R * (0.16 + 0.84 * v); return V3(Math.cos(a) * r, Math.sin(a) * r, 0); }), (v) => 0.07 + 0.08 * Math.sin(v * Math.PI), 0.05, { seg: 4, rings: 26, caps: false, up: V3(0, 0, 1) });
export const FACE = 0.4, DEEP = 0.6; // width of the frame seen from the front, and its depth
export const archPlan = ([w, h]) => { const r = clamp(Math.min(w * 0.36, h * 0.4), 0.5, 1.4); return { w, h, r, iw: w - 2 * FACE, ih: h - FACE, ir: r - FACE * 0.7 }; };
const dome = (hw, top, r, y0 = 0) => [[-hw, y0, 0], [hw, y0, 0], [hw, top - 0.12, r], [0, top + 0.12, hw * 0.7], [-hw, top - 0.12, r]];
export const opening = (P, e = 0) => dome(P.iw / 2 + e, P.ih - 0.12 + e, P.ir);
export function arch(m, P, color) {
  const inn = opening(P), hw = P.w / 2, out = dome(hw, P.h - 0.12, P.r), steps = 4;
  // one outline: down the outside, in under the foot, and back over the opening
  const g = extrude([...out.slice(1), out[0], inn[0], ...inn.slice(2).reverse(), inn[1]], DEEP, { bevel: 0.12, bseg: 2, steps, round: 0 });
  m.add(smooth(g, 0.5), shine(color), { shade: (x, y) => 0.84 + 0.16 * sstep(0, 1.2, y) });
}
export function swirl(m, parent, P, veil, line = WHITE) { // nodes swirl0.. turn about z; an odd number, two would look like eyes
  const s = new THREE.Shape(roundPath(opening(P, 0.1), 0, 4).map(([x, y]) => new THREE.Vector2(x, y))); m.add(new THREE.ShapeGeometry(s), shine(veil, { opacity: 0.72, side: THREE.DoubleSide, glow: 0.5 }), { in: parent, ao: false, shadow: false });
  const R = Math.min(P.iw, P.ih) / 2 - 0.22, n = Math.max(1, Math.round(P.iw / (2 * R + 0.8) / 2 - 0.6) * 2 + 1);
  for (const { i, x } of spread(P.iw, P.iw / n)) m.add(spiral(R), shine(line), { in: m.node('swirl' + i, [x, P.ih / 2, 0], parent), ao: false, shadow: false });
}
export const spin = (group, t) => { for (let i = 0; i < 9; i++) { const s = group.getObjectByName('swirl' + i); if (!s) return; s.rotation.z = -t * Math.PI * 2 / 6; } };
export const archHit = (P) => [...[-1, 1].map((s) => ({ type: 'box', size: [FACE, P.h - P.r * 0.5, DEEP], pos: [s * (P.w / 2 - FACE / 2), 0, 0], note: 'side of the arch' })), { type: 'box', size: [P.w - P.r, FACE, DEEP], pos: [0, P.ih, 0], note: 'top of the arch, stand on it' }];
