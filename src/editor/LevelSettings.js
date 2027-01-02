import {obstructionChoices} from '../gfx/passage.js';
import { sliceList, inSlice, legacyHidden } from '../successor/curation.js';
import {editAreas} from './AreaStudio.js';
// S4 owns. Level settings sections for the property panel (shown when nothing is selected).
// Settings fields written here (all optional; World/Hud/S2/S3 read them with defaults):
//   sky ('day'|'sunset'|'night'|'space'|'nebula'|'neon'|'storm'|'undersea'), gravity (0.2..1.5, default 1),
//   costume (costume id from defineCostume, '' = classic), startPowerup (legacy), startGear: [weaponId] (as many as can be carried, more when he may own more; ids as in
//   defineWeapon, i.e. WITHOUT the 'gear_' part prefix), startSpells: [spellId] (max 5; WITHOUT 'spell_'),
//   objectives: [{type, tag?, count?, time?, label?}], objectiveMode ('all'|'any'), killY, timeLimit, music.
//   coinBonus: { every, give, channel? } what Lad gets each time he has picked up another so many coins (core/coinBonus.js); absent = a heart every 100
//   onDeath: 'checkpoint' (everything goes back to how it was at the checkpoint) | 'keep' (only the hero goes back);
//            absent = 'checkpoint', or 'keep' in match-like modes (play/rewind.js deathRule)
// Wave 3/4 (editor writes, runtime streams read; a missing key = feature off). Names match the systems exactly:
//   clock: {start: 0..24 (hour), speed: 0..10 (0 = frozen)}                       (systems/clock.js)
//   weather: {kind: 'rain'|'snow'|'wind'|'fog'|'storm', intensity 0..1, windDir deg, windSpeed m/s, cold bool} (weather.js; none = key removed)
//   tide: {low, high (m), period (s), start?: 'high', channel?, lowChannel?: 'A'..'H'} (tide.js)   air: true | false | undefined=auto (tide.js)
//   mutators: [ids from systems/mutators.js MUTATORS]   stealth: true (stealth.js)   hostility: undefined | 'teams' | 'ffa' (teams.js)
//   match: {sport: 'soccer'|'kickball'|'hockey'|'hoops', teamSize 1..6, time s, difficulty 1..5} (match.js)
//   hero: '' | hero id from systems/heroes.js HEROES (W7-09; '' = player's saved pick), heroKit: false = no hero starting kit
// V2-08 (Wave 2 game editor) adds:
//   level.ext.player = { feel: 'standard'|'floaty'|'weighty'|'tiny'|'custom', custom: {run, jump, gravity, air}, moves: {<MOVE_NAMES>: false},
//                        air: seconds (0/absent = no air meter), coaching: 'on'|'off'|'first',
//                        wallRefresh: true (wall kicks refill air spin / rollout), tripleTurn: true (chain survives a turn-around) }   (read by PlayerController / swim.js)
//   settings.systems = the Systems & displays list (game/systemsRecord.js). It took over from settings.hud, settings.timer and settings.kits,
//   which are still read.   settings.inherit = 'level': this area uses the level's settings where it has none (game/forPlay.js)
import { CATEGORIES, FRANCHISES, CHANNELS, getFranchise } from '../core/constants.js';
import { shelfOf } from '../systems/rideGroups.js';
import * as OBJ from '../systems/objectives.js';
import * as API from '../systems/api.js';
import { icon } from './icons.js';
import { h, roomySelect } from './dom.js';
import { heroWords } from './heroWords.js';
import { hex, glyph } from './Palette.js';
import { DEATH_RULES, comeBack, matchLike } from '../play/deathRule.js';
import { comeBackControls } from './comeBackSection.js';
import { MUTATORS as RT_MUTATORS } from '../systems/mutators.js';
import { HEROES, PASSIVES, getHero, loadHeroData, DEFAULT_HERO } from '../systems/heroes.js';
// V2-08: Lad's moves (level.ext.player), level goal picker, and the way into the Game Board
import { MOVE_NAMES } from '../play/player/states.js';
import { JUMPS, measureJumps, movesetOf, lockedBy } from '../play/player/moveset.js';
import { openAchievementsMenu, achievementsSummary } from './achievements/AchievementsMenu.js';
import { openWeaponsMenu, weaponsSummary, weaponsNow } from './weapons/WeaponsMenu.js';
import { fitsHim } from '../systems/hands.js';
import { openWardrobeMenu, wardrobeSummary } from './wardrobe/WardrobeMenu.js';
import { openMovesMenu, setLevelMoveset, movesetCounts, gameMoveset, gameBalance, ZONE_TYPES } from './moves/MovesMenu.js';
import { openGameBoard, makeLevelAGame, currentGame, editingLevel, installGameEditor, levelCode } from './game/GameBoard.js';
import { beneath, followsLevel, inForce, levelList, openGame } from './SystemsDisplays.js';
import { areaSection, ownership, scopedSelect } from './scope.js';
import { skySection } from './SkySettings.js';
import { musicSection } from './MusicRoom.js';
import { coinBonus } from '../core/coinBonus.js';
import { coinBonusControls } from './coinBonusControls.js';
import { healthOf } from '../core/health.js';
import { placeLevel } from '../systems/enemyLevels.js';
import { levelsControls } from './levelsControls.js';
import { asksForLevels } from '../core/levels.js';
import { asksForSkills, asksForStats } from '../core/stats.js';
import { skillsControls, statsControls } from './statsControls.js';
import { gameSettings } from '../game/forPlay.js';
import { asksForMap } from '../core/map.js';
import { mapControls } from './mapControls.js';
import { goalFields, kindOptions, madeOf, questControls, rewardRows, sharedGoals } from './goalsControls.js';
import { healthControls } from './healthControls.js';
import { runs } from '../game/systems.js';
import { dyingControls } from './dyingSection.js';
import { mergeDying, ownDying } from '../game/dying.js';
import { deathZoneRow } from './tools/deathZoneTool.js';
import { levelSettingsGroups } from './levelSettingsRegistry.js';

const FALLBACK_OBJECTIVES = [
  { type: 'reach_goal', label: 'Reach the goal', icon: 'star', fields: [] },
  { type: 'collect', label: 'Collect', icon: 'coin', fields: [{ key: 'tag', label: 'What', kind: 'select', options: [['coin', 'Coins'], ['star', 'Stars'], ['key', 'Keys'], ['token', 'Toy tokens']], default: 'coin' }, { key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 999, step: 1, default: 10 }] },
  { type: 'defeat', label: 'Defeat enemies', icon: 'enemies', fields: [{ key: 'tag', label: 'Enemy kind (blank = any)', kind: 'text', default: '' }, { key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 999, step: 1, default: 0 }] },
  { type: 'score', label: 'Score goals', icon: 'sports', fields: [{ key: 'tag', label: 'Goal tag (blank = any)', kind: 'text', default: '' }, { key: 'count', label: 'Points to win', kind: 'number', min: 1, max: 99, step: 1, default: 3 }] },
  { type: 'pins', label: 'Knock down pins', icon: 'sports', fields: [{ key: 'count', label: 'How many (0 = all)', kind: 'number', min: 0, max: 99, step: 1, default: 0 }] },
  { type: 'race', label: 'Race', icon: 'clock', fields: [{ key: 'time', label: 'Time limit (s, 0 = none)', kind: 'number', min: 0, max: 900, step: 5, default: 0 }] },
  { type: 'survive', label: 'Survive', icon: 'heart', fields: [{ key: 'time', label: 'Seconds', kind: 'number', min: 5, max: 900, step: 5, default: 60 }] },
  { type: 'deliver', label: 'Deliver', icon: 'items', fields: [{ key: 'tag', label: 'Item tag (blank = any)', kind: 'text', default: '' }, { key: 'count', label: 'How many', kind: 'number', min: 1, max: 99, step: 1, default: 3 }] },
];
// S2's OBJECTIVE_TYPES may be [{type,label,fields}] or plain strings: normalise defensively
function objectiveTypes() {
  let src = null; try { src = OBJ.OBJECTIVE_TYPES; } catch (e) { src = null; }
  if (!Array.isArray(src) || !src.length) return FALLBACK_OBJECTIVES;
  const out = src.map((t) => {
    if (typeof t === 'string') return FALLBACK_OBJECTIVES.find((f) => f.type === t) || { type: t, label: t.replace(/_/g, ' '), fields: [] };
    if (t && typeof (t.type || t.id) === 'string') { const type = t.type || t.id; const fb = FALLBACK_OBJECTIVES.find((f) => f.type === type); return { ...fb, ...t, type, fields: Array.isArray(t.fields) ? t.fields : fb?.fields || [] }; }
    return null;
  }).filter(Boolean);
  return out.length ? out : FALLBACK_OBJECTIVES;
}
const list = (fn) => { try { const r = fn?.(); return Array.isArray(r) ? r.filter((x) => x && x.id) : []; } catch (e) { return []; } };
const frOrder = (a, b) => FRANCHISES.findIndex((f) => f.id === a.franchise) - FRANCHISES.findIndex((f) => f.id === b.franchise) || String(a.label).localeCompare(String(b.label));

function row(label, ctl, cls = '') { const own = ctl?.classList?.contains('tb-inherits'); return h('div', { class: 'tb-row ' + (own ? 'tb-row-col ' : '') + cls }, h('label', {}, label), h('div', { class: 'tb-ctl' }, own ? roomySelect(ctl) : ctl)); }
function sec(title, ...kids) { return h('div', { class: 'tb-sec' }, h('div', { class: 'tb-sec-title' }, title), ...kids); }
function slider({ min, max, step, value, fmt = (v) => String(v), onLive, onCommit }) {
  const out = h('b', { class: 'tb-slider-val' }, fmt(value));
  const pct = (x) => ((x - min) / (max - min)) * 100 + '%';
  const r = h('input', { class: 'tb-range', type: 'range', min, max, step, value });
  r.style.setProperty('--p', pct(value));
  r.addEventListener('input', () => { out.textContent = fmt(+r.value); r.style.setProperty('--p', pct(+r.value)); onLive?.(+r.value); });
  r.addEventListener('change', () => onCommit(+r.value));
  return [r, out];
}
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

const SKY_KEYS = ['sky', 'skybox', 'time', 'clock', 'calendar', 'weather']; // the Sky settings section goes back to the level's as one
// what a level with no hero of its own means: in a game players only bring their saved hero when the maker allows it
const heroUnset = () => { const g = openGame(); return g && !g.options?.playerChanges ? 'Not set (Lad)' : 'Player\u2019s pick'; };
export function levelSettingsSections(ui, ed, startPowerupPicker, powerupList) {
  const lvl = ed.store.getLevel(); const st = inForce(lvl); // what is in force: the area's own, else the level's, else the game's
  const own = ownership(ed, lvl);
  const set = (patch, label) => ed.setSettings(patch, label);
  const out = [];
  const here = areaSection(ed, lvl, sec); if (here) out.push(here);
  // ---- Level
  const nm = h('input', { class: 'tb-text', type: 'text', value: lvl.name, maxlength: 60, onchange: (e) => ed.setName(e.target.value), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
  const g = typeof st.gravity === 'number' ? st.gravity : 1;
  const gNote = h('p', { class: 'tb-row-note' }, gravityNote(g));
  const grav = slider({ min: 0.2, max: 1.5, step: 0.05, value: g, fmt: (v) => '×' + (+v).toFixed(2).replace(/0$/, ''), onLive: (v) => { gNote.textContent = gravityNote(v); }, onCommit: (v) => set({ gravity: Math.abs(v - 1) < 1e-3 ? 1 : +v.toFixed(2) }, 'Gravity') });
  const lookSel = scopedSelect(ed, lvl, 'look', [['handheld', 'Handheld'], ['console', 'Console']], 'Look', 'handheld');
  lookSel.dataset.tip = 'Handheld: crisp pixels and flat colour, like a handheld console. Console: full resolution, smooth edges, a gentle tone curve.';
  out.push(sec('Level', row('Name', nm), row('Look', lookSel),
    own('gravity', h('div', {}, row(h('span', { class: 'tb-lbl-ico', html: icon('gravity', 14) + 'Gravity' }), grav), gNote)),
    deathZoneRow(ed),
    own('timeLimit', h('div', {}, row('Time limit', ui.controlNum({ min: 0, max: 600, step: 10 }, st.timeLimit ?? 0, (v) => set({ timeLimit: v }, 'Time limit'))),
      h('p', { class: 'tb-row-note' }, (st.timeLimit ?? 0) > 0 ? `${st.timeLimit} seconds to finish` : 'In seconds. 0 = no timer'))),
    own('enemyLevel', h('div', {}, row('Enemy level', ui.controlNum({ min: 0, max: 50, step: 1, int: true, zero: 'Auto' }, placeLevel(st, lvl.ext), (v) => set({ enemyLevel: v }, 'Enemy level'))),
      h('p', { class: 'tb-row-note' }, heroWords(lvl)(placeLevel(st, lvl.ext) ? `Enemies here are level ${placeLevel(st, lvl.ext)}, unless their own panel says otherwise` : 'Auto = enemies follow Lad\u2019s level')))),
    own('foeTurns', h('div', {}, row('Foes at once', ui.controlNum({ min: 0, max: 8, step: 1 }, st.foeTurns ?? 0, (v) => set({ foeTurns: v }, 'Foes at once'))),
      h('p', { class: 'tb-row-note' }, (st.foeTurns ?? 0) > 0 ? `At most ${st.foeTurns} go for the hero at once. The rest circle and wait` : '0 = they all come at once'))),
    own('foeAlarm', h('div', {}, row('Foes call for help', ui.controlNum({ min: 0, max: 15, step: 1 }, st.foeAlarm ?? 5, (v) => set({ foeAlarm: v }, 'Foes call for help'))),
      h('p', { class: 'tb-row-note' }, (st.foeAlarm ?? 5) > 0 ? `Hitting a foe alerts others within ${st.foeAlarm ?? 5} m. A slap while tiptoeing alerts nobody` : '0 = foes ignore a fight beside them'))),
    own('music', row('Music', ui.controlBool(st.music ?? true, (v) => set({ music: v }, v ? 'Music on' : 'Music off'))))));
  out.push(own(['onDeath', 'comeBack'], deathSection(ed, set, { ...lvl, settings: st })), dyingSection(ed, lvl, set));
  out.push(own(SKY_KEYS, skySection(ui, ed, { ...lvl, settings: st }, st))); // look, skybox, time, days, weather, dates
  out.push(sec('Areas & travel',h('button',{class:'tb-act tb-areas',onclick:()=>editAreas(ed)},lvl.ext?.atlas?.rooms?.find(r=>r.id===lvl.ext.atlas.current)?.label||'Manage areas…')));
  out.push(sec('Scenery loading',row('Streaming',h('select',{class:'tb-select',onchange:e=>set({streaming:e.target.value},'Scenery loading')},
    [['auto','Automatic'],['always','Stream'],['off','All at once']].map(([value,title])=>h('option',{value,selected:(st.streaming||'auto')===value},title)))),
    h('p',{class:'tb-row-note'},'Automatic streams large maps during play. Distant events and collisions stay active.')));
  out.push(musicSection(ed,lvl,h,row,sec));
  // ---- V2-08 Game (part of a game? make it one)
  out.push(gameSection(ui, ed));
  // ---- Hero (costume + starting loadout)
  const gear = Array.isArray(st.startGear) ? st.startGear : []; const spl = Array.isArray(st.startSpells) ? st.startSpells : [];
  // legacy library off: only the slice's weapons and spells, no legacy-world costumes or heroes (values already set stay)
  const costumes = sliceList('costume', list(API.allCostumes), st.costume);
  const weapons = sliceList('weapon', list(API.allWeapons)); const spells = sliceList('spell', list(API.allSpells));
  const hero = [];
  // W7-09 Hero Roster: starting hero ('' = the player's saved pick), hero kit toggle, Costume Workshop
  const curHero = getHero(st.hero)?.id || '';
  const heroSel = scopedSelect(ed, lvl, 'hero', [['', heroUnset()], ...HEROES.filter((x) => x.id === curHero || inSlice('hero', x.id)).map((x) => [x.id, `${x.name} \u00b7 ${PASSIVES[x.passive]?.label || 'Classic'}`])], 'Starting hero');
  hero.push(row(h('span', { class: 'tb-lbl-ico', html: icon('star', 14) + 'Starting hero' }), heroSel));
  { const hr = getHero(curHero) || getHero(loadHeroData().hero) || getHero(DEFAULT_HERO); const pa = PASSIVES[hr?.passive] || PASSIVES.none;
    hero.push(h('p', { class: 'tb-row-note' }, curHero ? `${hr.name}: ${pa.label} (${pa.text}).` : openGame() && !openGame().options?.playerChanges ? 'Players start as Lad and can swap at Hero Pedestals. The game\u2019s own page can set a hero for every level, or let players bring theirs.' : `Players start as their saved hero (yours: ${hr.name}, ${pa.label}). Lad has the classic feel; swap heroes in play at Hero Pedestals.`)); }
  hero.push(own('health', healthRows(set, st, runs('rpg', lvl, st), heroWords(lvl))));
  hero.push(...growRows(own, set, st, runs('rpg', lvl, st), lvl));
  hero.push(own('heroKit', row('Hero kit', ui.controlBool(st.heroKit !== false, (v) => set({ heroKit: v }, v ? 'Hero kit on' : 'Hero kit off')))));
  hero.push(h('button', { class: 'tb-act primary', style: { width: '100%', marginTop: '6px' }, 'data-tip': heroWords(lvl)('Lad\u2019s wardrobe'), 'data-sub': heroWords(lvl)('What he wears, outfits with weapons and spells, and when he can change'), html: icon('costume', 15) + heroWords(lvl)(' Lad\u2019s wardrobe\u2026'), onclick: () => openWardrobeMenu(ed, { scope: 'level' }) }), h('p', { class: 'tb-row-note' }, wardrobeSummary(lvl)));
  hero.push(row(h('span', { class: 'tb-lbl-ico', html: icon('costume', 14) + 'Costume' }), costumes.length
    ? scopedSelect(ed, lvl, 'costume', [['', 'Classic hero'], ...[...costumes].sort(frOrder).map((c) => [c.id, c.label || c.id])], 'Costume')
    : h('small', { class: 'tb-loadempty' }, 'Classic hero (no costumes yet)')));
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
  out.push(sec('Hero', ...hero));
  // ---- Lad's moves (level.ext.player)
  out.push(heroMovesSection(ui, ed, lvl));
  // ---- World (clock, weather, tide) + mutators + match/race
  out.push(...worldSections(ui, ed, st, own));
  // ---- Goals (objectives)
  out.push(objectivesSection(ui, ed, st));
  out.push(own('coinBonus', coinSection(set, st, powerupList?.() || [])));
  out.push(own('map', sec('Map', ...mapControls(st, asksForMap({ ...lvl, settings: st }), (map, label) => set({ map }, label), { level: lvl, row, note: (t) => h('p', { class: 'tb-row-note' }, t) }))));
  out.push(sec('Achievements', h('button', { class: 'tb-act', style: { width: '100%' }, 'data-open': 'achievements', 'data-tip': 'Achievements', 'data-sub': 'Stickers the player can earn. Rules give them', html: icon('trophy', 15) + ' Achievements\u2026', onclick: () => openAchievementsMenu(ed) }), h('p', { class: 'tb-row-note', style: { marginTop: '7px' } }, achievementsSummary(ed))));
  // ---- the one list of game systems and on-screen displays (SystemsDisplays.js)
  out.push(own('systems', sec('Systems & displays', levelList(ui, ed))));
  // ---- W4K: groups registered by kits (src/editor/levelSettingsRegistry.js)
  out.push(...registeredSections(ui, ed, lvl, st));
  // ---- In this level
  const counts = {}, frc = {};
  for (const p of lvl.parts) { const d = ed.def(p.type); const c = shelfOf(d) || 'other'; counts[c] = (counts[c] || 0) + 1; const f = d?.franchise; if (f) frc[f] = (frc[f] || 0) + 1; }
  out.push(sec('In this level', h('div', { class: 'tb-stats' }, CATEGORIES.filter((c) => counts[c.id]).map((c) => h('button', { class: 'tb-stat', 'data-tip': `Select all ${c.label.toLowerCase()}`, 'data-sub': 'and fly the camera to them', html: `${icon(ui.catStyle(c.id).icon, 18)}<b>${counts[c.id]}</b>${c.label}`, onclick: () => ed.selectCategory(c.id) })),
    lvl.parts.length ? null : h('div', { class: 'tb-stat', style: { gridColumn: '1/-1' } }, 'No parts yet')),
  Object.keys(frc).length ? h('div', { class: 'tb-frstats' }, FRANCHISES.filter((f) => frc[f.id]).map((f) => h('button', { class: 'tb-frstat', style: { '--fr': hex(f.color) }, 'data-tip': f.label, 'data-sub': `${frc[f.id]} parts • click to select them`, onclick: () => ed.selectFranchise?.(f.id) }, h('i', {}, glyph(f)), h('b', {}, String(frc[f.id]))))) : null));
  return out;
}
function healthRows(set, st, rpg, W) {
  const c = healthControls(healthOf(st), (health, label) => set({ health }, label)), unit = (key) => h('small', {}, c.unit(key));
  return h('div', {}, row(h('span', { class: 'tb-lbl-ico', html: icon('heart', 14) + 'Health' }), c.show), row('Full health', [c.max, unit('max')]), row('A hit takes', [c.hit, unit('hit')]),
    h('p', { class: 'tb-row-note' }, W(rpg ? 'RPG is on here, so Lad has its HP instead. These come back when RPG is off.' : c.note)));
}
// how he grows: levels, stats and skills, each with a line of its own (core/levels.js, core/stats.js)
function growRows(own, set, st, rpg, lvl) {
  const W = heroWords(lvl), note = (t) => h('p', { class: 'tb-row-note' }, W(t)); if (rpg) return [note('RPG is on here, with levels, stats and skills of its own: they are set there.')];
  const ICON = { 'Levels and XP': 'star', Stats: 'gauge', Skills: 'spells' }, how = { level: lvl, note, row: (label, ...kids) => row(ICON[label] ? h('span', { class: 'tb-lbl-ico', html: icon(ICON[label], 14) + label }) : label, kids) };
  return [['stats', statsControls, asksForStats], ['skills', skillsControls, asksForSkills], ['levels', levelsControls, asksForLevels]].map(([key, make, why]) => [key, own(key, h('div', {}, make(st, why({ ...lvl, settings: st }), (v, label) => set({ [key]: v }, label), how)))]).sort((a, b) => (b[0] === 'levels') - (a[0] === 'levels')).map((x) => x[1]);
}
function coinSection(set, st, powers) {
  const c = coinBonusControls(coinBonus(st), (coins, label) => set({ coinBonus: coins }, label), powers);
  return sec('Coins', row('Bonus', c.what), c.every && row('Every', [c.every, h('small', {}, 'coins')]), c.channel && row('Channel', c.channel), h('p', { class: 'tb-row-note' }, c.note));
}
function gravityNote(g) { return g < 0.45 ? 'Floaty: big moon jumps' : g < 0.8 ? 'Low gravity (space levels use ×0.6)' : g > 1.25 ? 'Heavy: short, snappy jumps' : g > 1.02 ? 'A little heavier than normal' : 'Normal gravity'; }

const goalsOpen = new Set(); // whose "More" is open
function objectivesSection(ui, ed, st) {
  const types = objectiveTypes(), level = ed.store.getLevel(), goals = st.goals || {}, REP = OBJ.REPORTED_TYPES || {};
  const objs = Array.isArray(st.objectives) ? st.objectives : [], mode = st.objectiveMode === 'any' ? 'any' : 'all';
  const save = (list, label = 'Goals', more = {}) => ed.setSettings({ objectives: list, ...more }, label);
  const patchAt = (i, patch, label = 'Edit goal') => save(objs.map((o, j) => { if (j !== i) return o; const n = { ...o, ...patch }; for (const k in patch) if (patch[k] === undefined || patch[k] === '') delete n[k]; return n; }), label);
  const how = { level, st, ed, def: (t) => ed.registry?.getDef?.(t), own: { goals: level.settings?.goals, quests: level.settings?.quests }, below: gameSettings(openGame()), put: (k, map, label) => ed.setSettings({ [k]: map }, label), note: (t) => h('p', { class: 'tb-row-note' }, t) };
  const pick = (opts, v, label, on) => h('select', { class: 'tb-select', 'aria-label': label, onchange: (e) => on(e.target.value) }, opts.map(([k, t]) => h('option', { value: k, selected: k === (v || '') }, t)));
  const F = (label, ...kids) => h('div', { class: 'gl-f' }, h('span', {}, label), ...kids), text = (v, label, on, ph = '') => h('input', { class: 'tb-text', type: 'text', value: v || '', placeholder: ph, 'aria-label': label, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => on(e.target.value.trim()) });
  const CH = 'ABCDEFGH'.split('').map((c) => [c, 'Channel ' + c]);
  const rows = objs.map((o, i) => {
    const listed = types.find((t) => t.type === o.type), seen = OBJ.goalOf(o, goals);
    // goals that a game system reports (golf, party, garage: REPORTED_TYPES) are set by showcases: shown, not changed
    const sys = o.goal || listed ? null : (REP[o.type] || String(o.type || 'Custom goal').replace(/_/g, ' ')), K = o.goal ? { icon: 'target', blurb: seen ? OBJ.describeObjective({ ...seen, count: seen.count || 1 }) + '. It is set under \u201cGoals for several places\u201d.' : 'This goal is gone.' } : listed || { icon: 'target', blurb: 'Set by this level\u2019s game system, so it cannot be changed here.' };
    const kind = sys ? h('span', { class: 'tb-select tb-obj-type tb-obj-fixed', 'data-tip': sys, style: { display: 'inline-flex', alignItems: 'center', opacity: 0.85, cursor: 'default' } }, sys)
      : h('select', { class: 'tb-select tb-obj-type', 'aria-label': 'Goal ' + (i + 1), onchange: (e) => { const { optional, activate, rewards, sparks, reward, survives, once } = o, keep = { optional, activate, rewards, sparks, reward, survives, once }; for (const k in keep) if (!keep[k]) delete keep[k]; save(objs.map((x, j) => (j === i ? { ...madeOf(e.target.value), ...keep } : x)), 'Goal type'); } }, kindOptions(goals, types)); if (!sys) kind.value = o.goal ? 'goal:' + o.goal : o.type;
    const old = { ...(o.sparks > 0 && { sparks: o.sparks }), ...(o.reward && { channel: o.reward }) }, gets = { ...old, ...o.rewards }, key = i + ':' + (o.goal || o.type);
    const more = h('details', { class: 'gl-one', open: goalsOpen.has(key), ontoggle: (e) => { if (e.target.open) goalsOpen.add(key); else goalsOpen.delete(key); } }, h('summary', {}, h('b', {}, 'More'), h('small', {}, [o.optional && o.optional !== 'no' ? 'not needed to win' : '', OBJ.rewardText(gets).join(', ')].filter(Boolean).join('; '))), h('div', { class: 'gl-in' },
      F('Words on screen', text(o.label, 'Words on screen', (label) => patchAt(i, { label }), seen ? OBJ.describeObjective({ ...seen, label: '', count: seen.count || 1 }) : '')), F('To win', pick([['', 'Needed'], ['yes', 'Not needed']], o.optional && o.optional !== 'no' ? 'yes' : '', 'To win', (optional) => patchAt(i, { optional }))), F('Starts', pick([['', 'With the level'], ...CH.map(([c, t]) => [c, `When ${t.toLowerCase()} turns on`]), ['story', 'When a talk or rule starts it']], o.activate, 'Starts', (activate) => patchAt(i, { activate }))),
      F('After dying', pick([['', 'As the level says'], ['yes', 'Progress stays'], ['no', 'It starts again']], o.survives, 'After dying', (survives) => patchAt(i, { survives }))), o.goal ? F('Earlier progress', pick([['', 'Does not count'], ['yes', 'Counts']], o.earlier ? 'yes' : '', 'Earlier progress', (v) => patchAt(i, { earlier: v === 'yes' || undefined }))) : null,
      o.group ? F('Part of quest', text(o.group, 'Part of quest', (group) => patchAt(i, { group }))) : null, o.group ? F('Its steps', pick([['', 'All at once'], ['yes', 'One after another']], o.seq ? 'yes' : '', 'Its steps', (seq) => patchAt(i, { seq }))) : null,
      h('p', { class: 'gl-h' }, 'Rewards'), ...rewardRows(gets, (rewards, label) => patchAt(i, { rewards, sparks: undefined, reward: undefined }, label), how), Object.keys(gets).length ? F('Given', pick([['', 'Every time'], ['yes', 'Only the first time']], o.once ? 'yes' : '', 'Given', (v) => patchAt(i, { once: v === 'yes' || undefined }))) : null,
      !o.goal && listed && !['reach_goal', 'race'].includes(o.type) ? h('button', { class: 'tb-act', 'data-goal': 'share', onclick: () => { const def = {}; for (const k of ['type', ...(listed.fields || []).map((f) => f.key)]) if (o[k] !== undefined) def[k] = o[k]; const name = o.label || listed.label; let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'goal'; while (goals[id]) id += '2'; const rest = Object.fromEntries(Object.entries(o).filter(([k]) => !(k in def))); save(objs.map((x, j) => (j === i ? { ...rest, goal: id } : x)), 'Use a goal in several places', { goals: { ...level.settings?.goals, [id]: { ...def, name } } }); } }, 'Use this goal in several places') : null));
    return h('div', { class: 'tb-obj' }, h('div', { class: 'tb-obj-head' }, h('span', { class: 'tb-obj-num' }, String(i + 1)), h('span', { class: 'tb-obj-ico', html: icon(K.icon || 'target', 16) }), kind,
      h('button', { class: 'tb-x tb-obj-up', 'data-tip': 'Move up', disabled: i === 0, html: icon('up', 14), onclick: () => { const l = [...objs]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; save(l, 'Reorder goals'); } }),
      h('button', { class: 'tb-x', 'data-tip': 'Remove goal', html: icon('trash', 15), onclick: () => save(objs.filter((_, j) => j !== i), 'Remove goal') })),
    K.blurb ? h('p', { class: 'tb-obj-blurb' }, K.blurb) : null, o.goal || sys ? null : h('div', { class: 'gl-in', style: { padding: 0 } }, goalFields(o, (p, label) => patchAt(i, p, label), how)), more);
  });
  const add = h('select', { class: 'tb-select tb-obj-add', 'data-goal': 'add', 'aria-label': 'Add a goal', onchange: (e) => { const v = e.target.value; if (!v) return; const n = REP[v] && !types.some((t) => t.type === v) ? { type: v, count: 1 } : madeOf(v); save([...objs, n], 'Add goal'); } },
    h('option', { value: '', selected: true }, '+ Add a goal\u2026'), kindOptions(goals, types), h('optgroup', { label: 'Goals of mini-games' }, Object.entries(REP).map(([k, l]) => h('option', { value: k }, l))));
  const quests = Object.values(st.quests || {}).filter(Boolean).length;
  return sec('Goals',
    objs.length > 1 ? h('div', { class: 'tb-seg tb-obj-mode' }, [['all', 'All goals'], ['any', 'Any one goal']].map(([m, l]) => h('button', { class: mode === m ? 'on' : '', onclick: () => ed.setSettings({ objectiveMode: m }, 'Goal mode') }, l))) : null,
    rows.length ? rows : h('p', { class: 'tb-row-note tb-obj-none' }, 'No goals set: touching the Goal Star wins. Add goals for races, sports, collecting and more.'),
    objs.length < 12 ? add : null, h('p', { class: 'gl-h', 'data-goals': 'quests' }, quests ? `Quests (${quests})` : 'Quests'), ...questControls(how), h('p', { class: 'gl-h', 'data-goals': 'shared' }, 'Goals for several places'), ...sharedGoals(how));
}

// ---------------------------------------------------------------- Wave 3 world settings
const FALLBACK_MUTATORS = [
  ['lowGrav', 'Low gravity', 'Floaty moon jumps'], ['bigHeads', 'Big heads', 'Everyone gets a giant head'], ['bouncy', 'Bouncy', 'Everything bounces more'],
  ['oneHit', 'One hit', 'Any hit is a knockout'], ['mirror', 'Mirror', 'Left is right, right is left'], ['coinsplosion', 'Coinsplosion', 'Enemies burst into coins'],
  ['giantEnemies', 'Giant enemies', 'Foes are super-sized'], ['tinyPlayer', 'Tiny hero', 'The hero is pocket-sized'],
];
// the runtime list (systems/mutators.js) is the source of truth for ids; [id, label, blurb]
export const MUTATORS = (() => { try { if (Array.isArray(RT_MUTATORS) && RT_MUTATORS.length) return RT_MUTATORS.map((m) => [m.id, m.label, m.blurb || '']); } catch (e) {} return FALLBACK_MUTATORS; })();
export const HOSTILITY = [['default', 'Player', 'Enemies only chase you (classic)', 'heart'], ['teams', 'Franchise wars', 'Each franchise is a team: rival franchises fight each other', 'flag'], ['ffa', 'Free-for-all', 'Every enemy for itself', 'enemies']];
export const MATCH_SPORTS = [['soccer', 'Soccer'], ['kickball', 'Kickball'], ['hockey', 'Hockey'], ['hoops', 'Hoops']];
function toggleRow(label, iconName, on, onToggle, tip) {
  return h('div', { class: 'tb-row tb-row-toggle' }, h('label', { class: 'tb-lbl-ico', html: icon(iconName, 14) + label, 'data-tip': tip || null }),
    h('div', { class: 'tb-ctl' }, h('button', { class: 'tb-toggle' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': label, 'data-tip': label + (on ? ': on' : ': off'), 'data-sub': on ? 'Click to turn off' : 'Click to turn on', onclick: () => onToggle(!on) })));
}
function worldSections(ui, ed, st, own) {
  const set = (patch, label) => ed.setSettings(patch, label);
  const obj = (k) => (st[k] && typeof st[k] === 'object' && !Array.isArray(st[k]) ? st[k] : null);
  const patchObj = (k, patch, label) => set({ [k]: { ...(obj(k) || {}), ...patch } }, label);
  const out = [];
  const tide = obj('tide'), world = [];
  // tide
  world.push(own('tide', toggleRow('Rising tide', 'water', !!tide, (v) => set({ tide: v ? { low: -1, high: 2, period: 60 } : undefined }, v ? 'Tide on' : 'Tide off'), 'A sea level that rises and falls over the whole level')));
  if (tide) {
    world.push(row('Low water', ui.controlNum({ min: -20, max: 40, step: 0.5 }, tide.low ?? -1, (v) => patchObj('tide', { low: v }, 'Low tide'))));
    world.push(row('High water', ui.controlNum({ min: -20, max: 60, step: 0.5 }, tide.high ?? 2, (v) => patchObj('tide', { high: v }, 'High tide'))));
    world.push(row('Cycle', slider({ min: 10, max: 300, step: 5, value: tide.period ?? 60, fmt: (v) => v + ' s', onCommit: (v) => patchObj('tide', { period: v }, 'Tide cycle') })));
    world.push(row('Starts at', h('div', { class: 'tb-seg' }, [['low', 'Low'], ['high', 'High']].map(([id, l]) => h('button', { class: (tide.start === 'high' ? 'high' : 'low') === id ? 'on' : '', onclick: () => patchObj('tide', { start: id === 'high' ? 'high' : undefined }, 'Tide start') }, l)))));
    const chSel = (key, none, tip, label) => h('select', { class: 'tb-select', 'data-tip': tip, onchange: (e) => patchObj('tide', { [key]: e.target.value || undefined }, label) },
      h('option', { value: '', selected: !tide[key] }, none), CHANNELS.map((c) => h('option', { value: c, selected: tide[key] === c }, 'Channel ' + c)));
    world.push(row('High on', chSel('channel', 'None (always cycles)', 'Optional: a switch on this channel forces high tide', 'Tide channel')));
    world.push(row('Low on', chSel('lowChannel', 'None', 'Optional: a switch on this channel forces low tide', 'Low tide channel')));
    if ((tide.high ?? 2) <= (tide.low ?? -1)) world.push(h('p', { class: 'tb-row-note tb-warnnote' }, 'High water should be above low water.'));
  }
  const air = st.air === true ? 'on' : st.air === false ? 'off' : 'auto';
  world.push(row(h('span', { class: 'tb-lbl-ico', html: icon('drop', 14) + 'Air meter' }), h('div', { class: 'tb-seg', 'data-tip': 'Holding your breath under water', 'data-sub': 'Auto: only with a rising tide' },
    [['auto', 'Auto'], ['on', 'Always'], ['off', 'Never']].map(([id, l]) => h('button', { class: air === id ? 'on' : '', onclick: () => set({ air: id === 'on' ? true : id === 'off' ? false : undefined }, 'Air meter: ' + l) }, l)))));
  out.push(sec('World', ...world));
  // rules: hostility (systems/teams.js settings.hostility). Stealth is a row of Systems & displays
  const rules = [];
  const hostRaw = typeof st.hostility === 'string' ? st.hostility.toLowerCase() : st.hostility === true ? 'teams' : 'default';
  const host = ['teams', 'war', 'on'].includes(hostRaw) ? 'teams' : ['ffa', 'all', 'chaos'].includes(hostRaw) ? 'ffa' : 'default';
  const custom = st.hostility && typeof st.hostility === 'object';
  rules.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('enemies', 14) + 'Who fights whom' }),
    h('div', { class: 'tb-hostility' }, HOSTILITY.filter(([id]) => id !== 'teams' || host === 'teams' || !legacyHidden()).map(([id, label, tip, ic]) => h('button', { class: !custom && host === id ? 'on' : '', 'data-tip': label, 'data-sub': tip, onclick: () => set({ hostility: id === 'default' ? undefined : id }, 'Hostility: ' + label), html: icon(ic, 16) + `<span>${label}</span>` }))),
    custom ? h('p', { class: 'tb-row-note' }, 'Custom team pairs are set (from a template); pick a mode to replace them.') : null));
  out.push(own('hostility', sec('Rules', ...rules)));
  // mutators
  const muts = Array.isArray(st.mutators) ? st.mutators : [];
  const togMut = (id) => { const n = muts.includes(id) ? muts.filter((m) => m !== id) : [...muts, id]; set({ mutators: n.length ? n : undefined }, 'Mutators'); };
  out.push(own('mutators', sec('Mutators', h('div', { class: 'tb-mutators' }, MUTATORS.map(([id, label, tip]) => h('button', { class: 'tb-mut' + (muts.includes(id) ? ' on' : ''), 'data-tip': label, 'data-sub': tip, 'aria-pressed': String(muts.includes(id)), onclick: () => togMut(id) }, label))),
    h('div', { class: 'tb-mut-foot' }, h('small', {}, muts.length ? `${muts.length} active` : 'Silly rules for the whole level'),
      h('button', { class: 'tb-act tb-mut-dice', 'data-tip': 'Roll the mutator dice', 'data-sub': 'Picks two random mutators', onclick: () => { const pool = MUTATORS.map((m) => m[0]).sort(() => Math.random() - 0.5); set({ mutators: pool.slice(0, 2) }, 'Mutator dice'); ed.sound?.('stamp'); }, html: icon('dice', 16) + 'Roll' }),
      muts.length ? h('button', { class: 'tb-act', onclick: () => set({ mutators: undefined }, 'Clear mutators') }, 'Clear') : null))));
  // match & race
  const match = obj('match'); const games = [];
  games.push(toggleRow('Team match', 'sports', !!match, (v) => set({ match: v ? { sport: 'soccer', teamSize: 3, time: 180, difficulty: 3 } : undefined }, v ? 'Match on' : 'Match off'), 'AI teammates and rivals play a match on your pitch'));
  if (match) {
    games.push(h('div', { class: 'tb-seg tb-match-sport' }, MATCH_SPORTS.map(([id, l]) => h('button', { class: (match.sport || 'soccer') === id ? 'on' : '', onclick: () => patchObj('match', { sport: id }, 'Match sport') }, l))));
    games.push(row('Team size', slider({ min: 1, max: 6, step: 1, value: match.teamSize ?? 3, fmt: (v) => `${v} v ${v}`, onCommit: (v) => patchObj('match', { teamSize: v }, 'Team size') })));
    games.push(row('Match time', slider({ min: 30, max: 900, step: 30, value: match.time ?? 180, fmt: (v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`, onCommit: (v) => patchObj('match', { time: v }, 'Match time') })));
    const DIFF = ['', 'Rookie', 'Easy', 'Fair', 'Tough', 'Pro'];
    games.push(row('Rival skill', slider({ min: 1, max: 5, step: 1, value: match.difficulty ?? 3, fmt: (v) => DIFF[v] || String(v), onCommit: (v) => patchObj('match', { difficulty: v }, 'Rival skill') })));
    games.push(h('p', { class: 'tb-row-note' }, 'Needs a Match Controller part: these settings override its props.'));
  }
  games.push(h('p', { class: 'tb-row-note' }, 'For a race, place a Race Start Gate: laps and rivals are set on the gate.'));
  out.push(own('match', sec('Match & race', ...games)));
  return out;
}


// ---------------------------------------------------------------- V2-08 Game section
function gameSection(ui, ed) {
  try { installGameEditor(ed); } catch (e) {}
  const g = currentGame(); const id = editingLevel();
  if (g && id && g.levels[id]) {
    return sec('Game', h('p', { class: 'tb-row-note', style: { marginTop: 0 } }, `This level is ${levelCode(id) || 'part'} of “${g.title}”. Changes are saved into the game as you build.`),
      h('div', { class: 'tb-gamebtns', style: { display: 'flex', gap: '6px' } },
        h('button', { class: 'tb-act primary', style: { flex: 1 }, 'data-tip': 'Game Board', 'data-key': 'Esc', 'data-sub': 'Worlds, unlocks, title screen', onclick: () => openGameBoard(ed), html: icon('grid', 15) + ' Game Board' }),
        h('button', { class: 'tb-act', 'data-tip': 'Game Doctor', onclick: () => openGameBoard(ed, { sheet: 'doctor' }), html: icon('warn', 15) + ' Doctor' })));
  }
  return sec('Game', h('p', { class: 'tb-row-note', style: { marginTop: 0 } }, 'Turn this level into the first level of a whole game: add worlds, a hub, unlocks and a title screen around it.'),
    h('div', { class: 'tb-gamebtns', style: { display: 'flex', gap: '6px' } },
      h('button', { class: 'tb-act primary', style: { flex: 1 }, 'data-tip': 'Make this a game', 'data-sub': 'This level becomes 1-1 of World 1', onclick: () => makeLevelAGame(ed), html: icon('sparkle', 15) + ' Make this a game' }),
      h('button', { class: 'tb-act', 'data-tip': g ? 'Open ' + g.title : 'Library', 'data-sub': g ? 'Back to the Game Board' : 'Your games, starters and game codes', onclick: () => openGameBoard(ed), html: icon('folder', 15) + (g ? ' Board' : ' Library') })));
}

// ---------------------------------------------------------------- Lad's moves (level.ext.player)
// Everything about Lad's moves is edited in one window (moves/MovesMenu.js); the panel shows what is set here and opens it.
function heroMovesSection(ui, ed, lvl) {
  const level = ed.store.getLevel(), W = heroWords(level), own = level.ext?.player || {}, m = movesetOf(level, gameMoveset()), n = movesetCounts(own);
  const open = (tab) => openMovesMenu(ed, { scope: 'level', tab }); const isOn = (k) => m.moves?.[k] !== false;
  const off = MOVE_NAMES.filter((k) => !isOn(k) || lockedBy(k, isOn)).length, zones = level.parts.filter((p) => ZONE_TYPES.includes(p.type) && (p.props?.$moves || p.props?.$chains || p.props?.$jumps)).length;
  const chip = (tab, text) => h('button', { class: n[tab] ? 'set' : '', 'data-tip': n[tab] ? 'Changed here' : null, onclick: () => open(tab) }, text);
  const obstruction = h('select', { class: 'tb-select', style: { width: '100%', minWidth: '0' }, onchange: (e) => setLevelMoveset(ed, { ...own, obstruction: e.target.value || undefined }, 'When scenery blocks Lad') });
  for (const [id, label] of [['', 'Use game setting'], ...obstructionChoices]) obstruction.add(new Option(label, id));
  obstruction.value = own.obstruction || '';
  return sec(W('Lad’s moves'),
    h('button', { class: 'mv-panel-ruler', 'aria-label': 'Open the jump ruler', 'data-tip': 'Jump ruler', 'data-sub': W('How high and how far Lad jumps here. Open it to change the jumps'), onclick: () => open('ruler') , html: miniRuler(m, level) }),
    h('div', { class: 'mv-panel-sum' }, chip('moves', off ? `${MOVE_NAMES.length - off} of ${MOVE_NAMES.length} moves on` : 'Every move on'), chip('follow', n.follow ? `${n.follow} follow-up${n.follow === 1 ? '' : 's'} changed` : 'Standard follow-ups'), chip('ruler', n.ruler ? `${n.ruler} jump${n.ruler === 1 ? '' : 's'} resized` : 'Standard jumps'), n.extras ? chip('extras', 'Extras changed') : null,
      zones ? h('button', { onclick: () => open('moves') }, `${zones} zone${zones === 1 ? '' : 's'} with other moves`) : null),
    h('button', { class: 'tb-act primary mv-open', 'data-tip': W('Lad’s moves'), 'data-sub': 'Turn moves on and off, choose what may follow what, resize jumps', onclick: () => open('moves'), html: icon('boots', 17) + W(' Open Lad’s moves') }),
    h('div', { class: 'tb-row tb-row-col', style: { marginTop: '12px' } }, h('label', {}, W('When scenery blocks Lad')), roomySelect(obstruction)));
}
function miniRuler(m, level) {
  const size = measureJumps(m, +level.settings?.gravity || 1, gameBalance()), isOn = (k) => m.moves?.[k] !== false, keys = ['jump', 'double', 'triple', 'longJump'].filter((k) => isOn(JUMPS[k].move) && !lockedBy(JUMPS[k].move, isOn));
  const W = 280, R = Math.max(8, ...keys.map((k) => size[k].reach)), A = Math.max(3, ...keys.map((k) => size[k].apex)), s = Math.min((W - 24) / R, 92 / A), H = Math.round(A * s + 30), y0 = H - 18;
  const ticks = Array.from({ length: Math.floor(R / 2) + 1 }, (_, i) => `<text x="${12 + i * 2 * s}" y="${H - 5}">${i * 2}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect y="${y0}" width="${W}" height="${H - y0}" fill="#fff" opacity=".7"/><g font-size="9.5" font-weight="800" text-anchor="middle" fill="#2a3252" font-family="inherit">${ticks}</g>${keys.map((k) => `<path d="M${size[k].path.map(([x, y]) => (12 + x * s).toFixed(1) + ' ' + (y0 - y * s).toFixed(1)).join('L')}" fill="none" stroke="${JUMPS[k].color}" stroke-width="3.2" stroke-linecap="round"/>`).join('')}<circle cx="12" cy="${y0}" r="4" fill="#2a3252"/></svg>`;
}

// ---------------------------------------------------------------- what a death undoes (play/rewind.js)
function deathSection(ed, set, lvl) {
  const st = lvl.settings, area = followsLevel(ed.store.getLevel()), mine = ed.store.getLevel().settings, below = beneath(ed.store.getLevel());
  return sec('When the hero dies', ...comeBackControls({ own: { onDeath: mine.onDeath || undefined, comeBack: mine.comeBack }, now: comeBack(lvl), scope: 'level', base: area ? 'level' : below.comeBack || below.onDeath ? 'game' : null, who: heroWords(lvl)('Lad'), put: set,
    auto: !DEATH_RULES.includes(st.onDeath) && !st.comeBack && matchLike(lvl) ? h('p', { class: 'tb-row-note', style: { margin: '6px 4px 4px' } }, 'Chosen automatically: in a match, a score game or a survival game the play goes on after a death.') : null }));
}

// what a death costs, and game over: lives and coins (game/dying.js)
function dyingSection(ed, lvl, set) {
  const area = followsLevel(lvl), game = !!openGame(), zones = lvl.parts.filter((p) => p.props?.$dying).length, W = heroWords(lvl);
  const below = beneath(lvl).dying || {}, card = area ? {} : ownDying({ ext: lvl.ext }); // the Game mode card's lives are the level's own
  return sec('What dying costs', ...dyingControls({ own: lvl.settings.dying, below: { ...mergeDying(below, card), per: card.lives ? 'level' : below.per }, scope: area ? 'area' : 'level', base: area ? 'level' : game ? 'game' : null, inGame: game, who: W('Lad'), put: (v, label) => set({ dying: v }, label) }),
    h('button', { class: 'tb-act', style: { width: '100%' }, 'data-tip': 'Give one spot its own rule', 'data-sub': W('Places a Move Zone. Falling out of it counts as dying in it, so a whole tower can be free'), onclick: () => { ed.pickType('vw_move_zone'); ed.ui.toast('Click where dying should cost something else, then choose it under \u201cDying here\u201d', 'info', 4200); }, html: icon('plus', 15) + ' Another rule for one spot' }),
    zones ? h('p', { class: 'dy-note' }, `${zones} zone${zones === 1 ? ' has its' : 's have their'} own rule.`) : null);
}

const SEG_WRAP = { flexWrap: 'wrap', rowGap: '4px' }; const NOWRAP = { whiteSpace: 'nowrap', flex: '1 0 auto' };
// W4K: Level Settings groups registered by kits / streams (levelSettingsRegistry.js); a group that throws is skipped (logged)
function registeredSections(ui, ed, lvl, st) {
  const out = [];
  const set = (patch, label) => ed.setSettings(patch, label);
  const setExt = (key, value, label) => {
    const store = ed.store; const before = structuredClone(store.getLevel().ext?.[key] ?? null);
    const clean = value == null || (typeof value === 'object' && !Object.keys(value).length) ? undefined : structuredClone(value);
    if (JSON.stringify(before) === JSON.stringify(clean ?? null)) return;
    ed.history.push({ label: label || key, do: (s) => { s.setExt({ [key]: clean }); s.setSettings({}); }, undo: (s) => { s.setExt({ [key]: before ?? undefined }); s.setSettings({}); } });
  };
  for (const g of levelSettingsGroups()) {
    try {
      if (g.when && !g.when(lvl, ed)) continue;
      const r = g.build({ ui, ed, level: lvl, settings: st, set, setExt, h, row, sec });
      const kids = (Array.isArray(r) ? r : [r]).filter(Boolean); if (kids.length) out.push(sec(g.title || g.id, ...kids));
    } catch (e) { console.error('[levelSettings] group ' + g.id, e); }
  }
  return out;
}
