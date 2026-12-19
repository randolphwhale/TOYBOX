// Wave 1 Rules stream owns. Zone and place helpers for rules: "is this point inside the zone named X", "where is X".
// A zone is any group: trigger_zone parts (exact box / cylinder via entity.zoneContains), water and sensor volumes (their colliders),
// or any other part (its def.size box, scaled, yawed, bottom-centre origin). Members that are inactive (vanished) contain nothing.
import * as THREE from 'three';

const _p = new THREE.Vector3();

// Local (unrotated, unscaled-by-yaw) offset of p from the entity origin.
function toLocal(e, p, out) {
  const dx = p.x - e.pos.x, dz = p.z - e.pos.z, c = Math.cos(e.yaw || 0), s = Math.sin(e.yaw || 0);
  out.x = dx * c - dz * s; out.z = dx * s + dz * c; out.y = p.y - e.pos.y; return out;
}

// pad: metres of tolerance. Returns true when p is inside the entity's volume.
export function entityContains(e, p, pad = 0) {
  if (!e || !p || e.alive === false || e.inactive || !e.pos) return false;
  if (typeof e.zoneContains === 'function') { try { return !!e.zoneContains(p, pad); } catch (err) { return false; } }
  const cols = e.colliders || [];
  let usedCol = false;
  for (const c of cols) {
    if (!c || c.removed || typeof c.contains !== 'function') continue;
    usedCol = true;
    if (pad === 0 && typeof c.containsPoint === 'function' && c.shape !== 'surface') { try { if (c.containsPoint(p.x, p.y, p.z)) return true; continue; } catch (err) { /* fall through */ } }
    const y0 = Number.isFinite(c.y0) ? c.y0 : e.pos.y, h = Number.isFinite(c.h) ? c.h : 1;
    if (p.y < y0 - pad || p.y > y0 + h + pad) continue;
    if (c.contains(p.x, p.z)) return true;
    if (pad > 0 && (c.contains(p.x + pad, p.z) || c.contains(p.x - pad, p.z) || c.contains(p.x, p.z + pad) || c.contains(p.x, p.z - pad))) return true;
  }
  if (usedCol) return false;
  const sz = Array.isArray(e.def?.size) ? e.def.size : [1, 1, 1], sc = e.scale || { x: 1, y: 1, z: 1 };
  const hx = 0.5 * (+sz[0] || 1) * (sc.x || 1) + pad, hy = (+sz[1] || 1) * (sc.y || 1), hz = 0.5 * (+sz[2] || 1) * (sc.z || 1) + pad;
  const l = toLocal(e, p, _p);
  return Math.abs(l.x) <= hx && Math.abs(l.z) <= hz && l.y >= -pad && l.y <= hy + pad;
}

// Hero / actor test points: feet and chest (a short hero ducking under a zone's top still counts).
export function bodyInside(e, who, pad = 0.05) {
  if (!who?.pos) return false;
  if (entityContains(e, who.pos, pad)) return true;
  const h = who.body?.height ?? 1.2;
  _q.set(who.pos.x, who.pos.y + h * 0.6, who.pos.z);
  return entityContains(e, _q, pad);
}
const _q = new THREE.Vector3();

export function zoneHas(groups, zone, who, pad) {
  if (zone == null || zone === '') return false;
  for (const z of groups.get(zone)) if (bodyInside(z, who, pad)) return true;
  return false;
}

// Top surface height of an entity at (x,z) (for "standing on" tests), or null when (x,z) is outside its footprint.
export function topAt(e, x, z) {
  let best = null;
  for (const c of e?.colliders || []) {
    if (!c || c.removed || c.enabled === false || !c.flags?.solid || typeof c.contains !== 'function') continue;
    if (!c.contains(x, z)) continue;
    let t = null; try { t = typeof c.worldTop === 'function' ? c.worldTop(x, z) : c.y0 + c.h; } catch (err) { t = c.y0 + c.h; }
    if (Number.isFinite(t) && (best == null || t > best)) best = t;
  }
  return best;
}

// Centre of an entity (for camera looks, spawns, teleports): pos + half its height.
export function centreOf(e, out = new THREE.Vector3()) {
  if (!e?.pos) return out.set(0, 0, 0);
  const sz = Array.isArray(e.def?.size) ? e.def.size : null; const hy = sz ? 0.5 * (+sz[1] || 1) * (e.scale?.y || 1) : (e.body?.height ?? 1) * 0.5;
  return out.set(e.pos.x, e.pos.y + hy, e.pos.z);
}
// Top-centre of an entity (where to stand / spawn on it).
export function topOf(e, out = new THREE.Vector3()) {
  if (!e?.pos) return out.set(0, 0, 0);
  const t = topAt(e, e.pos.x, e.pos.z);
  return out.set(e.pos.x, t != null && t >= e.pos.y - 0.5 ? t : e.pos.y, e.pos.z);
}
