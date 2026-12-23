// Climbing rope: a fat laid rope with big tied knots, hung from one bent timber that curls up at the tip. See dev/models/BRIEF.md.
// Pivot of the 'rope' node = the old anchor (default 7 m up), rope length 5 m. opts: length, anchor, frame, sway like the old part.
import { THREE, Model, mats, M, C, V3, TAU, clamp, mix, tube, loft, lathe, ring, lump, ball } from '../worldkit.js';
import { ROPE, RAD, laidRope, laidShade, tiedKnot, knotShade, whipping, tassel, sweepXY } from './_climbrope.js';

const R = 0.105, KNOT = 0.29, VIOLET = 0xa066f0;
const dims = ({ length = 5, anchor = 7 } = {}) => { const L = clamp(length, 1, 32); return { L, A: Math.max(L + 0.5, anchor) }; };

// centre line of the bent timber: up the left, over the rope, then a curl that stays above the swing
const spine = (A) => {
  const P = [[-1.08, 0], [-1.2, A * 0.25], [-1.25, A * 0.55], [-1.22, Math.max(A - 0.85, A * 0.6)], [-1.05, A - 0.2], [-0.62, A + 0.22], [0, A + 0.31]];
  for (let i = 0; i <= 9; i++) { const a = (-100 + i * 50) * RAD, r = 0.43 - i * 0.033; P.push([0.72 + Math.cos(a) * r, A + 0.8 + Math.sin(a) * r]); }
  return P.map(([x, y]) => V3(x, y, 0));
};

function timber(m, A) {
  const wood = mats.wood(0xffffff), stone = mats.stone(0xfff4de), metal = M(0xffffff, { kind: 'metal' });
  const curve = new THREE.CatmullRomCurve3(spine(A), false, 'centripetal'), top = A + 1.1;
  const w = (s, len) => mix(0.27, 0.185, clamp(s / top)) + 0.09 * Math.max(0, 1 - s / 1.3) ** 2 - 0.095 * clamp((s - top) / (len - top));
  m.add(sweepXY(curve, w, { rings: 32, seg: 12 }), wood, { tone: 0xf0ae62 });
  { const e = curve.getPointAt(1); m.add(ball(0.13, 10, 7), wood, { p: [e.x, e.y, 0], tone: C.woodLight }); }
  // boulders packed round the foot
  for (const [x, z, r, s, k] of [[-1.27, 0.33, 0.2, 3, 1], [-0.8, 0.3, 0.27, 5, 1.02], [-1.0, -0.36, 0.24, 8, 1], [-0.64, -0.08, 0.2, 11, 1.06]])
    m.add(lump(r, { amp: 0.09, detail: r > 0.25 ? 2 : 1, sq: 0.8, seed: s, flat: -0.1 }), stone, { p: [x, 0.115, z], shade: k });
  // painted bands bound round the post
  const len = curve.getLength(), cord = M(0xffffff, { tex: 'cloth', rim: 0.3 }), by = Math.min(Math.max(A * 0.24, 1.35), A * 0.5);
  for (const [y, h, g, tone] of [[by, 0.3, 0.045, VIOLET], [by + 0.2, 0.1, 0.06, C.cream]]) { const a = y - h / 2, e = 0.03;
    m.add(sweepXY(curve, (s) => w(s, len) + (s < a + e * 0.5 || s > a + h - e * 0.5 ? g - 0.02 : g), { seg: 12, rings: 4, from: a / len, to: (a + h) / len }), cord, { tone }); }
  // iron strap over the timber, with the eye the rope hangs from
  m.add(tube([0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i / 8 * TAU; return V3(0, A + 0.31 + Math.sin(a) * 0.205, Math.cos(a) * 0.205); }), 0.1, 0.035, { closed: true, seg: 8, rings: 16, up: V3(0, 0, 1), square: 4 }), metal, { tone: C.gold });
  m.add(ring(0, 0.09, 0.09, 0.032, 0.032, { seg: 6, rings: 12, n: 8 }), metal, { p: [0, A + 0.05, 0], r: [Math.PI / 2, 0, 0], tone: C.gold });
  // the timber is still alive: a sprig with two leaves
  const leaf = (r, x, y, z, l) => m.add(loft([[0, 0.02, 0.02], [l * 0.35, l * 0.3, 0.035], [l * 0.7, l * 0.24, 0.03], [l, 0.01, 0.01]], { seg: 8, rings: 5 }), wood, { p: [x, y, z], r, tone: C.leafLight });
  leaf([0.2, 0, 0.75], -1.18, A - 0.1, 0.05, 0.5); leaf([0.15, 0, -0.35], -1.12, A - 0.02, 0.05, 0.4);
}

export default {
  id: 'climb_rope', label: 'Climbing Rope', family: 'Climbing', size: [2.8, 7, 0.4],
  build(opts = {}) {
    const { L, A } = dims(opts), m = new Model(), rope = M(0xffffff, { tex: 'cloth', rim: 0.3 }), metal = M(0xffffff, { kind: 'metal' });
    if (opts.frame !== false) timber(m, A);
    else { m.add(lathe([[0, 0.1], [0.12, 0.02], [0.3, 0.04], [0.3, 0.13], [0, 0.13]], { seg: 16, fillet: 0.03, steps: 1 }), metal, { p: [0, A - 0.0, 0], tone: C.gold }); m.add(ring(0, 0.09, 0.09, 0.032, 0.032, { seg: 6, rings: 12, n: 8 }), metal, { p: [0, A + 0.0, 0], r: [Math.PI / 2, 0, 0], tone: C.gold }); }
    const n = m.node('rope', [0, A, 0]), put = (g, tone, o = {}) => m.add(g, rope, { in: n, tone, ao: false, ...o });
    // loop through the eye, bound shut
    put(ring(0, 0.11, 0.13, 0.05, 0.05, { seg: 6, rings: 14, n: 8 }), ROPE, { p: [0, -0.09, 0], r: [0, 0, Math.PI / 2] });
    put(whipping(-0.3, R * 1.12, 4, 0.032), VIOLET);
    put(laidRope(-0.2, -L + 0.08, R), ROPE, { shade: laidShade(R) });
    // knots: evenly spaced handholds
    const N = Math.max(1, Math.round((L - 0.6) / 0.95)), gap = (L - 0.75) / N;
    for (let i = 0; i < N; i++) put(tiedKnot(KNOT), VIOLET, { p: [0, -0.75 - (i + 0.35) * gap, 0], r: [0, i * 1.3, 0], shade: knotShade(KNOT) });
    const t = m.node('tassel', [0, -L + 0.12, 0], n);
    m.add(whipping(-0.04, R * 1.1, 2, 0.04), rope, { in: t, tone: VIOLET, ao: false }); m.add(tassel(0.52, 0.25), rope, { in: t, p: [0, -0.08, 0], tone: ROPE, ao: false, shade: (x, y, z) => mix(0.85, 1.12, clamp(Math.hypot(x, z) / 0.17)) });
    return m.done({ ground: opts.frame !== false });
  },
  // idle sway like the old part (opts.sway degrees), growing now and then into a wide swing
  animate(group, t, { sway = 8 } = {}) {
    const n = group.getObjectByName('rope'), q = group.getObjectByName('tassel'), w = TAU / 3, big = 0.5 - 0.5 * Math.cos(t * w / 6);
    const a = (sway * 0.5 + 16 * big * big) * RAD; n.rotation.x = a * Math.sin(t * w); n.rotation.z = sway * 0.35 * RAD * Math.sin(t * w + 1.2);
    q.rotation.x = -a * 1.1 * Math.sin(t * w - 0.9); q.rotation.z = 0.08 * Math.sin(t * w + 0.4);
  },
  variants: [{ label: 'Standard', opts: {} }, { label: 'Short', opts: { length: 2.5, anchor: 4 } }, { label: 'Long', opts: { length: 9, anchor: 11 } }, { label: 'No frame', opts: { frame: false } }],
  hitbox: (opts = {}) => { const { L, A } = dims(opts), o = [{ type: 'cylinder', size: [0.45, L], pos: [0, A - L, 0], sensor: true, node: 'rope', note: 'grab zone, moves with the rope' }];
    if (opts.frame !== false) o.push({ type: 'cylinder', size: [0.42, 0.26], pos: [-1.06, 0, 0], note: 'boulders' }, { type: 'box', size: [0.46, A - 0.55, 0.46], pos: [-1.2, 0.2, 0], note: 'post' }, { type: 'box', size: [0.95, 0.4, 0.4], pos: [-0.72, A - 0.28, 0], rot: [0, 0, 0.75], note: 'bend' }, { type: 'box', size: [1.2, 0.38, 0.38], pos: [0.05, A + 0.15, 0], note: 'arm' }, { type: 'box', size: [0.95, 0.9, 0.34], pos: [0.72, A + 0.36, 0], note: 'curl' });
    return o; },
  notes: 'A fat twisted rope with big violet knots to hold, hanging from one living timber that bends over and curls up at the tip. The rope sways from its iron eye and the frayed tassel lags behind. '
    + 'The timber and its boulders are solid; the rope is only a grab zone. It now has one post instead of two, so one side is fully open.',
};
