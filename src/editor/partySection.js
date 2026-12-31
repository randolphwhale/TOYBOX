// The panel of a Party Member (parts/party_member.js): their clothes, what they are better at, and what they say in the party page (core/party.js).
import { featureProps } from '../core/features.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { PatchParts } from './History.js';
import { outfitsHere } from './rulesView.js';
import { css, tools } from './statsControls.js';
import { inForce } from './SystemsDisplays.js';
import { effectText, nameStats } from '../play/effects.js';
import { healthOf } from '../core/health.js';
import { statsOf } from '../core/stats.js';
import { MOMENTS, NAMED, cleanBuffs, cleanSays } from '../core/party.js';
import { openMemberMenu } from './wardrobe/MemberMenu.js';

const only = (c) => c.parts.length === 1 && c.parts[0].type === 'party_member', props = (c) => c.parts[0].props || {}, bodyOf = (c) => (props(c).who === 'lad' ? 'lad' : 'lass');
const put = (c, next, label) => c.ed.history.push(new PatchParts(c.parts.map((x) => ({ id: x.id, patch: { props: x.props || {} } })), c.parts.map((x) => { const p = { ...x.props, ...next }; for (const k in p) if (p[k] == null || (Array.isArray(p[k]) && !p[k].length)) delete p[k]; return { id: x.id, patch: { props: p } }; }), label));
const clothes = {
  id: 'memberClothes', title: 'Clothes', icon: 'costume', order: 1, startsOpen: true, color: '#ff8a3d', appliesTo: (c) => only(c) || (c.parts.length === 1 && c.parts[0].type === 'townsperson'), isOn: (c) => c.has('wear') || c.has('outfit'),
  summary: (c) => { const o = outfitsHere()[props(c).outfit]; return o ? o.name : props(c).wear ? 'Their own' : bodyOf(c) === 'lass' ? 'As Lass' : 'As Lad'; },
  render(el, c) {
    const p = props(c), name = p.name || 'Robin'; el.append(h('button', { class: 'tb-act primary', style: { width: '100%' }, 'data-open': 'member-clothes', html: icon('costume', 16) + ' Choose clothes\u2026', onclick: () => openMemberMenu(c.ed, { id: c.parts[0].id, who: bodyOf(c), name }) }));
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
const features = {
  id: 'personAppearance', title: 'Face and hair', order: 0, startsOpen: true, color: '#9656bf',
  appliesTo: c => c.parts.length === 1 && ['start', 'party_member', 'townsperson'].includes(c.parts[0].type),
  isOn: c => Object.keys(featureProps).some(k => c.has(k)), summary: () => 'Appearance',
  render(el, c) {
    for (const [key, spec] of Object.entries(featureProps)) {
      const value = props(c)[key] ?? c.defs[0].props[key].default;
      const menu = h('select', { class: 'tb-select', style: { width: '58%' }, 'aria-label': spec.label, onchange: e => put(c, { [key]: e.target.value }, spec.label) },
        ...spec.options.map(o => h('option', { value: o.value }, o.label)));
      menu.value = value;
      el.append(h('label', { class: 'tb-row', style: { justifyContent: 'space-between' } }, spec.label, menu));
    }
  },
};
export const partySections = [features, clothes, buffs, says];
