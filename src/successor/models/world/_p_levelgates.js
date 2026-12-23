import { THREE, M, V3, TAU, extrude, tube } from '../worldkit.js';
// Shared by the level doors and gates: the slow spiral that means "this leads somewhere else", and the padlock of the approved Locked Door.
import { gold, steel } from './_plain.js';
// one fat flat spiral ribbon, facing +Z, centred on the origin
export const spiral = (R = 0.8, turns = 1.6) => tube(Array.from({ length: 19 }, (_, i) => { const v = i / 18, a = v * turns * TAU, r = 0.15 + (R - 0.15) * v; return V3(Math.cos(a) * r, Math.sin(a) * r, 0); }), (v) => 0.07 + 0.06 * Math.sin(v * Math.PI), 0.035, { seg: 4, rings: 18, caps: false, up: V3(0, 0, 1) });
export function padlock(m, node, k = 1) {
  const o = (p) => ({ in: node, p: p.map((q) => q * k), s: k, ao: false }), key = new THREE.Shape();
  m.add(extrude([[-0.4, -0.74, 0.22], [0.4, -0.74, 0.22], [0.47, 0, 0.18], [-0.47, 0, 0.18]], 0.32, { bevel: 0.09, bseg: 1, steps: 2 }), gold(), o([0, 0, 0.13]));
  m.add(tube([[-0.25, -0.1, 0], [-0.25, 0.18, 0], [0, 0.42, 0], [0.25, 0.18, 0], [0.25, -0.1, 0]], 0.085, 0.085, { seg: 5, rings: 7, caps: false, up: V3(0, 0, 1) }), steel(), o([0, 0, 0.13]));
  key.moveTo(-0.13, -0.27); key.lineTo(-0.055, 0); key.absarc(0, 0.09, 0.13, -2, -1.14, true); key.lineTo(0.13, -0.27);
  m.add(new THREE.ShapeGeometry(key, 5), M(0x4a3b52), { ...o([0, -0.36, 0.296]), shadow: false });
}
