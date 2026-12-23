// TIMER box: a wind up alarm clock that runs by itself. The hand goes round; while it is over the lamp wedge the bells, the wedge and the nose are lit.
// Nodes: hand, key (turn about Z), clock (rocks when it rings), bells (lamps: both bells and the wedge), hammer (rattles between the bells).
// opts.mode 'clock' | 'countdown', opts.duty 0.05..0.95 (size of the wedge), opts.gated (adds the input socket).
// Game: opts.ph = 0..1 where the hand is, opts.a = input when gated, opts.ring = countdown finished. Without ph it runs by itself.
import { Model, TAU, ball, lathe, tube, extrude, clamp, mix, rbox } from '../worldkit.js';
import { logicBase, logicHitbox, LAMP, LIDS, paint } from './_logic.js';
import { finish, lamps, loop } from './_logictime.js';

const BASE = { lid: LIDS.timer, w: 1.3, d: 1.1, outputs: 1 }, R = 0.34, LEAN = -0.42, PERIOD = 2.4, box = (o) => ({ ...BASE, inputs: +(!!o.gated || o.mode === 'countdown') });
const duty = (o) => clamp(o.duty ?? 0.35, 0.05, 0.95);
export default {
  id: 'logic_timer', label: 'Timer box', family: 'Logic', size: [1.3, 0.8, 1.2],
  build(o = {}) {
    const m = new Model(), P = paint(), B = logicBase(m, { ...box(o), ...o }), count = o.mode === 'countdown', CASE = 0xff6470, ao = false;
    const ck = m.node('clock', [0, B.top, B.cz + 0.05], m.root, [LEAN, 0, 0]), cy = R + 0.09, face = [Math.PI / 2, 0, 0], at = (z) => [0, cy, z];
    // case: a fat round tin with a cream dial let into its rolled rim
    m.add(lathe([[0, -0.13], [R * 0.62, -0.13, 0.05], [R * 0.92, -0.1, 0.04], [R, -0.04, 0.05], [R, 0.1, 0.03], [R - 0.055, 0.1, 0.02], [R - 0.06, 0.06, 0]], { seg: 24, steps: 1 }), P, { in: ck, p: at(0), r: face, tone: CASE, ao });
    m.add(lathe([[R - 0.05, 0.064], [0, 0.064]], { seg: 24, fillet: 0 }), P, { in: ck, p: at(0), r: face, tone: 0xfff6dd, ao });
    for (const s of [-1, 1]) m.add(tube([[s * 0.17, 0.15, 0], [s * 0.26, -0.01, 0.02]], (v) => 0.05 + v * 0.012, (v) => 0.05 + v * 0.012, { seg: 7, rings: 1 }), P, { in: ck, tone: 0xfff0cf, ao });
    m.add(rbox(0.3, 0.2, 0.16, 0.05, { seg: 1 }), P, { p: [0, B.top - 0.03, B.cz - 0.16], tone: 0xfff0cf }); // the wedge block it leans on
    // hour marks, and the lamp wedge that says how long the output stays lit
    const bells = m.node('bells', at(0), ck), wedge = bells, r1 = 0.265;
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4; if (i || !count) m.add(ball(0.026, 7, 4, 1, 1, 0.5), P, { in: ck, p: [Math.sin(a) * 0.235, cy + Math.cos(a) * 0.235, 0.066], tone: 0x3d57b8, ao }); }
    if (count) m.add(ball(0.075, 12, 6, 1, 1, 0.35), LAMP.off(), { in: wedge, p: [0, 0.21, 0.07], ao });
    else { const D = duty(o), n = Math.max(3, Math.round(D * 18)), pts = [[0, 0, 0]]; for (let i = n; i >= 0; i--) { const a = i / n * D * TAU; pts.push([Math.sin(a) * r1, Math.cos(a) * r1, 0]); } m.add(extrude(pts, 0.03, { bevel: 0.01, bseg: 1 }), LAMP.off(), { in: wedge, p: [0, 0, 0.07], ao }); }
    const hand = m.node('hand', at(0.105), ck);
    m.add(extrude([[-0.035, -0.07, 0.03], [0.035, -0.07, 0.03], [0.022, 0.14, 0], [0.06, 0.14, 0.01], [0, 0.25, 0.015], [-0.06, 0.14, 0.01], [-0.022, 0.14, 0]], 0.03, { bevel: 0.01, bseg: 1, steps: 1 }), P, { in: hand, tone: 0x3046a8, ao });
    m.add(ball(0.05, 8, 5, 1, 1, 0.7), P, { in: hand, p: [0, 0, 0.01], tone: CASE, ao });
    // two bells and the hammer between them
    for (const s of [-1, 1]) {
      const r = [0, 0, -s * 0.62], u = (d) => [Math.sin(s * 0.62) * d, Math.cos(0.62) * d, 0], up = (d) => { const q = u(d); return [q[0], q[1] + cy, 0]; };
      m.add(tube([u(R - 0.03), u(R + 0.08)], 0.028, 0.028, { seg: 6, rings: 1 }), P, { in: ck, p: at(0), tone: 0xfff0cf, ao });
      m.add(lathe([[0, 0.02], [0.13, 0], [0.148, 0], [0.148, 0.03], [0.115, 0.1, 0.06], [0, 0.135]], { seg: 12, fillet: 0.012, steps: 1 }), LAMP.off(), { in: bells, p: u(R + 0.045), r, ao });
      m.add(ball(0.032, 7, 5), P, { in: ck, p: up(R + 0.185), tone: 0xfff0cf, ao });
    }
    const ham = m.node('hammer', at(0), ck);
    m.add(tube([[0, R - 0.04, 0], [0, R + 0.13, 0]], 0.02, 0.02, { seg: 6, rings: 1 }), P, { in: ham, tone: 0x3046a8, ao }); m.add(ball(0.048, 8, 5, 1.25, 1, 1), P, { in: ham, p: [0, R + 0.14, 0], tone: 0x3046a8, ao });
    // wind up key in the back
    const key = m.node('key', at(-0.12), ck);
    m.add(tube([[0, 0, 0.02], [0, 0, -0.1]], 0.026, 0.026, { seg: 7, rings: 1 }), P, { in: key, tone: 0xffc93a, ao });
    m.add(extrude([[-0.17, -0.075, 0.07], [0, -0.03, 0.02], [0.17, -0.075, 0.07], [0.17, 0.075, 0.07], [0, 0.03, 0.02], [-0.17, 0.075, 0.07]], 0.045, { bevel: 0.015, bseg: 1, steps: 2 }), P, { in: key, p: [0, 0, -0.1], tone: 0xffc93a, ao });
    return finish(m);
  },
  animate(g, t, o = {}) {
    const count = o.mode === 'countdown', D = duty(o); let ph, on, a = o.a;
    if (count) { const q = loop(t, 4); a ??= q < 3.4; ph = o.ph ?? clamp(q / 2.8); on = o.ring ?? (o.ph != null ? ph >= 1 : q > 2.8 && q < 3.4); if (o.ph == null && q > 3.4) ph = 1 + (q - 3.4) / 0.6; }
    else { a ??= true; ph = a || !o.gated ? o.ph ?? loop(t / PERIOD, 1) : 0; on = (a || !o.gated) && ph < D; }
    // the hand steps like a second hand: a soft tick eight times round
    const s = ph * 8, f = Math.floor(s) + clamp((s - Math.floor(s)) * 3.2), live = o.ph == null && !(o.gated && !a);
    g.getObjectByName('hand').rotation.z = -TAU * (live ? mix(ph, f / 8, 0.75) : ph); g.getObjectByName('key').rotation.z = live ? t * 1.6 : 0;
    const r = on ? Math.sin(t * 46) : 0; g.getObjectByName('hammer').rotation.z = r * 0.16; g.getObjectByName('clock').rotation.z = on ? Math.sin(t * 23) * 0.025 : 0;
    lamps(g, !!a, 'in0'); lamps(g, on !== !!o.invert, 'out0'); lamps(g, on, 'bells');
  },
  variants: [
    { label: 'Running by itself', opts: {} }, { label: 'Ringing, output lit', opts: { ph: 0.15 } }, { label: 'Between rings, output off', opts: { ph: 0.62 } }, { label: 'Longer rings', opts: { duty: 0.7, ph: 0.4 } },
    { label: 'Only while the input is lit, stopped', opts: { gated: true, a: false } }, { label: 'Countdown, running', opts: { mode: 'countdown', a: true, ph: 0.6 } }, { label: 'Countdown, finished', opts: { mode: 'countdown', a: true, ph: 1 } },
  ],
  hitbox: (o = {}) => logicHitbox({ ...box(o), symbol: [0.72, 0.92, 0.56], cz: -0.12 }),
  notes: 'A wind up alarm clock that runs by itself. The coloured wedge on the dial is the time the output stays lit: while the hand crosses it, the bells ring and the nose glows. As a countdown the hand goes round once and rings at the top. The box and clock are solid.',
};
