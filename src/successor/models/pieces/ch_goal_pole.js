import { Model, clamp, mix, sstep } from '../worldkit.js';
import { cloth, ends, fly, pole } from './_checks.js';
// The Checkpoint's big brother: a tall pole with a black and white flag at the top. Grab the pole and the flag slides down.
export const FH = 0.4; // how high the foot is
const heightOf = (o = {}) => clamp(o.height ?? 8, 3, 32), FLAG = 1.35;
export function pose(g, { down = 0, t = 0 } = {}) { const f = g.getObjectByName('flag'), c = g.getObjectByName('canvas'); if (!c) return; const top = g.userData.top, k = down * down * (3 - 2 * down); f.position.y = mix(top, 0.95, k); fly(c, { t, droop: 0.07 - 0.42 * Math.sin(Math.PI * down) }); }
export default {
  id: 'ch_goal_pole', old: 'ch_goal_flag', label: 'Goal Pole', family: 'Racing', size: [1.6, 9, 1.6], pose,
  build(o = {}) { const h = heightOf(o), m = new Model(), c = ends(o.colors), p = pole(m, { ...c.pole, h: h + FH, foot: 0.8, high: FH, r: 0.12, knob: 0.26 }), n = m.node('flag', [0, 0, 0], p), g = m.done({ ao: 0.4 }); g.userData.top = h - FLAG / 2 - 0.16;
    cloth(n, { cols: 4, rows: 3, len: 1.8, high: FLAG, start: 0.05, on: c.checks, half: 0.026 }); pose(g); return g; },
  animate(g, t, o = {}) { if (o.state !== 'cleared') return pose(g, { t }); const u = t % 4; pose(g, { t, down: sstep(0.6, 2, u) }); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Grabbed: the flag slides down', opts: { state: 'cleared' } }, { label: 'Short, 4 m', opts: { height: 4 } }],
  hitbox: (o) => [{ type: 'cylinder', size: [0.76, FH], pos: [0, 0, 0], note: 'foot, stand on it' }, { type: 'cylinder', size: [0.13, heightOf(o)], pos: [0, FH, 0], note: 'pole to grab' }],
  blurb: 'The end of a course: a tall Checkpoint in black and white. Grab the pole as high as you can, and the flag slides down.',
  notes: 'The Checkpoint\'s foot, pole, ball and flag at four times the height, in black and white because it is an ending. Catch the pole high up for a bigger bonus, and the flag slides down to the foot. Any height works: the flag keeps its size.',
};
