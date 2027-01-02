// A bonus of one single weapon or garment, beside what every one of its kind does (settings.weapons.kinds, settings.wardrobe.clothes).
//   bonus = { name?, gives: [{ id, value }], random: 0..3 }
// `gives` are effects (play/effects.js); `random` more are drawn from RANDOM when Lad gets it. It is kept in props.$bonus of a placed piece,
// and in `bonus` of a line of a loot table that is no piece. There are no quality grades: a better cap is a line of its own, with its own chance.
import { cleanGives } from '../../core/stats.js';

export const MOST_RANDOM = 3;
// [effect, from, to, step, what a thing with it is called, the part it needs]
export const RANDOM = [
  ['hearts', 1, 1, 1, 'Hearty'], ['speed', 5, 15, 5, 'Quick'], ['jump', 5, 20, 5, 'Springy'], ['melee', 5, 20, 5, 'Mighty'], ['ranged', 5, 20, 5, 'Steady'], ['stomps', 10, 30, 5, 'Stomping'], ['crit', 3, 10, 1, 'Keen'], ['harm', -15, -5, 5, 'Sturdy'], ['dodge', 3, 8, 1, 'Nimble'],
  ['coins', 10, 30, 5, 'Greedy'], ['magnet', 2, 5, 1, 'Magnetic'], ['rareDrops', 20, 50, 10, 'Lucky'], ['spoils', 5, 20, 5, 'Vampire'], ['safe', 20, 50, 10, 'Guarded'], ['spells', 5, 20, 5, 'Arcane', 'spells'], ['mana', 10, 40, 10, 'Dreamy', 'spells'], ['xp', 10, 25, 5, 'Studious', 'levels'],
];
export function cleanBonus(b) {
  if (!b || typeof b !== 'object') return null; const gives = cleanGives(b.gives), random = Math.min(MOST_RANDOM, Math.max(0, Math.round(+b.random || 0))), name = typeof b.name === 'string' ? b.name.trim().slice(0, 32) : '';
  return gives.length || random || name ? { ...(name && { name }), gives, random } : null;
}
export const bonusOf = (e) => cleanBonus(e?.bonus || e?.props?.$bonus);
// the bonus he really gets: `random` ones drawn, none twice. W: the parts in use, { stats: [records], levels, spells }
export function rollBonus(b, label, rng = Math.random, W = {}) {
  b = cleanBonus(b); if (!b) return null; const gives = b.gives.map((g) => ({ ...g })), extra = [];
  const pool = [...RANDOM.filter((r) => !r[5] || W[r[5]]), ...(W.stats || []).map((s) => ['stat:' + s.id, 1, 3, 1, s.label])].filter((r) => !gives.some((g) => g.id === r[0]));
  for (let i = 0; i < b.random && pool.length; i++) { const [id, lo, hi, step, word] = pool.splice(Math.floor(rng() * pool.length), 1)[0]; gives.push({ id, value: lo + Math.floor(rng() * ((hi - lo) / step + 1)) * step }); extra.push(word); }
  return { name: b.name || [extra[0], label].filter(Boolean).join(' '), gives };
}
