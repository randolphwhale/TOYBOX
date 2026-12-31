// The controls of Lad's stats and skills (core/stats.js), the same for a level or area (LevelSettings.js) and the whole game (game/TitleDesigner.js).
//   st: the settings in force   why: what here uses them, in words, or false   put(value | undefined, label): undefined = when something uses them
//   -> [nodes], laid out by row(label, control...) and note(text) of whoever shows them
import { MOST_POINTS, PRICES, SIX, STAT_ICONS, TWELVE, cleanSkills, cleanStats, newId, skillsOf, statsOf } from '../core/stats.js';
import { effectIds, effectKind, effectText, isMove, moveIds, nameStats } from '../play/effects.js';
import { healthOf } from '../core/health.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { icon as itemIcon } from '../ui/itemIcons.js';

const CSS = `.st-one{border-radius:10px;background:var(--soft,#f4f6fc);margin:4px 0;font:700 12.5px var(--font)}.st-one>summary{display:flex;align-items:center;gap:7px;padding:8px;cursor:pointer;list-style:none;min-width:0}.st-one>summary::-webkit-details-marker{display:none}
.st-one>summary i{flex:none;width:14px;height:14px;border-radius:50%;background:var(--c,#8f97b8)}.st-one>summary b{font-weight:800}.st-one>summary small{margin-left:auto;color:var(--ink3);text-align:right;font:700 11px/1.2 var(--font)}
.st-in{display:flex;flex-direction:column;gap:6px;padding:0 8px 8px}.st-in>div{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.st-in>div>span:first-child{flex:0 0 62px}.st-in input[type=text]{flex:1 1 90px;min-width:0}.st-in select{flex:1 1 90px;min-width:0;width:auto}
.st-in .n{width:52px!important;flex:none!important;min-width:0}.st-in input[type=color]{width:34px;height:28px;padding:2px;border:0;background:none}.st-fx{border-top:1px solid #0001;padding-top:5px}.st-fx b{flex:1 1 100%;display:flex;align-items:center}.st-fx b button{margin-left:auto}.st-pics{display:flex;flex-wrap:wrap;gap:2px;flex:1 1 160px}.st-pics button{border:0;border-radius:8px;padding:3px;background:none;cursor:pointer;line-height:0}.st-pics button.on{background:#fff;box-shadow:0 0 0 2px var(--c) inset}.st-in .says{color:var(--ink3);font:700 11.5px/1.3 var(--font)}`;
export const css = () => { if (!document.getElementById('st-css')) document.head.append(h('style', { id: 'st-css' }, CSS)); };
const shown = new Set(); // which of them are open, by id: the panel is made anew after every change
const nameOf = (id) => effectKind(id)?.label || id;
// the moves that can still be added to a list of effects, for any menu that has one (weapons, bonuses, stats, skills, levels)
export const moveOptions = (list) => h('optgroup', { label: 'A new move' }, moveIds().filter((id) => !list.some((g) => g.id === id)).map((id) => h('option', { value: id }, nameOf(id))));
export const usualCls = { select: 'tb-select', num: 'tb-num wide', text: 'tb-text', x: 'tb-x', act: 'tb-act' };
export function tools(cls = usualCls) {
  const stop = (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); };
  const num = (v, lo, hi, label, on, step = 1) => h('input', { class: cls.num + ' n', type: 'number', min: lo, max: hi, step, value: v, 'aria-label': label, onkeydown: stop, onchange: (e) => { const n = +e.target.value; on(Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : v); } });
  const pick = (opts, v, label, on, more = {}) => h('select', { class: cls.select, 'aria-label': label, ...more, onchange: (e) => on(e.target.value) }, opts.map(([k, l]) => h('option', { value: k, selected: k === v }, l)));
  const text = (v, label, on) => h('input', { class: cls.text, type: 'text', value: v, maxlength: 24, 'aria-label': label, onkeydown: stop, onchange: (e) => on(e.target.value.trim() || v) });
  // what a point, or a skill, does: any effects. per: also "for every so many points". moves: also a move he learns
  const does = (list, set, { per = false, moves = false, skip = () => false } = {}) => [...list.map((g, i) => {
    const k = effectKind(g.id), put = (p) => set(p ? list.map((x, j) => (j === i ? { ...x, ...p } : x)) : list.filter((_, j) => j !== i)), plain = g.value === true;
    return h('div', { class: 'st-fx', 'data-fx': g.id }, h('b', {}, nameOf(g.id) + (k?.kind === 'percent' ? ' (%)' : ''), h('button', { class: cls.x, 'aria-label': 'Take away ' + nameOf(g.id), html: icon('close', 12), onclick: () => put(null) })),
      plain ? null : num(g.value, k?.min ?? -999, k?.max ?? 999, nameOf(g.id), (value) => value && put({ value }), k?.step ?? 1), per ? h('small', {}, plain ? 'from' : 'for every') : null, per ? num(g.per || 1, 1, MOST_POINTS, 'Points', (n) => put({ per: Math.round(n) })) : null, per ? h('small', {}, ((g.per || 1) === 1 ? 'point' : 'points') + (plain ? ' on' : '')) : null);
  }), h('div', {}, h('select', { class: cls.select, 'aria-label': 'Add what it does', onchange: (e) => { const id = e.target.value; if (id) set([...list, { id, value: effectKind(id)?.kind === 'switch' ? true : effectKind(id)?.d ?? 1 }]); } }, h('option', { value: '' }, '+ Add what it does\u2026'),
    effectIds().filter((id) => !skip(id) && !list.some((g) => g.id === id)).map((id) => h('option', { value: id }, effectKind(id).label)), moves ? moveOptions(list) : null))];
  const one = (x, summary, ...body) => h('details', { class: 'st-one', 'data-one': x.id, open: shown.has(x.id), style: { '--c': x.color || '#8f97b8' }, ontoggle: (e) => { if (e.target.open) shown.add(x.id); else shown.delete(x.id); } }, h('summary', {}, h('i', {}), h('b', {}, x.label), h('small', {}, summary)), h('div', { class: 'st-in' }, ...body));
  return { num, pick, text, does, one };
}
const line = (label, ...kids) => h('div', {}, h('span', {}, label), ...kids), HOW = [['', 'When needed'], ['on', 'On'], ['off', 'Off']];
// the choice at the top of either, and what shows while there are none
function top(R, why, put, clean, T, { label, key, none, off }, { row, note }) {
  const out = [row(label, T.pick(HOW, R.on === undefined ? '' : R.on ? 'on' : 'off', label, (v) => put(v === '' ? undefined : clean({ on: v === 'on', ...(R.own ? { list: R.list } : {}) }), label), { 'data-stats': key }))], runs = R.on ?? !!why;
  if (!runs) out.push(note(R.on === false ? off + (why ? ` But ${why}.` : '') : none)); else if (R.on === undefined) out.push(note(`Lad has these here because ${why}.`)); return [out, runs];
}
const says = (list, st) => effectText(list.filter((g) => !isMove(g.id)), healthOf(st)) || '';
const eachPoint = (gives, st) => { const more = gives.filter((g) => g.value !== true); return more.length ? `Each point: ${says(more.map((g) => ({ ...g, value: g.per > 1 ? g.value / g.per : g.value })).filter((g) => Number.isInteger(g.value) || effectKind(g.id)?.kind === 'percent'), st) || 'see above'}.` : ''; };

export function statsControls(st, why, put, how) {
  css(); const R = statsOf(st), cls = how.cls || usualCls, T = tools(cls), { note } = how; nameStats(R.list); const save = (list, label) => put(cleanStats({ on: true, list }), label);
  const [out, runs] = top(R, why, put, cleanStats, T, { label: 'Stats', key: 'stats', none: 'Nothing here uses stats, so Lad has none.', off: 'Lad has no stats here.' }, how); if (!runs) return out;
  R.list.forEach((s, i) => { const set = (p, label = s.label) => save(R.list.map((x, j) => (j === i ? { ...x, ...p } : x)), 'Stat: ' + label);
    out.push(T.one(s, s.gives.length ? (says(s.gives, st).split(', ')[0] || 'Teaches a move') + (s.gives.length > 1 ? '\u2026' : '') : 'Only a number', line('Name', T.text(s.label, 'Name of the stat', (label) => set({ label }, label)), h('input', { type: 'color', value: s.color, 'aria-label': 'Colour', onchange: (e) => set({ color: e.target.value }) })),
      line('Picture', h('div', { class: 'st-pics' }, STAT_ICONS.map((n) => h('button', { class: n === s.icon ? 'on' : '', 'aria-label': n, 'aria-pressed': String(n === s.icon), html: itemIcon(n, 20), onclick: () => set({ icon: n }) })))),
      line('Starts at', T.num(s.start, 0, MOST_POINTS, 'Starts at', (start) => set({ start: Math.round(start) })), h('small', {}, 'most'), T.num(s.top, 1, MOST_POINTS, 'Most', (v) => set({ top: Math.round(v) }))),
      ...T.does(s.gives, (gives) => set({ gives }), { per: true, moves: true, skip: (id) => id.startsWith('stat:') }), h('p', { class: 'says' }, s.gives.length ? eachPoint(s.gives, st) + (s.gives.some((g) => isMove(g.id)) ? ' A move given here is not his until he has the points.' : '') : 'It does nothing by itself. Doors, rules and talks can still ask for it.'),
      h('button', { class: cls.act, onclick: () => save(R.list.filter((_, j) => j !== i), 'Take away ' + s.label) }, 'Take this stat away'))); });
  out.push(h('div', { style: { display: 'flex', gap: '6px', margin: '6px 0' } }, R.list.length < 12 ? h('button', { class: cls.act, 'data-stats': 'add-stat', style: { flex: '1' }, onclick: () => { const id = newId('new stat', R.list); shown.add(id); save([...R.list, { id, label: 'New stat', icon: STAT_ICONS[R.list.length], color: SIX[R.list.length % 6].color, start: 0, top: 20, gives: [] }], 'New stat'); } }, '+ New stat') : null,
    R.own ? h('button', { class: cls.act, 'data-stats': 'usual-stats', style: { flex: '1' }, onclick: () => put({ on: true }, 'The usual six stats') }, 'Back to the usual six') : null));
  out.push(note('Points come from levels, Stat Shrines and rules. The player spends them in the journal.')); return out;
}
export function skillsControls(st, why, put, how) {
  css(); const R = skillsOf(st), cls = how.cls || usualCls, T = tools(cls), { note } = how; nameStats(statsOf(st).list); const save = (list, label) => put(cleanSkills({ on: true, list }), label);
  const [out, runs] = top(R, why, put, cleanSkills, T, { label: 'Skills', key: 'skills', none: 'Nothing here uses skills, so Lad has none.', off: 'Lad has no skills to learn here.' }, how); if (!runs) return out;
  const cost = (p) => (p.of === 'gift' ? 'Only given' : `${p.n} ${p.of === 'coins' ? 'coin' : 'point'}${p.n === 1 ? '' : 's'}`);
  R.list.forEach((s, i) => { const set = (p, label = s.label) => save(R.list.map((x, j) => (j === i ? { ...x, ...p } : x)), 'Skill: ' + label);
    out.push(T.one(s, cost(s.price), line('Name', T.text(s.label, 'Name of the skill', (label) => set({ label }, label))), line('Price', s.price.of === 'gift' ? null : T.num(s.price.n, 0, 9999, 'Price', (n) => set({ price: { ...s.price, n: Math.round(n) } })), T.pick(PRICES, s.price.of, 'Paid with', (of) => set({ price: { of, n: of === 'coins' && s.price.of !== 'coins' ? 20 : of === 'points' ? Math.min(3, s.price.n || 1) : s.price.n } }))),
      line('Needs', T.pick([['', 'Nothing first'], ...R.list.filter((x) => x.id !== s.id).map((x) => [x.id, x.label])], s.after || '', 'The skill it needs', (after) => set({ after: after || undefined }))),
      ...T.does(s.gives, (gives) => set({ gives }), { moves: true }), h('p', { class: 'says' }, says(s.gives, st) || (s.gives.length ? '' : 'It does nothing by itself. Rules can still ask whether he knows it.')),
      h('button', { class: cls.act, onclick: () => save(R.list.filter((_, j) => j !== i).map((x) => (x.after === s.id ? { ...x, after: undefined } : x)), 'Take away ' + s.label) }, 'Take this skill away'))); });
  out.push(h('div', { style: { display: 'flex', gap: '6px', margin: '6px 0' } }, R.list.length < 40 ? h('button', { class: cls.act, 'data-stats': 'add-skill', style: { flex: '1' }, onclick: () => { const id = newId('new skill', R.list); shown.add(id); save([...R.list, { id, label: 'New skill', price: { of: 'points', n: 1 }, gives: [] }], 'New skill'); } }, '+ New skill') : null,
    R.own ? h('button', { class: cls.act, 'data-stats': 'usual-skills', style: { flex: '1' }, onclick: () => put({ on: true }, 'The usual twelve skills') }, 'Back to the usual twelve') : null));
  out.push(note(`The player learns them in the journal. ${R.own ? '' : `These are the usual ${TWELVE.length}. `}Points come from levels, Stat Shrines and rules; a skill with a price in coins needs no points at all.`)); return out;
}
