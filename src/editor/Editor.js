import { whoPlays } from '../game/Areas.js';
import * as THREE from 'three';
import { storable } from './scope.js';
import { watchSystems } from './SystemsDisplays.js';
import * as STUB_META from '../franchises/manifest.meta.gen.js'; // G0.5: tags / descriptions / prop schemas of the lazy stubs
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GRID, HEIGHT_STEP } from '../core/constants.js';
import { clamp, partYaw, wrapAngle } from '../core/math.js';
import { sampleLevel as builtinSample } from '../sampleLevel.js';
import { EditorScene, defSize, footprint, partBase } from './EditorScene.js';
import { currentDrawingProps, drawingBrush } from './PolygonLibrary.js';
import { dress } from '../gfx/appearance.js';
import { EditorCamera } from './EditorCamera.js';
import { History, AddParts, RemoveParts, PatchParts, ReplaceLevel, SetSettings, SetExt, Batch, xform } from './History.js';
import { Autosaver, loadPrefs, savePrefs } from './Storage.js';
import { availableTemplates } from './templates.js';
import { stampSkybox } from '../skybox/spec.js';
import { openSkyboxEditor } from './skybox/SkyboxEditor.js';
import { EditorUI } from './EditorUI.js';
import { isTyping, propSpec, h, esc } from './dom.js';
import { icon } from './icons.js';
import { registerPanel } from './panels/registry.js';
import { partGroups, plainProps } from '../core/LevelStore.js';
import { STAR_TYPES } from '../game/GameProject.js';
import { brushMethods } from './Brushes.js';
import { surfaceMethods, splitYaw, totalYawDeg } from './surfaces.js';
import { dragMethods } from './dragging.js';
import { placingMethods, SLICE_MIN, SLICE_MAX, fmtM } from './placing.js';
import { sfx } from '../audio/Sfx.js';
import { getTool, toolForKey } from './tools/registry.js';
import { listCommands as busListCommands, onCommandsChange as busOnCommandsChange } from './tools/registry.js'; // W5a-SCHOOL S1 (command events)
import { clampScale } from '../terrain/index.js';
import { measuresOf, measuredProps } from '../parts/measures.js';
import { hasFixedSizes, nearestSize, sizePatch, sizedName } from '../parts/sizes.js';
import { clock as motionClock, motionEditor } from './tools/motionTool.js';
// Wave 2 editor modules: each registers its tool / panels / commands / selection actions through the registries (docs/HOOKS3.md, Wave 2 integration)
import './tools/wireTool.js';
import './panels/rulesPanel.js';
import './tools/volumeTool.js';
import { zoneInfo } from './tools/deathZoneTool.js';
import { bandTools } from './tools/bandTool.js'; // 2D Paths: draw and bend them, build along them, and what stands on them goes with them
import { sameSpot } from './tools/duplicateHint.js'; // fx_overlap: hint + one-click fix for a part placed exactly on an identical one
import { shelfOf } from '../systems/rideGroups.js';
import './panels/behaviorPanel.js';
import './panels/cameraPanel.js';
import './game/DialogueEditor.js';
import './game/CutsceneEditor.js';
import { attachEditor as attachRulesView } from './rulesView.js';
import { forgetThumbnails } from '../gfx/thumbnails.js';
import { setEditingGame as hubSetEditingGame } from '../systems/hub.js';
import { relinkCopies } from '../game/doorways.js';
import { subscribe as subscribeKeys } from '../input/keyState.js'; // FX-input

// Stream F. Level editor. API used by App:
// new Editor({renderer, scene, camera, canvas, uiRoot, store, registry, kit, env, onPlay, sampleLevel?}); activate(); deactivate(); update(dt); focus (Vector3)
// v3 editor core (V2-01, editor_ux.md 3.4 / 9 / 10 / 11 / 17; see coreMethods at the bottom for the API):
//   groups      groupSelection({name, addTo, forceNew, stick}) (Ctrl+G), ungroupSelection() (Ctrl+Shift+G), renameGroup(a, b), selectGroup(n),
//               groupNames(), groupMembers(n), groupColor(n), enterGroup(n) / leaveGroup(); stuck groups select as one (double-click enters)
//   layers      layerOf(part) -> 'land'|'water'|'items'|'enemies'|'machines'|'characters'|'decor'|'volumes'|'paths'|'custom:<name>' (SMART_LAYERS),
//               setLayerHidden(id, on) (session), setLayerLocked(id, on) (ext.editor.layers), moveSelectionToLayer(name) ($layer); Outliner panel (Ctrl+O)
//   lock / hide lockSelection() (Ctrl+L, $lock), unlockAll() (Ctrl+Shift+L), hideSelection() (H), isolateSelection() (Shift+H), showAll() (Alt+H)
//   preview     preview {on, playing, t, speed, triggered, beats, len}; setPreview(on), togglePreview() (Space tap; Space+drag still pans),
//               previewPlayPause(), scrubPreview(t), stepPreview(dt) (, .), resetPreview() (Home), setPreviewSpeed(k)
//   transform   Size gizmo = box handles for one or many parts (faces stretch from the opposite face, corners scale, Alt = about the centre,
//               Ctrl = spread positions only); scaleSelectionBy(k), mirrorSelection('x'|'z'); routes ($motion / $ai pts) follow
//               rotate / scale / mirror; edges + centres snap to neighbours while dragging (Shift = free); Alt+drag duplicates; Alt+arrows 0.1 m, Shift+up/down height
//   surfaces    a new or dragged piece goes on the face under the pointer: top, side or underside (surfaces.js, dragging.js)
//   placing     arrow keys move the piece being placed, Alt = strictly on the slice, [ ] move the slice (placing.js)
//   clipboard   copy / paste / duplicate keep whole groups unique ("Coins 1" -> "Coins 2") with their rules; mirrored to toybox.clipboard.v1
//               (paste between levels; Ctrl+Shift+V pastes in place there); copySettings() / pasteSettings() (Ctrl+Shift+C / V)
//   saves       ensurePids(pred?) gives saved-forever parts (def.persistId, STAR_TYPES) unique $pids; copies never share one
//   test here   playFromHere() spawns on a safe walkable spot (cursor point, else camera focus) with head room, off hazards and water
const TOOLS = ['select', 'place', 'paint', 'path', 'scatter', 'erase'];
const snapCellG = (v, size, g) => { const n = Math.max(1, Math.round(size / g)); return n % 2 ? (Math.floor(v / g) + 0.5) * g : Math.round(v / g) * g; };
// categories the placement cursor and "drop to ground" look through (they are not something you build on)
const NON_SURFACE = new Set(['items', 'powerups', 'enemies']);
export const GRID_SIZES = [0.5, 1, 2];
const r2 = (v) => Math.round(v * 1000) / 1000;
const REPEAT_LABELS = new Set(['Nudge', 'Raise', 'Lower', 'Turn']); // commitEdit folds a held key's repeats into one undo step

import { captureGhost } from './ghostRecording.js';
import { registerBooksSection } from './books/section.js'; // settings section for pieces with readable books
import { registerGravitySection } from './uncoupleGravity.js'; // "Uncouple gravity fields"
export class Editor {
  recordGhost(ctx) { return captureGhost(ctx); }
  constructor(deps) {
    this.deps = deps; registerBooksSection(); registerGravitySection();
    const { scene, camera, canvas, store, registry, kit } = deps;
    this.store = store; this.registry = registry; this.kit = kit; this.canvas = canvas; this.camera = camera;
    try { registry.attachMeta?.(STUB_META); } catch (e) { console.warn('[Editor] stub meta', e); }
    this.sampleLevel = deps.sampleLevel || builtinSample;
    this.active = false;
    this.tool = 'select'; this.placeType = null; this.placeRot = 0; this.placeYaw = 0; this.wallTurn = 0; this.placeProps = {}; this.placeScale = [1, 1, 1];
    this.snap = true; this.layerY = 0; this.gizmoMode = 'translate';
    this.prefs = loadPrefs();
    this.gridSize = GRID_SIZES.includes(this.prefs.gridSize) ? this.prefs.gridSize : GRID;
    this.snapAxes = { x: true, y: true, z: true, ...(this.prefs.snapAxes || {}) };
    if (this.prefs.snap === false) this.snap = false;
    this.recent = Array.isArray(this.prefs.recent) ? this.prefs.recent.slice(0, 24) : [];
    this.favs = new Set(Array.isArray(this.prefs.favs) ? this.prefs.favs : []);
    this.tplDefs = new Map(); for (const t of availableTemplates(registry)) this.tplDefs.set(t.id, makeTemplateDef(t, registry));
    this.downRay = new THREE.Raycaster(); this.downRay.camera = this.camera || null; this.selBoxDirty = true;
    this.selection = new Set(); this.hoverId = null; this.clipboard = null;
    this.focus = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.mouse = { x: 0, y: 0, in: false };
    this.keys = new Set(); this.spaceDown = false; this.shift = false;
    this.ptr = null; // active pointer gesture
    this.editBefore = null;
    this.cursorWorld = null;

    this.scene3d = new EditorScene(scene, registry, kit); this.scene3d.hero = () => whoPlays(this.store?.getLevel()); this.scene3d.level = () => this.store?.getLevel();
    this.initCore();
    // 0C lazy chunks: a franchise chunk arrived -> swap the grey stub boxes for real meshes, redraw the palette (batched per frame)
    this._lazyFr = new Set(); this._lazyRaf = 0;
    try {
      registry.onLoaded?.(({ franchise, ids, pack }) => {
        try { forgetThumbnails(ids); } catch (e) {}
        if (pack) { this._lazyIds ||= new Set(); for (const id of ids || []) this._lazyIds.add(id); } else this._lazyFr.add(franchise);
        if (this._lazyRaf) return;
        const flush = () => {
          this._lazyRaf = 0; const frs = this._lazyFr; this._lazyFr = new Set(); const ids2 = this._lazyIds || new Set(); this._lazyIds = null;
          try { for (const e of [...this.scene3d.entries.values()]) { const t = e.part?.type; if (ids2.has(t) || frs.has(this.registry.getDef(t)?.franchise)) this.scene3d.add(e.part); } this.scene3d.ghostKey = ''; } catch (err) { console.warn('[lazy] editor rebuild', err); }
          try { this.ui?.renderGrid?.(); } catch (err) { console.warn('[lazy] palette refresh', err); }
        };
        this._lazyRaf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(flush) : (flush(), 0);
      });
    } catch (e) { console.warn('[Editor] registry.onLoaded', e); }
    this.root = this.scene3d.root; this.root.visible = false;
    this.initBrushes(); this.loadStamps();
    this.cam = new EditorCamera(camera, canvas);
    this.history = new History(store, () => this.ui?.refreshHistory());
    this.autosave = new Autosaver(store, 2000);

    // transform gizmo
    this.proxy = new THREE.Object3D(); this.root.add(this.proxy);
    this.tc = new TransformControls(camera, canvas);
    this.tc.setSize(1.05); this.tcHelper = this.tc.getHelper(); this.root.add(this.tcHelper);
    this.tc.enabled = false; this.tcHelper.visible = false;
    this.tc.addEventListener('mouseDown', () => this.tcBegin());
    this.tc.addEventListener('objectChange', () => this.tcChange());
    this.tc.addEventListener('mouseUp', () => this.tcEnd());

    // store sync
    store.on('added', (ps) => { this.stateDirty = true; const pop = this.active && ps.length <= 80; ps.forEach((p, i) => { this.scene3d.add(p); if (pop) this.scene3d.popIn(p.id, Math.min(i, 30) * 0.018); }); this.onStoreChange(); });
    store.on('removed', (ps) => { this.stateDirty = true; const poof = this.active && ps.length <= 80; for (const p of ps) { if (poof) this.scene3d.removeAnimated(p.id); else this.scene3d.remove(p.id); this.selection.delete(p.id); this.hiddenIds.delete(p.id); } this.onStoreChange(true); });
    store.on('changed', (ps) => { for (const p of ps) { this.scene3d.change(p); if (!this.stateDirty && (p.props?.$lock || p.props?.$layer || this.scene3d.isLocked(p.id))) this.stateDirty = true; } this.olDirty = true; this.onStoreChange(); });
    store.on('reset', (lvl) => { this.endKeyPlace(); this.hiddenIds.clear(); this.isolated = null; this.enteredGroup = null; this.stateDirty = true; this.scene3d.reset(lvl.parts); this.selection.clear(); this.onStoreChange(true); this.ui?.refreshLevel(); this.refreshBanner(); if (this.editingGame) this.ensurePids(null, 'Give saved ids'); });
    store.on('settings', () => { this.scene3d.previewDirty = true; this.ui?.refreshLevel(); });
    store.on('ext', () => { this.scene3d.joinDirty = true; this.stateDirty = true; this.olDirty = true; this.ui?.schedulePanel?.(); });
    this.scene3d.reset(store.getLevel().parts);

    this.ui = new EditorUI(this, deps.uiRoot);
    try { this.installCoreUI(); } catch (err) { console.warn('[Editor] core UI', err); }
    this.bindInput();
    // Wave 2 layers that run whenever the editor exists: rule wires (rulesView) and motion routes / preview posing (motionTool).
    // Both are driven natively from update() / onSelectionChanged() / deactivate() (no instance wrapping).
    if (typeof document !== 'undefined' && document.createElement && !document.__qaStub) {
      try { this.rulesView = attachRulesView(this, { native: true }); } catch (err) { console.warn('[Editor] rules view', err); }
    }
    try { motionEditor(this); } catch (err) { console.warn('[Editor] motion layer', err); }
    try { watchSystems(this); } catch (err) { console.warn('[Editor] systems', err); }
    this.frameLevel(true);
    try { installActionBus(this); } catch (err) { console.warn('[Editor] action bus', err); }
    try { bandTools(this); } catch (err) { console.warn('[Editor] 2D paths', err); } // W5a-SCHOOL S1: ed.events / ed.onAction, parkLevel / restoreLevel
  }

  // ---------------- lifecycle ----------------
  activate() {
    this.active = true; this.root.visible = true; this.ui.show(true);
    this.cam.apply(); this.updateGizmo(); this.ui.refreshAll();
    this.stateDirty = true; this.refreshEditorState(); this.refreshPreviewBar(); this.placeOverlays(true);
    for (const el of [this.pvBar, this.pvPill, this.grpBadge, this.banner]) if (el) el.style.visibility = '';
  }
  deactivate() {
    if (this.customTool()) this.setTool('select');
    if (this.preview?.on) this.setPreview(false);
    this.closeCorePop?.(); for (const el of [this.pvBar, this.pvPill, this.grpBadge, this.banner]) if (el) el.style.visibility = 'hidden';
    this.scene3d.setGuides(null);
    this.active = false; this.alt = false; this.endKeyPlace(); this.cancelGesture(); this.cancelPath?.(); this.clearBrushGfx?.(); this.scene3d.finishAnims(); this.root.visible = false; this.tc.detach(); this.tc.enabled = false; this.tcHelper.visible = false; this.scene3d.setHover(null); this.canvas.style.cursor = ''; this.ui.show(false); this.keys.clear(); this.cam.keys.clear();
    this.rulesView?.hideDom?.();
    try { this.motion?.layer?.frame?.(0); } catch (err) { /* removes the motion preview bar while inactive */ }
    this.autosave.flush();
  }
  update(dt) {
    if (!this.active) return;
    this.cam.update(dt, !isTyping() && !this.ui.modal.open);
    this.focus.copy(this.cam.target);
    if (this.stateDirty) this.refreshEditorState();
    this.updatePreview(dt);
    this.scene3d.update(dt, this.cam.target);
    // one set of route lines at a time: the Motion layer draws its own while the Motion tool / tab / its preview is up
    const motionOwns = !!this.motion?.layer?.ownsRoutes?.();
    if (this.scene3d.motionGroup) this.scene3d.motionGroup.visible = !motionOwns;
    if (!motionOwns) {
      const mx = this.motionExt();
      this.scene3d.setMotionOverlay(this.tool === 'select' ? this.selectedParts().slice(0, 64) : [], { all: !this.layerHidden.has('paths') && this.store.parts.length > 0, settings: this.store.getLevel().settings, ext: mx, extKey: mx ? 'm' + mx.size : '' });
    }
    this.updateGroupBadge(); this.placeOverlays();
    if (this.mouse.in && !this.ptr && this.cam.drag == null && this.lastMoveDirty) { this.lastMoveDirty = false; this.refreshHover(); }
    this.updateCtxBar(); this.keyTag();
    this.ui.updateOverlays?.(dt);
    const ct = this.customTool(); if (ct?.update) { try { ct.update(dt, this); } catch (err) { console.warn('[Editor] tool update failed', err); } }
    // Wave 2 frame hooks: motion routes + preview posing + path widget, then rule wires (both refresh while any tool is active)
    if (this.motion?.frame) { try { this.motion.frame(dt); } catch (err) { if (!this._motionErr) { this._motionErr = true; console.warn('[Editor] motion frame', err); } } }
    if (this.rulesView) { try { this.rulesView.frame(dt); } catch (err) { if (!this._wireErr) { this._wireErr = true; console.warn('[Editor] wire view', err); } } }
  }
  // floating context toolbar above the selection
  updateCtxBar() {
    const busy = (this.ptr && this.ptr.kind !== 'marquee') || this.tc.dragging || this.cam.dragging || this.ui.modal.open;
    if (!this.selection.size || this.tool !== 'select' || busy) { this.ui?.placeCtxBar?.(null); return; }
    if (this.selBoxDirty) { this.selBox = this.scene3d.boxOf(this.selection); this.selBoxDirty = false; }
    const b = this.selBox; if (!b || b.isEmpty()) { this.ui?.placeCtxBar?.(null); return; }
    const v = new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2).project(this.camera);
    if (v.z > 1 || v.z < -1) { this.ui?.placeCtxBar?.(null); return; }
    const r = this.canvas.getBoundingClientRect();
    let sy = r.top + ((1 - v.y) / 2) * r.height;
    // keep clear of the transform gizmo handles that stick up from the pivot
    if (this.tc.enabled) { const pv = this.proxy.position.clone().project(this.camera); sy = Math.min(sy, r.top + ((1 - pv.y) / 2) * r.height - 118); }
    // and of the size arrow on top, with room for the suggestion that hangs under the bar
    const tip = this.gizmoMode === 'scale' && this.scene3d.topArrow(); if (tip) { tip.project(this.camera); sy = Math.min(sy, r.top + ((1 - tip.y) / 2) * r.height - 40); }
    this.ui?.placeCtxBar?.(r.left + ((v.x + 1) / 2) * r.width, sy);
  }
  get defs() { return this.registry.allDefs ? this.registry.allDefs() : []; }
  def(id) { return this.registry.getDef(id) || this.tplDefs?.get(id) || this.stampDefs?.get(id); }
  makeTemplateDef(t, reg = this.registry) { return makeTemplateDef(t, reg); }
  savePrefs() { savePrefs({ ...this.prefs, gridSize: this.gridSize, snapAxes: this.snapAxes, snap: this.snap, recent: this.recent, favs: [...this.favs] }); }
  addRecent(id) { this.recent = [id, ...this.recent.filter((x) => x !== id)].slice(0, 24); this.savePrefs(); this.ui.refreshRecent?.(); }
  toggleFav(id) { if (this.favs.has(id)) this.favs.delete(id); else this.favs.add(id); this.savePrefs(); this.ui.renderGrid(); const d = this.def(id); this.ui.toast((this.favs.has(id) ? 'Added to' : 'Removed from') + ' favourites: ' + (d?.label ?? id), 'good', 1300); }
  selectedParts() { return [...this.selection].map((id) => this.store.get(id)).filter(Boolean); }

  onStoreChange(selMaybeChanged = false) {
    this.selBoxDirty = true;
    this.scene3d.setSelection(this.selectedParts());
    if (selMaybeChanged) this.onSelectionChanged(); else { this.updateGizmo(true); this.ui?.schedulePanel(); }
    this.ui?.refreshStats();
  }

  // ---------------- selection ----------------
  setSelection(ids, additive = false) {
    if (!additive) this.selection.clear();
    for (const id of ids) this.selection.add(id);
    this.onSelectionChanged();
  }
  toggleSelect(id) { if (this.selection.has(id)) this.selection.delete(id); else this.selection.add(id); this.onSelectionChanged(); }
  clearSelection() { if (!this.selection.size) return; this.selection.clear(); this.onSelectionChanged(); }
  selectAll() { this.setTool('select'); const sc = this.scene3d; this.setSelection(this.store.parts.filter((p) => !sc.isHidden(p.id) && !sc.isLocked(p.id)).map((p) => p.id)); } // hidden + locked parts stay out
  onSelectionChanged() {
    this.selBoxDirty = true;
    this.scene3d.setSelection(this.selectedParts());
    this.updateGizmo(); this.ui?.schedulePanel(true); this.ui?.refreshStatus(); this.ui?.refreshGizmoBar();
    this.ui?.stampBar?.firstChild?.classList.toggle('ready', this.selection.size > 1);
    if (this.lastDup && !(this.selection.size === this.lastDup.ids.length && this.lastDup.ids.every((id) => this.selection.has(id)))) this.lastDup = null;
    this.rulesView?.selectionChanged?.();
  }

  // ---------------- tools ----------------
  // v3 (0A): tools added through src/editor/tools/registry.js are valid tool ids too
  customTool(id = this.tool) { return TOOLS.includes(id) ? null : getTool(id); }
  setTool(t) {
    const custom = this.customTool(t);
    if (!TOOLS.includes(t) && !custom) return;
    if ((t === 'place' || t === 'paint' || t === 'path') && !this.placeType) { this.ui.toast(t === 'path' ? 'Pick a part to lay along the path first (coins, fences, rails…)' : 'Pick a part from the palette first', 'info'); this.ui.flashPalette(); return; }
    if (t === 'scatter' && !this.scatterTypes().length) { this.ui.toast('Pick a part to scatter first (trees, rocks, flowers…)', 'info'); this.ui.flashPalette(); return; }
    if ((t === 'path' || t === 'scatter') && this.def(this.placeType)?.isTemplate) { this.ui.toast('Brushes work with single parts, not templates or stamps', 'info'); return; }
    if (t === 'scatter' && !this.scatterSet.length && this.placeType) this.scatterSet = [this.placeType];
    if (t === 'scatter' && this.placeType === 'polygon_decor' && this.placeProps.$art && !this.scatterSet.includes(this.placeType)) this.toggleScatter(this.placeType);
    if (t !== this.tool) this.sound('tool');
    this.cancelGesture(); if (t !== 'path') this.cancelPath?.();
    const prev = this.customTool();
    if (prev && t !== this.tool) { try { prev.deactivate?.(this); } catch (err) { console.warn('[Editor] tool deactivate failed', err); } }
    if (t !== 'place' && t !== 'paint') this.endKeyPlace();
    const was = this.tool; this.tool = t; this.clearBrushGfx();
    if (custom && t !== was) { try { custom.activate?.(this); } catch (err) { console.warn('[Editor] tool activate failed', err); } }
    if (t !== 'select') this.scene3d.setHover(null);
    if (t === 'place' || t === 'paint' || t === 'path' || t === 'scatter') this.clearSelection();
    if (custom) this.scene3d.showGhosts([]);
    if (VOLUME_TOOLS.has(t) !== !!this._volPick) { this.stateDirty = true; this.refreshEditorState(); } // volumes pickable only in the Volume / Wire tools
    this.refreshGhostType(); this.updateGizmo(); this.ui.refreshTools(); this.ui.schedulePanel(true); this.refreshHover(); this.refreshPreviewPill?.();
  }
  // the name shown for a placed part (sized creatures: "Big Wobbler")
  placeName() { const d = this.def(this.placeType); return d ? sizedName(d, { props: this.placeProps, scale: this.placeScale }) : ''; }
  nameOf(p) { return p ? sizedName(this.def(p.type), p) : ''; }
  pickType(id, opts = {}) {
    const def = this.def(id); if (!def) return;
    // A scatter mix keeps one entry per catalogue type. Keep the actual
    // drawing in that entry when a tree or flower joins the mix.
    if (this.placeType === 'polygon_decor' && this.scatterSet.includes(this.placeType) && id !== this.placeType) {
      this.scatterDesign = { ...this.placePart(), source: this.drawingSource };
    }
    this.placeType = id;
    this.drawingSource = opts.drawingSource; this.wallTurn = 0;
    this.placeProps = opts.props ? structuredClone(opts.props) : {};
    this.placeScale = opts.scale ? [...opts.scale] : [1, 1, 1];
    if (opts.rot !== undefined) { this.placeRot = opts.rot; this.placeYaw = opts.yaw || 0; }
    const ct = this.customTool();
    if (ct?.onPick) { try { ct.onPick(id, this); } catch (err) { console.warn('[Editor] tool pick failed', err); } this.ui.refreshTools(); this.ui.refreshPalette(); this.ui.schedulePanel(true); return; }
    if (ct) { try { ct.deactivate?.(this); } catch (err) { console.warn('[Editor] tool deactivate failed', err); } this.tool = 'place'; }
    if (this.tool === 'scatter' && id === 'polygon_decor' && opts.fromEyedropper) {
      if (!this.scatterSet.includes(id)) this.toggleScatter(id);
    } else if (this.tool === 'scatter' && !opts.fromEyedropper) { if (def.isTemplate) { this.ui.toast('Scatter works with single parts: switched to Place', 'info'); this.tool = 'place'; } else this.toggleScatter(id); }
    else if (this.tool === 'path' && def.isTemplate) { this.ui.toast('Paths use single parts: switched to Place', 'info'); this.tool = 'place'; this.cancelPath(); }
    else if (this.tool !== 'paint' && this.tool !== 'path' && this.tool !== 'scatter') this.tool = 'place';
    this.cancelGesture(); this.clearSelection();
    this.refreshGhostType(); this.updateGizmo(); this.ui.refreshTools(); this.ui.refreshPalette(); this.ui.schedulePanel(true); this.refreshHover();
  }
  defaultProps(def, extra = {}) { const o = {}; for (const [k, s] of Object.entries(def?.props || {})) o[k] = structuredClone(propSpec(s).default); return { ...o, ...structuredClone(extra) }; }
  placePart() {
    // A large drawing can have 1,536 points. Keep the brush's immutable
    // artwork through pointer motion. Placement still clones each new part.
    const drawing = this.placeType === 'polygon_decor';
    const props = drawing ? currentDrawingProps(this.placeProps, this.drawingSource && this.store.get(this.drawingSource))
      : this.defaultProps(this.def(this.placeType), this.placeProps);
    return { type: this.placeType, pos: [0, 0, 0], rot: this.placeRot, yaw: this.placeYaw, scale: [...this.placeScale], props };
  }
  refreshGhostType() {
    if ((this.tool === 'place' || this.tool === 'paint' || this.tool === 'path') && this.placeType) this.scene3d.setGhostType(this.def(this.placeType), this.placePart());
    else { this.scene3d.setGhostType(null); }
  }
  // the slice (yellow grid) new pieces go on; free = any height, otherwise whole 0.5 m steps
  setLayer(y, free = false) { if (!Number.isFinite(y)) return; this.layerY = clamp(free ? r2(y) : Math.round(y / HEIGHT_STEP) * HEIGHT_STEP, SLICE_MIN, SLICE_MAX); this.scene3d.setLayer(this.layerY); this.cam.goalTarget.y = this.layerY; this.ui.refreshLayer(); this.refreshHover(); }
  toggleSnap() { this.snap = !this.snap; this.savePrefs(); this.ui.refreshTools(); this.updateGizmo(); this.ui.toast(this.snap ? `Snap to grid: on (${this.gridSize} m)` : 'Snap to grid: off (free placement)', 'info', 1400); }
  setGridSize(g) { if (!GRID_SIZES.includes(g)) return; this.gridSize = g; this.snap = true; this.savePrefs(); this.ui.refreshTools(); this.updateGizmo(); this.refreshHover(); }
  setSnapAxis(ax, on) { this.snapAxes[ax] = !!on; this.savePrefs(); this.ui.refreshTools(); this.refreshHover(); }
  snapOn(ax) { return this.snap && this.snapAxes[ax] !== false; }
  snapStep(ax) { return ax === 'y' ? HEIGHT_STEP : this.gridSize; }
  snapV(v, ax) { if (!this.snapOn(ax)) return v; const st = this.snapStep(ax); return Math.round(v / st) * st; }
  snapCell(v, size, ax) { return this.snapOn(ax) ? snapCellG(v, size, this.gridSize) : v; }
  setGizmoMode(m) { this.gizmoMode = m; this.updateGizmo(); this.ui.refreshGizmoBar(); }

  // ---------------- gizmo ----------------
  selectionPivot(parts = this.selectedParts()) {
    const c = new THREE.Vector3(); if (!parts.length) return c;
    let minY = Infinity; for (const p of parts) { c.x += p.pos[0]; c.z += p.pos[2]; minY = Math.min(minY, p.pos[1]); }
    c.x /= parts.length; c.z /= parts.length; c.y = minY; return c;
  }
  updateGizmo(keepIfDragging = false) {
    if (keepIfDragging && this.tc.dragging) return;
    const parts = this.selectedParts();
    const show = this.active && this.tool === 'select' && parts.length > 0;
    let mode = this.gizmoMode;
    // Size: box handles (one part: its own box; several: one box around them all), see coreMethods.scaleFrame
    const frame = show && mode === 'scale' ? this.scaleFrame(parts) : null;
    if (frame) { this.tc.detach(); this.tc.enabled = false; this.tcHelper.visible = false; this.scene3d.showScaleBox(frame); return; }
    this.scene3d.showScaleBox(null);
    if (mode === 'scale') mode = 'translate';
    if (!show) { this.tc.detach(); this.tc.enabled = false; this.tcHelper.visible = false; return; }
    this.proxy.position.copy(this.selectionPivot(parts));
    this.proxy.rotation.set(0, parts.length === 1 ? partYaw(parts[0]) : 0, 0); this.proxy.scale.set(1, 1, 1);
    this.tc.setMode(mode); this.tc.setSpace(mode === 'translate' ? 'world' : 'local');
    this.tc.showX = mode !== 'rotate'; this.tc.showZ = mode !== 'rotate'; this.tc.showY = true;
    if (mode === 'scale') { const sm = this.def(parts[0].type)?.scaleMode; this.tc.showY = sm === 'xyz' || sm === 'uniform'; }
    this.tc.setTranslationSnap(null); this.tc.setRotationSnap(this.snap ? THREE.MathUtils.degToRad(15) : null); this.tc.setScaleSnap(null);
    if (this.tc.object !== this.proxy) this.tc.attach(this.proxy);
    this.tc.enabled = true; this.tcHelper.visible = true;
  }
  tcBegin() {
    this.beginEdit(); this.tcStart = { pos: this.proxy.position.clone(), ang: this.proxy.rotation.y, parts: this.selectedParts().map((p) => structuredClone(p)) };
  }
  tcChange() {
    const st = this.tcStart; if (!st || !this.tc.dragging) return;
    const mode = this.tc.mode, P = this.proxy;
    if (mode === 'translate') {
      let d = P.position.clone().sub(st.pos);
      d.x = this.snapV(d.x, 'x'); d.y = this.snapV(d.y, 'y'); d.z = this.snapV(d.z, 'z');
      if (this.snap && !this.shift) { st.snapCtx ??= this.buildSnapCtx(st.parts); [d.x, d.z] = this.snapToThings(st.snapCtx, d.x, d.z); }
      this.liveApply(st.parts, (p) => ({ pos: [r2(p.pos[0] + d.x), r2(p.pos[1] + d.y), r2(p.pos[2] + d.z)] }));
      this.selectionLandingLine();
    } else if (mode === 'rotate') {
      const q = P.quaternion; let ang = 2 * Math.atan2(q.y, q.w);
      let dA = wrapAngle(ang - st.ang); let deg = (dA * 180) / Math.PI; if (this.snap) deg = Math.round(deg / 15) * 15; dA = (deg * Math.PI) / 180;
      const c = Math.cos(dA), s = Math.sin(dA);
      this.liveApply(st.parts, (p) => {
        const ox = p.pos[0] - st.pos.x, oz = p.pos[2] - st.pos.z;
        const out = { pos: [r2(st.pos.x + ox * c + oz * s), p.pos[1], r2(st.pos.z - ox * s + oz * c)], ...splitYaw(totalYawDeg(p) + deg) };
        const pr = rotateRoutes(p.props, dA); if (pr) out.props = { ...p.props, ...pr }; // drawn routes turn with their part
        return out;
      });
    } else if (mode === 'scale') {
      const p0 = st.parts[0]; const sm = this.def(p0.type)?.scaleMode ?? 'none'; const S = P.scale;
      let sc = [p0.scale[0] * S.x, p0.scale[1] * S.y, p0.scale[2] * S.z];
      if (sm === 'uniform') { const f = Math.abs(S.x - 1) > Math.abs(S.y - 1) ? (Math.abs(S.x - 1) > Math.abs(S.z - 1) ? S.x : S.z) : Math.abs(S.y - 1) > Math.abs(S.z - 1) ? S.y : S.z; sc = p0.scale.map((v) => v * f); }
      if (sm === 'radial') { const f = Math.abs(S.x - 1) > Math.abs(S.z - 1) ? S.x : S.z; sc = [p0.scale[0] * f, p0.scale[1], p0.scale[2] * f]; }
      if (sm === 'xz') sc[1] = p0.scale[1];
      sc = clampScale(this.def(p0.type), sc.map((v) => (this.snap ? Math.round(v * 4) / 4 : r2(v))), p0.scale); // def.scaleLimits, default [0.25, 64]
      this.liveApply(st.parts, () => ({ scale: sc }));
    }
  }
  tcEnd() {
    const mode = this.tc.mode; this.tcStart = null; this.scene3d.setGuides(null); this.showLandingLine(null);
    this.commitEdit(mode === 'translate' ? 'Move' : mode === 'rotate' ? 'Rotate' : 'Resize');
    this.updateGizmo();
  }

  // ---------------- live edits (one history entry per drag) ----------------
  beginEdit() { if (!this.editBefore) this.editBefore = this.selectedParts().map((p) => ({ id: p.id, patch: xform(p) })); }
  liveApply(baseParts, fn) { this.store.patchParts(baseParts.map((p) => ({ id: p.id, patch: fn(p) }))); }
  liveEdit(fn) { this.beginEdit(); this.store.patchParts(this.selectedParts().map((p) => ({ id: p.id, patch: fn(p) }))); }
  commitEdit(label = 'Edit') {
    const before = this.editBefore; this.editBefore = null; if (!before) return;
    const after = before.map((b) => { const p = this.store.get(b.id); return p ? { id: p.id, patch: xform(p) } : null; }).filter(Boolean);
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    // key-repeat edits (an arrow / PgUp / Q / E held down fires ~30 times a second) fold into ONE undo step while they keep coming
    // on the same parts; a hold used to push one step per repeat and could flush the whole 200-step history in a few seconds
    const top = this.history.top, now = performance.now();
    if (REPEAT_LABELS.has(label) && top instanceof PatchParts && top.label === label && top._t && (this._keyRepeat || now - top._t < 900) && !this.history.redoStack.length
      && top.after.length === after.length && top.after.every((a, i) => a.id === after[i].id)) {
      top.after = structuredClone(after); top._t = now;
      if (JSON.stringify(top.before) === JSON.stringify(top.after)) this.history.undoStack.pop();
      this.history.onChange(); return;
    }
    const cmd = new PatchParts(before, after, label); if (REPEAT_LABELS.has(label)) cmd._t = now;
    this.history.push(cmd, false);
  }
  editSelected(fn, label) { if (!this.selection.size) return; this.beginEdit(); this.liveEdit(fn); this.commitEdit(label); }

  // ---------------- actions ----------------
  undo() { const c = this.history.undo(); if (c) { this.ui.toast('Undo: ' + c.label, '', 1100); this.sound('undo'); } this.refreshAfterHistory(c, true); }
  redo() { const c = this.history.redo(); if (c) { this.ui.toast('Redo: ' + c.label, '', 1100); this.sound('redo'); } this.refreshAfterHistory(c, false); }
  // after undo / redo, select the parts that came back or changed (so you can see what happened and keep editing them)
  refreshAfterHistory(c = null, wasUndo = false) {
    let ids = null;
    if (c && this.tool === 'select') {
      if (c instanceof RemoveParts && wasUndo) ids = c.parts.map((p) => p.id);
      else if (c instanceof AddParts && !wasUndo) ids = c.parts.map((p) => p.id);
      else if (c instanceof PatchParts) ids = (wasUndo ? c.before : c.after).map((p) => p.id);
    }
    if (ids) { ids = ids.filter((id) => this.store.get(id)); if (ids.length && ids.length <= 400) { this.selection.clear(); for (const id of ids) this.selection.add(id); } }
    for (const id of [...this.selection]) if (!this.store.get(id)) this.selection.delete(id);
    this.onSelectionChanged();
  }
  deleteSelection() {
    const parts = this.selectedParts(); if (!parts.length) return;
    this.history.push(new RemoveParts(parts, parts.length > 1 ? `Delete ${parts.length} parts` : 'Delete')); this.sound('delete');
    this.ui.toast(parts.length > 1 ? `Deleted ${parts.length} parts` : 'Deleted', '', 1200);
  }
  maxReached(type, adding = 1) { const def = this.def(type); if (!def?.max) return false; return this.store.parts.filter((p) => p.type === type).length + adding > def.max; }
  addParts(parts, label) {
    const okParts = this._filterMax(parts);
    if (!okParts.length) return [];
    return this.history.push(new AddParts(this._withPids(okParts.map(({ freshId, ...p }) => ({ ...p, id: freshId || null }))), label)) || [];
  }
  // "saved forever" parts (def.persistId e.g. bonus_star, STAR_TYPES) get their own $pid inside the undoable add; any part that already
  // carries a $pid keeps it only while it is unique (copies, pastes and stamps get fresh ones, so two coins never share a save slot)
  _withPids(parts) {
    let used = null;
    return parts.map((p) => {
      const cur = p.props?.$pid; const has = cur != null && cur !== '';
      if (!has && !this.isPersistentType(p.type)) return p;
      used ??= new Set(this.store.parts.map((q) => q?.props?.$pid).filter((v) => v != null && v !== '').map(String));
      if (has && !used.has(String(cur))) { used.add(String(cur)); return p; }
      return { ...p, props: { ...(p.props || {}), $pid: newPid(used) } };
    });
  }
  // V1-09: while a game is open in the editor, Level Door / Link pickers list its levels (systems/hub.js)
  setEditingGame(game) { this.editingGame = game || null; try { hubSetEditingGame(this.editingGame); } catch (e) {} try { this.ui?.refreshCrumb?.(); this.ui?.layoutTopbar?.(); } catch (e) {}
  }
  duplicate() {
    const parts = this.selectedParts(); if (!parts.length) return;
    let off = null;
    // after an Alt+drag copy, Ctrl+D repeats the same offset (a row of copies in two keys)
    if (this.lastDup && this.lastDup.ids.length === parts.length && parts.every((p) => this.lastDup.ids.includes(p.id))) off = this.lastDup.off;
    if (!off) {
      let minX = Infinity, maxX = -Infinity;
      for (const p of parts) {
        const s = this.scene3d.sizeOf(p), def = this.def(p.type), [x] = partBase(def, p);
        const [w] = footprint(def, p, s[0], s[2]);
        minX = Math.min(minX, x - w / 2); maxX = Math.max(maxX, x + w / 2);
      }
      const g = this.snap ? this.gridSize : GRID; off = [Math.max(g, Math.ceil((maxX - minX) / g - 1e-6) * g), 0, 0];
    }
    const added = this.pasteClip(this.clipFor(parts), off, 'Duplicate');
    if (added.length) { this.setSelection(added.map((p) => p.id)); this.lastDup = { ids: added.map((p) => p.id), off }; this.ui.toast('Duplicated', 'good', 1100); }
  }
  copy() {
    const parts = this.selectedParts(); if (!parts.length) return;
    this.clipboard = this.clipFor(parts);
    lsSet(CLIP_KEY, JSON.stringify(this.clipboard)); // cross-level clipboard (other levels of the game, after a reload)
    const g = this.clipboard.groups.length; this.ui.toast(`Copied ${parts.length} part${parts.length > 1 ? 's' : ''}${g ? ` (${g} whole group${g > 1 ? 's' : ''})` : ''}`, 'good', 1100);
  }
  readClipboard() {
    let c = this.clipboard; const raw = lsGet(CLIP_KEY);
    if (raw) { try { const o = JSON.parse(raw); if (o && Array.isArray(o.parts) && o.parts.length && (!c || o.from !== c.from || JSON.stringify(o.parts) !== JSON.stringify(c.parts))) c = o; } catch (e) { /* ignore */ } }
    if (Array.isArray(c)) c = { parts: c, groups: [], names: [], rules: [], meta: {} }; // v2 in-memory shape
    return c && Array.isArray(c.parts) && c.parts.length ? c : null;
  }
  paste(inPlace = false) {
    const clip = this.readClipboard();
    if (!clip) { this.ui.toast('Nothing copied yet: select parts and press Ctrl+C', 'info'); return; }
    const c = this.selectionPivot(clip.parts);
    let off;
    if (inPlace) off = [0, 0, 0];
    else {
      let tx = c.x + 2, tz = c.z + 2, ty = c.y;
      const pt = this.mouse.in ? this.planeHit(this.layerY) : null;
      if (pt) { tx = pt.x; tz = pt.z; ty = this.layerY; }
      const g = this.snap ? this.gridSize : 0.01; off = [r2(Math.round((tx - c.x) / g) * g), ty - c.y, r2(Math.round((tz - c.z) / g) * g)];
    }
    const added = this.pasteClip(clip, off, inPlace ? 'Paste in place' : 'Paste');
    if (added.length) { this.setTool('select'); this.setSelection(added.map((p) => p.id)); }
  }
  rotateSel(dir) {
    if (this.turnOnWall(dir * 90)) return;
    if (this.tool === 'place' || this.tool === 'paint' || this.tool === 'path' || this.tool === 'scatter') { this.placeRot = (this.placeRot + dir + 4) % 4; this.refreshGhostType(); this.refreshHover(); this.ui.schedulePanel(true); return; }
    const parts = this.selectedParts(); if (!parts.length) return;
    const piv = this.selectionPivot(parts); const multi = parts.length > 1;
    this.editSelected((p) => {
      const out = { rot: (((p.rot || 0) + dir) % 4 + 4) % 4 };
      if (multi) { const ox = p.pos[0] - piv.x, oz = p.pos[2] - piv.z; const [nx, nz] = dir > 0 ? [oz, -ox] : [-oz, ox]; out.pos = [r2(piv.x + nx), p.pos[1], r2(piv.z + nz)]; }
      const pr = rotateRoutes(p.props, (dir * Math.PI) / 2); if (pr) out.props = { ...p.props, ...pr };
      return out;
    }, 'Rotate');
  }
  yawSel(deg) {
    if (this.turnOnWall(deg)) return;
    if (this.tool === 'place' || this.tool === 'paint' || this.tool === 'path' || this.tool === 'scatter') { const s = splitYaw(this.placeRot * 90 + this.placeYaw + deg); this.placeRot = s.rot; this.placeYaw = s.yaw; this.refreshHover(); this.ui.schedulePanel(true); return; }
    const parts = this.selectedParts(); const piv = parts.length > 1 ? this.selectionPivot(parts) : null; const a = (deg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
    this.editSelected((p) => {
      const out = splitYaw(totalYawDeg(p) + deg);
      if (piv) { const ox = p.pos[0] - piv.x, oz = p.pos[2] - piv.z; out.pos = [r2(piv.x + ox * c + oz * sn), p.pos[1], r2(piv.z - ox * sn + oz * c)]; } // several parts turn as one
      const pr = rotateRoutes(p.props, a); if (pr) out.props = { ...p.props, ...pr };
      return out;
    }, 'Turn');
  }
  nudge(ix, iz, fine = false) { const [dx, dz] = this.cam.relAxis(ix, iz); const st = fine ? 0.1 : this.snap ? this.gridSize : 0.25; this.editSelected((p) => ({ pos: [r2(p.pos[0] + dx * st), p.pos[1], r2(p.pos[2] + dz * st)] }), 'Nudge'); this.selectionLandingLine(true); }
  raise(dy) { this.editSelected((p) => ({ pos: [p.pos[0], r2(p.pos[1] + dy), p.pos[2]] }), dy > 0 ? 'Raise' : 'Lower'); this.selectionLandingLine(true); }
  focusSelection() {
    const parts = this.selectedParts();
    if (!parts.length) return this.frameLevel();
    const box = new THREE.Box3(); for (const p of parts) { const e = this.scene3d.entries.get(p.id); if (e) box.expandByObject(e.holder); }
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    this.cam.flyTo(c, Math.max(s.x, s.y, s.z) / 2);
  }
  // select every part of a category (from the "In this level" list) and glide the camera to them
  selectCategory(cat) {
    const ids = this.store.parts.filter((p) => (shelfOf(this.def(p.type)) || 'other') === cat).map((p) => p.id);
    if (!ids.length) return;
    if (this.tool !== 'select') this.setTool('select');
    this.setSelection(ids); this.focusSelection();
    this.ui.toast(`Selected ${ids.length} part${ids.length > 1 ? 's' : ''}`, 'good', 1100);
  }
  selectFranchise(fr) {
    const ids = this.store.parts.filter((p) => this.def(p.type)?.franchise === fr).map((p) => p.id);
    if (!ids.length) return;
    if (this.tool !== 'select') this.setTool('select');
    this.setSelection(ids); this.focusSelection();
    this.ui.toast(`Selected ${ids.length} part${ids.length > 1 ? 's' : ''}`, 'good', 1100);
  }
  selectType(type) {
    const ids = this.store.parts.filter((p) => p.type === type).map((p) => p.id); if (!ids.length) return;
    if (this.tool !== 'select') this.setTool('select');
    this.setSelection(ids); this.focusSelection();
  }
  // ---------------- surfaces ----------------
  surfacePickables(exclude) {
    if (!exclude && this._surfCache && this._surfGen === this.scene3d.pickGen) return this._surfCache;
    const out = [];
    for (const [id, e] of this.scene3d.entries) { if (exclude?.has(id) || e.hidden) continue; const c = this.def(e.part.type)?.category; if (NON_SURFACE.has(c)) continue; out.push(e.model); }
    if (!exclude) { this._surfCache = out; this._surfGen = this.scene3d.pickGen; }
    return out;
  }
  // highest up-facing surface under a footprint (centre + inset corners), at or below `limit`; null when nothing.
  // opts.skipWater: look through water parts (water fill, sculpt under a lake)
  restHeight(x, z, fx, fz, limit = Infinity, exclude = null, objs = null, opts = null) {
    objs = objs || this.surfacePickables(exclude);
    if (opts?.skipWater) objs = objs.filter((m) => this.def(this.store.get(m.userData.partId)?.type)?.category !== 'water');
    if (!objs.length) return null;
    this.scene3d.partsGroup.updateMatrixWorld();
    const ix = Math.max(0, fx * 0.42), iz = Math.max(0, fz * 0.42);
    objs = this.scene3d.cullForColumn(objs, x - ix - 0.05, x + ix + 0.05, z - iz - 0.05, z + iz + 0.05, Math.min(limit + 0.02, 400));
    if (!objs.length) return null;
    const pts = [[0, 0], [ix, iz], [-ix, iz], [ix, -iz], [-ix, -iz]];
    if (fx >= 3 || fz >= 3) pts.push([ix, 0], [-ix, 0], [0, iz], [0, -iz]);
    let best = null; const o = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0), nrm = new THREE.Vector3();
    for (const [dx, dz] of pts) {
      o.set(x + dx, Math.min(limit + 0.02, 400), z + dz); this.downRay.set(o, dn); this.downRay.far = 900;
      if (!this.downRay.camera) this.downRay.camera = this.camera || this.scene3d?.camera;
      for (const h of this.downRay.intersectObjects(objs, true)) {
        if (h.face) { nrm.copy(h.face.normal).transformDirection(h.object.matrixWorld); if (nrm.y < 0.15) continue; }
        if (best === null || h.point.y > best) best = h.point.y;
        break;
      }
    }
    return best;
  }
  dropToGround() {
    const parts = this.selectedParts(); if (!parts.length) return;
    const ex = new Set(parts.map((p) => p.id)); const objs = this.surfacePickables(ex); let moved = 0;
    this.editSelected((p) => {
      const s = this.scene3d.sizeOf(p), def = this.def(p.type), [x, base, z] = partBase(def, p);
      const [fx, fz] = footprint(def, p, s[0], s[2]);
      let y = this.restHeight(x, z, fx, fz, base + 0.01, ex, objs);
      if (y === null) y = base > 0 ? 0 : base;
      y = r2(y + p.pos[1] - base); if (Math.abs(y - p.pos[1]) > 1e-3) moved++;
      return { pos: [p.pos[0], y, p.pos[2]] };
    }, 'Drop to ground');
    this.ui.toast(moved ? `Dropped ${moved} part${moved > 1 ? 's' : ''} to the ground` : 'Already resting on the ground', moved ? 'good' : 'info', 1300);
  }
  // where "Test from here" puts the hero: the surface under the camera's focus point
  // where "Test here" puts the hero: a safe spot near the cursor (when it points at something) or the camera focus
  spawnPoint(useCursor = false) {
    const t = this.cam.goalTarget.clone();
    if (useCursor && this.mouse.in) { const hp = this.hitPart(true); if (hp) t.copy(hp.hit.point); }
    const safe = this.findSpawn(t); if (safe) return safe;
    const objs = this.surfacePickables(null).filter((m) => { const c = this.def(this.store.get(m.userData.partId)?.type)?.category; return c !== 'obstacles'; });
    let y = this.restHeight(t.x, t.z, 0.6, 0.6, t.y + 2, null, objs);
    if (y === null) y = this.restHeight(t.x, t.z, 0.6, 0.6, Infinity, null, objs);
    if (y === null) return null;
    return new THREE.Vector3(r2(t.x), r2(y) + 0.05, r2(t.z));
  }
  playFromHere(useCursor = false) {
    if (!this.store.parts.length) { this.ui.toast('Your level is empty: place some ground first', 'info', 2200); return; }
    this.cancelGesture(); this.autosave.flush(); this.scene3d.setSpawnMarker(null);
    if (this.preview?.on) this.setPreview(false);
    const spawnAt = this.spawnPoint(useCursor);
    if (!spawnAt) { this.ui.toast('No ground to stand on here: testing from Lad\u2019s place instead', 'info', 2200); this.play(); return; }
    const spawnYaw = wrapAngle(this.cam.yaw + Math.PI);
    this.deps.onPlay?.({ spawnAt, spawnYaw });
  }
  frameLevel(instant = false) {
    const parts = this.store.parts;
    if (!parts.length) { this.cam.goalTarget.set(0, this.layerY, 0); this.cam.goalDist = 24; }
    else {
      const box = new THREE.Box3(); for (const p of parts) box.expandByPoint(new THREE.Vector3(...p.pos));
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
      this.cam.focusOn(c, Math.max(s.x, s.z, 6) / 2); if (!instant) this.cam.flyT = 0.9;
    }
    if (instant) this.cam.snap();
  }
  play() {
    const ui = this.ui; const now = performance.now();
    if (ui && ((ui.coach && now - (ui.coachShownAt || 0) < 500) || now - (ui.coachClosedAt || -1e9) < 350)) return; // stray click from the coach card
    // R5: an empty level used to start a game where the hero falls forever ("Oops!" loop)
    if (!this.store.parts.length) { this.ui.toast('Your level is empty: place some parts first', 'info', 2600); return; }
    this.cancelGesture(); this.autosave.flush(); this.scene3d.setSpawnMarker(null);
    if (this.preview?.on) this.setPreview(false);
    if (this.def('start') && !this.store.parts.some((p) => p.type === 'start')) { this.askForLad(); return; }
    this.deps.onPlay?.();
  }
  // a level is played by the Lad in it: without one, Play asks where he should stand
  askForLad() {
    const ui = this.ui, close = () => ui.modal.close();
    ui.modal.show({ title: 'Where does Lad start?', iconName: 'characters', color: '#d9587a', size: 'small',
      body: h('div', { class: 'tb-confirm' }, h('p', {}, 'Lad is not in this level yet. He begins where you put him, looking the way he faces.')),
      foot: [h('button', { class: 'tb-act', onclick: () => { close(); this.pickType('start'); } }, 'I\u2019ll place him'),
        h('button', { class: 'tb-act primary', autofocus: true, onclick: () => { close(); this.addLad(); this.play(); } }, 'Put him in the middle and play')] });
  }
  addLad() {
    const y = this.restHeight(0, 0, 0.45, 0.45, Infinity) ?? this.restHeight(0, 0, 4, 4, Infinity) ?? 0;
    return this.addParts([{ type: 'start', pos: [0, r2(y), 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }], 'Place Lad');
  }
  replaceLevel(level, label) {
    const before = this.store.toJSON();
    if (label === 'New level' || label === 'Load sample') level = stampSkybox({ ...level, settings: { ...level.settings } }); // successor: new levels start in the grass world
    this.history.push(new ReplaceLevel(before, level, label));
    this.setLayer(0); this.frameLevel();
  }
  openSkybox() { return openSkyboxEditor(this); } // successor: arrange the scenery around the level (settings.skybox)
  setName(name) { const n = String(name || '').trim().slice(0, 60) || 'My Level'; const cur = this.store.getLevel().name; if (n === cur) return; this.history.push(new SetSettings({ name: cur }, { name: n }, 'Rename')); }
  setSettings(patch, label = 'Settings') {
    patch = storable(this.store.getLevel(), patch);
    const cur = this.store.getLevel().settings; const before = {}; for (const k of Object.keys(patch)) before[k] = cur[k];
    if (Object.keys(patch).every((k) => patch[k] === cur[k])) return;
    this.history.push(new SetSettings(before, patch, label));
  }

  // ---------------- picking ----------------
  setMouse(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX; this.mouse.y = e.clientY;
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.camera.updateMatrixWorld(); this.raycaster.setFromCamera(this.ndc, this.camera);
  }
  hitPart(surfaceOnly = false) {
    this.scene3d.partsGroup.updateMatrixWorld();
    const objs = this.scene3d.cullForRay(this.raycaster.ray, surfaceOnly ? this.surfacePickables(null) : this.scene3d.getPickables());
    const hits = this.raycaster.intersectObjects(objs, true);
    let solid = null;
    for (const h of hits) { let o = h.object; while (o && o.userData.partId === undefined) o = o.parent; if (o && (o.visible !== false || o.userData.inJoin) && this.store.get(o.userData.partId)) { solid = { id: o.userData.partId, hit: h }; break; } }
    return surfaceOnly ? solid : this.volumeHit(solid) || solid;
  }
  // p2_tabpick ("I can't select a placed piece of encounter grass"): Volumes-layer parts (zones, triggers, camera / view volumes, currents)
  // are `pass` outside the Volume / Wire / Water tools so they never swallow clicks meant for the parts INSIDE them (editor_ux 7.3), but
  // that made them impossible to select at all. Now a volume the ray meets before any other part is picked, unless the part hit behind it
  // is inside the volume (its centre in the volume's box, or the hit point inside a volume at least as wide as that part): then that part
  // wins. The ground / a big floor under a zone is not "inside" it, a coin in a trigger box or a crate in a camera room is.
  volumeHit(solid) {
    const S = this.scene3d; const vols = S.passPickables?.(); if (!vols?.length) return null;
    for (const h of this.raycaster.intersectObjects(S.cullForRay(this.raycaster.ray, vols), true)) {
      let o = h.object; while (o && o.userData.partId === undefined) o = o.parent;
      const id = o?.userData.partId; if (!o || (o.visible === false && !o.userData.inJoin) || !this.store.get(id)) continue;
      if (!solid) return { id, hit: h };
      if (h.distance > solid.hit.distance + 0.05) return null; // behind the part hit (a flat lane / current lying ON the ground still counts)
      const ve = S.entries.get(id), se = S.entries.get(solid.id); if (!ve || !se) return null;
      const vb = S.boxFor(ve), sb = S.boxFor(se);
      if (vb.containsPoint(sb.getCenter(_pv))) return null;
      const inner = _pb.copy(vb).expandByScalar(-0.05);
      if (inner.containsPoint(solid.hit.point) && sb.max.x - sb.min.x <= vb.max.x - vb.min.x + 1e-3 && sb.max.z - sb.min.z <= vb.max.z - vb.min.z + 1e-3) return null;
      return { id, hit: h };
    }
    return null;
  }
  planeHit(y) {
    const pp = this._placePlane;
    if (pp) { const v = new THREE.Vector3(); if (this.raycaster.ray.intersectPlane(pp.plane, v)) { v.y = y; return v; } }
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y); const v = new THREE.Vector3(); return this.raycaster.ray.intersectPlane(pl, v) ? v : null;
  }
  // W4K placement plane (2D editing, view kit): setPlacementPlane(plane: THREE.Plane | null, snapFn?(r, hit, free, ed) -> placement)
  // makes the plane the work surface: planeHit(y) intersects it (keeping y), and computePlacement hands its surface result `r`
  // (or null) plus the cursor hit on the plane (Vector3 | null) to snapFn, which returns the final placement. null restores.
  // more = { drag(ptr), cells(from, to) } take over moving a piece and what a drag while placing lays down (bands/build.js)
  setPlacementPlane(plane, snapFn = null, more = null) { this._placePlane = plane?.isPlane ? { plane, snap: typeof snapFn === 'function' ? snapFn : null, ...more } : null; try { this.refreshHover?.(); } catch (e) {} }
  computePlacement(free = false) {
    const held = this.keyPlacement(); if (held) return held;
    const pp = this._placePlane; if (!pp) return this._surfacePlacement(free);
    let r = null; try { r = this._surfacePlacement(free); } catch (e) { r = null; }
    if (!pp.snap) return r;
    const v = new THREE.Vector3(); const hit = this.raycaster.ray.intersectPlane(pp.plane, v) ? v : null;
    return pp.snap(r, hit, free, this);
  }
  // where would a new part go under the cursor? Rests on whatever surface is under the footprint (flat tops,
  // slopes, curved tops), sticks to side faces, or falls back to the build layer.
  _surfacePlacement(free = false) {
    const def = this.def(this.placeType); if (!def) return null;
    const brush = this.placePart(), sz = defSize(def, brush), sc = this.placeScale;
    const w = sz[0] * sc[0], hgt = sz[1] * sc[1], d = sz[2] * sc[2];
    const [fx, fz] = footprint(def, brush, w, d);
    const [ox, oy, oz] = partBase(def, brush);
    const cx = (v, size) => (free ? v : this.snapCell(v, size, 'x')), cz = (v, size) => (free ? v : this.snapCell(v, size, 'z'));
    // Place the pivot under the pointer. On real surfaces rest the base on the
    // surface. On an empty build plane the pivot itself snaps to the layer.
    const out = (x, y, z, onPart, surface = false) => ({ pos: [r2(x), r2(y - (onPart ? oy : 0)), r2(z)], rot: this.placeRot, yaw: this.placeYaw, fx, fz, onPart, surface,
      ...(def.baseFor ? { baseOffset: [ox, oy, oz] } : {}) });
    const hp = this.alt ? null : this.hitPart(true); // Alt: strictly on the slice
    if (hp) {
      const face = this.faceAt(hp), part = face.part, at = face.point;
      if (face.kind === 'side') return this.wallPlacement(face, brush, { free, turn: this.wallTurn });
      const x = cx(at.x, fx), z = cz(at.z, fz);
      if (face.kind === 'top') {
        let y = this.restHeight(x + ox, z + oz, fx, fz, at.y + 1.0);
        if (y === null || y < at.y - 0.01) y = at.y;
        if (!free && this.snapOn('y')) { const s = Math.round(y / HEIGHT_STEP) * HEIGHT_STEP; if (Math.abs(s - y) < 0.07) y = s; }
        return out(x, y, z, part, true);
      }
      let y = at.y - hgt; if (!face.box && !free && this.snapOn('y')) y = Math.floor(y / HEIGHT_STEP + 0.05) * HEIGHT_STEP;
      return { ...out(x, y, z, part), under: true };
    }
    const p = this.planeHit(this.layerY); if (!p) return null;
    return out(cx(p.x, fx), this.layerY, cz(p.z, fz), null);
  }
  // cells between two placements (row or rect), stepping by footprint
  cellsBetween(a, b, area) {
    if (this._placePlane?.cells) return this._placePlane.cells(a, b);
    const out = []; const sx = this.snap ? a.fx : Math.max(0.25, a.fx), sz = this.snap ? a.fz : Math.max(0.25, a.fz);
    let nx = Math.round((b.pos[0] - a.pos[0]) / sx), nz = Math.round((b.pos[2] - a.pos[2]) / sz);
    if (!area) { if (Math.abs(nx) >= Math.abs(nz)) nz = 0; else nx = 0; }
    // no fixed row / area cap (editor_ux.md 11.1): one drag places up to 2,000 parts (the budget), the hover tag warns past 200
    const tpl = this.def(this.placeType)?.isTemplate;
    if (tpl) { nx = 0; nz = 0; } else if (area) { const k = Math.min(1, Math.sqrt(2000 / Math.max(1, (Math.abs(nx) + 1) * (Math.abs(nz) + 1)))); nx = Math.trunc(nx * k); nz = Math.trunc(nz * k); } else { nx = clamp(nx, -1999, 1999); nz = clamp(nz, -1999, 1999); }
    const objs = a.surface ? this.surfacePickables(null) : null;
    for (let i = 0; i <= Math.abs(nx); i++) for (let j = 0; j <= Math.abs(nz); j++) {
      const x = r2(a.pos[0] + Math.sign(nx) * i * sx), z = r2(a.pos[2] + Math.sign(nz) * j * sz);
      let y = a.pos[1];
      // painting across a surface follows it (hills, ramps); painting on the layer stays flat
      if (objs && (i || j)) {
        const [ox,oy,oz] = a.baseOffset || [0,0,0];
        const ry = this.restHeight(x+ox, z+oz, a.fx, a.fz, a.pos[1]+oy+1.0, null, objs);
        if (ry !== null) y = r2(ry-oy);
      }
      out.push({ pos: [x, y, z], rot: a.rot, yaw: a.yaw });
    }
    return out;
  }
  refreshHover() {
    if (!this.active) return;
    if ((!this.mouse.in && !this.keyPlacement()) || this.cam.dragging || this.ui.modal.open) { this.scene3d.showGhosts([]); if (this.scatterRing) this.scatterRing.visible = false; this.scene3d.setHover(null); this.hoverId = null; this.ui.hoverTag(null); this.ui.refreshStatus(); return; }
    const t = this.tool;
    const ct = this.customTool(t);
    if (ct?.onHover) { this.scene3d.showGhosts([]); try { ct.onHover(this); } catch (err) { console.warn('[Editor] tool hover failed', err); } this.ui.refreshStatus(); return; }
    if (t === 'path' && this.placeType) { this.refreshGhostType(); this.scene3d.setHover(null); this.pathHover(); this.ui.refreshStatus(); return; }
    if (t === 'scatter') { this.scene3d.setHover(null); this.scatterHover(); this.ui.refreshStatus(); return; }
    if ((t === 'place' || t === 'paint') && this.placeType) {
      this.refreshGhostType();
      const row = this.ptr?.kind === 'paint' ? this.ptr : null, wallRow = row?.start.wall ? row.start : null;
      const pl = this.computePlacement(this.shift || !this.snap) || wallRow;
      this.curPlacement = pl;
      if (!pl) { this.scene3d.showGhosts([]); this.ui.hoverTag(null); return; }
      const cells = wallRow ? this.wallCells(wallRow, row.area) : row ? this.cellsBetween(row.start, pl, row.area) : [pl];
      this.ptrCells = cells;
      this.scene3d.showGhosts(cells, this.maxReached(this.placeType, cells.length));
      const clash = cells.length === 1 ? pl.overlap : null;
      this.scene3d.showGhostFrames(pl.byKeys || this.alt || clash ? this.ghostBoxes(cells.slice(0, 60)) : null, !!clash);
      this.showLandingLine(cells.length === 1 && !pl.onPart ? this.ghostBoxes(cells)[0].pos : null);
      this.cursorWorld = pl.pos; this.scene3d.setHover(null);
      if (pl.byKeys) { this.keyTag(); this.ui.refreshStatus(); return; }
      this.ui.hoverTag(cells.length > 200 ? `${cells.length} × ${this.placeName()}: that is a lot of parts (a stretched one is lighter)` : cells.length > 1 ? `${cells.length} × ${this.placeName()}` : pl.onPart ? this.placedOn(pl) : this.alt ? `on the slice · ${fmtM(this.layerY)} m` : null, this.mouse.x, this.mouse.y, 'place');
    } else {
      this.scene3d.showGhosts([]);
      // Size handles: highlight + what the drag does
      if (t === 'select' && !this.ptr && this.gizmoMode === 'scale' && this.selection.size) {
        const hd = this.scene3d.pickHandle(this.raycaster); this.scene3d.hoverHandle(hd);
        if (hd) { this.scene3d.setHover(null); this.hoverId = null; this.canvas.style.cursor = hd.type === 'corner' ? 'nwse-resize' : hd.axis === 'y' ? 'ns-resize' : 'ew-resize'; this.ui.hoverTag(hd.type === 'corner' ? 'Drag to scale · Alt from the centre · Ctrl spread only' : 'Drag to stretch this side · Alt both sides · Ctrl spread only', this.mouse.x, this.mouse.y, ''); this.ui.refreshStatus(); return; }
      }
      const hp = this.ptr ? null : this.hitPart();
      this.hoverId = hp?.id ?? null;
      const p = hp ? this.store.get(hp.id) : null;
      this.scene3d.setHover(p && !(t === 'select' && this.selection.has(p.id)) ? p : null, t === 'erase' ? 0xff4d4d : 0xffffff);
      const g = this.planeHit(this.layerY); this.cursorWorld = g ? [r2(g.x), this.layerY, r2(g.z)] : null;
      this.canvas.style.cursor = t === 'erase' ? (p ? 'pointer' : 'crosshair') : p ? 'pointer' : 'default';
      let tag = p && !this.ptr ? (t === 'erase' ? 'Erase ' : '') + this.nameOf(p) : null;
      if (p && t === 'select' && !this.ptr) { const g = this.stuckGroupOf(p); if (g) tag += ` · group “${g}” (double-click to edit one)`; }
      if (!p && !this.ptr && (t === 'select' || t === 'erase')) { const lk = this.lockedUnderCursor(); if (lk) { tag = `Locked: ${this.nameOf(lk)} · Ctrl+Shift+L unlocks all`; this.canvas.style.cursor = 'not-allowed'; } }
      this.ui.hoverTag(tag, this.mouse.x, this.mouse.y, t === 'erase' ? 'erase' : '');
    }
    this.ui.refreshStatus();
  }

  // ---------------- input ----------------
  bindInput() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    addEventListener('pointermove', (e) => this.onMove(e));
    addEventListener('pointerup', (e) => this.onUp(e));
    c.addEventListener('pointerenter', () => { this.mouse.in = true; });
    c.addEventListener('pointerleave', () => { this.mouse.in = false; if (!this.ptr) this.refreshHover(); });
    c.addEventListener('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.setMouse(e); this.cam.wheel(e.deltaY * (e.deltaMode === 1 ? 30 : 1), this.hitPart()?.hit.point || this.planeHit(this.layerY)); }, { passive: false });
    c.addEventListener('dblclick', (e) => {
      if (!this.active || this.tool !== 'select') return; this.setMouse(e); const hp = this.hitPart();
      const sg = hp ? this.stuckGroupOf(this.store.get(hp.id)) : null;
      if (sg) { this.enterGroup(sg); this.setSelection([hp.id]); }
      else if (hp) { this.setSelection([hp.id]); this.focusSelection(); } else { const p = this.planeHit(this.layerY); if (p) this.cam.goalTarget.set(p.x, this.layerY, p.z); }
    });
    addEventListener('keydown', (e) => this.onKey(e, true));
    addEventListener('keyup', (e) => this.onKey(e, false));
    addEventListener('blur', () => { this.keys.clear(); this.cam.keys.clear(); this.spaceDown = false; this.shift = false; this.alt = false; });
    // FX-input: keyups a panel ate (Library / Share stop them) or that came while the editor was inactive (released in play) and the
    // shared release-alls (blur, hidden, a modal, play start) reach the fly-camera keys too: no camera drifting on by itself
    subscribeKeys((ev) => { if (ev.type === 'releaseAll') { this.keys.clear(); this.cam.keys.clear(); this.spaceDown = false; this.shift = false; this.alt = false; } else if (ev.type === 'up') { if (ev.code === 'AltLeft' || ev.code === 'AltRight') this.alt = false; this.keys.delete(ev.code); this.cam.keys.delete(ev.code); } });
  }
  onDown(e) {
    if (!this.active || this.ui.modal.open) return;
    this.ui.closePopovers?.();
    this.mouse.in = true; this.setMouse(e);
    document.activeElement?.blur?.();
    try { sfx.unlock(); } catch (err) {}
    if (e.button === 2 || e.button === 1 || (e.button === 0 && this.spaceDown)) {
      if (e.button === 0 && this.spaceDown) this.spaceDragged = true;
      this.cam.startDrag(e.button === 2 ? (e.shiftKey ? 'pan' : 'orbit') : 'pan', e); this.capture(e); this.refreshHover(); return;
    }
    if (e.button !== 0) return;
    if (this.tc.enabled && (this.tc.dragging || this.tc.axis)) return;
    this.shift = e.shiftKey; this.alt = e.altKey;
    this.closeCorePop?.();
    if (this.keyPlacement()) { if (!this.pointerTakesOver(e.clientX, e.clientY)) { this.placeAtKeys(); return; } }
    // Alt: click = eyedropper; drag on a part = drag a copy (Select tool); drag on empty space = orbit (Alt+Shift = pan), for trackpads
    // a registered tool may claim Alt+drag first (Terrain > Push / pull: Alt+drag a face = extrude); `wantsAlt` is a flag or (e, ed) => bool
    if (e.altKey) { const ct0 = this.customTool(this.tool); let wa = false; try { wa = typeof ct0?.wantsAlt === 'function' ? !!ct0.wantsAlt(e, this) : !!ct0?.wantsAlt; } catch (err) { wa = false; }
      if (wa && ct0.onPointerDown) { this.ptr = { kind: 'custom', tool: ct0 }; this.capture(e); try { ct0.onPointerDown(e, this); } catch (err) { console.warn('[Editor] tool pointerdown failed', err); } return; } }
    // while placing (Place, Paint, Line brush) Alt means "strictly on the slice": the click places; Alt+Shift+drag still orbits for trackpads
    const placing = !!this.placeType && (this.tool === 'place' || this.tool === 'paint' || this.tool === 'path');
    if (e.altKey && !(placing && !e.shiftKey)) { const hp = this.hitPart(); this.ptr = { kind: 'alt', placing, x: e.clientX, y: e.clientY, hp, shift: e.shiftKey }; this.capture(e); return; }
    // Size gizmo handles come before parts (editor_ux.md 19 note 5)
    if (this.tool === 'select' && this.gizmoMode === 'scale' && this.selection.size) { const hd = this.scene3d.pickHandle(this.raycaster); if (hd && this.beginScaleDrag(hd, e)) return; }
    const t = this.tool;
    const ct = this.customTool(t);
    if (ct) { if (ct.onPointerDown) { this.ptr = { kind: 'custom', tool: ct }; this.capture(e); try { ct.onPointerDown(e, this); } catch (err) { console.warn('[Editor] tool pointerdown failed', err); } } return; }
    if (t === 'path') { if (this.placeType) this.pathClick(e); return; }
    if (t === 'scatter') { this.capture(e); this.scatterBegin(); return; }
    if (t === 'place' || t === 'paint') {
      const pl = this.computePlacement(this.shift || !this.snap); if (!pl) return;
      this.ptr = { kind: 'paint', start: pl, area: t === 'paint', x: e.clientX, y: e.clientY }; this.capture(e); this.refreshHover(); return;
    }
    if (t === 'erase') { this.ptr = { kind: 'erase', removed: [] }; this.capture(e); this.eraseUnder(); return; }
    // select
    const hp = this.hitPart();
    if (hp) {
      const grp = this.expandStuck([hp.id]); // a stuck group selects as one
      // Shift / Ctrl: a click toggles the part, a drag box-selects (adding) even when it starts on a part. Levels are mostly ground,
      // so "drag empty space" alone left no way to box-select coins standing on a slab (a plain drag there moves the slab)
      if (e.shiftKey || e.ctrlKey || e.metaKey) { this.ptr = { kind: 'marquee', x: e.clientX, y: e.clientY, additive: true, started: false, toggle: { id: hp.id, grp } }; this.capture(e); return; }
      if (!this.selection.has(hp.id)) this.setSelection(grp);
      const parts = this.selectedParts();
      const y = this.store.get(hp.id).pos[1];
      this.ptr = { kind: 'move', x: e.clientX, y: e.clientY, started: false, planeY: hp.hit.point.y, grab: this.planeHit(hp.hit.point.y) || hp.hit.point.clone(), base: parts.map((p) => structuredClone(p)), py: y, clickId: hp.id };
      this.capture(e);
    } else {
      this.ptr = { kind: 'marquee', x: e.clientX, y: e.clientY, additive: e.shiftKey || e.ctrlKey || e.metaKey, started: false }; this.capture(e);
    }
  }
  capture(e) { try { this.canvas.setPointerCapture(e.pointerId); } catch (err) {} }
  onMove(e) {
    if (!this.active) return;
    this.shift = e.shiftKey; this.alt = e.altKey;
    if (this.cam.dragging) { this.cam.moveDrag(e); return; }
    const pd = this.ui.paletteDrag;
    if (pd?.keep) { const el = e.target.closest?.('[data-inside-drop]') || null; if (el !== this._dropSlot) { this._dropSlot?.classList.remove('over'); this._dropSlot = el; el?.classList.add('over'); } }
    if (pd && !pd.moved && e.target === this.canvas && Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 8) { pd.moved = true; this.pickType(pd.id); }
    if (e.target !== this.canvas && !this.ptr) { if (this.mouse.in) { this.mouse.in = false; this.refreshHover(); } return; }
    if (e.target === this.canvas) this.mouse.in = true;
    this.setMouse(e);
    if (this.keyPlace && !this.ptr && !this.pointerTakesOver(e.clientX, e.clientY)) return;
    const p = this.ptr;
    const ct = this.customTool();
    if (ct?.onPointerMove) { try { ct.onPointerMove(e, this); } catch (err) { console.warn('[Editor] tool pointermove failed', err); } if (p?.kind === 'custom') return; }
    if (p?.kind === 'alt') {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 4) return;
      if (p.hp && !p.shift && this.tool === 'select') this.beginDupDrag(p, e);
      else { this.ptr = null; this.cam.startDrag(p.shift && !p.placing ? 'pan' : 'orbit', { clientX: p.x, clientY: p.y }); this.cam.moveDrag(e); }
      return;
    }
    if (p?.kind === 'scale') { this.moveScaleDrag(e); return; }
    if (p?.kind === 'move') {
      if (!p.started && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) { p.started = true; this.beginEdit(); this.canvas.style.cursor = 'grabbing'; this.ui.hoverTag(null); }
      if (p.started) {
        this.dragMove(p);
      }
      return;
    }
    if (p?.kind === 'marquee') {
      if (!p.started && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) { p.started = true; this.ui.marquee(true); }
      if (p.started) this.ui.marquee(true, p.x, p.y, e.clientX, e.clientY);
      return;
    }
    if (p?.kind === 'erase') { this.eraseUnder(); return; }
    if (p?.kind === 'scatter') { this.scatterDab(); return; }
    this.lastMoveDirty = true; this.refreshHover(); this.lastMoveDirty = false;
  }
  onUp(e) {
    if (!this.active) return;
    if (this.cam.dragging && (e.button === 2 || e.button === 1 || e.button === 0)) {
      const d = this.cam.endDrag(); if (this.keyPlace) this.keyPlace.mouse = { x: e.clientX, y: e.clientY };
      // right-click without drag in place mode: back to select (quick cancel)
      if (d && d.moved < 4 && e.button === 2 && this.tool === 'path' && this.pathPts.length >= 2) this.finishPath();
      else if (d && d.moved < 4 && e.button === 2 && this.tool === 'path' && this.pathPts.length) this.cancelPath();
      else if (d && d.moved < 4 && e.button === 2 && (this.tool === 'place' || this.tool === 'paint' || this.tool === 'path' || this.tool === 'scatter')) this.setTool('select');
      this.refreshHover(); return;
    }
    if (this.ui.paletteDrag) {
      const pd = this.ui.paletteDrag, slot = e.target.closest?.('[data-inside-drop]'); this.ui.paletteDrag = null; this._dropSlot = null;
      if (pd.keep) { // the panel stood still meanwhile, so a slot of what was selected could be reached (insideSection.js)
        if (slot?._drop) { if (this.tool !== 'select') this.setTool('select'); this.setSelection(pd.keep); slot._drop(pd.id); return; }
        this.ui.schedulePanel(true);
      }
      if (e.target === this.canvas && pd.moved && this.curPlacement && this.placeType) this.commitPlacement([this.curPlacement]);
      return;
    }
    const p = this.ptr; if (!p) return;
    if (p.kind === 'scale') { this.endScaleDrag(); this.refreshHover(); return; }
    this.ptr = null;
    if (p.kind === 'alt' && p.placing) { // Alt+Shift+click while placing: off-grid, on the slice
      this.setMouse(e); if (this.tool === 'path') this.pathClick(e); else { const pl = this.computePlacement(true); if (pl) this.commitPlacement([pl]); }
      this.refreshHover(); return;
    }
    if (p.kind === 'alt') { // Alt+click without a drag: eyedropper
      this.pickUnder(p.hp); return;
    }
    if (p.kind === 'custom') { try { p.tool.onPointerUp?.(e, this); } catch (err) { console.warn('[Editor] tool pointerup failed', err); } return; }
    if (p.kind === 'paint') { this.setMouse(e); const cells = this.ptrCells?.length ? this.ptrCells : [p.start]; this.commitPlacement(cells); }
    else if (p.kind === 'scatter') { this.ptr = p; this.scatterEnd(); this.ptr = null; }
    else if (p.kind === 'erase') {
      if (p.removed.length) { this.sound('delete'); this.history.push(new RemoveParts(p.removed, p.removed.length > 1 ? `Erase ${p.removed.length} parts` : 'Erase', p.at), false); }
    } else if (p.kind === 'move') {
      this.scene3d.setGuides(null);
      if (p.started && p.dupCmd) this.finishDupDrag(p);
      else if (p.started) this.commitEdit('Move');
      else if (this.selection.size > 1 && !e.shiftKey) { const grp = this.expandStuck([p.clickId]); if (grp.length !== this.selection.size) this.setSelection(grp); }
      this.canvas.style.cursor = '';
    } else if (p.kind === 'marquee') {
      if (p.started) {
        const r = this.canvas.getBoundingClientRect();
        const x0 = Math.min(p.x, e.clientX), x1 = Math.max(p.x, e.clientX), y0 = Math.min(p.y, e.clientY), y1 = Math.max(p.y, e.clientY);
        const ids = this.marqueeIds(x0, y0, x1, y1, e.altKey);
        this.setSelection(this.expandStuck(ids), p.additive);
        this.ui.marquee(false);
      } else if (p.toggle) { const { id, grp } = p.toggle; if (this.selection.has(id)) { for (const q of grp) this.selection.delete(q); } else for (const q of grp) this.selection.add(q); this.onSelectionChanged(); }
      else if (!p.additive) this.clearSelection();
    }
    this.refreshHover();
  }
  // eyedropper: take the piece under the pointer (Alt+click, or I in any tool) as the one to place
  pickUnder(hp) {
    if (hp) { const q = this.store.get(hp.id); if (q) { const opts = q.type === 'polygon_decor' ? drawingBrush(q) : { props: { ...plainProps(q), ...(q.props?.$size ? { $size: q.props.$size } : {}) }, rot: q.rot, yaw: q.yaw, scale: q.scale }; this.pickType(q.type, { ...opts, fromEyedropper: true }); this.ui.toast('Picked ' + this.nameOf(q) + ' (eyedropper)', 'good', 1300); } }
  }
  commitPlacement(cells) {
    if (!cells.length) return;
    const def = this.def(this.placeType);
    if (def?.isTemplate) return this.commitTemplate(def, cells[0]);
    if (this.maxReached(this.placeType, cells.length)) { this.ui.toast(`Only ${def?.max ?? 1} ${def?.label ?? 'of this part'} allowed. Select it to move it.`, 'bad', 2600); return; }
    // skip cells that already hold an identical part at the same spot (painting over)
    // Different designs can share an anchor. Match their full placement,
    // using the same check as the editor's Remove duplicate action.
    const same = (a, b) => a.type === 'polygon_decor' ? sameSpot(a, b) :
      a.type === b.type && Math.abs(a.pos[0] - b.pos[0]) < 1e-3 && Math.abs(a.pos[1] - b.pos[1]) < 1e-3 && Math.abs(a.pos[2] - b.pos[2]) < 1e-3;
    const base = this.placePart();
    const parts = cells.map((c) => ({ ...structuredClone(base), pos: c.pos, rot: c.rot, yaw: c.yaw })).filter((np) => !this.store.parts.some((q) => same(q, np)));
    if (!parts.length) return;
    const added = this.addParts(parts, parts.length > 1 ? `Paint ${parts.length} parts` : 'Place ' + (def?.label ?? ''));
    if (added.length) this.sound(added.length > 1 ? 'paint' : 'place');
    this.addRecent(this.placeType);
    this.scene3d.ghostGroup.scale.setScalar(1);
  }
  commitTemplate(def, cell) {
    const yawR = partYaw(cell), c = Math.cos(yawR), sn = Math.sin(yawR);
    const parts = def.parts.map((p) => {
      const [lx, ly, lz] = p.pos; const s = splitYaw(totalYawDeg(p) + totalYawDeg(cell));
      return { ...structuredClone(p), pos: [r2(cell.pos[0] + lx * c + lz * sn), r2(cell.pos[1] + ly), r2(cell.pos[2] - lx * sn + lz * c)], ...s, props: this.defaultProps(this.registry.getDef(p.type), p.props) };
    });
    const added = this.addParts(parts, 'Place ' + def.label);
    if (added.length) { this.addRecent(def.id); this.sound('stamp'); this.ui.toast(`Placed ${def.label} (${added.length} parts)`, 'good', 1400); }
  }
  eraseUnder() {
    const hp = this.hitPart(); if (!hp) return;
    const p = this.store.get(hp.id); this.ptr.removed.push(structuredClone(p)); (this.ptr.at ||= []).push(this.store.level.parts.indexOf(p)); this.store.removeParts([hp.id]);
  }
  cancelGesture(discard = false) {
    const p = this.ptr; this.ptr = null;
    this.scene3d?.setGuides(null);
    if (p?.kind === 'scale') { if (p.started) { if (discard) { this.store.patchParts(p.base.map((b) => ({ id: b.id, patch: xform(b) }))); this.editBefore = null; } else this.commitEdit('Resize'); } this.scene3d.hoverHandle(null); this.ui?.hoverTag(null); this.updateGizmo(); }
    if (p?.kind === 'move' && p.started && p.dupCmd) { if (discard) { this.editBefore = null; this.history.undo(); this.history.redoStack.pop(); this.history.onChange(); } else this.finishDupDrag(p); this.canvas.style.cursor = ''; p.started = false; }
    if (p?.kind === 'move' && p.started) {
      if (discard) { this.liveApply(p.base, (b) => xform(b)); this.editBefore = null; } else this.commitEdit('Move');
      this.canvas.style.cursor = '';
    }
    if (p?.kind === 'erase' && p.removed.length) this.history.push(new RemoveParts(p.removed, 'Erase', p.at), false);
    if (p?.kind === 'scatter') { this.ptr = p; this.scatterEnd(); this.ptr = null; }
    if (p?.kind === 'marquee') this.ui?.marquee(false);
    this.cam.endDrag(); this.scene3d?.showGhosts([]);
  }
  onKey(e, down) {
    if (!this.active) return;
    const code = e.code;
    if (code === 'ShiftLeft' || code === 'ShiftRight') { this.shift = down; if (!this.redrag() && this.mouse.in) this.refreshHover(); }
    if (code === 'AltLeft' || code === 'AltRight') {
      this.alt = down && !(e.ctrlKey && code === 'AltRight'); // AltGr reports Ctrl+Alt
      if (this.redrag()) { e.preventDefault(); return; }
      // a bare Alt press would move the focus to the browser's menu bar
      if (this.placeType && (this.tool === 'place' || this.tool === 'paint' || this.tool === 'path') && !isTyping(e) && !this.ui.modal.open) { e.preventDefault(); if (this.mouse.in) this.refreshHover(); }
    }
    if (!down) {
      this.cam.keys.delete(code);
      // Space: a tap toggles the Preview clock, holding it while dragging still pans (editor_ux.md 21 decision 1, both kept)
      if (code === 'Space') { const tap = this.spaceDown && !this.spaceDragged && !this.ptr && !this.cam.dragging && performance.now() - (this.spaceAt || 0) < 600; this.spaceDown = false; this.spaceDragged = false; this.canvas.style.cursor = ''; if (tap && !isTyping(e) && !this.ui.modal.open) this.togglePreview(); }
      return;
    }
    if (this.ui.modal.open) { if (code === 'Escape') { e.preventDefault(); this.ui.modal.close(); } return; }
    if (isTyping(e)) { if (code === 'Escape') document.activeElement.blur(); return; }
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl) {
      const k = { KeyZ: () => (e.shiftKey ? this.redo() : this.undo()), KeyY: () => this.redo(), KeyD: () => this.duplicate(),
        KeyC: () => (e.shiftKey ? this.copySettings() : this.copy()), KeyV: () => (e.shiftKey ? this.pasteSettings() || this.paste(true) : this.paste()),
        KeyA: () => this.selectAll(), KeyS: () => (e.shiftKey ? this.ui.openSaveStamp() : this.ui.openSave()),
        KeyG: () => (e.shiftKey ? this.ungroupSelection() : this.groupSelection()), KeyL: () => (e.shiftKey ? this.unlockAll() : this.lockSelection()),
        KeyO: () => { if (this.ui.togglePanel) this.ui.togglePanel('outliner'); }, KeyK: () => this.ui.openCmdk?.(), KeyP: () => e.shiftKey && this.ui.openCmdk?.() }[code];
      if (k) { e.preventDefault(); k(); }
      return;
    }
    const ct = this.customTool();
    if (this.placeKey(e)) { e.preventDefault(); return; }
    if (e.altKey) {
      const ak = { BracketLeft: () => this.stepSlice(-1, 'jump'), BracketRight: () => this.stepSlice(1, 'jump'), KeyH: () => this.showAll(), ArrowLeft: () => this.nudge(-1, 0, true), ArrowRight: () => this.nudge(1, 0, true), ArrowUp: () => this.nudge(0, 1, true), ArrowDown: () => this.nudge(0, -1, true), PageUp: () => this.raise(0.1), PageDown: () => this.raise(-0.1) }[code];
      if (e.shiftKey && !ct && (code === 'ArrowUp' || code === 'ArrowDown')) { e.preventDefault(); this._keyRepeat = !!e.repeat; try { this.raise(code === 'ArrowUp' ? 0.1 : -0.1); } finally { this._keyRepeat = false; } return; }
      if (ak) { e.preventDefault(); this._keyRepeat = !!e.repeat; try { ak(); } finally { this._keyRepeat = false; } }
      return;
    }
    if (ct?.onKey) { let used = false; try { used = !!ct.onKey(e, this); } catch (err) { console.warn('[Editor] tool key failed', err); } if (used) { e.preventDefault(); return; } }
    if (this.tool === 'path' && this.pathPts.length) {
      const pk = { Enter: () => this.finishPath(), NumpadEnter: () => this.finishPath(), Backspace: () => this.undoPathPoint(), Delete: () => this.undoPathPoint(), Escape: () => this.cancelPath() }[code];
      if (pk) { e.preventDefault(); pk(); return; }
    }
    if (this.tool === 'path' && (code === 'Minus' || code === 'Equal')) { e.preventDefault(); this.setPathSpacing(this.pathStep() + (code === 'Equal' ? 0.25 : -0.25)); return; }
    if (this.tool === 'scatter' && (code === 'Minus' || code === 'Equal')) { e.preventDefault(); this.setScatterOpt({ radius: clamp(this.scatterOpt.radius + (code === 'Equal' ? 0.5 : -0.5), 1, 40) }); this.ui.schedulePanel(true); return; }
    const act = {
      KeyV: () => this.setTool('select'), KeyB: () => this.setTool('place'), KeyN: () => this.setTool('paint'), KeyX: () => this.setTool('erase'), KeyL: () => this.setTool('path'), KeyK: () => this.setTool('scatter'),
      KeyR: () => this.rotateSel(e.shiftKey ? -1 : 1), KeyQ: () => this.yawSel(-15), KeyE: () => this.yawSel(15), KeyG: () => this.toggleSnap(),
      KeyF: () => this.focusSelection(), KeyP: () => (e.shiftKey ? this.playFromHere(true) : this.play()), Tab: () => this.play(),
      KeyH: () => (e.shiftKey ? this.isolateSelection() : this.hideSelection()), Home: () => this.resetPreview(),
      Comma: () => this.preview.on && this.stepPreview(-0.1), Period: () => this.preview.on && this.stepPreview(0.1), End: () => this.dropToGround(), BracketLeft: () => this.stepSlice(-1, e.shiftKey ? 'fine' : 'step'), BracketRight: () => this.stepSlice(1, e.shiftKey ? 'fine' : 'step'),
      KeyI: () => this.pickUnder(this.mouse.in ? this.hitPart() : null),
      Delete: () => this.deleteSelection(), Backspace: () => this.deleteSelection(), Digit1: () => this.setGizmoMode('translate'), Digit2: () => this.setGizmoMode('rotate'), Digit3: () => this.setGizmoMode('scale'),
      PageUp: () => this.raise(HEIGHT_STEP), PageDown: () => this.raise(-HEIGHT_STEP), Slash: () => (e.shiftKey || e.key === '?' ? this.ui.openHelp() : this.ui.openCmdk?.()), F1: () => this.ui.openHelp(),
      Escape: () => { if (this.corePop) { this.closeCorePop(); return; } if (this.ui.closePopovers?.()) return; if (this.ptr) this.cancelGesture(true); else if (this.tool !== 'select') this.setTool('select'); else if (this.enteredGroup) this.leaveGroup(); else this.clearSelection(); },
      ArrowLeft: () => this.nudge(-1, 0), ArrowRight: () => this.nudge(1, 0), ArrowUp: () => (e.shiftKey ? this.raise(HEIGHT_STEP) : this.nudge(0, 1)), ArrowDown: () => (e.shiftKey ? this.raise(-HEIGHT_STEP) : this.nudge(0, -1)),
    }[code];
    if (act) { e.preventDefault(); if (!e.repeat || code.startsWith('Arrow') || code.startsWith('Page') || code.startsWith('Bracket') || code === 'Comma' || code === 'Period') { this._keyRepeat = !!e.repeat; try { act(); } finally { this._keyRepeat = false; } } return; }
    const rt = toolForKey(code); if (rt) { e.preventDefault(); if (!e.repeat) this.setTool(rt.id); return; }
    if (code === 'Space') { e.preventDefault(); if (!e.repeat) { this.spaceDown = true; this.spaceDragged = false; this.spaceAt = performance.now(); this.canvas.style.cursor = 'grab'; } return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(code)) { this.cam.keys.add(code); }
  }
}

Object.assign(Editor.prototype, brushMethods, placingMethods, surfaceMethods, dragMethods);
// first part under the cursor when it is locked (hover hint: locked parts are not pickable)
Editor.prototype.lockedUnderCursor = function () {
  let any = false; for (const e of this.scene3d.entries.values()) if (e.locked && !e.hidden) { any = true; break; }
  if (!any) return null;
  this.scene3d.partsGroup.updateMatrixWorld();
  const objs = this.scene3d.cullForRay(this.raycaster.ray, this.scene3d.visibleModels());
  for (const h of this.raycaster.intersectObjects(objs, true)) { let o = h.object; while (o && o.userData.partId === undefined) o = o.parent; const p = o && this.store.get(o.userData.partId); if (p) return this.scene3d.isLocked(p.id) ? p : null; }
  return null;
};

// pseudo part-def for a template: one ghost / thumbnail built from all its parts, centred on its footprint
function makeTemplateDef(t, registry) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let minY = Infinity, maxY = -Infinity, custom = false;
  for (const p of t.parts) {
    const d = registry.getDef(p.type); const s = defSize(d, p); const sc = p.scale || [1, 1, 1];
    const [fx, fz] = footprint(d, p, s[0] * sc[0], s[2] * sc[2]), [x, y, z] = partBase(d, p);
    minX = Math.min(minX, x - fx / 2); maxX = Math.max(maxX, x + fx / 2); minZ = Math.min(minZ, z - fz / 2); maxZ = Math.max(maxZ, z + fz / 2);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y + s[1] * sc[1]);
    if (d?.baseFor) custom = true;
  }
  const ox = Math.round((minX + maxX) / 2), oz = Math.round((minZ + maxZ) / 2);
  const parts = t.parts.map((p) => ({ ...structuredClone(p), pos: [p.pos[0] - ox, p.pos[1], p.pos[2] - oz] }));
  return {
    id: t.id, category: 'templates', label: t.label, description: t.description, icon: t.icon, color: t.color, isTemplate: true, parts,
    // Retain the stamp's anchor. A hanging design can extend well below
    // it. Surface placement and the ghost need that same base offset.
    ...(custom ? { baseFor: () => [(minX + maxX) / 2 - ox, minY, (minZ + maxZ) / 2 - oz],
      size: [maxX - minX, maxY - minY, maxZ - minZ] } :
      { size: [Math.max(1, Math.round(maxX - minX)), Math.max(.5, maxY), Math.max(1, Math.round(maxZ - minZ))] }),
    scaleMode: 'none', props: {},
    buildMesh(part, kit) {
      const g = new THREE.Group();
      for (const p of parts) {
        const d = registry.getDef(p.type); if (!d?.buildMesh) continue;
        const props = {}; for (const [k, sp] of Object.entries(d.props || {})) props[k] = propSpec(sp).default; Object.assign(props, p.props);
        let m = null; try { m = d.buildMesh({ ...p, id: 'tpl', props }, kit); } catch (e) { m = null; }
        if (!m) continue;
        if (p.type === 'polygon_decor') dress(m, props.$look);
        const holder = new THREE.Group(); holder.add(m); holder.position.set(...p.pos); holder.rotation.y = partYaw(p); holder.scale.set(...(p.scale || [1, 1, 1]));
        g.add(holder);
      }
      return g;
    },
  };
}

// ======================================================================================================================
// v3 Editor core (V2-01): groups, layers, lock / hide / isolate, Preview clock, box scale gizmo, snapping to neighbours,
// settings clipboard, cross-level clipboard, $pid upkeep, robust "Test here", Outliner panel. editor_ux.md 3.4, 9, 10, 11, 17.
// Data: $group (string | string[]) + ext.editor.groups[name] = {stick, color}; $lock (bool); $layer (custom layer name);
// ext.editor.layers[id] = {locked}. Editor-hide / isolate / layer eyes are session-only (editor_ux.md 21 decision 3).
// ======================================================================================================================
export const SMART_LAYERS = [
  { id: 'land', label: 'Land', icon: 'land' }, { id: 'water', label: 'Water', icon: 'water' }, { id: 'items', label: 'Items', icon: 'coin' },
  { id: 'enemies', label: 'Enemies', icon: 'enemies' }, { id: 'machines', label: 'Machines', icon: 'contraptions' }, { id: 'characters', label: 'Characters', icon: 'characters' },
  { id: 'decor', label: 'Decor', icon: 'sparkle' }, { id: 'volumes', label: 'Volumes', icon: 'volume' }, { id: 'paths', label: 'Paths and wires', icon: 'motion' },
];
const GROUP_COLORS = ['#ff7a45', '#3fa9ff', '#3fbf62', '#a875ff', '#f2b200', '#ff5c8a', '#20b8aa', '#6f84ff', '#d9822b', '#8ac926'];
const DECOR_RE = /(^|_)(tree|trees|bush|shrub|flower|flowers|grass_tuft|tuft|pebble|pebbles|fence|lamp|lamp_post|sign|signpost|mushroom|statue|banner|flag|plant|reed|reeds|cloud|vine|torch|bench|lantern|post|fern|cactus|coral|shell|decor|deco|bunting|garland|weeds|leaves|petals)($|_)/;
const VOLUME_TOOLS = new Set(['volume', 'wire', 'water']);
const _pv = new THREE.Vector3(), _pb = new THREE.Box3(); // volumeHit scratch
const VOLUME_RE = /(^|_)(volume|zone|territory|trigger_zone|cam_volume|camera_volume|region|area_trigger|current)($|_)/;
const STEP_EPS = 1e-3;
const plural = (s) => (/(s|x|ch|sh)$/i.test(s) ? s + 'es' : /[^aeiou]y$/i.test(s) ? s.slice(0, -1) + 'ies' : s + 's');
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
const CLIP_KEY = 'toybox.clipboard.v1';
const PAUSE_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="4" width="4.6" height="16" rx="1.6"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.6"/></svg>';
const newPid = (used) => { let id; do { id = Math.floor(Math.random() * 2176782336).toString(36).padStart(6, '0'); } while (used.has(id)); used.add(id); return id; };
// every group / target reference inside a rule (when, if, then, else, any): fn(name) -> new name (or same)
function mapRuleRefs(rule, fn) {
  const walk = (o) => {
    if (Array.isArray(o)) return o.map(walk);
    if (!o || typeof o !== 'object') return o;
    const r = {};
    for (const [k, v] of Object.entries(o)) {
      if ((k === 'group' || k === 'target' || k === 'zone') && (typeof v === 'string' || Array.isArray(v))) r[k] = Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? fn(x) : x)) : fn(v);
      else r[k] = walk(v);
    }
    return r;
  };
  return walk(rule);
}
function ruleRefs(rule) { const out = new Set(); mapRuleRefs(rule, (n) => { if (n && !n.startsWith('@') && !n.startsWith('#') && !n.startsWith('cat:')) out.add(n); return n; }); return out; }
// unique name: "Coins 1" -> "Coins 2"; "Bridge" -> "Bridge 2"
function nextName(name, taken) {
  const m = /^(.*?)(?:\s+(\d+))?$/.exec(String(name).trim()); const stem = (m[1] || 'Group').trim(); let n = m[2] ? +m[2] + 1 : 2;
  while (taken.has(stem + ' ' + n)) n++;
  return stem + ' ' + n;
}
const CORE_CSS = `
.tb-core-bar{position:absolute;z-index:30;display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:16px;background:var(--panel,#fff);box-shadow:0 6px 22px rgba(42,50,82,.18),0 0 0 2px var(--line,#e3e8f5) inset;font:800 13px var(--font);color:var(--ink);user-select:none}
.tb-core-bar.tb-hidden,.tb-core-pop.tb-hidden,.tb-core-badge.tb-hidden,.tb-core-banner.tb-hidden{display:none}
.tb-core-bar button{height:32px;min-width:32px;border:0;border-radius:10px;background:var(--soft);color:var(--ink);font:800 12.5px var(--font);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:0 8px}
.tb-core-bar button:hover{background:var(--soft2)}
.tb-core-bar>*:not(.tb-core-scrub){flex:none}
.tb-core-bar.narrow .tb-core-time{min-width:64px}.tb-core-bar.narrow .beat{display:none}
.tb-core-bar button.on{background:var(--blue);color:#fff}
.tb-core-bar button.play{background:var(--play);color:#fff;min-width:40px}
.tb-core-bar .tb-core-time{min-width:92px;text-align:center;font-variant-numeric:tabular-nums;color:var(--ink2)}
.tb-core-scrub{position:relative;flex:1 1 260px;min-width:90px;width:260px;height:26px;cursor:pointer;touch-action:none}
.tb-core-scrub .trk{position:absolute;left:0;right:0;top:10px;height:6px;border-radius:3px;background:var(--soft2)}
.tb-core-scrub .fill{position:absolute;left:0;top:10px;height:6px;border-radius:3px;background:var(--blue)}
.tb-core-scrub .knob{position:absolute;top:4px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px var(--blue),0 2px 4px rgba(0,0,0,.2)}
.tb-core-scrub .ticks{position:absolute;left:0;right:0;top:4px;height:18px;pointer-events:none}
.tb-core-pill{position:absolute;z-index:29;height:34px;padding:0 12px 0 10px;border:0;border-radius:17px;display:flex;align-items:center;gap:6px;cursor:pointer;background:var(--panel,#fff);color:var(--ink);font:800 13px var(--font);box-shadow:0 4px 14px rgba(42,50,82,.16),0 0 0 2px var(--line) inset}
.tb-core-pill:hover{color:var(--blue2)} .tb-core-pill kbd,.tb-core-bar kbd{font:800 11px var(--font);padding:1px 5px;border-radius:6px;background:var(--soft2);color:var(--ink2)}
.tb-core-pill.tb-hidden{display:none}
.tb-core-badge{position:absolute;z-index:28;display:flex;align-items:center;gap:6px;height:26px;padding:0 10px 0 8px;border-radius:13px;background:#fff;color:var(--ink);font:900 12.5px var(--font);box-shadow:0 3px 10px rgba(42,50,82,.2),0 0 0 2.5px var(--gc,#ff7a45) inset;cursor:pointer;white-space:nowrap;transform:translate(-50%,0)}
.tb-core-badge i{width:10px;height:10px;border-radius:50%;background:var(--gc,#ff7a45)}
.tb-core-badge span{color:var(--ink2);font-weight:800}
.tb-core-banner{position:absolute;z-index:31;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px 8px 6px 14px;border-radius:14px;background:#2a3252;color:#fff;font:800 13px var(--font);box-shadow:0 6px 18px rgba(0,0,0,.25)}
.tb-core-banner button{height:28px;border:0;border-radius:9px;background:rgba(255,255,255,.16);color:#fff;font:800 12.5px var(--font);cursor:pointer;padding:0 10px}
.tb-core-banner button:hover{background:rgba(255,255,255,.28)}
.tb-core-pop{position:absolute;z-index:40;display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:14px;background:#fff;box-shadow:0 10px 30px rgba(42,50,82,.25),0 0 0 2px var(--line) inset;font:800 13px var(--font);color:var(--ink);min-width:220px}
.tb-core-pop input{height:34px;border:0;border-radius:10px;padding:0 10px;background:var(--soft);font:800 14px var(--font);color:var(--ink);box-shadow:0 0 0 2px var(--blue) inset;outline:0}
.tb-core-pop input[type=checkbox]{width:17px;height:17px;padding:0;margin:0 2px 0 0;box-shadow:none;accent-color:var(--blue);flex:none;cursor:pointer}
.tb-core-pop .row{display:flex;gap:6px}.tb-core-pop .row>*{flex:1}
.tb-core-pop .tb-act{height:34px;padding:0 12px;font-size:13px}
.tb-core-pop small{color:var(--ink3);font-weight:700}
.tb-ol{display:flex;flex-direction:column;gap:2px;font:800 12.5px var(--font);color:var(--ink);padding:2px 4px 8px}
.tb-ol-head{display:flex;align-items:center;gap:6px;margin:6px 2px 4px}
.tb-ol-head b{flex:1;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink3)}
.tb-ol-head input{flex:1.4;height:28px;border:0;border-radius:9px;padding:0 9px;background:var(--soft);font:700 12.5px var(--font);color:var(--ink);outline:0}
.tb-ol-row{display:flex;align-items:center;gap:4px;min-height:28px;padding:0 4px;border-radius:9px}
.tb-ol-row:hover{background:var(--soft)}
.tb-ol-row.dim{opacity:.5}
.tb-ol-row.sub{padding-left:26px}
.tb-ol-row .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
.tb-ol-row .nm svg{display:inline-block;vertical-align:-2px;margin-right:3px;color:var(--ink2)}
.tb-ol-row .ct{min-width:26px;text-align:right;color:var(--ink3);font-variant-numeric:tabular-nums}
.tb-ol-row button{width:26px;height:26px;border:0;border-radius:8px;background:transparent;color:var(--ink2);cursor:pointer;display:grid;place-items:center;padding:0}
.tb-ol-row button:hover{background:var(--soft2);color:var(--ink)}
.tb-ol-row button.off{color:var(--ink3);opacity:.55}
.tb-ol-row button.lk{color:var(--red2)}
.tb-ol-row .sw{width:10px;height:10px;border-radius:50%;flex:none}
.tb-ol-row .gl{display:inline-flex;gap:2px;color:var(--ink3)}
.tb-ol-empty{color:var(--ink3);font-weight:700;padding:4px 8px}
.tb-ol-more{border:0;background:transparent;color:var(--blue2);font:800 12px var(--font);cursor:pointer;padding:2px 30px;text-align:left}
`;

export const coreMethods = {
  // ---------------- setup ----------------
  initCore() {
    this.hiddenIds = new Set(); this.isolated = null; this.layerHidden = new Set(); this.enteredGroup = null;
    // `active` mirrors `on` for readers that expect the Motion tool's clock shape (tools/motionTool.js previewTime)
    this.preview = { on: false, playing: false, t: 0, speed: 1, triggered: false, beats: false, len: 10, get active() { return this.on; } };
    // one Preview clock: the Motion tool's bar / Space / auto-start drive this one (it still owns the posing of its own movers)
    this._pvFromClock = false; this._mbShown = false;
    try { this._offClock = motionClock?.on?.((c) => this.onMotionClock(c)); } catch (e) { /* motion tool absent */ }
    this.settingsClip = null; this.lastDup = null; this.stateDirty = true; this.olDirty = true;
    this.scene3d.camera = this.camera;
  },
  installCoreUI() {
    const ui = this.ui, root = this.deps.uiRoot || document.body;
    if (typeof document === 'undefined' || !root?.append) return;
    if (!document.getElementById('tb-core-css')) { const st = document.createElement('style'); st.id = 'tb-core-css'; st.textContent = CORE_CSS; document.head.append(st); }
    const host = ui.root || root;
    // Preview clock bar (editor_ux.md 3.4) + the small pill that opens it when the level has anything that moves
    const B = (ic, tip, key, fn, cls = '') => h('button', { class: cls, 'data-tip': tip, 'data-key': key, html: icon(ic, 16), onclick: (e) => { e.currentTarget.blur(); fn(); } });
    this.pvPlayBtn = B('play', 'Play / pause the preview', 'Space', () => this.previewPlayPause(), 'play');
    this.pvTime = h('span', { class: 'tb-core-time' }, '0.0 s');
    this.pvFill = h('div', { class: 'fill' }); this.pvKnob = h('div', { class: 'knob' }); this.pvTicks = h('canvas', { class: 'ticks', width: 520, height: 36 });
    this.pvScrub = h('div', { class: 'tb-core-scrub', 'data-tip': 'Scrub time', 'data-sub': 'Drag to any moment: movers and clockwork enemies are exact' }, h('div', { class: 'trk' }), this.pvTicks, this.pvFill, this.pvKnob);
    const scrub = (e) => { const r = this.pvScrub.getBoundingClientRect(); const u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); this.scrubPreview(u * this.preview.len); };
    this.pvScrub.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this._scrubbing = true; this._scrubWasPlaying = this.preview.playing; this.preview.playing = false; try { this.pvScrub.setPointerCapture(e.pointerId); } catch (err) {} scrub(e); });
    this.pvScrub.addEventListener('pointermove', (e) => { if (this._scrubbing) scrub(e); });
    this.pvScrub.addEventListener('pointerup', () => { if (this._scrubbing) { this._scrubbing = false; this.preview.playing = this._scrubWasPlaying; this.refreshPreviewBar(); } });
    this.pvSpeeds = [0.25, 1, 4].map((k) => h('button', { 'data-tip': 'Speed ×' + k, onclick: (e) => { e.currentTarget.blur(); this.setPreviewSpeed(k); } }, '×' + (k === 0.25 ? '¼' : k)));
    this.pvTrig = h('button', { 'data-tip': 'Triggered movers', 'data-sub': 'Also run movers that wait for a touch, a rule or a signal', onclick: (e) => { e.currentTarget.blur(); this.preview.triggered = !this.preview.triggered; this.scene3d.previewDirty = true; this.refreshPreviewBar(); this.applyPreview(); } }, 'Triggers');
    this.pvBeat = h('button', { class: 'beat', 'data-tip': 'Beat grid', 'data-sub': 'Ticks at the level tempo on the time bar', onclick: (e) => { e.currentTarget.blur(); this.preview.beats = !this.preview.beats; this.drawPreviewTicks(); this.refreshPreviewBar(); } }, 'Beats');
    this.pvBar = h('div', { class: 'tb-core-bar tb-core-pv tb-hidden', onpointerdown: (e) => e.stopPropagation() },
      this.pvPlayBtn, B('restart', 'Back to the start', 'Home', () => this.resetPreview()), this.pvScrub, this.pvTime, ...this.pvSpeeds, this.pvTrig, this.pvBeat,
      B('close', 'Stop previewing (parts return to where they are placed)', 'Space', () => this.setPreview(false)));
    this.pvPill = h('button', { class: 'tb-core-pill tb-hidden', 'data-tip': 'Preview', 'data-sub': 'See movers, clockwork enemies and the tide run without leaving the editor', 'data-key': 'Space', onclick: (e) => { e.currentTarget.blur(); this.setPreview(true); } }, h('span', { html: icon('preview', 16) }), 'Preview', h('kbd', {}, 'Space'));
    this.grpBadge = h('div', { class: 'tb-core-badge tb-hidden', 'data-tip': 'Group', 'data-sub': 'Click to rename. Ctrl+Shift+G ungroups.', onpointerdown: (e) => e.stopPropagation(), onclick: () => { const g = this.selectionGroup(); if (g) this.openGroupRename(g); } });
    this.banner = h('div', { class: 'tb-core-banner tb-hidden', onpointerdown: (e) => e.stopPropagation() });
    host.append(this.pvBar, this.pvPill, this.grpBadge, this.banner);
    // Outliner (editor_ux.md 9.4): layers, groups, custom layers; bottom drawer, Ctrl+O
    try {
      this._olOff = registerPanel({ id: 'outliner', title: 'Layers', icon: 'outliner', dock: 'bottom', order: 10,
        build: (el) => { this.olEl = el; this.olDirty = true; this.renderOutliner(); }, onShow: () => { this.olDirty = true; },
        update: (dt) => { this._olT = (this._olT || 0) + dt; if (this.olDirty && this._olT > 0.25) { this._olT = 0; this.renderOutliner(); } } });
    } catch (e) { console.warn('[Editor] outliner panel', e); }
    ui.refreshGizmoBar?.(); // multi-part Size: EditorUI.refreshGizmoBar asks canScaleSelection() natively
  },
  // ---------------- editor state: layers, hide, isolate, lock ----------------
  edExt() { const x = this.store.getLevel().ext?.editor; return x && typeof x === 'object' ? x : {}; },
  groupsMeta() { const g = this.edExt().groups; return g && typeof g === 'object' ? g : {}; },
  layerOf(p) {
    const cl = p?.props?.$layer; if (typeof cl === 'string' && cl.trim()) return 'custom:' + cl.trim();
    const def = this.def(p?.type), cat = def?.category, id = String(p?.type || '');
    if (id === 'path_track') return 'paths';
    if (def?.volume || def?.isVolume || (cat === 'logic' && VOLUME_RE.test(id)) || VOLUME_RE.test(id)) return 'volumes';
    if (cat === 'water') return 'water';
    if (cat === 'land') return def?.decor || def?.camThin || DECOR_RE.test(id) ? 'decor' : 'land';
    if (cat === 'items' || cat === 'powerups' || cat === 'gear' || cat === 'spells') return 'items';
    if (cat === 'enemies') return 'enemies';
    if (cat === 'characters' || cat === 'mounts' || cat === 'vehicles') return 'characters';
    return 'machines';
  },
  layerLocked(id) { return !!this.edExt().layers?.[id]?.locked; },
  isLockedPart(p) { return !!p?.props?.$lock || this.layerLocked(this.layerOf(p)); },
  refreshEditorState(force = false) {
    if (!this.stateDirty && !force) return;
    this.stateDirty = false;
    const map = new Map(); let hiddenN = 0; const iso = this.isolated;
    // volumes never block clicks or hover meant for the parts inside them unless a volume-aware tool is active (editor_ux.md 7.3)
    const volPick = VOLUME_TOOLS.has(this.tool); this._volPick = volPick;
    for (const p of this.store.parts) {
      const lay = this.layerOf(p);
      const hidden = this.hiddenIds.has(p.id) || (iso && !iso.has(p.id)) || this.layerHidden.has(lay) || (this.bandBuild && p.type === 'vw_path'); // while building along a path its grid stands in for it
      const locked = !!p.props?.$lock || this.layerLocked(lay);
      const pass = !volPick && lay === 'volumes';
      if (hidden && !(this.bandBuild && p.type === 'vw_path')) hiddenN++;
      if (hidden || locked || pass) map.set(p.id, { hidden, locked, pass });
    }
    this.hiddenCount = hiddenN;
    this.scene3d.setGizmosVisible(!this.layerHidden.has('paths'));
    if (this.scene3d.setPartStates(map)) {
      let drop = false; for (const id of [...this.selection]) { const st = map.get(id); if (st && (st.hidden || st.locked)) { this.selection.delete(id); drop = true; } }
      if (drop) this.onSelectionChanged();
      this.refreshHover();
    }
    this.olDirty = true; this.refreshBanner(); this.minimapDirty();
  },
  minimapDirty() { const mm = this.ui?.minimap; if (mm) { mm.partsDirty = true; mm.dirty = true; } },
  hideSelection() {
    const parts = this.selectedParts(); if (!parts.length) { this.ui.toast('Select parts to hide them (H). Alt+H shows everything again.', 'info', 2200); return; }
    for (const p of parts) this.hiddenIds.add(p.id);
    this.clearSelection(); this.stateDirty = true; this.refreshEditorState();
    this.ui.toast(`Hid ${parts.length} part${parts.length > 1 ? 's' : ''} while you build (not in play). Alt+H shows all.`, '', 2200);
  },
  isolateSelection() {
    const parts = this.selectedParts(); if (!parts.length) { this.ui.toast('Select what you want to work on, then Shift+H hides everything else', 'info', 2200); return; }
    this.isolated = new Set(parts.map((p) => p.id)); this.hiddenIds.clear(); this.stateDirty = true; this.refreshEditorState();
  },
  showAll(quiet = false) {
    const had = this.hiddenIds.size || this.isolated || this.layerHidden.size;
    this.hiddenIds.clear(); this.isolated = null; this.layerHidden.clear(); this.stateDirty = true; this.refreshEditorState();
    if (had && !quiet) this.ui.toast('Showing every part', 'good', 1100);
  },
  setLayerHidden(id, hidden) { if (hidden) this.layerHidden.add(id); else this.layerHidden.delete(id); this.stateDirty = true; this.refreshEditorState(); },
  setLayerLocked(id, locked) {
    const ed = structuredClone(this.edExt()); ed.layers = { ...(ed.layers || {}) };
    if (locked) ed.layers[id] = { ...(ed.layers[id] || {}), locked: true }; else if (ed.layers[id]) { delete ed.layers[id].locked; if (!Object.keys(ed.layers[id]).length) delete ed.layers[id]; }
    if (!Object.keys(ed.layers).length) delete ed.layers;
    this.pushExtEditor(ed, locked ? 'Lock layer' : 'Unlock layer');
  },
  pushExtEditor(next, label) {
    const before = this.store.getLevel().ext?.editor; const clean = next && Object.keys(next).length ? next : undefined;
    if (JSON.stringify(before ?? null) === JSON.stringify(clean ?? null)) return;
    this.history.push(new SetExt('editor', before, clean, label));
  },
  lockSelection() {
    const parts = this.selectedParts(); if (!parts.length) { this.ui.toast('Select parts to lock them (Ctrl+L)', 'info'); return; }
    this.history.push(new PatchParts(parts.map((p) => ({ id: p.id, patch: xform(p) })), parts.map((p) => ({ id: p.id, patch: { ...xform(p), props: { ...p.props, $lock: true } } })), parts.length > 1 ? `Lock ${parts.length} parts` : 'Lock'));
    this.clearSelection(); this.stateDirty = true;
    this.ui.toast(`Locked ${parts.length} part${parts.length > 1 ? 's' : ''}: they cannot be clicked but you can still build on them. Ctrl+Shift+L unlocks all.`, 'good', 2600);
  },
  unlockAll() {
    const parts = this.store.parts.filter((p) => p.props?.$lock);
    const ed = this.edExt(); const layersLocked = Object.values(ed.layers || {}).some((l) => l?.locked);
    if (!parts.length && !layersLocked) { this.ui.toast('Nothing is locked', 'info', 1200); return; }
    const cmds = [];
    if (parts.length) cmds.push(new PatchParts(parts.map((p) => ({ id: p.id, patch: xform(p) })), parts.map((p) => { const pr = { ...p.props }; delete pr.$lock; return { id: p.id, patch: { ...xform(p), props: pr } }; })));
    if (layersLocked) { const n = structuredClone(ed); for (const l of Object.values(n.layers || {})) delete l.locked; for (const k of Object.keys(n.layers || {})) if (!Object.keys(n.layers[k]).length) delete n.layers[k]; if (n.layers && !Object.keys(n.layers).length) delete n.layers; cmds.push(new SetExt('editor', this.store.getLevel().ext?.editor, Object.keys(n).length ? n : undefined)); }
    this.history.push(new Batch(cmds, 'Unlock all')); this.stateDirty = true;
    this.ui.toast(`Unlocked ${parts.length} part${parts.length === 1 ? '' : 's'}${layersLocked ? ' and every layer' : ''}`, 'good', 1500);
  },
  moveSelectionToLayer(name) {
    const parts = this.selectedParts(); if (!parts.length) return; const nm = String(name || '').trim().slice(0, 40);
    this.history.push(new PatchParts(parts.map((p) => ({ id: p.id, patch: xform(p) })), parts.map((p) => { const pr = { ...p.props }; if (nm) pr.$layer = nm; else delete pr.$layer; return { id: p.id, patch: { ...xform(p), props: pr } }; }), nm ? 'Move to layer ' + nm : 'Back to smart layers'));
    this.stateDirty = true; this.ui.toast(nm ? `Moved ${parts.length} part${parts.length > 1 ? 's' : ''} to layer “${nm}”` : 'Back on their smart layers', 'good', 1400);
  },
  refreshBanner() {
    const el = this.banner; if (!el) return;
    const n = this.store.parts.length, hid = this.hiddenCount || 0;
    if (this.enteredGroup) {
      el.replaceChildren(h('span', {}, `Editing inside “${this.enteredGroup}”: click single parts`), h('button', { onclick: () => this.leaveGroup() }, 'Done (Esc)'));
    } else if (hid > 0) {
      el.replaceChildren(h('span', {}, `Showing ${n - hid} of ${n} parts`), h('button', { onclick: () => this.showAll() }, 'Show all (Alt+H)'));
    } else { el.classList.add('tb-hidden'); return; }
    el.classList.remove('tb-hidden'); this.placeOverlays(true);
  },
  // ---------------- groups ----------------
  groupNames() { const s = new Set(); for (const p of this.store.parts) for (const g of partGroups(p)) s.add(g); for (const g of Object.keys(this.groupsMeta())) s.add(g); return [...s]; },
  groupMembers(name) { return this.store.parts.filter((p) => partGroups(p).includes(name)); },
  groupColor(name) { const m = this.groupsMeta()[name]; if (m?.color) return m.color; let hsh = 0; for (const c of String(name)) hsh = (hsh * 31 + c.charCodeAt(0)) | 0; return GROUP_COLORS[Math.abs(hsh) % GROUP_COLORS.length]; },
  groupSticks(name) { const m = this.groupsMeta()[name]; return m ? m.stick !== false : false; },
  // the stuck group a part belongs to (first one), unless we are editing inside it
  stuckGroupOf(p) { for (const g of partGroups(p)) if (g !== this.enteredGroup && this.groupSticks(g)) return g; return null; },
  expandStuck(ids) {
    const out = new Set(ids); const seen = new Set();
    for (const id of ids) { const p = this.store.get(id); const g = p && this.stuckGroupOf(p); if (g && !seen.has(g)) { seen.add(g); for (const q of this.groupMembers(g)) if (!this.scene3d.isHidden(q.id) && !this.scene3d.isLocked(q.id)) out.add(q.id); } }
    return [...out];
  },
  // the group the whole selection is (or the one most selected parts share)
  selectionGroup() {
    const parts = this.selectedParts(); if (!parts.length) return null;
    const cnt = new Map(); for (const p of parts) for (const g of partGroups(p)) cnt.set(g, (cnt.get(g) || 0) + 1);
    let best = null, bn = 0; for (const [g, n] of cnt) if (n > bn) { best = g; bn = n; }
    return best && bn === parts.length ? best : null;
  },
  autoGroupName(parts) {
    const taken = new Set(this.groupNames());
    const types = new Set(parts.map((p) => p.type)), cats = new Set(parts.map((p) => this.def(p.type)?.category));
    let stem = 'Mixed';
    if (types.size === 1) stem = plural(this.def(parts[0].type)?.label || 'Parts');
    else if (cats.size === 1) { const c = [...cats][0]; stem = c ? c[0].toUpperCase() + c.slice(1) : 'Parts'; }
    let n = 1; while (taken.has(stem + ' ' + n)) n++;
    return stem + ' ' + n;
  },
  groupSelection(opts = {}) {
    const parts = this.selectedParts();
    if (parts.length < 1) { this.ui.toast('Select the parts to group first (Ctrl+G)', 'info'); return null; }
    // a group member is in the selection with other parts: offer "Add to …" first
    if (!opts.forceNew && !opts.addTo) {
      const shared = new Map(); for (const p of parts) for (const g of partGroups(p)) shared.set(g, (shared.get(g) || 0) + 1);
      const cand = [...shared.entries()].filter(([, n]) => n < parts.length).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (cand) { this.openGroupChoice(cand); return null; }
      if (parts.length && [...shared.values()].some((n) => n === parts.length) && parts.length > 1 && !opts.again) { /* already one group: make a new one anyway */ }
    }
    const name = opts.addTo || opts.name || this.autoGroupName(parts);
    const meta = structuredClone(this.edExt()); meta.groups = { ...(meta.groups || {}) };
    if (!meta.groups[name]) { const used = new Set(Object.values(meta.groups).map((g) => g.color)); meta.groups[name] = { stick: opts.stick !== false, color: GROUP_COLORS.find((c) => !used.has(c)) || this.groupColor(name) }; }
    const before = parts.map((p) => ({ id: p.id, patch: xform(p) }));
    const after = parts.map((p) => { const gs = partGroups(p); if (!gs.includes(name)) gs.push(name); return { id: p.id, patch: { ...xform(p), props: { ...p.props, $group: gs.length === 1 ? gs[0] : gs } } }; });
    this.history.push(new Batch([new PatchParts(before, after), new SetExt('editor', this.store.getLevel().ext?.editor, meta)], opts.addTo ? 'Add to ' + name : 'Group ' + name));
    this.sound('stamp');
    if (opts.addTo) this.ui.toast(`Added ${parts.length} to “${name}” (${this.groupMembers(name).length} parts)`, 'good', 1600);
    else this.openGroupRename(name, true);
    this.onSelectionChanged(); this.olDirty = true;
    return name;
  },
  ungroupSelection() {
    const parts = this.selectedParts(); const names = new Set(); for (const p of parts) for (const g of partGroups(p)) names.add(g);
    if (!names.size) { this.ui.toast('The selection is not in a group', 'info', 1400); return; }
    const members = this.store.parts.filter((p) => partGroups(p).some((g) => names.has(g)));
    const before = members.map((p) => ({ id: p.id, patch: xform(p) }));
    const after = members.map((p) => { const gs = partGroups(p).filter((g) => !names.has(g)); const pr = { ...p.props }; if (gs.length) pr.$group = gs.length === 1 ? gs[0] : gs; else delete pr.$group; return { id: p.id, patch: { ...xform(p), props: pr } }; });
    const meta = structuredClone(this.edExt()); if (meta.groups) { for (const n of names) delete meta.groups[n]; if (!Object.keys(meta.groups).length) delete meta.groups; }
    this.history.push(new Batch([new PatchParts(before, after), new SetExt('editor', this.store.getLevel().ext?.editor, Object.keys(meta).length ? meta : undefined)], 'Ungroup'));
    const users = (this.store.getLevel().ext?.rules || []).filter((r) => [...ruleRefs(r)].some((n) => names.has(n)));
    if (this.enteredGroup && names.has(this.enteredGroup)) this.leaveGroup();
    this.ui.toast(users.length ? `Ungrouped. ${users.length} rule${users.length > 1 ? 's' : ''} still name “${[...names][0]}” and now count nothing: check the Rules tab (Ctrl+Z undoes)` : `Ungrouped ${members.length} part${members.length > 1 ? 's' : ''}`, users.length ? 'bad' : 'good', users.length ? 4200 : 1400);
    this.onSelectionChanged(); this.olDirty = true;
  },
  renameGroup(oldName, newName) {
    newName = String(newName || '').trim().slice(0, 40); if (!newName || newName === oldName) return false;
    if (this.groupNames().includes(newName)) { this.ui.toast(`There is already a group called “${newName}”`, 'bad', 1800); return false; }
    const members = this.groupMembers(oldName);
    const before = members.map((p) => ({ id: p.id, patch: xform(p) }));
    const after = members.map((p) => { const gs = partGroups(p).map((g) => (g === oldName ? newName : g)); return { id: p.id, patch: { ...xform(p), props: { ...p.props, $group: gs.length === 1 ? gs[0] : gs } } }; });
    const lvl = this.store.getLevel();
    const meta = structuredClone(this.edExt()); if (meta.groups?.[oldName]) { meta.groups[newName] = meta.groups[oldName]; delete meta.groups[oldName]; }
    const cmds = [new PatchParts(before, after), new SetExt('editor', lvl.ext?.editor, Object.keys(meta).length ? meta : undefined)];
    const rules = lvl.ext?.rules; if (Array.isArray(rules) && rules.some((r) => ruleRefs(r).has(oldName))) cmds.push(new SetExt('rules', rules, rules.map((r) => mapRuleRefs(r, (n) => (n === oldName ? newName : n)))));
    this.history.push(new Batch(cmds, 'Rename group'));
    if (this.enteredGroup === oldName) this.enteredGroup = newName;
    this.olDirty = true; this.refreshBanner(); return true;
  },
  setGroupStick(name, stick) { const meta = structuredClone(this.edExt()); meta.groups = { ...(meta.groups || {}) }; meta.groups[name] = { ...(meta.groups[name] || { color: this.groupColor(name) }), stick: !!stick }; this.pushExtEditor(meta, stick ? 'Stick together' : 'Unstick group'); },
  selectGroup(name, focus = false) { const ids = this.groupMembers(name).filter((p) => !this.scene3d.isHidden(p.id) && !this.scene3d.isLocked(p.id)).map((p) => p.id); if (!ids.length) return; if (this.tool !== 'select') this.setTool('select'); this.setSelection(ids); if (focus) this.focusSelection(); },
  enterGroup(name) { this.enteredGroup = name; this.refreshBanner(); this.ui.toast(`Inside “${name}”: click single parts. Esc leaves.`, 'info', 1600); },
  leaveGroup() { if (!this.enteredGroup) return; const g = this.enteredGroup; this.enteredGroup = null; this.refreshBanner(); if (this.selection.size) this.selectGroup(g); },
  closeCorePop() { if (this.corePop) { this.corePop.remove(); this.corePop = null; document.removeEventListener('pointerdown', this._corePopAway, true); } },
  openCorePop(kids, anchor) {
    this.closeCorePop(); const host = this.ui.root || this.deps.uiRoot;
    const el = h('div', { class: 'tb-core-pop' }, ...kids); host.append(el); this.corePop = el;
    const r = this.canvas.getBoundingClientRect(); const ax = anchor?.x ?? r.left + r.width / 2, ay = anchor?.y ?? r.top + r.height / 2;
    const w = el.offsetWidth || 240, hh = el.offsetHeight || 100;
    el.style.left = Math.round(Math.max(r.left + 8, Math.min(r.right - w - 8, ax - w / 2))) + 'px'; el.style.top = Math.round(Math.max(r.top + 8, Math.min(r.bottom - hh - 8, ay))) + 'px';
    this._corePopAway = (e) => { if (!el.contains(e.target)) this.closeCorePop(); };
    setTimeout(() => document.addEventListener('pointerdown', this._corePopAway, true), 0);
    return el;
  },
  badgeAnchor() { const b = this.grpBadge; if (b && !b.classList.contains('tb-hidden')) { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom + 8 }; } return this.mouse.in ? { x: this.mouse.x, y: this.mouse.y + 16 } : null; },
  openGroupRename(name, fresh = false) {
    const input = h('input', { type: 'text', maxlength: 40, value: name, 'aria-label': 'Group name' });
    const n = this.groupMembers(name).length;
    const commit = () => { const v = input.value.trim(); this.closeCorePop(); if (v && v !== name) this.renameGroup(name, v); };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') commit(); if (e.key === 'Escape') this.closeCorePop(); });
    const stick = h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: 'var(--ink2)' } }, h('input', { type: 'checkbox', checked: this.groupSticks(name), onchange: (e) => this.setGroupStick(name, e.target.checked) }), 'Stick together (click one, get all)');
    this.openCorePop([h('small', {}, fresh ? `Grouped ${n} part${n > 1 ? 's' : ''}: name it for your rules` : `Group of ${n}`), input, stick,
      h('div', { class: 'row' }, h('button', { class: 'tb-act primary', onclick: commit }, 'OK'), h('button', { class: 'tb-act', onclick: () => { this.closeCorePop(); this.selectGroup(name); this.ungroupSelection(); } }, 'Ungroup'))], this.badgeAnchor());
    setTimeout(() => { input.focus(); input.select(); }, 0);
  },
  openGroupChoice(existing) {
    const n = this.selectedParts().length;
    this.openCorePop([h('small', {}, `${n} parts selected; some are in “${existing}”`),
      h('button', { class: 'tb-act primary', onclick: () => { this.closeCorePop(); this.groupSelection({ addTo: existing }); } }, `Add to “${existing}”`),
      h('button', { class: 'tb-act', onclick: () => { this.closeCorePop(); this.groupSelection({ forceNew: true }); } }, 'Make a new group')], this.mouse.in ? { x: this.mouse.x, y: this.mouse.y + 14 } : null);
    setTimeout(() => this.corePop?.querySelector('button')?.focus(), 0);
  },
  // ---------------- copy / paste with names kept unique (editor_ux.md 9.1, 19 note 4) ----------------
  // what a copy of `parts` carries: whole groups (every member copied) are renamed on paste, with their rules and meta
  clipFor(parts) {
    const ids = new Set(parts.map((p) => p.id)); const complete = new Set();
    for (const g of new Set(parts.flatMap((p) => partGroups(p)))) if (this.groupMembers(g).every((q) => ids.has(q.id))) complete.add(g);
    const named = new Set(); for (const p of parts) if ((p.type === 'path_track' || p.type === 'territory') && typeof p.props?.name === 'string' && p.props.name.trim()) named.add(p.props.name.trim());
    const rules = (this.store.getLevel().ext?.rules || []).filter((r) => { const refs = [...ruleRefs(r)]; return refs.length && refs.every((n) => complete.has(n) || named.has(n)); });
    const meta = {}; for (const g of complete) if (this.groupsMeta()[g]) meta[g] = this.groupsMeta()[g];
    return { parts: parts.map((p) => structuredClone(p)), groups: [...complete], names: [...named], rules: structuredClone(rules), meta, level: this.store.getLevel().name || '', from: this.levelKey() };
  },
  levelKey() { const l = this.store.getLevel(); return (this.editingGame?.id || '') + '|' + (l.name || ''); },
  // rename (copy of) parts so whole groups / tracks / zones are new names, and build the rule + meta commands
  remapClip(clip) {
    const takenG = new Set(this.groupNames()); const gmap = new Map();
    for (const g of clip.groups || []) { if (!takenG.has(g)) { gmap.set(g, g); takenG.add(g); continue; } const n = nextName(g, takenG); takenG.add(n); gmap.set(g, n); }
    const takenN = new Set(this.store.parts.map((p) => (typeof p.props?.name === 'string' ? p.props.name.trim() : '')).filter(Boolean)); const nmap = new Map();
    for (const nm of clip.names || []) { if (!takenN.has(nm)) { nmap.set(nm, nm); takenN.add(nm); continue; } const n = nextName(nm, takenN); takenN.add(n); nmap.set(nm, n); }
    const G = (n) => gmap.get(n) ?? n, N = (n) => nmap.get(n) ?? n;
    const parts = clip.parts.map((p0) => {
      const p = structuredClone(p0); const pr = p.props || (p.props = {});
      const gs = partGroups(p).map(G); if (gs.length) pr.$group = gs.length === 1 ? gs[0] : gs;
      if ((p.type === 'path_track' || p.type === 'territory') && typeof pr.name === 'string') pr.name = N(pr.name.trim());
      if (pr.$motion?.track) pr.$motion = { ...pr.$motion, track: N(pr.$motion.track) };
      if (pr.$ai?.track || pr.$ai?.zone) pr.$ai = { ...pr.$ai, ...(pr.$ai.track ? { track: N(pr.$ai.track) } : {}), ...(pr.$ai.zone ? { zone: N(pr.$ai.zone) } : {}) };
      return p;
    });
    const renamed = [...gmap].some(([a, b]) => a !== b) || [...nmap].some(([a, b]) => a !== b);
    const extCmds = [];
    const lvl = this.store.getLevel();
    if (clip.rules?.length && renamed) {
      const ids = new Set((lvl.ext?.rules || []).map((r) => r.id));
      const add = clip.rules.map((r) => { const c = mapRuleRefs(r, (n) => N(G(n))); let id = String(c.id || 'r'); let k = 2; while (ids.has(id)) id = String(c.id || 'r').replace(/_\d+$/, '') + '_' + k++; ids.add(id); c.id = id; if (c.name) c.name = String(c.name).replace(/^(.*)$/, (m) => { let s = m; for (const [a, b] of gmap) if (a !== b) s = s.split(a).join(b); return s; }); return c; });
      const rules = lvl.ext?.rules || []; extCmds.push(new SetExt('rules', rules.length ? rules : undefined, [...rules, ...add]));
    }
    const metaAdd = {}; for (const [g, m] of Object.entries(clip.meta || {})) if (!this.groupsMeta()[G(g)]) metaAdd[G(g)] = { ...m, color: renamed && gmap.get(g) !== g ? GROUP_COLORS[(Object.keys(this.groupsMeta()).length + Object.keys(metaAdd).length) % GROUP_COLORS.length] : m.color };
    if (Object.keys(metaAdd).length) { const meta = structuredClone(this.edExt()); meta.groups = { ...(meta.groups || {}), ...metaAdd }; extCmds.push(new SetExt('editor', lvl.ext?.editor, meta)); }
    return { parts, extCmds, renamed: [...gmap].filter(([a, b]) => a !== b).map(([, b]) => b) };
  },
  // add parts (+ ext commands) as one undo step; returns the added parts
  addPartsWith(parts, extCmds, label) {
    if (!extCmds?.length) return this.addParts(parts, label);
    const ok = this._filterMax(parts); if (!ok.length) return [];
    return this.history.push(new Batch([new AddParts(this._withPids(ok.map(({ freshId, ...p }) => ({ ...p, id: freshId || null })))), ...extCmds], label)) || [];
  },
  _filterMax(parts) {
    const okParts = []; const counts = {};
    for (const p of parts) { counts[p.type] = (counts[p.type] || 0) + 1; if (this.maxReached(p.type, counts[p.type])) continue; okParts.push(p); }
    if (okParts.length < parts.length) this.ui.toast('Only ' + (this.def(parts.find((p) => !okParts.includes(p))?.type)?.max ?? 1) + ' of that part allowed', 'bad');
    return okParts;
  },
  pasteClip(clip, offset, label) {
    const { parts, extCmds, renamed } = this.remapClip({ ...clip, parts: clip.parts.map((p) => ({ ...structuredClone(p), pos: [r2(p.pos[0] + offset[0]), r2(p.pos[1] + offset[1]), r2(p.pos[2] + offset[2])] })) });
    relinkCopies(parts, !clip.from || clip.from === this.levelKey(), () => this.store.nextId()); // doors in the copy lead to each other
    const added = this.addPartsWith(parts, extCmds, label);
    if (renamed.length && added.length) this.ui.toast(`${label}: new group${renamed.length > 1 ? 's' : ''} ${renamed.map((n) => '“' + n + '”').join(', ')}${extCmds.some((c) => c.key === 'rules') ? ' with their rules' : ''}`, 'good', 2200);
    return added;
  },
  // ---------------- settings clipboard (E4: motion, behaviour, matching props; never position) ----------------
  copySettings() {
    const p = this.selectedParts()[0]; if (!p) { this.ui.toast('Select a part to copy its settings (Ctrl+Shift+C)', 'info'); return; }
    this.settingsClip = { type: p.type, props: structuredClone(p.props || {}) };
    const bits = [p.props?.$motion && 'motion', p.props?.$ai && 'behaviour', Object.keys(plainProps(p)).length && 'settings'].filter(Boolean);
    this.ui.toast(`Copied ${bits.join(', ') || 'settings'} of ${this.nameOf(p)}: Ctrl+Shift+V pastes onto other parts`, 'good', 2000);
  },
  pasteSettings() {
    const c = this.settingsClip; const parts = this.selectedParts(); if (!c || !parts.length) return false;
    const before = parts.map((p) => ({ id: p.id, patch: xform(p) }));
    const after = parts.map((p) => {
      const def = this.def(p.type); const pr = { ...p.props };
      for (const k of ['$motion', '$ai']) if (c.props[k] !== undefined) { if (k === '$ai' && def?.category !== 'enemies') continue; pr[k] = structuredClone(c.props[k]); }
      for (const [k, v] of Object.entries(c.props)) if (!k.startsWith('$') && def?.props && k in def.props) pr[k] = structuredClone(v);
      return { id: p.id, patch: { ...xform(p), props: pr } };
    });
    // only parts whose settings really change (same part, or a type with none of the copied settings) make the undo step
    const changed = after.filter((a, i) => JSON.stringify(a.patch.props) !== JSON.stringify(before[i].patch.props));
    if (!changed.length) { this.ui.toast('Nothing to paste: these parts already have those settings (or none of them apply)', 'info', 1800); return false; }
    const ids = new Set(changed.map((a) => a.id));
    this.history.push(new PatchParts(before.filter((b) => ids.has(b.id)), changed, 'Paste settings')); this.ui.toast(`Pasted settings onto ${changed.length} part${changed.length > 1 ? 's' : ''}`, 'good', 1300);
    return true;
  },
  // ---------------- $pid upkeep ----------------
  isPersistentType(type) { const d = this.def(type); return !!d?.persistId || STAR_TYPES.includes(type); },
  // every saved-forever part gets a $pid, duplicates get fresh ones; one undo step. Returns how many changed.
  ensurePids(pred = null, label = 'Give saved ids') {
    const used = new Set(); const patches = [];
    for (const p of this.store.parts) {
      const cur = p.props?.$pid; const want = cur != null && cur !== '' ? String(cur) : null;
      if (want && !used.has(want)) { used.add(want); continue; }
      if (!want && !(pred ? pred(p, this.def(p.type)) : this.isPersistentType(p.type))) continue;
      patches.push(p);
    }
    if (!patches.length) return 0;
    const before = patches.map((p) => ({ id: p.id, patch: xform(p) }));
    const after = patches.map((p) => ({ id: p.id, patch: { ...xform(p), props: { ...p.props, $pid: newPid(used) } } }));
    this.history.push(new PatchParts(before, after, label));
    return patches.length;
  },
  // ---------------- Preview clock (editor_ux.md 3.4) ----------------
  setPreview(on) {
    on = !!on; const P = this.preview;
    if (on === P.on) { if (on) { P.playing = !P.playing; this.refreshPreviewBar(); } return; }
    P.on = on; P.playing = on; if (!on) { P.t = 0; this._pvFromClock = false; }
    this.syncMotionClock();
    if (on) { this.scene3d.previewDirty = true; this.applyPreview(); P.len = this.scene3d.previewLength(); this.drawPreviewTicks();
      const n = this.scene3d.previewCount(), w = this.scene3d.previewWaiting();
      if (!n && !w) this.ui.toast('Nothing moves yet: give a part motion (M) or an enemy a pattern, then preview', 'info', 2600);
      else if (!n && w) this.ui.toast(`${w} mover${w > 1 ? 's wait' : ' waits'} for a trigger: turn on “Triggers” to see ${w > 1 ? 'them' : 'it'} run`, 'info', 2600);
    } else { this.motion?.layer?.restoreAll?.(); this.scene3d.stopPreview(); }
    this.sound('tool'); this.refreshPreviewBar(); this.placeOverlays(true);
  },
  togglePreview() { this._pvFromClock = false; this.setPreview(!this.preview.on); },
  // the Motion tool's movers (and their live, uncommitted edits) are posed by its own layer: the scene leaves those alone
  motionExt() { const m = this.motion?.layer?.entries; return m && typeof m.has === 'function' ? m : null; },
  // the Motion tool's clock (tools/motionTool.js `clock`) -> this Preview clock
  onMotionClock(c) {
    if (this._clockSync || !c) return; const P = this.preview;
    if (!c.active && !c.playing && !(c.t > 0)) { if (P.on) { if (this._pvFromClock) this.setPreview(false); else this.resetPreview(); } return; }
    if (c.active && !P.on) { this.setPreview(true); this._pvFromClock = true; }
    if (!P.on) return;
    P.playing = !!c.playing; if (Number.isFinite(c.t) && Math.abs(c.t - P.t) > 1e-4) P.t = Math.max(0, c.t);
    if ([0.25, 1, 4].includes(c.speed)) P.speed = c.speed;
    this.applyPreview(); this.refreshPreviewBar();
  },
  // this Preview clock -> the Motion tool's clock fields (no events), so its bar shows the same state. It is only `active`
  // where its own bar belongs (Motion tool / Motion panel); elsewhere this editor's bar is the one on screen.
  syncMotionClock() {
    const c = motionClock; if (!c) return; const P = this.preview;
    const ctx = this.tool === 'motion' || !!this.ui?.panelOpen?.('motion');
    c.playing = P.on && P.playing; c.active = P.on && ctx; c.t = P.on ? P.t : 0; if (P.on) c.speed = P.speed;
  },
  previewPlayPause() { if (!this.preview.on) return this.setPreview(true); this.preview.playing = !this.preview.playing; this.refreshPreviewBar(); },
  resetPreview() { this.preview.t = 0; if (this.preview.on) this.applyPreview(); this.refreshPreviewBar(); },
  scrubPreview(t) { if (!this.preview.on) this.setPreview(true); this.preview.t = Math.max(0, t); this.applyPreview(); this.refreshPreviewBar(); },
  stepPreview(dt) { if (!this.preview.on) this.setPreview(true); this.preview.playing = false; this.preview.t = Math.max(0, this.preview.t + dt); this.applyPreview(); this.refreshPreviewBar(); },
  setPreviewSpeed(k) { this.preview.speed = k; this.refreshPreviewBar(); },
  previewSkip() {
    const p = this.ptr; if (p && (p.kind === 'move' || p.kind === 'scale') && p.started !== false) return new Set(p.base?.map((b) => b.id) || []);
    if (this.tc.dragging) return new Set(this.selection);
    return null;
  },
  applyPreview() {
    if (!this.preview.on) return;
    this.scene3d.setPreviewTime(this.preview.t, { skip: this.previewSkip(), settings: this.store.getLevel().settings, triggered: this.preview.triggered, ext: this.motionExt() });
  },
  updatePreview(dt) {
    const P = this.preview;
    const mb = !!this.motion?.layer?.prevBar?.isConnected; if (mb !== this._mbShown) { this._mbShown = mb; this.refreshPreviewBar(); }
    this.syncMotionClock();
    if (!P.on) return;
    if (P.playing && !this._scrubbing) P.t += dt * P.speed;
    if (this.scene3d.previewDirty) { this.applyPreview(); P.len = this.scene3d.previewLength(); this.drawPreviewTicks(); }
    else this.applyPreview();
    this._pvT = (this._pvT || 0) + dt; if (this._pvT > 0.06) { this._pvT = 0; this.refreshPreviewBar(true); }
  },
  refreshPreviewBar(timeOnly = false) {
    const P = this.preview; if (!this.pvBar) return;
    const u = P.len > 0 ? (P.t % P.len) / P.len : 0;
    this.pvFill.style.width = (u * 100).toFixed(2) + '%'; this.pvKnob.style.left = (u * 100).toFixed(2) + '%';
    const loops = Math.floor(P.t / P.len); this.pvTime.textContent = `${(P.t % P.len).toFixed(1)} / ${P.len.toFixed(P.len % 1 ? 1 : 0)} s` + (loops ? ` ·${loops + 1}` : '');
    if (timeOnly) return;
    this.pvBar.classList.toggle('tb-hidden', !P.on || this._mbShown); // the Motion tool shows its own bar for the same clock
    this.pvPlayBtn.innerHTML = P.playing ? PAUSE_SVG : icon('play', 16);
    this.pvPlayBtn.dataset.tip = P.playing ? 'Pause the preview' : 'Play the preview';
    this.pvSpeeds.forEach((b, i) => b.classList.toggle('on', [0.25, 1, 4][i] === P.speed));
    this.pvTrig.classList.toggle('on', P.triggered); this.pvBeat.classList.toggle('on', P.beats);
    const w = this.scene3d.previewWaiting(); this.pvTrig.style.display = w ? '' : 'none';
    this.refreshPreviewPill();
  },
  refreshPreviewPill() {
    if (!this.pvPill) return;
    const any = !this._mbShown && !this.preview.on && this.tool === 'select' && this.store.parts.some((p) => p.props?.$motion || p.props?.$ai || p.type === 'moving_platform' || p.type === 'elevator' || p.type === 'signal_platform') || (!this.preview.on && this.store.getLevel().settings?.tide && typeof this.store.getLevel().settings.tide === 'object');
    this.pvPill.classList.toggle('tb-hidden', !any);
  },
  drawPreviewTicks() {
    const c = this.pvTicks; if (!c?.getContext) return; const g = c.getContext('2d'); if (!g) return; g.clearRect(0, 0, c.width, c.height);
    const P = this.preview, L = P.len || 10; g.fillStyle = 'rgba(91,100,136,0.45)';
    const step = L <= 12 ? 1 : L <= 40 ? 5 : L <= 120 ? 10 : 30;
    for (let s = step; s < L; s += step) { const x = (s / L) * c.width; g.fillRect(Math.round(x), 22, 2, 10); }
    if (P.beats) { const bpm = +this.store.getLevel().settings?.bpm || 120; const b = 60 / bpm; g.fillStyle = 'rgba(155,107,255,0.75)'; for (let s = b; s < L && s / b < 600; s += b) g.fillRect(Math.round((s / L) * c.width), 2, 2, 8); }
  },
  // ---------------- overlays placed over the 3D view ----------------
  placeOverlays(force = false) {
    // reading layout rects forces a reflow: at most 4 times a second unless something asked for it (drags stay cheap)
    const now = performance.now(); if (!force && now - (this._ovAt || 0) < 250) return; this._ovAt = now;
    const r = this.canvas.getBoundingClientRect(); if (!r.width) return;
    const dk = this.ui?.bottomDock; const mmEl = this.ui?.minimap?.el; const mm = mmEl?.isConnected ? mmEl.getBoundingClientRect() : null;
    const key = [r.left, r.top, r.width, r.height, this.preview.on, !this.banner?.classList.contains('tb-hidden'), dk?.className, dk?.offsetHeight, mm?.left, mm?.top, mm?.width].join(',');
    if (!force && key === this._ovKey) return; this._ovKey = key;
    // keep the bars clear of the side panels (palette left, properties right) and the status bar
    const pal = this.ui?.palette?.getBoundingClientRect?.(), props = this.ui?.props?.getBoundingClientRect?.();
    const L = pal?.width ? Math.max(r.left, pal.right) : r.left, R = props?.width ? Math.min(r.right, props.left) : r.right;
    const cx = (L + R) / 2;
    // sit above the status bar and above the bottom drawer (its tab strip or the open drawer)
    const st = this.ui?.status?.getBoundingClientRect?.(); let bottom = Math.min(r.bottom, st?.height ? st.top : r.bottom) - 10;
    const dock = this.ui?.bottomDock; if (dock && !dock.classList.contains('tb-hidden')) { const dr = dock.getBoundingClientRect(); if (dr.height && dr.top < bottom + 10) bottom = Math.min(bottom, dr.top - 8); }
    // the minimap sits in the bottom-right corner of the view: the bar stays left of it (and shrinks its scrub track to fit)
    let Rb = R; if (mm?.width && mm.top < bottom && mm.right > L && mm.left < R) Rb = Math.min(R, mm.left - 4);
    if (this.pvBar) { const room = Math.round(Rb - L - 16); this.pvBar.classList.toggle('narrow', room < 560); this.pvBar.style.maxWidth = Math.max(380, room) + 'px'; const w = this.pvBar.offsetWidth || 640; this.pvBar.style.left = Math.round(Math.max(L + 8, Math.min(Rb - w - 8, (L + Rb) / 2 - w / 2))) + 'px'; this.pvBar.style.top = Math.round(bottom - (this.pvBar.offsetHeight || 46)) + 'px'; }
    if (this.pvPill) { const w = this.pvPill.offsetWidth || 130; this.pvPill.style.left = Math.round(cx - w / 2) + 'px'; this.pvPill.style.top = Math.round(bottom - 34) + 'px'; }
    if (this.banner) { this.banner.style.top = Math.round(r.top + 64) + 'px'; this.banner.style.left = Math.round(cx) + 'px'; }
  },
  updateGroupBadge() {
    const el = this.grpBadge; if (!el) return;
    const busy = (this.ptr && this.ptr.kind !== 'marquee') || this.tc.dragging || this.cam.dragging || this.ui.modal?.open;
    const g = this.tool === 'select' && !busy ? this.selectionGroup() : null;
    if (!g) { if (!el.classList.contains('tb-hidden')) el.classList.add('tb-hidden'); return; }
    if (this.selBoxDirty || !this.selBox) { this.selBox = this.scene3d.boxOf(this.selection); this.selBoxDirty = false; }
    const b = this.selBox; if (!b || b.isEmpty()) { el.classList.add('tb-hidden'); return; }
    const v = new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2).project(this.camera);
    if (v.z > 1 || v.z < -1) { el.classList.add('tb-hidden'); return; }
    const parts = this.selectedParts(); const types = new Set(parts.map((p) => p.type));
    const one = types.size === 1 ? String(this.def(parts[0].type)?.label || 'part').toLowerCase() : 'part';
    const noun = types.size === 1 ? plural(one) : 'parts';
    const key = g + '|' + parts.length + '|' + noun;
    if (el._k !== key) { el._k = key; el.style.setProperty('--gc', this.groupColor(g)); el.replaceChildren(h('i'), g, h('span', {}, `· ${parts.length === 1 ? '1 ' + one : parts.length + ' ' + noun}`)); }
    el.classList.remove('tb-hidden');
    const r = this.canvas.getBoundingClientRect();
    // below the lowest on-screen corner of the selection box, so it never sits on the gizmo at the pivot
    let sy = (1 - v.y) / 2; const cq = new THREE.Vector3();
    for (const cx of [b.min.x, b.max.x]) for (const cz of [b.min.z, b.max.z]) { cq.set(cx, b.min.y, cz).project(this.camera); if (cq.z < 1 && cq.z > -1) sy = Math.max(sy, (1 - cq.y) / 2); }
    const x = r.left + ((v.x + 1) / 2) * r.width, y = Math.min(r.bottom - 90, r.top + sy * r.height + 16);
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
  },
  // ---------------- Outliner panel ----------------
  renderOutliner() {
    const el = this.olEl; if (!el) return; this.olDirty = false;
    const q = (this._olFilter || '').toLowerCase();
    const counts = new Map(), typeCounts = new Map(); const custom = new Set();
    for (const p of this.store.parts) { const l = this.layerOf(p); counts.set(l, (counts.get(l) || 0) + 1); if (l.startsWith('custom:')) custom.add(l); if (!typeCounts.has(l)) typeCounts.set(l, new Map()); const tc = typeCounts.get(l); tc.set(p.type, (tc.get(p.type) || 0) + 1); }
    const eye = (on, fn, tip) => h('button', { class: on ? '' : 'off', 'data-tip': tip, html: icon(on ? 'eye' : 'eyeOff', 15), onclick: fn });
    const lock = (on, fn, tip) => h('button', { class: on ? 'lk' : 'off', 'data-tip': tip, html: icon(on ? 'lock' : 'unlock', 15), onclick: fn });
    const rows = [];
    const filterInput = h('input', { type: 'search', placeholder: 'Filter…', value: this._olFilter || '', oninput: (e) => { this._olFilter = e.target.value; this.renderOutliner(); setTimeout(() => { const i = this.olEl?.querySelector('input[type=search]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); } });
    rows.push(h('div', { class: 'tb-ol-head' }, h('b', {}, 'Layers'), filterInput));
    const layers = [...SMART_LAYERS, ...[...custom].sort().map((id) => ({ id, label: id.slice(7), icon: 'layers', custom: true }))];
    this._olOpen ||= new Set();
    for (const L of layers) {
      const n = counts.get(L.id) || 0; if (!n && !L.custom && L.id !== 'paths') continue;
      if (q && !L.label.toLowerCase().includes(q) && ![...(typeCounts.get(L.id)?.keys() || [])].some((t) => String(this.def(t)?.label || t).toLowerCase().includes(q))) continue;
      const hidden = this.layerHidden.has(L.id), locked = this.layerLocked(L.id), open = this._olOpen.has(L.id) || !!q;
      rows.push(h('div', { class: 'tb-ol-row' + (hidden ? ' dim' : '') },
        h('button', { 'data-tip': open ? 'Collapse' : 'Show what is in it', html: icon(open ? 'down' : 'chevRight', 14), onclick: () => { if (this._olOpen.has(L.id)) this._olOpen.delete(L.id); else this._olOpen.add(L.id); this.renderOutliner(); } }),
        eye(!hidden, () => this.setLayerHidden(L.id, !hidden), hidden ? 'Show this layer' : 'Hide this layer while building'),
        lock(locked, () => this.setLayerLocked(L.id, !locked), locked ? 'Unlock this layer' : 'Lock this layer (cannot be clicked, still built on)'),
        h('span', { class: 'nm', 'data-tip': 'Select everything on this layer', html: icon(L.icon, 14) + ' ' + esc(L.label), onclick: () => this.selectWhere((p) => this.layerOf(p) === L.id) }),
        h('span', { class: 'ct' }, n)));
      if (open) {
        const tc = [...(typeCounts.get(L.id) || new Map()).entries()].sort((a, b) => b[1] - a[1]);
        const max = this._olMore?.has(L.id) ? 400 : 12;
        for (const [t, c] of tc.slice(0, max)) {
          const lbl = String(this.def(t)?.label || t); if (q && !lbl.toLowerCase().includes(q) && !L.label.toLowerCase().includes(q)) continue;
          rows.push(h('div', { class: 'tb-ol-row sub' }, h('span', { class: 'nm', 'data-tip': 'Select all of these', onclick: () => this.selectWhere((p) => p.type === t && this.layerOf(p) === L.id, true) }, lbl), h('span', { class: 'ct' }, c)));
        }
        if (tc.length > max) rows.push(h('button', { class: 'tb-ol-more', onclick: () => { (this._olMore ||= new Set()).add(L.id); this.renderOutliner(); } }, `+ ${tc.length - max} more kinds`));
      }
    }
    // groups
    const groups = this.groupNames().filter((g) => !q || g.toLowerCase().includes(q)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    rows.push(h('div', { class: 'tb-ol-head' }, h('b', {}, 'Groups'), h('button', { class: 'tb-act', style: { height: '28px', padding: '0 10px', fontSize: '12px' }, 'data-tip': 'Group the selection', 'data-key': 'Ctrl G', onclick: () => this.groupSelection() }, '+ Group')));
    if (!groups.length) rows.push(h('div', { class: 'tb-ol-empty' }, 'No groups yet. Select parts and press Ctrl+G: rules can then count them (“collect all 6”).'));
    const rules = this.store.getLevel().ext?.rules || [];
    for (const g of groups) {
      const mem = this.groupMembers(g); const vis = mem.filter((p) => !this.scene3d.isHidden(p.id)).length; const lk = mem.length && mem.every((p) => p.props?.$lock);
      const usesR = rules.some((r) => ruleRefs(r).has(g)); const moves = mem.some((p) => p.props?.$motion);
      rows.push(h('div', { class: 'tb-ol-row' + (vis < mem.length ? ' dim' : '') },
        h('span', { class: 'sw', style: { background: this.groupColor(g) } }),
        eye(vis === mem.length, () => { if (vis === mem.length) { for (const p of mem) this.hiddenIds.add(p.id); } else { for (const p of mem) this.hiddenIds.delete(p.id); if (this.isolated) for (const p of mem) this.isolated.add(p.id); } this.stateDirty = true; this.refreshEditorState(); }, 'Hide / show this group while building'),
        lock(lk, () => { this.selectGroup(g); if (lk) { const parts = this.selectedParts(); this.history.push(new PatchParts(parts.map((p) => ({ id: p.id, patch: xform(p) })), parts.map((p) => { const pr = { ...p.props }; delete pr.$lock; return { id: p.id, patch: { ...xform(p), props: pr } }; }), 'Unlock group')); this.stateDirty = true; } else this.lockSelection(); }, lk ? 'Unlock this group' : 'Lock this group'),
        h('span', { class: 'nm', 'data-tip': 'Click: select · double-click: rename', onclick: () => this.selectGroup(g, false), ondblclick: () => { this.selectGroup(g); this.openGroupRename(g); } }, g),
        h('span', { class: 'gl' }, usesR ? h('span', { 'data-tip': 'Used by rules', html: icon('wire', 13) }) : null, moves ? h('span', { 'data-tip': 'Moves', html: icon('motion', 13) }) : null, this.groupSticks(g) ? h('span', { 'data-tip': 'Sticks together', html: icon('link', 13) }) : null),
        h('span', { class: 'ct' }, mem.length),
        h('button', { 'data-tip': 'Focus', html: icon('focus', 14), onclick: () => this.selectGroup(g, true) })));
    }
    // custom layers
    rows.push(h('div', { class: 'tb-ol-head' }, h('b', {}, 'My layers'), h('button', { class: 'tb-act', style: { height: '28px', padding: '0 10px', fontSize: '12px' }, 'data-tip': 'Move the selection to a new layer of its own', onclick: () => this.openNewLayer() }, '+ Layer')));
    if (!custom.size) rows.push(h('div', { class: 'tb-ol-empty' }, 'Make layers like “Secret area” or “Act 2” to hide or lock a whole section at once.'));
    el.replaceChildren(h('div', { class: 'tb-ol' }, rows));
  },
  selectWhere(fn, focus = false) {
    const ids = this.store.parts.filter((p) => fn(p) && !this.scene3d.isHidden(p.id) && !this.scene3d.isLocked(p.id)).map((p) => p.id);
    if (!ids.length) { this.ui.toast('Nothing to select there (parts you hid while building and locked parts are skipped)', 'info', 1600); return; }
    if (this.tool !== 'select') this.setTool('select'); this.setSelection(ids); if (focus) this.focusSelection();
  },
  openNewLayer() {
    if (!this.selection.size) { this.ui.toast('Select the parts for the new layer first', 'info', 1800); return; }
    const taken = new Set(this.store.parts.map((p) => p.props?.$layer).filter(Boolean)); let n = 1; while (taken.has('Layer ' + n)) n++;
    const input = h('input', { type: 'text', maxlength: 40, value: 'Layer ' + n });
    const go = () => { const v = input.value.trim(); this.closeCorePop(); if (v) this.moveSelectionToLayer(v); };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') this.closeCorePop(); });
    const sel = this.selectedParts(); const back = sel.some((p) => p.props?.$layer);
    this.openCorePop([h('small', {}, `Move ${sel.length} part${sel.length > 1 ? 's' : ''} to a layer`), input, h('div', { class: 'row' }, h('button', { class: 'tb-act primary', onclick: go }, 'Move'), back ? h('button', { class: 'tb-act', onclick: () => { this.closeCorePop(); this.moveSelectionToLayer(''); } }, 'Back to smart layers') : null)], null);
    setTimeout(() => { input.focus(); input.select(); }, 0);
  },
  // ---------------- marquee by bounds, visible only (editor_ux.md 9.5) ----------------
  marqueeIds(x0, y0, x1, y1, through = false) {
    const r = this.canvas.getBoundingClientRect(); const v = new THREE.Vector3(); const out = [];
    this.camera.updateMatrixWorld();
    for (const [id, e] of this.scene3d.entries) {
      if (e.hidden || e.locked) continue;
      const b = this.scene3d.boxFor(e); let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity, front = false;
      for (let k = 0; k < 8; k++) {
        v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).project(this.camera);
        if (v.z > 1 || v.z < -1) continue; front = true;
        const sx = r.left + ((v.x + 1) / 2) * r.width, sy = r.top + ((1 - v.y) / 2) * r.height;
        mnx = Math.min(mnx, sx); mxx = Math.max(mxx, sx); mny = Math.min(mny, sy); mxy = Math.max(mxy, sy);
      }
      if (!front || mxx < x0 || mnx > x1 || mxy < y0 || mny > y1) continue;
      // p2_tabpick: a `pass` volume joins only when the box is drawn all the way around it (grazing one while boxing the parts inside
      // it never adds it); it is see-through, so the visibility test below keeps it
      if (e.pass && (mnx < x0 || mxx > x1 || mny < y0 || mxy > y1)) continue;
      out.push({ id, e, b, sb: [mnx, mny, mxx, mxy] });
    }
    // backdrops: a part far bigger on screen than the box that the box only grazes (the ground slab under a row of coins) is what
    // the drag started on, not what it was drawn around; it stays out unless the box catches nothing else
    {
      const ma = Math.max(1, (x1 - x0) * (y1 - y0));
      const backdrop = ({ sb: [a, c, d, f] }) => { const pa = Math.max(1, (d - a) * (f - c)); const ia = Math.max(0, Math.min(d, x1) - Math.max(a, x0)) * Math.max(0, Math.min(f, y1) - Math.max(c, y0)); return pa > ma * 2 && ia / pa < 0.5; };
      const keep = out.filter((x) => !backdrop(x)); if (keep.length && keep.length < out.length) out.splice(0, out.length, ...keep);
    }
    // visible only: drop parts completely hidden behind others (Alt selects through); skipped for huge boxes of parts
    if (!through && out.length && out.length <= 500) {
      // p2_tabpick: the ray needs the camera (Sprite.raycast reads it: a part with a sprite label made box-select throw)
      const ray = new THREE.Raycaster(); ray.camera = this.camera; const pick = this.scene3d.getPickables(); const cam = this.camera.position; const c = new THREE.Vector3();
      this.scene3d.partsGroup.updateMatrixWorld();
      return out.filter(({ id, e, b }) => {
        if (e.pass) return true;
        const samples = [b.getCenter(c).clone(), new THREE.Vector3(c.x, b.max.y - 0.05, c.z), new THREE.Vector3(b.min.x + 0.05, b.max.y - 0.05, b.min.z + 0.05), new THREE.Vector3(b.max.x - 0.05, b.max.y - 0.05, b.max.z - 0.05)];
        for (const s of samples) {
          v.copy(s).project(this.camera); const sx = r.left + ((v.x + 1) / 2) * r.width, sy = r.top + ((1 - v.y) / 2) * r.height;
          if (sx < x0 - 2 || sx > x1 + 2 || sy < y0 - 2 || sy > y1 + 2) continue;
          const dir = s.clone().sub(cam); const dist = dir.length(); ray.set(cam, dir.normalize()); ray.far = dist + 0.05;
          const objs = this.scene3d.cullForRay(ray.ray, pick, dist + 0.05);
          const hit = ray.intersectObjects(objs, true).find((hh) => hh.distance < dist - 0.15);
          if (!hit) return true;
          let o = hit.object; while (o && o.userData.partId === undefined) o = o.parent; if (o?.userData.partId === id) return true;
        }
        return false;
      }).map((x) => x.id);
    }
    return out.map((x) => x.id);
  },
  // ---------------- Alt+drag: drag a copy (editor_ux.md 10.2) ----------------
  beginDupDrag(p, e) {
    const hid = p.hp.id; if (!this.selection.has(hid)) this.setSelection(this.expandStuck([hid]));
    const src = this.selectedParts(); if (!src.length) { this.ptr = null; return; }
    const before = this.history.top; const added = this.pasteClip(this.clipFor(src), [0, 0, 0], 'Duplicate');
    if (!added.length) { this.ptr = null; return; }
    this.setSelection(added.map((q) => q.id));
    const cmd = this.history.top !== before ? this.history.top : null;
    this.setMouse({ clientX: p.x, clientY: p.y });
    const y = p.hp.hit.point.y;
    this.ptr = { kind: 'move', x: p.x, y: p.y, started: true, planeY: y, grab: this.planeHit(y) || p.hp.hit.point.clone(), base: this.selectedParts().map((q) => structuredClone(q)), clickId: (this.copyOf(hid, added) || added[0]).id, dupCmd: cmd };
    this.setMouse(e); this.canvas.style.cursor = 'copy'; this.ui.hoverTag(null);
    this.onMove(e);
  },
  // fold the drag into the duplicate's undo step: one Ctrl+Z removes the copies
  finishDupDrag(p) {
    const cmd = p.dupCmd; const adds = cmd instanceof AddParts ? [cmd] : cmd instanceof Batch ? cmd.cmds.filter((c) => c instanceof AddParts) : [];
    for (const a of adds) a.parts = a.parts.map((q) => { const cur = this.store.get(q.id); return cur ? structuredClone({ id: cur.id, type: cur.type, pos: cur.pos, rot: cur.rot, yaw: cur.yaw, scale: cur.scale, props: cur.props }) : q; });
    this.editBefore = null;
    this.lastDup = { ids: p.base.map((b) => b.id), off: p.off || [0, 0, 0] };
    this.sound('stamp');
    this.ui.toast('Copied: Ctrl+D makes another at the same distance', 'good', 1600);
  },
  // ---------------- box scale gizmo (editor_ux.md 10.1, 5.2) ----------------
  canScaleSelection() {
    const parts = this.selectedParts(); if (!parts.length) return false;
    if (parts.length > 1) return true; // multi: resize what can be resized, spread the rest (Ctrl)
    return !!this.scaleAxes(parts[0]);
  },
  // which sides of a part the size arrows can move: by its scale, or by a setting in metres (src/parts/measures.js). null = none
  scaleAxes(p) {
    const def = this.def(p.type), sm = def?.scaleMode ?? 'none', M = measuresOf(def, p), up = sm === 'xyz' || sm === 'uniform', out = { x: sm !== 'none' || !!M.x, y: up || !!M.y, z: sm !== 'none' || !!M.z }; for (const a of M.off) out[a] = false;
    return out.x || out.y || out.z ? out : null;
  },
  // world-space frame of the selection: single part = its own box (turned with it), several = axis-aligned box around them
  scaleFrame(parts = this.selectedParts()) {
    if (!parts.length) return null;
    if (parts.length === 1) {
      const p = parts[0], sm = this.def(p.type)?.scaleMode ?? 'none', axes = this.scaleAxes(p); if (!axes) return null;
      const size = this.scene3d.sizeOf(p);
      return { pos: [...partBase(this.def(p.type), p)], size, yaw: partYaw(p), axes, corners: true, single: true, mode: sm };
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of parts) {
      const [w, hh, d] = this.scene3d.sizeOf(p), a = partYaw(p), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
      const hx = (w * c + d * s) / 2, hz = (w * s + d * c) / 2;
      const [x, y, z] = partBase(this.def(p.type), p);
      x0 = Math.min(x0, x - hx); x1 = Math.max(x1, x + hx); z0 = Math.min(z0, z - hz); z1 = Math.max(z1, z + hz); y0 = Math.min(y0, y); y1 = Math.max(y1, y + hh);
    }
    return { pos: [(x0 + x1) / 2, y0, (z0 + z1) / 2], size: [Math.max(0.05, x1 - x0), Math.max(0.05, y1 - y0), Math.max(0.05, z1 - z0)], yaw: 0, axes: { x: true, y: true, z: true }, corners: true, single: false };
  },
  // frame-local point (bottom-centre origin) -> world
  frameToWorld(f, lx, ly, lz) { const c = Math.cos(f.yaw), s = Math.sin(f.yaw); return new THREE.Vector3(f.pos[0] + lx * c + lz * s, f.pos[1] + ly, f.pos[2] - lx * s + lz * c); },
  frameDir(f, ax, sign = 1) { const c = Math.cos(f.yaw), s = Math.sin(f.yaw); return ax === 'x' ? new THREE.Vector3(c * sign, 0, -s * sign) : ax === 'z' ? new THREE.Vector3(s * sign, 0, c * sign) : new THREE.Vector3(0, sign, 0); },
  // parameter along line (o, u) of the point closest to the mouse ray
  rayLineParam(o, u) {
    const r = this.raycaster.ray, w0 = new THREE.Vector3().subVectors(r.origin, o);
    const a = u.dot(u), b = u.dot(r.direction), c = r.direction.dot(r.direction), d = u.dot(w0), e = r.direction.dot(w0);
    const den = a * c - b * b; if (Math.abs(den) < 1e-6) return 0; return (c * d - b * e) / den;
  },
  beginScaleDrag(hd, e) {
    const f = this.scaleFrame(); if (!f) return false;
    const [w, hh, d] = f.size, ext = { x: w, y: hh, z: d };
    const g = { kind: 'scale', handle: hd, frame: f, base: this.selectedParts().map((p) => structuredClone(p)), started: false, x: e.clientX, y: e.clientY };
    if (hd.type === 'face') {
      const ax = hd.axis, s = hd.sign; g.L0 = ext[ax];
      const hl = { x: 0, y: hh / 2, z: 0 }; if (ax === 'y') hl.y = s > 0 ? hh : 0; else hl[ax] = (s * ext[ax]) / 2;
      g.o = this.frameToWorld(f, hl.x, hl.y, hl.z); g.u = this.frameDir(f, ax, s);
    } else {
      const cl = { x: (hd.sx * w) / 2, y: hd.sy > 0 ? hh : 0, z: (hd.sz * d) / 2 }, al = { x: -cl.x, y: hd.sy > 0 ? 0 : hh, z: -cl.z };
      g.o = this.frameToWorld(f, cl.x, cl.y, cl.z); const A = this.frameToWorld(f, al.x, al.y, al.z); g.diag = g.o.distanceTo(A); g.u = new THREE.Vector3().subVectors(g.o, A).normalize(); g.Lmax = Math.max(w, hh, d);
    }
    g.lam0 = this.rayLineParam(g.o, g.u);
    this.ptr = g; this.capture(e); this.beginEdit(); this.scene3d.hoverHandle(hd); return true;
  },
  moveScaleDrag(e) {
    const g = this.ptr, f = g.frame, hd = g.handle; if (!g.started && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 3) return; g.started = true;
    const lam = this.rayLineParam(g.o, g.u) - g.lam0; const alt = e.altKey, spread = e.ctrlKey || e.metaKey, free = e.shiftKey || !this.snap;
    let F = { x: 1, y: 1, z: 1 }, factor = 1;
    if (hd.type === 'face') {
      const ax = hd.axis; let L = alt ? g.L0 + 2 * lam : g.L0 + lam;
      const step = ax === 'y' ? HEIGHT_STEP : this.gridSize / (f.single && g.L0 < this.gridSize ? 4 : 1);
      if (!free) L = Math.round(L / step) * step;
      L = Math.max(Math.min(0.05, g.L0), L); factor = L / g.L0; F[ax] = factor;
    } else {
      let Ld = alt ? g.diag / 2 + lam : g.diag + lam; factor = Math.max(0.02, Ld / (alt ? g.diag / 2 : g.diag));
      if (!free) { const st = this.gridSize / 2; const Lm = Math.max(st, Math.round((g.Lmax * factor) / st) * st); factor = Lm / g.Lmax; }
      F = { x: factor, y: factor, z: factor };
    }
    // anchor in frame-local coordinates
    const [w, hh, d] = f.size; const A = { x: 0, y: 0, z: 0 };
    if (hd.type === 'face') { const ax = hd.axis; if (alt) A[ax] = ax === 'y' ? hh / 2 : 0; else if (ax === 'y') A.y = hd.sign > 0 ? 0 : hh; else A[ax] = (-hd.sign * (ax === 'x' ? w : d)) / 2; }
    else if (alt) { A.y = hh / 2; } else { A.x = (-hd.sx * w) / 2; A.y = hd.sy > 0 ? 0 : hh; A.z = (-hd.sz * d) / 2; }
    this.applyScaleFactors(g, F, factor, A, spread);
    const sized = f.single && !spread && hasFixedSizes(this.def(g.base[0].type)) ? this.store.get(g.base[0].id) : null;
    const real = f.single && hd.type === 'face' && !spread && this.def(g.base[0].type)?.measures ? this.scaleFrame()?.size[{ x: 0, y: 1, z: 2 }[hd.axis]] : g.L0 * factor; // a setting in metres may stop short of the arrow
    this.ui.hoverTag(sized ? this.nameOf(sized) : hd.type === 'corner' ? `×${factor.toFixed(2)}${spread ? ' spread' : ''}` : `${real.toFixed(2)} m${spread ? ' spread' : ''}`, e.clientX, e.clientY, '');
    this.scene3d.showScaleBox(this.scaleFrame()); this.selBoxDirty = true;
  },
  // apply box factors F (frame axes) about the frame-local anchor A to the drag's base parts (live, no history)
  applyScaleFactors(g, F, factor, A, spread) {
    const f = g.frame, hd = g.handle;
    const kept = new Set(); const patches = [];
    const fy = f.yaw, fc = Math.cos(fy), fs = Math.sin(fy);
    for (const b of g.base) {
      const def = this.def(b.type), sm = def?.scaleMode ?? 'none';
      // part origin in frame-local coords
      const dx = b.pos[0] - f.pos[0], dz = b.pos[2] - f.pos[2];
      const lx = dx * fc - dz * fs, lz = dx * fs + dz * fc, ly = b.pos[1] - f.pos[1];
      // the part's own factor per its local axis (frame axes -> part axes)
      const rel = partYaw(b) - fy; const swap = Math.abs(Math.sin(rel)) > Math.abs(Math.cos(rel));
      const want = { x: swap ? F.z : F.x, y: F.y, z: swap ? F.x : F.z };
      let sc = [...(b.scale || [1, 1, 1])]; let got = { x: 1, y: 1, z: 1 }; const fixed = hasFixedSizes(def); let size = null;
      const allowed = sm === 'xyz' || sm === 'uniform' ? { x: 1, y: 1, z: 1 } : sm === 'none' ? {} : { x: 1, z: 1 };
      // sides whose size is a setting in metres: all of them, or for a piece that also has a scale only the arrow that was pulled
      const M = measuresOf(def, b), had = this.scene3d.sizeOf(b), target = {}; let props = null, fit = false;
      if (!spread && M.keys.length && (sm === 'none' || hd.type === 'face')) {
        for (const [i, ax] of ['x', 'y', 'z'].entries()) if (M[ax] && Math.abs(want[ax] - 1) > STEP_EPS) target[ax] = (had[i] * want[ax]) / (sc[i] || 1);
        props = measuredProps(def, b, target);
        if (props) {
          const has = this.scene3d.sizeOf({ ...b, props: { ...b.props, ...props } }); got = { x: has[0] / had[0], y: has[1] / had[1], z: has[2] / had[2] };
          for (const ax of ['x', 'y', 'z']) if (Math.abs(want[ax] - 1) > STEP_EPS && (M[ax] ? !M[ax].whole && Math.abs(got[ax] - want[ax]) > 0.02 : hd.type === 'face')) kept.add(b.id);
        }
      }
      if (!spread && !props) {
        let k = { x: 1, y: 1, z: 1 };
        if (sm === 'uniform') { const u = hd.type === 'corner' ? factor : want[hd.axis === 'y' ? 'y' : swap ? (hd.axis === 'x' ? 'z' : 'x') : hd.axis]; k = { x: u, y: u, z: u }; }
        else if (sm === 'radial') { const u = Math.abs(want.x - 1) > Math.abs(want.z - 1) ? want.x : want.z; k = { x: u, y: 1, z: u }; }
        else if (sm === 'xyz') k = { ...want };
        else if (sm === 'xz') k = { x: want.x, y: 1, z: want.z };
        if (fixed) { // creatures step between S, Normal, L and XL (an old odd size stays until the drag really resizes)
          if (Math.abs(k.x - 1) > STEP_EPS) { size = sizePatch(def, nearestSize(def, sc[0] * k.x)); const g1 = size.scale[0] / (sc[0] || 1); got = { x: g1, y: g1, z: g1 }; sc = size.scale; if (Math.abs(g1 - 1) <= STEP_EPS && !f.single) kept.add(b.id); }
        } else if (def.fitScale && !spread && this.scene3d.sizeOf(b)) { sc = this.fittedScale(def, b, k); const has = this.scene3d.sizeOf({ ...b, scale: sc }); got = { x: has[0] / had[0], y: has[1] / had[1], z: has[2] / had[2] }; fit = true;
        } else if (sm !== 'none') { const nsc = clampScale(def, [sc[0] * k.x, sc[1] * k.y, sc[2] * k.z].map((v) => r2(v)), sc); got = { x: nsc[0] / (sc[0] || 1), y: nsc[1] / (sc[1] || 1), z: nsc[2] / (sc[2] || 1) }; sc = nsc; }
        for (const ax of ['x', 'y', 'z']) {
          if (Math.abs(want[ax] - 1) <= STEP_EPS && Math.abs(k[ax] - 1) <= STEP_EPS) continue;
          if (fixed) continue;
          if (allowed[ax]) { if (Math.abs(got[ax] - k[ax]) > STEP_EPS) kept.add(b.id); } else if (hd.type !== 'corner' || sm === 'none') kept.add(b.id);
        }
      }
      // new origin: single part = anchor + (origin - anchor) * achieved size factor; several = positions spread by the box factor
      const G = f.single ? { x: swap ? got.z : got.x, y: got.y, z: swap ? got.x : got.z } : F;
      const nlx = A.x + (lx - A.x) * G.x, nly = A.y + (ly - A.y) * G.y, nlz = A.z + (lz - A.z) * G.z;
      const wx = f.pos[0] + nlx * fc + nlz * fs, wz = f.pos[2] - nlx * fs + nlz * fc, wy = f.pos[1] + nly;
      const patch = { pos: [r2(wx), r2(wy), r2(wz)], scale: sc };
      if (M.keys.length) { patch.props = { ...Object.fromEntries(M.keys.map((k) => [k, undefined])), ...b.props, ...props }; if (props && f.single) patch.pos = this.heldSide(def, b, patch.props, hd, A, f); } // (also takes back a size stepped through earlier in this drag)
      if (fit && f.single) patch.pos = this.heldSide(def, b, b.props, hd, A, f, sc);
      // routes drawn in metres stretch with the part (world-axis offsets, scaled along the frame's axes)
      if (!spread && (b.props?.$motion || b.props?.$ai)) { const pr = scaleRoutes(b.props, G, fy); if (pr) patch.props = { ...b.props, ...props, ...pr }; }
      if (fixed) patch.props = { ...(patch.props || {}), $size: size ? size.props.$size : b.props?.$size }; // (also takes back a size stepped through earlier in this drag)
      patches.push({ id: b.id, patch });
    }
    this.store.patchParts(patches); g.kept = kept; g.factor = factor;
  },
  // where one part goes when its settings change its size, so that the side across from the arrow stays where it is. A piece may be placed
  // by a point that is not the middle of its base (a road by its start), and that point may lie elsewhere in the new outline.
  // A piece that keeps a width of its own when it is stretched (a road: def.fitScale) is not twice as long at twice the scale. This is the
  // scale at which its outline is, so that it stays under the arrow
  fittedScale(def, b, k) {
    const sc = [...(b.scale || [1, 1, 1])], had = this.scene3d.sizeOf(b); ['x', 'y', 'z'].forEach((ax, i) => { if (Math.abs(k[ax] - 1) <= STEP_EPS) return; const want = had[i] * k[ax], at = (v) => { const s = [...sc]; s[i] = v; return this.scene3d.sizeOf({ ...b, scale: s })[i]; };
      let lo = 0.05, hi = 64; if (at(hi) - at(lo) < 0.01) return; for (let n = 0; n < 18 && hi - lo > 0.004; n++) { const m = Math.sqrt(lo * hi); if (at(m) < want) lo = m; else hi = m; } sc[i] = r2((lo + hi) / 2); });
    return clampScale(def, sc, b.scale || [1, 1, 1]);
  },
  heldSide(def, b, props, hd, A, f, scale = b.scale) {
    const box = (p) => { const s = this.scene3d.sizeOf(p), m = def.baseFor?.(p) || [0, 0, 0], k = p.scale || [1, 1, 1]; return s.map((v, i) => (i === 1 ? [m[1] * k[1], v] : [m[i] * k[i] - v / 2, v])); };
    const was = box(b), now = box({ ...b, props, scale }), half = [f.size[0], 0, f.size[2]].map((v) => v / 2), move = [0, 0, 0];
    ['x', 'y', 'z'].forEach((ax, i) => { if (hd.type === 'face' && hd.axis !== ax) return; const t = was[i][1] ? (A[ax] + half[i]) / was[i][1] : 0; move[i] = was[i][0] + t * was[i][1] - (now[i][0] + t * now[i][1]); });
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    return [r2(b.pos[0] + move[0] * c + move[2] * s), r2(b.pos[1] + move[1]), r2(b.pos[2] - move[0] * s + move[2] * c)];
  },
  endScaleDrag() {
    const g = this.ptr; this.ptr = null; this.scene3d.hoverHandle(null); this.ui.hoverTag(null);
    if (!g.started) { this.editBefore = null; return; }
    this.commitEdit(g.base.length > 1 ? `Resize ${g.base.length} parts` : 'Resize');
    if (g.kept?.size) {
      this.scene3d.flash([...g.kept]);
      const types = [...new Set(g.base.filter((b) => g.kept.has(b.id)).map((b) => b.type))];
      const fixed = types.filter((t) => (this.def(t)?.scaleMode ?? 'none') === 'none' && !this.def(t)?.measures).map((t) => this.def(t)?.label || t);
      this.ui.toast(`${g.kept.size} part${g.kept.size > 1 ? 's' : ''} kept ${g.kept.size > 1 ? 'their' : 'its'} size${fixed.length ? ` (${fixed.slice(0, 2).join(', ')} cannot be resized)` : types.every((t) => hasFixedSizes(this.def(t))) ? ' (creatures only come in S, Normal, L and XL)' : ' (at a size limit)'}`, 'info', 2600);
    }
    this.updateGizmo();
  },
  // typed route ("Group size ×" in the Part tab): scale the selection by k about its bottom centre
  scaleSelectionBy(k) {
    const parts = this.selectedParts(); if (!parts.length || !(k > 0) || Math.abs(k - 1) < 1e-4) return;
    const f = this.scaleFrame(parts) || { pos: [...parts[0].pos], size: this.scene3d.sizeOf(parts[0]), yaw: partYaw(parts[0]), single: parts.length === 1 };
    const g = { kind: 'scale', handle: { type: 'corner', sx: 1, sy: 1, sz: 1 }, frame: f, base: parts.map((p) => structuredClone(p)), started: true };
    this.beginEdit(); this.applyScaleFactors(g, { x: k, y: k, z: k }, k, { x: 0, y: 0, z: 0 }, false); this.commitEdit('Resize ×' + (+k.toFixed(2)));
    if (g.kept?.size) { this.scene3d.flash([...g.kept]); this.ui.toast(`${g.kept.size} part${g.kept.size > 1 ? 's' : ''} kept ${g.kept.size > 1 ? 'their' : 'its'} size`, 'info', 2000); }
    return g.kept?.size || 0;
  },
  mirrorSelection(axis = 'x') {
    const parts = this.selectedParts(); if (!parts.length) return; const piv = this.selectionPivot(parts);
    this.editSelected((p) => {
      const out = { pos: [...p.pos] }; const i = axis === 'x' ? 0 : 2; out.pos[i] = r2(2 * piv[axis] - p.pos[i]);
      const deg = totalYawDeg(p); Object.assign(out, splitYaw(axis === 'x' ? -deg : 180 - deg));
      const pr = mirrorRoutes(p.props, axis); if (pr) out.props = { ...p.props, ...pr };
      return out;
    }, 'Mirror ' + axis.toUpperCase());
  },
  // ---------------- snapping to neighbours while dragging (editor_ux.md 10.2) ----------------
  buildSnapCtx(baseParts) {
    const ids = new Set(baseParts.map((p) => p.id)); const sel = new THREE.Box3();
    for (const p of baseParts) { const e = this.scene3d.entries.get(p.id); if (e) sel.union(this.scene3d.boxFor(e)); }
    if (sel.isEmpty()) return null;
    const near = []; const R = 14 + Math.max(sel.max.x - sel.min.x, sel.max.z - sel.min.z);
    for (const [id, e] of this.scene3d.entries) {
      if (ids.has(id) || e.hidden) continue; const b = this.scene3d.boxFor(e);
      if (b.min.x > sel.max.x + R || b.max.x < sel.min.x - R || b.min.z > sel.max.z + R || b.max.z < sel.min.z - R) continue;
      if (b.min.y > sel.max.y + 6 || b.max.y < sel.min.y - 6) continue;
      near.push(b); if (near.length > 600) break;
    }
    return { sel, near };
  },
  // dx, dz (already grid-snapped) -> adjusted so an edge / centre lines up with a neighbour within a few cm; draws guides
  snapToThings(ctx, dx, dz, dy = 0) {
    if (!ctx) return [dx, dz];
    const thr = Math.max(0.1, this.cam.dist * 0.011); const S = ctx.sel;
    const sx = [S.min.x + dx, (S.min.x + S.max.x) / 2 + dx, S.max.x + dx], sz = [S.min.z + dz, (S.min.z + S.max.z) / 2 + dz, S.max.z + dz];
    let bx = null, bz = null;
    for (const b of ctx.near) {
      const nx = [b.min.x, (b.min.x + b.max.x) / 2, b.max.x], nz = [b.min.z, (b.min.z + b.max.z) / 2, b.max.z];
      const zOver = b.max.z > sz[0] - 4 && b.min.z < sz[2] + 4, xOver = b.max.x > sx[0] - 4 && b.min.x < sx[2] + 4;
      if (zOver) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const d = nx[j] - sx[i]; if (Math.abs(d) < thr && (!bx || Math.abs(d) < Math.abs(bx.d) - 1e-6)) bx = { d, x: nx[j], b }; }
      if (xOver) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const d = nz[j] - sz[i]; if (Math.abs(d) < thr && (!bz || Math.abs(d) < Math.abs(bz.d) - 1e-6)) bz = { d, z: nz[j], b }; }
    }
    const segs = []; const y = S.max.y + dy + 0.05;
    if (bx) { dx += bx.d; const z0 = Math.min(S.min.z + dz, bx.b.min.z) - 0.6, z1 = Math.max(S.max.z + dz, bx.b.max.z) + 0.6; segs.push([bx.x, y, z0, bx.x, y, z1]); }
    if (bz) { dz += bz.d; const x0 = Math.min(S.min.x + dx, bz.b.min.x) - 0.6, x1 = Math.max(S.max.x + dx, bz.b.max.x) + 0.6; segs.push([x0, y, bz.z, x1, y, bz.z]); }
    this.scene3d.setGuides(segs);
    return [r2(dx), r2(dz)];
  },
  // ---------------- "Test here" (editor_ux.md 17.1): a safe standing spot ----------------
  // point: preferred spot (cursor or camera focus). Searches outward for a walkable top with head room, away from hazards and water.
  findSpawn(point) {
    const { planes, bounds } = zoneInfo(this), killY = planes.bottom ?? (bounds ? bounds.min[1] - 2 : -30);
    const objs = []; const hazards = [];
    for (const [id, e] of this.scene3d.entries) {
      if (e.hidden) continue; const d = this.def(e.part.type), c = d?.category;
      if (c === 'water' || NON_SURFACE.has(c)) continue;
      if (c === 'obstacles' || d?.hazard) { hazards.push(e.model); continue; }
      objs.push(e.model);
    }
    if (!objs.length) return null;
    this.scene3d.partsGroup.updateMatrixWorld();
    const ray = new THREE.Raycaster(); ray.camera = this.camera; const dn = new THREE.Vector3(0, -1, 0), up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3();
    const all = [...objs, ...hazards];
    const probe = (x, z, top) => {
      ray.set(new THREE.Vector3(x, top, z), dn); ray.far = top - killY + 1;
      const cand = this.scene3d.cullForColumn(all, x - 0.3, x + 0.3, z - 0.3, z + 0.3, top);
      for (const h of ray.intersectObjects(cand, true)) {
        let o = h.object; while (o && o.userData.partId === undefined) o = o.parent;
        const pid = o?.userData.partId; const e = this.scene3d.entries.get(pid); if (!e) continue;
        if (h.face) { nrm.copy(h.face.normal).transformDirection(h.object.matrixWorld); if (nrm.y < 0.72) return null; }
        if (hazards.includes(e.model)) return null;
        if (h.point.y < killY + 1.5) return null;
        // head room: nothing solid within 1.8 m above the spot
        ray.set(new THREE.Vector3(x, h.point.y + 0.06, z), up); ray.far = 1.8;
        const over = this.scene3d.cullForColumn(objs, x - 0.3, x + 0.3, z - 0.3, z + 0.3, h.point.y + 1.9).filter((m) => m !== e.model);
        if (over.length && ray.intersectObjects(over, true).length) return null;
        return new THREE.Vector3(r2(x), r2(h.point.y) + 0.05, r2(z));
      }
      return null;
    };
    const top0 = point.y + 2.5;
    let best = probe(point.x, point.z, top0) || probe(point.x, point.z, point.y + 40);
    for (let ring = 1; !best && ring <= 10; ring++) {
      const r = ring * 0.8, n = 6 + ring * 4;
      for (let i = 0; i < n && !best; i++) { const a = (i / n) * Math.PI * 2; best = probe(point.x + Math.cos(a) * r, point.z + Math.sin(a) * r, top0) || probe(point.x + Math.cos(a) * r, point.z + Math.sin(a) * r, point.y + 40); }
    }
    return best;
  },
};

// route offsets ($motion pts / centre / sizes, $ai pts / ranges) stretched by world-axis factors F (frame yaw fy for the local ones)
function scaleRoutes(props, F, fy = 0) {
  const out = {}; const u = (F.x + F.y + F.z) / 3, uh = (F.x + F.z) / 2;
  const c = Math.cos(fy), s = Math.sin(fy);
  const sp = (pt) => { if (!Array.isArray(pt) || pt.length < 3) return pt; const lx = (pt[0] * c - pt[2] * s) * F.x, lz = (pt[0] * s + pt[2] * c) * F.z; return [r2(lx * c + lz * s), r2(pt[1] * F.y), r2(-lx * s + lz * c)]; };
  if (props.$motion && typeof props.$motion === 'object') {
    const m = { ...props.$motion };
    if (Array.isArray(m.pts)) m.pts = m.pts.map(sp);
    if (Array.isArray(m.to)) m.to = sp(m.to);
    const lp = (pt) => (Array.isArray(pt) && pt.length >= 3 ? [r2(pt[0] * uh), r2(pt[1] * F.y), r2(pt[2] * uh)] : pt); // local to the part's facing
    if (Array.isArray(m.center)) m.center = lp(m.center);
    if (Array.isArray(m.pivot)) m.pivot = lp(m.pivot);
    if (Number.isFinite(+m.radius) && m.kind !== 'path') m.radius = r2(+m.radius * uh);
    if (Number.isFinite(+m.amp) && (m.kind === 'bob' || m.kind === 'wave')) m.amp = r2(+m.amp * (m.kind === 'bob' ? F.y : u));
    if (Number.isFinite(+m.length)) m.length = r2(+m.length * uh);
    out.$motion = m;
  }
  if (props.$ai && typeof props.$ai === 'object') {
    const a = { ...props.$ai };
    if (Array.isArray(a.pts)) a.pts = a.pts.map(sp);
    for (const k of ['range', 'radius', 'dist']) if (Number.isFinite(+a[k])) a[k] = r2(+a[k] * uh);
    out.$ai = a;
  }
  return Object.keys(out).length ? out : null;
}
function mirrorRoutes(props, axis) {
  const i = axis === 'x' ? 0 : 2; const mp = (pt) => { if (!Array.isArray(pt)) return pt; const q = [...pt]; q[i] = -q[i]; return q; };
  const out = {};
  if (props?.$motion && typeof props.$motion === 'object') { const m = { ...props.$motion }; if (Array.isArray(m.pts)) m.pts = m.pts.map(mp); if (Array.isArray(m.to)) m.to = mp(m.to); if (m.dir) m.dir = -m.dir; out.$motion = m; }
  if (props?.$ai && typeof props.$ai === 'object') { const a = { ...props.$ai }; if (Array.isArray(a.pts)) a.pts = a.pts.map(mp); if (a.dir) a.dir = -a.dir; out.$ai = a; }
  return Object.keys(out).length ? out : null;
}
// rotate world-axis route offsets by dA (radians, about +Y, same sense as part yaw)
export function rotateRoutes(props, dA) {
  if (!props || !dA) return null; const c = Math.cos(dA), s = Math.sin(dA);
  const rp = (pt) => (Array.isArray(pt) && pt.length >= 3 ? [r2(pt[0] * c + pt[2] * s), pt[1], r2(-pt[0] * s + pt[2] * c)] : pt);
  const out = {};
  if (props.$motion && typeof props.$motion === 'object' && (Array.isArray(props.$motion.pts) || Array.isArray(props.$motion.to))) { const m = { ...props.$motion }; if (Array.isArray(m.pts)) m.pts = m.pts.map(rp); if (Array.isArray(m.to)) m.to = rp(m.to); out.$motion = m; }
  if (props.$ai && typeof props.$ai === 'object' && Array.isArray(props.$ai.pts)) out.$ai = { ...props.$ai, pts: props.$ai.pts.map(rp) };
  return Object.keys(out).length ? out : null;
}

Object.assign(Editor.prototype, coreMethods);

// ---------------------------------------------------------------- W5a-SCHOOL S1 (V3_WAVE5 3.2): editor action bus + scratch-level parking
// ed.events.on(type, fn) -> off; ed.onAction(fn) -> off (every event: fn(type, data)); ed.events.emit(type, data). Events:
//   tool {id, was} · selection {ids} · pick {type} · play {from: 'start'|'here'} · edit (editor active again) · leave (editor hidden)
//   undo {label} · redo {label} · preview {on} · hide {ids} · panel {id, open} · mode {id} · command {id} · palette {search, cat, fr}
//   prop {ids, key} (PropsPanel) · info {type} ("What is this?") · store {kind: added|removed|changed|reset|settings|ext}
// Wrapping is per instance and additive: the methods keep their behaviour; a listener that throws never breaks the editor.
// ed.parkLevel({key}) keeps the maker's level, history, selection and autosave aside (autosave paused, so the on-disk autosave stays the
//   maker's) and returns true; ed.restoreLevel() puts it all back. ed.parked -> {level, ...} | null. Used by src/school (Maker's Trail).
export function installActionBus(ed) {
  if (ed.events) return ed.events;
  const subs = new Map(); const all = new Set();
  const call = (fn, ...a) => { try { fn(...a); } catch (e) { console.warn('[Editor] action listener', e); } };
  ed.events = {
    on(type, fn) { if (!subs.has(type)) subs.set(type, new Set()); subs.get(type).add(fn); return () => subs.get(type)?.delete(fn); },
    emit(type, data = {}) { for (const fn of [...(subs.get(type) || [])]) call(fn, data, type); for (const fn of [...all]) call(fn, type, data); },
  };
  ed.onAction = (fn) => { all.add(fn); return () => all.delete(fn); };
  const emit = (t, d) => ed.events.emit(t, d);
  const wrap = (obj, name, before, after) => { const f = obj?.[name]; if (typeof f !== 'function' || f.__tbBus) return; const g = function (...a) { const pre = before ? before.apply(this, a) : undefined; const r = f.apply(this, a); if (after) { try { after.call(this, a, pre, r); } catch (e) {} } return r; }; g.__tbBus = true; obj[name] = g; };
  wrap(ed, 'setTool', function () { return this.tool; }, function (a, was) { if (this.tool !== was) emit('tool', { id: this.tool, was }); });
  wrap(ed, 'onSelectionChanged', null, function () { emit('selection', { ids: [...this.selection] }); });
  wrap(ed, 'pickType', null, function (a) { emit('pick', { type: a[0] }); });
  wrap(ed, 'play', null, function () { if (this.store.parts.length) emit('play', { from: 'start' }); });
  wrap(ed, 'playFromHere', null, function () { if (this.store.parts.length) emit('play', { from: 'here' }); });
  wrap(ed, 'activate', null, function () { emit('edit', {}); });
  wrap(ed, 'deactivate', null, function () { emit('leave', {}); });
  wrap(ed, 'undo', function () { return this.history?.undoStack?.at?.(-1)?.label; }, function (a, label) { emit('undo', { label }); });
  wrap(ed, 'redo', function () { return this.history?.redoStack?.at?.(-1)?.label; }, function (a, label) { emit('redo', { label }); });
  wrap(ed, 'setPreview', null, function () { emit('preview', { on: !!this.preview?.on }); });
  wrap(ed, 'hideSelection', function () { return [...this.selection]; }, function (a, ids) { emit('hide', { ids }); });
  wrap(ed, 'isolateSelection', function () { return [...this.selection]; }, function (a, ids) { emit('hide', { ids, isolate: true }); });
  const ui = ed.ui;
  if (ui) {
    wrap(ui, 'openPanel', null, function (a) { emit('panel', { id: a[0], open: true }); });
    wrap(ui, 'closePanel', null, function (a) { emit('panel', { id: a[0], open: false }); });
    wrap(ui, 'setMode', null, function (a) { emit('mode', { id: a[0] }); });
    wrap(ui, 'showCat', null, function () { emit('palette', { cat: this.cat }); });
    wrap(ui, 'setFrFilter', null, function () { emit('palette', { fr: [...(this.frFilter || [])] }); });
    wrap(ui, 'renderGrid', null, function () { const q = String(this.search || '').trim(); if (q !== ed._busLastSearch) { ed._busLastSearch = q; emit('palette', { search: q }); } });
  }
  for (const k of ['added', 'removed', 'changed', 'reset', 'settings', 'ext']) { try { ed.store.on(k, () => emit('store', { kind: k })); } catch (e) {} }
  if (ui) wrap(ui, 'openPartInfo', null, function (a) { emit('info', { type: a[0]?.id }); });
  const wrapCmds = () => { for (const c of busListCommands()) { if (c.run?.__tbBus) continue; const run = c.run; const g = function (...a) { const r = run.apply(this, a); emit('command', { id: c.id }); return r; }; g.__tbBus = true; c.run = g; } };
  try { wrapCmds(); busOnCommandsChange(wrapCmds); } catch (e) {}
  // parking (one level at a time)
  ed.parked = null;
  ed.parkLevel = (o = {}) => {
    if (ed.parked) return false;
    try { ed.autosave?.flush?.(); } catch (e) {}
    ed.parked = { key: o.key || 'school', level: ed.store.toJSON(), undo: ed.history?.undoStack || [], redo: ed.history?.redoStack || [], selection: [...ed.selection], autosave: ed.autosave?.enabled !== false, tool: ed.tool };
    if (ed.autosave) ed.autosave.enabled = false;
    if (ed.history) { ed.history.undoStack = []; ed.history.redoStack = []; ed.ui?.refreshHistory?.(); }
    emit('park', { key: ed.parked.key });
    return true;
  };
  ed.loadScratch = (level) => { ed.selection.clear(); ed.store.load(structuredClone(level)); if (ed.history) { ed.history.undoStack = []; ed.history.redoStack = []; ed.ui?.refreshHistory?.(); } ed.setLayer?.(0); ed.frameLevel?.(true); };
  ed.restoreLevel = () => {
    const p = ed.parked; if (!p) return false;
    ed.parked = null;
    try { if (ed.tool !== 'select') ed.setTool('select'); } catch (e) {}
    ed.selection.clear(); ed.store.load(structuredClone(p.level));
    if (ed.history) { ed.history.undoStack = p.undo; ed.history.redoStack = p.redo; ed.ui?.refreshHistory?.(); }
    if (ed.autosave) { ed.autosave.enabled = p.autosave; }
    try { ed.setLayer?.(0); ed.frameLevel?.(true); } catch (e) {}
    emit('restore', { key: p.key });
    return true;
  };
  return ed.events;
}
