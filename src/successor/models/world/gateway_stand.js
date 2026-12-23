// Departure Pad: a giant luggage tag lying on the ground. Stand in the ring: its lamps come on one after the other, the station clock goes round, and off you go.
// Nodes: 'fill' (its one mesh holds the lamps in order: pose() shows the first n with drawRange), 'handF' and 'handB' (clock hands, turn about z).
// The game calls pose(group, t, k): k = 0 nobody there .. 1 waited long enough.
import { THREE, M, TAU, clamp, spread, rbox, ball, lathe, tube, extrude, circlePts, warp, V3, mix } from '../worldkit.js';
import { Kit, CREAM, CREAM2, PLUM, PLUM2, PLUMLITE, MINT, MINT2, BRASS, SLEEPY, card, toy, light, flatUp, bootprint, suitcase, star } from './_travel.js';

const SIZE = [4, 3, 2], TOP = 0.2;
const dims = (o = {}) => { const [w, h, d] = o.size || SIZE, R = clamp(Math.min(w, d) / 2 - 0.34, 0.42, 1.5), long = w >= 2.8, px = -w / 2 + 0.42, pz = -d / 2 + 0.4; return { w, h, d, R, long, px, pz, ph: clamp(h * 0.86, 1.7, 2.9), n: Math.max(8, Math.round(TAU * R / 0.36)) }; };
// tag outline seen from above (x, -z): cut corners at the right-hand end
const tag = (w, d, e = 0) => { const c = Math.min(d * 0.32, w * 0.2, 0.75), W = w / 2 - e, D = d / 2 - e, k = c - e * 0.42; return [[-W, -D, 0.12], [W - k, -D, 0.14], [W, -D + k, 0.14], [W, D - k, 0.14], [W - k, D, 0.14], [-W, D, 0.12]]; };
// one lamp of the ring: a fat rounded piece of arc
const lamp = (R, n, i, w, h, e, q = 0.05) => { const o = [], a0 = (i + 0.5 - e) / n * TAU, a1 = (i + 0.5 + e) / n * TAU; for (let k = 0; k <= 3; k++) { const a = mix(a0, a1, k / 3); o.push([Math.sin(a) * (R - w), Math.cos(a) * (R - w), k % 3 ? 0 : q]); } for (let k = 3; k >= 0; k--) { const a = mix(a0, a1, k / 3); o.push([Math.sin(a) * (R + w), Math.cos(a) * (R + w), k % 3 ? 0 : q]); } return flatUp(extrude(o, h, { bevel: 0.025, steps: 1, bseg: 1 })); };

export function pose(g, t, k = 0) {
  const f = g.getObjectByName('fill'), mesh = f && f.children[0]; if (mesh) { const n = f.userData.n, per = mesh.geometry.attributes.position.count / n, on = k >= 0.999 ? n : Math.floor(k * n + 0.001); mesh.visible = on > 0; mesh.geometry.setDrawRange(0, on * per); f.position.y = k >= 0.999 ? 0.02 + Math.sin(t * TAU * 1.5) * 0.015 : 0; }
  for (const s of ['F', 'B']) { const q = g.getObjectByName('hand' + s); if (q) q.rotation.z = -k * TAU; }
  const b = g.getObjectByName('head'); if (b) b.rotation.z = k > 0.96 ? Math.sin(t * TAU * 3) * 0.05 : 0; // it rings
}
const cycle = (t) => { const c = t % 4; return c < 0.6 ? 0 : c < 3 ? (c - 0.6) / 2.4 : c < 3.7 ? 1 : 0; };

export default {
  id: 'gateway_stand', label: 'Departure Pad', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const D = dims(opts), { w, h, d, R, long, px, pz, ph, n } = D, m = new Kit(), P = card(), T = toy(), off = !!opts.asleep;
    const slab = (e, y0, y1, mat, tone, b) => m.add(flatUp(extrude(tag(w, d, e), y1 - y0, { bevel: b, bseg: 2, steps: 3 })), mat, { p: [0, (y0 + y1) / 2, 0], tone });
    slab(0, 0, 0.17, T, PLUM, 0.055); slab(0.13, 0.1, TOP, P, CREAM, 0.03);
    if (long) for (const [k, l] of [[0, 0.8], [1, 0.8], [2, 0.5]]) { const lx = Math.min(l, w / 2 - R - 0.5); if (lx > 0.25 && d > 1.4) m.add(flatUp(extrude([[0, -0.045], [lx, -0.045], [lx, 0.045], [0, 0.045]], 0.03, { bevel: 0.008, round: 0.04, steps: 2, bseg: 1 })), T, { p: [-w / 2 + 0.3, TOP, d / 2 - 0.66 + k * 0.18], tone: PLUMLITE }); } // printed lines, like the address on a tag
    // the ring: dark groove, sleeping lamps, lit lamps
    m.add(lathe([[R + 0.18, TOP - 0.02], [R + 0.175, TOP + 0.022], [R - 0.175, TOP + 0.022], [R - 0.18, TOP - 0.02]], { seg: 32, fillet: 0.012, steps: 1 }), T, { tone: off ? 0x7c6494 : PLUM });
    for (let i = 0; i < n; i++) m.add(lamp(R, n, i, 0.1, 0.05, 0.38), T, { p: [0, TOP + 0.03, 0], tone: off ? SLEEPY : 0xe9a6d6 });
    const fill = m.node('fill'); fill.userData.n = n; if (!off) for (let i = 0; i < n; i++) m.add(lamp(R, n, i, 0.115, 0.075, 0.4), light(), { in: fill, p: [0, TOP + 0.045, 0], tone: 0x7dffcb, ao: false, shade: (x, y, z, nx, ny) => 0.72 + 0.28 * Math.max(0, ny) });
    // stand here
    for (const s of [-1, 1]) for (const g of bootprint(Math.min(0.9, R * 0.86), s, 0.05)) m.add(g.rotateY(Math.PI - s * 0.12), T, { p: [s * -0.17 * Math.min(1.5, R / 0.66), TOP - 0.01, 0], tone: off ? SLEEPY : MINT2 });
    // eyelet and string at the cut end
    if (long) { const ex = w / 2 - 0.36;
      m.add(lathe([[0.23, 0], [0.21, 0.07], [0.1, 0.07], [0.1, 0]], { seg: 18, fillet: 0.03, steps: 2 }), T, { p: [ex, TOP - 0.02, 0], tone: BRASS }); m.add(lathe([[0.11, 0], [0, 0]], { seg: 14, fillet: 0 }), T, { p: [ex, TOP + 0.006, 0], tone: PLUM2 });
      const str = tube([[ex, TOP - 0.02, 0], [ex + 0.03, TOP + 0.22, -0.02], [ex + 0.26, TOP + 0.18, -0.08], [ex + 0.42, 0.08, -0.2], [ex + 0.36, 0.05, -0.5], [ex + 0.12, 0.05, -Math.min(0.86, d * 0.42)]].map((p) => p), 0.042, 0.042, { seg: 6, rings: 15 });
      m.add(str, M(0xffffff, { tex: 'rope' }), { tone: CREAM }); const kz = -Math.min(0.86, d * 0.42); m.add(ball(0.085, 9, 6), T, { p: [ex + 0.12, 0.08, kz], tone: MINT2 }); }
    // station clock on its post
    const cy = ph - 0.36, cr = 0.36;
    m.add(lathe([[0.2, TOP - 0.03], [0.2, TOP + 0.09], [0.11, TOP + 0.17], [0.065, TOP + 0.32], [0.06, cy - cr - 0.1], [0.12, cy - cr - 0.04], [0.14, cy - cr + 0.06], [0, cy - cr + 0.06]], { seg: 12, fillet: 0.035, steps: 2 }), T, { p: [px, 0, pz], tone: PLUM });
    const head = m.node('head', [px, cy, pz], m.root, [0, 0.12, 0]);
    m.add(lathe([[0, -0.15], [cr - 0.04, -0.15], [cr, -0.13], [cr + 0.02, 0], [cr, 0.13], [cr - 0.04, 0.15], [0, 0.15]], { seg: 20, fillet: 0.035, steps: 1 }).rotateX(Math.PI / 2), T, { in: head, tone: PLUM });
    for (const s of [1, -1]) { const f = s > 0 ? 0 : Math.PI, hand = m.node(s > 0 ? 'handF' : 'handB', [0, 0, 0], m.node('face' + s, [0, 0, s * 0.155], head, [0, f, 0]));
      m.add(extrude(circlePts(cr - 0.055, 22), 0.05, { bevel: 0.015, round: 0, bseg: 1 }), P, { in: head, p: [0, 0, s * 0.145], tone: off ? CREAM2 : CREAM });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, l = i % 2 ? 0.035 : 0.06; m.add(extrude([[-0.02, 0], [0.02, 0], [0.02, l], [-0.02, l]], 0.03, { bevel: 0.006, round: 0, bseg: 1 }), T, { in: head, p: [Math.sin(a) * 0.235 - Math.sin(a) * l / 2, Math.cos(a) * 0.235 - Math.cos(a) * l / 2, s * 0.165], r: [0, 0, -a], tone: PLUM }); }
      m.add(extrude([[-0.03, -0.08], [0.03, -0.08], [0.03, 0.09], [0.075, 0.09], [0, 0.24], [-0.075, 0.09], [-0.03, 0.09]], 0.04, { bevel: 0.012, round: 0.01, steps: 1, bseg: 1 }), T, { in: hand, p: [0, 0, 0.035], tone: off ? SLEEPY : 0xa8288a, ao: false }); m.add(ball(0.042, 9, 6, 1, 1, 0.6), T, { in: hand, p: [0, 0, 0.055], tone: BRASS, ao: false }); }
    // a cap and a brass knob on top
    m.add(lathe([[0.2, cy + cr - 0.05], [0.13, cy + cr + 0.05], [0.05, cy + cr + 0.09], [0, cy + cr + 0.09]], { seg: 14, fillet: 0.03, steps: 2 }), T, { p: [px, 0, pz], tone: PLUM });
    m.add(ball(0.085, 10, 7), T, { p: [px, cy + cr + 0.14, pz], tone: BRASS });
    // luggage waiting by the clock
    if (long) { suitcase(m, T, 0.72, 0.46, 0.34, MINT2, CREAM, [px + 0.62, TOP - 0.005, pz + 0.04], -0.12); suitcase(m, T, 0.5, 0.32, 0.28, PLUMLITE, CREAM, [px + 0.6, TOP + 0.475, pz + 0.03], 0.2); }
    const g = m.done({ ao: 0.45 }); pose(g, 0, opts.fill ?? 0); return g;
  },
  pose,
  animate(g, t, opts = {}) { pose(g, t, opts.asleep ? 0 : opts.fill ?? cycle(t)); },
  variants: [{ label: 'Half way through the wait', opts: { fill: 0.5 } }, { label: 'Ready, off you go', opts: { fill: 1 } }, { label: 'Asleep (waiting for its signal)', opts: { asleep: true } }, { label: 'Small', opts: { size: [2, 2.4, 2] } }, { label: 'Big platform', opts: { size: [7, 3, 4], fill: 0.35 } }],
  hitbox: (opts = {}) => { const { w, h, d, long, px, pz, ph, R } = dims(opts); return [{ type: 'box', size: [w, TOP, d], pos: [0, 0, 0], note: 'pad, stand on it' }, { type: 'cylinder', size: [0.12, ph - 0.7 - TOP], pos: [px, TOP, pz], note: 'clock post' }, { type: 'box', size: [0.76, 0.8, 0.3], pos: [px, ph - 0.74, pz], rot: [0, 0.12, 0], note: 'clock' },
    ...(long ? [{ type: 'box', size: [0.74, 0.8, 0.36], pos: [px + 0.62, TOP, pz + 0.04], rot: [0, -0.12, 0], note: 'luggage' }] : []), { type: 'box', size: [w, h - TOP, d], pos: [0, TOP, 0], sensor: true, note: 'stand here and wait' }]; },
  notes: 'A giant luggage tag with a brass eyelet and a loop of string, lying on the ground as a little station platform. While you stand on it, the lamps in the ring come on one after the other and the clock hand goes round; when both are full, you leave. The pad, the clock and the suitcases are solid. A bigger pad gets a bigger ring with more lamps.',
};
