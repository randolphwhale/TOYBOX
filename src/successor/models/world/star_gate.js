import { Model, TAU, clamp, mix, sstep, smooth, extrude, tube, starPts, V3 } from '../worldkit.js';
// Second round, plain: a wide blue hoop, white bars and one big gold star. With enough stars it hops onto the hoop and the bars sink.
import { shine, YELLOW, WHITE } from './_plain.js';
const HALF = 2, SHOULDER = 2.75, CROWN = 3.45, TOP = 4, STAR = 1.65, PERCH = 4.42, SMALL = 0.7, DROP = 3.35;
const bow = (x, a, b, w) => a + (b - a) * Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
function build({ state = 'closed' } = {}) {
  const m = new Model(), N = 12, curve = (w, a, b) => Array.from({ length: N + 1 }, (_, i) => { const t = Math.PI * (1 - i / N), x = Math.cos(t) * w; return [x, bow(x, a, b, w), 0]; });
  m.add(smooth(extrude([[-2.62, 0, 0], [-HALF, 0, 0], ...curve(HALF, SHOULDER, CROWN), [HALF, 0, 0], [2.62, 0, 0], ...curve(2.5, SHOULDER, TOP).reverse()], 0.8, { bevel: 0.13, round: 0, bseg: 2 }), 0.6), shine(0x3f7df0), { shade: (x, y) => 0.84 + 0.16 * sstep(0, 1.8, y) });
  const bars = m.node('bars'), leaf = m.node('leaf', [0, 0, 0], bars), white = shine(WHITE), bar = (a, b) => m.add(tube([a, b], 0.14, 0.14, { seg: 6, rings: 1, up: V3(0, 0, 1) }), white, { in: leaf, ao: false });
  for (const x of [-1.5, -0.75, 0, 0.75, 1.5]) bar([x, 0, 0], [x, bow(x, SHOULDER, CROWN, HALF) - 0.12, 0]);
  bar([-1.95, STAR, 0], [1.95, STAR, 0]);
  m.add(extrude(starPts(0.98, 0.56).map((p) => [...p, 0.16]), 0.5, { bevel: 0.16, steps: 2, bseg: 1 }), shine(YELLOW, { glow: 0.2 }), { in: m.node('star', [0, STAR, 0], bars), ao: false });
  const g = m.done({ ao: 0.35 }); pose(g, state === 'open' ? 1 : 0); return g;
}
// k: 0 shut .. 1 open. First the star hops up onto the hoop with one turn, then the bars sink.
export function pose(g, k, sway = 0) {
  const bars = g.getObjectByName('bars'), st = g.getObjectByName('star'), leaf = g.getObjectByName('leaf'); if (!bars || !st) return;
  const a = sstep(0, 0.55, k), d = sstep(0.45, 1, k), gone = k >= 1, y = gone ? 0 : d * DROP; // fully sunk: the bars are hidden and parked, nothing hangs below a thin floor
  bars.position.y = -y; leaf.visible = !gone;
  st.position.set(0, mix(STAR, PERCH, a) + y, Math.sin(clamp(k / 0.55) * Math.PI) * 1.0); st.scale.setScalar(mix(1, SMALL, a)); st.rotation.set(0, a * TAU, sway);
}
export default {
  id: 'star_gate', label: 'Star Gate', family: 'Level flow', size: [5.24, 4, 0.8], build, pose,
  animate(g, t, { state } = {}) {
    if (state === 'moving') { const u = t % 7; pose(g, u < 1 ? 0 : u < 3 ? (u - 1) / 2 : u < 5 ? 1 : 1 - (u - 5) / 2); return; }
    const u = t % 4; pose(g, state === 'open' ? 1 : 0, u < 0.9 ? Math.sin(u / 0.9 * TAU * 2) * 0.09 * (1 - u / 0.9) : 0);
  },
  variants: [{ label: 'Closed', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Opening and closing', opts: { state: 'moving' } }],
  hitbox: ({ state } = {}) => [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.56, 3.1, 0.8], pos: [s * 2.28, 0, 0], note: 'post' })),
    { type: 'box', size: [3.4, 0.6, 0.8], pos: [0, 3.36, 0], note: 'top of the hoop' },
    ...(state === 'open' ? [] : [{ type: 'box', size: [4, 3.36, 0.3], pos: [0, 0, 0], note: 'bars, solid only while shut' }]),
  ],
  notes: 'A wide blue hoop closed by white bars, with one big gold star in the middle. With enough stars, the star hops up onto the top of the hoop and the bars sink into the ground. The hoop is always solid, the bars only while shut.',
};
