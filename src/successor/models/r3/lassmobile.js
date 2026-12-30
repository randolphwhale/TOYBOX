// The Lassmobile in the gallery, parked and driven. The model itself is ../pieces/lassmobile.js
import { makeLad } from '../lad.js';
import game, { buildLass } from '../pieces/lassmobile.js';
import { seatLad, driveLad, poseKart } from './_karts.js';
import { seatLass, driveLass } from './_karts_lass.js';
export { buildLass, PAINTS } from '../pieces/lassmobile.js';
export { seatLad, driveLad, poseKart } from './_karts.js';
const ANIMS = ['idle', 'drive', 'drift', 'bounced'];
export default {
  id: 'lassmobile', label: 'Lassmobile', family: 'Karts',
  blurb: 'Lass\'s own kart: smaller and rounder, narrow at the waist and wide at the back, with long mudguards over the wheels. Made to be quick off the line and good in a drift, with a lower top speed.',
  build: (o) => buildLass(o).root, animate: (g, t, { anim }) => poseKart(g.userData.model, t, anim), anims: ANIMS,
  views: [{ label: 'Parked' }, { label: 'Driven by Lass', build: (o) => { const M = buildLass(o); M.lass = seatLass(M); return M.root; }, animate: (g, t, { anim }) => { const M = g.userData.model; poseKart(M, t, anim); driveLass(M, M.lass); } }, { label: 'Driven by Lad', build: (o) => { const M = buildLass(o); M.lad = seatLad(M, makeLad()); return M.root; }, animate: (g, t, { anim, dt }) => { const M = g.userData.model; poseKart(M, t, anim); driveLad(M, M.lad, t, anim, dt); } }],
  variants: [{ label: 'Mint', opts: {} }, { label: 'Coral', opts: { color: 'coral' } }, { label: 'Violet', opts: { color: 'violet' } }],
  hitbox: game.hitbox,
  bounce: 'The body squashes down on its wheels and the wheels splay.', notes: 'Joints: body, guards (still), wheel (steering), wheelFL/FR/RL/RR, seat; sockets gripL and gripR. No wing joint. Works with seatLad and driveLad.',
};
