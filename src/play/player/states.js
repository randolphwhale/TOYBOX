// V1-03 Feel stream owns. State sets shared by PlayerController and its move modules (player/*.js).
const S = (...a) => new Set(a);
// gravity / air control applies (the controller runs _airStep for these even when the collision says grounded)
export const AIR_STATES = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'longjump', 'backflip', 'sideflip', 'walljump', 'rollout', 'launched', 'hurt', 'glide', 'dive', 'wallslide', 'bounce', 'poundjump', 'pound', 'bonk', 'airspin', 'airwhirl', 'flykick', 'backkick', 'skykick', 'twirl');
export const APEX_STATES = S('jump', 'jump2', 'jump3', 'airjump', 'sideflip', 'backflip', 'poundjump', 'walljump');
export const CUTTABLE = S('jump', 'jump2', 'airjump');
export const POUNDABLE = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'backflip', 'sideflip', 'walljump', 'rollout', 'bounce', 'poundjump', 'glide', 'wallslide', 'launched', 'airspin', 'twirl', 'longjump');
export const DIVEABLE = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'backflip', 'sideflip', 'walljump', 'bounce', 'poundjump', 'glide', 'launched');
export const AIRSPIN_FROM = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'backflip', 'sideflip', 'walljump', 'rollout', 'bounce', 'poundjump', 'glide');
export const WALLSLIDE_FROM = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'walljump', 'backflip', 'sideflip', 'rollout', 'bounce', 'poundjump', 'longjump', 'airspin');
export const GLIDE_FROM = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'walljump', 'backflip', 'sideflip', 'bounce', 'rollout', 'poundjump', 'launched', 'airspin');
export const GRAB_FROM = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'walljump', 'backflip', 'sideflip', 'rollout', 'bounce', 'poundjump', 'longjump', 'wallslide', 'glide', 'airspin', 'twirl');
// may auto-catch a climbable (ladder / net / pole / bars / rope) while airborne
export const CATCH_FROM = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'walljump', 'backflip', 'sideflip', 'rollout', 'bounce', 'poundjump', 'longjump', 'wallslide', 'glide', 'airspin', 'twirl', 'launched');
// punches: states a punch can start in on the ground / in the air, and those it carries on through (any other state ends it)
export const PUNCH_GROUND = S('idle', 'run', 'land', 'skid', 'brake', 'tiptoe');
export const PUNCH_AIR = S('jump', 'jump2', 'jump3', 'airjump', 'fall', 'backflip', 'sideflip', 'walljump', 'rollout', 'bounce', 'poundjump', 'longjump');
export const PUNCH_KEEP = S(...PUNCH_GROUND, ...PUNCH_AIR);
// a jump begun at a run keeps its speed through these
export const RUN_AIR = S('idle', 'run', 'land', 'skid', 'jump', 'jump2', 'jump3', 'airjump', 'fall', 'rollout', 'bounce', 'airspin', 'glide');
// low capsule (lowHeight) while in these states
export const LOW_STATES = S('crouch', 'crouchslide', 'roll', 'dive', 'slide', 'getup', 'sweep', 'slidekick', 'curl', 'shade', 'burrow', 'coil', 'plane');
// attacks that stay as low as the crouch they were begun in (player._squat), so that they are safe under a low or spiky ceiling
export const SQUAT_STATES = S('spin', 'windup', 'whirl', 'tornado');
// what a flying kick can come out of when the first of its two buttons was pressed in the skid that ends a run
export const OF_SKID = S('dive', 'windup', 'slidekick', 'flykick');
export const CLIMB_STATES = S('ladder', 'net', 'pole', 'polePerch', 'bars', 'rope', 'climbUp');
// W3-10 power suits (src/play/player/suits.js): states owned by the suit engine. SUIT_AIR are airborne (camera 'air'), SUIT_WALL
// cling to a wall (camera 'wall'), SUIT_KEEP survive walking off a ledge / landing (the suit decides), SUIT_LOW use the low capsule.
export const SUIT_STATES = S('wallcrawl', 'ceilwalk', 'ofall', 'burrow', 'bubble', 'kite', 'swing', 'rocket', 'curl', 'shade', 'plane', 'poster', 'spark', 'coil', 'shake', 'flare', 'drill', 'hover', 'shield', 'skip', 'champKeep');
export const SUIT_AIR = S('wallrun', 'ofall', 'bubble', 'kite', 'swing', 'rocket', 'plane', 'spark', 'flare', 'drill', 'hover');
export const SUIT_WALL = S('wallcrawl', 'poster', 'wallrun'); // wallrun: hero signature move (player/heromoves.js), airborne for landing
export const SUIT_KEEP = S('curl', 'rocket', 'flare', 'drill');
// one-word class for camera / HUD / rules (feel.md section 11)
export function stateClassOf(p) {
  const s = p.state;
  if (p.dead || s === 'dead') return 'dead';
  if (p.mounted || s === 'mounted') return 'vehicle';
  if (s === 'held' || p.held) return 'held';
  if (CLIMB_STATES.has(s)) return 'climb';
  if (s === 'ledge' || s === 'climb') return 'ledge';
  if (s === 'swim') return 'swim';
  if (s === 'wallslide' || SUIT_WALL.has(s)) return 'wall';
  if (s === 'ceilwalk') return 'ledge';
  if (SUIT_AIR.has(s)) return 'air';
  if (AIR_STATES.has(s) || !p.grounded) return 'air';
  return 'ground';
}
// move names reported by the 'playerMove' event and toggled by level.ext.player.moves / player.setMove (knacks)
export const REQUIREMENTS={climbLeap:['jump','climb'],waterJump:['jump'],airJump:['jump'],airSpin:['spin'],poundJump:['jump','groundPound'],doubleJump:['jump'],tripleJump:['jump','doubleJump'],flips:['jump'],longJump:['jump'],wallKick:['jump'],twirl:['jump','spin'],rollJump:['jump','roll'],
  slap:['punch'],bigPunch:['punch'],tornado:['punch','spin','spinPunch'],bigKick:['punch','sweepKick'],punchCombo:['punch'],airPunch:['punch'],sweepKick:['punch'],slideKick:['punch'],runPunch:['punch','run'],standKick:['punch','punchCombo'],burstKick:['punch','punchCombo'],downPunch:['punch','standKick'],flipKick:['punch','standKick'],flyKick:['punch'],backKick:['punch','flips'],runStop:['run'],spinPunch:['punch','spin'],grabFoe:['punch'],weaponSpin:['spin']};
export const MOVE_NAMES = ['jump','doubleJump','tripleJump','airJump','rollJump','climbLeap','waterJump','poundJump','airSpin', 'longJump', 'flips', 'spin', 'roll', 'dive', 'groundPound', 'wallKick', 'ledgeGrab', 'climb', 'swimDash', 'swimHold', 'twirl', 'run', 'runStop', 'punch', 'bigPunch', 'tornado', 'bigKick', 'slap', 'punchCombo', 'standKick', 'burstKick', 'downPunch', 'flipKick', 'airPunch', 'sweepKick', 'spinPunch', 'slideKick', 'runPunch', 'flyKick', 'backKick', 'grabFoe', 'weaponSpin'];
