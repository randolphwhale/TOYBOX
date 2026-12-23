// Sticker Board: a puffy sky-blue frame round a cork board with 18 places. opts.filled (0..18) says how many hold a sticker.
import { Model, M, TAU, rng, lathe, extrude, roundPath, circlePts, heartPts, paint, clamp } from '../worldkit.js';
import { sticker, emptySpot, dashes, puff, washi } from './_stickers.js';

const FRAME = 0x45b4ff, W = 2.34, H = 1.46, Y = 1.19, T = 0.16; // frame outer size, centre height, half band
// the places, [kind, colour] so that no two alike sit next to each other
const ORDER = [['heart'], ['star'], ['fish'], ['butterfly'], ['rocket'], ['flower'], ['rainbow'], ['berry'], ['moon'], ['cone'], ['heart', 0xff86c0], ['bolt'], ['flower', 0xffa52e], ['crown'], ['cone', 0xffb3d4], ['star', 0xff7fb0], ['fish', 0xff8a3c], ['butterfly', 0x2fc7b0]];
export const SLOTS = 18;
const cork = () => paint('stickers_cork', 128, 128, 0.8, (g, w, h) => { g.fillStyle = '#f2c98d'; g.fillRect(0, 0, w, h); const R = rng(16);
  for (let i = 0; i < 90; i++) { const x = R() * w, y = R() * h, r = 2 + R() * 4.5; g.fillStyle = ['rgba(214,148,84,0.42)', 'rgba(255,232,186,0.6)', 'rgba(226,168,104,0.5)'][i % 3]; for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) { g.beginPath(); g.ellipse(x + a, y + b, r, r * 0.7, i, 0, 7); g.fill(); } } });
// the frame's outline: a soft rectangle that swells upwards, like a loaf; d = how far inside the outer edge
const loaf = (d, r) => { const w = W / 2 - d, h = H / 2 - d, P = roundPath([[-w, -h, r], [w, -h, r], [w, h, r], [0.55, h, 0], [0.28, h, 0], [0, h, 0], [-0.28, h, 0], [-0.55, h, 0], [-w, h, r]], 0, 5); return P.map(([x, y]) => [x * (1 + 0.035 * y / H), y + 0.085 * (1 - (x / W * 2) ** 2) * (y > 0 ? 1 : -0.25), 0]); };

export default {
  id: 'sticker_wall', label: 'Sticker Board', family: 'Waves, stickers and boxes', size: [2.4, 2.2, 0.3],
  build({ filled = 9 } = {}) {
    const m = new Model(), gloss = M(0xffffff, { kind: 'gloss' }), n = clamp(Math.round(filled), 0, SLOTS), full = n >= SLOTS, R = rng(4);
    const add = (g, tone, o = {}) => m.add(g, gloss, { tone, ...o });
    // legs: round posts that pass behind the frame and stand in fat ball feet
    for (const s of [-1, 1]) {
      add(lathe([[0, 0], [0.15, 0], [0.175, 0.07], [0.13, 0.17], [0.085, 0.2]], { seg: 14, fillet: 0.05, steps: 2, cos: 0 }), 0xff7aa8, { p: [s * 0.78, 0, -0.08] });
      add(lathe([[0.088, 0.14], [0.088, 1.7], [0, 1.72]], { seg: 10, fillet: 0.02, steps: 1 }), 0xfff3d6, { p: [s * 0.78, 0, -0.14] });
      add(lathe([[0.088, 0], [0.118, 0.02], [0.118, 0.06], [0.088, 0.08]], { seg: 12, fillet: 0.01, steps: 1 }), 0xffd034, { p: [s * 0.78, 0.31, -0.13] });
    }
    // board and puffy frame
    m.add(extrude(loaf(0.1, 0.18), 0.05, { bevel: 0, steps: 1 }), M(0xffffff, { tex: cork(), glow: 0.1 }), { p: [0, Y, 0], ao: false });
    add(extrude(loaf(0, 0.3), 0.23, { bevel: 0.06, round: 0, steps: 1, bseg: 2, holes: [loaf(T, 0.17).reverse()] }), FRAME, { p: [0, Y, 0.02] });
    m.add(dashes(loaf(T / 2, 0.24), { w: 0.03, z: 0, pitch: 0.155, cut: 1, fill: 0.58 }), gloss, { p: [0, Y, 0.1385], tone: 0xe6f7ff, ao: false });
    add(extrude(loaf(0.06, 0.25), 0.06, { bevel: 0.02, round: 0, steps: 1, bseg: 1 }), 0xaee4ff, { shade: 1.2, p: [0, Y, -0.06] });
    add(extrude(heartPts(0.62, 24), 0.05, { bevel: 0.02, bseg: 1 }), 0xfff3d6, { p: [0, Y, -0.105], r: [0, Math.PI, 0] });
    // the places
    const cols = 6, px = 0.337, py = 0.385, face = 0.026; let last = null;
    for (let i = 0; i < SLOTS; i++) {
      const [k, tone] = ORDER[i], x = (i % cols - 2.5) * px, y = Y + 0.005 - (Math.floor(i / cols) - 1) * py + 0.05 * (1 - (x / 0.95) ** 2) * (i < cols ? 1 : 0.4), r = [0, 0, (R() - 0.5) * 0.42], s = k === 'butterfly' ? 0.265 : 0.3;
      if (i >= n) { m.add(emptySpot(k, { line: 0xa8652c, w: 0.06 }), gloss, { p: [x, y, face], s: 0.285, ao: false }); continue; }
      const P = { p: [x, y, face], r, s, ao: false }; if (i === n - 1) { last = m.node('newest', P.p); P.p = [0, 0, 0]; P.in = last; }
      m.add(sticker(k, { tone }), gloss, P);
    }
    // washi tape over two corners of the frame
    for (const [x, y, a, c, d] of [[-1.0, 0.58, 0.72, 0xffdf4a, 0xffffff], [0.98, -0.58, 0.72, 0xff8fbd, 0xffffff]]) m.add(washi(0.5, 0.13, c, d, { bend: (u, v, z) => [u, v, z - 0.1 * Math.max(0, Math.abs(u) - 0.09) ** 1.2] }), gloss, { p: [x, Y + y, 0.141], r: [0, 0, a], ao: false });
    // the badge on top; a full board wins a rosette behind it
    const b = m.node('badge', [0, Y + H / 2 + (full ? 0.12 : 0.05), 0.15]), B = { in: b, ao: false };
    if (full) { const petals = Array.from({ length: 48 }, (_, i) => { const a = i / 48 * TAU, r = 0.275 + 0.024 * Math.cos(a * 12); return [Math.cos(a) * r, Math.sin(a) * r, 0]; });
      for (const s of [-1, 1]) add(puff([[-0.07, -0.245], [0, -0.19], [0.07, -0.245], [0.07, 0], [-0.07, 0]], 0, 0.02), 0xff5c93, { ...B, p: [s * 0.1, -0.12, -0.012], r: [0, 0, s * 0.5] });
      add(puff(petals, -0.03, 0.035, 0.03), 0xff7aa8, B); add(puff(circlePts(0.205, 18), 0, 0.02), 0xfff3d6, B); }
    m.add(sticker('star', { h: 0.07, border: 0.075, tone: 0xffd42e }), gloss, { ...B, p: [0, 0.0, full ? 0.012 : 0], s: full ? 0.38 : 0.5 });
    return m.done();
  },
  animate(g, t) {
    const n = g.getObjectByName('newest'), b = g.getObjectByName('badge'), k = (t % 3) / 3;
    if (n) { const p = Math.max(0, 1 - k * 2.2), w = Math.sin(k * 26) * p * p; n.rotation.z = w * 0.28; n.scale.setScalar(1 + 0.22 * Math.sin(clamp(k * 5) * Math.PI) + 0.05 * w); }
    b.rotation.z = Math.sin(t * TAU / 3) * 0.08;
  },
  variants: [{ label: 'Empty', opts: { filled: 0 } }, { label: 'Half full', opts: { filled: 9 } }, { label: 'Full', opts: { filled: 18 } }],
  hitbox: [
    { type: 'box', size: [W, H + 0.08, 0.27], pos: [0, Y - H / 2, 0], note: 'board' },
    ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.16, 0.5], pos: [s * 0.78, 0, -0.08], note: 'leg' })),
  ],
  notes: 'A puffy stitched frame shaped like a loaf, round a cork board with 18 sticker shaped places. Every place you have not earned yet is a dashed outline of the sticker that belongs there, so a half full board makes you want the rest. The newest sticker gives a little hop, the star badge rocks, and a full board wins a pink rosette. Striped tape holds two corners. The board and legs are solid.',
};
