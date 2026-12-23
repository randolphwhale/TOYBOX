// Current, second round: plump white arrowheads race through a clear tube of water.
import { Model, TAU, rbox, tube, spread, clamp, sstep } from '../worldkit.js';
import { shine } from './_plain.js';
import { FOAM, seeThrough, poolSlab, DEEP } from './_p_flow.js';
const SIZE = [4, 3, 8], SPEED = 4;
const rowsOf = (L) => clamp(Math.round(L / 2.7), 2, 40), runOf = (L) => L - 0.8;
// A fat boomerang lying flat, tip towards +Z: thick at the nose, round at the tails.
function chevron(w) { const a = w * 0.4, l = w * 0.27; return tube([[-a, 0, -l], [-a * 0.5, 0.02, l * 0.12], [0, 0.03, l * 0.8], [a * 0.5, 0.02, l * 0.12], [a, 0, -l]], (v) => w * (0.02 + 0.135 * Math.pow(Math.sin(Math.PI * v), 0.55)), (v) => w * (0.02 + 0.1 * Math.pow(Math.sin(Math.PI * v), 0.55)), { seg: 6, rings: 8 }); }
export default {
  id: 'current', label: 'Current', family: 'Water', size: SIZE,
  build({ size = SIZE, speed = SPEED, water = false } = {}) {
    const [w, h, L] = size, m = new Model(), f = m.node('flow', [0, water ? 0.2 : 0, 0], null, [0, speed < 0 ? Math.PI : 0, 0]), cw = Math.min(3.4, w * 0.85, h * 1.25);
    m.add(rbox(w, h, L, Math.min(w, h) * 0.3, { seg: 2 }), seeThrough(0.62, 0x48c4f4), { in: f, ao: false, shadow: false });
    // a procession: the newcomer swells up, the middle ones ride together, the last one shrinks away
    const n = rowsOf(L), p = runOf(L) / n, put = (name, z) => { const q = m.node(name, [0, h / 2, 0], f); for (const { x } of spread(w, 3.4)) for (const k of z) m.add(chevron(cw), shine(FOAM, { reflect: 0, glow: 0.7 }), { in: q, p: [x, 0, k], ao: false, shadow: false }); };
    put('arrowIn', [0]); put('arrows', Array.from({ length: n - 2 }, (_, i) => (i + 1) * p)); put('arrowOut', [0]);
    if (water) m.add(poolSlab(w + 1, h + 0.4, L + 1), seeThrough(0.35, DEEP), { ao: false, shadow: false });
    this.animate(m.root, 0, { size, speed }); return m.done({ ao: 0 });
  },
  animate(group, t, { size = SIZE, speed = SPEED } = {}) {
    const [, h, L] = size, n = rowsOf(L), run = runOf(L), p = run / n, k = (t * Math.abs(speed) * 0.6 / p) % 1, y = h / 2 + 0.07 * Math.sin(k * TAU);
    for (const [name, z, s] of [['arrowIn', k * p, sstep(0, 0.8, k)], ['arrows', k * p, 1], ['arrowOut', (n - 1 + k) * p, 1 - sstep(0.2, 1, k)]]) { const q = group.getObjectByName(name); if (q) { q.position.set(0, y, z - run / 2); q.scale.setScalar(Math.max(0.01, s)); q.visible = s > 0.03; } }
  },
  variants: [{ label: 'Normal, 4 x 3 x 8 m', opts: {} }, { label: 'In a canal (how it looks in a level)', opts: { water: true } }, { label: 'Small jet', opts: { size: [2, 1.5, 4] } }, { label: 'Long river, 5 x 2 x 20 m', opts: { size: [5, 2, 20] } }],
  hitbox: ({ size: [w, h, d] = SIZE } = {}) => [{ type: 'box', size: [w, h, d], pos: [0, 0, 0], sensor: true, note: 'current: it carries swimmers along' }],
  notes: 'Plump white arrowheads race through a clear tube of water, so one look tells you which way you will be carried. The tube shows where the push begins and ends. Longer ones hold more arrowheads of the same size. You can swim through all of it.',
};
