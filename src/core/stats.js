// Lad's stats and skills: what they are called, what a point does, what a skill costs and gives. The maker sets them in Level Settings (Hero),
// for the whole game in the Title Designer, and as an exception in a level or area (game/forPlay.js). Neither needs levels, XP or RPG.
//   settings.stats  = { on, list: [{ id, label, icon, color, start, top, gives: [{ id, value, per }] }] }      gives: an effect (play/effects.js) for every `per` points
//   settings.skills = { on, list: [{ id, label, price: { of, n }, after, gives: [{ id, value }] }] }       price of: 'points', 'coins', 'gift' (only given). after: the skill it needs
// Absent: there as soon as a piece or a rule of the level uses them. { on: false } is never. Without a list: the usual six, the usual twelve.
// What Lad has of them is kept by play/growth.js, for each character by itself. An effect 'stat:<id>' raises a stat while it lasts.
import { oldRpg } from './oldRpg.js';
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), G = (id, value, per) => (per > 1 ? { id, value, per } : { id, value });
export const MOST_POINTS = 99;
export const SIX = [
  { id: 'might', label: 'Might', icon: 'fist', color: '#ff6a4d', gives: [G('melee', 4), G('stomps', 3)] }, { id: 'aim', label: 'Aim', icon: 'target', color: '#ffb02e', gives: [G('ranged', 4), G('crit', 1, 2)] },
  { id: 'spark', label: 'Spark', icon: 'star', color: '#9b6bff', gives: [G('spells', 4), G('mana', 3)] }, { id: 'grit', label: 'Grit', icon: 'shield', color: '#4caf6a', gives: [G('hearts', 1, 5), G('harm', -2)] },
  { id: 'zip', label: 'Zip', icon: 'bolt', color: '#2ec4e6', gives: [G('dodge', 1), G('cooldown', -2)] }, { id: 'luck', label: 'Luck', icon: 'clover', color: '#ff7ab8', gives: [G('rareDrops', 5), G('coins', 2)] },
];
const P = (n) => ({ of: 'points', n });
export const TWELVE = [ // three rows of four; the last of a row needs the one before it
  { id: 'pompom_bounce', label: 'Pom-pom Bounce', price: P(1), gives: [G('stomps', 20)] }, { id: 'bop_ring', label: 'Bop Ring', price: P(1), after: 'pompom_bounce', gives: [G('wave', 2.5)] }, { id: 'quick_feet', label: 'Quick Feet', price: P(1), gives: [G('dodge', 5), G('magnet', 3)] }, { id: 'bop_chain', label: 'Bop Chain', price: P(2), after: 'bop_ring', gives: [G('wave', 2), G('stomps', 30)] },
  { id: 'scrappy', label: 'Scrappy', price: P(1), gives: [G('melee', 10)] }, { id: 'lucky_punch', label: 'Lucky Punch', price: P(1), after: 'scrappy', gives: [G('crit', 8)] }, { id: 'second_breath', label: 'Second Breath', price: P(1), gives: [G('spoils', 20)] }, { id: 'never_give_up', label: 'Never Give Up', price: P(2), after: 'second_breath', gives: [G('revive', true)] },
  { id: 'pocket_change', label: 'Pocket Change', price: P(1), gives: [G('coins', 10)] }, { id: 'fast_learner', label: 'Fast Learner', price: P(1), gives: [G('xp', 10)] }, { id: 'good_company', label: 'Good Company', price: P(1), gives: [G('friends', 20)] }, { id: 'jack_of_all', label: 'Jack of All', price: P(2), after: 'pocket_change', gives: [G('damage', 10), G('harm', -10), G('hearts', 1)] },
];
export const PRICES = [['points', 'skill points'], ['coins', 'coins'], ['gift', 'Only given']];
export const STAT_ICONS = ['fist', 'target', 'star', 'shield', 'bolt', 'clover', 'coin', 'book', 'boots', 'sword', 'potion', 'people', 'chat', 'hammer', 'fish', 'tree', 'bell', 'trophy', 'key', 'hourglass']; // drawn in ui/itemIcons.js
const COLORS = ['#ff6a4d', '#ffb02e', '#9b6bff', '#4caf6a', '#2ec4e6', '#ff7ab8'];
const whole = (v, d, lo, hi) => { const n = Math.round(+v); return v != null && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const name = (v, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 24) : d), ID = /^[a-z0-9_]{1,32}$/;
export const cleanGives = (l, per = false) => (Array.isArray(l) ? l : []).filter((g) => isObj(g) && typeof g.id === 'string' && /^[\w:-]{1,60}$/.test(g.id)).slice(0, 8).map((g) => {
  const v = g.value === true || g.id.startsWith('move:') ? true : Number.isFinite(+g.value) ? +g.value : 1; return per && whole(g.per, 1, 1, MOST_POINTS) > 1 ? { id: g.id, value: v, per: whole(g.per, 1, 1, MOST_POINTS) } : { id: g.id, value: v }; });
const once = (list) => { const seen = new Set(); return list.filter((x) => x && !seen.has(x.id) && seen.add(x.id)); };
const stat = (s, i) => (isObj(s) && ID.test(s.id || '') ? { id: s.id, label: name(s.label, s.id), icon: STAT_ICONS.includes(s.icon) ? s.icon : STAT_ICONS[i % STAT_ICONS.length], color: /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : COLORS[i % 6], start: whole(s.start, 0, 0, MOST_POINTS), top: whole(s.top, 20, 1, MOST_POINTS), gives: cleanGives(s.gives, true).filter((g) => !g.id.startsWith('stat:')) } : null); // a stat that raised a stat could go round in a circle
const skill = (s) => (isObj(s) && ID.test(s.id || '') ? { id: s.id, label: name(s.label, s.id), price: { of: PRICES.some(([k]) => k === s.price?.of) ? s.price.of : 'points', n: whole(s.price?.n, 1, 0, 9999) }, ...(ID.test(s.after || '') && s.after !== s.id ? { after: s.after } : {}), gives: cleanGives(s.gives) } : null);
// -> { on: true / false / undefined (when something here uses them), list }
const read = (v, usual, one, most) => { v = isObj(v) ? v : {}; return { on: typeof v.on === 'boolean' ? v.on : undefined, own: Array.isArray(v.list), list: once((Array.isArray(v.list) ? v.list : usual).map(one)).slice(0, most) }; };
export const statsOf = (settings) => read(settings?.stats, SIX, stat, 12), skillsOf = (settings) => read(settings?.skills, TWELVE, skill, 40);
const tidy = (r) => (r.on === undefined ? undefined : r.on ? { on: true, ...(r.own ? { list: r.list } : {}) } : { on: false });
export const cleanStats = (v) => tidy(statsOf({ stats: v })), cleanSkills = (v) => tidy(skillsOf({ skills: v }));
export const newId = (label, list) => { const b = String(label || 'new').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 26) || 'new'; let id = b; for (let i = 2; list.some((x) => x.id === id); i++) id = b + '_' + i; return id; };

export const GATES = ['level_gate', 'rpg_level_gate']; // the Level Gate, and the one from the legacy library
// what in this level uses stats, or skills, in words, or false
const all = (level, re) => re.test(JSON.stringify([level?.ext?.rules || 0, level?.ext?.dialogues || 0, level?.settings?.levels?.gives || 0, level?.settings?.wardrobe || 0, level?.settings?.weapons || 0]));
const piece = (level, f) => (level?.parts || []).some((p) => f(p?.type, p?.props || {}));
export const asksForStats = (level) => (piece(level, (t, p) => GATES.includes(t) && p.need === 'stat') && 'a Level Gate asks for a stat') || (piece(level, (t, p) => t === 'rpg_stat_shrine' && ['point', 'blessing'].includes(p.mode ?? 'point')) && 'a Stat Shrine is here') || (all(level, /"(stat:\w+|points:stat)"/) && 'something here gives or asks for a stat') || oldRpg(level);
export const asksForSkills = (level) => (piece(level, (t, p) => t === 'rpg_stat_shrine' && p.mode === 'skill') && 'a Stat Shrine gives a skill point') || (all(level, /"(skill:\w+|points:skill|teachSkill|skillLearned)"/) && 'something here gives or asks for a skill') || oldRpg(level);
const here = (on, why) => (on === false ? false : on ? 'you turned it on' : why());
export const statsHere = (level) => here(statsOf(level?.settings).on, () => asksForStats(level)), skillsHere = (level) => here(skillsOf(level?.settings).on, () => asksForSkills(level));

// what a stat of so many points does, as effects
export const statGives = (s, points) => s.gives.map((g) => ({ id: g.id, value: g.value === true ? points >= (g.per || 1) : g.value * Math.floor(points / (g.per || 1)) })).filter((e) => e.value || e.id.startsWith('move:'));
