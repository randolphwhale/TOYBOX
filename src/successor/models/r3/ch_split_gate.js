import { GREY, RED } from './_gates_checks.js';
import { gate, hits } from './_gates_board.js';
// The checkpoint of a timed course: the Course Goal's red and white sister, without the medal.
export default {
  id: 'ch_split_gate', label: 'Split Gate', family: 'Racing', size: [7, 4.95, 1], build: (o = {}) => gate(o, o.state === 'idle' ? GREY : RED),
  variants: [{ label: 'Passed', opts: {} }, { label: 'Waiting', opts: { state: 'idle' } }, { label: 'Narrow, 3 m', opts: { width: 3 } }, { label: 'Wide, 10 m', opts: { width: 10 } }],
  hitbox: (o) => hits(o),
  blurb: 'The checkpoint halfway along a timed course: the same gate as the Course Goal, in red and white.',
  notes: 'The Course Goal without its medal, in red and white because it is a checkpoint. Its checks are grey until you run through it, like the Checkpoint flag. Poles and board are solid. Any width works.',
};
