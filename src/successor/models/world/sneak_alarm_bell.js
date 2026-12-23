// Alarm Bell: a wind-up night watchman. A short buttoned coat, an absurdly long striped neck that crooks over like a swan's, and
// a big brass bell for a head: sleepy eyes, a moustache, the clapper under it, an ear trumpet to listen with and a red lamp for a crown.
// The game swings the node `bell` round Z; the neck hooks over from behind, so the bell always has room.
import { Model, THREE, M, C, V3, TAU, loft, lathe, tube, ring, ball, extrude, circlePts, paint, mix, clamp, sstep } from '../worldkit.js';

const COAT = 0x6670e6, COAT_D = 0x4850bf, CREAM = 0xfff3d6, BRASS = 0xffc64a, LAMP = 0xff3d3a;
const PIVOT = 2.84; // where the bell hangs
const STATES = ['asleep', 'alert', 'ringing'];

// barber stripes: one turn round the pole climbs exactly one repeat, so there is no seam. 1 x 0.44 m
const stripes = () => paint('alarmbell-stripes', 128, 128, [1, 0.44], (g, w, h) => {
  g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.fillStyle = '#6a74ec';
  for (const o of [-1, 0, 1]) { g.beginPath(); g.moveTo(0, (o + 1) * h); g.lineTo(w, o * h); g.lineTo(w, (o + 0.5) * h); g.lineTo(0, (o + 1.5) * h); g.fill(); }
});
// radius of the bell at height y below the pivot
const PROFILE = [[0.0, -0.05], [0.17, -0.05], [0.265, -0.13], [0.315, -0.3], [0.35, -0.5], [0.42, -0.65], [0.51, -0.75]];
const bellR = (y) => { for (let i = 2; i < PROFILE.length; i++) if (y >= PROFILE[i][1]) { const a = PROFILE[i - 1], b = PROFILE[i]; return mix(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1]))); } return 0.51; };

function build(opts = {}) {
  const m = new Model(), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.04 }), brass = M(BRASS, { kind: 'metal', reflect: 0.32, rim: 0.35 }), pole = M(0xffffff, { tex: stripes(), kind: 'gloss', reflect: 0.05 }), glow = M(0xffffff, { kind: 'glow' });
  const body = m.node('body');
  // ---- boots and coat
  for (const s of [-1, 1]) {
    m.add(loft([[0, 0.155, 0.25, 0.05, 2.5], [0.05, 0.17, 0.27, 0.05, 2.4], [0.13, 0.16, 0.23, 0.03, 2.2], [0.2, 0.11, 0.12, -0.05], [0.28, 0.1, 0.1, -0.07]], { seg: 12, rings: 5, capA: false, capB: false }), toy, { in: body, tone: 0xa8623f, p: [s * 0.2, 0, 0.2], r: [0, s * 0.22, 0], shade: 1.25 });
  }
  m.add(loft([[0.18, 0.12, 0.12], [0.15, 0.5, 0.47], [0.2, 0.535, 0.5], [0.34, 0.49, 0.46], [0.62, 0.41, 0.385], [0.88, 0.355, 0.33], [1.02, 0.27, 0.25], [1.07, 0.16, 0.15]], { seg: 22, rings: 10, capA: false }), toy, { in: body, tone: COAT, shade: 1.12 });
  m.add(ring(0.205, 0.525, 0.49, 0.04, 0.05, { seg: 5, rings: 22, n: 11 }), toy, { in: body, tone: CREAM });
  // front flap with three buttons, broad collar
  m.add(tube([[0, 0.24, 0.5], [0, 0.6, 0.4], [0, 0.93, 0.325]], (v) => mix(0.075, 0.055, v), 0.022, { seg: 6, rings: 5, up: V3(0, 0, 1) }), toy, { in: body, tone: CREAM });
  for (const [y, z] of [[0.38, 0.477], [0.6, 0.42], [0.81, 0.375]]) m.add(ball(1, 10, 6, 0.06, 0.06, 0.035), toy, { in: body, tone: BRASS, p: [0, y, z], r: [-0.25, 0, 0], ao: false, shade: 1.15 });
  m.add(lathe([[0.17, 0], [0.33, -0.09, 0.03], [0.345, -0.045, 0.02], [0.24, 0.075, 0.05], [0.16, 0.06]], { seg: 18, fillet: 0.02, steps: 1 }), toy, { in: body, tone: COAT_D, p: [0, 1.0, 0], shade: 1.2 });
  // the winding key in his back
  m.add(lathe([[0.13, 0], [0.12, 0.05], [0.05, 0.06]], { seg: 14, fillet: 0.02, steps: 1 }), brass, { in: body, p: [0, 0.6, -0.37], r: [-Math.PI / 2 + 0.2, 0, 0] });
  const key = m.node('key', [0, 0.61, -0.4], body, [0.2, 0, 0]);
  m.add(lathe([[0.04, 0], [0.04, 0.2]], { seg: 8, fillet: 0 }), brass, { in: key, r: [-Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) m.add(extrude(circlePts(0.125, 12, s * 0.13, 0, 0.115), 0.07, { bevel: 0.025, bseg: 1, holes: [circlePts(0.05, 6, s * 0.14, 0).reverse()] }), brass, { in: key, p: [0, 0, -0.2], ao: false });
  // arms, pivoting at the shoulders
  for (const s of [-1, 1]) {
    const a = m.node(s < 0 ? 'armL' : 'armR', [s * 0.3, 0.88, 0.02], body);
    m.add(tube([[0, 0.02, 0], [s * 0.11, -0.12, 0.03], [s * 0.15, -0.3, 0.07]], (v) => mix(0.085, 0.1, v), (v) => mix(0.085, 0.1, v), { seg: 8, rings: 4, up: V3(0, 0, 1) }), toy, { in: a, tone: COAT, shade: 1.15 });
    m.add(ring(0, 0.075, 0.075, 0.04, 0.035, { seg: 5, rings: 10, n: 8 }), toy, { in: a, tone: CREAM, p: [s * 0.15, -0.31, 0.075], r: [-0.2, 0, s * 0.12] });
    m.add(ball(0.105, 10, 7, 0.95, 1.05, 1), toy, { in: a, tone: 0xffffff, p: [s * 0.155, -0.41, 0.09], ao: false, shade: 1.1 });
    m.add(ball(0.042, 8, 6, 1, 1.3, 1), toy, { in: a, tone: 0xffffff, p: [s * 0.09, -0.375, 0.155], ao: false, shade: 1.1 });
  }
  // ---- the long neck, hooked over from behind
  const neck = m.node('neck', [0, 0.95, 0], body), N = (y, z) => [0, y - 0.95, z];
  m.add(tube([N(0.8, 0), N(1.15, 0), N(1.45, -0.16), N(1.76, -0.52), N(2.2, -0.68), N(2.68, -0.62), N(2.95, -0.32), N(2.97, 0.02)], (v) => mix(0.125, 0.085, v), (v) => mix(0.125, 0.085, v), { seg: 10, rings: 22, up: V3(0, 0, 1) }), pole, { in: neck, shade: 1.12 });
  m.add(ring(1.095, 0.145, 0.15, 0.05, 0.05, { seg: 8, rings: 16, n: 10 }), brass, { in: body });
  m.add(ball(1, 12, 8, 0.125, 0.115, 0.125), brass, { in: neck, p: N(2.97, 0) }); // knuckle the bell hangs from
  // lamp crown
  m.add(lathe([[0.1, 0], [0.19, 0.0], [0.2, 0.06], [0.14, 0.075]], { seg: 14, fillet: 0.02, steps: 1 }), brass, { in: neck, p: N(3.03, 0) });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.add(tube([[0, 0, 0], [0, 0.08, 0.035], [0, 0.16, 0.045]], (v) => 0.05 * (1 - v * 0.55), 0.02, { seg: 6, rings: 3, up: V3(0, 0, 1) }), brass, { in: neck, p: [Math.sin(a) * 0.175, 2.115, Math.cos(a) * 0.175], r: [0, a, 0], ao: false }); }
  const dome = () => lathe([[0.135, 0], [0.135, 0.11, 0.05], [0.07, 0.21, 0.06], [0, 0.225]], { seg: 12, steps: 2 });
  m.add(dome(), M(LAMP, { kind: 'gloss', reflect: 0.06 }), { in: m.node('lampOff', N(3.09, 0), neck), tone: 0xe07078, ao: false });
  m.add(dome(), glow, { in: m.node('lampOn', N(3.09, 0), neck), tone: 0xff5a4a, ao: false, shade: (x, y) => mix(1.5, 0.9, clamp(y / 0.2)) });
  const beacon = m.node('beacon', N(3.2, 0), neck), beam = M(0xff6a5a, { kind: 'glow', opacity: 0.55, side: THREE.DoubleSide });
  for (const s of [-1, 1]) m.add(tube([[s * 0.1, 0, 0], [s * 0.62, 0, 0]], (v) => mix(0.05, 0.17, v), (v) => mix(0.05, 0.17, v), { seg: 10, rings: 1, caps: false }), beam, { in: beacon, ao: false, shadow: false });
  // ---- the bell: his head
  const bell = m.node('bell', N(PIVOT, 0), neck);
  m.add(lathe([[0.03, -0.16], [0.26, -0.24], [0.33, -0.55], [0.44, -0.8], [0.515, -0.82, 0.02], [0.53, -0.765, 0.02], [0.46, -0.7, 0.04], [0.365, -0.53, 0.12], [0.32, -0.3, 0.12], [0.27, -0.13, 0.08], [0.17, -0.05, 0.05], [0, -0.03]], { seg: 26, steps: 1 }), brass, { in: bell, shade: (x, y, z, nx, ny) => (ny < -0.05 && Math.hypot(x, z) < 0.45 ? 0.62 : 1.05) });
  m.add(ring(-0.71, 0.475, 0.475, 0.022, 0.03, { seg: 5, rings: 24, n: 12 }), toy, { in: bell, tone: COAT, shade: 1.1, ao: false });
  m.add(ring(-0.135, 0.265, 0.265, 0.028, 0.03, { seg: 5, rings: 18, n: 9 }), toy, { in: bell, tone: COAT, shade: 1.1, ao: false });
  m.add(lathe([[0.07, -0.06], [0.06, 0.05]], { seg: 10, fillet: 0 }), brass, { in: bell });
  const at = (a, y, out = 0) => { const r = bellR(y) + out; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  // nose and moustache
  m.add(ball(1, 12, 8, 0.085, 0.075, 0.08), toy, { in: bell, tone: 0xff8f7a, p: at(0, -0.44, 0.045), ao: false, shade: 1.12 });
  for (const s of [-1, 1]) m.add(tube([at(s * 0.02, -0.515, 0.04), at(s * 0.3, -0.535, 0.06), at(s * 0.62, -0.6, 0.05), at(s * 0.86, -0.525, 0.045)], (v) => 0.075 * Math.pow(Math.sin(Math.PI * clamp(0.22 + v * 0.76)), 0.8), (v) => 0.055 * Math.pow(Math.sin(Math.PI * clamp(0.25 + v * 0.73)), 0.7), { seg: 8, rings: 8, up: V3(s * 0.4, 0, 1) }), toy, { in: bell, tone: 0xffffff, ao: false, shade: 1.15 });
  // eyes, awake and asleep, each with their brows
  const open = m.node('eyesOpen', [0, -0.3, 0], bell), shut = m.node('eyesShut', [0, -0.3, 0], bell);
  for (const s of [-1, 1]) {
    const e = at(s * 0.44, -0.3, -0.005), p = [e[0], 0, e[2]], q = [0, s * 0.4, 0];
    m.add(ball(1, 12, 8, 0.108, 0.13, 0.06), toy, { in: open, p, r: q, ao: false, shade: 1.15 });
    m.add(ball(1, 10, 8, 0.055, 0.07, 0.025), toy, { in: open, tone: C.ink, p: [p[0] - s * 0.005, -0.005, p[2] + 0.047], r: q, ao: false });
    m.add(ball(0.02, 6, 5), toy, { in: open, p: [p[0] + 0.02, 0.025, p[2] + 0.07], ao: false, shade: 1.3 });
    const L = (x, y, z) => { const c = Math.cos(s * 0.4), n = Math.sin(s * 0.4); return [p[0] + x * c + z * n, y, p[2] - x * n + z * c]; };
    m.add(ball(1, 12, 6, 0.108, 0.115, 0.055), toy, { in: shut, tone: 0xf2b23e, p, r: q, ao: false, shade: 1.1 });
    m.add(tube([L(-0.1, -0.005, 0.035), L(-0.05, -0.045, 0.053), L(0, -0.06, 0.056), L(0.05, -0.045, 0.053), L(0.1, -0.005, 0.035)], 0.02, 0.02, { seg: 6, rings: 6, up: V3(0, 0, 1) }), toy, { in: shut, tone: C.ink, ao: false });
    for (const [nd, y, k] of [[open, 0.17, 0.05], [shut, 0.125, -0.03]]) m.add(tube([L(-s * 0.085, y - k * 0.3, 0.02), L(0, y + 0.025, 0.045), L(s * 0.09, y - k, 0.015)], (v) => 0.034 * (0.5 + Math.sin(v * Math.PI) * 0.6), 0.03, { seg: 6, rings: 5, up: V3(0, 0, 1) }), toy, { in: nd, tone: 0xffffff, ao: false, shade: 1.15 });
  }
  // clapper: tongue and bow tie in one
  const clap = m.node('clapper', [0, -0.3, 0], bell);
  m.add(lathe([[0.028, -0.5], [0.028, 0]], { seg: 8, fillet: 0 }), brass, { in: clap }); m.add(ball(0.125, 12, 8, 1, 0.95, 1), toy, { in: clap, tone: LAMP, p: [0, -0.6, 0], ao: false, shade: 1.1 });
  // ear trumpet on one side, a stub of an ear on the other
  const ear = m.node('ear', [0.27, -0.3, 0], bell);
  const horn = [[0.02, 0, 0], [0.16, -0.03, 0.01], [0.25, 0.08, 0.05], [0.29, 0.25, 0.14], [0.31, 0.36, 0.27]];
  m.add(tube(horn, (v) => mix(0.05, 0.075, v) + 0.12 * Math.pow(v, 5), undefined, { seg: 12, rings: 9, up: V3(0, 0, 1), caps: false }), brass, { in: ear, ao: false });
  m.add(tube([horn[4], [0.3, 0.3, 0.2], [0.29, 0.25, 0.14]], (v) => mix(0.18, 0.05, v), undefined, { seg: 12, rings: 2, up: V3(0, 0, 1), caps: false }), toy, { in: ear, tone: COAT_D, ao: false });
  m.add(ball(1, 12, 8, 0.06, 0.09, 0.07), brass, { in: ear, p: [0.03, 0, 0] });
  m.add(ball(1, 12, 8, 0.05, 0.1, 0.08), brass, { in: bell, p: [-0.325, -0.32, 0] });
  // a dream bubble at the nose
  m.add(ball(0.13, 12, 8), M(0xc8f0ff, { kind: 'glass', opacity: 0.6 }), { in: m.node('bubble', at(0.12, -0.46, 0.11), bell), p: [0.05, -0.05, 0.08], ao: false, shadow: false });
  // sound: broken hoops flying outward
  for (let k = 0; k < 2; k++) { const w = m.node('wave' + k, N(2.08, 0), neck, [0, k * 0.6, 0]);
    for (let i = 0; i < 4; i++) { const P = Array.from({ length: 5 }, (_, j) => { const a = (i + 0.14 + j * 0.18) / 4 * TAU; return [Math.sin(a), 0, Math.cos(a)]; }); m.add(tube(P, (v) => 0.06 * Math.sqrt(Math.sin(Math.PI * mix(0.06, 0.94, v))), undefined, { seg: 5, rings: 7 }), glow, { in: w, tone: 0xffe45a, ao: false, shadow: false }); } }
  const g = m.done(); animate(g, 0.7, opts); return g;
}

function animate(g, t, opts = {}) {
  const N = (n) => g.getObjectByName(n), st = STATES.includes(opts.state) ? opts.state : 'asleep', sleep = st === 'asleep', loud = st === 'ringing', S = Math.sin;
  N('eyesOpen').visible = !sleep; N('eyesShut').visible = sleep; N('bubble').visible = sleep; N('beacon').visible = loud; N('wave0').visible = N('wave1').visible = loud;
  const blink = loud ? S(t * TAU * 2.5) > -0.3 : st === 'alert' && (t % 1) < 0.5; N('lampOn').visible = blink; N('lampOff').visible = !blink;
  const body = N('body'), neck = N('neck'), bell = N('bell'), clap = N('clapper'), ear = N('ear'), key = N('key'), L = N('armL'), R = N('armR'), eyes = N('eyesOpen');
  if (sleep) {
    const b = S(t * TAU / 4);
    body.position.y = 0; body.rotation.set(0, 0, 0); body.scale.set(1 - b * 0.008, 1 + b * 0.012, 1 - b * 0.008);
    neck.position.y = 0.95 - 0.07; neck.rotation.set(0.1 + b * 0.012, 0, 0.03); bell.rotation.set(-0.02 + b * 0.015, 0, -0.1 + b * 0.02); clap.rotation.set(-0.2, 0, 0.1);
    ear.rotation.set(0, 0, -0.45 + b * 0.05); key.rotation.z = Math.floor(t * 2) / 2 * 0.5 + sstep(0.35, 0.5, t % 0.5) * 0.25; L.rotation.set(0, 0, 0.05); R.rotation.set(0, 0, -0.05); N('bubble').scale.setScalar(0.75 + b * 0.35);
  } else if (!loud) {
    const look = S(t * TAU / 4), q = (t % 4) - 3.8;
    body.position.y = 0; body.rotation.set(0, 0, 0); body.scale.set(0.985, 1.02, 0.985);
    neck.position.y = 0.95 + 0.05; neck.rotation.set(-0.02, look * 0.3, 0); bell.rotation.set(-0.03, look * 0.25, S(t * TAU / 2) * 0.03); clap.rotation.set(0, 0, 0);
    ear.rotation.set(S(t * TAU) * 0.1, S(t * TAU / 2) * 0.35, 0.1); key.rotation.z = t * 2; L.rotation.set(-0.5, 0, 0.15); R.rotation.set(0, 0, 2.25); eyes.scale.set(1.1, 1.1 * (q > 0 ? Math.max(0.1, Math.abs(1 - q * 10)) : 1), 1.05);
  } else {
    const sw = S(t * 14), jit = S(t * 61), jit2 = S(t * 47 + 1);
    body.position.y = Math.abs(S(t * 14)) * 0.05; body.rotation.set(jit2 * 0.015, 0, jit * 0.02 - sw * 0.045); body.scale.set(1 + sw * sw * 0.02, 1 - sw * sw * 0.02 + 0.02, 1 + sw * sw * 0.02);
    neck.position.y = 1; neck.rotation.set(jit2 * 0.012, 0, -sw * 0.05 + jit * 0.012); bell.rotation.set(0, 0, sw * 0.6); clap.rotation.set(0, 0, -S(t * 14 - 1.1) * 0.75);
    ear.rotation.set(0, 0, 0.1 + S(t * 14 - 0.8) * 0.3); key.rotation.z = t * 16; L.rotation.set(0, 0, -2.3 - S(t * 21) * 0.4); R.rotation.set(0, 0, 2.3 + S(t * 21 + 1) * 0.4); eyes.scale.set(1.18, 1.18, 1.1);
    N('beacon').rotation.y = t * 7;
    for (let k = 0; k < 2; k++) { const f = (t / 0.85 + k * 0.5) % 1, w = N('wave' + k), r = mix(0.72, 1.55, f), th = Math.max(0.02, 1.5 * (1 - f)); w.scale.set(r, th * 1.3, r); }
  }
}

export default {
  id: 'sneak_alarm_bell', label: 'Alarm Bell', family: 'Cards, arcade, stealth and crafting', size: [1.4, 3.2, 1.4],
  build, animate,
  variants: [{ label: 'Asleep', opts: { state: 'asleep' } }, { label: 'Alert, listening', opts: { state: 'alert' } }, { label: 'Ringing', opts: { state: 'ringing' } }],
  hitbox: [
    { type: 'cylinder', size: [0.52, 1.06], pos: [0, 0, 0], note: 'solid coat and boots' },
    { type: 'box', size: [0.26, 1.0, 0.5], pos: [0, 1.0, -0.25], note: 'lower neck' },
    { type: 'box', size: [0.26, 1.05, 0.34], pos: [0, 2.0, -0.56], note: 'crook behind the bell' },
    { type: 'cylinder', size: [0.5, 0.95], pos: [0, 2.0, 0], note: 'the bell: hit it to make a noise' },
    { type: 'cylinder', size: [0.22, 0.36], pos: [0, 2.95, 0], note: 'lamp crown' },
  ],
  notes: 'A wind-up night watchman with a bell for a head. While all is calm he dozes with a dream bubble at his nose and his lamp out. When he hears something his eyes pop open, he lifts a hand for silence, turns his ear trumpet about and the lamp blinks. When a guard spots you the bell swings, the arms flail, the key spins, the lamp sweeps and the whole toy rattles with rings of sound. The coat, neck and bell are solid.',
};
