// Goals: what a player can be asked to do. One set of kinds for level goals, gates, rules and the steps of a quest (w, 21 and 29 December 2026).
//   a goal   { type, tag, count, time, label, ... }   the fields of each kind: OBJECTIVE_TYPES. It is counted by systems/objectives.js
//   settings.goals   { <id>: a goal with a name }     made once, for a game or a level; anything can then name it: { goal: '<id>', ... }
//     A reference may add: earlier (what he did before counts), survives ('yes' | 'no': its progress when he dies; none: "When the hero dies"),
//     once (what it gives, the first time only), and all that belongs to a level goal: optional, activate, rewards
//   settings.quests  { <id>: { name, giver, summary, offer, busy, thanks, steps: [goals or references], rewards, needs, during, start, repeat } }
//     start: '' he talks to the giver | 'level' at once | 'rule' only a rule or a talk starts it     needs: a quest that must be done first
//   rewards  { xp, sparks (coins), skill, stat, flag, channel, table: a loot table by name, gives: [lines of a loot table, all of them] }
// Quests of the older RPG kit (ext.rpg.quests, story.quests) are read into the same shape by asQuest(). Played by play/quests.js.
import { itemInfo } from '../systems/items/items.js';

export const OBJECTIVE_TYPES = [
  { type: 'reach_goal', label: 'Reach the goal', icon: 'star', blurb: 'Touch the goal star.', fields: [] },
  { type: 'collect', label: 'Collect', icon: 'coin', blurb: 'Pick up a number of things.', fields: [
    { key: 'tag', label: 'What', kind: 'select', options: [['coin', 'Coins'], ['star', 'Stars'], ['key', 'Keys'], ['token', 'Toy tokens'], ['mana', 'Mana potions'], ['wisp', 'Soul wisps']], default: 'coin', allowCustom: true },
    { key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 999, step: 1, default: 10 }] },
  { type: 'defeat', label: 'Defeat enemies', icon: 'enemies', blurb: 'Beat enemies (optionally of one kind).', fields: [
    { key: 'tag', label: 'Enemy kind (blank = any)', kind: 'text', placeholder: 'e.g. walker or boss', default: '' },
    { key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 999, step: 1, default: 0 },
    { key: 'with', label: 'Using', kind: 'select', options: [['', 'Anything'], ['melee', 'Fists and hand weapons'], ['ranged', 'Shots'], ['spell', 'Spells'], ['move', 'Stomps and other moves']], default: '' }] },
  { type: 'score', label: 'Score goals', icon: 'sports', blurb: 'Get balls into goals, hoops or targets.', fields: [
    { key: 'tag', label: 'Goal tag (blank = any)', kind: 'text', placeholder: 'e.g. hoop', default: '' },
    { key: 'count', label: 'Goals to score', kind: 'number', min: 1, max: 99, step: 1, default: 3 }] },
  { type: 'pins', label: 'Knock down pins', icon: 'sports', blurb: 'Topple bowling pins.', fields: [
    { key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 99, step: 1, default: 0 }] },
  { type: 'race', label: 'Race', icon: 'clock', blurb: 'Fly or run through the numbered rings in order, then cross the finish.', fields: [
    { key: 'time', label: 'Time limit (s, 0 = none)', kind: 'number', min: 0, max: 900, step: 5, default: 0 }] },
  { type: 'survive', label: 'Survive', icon: 'heart', blurb: 'Stay alive for a while (dying sets the clock back).', fields: [
    { key: 'time', label: 'Seconds', kind: 'number', min: 5, max: 900, step: 5, default: 60 }] },
  { type: 'deliver', label: 'Deliver', icon: 'items', blurb: 'Carry things onto a delivery pad, or to a townsfolk (set "To").', fields: [
    { key: 'tag', label: 'Item tag (blank = any)', kind: 'text', placeholder: 'e.g. crate', default: '' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 99, step: 1, default: 3 },
    { key: 'to', label: 'To townsfolk (tag, blank = pad)', kind: 'text', placeholder: 'e.g. baker', default: '' }] },
  // W3-07 quest objectives (townsfolk: systems/npc.js)
  { type: 'talk', label: 'Talk to someone', icon: 'items', blurb: 'Talk to someone, by name.', fields: [
    { key: 'tag', label: 'Who', kind: 'text', placeholder: 'e.g. Baker', default: '', names: 'who' },
    { key: 'says', label: 'What they say (optional)', kind: 'text', placeholder: 'their usual lines', default: '' }] },
  { type: 'fetch', label: 'Bring things to someone', icon: 'coin', blurb: 'Bring someone things: from the bag, or picked up on the way.', fields: [
    { key: 'tag', label: 'What', kind: 'item', placeholder: 'e.g. flower', default: 'flower' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 99, step: 1, default: 3 },
    { key: 'to', label: 'Bring to', kind: 'text', placeholder: 'e.g. Gardener', default: '', names: 'who' },
    { key: 'keep', label: 'Afterwards', kind: 'select', options: [['', 'They keep them'], ['no', 'They stay in the bag']], default: '' },
    { key: 'says', label: 'What they say (optional)', kind: 'text', placeholder: 'their usual lines', default: '' }] },
  { type: 'escort', label: 'Escort', icon: 'flag', blurb: 'Lead someone to a place. With no place: to a quest flag with the same tag.', fields: [
    { key: 'tag', label: 'Who', kind: 'text', placeholder: 'e.g. Lost Kid', default: '', names: 'who' },
    { key: 'to', label: 'Where to', kind: 'text', placeholder: 'e.g. Old Mill', default: '', names: 'place' }] },
  { type: 'photo', label: 'Take a photo', icon: 'target', blurb: 'Snap something with the Snap Camera (aim + attack).', fields: [
    { key: 'tag', label: 'Subject (tag or type)', kind: 'text', placeholder: 'e.g. npc or realm_gobbin', default: '' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 20, step: 1, default: 1 }] },
  // V2-09 story steps
  { type: 'reach', label: 'Go somewhere', icon: 'flag', blurb: 'Reach a named place: a trigger zone, a named part or a group.', fields: [
    { key: 'tag', label: 'Where (zone or part name)', kind: 'text', placeholder: 'e.g. Old Mill', default: '', names: 'place' },
    { key: 'radius', label: 'How near (m, 0 = close by)', kind: 'number', min: 0, max: 50, step: 1, default: 0 },
    { key: 'time', label: 'Time limit (s, 0 = none)', kind: 'number', min: 0, max: 900, step: 5, default: 0 },
    { key: 'during', label: 'Only during (optional)', kind: 'text', placeholder: 'e.g. dusk, winter or rain', default: '' }] },
  { type: 'flag', label: 'Make something happen', icon: 'logic', blurb: 'Done when a game flag is set (by a talk choice or a rule).', fields: [
    { key: 'tag', label: 'Flag name', kind: 'text', placeholder: 'e.g. helped Mossby', default: '' }] },
  { type: 'counter', label: 'Raise a counter', icon: 'logic', blurb: 'Done when a rule counter reaches a number.', fields: [
    { key: 'tag', label: 'Counter name', kind: 'text', placeholder: 'e.g. lanterns', default: '' },
    { key: 'count', label: 'Reach', kind: 'number', min: 1, max: 9999, step: 1, default: 3 }] },
  { type: 'have', label: 'Have an item', icon: 'items', blurb: 'Done while the hero holds enough of an item (coins, keys, rule items).', fields: [
    { key: 'tag', label: 'Item', kind: 'item', placeholder: 'e.g. acorn or coin', default: 'coin' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 999, step: 1, default: 1 }] },
  { type: 'watch', label: 'See a cutscene', icon: 'camera', blurb: 'Done when a cutscene has played to the end (or been skipped).', fields: [
    { key: 'tag', label: 'Cutscene name', kind: 'text', placeholder: 'e.g. Bridge opens', default: '' }] },
  { type: 'use', label: 'Use at a place', icon: 'magnet', blurb: 'Walk up to a place and use something there, or only press the button.', fields: [
    { key: 'tag', label: 'Where (place or part name)', kind: 'text', placeholder: 'e.g. Old Well', default: '', names: 'place' },
    { key: 'verb', label: 'Word on the button', kind: 'text', placeholder: 'Use', default: 'Use' },
    { key: 'item', label: 'Uses up (blank = nothing)', kind: 'item', default: '' }] },
  { type: 'make', label: 'Make something', icon: 'items', blurb: 'Craft something at a workbench, or build it.', fields: [
    { key: 'tag', label: 'What (blank = anything)', kind: 'text', placeholder: 'e.g. ladder', default: '' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 99, step: 1, default: 1 }] },
  { type: 'catch', label: 'Catch a creature', icon: 'heart', blurb: 'Catch or tame creatures.', fields: [
    { key: 'tag', label: 'Which (blank = any)', kind: 'text', placeholder: 'e.g. heximp', default: '' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 99, step: 1, default: 1 }] },
  { type: 'win', label: 'Win a contest', icon: 'star', blurb: 'Win races, creature battles, card duels, matches or party games.', fields: [
    { key: 'tag', label: 'Contest', kind: 'select', options: [['', 'Any contest'], ['race', 'A race'], ['battle', 'A creature battle'], ['duel', 'A card duel'], ['match', 'A sports match'], ['party', 'A party game']], default: '' },
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 20, step: 1, default: 1 }] },
  { type: 'level', label: 'Reach a level', icon: 'star', blurb: 'The hero has reached a level.', fields: [
    { key: 'count', label: 'Level', kind: 'number', min: 1, max: 99, step: 1, default: 3 }] },
  { type: 'stat', label: 'Raise a stat', icon: 'star', blurb: 'One of the hero\u2019s stats is high enough.', fields: [
    { key: 'tag', label: 'Stat', kind: 'stat', default: 'might' },
    { key: 'count', label: 'At least', kind: 'number', min: 1, max: 99, step: 1, default: 3 }] },
  { type: 'daytime', label: 'Wait for a time', icon: 'clock', blurb: 'Done when that time of day or weather comes.', fields: [
    { key: 'tag', label: 'When', kind: 'text', placeholder: 'e.g. night, dusk or rain', default: 'night' }] },
  { type: 'quest', label: 'Finish a quest', icon: 'flag', blurb: 'Done when that quest is finished.', fields: [
    { key: 'tag', label: 'Quest', kind: 'quest', default: '' }] },
  { type: 'party', label: 'Bring friends along', icon: 'heart', blurb: 'People who joined the hero: party members and companions.', fields: [
    { key: 'count', label: 'How many', kind: 'number', min: 1, max: 9, step: 1, default: 1 }] },
  { type: 'donate', label: 'Give to the museum', icon: 'items', blurb: 'Different finds given to a museum desk.', fields: [
    { key: 'tag', label: 'What (blank = any)', kind: 'text', placeholder: 'e.g. fossil', default: '' },
    { key: 'count', label: 'How many different ones', kind: 'number', min: 1, max: 99, step: 1, default: 1 }] },
  { type: 'decorate', label: 'Furnish a room', icon: 'items', blurb: 'Furniture put up in one room or plot.', fields: [
    { key: 'tag', label: 'What (blank = any)', kind: 'text', placeholder: 'e.g. chair', default: '' },
    { key: 'count', label: 'How many in one room', kind: 'number', min: 1, max: 99, step: 1, default: 3 }] },
];
const CH_OPTS = (none) => [['', none], ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((c) => [c, 'Channel ' + c])];
export const OBJECTIVE_COMMON_FIELDS = [{ key: 'label', label: 'Custom text (optional)', kind: 'text', placeholder: 'shown in the checklist', default: '' },
  { key: 'group', label: 'Quest name (groups it in the quest log)', kind: 'text', placeholder: 'e.g. The Lost Loaf', default: '' },
  { key: 'activate', label: 'Starts when', kind: 'select', options: [...CH_OPTS('At level start'), ['story', 'A talk or rule starts the quest']], default: '' },
  { key: 'seq', label: 'Quest steps', kind: 'select', options: [['', 'All at once'], ['yes', 'One after another']], default: '' },
  { key: 'reward', label: 'When done, switch on', kind: 'select', options: CH_OPTS('Nothing'), default: '' },
  { key: 'sparks', label: 'Coins reward', kind: 'number', min: 0, max: 999, step: 5, default: 0 },
  { key: 'optional', label: 'Side quest (not needed to win)', kind: 'select', options: [['', 'Needed to win'], ['yes', 'Optional side quest']], default: '' }];
export const OBJECTIVE_MODES = [{ id: 'all', label: 'Complete all goals' }, { id: 'any', label: 'Complete any one goal' }];
// Objective types that systems report but the editor's picker does not list (set from level data: showcases, presets).
// Without these createObjectives used to drop them silently, so e.g. a golf/bowling showcase fell back to "reach the star".
export const REPORTED_TYPES = {
  arcade: 'Score points in an arcade game', arcade_goal: 'Beat an arcade target score', bowling: 'Bowl', golf: 'Play mini golf',
  break: 'Break things', build: 'Build pieces', craft: 'Craft items', dice: 'Roll the dice', garage: 'Tune up a ride in the Garage',
  melody: 'Play a melody', party: 'Win the Party Cup', pins_strike: 'Bowl a strike', race_finish: 'Cross the finish line',
};
export const objectiveType = (type) => OBJECTIVE_TYPES.find((t) => t.type === type) || null;
export const knownType = (type) => !!objectiveType(type) || Object.prototype.hasOwnProperty.call(REPORTED_TYPES, type);
export const plural = (n, one, many = one + 's') => (n === 1 ? one : many);
const COLLECT_WORDS = { coin: 'coin', star: 'star', key: 'key', token: 'toy token', mana: 'mana potion', wisp: 'soul wisp' };
const fmtS = (t) => { t = Math.max(0, Math.round(t)); return t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : `${t}s`; };
export const nice = (t) => itemInfo(t)?.label || String(t).replace(/^(meadow|star|realm|tide|gulch|gloom|fern|volt|champ|npc)_/, '').replace(/_/g, ' ');
export function describeObjective(o) {
  if (!o) return '';
  if (o.label) return String(o.label);
  const c = o.count, tag = o.tag;
  switch (o.type) {
    case 'reach_goal': return 'Reach the goal star';
    case 'collect': { const w = COLLECT_WORDS[tag] || String(tag || 'thing').replace(/_/g, ' '); return `Collect ${c} ${plural(c, w)}`; }
    case 'defeat': return tag ? `Defeat ${c} ${String(tag).replace(/^[a-z]+_/, '').replace(/_/g, ' ')}${c === 1 ? '' : 's'}` : `Defeat ${c} ${plural(c, 'enemy', 'enemies')}`;
    case 'score': return `Score ${c} ${plural(c, 'goal')}`;
    case 'pins': return `Knock down ${c} ${plural(c, 'pin')}`;
    case 'race': return o.time > 0 ? `Finish the race in ${fmtS(o.time)}` : 'Finish the race';
    case 'survive': return `Survive ${fmtS(o.time || c)}`;
    case 'deliver': return `Deliver ${c} ${tag ? nice(tag) : 'item'}${c === 1 ? '' : 's'}${o.to ? ' to ' + nice(o.to) : ''}`;
    case 'talk': return tag ? `Talk to ${nice(tag)}` : 'Talk to someone';
    case 'fetch': return `Bring ${c} ${tag ? plural(c, nice(tag)) : plural(c, 'item')}${o.to ? ' to ' + nice(o.to) : ''}`;
    case 'escort': return `Lead ${tag ? nice(tag) : 'your friend'}${o.to ? ' to ' + nice(o.to) : ''}`;
    case 'photo': return `Photograph ${c > 1 ? c + ' ' : ''}${tag ? nice(tag) : 'something'}`;
    case 'reach': return (tag ? `Go to ${nice(tag)}` : 'Find the place') + (o.during ? ` (${o.during})` : '') + (o.time > 0 ? ` in ${fmtS(o.time)}` : '');
    case 'flag': return tag ? `Make it happen: ${tag}` : 'Make it happen';
    case 'counter': return tag ? `Get ${tag} to ${c}` : `Reach ${c}`;
    case 'have': { const w = COLLECT_WORDS[tag] || nice(tag || 'item'); return `Have ${c} ${plural(c, w)}`; }
    case 'use': return `${o.verb || 'Use'} ${o.item ? `the ${nice(o.item)} ` : ''}at ${nice(tag || 'the place')}`;
    case 'make': return `Make ${c} ${plural(c, nice(tag || 'thing'))}`;
    case 'catch': return `Catch ${c} ${plural(c, nice(tag || 'creature'))}`;
    case 'win': { const w = { race: 'race', battle: 'creature battle', duel: 'card duel', match: 'match', party: 'party game' }[tag] || 'contest'; return `Win ${c > 1 ? c : 'a'} ${plural(c, w)}`; }
    case 'level': return `Reach level ${c}`;
    case 'stat': return `Have ${nice(tag || 'might')} ${c}`.replace(/ (.)/, (x) => x.toUpperCase());
    case 'daytime': return `Wait for ${tag || 'night'}`;
    case 'quest': return `Finish ${o.questName || tag || 'the quest'}`;
    case 'party': return c > 1 ? `Have ${c} friends with you` : 'Have a friend with you';
    case 'donate': return `Give ${c} ${plural(c, nice(tag || 'find'))} to the museum`;
    case 'decorate': return `Put up ${c} ${tag ? plural(c, nice(tag)) : 'pieces of furniture'} in one room`;
    case 'choose': return tag || 'Make a choice';
    case 'watch': return tag ? `Watch "${tag}"` : 'Watch the scene';
    default: return REPORTED_TYPES[o.type] ? `${REPORTED_TYPES[o.type]}${c > 1 ? ` (${c})` : ''}` : `${o.type} ${c > 1 ? c : ''}`.trim();
  }
}

// ------------------------------------------------------------------ steps that only a quest has, and the shapes above
// A choice: tag = the question, options: [{ label, goto: the id of a step, or '' for the next one, flag }]
export const CHOOSE = { type: 'choose', label: 'Make a choice', icon: 'logic', blurb: 'The player picks an answer, which can lead on to another step.', fields: [
  { key: 'tag', label: 'Question', kind: 'text', placeholder: 'What will you do?', default: 'What will you do?' }, { key: 'options', label: 'Answers', kind: 'options', default: [{ label: 'Help them', goto: '' }, { label: 'Walk away', goto: '' }] }] };
export const STEP_KINDS = [...OBJECTIVE_TYPES.filter((t) => t.type !== 'reach_goal' && t.type !== 'race'), CHOOSE];
export const kindOf = (type) => (type === 'choose' ? CHOOSE : objectiveType(type));
export function newGoal(type) { const g = { type }; for (const f of kindOf(type)?.fields || []) if (f.default !== undefined && f.default !== '') g[f.key] = structuredClone(f.default); return g; }
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), ID = /^[\w-]{1,60}$/, text = (v, n = 200) => (typeof v === 'string' ? v.trim().slice(0, n) : ''), whole = (v, hi = 9999) => Math.min(hi, Math.max(0, Math.round(+v || 0)));
export const mergeGoals = (...layers) => { const out = {}; for (const l of layers) if (isObj(l)) Object.assign(out, l); for (const k in out) if (!out[k]) delete out[k]; return out; };
const only = (o) => { for (const k in o) if (o[k] === '' || o[k] == null || o[k] === 0 || o[k] === false || (Array.isArray(o[k]) && !o[k].length)) delete o[k]; return o; };
export const cleanRewards = (r) => (isObj(r) ? only({ xp: whole(r.xp, 1e6), sparks: whole(r.sparks, 1e5), skill: whole(r.skill, 99), stat: whole(r.stat, 99), flag: text(r.flag, 60), channel: text(r.channel, 20), table: text(r.table, 60), gives: (Array.isArray(r.gives) ? r.gives : []).filter((e) => isObj(e) && (e.give || e.piece)).slice(0, 12) }) : {});
const cleanStep = (s, i) => (isObj(s) && (ID.test(s.goal || '') || kindOf(s.type)) ? { ...s, id: ID.test(s.id || '') ? s.id : 's' + (i + 1) } : null);
export function cleanGoal(g) { if (!isObj(g) || !objectiveType(g.type)) return null; const { goal, ...rest } = g; return { ...rest, name: text(g.name, 40) }; }
export function cleanQuest(q) {
  if (!isObj(q)) return null; const steps = (Array.isArray(q.steps) ? q.steps : []).map(cleanStep).filter(Boolean).slice(0, 40), rewards = cleanRewards(q.rewards), used = new Set();
  for (const s of steps) { while (used.has(s.id)) s.id += 'b'; used.add(s.id); }
  return { name: text(q.name, 60) || 'Quest', steps, ...only({ giver: text(q.giver, 60), summary: text(q.summary, 400), offer: text(q.offer, 400), busy: text(q.busy, 400), thanks: text(q.thanks, 400), needs: text(q.needs, 60), during: text(q.during, 80), start: ['level', 'rule'].includes(q.start) ? q.start : '', repeat: !!q.repeat }), ...(Object.keys(rewards).length ? { rewards } : {}) };
}
const cleanAll = (all, clean, most) => { const out = {}; if (isObj(all)) for (const [id, v] of Object.entries(all).slice(0, most)) if (ID.test(id)) { const c = v === null ? null : clean(v); if (c || v === null) out[id] = c; } return Object.keys(out).length ? out : null; };
export const cleanGoals = (all) => cleanAll(all, cleanGoal, 200), cleanQuests = (all) => cleanAll(all, cleanQuest, 200);
// the goal behind a reference, with what the reference says itself; null when there is none any more
export function goalOf(ref, goals) { if (!ref?.goal) return ref || null; const g = goals?.[ref.goal]; if (!g) return null; const { name, ...rest } = g; return { ...rest, ...ref, label: ref.label || g.label || name || '' }; }

// ---- quests of the older RPG kit
const STEP = { // its 17 kinds of step -> ours
  talk: (s) => ({ type: 'talk', tag: s.who }), visit: (s) => ({ type: 'reach', tag: s.where, radius: +s.radius || 4, during: s.during }), goto: (s) => ({ type: 'reach', tag: s.where, radius: +s.radius || 4, time: +s.time || 0 }),
  donate: (s) => ({ type: 'donate', tag: s.what, count: +s.n || 1 }), decorate: (s) => ({ type: 'decorate', tag: s.what, count: +s.n || 1 }),
  collect: (s) => ({ type: ['coin', 'star', 'key'].includes(s.item) ? 'collect' : 'have', tag: s.item, count: +s.n || 1 }), defeat: (s) => ({ type: 'defeat', tag: s.enemy, count: +s.n || 1, with: s.with }),
  bring: (s) => ({ type: 'fetch', tag: s.item, count: +s.n || 1, to: s.who, keep: s.keep === false ? 'no' : '' }), escort: (s) => ({ type: 'escort', tag: s.who, to: s.where }), useAt: (s) => ({ type: 'use', tag: s.where, item: s.item, verb: s.verb }),
  make: (s) => ({ type: 'make', tag: s.item, count: +s.n || 1 }), catch: (s) => ({ type: 'catch', tag: s.what, count: +s.n || 1 }), win: (s) => ({ type: 'win', tag: s.contest === 'any' ? '' : s.contest, count: +s.n || 1 }), photo: (s) => ({ type: 'photo', tag: s.subject, count: +s.n || 1 }),
  survive: (s) => ({ type: 'survive', time: +s.time || 30 }), choice: (s) => ({ type: 'choose', tag: s.prompt, options: (s.options || []).map((o) => ({ label: o.label, goto: o.goto, ...([].concat(o.set || [])[0]?.flag ? { flag: [].concat(o.set)[0].flag } : {}) })) }),
  waitFor: (s) => ({ level: { type: 'level', count: +s.value || 1 }, flag: { type: 'flag', tag: s.name }, var: { type: 'counter', tag: s.name, count: +s.value || 1 }, time: { type: 'daytime', tag: String(s.value || 'night') }, quest: { type: 'quest', tag: s.name }, party: { type: 'party', count: +s.value || 1 } })[s.cond || 'level'],
};
export function asQuest(q) {
  if (!isObj(q)) return null; const r = isObj(q.rewards) ? q.rewards : {}, line = (give, n) => ({ give, w: 1, ...(n > 1 ? { n: [n, n] } : {}) });
  const steps = (Array.isArray(q.steps) ? q.steps : []).map((s, i) => { const to = STEP[s?.type]?.(s); return to ? { ...only(to), type: to.type, id: s.id || 's' + (i + 1) } : null; }).filter(Boolean);
  for (const s of steps) for (const o of s.options || []) { const k = +o.goto; if (Number.isInteger(k) && k > 0 && steps[k - 1]) o.goto = steps[k - 1].id; }
  const gear = r.gear ? (/^(hat_|boots_|outfit_|charm_)/.test(r.gear) ? 'wear:' + r.gear : r.gear.includes(':') ? r.gear : 'gear:' + r.gear) : '';
  return cleanQuest({ name: q.name, giver: q.giver, summary: q.summary, offer: q.offer, busy: q.busy, thanks: q.thanks, needs: q.requires, during: q.available, repeat: q.repeat, start: q.autoStart ? 'level' : '', steps, rewards: { xp: r.xp, sparks: r.sparks, skill: r.skill, stat: r.stat, flag: r.flag, channel: r.channel, table: r.table, gives: [...(r.items || []).filter((x) => x?.id).map((x) => line(x.id, x.n || 1)), ...(gear ? [line(gear)] : [])] } });
}
export function oldQuests(...lists) { const out = {}; for (const l of lists) for (const [k, q] of Array.isArray(l) ? l.map((x, i) => [x?.id || 'quest' + (i + 1), x]) : Object.entries(l || {})) { const id = String(q?.id || k).replace(/[^\w-]+/g, '_').slice(0, 60), c = asQuest(q); if (id && c) out[id] = c; } return out; }
export function rewardText(r, { stats = true, levels = true } = {}) {
  r = r || {}; const n = (v, one) => `${v} ${plural(v, one)}`;
  return [levels && r.xp && `${r.xp} XP`, r.sparks && n(r.sparks, 'coin'), stats && r.stat && n(r.stat, 'stat point'), r.skill && n(r.skill, 'skill point'), ...(r.gives || []).map((e) => { const c = Array.isArray(e.n) ? e.n[0] : 1; return (e.bonus?.name || nice(giveName(e))) + (c > 1 ? ` \u00d7${c}` : ''); }), r.table && 'something from a treasure'].filter(Boolean);
}
const giveName = (e) => String(e.piece || e.give).replace(/^(clothes:\w+|\w+):/, '').replace(/^(gear|base)_/, '');

// what does not add up, for the editor: names nothing here has, steps that cannot be reached
export function questTrouble(q, level, { goals = {}, quests = {}, names: more = [] } = {}) {
  const out = [], names = new Set(), low = (v) => String(v).trim().toLowerCase().replace(/\s+/g, '_'); for (const n of more) names.add(low(n)); if (!q.steps.length) out.push('It has no steps yet.');
  for (const p of level?.parts || []) { const P = p.props || {}; for (const v of [P.name, P.tag, P.label, P.zone, P.$group, ...(P.$tags || []), p.type, String(p.type).replace(/^npc_/, '')].flat()) if (v) names.add(low(v)); }
  if (!q.start && !q.giver) out.push('Nobody gives it: name someone, or let it start in another way.'); else if (!q.start && q.giver && !names.has(low(q.giver))) out.push(`Nobody here is called \u201c${q.giver}\u201d.`);
  if (q.needs && !quests[q.needs]) out.push('The quest it needs is gone.');
  q.steps.forEach((s, i) => {
    const g = goalOf(s, goals); if (!g) { out.push(`Step ${i + 1}: that goal is gone.`); return; }
    for (const f of kindOf(g.type)?.fields || []) if (f.names && g[f.key] && !names.has(low(g[f.key]))) out.push(`Step ${i + 1}: nothing here is called \u201c${g[f.key]}\u201d.`); else if (f.names === 'place' && !g[f.key] && f.key === 'tag') out.push(`Step ${i + 1}: say where.`);
    if (g.type === 'talk' && !g.tag && !q.giver) out.push(`Step ${i + 1}: say who.`); if (g.type === 'quest' && !quests[g.tag]) out.push(`Step ${i + 1}: choose a quest.`);
    for (const o of g.options || []) if (o.goto && !q.steps.some((x) => x.id === o.goto) && o.goto !== 'end') out.push(`Step ${i + 1}: \u201c${o.label}\u201d leads to a step that is gone.`);
  });
  return out;
}

// quests to start from
export const QUEST_STARTS = [
  ['Fetch things', (g) => ({ name: 'A Sticky Errand', summary: `${g} needs honeycomb for the festival cakes.`, offer: 'The bees in the east grove make the best honeycomb. Bring me three?', steps: [{ type: 'fetch', tag: 'honeycomb', count: 3, to: g }], rewards: { xp: 60, sparks: 20, gives: [{ give: 'honey_toast', w: 1, n: [2, 2] }] } })],
  ['Clear out enemies', (g) => ({ name: 'Clear the Road', summary: 'Wild critters keep ambushing travellers.', offer: 'Thin them out, would you? Five should teach the rest some manners.', steps: [{ type: 'defeat', count: 5 }, { type: 'talk', tag: g }], rewards: { xp: 90, sparks: 30, table: 'treasure_s' } })],
  ['Deliver something', (g) => ({ name: 'Special Delivery', summary: 'A sealed letter must reach the far tower.', offer: 'My knees say no to stairs. Take this letter up for me?', steps: [{ type: 'reach', tag: 'tower', radius: 5 }, { type: 'talk', tag: 'Keeper' }], rewards: { xp: 70, sparks: 25 } })],
  ['Solve a mystery', (g) => ({ name: 'The Missing Bell', summary: 'The village bell has gone quiet.', offer: 'Ask around. Somebody saw something.', steps: [{ type: 'talk', tag: 'Farmer' }, { type: 'talk', tag: 'Smith' }, { type: 'choose', tag: 'Who took it?', options: [{ label: 'The crows', goto: 's4' }, { label: 'The smith', goto: 's5' }] }, { type: 'reach', tag: 'crow_nest', radius: 4, id: 's4' }, { type: 'talk', tag: g, id: 's5' }], rewards: { xp: 120, sparks: 30 } })],
  ['Win a cup', (g) => ({ name: 'The Toybox Cup', summary: 'Three contests, one cup.', offer: 'Sign up! Win three contests to lift the cup.', steps: [{ type: 'win', count: 3 }, { type: 'talk', tag: g }], rewards: { xp: 200, sparks: 60, table: 'treasure_m' } })],
  ['Bring someone home', (g) => ({ name: 'Lost in the Woods', summary: 'Someone wandered off into the woods.', offer: 'Please find them and bring them home!', steps: [{ type: 'talk', tag: 'Lost Friend' }, { type: 'escort', tag: 'Lost Friend', to: g }], rewards: { xp: 100, sparks: 30 } })],
  ['Mend something', (g) => ({ name: 'Mend the Bridge', summary: 'The rope bridge needs planks.', offer: 'Make two planks at a workbench and lay them.', steps: [{ type: 'make', count: 2 }, { type: 'use', tag: 'bridge', verb: 'Lay planks' }, { type: 'talk', tag: g }], rewards: { xp: 90, sparks: 30 } })],
];
