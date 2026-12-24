// Planets and other round land can be far wider than the sharp shadow box round Lad, and a shadow must never be cut off along the
// box's edge. This lists the big ones, so that environment.js can widen the box while one is near.
import { canBePlanet, isPlanetoid } from '../play/surfaceMoon.js';

const LEAST = 9; // metres from the middle to the outside; anything smaller fits the usual box
// things: [{part, def, pos}] -> [{x, y, z, r}], r = radius of a ball round the whole piece
export function bigCasters(things) {
  const out = [];
  for (const { part, def, pos } of things) {
    if (!part || !def?.size || !(def.planetKind || isPlanetoid(part.type) || (part.props?.planet && canBePlanet(part.props)))) continue;
    const s = [].concat(part.scale ?? 1), [w, h, d] = def.size.map((v, i) => v * Math.abs(+(s[i] ?? s[0]) || 1)), r = Math.hypot(w, h, d) / 2;
    if (r < LEAST) continue;
    const p = Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z]; out.push({ x: p[0], y: p[1] + h / 2, z: p[2], r });
  }
  return out;
}
// Half the width of a box round the focus that holds the whole shadow of every big thing whose shadow comes near the focus.
// Shadows fall along sun, so only the distance across it counts. most: never wider than this.
export function shadowReach(list, focus, sun, near = 28, most = 56) {
  let need = 0;
  for (const c of list) {
    const x = c.x - focus.x, y = c.y - focus.y, z = c.z - focus.z, along = x * sun.x + y * sun.y + z * sun.z, across = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
    if (across - c.r < near) need = Math.max(need, across + c.r);
  }
  return Math.min(most, need);
}
