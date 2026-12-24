// Choosing clothes in the editor's panels: the lists for rules, and the pictures in the panel of a Clothes piece.
import { h } from '../dom.js';
import { heroOf } from '../heroWords.js';
import { icon } from '../icons.js';
import { slotIcon } from './slotIcons.js';
import { PatchParts } from '../History.js';
import { outfitsHere } from '../rulesView.js';
import { WARDROBE } from '../../successor/models/wardrobe/index.js';
import { SLOTS, cleanWear, clothesName } from '../../play/player/ladwear.js';
import { SLOT_NAMES } from '../../ui/hud/wardrobe.js';
import { picture } from '../../ui/ladView.js';
// loaded when asked for: the rules panel also uses this file, and is read without a page by the tests
const lazyMenu = (...a) => import('./WardrobeMenu.js').then((m) => m.openWardrobeMenu(...a));

// bare feet are what is left without shoes: nothing to give or to put on
const giving = (slot) => Object.entries(WARDROBE[slot] || {}).filter(([id]) => id !== 'barefoot');
export const clothesOptions = () => SLOTS.map((s) => [SLOT_NAMES[s], giving(s).map(([id, g]) => [s + ':' + id, g.label])]).filter((x) => x[1].length);

let tab = null; // the kind shown; null: the one of what is chosen
export function clothesSection(el, c) {
  const p = c.parts[0].props || {}, gives = p.gives || 'hat:cap', [slot, id] = gives.split(':'), outs = Object.entries(outfitsHere()), show = tab && (tab === 'outfit' ? true : WARDROBE[tab]) ? tab : slot;
  const put = c.put || ((next, label) => c.ed.history.push(new PatchParts(c.parts.map((x) => ({ id: x.id, patch: { props: x.props || {} } })), c.parts.map((x) => { const props = { ...x.props, ...next }; for (const k in props) if (props[k] == null) delete props[k]; return { id: x.id, patch: { props } }; }), label)));
  const tile = (label, on, wear, s, gear, click) => { const cv = h('canvas', {}), b = h('button', { class: 'we-tile' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: click }, cv, h('span', {}, label)); queueMicrotask(() => picture(cv, wear, s, gear, heroOf(c.ed.store.getLevel()))); return b; };
  const g = WARDROBE[slot]?.[id], cols = [].concat(p.colours || []);
  const colour = (v, i) => { const l = g.colours.map((_, j) => cols[j] || null); l[i] = v; put({ colours: l.some((x, j) => j && x) ? l : l[0] }, g.label + ' colour'); };
  el.append(
    h('div', { class: 'we-slots small' }, [...SLOTS.filter((s) => giving(s).length), 'outfit'].map((s) => h('button', { class: s === show ? 'on' : '', 'data-tip': s === 'outfit' ? 'Outfits' : SLOT_NAMES[s], 'aria-label': s === 'outfit' ? 'Outfits' : SLOT_NAMES[s], html: slotIcon(s === 'outfit' ? 'outfits' : s, 20), onclick: () => { tab = s; c.ui.schedulePanel(true); } }))),
    h('div', { class: 'we-tiles small' }, show === 'outfit'
      ? outs.map(([k, o]) => tile(o.name, gives === 'outfit:' + k, cleanWear(o.wear), null, o.gear, () => put({ gives: 'outfit:' + k, dress: structuredClone(o.wear || {}), colours: null }, 'Clothes: ' + o.name)))
      : giving(show).map(([k, x]) => tile(x.label, gives === show + ':' + k, { [show]: gives === show + ':' + k && p.colours ? [k, p.colours] : [k] }, show, null, () => put({ gives: show + ':' + k, dress: null, colours: null }, 'Clothes: ' + x.label)))),
    show === 'outfit' && !outs.length ? h('p', { class: 'we-note' }, 'No outfits yet. ', h('button', { class: 'we-link', onclick: () => lazyMenu(c.ed, { scope: 'level', tab: 'outfits' }) }, 'Make one')) : '',
    g && show === slot ? h('div', { class: 'we-cols' }, h('b', {}, g.label), g.colours.map((d, i) => h('input', { type: 'color', value: cols[i] || d, 'aria-label': `${g.label}, colour ${i + 1}`, onchange: (e) => colour(e.target.value, i) })), p.colours ? h('button', { class: 'we-link', onclick: () => put({ colours: null }, g.label + ' colour') }, 'Usual colours') : null) : '');
}
export const clothesSummary = (c) => { const n = clothesName(c.parts[0].props?.gives || 'hat:cap', outfitsHere()).replace(/^the /, ''); return n[0].toUpperCase() + n.slice(1); };
