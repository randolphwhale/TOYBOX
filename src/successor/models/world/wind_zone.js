// Second round, plain: pale blue box, a fat striped windsock that streams the way you will be pushed.
//   strength 1..20: how hard it streams and flutters. mode 'gusts' | 'constant'. dir 'up': an upward gust. pow 0..1 fixes the force.
import { TAU, clamp, sstep, lathe } from '../worldkit.js';
import { zone, ZONE } from './_p_zone.js';
import { shine, WHITE } from './_plain.js';
const RED = 0xff6a4d, N = 4, L = 0.3, R = (i) => 0.33 - i * 0.035;
export default zone({
  id: 'wind_zone', label: 'Gust Zone', size: [4, 3, 4], color: ZONE.wind, touch: (o) => (o.dir === 'up' ? 'wind: lifts you up, touch only' : 'wind: pushes you along, touch only'),
  emblem(add, e, opts, m) { // +Y of each ring runs down the wind; every ring hangs on the one before it
    const sock = m.node('sock', [0, opts.dir === 'up' ? -0.55 : 0, opts.dir === 'up' ? 0 : -0.55], e, [opts.dir === 'up' ? 0 : TAU / 4, 0, 0]); let on = sock;
    for (let i = 0; i < N; i++) { on = m.node('ring' + i, [0, i ? L : 0, 0], on); const a = R(i), b = R(i + 1), end = i === N - 1;
      add(lathe([...(i ? [[a - 0.03, -0.12]] : [[0, 0.1], [a - 0.09, 0.08], [a - 0.05, 0]]), [a + (i ? 0 : 0.03), 0], [b + 0.015, L], ...(end ? [[0, L]] : [])], { seg: 12, fillet: 0.03, steps: 1, cos: 0.2 }), shine(i % 2 ? WHITE : RED), { in: on }); }
  },
  move(e, t, opts, group) {
    const f = clamp((opts.strength ?? 7) / 7, 0.3, 2.3), q = t % 4, pow = opts.pow ?? (opts.mode === 'constant' ? 1 : sstep(0, 0.35, q) * (1 - sstep(2, 2.9, q))), up = opts.dir === 'up';
    for (let i = 0; i < N; i++) { const r = group.getObjectByName('ring' + i); r.rotation.x = (1 - pow) * (up ? 0.42 : 0.33) + pow * (up ? 0.17 : 0.1) * Math.sin(t * TAU * (f > 1.4 ? 2 : 1) - i * 1.1); r.rotation.z = pow * (up ? 0.42 : 0.09) * Math.sin(t * TAU - i * (up ? 1.7 : 0.9)) + (up && !i ? -0.1 : 0); r.scale.y = 1 + 0.12 * pow * (Math.sqrt(f) - 0.6); }
  },
  variants: [{ label: 'Gusts, 4 x 3 x 4 m', opts: {} }, { label: 'The lull between two gusts', opts: { pow: 0 } }, { label: 'Blowing upward', opts: { dir: 'up', size: [4, 5, 4], mode: 'constant' } }, { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Big, 14 x 6 x 10 m', opts: { size: [14, 6, 10] } }],
  notes: 'A clear pale blue box with a fat striped windsock. The narrow end streams the way you will be pushed, forward or up. Between two gusts it droops.',
});
