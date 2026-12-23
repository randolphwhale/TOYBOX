import { Model, TAU, lathe } from '../worldkit.js';
// Second round, plain: one fat knotted rope hanging from one plump teal arch.
import { shine } from './_plain.js';
import { bar, archPath, ropeMat, hangingRope, hitch, num } from './_p_climb.js';
const X = 1.3, POST = 0.17, RAD = TAU / 360, TEAL = 0x1fdcc4;
const dims = (o = {}) => { const L = num(o.length, 5, 1, 32); return { L, A: Math.max(L + 0.5, num(o.anchor, 7, 1.5, 64)) }; };
export default {
  id: 'climb_rope', label: 'Climbing Rope', family: 'Climbing', size: [2.8, 7, 0.4],
  build(opts = {}) {
    const { L, A } = dims(opts), frame = opts.frame !== false, m = new Model(), rope = ropeMat(), n = m.node('rope', [0, A, 0]);
    if (frame) { m.add(bar(archPath(X, A + 0.1, 0.75, { splay: 0.08 }), POST, undefined, { domes: [false, false] }), shine(TEAL)); m.add(hitch(POST), rope, { p: [0, A + 0.1, 0] }); }
    else m.add(lathe([[0, -0.12], [0.2, -0.1], [0.32, 0.06], [0.32, 0.14], [0, 0.14]], { seg: 12, fillet: 0.03, steps: 1, cos: 0.2 }), shine(TEAL), { p: [0, A, 0] });
    const k = Math.max(0, Math.round((L - 0.4) / 1.1) - 1), gap = (L - 0.4) / (k + 1); // handholds about every 1.1 m
    m.add(hangingRope(L, { knots: Array.from({ length: k }, (_, i) => -L + (i + 1) * gap) }), rope, { in: n, ao: false });
    return m.done({ ao: 0.35, ground: frame });
  },
  // idle sway like the old part (opts.sway degrees), growing now and then into a wide swing
  animate(group, t, { sway = 8 } = {}) {
    const n = group.getObjectByName('rope'), w = TAU / 3, big = 0.5 - 0.5 * Math.cos(t * w / 6), a = (sway * 0.5 + 14 * big * big) * RAD;
    n.rotation.x = a * Math.sin(t * w); n.rotation.z = sway * 0.35 * RAD * Math.sin(t * w + 1.2);
  },
  variants: [{ label: 'Normal', opts: {} }, { label: 'Short', opts: { length: 2.5, anchor: 4 } }, { label: 'Long', opts: { length: 9, anchor: 11 } }, { label: 'No frame', opts: { frame: false } }],
  hitbox: (opts = {}) => { const { L, A } = dims(opts), o = [{ type: 'cylinder', size: [0.45, L], pos: [0, A - L, 0], sensor: true, node: 'rope', climb: 'rope', note: 'grab zone, moves with the rope' }];
    if (opts.frame !== false) o.push(...[-1, 1].map((s) => ({ type: 'box', size: [0.36, A - 0.3, 0.36], pos: [s * (X + 0.02), 0, 0], note: 'post' })), { type: 'box', size: [2.3, 0.34, 0.34], pos: [0, A - 0.07, 0], note: 'beam' }); return o; },
  notes: 'One fat rope with soft knots to hold, tied over a plump teal arch. The rope sways, and it ends in a round knob. The arch is solid and the rope is a grab zone. A longer rope gets more knots.',
};
