// W3-editor. Path brush, Scatter brush, Blueprint stamps and editor sounds. Mixed into Editor.prototype (see Editor.js).
// Path brush (L): click points -> centripetal Catmull-Rom spline -> the picked part repeats at arc-length intervals, its
//   local X axis along the tangent (R adds 90° steps). Enter / double-click / right-click places, Backspace removes the last
//   point, Esc cancels. One history entry per path.
// Scatter brush (K): drag to drop random picks from the "scatter mix" (palette clicks add / remove parts while the tool
//   is on) inside a circle, with jitter, random turn and ground snap. One history entry per stroke.
import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { sfx } from '../audio/Sfx.js';
import { AddParts } from './History.js';
import { defSize, partBase, footprint } from './EditorScene.js';
import { currentDrawingProps } from './PolygonLibrary.js';
import { clampScale } from '../terrain/index.js';
import { hasFixedSizes, nearestSize, sizePatch } from '../parts/sizes.js';
import { readStamps, writeStamps } from './Storage.js';
import { availableBuiltinStamps } from './stamps_builtin.js';
import { h } from './dom.js';
import { icon } from './icons.js';
// V2-06: the terrain + water tools (Terrain T, Water U, the Terrain panel) register themselves through tools/registry.js and
// panels/registry.js. They are loaded from here because Brushes.js is already part of the editor (no Editor.js edit needed).
// Safe cycle: those modules import only the hoisted `export function` helpers at the bottom of this file, at call time.
import './panels/terrainPanel.js';

const r2 = (v) => Math.round(v * 1000) / 1000;
const MAX_PATH = 2000; // editor_ux 11.1: budget, not a cap (the old 240)
const SOUND = {
  place: ['ui', 1.25, 0.45], paint: ['ui', 1.1, 0.45], delete: ['ui', 0.62, 0.5], stamp: ['pickup', 1.15, 0.4], path: ['pickup', 1.3, 0.35],
  scatter: ['ui', 1.5, 0.18], point: ['ui', 1.8, 0.22], undo: ['ui', 0.85, 0.25], redo: ['ui', 1.05, 0.25], save: ['unlock', 1.2, 0.35], tool: ['ui', 1.4, 0.15],
};
function splitYaw(deg) { deg = ((deg % 360) + 360) % 360; const rot = Math.round(deg / 90) % 4; let yaw = deg - Math.round(deg / 90) * 90; if (Math.abs(yaw) < 1e-6) yaw = 0; return { rot, yaw: r2(yaw) }; }
let uid = 0;

export const brushMethods = {
  // ---------------- sounds ----------------
  sound(kind) {
    if (this.prefs.sounds === false) return;
    const s = SOUND[kind]; if (!s) return;
    try { sfx.play(s[0], { pitch: s[1] * (0.96 + Math.random() * 0.08), volume: s[2] }); } catch (e) {}
  },
  toggleSounds() { this.prefs.sounds = this.prefs.sounds === false; this.savePrefs(); this.ui.toast(this.prefs.sounds ? 'Editor sounds on' : 'Editor sounds off', 'info', 1200); if (this.prefs.sounds) this.sound('tool'); },

  // ---------------- brush visuals ----------------
  initBrushes() {
    this.pathPts = []; this.pathSpacing = 0; this.pathFollow = true; this.pathSamples = [];
    this.scatterOpt = { radius: 3, count: 3, yaw: true, jitter: 0.15, ...(this.prefs.scatter || {}) };
    this.scatterSet = [];
    const g = new THREE.Group(); g.renderOrder = 40; this.brushGfx = g; this.scene3d.overlay.add(g);
    const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1024 * 3), 3)); lineGeo.setDrawRange(0, 0);
    this.pathLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x3fd0ff, transparent: true, opacity: 0.95, depthTest: false }));
    this.pathLine.renderOrder = 41; this.pathLine.frustumCulled = false; this.pathLine.raycast = () => {}; g.add(this.pathLine);
    this.dotGeo = new THREE.SphereGeometry(0.22, 12, 8); this.dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });
    this.dotMat2 = new THREE.MeshBasicMaterial({ color: 0x3fd0ff, depthTest: false, transparent: true });
    this.pathDots = new THREE.Group(); g.add(this.pathDots);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9b6bff, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9b6bff, transparent: true, opacity: 0.14, depthTest: false, depthWrite: false }));
    this.scatterRing = new THREE.Group(); this.scatterRing.add(ring, disc); ring.renderOrder = 41; disc.renderOrder = 40; this.scatterRing.visible = false;
    for (const o of [ring, disc]) o.raycast = () => {};
    g.add(this.scatterRing);
  },
  clearBrushGfx() { this.pathLine.geometry.setDrawRange(0, 0); this.pathDots.clear(); this.scatterRing.visible = false; },
  isBrushTool(t = this.tool) { return t === 'path' || t === 'scatter'; },

  // ---------------- path brush ----------------
  pathDefaultSpacing() {
    const def = this.def(this.placeType); if (!def) return 1;
    const part = this.placePart(), s = defSize(def, part), sc = this.placeScale;
    const [along] = footprint(def, part, s[0] * sc[0], s[2] * sc[2]);
    if (def.baseFor) return Math.max(.25, Math.ceil(along * 1000 - 1e-8) / 1000);
    if (def.category === 'items') return Math.max(1.5, along + 0.5);
    if (def.category === 'enemies' || def.category === 'powerups') return Math.max(2.5, along + 1);
    return clamp(along, 0.25, 40);
  },
  pathStep() { return this.pathSpacing > 0 ? this.pathSpacing : this.pathDefaultSpacing(); },
  setPathSpacing(v) { this.pathSpacing = clamp(Math.round(v * 4) / 4, 0.25, 40); this.refreshHover(); this.ui.schedulePanel(true); },
  // samples along the spline through pts (+ the cursor point while drawing)
  pathSamplesFor(pts) {
    if (!pts.length) return [];
    const def = this.def(this.placeType); if (!def) return [];
    const step = this.pathStep();
    const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = v.length === 1 ? null : v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v, false, 'centripetal');
    const L = curve ? curve.getLength() : 0;
    const n = Math.min(MAX_PATH, Math.floor(L / step + 1e-6) + 1);
    const out = []; const tan = new THREE.Vector3(1, 0, 0), pt = new THREE.Vector3();
    const part = this.placePart(), sz = defSize(def, part), sc = this.placeScale;
    const fx = sz[0] * sc[0], fz = sz[2] * sc[2];
    const objs = this.pathFollow && !this.alt && !this.pathOnSlice ? this.surfacePickables(null) : null;
    const offs = this.placeRot * 90 + this.placeYaw;
    for (let i = 0; i < n; i++) {
      if (curve) { const u = L > 0 ? Math.min(1, (i * step) / L) : 0; curve.getPointAt(u, pt); curve.getTangentAt(u, tan); } else pt.copy(v[0]);
      const ang = Math.hypot(tan.x, tan.z) > 1e-4 ? (Math.atan2(-tan.z, tan.x) * 180) / Math.PI : 0;
      const turn = splitYaw(ang + offs);
      let y = pt.y;
      if (objs) {
        // Each copy turns with the curve. Look under the rotated feet and
        // return the height of its pivot, which may sit above or below them.
        const sample = def.baseFor && { ...part, ...turn };
        const [ox, oy, oz] = sample ? partBase(def, sample) : [0, 0, 0];
        const [w, d] = sample ? footprint(def, sample, fx, fz) : [Math.min(fx, fz), Math.min(fx, fz)];
        const ry = this.restHeight(pt.x + ox, pt.z + oz, w, d, pt.y + oy + 1.5, null, objs);
        if (ry !== null && ry > pt.y + oy - 3) y = ry - oy;
      }
      out.push({ pos: [r2(pt.x), r2(y), r2(pt.z)], ...turn });
    }
    return out;
  },
  drawPath(pts) {
    const geo = this.pathLine.geometry; const arr = geo.attributes.position.array;
    let n = 0;
    if (pts.length >= 2) {
      const v = pts.map((p) => new THREE.Vector3(p[0], p[1] + 0.08, p[2]));
      const curve = v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v, false, 'centripetal');
      const sp = curve.getSpacedPoints(Math.min(1023, 12 * pts.length));
      for (const p of sp) { arr[n * 3] = p.x; arr[n * 3 + 1] = p.y; arr[n * 3 + 2] = p.z; n++; }
    }
    geo.attributes.position.needsUpdate = true; geo.setDrawRange(0, n); geo.computeBoundingSphere();
    const dots = this.pathDots;
    while (dots.children.length < this.pathPts.length) { const m = new THREE.Mesh(this.dotGeo, this.dotMat); m.renderOrder = 42; m.raycast = () => {}; dots.add(m); }
    while (dots.children.length > this.pathPts.length) dots.remove(dots.children[dots.children.length - 1]);
    this.pathPts.forEach((p, i) => { const d = dots.children[i]; d.position.set(p[0], p[1] + 0.1, p[2]); d.material = i === 0 ? this.dotMat2 : this.dotMat; });
  },
  pathHover() {
    const pl = this.computePlacement(this.shift || !this.snap); this.curPlacement = pl;
    const pts = pl ? [...this.pathPts, pl.pos] : [...this.pathPts];
    const cells = this.pathSamplesFor(pts); this.pathSamples = cells;
    this.scene3d.showGhosts(cells, this.maxReached(this.placeType, cells.length));
    this.drawPath(pts);
    if (pl) this.cursorWorld = pl.pos;
    const lbl = this.def(this.placeType)?.label ?? '';
    this.ui.hoverTag(this.pathPts.length ? `${cells.length} × ${lbl} · ${this.pathStep()} m apart` : 'Click to start a path', this.mouse.x, this.mouse.y, 'place');
  },
  pathClick(e) {
    const pl = this.computePlacement(this.shift || !this.snap); if (!pl) return;
    const last = this.pathPts[this.pathPts.length - 1];
    if (e.detail >= 2 && this.pathPts.length >= 2) { this.finishPath(); return; }
    if (last && Math.hypot(last[0] - pl.pos[0], last[2] - pl.pos[2]) < 0.3) return;
    if (this.pathPts.length >= 256) { this.ui.toast('That is a lot of points! Press Enter to place the path.', 'info'); return; }
    if (!this.pathPts.length) this.pathOnSlice = false;
    if (this.alt) this.pathOnSlice = true; // a point set with Alt keeps the whole line at the heights clicked
    this.pathPts.push(pl.pos); this.sound('point'); this.refreshHover(); this.ui.refreshStatus(); this.ui.schedulePanel(true);
  },
  finishPath() {
    const cells = this.pathSamplesFor(this.pathPts);
    if (this.pathPts.length < 2 || !cells.length) { this.ui.toast('Click at least two points to make a path', 'info'); return; }
    const def = this.def(this.placeType);
    if (def?.isTemplate) { this.ui.toast('Paths work with single parts, not templates or stamps', 'info'); return; }
    if (this.maxReached(this.placeType, cells.length)) { this.ui.toast(`Only ${def?.max ?? 1} ${def?.label ?? 'of this part'} allowed`, 'bad'); return; }
    const base = this.placePart();
    const added = this.addParts(cells.map((c) => ({ ...structuredClone(base), pos: c.pos, rot: c.rot, yaw: c.yaw })), `Path of ${cells.length} ${def?.label ?? 'parts'}`);
    this.pathPts = []; this.clearBrushGfx(); this.scene3d.showGhosts([]);
    if (added.length) { this.addRecent(this.placeType); this.sound('path'); this.ui.toast(`Placed a path of ${added.length} ${def?.label ?? 'parts'}`, 'good', 1400); }
    this.refreshHover(); this.ui.schedulePanel(true);
  },
  undoPathPoint() { if (!this.pathPts.length) return false; this.pathPts.pop(); this.refreshHover(); this.ui.schedulePanel(true); return true; },
  cancelPath() { if (!this.pathPts.length) return false; this.pathPts = []; this.clearBrushGfx(); this.refreshHover(); this.ui.schedulePanel(true); return true; },

  // ---------------- scatter brush ----------------
  scatterTypes() { const s = this.scatterSet.filter((id) => this.registry.getDef(id)); return s.length ? s : this.placeType && this.registry.getDef(this.placeType) ? [this.placeType] : []; },
  scatterDrawing() {
    if (this.placeType === 'polygon_decor') return this.placePart();
    const saved = this.scatterDesign;
    if (!saved) return { type: 'polygon_decor', pos: [0, 0, 0], rot: this.placeRot, yaw: this.placeYaw, scale: [1, 1, 1], props: {} };
    return { ...saved, props: currentDrawingProps(saved.props, saved.source && this.store.get(saved.source)) };
  },
  toggleScatter(id) {
    if (this.def(id)?.isTemplate) { this.ui.toast('Scatter works with single parts', 'info'); return; }
    const i = this.scatterSet.indexOf(id);
    if (i >= 0 && this.scatterSet.length > 1) { this.scatterSet.splice(i, 1); if (id === 'polygon_decor') this.scatterDesign = null; this.ui.toast('Removed ' + (this.def(id)?.label ?? id) + ' from the scatter mix', '', 1200); }
    else if (i < 0) { if (this.scatterSet.length >= 16) { this.ui.toast('The scatter mix holds up to 16 parts', 'info'); return; } this.scatterSet.push(id); if (this.scatterSet.length > 1) this.ui.toast(`Scatter mix: ${this.scatterSet.length} parts`, 'good', 1100); }
    this.ui.schedulePanel(true);
  },
  setScatterOpt(patch) { Object.assign(this.scatterOpt, patch); this.prefs.scatter = { ...this.scatterOpt }; this.savePrefs(); this.refreshHover(); },
  scatterHover() {
    this.scene3d.showGhosts([]);
    const g = this.planeHit(this.layerY); const hp = this.hitPart(true);
    const p = hp ? hp.hit.point : g; if (!p) { this.scatterRing.visible = false; return; }
    this.scatterRing.visible = true; this.scatterRing.position.set(p.x, p.y + 0.06, p.z); this.scatterRing.scale.setScalar(this.scatterOpt.radius);
    this.cursorWorld = [r2(p.x), r2(p.y), r2(p.z)];
    const n = this.scatterTypes().length;
    this.ui.hoverTag(this.ptr?.kind === 'scatter' ? `${this.ptr.added.length} scattered` : n > 1 ? `Scatter mix of ${n}` : null, this.mouse.x, this.mouse.y, 'place');
    return p;
  },
  scatterBegin() { this.ptr = { kind: 'scatter', added: [], last: null }; this.scatterDab(true); },
  scatterDab(force = false) {
    const st = this.ptr; if (!st) return;
    const c = this.scatterHover(); if (!c) return;
    const R = this.scatterOpt.radius;
    if (!force && st.last && Math.hypot(c.x - st.last.x, c.z - st.last.z) < Math.max(0.8, R * 0.55)) return;
    st.last = c.clone();
    const types = this.scatterTypes(); if (!types.length) return;
    const ex = new Set(st.added.map((p) => p.id)); const objs = this.surfacePickables(ex);
    const out = []; const counts = {};
    const centres = st.centres ||= st.added.map((p) => partBase(this.def(p.type), p));
    const near = (x, z, r) => centres.some(([cx, , cz]) => Math.hypot(cx - x, cz - z) < r);
    const drawing = types.includes('polygon_decor') && this.scatterDrawing();
    for (let k = 0; k < this.scatterOpt.count; k++) {
      const type = types[(Math.random() * types.length) | 0]; const def = this.registry.getDef(type);
      counts[type] = (counts[type] || 0) + 1; if (this.maxReached(type, counts[type])) continue;
      const brush = type === 'polygon_decor' && drawing;
      const s = defSize(def, brush || { props: {} });
      const pose = () => {
        const sm = def.scaleMode ?? 'none', j = this.scatterOpt.jitter;
        const f = sm === 'uniform' || sm === 'xyz' ? r2(clamp(1 + (Math.random() * 2 - 1) * j, 0.25, 4)) : 1;
        let scale = [f, f, f];
        const own = type === this.placeType ? this.placeScale[0] : 1;
        const size = hasFixedSizes(def) ? sizePatch(def, nearestSize(def, own * f)) : null; // a strong jitter mixes neighbouring sizes
        if (size) scale = size.scale;
        if (brush) scale = f === 1 ? [...brush.scale] : clampScale(def, brush.scale.map((v) => r2(v * f)));
        const turn = this.scatterOpt.yaw ? splitYaw(Math.random() * 360)
          : brush ? { rot: brush.rot, yaw: brush.yaw } : { rot: this.placeRot, yaw: this.placeYaw };
        return { ...turn, scale, size };
      };
      // A sampled drawing keeps its proportions. Apply the jitter and turn
      // before ground and spacing tests so they match the mesh actually placed.
      const transform = brush && pose();
      const sample = brush && { ...brush, ...transform };
      const [ox, oy, oz] = sample ? partBase(def, sample) : [0, 0, 0];
      const [w, d] = sample ? footprint(def, sample, s[0] * sample.scale[0], s[2] * sample.scale[2]) : [s[0], s[2]];
      const foot = Math.max(0.6, Math.min(w, d));
      for (let tries = 0; tries < 6; tries++) {
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * R;
        const x = r2(c.x + Math.cos(a) * rr), z = r2(c.z + Math.sin(a) * rr);
        if (near(x + ox, z + oz, foot * 0.85)) continue;
        const ground = this.restHeight(x + ox, z + oz, w * 0.5, d * 0.5, c.y + 3, ex, objs);
        if (ground !== null && ground < c.y - 4) continue;
        const y = ground === null ? c.y : ground - oy;
        const props = brush ? brush.props : type === this.placeType ? this.placeProps : {};
        const { size, ...pose1 } = transform || pose();
        const made = this.defaultProps(def, props);
        if (size) { delete made.$size; if (size.props.$size) made.$size = size.props.$size; }
        out.push({ type, pos: [x, r2(y), z], ...pose1, props: made });
        centres.push([x + ox, y + oy, z + oz]);
        break;
      }
    }
    if (!out.length) return;
    const added = this.store.addParts(out.map((p) => ({ ...p, id: null })));
    st.added.push(...added); this.sound('scatter');
  },
  scatterEnd() {
    const st = this.ptr; if (st?.kind !== 'scatter') return;
    if (st.added.length) {
      this.history.push(new AddParts(st.added.map((p) => this.store.get(p.id)).filter(Boolean), `Scatter ${st.added.length} parts`), false);
      for (const id of this.scatterTypes()) this.addRecent(id);
    }
  },

  // ---------------- blueprint stamps ----------------
  loadStamps() {
    const map = new Map(); const reg = this.registry;
    for (const s of readStamps()) {
      const parts = s.parts.filter((p) => reg.getDef(p.type));
      if (!parts.length) continue;
      try { map.set(s.id, Object.assign(this.makeTemplateDef({ ...s, parts, icon: 'stamp', color: '#ff9a2e' }, reg), { isStamp: true, userStamp: true, savedAt: s.savedAt, description: s.description || `Your stamp: ${parts.length} parts` })); } catch (e) { console.warn('[stamps] bad stamp', s.id, e); }
    }
    for (const s of availableBuiltinStamps(reg)) {
      try { map.set(s.id, Object.assign(this.makeTemplateDef(s, reg), { isStamp: true, franchise: s.franchise })); } catch (e) { console.warn('[stamps] bad builtin', s.id, e); }
    }
    this.stampDefs = map;
  },
  stampList() { return [...(this.stampDefs?.values() || [])]; },
  saveStamp(label) {
    const parts = this.selectedParts(); if (!parts.length) { this.ui.toast('Select some parts first (drag a box around them)', 'info'); return null; }
    if (parts.length > 400) { this.ui.toast('Stamps can hold up to 400 parts', 'bad'); return null; }
    const piv = this.selectionPivot(parts); const g = this.snap ? this.gridSize : 0.5;
    const ox = Math.round(piv.x / g) * g, oz = Math.round(piv.z / g) * g, oy = piv.y;
    const rel = parts.map((p) => ({ type: p.type, pos: [r2(p.pos[0] - ox), r2(p.pos[1] - oy), r2(p.pos[2] - oz)], rot: p.rot | 0, yaw: p.yaw || 0, scale: [...(p.scale || [1, 1, 1])], props: structuredClone(p.props || {}) }));
    const id = 'ustamp_' + Date.now().toString(36) + (uid++).toString(36);
    const name = String(label || '').trim().slice(0, 40) || `Stamp ${readStamps().length + 1}`;
    const list = readStamps(); list.unshift({ id, label: name, parts: rel, savedAt: Date.now() });
    if (!writeStamps(list)) this.ui.toast('Saved for this session only (storage is blocked here)', 'info', 2400);
    this.loadStamps(); this.sound('save');
    return this.stampDefs.get(id);
  },
  deleteStamp(id) { writeStamps(readStamps().filter((s) => s.id !== id)); this.loadStamps(); if (this.placeType === id) { this.placeType = null; this.setTool('select'); } this.ui.renderGrid(); },
  renameStamp(id, label) { const list = readStamps(); const s = list.find((x) => x.id === id); if (!s) return; s.label = String(label).trim().slice(0, 40) || s.label; writeStamps(list); this.loadStamps(); this.ui.renderGrid(); },
};

// =====================================================================================================================
// V2-06 shared helpers for the terrain + water tools (src/editor/tools/{sculpt,extrude,drawLand,ribbon,waterBrush}.js and
// src/editor/panels/terrainPanel.js). All are hoisted function declarations (see the import note at the top).
//   partYawR(part) / toWorldPt(part, [x,y,z]) / toLocalPt(part, [x,y,z])   part frame <-> world (scale + yaw + pos)
//   screenOf(ed, [x,y,z]) -> {x, y, ok}      nearestScreen(ed, pts, px) -> index | -1      worldPx(ed, pos, px) -> metres
//   rayAxisT(ray, origin, dir) -> t of the axis point closest to the mouse ray (handles that slide along an axis)
//   surfaceAt(ed, {exclude, water, layer}) -> {point:[x,y,z], normal:[x,y,z], id|null, onLayer}
//   snapPt(ed, p, e) snaps x / z to the grid (Shift = free)       groundBelow(ed, x, z, fromY, exclude) -> y | null
//   ov* overlay builders (lines, dots, arrows, labels, prisms), all depthTest off so handles read through terrain
//   cmdBatch(label, cmds) one undo step from several History commands       uniqueName(ed, base)
//   pointDrawer(ed, opts)   click-to-add-points with a rubber band (outline or path), close on the first point
//   nodeEditor(ed, opts)    the fallback path widget: drag nodes, Shift+drag height, click a segment to insert, Del removes
// =====================================================================================================================
export function partYawR(part) { return ((part?.rot || 0) * Math.PI) / 2 + ((part?.yaw || 0) * Math.PI) / 180; }
export function toWorldPt(part, l) {
  const s = part.scale || [1, 1, 1], a = partYawR(part), c = Math.cos(a), sn = Math.sin(a);
  const x = l[0] * s[0], y = l[1] * s[1], z = l[2] * s[2];
  return [part.pos[0] + x * c + z * sn, part.pos[1] + y, part.pos[2] - x * sn + z * c];
}
export function toLocalPt(part, w) {
  const s = part.scale || [1, 1, 1], a = partYawR(part), c = Math.cos(a), sn = Math.sin(a);
  const dx = w[0] - part.pos[0], dz = w[2] - part.pos[2];
  return [(dx * c - dz * sn) / (s[0] || 1), (w[1] - part.pos[1]) / (s[1] || 1), (dx * sn + dz * c) / (s[2] || 1)];
}
export function screenOf(ed, p) {
  const v = new THREE.Vector3(p[0], p[1], p[2]).project(ed.camera); const r = ed.canvas.getBoundingClientRect();
  return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, ok: v.z > -1 && v.z < 1 };
}
export function nearestScreen(ed, pts, px = 14) {
  let best = -1, bd = px;
  for (let i = 0; i < pts.length; i++) { if (!pts[i]) continue; const s = screenOf(ed, pts[i]); if (!s.ok) continue; const d = Math.hypot(s.x - ed.mouse.x, s.y - ed.mouse.y); if (d < bd) { bd = d; best = i; } }
  return best;
}
// distance from the mouse to segment a-b on screen, and the parameter along it
export function screenSegDist(ed, a, b) {
  const A = screenOf(ed, a), B = screenOf(ed, b); if (!A.ok || !B.ok) return { d: Infinity, t: 0 };
  const ex = B.x - A.x, ey = B.y - A.y, L2 = ex * ex + ey * ey || 1;
  const t = Math.max(0, Math.min(1, ((ed.mouse.x - A.x) * ex + (ed.mouse.y - A.y) * ey) / L2));
  return { d: Math.hypot(A.x + ex * t - ed.mouse.x, A.y + ey * t - ed.mouse.y), t };
}
export function worldPx(ed, pos, px = 10) {
  const cam = ed.camera; const d = cam.position.distanceTo(new THREE.Vector3(pos[0], pos[1], pos[2]));
  const h = ed.canvas.clientHeight || 720; return (2 * d * Math.tan(((cam.fov || 50) * Math.PI) / 360) * px) / h;
}
export function rayAxisT(ray, o, d) {
  // closest points between the mouse ray (p + s u) and the axis (o + t d); returns t
  const u = ray.direction, w0 = new THREE.Vector3(ray.origin.x - o[0], ray.origin.y - o[1], ray.origin.z - o[2]);
  const D = new THREE.Vector3(d[0], d[1], d[2]).normalize();
  const a = u.dot(u), b = u.dot(D), c = D.dot(D), dd = u.dot(w0), e = D.dot(w0); const den = a * c - b * b;
  if (Math.abs(den) < 1e-6) return e / c;
  return (a * e - b * dd) / den;
}
export function snapPt(ed, p, e) { if (e?.shiftKey || !ed.snap) return p; return [ed.snapV(p[0], 'x'), p[1], ed.snapV(p[2], 'z')]; }
// what the mouse points at: a part surface (not water / items unless asked) or the build layer
export function surfaceAt(ed, { exclude = null, water = false, layer = true } = {}) {
  ed.scene3d.partsGroup.updateMatrixWorld();
  let objs = ed.surfacePickables(exclude || null);
  if (!water) objs = objs.filter((m) => ed.def(ed.store.get(m.userData.partId)?.type)?.category !== 'water');
  objs = ed.scene3d.cullForRay(ed.raycaster.ray, objs);
  for (const h of ed.raycaster.intersectObjects(objs, true)) {
    let o = h.object; while (o && o.userData.partId === undefined) o = o.parent; if (!o || (o.visible === false && !o.userData.inJoin)) continue;
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    return { point: [h.point.x, h.point.y, h.point.z], normal: [n.x, n.y, n.z], id: o.userData.partId, onLayer: false };
  }
  if (!layer) return null;
  const p = ed.planeHit(ed.layerY); return p ? { point: [p.x, ed.layerY, p.z], normal: [0, 1, 0], id: null, onLayer: true } : null;
}
export function groundBelow(ed, x, z, fromY = 400, exclude = null) {
  return ed.restHeight(x, z, 0.05, 0.05, fromY, exclude, null, { skipWater: true });
}
export function uniqueName(ed, base) {
  const used = new Set(ed.store.parts.map((p) => p.props?.name).filter(Boolean)); if (!used.has(base)) return base;
  for (let i = 2; ; i++) if (!used.has(base + ' ' + i)) return base + ' ' + i;
}
// one undo step out of several commands (they run in order, undo in reverse)
export function cmdBatch(label, cmds) {
  return { label, cmds, do(store) { let r; for (const c of cmds) { const o = c.do(store); if (o !== undefined) r = o; } return r; }, undo(store) { for (let i = cmds.length - 1; i >= 0; i--) cmds[i].undo(store); } };
}

// ---------------- overlay builders ----------------
const OVC = { line: 0x3fd0ff, node: 0xffffff, first: 0x3fd0ff, bad: 0xff5a5a, hot: 0xffd23f, water: 0x2fb6ff, land: 0x45d6ff };
export function ovColors() { return OVC; }
export function ovGroup(ed, name = 'tb-ov') { const g = new THREE.Group(); g.name = name; g.renderOrder = 45; ed.scene3d.overlay.add(g); return g; }
export function ovClear(g) { if (!g) return; for (const c of [...g.children]) { g.remove(c); c.traverse((o) => { o.geometry?.dispose?.(); if (o.material?.userData?.ovOwn) { o.material.map?.dispose?.(); o.material.dispose(); } }); } }
export function ovDispose(g) { if (!g) return; ovClear(g); g.parent?.remove(g); }
function ovMat(color, opacity = 1, line = false) {
  const m = line ? new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false }) : new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  m.userData.ovOwn = true; return m;
}
function noPick(o) { o.traverse((c) => { c.raycast = () => {}; c.renderOrder = c.renderOrder || 46; c.frustumCulled = false; }); return o; }
export function ovLine(pts, color = OVC.line, { opacity = 0.95, closed = false, dashed = false, width = 0.11 } = {}) {
  const arr = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && arr.length > 2) arr.push(arr[0].clone());
  const geo = new THREE.BufferGeometry().setFromPoints(arr);
  let m; if (dashed) { m = new THREE.LineDashedMaterial({ color, dashSize: 0.4, gapSize: 0.3, transparent: true, opacity, depthTest: false }); m.userData.ovOwn = true; } else m = ovMat(color, opacity, true);
  const l = new THREE.Line(geo, m); if (dashed) l.computeLineDistances(); l.renderOrder = 46;
  if (dashed || !(width > 0) || arr.length < 2) return noPick(l);
  // GL lines are 1 px: add a band of crossed quads (flat + upright) so outlines read at any zoom
  const pos = []; const hw = width / 2; const v = (a) => pos.push(a.x, a.y, a.z);
  const d = new THREE.Vector3(), sd = new THREE.Vector3(), up = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
  for (let i = 0; i + 1 < arr.length; i++) {
    const a = arr[i], b = arr[i + 1]; d.subVectors(b, a); const len = d.length(); if (len < 1e-5) continue; d.divideScalar(len);
    sd.set(-d.z, 0, d.x); if (sd.lengthSq() < 1e-6) sd.set(1, 0, 0); sd.normalize(); up.crossVectors(sd, d).normalize();
    // extend a little past each end so corners close
    const ea = a.clone().addScaledVector(d, -hw * 0.9), eb = b.clone().addScaledVector(d, hw * 0.9);
    for (const n of [sd, up]) { A.copy(ea).addScaledVector(n, hw); B.copy(ea).addScaledVector(n, -hw); C.copy(eb).addScaledVector(n, -hw); D.copy(eb).addScaledVector(n, hw); v(A); v(B); v(C); v(A); v(C); v(D); }
  }
  const g = new THREE.Group(); g.add(l);
  if (pos.length) { const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const band = new THREE.Mesh(bg, ovMat(color, opacity)); band.renderOrder = 46; g.add(band); }
  return noPick(g);
}
// a flat translucent fill over a polygon at height y (preview of land / lakes)
export function ovFill(poly2, y, color = OVC.land, opacity = 0.22) {
  const shape = new THREE.Shape(poly2.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2); geo.translate(0, y, 0);
  const m = new THREE.Mesh(geo, ovMat(color, opacity)); m.renderOrder = 44; return noPick(m);
}
// a translucent prism (walls + top) between y0 and y1 over a polygon (land height / lake depth preview)
export function ovPrism(poly2, y0, y1, color = OVC.land, opacity = 0.28) {
  const g = new THREE.Group(); const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
  const pos = []; const n = poly2.length;
  for (let i = 0; i < n; i++) { const a = poly2[i], b = poly2[(i + 1) % n]; pos.push(a[0], lo, a[1], b[0], lo, b[1], b[0], hi, b[1], a[0], lo, a[1], b[0], hi, b[1], a[0], hi, a[1]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const walls = new THREE.Mesh(geo, ovMat(color, opacity * 0.8)); walls.renderOrder = 44; g.add(walls);
  g.add(ovFill(poly2, hi, color, opacity), ovLine(poly2.map(([x, z]) => [x, hi, z]), color, { closed: true }), ovLine(poly2.map(([x, z]) => [x, lo, z]), color, { closed: true, opacity: 0.6 }));
  return noPick(g);
}
const _dotGeo = () => (_dotGeo.g ||= new THREE.SphereGeometry(1, 14, 10));
export function ovDot(p, size, color = OVC.node, opacity = 1) { const m = new THREE.Mesh(_dotGeo(), ovMat(color, opacity)); m.position.set(p[0], p[1], p[2]); m.scale.setScalar(size); m.renderOrder = 48; m.raycast = () => {}; m.frustumCulled = false; return m; }
// arrow handle along dir (unit [x,y,z]) from p, length L (world)
export function ovArrow(p, dir, L, color = OVC.hot, { head = 0.28, thick = 0.06 } = {}) {
  const g = new THREE.Group(); const mat = ovMat(color, 1);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(thick * L, thick * L, L * (1 - head), 8).translate(0, (L * (1 - head)) / 2, 0), mat);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(L * head * 0.55, L * head, 14).translate(0, L * (1 - head / 2), 0), mat);
  g.add(shaft, cone); g.position.set(p[0], p[1], p[2]);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dir[0], dir[1], dir[2]).normalize());
  g.renderOrder = 49; return noPick(g);
}
export function ovRing(p, r, color = OVC.line, { y = null, opacity = 0.95, segs = 64, heightAt = null } = {}) {
  const pts = []; for (let i = 0; i <= segs; i++) { const a = (i / segs) * Math.PI * 2; const x = p[0] + Math.cos(a) * r, z = p[2] + Math.sin(a) * r; pts.push([x, heightAt ? heightAt(x, z) : y ?? p[1], z]); }
  return ovLine(pts, color, { opacity });
}
// text label (canvas sprite) that keeps a constant screen size (scale it with worldPx each frame, or pass size in metres)
export function ovLabel(text, p, { color = '#ffffff', bg = 'rgba(32,40,70,0.82)', size = 0.6 } = {}) {
  const c = document.createElement('canvas'); const g = c.getContext('2d'); const fs = 44; g.font = `900 ${fs}px Nunito, system-ui, sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 36; c.width = w; c.height = fs + 26;
  g.font = `900 ${fs}px Nunito, system-ui, sans-serif`; g.fillStyle = bg; const r = 20;
  g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, c.height, r); g.arcTo(w, c.height, 0, c.height, r); g.arcTo(0, c.height, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.fill();
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 18, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }); m.userData.ovOwn = true;
  const s = new THREE.Sprite(m); s.position.set(p[0], p[1], p[2]); s.scale.set((size * w) / c.height, size, 1); s.renderOrder = 50; s.raycast = () => {}; s.userData.aspect = w / c.height; return s;
}
export function ovLabelSize(ed, s, px = 22) { const h = worldPx(ed, [s.position.x, s.position.y, s.position.z], px); s.scale.set(h * (s.userData.aspect || 3), h, 1); }

// smooth / straight preview polyline through points (centripetal Catmull-Rom like the ribbon and motion paths)
export function curvePts(pts, { closed = false, smooth = true, per = 10 } = {}) {
  if (pts.length < 2) return pts.map((p) => [...p]);
  if (!smooth || pts.length < 3) return closed ? [...pts.map((p) => [...p]), [...pts[0]]] : pts.map((p) => [...p]);
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, 'centripetal');
  return c.getSpacedPoints(Math.min(2000, per * pts.length)).map((v) => [v.x, v.y, v.z]);
}

// ---------------- point drawer: click points to draw an outline (closed) or a path ----------------
// opts: { closed: true (outline: click the first point to finish) | false (path), pointAt(e) -> [x,y,z] | null, color,
//         minPts (3 outline / 2 path), maxPts 256, smooth (path preview), flatY (outline: every point at the first point's height),
//         validate(pts) -> null | 'reason' }
export function pointDrawer(ed, opts = {}) {
  const closedShape = opts.closed !== false; const minPts = opts.minPts ?? (closedShape ? 3 : 2); const maxPts = opts.maxPts ?? 256;
  const g = ovGroup(ed, 'tb-drawer'); const color = opts.color ?? OVC.line;
  const st = { pts: [], hover: null, nearFirst: false, bad: null };
  const draw = () => {
    ovClear(g);
    const pts = st.pts; const live = st.hover && !st.nearFirst ? [...pts, st.hover] : !closedShape && st.nearFirst ? [...pts, pts[0]] : [...pts];
    const col = st.bad ? OVC.bad : color;
    if (live.length >= 2) {
      const line = closedShape ? live : curvePts(live, { smooth: opts.smooth !== false });
      g.add(ovLine(line.map((p) => [p[0], p[1] + 0.06, p[2]]), col));
      if (closedShape && live.length >= 3) g.add(ovLine([live[live.length - 1], live[0]].map((p) => [p[0], p[1] + 0.06, p[2]]), col, { opacity: 0.45, dashed: true }));
      if (closedShape && live.length >= 3 && !st.bad) g.add(ovFill(live.map((p) => [p[0], p[2]]), live[0][1] + 0.04, col, 0.16));
    }
    pts.forEach((p, i) => g.add(ovDot([p[0], p[1] + 0.06, p[2]], worldPx(ed, p, i === 0 && st.nearFirst ? 9 : 6), i === 0 ? (st.nearFirst ? OVC.hot : OVC.first) : OVC.node)));
    if (st.hover && !st.nearFirst) g.add(ovDot([st.hover[0], st.hover[1] + 0.06, st.hover[2]], worldPx(ed, st.hover, 5), col, 0.8));
  };
  const api = {
    get pts() { return st.pts; }, get count() { return st.pts.length; }, get bad() { return st.bad; }, get nearFirst() { return st.nearFirst; },
    hover(e) {
      let p = opts.pointAt(e); if (p && opts.flatY && st.pts.length) p = [p[0], st.pts[0][1], p[2]];
      st.hover = p; st.nearFirst = (closedShape ? st.pts.length >= minPts : opts.allowClose && st.pts.length >= 3) && nearestScreen(ed, [st.pts[0]], 13) === 0;
      st.bad = opts.validate && p ? opts.validate(st.nearFirst ? st.pts : [...st.pts, p]) : null;
      draw(); return p;
    },
    // returns 'added' | 'closed' | 'finished' (path double-click) | null
    click(e) {
      if (st.nearFirst) return closedShape ? (api.canFinish() ? 'closed' : null) : 'closed';
      const now = performance.now(), lc = st.lastClick; st.lastClick = { t: now, x: ed.mouse.x, y: ed.mouse.y };
      const dbl = (e?.detail >= 2) || (lc && now - lc.t < 420 && Math.hypot(lc.x - ed.mouse.x, lc.y - ed.mouse.y) < 8);
      if (!closedShape && dbl && st.pts.length >= minPts) { st.lastClick = null; return 'finished'; }
      let p = opts.pointAt(e); if (!p) return null; if (opts.flatY && st.pts.length) p = [p[0], st.pts[0][1], p[2]];
      const last = st.pts[st.pts.length - 1]; if (last && Math.hypot(last[0] - p[0], last[1] - p[1], last[2] - p[2]) < 0.2) return null;
      if (st.pts.length >= maxPts) { ed.ui.toast('That is plenty of points: press Enter to finish', 'info', 1600); return null; }
      st.pts.push(p); ed.sound?.('point'); draw(); return 'added';
    },
    canFinish() { return st.pts.length >= minPts && !(opts.validate && opts.validate(st.pts)); },
    reason() { return st.pts.length < minPts ? `Click at least ${minPts} points` : opts.validate?.(st.pts) || ''; },
    undo() { if (!st.pts.length) return false; st.pts.pop(); draw(); return true; },
    set(pts) { st.pts = pts.map((p) => [...p]); draw(); },
    reset() { st.pts = []; st.hover = null; st.nearFirst = false; st.bad = null; ovClear(g); },
    redraw: draw,
    dispose() { ovDispose(g); },
  };
  return api;
}

// ---------------- node editor (fallback path widget; see pathWidgetFor in tools/ribbon.js) ----------------
// opts: { pts: world [[x,y,z]], closed, kind: 'outline' (all nodes share one height) | 'path', color, minPts,
//   onChange(pts, closed) (live, during drags), onCommit(pts, closed, label) (end of a gesture: one undo step),
//   widths?: number[] (world metres; side dots drag the width), onWidth(i, w) live, onSelect(i) }
export function nodeEditor(ed, opts = {}) {
  const g = ovGroup(ed, 'tb-nodes'); const outline = opts.kind === 'outline'; const minPts = opts.minPts ?? (outline ? 3 : 2);
  const st = { pts: (opts.pts || []).map((p) => [...p]), closed: !!opts.closed || outline, sel: -1, hot: -1, hotSeg: -1, hotW: -1, drag: null, widths: opts.widths ? [...opts.widths] : null };
  const color = opts.color ?? OVC.line;
  const frameAt = (i) => { // horizontal right vector at node i (for width dots)
    const n = st.pts.length; const a = st.pts[Math.max(0, i - 1)], b = st.pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[2] - a[2]; if (st.closed && n > 2) { const pa = st.pts[(i - 1 + n) % n], pb = st.pts[(i + 1) % n]; tx = pb[0] - pa[0]; tz = pb[2] - pa[2]; }
    const l = Math.hypot(tx, tz) || 1; return [tz / l, 0, -tx / l];
  };
  const widthDots = () => (st.widths ? st.pts.map((p, i) => { const r = frameAt(i), w = (st.widths[i] ?? st.widths[0] ?? 4) / 2; return [p[0] + r[0] * w, p[1] + 0.05, p[2] + r[2] * w]; }) : []);
  const draw = () => {
    ovClear(g); const pts = st.pts; if (!pts.length) return;
    const line = outline ? pts : curvePts(pts, { closed: st.closed, smooth: opts.smooth !== false });
    g.add(ovLine(line.map((p) => [p[0], p[1] + 0.07, p[2]]), color, { closed: outline }));
    if (st.hotSeg >= 0 && st.drag == null) { const a = pts[st.hotSeg], b = pts[(st.hotSeg + 1) % pts.length]; g.add(ovLine([a, b].map((p) => [p[0], p[1] + 0.09, p[2]]), OVC.hot)); }
    pts.forEach((p, i) => {
      const on = i === st.sel || i === st.hot; g.add(ovDot([p[0], p[1] + 0.07, p[2]], worldPx(ed, p, on ? 8 : 6), i === st.sel ? OVC.hot : i === st.hot ? 0xfff2a8 : OVC.node));
      if (!outline) { const gy = groundBelow(ed, p[0], p[2], p[1] - 0.05); if (gy !== null && p[1] - gy > 0.4) g.add(ovLine([[p[0], gy, p[2]], [p[0], p[1], p[2]]], 0xffffff, { opacity: 0.4, dashed: true })); }
    });
    widthDots().forEach((q, i) => g.add(ovDot(q, worldPx(ed, q, i === st.hotW ? 7 : 5), 0x9b6bff)));
  };
  const planeY = (y) => ed.planeHit(y);
  const api = {
    get pts() { return st.pts; }, get closed() { return st.closed; }, get sel() { return st.sel; }, get dragging() { return !!st.drag; }, get widths() { return st.widths; },
    set(pts, closed = st.closed, widths = st.widths) { st.pts = pts.map((p) => [...p]); st.closed = closed || outline; st.widths = widths ? [...widths] : null; if (st.sel >= st.pts.length) st.sel = -1; draw(); },
    select(i) { st.sel = i; opts.onSelect?.(i); draw(); },
    hover() {
      if (st.drag) return true;
      st.hotW = st.widths ? nearestScreen(ed, widthDots(), 11) : -1;
      st.hot = st.hotW >= 0 ? -1 : nearestScreen(ed, st.pts, 12); st.hotSeg = -1;
      if (st.hot < 0 && st.hotW < 0) { let bd = 9; const n = st.pts.length, segs = st.closed ? n : n - 1; for (let i = 0; i < segs; i++) { const r = screenSegDist(ed, st.pts[i], st.pts[(i + 1) % n]); if (r.d < bd && r.t > 0.08 && r.t < 0.92) { bd = r.d; st.hotSeg = i; } } }
      draw(); ed.canvas.style.cursor = st.hot >= 0 || st.hotW >= 0 ? 'grab' : st.hotSeg >= 0 ? 'copy' : '';
      return st.hot >= 0 || st.hotSeg >= 0 || st.hotW >= 0;
    },
    // returns true when the editor consumed the press
    down(e) {
      api.hover();
      if (st.hotW >= 0) { st.drag = { kind: 'w', i: st.hotW, moved: false }; return true; }
      if (st.hot >= 0) {
        const p = st.pts[st.hot]; st.sel = st.hot; opts.onSelect?.(st.sel);
        st.drag = { kind: e.shiftKey && !outline ? 'y' : 'xz', i: st.hot, y: p[1], moved: false, start: [...p], grab: planeY(p[1]), mouseY: ed.mouse.y };
        if (e.detail >= 2 && !outline) { st.drag = null; opts.onToggleSharp?.(st.hot); }
        draw(); return true;
      }
      if (st.hotSeg >= 0) {
        const i = st.hotSeg, a = st.pts[i], b = st.pts[(i + 1) % st.pts.length]; const r = screenSegDist(ed, a, b);
        let p = a.map((v, k) => v + (b[k] - v) * r.t); const hit = planeY(p[1]); if (hit) p = [hit.x, p[1], hit.z];
        st.pts.splice(i + 1, 0, snapPt(ed, p, e)); if (st.widths) st.widths.splice(i + 1, 0, ((st.widths[i] ?? 4) + (st.widths[(i + 1) % st.widths.length] ?? 4)) / 2);
        st.sel = i + 1; opts.onSelect?.(st.sel); st.drag = { kind: 'xz', i: i + 1, y: p[1], moved: true, start: [...p], grab: planeY(p[1]), inserted: true };
        opts.onChange?.(st.pts, st.closed); draw(); return true;
      }
      return false;
    },
    move(e) {
      const d = st.drag; if (!d) return false;
      if (d.kind === 'w') {
        const p = st.pts[d.i], r = frameAt(d.i); const t = rayAxisT(ed.raycaster.ray, [p[0], p[1], p[2]], r);
        let w = Math.max(0.4, Math.abs(t) * 2); if (ed.snap && !e.shiftKey) w = Math.max(0.5, Math.round(w * 2) / 2);
        st.widths[d.i] = +w.toFixed(2); d.moved = true; opts.onWidth?.(d.i, st.widths[d.i]); draw(); return true;
      }
      const p = st.pts[d.i];
      if (d.kind === 'y') {
        const t = rayAxisT(ed.raycaster.ray, d.start, [0, 1, 0]); let y = d.start[1] + t; if (ed.snap && !e.altKey) y = Math.round(y * 4) / 4;
        p[1] = +y.toFixed(3);
      } else {
        const hit = planeY(d.y); if (!hit || !d.grab) return true;
        let q = [d.start[0] + hit.x - d.grab.x, d.y, d.start[2] + hit.z - d.grab.z]; q = snapPt(ed, q, e);
        if (!outline && opts.followGround && !e.ctrlKey) { const gy = groundBelow(ed, q[0], q[2], d.y + 3); if (gy !== null && Math.abs(gy + (opts.hover ?? 0) - d.y) < 3) q[1] = +(gy + (opts.hover ?? 0)).toFixed(3); }
        p[0] = +q[0].toFixed(3); p[2] = +q[2].toFixed(3); p[1] = q[1];
      }
      d.moved = true; opts.onChange?.(st.pts, st.closed); draw(); return true;
    },
    up() {
      const d = st.drag; st.drag = null; if (!d) return false;
      if (d.moved) opts.onCommit?.(st.pts, st.closed, d.kind === 'w' ? 'Width' : d.inserted ? 'Add point' : d.kind === 'y' ? 'Point height' : 'Move point');
      draw(); return true;
    },
    // Delete / Backspace removes the selected node; R reverses; returns true when used
    key(e) {
      if ((e.code === 'Delete' || e.code === 'Backspace') && st.sel >= 0) {
        if (st.pts.length <= minPts) { ed.ui.toast(`A ${outline ? 'shape' : 'path'} needs at least ${minPts} points`, 'info', 1400); return true; }
        st.pts.splice(st.sel, 1); st.widths?.splice(st.sel, 1); st.sel = Math.min(st.sel, st.pts.length - 1); opts.onCommit?.(st.pts, st.closed, 'Remove point'); draw(); return true;
      }
      if (e.code === 'KeyR' && !outline && !e.shiftKey) { st.pts.reverse(); st.widths?.reverse(); st.sel = st.sel >= 0 ? st.pts.length - 1 - st.sel : -1; opts.onCommit?.(st.pts, st.closed, 'Reverse path'); draw(); return true; }
      return false;
    },
    redraw: draw,
    dispose() { ovDispose(g); ed.canvas.style.cursor = ''; },
  };
  draw();
  return api;
}

// ---------------- small panel widgets (Terrain panel sections) ----------------
export function uiSec(title, ...kids) { return h('div', { class: 'tb-sec tbt-sec' }, title ? h('div', { class: 'tb-sec-title' }, title) : null, ...kids); }
export function uiTip(html) { return h('div', { class: 'tb-tipcard tbt-tip', html: icon('sparkle', 18) + '<div>' + html + '</div>' }); }
// slider row: soft range for the slider, typed values up to hard; onInput live, onCommit at the end
export function uiSlider(label, value, { soft = [0, 1], hard = soft, step = 0.1, unit = '', tip = '', onInput, onCommit } = {}) {
  const fmt = (v) => (+(+v).toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)).toString();
  const lo = Math.min(soft[0], value), hi = Math.max(soft[1], value);
  const num = h('input', { class: 'tb-num tbt-num', type: 'number', step, value: fmt(value) });
  const rng = h('input', { class: 'tb-range', type: 'range', min: lo, max: hi, step, value });
  const clampH = (v) => Math.min(hard[1], Math.max(hard[0], v));
  rng.addEventListener('input', () => { num.value = fmt(rng.value); onInput?.(+rng.value); });
  rng.addEventListener('change', () => onCommit?.(+rng.value));
  num.addEventListener('change', () => { let v = +num.value; if (!Number.isFinite(v)) v = value; const c = clampH(v); if (c !== v) { num.animate([{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }], { duration: 180 }); } num.value = fmt(c); if (c > +rng.max) rng.max = c; if (c < +rng.min) rng.min = c; rng.value = c; onInput?.(c); onCommit?.(c); });
  const row = h('div', { class: 'tb-row tbt-slider' }, h('label', tip ? { 'data-tip': label, 'data-sub': tip } : {}, label), h('div', { class: 'tb-ctl' }, rng, num, unit ? h('span', { class: 'tbt-unit' }, unit) : null));
  row.set = (v) => { if (document.activeElement === num) return; num.value = fmt(v); if (v > +rng.max) rng.max = v; rng.value = v; };
  return row;
}
// chip row: options [{id, label, tip, key, icon}] ; current id ; onPick(id)
export function uiChips(options, cur, onPick, { label = '', cls = '' } = {}) {
  const box = h('div', { class: 'tbt-chips ' + cls }, options.map((o) => h('button', { class: 'tbt-chip' + (o.id === cur ? ' on' : ''), 'data-tip': o.tip || o.label, 'data-key': o.key || null, 'data-sub': o.sub || null, style: o.color ? { '--c': o.color } : null, onclick: () => onPick(o.id) }, o.icon ? h('span', { class: 'tbt-ci', html: o.icon }) : null, h('span', {}, o.label), o.key ? h('kbd', {}, o.key) : null)));
  return label ? h('div', { class: 'tb-row tbt-chiprow' }, h('label', {}, label), h('div', { class: 'tb-ctl' }, box)) : box;
}
// big cards (brushes, profiles, water modes): [{id, label, key, tip, glyph}] where glyph is an inline svg / emoji-free text
export function uiCards(options, cur, onPick, cls = '') {
  return h('div', { class: 'tbt-cards ' + cls }, options.map((o) => h('button', { class: 'tbt-card' + (o.id === cur ? ' on' : ''), 'data-tip': o.label, 'data-sub': o.tip || null, 'data-key': o.key || null, onclick: () => onPick(o.id) },
    h('span', { class: 'tbt-glyph', html: o.glyph || '' }), h('span', { class: 'tbt-clbl' }, o.label), o.key ? h('kbd', {}, o.key) : null)));
}
export function uiToggle(label, on, onFlip, tip = '') {
  const t = h('button', { class: 'tb-toggle' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: () => onFlip(!on) });
  return h('div', { class: 'tb-row tb-row-toggle' }, h('label', tip ? { 'data-tip': label, 'data-sub': tip } : {}, label), h('div', { class: 'tb-ctl' }, t));
}
export function uiButton(label, onClick, { iconName = null, tip = '', primary = false, key = null, cls = '' } = {}) {
  return h('button', { class: 'tb-act tbt-btn ' + (primary ? 'primary ' : '') + cls, 'data-tip': tip || label, 'data-key': key, onclick: onClick }, iconName ? h('span', { html: icon(iconName, 16) }) : null, label);
}
