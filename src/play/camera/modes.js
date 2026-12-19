// Wave 1 Camera stream. Camera modes (camera.md section 8): table, resolution from the hero state, smooth blending.
//
// resolveMode(rig, p) -> effective state mode: requested (setMode) > vehicle (flight / kart / mount) > aim > battle > swim
//   (underwater / blob) > climb (ladder / net / pole / rope / bars) > follow. Authored modes (fixed, rail, side2d, topdown)
//   come from hints / cam_volume (volumes.js), not from here.
// new ModeBlend(); blend.update(dt, mode, rig, p) -> M = blended parameters:
//   { dist (m, absolute, after preset), pitch (rest pitch rad or null), fov (deg), side, up, hSmooth, aheadK, align (bool),
//     alignK, vFollow (bool), chase ('craft'|'kart'|'climb'|null), chaseK (0..1), manualPitch (bool) }
// Each mode's weight moves 0 <-> 1 over the ENTERED mode's blend time; parameters are weight-averaged (smoothstep weights)
// so every transition is continuous (no pops).
import { clamp, smoothstep, DEG } from './springs.js';
import { climbKindOf, swimKindOf } from './follow.js';

export const MODE_TABLE = {
  follow: { blend: 0.3, side: 0, up: 0, hSmooth: 0.08, aheadK: 1, align: 1, alignK: 1 },
  aim: { blend: 0.15, dist: 3.5, fov: 50, side: 0.9, up: 0.35, hSmooth: 0.02, aheadK: 0.15, align: 0, alignK: 0 },
  mount: { blend: 0.3, distAdd: 2.5, pitchAdd: 3 * DEG, up: 0.5, hSmooth: 0.06, aheadK: 1, align: 1, alignK: 1.5 },
  flight: { blend: 0.3, fov: 64, up: 1.4, hSmooth: 0.02, aheadK: 0.2, align: 0, alignK: 0, vFollow: 1, chase: 'craft' },
  kart: { blend: 0.25, dist: 6.5, pitch: 14 * DEG, fov: 66, up: 0.6, hSmooth: 0.02, aheadK: 0.3, align: 0, alignK: 0, chase: 'kart' },
  swim: { blend: 0.4, dist: 7, fov: 62, up: 0, hSmooth: 0.08, aheadK: 0.6, align: 1, alignK: 0.55, vFollow: 1 },
  climb: { blend: 0.35, dist: 8, pitch: 12 * DEG, fov: 60, up: 0, hSmooth: 0.08, aheadK: 0, align: 0, alignK: 0, chase: 'climb' },
  battle: { blend: 0.5, dist: 9, fov: 45, up: 0, hSmooth: 0.08, aheadK: 0, align: 0, alignK: 0 },
};
const KEYS = Object.keys(MODE_TABLE);

export function isKart(m, ctx, req) {
  if (!m) return false;
  if (req === 'kart') return true;
  const cls = m.vclass || m.vehicleClass || m.handling || m.kind || m.def?.vehicleClass || m.def?.class || m.rec?.class;
  return m.isKart === true || cls === 'kart' || cls === 'drift_kart' || !!(ctx?.race?.active && !m.isCraft && !m.isMount);
}
export function resolveMode(rig, p) {
  const req = rig.requestedMode, ctx = rig.ctx, m = p?.mounted;
  if (req === 'battle' || ctx.battle?.active) return 'battle';
  if (m?.isCraft || (req === 'flight' && m)) return 'flight';
  if (req === 'aim' || ctx.aim?.active || (rig.autoAim === true && rig.aimHeld && ctx.equipment?.active && !p?.dead)) return 'aim';
  if (m && isKart(m, ctx, req)) return 'kart';
  if (m) return 'mount'; // creatures, cars, boats: chase framing a little farther back
  if (p && (p.state === 'swim' || p.isSwimming === true) && swimKindOf(p) === 'under') return 'swim';
  if (p && climbKindOf(p)) return 'climb';
  if (req === 'swim' || req === 'climb') return req;
  return 'follow';
}

export class ModeBlend {
  constructor() { this.w = Object.fromEntries(KEYS.map((k) => [k, k === 'follow' ? 1 : 0])); this.mode = 'follow'; this.M = {}; }
  snap(mode) { for (const k of KEYS) this.w[k] = k === mode ? 1 : 0; this.mode = mode; }
  update(dt, mode, rig, p) {
    if (!MODE_TABLE[mode]) mode = 'follow';
    this.mode = mode;
    const rate = dt / Math.max(0.02, MODE_TABLE[mode].blend);
    for (const k of KEYS) this.w[k] = clamp(this.w[k] + (k === mode ? rate : -rate), 0, 1);
    const preset = rig.presetDist, presetPitch = rig.presetPitch, baseFov = rig.settings.fov || 60;
    const m = p?.mounted;
    let tw = 0; const M = this.M;
    M.dist = 0; M.fov = 0; M.side = 0; M.up = 0; M.hSmooth = 0; M.aheadK = 0; M.align = 0; M.alignK = 0; M.vFollow = 0; M.chaseK = 0; M.chase = null;
    let pitchW = 0, pitchSum = 0, best = 0;
    for (const k of KEYS) {
      const w = smoothstep(this.w[k]); if (w <= 0) continue; tw += w;
      const T = MODE_TABLE[k];
      let dist = T.dist ?? preset; if (T.distAdd) dist = preset + T.distAdd;
      if (k === 'flight') dist = Math.max(9.5, preset) + 1.5 * (m?.body?.radius ?? 1);
      let fov = T.fov != null ? T.fov + (baseFov - 60) : baseFov;
      if (k === 'flight' && p) { const cs = Math.hypot(p.vel.x, p.vel.y, p.vel.z); fov += clamp((cs - 14) * 0.5, 0, 14); }
      if (k === 'kart' && p) { const cs = Math.hypot(p.vel.x, p.vel.z); fov += clamp((cs - 8) * 0.6, 0, 10) + (m?.boosting || m?.boostT > 0 ? 6 : 0); }
      let pitch = T.pitch ?? null;
      if (k === 'follow' || k === 'mount' || k === 'swim') pitch = presetPitch + (T.pitchAdd || 0);
      if (k === 'climb') { const ck = climbKindOf(p); pitch = ck === 'pole' || ck === 'rope' ? 18 * DEG : ck === 'bars' ? -5 * DEG : 12 * DEG; }
      if (k === 'flight') pitch = clamp(12 * DEG + (m?.pitch ?? 0) * 0.55, -25 * DEG, 50 * DEG);
      M.dist += dist * w; M.fov += fov * w; M.side += T.side * w; M.up += T.up * w; M.hSmooth += T.hSmooth * w; M.aheadK += T.aheadK * w;
      M.align += T.align * w; M.alignK += T.alignK * w; M.vFollow += (T.vFollow || 0) * w;
      if (pitch != null) { pitchSum += pitch * w; pitchW += w; }
      if (T.chase && w > best) { best = w; M.chase = T.chase; M.chaseK = w; }
    }
    tw = tw || 1;
    for (const k of ['dist', 'fov', 'side', 'up', 'hSmooth', 'aheadK', 'align', 'alignK', 'vFollow']) M[k] /= tw;
    M.chaseK /= tw;
    M.pitch = pitchW > 0 ? pitchSum / pitchW : null;
    M.align = M.align > 0.5; M.vFollow = M.vFollow > 0.5;
    M.aimK = smoothstep(this.w.aim); M.flyK = smoothstep(this.w.flight); M.mountK = smoothstep(this.w.mount); M.kartK = smoothstep(this.w.kart);
    return M;
  }
}
