// The Ladmobile in the gallery, parked and driven. The model itself is ../pieces/ladmobile.js
import { makeLad } from '../lad.js';
import game, { buildKart } from '../pieces/ladmobile.js';
import { seatLad, driveLad, poseKart } from './_karts.js';
export { buildKart, KART_PAINTS } from '../pieces/ladmobile.js';
export { seatLad, driveLad, poseKart, grip, BOUNCE_LOOP } from './_karts.js';
const ANIMS = ['idle', 'drive', 'drift', 'bounced'];
export default {
  id: 'kart_racer', label: 'Ladmobile', family: 'Karts',
  blurb: 'The basic kart: one pressed red shell on a dark floor pan, with a cream stripe, air intakes at the sides, spoked wheels, a real engine and two chrome pipes.',
  build: (o) => buildKart(o).root, animate: (g, t, { anim }) => poseKart(g.userData.model, t, anim), anims: ANIMS,
  views: [{ label: 'Parked' }, { label: 'Driven by Lad', build: (o) => { const M = buildKart(o); M.lad = seatLad(M, makeLad()); return M.root; }, animate: (g, t, { anim, dt }) => { const M = g.userData.model; poseKart(M, t, anim); driveLad(M, M.lad, t, anim, dt); } }],
  variants: [{ label: 'Red', opts: {} }, { label: 'Blue', opts: { color: 'blue' } }, { label: 'Green', opts: { color: 'green' } }],
  hitbox: game.hitbox,
  bounce: 'The body squashes down on its wheels, the wheels splay and the wing flaps.', notes: 'Joints: body, wing, wheel (steering), wheelFL/FR/RL/RR, seat; sockets gripL and gripR. Works with seatLad and driveLad.',
};
