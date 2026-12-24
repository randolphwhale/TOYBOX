// "Uncouple gravity fields" in the editor: a button in the settings of a planet, and a command. The work is in play/uncouple.js.
import { h, svg } from './dom.js';
import { registerPropSection } from './PropsPanel.js';
import { Batch, PatchParts, AddParts, xform } from './History.js';
import { canUncouple, uncouple } from '../play/uncouple.js';

const TIP = 'Takes the pull out of the planet and makes it a Gravity Shape piece of its own, in the same place, with the same settings and motion. The planet stays solid and round, and no longer pulls.';
export const canUncoupleSelection = (ed) => ed.selectedParts().some((p) => canUncouple(p, ed.def(p.type)));
// One undo step. The new fields are left selected, so that they can be moved away at once.
export function uncoupleSelection(ed) {
  const done = ed.selectedParts().map((p) => ({ p, made: uncouple(p, ed.def(p.type)) })).filter((x) => x.made);
  if (!done.length) { ed.ui.toast('Select a planet that still has its own pull', 'info', 1800); return []; }
  const before = done.map(({ p }) => ({ id: p.id, patch: xform(p) })), after = done.map(({ p, made }) => ({ id: p.id, patch: { ...xform(p), props: made.piece } }));
  const add = new AddParts(ed._withPids(done.map(({ made }) => ({ ...made.field, id: null }))));
  ed.history.push(new Batch([new PatchParts(before, after), add], 'Uncouple gravity fields'));
  const ids = add.parts.map((p) => p.id); ed.setSelection(ids);
  ed.ui.toast(ids.length > 1 ? `${ids.length} planets gave up their pull. Each is a Gravity Shape now.` : 'The pull is a Gravity Shape of its own now', 'good', 2600); ed.sound('stamp');
  return ids;
}
export const registerGravitySection = () => registerPropSection({
  id: 'uncouple', title: 'Planet gravity', icon: 'group', order: 3,
  appliesTo: (c) => c.parts.some((p) => canUncouple(p, c.ed.def(p.type))),
  isOn: () => true, summary: () => 'Its own pull',
  render(el, c) {
    el.append(h('button', { class: 'tb-act', style: { width: '100%' }, 'data-tip': 'Uncouple gravity fields', 'data-sub': TIP, onclick: () => uncoupleSelection(c.ed) }, svg('group', 17), 'Uncouple gravity fields'),
      h('p', { class: 'tb-xnote' }, TIP));
  },
});
