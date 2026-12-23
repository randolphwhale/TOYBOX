// Second round, plain: a fat toy slingshot in the air, pulled back, with an arrow in it. You are the next shot (+Z).
// The middle (where the game measures its trigger from) is at y = CY. Nodes: `sling` (bob, lean) > `frame`, `web` (the band; its z
// scale is the pull), `pouch` (slides on z) > `arrow`.
import { Model, TAU, V3, tube, lathe, sstep, mix, clamp } from '../worldkit.js';
import { shine, gold, GRAPE, RED, WHITE } from './_plain.js';
import { arrow } from './_p_gravity.js';
export const CY = 1.2;
const PULL = 0.8, PY = 0.24; // how far behind the fork the pouch rests, and its height above the middle
export function pose(group, { pull = 1, bob = 0, lean = 0, squash = 0, load = 1, fly = 0 } = {}) {
  const n = (k) => group.getObjectByName(k), s = n('sling'); if (!s) return;
  s.position.y = CY + bob; s.rotation.x = lean; n('frame').scale.set(1 + squash, 1 - squash, 1);
  const p = Math.abs(pull) < 0.03 ? 0.03 : pull; n('web').scale.set(1 + squash, 1 - squash, p); n('pouch').position.z = -PULL * p;
  const a = n('arrow'); a.visible = load > 0.02; a.scale.setScalar(Math.max(0.02, load)); a.position.z = fly;
}
export default {
  id: 'gravity_sling', label: 'Orbit Sling', family: 'World effects and gravity', size: [2.4, 2.4, 2.4], centre: CY,
  build(opts = {}) {
    const m = new Model(), off = opts.state === 'off', wood = shine(off ? 0xaab3cc : opts.color === 'pink' ? GRAPE : RED), band = shine(WHITE);
    const s = m.node('sling', [0, CY, 0]), f = m.node('frame', [0, 0, 0], s), web = m.node('web', [0, 0, 0], s), pouch = m.node('pouch', [0, PY, -PULL], s), ar = m.node('arrow', [0, 0, 0], pouch);
    m.add(tube([[-0.86, 1.05, 0], [-0.88, 0.5, 0], [-0.62, -0.12, 0], [0, -0.42, 0], [0.62, -0.12, 0], [0.88, 0.5, 0], [0.86, 1.05, 0]], (v) => 0.15 + 0.05 * Math.sin(v * Math.PI), undefined, { seg: 8, rings: 12, up: V3(0, 0, 1) }), wood, { in: f });
    m.add(lathe([[0, -1.2], [0.22, -1.2], [0.27, -1.08], [0.17, -0.75], [0.14, -0.4]], { seg: 10, fillet: 0.06, steps: 1, cos: 0 }), wood, { in: f });
    for (const k of [-1, 1]) m.add(tube([[k * 0.87, 0.92, 0], [k * 0.55, PY + 0.32, -PULL * 0.5], [k * 0.12, PY, -PULL]], 0.11, 0.05, { seg: 6, rings: 3, up: V3(k, 0, 0.6).normalize(), caps: false }), band, { in: web, ao: false });
    for (const k of [-1, 1]) m.add(lathe([[0.15, -0.2], [0.23, -0.18], [0.23, 0.1], [0.14, 0.23], [0, 0.26]], { seg: 8, fillet: 0, steps: 1, cos: 0 }), band, { in: f, p: [k * 0.87, 0.94, 0], ao: false });
    m.add(lathe([[0, -0.16], [0.24, -0.1], [0.32, 0.06], [0.24, 0.12], [0, 0]], { seg: 10, fillet: 0, steps: 1, cos: 0 }), band, { in: pouch, r: [Math.PI / 2, 0, 0], ao: false });
    m.add(arrow(0, 1.6, 0.98, { shaft: 0.13, head: 0.36 }), gold(), { in: ar, r: [Math.PI / 2, 0, 0], ao: false });
    const g = m.done({ ground: false, ao: 0.35 }); this.animate(g, 0, opts); return g;
  },
  animate(group, t, opts = {}) {
    const bob = Math.sin(t * TAU / 3.2) * 0.04;
    if (opts.state === 'off') return pose(group, { pull: 0.3, load: 0 });
    if (opts.state === 'launch') { // draw back, let go, ring like a rubber band, reload
      const u = ((t % 3.6) + 3.6) % 3.6, k = sstep(0.4, 1.2, u), f = u - 1.2;
      if (f < 0) return pose(group, { pull: 1 + k * 0.5, bob, lean: k * 0.1, squash: k * 0.035 });
      const e = Math.exp(-f * 3), w = Math.cos(f * 19), back = sstep(1.5, 2.2, f);
      return pose(group, { pull: mix(1.5 * e * w, 1, back), bob, lean: -0.16 * e * Math.cos(f * 12), squash: -0.09 * e * w, load: f < 0.4 ? 1 - sstep(0.2, 0.4, f) : back * (1 + 0.25 * Math.sin(clamp((f - 1.5) / 0.7) * Math.PI)), fly: f < 0.45 ? f * 7 : 0 });
    }
    pose(group, { pull: 1 + 0.1 * Math.sin(t * TAU / 1.6), bob, lean: 0.03 * Math.sin(t * TAU / 3.2 + 1) });
  },
  variants: [{ label: 'Ready', opts: {} }, { label: 'Launching', opts: { state: 'launch' } }, { label: 'Flies to another area', opts: { color: 'pink' } }, { label: 'Switched off', opts: { state: 'off' } }],
  hitbox: [{ type: 'sphere', size: [1.15], pos: [0, CY, 0], sensor: true, note: 'touch it to be launched' }],
  notes: 'A fat red toy slingshot floating in the air, already pulled back with a gold arrow in it, so you can see which way you will fly. Touch it and the band stretches, snaps and wobbles while you shoot off. A purple one flies to another area. A grey one with a slack band and no arrow is switched off. Nothing in it is solid, so it can never block your own launch.',
};
