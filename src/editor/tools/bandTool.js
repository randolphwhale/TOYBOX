// The 2D Path tool: draw the line Lad runs along, bend it by its points, and go and build along it (bands/build.js).
// Installed by the Editor (bandTools(ed)); the tool, its command, and the path's own section in the piece settings.
import { transformPts } from '../../motion/Path.js';
import { BAND_TYPE, bandSpecOf } from '../../motion/Band.js';
import { registerTool, registerCommand } from './registry.js';
import { registerPropSection } from '../PropsPanel.js';
import { PathWidget } from './pathWidget.js';
import { AddParts, Batch, PatchParts, RemoveParts, ReplaceLevel, xform } from '../History.js';
import { keepBands } from '../bands/keep.js';
import { buildAlong, leaveBuild, building } from '../bands/build.js';
import { bendable, asPathLand, canConvert, convertTo2dPaths } from '../bands/convert.js';
import { h, svg } from '../dom.js';

const r3 = (v) => Math.round(v * 1000) / 1000, LIVE = 90; // ms between live redraws of a level that follows its path
const btn = (iconName, label, onclick, primary = false) => h('button', { class: 'tb-act' + (primary ? ' primary' : ''), style: { width: '100%', marginTop: '8px' }, onclick }, svg(iconName, 17), label);

class BandTool {
  constructor(ed) { this.ed = ed; this.K = keepBands(ed); this.widget = null; this.id = null; this.drawing = false; this.before = null; this.t = 0; this.sig = ''; }
  get active() { return this.ed.tool === 'band'; }
  // the path being worked on: the selected one, or the only one
  target() {
    const sel = this.ed.selectedParts().find((p) => p.type === BAND_TYPE); if (sel) return sel.id;
    if (this.id && this.K.path(this.id)) return this.id; const all = this.K.paths(); return all.length ? all[0].id : null;
  }
  activate() { const id = this.want ?? this.target(); this.want = null; if (building(this.ed)) leaveBuild(this.ed, false); if (id) this.bind(id); else this.draw(); }
  deactivate() { this.drop(); this.drawing = false; }
  drop() { if (this.before) this.commit(null, 'Bend the path'); this.widget?.dispose(); this.widget = null; }
  shape(id) { this.id = this.want = id; if (this.active) { this.bind(id); return; } this.ed.setTool('band'); const b = this.K.path(id)?.band; if (b) { const m = b.pos(b.length / 2); this.ed.cam.flyTo({ x: m.x, y: this.ed.store.get(id).pos[1], z: m.z, isVector3: true }, Math.min(60, b.length / 3)); this.ed.cam.goalPitch = 0.95; } }
  build(id) { const s = this.K.path(id); if (!s) return; if (this.active) this.ed.setTool('select'); buildAlong(this.ed, id); }
  stateOf(part) { const s = bandSpecOf(part), y = part.pos[1]; return { pts: s.pts.map((p) => [p[0], y, p[1]]), closed: s.closed, curve: s.curve, radius: s.radius ?? 6 }; }
  bind(id) {
    this.drop(); const part = this.ed.store.get(id); if (!part) return; this.id = id; this.drawing = false; this.ed.setSelection([id]);
    this.widget = new PathWidget(this.ed, { label: this.K.path(id)?.name || '2D Path', color: 0x2f8cff, minPoints: 2, allowClose: true, nodeOptions: false, curveChips: false, place: 'plane', planeY: part.pos[1], exclude: new Set([id]),
      actions: [{ label: 'Build along it', icon: 'land', tip: 'Go and stand beside the path, and put ground and pieces on it', run: () => this.build(id) }],
      onChange: (st, info) => this.change(st, info) });
    this.widget.setState(this.stateOf(part)); this.sig = JSON.stringify(bandSpecOf(part)); this.ed.ui?.schedulePanel?.(true); this.ed.ui?.refreshStatus?.();
  }
  // a level, or areas of it, made 2D the older way -> 2D Paths; one step to undo
  canConvert() { return canConvert(this.ed.store.getLevel()); }
  convert() {
    const can = this.canConvert(), ed = this.ed; if (!can.level && !can.zones) { ed.ui.toast('There is no other 2D view in this level to turn into a path.', 'info'); return; }
    const before = ed.store.getLevel(), r = convertTo2dPaths(before); ed.history.push(new ReplaceLevel(before, r.level, 'Turn into a 2D path'));
    ed.ui.toast(`${r.paths.length > 1 ? r.paths.length + ' paths' : 'The path'} now ${r.paths.length > 1 ? 'run' : 'runs'} where the 2D view ran, with ${r.attached} pieces on ${r.paths.length > 1 ? 'them' : 'it'}. Drag a point to bend ${r.paths.length > 1 ? 'one' : 'it'}.${r.kept.length ? ' ' + r.kept.join('. ') + '.' : ''}`, 'good', 5200);
    this.shape(r.paths[0].id);
  }
  straight(id) { const name = this.K.path(id)?.name; return this.ed.store.parts.filter((p) => p.props?.$on?.path === name && bendable(p)); }
  bendGround(id) {
    const path = this.K.path(id), old = this.straight(id); if (!path || !old.length) return; const now = old.map((p) => asPathLand(p, path));
    this.ed.history.push(new Batch([new RemoveParts(old), new AddParts(now)], 'Ground that bends')); this.ed.setSelection([id]); this.ed.ui.toast(`${old.length} block${old.length > 1 ? 's' : ''} of ground now ${old.length > 1 ? 'bend' : 'bends'} with the path.`, 'good');
  }
  draw() {
    this.drop(); this.drawing = true; this.ed.clearSelection();
    this.widget = new PathWidget(this.ed, { label: 'New 2D path', color: 0x2f8cff, minPoints: 2, allowClose: true, nodeOptions: false, curveChips: false, place: 'plane', planeY: this.ed.layerY,
      onFinish: (st) => this.finish(st), onCancel: () => { this.drawing = false; this.ed.setTool('select'); } });
    this.widget.startDraw(null); this.ed.ui?.schedulePanel?.(true); this.ed.ui?.refreshStatus?.();
  }
  finish(st) {
    this.drawing = false; const o = st.pts[0].map(r3), ed = this.ed;
    const props = { ...ed.defaultProps(ed.def(BAND_TYPE)), closed: !!st.closed, $path: { pts: st.pts.map((q) => [r3(q[0] - o[0]), 0, r3(q[2] - o[2])]) } };
    const [part] = ed.addParts([{ type: BAND_TYPE, pos: o, rot: 0, yaw: 0, scale: [1, 1, 1], props }], 'Draw a 2D path');
    if (part) { this.bind(part.id); ed.ui.toast('That is the way he will run. Drag its points to bend it, then build along it.', 'good', 3200); }
  }
  patchFrom(st) {
    const part = this.ed.store.get(this.id), o = st.pts[0], yaw = (((+part.rot || 0) * 90 + (+part.yaw || 0)) * Math.PI) / 180;
    const local = transformPts(st.pts.map((q) => [q[0] - o[0], 0, q[2] - o[2]]), [0, 0, 0], -yaw).map((q) => [r3(q[0]), 0, r3(q[2])]);
    return { pos: [r3(o[0]), part.pos[1], r3(o[2])], props: { closed: !!st.closed, $path: { pts: local } } };
  }
  change(st, info) {
    const part = this.ed.store.get(this.id); if (!part) return; this.before ||= xform(part); this.state = st;
    if (info.final) this.commit(st, info.label); else if (performance.now() - this.t > LIVE) { this.ed.store.patchParts([{ id: this.id, patch: this.patchFrom(st) }]); this.t = performance.now(); }
  }
  commit(st, label) {
    const before = this.before; this.before = null; if (!before || !this.ed.store.get(this.id)) return;
    if (st) this.ed.store.patchParts([{ id: this.id, patch: this.patchFrom(st) }]);
    const after = xform(this.ed.store.get(this.id)); if (JSON.stringify(after) !== JSON.stringify(before)) this.ed.history.push(new PatchParts([{ id: this.id, patch: before }], [{ id: this.id, patch: after }], label || 'Bend the path'), false);
    this.sig = JSON.stringify(bandSpecOf(this.ed.store.get(this.id)));
  }
  update(dt) {
    if (!this.drawing && this.widget && !this.widget.drag && !this.before) { // undo, another panel, or a deleted path
      const part = this.ed.store.get(this.id); if (!part) { this.id = null; this.activate(); return; }
      const sel = this.ed.selectedParts().find((p) => p.type === BAND_TYPE && p.id !== this.id); if (sel) { this.bind(sel.id); return; }
      const sig = JSON.stringify(bandSpecOf(part)); if (sig !== this.sig) { this.sig = sig; this.widget.setState(this.stateOf(part)); }
    }
    this.widget?.update(dt);
  }
  down(e) {
    if (this.widget?.pointerDown(e) || this.drawing) return;
    const hp = this.ed.hitPart(), p = hp && this.ed.store.get(hp.id); if (p?.type === BAND_TYPE && p.id !== this.id) this.bind(p.id);
  }
  key(e) { if (e.code === 'KeyR') { this.turnRound(); return true; } return !!this.widget?.keyDown(e); }
  turnRound() { if (this.widget && !this.drawing) this.widget.reverse(); }
  panel({ kids }) {
    const ed = this.ed, path = !this.drawing && this.K.path(this.id);
    kids.push(h('div', { class: 'tb-tipcard' }, h('div', {}, path
      ? 'Drag a point to bend the path. Click the line to add a point. What is built on it goes with it.'
      : 'Click on the ground, point after point. Lad runs along the line in 2D, from the first point to the last, and the camera swings round every bend with him. It may loop round and cross itself. Press Enter to finish.')));
    if (path) kids.push(btn('land', 'Build along it', () => this.build(this.id), true), btn('restart', 'Run the other way', () => this.turnRound()), btn('sliders', 'Its settings', () => { const id = this.id; ed.setTool('select'); ed.setSelection([id]); }), btn('pathBrush', 'Draw another path', () => this.draw()));
  }
}

let shared = false;
export function bandTools(ed) {
  if (ed.bandTool) return ed.bandTool; const T = ed.bandTool = new BandTool(ed);
  ed.onAction?.((type) => { if (type === 'edit' && ed.bandBack) { const b = ed.bandBack; ed.bandBack = null; if (T.K.path(b.id)) buildAlong(ed, b.id, b.s); } if (type === 'leave' && building(ed)) { ed.bandBack = { id: building(ed).id, s: building(ed).s }; leaveBuild(ed, true); } });
  ed.store.on('added', (parts) => { const p = parts.length === 1 && parts[0]; if (p && p.type === BAND_TYPE && ed.active && ed.tool === 'place') setTimeout(() => { if (ed.store.get(p.id)) T.shape(p.id); }, 0); }); // one put down from the palette: straight to its points
  if (shared) return T; shared = true;
  registerTool({ id: 'band', label: '2D Path', icon: 'pathBrush', color: '#2f8cff', order: 12, tip: '2D Path: draw the line Lad runs along in 2D, with bends, loops and crossings', keywords: '2d 2.5d side scroller path curve bend loop band spiral lane',
    activate: (e) => bandTools(e).activate(), deactivate: (e) => bandTools(e).deactivate(), update: (dt, e) => bandTools(e).update(dt),
    onPointerDown: (e, d) => bandTools(d).down(e), onPointerMove: (e, d) => bandTools(d).widget?.pointerMove(e), onPointerUp: (e, d) => bandTools(d).widget?.pointerUp(e),
    onHover: (d) => { d.canvas.style.cursor = bandTools(d).widget?.hover() || 'default'; }, onKey: (e, d) => bandTools(d).key(e), panel: (c) => bandTools(c.ed).panel(c),
    hint: (d) => (bandTools(d).drawing ? '<b>Click</b> to add points · <kbd>Enter</kbd> or double-click to finish · click the first point to make a loop' : '<b>Drag</b> points to bend the path · click the line to add one · <kbd>Del</kbd> removes it · <kbd>R</kbd> run the other way'),
    help: [['Bend a 2D path', 'Drag a point'], ['Add a point', 'Click the line']] });
  registerCommand({ id: 'view.band', label: 'Draw a 2D path (bends, loops, spirals)', group: 'View', icon: 'pathBrush', keywords: '2d 2.5d side scroller path band curve', tip: 'The line Lad runs along in 2D', run: (d) => { const t = bandTools(d); if (t.active) t.draw(); else { d.setTool('band'); t.draw(); } } });
  registerCommand({ id: 'view.toBand', label: 'Turn the 2D view into a 2D path', group: 'View', icon: 'pathBrush', keywords: 'convert side scroller view zone lane path bend 2d 2.5d', tip: 'The Side-scroller view, or side View Zones, become paths you can bend', run: (d) => bandTools(d).convert() });
  registerPropSection({ id: 'band', title: '2D Path', icon: 'pathBrush', order: 1, color: '#2f8cff', isOn: () => true, appliesTo: (c) => !c.multi && c.parts.length === 1 && (c.parts[0].type === BAND_TYPE || !!c.ed.bands?.recOf(c.parts[0])),
    summary: (c) => { const p = c.parts[0], K = c.ed.bands; if (p.type === BAND_TYPE) return Math.round(K.path(p.id)?.band.length || 0) + ' m'; const r = K.recOf(p); return `${r.path}, ${Math.round(r.s)} m`; },
    render(el, c) {
      const p = c.parts[0], T2 = bandTools(c.ed), K = T2.K;
      if (p.type === BAND_TYPE) { el.append(btn('land', 'Build along it', () => T2.build(p.id), true), ...(T2.active ? [btn('restart', 'Run the other way', () => T2.turnRound()), btn('plus', 'Draw another path', () => T2.draw())] : [btn('pathBrush', 'Bend it', () => T2.shape(p.id))])); const n = T2.straight(p.id).length; if (n) el.append(btn('land', `Make its ground bend (${n})`, () => T2.bendGround(p.id)), h('p', { class: 'tb-xnote' }, 'Straight blocks on the path become Path Land of the same size, which follows its bends.')); return; }
      const rec = K.recOf(p), path = K.path(rec.path); el.append(h('p', { class: 'tb-xnote' }, path ? `Stands on “${rec.path}”, ${Math.round(rec.s)} m along. It goes with the path when that is bent.` : `Its path “${rec.path}” is gone. It stays as it is.`));
      if (path) el.append(btn('eye', 'See it from the path', () => { const id = p.id; if (T2.active) c.ed.setTool('select'); buildAlong(c.ed, path.id, rec.s); c.ed.setSelection([id]); }));
      el.append(btn('unlink', 'Take it off the path', () => c.ed.history.push(new PatchParts([{ id: p.id, patch: xform(p) }], [{ id: p.id, patch: K.free(p) }], 'Take off the path'))));
    } });
  return T;
}
