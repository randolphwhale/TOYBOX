// V2-06 Terrain tools: Ribbon (terrain sub-mode 3, editor_ux 5.5). A cross-section swept along a path: roads, bridges, walls,
// fences, half-pipes, tubes, slides, trenches and kart tracks.
// Flow (2 + n): T 3, pick a profile card (Road default; keys 1-9 while Ribbon is on), click the points, Enter (or double-click
// the last point; click the first point to close a loop). The selected ribbon shows its nodes in the shared path widget: drag
// a node, Shift+drag for height, click the curve to insert, Del removes, purple side dots set the width at that node. The
// picked node's bank / roll / width are in the panel, with Loop and Corkscrew stamps. "Use as a track" puts a named
// path_track on the centre line so coins, enemies and platforms can ride the road.
// Writes terrain_ribbon props.pts (local [[x,y,z]]), closed, nodes [{w, bank, roll}], preset 'custom' (CONTRACTS3 section 6).
// The path widget is V2-04's src/editor/tools/pathWidget.js when it exists (pathWidgetFor below picks it up), else the
// nodeEditor in Brushes.js with the same gestures (editor_ux 4.3).
import { RIBBON_PROFILES } from '../../terrain/index.js';
import { PatchParts, xform } from '../History.js';
import {
  surfaceAt, snapPt, ovColors, pointDrawer, nodeEditor, toWorldPt, toLocalPt, uniqueName,
  ovGroup, ovClear, ovDispose, ovDot, worldPx, nearestScreen, rayAxisT,
  uiSec, uiTip, uiSlider, uiChips, uiCards, uiToggle, uiButton,
} from '../Brushes.js';

// ---------------------------------------------------------------- shared path widget adapter
// V2-04's PathWidget class (src/editor/tools/pathWidget.js) is THE path widget: nodes, stalks, insert on the curve, Delete,
// R reverse, right-click menu, path bar. pathWidgetFor wraps it into the small interface the terrain / water tools use:
//   {pts, closed, sel, dragging, widths, set(pts, closed, widths), select(i), hover() -> bool, down(e) / move(e) / up(e) /
//    key(e) -> bool, tick(), redraw(), dispose()}
// and adds the ribbon's purple width dots (per-node width) on top. If the module is missing or fails, nodeEditor in
// Brushes.js stands in with the same gestures.
let SHARED = null;
try { SHARED = import.meta.glob('./pathWidget.js', { eager: true })['./pathWidget.js'] || null; } catch (e) { SHARED = null; }
export function pathWidgetFor(ed, opts) {
  const PW = SHARED?.PathWidget || SHARED?.default;
  if (typeof PW === 'function') {
    try { return wrapShared(ed, PW, opts); } catch (e) { console.warn('[terrain] shared path widget failed, using the built-in one', e); }
  }
  return nodeEditor(ed, opts);
}
const samePt = (a, b) => a && b && Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4 && Math.abs(a[2] - b[2]) < 1e-4;
function wrapShared(ed, PW, opts) {
  const st = { pts: (opts.pts || []).map((q) => [...q]), closed: !!opts.closed, widths: opts.widths ? [...opts.widths] : null, wdrag: null, hotW: -1, sharp: opts.sharp || [] };
  const g = st.widths ? ovGroup(ed, 'tb-wdots') : null;
  const frameAt = (i) => {
    const P = st.pts, n = P.length; let a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
    if (st.closed && n > 2) { a = P[(i - 1 + n) % n]; b = P[(i + 1) % n]; }
    const tx = b[0] - a[0], tz = b[2] - a[2], l = Math.hypot(tx, tz) || 1; return [tz / l, 0, -tx / l];
  };
  const dots = () => (st.widths ? st.pts.map((p, i) => { if (opts.stretch) { const q = opts.stretch(i, st.pts); if (!q) return [1e7, 1e7, 1e7]; const w = (st.widths[i] ?? 4) / 2; return [0, 1, 2].map((k) => q.c[k] + q.r[k] * w + (k === 1 ? 0.05 : 0)); } const r = frameAt(i), w = (st.widths[i] ?? st.widths[0] ?? 4) / 2; return [p[0] + r[0] * w, p[1] + 0.05, p[2] + r[2] * w]; }) : []);
  const drawW = () => { if (!g) return; ovClear(g); dots().forEach((q, i) => q[0] < 1e6 && g.add(ovDot(q, worldPx(ed, q, i === st.hotW || st.wdrag?.i === i ? 7 : 5), 0x9b6bff))); };
  // keep per-node widths aligned when the widget inserts, removes, reverses or pastes points
  const remap = (np) => {
    const W = st.widths, op = st.pts; if (!W || opts.stretch) return; // (a road's own tool keeps those)
    if (np.length === op.length + 1) { let j = 0; while (j < op.length && samePt(op[j], np[j])) j++; const a = W[Math.max(0, j - 1)] ?? W[0] ?? 4, b = W[Math.min(W.length - 1, j)] ?? a; W.splice(j, 0, r3((a + b) / 2)); }
    else if (np.length === op.length - 1) { let j = 0; while (j < np.length && samePt(op[j], np[j])) j++; W.splice(j, 1); }
    else if (np.length === op.length && np.length > 1 && samePt(np[0], op[op.length - 1]) && samePt(np[np.length - 1], op[0])) W.reverse();
    else if (np.length !== op.length) { const last = W[W.length - 1] ?? 4; W.length = Math.min(W.length, np.length); while (W.length < np.length) W.push(last); }
  };
  const w = new PW(ed, {
    color: opts.color ?? 0x3fd0ff, curve: 'smooth', closed: st.closed, minPoints: opts.minPts ?? 2, allowClose: true,
    nodeOptions: false, curveChips: false, label: opts.label || 'Path', exclude: opts.exclude, pointAt: opts.pointAt || null,
    // below the tool's mode chips when the shell shows them
    get barTop() { return ed.ui?.root?.classList?.contains('tb-modes-on') ? 128 : undefined; },
    onChange: (s, info = {}) => {
      st.sharp = s.sharp || []; if (s.sharp?.length && !opts.sharp) { w.setState({ ...s, sharp: [] }); ed.ui.toast?.('This path is always smooth', 'info', 1200); return; }
      remap(s.pts); st.pts = s.pts.map((q) => [...q]); st.closed = !!s.closed; drawW();
      if (info.final) opts.onCommit?.(st.pts, st.closed, info.label || 'Edit path', st.sharp); else opts.onChange?.(st.pts, st.closed, st.sharp);
    },
    onSelect: (i) => opts.onSelect?.(i),
  });
  w.setState({ pts: st.pts, closed: st.closed, curve: 'smooth', sharp: st.sharp });
  const api = {
    get pts() { return st.pts; }, get closed() { return st.closed; }, get sel() { return w.selected; }, get widths() { return st.widths; },
    get dragging() { return !!w.drag || !!st.wdrag; },
    set(pts, closed = st.closed, widths = st.widths, sharp = st.sharp) { st.sharp = sharp; st.pts = pts.map((q) => [...q]); st.closed = !!closed; st.widths = widths ? [...widths] : null; w.setState({ pts: st.pts, closed: st.closed, curve: 'smooth', sharp: st.sharp }); drawW(); },
    select(i) { w.select(i); },
    hover() {
      if (st.wdrag) return true;
      const hw = st.widths ? nearestScreen(ed, dots(), 11) : -1;
      if (hw !== st.hotW) { st.hotW = hw; drawW(); }
      if (hw >= 0) { ed.canvas.style.cursor = 'ew-resize'; return true; }
      const cur = w.hover(); ed.canvas.style.cursor = cur || ''; return !!cur;
    },
    down(e) {
      if (api.hover() && st.hotW >= 0) { st.wdrag = { i: st.hotW, moved: false }; return true; }
      return w.pointerDown(e);
    },
    move(e) {
      const d = st.wdrag;
      if (d) {
        const q = opts.stretch?.(d.i, st.pts), p = q?.c || st.pts[d.i], r = q?.r || frameAt(d.i); const t = rayAxisT(ed.raycaster.ray, p, r);
        let wd = Math.max(0.4, Math.abs(t) * 2); if (ed.snap && !e.shiftKey) wd = Math.max(0.5, Math.round(wd * 2) / 2);
        st.widths[d.i] = +wd.toFixed(2); d.moved = true; opts.onWidth?.(d.i, st.widths[d.i]); drawW(); return true;
      }
      return w.pointerMove(e);
    },
    up(e) {
      const d = st.wdrag; if (d) { st.wdrag = null; if (d.moved) opts.onCommit?.(st.pts, st.closed, 'Width'); drawW(); return true; }
      return w.pointerUp(e);
    },
    key(e) { return w.keyDown(e); },
    tick() { w.update(); },
    redraw() { w.dirty = true; drawW(); },
    dispose() { w.dispose(); if (g) ovDispose(g); ed.canvas.style.cursor = ''; },
  };
  drawW();
  return api;
}

const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const SVG = (d) => `<svg viewBox="0 0 32 22" width="30" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const PROFILES = [
  { id: 'road', label: 'Road', key: '1', tip: 'Flat road with kerbs', glyph: SVG('<path d="M2 15 L6 13 H26 L30 15"/><path d="M14 13 H18" stroke-width="3"/>'), d: { width: 6 } },
  { id: 'bridge', label: 'Bridge', key: '2', tip: 'Deck with railings and pillars down to the ground', glyph: SVG('<path d="M3 9 V13 H29 V9"/><path d="M9 13 V20 M23 13 V20"/>'), d: { width: 4, height: 1, supports: 'pillars' } },
  { id: 'wall', label: 'Wall', key: '3', tip: 'Tall thin wall with a walkable top', glyph: SVG('<path d="M12 20 V4 H20 V20"/>'), d: { width: 1, height: 3 } },
  { id: 'fence', label: 'Fence', key: '4', tip: 'Posts and a rail (a grind rail with Volt parts)', glyph: SVG('<path d="M6 20 V7 M16 20 V7 M26 20 V7 M3 11 H29"/>'), d: { width: 0.6, height: 1.2 } },
  { id: 'halfpipe', label: 'Half-pipe', key: '5', tip: 'U-shaped trough for skating and jumping', glyph: SVG('<path d="M3 5 C3 18 6 19 16 19 S29 18 29 5"/>'), d: { width: 8, height: 3 } },
  { id: 'tube', label: 'Tube', key: '6', tip: 'Closed walk-in pipe', glyph: SVG('<circle cx="16" cy="11" r="8"/><circle cx="16" cy="11" r="5"/>'), d: { width: 4 } },
  { id: 'slide', label: 'Slide', key: '7', tip: 'Banked slippery chute', glyph: SVG('<path d="M3 6 C6 18 26 18 29 6"/><path d="M8 4 L11 9" stroke-width="1.6"/>'), d: { width: 3, autoBank: 80 } },
  { id: 'trench', label: 'Trench', key: '8', tip: 'Sunken channel: a river bed you can fill with water', glyph: SVG('<path d="M2 8 H7 C7 18 9 18 16 18 S25 18 25 8 H30"/>'), d: { width: 4, height: 1.5 } },
  { id: 'track', label: 'Kart track', key: '9', tip: 'Wide race road with red-white kerbs and a start line', glyph: SVG('<path d="M2 15 L6 13 H26 L30 15"/><path d="M6 17 h4 M14 17 h4 M22 17 h4" stroke-width="2.6"/>'), d: { width: 10, autoBank: 60 } },
].filter((p) => RIBBON_PROFILES.includes(p.id));
const OLD = new Set(['road', 'track']); // the Road tool draws these now (tools/road.js); a ribbon that is one stays one
const cards = (now) => PROFILES.filter((p) => !OLD.has(p.id) || p.id === now).map((p) => (+p.key > 5 ? p : { ...p, key: undefined })); // (1 to 5 choose the terrain tool)
const SUPPORTS = [{ id: 'none', label: 'None' }, { id: 'pillars', label: 'Pillars', tip: 'Pillars down to the ground every 8 m' }, { id: 'fill', label: 'Fill', tip: 'Solid down to the ground' }];

const R = { drawer: null, widget: null, widgetFor: null, before: null, prof: null };
function profile(ed) { return R.prof || (R.prof = ed.prefs.ribbonProfile && cards().some((p) => p.id === ed.prefs.ribbonProfile) ? ed.prefs.ribbonProfile : 'bridge'); }
function selRibbon(ed) { const s = ed.selectedParts(); return s.length === 1 && s[0].type === 'terrain_ribbon' ? s[0] : null; }
const LIFT = 0.6; // local path height above the part origin (same as the presets)

function commitRibbon(ed, pts, closed) {
  const prof = PROFILES.find((p) => p.id === profile(ed)) || PROFILES[0];
  let minY = Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { minY = Math.min(minY, p[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const pos = [r3((x0 + x1) / 2), r3(minY - LIFT), r3((z0 + z1) / 2)];
  const loc = pts.map((p) => [r3(p[0] - pos[0]), r3(p[1] - pos[1]), r3(p[2] - pos[2])]);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
  const part = { type: 'terrain_ribbon', pos, rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def('terrain_ribbon')), ...prof.d, profile: prof.id, preset: 'custom', pts: loc, closed: !!closed, length: Math.max(4, Math.round(len)) } };
  const added = ed.addParts([part], 'Draw ' + prof.label.toLowerCase());
  if (added?.length) { ed.setSelection([added[0].id]); ed.sound?.('path'); ed.ui.toast(`${prof.label} laid along ${Math.round(len)} m. Drag its points to reshape it`, 'good', 2000); }
}

// ---------------------------------------------------------------- editing a selected ribbon through the path widget
function worldPts(p) { return (Array.isArray(p.props?.pts) && p.props.preset === 'custom' ? p.props.pts : null)?.map((q) => toWorldPt(p, q)) || null; }
function nodeW(p, i) { const n = p.props?.nodes?.[i]; return (Number.isFinite(+n?.w) ? +n.w : +p.props?.width || 6) * (p.scale?.[0] || 1); }
function syncWidget(ed) {
  const p = selRibbon(ed); const pts = p && worldPts(p);
  if (!p || !pts || R.drawer?.count) { if (R.widget) { R.widget.dispose(); R.widget = null; R.widgetFor = null; } return; }
  const key = JSON.stringify([p.id, p.pos, p.rot, p.yaw, p.scale, p.props.pts, p.props.closed, p.props.nodes, p.props.width]);
  if (R.widget && (R.widgetFor === key || R.widget.dragging)) return;
  const widths = pts.map((_, i) => nodeW(p, i));
  if (R.widget) R.widget.set(pts, !!p.props.closed, widths);
  else R.widget = pathWidgetFor(ed, {
    kind: 'path', pts, closed: !!p.props.closed, widths, color: ovColors().line, minPts: 2, followGround: false, label: PROFILES.find((x) => x.id === p.props.profile)?.label || 'Ribbon',
    onChange: (w, closed) => writePts(ed, w, closed, false), onCommit: (w, closed, label) => writePts(ed, w, closed, true, label),
    onWidth: (i, w) => writeWidth(ed, i, w, false), onSelect: () => { R.panelDirty = true; ed.ui.schedulePanel?.(); },
  });
  R.widgetFor = key;
}
function beginPatch(p) { if (!R.before) R.before = { id: p.id, patch: xform(p) }; }
function endPatch(ed, label) { const p = R.before && ed.store.get(R.before.id); if (!p) { R.before = null; return; } ed.history.push(new PatchParts([R.before], [{ id: p.id, patch: xform(p) }], label), false); R.before = null; }
function writePts(ed, wpts, closed, commit, label = 'Edit ribbon') {
  const p = selRibbon(ed); if (!p) return; beginPatch(p);
  const loc = wpts.map((w) => toLocalPt(p, w).map(r3));
  // keep per-node params aligned with inserted / removed points
  let nodes = Array.isArray(p.props.nodes) ? p.props.nodes.slice() : null;
  if (nodes && R.widget?.widths && nodes.length !== loc.length) nodes = R.widget.widths.map((w, i) => ({ ...(nodes[i] || {}), w: r3(w / (p.scale?.[0] || 1)) }));
  ed.store.patchParts([{ id: p.id, patch: { props: { preset: 'custom', pts: loc, closed: !!closed, ...(nodes ? { nodes } : {}) } } }]);
  if (commit) { if (R.widget?.widths && (!nodes || nodes.length !== loc.length)) writeWidth(ed, -1, 0, false); endPatch(ed, label); }
}
function writeWidth(ed, i, w, commit) {
  const p = selRibbon(ed); if (!p) return; beginPatch(p);
  const n = p.props.pts?.length || 0; const ws = R.widget?.widths || [];
  const nodes = Array.from({ length: n }, (_, k) => ({ ...(p.props.nodes?.[k] || {}), w: r3((k === i ? w : ws[k] ?? nodeW(p, k)) / (p.scale?.[0] || 1)) }));
  ed.store.patchParts([{ id: p.id, patch: { props: { nodes } } }]);
  if (commit) endPatch(ed, 'Ribbon width');
}
function setNode(ed, i, key, v, label) {
  const p = selRibbon(ed); if (!p) return; const n = p.props.pts?.length || 0;
  const nodes = Array.from({ length: n }, (_, k) => ({ ...(p.props.nodes?.[k] || {}) })); if (!nodes[i]) return;
  nodes[i][key] = v; ed.editSelected((q) => ({ props: { ...q.props, nodes } }), label);
}
// insert the nodes of a clean vertical loop / corkscrew after node i (along the path direction there)
function stampAt(ed, i, kind) {
  const p = selRibbon(ed); if (!p) return; const pts = p.props.pts.map((q) => [...q]); const n = pts.length;
  const a = pts[i], b = pts[Math.min(n - 1, i + 1)], z = pts[Math.max(0, i - 1)];
  let tx = (b[0] - z[0]), tz = (b[2] - z[2]); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const rx = tz, rz = -tx;
  const rad = Math.max(4, (+p.props.width || 6) * 0.9); const k = 10; const ins = []; const nodes = (p.props.nodes || []).slice();
  for (let s = 1; s <= k; s++) {
    const t = s / (k + 1), ang = t * Math.PI * 2;
    const fwd = Math.sin(ang) * rad + t * rad * 0.4, up = (1 - Math.cos(ang)) * rad, side = (kind === 'loop' ? t - 0.5 : Math.sin(ang)) * Math.min(3, rad * 0.4) * (kind === 'loop' ? 2 : 1);
    ins.push([r3(a[0] + tx * fwd + rx * side), r3(a[1] + up * (kind === 'loop' ? 1 : 0.15)), r3(a[2] + tz * fwd + rz * side)]);
  }
  const shift = rad * 0.4 + 0.5; for (let j = i + 1; j < n; j++) { pts[j][0] = r3(pts[j][0] + tx * shift); pts[j][2] = r3(pts[j][2] + tz * shift); }
  pts.splice(i + 1, 0, ...ins);
  const roll = kind === 'corkscrew' ? ins.map((_, s) => ({ roll: Math.round(((s + 1) / (k + 1)) * 360) })) : ins.map(() => ({}));
  const nn = Array.from({ length: n }, (_, j) => nodes[j] || {}); nn.splice(i + 1, 0, ...roll);
  ed.editSelected((q) => ({ props: { ...q.props, pts, nodes: nn } }), kind === 'loop' ? 'Stamp loop' : 'Stamp corkscrew');
}
function useAsTrack(ed, p) {
  const pts = worldPts(p); if (!pts) return;
  const name = uniqueName(ed, (PROFILES.find((x) => x.id === p.props.profile)?.label || 'Road') + ' track');
  const o = pts[0]; const loc = pts.map((q) => [r3(q[0] - o[0]), r3(q[1] - o[1] + 0.05), r3(q[2] - o[2])]);
  const tp = { type: 'path_track', pos: [r3(o[0]), r3(o[1]), r3(o[2])], rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def('path_track')), name, shape: 'custom', closed: !!p.props.closed, curve: 'smooth', show: 'none', riders: 0, $path: { pts: loc, closed: !!p.props.closed, curve: 'smooth' } } };
  const added = ed.addParts([tp], 'Use ribbon as a track');
  if (added?.length) ed.ui.toast(`Track "${name}" follows the ${p.props.profile || 'road'}: give parts a motion that rides it`, 'good', 2400);
}

export const ribbonMode = {
  id: 'ribbon', label: 'Ribbon', key: '3', icon: 'pathBrush',
  tip: 'Bridges, walls, fences, half-pipes, tubes and slides along a path',
  hint(ed) {
    const k = (s) => `<kbd>${s}</kbd>`, S = '<span class="sep">•</span>'; const lbl = PROFILES.find((p) => p.id === profile(ed))?.label;
    if (R.drawer?.count) return `<b>${lbl}</b>: click more points ${S} ${k('Enter')} or double-click to finish ${S} click the first point for a loop ${S} ${k('Backspace')} undo point ${S} ${k('Esc')} cancel`;
    if (selRibbon(ed) && R.widget) return `Drag a point ${S} ${k('Shift')}+drag height ${S} click the line to add a point ${S} purple dots: width ${S} ${k('Del')} remove ${S} ${k('R')} reverse ${S} right-click: more ${S} ${k('Esc')} then click empty ground for a new ${lbl}`;
    return `Click points to lay a <b>${lbl}</b> ${S} ${k('6')}–${k('8')} profile`;
  },
  activate(ed) {
    R.drawer = pointDrawer(ed, { closed: false, allowClose: true, minPts: 2, color: ovColors().line, pointAt: (e) => { const s = surfaceAt(ed); return s ? snapPt(ed, [s.point[0], +(s.point[1] + 0.05).toFixed(3), s.point[2]], e) : null; } });
  },
  deactivate() { R.drawer?.dispose(); R.drawer = null; R.widget?.dispose(); R.widget = null; R.widgetFor = null; R.before = null; },
  hover(ed) { syncWidget(ed); if (R.widget && !R.drawer.count && R.widget.hover()) return; R.drawer.hover(); },
  down(e, ed) {
    syncWidget(ed);
    if (R.widget && !R.drawer.count && R.widget.down(e)) { R.inW = true; return; }
    R.inW = false;
    if (!R.drawer.count && !e.shiftKey) { const hp = ed.hitPart(); const p = hp && ed.store.get(hp.id); if (p?.type === 'terrain_ribbon' && p.id !== selRibbon(ed)?.id && worldPts(p)) { ed.setSelection([p.id]); syncWidget(ed); return; } }
  },
  move(e) { if (R.inW) R.widget?.move(e); },
  up(e, ed) {
    if (R.inW) { R.inW = false; R.widget?.up(e); if (R.before) endPatch(ed, 'Ribbon width'); return; }
    if (!R.drawer.count && selRibbon(ed)) ed.clearSelection();
    const r = R.drawer.click(e);
    if (r === 'finished' || r === 'closed') { const pts = R.drawer.pts.map((p) => [...p]); R.drawer.reset(); commitRibbon(ed, pts, r === 'closed'); }
    ed.ui.refreshStatus();
  },
  key(e, ed) {
    const c = e.code;
    if (R.drawer?.count) {
      if (c === 'Enter' || c === 'NumpadEnter') { if (R.drawer.canFinish()) { const pts = R.drawer.pts.map((p) => [...p]); R.drawer.reset(); commitRibbon(ed, pts, false); } else ed.ui.toast('Click at least 2 points', 'info', 1200); return true; }
      if (c === 'Backspace' || c === 'Delete') { R.drawer.undo(); ed.ui.refreshStatus(); return true; }
      if (c === 'Escape') { R.drawer.reset(); ed.ui.refreshStatus(); return true; }
    }
    const dg = /^Digit([1-9])$/.exec(c), pick = dg && PROFILES[+dg[1] - 1]; if (pick && !OLD.has(pick.id)) { R.prof = pick.id; ed.prefs.ribbonProfile = R.prof; ed.savePrefs(); R.panelDirty = true; ed.ui.refreshStatus(); ed.ui.toast?.(pick.label, '', 700); return true; }
    if (R.widget && R.widget.key(e)) return true;
    return false;
  },
  update(dt, ed) { if (!R.widget?.dragging) syncWidget(ed); R.widget?.tick?.(); },
  get panelDirty() { const d = R.panelDirty; R.panelDirty = false; return d; },
  panel(ed, rerender) {
    const kids = [uiSec('Profile', uiCards(cards(selRibbon(ed)?.props?.profile), selRibbon(ed)?.props?.profile || profile(ed), (id) => { R.prof = id; ed.prefs.ribbonProfile = id; ed.savePrefs(); const p = selRibbon(ed); if (p && p.props.profile !== id) { const d = PROFILES.find((x) => x.id === id)?.d || {}; ed.editSelected((q) => ({ props: { ...q.props, profile: id, ...d } }), 'Ribbon profile'); } rerender(); }, 'tbt-profiles'))];
    const p = selRibbon(ed);
    if (p) {
      const pr = p.props || {}; const edit = (patch, label) => ed.editSelected((q) => ({ props: { ...q.props, ...patch } }), label);
      kids.push(uiSec('Selected ribbon',
        uiSlider('Width', +pr.width || 6, { soft: [1, 24], hard: [0.2, 128], step: 0.5, unit: 'm', tip: 'Width everywhere (purple dots set it per point)', onCommit: (v) => edit({ width: v, nodes: Array.isArray(pr.nodes) ? pr.nodes.map((n) => { const o = { ...n }; delete o.w; return o; }) : pr.nodes }, 'Ribbon width') }),
        ['wall', 'fence', 'halfpipe', 'trench', 'bridge'].includes(pr.profile) ? uiSlider('Height', +pr.height || 1, { soft: [0.2, 8], hard: [0.2, 128], step: 0.1, unit: 'm', onCommit: (v) => edit({ height: v }, 'Ribbon height') }) : null,
        uiSlider('Auto bank', +pr.autoBank || 0, { soft: [0, 100], hard: [0, 100], step: 5, unit: '%', tip: 'Tilt into turns like a race track', onCommit: (v) => edit({ autoBank: v }, 'Auto bank') }),
        uiChips(SUPPORTS, pr.supports ?? 'none', (id) => edit({ supports: id }, 'Supports'), { label: 'Supports' }),
        uiToggle('Closed loop', !!pr.closed, (on) => edit({ closed: on }, on ? 'Close loop' : 'Open loop'), 'Join the last point back to the first'),
        worldPts(p) ? null : uiButton('Edit as points', () => { const pp = presetToPts(p); edit({ preset: 'custom', pts: pp.pts, closed: pp.closed }, 'Edit ribbon'); }, { iconName: 'pencil', tip: 'Turn the preset path into points you can drag' }),
        uiButton('Use as a track', () => useAsTrack(ed, p), { iconName: 'link', tip: 'Add a named Path Track on the centre line: coins, enemies and platforms can ride the road' })));
      const i = R.widget?.sel ?? -1;
      if (i >= 0 && pr.pts?.[i]) {
        const nd = pr.nodes?.[i] || {};
        kids.push(uiSec(`Point ${i + 1}`,
          uiSlider('Width here', +nd.w || +pr.width || 6, { soft: [1, 24], hard: [0.2, 128], step: 0.5, unit: 'm', onCommit: (v) => setNode(ed, i, 'w', v, 'Width here') }),
          uiSlider('Bank', +nd.bank || 0, { soft: [-60, 60], hard: [-90, 90], step: 1, unit: '°', tip: 'Tilt the road at this point', onCommit: (v) => setNode(ed, i, 'bank', v, 'Bank') }),
          uiSlider('Roll', +nd.roll || 0, { soft: [-360, 360], hard: [-1440, 1440], step: 5, unit: '°', tip: 'Full twist for corkscrews (kart physics rides these)', onCommit: (v) => setNode(ed, i, 'roll', v, 'Roll') }),
          h3([uiButton('Loop here', () => stampAt(ed, i, 'loop'), { iconName: 'restart', tip: 'Insert the points of a clean vertical loop after this point' }), uiButton('Corkscrew', () => stampAt(ed, i, 'corkscrew'), { iconName: 'rotate', tip: 'Insert a rolling corkscrew after this point' })])));
      }
    }
    kids.push(uiTip(p ? 'Click a point to see its width, bank and roll. <kbd>Shift</kbd>-drag a point to raise it; walls and roads follow.' : 'Click points on the ground and press <kbd>Enter</kbd>. Click the first point to close a loop (circuits, moats). Then drag the points to shape it.'));
    return kids;
  },
};
function h3(kids) { const d = document.createElement('div'); d.className = 'tbt-btnrow'; d.append(...kids); return d; }
// preset path points (approximate: mirrors the starting shapes so a preset ribbon can be edited as points)
function presetToPts(p) {
  const L = clamp(+p.props.length || 32, 4, 1024); const y = LIFT;
  const o = (pts, closed = false) => ({ pts: pts.map((q) => q.map(r3)), closed });
  switch (p.props.preset) {
    case 'straight': return o([[0, y, -L / 2], [0, y, L / 2]]);
    case 'hill': return o([[0, y, -L / 2], [0, y, -L / 4], [0, y + L * 0.14, 0], [0, y, L / 4], [0, y, L / 2]]);
    case 'arc': { const Rr = L / 2; return o(Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [-Rr / 2 + Rr - Rr * Math.cos(a), y, -Rr / 2 + Rr * Math.sin(a)]; })); }
    case 'circuit': return o(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [Math.cos(a) * L * 0.5, y, Math.sin(a) * L * 0.32]; }), true);
    case 'figure8': return o(Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return [Math.sin(t) * L * 0.5, y + 2.75 * (1 - Math.cos(t)), Math.sin(t) * Math.cos(t) * L * 0.55]; }), true);
    case 'helix': { const Rr = L / 4; return o(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 4; return [Math.cos(a) * Rr, y + (i / 16) * L * 0.3, Math.sin(a) * Rr]; })); }
    default: return o([[0, y, -L / 2], [-L / 7, y, -L / 6], [L / 7, y + L * 0.035, L / 6], [0, y + L * 0.07, L / 2]]);
  }
}
