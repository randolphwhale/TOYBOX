import { Model, THREE, lathe, extrude, clamp, sstep, mix } from '../worldkit.js';
// Second round, plain: a low round pad with a two-leaf hatch and one big plus. On a signal the hatch bursts open and the new thing pops out.
import { shine, WHITE, GREEN, YELLOW } from './_plain.js';
import { lit } from './_p_logicio.js';
import { coin } from './_p_market.js';
const TOP = 0.3, R = 0.7, CYCLE = 2.4, OPEN = 2.0;
function pose(g, t, opts = {}) {
  const n = (q) => g.getObjectByName(q), c = ((t % CYCLE) + CYCLE) % CYCLE; let open = 0, u = -1;
  if (opts.state === 'pop') { const e = c + 0.2; open = e < CYCLE - 0.5 ? 1 - Math.exp(-(e) * 12) * Math.cos(e * 16) : 1 - sstep(CYCLE - 0.5, CYCLE - 0.1, e) ; if (e > CYCLE) open = 1 - Math.exp(-(e - CYCLE) * 12) * Math.cos((e - CYCLE) * 16); u = clamp(e / 0.5); }
  const kn = opts.state === 'pop' ? 0 : Math.max(0, Math.sin(clamp((c - 1.5) / 0.16) * Math.PI), 0.7 * Math.sin(clamp((c - 1.75) / 0.16) * Math.PI)) * 0.1;
  n('flapL').rotation.z = open * OPEN + kn; n('flapR').rotation.z = -open * OPEN - kn; n('inside').visible = open > 0.02 || kn > 0.005;
  const s = n('sample'); if (s) { s.position.y = mix(0.3, 1.15, 1 - (1 - u) ** 2); s.rotation.y = t * 3; s.scale.setScalar(clamp(0.3 + u) * (1 - sstep(1.75, 2.0, c))+1e-3); s.visible = c < 2.0; }
}
export default {
  id: 'logic_spawner', label: 'Signal Spawner', family: 'Logic', size: [2, 0.36, 2],
  build(opts = {}) {
    const m = new Model(), green = shine(GREEN), white = shine(WHITE, { glow: 0 });
    m.add(lathe([[0.95, 0], [1, 0.1], [0.96, 0.27], [0.84, 0.34], [R + 0.03, TOP], [R + 0.01, 0.08]], { seg: 20, fillet: 0.05, steps: 1, cos: 0.3 }), green, { ao: false, shade: (x, y) => mix(0.78, 1, clamp(y / 0.25)) });
    m.add(new THREE.CircleGeometry(R + 0.03, 20).rotateX(-Math.PI / 2), lit(), { in: m.node('inside'), p: [0, 0.09, 0], ao: false, shadow: false });
    // each leaf is half a disc with half the plus, hinged at the outside
    for (const [name, s] of [['flapL', -1], ['flapR', 1]]) { const f = m.node(name, [s * R, TOP - 0.02, 0]), flip = (o) => (s > 0 ? o : o.map(([x, y, r]) => [-x, y, r]).reverse());
      const half = [[0.008, -R], ...Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (i + 0.3) / 9.0 * Math.PI * 1.04; return [Math.max(0.008, Math.cos(a) * R), Math.sin(a) * R, 0]; }).filter(([x]) => x > 0.02), [0.008, R]].map(([x, y]) => [x, y, 0]);
      const plus = [[0.012, -0.44, 0], [0.14, -0.44], [0.14, -0.14], [0.44, -0.14], [0.44, 0.14], [0.14, 0.14], [0.14, 0.44], [0.012, 0.44, 0]];
      m.add(extrude(flip(half), 0.09, { bevel: 0.02, bseg: 1, steps: 1, round: 0 }).rotateX(-Math.PI / 2), white, { in: f, tone: YELLOW, p: [-s * R, -0.03, 0], ao: false });
      m.add(extrude(flip(plus), 0.06, { bevel: 0.015, bseg: 1, steps: 1, round: 0.04 }).rotateX(-Math.PI / 2), white, { in: f, p: [-s * R, 0.025, 0], ao: false }); }
    if (opts.state === 'pop' && opts.demo !== false) coin(m, 0.42, { in: m.node('sample', [0, 1, 0]) }); // gallery only: the thing that pops out
    const g = m.done({ ao: 0.35 }); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Popping (signal on)', opts: { state: 'pop' } }, { label: 'Shut (waiting)', opts: { state: 'shut' } }],
  hitbox: [{ type: 'cylinder', size: [0.98, TOP], note: 'solid pad, stand on it whether it is shut or open' }],
  notes: 'A low green pad with a round yellow hatch and one big white plus. While it waits something inside knocks now and then. On a signal the hatch bursts open and the new thing pops out. You can always stand on it. The coin is only an example.',
};
