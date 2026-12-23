import { Model, THREE, TAU, lathe, pillow, rbox, loft, turnUV, sstep, clamp } from '../worldkit.js';
// Second round, plain: a timber under a plump snow cushion, one fat icicle with two small ones.
import { shine, plain, woodMat } from './_plain.js';
const HANG = 1.55, TIP = 0.3, G = 14;
const SPIKES = [[0, 0.05, HANG - TIP, 0.36], [-0.46, 0.32, 0.62, 0.17], [0.46, 0.3, 0.48, 0.16]]; // x, z, length, radius
const spike = (len, r) => lathe([[0, -len], [r * 0.2, -len * 0.93], [r * 0.62, -len * 0.55], [r * 0.95, -len * 0.18], [r, 0.02], [0, 0.04]], { seg: r > 0.3 ? 8 : 6, fillet: 0.05, steps: 1, cos: -1 });
export default {
  id: 'falling_icicle', label: 'Icicle Drop', family: 'Hazards', size: [1.4, 1.95, 1.4],
  build(opts = {}) {
    const m = new Model(), ice = shine(0x7ad4ff, { reflect: 0.05, glow: 0.5 }), fallen = opts.state === 'fallen';
    m.add(turnUV(rbox(1.26, 0.2, 1.26, 0.06, { seg: 1 })), woodMat(), { p: [0, HANG - 0.02, 0] });
    m.add(pillow(1.4, 0.32, 1.4, 0.15, 0.02, 3), plain(0xffffff, { glow: 0.25 }), { p: [0, HANG + 0.07, 0], ao: false });
    const drop = m.node('drop', [0, HANG, 0]), sh = m.node('shards');
    for (const [x, z, len, r] of SPIKES) m.add(spike(len, r), ice, { in: drop, p: [x, 0, z], ao: false, shade: (a, y) => 0.88 + 0.2 * sstep(-len * 0.1, -len, y) });
    for (const [x, z, len, r, a] of [[0.3, 0.05, 0.66, 0.26, 1.2], [-0.3, -0.3, 0.4, 0.21, 3.6]]) m.add(spike(len, r), ice, { in: sh, p: [x, r * 0.8, z], r: [-1.35, a, 0], ao: false });
    const g = m.done({ ao: 0.35, ground: false }); drop.visible = !fallen; sh.visible = fallen; return g;
  },
  // hang, shake, drop, break, melt, grow back. The game drives the same two nodes; `drop` pivots where the ice meets the timber.
  animate(group, t, opts = {}) {
    const drop = group.getObjectByName('drop'), sh = group.getObjectByName('shards'); if (!drop || opts.state === 'fallen') return;
    const T = ((t % 5.4) + 5.4) % 5.4, S = 1.2, F = 1.85, L = F + Math.sqrt(TIP / G), R = 4.2;
    drop.visible = true; drop.position.set(0, HANG, 0); drop.rotation.set(0, 0, 0); drop.scale.set(1, 1, 1); sh.visible = false; sh.scale.set(1, 1, 1); sh.position.y = 0;
    if (T >= S && T < F) drop.rotation.z = Math.sin(T * 55) * 0.045 * sstep(S, S + 0.35, T);
    else if (T >= F && T < L) drop.position.y = HANG - G * (T - F) ** 2;
    else if (T >= L && T < R) { drop.visible = false; const p = clamp((T - L) / 0.3), k = (0.35 + 0.65 * (1 - (1 - p) ** 2)) * (1 - sstep(3.5, 4.1, T)); sh.visible = k > 0.01; sh.scale.setScalar(Math.max(0.01, k)); sh.position.y = Math.sin(p * Math.PI) * 0.22; }
    else if (T >= R) { const k = clamp((T - R) / 0.8), e = 1 - (1 - k) ** 3 + Math.sin(k * Math.PI) * 0.08; drop.scale.set(0.55 + 0.45 * e, Math.max(0.02, e), 0.55 + 0.45 * e); }
  },
  variants: [{ label: 'Hanging', opts: {} }, { label: 'Fallen', opts: { state: 'fallen' } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [1.4, 0.42, 1.4], pos: [0, 1.53, 0], note: 'solid, stand on the snow' },
    ...(opts.state === 'fallen' ? [] : [{ type: 'cylinder', size: [0.28, 0.7], pos: [0, 0.83, 0.05], hurts: true, note: 'big icicle, moves with the falling part' }, { type: 'cylinder', size: [0.13, 0.5], pos: [0, 0.33, 0.05], hurts: true, note: 'its tip' }]),
  ],
  notes: 'A plump cushion of snow on a timber, with one fat icicle and two small ones underneath. The ice shakes, drops, breaks and grows back. The snow is solid and you can stand on it. The icicle hurts, and the broken bits are only for show.',
};
