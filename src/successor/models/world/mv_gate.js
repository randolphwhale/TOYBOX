import { Model, extrude, rbox, clamp, sstep, smooth } from '../worldkit.js';
// Second round, plain: a heavy stone doorway, one thick slab in the colour of an ability, its picture right through the slab.
import { shine, WHITE } from './_plain.js';
import { colorOf, picture, calm, ABILITY } from './_p_ability.js';
const STONE = 0xcdbffa;
const dims = (o = {}) => [clamp(o.width ?? 3, 1.5, 14), clamp(o.height ?? 3.6, 2, 12)];
function build(opts = {}) {
  const [w, h] = dims(opts), a = w / 2, id = opts.ability || 'double_jump', m = new Model(), top = (s) => [[s * (a + 0.65), h + 0.72, 0.2], [s * (a + 0.62), h - 0.02, 0.16], [s * (a + 0.4), h - 0.06, 0.05]];
  // one piece of stone: feet spread, posts narrow upwards, a fat bowed beam lies across
  m.add(calm(smooth(extrude([[-a - 0.65, 0, 0.05], [-a, 0, 0], [-a, h, 0.12], [a, h, 0.12], [a, 0, 0], [a + 0.65, 0, 0.05], ...top(1).reverse(), [a * 0.5, h + 0.95, 0.5], [-a * 0.5, h + 0.95, 0.5], ...top(-1)], 1, { bevel: 0.13, bseg: 2, steps: 2 }), 0.6)), shine(STONE, { reflect: 0.03 }), { shade: (x, y) => 0.86 + 0.14 * sstep(0, 1.6, y) });
  const door = m.node('door'), R = Math.min(w, h) * 0.36;
  m.add(rbox(w + 0.12, h + 0.08, 0.4, 0.06, { seg: 1 }), shine(colorOf(id), { glow: 0.24 }), { in: door, shade: (x, y) => 0.88 + 0.14 * sstep(0, h * 0.7, y) });
  m.add(picture(id, R, 0.58), shine(WHITE, { glow: 0.26 }), { in: m.node('emblem', [0, h * 0.52, 0], door), ao: false });
  const g = m.done({ ao: 0.35 }); g.userData.h = h; pose(g, opts.state === 'open' ? 1 : 0); return g;
}
// k: 0 shut .. 1 open. The picture swells once, then the whole slab sinks.
export function pose(g, k) {
  const d = g.getObjectByName('door'), e = g.getObjectByName('emblem'); if (!d) return; const s = Math.sin(clamp(k / 0.3) * Math.PI) * 0.16;
  e.scale.set(1 + s, 1 + s, 1); d.visible = k < 1; d.position.y = k < 1 ? -sstep(0.25, 1, k) * (g.userData.h - 0.02) : 0; // fully sunk it is hidden, so nothing hangs below a thin floor
}
export default {
  id: 'mv_gate', label: 'Ability Gate', family: 'Pets, quests and exploration', size: [4.3, 4.6, 1.1], build, pose,
  animate(g, t, { state } = {}) {
    if (state === 'moving') { const u = t % 7; return pose(g, u < 1 ? 0 : u < 2.8 ? (u - 1) / 1.8 : u < 5 ? 1 : u < 6.2 ? 1 - (u - 5) / 1.2 : 0); }
    pose(g, state === 'open' ? 1 : 0); if (state !== 'open') { const s = 1 + Math.sin(t * Math.PI) * 0.025; g.getObjectByName('emblem').scale.set(s, s, 1); }
  },
  variants: [{ label: 'Wants the ' + ABILITY.double_jump[0], opts: {} }, { label: 'Opening', opts: { state: 'moving', ability: 'dash' } }, { label: 'Open', opts: { state: 'open' } }, { label: 'Wants the ' + ABILITY.ground_pound[0], opts: { ability: 'ground_pound' } }, { label: 'Wide, wants a key', opts: { ability: 'key', width: 6 } }],
  hitbox: (opts = {}) => { const [w, h] = dims(opts); return [...[-1, 1].map((s) => ({ type: 'box', size: [0.6, h, 1], pos: [s * (w / 2 + 0.3), 0, 0], note: 'post' })), { type: 'box', size: [w + 1.28, 0.9, 1], pos: [0, h, 0], note: 'beam' }, ...(opts.state === 'open' ? [] : [{ type: 'box', size: [w, h, 0.4], pos: [0, 0, 0], note: 'the slab, solid only while shut' }])]; },
  notes: 'A heavy stone doorway shut by one thick slab. The slab has the colour and the big white picture of the ability it wants, the same two that show on the shrine that gives it. When Pip has the ability, the picture swells and the slab sinks into the ground.',
};
