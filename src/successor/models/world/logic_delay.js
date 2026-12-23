import { Model, lathe, clamp, sstep, mix } from '../worldkit.js';
import { shine } from './_plain.js';
// DELAY: a signal turns the hourglass over; when the sand has run through, the arrow follows.
import { logicBody, logicHitbox, setLit, LAMP, LOGIC } from './_p_logic.js';
const Y = 0.76, Z = -0.1, HALF = 0.36, R = 0.25; // middle of the glass, half its height, its radius
const sandY = 0.25; // the sand reaches from the neck this far into a full bulb
export default {
  id: 'logic_delay', label: 'Delay box', family: 'Logic', size: [1.3, 0.6, 1.2],
  build(o = {}) {
    const m = new Model(); logicBody(m, { color: LOGIC.delay, inputs: 0, invert: o.invert });
    const g = m.node('glass', [0, Y, Z]), caps = m.node('in0', [0, 0, 0], g);
    for (const s of [0, Math.PI]) m.add(lathe([[0, -HALF], [0.3, -HALF], [0.3, -HALF + 0.1], [0, -HALF + 0.1]], { seg: 14, fillet: 0.035, steps: 1 }), LAMP.off(), { in: caps, r: [s, 0, 0], ao: false });
    m.add(lathe([[R - 0.02, -0.27], [R + 0.02, -0.16, 0.08], [0.07, 0, 0.05], [R + 0.02, 0.16, 0.08], [R - 0.02, 0.27]], { seg: 14, steps: 2, cos: -1 }), shine(0xdff6ff, { opacity: 0.34, reflect: 0.02, glow: 0.3, rim: 0.6 }), { in: g, ao: false });
    // sand: a cone standing on its tip in the upper bulb, a heap in the lower one
    const sand = shine(0xff5a6a, { glow: 0.3 });
    m.add(lathe([[0, 0.02], [R - 0.025, 0.15, 0.05], [R - 0.045, sandY, 0.02], [0, sandY]], { seg: 12, steps: 1 }), sand, { in: m.node('sandTop', [0, 0, 0], g), ao: false });
    m.add(lathe([[R - 0.045, 0], [R - 0.025, 0.1, 0.04], [0.06, 0.22, 0.06], [0, 0.23]], { seg: 12, steps: 1 }), sand, { in: m.node('sandLow', [0, -0.265, 0], g), ao: false });
    return m.done({ ao: 0.35 });
  },
  // opts.a = input, opts.k = 0..1 how much sand has run since the last change. Without them it plays a demo.
  animate(g, t, o = {}) {
    let a, k, turn = 1;
    if (o.a != null || o.k != null) { a = !!o.a; k = clamp(o.k ?? 1); }
    else { const q = ((t % 6) + 6) % 6, h = q % 3; a = q < 3; turn = sstep(0, 0.45, h); k = clamp((h - 0.45) / 1.9); }
    const out = (k >= 1) === a, G = g.getObjectByName('glass'), T = g.getObjectByName('sandTop'), L = g.getObjectByName('sandLow');
    if (turn < 0.5) k = 1; // the turn starts with the sand run through: the full bulb goes up
    G.rotation.z = turn < 0.5 ? turn * Math.PI : (turn - 1) * Math.PI; G.position.y = Y + 0.16 * Math.sin(turn * Math.PI);
    const up = Math.cbrt(1 - k), low = mix(0.05, 1, Math.pow(k, 0.7)); T.scale.setScalar(Math.max(0.001, up)); T.visible = up > 0.02; L.scale.set(mix(0.75, 1, Math.min(1, k * 4)), low, mix(0.75, 1, Math.min(1, k * 4)));
    setLit(g, 'in0', a); setLit(g, 'out0', out !== !!o.invert);
  },
  variants: [{ label: 'Waiting', opts: { a: false, k: 1 } }, { label: 'Signal in, sand running', opts: { a: true, k: 0.45 } }, { label: 'Time up, signal out', opts: { a: true, k: 1 } }, { label: 'Inverted, waiting', opts: { a: false, k: 1, invert: true } }],
  hitbox: () => [...logicHitbox({}), { type: 'cylinder', size: [0.3, 2 * HALF], pos: [0, Y - HALF, Z], note: 'hourglass' }],
  notes: 'An hourglass on the box. A signal lights its ends and turns it over, and the arrow lights when the sand has run through. When the signal stops it turns over again, so the arrow goes dark just as late.',
};
