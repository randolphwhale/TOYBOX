import { Model, TAU, clamp, sstep, lathe, extrude, smooth } from '../worldkit.js';
// Second round, plain: a fat round-bottomed barrel with one gold lip, held by two cheeks on a round turning foot.
// Barrel space: +Y is the bore. Pitch 45 means barrel.rotation.x = 45 degrees and the shot leaves towards +Z, as in the old part.
import { shine, plain, gold, RED, BLUE, INK, SKY } from './_plain.js';
const PIVOT_Y = 1.45, DECK = 0.42, DEG = Math.PI / 180, COLORS = { red: [RED, BLUE], blue: [SKY, RED] };
const pitchOf = (o = {}) => clamp(o.pitch ?? 45, 5, 85) * DEG;
function build(opts = {}) {
  const [main, foot] = COLORS[opts.color] || COLORS.red, m = new Model(), paint = shine(main), base = shine(foot);
  const tt = m.node('turntable', [0, 0, 0]);
  m.add(lathe([[1.3, 0], [1.3, 0.14, 0.06], [1.08, DECK, 0.1], [0, DECK]], { seg: 16, fillet: 0.05, steps: 1, cos: 0.2 }), base, { in: tt });
  // cheeks: broad at the foot, a round head where the barrel tips
  const cheek = [[-0.62, 0, 0.05], [0.62, 0, 0.05], [0.4, 0.62, 0.2]]; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; cheek.push([Math.cos(a) * 0.4, PIVOT_Y - DECK + Math.sin(a) * 0.4, 0]); } cheek.push([-0.4, 0.62, 0.2]);
  for (const s of [-1, 1]) m.add(smooth(extrude(cheek, 0.26, { bevel: 0.07, bseg: 1, steps: 1 }), 0.75), base, { in: tt, p: [s * 0.91, DECK - 0.05, 0], r: [0, Math.PI / 2, 0] });
  const barrel = m.node('barrel', [0, PIVOT_Y, 0], tt, [Math.PI / 2 - pitchOf(opts), 0, 0]), sh = m.node('shell', [0, 0, 0], barrel), B = { in: sh, ao: false };
  m.add(lathe([[0, -0.8], [0.34, -0.72], [0.6, -0.52], [0.75, -0.22], [0.78, 0.1], [0.72, 0.5], [0.61, 0.95], [0.56, 1.4]], { seg: 16, fillet: 0, cos: 0 }), paint, B);
  m.add(lathe([[0.55, 1.32], [0.76, 1.42], [0.86, 1.66], [0.76, 1.86], [0.6, 1.88], [0.5, 1.72]], { seg: 16, fillet: 0, cos: -0.3 }), gold(), B);
  m.add(lathe([[0.52, 1.72], [0.46, 1.3], [0, 1.25]], { seg: 16, fillet: 0 }), plain(INK), { ...B, shadow: false });
  return m.done({ ao: 0.35 });
}
export default {
  id: 'cannon', label: 'Launch Cannon', family: 'Contraptions', size: [2.6, 3.5, 2.6], build,
  animate(g, t, opts = {}) {
    const n = (k) => g.getObjectByName(k), u = ((t % 6) + 6) % 6, base = Math.PI / 2 - pitchOf(opts);
    n('turntable').rotation.y = u < 3.5 ? Math.sin(u / 3.5 * TAU) * 0.4 * Math.sin(u / 3.5 * Math.PI) : 0; // looks left and right, then settles
    const k = u < 4.6 ? sstep(3.7, 4.6, u) : 0, f = u - 4.6; let long = 1 - 0.22 * k, wide = 1 + 0.08 * k, y = -0.05 * k; // squat, then bang
    if (f >= 0) { const e = Math.exp(-f * 4.5) * (1 - sstep(1, 1.4, f)); long = 1 + 0.24 * e * Math.cos(f * 16); wide = 1 - 0.1 * e * Math.cos(f * 16); y = -0.16 * e * sstep(0, 0.07, f); }
    const s = n('shell'); s.position.set(Math.sin(t * 60) * 0.015 * k, y, 0); s.scale.set(Math.min(wide, 1), long, wide); n('barrel').rotation.x = base;
  },
  variants: [{ label: 'Red', opts: {} }, { label: 'Blue', opts: { color: 'blue' } }, { label: 'Aimed low', opts: { pitch: 10 } }, { label: 'Aimed high', opts: { pitch: 80 } }],
  hitbox: (opts = {}) => {
    const p = pitchOf(opts);
    return [{ type: 'cylinder', size: [1.25, DECK], pos: [0, 0, 0], note: 'foot, stand on it' }, { type: 'box', size: [2.1, 1.38, 0.86], pos: [0, DECK, 0], note: 'cheeks' },
      { type: 'sphere', size: [0.78], pos: [0, PIVOT_Y, 0], note: 'belly' }, { type: 'cylinder', size: [0.76, 1.86], pos: [0, PIVOT_Y, 0], rot: [Math.PI / 2 - p, 0, 0], note: 'barrel, follows the aim' }];
  },
  notes: 'A fat round barrel with a gold lip, wide enough for Lad to hop in, on a turning foot. It looks about, squats down and stretches out when it fires. The foot, the cheeks and the barrel are solid, and the barrel always points where you will fly.',
};
