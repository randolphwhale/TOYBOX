import { Model, TAU, THREE, extrude, lathe, heartPts, starPts, sstep } from '../worldkit.js';
// Second round, plain: a low round pad with its pair's picture, and two hoops of light that rise from it.
import { shine } from './_plain.js';
const TOP = 0.33, LOW = 0.6, HIGH = 1.85, LOOP = 3;
const around = (n, f) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, r = f(a); return [Math.cos(a) * r, Math.sin(a) * r, 0]; });
// big simple pictures, about 0.9 m across
const SIGN = {
  heart: () => heartPts(1, 18), star: () => starPts(0.52, 0.29), clover: () => around(24, (a) => 0.28 + 0.22 * Math.abs(Math.sin(a * 2)) ** 0.6), sun: () => starPts(0.5, 0.36, 9),
  moon: () => { const o = []; for (let i = 0; i <= 12; i++) { const a = 0.75 + i / 12 * (TAU - 1.5); o.push([Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0]); } for (let i = 1; i < 8; i++) { const a = TAU - 1.22 - i / 8 * (TAU - 2.44); o.push([0.23 + Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0]); } return o; },
  diamond: () => [[0, -0.52, 0], [0.4, 0, 0], [0, 0.52, 0], [-0.4, 0, 0]], drop: () => around(20, (a) => { const k = Math.abs(a - Math.PI / 2 - (a > Math.PI * 1.5 ? TAU : 0)); return 0.31 + 0.28 * Math.exp(-k * k * 7); }), flower: () => around(30, (a) => 0.31 + 0.18 * Math.abs(Math.cos(a * 2.5)) ** 0.5),
};
// the game's eight channels
export const CHANNELS = {
  A: [0xf0464f, 'heart'], B: [0x3f86ff, 'star'], C: [0x3fc85c, 'clover'], D: [0xffc824, 'sun'], E: [0x9a63e0, 'moon'], F: [0xff9024, 'diamond'], G: [0x22c4b4, 'drop'], H: [0xff74b4, 'flower'],
};
function build(opts = {}) {
  const ch = CHANNELS[opts.channel] || CHANNELS.A, col = opts.color ?? ch[0], m = new Model(), white = shine(0xfff6e4), paint = shine(col);
  m.add(lathe([[1.08, 0], [1.1, 0.12, 0.06], [0.98, TOP, 0.08], [0.82, TOP, 0.02], [0.8, 0.29]], { seg: 16, fillet: 0.05, steps: 1, cos: 0.2 }), white);
  m.add(lathe([[0.82, 0.29], [0, 0.31]], { seg: 16, fillet: 0 }), paint);
  const disc = m.node('disc', [0, 0.29, 0]);
  m.add(extrude((SIGN[opts.sign] || SIGN[ch[1]])(), 0.08, { bevel: 0.025, round: 0, steps: 1, bseg: 1 }), white, { in: disc, p: [0, 0.02, 0], r: [-Math.PI / 2, 0, 0], ao: false, shadow: false });
  for (const i of [0, 1]) m.add(new THREE.TorusGeometry(0.82, 0.08, 6, 16), shine(new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.3).getHex(), { glow: 0.5 }), { in: m.node('ring' + i, [0, 1, 0]), r: [Math.PI / 2, 0, 0], ao: false, shadow: false });
  const g = m.done({ ao: 0.3 }); pose(g, 0); return g;
}
// k = 0 resting .. 1 whisking somebody away
export function pose(g, t, k = 0) {
  for (const i of [0, 1]) { const r = g.getObjectByName('ring' + i); if (!r) return; const u = (((t / LOOP + i / 2) % 1) + 1) % 1, s = sstep(0, 0.14, u) * (1 - sstep(0.84, 1, u)); r.position.y = LOW + (HIGH - LOW) * u; r.scale.setScalar(Math.max(0.001, s * (1 - 0.25 * u) * (1 + k * 0.15))); }
  const d = g.getObjectByName('disc'); if (d) d.scale.setScalar(1 + Math.sin(t * TAU / LOOP * 2) * 0.05);
}
export default {
  id: 'teleporter', label: 'Teleporter Pad', family: 'Contraptions', size: [2.2, 1.9, 2.2], build, pose,
  animate(g, t) { pose(g, t); },
  variants: [{ label: 'Red heart pair', opts: { channel: 'A' } }, { label: 'Blue star pair', opts: { channel: 'B' } }, { label: 'Green clover pair', opts: { channel: 'C' } }, { label: 'Yellow sun pair', opts: { channel: 'D' } }, { label: 'Purple moon pair', opts: { channel: 'E' } }],
  hitbox: [{ type: 'cylinder', size: [1.08, TOP], pos: [0, 0, 0], note: 'pad, stand on it' }],
  notes: 'A low round pad. Two hoops rise from it one after the other, so it reads as something that lifts you away. Two pads that belong together share a colour and a picture, such as a heart or a star. The hoops are light and Lad passes through them; the old posts are gone, so you can step on from any side.',
};
