// Wave director: a toy war drum in a bent-wood yoke. Two sticks on ball joints beat it, a crest of five flaps flips up wave by
// wave, and a great horn rides on top. Nodes: drum, stickL, stickR, flap0..flap4, horn, posy (cleared only).
import { Model, THREE, mats, M, C, V3, TAU, mix, sstep, loft, lathe, tube, ring, ball, lump, extrude, rbox, shiftUV } from '../worldkit.js';
import { front, rig, settle } from './_waves.js';

const BERRY = 0xd42a6c, PLUM = 0x8e2f86, LIME = 0xb4ec2c, IVORY = 0xfff0d2, HONEY = 0xf0b45c;
const DY = 1.2, TILT = -0.3, YR = 0.77, HALF = 0.36, HEAD = 0.5;          // drum centre height, tilt back, yoke radius, half depth, hide radius
const SH = [0.83, 1.3, 0.3], STICK = 0.6;                                 // shoulder joint, stick length
const FLAP_A = [-46, -23, 0, 23, 46].map((d) => d * Math.PI / 180);
const RZ = [Math.PI / 2, 0, 0];

const UP = V3(0, 1, 0), aim = (x, y, z) => new THREE.Quaternion().setFromUnitVectors(UP, V3(x, y, z).normalize());
const READY = [-1, 1].map((s) => aim(s * 0.02, 1, 0.5)), CHEER = [-1, 1].map((s) => aim(s * 0.3, 1, 0.25)), HIT = [-1, 1].map((s) => aim(s * -0.68, 0.16, 0.36));

function pose(g, t, opts = {}) {
  const st = opts.state || 'idle', N = (n) => g.getObjectByName(n), run = st === 'running', done = st === 'cleared', up = opts.waves ?? (done ? 5 : run ? 3 : 0);
  // running: boom, boom, boom-boom. One bar is 1.6 s; each stick lifts slowly and falls fast
  const bar = (t / 1.6) % 1, L = [0, 0.5], R = [0.25, 0.625]; let thump = 0;
  const strike = (hits) => { let k = 0; for (const h of hits) { let d = bar - h; d -= Math.round(d); const w = d < 0 ? sstep(-0.07, 0, d) : 1 - sstep(0.015, 0.11, d); k = Math.max(k, w); if (d >= 0) thump = Math.max(thump, Math.exp(-d * 26)); } return k; };
  const kL = run ? strike(L) : 0, kR = run ? strike(R) : 0;
  [['stickL', 0, kL], ['stickR', 1, kR]].forEach(([n, i, k]) => { const s = N(n); if (!s) return; s.quaternion.copy(done ? CHEER[i] : READY[i]).slerp(HIT[i], k);
    if (!run) s.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * TAU * (done ? 1.25 : 0.4) + i * (done ? Math.PI : 0.5)) * (done ? 0.08 : 0.06), 0, Math.sin(t * TAU * (done ? 1.25 : 0.4) + i * 2) * (done ? 0.2 : 0.03)))); });
  const drum = N('drum'); if (drum) { drum.scale.set(1 + thump * 0.03, 1 + thump * 0.03, 1 - thump * 0.09); drum.rotation.x = TILT + thump * -0.05 + (run ? 0 : Math.sin(t * TAU * 0.4) * 0.012); }
  const toot = run ? Math.max(0, Math.sin(t * TAU / 1.6)) : done ? 0.4 + 0.4 * Math.sin(t * TAU * 1.25) : 0, horn = N('horn');
  if (horn) { horn.scale.setScalar(1 + 0.05 * toot); horn.rotation.z = 0.05 * Math.sin(t * TAU * (run ? 0.625 : 0.4)) * (run || done ? 1.4 : 0.5); }
  for (let i = 0; i < 5; i++) { const f = N('flap' + i); if (!f) break; const on = i < Math.floor(up) ? 1 : i === Math.floor(up) ? up % 1 : 0;
    const wob = on ? 0.07 * Math.sin(t * TAU * 0.625 * (done ? 2 : 1) - i * 0.8) : 0, last = run && i === up - 1 ? 0.14 * Math.sin(t * TAU * 1.25) : 0; f.rotation.set(mix(1.78, 0.02, on) + wob + last, 0, -FLAP_A[i], 'ZXY'); }
  const posy = N('posy'); if (posy) { posy.rotation.z = 0.12 * Math.sin(t * TAU * 0.625); posy.scale.setScalar(1 + 0.06 * Math.sin(t * TAU * 1.25)); }
}

function hornParts(m, horn, toy, done) {
  const P = [[-0.7, 0.52, -0.06], [-0.56, 0.27, -0.04], [-0.26, 0.13, 0], [0.08, 0.2, 0.05], [0.33, 0.42, 0.12], [0.45, 0.68, 0.2]].map((p) => V3(...p)), c = new THREE.CatmullRomCurve3(P, false, 'centripetal');
  const w = (v) => mix(0.05, 0.215, Math.pow(v, 1.15)) + 0.012 * Math.sin(v * 40) * (v < 0.3 ? 0.5 : 0); m.add(tube(P, w, w, { seg: 12, rings: 12, up: V3(0, 0, 1), caps: false }), toy, { in: horn, tone: IVORY, shade: 1.12 });
  const along = (g, v, slide = 0) => { const T = c.getTangentAt(v), p = c.getPointAt(v).addScaledVector(T, slide); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, T)); g.translate(p.x, p.y, p.z); return g; };
  m.add(along(lathe([[0.2, -0.12], [0.255, -0.06, 0.03], [0.265, 0.01], [0.335, 0.13, 0.05], [0.315, 0.175, 0.03], [0.245, 0.02, 0.03], [0.1, -0.02, 0.05], [0, -0.04]], { seg: 16, steps: 1 }), 1), toy, { in: horn, tone: BERRY, shade: 1.1 });
  for (const v of [0.34, 0.7]) m.add(along(lathe([[w(v) - 0.02, -0.055], [w(v) + 0.035, -0.055], [w(v) + 0.035, 0.055], [w(v) - 0.02, 0.055]], { seg: 12, fillet: 0.03, steps: 1 }), v), toy, { in: horn, tone: v < 0.5 ? LIME : BERRY });
  m.add(along(lathe([[0.03, -0.07], [0.085, -0.06, 0.03], [0.055, 0.08]], { seg: 10, steps: 2 }), 0), toy, { in: horn, tone: BERRY });
  if (done) { const T = c.getTangentAt(1), e = c.getPointAt(1).addScaledVector(T, 0.02), y = m.node('posy', [e.x, e.y, e.z], horn);
    [[0, 0.33, 0.1, 0xff8fc0], [-0.17, 0.2, 0.17, 0xffffff], [0.18, 0.2, 0.1, 0xffd83a]].forEach(([x, h, z, col], i) => {
      m.add(tube([[x * 0.2, -0.1, 0], [x * 0.8, h * 0.6, z * 0.6], [x, h, z]], 0.025, 0.025, { seg: 5, rings: 3 }), toy, { in: y, tone: C.leafLight });
      m.add(front(extrude(Array.from({ length: 20 }, (_, k) => { const a = k / 20 * TAU, r = 0.155 * (0.72 + 0.28 * Math.abs(Math.cos(a * 2.5))); return [Math.cos(a) * r, Math.sin(a) * r, 0]; }), 0.07, { bevel: 0.03, bseg: 1 }), -1), toy, { in: y, tone: col, p: [x, h, z], r: [-0.35, 0, i] });
      m.add(ball(0.06, 8, 6, 1, 1, 0.7), toy, { in: y, tone: i === 2 ? C.orange : C.yellow, p: [x, h + 0.013, z + 0.035] }); }); }
}

export default {
  id: 'wave_director', label: 'Gauntlet Wave Director', family: 'Waves, stickers and boxes', size: [1.6, 3.2, 1.6],
  build(opts = {}) {
    const m = new Model(), wood = mats.wood(0xffffff), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03 }), hide = M(0xffffff, { tex: 'paper' }), done = opts.state === 'cleared';
    // foot: a drum-shaped wooden dais with a berry skirt
    m.add(loft([[0, 0.74, 0.74, 0, 4], [0.03, 0.8, 0.8, 0, 4], [0.12, 0.8, 0.8, 0, 4], [0.16, 0.74, 0.74, 0, 4]], { seg: 28, rings: 5 }), toy, { tone: BERRY });
    [1.26, 1.46, 1.5, 1.46, 1.26].forEach((l, i) => m.add(shiftUV(rbox(0.285, l, 0.13, 0.035, { seg: 1 }), i * 0.37, i * 0.71).translate(0, -l / 2, 0).rotateZ(Math.PI / 2), wood, { p: [0, 0.185, (i - 2) * 0.292], r: [-Math.PI / 2, 0, 0], tone: i % 2 ? 0xe8a850 : HONEY, shade: 1.08 }));
    // yoke: one bent beam, from the dais up one side, over the drum and down again
    const yp = [[-0.7, 0.2, 0], [-0.765, 0.7, 0]]; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI; yp.push([Math.sin(a) * YR, DY + Math.cos(a) * YR, 0]); } yp.push([0.765, 0.7, 0], [0.7, 0.2, 0]);
    m.add(tube(yp, 0.135, 0.07, { seg: 12, rings: 24, up: V3(-1, 0, 0), square: 4, caps: false }), wood, { tone: HONEY, shade: 1.08 });
    for (const s of [-1, 1]) {
      m.add(loft([[0.22, 0.13, 0.27, 0, 4], [0.3, 0.13, 0.25, 0, 4], [0.5, 0.1, 0.17, 0, 4], [0.54, 0.075, 0.13, 0, 4]], { seg: 14, rings: 5, capA: false }), toy, { tone: PLUM, p: [s * 0.71, 0, 0] });
      // axle boss, and the ball joint that carries a drum stick
      m.add(lathe([[0.15, -0.16], [0.15, 0.05], [0.1, 0.09], [0, 0.1]], { seg: 12, fillet: 0.035, steps: 1 }), toy, { tone: PLUM, p: [s * 0.83, DY - 0.04, 0], r: [0, 0, -s * Math.PI / 2] });
      m.add(tube([[s * 0.8, DY + 0.06, 0.08], [s * 0.86, DY + 0.05, 0.2], [SH[0] * s, SH[1] - 0.02, SH[2]]], 0.055, 0.055, { seg: 8, rings: 4 }), toy, { tone: PLUM });
      m.add(ball(0.105, 10, 7), toy, { tone: LIME, p: [SH[0] * s, SH[1], SH[2]] });
      const k = m.node(s < 0 ? 'stickL' : 'stickR', [SH[0] * s, SH[1], SH[2]]);
      m.add(lathe([[0.04, 0.05], [0.036, 0.3], [0.045, STICK - 0.04]], { seg: 8 }), wood, { in: k, tone: HONEY, shade: 1.15 });
      m.add(lathe([[0.05, 0.42], [0.075, 0.44], [0.075, 0.49], [0.05, 0.51]], { seg: 10, fillet: 0.02, steps: 1 }), toy, { in: k, tone: BERRY });
      m.add(lump(0.155, { amp: 0.05, f: 6, seed: 3, detail: 2 }), hide, { in: k, tone: IVORY, shade: 1.12, p: [0, STICK, 0], ao: false });
    }
    // the drum
    const d = m.node('drum', [0, DY, 0], undefined, [TILT, 0, 0]), rad = (z) => 0.505 + 0.075 * (1 - (z / HALF) ** 2);
    m.add(lathe([-1, -0.5, 0, 0.5, 1].map((k) => [rad(k * HALF), k * HALF, 0]), { seg: 24 }), toy, { in: d, r: RZ, tone: BERRY, shade: 1.12 });
    for (const s of [-1, 1]) {
      m.add(lathe([[HEAD + 0.02, 0], [HEAD - 0.12, 0.035, 0.2], [0, 0.06]], { seg: 24, steps: 1 }), hide, { in: d, p: [0, 0, s * (HALF + 0.045)], r: [s * Math.PI / 2, 0, 0], tone: IVORY, shade: 1.12 });
      m.add(lathe([[HEAD, -0.07], [HEAD + 0.095, -0.06], [HEAD + 0.095, 0.06], [HEAD - 0.03, 0.075]], { seg: 24, fillet: 0.04, steps: 2 }), toy, { in: d, p: [0, 0, s * HALF], r: [s * Math.PI / 2, 0, 0], tone: PLUM });
    }
    // a stitched patch on the back skin: this drum has seen a few gauntlets
    m.add(front(extrude([[-0.15, -0.13], [0.14, -0.15], [0.16, 0.12], [-0.13, 0.15]], 0.05, { bevel: 0.018, bseg: 1, steps: 1 }), -0.004), toy, { in: d, tone: LIME, p: [0.12, -0.1, -HALF - 0.092], r: [0, Math.PI, 0.2], ao: false });
    for (const [x, y, r] of [[-0.02, -0.03, 1.4], [0.26, -0.18, 1.4], [0.17, 0.05, -0.1], [0.07, -0.25, -0.1]]) m.add(tube([[-0.045, 0, 0], [0.045, 0, 0]], 0.014, 0.014, { seg: 5, rings: 1, up: V3(0, 0, 1) }), toy, { in: d, tone: BERRY, p: [x, y, -HALF - 0.112], r: [0, 0, r], ao: false });
    // zigzag lacing, hoop to hoop
    const n = 11, lace = []; for (let i = 0; i < n * 2; i++) { const a0 = i / (n * 2) * TAU, a1 = (i + 1) / (n * 2) * TAU, s = i % 2 ? 1 : -1; lace.push([0, 0.5, 1].map((k) => { const a = mix(a0, a1, k), z = s * mix(-0.27, 0.27, k), r = rad(z) + 0.008; return [Math.sin(a) * r, Math.cos(a) * r, z]; })); }
    for (const l of lace) m.add(tube(l, 0.024, 0.024, { seg: 4, rings: 2, caps: false, up: V3(0, 0, 1) }), hide, { in: d, tone: IVORY, shade: 1.1 });
    // the painted monster paw: hit me here
    const mark = (pts, x, y, r = 0) => m.add(front(extrude(pts, 0.05, { bevel: 0.018, bseg: 1, round: 0.06, steps: 2 }), -0.004), toy, { in: d, tone: BERRY, shade: 1.1, p: [x, y, HALF + 0.045 + 0.057 - 0.12 * (x * x + y * y)], r: [0, 0, r] });
    mark([[-0.2, -0.12, 0.08], [-0.09, -0.19, 0.05], [0, -0.155, 0.05], [0.09, -0.19, 0.05], [0.2, -0.12, 0.08], [0.13, 0.05, 0.09], [0, 0.1, 0.09], [-0.13, 0.05, 0.09]], 0, -0.1);
    for (const [x, y, r] of [[-0.215, 0.1, 0.5], [0, 0.17, 0], [0.215, 0.1, -0.5]]) mark([[-0.075, -0.08, 0.06], [0.075, -0.08, 0.06], [0.07, 0.05, 0.05], [0, 0.185, 0.01], [-0.07, 0.05, 0.05]], x, y, r);
    // crest flaps: plum on the back, lime with an ivory pip on the front
    FLAP_A.forEach((a, i) => { const f = m.node('flap' + i, [Math.sin(a) * (YR + 0.085), DY + Math.cos(a) * (YR + 0.085), 0.1], undefined, [0, 0, -a]), o = [[-0.15, 0.0, 0.03], [0.15, 0.0, 0.03], [0.165, 0.13, 0.08], [0, 0.37, 0.05], [-0.165, 0.13, 0.08]];
      m.add(extrude(o, 0.08, { bevel: 0.03, bseg: 1, steps: 1 }), toy, { in: f, tone: PLUM }); m.add(front(extrude(o.map(([x, y, r]) => [x * 0.86, 0.018 + y * 0.88, r]), 0.05, { bevel: 0.018, bseg: 1, steps: 1 })), toy, { in: f, tone: LIME, shade: 1.15, p: [0, 0, 0.034], ao: false });
      m.add(ball(0.055, 8, 5, 1, 1, 0.4), toy, { in: f, tone: 0xffffff, p: [0, 0.135, 0.058] }); });
    // cradle and horn
    m.add(loft([[2.02, 0.16, 0.14, 0, 4], [2.1, 0.1, 0.1, 0, 3], [2.2, 0.085, 0.085, 0, 2], [2.3, 0.17, 0.12, 0, 3]], { seg: 14, rings: 6 }), wood, { tone: HONEY, p: [0, -0.01, -0.06] });
    hornParts(m, m.node('horn', [0, 2.23, -0.06]), toy, done);
    const g = rig(m.done()); pose(g, 0.6, opts); return settle(g);
  },
  animate: pose,
  variants: [{ label: 'Waiting', opts: { state: 'idle' } }, { label: 'Wave 3 running', opts: { state: 'running' } }, { label: 'All waves cleared', opts: { state: 'cleared' } }],
  hitbox: [
    { type: 'cylinder', size: [0.85, 0.25], pos: [0, 0, 0], note: 'dais, low step' },
    { type: 'box', size: [1.7, 1.85, 0.86], pos: [0, 0.2, 0], note: 'drum and yoke' },
    { type: 'box', size: [1.3, 0.9, 0.55], pos: [0, 2.3, 0.05], note: 'horn' },
    { type: 'cylinder', size: [1.5, 2.4], pos: [0, 0, 0], sensor: true, note: 'close enough to beat the drum' },
  ],
  notes: 'A toy war drum with a monster paw painted on the skin. When the gauntlet starts its two padded sticks beat the drum, the horn toots, and one spike of the green crest flips up for each wave. When every wave is beaten the whole crest stands up, the sticks wave in the air and flowers pop out of the horn. The drum, frame, foot and horn are solid; the sticks are not.',
};
