// What one weapon or garment does beside what every one of its kind does (systems/items/bonus.js): the rows for a line of a loot table
// (insideTable.js) and for a placed piece (PropsPanel.js). bonusRows(c, target, on) -> [nodes]; on(fn(target), label) changes it, as one undo step.
import { h } from './dom.js';
import { icon } from './icons.js';
import { effectIds, effectKind, effectText, nameStats } from '../play/effects.js';
import { cleanBonus, bonusOf, MOST_RANDOM } from '../systems/items/bonus.js';
import { giveOf } from '../parts/lootRules.js';
import { statsHere, statsOf } from '../core/stats.js';
import { moveOptions } from './statsControls.js';
import { levelsHere } from '../core/levels.js';
import { healthOf } from '../core/health.js';
import { inForce } from './SystemsDisplays.js';

const CSS = '.tb-bonus{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:4px 0;font:700 12px var(--font)}.tb-bonus b{flex:1 1 100px;min-width:0}.tb-bonus input[type=number]{width:62px;flex:none}.tb-bonus select,.tb-bonus input[type=text]{flex:1 1 120px;min-width:0;width:auto}.tb-bonus .says{color:var(--ink3);font:700 11.5px/1.3 var(--font);flex:1 1 100%;margin:0}';
// the parts this level uses, for what an item does here (systems/items/items.js itemDoes)
export function partsHere(level) { const settings = inForce(level), l = { ...level, settings }, health = healthOf(settings), list = statsOf(settings).list; nameStats(list); return { health, stats: statsHere(l) ? list.map((s) => s.id) : [], levels: !!levelsHere(l), spells: true, map: true, friends: true, says: (e) => effectText(e, health) }; }
export const takesBonus = (e) => (e?.piece ? /^gear_/.test(e.piece) || e.piece === 'clothes_item' : /^(gear|wear|clothes):/.test(giveOf(e)));
export function bonusRows(c, e, on) {
  if (!takesBonus(e)) return []; if (!document.getElementById('tb-bonus-css')) document.head.append(h('style', { id: 'tb-bonus-css' }, CSS));
  const st = inForce(c.ed.store.getLevel()), b = bonusOf(e) || { gives: [], random: 0 }, health = healthOf(st); nameStats(statsOf(st).list);
  const put = (fn, label) => on((o) => { const n = structuredClone(b); fn(n); const v = cleanBonus(n); if (o.piece || o.type) { o.props = { ...o.props }; if (v) o.props.$bonus = v; else delete o.props.$bonus; } else if (v) o.bonus = v; else delete o.bonus; }, label), stop = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') ev.target.blur(); };
  const out = b.gives.map((g, i) => { const k = effectKind(g.id); return h('div', { class: 'tb-bonus', 'data-bonus': g.id }, h('b', {}, (k?.label || g.id) + (k?.kind === 'percent' ? ' (%)' : '')), g.value === true ? null : h('input', { class: 'tb-text', type: 'number', min: k?.min, max: k?.max, step: k?.step || 1, value: g.value, 'aria-label': k?.label || g.id, onkeydown: stop, onchange: (ev) => { const v = +ev.target.value; if (v) put((n) => { n.gives[i].value = Math.min(k?.max ?? 999, Math.max(k?.min ?? -999, v)); }, 'Bonus'); } }),
    h('button', { class: 'tb-iconbtn', 'aria-label': 'Take it away', html: icon('close', 12), onclick: () => put((n) => { n.gives.splice(i, 1); }, 'Take a bonus away') })); });
  out.push(h('div', { class: 'tb-bonus' }, h('select', { class: 'tb-select', 'data-bonus': 'add', 'aria-label': 'Add a bonus', onchange: (ev) => { const id = ev.target.value; if (id) put((n) => { n.gives.push({ id, value: effectKind(id)?.kind === 'switch' ? true : effectKind(id)?.d ?? 1 }); }, 'Add a bonus'); } }, h('option', { value: '' }, '+ Add a bonus\u2026'), effectIds().filter((id) => !b.gives.some((g) => g.id === id)).map((id) => h('option', { value: id }, effectKind(id).label)), moveOptions(b.gives)),
    h('select', { class: 'tb-select', 'data-bonus': 'random', 'aria-label': 'Random bonuses', onchange: (ev) => put((n) => { n.random = +ev.target.value; }, 'Random bonuses') }, Array.from({ length: MOST_RANDOM + 1 }, (_, n) => h('option', { value: n, selected: n === b.random }, n ? `+ ${n} at random` : 'None at random')))));
  if (b.gives.length || b.random) out.push(h('div', { class: 'tb-bonus' }, h('input', { class: 'tb-text', type: 'text', maxlength: 32, value: b.name || '', placeholder: 'A name of its own, such as Storm Cap', 'data-bonus': 'name', 'aria-label': 'Its name', onkeydown: stop, onchange: (ev) => put((n) => { n.name = ev.target.value; }, 'Its name') }), h('p', { class: 'says' }, [effectText(b.gives, health), b.random ? `${b.random} more, drawn when it is found` : ''].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()) + '. Only this one does this.')));
  return [h('div', { class: 'tb-in-strip' }, 'Bonuses', h('small', {}, 'of this one alone')), ...out];
}
