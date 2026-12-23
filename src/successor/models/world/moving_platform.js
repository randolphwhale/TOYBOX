// Moving Platform: a flying raft. Lifebuoy bumper with grab ropes, birch deck, blue hull, and a paddle propeller underneath.
import { Model, mats, TAU, lathe, extrude, tube, warp, arrowPts, spread, sstep } from '../worldkit.js';
import { TOP, PANEL, FLOOR, BELLY, dims, CORNER, sweep, strap, onSides, tile, seams, machines, inlay, emblem, each, enamel, lift, birch, bellyBand, signSize } from './_platforms.js';

const CORAL = 0xff5f57, CREAM = 0xfff3d8, BLUE = 0x3f9cf5, corner = CORNER.round(0.42);
const BUMPER = [[0.2, 0.05], [0.1, 0.065], [0.03, 0.13], [0, 0.25], [0.015, 0.37], [0.065, 0.455], [0.13, 0.493], [0.19, TOP], [0.245, 0.49], [0.27, 0.45]];

function propeller(k, lite) { // fat twisted paddles, all in one enamel; local y = 0 is the hub's middle
  const R = 1.02 * k, S = 0.74 * R, out = [[0.08, -0.06, 0.03], [0.3 * R, -0.09, 0.05], [S, -0.2 * k, 0], [S, 0.17 * k, 0], [0.3 * R, 0.09, 0.05], [0.08, 0.06, 0.03]], tip = [[S - 0.01, -0.21 * k, 0.02], [R, -0.19 * k, 0.13 * k], [R, 0.17 * k, 0.13 * k], [S - 0.01, 0.18 * k, 0.02]];
  const twist = (v) => { const a = -0.5 + 0.22 * v.x / R, y = v.y, z = v.z; v.y = z * Math.cos(a) - y * Math.sin(a); v.z = z * Math.sin(a) + y * Math.cos(a); };
  const cut = (o, t) => warp(extrude(o, t, { bevel: 0.025, bseg: 1, steps: lite ? 1 : 2 }), twist, 0.4); return { blade: cut(out, 0.075), tip: cut(tip, 0.09) };
}

export default {
  id: 'moving_platform', label: 'Moving Platform', family: 'Contraptions', size: [3, 0.5, 3],
  build(opts = {}) {
    const [w, d] = dims(opts), m = new Model(), paint = enamel(), wood = birch(), brass = mats.gold(), rope = mats.rope(0xffe3ac);
    const E = (g, tone, o = {}) => m.add(g, paint, { tone, shade: lift, ...o });
    E(sweep(w, d, corner, [[0.62, BELLY], [0.42, BELLY + 0.012], [0.25, -0.06], [0.15, 0.03], [0.13, 0.09]], { cap: true }), BLUE);
    E(sweep(w, d, corner, BUMPER), CORAL); E(bellyBand(w, d, corner, 0.48), CREAM, { ao: false });
    // lifebuoy straps with a rope swag between them
    const st = strap(0.3, BUMPER.slice(1, 9), 0.016), many = w + d > 9;
    onSides(w, d, { pitch: 1.3, end: 0.42 }, (p, r) => E(st, CREAM, { p, r, ao: false }));
    onSides(w, d, { pitch: 1.3, end: 0.42 }, (p, r, s, x, gap) => { const len = (s % 2 ? d : w) / 2 - 0.42, last = x + gap > len; if (last) return; const g = gap; m.add(tube([[0.1, 0.27, 0.01], [g * 0.28, 0.19, 0.045], [g / 2, 0.155, 0.05], [g * 0.72, 0.19, 0.045], [g - 0.1, 0.27, 0.01]], 0.032, 0.032, { seg: many ? 5 : 6, rings: many ? 6 : 8, caps: false }), rope, { p, r, ao: false }); });
    // deck boards, longest 2.6 m, joints staggered
    const iw = w - 0.44, id = d - 0.44; m.add(seams(w, d, 0.2), wood, { p: [0, FLOOR, 0], tone: 0xb87c48, ao: false });
    for (const { i, x, p } of spread(iw, 0.43)) { const n = Math.ceil(id / 2.7), cut = [-id / 2]; for (let j = 1; j < n; j++) cut.push(-id / 2 + (j + (i % 2 ? 0.22 : -0.22)) * id / n); cut.push(id / 2);
      for (let j = 0; j < n; j++) m.add(tile(p - 0.022, cut[j + 1] - cut[j] - 0.022, { seed: i * 5 + j + 1 }), wood, { p: [x, PANEL, (cut[j] + cut[j + 1]) / 2], tone: [0xffffff, 0xffeccd, 0xfff8ea][(i * 2 + j) % 3], ao: false }); }
    // compass: an arrow that swings round to the way it is going
    const k = signSize(w, d, 0.44, 1.5), hd = m.node('heading', [0, PANEL, 0]);
    m.add(inlay(0.55 * k, 0.65 * k, 0.017, 36), brass, { p: [0, PANEL, 0], ao: false }); E(inlay(0, 0.56 * k, 0.008, 36), BLUE, { p: [0, PANEL, 0], ao: false });
    E(emblem(arrowPts(0.72 * k, 0.84 * k, 0.42), 0.02, { round: 0.06 * k }), CREAM, { in: hd, r: [0, Math.PI, 0], ao: false });
    // propellers
    const { at, k: q } = machines(w, d), lite = at.length > 2, P = propeller(q, lite), hub = 0.2 * Math.max(0.7, q);
    for (const { x, z, i } of at) {
      m.add(lathe([[0.1, -0.24], [0.13, -0.17], [0.17, -0.07], [0.34 * Math.max(0.7, q), -0.045], [0.34 * Math.max(0.7, q), 0.01]], { seg: lite ? 12 : 18, fillet: 0.03, steps: lite ? 1 : 2 }), brass, { p: [x, BELLY, z] });
      const n = m.node('propeller' + i, [x, BELLY - 0.31, z]);
      E(lathe([[0, -0.27 * Math.max(0.75, q)], [hub * 0.55, -0.2 * Math.max(0.75, q)], [hub, -0.09], [hub, 0.1], [hub * 0.6, 0.13], [0, 0.13]], { seg: lite ? 10 : 16, fillet: 0.05, steps: 2, cos: 0 }), CORAL, { in: n });
      for (let b = 0; b < 3; b++) { const o = { in: n, r: [0, b / 3 * TAU, 0], ao: false }; E(P.blade, CREAM, o); E(P.tip, CORAL, o); }
    }
    return m.done({ ground: false, ao: 0.45 });
  },
  animate(g, t) {
    each(g, 'propeller', (o, i) => { o.rotation.y = (i % 2 ? -1 : 1) * t * 7; });
    const u = ((t % 6) + 6) % 6, h = g.getObjectByName('heading'), s = (a) => { const f = u - a; return f < 0 ? 0 : sstep(0, 0.45, f) + Math.exp(-f * 5) * Math.sin(f * 14) * 0.12 * sstep(0, 0.2, f); };
    h.rotation.y = Math.PI * (s(2.4) + s(5.2) * (u > 5.2 ? 1 : 0));
  },
  variants: [{ label: 'Standard 3 x 3 m', opts: {} }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5] } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts), { at, k } = machines(w, d); return [{ type: 'box', size: [w, TOP, d], note: 'solid, stand on it' }, ...at.map(({ x, z }) => ({ type: 'cylinder', size: [0.34 * Math.max(0.7, k), 0.58], pos: [x, -0.7, z], note: 'propeller hub (the blades are harmless)' }))]; },
  notes: 'A little flying raft: a fat lifebuoy bumper with cream straps and grab ropes, a birch deck, and a big paddle propeller under a blue hull. The propeller spins, and the arrow in the deck swings round to point the way it is about to go. The deck is solid and flat; a longer or bigger raft gets more boards, straps and propellers at the same size.',
};
