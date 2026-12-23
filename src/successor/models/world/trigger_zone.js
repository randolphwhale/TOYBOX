// Trigger zone: the plain "somebody stepped in here" area. Pink, footprints on the floor, a pair of boot prints as the emblem.
import { frameLines } from './_zonebox.js';
import { Model } from '../worldkit.js';
import { zone, zoneAnimate, zoneVariants, zoneHitbox, cookie, relief, ZDONE, ZONE, MOTIF } from './_zones.js';

const SIZE = [4, 3, 4];
const turnPts = (P, a, x, y, s = 1) => P.map(([p, q]) => [x + s * p * Math.cos(a) - q * Math.sin(a), y + s * p * Math.sin(a) + q * Math.cos(a)]);
const egg = (rx, ry, cy, pinch, lean, n = 14) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, y = Math.sin(a); return [Math.cos(a) * rx * (1 + pinch * y) + lean * y, cy + y * ry, 0]; });
const SOLE = egg(0.19, 0.23, 0.13, 0.1, 0.03), HEEL = egg(0.15, 0.12, -0.285, 0, 0, 12), WHOLE = egg(0.2, 0.41, -0.01, 0.08, 0.02, 16);

function bootPrints(m, node, P) { // two prints mid stride: left one ahead
  for (const [s, x, y, a] of [[-1, -0.27, 0.14, 0.09], [1, 0.27, -0.14, -0.09]]) {
    const at = (o) => { const q = turnPts(o, a, x, y, s); return s < 0 ? q.reverse() : q; }, flat = (o) => o.map(([p, q]) => [p, q, 0]);
    m.add(cookie(flat(at(WHOLE)), { grow: 0.05, depth: 0.16 }), P.toy, { in: node, tone: P.accent, shade: 1.08, p: [0, 0, s * 0.004] });
    for (const o of [SOLE, HEEL]) m.add(relief(flat(at(o)), 0.25), P.toy, { in: node, tone: P.color, shade: 1.12 });
  }
}

export default {
  id: 'trigger_zone', label: 'Trigger Zone', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(); zone(m, { size: opts.size || SIZE, color: opts.color ?? ZONE.trigger, motif: MOTIF.steps, emblem: bootPrints, shape: opts.shape, on: opts.on }); frameLines(m, { size: opts.size || SIZE, shape: opts.shape, color: opts.color ?? 0xffb0cc });
    return m.done(ZDONE);
  },
  animate: zoneAnimate,
  variants: zoneVariants(SIZE, [{ label: 'Someone is inside', opts: { on: true } }, { label: 'Round', opts: { shape: 'round' } }]),
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: rules hear who enters and leaves', opts.shape),
  notes: 'An area pegged out with toy corner blocks and a padded pink ribbon. Footprints on the floor and a pair of boot prints at the top say "something happens when you step in here". While someone is inside, the tips and pins light up yellow. Nothing is solid.',
};
