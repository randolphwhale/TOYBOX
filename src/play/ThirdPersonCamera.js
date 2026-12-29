// Wave 1 Camera stream owns. Thin facade over play/camera/CameraRig.js (camera.md, PLAN3 3.8). Public API unchanged:
//   new ThirdPersonCamera(threeCamera, ctx); update(dt, input); yaw / pitch (get + set, rad; yaw 0 looks toward +Z like the
//   player; pitch > 0 = camera above, looking down); shake(amount, ms); snapBehind(); setMode(m) / mode (requested) /
//   activeMode (effective); aimRay(max = 90) -> {origin, dir, point, entity, dist, camOrigin, camDir}; dispose(); camera (THREE).
// Added in v3:
//   inputYaw              yaw for camera-relative movement (holds the old frame through cuts while a move key is held)
//   recentre()            camera behind the hero (the `recentre` action does this too)
//   setPreset(name|0..2)  zoom presets close / normal / far (6 m / 9 m / 13 m)
//   glance(target, {seconds, blend, freeze}) -> bool   the Glance (rule action cameraHint): turn to show a part / group / point
//   hint(spec) -> id / clearHint(id) / hints() / topHint()   authored camera hints (cam_volume, rules, cutscenes)
//   options / settings    resolved camera options (align, sens, keySens, invertX/Y, zoom, fov, shake, fallLook, keyStyle);
//                         setOption(key, value) saves to toybox.camera.v1
//   lane                  active side2d lane {mode, axisYaw, origin} or null (for movement constraints)
//   rig                   the CameraRig (stats.rays / stats.ms, manualT, ...)
// Movement frame: PlayerController._wish reads ctx.camera.inputYaw (the held reference yaw during a control-frame hold,
// camera.md 9.1) and falls back to ctx.camera.yaw.
// W4: update() is skipped while ctx.cutscene is true (the director drives the camera and blends back afterwards).
import * as THREE from 'three';
import { MASK } from '../core/constants.js';
import { CameraRig } from './camera/CameraRig.js';
import { wrap } from './camera/springs.js';

const _ac = new THREE.Vector3(), _co = new THREE.Vector3();

export class ThirdPersonCamera {
  constructor(camera, ctx) {
    this.camera = camera; this.ctx = ctx || {};
    this.rig = new CameraRig(camera, this.ctx, { facade: this });
    if (this.ctx && !this.ctx.camera) this.ctx.camera = this;
  }
  get yaw() { return this.rig.yaw; }
  set yaw(v) { if (Number.isFinite(v)) this.rig.yaw = wrap(v); }
  get pitch() { return this.rig.pitch; }
  set pitch(v) { if (Number.isFinite(v)) this.rig.pitch = v; }
  get inputYaw() { return this.rig.inputYaw; }
  get mode() { return this.rig.requestedMode; }
  get activeMode() { return this.rig.activeMode; }
  get focus() { return this.rig.follow.focus; }
  get dist() { return this.rig.presetDist; }
  get clipDist() { return this.rig.clipDist; }
  get options() { return this.rig.settings; }
  get settings() { return this.rig.settings; }
  get lane() { return this.rig.lane || null; }
  get initialized() { return this.rig.initialized; }
  // legacy knobs some systems poke (garage bay framing): treat as "someone is steering the camera"
  get flyLookT() { return Math.max(0, 2.5 - this.rig.manualT); }
  set flyLookT(v) { if (v > 0) this.rig.manualT = Math.min(this.rig.manualT, Math.max(0, 2.5 - v)); }
  get idleT() { return this.rig.manualT; }
  set idleT(v) { if (Number.isFinite(v)) this.rig.manualT = Math.max(0, v); }
  get player() { return this.ctx.player; }
  setOption(k, v) { return this.rig.saveSettings({ [k]: v }); }
  setMode(m, o) { return this.rig.setMode(m, o); }
  recentre() { this.rig.recentre({ single: true }); }
  setPreset(z) { return this.rig.setPreset(z); }
  glance(target, o) { return this.rig.glance(target, o); }
  hint(spec) { return this.rig.pushHint(spec); }
  clearHint(id, blend) { return this.rig.popHint(id, blend); }
  hints() { return this.rig.hints(); }
  updateHint(id, patch) { return this.rig.updateHint?.(id, patch) ?? false; }
  topHint() { return this.rig.topHint(); }
  shake(amount = 0.3, ms = 250) { this.rig.shake(amount, ms); }
  snapBehind() { this.rig.snapBehind(); }
  // he has just come out of a door, which would hide him from behind: look at his face, or through his eyes in first person
  snapFront() { const fp = this.rig.ctx.firstPerson, p = this.rig.ctx.player; if (fp?.active && p) { fp.yaw = p.yaw; fp.pitch = 0.03; } this.rig.snapBehind(fp?.active ? 0 : Math.PI); }
  update(dt, input) { this.rig.update(dt, input); }
  // ray through the screen centre: tested against SOLID colliders (starting level with the player) and live actors
  // (cylinders; not the player or its mount); origin = player chest, dir = normalised chest -> point
  aimRay(max = 90) {
    const cam = this.camera, p = this.player;
    const camOrigin = new THREE.Vector3(), camDir = new THREE.Vector3(0, 0, 1);
    if (cam) { cam.updateMatrixWorld?.(); camOrigin.copy(cam.position); cam.getWorldDirection(camDir); }
    const origin = p?.pos ? new THREE.Vector3(p.pos.x, p.pos.y + 1.2 * (p.scale || 1), p.pos.z) : camOrigin.clone();
    const skip = Math.max(0, _ac.copy(origin).sub(camOrigin).dot(camDir));
    let best = max, point = null, entity = null;
    const rc = this.ctx.world?.raycast;
    if (rc) {
      _co.copy(camOrigin).addScaledVector(camDir, skip);
      let h = null; try { h = rc.call(this.ctx.world, _co, camDir, max - skip, MASK.SOLID, { ignore: p?.mounted || null }); } catch (e) { h = null; }
      if (h) { best = skip + h.dist; point = h.point; }
    }
    const ents = this.ctx.entities || [];
    for (const e of ents) {
      if (!e.isActor || e.alive === false || e.dead || e.dying || e === p || e === p?.mounted || e.isProjectile || e._act === 2 || !e.body) continue;
      const r = (e.body.radius ?? 0.5) + 0.15, hgt = e.body.height ?? 1;
      const ox = camOrigin.x - e.pos.x, oz = camOrigin.z - e.pos.z, dx = camDir.x, dz = camDir.z;
      const a = dx * dx + dz * dz; if (a < 1e-8) continue;
      const b = ox * dx + oz * dz, c = ox * ox + oz * oz - r * r, disc = b * b - a * c; if (disc < 0) continue;
      const t = (-b - Math.sqrt(disc)) / a; if (t < skip - r || t > best) continue;
      const y = camOrigin.y + camDir.y * t; if (y < e.pos.y || y > e.pos.y + hgt) continue;
      best = Math.max(0, t); entity = e; point = null;
    }
    if (!point) point = camOrigin.clone().addScaledVector(camDir, best);
    const dir = point.clone().sub(origin); const dist = dir.length();
    if (dist > 1e-4) dir.divideScalar(dist); else dir.copy(camDir);
    return { origin, dir, point, entity, dist, camOrigin, camDir };
  }
  dispose() { try { this.rig.dispose(); } catch (e) { /* ignore */ } if (this.ctx?.camera === this) this.ctx.camera = null; }
}
