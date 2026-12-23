import { Model, TAU, sstep } from '../worldkit.js';
// Second round, plain: the green arch of the time-trial family. Its round sign counts 3, 2, 1 and flips to the play mark.
import { shine } from './_plain.js';
import { arch, archHit, sign, show, digits, flat, ink, SIGN_Y, SIGN_R } from './_p_gates.js';
const FACES = ['play', 'n3', 'n2', 'n1'], GO = 0x3fc653;
// face: 'play' | 'n3' | 'n2' | 'n1'; turn: turns of the sign round its upright
export function pose(g, { face = 'play', turn = 0, pop = 0 } = {}) { const b = g.getObjectByName('sign'); show(g, FACES, face); b.rotation.y = turn * TAU; b.scale.setScalar(1 + pop); }
function build(opts = {}) {
  const m = new Model(); arch(m, opts, GO); const n = (i) => [digits(i, 1.05), ink()];
  sign(m, 'sign', [0, SIGN_Y, 0], SIGN_R, 0.5, { play: [flat([[-0.36, -0.52], [0.56, 0], [-0.36, 0.52]], { round: 0.16, steps: 2 }), shine(GO)], n3: n(3), n2: n(2), n1: n(1) });
  const g = m.done({ ao: 0.35 }); pose(g); return g;
}
export default {
  id: 'ch_start_gate', label: 'Course Start', family: 'Racing', size: [6.88, 6.42, 0.8], build, pose,
  animate(g, t, opts = {}) {
    if (opts.state === 'countdown') { const u = t % 5, i = Math.min(3, Math.floor(u)), k = u - i, f = sstep(0, 0.3, k); pose(g, { face: ['n3', 'n2', 'n1', 'play'][i], turn: (f - 1) * 0.5, pop: i === 3 ? Math.sin(Math.min(1, k / 0.6) * Math.PI) * 0.15 : 0 }); return; }
    if (opts.state === 'go') { const u = t % 3; pose(g, { turn: sstep(0, 0.9, u) }); return; }
    pose(g, { turn: Math.sin(t * TAU / 3) * 0.035 });
  },
  variants: [{ label: 'Waiting', opts: {} }, { label: '3, 2, 1, go', opts: { state: 'countdown' } }, { label: 'Narrow, 3 m', opts: { width: 3 } }, { label: 'Wide, 10 m', opts: { width: 10 } }],
  hitbox: archHit,
  notes: 'The green arch of the time-trial set, with a play mark on its round sign. The sign counts 3, 2, 1 by flipping, then shows the play mark again when the clock runs. Arch and sign are solid, both sides look the same, and any width works.',
};
