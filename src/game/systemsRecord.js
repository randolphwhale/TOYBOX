// How the Systems & displays list is stored, and nothing else (no imports: the kit loader, the game and the editor all read it).
//   settings.systems = { <id>: { on, show, first, enemies, free } }, the same shape in game.options.systems. A key that is
//   absent says nothing: the step below decides (level, then game, then the usual behaviour).
//     on       false: the system is off here and its pieces are plain scenery. true: on, even with no piece that needs it.
//     show     how the display behaves once it has appeared: 'stay' (on screen, the usual) | 'matters' (only for a moment, when something
//              changes) | 'hide' (wherever Lad does not need it: play/displays.js) | 'never' (hidden even where Lad needs it. Only levels
//              made before that rule have it, so that they keep playing as they were made; the editor says so and never offers it)
//     first    'start' | 'needed' | 'rule'   when its display first appears
//     free     (spells) true: spells cost no mana
//     enemies  (rpg) false: the maker said no to RPG, so an enemy with a level only gets more health
const KEYS = ['on', 'show', 'first', 'enemies', 'free'];
// 'auto' and 'show' are the older words: both stayed on screen, and 'show' also came at once
const modern = (r) => (r.show === 'auto' ? { ...r, show: 'stay' } : r.show === 'show' ? { ...r, show: 'stay', first: r.first ?? 'start' } : r);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// Levels made before the list had a few switches of their own, in five places. Read them as rows; the editor moves them into the list
// on its first change (dropLegacy).
export function legacyRows(level) {
  const s = level?.settings, out = {}, hud = isObj(s?.hud) ? s.hud : {}, timer = hud.timer || s?.timer;
  const hide = (...ids) => { for (const id of ids) out[id] = { show: 'never' }; };
  if (hud.hearts === false) hide('hearts');
  if (hud.counters === false) hide('coins', 'keys', 'sparks', 'lives', 'counters');
  if (hud.goals === false) hide('goals');
  if (timer === 'off') hide('clock'); else if (timer === 'up') out.clock = { first: 'start' };
  if (level?.ext?.mode?.autoHud === false) hide('mode');
  if (level?.ext?.puzzle?.hud === false) hide('puzzle');
  if ((level?.parts || []).some((p) => p?.type === 'style_judge' && p.props?.hud === false)) hide('style');
  return out;
}
// the level without those old switches: { settings: patch, ext: { mode, puzzle } patch, parts: [style judges to clear] }
export function dropLegacy(level) {
  const s = level.settings || {}, out = { settings: {}, ext: {}, parts: [] };
  if (s.hud !== undefined) out.settings.hud = undefined; if (s.timer !== undefined) out.settings.timer = undefined;
  for (const [k, key] of [['mode', 'autoHud'], ['puzzle', 'hud']]) if (level.ext?.[k]?.[key] === false) { const { [key]: _, ...rest } = level.ext[k]; out.ext[k] = Object.keys(rest).length ? rest : undefined; }
  for (const p of level.parts || []) if (p?.type === 'style_judge' && p.props?.hud === false) out.parts.push(p.id);
  return out;
}
export const rowsOf = (level) => mergeRows(legacyRows(level), level?.settings?.systems);
export function mergeRows(...layers) {
  const out = {};
  for (const l of layers) if (isObj(l)) for (const [id, old] of Object.entries(l)) {
    if (!isObj(old)) continue; const r = modern(old);
    for (const k of KEYS) if (r[k] !== undefined && r[k] !== null) (out[id] ??= {})[k] = r[k];
  }
  return out;
}
// base: rows already merged; level: a level's or area's own switches on top
export const mergeSystems = (base, level) => mergeRows(base, rowsOf(level));
export function cleanRows(rows) {
  const out = {};
  for (const [id, r] of Object.entries(mergeRows(rows))) {
    const c = {};
    if (typeof r.on === 'boolean') c.on = r.on; if (typeof r.enemies === 'boolean') c.enemies = r.enemies; if (typeof r.free === 'boolean') c.free = r.free;
    if (['stay', 'matters', 'hide', 'never'].includes(r.show)) c.show = r.show; if (['start', 'needed', 'rule'].includes(r.first)) c.first = r.first;
    if (/^[a-z]\w*$/i.test(id) && Object.keys(c).length) out[id] = c;
  }
  return out;
}
export const isOff = (settings, id) => settings?.systems?.[id]?.on === false;
export const isOn = (settings, id) => settings?.systems?.[id]?.on === true;
