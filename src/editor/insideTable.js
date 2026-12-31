// The loot table inside a piece ("Inside", insideSection.js): what always comes, what comes by chance, how often it draws, and which table
// it is: its own, one shared under a name, or a built-in one. The table itself: parts/lootRules.js.
import { h } from './dom.js';
import { icon } from './icons.js';
import { SetExt, asOneStep } from './History.js';
import { condPicker, condRows } from './panels/rulesPanel.js';
import { describeCondition } from '../logic/vocab.js';
import { mainArea } from '../game/forPlay.js';
import * as G from '../systems/items/gives.js';
import { BUILTIN_LOOT, lootTable as findTable, previewRewards } from '../systems/items/tables.js';
import { bonusRows, partsHere } from './bonusRows.js';
import { MAX_COUNT } from '../parts/insideRules.js';
import { MAX_ROLLS, MAX_ENTRIES, tablesOf, isTable, isGear, giveOf, amounts, chanceOf, setChance, addEntry, dropEntry, asked } from '../parts/lootRules.js';

export const TABLE_CSS = `
.tb-in-strip{margin:10px 0 0;font:900 12px var(--font);color:#b4520a}
.tb-in-strip small{font:700 11px var(--font);color:var(--ink3);margin-left:6px}
.tb-in-cell{display:flex;flex-direction:column;align-items:center;gap:4px;font:900 11.5px var(--font);color:var(--ink2);font-variant-numeric:tabular-nums}
.tb-in-slot.none{background:repeating-linear-gradient(45deg,#fff,#fff 6px,#f2eee9 6px,#f2eee9 12px);font:900 10px var(--font);color:var(--ink3)}
.tb-in-slot:disabled{cursor:default}.tb-in-slot:disabled:hover{transform:none}
.tb-in-pair{display:flex;align-items:center;gap:6px;font:800 12px var(--font);color:var(--ink3)}
.tb-in-pair input{width:58px;text-align:center}
.tb-in-got{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0 2px}
.tb-in-got span{padding:3px 8px;border-radius:9px;background:var(--soft);font:800 11.5px var(--font);color:var(--ink2)}
.tb-in-got b{color:#d9660f}
.tb-in-does{display:flex;flex-wrap:wrap;gap:6px;margin:9px 0 2px}
.tb-in-cases{display:flex;flex-wrap:wrap;gap:4px;margin:10px 0 4px}.tb-in-cases button{border:0;border-radius:9px;min-height:26px;padding:3px 9px;background:var(--soft);color:var(--ink2);font:800 11.5px/1.2 var(--font);cursor:pointer;text-align:left}.tb-in-cases button.on{background:#d9660f;color:#fff}.tb-in-cases .add{color:#b4520a;display:grid;place-items:center}
.tb-in-slot i.if{left:auto;right:-5px}
.tb-in-does .tb-in-fold{margin:0;padding:5px 9px}
`;
const pct = (v) => (v > 0 && v < 1 ? v.toFixed(1) : Math.round(v)) + '%';
let shownCase = { of: null, i: -1 }; // which of a table's contents are being changed: -1 is its own
let rolled = null; // the last Roll 100: { of: the table as it was, got }

// Where a shared table is kept, and a change to it as one undo step
const homeOf = (level, name) => (isTable(level?.ext?.tables?.[name]) ? 'tables' : isTable(level?.ext?.rpg?.loot?.[name]) ? 'rpg' : null);
function changeShared(c, name, fn, label) {
  const ext = c.ed.store.getLevel().ext, home = homeOf(c.ed.store.getLevel(), name) || 'tables', before = ext?.[home], after = structuredClone(before || {}), list = home === 'rpg' ? after.loot : after, main = tablesHere(c.ed.store.getLevel())[name];
  if (!list[name] && main) list[name] = structuredClone(main); // an area gets its own version of its level's table
  fn(list); c.ed.history.push(new SetExt(home, before, after, label)); c.ui.schedulePanel(true);
}
const asOne = (c, label, fn) => asOneStep(c.ed.history, label, fn);
// the shared tables that count here: in an area, those of its level too
export const tablesHere = (level) => ({ ...tablesOf(mainArea(level)), ...tablesOf(level) });
const users = (level, name) => (level.parts || []).filter((p) => p.props?.$loot === name || (p.type === 'rpg_loot_chest' && p.props?.table === name && !p.props.$inside) || JSON.stringify(p.props?.$inside || '').includes(`"table":${JSON.stringify(name)}`)).length;
const newName = (tables, label) => { const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'table'; let n = id, k = 2; while (tables[n]) n = id + '_' + k++; return n; };

const pair = (vals, lo, hi, commit, label) => { const box = vals.map((v, i) => h('input', { class: 'tb-text', type: 'number', min: lo, max: hi, step: 1, value: v, 'aria-label': `${label} ${i ? 'to' : 'from'}`, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: () => { const n = box.map((b) => Math.round(Math.min(hi, Math.max(lo, +b.value || lo)))); if (n[1] < n[0]) n[i ? 0 : 1] = n[i]; commit(n); } })); return h('span', { class: 'tb-in-pair' }, box[0], 'to', box[1]); };

// s: the setting (insideOf), edit(fn(setting), label): changes it, plain(): back to slots. The rest comes from insideSection.js
export function lootTable(el, c, { s, key, edit, live, plain, slot, picker, pieceName, itemCard, isOpen, openAt, inset }) {
  const level = c.ed.store.getLevel(), tables = tablesHere(level), again = () => c.ui.schedulePanel(true), shared = typeof s.table === 'string' ? s.table : null;
  const builtin = BUILTIN_LOOT, table = shared ? tables[shared] || findTable(shared) : s.table, mine = !shared || !!tables[shared];
  const change = (fn, label) => (shared ? changeShared(c, shared, (l) => fn(l[shared]), label) : edit((x) => fn(x.table), label)), slide = (fn) => { if (!shared) live((x) => fn(x.table)); };
  const row = (label, ctl, tip) => el.append(c.row(label, ctl, false, tip)), copy = () => edit((x) => { x.table = structuredClone(table); delete x.table.label; }, 'Its own table');

  // which table
  const label = (n) => tables[n]?.label || builtin[n]?.label || n.replace(/_/g, ' ');
  row('Table', c.control({ type: 'select', options: [{ value: '', label: 'Its own' }, ...Object.keys(tables).map((n) => ({ value: n, label: label(n) })), ...Object.keys(builtin).filter((n) => !tables[n]).map((n) => ({ value: n, label: `${label(n)} (built in)` }))] }, [shared || ''], { commit: (v) => (v ? edit((x) => { x.table = v; }, 'Loot table') : table && copy()) }), 'Its own table, or one that several pieces share. Change a shared one and it changes for all of them.');
  if (!table) { el.append(h('p', { class: 'tb-xnote' }, `There is no table called “${shared}” any more, so nothing comes out.`)); }
  else if (!mine) el.append(h('p', { class: 'tb-xnote' }, 'A built-in table. Make your own copy to change it.'));
  else {
    const name = h('input', { class: 'tb-text', type: 'text', value: shared ? table.label || shared : '', placeholder: 'Name it to share it', spellcheck: 'false', onkeydown: (e) => { if (e.key === 'Enter') name.blur(); e.stopPropagation(); }, onchange: () => {
      const v = name.value.trim(); if (!v) return again(); if (shared) return change((t) => { t.label = v; }, 'Rename table');
      const id = newName({ ...tables, ...builtin }, v), t = { ...structuredClone(table), label: v }; asOne(c, 'Share the table', () => { changeShared(c, id, (l) => { l[id] = t; }, ''); edit((x) => { x.table = id; }, ''); });
    } }); row('Name', name, 'With a name, other pieces, enemies, chests and quests can use the same table.');
    const n = shared && users(level, shared); if (n > 1) el.append(h('p', { class: 'tb-xnote' }, `${n} pieces use this table. A change here changes it for all of them.`));
  }
  if (!table) { el.append(h('div', { class: 'tb-in-does' }, h('button', { class: 'tb-in-fold', onclick: plain }, 'Plain slots instead'))); return; }

  // what it holds, and what it holds instead while a condition is true
  const cases = Array.isArray(table.cases) ? table.cases : [], where = shared || c.parts[0].id + ':' + inset, ci = shownCase.of === where && cases[shownCase.i] ? shownCase.i : -1, sheet = ci < 0 ? table : cases[ci];
  const inSheet = (fn) => (t) => { const x = ci < 0 ? t : t.cases?.[ci]; if (x) fn(x); }, changeSheet = (fn, l) => change(inSheet(fn), l), slideSheet = (fn) => slide(inSheet(fn)), goTo = (i) => { shownCase = { of: where, i }; openAt(null); again(); };
  const saysIt = (k) => { const t = (k.if || []).map(describeCondition).join(k.any ? ' or ' : ' and '); return t ? t[0].toUpperCase() + t.slice(1) : 'Never yet: say when'; };
  const another = (e) => condPicker(e.currentTarget, (cond) => { const { rolls, entries, guaranteed } = structuredClone(sheet); shownCase = { of: where, i: cases.length }; change((t) => { (t.cases ||= []).push({ if: [cond], rolls: rolls || 1, entries: entries || [], ...(guaranteed && { guaranteed }) }); }, 'Other contents for when\u2026'); });
  if (cases.length) {
    el.append(h('div', { class: 'tb-in-cases', role: 'tablist', 'aria-label': 'When it gives what' }, cases.map((k, i) => h('button', { role: 'tab', class: ci === i ? 'on' : '', 'aria-selected': String(ci === i), 'data-case': i, onclick: () => goTo(i) }, saysIt(k))),
      h('button', { role: 'tab', class: ci < 0 ? 'on' : '', 'aria-selected': String(ci < 0), 'data-case': 'own', onclick: () => goTo(-1) }, 'Otherwise'), mine ? h('button', { class: 'add', 'data-does': 'case', 'data-tip': 'Other contents for when\u2026', 'aria-label': 'Other contents for when\u2026', html: icon('plus', 14), onclick: another }) : null));
    if (ci >= 0 && mine) el.append(condRows(c.ed, sheet, changeSheet, { word: 'when', add: 'when\u2026' }), h('div', { class: 'tb-in-does' }, ci > 0 ? h('button', { class: 'tb-in-fold', 'data-tip': 'Look at this one earlier', 'data-sub': 'The first one that is true is used', onclick: () => { shownCase = { of: where, i: ci - 1 }; change((t) => { t.cases.splice(ci - 1, 0, ...t.cases.splice(ci, 1)); }, 'Order'); } }, 'Earlier') : null,
      h('button', { class: 'tb-in-fold', 'data-does': 'drop-case', onclick: () => { shownCase = { of: where, i: -1 }; change((t) => { t.cases.splice(ci, 1); if (!t.cases.length) delete t.cases; }, 'Take these contents out'); } }, 'Take these contents out')));
  }

  // the two strips
  const nameOf = (e) => (e.piece ? pieceName(e) : G.giveLabel(giveOf(e), tables)), take = (list) => (id, entry) => changeSheet((t) => { const e = entry ? structuredClone(entry) : { piece: id, n: [1, 1] }; if (list === 'g') (t.guaranteed ||= []).push({ ...e, w: 1 }); else addEntry(t, e); }, 'Put ' + (entry ? nameOf(entry) : id) + ' in the table');
  const groups = (list) => [...(list === 'e' && !(sheet.entries || []).some((e) => giveOf(e) === 'nothing') ? [{ label: 'Or', list: [{ give: 'nothing', label: 'Nothing', text: 'Sometimes nothing comes' }] }] : []), ...G.giveGroups(tables, partsHere(level))]
    .map((g) => ({ label: g.label, defs: g.list.map((x) => ({ id: x.give, label: x.label, description: x.text, entry: { give: x.give, n: x.give === 'sparks' ? [5, 10] : x.give === 'xp' ? [10, 20] : [1, 1] }, html: x.give === 'nothing' ? '–' : G.giveIcon(x.give, 40) })) }));
  const strip = (list, title, text, entries) => {
    el.append(h('div', { class: 'tb-in-strip' }, title, h('small', {}, text)), h('div', { class: 'tb-in-slots', 'data-inside-path': key(list) },
      entries.map((e, i) => { const id = list + i, [a, b] = amounts(e), g = giveOf(e), many = b > 1 ? (a === b ? '×' + a : `${a}–${b}`) : null, p = list === 'e' && pct(chanceOf(sheet, i));
        return h('div', { class: 'tb-in-cell' }, slot({ class: 'tb-in-slot' + (isOpen(id) ? ' on' : '') + (g === 'nothing' ? ' none' : ''), disabled: !mine, 'data-slot': key(id), 'aria-pressed': String(isOpen(id)), 'aria-label': nameOf(e), 'data-tip': nameOf(e), 'data-sub': [p && `Comes ${p} of the time`, mine && 'Click to change it'].filter(Boolean).join('. '), onclick: () => openAt(id) }, (piece) => mine && change((t) => { const l = list === 'g' ? t.guaranteed : t.entries; l[i] = { piece, w: l[i].w, n: l[i].n }; }, 'Another piece'),
          e.piece ? (c.ed.registry.getDef(e.piece) ? c.ui.thumbEl(c.ed.registry.getDef(e.piece), 48) : '?') : g === 'nothing' ? 'Nothing' : h('span', { html: G.giveIcon(g, 36) }), many ? h('b', {}, many) : null, e.props?.$inside ? h('i', { html: icon('inside', 13) }) : null, asked(e) ? h('i', { class: 'if', 'data-if': '', html: icon('clock', 13) }) : null), p || null); }),
      mine && entries.length < MAX_ENTRIES ? slot({ class: 'tb-in-slot empty', 'data-slot': 'add-' + list, 'aria-label': list === 'g' ? 'Add what always comes' : 'Add what may come', 'data-tip': list === 'g' ? 'Add what always comes' : 'Add what may come', 'data-sub': 'Click to choose, or drag a piece here from the left', html: icon('plus', 24), onclick: () => picker(list === 'g' ? 'What always comes?' : 'What may come?', take(list), groups(list)) }, (id) => take(list)(id)) : null));
    entries.forEach((e, i) => { if (mine && isOpen(list + i)) el.append(card(list, e, i)); });
  };
  function card(list, e, i) {
    const at = (t) => (list === 'g' ? t.guaranteed : t.entries)[i], on = (fn, l) => changeSheet((t) => { if (at(t)) fn(at(t)); }, l), live1 = (fn) => slideSheet((t) => { if (at(t)) fn(at(t)); }), rows = [], g = giveOf(e);
    if (list === 'e') rows.push(c.row('Chance', c.control({ type: 'number', min: 0, max: 100, soft: [0, 100], hard: [0, 100], step: 1, unit: '%' }, [Math.round(chanceOf(sheet, i) * 10) / 10], { live: (v) => slideSheet((t) => setChance(t, i, v)), commit: (v) => changeSheet((t) => setChance(t, i, v), 'Chance') }, { key: 'inside_w' + key(list + i), label: 'Chance' }), false, 'How often this one is drawn. The others make room, “Nothing” first.'));
    if (g !== 'nothing' && !isGear(e) && !/^(table|clothes):/.test(g)) rows.push(c.row('How many', pair(amounts(e), 1, e.piece ? MAX_COUNT : 9999, (n) => on((o) => { o.n = n; }, 'How many'), 'How many'), false, 'A number between these two, each time.'));
    if (!e.piece) rows.push(...bonusRows(c, e, (fn, l) => on(fn, l)));
    if (mine) rows.push(condRows(c.ed, e, on, { add: (list === 'e' ? 'comes' : 'given') + ' only if\u2026' })); if (list === 'e' && asked(e)) rows.push(h('p', { class: 'tb-xnote' }, 'While it cannot come, the others share its chance.'));
    const out = () => { openAt(null); changeSheet((t) => { if (list === 'e') dropEntry(t, i); else { t.guaranteed.splice(i, 1); if (!t.guaranteed.length) delete t.guaranteed; } }, `Take ${nameOf(e)} out`); };
    return itemCard({ entry: e, name: nameOf(e), id: list + i, on, live: live1, out, rows });
  }
  if (mine || sheet.guaranteed?.length) strip('g', 'Always', 'all of these, every time', sheet.guaranteed || []); strip('e', 'By chance', 'one of these at each draw', sheet.entries || []);

  if (mine) {
    if ((sheet.entries || []).length) row('Draws', c.control({ type: 'number', min: 1, max: MAX_ROLLS, soft: [1, MAX_ROLLS], hard: [1, MAX_ROLLS], step: 1, int: true }, [sheet.rolls || 1], { live: (v) => slideSheet((t) => { t.rolls = v; }), commit: (v) => changeSheet((t) => { t.rolls = Math.round(v); }, 'Draws') }, { key: 'inside_rolls' + inset, label: 'Draws' }), 'How many times it draws one of the slots above.');
    if ((sheet.entries || []).some(isGear)) row('Gear at least', c.control({ type: 'select', options: [0, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20].concat(table.pity || []).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b).map((v) => ({ value: v, label: v ? (v === 1 ? 'Every draw' : `Every ${v} draws`) : 'Only by chance' })) }, [table.pity || 0], { commit: (v) => change((t) => { if (v) t.pity = v; else delete t.pity; }, 'Gear at least') }), 'After this many draws without a weapon or clothes, the next one is.');
  }
  const of = JSON.stringify(sheet), roll = () => {
    const got = {}; Object.assign(got, previewRewards({ ...sheet, cases: undefined, pity: table.pity }, { loot: tables }));
    rolled = { of, got }; again();
  };
  el.append(h('div', { class: 'tb-in-does' },
    h('button', { class: 'tb-in-fold', 'data-does': 'roll', 'data-tip': 'Roll 100', 'data-sub': 'What comes out when it is opened 100 times', onclick: roll, html: icon('dice', 14) + 'Roll 100' }),
    mine && !cases.length ? h('button', { class: 'tb-in-fold', 'data-does': 'case', 'data-tip': 'Other contents for when\u2026', 'data-sub': 'For example one table by day and another at night. Choose the condition, then change the copy it makes', html: icon('clock', 14) + 'Different when\u2026', onclick: another }) : null,
    shared ? h('button', { class: 'tb-in-fold', 'data-does': 'copy', onclick: copy, html: icon('copy', 14) + 'Make my own copy' }) : null,
    h('button', { class: 'tb-in-fold', 'data-does': 'plain', 'data-tip': 'Plain slots', 'data-sub': 'Back to simple slots with the pieces of this table', onclick: plain }, 'Plain slots'),
    shared && mine ? h('button', { class: 'tb-in-fold', 'data-does': 'delete', 'data-tip': 'Delete this table', 'data-sub': 'This piece keeps a copy. Others that use it give nothing.', onclick: () => { const t = structuredClone(table); delete t.label; asOne(c, 'Delete the table', () => { changeShared(c, shared, (l) => { delete l[shared]; }, ''); edit((x) => { x.table = t; }, ''); }); }, html: icon('trash', 14) + 'Delete it' }) : null));
  if (rolled?.of === of) { const list = Object.entries(rolled.got).sort((a, b) => b[1] - a[1]); el.append(h('div', { class: 'tb-in-got' }, list.length ? list.map(([k, v]) => h('span', {}, (k.startsWith('piece:') ? pieceName({ piece: k.slice(6) }) : G.giveLabel(k, tables)) + ' ', h('b', {}, v))) : 'Nothing came out in 100 times.')); }
}
