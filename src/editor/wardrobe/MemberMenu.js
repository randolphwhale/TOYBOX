// The clothes of one person who stands in the level (a Party Member or Townsperson): the same window as Lad's wardrobe, for them alone.
//   openMemberMenu(ed, { id, who: 'lad' | 'lass', name })   id: their piece. Their clothes are props.wear, or props.outfit: one of the outfits made in the hero's wardrobe
// `who` says whose clothes there are to choose from. The search box looks through every kind at once, as there will be a great many.
import './wardrobe.css';
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { memberOf } from '../../core/party.js';
import { slotIcon } from './slotIcons.js';
import { PatchParts } from '../History.js';
import { outfitsHere } from '../rulesView.js';
import { SLOTS, cleanWear, garmentOf, ownOf, wardrobeOf } from '../../play/player/ladwear.js';
import { ladView, picture } from '../../ui/ladView.js';
import { SLOT_NAMES } from '../../ui/hud/wardrobe.js';

const FIND = 'height:38px;padding:0 14px;border:2px solid var(--line);border-radius:13px;font:700 14px var(--font);width:100%;box-sizing:border-box;margin-bottom:10px;flex:none', AT_ONCE = 60; // tiles drawn at a time: each is a small picture
export function openMemberMenu(ed, { id, who = 'lass', name = 'Party member' }) {
  const own = ownOf(who), U = { slot: 'hat', find: '', most: AT_ONCE, done: 0, undone: 0 }, part = () => ed.store.getLevel().parts.find((p) => p.id === id);
  const root = h('div', { class: 'we-root' }), foot = h('div', { class: 'we-foot' }), cv = h('canvas', {}), stage = h('div', { class: 'we-lad' }, cv), page = h('div', { class: 'we-page', style: { overflow: 'hidden', display: 'flex', flexDirection: 'column' } }); let view = null, open = true, shown = '';
  const outs = () => outfitsHere(), props = () => part()?.props || {}, outfit = () => (outs()[props().outfit] ? props().outfit : null), wearing = () => (outfit() ? cleanWear(outs()[outfit()].wear) : cleanWear(props().wear)) || {};
  function put(next, label) {
    const p = part(); if (!p) return; const was = p.props || {}, now = { ...was, ...next }; for (const k in now) if (now[k] == null) delete now[k]; if (JSON.stringify(was) === JSON.stringify(now)) return;
    ed.history.push(new PatchParts([{ id, patch: { props: was } }], [{ id, patch: { props: now } }], label)); U.done++; U.undone = 0; draw();
  }
  const undo = () => { if (U.done) { U.done--; U.undone++; ed.undo(); draw(); } }, redo = () => { if (U.undone) { U.undone--; U.done++; ed.redo(); draw(); } };
  const dress = (slot, v, label) => { const w = structuredClone(wearing()); if (v === undefined) delete w[slot]; else w[slot] = v; put({ wear: Object.keys(w).length ? w : null, outfit: null }, label); };
  const tile = (label, on, look, slot, click, small) => { const c = h('canvas', {}), b = h('button', { class: 'we-tile' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: click }, c, h('span', {}, label), small ? h('small', {}, small) : null); queueMicrotask(() => { if (open) picture(c, look, slot, null, who); }); return b; };
  const mine = (slot, g) => (own[slot]?.[0] || null) === g; // what they wear when nothing is chosen
  const garment = (slot, g, x, named) => { const at = wearing()[slot], on = at === undefined ? mine(slot, g) : at?.[0] === g; return tile(x.label, on, { [slot]: on && at ? at : [g] }, slot, () => { U.slot = slot; dress(slot, mine(slot, g) ? undefined : [g], 'Clothes: ' + x.label); view?.turn(slot === 'back' ? Math.PI + 0.5 : 0.35); }, named ? SLOT_NAMES[slot] : null); };
  function tiles() {
    const q = U.find.trim().toLowerCase(), hit = (t) => String(t).toLowerCase().includes(q);
    if (q) return [...Object.entries(outs()).filter(([, o]) => hit(o.name)).map(([k, o]) => () => tile(o.name, outfit() === k, cleanWear(o.wear), null, () => put({ outfit: k, wear: cleanWear(o.wear) }, 'Clothes: ' + o.name), 'Outfit')), ...SLOTS.flatMap((s) => Object.entries(wardrobeOf(s, who)).filter(([, x]) => hit(x.label) || hit(SLOT_NAMES[s])).map(([g, x]) => () => garment(s, g, x, true)))];
    if (U.slot === 'outfit') return Object.entries(outs()).map(([k, o]) => () => tile(o.name, outfit() === k, cleanWear(o.wear), null, () => put({ outfit: k, wear: cleanWear(o.wear) }, 'Clothes: ' + o.name)));
    const at = wearing()[U.slot], none = at === undefined ? mine(U.slot, null) : !at;
    return [() => tile('Nothing', none, { [U.slot]: null }, U.slot, () => dress(U.slot, own[U.slot] ? null : undefined, SLOT_NAMES[U.slot] + ': nothing')), ...Object.entries(wardrobeOf(U.slot, who)).map(([g, x]) => () => garment(U.slot, g, x))];
  }
  const grid = h('div', { class: 'we-tiles', 'data-keep': 'tiles', style: { flex: '1', minHeight: 0, overflowY: 'auto', alignContent: 'start' }, onscroll: () => { if (grid.scrollTop + grid.clientHeight > grid.scrollHeight - 200 && U.most < tiles().length) { U.most += AT_ONCE; fill(); } } });
  const find = h('input', { type: 'text', style: FIND, placeholder: 'Search all clothes\u2026', 'aria-label': 'Search all clothes', oninput: () => { U.find = find.value; U.most = AT_ONCE; grid.scrollTop = 0; draw(); }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Escape' && find.value) { find.value = U.find = ''; draw(); } } });
  function fill() { const all = tiles(), top = grid.scrollTop; grid.replaceChildren(...all.slice(0, U.most).map((f) => f())); if (!all.length) grid.append(h('p', { class: 'we-note' }, U.find ? 'Nothing like that.' : 'No outfits yet. They are made in the hero\u2019s wardrobe.')); grid.scrollTop = top; }
  const slots = h('div', {}), cols = h('div', {});
  function draw() {
    if (!open) return; if (!part()) return ed.ui.modal.close(); const w = wearing(), at = U.slot === 'outfit' ? undefined : w[U.slot], g = U.slot !== 'outfit' && garmentOf(U.slot, at === undefined ? own[U.slot]?.[0] : at?.[0]), given = [].concat(at?.[1] ?? []);
    slots.replaceChildren(h('div', { class: 'we-slots', role: 'tablist' }, [...SLOTS.filter((s) => Object.keys(wardrobeOf(s, who)).length), 'outfit'].map((s) => { const label = s === 'outfit' ? 'Outfits' : SLOT_NAMES[s], on = s === U.slot && !U.find; return h('button', { role: 'tab', 'aria-selected': String(on), class: on ? 'on' : '', 'data-slot': s, 'data-tip': label, 'aria-label': label, html: slotIcon(s === 'outfit' ? 'outfits' : s, 24), onclick: () => { U.slot = s; U.find = find.value = ''; U.most = AT_ONCE; grid.scrollTop = 0; view?.turn(s === 'back' ? Math.PI + 0.5 : 0.35); draw(); } }); })));
    cols.replaceChildren(...(g?.colours ? [h('div', { class: 'we-cols' }, h('b', {}, g.label), g.colours.map((d, i) => h('input', { type: 'color', value: given[i] || d, 'aria-label': `${g.label}, colour ${i + 1}`, onchange: (e) => { const l = g.colours.map((_, j) => given[j] || null); l[i] = e.target.value; dress(U.slot, [at?.[0] ?? own[U.slot][0], l], g.label + ' colour'); } })))] : []));
    fill(); const act = (label, ico, fn, on) => h('button', { class: 'tb-act', disabled: !on, onclick: fn, html: icon(ico, 16) + ' ' + label });
    foot.replaceChildren(act('Undo', 'undo', undo, U.done), act('Redo', 'redo', redo, U.undone), h('button', { class: 'tb-act', disabled: !props().wear && !props().outfit, onclick: () => put({ wear: null, outfit: null }, 'Usual clothes') }, 'Back to their usual clothes'), h('span', { style: { flex: '1' } }), h('button', { class: 'tb-act primary', onclick: () => ed.ui.modal.close() }, 'Done'));
    view ||= ladView(cv, { who, features: memberOf(part()), resident: part().type === 'townsperson' }); const key = JSON.stringify(w); if (key !== shown) { view.wear(w); if (shown) view.hop(); shown = key; }
  }
  page.append(slots, find, cols, grid); root.append(stage, h('div', { class: 'we-main' }, page));
  const onKey = (e) => { if (!(e.ctrlKey || e.metaKey) || (e.code !== 'KeyZ' && e.code !== 'KeyY') || e.target === find) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'KeyY' || e.shiftKey) redo(); else undo(); };
  addEventListener('keydown', onKey, true);
  ed.ui.modal.show({ title: `What ${name} wears`, iconName: 'costume', color: '#ff8a3d', body: root, foot, size: 'we-modal', onClose: () => { open = false; removeEventListener('keydown', onKey, true); view?.stop(); try { ed.ui.schedulePanel(true); } catch (e) {} } });
  draw(); return { U, draw };
}
