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
import { WHEN, REPEATS, MAX_DEPTH, MAX_SLOTS, MAX_COUNT, whenFor, insideOf, countOf, fitsInside } from '../parts/insideRules.js';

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
`;
let styled = false;
const style = () => { if (!styled) { styled = true; document.head.append(h('style', { id: 'tb-inside' }, CSS)); } };

let open = { id: null, path: '' }; // the filled slot whose settings are shown: "0", or "0.2" for the third slot of the piece in the first
let unfolded = false; // a held piece's own settings: many pieces have a long list
const defOf = (c, type) => c.ed.registry.getDef(type);
const nameOf = (c, it) => sizedName(defOf(c, it.piece), { props: it.props || {}, scale: it.scale }) || it.piece;

// ---- changing the setting. `path` leads to the holder: [] is the placed piece, [0] the piece in its first slot, and so on
const tidy = (def, s) => {
  const list = whenFor(def), o = { items: s.items };
  if (s.when !== list[0]) o.when = s.when;
  if (s.when === 'signal') o.channel = s.channel || 'A';
  if (s.pick === 'one') o.pick = 'one';
  if (s.again > 0 && REPEATS.has(s.when)) o.again = s.again;
  if (s.hint) o.hint = true;
  return !o.items.length && Object.keys(o).length === 1 && !def.inside?.old ? undefined : o; // an emptied Surprise Box says so, or its old contents would come back
};
export function edited(getDef, type, props, path, fn) {
  const def = getDef(type), s = insideOf(def, props); if (!s) return props?.$inside;
  s.items = structuredClone(s.items);
  if (!path.length) fn(s);
  else {
    const it = s.items[path[0]]; if (!it) return props?.$inside;
    const v = edited(getDef, it.piece, it.props, path.slice(1), fn); it.props = { ...it.props };
    if (v === undefined) delete it.props.$inside; else it.props.$inside = v;
  }
  return tidy(def, s);
}

function picker(c, holder, title, take) {
  const pool = (c.ed.registry.byCategory?.({}) || []).map((g) => ({ ...g, defs: g.defs.filter((d) => fitsInside(d) && !isLocked(d)) })).filter((g) => g.defs.length);
  const list = h('div', { class: 'tb-in-list' });
  const choose = (d) => { c.ui.modal.close(); take(d.id); };
  const tile = (d) => h('button', { 'data-piece': d.id, 'data-tip': d.label, 'data-sub': d.description || '', onclick: () => choose(d) }, c.ui.thumbEl(d, 52), h('span', {}, d.label || d.id));
  let first = null;
  const show = (q) => {
    const groups = q ? [{ label: '', defs: pool.flatMap((g) => g.defs).map((d) => [d, Math.max(matchScore(q, d.label || d.id), matchScore(q, (d.tags || []).join(' ')) * 0.5)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).map((x) => x[0]) }] : pool;
    first = groups[0]?.defs[0]; list.replaceChildren(...groups.flatMap((g) => [g.label ? h('h4', {}, g.label) : '', h('div', { class: 'tb-in-grid' }, g.defs.map(tile))]));
    if (!first) list.replaceChildren(h('p', { class: 'tb-xnote' }, 'Nothing by that name fits inside. Land, water, buildings and zones can’t be held.'));
  };
  const find = h('input', { class: 'tb-text tb-in-find', type: 'text', placeholder: 'Find a piece…', spellcheck: 'false', autofocus: true, oninput: () => show(find.value.trim().toLowerCase()), onkeydown: (e) => { if (e.key === 'Enter' && first) { e.preventDefault(); choose(first); } } });
  show(''); c.ui.modal.show({ title, iconName: 'inside', color: '#ff8a3d', size: 'tb-in-pick', body: h('div', { style: { display: 'contents' } }, find, list) });
}

// one holder: its slots, the settings of the open one, and how it gives them up
function holder(el, c, type, props, path) {
  const def = defOf(c, type), key = (i) => [...path, i].join('.'), name = path.length ? def.label : c.multi ? 'these pieces' : c.ed.nameOf(c.parts[0]);
  const get = (id) => defOf(c, id), change = (fn, label) => c.set('$inside', (_, p) => edited(get, p.type, p.props, path, fn), label), live = (fn) => c.live('$inside', (_, p) => edited(get, p.type, p.props, path, fn));
  const s = insideOf(def, props), mixed = !path.length && c.parts.some((p) => JSON.stringify(insideOf(defOf(c, p.type), p.props)?.items) !== JSON.stringify(s.items));
  const items = mixed ? [] : s.items, isOpen = (i) => open.id === c.parts[0].id && (open.path === key(i) || open.path.startsWith(key(i) + '.'));
  const add = (id) => {
    const d = get(id); if (!d) return;
    if (!fitsInside(d)) { c.toast(`${d.label || d.id} can’t go inside another piece`, 'info', 2600); return; }
    if (!mixed) open = { id: c.parts[0].id, path: key(items.length) };
    change((x) => { if (x.items.length < MAX_SLOTS) x.items.push({ piece: id }); }, `Put ${d.label} inside`);
  };
  const swap = (i, id) => { const d = get(id); if (!d) return; if (!fitsInside(d)) { c.toast(`${d.label || d.id} can’t go inside another piece`, 'info', 2600); return; } change((x) => { const n = countOf(x.items[i]); x.items[i] = { piece: id, ...(n > 1 && { count: n }) }; }, `Put ${d.label} inside`); };
  const slot = (props2, drop, ...kids) => { const b = h('button', { class: 'tb-in-slot', 'data-inside-drop': '', ...props2 }, ...kids); b._drop = drop; return b; }; // Editor.onUp drops a palette piece here
  el.append(h('div', { class: 'tb-in-slots', 'data-inside-path': path.join('.') },
    items.map((it, i) => { const d = get(it.piece), n = countOf(it), more = it.props?.$inside?.items?.length; return slot({ class: 'tb-in-slot' + (isOpen(i) ? ' on' : ''), 'data-slot': key(i), 'aria-pressed': String(isOpen(i)), 'data-tip': (n > 1 ? n + ' × ' : '') + nameOf(c, it), 'data-sub': 'Click to change it', onclick: () => { open = isOpen(i) && open.path === key(i) ? { id: null, path: '' } : { id: c.parts[0].id, path: key(i) }; c.ui.schedulePanel(true); } }, (id) => swap(i, id),
      d ? c.ui.thumbEl(d, 48) : '?', n > 1 ? h('b', {}, '×' + n) : null, more ? h('i', { html: icon('inside', 13) }) : null); }),
    items.length < MAX_SLOTS ? slot({ class: 'tb-in-slot empty', 'data-slot': 'add', 'aria-label': 'Put a piece inside', 'data-tip': 'Put a piece inside', 'data-sub': 'Click to choose one, or drag one here from the pieces on the left', html: icon('plus', 24), onclick: () => picker(c, def, `What goes inside ${path.length ? 'the ' + name : c.multi ? name : 'the ' + name}?`, add) }, add) : null));
  if (mixed) el.append(h('p', { class: 'tb-xnote' }, 'These hold different things. What you add goes into each of them.'));
  else if (!items.length && !path.length) el.append(h('p', { class: 'tb-xnote' }, (!s.own && def.inside?.note?.(props)) || 'Pick a piece or drag one here. It pops out while playing.'));

  items.forEach((it, i) => { if (isOpen(i)) el.append(itemCard(c, it, i, { path, key, change, live, swap })); });
  if (!items.length && !mixed) return;

  const list = whenFor(def), say = heroWords(c.ed.store.getLevel()), R = (label, ctl, tip) => el.append(c.row(label, ctl, false, say(tip)));
  R('When', c.control({ type: 'select', options: list.map((w) => ({ value: w, label: say(WHEN[w]) })) }, [s.when], { commit: (v) => change((x) => { x.when = v; }, 'When it comes out') }), 'What makes it come out.');
  if (s.when === 'signal') R('Channel', c.control({ type: 'channel' }, [s.channel], { commit: (v) => change((x) => { x.channel = v || 'A'; }, 'Channel') }), 'The channel whose signal makes it come out.');
  if (items.length > 1 || s.pick === 'one') R('Comes out', c.control({ type: 'select', options: [{ value: 'all', label: 'Everything' }, { value: 'one', label: def.inside?.oneLabel || 'One of them, at random' }] }, [s.pick], { commit: (v) => change((x) => { x.pick = v; }, 'What comes out') }), 'All of it, or a single one of the pieces above.');
  if (REPEATS.has(s.when)) {
    R('How often', c.control({ type: 'select', options: [{ value: 'once', label: 'Once' }, { value: 'again', label: 'Again and again' }] }, [s.again ? 'again' : 'once'], { commit: (v) => change((x) => { x.again = v === 'again' ? 10 : 0; }, 'How often') }), 'Once until Lad starts over, or filled up again after a while.');
    if (s.again) R('Refills after', c.control({ type: 'number', min: 1, max: 120, soft: [1, 60], hard: [0.5, 600], step: 1, unit: 's' }, [s.again], { live: (v) => live((x) => { x.again = v; }), commit: (v) => change((x) => { x.again = v; }, 'Refill time') }, { key: 'inside_again', label: 'Refills after' }), 'Seconds until there is something inside again.');
  }
  R('Hint', c.control({ type: 'bool' }, [s.hint], { commit: (v) => change((x) => { x.hint = v; }, 'Hint') }), 'While playing, it gives a small shake now and then when Lad is near.');
}

// the settings of one piece inside
function itemCard(c, it, i, { path, key, change, live, swap }) {
  const def = defOf(c, it.piece), part = { type: it.piece, props: it.props || {}, scale: it.scale || [1, 1, 1] }, card = h('div', { class: 'tb-in-item', 'data-item': key(i) });
  const on = (fn, label) => change((x) => { if (x.items[i]) fn(x.items[i]); }, label), slide = (fn) => live((x) => { if (x.items[i]) fn(x.items[i]); });
  const setProp = (o, k, v) => { o.props = { ...o.props }; if (v === undefined || v === null) delete o.props[k]; else o.props[k] = v; if (!Object.keys(o.props).length) delete o.props; };
  card.append(h('header', {}, h('h4', {}, nameOf(c, it)),
    h('button', { class: 'tb-iconbtn', 'data-tip': 'Choose another piece', 'aria-label': 'Choose another piece', html: icon('restart', 15), onclick: () => picker(c, def, `Instead of the ${def?.label || it.piece}`, (id) => swap(i, id)) }),
    h('button', { class: 'tb-iconbtn', 'data-tip': 'Take it out', 'aria-label': 'Take it out', html: icon('trash', 15), onclick: () => { open = { id: null, path: '' }; change((x) => { x.items.splice(i, 1); }, `Take ${def?.label || 'piece'} out`); } })));
  const rows = [], R = (label, ctl, tip, to = null) => { const r = c.row(label, ctl, false, tip); ctl?._scrub?.(r.querySelector('label')); if (to) to.push(r); else card.append(r); };
  R('How many', c.control({ type: 'number', min: 1, max: MAX_COUNT, soft: [1, MAX_COUNT], hard: [1, MAX_COUNT], step: 1, int: true }, [countOf(it)], { live: (v) => slide((o) => { o.count = v; }), commit: (v) => on((o) => { if (v > 1) o.count = Math.round(v); else delete o.count; }, 'How many') }, { key: 'inside_n' + key(i), label: 'How many' }), 'How many of this piece come out.');
  if (!def) return card;
  if (hasFixedSizes(def)) R('Size', c.control({ type: 'select', options: SIZES.map((z) => ({ value: z.id, label: z.label })) }, [sizeOf(def, part) || 'm'], { commit: (v) => on((o) => { const z = sizePatch(def, v); if (v === 'm') delete o.scale; else o.scale = z.scale; setProp(o, '$size', v === 'm' ? undefined : z.props?.$size); }, 'Size') }), 'Creatures come in four fixed sizes.');
  else if (def.scaleMode && def.scaleMode !== 'none') R('Size', c.control({ type: 'number', min: 0.25, max: 3, soft: [0.25, 3], hard: [0.25, 4], step: 0.05, unit: 'x' }, [part.scale[0]], { live: (v) => slide((o) => { o.scale = [v, v, v]; }), commit: (v) => on((o) => { if (v === 1) delete o.scale; else o.scale = [v, v, v]; }, 'Size') }, { key: 'inside_s' + key(i), label: 'Size' }), '1 is its normal size.');
  if (path.length + 1 < MAX_DEPTH && whenFor(def)) { card.append(h('h5', { class: 'tb-in-sub' }, `Inside the ${def.label}`)); holder(card, c, it.piece, part.props, [...path, i]); }
  if (it.piece === 'clothes_item') { const box = h('div'); clothesSection(box, { ...c, parts: [part], put: (next, label) => on((o) => { for (const k in next) setProp(o, k, next[k]); }, label) }); card.append(box); }
  for (const { key: k, spec } of propUnion([def], [part]).shared) {
    const io = { live: (v) => slide((o) => setProp(o, k, v)), commit: (v) => on((o) => { for (const [a, b] of Object.entries(spec.presets?.[v] || {})) setProp(o, a, b); setProp(o, k, v); }, spec.label || k) }, vals = [part.props[k] ?? spec.default];
    const ctl = spec.type === 'parttype' ? partTypeSelect(c.ed, spec, vals, io) : c.control(spec, vals, io, { key: k, label: spec.label || k });
    if (ctl) R(spec.label || k, ctl, tipFor(k, spec, def), rows);
  }
  if (rows.length) card.append(h('button', { class: 'tb-in-fold', 'aria-expanded': String(unfolded), html: icon(unfolded ? 'caret' : 'chevRight', 13) + `${def.label} settings`, onclick: () => { unfolded = !unfolded; c.ui.schedulePanel(true); } }), ...(unfolded ? rows : []));
  return card;
}

export const insideSection = {
  id: 'inside', title: 'Inside', icon: 'inside', order: 5, first: true, color: '#ff8a3d', startsOpen: true,
  appliesTo: (c) => c.parts.every((p) => whenFor(defOf(c, p.type))),
  isOn: (c) => c.parts.some((p) => insideOf(defOf(c, p.type), p.props)?.items.length),
  summary: (c) => {
    const all = c.parts.map((p) => insideOf(defOf(c, p.type), p.props)?.items || []); if (all.some((x) => JSON.stringify(x) !== JSON.stringify(all[0]))) return 'Different things';
    const [a, ...more] = all[0]; if (!a) return defOf(c, c.parts[0].type).inside?.note?.(c.parts[0].props || {}) && !c.parts[0].props?.$inside ? 'Its loot table' : 'Nothing'; if (more.length) return `${all[0].length} different pieces`; const n = countOf(a); return (n > 1 ? n + ' × ' : '') + nameOf(c, a);
  },
  render(el, c) { style(); holder(el, c, c.parts[0].type, c.parts[0].props || {}, []); },
};
