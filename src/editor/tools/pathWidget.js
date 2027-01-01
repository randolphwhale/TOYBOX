// Wave 2 stream V2-04 (Motion tool). THE shared path widget (editor_ux.md 4.3): one node editor used by motion paths, shared
// tracks, ribbons, water tubes, enemy patrols, camera rails and cutscene actor paths. Learn it once.
//
//   import { PathWidget } from '../tools/pathWidget.js';
//   const w = new PathWidget(ed, {
//     color: 0x3fd0ff,            // curve / node tint
//     curve: 'smooth', closed: false, radius: 1,      // initial style (state.curve: 'line'|'smooth'|'round')
//     minPoints: 2, maxPoints: Infinity, allowClose: true,
//     nodeOptions: true,          // node bubble rows: wait / speed here / signal / name (false for ribbons / tubes)
//     nodeFields: ['wait','speedMul','signal','name'] // subset to show; extra custom rows: nodeExtra(i, state) -> [{label, el}]
//     curveChips: true,           // Straight / Smooth / Rounded chips in the floating path bar
//     place: 'plane' | 'surface', // where clicks put new points: the height of the previous point (default) or the surface under the cursor
//     hover: 0,                   // metres above a surface for surface placement (items float 0.5 m)
//     planeY: number,             // height of the first point when drawing on the plane (default ed.layerY)
//     snapOrigin: [x,y,z],        // grid snapping is relative to this point (e.g. the part being moved), default world grid
//     exclude: Set<partId>,       // parts ignored by surface placement (the movers themselves)
//     onChange(state, {final, label}),   // live (final=false, during drags) and committed (final=true: one undo step per gesture)
//     onFinish(state), onCancel(),       // draw mode ended (Enter, double-click, click the first point) / cancelled (Esc)
//     onSelect(index),                   // node selection changed (-1 = none)
//     beads(state) -> [[x,y,z],...],     // optional time beads (one per 0.5 s of travel; owner computes them)
//     menu: [{label, icon, run(widget), when?(widget)}],  // extra right-click items (e.g. "Convert to shared track")
//     actions: [{label, icon, tip, run(widget)}],         // the owner's own buttons at the end of the bar (what to do next)
//     label: 'Path',                     // shown in the path bar
//   });
//   w.setState({ pts:[[x,y,z],...] (WORLD metres), closed, curve, radius, nodes:[{wait,speedMul,signal,name}], sharp:[i] });
//   w.startDraw(firstPoint?)  -> draw mode: clicks add points, Enter / double-click / click the first point finishes
//   Feed it the tool's gestures (each returns true when it used the event):
//     w.pointerDown(e), w.pointerMove(e), w.pointerUp(e), w.keyDown(e), w.hover(), w.update(dt)
//   w.getState(), w.path() (motion/Path.js Path of the current state), w.selected, w.reverse(), w.setClosed(b), w.setCurve(c),
//   w.flatten(y?), w.dropToGround(), w.insertAt(i, point), w.removeNode(i), w.setVisible(b), w.dispose()
//   Static helpers: PathWidget.clipboard (last copied path, world pts), injectCss(id, css), screenOf(ed, p)
//
// Gestures (editor_ux 4.3): drag a node (ground plane of that node; grid snap, Shift = free); Alt or Shift+drag / drag the stalk
// = height only (drop line to the ground shows it); Ctrl+drag = stick to the surface under the cursor; click a segment = insert;
// Delete = remove node; double-click a node = sharp / smooth corner; R = reverse; right-click = menu (close / open loop,
// reverse, flatten, drop to ground, copy / paste path, owner items). Clicking empty space while a node is selected adds a
// point after it. Everything is screen-space hit tested (nodes 14 px, segments 9 px) so thin lines stay easy to grab.
import * as THREE from 'three';
import { makePath } from '../../motion/Path.js';
import { HEIGHT_STEP } from '../../core/constants.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const CURVES = ['line', 'smooth', 'round'];
const CURVE_LABEL = { line: 'Straight', smooth: 'Smooth', round: 'Rounded' };
const NODE_PX = 14, SEG_PX = 9;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();

export function injectCss(id, css) {
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const s = document.createElement('style'); s.id = id; s.textContent = css; document.head.append(s);
}
export function screenOf(ed, p, out = {}) {
  const r = ed.canvas.getBoundingClientRect();
  _v.set(p[0], p[1], p[2]).project(ed.camera);
  out.x = r.left + ((_v.x + 1) / 2) * r.width; out.y = r.top + ((1 - _v.y) / 2) * r.height; out.behind = _v.z > 1 || _v.z < -1;
  return out;
}
// Centre x for a floating bar at row y: the middle of the widest stretch of that row where the 3D view is uncovered
// (palette, docks and other floating UI are skipped). Re-measured at most twice a second per row.
const _spanCache = new Map();
const OWN_FLOAT = '.tbband, .tbpw-bar, .tbm-prev, .tbpw-bubble, .tbpw-menu, .tb-toasts';
export function freeSpan(ed, y) {
  const c = ed?.canvas; if (!c || typeof document === 'undefined' || !document.elementFromPoint) return null;
  const r = c.getBoundingClientRect(); const key = Math.round(y / 8) + ':' + Math.round(r.width) + 'x' + Math.round(r.height);
  const now = performance.now(); const hit = _spanCache.get(key); if (hit && now - hit.t < 500) return hit.span;
  let best = null, run0 = null; const step = 16;
  for (let x = r.left + 4; x <= r.right - 4 + step; x += step) {
    let free = false;
    if (x <= r.right - 4) { const el = document.elementFromPoint(x, y); free = !!el && (el === c || el.contains(c) || !!el.closest?.(OWN_FLOAT)); }
    if (free && run0 === null) run0 = x;
    if (!free && run0 !== null) { const w = x - step - run0; if (!best || w > best.w) best = { a: run0, w }; run0 = null; }
  }
  const span = best && best.w > 200 ? { a: best.a, b: best.a + best.w } : { a: r.left, b: r.right };
  _spanCache.set(key, { t: now, span }); if (_spanCache.size > 64) _spanCache.delete(_spanCache.keys().next().value);
  return span;
}
export function freeCenter(ed, y) { const s = freeSpan(ed, y); return s ? (s.a + s.b) / 2 : null; }
// Top-centre floating bars stack instead of overlapping: the Size / Move gizmo bar and tool-mode chips (EditorUI, fixed under the top
// bar), then the Motion preview bar, then a path widget bar. stackTop(ed, mine) is the y just below every visible bar listed before
// `mine` (a selector from TOP_STACK); the Motion bar used to sit on the gizmo bar whenever a mover was selected with the Select tool.
const TOP_STACK = ['.gb-chip', '.tb-gizmobar', '.tb-toolmodes', '.v7-lookbar', '.tb-core-banner', '.tbm-prev', '.tbpw-bar'];
export function stackTop(ed, mine, base = 70) {
  const c = ed?.canvas; if (!c || typeof document === 'undefined' || !document.querySelector) return base;
  const r = c.getBoundingClientRect(); let y = r.top + base;
  for (const sel of TOP_STACK) {
    if (sel === mine) break;
    for (const el of document.querySelectorAll(sel)) {
      if (el.classList.contains('tb-hidden')) continue; const q = el.getBoundingClientRect(); if (q.width < 4 || q.height < 4) continue;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (q.top > r.top + 200) continue; // only bars in the top strip
      y = Math.max(y, q.bottom + 6);
    }
  }
  return y;
}
const distSeg2 = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = ax + dx * t - px, y = ay + dy * t - py; return { d2: x * x + y * y, t }; };

injectCss('tb-pathwidget-css', `
.tbpw-bar { position: fixed; z-index: 39; display: flex; align-items: center; gap: 6px; padding: 6px 8px; background: rgba(255,255,255,0.96); border-radius: 16px;
  box-shadow: 0 4px 0 rgba(42,50,82,0.08), 0 12px 30px rgba(20,30,60,0.18); font: 800 12px var(--font); color: var(--ink2); transform: translateX(-50%); pointer-events: auto; }
.tbpw-bar b { color: var(--ink); font: 900 12.5px var(--font); padding: 0 4px 0 2px; white-space: nowrap; }
.tbpw-bar .tb-seg { padding: 2px; border-radius: 10px; }
.tbpw-bar .tb-seg button { height: 26px; padding: 0 9px; font-size: 12px; }
.tbpw-bar .tbpw-b { border: 0; height: 30px; min-width: 30px; padding: 0 8px; border-radius: 10px; background: var(--soft); color: var(--ink2); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; font: 800 12px var(--font); }
.tbpw-bar .tbpw-b:hover { background: var(--soft2); color: var(--ink); }
.tbpw-bar .tbpw-b.on { background: #e6f7ff; color: #0b84b8; box-shadow: 0 0 0 2px #3fd0ff inset; }
.tbpw-bar .tbpw-n { font: 800 11.5px var(--font); color: var(--ink3); white-space: nowrap; }
.tbpw-bubble { position: fixed; z-index: 41; width: 214px; background: #fff; border-radius: 16px; padding: 10px 12px 10px; font: 700 12px var(--font); color: var(--ink2);
  box-shadow: 0 5px 0 rgba(42,50,82,0.08), 0 16px 40px rgba(20,30,60,0.22); pointer-events: auto; }
.tbpw-bubble h4 { margin: 0 0 6px; font: 900 12.5px var(--font); color: var(--ink); display: flex; align-items: center; gap: 6px; }
.tbpw-bubble h4 i { font-style: normal; width: 20px; height: 20px; border-radius: 7px; background: #3fd0ff; color: #fff; display: grid; place-items: center; font: 900 11px/1 var(--font); }
.tbpw-bubble h4 .sp { flex: 1; }
.tbpw-row { display: flex; align-items: center; gap: 6px; min-height: 30px; }
.tbpw-row > label { flex: 1; font: 800 11.5px var(--font); color: var(--ink2); }
.tbpw-row input[type=number] { width: 62px; height: 26px; border-radius: 8px; border: 2px solid var(--line); text-align: center; font: 800 12px var(--font); color: var(--ink); outline: 0; }
.tbpw-row input[type=text] { width: 96px; height: 26px; border-radius: 8px; border: 2px solid var(--line); padding: 0 6px; font: 700 12px var(--font); color: var(--ink); outline: 0; }
.tbpw-row input:focus { border-color: var(--blue); }
.tbpw-foot { display: flex; gap: 6px; margin-top: 6px; }
.tbpw-foot button { flex: 1; height: 28px; border: 0; border-radius: 9px; background: var(--soft); color: var(--ink2); font: 800 11.5px var(--font); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; }
.tbpw-foot button:hover { background: var(--soft2); color: var(--ink); }
.tbpw-foot button.danger { color: #d43c3c; background: #fff0f0; }
.tbpw-menu { position: fixed; z-index: 46; min-width: 196px; background: #fff; border-radius: 14px; padding: 6px; box-shadow: 0 5px 0 rgba(42,50,82,0.08), 0 16px 40px rgba(20,30,60,0.25); }
.tbpw-menu button { width: 100%; display: flex; align-items: center; gap: 8px; border: 0; background: transparent; height: 32px; padding: 0 10px; border-radius: 9px; font: 800 12.5px var(--font); color: var(--ink); cursor: pointer; text-align: left; }
.tbpw-menu button:hover { background: var(--soft); }
.tbpw-menu button:disabled { color: var(--ink3); cursor: default; background: transparent; }
.tbpw-menu hr { border: 0; height: 2px; background: var(--line); margin: 4px 6px; border-radius: 2px; }
.tbpw-tag { position: fixed; z-index: 39; pointer-events: none; padding: 3px 8px; border-radius: 9px; background: rgba(20,28,52,0.82); color: #fff; font: 800 11.5px var(--font); transform: translate(-50%, -150%); white-space: nowrap; }
`);

// shared materials (never disposed: a handful of tints)
const MATS = new Map();
function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!MATS.has(k)) MATS.set(k, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o.opacity ?? 1, depthTest: o.depthTest ?? true, depthWrite: false }));
  return MATS.get(k);
}
const SPH = new THREE.SphereGeometry(1, 16, 12), BOX = new THREE.BoxGeometry(1.5, 1.5, 1.5), DISC = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
const CONE = new THREE.ConeGeometry(0.16, 0.42, 10).rotateX(Math.PI / 2);
const RING = new THREE.TorusGeometry(1, 0.12, 6, 28);
const noPick = (o) => { o.traverse((c) => { c.raycast = () => {}; c.castShadow = false; c.receiveShadow = false; }); return o; };

export function tubeAlong(pts, radius, closed, material, renderOrder = 22) {
  if (!pts || pts.length < 2) return null;
  const vs = pts.map((q) => new THREE.Vector3(q[0], q[1], q[2]));
  const curve = new THREE.CatmullRomCurve3(vs, false, 'catmullrom', 0); // tension 0 + dense points = the polyline itself
  const geo = new THREE.TubeGeometry(curve, Math.min(1600, Math.max(2, vs.length * 2)), radius, 5, false);
  const m = new THREE.Mesh(geo, material); m.renderOrder = renderOrder; noPick(m); return m;
}

export class PathWidget {
  constructor(ed, opts = {}) {
    this.ed = ed; this.opts = { color: 0x3fd0ff, minPoints: 2, maxPoints: Infinity, allowClose: true, nodeOptions: true, curveChips: true, place: 'plane', hover: 0, label: 'Path', ...opts };
    this.state = { pts: [], closed: !!opts.closed, curve: CURVES.includes(opts.curve) ? opts.curve : 'smooth', radius: opts.radius ?? 1, nodes: [], sharp: [] };
    this.group = new THREE.Group(); this.group.name = 'pathWidget'; this.group.renderOrder = 30;
    (ed.scene3d?.overlay || ed.root).add(this.group);
    this.selected = -1; this.hoverNode = -1; this.hoverSeg = null; this.drag = null; this.drawing = false; this.cursor = null;
    this.visible = true; this.dirty = true; this._lastDown = { t: 0, x: 0, y: 0, node: -1 };
    this._r2Down = null;
    this._onR = (e) => this._rightButton(e);
    addEventListener('pointerdown', this._onR, true); addEventListener('pointerup', this._onR, true);
  }
  // ---------------------------------------------------------------- state
  setState(s = {}) {
    const pts = (Array.isArray(s.pts) ? s.pts : []).map((q) => [+q[0] || 0, +q[1] || 0, +q[2] || 0]);
    this.state = {
      pts, closed: !!s.closed && pts.length > 2, curve: CURVES.includes(s.curve) ? s.curve : this.state.curve, radius: Number.isFinite(+s.radius) ? +s.radius : this.state.radius,
      nodes: pts.map((_, i) => ({ ...(Array.isArray(s.nodes) && s.nodes[i] && typeof s.nodes[i] === 'object' ? s.nodes[i] : {}) })),
      sharp: Array.isArray(s.sharp) ? s.sharp.filter((i) => i >= 0 && i < pts.length) : [],
    };
    if (this.selected >= pts.length) this.selected = -1;
    this.dirty = true; this._syncBubble(true);
  }
  getState() {
    const s = this.state; const nodes = s.nodes.map((n) => { const o = {}; for (const k of ['wait', 'speedMul', 'signal', 'name']) if (n[k] !== undefined && n[k] !== '' && !(k === 'wait' && !n[k]) && !(k === 'speedMul' && n[k] === 1)) o[k] = n[k]; return o; });
    const out = { pts: s.pts.map((q) => q.map(r3)), closed: !!s.closed && s.pts.length > 2, curve: s.curve, radius: s.radius };
    if (nodes.some((n) => Object.keys(n).length)) out.nodes = nodes;
    if (s.sharp.length) out.sharp = [...new Set(s.sharp)].sort((a, b) => a - b);
    return out;
  }
  path() { return makePath({ pts: this.state.pts.length ? this.state.pts : [[0, 0, 0]], closed: this.state.closed, curve: this.state.curve, radius: this.state.radius, nodes: this.state.nodes, sharp: this.state.sharp }); }
  _emit(final, label) { this.dirty = true; try { this.opts.onChange?.(this.getState(), { final, label }); } catch (e) { console.warn('[pathWidget] onChange', e); } }
  // ---------------------------------------------------------------- editing ops (each one undo step through onChange final)
  select(i) { i = i >= 0 && i < this.state.pts.length ? i : -1; if (i === this.selected) return; this.selected = i; this.dirty = true; this._syncBubble(true); try { this.opts.onSelect?.(i); } catch (e) {} }
  insertAt(seg, point) {
    if (this.state.pts.length >= this.opts.maxPoints) return -1;
    const s = this.state; const i = seg + 1;
    s.pts.splice(i, 0, point.map(r3)); s.nodes.splice(i, 0, {}); s.sharp = s.sharp.map((k) => (k >= i ? k + 1 : k));
    this.select(i); this._emit(true, 'Add path point'); return i;
  }
  removeNode(i) {
    const s = this.state; if (i < 0 || i >= s.pts.length) return false;
    if (s.pts.length <= this.opts.minPoints) { this._toast('A path needs at least ' + this.opts.minPoints + ' points', 'info'); return false; }
    s.pts.splice(i, 1); s.nodes.splice(i, 1); s.sharp = s.sharp.filter((k) => k !== i).map((k) => (k > i ? k - 1 : k));
    if (s.pts.length < 3) s.closed = false;
    this.selected = -1; this.select(Math.min(i, s.pts.length - 1)); this._emit(true, 'Remove path point'); return true;
  }
  toggleSharp(i) { const s = this.state; const k = s.sharp.indexOf(i); if (k >= 0) s.sharp.splice(k, 1); else s.sharp.push(i); this._emit(true, k >= 0 ? 'Smooth corner' : 'Sharp corner'); this._syncBubble(true); }
  reverse() {
    const s = this.state; const n = s.pts.length; if (n < 2) return;
    s.pts.reverse(); s.nodes.reverse(); s.sharp = s.sharp.map((k) => n - 1 - k); if (this.selected >= 0) this.selected = n - 1 - this.selected;
    this._emit(true, 'Reverse path'); this._toast('Path reversed', 'good');
  }
  setClosed(b) { const s = this.state; if (b && (!this.opts.allowClose || s.pts.length < 3)) { this._toast('A loop needs at least 3 points', 'info'); return; } if (!!b === s.closed) return; s.closed = !!b; this._emit(true, b ? 'Close loop' : 'Open loop'); this._syncBar(true); }
  setCurve(c) { if (!CURVES.includes(c) || c === this.state.curve) return; this.state.curve = c; this._emit(true, CURVE_LABEL[c] + ' path'); this._syncBar(true); }
  flatten(y) { const s = this.state; if (!s.pts.length) return; const yy = Number.isFinite(y) ? y : s.pts[Math.max(0, this.selected)][1]; for (const q of s.pts) q[1] = r3(yy); this._emit(true, 'Flatten path'); }
  dropToGround() {
    const s = this.state; let n = 0;
    for (const q of s.pts) { const y = this._groundAt(q[0], q[2], q[1] + 0.05); if (y !== null) { const ny = r3(y + (this.opts.hover || 0)); if (Math.abs(ny - q[1]) > 1e-3) n++; q[1] = ny; } }
    this._emit(true, 'Drop path to ground'); this._toast(n ? 'Dropped ' + n + ' point' + (n > 1 ? 's' : '') + ' to the ground' : 'Already on the ground', n ? 'good' : 'info');
  }
  copy() { PathWidget.clipboard = this.getState(); this._toast('Path copied', 'good'); }
  paste() {
    const c = PathWidget.clipboard; if (!c?.pts?.length) { this._toast('No path copied yet', 'info'); return; }
    const s = this.state; const o = s.pts[0] || c.pts[0]; const d = [o[0] - c.pts[0][0], o[1] - c.pts[0][1], o[2] - c.pts[0][2]];
    this.setState({ ...c, pts: c.pts.map((q) => [q[0] + d[0], q[1] + d[1], q[2] + d[2]]) }); this._emit(true, 'Paste path'); this._toast('Path pasted (starts at the first point)', 'good');
  }
  // ---------------------------------------------------------------- drawing
  startDraw(first) {
    this.drawing = true; this.selected = -1;
    if (first) { this.state.pts = [first.map(r3)]; this.state.nodes = [{}]; this.state.sharp = []; this.state.closed = false; }
    this.dirty = true; this._syncBar(true); this._syncBubble(true);
  }
  finishDraw(close = false) {
    if (!this.drawing) return;
    const s = this.state;
    if (s.pts.length < this.opts.minPoints) { this.cancelDraw(); return; }
    if (close && this.opts.allowClose && s.pts.length >= 3) s.closed = true;
    this.drawing = false; this.cursor = null; this.dirty = true; this._syncBar(true);
    try { this.opts.onFinish?.(this.getState()); } catch (e) { console.warn('[pathWidget] onFinish', e); }
  }
  cancelDraw() { if (!this.drawing) return; this.drawing = false; this.cursor = null; this.state.pts = []; this.state.nodes = []; this.dirty = true; this._syncBar(true); try { this.opts.onCancel?.(); } catch (e) {} }
  // world point under the cursor for a new point (after the previous one)
  placePoint(e, prevY) {
    const ed = this.ed; const o = this.opts; if (o.pointAt) return o.pointAt(e); // the owner knows the ground (tools/drawn.js: planetoids too)
    const surf = o.place === 'surface' || e?.ctrlKey || e?.metaKey;
    let p = null;
    if (surf) { const hit = this._surfaceHit(); if (hit) p = [hit.x, hit.y + (o.hover || 0), hit.z]; }
    if (!p) { const y = Number.isFinite(prevY) ? prevY : Number.isFinite(o.planeY) ? o.planeY : ed.layerY; const q = ed.planeHit(y); if (q) p = [q.x, y, q.z]; }
    if (!p) return null;
    if (!e?.shiftKey) { p[0] = this._snapAx(p[0], 0); p[2] = this._snapAx(p[2], 2); }
    return p.map(r3);
  }
  _snapAx(v, k) { const ed = this.ed; const ax = 'xyz'[k]; if (!ed.snapOn?.(ax)) return v; const st = k === 1 ? HEIGHT_STEP : ed.snapStep(ax); const o = this.opts.snapOrigin ? this.opts.snapOrigin[k] : 0; return o + Math.round((v - o) / st) * st; }
  _surfaceHit() {
    const ed = this.ed; ed.scene3d.partsGroup.updateMatrixWorld();
    const objs = ed.scene3d.cullForRay(ed.raycaster.ray, ed.surfacePickables(this.opts.exclude || null));
    for (const hh of ed.raycaster.intersectObjects(objs, true)) { if (hh.face) { _v2.copy(hh.face.normal).transformDirection(hh.object.matrixWorld); if (_v2.y < 0.3) continue; } return hh.point; }
    return null;
  }
  _groundAt(x, z, below) {
    const ed = this.ed; try { const y = ed.restHeight(x, z, 0.3, 0.3, below, this.opts.exclude || null); return y === null ? (below > 0 ? 0 : null) : y; } catch (e) { return null; }
  }
  // ---------------------------------------------------------------- hit testing (screen space)
  _nodeAt(mx, my) {
    let best = -1, bd = NODE_PX * NODE_PX; const sc = {};
    this.state.pts.forEach((q, i) => { screenOf(this.ed, q, sc); if (sc.behind) return; const d = (sc.x - mx) ** 2 + (sc.y - my) ** 2; if (d <= bd) { bd = d; best = i; } });
    return best;
  }
  _stalkAt(mx, my) { // vertical stalk of the selected node (height handle)
    const i = this.selected; if (i < 0) return -1; const q = this.state.pts[i]; const g = this._groundY?.[i]; if (g === undefined || q[1] - g < 0.3) return -1;
    const a = screenOf(this.ed, q), b = screenOf(this.ed, [q[0], g, q[2]]); if (a.behind || b.behind) return -1;
    return distSeg2(mx, my, a.x, a.y, b.x, b.y).d2 < 64 ? i : -1;
  }
  _segAt(mx, my) {
    const P = this._samples; if (!P || P.length < 2) return null;
    let best = null; const A = {}, B = {};
    for (let k = 0; k + 1 < P.length; k++) {
      screenOf(this.ed, P[k], A); screenOf(this.ed, P[k + 1], B); if (A.behind || B.behind) continue;
      const r = distSeg2(mx, my, A.x, A.y, B.x, B.y); if (r.d2 <= SEG_PX * SEG_PX && (!best || r.d2 < best.d2)) best = { d2: r.d2, k, t: r.t };
    }
    if (!best) return null;
    const a = P[best.k], b = P[best.k + 1], pt = [a[0] + (b[0] - a[0]) * best.t, a[1] + (b[1] - a[1]) * best.t, a[2] + (b[2] - a[2]) * best.t];
    const path = this._path; const s = path ? path.nearest(pt).s : 0; const seg = path ? path.segmentAt(s) : 0;
    return { point: pt, seg, s };
  }
  // is the cursor over this widget (node, stalk or curve)?
  hitTest(mx, my) { return this._nodeAt(mx, my) >= 0 || this._stalkAt(mx, my) >= 0 || !!this._segAt(mx, my); }
  // ---------------------------------------------------------------- gestures
  pointerDown(e) {
    if (!this.visible) return false;
    const mx = e.clientX, my = e.clientY, now = performance.now();
    const ld = this._lastDown; const dbl = now - ld.t < 320 && Math.hypot(mx - ld.x, my - ld.y) < 7;
    if (this.drawing) {
      const s = this.state; const ni = this._nodeAt(mx, my);
      if (ni === 0 && s.pts.length >= 3 && this.opts.allowClose) { this.finishDraw(true); this._lastDown = { t: 0 }; return true; }
      if (dbl && s.pts.length >= this.opts.minPoints) { this.finishDraw(false); this._lastDown = { t: 0 }; return true; }
      const prev = s.pts[s.pts.length - 1];
      const p = this.placePoint(e, prev ? prev[1] : undefined); if (!p) return true;
      if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 0.05) { this._lastDown = { t: now, x: mx, y: my }; return true; }
      if (s.pts.length >= this.opts.maxPoints) { this.finishDraw(false); return true; }
      s.pts.push(p); s.nodes.push({}); this.dirty = true; this._lastDown = { t: now, x: mx, y: my };
      this._syncBar(true); return true;
    }
    const ni = this._nodeAt(mx, my);
    if (ni >= 0) {
      if (dbl && ld.node === ni) { this.toggleSharp(ni); this._lastDown = { t: 0 }; return true; }
      this.select(ni);
      const q = this.state.pts[ni];
      this.drag = { kind: (e.shiftKey || e.altKey) ? 'height' : 'move', i: ni, start: q.slice(), x: mx, y: my, moved: false, grabY: q[1] };
      this._lastDown = { t: now, x: mx, y: my, node: ni };
      return true;
    }
    const st = this._stalkAt(mx, my);
    if (st >= 0) { const q = this.state.pts[st]; this.drag = { kind: 'height', i: st, start: q.slice(), x: mx, y: my, moved: false }; return true; }
    const sg = this._segAt(mx, my);
    if (sg) { this.drag = { kind: 'insert', sg, x: mx, y: my }; return true; }
    // empty space with a node selected: add a point after it
    if (this.selected >= 0 && this.state.pts.length < this.opts.maxPoints) {
      const i = this.selected; const q = this.state.pts[i]; const p = this.placePoint(e, q[1]);
      if (p) { const ni2 = this.insertAt(i, p); if (ni2 >= 0) this.drag = { kind: 'move', i: ni2, start: p.slice(), x: mx, y: my, moved: true, grabY: p[1], fresh: true }; return true; }
    }
    return false;
  }
  pointerMove(e) {
    if (!this.visible) return false;
    const d = this.drag; const ed = this.ed;
    if (this.drawing && !d) { const prev = this.state.pts[this.state.pts.length - 1]; this.cursor = this.placePoint(e, prev ? prev[1] : undefined); this.dirty = true; }
    if (!d) return false;
    if (d.kind === 'insert') return true;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return true;
    d.moved = true;
    const q = this.state.pts[d.i];
    if (d.kind === 'move') {
      if (this.opts.pointAt) { const p = this.opts.pointAt(e); if (p) for (let k = 0; k < 3; k++) q[k] = r3(p[k]); }
      else if (e.ctrlKey || e.metaKey) { const hit = this._surfaceHit(); if (hit) { q[0] = r3(hit.x); q[1] = r3(hit.y + (this.opts.hover || 0)); q[2] = r3(hit.z); } }
      else {
        const pt = ed.planeHit(d.grabY); if (!pt) return true;
        q[0] = r3(e.shiftKey ? pt.x : this._snapAx(pt.x, 0)); q[2] = r3(e.shiftKey ? pt.z : this._snapAx(pt.z, 2)); q[1] = d.grabY;
      }
    } else if (d.kind === 'height') {
      // vertical plane through the node facing the camera
      const cam = ed.camera; const n = new THREE.Vector3(); cam.getWorldDirection(n); n.y = 0; if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize();
      const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, _v.set(q[0], q[1], q[2]));
      const hit = ed.raycaster.ray.intersectPlane(pl, _v2); if (!hit) return true;
      let y = hit.y; if (!e.ctrlKey) y = this._snapAx(y, 1);
      q[1] = r3(Math.max(-200, Math.min(400, y)));
    }
    this.dirty = true; this._emit(false);
    return true;
  }
  pointerUp(e) {
    const d = this.drag; this.drag = null; if (!d) return false;
    if (d.kind === 'insert') { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) this.insertAt(d.sg.seg, d.sg.point); return true; }
    if (d.moved && !d.fresh) this._emit(true, d.kind === 'height' ? 'Path point height' : 'Move path point');
    else if (d.moved && d.fresh) this._emit(true, 'Add path point');
    return true;
  }
  keyDown(e) {
    const c = e.code;
    if (this.drawing) {
      if (c === 'Enter' || c === 'NumpadEnter') { this.finishDraw(false); return true; }
      if (c === 'Escape') { this.cancelDraw(); return true; }
      if (c === 'Backspace' || c === 'Delete') { const s = this.state; if (s.pts.length > 1) { s.pts.pop(); s.nodes.pop(); this.dirty = true; this._syncBar(true); } else this.cancelDraw(); return true; }
      return false;
    }
    if ((c === 'Delete' || c === 'Backspace') && this.selected >= 0) { this.removeNode(this.selected); return true; }
    if (c === 'Escape' && this.selected >= 0) { this.select(-1); return true; }
    if (c === 'KeyR' && !e.shiftKey && this.state.pts.length >= 2) { this.reverse(); return true; }
    if (c === 'KeyL' && e.shiftKey) { this.setClosed(!this.state.closed); return true; }
    if ((c === 'BracketLeft' || c === 'BracketRight' || c === 'PageUp' || c === 'PageDown') && this.selected >= 0) { // nudge the node's height
      const q = this.state.pts[this.selected]; q[1] = r3(q[1] + (c === 'BracketRight' || c === 'PageUp' ? HEIGHT_STEP : -HEIGHT_STEP)); this._emit(true, 'Path point height'); return true;
    }
    return false;
  }
  // hover feedback; returns the cursor style it wants (or null when not over the widget)
  hover() {
    if (!this.visible || this.drag) return this.drag ? 'grabbing' : null;
    const m = this.ed.mouse; const ni = this.drawing ? (this.state.pts.length >= 3 ? (this._nodeAt(m.x, m.y) === 0 ? 0 : -1) : -1) : this._nodeAt(m.x, m.y);
    const sg = this.drawing || ni >= 0 ? null : this._segAt(m.x, m.y);
    const st = this.drawing || ni >= 0 || sg ? -1 : this._stalkAt(m.x, m.y);
    if (ni !== this.hoverNode || !!sg !== !!this.hoverSeg || (sg && this.hoverSeg && Math.abs(sg.s - this.hoverSeg.s) > 0.05)) { this.hoverNode = ni; this.hoverSeg = sg; this.dirty = true; }
    this._hoverStalk = st;
    if (this.drawing) return ni === 0 ? 'pointer' : 'crosshair';
    if (ni >= 0) return 'grab'; if (st >= 0) return 'ns-resize'; if (sg) return 'copy';
    return null;
  }
  // ---------------------------------------------------------------- right-click menu (short right click on the path)
  _rightButton(e) {
    if (e.button !== 2 || !this.visible || !this.ed.active) return;
    if (e.type === 'pointerdown') { this._r2Down = e.target === this.ed.canvas ? { x: e.clientX, y: e.clientY } : null; return; }
    const d = this._r2Down; this._r2Down = null; if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
    if (this.drawing) { if (this.state.pts.length >= this.opts.minPoints) this.finishDraw(false); else this.cancelDraw(); return; }
    const ni = this._nodeAt(e.clientX, e.clientY); if (ni < 0 && !this._segAt(e.clientX, e.clientY)) return;
    if (ni >= 0) this.select(ni);
    this.openMenu(e.clientX, e.clientY);
  }
  openMenu(x, y) {
    this.closeMenu();
    const s = this.state; const it = (ic, label, run, dis) => h('button', { disabled: !!dis, onclick: () => { this.closeMenu(); run(); } }, h('span', { html: icon(ic, 15) }), label);
    const items = [
      this.opts.allowClose ? it('restart', s.closed ? 'Open the loop' : 'Close the loop', () => this.setClosed(!s.closed), !s.closed && s.pts.length < 3) : null,
      it('rotate', 'Reverse direction  (R)', () => this.reverse()),
      it('layers', 'Flatten to this height', () => this.flatten()),
      it('drop', 'Drop to ground', () => this.dropToGround()),
      this.selected >= 0 ? it('trash', 'Delete this point', () => this.removeNode(this.selected), s.pts.length <= this.opts.minPoints) : null,
      h('hr'),
      it('copy', 'Copy path', () => this.copy()),
      it('import', 'Paste path', () => this.paste(), !PathWidget.clipboard),
    ];
    const extra = (this.opts.menu || []).filter((m) => !m.when || m.when(this));
    if (extra.length) { items.push(h('hr')); for (const m of extra) items.push(it(m.icon || 'sparkle', m.label, () => m.run(this))); }
    const el = h('div', { class: 'tbpw-menu', onpointerdown: (ev) => ev.stopPropagation() }, items);
    (this.ed.ui?.root || document.body).append(el);
    const r = el.getBoundingClientRect(); el.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 4)) + 'px'; el.style.top = Math.max(6, Math.min(innerHeight - r.height - 6, y + 4)) + 'px';
    this._menu = el;
    this._menuAway = (ev) => { if (this._menu && !this._menu.contains(ev.target)) this.closeMenu(); };
    setTimeout(() => addEventListener('pointerdown', this._menuAway, true), 0);
  }
  closeMenu() { if (this._menu) { this._menu.remove(); this._menu = null; removeEventListener('pointerdown', this._menuAway, true); } }
  // ---------------------------------------------------------------- DOM: path bar + node bubble
  _syncBar(force) {
    if (!this.visible || this.opts.bar === false) { if (this._bar) document.body.classList.remove('tbpw-on'); this._bar?.remove(); this._bar = null; return; }
    if (!this._bar) {
      this._bar = h('div', { class: 'tbpw-bar', onpointerdown: (e) => e.stopPropagation() }); document.body.classList.add('tbpw-on');
      (this.ed.ui?.root || document.body).append(this._bar); force = true;
    }
    if (!force) return;
    const s = this.state;
    const kids = [h('b', {}, this.opts.label)];
    if (this.drawing) {
      kids.push(h('span', { class: 'tbpw-n' }, s.pts.length + ' point' + (s.pts.length === 1 ? '' : 's') + ' · click to add · Enter to finish' + (this.opts.allowClose && s.pts.length >= 3 ? ' · click the first point to loop' : '')));
      kids.push(h('button', { class: 'tbpw-b', 'data-tip': 'Finish', 'data-key': 'Enter', onclick: () => this.finishDraw(false), html: icon('check', 15) + 'Done' }));
      kids.push(h('button', { class: 'tbpw-b', 'data-tip': 'Cancel', 'data-key': 'Esc', onclick: () => this.cancelDraw(), html: icon('close', 15) }));
    } else {
      if (this.opts.curveChips) kids.push(h('div', { class: 'tb-seg' }, CURVES.map((c) => h('button', { class: s.curve === c ? 'on' : '', 'data-tip': CURVE_LABEL[c] + ' path', onclick: () => this.setCurve(c) }, CURVE_LABEL[c]))));
      if (this.opts.allowClose) kids.push(h('button', { class: 'tbpw-b' + (s.closed ? ' on' : ''), 'data-tip': s.closed ? 'Loop: on (click to open)' : 'Loop: off (click to close)', 'data-key': 'Shift L', onclick: () => this.setClosed(!s.closed), html: icon('restart', 15) + 'Loop' }));
      kids.push(h('button', { class: 'tbpw-b', 'data-tip': 'Reverse direction', 'data-key': 'R', onclick: () => this.reverse(), html: icon('rotate', 15) }));
      kids.push(h('button', { class: 'tbpw-b', 'data-tip': 'More path actions', 'data-sub': 'Flatten, drop to ground, copy and paste (or right-click the path)', onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); this.openMenu(r.left, r.bottom + 4); }, html: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>' }));
    }
    if (!this.drawing) for (const a of this.opts.actions || []) kids.push(h('button', { class: 'tbpw-b on', 'data-tip': a.tip, onclick: () => a.run(this), html: icon(a.icon, 15) + a.label }));
    this._bar.replaceChildren(...kids);
  }
  _placeBar() {
    if (!this._bar) return;
    const r = this.ed.canvas.getBoundingClientRect();
    // under the top bar; one row lower when the Motion preview bar (body.tbm-bars) is up
    const y = this.opts.barTop != null ? r.top + this.opts.barTop : stackTop(this.ed, '.tbpw-bar');
    this._bar.style.left = Math.round(freeCenter(this.ed, y + 20) ?? r.left + r.width / 2) + 'px'; this._bar.style.top = Math.round(y) + 'px';
  }
  _syncBubble(force) {
    const i = this.selected; const show = this.visible && !this.drawing && i >= 0 && this.opts.nodeOptions;
    if (!show) { this._bubble?.remove(); this._bubble = null; this._bubbleFor = -1; return; }
    if (this._bubble && this._bubbleFor === i && !force) return;
    if (this._bubble && this._bubble.contains(document.activeElement)) return; // do not rebuild under the typing user
    this._bubble?.remove(); this._bubbleFor = i;
    const n = this.state.nodes[i] || (this.state.nodes[i] = {});
    const fields = this.opts.nodeFields || ['wait', 'speedMul', 'signal', 'name'];
    const setN = (k, v, label) => { if (v === '' || v === undefined || (k === 'wait' && !v) || (k === 'speedMul' && v === 1)) delete n[k]; else n[k] = v; this._emit(true, label); };
    const numIn = (k, d, min, max, step, label) => { const el = h('input', { type: 'number', min, max, step, value: n[k] ?? d }); el.addEventListener('change', () => { let v = parseFloat(el.value); if (!Number.isFinite(v)) v = d; v = Math.max(min, Math.min(max, v)); el.value = v; setN(k, v, label); }); return el; };
    const txtIn = (k, ph, label) => { const el = h('input', { type: 'text', value: n[k] ?? '', placeholder: ph, maxlength: 32 }); el.addEventListener('change', () => setN(k, el.value.trim(), label)); el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); e.stopPropagation(); }); return el; };
    const rows = [];
    if (fields.includes('wait')) rows.push(h('div', { class: 'tbpw-row', 'data-tip': 'Wait here', 'data-sub': 'Seconds to stop at this point before moving on' }, h('label', {}, 'Wait here (s)'), numIn('wait', 0, 0, 600, 0.25, 'Wait at point')));
    if (fields.includes('speedMul')) rows.push(h('div', { class: 'tbpw-row', 'data-tip': 'Speed after this point', 'data-sub': '1 = normal, 2 = twice as fast, 0.5 = half speed' }, h('label', {}, 'Speed here (×)'), numIn('speedMul', 1, 0.05, 20, 0.25, 'Speed at point')));
    if (fields.includes('signal')) rows.push(h('div', { class: 'tbpw-row', 'data-tip': 'Send a signal on arrival', 'data-sub': 'Pulses this signal and fires the rule trigger "arrives" with this name' }, h('label', {}, 'Send signal'), txtIn('signal', 'e.g. A', 'Point signal')));
    if (fields.includes('name')) rows.push(h('div', { class: 'tbpw-row', 'data-tip': 'Point name', 'data-sub': 'Rules can react when a mover arrives at a named point' }, h('label', {}, 'Name'), txtIn('name', 'optional', 'Point name')));
    for (const x of this.opts.nodeExtra?.(i, this.state) || []) rows.push(h('div', { class: 'tbpw-row' }, h('label', {}, x.label), x.el));
    const sharp = this.state.sharp.includes(i);
    const curved = this.state.curve !== 'line';
    this._bubble = h('div', { class: 'tbpw-bubble', onpointerdown: (e) => e.stopPropagation() },
      h('h4', {}, h('i', {}, String(i + 1)), 'Point ' + (i + 1) + (i === 0 ? ' (start)' : i === this.state.pts.length - 1 && !this.state.closed ? ' (end)' : ''), h('span', { class: 'sp' }),
        h('button', { class: 'tb-mini', 'data-tip': 'Close', html: icon('close', 13), onclick: () => this.select(-1) })),
      rows,
      h('div', { class: 'tbpw-foot' },
        curved ? h('button', { 'data-tip': sharp ? 'Make this corner smooth' : 'Make this corner sharp', 'data-sub': 'Or double-click the point', onclick: () => this.toggleSharp(i) }, sharp ? 'Smooth corner' : 'Sharp corner') : null,
        h('button', { class: 'danger', 'data-tip': 'Delete this point', 'data-key': 'Del', disabled: this.state.pts.length <= this.opts.minPoints, onclick: () => this.removeNode(i), html: icon('trash', 13) + 'Delete' })));
    (this.ed.ui?.root || document.body).append(this._bubble);
  }
  _placeBubble() {
    const b = this._bubble; if (!b) return; const q = this.state.pts[this.selected]; if (!q) return;
    const sc = screenOf(this.ed, q); const r = this.ed.canvas.getBoundingClientRect();
    if (sc.behind) { b.style.opacity = '0'; return; } b.style.opacity = '';
    const w = b.offsetWidth || 214, hh = b.offsetHeight || 150;
    const sp = freeSpan(this.ed, Math.max(r.top + 8, Math.min(r.bottom - 8, sc.y))) || { a: r.left, b: r.right };
    let x = sc.x + 22, y = sc.y - hh / 2; if (x + w > Math.min(r.right, sp.b) - 8) x = sc.x - w - 22;
    y = Math.max(r.top + 8, Math.min(r.bottom - hh - 8, y));
    b.style.left = Math.round(x) + 'px'; b.style.top = Math.round(y) + 'px';
  }
  _toast(t, k = '', ms = 1400) { try { this.ed.ui?.toast?.(t, k, ms); } catch (e) {} }
  // ---------------------------------------------------------------- 3D visuals
  setVisible(b) { this.visible = !!b; this.group.visible = this.visible; if (!b) { this.closeMenu(); if (this._bar) document.body.classList.remove('tbpw-on'); this._bar?.remove(); this._bar = null; } this._syncBubble(true); if (b) this._syncBar(true); }
  _rebuild() {
    this.dirty = false;
    const g = this.group; for (const c of [...g.children]) { g.remove(c); c.traverse((o) => { if (o.geometry && o.geometry !== SPH && o.geometry !== BOX && o.geometry !== DISC && o.geometry !== CONE && o.geometry !== RING) o.geometry.dispose(); }); }
    const s = this.state; const col = this.opts.color;
    const P = s.pts.length >= 2 ? this.path() : null; this._path = P;
    this._samples = P ? P.sample(Math.max(0.15, Math.min(0.5, P.length / 400))) : null;
    const camD = this.ed.camera.position.distanceTo(_v.set(...(s.pts[0] || [0, 0, 0]))) || 20;
    const k = Math.max(0.6, Math.min(3, camD / 22));
    if (this._samples) {
      g.add(tubeAlong(this._samples, 0.05 * k, false, mat(col, { opacity: 0.28, depthTest: false }), 21)); // seen through walls, faint
      g.add(tubeAlong(this._samples, 0.065 * k, false, mat(col, { opacity: 0.95 }), 22));
      // direction arrows every ~4 m
      const n = Math.max(1, Math.min(60, Math.floor(P.length / 4)));
      for (let i = 0; i < n; i++) {
        const sx = ((i + 0.5) / n) * P.length; const a = P.at(sx), t = P.tangentAt(sx);
        const c = new THREE.Mesh(CONE, mat(col, { opacity: 0.9 })); c.position.set(a.x, a.y, a.z); c.lookAt(a.x + t.x, a.y + t.y, a.z + t.z); c.scale.setScalar(k); c.renderOrder = 23; g.add(noPick(c));
      }
      for (const [a, b] of this.opts.warnSegments?.(this._samples) || []) { const m = tubeAlong([a, b], 0.1 * k, false, mat(0xff4040, { opacity: 0.9, depthTest: false }), 24); if (m) g.add(m); }
    }
    // rubber band while drawing
    if (this.drawing && this.cursor && s.pts.length) {
      const last = s.pts[s.pts.length - 1]; const band = tubeAlong([last, this.cursor], 0.04 * k, false, mat(0xffffff, { opacity: 0.75, depthTest: false }), 24); if (band) g.add(band);
      const cn = new THREE.Mesh(SPH, mat(0xffffff, { opacity: 0.7, depthTest: false })); cn.position.set(...this.cursor); cn.scale.setScalar(0.16 * k); cn.renderOrder = 26; g.add(noPick(cn));
      this._addStalk(g, this.cursor, k, 0xffffff);
    }
    // nodes + height stalks
    this._groundY = [];
    s.pts.forEach((q, i) => {
      const sel = i === this.selected, hov = i === this.hoverNode, first = i === 0;
      const c = sel ? 0xffb21a : hov ? 0xffffff : first ? 0x34c768 : col;
      const m = new THREE.Mesh(first ? BOX : SPH, mat(c, { opacity: 1, depthTest: false })); m.position.set(q[0], q[1], q[2]); m.scale.setScalar((sel ? 0.24 : 0.18) * k * (hov ? 1.2 : 1)); m.renderOrder = 27; g.add(noPick(m));
      const rim = new THREE.Mesh(SPH, mat(0x1c2540, { opacity: 0.55, depthTest: false })); rim.position.copy(m.position); rim.scale.setScalar(m.scale.x * 1.28); rim.renderOrder = 26; g.add(noPick(rim));
      if (s.sharp.includes(i) && s.curve !== 'line') { const r = new THREE.Mesh(RING, mat(0xffffff, { opacity: 0.9, depthTest: false })); r.position.copy(m.position); r.scale.setScalar(0.32 * k); r.rotation.x = Math.PI / 2; r.renderOrder = 27; g.add(noPick(r)); }
      if (this.drawing && first && s.pts.length >= 3 && this.hoverNode === 0) { const r = new THREE.Mesh(RING, mat(0x34c768, { opacity: 0.9, depthTest: false })); r.position.copy(m.position); r.scale.setScalar(0.45 * k); r.rotation.x = Math.PI / 2; r.renderOrder = 27; g.add(noPick(r)); }
      this._groundY[i] = this._addStalk(g, q, k, sel ? 0xffb21a : col);
    });
    // insert preview on the hovered segment
    if (this.hoverSeg && !this.drawing && !this.drag) {
      const p = this.hoverSeg.point; const m = new THREE.Mesh(SPH, mat(0xffffff, { opacity: 0.95, depthTest: false })); m.position.set(...p); m.scale.setScalar(0.13 * k); m.renderOrder = 28; g.add(noPick(m));
      const r = new THREE.Mesh(RING, mat(0xffffff, { opacity: 0.8, depthTest: false })); r.position.set(...p); r.scale.setScalar(0.26 * k); r.rotation.x = Math.PI / 2; r.renderOrder = 28; g.add(noPick(r));
    }
    // time beads
    const beads = this.opts.beads?.(s);
    if (beads?.length) {
      const im = new THREE.InstancedMesh(SPH, mat(0xffffff, { opacity: 0.9, depthTest: false }), Math.min(800, beads.length)); const mt = new THREE.Matrix4();
      for (let i = 0; i < im.count; i++) { const q = beads[i]; mt.makeScale(0.07 * k, 0.07 * k, 0.07 * k).setPosition(q[0], q[1], q[2]); im.setMatrixAt(i, mt); }
      im.renderOrder = 25; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; g.add(noPick(im));
    }
  }
  _addStalk(g, q, k, col) {
    const y0 = this._groundAt(q[0], q[2], q[1] - 0.02); const gy = y0 === null ? Math.min(0, q[1]) : y0;
    if (q[1] - gy > 0.3) {
      const st = tubeAlong([[q[0], gy, q[2]], q], 0.018 * k, false, mat(col, { opacity: 0.55, depthTest: false }), 20); if (st) g.add(st);
      const d = new THREE.Mesh(DISC, mat(col, { opacity: 0.35, depthTest: false })); d.position.set(q[0], gy + 0.03, q[2]); d.scale.setScalar(0.22 * k); d.renderOrder = 20; g.add(noPick(d));
    }
    return gy;
  }
  update() {
    if (!this.visible) return;
    if (this.dirty) this._rebuild();
    this._syncBar(false); this._placeBar(); this._syncBubble(false); this._placeBubble();
  }
  dispose() {
    this.closeMenu(); if (this._bar) document.body.classList.remove('tbpw-on'); this._bar?.remove(); this._bubble?.remove(); this._bar = this._bubble = null;
    removeEventListener('pointerdown', this._onR, true); removeEventListener('pointerup', this._onR, true);
    for (const c of [...this.group.children]) { this.group.remove(c); c.traverse((o) => { if (o.geometry && ![SPH, BOX, DISC, CONE, RING].includes(o.geometry)) o.geometry.dispose(); }); }
    this.group.parent?.remove(this.group);
  }
}
PathWidget.clipboard = null;
export default PathWidget;
