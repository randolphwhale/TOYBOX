// The panel of a Party Member (parts/party_member.js): their clothes, what they are better at, and what they say in the party page (core/party.js).
import { h } from './dom.js';
import { icon } from './icons.js';
import { PatchParts } from './History.js';
import { outfitsHere } from './rulesView.js';
import { slotIcon } from './wardrobe/slotIcons.js';
import { css, tools } from './statsControls.js';
import { inForce } from './SystemsDisplays.js';
import { SLOTS, cleanWear, ownOf, wardrobeOf } from '../play/player/ladwear.js';
import { SLOT_NAMES } from '../ui/hud/wardrobe.js';
import { picture } from '../ui/ladView.js';
import { effectText, nameStats } from '../play/effects.js';
import { healthOf } from '../core/health.js';
import { statsOf } from '../core/stats.js';
import { MOMENTS, NAMED, cleanBuffs, cleanSays } from '../core/party.js';

const only = (c) => c.parts.length === 1 && c.parts[0].type === 'party_member', props = (c) => c.parts[0].props || {}, bodyOf = (c) => (props(c).who === 'lad' ? 'lad' : 'lass');
const put = (c, next, label) => c.ed.history.push(new PatchParts(c.parts.map((x) => ({ id: x.id, patch: { props: x.props || {} } })), c.parts.map((x) => { const p = { ...x.props, ...next }; for (const k in p) if (p[k] == null || (Array.isArray(p[k]) && !p[k].length)) delete p[k]; return { id: x.id, patch: { props: p } }; }), label));
let tab = 'hat';
const clothes = {
  id: 'memberClothes', title: 'Clothes', icon: 'costume', order: 1, startsOpen: true, color: '#ff8a3d', appliesTo: only, isOn: (c) => c.has('wear') || c.has('outfit'),
  summary: (c) => { const o = outfitsHere()[props(c).outfit]; return o ? o.name : props(c).wear ? 'Their own' : bodyOf(c) === 'lass' ? 'As Lass' : 'As Lad'; },
  render(el, c) {
    const who = bodyOf(c), outs = Object.entries(outfitsHere()), p = props(c), outfit = outfitsHere()[p.outfit] ? p.outfit : null, wear = (outfit ? cleanWear(outfitsHere()[outfit].wear) : cleanWear(p.wear)) || {}, own = ownOf(who)[tab]?.[0];
    const save = (w, label) => put(c, { wear: Object.keys(w).length ? w : null, outfit: null }, label), set = (v, label) => { const w = structuredClone(wear); if (v === undefined) delete w[tab]; else w[tab] = v; save(w, label); };
    const tile = (label, on, look, slot, click) => { const cv = h('canvas', {}), b = h('button', { class: 'we-tile' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: click }, cv, h('span', {}, label)); queueMicrotask(() => picture(cv, look, slot, null, who)); return b; };
    const at = tab === 'outfit' ? undefined : wear[tab], g = at && wardrobeOf(tab, who)[at[0]], cols = [].concat(at?.[1] || []);
    el.append(...[h('div', { class: 'we-slots small' }, [...SLOTS, 'outfit'].map((s) => h('button', { class: s === tab ? 'on' : '', 'data-slot': s, 'data-tip': s === 'outfit' ? 'Outfits' : SLOT_NAMES[s], 'aria-label': s === 'outfit' ? 'Outfits' : SLOT_NAMES[s], html: slotIcon(s === 'outfit' ? 'outfits' : s, 20), onclick: () => { tab = s; c.ui.schedulePanel(true); } }))),
      h('div', { class: 'we-tiles small' }, tab === 'outfit' ? outs.map(([k, o]) => tile(o.name, outfit === k, cleanWear(o.wear), null, () => put(c, { outfit: k, wear: null }, 'Clothes: ' + o.name)))
        : [tile('Usual', at === undefined, { }, tab, () => set(undefined, 'Usual clothes')), tile('Nothing', at === null, { [tab]: null }, tab, () => set(null, 'Nothing')), ...Object.entries(wardrobeOf(tab, who)).filter(([id]) => id !== own).map(([id, x]) => tile(x.label, at?.[0] === id, { [tab]: at?.[0] === id ? at : [id] }, tab, () => set([id], 'Clothes: ' + x.label)))]),
      tab === 'outfit' && !outs.length ? h('p', { class: 'tb-row-note' }, 'No outfits yet. They are made in the hero\u2019s wardrobe.') : null,
      g?.colours ? h('div', { class: 'we-cols' }, h('b', {}, g.label), g.colours.map((d, i) => h('input', { type: 'color', value: cols[i] || d, 'aria-label': `${g.label}, colour ${i + 1}`, onchange: (e) => { const l = g.colours.map((_, j) => cols[j] || null); l[i] = e.target.value; set([at[0], l], g.label + ' colour'); } }))) : null].filter(Boolean));
  },
};
const buffs = {
  id: 'memberBuffs', title: 'Better at', icon: 'star', order: 2, color: '#ffb02e', appliesTo: only, isOn: (c) => cleanBuffs(props(c).buffs).length > 0,
  summary: (c) => { const n = cleanBuffs(props(c).buffs).length; return n ? `${n} thing${n === 1 ? '' : 's'}` : 'Like the hero'; },
  render(el, c) {
    css(); const st = inForce(c.ed.store.getLevel()), list = cleanBuffs(props(c).buffs); nameStats(statsOf(st).list);
    el.append(h('div', { class: 'st-in', style: { padding: 0 } }, ...tools().does(list, (v) => put(c, { buffs: v }, 'What they are better at'), { moves: true }), h('p', { class: 'says' }, list.length ? 'While they are played: ' + (effectText(list, healthOf(st)) || 'a move of their own') + '.' : 'Counts only while they are the one played.')));
  },
};
const says = {
  id: 'memberSays', title: 'What they say', icon: 'story', order: 3, color: '#4aa8e8', appliesTo: only, isOn: (c) => cleanSays(props(c).says).length > 0,
  summary: (c) => { const n = cleanSays(props(c).says).length; return n ? `${n} line${n === 1 ? '' : 's'}` : 'Nothing yet'; },
  render(el, c) {
    css(); const T = tools(), list = (props(c).says || []).map((s) => ({ when: '', text: '', ...s })), save = (l, label = 'What they say') => put(c, { says: l }, label), quests = Object.entries(inForce(c.ed.store.getLevel()).quests || {}).filter(([, q]) => q).map(([id, q]) => [id, q.name]);
    list.forEach((s, i) => { const set = (p) => save(list.map((x, j) => (j === i ? { ...x, ...p } : x))), known = s.when === 'flag' ? null : quests;
      el.append(h('div', { class: 'st-one', 'data-says': i }, h('div', { class: 'st-in', style: { paddingTop: '8px' } }, h('div', {}, T.pick(MOMENTS, s.when, 'When', (when) => set({ when, name: undefined })), h('button', { class: 'tb-x', 'aria-label': 'Take this line away', html: icon('close', 12), onclick: () => save(list.filter((_, j) => j !== i)) })),
        NAMED.has(s.when) ? h('div', {}, known ? T.pick([['', known.length ? 'Which quest\u2026' : 'No quests yet'], ...known], s.name || '', 'Which quest', (name) => set({ name })) : T.text(s.name || '', 'Which flag', (name) => set({ name }))) : null,
        h('div', {}, h('input', { class: 'tb-text', type: 'text', maxlength: 200, value: s.text, placeholder: 'What they say', 'aria-label': 'What they say', style: { flex: '1 1 100%' }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => set({ text: e.target.value }) }))))); });
    el.append(h('button', { class: 'tb-act', 'data-says': 'add', style: { width: '100%' }, onclick: () => save([...list, { when: '', text: list.length ? '\u2026' : 'I am right behind you.' }], 'New line') }, '+ New line'), h('p', { class: 'tb-row-note' }, 'Shown in the party page of the journal. The first line whose moment is now comes before the ones for any time.'));
  },
};
export const partySections = [clothes, buffs, says];
