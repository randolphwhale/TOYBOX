import { Model, TAU, sstep, mergeGeos, rectPts } from '../worldkit.js';
// Second round, plain: the red arch of the time-trial family. Its round sign carries the chequered flag and spins when you finish.
import { arch, archHit, sign, flat, ink, SIGN_Y, SIGN_R } from './_p_gates.js';
export function pose(g, { turn = 0, hop = 0, tilt = 0 } = {}) { const b = g.getObjectByName('sign'); b.rotation.set(0, turn * TAU, tilt); b.position.y = SIGN_Y + hop; }
const S = 0.27;
function flag() { // pole and six big checks, leaning
  const o = { round: 0, bevel: 0 }, L = [flat(rectPts(0.15, 1.2, -0.56, -0.02), { round: 0.05 })];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) L.push(flat(rectPts(S, S, -0.35 + c * S, 0.43 - r * S), o));
  return mergeGeos(L).translate(0.06, 0, 0);
}
function build(opts = {}) {
  const m = new Model(); arch(m, opts, 0xf0464f);
  sign(m, 'sign', [0, SIGN_Y, 0], SIGN_R, 0.5, { flag: [flag(), ink()] });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'ch_goal_gate', label: 'Course Goal', family: 'Racing', size: [6.88, 6.42, 0.8], build, pose,
  animate(g, t, opts = {}) {
    if (opts.state === 'cleared') { const u = t % 3.2; pose(g, { turn: sstep(0, 1.5, u) * 3, hop: Math.max(0, Math.sin(Math.min(1, u / 0.7) * Math.PI)) * 0.55 }); return; }
    pose(g, { turn: Math.sin(t * TAU / 3) * 0.035 });
  },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Course cleared', opts: { state: 'cleared' } }, { label: 'Narrow, 3 m', opts: { width: 3 } }, { label: 'Wide, 10 m', opts: { width: 10 } }],
  hitbox: archHit,
  notes: 'The red arch of the time-trial set, with a chequered flag on its round sign. Cross the line and the sign hops and spins round like a coin. Arch and sign are solid, both sides look the same, and any width works.',
};
