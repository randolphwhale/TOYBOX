// Stool: a fat tufted cushion tied onto a small splayed pine stool. Node: `cushion` (pivot on the wooden seat, squash its scale y).
import { Model, V3, TAU, sstep, roundPath, skinGrid, lathe, tube, ring, ball, warp } from '../worldkit.js';
import { pine, cloth, CREAM, landing } from './_bedroom.js';

const LOOK = { rose: 0xf5628a, moon: 0x4f86f2, lilac: 0xa678f0 }, TUFTS = 8, SEAT = 0.42;
const mixY = (y) => 0.8 + 0.2 * sstep(0, 0.12, y);                             // darker towards the seat
const pinch = (a) => Math.pow(1 - Math.abs(Math.sin(a * TUFTS / 2)), 1.6);
function cushion() {
  const P = roundPath([[0.17, 0.0, 0], [0.21, 0.0], [0.262, 0.08], [0.215, 0.18], [0.1, 0.185], [0.0, 0.115]], 0.09, 2, false);
  return skinGrid(TUFTS * 5, P.length - 1, (u, v) => { const [r, y] = P[Math.round(v * (P.length - 1))], a = u * TAU, k = pinch(a) * sstep(0.08, 0.11, y) * sstep(0.02, 0.09, r); return V3(Math.sin(a) * r * (1 - k * 0.05), y - k * 0.026, Math.cos(a) * r * (1 - k * 0.05)); });
}
function pose(g, t) { const c = g.getObjectByName('cushion'), k = landing(t); if (c) c.scale.set(1 - k * 0.1, 1 + k * 0.4, 1 - k * 0.1); }

export default {
  id: 'home_f_base_stool', label: 'Stool', family: 'Furniture', size: [0.45, 0.6, 0.45],
  build(opts = {}) {
    const col = LOOK[opts.color] || LOOK.rose, m = new Model(), wood = pine(), cl = cloth();
    m.add(lathe([[0, SEAT - 0.06], [0.17, SEAT - 0.06], [0.236, SEAT - 0.045, 0.02], [0.236, SEAT, 0.02], [0, SEAT]], { seg: 24, steps: 2 }), wood, { tone: 0xfff0d8 });
    // four turned legs, splayed; the ring runs through their collars
    const H = SEAT - 0.04, lean = (y) => 0.215 - 0.085 * (y / H), RY = 0.15;
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, g = lathe([[0, 0], [0.03, 0], [0.046, 0.03, 0.03], [0.024, 0.09, 0.02], [0.041, 0.115, 0.012], [0.041, 0.185, 0.012], [0.025, 0.205, 0.015], [0.044, 0.33, 0.07], [0.034, H]], { seg: 10, steps: 1 });
      warp(g, (v) => { v.z += lean(v.y); }, 0.4); m.add(g, wood, { r: [0, a, 0] }); }
    m.add(ring(RY, lean(RY), lean(RY), 0.021, 0.021, { seg: 6, rings: 28 }), wood, { tone: 0xffe6c4 });
    // cushion
    const X = m.node('cushion', [0, SEAT, 0]), I = { in: X };
    m.add(cushion(), cloth(col), { ...I, ao: false, shade: (x, y, z) => mixY(y) - 0.22 * pinch(Math.atan2(x, z)) * sstep(0.08, 0.12, y) * sstep(0.03, 0.1, Math.hypot(x, z)) });
    m.add(ring(0.017, 0.236, 0.236, 0.02, 0.018, { seg: 5, rings: 28 }), cl, { ...I, tone: CREAM });
    m.add(ball(0.05, 12, 7, 1, 0.6, 1), cl, { ...I, p: [0, 0.137, 0], tone: CREAM });
    // the ribbon that ties it on, at the front
    const bow = { ...I, p: [0, 0.004, -0.012], tone: CREAM };
    for (const s of [-1, 1]) { m.add(tube([[0, 0.01, 0.262], [s * 0.05, 0.045, 0.272], [s * 0.088, 0.02, 0.258], [s * 0.05, -0.012, 0.27]], 0.02, 0.012, { seg: 5, rings: 10, closed: true, up: V3(0, 0, 1) }), cl, bow);
      m.add(tube([[0, 0.005, 0.262], [s * 0.03, -0.05, 0.268], [s * 0.052, -0.11, 0.262]], (v) => 0.012 + v * 0.012, 0.008, { seg: 6, rings: 5, up: V3(0, 0, 1) }), cl, bow); }
    m.add(ball(0.026, 8, 6, 1, 1, 0.8), cl, { ...bow, p: [0, 0.016, 0.26] });
    return m.done({ ao: 0.45 });
  },
  animate: pose,
  variants: [{ label: 'Rose cushion', opts: { color: 'rose' } }, { label: 'Moonlight blue cushion', opts: { color: 'moon' } }, { label: 'Lilac cushion', opts: { color: 'lilac' } }],
  hitbox: [
    { type: 'cylinder', size: [0.23, SEAT], pos: [0, 0, 0], note: 'legs and seat' },
    { type: 'cylinder', size: [0.25, 0.18], pos: [0, SEAT, 0], bouncy: true, note: 'cushion: a small bounce, and a ground pound bounces a little higher' },
  ],
  notes: 'A small splayed pine stool with a fat tufted cushion, a big cream button and a ribbon that ties the cushion on. The cushion is gently bouncy and squashes when you land on it. The legs and seat are solid, so you can hop from it onto a table.',
};
