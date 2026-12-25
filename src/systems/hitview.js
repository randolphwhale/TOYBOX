// What the "Show hitboxes" setting draws (gfx/playDiagnostics.js). Every test for a hit says here which space it looked at, at the
// moment it looks, so the picture can never drift away from the real hitbox. Costs one comparison while the setting is off.
//   seeHit(owner, name, shape)
//     { fan: half angle, x, y, z, yaw, r, lo, hi }     a slice (or, from PI, all) of a drum round x, z; lo and hi are heights over y
//     { box: half width, x, y, z, yaw, r, back, lo, hi }  a straight lane, `back` behind the point and r in front of it
//     { ball: radius, x, y, z }
// `soft: true` = it is felt there but does no harm.
export const hitview = { on: false, shapes: [] };

export function seeHit(owner, name, shape) {
  if (!hitview.on) return;
  const L = hitview.shapes, i = L.findIndex((s) => s.owner === owner && s.name === name);
  shape.owner = owner; shape.name = name; shape.fresh = true;
  if (i >= 0) L[i] = shape; else if (L.length < 64) L.push(shape);
}
