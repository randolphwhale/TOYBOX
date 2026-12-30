// A kart's seven stats, 1 to 10, 5 being ordinary, and what each does to the new driving. Nothing else tells two karts apart but
// small perks (traits). Handling holds what used to be grip as well, and works in a drift too, so that it matters to someone who
// drifts round every corner.
import { clamp } from '../../../core/math.js';
export const STATS = [
  ['speed', 'Speed', 'A higher top speed'],
  ['accel', 'Acceleration', 'Gets to top speed sooner'],
  ['handling', 'Handling', 'Turns more sharply, in a drift too'],
  ['offroad', 'Off-road', 'Grass, sand, mud and ice slow it less and make it slide less'],
  ['weight', 'Weight', 'Shoves other karts aside; ramps send it less high'],
  ['turbo', 'Turbo', 'More boost from drifting'],
  ['arsenal', 'Arsenal', 'Stronger items'],
];
const at = (v) => clamp(Number.isFinite(v) ? v : 5, 1, 10);
// st: what kartStats gives. The older bodies and wheels know grip and an off-road perk instead of the seven
export function sevenOf(st = {}) {
  const old = st.offroad === undefined, soft = st.traits?.offroad ?? 1;
  return { speed: at(st.speed), accel: at(st.accel), handling: at(old ? Math.round(st.handling + ((st.grip ?? 5) - 5) / 2) : st.handling),
    offroad: at(old ? 5 + (soft < 0.4 ? 5 : soft < 0.8 ? 3 : 0) : st.offroad), weight: at(st.weight), turbo: at(st.turbo), arsenal: at(st.arsenal) };
}
export function driveNumbers(seven, baseTop) {
  const p = {}; for (const k in seven) p[k] = seven[k] - 5;
  return {
    top: baseTop * (1 + 0.03 * p.speed),
    pull: 1.15 ** p.accel,
    hand: 1 + 0.06 * p.handling, grip: 1 + 0.06 * p.handling, // the nose, and how soon the kart follows it
    rough: 1 - (p.offroad > 0 ? 0.13 : 0.08) * p.offroad,     // share of a ground's slowing and slipping that it feels
    weight: seven.weight, loft: 1 - 0.03 * p.weight, fall: 1 + 0.012 * p.weight, // shoving; how much of a ramp's throw it takes; how fast it comes down
    turbo: 1 + 0.1 * p.turbo, kick: 1 + 0.03 * p.turbo, charge: 1 + 0.04 * p.turbo, // a drift boost's length and strength, and how soon sparks come
    arsenal: 1 + 0.08 * p.arsenal, // for items, once they are made anew
  };
}
