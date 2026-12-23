// Gravity Compass. One idea: a desk globe with a fat arrow hanging inside a glass bubble. However the world is turned, the arrow
// hangs the way gravity pulls. When it points the way the compass was told to watch for, the star on the stand lights up mint.
//
// Nodes: `needle` = the arrow (its +Y points along the pull; the game sets its quaternion), `halo` = the inner gimbal ring (turns
// about Y between its two pins), `lit` = the glowing star, shown while the compass agrees (setLit).
import { Model, TAU, V3, lathe, tube, ball, M } from '../worldkit.js';
import { T, GOLD, enamel, pink, mint, arrow, star, hoop, NAMES, aim, swing } from './_gravitytoys.js';

const CY = 1.27, OR = 0.8; // centre of the globe, radius of the fixed ring
export const setLit = (group, on) => { const l = group.getObjectByName('lit'); if (l) l.visible = !!on; };
export default {
  id: 'gravity_compass', label: 'Gravity Compass', family: 'World effects and gravity', size: [2.3, 2.1, 2.3],
  build(opts = {}) {
    const m = new Model(), en = enamel();
    // stand: a squat bell on a violet skirt
    m.add(lathe([[0, 0], [0.66, 0, 0.04], [0.7, 0.1, 0.05], [0.55, 0.17, 0.04], [0.4, 0.17]], { seg: 24, steps: 2 }), en, { tone: T.violet });
    m.add(lathe([[0.55, 0.15], [0.55, 0.2, 0.04], [0.38, 0.43, 0.08], [0.2, 0.52, 0.05], [0.2, 0.56]], { seg: 22, steps: 2 }), en, { tone: T.porcelain });
    // a fat cradle arm holds the globe left and right, like a desk globe
    const c = [0, CY, 0];
    m.add(tube(hoop(OR + 0.12, 12, Math.PI * 0.99, TAU + Math.PI * 0.01), (v) => 0.075 + 0.075 * Math.sin(v * Math.PI), (v) => 0.1 + 0.03 * Math.sin(v * Math.PI), { seg: 8, rings: 18, up: V3(0, 0, 1), square: 2.8 }), en, { p: c, tone: T.porcelain });
    for (const s of [-1, 1]) { m.add(ball(0.15, 10, 7), en, { p: [s * (OR + 0.12), CY + 0.02, 0], tone: T.violet }); m.add(star(0.13, 0.06), en, { p: [s * (OR + 0.255), CY + 0.02, 0], r: [0, s * Math.PI / 2, 0], ...GOLD }); }
    // fixed ring, with a star at the top
    m.add(tube(hoop(OR), 0.06, 0.085, { closed: true, seg: 6, rings: 32, square: 2.6, up: V3(0, 0, 1) }), en, { p: c, tone: T.violet });
    for (const f of [1, -1]) for (const i of [1]) { const a = i / 4 * TAU; m.add(star(0.12, 0.04), en, { p: [Math.cos(a) * OR, CY + Math.sin(a) * OR, 0.075 * f], r: [0, f > 0 ? 0 : Math.PI, 0], ...GOLD }); }
    // inner ring turns between two pins
    const halo = m.node('halo', c);
    m.add(tube(hoop(0.665), 0.035, 0.06, { closed: true, seg: 6, rings: 32, up: V3(0, 0, 1) }), en, { in: halo, tone: T.porcelain });
    for (const s of [-1, 1]) m.add(ball(0.065, 8, 5), en, { in: halo, p: [0, s * 0.7, 0], tone: T.lilac });
    m.add(ball(0.6, 24, 16), M(0xc9fff0, { kind: 'glass', opacity: 0.2 }), { p: c, shadow: false, ao: false });
    const needle = m.node('needle', c);
    m.add(arrow(-0.44, 0.5, { head: 0.34, shaft: 0.125, at: 0 }), pink(), { in: needle, ao: false });
    m.add(star(0.105, 0.045), en, { in: needle, p: [0, -0.437, 0], r: [Math.PI / 2, 0, 0], ...GOLD, ao: false }); // on its tail: when you see the star, the arrow points away from you
    // the star on the stand: painted while waiting, glowing mint when the arrow agrees
    const lit = m.node('lit');
    for (const f of [0, Math.PI]) { const q = (d) => [0, 0.315 + d * 0.6, (0.462 + d * 0.8) * (f ? -1 : 1)];
      m.add(star(0.165, 0.07), en, { p: q(0), r: [-0.64, f, 0], ...GOLD }); m.add(star(0.19, 0.095), mint(), { in: lit, p: q(0.004), r: [-0.64, f, 0], ao: false }); }
    const g = m.done(); setLit(g, false); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = g.getObjectByName('needle'); g.getObjectByName('halo').rotation.y = 0.9 + t * 0.7;
    if (opts.dir) { aim(n, opts.dir, Math.sin(t * 1.6) * 0.06); setLit(g, opts.lit); return; }
    const T0 = 2.4, i = Math.floor(t / T0), u = t % T0; n.rotation.set(0, 0, Math.PI * (1 + i + swing(u, 4))); setLit(g, i % 2 ? u < 0.2 : u > 0.2);
  },
  variants: [{ label: 'Gravity flips: it follows', opts: {} }, { label: 'Star lit: the way it watches for', opts: { dir: 'up', lit: true } }, ...NAMES.map(([dir, n]) => ({ label: 'Pull is ' + n.toLowerCase(), opts: { dir } }))],
  hitbox: [
    { type: 'cylinder', size: [0.62, 0.42], pos: [0, 0, 0], note: 'stand' },
    { type: 'sphere', size: [0.86], pos: [0, CY, 0], note: 'globe and rings' },
    { type: 'box', size: [2.16, 0.75, 0.3], pos: [0, 0.67, 0], note: 'cradle arm' },
  ],
  notes: 'A desk globe with a fat pink arrow hanging inside a glass bubble. However the world is turned, the arrow points the way gravity pulls now. When that is the way the compass was told to watch for, the star on the stand lights up mint. The inner ring turns slowly. The stand and the globe are solid.',
};
