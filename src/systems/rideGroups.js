// Karts and rides are two groups (w, 25 December 2026). A kart is made for racing, and all karts share one way of driving. A ride is
// any mount, or any vehicle with its own controls, that a maker places for a particular situation.
//   rideGroup(def) -> 'kart' | 'ride' | null (Lad cannot ride or drive it)
// A new piece says it on its own definition: `rideGroup: 'kart'` or `rideGroup: 'ride'`. SHELF does it for the adopted pieces on the
// successor's shelves, whose definitions are shared with the legacy library. The rest sorts the legacy library by what each piece is.
import { getVehicle } from './vehicles/registry.js';
import { getMount, getCraft } from './api.js';

const SHELF = { kart_racer: 'kart', kart_rival: 'kart', ride_ball: 'ride', travel_bounder: 'ride', travel_zoomstrut: 'ride', boat: 'ride', hang_glider: 'ride' };

// the group a shelf piece states for itself, or null
export const statedGroup = (def) => def?.rideGroup || SHELF[def?.id] || null;

export function rideGroup(def) {
  if (!def) return null;
  const said = statedGroup(def); if (said) return said;
  const rec = getVehicle(def.id);
  if (rec) return rec.class === 'kart' && !rec.traits.includes('bumper') ? 'kart' : 'ride'; // a bumper car cannot drift: it has its own controls
  return def.vehicleClass || getMount(def.id) || getCraft(def.id) ? 'ride' : null;
}
