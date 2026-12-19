import { MAX_PARTS } from '../core/share/index.js';
import { pipeDefs } from '../parts/glassPipes.js';
import { pipeSockets, connectPipes, opposite, coincident, isGlassPipe, minSpan, maxSpan, span } from '../parts/glassRoute.js';
import { node, select, button } from './AreaStudio.js';

const title = s => s[0].toUpperCase() + s.slice(1);
const lengths = Array.from({length:1 + (maxSpan-minSpan)/2}, (_, i) => minSpan + 2 * i);
const sectionLimit = 2000;
const automaticFitLimit = 24;
const finite = v => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const straight = type => type === 'glass_tube' || type === 'glass_shaft';

function graph(parts, selected, initial = false) {
  const nodes = parts.map(part => ({part, ends:pipeSockets(part), active:!initial || !part.props?.$hidden}));
  connectPipes(nodes);
  const start = nodes.find(n => n.part === selected);
  const component = new Set([start]);
  let open = 0, bad = 0, entrances = 0, exits = 0, edges = 0, disabled = 0;
  const issues = [];
  for (const n of component) {
    if (n.part.type === 'glass_mouth') {
      if (n.part.props?.mode !== 'exit') entrances++;
      if (n.part.props?.mode !== 'entrance') exits++;
    }
    for (const s of n.ends) {
      if (s.next) { edges++; component.add(s.next.n); continue; }
      if (s.conflict) bad++;
      else if (s.disabled) disabled++;
      else open++;
      issues.push({part:n.part, socket:s});
    }
  }
  const pieces = component.size;
  return {nodes, start, issues, summary:{pieces, open, bad, entrances, exits, loops:edges / 2 - pieces + 1, disabled}};
}

export function pipeReport(parts, selected) {
  return graph(parts, selected, !selected.props?.$hidden).summary;
}

function direction(axis) {
  if (Math.abs(axis.y) > .99) return axis.y > 0 ? 'up' : 'down';
  if (Math.abs(axis.x) > .999) return axis.x > 0 ? '+X' : '−X';
  if (Math.abs(axis.z) > .999) return axis.z > 0 ? '+Z' : '−Z';
  return Math.round(Math.atan2(axis.x, axis.z) * 180 / Math.PI) + '°';
}

// Every option is calculated at the real ring, including an arbitrary maker
// yaw. Recomputing the centre after a length change keeps the inlet fixed.
export function pipeOptions(p, s, defaults) {
  const choices = [];
  for (const def of pipeDefs) {
    const seen = new Set();
    const props = defaults(def, {trim:p.props?.trim || 'lagoon'});
    for (let rot = 0; rot < 4; rot++) {
      const origin = {type:def.id, pos:[0,0,0], rot, yaw:p.yaw || 0, scale:[1,1,1], props};
      for (const t of pipeSockets(origin)) {
        if (!opposite(t, s)) continue;
        const exits = pipeSockets(origin).filter(x => x.name !== t.name);
        const directions = exits.map(x => direction(x.axis)).sort().join(' / ');
        if (seen.has(directions)) continue;
        seen.add(directions);
        const label = def.label.split('• ')[1] + (directions ? ' → ' + directions : '');
        const create = (length = 4) => {
          const part = {...origin, props:straight(def.id) ? {...props,length} : {...props}};
          const incoming = pipeSockets(part).find(x => x.name === t.name);
          part.pos = s.at.clone().sub(incoming.at).toArray().map(v => +v.toFixed(6));
          return part;
        };
        choices.push({type:def.id, label, create});
      }
    }
  }
  return choices;
}

// Fit the nearest facing ring on the centreline. Long gaps use equal pieces,
// with no short remainder and one undo. A tiny tolerance at the two limits
// absorbs rounding in saved placements. Match the editor's 2,000-part drag cap.
export function bridgePlan(s, all) {
  if (!finite(s.at) || Math.abs(s.axis.lengthSq()-1) > 1e-6) return null;
  const d = s.at.clone();
  let gap = Infinity, to;
  for (const o of all) {
    if (o === s || !finite(o.at) || !opposite(o,s)) continue;
    const t = d.subVectors(o.at,s.at).dot(s.axis);
    if (t <= .005 || t >= gap || !coincident({at:d.copy(s.at).addScaledVector(s.axis,t)},o)) continue;
    gap = t;
    to = o;
  }
  if (!to || to.next || to.conflict || to.disabled) return null;
  const count = Math.max(1, Math.ceil((gap-.001)/maxSpan));
  const length = Math.min(maxSpan,Math.max(minSpan,gap/count));
  if (!Number.isFinite(count) || count > sectionLimit || !coincident({at:d.copy(s.at).addScaledVector(s.axis,length*count)},to)) return null;
  return {gap,count,length,to};
}

export function bridgePieces(choice, s, {count,length}) {
  if (!Number.isInteger(count) || count<1 || count>sectionLimit || !Number.isFinite(length) ||
      length<minSpan || length>maxSpan || !finite(s.at) || !finite(s.axis) || !straight(choice.type)) return [];
  return Array.from({length:count}, (_,i) => {
    const part = choice.create(length);
    if (i) part.pos = s.axis.clone().multiplyScalar(length*i).toArray().map((v,j) => +(part.pos[j]+v).toFixed(6));
    return part;
  });
}

// The nearest potential centre on a straight is found by projection. Avoid
// scanning the whole level for every piece in a long bulk extension.
export function occupied(others, pieces, axis) {
  const a = pieces[0], [x,y,z] = a.pos;
  return others.some(q => {
    const [u,v,w] = q.pos;
    const i = pieces.length === 1 ? 0 :
      Math.round(((u-x)*axis.x + (v-y)*axis.y + (w-z)*axis.z) / a.props.length);
    return pieces[i]?.pos.every((n,j) => Math.abs(n - q.pos[j]) < .01);
  });
}

function extension(ed, p, s, others, all) {
  const area = node('div');
  area.style.cssText = 'display:grid;gap:6px;min-width:0;padding-top:7px;border-top:1px solid #bfdaee';
  const choices = pipeOptions(p, s, (def, props) => ed.defaultProps(def, props));
  let idx = Math.max(0, choices.findIndex(x => straight(x.type)));
  const name = title(s.name);
  const list = select(choices.map(({label}, i) => [String(i), label]), String(idx), value => {
    idx = +value;
    update();
  });
  list.className = 'tb-select'; list.style.minWidth = '0';
  list.setAttribute('aria-label', name + ' extension');
  const fit = bridgePlan(s,all);
  const sizes = lengths.map(v => [String(v), v + ' m']);
  if (fit) sizes.unshift(['fit', +fit.gap.toFixed(3) + ' m · Joins next ring']);
  // Very distant rings are available by explicit selection only. Tell the
  // maker how much geometry will be added before making any history changes.
  const many = fit?.count > automaticFitLimit;
  const note = node('small', fit ? fit.count + ' sections × ' + +fit.length.toFixed(4) + ' m · Undo together' : '');
  const size = select(sizes,fit && !many ? 'fit' : String(minSpan),update);
  size.className = 'tb-select'; size.setAttribute('aria-label', name + ' length');
  function update() {
    size.hidden = !straight(choices[idx].type);
    const bulk = !size.hidden && size.value === 'fit' && fit?.count > 1;
    note.hidden = !bulk;
    add.textContent = bulk && many ? 'Add ' + fit.count + ' sections at ' + s.name : 'Add at ' + s.name;
  }

  // A rigid follower belongs to the same group but must never start another
  // copy of the leader's mover. Let the maker opt out for a sliding joint.
  const group = p.props?.$group;
  const keep = node('input');
  keep.type = 'checkbox';
  keep.checked = !!group;
  if (group) {
    const label = node('label');
    label.append(keep, ' Keep group · ' + (Array.isArray(group) ? group.join(', ') : group));
    area.append(label);
  }
  const add = button('Add at ' + s.name, () => {
    const choice = choices[idx];
    const join = straight(choice.type) && size.value === 'fit' && fit;
    if (ed.store.parts.length + (join ? fit.count : 1) > MAX_PARTS) {
      return ed.ui.toast('That many sections would exceed the level sharing limit.', 'info');
    }
    const pieces = join ? bridgePieces(choice,s,fit) : [choice.create(+size.value || minSpan)];
    if (!pieces.length || pieces.some(q => !q.pos.every(Number.isFinite))) {
      return ed.ui.toast('Check this ring’s position.', 'info');
    }
    if (occupied(others,pieces,s.axis)) {
      return ed.ui.toast('A pipe is already here. Rotate it to match the ring.', 'info');
    }
    if (group && keep.checked) for (const q of pieces) q.props.$group = structuredClone(group);
    const added = ed.addParts(pieces, 'Extend glass pipe').at(-1);
    if (added) ed.setSelection([added.id]);
  }, 'tb-act primary');
  update();
  area.prepend(node('strong', name + ' · ' + direction(s.axis)), list, size, note);
  area.append(add);
  return area;
}

export function pipeBuilder(ed, p) {
  const panel = node('div');
  panel.style.cssText = 'display:grid;gap:7px;min-width:0;padding:10px;background:#e6f6ff;border-radius:14px';
  panel.append(node('strong', 'Connect a pipe'));
  const others = ed.store.parts.filter(q => q.id !== p.id && isGlassPipe(q.type));
  const {nodes, start, issues, summary:r} = graph([p, ...others], p, !p.props?.$hidden);
  const all = nodes.filter(n => n.active).flatMap(n => n.ends);
  const counters = [r.pieces + ' connected', r.open + ' open', r.loops + (r.loops === 1 ? ' loop' : ' loops')];
  panel.append(node('small', counters.join(' · ')));
  const warn = msg => { const el = node('strong', msg); el.style.color = '#9a4419'; panel.append(el); };
  if (straight(p.type)) {
    const distance = start.ends[0].at.distanceTo(start.ends[1].at);
    panel.append(node('small', 'Ring spacing · ' + +distance.toFixed(4) + ' m'));
    if (p.props?.length != null && +p.props.length !== span(p)) {
      warn('This older section uses the original 4–24 m limits. Add a section to extend it.');
    }
  }
  if (p.props?.$hidden) panel.append(node('small', 'Preview includes hidden pieces.'));
  else if (r.disabled) panel.append(node('small', 'Hidden branches open when their pieces appear.'));
  if (r.bad) warn('Check ' + r.bad + ' conflicting rings');
  if (!r.entrances) warn('Add an entrance dock');
  if (!r.open && !r.exits) warn('No exit · Add an outlet or change a dock mode');
  if (r.open) panel.append(node('small', 'Open ends let riders out.'));
  // A conflict itself severs the component, so the offending piece can
  // lie outside it. Let the maker select that neighbour even in a stack.
  const conflict = start.ends.find(s => s.conflict);
  const culprit = conflict && nodes.find(n => n !== start && n.active && n.ends.some(t => coincident(t,conflict)));
  const remote = (culprit && {part:culprit.part,socket:conflict}) ||
    issues.find(({part, socket}) => part !== p && socket.conflict) ||
    issues.find(({part, socket}) => part !== p && !socket.disabled);
  if (remote) {
    const label = remote.socket.conflict ? 'Find conflicting ring' : 'Find next open end';
    panel.append(button(label, () => {
      ed.setSelection([remote.part.id]); ed.focusSelection();
    }, 'tb-act'));
  }
  for (const s of start.ends) {
    const state = s.conflict ? 'Conflicting rings' : s.next ? 'Connected' : s.disabled ? 'Hidden at start' : null;
    if (state) panel.append(node('small', title(s.name) + ' · ' + state));
    else panel.append(extension(ed, p, s, others, all));
  }
  return panel;
}
