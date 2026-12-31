// Lad's XP and levels: what gives XP, how much a level needs, and what a level gives him. The maker sets it in Level Settings (Hero), for the
// whole game in the Title Designer (game.options.levels), and as an exception in a level or area (game/forPlay.js). It needs no RPG and no stats.
//   settings.levels = { on, top, first, more, share, from: { enemy, coin, star, goal }, gives: [{ id, value, every } | { id, value, at }] }
//     first / more   XP for level 2, and how much more each level after that needs
//     from           XP for beating an enemy as made (its own XP bar multiplies it, systems/enemyLevels.js), for a coin, a star, a finished goal
//     share          who gets the XP where there is a party (play/crew.js): 'one' = the one played, 'all' = everyone
//     gives          an effect (play/effects.js), 'move:<name>', or points to spend: 'points:stat', 'points:skill' (core/stats.js). every: at each so many levels. at: once, at that level
// Absent: he has levels as soon as a piece or a rule of the level asks for one or gives XP. { on: false } is never.
import { oldRpg } from './oldRpg.js';
import { GATES, skillsHere, statsHere } from './stats.js';

export const LEVELS = { top: 10, first: 50, more: 25, from: { enemy: 8, coin: 0, star: 0, goal: 0 }, gives: [{ id: 'hearts', value: 1, every: 1 }] };
export const XP_FROM = [['enemy', 'Beating an enemy'], ['coin', 'A coin'], ['star', 'A star'], ['goal', 'A finished goal']];
export const HIGHEST = 99;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v, d, lo, hi) => { const n = Math.round(+v); return v != null && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const give = (g) => {
  if (!isObj(g) || typeof g.id !== 'string' || !/^[\w:-]{1,60}$/.test(g.id)) return null;
  const when = g.at != null ? { at: whole(g.at, 2, 2, HIGHEST) } : { every: whole(g.every, 1, 1, HIGHEST) };
  return g.id.startsWith('move:') ? { id: g.id, at: when.at ?? 2 } : { id: g.id, value: Number.isFinite(+g.value) ? +g.value : 1, ...when };
};
// what a level gives where the maker has not said: a heart, and points for the stats and skills that are used there
const usual = (level) => [...LEVELS.gives, ...(level && statsHere(level) ? [{ id: 'points:stat', value: 2, every: 1 }] : []), ...(level && skillsHere(level) ? [{ id: 'points:skill', value: 1, every: 1 }] : [])];
// what is in force -> { on, top, first, more, from, gives }. on: true / false / undefined (when something here asks for it)
export function levelsOf(settings, level = null) {
  const l = isObj(settings?.levels) ? settings.levels : {};
  return { on: typeof l.on === 'boolean' ? l.on : undefined, top: whole(l.top, LEVELS.top, 2, HIGHEST), first: whole(l.first, LEVELS.first, 1, 99999), more: whole(l.more, LEVELS.more, 0, 99999),
    share: l.share === 'all' ? 'all' : 'one', from: Object.fromEntries(XP_FROM.map(([k]) => [k, whole(l.from?.[k], LEVELS.from[k], 0, 9999)])), gives: Array.isArray(l.gives) ? l.gives.map(give).filter(Boolean).slice(0, 40) : usual(level && { ...level, settings }).map((g) => ({ ...g })) };
}
export const cleanLevels = (l) => { if (!isObj(l)) return undefined; const { on, ...rest } = levelsOf({ levels: l }); return on === undefined ? undefined : on ? { on, ...rest } : { on: false }; };
// XP from level n to the next one
export const xpFor = (L, n) => Math.max(1, L.first + L.more * (n - 1));
// how often a line of `gives` has come by level n: every 2 levels = at 3, 5, 7...
export const timesBy = (g, n) => (g.at != null ? (n >= g.at ? 1 : 0) : Math.floor((n - 1) / g.every));
// everything he has at level n, as effects. A move he gets later is not his before then
export function givenBy(L, n) {
  const out = new Map(); for (const g of L.gives) { const k = timesBy(g, n); if (g.id.startsWith('move:')) { if (!out.get(g.id)) out.set(g.id, k > 0); } else if (k) out.set(g.id, (out.get(g.id) || 0) + g.value * k); }
  return [...out].map(([id, value]) => ({ id, value }));
}
// does anything in this level ask for a level or give XP? -> why, in words, or false
export function asksForLevels(level) {
  for (const p of level?.parts || []) if (GATES.includes(p?.type) && (p.props?.need ?? 'level') === 'level') return 'a Level Gate'; else if (p?.type === 'party_member' && +p.props?.level > 1) return 'a Party Member joins at a level of their own'; else if (p?.type === 'rpg_companion_recruit' && p.props?.minLevel > 1) return 'a Companion asks for a level';
  const text = JSON.stringify(level?.ext?.rules || ''); if (/"do":"giveXp"/.test(text)) return 'a rule gives XP'; if (/"on":"levelReached"|"stat":"(level|xp)"/.test(text)) return 'a rule asks for his level'; if (/"do":"rpgXp"/.test(JSON.stringify(level?.ext?.dialogues || ''))) return 'a conversation gives XP';
  return oldRpg(level);
}
export const levelsHere = (level) => { const on = levelsOf(level?.settings).on; return on === false ? false : on ? 'you turned it on' : asksForLevels(level); };
