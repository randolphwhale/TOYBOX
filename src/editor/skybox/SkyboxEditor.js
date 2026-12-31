// The skybox editor: a mode over the level editor for arranging the scenery around a level (settings.skybox, docs/successor/SKY.md).
//   openSkyboxEditor(ed) -> { close(), root, state() } (one at a time; calling it again returns the open one)
// The camera glides out until the whole round skybox is in view, with the level small in the middle. Pieces are dragged around the ring.
// "From the level" stands in the middle and looks out, as the player will. Every change is one step in the level's own undo history.
// The other sky settings (look, time, days, weather, dates: SkySettings.js) are in a pane on the right, and their changes are steps here too.
// Leaving puts the camera, the editor's panels and its tools back exactly as they were.
import * as THREE from 'three';
import './skybox.css';
import { h, isTyping, svg } from '../dom.js';
import { openModal } from '../../input/uiStack.js';
import { SKYBOX_GROUPS, SKYBOX_PIECES, pieceColour, pieceSlots, skyboxPiece } from '../../skybox/pieces.js';
import { BASES } from '../../skybox/presets.js';
import { LIMITS, cleanPiece, cleanSkybox, freshSkybox, skyboxPieces, wrapDeg } from '../../skybox/spec.js';
import { MEADOW_R, MEADOW_Y } from '../../skybox/scene.js';
import { pieceThumb } from './thumbs.js';
import { skyPanel } from '../SkySettings.js';

const FAR = 2600, RINGS = [[150, 'Near'], [250, 'Middle'], [350, 'Far']], DEG = 180 / Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
const calm = () => document.documentElement.hasAttribute('data-tb-reduce-motion') || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let current = null;
// two pictures the editor's icon set does not have
const OWN = { cloud: '<path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 8.7 4.7 4.7 0 0 0 7 18Z"/>', mirror: '<path d="M12 3v18M9 7 3.5 17H9M15 7l5.5 10H15"/>', updown: '<path d="M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5"/>' };
const pic = (name, size) => { if (!OWN[name]) return svg(name, size); const el = h('span', { html: `<svg class="tb-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${OWN[name]}</svg>` }); return el.firstChild; };

export function openSkyboxEditor(ed) { return current || (current = new SkyboxEditor(ed).open()); }

class SkyboxEditor {
  constructor(ed) {
    this.ed = ed; this.env = ed.deps.env; this.sky = this.env.skybox; this.cam3 = ed.camera; this.canvas = ed.canvas;
    this.sel = -1; this.hov = -1; this.arm = null; this.view = 'out'; this.steps = 0; this.redos = 0; this.ptrs = new Map(); this.gest = null; this.pend = 0; this.late = null;
    this.out = { yaw: 0.55, pitch: 0.62, dist: 1030, x: 0, y: 0, z: 0 }; this.inn = { yaw: 0, pitch: 0.06, fov: 60 };
    this.ray = new THREE.Raycaster(); this.ray.far = 5000; this.v = new THREE.Vector3(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 60, k: 0 }; this.t = 1; this.k = 0;
  }

  // ------------------------------------------------------------------ in and out
  open() {
    const { ed, env } = this, s3 = ed.scene3d;
    ed.cancelGesture?.(); ed.ui.show(false); ed.rulesView?.hideDom?.();
    this.keep = { active: ed.active, tc: ed.tc?.enabled, vis: [[s3.ground, s3.ground.visible], [s3.layerGrid, s3.layerGrid.visible], [s3.overlay, s3.overlay.visible], [s3.motionGroup, s3.motionGroup?.visible], [ed.tcHelper, ed.tcHelper?.visible]].filter(([o]) => o),
      dom: [ed.pvBar, ed.pvPill, ed.grpBadge, ed.banner].filter(Boolean).map((el) => [el, el.style.visibility]), pos: this.cam3.position.clone(), q: this.cam3.quaternion.clone(), fov: this.cam3.fov };
    ed.active = false; if (ed.tc) ed.tc.enabled = false; for (const [o] of this.keep.vis) o.visible = false; for (const [el] of this.keep.dom) el.style.visibility = 'hidden';
    const box = ed.store.parts.length ? s3.boxOf(ed.store.parts.map((p) => p.id)) : null, c = box && !box.isEmpty() ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 1, 0);
    this.centre = c; this.eye = c.y + 5; this.sky.group.position.set(c.x, 0, c.z); this.out.x = c.x; this.out.y = MEADOW_Y + 30; this.out.z = c.z; this.out.yaw = ed.cam.yaw; this.inn.yaw = ed.cam.yaw + Math.PI;
    env.setOverview(FAR, 0); this.sky.setEditing(true); this.buildGuides(); this.buildUi(); this.reload();
    this.from.p.copy(this.keep.pos); this.from.q.copy(this.keep.q); this.from.fov = this.keep.fov; this.from.k = 0; this.glide();
    this.off = [ed.store.on('settings', () => { if (this.busy) return; if (!this.undoing) { this.steps++; this.redos = 0; } this.reload(); }), ed.store.on('reset', () => this.reload())];
    // the level editor's own shortcuts and clicks stay quiet: keys are taken before anyone else sees them, and this layer covers the canvas
    this.onKey = (e) => this.key(e); this.onUp = (e) => { if (!this.typing(e)) e.stopImmediatePropagation(); }; this.onKeyUp = (e) => { this.onUp(e); this.flushSoon(120); };
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onKeyUp, true);
    try { this.modal = openModal('skybox', { el: this.root, pointer: true, back: () => this.back(), close: () => this.close() }); } catch (e) { this.modal = null; }
    const tick = (now) => { if (!this.root) return; this.raf = requestAnimationFrame(tick); this.frame(Math.min(0.1, (now - (this.last || now)) / 1000)); this.last = now; }; this.raf = requestAnimationFrame(tick);
    this.root.focus?.(); ed.sound?.('tool'); return this;
  }
  close() {
    if (!this.root || this.closing) return; this.closing = true; this.flush(); this.cancelDrag(); const { ed, env, keep } = this;
    cancelAnimationFrame(this.raf); removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onKeyUp, true); for (const f of this.off) if (typeof f === 'function') f();
    this.sky.setEditing(false); this.sky.showPlain(false); this.guides.parent?.remove(this.guides); this.guides.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    env.setOverview(0); env.setLevelSky(ed.store.getLevel().settings, true);
    this.cam3.position.copy(keep.pos); this.cam3.quaternion.copy(keep.q); this.cam3.fov = keep.fov; this.cam3.updateProjectionMatrix();
    for (const [o, v] of keep.vis) o.visible = v; for (const [el, v] of keep.dom) el.style.visibility = v; if (ed.tc) ed.tc.enabled = keep.tc;
    this.root.remove(); this.root = null; const m = this.modal; this.modal = null; current = null; try { m?.close?.(); } catch (e) { /* already closed by Esc */ }
    ed.active = keep.active; ed.keys?.clear?.(); ed.cam.keys?.clear?.(); ed.ui.show(true); ed.stateDirty = true; ed.sound?.('tool');
  }
  // Esc: let go of the thing in hand, then the selection, then leave
  back() { if (this.gest) this.cancelDrag(); else if (this.arm) this.setArm(null); else if (this.sel >= 0) this.select(-1); else this.close(); }
  state() { return { view: this.view, selected: this.sel, armed: this.arm?.id || null, pieces: this.list.length, old: this.old, own: !!this.spec?.pieces, steps: this.steps, moving: this.t < 1 }; }

  // ------------------------------------------------------------------ data
  get raw() { return this.ed.store.getLevel().settings.skybox; }
  reload() {
    this.spec = cleanSkybox(this.raw); this.old = !this.spec; this.list = skyboxPieces(this.spec).map((p) => ({ ...p })); if (this.sel >= this.list.length) this.sel = -1; this.env.setSkybox(this.spec); this.sky.mark(this.sel, this.hov); this.hint(); this.paint(); this.paintSky();
  }
  // the sky settings, made again after every change (yours or an undo), where you were in them
  paintSky() {
    if (!this.skyPane) return; const at = this.skyPane.scrollTop, was = this.skyPane.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
    this.skyPane.replaceChildren(skyPanel(this.ed)); this.skyPane.scrollTop = at; if (was) this.skyPane.querySelector(`[aria-label="${CSS.escape(was)}"]`)?.focus();
  }
  // write the pieces to the level: one undo step
  commit(label) {
    this.clearLate(); this.pend = 0; const next = { v: 1, base: this.spec?.base || 'grass', ...(this.spec?.floor === 0 ? { floor: 0 } : {}), pieces: this.list.map(cleanPiece) };
    if (JSON.stringify(next.pieces) === JSON.stringify(skyboxPieces(this.spec).map(cleanPiece))) { this.reload(); return; }
    this.write(next, label);
  }
  write(skybox, label) { this.busy = true; try { this.ed.setSettings({ skybox }, label); } finally { this.busy = false; } this.steps++; this.redos = 0; this.reload(); }
  // a live change that becomes one step when the hand lets go (sliders, held keys)
  live(patch, label) { const p = this.list[this.sel]; if (!p) return; Object.assign(p, patch); Object.assign(p, cleanPiece(p)); for (const k of ['r', 'c', 'f', 'm', 'col']) if (!patch[k] && k in patch) delete p[k]; this.sky.updatePiece(this.sel, p); this.pend = label; this.paintProps(false); }
  clearLate() { clearTimeout(this.late); this.late = null; }
  flushSoon(ms) { if (!this.pend) return; this.clearLate(); this.late = setTimeout(() => this.flush(), ms); }
  flush() { if (this.pend) this.commit(this.pend); }
  undo() { this.flush(); if (this.steps > 0) { this.steps--; this.redos++; this.undoing = true; try { this.ed.undo(); } finally { this.undoing = false; } this.reload(); } }
  redo() { this.flush(); if (this.redos > 0) { this.redos--; this.steps++; this.undoing = true; try { this.ed.redo(); } finally { this.undoing = false; } this.reload(); } }
  setBase(base) { this.flush(); this.select(-1); this.setArm(null); if (base === 'old') { if (!this.old) this.write(null, 'Old scenery'); } else if (this.old || this.spec.base !== base || this.spec.pieces) this.write({ v: 1, base, ...(this.spec?.floor === 0 ? { floor: 0 } : {}) }, BASES[base].label); }
  add(p, label = 'Place') { if (this.list.length >= LIMITS.pieces) { this.ed.ui.toast?.(`A skybox holds up to ${LIMITS.pieces} pieces`, 'info'); return false; } this.list.push(p); this.sel = this.list.length - 1; this.commit(`${label} ${skyboxPiece(p.k)?.label.toLowerCase() || 'piece'}`); this.ed.sound?.('place'); return true; }
  remove() { this.flush(); const p = this.list[this.sel]; if (!p) return; this.list.splice(this.sel, 1); this.sel = -1; this.commit(`Delete ${this.nameOf(p)}`); this.ed.sound?.('delete'); }
  copy() { this.flush(); const p = this.list[this.sel]; if (p) this.add({ ...p, a: wrapDeg(p.a + Math.max(6, (46 * p.s / p.d) * DEG)) }, 'Copy'); }
  change(patch, label) { this.flush(); this.live(patch, label); this.flush(); }
  nameOf(p) { return skyboxPiece(p?.k)?.label.toLowerCase() || 'piece'; }
  select(i) { this.flush(); if (i === this.sel) return; this.sel = i; this.sky.mark(i, this.hov); this.hint(); this.paint(); }
  setArm(def) { this.arm = def; this.sky.ghost(null); this.root?.classList.toggle('placing', !!def); for (const b of this.tiles || []) b.classList.toggle('on', b.dataset.id === def?.id); this.hint(); }

  // ------------------------------------------------------------------ camera
  glide() { this.t = calm() ? 1 : 0; }
  setView(v) {
    if (v === this.view) return; this.from.p.copy(this.cam3.position); this.from.q.copy(this.cam3.quaternion); this.from.fov = this.cam3.fov; this.from.k = this.k;
    // keep looking the same way
    if (v === 'in') this.inn.yaw = this.out.yaw + Math.PI; else this.out.yaw = this.inn.yaw - Math.PI;
    this.view = v; this.glide(); this.hint(); this.paint();
  }
  // where this view wants the camera
  goal(p, q) {
    const m = (this.m4 ||= new THREE.Matrix4()), at = (this.at ||= new THREE.Vector3()), up = (this.yUp ||= new THREE.Vector3(0, 1, 0));
    if (this.view === 'out') { const o = this.out, c = Math.cos(o.pitch); at.set(o.x, o.y, o.z); p.set(at.x + Math.sin(o.yaw) * c * o.dist, at.y + Math.sin(o.pitch) * o.dist, at.z + Math.cos(o.yaw) * c * o.dist); }
    else { const o = this.inn, c = Math.cos(o.pitch); p.set(this.centre.x, this.eye, this.centre.z); at.set(p.x + Math.sin(o.yaw) * c, p.y + Math.sin(o.pitch), p.z + Math.cos(o.yaw) * c); }
    q.setFromRotationMatrix(m.lookAt(p, at, up));
  }
  frame(dt) {
    const c = this.cam3, p = (this.gp ||= new THREE.Vector3()), q = (this.gq ||= new THREE.Quaternion()); this.goal(p, q);
    const fov = this.view === 'out' ? 50 : this.inn.fov, k = this.view === 'out' ? 1 : 0;
    if (this.t < 1) { this.t = Math.min(1, this.t + dt / 1.15); const e = ease(this.t); c.position.lerpVectors(this.from.p, p, e); c.quaternion.slerpQuaternions(this.from.q, q, e); c.fov = this.from.fov + (fov - this.from.fov) * e; this.k = this.from.k + (k - this.from.k) * e; }
    else { c.position.copy(p); c.quaternion.copy(q); c.fov = fov; this.k = k; }
    c.updateProjectionMatrix(); c.updateMatrixWorld(); this.env.setOverview(FAR, this.k);
    this.guides.visible = this.view === 'out' && this.t > 0.6; this.placeMarks();
    if (this.moveEv) { const e = this.moveEv; this.moveEv = null; this.move(e); }
  }
  // the empty part of the screen between the panels is where the middle of the view should be
  buildGuides() {
    const g = (this.guides = new THREE.Group()); g.name = 'skyboxGuides'; const line = (pts, op, loop = true, colour = 0xffffff) => { const L = new (loop ? THREE.LineLoop : THREE.Line)(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: op, depthWrite: false, fog: false, toneMapped: false })); L.renderOrder = 5; L.frustumCulled = false; g.add(L); return L; };
    const ring = (r, y = 0.7) => Array.from({ length: 128 }, (_, i) => new THREE.Vector3(Math.sin(i / 128 * Math.PI * 2) * r, y, Math.cos(i / 128 * Math.PI * 2) * r));
    for (const [r] of RINGS) line(ring(r), 0.5); line(ring(MEADOW_R + 4), 0.28);
    this.foot = line(ring(1), 1, true, 0xffc61a); this.stem = line([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)], 0.9, false, 0xffc61a); for (const o of [this.foot, this.stem]) o.material.depthTest = false;
    g.position.set(this.centre.x, MEADOW_Y, this.centre.z); this.ed.deps.scene.add(g);
  }
  toScreen(v) { v.project(this.cam3); const w = this.root.clientWidth, H = this.root.clientHeight; return v.z > 1 || v.z < -1 ? null : [(v.x + 1) / 2 * w, (1 - v.y) / 2 * H]; }
  placeMarks() {
    const put = (el, v, ok = true) => { const s = ok && this.toScreen(v); el.style.display = s ? '' : 'none'; if (s) { el.style.left = s[0] + 'px'; el.style.top = s[1] + 'px'; } }, v = this.v, on = this.guides.visible;
    RINGS.forEach(([r], i) => { const a = this.out.yaw + 0.42; put(this.tags[i], v.set(this.centre.x + Math.sin(a) * r, MEADOW_Y + 1, this.centre.z + Math.cos(a) * r), on); });
    put(this.levelTag, v.set(this.centre.x, this.eye + 14, this.centre.z), on);
    const p = this.list[this.sel], o = p && this.sky.objectFor(this.sel); this.foot.visible = this.stem.visible = !!o; if (!o) { this.knob.style.display = 'none'; return; }
    const x = o.position.x, z = o.position.z, bb = o.geometry.boundingBox, top = MEADOW_Y + p.y + bb.max.y * p.s, r = Math.min(60, (bb.max.x - bb.min.x) * 0.36) * p.s;
    this.foot.position.set(x, 0, z); this.foot.scale.set(r, 1, r); this.stem.position.set(x, 0, z); this.stem.scale.set(1, p.y || 0.01, 1); this.stem.visible = Math.abs(p.y) > 1;
    const s = this.toScreen(v.set(x + this.sky.group.position.x, top, z + this.sky.group.position.z)), show = s && this.gest?.kind !== 'orbit' && this.t >= 1; this.knob.style.display = show ? '' : 'none';
    if (show) { this.knob.style.left = clamp(s[0], 30, this.root.clientWidth - 30) + 'px'; this.knob.style.top = clamp(s[1] - 28, 92, this.root.clientHeight - 30) + 'px'; }
  }

  // ------------------------------------------------------------------ pointer
  aim(e) { const r = this.canvas.getBoundingClientRect(); this.ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, this.cam3); return this.ray.ray; }
  hit(e) { this.aim(e); return this.old ? -1 : this.sky.pick(this.ray); }
  // pointer -> [azimuth, distance] on the level plane at height y above the meadow (from inside: only the azimuth, plus the height it points at)
  spot(e, y, d = 0) {
    const r = this.aim(e), g = this.sky.group.position;
    if (this.view === 'in') { const flat = Math.hypot(r.direction.x, r.direction.z) || 1e-3; return { a: Math.atan2(r.direction.x, r.direction.z) * DEG, d, y: this.eye + (r.direction.y / flat) * d - MEADOW_Y }; }
    this.plane.constant = -(MEADOW_Y + y); const p = r.intersectPlane(this.plane, this.v); if (!p) return null; const x = p.x - g.x, z = p.z - g.z; return { a: Math.atan2(x, z) * DEG, d: Math.hypot(x, z), x, z };
  }
  newPiece(def, e) {
    const at = this.spot(e, def.y, def.d); if (!at || (this.view === 'out' && at.d > LIMITS.d[1] * 1.35)) return null;
    return cleanPiece({ k: def.id, a: at.a, d: at.d, y: this.view === 'in' && (def.cloud || def.id === 'isle') ? Math.max(20, at.y) : def.y, s: def.s, m: def.cloud ? 1.2 : 0 });
  }
  down(e) {
    if (e.target !== this.root) return; e.preventDefault(); this.root.focus?.({ preventScroll: true }); if (document.activeElement !== this.root) document.activeElement?.blur?.(); this.ptrs.set(e.pointerId, e); try { this.root.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
    if (this.ptrs.size === 2) { this.cancelDrag(); const [a, b] = [...this.ptrs.values()]; this.gest = { kind: 'pinch', d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }; return; }
    if (this.t < 1) return;
    if (e.button === 0 && this.arm) { this.placeAt(e); return; }
    if (e.button === 0) { const i = this.hit(e); if (i >= 0) { this.select(i); this.startMove(e, e.altKey ? 'height' : 'move'); return; } }
    this.gest = { kind: e.button === 1 || (e.button === 2 && e.shiftKey) ? 'pan' : 'orbit', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, left: e.button === 0, right: e.button === 2 }; this.root.classList.add('turning');
  }
  startMove(e, kind) {
    const p = this.list[this.sel]; if (!p) return; const at = this.spot(e, p.y, p.d), a = p.a / DEG;
    this.gest = { kind, id: e.pointerId, y: e.clientY, x0: e.clientX, y0: e.clientY, p0: { ...p }, off: at && (this.view === 'in' ? { a: p.a - at.a, y: p.y - at.y } : { x: Math.sin(a) * p.d - at.x, z: Math.cos(a) * p.d - at.z }), per: this.metresPerPixel(p) };
  }
  metresPerPixel(p) { const o = this.sky.objectFor(this.sel); this.v.copy(o ? o.position : this.centre); if (o) this.v.add(this.sky.group.position); return (this.v.distanceTo(this.cam3.position) * 2 * Math.tan(this.cam3.fov / 2 / DEG)) / Math.max(1, this.root.clientHeight); }
  move(e) {
    const g = this.gest; if (this.ptrs.has(e.pointerId)) this.ptrs.set(e.pointerId, e);
    if (!g) {
      if (this.arm) { const p = e.target === this.root || this.dragTile ? this.newPiece(this.arm, e) : null; this.sky.ghost(p); return; }
      const i = e.target === this.root && this.t >= 1 ? this.hit(e) : -1; if (i !== this.hov) { this.hov = i; this.sky.mark(this.sel, i); this.root.classList.toggle('over', i >= 0); } return;
    }
    if (g.kind === 'pinch') { const [a, b] = [...this.ptrs.values()]; if (!b) return; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); this.zoom(g.d / Math.max(1, d)); g.d = d; return; }
    if (g.kind === 'orbit' || g.kind === 'pan') {
      const dx = e.clientX - g.x, dy = e.clientY - g.y; g.x = e.clientX; g.y = e.clientY;
      if (this.view === 'in') { const s = this.inn.fov / DEG / this.root.clientHeight; this.inn.yaw += dx * s; this.inn.pitch = clamp(this.inn.pitch + dy * s, -0.6, 1.2); return; }
      if (g.kind === 'orbit') { this.out.yaw -= dx * 0.007; this.out.pitch = clamp(this.out.pitch + dy * 0.005, 0.06, 1.5); }
      else { const s = this.out.dist * 0.0012, c = Math.cos(this.out.yaw), n = Math.sin(this.out.yaw); this.out.x = clamp(this.out.x - (c * dx + n * dy) * s, this.centre.x - 420, this.centre.x + 420); this.out.z = clamp(this.out.z + (n * dx - c * dy) * s, this.centre.z - 420, this.centre.z + 420); }
      return;
    }
    if (!g.live && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 4) return; g.live = true; this.root.classList.add('moving'); const p = g.p0;
    if (g.kind === 'height' || e.altKey) { let y = p.y + (g.y - e.clientY) * g.per; if (Math.abs(y) < 3 && p.y >= 0) y = 0; this.live({ y }, `Raise ${this.nameOf(p)}`); return; }
    const at = this.spot(e, p.y, p.d); if (!at || !g.off) return;
    if (this.view === 'in') this.live({ a: at.a + g.off.a, y: skyboxPiece(p.k)?.cloud || p.k === 'isle' ? at.y + g.off.y : p.y }, `Move ${this.nameOf(p)}`);
    else { const x = at.x + g.off.x, z = at.z + g.off.z; this.live({ a: Math.atan2(x, z) * DEG, d: Math.hypot(x, z) }, `Move ${this.nameOf(p)}`); }
  }
  up(e) {
    this.ptrs.delete(e.pointerId); const g = this.gest; if (!g) return; this.moveEv = null; if (g.kind !== 'pinch' && e.type !== 'pointercancel') this.move(e); this.gest = null; this.root.classList.remove('turning', 'moving');
    if (g.kind === 'move' || g.kind === 'height') { this.flush(); return; }
    if (g.x0 !== undefined && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 5 && (g.left || (g.right && this.arm))) { if (this.arm) this.setArm(null); else this.select(-1); }
  }
  cancelDrag() { const g = this.gest; this.gest = null; this.root?.classList.remove('turning', 'moving'); if (g?.p0 && g.live) { this.pend = 0; this.list[this.sel] = { ...g.p0 }; this.sky.updatePiece(this.sel, g.p0); this.paint(); } }
  zoom(f) { if (this.view === 'in') this.inn.fov = clamp(this.inn.fov * f, 25, 75); else this.out.dist = clamp(this.out.dist * f, 260, 1500); }
  placeAt(e) { const p = this.newPiece(this.arm, e), def = this.arm; if (!p) return false; const ok = this.add(p); if (!e.shiftKey) this.setArm(null); else this.setArm(def); return ok; }
  // palette tile: press and drag into the view, or click it and then click a place
  tileDown(def, e) {
    if (e.button !== 0) return; e.preventDefault(); this.flush(); const was = this.arm?.id === def.id, x0 = e.clientX, y0 = e.clientY; this.setArm(def); this.dragTile = false;
    const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) this.dragTile = true; };
    const over = (ev) => { const r = this.leftCard.getBoundingClientRect(); return ev.clientX > r.right || ev.clientY < r.top; };
    const up = (ev) => { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); const d = this.dragTile; this.dragTile = false; if (!this.root) return; if (d) { if (ev.type === 'pointerup' && over(ev)) this.placeAt(ev); this.setArm(null); } else if (was) this.setArm(null); };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  }
  // keyboard on a tile: put the piece in the middle of what the camera sees
  tileKey(def) { const a = (this.view === 'in' ? this.inn.yaw : this.out.yaw + Math.PI) * DEG; this.add(cleanPiece({ k: def.id, a, d: def.d, y: def.y, s: def.s, m: def.cloud ? 1.2 : 0 })); }

  // ------------------------------------------------------------------ keys
  typing(e) { return isTyping(e) && this.root?.contains(e.target); }
  key(e) {
    if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.back(); return; } // normally uiStack brings it here
    if (/^F\d+$/.test(e.code) || this.typing(e)) return; const ctl = e.ctrlKey || e.metaKey, on = e.target?.closest?.('button') && this.root.contains(e.target); if (on && (e.code === 'Enter' || e.code === 'Space')) { e.stopPropagation(); return; }
    if (e.code === 'Tab') { e.stopPropagation(); return; } if (ctl && ['KeyR', 'KeyC', 'KeyL', 'KeyW', 'KeyT'].includes(e.code)) return;
    if (!ctl && this.skyCard.contains(e.target)) { e.stopPropagation(); return; } // the settings on the right have the plain keys while you are in them
    e.stopImmediatePropagation(); const p = this.list[this.sel], n = this.nameOf(p); let used = true;
    if (ctl && e.code === 'KeyZ') { if (e.shiftKey) this.redo(); else this.undo(); } else if (ctl && e.code === 'KeyY') this.redo();
    else if (ctl && e.code === 'KeyD') this.copy(); else if (ctl) used = e.code === 'KeyS' || e.code === 'KeyG';
    else if (e.code === 'KeyV') this.setView(this.view === 'out' ? 'in' : 'out');
    else if (!p) used = /^(Arrow|Space|Page)/.test(e.code);
    else if (/^Arrow/.test(e.code)) this.arrow(e.code.slice(5), e, p, n);
    else if (e.code === 'Delete' || e.code === 'Backspace') this.remove();
    else if (e.code === 'KeyR') this.live({ r: wrapDeg((p.r || 0) + (e.shiftKey ? -15 : 15)) }, `Turn ${n}`);
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') this.live({ s: p.s * (e.code === 'BracketRight' ? 1.08 : 1 / 1.08) }, `Resize ${n}`);
    else if (e.code === 'KeyM') this.change({ f: p.f ? 0 : 1 }, `Mirror ${n}`);
    else if (e.code === 'KeyC') { const cs = skyboxPiece(p.k)?.colours.length || 1; this.change({ c: ((p.c || 0) + 1) % cs, col: undefined }, `Colour ${n}`); }
    else used = false;
    if (used) e.preventDefault(); if (this.pend) this.flushSoon(900);
  }
  arrow(dir, e, p, n) {
    const big = e.shiftKey ? 4 : 1;
    if (e.altKey && (dir === 'Up' || dir === 'Down')) { this.live({ y: p.y + (dir === 'Up' ? 2 : -2) * big }, `Raise ${n}`); return; }
    if (this.view === 'in') { if (dir === 'Left' || dir === 'Right') this.live({ a: p.a + (dir === 'Left' ? 1 : -1) * big }, `Move ${n}`); else this.live({ d: p.d + (dir === 'Up' ? 4 : -4) * big }, `Move ${n}`); return; }
    const st = 4 * big, y = this.out.yaw, a = p.a / DEG, r = dir === 'Right' ? st : dir === 'Left' ? -st : 0, f = dir === 'Up' ? st : dir === 'Down' ? -st : 0;
    const x = Math.sin(a) * p.d + Math.cos(y) * r - Math.sin(y) * f, z = Math.cos(a) * p.d - Math.sin(y) * r - Math.cos(y) * f; this.live({ a: Math.atan2(x, z) * DEG, d: Math.hypot(x, z) }, `Move ${n}`);
  }

  // ------------------------------------------------------------------ panels
  buildUi() {
    const btn = (cls, ic, label, fn, tip = {}) => h('button', { class: 'tb-act ' + cls, type: 'button', 'aria-label': label || tip['data-tip'], onclick: fn, ...tip }, ic && svg(ic, 18), label && h('span', { class: ic ? 'lbl' : '' }, label));
    const seg = (id, ic, label) => h('button', { type: 'button', 'data-view': id, onclick: () => this.setView(id) }, svg(ic, 17), h('span', {}, label));
    this.segs = h('div', { class: 'tb-seg', role: 'group', 'aria-label': 'View' }, seg('out', 'globe', 'Whole skybox'), seg('in', 'eye', 'From the level'));
    this.count = h('small', {}, '');
    const top = h('div', { class: 'tbsb-card tbsb-top' }, h('div', { class: 'tbsb-title' }, h('span', {}, pic('cloud', 22)), h('div', {}, 'Sky and skybox', this.count)), h('div', { class: 'tbsb-gap' }), this.segs, h('div', { class: 'tbsb-gap' }),
      (this.bUndo = btn('sq', 'undo', '', () => this.undo(), { 'data-tip': 'Undo', 'data-key': 'Ctrl Z' })), (this.bRedo = btn('sq', 'redo', '', () => this.redo(), { 'data-tip': 'Redo', 'data-key': 'Ctrl Y' })), btn('go', 'check', 'Done', () => this.close(), { 'data-act': 'done' }));
    this.tiles = [];
    const groups = SKYBOX_GROUPS.map((g) => [h('div', { class: 'tbsb-h' }, g.label), h('div', { class: 'tbsb-grid' }, SKYBOX_PIECES.filter((d) => d.group === g.id).map((d) => { const b = h('button', { class: 'tbsb-tile', type: 'button', 'data-id': d.id, 'data-tip': d.label, 'data-sub': d.blurb, 'data-tip-side': 'right', onpointerdown: (e) => this.tileDown(d, e), onclick: (e) => { if (e.detail === 0) this.tileKey(d); } }, h('span', { class: 'tbsb-pic' + (g.id === 'sky' || d.id === 'isle' ? ' sky' : '') }, pieceThumb(this.ed.deps.renderer, d.id)), d.label); this.tiles.push(b); return b; }))]);
    this.oldBox = h('div', { class: 'tbsb-old' }, h('b', {}, 'This level has the old scenery'), 'The old hills and islands cannot be rearranged. Switch to the grass world to place your own pieces. You can undo it.', btn('primary', 'land', 'Use the grass world', () => this.setBase('grass'), { 'data-act': 'switch' }));
    this.pal = h('div', {}, groups); this.bases = h('div', { class: 'tbsb-bases' });
    this.leftCard = h('div', { class: 'tbsb-card tbsb-left' }, h('div', { class: 'tbsb-scroll' }, this.oldBox, this.pal), h('div', { class: 'tbsb-foot' }, h('div', { class: 'tbsb-h' }, 'Start from'), this.bases, (this.bReset = btn('', 'restart', 'Reset to the grass world', () => this.setBase('grass'), { 'data-act': 'reset' }))));
    this.right = h('div', { class: 'tbsb-card tbsb-right' }); this.skyPane = h('div', { class: 'tbsb-scroll' }); this.skyCard = h('div', { class: 'tbsb-card tbsb-sky', onpointerdown: () => this.flush() }, h('div', { class: 'tbsb-h' }, 'Sky'), this.skyPane); this.hintEl = h('div', { class: 'tbsb-card tbsb-hint' });
    this.tags = RINGS.map(([, l]) => h('div', { class: 'tbsb-tag' }, l)); this.levelTag = h('div', { class: 'tbsb-tag level' }, 'Your level');
    this.knob = h('button', { class: 'tbsb-knob', type: 'button', 'aria-label': 'Drag up or down to change the height', 'data-tip': 'Height', 'data-sub': 'Drag up or down', 'data-key': 'Alt ↑↓', tabindex: -1 }, pic('updown', 18));
    this.knob.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { this.root.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } this.startMove(e, 'height'); });
    this.root = h('div', { class: 'tbsb', tabindex: -1, role: 'dialog', 'aria-label': 'Skybox editor' }, this.tags, this.levelTag, this.knob, this.leftCard, h('div', { class: 'tbsb-side' }, this.right, this.skyCard), this.hintEl, top);
    const R = this.root; R.addEventListener('pointerdown', (e) => this.down(e)); R.addEventListener('pointerup', (e) => this.up(e)); R.addEventListener('pointercancel', (e) => this.up(e)); R.addEventListener('contextmenu', (e) => e.preventDefault());
    R.addEventListener('pointermove', (e) => { if (this.gest?.kind === 'orbit' || this.gest?.kind === 'pan') this.move(e); else this.moveEv = e; });
    R.addEventListener('wheel', (e) => { if (e.target.closest?.('.tbsb-card')) return; e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 30 : 1), -200, 200) * 0.0011)); }, { passive: false });
    (document.getElementById('ui') || document.body).append(R);
  }
  hint() {
    if (!this.hintEl) return; const b = (t) => h('b', {}, t), p = this.list[this.sel];
    this.hintEl.replaceChildren(...(this.old ? [b('Drag'), this.view === 'in' ? ' to look around.' : ' to turn the view, scroll to zoom.'] : this.arm ? [b('Click a place'), ` for the ${this.arm.label.toLowerCase()}. Hold Shift to place more than one.`] : p ? (this.view === 'in' ? [b('Drag'), ' to move it around you. ', b('Arrow keys'), ' move it too, up and down for farther and nearer.'] : [b('Drag'), ' to move it, or use the ', b('arrow keys'), '. The round handle, or ', b('Alt'), ' and drag, changes its height.'])
      : this.view === 'in' ? [b('Drag'), ' to look around. This is what players see behind your level.'] : [b('Drag a piece'), ' to move it. Drag the sky, or hold the ', b('right button'), ', to turn the view. ', b('Scroll'), ' to zoom.']));
  }
  paint() {
    if (!this.root) return; const n = this.list.length; this.count.textContent = this.old ? 'Old scenery' : `${n} piece${n === 1 ? '' : 's'}`;
    for (const b of this.segs.children) { b.classList.toggle('on', b.dataset.view === this.view); b.setAttribute('aria-pressed', b.dataset.view === this.view); }
    this.bUndo.disabled = this.steps <= 0; this.bRedo.disabled = this.redos <= 0; this.oldBox.style.display = this.old ? '' : 'none'; this.pal.classList.toggle('tbsb-off', this.old);
    this.wasOld ||= this.old; const card = (id, label, bg) => h('button', { class: 'tbsb-base' + ((this.old ? 'old' : this.spec.base) === id ? ' on' : ''), type: 'button', 'data-base': id, onclick: () => { if ((this.old ? 'old' : this.spec.base) !== id) this.setBase(id); } }, h('i', { style: { background: bg } }), label);
    this.bases.replaceChildren(card('grass', BASES.grass.label, 'linear-gradient(#8fd2ff 45%, #7fd45c 46%)'), card('none', BASES.none.label, 'linear-gradient(#5fb2f8, #d4f0ff)'), ...(this.wasOld ? [card('old', 'Old scenery', 'linear-gradient(#a8dcf5 45%, #55b874 46%, #4fb8e6 75%)')] : []));
    this.bReset.style.display = this.spec?.pieces ? '' : 'none'; this.paintProps(true);
  }
  // every colour of the piece, each free to change. A ready-made one above sets them all
  coloursOf(p, def) {
    const box = h('details', { class: 'tbsb-cols', open: !!this.colsOpen, ontoggle: (e) => { this.colsOpen = e.target.open; this.sky.showPlain(this.colsOpen); } }, h('summary', {}, 'Every colour', h('small', {}, p.col ? 'Changed' : 'As the colour above')));
    box.append(h('div', { class: 'tbsb-colgrid' }, pieceSlots(def, p.c).map(([k, label, base]) => h('label', {}, h('input', { type: 'color', value: p.col?.[k] || base, 'data-col': k, 'aria-label': label,
      oninput: (e) => { this.clearLate(); this.live({ col: { ...p.col, [k]: e.target.value } }, `Colour ${this.nameOf(p)}`); }, onchange: () => this.flush() }), label))), ...(p.col ? [h('button', { type: 'button', class: 'tb-act', 'data-act': 'colours-back', onclick: () => this.change({ col: undefined }, `Colour ${this.nameOf(p)}`) }, 'Back to the ready-made colours')] : []));
    return box;
  }
  // full = build the panel again; otherwise only refresh the numbers (a slider is being dragged)
  paintProps(full) {
    const p = this.list[this.sel], def = skyboxPiece(p?.k); this.right.style.display = p ? '' : 'none'; if (!p) { this.rows = null; return; }
    const R = [['d', 'Distance', ...LIMITS.d, 1, (v) => Math.round(v) + ' m', 'Move'], ['y', 'Height', LIMITS.y[0], LIMITS.y[1], 1, (v) => (Math.abs(v) < 0.5 ? 'ground' : Math.round(v) + ' m'), 'Raise'], ['s', 'Size', ...LIMITS.s, 0.01, (v) => Math.round(v * 100) + '%', 'Resize'], ['r', 'Turn', -180, 180, 1, (v) => Math.round(v) + '°', 'Turn'],
      ...(def?.group === 'sky' || def?.id === 'isle' ? [['m', 'Drift', ...LIMITS.m, 0.1, (v) => (v ? (+v).toFixed(1) + ' m/s' : 'still'), 'Drift']] : [])];
    const val = (k) => (k === 'r' ? (((p.r || 0) + 180) % 360) - 180 : p[k] || 0), show = (row) => { const v = val(row.k); row.in.value = v; row.in.style.setProperty('--p', ((v - row.lo) / (row.hi - row.lo)) * 100 + '%'); row.out.textContent = row.fmt(v); };
    if (!full && this.rows) { this.rows.forEach(show); return; }
    this.rows = R.map(([k, label, lo, hi, step, fmt, verb]) => { const row = { k, lo, hi, fmt }; row.in = h('input', { type: 'range', class: 'tb-range', min: lo, max: hi, step, 'aria-label': label, 'data-k': k, oninput: (e) => { this.clearLate(); this.live({ [k]: k === 'r' ? wrapDeg(e.target.value) : +e.target.value }, `${verb} ${this.nameOf(p)}`); }, onchange: () => this.flush() }); row.out = h('b', {}); row.el = h('label', { class: 'tbsb-row' }, label, row.in, row.out); return row; });
    const act = (ic, label, fn, cls = '', key = '', on = false) => h('button', { class: 'tb-act ' + cls, type: 'button', 'data-tip': label, 'data-key': key, 'aria-pressed': on || null, onclick: fn }, pic(ic, 17), label);
    this.right.replaceChildren(h('div', { class: 'tbsb-name' }, def?.label || 'Unknown piece'), h('p', { class: 'tbsb-blurb' }, def?.blurb || 'This piece comes from a newer version. It is kept, but not drawn.'),
      ...(def && def.colours.length > 1 ? [h('div', { class: 'tbsb-row' }, 'Colour', h('div', { class: 'tbsb-sw' }, def.colours.map((c, i) => h('button', { type: 'button', class: !p.col && pieceColour(def, p.c) === c ? 'on' : '', style: { background: c.swatch }, 'data-tip': c.label, 'aria-label': c.label, onclick: () => this.change({ c: i, col: undefined }, `Colour ${this.nameOf(p)}`) }))))] : []), ...(def ? [this.coloursOf(p, def)] : []), ...this.rows.map((r) => r.el),
      h('div', { class: 'tbsb-acts' }, act('mirror', 'Mirror', () => this.change({ f: p.f ? 0 : 1 }, `Mirror ${this.nameOf(p)}`), p.f ? 'primary' : '', 'M', !!p.f), act('duplicate', 'Copy', () => this.copy(), '', 'Ctrl D'), act('land', 'Ground', () => this.change({ y: 0 }, `Raise ${this.nameOf(p)}`)), act('trash', 'Delete', () => this.remove(), 'danger', 'Del')));
    this.rows.forEach(show);
  }
}
