// Lad goes through a door, a gateway or a rule's teleport while he rides. What he rides comes along, standing still, as one with him.
// ridesAlong(ride): can it be put down somewhere else? Karts, creatures, boats and craft can. A cannon, a swing, a bush he hides in or a cart
// on rails belongs where it is: he leaves it (PlayerController.teleport).
export const ridesAlong = (e) => !!e && !e.isSeat && !e.onRails && !!e.pos && (e.isMount || e.isVehicle || e.isCraft || e.isKart) === true;

export function moveRide(e, to, yaw) {
  const heading = Number.isFinite(yaw) ? yaw - (e.seatYaw || 0) : e.yaw;
  if (typeof e.respawnAt === 'function') { const at = e.kb ? e.kb.invulnT : 0; e.respawnAt(to.clone(), heading); if (e.kb) e.kb.invulnT = at; } // its own way of starting afresh, without the moment of safety after a fall
  else {
    e.pos.copy(to); e.yaw = heading;
    for (const v of [e.vel, e.body?.vel]) v?.set?.(0, 0, 0);
    for (const k of ['spd', 'speed', 'yawRate', 'vy']) if (typeof e[k] === 'number' && Object.getOwnPropertyDescriptor(e, k)?.writable) e[k] = 0;
    e.setPose?.(e.pos, e.yaw);
  }
  if (e.body) { e.body.grounded = false; e.body.groundCollider = null; }
  if (e._lp?.copy) { e._lp.copy(e.pos); e._ly = e.yaw; } // a jump in place is no speed (World._syncColliders)
}
