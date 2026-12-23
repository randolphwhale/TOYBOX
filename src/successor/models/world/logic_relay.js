import { Model, V3, tube } from '../worldkit.js';
import { SKY } from './_plain.js';
// RELAY: two links of a chain. The signal lights the first link, which tugs the second.
import { logicBody, logicHitbox, signals, applySignals, toy, LAMP, LOGIC } from './_p_logic.js';
const L = 0.1, R = 0.18, T = 0.085, ROLL = 0.55, Y = 0.18;
const link = () => tube(Array.from({ length: 12 }, (_, i) => { const a = (i + 0.5) / 12 * Math.PI * 2, s = Math.sin(a); return V3(Math.cos(a) * R, s * R + Math.sign(s) * L, 0); }), T, T, { seg: 6, rings: 20, closed: true, up: V3(0, 0, 1) });
export default {
  id: 'logic_relay', label: 'Relay box (channel to channel)', family: 'Logic', size: [1.1, 0.6, 1.1],
  build(o = {}) {
    const m = new Model(), B = logicBody(m, { color: LOGIC.relay, w: 1.05, inputs: 0, invert: o.invert });
    m.add(link(), LAMP.off(), { in: m.node('in0', [0, Y, 0.12], B.face, [0, ROLL, 0]), ao: false });
    m.add(link(), toy(), { in: m.node('link', [0, -Y, 0.12], B.face, [0, -ROLL, 0]), tone: o.outColors?.[0] ?? SKY, ao: false });
    return m.done({ ao: 0.35 });
  },
  animate(g, t, o = {}) {
    const s = signals(t, o, { inputs: 1 }), q = s.since < 1 ? Math.exp(-s.since * 5) * Math.sin(s.since * 22) * 0.06 : 0; applySignals(g, s);
    g.getObjectByName('in0').position.y = Y + q; g.getObjectByName('link').position.y = -Y + q * 0.8;
  },
  variants: [{ label: 'No signal', opts: { a: false } }, { label: 'Signal passed on', opts: { a: true } }, { label: 'Inverted, no signal', opts: { a: false, invert: true } }, { label: 'Second link in its channel colour', opts: { a: true, outColors: [0x5fd24a] } }],
  hitbox: () => logicHitbox({ w: 1.05, symbol: [0.46, 0.24, 0.92] }),
  notes: 'Two fat chain links, because this part links one signal channel to another. The first link lights with the signal and tugs the second, and the arrow lights. The second link can take the colour of the channel it sends to.',
};
