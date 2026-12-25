import { Model, V3, TAU, sstep, lathe, tube, extrude, warp } from '../worldkit.js';
// Second round, plain: a plump monster den. A round mound with two horns and one wide doorway; a board shutter rolls up when a wave comes.
// Moving nodes: 'den' (swells and squashes), 'gate' (the shutter, slides up behind the lip: scale.y 1 = shut).
import { shine, boardMat, YELLOW } from './_plain.js';
const FACE = 1.08, HW = 0.86, TOP = 1.72, MOUND = 0xf0563c, CALM = 0x4fb4f2, CYC = 4;
// the doorway is a true round-headed arch; e = metres outside the opening
const arc = (e, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [Math.cos(a) * (HW + e), TOP - HW + Math.sin(a) * (HW + e), 0]; });
const door = (e) => [[-HW - e, 0, 0], [HW + e, 0, 0], ...arc(e)];
function pose(g, t, opts = {}) {
  const c = (((t / CYC) % 1) + 1) % 1, st = opts.state || 'waiting', open = st === 'open' ? 1 : st === 'wave' ? sstep(0.12, 0.18, c) * (1 - sstep(0.88, 0.95, c)) : 0;
  const gulp = st === 'wave' && c > 0.2 && c < 0.84 ? Math.sin(((c - 0.2) / 0.16 % 1) * TAU) * 0.05 : 0, br = 0.012 * Math.sin(t * TAU / 2) * (1 - open), shake = st === 'wave' && c < 0.12 ? 0.02 * Math.sin(t * 50) : 0;
  const d = g.getObjectByName('den'), k = br + gulp; d.scale.set(1 - k * 0.5, 1 + k, 1 - k * 0.5); d.rotation.z = shake;
  const s = g.getObjectByName('gate'); s.scale.y = Math.max(0.02, 1 - open); s.visible = open < 0.97;
}
export default {
  id: 'md_spawner', label: 'Wave Spawner', family: 'Mode kit', size: [3.5, 3, 3.5],
  build(opts = {}) {
    const m = new Model(), d = m.node('den'), done = opts.state === 'done', col = opts.color ?? (done ? CALM : MOUND);
    // the mound, its front pressed flat for the doorway
    const hill = lathe([[1.72, 0], [1.7, 0.3], [1.56, 1.1], [1.16, 1.85], [0.6, 2.24], [0, 2.34]], { seg: 16, fillet: 0.25, steps: 1, cos: -1 }); warp(hill, (v) => { v.z = Math.min(v.z, FACE - 0.05 * v.y); }, 0.75);
    m.add(hill, shine(col), { in: d, shade: (x, y) => 0.8 + 0.2 * sstep(0, 1.4, y) });
    for (const s of [-1, 1]) m.add(tube([[s * 0.85, 1.75, 0], [s * 1.28, 2.15, 0], [s * 1.42, 2.55, 0], [s * 1.26, 2.98, 0]], (v) => 0.36 * Math.sqrt(1 - v * 0.93) * (1 - v * 0.35), undefined, { seg: 8, rings: 7, up: V3(0, 0, 1) }), shine(0xfff0cf), { in: d });
    // doorway: a fat yellow lip round a deep glow
    const o = { in: d, ao: false };
    m.add(tube([[HW + 0.13, 0, 0], [HW + 0.13, 0.45, 0], ...arc(0.13), [-HW - 0.13, 0.45, 0], [-HW - 0.13, 0, 0]], 0.2, 0.24, { seg: 7, rings: 16, up: V3(0, 0, 1) }), shine(YELLOW), { ...o, p: [0, 0, FACE + 0.06] });
    m.add(extrude(door(0.02), 0.06, { bevel: 0, round: 0 }), shine(0x7a3fd6, { glow: 0.25 }), { ...o, p: [0, 0, FACE - 0.02], shadow: false, shade: (x, y) => 1.15 - 0.6 * sstep(0, TOP, y) });
    m.add(extrude(door(0.03).map(([x, y, r]) => [x, y - TOP, r]), 0.1, { bevel: 0.02, round: 0, bseg: 1 }), boardMat(), { in: m.node('gate', [0, TOP, FACE + 0.08], d), ao: false });
    const g = m.done({ ao: 0.35 }); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Waiting, shut', opts: {} }, { label: 'A wave comes', opts: { state: 'wave' } }, { label: 'Open', opts: { state: 'open' } }, { label: 'All waves beaten', opts: { state: 'done' } }],
  hitbox: [
    { type: 'cylinder', size: [1.6, 1.1], pos: [0, 0, -0.1], note: 'solid mound' }, { type: 'cylinder', size: [1.25, 0.75], pos: [0, 1.1, 0], note: 'solid mound' }, { type: 'cylinder', size: [0.75, 0.45], pos: [0, 1.85, 0], note: 'top, stand on it between the horns' },
    { type: 'box', size: [2.2, 1.95, 0.6], pos: [0, 0, 0.98], note: 'doorway, always solid: foes appear in front of it' },
    ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.24, 1.0], pos: [s * 1.33, 1.9, 0], note: 'horn' })),
  ],
  notes: 'A plump red monster den with two horns and one wide doorway. While it waits the board shutter is down. When a wave comes it rattles, the shutter flies up and the den gulps as the foes come out in front. When every wave is beaten it turns calm blue.',
};
