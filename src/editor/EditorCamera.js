import * as THREE from 'three';
import { clamp, damp } from '../core/math.js';
export const MIN_DIST = 3, MAX_DIST = 220;
// how far the view tips: almost straight down to almost straight up (at exactly 90 degrees the heading is undefined)
export const MAX_PITCH = 1.55;
// Stream F. Damped orbit camera: RMB orbit, MMB / Space+LMB pan, wheel zoom to cursor, WASD pan, focus animation.
// v3 (V2-01): Alt+drag orbits and Alt+Shift+drag pans (trackpads; Editor routes them), zoom out to MAX_DIST (big levels),
// frameBox(box) fits a Box3 in view, keys pan relative to the view at a speed that scales with distance.
// W4K lens API (2D editing, view kit): setLens({ fov?, lockOrbit?, panPlane?: { ax, az } (unit lane axis; pan / WASD move along it
// and up / down), panScale? } | null) -> previous lens; null restores the saved fov and the free orbit. lens (read) = the active one.
export class EditorCamera {
  constructor(camera, canvas) {
    this.camera = camera; this.canvas = canvas;
    this.target = new THREE.Vector3(0, 0, 0); this.goalTarget = this.target.clone();
    this.yaw = Math.PI * 0.22; this.pitch = 0.62; this.dist = 26;
    this.goalYaw = this.yaw; this.goalPitch = this.pitch; this.goalDist = this.dist;
    this.drag = null; // {mode:'orbit'|'pan', x, y}
    this.keys = new Set(); this.flyT = 0;
  }
  get dragging() { return !!this.drag; }
  startDrag(mode, e) { this.drag = { mode, x: e.clientX, y: e.clientY, moved: 0 }; }
  moveDrag(e) {
    const d = this.drag; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
    if (d.mode === 'orbit') this.orbitBy(dx, dy); else this.panBy(dx, dy);
  }
  endDrag() { const d = this.drag; this.drag = null; return d; }
  // zoom toward a world point (cursor hit on the work plane) if given
  wheel(deltaY, point) {
    const f = Math.exp(clamp(deltaY, -200, 200) * 0.0012);
    const nd = clamp(this.goalDist * f, MIN_DIST, MAX_DIST);
    const k = 1 - nd / this.goalDist;
    if (point && k > 0) this.goalTarget.lerp(new THREE.Vector3(point.x, this.goalTarget.y, point.z), k);
    else if (point && k < 0) this.goalTarget.lerp(new THREE.Vector3(point.x, this.goalTarget.y, point.z), k * 0.3);
    this.goalDist = nd;
  }
  focusOn(center, radius = 2) { this.goalTarget.copy(center); this.goalDist = clamp(radius * 2.4 + 7, 6, 160); }
  // fit a world box (selection, whole level) with a glide
  frameBox(box, fly = true) { if (!box || box.isEmpty()) return; const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()); this.focusOn(c, Math.max(s.x, s.y, s.z, 1) / 2); if (fly) this.flyT = 0.9; }
  // smooth, slower glide used when jumping to far-away things (list clicks, minimap)
  flyTo(center, radius) { this.flightId = (this.flightId || 0) + 1; this.focusOn(center, radius ?? Math.max(2, this.goalDist / 2.4 - 3)); this.flyT = 0.9; }
  setLens(o) {
    const prev = this.lens || null, c = this.camera;
    if (!o) { if (prev && this._fov0 != null && c) { c.fov = this._fov0; c.updateProjectionMatrix?.(); } this._fov0 = null; this.lens = null; return prev; }
    if (this._fov0 == null && c) this._fov0 = c.fov;
    this.lens = { fov: Number.isFinite(+o.fov) && +o.fov > 0 ? +o.fov : null, lockOrbit: !!o.lockOrbit, panPlane: o.panPlane && Number.isFinite(+o.panPlane.ax) ? { ax: +o.panPlane.ax, az: +o.panPlane.az } : null, panScale: Number.isFinite(+o.panScale) ? +o.panScale : 1 };
    if (c) { c.fov = this.lens.fov ?? this._fov0 ?? c.fov; c.updateProjectionMatrix?.(); }
    return prev;
  }
  orbitBy(dx, dy) { if (this.lens?.lockOrbit) return; this.goalYaw -= dx * 0.008; this.goalPitch = clamp(this.goalPitch + dy * 0.006, -MAX_PITCH, MAX_PITCH); }
  panBy(dx, dy) {
    const L = this.lens?.panPlane;
    if (L) { const sp = this.goalDist * 0.0016 * (this.lens.panScale || 1); this.goalTarget.x -= L.ax * dx * sp; this.goalTarget.z -= L.az * dx * sp; this.goalTarget.y += dy * sp; return; }
    const s = this.goalDist * 0.0016;
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.goalTarget.addScaledVector(right, -dx * s).addScaledVector(fwd, (this.pitch < 0 ? -dy : dy) * s); // seen from below, far is down the screen
  }
  zoomBy(f) { this.goalDist = clamp(this.goalDist * f, MIN_DIST, MAX_DIST); }
  resetNorth() { this.goalYaw = Math.round((this.goalYaw - Math.PI * 0.22) / (Math.PI * 2)) * Math.PI * 2 + Math.PI * 0.22; this.flyT = 0.6; }
  update(dt, keysActive = true) {
    const LP = this.lens?.panPlane;
    if (keysActive && this.keys.size && LP) {
      let mx = 0, my = 0; if (this.keys.has('KeyD')) mx += 1; if (this.keys.has('KeyA')) mx -= 1; if (this.keys.has('KeyW')) my += 1; if (this.keys.has('KeyS')) my -= 1;
      const sp = (8 + this.goalDist * 0.25) * dt * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 2.2 : 1);
      this.goalTarget.x += LP.ax * mx * sp; this.goalTarget.z += LP.az * mx * sp; this.goalTarget.y += my * sp;
    } else if (keysActive && this.keys.size) {
      let mx = 0, mz = 0;
      if (this.keys.has('KeyW')) mz += 1; if (this.keys.has('KeyS')) mz -= 1;
      if (this.keys.has('KeyD')) mx += 1; if (this.keys.has('KeyA')) mx -= 1;
      if (mx || mz) {
        const sp = (8 + this.goalDist * 0.9) * dt * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 2.2 : 1);
        const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        this.goalTarget.addScaledVector(right, mx * sp).addScaledVector(fwd, mz * sp);
      }
    }
    let st = 0.09;
    if (this.flyT > 0) { this.flyT -= dt; st = 0.2; }
    this.yaw = damp(this.yaw, this.goalYaw, st, dt); this.pitch = damp(this.pitch, this.goalPitch, st, dt);
    this.dist = damp(this.dist, this.goalDist, st, dt);
    this.target.x = damp(this.target.x, this.goalTarget.x, st, dt);
    this.target.y = damp(this.target.y, this.goalTarget.y, st, dt);
    this.target.z = damp(this.target.z, this.goalTarget.z, st, dt);
    this.apply();
  }
  snap() { this.yaw = this.goalYaw; this.pitch = this.goalPitch; this.dist = this.goalDist; this.target.copy(this.goalTarget); this.apply(); }
  apply() {
    const c = this.camera, cp = Math.cos(this.pitch);
    c.position.set(this.target.x + Math.sin(this.yaw) * cp * this.dist, this.target.y + Math.sin(this.pitch) * this.dist, this.target.z + Math.cos(this.yaw) * cp * this.dist);
    c.up.set(0, 1, 0); c.lookAt(this.target);
  }
  // camera-relative grid nudge: returns [dx,dz] snapped to a world axis
  relAxis(ix, iz) {
    const right = [Math.cos(this.yaw), -Math.sin(this.yaw)], fwd = [-Math.sin(this.yaw), -Math.cos(this.yaw)];
    let x = right[0] * ix + fwd[0] * iz, z = right[1] * ix + fwd[1] * iz;
    if (Math.abs(x) > Math.abs(z)) return [Math.sign(x), 0]; return [0, Math.sign(z)];
  }
}
