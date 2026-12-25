import { Model, V3, TAU, sstep, arrowPts, mergeGeos } from '../worldkit.js';
// Second round, plain: the blue arch of the time-trial family. Its round sign is a clock that flips to a green up arrow (ahead) or a red down arrow (behind).
import { shine, RED } from './_plain.js';
import { arch, archHit, sign, show, flat, stroke, ink, SIGN_Y, SIGN_R } from './_p_gates.js';
const FACES = ['idle', 'ahead', 'behind'];
export function setState(g, st = 'idle') { show(g, FACES, FACES.includes(st) ? st : 'idle'); }
function build(opts = {}) {
  const m = new Model(); arch(m, opts, 0x3f7df0);
  const arrow = arrowPts(1.15, 1.25, 0.42);
  sign(m, 'sign', [0, SIGN_Y, 0], SIGN_R, 0.5, { idle: [mergeGeos([stroke([V3(0.3, 0.12, 0), V3(0, 0, 0)], 0.085), stroke([V3(0, 0.44, 0), V3(0, 0, 0)], 0.085), stroke(Array.from({ length: 12 }, (_, i) => V3(Math.sin(i / 12 * TAU) * 0.7, Math.cos(i / 12 * TAU) * 0.7, 0)), 0.075, true, 24)]), ink()], ahead: [flat(arrow), shine(0x3fc653)], behind: [flat(arrow.map(([x, y]) => [-x, -y])), shine(RED)] });
  const g = m.done({ ao: 0.35 }); setState(g, opts.state); return g;
}
export default {
  id: 'ch_split_gate', label: 'Split Gate', family: 'Racing', size: [6.88, 6.42, 0.8], build, setState,
  animate(g, t, { state } = {}) {
    const b = g.getObjectByName('sign'); if (state !== 'passing') { b.rotation.y = Math.sin(t * TAU / 3) * 0.22; return; }
    const u = t % 8, h = u % 4, f = sstep(0.6, 1.4, h) * 1.5 + sstep(3.3, 3.9, h) * 0.5; b.rotation.y = f * TAU; setState(g, h > 0.86 && h < 3.6 ? (u < 4 ? 'ahead' : 'behind') : 'idle');
  },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Ahead of your best', opts: { state: 'ahead' } }, { label: 'Behind your best', opts: { state: 'behind' } }, { label: 'Flipping', opts: { state: 'passing' } }, { label: 'Wide, 10 m', opts: { width: 10 } }],
  hitbox: archHit,
  notes: 'The blue arch of the time-trial set, with a clock on its round sign. Run through and the sign flips like a coin: a green arrow up if you are ahead of your best time, a red arrow down if you are behind. Arch and sign are solid, both sides look the same, and any width works.',
};
