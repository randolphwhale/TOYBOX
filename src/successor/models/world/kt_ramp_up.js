import { tile, THEMES, EDGES } from './_track.js';
const T = tile({ kind: 'line', length: 18, rise: 4 }, (o) => ({ ...o, chevrons: true }));
export default {
  id: 'kt_ramp_up', label: 'Ramp Up', family: 'Racing', size: [12, 2, 16],
  build: T.build, hitbox: T.hitbox,
  variants: [...THEMES.map(([t, label]) => ({ label: label + ' sides', opts: t === 'wood' ? {} : { theme: t } })), ...EDGES.slice(1).map(([e, label]) => ({ label, opts: { edgeL: e } })), { label: 'Open trestle', opts: { trestle: true } }, { label: 'Steep and short', opts: { length: 12, rise: 6 } }, { label: 'Going down', opts: { rise: -4 } }, { label: 'Very high', opts: { length: 30, rise: 9 } }],
  notes: 'A smooth climb with big painted chevrons that warm up from yellow to coral towards the top. The sides are boarded walls behind a chunky truss, in fourteen building styles. The road, its edges and the walls below are solid, and the open trestle style can be walked under.',
};
