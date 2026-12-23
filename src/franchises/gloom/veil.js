// The Veil (gloom signature mechanic, "Veil-lite" from IDEAS 4.1).
// Every level part may carry props.veil = 'waking' | 'veil' | 'both' (default both). The level starts in the Waking world.
// Ringing a gloom_veil_bell or walking through a gloom_moon_gate flips the world: parts tagged 'veil' appear (visible + colliders),
// parts tagged 'waking' vanish; gloom ghosts read veilOn(ctx) to become bolder. Bells may limit the flip to a radius (props.radius, 0 = level).
// A colour grade (fog / background tint) tweens toward green-violet while the Veil is up.
// Works for ANY part type (other franchises' too) because it toggles entity.object3D.visible and entity.colliders[].enabled.
import * as THREE from 'three';
import { rewindTable } from '../../play/rewindOrder.js';

const STATE = rewindTable(new WeakMap());
const VEIL_FOG = new THREE.Color(0x3b5a4a), VEIL_BG = new THREE.Color(0x1e2a3a);
const _c = new THREE.Color();

function st(ctx) {
  let s = STATE.get(ctx);
  if (!s) { s = { on: false, inited: false, k: 0, fog0: null, bg0: null, region: null, listeners: new Set(), lastFlip: -9 }; STATE.set(ctx, s); }
  return s;
}
export const veilOn = (ctx) => !!(ctx && STATE.get(ctx)?.on);
export const veilTagOf = (e) => { const v = e?.part?.props?.veil ?? e?.veilTag; return v === 'veil' || v === 'waking' ? v : 'both'; };
export function onVeil(ctx, fn) { const s = st(ctx); s.listeners.add(fn); return () => s.listeners.delete(fn); }

function applyTo(e, on) {
  const tag = veilTagOf(e); if (tag === 'both') return;
  const show = tag === 'veil' ? on : !on;
  if (e.object3D) e.object3D.visible = show;
  if (Array.isArray(e.colliders)) for (const c of e.colliders) if (c) c.enabled = show;
  e.veilHidden = !show;
  try { e.onVeil?.(on, show); } catch (err) {}
}

// call from any gloom entity's update; the first call per ctx applies the initial (Waking) state to every tagged part
export function veilInit(ctx) {
  let s = st(ctx);
  const t = ctx.time ?? 0;
  if (s.inited && t + 0.05 < (s.seen ?? 0)) { veilReset(ctx); s = st(ctx); } // level restarted (ctx.time went back)
  s.seen = t;
  if (s.inited) return s; s.inited = true;
  for (const e of ctx.entities || []) if (e && e.alive !== false) applyTo(e, s.on);
  return s;
}

// flip the world. pos+radius: limit to entities within radius (0/undefined = whole level)
export function setVeil(ctx, on, pos = null, radius = 0) {
  const s = veilInit(ctx); on = !!on;
  if (s.on === on) return on;
  s.on = on; s.lastFlip = ctx.time ?? 0;
  const r2 = radius > 0 ? radius * radius : Infinity;
  for (const e of ctx.entities || []) {
    if (!e || e.alive === false || !e.pos) continue;
    if (pos && r2 < Infinity) { const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z; if (dx * dx + dz * dz > r2) continue; }
    applyTo(e, on);
  }
  try { ctx.audio?.play?.(on ? 'cast' : 'whoosh', { pos, pitch: on ? 0.6 : 1.2 }); } catch (e) {}
  try { if (pos) { ctx.particles?.burst?.('ring', pos, { size: Math.min(12, radius || 12), color: on ? 0x8cff6a : 0xb79cff }); ctx.particles?.burst?.('magic', pos, { count: 30, color: 0x8cff6a }); } } catch (e) {}
  try { ctx.camera?.shake?.(0.15, 250); } catch (e) {}
  try { ctx.game?.toast?.(on ? 'The Veil lifts... spirits walk!' : 'Back to the Waking world'); } catch (e) {}
  try { ctx.events?.emit?.('veil', { on }); } catch (e) {}
  for (const fn of s.listeners) { try { fn(on); } catch (e) {} }
  return on;
}
export const toggleVeil = (ctx, pos, radius) => setVeil(ctx, !veilOn(ctx), pos, radius);

// colour grade tween; call each frame from any veil-aware mech (cheap, idempotent per frame via time stamp)
export function veilGrade(ctx, dt) {
  const s = veilInit(ctx);
  if (s._gt === ctx.time) return; s._gt = ctx.time;
  const target = s.on ? 1 : 0; if (s.k === target && !s.on && !s.fog0) return;
  const sc = ctx.scene; if (!sc) return;
  if (!s.fog0 && sc.fog?.color) s.fog0 = sc.fog.color.clone();
  if (!s.bg0 && sc.background?.isColor) s.bg0 = sc.background.clone();
  s.k += Math.sign(target - s.k) * Math.min(Math.abs(target - s.k), dt * 1.5);
  if (s.fog0 && sc.fog?.color) sc.fog.color.copy(s.fog0).lerp(_c.copy(VEIL_FOG), s.k * 0.6);
  if (s.bg0 && sc.background?.isColor) sc.background.copy(s.bg0).lerp(_c.copy(VEIL_BG), s.k * 0.5);
}
// restore the grade (call from dispose of the last veil mech)
export function veilReset(ctx) {
  const s = STATE.get(ctx); if (!s) return;
  const sc = ctx.scene;
  if (sc && s.fog0 && sc.fog?.color) sc.fog.color.copy(s.fog0);
  if (sc && s.bg0 && sc.background?.isColor) sc.background.copy(s.bg0);
  STATE.delete(ctx);
}

// "lantern light": true when the player carries the lit gloom lantern (active hand item) and pos is within range,
// or a planted gloom light (candle staff / lamp post / jack-o-lantern) is near pos.
// Wave 4 (light.js): a light may answer covers(pos, extra) itself (cones: moon windows, the Lantern Warden's beam), a lightning
// flash lights everything for a moment (lightState(ctx).flashT), and Lantern Oil widens the lantern (lightState(ctx).oilUntil).
const LIGHTS = new WeakMap(), LSTATE = rewindTable(new WeakMap());
export function lightSet(ctx) { let s = LIGHTS.get(ctx); if (!s) { s = new Set(); LIGHTS.set(ctx, s); } return s; }
export function lightState(ctx) { let s = LSTATE.get(ctx); if (!s) { s = { flashT: 0, oilUntil: -1, stamp: -1 }; LSTATE.set(ctx, s); } return s; }
export function lanternLit(ctx) { const id = ctx?.equipment?.active; return id === 'gloom_lantern' || id === 'gloom_candle_staff'; }
export function litAt(ctx, pos, extra = 0) {
  const S = LSTATE.get(ctx); if (S && S.flashT > 0) return true;
  const p = ctx?.player, gravity = ctx?.worldRef?.gravity, frame = gravity?.inFrame;
  // Queries follow the caller's frame. Persistent light sources are world
  // objects. Only a carried light shares the temporarily projected player.
  if (frame) pos = new THREE.Vector3().copy(pos).applyQuaternion(frame.q);
  if (p && !p.dead && lanternLit(ctx)) {
    const feet = frame ? p.pos.clone().applyQuaternion(frame.q) : p.pos;
    const dx = pos.x - feet.x, dy = pos.y - feet.y, dz = pos.z - feet.z; const r = 7.5 * (S && S.oilUntil > (ctx.time ?? 0) ? 1.6 : 1) + extra;
    if (dx * dx + dy * dy + dz * dz < r * r) return true;
  }
  for (const L of lightSet(ctx)) {
    if (!L || L.alive === false || L.inactive || L.lit === false) continue;
    if (L.covers) { if (L.covers(pos, extra)) return true; continue; }
    const at = frame && gravity.localVectors.has(L.pos) ? L.pos.clone().applyQuaternion(frame.q) : L.pos;
    const r = (L.lightRadius ?? 4) + extra; const dx = pos.x - at.x, dz = pos.z - at.z, dy = pos.y - at.y;
    if (dx * dx + dz * dz + dy * dy * 0.5 < r * r) return true;
  }
  return false;
}
