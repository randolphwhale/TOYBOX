// Monkey Bars. One idea: a plump painted playground toy whose four posts are little monkeys, all looking out for the next climber.
//
// Options (as in src/parts/climb.js): length, barHeight, posts (false = only the ladder, to hang from something); size [w, h, d] sets length = d.
// Every rung's centre is exactly at barHeight (the grip line). The rails arch over the rungs and bow outwards, the rungs do not move.
// Rung pitch is always 0.4 m; the length left over goes to both ends.
import { Model, mats, M, C, V3, loft, lathe, ball, tube, clamp } from '../worldkit.js';

const PITCH = 0.4, RUNG = 0.064, RX = 0.52;
const dims = (o = {}) => ({ L: clamp(o.length ?? o.size?.[2] ?? 6, 1, 64), Hb: clamp(o.barHeight ?? 3.2, 2, 16), posts: o.posts !== false });

export default {
  id: 'monkey_bars', label: 'Monkey Bars', family: 'Climbing', size: [1, 3.4, 6],
  build(opts = {}) {
    const { L, Hb, posts } = dims(opts), m = new Model(), E = L / 2 + 0.05;
    const blue = M(0x4a9dff, { tex: 'paint', kind: 'gloss', glow: 0.2, emissive: 0x4a9dff }), pink = M(0xff4f98, { kind: 'gloss', glow: 0.14 }), cream = M(0xfff1d2, { kind: 'gloss', reflect: 0.04, glow: 0.22 }), fur = M(0xc97c40, { kind: 'gloss', reflect: 0.03, glow: 0.1 }), ink = M(C.ink);
    const k = (z) => 1 - (z / E) ** 2, railX = (z) => RX + Math.min(0.07, L * 0.012) * k(z), railY = (z) => Hb + 0.015 + Math.min(0.065, L * 0.011) * k(z);
    const n = Math.max(6, Math.min(24, Math.round(L * 1.5)));
    for (const s of [-1, 1]) {
      m.add(tube(Array.from({ length: n + 1 }, (_, i) => { const z = -E + 2 * E * i / n; return [s * railX(z), railY(z), z]; }), 0.07, 0.1, { seg: 10, rings: n, square: 2.8, caps: false }), blue);
      if (!posts) for (const q of [-1, 1]) m.add(ball(0.13, 12, 8), cream, { p: [s * RX, railY(E), q * E] });
    }
    const N = Math.max(2, Math.floor((L - 0.4) / PITCH + 1e-6) + 1);
    for (let i = 0; i < N; i++) {
      const z = (i - (N - 1) / 2) * PITCH, x = railX(z);
      m.add(tube([[-x - 0.05, Hb, z], [x + 0.05, Hb, z]], RUNG, RUNG, { seg: 8, rings: 1, caps: false }), pink);
      for (const s of [-1, 1]) m.add(lathe([[0.09, 0], [0.082, 0.045, 0], [0, 0.08]], { seg: 8, steps: 1, cos: 0.2 }), cream, { p: [s * (x + 0.055), Hb, z], r: [0, 0, -s * Math.PI / 2] });
    }
    if (posts) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = 0.6, top = Hb + 0.13, at = { p: [sx * px, 0, sz * E] }, lean = (y) => sx * 0.03 * (1 - y / top) ** 1.5;
      const S = [0.1, top * 0.25, top * 0.5, top * 0.75, top].map((y, i) => { const r = [0.185, 0.18, 0.16, 0.145, 0.145][i]; return [y, r, r, 0, 2, lean(y)]; }), at0 = (y) => { let i = 0; while (i < 3 && y > S[i + 1][0]) i++; return S[i][1] + (S[i + 1][1] - S[i][1]) * (y - S[i][0]) / (S[i + 1][0] - S[i][0]); };
      m.add(loft(S, { seg: 12, rings: 6, capA: false, capB: false }), blue, at);
      m.add(lathe([[0.2, 0], [0.26, 0, 0.03], [0.26, 0.1, 0.05], [0.17, 0.24]], { seg: 12, steps: 1, cos: 0.2 }), pink, { p: [sx * (px + 0.03), 0, sz * E] });
      { const y = Math.min(0.95, Hb * 0.3), q = at0(y) + 0.022; m.add(lathe([[q - 0.04, 0, 0], [q, 0.02, 0], [q, 0.16, 0], [q - 0.04, 0.18, 0]], { seg: 12, cos: 0.2 }), cream, { p: [sx * px + lean(y + 0.09), y, sz * E] }); }
      // monkey cap, looking out of the end it stands at
      const turn = (sz > 0 ? 0 : Math.PI) + sx * sz * 0.4, hy = Hb + 0.33, co = Math.cos(turn), si = Math.sin(turn);
      const put = (g, mat, x, y, z) => m.add(g, mat, { r: [0, turn, 0], p: [sx * px + x * co + z * si, hy + y, sz * E - x * si + z * co] });
      m.add(lathe([[0.12, 0, 0], [0.19, 0.012, 0], [0.19, 0.065, 0], [0.12, 0.08, 0]], { seg: 12, cos: 0.2 }), pink, { p: [sx * px, Hb + 0.11, sz * E] });
      put(ball(0.225, 11, 7, 1.05, 0.95, 0.95), fur, 0, 0.02, 0);
      for (const e of [-1, 1]) { put(ball(0.1, 7, 4, 1, 1, 0.55), fur, e * 0.25, 0.05, 0); put(ball(0.062, 6, 4, 1, 1, 0.5), cream, e * 0.257, 0.05, 0.035); }
      put(ball(0.148, 9, 5, 1.1, 0.72, 0.62), cream, 0, -0.055, 0.163);
      for (const e of [-1, 1]) { put(ball(0.08, 7, 4, 0.95, 1.05, 0.5), cream, e * 0.067, 0.07, 0.18); put(ball(0.04, 6, 4, 1, 1.35, 0.6), ink, e * 0.062, 0.068, 0.216); }
      // its tail winds once round the post and curls up at the tip
      const N0 = 12, tail = Array.from({ length: N0 + 1 }, (_, i) => { const v = i / N0, a = sx * Math.PI / 2 - sx * sz * v * 7.2, tip = Math.max(0, v - 0.84), y = Hb + 0.08 - 0.56 * Math.min(v, 0.84) + tip * 1.1, q = at0(Math.min(y, top)) + 0.035 + tip * 0.2; return [sx * px + lean(y) + Math.sin(a) * q, y, sz * E + Math.cos(a) * q]; });
      m.add(tube(tail, (v) => 0.05 * (1 - v * 0.1), undefined, { seg: 6, rings: 15, caps: false }), fur); m.add(ball(0.06, 7, 5), cream, { p: tail[N0] });
    }
    return m.done({ ground: posts });
  },
  variants: [{ label: 'Short', opts: { length: 2, barHeight: 2.6 } }, { label: 'Long and high', opts: { length: 12, barHeight: 4.5 } }, { label: 'No posts', opts: { posts: false } }],
  hitbox: (opts = {}) => { const { L, Hb, posts } = dims(opts); return [
    { type: 'box', size: [1.1, 2.55, L], pos: [0, Hb - 2.3, 0], sensor: true, note: 'grab the bars and swing along' },
    { type: 'box', size: [1.3, 0.2, L + 0.1], pos: [0, Hb - 0.07, 0], oneWay: true, note: 'walk along the top; one way, so you can still jump up from below' },
    ...(posts ? [-1, 1].flatMap((x) => [-1, 1].map((z) => ({ type: 'box', size: [0.36, Hb + 0.54, 0.36], pos: [x * 0.61, 0, z * (L / 2 + 0.05)], note: 'post' }))) : []),
  ]; },
  notes: 'Plump painted bars from a playground, with a little monkey on top of each post, its tail wound round the post. Nothing moves. The hand height is exactly the old one along the whole length; only the rails bow gently. The posts are solid, and you can jump up through the bars and walk on top. Any length and height: the rungs always stay 40 cm apart.',
};
