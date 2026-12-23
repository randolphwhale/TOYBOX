// Crossing Gate: a toy railway track laid across the path between two striped bollards. Crossing it is what sends you off; the boot prints show which way.
// Nodes: 'lampL', 'lampR' (lit caps, shown in turn), 'stepA', 'stepB' (boot prints, hop in turn).
import { THREE, M, TAU, clamp, spread, rbox, ball, lathe, extrude, tube, mix } from '../worldkit.js';
import { Kit, CREAM, CREAM2, PLUM, PLUM2, PLUMLITE, MINT, MINT2, BRASS, SLEEPY, card, toy, light, stripes, flatUp, bootprint } from './_travel.js';

const SIZE = [4, 3, 2], BR = 0.36;
const dims = (o = {}) => { const [w, h, d] = o.size || SIZE; return { w, h, d, bx: w / 2 - BR, bh: clamp(h * 0.42, 0.9, 1.5) }; };
export function pose(g, t, asleep = false) {
  const c = (t % 1.2) / 1.2, N = (s) => g.getObjectByName(s), hop = (x) => (asleep ? 0 : Math.max(0, Math.sin(x * TAU)) * 0.06);
  if (N('lampL')) { N('lampL').visible = !asleep && c < 0.5; N('lampR').visible = !asleep && c >= 0.5; }
  if (N('stepA')) { N('stepA').position.y = hop(c); N('stepB').position.y = hop(c + 0.5); }
}
export default {
  id: 'gateway_edge', label: 'Crossing Gate', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const { w, d, bx, bh } = dims(opts), m = new Kit(), P = card(), T = toy(), off = !!opts.asleep, way = opts.direction || 'both';
    const L = 2 * bx - 2 * BR + 0.1, G = 0.26; // track length between the bollards, half gauge
    // sleepers, rails, and a striped board between the rails: the line you cross
    for (const { i, x } of spread(L - 0.1, 0.46)) m.add(rbox(0.24, 0.1, 0.84, 0.035, { seg: 1 }), T, { p: [x, 0, ((i * 7) % 3 - 1) * 0.02], r: [0, ((i * 5) % 3 - 1) * 0.03, 0], tone: PLUM2 });
    for (const s of [-1, 1]) { m.add(rbox(L, 0.09, 0.1, 0.03), T, { p: [0, 0.09, s * G], tone: BRASS }); }
    m.add(rbox(L, 0.07, 0.36, 0.025), M(0xffffff, { tex: stripes([0xfff1d0, 0xfff1d0, 0xc0369c, 0xc0369c], 0.8), kind: 'gloss', reflect: 0.03, glow: 0.05 }), { p: [0, 0.09, 0] });
    // bollards
    const body = lathe([[0.24, 0.2], [0.3, 0.5], [0.27, bh - 0.32], [0.2, bh - 0.18]], { seg: 16, fillet: 0.03, steps: 1 });
    { const u = body.attributes.uv; let U = 0; for (let i = 0; i < u.count; i++) U = Math.max(U, u.getX(i)); for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) / U * 2); }
    const str = M(0xffffff, { tex: stripes([0xfff1d0, 0xc0369c], 0.5), kind: 'gloss', reflect: 0.03, glow: 0.05 });
    for (const s of [-1, 1]) { const at = [s * bx, 0, 0];
      m.add(lathe([[0, 0], [0.4, 0], [0.4, 0.1], [0.32, 0.18], [0.3, 0.26], [0.2, 0.27]], { seg: 18, fillet: 0.035, steps: 2 }), T, { p: at, tone: PLUM }); m.add(body, str, { p: at });
      m.add(lathe([[0.2, bh - 0.21], [0.325, bh - 0.2], [0.35, bh - 0.12], [0.31, bh - 0.04], [0.1, bh - 0.03]], { seg: 18, fillet: 0.03, steps: 2 }), T, { p: at, tone: CREAM });
      m.add(lathe([[0.26, bh - 0.05], [0.27, bh + 0.02], [0.2, bh + 0.03]], { seg: 14, fillet: 0.02, steps: 1 }), T, { p: at, tone: BRASS });
      const dome = (k) => lathe([[0.225 * k, 0], [0.235 * k, 0.12], [0.17 * k, 0.26 * k], [0, 0.31 * k]], { seg: 14, fillet: 0.08, steps: 3 });
      m.add(dome(1), T, { p: [s * bx, bh - 0.05, 0], tone: off ? SLEEPY : 0x3aa98a }); m.add(dome(1.06), light(), { in: m.node(s < 0 ? 'lampL' : 'lampR', [s * bx, bh - 0.05, 0]), ao: false, tone: 0x9dffd8, shade: (x, y) => 0.75 + clamp(y / 0.26) * 0.25 });
    }
    // boot prints: along the way out, a pair for each side that is open
    const A = m.node('stepA'), B = m.node('stepB'), run = d / 2 - 0.36, k = 0.52, cnt = Math.max(2, Math.round(run / 0.3));
    const trail = (x0, dir) => { for (let i = 0; i < cnt; i++) { const s = i % 2 ? 1 : -1, z = 0.64 + i * 0.22; for (const [q, tone, e] of [[1.24, PLUM, 0], [1, off ? SLEEPY : CREAM, 0.035]]) for (const g of bootprint(k * q, s, 0.05)) { g.translate(0, e, 0); m.add(g.rotateY(dir > 0 ? Math.PI : 0), T, { in: i % 2 ? B : A, p: [x0 - dir * s * 0.21, 0, dir * z], tone, ao: false }); } } };
    const lanes = Math.max(1, Math.round(L / (way === 'both' ? 2.6 : 1.3))); for (const { x } of spread(L, L / lanes)) { const off2 = way === 'both' ? Math.min(0.65, L / lanes / 4) : 0; if (way !== 'backward') trail(x + off2, 1); if (way !== 'forward') trail(x - off2, -1); }
    const g = m.done({ ao: 0.45 }); pose(g, 0, off); return g;
  },
  pose,
  animate(g, t, opts = {}) { pose(g, t, !!opts.asleep); },
  variants: [{ label: 'One way, towards the front', opts: { direction: 'forward' } }, { label: 'One way, towards the back', opts: { direction: 'backward' } }, { label: 'Asleep (waiting for its signal)', opts: { asleep: true } }, { label: 'Small', opts: { size: [2.2, 2.4, 2] } }, { label: 'Wide', opts: { size: [9, 3, 3] } }],
  hitbox: (opts = {}) => { const { w, h, d, bx, bh } = dims(opts); return [...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.33, bh + 0.24], pos: [s * bx, 0, 0], note: 'bollard' })), { type: 'box', size: [2 * bx - 0.6, 0.18, 0.8], pos: [0, 0, 0], note: 'track, step over it' }, { type: 'box', size: [w - 4 * BR, h, 0.2], pos: [0, 0, 0], sensor: true, note: 'cross this line to travel' }]; },
  notes: 'A toy railway track laid across the path between two striped bollards with mint lamps. Boot prints show the way out: both ways, or only one way when the gate is set to one direction. The lamps flash in turn and the prints step along. The bollards are solid and the track is a low step. A wider crossing gets more track and more prints, never stretched ones.',
};
