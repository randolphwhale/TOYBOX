// Placing a new piece without fighting the pointer, and moving the slice (the yellow work grid).
//   Arrow keys      while a piece is ready to place: move it one grid step across the view, wherever that is. It ignores surfaces.
//                   Shift + up / down (or PgUp / PgDn) moves it up / down, Alt makes any of these 0.1 m, Enter or a click places it.
//                   Moving the mouse hands the piece back to the pointer.
//   Alt (held)      the pointer places strictly on the current slice, whatever piece is in the way ("on X" is ignored).
//   [ and ]         slice down / up one step (0.5 m), Shift = freely (0.1 m), Alt = five steps (2.5 m).
// `layerY` / `setLayer` are the slice's internal names (kits and tools read them). In the UI "Layers" only ever means grouping.
import { HEIGHT_STEP } from '../core/constants.js';
import { clamp, partYaw } from '../core/math.js';
import { defSize, partBase } from './EditorScene.js';
import { splitYaw, totalYawDeg } from './surfaces.js';

const r2 = (v) => Math.round(v * 1000) / 1000;
export const FINE_STEP = 0.1;
export const SLICE_JUMP = 5;
export const SLICE_MIN = -200, SLICE_MAX = 400;
const HANDBACK_PX = 8; // pointer travel that ends keyboard placing (a nudged desk does not)
const KEY_DIRS = { ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], PageUp: [0, 0, 1], PageDown: [0, 0, -1] };

export const fmtM = (v) => { const s = (Math.round(v * 100) / 100 || 0).toString(); return s.includes('.') ? s : s + '.0'; };

// next slice height. mode: 'step' lands on whole 0.5 m steps (also from an off-step height), 'fine' = 0.1 m, 'jump' = five steps
export function nextSlice(y, dir, mode = 'step') {
  let n;
  if (mode === 'fine') n = Math.round((y + dir * FINE_STEP) / FINE_STEP) * FINE_STEP;
  else if (mode === 'jump') n = y + dir * SLICE_JUMP * HEIGHT_STEP;
  else { const k = y / HEIGHT_STEP; n = (dir > 0 ? Math.floor(k + 1e-6) + 1 : Math.ceil(k - 1e-6) - 1) * HEIGHT_STEP; }
  return clamp(r2(n), SLICE_MIN, SLICE_MAX);
}

export const placingMethods = {
  // ---------------- slice ----------------
  stepSlice(dir, mode = 'step') { this.setLayer(nextSlice(this.layerY, dir, mode), true); },
  // ---------------- keyboard placing ----------------
  canKeyPlace() { return (this.tool === 'place' || this.tool === 'paint') && !!this.placeType && !this.ptr; },
  // the piece's placement while the keys hold it (null = the pointer does)
  keyPlacement() {
    const k = this.keyPlace; if (!k || !(this.tool === 'place' || this.tool === 'paint') || !this.placeType) return null;
    return { pos: [...k.pos], ...splitYaw(this.placeRot * 90 + this.placeYaw + (k.turn || 0)), fx: 1, fz: 1, onPart: null, surface: false, byKeys: true };
  },
  // key event -> true when it moved or placed the piece
  placeKey(e) {
    if (!this.canKeyPlace()) return false;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (!this.keyPlace) return false; if (!e.repeat) this.placeAtKeys(); return true; }
    const d = KEY_DIRS[e.code]; if (!d) return false;
    let [ix, iz, iy] = d;
    // up / down means height with Shift, and in the side-on 2D view, where there is no depth to move through
    if (iz && (e.shiftKey || this._placePlane)) { iy = iz; iz = 0; }
    this.moveByKeys(ix, iz, iy, e.altKey); return true;
  },
  moveByKeys(ix, iz, iy, fine = false) {
    if (!this.keyPlace) {
      const from = this.mouse.in && !this.ui.modal.open ? this.computePlacement(this.shift || !this.snap) : null;
      const mouse = { x: this.mouse.x, y: this.mouse.y };
      if (!from) { // no pointer over the view: the first press shows the piece in the middle of it, on the slice
        const t = this.cam.goalTarget; this.keyPlace = { pos: [this.snapV(r2(t.x), 'x'), this.layerY, this.snapV(r2(t.z), 'z')], mouse };
        this.refreshHover(); this.followKeys(); return;
      }
      this.keyPlace = { pos: [...from.pos], mouse, turn: totalYawDeg(from) - (this.placeRot * 90 + this.placeYaw) }; // a wall may have turned it
    }
    const flat = fine ? FINE_STEP : this.snap ? this.gridSize : 0.25, up = fine ? FINE_STEP : HEIGHT_STEP;
    const [dx, dz] = ix || iz ? this.cam.relAxis(ix, iz) : [0, 0]; const p = this.keyPlace.pos;
    this.keyPlace.pos = [r2(p[0] + dx * flat), r2(p[1] + iy * up), r2(p[2] + dz * flat)];
    this.refreshHover(); this.followKeys();
  },
  placeAtKeys() { const pl = this.keyPlacement(); if (pl) { this.commitPlacement([pl]); this.refreshHover(); } },
  endKeyPlace() { if (!this.keyPlace) return; this.keyPlace = null; },
  // pointer moved over the view: true when it takes the piece back
  pointerTakesOver(x, y) {
    const k = this.keyPlace; if (!k) return false;
    if (Math.hypot(x - k.mouse.x, y - k.mouse.y) <= HANDBACK_PX) return false;
    this.endKeyPlace(); return true;
  },
  // screen point of the piece held by the keys
  keyScreen() {
    const p = this.keyPlace.pos; this.camera.updateMatrixWorld();
    const v = this.cam.target.clone().set(p[0], p[1], p[2]).project(this.camera), r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, ok: v.z > -1 && v.z < 1 };
  },
  // ---------------- what it is on ----------------
  // the tag beside the pointer: "on Terrain Block · 3 m", "on the side of Terrain Block · 3.5 m · overlaps Boulder"
  placedOn(pl) {
    const name = (q) => this.nameOf(q) || 'part', where = pl.surface ? 'on' : pl.under ? 'under' : 'on the side of';
    return `${where} ${name(pl.onPart)} · ${+pl.pos[1].toFixed(2)} m${pl.overlap ? ` · overlaps ${name(pl.overlap)}` : ''}`;
  },
  // R, Q and E while a piece faces out from a wall: turn it from there. true when it did
  turnOnWall(deg) {
    if (!(this.tool === 'place' || this.tool === 'paint') || this.keyPlace || !this.curPlacement?.wall?.facing) return false;
    this.wallTurn = (this.wallTurn + deg) % 360; this.refreshHover(); this.ui.schedulePanel(true); return true;
  },
  // the line down from a floating piece. pos: base centre, null = none; objs: the surfaces that count
  showLandingLine(pos, objs = null, keep = 0) {
    let to = null;
    if (pos && !this._placePlane) to = this.restHeight(pos[0], pos[2], 0.1, 0.1, pos[1] + 0.02, null, objs);
    this.scene3d.showLanding(to !== null && pos[1] - to > 0.15 ? { pos, to } : null, keep);
  },
  // the same for one selected piece moved with the gizmo or the keys (brief = goes away by itself)
  selectionLandingLine(brief = false) {
    clearTimeout(this._landT); const parts = this.selectedParts(), p = parts[0]; if (parts.length !== 1) return this.showLandingLine(null);
    this.showLandingLine(partBase(this.def(p.type), p), this.surfacePickables(new Set([p.id])), brief ? 1500 : 0);
    if (brief) this._landT = setTimeout(() => { if (this.tool === 'select' && !this.ptr && !this.tcStart) this.showLandingLine(null); }, 1500);
  },
  // the outline of each placement (base centre, size, turn)
  ghostBoxes(cells) {
    const def = this.def(this.placeType), part = this.placePart(), sz = defSize(def, part), sc = this.placeScale;
    const size = [sz[0] * sc[0], sz[1] * sc[1], sz[2] * sc[2]];
    return cells.map((c) => ({ pos: partBase(def, { ...part, ...c }), size, yaw: partYaw(c) }));
  },
  // where it is, on a tag that stays beside it as the view moves
  keyTag() {
    const pl = this.keyPlacement(); if (!pl || this.cam.dragging || this.ui.modal.open) return; const s = this.keyScreen();
    this.ui.hoverTag(s.ok ? `x ${fmtM(pl.pos[0])}  y ${fmtM(pl.pos[1])}  z ${fmtM(pl.pos[2])} · Enter places it` : null, s.x, s.y, 'place');
  },
  // keep it in view: once it reaches the panels or the edge, the camera glides to it
  followKeys() {
    const s = this.keyScreen(), r = this.canvas.getBoundingClientRect();
    const pal = this.ui.palette?.getBoundingClientRect?.(), pr = this.ui.props?.getBoundingClientRect?.();
    const x0 = (pal?.width ? pal.right : r.left) + 40, x1 = (pr?.width ? pr.left : r.right) - 230; // room for the tag
    if (s.ok && s.x > x0 && s.x < x1 && s.y > r.top + 130 && s.y < r.bottom - 90) return;
    this.cam.goalTarget.set(...this.keyPlace.pos);
  },
};
