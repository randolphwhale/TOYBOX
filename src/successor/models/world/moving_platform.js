import { Model, lathe, extrude, warp, arrowPts, TAU, sstep } from '../worldkit.js';
// Second round, plain: a flying raft. Fat teal rim, honey boards, one arrow, one propeller.
import { shine, boardMat, YELLOW, WHITE } from './_plain.js';
import { dims, round, body, deck, emblem, signSize, machines, small, under } from './_p_platforms.js';
const DROP = -0.2;
export default {
  id: 'moving_platform', label: 'Moving Platform', family: 'Contraptions', size: [3, 0.5, 3],
  build(opts = {}) {
    const [w, d] = dims(opts), corner = round(0.6 * small(w, d)), m = new Model(), k = signSize(w, d), { at, k: q } = machines(w, d), yellow = shine(YELLOW, { glow: 0.3 });
    m.add(body(w, d, corner), shine(0x1fc4b4), { shade: under }); m.add(deck(w, d, corner), boardMat());
    m.add(emblem(arrowPts(1.7 * k, 1.8 * k, 0.46), { round: 0.08 * k, steps: 2 }), shine(WHITE), { in: m.node('heading'), r: [0, Math.PI, 0], ao: false, shadow: false });
    const blade = warp(extrude([[0.1, -0.1], [0.75, -0.24, 0.12], [0.95, 0, 0.12], [0.75, 0.24, 0.12], [0.1, 0.1]], 0.09, { bevel: 0.03, bseg: 1, steps: 1 }), (v) => { const y = v.y, z = v.z, a = 0.5; v.y = z * Math.cos(a) + y * Math.sin(a); v.z = z * Math.sin(a) - y * Math.cos(a); }, 0.4);
    at.forEach(([x, z], i) => { const n = m.node('propeller' + i, [x, DROP, z]);
      m.add(lathe([[0, -0.2], [0.17, -0.14], [0.2, 0], [0.13, 0.22]], { seg: 8, fillet: 0, cos: 0 }), yellow, { in: n, ao: false, shade: under });
      for (let b = 0; b < 3; b++) m.add(blade, yellow, { in: n, r: [0, b / 3 * TAU, 0], s: [q, 1, q], ao: false, shade: under }); });
    return m.done({ ground: false, ao: 0.35 });
  },
  animate(g, t) { // the arrow swings round just before the raft turns back
    g.traverse((o) => { if (o.name.startsWith('propeller')) o.rotation.y = t * TAU; });
    const u = ((t % 6) + 6) % 6, h = g.getObjectByName('heading'); h.rotation.y = Math.PI * (sstep(2.4, 3, u) + sstep(5.4, 6, u));
  },
  variants: [{ label: 'Standard 3 x 3 m', opts: {} }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5] } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, 0.5, d], note: 'solid, stand on it. The propeller underneath is harmless' }]; },
  notes: 'A little flying raft: a fat teal rim, honey boards and one big arrow. The arrow swings round to show where the raft goes next, and a yellow propeller spins underneath. The deck is flat, and a bigger raft gets more boards, not wider ones.',
};
