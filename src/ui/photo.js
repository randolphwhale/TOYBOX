// W3-17 Photo mode (opened from the pause overlay). new PhotoMode(uiRoot); open(app, {onClose}); close(); get active
// While open: the world is frozen (World._update is shadowed on the instance and restored on close), the HUD is
// hidden, and a free camera flies around: WASD move, Q/E down/up, Shift fast, drag to look, wheel = zoom (FOV).
// Panel: FOV, tilt (roll), filters, vignette, letterbox, thirds grid. Snap renders one frame, applies the filter on a 2D
// canvas and shows the picture in an in-page preview with "Copy image" / "Copy data URL" (downloads are blocked in the host).
import * as THREE from 'three';
import { icon } from '../editor/icons.js';
import { h, kbdHtml } from '../editor/dom.js';
import { sfx } from '../audio/Sfx.js';
import { openModal } from '../input/uiStack.js';
import { padKeys } from '../input/padKeys.js';
import { getFamily, setFamily } from '../input/glyphs.js';
import { photoLimits, photoMove } from '../play/camera/limits.js';

export const PHOTO_FILTERS = [
  { id: 'none', label: 'Natural', css: 'none' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.45) contrast(1.08)' },
  { id: 'warm', label: 'Golden', css: 'sepia(0.28) saturate(1.3) hue-rotate(-8deg) brightness(1.04)' },
  { id: 'cool', label: 'Frosty', css: 'saturate(0.9) hue-rotate(14deg) brightness(1.05) contrast(1.05)' },
  { id: 'dream', label: 'Dreamy', css: 'saturate(1.2) brightness(1.12) contrast(0.9) hue-rotate(-12deg)' },
  { id: 'retro', label: 'Retro', css: 'sepia(0.5) saturate(1.4) contrast(1.1) hue-rotate(-18deg)' },
  { id: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.12)' },
  { id: 'noir', label: 'Noir', css: 'grayscale(1) contrast(1.6) brightness(0.9)' },
  { id: 'sepia', label: 'Old photo', css: 'sepia(0.9) contrast(1.05) brightness(0.98)' },
];
const CSS = `
.tb-photo { position: absolute; inset: 0; z-index: 40; font-family: var(--font, system-ui); pointer-events: auto; cursor: grab; user-select: none; }
.tb-photo.looking { cursor: grabbing; }
.tb-photo-vig { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.55) 100%); opacity: 0; transition: opacity .2s; }
.tb-photo-vig.on { opacity: 1; }
.tb-photo-bars::before, .tb-photo-bars::after { content: ''; position: absolute; left: 0; right: 0; height: 0; background: #000; transition: height .25s cubic-bezier(.3,1.3,.5,1); pointer-events: none; }
.tb-photo-bars::before { top: 0; } .tb-photo-bars::after { bottom: 0; }
.tb-photo-bars.on::before, .tb-photo-bars.on::after { height: 11%; }
.tb-photo-grid { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .2s;
  background: linear-gradient(90deg, transparent calc(33.3% - 1px), rgba(255,255,255,.5) 33.3%, transparent calc(33.3% + 1px), transparent calc(66.6% - 1px), rgba(255,255,255,.5) 66.6%, transparent calc(66.6% + 1px)),
              linear-gradient(180deg, transparent calc(33.3% - 1px), rgba(255,255,255,.5) 33.3%, transparent calc(33.3% + 1px), transparent calc(66.6% - 1px), rgba(255,255,255,.5) 66.6%, transparent calc(66.6% + 1px)); }
.tb-photo-grid.on { opacity: 1; }
.tb-photo-flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; }
.tb-photo-panel { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); width: min(760px, calc(100vw - 24px)); background: rgba(255,255,255,.96); color: var(--ink, #2a3252);
  border-radius: 22px; padding: 10px 14px 12px; box-shadow: 0 6px 0 rgba(0,0,0,.12), 0 20px 60px rgba(0,0,0,.35); cursor: default; transition: transform .25s cubic-bezier(.3,1.3,.5,1), opacity .2s; animation: tbPhotoUp .35s cubic-bezier(.3,1.4,.5,1); }
.tb-photo.hide-ui .tb-photo-panel, .tb-photo.hide-ui .tb-photo-top { opacity: 0; pointer-events: none; transform: translateX(-50%) translateY(30px); }
.tb-photo.hide-ui .tb-photo-top { transform: translateY(-30px); }
@keyframes tbPhotoUp { from { transform: translateX(-50%) translateY(40px); opacity: 0; } }
.tb-photo-top { position: absolute; left: 14px; right: 14px; top: 12px; display: flex; align-items: center; gap: 8px; pointer-events: none; transition: transform .25s, opacity .2s; }
.tb-photo-top > * { pointer-events: auto; }
.tb-photo-badge { display: flex; align-items: center; gap: 6px; background: rgba(20,24,48,.72); color: #fff; padding: 7px 12px; border-radius: 14px; font: 900 15px var(--font, system-ui); }
.tb-photo-help { color: rgba(255,255,255,.92); background: rgba(20,24,48,.55); padding: 7px 12px; border-radius: 14px; font: 700 12px var(--font, system-ui); display: flex; gap: 10px; flex-wrap: wrap; }
.tb-photo-help kbd { background: rgba(255,255,255,.2); color: #fff; border-radius: 5px; padding: 0 5px; font: 800 11px var(--font, system-ui); border: 0; box-shadow: none; }
.tb-photo-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.tb-photo-row + .tb-photo-row { margin-top: 8px; }
.tb-photo-sl { display: flex; align-items: center; gap: 8px; font: 800 12px var(--font, system-ui); color: var(--ink2, #5a6385); flex: 1 1 180px; }
.tb-photo-sl input { flex: 1; accent-color: #9b6bff; }
.tb-photo-sl b { min-width: 38px; text-align: right; color: var(--ink, #2a3252); }
.tb-photo-filters { display: flex; gap: 5px; overflow-x: auto; flex: 1 1 100%; padding: 2px 1px 4px; scrollbar-width: thin; }
.tb-photo-filters button { flex: none; border: 0; border-radius: 12px; padding: 4px 4px 5px; background: #f1f3fa; cursor: pointer; font: 800 11px var(--font, system-ui); color: var(--ink2, #5a6385); display: flex; flex-direction: column; align-items: center; gap: 3px; transition: transform .12s, box-shadow .12s; }
.tb-photo-filters button i { width: 54px; height: 32px; border-radius: 8px; background: linear-gradient(160deg,#5ab8ff 0%,#a8e0ff 45%,#6cd24a 46%,#3fae35 100%); display: block; }
.tb-photo-filters button:hover { transform: translateY(-2px); }
.tb-photo-filters button.on { box-shadow: 0 0 0 3px #9b6bff inset; color: #6b3fd0; background: #f1eaff; }
.tb-photo-tog { border: 0; border-radius: 12px; padding: 7px 10px; background: #f1f3fa; color: var(--ink2, #5a6385); font: 800 12px var(--font, system-ui); cursor: pointer; display: flex; align-items: center; gap: 5px; }
.tb-photo-tog.on { background: #2a3252; color: #fff; }
.tb-photo-snap { margin-left: auto; border: 0; height: 46px; padding: 0 20px 0 14px; border-radius: 16px; background: linear-gradient(180deg,#b48bff,#8a5cf6); color: #fff; font: 900 17px var(--font, system-ui); display: flex; align-items: center; gap: 8px; cursor: pointer; box-shadow: 0 4px 0 #6b3fd0; transition: transform .08s; }
.tb-photo-snap:active { transform: translateY(3px); box-shadow: 0 1px 0 #6b3fd0; }
.tb-photo-back { border: 0; height: 46px; padding: 0 14px; border-radius: 16px; background: #f1f3fa; color: var(--ink, #2a3252); font: 900 14px var(--font, system-ui); display: flex; align-items: center; gap: 6px; cursor: pointer; }
.tb-photo-prev { position: absolute; inset: 0; z-index: 2; display: grid; place-items: center; background: rgba(20,24,48,.6); backdrop-filter: blur(3px); cursor: default; animation: tbFade .2s; }
.tb-photo-card { background: #fff; border-radius: 24px; padding: 14px; width: min(720px, calc(100vw - 30px)); max-height: calc(100vh - 30px); display: flex; flex-direction: column; gap: 10px; box-shadow: 0 30px 80px rgba(0,0,0,.4); animation: tbPop .3s cubic-bezier(.3,1.5,.5,1); }
.tb-photo-card img.big { width: 100%; max-height: calc(100vh - 250px); object-fit: contain; border-radius: 14px; background: #000; transform: rotate(-1deg); box-shadow: 0 0 0 6px #fff, 0 6px 18px rgba(0,0,0,.25); margin: 6px 0; }
.tb-photo-card h3 { margin: 0; font: 900 20px var(--font, system-ui); color: var(--ink, #2a3252); display: flex; align-items: center; gap: 8px; }
.tb-photo-card p { margin: 0; font: 700 12.5px var(--font, system-ui); color: var(--ink2, #5a6385); }
.tb-photo-acts { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.tb-photo-strip { display: flex; gap: 6px; overflow-x: auto; }
.tb-photo-strip img { height: 44px; border-radius: 6px; cursor: pointer; opacity: .75; } .tb-photo-strip img:hover, .tb-photo-strip img.on { opacity: 1; box-shadow: 0 0 0 2px #9b6bff; }
.tb-photo-url { width: 100%; height: 54px; resize: none; font: 11px monospace; border: 2px solid #e3e7f3; border-radius: 10px; padding: 6px; color: #5a6385; }
body.tb-photo-on .hud, body.tb-photo-on .hud-toasts { visibility: hidden !important; }
@media (max-height: 640px) { .tb-photo-filters button i { height: 22px; } .tb-photo-panel { padding: 8px 10px; } }
`;
let cssDone = false;
const D2R = Math.PI / 180;
const HELP = [['W A S D', 'fly'], ['Q E', 'down / up'], ['Shift', 'fast'], ['Drag|← ↑ ↓ →', 'look'], ['Wheel|Z X', 'zoom'], ['[ ]', 'tilt'], ['F', 'filter'], ['V B G', 'vignette, bars, grid'], ['H', 'hide panel'], ['Enter', 'snap']];
const PAD_HELP = [['L', 'fly'], ['R', 'look'], ['LB RB', 'down / up'], ['LT RT', 'zoom'], ['← →', 'tilt'], ['↑ ↓', 'filter'], ['X', 'bars'], ['Y', 'hide panel'], ['A', 'snap'], ['B', 'back']];
const helpHtml = (list) => list.map(([k, l]) => `<span>${k.split('|').map(kbdHtml).join('<i>/</i>')} ${l}</span>`).join('');
const PAD = { 0: 'snap', 1: 'back', 2: 'bars', 3: 'hide', 9: 'back', 4: null, 5: null, 12: 'prev', 13: 'next', 14: null, 15: null }; // the sticks, LB RB, LT RT and tilt are read as they are held: padHeld()

export class PhotoMode {
  constructor(root) { this.root = root || document.body; this.el = null; this.active = false; this.shots = []; }
  ensureDom() {
    if (this.el) return;
    if (!cssDone) { cssDone = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); }
    const sl = (label, min, max, step, val, fmt, on) => {
      const b = h('b', {}, fmt(val)); const r = h('input', { type: 'range', min, max, step, value: val });
      r.addEventListener('input', () => { b.textContent = fmt(+r.value); on(+r.value); });
      const wrap = h('label', { class: 'tb-photo-sl' }, label, r, b); wrap._set = (v) => { r.value = v; b.textContent = fmt(v); }; return wrap;
    };
    this.fovSl = sl('Zoom', 20, 100, 1, 60, (v) => v + '°', (v) => { this.fov = v; });
    this.tiltSl = sl('Tilt', -35, 35, 1, 0, (v) => (v > 0 ? '+' : '') + v + '°', (v) => { this.roll = v * D2R; });
    this.filterBtns = PHOTO_FILTERS.map((f) => h('button', { 'data-tip': f.label, onclick: () => this.setFilter(f.id) }, h('i', { style: { filter: f.css } }), f.label));
    const tog = (label, ic, key) => { const b = h('button', { class: 'tb-photo-tog', html: icon(ic, 15) + label, onclick: () => { this.opts[key] = !this.opts[key]; this.applyOverlays(); } }); b._key = key; return b; };
    this.togs = [tog('Vignette', 'focus', 'vignette'), tog('Cinema bars', 'grid', 'bars'), tog('Thirds grid', 'grid', 'grid'), tog('Hide panel', 'close', 'hideUi')];
    this.vig = h('div', { class: 'tb-photo-vig' }); this.bars = h('div', { class: 'tb-photo-bars', style: { position: 'absolute', inset: 0, pointerEvents: 'none' } }); this.grid = h('div', { class: 'tb-photo-grid' });
    this.flash = h('div', { class: 'tb-photo-flash' });
    const stop = (e) => e.stopPropagation();
    this.panel = h('div', { class: 'tb-photo-panel', onpointerdown: stop, onwheel: stop },
      h('div', { class: 'tb-photo-row' }, h('div', { class: 'tb-photo-filters' }, this.filterBtns)),
      h('div', { class: 'tb-photo-row' }, this.fovSl, this.tiltSl),
      h('div', { class: 'tb-photo-row' }, ...this.togs,
        h('button', { class: 'tb-photo-back', 'data-tip': 'Back to the pause menu', 'data-key': 'Esc', onclick: () => this.close(), html: icon('exit', 18) + 'Back' }),
        h('button', { class: 'tb-photo-snap', 'data-tip': 'Take the picture', 'data-key': 'Enter', onclick: () => this.snap(), html: icon('camera', 22) + 'Snap!' })));
    this.top = h('div', { class: 'tb-photo-top' }, h('div', { class: 'tb-photo-badge', html: icon('camera', 18) + 'Photo mode' }),
      this.help = h('div', { class: 'tb-photo-help' }));
    this.pad = padKeys((c, on) => { if (on) this.padKey(c); }, PAD);
    this.el = h('div', { class: 'tb-photo tb-hidden' }, this.vig, this.bars, this.grid, this.flash, this.top, this.panel);
    this.root.append(this.el);
    this.el.addEventListener('pointerdown', (e) => { if (e.target !== this.el && !this.el.contains(e.target)) return; if (this.prevEl) return; this.look = { x: e.clientX, y: e.clientY, id: e.pointerId }; this.el.classList.add('looking'); try { this.el.setPointerCapture(e.pointerId); } catch (err) {} });
    this.el.addEventListener('pointermove', (e) => { const L = this.look; if (!L || L.id !== e.pointerId) return; this.yaw -= (e.clientX - L.x) * 0.0042; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - (e.clientY - L.y) * 0.0042)); L.x = e.clientX; L.y = e.clientY; });
    const up = (e) => { if (this.look && this.look.id === e.pointerId) { this.look = null; this.el.classList.remove('looking'); } };
    this.el.addEventListener('pointerup', up); this.el.addEventListener('pointercancel', up);
    this.el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.prevEl) return; this.fov = Math.max(20, Math.min(100, this.fov + Math.sign(e.deltaY) * 3)); this.fovSl._set(Math.round(this.fov)); }, { passive: false });
    this.onKey = (e) => this.key(e, true); this.onKeyUp = (e) => this.key(e, false);
  }
  open(app, { onClose } = {}) {
    if (this.active) return true;
    const world = app?.world; const cam = app?.camera;
    if (!world || !cam || !app.renderer) return false;
    this.ensureDom();
    this.app = app; this.world = world; this.cam = cam; this.onClose = onClose; this.active = true;
    this.saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov };
    const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    this.yaw = e.y; this.pitch = e.x; this.roll = 0; this.fov = cam.fov || 60; this.speed = 8;
    this.pad.reset(); this.helpFor = null;
    this.pos = cam.position.clone(); this.vel = new THREE.Vector3(); this.keys = new Set();
    this.anchor = world.ctx?.player?.pos?.clone?.() || cam.position.clone();
    // F5: the maker's camera control binds photo mode too (no flying through walls into secrets; 'near' / 'off' levels)
    try { this.limits = photoLimits(world); } catch (e) { this.limits = null; }
    try { world.camera?.rig?.fade?.clear?.(); } catch (e) { /* ignore */ } // no stipple left from the gameplay lens
    this.opts = { vignette: false, bars: false, grid: false, hideUi: false }; this.filter = 'none';
    this.fovSl._set(Math.round(this.fov)); this.tiltSl._set(0); this.setFilter('none'); this.applyOverlays();
    // freeze the simulation: only the photo camera runs while open
    world._update = (dt) => this.step(dt);
    document.body.classList.add('tb-photo-on');
    this.el.classList.remove('tb-hidden');
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onKeyUp, true);
    // F2: a pointer modal (drag-look needs the cursor); Esc closes the preview, then photo mode (back to the pause card)
    this.modal = openModal('photo', { pointer: true, block: true, el: this.el, back: () => { if (this.prevEl) this.closePreview(); else this.close(); }, close: () => this.close(true) });
    this.watch = setInterval(() => { if (this.active && (this.app.world !== this.world || this.app.mode !== 'play')) this.close(true); }, 250);
    this.play('whoosh', 1.3);
    return true;
  }
  close(silent = false) {
    if (!this.active) return;
    this.active = false; clearInterval(this.watch);
    const m = this.modal; this.modal = null; m?.close();
    removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onKeyUp, true);
    this.closePreview();
    if (this.world && this.world._update && Object.prototype.hasOwnProperty.call(this.world, '_update')) delete this.world._update;
    const c = this.cam; if (c && this.saved) { c.position.copy(this.saved.pos); c.quaternion.copy(this.saved.quat); c.fov = this.saved.fov; c.updateProjectionMatrix(); }
    const canvas = this.app?.renderer?.domElement; if (canvas) canvas.style.filter = '';
    document.body.classList.remove('tb-photo-on');
    this.el.classList.add('tb-hidden'); this.el.classList.remove('hide-ui');
    const cb = this.onClose; this.onClose = null; this.world = null;
    if (!silent) cb?.();
  }
  setFilter(id) {
    this.filter = id; const f = PHOTO_FILTERS.find((x) => x.id === id) || PHOTO_FILTERS[0];
    this.filterBtns.forEach((b, i) => b.classList.toggle('on', PHOTO_FILTERS[i].id === id));
    const canvas = this.app?.renderer?.domElement; if (canvas) canvas.style.filter = f.css === 'none' ? '' : f.css;
  }
  applyOverlays() {
    const o = this.opts; this.vig.classList.toggle('on', o.vignette); this.bars.classList.toggle('on', o.bars); this.grid.classList.toggle('on', o.grid);
    this.el.classList.toggle('hide-ui', o.hideUi);
    for (const b of this.togs) b.classList.toggle('on', !!o[b._key]);
  }
  // a controller: what its buttons do, and what is held (sticks and triggers from 0 to 1)
  padKey(c) {
    if (this.prevEl) { if (c === 'snap' || c === 'back') this.closePreview(); return; }
    if (c === 'snap') this.snap(); else if (c === 'back') this.close();
    else if (c === 'bars') { this.opts.bars = !this.opts.bars; this.applyOverlays(); } else if (c === 'hide') { this.opts.hideUi = !this.opts.hideUi; this.applyOverlays(); }
    else if (c === 'next' || c === 'prev') { const n = PHOTO_FILTERS.length, i = PHOTO_FILTERS.findIndex((f) => f.id === this.filter); this.setFilter(PHOTO_FILTERS[(i + (c === 'next' ? 1 : n - 1)) % n].id); }
  }
  padHeld() {
    let g = null; try { g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected !== false && p.buttons); } catch (e) {}
    const ax = (i) => { const v = g?.axes?.[i] || 0; return Math.abs(v) < 0.18 ? 0 : v; }, b = (i) => (g?.buttons[i]?.pressed ? 1 : g?.buttons[i]?.value || 0), off = !g || !!this.prevEl;
    const o = off ? { x: 0, z: 0, yaw: 0, pitch: 0, y: 0, zoom: 0, tilt: 0 } : { x: ax(0), z: -ax(1), yaw: -ax(2), pitch: -ax(3), y: b(5) - b(4), zoom: b(6) - b(7), tilt: b(15) - b(14) };
    o.on = !!(o.x || o.z || o.yaw || o.pitch || o.y || o.zoom || o.tilt); return o;
  }
  key(e, down) {
    if (!this.active) return;
    const tag = e.target?.tagName; if (tag === 'TEXTAREA' || tag === 'INPUT') return; // Esc comes from the modal stack (back)
    e.stopImmediatePropagation(); // keep play Input / App shortcuts from seeing photo keys
    if (!down) { this.keys.delete(e.code); return; }
    if (this.prevEl) { // preview: Enter copies, arrows walk the strip (Esc = take another, from the modal stack)
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.prevEl.querySelector('.tb-photo-acts .primary')?.click(); }
      else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && this.shots.length > 1) { e.preventDefault(); const i = Math.max(0, Math.min(this.shots.length - 1, (this.prevI || 0) + (e.code === 'ArrowRight' ? 1 : -1))); if (i !== this.prevI) this.showPreview(i); }
      return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.snap(); return; }
    if (e.code === 'KeyH') { this.opts.hideUi = !this.opts.hideUi; this.applyOverlays(); return; }
    // S4 sweep: everything on the panel also has a key (photo mode was mouse-only for looking, zoom, tilt, filters, overlays)
    const tog = { KeyV: 'vignette', KeyB: 'bars', KeyG: 'grid' }[e.code];
    if (tog) { this.opts[tog] = !this.opts[tog]; this.applyOverlays(); return; }
    if (e.code === 'KeyF') { const i = PHOTO_FILTERS.findIndex((f) => f.id === this.filter), n = PHOTO_FILTERS.length; this.setFilter(PHOTO_FILTERS[(i + (e.shiftKey ? n - 1 : 1)) % n].id); return; }
    if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    this.keys.add(e.code);
  }
  step(dt) {
    if (this.modal?.isTop) this.pad.poll(); else this.pad.reset();
    if (!this.active) return; // B closed it
    const k = this.keys; const c = this.cam, P = this.padHeld(); if (P.on) setFamily('pad');
    if (this.helpFor !== getFamily()) { this.helpFor = getFamily(); this.help.innerHTML = helpHtml(this.helpFor === 'pad' ? PAD_HELP : HELP); }
    const f = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const want = new THREE.Vector3();
    if (k.has('KeyW')) want.add(f); if (k.has('KeyS')) want.sub(f);
    if (k.has('KeyD')) want.add(r); if (k.has('KeyA')) want.sub(r);
    want.addScaledVector(f, P.z).addScaledVector(r, P.x);
    // keyboard look / zoom / tilt (arrows like the two-hands camera keys; Z X zoom; [ ] tilt)
    const lr = (k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0) + P.yaw, ud = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0) + P.pitch;
    if (lr || ud) { const ks = 1.5 * dt * (this.fov / 60); this.yaw += lr * ks; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + ud * ks)); }
    const zm = (k.has('KeyX') || k.has('Minus') ? 1 : 0) - (k.has('KeyZ') || k.has('Equal') ? 1 : 0) + P.zoom;
    if (zm) { this.fov = Math.max(20, Math.min(100, this.fov + zm * 40 * dt)); this.fovSl._set(Math.round(this.fov)); }
    const tl = (k.has('BracketRight') ? 1 : 0) - (k.has('BracketLeft') ? 1 : 0) + P.tilt;
    if (tl) { this.roll = Math.max(-35 * D2R, Math.min(35 * D2R, this.roll + tl * 0.8 * dt)); this.tiltSl._set(Math.round(this.roll / D2R)); }
    if (k.has('KeyE') || k.has('Space')) want.y += 1; if (k.has('KeyQ') || k.has('KeyC')) want.y -= 1; want.y += P.y;
    const sp = this.speed * (k.has('ShiftLeft') || k.has('ShiftRight') ? 3 : 1);
    if (want.lengthSq() > 0) want.multiplyScalar(sp / (P.on ? Math.max(1, want.length()) : want.length())); // a stick pushed a little flies slowly
    this.vel.lerp(want, 1 - Math.exp(-10 * dt));
    // F5: swept against walls / camera blockers and kept inside the level's photo area (play/camera/limits.js)
    const next = this.pos.clone().addScaledVector(this.vel, dt);
    if (this.limits) { photoMove(this.limits, this.pos, next, this.pos); if (this.pos.distanceToSquared(next) > 1e-6) this.vel.multiplyScalar(0.5); }
    else {
      this.pos.copy(next);
      const off = this.pos.clone().sub(this.anchor); if (off.length() > 90) this.pos.copy(this.anchor).addScaledVector(off.normalize(), 90);
    }
    c.position.copy(this.pos);
    c.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ'));
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov += (this.fov - c.fov) * Math.min(1, dt * 12); c.updateProjectionMatrix(); }
  }
  play(name, pitch = 1) { try { sfx.play(name, { pitch, volume: 0.6 }); } catch (e) {} }
  // render one clean frame now, bake the filter + overlays on a 2D canvas, show the preview
  snap() {
    const app = this.app; if (!app) return;
    const src = app.renderer.domElement;
    let url = '';
    try {
      this.cam.fov = this.fov; this.cam.updateProjectionMatrix();
      app.renderer.render(app.scene, this.cam);
      const W = src.width, H = src.height; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
      const f = PHOTO_FILTERS.find((x) => x.id === this.filter) || PHOTO_FILTERS[0];
      g.filter = f.css; g.drawImage(src, 0, 0); g.filter = 'none';
      if (this.opts.vignette) { const rg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) / 2); rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = rg; g.fillRect(0, 0, W, H); }
      if (this.opts.bars) { g.fillStyle = '#000'; const bh = Math.round(H * 0.11); g.fillRect(0, 0, W, bh); g.fillRect(0, H - bh, W, bh); }
      // tiny toy stamp in the corner
      const s = Math.max(12, Math.round(H * 0.022)); g.font = `900 ${s}px system-ui, sans-serif`; g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.85)'; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 4;
      g.fillText('Toybox • ' + (this.world?.level?.name || app.store?.getLevel?.().name || 'my level'), W - s, H - s - (this.opts.bars ? Math.round(H * 0.11) : 0));
      url = cv.toDataURL('image/jpeg', 0.92);
    } catch (e) { console.warn('[photo] snap failed', e); }
    this.flash.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' });
    this.play('switch', 1.7);
    if (!url || url.length < 100) return;
    this.shots.unshift(url); if (this.shots.length > 8) this.shots.length = 8;
    this.showPreview(0);
  }
  showPreview(i) {
    this.closePreview(); this.prevI = i;
    const url = this.shots[i]; if (!url) return;
    const kb = Math.round((url.length * 0.75) / 1024);
    const ta = h('textarea', { class: 'tb-photo-url tb-hidden', readonly: true }); ta.value = url;
    const msg = h('p', {}, `Your picture (${kb} kB). Copy it to paste into a chat, a doc or a paint program.`);
    const copyImg = h('button', { class: 'tb-act primary', html: icon('copy', 18) + 'Copy image', onclick: async () => {
      let ok = false;
      try { const blob = await (await fetch(url)).blob(); const png = await toPng(blob); await navigator.clipboard.write([new ClipboardItem({ [png.type]: png })]); ok = true; } catch (e) { ok = false; }
      msg.textContent = ok ? 'Copied the picture! Paste it anywhere with Ctrl+V.' : 'Your browser blocked copying images here: use “Copy data URL” or right-click the picture and choose Copy image.';
    } });
    const copyUrl = h('button', { class: 'tb-act', html: icon('link', 18) + 'Copy data URL', onclick: async () => {
      ta.classList.remove('tb-hidden'); let ok = false;
      try { await navigator.clipboard.writeText(url); ok = true; } catch (e) { try { ta.focus(); ta.select(); ok = document.execCommand('copy'); } catch (e2) {} }
      ta.focus(); ta.select();
      msg.textContent = ok ? 'Copied the data URL: paste it into a browser address bar to see the picture.' : 'The data URL is selected below: press Ctrl+C.';
    } });
    const strip = this.shots.length > 1 ? h('div', { class: 'tb-photo-strip' }, this.shots.map((u, j) => h('img', { src: u, class: j === i ? 'on' : '', onclick: () => this.showPreview(j) }))) : null;
    const card = h('div', { class: 'tb-photo-card', onpointerdown: (e) => e.stopPropagation() },
      h('h3', { html: icon('camera', 22) + 'Snap!' }), h('img', { class: 'big', src: url, alt: 'Your photo' }), msg, ta, strip,
      h('div', { class: 'tb-photo-acts' }, h('button', { class: 'tb-act', html: icon('camera', 18) + 'Take another', onclick: () => this.closePreview() }), copyUrl, copyImg));
    this.prevEl = h('div', { class: 'tb-photo-prev', onpointerdown: (e) => { if (e.target === this.prevEl) this.closePreview(); } }, card);
    this.el.append(this.prevEl);
  }
  closePreview() { if (this.prevEl) { this.prevEl.remove(); this.prevEl = null; } }
}
async function toPng(blob) {
  if (blob.type === 'image/png') return blob;
  const bmp = await createImageBitmap(blob); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));
}
