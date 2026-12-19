// Wave 4K hook (CONTRACTS3.md 21): per-World player view profile, filled by the view kit (src/kits/view/**). A leaf module (app chunk):
// the view kit sets it at install, PlayerController calls applyViewProfile() at ONE site (the end of _wish), so without a profile
// nothing changes (the call returns at once).
//
//   setViewProfile(ctx, profile | null)    profile = { id, wish(player, w, move, cam) }   (stored on ctx.viewProfile: a World
//                                          rebuild starts clean, two Worlds never share one)
//   getViewProfile(ctx) -> profile | null
//   applyViewProfile(player, w, move, cam) w = {x, z, mag} (world-space unit wish + 0..1 magnitude, camera-relative, side2d lane
//                                          already applied); move = the raw input.move {x, z}; cam = ctx.camera. The profile edits
//                                          `w` in place (e.g. side-scroller: keep the lane axis; top-down: screen-fixed axes).
//                                          Errors are logged once and the profile is dropped.
// k1_view: the two movement shapes the view kit uses (pure, exported for tests; the kit's profile picks one per frame):
//   sideWish(w, move, axisYaw)            2D: only screen left / right counts (input.move.x), mapped onto the lane axis
//                                          (sin a, cos a) = screen right of a side-on camera; up / down alone = no run
//                                          (climbing and doors read input.move themselves). A diagonal key pair still runs
//                                          at full speed. Returns w.
//   topWish(w, move, viewYaw, eight)      top-down: screen-fixed axes (up = away from the top-down camera whose yaw is
//                                          viewYaw), never the live camera yaw; eight = snap to 8 directions. Returns w.
export function setViewProfile(ctx, profile) { if (ctx) ctx.viewProfile = profile && typeof profile.wish === 'function' ? profile : null; return ctx?.viewProfile || null; }
export const getViewProfile = (ctx) => ctx?.viewProfile || null;
export function applyViewProfile(player, w, move, cam) {
  const vp = player?.ctx?.viewProfile; if (!vp) return w;
  try { vp.wish(player, w, move, cam); } catch (e) { console.error('[viewProfile] ' + (vp.id || 'profile'), e); player.ctx.viewProfile = null; }
  return w;
}
const Q8 = Math.PI / 4;
export function sideWish(w, move, axisYaw) {
  const x = +move?.x || 0, ax = Math.abs(x);
  if (ax < 0.2) { w.x = 0; w.z = 0; w.mag = 0; return w; }
  const s = x > 0 ? 1 : -1; w.x = Math.sin(axisYaw) * s; w.z = Math.cos(axisYaw) * s; w.mag = Math.min(1, ax * 1.42);
  return w;
}
export function topWish(w, move, viewYaw, eight = true) {
  const mx = +move?.x || 0, mz = +move?.z || 0, mag = Math.min(1, Math.hypot(mx, mz));
  if (mag < 0.08) { w.x = 0; w.z = 0; w.mag = 0; return w; }
  const fx = Math.sin(viewYaw), fz = Math.cos(viewYaw), rx = -fz, rz = fx;
  let a = Math.atan2(rx * mx + fx * mz, rz * mx + fz * mz);
  if (eight) a = Math.round(a / Q8) * Q8;
  w.x = Math.sin(a); w.z = Math.cos(a); w.mag = eight ? Math.min(1, mag * 1.42) : mag;
  return w;
}
