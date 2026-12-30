// Part settings > Leads to: one way to say where a door, entrance or exit leads, for every piece with `doorway` (game/doorways.js).
//   Nowhere · This area · Another area · Another level, then which one, then where he arrives.
// Levels connect only inside a game: on a level of its own, "Another level" offers to turn the level into a game first.
// Links from older levels to a saved level or a showcase keep working and are named here, but are not on offer.
import { h } from './dom.js';
import { icon } from './icons.js';
import { heroWords } from './heroWords.js';
import { PatchParts, SetExt, Batch } from './History.js';
import { HERE, linkOf, doorwayOf, arrivals, entryParts } from '../game/doorways.js';
import { rooms, room, currentRoom, newRoom, switchRoom } from '../game/Areas.js';
import { getLevel, allLevelIds, isHub, lockReason } from '../game/GameProject.js';
import { describeTarget } from '../systems/hub.js';

const board = () => globalThis.window?.__tbGameBoard || null;
// the game the level in the editor belongs to, and which of its levels it is
const home = () => { const b = board(), id = b?.editingLevel?.(), game = id ? b.currentGame() : null; return game?.levels?.[id] ? { game, id } : null; };
const clone = (o) => JSON.parse(JSON.stringify(o));
let asked = null; // { key, kind }: a choice that still needs an area or a level to exist

export function leadsSummary(c) {
  const defOf = (t) => c.ed.def(t), g = home(), links = c.parts.map((p) => linkOf(p, defOf, (id) => !!g?.game.levels[id])), one = links[0];
  if (links.some((l) => l.kind !== one.kind || l.id !== one.id || l.arrive !== one.arrive)) return 'Mixed';
  if (one.kind === 'none') return doorwayOf(c.parts[0], defOf).blank || 'Nowhere';
  if (one.kind === 'here') { const parts = c.ed.store.parts, to = arrivals(parts, defOf).find((a) => a.value === one.arrive); return to ? to.label : 'This area'; }
  if (one.kind === 'area') return room(c.ed.store.getLevel(), one.id)?.label || 'Missing area';
  return one.kind === 'level' ? g?.game.levels[one.id]?.name || 'A level of a game' : describeTarget(one.id).label;
}

function render(el, c) {
  const ed = c.ed, level = ed.store.getLevel(), W = heroWords(level), defOf = (t) => ed.def(t), g = home();
  const part = c.parts[0], links = c.parts.map((p) => linkOf(p, defOf, (id) => !!g?.game.levels[id])), link = links[0];
  const mixed = links.some((l) => l.kind !== link.kind || l.id !== link.id), key = c.parts.map((p) => p.id).join();
  if (asked && asked.key !== key) asked = null;
  const kind = asked?.kind || (mixed ? null : link.kind);
  const note = (t) => el.append(h('p', { class: 'tb-xnote' }, t));
  const again = () => { c.ui.panelBusy = false; c.ui.schedulePanel(true); };
  const btn = (label, ico, run, o = {}) => h('button', { class: 'tb-act' + (o.primary ? ' primary' : ''), style: { flex: '1 1 auto' }, 'data-do': o.id, onclick: run, html: icon(ico, 15) + ' ' + label });
  const actions = (...b) => el.append(h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '6px 0' } }, b));
  const pick = (label, options, value, run, tip, anchor) => {
    const r = c.row(label, c.control({ type: 'select', options }, [value], { live() {}, commit: run }), false, tip);
    if (anchor) r.dataset.tb = anchor; el.append(r); return r;
  };
  // where it leads, on every selected piece; extra: other commands of the same undo step
  const settings = (p, target, entrance) => ({ [doorwayOf(p, defOf).prop || 'target']: target, entrance });
  const lead = (target, entrance = '', label = 'Change Leads to', extra = []) => {
    asked = null;
    const before = c.parts.map((p) => ({ id: p.id, patch: { props: Object.fromEntries(Object.keys(settings(p, '', '')).map((k) => [k, p.props?.[k]])) } }));
    const link = new PatchParts(before, c.parts.map((p) => ({ id: p.id, patch: { props: settings(p, target, entrance) } })), label);
    ed.history.push(extra.length ? new Batch([...extra, link], label) : link);
    ed.events?.emit?.('prop', { key: 'target', ids: c.parts.map((p) => p.id) }); again();
  };

  // ---- which kind
  const others = rooms(level).filter((r) => r.id !== currentRoom(level));
  const levels = g ? allLevelIds(g.game).filter((id) => id !== g.id) : [];
  const here = () => arrivals(ed.store.parts, defOf).filter((a) => !c.parts.some((p) => p.id === a.part.id));
  const choose = {
    none: () => lead(''),
    here: () => { const list = here(), door = list.filter((a) => a.value[0] === '@'); lead(HERE, (door.find((a) => linkOf(a.part, defOf)?.kind === 'none') || door[0] || list[0])?.value || ''); },
    area: () => (others.length ? lead('area:' + others[0].id) : (asked = { key, kind: 'area' }, again())),
    level: () => (levels.length ? lead(levels[0]) : (asked = { key, kind: 'level' }, again())),
  };
  const names = { none: doorwayOf(part, defOf).blank || 'Nowhere', here: 'This area', area: 'Another area', level: 'Another level' };
  const grid = h('div', { class: 'tb-leads', role: 'group', 'aria-label': 'Leads to', style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', margin: '2px 0 8px' } },
    Object.entries(names).map(([k, label]) => h('button', { class: 'tb-iconbtn' + (kind === k ? ' on' : ''), 'aria-pressed': String(kind === k), 'data-kind': k,
      style: { width: 'auto', height: '32px', font: '800 12px var(--font)' }, onclick: () => { if (kind !== k) choose[k](); } }, label)));
  grid.dataset.tb = 'prop:target'; el.append(grid);
  if (mixed && !asked) return note('These lead to different places. Choosing here changes them all.');

  // ---- which one
  let places = null; // the pieces of the area he arrives in
  if (kind === 'none') { if (names.none === 'Nowhere') note('It is only for show.'); return; }
  if (kind === 'here') places = ed.store.parts;
  if (kind === 'area') {
    const add = (inside) => {
      const next = { ext: { atlas: level.ext?.atlas ? clone(level.ext.atlas) : undefined } }; if (!next.ext.atlas) delete next.ext.atlas;
      const id = newRoom(next, (inside ? 'Interior ' : 'Area ') + Math.max(1, rooms(level).length), inside);
      lead('area:' + id, '', 'Add an area', [new SetExt('atlas', level.ext?.atlas, next.ext.atlas)]);
    };
    const dest = asked ? null : room(level, link.id);
    if (!others.length) note('This level has one area so far. Add the one this leads to:');
    else pick('Area', [...(dest ? [] : [{ value: '', label: 'Missing area' }]), ...others.map((r) => ({ value: 'area:' + r.id, label: r.label }))], dest ? 'area:' + link.id : '', (v) => v && lead(v));
    actions(btn('Interior', 'plus', () => add(true), { id: 'interior' }), btn('Outdoor area', 'plus', () => add(false), { id: 'outdoor' }));
    places = dest?.id === currentRoom(level) ? ed.store.parts : dest?.level?.parts || null;
  }
  if (kind === 'level') {
    if (!g) {
      note(asked ? 'Levels connect inside a game. Turn this level into a game, then add the levels it leads to.' : 'This leads to a level of a game that is not open here.');
      return actions(btn('Turn this level into a game', 'game', () => { if (board()?.makeLevelAGame?.(ed, { stay: true })) { asked = { key, kind: 'level' }; again(); } }, { primary: true, id: 'game' }));
    }
    const known = !asked && !!g.game.levels[link.id];
    if (levels.length) pick('Level', [...(known ? [] : [{ value: '', label: 'Missing level' }]), ...levels.map((id) => ({ value: id, label: g.game.levels[id].name + (isHub(g.game, id) ? ' (hub)' : '') }))], known ? link.id : '', (v) => v && lead(v));
    else note(`“${g.game.title}” has one level so far. Add the one this leads to:`);
    actions(btn('Level', 'plus', () => { const id = board().addLevel?.({ beside: g.id }); if (id) lead(id); }, { id: 'level' }));
    if (known) {
      let shut = ''; try { shut = lockReason(g.game, {}, link.id); } catch (e) {}
      if (shut) note(`Closed at first: ${shut.replace(/^Needs clear /, 'clear ').replace(/^Needs /, 'needs ')}. Change this on the Game Board.`);
      places = entryParts(getLevel(g.game, link.id));
    }
  }
  if (kind === 'outside') {
    const d = describeTarget(link.id);
    return note(d.ok ? `This leads to “${d.label}”, which is not part of this game. That still works, as in older levels. New doors lead only to places in the same game.` : `This leads to “${d.label}”, which cannot be found.`);
  }
  if (!places) return;

  // ---- where he arrives
  const list = arrivals(places, defOf).filter((a) => kind !== 'here' || !c.parts.some((p) => p.id === a.part.id));
  const arrive = links.every((l) => l.arrive === link.arrive) ? link.arrive : null, to = list.find((a) => a.value === arrive), target = kind === 'here' ? HERE : kind === 'area' ? 'area:' + link.id : link.id;
  pick('Arrives at', [...(arrive === null ? [{ value: null, label: 'Mixed' }] : arrive && !to ? [{ value: arrive, label: 'Missing: choose again' }] : []), { value: '', label: W('Where Lad starts') }, ...list.map(({ value, label }) => ({ value, label }))],
    arrive, (v) => v !== null && lead(target, v, 'Change where it arrives'), 'Another door, an Entrance, or the start', 'prop:entrance');
  if (kind === 'here' && !list.length) note('Place a second door in this area, then choose it here.');

  // ---- the way back
  if (c.parts.length === 1 && to?.value[0] === '@') {
    const now = currentRoom(level), entry = level.ext?.atlas?.entry || 'main', back = { target: kind === 'here' ? HERE : kind === 'area' ? 'area:' + now : g.id, entrance: '@' + part.id };
    const has = linkOf(to.part, defOf, (id) => !!g?.game.levels[id]), done = has.id === (kind === 'area' ? now : back.target) && has.arrive === back.entrance;
    if (done) note(`${to.label} leads back here.`);
    else if (kind !== 'level' || now === entry) actions(btn(`Make ${to.label} lead back here`, 'restart', () => {
      const patch = settings(to.part, back.target, back.entrance), label = 'Lead back here';
      if (kind === 'here') ed.history.push(new PatchParts([{ id: to.part.id, patch: { props: Object.fromEntries(Object.keys(patch).map((k) => [k, to.part.props?.[k]])) } }], [{ id: to.part.id, patch: { props: patch } }], label));
      else if (kind === 'area') { const atlas = clone(level.ext.atlas), q = atlas.rooms.find((r) => r.id === link.id).level.parts.find((p) => p.id === to.part.id); q.props = { ...q.props, ...patch }; ed.history.push(new SetExt('atlas', level.ext.atlas, atlas, label)); }
      else board().editLevelParts(link.id, label, (parts) => { const q = parts.find((p) => p.id === to.part.id); if (q) q.props = { ...q.props, ...patch }; });
      again();
    }, { id: 'back' }));
  }
  if (kind === 'level' && defOf(part.type)?.props?.carry && !g.game.options?.memory && c.parts.every((p) => defOf(p.type)?.props?.carry)) {
    const v = c.parts.map((p) => p.props?.carry ?? defOf(p.type).props.carry.default);
    el.append(c.row('Bring gear', c.control({ type: 'bool' }, v, { live() {}, commit: (on) => { ed.beginEdit(); ed.liveEdit(() => ({ props: { carry: on } })); ed.commitEdit('Bring gear'); again(); } }), v.some((x) => x !== v[0]), W('Lad keeps his gear, spells and pals on the way through')));
  }
  if (kind === 'area' && link.id !== currentRoom(level)) actions(btn('Go to that area', 'focus', async () => {
    const l = ed.store.toJSON(); if (!switchRoom(l, link.id, true)) return;
    await ed.registry.ensureFor(l); ed.replaceLevel(l, 'Go to ' + room(l).label);
  }, { id: 'open' }));
  if (kind === 'level' && g.game.levels[link.id]) actions(btn('Go to that level', 'focus', () => board().editLevel(link.id), { id: 'open' }));
}

export const leadsToSection = {
  id: 'leadsTo', title: 'Leads to', icon: 'flag', order: 1, first: true, startsOpen: true, color: '#9b6bff',
  appliesTo: (c) => c.parts.length > 0 && c.parts.every((p) => doorwayOf(p, (t) => c.ed.def(t))),
  isOn: () => true, summary: leadsSummary, render,
};
