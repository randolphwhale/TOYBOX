import { Model, TAU, extrude, arrowPts, smooth, sstep } from '../worldkit.js';
// Second round, plain: a revolving door. The whole panel turns half round and takes Pip to the row behind or in front.
import { shine, WHITE } from './_plain.js';
import { padlock } from './_p_levelgates.js';
import { calm } from './_p_ability.js';
import { digits } from './_p_gates.js';
const H = 2.8, W = 0.8, pill = (w, h, n = 10) => [[-w, 0, 0], [w, 0, 0], ...Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [Math.cos(a) * w, h - w + Math.sin(a) * w, 0]; })];
function build(opts = {}) {
  const m = new Model(), t = String(opts.to ?? 'next'), num = '123'.includes(t) ? t : null, white = shine(WHITE, { glow: 0.26 });
  const inner = pill(W, H).slice(2), outer = Array.from({ length: 11 }, (_, i) => { const a = Math.PI - i / 10 * Math.PI; return [Math.cos(a) * 1.13, 2.02 + Math.sin(a) * 1.3, 0]; });
  m.add(calm(smooth(extrude([[W, 0, 0], [1.2, 0, 0], ...outer.reverse(), [-1.2, 0, 0], [-W, 0, 0], ...inner.reverse()], 0.8, { bevel: 0.12, round: 0, bseg: 2 }), 0.6)), shine(0x1fd0b4, { glow: 0.2 }), { shade: (x, y) => 0.86 + 0.14 * sstep(0, 1.6, y) });
  const p = m.node('panel');
  m.add(calm(extrude(pill(W + 0.02, H + 0.02), 0.34, { bevel: 0.05, round: 0, bseg: 1 })), shine(0xff8a2a, { glow: 0.2 }), { in: p, ao: false, shade: (x, y) => 0.9 + 0.12 * sstep(0, 2, y) });
  if (opts.locked) for (const s of [1, -1]) padlock(m, m.node(s > 0 ? 'lock' : 'lock2', [0, 1.4, s * 0.15], p, [0, s > 0 ? 0 : Math.PI, 0]), 0.95);
  else if (num) for (const s of [1, -1]) m.add(digits(num, 1.15), white, { in: p, p: [0, 1.45, s * 0.178], r: [0, s > 0 ? 0 : Math.PI, 0], ao: false, shadow: false });
  else m.add(calm(extrude(arrowPts(1.05, 1.3, 0.42), 0.46, { bevel: 0.05, round: 0.08, steps: 1, bseg: 1 })), white, { in: p, p: [0, 1.45, 0], r: [0, 0, opts.arrow === 'front' ? Math.PI : 0], ao: false });
  const g = m.done({ ao: 0.35 }); g.getObjectByName('panel').rotation.y = opts.state === 'open' ? Math.PI / 2 : 0; return g;
}
export default {
  id: 'vw_layer_door', label: 'Layer Door', family: 'Side view kit', size: [2.4, 3.4, 0.8], recess: 0.95, build,
  animate(g, t, opts = {}) {
    const p = g.getObjectByName('panel'); if (!p) return; const u = t % 3;
    if (opts.locked) { const a = u < 0.5 ? Math.sin(u * 40) * 0.1 * (1 - u * 2) : 0; for (const n of ['lock', 'lock2']) g.getObjectByName(n).rotation.z = a; }
    p.rotation.y = opts.state === 'open' ? Math.PI / 2 : opts.state === 'cycle' ? Math.PI * sstep(0.6, 1.5, u) + 0.12 * Math.sin((u - 1.5) * 9) * Math.exp(-(u - 1.5) * 4) * (u > 1.5 ? 1 : 0) : opts.locked ? 0 : 0.05 * Math.sin(t * TAU / 3);
  },
  variants: [{ label: 'Leads to the row behind', opts: {} }, { label: 'Turning', opts: { state: 'cycle' } }, { label: 'Leads to the row in front', opts: { arrow: 'front' } }, { label: 'Always leads to row 2', opts: { to: '2' } }, { label: 'Locked by a rule', opts: { locked: true } }],
  hitbox: ({ state } = {}) => [...[-1, 1].map((s) => ({ type: 'box', size: [0.38, 2.5, 0.8], pos: [s * 0.99, 0, 0], note: 'post' })), { type: 'box', size: [1.7, 0.62, 0.8], pos: [0, 2.72, 0], note: 'arch' }, ...(state === 'open' || state === 'cycle' ? [] : [{ type: 'box', size: [1.6, 2.72, 0.34], pos: [0, 0, 0], note: 'the panel, while shut' }])],
  notes: 'A revolving door. When Pip uses it, the whole orange panel swings half round and takes him along to the other row. The arrow points up for the row behind and down for the row in front. A door that always leads to one row shows its number, and a locked one has the padlock.',
};
