// Shared by the Gravity Dial and the Gravity Compass: one rule, the FAT PINK ARROW points the way you will fall.
import { TAU, lathe, clamp } from '../worldkit.js';
import { shine } from './_plain.js';
export const PINK = 0xff4a94, pink = () => shine(PINK, { glow: 0.3 });
// round and plump, along +Y, so it reads as an arrow from every side
export const arrow = (k = 1) => lathe([[0, -0.5], [0.19, -0.5, 0.06], [0.17, -0.02, 0], [0.38, -0.05, 0.07], [0.05, 0.5, 0.05], [0, 0.52]].map(([x, y, f]) => [x * k, y * k, f && f * k]), { seg: 10, fillet: 0.04, steps: 1, cos: 0.4 });
const DIRS = { down: [0, Math.PI], up: [0, 0], left: [0, Math.PI / 2], right: [0, -Math.PI / 2], front: [Math.PI / 2, 0], back: [-Math.PI / 2, 0] };
export const aim = (node, dir, sway = 0) => { const [x, z] = DIRS[dir] || DIRS.down; node.rotation.set(x + (x ? sway : 0), 0, z + (x ? 0 : sway)); };
// a heavy toy swing: 0 to 1 with an overshoot that settles
export const swing = (u) => (u <= 0 ? 0 : 1 - Math.exp(-4 * u) * Math.cos(2.1 * Math.PI * u) * (1 - clamp((u - 0.85) / 0.6)));
export const hoop = (R, n = 14) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * R, Math.sin(i / n * TAU) * R, 0]);
