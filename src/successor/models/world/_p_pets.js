import { THREE, V2, extrude, roundPath, mergeGeos, TAU } from '../worldkit.js';
// Second round, shared by the pet pieces: the colours of the pet types and of the ground looks, and one fat paw print lying flat (toes towards -Z).
export const TYPE = { bloom: 0x5fd24a, ember: 0xff7a2a, brine: 0x3f9bf0, spark: 0xffd23c, frost: 0x86dcff, gale: 0x7fdccb, sand: 0xf0bf6a, gear: 0xa9b4cf, gloam: 0x8a62d8, primal: 0xd0703c, grit: 0xf0464f, sugar: 0xff8fc8, paper: 0xf6e6bd, titan: 0xb59a80, trick: 0xc860ff, astral: 0x5a6aff };
const PAD = [[-0.36, -0.42, 0.14], [0, -0.34, 0.1], [0.36, -0.42, 0.14], [0.34, -0.08, 0.16], [0, 0.14, 0.2], [-0.34, -0.08, 0.16]], TOES = [[-0.46, 0.14, 0.4], [-0.17, 0.36, 0.12], [0.17, 0.36, -0.12], [0.46, 0.14, -0.4]];
const toe = ([x, y, a], n) => Array.from({ length: n }, (_, i) => { const q = i / n * TAU, u = Math.cos(q) * 0.12, v = Math.sin(q) * 0.17; return [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), 0]; });
// painted paw, k = size: about 1.15 k wide
export function pawFlat(k = 1, n = 10) {
  const flat = (o, r) => new THREE.ShapeGeometry(new THREE.Shape(roundPath(o.map((p) => [p[0] * k, p[1] * k, (p[2] || 0) * k]), r, 3).map(([x, y]) => V2(x, y))));
  return mergeGeos([flat(PAD, 0), ...TOES.map((t) => flat(toe(t, n), 0))]).rotateX(-Math.PI / 2);
}
// lying slab from an outline seen from above; its top is at y = h
export const slab = (outline, h, o = {}) => extrude(outline, h, { bevel: 0.08, bseg: 1, steps: 4, ...o }).rotateX(-Math.PI / 2).translate(0, h / 2, 0);
