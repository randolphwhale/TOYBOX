// The fire of the game. w's rule: every fire stays between two baselines, Comet and Molten lantern lite. Size, proportion, colour and speed
// are free; the style is not. Fire is only flame: no smoke, sparks, rings or fuel of its own.
//   addFire(m, { style, p, r, h, at, parent, name, colour, tempo }) -> the named node, foot at p
//     style   'comet': flat nested colours with round billows. 'lantern': soft surging sheets with a white-hot heart
//     r, h    widest radius and height in metres.   at: several flames in the same draws, [[x, z, size], ...]
//     glow    { r, z, y }: the light it throws on the ground, r by z metres, y from its foot
//     colour  the main colour; the other shades follow it.   seat: how far up the rim of the thing it burns in is, if the foot is inside it (comet).   cone: 0 to 1, how straight it narrows from foot to tip (comet)
//     thrown  a fireball: the middle of its head at p, r the radius of the head, the tail along the node's +y (h is not used)
//   burn(node, t, across, up)   pose it at time t; across and up scale its width and height. Depends only on t: no clock, no random
import { THREE } from '../worldkit.js';
import { makeBlaze, runBlaze } from './_hazards_blaze.js';
import { FIRES } from './_hazards_fires.js';
import { shadeOf } from './_hazards_shades.js';
export const FIRE = '#ff8a18'; // the main colour as designed
export const STYLES = ['comet', 'lantern'];
const BASE = { comet: { q: FIRES.comet, r: 0.46, h: 1.9 }, lantern: { q: FIRES.lean, r: 0.46, h: 1.8 } };
const BALL = { comet: 0.38, lantern: 0.44 }; // the radius of the head as drawn
function ball({ style = 'lantern', colour = FIRE }) {
  const q = BASE[style].q.ball, tint = (part) => ({ ...part, colours: part.colours.map((c) => (colour === FIRE ? c : shadeOf(c, FIRE, colour))) });
  return style === 'comet' ? { reach: 2, thrown: true, tongues: tint(q.tongues), puffs: tint(q.puffs) } : { reach: 2, thrown: true, cards: q.cards.map(tint), veils: tint(q.veils) };
}
export function recipe({ style = 'lantern', r = 0.46, h = 1.8, at, colour = FIRE, seat = 0, cone = 0 }) {
  const many = at?.length > 4, B = BASE[style], q = B.q, w = r / B.r, tall = h / B.h, long = tall / w, tint = (a) => a.map((c) => (colour === FIRE ? c : shadeOf(c, FIRE, colour))), out = { reach: Math.max(r * 2, h * 1.2) + Math.max(0, ...(at || []).map(([x, z]) => Math.hypot(x, z))), at: at?.map(([x, z, size = 1], i) => [x, z, size, i * 0.73]) };
  if (style === 'comet') { // a taller one gets more billows, not longer ones
    const n = Math.round(Math.min(22, Math.max(10, q.puffs.n * (at ? 0.6 : 1) * Math.max(0.6, long) ** 0.5)));
    out.tongues = { ...q.tongues, r: q.tongues.r * w, s: q.tongues.s * w, h: q.tongues.h * tall * (seat ? 0.84 : 1), foot: q.tongues.foot / Math.max(1, long), pull: 0.6 * w, seat, colours: tint(q.tongues.colours) };
    out.puffs = { ...q.puffs, n, rate: 14 * n / q.puffs.n, r: q.puffs.r * w, s: q.puffs.s * w * Math.max(1, long) ** 0.4, h: q.puffs.h * tall, pull: w, seat, cone, colours: tint(q.puffs.colours) };
  } else {
    const [c] = q.cards, v = q.veils;
    out.cards = [{ ...c, w: c.w * w, h: c.h * tall, near: 0.35 * w, stands: 1, fy: c.fy * Math.max(0.6, long), foot: c.foot / Math.max(1, long), colours: tint(c.colours) }];
    out.veils = { ...v, r: v.r * w, h: v.h * tall, foot: v.foot / Math.max(1, long), around: many ? 12 : at ? 16 : v.around, up: many ? 4 : at ? 5 : v.up, colours: tint(v.colours) };
  }
  return out;
}
const LIT = { kind: 'pool', s0: 1, s1: 1, vary: 0, alpha: 0.6, add: 0.1, colours: ['#ffc860', '#ff7a20'] };
export function addFire(m, { name = 'flame', p = [0, 0, 0], parent, glow, ...o } = {}) {
  const n = m.node(name, p, parent || m.root), style = o.style || 'lantern', size = o.thrown ? (o.r ?? 0.32) / BALL[style] : 1, g = makeBlaze(o.thrown ? ball(o) : recipe(o), { light: false }); g.name = 'fire'; n.userData.fire = style; n.userData.size = size; g.scale.setScalar(size); n.userData.seat = o.seat || 0; n.add(g);
  if (glow) { const l = makeBlaze({ reach: 2, bits: [{ ...LIT, colours: LIT.colours.map((c) => shadeOf(c, FIRE, o.colour || FIRE)) }] }, { light: false }); l.name = 'glow'; l.position.y = glow.y || 0; l.scale.set(glow.r, 1, glow.z || glow.r); n.add(l); }
  return n;
}
export function burn(n, t, across = 1, up = 1) { const g = n?.getObjectByName('fire'); if (!g) return; const k = n.userData.size ?? 1; g.scale.set(across * k, up * k, across * k); runBlaze(g, t);
  const glow = n.getObjectByName('glow'); if (glow) runBlaze(glow, t);
  const seat = n.userData.seat; if (seat) for (const c of g.children) if (c.material.uniforms?.seat) c.material.uniforms.seat.value = seat / up; } // the rim stays where it is while the flame grows
