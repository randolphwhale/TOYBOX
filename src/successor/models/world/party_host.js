// Party Cup Host. One idea: the giant party cup IS the host. It stands on a round stage in front of a big scallop shell, hands on
// its hips (its handles), with a head of confetti.
//
// Nodes: `trophy` (the cup, hops), `topper` (star on the shell, sways), `lit0..2` (every third bulb switched on; show one at a time to
// make them chase), `pop0..2` (bursts of confetti, hidden while waiting). The game can call pose(group, t, party) with party = true in a cup.
import { Model, V3, TAU, rng, mix, sstep, lathe, rbox, tube, ball, extrude, lump, M } from '../worldkit.js';
import { toy, gold, T, patch, puffStar, fleck, ribbon, onCircle } from './_festive.js';

const STEPS = [[1.8, 0], [1.42, 0.24], [1.04, 0.48]], SH = 0.24, TOP = 0.72; // radius, foot of each step; rise; floor of the cup
const PARTY = [T.pink, T.lemon, T.sky, T.mint, T.lilac, T.white];

// ---- the shell: a fan of plump lobes from the hinge
const LOBES = 9, HINGE = [0, 0.62], SPAN = 2.2;
function shellPoint(u, r, d = 0) { // u -1..1 across the fan, r 0 hinge .. 1 rim, d 1 front .. -1 back: every lobe is a plump pillow
  const a = u * SPAN, lobe = Math.sqrt(Math.abs(Math.sin((u + 1) / 2 * LOBES * Math.PI))), k = mix(0.92, 1.03, lobe), tuck = 1 - 0.75 * r ** 6;
  const ox = Math.sin(a) * 2.08 * k, oy = 2.42 + Math.cos(a) * 1.92 * k, q = mix(0.12, 1, r), x = mix(HINGE[0], ox, q), y = mix(HINGE[1], oy, q);
  return [x, y, -1.34 + 0.6 * (x / 2.1) ** 2 + 0.16 * r * r + d * (0.05 + (d > 0 ? 0.19 : 0.12) * lobe * mix(0.4, 1, r) * tuck)];
}
function shell(m, paint) {
  const fade = (x, y) => mix(0.92, 1.12, sstep(0.8, 3.2, y));
  for (let l = 0; l < LOBES; l++) for (const [r0, r1, n] of [[0, 0.84, 3], [0.84, 1, 2]]) for (const d of [1, -1])
    m.add(patch(d > 0 ? 6 : 4, d > 0 ? n : n - 1, (i, j) => shellPoint(-1 + (l + (d > 0 ? i : 1 - i)) / LOBES * 2, mix(r0, r1, j), d), { cos: 0.1 }), paint, { tone: r0 ? T.cream : l % 2 ? T.pinkLight : T.pink, shade: r0 ? 1.12 : fade });
  m.add(patch(LOBES * 4, 1, (u, v) => shellPoint(-1 + u * 2, 1, 1 - v * 2), { cos: -0.5 }), paint, { tone: T.cream, shade: 1.12 }); // the edge
  for (const s of [-1, 1]) m.add(patch(1, 5, (u, v) => shellPoint(s, v, s > 0 ? 1 - u * 2 : u * 2 - 1)), paint, { tone: T.cream });
}

function podium(m, paint) {
  STEPS.forEach(([R, y], i) => {
    m.add(lathe([[R - 0.05, y], [R - 0.05, y + SH - 0.06]], { seg: 26, steps: 1 }), paint, { tone: i % 2 ? T.pink : T.violet });
    m.add(lathe([[R - 0.1, y + SH - 0.075], [R, y + SH - 0.075, 0.035], [R, y + SH, 0.05], [i < 2 ? STEPS[i + 1][0] - 0.1 : 0, y + SH]], { seg: 26, steps: 1 }), paint, { tone: T.cream, shade: 1.1 });
  });
  // carpet that runs down the steps
  const path = []; for (let i = 2; i >= 0; i--) { const [R, y] = STEPS[i]; if (i === 2) path.push([0.7, y + SH + 0.02]); path.push([R - 0.04, y + SH + 0.025], [R + 0.025, y + SH - 0.02], [R + 0.025, y + (i ? 0.03 : 0.0)]); }
  for (const [w0, w1, tone, d] of [[-0.5, -0.4, T.lemon, 0], [-0.4, 0.4, T.rose, 0], [0.4, 0.5, T.lemon, 0]])
    m.add(patch(3, path.length - 1, (u, v) => { const [r, y] = path[Math.round((1 - v) * (path.length - 1))], x = mix(w0, w1, u); return [x, y + d, Math.sqrt(r * r - x * x)]; }, { cos: 0.7 }), paint, { tone });
}

// ---- the cup
const CUP = [[0.6, 0], [0.62, 0.13, 0.05], [0.42, 0.2, 0], [0.24, 0.32, 0.1], [0.2, 0.42, 0], [0.3, 0.5, 0.04], [0.3, 0.56, 0.04], [0.22, 0.62, 0], [0.62, 0.8, 0.22], [0.84, 1.24, 0.3], [0.86, 1.8, 0.2], [0.98, 2.1, 0], [1.0, 2.2, 0.05], [0.9, 2.21, 0], [0.84, 2.0, 0]];
const bowlR = (y) => { for (let i = 8; i < 12; i++) { const [a, ya] = CUP[i], [b, yb] = CUP[i + 1]; if (y <= yb) return mix(a, b, Math.max(0, (y - ya) / (yb - ya))); } return 1; };
function cup(m, paint, metal) {
  const n = m.node('trophy', [0, TOP, 0.12]), I = { in: n };
  m.add(lathe(CUP, { seg: 20, steps: 2, cos: 0.2 }), metal, I);
  m.add(lathe([[0.64, 0], [0.68, 0.0], [0.68, 0.09, 0.03], [0.58, 0.1]], { seg: 24, steps: 1 }), paint, { ...I, tone: T.violet });
  // handles as arms, hands on hips
  for (const s of [-1, 1]) {
    m.add(tube([[s * 0.86, 1.82, 0], [s * 1.12, 1.94, 0], [s * 1.36, 1.72, 0], [s * 1.3, 1.3, 0], [s * 1.02, 1.06, 0], [s * 0.76, 1.1, 0]], (v) => mix(0.1, 0.085, v), undefined, { seg: 7, rings: 12, up: V3(0, 0, 1) }), metal, I);
    m.add(ball(0.17, 9, 6, 1, 0.9, 1), paint, { ...I, p: [s * 0.86, 1.08, 0.05], tone: T.white });
    m.add(tube([[s * 0.98, 1.05, 0.02], [s * 1.06, 1.08, 0.02]], 0.13, 0.13, { seg: 9, rings: 1 }), paint, { ...I, tone: T.white });
  }
  // the face, laid on the curve of the bowl
  const put = (geo, x, y, tone, out = 0, sc) => { const R = bowlR(y) + out, a = Math.asin(x / R); m.add(geo, paint, { ...I, p: [x, y, Math.cos(a) * R], r: [-0.08, a, 0], tone, ao: false, s: sc }); };
  for (const s of [-1, 1]) {
    put(ball(0.13, 12, 8, 1, 1.45, 0.42), s * 0.3, 1.6, T.ink, 0); put(ball(0.046, 7, 5, 1, 1.2, 0.5), s * 0.3 + 0.035, 1.68, T.white, 0.045);
    put(ball(0.11, 10, 6, 1.25, 0.8, 0.25), s * 0.54, 1.36, 0xff8f7a, 0);
  }
  const smile = []; for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI; smile.push([Math.cos(a) * 0.2, Math.sin(a) * 0.21, 0]); }
  put(extrude(smile.concat([[0.2, 0.035, 0.03], [-0.2, 0.035, 0.03]]), 0.07, { bevel: 0.02, bseg: 1 }), 0, 1.4, T.ink, 0.012);
  put(ball(0.11, 9, 6, 1, 0.62, 0.3), 0, 1.265, T.coral, 0.03);
  // confetti hair and streamers
  m.add(lump(0.84, { amp: 0.06, detail: 1, sq: 0.42, seed: 4 }), paint, { ...I, p: [0, 2.06, 0], tone: T.pinkLight });
  const R = rng(7); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.5) / 46) * 0.86, y = 2.08 + 0.37 * Math.sqrt(Math.max(0, 1 - (r / 0.9) ** 2)); m.add(fleck(0.22), paint, { ...I, p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [-1.2 + R() * 0.7, a, R() * 3], order: 'YXZ', tone: PARTY[i % 6], ao: false }); }
  [[0.98, T.sky], [2.1, T.lemon], [3.3, T.lilac], [4.3, T.mint], [5.25, T.rose]].forEach(([a, tone], k) => {
    const c = Math.cos(a), s = Math.sin(a), side = V3(c, 0, -s), P = (r, y, q = 0) => [s * r + c * q, y, c * r - s * q];
    m.add(ribbon([P(0.4, 2.3), P(0.75, 2.48), P(1.06, 2.32), P(1.12, 2.04, 0.05), P(1.0, 1.86, 0.07), P(1.06, 1.68 - (k % 2) * 0.1, 0.02), P(1.2, 1.62 - (k % 2) * 0.12, -0.05)], (v) => mix(0.17, 0.1, v), side, 14), paint, { ...I, tone, ao: false });
  });
}

function gifts(m, paint) {
  // left: a square parcel, a little crooked; right: a round hat box
  const bow = (o, tone) => { const n = (q) => ({ p: [o[0] + q[0], o[1] + q[1], o[2] + q[2]] }); for (const s of [-1, 1]) m.add(tube([[0, 0, 0], [s * 0.16, 0.14, 0.02], [s * 0.29, 0.1, 0], [s * 0.24, -0.01, 0], [0, 0, 0]], 0.028, 0.075, { seg: 4, rings: 9, up: V3(0, 0, 1) }), paint, { ...n([0, 0.03, 0]), r: [0, 0.35, 0], tone }); m.add(ball(0.075, 8, 6), paint, { ...n([0, 0.05, 0]), tone }); };
  const L = [-1.76, 0, 1.24], Rr = [1.76, 0, 1.24], r = [0, 0.32, 0];
  m.add(rbox(0.56, 0.48, 0.56, 0.05, { seg: 1 }), paint, { p: L, r, tone: T.mint });
  m.add(rbox(0.63, 0.13, 0.63, 0.04, { seg: 1 }), paint, { p: [L[0], 0.44, L[2]], r, tone: T.mint, shade: 1.08 });
  for (const q of [0, Math.PI / 2]) m.add(rbox(0.14, 0.59, 0.65, 0.03, { seg: 1 }), paint, { p: L, r: [0, 0.32 + q, 0], tone: T.rose });
  bow([L[0], 0.58, L[2]], T.rose);
  m.add(lathe([[0.29, 0], [0.31, 0.62]], { seg: 16, steps: 1 }), paint, { p: Rr, tone: T.lemon });
  m.add(lathe([[0.3, 0.56], [0.35, 0.56, 0.02], [0.35, 0.73, 0.04], [0, 0.75]], { seg: 16, steps: 1 }), paint, { p: Rr, tone: T.violet });
  m.add(lathe([[0.315, 0.2], [0.33, 0.21], [0.335, 0.35], [0.31, 0.36]], { seg: 16, steps: 1 }), paint, { p: Rr, tone: T.violet });
  bow([Rr[0], 0.75, Rr[2]], T.pink);
}

function bulbs(m, paint) {
  const on = M(0xfff3a0, { kind: 'glow' }), lit = [0, 1, 2].map((i) => m.node('lit' + i)); let k = 0;
  const add = (p) => { m.add(ball(0.078, 6, 3), paint, { p, tone: 0xffc24a, ao: false }); m.add(ball(0.1, 6, 4), on, { p, in: lit[k++ % 3], ao: false }); };
  onCircle(20, 1.755, (x, z) => { if (!(z > 1.6 && Math.abs(x) < 0.55)) add([x, 0.115, z]); }, TAU / 40);
  k = 0; for (let i = 0; i < 9; i++) { const p = shellPoint(-1 + (i + 0.5) / 9 * 2, 0.92, 1); add([p[0], p[1], p[2] + 0.02]); }
}

function pops(m, paint) {
  const R = rng(21);
  for (let k = 0; k < 3; k++) { const n = m.node('pop' + k, [0, TOP + 2.2, 0.12]);
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + k, r = 0.3 + R() * 1.1; m.add(fleck(0.25), paint, { in: n, p: [Math.sin(a) * r, 0.5 + R() * 1.1 - r * 0.25, Math.cos(a) * r * 0.8], r: [R() * 6, R() * 6, 0], tone: PARTY[(i + k) % 6], ao: false }); } n.visible = false; }
}

export function pose(group, t, party = false) {
  const g = (n) => group.getObjectByName(n), cupN = g('trophy'), step = party ? 0.13 : 0.45, phase = Math.floor(t / step) % 3;
  for (let i = 0; i < 3; i++) g('lit' + i).visible = phase === i;
  g('topper').rotation.y = Math.sin(t * (party ? 4 : 1.1)) * (party ? 0.7 : 0.45); g('topper').rotation.z = party ? Math.sin(t * 5) * 0.12 : 0;
  if (party) { const u = (t * 1.6) % 1, h = Math.sin(u * Math.PI), land = 1 - sstep(0, 0.16, u) + sstep(0.88, 1, u), dir = Math.floor(t * 1.6) % 2 ? 1 : -1; cupN.position.y = TOP + h * 0.3; cupN.scale.set(1 + land * 0.06, 1 - land * 0.1 + h * 0.04, 1 + land * 0.06); cupN.rotation.set(0, 0, dir * h * 0.09); }
  else { const b = Math.sin(t * 2.2); cupN.position.y = TOP; cupN.scale.set(1 - b * 0.008, 1 + b * 0.014, 1 - b * 0.008); cupN.rotation.set(0, Math.sin(t * 0.8) * 0.12, Math.sin(t * 1.1) * 0.018); }
  for (let i = 0; i < 3; i++) { const p = g('pop' + i), u = (t * 0.55 + i / 3) % 1; p.visible = party; p.scale.setScalar(Math.max(0.01, (1 - (1 - u) ** 3) * 1.1 * (1 - sstep(0.82, 1, u)))); p.position.y = TOP + 2.2 + 0.25 * u - 0.5 * u * u; p.rotation.y = i * 2 + u * 0.9; }
}

export default {
  id: 'party_host', label: 'Party Cup Host', family: 'Sports and party', size: [4.4, 4.8, 3.6],
  build(opts = {}) {
    const m = new Model(), paint = toy(), metal = gold();
    podium(m, paint); shell(m, paint); cup(m, paint, metal); gifts(m, paint); bulbs(m, paint); pops(m, paint);
    m.add(ball(0.4, 14, 8, 1.15, 0.95, 0.72), metal, { p: [0, 0.68, -1.27] }); m.add(lathe([[0.5, 0], [0.5, 0.1, 0.04], [0.3, 0.14]], { seg: 16, steps: 1 }), metal, { p: [0, 0.48, -1.0], s: [1, 1, 0.75] });
    m.add(tube([[0, 4.2, -1.3], [0, 4.42, -1.28]], 0.07, 0.07, { seg: 8, rings: 1 }), metal);
    const top = m.node('topper', [0, 4.5, -1.28]); m.add(puffStar(0.37, 0.15), metal, { in: top, ao: false });
    const g = m.done(); pose(g, 0, opts.state === 'party'); return g;
  },
  pose,
  animate(group, t, opts = {}) { pose(group, t, opts.state === 'party'); },
  variants: [{ label: 'Waiting for players', opts: { state: 'idle' } }, { label: 'Party on', opts: { state: 'party' } }],
  hitbox: [
    ...STEPS.map(([R, y], i) => ({ type: 'cylinder', size: [R, SH], pos: [0, y, 0], note: 'step ' + (i + 1) })),
    { type: 'cylinder', size: [0.92, 2.2], pos: [0, TOP, 0.12], note: 'the cup' },
    { type: 'box', size: [1.7, 3.85, 0.4], pos: [0, 0.5, -1.25], note: 'shell' },
    ...[-1, 1].map((q) => ({ type: 'box', size: [1.3, 2.5, 0.36], pos: [q * 1.4, 1.15, -0.95], rot: [0, -q * 0.38, 0], note: 'shell wing' })),
    { type: 'box', size: [0.62, 0.57, 0.62], pos: [-1.76, 0, 1.24], rot: [0, 0.32, 0], note: 'parcel' }, { type: 'cylinder', size: [0.34, 0.74], pos: [1.76, 0, 1.24], note: 'hat box' },
  ],
  notes: 'The giant party cup is the host: hands on hips, a big smile and a head full of confetti, on a round stage with a scallop shell behind it. While it waits it breathes and the bulbs blink slowly round the stage; during a cup it hops, the bulbs race and confetti shoots out. The steps, the cup, the shell and the two presents are solid, and you can jump up on all of them.',
};
