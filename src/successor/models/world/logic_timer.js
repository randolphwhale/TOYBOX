import { Model, TAU, lathe, extrude, clamp } from '../worldkit.js';
// TIMER: a clock. While the hand is over the coloured slice, the arrow is lit.
import { logicBody, logicHitbox, setLit, toy, LAMP, LOGIC } from './_p_logic.js';
const count = (o) => o.mode === 'countdown', wired = (o) => !!o.gated || count(o), duty = (o) => clamp(o.duty ?? 0.35, 0.05, 0.95), PERIOD = 2.4;
export default {
  id: 'logic_timer', label: 'Timer box', family: 'Logic', size: [1.3, 0.8, 1.2],
  build(o = {}) {
    const m = new Model(), w = wired(o), B = logicBody(m, { color: LOGIC.timer, inputs: w ? 1 : 0, invert: o.invert }), R = w ? 0.33 : 0.4, cy = w ? -0.12 : 0.02;
    const dial = m.node('clock', [0, cy, 0], B.face), D = duty(o), r = R - 0.09, n = Math.max(2, Math.round(D * 14));
    m.add(lathe([[R, -0.03], [R + 0.015, 0.08, 0.05], [R - 0.05, 0.16, 0.03], [R - 0.08, 0.12, 0], [0, 0.12]], { seg: 16, steps: 1 }).rotateX(Math.PI / 2), toy(), { in: B.face, p: [0, cy, 0], tone: 0xffffff, ao: false });
    const pie = [[0, 0, 0]]; for (let i = n; i >= 0; i--) { const a = i / n * D * TAU; pie.push([Math.sin(a) * r, Math.cos(a) * r, 0]); }
    m.add(count(o) ? lathe([[0.1, 0], [0.08, 0.05], [0, 0.05]], { seg: 10, fillet: 0.02, steps: 1 }).rotateX(Math.PI / 2).translate(0, r - 0.1, 0) : extrude(pie, 0.09, { bevel: 0.012, bseg: 1 }), LAMP.off(), { in: m.node('slice', [0, 0, 0.125], dial), ao: false });
    m.add(extrude([[-0.055, -0.07, 0.04], [0.055, -0.07, 0.04], [0.045, r * 0.5, 0], [0, r - 0.01, 0.03], [-0.045, r * 0.5, 0]], 0.08, { bevel: 0.025, bseg: 1, steps: 2 }), toy(), { in: m.node('hand', [0, 0, 0.2], dial), tone: 0xf0464f, ao: false });
    return m.done({ ao: 0.35 });
  },
  // opts.ph = 0..1 where the hand is, opts.a = input (gated or countdown), opts.ring = countdown finished. Without ph it runs by itself.
  animate(g, t, o = {}) {
    let a = o.a, ph, on;
    if (count(o)) { const q = ((t % 4) + 4) % 4; a ??= q < 3.4; ph = o.ph ?? clamp(q / 2.8); on = o.ring ?? (o.ph != null ? ph >= 1 : q > 2.8 && q < 3.4); }
    else { a ??= true; const run = a || !o.gated; ph = run ? o.ph ?? (((t / PERIOD) % 1) + 1) % 1 : 0; on = run && ph < duty(o); }
    const s = ph * 8, f = Math.floor(s), tick = o.ph != null ? s : f + clamp((s - f) * 4); // eight soft ticks a turn
    g.getObjectByName('hand').rotation.z = -TAU * tick / 8; setLit(g, 'in0', !!a); setLit(g, 'slice', on); setLit(g, 'out0', on !== !!o.invert);
  },
  variants: [{ label: 'Hand on the slice, signal out', opts: { ph: 0.18 } }, { label: 'Hand past the slice', opts: { ph: 0.62 } }, { label: 'Longer signal', opts: { duty: 0.7, ph: 0.4 } }, { label: 'Only while a signal is on', opts: { gated: true, a: false } }, { label: 'Countdown, once round', opts: { mode: 'countdown', a: true, ph: 0.6 } }],
  hitbox: (o = {}) => logicHitbox({ symbol: wired(o) ? [0.66, 0.16, 0.66] : [0.8, 0.16, 0.8], cy: wired(o) ? -0.12 : 0.02 }),
  notes: 'A clock that runs by itself. While the red hand is over the coloured slice, the arrow is lit, so a bigger slice means a longer signal. As a countdown the hand goes round once and lights the dot at the top.',
};
