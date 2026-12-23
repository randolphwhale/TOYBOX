import { Model, M, C, TAU, metreUV, lathe, tube, ring, ball, picture } from '../worldkit.js';
import { POLE, TAN, enamel, padArrow, poleFoot, bobble, pennant, flutter } from './_levelflow.js';

const top = (r) => 0.232 - 0.09 * r * r; // the enamel button is a very shallow dome
const cloth = () => picture('start-pennant', 256, 160, (g, w, h) => {
  g.fillStyle = '#ff7a1a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff3d6'; g.fillRect(0, 0, w * 0.11, h);                                  // hem at the pole
  g.beginPath(); g.moveTo(w * 0.36, 0); g.lineTo(w * 0.5, 0); g.lineTo(w * 0.66, h / 2); g.lineTo(w * 0.5, h); g.lineTo(w * 0.36, h); g.lineTo(w * 0.52, h / 2); g.closePath(); g.fill(); // forward chevron
});

export default {
  id: 'start', label: 'Start', family: 'Level flow', size: [1.4, 0.3, 1.4],
  build() {
    const m = new Model(), e = enamel();
    // plump rim on a darker foot
    m.add(lathe([[0, 0], [0.655, 0], [0.67, 0.06], [0.6, 0.08]], { seg: 36, fillet: 0.02, steps: 1 }), e, { tone: C.blueDark });
    m.add(metreUV(lathe([[0.6, 0.045], [0.7, 0.045], [0.735, 0.13], [0.69, 0.225], [0.565, 0.225], [0.54, 0.12]], { seg: 36, fillet: 0.05, steps: 3 })), e, { tone: C.blue });
    // gold collar, then the enamel button
    m.add(ring(0.195, 0.545, 0.545, 0.028, 0.024, { seg: 6, rings: 36 }), e, { tone: C.gold });
    m.add(metreUV(lathe([[0.525, 0.1], [0.522, 0.195], [0.48, top(0.48)], [0.32, top(0.32), 0], [0.16, top(0.16), 0], [0, top(0)]], { seg: 36, fillet: 0.025, steps: 2 })), e, { tone: C.cream });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; if (i === 5) continue; m.add(ball(0.042, 9, 5, 1, 0.55, 1), e, { tone: C.gold, p: [Math.sin(a) * 0.63, 0.222, Math.cos(a) * 0.63] }); }
    padArrow(m, 0xff7a12, C.blue, top);
    // bent pole, bobble, pennant
    poleFoot(m, 0.2);
    m.add(tube([[POLE[0], 0.24, POLE[1]], [-0.51, 0.62, -0.49], [-0.5, 1.06, -0.54], [-0.43, 1.58, -0.6]], (v) => 0.042 - 0.012 * v, (v) => 0.042 - 0.012 * v, { seg: 9, rings: 12 }), e, { tone: TAN });
    bobble(m, [-0.42, 1.64, -0.608]);
    pennant(m, 'flag', M(0xffffff, { tex: cloth(), glow: 0.28 }), { p: [-0.468, 1.29, -0.567], r: [-0.1, 0, -0.125] });
    for (const [x, y, z] of [[-0.445, 1.47, -0.587], [-0.49, 1.12, -0.547]]) m.add(ring(0, 0.044, 0.044, 0.016, 0.026, { seg: 6, rings: 12, n: 8 }), e, { tone: C.gold, p: [x, y, z], r: [-0.1, 0, -0.125] });
    return m.done();
  },
  animate(group, t) { flutter(group, 'flag', t); },
  hitbox: [{ type: 'cylinder', size: [0.72, 0.23], pos: [0, 0, 0], note: 'the pad, stand on it' }, { type: 'cylinder', size: [0.07, 1.45], pos: [-0.48, 0.23, -0.51], note: 'pole' }],
  notes: 'A plump enamel button with a sculpted arrow that shows which way Pip sets off, and a swallow-tail pennant on a bent pole topped with a bobble like the one on his hat. The pennant flutters. The pad and the pole are solid; the cloth is not.',
};
