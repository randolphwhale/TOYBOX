// Second round, shared by the gravity toys: one fat round arrow that reads as an arrow from every side, and how a pointer turns.
import { lathe, clamp } from '../worldkit.js';
export const PINK = 0xff5c93, TEAL = 0x18bfae;
// Along +Y from y0 to y1. neck = where the head begins.
export const arrow = (y0, y1, neck, { shaft = 0.13, head = 0.36 } = {}) => lathe([[0, y0], [shaft * 1.25, y0], [shaft * 0.9, neck, 0], [head * 0.8, neck, 0], [head, neck + 0.05], [0.07, y1], [0, y1]], { seg: 12, fillet: 0.06, steps: 1, cos: 0.2 });
// The game may set the needle's quaternion instead: its +Y is the way you will fall.
const DIRS = { down: [0, 0, Math.PI], up: [0, 0, 0], left: [0, 0, Math.PI / 2], right: [0, 0, -Math.PI / 2], front: [Math.PI / 2, 0, 0], back: [-Math.PI / 2, 0, 0] };
export const aim = (node, dir) => node.rotation.set(...(DIRS[dir] || DIRS.down));
// 0 to 1 with an overshoot that settles.
export const swing = (u, damp = 4, f = 2.1) => (u <= 0 ? 0 : 1 - Math.exp(-damp * u) * Math.cos(f * Math.PI * u) * (1 - clamp((u - 0.85) / 0.6)));
