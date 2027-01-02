// The "Inside" section of the piece panel: what a piece holds, what makes it give that up, and how it comes out.
// The setting itself is described in parts/insideRules.js; systems/inside.js plays it.
import { h } from './dom.js';
import { icon } from './icons.js';
import { heroWords } from './heroWords.js';
import { isLocked } from './Palette.js';
import { matchScore } from './tools/registry.js';
import { propUnion, partTypeSelect, tipFor } from './PropsPanel.js';
import { clothesSection } from './wardrobe/clothesPick.js';
import { SIZES, hasFixedSizes, sizeOf, sizePatch, sizedName } from '../parts/sizes.js';
import { effective, speciesMark } from './species.js';
import { bonusRows, takesBonus } from './bonusRows.js';
import { rpgTools } from '../packs/heads/rpg.js';
import { lootTable, tablesHere, TABLE_CSS } from './insideTable.js';
import { tableFrom, itemsFrom, isTable, addEntry } from '../parts/lootRules.js';
import { WHEN, REPEATS, MAX_DEPTH, MAX_SLOTS, MAX_COUNT, whenFor, insideOf, holdsAny, countOf, fitsInside } from '../parts/insideRules.js';

const CSS = `
.tb-in-slots{display:flex;flex-wrap:wrap;gap:8px;margin:9px 0 4px}
.tb-in-slot{position:relative;width:54px;height:54px;border:0;border-radius:14px;padding:3px;background:var(--soft);box-shadow:0 0 0 1.5px var(--line) inset,0 2px 0 var(--line);cursor:pointer;display:grid;place-items:center;color:#d9660f;transition:transform .12s}
.tb-in-slot:hover{transform:translateY(-1px)}
.tb-in-slot .tb-thumb{border-radius:11px}
.tb-in-slot.on{box-shadow:0 0 0 3px #ff8a3d inset}
.tb-in-slot.empty{background:#fff7f0;box-shadow:none;border:2px dashed #ffb98a}
.tb-in-slot.over{transform:scale(1.1);background:#ffe3cc;border-color:#ff8a3d}
.tb-in-slot b{position:absolute;right:-5px;bottom:-5px;min-width:20px;padding:0 4px;height:19px;border-radius:10px;background:#ff8a3d;color:#fff;font:900 11.5px/19px var(--font);text-align:center;box-shadow:0 0 0 2px #fff}
.tb-in-slot i{position:absolute;left:-5px;bottom:-5px;width:19px;height:19px;border-radius:10px;background:#7a5cf0;color:#fff;display:grid;place-items:center;box-shadow:0 0 0 2px #fff}
.tb-in-item{margin:8px 0;padding:8px 9px 9px;border-radius:13px;background:#fff7f0;box-shadow:0 0 0 1.5px #ffd4b5 inset}
.tb-in-item>header{display:flex;align-items:center;gap:6px;margin-bottom:4px}
.tb-in-item>header h4{flex:1;margin:0;font:900 13px var(--font);color:var(--ink)}
.tb-in-item .tb-in-item{background:#fff}
.tb-in-sub{margin:9px 0 0;padding-top:7px;border-top:1.5px solid #ffd4b5;font:900 12px var(--font);color:#b4520a}
.tb-in-fold{display:flex;align-items:center;gap:4px;margin:8px 0 2px;padding:5px 9px 5px 6px;border:0;border-radius:9px;background:#ffe3cc;color:#a04a08;font:800 11.5px var(--font);cursor:pointer}
.tb-in-fold:hover{background:#ffd4b5}
.tb-modal.tb-in-pick{width:min(620px,calc(100vw - 40px));height:min(640px,calc(100vh - 60px))}
.tb-in-pick .tb-modal-body{flex:1;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.tb-in-find{width:100%;box-sizing:border-box;margin-bottom:10px;flex:none}
.tb-in-list{overflow:auto;min-height:0;flex:1;padding:2px 4px 8px}
.tb-in-list h4{margin:10px 0 6px;font:900 12.5px var(--font);color:var(--ink2)}
.tb-in-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px}
.tb-in-grid button{border:0;border-radius:14px;padding:7px 4px 6px;background:var(--soft);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;font:800 11px/1.15 var(--font);color:var(--ink);min-width:0}
.tb-in-grid button:hover,.tb-in-grid button:focus-visible{background:#ffe9d8;outline:2px solid #ff8a3d}
.tb-in-grid button>span[data-give]{width:52px;height:52px;display:grid;place-items:center;font:900 24px var(--font);color:var(--ink3)}
` + TABLE_CSS;
let styled = false;
const style = () => { if (!styled) { styled = true; document.head.append(h('style', { id: 'tb-inside' }, CSS)); } };

let open = { id: null, path: '' }; // the filled slot whose settings are shown: "0", or "0.2" for the third slot of the piece in the first
let unfolded = false; // a held piece's own settings: many pieces have a long list
const defOf = (c, type) => c.ed.registry.getDef(type);
const nameOf = (c, it) => sizedName(defOf(c, it.piece), { props: it.props || {}, scale: it.scale }) || it.piece;

// ---- changing the setting
const tidy = (def, s) => {
  const list = whenFor(def), o = s.table ? { table: s.table } : { items: s.items };
  if (s.when !== list[0]) o.when = s.when;
  if (s.when === 'signal') o.channel = s.channel || 'A';
  if (s.pick === 'one' && !s.table) o.pick = 'one';
  if (s.again > 0 && REPEATS.has(s.when)) o.again = s.again;
  if (s.hint) o.hint = true;
  return !s.table && !o.items.length && Object.keys(o).length === 1 && !def.inside?.old ? undefined : o; // an emptied Surprise Box says so, or its old contents would come back
};
// what $inside becomes when fn changes the setting of a piece with these props
export function edited(def, props, fn, level) {
  const s = insideOf(def, props, level); if (!s) return props?.$inside;
  s.items = structuredClone(s.items); s.table = structuredClone(s.table); fn(s); return tidy(def, s);
}
const setProp = (o, k, v) => { o.props = { ...o.props }; if (v === undefined || v === null) delete o.props[k]; else o.props[k] = v; if (!Object.keys(o.props).length) delete o.props; };

// extra: more groups to pick from, of a loot table ({ label, defs: [{ id, label, entry, html }] })
function picker(c, title, take, extra = []) {
  const pool = (c.ed.registry.byCategory?.({}) || []).map((g) => ({ ...g, defs: g.defs.filter((d) => fitsInside(d) && !isLocked(d)) })).filter((g) => g.defs.length); pool.unshift(...extra.slice(0, 2)); pool.push(...extra.slice(2));
  const list = h('div', { class: 'tb-in-list' });
  const choose = (d) => { c.ui.modal.close(); take(d.id, d.entry); };
  const tile = (d) => h('button', { 'data-piece': d.id, 'data-tip': d.label, 'data-sub': d.description || '', onclick: () => choose(d) }, d.html ? h('span', { 'data-give': '', html: d.html }) : c.ui.thumbEl(d, 52), h('span', {}, d.label || d.id));
  let first = null;
  const show = (q) => {
    const groups = q ? [{ label: '', defs: pool.flatMap((g) => g.defs).map((d) => [d, Math.max(matchScore(q, d.label || d.id), matchScore(q, (d.tags || []).join(' ')) * 0.5)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).map((x) => x[0]) }] : pool;
    first = groups[0]?.defs[0]; list.replaceChildren(...groups.flatMap((g) => [g.label ? h('h4', {}, g.label) : '', h('div', { class: 'tb-in-grid' }, g.defs.map(tile))]));
    if (!first) list.replaceChildren(h('p', { class: 'tb-xnote' }, 'Nothing by that name fits inside. Land, water, buildings and zones can’t be held.'));
  };
  const find = h('input', { class: 'tb-text tb-in-find', type: 'text', placeholder: 'Find a piece…', spellcheck: 'false', autofocus: true, oninput: () => show(find.value.trim().toLowerCase()), onkeydown: (e) => { if (e.key === 'Enter' && first) { e.preventDefault(); choose(first); } } });
  show(''); c.ui.modal.show({ title, iconName: 'inside', color: '#ff8a3d', size: 'tb-in-pick', body: h('div', { style: { display: 'contents' } }, find, list) });
}

// One holder: its slots or its loot table, the settings of the open slot, and how it gives them up.
// type and props: the piece that holds. path: the slots that lead to it, [] for the placed piece. put and slide change its $inside
function holder(el, c, { type, props, path, put, slide, mixed = false, unloot = null }) {
  const def = defOf(c, type), key = (i) => [...path, i].join('.'), name = path.length ? def.label : c.multi ? 'these pieces' : c.ed.nameOf(c.parts[0]);
  const level = c.ed.store.getLevel(), s = insideOf(def, props, level), items = mixed ? [] : s.items, id = c.parts[0].id, isOpen = (i) => open.id === id && (open.path === key(i) || open.path.startsWith(key(i) + '.'));
  const openAt = (i) => { open = i == null || (isOpen(i) && open.path === key(i)) ? { id: null, path: '' } : { id, path: key(i) }; c.ui.schedulePanel(true); };
  const fits = (id) => { const d = defOf(c, id); if (d && fitsInside(d)) return d; if (d) c.toast(`${d.label || d.id} can’t go inside another piece`, 'info', 2600); return null; };
  const add = (id) => {
    const d = fits(id); if (!d) return; if (!mixed) open = { id: c.parts[0].id, path: key(items.length) };
    put((x) => { if (isTable(x.table)) addEntry(x.table, { piece: id, n: [1, 1] }); else if (!x.table && x.items.length < MAX_SLOTS) x.items.push({ piece: id }); }, `Put ${d.label} inside`);
  };
  const swap = (i, id) => { const d = fits(id); if (d) put((x) => { const n = countOf(x.items[i]); x.items[i] = { piece: id, ...(n > 1 && { count: n }) }; }, `Put ${d.label} inside`); };
  const slot = (props2, drop, ...kids) => { const b = h('button', { class: 'tb-in-slot', 'data-inside-drop': '', ...props2 }, ...kids); b._drop = (id) => { if (fits(id)) drop(id); }; return b; }; // Editor.onUp drops a palette piece here
  const nested = (o, i, on, live) => (host, d) => holder(host, c, { type: o.piece, props: o.props || {}, path: [...path, i], put: (fn, label) => on((x) => setProp(x, '$inside', edited(d, x.props, fn, level)), label), slide: (fn) => live((x) => setProp(x, '$inside', edited(d, x.props, fn, level))) });

  if (s.table && !mixed) lootTable(el, c, {
    s, key, edit: put, live: slide, slot, isOpen, openAt, inset: path.join('.'), pieceName: (e) => nameOf(c, e), picker: (title, take, extra) => picker(c, title, take, extra),
    plain: () => { const t = isTable(s.table) ? s.table : tablesHere(c.ed.store.getLevel())[s.table]; open = { id: null, path: '' }; (unloot || put)((x) => { x.table = null; Object.assign(x, t ? itemsFrom(t) : { items: [], pick: 'all' }); x.items.length = Math.min(x.items.length, MAX_SLOTS); }, 'Plain slots'); },
    itemCard: ({ entry, name, id: at, on, live, out, rows }) => itemCard(c, entry, { name, id: key(at), on, live, out, rows, nested: path.length + 1 < MAX_DEPTH && nested(entry, at, on, live), again: () => picker(c, `Instead of ${name}`, (id) => on((o) => { delete o.props; delete o.scale; delete o.give; o.piece = id; }, 'Another piece')) }),
  });
  else {
    el.append(h('div', { class: 'tb-in-slots', 'data-inside-path': path.join('.') },
      items.map((it, i) => { const d = defOf(c, it.piece), n = countOf(it), more = holdsAny(d && insideOf(d, it.props, level)) && it.props?.$inside; return slot({ class: 'tb-in-slot' + (isOpen(i) ? ' on' : ''), 'data-slot': key(i), 'aria-pressed': String(isOpen(i)), 'data-tip': (n > 1 ? n + ' × ' : '') + nameOf(c, it), 'data-sub': 'Click to change it', onclick: () => openAt(i) }, (id) => swap(i, id),
        d ? c.ui.thumbEl(d, 48) : '?', n > 1 ? h('b', {}, '×' + n) : null, more ? h('i', { html: icon('inside', 13) }) : null); }),
      items.length < MAX_SLOTS ? slot({ class: 'tb-in-slot empty', 'data-slot': 'add', 'aria-label': 'Put a piece inside', 'data-tip': 'Put a piece inside', 'data-sub': 'Click to choose one, or drag one here from the pieces on the left', html: icon('plus', 24), onclick: () => picker(c, `What goes inside ${path.length ? 'the ' + name : c.multi ? name : 'the ' + name}?`, add) }, add) : null));
    if (mixed) el.append(h('p', { class: 'tb-xnote' }, 'These hold different things. What you add goes into each of them.'));
    else if (!items.length && !path.length) el.append(h('p', { class: 'tb-xnote' }, 'Pick a piece or drag one here. It pops out while playing.'));
    if (!mixed && !path.length && def.category === 'enemies' && rpgTools(c.ed, () => c.ui.schedulePanel(true)).on) el.append(h('p', { class: 'tb-xnote' }, 'The usual RPG loot comes as well. A loot table takes its place.'));
    items.forEach((it, i) => { if (isOpen(i)) { const on = (fn, label) => put((x) => { if (x.items[i]) fn(x.items[i]); }, label), live = (fn) => slide((x) => { if (x.items[i]) fn(x.items[i]); });
      el.append(itemCard(c, it, { name: nameOf(c, it), id: key(i), on, live, again: () => picker(c, `Instead of the ${defOf(c, it.piece)?.label || it.piece}`, (id) => swap(i, id)), nested: path.length + 1 < MAX_DEPTH && nested(it, i, on, live),
        out: () => { open = { id: null, path: '' }; put((x) => { x.items.splice(i, 1); }, `Take ${defOf(c, it.piece)?.label || 'piece'} out`); } })); } });
    if (!mixed) el.append(h('button', { class: 'tb-in-fold', 'data-does': 'table', 'data-tip': 'Make it a loot table', 'data-sub': 'Give each thing a chance, draw more than once, and share the table with other pieces', html: icon('dice', 14) + 'Make it a loot table', onclick: () => { open = { id: null, path: '' }; put((x) => { x.table = tableFrom(x.items, x.pick); }, 'Make it a loot table'); } }));
    if (!items.length && !mixed) return;
  }

  const change = put, live = slide, list = whenFor(def), say = heroWords(c.ed.store.getLevel()), R = (label, ctl, tip) => el.append(c.row(label, ctl, false, say(tip)));
  R('When', c.control({ type: 'select', options: list.map((w) => ({ value: w, label: say(WHEN[w]) })) }, [s.when], { commit: (v) => change((x) => { x.when = v; }, 'When it comes out') }), 'What makes it come out.');
  if (s.when === 'signal') R('Channel', c.control({ type: 'channel' }, [s.channel], { commit: (v) => change((x) => { x.channel = v || 'A'; }, 'Channel') }), 'The channel whose signal makes it come out.');
  if (!s.table && (items.length > 1 || s.pick === 'one')) R('Comes out', c.control({ type: 'select', options: [{ value: 'all', label: 'Everything' }, { value: 'one', label: def.inside?.oneLabel || 'One of them, at random' }] }, [s.pick], { commit: (v) => change((x) => { x.pick = v; }, 'What comes out') }), 'All of it, or a single one of the pieces above.');
  if (REPEATS.has(s.when)) {
    R('How often', c.control({ type: 'select', options: [{ value: 'once', label: 'Once' }, { value: 'again', label: 'Again and again' }] }, [s.again ? 'again' : 'once'], { commit: (v) => change((x) => { x.again = v === 'again' ? 10 : 0; }, 'How often') }), 'Once until Lad starts over, or filled up again after a while.');
    if (s.again) R('Refills after', c.control({ type: 'number', min: 1, max: 120, soft: [1, 60], hard: [0.5, 600], step: 1, unit: 's' }, [s.again], { live: (v) => live((x) => { x.again = v; }), commit: (v) => change((x) => { x.again = v; }, 'Refill time') }, { key: 'inside_again', label: 'Refills after' }), 'Seconds until there is something inside again.');
  }
  R('Hint', c.control({ type: 'bool' }, [s.hint], { commit: (v) => change((x) => { x.hint = v; }, 'Hint') }), 'While playing, it gives a small shake now and then when Lad is near.');
}

// The settings of one thing inside: a slot's piece, or an entry of a loot table, which brings `rows` of its own and may be no piece at all.
// on(fn(item), label) and live(fn) change it; nested(el, def) draws what it holds itself
function itemCard(c, it, { name, id, on, live: slide, out, again, nested, rows: top = null }) {
  const def = it.piece ? defOf(c, it.piece) : null, part = { type: it.piece, props: it.props || {}, scale: it.scale || [1, 1, 1] }, card = h('div', { class: 'tb-in-item', 'data-item': id });
  card.append(h('header', {}, h('h4', {}, name),
    h('button', { class: 'tb-iconbtn', 'data-tip': 'Choose another piece', 'aria-label': 'Choose another piece', html: icon('restart', 15), onclick: again }),
    h('button', { class: 'tb-iconbtn', 'data-tip': 'Take it out', 'aria-label': 'Take it out', html: icon('trash', 15), onclick: out })));
  const rows = [], R = (label, ctl, tip, to = null) => { const r = c.row(label, ctl, false, tip); ctl?._scrub?.(r.querySelector('label')); if (to) to.push(r); else card.append(r); };
  if (top) card.append(...top);
  else R('How many', c.control({ type: 'number', min: 1, max: MAX_COUNT, soft: [1, MAX_COUNT], hard: [1, MAX_COUNT], step: 1, int: true }, [countOf(it)], { live: (v) => slide((o) => { o.count = v; }), commit: (v) => on((o) => { if (v > 1) o.count = Math.round(v); else delete o.count; }, 'How many') }, { key: 'inside_n' + id, label: 'How many' }), 'How many of this piece come out.');
  if (!def) return card;
  if (hasFixedSizes(def)) R('Size', c.control({ type: 'select', options: SIZES.map((z) => ({ value: z.id, label: z.label })) }, [sizeOf(def, part) || 'm'], { commit: (v) => on((o) => { const z = sizePatch(def, v); if (v === 'm') delete o.scale; else o.scale = z.scale; setProp(o, '$size', v === 'm' ? undefined : z.props?.$size); }, 'Size') }), 'Creatures come in four fixed sizes.');
  else if (def.scaleMode && def.scaleMode !== 'none') R('Size', c.control({ type: 'number', min: 0.25, max: 3, soft: [0.25, 3], hard: [0.25, 4], step: 0.05, unit: 'x' }, [part.scale[0]], { live: (v) => slide((o) => { o.scale = [v, v, v]; }), commit: (v) => on((o) => { if (v === 1) delete o.scale; else o.scale = [v, v, v]; }, 'Size') }, { key: 'inside_s' + id, label: 'Size' }), '1 is its normal size.');
  if (nested && whenFor(def)) { card.append(h('h5', { class: 'tb-in-sub' }, `Inside the ${def.label}`)); nested(card, def); }
  if (takesBonus(it)) card.append(...bonusRows(c, it, on));
  if (it.piece === 'clothes_item') { const box = h('div'); clothesSection(box, { ...c, parts: [part], put: (next, label) => on((o) => { for (const k in next) setProp(o, k, next[k]); }, label) }); card.append(box); }
  for (const { key: k, spec } of propUnion([def], [part]).shared) {
    const io = { live: (v) => slide((o) => setProp(o, k, v)), commit: (v) => on((o) => { for (const [a, b] of Object.entries(spec.presets?.[v] || {})) setProp(o, a, b); setProp(o, k, v); }, spec.label || k) }, vals = [part.props[k] ?? spec.default];
    const ctl = spec.type === 'parttype' ? partTypeSelect(c.ed, spec, vals, io) : c.control(spec, vals, io, { key: k, label: spec.label || k });
    if (ctl) R(spec.label || k, ctl, tipFor(k, spec, def), rows);
  }
  if (rows.length) card.append(h('button', { class: 'tb-in-fold', 'aria-expanded': String(unfolded), html: icon(unfolded ? 'caret' : 'chevRight', 13) + `${def.label} settings`, onclick: () => { unfolded = !unfolded; c.ui.schedulePanel(true); } }), ...(unfolded ? rows : []));
  return card;
}

const propsOf = (c, p) => effective(c.ed, p).props || {}, setOf = (c, p) => insideOf(defOf(c, p.type), propsOf(c, p), c.ed.store.getLevel()); // what a species gives counts
export const insideSection = {
  id: 'inside', title: 'Inside', icon: 'inside', order: 5, first: true, color: '#ff8a3d', startsOpen: true,
  appliesTo: (c) => c.parts.every((p) => whenFor(defOf(c, p.type))),
  isOn: (c) => c.parts.some((p) => holdsAny(setOf(c, p))),
  summary: (c) => {
    const all = c.parts.map((p) => { const s = setOf(c, p); return s?.table || s?.items || []; }); if (all.some((x) => JSON.stringify(x) !== JSON.stringify(all[0]))) return 'Different things';
    if (!Array.isArray(all[0])) return tablesHere(c.ed.store.getLevel())[all[0]]?.label || 'A loot table';
    const [a, ...more] = all[0]; if (!a) return 'Nothing'; if (more.length) return `${all[0].length} different pieces`; const n = countOf(a); return (n > 1 ? n + ' × ' : '') + nameOf(c, a);
  },
  render(el, c) {
    style(); const p0 = c.parts[0], shape = (p) => { const s = setOf(c, p); return JSON.stringify([s?.items, s?.table]); }, next = (fn) => (_, p) => { const props = propsOf(c, p); return edited(defOf(c, p.type), props, fn, c.ed.store.getLevel()) ?? (props.$inside && !p.props?.$inside ? { items: [] } : undefined); }; // emptied on this one, while its species holds something
    const mark = speciesMark(c, '$inside'); if (mark) el.append(mark);
    holder(el, c, { type: p0.type, props: propsOf(c, p0), path: [], put: (fn, label) => c.set('$inside', next(fn), label), slide: (fn) => c.live('$inside', next(fn)), mixed: c.parts.some((p) => shape(p) !== shape(p0)),
      unloot: (fn, label) => { c.live('$inside', next(fn)); c.set('$loot', undefined, label); } }); // an enemy's older table setting goes with its table
  },
};
