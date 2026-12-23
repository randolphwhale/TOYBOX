// gloom Wave 4: LIGHT AND DARK AS RULES (docs/design/franchises_A.md 6.2; PLAN4 section 3 "light-and-dark rules").
// Light is measurable. Every gloom light registers in lightSet(ctx) (veil.js): a sphere (pos + lightRadius) or a shape that answers
// covers(pos, extra) itself (Moon Window shafts, the Lantern Warden's beam). lightLevel(ctx, pos) -> 1 lit | 0.5 dim (the rim of a
// light) | 0 dark. Parts, enemies, doors and floors obey it:
//   * any part with props.lightRule = 'onlyLit' | 'onlyDark' | 'solidLit' | 'solidDark' (the Light rule select on every Wave 4 gloom
//     land piece; code may set it on ANY part, any franchise): onlyX = there (visible + solid) only in that light, solidX = always
//     drawn, solid only in that light (a ghost outline otherwise). Ticked by lightTick() from every gloom light / dark floor.
//   * Dark Floor (manor.js) is a pit while unlit, watchers (cw.js) see the hero only in the light they need, Dimlings breed in the dark.
//   * A lightning flash (Storm Window) lights everything for a moment; Lantern Oil widens the lantern; a carried Candle makes the hero a
//     small light until the hero is hit.
// Determinism: everything here reads ctx.time and positions only (no dice).
import * as THREE from 'three';
import { lightSet, lightState, litAt } from './veil.js';

export const LIGHT_RULES = ['', 'onlyLit', 'onlyDark', 'solidLit', 'solidDark'];
export const LIGHT_RULE_PROP = { type: 'select', label: 'Light rule', options: LIGHT_RULES, default: '', tip: 'onlyLit / onlyDark: only there in that light. solidLit / solidDark: always drawn, solid only in that light (gloom lights, lanterns, moonbeams)' };
export { lightSet, lightState, litAt };

export function lightLevel(ctx, pos, extra = 0) { if (litAt(ctx, pos, extra)) return 1; if (litAt(ctx, pos, extra + 2.2)) return 0.5; return 0; }
const _h = new THREE.Vector3();
// is the hero standing in light? (chest height)
export function heroLit(ctx, extra = 0) {
  const p = ctx?.player; if (!p || p.dead || !p.pos) return false;
  const chest = ctx.worldRef?.gravity?.aimPoint?.(p, .9, _h) ?? _h.set(p.pos.x, p.pos.y + .9, p.pos.z);
  return litAt(ctx, chest, extra);
}

// a cone light: apex pos, horizontal yaw (rad, +Z = 0), pitch down (rad), half angle (rad), reach (m)
export function coneCovers(apex, yaw, pitch, half, reach, pos, extra = 0) {
  const dx = pos.x - apex.x, dy = pos.y - apex.y, dz = pos.z - apex.z; const d = Math.hypot(dx, dy, dz); if (d > reach + extra) return false; if (d < 0.5 + extra) return true;
  const cp = Math.cos(pitch), fx = Math.sin(yaw) * cp, fy = -Math.sin(pitch), fz = Math.cos(yaw) * cp;
  const c = (dx * fx + dy * fy + dz * fz) / d; return c > Math.cos(half + Math.atan2(extra, Math.max(1, d)));
}

// ------------------------------------------------------------------ per-frame tick (idempotent per ctx.time)
const RULED = new WeakMap();
function ruledList(ctx) {
  let r = RULED.get(ctx);
  if (!r) {
    r = { list: new Set(), off: null, scanned: false };
    RULED.set(ctx, r); ctx.rewind?.add({ name: 'light rules', roots: [r] });
    try { const f = (e) => { if (LIGHT_RULES.includes(e?.part?.props?.lightRule) && e.part.props.lightRule) r.list.add(e); }; const o = ctx.events?.on?.('entitySpawned', f); r.off = typeof o === 'function' ? o : null; } catch (e) {}
  }
  if (!r.scanned) { r.scanned = true; for (const e of ctx.entities || []) if (e?.part?.props?.lightRule) r.list.add(e); }
  return r;
}
const _c = new THREE.Vector3();
function applyRule(e, on, solidOnly) {
  if (!e.object3D) return;
  if (solidOnly) {
    if (e._lrGhost !== !on) { e._lrGhost = !on; e.object3D.traverse((o) => { if (!o.isMesh || !o.material) return; if (!o.userData._lrMat) o.userData._lrMat = o.material; if (!on) { const m = o.userData._lrMat.clone(); m.transparent = true; m.opacity = 0.28; m.depthWrite = false; o.material = m; } else { if (o.material !== o.userData._lrMat) o.material.dispose?.(); o.material = o.userData._lrMat; } }); }
    e.object3D.visible = !e.veilHidden;
  } else e.object3D.visible = on && !e.veilHidden;
  if (Array.isArray(e.colliders)) for (const c of e.colliders) if (c) c.enabled = on && !e.veilHidden;
  e.lightHidden = !on;
}
export function lightTick(ctx, dt) {
  const S = lightState(ctx); const now = ctx.time ?? 0;
  if (S.stamp === now) return; const step = S.stamp < 0 ? 0 : Math.max(0, Math.min(0.1, now - S.stamp)); S.stamp = now;
  if (S.flashT > 0) S.flashT = Math.max(0, S.flashT - (step || dt || 0));
  const R = ruledList(ctx); if (!R.list.size) return;
  if ((S.ruleT = (S.ruleT || 0) - (step || dt || 0)) > 0) return; S.ruleT = 0.1;
  for (const e of R.list) {
    if (!e || e.alive === false || e._removed) { R.list.delete(e); continue; }
    const rule = e.part.props.lightRule; const want = rule === 'onlyLit' || rule === 'solidLit';
    const b = e.part.size || [2, 1, 2]; _c.copy(e.pos); _c.y += 0.3;
    const lit = litAt(ctx, _c, Math.max(0.5, Math.min(3, Math.max(b[0] || 1, b[2] || 1) * 0.4)));
    applyRule(e, lit === want, rule.startsWith('solid'));
  }
}
export function flash(ctx, t = 0.6) { const S = lightState(ctx); S.flashT = Math.max(S.flashT, t); }

// ------------------------------------------------------------------ the carried Candle (item): the hero is a small light until hit
export function carryCandle(ctx, seconds = 90, radius = 3.2) {
  const p = ctx?.player; if (!p) return null;
  const set = lightSet(ctx); for (const L of set) if (L?.heroCandle) set.delete(L);
  const until = (ctx.time ?? 0) + seconds;
  const L = { heroCandle: true, lightRadius: radius, alive: true, get pos() { return p.pos; }, get lit() { return !p.dead && (ctx.time ?? 0) < until && !L.out; }, out: false };
  set.add(L);
  try { const off = ctx.events?.on?.('playerHurt', () => { if (!L.out) { L.out = true; try { ctx.game?.toast?.('Your candle went out!'); ctx.particles?.burst?.('smoke', p.pos.clone().setY(p.pos.y + 1.4), { count: 6 }); } catch (e) {} } if (typeof off === 'function') off(); }); } catch (e) {}
  return L;
}
export const heroCarriesCandle = (ctx) => { for (const L of lightSet(ctx)) if (L?.heroCandle && L.lit) return true; return false; };

// relight / snuff every gloom light source in a radius (Matchbox, Night Owl blackout, Snuff Draft)
export function lightsNear(ctx, pos, r) { const out = []; for (const L of lightSet(ctx)) { if (!L || L.heroCandle || !L.pos || !L.setLit) continue; const dx = L.pos.x - pos.x, dz = L.pos.z - pos.z; if (dx * dx + dz * dz < r * r) out.push(L); } return out; }
export function setLightsNear(ctx, pos, r, on) { let n = 0; for (const L of lightsNear(ctx, pos, r)) { if (!!L.lit !== on && L.setLit(on)) n++; } return n; }
// nearest lit (or unlit) source to a point, for Snuffers and Moon Moths
export function nearestLight(ctx, pos, wantLit = true, maxR = 40) {
  let best = null, bd = maxR * maxR;
  for (const L of lightSet(ctx)) { if (!L || L.heroCandle || !L.pos || !L.setLit || !!L.lit !== wantLit || L.alive === false) continue; const dx = L.pos.x - pos.x, dz = L.pos.z - pos.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = L; } }
  return best;
}
