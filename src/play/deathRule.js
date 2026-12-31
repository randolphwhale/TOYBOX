// What a death undoes. Pure, shared by the game (rewind.js, stays.js) and the editor (comeBackSection.js).
//
//   settings.onDeath    'checkpoint' everything goes back to the checkpoint | 'keep' only the hero does. Absent: see deathRule
//   settings.comeBack   { enemies, currency, collectibles, world, quests }: 'back' | 'stay'. What differs from onDeath, kind by kind
//   props.$dies         'back' | 'stay' on one placed piece, whatever its kind does. (Weapons say 'keep' | 'lose' | 'rest' there: game/weaponsRecord.js)
//
// The order is game, level, area, piece. A step that chooses onDeath fills in every kind, so what the steps below it said about single
// kinds no longer counts there.
export const DEATH_RULES = ['checkpoint', 'keep'];
const MATCH_WINS = new Set(['survive', 'score', 'versus', 'last', 'best', 'collect']);
// one running match: the clock, score and waves carry on over a death (a mode's own lives / rounds decide when it is over)
export function matchLike(level) {
  const m = level?.ext?.mode, s = level?.settings || {};
  if (m && typeof m === 'object' && MATCH_WINS.has(m.win)) return true;
  return !!(s.match?.sport || s.party || s.hostility === 'ffa');
}
export function deathRule(level) {
  const v = level?.settings?.onDeath;
  return DEATH_RULES.includes(v) ? v : matchLike(level) ? 'keep' : 'checkpoint';
}

// The five kinds a maker chooses between (w, 30 Dec 2026)
export const KINDS = [
  { id: 'enemies', label: 'Enemies', one: 'enemies', blurb: 'Bosses and waves too' },
  { id: 'currency', label: 'Currency', one: 'currency', single: true, blurb: 'Coins, Big Coins and Treasure Gems, and the number on the counter' },
  { id: 'collectibles', label: 'Collectibles', one: 'collectibles', blurb: 'Stars, clothes, furniture, kart parts and cards. Taking a star also saves progress by itself' },
  { id: 'world', label: 'World pieces', one: 'world pieces', blurb: 'Items, weapons, chests, crates, Mystery Boxes, doors, keys and switches' },
  { id: 'quests', label: 'Goals and quests', one: 'goals and quests', blurb: 'Rules, counters and what was talked about too' },
];
export const KIND_IDS = KINDS.map((k) => k.id);
// A kind is made of groups: what stays.js works with. Levels saved while there were six other kinds (coins, items, doors, things, goals) name
// groups in another cut; they are read as they were meant, and stored as kinds where a whole kind says the same.
const GROUP = { enemies: 'enemies', currency: 'currency', stars: 'collectibles', owned: 'collectibles', garage: 'collectibles', home: 'collectibles', pickups: 'world', doors: 'world', props: 'world', quests: 'quests' };
export const GROUP_IDS = Object.keys(GROUP);
export const groupsOf = (kind) => GROUP_IDS.filter((g) => GROUP[g] === kind);
const SIX = { coins: ['currency', 'stars'], items: ['pickups', 'owned'], things: ['props', 'garage'], goals: ['quests', 'home'] }; // enemies and doors are groups still
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), says = (v) => v === 'back' || v === 'stay';
// a record, old or new -> { group: 'back' | 'stay' } for the groups it speaks of
export function groupsIn(o) {
  const r = {}; if (!isObj(o)) return r;
  for (const k in SIX) if (says(o[k])) for (const g of SIX[k]) r[g] = o[k];
  for (const k of KIND_IDS) if (says(o[k])) for (const g of groupsOf(k)) r[g] = o[k];
  for (const g of GROUP_IDS) if (says(o[g])) r[g] = o[g];
  return r;
}
// what is stored: a kind where all its groups say the same, else the groups that say something. undefined when nothing does
function pack(r) {
  const out = {};
  for (const k of KIND_IDS) { const l = groupsOf(k), v = r[l[0]]; if (v && l.every((g) => r[g] === v)) out[k] = v; else for (const g of l) if (r[g]) out[g] = r[g]; }
  return Object.keys(out).length ? out : undefined;
}
export const cleanComeBack = (o) => pack(groupsIn(o));
// a record with one kind changed; v undefined: this step says nothing about it any more
export function withKind(o, kind, v) { const r = groupsIn(o); for (const g of groupsOf(kind)) if (v) r[g] = v; else delete r[g]; return pack(r); }
// below: what is in force without this step. own: the settings of this step
export const mergeComeBack = (below, own) => (DEATH_RULES.includes(own?.onDeath) ? cleanComeBack(own.comeBack) : pack({ ...groupsIn(below), ...groupsIn(own?.comeBack) }));
// every group filled in: { enemies: 'back', ... }. level: with its settled settings
export function comeBack(level) {
  const d = deathRule(level) === 'keep' ? 'stay' : 'back', c = groupsIn(level?.settings?.comeBack);
  return Object.fromEntries(GROUP_IDS.map((g) => [g, c[g] || d]));
}
// groups -> what each kind says: 'back' | 'stay' | 'part' (an older level: some of it does) | undefined (nothing)
export function kindsOf(groups) {
  return Object.fromEntries(KIND_IDS.map((k) => { const l = groupsOf(k), v = groups?.[l[0]]; return [k, l.every((g) => groups?.[g] === v) ? v : 'part']; }));
}
// 'checkpoint' | 'keep' when everything does the same, null for a mix
export const presetOf = (all) => (GROUP_IDS.every((g) => all[g] === 'back') ? 'checkpoint' : GROUP_IDS.every((g) => all[g] === 'stay') ? 'keep' : null);

// Which group a piece is in, and so which kind. A definition can say it itself: def.diesAs = 'owned'
const THING = /crate(?!r)|barrel|pot(?!ion)|bomb|boulder|punching|checkpoint|zone|^home_|village_|^card_(table|swap)|^bt_|sticker_wall|bench|_node_|station|shrine|guard_target/;
const DOOR = /door|gate(?!way|_gate)|switch|lever|button|plate|(^|_|pad)lock(_|ed|$)|toggle|shutter|relay|trapdoor/;
const OWNED = /^clothes|^costume|sticker_book|^card_pack|outfit/;
export function groupOf(def) {
  if (!def) return 'props';
  if (GROUP[def.diesAs]) return def.diesAs;
  const id = def.id || '', c = def.category;
  if (c === 'enemies' || /^wave_|spawner|^boss_/.test(id)) return 'enemies';
  if (c === 'powerups' || c === 'gear' || c === 'spells') return 'pickups';
  if (/^garage_paint_/.test(id)) return 'garage';
  if (c === 'items') {
    if (/(^|_)key(_|$)/.test(id)) return 'doors';
    if (THING.test(id) || def.tags?.includes('breakable') && !/box/.test(id)) return 'props';
    return OWNED.test(id) ? 'owned' : /star/.test(id) ? 'stars' : /coin|gem|shard|token/.test(id) ? 'currency' : 'pickups';
  }
  if (c === 'logic') return /^(ch|md|vw|cam|camera|style|cutscene|entry)_|station|zone$/.test(id) ? 'props' : 'doors';
  if (c === 'contraptions' && DOOR.test(id)) return 'doors';
  if (/^(pz|vw)_(plate|door|gate|lock|layer_door|receiver|emitter)/.test(id)) return 'doors';
  return 'props';
}
export const kindOf = (def) => GROUP[groupOf(def)];
// Pieces a death can change at all, so that the choice is worth offering. Weapons have their own (editor/PropsPanel.js, "As a weapon")
export const canChange = (def) => !!def && !def.hidden && !/^gear_|^goal_star$|checkpoint|zone|^home_|station|shrine|^waypost$|^rpg_signpost$/.test(def.id)
  && (groupOf(def) !== 'props' || !!def.tags?.includes('breakable') || THING.test(def.id) || /crumble|brick/.test(def.id) || ['vehicles', 'mounts'].includes(def.category));
