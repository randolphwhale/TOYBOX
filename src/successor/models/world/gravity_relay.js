// Orbit Relay. One idea: a little orrery threaded on a fat arrow. Three toy planets whirl round the glowing core, and the arrow
// through the middle says which way you will fall when you fly through.
//
// The piece floats: its origin is the CENTRE, as in the old part (the game measures the trigger from there).
// Nodes: `needle` = everything that points (its +Y is the pull; the game sets its quaternion) and, inside it, `halo` = hub, arms and
// planets (turns about the arrow), `core` = the glowing ball (may pulse).
import { Model, TAU, V3, THREE, lathe, tube, ball } from '../worldkit.js';
import { T, GOLD, enamel, pink, mint, arrow, star, hoop, NAMES, aim, swing } from './_gravitytoys.js';

const R = 0.78, CORE = -0.2; // radius of the orbit; the core and the orbit sit behind the middle, so the arrowhead is always in clear view
export default {
  id: 'gravity_relay', label: 'Orbit Relay', family: 'World effects and gravity', size: [2, 2, 2],
  build(opts = {}) {
    const m = new Model(), en = enamel(), pk = pink(), mi = mint(), needle = m.node('needle'), I = { in: needle };
    // arrow: head above the core, tail below it with a porcelain foot and a star you see from behind
    m.add(arrow(-0.76, 1.0, { head: 0.43, shaft: 0.15, at: 0.24 }), pk, I);
    m.add(lathe([[0, -0.7], [0.2, -0.7, 0.04], [0.23, -0.62, 0.04], [0.21, -0.52, 0.04], [0.1, -0.5]], { seg: 16, steps: 2 }), en, { ...I, p: [0, CORE + 0.04, 0], tone: T.violet });
    m.add(star(0.19, 0.06), en, { ...I, p: [0, CORE - 0.655, 0], r: [Math.PI / 2, 0, 0], ...GOLD });
    m.add(ball(0.33, 18, 12), mi, { in: m.node('core', [0, CORE, 0], needle) });
    // the turning part: a violet belt on the core, three swept arms, the orbit ring, and the planets on their pegs
    const halo = m.node('halo', [0, CORE, 0], needle), H = { in: halo };
    m.add(lathe([[0.3, -0.09], [0.39, -0.075, 0.03], [0.39, 0.075, 0.03], [0.3, 0.09]], { seg: 22, steps: 1 }), en, { ...H, tone: T.violet });
    m.add(tube(hoop(R).map(([x, y]) => [x, 0, y]), 0.045, 0.045, { closed: true, seg: 6, rings: 30 }), en, { ...H, tone: T.porcelain });
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU, at = (r, d) => [Math.cos(a - d) * r, 0, Math.sin(a - d) * r];
      m.add(tube([at(0.36, 0.75), at(0.5, 0.5), at(0.66, 0.2), at(R, 0)], (v) => 0.085 - 0.03 * v, 0.055, { seg: 7, rings: 6 }), en, { ...H, tone: T.violet });
      const p = [Math.cos(a) * R, 0, Math.sin(a) * R];
      if (i === 0) { m.add(ball(0.25, 14, 16), en, { ...H, p, r: [0.35, 0, 0.3], tone: T.lilac, shade: (x, y) => (y > 0.17 || (y < 0.02 && y > -0.12) ? 0.36 : 1.15) }); m.add(tube(hoop(0.36).map(([x, y]) => [x, 0, y]), 0.06, 0.03, { closed: true, seg: 6, rings: 20 }), en, { ...H, p, r: [0.35, 0, 0.3], ...GOLD }); }
      if (i === 1) { // a porcelain moon with three round craters
        m.add(ball(0.2, 14, 10), en, { ...H, p, tone: T.porcelain });
        for (const [u, w, r] of [[-0.5, 0.5, 0.085], [0.5, 0.15, 0.07], [0.1, -0.6, 0.075], [2.4, 0.2, 0.085], [3.4, -0.4, 0.07], [4.3, 0.4, 0.08]]) { const d = V3(Math.cos(a + u) * Math.cos(w), Math.sin(w), Math.sin(a + u) * Math.cos(w)), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), d), 'YXZ'); m.add(ball(r, 9, 5, 1, 1, 0.22), en, { ...H, p: [p[0] + d.x * 0.19, d.y * 0.19, p[2] + d.z * 0.19], r: [e.x, e.y, e.z], tone: T.lilac }); }
      }
      if (i === 2) m.add(ball(0.16, 12, 9), en, { ...H, p, ...GOLD });
    }
    const g = m.done({ ground: false }); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = g.getObjectByName('needle'); g.getObjectByName('halo').rotation.y = t * 1.7; g.getObjectByName('core').scale.setScalar(1 + 0.03 * Math.sin(t * 4));
    if (opts.dir) { aim(n, opts.dir, Math.sin(t * 1.5) * 0.04); return; }
    const T0 = 2.4, i = Math.floor(t / T0); n.rotation.set(0, 0, Math.PI * (1 + i + swing(t % T0 - 0.08, 4)));
  },
  variants: [{ label: 'Flown through: it flips', opts: {} }, ...NAMES.map(([dir, n]) => ({ label: 'Next pull: ' + n.toLowerCase(), opts: { dir } }))],
  hitbox: [{ type: 'sphere', size: [1.4], pos: [0, 0, 0], sensor: true, note: 'touch only: fly through anywhere near it' }],
  notes: 'A floating toy orrery threaded on a fat pink arrow. Three little planets whirl round the glowing core, and the arrow shows which way you will fall when you fly through. The whole thing tips to point any of six ways. Nothing on it is solid, so it never knocks you off course.',
};
