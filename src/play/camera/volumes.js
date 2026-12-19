// Wave 1 Camera stream. Authored camera: hints (CONTRACTS3 section 9), cam_volume shots, the Glance (camera.md 9.1 / 9.3).
//
// Hint = { mode: 'hintYaw'|'tilt'|'zoom'|'lookAt'|'fixed'|'rail'|'side2d'|'topdown'|'tower', priority:0, blend:0.6 (s, 0 = cut),
//          yaw?: deg, pitch?: deg, dist?: m, fov?: deg, strength?: 0..1 (0.7), pos?: [x,y,z] (fixed camera spot),
//          (pos as a Vector3 is LIVE: kept by reference, the owner may move it every frame; or rig.updateHint(id, {pos, target}))
//          target?: name | [x,y,z] | entity | Vector3, track?: '<path_track name>', pts?: [[x,y,z]...] (rail, world),
//          lead?: m (rail, 1.5), dolly?: m (fixed, <= 2), outward?: bool (tower), centre?: [x,y,z] (tower axis),
//          allowManual?: 'full'|'limited'|'none' | bool (default per mode), size?: m^3 (ties -> smaller wins), source? }
// Highest priority wins (ties: smaller `size`, then newest). Popping blends back over the hint's `blend`.
// F5 limits (maker camera control; any mode, and mode 'limits' = only limits, the normal camera otherwise):
//   yawRange?: deg (the camera yaw stays within ±yawRange of limitYaw ?? yaw), pitchMin? / pitchMax?: deg, distMin? / distMax?:
//   m, seeThrough?: 'auto' | 'never' (no dither, no silhouette, the lens never looks through walls while it is on).
//   Unlike the shot itself, limits of EVERY active hint apply (intersected; yaw: the highest priority range), so a limits
//   volume works under any other shot. volumes.update() publishes them as out.limits (null when none).
// volumes.update(dt, rig, p) -> V (see `out` below), consumed by CameraRig.
// Glance: volumes.glance(target, {seconds:1.6, blend:0.4, freeze:false}) -> true when queued / shown; cancelGlance().
import * as THREE from 'three';
import { MASK } from '../../core/constants.js';
import { partGroups } from '../../core/LevelStore.js';
import { makePath } from '../../motion/Path.js';
import { clamp, wrap, smoothstep, DEG } from './springs.js';

export const VOLUME_MODES = ['hintYaw', 'tilt', 'zoom', 'lookAt', 'fixed', 'rail', 'side2d', 'topdown', 'tower', 'limits'];
const OWN_POSE = new Set(['fixed', 'rail']);
const OWN_YAW = new Set(['side2d', 'topdown', 'lookAt', 'tower']);
const MANUAL_DEFAULT = { hintYaw: 'full', tilt: 'full', zoom: 'full', lookAt: 'limited', fixed: 'none', rail: 'limited', side2d: 'none', topdown: 'none', tower: 'limited', limits: 'full' };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3();

let _hid = 1;
const arr3 = (a) => (Array.isArray(a) && a.length >= 3 && a.every((x) => Number.isFinite(+x)) ? new THREE.Vector3(+a[0], +a[1], +a[2]) : a?.isVector3 ? a.clone() : null);
const fin = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? d : +v);

export function normalizeHint(h) {
  if (!h || typeof h !== 'object') return null;
  const mode = VOLUME_MODES.includes(h.mode) ? h.mode : null; if (!mode) return null;
  let am = h.allowManual;
  am = am === true ? 'full' : am === false ? 'none' : ['full', 'limited', 'none'].includes(am) ? am : MANUAL_DEFAULT[mode];
  return {
    ...h, mode, allowManual: am, priority: fin(h.priority, 0), blend: clamp(fin(h.blend, 0.6), 0, 3),
    yaw: h.yaw == null ? null : fin(h.yaw, 0) * DEG, pitch: h.pitch == null ? null : clamp(fin(h.pitch, 22), -25, 80) * DEG,
    dist: h.dist == null ? null : clamp(fin(h.dist, 9), 2, 60), fov: h.fov == null ? null : clamp(fin(h.fov, 60), 30, 90),
    strength: clamp(fin(h.strength, 0.7), 0, 1), lead: clamp(fin(h.lead, 1.5), -5, 5), dolly: clamp(fin(h.dolly, 0), 0, 2),
    pos: h.pos?.isVector3 ? h.pos : arr3(h.pos), centre: arr3(h.centre), size: fin(h.size, Infinity), // a Vector3 pos is kept by reference: a live camera spot (fx_pingpong)
    yawRange: h.yawRange == null || !(+h.yawRange > 0) || +h.yawRange >= 180 ? null : clamp(+h.yawRange, 0, 179) * DEG,
    limitYaw: h.limitYaw == null ? null : fin(h.limitYaw, 0) * DEG,
    pitchMin: h.pitchMin == null || h.pitchMin === '' ? null : clamp(fin(h.pitchMin, -25), -60, 85) * DEG,
    pitchMax: h.pitchMax == null || h.pitchMax === '' ? null : clamp(fin(h.pitchMax, 75), -60, 85) * DEG,
    distMin: h.distMin == null || !(+h.distMin > 0) ? null : clamp(+h.distMin, 1, 60),
    distMax: h.distMax == null || !(+h.distMax > 0) ? null : clamp(+h.distMax, 1, 60),
    seeThrough: h.seeThrough === 'never' || h.seeThrough === false ? 'never' : 'auto',
  };
}

// resolve a target spec to a world point (out), or null
export function targetPoint(ctx, target, out = new THREE.Vector3()) {
  if (!target) return null;
  if (target.isVector3) return out.copy(target);
  if (Array.isArray(target)) { const v = arr3(target); return v ? out.copy(v) : null; }
  if (typeof target === 'object' && target.pos?.isVector3) return out.set(target.pos.x, target.pos.y + 1, target.pos.z);
  if (typeof target !== 'string') return null;
  const name = target.trim(); if (!name) return null;
  let n = 0; out.set(0, 0, 0);
  const g = ctx.rules?.groups?.get?.(name);
  const list = g && (g.size || g.length) ? [...g] : (ctx.entities || []).filter((e) => e?.part && (e.part.props?.name === name || partGroups(e.part).includes(name)));
  for (const e of list) { if (!e?.pos || e.inactive && list.length > 1) continue; out.add(e.pos); n++; }
  if (!n) return null;
  out.multiplyScalar(1 / n); out.y += 1; return out;
}
function findPath(ctx, h) {
  if (h._path !== undefined) return h._path;
  let path = null;
  try {
    if (Array.isArray(h.pts) && h.pts.length >= 2) path = makePath({ pts: h.pts });
    else if (h.track) {
      const e = (ctx.entities || []).find((x) => x?.part && (x.part.type === 'path_track' || x.isPathTrack) && (x.part.props?.name === h.track || x.name === h.track));
      if (e?.path?.nearest && e.path.at) path = e.path;
      else if (typeof e?.getPath === 'function') path = e.getPath();
      else if (e && Array.isArray(e.part.props?.pts)) {
        const c = Math.cos(e.yaw || 0), s = Math.sin(e.yaw || 0);
        path = makePath({ pts: e.part.props.pts.map((q) => [e.pos.x + q[0] * c + q[2] * s, e.pos.y + q[1], e.pos.z - q[0] * s + q[2] * c]), closed: !!e.part.props.closed });
      }
      if (!path && ctx.motion?.track) path = ctx.motion.track(h.track) || null;
    }
  } catch (e) { path = null; }
  if (path && !(typeof path.nearest === 'function' && typeof path.at === 'function')) path = null;
  h._path = path; return path;
}

export class Volumes {
  constructor(rig) {
    this.rig = rig; this.list = []; this.fading = []; this.top = null; this.glanceQ = []; this.glanceCool = 0; this.glanceId = 0;
    this.lookOff = { yaw: 0, pitch: 0, idle: 0 }; this.prevTopId = 0; this.cutFrame = false;
    this._lim = { yawC: 0, yawR: null, pitchMin: -Infinity, pitchMax: Infinity, distMin: 0, distMax: Infinity, seeThrough: 'auto', w: 0 };
    this.out = { limits: null, yawOwn: null, pitchOwn: null, distOwn: null, fovOwn: null, pose: null, yawRate: 0, tilt: null, allowManual: 'full', lookShift: 0, lookPt: null, top: null, lane: null };
    this._yo = { yaw: 0, st: 0.2, maxSpeed: 3 }; this._po = { pitch: 0 }; this._do = { dist: 0, w: 0 }; this._fo = { fov: 0, w: 0 };
    this._pose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), w: 0, has: false }; this._poseFrom = { pos: new THREE.Vector3(), look: new THREE.Vector3(), w: 0, has: false }; this._lookPt = new THREE.Vector3();
  }
  push(h) { const n = normalizeHint(h); if (!n) return 0; n.id = _hid++; n.seq = n.id; n.w = 0; this.list.push(n); return n.id; }
  pop(id, blend) {
    if (id == null) { for (const h of this.list) this._fadeOut(h); this.list.length = 0; return true; }
    const i = this.list.findIndex((h) => h.id === id); if (i < 0) return false;
    const h = this.list[i]; this.list.splice(i, 1); if (blend != null) h.blend = blend; this._fadeOut(h); return true;
  }
  _fadeOut(h) { if (h.w > 0) this.fading.push(h); }
  all() { return this.list.slice(); }
  clear() { this.list.length = 0; this.fading.length = 0; this.glanceQ.length = 0; }
  pickTop() {
    let b = null;
    for (const h of this.list) {
      if (h.enabled === false) continue;
      if (!b || h.priority > b.priority || (h.priority === b.priority && (h.size < b.size || (h.size === b.size && h.seq > b.seq)))) b = h;
    }
    return b;
  }
  // ---------- glance (rule action cameraHint) ----------
  glance(target, o = {}) {
    if (this.glanceQ.length >= 2) return false;
    this.glanceQ.push({ target, seconds: clamp(fin(o.seconds, 1.6), 0.3, 6), blend: clamp(fin(o.blend, 0.4), 0, 2), freeze: !!o.freeze });
    return true;
  }
  cancelGlance(blend = 0.25) { if (this.glanceId) { this.pop(this.glanceId, blend); this.glanceId = 0; this._endFreeze(); } }
  _endFreeze() { if (this._froze) { this._froze = false; try { this.rig.ctx.paused = false; } catch (e) {} this.rig.letterbox = 0; } }
  _glanceStep(dt, rig, p) {
    this.glanceCool -= dt;
    if (this.glanceId) {
      const h = this.list.find((x) => x.id === this.glanceId);
      if (!h) { this.glanceId = 0; this._endFreeze(); }
      else if ((h._hold -= dt) <= -h.blend) { this.pop(h.id); this.glanceId = 0; this._endFreeze(); }
      else if (this._froze && (h._freezeT = (h._freezeT || 0) + dt) > 3) this._endFreeze();
      return;
    }
    if (!this.glanceQ.length || this.glanceCool > 0) return;
    const g = this.glanceQ.shift();
    const pt = targetPoint(rig.ctx, g.target, _t); if (!pt) return;
    this.glanceCool = 5;
    // already on screen (middle 70 %) and unoccluded: just a sparkle ping
    const cam = rig.camera;
    if (cam) {
      cam.updateMatrixWorld?.(); _v.copy(pt).project(cam);
      if (_v.z < 1 && Math.abs(_v.x) < 0.7 && Math.abs(_v.y) < 0.7) {
        let occ = null; _w.copy(pt).sub(cam.position); const L = _w.length();
        try { occ = rig.ctx.world?.raycast?.(cam.position, _w, Math.max(0.1, L - 0.5), MASK.SOLID, { skipOneWay: true }); } catch (e) { occ = null; }
        if (!occ) { try { rig.ctx.particles?.burst?.('star', pt.clone(), { count: 10 }); rig.ctx.audio?.play?.('sparkle', { pos: pt.clone() }); } catch (e) {} return; }
      }
    }
    this.glanceId = this.push({ mode: 'lookAt', priority: 1e6, blend: g.blend, allowManual: 'none', target: pt.clone(), strength: 1, _glance: true });
    const h = this.list.find((x) => x.id === this.glanceId); if (h) { h._hold = g.seconds; h._glance = true; }
    if (g.freeze) { this._froze = true; try { rig.ctx.paused = true; } catch (e) {} rig.letterbox = 1; }
  }
  // ---------- per frame ----------
  update(dt, rig, p) {
    this._glanceStep(dt, rig, p);
    const o = this.out; o.yawOwn = o.pitchOwn = o.distOwn = o.fovOwn = o.pose = o.poseFrom = o.tilt = o.lookPt = o.lane = null; o.yawRate = 0; o.lookShift = 0; o.allowManual = 'full'; o.cut = false;
    const top = this.pickTop();
    if ((top?.id || 0) !== this.prevTopId) {
      // a new shot: the previous one fades (its weight runs down over the NEW shot's blend unless it was popped with its own)
      for (const h of this.list) if (h !== top && h.w > 0 && !this.fading.includes(h)) this.fading.push(h);
      if (top && top.blend === 0 && (top.source !== 'level' || !this.top || this.top.blend===0)) o.cut = true;
      if (!top && this.top && this.top.blend === 0) o.cut = true;
      this.prevTopId = top?.id || 0; this.lookOff.yaw = this.lookOff.pitch = 0;
    }
    this.top = top; o.top = top;
    if (top) top.w = top.blend > 0 ? clamp(top.w + dt / top.blend, 0, 1) : 1;
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const h = this.fading[i]; if (h === top) { this.fading.splice(i, 1); continue; }
      h.w = h.blend > 0 ? h.w - dt / h.blend : 0; if (h.w <= 0) { h.w = 0; this.fading.splice(i, 1); }
    }
    const H = p ? _v.set(p.pos.x, p.pos.y + 1.2 * (p.scale || 1), p.pos.z) : null;
    const apply = (h, w) => this._apply(h, w, rig, p, H, o, h === top);
    for (const h of this.fading) apply(h, smoothstep(h.w));
    if (top) apply(top, smoothstep(top.w));
    if (top) o.allowManual = top.allowManual;
    o.limits = this._limits();
    return o;
  }
  // F5: limits of every active hint, intersected (see header). Hints that are fading out no longer limit.
  _limits() {
    const L = this._lim; let any = false, yp = -Infinity;
    L.yawR = null; L.pitchMin = -Infinity; L.pitchMax = Infinity; L.distMin = 0; L.distMax = Infinity; L.seeThrough = 'auto'; L.w = 0;
    for (const h of this.list) {
      if (h.enabled === false || h._glance) continue;
      if (h.yawRange != null && h.priority >= yp) { yp = h.priority; L.yawR = h.yawRange; L.yawC = h.limitYaw ?? h.yaw ?? 0; any = true; }
      if (h.pitchMin != null) { L.pitchMin = Math.max(L.pitchMin, h.pitchMin); any = true; }
      if (h.pitchMax != null) { L.pitchMax = Math.min(L.pitchMax, h.pitchMax); any = true; }
      if (h.distMin != null) { L.distMin = Math.max(L.distMin, h.distMin); any = true; }
      if (h.distMax != null) { L.distMax = Math.min(L.distMax, h.distMax); any = true; }
      if (h.seeThrough === 'never') { L.seeThrough = 'never'; any = true; }
      L.w = Math.max(L.w, h.w);
    }
    if (!any) return null;
    if (L.pitchMin > L.pitchMax) L.pitchMax = L.pitchMin;
    if (L.distMin > L.distMax) L.distMax = L.distMin;
    return L;
  }
  _apply(h, w, rig, p, H, o, isTop) {
    if (w <= 0 || !H) return;
    const m = h.mode;
    if (m === 'hintYaw' && h.yaw != null) {
      const gate = clamp((rig.manualT - 4) / 1, 0, 1);
      o.yawRate += 1.4 * h.strength * Math.sin(wrap(h.yaw - rig.yaw)) * gate * w;
    }
    if ((m === 'tilt' || m === 'zoom') && h.pitch != null) o.tilt = { pitch: h.pitch, k: h.strength * w };
    if (m === 'zoom' || OWN_YAW.has(m)) {
      if (h.dist != null) o.distOwn = { dist: h.dist, w };
      if (h.fov != null) o.fovOwn = { fov: h.fov, w };
    }
    if (!isTop && !OWN_POSE.has(m)) return; // owning yaw shots: only the winner drives yaw (on exit the yaw simply stays)
    if (m === 'side2d') {
      const a = h.yaw ?? 0; o.yawOwn = { yaw: a + Math.PI / 2, st: Math.max(0.12, (h.source==='level'?0.65:h.blend) / 3) };
      o.pitchOwn = { pitch: h.pitch ?? 6 * DEG }; if (h.dist == null) o.distOwn = { dist: 11, w }; if (h.fov == null) o.fovOwn = { fov: 50, w };
      o.lane = { mode: h.lane || 'line', axisYaw: a, origin: h.source?.pos || null, source: h.source || null };
    } else if (m === 'topdown') {
      o.yawOwn = { yaw: h.yaw ?? rig.yaw, st: Math.max(0.12, (h.source==='level'?0.65:h.blend) / 3) }; o.pitchOwn = { pitch: h.pitch ?? 72 * DEG };
      if (h.dist == null) o.distOwn = { dist: 14, w }; if (h.fov == null) o.fovOwn = { fov: 50, w };
    } else if (m === 'tower') {
      const C = h.centre || h.source?.pos; if (C) { let yaw = Math.atan2(C.x - H.x, C.z - H.z); if (h.outward) yaw += Math.PI; if (Math.hypot(C.x - H.x, C.z - H.z) > 0.5) o.yawOwn = { yaw, st: Math.max(0.12, h.blend / 3) }; }
    } else if (m === 'lookAt') {
      const T = targetPoint(rig.ctx, h.target, _w);
      if (T) {
        const dx = T.x - H.x, dz = T.z - H.z, s = Math.hypot(dx, dz);
        if (s > 0.8) o.yawOwn = { yaw: Math.atan2(dx, dz), st: Math.max(0.08, h.blend / 3) * (h._glance ? 1 : 1 / Math.max(0.3, h.strength)) };
        o.pitchOwn = { pitch: clamp(16 * DEG - Math.atan2(T.y - H.y, Math.max(1, s)) * 0.6, -20 * DEG, 55 * DEG) };
        if (h.dist == null) o.distOwn = { dist: rig.presetDist + clamp(s * 0.25 - 1, 0, 8), w };
        o.lookPt = this._lookPt.copy(T); o.lookShift = (h._glance ? 0.45 : 0.25) * w;
      }
    } else if (OWN_POSE.has(m)) {
      const P = isTop ? this._pose : this._poseFrom;
      if (m === 'fixed' && h.pos) {
        P.pos.copy(h.pos);
        if (h.dolly > 0) { _t.copy(H).sub(h.pos); const L = _t.length(); if (L > 0.1) P.pos.addScaledVector(_t, Math.min(h.dolly, Math.max(0, L - 4)) / L); }
      } else if (m === 'rail') {
        const path = findPath(rig.ctx, h);
        if (!path) return;
        const n = path.nearest(H); let s = (n?.s ?? 0) + h.lead;
        if (!path.closed) s = clamp(s, 0, path.length); else s = ((s % path.length) + path.length) % path.length;
        path.at(s, P.pos);
        if (h.height) P.pos.y += +h.height || 0;
      } else return;
      const T = h.target ? targetPoint(rig.ctx, h.target, _w) : null;
      P.look.copy(T || H); P.w = w; P.shot=h; P.has = true;
      if (isTop && h.fov != null) o.fovOwn = { fov: h.fov, w }; // W4K: authored shots (fixed / rail) honour their lens too
      if (isTop) o.pose = P; else o.poseFrom = P;
    }
  }
}
