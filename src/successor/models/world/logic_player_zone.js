// Player detector: only the hero counts here. Blue, little bobble-hat heads on the floor, Pip's head as the emblem.
import { frameLines } from './_zonebox.js';
import { Model, circlePts, ball } from '../worldkit.js';
import { zone, zoneAnimate, zoneVariants, zoneHitbox, cookie, relief, ZDONE, ZONE, MOTIF } from './_zones.js';

const SIZE = [4, 3, 4], PALE = 0xb4dcff;
const mirror = (half) => [...half, ...[...half].reverse().filter(([x]) => x > 1e-6).map(([x, y, r]) => [-x, y, r])]; // right half, bottom to top
const FACE = mirror([[0, -0.52, 0.1], [0.2, -0.49, 0.1], [0.36, -0.33, 0.14], [0.4, -0.08, 0.1], [0.38, 0.06, 0.02]]), HAT = mirror([[0.41, 0.04, 0.02], [0.37, 0.17, 0.12], [0.22, 0.38, 0.12], [0.08, 0.46, 0.04]]);
const CUFF = mirror([[0.44, -0.035, 0.08], [0.47, 0.055, 0.04], [0.44, 0.145, 0.08]]), BOBBLE = circlePts(0.125, 12, 0, 0.54), WHOLE = mirror([[0, -0.52, 0.1], [0.2, -0.49, 0.1], [0.36, -0.33, 0.12], [0.41, -0.08, 0.04], [0.47, 0.0, 0.06], [0.46, 0.14, 0.06], [0.37, 0.19, 0.08], [0.22, 0.38, 0.1], [0.13, 0.46, 0.02], [0.13, 0.6, 0.08], [0.05, 0.67, 0.05]]);

function head(m, node, P) {
  const add = (g, tone, o = {}) => m.add(g, P.toy, { in: node, tone, shade: 1.12, ...o, p: [o.p?.[0] ?? 0, (o.p?.[1] ?? 0) - 0.06, o.p?.[2] ?? 0] });
  add(cookie(WHOLE, { grow: 0.065, depth: 0.16 }), P.accent);
  add(relief(FACE, 0.26), PALE); add(relief(HAT, 0.28), P.color); add(relief(CUFF, 0.36, { bevel: 0.06 }), P.dark); add(relief(BOBBLE, 0.34, { bevel: 0.09, round: 0 }), P.color);
  for (const z of [-1, 1]) { for (const x of [-1, 1]) add(ball(1, 8, 6, 0.06, 0.095, 0.03), P.ink, { p: [x * 0.155, -0.2, z * 0.13], ao: false }); add(ball(0.055, 7, 5, 1.1, 0.9, 1), P.color, { p: [0, -0.31, z * 0.14], ao: false }); }
}

export default {
  id: 'logic_player_zone', label: 'Player Detector Zone', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(); zone(m, { size: opts.size || SIZE, color: ZONE.player, motif: MOTIF.head, emblem: head, on: opts.on }); frameLines(m, { size: opts.size || SIZE, color: 0xb4d4ff }); return m.done(ZDONE);
  },
  animate: zoneAnimate,
  variants: zoneVariants(SIZE, [{ label: 'Pip is inside (signal on)', opts: { on: true } }]),
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: sends its signal while the player is inside'),
  notes: "The blue sister of the Trigger Zone. Pip's own head floats at the top and little bobble hats cover the floor, because only the player counts here. When Pip steps in, the knobs and pins light up yellow and the head hops: the signal is on. Nothing is solid.",
};
