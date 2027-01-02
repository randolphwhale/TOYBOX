// Goals in the editor (core/goals.js): the fields of one goal, what it gives, the goals made for several places, and the quests. The same for a
// level or area (LevelSettings.js) and for the whole game (game/TitleDesigner.js).
//   how: { level, st: the settings in force, own: { goals, quests }, put(key, map | undefined, label), cls, note(text), words }
import { OBJECTIVE_TYPES, QUEST_STARTS, STEP_KINDS, cleanGoals, cleanQuests, cleanRewards, describeObjective, goalOf, kindOf, newGoal, questTrouble, rewardText } from '../core/goals.js';
import { CONSUMABLES, KEY_ITEMS } from '../systems/items/items.js';
import { giveGroups, giveLabel } from '../systems/items/gives.js';
import { statsOf } from '../core/stats.js';
import { tablesHere } from './insideTable.js';
import { giveOf } from '../parts/lootRules.js';
import { bonusRows, partsHere } from './bonusRows.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const CSS = `.gl-one{border-radius:10px;background:var(--soft,#f4f6fc);margin:4px 0;font:700 12.5px var(--font)}.gl-one>summary{display:flex;align-items:center;gap:7px;padding:8px;cursor:pointer;list-style:none;min-width:0}.gl-one>summary::-webkit-details-marker{display:none}.gl-one>summary svg{flex:none}.gl-one>summary b{font-weight:800;min-width:0}.gl-one>summary small{margin-left:auto;color:var(--ink3);text-align:right;font:700 11px/1.2 var(--font)}
.gl-in{display:flex;flex-direction:column;gap:6px;padding:0 8px 8px}.gl-f{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font:700 12px var(--font)}.gl-f>span:first-child{flex:0 0 92px;min-width:0}.gl-f input[type=text],.gl-f select,.gl-f textarea{flex:1 1 100px;min-width:0;width:auto}.gl-f .n{width:64px!important;flex:none!important;min-width:0}.gl-f textarea{min-height:44px;resize:vertical;font:600 12.5px/1.35 var(--font);border:0;border-radius:9px;padding:6px 8px;box-shadow:0 0 0 1.5px var(--line) inset;background:#fff;color:inherit}
.gl-step{border-radius:9px;background:#fff;box-shadow:0 0 0 1.5px var(--line) inset;padding:7px;display:flex;flex-direction:column;gap:6px}.gl-step>header{display:flex;align-items:center;gap:5px}.gl-step>header b{flex:none;width:18px;text-align:center;color:var(--ink3)}.gl-step>header select{flex:1 1 90px;min-width:0;width:auto}.gl-step>header button{flex:none}
.gl-h{font:800 12px var(--font);margin:5px 0 0;color:#a5560a}.gl-says{color:var(--ink3);font:700 11.5px/1.35 var(--font);margin:0}.gl-bad{color:#b3372a;font:700 11.5px/1.35 var(--font);margin:0}.gl-btns{display:flex;flex-wrap:wrap;gap:6px}.gl-btns>*{flex:1 1 110px}`;
const css = () => { if (!document.getElementById('gl-css')) document.head.append(h('style', { id: 'gl-css' }, CSS)); };
const shown = new Set(), usualCls = { select: 'tb-select', num: 'tb-num wide', text: 'tb-text', x: 'tb-x', act: 'tb-act' };
const low = (v) => String(v).trim().toLowerCase(), stop = (e) => { e.stopPropagation(); if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') e.target.blur(); };
const line = (label, ...kids) => h('div', { class: 'gl-f' }, h('span', {}, label), ...kids);
const freshId = (base, all) => { const b = low(base).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'goal'; let id = b; for (let i = 2; all?.[id] !== undefined; i++) id = b + '_' + i; return id; };
// what the pieces here are called: people, and places
export function namesHere(level, getDef = () => null) {
  const who = new Set(), place = new Set(); for (const p of level?.parts || []) { const d = getDef(p.type), P = p.props || {}, n = P.name || d?.props?.name?.default || P.tag; if (d?.npc) { who.add(n || d.label); continue; } if (P.zone) place.add(P.zone); if (n && typeof n === 'string') place.add(n); for (const g of [].concat(P.$group || [])) if (g) place.add(g); }
  return { who: [...who], place: [...place, ...who] };
}
const lists = (how) => { const level = how.level, n = namesHere(level, how.def), W = partsHere(level || { settings: {}, parts: [] }); return { ...n, item: [['coin', 'Coins'], ['key', 'Keys'], ['star', 'Stars'], ...[...CONSUMABLES, ...KEY_ITEMS].map((i) => [i.id, i.label]), ...['wood', 'stone', 'metal', 'cloth'].map((x) => [x, x[0].toUpperCase() + x.slice(1)])], W }; };
let nth = 0;
function tools(cls) {
  const T = {
    num: (v, f, on) => h('input', { class: cls.num + ' n', type: 'number', min: f.min, max: f.max, step: f.step || 1, value: v ?? 0, 'aria-label': f.label, onkeydown: stop, onchange: (e) => { const n = parseFloat(e.target.value); if (Number.isFinite(n)) on(Math.min(f.max ?? 1e9, Math.max(f.min ?? 0, n))); else e.target.value = v ?? 0; } }),
    pick: (opts, v, label, on, more = {}) => h('select', { class: cls.select, 'aria-label': label, ...more, onchange: (e) => on(e.target.value) }, opts.map(([k, l]) => h('option', { value: k, selected: k === (v ?? '') }, l)), v && !opts.some(([k]) => k === v) ? h('option', { value: v, selected: true }, String(v)) : null),
    text(v, label, on, { ph = '', names = null, long = false } = {}) { const id = names ? 'gl-names' + nth++ : null, i = h(long ? 'textarea' : 'input', { class: long ? '' : cls.text, ...(long ? {} : { type: 'text' }), value: v || '', placeholder: ph, 'aria-label': label, ...(id ? { list: id } : {}), onkeydown: stop, onchange: (e) => on(e.target.value.trim()) }); if (long) i.value = v || ''; return id ? [i, h('datalist', { id }, names.map((n) => (Array.isArray(n) ? h('option', { value: n[0] }, n[1]) : h('option', { value: n }))))] : [i]; },
    icon: (name, label, onclick, off = false) => h('button', { class: cls.x, 'aria-label': label, 'data-tip': label, disabled: off, html: icon(name, 14), onclick }),
    act: (label, onclick, more = {}) => h('button', { class: cls.act, onclick, ...more }, label),
  };
  return T;
}
// the kinds to choose from; the goals made for several places come first
export const kindOptions = (goals, kinds = OBJECTIVE_TYPES) => [Object.keys(goals || {}).length ? h('optgroup', { label: 'Goals for several places' }, Object.entries(goals).filter(([, g]) => g).map(([id, g]) => h('option', { value: 'goal:' + id }, g.name || describeObjective({ count: 1, ...g })))) : null, h('optgroup', { label: 'A new goal' }, kinds.map((t) => h('option', { value: t.type }, t.label)))];
export const madeOf = (value) => (value.startsWith('goal:') ? { goal: value.slice(5) } : newGoal(value));

// the fields of one goal. put(patch, label)
export function goalFields(g, put, how) {
  css(); const cls = how.cls || usualCls, T = tools(cls), K = kindOf(g.type), L = (how._lists ||= lists(how)), quests = how.st?.quests || {};
  const one = (f) => {
    const v = g[f.key] ?? f.default, set = (x) => put({ [f.key]: x }, f.label);
    if (f.kind === 'number') return line(f.label, T.num(v, f, set));
    if (f.kind === 'select') return line(f.label, T.pick(f.options, v, f.label, set));
    if (f.kind === 'stat') return line(f.label, T.pick(statsOf(how.st || {}).list.map((s) => [s.id, s.label]), v, f.label, set));
    if (f.kind === 'quest') return line(f.label, T.pick([['', 'Choose one\u2026'], ...Object.entries(quests).filter(([, q]) => q).map(([id, q]) => [id, q.name])], v, f.label, set));
    if (f.kind === 'item') return line(f.label, ...T.text(v, f.label, set, { ph: f.placeholder || 'nothing', names: L.item }));
    if (f.kind === 'options') { const all = g.options || [], opts = (o) => put({ options: o }, 'Answers'), to = [['', 'the next step'], ...(how.steps || []).map((s, i) => [s.id, `step ${i + 1}`]), ['end', 'the end']]; return [...all.map((o, i) => line(`Answer ${i + 1}`, ...T.text(o.label, `Answer ${i + 1}`, (label) => opts(all.map((x, j) => (j === i ? { ...x, label } : x)))), h('small', {}, 'leads to'), T.pick(to, o.goto, 'Leads to', (goto) => opts(all.map((x, j) => (j === i ? { ...x, goto } : x)))), T.icon('close', 'Take this answer away', () => opts(all.filter((_, j) => j !== i)), all.length < 2))), all.length < 5 ? T.act('+ Another answer', () => opts([...all, { label: 'Another answer', goto: '' }])) : null]; }
    return line(f.label, ...T.text(v, f.label, set, { ph: f.placeholder, names: f.names ? L[f.names] : null }));
  };
  return (K?.fields || []).flatMap(one).filter(Boolean);
}
// what a goal or a quest gives. put(rewards | undefined, label)
const PLAIN = [['xp', 'XP', 10, 1e6], ['sparks', 'Coins', 10, 1e5], ['stat', 'Stat points', 1, 99], ['skill', 'Skill points', 1, 99]];
export function rewardRows(r0, put, how) {
  css(); const cls = how.cls || usualCls, T = tools(cls), r = cleanRewards(r0), tables = tablesHere(how.level || {}), save = (p, label) => { const v = cleanRewards({ ...r, ...p }); put(Object.keys(v).length ? v : undefined, label); }, gives = r.gives || [], out = [], L = (how._lists ||= lists(how));
  const setGive = (i, fn, label) => save({ gives: fn ? gives.map((e, j) => { if (j !== i) return e; const n = structuredClone(e); fn(n); return n; }) : gives.filter((_, j) => j !== i) }, label);
  for (const [k, label, , max] of PLAIN) if (r[k]) out.push(line(label, T.num(r[k], { min: 0, max, label }, (v) => save({ [k]: v }, label)), T.icon('close', 'Take it away', () => save({ [k]: 0 }, label))));
  gives.forEach((e, i) => out.push(line(e.piece ? how.def?.(e.piece)?.label || e.piece : giveLabel(giveOf(e), tables), h('small', {}, '\u00d7'), T.num(Array.isArray(e.n) ? e.n[0] : 1, { min: 1, max: 99, label: 'How many' }, (v) => setGive(i, (n) => { if (v > 1) n.n = [v, v]; else delete n.n; }, 'How many')), T.icon('close', 'Take it away', () => setGive(i, null, 'Take a reward away'))), ...(how.ed ? bonusRows({ ed: how.ed }, e, (fn, label) => setGive(i, fn, label)) : [])));
  if (r.table !== undefined) out.push(line('Treasure', T.pick(Object.entries(tables).map(([id, t]) => [id, t.label || id]), r.table, 'Loot table', (table) => save({ table }, 'Treasure')), T.icon('close', 'Take it away', () => save({ table: '' }, 'Treasure'))));
  if (r.channel !== undefined) out.push(line('Switches on', T.pick('ABCDEFGH'.split('').map((c) => [c, 'Channel ' + c]), r.channel, 'Channel', (channel) => save({ channel }, 'Channel')), T.icon('close', 'Take it away', () => save({ channel: '' }, 'Channel'))));
  if (r.flag !== undefined) out.push(line('Is remembered as', ...T.text(r.flag, 'Game flag', (flag) => save({ flag }, 'Game flag')), T.icon('close', 'Take it away', () => save({ flag: '' }, 'Game flag'))));
  const groups = giveGroups(tables, L.W), add = (v) => { if (!v) return; const plain = PLAIN.find((p) => p[0] === v); if (plain) return save({ [v]: plain[2] }, plain[1]); if (v === 'table') return save({ table: 'treasure_s' }, 'Treasure'); if (v === 'channel') return save({ channel: 'A' }, 'Channel'); if (v === 'flag') return save({ flag: 'quest done' }, 'Game flag'); save({ gives: [...gives, { give: v, w: 1 }] }, 'Add a reward'); };
  out.push(h('div', { class: 'gl-f' }, h('select', { class: cls.select, 'data-goal': 'reward', 'aria-label': 'Add a reward', onchange: (e) => add(e.target.value) }, h('option', { value: '' }, '+ Add a reward\u2026'), PLAIN.filter(([k]) => !r[k]).map(([k, l]) => h('option', { value: k }, l)), h('option', { value: 'table' }, 'Something from a loot table'), h('option', { value: 'channel' }, 'Switch something on'), h('option', { value: 'flag' }, 'Have the game remember it'),
    gives.length < 12 ? groups.map((g) => { const l = g.list.filter((x) => !['sparks', 'xp', 'nothing'].includes(x.give)); return l.length ? h('optgroup', { label: g.label }, l.map((x) => h('option', { value: x.give }, x.label))) : null; }) : null)));
  return out;
}
const card = (id, head, small, ...body) => h('details', { class: 'gl-one', 'data-one': id, open: shown.has(id), ontoggle: (e) => { if (e.target.open) shown.add(id); else shown.delete(id); } }, h('summary', {}, ...head, h('small', {}, small)), h('div', { class: 'gl-in' }, ...body));

// ---- goals made once, for several places
export function sharedGoals(how) {
  css(); const cls = how.cls || usualCls, T = tools(cls), all = how.st?.goals || {}, own = how.own.goals || {}, save = (map, label) => how.put('goals', cleanGoals(map) || undefined, label), out = [];
  for (const [id, g] of Object.entries(all)) {
    const mine = own[id] !== undefined, set = (p, label = 'Goal') => { shown.add('g:' + id); save({ ...own, [id]: { ...g, ...p } }, label); }, says = describeObjective({ ...g, label: '', count: g.count || (['collect', 'defeat', 'pins'].includes(g.type) ? 'all' : 1) });
    out.push(card('g:' + id, [h('span', { html: icon(kindOf(g.type)?.icon || 'target', 15) }), h('b', {}, g.name || says)], mine || how.whole ? says : 'From the whole game', line('Name', ...T.text(g.name, 'Name of the goal', (name) => set({ name }, 'Name'))), line('Kind', T.pick(OBJECTIVE_TYPES.filter((t) => t.type !== 'reach_goal' && t.type !== 'race').map((t) => [t.type, t.label]), g.type, 'Kind', (type) => save({ ...own, [id]: { ...newGoal(type), name: g.name } }, 'Kind of goal'))), ...goalFields(g, set, how),
      h('div', { class: 'gl-btns' }, mine ? T.act(how.whole || !how.below?.goals?.[id] ? 'Take this goal away' : 'Back to the whole game\u2019s', () => { const n = { ...own }; delete n[id]; save(n, 'Take a goal away'); }) : null)));
  }
  out.push(h('div', { class: 'gl-btns' }, h('select', { class: cls.select, 'data-goal': 'share-new', 'aria-label': 'New shared goal', onchange: (e) => { const t = e.target.value; if (!t) return; const id = freshId(kindOf(t).label, all); shown.add('g:' + id); save({ ...own, [id]: { ...newGoal(t), name: kindOf(t).label } }, 'New goal for several places'); } }, h('option', { value: '' }, '+ New shared goal\u2026'), OBJECTIVE_TYPES.filter((t) => t.type !== 'reach_goal' && t.type !== 'race').map((t) => h('option', { value: t.type }, t.label)))));
  out.push(how.note(Object.keys(all).length ? 'Level goals, quests, gates and rules can all use these. Change one here and it changes everywhere.' : 'A goal made here can be used by level goals, quests, gates and rules at the same time.')); return out;
}

// ---- quests
const STARTS = [['', 'By talking to the giver'], ['level', 'By itself'], ['rule', 'Only through a rule or a talk']];
export function questControls(how) {
  css(); const cls = how.cls || usualCls, T = tools(cls), all = how.st?.quests || {}, goals = how.st?.goals || {}, own = how.own.quests || {}, L = (how._lists ||= lists(how)), save = (map, label) => how.put('quests', cleanQuests(map) || undefined, label), out = [];
  for (const [id, q] of Object.entries(all)) {
    const mine = own[id] !== undefined, set = (p, label = 'Quest') => { shown.add('q:' + id); save({ ...own, [id]: { ...q, ...p } }, `Quest: ${label}`); }, steps = q.steps || [], put = (list, label) => set({ steps: list }, label);
    const step = (s, i) => {
      const g = goalOf(s, goals), sub = { ...how, steps, _lists: L }, shared = !!s.goal;
      return h('div', { class: 'gl-step', 'data-step': i }, h('header', {}, h('b', {}, String(i + 1)), h('select', { class: cls.select, 'aria-label': `Step ${i + 1}`, onchange: (e) => put(steps.map((x, j) => (j === i ? { ...madeOf(e.target.value), id: s.id } : x)), 'Step') }, kindOptions(goals, STEP_KINDS)), T.icon('up', 'Move up', () => { const l = [...steps]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; put(l, 'Move a step'); }, i === 0), T.icon('trash', 'Take this step away', () => put(steps.filter((_, j) => j !== i), 'Take a step away'))),
        ...(shared ? [h('p', { class: 'gl-says' }, g ? describeObjective({ count: 1, ...g }) + '.' : 'This goal is gone.'), line('Earlier progress', T.pick([['', 'Does not count'], ['yes', 'Counts']], s.earlier ? 'yes' : '', 'Earlier progress', (v) => put(steps.map((x, j) => (j === i ? { ...x, earlier: v === 'yes' } : x)), 'Earlier progress')))] : goalFields(s, (p, label) => put(steps.map((x, j) => (j === i ? { ...x, ...p } : x)), label), sub)));
    };
    const cards = steps.map(step); cards.forEach((el, i) => { el.querySelector('header select').value = steps[i].goal ? 'goal:' + steps[i].goal : steps[i].type; });
    const bad = how.level ? questTrouble(q, how.level, { goals, quests: all, names: L.place }) : [], gets = rewardText(q.rewards).join(', ');
    out.push(card('q:' + id, [h('span', { html: icon('flag', 15) }), h('b', {}, q.name)], mine || how.whole ? (bad.length ? 'Not ready yet' : `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`) : 'From the whole game',
      line('Name', ...T.text(q.name, 'Name of the quest', (name) => set({ name: name || q.name }, 'Name'))), line('Starts', T.pick(STARTS, q.start || '', 'Starts', (start) => set({ start }, 'Starts'))), line('Giver', ...T.text(q.giver, 'Giver', (giver) => set({ giver }, 'Giver'), { ph: 'anyone\u2019s name', names: L.who })), line('What it is about', ...T.text(q.summary, 'What it is about', (summary) => set({ summary }, 'What it is about'), { long: true, ph: 'Shown in the journal' })),
      h('p', { class: 'gl-h' }, 'Steps, one after another'), ...cards, steps.length < 40 ? h('div', { class: 'gl-f' }, h('select', { class: cls.select, 'data-goal': 'step', 'aria-label': 'Add a step', onchange: (e) => { if (e.target.value) put([...steps, { ...madeOf(e.target.value), id: freshId('s' + (steps.length + 1), Object.fromEntries(steps.map((s) => [s.id, 1]))) }], 'Add a step'); } }, h('option', { value: '' }, '+ Add a step\u2026'), kindOptions(goals, STEP_KINDS))) : null,
      h('p', { class: 'gl-h' }, 'Rewards'), ...rewardRows(q.rewards, (rewards, label) => set({ rewards }, label), how),
      card('m:' + id, [h('b', {}, 'What the giver says')], '', line('First', ...T.text(q.offer, 'First', (offer) => set({ offer }, 'What the giver says'), { long: true, ph: 'I could use a hand.' })), line('Meanwhile', ...T.text(q.busy, 'Meanwhile', (busy) => set({ busy }, 'What the giver says'), { long: true, ph: 'How is it going?' })), line('Afterwards', ...T.text(q.thanks, 'Afterwards', (thanks) => set({ thanks }, 'What the giver says'), { long: true, ph: 'Their usual lines' }))),
      card('n:' + id, [h('b', {}, 'When it is offered')], '', line('After the quest', T.pick([['', 'None'], ...Object.entries(all).filter(([k]) => k !== id).map(([k, x]) => [k, x.name])], q.needs, 'After the quest', (needs) => set({ needs }, 'After the quest'))), line('Only during', ...T.text(q.during, 'Only during', (during) => set({ during }, 'Only during'), { ph: 'e.g. winter, dusk or rain' })), line('Again', T.pick([['', 'Only once'], ['yes', 'Any number of times']], q.repeat ? 'yes' : '', 'Again', (v) => set({ repeat: v === 'yes' }, 'Again')))),
      ...bad.slice(0, 4).map((t) => h('p', { class: 'gl-bad' }, t)), gets && !bad.length ? h('p', { class: 'gl-says' }, `Gives ${gets}.`) : null,
      h('div', { class: 'gl-btns' }, T.act('Copy', () => { const k = freshId(q.name, all); shown.add('q:' + k); save({ ...own, [k]: { ...structuredClone(q), name: q.name + ' 2' } }, 'Copy a quest'); }), mine ? T.act(how.whole || !how.below?.quests?.[id] ? 'Take this quest away' : 'Back to the whole game\u2019s', () => { const n = { ...own }; delete n[id]; save(n, 'Take a quest away'); }) : null)));
  }
  const start = (e) => { const v = e.target.value; if (!v) return; const giver = L.who[0] || 'Elder Bramwell', made = v === 'empty' ? { name: 'New quest', steps: [] } : QUEST_STARTS[+v][1](giver), id = freshId(made.name, all); shown.add('q:' + id); save({ ...own, [id]: { ...made, giver } }, 'New quest'); };
  out.push(h('div', { class: 'gl-btns' }, h('select', { class: cls.select, 'data-goal': 'new-quest', 'aria-label': 'New quest', onchange: start }, h('option', { value: '' }, '+ New quest\u2026'), h('option', { value: 'empty' }, 'An empty one'), QUEST_STARTS.map(([l], i) => h('option', { value: i }, l)))));
  if (!Object.keys(all).length) out.push(how.note('A quest is a row of goals, one after another. Anyone in the level can give it, or it starts by itself.')); return out;
}
