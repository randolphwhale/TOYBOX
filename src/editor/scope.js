// The editor's side of "game, then level, then area; the later one wins" (game/forPlay.js): which settings the open area changes itself,
// the small line that says so under a setting, and the way back to what the level or the game says.
import { icon } from './icons.js';
import { h } from './dom.js';
import { Batch, SetExt, SetSettings } from './History.js';
import { GAME_SETTINGS, PLACE } from '../game/forPlay.js';
import { beneath, followsLevel, openGame } from './SystemsDisplays.js';

const NAMES = { sky: 'Sky', gravity: 'Gravity', timeLimit: 'Time limit', foeTurns: 'Foes at once', foeAlarm: 'Foes call for help', music: 'Music', musicStyle: 'Music track', streaming: 'Scenery loading', look: 'Look', hero: 'Starting hero', heroKit: 'Hero kit',
  costume: 'Costume', wardrobe: 'Lad\u2019s wardrobe', weapons: 'Weapons', species: 'Species', goals: 'Goals for several places', quests: 'Quests', startPowerup: 'Powerup', startGear: 'Starting gear', startSpells: 'Starting spells', clock: 'Day & night', calendar: 'Calendar', time: 'What moves time', weather: 'Weather', tide: 'Rising tide', air: 'Air meter',
  stealth: 'Stealth', hostility: 'Who fights whom', mutators: 'Mutators', match: 'Team match', race: 'Race', systems: 'Systems & displays', skybox: 'Scenery', onDeath: 'When the hero dies', comeBack: 'What comes back', coinBonus: 'Coin bonus', health: 'Health', levels: 'Levels and XP', stats: 'Stats', skills: 'Skills', map: 'Map', enemyLevel: 'Enemy level', dying: 'What dying costs' };
const EXT = { view: 'View', rpg: 'Older quests and loot', quest: 'Exploration', puzzle: 'Puzzle rooms' };
const nameOf = (k) => NAMES[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const setHere = (l, k) => l.settings[k] !== undefined && l.settings[k] !== '';

// give settings back to the step below
export function clearHere(ed, keys, label, ext = []) {
  const l = ed.store.getLevel(), before = {}, after = {}; for (const k of keys) { before[k] = l.settings[k]; after[k] = undefined; }
  ed.history.push(new Batch([...ext.map((k) => new SetExt(k, l.ext?.[k], undefined)), new SetSettings(before, after)], label));
}
// what Editor.setSettings must store: "nothing" over something the level (or the game) sets is a choice of its own, kept as null
export function storable(level, patch) {
  const below = beneath(level), out = { ...patch }, area = followsLevel(level);
  for (const k in out) if ((out[k] === undefined || out[k] === '') && k !== 'systems' && k !== 'wardrobe' && k !== 'weapons' && k !== 'species' && k !== 'goals' && k !== 'quests' && k !== 'dying' && k !== 'comeBack' && (area || GAME_SETTINGS.includes(k)) && below[k] != null && below[k] !== '') out[k] = null;
  return out;
}
// a setting with the line that says whose it is, and the way back
const under = (node, own, changed, back, base, key = own) => {
  const line = h('div', { style: { display: 'flex', justifyContent: 'flex-end', margin: '1px 0 5px' } }, changed
    ? h('button', { class: 'tb-act', style: { height: '22px', padding: '0 8px', fontSize: '11px' }, 'data-back': key, onclick: back }, `Back to the ${base}\u2019s setting`)
    : h('small', { style: { font: '700 11px var(--font)', color: 'var(--ink3)' } }, 'Same as ' + base)), inside = node.classList?.contains('tb-xsec') && node.querySelector('.tb-xsec-b'); // a section that folds has the line inside
  if (inside) inside.append(line); return h('div', { class: 'ls-own', 'data-own': own }, node, inside ? null : line);
};
export function ownership(ed, level) {
  if (!followsLevel(level)) return (keys, node) => { // a level under a game that sets this for all its levels
    const list = [].concat(keys), says = beneath(level), mine = list.filter((k) => setHere(level, k));
    if (!list.some((k) => (GAME_SETTINGS.includes(k) || k === 'comeBack') && says[k] != null)) return node;
    return under(node, list.join(' '), !!mine.length, () => clearHere(ed, mine, nameOf(list[0]) + ': same as game'), 'game', list[0]);
  };
  return (keys, node) => {
    const mine = [].concat(keys).filter((k) => setHere(level, k));
    return under(node, [].concat(keys).join(' '), !!mine.length, () => clearHere(ed, mine, nameOf(mine[0]) + ': same as level'), 'level', mine[0]);
  };
}
// the first section while an area other than the main one is open
export function areaSection(ed, level, sec) {
  if ((level.ext?.atlas?.current || 'main') === 'main' || !level.ext?.atlas) return null;
  const note = (t) => h('p', { class: 'tb-row-note', style: { margin: '0 0 6px', maxWidth: 'none', textAlign: 'left' } }, t);
  if (!followsLevel(level)) return sec('This area', note('This area was made before areas could follow their level, so it has its own copy of every setting.'),
    h('button', { class: 'tb-act', style: { width: '100%' }, onclick: () => ed.setSettings({ inherit: 'level' }, 'Follow the level') }, 'Follow the level where nothing is set'));
  const keys = Object.keys(level.settings).filter((k) => k !== 'inherit' && k !== 'furniture' && k !== 'pieces' && !PLACE.has(k) && setHere(level, k)), ext = Object.keys(EXT).filter((k) => level.ext?.[k] && Object.keys(level.ext[k]).length);
  const chip = (label, back) => h('span', { class: 'tb-loadchip' }, label, h('button', { 'aria-label': label + ': back to the level\u2019s setting', 'data-tip': 'Back to the level\u2019s setting', html: icon('close', 12), onclick: back }));
  return sec('This area', note(keys.length + ext.length ? 'Everything else is the same as the level. Changed in this area:' : 'Every setting is the same as the level until you change it here. Goals and the Death Zone belong to the area itself.'),
    keys.length + ext.length ? h('div', { class: 'tb-loadchips' }, keys.map((k) => chip(nameOf(k), () => clearHere(ed, [k], nameOf(k) + ': same as level'))), ext.map((k) => chip(EXT[k], () => clearHere(ed, [], EXT[k] + ': same as level', [k])))) : null);
}
// a select for a setting the whole game can set too. opts: [[value, label]], where value '' means "none of these"
export function scopedSelect(ed, level, key, opts, label, usual = '') {
  const area = followsLevel(level), below = beneath(level)[key], base = area ? 'level' : openGame() ? 'game' : null;
  const own = level.settings[key], text = (v) => opts.find(([o]) => o === (v || usual))?.[1] || String(v || usual), NONE = '(none)';
  const cur = own === undefined || (own === '' && !below) ? (base ? '' : usual || NONE) : own === null || own === '' ? NONE : own;
  // its first choice names the step below and what that says, so it gets the panel's full width and a roomySelect (LevelSettings row())
  return h('select', { class: 'tb-select' + (base ? ' tb-inherits' : ''), 'data-scoped': key, onchange: (e) => { const v = e.target.value; if (v === '') clearHere(ed, [key], label + ': same as ' + base); else ed.setSettings({ [key]: v === NONE ? undefined : v }, label); } },
    base ? h('option', { value: '', selected: cur === '' }, `Same as ${base} (${text(below)})`) : null,
    opts.map(([v, l]) => h('option', { value: v || NONE, selected: cur === (v || NONE) }, l)));
}
