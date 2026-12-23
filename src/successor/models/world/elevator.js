// Elevator: a lift pushed up by a concertina. Cut corners with brass posts, blue frame, up and down arrows, and a bellows that breathes.
import { Model, THREE, mats, M, lathe, rbox, spread, sstep, mix } from '../worldkit.js';
import { TOP, PANEL, FLOOR, BELLY, dims, CORNER, sweep, soft, onSides, tile, seams, machines, emblem, enamel, lift, bellyBand, signSize } from './_platforms.js';

const BLUE = 0x2f7ff5, PALE = 0xd9ebff, CREAM = 0xfff3d8, SUN = 0xffc93a, CUT = 0.36, corner = CORNER.cut(CUT), H = 0.52; // H: bellows height at rest

// Concertina: `n` fat pleats, cream ridges over warm yellow folds
function bellows(k, seg, n = 3) {
  const P = [[0.6 * k, -H]], col = []; for (let i = 0; i < n; i++) { const y = -H + (i + 0.5) * H / n, r = mix(0.76, 0.98, i / (n - 1)) * k; P.push([r, y - 0.03], [r, y + 0.03], [mix(0.56, 0.7, i / (n - 1)) * k, y + H / n / 2]); }
  const g = lathe(P, { seg, fillet: 0.02, steps: 1, cos: 0.3 }), Q = g.attributes.position, ridge = new THREE.Color(0xffcb34), fold = new THREE.Color(0xfff2d0), c = new THREE.Color();
  for (let i = 0; i < Q.count; i++) { const y = Q.getY(i), t = ((y + H) / H * n) % 1; c.lerpColors(fold, ridge, sstep(0.25, 0.8, 1 - Math.abs(t - 0.5) * 2)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
const triUp = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [0, h / 2]];

export default {
  id: 'elevator', label: 'Elevator', family: 'Contraptions', size: [3, 0.5, 3],
  build(opts = {}) {
    const [w, d] = dims(opts), m = new Model(), paint = enamel(), brass = mats.gold(), cloth = M(0xffffff, { tex: 'cloth', emissive: 0x6a4210, glow: 0.6 }), lit = M(0xffc21c, { kind: 'gloss', glow: 0.4, reflect: 0 });
    const E = (g, tone, o = {}) => m.add(g, paint, { tone, shade: lift, ...o });
    // frame: bottom flange, pale waist, thick top rim
    E(sweep(w, d, corner, soft([[0.5, BELLY], [0.3, BELLY], [0.16, -0.02], [0.04, -0.02], [0, 0.02], [0, 0.11], [0.075, 0.13]], 0.03), { cap: true }), BLUE);
    E(sweep(w, d, corner, [[0.075, 0.12], [0.075, 0.32]]), PALE);
    E(sweep(w, d, corner, soft([[0.08, 0.305], [0, 0.32], [0, TOP], [0.24, TOP], [0.25, 0.44]], 0.05, 2)), BLUE);
    E(bellyBand(w, d, corner, 0.38), PALE, { ao: false });
    const rib = tile(0.13, 0.23, { b: 0.028, h: 0.06 }).rotateX(Math.PI / 2); onSides(w, d, { pitch: 0.62, end: CUT + 0.05, out: -0.012, y: 0.215 }, (p, r) => E(rib, SUN, { p, r, ao: false }));
    // brass posts on the cut corners
    const post = rbox(0.34, 0.6, 0.12, 0.045, { seg: 1 }), knob = lathe([[0.085, 0], [0.085, 0.035], [0, 0.05]], { seg: 10, fillet: 0.03, steps: 1 }), c = CUT / 2 + 0.012;
    [[1, 1, 0.25], [1, -1, 0.75], [-1, -1, 1.25], [-1, 1, 1.75]].forEach(([sx, sz, a]) => { const r = [0, a * Math.PI, 0], x = sx * (w / 2 - c), z = sz * (d / 2 - c); m.add(post, brass, { p: [x, -0.07, z], r, ao: false }); E(knob, CREAM, { p: [x + sx * 0.035, 0.24, z + sz * 0.035], r: [Math.PI / 2, a * Math.PI, 0], ao: false }); });
    // square deck tiles
    const iw = w - 0.48, id = d - 0.48; E(seams(w, d, 0.22), 0x4f86d8, { p: [0, FLOOR, 0], ao: false });
    for (const a of spread(iw, 0.63)) for (const b of spread(id, 0.63)) E(tile(a.p - 0.026, b.p - 0.026, { b: 0.035 }), (a.i + b.i) % 2 ? 0xffffff : PALE, { p: [a.x, PANEL, b.x], ao: false });
    // plaque with up and down
    const k = signSize(w, d, 0.48, 1.55), pl = [[-0.44, -0.66], [0.44, -0.66], [0.44, 0.66], [-0.44, 0.66]].map(([x, y]) => [x * k, y * k]);
    m.add(emblem(pl.map(([x, y]) => [x * 1.13, y * 1.09]), 0.012, { round: 0.2 * k }), brass, { p: [0, PANEL, 0], ao: false }); E(emblem(pl, 0.02, { round: 0.15 * k }), BLUE, { p: [0, PANEL, 0], ao: false });
    const tri = emblem(triUp(0.62 * k, 0.46 * k), 0.012, { round: 0.07 * k }), glow = emblem(triUp(0.62 * k, 0.46 * k), 0.02, { round: 0.07 * k });
    for (const [n, s] of [['arrow_up', -1], ['arrow_down', 1]]) { const r = [0, s > 0 ? Math.PI : 0, 0]; E(tri, 0x9cc8ff, { p: [0, PANEL + 0.018, s * 0.31 * k], r, ao: false }); const nd = m.node(n, [0, PANEL + 0.018, s * 0.31 * k]); m.add(glow, lit, { in: nd, r, ao: false }); }
    // machines: all concertinas breathe together, so they share three nodes
    const { at, k: q } = machines(w, d), bel = m.node('bellows', [0, BELLY, 0]), foot = m.node('foot', [0, BELLY - H, 0]), puff = m.node('puff', [0, -0.2, 0], foot), seg = at.length > 2 ? 18 : 24, B = bellows(q, seg);
    const cloud = M(0xffffff, { emissive: 0xd8e4f4, glow: 0.35 }), ringlet = new THREE.TorusGeometry(0.2, 0.075, 6, 12).rotateX(Math.PI / 2); // a smoke ring, blown when the lift sinks
    for (const { x, z } of at) {
      m.add(B, cloth, { in: bel, p: [x, 0, z], ao: false, shade: lift });
      E(lathe([[0, -0.1], [0.4 * q, -0.1], [0.62 * q, -0.02], [0.64 * q, 0.07], [0.5 * q, 0.08]], { seg, fillet: 0.035, steps: at.length > 2 ? 1 : 2 }), BLUE, { in: foot, p: [x, 0, z] });
      m.add(lathe([[0, -0.17], [0.09, -0.17], [0.1, -0.2], [0.15, -0.2], [0.11, -0.13], [0.2, -0.09]], { seg: at.length > 2 ? 8 : 14, fillet: 0.02, steps: 1 }), brass, { in: foot, p: [x, 0, z] });
      m.add(ringlet, cloud, { in: puff, p: [x, 0, z], ao: false, shadow: false });
    }
    const g = m.done({ ground: false, ao: 0.45 }); pose(g, 1, true, 0); return g;
  },
  animate(g, t) { // squeeze, then a long push up; the return is slower and quiet
    const u = ((t % 5) + 5) % 5, up = u < 2.6, s = up ? mix(0.72, 1.3, sstep(0.25, 1.5, u)) + Math.sin(u * 9) * 0.02 : mix(1.3, 0.72, sstep(2.7, 4.8, u));
    pose(g, s, up, u > 3 && u < 4.6 ? (u - 3) / 1.6 : 0);
  },
  variants: [{ label: 'Standard 3 x 3 m', opts: {} }, { label: 'Small 1.5 x 1.5 m', opts: { size: [1.5, 0.5, 1.5] } }, { label: 'Long 7 x 2 m', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 6 m', opts: { size: [6, 0.5, 6] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts), { at, k } = machines(w, d); return [{ type: 'box', size: [w, TOP, d], note: 'solid, stand on it' }, ...at.map(({ x, z }) => ({ type: 'cylinder', size: [0.9 * k, 0.74], pos: [x, -0.74, z], note: 'bellows' }))]; },
  notes: 'A lift carried by a big concertina: blue frame with brass corner posts, clean pale tiles, and a plaque with an up and a down arrow. The bellows stretches as it rises and folds up as it sinks, letting out a smoke ring, and the arrow for the current direction lights up. Deck and bellows are solid; a bigger lift gets more tiles, ribs and concertinas at the same size.',
};
// s: stretch of the bellows (1 = rest), up: which arrow is lit, puff: 0..1 life of the little cloud
export function pose(g, s, up, puff) {
  const n = (k) => g.getObjectByName(k); n('bellows').scale.y = s; n('foot').position.y = BELLY - H * s; n('arrow_up').visible = up; n('arrow_down').visible = !up;
  const p = n('puff'); p.visible = puff > 0.01 && puff < 0.99; p.position.y = -0.17 - puff * 0.38; p.scale.y = Math.max(0.05, Math.sin(Math.sqrt(puff) * Math.PI));
}
