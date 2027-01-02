// Stream B owns. The hero's character controller. new PlayerController(ctx, {pos:Vector3|[x,y,z], yaw})
// fixedUpdate(dt, input) per physics substep, frameUpdate(dt) per render frame. See PLAN.md "Player API".
//
// Notes for other streams:
// - W3-10 power suits (player/suits.js SuitMixin, 24 suits in player/suitdefs.js): giveSuit(id, {hits, duration}), takeSuit(reason),
//   suit {id, def, hits, maxHits, t, data}, suitReserve, hasSuit(id), unseen (sentries ignore the hero); suits are powerups with
//   suit: true ('suit_<id>'), one at a time; events suitGained / suitLost / suitAction. Hero signature moves (player/heromoves.js):
//   heroMove = hero id (set by systems/heroes.js; null = Lad, unchanged); event heroMove {hero, move}. Suit HUD chip: player/suithud.js.
// - hit objects passed to entity.onHit(hit) from the player: {kind, from: player, dir: Vector3, pos: Vector3, big: bool}
//   kinds used: 'pound' (what he lands on, poundable things within 2.2 m; foes close by are only rocked back), 'dive' (actors in front while diving/sliding),
//   'head' (collider bonked from below while rising), 'crush' (additionally sent to bonked `brick` parts while grown).
// - Mountables: entity.mountable, seatOffset [x,y,z] (default [0,0.5,0]), drive(input, dt, ctx), onMount/onDismount(player).
//   Optional entity.hidePlayer (hide model while mounted, e.g. cannon) and entity.usesJump (jump is forwarded to drive()
//   instead of dismounting; action always dismounts).
// - addExternalVelocity(v): horizontal part is a one-step displacement velocity (conveyor/wind); a positive y part acts
//   as an updraft that pulls vel.y up toward it (fan columns).
// - hurt() decrements ctx.game.hearts (or calls ctx.game.damage(n) if present). At 0 hearts the player dies; 1.7 s later
//   the player respawns itself at ctx.game.checkpoint ({pos,yaw}) / spawn point unless something else respawned it first.
// - Entities that write player.pos directly (warp charge, crusher eject, anything not using mount/launch/teleport) are
//   detected: for that substep the player is `held` (no gravity/collision/input, state 'held' after 50 ms). If such an
//   entity also sets player.object3D.visible = false, the model leaves it hidden (`hiddenExt`). Mounted vehicles that
//   define seatRider() seat the rider themselves; otherwise the player seats itself from seatOffset every substep.
// - Crush: the mover reports a pin (including lifts into ceilings) => crushPlayer + checkpoint respawn.
//   Ordinary terrain contact never deals crush damage. A persistent embed is recovered separately.
// - PLAN2 hooks (S1): this.loadout = new Loadout(this, ctx) (systems/loadout.js) owns weapons, carry, aim, tools.
//   Input: when loadout.wantsAttack() (armed / carrying / mount.usesAttack) the attack button belongs to the weapon and
//   an action edge from the same press (LMB / RT also set action) is swallowed; unarmed, attack (X / LMB / RT) acts as action.
//   Action priority: mount, carry drop / pick up (1.6 m, 120 deg in front), powerup onAction, dive. Carrying blocks
//   dive / pound / wall slide. faceLock (aiming) turns the hero to the camera yaw. Mounts: seatYaw (rad offset),
//   riderPose ('ride'|'sit'|'stand'|'hang'|'pilot'|'prone'|'play'), usesAttack -> mount.onAttack(player, ctx), allowLoadout.
//   ctx.gravityScale scales gravity (1 = unchanged feel). loadout.hitstopT > 0 freezes the hero for a few ms.
// - W3-feel: hurt() while riding a protectsPlayer mount calls mount.onRiderHurt(n, opts) instead (no heart lost here).
//   New states 'ledge' (hanging: jump / hold toward = climb, crouch / hold away = drop, jump + away = wall jump, sideways
//   = shimmy) and 'climb'. Player body opts into collision cornerCorrect (head clipping a ceiling edge slides around it)
//   and ledgeAssist (wider landing footprint + inward pull). airBase = momentum inherited from moving ground while airborne.
// - W4 hooks: tuningMods (Set of fn(t), applied last in _computeTuning, for a zone or a piece he is on; what changes Lad himself goes through ctx.effects); powerup defs may define
//   step(player, dt, ctx) (called once per substep, before tuning, also while dead / mounted); removePowerup(id) is public
//   (onLose runs; safe to call from step()).
// - W7-QA: wish is steered along a wall touched last substep (no sticky diagonal walls); body opts into collision cornerSlide
//   (flank clipping a box corner slides past it). Regression harness: dev/A/movement.test.mjs, dev/A/movement.bot.mjs.
// - V1-03 (v3 Feel stream; docs/design/feel.md): tuning lives in ./player/tuning.js (T0, derive()), state sets in
//   ./player/states.js; spin / twirl / roll / dive in ./player/moves.js, climbing in ./player/climb.js, swimming in
//   ./player/swim.js (mixins installed on this prototype). Public additions: stateClass ('ground'|'air'|'wall'|'ledge'|
//   'climb'|'swim'|'vehicle'|'held'|'dead'), climb ({kind, collider, normal}|null), water ({mode, depth, surfaceY?,
//   exitNormal?, inside, air}|null), swimSub, moveEnabled(name) / setMove(name, on) (level.ext.player.moves, knacks),
//   lowered capsule (body.height = lowHeight in crouch / crawl / slide / roll / dive; never stands up inside a ceiling).
//   Input: `spin` = spin (ground) / air spin / swim dash, also with gear in hand; unarmed `attack` = punches; `run` = run. Input without a
//   `spin` button, or marked oldScheme (recordings made before it), keeps the old rule: unarmed `attack` = the spin. An `action` edge from the
//   same press as an `attack` edge (LMB sets both) is always swallowed. Hit kinds added: 'spin', 'roll', 'dash'.
//   Events added: 'playerMove' {name}, 'playerClimb' {kind, on}, 'playerAir' {seconds, max}. Collider flags read: climb
//   (desc.climb or flags.climb), slick (no wall slide / kick), grip (no slide for 1 s). level.ext.player: {moves, feel,
//   custom, air}. No Math.random in this file (cosmetic PRNG).
// - W4K: _wish() ends with applyViewProfile(this, w, move, cam) (./player/viewProfile.js): the view kit's per-World profile may
//   edit the wish (side-scroller / top-down / fixed rooms); no profile = unchanged. Not called while there is no stick input.
import { hitview, seeHit } from '../systems/hitview.js';
import * as THREE from 'three';
import { TUNING, MASK } from '../core/constants.js';
import { powerOf } from '../systems/toughness.js';
import { harmOf, saved, slipped } from './heroHits.js';
import { clamp, approach, angleApproach, wrapAngle, DEG } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { POWERUPS, powerupName } from './powerups.js';
import { madeInLegacy } from '../systems/pieceEra.js';
import { PlayerModel } from './PlayerModel.js';
import { Loadout } from '../systems/loadout.js';
import { crushPlayer } from '../systems/hazards.js';
import { T0, STRIKES, CHARGE, derive, rollPace } from './player/tuning.js';
import { rockBack } from '../systems/brawl.js';
import { movesetOf, applyFeel, jumpScales, applyJumpScales, airJumpsOf, runBoostOf, followFrom, chainKey, JUMPS } from './player/moveset.js';
import { RUN_AIR, PUNCH_KEEP, PUNCH_AIR, AIR_STATES, APEX_STATES, CUTTABLE, POUNDABLE, DIVEABLE, WALLSLIDE_FROM, GLIDE_FROM, GRAB_FROM, LOW_STATES, SQUAT_STATES, OF_SKID, CLIMB_STATES, SUIT_STATES, SUIT_AIR, SUIT_KEEP, stateClassOf, REQUIREMENTS, MOVE_NAMES } from './player/states.js';
import { MovesMixin } from './player/moves.js';
import { FightMixin } from './player/fight.js';
import { planOver, advanceOver, followRim } from './player/climbOver.js';
import { ClimbMixin } from './player/climb.js';
import { SwimMixin } from './player/swim.js';
import { SuitMixin } from './player/suits.js';
import { HeroMovesMixin } from './player/heromoves.js';
import './player/suitdefs.js'; // registers the 24 power suits (W3-10)
import { SuitHudMixin } from './player/suithud.js';
import { seatOffset } from './player/sockets.js';
import { poundLift } from './bouncy.js';
import { ridesAlong, moveRide } from './rideMove.js';
import { diveBtn, divePressed } from '../input/diveButton.js';
import { applyViewProfile } from './player/viewProfile.js';
import { whoPlays } from '../game/Areas.js';
const PROBE_MAX = 0.03; // metres a substep: how far he feels for a wall he is running along
const _brink = new THREE.Vector3();

export { T0, derive };
const NULL_BTN = { pressed: false, held: false, released: false };
const NULL_INPUT = { move: { x: 0, z: 0 }, jump: NULL_BTN, crouch: NULL_BTN, action: NULL_BTN, dive: NULL_BTN, respawn: NULL_BTN, look: { dx: 0, dy: 0 }, zoom: 0 };
const flagsOf = (c) => c?.flags ?? c?.desc?.flags ?? {};
const toVec = (p, out = new THREE.Vector3()) => (p ? (Array.isArray(p) ? out.set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0) : out.set(p.x ?? 0, p.y ?? 0, p.z ?? 0)) : out.set(0, 0, 0));
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _down = new THREE.Vector3(0, -1, 0);
const _ll = [0, 0], _lq = [0, 0], _ld = [0, 0], _ov = { out: [] }, _lr = new THREE.Vector3(), _lo = new THREE.Vector3(), _st = { out: [] };

export class PlayerController {
  constructor(ctx, spawn = {}) {
    this.ctx = ctx || {};
    this.isPlayer = true;
    this.pos = toVec(spawn.pos);
    this.vel = new THREE.Vector3();
    this.yaw = spawn.yaw ?? 0;
    this.spawnPos = this.pos.clone(); this.spawnYaw = this.yaw;
    this.scale = 1;
    this.radius = TUNING.radius; this.height = TUNING.height;
    this.body = { pos: this.pos, vel: new THREE.Vector3(), radius: this.radius, height: this.height, stepHeight: TUNING.stepHeight, snap: TUNING.snap, owner: this,
      grounded: false, groundCollider: null, groundNormal: null, wallNormal: null, hitCeiling: false, water: null, overlaps: [], isPlayer: true,
      cornerCorrect: 0.3, ledgeAssist: true, cornerSlide: true };
    this.grounded = false; this.groundCollider = null; this.groundNormal = new THREE.Vector3(0, 1, 0);
    this.state = 'idle'; this.stateTime = 0; this.prevState = 'idle';
    this.invincible = false; this.dead = false; this.mounted = null;
    this.time = 0;
    this.coyoteT = 0; this.bufferT = 0; this.sinceLand = 1; this.chain = 0;
    this.controlLock = 0; this.iframes = 0; this.mountCooldown = 0; this.stunT = 0;
    this.airJumpsLeft = 0; this.diveUsed = false; this.jumpCutDone = false; this._cutT0 = 0; this._cutPt = 0; this._cutPy = 0; this._cutFrames = 0; this._cutRel = -1;
    this.wallN = new THREE.Vector3(); this.wallT = 1; this._walls = []; this._probe = new THREE.Vector3(); this._brace = 0; this._pinned = false; // walls touched last, push that keeps him on them
    this._kickNormal = new THREE.Vector3(); this._kickHeld = false;
    this.ext = new THREE.Vector3();
    this.poundPhase = 0; this.deadT = 0; this.deathReason = '';
    this.powerups = []; // [{id, t (remaining s or Infinity), order, worn (see givePowerup)}]
    this.tuningMods = new Set(); // W4: fn(t) applied after powerups / loadout / gravity / effects
    this._puOrder = 0;
    this.fireballs = [];
    this.waterSurface = null;
    this.lastImpact = 0;
    this._dustT = 0; this._diveHits = new Set(); this._strokeT = 0; this._bubbleT = 0;
    // V1-03: moves, climbing, swimming
    this._spinHits = new Set(); this._spinCd = 0; this._spinQueued = false; this.airSpinUsed = false; this._stopT = 0;
    // run and punches (player/moves.js)
    this.sprinting = false; this.sprintT = 0; this.skidHard = false; this._runFade = false; this._airCap = 0; this._puffCd = 0;
    this.punch = null; this._punchN = 0; this._punchGap = 9; this._punchWait = 0; this._spinWait = 0; this._attackWait = false; this._skidRun = false;
    this.strike = null; this._recover = 0; this._next = null; this._whirlWait = 0; this._punchLow = false; this._kicks = 0; this._kickHang = 0; this._airWhirled = false; this._hitRun = 0; this._hitRunT = 0; // player/fight.js
    this._pivotT = 0; this._pivotX = 0; this._pivotZ = 0; this._skidT = 0;
    this.lowered = false; this._forcedLow = false; this._lastLandKind = ''; this._ljKind = ''; this._rollAir = false;
    this._wsAwayT = 0; this._gripT = 0;
    this.climb = null; this._releasedGrip = null; this._climbCd = 0; this.climbPhase = 0;
    this.suit = null; this.suitReserve = null; this.unseen = false; this.heroMove = null; this._hm = {}; // W3-10 suits + hero signature moves
    this.handlesWaterFlow = true; // V1-07 hand-off: swim.js applies water currents and body velocity itself
    this.water = null; this.swimSub = null; this.swimPitch = 0; this._dash = null; this._dashCd = 0; this._swimIdleT = 0;
    this._cosm = createRng('hero-cosmetic'); // cosmetic randomness only (sfx pitch jitter); gameplay never draws from it
    const ep = this._moveset = movesetOf(this.ctx.level); // game < main area < level (player/moveset.js)
    this._moves = new Map(); this._airFrom = 'jump'; this._hang = 1;
    this.resetMoveset(true);
    this._feel = ep.feel || 'standard'; this._custom = ep.custom || null; this._airJumps = airJumpsOf(ep);
    // P2 movement options (level.ext.player.<key> === true; absent = off): wallRefresh = a wall kick refills the air spin (the old
    // unlimited single-wall climb), tripleTurn = the jump chain survives a sharp turn-around (> 120 deg, the skid threshold)
    this._wallRefresh = ep.wallRefresh === true; this._tripleTurn = ep.tripleTurn === true; this._runBoost = runBoostOf(ep); this._airSpun = this._airRolled = false; this._chainDir = null;
    const air = +ep.air; this.airMax = air > 0 ? Math.min(600, air) : 0; this.airLeft = this.airMax;
    this._t = { ...T0 };
    this.body.maxSlopeDeg = T0.maxSlopeDeg;
    // cooperation with entities that position the player themselves (cannon barrel, zipline, warp charge, crusher eject):
    // if pos changed between our substeps without going through our API, we are "held" for that substep and skip physics.
    this.held = false; this.heldBy = null; this.hiddenExt = false;
    this._endPos = this.pos.clone(); this._apiMoved = true;
    this._w = { x: 0, z: 0, mag: 0 };
    this._slopeVy = 0; this._embedT = 0; this._stepPhase = 0; this._bounceT = 9;
    // W3-feel: momentum inherited from moving ground while airborne (air drag works relative to it), ledge hang state
    this.airBase = new THREE.Vector3(); this._edgeT = 9;
    this.ledge = { col: null, n: new THREE.Vector3(), y: 0, cd: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), towardT: 0 };
    this._ovOpts = { out: [] }; this._ejectOpts = { out: [] };
    this.hearts = 3; // only used when ctx.game is missing
    this.model = new PlayerModel(this.ctx.kit, this.ctx, whoPlays(this.ctx.level));
    this.object3D = this.model.root;
    const parent = this.ctx.root || this.ctx.scene;
    if (parent && !this.object3D.parent) parent.add(this.object3D);
    if (parent && this.model.shadow && !this.model.shadow.parent) parent.add(this.model.shadow);
    if (parent && this.model.trail && !this.model.trail.parent) parent.add(this.model.trail);
    this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.yaw;
    this._fAct = { pressed: false, held: false, released: false }; this._fDive = { pressed: false, held: false, released: false, linked: false }; this._fin = null; this._finSrc = null; this._rp = null;
    this.loadout = null;
    try { this.loadout = new Loadout(this, this.ctx); } catch (e) { console.error('[Loadout]', e); }
  }
  get faceLock() { return this.loadout?.faceLock ?? null; }
  // attack/action arbitration (see header). Returns an input view whose `action` and `dive` are filtered; other fields read through.
  // V1-03: an action edge that arrives with an attack edge (LMB / RT set both) belongs to the attack (weapon, or unarmed spin).
  _filterInput(input) {
    const k = input.attack;
    if (!k || (!k.pressed && !k.held && !k.released)) return input;
    if (this._finSrc !== input) { this._fin = Object.create(input); this._fin.action = this._fAct; this._finSrc = input; }
    const a = input.action || NULL_BTN, fa = this._fAct;
    fa.pressed = !!a.pressed && !k.pressed; fa.held = !!a.held && !k.held; fa.released = !!a.released && !k.released;
    const d = input.dive, fd = this._fDive; this._fin.dive = d && fd; // without one, Interact stands in (input/diveButton.js)
    if (d) { fd.linked = !!d.linked; fd.pressed = !!d.pressed && !k.pressed; fd.held = !!d.held && !k.held; fd.released = !!d.released && !k.released; }
    return this._fin;
  }

  // Interact held to carry something, and attack held after putting it down, are used up until they are let go: nothing else he does reads
  // them as held (getting off a ride, a suit's power, a charged swing). A new press still counts. crouchSpent: a crouch that was half of a throw.
  _spentView(input) {
    if (!this.actionSpent && !this.attackSpent && !this.crouchSpent) return input;
    const v = Object.create(input), a = input.action;
    if (this.actionSpent) { v.action = { pressed: !!a?.pressed, held: false, released: false, capture: a?.capture }; if (input.dive?.linked) v.dive = { pressed: input.dive.pressed, held: false, released: false, linked: true }; }
    if (this.attackSpent) v.attack = NULL_BTN;
    if (this.crouchSpent) v.crouch = NULL_BTN;
    return v;
  }

  // ---------- derived flags ----------
  get isPounding() { return this.state === 'pound' || this.poundThrough === true; } // poundThrough: World is still going through the foes one pound came down on
  get isDiving() { return this.state === 'dive' || this.state === 'slide' || this.state === 'roll' || (this.state === 'swim' && !!this._dash); }
  // does running into a foe like this harm it? A swim dash does. A plain dive and a roll only get him somewhere (w); the flying kick is the dive that hits.
  get diveHurts() { return this.isDiving && !((this.state === 'dive' || this.state === 'slide') && !this._t.diveHurts || this.state === 'roll' && !this._t.rollHurts); }
  get isSwimming() { return this.state === 'swim'; }
  get isClimbing() { return CLIMB_STATES.has(this.state); }
  get onHandhold() { return this.isClimbing || this.state==='ledge' || this.state==='climb'; }
  get isSpinning() { return this.state === 'spin' || (this.state === 'airspin' && this.stateTime < this._t.airSpinTime); }
  get stateClass() { return stateClassOf(this); }
  // an armed spell card stands in for the attack, and so does the marked one while he aims with nothing else to shoot
  // (Input delivers attack presses as `cast` while this holds)
  castsWithAttack(aimHeld = false) {
    const S = this.ctx.spells;
    return !!(S?.armed || this.loadout?.aimsSpell?.(aimHeld)) && S.deck?.length > 0 && !this.dead && !this.loadout?.carry?.item && !this.isHeldBy?.('borrow')
      && (!this.mounted || !!this.mounted.allowLoadout) && !this.onHandhold;
  }
  castsWhileRiding() { return !!this.mounted?.allowLoadout; }
  // maker toggles / knacks (feel.md section 10): unknown names default to on
  moveEnabled(name) { if (this.suit?.def.noMoves.includes(name)) return false; const required=REQUIREMENTS[name];
    if(Array.isArray(required)&&required.some(k=>!this.moveEnabled(k)))return false;
    return (this._rule.moves[name] ?? this._zoneMoves?.[name] ?? this.ctx.effects?.move(name) ?? this._moves.get(name)) !== false; }
  // whether his own set has the move, whatever a rule, a zone, clothes or a suit say right now
  knowsMove(name) { return this._moves.get(name) !== false; }
  // from a rule it wins over everything, zones included, until resetMoveset(); otherwise (abilities) it changes the level's own set
  setMove(name, on = true, { rule = false } = {}) { if (rule) this._rule.moves[name] = !!on; else this._moves.set(name, !!on); this._emit('playerKnack', { name, on: !!on }); return true; }
  // What may follow the move in progress (player/moveset.js FOLLOW_FROM x FOLLOW_NEXT). `dflt` = the standard rule's answer right now;
  // the maker's choice (rules first, then Move Zones, level, game) wins over it. An allowed follow-up is still once per air time, so
  // two moves that allow each other cannot keep Lad up for ever; allowing a move after itself lifts that. (A dive flip always has a
  // dive behind it, so its own dive is not counted against it; the flip itself is the once.)
  canFollow(next, dflt = true) {
    if (this.onHandhold || this.state === 'swim') return dflt; // hanging on or swimming is not a follow-up
    const from = this._airFrom; let v;
    if (this._airPunched) v = this._chainRule('punch', next); // a punch is no state of its own: what it leaves open, the move under it decides
    if (v === undefined && from) v = this._chainRule(from, next);
    if (v === undefined) return dflt;
    if (!v || dflt || from === next) return v;
    return !(next === 'airSpin' ? this._airSpun : next === 'dive' ? this._dove && from !== 'rollout' : next === 'groundPound' ? this._pounded : next === 'rollout' ? this._airRolled : false);
  }
  _chainRule(from, next) { const k = chainKey(from, next); return this._rule.chains[k] ?? this._zoneChains?.[k] ?? this._moveset.chains?.[k]; }
  // rule actions (logic/actions.js comboMove / jumpSize / resetMoves); the level record itself is never written
  setChain(from, next, on = true) { const c = this._rule.chains, k = chainKey(from, next); if (on == null) delete c[k]; else c[k] = !!on; }
  setJump(name, size) {
    if (!JUMPS[name]) return false;
    const j = this._rule.jumps; if (size) j[name] = { ...j[name], ...size }; else delete j[name];
    this._sizes = null; return true;
  }
  // forget what rules changed; `fresh` (a new or restarted level) also puts back the level's own record, before abilities add theirs
  resetMoveset(fresh = false) {
    const m = this._moveset; const was = fresh ? null : MOVE_NAMES.map((n) => this.moveEnabled(n));
    this._rule = { moves: {}, chains: {}, jumps: {} }; this._sizes = null;
    if (fresh) { this._moves.clear(); for (const [k, v] of Object.entries(m.moves || {})) this._moves.set(k, !!v); }
    if (was) MOVE_NAMES.forEach((n, i) => { const on = this.moveEnabled(n); if (on !== was[i]) this._emit('playerKnack', { name: n, on, reset: true }); });
  }
  // Move Zones (kits/view/runtime.js moveFields): null = none. `sizes` keeps its identity while the zones around the hero stay the same.
  setZoneMoves(moves = null, chains = null, sizes = null) {
    this._zoneMoves = moves; this._zoneChains = chains;
    if (sizes !== this._zoneSizes) { this._zoneSizes = sizes; this._sizes = null; }
  }
  _jumpSizes() {
    if (this._sizes) return this._sizes;
    const all = { ...this._moveset.jumps };
    for (const over of [this._zoneSizes, this._rule.jumps]) if (over) for (const k of Object.keys(over)) all[k] = { ...all[k], ...over[k] };
    return this._sizes = jumpScales(all, this._feel, this._custom);
  }
  // the air dive as spent (once per air time); every place that hands the air moves back writes false
  get diveUsed() { return this._diveUsed; }
  set diveUsed(v) { this._diveUsed = v; if (!v) this._dove = this._pounded = false; }
  static get MOVE_NAMES() { return MOVE_NAMES; }
  _isAir(st) { return AIR_STATES.has(st); }
  _move_(name, ability = name) {
    // Keep historical event names and fire once per action. Explicit
    // move rules can also match the name used by the ability switch.
    this._emit('playerMove', name === ability ? { name } : { name, ability });
  }
  _basicMove(name) {
    // These actions had no event in saved games. Don't make an existing
    // wildcard rule or the favourite-move score fire on every ordinary hop.
    this._emit('playerMove', { name, basic: true });
  }
  _rand() { return this._cosm(); }
  get forward() { return _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get hSpeed() { return Math.hypot(this.vel.x, this.vel.z); }

  // ---------- helpers ----------
  _audio(name, opts = {}) { try { this.ctx.audio?.play?.(name, { pos: this.pos, ...opts }); } catch (e) {} }
  _burst(kind, pos, opts) { try { this.ctx.particles?.burst?.(kind, pos || this.pos, opts || {}); } catch (e) {} }
  _emit(name, ...a) { try { this.ctx.events?.emit?.(name, ...a); } catch (e) {} }
  _shake(a, ms) { try { this.ctx.camera?.shake?.(a, ms); } catch (e) {} }
  setState(s) {
    if (s === this.state) { this._hang = 1; return; } // the same jump again: a resized one's longer hang was for its own take-off
    if (s !== 'launched' && s !== 'fall') this._launchFlight = false;
    // External launches, hits and support removal can all interrupt a
    // pull-up. Discard both surface pins before the next gravity change.
    if ((this.state==='ledge' || this.state==='climb') && s!=='climb' && s!=='ledge') {
      this.ledge.col = null; this.ledge.path = null; this.ledge.pending = null;
    }
    if (s !== 'getup') this._feetFirst = this._skidJump = false;
    this._ofSkid = OF_SKID.has(s) && (this._ofSkid || this.state === 'brake' && this.prevState !== 'flykick'); // begun while skidding to a stop; the skid that ends such a kick does not count again
    this._squat = SQUAT_STATES.has(s) && (this._squat || this.state === 'crouch' || this.state === 'crouchslide');
    this.prevState = this.state; this.state = s; this.stateTime = 0;
    if (this.punch && !PUNCH_KEEP.has(s) && s !== this.punch.from) this._endPunch();
    if (this.strike && s !== this.strike.def.state) this._endStrike(); if (this._charge && s !== 'windup') { if (this._charge.t < CHARGE.tap && PUNCH_AIR.has(s)) this._punchWait = this._t.punchBuffer; this._charge = null; } // he jumped before it was more than a press: a jump kick
    if (!RUN_AIR.has(s)) { this.sprinting = this._runFade = false; this._airCap = 0; }
    this._airFrom = followFrom(s, this._airFrom, this.grounded); this._hang = 1; this._steppedOff = false; if (s !== 'fall' && s !== 'glide' && s !== 'wallslide' || this.grounded) this._airPunched = false;
    this.model?.onState?.(s, this.prevState);
  }
  setScale(s) {
    this.scale = s; this.radius = TUNING.radius * s; this.height = TUNING.height * s;
    this.body.radius = this.radius; this.body.height = this.lowered ? Math.min(this.height, this._t.lowHeight * s) : this.height; this.body.stepHeight = TUNING.stepHeight * Math.max(1, s * 0.9);
  }
  _computeTuning() {
    const t = this._t = { ...T0 };
    for (const p of this.powerups) POWERUPS[p.id]?.tuning?.(t, p);
    if (this.suit) this._suitTune(t);
    if (this.heroMove) this._heroTune(t);
    if (this.loadout) { try { this.loadout.tuning(t); } catch (e) { console.error(e); } }
    const gs = this.ctx.gravityScale;
    if (Number.isFinite(gs) && gs > 0 && gs !== 1) { t.gravityUp *= gs; t.gravityDown *= gs; t.longJumpGravity *= gs; t.swimGravity *= gs; }
    if (this._feel !== 'standard') applyFeel(t, this._feel, this._custom);
    t.airJumps += this._airJumps;
    const sizes = this._jumpSizes(); if (sizes.length) applyJumpScales(t, sizes);
    const balance=this.ctx.level?.ext?.balance;
    if(balance){t.runSpeed*=balance.run??1;t.jumpVel*=balance.jump??1}
    this.ctx.effects?.tune(t, this); // clothes, rules, abilities, heroes, modifiers (play/effects.js)
    if (this.tuningMods.size) for (const f of this.tuningMods) { try { f(t, this); } catch (e) { console.error('[tuningMod]', e); } }
    t.sprintSpeed = Math.max(t.runSpeed, Math.min(t.sprintMax, t.runSpeed * (this._runBoost || t.sprintMul)));
    rollPace(t, this.moveEnabled('run'));
    return t;
  }
  _wish(input) {
    const m = input.move || NULL_INPUT.move;
    const mag = Math.min(1, Math.hypot(m.x || 0, m.z || 0));
    const o = this._w;
    if (mag < 0.08) { o.x = 0; o.z = 0; o.mag = 0; return o; }
    const cam = this.ctx.camera, cy = (Number.isFinite(cam?.inputYaw) ? cam.inputYaw : cam?.yaw) ?? this.yaw; // camera.md 9.1 held reference
    const fx = Math.sin(cy), fz = Math.cos(cy), rx = -fz, rz = fx;
    let wx = rx * m.x + fx * m.z, wz = rz * m.x + fz * m.z;
    const l = Math.hypot(wx, wz) || 1;
    o.x = wx / l; o.z = wz / l; o.mag = mag;
    // side2d lane (cam_volume side2d / level.ext.camera.style 'side2d', feel.md 9): only the lane axis counts
    const lane = cam?.lane;
    if (lane && Number.isFinite(lane.axisYaw)) {
      const ax = Math.sin(lane.axisYaw), az = Math.cos(lane.axisYaw), d = o.x * ax + o.z * az;
      if (Math.abs(d) < 0.2) { o.x = 0; o.z = 0; o.mag = 0; } else { const sg = d > 0 ? 1 : -1; o.x = ax * sg; o.z = az * sg; o.mag = mag * Math.min(1, Math.abs(d) * 1.25); }
    }
    return applyViewProfile(this, o, m, cam); // W4K view kit (player/viewProfile.js): no-op unless ctx.viewProfile is set
  }
  // the walls this move touched, each direction once
  _rememberWalls(b) {
    const N = this._walls; let n = 0;
    for (const k of b.contacts) {
      if (k.kind !== 'side') continue; const l = Math.hypot(k.normal.x, k.normal.z); if (l < 1e-6) continue;
      const x = k.normal.x / l, z = k.normal.z / l; let same = false;
      for (let i = 0; i < n; i++) if (N[i].x * x + N[i].z * z > 0.995) { same = true; break; }
      if (!same) { const v = N[n] || (N[n] = { x: 0, z: 0 }); v.x = x; v.z = z; n++; }
    }
    N.length = n;
  }
  // Pressing diagonally into walls he touched last substep: steer along them instead of into them. Without this the grip term ate the
  // along-wall speed every substep (45 degrees into a wall decayed to ~1.4 m/s: "sticky walls").
  // Every touched wall counts, not only the last one: in a crease the way along one wall leads into the other, and steering by whichever
  // was touched last sent him back and forth between them. With no way out that he is asking for, he is pinned: he stands and pushes.
  _steerAlongWalls(w, dt, t) {
    const was = this._brace; let want = 0;
    this._brace = 0; this._pinned = this._along = false; this._probe.set(0, 0, 0);
    if (this.wallT < 0.025 && w.mag > 0 && this.state !== 'wallslide') {
      const N = this._walls, n = N.length, rx = w.x, rz = w.z; let into = 0, bx = 0, bz = 0, best = -1, open = true;
      for (let i = 0; i < n; i++) into = Math.min(into, rx * N[i].x + rz * N[i].z);
      if (into < 0) {
        for (let i = 0; i < n; i++) { // along each wall he pushes into: free of the others? The freest way he is asking for wins
          const d = rx * N[i].x + rz * N[i].z; if (d >= 0) continue;
          const x = rx - d * N[i].x, z = rz - d * N[i].z; let free = true;
          for (let j = 0; j < n; j++) if (j !== i && x * N[j].x + z * N[j].z < -0.02) { free = false; break; }
          if (free && x * rx + z * rz > best) { best = x * rx + z * rz; bx = x; bz = z; }
        }
        open = best >= 0;
        if (this.grounded && (this.state === 'run' || this.state === 'idle') && !this.ctx.camera?.lane) {
          // Keep touching the wall although the push into it is steered away: over a slope, or round a curved side, the wall draws back
          // a little every substep, and losing it for a moment turned him and his pose there and back many times a second. The sweep
          // alone gets this, never more than his own run would have carried him, so jump and carry velocity never change.
          const k = w.mag * Math.min(0.001 + dt * this.hSpeed, PROBE_MAX);
          this._probe.set((open ? bx - rx : -rx) * -k, 0, (open ? bz - rz : -rz) * -k);
          want = open ? clamp((-into - 0.58) * 3, 0, 1) * w.mag : w.mag;
          this._braceX = rx; this._braceZ = rz; this._pinned = !open; this._along = open;
        }
        const tl = open ? Math.hypot(bx, bz) : 0;
        if (tl > 0.12) { w.x = bx / tl; w.z = bz / tl; w.mag *= tl; } // (head-on: keep it, the push still turns us to face the wall)
      }
    }
    this._brace = approach(was, want, 12 * dt); if (!want && this.wallT >= 0.025) this._brace = 0;
  }
  // side2d lane: cancel drift across the lane axis and ease the hero back onto the line through lane.origin
  _laneHold(dt) {
    const lane = this.ctx.camera?.lane; if (!lane || !Number.isFinite(lane.axisYaw) || !(dt > 0)) return;
    const px = Math.cos(lane.axisYaw), pz = -Math.sin(lane.axisYaw); // perpendicular to the axis (sin a, cos a)
    const o = lane.origin; let off = 0;
    if (o && Number.isFinite(o.x) && Number.isFinite(o.z)) off = (this.pos.x - o.x) * px + (this.pos.z - o.z) * pz;
    const vp = this.vel.x * px + this.vel.z * pz, want = Math.max(-6, Math.min(6, -off * 6));
    this.vel.x += (want - vp) * px; this.vel.z += (want - vp) * pz;
  }
  _accelH(dt, w, maxSpeed, accel, decel, grip, reverseAccel = accel) {
    let vx = this.vel.x, vz = this.vel.z;
    if (w.mag <= 0) {
      const s = Math.hypot(vx, vz);
      if (s > 1e-4) { const ns = Math.max(0, s - decel * dt); vx *= ns / s; vz *= ns / s; }
    } else {
      let par = vx * w.x + vz * w.z;
      let px = vx - par * w.x, pz = vz - par * w.z;
      const target = maxSpeed * w.mag;
      if (par < target) par = Math.min(target, par + (par < 0 ? reverseAccel : accel) * dt);
      else par = Math.max(target, par - decel * dt);
      const pl = Math.hypot(px, pz);
      if (pl > 1e-4) { const npl = Math.max(0, pl - grip * dt); px *= npl / pl; pz *= npl / pl; }
      vx = par * w.x + px; vz = par * w.z + pz;
    }
    this.vel.x = vx; this.vel.z = vz;
  }
  // along a wall: the last few degrees come gently, so a rough or many-sided wall does not twitch him
  _faceSoftly(x, z, rate, dt) { if (Math.abs(x) + Math.abs(z) > 1e-4) this._faceToward(x, z, Math.min(rate, (0.02 + Math.abs(wrapAngle(Math.atan2(x, z) - this.yaw))) * 16 * dt)); }
  _faceToward(x, z, rate) { if (Math.abs(x) + Math.abs(z) < 1e-4) return; this.yaw = angleApproach(this.yaw, Math.atan2(x, z), rate); }
  _dust(count = 4, speed = 2, pos = this.pos) { this._burst('dust', pos, { count, speed, size: 0.35 * this.scale }); }

  // ---------- public API ----------
  // W5: stun(seconds) - the hero keeps physics (gravity, knockback, conveyors) but ignores move / jump / action / attack /
  // spells for `seconds` (max of current and new, capped at 5 s); dizzy sparkles circle the head. Look / zoom / respawn
  // still work. Returns false when dead / invincible. Emits 'playerStunned' {seconds}; player.stunned getter.
  stun(seconds = 1) {
    const s = Math.min(5, +seconds || 0);
    if (!(s > 0) || this.dead || this.invincible) return false;
    const was = this.stunT > 0;
    this.stunT = Math.max(this.stunT || 0, s);
    if (!was) { this._stunFx = 0; this._emit('playerStunned', { seconds: s }); this._audio('bonk'); this.model?.squash?.(0.8); }
    return true;
  }
  get stunned() { return this.stunT > 0; }
  _stunStep(dt, input) {
    this.stunT -= dt;
    if (this.dead) { this.stunT = 0; return input; }
    if ((this._stunFx = (this._stunFx || 0) - dt) <= 0) {
      this._stunFx = 0.18; const a = this.time * 9, r = 0.35 * this.scale;
      this._burst('sparkle', _c.set(this.pos.x + Math.cos(a) * r, this.pos.y + this.height + 0.15, this.pos.z + Math.sin(a) * r), { count: 1, size: 0.5, speed: 0.4, color: 0xfff27a });
    }
    const si = this._stunIn || (this._stunIn = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, jump: NULL_BTN, crouch: NULL_BTN, action: NULL_BTN, dive: NULL_BTN, run: NULL_BTN, spin: NULL_BTN, attack: NULL_BTN, aim: NULL_BTN, cast: NULL_BTN, swap: NULL_BTN, drop: NULL_BTN, spellSel: -1, spellCycle: 0 });
    si.respawn = input.respawn || NULL_BTN; si.look = input.look || NULL_INPUT.look; si.zoom = input.zoom || 0;
    return si;
  }
  hurt(n = 1, opts = {}) {
    const field=this.ctx.worldRef?.gravity;
    if(this.gravityFrame&&field&&!field.inFrame){
      const local=opts.from?{...opts,from:toVec(opts.from).applyQuaternion(this.gravityFrame.inv)}:opts;
      return field.run(this,()=>this.hurt(n,local));
    }
    if (this.dead || this.invincible || this.iframes > 0 || this.strike?.def.ghost || this._meetsFist(opts.attacker, this._t)) return false;
    if (this.mounted?.protectsPlayer) { try { this.mounted.onRiderHurt?.(n, opts); } catch (e) { console.error(e); } return false; }
    try { if (this.loadout?.blocksHit?.(opts)) { this.iframes = 0.35; return false; } } catch (e) {}
    // W3-10: hero signature moves (Brightshield) and suits may turn a hit away ('immune'), count it without losing the suit
    // ('kept', hitsToLose 2-3) or never be lost to hits ('never': the hit costs hearts as without a suit)
    if (this.heroMove && this._heroHurt(n, opts)) return false;
    if (slipped(this.ctx, this)) { this.iframes = this._t.iframes; return false; }
    const sh = this.suit ? this._suitHurt(n, opts) : null;
    if (sh === 'immune') return false;
    if (sh === 'kept') {
      this.iframes = this._t.iframes; this._emit('playerHurt', { amount: 0, from: opts.from, powerupLost: null, suitHit: this.suit?.id });
      this._audio('hurt', { pitch: 1.3 }); this._shake(0.2, 160); this._burst('star', _b.copy(this.pos).setY(this.pos.y + this.height * 0.8), { count: 6 });
      this.model?.squash?.(0.8); this.model?.flashSuit?.();
      const f = opts.from ? toVec(opts.from, _c) : null; if (f && opts.knockback !== false && !SUIT_STATES.has(this.state)) { const dx = this.pos.x - f.x, dz = this.pos.z - f.z, l = Math.hypot(dx, dz) || 1; this.vel.x = dx / l * 6; this.vel.z = dz / l * 6; this.vel.y = Math.max(this.vel.y, 6); this.grounded = false; this.setState('hurt'); this.controlLock = 0.3; }
      return true;
    }
    if (this.suit && SUIT_STATES.has(this.state)) this._suitExitState();
    this.iframes = this._t.iframes;
    try { this.loadout?.onHurt?.(); } catch (e) { console.error(e); }
    // a non-timed powerup absorbs the hit
    const absorb = [...this.powerups].filter((p) => !(POWERUPS[p.id]?.duration > 0) && POWERUPS[p.id]?.absorbsHit !== false && !(sh === 'never' && POWERUPS[p.id]?.suit)).sort((a, b) => b.order - a.order)[0];
    let heartsLeft = 1;
    if (absorb) { this._removePowerup(absorb.id); this._burst('poof', _b.copy(this.pos).setY(this.pos.y + this.height * 0.6), { count: 10 }); }
    else heartsLeft = this._loseHearts(n,opts.attacker);
    this._emit('playerHurt', { amount: absorb ? 0 : n, from: opts.from, powerupLost: absorb?.id || null });
    this._audio('hurt');
    this._shake(0.25, 200);
    if (this.mounted) this.dismount(true);
    if (heartsLeft <= 0) { this.kill(opts.reason || 'hurt'); return true; }
    const kb = opts.knockback === false ? 0 : typeof opts.knockback === 'number' ? opts.knockback : this._t.knockH;
    let dx = -Math.sin(this.yaw), dz = -Math.cos(this.yaw);
    // A hit from a creature on the next face must launch along Lad's
    // tangent, even when the attack is evaluated in the creature's frame.
    const incomingFrame=field?.inFrame,ownFrame=this.gravityFrame;
    const crossFrame=incomingFrame&&incomingFrame!==ownFrame;
    if(crossFrame&&opts.from){
      const delta=this.pos.clone().sub(toVec(opts.from,_b)).applyQuaternion(incomingFrame.q);
      if(ownFrame)delta.applyQuaternion(ownFrame.inv);
      const len=Math.hypot(delta.x,delta.z);
      if(len>.001){dx=delta.x/len;dz=delta.z/len}
    }else if (opts.from) { const f = toVec(opts.from, _b); const ddx = this.pos.x - f.x, ddz = this.pos.z - f.z, l = Math.hypot(ddx, ddz); if (l > 1e-3) { dx = ddx / l; dz = ddz / l; } }
    if (this.climb) { this._leaveClimb(); if (CLIMB_STATES.has(this.state)) this.setState('fall'); }
    this._dash = null;
    if (kb > 0) {
      this.vel.set(dx * kb, this.state === 'swim' ? 3 : this._t.knockV, dz * kb);
      if(crossFrame){if(ownFrame)this.vel.applyQuaternion(ownFrame.q);this.vel.applyQuaternion(incomingFrame.inv)}
      this.airBase.set(0, 0, 0); this.ledge.col = null;
      if (this.state !== 'swim') { this.yaw = Math.atan2(-dx, -dz); this.grounded = false; this.setState('hurt'); this.controlLock = this._t.hurtLock; }
    }
    this.model?.squash?.(0.75);
    return true;
  }
  _loseHearts(n,attacker) {
    const g = this.ctx.game, k = powerOf(this.ctx, attacker); n = this.ctx.kits?.rpg ? n * k * harmOf(this.ctx) : g?.hitHearts?.(n, k * harmOf(this.ctx)) ?? n * k; // what a hit takes: core/health.js
    if (g) {
      if (typeof g.damage === 'function') { g.damage(n,attacker); return saved(this.ctx, this, g.hearts ?? 1); }
      g.hearts = Math.max(0, (g.hearts ?? 3) - n); return g.hearts;
    }
    this.hearts = Math.max(0, this.hearts - n); return this.hearts;
  }
  kill(reason = 'hurt') {
    if (this.dead) return;
    if (this.mounted) this.dismount(true);
    if (this.climb) this._leaveClimb(false);
    this._dash = null; this.swimSub = null;
    this.dead = true; this.deadT = 0; this.deathReason = reason;
    // death-loop breaker: killed again after a checkpoint respawn without ever standing, swimming, climbing or riding -> that
    // checkpoint is a trap (void below, hazard on it): fall back to the previous one / the start next time
    const ss = this._sinceSpawn, gm = this.ctx.game;
    if (ss && !ss.safe && ss.cp && reason !== 'time' && gm?.checkpoint === ss.cp) { try { gm.rejectCheckpoint?.(); } catch (e) {} }
    this._sinceSpawn = null;
    try { this.loadout?.onHurt?.(); } catch (e) { console.error(e); }
    this.setState('dead');
    this.vel.set(0, 0, 0);
    this.clearPowerups();
    this._audio('die');
    this._emit('playerDied', { reason });
    if (reason === 'lava' || reason === 'fire') this._burst('smoke', this.pos, { count: 14 });
    if (reason !== 'fall') this._shake(0.3, 300);
  }
  bounce(vy, opts = {}) {
    if(this.gravityFrame&&!this.ctx.worldRef.gravity.inFrame)return this.ctx.worldRef.gravity.run(this,()=>this.bounce(vy,opts));
    if (this.dead || this.mounted) return;
    const held = this._lastInput?.jump?.held || this.bufferT > 0;
    let v = vy ?? this._t.stompBounce;
    // stomp-class bounces (<= 13, e.g. enemies passing 11 or 12) all give the same 16 when jump is held; springs scale
    if (held) v = v <= 13 ? Math.max(v, this._t.stompBounceHeld) : v * 1.15;
    v = this.lastBounce = poundLift(this, v, this._t.stompBounceHeld); // a ground pound bounces higher off anything bouncy (bouncy.js)
    if(this.ctx.borrow?.host){
      const impulse=this.vel.clone().set(opts.vel?.x??0,v,opts.vel?.z??0);
      this.ctx.borrow.launch(impulse,.18,!opts.vel);return;
    }
    if (this.poundThrough) v = Math.max(v, this.vel.y); // several foes under one pound: the best bounce of them
    this.vel.y = v; this.bufferT = 0;
    this._bounceT = 0; this._bounceUp = !held && v <= 13; // a jump press shortly after a stomp still upgrades it
    if (opts.vel) { this.vel.x = opts.vel.x ?? this.vel.x; this.vel.z = opts.vel.z ?? this.vel.z; this.airBase.set(0, 0, 0); }
    if (this.state === 'ledge' || this.state === 'climb') this.ledge.col = null;
    if (this.climb) this._leaveClimb();
    this.grounded = false; this.body.grounded = false; this.coyoteT = 1;
    this.airJumpsLeft = this._t.airJumps; this.diveUsed = false; this.airSpinUsed = false; this._airSpun = this._airRolled = false; this.jumpCutDone = true;
    this._stompN = (this._stompN || 0) + 1;
    try { this.suit?.def.bounce?.(this); } catch (e) {}
    if (this.heroMove) this._heroBounce();
    if (this.suit && this.state === 'curl') { this.model?.squash?.(1.3); return; }
    this.setState(v > 20 ? 'jump3' : 'bounce'); this._airFrom = 'bounce'; this._hang = 1;
    this.model?.squash?.(1.3);
  }
  launch(v, opts = {}) {
    if (this.dead) return;
    if (this._skipLaunch) { this._skipLaunch = false; return; } // a suit shrugged off the lava that would launch us (Ember)
    if(this.ctx.borrow?.host){
      const impulse=this.vel.clone();toVec(v,impulse);
      this.ctx.borrow.launch(impulse,(opts.lockMs??350)/1000);return;
    }
    if (this.mounted) this.dismount(true);
    toVec(v, this.vel); this.airBase.set(0, 0, 0);
    this._apiMoved = true; this.held = false; this.hiddenExt = false;
    this.controlLock = (opts.lockMs ?? 350) / 1000;
    if (this.climb) this._leaveClimb();
    this._dash = null; this.swimSub = null;
    this.grounded = false; this.body.grounded = false; this.coyoteT = 1;
    this.airJumpsLeft = this._t.airJumps; this.diveUsed = false; this.airSpinUsed = false; this._airSpun = this._airRolled = false; this.jumpCutDone = true;
    const h = Math.hypot(this.vel.x, this.vel.z); if (h > 0.5) this.yaw = Math.atan2(this.vel.x, this.vel.z);
    this.setState('launched'); this._launchFlight = true; // R2: no dive until this shot lands (E mid-cannon-shot dove you short)
    this._audio('whoosh');
    this.model?.squash?.(1.3);
  }
  // S2 sweep: the body's contact lists (overlaps, climb, wall, water) describe where the last moveBody left it. After any jump in
  // position that did not go through moveBody (teleport, respawn, an entity writing pos) they are stale: the climb probe used to
  // re-grab the ladder you had just left from the stale overlap list and snap you back onto it from across the level.
  _dropContacts() {
    this._releasedGrip = null;
    this._leavingBlob=this._lastBlob=null;
    this._laneOffset=null;this._brace = 0; this._pinned = false; this._probe.set(0, 0, 0); this._walls.length = 0;
    const b = this.body; if (!b) return;
    if (Array.isArray(b.overlaps)) b.overlaps.length = 0;
    b.climb = null; b.wallCollider = null; b.water = null;
  }
  // fx_pingpong request: an explicit hold. hold(source, {hide = true, pos?}) freezes the hero where he is (or at pos): no
  // gravity / collision / input / footstep FX (state 'held'), and with hide the model stays hidden. release(source) ends that
  // source's hold; the hero falls / stands as usual once no hold is left. isHeldBy(source).
  hold(source = 'ext', o = {}) {
    (this._holds ||= new Map()).set(source, { hide: o.hide !== false });
    if (o.pos) { const q = o.pos; if (q.isVector3) this.pos.copy(q); else if (Array.isArray(q)) this.pos.set(+q[0] || 0, +q[1] || 0, +q[2] || 0); }
    this.vel.set(0, 0, 0); this._apiMoved = true;
    if (o.hide !== false && this.object3D) this.object3D.visible = false;
    return true;
  }
  release(source = 'ext') {
    if (!this._holds?.delete(source)) return false;
    const hide = [...this._holds.values()].some((h) => h.hide);
    if (!hide && this.object3D) this.object3D.visible = true;
    if (!this._holds.size) { this.hiddenExt = false; this._apiMoved = true; }
    return true;
  }
  isHeldBy(source) { return !!this._holds?.has(source); }
  // withRide: false when the caller has already put his ride there itself (kits/view/laneReturn.js)
  teleport(p, yaw, keepCamera = false, { withRide = true } = {}) {
    if (this.mounted && withRide && !ridesAlong(this.mounted)) this.dismount(true); // a chair, a cannon or a swing stays where it is
    if (this.climb) this._leaveClimb(false);
    this._dropContacts();
    this._dash = null; this.swimSub = null;
    toVec(p, this.pos); this.vel.set(0, 0, 0); this.airBase.set(0, 0, 0); this.ledge.col = null; if (yaw != null) this.yaw = yaw;
    this._apiMoved = true; this.held = false; this.hiddenExt = false; this.coyoteT = 1; this.bufferT = 0;
    this.grounded = false; this.body.grounded = false; this.body.groundCollider = null; this.setState('fall');
    if (this.mounted && withRide) { moveRide(this.mounted, this.pos, yaw); this._seat(); this.setState('mounted'); } // he goes through riding: what he rides comes along
    this.model?.snap?.(this);
    // A ride or possession must give the destination ownership of the next step,
    // including camera-preserving teleports within the same area.
    this._emit('playerTeleported', { pos: this.pos.clone(), yaw: this.yaw, keepCamera });
    if(keepCamera)return;
    try { this.ctx.camera?.snapBehind?.(); } catch (e) {}
  }
  addExternalVelocity(v) { if (v) this.ext.add(_b.set(v.x ?? v[0] ?? 0, v.y ?? v[1] ?? 0, v.z ?? v[2] ?? 0)); }
  // worn: how it looks on him, { palette } = the remade one in those colours, false = as in Build 42. Left out: as the level it is in
  givePowerup(id, { worn = !madeInLegacy(this.ctx.level) && {} } = {}) {
    const def = POWERUPS[id];
    if (!def) { console.warn('unknown powerup', id); return false; }
    if (def.suit) this._suitBeforeGive(id); // one suit at a time (W3-10)
    const ex = this.powerups.find((p) => p.id === id);
    if (ex) { ex.t = def.duration > 0 ? def.duration : Infinity; ex.order = ++this._puOrder; ex.worn = worn; }
    else { this.powerups.push({ id, t: def.duration > 0 ? def.duration : Infinity, order: ++this._puOrder, worn }); try { def.onGain?.(this, this.ctx); } catch (e) { console.error(e); } }
    this._computeTuning();
    this._audio('powerup');
    this._burst('sparkle', _b.copy(this.pos).setY(this.pos.y + this.height * 0.6), { count: 16, color: def.color });
    this._emit('powerup', { id, label: powerupName(def, worn), duration: def.duration, gained: true });
    this.model?.setPowerups?.(this.powerups.map((p) => p.id), Object.fromEntries(this.powerups.map((p) => [p.id, p.worn])));
    this.model?.squash?.(1.25);
    return true;
  }
  hasPowerup(id) { return this.powerups.some((p) => p.id === id); }
  removePowerup(id) { this._removePowerup(id); }
  _removePowerup(id) {
    const i = this.powerups.findIndex((p) => p.id === id);
    if (i < 0) return;
    const { worn } = this.powerups.splice(i, 1)[0];
    try { POWERUPS[id]?.onLose?.(this, this.ctx); } catch (e) { console.error(e); }
    this._emit('powerup', { id, label: powerupName(POWERUPS[id], worn), gained: false });
    this.model?.setPowerups?.(this.powerups.map((p) => p.id), Object.fromEntries(this.powerups.map((p) => [p.id, p.worn])));
    this._computeTuning();
  }
  _stepPowerups(dt) {
    const list = this._puStep || (this._puStep = []); list.length = 0;
    for (const p of this.powerups) if (typeof POWERUPS[p.id]?.step === 'function') list.push(p.id);
    for (const id of list) { if (!this.hasPowerup(id)) continue; try { POWERUPS[id].step(this, dt, this.ctx); } catch (e) { if (!this._puErr) { this._puErr = true; console.error('[powerup step ' + id + ']', e); } } }
    list.length = 0;
  }
  clearPowerups() { for (const p of [...this.powerups]) this._removePowerup(p.id); }
  mount(e) {
    if (!e || this.dead || this.mounted || this.ctx.kits?.view?.canBoard?.(this,e)===false) return false;
    if (this.climb) this._leaveClimb();
    this._dash = null; this.swimSub = null;
    this.mounted = e; this.mountT = 0; this._apiMoved = true; this.held = false; this.airBase.set(0, 0, 0); this.ledge.col = null;
    this.vel.set(0, 0, 0);
    this.setState('mounted');
    try { e.onMount?.(this); } catch (err) { console.error(err); }
    this._audio('ui', { pitch: 1.2 });
    this.model?.squash?.(0.8);
    this._seat();
    return true;
  }
  dismount(silent = false) {
    const e = this.mounted;
    if (!e) return;
    this.mounted = null; this.mountCooldown = 0.45; this._apiMoved = true;
    this._rp = null; this.model?.setRiderPose?.(null);
    this.body.grounded = false; this.body.groundCollider = null;
    try { e.onDismount?.(this); } catch (err) { console.error(err); }
    const ev = e.vel || e.body?.vel;
    this.vel.set(ev?.x ?? 0, 0, ev?.z ?? 0);
    this.vel.y = e.exitHop ?? (silent ? 4 : 10);
    this.pos.y += 0.25;
    this.grounded = false; this.jumpCutDone = true;
    this.model.root.visible = true;
    this.setState('jump');
    if (!silent) this._audio('jump', { pitch: 0.9 });
  }
  respawn(p, yaw) {
    const g0 = this.ctx.game;
    if (p == null) {
      // S2 sweep: one resolver (GameState.respawnPoint) for both respawn paths: live checkpoint pose, unsafe ones skipped
      const r = typeof g0?.respawnPoint === 'function' ? g0.respawnPoint() : (g0?.checkpoint ? { pos: g0.checkpoint.pos ?? g0.checkpoint, yaw: g0.checkpoint.yaw } : null);
      p = r?.pos ?? this.spawnPos; if (yaw == null) yaw = r ? (r.yaw ?? this.spawnYaw) : this.spawnYaw;
    }
    this._sinceSpawn = { safe: false, cp: g0?.checkpoint || null };
    if (this.mounted) this.dismount(true);
    try { this.loadout?.carry?.release?.(); } catch (e) {}
    if (this.climb) this._leaveClimb(false);
    this._dropContacts();
    this._dash = null; this.swimSub = null; this.airLeft = this.airMax; this._airFrom = 'jump'; this._pounded = false; this.airSpinUsed = false; this._airSpun = this._airRolled = false; this._chainDir = null;
    toVec(p, this.pos); this.yaw = yaw ?? this.yaw;
    const frame=this.ctx.worldRef?.gravity?.inFrame;
    if(frame)this.pos.applyQuaternion(frame.inv);
    this.gravityFrame=null;this._gravityField=null;
    this.vel.set(0, 0, 0); this.ext.set(0, 0, 0); this.airBase.set(0, 0, 0); this.ledge.col = null;
    this._apiMoved = true; this.held = false; this.hiddenExt = false; this._embedT = 0; this.coyoteT = 1;
    this.body.grounded = false; this.body.groundCollider = null;
    this.dead = false; this.deadT = 0; this.grounded = false;
    this.iframes = 1.0; this.controlLock = 0; this.bufferT = 0; this.chain = 0; this.stunT = 0;
    const g = this.ctx.game;
    if (g) { if ((g.hearts ?? 1) <= 0) { if (typeof g.heal === 'function') g.heal(g.maxHearts ?? 3); else g.hearts = g.maxHearts ?? 3; } }
    else if (this.hearts <= 0) this.hearts = 3;
    this.setState('fall');
    this.model?.snap?.(this);
    try { this.ctx.camera?.snapBehind?.(); } catch (e) {}
    this._burst('sparkle', _b.copy(this.pos).setY(this.pos.y + 0.8), { count: 14 });
    try { this.loadout?.onRespawn?.(); } catch (e) { console.error(e); }
    this._suitRespawn(); this._hm = {};
    this._emit('respawn', { pos: this.pos.clone() });
  }
  setCameraFade(a) { this.model?.setOpacity?.(a); }

  // ---------- simulation ----------
  fixedUpdate(dt, input) {
    // something other than our own API moved us since the last substep?
    const ep = this._endPos;
    const moved = !this._apiMoved && (Math.abs(this.pos.x - ep.x) + Math.abs(this.pos.y - ep.y) + Math.abs(this.pos.z - ep.z) > 1e-6);
    this._apiMoved = false;
    this._extMoved = moved;
    try { this._fixedUpdate(dt, input, moved); }
    finally { this._endPos.copy(this.pos); this._apiMoved = false; }
  }
  _fixedUpdate(dt, input, moved) {
    input = input || NULL_INPUT;
    this._diveDown = divePressed(input); // before the filter: dive and attack together are the flying kick (fight.js)
    this.actionUp = !!input.action?.released; if (!input.action?.held) this.actionSpent = false; if (!input.attack?.held) this.attackSpent = false; if (!input.crouch?.held) this.crouchSpent = false;
    input = this._spentView(this._filterInput(input));
    // Preserve swim, dismount and vehicle controls that share the jump binding.
    if (!this.mounted && this.state!=='swim' && !this.moveEnabled('jump')) {
      this.bufferT=0; this.chain=0;
      if(input.jump?.pressed||input.jump?.held){input=Object.create(input);input.jump=NULL_INPUT.jump;} // a view: spreading an Input or a filtered view loses its other fields
    }
    if (this.stunT > 0) input = this._stunStep(dt, input);
    this._lastInput = input;
    this.time += dt; this._subDt = dt;
    for (const p of this.powerups) if (p.t !== Infinity) { p.t -= dt; if (p.t <= 0) this._removePowerup(p.id); }
    if (this.powerups.length) this._stepPowerups(dt);
    const t = this._computeTuning();
    this.invincible = !!t.invincible;
    if (t.scale !== this.scale) this.setScale(t.scale);
    if (this.iframes > 0) this.iframes = this.iframes <= dt + 1e-9 ? 0 : this.iframes - dt;
    if (this._sinceSpawn && !this._sinceSpawn.safe && (this.grounded || this.mounted || this.climb || this.state === 'swim')) this._sinceSpawn.safe = true;
    if (this.mountCooldown > 0) this.mountCooldown -= dt;
    if (this.controlLock > 0) this.controlLock -= dt;
    if (this._spinCd > 0) this._spinCd -= dt;
    if (this._puffCd > 0) this._puffCd -= dt;
    if (this._spinWait > 0) this._spinWait -= dt;
    if (this._pivotT > 0) this._pivotT -= dt;
    if (this._climbCd > 0) this._climbCd -= dt;
    if (input.jump?.pressed) this.bufferT = t.buffer; else this.bufferT -= dt;
    this.stateTime += dt;
    if (input.spin && !input.oldScheme) input = this._attackView(input, t);
    if (this.loadout) { try { this.loadout.step(dt, input); } catch (e) { if (!this._loErr) { this._loErr = true; console.error('[loadout]', e); } } }

    if (input.respawn?.pressed && !this.dead && this.ctx.lives?.costly && !this.ctx.game?.finished) { this.kill('retry'); this.ext.set(0, 0, 0); return; } // where dying costs something, trying again is a death
    this._heldA = !!input.attack?.held && !this.attackSpent && !input.oldScheme && !!input.spin; this._heldS = !!input.spin?.held;
    if (!this._heldA) this._unspent = false; else if (input.attack.pressed) this._unspent = true; // a press that has not become a blow yet
    if (this._recover > 0 || this._next || this.strike?.def.rest) input = this._recoverView(dt, input);
    if (this.attackSpent || this.crouchSpent) input = this._spentView(input); // that press put something down: no punch as well
    if (input.respawn?.pressed && !this.dead && this.ctx.rewind?.ready && this.ctx.rewind.active && !this.ctx.game?.finished) { this.ctx.worldRef._retryAsked = true; this.ext.set(0, 0, 0); return; } // World puts the level back at the end of this frame
    if (input.respawn?.pressed && !this.dead) { this.respawn(); this.ext.set(0, 0, 0); return; }
    if (this.dead) { this._deadStep(dt); this.ext.set(0, 0, 0); return; }
    if (this.mounted) { this.held = false; this._mountedStep(dt, input, moved); this.ext.set(0, 0, 0); return; }
    if ((this.loadout?.frozen || this._stopT > 0) && !moved) this._pressInStop(input, t);
    if (this.loadout?.frozen && !moved) { this.ext.set(0, 0, 0); return; } // hitstop
    if (this._stopT > 0 && !moved) { this._stopT -= dt; this.ext.set(0, 0, 0); return; } // V1-03 hero-only hitstop (no loadout)
    // held by an entity (it writes pos/vel every substep): don't fight it, no gravity / collision / input this substep
    const holds = this._holds?.size ? this._holds : null; // hold(source) API: same as an entity writing pos every substep
    if ((moved || holds) && !this.dead) {
      // an entity moved us: we are no longer where our contacts / climb hold were computed (see _dropContacts)
      if (this.climb) { this._leaveClimb(false); if (CLIMB_STATES.has(this.state)) this.setState('fall'); }
      this._dropContacts();
      if (!this.held) { this.held = true; this.heldT = 0; }
      this.heldT += dt;
      this.hiddenExt = holds ? [...holds.values()].some((h) => h.hide) : this.object3D?.visible === false && this.model?._visSet !== false; // e.g. the cannon hides us in the barrel
      if (holds) this.vel.set(0, 0, 0);
      this.grounded = false; this.body.grounded = false; this.body.groundCollider = null;
      this.bufferT = 0; this.coyoteT = 1; this.ext.set(0, 0, 0);
      if (this.heldT > 0.05 && this.state !== 'held' && this.state !== 'hurt') this.setState('held');
      return;
    }
    if (this.held) { this.held = false; this.hiddenExt = false; if (this.state === 'held') this.setState('fall'); }
    if (this.climb && !CLIMB_STATES.has(this.state)) this._leaveClimb(); // anything that took us off the climbable
    this._bounceT += dt;
    if (this._bounceUp && this.state === 'bounce' && input.jump?.pressed && this._bounceT < 0.12 && this.vel.y > 0) {
      this._bounceUp = false; this.vel.y = Math.max(this.vel.y, this._t.stompBounceHeld - this._t.gravityUp * this._bounceT); this.bufferT = 0;
    }

    // water (pool / blob: enter, leave, breach, exit leap)
    this._waterUpdate(input, null, t);

    // interact (mount / carry), then the dive button (suit / hero move / powerup / roll / dive)
    const flew = this._tryFlyKick(input, t); // dive and attack together
    if (!flew && this.controlLock <= 0 && (input.action?.pressed || divePressed(input))) {
      const dive = divePressed(input), used = !!input.action?.pressed && this._handleInteract(input, t); if (this.mounted) { this.ext.set(0, 0, 0); return; }
      if (dive && !(used && (!input.dive || input.dive.linked))) this._handleDive(input, t);
    }
    // spin, and the empty-handed attack (armed attacks belong to the loadout; on a net both buttons belong to climb.js)
    const net = this.climb?.kind === 'net';
    if (flew) this._attackAge(false);
    else if (!net && this._chargeTick(dt, input, t)) this._attackAge(false);
    else if (!input.spin || input.oldScheme) { if (input.attack?.pressed && !net && this._unarmed()) this._tryAttack(input, t); }
    else if (!net && !this._bothButtons(input, t)) {
      if (input.spin.pressed || this._spinWait > 0) this._spinPressed(input, t);
      if (input.attack?.pressed && this._unarmed()) this._tryPunch(input, t);
    }
    this._punchStep(dt, input, t);
    if (this._lunge) { if (this.grounded && (this.punch || this._punchGap < 0.1)) this._edgeGuard(dt, t, false); else this._lunge = false; }
    // W3-10: power suit (its own states own the substep) and hero signature moves
    if ((this.suit || this.suitReserve) && this._suitStep(dt, input, t)) { this.ext.set(0, 0, 0); return; }
    if (this.heroMove && this._heroStep(dt, input, t)) { this.ext.set(0, 0, 0); return; }

    const w = this._wish(input);
    if (this._recover > 0 && this.grounded) w.mag *= 1 - 0.75 * Math.min(1, this._recover / STRIKES.whirl.rest); // the swing of the fist still carries him: he gets back up to speed over it
    this._steerAlongWalls(w, dt, t);
    if (this.ctx.camera?.lane && !this.onHandhold) this._laneHold(dt);
    if (this.ledge.cd > 0) this.ledge.cd -= dt;
    if (this.state === 'ledge' || this.state === 'climb') { if (this._ledgeStep(dt, input, w, t)) { this.ext.set(0, 0, 0); return; } }
    // climbing (ladder / net / pole / bars / rope): the state owns the position, no collision move
    if (CLIMB_STATES.has(this.state)) { if (this._climbStep(dt, input, w, t)) { this.ext.set(0, 0, 0); return; } }
    else if (this._climbProbe(input, w, t)) { this.ext.set(0, 0, 0); return; }
    if (this.state === 'swim') this._swimStep(dt, input, w, t);
    else if (this.grounded && !AIR_STATES.has(this.state)) this._groundStep(dt, input, w, t);
    else this._airStep(dt, input, w, t);
    const fl = this.loadout?.faceLock;
    if (fl != null && this.state !== 'swim' && this.state !== 'wallslide' && this.state !== 'launched') this.yaw = angleApproach(this.yaw, fl, 30 * dt);

    // One bad number in his speed would spread to his pose and the camera and never go away: stop him instead
    if (!Number.isFinite(this.vel.x + this.vel.y + this.vel.z)) { if (!this._nanSaid) { this._nanSaid = true; console.error('[player] speed is not a number in state ' + this.state); } this.vel.set(0, 0, 0); }
    this._move(dt, input, t);
    this.ext.set(0, 0, 0);
  }

  // Attack pressed during a spin waits until the spin's hits are done, then cuts its recovery short. Returns the input the rest of the
  // substep reads: the same object unless an attack edge has to move.
  _attackView(input, t) {
    const k = input.attack, st = this.state, spin = st === 'spin' || st === 'airspin';
    if (!spin) this._attackWait = false;
    if (spin && this._attackWait === false && k?.pressed && this._unarmed() && this.moveEnabled('spinPunch') && this.moveEnabled('punch') && !(st === 'airspin' && (!this.moveEnabled('airPunch') || this._chainRule('airSpin', 'punch') !== undefined))) return input; // empty hands: attack in a spin is the spin punch, at once (unless the maker set what follows an air spin)
    const busy = spin && this.stateTime < (st === 'spin' ? t.spinActive1 : t.airSpinTime);
    if (!k || !(busy && k.pressed) && !this._attackWait) return input;
    const v = Object.create(input), a = v.attack = { pressed: false, held: false, released: false };
    if (busy) { if (k.pressed) this._attackWait = true; return v; }
    this._attackWait = false;
    a.pressed = true; a.held = !!k.held; a.released = !k.held;
    if (st === 'spin') { this._spinCd = t.spinCooldown; this._spinQueued = false; this.setState(this.hSpeed > 0.3 ? 'run' : 'idle'); }
    else this.setState('fall');
    return v;
  }

  // the ride that the action key gets on from here; the "Ride" sign asks the same question, so that it never shows where the key does nothing
  _rideAt() {
    let best = null, bd = 1.8 * this.scale + 0.2, list = [];
    try { list = this.ctx.world?.entitiesInRadius?.(this.pos, 2.5 * this.scale, (e) => e && e.mountable && e.alive !== false) || []; } catch (e) { list = []; }
    for (const e of list) { const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z); if (d < bd && Math.abs(e.pos.y - this.pos.y) < 2.5) { bd = d; best = e; } }
    return best;
  }
  rideInReach() { return this.mounted || this.dead ? null : this._rideAt() || this.ctx.world?.rideNear?.() || null; } // rideNear: he stands against a long or wide one (bouncy.js)
  // a blow that may be cut short gives way to either button; true: it goes on, so the press does nothing
  _strikeInWay() {
    if (!this.strike) return false; if (this._strikeHeld()) return true;
    this._endStrike(); this.setState(this.grounded ? 'idle' : 'fall'); return false;
  }
  // true when there was something to do
  _handleInteract(input, t) {
    if (this._strikeInWay()) return true;
    const st = this.state;
    if (CLIMB_STATES.has(st) || st === 'ledge') return false; // the grip controller owns Let go
    // 1. mount a nearby vehicle
    if (this.mountCooldown <= 0 && st !== 'pound') {
      const best = this._rideAt(); if (best) { if (this.loadout?.carry && !this.actionSpent) this.loadout.carry.byHand = false; this.mount(best); return true; }
    }
    // 1b. carry: pick up a prop in front of us, or take hold of what we carry already. While the button stays down it does nothing else (_spentView)
    const lo = this.loadout;
    if (lo) {
      if (lo.carry?.item) { if (input.oldScheme) lo.carry.drop(); else { lo.carry.grip(input.action); this.actionSpent = !!input.action.held; } return true; }
      if (st !== 'pound' && st !== 'swim' && st !== 'hurt' && !this.isDiving) { try { if (lo.tryPickup()) { if (!input.oldScheme) { lo.carry.grip(input.action); this.actionSpent = !!input.action.held; } return true; } } catch (e) { console.error(e); } }
    }
    return false;
  }
  _handleDive(input, t) {
    if (this._strikeInWay()) return;
    const st = this.state, lo = this.loadout;
    if (CLIMB_STATES.has(st) || st === 'ledge') return; // the grip controller owns Let go
    if (lo?.carry?.item) return; // his arms are full
    if (this._recover > 0) return; // a spin punch is still swinging out: no dive or roll
    // W3-10: the suit owns the dive button; inside a suit state nothing else uses it. Then hero moves.
    if (this.suit && st !== 'hurt') { if (this._suitAction(input, t)) return; if (SUIT_STATES.has(st)) return; }
    if (this.heroMove && st !== 'hurt' && this._heroAction(input, t)) return;
    const grounded = this.grounded && !AIR_STATES.has(st);
    const crouchRoll = grounded && (input.crouch?.held || this._forcedLow) && this.moveEnabled('roll');
    // 2. roll boost (f18-30 of a roll) / roll from a crouch (any speed; entry speed max(speed, 11))
    if (st === 'roll') { if (this.stateTime >= t.rollBoost0) this._startRoll(t, true); return; }
    // 3. powerup action (newest first); crouch + action on the ground always rolls instead
    if (!crouchRoll && st !== 'pound' && st !== 'hurt') {
      const sorted = [...this.powerups].sort((a, b) => b.order - a.order);
      for (const p of sorted) { const d = POWERUPS[p.id]; if (d?.onAction) { try { if (d.onAction(this, this.ctx)) return; } catch (e) { console.error(e); } } }
    }
    if (st === 'swim') return;
    if (lo && !lo.canDive()) return;
    if (crouchRoll && st !== 'poundLand' && st !== 'slide' && st !== 'getup' && st !== 'slopeslide') { this._startRoll(t, false); return; }
    // 4. pound-cancel dive: action during the pound hang converts height into distance
    if (st === 'pound' && this.poundPhase === 0) { if (this.moveEnabled('dive') && this.canFollow('dive', true)) this._startDive(t, true); return; }
    // 5. dive (once per air time, not after an air spin, not in launched flight)
    if (!this.moveEnabled('dive')) return;
    if (this._launchFlight && !this.grounded) return; // launched (cannon / launcher) flight: E does not cut the shot short
    const sp = this.hSpeed;
    if ((!this.grounded && this.canFollow('dive', DIVEABLE.has(st) && !this.diveUsed)) || (grounded && sp > t.diveMinSpeed && st !== 'poundLand' && st !== 'slide' && st !== 'getup')) this._startDive(t);
  }

  // jump cut (variable jump height), frame-rate independent for short taps (R4-B): the cut waits until the jump is tapMin old,
  // and a release seen by the first frame after the jump is treated as a tapMin-long hold (the speed is cut so the apex
  // matches a release at tapMin). Longer holds cut to jumpCut exactly as before.
  _armCut() { this.jumpCutDone = false; this._cutT0 = this.time - (this._subDt || 0); this._cutPt = 0; this._cutPy = this.pos.y; this._cutFrames = 0; this._cutRel = -1; }
  _jumpCut(input, t, dt) {
    const te = this.time - dt - (this._cutT0 ?? this.time - dt), y = this.pos.y; // te: jump age at the start of this substep's move
    const keep = () => { this._cutPt = te; this._cutPy = y; };
    if (input.jump?.held) return keep();
    if (this._cutRel < 0) this._cutRel = this._cutFrames <= 1 ? t.tapMin : te;
    const tau = Math.max(this._cutRel, t.tapMin);
    const cut = t.jumpCut * Math.sqrt(this._hang); // an eased jump keeps the same smallest hop
    if (te < tau - 1e-6 || this.vel.y <= cut) return keep();
    let vc = cut;
    if (te > tau + 1e-6 && te > this._cutPt) { // released earlier than this substep: cut so the apex matches a cut at tau
      const yTau = this._cutPy + (y - this._cutPy) * Math.min(1, (tau - this._cutPt) / (te - this._cutPt)), extra = y - yTau;
      if (extra > 0) vc = Math.sqrt(Math.max(0, vc * vc - 2 * t.gravityUp * this._hang * extra));
    }
    this.vel.y = Math.min(this.vel.y, vc); this.jumpCutDone = true;
  }

  // the hero is in the side-flip pivot: skidding, within pivotWindow after a skid / reversal, or reversing right now at speed
  _inPivot(w, t) {
    if (w.mag <= 0.2) return false;
    if (this.state === 'skid' || this._pivotT > 0) return w.x * this._pivotX + w.z * this._pivotZ < -0.3;
    const sp = this.hSpeed;
    return sp > t.skidEntrySpeed && (this.vel.x * w.x + this.vel.z * w.z) / sp < t.skidDot;
  }
  // P2: horizontal direction the hero means to go (held stick, else travel, else facing) and whether the jump chain may go on:
  // by default a sharp reversal (more than 120 deg from the last chain jump's direction: the skid threshold t.skidDot) restarts
  // the chain; level.ext.player.tripleTurn = true lets it turn around
  _heading(w) {
    if (w && w.mag > 0.3) return { x: w.x, z: w.z };
    const sp = this.hSpeed; if (sp > 0.5) return { x: this.vel.x / sp, z: this.vel.z / sp };
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
  }
  _chainSameWay(w, t) {
    if (this._tripleTurn || !this._chainDir) return true;
    const d = this._heading(w); return d.x * this._chainDir.x + d.z * this._chainDir.z >= t.tripleTurnDot;
  }
  _openPivot(dx, dz, t) { this._pivotT = t.pivotWindow; this._pivotX = dx; this._pivotZ = dz; }
  _tryJumpGround(input, t, w) {
    if (this.bufferT <= 0) return false;
    const sp = this.hSpeed, st = this.state;
    if (!this.moveEnabled('jump')) return false;
    if (st === 'roll') return this.moveEnabled('rollJump') && this._rollJump(t);
    const f = this.forward;
    // long jump / backflip (feel.md section 4: no knife edge; the only threshold is backflipMaxSpeed with move keys held)
    const crouching = input.crouch?.held || st === 'crouch' || st === 'crouchslide' || this._forcedLow;
    if (crouching && st !== 'poundLand') {
      const keys = w.mag > 0.3;
      if (keys && sp > t.backflipMaxSpeed && this.moveEnabled('longJump') && !this._ceilingLow()) {
        const k = clamp((sp - t.backflipMaxSpeed) / (4 - t.backflipMaxSpeed), 0, 1);
        this._ljKind = 'long';
        return this._doLongJump(t, t.longJumpMinFwd + (t.longJumpFwd - t.longJumpMinFwd) * k);
      }
      if (!this.moveEnabled('flips') || this._ceilingLow()) { if (st === 'crouch' || this._forcedLow) { this.bufferT = 0; return false; } }
      else {
        this.bufferT = 0; this.coyoteT = 1; this.grounded = false; this._armCut(); this.jumpCutDone = true;
        if (this._firm(t)) this._refill(t); this.chain = 0; this.airBase.set(0, 0, 0);
        this.vel.set(-f.x * t.backflipBack, t.backflipVy, -f.z * t.backflipBack);
        this.setState('backflip'); this._audio('jump2', { pitch: 0.9 }); this._dust(6, 1.5); this.model?.squash?.(1.25);
        this._move_('backflip', 'flips');
        if (this.suit) this._suitJump('backflip', t);
        if (this.heroMove) this._heroJump('backflip', t);
        return true;
      }
    }
    this.bufferT = 0; this.coyoteT = 1; this.grounded = false; this._armCut();
    if (!this._firm(t)) return this._slideKick(t); // after a ground pound too, or pound jumps would climb any slope
    this._refill(t);
    let kind = 'jump', vy = t.jumpVel, sound = 'jump', pitch = 1;
    if (st === 'poundLand' && this.moveEnabled('poundJump')) { kind = 'poundjump'; vy = t.poundJumpVel; sound = 'jump2'; pitch = 1.15; this.chain = 0; }
    else if (this._inPivot(w, t) && this.moveEnabled('flips')) {
      kind = 'sideflip'; vy = t.sideflipVy; sound = 'jump2'; pitch = 1.2;
      this.yaw = Math.atan2(w.x, w.z); this.vel.x = w.x * t.sideflipSpeed; this.vel.z = w.z * t.sideflipSpeed; this.chain = 0;
      this.controlLock = Math.max(this.controlLock, t.sideflipLock); this._pivotT = 0; this.jumpCutDone = true;
    } else if (this.sinceLand < t.tripleWindow && sp > t.tripleMinSpeed && this.chain > 0 && this.chain < 3 && this.moveEnabled('doubleJump') && (this.chain < 2 || this.moveEnabled('tripleJump')) && this._chainSameWay(w, t)) {
      this.chain++;
      if (this.chain === 2) { kind = 'jump2'; vy = t.jump2Vel; sound = 'jump2'; pitch = 1.08; }
      else { kind = 'jump3'; vy = t.jump3Vel; sound = 'jump2'; pitch = 1.22; }
    } else { this.chain = 1; }
    if (kind === 'jump' || kind === 'jump2') { const d = this._heading(w); this._chainDir = d; } // P2: the chain's direction (turn-around check)
    // inherit the ground's velocity (moving platforms) so jumps off movers feel right
    const gv = this._groundVel();
    this.airBase.set(0, 0, 0);
    if (gv) { this.vel.x += gv.x || 0; this.vel.z += gv.z || 0; vy += Math.max(0, gv.y || 0); this.airBase.set(gv.x || 0, 0, gv.z || 0); }
    this.vel.y = vy;
    this.setState(kind); this._hang = t.hang?.[kind] || 1;
    this._audio(sound, { pitch });
    this._dust(kind === 'jump' ? 3 : 6, 1.5);
    this.model?.squash?.(1.25);
    if (kind === 'jump3' || kind === 'poundjump') this._burst('ring', this.pos, { count: 1, size: 1 });
    if (kind === 'jump') this._basicMove('jump');
    else if (kind === 'sideflip') this._move_('sideflip', 'flips');
    else this._move_(kind === 'jump2' ? 'doubleJump' : kind === 'jump3' ? 'tripleJump' : 'poundJump');
    if (this.suit) this._suitJump(kind, t);
    if (this.heroMove) this._heroJump(kind, t);
    return true;
  }

  // Is this ground he can stand on? Only firm ground ends a trip through the air and gives the air moves back. A slope too
  // steep to stand on is touched, not landed on, whichever way gravity points.
  _firm(t = this._t) { return this.groundNormal.y >= Math.cos(t.maxSlopeDeg * DEG) - 0.012; }
  _refill(t) { this.airJumpsLeft = t.airJumps; this.diveUsed = this.airSpinUsed = this._airSpun = this._airRolled = false; }

  // Off a slope he can only slide down: a kick away from it. Without the short loss of steering he could hop up it for ever.
  _slideKick(t) {
    const n = this.groundNormal, l = Math.hypot(n.x, n.z) || 1, nx = n.x / l, nz = n.z / l;
    const add = Math.max(0, t.wallJumpAway - (this.vel.x * nx + this.vel.z * nz));
    this.bufferT = 0; this.vel.x += nx * add; this.vel.z += nz * add; this.vel.y = t.jumpVel * 0.8;
    this.grounded = false; this.coyoteT = 1; this.jumpCutDone = true; this.yaw = Math.atan2(this.vel.x, this.vel.z);
    this.controlLock = t.wallJumpLock; this.setState('walljump'); this._audio('jump', { pitch: 0.95 });
    return true;
  }

  // Held against the line where gentle ground turns steep, he stands on one and the other by turns, a hair apart. With firm ground right
  // behind his heels he stands; only a slope he is really on is slid down.
  _onBrink(n, sp, st, t) {
    const c = this.groundCollider, l = Math.hypot(n.x, n.z);
    if (c?.curvedTop && (st === 'run' || st === 'idle') && this.ctx.world?.col?.nickAt?.(this.body, c, n, this.pos.y)) return true; // a step, not a slope
    if (sp > 1 || (st !== 'run' && st !== 'idle') || !c?.curvedTop || l < 1e-6) return false;
    const x = this.pos.x + n.x / l * 0.05, z = this.pos.z + n.z / l * 0.05;
    return c.contains(x, z) && Math.abs(c.worldTop(x, z) - this.pos.y) < 0.15 && c.normalAt(x, z, _brink).y >= Math.cos(t.maxSlopeDeg * DEG) - 0.012;
  }

  _groundStep(dt, input, w, t) {
    if (this._firm(t)) this._airSpun = this._airRolled = false;
    this._runGate(input, w, t);
    const n = this.groundNormal;
    const steep = n.y < Math.cos(t.maxSlopeDeg * DEG) - 0.012;
    const flags = flagsOf(this.groundCollider);
    const ice = !!flags.ice;
    const sp = this.hSpeed;
    this.vel.y = Math.min(this.vel.y, 0);
    const st = this.state;
    if (st === 'poundLand') {
      this.vel.x = 0; this.vel.z = 0;
      if (this.bufferT > 0 && this.stateTime < t.poundJumpWindow) { this._tryJumpGround(input, t, w); return; }
      if (this.stateTime > t.poundLock) this.setState('idle');
      return;
    }
    if (st === 'slide' || st === 'getup') {
      const hl = sp;
      if (st === 'slide') {
        const fr = ice ? 2 : t.slideFriction;
        const ns = Math.max(0, hl - fr * dt);
        if (hl > 1e-4) { this.vel.x *= ns / hl; this.vel.z *= ns / hl; }
        if (steep || n.y < 0.97) { this.vel.x += n.x * t.gravityDown * 0.5 * dt; this.vel.z += n.z * t.gravityDown * 0.5 * dt; }
        if (w.mag > 0 && ns > 0.5) { // gentle steering
          const cur = Math.atan2(this.vel.x, this.vel.z), tgt = Math.atan2(w.x, w.z);
          const na = angleApproach(cur, tgt, 1.6 * dt * w.mag); const s2 = Math.hypot(this.vel.x, this.vel.z);
          this.vel.x = Math.sin(na) * s2; this.vel.z = Math.cos(na) * s2;
        }
        if (Math.hypot(this.vel.x, this.vel.z) > 0.5) this.yaw = Math.atan2(this.vel.x, this.vel.z);
        if (t.diveHurts) this._diveHitCheck();
        this._dustTick(dt, 0.06, 2);
        if (this._feetFirst) { if (this.bufferT > 0) this._skidJump = true; } // the end of a flying kick is paid in full: no way out, but a jump asked for comes as he gets up
        else if ((this.bufferT > 0 || divePressed(input)) && !this._ceilingLow()) { this._rollout(t); return; } // V1-03: rollout at any time
        if (Math.hypot(this.vel.x, this.vel.z) < 0.6 && this.stateTime > 0.2) this.setState('getup');
      } else {
        this.vel.x = approach(this.vel.x, 0, 30 * dt); this.vel.z = approach(this.vel.z, 0, 30 * dt);
        if (this._skidJump) { this._skidJump = false; this.bufferT = Math.max(this.bufferT, dt); }
        if (this.bufferT > 0 && !this._ceilingLow()) { this.setState('idle'); if (this._tryJumpGround(input, t, w)) return; }
        if (this.stateTime > 0.22) this.setState(this._forcedLow ? 'crouch' : 'idle');
      }
      return;
    }
    if (steep && !(st === 'roll' && this._rollsDown(n, t)) && !this._onBrink(n, sp, st, t)) {
      if (st !== 'slopeslide') { this.setState('slopeslide'); }
      const hn = Math.hypot(n.x, n.z) || 1, dx = n.x / hn, dz = n.z / hn; // downhill
      const flat = Math.max(n.y, 0.17); // how much of a step along the slope is sideways
      let a = t.gravityDown * hn * flat;
      if (w.mag > 0) { // W3-feel: steer across the slope freely, brake a little by pushing uphill (never climb it)
        const down = w.x * dx + w.z * dz, lx = w.x - down * dx, lz = w.z - down * dz;
        this.vel.x += lx * 16 * dt * w.mag; this.vel.z += lz * 16 * dt * w.mag;
        if (down < 0) a *= 1 + 0.45 * down * w.mag; else a += 4 * down * w.mag;
        // lateral speed limit so steering stays controllable
        const vl = this.vel.x * -dz + this.vel.z * dx; if (Math.abs(vl) > 7) { const k = (Math.abs(vl) - 7) * Math.sign(vl); this.vel.x -= -dz * k; this.vel.z -= dx * k; }
      }
      this.vel.x += dx * a * dt; this.vel.z += dz * a * dt;
      if (this.stateTime > 0.15 && (this._scrapeT = (this._scrapeT ?? 0) - dt) <= 0) { this._scrapeT = 0.22; this._audio('land', { pitch: 1.8 + this._rand() * 0.3, volume: 0.06 }); }
      const s2 = Math.hypot(this.vel.x, this.vel.z); const most = Math.min(14, 24 * flat); if (s2 > most) { this.vel.x *= most / s2; this.vel.z *= most / s2; }
      this.vel.y = Math.min(0, -(n.x * this.vel.x + n.z * this.vel.z) / flat); // down along the slope, so that he never outruns it
      if (s2 > 0.5) this.yaw = angleApproach(this.yaw, Math.atan2(this.vel.x, this.vel.z), 8 * dt);
      this._dustTick(dt, 0.08, 1);
      if (this.bufferT > 0) this._slideKick(t);
      return;
    }
    if (st === 'slopeslide') this.setState(sp > 1 ? 'run' : 'idle');
    // V1-03 moves with their own ground physics
    if (st === 'roll') { this._rollStep(dt, input, w, t, n, ice); return; }
    if (this.strike) { this._strikeStep(dt, input, w, t); return; }
    if (st === 'windup') { // a held button (fight.js _chargeTick): he can turn, with the fist he can walk as well
      if (this.bufferT > 0 && this._tryJumpGround(input, t, w)) return;
      const C = this._charge, fresh = C?.kind === 'bigpunch' && C.t < 0.14; // a tap at a run does not slow him
      if (C?.tap === 'slidekick' && C.t < CHARGE.tap) { const k = Math.max(0, this.hSpeed - t.crouchSlideDecel * dt) / (this.hSpeed || 1); this.vel.x *= k; this.vel.z *= k; return; } // slides on: a tap is the slide kick
      this._accelH(dt, w, C?.kind === 'bigpunch' && w.mag > 0 ? fresh ? Math.max(CHARGE.walk, this.hSpeed) : CHARGE.walk : 0, t.tiptoeAccel, t.groundDecel, t.groundGrip, t.tiptoeAccel);
      if (w.mag > 0) this._faceToward(w.x, w.z, t.turnRate * dt); if (!fresh) this._edgeGuard(dt, t, false); return;
    }
    if (st === 'spin' && this._spinGroundStep(dt, input, w, t)) return;

    // jump
    if (this.bufferT > 0) { if (this._tryJumpGround(input, t, w)) return; }

    // crouch (also forced while a ceiling is too low to stand up under)
    if (input.crouch?.held && !(this.punch && this.punch.t < this.punch.active[1]) || this._forcedLow) { // a punch that is still landing finishes first
      if (sp > 3 && st !== 'crouch') {
        if (st !== 'crouchslide') this.setState('crouchslide');
        const ns = Math.max(0, sp - t.crouchSlideDecel * (ice ? 0.3 : 1) * dt);
        this.vel.x *= ns / sp; this.vel.z *= ns / sp;
        this._dustTick(dt, 0.07, 1);
        return;
      }
      if (st !== 'crouch') this.setState('crouch');
      this._accelH(dt, w, t.crouchSpeed, 20, 30, 40);
      if (w.mag > 0) this._faceToward(w.x, w.z, t.turnRate * 0.6 * dt);
      return;
    }
    if (st === 'crouch' || st === 'crouchslide') this.setState(sp > 0.5 ? 'run' : 'idle');

    // skidding to a stop at the end of a run (moves.js _stopRun); it never carries him over a ledge
    if (st === 'brake') {
      const ns = Math.max(0, sp - t.runStopDecel * (ice ? 0.3 : 1) * dt);
      if (w.mag > 0 || ns < 0.4) this.setState(w.mag > 0 ? 'run' : 'idle');
      else { this.vel.x *= ns / sp; this.vel.z *= ns / sp; this._dustTick(dt, 0.045, 2); this._edgeGuard(dt, t); return; }
    }

    // skid (hard reversal at speed); the side-flip pivot window stays open pivotWindow after it ends (feel.md F1)
    if (st === 'skid') {
      const s0 = sp;
      const ns = Math.max(0, s0 - (this.skidHard ? t.sprintSkid : t.skidAccel) * (ice ? 0.15 : 1) * dt);
      if (s0 > 1e-4) { this.vel.x *= ns / s0; this.vel.z *= ns / s0; }
      this._dustTick(dt, 0.035, 2);
      if (((ns < 0.6 || this.stateTime > 0.4) && this.stateTime >= t.skidMin) || w.mag === 0) {
        if (w.mag > 0) { this.yaw = Math.atan2(w.x, w.z); const out = this.skidHard ? t.sprintSkidExit : 2.5; this.vel.x = w.x * out; this.vel.z = w.z * out; this._openPivot(this._pivotX, this._pivotZ, t); }
        this.setState(w.mag > 0 ? 'run' : 'idle');
      }
      return;
    }
    if (w.mag > 0 && sp > t.skidEntrySpeed) {
      const dot = (this.vel.x * w.x + this.vel.z * w.z) / sp;
      if (dot < t.skidDot) {
        this._pivotX = this.vel.x / sp; this._pivotZ = this.vel.z / sp;
        if (!ice) { this.skidHard = sp > t.runSpeed * 1.08 && (this.sprinting || this._runFade); this.sprinting = this._runFade = false; this.setState('skid'); if (this.skidHard) { this._dust(6, 3.5); this._audio('whoosh', { pitch: 0.7, volume: 0.3 }); } this._audio('land', { pitch: 1.6, volume: 0.5 }); this._dust(6, 2.5); this.model?.squash?.(0.85); return; }
        this._openPivot(this._pivotX, this._pivotZ, t); // ice: no skid, but the pivot window still opens
      }
    }

    // tiptoe (P2): slow careful walk that will not step off drops deeper than tiptoeEdge
    if (input.tiptoe?.held) {
      this._accelH(dt, w, t.tiptoeSpeed * (w.mag > 0 ? 1 : 0), t.tiptoeAccel, t.groundDecel, t.groundGrip, t.tiptoeAccel);
      if (w.mag > 0) this._faceToward(w.x, w.z, t.turnRate * dt);
      this._edgeGuard(dt, t);
      if (st !== 'tiptoe') this.setState('tiptoe');
      return;
    }
    if (st === 'tiptoe') this.setState('run');

    let maxS = this.sprinting ? t.sprintSpeed : t.runSpeed;
    if (this._pinned) maxS = 0;
    if (this.punch) maxS *= this.sprinting ? t.punchRunMove : t.punchMove;
    if (this.sprinting && !ice && !this.punch && !this._brace && this._runStep(dt, w, t)) { if (st !== 'land' || this.stateTime > 0.08) this.setState('run'); return; }
    if (ice) this._accelH(dt, w, maxS, t.iceAccel, t.iceDecel, t.iceGrip, t.iceAccel);
    else this._accelH(dt, w, maxS, t.groundAccel, this._runFade ? t.sprintDecel : t.groundDecel, t.groundGrip, t.skidAccel);
    if(this.punch) { if (w.mag > 0) this._faceToward(w.x, w.z, t.turnRate * t.punchTurn * dt); }
    else if(this._brace) {
      const b=this._brace;
      this._faceSoftly(w.x*(1-b)+this._braceX*b,w.z*(1-b)+this._braceZ*b,t.turnRate*dt,dt);
    } else if (this._along && w.mag > 0) this._faceSoftly(w.x, w.z, t.turnRate * dt, dt);
    else if (w.mag > 0) this._faceToward(w.x, w.z, t.turnRate * dt);
    const ns = this.hSpeed;
    if (st !== 'land' || this.stateTime > 0.08) this.setState(ns > 0.3 || w.mag > 0 ? 'run' : 'idle');
    if (this.state === 'run' && ns > t.runSpeed * 1.1) this._dustTick(dt, 0.08, 1);
  }
  // edge guard (tiptoe, the step of a punch): zero the velocity component that would carry the feet past a drop deeper than tiptoeEdge
  _edgeGuard(dt, t, teeter = true) {
    const sp = this.hSpeed; if (sp < 0.05) return;
    const dx = this.vel.x / sp, dz = this.vel.z / sp, r = this.radius * 0.6 + sp * dt;
    let g = null; try { g = this.ctx.world?.groundAt?.(this.pos.x + dx * r, this.pos.z + dz * r, this.pos.y + 0.3, t.tiptoeEdge + 0.35); } catch (e) { g = null; }
    if (!g || g.y < this.pos.y - t.tiptoeEdge) { this.vel.x = 0; this.vel.z = 0; if (teeter) this._teeterT = 0.3; }
  }

  _rollout(t) {
    this.bufferT = 0;
    const s = Math.min(this.hSpeed, t.rolloutMax);
    const f = this.forward;
    this.vel.x = f.x * s; this.vel.z = f.z * s; this.vel.y = t.rolloutVy;
    this.grounded = false; this.coyoteT = 1; this.jumpCutDone = true; this.diveUsed = true; this.airSpinUsed = this._airSpun && !this._wallRefresh; this._airRolled = true; // P2: once per air time
    this.setState('rollout'); this._move_('rollout');
    this._audio('jump', { pitch: 1.1 });
    this._dust(4, 1.5);
  }

  _airStep(dt, input, w, t) {
    const st = this.state;
    if (!AIR_STATES.has(st)) this.setState('fall');
    this.coyoteT += dt;
    if (this.sprinting) this.sprintT += dt;
    // coyote jump (walked off a ledge)
    if (this.state === 'fall' && this.prevGroundState && this.coyoteT < t.coyote && this.bufferT > 0 && this.vel.y <= 0.5) {
      this.state = this.prevGroundState; // so crouch/longjump/chain logic sees the right state
      if (this._tryJumpGround(input, t, w)) return;
    }
    const s = this.state;

    if (s === 'pound') {
      if (this.poundPhase === 0) {
        this.vel.set(0, 0, 0);
        if (this.stateTime >= t.poundHang) { this.poundPhase = 1; this.vel.y = -t.poundVel; this._audio('whoosh', { pitch: 0.7 }); }
      } else { this.vel.x = 0; this.vel.z = 0; this.vel.y = -t.poundVel; }
      return;
    }
    if (s === 'wallslide') {
      // grip walls hold the hero still for gripTime, then slide normally
      if (this._gripT > 0) { this._gripT -= dt; this.vel.y = 0; }
      else this.vel.y = Math.max(this.vel.y - t.gravityDown * 0.5 * dt, -t.wallSlideCap);
      this.vel.x = -this.wallN.x * 1.5; this.vel.z = -this.wallN.z * 1.5; // stay pressed against the wall
      this.yaw = Math.atan2(this.wallN.x, this.wallN.z);
      this._dustTick(dt, 0.09, 1, _b.copy(this.pos).addScaledVector(this.wallN, -this.radius).setY(this.pos.y + this.height * 0.6));
      if (this._gripT <= 0 && (this._scrapeT = (this._scrapeT ?? 0) - dt) <= 0) { this._scrapeT = 0.18; this._audio('land', { pitch: 2 + this._rand() * 0.3, volume: 0.05 }); }
      const pushing = w.mag > 0 && (w.x * this.wallN.x + w.z * this.wallN.z) < 0.35;
      this._wsAwayT = pushing ? 0 : this._wsAwayT + dt;
      if (this.bufferT > 0 && this.moveEnabled('wallKick')) { this._wallJump(t); return; }
      if (input.crouch?.pressed) { this.vel.x = this.wallN.x * 2; this.vel.z = this.wallN.z * 2; this.setState('fall'); return; }
      // V1-03: the slide sticks wallStick (6 f) after the input stops pushing into the wall
      if (this.wallT > 0.08 || this._wsAwayT > t.wallStick) { this.setState('fall'); this.vel.x = this.wallN.x * 1.5; this.vel.z = this.wallN.z * 1.5; }
      return;
    }
    if (s === 'airspin' && this.stateTime >= t.airSpinFloat) this.setState('fall');
    if (s === 'airspin' && this.stateTime < t.airSpinTime) this._spinRing(t);
    if (this.strike && !this._strikeTick(dt, input, t)) return;

    // transitions
    const ss = this.state;
    if (input.crouch?.pressed && this.canFollow('groundPound', POUNDABLE.has(ss)) && !(ss === 'airspin' && this.stateTime < 4 / 60) && this.moveEnabled('groundPound') && (this.loadout?.canPound?.() ?? true)) { this._startPound(); return; }
    if (this.bufferT > 0 && ss !== 'hurt' && ss !== 'bonk' && !(ss === 'launched' && this.controlLock > 0)) {
      if (this.wallT < t.wallGrace && this.canFollow('wallKick', ss !== 'dive' && ss !== 'twirl') && this.stateTime > 0.05 && this.moveEnabled('wallKick') && !this._wallSlick) { this._wallJump(t); return; }
      if (this.airJumpsLeft > 0 && this.moveEnabled('airJump') && this.canFollow('airJump', ss !== 'dive' && ss !== 'longjump')) {
        this.airJumpsLeft--; this.bufferT = 0;
        this.vel.y = t.airJumpVel; this._armCut();
        if (w.mag > 0) { this.yaw = Math.atan2(w.x, w.z); const sp = Math.max(this.hSpeed, t.runSpeed * 0.7 * w.mag); this.vel.x = w.x * sp; this.vel.z = w.z * sp; }
        this.setState('airjump'); this._hang = t.hang?.airjump || 1; this._basicMove('airJump');
        this._audio('jump2', { pitch: 1.35 });
        this._burst('sparkle', this.pos, { count: 10, color: 0xffffff });
        this.model?.squash?.(1.2);
        return;
      }
      if (ss === 'dive' && this.stateTime >= t.diveRolloutMin && this.canFollow('rollout', !this._airRolled || this._wallRefresh)) { this._rollout(t); return; } // the rollout's lift: once per air time
    }
    if (t.glide && input.jump?.held && this.vel.y < 0 && GLIDE_FROM.has(s) && this.controlLock <= 0) this.setState('glide');
    if (this.state === 'glide' && (!input.jump?.held || !t.glide)) this.setState('fall');

    // gravity
    let g = this.vel.y > 0 ? t.gravityUp : t.gravityDown;
    if (this.state === 'longjump') g = t.longJumpGravity;
    if (this.state === 'dive' || this.state === 'flykick') g = t.gravityDown * 0.75;
    else if (this.state === 'backkick') g *= 0.6;
    else if (this.state === 'airspin' && this.stateTime < t.airSpinFloat) g *= t.airSpinGravity;
    else if (this.state === 'twirl' && this.vel.y < 0 && input.jump?.held) g *= t.twirlGravity;
    else if (Math.abs(this.vel.y) < t.apexVy && input.jump?.held && APEX_STATES.has(this.state)) g *= t.apexGravity;
    if (this._kickHang > 0) g *= t.kickGravity; // a kick that landed
    if (this._steppedOff && this.vel.y <= 0) g *= Math.min(1, t.stepOffGravity - this.vel.y * (1 - t.stepOffGravity) / t.stepOffVy); // walked off something: it begins as gently as the top of a jump
    this.vel.y -= g * this._hang * dt;
    if (this.vel.y < -t.terminal) this.vel.y = -t.terminal;
    if (this.state === 'twirl' && input.jump?.held && this.vel.y < -t.twirlFallCap) this.vel.y = -t.twirlFallCap;
    if (CUTTABLE.has(this.state) && !this.jumpCutDone) this._jumpCut(input, t, dt);

    // Tangent velocity is expressed in the transported frame. A damped
    // radial correction supplies the inward force required at this speed.
    const ride=this._orbitRide,orbit=this.gravityFrame?.orbit;
    if(ride&&orbit&&this.state==='launched'){
      if(input.jump?.pressed||this.ctx.time>=ride.end){
        this._orbitRide=null;
        if(input.jump?.pressed){this.vel.y=Math.max(this.vel.y,9);this.bufferT=0}
      }else{
        const r=this.pos.distanceTo(orbit.center.clone().applyQuaternion(this.gravityFrame.inv));
        this.vel.x=Math.sin(ride.heading)*ride.speed;
        this.vel.z=Math.cos(ride.heading)*ride.speed;
        const target=clamp((orbit.r+ride.height-r)*6,-8,10);
        this.vel.y=target-ride.speed*ride.speed*dt/(2*Math.max(.25,r));
        return;
      }
    }
    // Coast between moons without cancelling a tangent launch on key release.
    const frame=this.gravityFrame;
    if(frame?.orbit&&frame.field.part.props?.drift!==false&&w.mag<.01&&
      ['fall','jump','jump2','jump3','longjump','launched','bounce'].includes(this.state))return;
    // horizontal control
    const cs = this.state;
    if (cs === 'glide') {
      this.vel.y = Math.max(this.vel.y, -t.glideFall);
      if (w.mag > 0) this._faceToward(w.x, w.z, 3.2 * dt);
      const f = this.forward; const tgt = t.glideSpeed * (0.75 + 0.25 * w.mag);
      const par = this.vel.x * f.x + this.vel.z * f.z;
      const npar = approach(par, tgt, 14 * dt);
      this.vel.x = f.x * npar; this.vel.z = f.z * npar;
      return;
    }
    let control = 1;
    if (cs === 'longjump') control = t.longJumpControl;
    else if (cs === 'dive' || cs === 'flykick') control = 0.15;
    else if (cs === 'hurt' || cs === 'bonk') control = this.controlLock > 0 ? 0 : 0.5;
    else if (cs === 'launched') control = this.controlLock > 0 ? 0 : 0.6;
    else if (cs === 'walljump') control = this.controlLock > 0 ? 0 : 1;
    else if (cs === 'backflip') control = t.backflipControl;
    else if (cs === 'sideflip') control = this.controlLock > 0 ? 0 : t.sideflipControl;
    else if (cs === 'twirl') control = t.twirlControl;
    if ((cs === 'hurt' || cs === 'bonk') && this.controlLock <= 0) this.setState('fall');
    if (cs === 'launched' && this.controlLock <= 0 && this.vel.y < 0) this.setState('fall');
    if (control > 0) {
      let maxS = Math.max(t.runSpeed, Math.min(this._airCap, t.sprintSpeed), 0); // a jump begun at a run keeps its speed
      if (cs === 'twirl' && t.twirlSpeedCap > T0.twirlSpeedCap) maxS = Math.max(maxS, t.twirlSpeedCap); // a twirl made longer may outrun him
      const ab = this.airBase, hasB = ab.x !== 0 || ab.z !== 0; // drag / steering relative to the inherited platform momentum
      if (hasB) { this.vel.x -= ab.x; this.vel.z -= ab.z; }
      this._accelH(dt, w, maxS, t.airAccel * control, w.mag > 0 ? t.airDecel * control * 0.5 : t.airDecel * control, t.airAccel * control);
      if (hasB) { this.vel.x += ab.x; this.vel.z += ab.z; }
      if (w.mag > 0 && cs !== 'dive' && cs !== 'flykick' && cs !== 'backkick' && cs !== 'longjump' && cs !== 'backflip' && !(this.wallT < 0.1 && Math.abs(wrapAngle(Math.atan2(w.x, w.z) - this.yaw)) < 0.12)) this._faceToward(w.x, w.z, t.turnRate * 0.55 * dt * control); // (brushing past a wall in the air, he touches it every other substep: no turning there and back for that)
    }
    // A narrow shaft can stop a kick before its apex, even during the steering lock.
    // Keep a light inward pressure until descent so moving vertically at rest against
    // the opposite face still produces real contact. Open air loses it immediately.
    // Holding the old direction through the kick gets the same help as neutral.
    // A fresh push away still steers off the wall immediately.
    if (cs === 'walljump' && this.vel.y > 0) {
      const n = this.wallN, launch = this._kickNormal;
      if (w.mag <= 0.2 || w.x * launch.x + w.z * launch.z >= -0.35) this._kickHeld = false;
      if (this.wallT === 0 && (w.mag <= 0.2 || this._kickHeld) && launch.dot(n) < -0.8 &&
          !this._wallSlick && this.moveEnabled('wallKick') && (this.loadout?.canWallSlide?.() ?? true)) {
        const normalSpeed = this.vel.x * n.x + this.vel.z * n.z;
        if (normalSpeed >= 0 && normalSpeed <= t.airAccel * dt + 0.01) this.vel.addScaledVector(n, -normalSpeed - 0.5);
      }
    }
    if (cs === 'twirl') { const hx = this.vel.x - this.airBase.x, hz = this.vel.z - this.airBase.z, hs = Math.hypot(hx, hz); if (hs > t.twirlSpeedCap) { const k = t.twirlSpeedCap / hs; this.vel.x = this.airBase.x + hx * k; this.vel.z = this.airBase.z + hz * k; } }
    if (cs === 'dive' && t.diveHurts) this._diveHitCheck();
  }

  _startPound() {
    this.setState('pound'); this._pounded = true; this.poundPhase = 0; this.vel.set(0, 0, 0);
    this._audio('whoosh', { pitch: 1.3 });
    this._move_('groundPound');
  }
  _wallJump(t) {
    this.bufferT = 0;
    const n = this.wallN;
    this.vel.set(n.x * t.wallJumpAway, t.wallJumpVy, n.z * t.wallJumpAway);
    this.yaw = Math.atan2(n.x, n.z);
    this.controlLock = t.wallJumpLock; this.jumpCutDone = true; this.wallT = 1; this.diveUsed = false; this._gripT = 0;
    this.airSpinUsed = this._airSpun && !this._wallRefresh; // P2: the air spin's lift is once per air time (landing refills it); option wallRefresh = old infinite climb
    this._kickNormal.copy(n); this._kickHeld = true;
    // A direct kick from one wall to the next may never pass through wallslide.
    this.setState('walljump'); this.stateTime = 0; this._move_('wallKick');
    this._audio('jump2', { pitch: 1.05 });
    this._dust(5, 2, _b.copy(this.pos).addScaledVector(n, -this.radius).setY(this.pos.y + this.height * 0.5));
    this.model?.squash?.(1.2);
  }
  _dustTick(dt, every, count, pos) {
    this._dustT -= dt;
    if (this._dustT <= 0) { this._dustT = every; this._dust(count, 1.2, pos || this.pos); }
  }

  _deadStep(dt) {
    this.deadT += dt;
    if (this.deadT > 1.7 && !this.ctx.lives?.holding) this.respawn();
  }

  _seat() {
    const e = this.mounted; if (!e) return;
    const ey = e.yaw ?? 0, p = e.pos || e.object3D?.position;
    if (p) seatOffset(e, ey, this.pos).add(p);
    this.yaw = ey + (Number.isFinite(e.seatYaw) ? e.seatYaw : 0);
  }
  _mountedStep(dt, input, moved = false) {
    const e = this.mounted;
    this.mountT = (this.mountT || 0) + dt;
    if (!e || e.alive === false) { this.dismount(true); return; }
    const rp = e.riderPose || (e.hang || e.part?.type === 'zipline' ? 'hang' : 'sit');
    if (rp !== this._rp) { this._rp = rp; this.model?.setRiderPose?.(rp); }
    // leaving a ride (controls.md 4.3): Interact; jump only lets go of hanging rides (zipline). During a race / match Interact
    // must be held 0.4 s so a stray tap never ejects the hero.
    if (this.mountT > 0.25 && e.canExit !== false) {
      const R = this.ctx.racing, M = this.ctx.match, K = this.ctx.kits;
      const busy = (R && R.gate?.alive !== false) || (M && M.ctrl?.alive !== false) || !!K?.kart?.race?.busy || !!K?.battle?.active; // Wave 3 kits: kart race, pet battle
      if (busy && !(rp === 'hang')) {
        if (input.action?.held) { this._exitHold = (this._exitHold || 0) + dt; if (this._exitHold >= 0.4) { this._exitHold = 0; this.dismount(); return; } } else this._exitHold = 0;
      } else if (input.action?.pressed || (rp === 'hang' && input.jump?.pressed && !e.usesJump)) { this._exitHold = 0; this.dismount(); return; }
    }
    if (e.usesAttack && input.attack?.pressed) { try { e.onAttack?.(this, this.ctx); } catch (err) { console.error(err); } }
    try { e.drive?.(input, dt, this.ctx); } catch (err) { console.error(err); }
    if (!this.mounted) return; // drive() may have ejected us
    // vehicles that seat the rider themselves (E's seatRider, incl. hover bob) win; otherwise we seat ourselves
    if (!(moved || typeof e.seatRider === 'function')) this._seat();
    if (this.state !== 'mounted') this.setState('mounted');
    const ev = e.vel || e.body?.vel;
    if (ev) this.vel.copy(ev); else this.vel.set(0, 0, 0);
    this.grounded = true;
  }

  // ---------- capsule height (feel.md F3): low in crouch / crawl / slides / roll / dive; never stands up into a ceiling ----------
  _canStand() {
    const world = this.ctx.world; if (!world?.overlapCylinder) return true;
    const s = this.scale, lo = this._t.lowHeight * s;
    let list = null; try { list = world.overlapCylinder(_c.set(this.pos.x, this.pos.y + lo - 0.02, this.pos.z), this.radius * 0.92, this.height - lo, MASK.SOLID, _st); } catch (e) { list = null; }
    if (!list) return true;
    for (let i = 0; i < list.length; i++) { const c = list[i]; if (c.flags?.oneWay || (this.mounted && c.owner === this.mounted)) continue; if (this._overhead(c, lo)) return false; }
    return true;
  }
  // Is c over his head, rather than beside him? Asked of its underside right there: a roof that slopes reaches lower elsewhere
  _overhead(c, lo) {
    if (c.minY > this.pos.y + lo - 0.05) return true; if (!c.curvedBot) return false;
    const from = this.pos.y + lo * 0.6, to = this.pos.y + this.height;
    for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4, r = k ? this.radius * 0.9 : 0, x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r; if (!c.contains(x, z)) continue; const b = c.worldBottom(x, z); if (b > from && b < to && c.worldTop(x, z) > b) return true; }
    return false;
  }
  _ceilingLow() { return this.lowered && !this._canStand(); }
  _capsule(t) {
    const want = LOW_STATES.has(this.state) || this._squat || this._charge?.kind === 'skykick'; // the boot drawn back is wound up low, whatever he did before
    if (want) { this.lowered = true; this._forcedLow = (this.state === 'crouch' || this.state === 'crouchslide') && !this._canStand(); } // under a low roof he stays down, whether crouch is held or not
    else if (this.lowered) {
      if (this._canStand()) { this.lowered = false; this._forcedLow = false; }
      else { this._forcedLow = true; if (this.grounded && !AIR_STATES.has(this.state) && this.state !== 'swim' && !CLIMB_STATES.has(this.state)) this.setState(this.hSpeed > 3 ? 'crouchslide' : 'crouch'); }
    } else this._forcedLow = false;
    const h = this.lowered ? Math.min(this.height, t.lowHeight * this.scale) : this.height;
    this.body.height = h;
    return h;
  }
  _move(dt, input, t) {
    // Depth constraints belong after steering and braking. Otherwise grip
    // cancels the last few centimetres of a return, especially on a slope.
    this.ctx.viewProfile?.constrain?.(this);
    const b = this.body;
    if (t.noExt) this.ext.set(0, 0, 0); // Anchor: wind, currents and conveyors do not move us
    const capH = this._capsule(t);
    const preVy = this.vel.y;
    const preVx = this.vel.x, preVz = this.vel.z;
    const wasGrounded = this.grounded;
    // external velocity: horizontal displacement; upward = updraft
    let ex = this.ext.x, ez = this.ext.z;
    // just landed with the body centre past the edge of the ground: ease onto it (ledge forgiveness, no teetering)
    if (wasGrounded && this._edgeT < 0.3 && this.groundCollider && this.groundCollider.enabled && !this.groundCollider.removed) {
      const gc = this.groundCollider, l = gc.toLocal(this.pos.x, this.pos.z, _ll), d = gc.closestLocal(l[0], l[1], _lq);
      if (d > 0.01) {
        gc.dirToWorld((_lq[0] - l[0]) / d, (_lq[1] - l[1]) / d, _ld);
        const w = this._w, out = w.mag > 0.2 ? w.x * _ld[0] + w.z * _ld[1] : 1;
        if (out > -0.3) { const sp = Math.min(t.edgePull, (d + 0.04) / dt); ex += _ld[0] * sp; ez += _ld[1] * sp; }
      }
    }
    this._edgeT += dt;
    if (this.ext.y > 1e-7 && this.state !== 'pound') {
      if (this.vel.y < this.ext.y) this.vel.y = approach(this.vel.y, this.ext.y, 70 * dt);
      if (this.grounded) { this.grounded = false; if (!AIR_STATES.has(this.state)) this.setState('fall'); }
      if (this.state === 'glide') this.vel.y = Math.max(this.vel.y, this.ext.y * 0.5);
    } else if (this.ext.y < -1e-7) this.vel.y += this.ext.y * dt * 10;
    b.vel.set(this.vel.x + ex, this.vel.y, this.vel.z + ez);
    const probe = wasGrounded && this.state === 'run' && dt > 0 && this._probe.lengthSq() > 0;
    if (probe) b.vel.addScaledVector(this._probe, 1 / dt);
    b.radius = this.radius; b.height = capH; b.maxSlopeDeg = t.maxSlopeDeg; b.wallDeg = t.wallDeg; b.leanDeg = t.leanDeg; b.sliding = this.state === 'slopeslide' || this.state === 'roll' && this.groundNormal.y < Math.cos(t.maxSlopeDeg * DEG) - 0.012;
    b.ledgeAssist = !wasGrounded && (this._airT || 0) > 0.1; // wider landing footprint only for real landings (not walk-offs)
    b.grounded = wasGrounded; const onPlanet = !!this.groundCollider?.carriesAir; // its air goes with it, so walking off adds no speed (gravity.js)
    b.wallNormal = null; b.hitCeiling = false;
    const world = this.ctx.world;
    if (world?.moveBody) {
      try { world.moveBody(b, dt); } catch (e) { console.error(e); this.pos.addScaledVector(b.vel, dt); }
    } else {
      this.pos.addScaledVector(b.vel, dt);
      if (this.pos.y < 0 && b.vel.y <= 0) { this.pos.y = 0; b.grounded = true; b.vel.y = 0; } else b.grounded = false;
    }
    if (b.pos !== this.pos) this.pos.copy(b.pos);
    if (b.carryYaw) this.yaw += b.carryYaw; // ride rotating platforms
    const pv = b.platformVel;
    // read back velocity (moveBody may clip it)
    const ix = this.vel.x + ex, iz = this.vel.z + ez;
    if (probe) { // the probe is no speed of his: take from his own what each wall he touched stops
      for (const k of b.contacts) if (k.kind === 'side') { const d = this.vel.x * k.normal.x + this.vel.z * k.normal.z; if (d < 0) { this.vel.x -= d * k.normal.x; this.vel.z -= d * k.normal.z; } }
    } else {
    if (Math.abs(b.vel.x - ix) > 1e-5) this.vel.x = Math.abs(ix) > 1e-5 ? this.vel.x * clamp(b.vel.x / ix, 0, 1) : b.vel.x;
    if (Math.abs(b.vel.z - iz) > 1e-5) this.vel.z = Math.abs(iz) > 1e-5 ? this.vel.z * clamp(b.vel.z / iz, 0, 1) : b.vel.z;
    }
    this.vel.y = b.vel.y;

    // walls
    const wn = b.wallNormal;
    this.wallT += dt;
    // Keep a released grip from immediately becoming a wall slide or
    // ledge grab on the same pole or backing wall.
    const leaving = this._releasedGrip;
    const dropping = leaving && (leaving.collider === b.wallCollider ||
      (b.wallCollider?.owner && b.wallCollider.owner === leaving.collider.owner) ||
      (wn && wn.x*leaving.nx+wn.z*leaving.nz>.8));
    if (wn && Math.abs(wn.y ?? 0) < 0.5) {
      const l = Math.hypot(wn.x, wn.z) || 1; this._rememberWalls(b);
      this.wallN.set(wn.x / l, 0, wn.z / l); this.wallT = 0;
      const wf = flagsOf(b.wallCollider); this._wallSlick = !!wf.slick; this._wallGrip = !!wf.grip;
      const into = this.vel.x * this.wallN.x + this.vel.z * this.wallN.z;
      const preInto = preVx * this.wallN.x + preVz * this.wallN.z;
      if (into < 0) { this.vel.x -= into * this.wallN.x; this.vel.z -= into * this.wallN.z; }
      if (this.airBase.x || this.airBase.z) { const bi = this.airBase.x * this.wallN.x + this.airBase.z * this.wallN.z; if (bi < 0) { this.airBase.x -= bi * this.wallN.x; this.airBase.z -= bi * this.wallN.z; } }
      if (this.state === 'dive' && preInto < -7 && !this.canFollow('wallKick', false) && !this.canFollow('ledgeGrab', false)) this._bonk(preInto);
      else if (this.state === 'roll' && preInto < -t.rollBonk) this._bonk(preInto);
      else if (this.state === 'swim' && this._dash && preInto < -9) { this._dash = null; this.vel.x = this.wallN.x * 3; this.vel.z = this.wallN.z * 3; this._audio('stomp', { pitch: 0.7, volume: 0.5 }); this._burst('star', _b.copy(this.pos).setY(this.pos.y + this.height * 0.7), { count: 4 }); }
      else if (b.grounded && wasGrounded && b.wallCollider && b.wallCollider === b.groundCollider && b.wallCollider.topFn && !b.wallCliff && !AIR_STATES.has(this.state)) this._steepAhead(preInto, t, b); // a pipe lip launches, a cliff in the same field (wall behind a shelf) does not
      else if (!dropping && !b.grounded && this.vel.y < 0 && this.state !== 'wallslide' && this.canFollow('wallKick', WALLSLIDE_FROM.has(this.state)) && (this.state !== 'walljump' || this.controlLock <= 0) && !this._wallSlick && this.moveEnabled('wallKick') && (this.loadout?.canWallSlide?.() ?? true)) {
        const w = this._wish(input);
        if (w.mag > 0.2 && (w.x * this.wallN.x + w.z * this.wallN.z) < -0.3) { this.setState('wallslide'); this._wsAwayT = 0; this._gripT = this._wallGrip ? t.gripTime : 0; this.vel.y = Math.max(this.vel.y, -t.wallSlideCap * 0.5); }
      }
    }

    // ledge grab: falling past the top of a wall we're pressing into
    if (!dropping && !b.grounded && this.vel.y < 0 && this.ledge.cd <= 0 && this.canFollow('ledgeGrab', GRAB_FROM.has(this.state)) && this.moveEnabled('ledgeGrab') && this._tryLedgeGrab(input, t, wn && Math.abs(wn.y ?? 0) < 0.5 ? this.wallN : null)) return;
    // ceiling
    if (b.hitCeiling && preVy > 0) this._headBonk(b, preVy);
    // squeezed between colliders (thwomper, closing door, elevator into a ceiling)
    this._crushCheck(dt);
    if (this.dead) return;

    // ground
    this.groundCollider = b.groundCollider || null;
    if (b.groundNormal) this.groundNormal.set(b.groundNormal.x ?? 0, b.groundNormal.y ?? 1, b.groundNormal.z ?? 0); else this.groundNormal.set(0, 1, 0);
    if (b.grounded && this.vel.y <= 0.01) {
      this.grounded = true;
      if (this.vel.y < 0) this.vel.y = 0;
      if (this.state !== 'swim' && (!wasGrounded || AIR_STATES.has(this.state) || SUIT_AIR.has(this.state))) { this._land(preVy, t); this._edgeT = this._airT > 0.12 && !this.body.groundCollider?.conveyorWorld ? 0 : 9; }
      this._airT = 0;
      this.airBase.set(0, 0, 0);
      this.coyoteT = 0; this.sinceLand += dt;
      const gn = this.groundNormal; // vertical rate implied by running along the slope (launch off ramp lips / pipes)
      this._slopeVy = gn.y > 0.2 ? -(gn.x * this.vel.x + gn.z * this.vel.z) / gn.y : 0;
      this.prevGroundState = this.state === 'skid' || this.state === 'crouch' || this.state === 'crouchslide' || this.state === 'roll' ? this.state : 'run';
    } else {
      this.grounded = false;
      if (wasGrounded && !AIR_STATES.has(this.state) && this.state !== 'swim' && !SUIT_KEEP.has(this.state) && !SUIT_AIR.has(this.state)) {
        this._rollAir = this.state === 'roll';
        if (this.state === 'slide' && !this._feetFirst) this.setState('dive'); else { this.setState('fall'); this._steppedOff = true; }
        // walked / slid off moving ground: keep its momentum
        if (pv && (pv.x || pv.z) && !onPlanet) { this.vel.x += pv.x; this.vel.z += pv.z; this.airBase.set(pv.x, 0, pv.z); }
        // ran off the top of a steep ramp: keep the upward momentum the slope gave us
        if (this._slopeVy > t.slopeLaunchMin && this.vel.y < this._slopeVy) this.vel.y = this._slopeVy * 0.85;
      }
      if (wasGrounded) this._slopeVy = 0;
      this._airT = (this._airT || 0) + dt;
    }
    if (this.chain && this.grounded && this.sinceLand > t.tripleWindow && this.state !== 'land') this.chain = 0;
    this.lastImpact = 0;
  }

  // Running into a too-steep part of the ground surface we stand on (quarter pipe lip, steep hill): fast = launch up
  // the pipe; slow = slip back a little instead of sticking to the slope edge.
  _steepAhead(preInto, t, b) {
    const n = this.wallN;
    // only a real lip (the surface ahead turns near-vertical, e.g. the top of a quarter pipe) launches, and only from a
    // walkable spot; a plain too-steep ramp just stops us (no free launch up unwalkable slopes, no slip-back jitter)
    const gc = b.wallCollider; let lip = false;
    if (gc && (b.groundNormal?.y ?? 1) >= Math.cos(t.maxSlopeDeg * DEG) - 0.02) {
      const ax = this.pos.x - n.x * 0.3, az = this.pos.z - n.z * 0.3;
      const rise = gc.contains(ax, az) ? gc.worldTop(ax, az) - gc.worldTop(this.pos.x, this.pos.z) : 0;
      // The fixed look-ahead falls short of the vertical rim on a normal
      // quarter pipe. Its marked uphill face has a known curved profile.
      const gn = b.groundNormal;
      const pipe = flagsOf(gc).quarterPipe && gn && (gn.x * n.x + gn.z * n.z) > 0.35;
      lip = pipe || rise / 0.3 > t.pipeLipSlope;
    }
    if (!lip) return;
    if (-preInto > t.pipeMinSpeed) {
      const sp = -preInto;
      const vy = Math.min(17, sp * 1.2 + Math.max(0, this._slopeVy) * 0.4);
      this.vel.set(-n.x * 1.2, vy, -n.z * 1.2);
      this.grounded = false; this.body.grounded = false; this.coyoteT = 1; this.jumpCutDone = true;
      this.airJumpsLeft = t.airJumps; this.diveUsed = false; this.chain = 0;
      this.setState('jump');
      this._audio('whoosh', { pitch: 1.2, volume: 0.7 });
      this._dust(6, 2.5);
      this.model?.squash?.(1.2);
    }
  }
  // ---------- ledge grab / hang / climb ----------
  // Falling past the top edge of a wall we press into (or steer toward): hang by the hands. Jump / push toward the wall =
  // climb up, crouch / push away = drop (jump while pushing away = wall jump off the ledge).
  // Stand as close as possible to the normal hang height. A landing below
  // the hands can meet the boots (for example a ball beside a door post).
  // Lift them at most one step. The entire body must still fit, and the
  // pull-up planner still checks every pose including its starting point.
  _hangHeight(x, y, z) {
    if (this._standRoom(x, y, z)) return y;
    let low = y, high = y + Math.min(this.body.stepHeight, .35 * this.scale);
    if (!this._standRoom(x, high, z)) return null;
    for (let i = 0; i < 5; i++) {
      const mid = (low + high) * .5;
      if (this._standRoom(x, mid, z)) high = mid; else low = mid;
    }
    return high;
  }
  _tryLedgeGrab(input, t, wallN) {
    const world = this.ctx.world; if (!world?.raycast || !world.groundAt) return false;
    if (this.loadout?.carry?.item || input.crouch?.held || this.controlLock > 0.05) return false;
    if (this.loadout && this.loadout.canWallSlide && !this.loadout.canWallSlide()) return false;
    const w = this._w, s = this.scale, r = this.radius;
    let dx, dz;
    if (wallN) { dx = -wallN.x; dz = -wallN.z; if (w.mag > 0.2 && w.x * dx + w.z * dz < -0.2) return false; }
    else if (w.mag > 0.3) { dx = w.x; dz = w.z; } else return false;
    // ledge top just in front of the hands
    const fx = this.pos.x + dx * (r + 0.3), fz = this.pos.z + dz * (r + 0.3);
    const lo = this.pos.y + t.ledgeLo * s, hi = this.pos.y + t.ledgeHi * s;
    let g = null; try { g = world.groundAt(fx, fz, hi, hi - lo); } catch (e) { g = null; }
    if (!g || g.y < lo || g.y > hi || (g.normal && g.normal.y < 0.8)) return false;
    const c = g.collider; if (!c || c.flags?.hazard || c.flags?.bouncy || c.owner?.isActor || c.owner?.isProp) return false;
    // the wall face below the lip (also gives the exact hang spot)
    let h = null; try { h = world.raycast(_lo.set(this.pos.x, g.y - 0.12, this.pos.z), _lr.set(dx, 0, dz), r + 0.45, MASK.SOLID); } catch (e) { h = null; }
    if (!h || Math.abs(h.normal.y) > 0.3) return false;
    const nl = Math.hypot(h.normal.x, h.normal.z) || 1, nx = h.normal.x / nl, nz = h.normal.z / nl;
    // room to stand on top
    const tx = h.point.x - nx * (r + 0.12), tz = h.point.z - nz * (r + 0.12);
    const top = c.contains(tx, tz) ? c.worldTop(tx, tz) : g.y;
    if (Math.abs(top - g.y) > 0.3) return false;
    let busy = null; try { busy = world.overlapCylinder(_lo.set(tx, top + 0.05, tz), r * 0.9, this.height - 0.1, MASK.SOLID, _ov); } catch (e) { busy = null; }
    if (busy && busy.some((o) => !o.flags?.oneWay && o.maxY > top + 0.06)) return false;
    // F-INT2: the climb-up path over the lip must be clear too (a chair's backrest on the lip, a thin parapet): the climb
    // animation moves the hero from the hang spot to the top spot without a collision move (dev/qa/f4_walls tier B)
    for (let k = 1; k <= 4; k++) {
      const u = k / 5, px = h.point.x + (tx - h.point.x) * u, pz = h.point.z + (tz - h.point.z) * u;
      let lb = null; try { lb = world.overlapCylinder(_lo.set(px, top + 0.05, pz), 0.08, this.height - 0.1, MASK.SOLID, _ov); } catch (e) { lb = null; }
      if (lb && lb.some((o) => !o.flags?.oneWay && o.maxY > top + 0.06)) return false;
    }
    const hx = h.point.x + nx * (r + 0.02), hz = h.point.z + nz * (r + 0.02);
    const hy = this._hangHeight(hx, top - t.ledgeHang * s, hz);
    if (hy == null) return false;
    // grab
    const L = this.ledge; L.col = c; L.n.set(nx, 0, nz); L.y = top; L.towardT = 0;
    // Keep the contact point continuous. While hanging, settle into the
    // grip. A quick vault can begin at the actual catch height immediately.
    L.from.set(hx, hy, hz);
    L.awayT = 0; L.vault = false; L.path = null; L.pending = null;
    L.to.set(tx, top, tz);
    this.vel.set(0, 0, 0); this.airBase.set(0, 0, 0); this.yaw = Math.atan2(-nx, -nz);
    this.grounded = false; this.body.grounded = false; this.body.groundCollider = null; this._apiMoved = true;
    this.airJumpsLeft = t.airJumps; this.diveUsed = false; this.bufferT = 0;
    this.setState('ledge'); this._basicMove('ledgeGrab');
    this._audio('kick', { pitch: 1.5, volume: 0.35 });
    this._dust(3, 0.8, _b.set(h.point.x, top, h.point.z));
    this.model?.squash?.(1.12);
    return true;
  }
  _ledgeStep(dt, input, w, t) {
    const L = this.ledge, c = L.col;
    if (!c || !c.enabled || c.removed) { L.col = null; this.setState('fall'); return false; }
    this._apiMoved = true; this.coyoteT = 1;
    if (this.state === 'climb') {
      const T=L.path;
      if (!advanceOver(this,T,dt)) {
        L.col=null; L.path=null; L.cd=t.ledgeCd; this.wallT=1;
        this.vel.set(0,0,0); this.setState('fall'); return true;
      }
      if (T.f>=1-1e-6) {
        L.col=null; L.path=null;
        this.grounded=this.body.grounded=true;
        this.groundCollider=this.body.groundCollider=c;
        this.coyoteT=0; this.sinceLand=0; this.chain=0;
        const speed=L.vault ? t.vaultExit : 0;
        this.vel.set(Math.sin(this.yaw)*speed,0,Math.cos(this.yaw)*speed);
        this.setState(L.vault ? 'run' : 'idle'); L.vault=false;
        this.model?.squash?.(.94);
        this._dust(3,1);
      }
      return true;
    }
    this.vel.set(0,0,0);
    if(!followRim(this,dt)){
      L.col=null;L.pending=null;L.cd=t.ledgeCd;this.wallT=1;this.setState('fall');return true;
    }
    const nx = L.n.x, nz = L.n.z, toward = w.mag > 0.25 ? -(w.x * nx + w.z * nz) : 0;
    L.towardT = toward > 0.5 ? L.towardT + dt : 0; L.awayT = toward < -0.5 ? (L.awayT || 0) + dt : 0;
    const drop = (vx, vz) => { L.col = null; L.pending = null; this.ledge.cd = t.ledgeCd; this.vel.set(vx, 0, vz); this.setState('fall'); this.wallT = 1; };
    // An explicit release wins. A jump on the final frame of holding
    // away still gets a wall kick when the maker allows it.
    const kick = this.bufferT>0 && toward<-.5 && this.moveEnabled('wallKick');
    if (input.dropGrip || divePressed(input) || input.crouch?.pressed || (L.awayT>.15 && !kick)) {
      const push=L.awayT>0 ? 2 : .5;
      this.bufferT=0; drop(nx*push,nz*push); return true;
    }
    if (kick) {
      this.wallN.set(nx, 0, nz); L.col = null; this.ledge.cd = t.ledgeCd; this._wallJump(t); return true;
    }
    // A solid can move into a grip during a hang. Never leave the player
    // pinned to an occupied pose. A clear grip with a blocked route above
    // it is still usable for shimmying.
    if (!this._standRoom(L.from.x, L.from.y, L.from.z)) { drop(nx*.5, nz*.5); return true; }
    if (toward < -.5) L.pending = null;
    // Jump or toward held at the grab still gives a faster running exit.
    const vault = L.pending === 'vault' || (this.stateTime <= t.vaultWindow && (this.bufferT > 0 || input.jump?.held || toward > 0.5));
    if (vault || L.pending || this.bufferT > 0 || L.towardT > 0.25) { // climb up
      this.bufferT=0;
      L.path=planOver(this,{kind:'ledge',collider:c},this.pos,L.to,c,t,false,vault);
      if (L.path) {
        L.vault=vault; L.pending=null;
        this.setState('climb'); this._move_(vault ? 'ledgeVault' : 'ledgeClimb');
        this._audio('jump', { pitch: 1.25, volume: 0.5 });
        this.model?.squash?.(1.15);
        return true;
      }
      // At the instant of the catch, the old fall pose may still brush
      // something below. Finish settling and honour a tap through that
      // brief transition. Never stall the settle or the sideways controls.
      L.pending=this.pos.distanceToSquared(L.from)>1e-10 ? (vault ? 'vault' : 'climb') : null;
      L.towardT=0;
    }
    this.pos.lerp(L.from, Math.min(1,dt/Math.max(dt,.09-this.stateTime+dt)));
    // shimmy along the ledge (sideways input), staying on it
    if (w.mag > 0.25) {
      const sx = -nz, sz = nx, side = w.x * sx + w.z * sz;
      if (Math.abs(side) > 0.4) {
        const step = side * t.shimmySpeed * dt, px = this.pos.x + sx * step, pz = this.pos.z + sz * step;
        const fx = px - nx * (this.radius + 0.25), fz = pz - nz * (this.radius + 0.25);
        const tp = c.contains(fx, fz) ? c.worldTop(fx, fz) : -Infinity;
        let blk = null; try { blk = this.ctx.world.raycast(_lo.set(this.pos.x, this.pos.y + 0.8 * this.scale, this.pos.z), _lr.set(sx * Math.sign(side), 0, sz * Math.sign(side)), this.radius + Math.abs(step) + 0.02, MASK.SOLID); } catch (e) { blk = null; }
        if (!blk && Math.abs(tp - L.y) < 0.12 && this._standRoom(L.from.x + sx*step, L.from.y, L.from.z + sz*step)) {
          this.pos.x = px; this.pos.z = pz; L.from.x += sx * step; L.from.z += sz * step; L.to.x += sx * step; L.to.z += sz * step;
        }
      }
    }
    this.yaw = Math.atan2(-nx, -nz);
    return true;
  }
  _crushCheck(dt) {
    const world = this.ctx.world; if (!world?.overlapCylinder || this.invincibleCrush) return;
    const sq = this.body.squeezedBy;
    if (sq) { // pinned by a moving solid (a slab came down on us, a lift into a ceiling, a wall pushed us into another): crushed
      this.body.squeezedBy = null; this._embedT = 0;
      this._crushedBy(sq, _b.set(sq.cx ?? this.pos.x, this.pos.y + this.height, sq.cz ?? this.pos.z).clone());
      return;
    }
    // The solver owns all crush decisions. Even a narrow cylinder overlaps steep terrain
    // at its rim when the feet are correctly on the surface. Only recover if solid actually
    // cuts the body axis above step height (e.g. after a warp or a geometry change).
    const { x, y, z } = this.pos;
    const lo = y + Math.max(0.3 * this.scale, this.body.stepHeight);
    const hi = y + this.body.height - 0.1 * this.scale;
    let embedded = null;
    if (hi > lo) {
      const list = world.overlapCylinder(_c.set(x, lo, z), 0, hi - lo, MASK.SOLID, this._ovOpts);
      for (const c of list) {
        if (c.flags?.oneWay || (this.mounted && c.owner === this.mounted)) continue;
        embedded = c; break;
      }
    }
    if (!embedded) { this._embedT = 0; return; }
    if (!this.lowered && !this.mounted && !this._canStand() && this.grounded) { this.lowered = true; this._forcedLow = true; this._embedT = 0; return; } // a roof too low to stand under: down he goes, never up through it
    this._embedT += dt;
    if (this._embedT < 0.12) return;
    this._embedT = 0;
    if (!this._eject(embedded)) this.respawn();
  }
  // p2_moving (approved design): pinned with no way out = the shared crush (systems/hazards.js crushPlayer: a heart, squash, stars),
  // then back to the checkpoint with the normal respawn blink / i-frames. While already blinking: no heart, but never left inside
  // (shoved to the nearest free spot, else respawned).
  _crushedBy(c, from) {
    const hurt = this.iframes <= 0 && crushPlayer(this.ctx, this, { from, by: c?.owner || null, push: 0 });
    if (!hurt) this._emit('playerCrushed', { by: c?.owner || null });
    if (this.dead) return;
    if (hurt || !this._eject(c)) this.respawn();
  }
  // find the nearest free standing spot around (or on top of) the crusher
  _eject(crusher) {
    const world = this.ctx.world, r = this.radius, h = this.height;
    const free = (x, y, z) => world.overlapCylinder(_a.set(x, y + 0.02, z), r, h - 0.04, MASK.SOLID, this._ejectOpts).every((c) => c.flags?.oneWay);
    const px = this.pos.x, pz = this.pos.z, py = this.pos.y;
    // movers going up / sideways: on top of them is usually best; slammers coming down: to the side
    const top = crusher.maxY ?? py;
    if (!(crusher.vel?.y < -0.5) && top - py < 2.5 && free(px, top, pz)) { this.pos.set(px, top + 0.01, pz); this._apiMoved = true; this.vel.y = Math.max(this.vel.y, 0); return true; }
    for (const d of [0.8, 1.3, 2, 2.8, 3.8]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + (crusher.cx != null ? Math.atan2(px - crusher.cx, pz - crusher.cz) : 0);
        const x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d;
        for (const dy of [0, 0.5, 1.2]) if (free(x, py + dy, z)) { this.pos.set(x, py + dy, z); this._apiMoved = true; return true; }
      }
    }
    return false;
  }

  _land(preVy, t) {
    const impact = Math.max(0, -preVy);
    this.lastImpact = impact;
    const s = this.state;
    this.sinceLand = 0;
    if (this._firm(t)) this._refill(t);
    this.controlLock = Math.min(this.controlLock, 0);
    this._lastLandKind = s === 'longjump' ? 'longjump' : s; this._hitCombo = 0; this._stompN = 0;
    if (this.ctx.world?.rideCatches?.(this)) return; // a kart, mount or other ride bounces him this very step, as an NPC's head does (bouncy.js)
    const rollAir = this._rollAir; this._rollAir = false;
    if (this.suit && this._suitLand(preVy, t, s)) return;
    if (this.heroMove && this._heroLand(preVy, t, s)) return;
    if (s === 'pound') { this._poundLand(); return; }
    if (rollAir && this._lastInput?.crouch?.held && this.moveEnabled('roll')) { this.setState('fall'); this.grounded = true; this._startRoll(t, false, true); return; }
    if (s === 'dive') { this.setState('slide'); this._dust(6, 2); this._audio('land', { pitch: 0.8, volume: 0.6 }); this.model?.squash?.(0.8); return; }
    if (s === 'flykick') { const free = this._ofSkid, K = this.strike; this.setState(!free ? 'slide' : this.moveEnabled('runStop') ? 'brake' : 'land'); this._feetFirst = !free; this._landKick(K); this.chain = 0; // on his seat, and it costs him as much as the end of a dive; out of a skid he lands on his feet and can run straight on (w)
      this._dust(6, 2); this._audio('land', { pitch: 0.9, volume: 0.6 }); this.model?.squash?.(0.85); return; }
    if (s === 'jump3') this.chain = 3;
    if (s === 'longjump' || s === 'backflip' || s === 'sideflip' || s === 'walljump' || s === 'rollout' || s === 'poundjump' || s === 'bounce' || s === 'airjump' || s === 'launched' || s === 'hurt' || s === 'bonk' || s === 'twirl' || s === 'airspin' || s === 'backkick') this.chain = 0;
    this.prevState = s; this.state = 'land'; this.stateTime = 0; this.model?.onState?.('land', s);
    const ice = !!flagsOf(this.body.groundCollider).ice;
    if (impact > 6) this._audio('land', { volume: clamp(impact / 30, 0.2, 1), pitch: 1 - clamp(impact / 120, 0, 0.25) });
    else if (impact > 2.5) this._audio('land', { volume: 0.1, pitch: 1.5 });
    if (impact > 12) this._dust(Math.min(12, (impact / 3) | 0), 2 + impact * 0.04);
    else if (impact > 6 && !ice) this._dust(3, 1.2);
    this.model?.squash?.(1 - clamp((impact - 4) / 28, 0, 1) * 0.3);
  }
  _poundLand() {
    const t = this._t;
    this.setState('poundLand');
    this.vel.set(0, 0, 0);
    this._audio('pound');
    this._shake(0.45 * this.scale, 260);
    this._dust(14, 4);
    this._burst('ring', this.pos, { count: 1, size: (t.poundHurts ? t.poundRadius : t.poundShove) * this.scale / 1.5 }); // a ring ends 1.5 times its size: exactly as far as the blow is felt
    this.model?.squash?.(0.65);
    const hit = new Set();
    const hitObj = (dir) => ({ kind: 'pound', from: this, dir, pos: this.pos.clone(), big: this.scale > 1.2 });
    const gOwner = this.groundCollider?.owner, under = new Set(gOwner ? [gOwner] : []); // everything he comes down on takes the blow, not only the one that carries him (w); a top up to 0.3 m lower counts, for uneven ones
    try { for (const c of this.ctx.world?.overlapCylinder?.(_c.set(this.pos.x, this.pos.y - 0.3, this.pos.z), Math.max(0.1, this.radius - 0.06), 0.28, MASK.SOLID) || []) if (c.owner && !c.owner.isActor && !c.flags?.sensor) under.add(c.owner); } catch (e) { console.error(e); }
    for (const e of under) if (e !== this && e.alive !== false && typeof e.onHit === 'function') { hit.add(e); try { e.onHit(hitObj(_down.clone()), this.ctx); } catch (err) { console.error(err); } }
    if (hitview.on) { const at = { fan: Math.PI, x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: 0, lo: 0, hi: 1 * this.scale }; // things break as far as poundRadius; foes are only hurt under him, and shoved a little further out
      seeHit(this, 'pound', { ...at, r: t.poundHurts ? t.poundRadius * this.scale : (this.radius ?? 0.4) + 0.08 }); if (!t.poundHurts) seeHit(this, 'shove', { ...at, r: t.poundShove * this.scale, hi: 0.4 * this.scale, soft: true }); }
    if (gOwner?.ride?.opens) { hit.add(gOwner.ride); try { gOwner.ride.onHit(hitObj(_down.clone()), this.ctx); } catch (e) { console.error(e); } } // a crate he stands on, with something inside
    let list = [];
    try { list = this.ctx.world?.entitiesInRadius?.(this.pos, t.poundRadius * this.scale, (e) => e && e !== this && e.alive !== false) || []; } catch (e) { list = []; }
    for (const e of list) {
      if (hit.has(e) || typeof e.onHit !== 'function') continue;
      if (!e.isActor && !e.poundable || e === gOwner?.ride) continue; // a ride bounces the pound back (bouncy.js)
      if (Math.abs((e.pos?.y ?? this.pos.y) - this.pos.y) > 2.5 * this.scale) continue;
      const d = new THREE.Vector3((e.pos?.x ?? 0) - this.pos.x, 0, (e.pos?.z ?? 0) - this.pos.z), gap = d.length() - (e.body?.radius ?? 0.4); if (d.lengthSq() > 1e-6) d.normalize();
      hit.add(e);
      if (e.isEnemy && !e.hidden && !t.poundHurts && gap > (this.radius ?? 0.4) + 0.08) { if (gap <= t.poundShove * this.scale) rockBack(e, d); continue; } // beside him, not under him
      d.y = 0.5;
      try { e.onHit(hitObj(d), this.ctx); } catch (err) { console.error(err); }
    }
  }
  _headBonk(b, preVy) {
    let col = b.ceilingCollider || (typeof b.hitCeiling === 'object' ? b.hitCeiling : null);
    if (!col) {
      try {
        const r = this.ctx.world?.raycast?.(_b.set(this.pos.x, this.pos.y + this.height - 0.1, this.pos.z), _up, 0.5);
        col = r?.collider || null;
      } catch (e) { col = null; }
    }
    this.vel.y = Math.min(0, this.vel.y);
    if (preVy < 3) return;
    if (this.state === 'jump' || this.state === 'jump2' || this.state === 'airjump') this.jumpCutDone = true;
    this._audio('land', { pitch: 1.4, volume: 0.5 });
    this.model?.squash?.(0.85);
    const owner = col?.owner;
    if (owner && owner !== this && typeof owner.onHit === 'function') {
      const big = this.scale > 1.2;
      const hit = { kind: 'head', from: this, dir: _up.clone(), pos: this.pos.clone(), big };
      try { owner.onHit(hit, this.ctx); } catch (e) { console.error(e); }
      if (big && (owner.part?.type === 'brick' || owner.breakable)) { try { owner.onHit({ kind: 'crush', from: this, dir: _up.clone(), pos: this.pos.clone(), big }, this.ctx); } catch (e) { console.error(e); } }
    }
  }
  _bonk(preInto) {
    this.vel.set(this.wallN.x * 3.5, 5, this.wallN.z * 3.5);
    this.controlLock = 0.4;
    this.setState('bonk');
    this._audio('stomp', { pitch: 0.7, volume: 0.6 });
    this._shake(0.15, 150);
    this._burst('star', _b.copy(this.pos).setY(this.pos.y + this.height * 0.8), { count: 5 });
  }

  // ---------- per frame ----------
  frameUpdate(dt) {
    if (!this.jumpCutDone) this._cutFrames++;
    this.model.update(this.loadout?.frozen || this._stopT > 0 ? dt * 0.08 : dt, this);
    this._suitFrame(dt);
    if (this.loadout) { try { this.loadout.frame(dt); } catch (e) { if (!this._loFErr) { this._loFErr = true; console.error(e); } } }
  }

  dispose() {
    try { this._suitClearProps(); this._suitHudDispose?.(); } catch (e) {}
    try { this.loadout?.dispose?.(); } catch (e) {}
    this.model?.dispose?.();
    this.object3D?.parent?.remove(this.object3D);
  }
}
// V1-03: move modules (src/play/player/*) are mixins on the controller prototype
Object.assign(PlayerController.prototype, MovesMixin, FightMixin, ClimbMixin, SwimMixin, SuitMixin, HeroMovesMixin, SuitHudMixin);
PlayerController.prototype._POWERUPS = POWERUPS;
