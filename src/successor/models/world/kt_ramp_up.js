import { tile } from './_p_track.js';
// Second round, plain: a smooth climb, big yellow arrows, one solid boarded side.
const T = tile({ kind: 'line', length: 18, rise: 4 }, { chevrons: true });
export default {
  id: 'kt_ramp_up', label: 'Ramp Up', family: 'Racing', size: [12, 2, 16], build: T.build, hitbox: T.hitbox,
  variants: [{ label: 'Wood sides', opts: {} }, { label: 'Stone sides', opts: { theme: 'stone' } }, { label: 'Candy sides', opts: { theme: 'candy' } }, { label: 'Steep and short', opts: { length: 12, rise: 6 } }, { label: 'Very high, on legs', opts: { length: 30, rise: 9 } }],
  notes: 'A smooth climb with big yellow arrows. The side is one clean wall, and a side style only changes its colour or material. The ramp is solid; very high ramps stand on legs and can be driven under.',
};
