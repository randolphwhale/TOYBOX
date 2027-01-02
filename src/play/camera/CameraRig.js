import { blendView } from './blendView.js';
// Wave 1 Camera stream. The camera core (camera.md, PLAN3 3.8). play/ThirdPersonCamera.js is the thin facade (same public
// API) that owns one CameraRig.
//
// new CameraRig(threeCamera, ctx, opts = {})
//   rig.update(dt, input)        once per render frame (after the player's frameUpdate); skipped while ctx.cutscene
//   rig.snapBehind() / rig.recentre() / rig.setPreset('close'|'normal'|'far'|0..2)
//   rig.setMode(mode, opts?)     CAMERA_MODES: follow aim flight mount kart swim climb battle (state modes, requested) and
//                                fixed rail side2d topdown (authored: setMode pushes an internal hint built from opts)
//   rig.pushHint(hint) -> id / rig.popHint(id, blend?) / rig.hints() -> hint[] / rig.updateHint(id, {pos, target, fov, ...})   (format: volumes.js header)
//   rig.glance(target, {seconds, blend, freeze}) -> bool   (rule action cameraHint, camera.md 9.3)
//   rig.settings = { align, zoom, invertX, invertY, sens, keySens, keyStyle, fov, shake, fallLook }  (options.js)
//   rig.saveSettings(patch)  writes STORAGE_KEYS.camera and re-resolves
//   rig.shake(amount, ms) ; rig.dispose()
//   rig.yaw / rig.pitch (rad; yaw 0 looks toward +Z like player yaw; pitch > 0 = above, looking down)
//   rig.inputYaw  the yaw camera-relative movement should use (control frame hold through cuts, camera.md 9.1)
//   rig.activeMode (effective mode, authored mode while a shot owns the camera), rig.manualT (s since last look input)
//   rig.stats { rays, ms, active }  per frame (ray budget metric)
// Per-frame order (camera.md section 4): modes + volumes -> manual input -> follow (focus) -> auto yaw (align, whiskers,
// hints, boss, chase: ONE rate channel, spring-smoothed, accel-limited, zero during / 2.5 s after look input) -> pitch
// assists -> distance (mode, zoom, gearing, volume) -> collision (line of sight, squeeze, delayed ease-out, standoff) ->
// compose (framing guard, authored pose blends) -> FOV -> cosmetic shake on the THREE camera only -> what shows of a covered hero.
// Occlusion model: a mostly covered hero shows as a dark shape through what hides him (gfx/cover.js, gfx/silhouette.js); only something
// right at the lens that fills most of the screen gets a peephole (gfx/occluderFade.js). See _fades. The lens only comes in when its own spot would be inside a solid or an
// enclosing interior wall stands between (collision.js los), eased and rate-limited, preferring a cramp swing / raise.
//   rig.occluded (some of the hero is hidden), rig.cover { hidden, fill, covered, filled }, rig.indoor, rig.fade.k (peephole), settings.dither / settings.silhouette (default on)
//
// attachCameraHints(camera, ctx): kept for World; the facade provides hint/clearHint/hints natively, so this is a no-op then.
import { kartLens, turnLens } from './kartLens.js';
import * as THREE from 'three';
import { CAMERA_MODES } from '../../core/constants.js';
import { clamp, wrap, lerp, smoothDamp, smoothDampAngle, approachRate, easeOutCubic, SeededNoise, DEG, settle } from './springs.js';
import { resolveCameraSettings, saveCameraSettings, ZOOM_PRESETS, levelCamera } from './options.js';
import { Follow, classify, climbKindOf } from './follow.js';
import { AutoAlign, manualGate, MANUAL_HOLD } from './autoAlign.js';
import { updateSignView } from './signView.js';
import { CameraCollision, MIN_CLIP, LIFT_MAX, CAST_R } from './collision.js';
import { ModeBlend, resolveMode } from './modes.js';
import { Volumes } from './volumes.js';
import { createOccluderFade, heroExtent } from '../../gfx/occluderFade.js';
import { createCover } from '../../gfx/cover.js';

const PAD_RAD_PER_S = 1100 * 0.0025; // full right stick, matches Input's legacy fold
const MOUSE_RAD_PER_PX = 0.0025;
const KEY = { rate0: 0.9, rate1: 2.6, ramp: 0.35, tap: 0.09, nudge: 6 * DEG, nudgeT: 0.1, stop: 0.06, pitchK: 0.6, step: 45 * DEG, stepT: 0.18, repeat: 0.28 };
const GEAR_P = [-25, -10, 0, 22, 45, 75].map((d) => d * DEG), GEAR_D = [0.45, 0.62, 0.8, 1, 1.1, 1.18], GEAR_F = [8, 6, 3, 0, 0, 0];
const FAST = new Set(['longjump', 'dive', 'launched', 'rollout', 'roll']);
const OCC_PITCH_MAX = 84 * DEG;
// pull-in easing (F1): smooth (0.18 s) and rate-limited (<= 12 m/s) unless the eased spot would be inside a solid
const WATERLINE = 0.3, FOLLOW_IN = 3.5, _wl = new THREE.Vector3(); // m: how near the lens may rest to the edge of the water
const PULL_T = 0.18, PULL_MAX = 12, PULL_SWING = 24; // (PULL_SWING: an anticipated pull-in ahead of a hand-swung view)
const CRAMP_YAWS = [8, -8, 16, -16, 35, -35, 70, -70].map((d) => d * DEG), CRAMP_RATE = 1.1;
const SQUEEZE_TOP = 66 * DEG;
const SQUEEZE_DIST = 2.4, SQUEEZE_PITCH = 24 * DEG, SQUEEZE_PITCH_MAX = 60 * DEG;
// (rounded where the view sinks past 10 degrees below level: with a corner there the easing overran, and the lens stood still for two frames)
const SOFT = 6 * DEG;
function gearAt(p, tbl) { if (p <= GEAR_P[0]) return tbl[0];
  const off = p - GEAR_P[1]; if (Math.abs(off) < SOFT) { const m = (tbl[1] - tbl[0]) / (GEAR_P[1] - GEAR_P[0]), n = (tbl[2] - tbl[1]) / (GEAR_P[2] - GEAR_P[1]); return tbl[1] + m * off + (n - m) * (off + SOFT) ** 2 / (4 * SOFT); }
  for (let i = 1; i < GEAR_P.length; i++) if (p <= GEAR_P[i]) { const t = (p - GEAR_P[i - 1]) / (GEAR_P[i] - GEAR_P[i - 1]); return tbl[i - 1] + (tbl[i] - tbl[i - 1]) * t; } return tbl[tbl.length - 1]; }
const btnPressed = (b) => !!(b && (b === true || b.pressed));
const _d = new THREE.Vector3(), _d2 = new THREE.Vector3(), _fc = new THREE.Vector3(), _pos = new THREE.Vector3(), _look = new THREE.Vector3(), _chest = new THREE.Vector3(), _side = new THREE.Vector3(), _t = new THREE.Vector3(), _ndc = new THREE.Vector3(), _q = new THREE.Vector3();
const _up = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0), _rp = new THREE.Vector3(), _rl = new THREE.Vector3(), _lp = new THREE.Vector3();
const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

export class CameraRig {
  constructor(camera, ctx, opts = {}) {
    this.camera = camera; this.ctx = ctx || {}; this.opts = opts;
    this._sc = {}; this.settings = {}; this.refreshSettings();
    this.level = levelCamera(this.ctx);
    this.zoomIdx = this.level.preset ?? this.settings.zoom ?? 1;
    this.zoomDist = ZOOM_PRESETS[this.zoomIdx].dist; this._zd = { v: 0 }; this.zoomTarget = null;
    this.yaw = 0; this.pitch = ZOOM_PRESETS[this.zoomIdx].pitch * DEG; this.requestedMode = 'follow'; this.activeMode = 'follow';
    this.manualT = 99; this.manualPitchT = 99; this.time = 0;
    this.autoRate = 0; this._ar = { v: 0 }; this._pc = { v: 0 }; this._yo = { v: 0 }; this._po = { v: 0 };
    this.clipDist = this.zoomDist; this._cd = { v: 0 }; this.clearT = 0; this.squeeze = 0; this._sq = { v: 0 }; this.sqUp = SQUEEZE_PITCH; this.sqUpT = SQUEEZE_PITCH; this._squ = { v: 0 };
    this.fovEff = this.settings.fov || 60; this._fov = { v: 0 }; this.fovKick = 0; this._fk = { v: 0 }; this.pitchEff = this.pitch;
    this.whiskerPitch = 0; this._wp = { v: 0 }; this.bossPitch = 0; this.bossLift = 0; this._bp = { v: 0 }; this._bl = { v: 0 };
    this._cutBlend = null; this._inCut = false; this.indoor = false; this.occluded = false; this.crampYaw = 0; this._crampT = 0; this._crampScan = 0;
    this._sweepT = 0; this._silOn = false; this.lensLift = 0; this._ll = { v: 0 };
    this.lookBackK = 0; this.guardK = 0; this._gk = { v: 0 }; this.closeK = 0;
    this.sideSign = 1; this._sideBlockT = 0; this.aimHeld = false; this.autoAim = undefined;
    this.inputYaw = 0; this._hold = 0; this._holdEase = 0; this._iy = { v: 0 };
    this.lookOff = { yaw: 0, pitch: 0, idle: 99 }; this._lo = { v: 0 }; this._lp = { v: 0 };
    this.recentreTw = null; this._lastRecentre = -9;
    this.keys = { x: { on: false, t: 0, applied: 0, sign: 0, tw: null, decay: 0, rate: 0, rep: 0 }, y: { on: false, t: 0, applied: 0, sign: 0, tw: null, decay: 0, rate: 0, rep: 0 } };
    this.shakeAmp = 0; this.shakeT = 0; this.shakeDur = 0; this._noise = new SeededNoise(0x7b1d); this.letterbox = 0;
    this.follow = new Follow(); this.align = new AutoAlign(); this.collision = new CameraCollision(this);
    this.modes = new ModeBlend(); this.volumes = new Volumes(this); this.fade = createOccluderFade(); this.cover = createCover();
    this.stats = { rays: 0, ms: 0, active: false }; this.initialized = false; this._modeHint = 0; this._styleHint = 0;
    this.M = this.modes.update(0, 'follow', this, null);
    this.focus = this.follow.focus;
    this._settingsT = 0;
    try { const b = this._sc.b; if (b && typeof b.onChange === 'function') this._unsub = b.onChange(() => this.refreshSettings()); } catch (e) { this._unsub = null; }
    this._installStyle();
  }
  // ---------------------------------------------------------------- settings
  refreshSettings() { resolveCameraSettings(this.ctx, this.settings, this._sc); return this.settings; }
  saveSettings(patch = {}) { saveCameraSettings(patch); this.refreshSettings(); if (patch.zoom != null) this.setPreset(patch.zoom); return this.settings; }
  get presetDist() { return this.zoomDist; }
  get presetPitch() { return ZOOM_PRESETS[this.zoomIdx].pitch * DEG; }
  _installStyle() {
    const st = this.level.style;
    if (st === 'side2d') this._styleHint = this.pushHint({ mode: 'side2d', priority: -1, blend: 0, yaw: this.level.styleYaw, source: 'level' });
    else if (st === 'topdown') this._styleHint = this.pushHint({ mode: 'topdown', priority: -1, blend: 0, yaw: this.level.styleYaw, source: 'level' });
  }
  // ---------------------------------------------------------------- API
  setMode(mode, o = {}) {
    const m = CAMERA_MODES.includes(mode) ? mode : 'follow';
    if (this._modeHint) { this.popHint(this._modeHint); this._modeHint = 0; }
    if (m === 'fixed' || m === 'rail' || m === 'side2d' || m === 'topdown') { this._modeHint = this.pushHint({ blend: 0.6, ...o, mode: m, priority: o.priority ?? 50, source: o.source || 'setMode' }); this.requestedMode = 'follow'; return m; }
    this.requestedMode = m; return m;
  }
  pushHint(h) { return this.volumes.push(h); }
  popHint(id, blend) { return this.volumes.pop(id, blend); }
  hints() { return this.volumes.all(); }
  // move a pushed hint (fx_pingpong request): patch.pos ([x,y,z] | Vector3, copied), patch.target / fov / yaw / pitch / dist as in push
  updateHint(id, patch = {}) {
    const h = this.volumes.all().find((x) => x.id === id); if (!h || !patch) return false;
    if (patch.pos != null) { const v = Array.isArray(patch.pos) ? new THREE.Vector3(+patch.pos[0] || 0, +patch.pos[1] || 0, +patch.pos[2] || 0) : patch.pos; if (v?.isVector3) { if (h.pos?.isVector3 && h.pos !== v) h.pos.copy(v); else h.pos = v.clone(); } }
    if ('target' in patch) h.target = patch.target;
    for (const k of ['fov', 'dist']) if (patch[k] != null && Number.isFinite(+patch[k])) h[k] = +patch[k];
    for (const k of ['yaw', 'pitch']) if (patch[k] != null && Number.isFinite(+patch[k])) h[k] = +patch[k] * DEG;
    return true;
  }
  topHint() { return this.volumes.pickTop(); }
  glance(target, o) { return this.volumes.glance(target, o); }
  setPreset(z) {
    const i = typeof z === 'number' ? clamp(Math.round(z), 0, 2) : Math.max(0, ZOOM_PRESETS.findIndex((x) => x.name === String(z).toLowerCase()));
    this.zoomIdx = i; this.zoomTarget = clamp(ZOOM_PRESETS[i].dist, this.level.distMin, this.level.distMax);
    if (this.manualPitchT > MANUAL_HOLD) this._pitchTo = ZOOM_PRESETS[i].pitch * DEG;
    return ZOOM_PRESETS[i].name;
  }
  recentre(o = {}) {
    const p = this.ctx.player; if (!p) return;
    const t = this.time;
    if (t - this._lastRecentre < 0.3 && !o.single) this.setPreset(1); // double tap: also reset the zoom
    this._lastRecentre = t;
    const fy = Number.isFinite(p.mounted?.yaw) ? p.mounted.yaw : p.yaw;
    let to = fy;
    // M5: the spot behind the hero is blocked within 2 m -> nearer of ±60° with >= 4 m free
    const fc = this.follow.focus;
    const free = (y) => this.collision.los(fc, this._dirFor(y, this.presetPitch, _d2), 6);
    if (free(to) < 2) { const a = free(to + 60 * DEG), b = free(to - 60 * DEG); if (Math.max(a, b) >= 4) to += (a >= b ? 60 : -60) * DEG; }
    this.recentreTw = { y0: this.yaw, p0: this.pitch, y1: to, p1: this.presetPitch, t: 0, d: 0.25 };
    this.manualT = 0; this.autoRate = 0; this._ar.v = 0;
  }
  shake(amount = 0.3, ms = 250) {
    const a = Math.max(0, +amount || 0), d = Math.max(0.01, (+ms || 250) / 1000);
    const cur = this.shakeAmp * (this.shakeDur > 0 ? (this.shakeT / this.shakeDur) ** 2 : 0);
    if (a >= cur) { this.shakeAmp = a; this.shakeT = this.shakeDur = d; }
  }
  snapBehind(turn = null) { // turn: this far round from behind him, whatever the player was looking at
    this.readView = null;
    // First-person hand-back and teleports must not open an old panel again.
    const panel = this.ctx._npcHub?.panel;
    this._readPanel = panel?.owner?.isSign ? panel : null;
    const p = this.ctx.player; if (!p || !this.camera) return;
    const first = !this.initialized;
    const fy = Number.isFinite(p.mounted?.yaw) ? p.mounted.yaw : p.yaw;
    // a respawn / teleport right after the player steered the camera keeps their view (manual input always wins)
    const keep = !first && turn == null && this.manualT < MANUAL_HOLD;
    if (!keep) {
      this.yaw = first && this.level.startYaw != null ? this.level.startYaw : (Number.isFinite(fy) ? fy : 0) + (turn || 0);
      this.pitch = first && this.level.startPitch != null ? this.level.startPitch : this.presetPitch;
    }
    const mode = resolveMode(this, p); this.modes.snap(mode); this.M = this.modes.update(0, mode, this, p);
    this.follow.reset(p, this.M); this.align.reset();
    // respawn / teleport with the hero's back to a cliff: start from the nearest yaw that has room (no cramped first frames)
    if (!keep && !(first && this.level.startYaw != null)) {
      const col = this.collision, des = this.M.dist, minD = col.minDist(), f0 = this.follow.focus;
      if (des > minD + 1 && col.los(f0, this._dirFor(this.yaw, this.pitch, _d2), des) < minD) {
        let best = 0, bd = -1;
        for (const a of [35, -35, 70, -70, 110, -110, 180]) { const d = col.los(f0, this._dirFor(this.yaw + a * DEG, this.pitch, _d2), des); if (d >= 0.9 * des) { best = a; break; } if (d > bd) { bd = d; best = a; } }
        this.yaw = wrap(this.yaw + best * DEG);
      }
    }
    this.autoRate = 0; this._ar.v = 0; this.clipDist = this.M.dist; this._cd.v = 0; this.clearT = 1; this.squeeze = 0; this.recentreTw = null;
    this.inputYaw = this.yaw; this._hold = 0; this._grip = null; this.initialized = true; this.lookOff.yaw = this.lookOff.pitch = 0;
    this._cutBlend = null; this.crampYaw = 0; this._crampT = 0;
    this._secT = 0; this._secrets(0, p);
    this._compose(0, p, this.volumes.out, true);
  }
  // ---------------------------------------------------------------- input
  // the ground's own directions were turned under the camera (gravity.js): every remembered heading goes along
  turnFrame(by) {
    turnLens(this, by);
    this.yaw = wrap(this.yaw + by); this.inputYaw = wrap(this.inputYaw + by);
    if (this.recentreTw) { this.recentreTw.y0 += by; this.recentreTw.y1 += by; }
    if (this._yawVPrev != null) this._yawVPrev += by;
  }
  // the way the held stick or keys lead now, on the ground's own plane (null when nothing is held)
  pushing(input) {
    const m = input?.move; if (!m || Math.hypot(+m.x || 0, +m.z || 0) <= 0.1) return null;
    const a = this.inputYaw - Math.atan2(m.x, m.z); return new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
  }
  // keep it leading along `way` until it is let go or pushed another way, whatever the camera shows
  holdPush(input, way) {
    const s = Math.atan2(input.move.x, input.move.z), off = wrap(Math.atan2(way.x, way.z) + s - this.yaw);
    this._grip = Math.abs(off) > 0.02 ? { s, off } : null; this.inputYaw = wrap(this.yaw + off);
  }
  _readLook(input, dt) {
    // v3 Input (src/play/Input.js) already applies sensitivity + invert to lookMouse / lookKeys / lookPad: never twice.
    // A legacy input (only look {dx,dy}) gets the camera settings applied here.
    const s = this.settings, v3 = !!(input && input.lookMouse && typeof input.lookMouse === 'object');
    const ix = !v3 && s.invertX ? -1 : 1, iy = !v3 && s.invertY ? -1 : 1;
    const mouse = v3 ? input.lookMouse : input?.look || null;
    const mdx = +mouse?.dx || 0, mdy = +mouse?.dy || 0;
    const k = MOUSE_RAD_PER_PX * (v3 ? 1 : s.sens || 1);
    const out = this._look || (this._look = { dyaw: 0, dpitch: 0, active: false, pitchActive: false });
    out.dyaw = -mdx * k * ix; out.dpitch = mdy * k * iy;
    out.active = Math.abs(mdx) + Math.abs(mdy) > 0.01; out.pitchActive = Math.abs(mdy) > 0.01;
    const lk = input?.lookKeys;
    if (lk && typeof lk === 'object') {
      const ks = v3 ? 1 : s.keySens || 1; // v3 lk.x carries direction + invert; sensitivity scales our ramp below
      const kk = v3 ? s.keySens || 1 : ks;
      const ay = this._keyAxis(this.keys.x, clamp(+lk.x || 0, -1, 1), dt, kk, s.keyStyle === 'stepped');
      const ap = this._keyAxis(this.keys.y, clamp(+lk.y || 0, -1, 1), dt, kk * KEY.pitchK, s.keyStyle === 'stepped');
      if (ay !== null) { out.dyaw += -ay * ix; out.active = true; }
      if (ap !== null) { out.dpitch += -ap * iy; out.active = true; out.pitchActive = true; }
    }
    const lp = v3 ? input.lookPad : null; // right stick: squared response, same rate as Input's legacy fold
    if (lp && (Math.abs(+lp.x || 0) > 0.001 || Math.abs(+lp.y || 0) > 0.001)) {
      const px = +lp.x || 0, py = +lp.y || 0, r = PAD_RAD_PER_S * (s.keySens || 1) * dt;
      out.dyaw += -px * Math.abs(px) * r; out.dpitch += py * Math.abs(py) * r * KEY.pitchK;
      out.active = true; if (Math.abs(py) > 0.001) out.pitchActive = true;
    }
    if (v3 && 'foldKeys' in input) input.foldKeys = false; // we read keys / stick / zoomStep / recentre ourselves
    return out;
  }
  // one key-orbit axis: ramp 0.9 -> 2.6 rad/s over 0.35 s (ease-in quad), taps < 90 ms become a 6° nudge, release stops in
  // 0.06 s; stepped style: 45° per press eased over 0.18 s, repeat every 0.28 s. Returns the signed angle this frame or null.
  _keyAxis(st, v, dt, sens, stepped) {
    let d = 0, act = false;
    const sgn = Math.sign(v);
    if (stepped) {
      if (sgn && (!st.on || sgn !== st.sign)) { st.on = true; st.sign = sgn; st.rep = KEY.repeat; st.tw = { total: sgn * KEY.step * Math.min(1.5, sens), done: 0, t: 0, d: KEY.stepT }; }
      else if (sgn && (st.rep -= dt) <= 0) { st.rep += KEY.repeat; const rest = st.tw ? st.tw.total - st.tw.done : 0; st.tw = { total: rest + sgn * KEY.step * Math.min(1.5, sens), done: 0, t: 0, d: KEY.stepT }; }
      if (!sgn) st.on = false;
    } else if (sgn) {
      if (!st.on || sgn !== st.sign) { st.on = true; st.t = 0; st.applied = 0; st.sign = sgn; st.tw = null; st.decay = 0; }
      const r = (KEY.rate0 + (KEY.rate1 - KEY.rate0) * Math.min(1, st.t / KEY.ramp) ** 2) * Math.abs(v) * sens;
      // integrate the ramp exactly within the frame so 30 / 60 / 144 Hz agree
      d = sgn * this._rampIntegral(st.t, st.t + dt) * Math.abs(v) * sens;
      st.t += dt; st.applied += d; st.rate = r; act = true;
    } else if (st.on) {
      st.on = false;
      if (st.t < KEY.tap) { const rest = st.sign * KEY.nudge * sens - st.applied; st.tw = { total: rest, done: 0, t: 0, d: KEY.nudgeT }; }
      else { st.decay = KEY.stop; }
    }
    if (st.decay > 0) { const k0 = st.decay / KEY.stop, k1 = Math.max(0, st.decay - dt) / KEY.stop; d += st.sign * st.rate * KEY.stop * 0.5 * (k0 * k0 - k1 * k1); st.decay = Math.max(0, st.decay - dt); act = true; }
    if (st.tw) { const tw = st.tw; tw.t = Math.min(tw.d, tw.t + dt); const want = tw.total * easeOutCubic(tw.t / tw.d); d += want - tw.done; tw.done = want; act = true; if (tw.t >= tw.d) st.tw = null; }
    return act ? d : null;
  }
  _rampIntegral(t0, t1) { // ∫ rate dt with rate = r0 + (r1 - r0) * min(1, t / ramp)^2
    const R = KEY.ramp, a = KEY.rate0, b = KEY.rate1 - KEY.rate0;
    const F = (t) => (t <= R ? a * t + (b * t * t * t) / (3 * R * R) : a * R + (b * R) / 3 + (a + b) * (t - R));
    return F(t1) - F(t0);
  }
  // ---------------------------------------------------------------- main update
  // Each sample is for this frame only. While another lens owns the view,
  // don't count the last follow tick again (including its ray casts).
  resetStats() {
    this.stats.rays = this.stats.ms = 0;
    this.stats.active = false;
    // First-person and cutscene frames skip the normal composition pass.
    if (this.readView && (this.ctx.cutscene || this.ctx.firstPerson?.active)) this.readView = null;
  }
  update(dt, input) {
    this.resetStats();
    if (this.ctx.cutscene) { this._inCut = true; return; } // the director owns the THREE camera and blends back afterwards
    const p = this.ctx.player;
    if (!p || !this.camera) return;
    const t0 = now();
    dt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
    if (!this.initialized) this.snapBehind();
    if (this._inCut) this._takeCutsceneBlend();
    this.time += dt; this.collision.rays = 0;
    this._secrets(dt, p); // maker secrets first: the lens query below must already respect the camera blockers
    if ((this._settingsT -= dt) <= 0) { this._settingsT = 1; this.refreshSettings(); }

    // 1. modes + authored shots
    this.aimHeld = !!input?.aim?.held;
    const mode = resolveMode(this, p);
    const M = (this.M = this.modes.update(dt, mode, this, p));
    const V = this.volumes.update(dt, this, p);
    this.activeMode = V.pose ? V.top?.mode || mode : V.yawOwn && V.top && V.top.mode !== 'lookAt' && V.top.mode !== 'tower' ? V.top.mode : mode;
    if (V.lane !== undefined) this.lane = V.lane;

    // 2. manual input (always first, never smoothed; PLAN3 rule 1)
    const L = this._readLook(input, dt);
    if (L.active) { this.manualT = 0; this.autoRate = 0; this._ar.v = 0; this.recentreTw = null; if (this.volumes.glanceId) this.volumes.cancelGlance(0.25); } else this.manualT += dt;
    if (L.pitchActive) this.manualPitchT = 0; else this.manualPitchT += dt;
    if (this.volumes.glanceId && btnPressed(input?.jump)) this.volumes.cancelGlance(0.25);
    const owned = !!(V.yawOwn || V.pose);
    const am = this._manualMode(V);
    if (L.active) {
      if (owned || am === 'limited') {
        if (am !== 'none') {
          const lim = am === 'limited' ? 35 * DEG : Math.PI, limP = am === 'limited' ? 15 * DEG : 50 * DEG;
          this.lookOff.yaw = clamp(this.lookOff.yaw + L.dyaw, -lim, lim); this.lookOff.pitch = clamp(this.lookOff.pitch + L.dpitch, -limP, limP);
          if (!owned) { this.yaw = wrap(this.yaw + L.dyaw); this.pitch = clamp(this.pitch + L.dpitch, this._pitchMin(p), this.level.pitchMax); }
        }
        this.lookOff.idle = 0;
      } else if (am !== 'none') {
        this.yaw = wrap(this.yaw + L.dyaw);
        this.pitch = clamp(this.pitch + L.dpitch, this._pitchMin(p), this.level.pitchMax);
      }
    } else {
      this.lookOff.idle += dt;
      if (am === 'limited' && this.lookOff.idle > 1.5) { this.lookOff.yaw = smoothDamp(this.lookOff.yaw, 0, this._lo, 0.3, dt); this.lookOff.pitch = smoothDamp(this.lookOff.pitch, 0, this._lp, 0.3, dt); }
    }
    // recentre / zoom
    // While reading or talking, the panel owns the free look direction.
    // NPC facing runs in physics substeps. Any second automatic turn here
    // would nudge the picture by a different amount each render frame.
    // Keep the boss scan, collision and any authored shots active.
    const talking = !!this.ctx._npcHub?.panel;
    if (talking) this.recentreTw = null;
    else if (btnPressed(input?.recentre)) this.recentre();
    const zs = +input?.zoomStep || (btnPressed(input?.zoomIn) ? -1 : 0) || (btnPressed(input?.zoomOut) ? 1 : 0);
    if (zs) this.setPreset(clamp(this.zoomIdx + Math.sign(zs), 0, 2));
    if (input?.zoom) {
      this.zoomTarget = null;
      this.zoomDist = clamp(this.zoomDist * Math.exp(input.zoom * 0.0012), this.level.distMin, this.level.distMax);
      let bi = 0; for (let i = 1; i < 3; i++) if (Math.abs(ZOOM_PRESETS[i].dist - this.zoomDist) < Math.abs(ZOOM_PRESETS[bi].dist - this.zoomDist)) bi = i; this.zoomIdx = bi;
    }
    if (this.zoomTarget != null) { this.zoomDist = smoothDamp(this.zoomDist, this.zoomTarget, this._zd, settle(0.3), dt); if (Math.abs(this.zoomDist - this.zoomTarget) < 0.01) this.zoomTarget = null; }
    if (this._pitchTo != null) { if (this.manualPitchT < 0.1) this._pitchTo = null; else { this.pitch = smoothDamp(this.pitch, this._pitchTo, this._pc, settle(0.3), dt); if (Math.abs(this.pitch - this._pitchTo) < 0.002) this._pitchTo = null; } }

    // 3. follow: focus point
    if (this.follow.update(dt, p, this, M) === 'snap') { this.snapBehind(); this._stat(t0); return; }

    updateSignView(this, dt, p, V, L, zs || input?.zoom);
    const holdHeading = talking || !!this.readView;

    // 4. yaw automation: one rate channel (camera.md principle 2)
    const yawPrev = this.yaw;
    let target = 0;
    const gm = manualGate(this.manualT);
    const bossRate = this._bossFrame(dt, p, mode);
    // A maker can choose a stable bearing for a short detour. This keeps
    // screen-right runs straight behind scenery. Manual look, authored
    // volumes, boss framing and vehicles retain their normal controls.
    const detour = this.ctx.viewProfile?.detourPitch?.();
    const steady = detour!=null && !owned && !M.chase && !this.bossT;
    if (holdHeading) {
      this.whiskerPitch = smoothDamp(this.whiskerPitch, 0, this._wp, 0.4, dt);
      this.crampYaw = this._crampT = 0;
    } else if (steady && !this.recentreTw) {
      target = V.yawRate;
      this.whiskerPitch = smoothDamp(this.whiskerPitch, 0, this._wp, 0.4, dt);
      if (!this._steady) this._liftDetour = this.manualPitchT > MANUAL_HOLD;
      if (V.pitchOwn || this._pitchTo!=null || L.pitchActive || zs || input?.zoom || M.aimK>.1)
        this._liftDetour=false;
      if (this._liftDetour) {
        const pitch = clamp(detour,this._pitchMin(p),this.level.pitchMax);
        this.pitch = smoothDamp(this.pitch,pitch,this._pc,settle(.58),dt,2.65);
        if (Math.abs(pitch-this.pitch)<.002) this._liftDetour=false;
      }

    } else if (!owned && !this.recentreTw) {
      if (this.bossT) target = bossRate * gm;
      else if (M.chase) target = this._chaseRate(p, M) * gm;
      else target = this.align.alignRate(this, p, this.follow, M, dt);
      target += V.yawRate;
      // whiskers: swing away from obstacles BEFORE they occlude (never during / right after look input)
      const sp = Math.hypot(p.vel.x, p.vel.z);
      if (gm > 0 && M.aimK < 0.5 && M.flyK < 0.5 && (sp > 1 || Math.abs(this.autoRate) > 0.05) && this.clipDist > 1.2) {
        const w = this.collision.whiskers(this.follow.focus, this.yaw, this.pitchEff, Math.max(2, this._desiredDist || this.zoomDist));
        target += clamp(1.6 * w.yaw, -1.6, 1.6) * gm;
        this.whiskerPitch = smoothDamp(this.whiskerPitch, w.pitch * 10 * DEG * gm, this._wp, 0.3, dt);
      } else this.whiskerPitch = smoothDamp(this.whiskerPitch, 0, this._wp, 0.4, dt);
      // cramp guard: auto yaw (align + whiskers) never swings the lens into a spot it would have to come in from (a wall the
      // hero hugs, seen at a grazing angle); when it is cramped already, swing toward the nearest yaw with room (rotate
      // before zoom; never during / right after look input)
      const cr = this._cramp(dt, p, M, target);
      if (cr.hold && !this.bossT) target = V.yawRate;
      target += cr.rate * gm;
    }
    if (this.recentreTw) this._liftDetour=false;
    this._steady = steady;
    if (L.active || owned || holdHeading) { this.autoRate = 0; this._ar.v = 0; }
    else {
      const r = smoothDamp(this.autoRate, target, this._ar, M.chase ? 0.12 : 0.2, dt);
      this.autoRate = M.chase ? r : approachRate(this.autoRate, r, 6, dt);
      if (Math.abs(this.autoRate) < 1e-5 && target === 0) this.autoRate = 0;
      this.yaw = wrap(this.yaw + this.autoRate * dt);
    }
    if(this._ownerId!==(V.top?.id||0)){
      this._ownerId=V.top?.id||0;
      this._po.v=this._yo.v=0;
      if(V.pitchOwn||V.yawOwn){this._pitchTo=null;this.recentreTw=null;}
    }
    // authored yaw / pitch (side2d, topdown, lookAt, tower, glance)
    if (V.yawOwn) { const ty = V.yawOwn.yaw + this.lookOff.yaw; this.yaw = V.cut ? wrap(ty) : smoothDampAngle(this.yaw, ty, this._yo, V.yawOwn.st, dt, 3); }
    else this._yo.v = 0;
    if (V.pitchOwn) { const tp = clamp(V.pitchOwn.pitch + this.lookOff.pitch, this.level.pitchMin, 80 * DEG); this.pitch = V.cut ? tp : smoothDamp(this.pitch, tp, this._po, Math.max(.18,V.yawOwn?.st||.25), dt, 2.35); }
    if (V.tilt && manualGate(this.manualPitchT) > 0) { const d = V.tilt.pitch - this.pitch, m = 0.8 * V.tilt.k * dt; this.pitch += clamp(d, -m, m); }
    // recentre tween (player intent; overrides automation while it runs)
    if (this.recentreTw) {
      const tw = this.recentreTw; tw.t += dt; const k = easeOutCubic(tw.t / tw.d);
      this.yaw = wrap(tw.y0 + wrap(tw.y1 - tw.y0) * k); this.pitch = lerp(tw.p0, tw.p1, k);
      if (tw.t >= tw.d) this.recentreTw = null;
    }
    // chase / climb modes pull pitch to the mode's rest pitch when the player is not steering it
    if (M.chase && M.pitch != null && !V.pitchOwn && manualGate(this.manualPitchT) > 0) this.pitch = smoothDamp(this.pitch, M.pitch, this._pc, 0.25, dt);
    else if (!V.pitchOwn && !M.chase && !steady && !holdHeading && !this._blob(p)) this.align.restPitch(this, p, M.pitch, dt);
    this.pitch = clamp(this.pitch, this._pitchMin(p), Math.max(this.level.pitchMax, V.pitchOwn ? 80 * DEG : (this.pitch - dt * 1.4)));
    this._applyLimits(dt, V);
    this.yawRateMeasured = dt > 0 ? wrap(this.yaw - yawPrev) / dt : 0;

    // control frame hold (camera.md 9.1): a cut / big authored swing with a move key held keeps the old movement frame
    this._controlHold(dt, input, yawPrev, V);
    if (this.ctx.aim) { this.ctx.aim.yaw = this.yaw; this.ctx.aim.cameraActive = mode === 'aim'; }

    this._compose(dt, p, V, false);
    this._stat(t0);
  }
  // a cutscene just ended: the camera blends back from the last shot itself (keeping the hero framed) instead of the
  // director's blind pose slerp (runtime work-around, see HOOKS3.md)
  _takeCutsceneBlend() {
    this._inCut = false;
    const cam = this.camera; cam.updateMatrixWorld?.(true);
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    this._cutBlend = { t: 0, d: 0.6, pos: cam.position.clone(), look: cam.position.clone().addScaledVector(fwd, 10), fov: cam.fov };
    const dir = this.ctx.director; if (dir && dir._blendT > 0) dir._blendT = 0;
    this.manualT = Math.max(this.manualT, 0); this.autoRate = 0; this._ar.v = 0;
  }
  _stat(t0) { this.stats.active = true; this.stats.rays = this.collision.rays; this.stats.ms = now() - t0; }
  _controlHold(dt, input, yawPrev, V) {
    const m = input?.move, held = !!m && Math.hypot(+m.x || 0, +m.z || 0) > 0.1;
    const topId = V.top?.id || 0, shotChange = topId !== this._lastTop; this._lastTop = topId;
    if (this._grip && (!held || Math.abs(wrap(Math.atan2(m.x, m.z) - this._grip.s)) > 0.35)) this._grip = null;
    if (!held) { this._hold = 0; this._holdEase = 0; this.inputYaw = this.yaw; return; }
    if (this._grip) { this.inputYaw = wrap(this.yaw + this._grip.off); return; }
    const bigOwn = V.yawOwn && Math.abs(wrap(V.yawOwn.yaw - yawPrev)) > 30 * DEG;
    if ((shotChange && (V.cut || V.pose || V.poseFrom || bigOwn)) || Math.abs(wrap(this.yaw - yawPrev)) > 30 * DEG) this._hold = 0.6; // inputYaw keeps last frame's frame
    if (this._hold > 0) { this._hold -= dt; if (this._hold <= 0) { this._holdEase = 0.3; this._iy.v = 0; } return; }
    if (this._holdEase > 0) { this._holdEase -= dt; this.inputYaw = smoothDampAngle(this.inputYaw, this.yaw, this._iy, 0.08, dt); if (this._holdEase <= 0) this.inputYaw = this.yaw; }
    else this.inputYaw = this.yaw;
  }
  get holding() { return this._hold > 0 || this._holdEase > 0; }
  _chaseRate(p, M) {
    const m = p.mounted;
    if (M.chase === 'craft' && m) { const d = wrap((Number.isFinite(m.yaw) ? m.yaw : this.yaw) - this.yaw); return clamp(d * 5, -4, 4); }
    if (M.chase === 'kart' && m) {
      // Reverse is a manoeuvre, not a request to swap ends of the camera.
      const sp = Math.hypot(p.vel.x, p.vel.z);
      let head = sp > 2 && !((m.kb?.speed ?? m.spd) < 0) ? Math.atan2(p.vel.x, p.vel.z) : (Number.isFinite(m.yaw) ? m.yaw : this.yaw);
      if (m.camUp?.y < 0.3 && Number.isFinite(m.kb?.camYaw)) head = m.kb.camYaw; // upside down / on a wall: the last upright heading
      // Lead a visible bend by up to 8 degrees. The existing manual
      // input gate keeps a free camera in the driver's hands.
      if (m.kb && this._kartAheadOwner === m.kb && m.kb.mode === 'track' && m.kb.speed > 4 && !this.lookBackK) {
        const lead = wrap(this._kartAheadYaw - head);
        if (Math.abs(lead) < 1.3) head += clamp(lead * 0.32, -0.14, 0.14) * clamp((sp - 4) / 10, 0, 1);
      }
      return clamp(wrap(head - this.yaw) * 6, -6, 6);
    }
    if (M.chase === 'climb') {
      const ck = p.climb?.kind || p.climbKind || p.state; if (ck === 'pole') return 0;
      const n = p.climb?.normal; if (n && Math.hypot(n.x, n.z) < 0.01) return 0; // hanging under bars there is no wall to face: turning by itself would steer the held key in circles
      const ny = n ? Math.atan2(-n.x, -n.z) : p.yaw;
      let turn = wrap(ny - this.yaw);
      // A net can be viewed through either face. Crossing the mesh must
      // not drive an automatic half-turn, which would also steer the
      // following jump. Manual orbit can still choose the other side.
      if (ck === 'net' && p.climb?.crossable && Math.abs(turn)>Math.PI/2)
        turn = wrap(turn+Math.PI);
      return clamp(turn * 2, -1.2, 1.2);
    }
    return 0;
  }
  // ---------------------------------------------------------------- compose
  // While he swims, the lens never rests on the edge of the water, where half the view is above it and half below: it stays a little to
  // the side it is on, and goes through quickly when it has to. Once he is deep, it comes in after him
  _offWaterline(dt, p, snap, pos, col) {
    const E = this.ctx.water?.edges, O = this._wline || (this._wline = { at: 0, side: 0, deep: false, v: { v: 0 }, n: new THREE.Vector3(), e: { d: 0, n: new THREE.Vector3(), body: null } });
    let want = 0, soon = 0.06;
    if (E && p?.state === 'swim') {
      const big = !(p.water?.size <= 3.6), down = !big ? 0 : Number.isFinite(p.waterSurface) ? p.waterSurface - p.pos.y - 0.9 * (p.scale || 1) : p._edge?.d ?? 0;
      O.deep = down > (O.deep ? 1.7 : 2.2); E.gather(pos, O.deep ? FOLLOW_IN : 1);
      const e = E.at(pos, O.e);
      if (e.body && O.deep && e.d < WATERLINE && e.d > WATERLINE - FOLLOW_IN) { O.side = 1; want = e.d - WATERLINE; soon = 0.2; O.n.copy(e.n); }
      else if (e.body && Math.abs(e.d) < WATERLINE) { if (!O.side || e.d * O.side < -0.15) O.side = e.d < 0 ? -1 : 1; want = e.d - O.side * WATERLINE; O.n.copy(e.n); }
      else O.side = e.body ? Math.sign(e.d) : 0;
    } else { O.side = 0; O.deep = false; }
    O.at = snap || !(dt > 0) ? want : smoothDamp(O.at, want, O.v, soon, dt);
    if (Math.abs(O.at) < 1e-3) return;
    _wl.copy(pos).addScaledVector(O.n, O.at); if (!col.solidAt(_wl)) pos.copy(_wl);
  }
  // in floating water the view may go well below the horizon, to look up at the water above
  _blob(p) { return (p?.water?.mode || p?.swimMode) === 'blob'; }
  _pitchMin(p) { return this._blob(p) ? Math.min(this.level.pitchMin, -60 * DEG) : this.level.pitchMin; }
  _dirFor(yaw, pitch, out) { const cp = Math.cos(pitch); return out.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp); }
  _compose(dt, p, V, snap) {
    const M = this.M, cam = this.camera, sc = p.scale || 1, col = this.collision;
    const nonFollow = Math.max(M.aimK || 0, M.flyK || 0, M.kartK || 0);
    // pitch: rig pitch + assists
    const assist = (dt > 0 ? this.align.pitchAssist(this, p, this.follow, dt) : 0) + this.whiskerPitch;
    const pmin = this._pitchMin(p), pmax = Math.max(this.level.pitchMax, V.pitchOwn ? 80 * DEG : (this.pitch - dt * 1.4));
    // the occlusion tilt may look steeper than the level's pitch limit (over a lintel the hero just passed under)
    let pmaxO = Math.max(pmax, OCC_PITCH_MAX);
    const LB = this._lb2; // F5 maker limits (eased bounds, see _applyLimits): the squeeze / assists stay inside them too
    if (LB && LB.pMax != null) pmaxO = Math.min(pmaxO, Math.max(LB.pMax, pmin));
    let pitch0 = clamp(this.pitch + assist * (1 - nonFollow) + this.bossPitch, pmin, pmax);
    // distance: mode / zoom, pitch gearing, authored zoom
    let dist = M.dist * lerp(gearAt(pitch0, GEAR_D), 1, nonFollow);
    // Leave the return lane in shot at steep angles. Keep dolly controls
    // live and respect camera volumes and maker distance limits below.
    if (this._steady) {
      const room = clamp((pitch0-32*DEG)/(30*DEG),0,1)*(1-nonFollow);
      dist = Math.min(this.level.distMax, dist * (1+.16*room));
    }
    const ck = this.follow.cls === 'climb' ? climbKindOf(p) : null;
    if (ck === 'rope' || ck === 'bars' || ck === 'monkey_bars' || ck === 'climb_rope') dist += 1; // swinging / hanging: a little more room
    if (V.distOwn) dist = lerp(dist, V.distOwn.dist, V.distOwn.w);
    if (LB) { if (LB.dMax != null) dist = Math.min(dist, LB.dMax); if (LB.dMin != null) dist = Math.max(dist, LB.dMin); }
    this._desiredDist = dist;
    // lens
    const sp = Math.hypot(p.vel.x, p.vel.z);
    const fast = FAST.has(p.state) || (p.state === 'slide' && sp > 9);
    this.fovKick = smoothDamp(this.fovKick, fast ? 7 : 0, this._fk, fast ? 0.06 : 0.18, dt);
    let fov = M.fov + this.fovKick * (1 - nonFollow) + clamp((sp - 9) * 0.6, 0, 5) * (1 - nonFollow) + gearAt(pitch0, GEAR_F) * (1 - nonFollow);
    if (V.fovOwn) fov = lerp(fov, V.fovOwn.fov, V.fovOwn.w);
    this.fovEff = snap ? fov : smoothDamp(this.fovEff, fov, this._fov, M.aimK > 0.5 ? 0.06 : 0.12, dt);
    // kart look-back
    const lb = M.kartK > 0.5 && (this._lb = !!(this.ctx.input?.lookBack?.held || this.ctx.input?.lookBack === true));
    this.lookBackK = clamp(this.lookBackK + (lb ? dt / 0.12 : -dt / 0.12), 0, 1);
    const read = this.readView;
    if (read) pitch0 = clamp(pitch0 + read.tilt * read.k, pmin, pmax);
    const yawV = this.yaw + Math.PI * easeOutCubic(this.lookBackK) + (read ? read.turn * read.k : 0);
    // focus + shoulder offset (kept out of walls; swaps side when the right is blocked for 0.3 s)
    const f = this.follow.focus;
    _fc.copy(f);
    if (read) _fc.addScaledVector(read.shift, read.k);
    if (this.align.peekFwd > 0 && dt > 0) { _fc.x += Math.sin(this.yaw) * this.align.peekFwd * 0.6; _fc.z += Math.cos(this.yaw) * this.align.peekFwd * 0.6; }
    const side = M.side * this.sideSign;
    if (Math.abs(side) > 0.001) {
      _side.set(-Math.cos(yawV), 0, Math.sin(yawV)).multiplyScalar(Math.sign(side));
      const h = col._ray(f, _side, Math.abs(side) + 0.3, {});
      let off = Math.abs(side);
      if (h && !col.ignoredCollider(h.collider)) { off = Math.max(0, h.dist - 0.3); this._sideBlockT += dt; if (this._sideBlockT > 0.3 && M.aimK > 0.5) { this.sideSign = -this.sideSign; this._sideBlockT = 0; } } else this._sideBlockT = 0;
      _fc.addScaledVector(_side, off);
    }
    // squeeze: geometry behind the hero -> tilt toward the freer side (allowed after manual look, never during it)
    const canSq = nonFollow < 0.5 && dt > 0 && this.manualT > 0.05 && !V.pose;
    const sq = canSq ? this.squeeze : 0;
    // tilt for a squeeze value: up uses the adaptive angle sqUp (24° .. 60°: over a wall the hero has his back to), down 24°
    const sqTilt = (v) => (v > 0 ? v * this.sqUp : v * SQUEEZE_PITCH);
    this.indoor = dt > 0 || snap ? col.enclosure(f, sc, snap) : this.indoor;
    const LO = this._lo || (this._lo = { lift: 0 }); col.beginFrame(snap ? -Infinity : this.clipDist);
    let want = col.los(_fc, this._dirFor(yawV, pitch0 + sqTilt(sq), _d), dist, false, LO);
    // squeeze threshold (F1): any real cramp (well under the wanted distance) prefers raising the view to zooming in
    const sqDist = Math.max(SQUEEZE_DIST, Math.min(0.6 * dist, col.minDist() * 1.6));
    if (canSq) {
      let tgt = 0, upAng = SQUEEZE_PITCH;
      const neutral = Math.abs(sq) < 0.02 ? want : col.los(_fc, this._dirFor(yawV, pitch0, _d2), dist);
      this.neutralDist = neutral; // room at the un-squeezed pitch (the cramp guard turns before the squeeze climbs over a cliff)
      if (neutral < sqDist) {
        let up = col.los(_fc, this._dirFor(yawV, pitch0 + SQUEEZE_PITCH, _d2), dist);
        if (up < sqDist) { // still cramped: try going up and over (toward the occlusion pitch limit)
          // the gentlest of 42° / 60° that leaves real room (a wall the hero can be seen over), else the steepest that helps
          const lim = Math.min(pmaxO - pitch0, SQUEEZE_PITCH_MAX, SQUEEZE_TOP - pitch0); // never a straight-down view
          for (const a of [Math.min(lim, 42 * DEG), lim]) {
            if (a <= SQUEEZE_PITCH + 0.05 || a <= upAng + 0.01) continue;
            const up2 = col.los(_fc, this._dirFor(yawV, pitch0 + a, _d2), dist);
            if (up2 > up + 0.5) { up = up2; upAng = a; if (up2 >= sqDist + 1) break; }
          }
        }
        const dn = pitch0 - SQUEEZE_PITCH > pmin + 0.01 ? col.los(_fc, this._dirFor(yawV, pitch0 - SQUEEZE_PITCH, _d2), dist) : 0;
        const best = Math.max(up, dn);
        const sgn = sq > 0.05 ? (dn > up + 0.6 ? -1 : 1) : sq < -0.05 ? (up > dn + 0.6 ? 1 : -1) : up >= dn ? 1 : -1;
        if (best > neutral + 0.3) tgt = sgn * clamp((sqDist - neutral) / (sqDist - MIN_CLIP), 0.35, 1);
        if (tgt > 0 && upAng > SQUEEZE_PITCH) tgt = 1;
      }
      if (tgt <= 0 || upAng > this.sqUpT) this.sqUpT = tgt > 0 ? upAng : SQUEEZE_PITCH;
      this.sqUp = smoothDamp(this.sqUp, this.sqUpT, this._squ, 0.15, dt);
      this.squeeze = smoothDamp(sq, tgt, this._sq, Math.abs(tgt) > Math.abs(sq) ? 0.12 : 0.35, dt);
      want = col.los(_fc, this._dirFor(yawV, pitch0 + sqTilt(this.squeeze), _d), dist, false, LO);
    } else if (dt > 0) { this.neutralDist = want; this.squeeze = smoothDamp(this.squeeze, 0, this._sq, 0.2, dt); this.sqUp = smoothDamp(this.sqUp, SQUEEZE_PITCH, this._squ, 0.3, dt); this.sqUpT = SQUEEZE_PITCH; }
    let pitchE = clamp(pitch0 + sqTilt(this.squeeze), pmin, pmaxO);
    if (LB && LB.pMin != null) pitchE = Math.max(pitchE, Math.min(LB.pMin, pmaxO));
    this.pitchEff = pitchE;
    this._dirFor(yawV, pitchE, _d);
    let liftWant = LO.lift;
    // (p1_camera) the wanted lens spot itself, up to 0.4 s ahead along its own motion (yaw swing, pitch, the hero's travel): a
    // spot about to enter a slope / wall top / crest starts the rise now. It used to rise only once the spot WAS inside,
    // at once (a 1 m lens pop up the moment the hero ran along a steep slope with the view swinging over it)
    const spot = _t.copy(_fc).addScaledVector(_d, dist), sp0 = this._spotPrev || (this._spotPrev = new THREE.Vector3());
    // (not while the player swings the view by hand: the lens then sweeps at 20+ m/s, and a rise begun for where it might
    // be 0.1 s later met the side of a wall top on the way up)
    if (!snap && dt > 0 && this._spotOk && !this.indoor && liftWant < 0.01 && this.manualT > 0.3) {
      _q.copy(spot).sub(sp0);
      const mv = _q.length();
      if (mv > 1e-3 && mv < 15 * dt) {
        const vx = _q.x / dt, vy = _q.y / dt, vz = _q.z / dt;
        for (const la of [0.12, 0.25, 0.4]) {
          const l = col.liftAt(_q.set(spot.x + vx * la, spot.y + vy * la, spot.z + vz * la));
          // (only a rise the lens can make from where it is now and keep on its way there: never up into an overhang /
          // ceiling, which the boundary clamp below would then drop it out of in one frame)
          if (!(l > liftWant) || !col.riseFree(spot, l)) continue;
          let clear = true; // and the raised lens can travel there (no overhang on the way it would rise into)
          for (let tt = 0.06; tt < la && clear; tt += 0.06) if (col.solidAt(_q.set(spot.x + vx * tt, spot.y + l + vy * tt, spot.z + vz * tt))) clear = false;
          if (clear) liftWant = l;
        }
      }
    }
    { const m = this._slide || (this._slide = new THREE.Vector3()); m.copy(spot).sub(sp0).setY(0); this._slid = this._spotOk && m.lengthSq() < 0.04 ? m : null; }
    sp0.copy(spot); this._spotOk = !snap && dt > 0;
    // anticipation (F1): moving fast (falls, launches, dashes), probe where the focus will be in 0.2 s too, so a lens that is
    // about to enter a solid (a ledge the hero drops past) starts easing in now instead of stepping out of it later
    const spd = Math.hypot(p.vel.x, clamp(p.vel.y, -30, 30), p.vel.z);
    if (dt > 0 && !snap && spd > 5 && want > MIN_CLIP + 0.1) {
      _q.set(_fc.x + p.vel.x * 0.2, _fc.y + clamp(p.vel.y, -30, 30) * 0.2, _fc.z + p.vel.z * 0.2);
      const LP = this._lp2 || (this._lp2 = { lift: 0 });
      if (!col.solidAt(_q)) { const wp = col.los(_q, _d, dist, false, LP); if (wp < want) want = Math.max(wp, Math.min(want, this.clipDist - PULL_MAX * dt * 2)); liftWant = Math.max(liftWant, LP.lift * 0.8); }
    }
    // (the lens lies on the ground and slides along it: a little edge in its way, like the side of a road, lifts it gently beforehand, not in one frame)
    if (!snap && dt > 0 && liftWant > 0.01 && this._slid) {
      const l = col.liftAt(_q.copy(_fc).addScaledVector(_d, dist).addScaledVector(this._slid, 8)); if (l > liftWant && l < liftWant + 0.3) liftWant = l;
    }
    // pull in eased and rate-limited (0.18 s, <= 12 m/s); only when the eased spot would itself be inside a solid does the
    // lens step to the nearest free spot in front of that solid. Ease out only after 0.25 s of room, at <= 4 m/s.
    // (fx_camstep) a wall that keeps coming nearer (the room shrinks as the view tilts / the hero walks back toward it) is
    // led by its own approach speed: a plain spring trails a moving target by speed x 0.18 s, so the eased spot sat INSIDE
    // that wall until the solid check below stepped it out in one frame
    // (p3_motion_cam) where the lens is going: the boom 0.05 .. 0.45 s ahead, swung by the player's hand (manual look sweeps it at
    // up to ~2 rad/s: the hero backed into a corner, sliding along a wall) and carried by the hero's own travel at speed (riding
    // past a bridge, a wall row). A wall it is about to meet, or a board sliding across it onto the spot where the lens is NOW,
    // starts the eased pull-in early enough to come in smoothly, instead of stepping metres in the frame the boom meets it.
    // Swings by hand get the quicker spring (easeT); travel alone the ordinary one (easeM). Auto turns (align, cramp, recentre)
    // are slow and plan their own room.
    const yr = !snap && dt > 0 && this._yawVPrev != null ? wrap(yawV - this._yawVPrev) / dt : 0; this._yawVPrev = snap || dt === 0 ? null : yawV;
    let easeT = want, easeM = want;
    const swing = this.manualT < 0.1 && Math.abs(yr) > 0.6, travel = spd > 5;
    if (!snap && dt > 0 && (swing || travel) && !V.pose && want > MIN_CLIP + 0.5) {
      const c0 = this.clipDist, H = swing ? 0.45 : 0.3, v = swing ? PULL_SWING * 0.08 : PULL_MAX * 0.5;
      const n = swing ? clamp(Math.ceil((Math.abs(yr) * H) / (4 * DEG)), 4, 10) : 5; // (a swing: every ~4 deg of it)
      for (let i = 1; i <= n; i++) {
        const la = (H * i) / n;
        if (travel) { _q.set(_fc.x + p.vel.x * la, _fc.y + clamp(p.vel.y, -30, 30) * la, _fc.z + p.vel.z * la); if (col.solidAt(_q)) break; } else _q.copy(_fc);
        const dd = swing ? this._dirFor(yawV + yr * la, pitchE, _d2) : _d;
        // (point probes only, no sweeps -- camera.md ray budget: whatever stands between is dithered anyway; only a wanted spot
        // inside a solid moves the lens: up over a wall top / crest, or else in front of it)
        let wa = dist;
        if (col.solidAt(_t.copy(_q).addScaledVector(dd, dist))) {
          if (!col._enc && col.liftAt(_t) > 0) continue;
          wa = col._exitInward(_q, dd, MIN_CLIP, dist);
        }
        if (wa > c0 - 0.05 && col.solidAt(_t.copy(_q).addScaledVector(dd, c0)) && !(col.liftAt(_t) > 0)) wa = col._exitInward(_q, dd, MIN_CLIP, c0);
        if (c0 - wa > v * la) { if (swing) easeT = Math.min(easeT, wa + v * la); else easeM = Math.min(easeM, wa + v * la); }
      }
      // (only toward a spot the lens can come in to: with a solid already between it and that spot -- a trunk the boom swings
      // or rides past -- easing in would only run the lens into that solid's far face, then step it out in front at once)
      const e = Math.min(easeT, easeM);
      if (e < c0) for (let t = c0 - 0.2; t > e; t -= 0.2) if (col.solidAt(_t.copy(_fc).addScaledVector(_d, t))) { easeT = easeM = want; break; }
    }
    const wr = !snap && dt > 0 && this._wantPrev != null ? clamp((want - this._wantPrev) / dt, -PULL_MAX, 0) : 0;
    const wantRate = (this._wantRate = !snap && dt > 0 ? (this._wantRate || 0) + (wr - (this._wantRate || 0)) * (1 - Math.exp(-dt / 0.05)) : 0);
    this._wantPrev = snap || dt === 0 ? null : want;
    const clip0 = this.clipDist;
    if (snap || dt === 0) { this.clipDist = want; this._cd.v = 0; }
    else if (Math.min(easeT, easeM) < this.clipDist - 1e-4) {
      if (this._cdOut) { this._cd.v = 0; this._cdOut = false; }
      this.clearT = 0;
      const sw = easeT < want; // (anticipated swing: quicker spring, higher rate)
      const eased = smoothDamp(this.clipDist, Math.min(easeT, easeM) + wantRate * PULL_T, this._cd, sw ? PULL_T * 0.6 : PULL_T, dt, sw ? PULL_SWING : PULL_MAX);
      this.clipDist = eased;
    } else {
      this.clearT += dt;
      if (!this._cdOut) { this._cd.v = 0; this._cdOut = true; }
      // (p3_motion_cam: a lens crowding the hero (< 2.6 m) with a metre or more of room opened behind it starts out after 0.08 s)
      const hold = this.clipDist < 2.6 && want > this.clipDist + 1 ? 0.08 : 0.25;
      if (this.clearT > hold || want - this.clipDist > 6 && this.clearT >= 0) this.clipDist = Math.min(want, smoothDamp(this.clipDist, want, this._cd, 0.3, dt, 4));
    }
    // whatever the easing did (in or out), the lens spot never rests inside a solid (a thin wall the eased spot crosses):
    // the nearest free spot, in front of it or just past it, whichever moves the lens less
    // (the lens is only just coming to the ground, a little further out than it will rest: it slides up on it, rather than being pulled in)
    if (!snap && dt > 0 && liftWant < 0.01 && !V.pose) { const l = col.liftAt(_t.copy(_fc).addScaledVector(_d, this.clipDist)); if (l > 0 && l < 0.2) liftWant = l; }
    if (!snap && dt > 0 && liftWant < 0.01 && col.solidAt(_t.copy(_fc).addScaledVector(_d, this.clipDist))) {
      const c0 = this.clipDist, a = col._exitInward(_fc, _d, Math.min(want, c0, MIN_CLIP + 0.01) , c0);
      // never creep past the wanted distance -- except past a thin board / arch / trunk when coming in front of it would pop the
      // lens in by more than 0.6 m in one frame (p2_reds: camera.metrics pullStep): the lens holds just behind it, dithered
      // (p3_motion_cam: and holds there while coming in front would still step it in by more than 0.1 m -- a billboard the
      // view swings along slides out along the boom, its slanted crossing growing past a metre, then off its end; crossing it
      // any earlier is a step of that whole slanted thickness, or a lurch in out of the outward creep)
      const lim = c0 - a > 0.1 ? Math.max(want + 1.0, c0 + 2.0) : want + 0.3;
      // (p3_motion_cam: not past a wall the anticipation above sees the swung / carried boom meet, and not back out while the
      // lens is easing in anyway unless coming in front would be that pop: the lens never reverses into a hop behind a board)
      const hop = !(Math.min(easeT, easeM) < want) && (!(this._clipIn > 0) || c0 - a > 0.6);
      const b = c0 < lim && hop ? col._freeBeyond(_fc, _d, c0, lim, 0.15) : null;
      this.clipDist = b != null && (b - c0 < c0 - a || (c0 - a > 0.1 && b - c0 < 0.6)) ? b : a; this._cd.v = 0;
      // easing into a solid and being put back the other way from where it was: every try would do that again, a tremble. It
      // rests where it was, if that is still free, and the next try outward waits a moment
      if ((c0 - clip0) * (this.clipDist - clip0) < 0) {
        if (c0 > clip0) this.clearT = -0.4;
        if (!col.solidAt(_t.copy(_fc).addScaledVector(_d, clip0))) this.clipDist = clip0;
      }
    }
    // (how long the lens has been coming in: frames in a row it got nearer, for the hop rule above)
    if (!snap && dt > 0 && this._clipL != null) this._clipIn = this.clipDist < this._clipL - 0.005 ? 0.15 : Math.max(0, (this._clipIn || 0) - dt);
    this._clipL = snap || dt === 0 ? null : this.clipDist;
    // F5: a secret ("camera can't see through" part, camera blocker) is never looked through, not even for the frames an
    // eased pull-in would take: the lens cuts to the near side of it
    if (!V.pose && (col.boxes.length || col._anySecret)) {
      const sh = col.secretHit(_fc, _d, this.clipDist + CAST_R + 0.05);
      if (sh != null && this.clipDist > sh - CAST_R - 0.05) { this.clipDist = Math.max(MIN_CLIP, sh - CAST_R - 0.05); this._cd.v = 0; }
    }
    _pos.copy(_fc).addScaledVector(_d, this.clipDist);
    _chest.set(p.pos.x, p.pos.y + 1.0 * sc, p.pos.z);
    // lens lift (raise before zoom): rises quickly (and at once if the lens would be inside the solid), settles slowly
    // (the lift was measured where the lens wants to be. Where it is, nearer and lower, it may take a little more to stay on top of the same thing)
    if (!snap && dt > 0 && liftWant > 0.01 && col.solidAt(_t.copy(_pos).setY(_pos.y + liftWant))) {
      const lw = liftWant; for (let k = 0.05; k < 0.5; k += 0.05) if (!col.solidAt(_t.setY(_pos.y + lw + k))) { liftWant = lw + k; break; }
    }
    if (snap || dt === 0) { this.lensLift = liftWant; this._ll.v = 0; }
    else {
      // (the fast rise leaves the spring with upward speed; once the lift is no longer wanted that speed is bled off in
      // ~50 ms instead of carrying the lens on up for several frames -- into a roof edge it then has to drop out of)
      if (liftWant < this.lensLift && this._ll.v > 0) this._ll.v *= Math.exp(-dt / 0.05);
      // (p1_camera: rise 0.12 s, was 0.06 -- the anticipation above starts it early, and the fast spring overran the lift
      // it reached and stopped dead there: a 0.07 m/frame^2 lens jerk at every crest the lens rose over)
      this.lensLift = smoothDamp(this.lensLift, liftWant, this._ll, liftWant > this.lensLift ? 0.12 : 0.4, dt, 25);
      // the eased height is inside the solid: up to the lowest free height on the way to the wanted lift (p1_camera: not
      // all the way at once -- that stepped the lens 0.3 .. 1 m in one frame), the spring keeps its rise from there
      if (this.lensLift < liftWant && col.solidAt(_t.copy(_pos).setY(_pos.y + this.lensLift))) {
        let a = this.lensLift, b = liftWant;
        for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (col.solidAt(_t.copy(_pos).setY(_pos.y + m))) a = m; else b = m; }
        // (hardly clear of it: with 2 cm to spare it was inside again every other frame, and the picture shook)
        this.lensLift = Math.min(liftWant, b + 0.002); if (this._ll.v < 0) this._ll.v = 0;
      }
    }
    if (this.lensLift > 0.002) {
      let y0 = _pos.y; _pos.y = y0 + this.lensLift;
      if (col.solidAt(_pos)) {
        // the eased rise put the lens in a solid: move to the free/solid boundary nearest last frame's (free) height,
        // so the lens stops under a ceiling it rose into, or rests on a slab / wall top it is settling onto, instead
        // of jumping to some other gap in one frame
        const prev = this._llPrev ?? 0, top = Math.min(LIFT_MAX + 0.4, Math.max(prev, (this._llPrevY ?? -Infinity) - y0) + 0.3);
        let a = -1;
        _pos.y = y0 + prev;
        if (!col.solidAt(_pos)) a = prev;
        // (p3_motion_cam: also once no lift is wanted any more -- the spot came out under the slab the lens rests on -- the lens
        // stays on top until it can come under without a pull-in step, below)
        else if (this.lensLift < prev || liftWant < 0.01) for (let m = Math.min(this.lensLift, prev) + 0.1; m <= top + 1e-6; m += 0.1) { _pos.y = y0 + m; if (!col.solidAt(_pos)) { a = m; break; } }
        if (a < 0) a = 0; // nothing near: the free space under it
        let b = this.lensLift;
        for (let k = 0; k < 6; k++) { const m = (a + b) / 2; _pos.y = y0 + m; if (col.solidAt(_pos)) b = m; else a = m; }
        // (p3_motion_cam) the lens resting on a slab the spot has come out under (the hero slid down past its edge), or dropping
        // through it: it comes under as far out along the boom as is free there, up to as far from the focus as it was on top,
        // and eases in from there -- and while resting, only once that is no more than a 0.1 m step in (the spot sinks further
        // below each frame), instead of the drop pulling it in by the slab's thickness x the boom's slope in one frame
        let c1 = -1;
        const h0 = a > 0.5 && liftWant < 0.01 ? a : prev - a > 0.5 ? prev : 0;
        if (h0 > 0 && dt > 0 && !snap && !col.solidAt(_t.copy(_fc).addScaledVector(_d, this.clipDist))) {
          const fd0 = Math.sqrt(this.clipDist * this.clipDist + 2 * this.clipDist * h0 * _d.y + h0 * h0);
          c1 = Math.min(want + 1.0, fd0);
          while (c1 > this.clipDist && col.solidAt(_t.copy(_fc).addScaledVector(_d, c1))) c1 -= 0.05;
          c1 = Math.max(c1, this.clipDist);
          if (a > 0.5 && fd0 - c1 > 0.1) c1 = -1;
        }
        if (c1 > 0) { this.clipDist = c1; this._cd.v = 0; a = 0; _pos.copy(_fc).addScaledVector(_d, c1); y0 = _pos.y; }
        this.lensLift = a; this._ll.v = 0; _pos.y = y0 + a;
      }
    }
    // a quick look down turns the boom at once while its length still eases in: for up to 0.4 s the eased spot lay under the
    // ground. The lens skims along the top of the floor instead (or comes in front of it when something stands there)
    if (!V.pose && _d.y < 0 && !snap && dt > 0) {
      const up = col.underFloor(_pos);
      if (up > 0) {
        if (!col.solidAt(_t.copy(_pos).setY(_pos.y + up))) { _pos.y += up; this.lensLift += up; }
        else { this.clipDist = Math.min(this.clipDist, Math.max(MIN_CLIP, col.los(_fc, _d, want))); this._cd.v = 0; _pos.copy(_fc).addScaledVector(_d, this.clipDist); _pos.y += this.lensLift = col.underFloor(_pos); }
        this._ll.v = 0;
      }
    }
    this._llPrev = this.lensLift; this._llPrevY = this.lensLift > 0.002 ? _pos.y : -Infinity;
    // (F1: no lateral dodge, sight clamp or occlusion tilt any more: a covered hero shows as a dark shape through what hides
    // him, so the lens never jumps in front of it)
    if (dt > 0 && M.flyK < 0.5) col.standoff(_pos, _fc, this.clipDist, dt);
    // look target: the focus; pulled in close -> frame the hero's chest instead of the road ahead
    this.closeK = clamp((2.6 - this.clipDist) / 2, 0, 1);
    _look.copy(_fc).lerp(_t.set(p.pos.x, _fc.y, p.pos.z), this.closeK).lerp(_chest, this.closeK * 0.5);
    // A settling collision spring should translate the aimed lens, not
    // rotate the crosshair during a charge. On high ledges leave enough
    // tilt to keep the hero in frame, especially with a compressed boom.
    if (M.aimK > 0 && this.lensLift > 0) _look.y += M.aimK * Math.min(this.lensLift, this.clipDist * 0.15);
    if (V.lookPt && V.lookShift > 0) _look.lerp(V.lookPt, V.lookShift);
    // hand-back from a cutscene: position eases from the last shot, the view swings to the hero quickly
    if (this._cutBlend && dt > 0) {
      const cb = this._cutBlend; cb.t += dt;
      const kp = 1 - easeOutCubic(cb.t / cb.d);
      blendView(_pos,_look,cb.pos,cb.look,kp,cb);
      if (cb.t >= cb.d) this._cutBlend = null;
    }
    // authored camera positions (fixed / rail): blend the whole pose; keep rig yaw / pitch on the shot so the exit is seamless
    if (V.poseFrom) { const w = V.poseFrom.w; blendView(_pos,_look,V.poseFrom.pos,V.poseFrom.look,w,V.poseFrom.shot); }
    if (V.pose) {
      const w = V.pose.w; blendView(_pos,_look,V.pose.pos,V.pose.look,w,V.pose.shot);
      if (w >= 1) {
        _q.copy(V.pose.pos).sub(f); const L = _q.length();
        if (L > 0.3) { this.yaw = wrap(this.yaw + wrap(Math.atan2(-_q.x, -_q.z) - this.yaw) * w); this.pitch = lerp(this.pitch, clamp(Math.asin(clamp(_q.y / L, -1, 1)), pmin, pmax), w); }
      }
      if (this.lookOff.yaw || this.lookOff.pitch) { // limited look around from the fixed spot
        _q.copy(_look).sub(_pos); const L = _q.length(); const yy = Math.atan2(_q.x, _q.z) + this.lookOff.yaw, pp = Math.asin(clamp(_q.y / Math.max(1e-3, L), -1, 1)) - this.lookOff.pitch;
        _look.set(_pos.x + Math.sin(yy) * Math.cos(pp) * L, _pos.y + Math.sin(pp) * L, _pos.z + Math.cos(yy) * Math.cos(pp) * L);
      }
    }
    // kart chase on loops / walls / mag rails (W3-02): the ride exposes camUp (its surface normal) and camFwd; while the road
    // tilts away from world up the lens moves into the kart's frame (behind, along camUp) and the view rolls with it
    const roll = this._kartRoll(p, M, dt, snap) * (1 - (V.pose?.w || 0));
    if (roll > 1e-3) {
      _pos.lerp(_rp, roll); _look.lerp(_rl, roll);
      _chest.copy(p.pos).addScaledVector(this._rollUp, sc);
    }
    // On returning to level track the world camera may clear the back wall
    // of the loop in a single frame. Ease its translation relative to the
    // kart, then let the collision guard move it in as far as necessary.
    const ride = p.mounted?.kb;
    if (roll > 0 && ride && !V.pose) {
      if (!snap && dt > 0 && this._boomOwner === ride && this._lastRoll > roll && this._rollUp.y > 0.99) {
        _q.copy(_pos).sub(p.pos).sub(this._rideBoom).clampLength(0, 16 * dt);
        _pos.copy(p.pos).add(this._rideBoom).add(_q);
      }
    } else this._boomOwner = null;
    // last guard: whatever moved the lens (standoff, blends), it never ends inside a solid
    if (!V.pose && roll > 0.5) {
      // A grazing contact should only move the lens far enough to clear it.
      const full = _pos.distanceTo(_chest);
      col._outToward(_pos, _chest, 0.11, p.mounted?.kb);
      const free = _pos.distanceTo(_chest);
      // Persist a contact across frames, easing out after the lens clears.
      this._kartPull = Math.max(full - free, snap ? 0 : (this._kartPull || 0) - dt * 5);
      if (free > 0.1 && this._kartPull > full - free) _pos.lerp(_chest, Math.min(0.6, (this._kartPull - full + free) / free));
    } else if (!V.pose) for (let k = 0; k < 8 && col.solidPoint(_pos, 0.11); k++) _pos.lerp(k < 4 ? _fc : _chest, 0.25);
    if (roll > 0 && ride && !V.pose) {
      this._boomOwner = ride;
      this._lastRoll = roll;
      (this._rideBoom ||= new THREE.Vector3()).copy(_pos).sub(p.pos);
    }
    if (!V.pose) this._offWaterline(dt, p, snap, _pos, col);
    const lensed = V.pose ? null : kartLens(this, dt, p, snap, _pos, _look); // a kart with the new driving has a view of its own
    if (lensed) {
      cam.position.copy(_pos); cam.up.copy(lensed.up); cam.fov = lensed.fov; cam.updateProjectionMatrix?.(); cam.lookAt(_look); cam.updateMatrixWorld(true);
      this.fovEff = lensed.fov; this.guardK = 0; this._kartView = null;
    } else {
    // apply
    cam.position.copy(_pos); if (roll > 1e-3) cam.up.copy(this._rollUp); else cam.up.set(0, 1, 0);
    const lens = read ? lerp(this.fovEff, Math.min(this.fovEff, read.fov), read.k) : this.fovEff;
    if (Math.abs(cam.fov - lens) > 0.01) { cam.fov = lens; cam.updateProjectionMatrix?.(); }
    cam.lookAt(_look);
    // framing guard: the hero's chest stays inside the safe rect (NDC |x| <= 0.6, y in [-0.6, 0.7]); a fixed hint with
    // guard: false (home decorate view, fixed dungeon rooms) frames its zone instead, so the guard stands down to the screen
    // edge while it is on top (p3_motion_cam: only to the edge, |NDC| <= 0.9 -- a hero jumping / climbing at the far wall of
    // a fixed room went off the top of the frame)
    if(p._laneOffset && V.pose)_chest.add(p._laneOffset);
    this._guard(cam, _pos, _look, _chest, dt, snap, V.top && V.top.guard === false && V.pose ? 0.9 : 0);
    // A tightly twisted ribbon can rotate the kart very quickly at the
    // inside rail. Ease these spikes on the whole view quaternion, without
    // delaying intentional look-back, cuts, or unmounted camera changes.
    if (roll > 0.95 && !snap && dt > 0 && !V.pose && !this.lookBackK) {
      const last = this._kartView ||= cam.quaternion.clone();
      const angle = last.angleTo(cam.quaternion);
      if (angle < 0.3 && angle > dt * 8.5) {
        cam.quaternion.copy(last.rotateTowards(cam.quaternion, dt * 8.5));
        cam.updateMatrixWorld(true);
      }
      last.copy(cam.quaternion);
    } else this._kartView = null;
    }
    // cosmetic shake: THREE camera only (never rig state), smooth seeded noise at 22 Hz, user-scaled
    if (this.shakeT > 0 && dt > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const k = this.shakeAmp * (this.shakeT / this.shakeDur) ** 2 * (this.settings.shake ?? 1), n = this._noise, tt = this.time * 22;
      // (S4 sweep) a short attack (40 ms) instead of starting at full amplitude, and the offset in the view plane
      // (camera right / up), so a shake jostles the picture without stepping the lens toward / away from the hero
      const atk = clamp((this.shakeDur - this.shakeT) / Math.min(0.04, this.shakeDur * 0.3), 0, 1), ka = k * atk * atk * (3 - 2 * atk);
      if (ka > 1e-4) {
        cam.updateMatrixWorld(true); const e = cam.matrixWorld.elements;
        const ox = n.at(tt) * ka, oy = n.at(tt + 71.3) * ka;
        cam.position.x += e[0] * ox + e[4] * oy; cam.position.y += e[1] * ox + e[5] * oy; cam.position.z += e[2] * ox + e[6] * oy;
        cam.rotateZ(n.at(tt + 211.1) * (ka / 0.35) * 1.5 * DEG);
      }
    }
    if (dt > 0) this._fades(dt, p, cam.position, sc);
  }
  // ---------------------------------------------------------------- F5 maker limits
  // manual look: the shot's allowManual, narrowed by the level (level.ext.camera.manual)
  _manualMode(V) {
    const a = V.allowManual || 'full', l = this.level.manual || 'full';
    return a === 'none' || l === 'none' ? 'none' : a === 'limited' || l === 'limited' ? 'limited' : 'full';
  }
  // the limits in force: level (level.ext.camera yawRange / pitchMin / pitchMax / distMin / distMax / seeThrough) intersected
  // with every active hint's (volumes.js out.limits) -> this.limits { yawC, yawR, pMin, pMax, dMin, dMax, seeThrough } | null
  _limitsNow(V) {
    const lv = this.level, LM = V.limits, o = this._limO || (this._limO = {});
    let any = false;
    o.yawC = 0; o.yawR = null; o.pMin = null; o.pMax = null; o.dMin = null; o.dMax = null; o.seeThrough = lv.seeThrough === 'never' ? 'never' : 'auto';
    if (lv.yawRange != null) { o.yawC = lv.yawC; o.yawR = lv.yawRange; any = true; }
    if (lv.limited) { o.pMin = lv.pitchMin; o.pMax = lv.pitchMax; o.dMin = lv.distMin; o.dMax = lv.distMax; any = true; }
    if (LM) {
      any = true;
      if (LM.yawR != null) { o.yawC = LM.yawC; o.yawR = LM.yawR; }
      if (LM.pitchMin > -Infinity) o.pMin = o.pMin == null ? LM.pitchMin : Math.max(o.pMin, LM.pitchMin);
      if (LM.pitchMax < Infinity) o.pMax = o.pMax == null ? LM.pitchMax : Math.min(o.pMax, LM.pitchMax);
      if (LM.distMin > 0) o.dMin = o.dMin == null ? LM.distMin : Math.max(o.dMin, LM.distMin);
      if (LM.distMax < Infinity) o.dMax = o.dMax == null ? LM.distMax : Math.min(o.dMax, LM.distMax);
      if (LM.seeThrough === 'never') o.seeThrough = 'never';
    }
    if (o.seeThrough === 'never') any = true;
    if (o.pMin != null && o.pMax != null && o.pMin > o.pMax) o.pMax = o.pMin;
    if (o.dMin != null && o.dMax != null && o.dMin > o.dMax) o.dMax = o.dMin;
    return any ? o : null;
  }
  // Limits are hard walls once the view is inside them (manual look, auto align, squeeze: nothing pushes past), but a view
  // that is outside when a limit starts (the hero walks into a limits volume) is brought in eased (0.35 s), never popped.
  // Eased bounds live in this._lb2 { yawR, pMin, pMax, dMin, dMax } (null = no bound) and are used by _compose as well.
  _applyLimits(dt, V) {
    const L = (this.limits = this._limitsNow(V));
    const B = this._lb2 || (this._lb2 = { yawR: null, yawC: 0, pMin: null, pMax: null, dMin: null, dMax: null, _v: {} });
    const k = V.cut || !(dt > 0) ? 1 : 1 - Math.exp(-dt / 0.12);
    // a bound starts where the view is now (no pop) and tightens to the target; when it ends it is simply dropped
    const ease = (key, target, cur, hi) => {
      if (target == null) { B[key] = null; return; }
      if (B[key] == null) B[key] = hi ? Math.max(target, cur) : Math.min(target, cur);
      B[key] += (target - B[key]) * k;
      if (Math.abs(B[key] - target) < 1e-4) B[key] = target;
    };
    if (!L) { B.yawR = B.pMin = B.pMax = B.dMin = B.dMax = null; return; }
    // yaw
    if (L.yawR == null) B.yawR = null;
    else {
      const off = wrap(this.yaw - L.yawC);
      if (B.yawR == null || Math.abs(wrap(L.yawC - B.yawC)) > 1e-3) B.yawR = Math.max(L.yawR, Math.abs(off));
      B.yawC = L.yawC; B.yawR += (L.yawR - B.yawR) * k; if (Math.abs(B.yawR - L.yawR) < 1e-4) B.yawR = L.yawR;
      if (Math.abs(off) > B.yawR) this.yaw = wrap(L.yawC + Math.sign(off) * B.yawR);
      if (Math.abs(wrap(this.yaw - L.yawC)) >= B.yawR - 1e-4) { this.autoRate = 0; this._ar.v = 0; }
    }
    ease('pMin', L.pMin, this.pitch, false); ease('pMax', L.pMax, this.pitch, true);
    if (B.pMin != null && this.pitch < B.pMin) this.pitch = B.pMin;
    if (B.pMax != null && this.pitch > B.pMax) this.pitch = B.pMax;
    ease('dMin', L.dMin, this.clipDist, false); ease('dMax', L.dMax, this.clipDist, true);
  }
  // Keep the boom in the kart frame, independent of the world-up collision
  // solver. A long tangent boom goes through the road on a concave loop.
  // Read a boom length either side so we shorten BEFORE entering a bend,
  // and stay short until the lens, not just the kart, has cleared the exit.
  _kartRoll(p, M, dt, snap) {
    const m = p.mounted, up = M.chase === 'kart' && m ? m.camUp : null, fwd = up ? (m.camFwd || m.kb?.fwd) : null;
    this._kartAheadOwner = null;
    if (!up?.isVector3 || !fwd?.isVector3) { this._rollW = 0; this._kartBack = null; return 0; }
    if (!this._rollUp) this._rollUp = new THREE.Vector3();
    let tilt = 1 - up.y, curvature = 0;
    const k = m.kb, track = k?.track, seg = k?.mode === 'track' && track?.segs[k.seg];
    if (seg) {
      for (const offset of [-8, -4, 0, 4, 8]) {
        let at = k.s + offset, piece = seg;
        // Look across unambiguous joins, including flat lead-ins to loops.
        if (at < 0 && seg.prev.length === 1) { piece = track.segs[seg.prev[0]]; at += piece.len; }
        else if (at > seg.len && seg.next.length === 1) { piece = track.segs[seg.next[0]]; at -= seg.len; }
        const sample = track.frame(piece, at, this._tiltFrame || (this._tiltFrame = {}));
        tilt = Math.max(tilt, 1 - sample.U[1]);
        // Reuse the tilt probe, stopping at an undecided fork. A flat
        // heading has no meaning while either frame is rolling or vertical.
        if (offset === 8 && at <= piece.len && tilt < 0.035 && !snap) {
          this._kartAheadOwner = k;
          this._kartAheadYaw = Math.atan2(sample.T[0], sample.T[2]);
        }
        // The centreline of a laterally offset loop flattens through the
        // apex even though its inside shoulder keeps turning. Hold the
        // tightest concave bend until the entire section leaves the boom.
        this._bends ||= new WeakMap();
        if (!this._bends.has(piece)) {
          let bend = 0;
          for (const kn of piece.kn) bend = Math.max(bend, kn);
          this._bends.set(piece, bend);
        }
        curvature = Math.max(curvature, this._bends.get(piece));
      }
    }
    const t = clamp((tilt - 0.01) / 0.18, 0, 1);
    const want = t * t * (3 - 2 * t);
    const prev = this._rollW || 0;
    this._rollW = snap || !(dt > 0) ? want : Math.max(Math.min(want, prev + 3.5 * dt), prev * Math.exp(-dt * 3.5), clamp((0.99 - up.y) / 0.16, 0, 1));
    if (this._rollW < 1e-3) { this._kartPull = 0; this._kartBack = null; return 0; }
    // Use one orthogonal basis for both aim and position. Filtering "up" on
    // its own used to lag by a quarter turn and sometimes flip through zero.
    this._rollUp.copy(_Y).lerp(up, this._rollW).normalize();
    const dir = _d2.copy(fwd).applyAxisAngle(up, Math.PI * easeOutCubic(this.lookBackK));
    // On a tight concave bend, draw the boom toward the centre of the
    // ribbon, away from the shoulder which twists up into the camera.
    const limit = clamp(0.5 / Math.max(curvature, 0.01), 2, 3.9);
    const back = this._kartBack = Math.min(limit, this._desiredDist * 0.6, snap ? Infinity : (this._kartBack ?? limit) + dt * 5);
    _rp.copy(m.pos || p.pos).addScaledVector(dir, -back).addScaledVector(up, 3.05);
    if (seg?.prof?.kind === 'flat') {
      const side = _q.crossVectors(up, fwd).normalize();
      _rp.addScaledVector(side, -k.u * clamp((3.9 - back) * 0.12, 0, 0.2));
    }
    _rl.copy(m.pos || p.pos).addScaledVector(dir, back * 0.65 - 1.1).addScaledVector(up, 1.35);
    return this._rollW;
  }
  _guard(cam, pos, look, chest, dt, snap, edge = 0) {
    cam.updateMatrixWorld(true);
    _ndc.copy(chest).project(cam);
    const bad = edge ? (v) => v.z > 1 || v.z < -1 || Math.abs(v.x) > edge || Math.abs(v.y) > edge : (v) => v.z > 1 || v.z < -1 || Math.abs(v.x) > 0.6 || v.y < -0.6 || v.y > 0.7;
    let need = 0;
    if (bad(_ndc)) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; _t.copy(look).lerp(chest, m); cam.lookAt(_t); cam.updateMatrixWorld(true); _ndc.copy(chest).project(cam); if (bad(_ndc)) lo = m; else hi = m; }
      need = hi;
    }
    const k = snap || need > this.guardK ? need : smoothDamp(this.guardK, need, this._gk, 0.25, dt);
    this.guardK = k;
    if (k > 1e-4) { _t.copy(look).lerp(chest, k); cam.lookAt(_t); }
    else cam.lookAt(look);
    cam.updateMatrixWorld(true);
  }
  // What helps the player when something hides Lad (w, 24 December 2026). How covered he is comes from the picture (gfx/cover.js).
  //  - Not mostly covered: nothing at all, however near the piece is.
  //  - MOSTLY COVERED: his darkened shape shows through the piece (gfx/silhouette.js).
  //  - and one or more pieces very close to the lens FILL MOST OF THE SCREEN: the peephole opens in what is that close, and only there.
  // Never: settings.dither / settings.silhouette false, a 'never see-through' limit (level or volume), a board being read.
  // Lad himself is never cut by the peephole (capsule in the shader). With the lens pressed into him (< 0.5 m from his capsule) he
  // fades as one coherent screen door (no alpha blending: he can never be seen through himself).
  _fades(dt, p, camPos, sc) {
    const col = this.collision, fade = this.fade, cover = this.cover;
    // patch the materials of meshes that are not kit-shaded (once per material; kit / static-batch ones already are)
    if ((this._sweepT -= dt) <= 0) { this._sweepT = 1.5; try { fade.sweep(this.ctx.scene || this.ctx.world?.root || this.camera?.parent); } catch (e) { /* ignore */ } }
    const never = this.limits?.seeThrough === 'never';
    // A board in front of Lad must stay readable from its other side.
    // Restore the usual x-ray policy as soon as the reader lets go.
    const reading = this.readView && !this.readView.cancelled;
    const silWant = this.settings.silhouette !== false && !never && !reading;
    if (typeof p.model?.enableSilhouette === 'function' && (!this._silOn || this._silWant !== silWant)) { this._silOn = true; this._silWant = silWant; try { p.model.enableSilhouette(silWant); } catch (e) { /* ignore */ } }
    this._adoptRide(dt, p);
    const chest = _chest.copy(p.pos).addScaledVector(p.mounted?.camUp?.isVector3 ? p.mounted.camUp : _Y, sc);
    const L = camPos.distanceTo(chest), sil = p.model?.silhouette, root = p.model?.root;
    const near = clamp(0.35 * L, 1, 3) * clamp(sc, 1, 1.5); // "very close to the lens"
    // his own up (gravity can turn him)
    const up = p.mounted?.camUp?.isVector3 ? _up.copy(p.mounted.camUp) : p.gravityFrame ? _up.copy(_Y).applyQuaternion(p.gravityFrame.q) : _up.copy(_Y);
    _side.subVectors(p.pos, camPos).cross(up).normalize();
    cover.update(dt, { scene: this.ctx.scene || root?.parent, camera: this.camera, foot: p.pos, up, side: _side, scale: sc, height: clamp((this._heroX?.h || 0) - (p.mounted?.pos ? Math.max(0, p.pos.y - p.mounted.pos.y) : 0), p.height, 1.5 * p.height), near, open: fade.k > 0.02, live: !never && !!root?.visible });
    if (sil?.setFeet) {
      const ride = p.mounted?.pos;
      sil.setFeet(ride && _d.subVectors(ride, p.pos).dot(up) < 0 ? ride : p.pos, up);
      sil.shown = cover.covered;
    }
    this.occluded = cover.hidden > 0;
    const hole = cover.filled && this.settings.dither !== false && !never;
    if (hole) fade.occlude(true);
    const m = p.mounted, heroR = m ? Math.max(1.2, (m.body?.radius || 1) + 0.5) : 0.4 * sc;
    let capR = m ? Math.max(0.6 * sc, (m.body?.radius || 0.8) + 0.25) : 0.6 * sc, capH = m ? Math.max(1.95 * sc, (m.body?.height || 1) + 1.6 * sc) : 1.95 * sc;
    const hb = this._heroB || (this._heroB = { pos: new THREE.Vector3(), height: 1.9, r: 0.6 });
    hb.pos.set(p.pos.x, (m?.pos ? Math.min(m.pos.y, p.pos.y) : p.pos.y), p.pos.z);
    // F6: the capsule fits the hero's real shape (tall hats, antennas, brims, costumes, the mount): measured from the
    // model 4x a second (relative to the feet, so it rides along between measurements)
    const X = this._heroX || (this._heroX = { top: -Infinity, r: 0, h: 0, rr: 0, t: 0 });
    if ((X.t -= dt) <= 0 || !(dt > 0)) {
      X.t = 0.25;
      try { heroExtent(this._extRoots(p), hb.pos.x, hb.pos.z, X); X.h = Number.isFinite(X.top) ? X.top - hb.pos.y : 0; X.rr = X.r; } catch (e) { X.h = 0; X.rr = 0; }
    }
    capH = Math.max(capH, Math.min(X.h + 0.05 * sc, (m ? 8 : 4) * sc));
    capR = Math.max(capR, Math.min(X.rr + 0.05 * sc, (m ? 3 : 1.1) * sc));
    hb.height = capH; hb.r = capR;
    // front clear: a view may ask for whatever stands further in front of him than `frontClear` metres to be taken out of the picture
    const clear = this._clear || (this._clear = { k: 0, keep: 6, floor: 0 });
    if (this.frontClear > 0) { clear.keep = this.frontClear; clear.floor = this.frontFloor ?? p.pos.y; }
    clear.k = clamp(clear.k + (this.frontClear > 0 && !reading ? dt : -dt) / 0.4, 0, 1);
    fade.setSight(camPos, chest, { scale: sc, feetY: hb.pos.y + 0.12 * sc, heroR, coneR: m ? 2.6 : undefined, near: hole && this.settings.nearDissolve !== false && col.postNear(camPos), reach: near, hero: hb, clear });
    // hero near-lens fade: distance from the lens to the hero capsule's surface; one coverage for the whole hero
    const hy = clamp(camPos.y, hb.pos.y + 0.05, hb.pos.y + capH);
    const dSurf = Math.hypot(camPos.x - hb.pos.x, camPos.y - hy, camPos.z - hb.pos.z) - capR;
    const hf = p.isClimbing === true && dSurf > 0.3 ? 1 : clamp((dSurf - 0.05) / 0.45, 0, 1);
    this.heroFade = hf; fade.setHeroFade(hf * hf * (3 - 2 * hf));
    if (!this._alphaReset) { this._alphaReset = true; try { p.setCameraFade?.(1); } catch (e) { /* ignore */ } } // (the old alpha fade, never used now)
    fade.update(dt);
  }
  // F5: maker "camera can't see through" things -> the shader's safe boxes (nothing inside is dithered, no ghost through
  // them) and the lens-blocking boxes of camera blockers (collision.boxes). Rescanned every second (entities come and go,
  // move with $motion: boxes are refreshed from live colliders each frame for the nearest ones).
  _secrets(dt, p) {
    const col = this.collision;
    if ((this._secT = (this._secT ?? 0) - dt) <= 0) {
      this._secT = 1;
      const L = this.ctx.entities || [], out = (this._secList || (this._secList = []));
      out.length = 0;
      for (let i = 0; i < L.length; i++) { const e = L[i]; if (e && e.alive !== false && (e.isCamBlocker || e.camSolid || e.def?.camSolid || e.part?.props?.$camSolid)) out.push(e); }
      col._anySecret = out.some((e) => !e.isCamBlocker);
    }
    const list = this._secList || [];
    if (!list.length) { if (this.fade.safeBoxes.length) this.fade.setSafeBoxes([]); col.boxes.length = 0; return; }
    const view = this._secView || (this._secView = []), lens = col.boxes; view.length = 0; lens.length = 0;
    for (const e of list) {
      if (e.inactive || e.hiddenNow || e.enabledCam === false) continue;
      const b = e._camBox || (e._camBox = { min: new THREE.Vector3(), max: new THREE.Vector3(), lens: false, view: true, d: 0 });
      if (typeof e.camBox === 'function') { if (!e.camBox(b)) continue; }
      else {
        let ok = false; b.min.set(Infinity, Infinity, Infinity); b.max.set(-Infinity, -Infinity, -Infinity);
        for (const c of e.colliders || []) { if (!c || c.enabled === false || !Number.isFinite(c.minX)) continue; ok = true; b.min.min(_q.set(c.minX, c.minY, c.minZ)); b.max.max(_q.set(c.maxX, c.maxY, c.maxZ)); }
        if (!ok) continue;
        b.min.subScalar(0.06); b.max.addScalar(0.06); b.lens = false; b.view = true;
      }
      b.d = Math.max(0, b.min.x - p.pos.x, p.pos.x - b.max.x) ** 2 + Math.max(0, b.min.z - p.pos.z, p.pos.z - b.max.z) ** 2;
      if (b.view) view.push(b);
      if (b.lens) lens.push(b);
    }
    if (view.length > 8) view.sort((a, b) => a.d - b.d);
    if (lens.length > 16) { lens.sort((a, b) => a.d - b.d); lens.length = 16; }
    this.fade.setSafeBoxes(view);
  }
  // the hero's own objects for the capsule fit: the model, the mount being ridden
  _extRoots(p) {
    const r = this._extR || (this._extR = []); r.length = 0;
    if (p.model?.root) r.push(p.model.root);
    if (p.mounted?.object3D && p.mounted.object3D !== p.model?.root) r.push(p.mounted.object3D);
    return r;
  }
  // F5: the mount being ridden and a carried thing draw after the hero's ghosts (silhouette adopt), so the hero's legs
  // inside a kart never ghost over its body
  _adoptRide(dt, p) {
    const sil = p.model?.silhouette; if (!sil?.adopt) return;
    if ((this._rideT = (this._rideT ?? 0) - dt) > 0) return; this._rideT = 0.25;
    const want = new Set();
    if (p.mounted?.object3D) want.add(p.mounted.object3D);
    try { const near = this.ctx.world?.entitiesInRadius?.(p.pos, 3, (x) => x.carriedBy === p && x.object3D); if (near) for (const e of near) want.add(e.object3D); } catch (e) { /* ignore */ }
    for (const o of sil.adopted) if (!want.has(o)) sil.release(o);
    for (const o of want) sil.adopt(o);
  }
  // cramp guard (see update). Cramped = the lens had to come in under max(minDist, 65 % of the wanted distance) because its
  // spot is inside a cliff / thick wall. Every 4th frame while cramped, probe ±8° .. ±70° (smallest angle with room wins)
  // and swing toward it; every 2nd frame while auto yaw turns, probe where it is taking the lens (0.25 / 0.5 s ahead) and hold
  // it if that spot is cramped. Returns { rate (rad/s), hold (suppress auto-align) }.
  _cramp(dt, p, M, alignRate) {
    const col = this.collision, des = this._desiredDist || this.zoomDist, minD = col.minDist(), out = this._cr || (this._cr = { rate: 0, hold: false });
    out.rate = 0; out.hold = false;
    if (M.aimK >= 0.5 || M.flyK >= 0.5 || M.chase || this.indoor || !(des > minD + 1) || this.manualT < 0.4) { this._crampT = 0; this.crampYaw = 0; this._predCramp = false; return out; }
    const lim = Math.max(minD, 0.65 * des), fc = this.follow.focus;
    const rate = (alignRate + this.autoRate) * 0.5; // where the (smoothed) auto yaw is heading
    if (Math.abs(rate) > 0.05 && this.clipDist >= lim) {
      if ((this._crampPred = (this._crampPred || 0) - 1) <= 0) {
        this._crampPred = 2;
        this._predCramp = col.los(fc, this._dirFor(this.yaw + rate * 0.25, this.pitchEff, _d2), des) < lim || col.los(fc, this._dirFor(this.yaw + rate * 0.5, this.pitchEff, _d2), des) < lim;
      }
    } else this._predCramp = false;
    out.hold = !!this._predCramp;
    const room = Math.min(this.clipDist, this.neutralDist ?? this.clipDist);
    if (room >= lim - 0.05) { this._crampT = 0; this.crampYaw = 0; return out; }
    out.hold = true; this._crampT += dt;
    if (this._crampT > 0.1 && (this._crampScan -= 1) <= 0) {
      this._crampScan = 4; let best = 0, bestD = room + 0.8;
      for (const a of CRAMP_YAWS) {
        const d = col.los(fc, this._dirFor(this.yaw + a, this.pitchEff, _d2), des);
        if (d >= 0.9 * des) { best = a; break; }
        if (d > bestD) { bestD = d; best = a; }
      }
      this.crampYaw = best;
    }
    if (this.crampYaw) out.rate = Math.sign(this.crampYaw) * Math.min(CRAMP_RATE, 0.4 + Math.abs(this.crampYaw) * 2);
    return out;
  }
  // ---------------------------------------------------------------- boss framing (kept from W7, rate-based now)
  _isBoss(e) {
    if (e.isBoss || e.def?.boss) return true;
    if (e._camBoss === undefined) { const t = (e.def || this.ctx.registry?.getDef?.(e.part?.type))?.tags || []; e._camBoss = t.includes('boss') || t.includes('miniboss'); }
    return e._camBoss;
  }
  _bossFrame(dt, p, mode) {
    if ((this._bossScan = (this._bossScan || 0) - dt) <= 0) {
      this._bossScan = 0.25; let best = null, bd = 40 * 40;
      const L = this.ctx.entities || [];
      for (let i = 0; i < L.length; i++) {
        const e = L[i]; if (!e?.isActor || !this._isBoss(e) || e.alive === false || e.dead || e.dying || !e.pos || e._act === 2 || e.noBossFrame) continue;
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = e; }
      }
      this._boss = best;
    }
    const e = this._boss, cam = this.camera;
    let live = e && e.alive !== false && !e.dead && !e.dying && mode === 'follow' && !p.dead && !this.ctx.cutscene;
    if (live && !this.ctx.bossBar?.visible && !e._waveRun && (e.pos.x - p.pos.x) ** 2 + (e.pos.z - p.pos.z) ** 2 > 18 * 18) live = false;
    this.bossT = live ? 1 : 0;
    let wantPitch = 0, wantLift = 0, rate = 0;
    if (live && cam) {
      const h = e.body?.height ?? 2, by = e.pos.y + h * 0.6;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, dh = Math.hypot(dx, dz) || 1;
      const rise = by - (p.pos.y + 1.2);
      if (rise > 1.5) {
        const ang = Math.atan2(rise, dh + this.clipDist * Math.cos(this.pitch));
        const halfV = (cam.fov * DEG) * 0.5 * 0.7;
        wantPitch = -clamp(ang - halfV + this.pitch, 0, this.pitch - this.level.pitchMin + 15 * DEG);
        wantLift = clamp(rise * 0.25, 0, 2.5);
      }
      const yawTo = Math.atan2(dx, dz), diff = wrap(yawTo - this.yaw), edge = (cam.fov * DEG * (cam.aspect || 1.6)) * 0.5 * 0.55;
      if (Math.abs(diff) > edge && dh > 2.5) rate = Math.sign(diff) * 1.8 * Math.min(1, (Math.abs(diff) - edge) * 2);
    }
    this.bossPitch = smoothDamp(this.bossPitch, wantPitch, this._bp, 0.35, dt);
    this.bossLift = smoothDamp(this.bossLift, wantLift, this._bl, 0.35, dt);
    return rate;
  }
  dispose() { this.cover.dispose(); try { this.fade.dispose(); } catch (e) { /* ignore */ } try { this._unsub?.(); } catch (e) { /* ignore */ } this.volumes.clear(); }
}

// classify is re-exported for HUD / tests
export { classify };

export function attachCameraHints(camera, ctx) {
  if (!camera || typeof camera !== 'object') return camera;
  if (typeof camera.hint === 'function' && typeof camera.clearHint === 'function') return camera;
  const vol = new Volumes({ ctx, manualT: 99, yaw: 0, presetDist: 9, camera: null });
  camera.hint = (h) => vol.push(h);
  camera.clearHint = (id) => vol.pop(id);
  camera.hints = () => vol.all();
  camera.topHint = () => vol.pickTop();
  return camera;
}
