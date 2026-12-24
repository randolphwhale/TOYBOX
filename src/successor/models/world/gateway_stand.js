import { Model, extrude, lathe, clamp, sstep, TAU } from '../worldkit.js';
// Second round, plain: an orange pad with two footprints in a ring that fills up while you wait.
// Nodes: `fill` (one mesh, drawn up to k with drawRange), `feet`. The game calls pose(group, t, k): k = 0 nobody there .. 1 waited long enough.
import { shine, WHITE } from './_plain.js';
const SIZE = [4, 3, 2], TOP = 0.2, SEG = 24, plan = (o) => { const [w, h, d] = o.size || SIZE; return { w, h, d, R: clamp(Math.min(w, d) / 2 - 0.15, 0.5, 1.7) }; };
const hoop = (R, y, h, W) => lathe([[R, y - 0.05], [R, y + h], [R - W, y + h], [R - W, y - 0.05]], { seg: SEG, fillet: 0, steps: 1, cos: 0.3 });
const oval = (y, rx, ry, n) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * rx, y + Math.sin(i / n * TAU) * ry, 0]), PRINT = [oval(0.12, 0.15, 0.21, 10), oval(-0.24, 0.11, 0.1, 8)]; // sole and heel
function byAngle(g) { // sort the triangles round the ring, so drawRange fills it like a clock
  const P = g.toNonIndexed(), p = P.attributes.position, T = []; for (let i = 0; i < p.count; i += 3) { let x = 0, z = 0; for (let j = 0; j < 3; j++) { x += p.getX(i + j); z += p.getZ(i + j); } T.push([(Math.atan2(x, z) + TAU) % TAU, i]); } T.sort((a, b) => a[0] - b[0]);
  for (const a of Object.values(P.attributes)) { const src = a.array.slice(), n = a.itemSize * 3; T.forEach(([, i], k) => { for (let j = 0; j < n; j++) a.array[k * n + j] = src[i * a.itemSize + j]; }); } return P;
}
export function pose(g, t, k = 0) {
  const f = g.getObjectByName('fill'), mesh = f.children[0], n = mesh.geometry.attributes.position.count / SEG, on = Math.round(clamp(k) * SEG); mesh.visible = on > 0; mesh.geometry.setDrawRange(0, on * n);
  const s = k >= 0.999 ? 0.5 + 0.5 * Math.sin(t * TAU * 1.5) : 0; f.position.y = 0.04 * s; g.getObjectByName('feet').position.y = 0.04 * s;
}
const cycle = (t) => { const c = t % 4; return c < 0.6 ? 0 : c < 3 ? (c - 0.6) / 2.4 : c < 3.7 ? 1 : 0; };
export default {
  id: 'gateway_stand', label: 'Departure Pad', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), { w, d, R } = plan(opts), white = shine(WHITE), W = 0.17;
    m.add(extrude([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], TOP, { bevel: 0.08, bseg: 1, steps: 3, round: Math.min(0.6, d * 0.28) }), shine(0xff8a2b), { p: [0, TOP / 2, 0], r: [-Math.PI / 2, 0, 0], shade: (x, y, z) => 0.86 + 0.14 * sstep(-0.1, 0.05, z) });
    m.add(hoop(R, TOP, 0.02, W), white, { ao: false });
    m.add(byAngle(hoop(R + 0.01, TOP, 0.06, W + 0.02)), shine(opts.asleep ? 0xd8c8c0 : 0x3fd06a), { in: m.node('fill'), ao: false });
    const feet = m.node('feet'), k = clamp(R / 0.72, 0.62, 1.5); for (const s of [-1, 1]) for (const o of PRINT) m.add(extrude(o, 0.05, { bevel: 0, round: 0 }), white, { in: feet, p: [s * 0.21 * k, TOP + 0.01, 0], r: [Math.PI / 2, s * 0.16, 0], s: k, ao: false });
    const g = m.done({ ao: 0.3 }); pose(g, 0, opts.asleep ? 0 : opts.fill ?? 0); return g;
  },
  pose, animate(g, t, opts = {}) { pose(g, t, opts.asleep ? 0 : opts.fill ?? cycle(t)); },
  variants: [{ label: 'Nobody there', opts: { fill: 0 } }, { label: 'Half way through the wait', opts: { fill: 0.5 } }, { label: 'Ready, off you go', opts: { fill: 1 } }, { label: 'Small', opts: { size: [2, 2.4, 2] } }, { label: 'Big', opts: { size: [7, 3, 4], fill: 0.35 } }],
  hitbox: (opts = {}) => { const { w, h, d } = plan(opts); return [{ type: 'box', size: [w, TOP, d], pos: [0, 0, 0], note: 'pad, stand on it' }, { type: 'box', size: [w, h - TOP, d], pos: [0, TOP, 0], sensor: true, note: 'stand here and wait' }]; },
  notes: 'A low orange pad with two footprints: stand here. While Lad waits, the ring round the feet fills up in green like a clock, and when it is full he leaves. A bigger pad gets a bigger ring, never a stretched one.',
};
