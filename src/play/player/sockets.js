// Local offsets only. Physics already runs in the actor's gravity frame. The
// view kit and the renderer can rotate these offsets into the destination
// frame without moving the actor to ask where a seat or parcel would be.
export function seatOffset(ride, yaw, out) {
  const [x = 0, y = 0, z = 0] = ride.seatOffset || [0, .5, 0];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return out.set(x*c + z*s, y, z*c - x*s);
}

export const carryBob = .04;

// Solid clearance of the saddle plus occupant on routes which have opted
// into mounted lane changes. Leave ordinary sensors at the animal's height.
export function riddenHeight(ride, p) {
  const h=ride.body.height;
  if (ride.hidePlayer) return h;
  const item=p.loadout?.carry?.item;
  const above=item && item.rec?.carry!=='hand'
    ? 1.72*(p.scale || 1)+carryBob+(item.body?.height ?? .8) : 0;
  return Math.max(h,(ride.seatOffset?.[1] ?? .5)+Math.max(p.height || 1.6,above));
}

export function carryOffset(p, item, yaw, bob, out) {
  const scale = p.scale || 1;
  if (item.rec?.carry !== 'hand') return out.set(0, 1.72*scale + bob, 0);
  const radius = item.body?.radius ?? item.rec?.radius ?? .4;
  const height = item.body?.height ?? radius*2;
  const d = (p.radius ?? .4) + radius*.8;
  return out.set(Math.sin(yaw)*d, .55*scale - height*.35, Math.cos(yaw)*d);
}
