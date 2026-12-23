// Teleporter Pad: a round porcelain music box. A swirl turns in its top, three snail-horn curls stand round it, and two
// candy-striped hoops float up and down between them. Everything in the pair colour tells you which pad is the partner, and so does
// the picture in the middle of the swirl (heart, star, clover...), for players who can not tell the colours apart.
//
// Nodes: `disc` (turns about y), `ring0` and `ring1` (float at RING[i].y, turn about y), `key` (turns about its own z).
// The game may call pose(group, t, k): k = 0 resting .. 1 whisking somebody away.
import { Model, M, C, V3, TAU, THREE, mix, sstep, tint, paint, lathe, tube, extrude, ball, heartPts, starPts, circlePts, smooth } from '../worldkit.js';

const TOP = 0.33, POST = 0.9, PAIR = Math.PI / 3; // walking height, how far out the curls stand, angle of the first curl (so the front is open)
export const RING = [{ y: 0.84, r: 0.66, w: 0.07 }, { y: 1.38, r: 0.48, w: 0.06 }];
const CREAM = 0xfff3da, GOLD = 0xffc632;

const polar = (f, n = 40) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, r = f(a); return [Math.sin(a) * r, Math.cos(a) * r, 0]; }).reverse();
// flat pictures about 0.42 m across; q = 0.5 gives a coarser outline for the small golden copies
const SIGN = {
  heart: (q = 1) => heartPts(0.42, Math.round(28 * q) + 2),
  star: () => starPts(0.23, 0.125).map((p, i) => [...p, i % 2 ? 0.02 : 0.045]),
  clover: (q = 1) => polar((a) => 0.13 + 0.085 * Math.sqrt(Math.abs(Math.sin(a * 2))), q < 1 ? 24 : 40),
  sun: (q = 1) => polar((a) => 0.175 + 0.035 * Math.cos(a * 8), 48 * q),
  moon: (q = 1) => { const o = [], A = 16 * q, B = 12 * q; for (let i = 0; i <= A; i++) { const a = 0.72 + i / A * (TAU - 1.44); o.push([Math.cos(a) * 0.22 + 0.03, Math.sin(a) * 0.22, 0]); } for (let i = 1; i < B; i++) { const a = TAU - 1.27 - i / B * (TAU - 2.54); o.push([Math.cos(a) * 0.15 + 0.152, Math.sin(a) * 0.15, 0]); } return o; },
  diamond: () => [[0, -0.23, 0.04], [0.18, 0, 0.04], [0, 0.23, 0.04], [-0.18, 0, 0.04]],
  drop: (q = 1) => polar((a) => { const k = Math.abs(a > Math.PI ? a - TAU : a); return 0.155 + 0.09 * Math.exp(-k * k * 7); }, 44 * q),
  flower: (q = 1) => polar((a) => 0.17 + 0.045 * Math.cos(a * 5), 50 * q),
};
// the game's eight channels
export const CHANNELS = {
  A: [0xff4545, 'heart'], B: [0x3f86ff, 'star'], C: [0x3fc85c, 'clover'], D: [0xffcf2e, 'sun'], E: [0x9a62ff, 'moon'], F: [0xff9024, 'diamond'], G: [0x22c4b4, 'drop'], H: [0xff74b4, 'flower'],
};
const look = (o) => { const ch = CHANNELS[o.channel] || CHANNELS.A; return { col: o.color ?? ch[0], sign: SIGN[o.sign] ? o.sign : ch[1] }; };

// barber stripe: one turn round the hoop's thickness moves it along by one stripe
const stripes = (col) => paint('teleporter-stripe-' + col, 64, 64, 1, (g, w, h) => {
  g.fillStyle = '#fff6e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#' + new THREE.Color(col).getHexString();
  for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(0, k * h); g.lineTo(w, (k + 1) * h); g.lineTo(w, (k + 1.64) * h); g.lineTo(0, (k + 0.64) * h); g.fill(); }
});
function hoop(r, w, n) {
  const g = tube(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [Math.sin(a) * r, 0, Math.cos(a) * r]; }), w, w, { closed: true, seg: 6, rings: 30 });
  const u = g.attributes.uv; let U = 0, V = 0; for (let i = 0; i < u.count; i++) { U = Math.max(U, u.getX(i)); V = Math.max(V, u.getY(i)); }
  for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / U, u.getY(i) / V * n); return g;
}
// one fat arm of the swirl, lying flat: thin at the rim, plump in the middle
function arm() {
  const L = [], R = []; for (let i = 0; i <= 11; i++) { const t = i / 11, r = mix(0.3, 0.75, t), a = t * 2.1, w = mix(0.62, 0.08, t ** 0.8); L.push([Math.cos(a - w) * r, Math.sin(a - w) * r, 0]); R.push([Math.cos(a + w) * r, Math.sin(a + w) * r, 0]); }
  return extrude([...L, ...R.reverse()], 0.05, { bevel: 0.018, bseg: 1 }).rotateX(-Math.PI / 2);
}
// a horn that leans out, comes back and winds up like a snail shell (in the plane x = outward, y = up)
function horn() {
  const c = [-0.03, 1.54], pts = [[0, TOP], [0, 0.56], [0.04, 0.92], [0.17, 1.26]].map((p) => V3(p[0], p[1], 0));
  for (let i = 0; i <= 12; i++) { const t = i / 12, a = 0.02 + t * TAU * 1.12, r = mix(0.25, 0.1, t ** 0.9); pts.push(V3(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 0)); }
  return { c, g: tube(pts, (v) => mix(0.128, 0.06, sstep(0.1, 0.95, v)), undefined, { seg: 7, rings: 28, up: V3(0, 0, 1) }) };
}

export function pose(group, t, k = 0) {
  const n = (s) => group.getObjectByName(s), d = n('disc'); if (!d) return; const w = TAU / 12; // everything repeats every 12 s
  d.rotation.y = t * w * 2;
  for (const i of [0, 1]) { const q = n('ring' + i); q.position.y = RING[i].y + Math.sin(t * w * 4 - i * 0.9) * 0.085 * (1 - k); q.rotation.set(Math.sin(t * w * 3 + i * 2) * 0.05, t * w * (i ? -4 : 3), Math.cos(t * w * 3 + i * 2) * 0.05); q.scale.setScalar(1 - k * 0.1); }
  n('key').rotation.z = -t * w * 3;
}

export default {
  id: 'teleporter', label: 'Teleporter Pad', family: 'Contraptions', size: [2.2, 1.9, 2.2],
  build(opts = {}) {
    const { col, sign } = look(opts), m = new Model(), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.04, glow: 0.1, emissive: 0xffe6b8 }), lac = M(col, { tex: 'paint', kind: 'gloss', reflect: 0.04, glow: 0.18, emissive: col }), gold = M(GOLD, { kind: 'metal', glow: 0.13, emissive: 0xffb020 });
    const deep = tint(col, -0.1);
    // the box: cream foot, coloured drum with the music pins in it, cream lip
    m.add(lathe([[1.04, 0], [1.05, 0.08], [0.95, 0.1]], { seg: 32, fillet: 0.03, steps: 1 }), toy, { tone: CREAM });
    m.add(lathe([[0.955, 0.08], [0.93, 0.15], [0.955, 0.23]], { seg: 32, fillet: 0.03, steps: 1 }), lac);
    m.add(lathe([[0.93, 0.22], [1.02, 0.22], [1.02, TOP, 0.06], [0.83, TOP, 0.02], [0.82, 0.28]], { seg: 32, fillet: 0.045, steps: 1 }), toy, { tone: CREAM });
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, y = [0.135, 0.185, 0.15, 0.19, 0.125, 0.17, 0.19][i % 7]; m.add(ball(0.036, 6, 3), gold, { p: [Math.sin(a) * 0.945, y, Math.cos(a) * 0.945] }); }
    // the turning swirl
    const disc = m.node('disc', [0, 0.28, 0]);
    m.add(lathe([[0.835, 0.299], [0, 0.299]], { seg: 32, fillet: 0 }), lac); // the bed the swirl glides over
    const ARM = arm(); for (let i = 0; i < 3; i++) m.add(ARM, toy, { in: disc, p: [0, 0.02, 0], r: [0, i / 3 * TAU, 0], tone: CREAM });
    m.add(lathe([[0.31, 0.045], [0, 0.045]], { seg: 20, fillet: 0 }), toy, { in: disc, tone: CREAM });
    m.add(lathe([[0.36, 0.01], [0.36, 0.06], [0.3, 0.06], [0.3, 0.04]], { seg: 24, fillet: 0.02, steps: 1 }), toy, { in: disc, tone: GOLD });
    m.add(smooth(extrude(SIGN[sign](), 0.05, { bevel: 0.015, round: 0, steps: 2, bseg: 1 }), 0.8).rotateX(-Math.PI / 2), toy, { in: disc, p: [0, 0.045, 0], s: [1.2, 1, 1.2], tone: deep });
    // three curls in golden cups, the pair's picture in gold in the eye of each
    const h = horn(), medal = smooth(extrude(SIGN[sign](0.5), 0.24, { bevel: 0.03, round: 0, steps: 1, bseg: 1 }), 0.8).scale(0.8, 0.8, 1).translate(h.c[0] + 0.01, h.c[1], 0);
    for (let i = 0; i < 3; i++) { const a = PAIR + i / 3 * TAU, o = { p: [Math.sin(a) * POST, 0, Math.cos(a) * POST], r: [0, a - Math.PI / 2, 0] };
      m.add(h.g, lac, o);
      m.add(lathe([[0.15, TOP - 0.05], [0.16, TOP + 0.05], [0.13, TOP + 0.08], [0.162, TOP + 0.11], [0.162, TOP + 0.16], [0.11, TOP + 0.165]], { seg: 10, fillet: 0.02, steps: 1 }), gold, { p: o.p });
      m.add(medal, gold, o); }
    // floating hoops
    const st = M(0xffffff, { tex: stripes(col), kind: 'gloss', reflect: 0.04, glow: 0.12 });
    RING.forEach((q, i) => m.add(hoop(q.r, q.w, i ? 5 : 7), st, { in: m.node('ring' + i, [0, q.y, 0]), ao: false }));
    // the wind-up key
    const ka = -0.36, key = m.node('key', [Math.sin(ka) * 0.93, 0.14, Math.cos(ka) * 0.93], undefined, [-0.62, ka, 0]); key.rotation.order = 'YXZ';
    m.add(lathe([[0.085, 0], [0.085, 0.08], [0.045, 0.1], [0.045, 0.18], [0, 0.18]], { seg: 8, fillet: 0.01, steps: 1 }).rotateX(Math.PI / 2), gold, { in: key });
    for (const s of [-1, 1]) m.add(extrude(circlePts(0.115, 12), 0.07, { bevel: 0.018, bseg: 1, holes: [circlePts(0.05, 7)] }), gold, { in: key, p: [s * 0.105, 0, 0.24] });
    const g = m.done(); pose(g, 0); return g;
  },
  pose,
  animate(group, t) { pose(group, t); },
  variants: [{ label: 'Red heart pair', opts: { channel: 'A' } }, { label: 'Blue star pair', opts: { channel: 'B' } }, { label: 'Purple moon pair', opts: { channel: 'E' } }],
  hitbox: [
    { type: 'cylinder', size: [1.02, TOP], pos: [0, 0, 0], note: 'pad, stand on it' },
    ...[0, 1, 2].flatMap((i) => { const a = PAIR + i / 3 * TAU, at = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r]; return [
      { type: 'cylinder', size: [0.15, 0.77], pos: at(POST + 0.02, TOP), note: 'stem' },
      { type: 'box', size: [0.2, 0.74, 0.5], pos: at(POST - 0.01, 1.1), rot: [0, a, 0], note: 'curl' }]; }),
  ],
  notes: 'A porcelain music box you can stand on. The swirl in the top turns, two striped hoops float up and down between three snail curls, and a small wind-up key goes round at the edge. Two pads that belong together share a colour and also a picture, such as a heart or a star, which sits in the middle of the swirl and in gold inside every curl. The pad and the three curls are solid; the hoops and the key are not, so Pip can walk on between the curls from any side.',
};
