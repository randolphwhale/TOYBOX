// HUD Message: a puffy speech bubble bigger than its screen, tail and all, with a fat exclamation mark that wobbles like jelly.
// Nodes: bubble (breathes from the tip of its tail), bang (pivot at the foot of the mark), dot.
import { Model, TAU, extrude, ball } from '../worldkit.js';
import { television, HUD, zone, pill, bangTop, hop, WHITE } from './_hudprops.js';

const ORANGE = 0xff9a10, VIOLET = 0x7a3fe0, BY = 0.87;
// bubble outline, k = growth in metres; the tail hangs down to the left
const outline = (k) => [[-0.09 + k, -0.29 - k, 0.05], [0.62 + k, -0.3 - k, 0.24], [0.64 + k, 0.33 + k, 0.26], [-0.62 - k, 0.35 + k, 0.26], [-0.64 - k, -0.28 - k, 0.12], [-0.42 - k, -0.29 - k, 0.03], [-0.55 - k, -0.54 - k * 0.6, 0.06], [-0.41 + k * 0.4, -0.58 - k, 0.06]];
export default {
  id: 'md_hud_message', label: 'HUD Message', ...HUD,
  build() {
    const back = [bangTop(0.13, 0.045).translate(0, -0.03, 0), ball(0.036, 8, 6).translate(0, -0.085, 0)];
    const m = new Model(), { tv, add, mat, at } = television(m, { accent: ORANGE, badge: back });
    const b = m.node('bubble', at(-0.5, 0.3, 0.17), tv), O = [0.5, BY - 0.3, 0], B = (g, tone, x, y, z, o = {}) => m.add(g, mat, { in: b, tone, p: [O[0] + x, O[1] + y, z], ao: false, ...o });
    B(extrude(outline(0.035), 0.09, { bevel: 0.035, bseg: 1, steps: 5 }), VIOLET, 0, 0, -0.03);
    B(extrude(outline(-0.005), 0.13, { bevel: 0.05, bseg: 2, steps: 5 }), 0xffffff, 0, 0, 0.03, { shade: WHITE });
    for (const [x, y, w] of [[-0.36, 0.1, 0.22], [-0.33, -0.08, 0.28], [0.36, 0.1, 0.22], [0.33, -0.08, 0.28]]) B(pill(w, 0.075, 0.03), 0xcfc6f4, x, y, 0.1);
    const n = m.node('bang', [0.5, BY - 0.3 - 0.075, 0.11], b); m.add(bangTop(0.55, 0.13), mat, { in: n, tone: VIOLET, ao: false }); m.add(ball(0.035, 8, 6, 0.8, 1.9, 0.4), mat, { in: n, tone: 0xd9c8ff, p: [-0.055, 0.44, 0.098], r: [-0.1, -0.4, 0.05], ao: false });
    const d = m.node('dot', [0.5, BY - 0.3 - 0.185, 0.11], b); m.add(ball(0.092, 14, 10, 1, 1, 0.9), mat, { in: d, tone: VIOLET, ao: false });
    return m.done();
  },
  animate(group, t) {
    const T = 3.2, u = t % T, b = group.getObjectByName('bubble'), n = group.getObjectByName('bang'), d = group.getObjectByName('dot'); if (!b) return;
    const j = u > 0.35 ? Math.exp(-(u - 0.35) * 2.2) : 0, wob = Math.sin((u - 0.35) * 15) * j, dip = hop(u / 0.35);
    b.scale.set(1 + dip * 0.03 - wob * 0.018, 1 - dip * 0.05 + wob * 0.03, 1); b.rotation.z = Math.sin(t / T * TAU) * 0.012;
    n.rotation.z = Math.sin((u - 0.35) * 11) * j * 0.3; n.scale.set(1 + dip * 0.14 - wob * 0.08, 1 - dip * 0.2 + wob * 0.12, 1); n.position.y = BY - 0.375 + hop((u - 0.35) / 0.4) * 0.09;
    d.position.y = BY - 0.485 + hop((u - 0.45) / 0.35) * 0.03; d.scale.set(1 + dip * 0.15, 1 - dip * 0.15, 1);
  },
  hitbox: zone,
  notes: 'A puffy speech bubble, bigger than the little toy television it comes from, with a fat violet exclamation mark that hops and wobbles. It adds a text message to the player\'s screen. Nothing is solid, and it is hidden in play.',
};
