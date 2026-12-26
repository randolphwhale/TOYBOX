// The loot table inside a piece ("Inside", insideSection.js): what always comes, what comes by chance, how often it draws, and which table
// it is: its own, one shared under a name, or a built-in one of the RPG layer. The table itself: parts/lootRules.js.
import { h } from './dom.js';
import { icon } from './icons.js';
import { SetExt, Batch } from './History.js';
import { mainArea } from '../game/forPlay.js';
import { rpgTools } from '../packs/heads/rpg.js';
import { MAX_COUNT } from '../parts/insideRules.js';
import { MAX_ROLLS, MAX_ENTRIES, tablesOf, isTable, isGear, giveOf, amounts, chanceOf, setChance, addEntry, dropEntry, rollPieces } from '../parts/lootRules.js';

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
.tb-in-does .tb-in-fold{margin:0;padding:5px 9px}
`;
const pct = (v) => (v > 0 && v < 1 ? v.toFixed(1) : Math.round(v)) + '%';
const bare = (g) => (g.startsWith('piece:') ? g.slice(6) : g).replace(/^(gear|wear|table|clothes):@?/, '').replace(/_/g, ' ');
let rolled = null; // the last Roll 100: { of: the table as it was, got }

// Where a shared table is kept, and a change to it as one undo step
const homeOf = (level, name) => (isTable(level?.ext?.tables?.[name]) ? 'tables' : isTable(level?.ext?.rpg?.loot?.[name]) ? 'rpg' : null);
function changeShared(c, name, fn, label) {
  const ext = c.ed.store.getLevel().ext, home = homeOf(c.ed.store.getLevel(), name) || 'tables', before = ext?.[home], after = structuredClone(before || {}), list = home === 'rpg' ? after.loot : after, main = tablesHere(c.ed.store.getLevel())[name];
  if (!list[name] && main) list[name] = structuredClone(main); // an area gets its own version of its level's table
  fn(list); c.ed.history.push(new SetExt(home, before, after, label)); c.ui.schedulePanel(true);
}
// two changes, one undo step
const asOne = (c, label, fn) => { const H = c.ed.history, n = H.undoStack.length; fn(); const did = H.undoStack.splice(n); if (did.length) H.push(did.length > 1 ? new Batch(did, label) : did[0], false); };
// the shared tables that count here: in an area, those of its level too
export const tablesHere = (level) => ({ ...tablesOf(mainArea(level)), ...tablesOf(level) });
const users = (level, name) => (level.parts || []).filter((p) => p.props?.$loot === name || (p.type === 'rpg_loot_chest' && p.props?.table === name && !p.props.$inside) || JSON.stringify(p.props?.$inside || '').includes(`"table":${JSON.stringify(name)}`)).length;
const newName = (tables, label) => { const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'table'; let n = id, k = 2; while (tables[n]) n = id + '_' + k++; return n; };

const pair = (vals, lo, hi, commit, label) => { const box = vals.map((v, i) => h('input', { class: 'tb-text', type: 'number', min: lo, max: hi, step: 1, value: v, 'aria-label': `${label} ${i ? 'to' : 'from'}`, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: () => { const n = box.map((b) => Math.round(Math.min(hi, Math.max(lo, +b.value || lo)))); if (n[1] < n[0]) n[i ? 0 : 1] = n[i]; commit(n); } })); return h('span', { class: 'tb-in-pair' }, box[0], 'to', box[1]); };

// s: the setting (insideOf), edit(fn(setting), label): changes it, plain(): back to slots. The rest comes from insideSection.js
export function lootTable(el, c, { s, key, edit, live, plain, slot, picker, pieceName, itemCard, isOpen, openAt, inset }) {
  const level = c.ed.store.getLevel(), tables = tablesHere(level), again = () => c.ui.schedulePanel(true), shared = typeof s.table === 'string' ? s.table : null;
  const gives = (t) => [...(t?.guaranteed || []), ...(t?.entries || [])].some((e) => !e.piece && giveOf(e) !== 'nothing'), rpg = rpgTools(c.ed, again, !!shared && !tables[shared] || gives(isTable(s.table) ? s.table : tables[shared]));
  const G = rpg.kit?.gives, builtin = rpg.kit?.loot.BUILTIN_LOOT || {}, table = shared ? tables[shared] || rpg.kit?.loot.lootTable(shared) : s.table, mine = !shared || !!tables[shared];
  const change = (fn, label) => (shared ? changeShared(c, shared, (l) => fn(l[shared]), label) : edit((x) => fn(x.table), label)), slide = (fn) => { if (!shared) live((x) => fn(x.table)); };
  const row = (label, ctl, tip) => el.append(c.row(label, ctl, false, tip)), copy = () => edit((x) => { x.table = structuredClone(table); delete x.table.label; }, 'Its own table');

  // which table
  const label = (n) => tables[n]?.label || builtin[n]?.label || n.replace(/_/g, ' ');
  row('Table', c.control({ type: 'select', options: [{ value: '', label: 'Its own' }, ...Object.keys(tables).map((n) => ({ value: n, label: label(n) })), ...(rpg.on ? Object.keys(builtin).filter((n) => !tables[n]).map((n) => ({ value: n, label: `${label(n)} (built in)` })) : [])] }, [shared || ''], { commit: (v) => (v ? edit((x) => { x.table = v; }, 'Loot table') : table && copy()) }), 'Its own table, or one that several pieces share. Change a shared one and it changes for all of them.');
  if (!table) { el.append(h('p', { class: 'tb-xnote' }, rpg.on && !rpg.kit ? 'Opening the table…' : builtin[shared] ? 'A built-in RPG table. It gives nothing until RPG is on in this level.' : `There is no table called “${shared}” any more, so nothing comes out.`)); }
  else if (!mine) el.append(h('p', { class: 'tb-xnote' }, 'A built-in table. Make your own copy to change it.'));
  else {
    const name = h('input', { class: 'tb-text', type: 'text', value: shared ? table.label || shared : '', placeholder: 'Name it to share it', spellcheck: 'false', onkeydown: (e) => { if (e.key === 'Enter') name.blur(); e.stopPropagation(); }, onchange: () => {
      const v = name.value.trim(); if (!v) return again(); if (shared) return change((t) => { t.label = v; }, 'Rename table');
      const id = newName({ ...tables, ...builtin }, v), t = { ...structuredClone(table), label: v }; asOne(c, 'Share the table', () => { changeShared(c, id, (l) => { l[id] = t; }, ''); edit((x) => { x.table = id; }, ''); });
    } }); row('Name', name, 'With a name, other pieces, enemies, chests and quests can use the same table.');
    const n = shared && users(level, shared); if (n > 1) el.append(h('p', { class: 'tb-xnote' }, `${n} pieces use this table. A change here changes it for all of them.`));
  }
  if (!table) { el.append(h('div', { class: 'tb-in-does' }, h('button', { class: 'tb-in-fold', onclick: plain }, 'Plain slots instead'))); return; }

  // the two strips
  const nameOf = (e) => (e.piece ? pieceName(e) : G ? G.giveLabel(giveOf(e), tables) : bare(giveOf(e))), take = (list) => (id, entry) => change((t) => { const e = entry ? structuredClone(entry) : { piece: id, n: [1, 1] }; if (list === 'g') (t.guaranteed ||= []).push({ ...e, w: 1 }); else addEntry(t, e); }, 'Put ' + (entry ? nameOf(entry) : id) + ' in the table');
  const groups = (list) => [...(list === 'e' && !(table.entries || []).some((e) => giveOf(e) === 'nothing') ? [{ label: 'Or', list: [{ give: 'nothing', label: 'Nothing', text: 'Sometimes nothing comes' }] }] : []), ...(rpg.on && G ? G.giveGroups(tables) : [])]
    .map((g) => ({ label: g.label, defs: g.list.map((x) => ({ id: x.give, label: x.label, description: x.text, entry: { give: x.give, n: x.give === 'sparks' ? [5, 10] : x.give === 'xp' ? [10, 20] : [1, 1] }, html: x.give === 'nothing' ? '–' : G.giveIcon(x.give, 40) })) }));
  const strip = (list, title, text, entries) => {
    el.append(h('div', { class: 'tb-in-strip' }, title, h('small', {}, text)), h('div', { class: 'tb-in-slots', 'data-inside-path': key(list) },
      entries.map((e, i) => { const id = list + i, [a, b] = amounts(e), g = giveOf(e), many = b > 1 ? (a === b ? '×' + a : `${a}–${b}`) : null, p = list === 'e' && pct(chanceOf(table, i));
        return h('div', { class: 'tb-in-cell' }, slot({ class: 'tb-in-slot' + (isOpen(id) ? ' on' : '') + (g === 'nothing' ? ' none' : ''), disabled: !mine, 'data-slot': key(id), 'aria-pressed': String(isOpen(id)), 'aria-label': nameOf(e), 'data-tip': nameOf(e), 'data-sub': [p && `Comes ${p} of the time`, mine && 'Click to change it'].filter(Boolean).join('. '), onclick: () => openAt(id) }, (piece) => mine && change((t) => { const l = list === 'g' ? t.guaranteed : t.entries; l[i] = { piece, w: l[i].w, n: l[i].n }; }, 'Another piece'),
          e.piece ? (c.ed.registry.getDef(e.piece) ? c.ui.thumbEl(c.ed.registry.getDef(e.piece), 48) : '?') : g === 'nothing' ? 'Nothing' : h('span', { html: G ? G.giveIcon(g, 36) : '…' }), many ? h('b', {}, many) : null, e.props?.$inside ? h('i', { html: icon('inside', 13) }) : null), p || null); }),
      mine && entries.length < MAX_ENTRIES ? slot({ class: 'tb-in-slot empty', 'data-slot': 'add-' + list, 'aria-label': list === 'g' ? 'Add what always comes' : 'Add what may come', 'data-tip': list === 'g' ? 'Add what always comes' : 'Add what may come', 'data-sub': 'Click to choose, or drag a piece here from the left', html: icon('plus', 24), onclick: () => picker(list === 'g' ? 'What always comes?' : 'What may come?', take(list), groups(list)) }, (id) => take(list)(id)) : null));
    entries.forEach((e, i) => { if (mine && isOpen(list + i)) el.append(card(list, e, i)); });
  };
  function card(list, e, i) {
    const at = (t) => (list === 'g' ? t.guaranteed : t.entries)[i], on = (fn, l) => change((t) => { if (at(t)) fn(at(t)); }, l), live1 = (fn) => slide((t) => { if (at(t)) fn(at(t)); }), rows = [], g = giveOf(e);
    if (list === 'e') rows.push(c.row('Chance', c.control({ type: 'number', min: 0, max: 100, soft: [0, 100], hard: [0, 100], step: 1, unit: '%' }, [Math.round(chanceOf(table, i) * 10) / 10], { live: (v) => slide((t) => setChance(t, i, v)), commit: (v) => change((t) => setChance(t, i, v), 'Chance') }, { key: 'inside_w' + key(list + i), label: 'Chance' }), false, 'How often this one is drawn. The others make room, “Nothing” first.'));
    if (g !== 'nothing' && !isGear(e) && !/^(table|clothes):/.test(g)) rows.push(c.row('How many', pair(amounts(e), 1, e.piece ? MAX_COUNT : 9999, (n) => on((o) => { o.n = n; }, 'How many'), 'How many'), false, 'A number between these two, each time.'));
    if (isGear(e)) {
      const own = Array.isArray(e.lvl); rows.push(c.row('Its level', c.control({ type: 'select', options: [{ value: 'as', label: 'As the enemy, chest or Lad' }, { value: 'own', label: 'Between two levels' }] }, [own ? 'own' : 'as'], { commit: (v) => on((o) => { if (v === 'own') o.lvl = [1, 10]; else delete o.lvl; }, 'Gear level') }), false, 'The level of the weapon or clothes that come out.'));
      if (own) rows.push(c.row('Levels', pair(e.lvl, 1, 50, (n) => on((o) => { o.lvl = n; }, 'Gear level'), 'Level'), false, 'A level between these two.'));
    }
    const out = () => { openAt(null); change((t) => { if (list === 'e') dropEntry(t, i); else { t.guaranteed.splice(i, 1); if (!t.guaranteed.length) delete t.guaranteed; } }, `Take ${nameOf(e)} out`); };
    return itemCard({ entry: e, name: nameOf(e), id: list + i, on, live: live1, out, rows });
  }
  if (mine || table.guaranteed?.length) strip('g', 'Always', 'all of these, every time', table.guaranteed || []); strip('e', 'By chance', 'one of these at each draw', table.entries || []);

  if (mine) {
    if ((table.entries || []).length) row('Draws', c.control({ type: 'number', min: 1, max: MAX_ROLLS, soft: [1, MAX_ROLLS], hard: [1, MAX_ROLLS], step: 1, int: true }, [table.rolls || 1], { live: (v) => slide((t) => { t.rolls = v; }), commit: (v) => change((t) => { t.rolls = Math.round(v); }, 'Draws') }, { key: 'inside_rolls' + inset, label: 'Draws' }), 'How many times it draws one of the slots above.');
    if ((table.entries || []).some(isGear)) row('Gear at least', c.control({ type: 'select', options: [0, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20].concat(table.pity || []).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b).map((v) => ({ value: v, label: v ? (v === 1 ? 'Every draw' : `Every ${v} draws`) : 'Only by chance' })) }, [table.pity || 0], { commit: (v) => change((t) => { if (v) t.pity = v; else delete t.pity; }, 'Gear at least') }), 'After this many draws without a weapon or clothes, the next one is.');
    if (gives(table) && !rpg.on) el.append(h('p', { class: 'tb-xnote' }, 'XP, purse coins, potions and gear wait until RPG is on in this level. The pieces come out anyway.'));
  }
  const of = JSON.stringify(table), roll = () => {
    const got = {}; if (rpg.on && rpg.kit) Object.assign(got, rpg.kit.loot.previewTable(table, { loot: tables }, 100, (Date.now() & 0xffff) | 1)); else for (let i = 0; i < 100; i++) for (const d of rollPieces(table, level, Math.random)) { const k = 'piece:' + d.item.piece; got[k] = (got[k] || 0) + (d.item.count || 1); }
    rolled = { of, got }; again();
  };
  el.append(h('div', { class: 'tb-in-does' },
    h('button', { class: 'tb-in-fold', 'data-does': 'roll', 'data-tip': 'Roll 100', 'data-sub': 'What comes out when it is opened 100 times', onclick: roll, html: icon('dice', 14) + 'Roll 100' }),
    shared ? h('button', { class: 'tb-in-fold', 'data-does': 'copy', onclick: copy, html: icon('copy', 14) + 'Make my own copy' }) : null,
    h('button', { class: 'tb-in-fold', 'data-does': 'plain', 'data-tip': 'Plain slots', 'data-sub': 'Back to simple slots with the pieces of this table', onclick: plain }, 'Plain slots'),
    shared && mine ? h('button', { class: 'tb-in-fold', 'data-does': 'delete', 'data-tip': 'Delete this table', 'data-sub': 'This piece keeps a copy. Others that use it give nothing.', onclick: () => { const t = structuredClone(table); delete t.label; asOne(c, 'Delete the table', () => { changeShared(c, shared, (l) => { delete l[shared]; }, ''); edit((x) => { x.table = t; }, ''); }); }, html: icon('trash', 14) + 'Delete it' }) : null));
  if (rolled?.of === of) { const list = Object.entries(rolled.got).sort((a, b) => b[1] - a[1]); el.append(h('div', { class: 'tb-in-got' }, list.length ? list.map(([k, v]) => h('span', {}, (k.startsWith('piece:') ? pieceName({ piece: k.slice(6) }) : G ? G.giveLabel(k, tables) : bare(k)) + ' ', h('b', {}, v))) : 'Nothing came out in 100 times.')); }
}
