// Hoop. One idea: a tree frog hugging a lotus stem, and its long pink tongue is the ring. Score, and it gulps with delight.
//
// Nodes: `frog` (squashes), in it `eyes` / `happy` (open or squeezed shut), `net` (bends), `flash` (stars, shown for a moment).
// The game may call score(group, s) with s = seconds since the ball went in; big s = at rest.
import { Model, V3, TAU, loft, tube, ring, ball, extrude, starPts, circlePts, skinGrid, sstep, mix, warp } from '../worldkit.js';
import { toy, cord, wave, net, bend, patch, pop } from './_goals.js';

const RIM = [0, 3.05, 0.55], R = 0.475, RT = 0.055;          // ring centre, radius and thickness: 84 cm clear, for a 76 cm ball
const LIME = 0xa8e23a, LIMED = 0x6cbf2c, CREAM = 0xfff3cf, PINK = 0xff5c93, PINKL = 0xffa3c0, MOUTH = 0x9c1f4d, STEM = 0x27b56a, PAD = 0x1fbf8f, INK = 0x22213a;
// The face is the backboard: a wide, soft slab, almost flat in front. Half width and half depth at height y.
const HY = 2.9, HH = 0.5, HZ = -0.17, HE = 3.2;
const half = (y) => { const q = (y - HY) / HH, k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(q), 2.5)), 1 / 2.5); return [k * mix(0.8, 0.7, q * 0.5 + 0.5), 0.2 * Math.pow(k, 0.7)]; };
const face = (x, y) => { const [w, d] = half(y); return HZ + d * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / (w || 1)), HE)), 1 / HE); };
const EYE = [0.43, 3.4, -0.12];

function frog(m, f, open, happy) {
  const t = toy(), tone = (y0, y1) => (x, y) => mix(0.9, 1.04, sstep(y0, y1, y));
  m.add(skinGrid(24, 12, (u, v) => { const y = HY - HH * Math.cos(v * Math.PI) * 0.999, [w, d] = half(y), a = u * TAU, s = Math.sin(a), c = Math.cos(a), k = 1 / Math.pow(Math.abs(s) ** HE + Math.abs(c) ** HE, 1 / HE); return V3(s * k * w, y, HZ + c * k * d); }), t, { in: f, tone: LIME, shade: tone(2.4, 3.1) });
  // mouth: a huge happy D, cream lip, deep raspberry inside
  const D = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, c = Math.cos(a), s = Math.sin(a); return [c * 0.57, 3.06 + (s > 0 ? s * 0.13 - 0.05 * (1 - c * c) : s * 0.36)]; });
  m.add(patch(D, face, 0.012, { c: [0, 2.98], rings: 3 }), t, { in: f, tone: MOUTH, ao: false });
  m.add(tube(D.map(([x, y]) => V3(x, y, face(x, y) + 0.008)), 0.042, 0.034, { closed: true, seg: 4, rings: 26, up: V3(0, 0, 1) }), t, { in: f, tone: CREAM });
  for (const s of [-1, 1]) {
    m.add(patch(circlePts(0.085, 12, s * 0.625, 2.86, 0.065), face, 0.01, { c: [s * 0.625, 2.86], rings: 2, dome: 0.014 }), t, { in: f, tone: PINKL });
    // eyes stand on top, half sunk in the head
    m.add(ball(0.255, 14, 9, 1, 1, 0.86), t, { in: f, p: [s * EYE[0], EYE[1], EYE[2]], tone: LIME });
    m.add(ball(0.2, 14, 7, 1, 1, 0.5), t, { in: open, p: [s * EYE[0], 0.01, 0.155], r: [-0.05, s * 0.1, 0], tone: 0xfffdf6 });
    m.add(ball(0.125, 10, 6, 0.82, 1, 0.34), t, { in: open, p: [s * (EYE[0] - 0.02), -0.01, 0.24], tone: INK });
    m.add(ball(0.042, 6, 4, 1, 1, 0.5), t, { in: open, p: [s * (EYE[0] - 0.02) + 0.035, 0.045, 0.277], tone: 0xffffff });
    m.add(tube([[-0.13, -0.05, 0.19], [-0.07, 0.045, 0.232], [0, 0.08, 0.24], [0.07, 0.045, 0.232], [0.13, -0.05, 0.19]], (v) => 0.034 * Math.sin(Math.PI * mix(0.2, 0.8, v)), undefined, { seg: 5, rings: 7, up: V3(0, 0, 1) }), t, { in: happy, p: [s * EYE[0], 0, 0], tone: INK });
    m.add(ball(0.024, 5, 4), t, { in: f, p: [s * 0.06, 3.27, face(0.06, 3.27)], tone: LIMED });
  }
  // back of the head: three soft spots
  for (const [x, y, r] of [[-0.3, 3.02, 0.17], [0.26, 3.1, 0.13], [0.42, 2.8, 0.1]]) m.add(ball(r, 9, 4, 1, 0.9, 0.2), t, { in: f, p: [x, y, HZ - half(y)[1] + 0.004], tone: LIMED });
}
function body(m) {
  const t = toy();
  const by = loft([[1.42, 0.12, 0.12], [1.5, 0.26, 0.2], [1.75, 0.34, 0.27], [2.05, 0.3, 0.25], [2.35, 0.26, 0.2], [2.62, 0.36, 0.16]].map(([y, a, b]) => [y, a, b, -0.11]), { seg: 14, rings: 9 });
  m.add(by, t, { tone: LIME });
  m.add(ball(1, 14, 8, 0.24, 0.36, 0.2), t, { p: [0, 1.88, 0.01], tone: CREAM });
  const limb = (pts, w0, w1) => tube(pts, (v) => mix(w0, w1, v), undefined, { seg: 6, rings: 7 });
  for (const s of [-1, 1]) {
    m.add(limb([[s * 0.2, 2.34, -0.1], [s * 0.39, 2.24, -0.16], [s * 0.4, 2.08, -0.34], [s * 0.15, 2.1, -0.46]], 0.085, 0.06), t, { tone: LIME });       // arms hug the stem
    m.add(tube([[s * 0.15, 1.6, -0.08], [s * 0.34, 1.82, -0.01], [s * 0.49, 1.83, -0.02], [s * 0.53, 1.68, -0.08], [s * 0.4, 1.47, -0.19], [s * 0.15, 1.34, -0.3]], (v) => mix(0.13, 0.06, v), undefined, { seg: 6, rings: 10 }), t, { tone: LIME, shade: 0.97 });
    for (const [y, z] of [[2.1, -0.45], [1.33, -0.3]]) for (let k = -1; k <= 1; k++) m.add(ball(0.058, 5, 4), t, { p: [s * (0.1 + 0.02 * Math.abs(k)), y + k * 0.085, z + (k ? 0.02 : 0)], tone: PINKL });
  }
}
function stand(m) {
  const t = toy(), wood = [[0, 0.08, -0.25], [0.05, 0.7, -0.25], [0.02, 1.3, -0.26], [0, 2, -0.27], [0, 2.66, -0.22]];
  m.add(tube(wood, (v) => mix(0.17, 0.125, v) + 0.02 * Math.pow(Math.cos(v * 5 * Math.PI), 6), undefined, { seg: 10, rings: 15, up: V3(0, 0, 1) }), t, { tone: STEM });
  // lily pad: a fat round cushion with the notch and a turned-up lip
  const N = 0.34, NOTCH = 0.65 - Math.PI, edge = (u) => { const a = (u - 0.5) * TAU, d = Math.abs(Math.abs(a) - Math.PI); return [a, 1 - 0.42 * Math.pow(Math.max(0, 1 - d / N), 0.8)]; };
  const S = [[0, 0.52], [0.03, 0.6], [0.11, 0.64], [0.165, 0.61], [0.15, 0.55], [0.125, 0.42], [0.15, 0.2], [0.16, 0.02]];
  m.add(skinGrid(28, S.length - 1, (u, v) => { const [y, r] = S[Math.round(v * (S.length - 1))], [a, k] = edge(u); return V3(Math.sin(a + NOTCH) * r * k, y, Math.cos(a + NOTCH) * r * k); }, { capB: true, capA: true }), t, { tone: PAD, p: [0, 0, -0.03], shade: (x, y, z) => mix(0.86, 1.16, sstep(0.44, 0.6, Math.hypot(x, z)) * sstep(0.05, 0.12, y)) });
  for (let i = 0; i < 6; i++) { const a = Math.PI + NOTCH + (i + 1) / 7 * TAU; m.add(tube([0.3, 0.45, 0.57].map((q, k) => V3(Math.sin(a) * q, [0.13, 0.13, 0.152][k], Math.cos(a) * q - 0.03)), (v) => mix(0.028, 0.012, v), 0.014, { seg: 4, rings: 3 }), t, { tone: 0x7fe6b0 }); }
  // lotus: two rows of plump petals hold the stem
  const petal = (len, w) => warp(ball(1, 6, 5, w, len / 2, 0.05), (v) => { const q = v.y / len + 0.5; v.x *= mix(1.15, 0.72, q * q); v.z += 0.32 * len * q * q + v.x * v.x * -1.1; v.y += len / 2 - 0.03; });
  for (const [n, len, w, lean, off, col] of [[7, 0.46, 0.15, 0.95, 0, PINK], [6, 0.44, 0.13, 0.38, 0.5, PINKL]]) for (let i = 0; i < n; i++) { const a = (i + off) / n * TAU; m.add(petal(len, w), t, { p: [Math.sin(a) * 0.13, 0.13, -0.25 + Math.cos(a) * 0.13], r: [lean, a, 0], tone: col, shade: (x, y) => mix(0.92, 1.1, y / len) }); }
  // one young leaf on the way up
  m.add(tube([[0.06, 0.92, -0.25], [0.24, 1.0, -0.2], [0.36, 1.16, -0.16]], 0.035, undefined, { seg: 6, rings: 6 }), t, { tone: STEM });
  m.add(warp(ball(1, 12, 6, 0.23, 0.045, 0.2), (v) => { v.y += (v.x * v.x + v.z * v.z) * 1.6; }), t, { p: [0.4, 1.15, -0.14], r: [0.25, 0.3, -0.35], tone: LIMED });
}
function hoop(m, g, flash) {
  const t = toy(), at = (a, r, y) => V3(Math.sin(a) * r, y, Math.cos(a) * r);
  m.add(ring(0, R, R, RT, RT, { seg: 7, rings: 26 }), t, { in: g, tone: PINK });
  m.add(ball(1, 14, 8, 0.24, 0.062, 0.15), t, { in: g, p: [0, -0.002, -0.52], tone: PINK });   // the root of the tongue
  // rope net: two sets of strands crossing into diamonds, sagging loops, and a rolled hem
  const nt = m.node('net', [0, 0, 0], g), L = 0.62, n = 9, rad = (q) => R - 0.02 - 0.115 * sstep(0, 0.75, q) + 0.02 * q;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) m.add(tube(Array.from({ length: 7 }, (_, k) => { const q = k / 6; return at((i + s * q * 1.5) / n * TAU, rad(q), -0.03 - L * q); }), 0.024, undefined, { seg: 4, rings: 5, caps: false }), cord(), { in: nt });
  m.add(ring(-0.03 - L, rad(1), rad(1), 0.032, 0.032, { seg: 5, rings: 20 }), cord(), { in: nt });
  for (let i = 0; i < n; i++) m.add(ring(0, 0.074, 0.074, 0.02, 0.026, { n: 6, seg: 4, rings: 5 }), cord(), { in: g, p: [Math.sin(i / n * TAU) * R, 0, Math.cos(i / n * TAU) * R], r: [Math.PI / 2, i / n * TAU + Math.PI / 2, 0] });
  for (let i = 0; i < 6; i++) { const a = (i / 6 - 0.5) * 4.4, s = i % 2 ? 0.1 : 0.14; m.add(extrude(starPts(s, s * 0.55), 0.07, { bevel: 0.025, round: 0, bseg: 1 }), toy(), { in: flash, p: [Math.sin(a) * 0.82, 0.16 + (i % 3) * 0.13, Math.cos(a) * 0.72], r: [0, a * 0.5, i * 0.5], tone: 0xffd62e, ao: false }); }
}

// s = seconds since the score; idle clock t for blinking and breathing
export function score(group, s = 99, t = 0) {
  const N = (n) => group.getObjectByName(n), f = N('frog'), open = N('eyes'), happy = N('happy'), nt = N('net'), flash = N('flash'); if (!f) return;
  const hit = s < 1.7, w = hit ? wave(Math.max(0, s - 0.08), 13, 3.2) : 0, b = Math.sin(t * 2.1) * 0.007;
  f.scale.set(1 + w * 0.06 - b, 1 - w * 0.075 + b, 1 + w * 0.1); f.rotation.x = -w * 0.035;
  open.visible = !hit; happy.visible = hit; const bl = t % 3.4; open.scale.y = bl > 3.24 ? 1 - 0.92 * Math.sin((bl - 3.24) / 0.16 * Math.PI) : 1;
  flash.visible = s < 0.95; flash.scale.setScalar(mix(0.55, 1.08, sstep(0, 0.45, s)) * Math.max(0.01, pop(s))); flash.rotation.y = s * 0.5;
  const ballY = 0.1 + s * 3.2, flick = s < 1.9 ? Math.max(-0.35, wave(Math.max(0, s - 0.2), 11, 2.7)) : 0;  // the ball bulges its way down, then the net whips up
  bend(nt, (v) => { const q = Math.min(1, Math.max(0, -v.y / 0.65)), r = Math.hypot(v.x, v.z) || 1, a = Math.atan2(v.x, v.z); let k = 1;
    k += 0.24 * Math.exp(-(((q * 0.65 - ballY) / 0.17) ** 2)) * sstep(0, 0.2, q) + 0.3 * flick * q * q; v.x *= k; v.z *= k;
    v.y += (0.42 * flick * q * q * (1 + 0.25 * Math.sin(a * 3))) ; const sw = q * q * (0.018 * Math.sin(t * 1.7) + 0.05 * flick); v.x += sw; v.z += sw * 0.6 * Math.cos(t * 1.3); });
}

export default {
  id: 'sport_hoop', label: 'Hoop', family: 'Sports and party', size: [1.6, 3.6, 1.6],
  build(o = {}) {
    const m = new Model(), f = m.node('frog'), g = m.node('rim', RIM), flash = m.node('flash', RIM), eyes = m.node('eyes', [0, EYE[1], EYE[2]], f), happy = m.node('happy', [0, EYE[1], EYE[2]], f);
    stand(m); body(m); frog(m, f, eyes, happy); hoop(m, g, flash);
    const r = m.done({ ao: 0.5 }); score(r, o.scored ? 0.3 : 99, 0); return r;
  },
  animate(g, t, o = {}) { score(g, o.scored ? t % 2.6 : 99, t); },
  variants: [{ label: 'Idle', opts: {} }, { label: 'Just scored', opts: { scored: true } }],
  hitbox: [
    { type: 'cylinder', size: [0.6, 0.17], pos: [0, 0, -0.03], note: 'lily pad foot' },
    { type: 'cylinder', size: [0.18, 1.4], pos: [0.02, 0.1, -0.25], note: 'stem' },
    { type: 'cylinder', size: [0.38, 1.15], pos: [0, 1.32, -0.15], note: 'frog body' },
    { type: 'box', size: [1.56, 0.96, 0.36], pos: [0, 2.42, -0.17], note: 'backboard: good for bank shots' },
    { type: 'box', size: [1.34, 0.3, 0.42], pos: [0, 3.36, -0.12], note: 'eyes' },
    ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return { type: 'box', size: [0.4, 0.68, 0.1], pos: [Math.sin(a) * 0.475, 2.42, 0.55 + Math.cos(a) * 0.475], rot: [0, a, 0], bouncy: true, note: 'springy ring and net, open in the middle' }; }),
    { type: 'cylinder', size: [0.4, 0.4], pos: [0, 2.6, 0.55], sensor: true, note: 'scoring: a ball falling through' },
  ],
  notes: 'A tree frog hugs a lotus stem and holds out its long pink tongue as the ring, so the wide open mouth behind it is the backboard. When you score, the ball bulges down through the rope net, the net whips back up, stars pop and the frog squeezes its eyes shut with joy. Foot, stem, frog, ring and net are solid; the ring is open in the middle and wide enough for the play ball.',
};
