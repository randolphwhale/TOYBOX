// Polish p1_collide: the "passable by design" convention (docs/V3_POLISH.md). What a player expects to be solid follows what
// they SEE: roofs, shells, arches, bridges and canopies are solid; tree foliage, grass, flowers, light beams, decals, water
// surfaces, curtains and particle fx are not. Two levels:
//   mesh level  obj.userData.passable = true (set with markPassable(obj, why)) on any Object3D: that subtree is see-through for
//               collision on purpose. The meshkit helpers that build such things (kit.leafBall foliage, kit.glow beams, decal
//               materials) mark it themselves, so most defs never think about it. A def may mark more (a curtain, a hologram).
//   def level   def.passable = true | 'reason' (whole part non-solid by design), or intentOf(def) infers it from category / tags
//               (pickups, zones, fx, characters, vehicles, water) for the QA checker (dev/qa/p1_collide.mjs).
// Nothing here changes collision at runtime: colliders still come from def.colliders(part) / create(). This module only states
// intent so builders, the collider generators (shapes.js shellArch / archBridge ...) and the checker agree.

export function markPassable(obj, why = true) {
  if (obj && obj.userData) obj.userData.passable = why || true;
  return obj;
}

const PASS_MAT = (m) => !!m && (m.userData?.decal || m.userData?.passable || m.userData?.water || m.isMeshBasicMaterial && m.transparent && (m.opacity ?? 1) < 0.95);
// true when this object (not its ancestors) is passable by design
export function isPassableObject(o) {
  if (!o) return false;
  if (o.userData?.passable) return true;
  if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; if (ms.length && ms.every(PASS_MAT)) return true; }
  return false;
}

// whole-def intent: { kind, passable, soft }
//   passable  the part as a whole is not scenery you stand on / bump into (pickups, zones, fx, actors, vehicles, water ...)
//   soft      scenery whose visible bulk is passable on purpose (tree crowns, plants, cloth, climbing nets / ropes / bars):
//             its colliders cover the trunk / posts / frame only, so "visible but not solid" is expected there; a collider
//             standing out of the visible shape is still wrong
const PASS_CATS = new Set(['items', 'powerups', 'logic', 'gear', 'spells', 'characters', 'enemies', 'vehicles', 'mounts']);
const PASS_TAGS = /^(pickup|collectible|coin|zone|sensor|trigger|fx|effect|decal|sticker|beam|laser|particle|sound|music|marker|hint|spawn|spawner|projectile|hologram|updraft|weather|rival|ai|opponent)$/;
const SOFT_TAGS = /^(tree|trees|plant|plants|flower|flowers|vine|vines|bush|shrub|grass|palm|pine|kelp|reed|reeds|foliage|leaves|crop|crops|banner|flag|flags|bunting|garland|streamer|curtain|cloth|climb|net|rope|bars|ladder|swing)$/;
export function intentOf(d, e = null) {
  if (!d) return { kind: 'unknown', passable: false };
  if (d.passable) return { kind: typeof d.passable === 'string' ? d.passable : 'passable', passable: true };
  if (d.hidden) return { kind: 'hidden', passable: true };
  const c = d.category, tags = Array.isArray(d.tags) ? d.tags : [];
  if (c === 'water') return { kind: 'water', passable: true };
  if (PASS_CATS.has(c)) return { kind: c, passable: true };
  if (e && (e.isActor || e.isKart || e.isVehicle || e.body && !e._static)) return { kind: 'actor', passable: true };
  const t = tags.find((x) => PASS_TAGS.test(String(x)));
  if (t) return { kind: 'tag:' + t, passable: true };
  const soft = d.softParts || tags.find((x) => SOFT_TAGS.test(String(x)));
  if (soft) return { kind: 'soft:' + (soft === true ? 'parts' : soft), passable: false, soft: true };
  return { kind: 'scenery', passable: false };
}
