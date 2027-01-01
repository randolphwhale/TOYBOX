// V1-03 Feel stream owns. The hero's whole tuning table (metres, seconds, m/s, m/s^2; "f" = 1/60 s) and derive().
// PlayerController copies T0 into a per-substep table, then powerups / loadout / gravity scale / maker feel presets /
// tuningMods mutate the copy (keep every key here so mods can rely on them). docs/design/feel.md has the reasoning;
// dev/A/movement.metrics.mjs measures every row (feel.md section 12) and is the gate for any change here.
import { TUNING } from '../../core/constants.js';

const F = 1 / 60;
export const T0 = {
  ...TUNING,
  // ---- ground ----
  crouchSpeed: 2.6, crouchSlideDecel: 14, groundGrip: 75, iceAccel: 16, iceDecel: 5, iceGrip: 5,
  lowHeight: 0.9,           // crouch / crawl / crouch-slide / roll / dive / slide capsule height (x scale); fits 1 m gaps
  tiptoeSpeed: 3.2, tiptoeAccel: 30, tiptoeEdge: 0.6, // hold tiptoe: slow walk that will not step off drops > 0.6 m
  skidMin: 6 * F,           // a skid lasts at least 6 f (was ~5 f total from run speed)
  pivotWindow: 8 * F,       // side flip still accepted 8 f after the skid ends / after a reversal on ice (window >= 14 f)
  skidEntrySpeed: 5.5, skidDot: -0.5, // >= 120 deg reversal at >= 5.5 m/s
  // ---- jumps (reach contract: frozen, see feel.md 3.1 and the M1 rows) ----
  maxSlopeDeg: 50, wallDeg: 80, leanDeg: 60, // up to 50° from Lad's own up: footing. 50-80°: he slides down it, and no air move is given back. Steeper: a wall. An upright block's side that leans only because gravity does is a wall from 60°
  jumpCut: 7, buffer: 0.15, coyote: 0.12,
  apexVy: 2.5, apexGravity: 0.7, stepOffGravity: 0.45, stepOffVy: 10, tapMin: F,
  // P2 jump chain (double / triple): jump again within tripleWindow of landing (was chainWindow 0.2 s = 12 f; the 0.15 s input
  // buffer before landing still counts), moving faster than tripleMinSpeed (was 3 m/s; 4.5 = 53 % of run speed), not turned back
  // more than 120 deg from the last chain jump (tripleTurnDot = skidDot; level.ext.player.tripleTurn lifts that)
  tripleWindow: 0.14, tripleMinSpeed: 4.5, tripleTurnDot: -0.5,
  // A pound harms the foes he lands on. Foes with their edge within poundShove of him are only rocked back. poundRadius: what else it sets off
  // (switches, bricks), and with poundHurts (suits and heroes that sell a shockwave) the foes in it are harmed too.
  poundHang: 0.18, poundVel: 34, poundLock: 0.25, poundRadius: 2.2, poundShove: 1.3, poundHurts: 0, poundJumpVel: 18, poundJumpWindow: 0.22,
  longJumpVy: 10.5, longJumpFwd: 15, longJumpGravity: 30, longJumpControl: 0.3,
  longJumpMinFwd: 11,       // long jump entered at 1.5..4 m/s scales its forward speed 11..15 (no knife edge with backflip)
  longJumpChainCap: 13.5,   // a long jump within the chain window of a long / roll jump landing uses at most this forward speed
  backflipVy: 18, backflipBack: 3.5, backflipControl: 0.6,
  backflipMaxSpeed: 1.5,    // crouch + jump at or below this speed (or with no move keys) = backflip
  sideflipVy: 17, sideflipSpeed: 5.0, sideflipControl: 0.8, sideflipLock: 6 * F,
  twirlVy: 15.5, twirlGravity: 0.6, twirlFallCap: 12, twirlSpeedCap: 6.5, twirlControl: 1.2,
  // ---- run (the walk is runSpeed: its name is older than the run) ----
  sprintMul: 1.4,           // run speed = walk speed x this; every speed boost, load and maker preset scales both gaits together
  sprintMax: 16,            // ... but boosts never push a run past this (or past the walk, if that is already faster)
  sprintSpeed: TUNING.runSpeed * 1.4, // set at the end of _computeTuning
  sprintAccel: 16, sprintDecel: 16,   // above walk speed: 3.4 m/s gained in 0.21 s, given back in the same time when run is let go
  sprintTurn: 7, sprintTurnLoss: 1.2, // a run turns in an arc (1.7 m radius) and loses 1.2 m/s per radian
  sprintSkid: 62, sprintSkidExit: 4,  // turning right round from a run: a longer slide, then a stronger push off
  sprintPuffCd: 0.35, sprintMinStick: 0.5,
  // ---- punches (attack with empty hands; the three steps are PUNCHES below) ----
  punchChain: 0.35, punchBuffer: 0.22, punchMove: 0.55, punchRunMove: 0.85, punchTurn: 0.25, punchHitstop: 0.04,
  lastHitstop: 0.16,        // the blow that beats the last foe of a fight
  kickHang: 0.3, kickLift: 2.2, kickGravity: 0.22, // a jump kick that lands: hangs this long at this share of gravity
  slideKickMin: 6,          // crouch + attack at this speed or more slides, below it he sweeps
  comboWindow: 0.45,        // a combo goes on when the next press comes between a blow's `open` and this long after it (the freeze of a hit not counted)
  bootSpeed: 3.5, flyKickFwd: 14, flyKickMax: 16, flyKickVy: 6,
  runStopMin: 0.3, runStopDecel: 26, // let go after running at least this long: a short skid (a crouch slide brakes at 14)
  // ---- spin ----
  spinTime: 20 * F, spinActive0: 2 * F, spinActive1: 12 * F, spinCooldown: 6 * F, spinRadius: 1.3, spinRunMul: 0.85,
  airSpinTime: 10 * F, airSpinVy: 2.5, airSpinGravity: 0.5,
  airSpinFloat: 16 * F,     // half gravity lasts 16 f (hitbox 10 f): M10 measured +1.27 m reach with 10 f, +1.70 m with 16 f (target 1.7)
  hitstop: 3 * F,
  // ---- dive / slide / roll ----
  diveFwd: 13, diveMaxFwd: 16, diveVy: 5, slideFriction: 18, rolloutVy: 10, rolloutMax: 9.5, diveHurts: 0, rollHurts: 0, diveMinSpeed: 4, diveRolloutMin: 7 * F,
  poundDiveVy: 6, poundDiveFwd: 13,
  // Roll at 13 easing to 12.4 against a run at 11.9. _computeTuning scales the three speeds with the run (rollPace).
  rollSpeed: 13, rollFloor: 12.4, rollCap: 13, rollDecay: 3, rollCoast: 6, rollTurn: 2.4, rollTime: 30 * F, rollBoost: 2.5,
  // rollDecay: easing down from that start; rollCoast: losing what a hill gave him on top of it
  rollWalk: 1.18,           // with the run switched off, rolls are as if his run were this times the walk: about what they were before the run existed
  rollSlopeCap: 18, rollSteepCap: 26, // metres a second: along the floor plan, and along the slope itself
  rollOnDeg: 14.5,          // down a 15 degree slope or steeper a roll goes on for as long as crouch is held; on gentler ones it runs out
  rollRelease: 0.2,         // a roll ends this long after crouch is let go (W3-10 Muffin's Dough Roll keeps rolling)
  rollBoost0: 18 * F, rollPerfect0: 24 * F, rollJumpMin: 13, rollJumpMax: 15, rollBonk: 7,
  // ---- walls / ledges ----
  wallSlideCap: 4.5, wallJumpVy: 14.5, wallJumpAway: 9.5, wallJumpLock: 11 * F,
  wallGrace: 10 * F,        // kick still accepted 10 f after the last wall contact (was 7 f)
  wallStick: 6 * F,         // wall slide holds 6 f after the input stops pushing into the wall (was 0)
  gripTime: 1.0,            // 'grip' walls: no sliding for 60 f, then normal
  ledgeLo: 1.3, ledgeHi: 1.8, ledgeHang: 1.45, climbTime: 27 * F, ledgeCd: 0.35, edgePull: 2.6, pipeLipSlope: 2.1,
  vaultTime: 20 * F, vaultWindow: 6 * F, vaultExit: 4, shimmySpeed: 2.6,
  stompBounce: 11, stompBounceHeld: 16,
  // ---- climbing (src/play/player/climb.js) ----
  climbCatchMax: 14, climbCooldown: 18 * F, climbSnap: 4 * F,
  climbOverTime: 28 * F, poleOverTime: 26 * F, netTurnTime: 19 * F,
  ladderUp: 3.2, ladderDown: 4.0, ladderSlide: 9, ladderLeapVy: 13, ladderLeapAway: 6, ladderSideVy: 12, ladderSide: 6,
  netSpeed: 2.8,
  poleUp: 3.0, poleSlide: 8.0, poleOrbit: 3.5, poleLeapFwd: 8.5, poleLeapVy: 13, poleTopVy: 17,
  barsSpeed: 3.0, barsSwingFwd: 7, barsSwingVy: 10, barsHang: 1.9,
  ropeClimb: 2.6, ropePump: 2.2, ropeMaxDeg: 55, ropeSlide: 7, ropeLeapK: 1.1, ropeLeapVy: 9,
  // ---- swimming (src/play/player/swim.js) ----
  swimGravity: 8, swimSink: 3, swimSpeed: 5.5, swimAccel: 18, swimExitVy: 12.5, swimTurn: 7,
  swimRise: 4.5, swimDescend: 4.5, swimStrokeCd: 17 * F, swimBob: 0.06, swimBuoyancy: 1.6,
  swimDash: 12, swimDashTime: 21 * F, swimDashEase: 12 * F, swimDashCd: 48 * F, swimDashTurn: 1.5,
  breachSpeed: 6, breachVy: 15, dolphinWindow: 1.0, dolphinKeep: 0.8, plungeVel: 12,
  blobSpeed: 6, blobAccel: 20, blobEntryKeep: 0.6, blobExitSpeed: 16, blobExitDash: 19, blobExitMin: 3, blobExitReach: 1.2,
  waterWallReach: 1.1, waterLedgeMax: 3.3,
  // ---- misc ----
  iframes: 1.5, knockH: 8, knockV: 9, hurtLock: 0.45,
  airJumps: 0, airJumpVel: 14, glideFall: 2.5, glideSpeed: 9,
  scale: 1, invincible: false, glide: false,
  pipeMinSpeed: 5.5, slopeLaunchMin: 3,
};

// Left, right, left upper hook. Seconds from the press; reach in metres from the hero's middle (x scale); next: earliest start of the
// following punch; step: forward speed the punch leans into on the ground. The first two are quick and light, the hook sends foes off.
// They reach farther in front of him than the spin does all round him. near: how close he steps to a foe, so that the next blow reaches too.
export const PUNCHES = [
  { hand: 'L', dur: 0.26, active: [0.035, 0.16], next: 0.17, open: 0.19, range: 1.4, near: 0.8, arcDeg: 100, damage: 1, knock: 1.2, step: 3.2, stun: 0.75, pitch: 1.35 },
  { hand: 'R', dur: 0.26, active: [0.035, 0.16], next: 0.17, open: 0.19, range: 1.4, near: 0.8, arcDeg: 100, damage: 1, knock: 1.2, step: 3.2, stun: 0.75, pitch: 1.5 },
  { hand: 'L', dur: 0.36, active: [0.10, 0.20], next: 0.36, range: 1.2, near: 0.8, arcDeg: 130, height: 1.9, damage: 2, knock: 1.2, launch: 14, stun: 0.9, step: 5, pitch: 1.0, heavy: true },
];

// The jump kick, once and again while it keeps landing (fight.js). The first two carry the foe along with him, the third sends it off.
// out of tiptoeing: an open hand from the side. It makes no noise (systems/alarm.js)
export const SLAP = { dur: 0.36, active: [0.08, 0.16], next: 0.3, range: 1.3, near: 0.8, arcDeg: 100, damage: 1, knock: 0.5, stun: 0.9, step: 1.6, stop: 0.05, pitch: 1.7, brawl: 'slap', quiet: true };
export const KICKS = [
  { dur: 0.30, active: [0.05, 0.17], next: 0.17, range: 1.15, arcDeg: 110, height: 1.5, below: 0.95, damage: 1, knock: 1, stun: 0.7, stop: 0.05, pitch: 1.2 },
  { dur: 0.30, active: [0.05, 0.17], next: 0.17, range: 1.15, arcDeg: 110, height: 1.5, below: 0.95, damage: 1, knock: 1, stun: 0.7, stop: 0.05, pitch: 1.35 },
  { dur: 0.36, active: [0.07, 0.19], next: 0.36, round: true, range: 1.2, arcDeg: 120, height: 1.6, below: 0.95, damage: 2, knock: 12, launch: 4, stop: 0.08, pitch: 0.95, heavy: true },
];
// Holding a button. ready: seconds until it is charged; let go before that and it is the plain blow, from then on the charged one, always at
// its full strength. The moment is shown (chargelines.js), not heard. tap: up to here a press still counts as a mere press when something
// interrupts it (a jump, a foe walking into his fist). walk: how fast he walks meanwhile, only with the fist.
export const CHARGE = { ready: 0.6, tap: 0.28, walk: 2.6, rise: 12.5 };
// The moves that own his whole body. speed: what it moves at; push: for how long; end: what is left at the end; next: earliest follow-up once it landed.
export const STRIKES = {
  sweep: { state: 'sweep', move: 'sweepKick', brawl: 'sweep', dur: 0.44, active: [0.07, 0.25], next: 0.32, range: 1.5, arcDeg: 360, height: 0.7, damage: 1, knock: 3, launch: 5, trip: true, down: 0.7, noGrab: true, drift: 1.2, stop: 0.07, pitch: 0.95, heavy: true },
  slidekick: { state: 'slidekick', move: 'slideKick', brawl: 'slide', dur: 0.56, active: [0.03, 0.42], next: 0.4, range: 0.95, arcDeg: 130, height: 0.8, damage: 1, knock: 5, launch: 7, trip: true, down: 0.7, noGrab: true, speed: 11.5, push: 0.24, end: 2, turn: 1.6, stop: 0.05, pitch: 0.85, heavy: true },
  runpunch: { state: 'runpunch', move: 'runPunch', brawl: 'lunge', dur: 0.42, active: [0.06, 0.24], next: 0.3, open: 0.3, range: 1.2, arcDeg: 90, height: 1.6, damage: 2, knock: 14, shove: 6.5, stun: 0.7, launch: 4, speed: 14, push: 0.17, end: 1, turn: 0.8, stop: 0.09, pitch: 1.05, heavy: true },
  // inside a combo (COMBO): the standing kick, and the endings that are not a punch
  standkick: { state: 'standkick', move: 'standKick', brawl: 'boot', dur: 0.4, active: [0.08, 0.18], next: 0.3, open: 0.2, range: 1.25, arcDeg: 110, height: 1.5, damage: 1, knock: 1.6, stun: 1.0, step: 4, drift: 1, stop: 0.05, pitch: 1.15 },
  burstkick: { state: 'burstkick', round: true, move: 'burstKick', brawl: 'burst', dur: 0.52, active: [0.04, 0.34], next: 0.44, range: 1.45, arcDeg: 230, height: 1.7, damage: 2, knock: 12, launch: 6, speed: 18, push: 0.26, end: 2, turn: 0.8, ghost: true, stop: 0.05, pitch: 0.9, heavy: true },
  downpunch: { state: 'downpunch', move: 'downPunch', brawl: 'bury', dur: 0.5, active: [0.15, 0.25], next: 0.44, range: 1.05, arcDeg: 120, height: 2, damage: 2, knock: 0, step: 3, drift: 1, stop: 0.11, pitch: 0.75, heavy: true },
  flipkick: { state: 'flipkick', round: true, move: 'flipKick', brawl: 'over', dur: 0.56, active: [0.06, 0.34], next: 0.5, range: 1.6, arcDeg: 120, height: 2.2, damage: 2, knock: 10, launch: 9, back: 0.2, step: 0, drift: 0.8, stop: 0.09, pitch: 1.0, heavy: true },
  flykick: { state: 'flykick', move: 'flyKick', brawl: 'fly', dur: 9, active: [0.03, 9], next: 9, range: 1.05, arcDeg: 130, height: 1.5, below: 0.7, damage: 2, knock: 15, shove: 3, launch: 4, stun: 0.7, air: true, stop: 0.07, pitch: 1.1, heavy: true },
  backkick: { state: 'backkick', move: 'backKick', brawl: 'flip', dur: 0.46, active: [0.04, 0.34], next: 0.46, range: 1.45, arcDeg: 360, height: 1.9, below: 1.6, damage: 2, knock: 9, shove: 7, pop: 8, stun: 0.8, launch: 10, air: true, stop: 0.08, pitch: 1.05, heavy: true },
  // the spin punch hits hardest and widest, so it costs him: for `rest` seconds afterwards he can jump, and walk
  // (slowly at first), but not attack, spin, dive or roll (_recover in fight.js), while the fist swings out and comes down
  whirl: { state: 'whirl', round: true, move: 'spinPunch', brawl: 'whirl', dur: 0.42, active: [0.16, 0.27], next: 0.42, rest: 0.32, range: 1.5, arcDeg: 130, height: 1.7, damage: 3, knock: 17, shove: 7, stun: 0.9, launch: 6, step: 5, drift: 2, stop: 0.1, pitch: 0.8, heavy: true },
  airwhirl: { state: 'airwhirl', move: 'spinPunch', brawl: 'whirl', dur: 0.42, rest: 0.32, active: [0.05, 0.3], next: 0.42, range: 1.5, arcDeg: 360, height: 1.7, below: 1.0, damage: 2, knock: 14, shove: 6.5, stun: 0.8, launch: 6, air: true, stop: 0.08, pitch: 0.9, heavy: true },
  // charged (CHARGE): the button held after its blow, then let go. One sends a foe away, one is a longer spin that clears the ring round him, one goes up with him
  bigpunch: { state: 'bigpunch', move: 'bigPunch', brawl: 'smash', dur: 0.5, active: [0.04, 0.2], next: 0.42, range: 1.7, arcDeg: 90, height: 1.7, damage: 3, knock: 26, launch: 5, speed: 10, push: 0.12, end: 0, turn: 0.5, stop: 0.13, pitch: 0.7, heavy: true },
  tornado: { state: 'tornado', move: 'tornado', brawl: 'twister', dur: 0.68, active: [0.07, 0.5], every: 0.2, next: 0.68, rest: 0.48, range: 1.65, arcDeg: 360, height: 1.7, damage: 1, knock: 2, launch: 5, stun: 0.5, drift: 4.5, stop: 0.04, pitch: 0.75, heavy: true },
  skykick: { state: 'skykick', move: 'bigKick', brawl: 'sky', dur: 0.42, active: [0.03, 0.2], next: 0.42, range: 1.55, arcDeg: 130, height: 2.1, below: 0.9, damage: 2, knock: 1, launch: 17, stun: 1.2, air: true, stop: 0.1, pitch: 0.85, heavy: true },
};
// what the flying kick's boots still do while he slides or skids out of it: the same blow, low
export const BOOTS = { ...STRIKES.flykick, height: 0.9, below: 0.3 };

// The combos: what the next press makes of the presses before it. R = attack, S = crouch + attack; a combo always starts with R.
// { move: what it needs, punch: PUNCHES number | strike: STRIKES name }. A sequence that is not listed starts afresh.
export const COMBO = {
  RR: { move: 'punchCombo', punch: 2 }, RRR: { move: 'punchCombo', punch: 3 }, RRS: { move: 'burstKick', strike: 'burstkick' },
  RS: { move: 'standKick', strike: 'standkick' }, RSR: { move: 'downPunch', strike: 'downpunch' }, RSS: { move: 'flipKick', strike: 'flipkick' },
};

// Maker feel presets (level.ext.player.feel). Applied after powerups, before tuningMods. All gravity-dependent values scale together.
export const FEEL_PRESETS = {
  standard: null,
  floaty: (t) => { scaleGravity(t, 0.75); t.airAccel *= 1.2; },
  weighty: (t) => { scaleGravity(t, 1.15); t.runSpeed *= 7.5 / T0.runSpeed; },
  tiny: (t) => { t.scale = 0.6; },
};
export function scaleGravity(t, k) { t.gravityUp *= k; t.gravityDown *= k; t.longJumpGravity *= k; t.swimGravity *= k; }
// custom: { run 5..12, jump 1.5..4 (m, solved back to velocity), gravity 0.4..1.6, air 0.3..1.5 }
export function applyCustomFeel(t, c) {
  if (!c || typeof c !== 'object') return;
  const n = (v, a, b) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : null);
  const g = n(c.gravity, 0.4, 1.6); if (g) scaleGravity(t, g);
  const run = n(c.run, 5, 12); if (run) t.runSpeed *= run / T0.runSpeed; // the numbers are for Lad on his own: speed and jump gear still count on top
  const air = n(c.air, 0.3, 1.5); if (air) t.airAccel *= air;
  const h = n(c.jump, 1.5, 4);
  if (h) { const base = derive({ ...t, jumpVel: T0.jumpVel }).jump.apex, k = Math.sqrt(h / Math.max(0.1, base)); for (const key of ['jumpVel', 'jump2Vel', 'jump3Vel', 'jumpCut', 'backflipVy', 'sideflipVy', 'poundJumpVel', 'wallJumpVy', 'twirlVy']) t[key] *= k; }
}

// The roll speeds above are for Lad's own run. Whatever changes his run (a load, a powerup, a maker) changes his rolls by as much.
export function rollPace(t, canRun) {
  const k = (canRun ? t.sprintSpeed : t.runSpeed * t.rollWalk) / T0.sprintSpeed;
  t.rollSpeed *= k; t.rollFloor *= k; t.rollCap *= k; t.rollSlopeCap = Math.max(t.rollSlopeCap, t.rollSpeed);
}

// Ballistic apex / air time / reach per move (flat ground, run speed, no apex hang and no air drag: a maker's ruler, within
// ~3 % of the measured arcs). Used by tests and the editor's Jump Ruler.
export function derive(t = T0) {
  const up = t.gravityUp, dn = t.gravityDown;
  const arc = (vy, h = t.runSpeed, gu = up, gd = dn) => {
    const tu = vy / gu, apex = (vy * vy) / (2 * gu), td = Math.sqrt((2 * apex) / gd);
    return { apex: +apex.toFixed(2), air: +((tu + td) * 60).toFixed(0), reach: +(h * (tu + td)).toFixed(2) };
  };
  return {
    tap: arc(t.jumpCut, t.runSpeed),
    jump: arc(t.jumpVel), runJump: arc(t.jumpVel, t.sprintSpeed), double: arc(t.jump2Vel), triple: arc(t.jump3Vel),
    longJump: arc(t.longJumpVy, t.longJumpFwd, t.longJumpGravity, t.longJumpGravity),
    backflip: arc(t.backflipVy, t.backflipBack), sideflip: arc(t.sideflipVy, t.sideflipSpeed),
    twirl: arc(t.twirlVy, t.twirlSpeedCap, up, dn * t.twirlGravity),
    wallKick: arc(t.wallJumpVy, t.wallJumpAway), poundJump: arc(t.poundJumpVel, 0),
    stomp: arc(t.stompBounce, 0), stompHeld: arc(t.stompBounceHeld, 0), poleTop: arc(t.poleTopVy, 0),
    breach: arc(t.breachVy, 0),
    ledgeGrab: { apex: +(arc(t.jumpVel).apex + t.ledgeHi).toFixed(2) },
  };
}
