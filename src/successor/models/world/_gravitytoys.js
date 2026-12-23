// Shared by the Gravity Dial, Orbit Relay and Gravity Compass: porcelain and violet enamel, soft yellow stars, and one rule the
// player learns once: THE FAT PINK ARROW POINTS THE WAY YOU WILL FALL. Enamel is one white material tinted per vertex (tone),
// so a node costs a single draw call however many colours it has.
import { M, skinGrid, V3, TAU, THREE, starPts, roundPath, smooth, metreUV, mix, clamp, paint, softBlobs } from '../worldkit.js';

export const T = { porcelain: 0xfffaf2, shade: 0xe6dcf6, violet: 0x6022c4, deep: 0x4a2396, lilac: 0xc3a6ff, star: 0xffe040, pink: 0xff6fae, mint: 0x7df5d0 };
// almost flat glaze with soft cloudy pooling, 1 m tile, so it closes round any whole-metre girth
const glaze = () => paint('gravity_glaze', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fbfafc'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 3, 12, 22, 48, ['#a79cc8', '#ffffff'], 0.12); });
export const GOLD = { tone: T.star, shade: 1.3 }; // yellow parts, lifted so they never go khaki in the shade
export const enamel = () => M(0xffffff, { tex: glaze(), kind: 'gloss', glow: 0.05, emissive: 0xe8dcff, reflect: 0.05 });
export const pink = () => M(0xff4a94, { kind: 'gloss', glow: 0.42, emissive: 0xff2f86 });
export const mint = () => M(0x62f2c4, { kind: 'gloss', glow: 0.5, emissive: 0x2fdca6 });

// Square-section turned shape: like lathe(), but every ring is a rounded square. profile = [half width, y, fillet?] bottom to top.
export function block(profile, { seg = 16, steps = 2, sq = 6, fillet = 0.04, cos = 0.72 } = {}) {
  const P = roundPath(profile, fillet, steps, false), n = P.length - 1;
  const g = skinGrid(seg, n, (u, v) => { const [w, y] = P[Math.round(v * n)], a = u * TAU + Math.PI / 4, x = Math.sin(a), z = Math.cos(a), r = w / Math.pow(Math.abs(x) ** sq + Math.abs(z) ** sq, 1 / sq); return V3(x * r, y, z * r); });
  return smooth(g.toNonIndexed(), cos);
}
// Fat toy-block arrow along +Y, from y0 to y1: a square shaft and a four-sided head, so it is a plain arrow sign from the front,
// the side, above and below. `at` = height of the back of the head.
export const arrow = (y0 = -0.5, y1 = 0.5, { head = 0.36, shaft = 0.14, at = 0 } = {}) => block([[0, y0, 0], [shaft, y0, 0.05], [shaft, at + 0.04, 0], [shaft, at, 0], [head, at, 0.07], [head * 0.9, at + 0.12, 0.05], [0.06, y1, 0.06], [0, y1, 0]]);
// Puffy star lying in XY, back flat on z = 0, domed to z = h.
export function star(R, h = R * 0.4, ratio = 0.56) {
  const o = roundPath(starPts(R, R * ratio).map((p, i) => [...p, R * (i % 2 ? 0.1 : 0.22)]), 0, 1), n = o.length, prof = [[1, 0], [0.88, 0.62]], pos = [];
  const at = (k, i) => [o[i % n][0] * prof[k][0], o[i % n][1] * prof[k][0], prof[k][1] * h];
  for (let i = 0; i < n; i++) { for (let k = 0; k < 1; k++) { const a = at(k, i), b = at(k, i + 1), c = at(k + 1, i), d = at(k + 1, i + 1); pos.push(...a, ...b, ...d, ...a, ...d, ...c); } pos.push(...at(1, i), ...at(1, i + 1), 0, 0, h); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, 0.1);
}
// Points of a circle or an arc in the XY plane, for tube().
export const hoop = (R, n = 16, a0 = 0, a1 = TAU) => Array.from({ length: a1 - a0 >= TAU ? n : n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.cos(a) * R, Math.sin(a) * R, 0]; });

// Directions as turns of a node whose +Y is the arrow. The turn is about Z for the four ways on the page, about X for front and back.
export const DIRS = { down: [0, 0, Math.PI], up: [0, 0, 0], left: [0, 0, Math.PI / 2], right: [0, 0, -Math.PI / 2], front: [Math.PI / 2, 0, 0], back: [-Math.PI / 2, 0, 0] };
export const NAMES = [['down', 'Down'], ['up', 'Up'], ['left', 'Left'], ['right', 'Right'], ['front', 'Front'], ['back', 'Back']];
export const aim = (node, dir, sway = 0) => { const [x, , z] = DIRS[dir] || DIRS.down; node.rotation.set(x + (x ? sway : 0), 0, z + (x ? 0 : sway)); };
// A heavy toy swing: 0 -> 1 with an overshoot that settles.
export const swing = (u, damp = 5, f = 2.1) => (u <= 0 ? 0 : 1 - Math.exp(-damp * u) * Math.cos(f * Math.PI * u) * (1 - clamp((u - 0.85) / 0.6)));
export { V3, mix, clamp };
