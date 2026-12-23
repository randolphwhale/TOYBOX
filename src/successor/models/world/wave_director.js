import { Model, TAU, clamp, sstep, mix, lathe, tube, V3 } from '../worldkit.js';
// Second round, plain: a big round gong in a horned frame, and one fat mallet that beats it.
import { gold, GRAPE, RED, GREEN } from './_plain.js';
import { toy, MARK, half } from './_p_waves.js';
const CY = 1.52, R = 0.72, TOP = CY + R, REST = 0.34, HIT = -0.09, MZ = 0.46; // gong centre, middle radius of the frame, mallet angles, mallet foot
const horn = (v) => (0.165 + 0.055 * sstep(0, 0.2, v)) * Math.sqrt(1.02 - v); // starts inside the ring, swells, ends blunt
export default {
  id: 'wave_director', label: 'Gauntlet Wave Director', family: 'Waves, stickers and boxes', size: [1.75, 2.8, 1.65],
  build(opts = {}) {
    const m = new Model(), P = toy(), done = opts.state === 'cleared';
    // foot and ring in one colour, two ivory horns growing out of the shoulders
    m.add(lathe([[0, 0], [0.8, 0], [0.8, 0.12], [0.5, 0.3], [0.3, 0.62], [0.3, 0.75]], { seg: 12, fillet: 0.07, steps: 1, cos: 0.2 }), P, { tone: GRAPE, shade: (x, y) => 0.82 + 0.18 * sstep(0, 0.4, y) });
    m.add(tube(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return V3(Math.sin(a) * R, CY - Math.cos(a) * R, 0); }), 0.13, 0.17, { closed: true, seg: 6, rings: 18, up: V3(0, 0, 1) }), P, { tone: GRAPE });
    for (const s of [-1, 1]) m.add(tube([[s * 0.5, CY + 0.52, 0], [s * 0.68, CY + 0.72, 0], [s * 0.76, CY + 0.98, 0], [s * 0.62, CY + 1.26, 0]], horn, horn, { seg: 7, rings: 6, up: V3(0, 0, 1) }), P, { tone: 0xfff3d6, shade: 1.15, ao: false });
    // the gong hangs from the top of the ring and swings about it
    const g = m.node('drum', [0, TOP - 0.06, 0]), at = { in: g, p: [0, CY - TOP + 0.06, 0], ao: false };
    m.add(lathe([[0, -0.08], [0.5, -0.08], [0.58, 0], [0.5, 0.08], [0.3, 0.09], [0.22, 0.2], [0, 0.22]], { seg: 16, fillet: 0.03, steps: 1, cos: 0.3 }), gold(), { ...at, r: [Math.PI / 2, 0, 0] });
    if (done) m.add(lathe([[0.36, 0.05], [0.36, 0.2], [0.29, 0.24], [0, 0.25]], { seg: 14, fillet: 0, cos: 0.2 }), P, { ...at, r: [Math.PI / 2, 0, 0], tone: GREEN });
    if (done) m.add(half(MARK.tick(), 0.05, 0.46), P, { in: g, p: [0, CY - TOP + 0.05, 0.23], ao: false });
    // mallet on the foot, to the right so the gong stays in sight
    const s = m.node('stickR', [0.42, 0.17, MZ], m.root, [REST, 0, 0.12]);
    m.add(lathe([[0.075, 0], [0.06, 1.0]], { seg: 7, fillet: 0 }), P, { in: s, tone: 0xfff3d6, shade: 1.15, ao: false });
    m.add(lathe([[0, 0.92], [0.17, 0.94], [0.22, 1.08], [0.17, 1.24], [0, 1.27]], { seg: 10, fillet: 0.05, steps: 1, cos: 0 }), P, { in: s, tone: RED, ao: false });
    return m.done({ ao: 0.3 });
  },
  animate(g, t, opts = {}) {
    const st = opts.state || 'idle', d = g.getObjectByName('drum'), s = g.getObjectByName('stickR'), k = (t / 1.6) % 1, B = 0.5;
    if (st === 'running') { // lift slowly, fall fast, bounce back; the gong answers with a swing that dies away
      const f = (k - B + 1) % 1; s.rotation.x = k < B ? mix(REST, 0.58, sstep(0, B - 0.1, k)) - (0.58 - HIT) * clamp((k - B + 0.1) / 0.1) ** 2 : mix(HIT, REST, sstep(B, B + 0.3, k));
      d.rotation.x = 0.17 * Math.sin(f * TAU * 2) * Math.exp(-f * 3) * (1 - sstep(0.8, 1, f));
    } else { s.rotation.x = REST + 0.02 * Math.sin(t * TAU / 3.2); d.rotation.x = (st === 'cleared' ? 0.09 : 0.02) * Math.sin(t * TAU / (st === 'cleared' ? 1.6 : 3.2)); }
  },
  variants: [{ label: 'Waiting', opts: { state: 'idle' } }, { label: 'Waves running', opts: { state: 'running' } }, { label: 'All waves cleared', opts: { state: 'cleared' } }],
  hitbox: [{ type: 'cylinder', size: [0.78, 0.25], pos: [0, 0, 0], note: 'foot' }, { type: 'box', size: [1.7, 1.75, 0.36], pos: [0, 0.65, 0], note: 'gong and frame' }, { type: 'box', size: [1.75, 0.6, 0.3], pos: [0, 2.4, 0], note: 'horns' }],
  notes: 'A big golden gong in a purple frame with two fat horns. The mallet beats it while waves are coming, and the gong swings. When every wave is beaten a green tick appears in the middle. The foot, frame, gong and horns are solid; the mallet is not.',
};
