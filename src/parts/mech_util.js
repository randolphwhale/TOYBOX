// Stream E shared helpers for mechanism parts (contraptions, obstacles, vehicles).
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { tiltedMover, moverPoint, moverLocal } from '../play/movingPose.js';
import { rotY, clamp } from '../core/math.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v = new THREE.Vector3();

// ---------- prop readers (props may be missing or malformed) ----------
export const num = (part, k, d) => { const v = Number(part?.props?.[k]); return part?.props?.[k] === undefined || part?.props?.[k] === null || !Number.isFinite(v) ? d : v; };
export const bool = (part, k, d) => { const v = part?.props?.[k]; return v === undefined || v === null ? d : !!v; };
export const str = (part, k, d, allowed) => { const v = part?.props?.[k]; if (typeof v !== 'string') return d; return allowed && !allowed.includes(v) ? d : v; };
export const vec3 = (part, k, d) => { const v = part?.props?.[k]; return Array.isArray(v) && v.length >= 3 && v.every((x) => Number.isFinite(+x)) ? [+v[0], +v[1], +v[2]] : [...d]; };
export const chan = (part, k = 'channel', d = 'A') => { const v = part?.props?.[k]; return typeof v === 'string' && v ? v : d; };
export const scl = (part) => (Array.isArray(part?.scale) ? part.scale.map((s) => (Number.isFinite(+s) && +s > 0 ? +s : 1)) : [1, 1, 1]);

// ---------- local/world transforms for an entity (pos + yaw + scale) ----------
export function toLocal(ent, w, out = new THREE.Vector3()) {
  if (tiltedMover(ent)) return moverLocal(ent, w, out);
  const s = ent.scale || { x: 1, y: 1, z: 1 };
  const [lx, lz] = rotY(w.x - ent.pos.x, w.z - ent.pos.z, -ent.yaw);
  return out.set(lx / (s.x || 1), (w.y - ent.pos.y) / (s.y || 1), lz / (s.z || 1));
}
export function toWorld(ent, l, out = new THREE.Vector3()) {
  if (tiltedMover(ent)) return moverPoint(ent, l.x, l.y, l.z, out);
  const s = ent.scale || { x: 1, y: 1, z: 1 };
  const [x, z] = rotY(l.x * s.x, l.z * s.z, ent.yaw);
  return out.set(ent.pos.x + x, ent.pos.y + l.y * s.y, ent.pos.z + z);
}
// rotate a local direction (unscaled) into world
export const dirWorld = (yaw, x, y, z, out = new THREE.Vector3()) => { const [wx, wz] = rotY(x, z, yaw); return out.set(wx, y, wz); };

// ---------- safe ctx access ----------
export const getPlayer = (ctx) => { const p = ctx?.player; return p && p.pos && !p.dead ? p : null; };
export const sfx = (ctx, name, pos, o = {}) => { try { ctx?.audio?.play?.(name, { pos, ...o }); } catch (e) { /* ignore */ } };
export const burst = (ctx, kind, pos, o = {}) => { try { ctx?.particles?.burst?.(kind, pos, o); } catch (e) { /* ignore */ } };
export const shake = (ctx, a, ms) => { try { ctx?.camera?.shake?.(a, ms); } catch (e) { /* ignore */ } };
export const toast = (ctx, text) => { try { ctx?.game?.toast?.(text); } catch (e) { /* ignore */ } };
// Hurts are throttled per ctx to roughly the player's i-frame window so hit effects (sfx, shake) fire once per hit.
const lastHurt = new WeakMap();
export function hurtPlayer(ctx, from, o = {}) {
  const p = getPlayer(ctx); if (!p || p.invincible) return false;
  const now = Number.isFinite(ctx?.time) ? ctx.time : 0; const key = ctx || lastHurt; const d = now - (lastHurt.get(key) ?? -99); // I12: sim clock, not wall clock
  if (d >= 0 && d < 1.2 && !o.force) return false; lastHurt.set(key, now);
  try { p.hurt?.(o.n ?? 1, { from: from.clone ? from.clone() : V3(...from), knockback: o.knockback }); } catch (e) { console.error(e); }
  return true;
}
// distance from point to the player's vertical capsule (feet..head)
export function distToPlayer(ctx, pt) {
  const p = getPlayer(ctx); if (!p) return Infinity;
  const h = p.height ?? 1.6, r = p.radius ?? 0.4;
  if(p.gravityFrame&&!ctx.worldRef?.gravity?.inFrame){
    const v=V3().copy(pt).sub(p.pos).applyQuaternion(p.gravityFrame.inv);
    return Math.hypot(v.x,v.y-clamp(v.y,r*.5,h-r*.5),v.z)-r;
  }
  const y = clamp(pt.y, p.pos.y + r * 0.5, p.pos.y + h - r * 0.5);
  return Math.hypot(pt.x - p.pos.x, pt.y - y, pt.z - p.pos.z) - r;
}

// Normalised extension, with independent travel times in each direction.
// A held signal stays exactly at its stop. Deciding by target > position
// instead made a full stroke bounce back and replay its impact each tick.
export function strokeStep(position, extend, dt, outTime, backTime=outTime) {
  return extend ? Math.min(1, position + dt/outTime) : Math.max(0, position - dt/backTime);
}

// ---------- base class ----------
// Mech: Entity with a clock, child refs from buildMesh (object3D.userData.refs), player-on-top detection and helpers.
export class Mech extends Entity {
  constructor(part, ctx, opts) {
    super(part, ctx, opts);
    this.t = 0; this._gt = 0; this._plLocal = new THREE.Vector3();
    this.refs = this.object3D.userData?.refs || {};
    this.home = this.pos.clone(); this.yaw0 = this.yaw;
  }
  update(dt, ctx) { this.t += dt; if (this._gt > 0) this._gt -= dt; try { this.step?.(dt, ctx || this.ctx); } catch (e) { if (!this._errd) { this._errd = true; console.error('[mech ' + this.part?.type + ']', e); } } }
  onPlayerContact(player, c, ctx) { if (c && (c.kind === 'ground' || c.kind === 'stomp')) { this._gt = 0.05; this._gc = c.collider; } this.onContact?.(player, c, ctx || this.ctx); }
  get player() { return getPlayer(this.ctx); }
  // player feet in local (unscaled) coords, or null
  playerLocal() { const p = this.player; return p ? toLocal(this, p.pos, this._plLocal) : null; }
  // player standing on one of our colliders (World ground contact, groundCollider owner, or geometric fallback)
  standing(box) {
    const p = this.ctx.borrow?.subject||this.player; if (!p) return false;
    if (this._gt > 0) return true;
    if (p.grounded && p.groundCollider && p.groundCollider.owner === this) return true;
    if (box && p.grounded !== false && (p.vel?.y ?? 0) <= 0.5) { const l = this.playerLocal(); return Math.abs(l.x - (box.x ?? 0)) <= box.hx && Math.abs(l.z - (box.z ?? 0)) <= box.hz && Math.abs(l.y - box.top) <= 0.2; }
    return false;
  }
  handle(i) { const d = this.colliderDescs?.[i]; return this.colliders?.find?.((c) => c && c.desc === d) || this.colliders?.[i] || null; }
  setColEnabled(i, on) { const h = this.handle(i); if (h) h.enabled = on; }
  sfx(name, o) { sfx(this.ctx, name, this.pos.clone(), o); }
  burst(kind, pos, o) { burst(this.ctx, kind, pos || this.pos.clone(), o); }
  world(lx, ly, lz) { return toWorld(this, V3(lx, ly, lz)); }
}

// ---------- materials that swap (cheap blinking without mutating shared materials) ----------
export const glow = (kit, c) => kit.mat(c, { emissive: kit.col(c) });
export const ghostMat = (kit, c, o = 0.3) => kit.mat(c, { transparent: true, opacity: o });
export function setMat(obj, m) { if (!obj) return; obj.traverse((o) => { if (o.isMesh) o.material = m; }); }

// ---------- shared chunky visual pieces ----------
// flat gear lying in XZ (axis Y), bottom at 0
export function gear(kit, r, th, c = 'metal', teeth = 8) {
  const g = kit.group(kit.cyl(r * 0.82, r * 0.82, th, c, 20));
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2; const t = kit.box(r * 0.32, th*.84, r * 0.3, c);
    t.position.set(Math.sin(a) * r * 0.85, th*.08, Math.cos(a) * r * 0.85); t.rotation.y = a; g.add(t);
  }
  const hub = kit.cyl(r * 0.3, r * 0.3, th * 1.3, 'metalDark', 12); hub.position.y = -th * 0.15; g.add(hub);
  return g;
}
// gear standing upright in XY plane (axis Z), centred at origin
export function gearUpright(kit, r, th, c, teeth) { const inner = gear(kit, r, th, c, teeth); inner.position.y = -th / 2; const g = kit.group(inner); g.rotation.x = Math.PI / 2; const w = kit.group(g); return w; }
export function lamp(kit, c, r = 0.12) { const m = kit.sphere(r, c, { emissive: kit.col(c) }); m.castShadow = false; return m; }
export function rivets(kit, g, w, d, y, c = 'metalDark', r = 0.06) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const m = kit.sphere(r, c); m.position.set(sx * (w / 2 - r * 2), y - r, sz * (d / 2 - r * 2)); g.add(m); }
}
// yellow/black hazard stripe band along X
export function stripes(kit, w, h, d, n = 6) {
  const g = kit.group(); const sw = w / n;
  for (let i = 0; i < n; i++) { const b = kit.box(sw, h, d, i % 2 ? 'black' : 'yellow'); b.position.x = -w / 2 + sw * (i + 0.5); g.add(b); }
  return g;
}
export function arrowMesh(kit, len, c, r = 0.08) {
  const g = kit.group(); const s = kit.cyl(r, r, len - 0.35, c, 8); g.add(s);
  const h = kit.cone(r * 3, 0.4, c, 10); h.position.y = len - 0.4; g.add(h); return g;
}
export const CHANNEL_COLORS = { A: 0xff4d4d, B: 0x4d8dff, C: 0x52d06a, D: 0xffd23f, E: 0x9b6bff, F: 0xff9a2e, G: 0x2ec4b6, H: 0xff7ab8 };
export const chanColor = (ch) => CHANNEL_COLORS[ch] ?? 0xffffff;

// Module-level registry of live entities, keyed per ctx and group (teleporter pairs, warp tubes, ...)
const live = new WeakMap();
export function liveSet(ctx, group) {
  let m = live.get(ctx || live); if (!m) { m = new Map(); live.set(ctx || live, m); }
  let s = m.get(group); if (!s) { s = new Set(); m.set(group, s); } return s;
}

// spawn helper: pos Vector3/array, yaw in radians
export function spawnPart(ctx, type, pos, yawRad = 0, props = {}, vel) {
  if (!ctx?.spawn) return null;
  try { return ctx.spawn(type, { pos: [pos.x ?? pos[0], pos.y ?? pos[1], pos.z ?? pos[2]], rot: 0, yaw: (yawRad * 180) / Math.PI, props, vel: vel ? [vel.x, vel.y, vel.z] : undefined }); } catch (e) { console.error(e); return null; }
}
export const despawn = (ctx, e) => { try { if (e && e.alive !== false) ctx?.despawn?.(e); } catch (err) { /* ignore */ } };
export { _v };

// ---------- fair hit tests ----------
// closest distance between segments p1-q1 and p2-q2 (Vector3s)
const _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3(), _r = new THREE.Vector3(), _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3();
export function segSegDist(p1, q1, p2, q2) {
  _d1.subVectors(q1, p1); _d2.subVectors(q2, p2); _r.subVectors(p1, p2);
  const a = _d1.dot(_d1), e = _d2.dot(_d2), f = _d2.dot(_r); let s, t;
  if (a <= 1e-9 && e <= 1e-9) return p1.distanceTo(p2);
  if (a <= 1e-9) { s = 0; t = clamp(f / e, 0, 1); }
  else { const c = _d1.dot(_r); if (e <= 1e-9) { t = 0; s = clamp(-c / a, 0, 1); } else { const b = _d1.dot(_d2), den = a * e - b * b; s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } } }
  _c1.copy(p1).addScaledVector(_d1, s); _c2.copy(p2).addScaledVector(_d2, t); return _c1.distanceTo(_c2);
}
// true when a capsule (segment a-b, radius rad) really overlaps the player's capsule (minus a small fairness margin)
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
export function capsuleHitsPlayer(ctx, a, b, rad, margin = 0.06) {
  const p = getPlayer(ctx); if (!p) return false;
  const r = p.radius ?? 0.4, h = p.height ?? 1.6;
  _pa.set(0,r,0);_pb.set(0,Math.max(r,h-r),0);
  if(p.gravityFrame&&!ctx.worldRef?.gravity?.inFrame){_pa.applyQuaternion(p.gravityFrame.q);_pb.applyQuaternion(p.gravityFrame.q)}
  _pa.add(p.pos);_pb.add(p.pos);
  return segSegDist(a, b, _pa, _pb) < rad + r - margin;
}
