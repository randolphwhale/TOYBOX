import { Model, lathe, rbox, clamp, sstep } from '../worldkit.js';
// Second round, plain: a roller shutter. Three fat red slats roll down from a big yellow drum.
import { shine, RED, YELLOW } from './_plain.js';
const N = 3, SH = 0.955, OPEN = 2.86, HUB = 3.17, R = 0.33;
function build(opts = {}) {
  const m = new Model();
  for (const s of [-1, 1]) m.add(lathe([[0, 0], [0.31, 0], [0.29, 0.1], [0.2, 0.4], [0.2, 2.5], [0.34, 2.84], [0.34, 3.4], [0, 3.5]], { seg: 10, fillet: 0.08, steps: 1, cos: 0.2 }), shine(0x5b6fe0), { p: [s * 1.98, 0, 0] });
  m.add(lathe([[R - 0.03, -1.75], [R, 0], [R - 0.03, 1.75]], { seg: 12, fillet: 0, cos: 0.2 }).rotateZ(Math.PI / 2), shine(YELLOW), { p: [0, HUB, 0], in: m.node('drum') });
  for (let i = 0; i < N; i++) m.add(rbox(3.66, SH + 0.035, 0.34, 0.12, { seg: 1 }), shine(RED, { glow: 0.2 }), { in: m.node('row' + i, [0, i * SH, 0]), ao: false, shade: (x, y) => 0.8 + 0.22 * sstep(0, SH * 0.7, y) });
  const g = m.done({ ao: 0.3 }); pose(g, opts.state === 'open' ? 0 : opts.state === 'opening' ? 0.5 : 1); return g;
}
// k: 1 shut .. 0 open. Every slat climbs and slips into the drum, which hides it.
export function pose(g, k) {
  const lift = (1 - k) * (OPEN - 0.02); for (let i = 0; i < N; i++) { const n = g.getObjectByName('row' + i), y = i * SH + lift, s = clamp((HUB - y) / SH, 0, 1); n.visible = y < OPEN - 0.03; n.position.y = y; n.scale.y = Math.max(0.05, s); }
}
export default {
  id: 'vw_shutter', label: 'Room Shutter', family: 'Side view kit', size: [4.4, 3.5, 0.7], build, pose,
  animate(g, t, { state } = {}) {
    if (state === 'open' || state === 'opening') return pose(g, state === 'open' ? 0 : 0.5); if (state !== 'cycle') return pose(g, 1);
    const q = t % 5, f = clamp((q - 0.6) / 0.28), b = q - 0.88; pose(g, q < 3.2 ? f * f - (b > 0 ? Math.exp(-b * 8) * Math.abs(Math.sin(b * 14)) * 0.12 : 0) : 1 - sstep(3.2, 4.2, q)); // slams with a bounce, rolls up smoothly
  },
  variants: [{ label: 'Shut: enemies left', opts: {} }, { label: 'Slamming, then opening', opts: { state: 'cycle' } }, { label: 'Half way up', opts: { state: 'opening' } }, { label: 'Open: room clear', opts: { state: 'open' } }],
  hitbox: ({ state } = {}) => [...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.25, 3.45], pos: [s * 1.98, 0, 0], note: 'post' })), { type: 'box', size: [3.5, 0.64, 0.6], pos: [0, 2.85, 0], note: 'drum' }, ...(!state || state === 'closed' ? [{ type: 'box', size: [3.6, 2.86, 0.34], pos: [0, 0, 0], note: 'the slats, solid only while shut' }] : [])],
  notes: 'A roller shutter between two fat blue posts. Three red slats slam down with a bounce when the room locks, and roll back up into the yellow drum when every enemy is beaten.',
};
