// "Uncouple gravity fields" (play/uncouple.js) and "Fit to what it surrounds" (play/fitField.js) in the editor: each a button in the
// settings and a command.
import { h, svg } from './dom.js';
import { registerPropSection } from './PropsPanel.js';
import { Batch, PatchParts, AddParts, xform } from './History.js';
import { canUncouple, uncouple } from '../play/uncouple.js';
import { fitField } from '../play/fitField.js';
import { fieldPiece } from '../play/surfaceMoon.js';

const TIP = 'Takes the pull out of the piece and makes it a Gravity Shape of its own, in the same place, with the same settings and motion. The piece stays as solid as it was, and no longer pulls.';
export const canUncoupleSelection = (ed) => ed.selectedParts().some((p) => canUncouple(p, ed.def(p.type)));
// One undo step. The new fields are left selected, so that they can be moved away at once.
export function uncoupleSelection(ed) {
  const done = ed.selectedParts().map((p) => ({ p, made: uncouple(p, ed.def(p.type)) })).filter((x) => x.made);
  if (!done.length) { ed.ui.toast('Select a planet or a loop that still has its own pull', 'info', 1800); return []; }
  const before = done.map(({ p }) => ({ id: p.id, patch: xform(p) })), after = done.map(({ p, made }) => ({ id: p.id, patch: { ...xform(p), props: made.piece } }));
  const add = new AddParts(ed._withPids(done.map(({ made }) => ({ ...made.field, id: null }))));
  ed.history.push(new Batch([new PatchParts(before, after), add], 'Uncouple gravity fields'));
  const ids = add.parts.map((p) => p.id); ed.setSelection(ids);
  ed.ui.toast(ids.length > 1 ? `${ids.length} pieces gave up their pull. Each is a Gravity Shape now.` : 'The pull is a Gravity Shape of its own now', 'good', 2600); ed.sound('stamp');
  return ids;
}
const FIT = 'Moves and resizes the Gravity Shape to fit the solid pieces it overlaps, with a little room round them. It only settles the size: with "Follow the piece" the pull has the right shape already. The pieces stay as they are.';
export const canFitSelection = (ed) => ed.selectedParts().some(fieldPiece);
export function fitSelection(ed) {
  const fields = ed.selectedParts().filter(fieldPiece), done = fields.map((p) => ({ p, fit: fitField(p, ed.store.parts, (t) => ed.def(t)) })).filter((x) => x.fit);
  if (!done.length) { ed.ui.toast(fields.length ? 'It does not overlap anything solid. Move it onto the piece first.' : 'Select a Gravity Shape', 'info', 2400); return false; }
  const patch = (p, { pos, scale, yaw, rot, shape, thickness = 0, set }) => ({ pos, scale, yaw, rot, ...(shape !== (p.props?.shape || 'ball') || set || thickness !== (+p.props?.thickness || 0) ? { props: { ...p.props, shape, thickness, ...set } } : {}) });
  ed.history.push(new PatchParts(done.map(({ p }) => ({ id: p.id, patch: xform(p) })), done.map(({ p, fit }) => ({ id: p.id, patch: { ...xform(p), ...patch(p, fit) } })), 'Fit to what it surrounds'));
  const on = done[0].fit.parts; ed.ui.toast(done.length > 1 ? `Fitted ${done.length} Gravity Shapes` : `Fitted to ${on.length > 1 ? `${on.length} pieces` : ed.def(on[0].type).label}`, 'good', 2200); ed.sound('stamp');
  return true;
}
const fitSection = () => registerPropSection({
  id: 'fitfield', title: 'Fit', icon: 'group', order: 3, appliesTo: (c) => c.parts.some(fieldPiece), isOn: () => true, summary: () => 'To what it surrounds',
  render(el, c) { el.append(h('button', { class: 'tb-act', style: { width: '100%' }, 'data-tip': 'Fit to what it surrounds', 'data-sub': FIT, onclick: () => fitSelection(c.ed) }, svg('group', 17), 'Fit to what it surrounds'), h('p', { class: 'tb-xnote' }, FIT)); },
});
export const registerGravitySection = () => { fitSection(); registerPropSection({
  id: 'uncouple', title: 'Its own gravity', icon: 'group', order: 3,
  appliesTo: (c) => c.parts.some((p) => canUncouple(p, c.ed.def(p.type))),
  isOn: () => true, summary: () => 'Built in',
  render(el, c) {
    el.append(h('button', { class: 'tb-act', style: { width: '100%' }, 'data-tip': 'Uncouple gravity fields', 'data-sub': TIP, onclick: () => uncoupleSelection(c.ed) }, svg('group', 17), 'Uncouple gravity fields'),
      h('p', { class: 'tb-xnote' }, TIP));
  },
}); };
