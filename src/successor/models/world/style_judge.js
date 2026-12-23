// Style Judge. One idea: three owls behind a judges' counter, each with its own score paddle in its wing.
//
// Nodes: `owl0..2` (the judges, bob and hop), `arm0..2` (wing + paddle, turns on the shoulder: down on the counter .. up in the air),
// `card0..2` inside each arm (the painted face; swap its material with cardMat(label, colour) when the rank changes).
// The game can call pose(group, t, k) with k = 0 paddles down .. 1 paddles up.
import { Model, mats, M, C, V3, TAU, THREE, mix, sstep, clamp, css, lathe, loft, rbox, tube, ball, picture, tint } from '../worldkit.js';
import { toy, gold, T, patch, puffStar } from './_festive.js';

const RANK = { D: 0x3aa9ee, C: 0x35b83a, B: 0xf2a400, A: 0xff7a1c, S: 0xf0349f }; // letter -> ink colour (the ranks of the style meter)
const DOWN = 1.6, LOW = 1.005; // turn and height of a lowered arm: the paddle lies flat on the counter
const front = (x) => 0.52 - 0.15 * (x / 1.4) ** 2;   // the counter bows gently towards the player
const BIRDS = [
  { x: -0.92, h: 0.96, w: 1.0, body: 0x9a78e8, belly: 0xe6dcff, brow: 0 },
  { x: 0, h: 1.1, w: 1.06, body: 0xfff6e6, belly: 0xffffff, brow: 1 },
  { x: 0.92, h: 0.88, w: 1.1, body: 0xc9824a, belly: 0xffe3b8, brow: 2 },
];
const SEAT = 0.46, SHOULDER = [0.29, 0.6, 0.03], ARM = 0.68, DISC = 0.31;

// Paddle face: a big letter, digit(s) or a star on white card.
export function cardMat(label = '?', color = 0x7a6a9a) {
  const s = String(label), tex = picture(`style_card_${s}_${color}`, 128, 128, (g) => {
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 128, 128); g.strokeStyle = css(color); g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 55, 0, TAU); g.stroke(); g.fillStyle = css(color); g.lineJoin = 'round';
    if (s === '*') { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * TAU, r = i % 2 ? 19 : 38; g.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } g.closePath(); g.lineWidth = 9; g.stroke(); g.fill(); return; }
    g.font = `900 ${s.length > 1 ? 70 : 90}px "Arial Rounded MT Bold", "Nunito", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const b = g.measureText(s), y = 64 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2; g.lineWidth = 7; g.strokeText(s, 64, y); g.fillText(s, 64, y);
  });
  return M(0xffffff, { tex, glow: 0.35 });
}

function owl(m, paint, b, i) {
  const n = m.node('owl' + i, [b.x, SEAT, -0.3]), H = b.h, W = b.w * 0.3, o = (p, tone, e = {}) => ({ in: n, p, tone, ...e });
  const prof = [[0, 0.72, 0.68], [0.06, 0.92, 0.88], [0.32, 1.06, 1.0], [0.56, 0.97, 0.9], [0.68, 0.99, 0.89], [0.83, 0.9, 0.8], [0.94, 0.62, 0.56], [1, 0.12, 0.1]];
  m.add(loft(prof.map(([y, x, z]) => [y * H, x * W, z * W]), { seg: 14, rings: 9 }), paint, o([0, 0, 0], b.body));
  for (const s of [-1, 1]) {
    if (i !== 1) m.add(tube([[s * 0.1, H * 0.86, 0.0], [s * 0.2, H * 0.99, 0], [s * 0.29, H * 1.12, -0.02]], (v) => mix(0.1, 0.02, v), (v) => mix(0.07, 0.02, v), { seg: 6, rings: 4, up: V3(0, 0, 1) }), paint, o([0, 0, 0], b.body)); // ear tufts
    m.add(ball(0.155, 10, 5, 1, 1.05, 0.35), paint, o([s * 0.125, H * 0.76, W * 0.86], b.belly, { r: [0, s * 0.25, 0] }));          // face disc
    m.add(ball(0.095, 9, 4, 1, 1.1, 0.4), paint, o([s * 0.115, H * 0.77, W * 1.02], i === 2 ? 0xffd23a : i === 0 ? 0xffe98a : 0xffc24a, { r: [0, s * 0.18, 0], ao: false }));
    m.add(ball(0.06, 8, 4, 1, 1.15, 0.5), paint, o([s * 0.105, H * 0.77, W * 1.12], T.ink, { ao: false }));
    m.add(ball(0.024, 4, 3), paint, o([s * 0.105 + 0.02, H * 0.77 + 0.03, W * 1.12 + 0.028], T.white, { ao: false }));
  }
  m.add(ball(0.055, 6, 4, 0.85, 1.35, 1), paint, o([0, H * 0.7, W * 1.08], T.lemon, { r: [0.35, 0, 0], shade: 0.95 }));                        // beak
  m.add(ball(1, 10, 6, W * 0.74, H * 0.28, W * 0.3), paint, o([0, H * 0.35, W * 0.78], b.belly));                                     // belly
  m.add(tube([[-W * 0.98, H * 0.55, 0.02], [-W * 1.16, H * 0.36, 0.05], [-W * 0.96, H * 0.14, 0.09]], (v) => 0.05 * (1 - v * 0.5), (v) => mix(0.13, 0.05, v), { seg: 6, rings: 4, up: V3(0, 0, 1) }), paint, o([0, 0, 0], tint(b.body, -0.07))); // resting wing
  m.add(ball(0.1, 7, 4, 1.1, 0.5, 1.2), paint, o([0, 0.08, -W * 0.86], tint(b.body, -0.07), { r: [-0.5, 0, 0] }));                         // tail
  for (const [y0, y1, a, k, t] of [[0.2, 0.46, 0.95, 4, -0.03], [0.36, 0.68, 1.15, 5, -0.1]]) // two rows of feathers down the back
    m.add(patch(k * 4, 2, (u, v) => { const q = mix(a, -a, 1 - u), y = mix(y0 + 0.07 * (1 - Math.abs(Math.sin(u * k * Math.PI))), y1, v), r = W * (1.075 + (y0 > 0.3 ? 0.03 : 0) - v * (y0 > 0.3 ? 0.14 : 0.06)); return [-Math.sin(q) * r, y * H, -Math.cos(q) * r * 0.94]; }, { cos: 0 }), paint, o([0, 0, 0], tint(b.body, t)));
  // each judge has a style of its own
  if (i === 0) { const y = H * 0.5, z = W * 1.05; for (const s of [-1, 1]) m.add(ball(0.09, 7, 5, 1.15, 0.8, 0.5), paint, o([s * 0.1, y, z], T.rose, { r: [0, 0, s * 0.25] })); m.add(ball(0.042, 6, 5), paint, o([0, y, z + 0.03], T.lemon)); } // bow tie
  if (i === 1) { // tall top hat and a stern brow
    m.add(lathe([[0.3, 0], [0.3, 0.035, 0.015], [0.18, 0.045], [0.165, 0.24], [0.19, 0.28, 0.03], [0, 0.285]], { seg: 14, steps: 1 }), paint, o([0.03, H * 0.95, -0.02], T.violetDark, { r: [-0.06, 0, -0.1] }));
    m.add(lathe([[0.185, 0.045], [0.18, 0.105]], { seg: 14 }), paint, o([0.03, H * 0.95, -0.02], T.rose, { r: [-0.06, 0, -0.1] }));
    for (const s of [-1, 1]) m.add(rbox(0.17, 0.05, 0.06, 0.02, { seg: 1 }), paint, o([s * 0.115, H * 0.84, W * 1.08], 0x9b8fb8, { r: [0, 0, s * 0.32], ao: false }));
  }
  if (i === 2) { // round spectacles
    for (const s of [-1, 1]) m.add(tube(Array.from({ length: 8 }, (_, k) => [Math.cos(k / 8 * TAU) * 0.118, Math.sin(k / 8 * TAU) * 0.122, 0]), 0.018, 0.018, { closed: true, seg: 4, rings: 12, up: V3(0, 0, 1) }), paint, o([s * 0.125, H * 0.77, W * 1.14], T.rose, { r: [0, s * 0.16, 0], ao: false }));
  }
}

function arm(m, paint, metal, b, i, label, color) {
  const n = m.node('arm' + i, [b.x + SHOULDER[0] * b.w, SEAT + SHOULDER[1] * b.h, -0.3 + SHOULDER[2]]), o = (p, tone, e = {}) => ({ in: n, p, tone, ao: false, ...e }), X = -0.13;
  m.add(tube([[0, -0.1, 0], [0.05, 0.06, 0], [0.04, 0.2, 0.01], [X * 0.35, 0.3, 0.01]], (v) => mix(0.1, 0.06, v), (v) => mix(0.06, 0.055, v), { seg: 7, rings: 6, up: V3(0, 0, 1) }), paint, o([0, 0, 0], tint(b.body, -0.07)));
  m.add(tube([[0.02, 0.16, 0.01], [X * 0.42, ARM - DISC * 0.93, 0.01]], 0.034, 0.034, { seg: 6, rings: 1 }), paint, o([0, 0, 0], T.lemon));
  m.add(lathe([[0, -0.035], [DISC, -0.035, 0.025], [DISC, 0.035, 0.025], [DISC - 0.045, 0.035], [DISC - 0.05, 0.022], [0, 0.022]], { seg: 18, steps: 1 }), paint, o([X, ARM, 0], T.rose, { r: [Math.PI / 2, 0, 0], order: 'XYZ' }));
  m.add(puffStar(0.15, 0.035, { back: false, steps: 0 }), paint, o([X, ARM, -0.033], T.lemon, { r: [0, Math.PI, 0] }));
  const card = m.node('card' + i, [X, ARM, 0.0265], n); m.add(new THREE.CircleGeometry(DISC - 0.047, 18), cardMat(label, color), { in: card, ao: false, shadow: false });
}

function counter(m, paint, wood, metal) {
  const arc = (dz, w = 1.4, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const x = mix(-w, w, i / n); return [x, 0, front(x) + dz]; });
  const slab = (y, w, half, dz, h, mat, tone, sq = 7) => m.add(tube(arc(dz, w), half, h, { seg: 12, rings: 7, square: sq }), mat, { p: [0, y, 0], tone });
  slab(0.42, 1.27, 0.13, -0.2, 0.42, wood, 0xf0d0a4); slab(0.05, 1.31, 0.18, -0.2, 0.05, wood, 0xc88a58);   // body and foot
  slab(0.9, 1.39, 0.235, -0.2, 0.045, wood, 0xffffff);                                                     // top
  // swagged cloth with a scalloped, golden hem
  const SW = 5, folds = (u, v) => 0.022 * Math.sin(u * TAU * 12) * (1 - v) ** 0.7, hem = (u) => 0.2 + 0.14 * (1 - Math.abs(Math.sin(u * SW * Math.PI)));
  const at = (u, v, e = 0) => { const x = mix(-1.3, 1.3, u), y = mix(hem(u), 0.862, v); return [x, y, front(x) - 0.045 + folds(u, v) + 0.03 * (1 - v) + e]; };
  m.add(patch(60, 2, (u, v) => at(u, mix(0.14, 1, v)), { cos: 0 }), paint, { tone: T.rose, shade: (x, y) => mix(0.86, 1.06, sstep(0.2, 0.7, y)) });
  m.add(patch(60, 1, (u, v) => at(u, v * 0.14, 0.004), { cos: 0 }), paint, { tone: T.lemon });
  // shallow lilac pelmet under the top
  m.add(patch(40, 1, (u, v) => { const x = mix(-1.32, 1.32, u), y = mix(0.72 - 0.075 * Math.abs(Math.sin(u * 10 * Math.PI)), 0.87, v); return [x, y, front(x) - 0.012 + 0.012 * (1 - v)]; }, { cos: 0.3 }), paint, { tone: T.cream });
  m.add(puffStar(0.24, 0.1, { back: false }), metal, { p: [0, 0.5, front(0) + 0.0] });
  for (const s of [-1, 1]) m.add(puffStar(0.125, 0.07, { back: false }), metal, { p: [s * 0.78, 0.5, front(0.78) + 0.0], r: [0, s * 0.12, 0] });
  // the judges' bench, with a cushion each and a backrest
  m.add(rbox(2.66, 0.1, 0.56, 0.04, { seg: 1 }), wood, { p: [0, 0.3, -0.31] });
  for (const s of [-1, 0, 1]) m.add(rbox(0.16, 0.32, 0.46, 0.05, { seg: 1 }), wood, { p: [s * 1.14, 0, -0.31], tone: 0xe0b080 });
  for (const b of BIRDS) m.add(rbox(0.72, 0.1, 0.52, 0.049, { seg: 1 }), paint, { p: [b.x, 0.385, -0.3], tone: T.violet });
}

export function pose(group, t, k = 0) {
  for (let i = 0; i < 3; i++) {
    const a = group.getObjectByName('arm' + i), o = group.getObjectByName('owl' + i); if (!a || !o) continue; const b = BIRDS[i], q = sstep(0, 1, clamp(k * 1.5 - i * 0.25)), over = Math.sin(q * Math.PI) * 0.12, w = Math.sin(t * 3 + i * 1.7);
    const hop = q * Math.abs(w) * 0.035, idle = Math.sin(t * 1.7 + i * 2);
    o.position.y = SEAT + hop; o.scale.set(1 - idle * 0.008, 1 + idle * 0.014, 1 - idle * 0.008); o.rotation.set(0, (1 - q) * Math.sin(t * 0.7 + i * 2.1) * 0.22, w * 0.03 * q);
    a.rotation.set(mix(DOWN, 0, q) - over, 0, w * 0.07 * q); a.position.y = mix(LOW, SEAT + SHOULDER[1] * b.h + 0.27 + (1.1 - b.h) * 0.25, q) + hop; a.position.z = -0.3 + SHOULDER[2] - (1 - q) * 0.06 + Math.sin(q * Math.PI) * 0.12;
  }
}
// opts.rank 'D'..'S' shows that rank on all three; opts.scores ['7', '10', '*'] shows digits or stars. Nothing: paddles down.
const labels = (o) => (o.scores ? o.scores.map((s, i) => [s, s === '*' ? RANK.S : [0x8a5be0, 0xf0437f, 0x2f7de8][i]]) : [0, 1, 2].map(() => [o.rank || '?', RANK[o.rank] || 0x8a5be0]));
const up = (o) => (o.scores || o.rank ? 1 : 0);

export default {
  id: 'style_judge', label: 'Style Judge', family: 'Sports and party', size: [2.8, 2.4, 1.2],
  build(opts = {}) {
    const m = new Model(), paint = toy(), metal = gold(), wood = mats.wood(0xe9ad68), L = labels(opts);
    counter(m, paint, wood, metal); BIRDS.forEach((b, i) => { owl(m, paint, b, i); arm(m, paint, metal, b, i, ...L[i]); });
    const g = m.done(); pose(g, 0, up(opts)); return g;
  },
  pose,
  animate(group, t, opts = {}) { if (opts.show === 'loop') { const u = t % 6; pose(group, t, u < 1 ? 0 : u < 1.6 ? (u - 1) / 0.6 : u < 5 ? 1 : u < 5.6 ? 1 - (u - 5) / 0.6 : 0); } else pose(group, t, up(opts)); },
  variants: [{ label: 'Waiting', opts: {} }, { label: 'Scores, paddles going up', opts: { scores: ['7', '10', '8'], show: 'loop' } }, { label: 'Rank B', opts: { rank: 'B' } }, { label: 'Rank S', opts: { rank: 'S' } }, { label: 'Three stars', opts: { scores: ['*', '*', '*'] } }],
  hitbox: [
    { type: 'box', size: [2.78, 0.945, 0.62], pos: [0, 0, 0.27], note: 'counter' }, { type: 'box', size: [2.66, 0.48, 0.56], pos: [0, 0, -0.31], note: 'bench' },
    ...BIRDS.map((b) => ({ type: 'cylinder', size: [0.31, b.h], pos: [b.x, SEAT, -0.3], note: 'judge' })),
  ],
  notes: 'Three owls sit on a bench behind a draped counter: a friendly one with a bow tie, a strict one in a top hat and a clever one in glasses. While nothing happens their paddles lie on the counter; when your style rank goes up they lift them one after another, showing the rank letter, a score or a star. The counter, the bench and the owls are solid, and the raised paddles are not.',
};
