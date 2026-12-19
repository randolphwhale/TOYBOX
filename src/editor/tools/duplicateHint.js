// fx_overlap: a gentle hint for ACCIDENTAL duplicates. A part placed exactly on an identical part (same type, position, turn,
// size and settings) is almost always a slip (double click, paste in place, a generator placing a piece twice). It renders and
// collides fine (gfx/depthOrder.js, collision), but it doubles the work and makes edits confusing. So:
//   - right after such a placement, a toast says so with a one-click "Remove copy" button;
//   - while such a part is selected, the floating selection bar offers "Remove duplicate".
// Never blocks anything: overlapping parts that differ in any way (another type, a nudge, a turn, other settings) are intentional
// and get no hint. Removal is one undoable step.
import { registerSelectionAction } from './registry.js';
import { RemoveParts, AddParts, Batch } from '../History.js';
import { plainProps } from '../../core/LevelStore.js';
import { h, esc } from '../dom.js';
import { icon } from '../icons.js';

const q = (v, d = 0) => Math.round((Number.isFinite(+v) ? +v : d) * 1000);
export function sameSpot(a, b) {
  if (a.type !== b.type || a.id === b.id) return false;
  const pa = a.pos || [], pb = b.pos || [];
  for (let i = 0; i < 3; i++) if (q(pa[i]) !== q(pb[i])) return false;
  if (q(a.yaw) !== q(b.yaw) || q(a.rot) !== q(b.rot)) return false;
  const sa = a.scale || [1, 1, 1], sb = b.scale || [1, 1, 1];
  for (let i = 0; i < 3; i++) if (q(sa[i], 1) !== q(sb[i], 1)) return false;
  // Custom drawings keep their geometry, palette, behaviour and design
  // identity under $ keys. Removing those would make unlike artworks twins.
  if (a.type === 'polygon_decor') {
    const left = a.props || {}, right = b.props || {}, keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every(k => Object.hasOwn(right, k) &&
      (left[k] === right[k] || JSON.stringify(left[k]) === JSON.stringify(right[k])));
  }
  return JSON.stringify(plainProps(a)) === JSON.stringify(plainProps(b));
}
// identical twins of part p in the level
export function twinsOf(parts, p) { const out = []; for (const o of parts) if (o !== p && sameSpot(p, o)) out.push(o); return out; }
// every exact duplicate group among `parts` (arrays of >= 2 parts), keeping level order
export function duplicateGroups(parts) {
  const by = new Map();
  for (const p of parts) { const pos = p.pos || []; const k = p.type + '|' + q(pos[0]) + '|' + q(pos[1]) + '|' + q(pos[2]); let a = by.get(k); if (!a) by.set(k, (a = [])); a.push(p); }
  const groups = [];
  for (const a of by.values()) {
    if (a.length < 2) continue;
    const left = [...a];
    while (left.length > 1) { const p = left.shift(); const g = [p]; for (let i = left.length - 1; i >= 0; i--) if (sameSpot(p, left[i])) g.push(...left.splice(i, 1)); if (g.length > 1) groups.push(g); }
  }
  return groups;
}
// remove the extra copies: in each group keep one part (a selected one when there is one), remove the rest (one undo step)
function removeCopies(ed, groups, keepIds = new Set()) {
  const kill = [];
  for (const g of groups) { const keep = g.find((p) => keepIds.has(p.id)) || g[0]; for (const p of g) if (p !== keep) kill.push(p); }
  if (!kill.length) return 0;
  ed.history.push(new RemoveParts(kill, kill.length > 1 ? `Remove ${kill.length} duplicates` : 'Remove duplicate'));
  try { ed.sound?.('delete'); } catch (e) {}
  ed.ui?.toast?.(kill.length > 1 ? `Removed ${kill.length} duplicate copies` : 'Removed the duplicate copy', 'good', 1400);
  return kill.length;
}

// placement watcher (attached the first time the editor asks the selection bar, see `when` below)
const attached = new WeakSet();
function attach(ed) {
  if (!ed?.store?.on || attached.has(ed)) return; attached.add(ed);
  let pending = null;
  ed.store.on('added', (ps) => {
    if (!ed.active || !Array.isArray(ps) || !ps.length || ps.length > 60) return;
    (pending ||= []).push(...ps.map((p) => p.id));
    // only fresh placements (the top undo step adds parts): undo / redo of a delete never hints
    setTimeout(() => { const ids = pending; pending = null; const t = ed.history?.top; if (ids && (t instanceof AddParts || t instanceof Batch)) hintFor(ed, ids); }, 0);
  });
}
let lastHint = null;
function hintFor(ed, ids) {
  const all = ed.store.parts || ed.store.getLevel?.().parts || []; const set = new Set(ids);
  const groups = []; const seen = new Set();
  for (const id of ids) {
    const p = ed.store.get(id); if (!p || seen.has(id)) continue;
    const tw = twinsOf(all, p).filter((o) => !set.has(o.id) || o.id < p.id); // a twin that already existed (or an earlier one of this batch)
    if (!tw.length) continue;
    const g = [p, ...tw]; for (const o of g) seen.add(o.id); groups.push(g);
  }
  if (!groups.length) return;
  const box = ed.ui?.toasts?.el; if (!box) return;
  lastHint?.remove();
  const n = groups.length, label = ed.def?.(groups[0][0].type)?.label || 'part';
  const txt = n > 1 ? `${n} parts were placed exactly on identical copies` : `This ${esc(label)} sits exactly on an identical one`;
  const btn = h('button', { class: 'tb-act', style: { pointerEvents: 'auto', marginLeft: '6px', padding: '3px 10px', borderRadius: '10px', border: '0', font: 'inherit', cursor: 'pointer', background: '#ffd23f', color: '#2a2140' },
    onclick: () => { removeCopies(ed, groups.map((g) => g.filter((p) => ed.store.get(p.id))).filter((g) => g.length > 1), new Set(groups.map((g) => g[g.length - 1].id))); el.remove(); } }, n > 1 ? 'Remove copies' : 'Remove copy');
  const el = h('div', { class: 'tb-toast info tb-dup-hint', style: { pointerEvents: 'auto' }, html: icon('duplicate', 18) + `<span>${txt}</span>` }); el.append(btn);
  box.append(el); lastHint = el;
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 6500);
}

registerSelectionAction({
  id: 'remove_duplicate', icon: 'duplicate', tip: 'Remove duplicate', sub: 'An identical part sits exactly here: delete the extra copy', color: '#e0a21a', order: 95,
  when: (ed, ps) => { attach(ed); if (!ps.length || ps.length > 200) return false; const all = ed.store.parts || []; return ps.some((p) => twinsOf(all, p).length > 0); },
  run: (ed, ps) => { const all = ed.store.parts || []; const groups = duplicateGroups(all).filter((g) => g.some((p) => ps.some((s) => s.id === p.id))); removeCopies(ed, groups, new Set(ps.map((p) => p.id))); },
});
