// What a death undoes. Pure, shared by the game (rewind.js, stays.js) and the editor (comeBackSection.js).
//
//   settings.onDeath    'checkpoint' everything goes back to the checkpoint | 'keep' only the hero does. Absent: see deathRule
//   settings.comeBack   { enemies, coins, items, doors, things, goals }: 'back' | 'stay'. What differs from onDeath, kind by kind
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

export const KINDS = [
  { id: 'enemies', label: 'Enemies', one: 'enemies', blurb: 'Bosses and waves too' },
  { id: 'coins', label: 'Coins, gems and stars', one: 'coins, gems and stars', blurb: 'Tokens too, and the numbers on the counters' },
  { id: 'items', label: 'Items, gear and chests', one: 'items, gear and chests', blurb: 'Mystery Boxes, Loot Chests, hearts, powers, clothes, spells, weapons and what is in his bag' },
  { id: 'doors', label: 'Doors, keys, switches', one: 'doors, keys and switches', blurb: 'Signals and logic pieces too' },
  { id: 'things', label: 'Crates and the rest', one: 'other things', blurb: 'What was broken, pushed, moved or driven' },
  { id: 'goals', label: 'Goals and quests', one: 'goals and quests', blurb: 'Rules, counters and what was talked about too' },
];
export const KIND_IDS = KINDS.map((k) => k.id);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export function cleanComeBack(o) {
  if (!isObj(o)) return undefined; const r = {};
  for (const k of KIND_IDS) if (o[k] === 'back' || o[k] === 'stay') r[k] = o[k];
  return Object.keys(r).length ? r : undefined;
}
// below: what is in force without this step. own: the settings of this step
export const mergeComeBack = (below, own) => (DEATH_RULES.includes(own?.onDeath) ? cleanComeBack(own.comeBack) : cleanComeBack({ ...below, ...cleanComeBack(own?.comeBack) }));
// every kind filled in: { enemies: 'back', ... }. level: with its settled settings
export function comeBack(level) {
  const d = deathRule(level) === 'keep' ? 'stay' : 'back', c = cleanComeBack(level?.settings?.comeBack);
  return Object.fromEntries(KIND_IDS.map((k) => [k, c?.[k] || d]));
}
// 'checkpoint' | 'keep' when every kind does the same, null for a mix
export const presetOf = (all) => (KIND_IDS.every((k) => all[k] === 'back') ? 'checkpoint' : KIND_IDS.every((k) => all[k] === 'stay') ? 'keep' : null);

// Which kind a piece is. A definition can say it itself: def.diesAs = 'coins'
const THING = /crate(?!r)|barrel|pot(?!ion)|bomb|boulder|punching|checkpoint|zone|^home_|village_|^card_(table|swap)|^bt_|sticker_wall|bench|_node_|station|shrine|guard_target/;
const DOOR = /door|gate(?!way|_gate)|switch|lever|button|plate|(^|_|pad)lock(_|ed|$)|toggle|shutter|relay|trapdoor/;
export function kindOf(def) {
  if (!def) return 'things';
  if (KIND_IDS.includes(def.diesAs)) return def.diesAs;
  const id = def.id || '', c = def.category;
  if (c === 'enemies' || /^wave_|spawner|^boss_/.test(id)) return 'enemies';
  if (c === 'powerups' || c === 'gear' || c === 'spells') return 'items';
  if (c === 'items') return /(^|_)key(_|$)/.test(id) ? 'doors' : THING.test(id) || def.tags?.includes('breakable') && !/box/.test(id) ? 'things' : /coin|gem|star|shard|token/.test(id) ? 'coins' : 'items';
  if (c === 'logic') return /^(ch|md|vw|cam|camera|style|cutscene|entry)_|station|zone$/.test(id) ? 'things' : 'doors';
  if (c === 'contraptions' && DOOR.test(id)) return 'doors';
  if (/^(pz|vw)_(plate|door|gate|lock|layer_door|receiver|emitter)/.test(id)) return 'doors';
  return 'things';
}
// Pieces a death can change at all, so that the choice is worth offering. Weapons have their own (editor/PropsPanel.js, "As a weapon")
export const canChange = (def) => !!def && !def.hidden && !/^gear_|^goal_star$|checkpoint|zone|^home_|station|shrine/.test(def.id)
  && (kindOf(def) !== 'things' || !!def.tags?.includes('breakable') || THING.test(def.id) || /crumble|brick/.test(def.id) || ['vehicles', 'mounts'].includes(def.category));
