// Second round, plain: a brick-red track with white lines, a starting light and a chequered finish arch.
// Runs toward +Z. Fixed by the game: length L between start line -L/2 and finish +L/2, mat from -L/2 - 3 to L/2 + 2, top 0.12,
// runner waits at (0, -L/2 - 1), light post x 1.7, finish posts x +-1.5.
import { Model, THREE, rbox, lathe, extrude, ball, tube, clamp, sstep } from '../worldkit.js';
import { plain, shine, RED, BLUE, YELLOW, WHITE, INK } from './_plain.js';
import { toy, markMat, strip, chevron, dye } from './_p_games.js';
const TOP = 0.12, POST = 1.5, LIT = [0xff4b4b, 0xffc21f, 0x4fe04a], LAMP = [2.02, 1.68, 1.34];
const lenOf = (o) => clamp(Math.round(o?.length ?? 40), 10, 120);
function build(opts = {}) {
  const m = new Model(), L = lenOf(opts), z0 = -L / 2, z1 = L / 2, paint = toy(), ink = markMat(), mark = (g, x, z, tone = WHITE) => m.add(g, ink, { p: [x, TOP + 0.005, z], tone, ao: false, shadow: false });
  m.add(rbox(2.4, TOP, L + 5, 0.05, { seg: 1 }), plain(0xf2653f), { p: [0, 0, -0.5], ao: false });
  for (const s of [-1, 1]) mark(strip(0.12, L), s * 1.02, 0);
  mark(strip(2.16, 0.16), 0, z0);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) mark(strip(0.36, 0.36), -0.9 + i * 0.36, z1 + 0.18 + j * 0.36, (i + j) % 2 ? INK : WHITE);
  for (let d = 10; d < L - 2; d += 10) mark(chevron(1, 0.95, 0.42), 0, z0 + d);
  // starting blocks: two fat wedges
  for (const s of [-1, 1]) m.add(extrude([[-0.24, 0, 0.02], [0.24, 0, 0.04], [-0.24, 0.3, 0.05]], 0.28, { bevel: 0.03, steps: 1, bseg: 1 }), paint, { p: [s * 0.24, TOP - 0.02, z0 - 0.75 + (s > 0 ? 0.25 : 0)], r: [0, -Math.PI / 2, 0], tone: BLUE, ao: false });
  // starting light, looking back at the runner
  const zl = z0 - 0.4;
  m.add(lathe([[0, 0], [0.26, 0], [0.12, 0.16], [0.09, 0.3, 0.1], [0.09, 1.2], [0, 1.2]], { seg: 8, fillet: 0.05, steps: 1, cos: 0.2 }), paint, { p: [1.7, 0, zl], tone: BLUE, ao: false });
  m.add(rbox(0.46, 1.12, 0.34, 0.13, { seg: 1 }), paint, { p: [1.7, 1.12, zl], tone: BLUE, ao: false });
  for (let i = 0; i < 3; i++) {
    m.add(new THREE.CircleGeometry(0.14, 12), ink, { p: [1.7, LAMP[i], zl - 0.176], r: [0, Math.PI, 0], tone: INK, ao: false, shadow: false });
    const n = m.node('light' + i, [1.7, LAMP[i], zl - 0.17]); m.add(ball(0.15, 10, 4, 1, 1, 0.5), shine(LIT[i], { glow: 0.6 }), { in: n, ao: false, shadow: false });
  }
  // finish arch: two posts and one bowed chequered board
  for (const s of [-1, 1]) m.add(lathe([[0, 0], [0.24, 0], [0.13, 0.2, 0.08], [0.11, 2.5], [0, 2.5]], { seg: 8, fillet: 0.05, steps: 1, cos: 0.2 }), paint, { p: [s * POST, 0, z1], tone: YELLOW, ao: false });
  m.add(board(), paint, { p: [0, 0, z1], ao: false });
  for (const s of [-1, 1]) { const n = m.node(s < 0 ? 'tapeL' : 'tapeR', [s * 1.4, 1.15, z1]); m.add(rbox(1.4, 0.16, 0.05, 0.02, { seg: 1 }), shine(RED), { in: n, p: [-s * 0.7, -0.08, 0], ao: false }); }
  const g = m.done({ ao: 0 }); pose(g, { lights: opts.lights || 0, tape: opts.state === 'finish' ? 1 : 0 }); return g;
}
// A fat bowed bar with sixteen big black and white squares on each side.
const BOW = (x) => 2.62 + 0.24 * (1 - (x / 1.75) ** 2);
const board = () => dye(tube(Array.from({ length: 9 }, (_, i) => { const x = (i - 4) * 0.4375; return [x, BOW(x), 0]; }), 0.15, 0.36, { seg: 8, rings: 8, square: 9 }), (x, y) => ((Math.floor(x / 0.4375 + 4.001) + (y > BOW(x) ? 1 : 0)) % 2 ? INK : WHITE));
// lights 0 .. 3 = red, amber, green switched on in turn. tape 0 = whole .. 1 = run through.
export function pose(g, { lights = 0, tape = 0, t = 0 } = {}) {
  const N = (n) => g.getObjectByName(n); for (let i = 0; i < 3; i++) { const l = N('light' + i); if (l) { l.visible = i < lights; l.scale.setScalar(1 + (i === lights - 1 ? 0.06 * Math.sin(t * 9) : 0)); } }
  const k = sstep(0, 0.5, tape), sway = tape > 0 ? Math.sin(tape * 14) * (1 - tape) * 0.35 : 0;
  for (const [n, s] of [['tapeL', -1], ['tapeR', 1]]) { const p = N(n); if (p) p.rotation.set(0, s * Math.sin(clamp(tape) * Math.PI) * 1.1, s * (k * 1.5 + sway)); }
}
export default {
  id: 'ath_sprint_lane', label: 'Sprint Lane', family: 'Sports and party', size: [3.75, 3.2, 45], build, pose,
  animate(g, t, opts = {}) { if (opts.state === 'finish') pose(g, { lights: 3, tape: clamp(((t % 4) - 0.4) / 1.3), t }); else pose(g, { lights: opts.lights || 0, t }); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Get set', opts: { lights: 2 } }, { label: 'Through the tape', opts: { state: 'finish' } }, { label: 'Short, 15 m', opts: { length: 15 } }, { label: 'Long, 80 m', opts: { length: 80 } }],
  hitbox: (opts = {}) => { const L = lenOf(opts), z0 = -L / 2, z1 = L / 2; return [
    { type: 'box', size: [2.4, TOP, L + 5], pos: [0, 0, -0.5], note: 'track, walk on it' }, { type: 'box', size: [0.46, 2.24, 0.34], pos: [1.7, 0, z0 - 0.4], note: 'starting light' },
    ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.13, 2.4], pos: [s * POST, 0, z1], note: 'finish post' })), { type: 'box', size: [3.5, 0.75, 0.3], pos: [0, 2.35, z1], note: 'finish board' } ]; },
  notes: 'A brick-red track with white lines, a starting light and a chequered finish arch. The light goes red, amber, green while you wait in the two blue blocks, and a fat arrow marks every ten metres. Running through the red tape snaps it and both halves swing away. The tape and the low blocks are soft, so nothing trips a runner.',
};
