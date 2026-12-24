// Rollabout in the gallery: the ball with Lad in it. The ball itself is ../pieces/_ride_ball.js, which the game uses too.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import { ball, PAINTS, FLOOR, R } from '../pieces/_ride_ball.js';
const { clamp, mix, sstep } = K;
const withLad = (o) => { const M = ball(o); M.bake(); M.lad = makeLad(); M.J.squash.add(M.lad.root); M.lad.root.position.y = FLOOR; return M.root; };

// ---------- movement
const SPEED = 3.3, PATH = 1.5, LOOP = 1.7;
const jelly = (s) => Math.exp(-s * 4.2) * Math.cos(s * 15);
function animate(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const M = g.userData.model, J = M.rest(), lad = M.lad; let mode = 'stand', y = 0;
  if (anim === 'roll') { // round a circle, exactly as far as the ball turns; it leans into the bend
    const d = SPEED * t, a = d / PATH; J.move.position.set(-Math.cos(a) * PATH, 0, Math.sin(a) * PATH); J.move.rotation.y = a; J.roll.rotation.x = d / R; mode = 'run';
  } else if (anim === 'jump') {
    const u = (t % LOOP) / LOOP, h = clamp((u - 0.18) / 0.44, 0, 1), up = u > 0.18 && u < 0.62, s = (u - 0.62) * LOOP; y = up ? 4 * h * (1 - h) * 1.1 : 0;
    K.squash(J.squash, u <= 0.18 ? 0.09 * Math.sin(u / 0.18 * Math.PI / 2) : up ? mix(0.09, -0.05, sstep(0, 0.25, h)) : 0.13 * jelly(s)); mode = up ? 'fall' : 'crouch'; if (s > 0.35) mode = 'stand';
  } else if (anim === 'bounced') { const s = t % LOOP - 0.12; K.squash(J.squash, s < 0 ? 0 : s < 0.08 ? 0.16 * s / 0.08 : 0.16 * jelly(s - 0.08)); mode = s > 0 && s < 0.4 ? 'crouch' : 'stand'; }
  else { const s = Math.sin(t * 1.3) * 0.09; J.roll.rotation.x = s; J.move.position.z = s * R; } // a slow rock
  J.move.position.y = y;
  if (lad) { lad.pose(t, mode, dt); lad.root.position.y = FLOOR + (y > 0 ? 0.08 * sstep(0.25, 0.8, y) : 0); // he gives with the ball, so he stays inside it
    if (anim === 'idle') { const R2 = lad.joints, w = Math.sin(t * 1.3 + 0.5); for (const [k, s] of [['L', -1], ['R', 1]]) R2['arm' + k].rotation.z = s * (1.05 + 0.18 * w * s); R2.spine.rotation.x += 0.08 * w; } }
}
// Getting in: the right dome swings up, he hops through sideways, and it shuts behind him
const IN = 3.6;
function getIn(g, t, { dt = 1 / 60 } = {}) {
  const M = g.userData.model, J = M.rest(), u = t % IN, open = sstep(0.15, 0.55, u) * (1 - sstep(1.75, 2.05, u)), run = clamp((u - 0.5) / 0.4, 0, 1), h = clamp((u - 0.9) / 0.5, 0, 1), s = u - 1.4, lad = M.lad;
  J.doorR.rotation.z = open * 1.75; const turn = sstep(1.6, 1.9, u); lad.root.position.set(mix(mix(3.9, 2.1, run), 0, h), h * FLOOR + 4 * h * (1 - h) * 0.25, 0); lad.root.rotation.y = -Math.PI / 2 * (1 - turn);
  if (s > 0) { const q = 0.05 * jelly(s); K.squash(J.squash, q); }
  lad.pose(t, h > 0 && h < 1 ? 'fall' : run > 0 && run < 1 ? 'run' : u > 1.3 && u < 1.65 ? 'crouch' : u > 2.3 && u < 3.2 ? 'cheer' : 'stand', dt); lad.rig.root.position.y = 0;
}

const ANIMS = ['idle', 'roll', 'jump', 'bounced'], hitbox = [{ type: 'sphere', size: [R], pos: [0, R, 0], bouncy: true, note: 'the whole ball' }];
export default {
  id: 'ride_ball', label: 'Rollabout', family: 'Rides',
  blurb: 'A big clear ball that Lad runs inside. It has two rubber treads, and the clear dome on each side is a door. It would be a ride like the karts, in place of the Ball form powerup.',
  old: 'fun_shape_ball', // the powerup it would replace
  build: withLad, animate, anims: ANIMS, hitbox, variants: Object.keys(PAINTS).map((c) => ({ label: c[0].toUpperCase() + c.slice(1), opts: { color: c } })),
  views: [{ label: 'Lad inside' }, { label: 'Empty', build: (o) => ball(o).bake(), animate, anims: ANIMS }, { label: 'Getting in', build: withLad, animate: getIn, anims: ['get in'] }],
  bounce: 'The ball squashes at the floor and wobbles back.',
  notes: 'Rolls with radius 1.35: roll.rotation.x += distance / 1.35, and the ball turns to face the way it goes, so the treads stay left and right. Doors: doorR/doorL.rotation.z, +-1.75 is open. Palette: tread and pale panels.',
};
