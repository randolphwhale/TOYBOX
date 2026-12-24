// Local offsets only. Physics already runs in the actor's gravity frame. The
// view kit and the renderer can rotate these offsets into the destination
// frame without moving the actor to ask where a seat or parcel would be.
export function seatOffset(ride, yaw, out) {
  const [x = 0, y = 0, z = 0] = ride.seatOffset || [0, .5, 0];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return out.set(x*c + z*s, y, z*c - x*s);
}

export const carryBob = .04;

// ---- carrying. Every number is for Lad at normal size, from his feet, +z ahead of him.
// 'hand' is held out in front in the mittens. Everything else is hugged against his chest. ('overhead' is how older levels
// spell that.) With no room in front of him, or on a mount, he hoists it onto his hat instead: up = 1.
const HEAD = [1.38, .52], HAT = 1.84;
export const handCarried = (item) => item?.rec?.carry === 'hand';
// Long round things (barrels, canisters) lie across his chest, so they don't stand up in his face.
export function carrySize(item, scale = 1) {
  const r = (item.body?.radius ?? item.rec?.radius ?? .4)/scale;
  const h = (item.body?.height ?? r*scale*2)/scale, shape = item.rec?.shape || 'ball';
  const lie = !handCarried(item) && shape === 'oval' && h > r*2.15;
  return {r, h, box:shape === 'box', ball:shape === 'ball' && h < r*2.15, lie, tall:lie ? r*2 : h};
}
// Middle of the carried thing: [height, distance ahead].
export function carryCentre(p, item, up = 0, size = carrySize(item, p.scale || 1)) {
  const {r, box, tall} = size;
  if (handCarried(item)) return [.55 + tall*.15, (p.radius ?? .4)/(p.scale || 1) + r*.8];
  // low enough to look over, clear of his knees, and never inside his face
  const y = Math.max(.62, tall/2 + (box ? .3 : .22)), dy = Math.max(0, HEAD[0] - (box ? y + tall/2 : y));
  const reach = box ? .47 : HEAD[1] + r, face = Math.sqrt(Math.max(0, reach*reach - dy*dy)) + (box ? r : 0);
  const z = Math.max(.3 + r, face);
  if (!up) return [y, z];
  // up and round the front of his head, never through it
  const a0 = Math.atan2(y - HEAD[0], z), a = a0 + (Math.PI/2 - a0)*up, top = HAT + tall/2 - HEAD[0];
  const d = Math.hypot(y - HEAD[0], z)*(1 - up) + top*up;
  // a wide thing sits further back on his head, so he can still stand right up against the wall
  const back = Math.max(0, Math.min(.5, r + .02 - (p.radius ?? .4)/(p.scale || 1)));
  return [HEAD[0] + Math.sin(a)*d, Math.cos(a)*d - back*up];
}

// Solid clearance of the saddle plus occupant on routes which have opted
// into mounted lane changes. Leave ordinary sensors at the animal's height.
export function riddenHeight(ride, p) {
  const h=ride.body.height;
  if (ride.hidePlayer) return h;
  const item=p.loadout?.carry?.item;
  const above=item && !handCarried(item)
    ? HAT*(p.scale || 1)+carryBob+carrySize(item).tall : 0;
  return Math.max(h,(ride.seatOffset?.[1] ?? .5)+Math.max(p.height || 1.6,above));
}

// Feet of the carried thing, from the feet of whoever holds it.
export function carryOffset(p, item, yaw, bob, out, up = p.mounted ? 1 : 0) {
  const scale = p.scale || 1, size = carrySize(item, scale);
  const [y, z] = carryCentre(p, item, handCarried(item) ? 0 : up, size);
  return out.set(Math.sin(yaw)*z*scale, (y - size.h/2)*scale + bob, Math.cos(yaw)*z*scale);
}
