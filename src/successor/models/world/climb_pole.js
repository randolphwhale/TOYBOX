// Climbing Pole. One idea: a fairground pole whose stripes spiral up to a plump star lying flat, the perfect size for Pip's two feet.
// Foot, neck and top are fixed pieces; only the striped run between them gets longer, and its collars repeat.
import { Model, mats, M, V3, TAU, tube, lathe, ball, loft, ring, extrude, starPts, clamp, spread, rng, shiftUV, skinGrid } from '../worldkit.js';
import { stripes, toy, cuts, leaf, wraps } from './_climbing.js';
import { timber } from './_doors.js';

const STYLES = ['metal', 'wood', 'candy', 'bamboo'];
const dims = (o = {}) => ({ H: clamp(Number.isFinite(+(o.height ?? o.size?.[1])) ? +(o.height ?? o.size?.[1]) : 5, 1, 64), style: STYLES.includes(o.style) ? o.style : 'metal' });
const R = 0.138, FOOT = 0.24; // shaft radius; height of the solid foot

// The pole itself: a little fatter at the bottom, dead straight above
function shaft(m, mat, H, o = {}) {
  const a = 0.12, b = H - 0.12, ys = [a, a + 0.2, a + 0.4, ...cuts(a + 0.6, Math.max(a + 0.65, b), 0.8, 24)].filter((y) => y <= b + 1e-6);
  m.add(shiftUV(lathe(ys.map((y) => [R + 0.05 * clamp(1 - (y - a) / 0.6) ** 2, y]), { seg: 16, fillet: 0 }), 0, a), mat, o);
}
const collar = (r, h, seg = 18) => lathe([[R - 0.01, -h / 2], [r, -h / 2], [r, h / 2], [R - 0.01, h / 2]], { seg, fillet: h * 0.42, steps: 3 });
// collars about every 1.6 m between the foot and the top
const collars = (H, pitch = H > 24 ? 3.2 : 1.6) => (H < 2.2 ? [] : spread(H - 0.9, pitch).slice(1).map(({ x, p }) => 0.45 + (H - 0.9) / 2 + x - p / 2));

function star(m, H) {
  const t = toy(), gold = M(0xffc632, { kind: 'metal', glow: 0.13, emissive: 0xffb020 });
  shaft(m, M(0xffffff, { tex: stripes('violet', 1, [['#fff6e2', 1], ['#9a5cf0', 1]]), kind: 'gloss', reflect: 0.03, glow: 0.14 }), H);
  for (const y of collars(H)) m.add(collar(0.18, 0.11), gold, { p: [0, y, 0] });
  // foot: a heavy round bun on a gold rim, with a button at each side
  m.add(lathe([[0, 0], [0.42, 0], [0.42, 0.09], [0.36, 0.1]], { seg: 28, fillet: 0.04 }), gold);
  m.add(lathe([[0.38, 0.08], [0.375, 0.17, 0.06], [0.24, 0.25, 0.06], [0.16, 0.29]], { seg: 28, fillet: 0.03 }), t, { tone: 0x9a5cf0 });
  m.add(collar(0.2, 0.09), gold, { p: [0, 0.3, 0] });
  // top: neck ring, ball, and the star to land on
  m.add(collar(0.19, 0.09), gold, { p: [0, H - 0.55, 0] });
  m.add(ball(0.25, 20, 14, 1, 0.96, 1), t, { p: [0, H - 0.31, 0], tone: 0x9a5cf0 });
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4; m.add(extrude(starPts(0.15, 0.085).map((p) => [...p, 0.03]), 0.09, { bevel: 0.03, steps: 1, bseg: 1 }), M(0xffd62e, { kind: 'gloss', glow: 0.25 }), { p: [Math.sin(a) * 0.225, H - 0.31, Math.cos(a) * 0.225], r: [0, a, 0] }); }
  m.add(extrude(starPts(0.33, 0.2).map((p, i) => [...p, i % 2 ? 0.05 : 0.09]), 0.13, { bevel: 0.05, bseg: 3, steps: 4 }).rotateX(-Math.PI / 2), M(0xffd62e, { kind: 'gloss', glow: 0.25 }), { p: [0, H - 0.065, 0] });
}

function maypole(m, H) {
  const wood = timber(), t = M(0xffffff), silk = M(0xffffff, { glow: 0.12, emissive: 0xffc8b0 }), cols = [0xff5f9e, 0x35c8e8, 0xffd84a, 0xfff6e6];
  shaft(m, wood, H, { tone: 0xffd896 });
  // two ribbons wound up the pole in opposite directions
  const y0 = 0.42, y1 = H - 0.34, turns = Math.max(1, Math.round((y1 - y0) / 1.3)), long = H > 12;
  for (const s of [-1, 1]) { const n = turns * (long ? 6 : 10), pts = Array.from({ length: n + 1 }, (_, i) => { const a = s * i / n * turns * TAU + (s > 0 ? 0 : Math.PI), r = R + (s > 0 ? 0.012 : 0.018); return V3(Math.sin(a) * r, y0 + (y1 - y0) * i / n, Math.cos(a) * r); }); m.add(ribbon(pts, 0.085, 0.012), t, { tone: s > 0 ? cols[0] : cols[1], ao: false }); }
  // foot: a hooped tub
  m.add(lathe([[0, 0], [0.34, 0], [0.4, 0.27], [0.34, 0.27], [0.33, 0.22], [0.1, 0.24]], { seg: 24, fillet: 0.025 }), wood, { tone: 0xf0a45a });
  for (const [y, r] of [[0.07, 0.36], [0.2, 0.388]]) m.add(ring(y, r, r, 0.022, 0.03, { seg: 6, rings: 24 }), t, { tone: 0x4fc4ee });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4; flower(m, t, [Math.sin(a) * 0.25, 0.27, Math.cos(a) * 0.25], [0.3, a, 0], 0.095, i % 2 ? cols[0] : cols[3]); }
  // crown: a leafy wreath with ribbon tails, and one big daisy lying flat on top
  m.add(ring(H - 0.3, 0.2, 0.2, 0.075, 0.07, { seg: 7, rings: 18 }), mats.leaves(0x6fd84a));
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; flower(m, t, [Math.sin(a) * 0.26, H - 0.28, Math.cos(a) * 0.26], [1.25, a, 0], 0.085, cols[i % 3 === 2 ? 3 : i % 3]); }
  m.add(lathe([[0.13, -0.24], [0.17, -0.2], [0.25, -0.1, 0.05], [0.2, -0.07]], { seg: 16, fillet: 0.03 }), t, { p: [0, H, 0], tone: 0x6fd84a });
  flower(m, t, [0, H - 0.115, 0], [0, 0, 0], 0.31, 0xfff8ea, 8, 0.1);
  const len = Math.min(0.95, (H - 0.6) * 0.5);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78, n = m.node('tail' + i, [Math.sin(a) * 0.25, H - 0.33, Math.cos(a) * 0.25], null, [0, a, 0]);
    m.add(tube([[0, 0, 0], [0, -len * 0.35, 0.09], [0, -len * 0.7, 0.08], [0, -len, 0.16]], (v) => 0.048 + 0.014 * v, 0.012, { seg: 6, rings: 7, up: V3(0, 0, 1) }), silk, { in: n, tone: cols[[0, 1, 2, 0][i]], ao: false }); }
}
// Flat ribbon wound round the axis, its edges tucked into the pole
function ribbon(pts, w, h) {
  return skinGrid(4, pts.length - 1, (u, v) => { const p = pts[Math.round(v * (pts.length - 1))], l = Math.hypot(p.x, p.z), [dy, o] = [[-w, -0.012], [-w * 0.75, h], [w * 0.75, h], [w, -0.012]][Math.round(u * 4) % 4]; return V3(p.x * (1 + o / l), p.y + dy, p.z * (1 + o / l)); });
}
function flower(m, mat, p, r, size, tone, petals = 5, thick = size * 0.4) {
  const f = (u) => 0.8 + 0.2 * Math.abs(Math.sin(u * Math.PI * petals)), big = size > 0.2;
  m.add(loft([[0, size * 0.5, size * 0.5], [thick * 0.4, size, size], [thick * 0.8, size * 0.94, size * 0.94], [thick, size * 0.5, size * 0.5]], { seg: petals * (big ? 5 : 3), rings: big ? 5 : 2, capA: big, f }), mat, { p, r, tone });
  m.add(ball(size * 0.36, big ? 12 : 7, big ? 6 : 4, 1, big ? 0.3 : 0.5, 1).translate(0, thick, 0), mat, { p, r, tone: 0xffcf2e });
}

function candy(m, H) {
  const t = toy();
  shaft(m, M(0xffffff, { tex: stripes('candy', 1, [['#fffaf0', 5], ['#ff4f86', 5], ['#fffaf0', 1.5], ['#5fdcb0', 1.5]]), kind: 'gloss', reflect: 0.05, glow: 0.14 }), H);
  // foot: a sugared gumdrop on a biscuit
  m.add(lathe([[0, 0], [0.42, 0], [0.42, 0.09], [0.3, 0.1]], { seg: 28, fillet: 0.04 }), t, { tone: 0xf2b468 });
  m.add(lathe([[0.35, 0.07], [0.33, 0.2, 0.08], [0.2, 0.33, 0.06], [0.1, 0.35]], { seg: 24, fillet: 0.04 }), t, { tone: 0x63dcae });
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; m.add(ball(0.035, 7, 5), t, { p: [Math.sin(a) * 0.385, 0.1, Math.cos(a) * 0.385], tone: [0xff5f9e, 0xfff6e2, 0xffd84a][i % 3] }); }
  for (const y of collars(H, 2)) m.add(collar(0.175, 0.1), t, { p: [0, y, 0], tone: 0x63dcae });
  // top: an iced bun with a swirl
  m.add(lathe([[0.1, -0.36], [0.17, -0.34], [0.27, -0.2, 0.06], [0.27, -0.12]], { seg: 20, fillet: 0.03 }), t, { p: [0, H, 0], tone: 0xf2b468 });
  m.add(loft([[-0.2, 0.26, 0.26], [-0.15, 0.31, 0.31], [-0.06, 0.29, 0.29], [-0.01, 0.17, 0.17], [0, 0.05, 0.05]].map(([y, a, b]) => [y + 0.2, a, b]), { seg: 28, rings: 7, f: (u, v, y) => 1 + 0.06 * Math.sin(u * TAU * 7) * clamp(1 - y / 0.12) }), t, { p: [0, H - 0.2, 0], tone: 0xff6fa3 });
}

function bamboo(m, H) {
  const t = toy(), rope = mats.rope(0xffdf9c), n = Math.max(1, Math.round((H - 0.12) / 0.8)), p = (H - 0.12) / n, prof = [], Q = rng(3);
  // each segment swells towards its rings
  const long = H > 12; for (let i = 0; i < n; i++) { const y = 0.06 + i * p; prof.push([R + 0.022, y + 0.025], [R - 0.004, y + 0.09]); if (!long) prof.push([R - 0.008, y + p * 0.5]); prof.push([R - 0.002, y + p - 0.07], [R + 0.022, y + p - 0.02]); }
  m.add(lathe(prof, { seg: 14, fillet: 0, cos: 0.3 }), t, { tone: 0xc2ea55 });
  for (let i = 1; i < n; i++) m.add(lathe([[R, -0.036], [R + 0.05, 0], [R, 0.036]], { seg: 14, fillet: 0.02, steps: 1 }), t, { p: [0, 0.06 + i * p + 0.002, 0], tone: 0xf4eaa0 });
  // foot: river stones packed round it
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.add(ball(0.15, 10, 7, 1.12, 0.66 + 0.14 * Q(), 1), mats.stone(0xf0e6d2), { p: [Math.sin(a) * 0.255, 0.1, Math.cos(a) * 0.255], r: [0, a, 0], tone: [0xffffff, 0xdfe6ff, 0xffeccc][i % 3] }); }
  // leafy shoots at a few rings
  const g = M(0xffffff); let k = 0;
  for (let i = 1; i < n; i++) if (n < 4 || (i % (long ? 4 : 2) === 0)) {
    const a = k++ * 2.4 + 0.8, at = [Math.sin(a) * R, 0.06 + i * p, Math.cos(a) * R], nd = k <= 3 ? m.node('shoot' + k, at, null, [0, a, 0]) : null; // the lowest three sway
    for (const [q, l] of [[-0.95, 0.34], [0.05, 0.4], [0.95, 0.32]]) m.add(leaf(l, 0.07, 0.14), g, { ...(nd ? { in: nd, r: [0.5, 0, q] } : { p: at, r: [0.5, a, q] }), shade: 1.2, tone: q > 0.5 || q < 0 ? 0x5fd23e : 0x8ae850, ao: false });
  }
  // top: a fat cushion tied on with rope
  m.add(lathe([[0.1, -0.2], [0.25, -0.19, 0.04], [0.31, -0.1, 0.07], [0.27, -0.01, 0.06], [0, 0]], { seg: 24, fillet: 0.04, steps: 4 }), t, { p: [0, H, 0], tone: 0xff6a4e });
  m.add(ring(H - 0.1, 0.298, 0.298, 0.022, 0.022, { seg: 6, rings: 24 }), t, { tone: 0xffd84a });
  m.add(ball(0.05, 10, 5, 1, 0.3, 1), t, { p: [0, H, 0], tone: 0xffd84a });
  wraps(m, rope, 0, H - 0.27, 0, R, R, { n: 3, r: 0.028, square: 2 });
}

export default {
  id: 'climb_pole', label: 'Climbing Pole', family: 'Climbing', size: [0.7, 5, 0.7],
  build(opts = {}) { const { H, style } = dims(opts), m = new Model(); ({ metal: star, wood: maypole, candy, bamboo })[style](m, H); return m.done({ ao: H > 12 ? 0 : 0.5 }); },
  animate(group, t) {
    for (const n of group.children) { const k = +n.name.slice(-1) || 0; if (n.name.startsWith('tail')) n.rotation.x = -0.1 + Math.sin(t * TAU * 0.5 + k * 1.3) * 0.13; else if (n.name.startsWith('shoot')) n.rotation.x = Math.sin(t * TAU * 0.25 + k) * 0.08; }
  },
  variants: [
    { label: 'Star, 5 m', opts: { height: 5 } }, { label: 'Short, 2 m', opts: { height: 2 } }, { label: 'Tall, 9 m', opts: { height: 9 } },
    { label: 'Wood (maypole)', opts: { style: 'wood' } }, { label: 'Candy', opts: { style: 'candy' } }, { label: 'Bamboo', opts: { style: 'bamboo' } },
  ],
  hitbox: (opts = {}) => { const { H } = dims(opts); return [
    { type: 'cylinder', size: [0.15, H], pos: [0, 0, 0], climb: 'pole', note: 'solid pole: climb it, stand on top' },
    { type: 'cylinder', size: [0.4, FOOT], pos: [0, 0, 0], note: 'solid foot, low enough to step on' },
    { type: 'cylinder', size: [0.6, H], pos: [0, 0, 0], sensor: true, climb: 'pole', standoff: 0.5, note: 'reach: Pip grabs on inside this' },
  ]; },
  notes: 'A fairground pole with stripes spiralling up to a fat golden star that lies flat, so Pip can stand on it and take the big jump. Taller poles get more stripes and more gold collars; nothing stretches. The other looks are a maypole with fluttering ribbons and a daisy to stand on, a candy stick with an iced bun, and bamboo with swaying leaves and a cushion. The pole and its foot are solid; ribbons, leaves and the overhanging edge of the top are soft.',
};
