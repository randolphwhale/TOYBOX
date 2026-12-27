import { bigCasters } from './gfx/bigCasters.js';
import {SlingFlight} from './gfx/slingFlight.js';
import {guides} from './gfx/playDiagnostics.js';
import {room} from './game/Areas.js';
import {giveGame,settle,settingsOf,gameSettings} from './game/forPlay.js';
import {showMakerPins} from './gfx/makerPins.js';
import * as THREE from 'three';
import { LAD_STYLE } from './play/player/ladkit.js';
import {holdStudioBackdrop} from './core/studioBackdrop.js';
import { LevelStore, unminifyLevel } from './core/LevelStore.js';
import { registry } from './registry.js';
import { kit } from './gfx/meshkit.js';
import { createEnvironment } from './gfx/environment.js';
import { Particles } from './gfx/particles.js';
import { sfx } from './audio/Sfx.js';
import { sampleLevel } from './sampleLevel.js';
import { stampSkybox, wantsSkybox } from './skybox/spec.js';
import { picture, pixelSize, PIXEL_LINES } from './ui/handheld/pane.js';
import { configureUi, closeAll as closeAllModals, pausesSim, requestLock, anyOpen as uiAnyOpen, top as uiTop } from './input/uiStack.js';
import { tickCursor } from './input/cursor.js';
import { getBindings } from './input/Bindings.js';
import { ShaderWarmup } from './gfx/shaderWarmup.js';
import { joinClusters } from './terrain/joins.js';
import { loadGround } from './gfx/groundFile.js';
import { installDrawCells } from './gfx/drawCells.js';
import { installDepthOrder, orderWorldDepth } from './gfx/depthOrder.js';
import { GreyWorld, greyFor, ownColours } from './gfx/greyWorld.js';
import { isBuiltin, makeEditCopy } from './games/index.js';
import { saveGame } from './game/GameProject.js';

// P3 (CONTRACTS3 20): the play engine (World, Hud, PauseOverlay, GameRunner, hub travel) is the lazy chunk assets/play.js
// (src/play/bundle.js). loadPlayChunk() -> Promise<namespace>; PLAY is set once it has landed. main.js starts the fetch at boot;
// App builds this.hud / this.pause on arrival (null before), and enterPlay / travel / playGame wait for it behind a loading pill.
let PLAY = null, playP = null;
export function loadPlayChunk() {
  if (PLAY) return Promise.resolve(PLAY);
  return (playP ||= import('./play/bundle.js').then((m) => (PLAY = m), (e) => { playP = null; throw e; }));
}
export const playReady = () => !!PLAY;
// small "Loading ..." pill (same look as the boot pill), shown only when a wait lasts past 150 ms
function waitPill(text, p) {
  let el = null; const t = setTimeout(() => { try { el = document.createElement('div'); el.className = 'tb-loadpill'; el.setAttribute('role', 'status'); el.textContent = text; document.body.appendChild(el); } catch (e) {} }, 150);
  const done = () => { clearTimeout(t); try { el?.remove(); } catch (e) {} };
  p.then(done, done); return p;
}

// W5a-FRONT: unified player settings 'toybox.settings.v1' (V3_WAVE5 2.1 Settings). Read in try / catch with an in-memory fallback
// (localStorage may throw); the older per-system keys (toybox.controls.v1, toybox.camera.v1, toybox.audio.v1) stay where they are and
// keep their own owners: this store only holds what had no home (display, game options, assist defaults).
//   readSettings() -> full settings (defaults filled) ; writeSettings(patch) -> merged settings (section-wise merge, persisted)
//   App.applySettings(s) applies them (renderer quality, HUD scale, reduce motion, move tips, speedrun timer) and runs at boot.
// Other modules read the live values from data attributes on <html> (no import needed): data-tb-reduce-motion, data-tb-move-tips
// ('level'|'on'|'first'|'off'), data-tb-speedrun, data-tb-hud-scale, and the CSS var --tb-hud-scale.
export const SETTINGS_KEY = 'toybox.settings.v1';
export const DEFAULT_SETTINGS = {
  display: { quality: 'high', shadows: 'high', scale: 1, pixel: 'fine', legacyLibrary: false, hud: 1, makerPins:false, bodyGuide:false, frameMeter:false, reduceMotion: false },
  game: { moveTips: 'level', speedrun: false, assist: { extraHearts: false, slowClock: false, skipAfter: 0 } },
};
let settingsMem = null;
const mergeSettings = (a, b) => { const o = { ...a }; for (const k of Object.keys(b || {})) { const v = b[k]; o[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' ? mergeSettings(a[k], v) : v; } return o; };
export function readSettings() {
  let raw = settingsMem;
  try { const s = localStorage.getItem(SETTINGS_KEY); if (s) raw = JSON.parse(s); } catch (e) {}
  return mergeSettings(DEFAULT_SETTINGS, raw && typeof raw === 'object' ? raw : {});
}
export function writeSettings(patch) {
  const next = mergeSettings(readSettings(), patch || {}); next.v = 1; settingsMem = next;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch (e) {}
  return next;
}
const QUALITY = { high: { shadows: 'high', scale: 1 }, medium: { shadows: 'low', scale: 0.85 }, low: { shadows: 'off', scale: 0.7 } };
export const qualityPreset = (q) => QUALITY[q] || null;
// Successor "Pixel look" (ROADMAP 0.3): play is drawn at a fixed number of picture lines and enlarged with hard-edged pixels.
// A pure display setting: 'off' restores the full-resolution picture. Editor views always draw at full resolution.
export { PIXEL_LINES };
// Successor "Look" (Handheld / Console): the maker's choice per level (settings.look), with a player-side preview override
// (Settings > Display > Look preview, or F7 in play). Same pieces either way; only the picture treatment differs:
// Handheld = pixel look + flat colour (no tone curve) + 3DS-cut Lad; Console = full resolution + antialiasing + a neutral
// tone curve that keeps colours rich (Khronos PBR Neutral, not the legacy ACES curve that washed the grass out) + smoother Lad.
export const LOOKS = { handheld: { label: 'Handheld' }, console: { label: 'Console' } };
const REDUCE_CSS = 'html[data-tb-reduce-motion] *, html[data-tb-reduce-motion] *::before, html[data-tb-reduce-motion] *::after { animation-duration: 0.001s !important; animation-iteration-count: 1 !important; transition-duration: 0.001s !important; scroll-behavior: auto !important; }\n'
  + 'html[data-tb-hud-scale] #ui .hud { inset: auto; left: 0; top: 0; width: calc(100vw / var(--tb-hud-scale, 1)); height: calc(100vh / var(--tb-hud-scale, 1)); zoom: var(--tb-hud-scale, 1); }';

// Integrator owns. Renderer/scene/level ownership and the Edit <-> Play switch.
export class App {
  constructor(container, uiRoot) {
    this.container = container; this.uiRoot = uiRoot;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.debug.checkShaderErrors = !!navigator.webdriver; // reading each shader's error log stalls the first frames: only automated runs do it
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; // successor look: no filmic curve, like the approved Lad style test (legacy used ACESFilmic at 1.05)
    container.appendChild(r.domElement);
    installDrawCells(r); // merged ground: only the parts in view, and only the shadows that can be seen (gfx/drawCells.js)
    installDepthOrder(r); // fx_overlap: overlapping parts never z-fight (per-draw depth sink, gfx/depthOrder.js)
    picture.source = () => ({ w: r.domElement.width, h: r.domElement.height, size: this._uiPixelSize() }); // the play interface is drawn on the same pixels
    this.scene = new THREE.Scene();
    this.warmup = new ShaderWarmup(r);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);
    this.env = createEnvironment(this.scene, r);
    this.particles = new Particles(this.scene);
    this.store = new LevelStore(this.loadInitialLevel());
    // G0.5: the editor is a lazy chunk (assets/editor.js). The shell (renderer, sky, HUD, pause) paints first; loadEditor() builds the
    // Editor when its chunk lands (main.js starts the fetch at once). Until then this.editor is null: play / travel / backdrop work
    // without it (the level lives in this.store), and the editor is activated on arrival when the app is in edit mode.
    this.editor = null; this.editorReady = null;
    this.hud = null; this.pause = null; // built by loadPlay() when assets/play.js lands
    if (PLAY) this._buildPlayUi();
    this.mode = 'edit'; this.world = null;
    // W7-01: Attic trip ({hubLevel, spawn, yaw, carry, label} while you play a level entered from a hub_portal) and the
    // loadout that arrived through a Level Link (re-given on restart). See travel() / leavePlay().
    this.trip = null; this.arrival = null; this._travelling = false;
    // v3 (CONTRACTS3.md section 7): the running GameProject, if any. Its save api reaches every World as deps.save (ctx.save).
    // this.front: a game's title / file select / map backdrop ({t, center, r, h}): a World is built but not simulated; the camera circles.
    this.runner = null; this.front = null;
    // W5a-FRONT: the play-first front end (src/front/**, chunk front.js): title, main menu, Game Select, Settings, Credits, first run.
    // this.frontEnd is the Front instance (this.front already names a game's backdrop, see showBackdrop). mode 'front': the front end
    // owns the screen and nothing simulates (no editor, no World); once the backdrop level is live the mode is 'play' with this.front set.
    this.frontEnd = null;
    try { this.applySettings(readSettings(), { boot: true }); } catch (e) { console.warn('[settings]', e); }
    // setLevelSky: the sky colours and the skybox (settings.skybox; absent = the old scenery) always change together
    this.env.setLevelSky(this._editSettings());
    this.store.on('settings', () => this.env.setLevelSky(this._editSettings()));
    this.store.on('reset', () => this.env.setLevelSky(this._editSettings()));
    addEventListener('resize', () => this.resize()); this.resize();
    // F7 in play: flip the look preview between Handheld and Console to compare the same view (not saved; Lad's cut follows on the next play)
    addEventListener('keydown', (e) => { if (e.code !== 'F7' || e.repeat || this.mode !== 'play' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return; e.preventDefault();
      this._lookPref = this._look() === 'console' ? 'handheld' : 'console'; this.resize(); this.world?.ctx?.events?.emit?.('toast', { text: 'Look: ' + LOOKS[this._lookPref].label + ' (F7)' }); });
    // Backspace leaves play (Tab is kept free): only with nothing open but the "click to resume" chip or the win card, because in every panel
    // Backspace is that panel's own Back. In the editor Backspace deletes the selection, so the press that left play never reaches the
    // editor: not the event itself (capture phase + stop), nor its auto-repeats while the key is still held.
    // In a built game (GameRunner) it does nothing: players leave a level from the pause menu (no hint / key row is shown there).
    let backHeld = false;
    const typing = (t) => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    addEventListener('keydown', (e) => {
      if (e.code !== 'Backspace') return;
      if (e.repeat) { if (backHeld) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
      backHeld = false;
      if (this.mode !== 'play' || typing(e.target) || this.front || this.runner?.menuOpen || this._travelling || (this.runner && !this.runner.disposed)) return;
      const t = uiTop(); if (t && t.id !== 'resume' && !(t.id === 'hud-card' && this.world?.finished)) return;
      e.preventDefault(); e.stopImmediatePropagation(); backHeld = true; this.leavePlay();
    }, true);
    addEventListener('keyup', (e) => { if (e.code === 'Backspace') backHeld = false; }, true);
    // Tab never moves the page's focus while a level is on screen, whatever has the focus
    addEventListener('keydown', (e) => { if (this.mode === 'play' && e.code === 'Tab') e.preventDefault(); });
    // F2: Esc, pointer-lock loss and the pointer itself are owned by src/input/uiStack.js (one modal stack for every panel, overlay
    // and screen). Esc closes the top modal; with nothing open it pauses (an unexpected lock loss too). These hooks tell it when.
    configureUi({
      canvas: () => this.renderer.domElement,
      inPlay: () => this.mode === 'play' && !!this.world && !this.front,
      canPause: () => !this.world?.finished && !this._travelling && !this._inMenu(),
      wantLock: () => { if (this.world?.finished || this._inMenu() || this._travelling) return false; try { return getBindings().scheme !== 'th'; } catch (e) { return true; } },
      pause: () => this.pauseGame(),
      menus: () => this.mode === 'front' || (this.mode === 'play' && !!this.front), // the game's own title, files and map
      styled: () => this.mode !== 'edit', // the editor keeps the system's cursor
    });
    this.clock = new THREE.Clock();
    r.setAnimationLoop(() => this.frame());
  }
  // Promise<App>: the play chunk (assets/play.js) is in and this.hud / this.pause exist
  loadPlay() {
    if (PLAY && this.hud) return Promise.resolve(this);
    return loadPlayChunk().then(() => { if (!this.hud) this._buildPlayUi(); return this; });
  }
  _buildPlayUi() {
    const uiRoot = this.uiRoot;
    this.hud = new PLAY.Hud(uiRoot);
    this.pause = new PLAY.PauseOverlay(uiRoot, { onResume: () => this.resume(), onRestart: () => this.restartPlay(), onExit: () => this.leavePlay(), exitLabel: () => (this.runner && !this.runner.disposed ? this.runner.exitLabel() : this.trip ? 'Back to the Attic' : this._returnFront ? 'Back to the menu' : 'Back to editor') });
  }
  // Promise<Editor>: imports the editor chunk (or takes the already imported module) and builds the Editor once.
  loadEditor(modP = import('./editor/Editor.js')) {
    if (this.editorReady) return this.editorReady;
    this.editorReady = Promise.resolve(modP).then(({ Editor }) => {
      try { performance.mark('tb:editor-chunk'); } catch (e) {}
      const r = this.renderer;
      this.editor = new Editor({ renderer: r, scene: this.scene, camera: this.camera, canvas: r.domElement, uiRoot: this.uiRoot, store: this.store, registry, kit, env: this.env, onPlay: (o) => this.enterPlay(o) });
      if (this.mode === 'edit') this.editor.activate();
      else if (this.mode === 'front' || this.frontEnd?.visible) { try { this.editor.deactivate(); } catch (e) {} } // built behind the front end: stays hidden
      // P3: the editor's DOM (top bar, palette, panels) paints and takes input before the first 3D frame of the level, which
      // compiles every shader program at once (seconds under software GL); the canvas keeps the shell's sky until then: the first
      // frame after the build skips the scene render (the DOM paints) and the scene renders from 60 ms after that frame on
      if (!this._firstScene) { this._firstScene = true; this._sceneHold = 1; if (this.mode === 'edit') this._warm('Drawing the level\u2026'); }
      try { performance.mark('tb:editor-built'); } catch (e) {}
      return this.editor;
    });
    this.editorReady.catch((e) => { console.error('[App] editor chunk', e); this.editorReady = null; });
    return this.editorReady;
  }
  loadInitialLevel() {
    try {
      const s = localStorage.getItem('toybox.autosave');
      if (s) { let o = JSON.parse(s); if (o && !Array.isArray(o.parts) && Array.isArray(o.p)) o = unminifyLevel(o); const v = LevelStore.validate(o);
        // Successor: a level made only of new pieces, from before skyboxes, moves into the grass world once. Any other level keeps its scenery.
        if (v.level.parts.length) return wantsSkybox(v.level, { legacyLibrary: !!readSettings().display?.legacyLibrary, isLegacy: registry.isLegacy }) ? stampSkybox(v.level) : v.level; }
    } catch (e) {}
    return stampSkybox(structuredClone(sampleLevel));
  }
  resize() { this._studioFrame=null; this._pauseFrame=null; const w = this.container.clientWidth, h = this.container.clientHeight;
    const r = this.renderer, full = Math.min(devicePixelRatio || 1, 2) * (this._renderScale || 1);
    if (r.getPixelRatio() !== full) r.setPixelRatio(full);
    r.domElement.style.imageRendering = '';
    r.setSize(w, h, false); this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); }
  // Successor pixel look: draw the scene into a small render target (no antialiasing), with each picture pixel a whole number of
  // screen pixels, then enlarge it with hard edges. Tone mapping and colour conversion happen on the enlarge, like the Lad style test.
  _look() { const p = this._lookPref; if (p === 'handheld' || p === 'console') return p; const l = this.mode === 'play' || this.front ? this._playLook : this._editLook(); return l === 'console' ? 'console' : 'handheld'; }
  // what is in force in the level or area open in the editor, with the game it belongs to underneath
  _editSettings() {
    const board = globalThis.window?.__tbGameBoard; let game = null; try { game = board?.editingLevel?.() ? board.currentGame() : null; } catch (e) {}
    const level = this.store?.getLevel?.(); return level ? settingsOf(level, gameSettings(game)) : {};
  }
  // a play copy of the level in the editor. Testing one level of a game: the game's own values count, as they will for players
  _testLevel(from) { // travel passes level: null for the editor's own level, which a default argument would not catch
    const board = window.__tbGameBoard, level = structuredClone(from || this.store.getLevel());
    let game = null; try { game = board?.editingLevel?.() ? board.currentGame() : null; } catch (e) {}
    return settle(game ? giveGame(level, game) : level);
  }
  _editLook() { const t = performance.now(); if (!(t - this._elT < 200)) { this._elT = t; this._el = this._editSettings().look; } return this._el; } // asked for every frame
  _applyLook() {
    const r = this.renderer, con = this._look() === 'console', tm = con ? THREE.NeutralToneMapping : THREE.NoToneMapping;
    if (r.toneMapping !== tm) { r.toneMapping = tm; r.toneMappingExposure = 1; }
  }
  _pixelSize() {
    if (this._look() === 'console') return 0;
    return this.mode === 'play' ? pixelSize(this.renderer.domElement.height, this._pixel) : 0;
  }
  // the interface's own. In the main menu it does not wait for the level behind it, nor follow that level's look
  _uiPixelSize() { return !picture.menu ? this._pixelSize() : this._lookPref === 'console' ? 0 : pixelSize(this.renderer.domElement.height, this._pixel); }
  _pixelTarget() {
    if (!this._pxRT) {
      this._pxRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
      this._pxScene = new THREE.Scene(); this._pxCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this._pxQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: this._pxRT.texture, depthTest: false, depthWrite: false }));
      this._pxQuad.frustumCulled = false; this._pxScene.add(this._pxQuad);
    }
    return this._pxRT;
  }
  // no colours in a slowed world, except his own (gfx/greyWorld.js)
  _greyWorld(linear = false) {
    const k = this.mode === 'play' && !this.front ? greyFor(this.world) : 0; if (k > 0 || this._grey) (this._grey ||= new GreyWorld(this.renderer)).draw(this.scene, this.camera, k, k > 0 ? ownColours(this.world) : [], linear);
  }
  _renderPixel(size) {
    const r = this.renderer, cw = r.domElement.width, ch = r.domElement.height, W2 = Math.ceil(cw / size), H2 = Math.ceil(ch / size);
    const rt = this._pixelTarget(); if (rt.width !== W2 || rt.height !== H2) rt.setSize(W2, H2);
    // the target may be a few screen pixels bigger than the canvas: crop it on the enlarge so pixels stay square and whole
    const u = cw / (W2 * size), v = ch / (H2 * size), m = this._pxQuad.material.map;
    m.repeat.set(u, v); m.offset.set((1 - u) / 2, (1 - v) / 2);
    const aspect = this.camera.aspect; this.camera.aspect = W2 / H2; this.camera.updateProjectionMatrix();
    r.setRenderTarget(rt); r.render(this.scene, this.camera); this._greyWorld(true); r.setRenderTarget(null);
    this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
    r.render(this._pxScene, this._pxCam);
  }
  // 'edit' | 'play' | 'front'. Every way out of play comes through here, so nothing that belongs to the play screen is left over the editor or the menus (ui.css, .play-only)
  get mode() { return this._mode; }
  set mode(m) { this._mode = m; if (typeof document !== 'undefined' && document.body) document.body.dataset.play = m === 'play' ? 'on' : 'off'; }
  // a game front-end screen (title, files, map, level clear, credits) owns the keys and the mouse
  _inMenu() { return !!this.front || !!this.runner?.menuOpen; }
  // Work out a level's joined ground ahead of time, a shape at a time so that the page stays usable; enterPlay({ level }) then finds it done.
  // step(done, all) after each shape; when it returns true the rest is done with hardly a pause. ground: a file with finished shapes (gfx/groundFile.js); without it, or if it can't be read, all are worked out here.
  async prepareLevel(level, { step = () => false, ground } = {}) {
    if (ground) try { await loadGround(ground); } catch (e) { console.warn('[App] ground file', e); }
    if (!registry.isReady(level)) await registry.ensureFor(level);
    const def = (p) => registry.getDef(p.type), all = joinClusters(level.parts, def); let done = 0, hurry = false, t = performance.now();
    for (const c of all) { def(c.lead).buildMesh(c.lead, kit, c.blocks); hurry = step(++done, all.length) || hurry; if (!hurry || performance.now() - t > 200) { await new Promise((r) => setTimeout(r, 0)); t = performance.now(); } }
  }
  // Everything the level needs on the graphics card goes there now, not when it first comes into view: a walk to a new place then never
  // stutters. Slow (every texture and shape of the level at once), so for a moment when nobody is watching.
  async uploadLevel() {
    const r = this.renderer, seen = new Set(), was = []; if (!this.world) return;
    this.scene.traverseVisible((o) => { for (const m of [].concat(o.material || [])) for (const t of [...Object.values(m), ...Object.values(m.userData?.terrain || {}).map((u) => u?.value)]) if (t?.isTexture && !t.isRenderTargetTexture && t.image) seen.add(t); if (o.isMesh && o.frustumCulled) was.push(o); });
    let t = performance.now(); for (const x of seen) { try { r.initTexture(x); } catch (e) { /* drawn later as usual */ } if (performance.now() - t > 100) { await new Promise((q) => setTimeout(q, 0)); t = performance.now(); } }
    const cells = r.tbCells.on; r.tbCells.on = false; for (const o of was) o.frustumCulled = false;
    try { const px = this._pixelSize(); if (px) this._renderPixel(px); else r.render(this.scene, this.camera); } finally { r.tbCells.on = cells; for (const o of was) o.frustumCulled = true; }
  }
  enterPlay(opts) {
    if (this.mode === 'play') return;
    // HOOKS3 (0C lazy chunks): never build a World with stub defs
    const lvl0 = opts?.level || this._testLevel();
    if (!registry.isReady(lvl0) || !this.hud) {
      if (this._playWait) return; this._playWait = true;
      const ready = registry.isReady(lvl0) ? Promise.resolve() : registry.ensureFor(lvl0);
      waitPill(this.hud ? 'Loading parts\u2026' : 'Getting play mode ready\u2026', Promise.all([ready, this.loadPlay()])).catch((e) => console.error('[App] play chunk', e))
        .finally(() => { this._playWait = false; if (this.hud) this.enterPlay(opts); else { try { this.editor?.ui?.toast?.('Could not load play mode. Try again.', 'bad', 3000); } catch (e) {} } });
      return;
    }
    sfx.unlock();
    if (!opts?.travel) { this.trip = null; this.arrival = null; this._returnFront = opts?.toFront || null; if (this.runner) { try { this.runner.dispose(); } catch (e) {} this.runner = null; } } // a normal Play from the editor ends any Attic trip / game; W5a-FRONT: opts.toFront = the front-end screen to come back to
    this.editor?.deactivate(); this.mode = 'play'; this.resize();
    this._startWorld(opts);
    this.lock();
  }
  _startWorld(opts) {
    this.ghostCapture = null;
    this.canRecordGhost = !!this.editor && !opts?.level && !opts?.travel && !this._returnFront && !this.runner;
    // opts.level: play this level instead of the editor's (game levels never replace what you are editing)
    const board=window.__tbGameBoard,own=!opts?.level||(opts.areaSave&&!this.runner); // the editor's level, also in its other areas
    const playLevel=own?this._testLevel(opts?.level):settle(structuredClone(opts.level));
    this.env.setLevelSky(playLevel.settings,!!opts?.level);
    try { if (!registry.isReady(playLevel)) console.warn('[App] world built before its chunks loaded'); } catch (e) {} // 0C diagnostics
    this._playLook=playLevel.settings.look; LAD_STYLE.DETAIL = this._look() === 'console' ? 2 : 1; this.resize(); // the look of the level being played
    if(own&&board?.editingLevel?.()&&board.currentGame()?.options?.threads){
      playLevel.ext??={};playLevel.ext.threadPreview={...structuredClone(board.currentGame().options.threads),testLevel:board.editingLevel()};
    }
    this.world = new PLAY.World(playLevel, { scene: this.scene, renderer: this.renderer, camera: this.camera, dom: this.renderer.domElement, registry, kit, sfx, particles: this.particles, hud: this.hud, env: this.env, onExit: () => this.leavePlay(), save: this.runner?.save || opts?.areaSave || undefined, gameInfo: this.runner && !this.runner.disposed ? this.runner.gameInfo() : undefined });
    showMakerPins(this.world,this.makerPinsAllowed() && readSettings().display.makerPins);
    this.hud.attach(this.world.ctx, { onRestart: () => this.restartPlay(), onExit: () => this.leavePlay(), onPause: () => this.pauseGame(), noWinCard: !!(this.runner && !this.runner.disposed) });
    if (opts?.spawnAt) {
      const p = this.world.ctx.player;
      p.teleport(opts.spawnAt); if (opts.spawnYaw != null) p.yaw = opts.spawnYaw;
      this.world.ctx.game.setCheckpoint?.(opts.spawnAt.clone(), p.yaw);
      this.world.ctx.camera?.snapBehind?.();
    }
    this._afterStart();
    this._warm('Getting the level ready\u2026');
    if (this.runner && !this.runner.disposed) {
      try { this.runner.attachWorld(this.world); } catch (e) { console.error('[game] attach', e); }
      // p2_tabpick: hud.attach ran before attachWorld set ctx.gameInfo, so its "Backspace: back" hint showed in a built game, where Backspace does nothing
      try { this.hud.tabhint?.classList.add('tb-hidden'); } catch (e) {}
    }
  }
  // W7-01: re-give a Level Link loadout, and while on an Attic trip relabel the way out
  _afterStart() {
    const ctx = this.world?.ctx; if (!ctx) return;
    if (this.arrival?.carry) { try { PLAY.restoreCarry(ctx, this.arrival.carry); } catch (e) { console.error('[hub carry]', e); } }
    try { PLAY.hubUI().trip(this.trip ? '\u2190 Backspace / pause menu: back to the Attic' : null); } catch (e) {}
    try { const lab = this.runner && !this.runner.disposed ? ((t) => t[0].toLowerCase() + t.slice(1))(this.runner.exitLabel()) : this.trip ? 'back to the Attic' : this._returnFront ? 'back to the menu' : null; this.hud.setExitLabel?.(lab); } catch (e) {}
    try { orderWorldDepth(this.world); } catch (e) {} // fx_overlap: no-op when the static batcher already ordered this world
    // exact level bounds for shadows / fog / far plane (V2-11): the play root only, never editor helpers
    try { const root = this.world?.root; if (root && this.env?.fitLevel) { root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(root); if(this.world._batch?.bounds)b.union(this.world._batch.bounds); this.env.fitLevel(b.isEmpty() ? null : b); } } catch (e) {}
    if (this.trip) {
      try {
        ctx.events?.on?.('win', () => setTimeout(() => {
          const b = this.uiRoot?.querySelector?.('.hud-win .hud-winbtns .tb-act.primary');
          if (b && this.trip) b.innerHTML = b.innerHTML.replace(/Back to editor/, 'Back to the Attic');
        }, 0));
      } catch (e) {}
    }
  }
  // Leave play from the HUD / pause menu / Backspace: back to the Attic when this level was entered from one, else to the editor.
  leavePlay() {
    if (this.mode === 'play' && this.runner && !this.runner.disposed && !this._travelling) { if (this.front || this.runner.menuOpen) return; this.pause.hide(); this.runner.leaveLevel(); return; }
    if (this.mode === 'play' && this.trip && !this._travelling) { this.pause.hide(); this.lock(); this.returnToHub(); return; }
    this.exitPlay();
  }
  returnToHub() {
    const t = this.trip; if (!t?.hubLevel) { this.trip = null; this.exitPlay(); return false; }
    this.trip = null;
    const at = Array.isArray(t.spawn) ? new THREE.Vector3(t.spawn[0], t.spawn[1] + 0.05, t.spawn[2]) : null;
    // a Level Link trip brings home what you carry now; a portal trip gives back what you had when you left
    let carry = t.carry; if (this.arrival?.carry && this.world?.ctx) { try { carry = PLAY.snapshotCarry(this.world.ctx); } catch (e) {} }
    return this.travel(t.hubLevel, { carry, spawnAt: at, spawnYaw: t.yaw, title: 'The Attic', sub: 'Welcome back!', color: 0xd9503f, home: true });
  }
  // W7-01 Level travel (hub portals, link doors): swap the level behind a curtain without leaving play mode or pointer lock.
  // v3: o.game (GameRunner) plays the level without putting it into the editor.
  // o: {carry (snapshotCarry json), trip ({hubLevel, spawn, yaw, carry, label}: starts an Attic trip unless one is running),
  //     spawnAt (Vector3), spawnYaw, title, sub, color}. The new level replaces the editor's level (Ctrl+Z in the editor undoes).
  travel(level, o = {}) {
    if (this._travelling) return false;
    const v = LevelStore.validate(structuredClone(level));
    if (o.areaSave && !this.runner) v.level = this._testLevel(v.level); // another area of the level being tested
    if (!v.level.parts.length) { try { this.world?.ctx?.game?.toast?.('That level is empty'); } catch (e) {} return false; }
    // HOOKS3 (0C lazy chunks): hub portals / link doors / game levels into a lazy franchise wait for its chunk
    if (!registry.isReady(v.level) || !this.hud) { if (this._travelWait) return false; this._travelWait = true; waitPill('Loading\u2026', Promise.all([registry.ensureFor(v.level), this.loadPlay()])).catch((e) => console.error('[travel]', e)).finally(() => { this._travelWait = false; if (this.hud) this.travel(level, o); }); return true; }
    if (o.trip && !this.trip) this.trip = o.trip;
    this._travelling = true;
    const cur = PLAY.curtain();
    const swap = () => {
      try {
        this.arrival = o.carry ? { carry: o.carry } : null;
        try { PLAY.hubUI().prompt(null); } catch (e) {}
        if (this.mode === 'play') { this.pause.hide(); this.hud.detach(); this.world?.dispose(); this.world = null; this.particles.clear(); closeAllModals('play'); }
        this._clearFront();
        if (!o.game&&!o.areaSave) { if (this.editor) this.editor.replaceLevel(v.level, o.home ? 'Back to the Attic' : 'Travel to ' + (v.level.name || 'level')); else this.store.load(v.level); }
        const opts = { travel: true, spawnAt: o.spawnAt || null, spawnYaw: o.spawnYaw, level: o.game||o.areaSave ? v.level : null,areaSave:o.areaSave };
        try { this.env.setLevelSky(v.level.settings); } catch (e) {} // before the level starts: its first rules may change the sky
        if (this.mode === 'play') { this._startWorld(opts); this.lock(); } else this.enterPlay(opts);
        const got = o.carry ? PLAY.carrySummary(o.carry) : '';
        if (got && !o.home) { try { this.world?.ctx?.game?.toast?.('Brought along: ' + got); } catch (e) {} }
      } catch (e) { console.error('[travel]', e); }
      if(!o.flight){this._travelling = false; cur.reveal();}
    };
    if(o.flight&&this.world&&this.mode==='play'){
      this._sling=new SlingFlight(this,o.flight,swap);return true;
    }
    o.flight=null;
    cur.cover({ title: o.title || v.level.name, sub: o.sub || '', color: o.color, carry: o.carry && !o.home ? PLAY.carrySummary(o.carry) : '', fast: this.mode !== 'play' }).then(swap, swap);
    return true;
  }
  // v3: play a whole GameProject (src/game/GameRunner.js drives title -> file select -> levels via travel()). Returns the runner.
  // Returns null (and starts the game once it lands) while assets/play.js is still loading.
  playGame(game, opts = {}) {
    if (!this.hud) { if (!this._gameWait) { this._gameWait = true; waitPill('Getting play mode ready\u2026', this.loadPlay()).catch((e) => console.error('[game] play chunk', e)).finally(() => { this._gameWait = false; if (this.hud) this.playGame(game, opts); }); } return null; }
    try { this.runner?.dispose(); } catch (e) {}
    // W5a-FRONT: opts.toFront ('games' | screen id): leaving the game returns to that front-end screen instead of the editor
    const onExit = () => { try { this.runner?.dispose(); } catch (e) {} this.runner = null; opts.onExit?.(); if (opts.toFront) this.showFront(opts.toFront); else this.exitPlay(); };
    this.runner = new PLAY.GameRunner(this, game, { ...opts, onExit });
    try { this.runner.boot(); } catch (e) { console.error('[game]', e); }
    return this.runner;
  }
  // v3 game front end: show `level` (JSON, or null for none) behind the title / file select / map screens. Builds a World without HUD
  // and never simulates it: the camera circles the level's start. Enters play mode (editor hidden) if needed.
  showBackdrop(level) {
    try { PLAY.hubUI().hide(); } catch (e) {}
    if (this.mode === 'play') { this.pause.hide(); this.hud.detach(); this.world?.dispose(); this.world = null; this._clearFront(); this.particles.clear(); closeAllModals('play'); }
    else { sfx.unlock?.(); this.editor?.deactivate(); this.mode = 'play'; this.resize(); this.trip = null; this.arrival = null; }
    // the backdrop World lives in front.world, never in this.world: play-time pollers (stickers, HUD, hub prompts) must not see it
    this.front = { t: 0, center: new THREE.Vector3(), r: 16, h: 7, level: null, world: null };
    if (!level) { try { this.env.setLevelSky({ sky: 'day' }); } catch (e) {} return; }
    const v = LevelStore.validate(structuredClone(level)); giveGame(v.level, this.runner?.game); settle(v.level); this.front.level = v.level; this._playLook = v.level.settings.look;
    const build = () => {
      const f = this.front; if (!f || f.level !== v.level || f.world) return;
      try {
        const world = (f.world = new PLAY.World(structuredClone(v.level), { scene: this.scene, renderer: this.renderer, camera: this.camera, dom: this.renderer.domElement, registry, kit, sfx, particles: this.particles, hud: null, env: this.env, onExit: () => {}, save: this.runner?.save || undefined }));
        if (world.input) world.input.enabled = false;
        // Door labels depend on a live save. On the rotating menu backdrop
        // they would show placeholder text and obscure the start button.
        for (const e of world.entities) e.object3D?.traverse(o => {
          if (o.isSprite && o.name === 'plaque') o.visible = false;
        });
        const sp = world.spawnPoint?.pos || world.ctx?.player?.pos; if (sp) this.front.center.copy(sp);
        // frame the level: radius from the parts' spread around the start (clamped), height a third of it
        let far = 0; for (const p of v.level.parts) { const d = Math.hypot((p.pos[0] || 0) - this.front.center.x, (p.pos[2] || 0) - this.front.center.z); if (d < 80) far = Math.max(far, d); }
        this.front.r = Math.max(9, Math.min(30, far * 0.55 + 6)); this.front.h = this.front.r * 0.42;
        this.front.t = (world.ctx?.player?.yaw || 0) + Math.PI;
        this.env.setLevelSky(v.level.settings);
        this._warm();
      } catch (e) { console.error('[game backdrop]', e); f.world = null; }
    };
    if (registry.isReady(v.level)) build(); else registry.ensureFor(v.level).then(build, () => {});
  }
  _clearFront() { const w = this.front?.world; if (w) { try { w.dispose(); } catch (e) { console.error(e); } } this.front = null; }
  _frontFrame(dt) {
    const f = this.front;
    if (f.replay && f.world) { f.replay(f.world,dt); return; }
    f.t += dt * 0.07;
    const c = f.center; const bob = Math.sin(f.t * 2.3) * 0.6;
    this.camera.position.set(c.x + Math.sin(f.t) * f.r, c.y + f.h + bob, c.z + Math.cos(f.t) * f.r);
    this.camera.lookAt(c.x, c.y + 1.4, c.z);
    // keep pickups and the hero alive-looking without simulating anything
    const w = f.world; if (w) for (const e of w.entities) { const n = e.spinNode; if (n && !e.collected) n.rotation.y += dt * (e.spinRate || 2); }
  }
  // the pause card is a pointer modal: a captured mouse stays captured under it and draws its own cursor (cursor.js); after Esc it is free, and closing the card takes it back (or a click-to-resume chip)
  makerPinsAllowed() {
    return !this.runner || this.runner.disposed || this.runner.game?.options?.allowMakerPins === true;
  }
  pauseGame() { if (this.mode !== 'play' || this.world?.finished || this.pause.visible) return; this.pause.show(); }
  restartPlay() {
    if (!this.world || this.front || this.runner?.phase === 'out') return; // out of tries: the game is already leaving
    this.ghostCapture = null; this.world.restart(); try { PLAY.applyLevelStart(this.world.ctx); } catch (e) {}
    if (this.arrival?.carry) { try { PLAY.restoreCarry(this.world.ctx, this.arrival.carry); } catch (e) { console.error(e); } }
    if (this.runner && !this.runner.disposed) { try { this.runner.attachWorld(this.world); } catch (e) { console.error('[game] attach', e); } }
    // Closing the pause modal already queues a lock restoration. A second
    // request can generate an unlock event that immediately reopens Pause.
    const paused = this.pause.visible;
    this.pause.hide();
    if (!paused) this.lock();
  }
  // grab the pointer for play (gated by the modal stack: never under an open panel; no-op for two-hands players)
  lock() { if (this.mode !== 'play' || uiAnyOpen()) return; try { if (getBindings().scheme === 'th') return; } catch (e) {} requestLock(); }
  resume() { this.pause.hide(); } // closing the last modal re-grabs the pointer (uiStack)
  exitPlay() {
    this._sling?.finish();
    this._pauseFrame=null;
    if (this.mode !== 'play') return;
    // W5a-FRONT: a level started from the front end (enterPlay {toFront}) goes back there, not to the editor
    if (this._returnFront && !this.front && !this.runner) { const s = this._returnFront; this._returnFront = null; this.showFront(s); return; }
    this._clearFront();
    this.trip = null; this.arrival = null; try { PLAY.hubUI().hide(); this.hud.setExitLabel?.(null); } catch (e) {}
    try { this.env?.fitLevel?.(null); } catch (e) {}
    this.pause.hide(); this.hud.detach(); this.world?.dispose(); this.world = null; this.particles.clear();
    this.mode = 'edit'; this.resize(); closeAllModals('play'); // nothing from play outlives it (stale panels would block the next world's input)
    try { document.exitPointerLock?.(); } catch (e) {}
    if (this.editor) { this.editor.activate(); this._warm(); } else this.loadEditor(); // play patches some materials the editor shares, so they need new shaders
    const capture = this.ghostCapture;
    this.ghostCapture = null;
    if (this.canRecordGhost && capture) capture.save(this.editor);
    try { this.env.setLevelSky(this._editSettings()); } catch (e) {}
  }
  // ------------------------------------------------------------------ W5a-FRONT: front end, settings, quality
  // attachFront(front): main.js hands over the Front it painted before the App existed (mode 'front': the editor stays hidden)
  attachFront(front) { this.frontEnd = front; if (front?.visible && this.mode === 'edit') { this.editor?.deactivate?.(); this.mode = 'front'; } try { front.attach(this); } catch (e) { console.error('[front] attach', e); } }
  // Promise<Front>: loads the front chunk (assets/front.js) when it is not in yet (share links, ?notitle and headless runs skip it at boot)
  loadFront() {
    if (this.frontEnd) return Promise.resolve(this.frontEnd);
    return (this._frontP ||= import('./front/Front.js').then((m) => { if (!this.frontEnd) { const f = m.createFront(); this.frontEnd = f; f.attach(this); } return this.frontEnd; }, (e) => { this._frontP = null; throw e; }));
  }
  // leave whatever runs (game, level, editor) and show the front end on `screen` ('title' | 'menu' | 'games' | 'make' | 'settings' | ...)
  showFront(screen = 'menu', o = {}) {
    if (!this.frontEnd) { waitPill('Loading\u2026', this.loadFront()).then(() => this.showFront(screen, o), (e) => console.error('[front]', e)); return; }
    if (this.runner) { try { this.runner.dispose(); } catch (e) {} this.runner = null; }
    if (this.mode === 'play') {
      try { PLAY.hubUI().hide(); this.hud.setExitLabel?.(null); } catch (e) {}
      this.pause?.hide(); this.hud?.detach(); this.world?.dispose(); this.world = null; this._clearFront(); this.particles.clear(); closeAllModals('play');
      this.trip = null; this.arrival = null; try { this.env?.fitLevel?.(null); } catch (e) {}
    } else if (this.mode === 'edit') { this.editor?.deactivate(); }
    try { document.exitPointerLock?.(); } catch (e) {}
    this.mode = 'front';
    this.frontEnd.show(screen, o);
  }
  // to: 'edit' (default: the editor) | 'none' (the caller starts a game / level itself right after)
  hideFront(to = 'edit') {
    this.frontEnd?.hide();
    if (to !== 'edit') return;
    if (this.mode === 'play') { this.exitPlay(); return; }
    this.mode = 'edit'; this.resize(); this._clearFront();
    if (this.editor) this.editor.activate(); else this.loadEditor();
    try { this.env.setLevelSky(this._editSettings()); } catch (e) {}
  }
  // the front end's live diorama: a level behind the menus (needs play.js; the CSS diorama shows until it is in). null = none
  frontBackdrop(level) {
    const want = (this._frontBg = level || null);
    const go = () => { if (this._frontBg !== want || !this.frontEnd?.visible || this.runner) return; if (this.mode !== 'front' && !(this.mode === 'play' && this.front)) return; this.showBackdrop(want); };
    if (this.hud) go(); else this.loadPlay().then(go, () => {});
  }
  frontBackdropLive() { return !!this.front?.world && !this.warmup.busy; }
  // Settings (pause card, front end): open the unified Settings screen over whatever runs; onClose when it closes
  openSettings(o = {}) { return this.loadFront().then((f) => f.openOverlay('settings', o)); }
  settings() { return readSettings(); }
  setSettings(patch) { const s = writeSettings(patch); this.applySettings(s); return s; }
  // renderer quality: shadows 'high' | 'low' | 'off', scale 0.5..1 (pixel ratio factor), fov 50..75 (camera.v1, read by the play camera)
  _bigCasters() {
    if (this.mode === 'play') return bigCasters((this.world?.entities || []).filter((e) => e.part && e.def && e.pos));
    return this.front?.level || !this.editor ? [] : bigCasters((this.store.level?.parts || []).map((part) => ({ part, def: this.editor.registry.getDef(part.type), pos: part.pos })));
  }
  setQuality(q = {}) {
    const r = this.renderer;
    if (q.scale != null) { const k = Math.max(0.5, Math.min(1, +q.scale || 1)); this._renderScale = k; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * k); this.resize(); }
    if (q.shadows) {
      const on = q.shadows !== 'off', type = q.shadows === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      if (r.shadowMap.enabled !== on || r.shadowMap.type !== type) {
        r.shadowMap.enabled = on; r.shadowMap.type = type; r.shadowMap.needsUpdate = true;
        this.scene.traverse((o) => { const m = o.material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; });
      }
    }
    if (q.fov != null) { try { const k = 'toybox.camera.v1'; const c = JSON.parse(localStorage.getItem(k) || '{}') || {}; c.fov = Math.max(50, Math.min(75, +q.fov || 60)); c.v = 1; localStorage.setItem(k, JSON.stringify(c)); } catch (e) {} }
  }
  applySettings(s, o = {}) {
    this._pauseFrame=null;
    const d = s.display || {}, g = s.game || {};
    showMakerPins(this.world,this.makerPinsAllowed() && d.makerPins);
    this.showStats=!!d.frameMeter;this.bodyGuide=!!d.bodyGuide;
    const pre = qualityPreset(d.quality);
    this._pixel = d.pixel in PIXEL_LINES ? d.pixel : 'fine';
    this._lookPref = d.look === 'handheld' || d.look === 'console' ? d.look : 'game';
    if (registry.setShowLegacy?.(!!d.legacyLibrary)) { const ui = this.editor?.ui; try { ui?.renderChips?.(); ui?.renderGrid?.(); } catch (e) {} }
    this.setQuality({ shadows: pre ? pre.shadows : d.shadows, scale: pre ? pre.scale : d.scale }); this.resize();
    try {
      const de = document.documentElement, ds = de.dataset;
      if (!document.getElementById('tb-settings-css')) { const st = document.createElement('style'); st.id = 'tb-settings-css'; st.textContent = REDUCE_CSS; document.head.append(st); }
      const hud = Math.max(0.7, Math.min(1.4, +d.hud || 1));
      if (Math.abs(hud - 1) > 0.001) { ds.tbHudScale = String(hud); de.style.setProperty('--tb-hud-scale', String(hud)); } else { delete ds.tbHudScale; de.style.removeProperty('--tb-hud-scale'); }
      if (d.reduceMotion) ds.tbReduceMotion = ''; else delete ds.tbReduceMotion;
      ds.tbMoveTips = g.moveTips || 'level';
      if (g.speedrun) ds.tbSpeedrun = ''; else delete ds.tbSpeedrun;
    } catch (e) {}
  }
  // I11 "Open this level in the editor" (pause card): a built-in game makes a one-level copy first (read-only originals); a maker's
  // game opens on the Game Board with that level in the editor; a plain level goes back to the editor. Returns false if nothing to do.
  editCurrentLevel({ showNotes = false } = {}) {
    const r = this.runner;
    if (!r || r.disposed) { if (this.mode === 'play' && !this.front) { this.leavePlay(); return true; } return false; }
    const g = r.game, lid = r.cur?.levelId || null;
    let target = g;
    if (isBuiltin(g)) {
      try { target = makeEditCopy(g, { scope: lid ? 'level' : 'game', id: lid }); } catch (e) { console.error('[edit copy]', e); return false; }
      // A starter taken out of a campaign cannot require stars from the omitted levels.
      if (showNotes && lid) target.unlocks = [];
      if (!saveGame(target)) { try { this.world?.ctx?.game?.toast?.('Browser storage is full: the copy could not be saved'); } catch (e) {} return false; }
    }
    try { r.opts.onExit = () => {}; r.exit(); } catch (e) {}
    try { r.dispose(); } catch (e) {} this.runner = null;
    this.frontEnd?.hide();
    if (this.mode === 'play') this.exitPlay(); else this.hideFront('edit');
    const levelId = lid && target.levels?.[lid] ? lid : null;
    Promise.resolve(this.editor || this.loadEditor()).then(() => setTimeout(() => {
      const GB = (() => { try { return window.__tbGameBoard || null; } catch (e) { return null; } })();
      try { if (GB?.openGame?.(target.id)) { if (levelId && GB.editLevel) {
        if (GB.editLevel(levelId) && showNotes) this.editor?.ui?.openPanel?.('notes');
      } else GB.openGameBoard?.(this.editor); } } catch (e) { console.error('[edit copy] board', e); }
      try { this.editor?.ui?.toast?.(target !== g ? `Made “${target.title}”: your own copy to change` : `Editing “${g.title}”`, 'good', 3200); } catch (e) {}
    }, 60)).catch((e) => console.error('[edit copy]', e));
    return true;
  }
  // Before a new scene is first drawn: let the browser build its shaders in the background (gfx/shaderWarmup.js). Until then the
  // last picture stays up and the level does not start; `text` shows in the small loading pill.
  _warm(text) {
    const done = this.warmup.start();
    if (text) waitPill(text, done);
  }
  _warming() {
    if (!this.warmup.busy) return false;
    if (!this.warmup.compiled) {
      this.env.setRoom(room(this.mode === 'play' ? this.world?.level : this.front?.level || this.store.getLevel()));
      this._applyLook();
      const px = this._pixelSize();
      this.warmup.compile(this.scene, this.camera, px ? this._pixelTarget() : null, this.mode === 'play');
    }
    return this.warmup.poll();
  }
  frame() {
    tickCursor();
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    if (!this._sceneHold && this._warming()) return;
    // W5: the pause menu really pauses (the world used to keep running behind it)
    if (this.mode === 'play' && this.front) this._frontFrame(dt);
    else if (this.mode === 'play' && this.world) { if (!pausesSim() && !this._travelling) { this.world.update(dt); this.ghostCapture?.sample(); this.hud.update(dt); try { this.runner?.tick(dt); } catch (e) {} } }
    else if (this.mode !== 'front') this.editor?.update(dt);
    // The pause card and its child panels animate in the DOM. Keep the
    // presented frame until the scene changes. Photo mode still draws live.
    const frozen=this.mode==='play' && !this.front && this.world && this.pause?.visible &&
      !this.pause.photo?.active && !this._sceneHold && !this._travelling;
    if(this.showStats||this.bodyGuide||this._stats||this.world?._bodyLines)guides(this,this.mode==='play'&&!this.front&&!!this.world&&!frozen&&!this._travelling&&!this._sceneHold&&!document.hidden);
    if(frozen && this._pauseFrame===this.world && this._pauseUntil>performance.now())return;
    this._pauseFrame=frozen?this.world:null;
    if(frozen)this._pauseUntil=performance.now()+1500;
    const pace=this.mode==='play' && !this.front && this.world?.pace || 1; // the world's own speed (the Zoom Boots slow it)
    this.particles.update(frozen?0:dt*Math.max(pace,.35)); // his own puffs hang in the air for a moment, not for ten seconds
    this.env.setRoom(room(this.mode==='play'?this.world?.level:this.front?.level||this.store.getLevel()));
    if ((this._bigT = (this._bigT || 0) - dt) <= 0) { this._bigT = 0.25; this.env.setBigCasters?.(this._bigCasters()); }
    this.env.update(frozen?0:dt, this.mode === 'play' && this.world?.ctx?.player ? this.world.ctx.player.pos : (this.front?.level && this.front.center) || this.editor?.focus || new THREE.Vector3(), pace);
    if(this.env.interior){this.scene.background?.set?.(this.env.interior);this.scene.fog?.color?.set?.(this.env.interior)}
    if (this._sceneHold) { if (this._sceneHold === 1) { this._sceneHold = 2; setTimeout(() => { this._sceneHold = 0; }, 60); } return; }
    if(holdStudioBackdrop(this))return;
    // The foreground is a live DOM canvas. Keep the 3D backdrop from
    // the first frame, while the simulation and input keep running.
    const seat=this.mode==='play' && !this.front && this.world?.player?.mounted;
    const cabinet=seat?.arcadeOverlay && seat.playing && !frozen && !this.pause?.photo?.active ? seat : null;
    seat?.presentArcade?.();
    if(cabinet && this._cabinetFrame===cabinet && this._cabinetWidth===this.renderer.domElement.width &&
      this._cabinetHeight===this.renderer.domElement.height && !this.renderer.getContext().isContextLost())return;
    this._cabinetFrame=cabinet;
    this._cabinetWidth=this.renderer.domElement.width;
    this._cabinetHeight=this.renderer.domElement.height;
    if(this._sling){
      try{this._sling.frame(dt);return}
      catch(err){console.error('[sling]',err);this._sling?.finish()}
    }
    this._applyLook(); const px = this._pixelSize(); this.env.setDotScale?.(px ? 1 / px : 1);
    if (px) this._renderPixel(px); else { this.renderer.render(this.scene, this.camera); this._greyWorld(); }
  }
}
