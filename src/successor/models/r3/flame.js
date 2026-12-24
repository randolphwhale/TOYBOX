import { Model } from '../worldkit.js';
import { addFire, burn, FIRE } from './_hazards_fire.js';
// The flame by itself: the baseline for all fire in the game. Everything else here is the same flame with other numbers, to show how far it stretches.
const BLUE = ['#5040f0', '#3fb4ff', '#eafcff'];
const LOOKS = {
  plain: { fires: [{}] },
  low: { fires: [{ r: 0.45, h: 0.95, flat: 0.7, beat: 0.09 }] },
  tall: { fires: [{ r: 0.6, h: 3.5, waves: 2.5, flat: 0.45, foot: 0.1, beat: 0.05, swell: 0.07, sway: 0.3 }] },
  small: { fires: [{ r: 0.12, h: 0.42, drops: 1, flat: 0.3, foot: 0.28 }] },
  ball: { fires: [{ p: [0, 0.9, 0.35], r: 0.34, h: 1.65, flat: 0, foot: 0.27, drops: 2, rise: 8, lie: true }] },
  blue: { fires: [{ colours: BLUE }] },
};
export default {
  id: 'flame', label: 'Flame', family: 'Hazards', size: [0.8, 1.6, 0.8],
  build(o = {}) {
    const m = new Model(); LOOKS[o.look || 'plain'].fires.forEach(({ lie, p = [0, 0.02, 0], ...q }, i) => { const n = addFire(m, { name: 'fire' + i, p, ...q, colours: q.colours || [o.palette?.fire || FIRE[0], FIRE[1], FIRE[2]] }); if (lie) n.rotation.x = -Math.PI / 2; });
    return m.done({ ao: 0 });
  },
  animate(g, t) { burn(g.getObjectByName('fire0'), t); },
  variants: [
    { label: 'The flame', opts: {} }, { label: 'Low and wide, for a brazier', opts: { look: 'low' } }, { label: 'Tall, for a jet', opts: { look: 'tall' } }, { label: 'Small, for a torch', opts: { look: 'small' } },
    { label: 'Flying, for a fireball', opts: { look: 'ball' } }, { label: 'Another colour', opts: { look: 'blue' } },
  ],
  hitbox: (o = {}) => { const f = { r: 0.36, h: 1.5, ...LOOKS[o.look || 'plain'].fires[0] }; return f.lie ? [{ type: 'sphere', size: [f.r], pos: [0, 0.9, 0], sensor: true, hurts: true, note: 'the round head' }] : [{ type: 'cylinder', size: [f.r * 0.8, f.h * 0.8], pos: [0, 0, 0], sensor: true, hurts: true, note: 'a little smaller than the flame, so its tip never hurts' }]; },
  palette: [{ key: 'fire', label: 'Fire', design: FIRE[0], shades: [FIRE[1], FIRE[2]] }],
  blurb: 'One flame by itself, as the baseline for all fire. It is a plain cone like the old one, in three solid colours that get brighter towards the middle. Soft swells rise through it and small drops leave the tip. The other versions are the same flame with other numbers.',
};
