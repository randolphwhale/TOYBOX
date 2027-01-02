// "Level & species" in the panel of an enemy: how strong it is, and saving its colour as a species that others of that kind and colour follow.
// The record and the rules: parts/speciesRules.js. Also used by the Inside section (what a species holds) and Appearance (what a colour means).
import { h } from './dom.js';
import { icon } from './icons.js';
import { SetSettings, Batch } from './History.js';
import { viewState } from './rulesView.js'; // the game board sets game and editGame there
import { mainArea } from '../game/forPlay.js';
import { healthOf } from '../core/health.js';
import { inForce } from './SystemsDisplays.js';
import { heroWords } from './heroWords.js';
import { palette, coverage } from '../gfx/appearance.js';
import { colourFamilies, slotDesign } from '../gfx/paletteShades.js';
import { ofLevel, strengthOf, adjusted, adjustTo, placeLevel, wholeLevel } from '../systems/enemyLevels.js';
import { whenFor } from '../parts/insideRules.js';
import { CARRIES, speciesOf, speciesLike, asSpecies, given, paintOf, mergeSpecies, cleanSpecies } from '../parts/speciesRules.js';

const CSS = `
.tb-sp-row{display:flex;flex-wrap:wrap;gap:8px 10px;margin:9px 0 6px}
.tb-sp-one{display:flex;flex-direction:column;align-items:center;gap:4px;width:62px;border:0;background:none;padding:0;cursor:pointer;font:800 10.5px/1.15 var(--font);color:var(--ink2);text-align:center}
.tb-sp-one i{width:34px;height:34px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1.5px var(--line);box-sizing:border-box}
.tb-sp-one.on{color:var(--ink)}.tb-sp-one.on i{box-shadow:0 0 0 3px #e4572e}
.tb-sp-one:focus-visible{outline:2px solid #e4572e;outline-offset:3px;border-radius:9px}
.tb-sp-name{display:flex;gap:6px;margin:8px 0}.tb-sp-name input{flex:1;min-width:0}
.tb-sp-does{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 2px}
.tb-sp-does button{display:flex;align-items:center;gap:4px;padding:6px 10px;border:0;border-radius:9px;background:#fde2da;color:#9c3414;font:800 11.5px var(--font);cursor:pointer}
.tb-sp-does button:hover{background:#fbd0c3}
.tb-sp-own label::after{content:'';display:inline-block;width:7px;height:7px;margin-left:5px;border-radius:50%;background:#e4572e;vertical-align:middle}
.tb-sp-back{width:26px;height:26px;border:0;border-radius:8px;background:#fde2da;color:#9c3414;cursor:pointer;flex:none;display:grid;place-items:center}
`;
let styled = false;
const style = () => { if (!styled) { styled = true; document.head.append(h('style', { id: 'tb-species' }, CSS)); } };
const inGame = () => viewState.game?.() || null, NAMES = { $lvl: 'level', $rank: 'health', $hp: 'health', $power: 'damage', $xp: 'XP', $inside: 'what is inside' };

// every species that counts in this level
export const speciesHere = (level) => mergeSpecies(inGame()?.options?.species, mainArea(level)?.settings?.species, level?.settings?.species);
// a placed piece with what its species gives it: what the panel shows, and what will play
export const effective = (ed, part) => asSpecies(part, speciesHere(ed.store.getLevel()));

// The main colour of a piece: where $look keeps it, and what it is as made
export function mainColour(ed, part, def) {
  const named = Array.isArray(def?.palette) && !def.oldLook?.(part) && def.palette[0];
  if (named) { const orig = slotDesign(named, part); return { keys: [named.key, orig, ...(named.shades || []).map((x) => x.slice(1).toLowerCase())], orig: '#' + orig }; }
  const model = ed.scene3d.entries.get(part.id)?.model, area = coverage(model), size = (k) => area.get(k) || 0, all = palette(model); if (!all.length) return { keys: [], orig: null };
  const one = ed.registry.isLegacy(def.id) || def.manyColours, best = (l) => [...l].sort((a, b) => size(b) - size(a)); // these are recoloured one material at a time
  const family = one ? best(all).slice(0, 1) : colourFamilies(all).map(best).sort((a, b) => size(b[0]) - size(a[0]))[0]; return { keys: family, orig: '#' + family[0] };
}
// $look with the main colour of a species
// in the same box that its own colours would write to: legacy pieces are recoloured one material at a time (editor/appearance.js)
function painted(look, s, part, def, legacy) {
  const n = { ...look }; for (const box of ['colors', 'palette']) if (n[box]) { n[box] = { ...n[box] }; for (const k of s.keys) delete n[box][k]; if (!Object.keys(n[box]).length) delete n[box]; }
  if (s.hex) { const box = (legacy || def.manyColours) && !Array.isArray(def.palette) ? 'colors' : 'palette'; n[box] = { ...n[box], [s.keys[0]]: s.hex }; }
  return Object.keys(n).length ? n : undefined;
}

// ---- writing. A species is kept in the game when the level belongs to one, or in the level: one undo step either way
const inLevel = (level, id) => !inGame() || (level.settings?.species || {})[id] !== undefined;
function write(ed, id, rec, label, level = inLevel(ed.store.getLevel(), id)) {
  const put = (all) => cleanSpecies(all) || undefined, was = structuredClone(level ? ed.store.getLevel().settings?.species : inGame().options?.species), next = { ...was };
  if (rec === undefined) delete next[id]; else next[id] = rec; const to = put(next);
  if (level) return ed.history.push(new SetSettings({ species: was }, { species: to }, label));
  const set = (v) => () => viewState.editGame(label, (g) => { g.options ||= {}; if (v) g.options.species = structuredClone(v); else delete g.options.species; }); ed.history.push({ label, do: set(to), undo: set(was) });
}
function asOne(ed, label, fn) { const H = ed.history, n = H.undoStack.length; fn(); const did = H.undoStack.splice(n); if (did.length) H.push(did.length > 1 ? new Batch(did, label) : did[0], false); ed.ui.schedulePanel(true); }
const drop = (c, keys, label) => { for (const k of keys.slice(1)) c.live(k, undefined); c.set(keys[0], undefined, label); };
const newId = (all, name) => { const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'species'; let n = id, k = 2; while (all[n]) n = id + '_' + k++; return n; };
// putting one piece's own settings into its species, and taking them off the piece
export function saveTo(c, id, rec) {
  const own = {}; for (const k of CARRIES) if (c.parts[0].props?.[k] !== undefined) own[k] = structuredClone(c.parts[0].props[k]);
  asOne(c.ed, `Save to ${rec.name}`, () => { write(c.ed, id, { ...rec, ...own }, ''); drop(c, CARRIES, ''); });
}
const changedHere = (part) => CARRIES.filter((k) => part.props?.[k] !== undefined);

// Under the colours of an enemy: what this colour means. Returns an element, or null
export function colourNote(c) {
  if (c.parts.length !== 1 || c.defs[0]?.category !== 'enemies') return null; style(); const p = c.parts[0], like = speciesLike(p, speciesHere(c.ed.store.getLevel())); if (!like) return null; const [, s] = like, off = p.props?.$species === false;
  return h('div', { 'data-species-note': '' }, h('p', { class: 'tb-xnote' }, off ? `This has the colour of ${s.name}, but only the colour.` : `This is the colour of ${s.name}, so its level, health and what is inside come along.`),
    h('div', { class: 'tb-sp-does' }, h('button', { onclick: () => c.set('$species', off ? undefined : false, off ? s.name : 'Colour only') }, off ? `Make it a ${s.name}` : 'Colour only')));
}
// In the Inside section: whose this is. key: the setting. Returns an element, or null
export function speciesMark(c, key) {
  if (c.parts.length !== 1) return null; const p = c.parts[0], hit = speciesOf(p, speciesHere(c.ed.store.getLevel())); if (!hit || hit[1][key] === undefined && p.props?.[key] === undefined) return null; style(); const [id, s] = hit;
  if (p.props?.[key] === undefined) return key in given(p, s) ? h('p', { class: 'tb-xnote' }, `From ${s.name}. A change here is for this one only, until you save it to the species.`) : null;
  return h('div', {}, h('p', { class: 'tb-xnote' }, `Changed on this one. Every other ${s.name} keeps its own.`), h('div', { class: 'tb-sp-does' },
    h('button', { 'data-does': 'to-species', onclick: () => asOne(c.ed, `Save to ${s.name}`, () => { write(c.ed, id, { ...s, [key]: structuredClone(p.props[key]) }, ''); c.set(key, undefined, ''); }) }, `Save to ${s.name}`),
    h('button', { 'data-does': 'to-like', onclick: () => c.set(key, undefined, `As ${s.name}`), html: icon('undo', 13) + 'Back to the species' })));
}

function render(el, c) {
  style(); const ed = c.ed, level = ed.store.getLevel(), p0 = c.parts[0], def = c.defs[0], kind = p0.type, same = c.parts.every((p) => p.type === kind), all = speciesHere(level), mine = c.parts.map((p) => speciesOf(p, all)), hit = mine.every((m) => m?.[0] === mine[0]?.[0]) ? mine[0] : null;
  const [id, s] = hit || [], eff = c.parts.map((p) => asSpecies(p, all).props || {}), own = c.parts.length === 1 ? changedHere(p0) : [...new Set(c.parts.flatMap(changedHere))], some = Object.entries(all).filter(([, x]) => x.kind === kind);

  // how strong it is: Level moves the other three, and each of them can be adjusted alone (systems/enemyLevels.js)
  const life = healthOf(inForce(level)), place = placeLevel(inForce(level), level.ext), lvlOf = (p) => wholeLevel(p.$lvl) || place || 1, W = heroWords(level);
  const back = (tip, label, go) => h('button', { class: 'tb-sp-back', 'data-tip': tip, 'aria-label': `${tip}: ${label}`, html: icon('undo', 14), onclick: go });
  { const vals = eff.map((p) => wholeLevel(p.$lvl)), mark = s && own.includes('$lvl'), store = (v) => (v === 0 && !s?.$lvl ? undefined : v);
    const ctl = c.control({ type: 'number', min: 0, max: 50, soft: [0, 50], hard: [0, 50], step: 1, int: true, zero: 'Auto' }, vals, { live: (v) => c.live('$lvl', store(v)), commit: (v) => c.set('$lvl', store(v), 'Level') }, { key: 'species$lvl', label: 'Level' });
    el.append(c.row('Level', ctl, false, W(`Moves its health, damage and XP together. All the way left is Auto: ${place ? `level ${place}, as set for this place` : 'it follows Lad\u2019s level'}, unless it stands in a Level Zone.`), { cls: mark ? 'tb-sp-own' : '', reset: mark ? back(`Back to ${s.name}`, 'Level', () => c.set('$lvl', undefined, `Level as ${s.name}`)) : null })); }
  const part = (key, label, top, tip) => {
    const all3 = eff.map((p) => +({ $hp: 'health', $power: 'damage', $xp: 'xp' }[key] && strengthOf(p, lvlOf(p))[{ $hp: 'health', $power: 'damage', $xp: 'xp' }[key]]).toFixed(2)), mark = s && own.includes(key), mine = eff.some((p) => adjusted(p, key));
    const store = (v) => { const k = adjustTo(eff[0], key, v, lvlOf(eff[0])); return k === undefined && s?.[key] !== undefined ? 1 : k; }, most = Math.max(top, 2 * ofLevel[key](Math.max(...eff.map(lvlOf))));
    const ctl = c.control({ type: 'number', min: key === '$xp' ? 0 : 0.1, max: most, soft: [key === '$xp' ? 0 : 0.5, most], hard: [key === '$xp' ? 0 : 0.1, 500], step: key === '$power' && life.points || key === '$hp' ? 0.1 : 0.5, unit: 'x' }, all3, { live: (v) => c.live(key, store(v)), commit: (v) => c.set(key, store(v), label) }, { key: 'species' + key, label });
    const reset = mark ? back(`Back to ${s.name}`, label, () => c.set(key, undefined, `${label} as ${s.name}`)) : mine && !s ? back('Back to what its level gives', label, () => drop(c, key === '$power' ? [key] : [key, '$rank'], `${label} as its level`)) : null;
    el.append(c.row(label, ctl, false, tip, { cls: mark || (mine && !s) ? 'tb-sp-own' : '', reset }));
  };
  part('$hp', 'Health', 10, 'Times the health it is made with. Adjust it, and it keeps that much more or less when Level moves.');
  part('$power', 'Damage', 5, W('Times what its hits take from Lad. ') + (life.points ? `An ordinary hit takes ${life.hit} here, so 1.2 takes ${Math.round(life.hit * 1.2)}.` : 'Hearts are whole, so it rounds to whole hearts, and one is the least.'));
  part('$xp', 'XP', 10, W('Times the XP Lad gets for beating it, where he earns XP. 0 gives none.'));
  if (eff.length === 1 && strengthOf(eff[0], lvlOf(eff[0])).health > 1) el.append(h('p', { class: 'tb-xnote' }, 'It is tougher than as made, so a stomp takes some of its health instead of finishing it.'));
  if (!same) return void el.append(h('p', { class: 'tb-xnote' }, 'Pick enemies of one kind to see its species.'));

  // the species of this kind, as colours
  const colour = mainColour(ed, p0, def), dot = (name, hex, on, go, extra = {}) => h('button', { class: 'tb-sp-one' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-tip': name, ...extra, onclick: go }, h('i', { style: { background: hex || '#ccc' } }), name);
  if (some.length) {
    const asMade = some.some(([, x]) => !x.hex), become = (x) => () => { c.live('$species', undefined); c.set('$look', (old, p) => painted(old, x, p, c.ed.registry.getDef(p.type), c.ed.registry.isLegacy(p.type)), x.name || 'Recolour'); };
    el.append(h('div', { class: 'tb-sp-row', role: 'group', 'aria-label': 'Species' }, asMade ? null : dot('As made', colour.orig, !paintOf(p0.props?.$look, colour), become({ keys: colour.keys, hex: null }), { 'data-species': '' }), some.map(([k, x]) => dot(x.name, x.hex || x.orig, k === id, become(x), { 'data-species': k }))));
  }
  const like = c.parts.length === 1 && !s && speciesLike(p0, all);
  if (like) return void el.append(h('p', { class: 'tb-xnote' }, `It has the colour of ${like[1].name}, but only the colour.`), h('div', { class: 'tb-sp-does' }, h('button', { onclick: () => c.set('$species', undefined, like[1].name) }, `Make it a ${like[1].name}`)));

  const name = h('input', { class: 'tb-text', type: 'text', value: s?.name || '', placeholder: 'Name, such as Fire ' + def.label, maxlength: 40, spellcheck: 'false', 'aria-label': 'Name of the species', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') s ? name.blur() : save(); }, onchange: () => { const v = name.value.trim(); if (s && v && v !== s.name) asOne(ed, 'Rename the species', () => write(ed, id, { ...s, name: v }, 'Rename the species')); } });
  const save = () => {
    if (!colour.orig) return c.toast('Its colours are not ready yet. Try again in a moment.'); const n = name.value.trim() || def.label, rec = { name: n, kind, keys: colour.keys, orig: colour.orig, hex: paintOf(p0.props?.$look, colour) };
    saveTo(c, newId(all, n), rec); c.toast(`Saved. Every ${def.label} of this colour is a ${n} now.`, 'info', 2600);
  };
  if (!s) { if (!hit && mine.some(Boolean)) return void el.append(h('p', { class: 'tb-xnote' }, 'These are different species.'));
    el.append(h('p', { class: 'tb-xnote' }, 'Save it as a species, and every one of this kind and colour is as strong and holds the same.'), h('div', { class: 'tb-sp-name' }, name), h('div', { class: 'tb-sp-does' }, h('button', { 'data-does': 'save-species', onclick: save, html: icon('plus', 13) + 'Save as a species' }))); return; }

  const count = level.parts.filter((p) => speciesOf(p, all)?.[0] === id).length, here = inLevel(level, id), G = inGame();
  el.append(h('div', { class: 'tb-sp-name' }, name));
  if (G) el.append(c.row('Kept in', c.control({ type: 'select', options: [{ value: 'game', label: 'The whole game' }, { value: 'level', label: 'This level only' }] }, [here ? 'level' : 'game'], { commit: (v) => asOne(ed, 'Where the species is kept', () => { if (v === 'level') write(ed, id, { ...s }, '', true); else { write(ed, id, { ...s }, '', false); write(ed, id, undefined, '', true); } }) }), false, 'A species of the whole game is the same in every level. In this level only: a version of its own, or one that no other level has.'));
  el.append(h('p', { class: 'tb-xnote' }, `${count === 1 ? 'One' : count} in this level.` + (own.length ? ` Changed here: ${own.map((k) => NAMES[k]).join(', ')}.` : '')), h('div', { class: 'tb-sp-does' },
    own.length && c.parts.length === 1 ? h('button', { 'data-does': 'to-species', 'data-tip': `Save to ${s.name}`, 'data-sub': 'What you changed here goes for all of them', onclick: () => saveTo(c, id, s) }, `Save to ${s.name}`) : null,
    own.length ? h('button', { 'data-does': 'to-like', onclick: () => drop(c, CARRIES, `As ${s.name}`), html: icon('undo', 13) + 'Back to the species' }) : null,
    h('button', { 'data-does': 'colour-only', 'data-tip': 'Colour only', 'data-sub': 'This one keeps the colour and nothing else of the species', onclick: () => c.set('$species', false, 'Colour only') }, 'Colour only'),
    h('button', { 'data-does': 'delete-species', 'data-tip': `Delete ${s.name}`, 'data-sub': 'They keep their colour, and nothing else of it', onclick: () => asOne(ed, `Delete ${s.name}`, () => { if (G && here && G.options?.species?.[id]) write(ed, id, undefined, '', true); else write(ed, id, undefined, ''); }), html: icon('trash', 13) + (G && here && G.options?.species?.[id] ? 'Use the game’s version' : 'Delete it') })));
}

export const speciesSection = {
  id: 'species', title: 'Level & species', icon: 'enemies', order: 6, first: true, color: '#e4572e', startsOpen: true,
  appliesTo: (c) => c.defs.length > 0 && c.defs.every((d) => d?.category === 'enemies' && whenFor(d)),
  isOn: (c) => c.parts.some((p) => changedHere(p).some((k) => k !== '$inside') || speciesOf(p, speciesHere(c.ed.store.getLevel()))),
  summary: (c) => { const all = speciesHere(c.ed.store.getLevel()), s = c.parts.length === 1 && speciesOf(c.parts[0], all)?.[1], e = asSpecies(c.parts[0], all).props || {}; return [s && s.name, c.parts.length === 1 && e.$lvl ? 'Level ' + e.$lvl : ''].filter(Boolean).join(' · ') || 'As made'; },
  render,
};
