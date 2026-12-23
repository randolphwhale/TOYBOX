import {obstructionChoices} from '../gfx/passage.js';
import { sliceList, inSlice, legacyHidden } from '../successor/curation.js';
import {editAreas} from './AreaStudio.js';
// S4 owns. Level settings sections for the property panel (shown when nothing is selected).
// Settings fields written here (all optional; World/Hud/S2/S3 read them with defaults):
//   sky ('day'|'sunset'|'night'|'space'|'nebula'|'neon'|'storm'|'undersea'), gravity (0.2..1.5, default 1),
//   costume (costume id from defineCostume, '' = classic), startPowerup (legacy), startGear: [weaponId] (max 5; ids as in
//   defineWeapon, i.e. WITHOUT the 'gear_' part prefix), startSpells: [spellId] (max 5; WITHOUT 'spell_'),
//   objectives: [{type, tag?, count?, time?, label?}], objectiveMode ('all'|'any'), killY, timeLimit, music.
//   onDeath: 'checkpoint' (everything goes back to how it was at the checkpoint) | 'keep' (only the hero goes back);
//            absent = 'checkpoint', or 'keep' in match-like modes (play/rewind.js deathRule)
// Wave 3/4 (editor writes, runtime streams read; a missing key = feature off). Names match the systems exactly:
//   clock: {start: 0..24 (hour), speed: 0..10 (0 = frozen)}                       (systems/clock.js)
//   weather: {kind: 'rain'|'snow'|'wind'|'fog'|'storm', intensity 0..1, windDir deg, windSpeed m/s, cold bool} (weather.js; none = key removed)
//   tide: {low, high (m), period (s), start?: 'high', channel?, lowChannel?: 'A'..'H'} (tide.js)   air: true | false | undefined=auto (tide.js)
//   mutators: [ids from systems/mutators.js MUTATORS]   stealth: true (stealth.js)   hostility: undefined | 'teams' | 'ffa' (teams.js)
//   match: {sport: 'soccer'|'kickball'|'hockey'|'hoops', teamSize 1..6, time s, difficulty 1..5} (match.js)
//   hero: '' | hero id from systems/heroes.js HEROES (W7-09; '' = player's saved pick), heroKit: false = no hero starting kit
//   race: {laps: 1..9, rivals: 0..7} (NOTE: systems/racing.js currently reads laps from the start gate props, not settings.race)
// V2-08 (Wave 2 game editor) adds:
//   level.ext.player = { feel: 'standard'|'floaty'|'weighty'|'tiny'|'custom', custom: {run, jump, gravity, air}, moves: {<MOVE_NAMES>: false},
//                        air: seconds (0/absent = no air meter), coaching: 'on'|'off'|'first',
//                        wallRefresh: true (wall kicks refill air spin / rollout), tripleTurn: true (chain survives a turn-around) }   (read by PlayerController / swim.js)
//   settings.hud = { timer: 'auto'|'up'|'off', hearts: false, counters: false, goals: false }   (absent = shown; read by the HUD shell)
//   settings.kits = ['kart', ...]  kits for a level played on its own (inside a game the game's kits apply: GameProject.systems)
import { CATEGORIES, SKIES, FRANCHISES, CHANNELS, getFranchise } from '../core/constants.js';
import * as OBJ from '../systems/objectives.js';
import * as API from '../systems/api.js';
import { icon } from './icons.js';
import { h } from './dom.js';
import { SKY_INFO } from './EditorUI.js';
import { hex, glyph } from './Palette.js';
import { DEATH_RULES, deathRule, matchLike } from '../play/deathRule.js';
import { MUTATORS as RT_MUTATORS } from '../systems/mutators.js';
import { HEROES, PASSIVES, getHero, loadHeroData } from '../systems/heroes.js';
import { openWorkshop } from '../ui/hud/workshop.js';
// V2-08: Hero moves (level.ext.player), level goal picker, HUD & timer, kits, and the way into the Game Board
import { T0, FEEL_PRESETS, applyCustomFeel, scaleGravity, derive } from '../play/player/tuning.js';
import { MOVE_NAMES, REQUIREMENTS } from '../play/player/states.js';
import { openGameBoard, makeLevelAGame, currentGame, editingLevel, installGameEditor, setGameKit, levelCode } from './game/GameBoard.js';
import { KIT_INFO } from './game/TitleDesigner.js';
import './CalendarSettings.js';
import { musicSection } from './MusicRoom.js';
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
const commonFields = () => { try { return Array.isArray(OBJ.OBJECTIVE_COMMON_FIELDS) ? OBJ.OBJECTIVE_COMMON_FIELDS : [{ key: 'label', label: 'Custom text (optional)', kind: 'text', default: '' }]; } catch (e) { return []; } };
const list = (fn) => { try { const r = fn?.(); return Array.isArray(r) ? r.filter((x) => x && x.id) : []; } catch (e) { return []; } };
const frOrder = (a, b) => FRANCHISES.findIndex((f) => f.id === a.franchise) - FRANCHISES.findIndex((f) => f.id === b.franchise) || String(a.label).localeCompare(String(b.label));

function row(label, ctl, cls = '') { return h('div', { class: 'tb-row ' + cls }, h('label', {}, label), h('div', { class: 'tb-ctl' }, ctl)); }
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

export function levelSettingsSections(ui, ed, startPowerupPicker) {
  const lvl = ed.store.getLevel(); const st = lvl.settings || {};
  const set = (patch, label) => ed.setSettings(patch, label);
  const out = [];
  // ---- Level
  const nm = h('input', { class: 'tb-text', type: 'text', value: lvl.name, maxlength: 60, onchange: (e) => ed.setName(e.target.value), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
  const curSky = SKY_INFO[st.sky] ? st.sky : 'day';
  const sky = h('div', { class: 'tb-skycards tb-skycards2' }, SKIES.map((s) => h('button', { class: curSky === s ? 'on' : '', style: { background: SKY_INFO[s]?.bg }, 'data-tip': 'Sky: ' + (SKY_INFO[s]?.label ?? s), onclick: () => set({ sky: s }, 'Sky'), html: icon(SKY_INFO[s]?.icon ?? 'sun', 18) + (SKY_INFO[s]?.label ?? s) })));
  const g = typeof st.gravity === 'number' ? st.gravity : 1;
  const gNote = h('p', { class: 'tb-row-note' }, gravityNote(g));
  const grav = slider({ min: 0.2, max: 1.5, step: 0.05, value: g, fmt: (v) => '×' + (+v).toFixed(2).replace(/0$/, ''), onLive: (v) => { gNote.textContent = gravityNote(v); }, onCommit: (v) => set({ gravity: Math.abs(v - 1) < 1e-3 ? 1 : +v.toFixed(2) }, 'Gravity') });
  const lookSel = h('select', { class: 'tb-select', 'data-tip': 'Handheld: crisp pixels and flat colour, like a handheld console. Console: full resolution, smooth edges, a gentle tone curve.', onchange: (e) => set({ look: e.target.value === 'console' ? 'console' : undefined }, 'Look') },
    h('option', { value: 'handheld', selected: st.look !== 'console' }, 'Handheld'), h('option', { value: 'console', selected: st.look === 'console' }, 'Console'));
  out.push(sec('Level', row('Name', nm), row('Look', lookSel), h('div', { class: 'tb-row tb-row-col' }, h('label', {}, 'Sky'), sky),
    row(h('span', { class: 'tb-lbl-ico', html: icon('gravity', 14) + 'Gravity' }), grav), gNote,
    row('Fall limit', ui.controlNum({ min: -100, max: -5, step: 1 }, st.killY ?? -30, (v) => set({ killY: v }, 'Fall limit'))),
    h('p', { class: 'tb-row-note' }, `Falling below ${st.killY ?? -30} m counts as a fall: the hero respawns`),
    row('Time limit', ui.controlNum({ min: 0, max: 600, step: 10 }, st.timeLimit ?? 0, (v) => set({ timeLimit: v }, 'Time limit'))),
    h('p', { class: 'tb-row-note' }, (st.timeLimit ?? 0) > 0 ? `${st.timeLimit} seconds to finish` : 'In seconds. 0 = no timer'),
    row('Music', ui.controlBool(st.music ?? true, (v) => set({ music: v }, v ? 'Music on' : 'Music off')))));
  out.push(deathSection(set, lvl));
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
  const curHero = getHero(st.hero) ? st.hero : '';
  const heroSel = h('select', { class: 'tb-select', onchange: (e) => set({ hero: e.target.value }, 'Starting hero') },
    h('option', { value: '', selected: !curHero }, "Player's pick (saved)"),
    HEROES.filter((x) => x.id === curHero || inSlice('hero', x.id)).map((x) => h('option', { value: x.id, selected: curHero === x.id }, `${x.name} \u00b7 ${PASSIVES[x.passive]?.label || 'Classic'}`)));
  hero.push(row(h('span', { class: 'tb-lbl-ico', html: icon('star', 14) + 'Starting hero' }), heroSel));
  { const hr = getHero(curHero) || getHero(loadHeroData().hero) || getHero('pip'); const pa = PASSIVES[hr?.passive] || PASSIVES.none;
    hero.push(h('p', { class: 'tb-row-note' }, curHero ? `${hr.name}: ${pa.label} (${pa.text}).` : `Players start as their saved hero (yours: ${hr.name}, ${pa.label}). Pip has the classic feel; swap heroes in play at Hero Pedestals.`)); }
  hero.push(row('Hero kit', ui.controlBool(st.heroKit !== false, (v) => set({ heroKit: v }, v ? 'Hero kit on' : 'Hero kit off'))));
  hero.push(h('button', { class: 'tb-act primary', style: { width: '100%', marginTop: '6px' }, 'data-tip': 'Costume Workshop', 'data-sub': 'Mix hats, outfits, colours and accessories for your hero (saved on this device)', html: icon('costume', 15) + ' Costume Workshop\u2026', onclick: () => { try { openWorkshop({ inPlay: false }); } catch (e) { console.error(e); } } }));
  hero.push(row(h('span', { class: 'tb-lbl-ico', html: icon('costume', 14) + 'Costume' }), costumes.length
    ? recordSelect(costumes, 'Classic hero', (v) => set({ costume: v || '' }, 'Costume'), st.costume || '')
    : h('small', { class: 'tb-loadempty' }, 'Classic hero (no costumes yet)')));
  hero.push(row('Powerup', startPowerupPicker(ed, st.startPowerup || '')));
  hero.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('gear', 14) + `Starting gear <small>${gear.length}/5</small>` }),
    chipList(gear, (id) => API.getWeapon?.(id), (i) => set({ startGear: gear.filter((_, j) => j !== i) }, 'Starting gear'), 'Empty hands'),
    gear.length < 5 && weapons.length ? recordSelect(weapons.filter((w) => !gear.includes(w.id)), '+ Add a weapon or tool…', (v) => { if (v) set({ startGear: [...gear, v] }, 'Starting gear'); }) : null));
  hero.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('spells', 14) + `Starting spells <small>${spl.length}/5</small>` }),
    chipList(spl, (id) => API.getSpell?.(id), (i) => set({ startSpells: spl.filter((_, j) => j !== i) }, 'Starting spells'), 'No spells'),
    spl.length < 5 && spells.length ? recordSelect(spells, '+ Add a spell card…', (v) => { if (v) set({ startSpells: [...spl, v] }, 'Starting spells'); }) : null));
  out.push(sec('Hero', ...hero));
  // ---- V2-08 Hero moves (level.ext.player) + Jump Ruler
  out.push(heroMovesSection(ui, ed, lvl));
  // ---- World (clock, weather, tide) + mutators + match/race
  out.push(...worldSections(ui, ed, st));
  // ---- Goals (objectives)
  out.push(objectivesSection(ui, ed, st));
  // ---- V2-08 HUD & timer, kits
  out.push(hudSection(ui, ed, st));
  out.push(kitsSection(ui, ed, st));
  // ---- W4K: groups registered by kits (src/editor/levelSettingsRegistry.js)
  out.push(...registeredSections(ui, ed, lvl, st));
  // ---- In this level
  const counts = {}, frc = {};
  for (const p of lvl.parts) { const d = ed.def(p.type); const c = d?.category || 'other'; counts[c] = (counts[c] || 0) + 1; const f = d?.franchise; if (f) frc[f] = (frc[f] || 0) + 1; }
  out.push(sec('In this level', h('div', { class: 'tb-stats' }, CATEGORIES.filter((c) => counts[c.id]).map((c) => h('button', { class: 'tb-stat', 'data-tip': `Select all ${c.label.toLowerCase()}`, 'data-sub': 'and fly the camera to them', html: `${icon(ui.catStyle(c.id).icon, 18)}<b>${counts[c.id]}</b>${c.label}`, onclick: () => ed.selectCategory(c.id) })),
    lvl.parts.length ? null : h('div', { class: 'tb-stat', style: { gridColumn: '1/-1' } }, 'No parts yet')),
  Object.keys(frc).length ? h('div', { class: 'tb-frstats' }, FRANCHISES.filter((f) => frc[f.id]).map((f) => h('button', { class: 'tb-frstat', style: { '--fr': hex(f.color) }, 'data-tip': f.label, 'data-sub': `${frc[f.id]} parts • click to select them`, onclick: () => ed.selectFranchise?.(f.id) }, h('i', {}, glyph(f)), h('b', {}, String(frc[f.id]))))) : null));
  return out;
}
function gravityNote(g) { return g < 0.45 ? 'Floaty: big moon jumps' : g < 0.8 ? 'Low gravity (space levels use ×0.6)' : g > 1.25 ? 'Heavy: short, snappy jumps' : g > 1.02 ? 'A little heavier than normal' : 'Normal gravity'; }

function objectivesSection(ui, ed, st) {
  const types = objectiveTypes(); const common = commonFields();
  const objs = Array.isArray(st.objectives) ? st.objectives : [];
  const mode = st.objectiveMode === 'any' ? 'any' : 'all';
  const save = (list, label = 'Goals') => ed.setSettings({ objectives: list }, label);
  const patchAt = (i, patch) => save(objs.map((o, j) => (j === i ? { ...o, ...patch } : o)), 'Edit goal');
  const fieldCtl = (f, o, i) => {
    const v = o[f.key] ?? f.default;
    if (f.kind === 'select') {
      const opts = (f.options || []).map((x) => (Array.isArray(x) ? { v: x[0], l: x[1] } : typeof x === 'object' ? { v: x.value ?? x.id, l: x.label } : { v: x, l: String(x) }));
      const known = opts.some((x) => x.v === v);
      return h('select', { class: 'tb-select', onchange: (e) => patchAt(i, { [f.key]: e.target.value }) }, opts.map((x) => h('option', { value: x.v, selected: x.v === v }, x.l)), !known && v ? h('option', { value: v, selected: true }, String(v)) : null);
    }
    if (f.kind === 'number') {
      const inp = h('input', { class: 'tb-num wide', type: 'number', min: f.min, max: f.max, step: f.step ?? 1, value: v ?? 0 });
      inp.addEventListener('change', () => { let x = parseFloat(inp.value); if (isNaN(x)) return; if (f.min != null) x = Math.max(f.min, x); if (f.max != null) x = Math.min(f.max, x); patchAt(i, { [f.key]: x }); });
      return inp;
    }
    const t = h('input', { class: 'tb-text', type: 'text', value: v ?? '', placeholder: f.placeholder || '' });
    t.addEventListener('change', () => patchAt(i, { [f.key]: t.value.trim() }));
    t.addEventListener('keydown', (e) => { if (e.key === 'Enter') t.blur(); });
    return t;
  };
  const rows = objs.map((o, i) => {
    const listed = types.find((t) => t.type === o.type);
    // system-only goals (golf, party, garage...: REPORTED_TYPES) are set by showcases/presets and cannot be picked: show them read-only
    const sysLabel = listed ? null : (OBJ.REPORTED_TYPES?.[o.type] || String(o.type || 'Custom goal').replace(/_/g, ' '));
    const T = listed || { type: o.type, label: sysLabel, icon: 'target', blurb: 'Set by this level\'s game system, so it cannot be changed here.', fields: [] };
    const typeSel = sysLabel ? h('span', { class: 'tb-select tb-obj-type tb-obj-fixed', 'data-tip': sysLabel, 'data-sub': 'Set by this level\'s game system (read-only)', style: { display: 'inline-flex', alignItems: 'center', opacity: 0.85, cursor: 'default' } }, sysLabel) : h('select', { class: 'tb-select tb-obj-type', onchange: (e) => { const nt = types.find((t) => t.type === e.target.value); const n = { type: nt.type }; for (const f of nt.fields || []) if (f.default !== undefined) n[f.key] = f.default; if (o.label) n.label = o.label; save(objs.map((x, j) => (j === i ? n : x)), 'Goal type'); } },
      types.map((t) => h('option', { value: t.type, selected: t.type === o.type }, t.label)));
    return h('div', { class: 'tb-obj' }, h('div', { class: 'tb-obj-head' }, h('span', { class: 'tb-obj-num' }, String(i + 1)), h('span', { class: 'tb-obj-ico', html: icon(T.icon || 'target', 16) }), typeSel,
      h('button', { class: 'tb-x tb-obj-up', 'data-tip': 'Move up', disabled: i === 0, html: icon('up', 14), onclick: () => { const l = [...objs]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; save(l, 'Reorder goals'); } }),
      h('button', { class: 'tb-x', 'data-tip': 'Remove goal', html: icon('trash', 15), onclick: () => save(objs.filter((_, j) => j !== i), 'Remove goal') })),
    T.blurb ? h('p', { class: 'tb-obj-blurb' }, T.blurb) : null,
    [...(T.fields || []), ...common].map((f) => h('div', { class: 'tb-obj-f' }, h('label', {}, f.label || f.key), fieldCtl(f, o, i))));
  });
  const add = h('select', { class: 'tb-select tb-obj-add', onchange: (e) => { const t = types.find((x) => x.type === e.target.value); e.target.value = ''; if (!t) return; const n = { type: t.type }; for (const f of t.fields || []) if (f.default !== undefined) n[f.key] = f.default; save([...objs, n], 'Add goal'); } },
    h('option', { value: '', selected: true }, '+ Add a goal…'), types.map((t) => h('option', { value: t.type }, t.label)));
  // V2-08: one dropdown that lists every goal type (including the mini-game goals that systems report) and sets the level's main goal
  const REP = OBJ.REPORTED_TYPES || {};
  const mainType = objs[0]?.type || '';
  const goalPick = h('select', { class: 'tb-select tb-goal-main', 'aria-label': 'Level goal', onchange: (e) => {
    const v = e.target.value; if (v === mainType) return;
    if (!v) { save(objs.slice(1), 'Goal: touch the Goal Star'); return; }
    const t = types.find((x) => x.type === v); const n = { type: v }; for (const f of t?.fields || []) if (f.default !== undefined) n[f.key] = f.default;
    if (!t && REP[v]) n.count = 1;
    save(objs.length ? [n, ...objs.slice(1)] : [n], 'Goal: ' + (t?.label || REP[v] || v));
  } },
    h('option', { value: '', selected: !mainType }, 'Touch the Goal Star (classic)'),
    h('optgroup', { label: 'Goals' }, types.map((t) => h('option', { value: t.type, selected: mainType === t.type }, t.label))),
    Object.keys(REP).length ? h('optgroup', { label: 'Mini-game goals (reported by their parts)' }, Object.entries(REP).map(([k, l]) => h('option', { value: k, selected: mainType === k }, l))) : null);
  const mainNote = !mainType ? 'Touching a Goal Star wins the level.' : (types.find((t) => t.type === mainType)?.blurb || (REP[mainType] ? 'Won when its part reports it (place that mini-game in the level).' : ''));
  return sec('Goals',
    h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('target', 14) + 'Level goal' }), goalPick, h('p', { class: 'tb-row-note' }, mainNote)),
    objs.length > 1 ? h('div', { class: 'tb-seg tb-obj-mode' }, [['all', 'All goals'], ['any', 'Any one goal']].map(([m, l]) => h('button', { class: mode === m ? 'on' : '', onclick: () => ed.setSettings({ objectiveMode: m }, 'Goal mode') }, l))) : null,
    rows.length ? rows : h('p', { class: 'tb-row-note tb-obj-none' }, 'No goals set: touching the Goal Star wins. Add goals for races, sports, collecting and more.'),
    objs.length < 8 ? add : null);
}

// ---------------------------------------------------------------- Wave 3 world settings
export const WEATHER_KINDS = [['none', 'Clear', 'sun'], ['rain', 'Rain', 'water'], ['snow', 'Snow', 'sparkle'], ['wind', 'Wind', 'gravity'], ['fog', 'Fog', 'nebula'], ['storm', 'Storm', 'storm']];
const FALLBACK_MUTATORS = [
  ['lowGrav', 'Low gravity', 'Floaty moon jumps'], ['bigHeads', 'Big heads', 'Everyone gets a giant head'], ['bouncy', 'Bouncy', 'Everything bounces more'],
  ['oneHit', 'One hit', 'Any hit is a knockout'], ['mirror', 'Mirror', 'Left is right, right is left'], ['coinsplosion', 'Coinsplosion', 'Enemies burst into coins'],
  ['giantEnemies', 'Giant enemies', 'Foes are super-sized'], ['tinyPlayer', 'Tiny hero', 'The hero is pocket-sized'],
];
// the runtime list (systems/mutators.js) is the source of truth for ids; [id, label, blurb]
export const MUTATORS = (() => { try { if (Array.isArray(RT_MUTATORS) && RT_MUTATORS.length) return RT_MUTATORS.map((m) => [m.id, m.label, m.blurb || '']); } catch (e) {} return FALLBACK_MUTATORS; })();
export const HOSTILITY = [['default', 'Player', 'Enemies only chase you (classic)', 'heart'], ['teams', 'Franchise wars', 'Each franchise is a team: rival franchises fight each other', 'flag'], ['ffa', 'Free-for-all', 'Every enemy for itself', 'enemies']];
export const MATCH_SPORTS = [['soccer', 'Soccer'], ['kickball', 'Kickball'], ['hockey', 'Hockey'], ['hoops', 'Hoops']];
const hourLabel = (v) => { const h = Math.floor(v) % 24, m = Math.round((v - Math.floor(v)) * 60); const ap = h < 12 ? 'am' : 'pm'; return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`; };
const hourIcon = (v) => (v < 5 || v >= 20 ? 'moon' : v < 8 || v >= 17 ? 'sunset' : 'sun');
function toggleRow(label, iconName, on, onToggle, tip) {
  return h('div', { class: 'tb-row tb-row-toggle' }, h('label', { class: 'tb-lbl-ico', html: icon(iconName, 14) + label, 'data-tip': tip || null }),
    h('div', { class: 'tb-ctl' }, h('button', { class: 'tb-toggle' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': label, 'data-tip': label + (on ? ': on' : ': off'), 'data-sub': on ? 'Click to turn off' : 'Click to turn on', onclick: () => onToggle(!on) })));
}
function worldSections(ui, ed, st) {
  const set = (patch, label) => ed.setSettings(patch, label);
  const obj = (k) => (st[k] && typeof st[k] === 'object' && !Array.isArray(st[k]) ? st[k] : null);
  const patchObj = (k, patch, label) => set({ [k]: { ...(obj(k) || {}), ...patch } }, label);
  const out = [];
  // clock
  const clock = obj('clock'); const w = obj('weather'); const tide = obj('tide');
  const world = [];
  if (!st.calendar) world.push(toggleRow('Day & night', 'clock', !!clock, (v) => set({ clock: v ? { start: 8, speed: 1 } : undefined }, v ? 'Day & night on' : 'Day & night off'), 'The sky moves through dawn, day, dusk and night'));
  if (clock && !st.calendar) {
    const start = typeof clock.start === 'number' ? clock.start : 8;
    const ico = h('span', { class: 'tb-clock-ico', html: icon(hourIcon(start), 16) });
    world.push(row(h('span', { class: 'tb-lbl-ico' }, ico, 'Starts at'), slider({ min: 0, max: 24, step: 0.5, value: start, fmt: hourLabel, onLive: (v) => { ico.innerHTML = icon(hourIcon(v), 16); }, onCommit: (v) => patchObj('clock', { start: v }, 'Start time') })));
    world.push(row('Speed', slider({ min: 0, max: 10, step: 0.5, value: typeof clock.speed === 'number' ? clock.speed : 1, fmt: (v) => (v ? '×' + v : 'frozen'), onCommit: (v) => patchObj('clock', { speed: v }, 'Clock speed') })));
  }
  // weather
  const kind = w?.kind && WEATHER_KINDS.some((k) => k[0] === w.kind) ? w.kind : 'none';
  world.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('storm', 14) + 'Weather' }),
    h('div', { class: 'tb-weather' }, WEATHER_KINDS.map(([id, label, ic]) => h('button', { class: kind === id ? 'on' : '', 'data-tip': label, onclick: () => set({ weather: id === 'none' ? undefined : { kind: id, intensity: w?.intensity ?? 0.6 } }, 'Weather: ' + label), html: icon(ic, 16) + `<span>${label}</span>` })))));
  if (kind !== 'none') world.push(row('Intensity', slider({ min: 0.1, max: 1, step: 0.05, value: w?.intensity ?? 0.6, fmt: (v) => Math.round(v * 100) + '%', onCommit: (v) => patchObj('weather', { intensity: v }, 'Weather intensity') })));
  if (kind === 'wind' || kind === 'storm' || kind === 'rain' || kind === 'snow') {
    const compass = (v) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((v % 360) + 360) % 360) / 45) % 8];
    world.push(row('Wind from', slider({ min: 0, max: 345, step: 15, value: w?.windDir ?? 60, fmt: (v) => `${v}° ${compass(v)}`, onCommit: (v) => patchObj('weather', { windDir: v }, 'Wind direction') })));
    world.push(row('Wind speed', slider({ min: 0, max: 20, step: 1, value: w?.windSpeed ?? (kind === 'wind' ? 8 : kind === 'storm' ? 10 : 3), fmt: (v) => v + ' m/s', onCommit: (v) => patchObj('weather', { windSpeed: v }, 'Wind speed') })));
  }
  if (kind === 'snow' || kind === 'storm') world.push(toggleRow('Freezing cold', 'sparkle', !!w?.cold, (v) => patchObj('weather', { cold: v || undefined }, v ? 'Cold on' : 'Cold off'), 'Snow drains warmth: stand by campfires to warm up'));
  // tide
  world.push(toggleRow('Rising tide', 'water', !!tide, (v) => set({ tide: v ? { low: -1, high: 2, period: 60 } : undefined }, v ? 'Tide on' : 'Tide off'), 'A sea level that rises and falls over the whole level'));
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
  // rules: stealth + hostility (systems/stealth.js settings.stealth, systems/teams.js settings.hostility)
  const rules = [];
  rules.push(toggleRow('Stealth', 'moon', !!st.stealth, (v) => set({ stealth: v || undefined }, v ? 'Stealth on' : 'Stealth off'), 'Enemies need to spot you: sneak, hide in barrels and bushes, avoid sentries'));
  const hostRaw = typeof st.hostility === 'string' ? st.hostility.toLowerCase() : st.hostility === true ? 'teams' : 'default';
  const host = ['teams', 'war', 'on'].includes(hostRaw) ? 'teams' : ['ffa', 'all', 'chaos'].includes(hostRaw) ? 'ffa' : 'default';
  const custom = st.hostility && typeof st.hostility === 'object';
  rules.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('enemies', 14) + 'Who fights whom' }),
    h('div', { class: 'tb-hostility' }, HOSTILITY.filter(([id]) => id !== 'teams' || host === 'teams' || !legacyHidden()).map(([id, label, tip, ic]) => h('button', { class: !custom && host === id ? 'on' : '', 'data-tip': label, 'data-sub': tip, onclick: () => set({ hostility: id === 'default' ? undefined : id }, 'Hostility: ' + label), html: icon(ic, 16) + `<span>${label}</span>` }))),
    custom ? h('p', { class: 'tb-row-note' }, 'Custom team pairs are set (from a template); pick a mode to replace them.') : null));
  out.push(sec('Rules', ...rules));
  // mutators
  const muts = Array.isArray(st.mutators) ? st.mutators : [];
  const togMut = (id) => { const n = muts.includes(id) ? muts.filter((m) => m !== id) : [...muts, id]; set({ mutators: n.length ? n : undefined }, 'Mutators'); };
  out.push(sec('Mutators', h('div', { class: 'tb-mutators' }, MUTATORS.map(([id, label, tip]) => h('button', { class: 'tb-mut' + (muts.includes(id) ? ' on' : ''), 'data-tip': label, 'data-sub': tip, 'aria-pressed': String(muts.includes(id)), onclick: () => togMut(id) }, label))),
    h('div', { class: 'tb-mut-foot' }, h('small', {}, muts.length ? `${muts.length} active` : 'Silly rules for the whole level'),
      h('button', { class: 'tb-act tb-mut-dice', 'data-tip': 'Roll the mutator dice', 'data-sub': 'Picks two random mutators', onclick: () => { const pool = MUTATORS.map((m) => m[0]).sort(() => Math.random() - 0.5); set({ mutators: pool.slice(0, 2) }, 'Mutator dice'); ed.sound?.('stamp'); }, html: icon('dice', 16) + 'Roll' }),
      muts.length ? h('button', { class: 'tb-act', onclick: () => set({ mutators: undefined }, 'Clear mutators') }, 'Clear') : null)));
  // match & race
  const match = obj('match'); const race = obj('race'); const games = [];
  games.push(toggleRow('Team match', 'sports', !!match, (v) => set({ match: v ? { sport: 'soccer', teamSize: 3, time: 180, difficulty: 3 } : undefined }, v ? 'Match on' : 'Match off'), 'AI teammates and rivals play a match on your pitch'));
  if (match) {
    games.push(h('div', { class: 'tb-seg tb-match-sport' }, MATCH_SPORTS.map(([id, l]) => h('button', { class: (match.sport || 'soccer') === id ? 'on' : '', onclick: () => patchObj('match', { sport: id }, 'Match sport') }, l))));
    games.push(row('Team size', slider({ min: 1, max: 6, step: 1, value: match.teamSize ?? 3, fmt: (v) => `${v} v ${v}`, onCommit: (v) => patchObj('match', { teamSize: v }, 'Team size') })));
    games.push(row('Match time', slider({ min: 30, max: 900, step: 30, value: match.time ?? 180, fmt: (v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`, onCommit: (v) => patchObj('match', { time: v }, 'Match time') })));
    const DIFF = ['', 'Rookie', 'Easy', 'Fair', 'Tough', 'Pro'];
    games.push(row('Rival skill', slider({ min: 1, max: 5, step: 1, value: match.difficulty ?? 3, fmt: (v) => DIFF[v] || String(v), onCommit: (v) => patchObj('match', { difficulty: v }, 'Rival skill') })));
    games.push(h('p', { class: 'tb-row-note' }, 'Needs a Match Controller part: these settings override its props.'));
  }
  games.push(toggleRow('Race', 'flag', !!race, (v) => set({ race: v ? { laps: 3, rivals: 3 } : undefined }, v ? 'Race on' : 'Race off'), 'Laps through checkpoint rings against rival racers'));
  if (race) {
    games.push(row('Laps', slider({ min: 1, max: 9, step: 1, value: race.laps ?? 3, fmt: (v) => String(v), onCommit: (v) => patchObj('race', { laps: v }, 'Laps') })));
    games.push(row('Rivals', slider({ min: 0, max: 7, step: 1, value: race.rivals ?? 3, fmt: (v) => String(v), onCommit: (v) => patchObj('race', { rivals: v }, 'Rivals') })));
    games.push(h('p', { class: 'tb-row-note' }, 'Needs a Race Start Gate; place checkpoint rings in order to make the track.'));
  }
  out.push(sec('Match & race', ...games));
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

// ---------------------------------------------------------------- V2-08 Hero moves (level.ext.player) + Jump Ruler
export const MOVE_INFO = {
  airJump:['Air jump','Use an extra jump granted by equipment or a hero ability'],airSpin:['Air spin','Spin while airborne'],climbLeap:['Climb leap','Jump off a climbable surface'],waterJump:['Water jump','Jump from the surface of water'],poundJump:['Pound jump','Spring up after landing a ground pound'],
  jump:['Jump','Jump from the ground. Turning this off also locks jump combinations.'], doubleJump:['Double jump','Second leap in a running chain'],rollJump:['Roll jump','Leap out of a roll'],
  tripleJump: ['Triple jump', 'Run and jump again right as you land, three times: each jump higher'], longJump: ['Long jump', 'Crouch + jump while running'], flips: ['Back & side flips', 'Crouch-jump, or turn back sharply and jump'],
  spin: ['Spin attack', 'Spin with empty hands to bonk nearby enemies'], roll: ['Roll', 'Crouch and use Interact to roll'], dive: ['Dive', 'Use Interact in mid-air or at a run to dive forward'],
  groundPound: ['Ground pound', 'Crouch in the air: slam down'], wallKick: ['Wall kick', 'Jump off walls'], ledgeGrab: ['Ledge grab', 'Catch ledges and pull up'],
  climb: ['Climbing', 'Ladders, poles, nets, ropes'], swimDash: ['Swim dash', 'A burst of speed under water'], twirl: ['Twirl jump', 'A spinning hover at the top of a jump'],
};
const FEELS = [['standard', 'Standard', 'The classic hero'], ['floaty', 'Floaty', 'Lighter gravity, more air control'], ['weighty', 'Weighty', 'Heavier, a little faster'], ['tiny', 'Tiny', 'A pocket-sized hero'], ['custom', 'Custom', 'Set the numbers yourself']];
function setExtPlayer(ed, next, label) {
  const store = ed.store; const before = structuredClone(store.getLevel().ext?.player || null);
  const clean = next && Object.keys(next).length ? structuredClone(next) : undefined;
  if (JSON.stringify(before || null) === JSON.stringify(clean || null)) return;
  ed.history.push({ label, do: (st) => { st.setExt({ player: clean }); st.setSettings({}); }, undo: (st) => { st.setExt({ player: before || undefined }); st.setSettings({}); } });
}
export function heroTuning(level) {
  const ep = level?.ext?.player || {}; const t = { ...T0 };
  const g = +level?.settings?.gravity; if (Number.isFinite(g) && g > 0 && Math.abs(g - 1) > 1e-3) scaleGravity(t, Math.min(1.5, Math.max(0.2, g)));
  const feel = ep.feel || 'standard';
  if (feel === 'custom') applyCustomFeel(t, ep.custom || {}); else if (FEEL_PRESETS[feel]) FEEL_PRESETS[feel](t);
  return t;
}
const SEG_WRAP = { flexWrap: 'wrap', rowGap: '4px' }; const NOWRAP = { whiteSpace: 'nowrap', flex: '1 0 auto' };
function heroMovesSection(ui, ed, lvl) {
  const ep = lvl.ext?.player || {}; const moves = ep.moves || {}; const feel = FEELS.some((f) => f[0] === ep.feel) ? ep.feel : 'standard';
  const put = (patch, label) => { const n = { ...ep, ...patch }; for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k]; if (n.feel === 'standard') delete n.feel; if (n.moves && !Object.keys(n.moves).length) delete n.moves; setExtPlayer(ed, n, label); };
  const kids = [];
  kids.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('boots', 14) + 'Feel' }),
    h('div', { class: 'tb-seg tb-feel', style: SEG_WRAP }, FEELS.map(([id, l, tip]) => h('button', { style: NOWRAP, class: feel === id ? 'on' : '', 'data-tip': l, 'data-sub': tip, onclick: () => put({ feel: id, custom: id === 'custom' ? (ep.custom || { run: 8, jump: 2.6, gravity: 1, air: 1 }) : ep.custom }, 'Hero feel: ' + l) }, l)))));
  if (feel === 'custom') {
    const c = ep.custom || {}; const cs = (k, v) => put({ custom: { ...c, [k]: v } }, 'Hero feel');
    kids.push(row('Run speed', slider({ min: 5, max: 12, step: 0.5, value: c.run ?? 8, fmt: (v) => v + ' m/s', onCommit: (v) => cs('run', v) })));
    kids.push(row('Jump height', slider({ min: 1.5, max: 4, step: 0.1, value: c.jump ?? 2.6, fmt: (v) => (+v).toFixed(1) + ' m', onCommit: (v) => cs('jump', v) })));
    kids.push(row('Gravity', slider({ min: 0.4, max: 1.6, step: 0.05, value: c.gravity ?? 1, fmt: (v) => '×' + (+v).toFixed(2), onCommit: (v) => cs('gravity', v) })));
    kids.push(row('Air control', slider({ min: 0.3, max: 1.5, step: 0.05, value: c.air ?? 1, fmt: (v) => '×' + (+v).toFixed(2), onCommit: (v) => cs('air', v) })));
  }
  const obstruction=h('select',{class:'tb-select',style:{width:'100%',minWidth:'0'},onchange:e=>put({obstruction:e.target.value||undefined},'When scenery blocks Pip')});
  for(const [id,label]of [['','Use game setting'],...obstructionChoices])obstruction.add(new Option(label,id));
  obstruction.value=ep.obstruction||'';
  kids.push(h('label',{class:'tb-row tb-row-col'},'When scenery blocks Pip',obstruction));
  // moves
  const locked=m=>REQUIREMENTS[m]?.find(k=>moves[k]===false);
  const off = MOVE_NAMES.filter((m) => moves[m] === false||locked(m)).length;
  kids.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('star', 14) + `Moves <small>${MOVE_NAMES.length - off}/${MOVE_NAMES.length} on</small>` }),
    h('div', { class: 'tb-mutators tb-moves' }, MOVE_NAMES.map((m) => { const req=locked(m),on = !req&&moves[m] !== false; const [l, tip] = MOVE_INFO[m] || [m, ''];
      if(req)return h('button',{class:'tb-mut',disabled:true,style:{opacity:'.55'},title:'Requires '+MOVE_INFO[req][0]},l+' 🔒');
      return h('button', { class: 'tb-mut' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-tip': l + (on ? ': on' : ': off'), 'data-sub': tip + (on ? ' · click to take it away' : ' · click to give it back'), onclick: () => { const n = { ...moves }; if (on) n[m] = false; else delete n[m]; put({ moves: n }, (on ? 'No ' : 'Allow ') + l.toLowerCase()); } }, l); })),
    h('div', { class: 'tb-mut-foot' }, h('small', {}, off ? `${off} move${off === 1 ? '' : 's'} taken away (a rule can give them back: "teach a move")` : 'Every move is allowed'),
      off ? h('button', { class: 'tb-act', onclick: () => put({ moves: undefined }, 'Allow every move') }, 'All on') : null,
      h('button', { class: 'tb-act', 'data-tip': 'Basic moves only', 'data-sub': 'Run and jump; good for a first level', onclick: () => put({ moves: Object.fromEntries(MOVE_NAMES.filter((m) => !['jump','ledgeGrab', 'climb'].includes(m)).map((m) => [m, false])) }, 'Basic moves only') }, 'Basics'))));
  // air meter
  const air = +ep.air > 0 ? +ep.air : 0;
  kids.push(row(h('span', { class: 'tb-lbl-ico', html: icon('drop', 14) + 'Breath' }), h('div', { class: 'tb-seg', style: SEG_WRAP, 'data-tip': 'Air meter under water', 'data-sub': 'Off: swim forever. The meter refills at the surface and at bubble streams' },
    [[0, 'Off'], [30, '30 s'], [60, '60 s']].map(([v, l]) => h('button', { style: NOWRAP, class: air === v ? 'on' : '', onclick: () => put({ air: v || undefined }, v ? `Breath: ${l}` : 'Breath: off') }, l)))));
  // P2 movement options (absent = off; read by PlayerController): the classic limits, and a switch to lift each
  const OPTS = [['wallRefresh', 'Wall kicks refill air moves', 'On: a wall kick gives back the air spin and the dive rollout, so you can climb a single wall forever. Off: once per jump; land, bounce or grab something to get them back'],
    ['tripleTurn', 'Triple jump can turn around', 'On: the jump chain carries on after turning back. Off: turning back sharply (over 120°) starts a new chain']];
  kids.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('boots', 14) + 'Move rules' }),
    h('div', { class: 'tb-mutators tb-moveopts' }, OPTS.map(([k, l, tip]) => { const on = ep[k] === true;
      return h('button', { class: 'tb-mut' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-opt': k, 'data-tip': l + (on ? ': on' : ': off'), 'data-sub': tip, onclick: () => put({ [k]: on ? undefined : true }, l + (on ? ': off' : ': on')) }, l); }))));
  const coach = ep.coaching || 'on';
  kids.push(row('Move tips', h('div', { class: 'tb-seg', style: SEG_WRAP, 'data-tip': 'Coaching prompts', 'data-sub': 'Small hints that show which key does what' },
    [['on', 'On'], ['first', 'First time'], ['off', 'Off']].map(([v, l]) => h('button', { style: NOWRAP, class: coach === v ? 'on' : '', onclick: () => put({ coaching: v === 'on' ? undefined : v }, 'Move tips: ' + l) }, l)))));
  // Jump Ruler: how high / far the hero gets with these settings
  kids.push(jumpRuler(lvl, moves));
  return sec('Hero moves', ...kids);
}
function jumpRuler(lvl, moves) {
  let d = null; try { d = derive(heroTuning(lvl)); } catch (e) { d = null; }
  if (!d) return null;
  const rows = [['jump', 'Jump', null], ['double', 'Double jump', null], ['triple', 'Triple jump', 'tripleJump'], ['longJump', 'Long jump', 'longJump'], ['backflip', 'Backflip', 'flips'], ['sideflip', 'Side flip', 'flips'], ['wallKick', 'Wall kick (each)', 'wallKick'], ['twirl', 'Twirl jump', 'twirl']];
  const live = rows.filter(([k]) => d[k]);
  const W = 260, H = 96, maxR = Math.max(...live.map(([k]) => d[k].reach || 0), 6), maxA = Math.max(...live.map(([k]) => d[k].apex || 0), 3);
  const sx = (W - 16) / maxR, sy = (H - 18) / maxA;
  const COL = { jump: '#4d8dff', double: '#2ec4b6', triple: '#9b6bff', longJump: '#ff9a2e' };
  const arcs = ['jump', 'double', 'triple', 'longJump'].filter((k) => d[k] && (k === 'jump' || k === 'double' || moves[{ triple: 'tripleJump', longJump: 'longJump' }[k]] !== false)).map((k) => {
    const r = d[k].reach * sx, a = d[k].apex * sy; return `<path d="M8,${H - 8} Q${8 + r / 2},${H - 8 - a * 2} ${8 + r},${H - 8}" fill="none" stroke="${COL[k]}" stroke-width="2.5" stroke-linecap="round"/>`;
  }).join('');
  const grid = Array.from({ length: Math.floor(maxR / 2) + 1 }, (_, i) => `<line x1="${8 + i * 2 * sx}" y1="${H - 8}" x2="${8 + i * 2 * sx}" y2="${H - 4}" stroke="#c9d3ee"/><text x="${8 + i * 2 * sx}" y="${H + 4}" font-size="8" text-anchor="middle" fill="#8f97b8">${i * 2}</text>`).join('');
  const svgHtml = `<svg viewBox="0 0 ${W} ${H + 8}" width="100%" height="${H + 8}" aria-hidden="true"><line x1="6" y1="${H - 8}" x2="${W - 4}" y2="${H - 8}" stroke="#c9d3ee" stroke-width="2"/>${grid}${arcs}<circle cx="8" cy="${H - 8}" r="4" fill="#2a3252"/></svg>`;
  return h('div', { class: 'tb-row tb-row-col tb-ruler' }, h('label', { class: 'tb-lbl-ico', html: icon('target', 14) + 'Jump ruler' }),
    h('div', { html: svgHtml, style: { background: '#f6f8fd', borderRadius: '10px', padding: '4px 4px 0' } }),
    h('table', { class: 'tb-ruler-t', style: { width: '100%', font: '700 11.5px var(--font)', color: 'var(--ink2)', borderCollapse: 'collapse' } },
      h('tr', {}, h('th', { style: { textAlign: 'left' } }, 'Move'), h('th', { style: { textAlign: 'right' } }, 'Height'), h('th', { style: { textAlign: 'right' } }, 'Across')),
      live.map(([k, l, mv]) => { const offM = mv && moves[mv] === false; return h('tr', { style: { opacity: offM ? 0.4 : 1, textDecoration: offM ? 'line-through' : 'none' } },
        h('td', {}, h('span', { style: { display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: COL[k] || '#c9d3ee', marginRight: '5px' } }), l),
        h('td', { style: { textAlign: 'right' } }, d[k].apex.toFixed(1) + ' m'), h('td', { style: { textAlign: 'right' } }, k === 'wallKick' ? '—' : d[k].reach.toFixed(1) + ' m')); })),
    h('p', { class: 'tb-row-note' }, 'At full run speed, from flat ground. Build gaps at about 85 % of these for a comfortable course.'));
}

// ---------------------------------------------------------------- what a death undoes (play/rewind.js)
function deathSection(set, lvl) {
  const rule = deathRule(lvl), chosen = DEATH_RULES.includes(lvl.settings?.onDeath);
  const rows = [['checkpoint', 'Rewind the level', 'Coins, enemies, items, switches and goals go back to how they were when the checkpoint was reached'],
    ['keep', 'Keep progress', 'Only the hero goes back: coins stay collected and enemies stay beaten']];
  const note = rule === 'keep' ? 'Only the hero goes back to the checkpoint. What was collected or beaten stays that way.'
    : 'Everything goes back to how it was when the checkpoint was first reached. Before any checkpoint: to the start of the level.';
  return sec('When the hero dies',
    h('div', { class: 'tb-seg', style: SEG_WRAP }, rows.map(([id, label, tip]) => h('button', { style: NOWRAP, class: rule === id ? 'on' : '', 'aria-pressed': String(rule === id), 'data-tip': label, 'data-sub': tip, onclick: () => set({ onDeath: id }, 'When the hero dies: ' + label) }, label))),
    h('p', { class: 'tb-row-note', style: { margin: '6px 4px 4px' } }, note),
    !chosen && matchLike(lvl) ? h('p', { class: 'tb-row-note', style: { margin: '6px 4px 4px' } }, 'Chosen automatically: in a match, a score game or a survival game the play goes on after a death.') : null);
}

// ---------------------------------------------------------------- V2-08 HUD & timer
function hudSection(ui, ed, st) {
  const hud = st.hud && typeof st.hud === 'object' ? st.hud : {};
  const put = (patch, label) => { const n = { ...hud, ...patch }; for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k]; ed.setSettings({ hud: Object.keys(n).length ? n : undefined }, label); };
  const timer = ['up', 'off'].includes(hud.timer) ? hud.timer : 'auto';
  const kids = [];
  kids.push(h('div', { class: 'tb-row tb-row-col' }, h('label', { class: 'tb-lbl-ico', html: icon('clock', 14) + 'Clock' }), h('div', { class: 'tb-seg', style: SEG_WRAP, 'data-tip': 'The clock in the top corner', 'data-sub': 'Auto: only for races, survive goals and time limits' },
    [['auto', 'Auto'], ['up', 'Stopwatch'], ['off', 'Hidden']].map(([v, l]) => h('button', { style: NOWRAP, class: timer === v ? 'on' : '', onclick: () => put({ timer: v === 'auto' ? undefined : v }, 'Clock: ' + l) }, l)))));
  kids.push(h('p', { class: 'tb-row-note' }, timer === 'up' ? 'A stopwatch runs from the start: great for challenge courses.' : timer === 'off' ? 'No clock on screen (a time limit still counts down).' : (st.timeLimit ?? 0) > 0 ? `Counts down from ${st.timeLimit} s (set in Level ▸ Time limit).` : 'Shows only when time matters.'));
  kids.push(toggleRow('Hearts', 'heart', hud.hearts !== false, (v) => put({ hearts: v ? undefined : false }, v ? 'Show hearts' : 'Hide hearts'), 'The hero’s health'));
  kids.push(toggleRow('Coin & star counters', 'coin', hud.counters !== false, (v) => put({ counters: v ? undefined : false }, v ? 'Show counters' : 'Hide counters'), 'Coins, keys and stars in the corner'));
  kids.push(toggleRow('Goal checklist', 'target', hud.goals !== false, (v) => put({ goals: v ? undefined : false }, v ? 'Show goals' : 'Hide goals'), 'The list of goals for this level'));
  return sec('HUD & timer', ...kids);
}

// ---------------------------------------------------------------- V2-08 Kits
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
function kitsSection(ui, ed, st) {
  const g = currentGame(); const inGame = !!(g && editingLevel() && g.levels[editingLevel()]);
  const on = (k) => (inGame ? !!g.systems?.[k] : Array.isArray(st.kits) && st.kits.includes(k));
  const toggle = (k) => {
    const v = !on(k);
    if (inGame) { setGameKit(k, v); ui.refreshLevel?.(); return; }
    const cur = Array.isArray(st.kits) ? st.kits : []; const n = v ? [...cur, k] : cur.filter((x) => x !== k);
    ed.setSettings({ kits: n.length ? n : undefined }, (v ? 'Kit on: ' : 'Kit off: ') + (KIT_INFO[k]?.label || k));
  };
  return sec('Kits', h('p', { class: 'tb-row-note', style: { marginTop: 0, marginLeft: 0, maxWidth: 'none', textAlign: 'left' } }, inGame ? `Kits of the whole game “${g.title}”: they switch on game systems for every level.` : 'Switch on whole game systems for this level.'),
    h('div', { class: 'tb-mutators tb-kits' }, Object.entries(KIT_INFO).map(([k, info]) => h('button', { class: 'tb-mut' + (on(k) ? ' on' : ''), 'aria-pressed': String(on(k)), 'data-tip': info.label, 'data-sub': info.blurb, onclick: () => toggle(k), html: icon(info.icon, 13) + ' ' + info.label }))));
}
