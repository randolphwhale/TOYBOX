// Second round, plain: periwinkle box, one plump cloud with the weather under it. Clear weather is a sun.
//   kind 'clear' | 'rain' | 'snow' (default) | 'wind' | 'fog' | 'storm'
import { TAU, lathe, rectPts } from '../worldkit.js';
import { zone, icon, ZONE } from './_p_zone.js';
import { shine, gold, WHITE, SKY, YELLOW } from './_plain.js';
const KINDS = ['clear', 'rain', 'snow', 'wind', 'fog', 'storm'], kindOf = (o) => (KINDS.includes(o.kind) ? o.kind : 'snow');
const CLOUD = [[-0.42, 0, 0.12], [0.44, 0, 0.12], [0.56, 0.12, 0.1], [0.5, 0.27, 0.1], [0.33, 0.3, 0.03], [0.24, 0.48, 0.13], [-0.02, 0.54, 0.13], [-0.2, 0.38, 0.03], [-0.36, 0.4, 0.1], [-0.55, 0.27, 0.1], [-0.55, 0.1, 0.1]];
const BOLT = [[0.1, 0.06], [-0.24, -0.27], [-0.05, -0.27], [-0.16, -0.62], [0.27, -0.15], [0.07, -0.15], [0.26, 0.06]];
const star = (add, x, y, r) => { for (let i = 0; i < 3; i++) add(icon(rectPts(0.1, r * 2), 0.13, { bevel: 0.03, round: 0 }), shine(WHITE), { p: [x, y, 0], r: [0, 0, i * TAU / 6] }); };
export default zone({
  id: 'weather_zone', label: 'Weather Zone', size: [8, 5, 8], color: ZONE.weather, touch: 'touch only: the weather changes while you are inside',
  emblem(add, e, opts, m) {
    const k = kindOf(opts);
    if (k === 'clear') { const s = m.node('sun', [0, 0, 0], e); add(lathe([[0, -0.16], [0.2, -0.13], [0.31, 0], [0.2, 0.13], [0, 0.16]], { seg: 16, fillet: 0.06, steps: 1, cos: -1 }), shine(YELLOW), { in: s, r: [TAU / 4, 0, 0] }); for (let i = 0; i < 8; i++) add(lathe([[0, 0.38], [0.11, 0.38], [0.03, 0.62], [0, 0.62]], { seg: 8, fillet: 0.03, steps: 1, cos: 0.2 }), shine(0xff9a2e), { in: s, r: [0, 0, i * TAU / 8] }); return; }
    add(icon(CLOUD, 0.4, { bevel: 0.08, bseg: 1, steps: 2 }), shine(k === 'storm' ? 0x7d78d8 : WHITE), { shade: (x, y) => 0.86 + 0.14 * Math.min(1, y * 4) });
    if (k === 'rain') for (const [x, y] of [[-0.32, -0.2], [0, -0.34], [0.32, -0.2]]) add(lathe([[0, -0.15], [0.1, -0.13], [0.12, -0.03], [0.03, 0.17], [0, 0.17]], { seg: 8, fillet: 0.04, steps: 1, cos: -0.2 }), shine(SKY), { p: [x, y, 0] });
    if (k === 'snow') { star(add, -0.26, -0.27, 0.21); star(add, 0.24, -0.36, 0.21); }
    if (k === 'storm') add(icon(BOLT, 0.2, { round: 0, bevel: 0.03 }), gold());
    if (k === 'fog') for (const [x, y, w] of [[0.06, -0.17, 0.96], [-0.06, -0.41, 0.7]]) add(icon(rectPts(w, 0.17, x, y), 0.24, { round: 0.07, steps: 2 }), shine(0xc9c4f2));
    if (k === 'wind') for (const [y, w] of [[-0.17, 0.95], [-0.42, 0.65]]) add(icon([[-0.48, y - 0.09], [w - 0.56, y - 0.09], [w - 0.36, y], [w - 0.56, y + 0.09], [-0.48, y + 0.09]], 0.24), shine(SKY));
  },
  move(e, t, opts, group) { e.rotation.y = 0.3 * Math.sin(t * TAU / 6); const s = group.getObjectByName('sun'); if (s) s.rotation.z = t * TAU / 16; },
  variants: [{ label: 'Snow, 8 x 5 x 8 m', opts: {} }, { label: 'Clear and sunny', opts: { kind: 'clear' } }, { label: 'Rain, small, 2 x 2 x 2 m', opts: { kind: 'rain', size: [2, 2, 2] } }, { label: 'Wind', opts: { kind: 'wind' } }, { label: 'Fog', opts: { kind: 'fog' } }, { label: 'Storm, big, 16 x 7 x 12 m', opts: { kind: 'storm', size: [16, 7, 12] } }],
  notes: 'A clear lavender box with one plump cloud. What hangs under the cloud is the weather you get inside: snow stars, drops, streaks of wind, fog or a bolt. Clear weather is a sun.',
});
