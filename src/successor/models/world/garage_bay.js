import { Model, TAU, clamp, mix, sstep, lathe, extrude, smooth, rbox } from '../worldkit.js';
// Second round, plain: a cream garage under one fat orange roof, a blue roller door and a big spanner.
import { shine, steel } from './_plain.js';
import { paint, roof, arc, CREAM } from './_p_race.js';
const F = 0.08, LINTEL = 4.05, HW = 2.86, OUT = 3.2, FRONT = 2.95, ORANGE = 0xff8630, DOOR = 0x4f9df2, SLATS = 5;
// the end walls share the bow of the roof
const wall = (door) => [...(door ? [[-HW, 0], [-HW, LINTEL], [HW, LINTEL], [HW, 0]] : []).map((p) => [...p, 0]), [OUT, 0, 0], ...arc(OUT, 4.35, 5.05).reverse(), [-OUT, 0, 0]];
function spanner(L, r, w) { // double ended, lying along x: round heads, each with an open jaw
  const c = L / 2 - r, a0 = Math.asin(w / r), at = (a) => [c + Math.cos(a) * r, Math.sin(a) * r, 0], n = 5, half = [];
  for (let i = 0; i <= n; i++) half.push(at(-Math.PI + a0 + (Math.PI - a0 - 0.5) * i / n));
  half.push([c - r * 0.1, -r * 0.4, 0], [c - r * 0.1, r * 0.4, 0]); for (let i = n; i >= 0; i--) half.push(at(Math.PI - a0 - (Math.PI - a0 - 0.5) * i / n));
  return extrude([...half, ...half.map(([x, y]) => [-x, -y, 0])], 0.3, { bevel: 0.08, bseg: 1 });
}
const lift = (o, t) => { if (o.door === 'open' || o.tuning) return 1; if (o.door === 'shut') return 0; const u = t % 6; return u < 2 ? 1 : u < 3 ? 1 - sstep(2, 3, u) : u < 4.5 ? 0 : sstep(4.5, 5.5, u); };
export default {
  id: 'garage_bay', label: 'Garage Bay', family: 'Racing', size: [7, 5.45, 7.25],
  build(opts = {}) {
    const m = new Model(), cream = shine(CREAM, { glow: 0.36 }), orange = shine(ORANGE), p = paint(), dock = opts.floor === false, soft = (x, y) => 0.86 + 0.14 * sstep(0, 2, y);
    m.add(roof(arc(3.5, 4.5, 5.45, 8), 0.5, 7, 0.17), orange);
    m.add(extrude(wall(true), 0.5, { bevel: 0.08, round: 0, bseg: 1 }), cream, { p: [0, 0, FRONT], shade: soft });
    m.add(extrude(wall(false), 0.3, { bevel: 0.08, round: 0, bseg: 1 }), cream, { p: [0, 0, -3.05], shade: soft });
    for (const s of [-1, 1]) m.add(rbox(OUT - HW, 4.6, 5.9, 0.06, { seg: 1 }), cream, { p: [s * (OUT + HW) / 2, 0, 0], shade: soft });
    if (dock) for (const s of [-1, 1]) m.add(rbox(0.6, 0.3, 6.2, 0.08, { seg: 1 }), orange, { p: [s * 2.6, 0.75, 0] });
    else m.add(rbox(5.8, F, 6.3, 0.03, { seg: 1 }), cream);
    const table = m.node('gaTable', [0, dock ? 0.9 : F, 0]);
    if (!dock) {
      m.add(lathe([[2.4, 0], [2.36, 0.05], [2.0, 0.05]], { seg: 24, fillet: 0 }), p, { in: table, tone: ORANGE, ao: false, shadow: false });
      m.add(lathe([[2.02, 0.04], [0, 0.04]], { seg: 24, fillet: 0 }), p, { in: table, tone: DOOR, ao: false, shadow: false });
      m.add(extrude([[-0.45, -1.3], [0.45, -1.3], [0.45, 0.2], [1.05, 0.2], [0, 1.45], [-1.05, 0.2], [-0.45, 0.2]].map((q) => [...q, 0]), 0.04, { bevel: 0, steps: 1 }).rotateX(Math.PI / 2), p, { in: table, p: [0, 0.045, 0], ao: false, shadow: false });
    }
    // roller door hangs from the lintel, so scaling its height rolls it up
    const h = LINTEL - F, sl = h / SLATS, front = [], door = m.node('gaDoor', [0, LINTEL, FRONT - 0.15]);
    for (let i = 0; i < SLATS; i++) front.push([0.05, -h + i * sl + 0.02, 0], [0.17, -h + (i + 0.3) * sl, 0], [0.17, -h + (i + 0.7) * sl, 0], [0.05, -h + (i + 1) * sl - 0.02, 0]);
    m.add(smooth(extrude([[-0.06, -h, 0], ...front, [-0.06, 0, 0]], HW * 2, { bevel: 0, round: 0 }).rotateY(-Math.PI / 2), 0.7), shine(DOOR), { in: door, ao: false });
    m.add(spanner(3.4, 0.5, 0.2), steel(), { in: m.node('gaSign', [0, 4.62, 3.6]), ao: false });
    const g = m.done({ ao: 0.4, reach: 0.5 }); this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const n = (k) => g.getObjectByName(k); n('gaDoor').scale.y = Math.max(0.05, 1 - lift(opts, t) * 0.95);
    n('gaSign').rotation.z = Math.sin(t * TAU / 4) * 0.06; n('gaTable').rotation.y = opts.tuning ? t * 0.8 : 0;
  },
  variants: [{ label: 'Door open', opts: { door: 'open' } }, { label: 'Door shut', opts: { door: 'shut' } }, { label: 'Door rolling', opts: {} }, { label: 'Tune-up running', opts: { tuning: true } }, { label: 'Boat dock, no floor', opts: { floor: false, door: 'open' } }],
  hitbox: (opts = {}) => [
    ...[-1, 1].map((s) => ({ type: 'box', size: [OUT - HW, 4.6, 6.4], pos: [s * (OUT + HW) / 2, 0, 0], note: 'side wall' })),
    { type: 'box', size: [6.4, 4.6, 0.3], pos: [0, 0, -3.05], note: 'back wall' }, { type: 'box', size: [5.72, 0.6, 0.5], pos: [0, LINTEL, FRONT], note: 'wall above the door' },
    { type: 'box', size: [2.6, 0.45, 7], pos: [0, 4.93, 0], note: 'roof, can be stood on' }, ...[-1, 1].map((s) => ({ type: 'box', size: [2.35, 0.42, 7], pos: [s * 2.33, 4.55, 0], rot: [0, 0, -s * 0.36], note: 'roof slope' })),
    ...(opts.floor === false ? [-1, 1].map((s) => ({ type: 'box', size: [0.6, 0.3, 6.2], pos: [s * 2.6, 0.75, 0], note: 'jetty' })) : [{ type: 'box', size: [5.8, F, 6.3], pos: [0, 0, 0], note: 'floor' }]),
    ...(opts.door === 'shut' ? [{ type: 'box', size: [HW * 2, LINTEL, 0.24], pos: [0, 0, FRONT - 0.1], note: 'door, only while it is down' }] : []),
  ],
  notes: 'A cream garage under one fat orange roof, with a blue roller door and a big spanner over it. The door rolls up when somebody comes near, and the turntable spins while a kart is tuned. Walls and roof are solid; the doorway is as wide as before.',
};
