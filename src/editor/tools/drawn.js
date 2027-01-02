// Drawing a line, for every piece that is one: roads (tools/road.js), fences, whatever comes. Click points, Enter, and there it is. On the
// land the points keep to the land, planetoids too, all the way round. A selected one shows its points: drag them, click the line for a
// new one, double-click one for a sharp corner.
//
//   export const fenceMode = drawnMode({
//     id: 'fence', type: 'fence_line', label: 'Fence', icon, tip, key,         type: the piece it makes. It takes pts, closed, lay and nodes (terrain/laid.js)
//     looks: [{ id, label, glyph, tip, width? }], look: 'look',                cards at the top of the panel, and the prop that they set
//     lay: 'carpet',                                                           how a new one lies at first
//     lift: 0,                                                                 metres that a free one, drawn on the ground, lies over it
//     sharp: true,                                                             points can be sharp corners
//     fresh(prefs, look) -> props,                                             more props for a new one
//     panel(ed, api, rerender) -> [sections],                                  the piece's own settings, under the shared ones
//     width: { of(part, i), min, max },                                        a purple dot beside each stretch for a width of its own
//     tip2, done(label, metres) -> toast,                                      words
//   })
//   api: { part, props, sel, edit(props, label), node(i), setNode(i, patch, label), pts, nodes, stretches, laid, prefs, setPref(k, v) }
import * as THREE from 'three';
import { PatchParts, xform } from '../History.js';
import { surfaceAt, snapPt, ovColors, pointDrawer, toWorldPt, toLocalPt, uiSec, uiTip, uiChips, uiCards, uiToggle, uiButton } from '../Brushes.js';
import { pathWidgetFor } from './ribbon.js';
import { START, pointOn } from '../../terrain/road.js';
import { planetsOf } from '../../terrain/roads.js';

export const r3 = (v) => Math.round(v * 1000) / 1000;
export const LIES = [{ id: 'carpet', label: 'On the land', tip: 'It follows the land under it, and fits itself again whenever the land changes' }, { id: 'free', label: 'Free in the air', tip: 'It runs through its points, wherever they are' }];
export const ptsOf = (p) => (Array.isArray(p.props?.pts) && p.props.pts.length > 1 ? p.props.pts : START), nodesOf = (p) => ptsOf(p).map((_, i) => ({ ...(p.props?.nodes?.[i] || {}) })), stretchesOf = (p) => ptsOf(p).length - (p.props?.closed ? 0 : 1);
// What the level made of it: a road's line (terrain/road.js), or another carpet's places (terrain/laid.js)
export const laidOf = (ed, p) => { const r = ed.scene3d?.roads?.get(p.id); return r?.line || r?.laid || null; };
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const seatOf = (l, all, i) => { if (l.fine) { const q = l.fine.find((f) => f.node === i); return q && !q.gone ? q : null; } if (l.nodeS.length < all.length) return null; const o = pointOn(l, l.nodeS[i], 0), c = l.at[o.i]; return c.gone ? null : { p: o.p, u: c.u }; };
// Where its points stand: on the land, for a carpet, wherever that has got to since
export function worldPts(ed, p) { const l = p.props?.lay === 'carpet' ? laidOf(ed, p) : null, all = ptsOf(p); return all.map((q, i) => { const w = toWorldPt(p, q), s = l && seatOf(l, all, i); if (!s) return w; const d = minus(s.p, w), up = dot(d, s.u); return Math.hypot(...minus(d, s.u.map((v) => v * up))) > 0.5 ? w : s.p.map(r3); }); }
// ---- the land under a place, whichever way up is there
let planets = null, asked = null; const upAt = (ed, q) => { const sig = ed.store.parts.length + ':' + ed.scene3d.roadSig?.length + ':' + ed.history?.undoStack?.length; if (asked !== sig) { asked = sig; planets = planetsOf(ed.store.parts, (p) => ed.def(p.type)); } return planets ? planets(q) : [0, 1, 0]; };
const ray = new THREE.Raycaster(), v = new THREE.Vector3(), w3 = new THREE.Vector3();
export function onLand(ed, q, not = null) { const u = upAt(ed, q), objs = ed.surfacePickables(not ? new Set([not]) : null); ed.scene3d.partsGroup.updateMatrixWorld();
  for (const up of [4, 40]) { ray.set(v.set(q[0] + u[0] * up, q[1] + u[1] * up, q[2] + u[2] * up), w3.set(-u[0], -u[1], -u[2])); ray.far = up + 60; const h = ray.intersectObjects(ed.scene3d.cullForRay ? ed.scene3d.cullForRay(ray.ray, objs) : objs, true).find((o) => o.face); if (h) return h.point.toArray().map(r3); } return q; }
function underMouse(ed, e, not = null) { const s = surfaceAt(ed, not ? { exclude: new Set([not]) } : {}); if (!s) return null; if (upAt(ed, s.point)[1] < 0.98) return s.point.map(r3); const q = snapPt(ed, s.point.map(r3), e); return s.id && (q[0] !== s.point[0] || q[2] !== s.point[2]) ? onLand(ed, q, not) : q; } // (the grid is a flat one: a planetoid has none)

const same = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 2e-3;
// What belongs to each point and to the stretch after it stays with it when points come, go or turn round
export function follow(was, now, nodes, closed) {
  const n = was.length, m = now.length; if (n === m) { if (n > 2 && same(was[0], now[m - 1]) && same(was[n - 1], now[0])) return now.map((_, i) => { const at = nodes[n - 1 - i], run = nodes[closed ? (2 * n - 2 - i) % n : n - 2 - i] || {}, o = {}; for (const k of ['change', 'taper', 'bank', 'sharp']) if (at[k] !== undefined) o[k] = k === 'bank' ? -at[k] : at[k]; for (const k of ['w', 'spin']) if (run[k] !== undefined) o[k] = run[k]; return o; }); return nodes; }
  if (m === n + 1) { let j = 0; while (j < n && same(was[j], now[j])) j++; const b = nodes[Math.max(0, j - 1)] || {}; nodes.splice(j, 0, b.w !== undefined ? { w: b.w } : {}); return nodes; }
  if (m === n - 1) { let j = 0; while (j < m && same(was[j], now[j])) j++; nodes.splice(j, 1); return nodes; }
  return now.map((_, i) => nodes[i] || {});
}

export function drawnMode(o) {
  const R = { drawer: null, widget: null, key: null, id: null, before: null, shown: null, panelDirty: false }, looks = o.looks || [], lookKey = o.look || 'look';
  const sel = (ed) => { const s = ed.selectedParts(); return s.length === 1 && s[0].type === o.type ? s[0] : null; };
  const prefs = (ed) => (ed.prefs[o.id] ||= { [lookKey]: looks[0]?.id, lay: o.lay || 'carpet' }), setPref = (ed, k, x) => { prefs(ed)[k] = x; ed.savePrefs(); }, lookNow = (ed) => looks.find((l) => l.id === prefs(ed)[lookKey]) || looks[0];
  const redo = (ed) => { R.panelDirty = true; ed.ui.schedulePanel?.(); };
  // The ends of the others like it: a point near one takes its place exactly, and the two go on into each other
  function endNear(ed, q, not = null) { let best = null, far = 1.6; for (const p of ed.store.parts) { if (p.type !== o.type || p.id === not || p.props?.closed) continue; const all = worldPts(ed, p); for (const e of [all[0], all.at(-1)]) { const d = Math.hypot(...minus(e, q)); if (d < far) { far = d; best = e; } } } return best; }
  function commit(ed, pts, closed) {
    const L = lookNow(ed), lay = prefs(ed).lay, up = lay === 'free' ? o.lift || 0 : 0, lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]))), pos = [r3((lo[0] + hi[0]) / 2), r3(lo[1]), r3((lo[2] + hi[2]) / 2)], long = pts.reduce((a, p, i) => a + (i ? Math.hypot(...minus(p, pts[i - 1])) : 0), 0);
    const part = { type: o.type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def(o.type)), ...(L ? { [lookKey]: L.id } : {}), lay, ...(o.fresh?.(prefs(ed), L) || {}), closed: !!closed, pts: pts.map((p) => [r3(p[0] - pos[0]), r3(p[1] - pos[1] + (p.end ? 0 : up)), r3(p[2] - pos[2])]) } };
    const added = ed.addParts([part], 'Draw ' + o.label.toLowerCase()); if (added?.length) { ed.setSelection([added[0].id]); ed.sound?.('path'); ed.ui.toast(o.done?.(L?.label || o.label, Math.round(long)) || `${o.label} along ${Math.round(long)} m. Drag its points to reshape it`, 'good', 2200); }
  }
  // ---- a selected one
  function sync(ed) {
    const p = sel(ed); if (!p || R.drawer?.count) { if (R.widget) { R.widget.dispose(); R.widget = null; R.key = null; } return; } if (R.widget?.dragging) return;
    const l = laidOf(ed, p), pts = worldPts(ed, p), key = JSON.stringify([p.id, pts, p.props.closed, p.props.nodes, p.props.width, p.props.lay]) + (l ? (l.id_ ||= ++laidCount) : ''); if (R.widget && R.key === key) return;
    const widths = o.width ? pts.map((_, i) => o.width.of(p, i)) : null, sharp = nodesOf(p).flatMap((n, i) => (n.sharp ? [i] : [])), lay = p.props.lay || 'free';
    if (R.widget && R.id === p.id && R.lay === lay) R.widget.set(pts, !!p.props.closed, widths, sharp); else { R.widget?.dispose(); R.id = p.id; R.lay = lay;
      R.widget = pathWidgetFor(ed, { kind: 'path', pts, closed: !!p.props.closed, widths, sharp: o.sharp ? sharp : null, color: ovColors().line, minPts: 2, label: o.label, pointAt: lay === 'carpet' ? (e) => underMouse(ed, e, p.id) : null, exclude: new Set([p.id]),
        stretch: o.width ? (i, at) => { const q = sel(ed); if (!q || i >= stretchesOf(q)) return null; const l = !R.widget?.dragging && laidOf(ed, q); if (l?.nodeS && l.nodeS[i + 1] !== undefined && !(q.props.closed && l.runs !== at.length)) { const c = pointOn(l, (l.nodeS[i] + l.nodeS[i + 1]) / 2, 0); return { c: c.p, r: c.l }; }
          const a = at[i], b = at[(i + 1) % at.length]; if (!a || !b) return null; const x = b[0] - a[0], z = b[2] - a[2], d = Math.hypot(x, z) || 1; return { c: [0, 1, 2].map((k) => (a[k] + b[k]) / 2), r: [z / d, 0, -x / d] }; } : null,
        onChange: (w, closed, sharp) => write(ed, w, closed, sharp, false), onCommit: (w, closed, label, sharp) => (R.widthDrag ? finish(ed, 'Width of a stretch') : write(ed, w, closed, sharp, true, label)), onWidth: (i, w) => { R.widthDrag = true; setNode(ed, i, { w: r3(Math.max(o.width.min, Math.min(o.width.max, w))) }, null); }, onSelect: () => redo(ed) }); }
    R.key = key;
  }
  const begin = (p) => { R.before ||= { id: p.id, patch: xform(p) }; };
  function finish(ed, label) { R.widthDrag = false; const p = R.before && ed.store.get(R.before.id); if (p) ed.history.push(new PatchParts([R.before], [{ id: p.id, patch: xform(p) }], label), false); R.before = null; redo(ed); }
  function write(ed, w, closed, sharp, done, label = 'Edit ' + o.label.toLowerCase()) {
    const p = sel(ed); if (!p) return; begin(p); const was = R.shown?.id === p.id && R.shown.pts.length === ptsOf(p).length ? R.shown.pts : worldPts(ed, p), carpet = p.props.lay === 'carpet';
    const pts = w.map((q, i) => { if (was.some((x) => same(x, q))) return q; const end = !closed && (i === 0 || i === w.length - 1) && done ? endNear(ed, q, p.id) : null; return end || (carpet && done ? onLand(ed, q, p.id) : q); }), nodes = follow(was, w, nodesOf(p), closed); if (sharp && o.sharp) nodes.forEach((n, i) => { if (sharp.includes(i)) n.sharp = true; else delete n.sharp; });
    R.shown = { id: p.id, pts: w.map((q) => [...q]) }; ed.store.patchParts([{ id: p.id, patch: { props: { pts: pts.map((q) => toLocalPt(p, q).map(r3)), closed: !!closed && w.length > 2, nodes } } }]); if (done) { R.shown = null; finish(ed, label); }
  }
  function setNode(ed, i, patch, label) {
    const p = sel(ed); if (!p) return; const nodes = nodesOf(p); if (!nodes[i]) return; for (const [k, x] of Object.entries(patch)) if (x === undefined) delete nodes[i][k]; else nodes[i][k] = x;
    if (label) ed.editSelected((q) => ({ props: { ...q.props, nodes } }), label); else { begin(p); ed.store.patchParts([{ id: p.id, patch: { props: { nodes } } }]); }
  }
  const apiOf = (ed) => { const p = sel(ed); return { part: p, props: p?.props || {}, sel: R.widget?.sel ?? -1, pts: p ? ptsOf(p) : [], nodes: p ? nodesOf(p) : [], stretches: p ? stretchesOf(p) : 0, laid: p ? laidOf(ed, p) : null, prefs: prefs(ed), setPref: (k, x) => setPref(ed, k, x), node: (i) => (p ? nodesOf(p)[i] : null), setNode: (i, patch, label) => setNode(ed, i, patch, label), edit: (patch, label) => ed.editSelected((q) => ({ props: { ...q.props, ...patch } }), label) }; };
  // On the land or free: a carpet that is set free stays right where it lies, with enough points to keep every rise and dip
  function setLay(ed, p, lay) { if ((p.props.lay || 'free') === lay) return; const l = laidOf(ed, p), f = lay === 'free' && l && (o.freed ? o.freed(p, l) : l.fine ? freeLine(p, l) : null); ed.editSelected((q) => ({ props: { ...q.props, ...(f || {}), lay } }), lay === 'free' ? `Free the ${o.label.toLowerCase()} from the land` : `Lay the ${o.label.toLowerCase()} on the land`); }
  const start = (ed) => pointDrawer(ed, { closed: false, allowClose: true, minPts: 2, color: ovColors().line, pointAt: (e) => { const q = underMouse(ed, e); if (!q) return null; const end = endNear(ed, q); return end ? Object.assign([...end], { end: true }) : q; } });
  return {
    id: o.id, label: o.label, key: o.key, icon: o.icon || 'pathBrush', tip: o.tip,
    hint(ed) {
      const k = (s) => `<kbd>${s}</kbd>`, S = '<span class="sep">•</span>', L = lookNow(ed)?.label || o.label;
      if (R.drawer?.count) return `<b>${L}</b>: click more points ${S} ${k('Enter')} or double-click to finish ${S} click the first point to close it ${S} ${k('Backspace')} undo point ${S} ${k('Esc')} cancel`;
      if (sel(ed) && R.widget) return `Drag a point ${S} ${k('Shift')}+drag height ${S} click the line to add a point${o.sharp ? ` ${S} double-click a point: sharp corner` : ''}${o.width ? ` ${S} purple dots: width of a stretch` : ''} ${S} ${k('Del')} remove ${S} click beside it for a new one`;
      return `Click points to draw: <b>${L}</b>`;
    },
    activate(ed) { R.drawer = start(ed); },
    deactivate() { R.drawer?.dispose(); R.drawer = null; R.widget?.dispose(); R.widget = null; R.key = null; R.before = null; },
    hover(ed) { sync(ed); if (R.widget && !R.drawer.count && R.widget.hover()) return; R.drawer.hover(); },
    down(e, ed) { sync(ed); R.inW = !!(R.widget && !R.drawer.count && R.widget.down(e)); if (R.inW || R.drawer.count || e.shiftKey) return; const hit = ed.hitPart(), p = hit && ed.store.get(hit.id); if (p?.type === o.type && p.id !== sel(ed)?.id && !endNear(ed, surfaceAt(ed)?.point || [1e9, 0, 0])) { ed.setSelection([p.id]); sync(ed); R.took = true; } },
    move(e) { if (R.inW) R.widget?.move(e); },
    up(e, ed) {
      if (R.took) { R.took = false; return; } if (R.inW) { R.inW = false; R.widget?.up(e); if (R.before) finish(ed, 'Edit ' + o.label.toLowerCase()); return; }
      if (!R.drawer.count && sel(ed)) ed.clearSelection(); const r = R.drawer.click(e); if (r === 'finished' || r === 'closed') { const pts = R.drawer.pts.slice(); R.drawer.reset(); commit(ed, pts, r === 'closed'); } ed.ui.refreshStatus();
    },
    key(e, ed) {
      const c = e.code; if (R.drawer?.count) {
        if (c === 'Enter' || c === 'NumpadEnter') { if (R.drawer.canFinish()) { const pts = R.drawer.pts.slice(); R.drawer.reset(); commit(ed, pts, false); } else ed.ui.toast('Click at least 2 points', 'info', 1200); return true; }
        if (c === 'Backspace' || c === 'Delete') { R.drawer.undo(); ed.ui.refreshStatus(); return true; } if (c === 'Escape') { R.drawer.reset(); ed.ui.refreshStatus(); return true; } }
      return !!R.widget?.key(e);
    },
    update(dt, ed) { if (!R.widget?.dragging) sync(ed); R.widget?.tick?.(); },
    get panelDirty() { const d = R.panelDirty; R.panelDirty = false; return d; },
    panel(ed, rerender) {
      const p = sel(ed), a = apiOf(ed), name = o.label.toLowerCase(), more = o.panel?.(ed, a, rerender) || {};
      return [looks.length ? uiSec('Look', uiCards(looks, p ? p.props[lookKey] || looks[0].id : prefs(ed)[lookKey], (id) => { setPref(ed, lookKey, id); if (p) a.edit({ [lookKey]: id }, `Look of the ${name}`); rerender(); }, 'tbt-profiles')) : null,
        uiSec(p ? `This ${name}` : `New ${name}`, uiChips(LIES, p ? p.props.lay || 'free' : prefs(ed).lay, (id) => { setPref(ed, 'lay', id); if (p) setLay(ed, p, id); rerender(); }, { label: 'Lies' }), ...(more.top || []),
          p ? uiToggle('Comes round to its start', !!p.props.closed, (on) => a.edit({ closed: on }, on ? `Close ${name}` : `Open ${name}`), 'Join the last point to the first') : null, ...(more.main || [])),
        ...(more.sections || []), p && o.sharp && a.sel >= 0 && a.pts[a.sel] ? uiSec(`Corner at point ${a.sel + 1}`, uiChips([{ id: 'round', label: 'Round' }, { id: 'sharp', label: 'Sharp' }], a.nodes[a.sel].sharp ? 'sharp' : 'round', (id) => a.setNode(a.sel, { sharp: id === 'sharp' || undefined }, 'Corner'), { label: 'Corner' })) : null,
        uiTip(p ? more.tip || 'Click a point to change its corner.' : `Click points and press <kbd>Enter</kbd>. Click the first point to close it. Start or stop at another one's end to carry it on.${more.tipNew ? ' ' + more.tipNew : ''}`)].filter(Boolean);
    },
  };
}
let laidCount = 0;
// Another carpet (terrain/laid.js) set free: the fewest points that keep to where it lay
function freeLine(p, l) {
  const Q = l.fine, all = ptsOf(p), old = nodesOf(p), pts = [], nodes = [], local = (q) => toLocalPt(p, q).map(r3), ids = Q.flatMap((q, i) => (q.node !== undefined ? [i] : [])); if (l.closed && ids.length > 1) ids.pop();
  const pick = (a, b, out) => { if (b - a < 6) return; let off = 0, at = 0; for (let i = a + 1; i < b; i++) { if (Q[i].gone) return; const t = (Q[i].s - Q[a].s) / Math.max(1e-6, Q[b].s - Q[a].s), d = Math.hypot(...[0, 1, 2].map((k) => Q[i].p[k] - Q[a].p[k] - (Q[b].p[k] - Q[a].p[k]) * t)); if (d > off) { off = d; at = i; } } if (off < 0.15) return; at = Math.max(a + 3, Math.min(b - 3, at)); pick(a, at, out); out.push(at); pick(at, b, out); };
  ids.forEach((i, n) => { pts.push(Q[i].gone ? all[Q[i].node] : local(Q[i].p)); nodes.push(old[Q[i].node] || {}); const e = ids[n + 1] ?? (l.closed ? Q.length - 1 : null); if (e === null) return; const more = []; pick(i, e, more); for (const m of more) { pts.push(local(Q[m].p)); nodes.push({}); } }); return { pts, nodes };
}
