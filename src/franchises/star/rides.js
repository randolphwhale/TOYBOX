// Starhopper Squadron: Wave 4 drivable machines on the shared vehicle classes (src/systems/vehicles, defineVehicle).
//   Hull Racer        drift kart (kart-legal): mag wheels, quick mini-turbos; the franchise's kart
//   Pogo-6            moon buggy: soft long-travel suspension and big preload hops for low-g craters
//   Orbital Pod       rocket (class-unique ride): a long, gentle burn and lots of rotation: momentum piloting and docking
//   Tug "Pollux Jr."  hover tug: floats over ground and water, drifts after turns, strafes with Aim
import { defineVehicle } from '../../systems/vehicles/index.js';

const HULL = 0xe6ebf3, NAVY = 0x1f2a5c, ORANGE = 0xff8a1f, CYAN = 0x39e6ff;
export const RIDES = [
  defineVehicle({ id: 'star_hull_racer', label: 'Hull Racer', class: 'kart', franchise: 'star', model: { style: 'sprocket', c: HULL, a: ORANGE, d: NAVY }, stats: { top: 22, acc: 3.4, turn: 1.85, mass: 4, hull: 4 }, traits: ['blaze'], tags: ['star', 'space', 'kart', 'racer', 'signature'], tier: 1,
    description: 'Starhopper drift kart with mag wheels: hop and hold Jump while steering to drift; its mini-turbos charge fast. Interact next to it to get in' }),
  defineVehicle({ id: 'star_pogo6', label: 'Moon Buggy Pogo-6', class: 'buggy', franchise: 'star', model: { style: 'rover', c: HULL, a: ORANGE }, stats: { top: 15, acc: 3.0, turn: 1.6, mass: 3, hull: 6 }, traits: ['soak', 'preload'], body: { step: 1.0, slope: 55 }, tags: ['star', 'space', 'moon', 'buggy', 'rover'], tier: 1,
    description: 'Six-wheeled moon buggy on soft springs: crouch before a bump for a huge preload hop and land crater jumps softly. Interact next to it to get in' }),
  defineVehicle({ id: 'star_orbital_pod', label: 'Orbital Pod', class: 'rocket', franchise: 'star', model: { style: 'hopper', c: HULL, a: CYAN }, stats: { top: 26, turn: 2.2, mass: 3, hull: 4, thrust: 18, burn: 14 }, traits: ['hopper'], tags: ['star', 'space', 'rocket', 'pod', 'docking', 'signature'], tier: 2,
    description: 'Round one-seat pod with a long, gentle burn: thrust and turn, coast on momentum, land soft on a pad. A docking-challenge ride. Interact next to it to get in' }),
  defineVehicle({ id: 'star_tug_pollux', label: 'Tug Pollux Jr.', class: 'hover', franchise: 'star', model: { style: 'saucer', c: NAVY, a: ORANGE }, stats: { top: 14, acc: 2.6, turn: 1.7, mass: 6, hull: 6 }, traits: [], tags: ['star', 'space', 'hover', 'tug', 'saucer'], tier: 1,
    description: 'Stubby hover tug: floats over ground and water and keeps drifting after you turn; hold Aim to strafe sideways into a tight dock. Interact next to it to get in' }),
].filter(Boolean);
