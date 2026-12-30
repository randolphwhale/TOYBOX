// The Road tool (Terrain, 5): click points, Enter, and there is a road (parts/road.js). Tarmac, an unpaved path or a rainbow road, lying on
// the land or free in the air. The points of a selected road are dragged with the shared path widget; each stretch between two points has a
// purple dot at its side for its own width, and where the width changes the maker says how: tapering off, like a road losing a lane, or at once.
import { PatchParts, xform } from '../History.js';
import { surfaceAt, snapPt, ovColors, pointDrawer, toWorldPt, toLocalPt, uniqueName, groundBelow, uiSec, uiTip, uiSlider, uiChips, uiCards, uiToggle, uiButton } from '../Brushes.js';
import { pathWidgetFor } from './ribbon.js';
import { LEAST, MOST, START, pointOn } from '../../terrain/road.js';

const r3 = (v) => Math.round(v * 1000) / 1000, ID = 'land_road', LIFT = 0.15; // a free road drawn on the ground lies with its body in it and its top just over it
const SVG = (d) => `<svg viewBox="0 0 32 22" width="30" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const LOOKS = [
  { id: 'tarmac', label: 'Tarmac', tip: 'Grey road with painted lines, and kerbs in its bends', glyph: SVG('<path d="M10 3 L4 19 M22 3 L28 19"/><path d="M16 4 V7 M16 10 V13 M16 16 V19"/>'), width: 10 },
  { id: 'path', label: 'Path', tip: 'An unpaved path: trodden earth with wheel ruts and pebbles', glyph: SVG('<path d="M11 3 C8 8 9 12 4 19 M21 3 C22 8 25 13 28 19"/><path d="M14 8 h.1 M18 12 h.1 M13 16 h.1" stroke-width="3.4"/>'), width: 7 },
  { id: 'rainbow', label: 'Rainbow', tip: 'Rainbow road: shining glass whose colours change with where you look from', glyph: SVG('<path d="M3 19 A13 13 0 0 1 29 19 M8 19 A8 8 0 0 1 24 19 M13 19 A3 3 0 0 1 19 19"/>'), width: 10 },
];
const LIES = [{ id: 'carpet', label: 'On the land', tip: 'It follows the land under it, and fits itself again whenever the land changes' }, { id: 'free', label: 'Free in the air', tip: 'It runs through its points, wherever they are' }];
const CHANGES = [{ id: 'taper', label: 'Tapers off', tip: 'The width changes little by little, like a road that loses a lane' }, { id: 'abrupt', label: 'At once', tip: 'The width changes right at this point' }];

const R = { drawer: null, widget: null, key: null, before: null, panelDirty: false };
const selRoad = (ed) => { const s = ed.selectedParts(); return s.length === 1 && s[0].type === ID ? s[0] : null; };
const prefs = (ed) => (ed.prefs.road ||= { look: 'tarmac', lay: 'carpet' });
const setPref = (ed, k, v) => { prefs(ed)[k] = v; ed.savePrefs(); };
const ptsOf = (p) => (Array.isArray(p.props?.pts) && p.props.pts.length > 1 ? p.props.pts : START), nodesOf = (p) => ptsOf(p).map((_, i) => ({ ...(p.props?.nodes?.[i] || {}) }));
const baseW = (p) => +p.props?.width || 10, widthAt = (p, i) => { const w = +p.props?.nodes?.[i]?.w; return Number.isFinite(w) && w > 0 ? w : baseW(p); };
const stretches = (p) => ptsOf(p).length - (p.props?.closed ? 0 : 1);
const laid = (ed, p) => ed.scene3d?.roads?.get(p.id)?.line || null;
// Where its points stand: on the land, for a carpet, wherever that has got to since
function worldPts(ed, p) { const l = p.props?.lay === 'carpet' ? laid(ed, p) : null, all = ptsOf(p); return all.map((q, i) => { const w = toWorldPt(p, q), s = l && l.nodeS.length >= all.length ? l.nodeS[i] : null; if (s === null || s === undefined) return w; const o = pointOn(l, s, 0), c = l.at[o.i]; return c.gone || Math.hypot(o.p[0] - w[0], o.p[2] - w[2]) > 0.5 && c.u[1] > 0.99 ? w : o.p.map(r3); }); }
const onLand = (ed, q) => { for (const up of [4, 40]) { const y = groundBelow(ed, q[0], q[2], q[1] + up); if (y !== null) return [q[0], r3(y), q[2]]; } return q; };

function commit(ed, pts, closed) {
  const L = LOOKS.find((l) => l.id === prefs(ed).look) || LOOKS[0], lay = prefs(ed).lay, up = lay === 'free' ? LIFT : 0; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity;
  for (const [x, y, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); }
  const pos = [r3((x0 + x1) / 2), r3(y0), r3((z0 + z1) / 2)], long = pts.reduce((a, p, i) => a + (i ? Math.hypot(...[0, 1, 2].map((k) => p[k] - pts[i - 1][k])) : 0), 0);
  const part = { type: ID, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def(ID)), look: L.id, lay, width: prefs(ed).width || L.width, closed: !!closed, pts: pts.map((p) => [r3(p[0] - pos[0]), r3(p[1] - pos[1] + (p.end ? 0 : up)), r3(p[2] - pos[2])]) } };
  const added = ed.addParts([part], 'Draw road'); if (added?.length) { ed.setSelection([added[0].id]); ed.sound?.('path'); ed.ui.toast(`${L.label} laid along ${Math.round(long)} m. Drag its points to reshape it`, 'good', 2200); }
}
// The ends of the other roads: a point near one takes its place exactly, and the two become one road
function endNear(ed, q, not = null) { let best = null, far = 1.6; for (const p of ed.store.parts) { if (p.type !== ID || p.id === not || p.props?.closed) continue; const w = worldPts(ed, p); for (const e of [w[0], w.at(-1)]) { const d = Math.hypot(e[0] - q[0], e[2] - q[2]) + Math.abs(e[1] - q[1]) * 0.5; if (d < far) { far = d; best = e; } } } return best; }

// ---------------------------------------------------------------- a selected road
function sync(ed) {
  const p = selRoad(ed); if (!p || R.drawer?.count) { if (R.widget) { R.widget.dispose(); R.widget = null; R.key = null; } return; }
  const pts = worldPts(ed, p), key = JSON.stringify([p.id, pts, p.props.closed, p.props.nodes, p.props.width]); if (R.widget && (R.key === key || R.widget.dragging)) return;
  const widths = pts.map((_, i) => widthAt(p, i));
  if (R.widget && R.id === p.id) R.widget.set(pts, !!p.props.closed, widths); else { R.widget?.dispose(); R.id = p.id;
    R.widget = pathWidgetFor(ed, { kind: 'path', pts, closed: !!p.props.closed, widths, color: ovColors().line, minPts: 2, label: 'Road',
      stretch: (i, at) => { const q = selRoad(ed); if (!q || i >= stretches(q)) return null; const l = !R.widget?.dragging && laid(ed, q); if (l && l.nodeS[i + 1] !== undefined && !(q.props.closed && l.runs !== at.length)) { const o = pointOn(l, (l.nodeS[i] + l.nodeS[i + 1]) / 2, 0); return { c: o.p, r: o.l }; }
        const a = at[i], b = at[(i + 1) % at.length]; if (!a || !b) return null; const x = b[0] - a[0], z = b[2] - a[2], d = Math.hypot(x, z) || 1; return { c: [0, 1, 2].map((k) => (a[k] + b[k]) / 2), r: [z / d, 0, -x / d] }; },
      onChange: (w, closed) => write(ed, w, closed, false), onCommit: (w, closed, label) => (R.widthDrag ? finish(ed, 'Width of a stretch') : write(ed, w, closed, true, label)), onWidth: (i, w) => { R.widthDrag = true; setNode(ed, i, { w: r3(Math.max(LEAST, Math.min(MOST, w))) }, null); }, onSelect: () => { R.panelDirty = true; ed.ui.schedulePanel?.(); } }); }
  R.key = key;
}
const begin = (p) => { R.before ||= { id: p.id, patch: xform(p) }; };
function finish(ed, label) { R.widthDrag = false; const p = R.before && ed.store.get(R.before.id); if (p) ed.history.push(new PatchParts([R.before], [{ id: p.id, patch: xform(p) }], label), false); R.before = null; R.panelDirty = true; ed.ui.schedulePanel?.(); }
const same = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 2e-3;
// What belongs to each point and to the stretch after it stays with it when points come, go or turn round
export function follow(was, now, nodes, closed) {
  const n = was.length, m = now.length; if (n === m) { if (n > 2 && same(was[0], now[m - 1]) && same(was[n - 1], now[0])) return now.map((_, i) => { const at = nodes[n - 1 - i], run = nodes[closed ? (2 * n - 2 - i) % n : n - 2 - i] || {}, o = {}; for (const k of ['change', 'taper', 'bank']) if (at[k] !== undefined) o[k] = k === 'bank' ? -at[k] : at[k]; for (const k of ['w', 'spin']) if (run[k] !== undefined) o[k] = run[k]; return o; }); return nodes; }
  if (m === n + 1) { let j = 0; while (j < n && same(was[j], now[j])) j++; const b = nodes[Math.max(0, j - 1)] || {}; nodes.splice(j, 0, b.w !== undefined ? { w: b.w } : {}); return nodes; }
  if (m === n - 1) { let j = 0; while (j < m && same(was[j], now[j])) j++; nodes.splice(j, 1); return nodes; }
  return now.map((_, i) => nodes[i] || {});
}
function write(ed, w, closed, done, label = 'Edit road') {
  const p = selRoad(ed); if (!p) return; begin(p); const was = R.shown?.id === p.id && R.shown.pts.length === ptsOf(p).length ? R.shown.pts : worldPts(ed, p), carpet = p.props.lay === 'carpet';
  const pts = w.map((q, i) => { const moved = !was.some((o) => same(o, q)); if (!moved) return q; const end = !closed && (i === 0 || i === w.length - 1) && done ? endNear(ed, q, p.id) : null; return end || (carpet ? onLand(ed, q) : q); }), nodes = follow(was, w, nodesOf(p), closed);
  R.shown = { id: p.id, pts: w.map((q) => [...q]) }; ed.store.patchParts([{ id: p.id, patch: { props: { pts: pts.map((q) => toLocalPt(p, q).map(r3)), closed: !!closed && w.length > 2, nodes } } }]); if (done) { R.shown = null; finish(ed, label); }
}
function setNode(ed, i, patch, label) {
  const p = selRoad(ed); if (!p) return; const nodes = nodesOf(p); if (!nodes[i]) return; for (const [k, v] of Object.entries(patch)) if (v === undefined) delete nodes[i][k]; else nodes[i][k] = v;
  if (label) ed.editSelected((q) => ({ props: { ...q.props, nodes } }), label); else { begin(p); ed.store.patchParts([{ id: p.id, patch: { props: { nodes } } }]); }
}
// A carpet becomes a road of its own, right where it lies: enough points to keep every rise and dip, high enough that no land shows through it
export function freed(p, line) {
  const local = (q) => toLocalPt(p, q).map(r3), all = ptsOf(p), pts = [], nodes = [], old = nodesOf(p), high = (s) => { const o = pointOn(line, s, 0); return line.at[o.i].gone ? null : [o.p[0], o.p[1] + LIFT, o.p[2]]; };
  const pick = (a, b, out) => { const A = high(a), B = high(b), m = (a + b) / 2, M = high(m); if (!A || !B || !M || b - a < 3) return; let off = 0; for (let s = a; s < b; s += 0.8) { const q = high(s), t = (s - a) / (b - a); if (q) off = Math.max(off, Math.abs(q[1] - (A[1] + (B[1] - A[1]) * t)), Math.hypot(q[0] - A[0] - (B[0] - A[0]) * t, q[2] - A[2] - (B[2] - A[2]) * t) - 1); } if (off < 0.12) return; pick(a, m, out); out.push(m); pick(m, b, out); };
  all.forEach((q, i) => { const s = line.nodeS[i], e = line.nodeS[i + 1]; pts.push(local(high(s) || toWorldPt(p, q))); nodes.push(old[i]); if (e === undefined || !p.props.closed && i === all.length - 1) return; const more = []; pick(s, e, more); for (const m of more) { pts.push(local(high(m))); nodes.push(old[i].w !== undefined ? { w: old[i].w } : {}); } });
  return { lay: 'free', pts, nodes };
}
function setLay(ed, p, lay) { if ((p.props.lay || 'free') === lay) return; const l = laid(ed, p); if (lay === 'free' && l?.carpet && l.nodeS.length >= ptsOf(p).length) { const f = freed(p, l); ed.editSelected((q) => ({ props: { ...q.props, ...f } }), 'Free the road from the land'); } else ed.editSelected((q) => ({ props: { ...q.props, lay } }), lay === 'free' ? 'Free road' : 'Lay the road on the land'); }
// A vertical loop after a point, as high as the road is wide
function loopAt(ed, i) {
  const p = selRoad(ed); if (!p) return; const pts = ptsOf(p).map((q) => [...q]), n = pts.length, a = pts[i], b = pts[Math.min(n - 1, i + 1)], z = pts[Math.max(0, i - 1)]; let x = b[0] - z[0], d = b[2] - z[2]; const l = Math.hypot(x, d) || 1; x /= l; d /= l;
  const wide = widthAt(p, i), rad = Math.max(7, wide * 0.95), aside = wide + 1.5, k = 11, run = rad * 0.9, more = []; for (let s = 0; s <= k; s++) { const t = (s + 0.5) / (k + 1), g = t * Math.PI * 2, f = run + Math.sin(g) * rad, o = (t - 0.5) * aside; more.push([r3(a[0] + x * f + d * o), r3(a[1] + (1 - Math.cos(g)) * rad), r3(a[2] + d * f - x * o)]); }
  for (let j = i + 1; j < n; j++) { pts[j][0] = r3(pts[j][0] + x * run * 2); pts[j][2] = r3(pts[j][2] + d * run * 2); } pts.splice(i + 1, 0, ...more); const nodes = nodesOf(p), w = nodes[i].w; nodes.splice(i + 1, 0, ...more.map(() => (w !== undefined ? { w } : {})));
  ed.editSelected((q) => ({ props: { ...q.props, pts, nodes } }), 'Loop');
}
// Once right round along a stretch, which grows long enough for that to be a gentle turn
function corkscrew(ed, i, way) {
  const p = selRoad(ed); if (!p) return; const pts = ptsOf(p).map((q) => [...q]), nodes = nodesOf(p), a = pts[i], b = pts[i + 1]; if (way) nodes[i].spin = way; else delete nodes[i].spin;
  if (way && b && !p.props.closed) { const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, more = widthAt(p, i) * 5 - d; if (more > 0) for (let j = i + 1; j < pts.length; j++) { pts[j][0] = r3(pts[j][0] + (b[0] - a[0]) / d * more); pts[j][2] = r3(pts[j][2] + (b[2] - a[2]) / d * more); } }
  ed.editSelected((q) => ({ props: { ...q.props, pts, nodes } }), 'Corkscrew');
}
function useAsTrack(ed, p) {
  const l = laid(ed, p), w = l ? Array.from({ length: Math.max(3, Math.ceil(l.long / 5)) + 1 }, (_, i) => pointOn(l, l.long * i / Math.max(3, Math.ceil(l.long / 5)), 0).p) : worldPts(ed, p), pts = (p.props.closed && l ? w.slice(0, -1) : w), o = pts[0], name = uniqueName(ed, 'Road track'), loc = pts.map((q) => q.map((v, k) => r3(v - o[k] + (k === 1 ? 0.05 : 0))));
  const added = ed.addParts([{ type: 'path_track', pos: o.map(r3), rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def('path_track')), name, shape: 'custom', closed: !!p.props.closed, curve: 'smooth', show: 'none', riders: 0, $path: { pts: loc, closed: !!p.props.closed, curve: 'smooth' } } }], 'Use road as a track'); if (added?.length) ed.ui.toast(`Track "${name}" follows the road: give parts a motion that rides it`, 'good', 2400);
}

export const roadMode = {
  id: 'road', label: 'Road', key: '5', icon: 'pathBrush', tip: 'Tarmac, paths and rainbow roads: over the land or through the air',
  hint(ed) {
    const k = (s) => `<kbd>${s}</kbd>`, S = '<span class="sep">•</span>', L = LOOKS.find((l) => l.id === prefs(ed).look)?.label;
    if (R.drawer?.count) return `<b>${L}</b>: click more points ${S} ${k('Enter')} or double-click to finish ${S} click the first point to close it ${S} ${k('Backspace')} undo point ${S} ${k('Esc')} cancel`;
    if (selRoad(ed) && R.widget) return `Drag a point ${S} ${k('Shift')}+drag height ${S} click the line to add a point ${S} purple dots: width of a stretch ${S} ${k('Del')} remove ${S} ${k('Esc')} then click for a new road`;
    return `Click points to lay a <b>${L}</b>`;
  },
  activate(ed) { R.drawer = pointDrawer(ed, { closed: false, allowClose: true, minPts: 2, color: ovColors().line, pointAt: (e) => { const s = surfaceAt(ed); if (!s) return null; const q = snapPt(ed, s.point.map((v) => +v.toFixed(3)), e), end = endNear(ed, q); return end ? Object.assign([...end], { end: true }) : q; } }); },
  deactivate() { R.drawer?.dispose(); R.drawer = null; R.widget?.dispose(); R.widget = null; R.key = null; R.before = null; },
  hover(ed) { sync(ed); if (R.widget && !R.drawer.count && R.widget.hover()) return; R.drawer.hover(); },
  down(e, ed) { sync(ed); R.inW = !!(R.widget && !R.drawer.count && R.widget.down(e)); if (R.inW || R.drawer.count || e.shiftKey) return; const hit = ed.hitPart(), p = hit && ed.store.get(hit.id); if (p?.type === ID && p.id !== selRoad(ed)?.id && !endNear(ed, surfaceAt(ed)?.point || [1e9, 0, 0])) { ed.setSelection([p.id]); sync(ed); R.took = true; } },
  move(e) { if (R.inW) R.widget?.move(e); },
  up(e, ed) {
    if (R.took) { R.took = false; return; } if (R.inW) { R.inW = false; R.widget?.up(e); if (R.before) finish(ed, 'Edit road'); return; }
    if (!R.drawer.count && selRoad(ed)) ed.clearSelection(); const r = R.drawer.click(e); if (r === 'finished' || r === 'closed') { const pts = R.drawer.pts.slice(); R.drawer.reset(); commit(ed, pts, r === 'closed'); } ed.ui.refreshStatus();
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
    const p = selRoad(ed), pr = p?.props || {}, edit = (patch, label) => ed.editSelected((q) => ({ props: { ...q.props, ...patch } }), label);
    const kids = [uiSec('Look', uiCards(LOOKS, p ? pr.look || 'tarmac' : prefs(ed).look, (id) => { pickLook(ed, id); rerender(); }, 'tbt-profiles')),
      uiSec(p ? 'This road' : 'New road',
        uiChips(LIES, p ? pr.lay || 'free' : prefs(ed).lay, (id) => { setPref(ed, 'lay', id); if (p) setLay(ed, p, id); rerender(); }, { label: 'Lies' }),
        uiSlider('Width', p ? baseW(p) : prefs(ed).width || LOOKS.find((l) => l.id === prefs(ed).look).width, { soft: [2, 24], hard: [LEAST, MOST], step: 0.5, unit: 'm', tip: 'Every stretch without a width of its own', onCommit: (v) => { if (p) edit({ width: v }, 'Road width'); else setPref(ed, 'width', v); } }),
        p ? uiToggle('Comes round to its start', !!pr.closed, (on) => edit({ closed: on }, on ? 'Close road' : 'Open road'), 'Join the last point to the first') : null,
        p && pr.lay !== 'carpet' ? uiSlider('Lean into bends', +pr.autoBank || 0, { soft: [0, 100], hard: [0, 100], step: 5, unit: '%', onCommit: (v) => edit({ autoBank: v }, 'Lean into bends') }) : null,
        p && pr.lay !== 'carpet' ? uiToggle('Barriers', !!pr.rails, (on) => edit({ rails: on }, 'Barriers'), 'Along both sides; junctions stay open') : null,
        p && pr.lay !== 'carpet' ? uiToggle('Pillars', !!pr.pillars, (on) => edit({ pillars: on }, 'Pillars'), 'Down to the land below') : null,
        p ? uiButton('Use as a track', () => useAsTrack(ed, p), { iconName: 'link', tip: 'Add a named Path Track along its middle: coins, enemies and platforms can ride the road' }) : null)];
    const i = R.widget?.sel ?? -1; if (p && i >= 0 && ptsOf(p)[i]) {
      const nd = nodesOf(p)[i], n = ptsOf(p).length, runs = stretches(p), before = pr.closed ? widthAt(p, (i + n - 1) % n) : i ? widthAt(p, i - 1) : null, after = i < runs ? widthAt(p, i) : null;
      if (after !== null) kids.push(uiSec(`From point ${i + 1} to point ${(i + 1) % n + 1}`,
        uiSlider('Width', after, { soft: [2, 24], hard: [LEAST, MOST], step: 0.5, unit: 'm', tip: 'The width of this stretch alone', onCommit: (v) => setNode(ed, i, { w: v }, 'Width of a stretch') }), nd.w !== undefined ? uiButton('As wide as the rest', () => setNode(ed, i, { w: undefined }, 'Width of a stretch'), {}) : null,
        pr.lay !== 'carpet' ? uiChips([{ id: '0', label: 'None' }, { id: '1', label: 'Left' }, { id: '-1', label: 'Right' }], String(nd.spin || 0), (id) => corkscrew(ed, i, +id), { label: 'Corkscrew' }) : null));
      const changes = before !== null && after !== null && Math.abs(before - after) > 0.01, point = [];
      if (changes) { point.push(uiChips(CHANGES, nd.change || 'taper', (id) => setNode(ed, i, { change: id }, 'How the width changes'), { label: `${before} m to ${after} m` })); if (nd.change !== 'abrupt') point.push(uiSlider('Over', +nd.taper || Math.max(8, Math.abs(before - after) * 2), { soft: [2, 40], hard: [1, 200], step: 1, unit: 'm', tip: 'How long the change takes', onCommit: (v) => setNode(ed, i, { taper: v }, 'Length of the taper') })); }
      if (pr.lay !== 'carpet') { point.push(uiSlider('Lean', +nd.bank || 0, { soft: [-60, 60], hard: [-90, 90], step: 1, unit: '°', tip: 'Tilt the road at this point', onCommit: (v) => setNode(ed, i, { bank: v || undefined }, 'Lean') }), uiButton('Loop here', () => loopAt(ed, i), { iconName: 'restart', tip: 'A vertical loop after this point' })); }
      if (point.length) kids.push(uiSec(`Point ${i + 1}`, ...point));
    }
    kids.push(uiTip(p ? 'Click a point to set the width of the stretch after it, and how the road gets there. Purple dots do the same by dragging.' : 'Click points and press <kbd>Enter</kbd>. Click the first point to close the road. Start or stop at another road\'s end to carry it on; cross a road and they become a junction.')); return kids;
  },
};
function pickLook(ed, id) { setPref(ed, 'look', id); const p = selRoad(ed); if (p) ed.editSelected((q) => ({ props: { ...q.props, look: id } }), 'Look of the road'); }
