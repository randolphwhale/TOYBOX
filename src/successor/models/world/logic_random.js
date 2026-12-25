import { THREE, Model, rbox, clamp } from '../worldkit.js';
import { INK, RED } from './_plain.js';
// RANDOMISER: one big die. A signal throws it; the number on top says which arrow lights, counted from the left.
import { logicBody, logicHitbox, setLit, toy, LOGIC } from './_p_logic.js';
const S = 0.5, SLOPE = 0.2166, Q = Math.PI / 2, count = (o) => clamp(Math.round(o.outputs ?? 2), 2, 4), Y = 0.41, Z = -0.12, SPIN = 0.35;
const P = 0.13, TWO = [[-P, P], [P, -P]], FOUR = [...TWO, [P, P], [-P, -P]], PIPS = [[[0, 0]], TWO, [...TWO, [0, 0]], FOUR, [...FOUR, [0, 0]], [...FOUR, [-P, 0], [P, 0]]];
const SIDE = [[-Q, 0, 0], [0, 0, 0], [0, Q, 0], [0, -Q, 0], [0, Math.PI, 0], [Q, 0, 0]]; // turns +Z to the side of 1..6: top, front, right, left, back, bottom
const TOP = [[0, 0], [-Q, 0], [0, Q], [0, -Q], [Q, 0]]; // [x, z] turn that brings 1..5 to the top
export default {
  id: 'logic_random', label: 'Randomiser', family: 'Logic', size: [1.5, 0.9, 1.3],
  build(o = {}) {
    const n = count(o), m = new Model(); logicBody(m, { color: LOGIC.random, w: 1.5, inputs: 0, outputs: n });
    if (n === 4) for (let i = 0; i < 4; i++) m.root.getObjectByName('out' + i).scale.setScalar(0.88);
    const seat = m.node('seat', [0, Y, Z], m.root, [SLOPE, SPIN, 0]), die = m.node('die', [0, S / 2, 0], seat); seat.rotation.order = 'XYZ';
    m.add(rbox(S, S, S, 0.09, { seg: 2 }), toy(), { in: die, p: [0, -S / 2, 0], tone: 0xffffff, ao: false });
    PIPS.forEach((l, i) => { for (const [x, y] of l) m.add(new THREE.CircleGeometry(i ? 0.052 : 0.095, i ? 8 : 12).translate(x, y, S / 2 + 0.004), toy(), { in: die, r: SIDE[i], tone: i ? INK : RED, ao: false }); });
    return m.done({ ao: 0.35 });
  },
  // opts.pick = 0.. (-1 none), opts.on = false when the signal is over, opts.spin = 1..0 the throw still to go. Without pick it plays a demo.
  animate(g, t, o = {}) {
    const n = count(o); let pick, on, spin;
    if (o.pick != null) { pick = o.pick; on = pick >= 0 && o.on !== false; spin = clamp(o.spin || 0); }
    else { const L = [0, 2, 1, 3, 0, 1, 3, 2], T = 2.6, i = Math.floor(t / T), f = t - i * T; pick = L[((i % 8) + 8) % 8] % n; spin = clamp(1 - f / 0.9); on = f > 0.95 && f < 2.3; }
    if (spin > 0) on = false;
    const [x, z] = TOP[pick < 0 ? 4 : pick], D = g.getObjectByName('die'), k = 1 - spin, hop = k < 0.7 ? Math.sin(k / 0.7 * Math.PI) * 0.62 : Math.sin((k - 0.7) / 0.3 * Math.PI) * 0.1, e = k < 0.7 ? 1 - k / 0.7 : 0;
    D.rotation.order = 'YXZ'; D.rotation.set(x + e * Math.PI * 4, e * Math.PI * 2, z); D.position.y = S / 2 + (spin > 0 ? hop : 0);
    for (let i = 0; i < n; i++) setLit(g, 'out' + i, on && pick === i);
  },
  variants: [{ label: 'Waiting', opts: { pick: -1 } }, { label: 'One: the first arrow', opts: { pick: 0 } }, { label: 'In the air', opts: { pick: 1, spin: 0.62 } }, { label: 'Three arrows, two', opts: { outputs: 3, pick: 1 } }, { label: 'Four arrows, four', opts: { outputs: 4, pick: 3 } }],
  hitbox: () => [...logicHitbox({ w: 1.5, outputs: 2 }), { type: 'box', size: [S, S, S], pos: [0, Y, Z], rot: [SLOPE, SPIN, 0], note: 'die' }],
  notes: 'A big white die. A signal throws it into the air, and the number it lands on says which arrow lights, counted from the left. It can have two, three or four arrows.',
};
