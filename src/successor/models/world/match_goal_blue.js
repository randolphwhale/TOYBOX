// Blue team goal. One idea: a whale has just dived through the goal. One big tail stands up in the middle of the bar, the posts are
// its pale pleated belly, and foam piles up at the feet. Diamond net. The red goal is a crab (two claws, square net).
import { Model, M, V3, TAU, tube, ball, loft, rbox, mix, sstep } from '../worldkit.js';
import { toy, goalNet, goalFrame, dent, goalHitbox, G, fin, pop, patch } from './_goals.js';

const BLUE = 0x2b7df0, DEEP = 0x2157c4, ICE = 0xe9f8ff, SKY = 0x7fd0ff;
const LEN = 0.98; // half width of the tail
const flukeAt = (x) => { // low edge, high edge, half thickness, z: broad swept flukes, a notch in the middle, drooping pointed tips
  const q = Math.min(1, Math.abs(x) / LEN), hi = 0.76 + 0.15 * Math.sin(q * 2.9) - 0.12 * q * q - 0.17 * Math.exp(-((x / 0.1) ** 2)), lo = 0.28 + 0.12 * q + 0.27 * q * q;
  return [Math.min(lo, hi - 0.03), hi, mix(0.15, 0.035, q), 0.03 - 0.14 * q * q]; };

function tail(m, n, tip) {
  const t = toy();
  m.add(loft([[-0.2, 0.36, 0.17], [-0.1, 0.42, 0.235], [0.05, 0.34, 0.215], [0.2, 0.225, 0.17], [0.35, 0.18, 0.135], [0.5, 0.16, 0.1]].map(([y, a, b]) => [y, a, b, 0, 2.2]), { seg: 18, rings: 12 }), t, { in: n, tone: BLUE });
  // a pale patch with pleats runs up the front, as on a real whale
  m.add(fin(-LEN, LEN, flukeAt, { seg: 10, rings: 22 }).translate(0, -0.3, 0), t, { in: tip, tone: BLUE, shade: (x, y) => mix(0.95, 1.1, Math.abs(x) / LEN) });
  for (const s of [-1, 1]) for (const [a, b, y0, y1] of [[0.2, 0.7, 0.5, 0.68], [0.2, 0.52, 0.65, 0.78]]) for (const f of [-1, 1]) { // painted light streaks, both sides
    const p = (q) => { const x = mix(a, b, q), [lo, hi, th, z] = flukeAt(x), y = mix(y0, y1, q), k = Math.max(-1, Math.min(1, (y - (lo + hi) / 2) / ((hi - lo) / 2))); return V3(s * x, y - 0.3, z + f * th * Math.sqrt(1 - k * k)); };
    m.add(tube([p(0), p(0.33), p(0.66), p(1)], (v) => 0.03 * Math.sin(Math.PI * mix(0.12, 0.88, v)), 0.014, { seg: 4, rings: 5, up: V3(0, 0, 1) }), t, { in: tip, tone: SKY, ao: false }); }
  // foam where the tail breaks the surface
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.2; m.add(ball(0.14 + 0.03 * (i % 3), 8, 5), t, { in: n, p: [Math.sin(a) * 0.38, -0.07 + 0.03 * (i % 2), Math.cos(a) * 0.19], tone: ICE }); }
}
const bands = (m, node, t) => {
  for (const s of [-1, 1]) {
    // pale pleated belly down the front and back of each post, no rings
    for (const f of [1, -1]) {
      const strip = (x, r, y0, y1, w, h, tone) => m.add(tube([V3(x, y0, f * r), V3(x, (y0 + y1) / 2, f * r), V3(x, y1, f * r)], (v) => w * Math.pow(Math.sin(Math.PI * mix(0.03, 0.97, v)), 0.32), h, { seg: 6, rings: 7, up: V3(0, 0, 1) }), t, { in: node, p: [s * G.X, 0, G.Z], tone });
      strip(0, G.T - 0.045, 0.1, 1.84, 0.12, 0.062, ICE); for (const x of [-0.045, 0.045]) strip(x, G.T + 0.004, 0.3, 1.66, 0.014, 0.012, SKY);
    }
    // sea foam piles up round the foot, taller on the outside
    for (const [a, d, q] of [[0, 0.2, 0.17], [0.85, 0.21, 0.13], [-0.85, 0.21, 0.14], [1.65, 0.2, 0.1], [-1.65, 0.2, 0.11], [2.5, 0.17, 0.09], [-2.5, 0.17, 0.09]]) m.add(ball(q, 8, 5), t, { in: node, p: [s * (G.X + Math.cos(a) * d), q * 0.72, G.Z + Math.sin(a) * d], tone: ICE });
    m.add(ball(0.1, 8, 6), t, { in: node, p: [s * (G.X + 0.13), 0.29, G.Z + 0.09], tone: SKY }); m.add(ball(0.065, 7, 5), t, { in: node, p: [s * (G.X + 0.165), 0.36, G.Z - 0.03], tone: SKY });
  }
};
function mat(m) {
  const t = toy(), z = (G.Z + G.BACK) / 2;
  m.add(rbox(4.0, 0.045, 1.2, 0.02, { seg: 1 }), t, { p: [0, 0, z], tone: ICE });
  m.add(rbox(3.94, 0.055, 0.13, 0.02, { seg: 1 }), t, { p: [0, 0, G.Z - 0.03], tone: BLUE });
  // tail print
  const K = 12, o = []; for (let i = 0; i <= K; i++) { const x = mix(-1, 1, i / K); o.push([x * 0.95, flukeAt(x * LEN)[1] * 1.0 - 0.45]); } for (let i = K; i >= 0; i--) { const x = mix(-1, 1, i / K), stem = Math.abs(x) < 0.12; o.push([x * 0.95, stem ? -0.42 : flukeAt(x * LEN)[0] - 0.45]); }
  m.add(patch(o, () => 0, 0.05, { c: [0, 0.05], rings: 1 }), t, { p: [0, 0, z], r: [-Math.PI / 2, 0, 0], tone: 0x8fd0ff, ao: false });
}
function drops(m, n) {
  const t = toy(); for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.5, d = 0.75 + (i % 3) * 0.14, r = 0.05 + (i % 3) * 0.016; m.add(loft([[-r, r * 0.5, r * 0.5], [-r * 0.3, r, r], [r * 0.7, r * 0.6, r * 0.6], [r * 1.9, 0.005, 0.005]], { seg: 6, rings: 4 }), t, { in: n, p: [Math.sin(a) * d * 1.1, Math.cos(a) * d * 0.95, 0.06 * (i % 2 ? 1 : -1)], r: [0, 0, -a], tone: i % 2 ? SKY : ICE, ao: false }); }
}

export function score(group, s = 99, t = 0) {
  const N = (n) => group.getObjectByName(n), f = N('tail'); if (!f) return; const hit = s < 2.0, fade = 1 - sstep(1.3, 2, s), w = hit ? Math.sin(s * 10) * Math.exp(-s * 1.2) * fade : 0;
  dent(N('net'), hit ? s : 99); f.rotation.x = Math.sin(t * 1.3) * 0.035 + w * 0.2; f.rotation.z = Math.sin(t * 0.9) * 0.03;
  N('fluke').rotation.x = Math.sin(t * 1.3 - 0.8) * 0.07 + (hit ? Math.sin(s * 10 - 0.9) * Math.exp(-s * 1.2) * fade * 0.42 : 0);
  const d = N('flash'); d.visible = s < 0.95; d.scale.setScalar(Math.max(0.01, mix(0.6, 1.1, sstep(0, 0.45, s)) * pop(s)));
}
export default {
  id: 'match_goal_blue', label: 'Blue Team Goal', family: 'Sports and party', size: [4.2, 2.3, 1.8],
  build(o = {}) {
    const m = new Model(), nt = m.node('net'), f = m.node('tail', [0, G.Y + 0.08, G.Z]), tip = m.node('fluke', [0, 0.3, 0], f), fl = m.node('flash', [0, G.Y + 0.2, G.Z]);
    mat(m); goalFrame(m, undefined, BLUE, DEEP, { band: bands }); goalNet(m, nt, true, M(0xf2faff, { tex: 'cloth', glow: 0.28, emissive: 0xd8f0ff })); tail(m, f, tip); drops(m, fl);
    const r = m.done({ ao: 0.5 }); score(r, o.scored ? 0.3 : 99, 0); return r;
  },
  animate(g, t, o = {}) { score(g, o.scored ? t % 3 : 99, t); },
  variants: [{ label: 'Idle', opts: {} }, { label: 'Just scored', opts: { scored: true } }],
  hitbox: goalHitbox([{ type: 'box', size: [0.9, 0.35, 0.5], pos: [0, 2.2, G.Z], note: 'foam and tail root' }, { type: 'box', size: [1.9, 0.5, 0.32], pos: [0, 2.7, G.Z], note: 'whale tail' }]),
  notes: 'A whale has just dived through the blue goal: one big tail stands up in the middle of the bar, pale belly pleats run down the posts, sea foam piles up at the feet and the net is made of diamonds. The red goal is a crab with two claws and a square net, so the teams can be told apart without colour. When a ball goes in, the net dents deeply and springs back while the tail slaps and throws up drops. Frame, tail and net are solid, the net is springy, and the front is fully open.',
};
