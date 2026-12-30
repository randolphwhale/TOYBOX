// The controls of Lad's levels (core/levels.js), the same for a level or area (LevelSettings.js) and the whole game (game/TitleDesigner.js).
//   st: the settings in force   level: the level they are for, or none   why: what here asks for levels, in words, or false   put(levels | undefined, label): undefined = when something asks
//   -> [nodes], laid out by row(label, control...) and note(text) of whoever shows them
import { HIGHEST, XP_FROM, cleanLevels, levelsOf, xpFor } from '../core/levels.js';
import { effectIds, effectKind } from '../play/effects.js';
import { MOVE_ORDER, moveLabel } from '../play/player/moveset.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const POINTS = { 'points:stat': 'Points for stats', 'points:skill': 'Points for skills' };
const nameOf = (id) => POINTS[id] || (id.startsWith('move:') ? moveLabel(id.slice(5)) : effectKind(id)?.label || id);
export function levelsControls(st, why, put, { level = {}, row, note, cls = { select: 'tb-select', num: 'tb-num wide', x: 'tb-x', act: 'tb-act' } }) {
  const L = levelsOf(st, level), runs = L.on ?? !!why, set = (patch, label) => put(cleanLevels({ ...L, on: true, ...patch }), label);
  const num = (value, lo, hi, label, on, key, width = '64px') => h('input', { class: cls.num, style: { width, flex: 'none' }, type: 'number', min: lo, max: hi, step: 1, value, 'data-levels': key, 'aria-label': label,
    onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const n = Math.round(+e.target.value); on(Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : value); } });
  const pick = (opts, value, label, on, key, style = {}) => h('select', { class: cls.select, style, 'data-levels': key, 'aria-label': label, onchange: (e) => on(e.target.value) }, opts.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
  const out = [row('Levels and XP', pick([['', 'When needed'], ['on', 'On'], ['off', 'Off']], L.on === undefined ? '' : L.on ? 'on' : 'off', 'Levels and XP', (v) => put(v === '' ? undefined : v === 'off' ? { on: false } : cleanLevels({ ...L, on: true }), 'Levels and XP'), 'on'))];
  if (!runs) { out.push(note(L.on === false ? 'Lad has no level and gets no XP here.' + (why ? ` But ${why}, and that will never happen.` : '') : 'Nothing here gives XP or asks for a level, so Lad has none.')); return out; }
  const all = Array.from({ length: L.top - 1 }, (_, i) => xpFor(L, i + 1)).reduce((a, b) => a + b, 0);
  out.push(row('Highest level', num(L.top, 2, HIGHEST, 'Highest level', (top) => set({ top }, 'Highest level'), 'top')),
    row('Level 2 takes', num(L.first, 1, 99999, 'XP for level 2', (first) => set({ first }, 'XP for level 2'), 'first'), h('small', {}, 'XP')),
    row('Each one after', num(L.more, 0, 99999, 'XP more for each level after', (more) => set({ more }, 'XP more for each level'), 'more'), h('small', {}, 'XP more')),
    note(`Level ${L.top} takes ${all} XP in all${L.from.enemy ? `, or about ${Math.ceil(all / L.from.enemy)} ordinary enemies` : ''}.` + (L.on === undefined && why ? ` Lad has levels here because ${why}.` : '')));
  out.push(h('b', { class: 'lv-head', style: { display: 'block', margin: '8px 0 2px', font: '800 12px var(--font)' } }, 'What gives XP'));
  for (const [k, label] of XP_FROM) out.push(row(label, num(L.from[k], 0, 9999, label, (v) => set({ from: { ...L.from, [k]: v } }, 'XP: ' + label.toLowerCase()), 'from-' + k), h('small', {}, 'XP')));
  out.push(row('Goes to', pick([['one', 'Whoever is played'], ['all', 'The whole party']], L.share, 'Who gets the XP', (share) => set({ share }, 'Who gets the XP'), 'share')));
  out.push(note('An enemy\u2019s own XP bar, in its panel, gives more or less than this. A boss gives ten times as much. Rules can give XP too.'));
  out.push(h('b', { class: 'lv-head', style: { display: 'block', margin: '8px 0 2px', font: '800 12px var(--font)' } }, 'What a level gives Lad'));
  const change = (i, patch) => set({ gives: patch ? L.gives.map((g, j) => (j === i ? { ...g, ...patch } : g)) : L.gives.filter((_, j) => j !== i) }, 'What a level gives');
  L.gives.forEach((g, i) => {
    const k = POINTS[g.id] ? { min: 1, max: 99 } : effectKind(g.id), move = g.id.startsWith('move:'), amount = !move && k?.kind !== 'switch' && num(g.value, k?.min ?? -999, k?.max ?? 999, nameOf(g.id), (value) => value && change(i, { value }), 'value', '52px');
    out.push(h('div', { class: 'lv-give', 'data-give': g.id, style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', padding: '6px 8px', margin: '4px 0', borderRadius: '10px', background: 'var(--soft, #f4f6fc)' } },
      h('div', { style: { flex: '1 1 100%', display: 'flex', alignItems: 'center' } }, h('b', { style: { flex: '1', font: '800 12.5px var(--font)' } }, nameOf(g.id) + (k?.kind === 'percent' ? ' (%)' : '')), h('button', { class: cls.x, 'aria-label': 'Take away ' + nameOf(g.id), html: icon('close', 12), onclick: () => change(i, null) })), amount,
      move ? h('small', {}, 'at level') : pick([['every', 'every'], ['at', 'at level']], g.at != null ? 'at' : 'every', 'When', (v) => change(i, v === 'at' ? { at: g.at ?? 2, every: undefined } : { every: 1, at: undefined }), 'when', { flex: '0 0 84px', width: '84px', minWidth: 0, padding: '0 6px' }),
      g.at != null ? num(g.at, 2, HIGHEST, 'At level', (at) => change(i, { at }), 'at', '52px') : num(g.every, 1, HIGHEST, 'Every so many levels', (every) => change(i, { every }), 'every', '52px'), g.at != null ? null : h('small', {}, g.every === 1 ? 'level' : 'levels')));
  });
  const taken = new Set(L.gives.filter((g) => g.id.startsWith('move:')).map((g) => g.id));
  out.push(h('select', { class: cls.select, 'data-levels': 'add', 'aria-label': 'Add something a level gives', style: { width: '100%' }, onchange: (e) => { const id = e.target.value; if (id) set({ gives: [...L.gives, id.startsWith('move:') ? { id, at: 2 } : { id, value: effectKind(id)?.d ?? 1, every: 1 }] }, 'What a level gives'); } },
    h('option', { value: '' }, '+ Add something a level gives\u2026'), h('optgroup', { label: 'More of what he has' }, [...Object.keys(POINTS), ...effectIds()].map((id) => h('option', { value: id }, nameOf(id)))), h('optgroup', { label: 'A new move' }, MOVE_ORDER.filter((m) => !taken.has('move:' + m)).map((m) => h('option', { value: 'move:' + m }, moveLabel(m))))));
  out.push(note(L.gives.length ? 'A move given here is not his until he reaches its level.' : 'Nothing yet: the level is only a number, for gates, enemies and rules to ask about.'));
  return out;
}
