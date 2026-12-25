// What Lad holds when he hangs from something that carries him along: where it is, seen from his feet in the ride's own metres (x to his
// left), and whether it is a bar across in front of him, a pole, or only two spots for his hands. With his arms full he keeps one hand
// on it and hugs the thing against his chest with the other, so every ride he can hang from needs a line here.
import { rotOffset } from '../../systems/vehicles/common.js';

const GLIDER = { bar: true, x: 0.42, y: 1.345, z: 0.26 };
export const RIDE_GRIPS = {
  zipline: { bar: true, x: 0.3, y: 1, z: 0 },
  swing_rope: { bar: true, x: 0.25, y: (p) => (p.height ?? 1.6) - 0.05, z: 0 }, // SwingRope in parts/mech_more.js keeps his feet this far under the end of the rope
  hang_glider: GLIDER, vh_hang_glider: GLIDER, vh_paper_glider: GLIDER, vh_gull_glider: GLIDER, cloud_thermal_sailplane: GLIDER,
  vh_tether_kite: { bar: true, x: 0.22, y: 1.375, z: 0.325 },
  meadow_vh_dandelion_glider: { pole: true, x: 0.03, y: 1.08, z: 0 },
  vh_spark_trolley: { pole: true, x: 0.03, y: 1.08, z: 0 },
  vh_whizzbang: { x: 0.49, y: 0.8, z: -0.28 },
  dune_glyph_kite: { bar: true, x: 0.3, y: 1.25, z: 0.325 },
};
export const rideType = (ride) => ride?.part?.type || ride?.type || '';
// Hanging by his hands, whatever he is hanging from.
export const hangsFrom = (ride) => !!ride && (ride.riderPose === 'hang' || !!ride.hang || rideType(ride) in RIDE_GRIPS);
// Standing at a machine with something in his arms, he has to turn it out of the way.
export const worksAt = (ride) => ride?.riderPose === 'play';

// Vehicles can be resized, and so is what he holds.
export const rideSize = (ride) => (ride.cls && ride.part?.scale?.[0]) || 1;

// One spot on the ride, from his feet, in the level's directions.
export function gripFrom(p, ride, x, y, z, out) {
  const k = rideSize(ride);
  return rotOffset([x * k, y * k, z * k], p.yaw, ride.pitch || 0, (ride.roll ?? ride.bank ?? 0) + (ride.lean || 0), out, ride.visQuat || null);
}
