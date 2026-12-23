// PULSE box: a heart shaped drum and one mallet. However long the input stays lit, the mallet comes down once: one thump, one short flash.
// Nodes: mallet (turns about X at its hinge: 0 = resting on the skin), drum (squashes), skin (lamp, lit with the nose).
// Game: opts.a = input, opts.hit = 0..1 (1 at the thump, fading out over the pulse length). Without them it plays a demo.
import { Model, C, ball, lathe, tube, V3, skinGrid, roundPath, heartPts, clamp, sstep, mix, rbox } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, LIDS, paint } from './_logic.js';
import { finish, lamps, loop } from './_logictime.js';

const BOX = { lid: LIDS.pulse, w: 1.3, d: 1.1, inputs: 1, outputs: 1 }, TILT = 0.3, UP = -0.95, SPENT = -0.3;
// turned like a pot, but heart shaped: profile of [inset from the rim, y, fillet], tip towards +Z
const TIP = 0.37, OUT = heartPts(1, 26).map(([x, y]) => [x * 0.86, -y * 0.8]).map(([x, z]) => [x, z > TIP - 0.08 ? TIP - 0.08 + 0.08 * Math.tanh((z - TIP + 0.08) / 0.08) : z]);
const heart = (prof, o) => { const L = roundPath(prof, 0.03, 1, false); return skinGrid(OUT.length, L.length - 1, (u, v) => { const [q, y] = L[Math.round(v * (L.length - 1))], [x, z] = OUT[Math.round(u * OUT.length) % OUT.length], k = 1 - q / 0.4; return V3(x * k, y, z * k); }, o); };
export default {
  id: 'logic_pulse', label: 'Pulse box', family: 'Logic', size: [1.3, 0.6, 1.2],
  build(o = {}) {
    const m = new Model(), P = paint(), B = logicBase(m, { ...BOX, ...o });
    const lie = [TILT, 0, 0], drum = m.node('drum', [0, B.top - 0.02, B.cz + 0.02]), skin = m.node('skin', [0, 0, 0], drum), at = [0, 0.065, 0];
    // heart shell, two cream hoops, and the skin swelling out of the top hoop
    m.add(heart([[0.04, 0.03], [0.055, 0.12], [0.04, 0.21]]), P, { in: drum, p: at, r: lie, tone: 0xa22be0 });
    for (const y of [0, 0.19]) m.add(heart([[0.05, y, 0], [0.012, y, 0.02], [0, y + 0.04, 0.03], [0.012, y + 0.08, 0.02], [0.06, y + 0.08, 0]], { capA: !y }), P, { in: drum, p: at, r: lie, tone: 0xfff0cf });
    m.add(heart([[0.05, 0.25], [0.06, 0.285, 0.03], [0.16, 0.318, 0.04], [0.3, 0.325]], { capB: true }), LAMP.off(), { in: skin, p: at, r: lie, ao: false });
    for (const x of [-1, 1]) m.add(lathe([[0.1, 0], [0.085, 0.06], [0.08, 0.16]], { seg: 10, fillet: 0.02, steps: 1 }), P, { p: [x * 0.21, B.top - 0.01, B.cz - 0.12], tone: 0xa22be0 }); // feet under the lobes
    // the mallet on its hinge at the back
    for (const x of [-1, 1]) m.add(rbox(0.07, 0.36, 0.12, 0.03, { seg: 1 }), P, { p: [x * 0.085, B.top - 0.03, B.cz - 0.3], tone: 0xfff0cf });
    const mal = m.node('mallet', [0, B.top + 0.27, B.cz - 0.3]);
    m.add(lathe([[0, -0.15], [0.045, -0.15], [0.045, 0.15], [0, 0.15]], { seg: 9, fillet: 0.015, steps: 1 }), P, { in: mal, r: [0, 0, Math.PI / 2], tone: 0xa22be0, ao: false });
    m.add(tube([[0, 0, 0], [0, 0.09, 0.14], [0, 0.13, 0.31]], 0.03, 0.03, { seg: 8, rings: 4 }), P, { in: mal, tone: 0xffc676, ao: false });
    m.add(ball(0.13, 12, 8, 1, 0.92, 1), P, { in: mal, p: [0, 0.135, 0.36], tone: C.white, ao: false });
    m.add(lathe([[0.121, -0.03], [0.132, -0.03], [0.132, 0.03], [0.121, 0.03]], { seg: 12, fillet: 0, steps: 1 }), P, { in: mal, p: [0, 0.135, 0.36], tone: 0xff3f7a, ao: false });
    return finish(m);
  },
  animate(g, t, o = {}) {
    let a, hit, rot;
    if (o.a != null || o.hit != null) { a = !!o.a; hit = clamp(o.hit ?? 0); rot = hit > 0.6 ? 0 : a ? mix(SPENT, 0, hit / 0.6) : UP; }
    else { // input lit for a long 2.6 s, one flash of half a second, then dark and wound up again
      const q = loop(t, 4.4); a = q < 2.6; hit = q > 0.14 && q < 0.64 ? 1 - (q - 0.14) / 0.5 : 0;
      rot = q < 0.14 ? mix(UP, 0, (q / 0.14) ** 2) : q < 2.6 ? mix(0, SPENT, sstep(0.24, 0.5, q)) + Math.max(0, 1 - Math.abs(q - 0.62) / 0.14) * 0.06 : mix(SPENT, UP, sstep(2.7, 3.2, q)) - Math.sin(clamp((q - 3.2) / 0.5) * 6.28) * 0.04;
    }
    g.getObjectByName('mallet').rotation.x = rot;
    const b = hit > 0 ? Math.sin((1 - hit) * 14) * hit * 0.13 - (hit > 0.93 ? 0.1 : 0) : 0; g.getObjectByName('drum').scale.set(1 - b * 0.35, 1 + b, 1 - b * 0.35);
    lamps(g, a, 'in0'); lamps(g, (hit > 0) !== !!o.invert, 'out0', 'skin');
  },
  variants: [
    { label: 'Ready, input off', opts: { a: false, hit: 0 } }, { label: 'Thump! Output lit for a moment', opts: { a: true, hit: 1 } }, { label: 'Input still lit, already quiet', opts: { a: true, hit: 0 } },
    { label: 'Inverted, ready', opts: { a: false, hit: 0, invert: true } },
  ],
  hitbox: () => logicHitbox({ ...BOX, symbol: [0.84, 0.42, 0.74] }),
  notes: 'A heart shaped drum with one mallet. When the input lights, the mallet thumps once and the heart and the nose flash for a moment, however long the input stays lit. It winds up again when the input goes dark. The box and drum are solid.',
};
