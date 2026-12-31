// The foldable sections of the right-hand panel: a coloured picture, a name, one line that says what is set, and what folds away under it.
// A selected piece (PropsPanel.js) and the level settings (LevelSettings.js) use the same ones. What is open is remembered per person.
import { h } from './dom.js';
import { icon } from './icons.js';
import { readUiPrefs, writeUiPrefs } from './Palette.js';

let opened = null; // id -> bool
export function secIsOpen(id, dflt) { if (!opened) { try { opened = { ...(readUiPrefs().propSecs || {}) }; } catch (e) { opened = {}; } } return id in opened ? !!opened[id] : dflt; }
export function secSetOpen(id, v) { secIsOpen(id, v); opened[id] = !!v; try { writeUiPrefs({ propSecs: opened }); } catch (e) { /* not kept */ } }
//   id, title, icon, color   summary: the line beside the title   on: something is set here (the line takes its colour)   startsOpen: open until the person folds it
//   extra: a button in the head   onToggle(open): instead of folding in place
export function foldSection({ id, title, icon: pic = 'sliders', color = '#4d8dff', summary = '', on = false, startsOpen = false, extra = null, onToggle = null }, ...kids) {
  const open = secIsOpen(id, startsOpen), body = h('div', { class: 'tb-xsec-b', hidden: !open }, ...kids), box = h('div', { class: 'tb-xsec' + (open ? ' open' : '') + (on ? ' on' : ''), style: { '--xs': color }, dataset: { sec: id } });
  const flip = () => { const v = !box.classList.contains('open'); secSetOpen(id, v); if (onToggle) return onToggle(v); body.hidden = !v; box.classList.toggle('open', v); head.setAttribute('aria-expanded', String(v)); head.dataset.sub = v ? 'Click to fold away' : 'Click to open'; };
  const head = h('div', { class: 'tb-xsec-h', role: 'button', tabindex: 0, 'aria-expanded': String(open), 'data-tip': title, 'data-sub': open ? 'Click to fold away' : 'Click to open', onclick: flip, onkeydown: (e) => { if (e.target === head && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); flip(); } } },
    h('span', { class: 'tb-xsec-ico', html: icon(pic, 15) }), h('span', { class: 'tb-xsec-t' }, title), h('span', { class: 'tb-xsec-s' }, summary), extra, h('span', { class: 'tb-xsec-car', html: icon('chevRight', 14) }));
  box.append(head, body); return box;
}
