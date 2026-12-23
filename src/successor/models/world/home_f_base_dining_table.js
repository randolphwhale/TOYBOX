// Dining Table: a thick honey pine top on plump cream legs, with a checked runner. One short leg is propped up with a storybook.
// No moving parts. opts: runner true | false, color = the cloth. The wooden top is flat at exactly 0.78 m.
import { Model, THREE, V3, turnUV, loft, skinGrid, ball, extrude, heartPts, rbox, mix } from '../worldkit.js';
import { slab, sheet, cloth, pine, enamel, CREAM, BLUE, ROSE, MINT } from './_kitchenware.js';

const W = 1.5, H = 0.78, D = 1, T = 0.12, LX = 0.6, LZ = 0.365, BOOK = 0.055;
const RW = 0.4, GAP = 0.009, BR = 0.06, FLAT = W / 2 - BR;                    // runner: width, height above the wood, bend at the table's edge

// the runner's path: along the top, round the edge, down with a small flare. s = metres from the middle.
function drape(s, side) {
  const a = Math.abs(s), r = BR + GAP, q = r * Math.PI / 2, sg = Math.sign(s); let x, y;
  if (a < FLAT) { x = a; y = H + GAP; } else if (a < FLAT + q) { const t = (a - FLAT) / r; x = FLAT + Math.sin(t) * r; y = H + GAP - r + Math.cos(t) * r; } else { const d = a - FLAT - q; x = FLAT + r + d * 0.1 + Math.sin(side * 7 + 0.5) * 0.09 * d; y = H + GAP - r - d; }
  return V3(sg * x, y, side * RW);
}
const LEN = (side) => FLAT + 0.115 + mix(0.24, 0.12, Math.abs(side) * 2);       // side -0.5..0.5: the ends come to a soft point
// piping that follows its points exactly, so it lies flat on the table
function strip(pts, r = 0.011, seg = 6) {
  return skinGrid(seg, pts.length - 1, (u, v) => { const i = Math.round(v * (pts.length - 1)), p = pts[i], T = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(), n = Math.abs(T.z) > 0.5 ? V3(1, 0, 0) : V3(0, 0, 1), o = T.clone().cross(n).normalize(), a = u * Math.PI * 2; return p.clone().addScaledVector(n, Math.cos(a) * r).addScaledVector(o, Math.sin(a) * r); }, { capA: true, capB: true });
}

export default {
  id: 'home_f_base_dining_table', label: 'Dining Table', family: 'Furniture', size: [W, H, D],
  build(opts = {}) {
    const m = new Model(), wood = pine(), paintw = enamel(), col = new THREE.Color(opts.color ?? BLUE).getHex(), cream = { tone: CREAM };
    m.add(slab(W, D, T, { r: 0.15, b: 0.055, two: true, boards: [-0.25, 0, 0.25], ends: 0.24, seed: 6 }), wood, { p: [0, H - T, 0], r: [-Math.PI / 2, 0, 0] });
    // legs: square shoulder, fat knee, slim ankle, round foot, each kicking out a little
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const short = sx < 0 && sz > 0 ? BOOK : 0, k = (y, r, out, e) => [mix(short, H - T + 0.01, y), r, r, out * sz, e, out * sx], p = [sx * LX, 0, sz * LZ];
      m.add(loft([k(0.2, 0.052, 0.018, 2), k(0.36, 0.06, 0.004, 2.2), k(0.54, 0.088, 0.004, 2.8), k(0.7, 0.095, 0, 4), k(1, 0.092, -0.004, 5)], { seg: 14, rings: 8, capB: false }), paintw, { p, ...cream });
      m.add(loft([k(0, 0.05, 0.024, 2), k(0.035, 0.074, 0.024, 2), k(0.1, 0.084, 0.024, 2), k(0.17, 0.068, 0.022, 2), k(0.215, 0.05, 0.02, 2)], { seg: 12, rings: 6 }), wood, { p }); }
    // the storybook under the short leg
    m.add(rbox(0.25, BOOK - 0.022, 0.19, 0.008, { seg: 1 }), paintw, { p: [-LX - 0.02, 0.011, LZ + 0.03], r: [0, 0.35, 0], tone: 0xfff6e2 });
    for (const y of [0, BOOK - 0.016]) m.add(rbox(0.27, 0.016, 0.21, 0.007, { seg: 1 }), paintw, { p: [-LX - 0.02, y, LZ + 0.03], r: [0, 0.35, 0], tone: ROSE });
    // apron: a soft double arch on every side
    const skirt = (L) => { const o = [[L / 2, 0.02, 0], [-L / 2, 0.02, 0]], n = 18; for (let i = 0; i <= n; i++) { const u = i / n, x = (u - 0.5) * L; o.push([x, -0.115 - 0.05 * Math.pow(Math.abs(u - 0.5) * 2, 3) - 0.028 * Math.exp(-(((u - 0.5) / 0.16) ** 2)), 0]); } return extrude(o, 0.05, { bevel: 0.016, bseg: 1, round: 0 }); };
    for (const s of [-1, 1]) { m.add(skirt(LX * 2 - 0.1), paintw, { p: [0, H - T - 0.005, s * (LZ + 0.03)], r: [0, s < 0 ? Math.PI : 0, 0], ...cream }); m.add(skirt(LZ * 2 - 0.1), paintw, { p: [s * (LX + 0.03), H - T - 0.005, 0], r: [0, s * Math.PI / 2, 0], ...cream }); }
    // cutlery drawer with a round knob
    m.add(turnUV(slab(0.42, 0.105, 0.03, { r: 0.03, b: 0.02, nx: 1, ny: 1, arc: [0, 0.3, 1] })), wood, { p: [0, H - T - 0.066, LZ + 0.05] });
    m.add(ball(0.032, 12, 8), paintw, { p: [0, H - T - 0.066, LZ + 0.105], tone: col });
    if (opts.runner !== false) {
      // rows are packed where the cloth bends; the same stations serve the piping
      const Q = (BR + GAP) * Math.PI / 2, st = (q) => { const L = LEN(q), half = [FLAT, FLAT + Q / 3, FLAT + Q * 2 / 3, FLAT + Q, mix(FLAT + Q, L, 0.5), L]; return [...half.map((x) => -x).reverse(), ...half]; }, rows = 11;
      const g = sheet(6, rows, (u, v) => drape(st(u - 0.5)[Math.round(v * rows)], u - 0.5), [RW, 1]), uv = g.attributes.uv; for (let j = 0, i = 0; j <= rows; j++) for (let c = 0; c <= 6; c++, i++) uv.setXY(i, (c / 6 - 0.5) * RW + 0.03, st(c / 6 - 0.5)[j] + 0.03);
      m.add(g, cloth(col), { ao: false });
      // cream piping all round, a felt heart and a bobble on both ends
      for (const q of [-0.5, 0.5]) { const l = st(q).map((s) => drape(s, q)); l.splice(6, 0, drape(-FLAT * 0.93, q), drape(FLAT * 0.93, q)); m.add(strip(l), paintw, { tone: 0xfff6e2, ao: false }); }
      for (const e of [-1, 1]) m.add(strip([-0.5, 0, 0.5].map((q) => drape(e * LEN(q), q))), paintw, { tone: 0xfff6e2, ao: false });
      for (const e of [-1, 1]) { const p = drape(e * LEN(0), 0); m.add(ball(0.04, 12, 8), paintw, { p: [p.x, p.y - 0.03, 0], tone: 0xfff6e2 }); const h = drape(e * (LEN(0) - 0.12), 0); m.add(extrude(heartPts(0.13, 30), 0.022, { bevel: 0.008, bseg: 1, round: 0 }), paintw, { p: [h.x + e * 0.008, h.y, 0], r: [0, e * Math.PI / 2, 0], tone: 0xfff6e2, ao: false }); }
    }
    return m.done();
  },
  variants: [{ label: 'Blueberry runner', opts: { runner: true, color: BLUE } }, { label: 'Rose runner', opts: { runner: true, color: ROSE } }, { label: 'Mint runner', opts: { runner: true, color: MINT } }, { label: 'Bare wood', opts: { runner: false } }],
  hitbox: [
    { type: 'box', size: [W, T, D], pos: [0, H - T, 0], note: 'top, flat at 0.78 m' },
    { type: 'box', size: [1.32, 0.17, 0.84], pos: [0, 0.49, 0], note: 'apron and drawer' },
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ type: 'box', size: [0.19, 0.5, 0.19], pos: [x * (LX + 0.01), 0, z * (LZ + 0.01)], note: 'leg' })),
  ],
  notes: 'A chunky family table: a thick honey pine top with rounded corners on plump cream legs, a cutlery drawer in front and a checked runner with bobbles that hangs over both ends. One leg is too short, so somebody has propped it up with a storybook. The top is flat and free for things to stand on, the top, apron and legs are solid, and the space beneath is too low for Pip.',
};
