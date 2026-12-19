// The same slope and lower edge as the striped awnings in models.js.
// Keep the volume below the fabric empty so the ticket window stays usable.
import { surface } from '../../collision/shapes.js';
export function awningTop(width, depth, y, z) {
  const rise = depth * Math.sin(.35), run = depth * Math.cos(.35), h = rise + .06;
  const back = (_, v) => (1 - v) * .5 * rise / h;
  return surface(width, h, run, (u,v) => back(u,v) + .06/h, [0,y-rise,z+run/2], {}, back);
}
export function canopy(radius, height, y, x = 0) {
  const top = (u,v) => Math.max(0,1-Math.hypot(u,v));
  return surface(radius*2,height,radius*2,top,[x,y,0],{},(u,v) => Math.max(0,top(u,v)-.1/height));
}
