// Ball form, two separate jobs in one file:
//   view 0, the PICKUP: a yellow-rimmed token with a big banded teal ball set through it, in _fun_shape_ball_pickup.js.
//   views 1 and 2, Pip himself curled up into a ball, and changing into it, in _fun_shape_ball_form.js.
// The game uses BALL_R (rolling radius) and pressStubs() (the bobble gives where the ball meets the floor).
import { buildPickup, animatePickup } from './_fun_shape_ball_pickup.js';
import { ballModel, animateBall, buildChange, animateChange, BALL_R, FORM_NOTES } from './_fun_shape_ball_form.js';
export { ballModel, animateBall, buildChange, animateChange, BALL_R, pressStubs, landing } from './_fun_shape_ball_form.js';

const BALL_BOX = [{ type: 'sphere', size: [BALL_R], pos: [0, BALL_R, 0], note: 'the radius the game rolls with' }];
export default {
  id: 'fun_shape_ball', label: 'Ball form', family: 'Powers',
  blurb: "A yellow-rimmed token with a big teal ball rolling in the middle; touch it to become a ball and roll.",
  build: buildPickup, animate: animatePickup, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.55, 1.3], sensor: true, note: 'touch to become a ball (same as now)' }],
  views: [
    { label: 'In the field', build: buildPickup, animate: animatePickup, anims: ['idle'] },
    { label: 'Pip as a ball', build: () => ballModel().bake(), animate: animateBall, anims: ['idle', 'roll', 'bounce'], hitbox: BALL_BOX },
    { label: 'Changing', build: buildChange, animate: animateChange, anims: ['change'], hitbox: BALL_BOX },
  ],
  notes: 'Pickup: joint `spin` (y 0.5) is the node Collectible spins and bobs; also turn `ballRoll` every frame (rotation.z = pickupRoll(t), exported by _fun_shape_ball_pickup.js) so the ball rolls in its seat and rests level. ' + FORM_NOTES,
};
