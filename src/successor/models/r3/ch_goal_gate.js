import { TAU, sstep } from '../worldkit.js';
import { BLACK } from './_gates_checks.js';
import { MEDAL_Y, gate, hits } from './_gates_board.js';
// The end of a timed course: a hard black and white board on two poles, with the medal you came for standing on top.
export function pose(g, { turn = 0, hop = 0 } = {}) { const b = g.getObjectByName('medal'); if (b) { b.rotation.y = turn * TAU; b.position.y = MEDAL_Y + hop; } }
export default {
  id: 'ch_goal_gate', label: 'Course Goal', family: 'Racing', size: [7, 5.65, 1], build: (o) => gate(o, BLACK, { medal: true }), pose,
  animate(g, t, o = {}) { if (o.state !== 'cleared') return pose(g); const u = t % 3.2; pose(g, { turn: sstep(0, 1.5, u) * 3, hop: Math.sin(Math.min(1, u / 0.7) * Math.PI) * 0.55 }); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Course cleared', opts: { state: 'cleared' } }, { label: 'Narrow, 3 m', opts: { width: 3 } }, { label: 'Wide, 10 m', opts: { width: 10 } }],
  hitbox: (o) => hits(o, true),
  blurb: 'The end of a timed course: a black and white board on two poles, with a gold medal on top that hops and spins when you clear it.',
  notes: 'The same poles as the Checkpoint with a hard board of black and white checks, and the same checks across the ground. A gold medal stands on top, and it hops and spins when the course is cleared. Poles, board and medal are solid. Any width works: the checks are counted, never stretched.',
};
