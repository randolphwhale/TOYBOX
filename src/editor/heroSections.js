// Everything about Lad (or Lass) himself: health, levels, stats and skills, what he starts with, and his moves. It is on his own piece; the level settings show it only
// where a level has no such piece. The settings are the level's (or the area's, or the game's), as before: only the place where they are changed is his.
//   heroSections(ui, ed, powerupPicker) -> [{ id, title, icon, color, summary, on, build() -> [nodes] }]      heroPropSections(powerupPicker) -> the same for registerPropSection
import { obstructionChoices } from '../gfx/passage.js';
import { sliceList, inSlice, legacyHidden } from '../successor/curation.js';
import { getFranchise } from '../core/constants.js';
import * as API from '../systems/api.js';
import { icon } from './icons.js';
import { h, roomySelect } from './dom.js';
import { heroWords } from './heroWords.js';
import { hex, glyph } from './Palette.js';
import { HEROES, PASSIVES, getHero } from '../systems/heroes.js';
import { MOVE_NAMES } from '../play/player/states.js';
import { JUMPS, measureJumps, movesetOf, lockedBy } from '../play/player/moveset.js';
import { openWeaponsMenu, weaponsSummary, weaponsNow } from './weapons/WeaponsMenu.js';
import { fitsHim } from '../systems/hands.js';
import { openMovesMenu, setLevelMoveset, movesetCounts, gameMoveset, gameBalance, ZONE_TYPES } from './moves/MovesMenu.js';
import { inForce } from './SystemsDisplays.js';
import { ownership, scopedSelect } from './scope.js';
import { healthOf } from '../core/health.js';
import { levelsControls } from './levelsControls.js';
import { asksForLevels, levelsHere } from '../core/levels.js';
import { asksForSkills, asksForStats, skillsHere, statsHere } from '../core/stats.js';
import { skillsControls, statsControls } from './statsControls.js';
import { healthControls } from './healthControls.js';
import { frOrder, list, row } from './LevelSettings.js';

// grouped <select> of records (weapons / spells / costumes) by franchise
function recordSelect(recs, placeholder, onPick, cur = null) {
  const groups = new Map(); for (const r of [...recs].sort(frOrder)) { const k = r.franchise || 'meadow'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const s = h('select', { class: 'tb-select', onchange: (e) => { const v = e.target.value; if (cur === null) e.target.value = ''; onPick(v); } },
    h('option', { value: '', selected: !cur }, placeholder),
    [...groups].map(([fr, rs]) => h('optgroup', { label: (getFranchise(fr) ? glyph(getFranchise(fr)) : '') + ' ' + (getFranchise(fr)?.label || fr) }, rs.map((r) => h('option', { value: r.id, selected: cur === r.id }, r.label || r.id)))));
  return s;
}
function chipList(ids, recOf, onRemove, emptyText) {
  return h('div', { class: 'tb-loadchips' }, ids.length ? ids.map((id, i) => {
    const r = recOf(id); const fr = getFranchise(r?.franchise || 'meadow');
    return h('span', { class: 'tb-loadchip', style: { '--fr': hex(fr?.color ?? 0x8f97b8) } }, h('i', {}, glyph(fr)), r?.label || id,
      h('button', { 'aria-label': 'Remove', html: icon('close', 12), onclick: () => onRemove(i) }));
  }) : h('small', { class: 'tb-loadempty' }, emptyText));
}


export function heroSections(ui, ed, startPowerupPicker) {
  const lvl = ed.store.getLevel(), st = inForce(lvl), own = ownership(ed, lvl), W = heroWords(lvl), set = (patch, label) => ed.setSettings(patch, label), hp = healthOf(st);
  const grows = [levelsHere({ ...lvl, settings: st }) && 'levels', statsHere({ ...lvl, settings: st }) && 'stats', skillsHere({ ...lvl, settings: st }) && 'skills'].filter(Boolean);
  const gear = Array.isArray(st.startGear) ? st.startGear : [], spl = Array.isArray(st.startSpells) ? st.startSpells : [], off = movesOff(lvl);
  return [
    { id: 'heroHealth', title: 'Health', icon: 'heart', color: '#e5484d', summary: hp.show === 'hearts' ? `${hp.max} hearts` : `${hp.max}, as a ${hp.show}`, on: !!st.health, build: () => [own('health', healthRows(set, st, W))] },
    { id: 'heroGrow', title: 'Levels, stats and skills', icon: 'gauge', color: '#4d6fd6', summary: grows.join(', ') || 'None here', on: grows.length > 0, build: () => growRows(own, set, st, lvl) },
    { id: 'heroStart', title: W('What he starts with'), icon: 'gear', color: '#d99100', summary: [gear.length && `${gear.length} in hand`, spl.length && `${spl.length} spell${spl.length === 1 ? '' : 's'}`, st.startPowerup && 'a powerup'].filter(Boolean).join(', ') || 'Nothing', on: gear.length + spl.length > 0 || !!st.startPowerup, build: () => startRows(ed, own, set, st, lvl, startPowerupPicker) },
    { id: 'heroMoves', title: W('Lad\u2019s moves'), icon: 'boots', color: '#8a5cf6', summary: off ? `${MOVE_NAMES.length - off} of ${MOVE_NAMES.length} on` : 'Every move', on: off > 0 || Object.keys(lvl.ext?.player || {}).length > 0, build: () => movesNodes(ed) },
  ];
}
// on the piece: PropsPanel.js registers these. c: its section context
export const heroPropSections = (picker) => ['heroHealth', 'heroGrow', 'heroStart', 'heroMoves'].map((id, i) => {
  const mine = (c) => heroSections(c.ui, c.ed, picker).find((x) => x.id === id), first = { heroHealth: ['heart', '#e5484d'], heroGrow: ['gauge', '#4d6fd6'], heroStart: ['gear', '#d99100'], heroMoves: ['boots', '#8a5cf6'] }[id];
  return { id, title: (c) => mine(c).title, icon: first[0], color: first[1], order: 2 + i, startsOpen: false, folded: true, appliesTo: (c) => c.parts.length === 1 && c.parts[0].type === 'start', isOn: (c) => mine(c).on, summary: (c) => mine(c).summary, render: (el, c) => { el.append(...mine(c).build().flat().filter(Boolean)); } };
});

function startRows(ed, own, set, st, lvl, startPowerupPicker) {
  const gear = Array.isArray(st.startGear) ? st.startGear : [], spl = Array.isArray(st.startSpells) ? st.startSpells : [], hero = [];
  const weapons = sliceList('weapon', list(API.allWeapons)), spells = sliceList('spell', list(API.allSpells)), costumes = sliceList('costume', list(API.allCostumes), st.costume), old = getHero(st.hero);
  // only for levels from the legacy library: its costumes, and its heroes with a kit of their own
  if (costumes.length) hero.push(row(h('span', { class: 'tb-lbl-ico', html: icon('costume', 14) + 'Costume' }), scopedSelect(ed, lvl, 'costume', [['', 'Classic hero'], ...[...costumes].sort(frOrder).map((c) => [c.id, c.label || c.id])], 'Costume')));
  if (!legacyHidden() || (old && !inSlice('hero', old.id))) hero.push(row(h('span', { class: 'tb-lbl-ico', html: icon('star', 14) + 'Legacy hero' }), scopedSelect(ed, lvl, 'hero', [['', 'Not set'], ...HEROES.filter((x) => x.id === old?.id || inSlice('hero', x.id)).map((x) => [x.id, `${x.name} \u00b7 ${PASSIVES[x.passive]?.label || 'Classic'}`])], 'Starting hero')),
    own('heroKit', row('Hero kit', h('input', { type: 'checkbox', checked: st.heroKit !== false, 'aria-label': 'Hero kit', onchange: (e) => set({ heroKit: e.target.checked }, e.target.checked ? 'Hero kit on' : 'Hero kit off') }))));
  hero.push(own('startPowerup', row('Powerup', startPowerupPicker(ed, st.startPowerup || ''))));
  const ownsMore = !!weaponsNow(lvl).own, gearRecs = gear.map((id) => API.getWeapon?.(id)).filter(Boolean), roomFor = (w) => ownsMore || fitsHim([...gearRecs, w]), addable = weapons.filter((w) => !gear.includes(w.id) && roomFor(w)); // three at most, two with one for both hands (systems/hands.js)
  hero.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('gear', 14) + 'Starting gear' }),
    chipList(gear, (id) => API.getWeapon?.(id), (i) => set({ startGear: gear.filter((_, j) => j !== i) }, 'Starting gear'), 'Empty hands'),
    gear.length < 12 && addable.length ? recordSelect(addable, '+ Add a weapon or tool…', (v) => { if (v) set({ startGear: [...gear, v] }, 'Starting gear'); }) : null,
    fitsHim(gearRecs) ? null : h('p', { class: 'tb-row-note', 'data-over': '' }, heroWords(lvl)('More than he can carry: the first ones that fit are with him, the rest waits in his Weapons menu.'))));
  hero.push(h('button', { class: 'tb-act', style: { width: '100%' }, 'data-open': 'weapons', 'data-tip': 'Weapons', 'data-sub': heroWords(lvl)('Whether he can own more than he carries, weapons that wear out, and what carrying one does'), html: icon('gear', 15) + ' Weapons\u2026', onclick: () => openWeaponsMenu(ed, { scope: 'level' }) }), h('p', { class: 'tb-row-note', style: { marginTop: '7px' } }, heroWords(lvl)('Weapons: ' + weaponsSummary(lvl))));
  hero.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('spells', 14) + `Starting spells <small>${spl.length}/5</small>` }),
    chipList(spl, (id) => API.getSpell?.(id), (i) => set({ startSpells: spl.filter((_, j) => j !== i) }, 'Starting spells'), 'No spells'),
    spl.length < 5 && spells.length ? recordSelect(spells, '+ Add a spell card…', (v) => { if (v) set({ startSpells: [...spl, v] }, 'Starting spells'); }) : null));
  return hero;
}
function healthRows(set, st, W) {
  const c = healthControls(healthOf(st), (health, label) => set({ health }, label)), unit = (key) => h('small', {}, c.unit(key));
  return h('div', {}, row(h('span', { class: 'tb-lbl-ico', html: icon('heart', 14) + 'Health' }), c.show), row('Full health', [c.max, unit('max')]), row('A hit takes', [c.hit, unit('hit')]),
    h('p', { class: 'tb-row-note' }, W(c.note)));
}
// how he grows: levels, stats and skills, each with a line of its own (core/levels.js, core/stats.js)
function growRows(own, set, st, lvl) {
  const W = heroWords(lvl), note = (t) => h('p', { class: 'tb-row-note' }, W(t));
  const ICON = { 'Levels and XP': 'star', Stats: 'gauge', Skills: 'spells' }, how = { level: lvl, note, row: (label, ...kids) => row(ICON[label] ? h('span', { class: 'tb-lbl-ico', html: icon(ICON[label], 14) + label }) : label, kids) };
  return [['stats', statsControls, asksForStats], ['skills', skillsControls, asksForSkills], ['levels', levelsControls, asksForLevels]].map(([key, make, why]) => [key, own(key, h('div', {}, make(st, why({ ...lvl, settings: st }), (v, label) => set({ [key]: v }, label), how)))]).sort((a, b) => (b[0] === 'levels') - (a[0] === 'levels')).map((x) => x[1]);
}
const movesOff = (level) => { const m = movesetOf(level, gameMoveset()), isOn = (k) => m.moves?.[k] !== false; return MOVE_NAMES.filter((k) => !isOn(k) || lockedBy(k, isOn)).length; };
// ---------------------------------------------------------------- Lad's moves (level.ext.player)
// Everything about Lad's moves is edited in one window (moves/MovesMenu.js); the panel shows what is set here and opens it.
function movesNodes(ed) {
  const level = ed.store.getLevel(), W = heroWords(level), own = level.ext?.player || {}, m = movesetOf(level, gameMoveset()), n = movesetCounts(own);
  const open = (tab) => openMovesMenu(ed, { scope: 'level', tab }); const isOn = (k) => m.moves?.[k] !== false;
  const off = MOVE_NAMES.filter((k) => !isOn(k) || lockedBy(k, isOn)).length, zones = level.parts.filter((p) => ZONE_TYPES.includes(p.type) && (p.props?.$moves || p.props?.$chains || p.props?.$jumps)).length;
  const chip = (tab, text) => h('button', { class: n[tab] ? 'set' : '', 'data-tip': n[tab] ? 'Changed here' : null, onclick: () => open(tab) }, text);
  const obstruction = h('select', { class: 'tb-select', style: { width: '100%', minWidth: '0' }, onchange: (e) => setLevelMoveset(ed, { ...own, obstruction: e.target.value || undefined }, 'When scenery blocks Lad') });
  for (const [id, label] of [['', 'Use game setting'], ...obstructionChoices]) obstruction.add(new Option(label, id));
  obstruction.value = own.obstruction || '';
  return [
    h('button', { class: 'mv-panel-ruler', 'aria-label': 'Open the jump ruler', 'data-tip': 'Jump ruler', 'data-sub': W('How high and how far Lad jumps here. Open it to change the jumps'), onclick: () => open('ruler') , html: miniRuler(m, level) }),
    h('div', { class: 'mv-panel-sum' }, chip('moves', off ? `${MOVE_NAMES.length - off} of ${MOVE_NAMES.length} moves on` : 'Every move on'), chip('follow', n.follow ? `${n.follow} follow-up${n.follow === 1 ? '' : 's'} changed` : 'Standard follow-ups'), chip('ruler', n.ruler ? `${n.ruler} jump${n.ruler === 1 ? '' : 's'} resized` : 'Standard jumps'), n.extras ? chip('extras', 'Extras changed') : null,
      zones ? h('button', { onclick: () => open('moves') }, `${zones} zone${zones === 1 ? '' : 's'} with other moves`) : null),
    h('button', { class: 'tb-act primary mv-open', 'data-tip': W('Lad’s moves'), 'data-sub': 'Turn moves on and off, choose what may follow what, resize jumps', onclick: () => open('moves'), html: icon('boots', 17) + W(' Open Lad’s moves') }),
    h('div', { class: 'tb-row tb-row-col', style: { marginTop: '12px' } }, h('label', {}, W('When scenery blocks Lad')), roomySelect(obstruction))];
}
function miniRuler(m, level) {
  const size = measureJumps(m, +level.settings?.gravity || 1, gameBalance()), isOn = (k) => m.moves?.[k] !== false, keys = ['jump', 'double', 'triple', 'longJump'].filter((k) => isOn(JUMPS[k].move) && !lockedBy(JUMPS[k].move, isOn));
  const W = 280, R = Math.max(8, ...keys.map((k) => size[k].reach)), A = Math.max(3, ...keys.map((k) => size[k].apex)), s = Math.min((W - 24) / R, 92 / A), H = Math.round(A * s + 30), y0 = H - 18;
  const ticks = Array.from({ length: Math.floor(R / 2) + 1 }, (_, i) => `<text x="${12 + i * 2 * s}" y="${H - 5}">${i * 2}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect y="${y0}" width="${W}" height="${H - y0}" fill="#fff" opacity=".7"/><g font-size="9.5" font-weight="800" text-anchor="middle" fill="#2a3252" font-family="inherit">${ticks}</g>${keys.map((k) => `<path d="M${size[k].path.map(([x, y]) => (12 + x * s).toFixed(1) + ' ' + (y0 - y * s).toFixed(1)).join('L')}" fill="none" stroke="${JUMPS[k].color}" stroke-width="3.2" stroke-linecap="round"/>`).join('')}<circle cx="12" cy="${y0}" r="4" fill="#2a3252"/></svg>`;
}

