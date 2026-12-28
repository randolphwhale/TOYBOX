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
// spell that.) It is always in front of him (w): over a step, up a slope or above the head of a mount he only lifts it a bit higher, up = 1.
// Climbing something steep, where the ground ahead comes up under the thing, he lifts it as much further as that ground needs: up to CARRY_MAX (Lad at normal size needs about 3 on 45 degree stairs, a small one more).
const HEAD = [1.38, .52], LIFT = .45;
export const CARRY_MAX = 4.5;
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
  const y = Math.max(.62, tall/2 + (item.rec?.shape === 'foe' ? .34 : box ? .3 : .22)) + (box ? LIFT : LIFT*Math.max(0, 1 - r*1.1))*Math.min(1, up) + LIFT*Math.max(0, up - 1), dy = Math.max(0, HEAD[0] - (box ? y + tall/2 : y));
  const reach = box ? .47 : HEAD[1] + r, face = Math.sqrt(Math.max(0, reach*reach - dy*dy)) + (box ? r : 0);
  return [y, Math.max(.3 + r, face)];
}

const carryTop = (p, item) => { const size = carrySize(item, p.scale || 1); return (carryCentre(p, item, 1, size)[0] + size.tall/2)*(p.scale || 1) + carryBob; };

// Solid clearance of the saddle plus occupant on routes which have opted
// into mounted lane changes. Leave ordinary sensors at the animal's height.
export function riddenHeight(ride, p) {
  const h=ride.body.height;
  if (ride.hidePlayer) return h;
  const item=p.loadout?.carry?.item;
  const above=item && !handCarried(item)
    ? carryTop(p, item) : 0;
  return Math.max(h,(ride.seatOffset?.[1] ?? .5)+Math.max(p.height || 1.6,above));
}

// Feet of the carried thing, from the feet of whoever holds it.
export function carryOffset(p, item, yaw, bob, out, up = p.loadout?.carry?.up || 0) {
  const scale = p.scale || 1, size = carrySize(item, scale);
  const [y, z] = carryCentre(p, item, handCarried(item) ? 0 : up, size);
  return out.set(Math.sin(yaw)*z*scale, (y - size.h/2)*scale + bob, Math.cos(yaw)*z*scale);
}
