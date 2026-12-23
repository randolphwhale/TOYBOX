// Gravity Compass, second round. A snow globe with an arrow inside.
// Nodes: `needle` = the arrow (+Y along the pull; the game sets its quaternion), `lit` = the glowing star, shown while the compass agrees (setLit).
import { Model, M, lathe, ball, extrude, starPts, sstep } from '../worldkit.js';
import { shine, BLUE, WHITE, YELLOW } from './_plain.js';
import { pink, arrow, aim, swing } from './_p_gravitydial.js';
const CY = 1.31, R = 0.76;
export const setLit = (g, on) => { for (const [n, v] of [['lit', on], ['unlit', !on]]) { const l = g.getObjectByName(n); if (l) l.visible = !!v; } };
export default {
  id: 'gravity_compass', label: 'Gravity Compass', family: 'World effects and gravity', size: [2.3, 2.1, 2.3],
  build(opts = {}) {
    const m = new Model();
    m.add(lathe([[0.86, 0], [0.88, 0.14], [0.6, 0.66], [0.5, 0.72], [0, 0.6]], { seg: 16, fillet: 0.1, steps: 1, cos: 0.2 }), shine(BLUE), { shade: (x, y) => 0.86 + 0.14 * sstep(0, 0.5, y) });
    m.add(ball(R, 16, 10), M(0xbfeeff, { kind: 'glass', opacity: 0.3 }), { p: [0, CY, 0], shadow: false, ao: false });
    m.add(arrow(1.1), pink(), { in: m.node('needle', [0, CY, 0]), ao: false });
    const s = extrude(starPts(0.23, 0.13), 0.12, { bevel: 0.035, round: 0, steps: 1, bseg: 1 });
    for (const [n, mat, k] of [['unlit', shine(WHITE), 1], ['lit', shine(YELLOW, { glow: 0.6 }), 1.25]]) m.add(s, mat, { in: m.node(n, [0, 0.36, 0.78], m.root, [-0.49, 0, 0]), s: k, ao: false });
    const g = m.done({ ao: 0.35 }); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = g.getObjectByName('needle');
    if (opts.dir) { aim(n, opts.dir, Math.sin(t * 1.6) * 0.06); setLit(g, opts.lit); return; }
    const T0 = 2.4, i = Math.floor(t / T0), u = t % T0; n.rotation.set(0, 0, Math.PI * (1 + i + swing(u))); setLit(g, i % 2 ? u < 0.2 : u > 0.2);
  },
  variants: [{ label: 'Gravity flips: it follows', opts: {} }, { label: 'Star lit: the way it watches for', opts: { dir: 'up', lit: true } }, { label: 'Pull is down', opts: { dir: 'down' } }, { label: 'Pull is right', opts: { dir: 'right' } }],
  hitbox: [{ type: 'cylinder', size: [0.8, 0.6], pos: [0, 0, 0], note: 'foot' }, { type: 'sphere', size: [R], pos: [0, CY, 0], note: 'glass ball' }],
  notes: 'A snow globe with a fat pink arrow inside. The arrow always points the way gravity pulls now. When that is the way the compass was told to watch for, the white star on the foot lights up yellow. The foot and the glass are solid.',
};
