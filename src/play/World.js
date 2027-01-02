import { attachFoliage } from './foliage.js';
import {setupPassage,updatePassages} from '../gfx/passage.js';
import {Possession} from './Possession.js';
import {resumeRoute,blendRoute} from './borrowRecovery.js';
import {FirstPerson} from './firstPerson.js';
import {pipeNetwork} from '../parts/glassPipes.js';
import {gravityPart} from './orbits.js';
import {Gravity} from './gravity.js';
import {DeathZones} from './deathZones.js';
import {registerGuides} from '../gfx/makerPins.js';
import {dress} from "../gfx/appearance.js";
import {paletteBuiltIn} from "../gfx/paletteShades.js";
import {kartOf,touches} from './contactShape.js';
import {prepareJourney} from '../game/Journey.js';
import { createAchievements } from '../game/achievements.js';
import { createLives } from './lives.js';
import {setMakerClock} from '../parts/makerOptions.js';
// Stream A owns. Play-mode world: builds ctx, entities, player, camera; fixed-substep simulation; contact routing.
// deps: { scene, renderer, camera, dom, registry, kit, sfx, particles, hud, env, onExit(reason) }
//
// Contact routing (per substep, after the player moved):
// - ground: owner.onPlayerContact(player, {kind:'ground', normal, collider}) every substep the player stands on it;
//   a ride's hitbox (bouncy.js) => a bounce off it; conveyor flag => player.addExternalVelocity(rotated conveyor vec); bouncy flag (number) => player.bounce(n).
// - side / head: owner.onPlayerContact(player, {kind:'side'|'head', normal, collider}) each substep the player touches it.
// - overlap (non-solid colliders: sensors, water, non-solid hazards): owner.onPlayerContact(player,
//   {kind:'overlap', normal:null, collider, first}) EVERY substep while overlapping; `first` is true on the entry substep.
// - hazards (solid or not): 'spike'|'fire' (and any other string) => player.hurt(1, {from, knockback:true});
//   'lava' => player.hurt(1) + launch straight up (vy 19) out of the lava (even during i-frames); 'kill' => player.kill('hazard').
// - actors (isActor, alive, !dead, !dying): cylinder overlap with the player. player.invincible => actor.onHit({kind:'star'});
//   else onPlayerContact kind 'stomp' when player.vel.y < 0 and feet >= actor.top - 0.35*height, otherwise 'side'
//   (side contacts are suppressed for 0.2 s after a stomp on that actor).
// - death zones (deathZones.js): player.kill('fall') past a face or after too long a fall; actors well past a face are despawned.
// - actor separation: living actors overlapping horizontally are pushed apart (half the penetration each, <= 6 m/s) after
//   entity updates; opt out with entity.noSeparate, resist with entity.heavy / entity.noPush. proj_* types are skipped.
// - PLAN2 (Phase S0): ctx.equipment / ctx.combat / ctx.spells / ctx.objectives / ctx.collection / ctx.aim are built here
//   (factories in src/systems/*, core/Collection.js). Each substep, after the player and BEFORE input edges are cleared,
//   World calls equipment/spells/objectives/combat .update?.(dt). world.timeScale (default 1) scales entity dt only
//   (time-slow spells); ctx.gravityScale = clamp(settings.gravity ?? 1, 0.2, 1.5) for props/mounts/projectiles/actors.
// - world.pace (0..1, normally 1): how fast the world around the hero runs while HE keeps his own speed (powerup defs with pace(),
//   as the Zoom Boots). Everything that is not him takes it: entities, ctx.time (the world's clock), the systems in WORLD_PACED,
//   conveyors, and in App.js particles, water, grass and clouds. His own shots, what he has picked up and ctx.heroTime (his clock,
//   for the timing of his own hits and shots) do not. It is back at 1 whenever something else moves him or tells the story (_wantPace).
// - S3 (Wave 2): ctx.gravityScale applies to Actor.physicsStep (all actors/enemies/mounts); the player reads it in S1's
//   PlayerController. Per-entity e.timeScale (default 1) multiplies world.timeScale. ctx.hitstop(sec) briefly freezes actors.
//   Activation (PLAN2 6): actors farther than 70 m from the player think at 1/4 rate (accumulated dt), farther than 120 m
//   are frozen and hidden; exempt: e.alwaysActive / e.isBoss / def.boss / mounts & craft being ridden / projectiles.
//   Budgets: at most 80 awake enemies (extra far ones are slowed), at most 64 live projectiles (oldest despawned).
//   Non-actor entities with update() (mechanisms) tick at 1/4 rate (full accumulated dt) when > 90 m beyond their footprint.
//   entitiesInRadius uses an 8 m spatial hash rebuilt lazily once per substep. Separation uses a 3 m spatial hash. Despawn never disposes geometry flagged geometry.userData.shared (or materials).
// - world._perf {ms (smoothed), max}: world.update() cost in milliseconds (performance.now).
// - W3 (world stream): ctx.clock (systems/clock.js: settings.clock, signals time:dawn|day|dusk|night, night halos over lamp
//   parts), ctx.weather (systems/weather.js: settings.weather, wind / lightning / rain), ctx.tide (systems/tide.js:
//   settings.tide, global water collider + plane, floaters, air meter). They tick each substep after entities, before the
//   player (so wind / tide affect this substep's player move); deps.env receives setClock / setWeather; reset on dispose.
// - W4 engine hooks (stream W4-engine; replace the Wave 3 runtime monkey-patching):
//   * ctx.events 'entitySpawned' (entity) when an entity joins the update list (level build, ctx.spawn; in-substep spawns at the
//     end of the substep, after the spawner's own setup) and 'entityRemoved' (entity) when it is removed / disposed.
//   * ctx.registerSystem(sys, {phase = 'world', name, pausable}) -> unregister(): sys.update(dt) runs every substep in its phase,
//     sys.frameUpdate?(dt) once per render frame after the camera, sys.dispose?() when World rebuilds systems (restart /
//     dispose; World-built systems only: part-registered systems unregister themselves). Phases, in substep order:
//       'pre'   before entities (ctx.director, ctx.mutators, WaveRuns)
//       'world' after entities, before the player (ctx.clock, ctx.weather, ctx.tide)
//       'post'  after the player and the core systems equipment/spells/objectives/combat (ctx.elements, ctx.teams,
//               ctx.stealth, ctx.pals), before input edges are cleared.
//     pausable systems skip update() while ctx.paused.
//   * ctx.hitHooks: [{name, pre?(entity, hit, ctx) -> undefined | {hit?, cancel?, data?}, post?(entity, hit, data, result, ctx)}]
//     run around every actor's onHit (see play/Actor.js installHitDispatch; elements + stealth register here).
//   * ctx.targetProvider: null | (enemy) => target-like {pos, dead, ...} | null. Actor.getTarget() (and so EnemyBase.plr(),
//     Actor.dirToPlayer / distToPlayer / facePlayer) asks it for enemies; ctx.teams installs it.
//   * ctx.paused (get/set): true while a dialogue / shop panel is open (ctx.events 'dialogue' {open}) or when set by code.
//     Paused entities (isEnemy / isProjectile / isPal / pausable:true; opt out with pausable:false) skip update() and actor
//     contacts; the player, NPCs, mechanisms and the dialogue camera keep running.
//   * W5: ctx.bossBar.show(name, hp, max, {color,id,entity}) / update(hp, max?) / hide(); emits ctx.events 'bossbar'
//     {visible, name, hp, max, frac, color, id, auto, hit}; auto-tracks the nearest boss actor (play/bossBar.js).
//     player.stun(seconds): input ignored, physics continue (PlayerController). Collider velocity includes desc.offset motion.
//   * ctx.projectiles: live projectile list (read-only use). settings.mutators apply at world start (ctx.mutators.start()).
// - v3 engine hooks (stream 0B, CONTRACTS3.md section 2):
//   * entity.setActive(on, {fx = true}) on EVERY registered entity (Entity method; World installs it on non-Entity objects):
//     off = mesh hidden (poof + sound when fx), colliders disabled, update() / actor contacts / separation / entitiesInRadius skipped,
//     movers paused; on = restored. e.inactive is true while off. Optional e.onActiveChange(on, ctx). Emits ctx.events
//     'entityActive' {entity, on}. Parts with props.$hidden start inactive (no fx). world.setEntityActive(e, on, o) is the impl.
//   * ctx.rng: seeded PRNG (core/rng.js; seed = settings.seed ?? hash(level name)), rebuilt on restart -> same sequence every run.
//     ctx.heroTime: the same for the hero alone (it does not slow down with world.pace).
//     ctx.tick: substep counter (reset on restart). ctx.time: sum of substep lengths (deterministic for a given dt sequence);
//     deps.fixedStep = true runs exact 1/100 s substeps from an accumulator (replay harness).
//   * ctx.motion (motion/Mover.js createMotion, 'pre' system), ctx.rules (logic/Rules.js createRules, 'post' system),
//     ctx.water (water/index.js createWater, 'world' system): rebuilt on restart. ctx.save = deps.save || createSaveApi() (inactive,
//     in-memory outside a game). ctx.camera gains hint(spec) -> id / clearHint(id) / hints() (play/camera/CameraRig.js).
//   * After the level is built (and before static batching): ctx.motion.attach(e, $motion) for parts with props.$motion (a static
//     entity becomes dynamic), $hidden parts deactivate, then ctx.rules.compile(level.ext?.rules || []) and ctx.rules.fire('levelStart').
//     Entities spawned later with $motion / $hidden get the same treatment in _register.
// Death: PlayerController.kill() => after 1.2 s World calls player.respawn(checkpoint || start) with full hearts.
// ctx.spawn(type, {pos, rot, yaw /*DEGREES like part.yaw*/, yawRad?, scale, props, vel, id}) creates the entity at once
// (visible, colliders live) and adds it to the update list at the end of the substep; ctx.despawn is deferred likewise.
import { ensureGarage } from '../systems/garage.js';
import * as THREE from 'three';
import { CollisionWorld } from '../collision/CollisionWorld.js';
import { Entity } from './Entity.js';
import { GameState, installSimServices } from './GameState.js';
import { createBlobShadows } from '../gfx/particles.js';
import { Signals } from './Signals.js';
import { Input, consumePress } from './Input.js';
import { consumeDive } from '../input/diveButton.js';
import { PlayerController } from './PlayerController.js';
import { ThirdPersonCamera } from './ThirdPersonCamera.js';
import { Events } from '../core/Events.js';
import { MASK } from '../core/constants.js';
import { partYaw, wrapAngle } from '../core/math.js';
import { createEquipment } from '../systems/loadout.js';
import { createCombat } from '../systems/combat.js';
import { createSpells } from '../systems/spells.js';
import { createObjectives } from '../systems/objectives.js';
import { collection } from '../core/Collection.js';
import { createClock, buildNightHalos } from '../systems/clock.js';
import { createWeather } from '../systems/weather.js';
import { createSky } from '../systems/sky.js';
import { createTide } from '../systems/tide.js';
import { createElements } from '../systems/elements.js';
import { createTeams } from '../systems/teams.js';
import { createStealth } from '../systems/stealth.js';
import { createPals } from '../systems/pals.js';
import { createHazards } from '../systems/hazards.js';
import { createInside } from '../systems/inside.js';
import { shakes } from '../parts/insideRules.js';
import { director } from '../systems/director.js';
import { mutators } from '../systems/mutators.js';
import { installHitDispatch } from './Actor.js';
import { createBossBar } from './bossBar.js';
import { joinTerrain } from '../terrain/joins.js';
import { joinRoads } from '../terrain/roads.js';
import { batchStatic } from './staticBatch.js';
import { pinGround } from '../gfx/pinGround.js';
import { createActorBatcher } from '../gfx/actorBatch.js';
import { createRng, hashSeed } from '../core/rng.js';
import { createMotion } from '../motion/Mover.js';
import { createRules } from '../logic/Rules.js';
import { createWater } from '../water/index.js';
import { createSaveApi } from '../game/GameSave.js';
import { attachCameraHints } from './camera/CameraRig.js';
import { getAim } from '../systems/aim.js';
import { createRewind } from './rewind.js';
import { installKits } from '../kits/load.js';
import { sceneryType } from '../game/systems.js';
import { createDisplays } from './displays.js';
import { createEffects } from './effects.js';
import { createGrowth } from './growth.js';
import { createJournal } from './journal.js';
import { createCrew } from './crew.js';
import { createBag } from './bag.js';
import { createLoot } from './loot.js';
import { createQuests } from './quests.js';
import { createMap } from './map.js';
import { createHelpers } from './helpers.js';
import { createHeroHits } from './heroHits.js';
import { createWardrobe } from '../systems/wardrobe.js';
import { asSpecies } from '../parts/speciesRules.js';
import { toughen } from '../systems/toughness.js';
import { Rides } from './bouncy.js';
import { POWERUPS } from './powerups.js';
import { attachFixtures } from '../systems/fixtures.js'; // sit, sleep, read
import { attachSignReader } from '../systems/signReader.js'; // fx_signs: readable signs (userData.signRead)

const MAX_DT = 1 / 20, SUB_DT = 1 / 100, RESPAWN_DELAY = 1.2;
const SHAKE_MAX = 0.45; // R3-C: camera shake amplitude cap (m)
const ACT_SLOW = 70, ACT_FROZEN = 120, ACT_SLOW_EVERY = 4, MAX_AWAKE_ENEMIES = 80, MAX_PROJECTILES = 64, SEP_CELL = 3;
const EG_CELL = 8, EG_MARGIN = 3, ACT_NONACTOR = 90;
const ekey = (ix, iz) => ((ix + 2048) & 4095) * 4096 + ((iz + 2048) & 4095);
const byEi = (a, b) => (a._ei | 0) - (b._ei | 0);
const key = (ix, iz) => (ix + 32768) * 65536 + (iz + 32768);
const isProj = (e) => !!e.isProjectile || (typeof e.part?.type === 'string' && e.part.type.startsWith('proj_'));
const _v = new THREE.Vector3();
const PHASES = ['pre', 'world', 'post'];
// built-in systems that belong to the world around the hero, and slow down with it (world.pace). The rest serve him or the screen
const WORLD_PACED = new Set(['motion', 'waves', 'clock', 'weather', 'sky', 'tide', 'water', 'elements', 'teams', 'stealth', 'pals', 'hazards', 'rules', 'later']);
const pausableEnt = (e) => e.pausable !== false && (e.pausable === true || !!e.isEnemy || !!e.isProjectile || !!e.isPal);
const toArr3 = (p, d = [0, 0, 0]) => (p == null ? [...d] : p.isVector3 ? [p.x, p.y, p.z] : Array.isArray(p) ? [+p[0] || 0, +p[1] || 0, +p[2] || 0] : typeof p === 'object' ? [+p.x || 0, +p.y || 0, +p.z || 0] : [...d]);

// take the speed out of a ride, however it keeps it
function standStill(ride) {
  for (const o of [ride, ride.body, ride.kb, ride.kb?.body, ride.S, ride.st]) {
    if (!o || typeof o !== 'object') continue;
    o.vel?.set?.(0, 0, 0);
    for (const k of ['spd', 'speed', 'v', 'V', 'thr', 'throttle', 'yawRate']) if (typeof o[k] === 'number' && Object.getOwnPropertyDescriptor(o, k)?.writable) o[k] = 0;
  }
}
// landing on it or brushing it is meant to hurt, whoever stands beside it: a foe that cannot be stomped, or one the maker armoured (whatever its stompable says)
const armed = (e) => e.makerLanding ? e.makerLanding === 'armoured' : e.stompable === false;
// its own code decides what a landing does (a shell, a flame, a boss's weak spot)
const ownStomp = (e) => armed(e) || !e.makerLanding && !!e.onStomp && !e.onStomp.plain;
export class World {
  constructor(level, deps = {}) {
    this.level = level || { version: 1, name: 'Level', settings: {}, parts: [] };
    if (!Array.isArray(this.level.parts)) this.level.parts = [];
    this.level.settings = this.level.settings || {};
    this.deps = deps; this.finished = false;
    this.col = new CollisionWorld();
    this.col.onMoveBody = (b) => this._onMoveBody(b);
    this.rides = new Rides(this);
    this.root = new THREE.Group(); this.root.name = 'play-root';
    deps.scene?.add(this.root);
    // W5 perf: hidden scene subtrees (the editor's part root while playing) would still get matrix updates every frame
    // (three's updateMatrixWorld ignores visibility); freeze them for the play session, restored in dispose().
    this._frozenRoots = [];
    for (const c of deps.scene?.children || []) if (c !== this.root && !c.visible && c.matrixWorldAutoUpdate) {
      if(c.name==='editor-root'){
        // matrixWorldAutoUpdate only freezes this node. Three.js still descends
        // into every hidden editor mesh. Suspend that traversal during play.
        const update=c.updateMatrixWorld;
        const own=Object.hasOwn(c,'updateMatrixWorld');
        const sleep=function(force){ if(this.visible)update.call(this,force); };
        c.updateMatrixWorld=sleep;
        this._resumeEditor=()=>{
          if(c.updateMatrixWorld!==sleep)return;
          if(own)c.updateMatrixWorld=update; else delete c.updateMatrixWorld;
          c.matrixWorldNeedsUpdate=true;
        };
      }else { c.matrixWorldAutoUpdate=false; this._frozenRoots.push(c); }
    }
    this.events = new Events();
    this.game = new GameState(this);
    this.signals = new Signals((ch, on) => this._fanSignal(ch, on));
    this._passages=new Map();this.entities = []; this.byId = new Map();
    this._spawnQ = []; this._despawnQ = []; this._spawnN = 0; this._inSubstep = false;
    this._pBody = null; this._pContacts = []; this._pOverlaps = new Set(); this._prevOverlaps = new Set();
    this._seen = new Set(); this._done = new Set(); this._ovOpts = { ignore: null, out: [] }; this._actors = [];
    this._perf = { n: 0, ms: 0, max: 0 }; // rolling world.update timing (performance.now), read by tests/debug HUDs
    try { this.sim = installSimServices(this); } catch (e) { console.error('[World] sim services', e); this.sim = null; } // V1-11: deterministic sim random, replay, perf counters
    this._deathT = 0; this._wasDead = false; this._lavaCd = 0; this._disposed = false;
    this.timeScale = 1; this.pace = 1; this._hitstop = 0; this._actT = 0; this._subN = 0; this._projList = [];
    this._eg = new Map(); this._egPool = []; this._egDirty = true; this._egR = 0; this._egList = null;
    this._sepGrid = new Map(); this._sepPool = []; this._sepUsed = 0; this._enemyD = [];
    this._sys = { pre: [], world: [], post: [] }; this._pauseFlag = false; this._dlgOpen = false;
    this.fixedStep = !!deps.fixedStep; this._acc = 0; this._phN = 0; this._built = false;
    this.ctx = this._buildCtx();
    if (deps.gameInfo) this.ctx.gameInfo = deps.gameInfo; // before any system builds: kits read the game's values as they install
    this.rewind = this.ctx.rewind = createRewind(this); // dying puts the level back to the checkpoint (play/rewind.js)
    try { this.ctx.save = deps.save || createSaveApi(); } catch (e) { console.error('[World] save', e); this.ctx.save = null; }
    this.events.on('respawn', () => this.input?.resetForSpawn?.());
    this.events.on('dialogue', (d) => { this._dlgOpen = !!d?.open; });
    this.events.on('playerHurt', (d) => { if (d?.amount > 0) this._requestHitstop(0.06); }); // R3-C: the world freezes a beat when the hero is hit
    this.events.on('enemyDied', (d) => { if (d?.entity) this.ctx.inside?.fire(d.entity, 'defeated'); });
    this.events.on('enemyDied', (d) => { if (d?.style === 'squash') this._requestHitstop(0.035); }); // ... and on a stomp / pound kill
    prepareJourney(this.ctx,this.ctx.save);
    this.ctx.achievements = createAchievements(this.ctx);
    this._buildSystems();
    try { this.input = new Input(deps.dom); } catch (e) { console.error(e); this.input = { poll() {}, clearEdges() {}, dispose() {}, move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, jump: {}, crouch: {}, action: {}, respawn: {}, attack: {}, aim: {}, cast: {}, swap: {}, drop: {}, spellSel: -1, spellCycle: 0, look: { dx: 0, dy: 0 }, zoom: 0 }; }
    this.ctx.input = this.input; this._ownInput = this.input; // F-INT2: disposed even if a harness / replay swaps world.input (keyState subscription)
    this._computeSpawn();
    try { this.player = new PlayerController(this.ctx, { pos: this.spawnPoint.pos.clone(), yaw: this.spawnPoint.yaw }); }
    catch (e) { console.error('[PlayerController]', e); this.player = null; }
    this.ctx.player = this.player;
    if (this.player?.object3D && !this.player.object3D.parent) this.root.add(this.player.object3D);
    try { this.camera = new ThirdPersonCamera(deps.camera, this.ctx); } catch (e) { console.error('[ThirdPersonCamera]', e); this.camera = { yaw: 0, update() {}, shake() {}, snapBehind() {} }; }
    this._capShake();
    try { attachCameraHints(this.camera, this.ctx); } catch (e) { console.error('[World] camera hints', e); }
    this.ctx.camera = this.camera;
    this.input.foldKeys = false; // CameraRig consumes the device axes directly from frame one.
    if (this.input) { this.input.player = this.player; this.input.camera = this.camera; } // V1-02: input context follows the hero
    this._buildEntities();
    this.gravity=this.entities.some(gravityPart)?new Gravity(this):null;
    this.pipes=pipeNetwork(this);
    this.borrow=this.ctx.borrow=this.level.ext?.view?.possession?new Possession(this):null;
    this._dress();
    this._afterBuild();
    this.ctx.journey?.restore();
    this.ctx.wardrobe?.rearm();
    try { this.camera.snapBehind?.(); } catch (e) {}
  }
  // what Lad wears and owns: before _afterBuild, whose "level starts" rules may dress him; before the journey gives back his hearts (clothes may add some), and his outfit's weapons after his own
  _dress(before = null) { try { this.ctx.wardrobe = createWardrobe(this.ctx, before); } catch (e) { console.error('[World] wardrobe', e); this.ctx.wardrobe = null; } }
  // R3-C feel: hitstop requests are capped at 0.1 s and cannot chain into a stutter: a new freeze only starts 0.15 s after
  // the previous one started (a bigger request inside that window may still lengthen the current freeze up to its own size).
  _requestHitstop(t, long = false) { // long: the blow that ends a fight may hold twice as long
    if (!Number.isFinite(t) || t <= 0) return;
    t = Math.min(long ? 0.2 : 0.1, t); const now = this.ctx?.time ?? 0, since = now - (this._hsStart ?? -9);
    if (since >= 0.15 || since < 0) { this._hsStart = now; this._hsLen = t; this._hitstop = Math.max(this._hitstop, t); }
    else if (t > (this._hsLen ?? 0)) { this._hitstop = Math.max(this._hitstop, t - since); this._hsLen = t; }
  }
  // R3-C feel: every camera.shake(amount, ms) caller goes through one cap (amount <= 0.45 m, <= 600 ms) so stacked boss
  // slams / explosions never jolt the view by a metre.
  _capShake() {
    const cam = this.camera; if (!cam || typeof cam.shake !== 'function' || cam._shakeCapped) return;
    const raw = cam.shake.bind(cam);
    cam.shake = (a = 0.3, ms = 250) => raw(Math.min(SHAKE_MAX, Number.isFinite(+a) ? Math.max(0, +a) : 0.3), Math.min(600, Number.isFinite(+ms) ? Math.max(0, +ms) : 250));
    cam._shakeCapped = true;
  }
  // W3 systems that need the built entity list (floaters, night halos)
  _afterBuild() {
    this._applyV3(); // $motion / $hidden before batching (moving / hidden parts must not be merged into static batches)
    try { this._joins = joinTerrain(this); } catch (e) { console.error('[World] terrain joins', e); this._joins = null; }
    try { this._roads = joinRoads(this); } catch (e) { console.error('[World] roads', e); this._roads = null; } // after the land they lie on
    try { this.ctx.tide?.scanFloats?.(); } catch (e) { console.error('[World] tide', e); }
    try { const c = this.ctx.clock; if (c) { c._halo?.dispose(); c._halo = buildNightHalos(this); } } catch (e) { console.error('[World] halos', e); }
    try { this.ctx.mutators?.start?.(); } catch (e) { console.error('[World] mutators', e); } // settings.mutators
    for (const e of this.entities) if (!e._static && e.object3D) pinGround(e.object3D); // the ground's tint moves with a piece that moves
    // W5: merge static scenery into per-chunk batches (play/staticBatch.js); settings.noBatch disables it
    this._partition=null;
    if (!this.level.settings.noBatch && this.deps.scene) { try { this._batch = batchStatic(this); } catch (e) { console.error('[World] static batch', e); this._batch = null; } }
    // R4-A: moving entities built from many meshes get their rigid same-material pieces merged (gfx/actorBatch.js)
    if (!this.level.settings.noBatch && this.deps.scene) { try { this._actorBatch = createActorBatcher(this, this.deps.scene); } catch (e) { console.error('[World] actor batch', e); this._actorBatch = null; } }
    try { this.ctx.rules?.fire?.('levelStart', {}); } catch (e) { console.error('[World] rules levelStart', e); }
  }
  // ------------------------------------------------------------------ v3 hooks (CONTRACTS3.md section 2)
  _applyV3() {
    for (const e of this.entities) this._v3Entity(e);
    try { this.ctx.rules?.compile?.(Array.isArray(this.level.ext?.rules) ? this.level.ext.rules : []); } catch (e) { console.error('[World] rules compile', e); }
    this._built = true;
  }
  _v3Entity(e) {
    const pr = e?.part?.props; if (!pr || typeof pr !== 'object') return;
    if (pr.$motion && typeof pr.$motion === 'object') this._attachMotion(e, pr.$motion);
    if (pr.$hidden) this.setEntityActive(e, false, { fx: false });
  }
  _attachMotion(e, spec) {
    const m = this.ctx.motion; if (!m?.attach) return null;
    if (e._static) { e._static = false; if (e.object3D) e.object3D.matrixAutoUpdate = true; this._partition = this._dynSrc = null; this._egDirty=true; }
    try { return m.attach(e, spec); } catch (err) { console.error('[World] motion attach ' + e.part?.type, err); return null; }
  }
  _seed() { const s = this.level.settings?.seed; return s != null && s !== '' ? hashSeed(s) : hashSeed(String(this.level.name ?? 'level')); }
  // what vanishes leaves his hands, and he gets off it (a seat is part of its furniture). Before its colliders are noted down, so they come back whole
  _letGoOf(e) {
    const p = this.player, carry = p?.loadout?.carry;
    try { if (p?.mounted && (p.mounted === e || p.mounted.entity === e)) p.dismount(true); if (carry?.item === e) carry.release(); } catch (err) { console.error('[World] let go', err); }
  }
  // Generic appear / vanish (rules, $hidden, parts). Returns true when the state changed.
  setEntityActive(e, on, o = {}) {
    if (!e || e.alive === false || e === this.player) return false;
    on = !!on; if (!e.inactive === on) return false;
    const ctx = this.ctx, o3 = e.object3D;
    if (!on) {
      this._letGoOf(e);
      if (e._batched && this._batch) { try { this._batch.unbatch(e); } catch (err) {} }
      e.inactive = true;
      if (o3) { e._actVis = o3.visible || !!e._lodHidden; o3.visible = false; }
      e._actCol = (e.colliders || []).map((c) => c.enabled);
      for (const c of e.colliders || []) c.enabled = false;
    } else {
      e.inactive = false;
      if (o3) o3.visible = e._lodHidden ? false : e._actVis ?? true;
      const was = e._actCol || [];
      (e.colliders || []).forEach((c, i) => { if (c.removed) return; c.enabled = was[i] ?? true; try { this.col.refresh(c); } catch (err) {} c.vel?.set?.(0, 0, 0); c.angVel = 0; });
      if (e._lp && e.pos) { e._lp.copy(e.pos); e._ly = e.yaw; }
    }
    this._egDirty = true; this._joins?.touch(e); this._roads?.touch(e);
    if (o.fx !== false && e.pos) {
      const sz = e.def?.size; const hy = Array.isArray(sz) ? 0.5 * (+sz[1] || 1) * (e.scale?.y || 1) : 0.5;
      const at = new THREE.Vector3(e.pos.x, e.pos.y + hy, e.pos.z);
      ctx.particles.burst('poof', at, { count: on ? 12 : 16 });
      ctx.audio.play(on ? 'pickup' : 'whoosh', { pos: at });
    }
    try { e.onActiveChange?.(on, ctx); } catch (err) { this._err(e, err); }
    this.events.emit('entityActive', { entity: e, on });
    return true;
  }
  _disposeBatch() {
    if (this._templates) {
      for (const obj of this._templates.values()) obj.traverse(m=>m.geometry?.dispose());
      this._templates.clear();
    }
    if (this._actorBatch) { try { this._actorBatch.dispose(); } catch (e) {} this._actorBatch = null; }
    if (this._batch) { try { this._batch.dispose(); } catch (e) {} this._batch = null; }
    if (this._joins) { this._joins.dispose(); this._joins = null; }
    if (this._roads) { this._roads.dispose(); this._roads = null; }
  }
  // ------------------------------------------------------------------ registered systems
  registerSystem(sys, o = {}) {
    if (!sys || typeof sys.update !== 'function') { console.warn('[World] registerSystem: sys.update(dt) required'); return () => {}; }
    const phase = PHASES.includes(o.phase) ? o.phase : 'world';
    for (const ph of PHASES) if (this._sys[ph].some((r) => r.sys === sys)) return () => this.unregisterSystem(sys);
    const rec = { sys, name: o.name || sys.name || 'system', pausable: !!o.pausable, builtin: !!o.builtin, errd: false };
    this._sys[phase] = this._sys[phase].concat(rec); // copy-on-write: safe to (un)register while ticking
    this.rewind?.started(sys);
    return () => this.unregisterSystem(sys);
  }
  unregisterSystem(sys) {
    for (const ph of PHASES) { const a = this._sys[ph]; if (a.some((r) => r.sys === sys)) this._sys[ph] = a.filter((r) => r.sys !== sys); }
  }
  _disposeSystems() {
    this.borrow?.dispose();this.ctx.firstPerson?.dispose();this.ctx.firstPerson=null;
    this.gravity?.dispose();this.gravity=null;
    const all = [].concat(this._sys.pre, this._sys.world, this._sys.post);
    this._sys = { pre: [], world: [], post: [] };
    for (const r of all) if (r.builtin) { try { r.sys.dispose?.(); } catch (e) { console.error('[World] dispose ' + r.name, e); } }
    // P5: core systems (equipment / spells / objectives / combat) too: held-gear meshes left on the player model and objective
    // event listeners piled up across restarts
    const core = this._systems || []; this._systems = [];
    for (const s of core) { try { s?.dispose?.(); } catch (e) { console.error('[World] dispose core system', e); } }
  }
  _tickSystems(phase, h) {
    const a = this._sys[phase]; if (!a.length) return;
    const paused = this.ctx.paused;
    for (let i = 0; i < a.length; i++) {
      const r = a[i]; if (paused && r.pausable) continue;
      try { r.sys.update(this.pace < 1 && WORLD_PACED.has(r.name) ? h * this.pace : h); } catch (err) { if (!r.errd) { r.errd = true; console.error('[system ' + r.name + ']', err); } }
    }
  }
  _frameSystems(dt) {
    for (const ph of PHASES) { const a = this._sys[ph]; for (let i = 0; i < a.length; i++) { const r = a[i]; if (typeof r.sys.frameUpdate !== 'function') continue; try { r.sys.frameUpdate(dt); } catch (err) { if (!r.ferrd) { r.ferrd = true; console.error('[system ' + r.name + ' frame]', err); } } } }
  }

  // ------------------------------------------------------------------ ctx
  _buildCtx() {
    const deps = this.deps, col = this.col, self = this;
    const world = {
      collision: col,
      get killY() { return self.killY; },
      moveBody: (b, dt) => col.moveBody(b, dt),
      groundAt: (x, z, yFrom = Infinity, maxDrop = Infinity, opts) => col.groundAt(x, z, yFrom, maxDrop, opts),
      raycast: (o, dir, max = 100, mask = MASK.SOLID, opts) => col.raycast(o, dir, max, mask, opts),
      overlapCylinder: (pos, r, h, mask = MASK.ALL, opts) => col.overlapCylinder(pos, r, h, mask, opts),
      // V1-04 query shortcuts (CONTRACTS3.md section 11)
      sweepSphere: (from, dir, max, r, mask = MASK.SOLID, opts) => col.sweepSphere(from, dir, max, r, mask, opts),
      sweepBody: (b, dx, dz, d, opts) => col.sweepBody(b, dx, dz, d, opts),
      canStand: (pos, r, h, opts) => col.canStand(pos, r, h, opts),
      overlapSphere: (pos, r, mask = MASK.ALL, opts) => col.overlapSphere(pos, r, mask, opts),
      volumesAt: (pos, flag, opts) => col.volumesAt(pos, flag, opts),
      volumesNamed: (flag, name, opts) => col.volumesNamed(flag, name, opts),
      entitiesInRadius: (pos, r, filter) => this.entitiesInRadius(pos, r, filter),
      rideCatches: (p) => !!this.rides?.catches(p), // a ride is about to bounce him: he does not land on it (bouncy.js)
      rideNear: () => this.rides?.near || null, // the ride the hero stands against (bouncy.js)
      waterAt: (pos, above) => col.waterAt(pos, above),
      addCollider: (desc, owner = null) => col.add(desc, owner),
      removeCollider: (h) => col.remove(h),
      _refreshOwner: (e) => { if(e?._static){this._partition=null;this._egDirty=true;} if (e?.colliders) for (const c of e.colliders) col.refresh(c); },
    };
    const ctx = {
      scene: deps.scene, root: this.root, time: 0, heroTime: 0, level: this.level, settings: this.level.settings,
      kit: deps.kit, registry: deps.registry, player: null, input: null, world,
      spawn: (type, opts) => this.spawn(type, opts),
      despawn: (e) => this.despawn(e),
      events: this.events,
      signals: this.signals,
      audio: { play: (name, opts) => { try { deps.sfx?.play?.(name, opts || {}); } catch (e) {} }, engine: (on, opts) => { try { deps.sfx?.engine?.(on, opts); } catch (e) {} }, fetchFor: (name) => { try { deps.sfx?.fetchFor?.(name); } catch (e) {} } },
      particles: { burst: (kind, pos, opts) => { try { if (pos) deps.particles?.burst?.(kind, pos.isVector3 ? pos : new THREE.Vector3(...toArr3(pos)), opts || {}); } catch (e) {} } },
      game: this.game,
      camera: null,
      getEntity: (id) => this.byId.get(id) || null,
      hitstop: (t, long) => this._requestHitstop(t, long),
      get entities() { return self.entities; },
      get projectiles() { return self._projList; },
      worldRef: this,
      registerSystem: (sys, o) => this.registerSystem(sys, o),
      hitHooks: [],
      targetProvider: null,
      // v3 (CONTRACTS3.md section 2): filled in _buildSystems / constructor
      tick: 0, rng: createRng(this._seed()), motion: null, rules: null, water: null, save: null,
      setActive: (e, on, o) => this.setEntityActive(e, on, o),
    };
    Object.defineProperty(ctx, 'paused', { get: () => self._pauseFlag || self._dlgOpen, set: (v) => { self._pauseFlag = !!v; }, configurable: true, enumerable: true });
    return ctx;
  }
  // PLAN2 cross-cutting systems (safe baselines; S1/S2 replace internals in their own files) + W4 registered systems
  _buildSystems() {
    const ctx = this.ctx, self = this;
    const safe = (name, fn, fallback) => { try { return fn(); } catch (e) { console.error('[World] ' + name, e); return fallback; } };
    this._disposeSystems(); // previous run's systems (restart)
    this.rewind.reset(); this.rewind.add({ name: 'random', get: () => [ctx.rng, ctx.rng?.state?.()], set: ([r, a]) => { r?.setState?.(a); } });
    ctx.lives = createLives(ctx, this); this.registerSystem(ctx.lives, { phase: 'post', name: 'lives', pausable: false, builtin: true }); // what dying costs (play/lives.js); before the kits, which ask it
    ctx.hitHooks = []; ctx.targetProvider = null;
    ctx.effects = createEffects(ctx); // what clothes, rules, abilities and modifiers change about Lad
    this.rewind.add({ name: 'effects', get: () => ctx.effects.image(), set: (img) => ctx.effects.restore(img) });
    ctx.displays = createDisplays(ctx); // Systems & displays: a restart forgets what rules showed or hid
    this.rewind.add({ name: 'displays', get: () => new Map(ctx.displays.ruled), set: (m) => { ctx.displays.ruled.clear(); for (const [k, v] of m) ctx.displays.ruled.set(k, v); ctx.displays.version++; } });
    ctx.combat = safe('combat', () => createCombat(ctx), { meleeArc: () => [], fire: () => null, explode() {}, aimRay: () => null });
    ctx.equipment = safe('equipment', () => createEquipment(ctx), { list: [], back: null, active: null, give: () => false, remove() {}, has: () => false, cycle() {}, ammo: () => 0, addAmmo() {} });
    ctx.spells = safe('spells', () => createSpells(ctx), { deck: [], selected: 0, mana: 0, maxMana: 100, add: () => false, remove() {}, select() {}, cast: () => false, canCast: () => false });
    ctx.objectives = safe('objectives', () => createObjectives(ctx), { list: [], report: () => false, progress: () => 0, done: () => false, allDone: false, onChange: () => () => {} });
    ctx.collection = safe('collection', () => collection(), { tokens: () => 0, addTokens: () => 0, tierOf: () => 0, isUnlocked: () => true, unlockAll: true });
    // aim state: S1/S3 set active/yaw while aiming; ray() is the shared aim ray
    ctx.aim = { active: false, yaw: 0, ray: () => ctx.combat?.aimRay?.() ?? null };
    try { getAim(ctx); } catch (e) { /* aim service builds lazily on first use */ }
    // W3-11 music director (src/audio/director.js): builds ctx.beat + ctx.music BEFORE the kits install, so kits (challenge
    // conductors, beat blocks) share its Beat Clock instead of making their own; picks the track from the level's part prefixes
    const music = this.deps.sfx?.attachWorld ? safe('music', () => this.deps.sfx.attachWorld(ctx), null) : null;
    ctx.kits = {}; try { installKits(ctx, this, this.level); } catch (e) { console.error('[kits]', e); } // Wave 3 kits (CONTRACTS3 17)
    { const his = safe('heroHits', () => createHeroHits(ctx), null); if (his) this.registerSystem(his, { phase: 'post', name: 'heroHits', builtin: true }); } ctx.growth = safe('growth', () => createGrowth(ctx), null); if (ctx.growth) this.registerSystem(ctx.growth, { phase: 'post', name: 'growth', builtin: true }); ctx.loot = safe('loot', () => createLoot(ctx), null); ctx.bag = safe('bag', () => createBag(ctx), null); if (ctx.bag) this.registerSystem(ctx.bag, { phase: 'post', name: 'bag', builtin: true }); ctx.quests = safe('quests', () => createQuests(ctx), null); if (ctx.quests) this.registerSystem(ctx.quests, { phase: 'post', name: 'quests', builtin: true }); ctx.helpers = safe('helpers', () => createHelpers(ctx), null); if (ctx.helpers) this.registerSystem(ctx.helpers, { phase: 'post', name: 'helpers', builtin: true }); ctx.crew = safe('crew', () => createCrew(ctx), null); if (ctx.crew) this.registerSystem(ctx.crew, { phase: 'post', name: 'crew', builtin: true }); ctx.map = safe('map', () => createMap(ctx), null); if (ctx.map) this.registerSystem(ctx.map, { phase: 'post', name: 'map', builtin: true }); ctx.journal = safe('journal', () => createJournal(ctx), null); if (ctx.journal) this.registerSystem(ctx.journal, { phase: 'post', name: 'journal', builtin: true }); // XP, levels, stats and skills, before anything that asks for his level
    if(ctx.kits?.view){
      ctx.firstPerson=new FirstPerson(this);
      if(ctx.kits.view.cfg.injury)this.game.recovery=ctx.kits.view.cfg.recovery;
    }
    const g = +this.level.settings?.gravity;
    this.gravityScale = Number.isFinite(g) && g > 0 ? Math.min(1.5, Math.max(0.2, g)) : 1;
    Object.defineProperty(ctx, 'gravityScale', { get: () => self.gravityScale, configurable: true, enumerable: true });
    Object.defineProperty(ctx, 'timeScale', { get: () => self.timeScale, set: (v) => { self.timeScale = v; }, configurable: true, enumerable: true });
    this._systems = [ctx.equipment, ctx.spells, ctx.objectives, ctx.combat];
    const d = this.deps;
    const reg = (key, name, make, phase, pausable = false) => {
      const sys = safe(name, make, null); ctx[key] = sys;
      if (sys) this.registerSystem(sys, { phase, name, pausable, builtin: true });
      return sys;
    };
    // v3 slots (stubs until the Wave 1 Motion / Rules / Water streams fill them; same API)
    reg('motion', 'motion', () => createMotion(ctx), 'pre');
    // pre: cutscenes + level mutators (always available, not only when a logic part exists)
    reg('director', 'director', () => director(ctx), 'pre');
    reg('mutators', 'mutators', () => mutators(ctx), 'pre');
    // world: clock / weather / tide (after entities, before the player: wind / tide affect this substep's move)
    reg('clock', 'clock', () => createClock(ctx, d), 'world');
    reg('weather', 'weather', () => createWeather(ctx, d), 'world');
    reg('sky', 'sky', () => createSky(ctx, d), 'world'); // day count, sleeping, countdown, changing weather
    reg('tide', 'tide', () => createTide(ctx, d), 'world');
    reg('water', 'water', () => createWater(ctx), 'world');
    // post: creature systems (after the player and combat; same order as Wave 3: elements, teams, stealth, pals)
    reg('elements', 'elements', () => createElements(ctx), 'post', true);
    reg('teams', 'teams', () => createTeams(ctx), 'post', true);
    reg('stealth', 'stealth', () => createStealth(ctx), 'post', true);
    reg('pals', 'pals', () => createPals(ctx), 'post', true);
    reg('hazards', 'hazards', () => createHazards(ctx), 'post', true); // kart hazard pieces act on walkers / class vehicles / enemies too
    reg('rules', 'rules', () => createRules(ctx), 'post', true);
    reg('inside', 'inside', () => createInside(ctx), 'post', true); // pieces that hold other pieces (after the rules, which it asks about groups)
    reg('musicDirector', 'music', () => music, 'pre'); // Beat Clock first in each substep; adaptive layers in frameUpdate
    // V1-11: soft blob shadows + actor shadow-casting policy (render side only)
    if (this.deps.scene) reg('blobShadows', 'blobShadows', () => createBlobShadows(ctx), 'post');
    // W5: boss HP bar model (ctx.bossBar; HUD listens to ctx.events 'bossbar', see play/bossBar.js)
    ctx.bossBar = safe('bossBar', () => createBossBar(ctx), null);
    if (ctx.bossBar) this.registerSystem(ctx.bossBar._system, { phase: 'post', name: 'bossBar', builtin: true });
    try { ensureGarage(ctx); } catch (e) { console.warn('[World] garage', e); } // saved vehicle setups apply in every level
  }
  // Death Zones (deathZones.js): the height below which things have fallen out of the level
  get deathZones() { return this._zones ??= new DeathZones(this); }
  get killY() { return this.deathZones.floor; }

  _computeSpawn() {
    const start = this.level.parts.find((p) => p && p.type === 'start');
    if (start) {
      const pos = new THREE.Vector3(...toArr3(start.pos)); pos.y += 0.05;
      this.spawnPoint = { pos, yaw: partYaw(start) };
    } else this.spawnPoint = { pos: new THREE.Vector3(0, 2, 0), yaw: 0 };
  }

  // ------------------------------------------------------------------ entities
  _buildEntities() {
    this._built = false;
    for (const part of this.level.parts) {
      if (!part || typeof part.type !== 'string') continue;
      // A flat placement (common in painted terrain) needs no recursive
      // structured clone. Keep nested rule, motion and tag data isolated.
      let copy;
      if (plainPlacement(part)) copy={...part,pos:part.pos.slice(),scale:part.scale.slice(),props:{...part.props}};
      else try { copy = structuredClone(part); } catch (e) { copy = { ...part }; }
      const e = this._create(copy, true);
      if (e) this._register(e);
    }
  }
  // create an entity for a part; static wrapper when the def has no create()
  _create(part, fromLevel) {
    const reg = this.deps.registry; const def = reg?.getDef?.(part.type);
    if (!def) { if (fromLevel) console.warn('[World] unknown part type', part.type); return null; }
    if (this.level.settings?.species && def.category === 'enemies') part = asSpecies(part, this.level.settings.species); // its kind and colour say how strong it is and what it holds
    let e;
    // the piece of a system that is off is scenery: its model and its solid shape, nothing else
    if (typeof def.create === 'function' && !sceneryType(part.type, this.level.settings, part.props)) {
      try { e = def.create(part, this.ctx); } catch (err) { console.error('[create ' + part.type + ']', err); e = undefined; }
      if (e === null) return null; // def chose not to exist in play mode
      if (e && !(e.pos && e.object3D)) { console.warn('[World] create() did not return an Entity for', part.type); e = undefined; }
    }
    if (!e) {
      try { e = new Entity(part, this.ctx); } catch (err) { console.error('[static ' + part.type + ']', err); return null; }
      e._static = !shakes(def, part.props); // systems/inside.js
      if (def.foliage) attachFoliage(e, def); // leaves to brush through (play/foliage.js)
    }
    setMakerClock(e,def,part.props);
    toughen(e,this.ctx);
    return e;
  }
  _register(e) {
    if (e._registered) return; e._registered = true; this._egDirty = true;
    if (!e.ctx) e.ctx = this.ctx;
    if (!Array.isArray(e.colliders)) e.colliders = [];
    if (!e._collidersRegistered && Array.isArray(e.colliderDescs)) { for (const d of e.colliderDescs) this.col.add(d, e); e._collidersRegistered = true; }
    if (!e.scale) e.scale = new THREE.Vector3(1, 1, 1);
    if (!e.visScale) e.visScale = new THREE.Vector3(1, 1, 1);
    if (!Number.isFinite(e.yaw)) e.yaw = 0;
    for (const c of e.colliders) { this.col.refresh(c); c.vel.set(0, 0, 0); c.angVel = 0; }
    e._lp = e.pos.clone(); e._ly = e.yaw; e._ls = e.scale.clone();
    if (e.object3D && !e.object3D.parent) this.root.add(e.object3D);
    registerGuides(this,e);
    this._place(e);
    if (e._static && e.object3D) { e.object3D.updateMatrix(); e.object3D.matrixAutoUpdate = false; }
    if (e.object3D?.userData?.signRead) { try { attachSignReader(e, this.ctx); } catch (err) { console.error('[sign reader]', err); } } // fx_signs
    if (e.fixtures || e.def?.seat || e.def?.bed || e.def?.books) { try { attachFixtures(e, this.ctx); } catch (err) { console.error('[fixtures]', err); } }
    if (e.isActor && e !== this.player) installHitDispatch(e); // non-Actor isActor entities / class-field onHit overrides
    if (typeof e.setActive !== 'function') e.setActive = (on, o) => this.setEntityActive(e, on, o);
    // Spawning a projectile leaves stationary terrain and its spatial index intact.
    if (this._partition === this.entities && this._partitionN === this.entities.length && (!e._static || e.isActor)) {
      e._ei = this._orderNext++;
      this._live.push(e);
      if(e.isActor || e.isEnemy)this._combatCandidates.push(e);
      this._partitionN++;
    }
    const look=e.part?.props?.$look;
    if(look && e.object3D){
      if(Object.keys(look).some(k=>k!=='palette')||!paletteBuiltIn(look.palette,e.def))e.noBatch=true; // a palette built into the model: such blocks batch like any other
      e._setAppearance=dress(e.object3D,look,true,e.def,e.part);
      if(look.channel)e._setAppearance(this.signals.get(look.channel));
    }
    setupPassage(this,e);
    this.entities.push(e);
    if (e.id) this.byId.set(e.id, e);
    if (this._built) this._v3Entity(e);
    if (e.part?.props?.$inside || e.part?.props?.$loot) this.ctx.inside?.add(e);
    this.events.emit('entitySpawned', e);
  }
  _place(e) {
    const o = e.object3D; if (!o) return;
    o.position.copy(e.pos);
    // Three.js converts Euler angles to a quaternion even on a repeated write.
    if(e.towerBasis){o.rotation.set(0,e.yaw,0);o.quaternion.premultiply(e.towerBasis)}
    else if(e.arenaMark)o.quaternion.fromArray(e._colTilt);
    else if(e.carriedBy ? e.carriedBy.gravityFrame : e.gravityFrame){
      const frame = e.carriedBy ? e.carriedBy.gravityFrame : e.gravityFrame;
      o.rotation.set(0,e.yaw,0);o.quaternion.premultiply(frame.q);e._oriented=true;
    }else if(e._oriented){o.rotation.set(0,e.yaw,0);e._oriented=false}
    else if(o.rotation.y !== e.yaw)o.rotation.y = e.yaw;
    const s = e.scale, v = e.visScale;
    o.scale.set(s.x * v.x, s.y * v.y, s.z * v.z);
    if(e._borrowed&&this.borrow?.host===e)this.borrow.pose(e,o);
  }
  spawn(type, opts = {}) {
    if (this._disposed) return null;
    const def = this.deps.registry?.getDef?.(type);
    if (!def) { console.warn('[World] spawn: unknown type', type); return null; }
    const props = {};
    if (def.props) for (const k in def.props) if (def.props[k] && def.props[k].default !== undefined) props[k] = structuredClone(def.props[k].default);
    Object.assign(props, opts.props || {});
    let yawDeg = Number.isFinite(+opts.yaw) ? +opts.yaw : 0;
    if (Number.isFinite(opts.yawRad)) yawDeg = (opts.yawRad * 180) / Math.PI;
    const part = { id: opts.id ?? 'spawn' + ++this._spawnN, type, pos: toArr3(opts.pos), rot: opts.rot | 0, yaw: yawDeg, scale: toArr3(opts.scale, [1, 1, 1]), props, spawned: true };
    const e = this._create(part, false); if (!e) return null;
    e.spawned = true;
    if (opts.vel != null) {
      const v = new THREE.Vector3(...toArr3(opts.vel));
      if (e.body?.vel?.isVector3) e.body.vel.copy(v); else if (e.vel?.isVector3) e.vel.copy(v); else e.vel = v;
    }
    if (opts.owner) e.spawner = opts.owner;
    this.rewind?.stays.born(e);
    if (isProj(e)) { const pl = this._projList; pl.push(e); if (pl.length > MAX_PROJECTILES) { let k = 0; for (const x of pl) if (x.alive !== false) pl[k++] = x; pl.length = k; while (pl.length > MAX_PROJECTILES) this.despawn(pl.shift()); } }
    if (e.object3D && !e.object3D.parent) this.root.add(e.object3D);
    this._place(e);
    if (this._inSubstep) this._spawnQ.push(e); else this._register(e);
    return e;
  }
  despawn(e) {
    if (!e || e.alive === false) return;
    e.alive = false;
    for (const c of e.colliders || []) c.enabled = false;
    if (this._inSubstep) this._despawnQ.push(e); else { this._remove(e); this._prune([e]); }
  }
  _remove(e) {
    e.alive = false; this._joins?.touch(e); this._joins?.update(); this._roads?.touch(e);
    if (e._batched && this._batch) { try { this._batch.unbatch(e); } catch (err) {} }
    try { e.dispose?.(); } catch (err) { console.error('[dispose ' + e.part?.type + ']', err); }
    try { e._disposeFlash?.(); } catch (err) {}
    for (const c of [...(e.colliders || [])]) this.col.remove(c);
    const o = e.object3D;
    if (o) { o.parent?.remove(o); o.traverse?.((m) => { if ((m.isMesh || m.isLine || m.isPoints) && !m.geometry?.userData?.shared && !m.userData?.sharedGeo) m.geometry?.dispose?.(); }); }
    e._releasePassage?.();
    if (e.id && this.byId.get(e.id) === e) this.byId.delete(e.id);
    if (e._registered) this.events.emit('entityRemoved', e);
  }
  _flush() {
    if (this._spawnQ.length) { const q = this._spawnQ; this._spawnQ = []; for (const e of q) { this._register(e); if (e.alive === false) this._despawnQ.push(e); } }
    if (this._despawnQ.length) {
      const q = this._despawnQ; this._despawnQ = [];
      if (this._joins && q.length > 1) { for (const e of q) this._joins.touch(e); this._joins.update(); } // a wall that loses many blocks at once is redrawn once
      for (const e of q) this._remove(e);
      this._prune(q);
    }
  }
  _prune(removed) {
    const list = this.entities;
    const keep = this._partition === list && this._partitionN === list.length && !removed.some(e => e._static && !e.isActor);
    // Preserve the array identity change for systems which cache derived lists.
    // Ordinary shots and pickups never require rehashing the scenery.
    // Keep stable iteration order. A compact copy avoids Array.filter's
    // repeated backing-store growth on levels with tens of thousands of tiles.
    const survivors=new Array(list.length);let count=0;
    for(let i=0;i<list.length;i++)if(list[i].alive!==false)survivors[count++]=list[i];
    survivors.length=count;this.entities=survivors;
    if (keep) {
      this._live = this._live.filter(e => e.alive !== false);
      this._combatCandidates=this._combatCandidates.filter(e=>e.alive!==false);
      this._partition = this.entities;
      this._partitionN = this.entities.length;
    }
    this._egDirty = true;
  }
  _fanSignal(ch, on) {
    const list = this.entities.concat(this._spawnQ);
    for (const e of list) {
      if(e._setAppearance && e.part.props.$look.channel===ch)e._setAppearance(on);
      if (e.alive === false || typeof e.onSignal !== 'function') continue;
      try { e.onSignal(ch, on, this.ctx); } catch (err) { this._err(e, err); }
    }
    this.events.emit('signal', ch, on);
  }
  _err(e, err) { e._errs = (e._errs || 0) + 1; if (e._errs <= 3) console.error('[entity ' + (e.part?.type ?? '?') + ']', err); }

  // Broad phase: an 8 m spatial hash of entity positions, rebuilt lazily at most once per substep (and after spawns /
  // despawns). Queries widen by the largest body radius + EG_MARGIN (entities move a little inside a substep). Results come
  // back in entity-list order, exactly like the old linear scan.
  // Static parts occupy the same cells until the world changes. Keep
  // their index separate so only moving entities need rehashing each tick.
  _liveEntities() {
    const L=this.entities;
    if (this._partition===L && this._partitionN===L.length) return this._live;
    const live=[], fixed=new Map(), combat=[];
    let radius=0;
    for(let i=0;i<L.length;i++){
      const e=L[i]; e._ei=i;
      if(e.isActor||e.isEnemy)combat.push(e);
      if(!e._static || e.isActor) {live.push(e);continue;}
      if(!e.pos) continue;
      const k=ekey(Math.floor(e.pos.x/EG_CELL),Math.floor(e.pos.z/EG_CELL));
      let bucket=fixed.get(k);
      if(!bucket)fixed.set(k,bucket=[]);
      bucket.push(e);
      radius=Math.max(radius,e.body?.radius||0);
    }
    this._combatCandidates=combat;this._fixedGrid=fixed; this._fixedRadius=radius; this._egDirty=true;
    this._orderNext=L.length;this._partition=L;this._partitionN=L.length;this._live=live;
    return live;
  }
  _egBuild() {
    const g = this._eg, pool = this._egPool, L = this._liveEntities(); let mr = this._fixedRadius;
    // Cache cell membership, not entity positions. Distances are still tested
    // against live poses. Rebuild on a boundary crossing, spawn or removal.
    const keys=this._egKeys ||= [], members=this._egMembers ||= [];
    let changed=this._egLive!==L || keys.length!==L.length;
    for(let i=0;i<L.length;i++){
      const e=L[i],p=e.pos;
      const key=e.alive===false||!p?null:ekey(Math.floor(p.x/EG_CELL),Math.floor(p.z/EG_CELL));
      if(keys[i]!==key||members[i]!==e){changed=true;members[i]=e;keys[i]=key}
      if(key!==null)mr=Math.max(mr,e.body?.radius||0);
    }
    if(changed){
      this._egLive=L;keys.length=members.length=L.length;
      for(const arr of g.values())arr.length=0;
      if(g.size>8192){for(const arr of g.values())pool.push(arr);g.clear()}
      for(let i=0;i<L.length;i++){
        const key=keys[i];if(key===null)continue;
        let arr=g.get(key);if(!arr){arr=pool.pop()||[];g.set(key,arr)}
        arr.push(L[i]);
      }
    }
    this._egR = mr; this._egDirty = false; this._egList = this.entities;
  }
  // Skip the terrain grid for filters which can only target living actors.
  // _eirTest keeps the same capsule, visibility and distance semantics.
  _combatQuery(pos,r,filter) {
    this._liveEntities();
    const out=[];
    for(const e of this._combatCandidates)this._eirTest(e,pos,r,filter,out);
    return out;
  }
  entitiesInRadius(pos, r, filter) {
    const out = []; if (!pos) return out;
    const fn = typeof filter === 'function' ? filter : typeof filter === 'string' ? (e) => (filter === 'actor' ? e.isActor : e.part?.type === filter) : null;
    if (!(r >= 0)) r = 0;
    if(this.gravity?.inFrame){
      const worldPos=new THREE.Vector3().copy(pos).applyQuaternion(this.gravity.inFrame.q);
      // Keep the static index in world space while controller vectors are
      // local. Do not populate the regular moving grid with temporary poses.
      const live=this._liveEntities();
      const range=Math.ceil((r+this._fixedRadius)/EG_CELL)+1;
      if(!Number.isFinite(range)||range*range*4>this.entities.length){
        for(const e of this.entities)this._eirTest(e,this.gravity.localVectors.has(e.pos)?pos:worldPos,r,fn,out);
        return out;
      }
      for(const e of live)this._eirTest(e,this.gravity.localVectors.has(e.pos)?pos:worldPos,r,fn,out);
      const ix=Math.floor(worldPos.x/EG_CELL),iz=Math.floor(worldPos.z/EG_CELL);
      for(let x=ix-range;x<=ix+range;x++)for(let z=iz-range;z<=iz+range;z++){
        const bucket=this._fixedGrid.get(ekey(x,z));
        if(bucket)for(const e of bucket)this._eirTest(e,this.gravity.localVectors.has(e.pos)?pos:worldPos,r,fn,out);
      }
      if(out.length>1)out.sort(byEi);
      return out;
    }
    if (this.entities.length < 48 || r > 400 || (2 * r / EG_CELL + 2) ** 2 > this.entities.length) { for (const e of this.entities) this._eirTest(e, pos, r, fn, out); return out; }
    if (this._egDirty || this._egList !== this.entities) this._egBuild();
    const R = r + this._egR + EG_MARGIN, g = this._eg;
    const x0 = Math.floor((pos.x - R) / EG_CELL), x1 = Math.floor((pos.x + R) / EG_CELL), z0 = Math.floor((pos.z - R) / EG_CELL), z1 = Math.floor((pos.z + R) / EG_CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const key = ekey(ix, iz), fixed = this._fixedGrid.get(key);
      if(fixed) for (let q=0;q<fixed.length;q++) this._eirTest(fixed[q],pos,r,fn,out);
      const arr = g.get(key); if (!arr) continue;
      for (let q = 0; q < arr.length; q++) this._eirTest(arr[q], pos, r, fn, out);
    }
    if (out.length > 1) out.sort(byEi);
    return out;
  }
  _eirTest(e, pos, r, fn, out) {
    if (e.alive === false || e.inactive || !e.pos) return;
    const b = e.body;
    if(b&&(e.gravityFrame||this.gravity?.inFrame)){
      const axis=new THREE.Vector3(0,1,0);
      if(e.gravityFrame)axis.applyQuaternion(e.gravityFrame.q);
      if(this.gravity.inFrame&&this.gravity.localVectors.has(e.pos))axis.applyQuaternion(this.gravity.inFrame.inv);
      const delta=new THREE.Vector3().subVectors(pos,e.pos);
      delta.addScaledVector(axis,-Math.max(0,Math.min(b.height??1,delta.dot(axis))));
      if(delta.lengthSq()>(r+(b.radius??0))**2)return;
      if(fn){try{if(!fn(e))return}catch{return}}
      out.push(e);return;
    }
    const y0 = e.pos.y, y1 = y0 + (b ? b.height ?? 1 : e.height ?? 1);
    const dy = pos.y < y0 ? y0 - pos.y : pos.y > y1 ? pos.y - y1 : 0;
    const dx = pos.x - e.pos.x, dz = pos.z - e.pos.z;
    const rr = r + (b?.radius ?? 0);
    if (dx * dx + dz * dz + dy * dy > rr * rr) return;
    if (fn) { let ok = false; try { ok = fn(e); } catch (err) {} if (!ok) return; }
    out.push(e);
  }

  // ------------------------------------------------------------------ simulation
  update(dt) {
    if (this._disposed) return;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    this._update(dt);
    try { this._joins?.update(); } catch (e) { console.error('[terrain joins]', e); this._joins = null; }
    try { this._roads?.update(); } catch (e) { console.error('[roads]', e); this._roads = null; }
    if (t0) { const ms = performance.now() - t0, pf = this._perf; pf.n++; pf.ms += (ms - pf.ms) * (pf.n < 30 ? 1 / pf.n : 0.05); pf.max = Math.max(pf.max * 0.995, ms); }
  }
  _update(dt) {
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, MAX_DT);
    try {
      this.input.poll(dt);
      this._pollFailed = false;
    } catch (e) {
      // A failed device read cannot authorize repeating the previous
      // movement or action for another frame. Permit a fresh press as
      // soon as polling recovers. Report once for each run of failures.
      if (!this._pollFailed) console.error('[input] poll failed', e);
      this._pollFailed = true;
      const inp = this.input;
      if (inp.resetForSpawn) inp.resetForSpawn('input error');
      else {
        inp.clearEdges?.();
        if (inp.move) inp.move.x = inp.move.z = 0;
        if (inp.moveTap) inp.moveTap.x = inp.moveTap.z = 0;
      }
    }
    // Physics consumes edges on its first substep. Keep the camera's edges
    // for the single render update, even on frames with zero or many steps.
    const controls = this.input;
    let cameraInput = controls;
    if (controls.recentre?.pressed || controls.zoomStep || controls.zoomIn?.pressed ||
        controls.zoomOut?.pressed || (controls.jump?.pressed && this.camera.rig?.volumes?.glanceId)) {
      cameraInput = Object.create(controls);
      for (const k of ['recentre','zoomIn','zoomOut','jump']) {
        if (controls[k]) cameraInput[k] = { ...controls[k] };
      }
      cameraInput.zoomStep = controls.zoomStep;
    }
    // The trigger and the camera use the same frame's look input.
    this.ctx.firstPerson?.sample(dt,cameraInput);
    if (this.fixedStep) { // replay / determinism: exact SUB_DT substeps from an accumulator (at most 5 per frame)
      this._acc = Math.min(this._acc + dt, SUB_DT * 5); let first = true;
      while (this._acc >= SUB_DT - 1e-9) { this._acc -= SUB_DT; this._substep(SUB_DT, first); first = false; }
      if (first) { try { this.input.clearEdges(); } catch (e) {} } // no substep ran this frame: still clear the edges once
    } else {
      const n = Math.max(1, Math.ceil(dt / SUB_DT - 1e-6)), h = dt / n;
      if (dt > 0) for (let i = 0; i < n; i++) this._substep(h, i === 0);
    }
    // per render frame
    const p = this.player;
    if (p?.loadout?.carry?.item) p.loadout.carry.place(p.gravityFrame);
    for (const e of this._liveEntities()) if (!e._static && e.alive !== false) this._place(e);
    this.rides.frame(dt);
    if (p) { try { if(this.gravity)this.gravity.drawPlayer(dt);else p.frameUpdate(dt); } catch (e) { console.error(e); } }
    if(p?._laneOffset){
      // A return interpolation belongs to the whole group, never to collision.
      p.loadout?.carry?.item?.object3D?.position.add(p._laneOffset);
      p.mounted?.object3D?.position.add(p._laneOffset);
      // PlayerModel keeps its last pose on a paused frame. Other actors
      // have just been placed afresh even if no simulation time elapsed.
      if (dt>0) {
        p.model.root.position.add(p._laneOffset);
        if(p.model.shadow?.visible)p.model.shadow.position.add(p._laneOffset);
      }
    }
    // The hero is in his final pose: what he carries sits in his mittens.
    p?.loadout?.carry?.present?.(dt);
    updatePassages(this,p,dt);
    const eyes=this.ctx.firstPerson?.prepare(dt,cameraInput);
    if (eyes) this.camera.rig?.resetStats?.();
    else try { if(p?.gravityFrame&&(!this.ctx.kits?.view?.kind||this.ctx.kits.view.kind==='free'))this.gravity.run(p,()=>this.camera.update(dt,cameraInput));else this.camera.update(dt, cameraInput); } catch (e) { console.error(e); }
    this._frameSystems(dt); // e.g. the director drives / blends the camera after ThirdPersonCamera
    if(!eyes)this.gravity?.camera(dt);
    this.ctx.kits?.view?.afterCamera?.();
    try { this.ctx.water?.afterCamera?.(dt); } catch (e) { console.error(e); } // whether the camera is under water, and the view from there
    this._joins?.reveal(this.deps.camera);
    // These meshes are siblings of the player, so sample them only after
    // the final scene-space pose, view correction and camera are known.
    if (dt>0) p?.model?.finishTrails?.(p,!!eyes);
    try { if (p?.pos) this.deps.sfx?.setListener?.(p.pos); } catch (e) {}
    this._deathFlow(dt);
    if (this._retryAsked) { this._retryAsked = false; if (!this.player?.dead) this._respawnPlayer(true); }
    this.rewind.frame(); // records a checkpoint reached this frame
  }
  // How fast the world should run now: as slow as the slowest powerup asks, but never while something else has hold of him
  // (a ride, a cannon, a pipe, a possessed creature), he is dead, or the level is telling its story.
  _wantPace() {
    const p = this.player, ctx = this.ctx; let k = 1;
    if (!p?.powerups?.length || p.dead || p.mounted || p.held || this.game.finished || ctx.cutscene || this.pipes?.ride || this.borrow?.host) return 1;
    for (const got of p.powerups) k = Math.min(k, POWERUPS[got.id]?.pace?.(got) ?? 1);
    return k;
  }
  // what goes at the hero's own speed in a slow world: his shots, what he carries, and what he has just picked up
  _ownTime(e) { return e.collected === true || (e.carriedBy != null && e.carriedBy === this.player) || isProj(e) && (e.fromPlayer === true || e.owner != null && (e.owner === this.player || e.owner === 'player')); }
  _substep(h, first) {
    const ctx = this.ctx;
    this._inSubstep = true;
    this.game.recover(h); this.ctx.effects.tick(h);
    { const want = this._wantPace(); this.pace += (want - this.pace) * (1 - Math.exp(-h / 0.12)); if (Math.abs(want - this.pace) < 0.004) this.pace = want; }
    ctx.time += h * this.pace; ctx.heroTime += h; ctx.tick++;
    if (!this.game.finished) this.game.time += h;
    if (this._lavaCd > 0) this._lavaCd -= h;
    this._egDirty = true;
    // Grip controls have priority over nearby actors, levers, pickups and gear.
    // Keep the press on a player-only view. Everyone else sees the consumed edge.
    let playerInput = this.input;
    const grip = this.player?.isClimbing ? this.player.climb : this.player?.state === 'ledge' && this.player.ledge;
    if (grip && !ctx.paused) {
      const dropGrip = consumeDive(this.input); consumePress(this.input, 'action');
      const turnNet = grip.kind === 'net' && consumePress(this.input, 'attack');
      if (dropGrip || turnNet) playerInput = Object.assign(Object.create(this.input), { dropGrip, turnNet });
    }
    // 1. entities (movers set poses, actors think + move); timeScale slows entities only (not the player)
    const list = this._liveEntities();
    const ts = Number.isFinite(this.timeScale) && this.timeScale >= 0 ? this.timeScale : 1, pace = this.pace, eh = h * ts * pace;
    const stop = this._hitstop > 0; if (stop) this._hitstop -= h;
    if ((this._actT -= h) <= 0) { this._actT = 0.2; this._classify(); }
    this._tickSystems('pre', h);
    this.gravity?.tick(h);
    const sub = ++this._subN, paused = ctx.paused;
    // Hitstop freezes motion, but the input edges are still cleared below.
    // Give possession a chance to consume a tap during those frames.
    if(this.borrow&&!paused)this.borrow.step(stop?0:h,stop);
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if(e._borrowed){
        if(!paused&&!stop){
          if(this.gravity){this.gravity.select(e);this.gravity.run(e,()=>this.borrow.move(h))}
          else this.borrow.move(h);
        }
        continue;
      }
      if (e._static || e.alive === false || e.inactive || typeof e.update !== 'function') continue;
      if (paused && pausableEnt(e)) continue; // dialogue / shop open: enemies, pals and shots hold still
      const own = pace < 1 && this._ownTime(e);
      let dt = own ? h * ts : eh; if (e.timeScale != null && Number.isFinite(e.timeScale)) dt *= Math.max(0, e.timeScale);
      if (pace < 1 && !own && e.invuln > 0) e.invuln = Math.max(0, e.invuln - (h * ts - dt)); // safe for as long as HE thinks: his next punch lands
      const clock=e.makerClock;
      if(clock){
        if(clock.range2){
          const a=this.player?.pos,b=e.pos;
          if(!a||!b||a.distanceToSquared(b)>clock.range2)continue;
          clock.range2=0;
        }
        if(clock.delay>0){clock.delay-=dt;if(clock.delay>=0)continue;dt=-clock.delay}
        dt*=clock.rate;
      }
      const act = e._act | 0;
      if (act) {
        if (act === 2) continue; // frozen & hidden
        e._actDt = (e._actDt || 0) + dt; // slow: think every 4th substep with the accumulated dt (capped for stability)
        if ((sub + (e._actPh | 0)) % ACT_SLOW_EVERY) continue;
        dt = Math.min(e._actDt, e.isActor ? 1 / 30 : 0.06); e._actDt = 0;
      }
      if (stop && e.isActor && !isProj(e)) continue;
      try {
        if(e._borrowReturn)resumeRoute(e);
        if(this.gravity)this.gravity.update(e,dt,ctx);else e.update(dt, ctx);
        if(e._borrowReturn)blendRoute(e,dt,ctx);
      } catch (err) { this._err(e, err); }
    }
    // 2. collider velocities from pose deltas; light actor-vs-actor separation (enemies don't stack up)
    this._syncColliders(h);
    this._separateActors(h);
    this.borrow?.follow();
    this._tickSystems('world', h);
    if(this.pipes&&!paused)this.pipes.step(h);
    // A pedestal can be the only interactable. The hub deduplicates by ctx.time
    // when a nearby NPC or shop already processed this substep.
    if (ctx._npcHub&&!this.pipes?.ride&&!this.borrow?.host) {
      try { ctx._npcHub.tick(h); } catch (err) { console.error('[interactions]', err); }
    }
    // 3. player (carry, then move)
    this._pBody = null; this._pContacts.length = 0; this._pOverlaps.clear();
    const p = this.player;
    // Grips and ledges own the pose and usually bypass moveBody, including
    // the substep that lets go or lands on the deck.
    const heldSurface = p?.onHandhold;
    if(first && p && ctx.sampleMove)ctx.sampleMove(p,this.input);
    if (p) {
      try { this.rides.open(p, h, playerInput); if(p.gravityFrame)this.gravity.run(p,()=>p.fixedUpdate(h,playerInput));else p.fixedUpdate(h, playerInput); } catch (err) { if (!this._pErr) { this._pErr = true; console.error('[player]', err); } }
      finally { this.rides.close(p); } // karts, mounts and craft are solid for the hero's own step only (bouncy.js)
    }
    for (const sys of this._systems) { if((this.pipes?.ride||this.borrow?.host)&&(sys===ctx.equipment||sys===ctx.spells))continue; if (typeof sys?.update === 'function') { try { if(p?.gravityFrame&&(sys===ctx.spells||sys===ctx.equipment))this.gravity.run(p,()=>sys.update(h,ctx),true);else sys.update(h, ctx); } catch (err) { if (!sys._errd) { sys._errd = true; console.error('[system]', err); } } } }
    this._tickSystems('post', h);
    if (first) { try { this.input.clearEdges(); } catch (e) {} }
    // 4. Contacts, sensors, hazards and actors. No duplicate touches on a
    // substep where the solver already collected the overlaps.
    if (p && !this._pBody && (p.mounted || p.held || heldSurface || p.onHandhold) && !p.dead && p.pos) {
      const body=this.borrow?.host?.body||p;
      this._ovOpts.ignore = p.mounted || this.borrow?.host || null;
      const f = p.gravityFrame, col = f?.space.col || this.col;
      const at = f ? _v.copy(p.pos).applyQuaternion(f.inv) : p.pos;
      const list2 = col.overlapCylinder(at, body.radius ?? 0.4, body.height ?? 1.6, MASK.SENSOR | MASK.WATER | MASK.HAZARD, this._ovOpts);
      for (const c of list2) if (!c.solid) this._pOverlaps.add(c);
      // Mounted movement skips the player's body. A low hazard can catch
      // the kart without touching its seated rider. Union by collider so
      // tall flames still count once. Ordinary sensors stay rider-only.
      const kart = kartOf(p);
      if (kart) {
        const sole = f ? _v.copy(kart.pos).applyQuaternion(f.inv) : kart.pos;
        const b = kart.body;
        const hazards = col.overlapCylinder(sole, b.radius, b.height, MASK.HAZARD, this._ovOpts);
        for (const c of hazards) if (!c.solid && c.flags.hazard) this._pOverlaps.add(c);
      }
      if(this.borrow?.host&&!stop&&!paused)for(const k of body.contacts||[])this._pContacts.push(k);
      this._pBody = this._pOverlaps.size||this._pContacts.length ? body : null;
    }
    if (p) this._routePlayer(p);
    // 5. death zones
    const zones = this.deathZones, ky = zones.floor;
    if (p?.pos) { try { zones.step(p, h); } catch (e) { console.error(e); } }
    for (const e of list) if (e.isActor && e.alive !== false && e.pos && (e.pos.y < ky - 5 || zones.walls.length && !e.isBoss && !e.def?.boss && p?.mounted !== e && zones.wallPast(e.pos, 5))) { if (!this._returnMount(e, p)) this.despawn(e); }
    this._inSubstep = false;
    // 6. deferred spawns / despawns
    this._flush();
  }
  // P5: a level-placed mount / vehicle that fell out of the world goes back to where the level put it instead of vanishing
  // for good (levels that need a ride, e.g. a boat or kart, stayed beatable). Spawned ones and the one being ridden despawn.
  _returnMount(e, p) {
    if (!e.mountable || e.spawned || e.part?.spawned || (p && p.mounted === e) || !Array.isArray(e.part?.pos)) return false;
    if ((e._mountReturns = (e._mountReturns | 0) + 1) > 20) return false; // something keeps throwing it out: give up
    const q = e.part.pos;
    try {
      e.pos.set(+q[0] || 0, (+q[1] || 0) + 0.2, +q[2] || 0); e.yaw = partYaw(e.part);
      if (e.body?.vel) e.body.vel.set(0, 0, 0); if (e.vel?.isVector3 && e.vel !== e.body?.vel) e.vel.set(0, 0, 0);
      if ('speed' in e) e.speed = 0;
      if (e.home?.isVector3) e.home.copy(e.pos);
      this.ctx.world._refreshOwner(e);
      this.ctx.particles.burst('poof', e.pos.clone().setY(e.pos.y + 0.8), { count: 14 });
    } catch (err) { return false; }
    return true;
  }
  // Collider velocity = owner pivot motion (pos/yaw/scale deltas) + local desc.offset motion (parts that slide one collider
  // inside their footprint, e.g. dune mechs, by mutating desc.offset): the offset delta is rotated / scaled to world space
  // so riders on that collider get carried. Offset jumps > 5 m count as teleports (no velocity).
  _syncColliders(h) {
    // dense records (monomorphic reads of the pose vectors); rebuilt when the entity list changes
    if (this._dynSrc !== this.entities || this._dynN !== this.entities.length) {
      const D = this._dyn || (this._dyn = []); D.length = 0;
      for(const e of this._liveEntities())if(!e._static&&Array.isArray(e.colliders)&&e.pos&&e._lp){
        // A projectile spawn used to allocate one record per dynamic object.
        let record=e._motionRecord;
        if(!record||record.pos!==e.pos||record.cs!==e.colliders||record.scale!==e.scale||record.lp!==e._lp||record.ls!==e._ls){
          record=e._motionRecord={e,pos:e.pos,scale:e.scale,lp:e._lp,ls:e._ls,cs:e.colliders};
        }
        D.push(record);
      }
      this._dynSrc = this.entities; this._dynN = this.entities.length;
    }
    const D = this._dyn;
    for (let r = 0; r < D.length; r++) {
      const R = D[r], cs = R.cs, e = R.e; if (!cs.length && !e.movesAir) continue; // a pull on the move carries its air (gravity.js)
      if (e.alive === false) continue;
      const pos = R.pos, lp = R.lp, s = R.scale, ls = R.ls, yaw = e.yaw;
      const tq = e._colTilt || null; // p2_moving: a $motion tilt (hinge / pendulum / spin about a level axis) moves the material too
      const moved = pos.x !== lp.x || pos.y !== lp.y || pos.z !== lp.z || yaw !== e._ly || s.x !== ls.x || s.y !== ls.y || s.z !== ls.z || tq !== (e._lq || null);
      // A fixed base needs one stationary pass after motion to clear carry
      // velocity. Other entities can animate their collider offsets every tick.
      if(e.fixedColliderOffsets){
        if(!moved&&R.resting)continue;
        R.resting=!moved;
      }
      let dx = 0, dy = 0, dz = 0, dyaw = 0, teleport = false, prev = null;
      if (moved) {
        dx = pos.x - lp.x; dy = pos.y - lp.y; dz = pos.z - lp.z; dyaw = wrapAngle(yaw - e._ly);
        teleport = dx * dx + dy * dy + dz * dz > 25 || Math.abs(dyaw) > 1.5;
        if ((tq || e._lq) && !teleport) prev = [lp.x, lp.y, lp.z, e._ly || 0, e._lq || null];
        lp.copy(pos); e._ly = yaw; ls.copy(s); e._lq = tq;
      }
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i], off = c.desc.offset; let ox = 0, oy = 0, oz = 0, offMoved = false;
        if (off !== undefined && off !== null && off.length === 3) {
          // A controller can change an offset on its very first tick, before
          // the velocity history exists. Place that initial pose without
          // converting the setup displacement into launch velocity.
          if (!c._po && !moved) this.col.refresh(c);
          const po = c._po || (c._po = [+off[0] || 0, +off[1] || 0, +off[2] || 0]);
          const x = +off[0] || 0, y = +off[1] || 0, z = +off[2] || 0;
          if (x !== po[0] || y !== po[1] || z !== po[2]) {
            const lx = (x - po[0]) * (s.x || 1), ly = (y - po[1]) * (s.y || 1), lz = (z - po[2]) * (s.z || 1);
            const co = Math.cos(yaw || 0), si = Math.sin(yaw || 0);
            ox = lx * co + lz * si; oy = ly; oz = -lx * si + lz * co; offMoved = true;
            po[0] = x; po[1] = y; po[2] = z;
          }
        }
        if (!moved && !offMoved) { if (c.angVel !== 0 || c.vel.x !== 0 || c.vel.y !== 0 || c.vel.z !== 0) { c.vel.set(0, 0, 0); c.angVel = 0; } c._prev = null; continue; }
        this.col.refresh(c); c._prev = prev;
        const tp = teleport || ox * ox + oy * oy + oz * oz > 25;
        if (tp) { c.vel.set(0, 0, 0); c.angVel = 0; } else { c.vel.set((dx + ox) / h, (dy + oy) / h, (dz + oz) / h); c.angVel = dyaw / h; }
      }
    }
  }
  // Activation classes (PLAN2 6), refreshed every 0.2 s: e._act 0 = awake, 1 = slow (think at 1/4 rate), 2 = frozen + hidden.
  _exempt(e, p) {
    return !!(e.alwaysActive || e.isBoss || e.def?.boss || e.boss || e.isProjectile || (p && (p.mounted === e || e === p.mounted)) || e.part?.type?.startsWith?.('proj_'));
  }
  _classify() {
    const p = this.player, pp = p?.pos; const ed = this._enemyD; ed.length = 0;
    const s2 = ACT_SLOW * ACT_SLOW, f2 = ACT_FROZEN * ACT_FROZEN;
    const n2 = ACT_NONACTOR * ACT_NONACTOR;
    for (const e of this._liveEntities()) {
      if (e.alive === false || e._static || !e.pos) continue;
      if (!e.isActor) { // mechanisms / scenery with update(): far ones (beyond 90 m from their footprint edge) tick at 1/4 rate
        if (typeof e.update !== 'function') continue;
        let a = 0;
        if (pp && !e.alwaysActive && !e.noSlow && !(p && p.mounted === e)) {
          if (e._ext == null) { const sz = e.def?.size || e.part?.size, sc = e.scale; e._ext = Array.isArray(sz) ? 0.5 * Math.hypot((+sz[0] || 1) * (sc?.x || 1), (+sz[2] || 1) * (sc?.z || 1)) : 2; if (!Number.isFinite(e._ext)) e._ext = 2; }
          const dx = e.pos.x - pp.x, dz = e.pos.z - pp.z, dy = e.pos.y - pp.y, d = Math.sqrt(dx * dx + dz * dz + dy * dy * 0.25) - e._ext;
          a = d * Math.abs(d) > n2 ? 1 : 0;
        }
        if (e._act !== a) { if (e._act == null) e._actPh = this._phN++ % ACT_SLOW_EVERY; e._act = a; e._actDt = 0; }
        if (pp) this._lod(e, pp, p);
        continue;
      }
      let a = 0;
      if (pp && !this._exempt(e, p) && !e.dying) {
        const dx = e.pos.x - pp.x, dy = e.pos.y - pp.y, dz = e.pos.z - pp.z, d2 = dx * dx + dy * dy * 0.25 + dz * dz;
        // Keep a formation in step through its sweep across an activation
        // boundary. A nearby leader wakes its followers, never the reverse.
        const leader = e.isClockwork && e.ctrl?.pos;
        const range2 = leader ? Math.min(d2, leader.distanceToSquared(pp)) : d2;
        a = range2 > f2 ? 2 : range2 > s2 ? 1 : 0;
        if (a === 0 && e.isEnemy) { e._d2 = d2; ed.push(e); }
      }
      if (e._act !== a) {
        if (a === 2) { if (e.object3D && e.object3D.visible) { e.object3D.visible = false; e.object3D.matrixWorldAutoUpdate = false; e._lodHidden = true; } if (e.body?.vel) e.body.vel.set(0, 0, 0); }
        else if (e._lodHidden) { e._lodHidden = false; if (e.object3D) { e.object3D.visible = !e.inactive; e.object3D.matrixWorldAutoUpdate = true; } }
        if (e._act == null) e._actPh = this._phN++ % ACT_SLOW_EVERY;
        e._act = a; e._actDt = 0;
      }
    }
    if (ed.length > MAX_AWAKE_ENEMIES) { // budget: only the nearest 80 enemies think at full rate
      ed.sort((a, b) => a._d2 - b._d2);
      for (let i = MAX_AWAKE_ENEMIES; i < ed.length; i++) { ed[i]._act = 1; ed[i]._actDt = 0; }
    }
    ed.length = 0;
  }
  // W5 render LOD for non-actor entities with update() (pickups, mechanisms, mounts at rest, props): beyond a size-based
  // distance from the player (90 m for small things, up to 300 m for big ones) the object is detached from the play root, so
  // it costs neither matrix updates nor render traversal; it keeps ticking (slowly) and comes back when the player nears.
  // Only objects parented directly to the play root are touched; opt out with entity.noLod / alwaysActive.
  _lod(e, pp, p) {
    const o = e.object3D; if (!o) return;
    if (e._lodOff) {
      if (o.parent) { e._lodOff = false; return; } // someone re-parented it meanwhile
    } else if (o.parent !== this.root) return;
    if (e.noLod || e.alwaysActive || e.isProjectile || (p && p.mounted === e)) { if (e._lodOff) { this.root.add(o); e._lodOff = false; } return; }
    if (e._lodR == null) { const sz = e.def?.size, sc = e.scale; const ext = Array.isArray(sz) ? 0.5 * Math.max((+sz[0] || 1) * (sc?.x || 1), (+sz[1] || 1) * (sc?.y || 1), (+sz[2] || 1) * (sc?.z || 1)) : 1; e._lodR = Math.min(300, Math.max(90, 60 + 30 * (Number.isFinite(ext) ? ext : 1))); }
    const dx = e.pos.x - pp.x, dz = e.pos.z - pp.z, dy = e.pos.y - pp.y, d2 = dx * dx + dz * dz + dy * dy, R = e._lodR;
    if (!e._lodOff && d2 > R * R) { this.root.remove(o); e._lodOff = true; }
    else if (e._lodOff && d2 < R * R * 0.85) { this.root.add(o); e._lodOff = false; }
  }
  // Push overlapping living actors apart horizontally (half the penetration each, capped per substep). Actors can opt
  // out with noSeparate (e.g. projectiles, bosses that should shove through). Pure position nudge: the next moveBody
  // resolves any wall penetration this causes. Broad phase: 3 m spatial hash (cells reused, no per-frame allocation).
  _separateActors(h) {
    if (this._acSrc !== this.entities || this._acN !== this.entities.length) { // actor candidates, rebuilt when the list changes
      const C = this._acCand || (this._acCand = []); C.length = 0;
      for (const e of this._liveEntities()) if (e.isActor && !isProj(e)) C.push(e);
      this._acSrc = this.entities; this._acN = this.entities.length;
    }
    const a = this._actors; a.length = 0; const C = this._acCand;
    for (let i = 0; i < C.length; i++) {
      const e = C[i];
      if (e.alive === false || e.dead || e.dying || e.noSeparate || e.inactive || !e.body || e._act === 2) continue;
      a.push(e);
    }
    const n = a.length; if (n < 2) return;
    const grid = this._sepGrid, pool = this._sepPool;
    if (grid.size) { for (const arr of grid.values()) { arr.length = 0; pool.push(arr); } grid.clear(); }
    for (let i = 0; i < n; i++) {
      const e = a[i]; const ix = Math.floor(e.pos.x / SEP_CELL), iz = Math.floor(e.pos.z / SEP_CELL);
      e._sx = ix; e._sz = iz; e._si = i;
      const k = ekey(ix, iz); let arr = grid.get(k);
      if (!arr) { arr = pool.pop() || []; grid.set(k, arr); }
      arr.push(e);
    }
    const maxPush = 6 * h; // up to 6 m/s of separation speed
    for (let i = 0; i < n; i++) {
      const A = a[i], ba = A.body, ra = ba.radius ?? 0.5, ha = ba.height ?? 1;
      const reach = Math.ceil((ra + 2) / SEP_CELL);
      for (let gx = A._sx - reach; gx <= A._sx + reach; gx++) for (let gz = A._sz - reach; gz <= A._sz + reach; gz++) {
        const arr = grid.get(ekey(gx, gz)); if (!arr || !arr.length) continue;
        for (let q = 0; q < arr.length; q++) {
          const B = arr[q]; if (B._si <= i) continue;
          const bb = B.body, rb = bb.radius ?? 0.5;
          const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, rr = (ra + rb) * 0.9;
          if (dx * dx + dz * dz >= rr * rr) continue;
          if(A.gravityFrame||B.gravityFrame){
            const na=new THREE.Vector3(0,1,0),nb=na.clone();
            if(A.gravityFrame)na.applyQuaternion(A.gravityFrame.q);
            if(B.gravityFrame)nb.applyQuaternion(B.gravityFrame.q);
            const hb=bb.height??1,axis=na.clone().add(nb);
            if(axis.lengthSq()<.001)continue;
            axis.normalize();
            const offset=B.pos.clone().sub(A.pos).addScaledVector(nb,hb*.5).addScaledVector(na,-ha*.5);
            const height=offset.dot(axis);
            if(Math.abs(height)>=(ha+hb)*.5)continue;
            offset.addScaledVector(axis,-height);
            const distance=offset.length();if(distance>=rr)continue;
            if(distance<.0001)offset.set(1,0,0).applyQuaternion(A.gravityFrame?.q||B.gravityFrame.q);
            offset.normalize();
            const step=Math.min(maxPush,(rr-distance)*.5);
            A.pos.addScaledVector(offset,-step*(A.heavy||A.noPush||A.frozenT>0?.15:1));
            B.pos.addScaledVector(offset,step*(B.heavy||B.noPush||B.frozenT>0?.15:1));
            continue;
          }
          if (B.pos.y >= A.pos.y + ha || A.pos.y >= B.pos.y + (bb.height ?? 1)) continue;
          if (A.rec?.shape === 'box' && B.rec?.shape === 'box' && A.isProp && B.isProp) continue; // crates stack and jostle by their own flat sides (systems/props.js)
          let d = Math.hypot(dx, dz), nx, nz;
          if (d < 1e-4) { const ang = (i * 2.399 + B._si) % 6.283; nx = Math.cos(ang); nz = Math.sin(ang); d = 0; } else { nx = dx / d; nz = dz / d; }
          const push = Math.min(maxPush, (rr - d) * 0.5);
          const ka = A.heavy || A.noPush || A.frozenT > 0 ? 0.15 : 1, kb = B.heavy || B.noPush || B.frozenT > 0 ? 0.15 : 1;
          A.pos.x -= nx * push * ka; A.pos.z -= nz * push * ka;
          B.pos.x += nx * push * kb; B.pos.z += nz * push * kb;
        }
      }
    }
  }
  _onMoveBody(b) {
    const p = this.player; if (!p) return;
    if (!(b === p.body || b === p || b.isPlayer || (b.owner && b.owner === p))) return;
    this._pBody = b;
    for (const k of b.contacts) this._pContacts.push(k);
    for (const c of b.overlaps) this._pOverlaps.add(c);
  }
  _routePlayer(p) {
    const ctx = this.ctx;
    if (p.dead) { this._prevOverlaps.clear(); return; }
    const seen = this._seen; seen.clear();
    if (this._pBody) {
      const done = this._done; done.clear();
      for (const k of this._pContacts) {
        const c = k.collider; if (!c || c.removed) continue;
        const key = (k.kind === 'ground' ? 0 : k.kind === 'side' ? 1 : 2) + c.id * 4; if (done.has(key)) continue; done.add(key);
        if (!this.borrow?.host && this.rides.contact(p, k, c)) continue;
        // Actor.physicsStep already applied its conveyor and bouncy flags.
        if (k.kind === 'ground'&&!this.borrow?.host) {
          if (c.conveyorWorld) {
            _v.set(c.conveyorWorld[0]*this.pace,0,c.conveyorWorld[1]*this.pace);
            if(c.original&&p.gravityFrame)_v.applyQuaternion(p.gravityFrame.q);
            p.addExternalVelocity?.(_v);
          }
          if (c.flags.bouncy && (p.gravityFrame?_v.copy(p.vel).applyQuaternion(p.gravityFrame.inv).y:(p.vel?.y??0)) <= 0.01) { try { p.bounce?.(typeof c.flags.bouncy === 'number' ? c.flags.bouncy : 18); } catch (e) {} }
        }
        if (c.flags.hazard) this._hazard(p, c, k);
        const o = c.owner;
        if (o && !o._borrowed && !(o._borrowGrace>ctx.time) && o.alive !== false && typeof o.onPlayerContact === 'function') {
          try { o.onPlayerContact(p, { kind: k.kind, normal: k.normal, collider: c }, ctx); } catch (err) { this._err(o, err); }
        }
        if (p.dead) break;
      }
      for (const c of this._pOverlaps) {
        if (c.removed || !c.enabled) continue;
        seen.add(c.original||c);
        if (c.flags.hazard && !p.dead) this._hazard(p, c, null);
        const o = c.owner;
        if (o && !o._borrowed && !(o._borrowGrace>ctx.time) && o.alive !== false && typeof o.onPlayerContact === 'function') {
          try { o.onPlayerContact(p, { kind: 'overlap', normal: null, collider: c, first: !this._prevOverlaps.has(c.original||c) }, ctx); } catch (err) { this._err(o, err); }
        }
      }
    }
    this._seen = this._prevOverlaps; this._prevOverlaps = seen;
    if (!p.dead){
      if(p.gravityFrame)this.gravity.run(p,()=>this._actorContacts(p),true);
      else this._actorContacts(p);
    }
  }
  _hazard(p, c, contact) {
    if(p.gravityFrame&&!this.gravity.inFrame)return this.gravity.run(p,()=>this._hazard(p,c,contact));
    if (p.dead) return;
    const kind = c.flags.hazard;
    try {
      if (kind === 'kill') { p.kill?.('hazard'); return; }
      if (kind === 'lava') {
        if (this._lavaCd > 0) return;
        this._lavaCd = 0.3;
        p.hurt?.(1, { from: p.pos.clone().setY(p.pos.y - 1), knockback: false, reason: 'lava' });
        if (!p.dead) {
          const v = new THREE.Vector3((p.vel?.x ?? 0) * 0.3, 19, (p.vel?.z ?? 0) * 0.3);
          if (typeof p.launch === 'function') p.launch(v, { lockMs: 250 }); else p.bounce?.(19);
        }
        this.ctx.audio.play('fire', { pos: p.pos });
        this.ctx.particles.burst('fire', p.pos.clone(), { count: 14 });
        return;
      }
      let from;
      if (contact && contact.kind === 'ground') from = p.pos.clone().setY(p.pos.y - 0.5);
      else if (contact && contact.normal) from = p.pos.clone().addScaledVector(contact.normal, -1);
      else from = new THREE.Vector3(c.cx, p.pos.y, c.cz);
      p.hurt?.(1, { from, knockback: true, reason: kind });
    } catch (e) { console.error(e); }
  }
  _actorContacts(p) {
    const subject=this.borrow?.subject||p;
    const pr = subject.radius ?? 0.4, ph = subject.height ?? 1.6, t = this.ctx.time, paused = this.ctx.paused;
    const kart=kartOf(p);
    // Everyone he touches in this step is judged by how he was falling when it began: the first foe bounces him, and the ones packed in beside it
    // must not then meet a rising hero and count as a bump from the side. So first who, then the landings, then the bumps.
    const fall = subject.vel?.y ?? 0, pounding = subject === p && !kart && p.isPounding && p.poundPhase === 1 && fall < 0, sweep = pounding ? -fall / 60 : 0;
    const touched = this._touched || (this._touched = []); touched.length = 0; let landed = false;
    this._liveEntities();
    for (const e of this._combatCandidates) {
      if (e._borrowed||e._borrowGrace>t||e.ctrl?._borrowed||e===p.mounted || !e.isActor || e.alive === false || e.dead || e.dying || e.noContact || e.inactive || e._act === 2) continue;
      if (paused && pausableEnt(e)) continue;
      const b = e.body; if (!b) continue;
      const tilted=e.gravityFrame||p.gravityFrame;
      const chassis=kart&&e.isEnemy&&(tilted?this.gravity.contact(kart,e):touches(kart,e));
      if(tilted&&!chassis&&!this.gravity.contact(subject,e))continue;
      const at=chassis?kart.pos:p.pos;
      const bounds=(e.gravityFrame||p.gravityFrame)?this.gravity.bounds(e):null;
      const dx = at.x - (bounds?.x??e.pos.x), dz = at.z - (bounds?.z??e.pos.z), rr = (chassis?kart.body.radius:pr) + (bounds?.r??b.radius ?? 0.5);
      if (dx * dx + dz * dz >= rr * rr) continue;
      const top = bounds?.top??(e.pos.y + (b.height ?? 1));
      if (!chassis && (p.pos.y >= top || p.pos.y + ph <= (bounds?.bottom??e.pos.y))) continue;
      const hl = Math.hypot(dx, dz) || 1;
      if(e.contactSignal && e._lastTouch!==this.ctx.tick-1)this.signals.set(e.contactSignal,true);
      if(e.contactSignal)e._lastTouch=this.ctx.tick;
      if (p.invincible) {
        try { e.onHit?.({ kind: 'star', from: p, dir: new THREE.Vector3(-dx / hl, 0, -dz / hl) }, this.ctx); } catch (err) { this._err(e, err); }
        continue;
      }
      // a pound falls half a metre in one frame, past the whole stomp window of a small foe: it counts from where his feet were, with the forgiving window of EnemyBase
      const stomp = !kart && fall < 0 && (p.pos.y >= top - 0.35 * (b.height ?? 1) || pounding && e.stompAssist !== false && p.pos.y + sweep >= top - (1 - (e.stompWindow ?? 0.45)) * (b.height ?? 1));
      touched.push({ e, dx, dz, hl, stomp, rank: stomp ? (armed(e) ? 1e4 : 0) + Math.hypot(dx, dz) : 1e8 }); // the true distance: hl is 1 dead centre
    }
    if (touched.length > 1) touched.sort((a, b) => a.rank - b.rank); // the foe most squarely under him first; the bumps keep their order
    for (const { e, dx, dz, hl, stomp: on } of touched) {
      if (e.alive === false || e.dead || e.dying) continue;
      const stomp = on && (!landed || pounding || ownStomp(e)); // a pound flattens everyone under him, a plain stomp the first; armour, spikes and foes with a rule of their own always answer for themselves
      if (landed && !stomp && !armed(e)) e._stompGrace = Math.max(e._stompGrace || 0, t + 0.2);
      if (!stomp && e._stompGrace > t) continue;
      if (stomp) e._stompGrace = t + 0.2;
      const normal = stomp ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(dx / hl, 0, dz / hl);
      const rise = landed ? p.vel.y : 0;
      try {
        p.poundThrough = stomp && pounding;
        if(stomp && e.makerLanding){
          if(e.makerLanding==='armoured')p.hurt?.(e.armourDamage,{from:e.pos.clone(),knockback:true});
          else {
            if(e.makerLanding==='stompable')e.onHit?.({kind:e.part.props?.hitRule==='ground pound'&&p.isPounding?'pound':'spin',landing:true,from:p,dir:new THREE.Vector3(0,-1,0)},this.ctx);
            p.bounce?.(e.stompLift);
          }
        }else {
          // AI detection controls pursuit only. Pass the actual recipient through nested touch handlers.
          e._contactPlayer=p;
          try { e.onPlayerContact?.(p, { kind: stomp ? 'stomp' : 'side', normal, collider: null, entity: e }, this.ctx); }
          finally { e._contactPlayer=null; }
        } } catch (err) { this._err(e, err); } finally { p.poundThrough = false; }
      if (p.dead) break;
      if (rise > 0 && p.state !== 'hurt') p.vel.y = Math.max(p.vel.y, rise); // the best bounce counts
      if (fall < 0 && subject === p && p.vel.y > 0 && p.state !== 'hurt') landed = true; // also when the foe itself forgave a late stomp (EnemyBase)
    }
    if (landed) for (const e of this._combatCandidates) { // the crowd closing in under him as he leaves
      if (!e.isActor || !e.body || e.dead || armed(e) || Math.abs(e.pos.y - p.pos.y) > 2 + (e.body.height ?? 1)) continue;
      if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < pr + (e.body.radius ?? 0.5) + 0.6) e._stompGrace = Math.max(e._stompGrace || 0, t + 0.2);
    }
    touched.length = 0;
  }
  _deathFlow(dt) {
    const p = this.player; if (!p) return;
    const lim = +this.level.settings?.timeLimit;
    if (lim > 0 && !p.dead && !this.game.finished && this.game.time > lim) {
      this.game.toast("Time's up!"); this._timeDeath = true;
      try { p.kill?.('time'); } catch (e) {}
    }
    if (p.dead) {
      this.game.wound=0;
      if (!this._wasDead) { this._wasDead = true; this._deathT = 0; this.game.deaths++; }
      if (this.ctx.lives?.holding) return; // game over: he stays down
      this._deathT += dt;
      if (this._deathT >= RESPAWN_DELAY) this._respawnPlayer();
    } else if (this._wasDead) { // respawned by someone else (PlayerController's own timer)
      this._wasDead = false;
      if (this.game.hearts <= 0) this.game.fillHearts();
      if (this._timeDeath) { this._timeDeath = false; this.game.time = 0; }
    }
  }
  // retry: the player asked for it (hold Retry) without dying
  _respawnPlayer(retry = false) {
    const p = this.player; if (!p) return;
    let undone = false, ride = null;
    let held = null; // carried when the checkpoint was reached: still in his arms, not dropped on his feet
    const suit = this.player._suitKeep; // the level keeps suits over a death (level.ext.suits.keepOnCheckpoint)
    let gear = null; try { gear = this.ctx.equipment?.note?.(); } catch (e) { console.error(e); } // his weapons, kept or lost by a rule of their own
    try { undone = this.rewind.rewind(); } catch (e) { console.error('[World] rewind', e); }
    if (undone && suit && !p.suit) p._suitKeep = suit;
    if (undone) { held = p.loadout?.carry?.item || null; ride = p.mounted; }
    const cp = this.game.respawnPoint?.() || this.spawnPoint; // S2 sweep: live / safe checkpoint (GameState.respawnPoint)
    this.game.wound=0;
    this.game.fillHearts();
    if (this._timeDeath) { this._timeDeath = false; this.game.time = 0; }
    this._wasDead = false; this._deathT = 0; this._prevOverlaps.clear();
    try {
      if (typeof p.respawn === 'function') p.respawn(cp.pos.clone(), cp.yaw);
      else { p.pos.copy(cp.pos); p.dead = false; this.events.emit('respawn', { pos: cp.pos.clone() }); }
      if (ride) standStill(ride); // he is on foot again: what he rode through the checkpoint must not drive on without him
      if (held?.alive !== false && held && !held.carriedBy) p.loadout.carry.pickUp(held);
    } catch (e) { console.error(e); }
    try { this.ctx.equipment?.settle?.(gear, { died: !retry }); } catch (e) { console.error(e); }
  }

  // ------------------------------------------------------------------ lifecycle
  restart() {
    if (this._disposed) return;
    this._rulesTearing = true; // mass removal is not "collected" / "defeated" (logic/Groups ignores removals meanwhile)
    this._inSubstep = false; const worn = this.ctx.wardrobe;
    this._disposeBatch();
    for (const e of this.entities.concat(this._spawnQ)) this._remove(e);
    this.entities = []; this.byId.clear(); this._spawnQ = []; this._despawnQ = [];
    this._disposeSystems(); // before game.reset (mutators restore hearts / gravity first)
    for (const by of [...(this.player?._holds?.keys() || [])]) this.player.release(by); // a glass pipe of the last run has no hold on him
    this.col.clear(); this.rides.reset(); this.player?.resetMoveset?.(true); // moves taught by the last run's rules go; the rebuilt systems teach theirs again
    this.game.reset(); this.signals.reset(); this.ctx.journey?.seed(); this.finished = false; this._pauseFlag = false; this._dlgOpen = false;
    try { this.deps.env?.setLevelSky?.(this.level.settings, true); } catch (e) {} // a rule's sky does not outlive the run
    this.timeScale = 1; this.pace = 1; this._hitstop = 0; this._hsStart = -9; this._projList.length = 0; this._buildSystems(); // fresh equipment / spells / objectives
    this.ctx.time = this.ctx.heroTime = 0; this.ctx.tick = 0; this.ctx.rng = createRng(this._seed()); this._acc = 0; this._phN = 0; this._subN = 0; this._actT = 0; this._spawnN = 0; this._prevOverlaps.clear(); this._wasDead = false; this._deathT = 0; this._timeDeath = false;
    this._computeSpawn();
    this._rulesTearing = false;
    this._buildEntities();
    this.gravity=this.entities.some(gravityPart)?new Gravity(this):null;
    this.pipes=pipeNetwork(this);
    this.borrow=this.ctx.borrow=this.level.ext?.view?.possession?new Possession(this):null;
    this._dress(worn);
    this._afterBuild();
    this.ctx.journey?.restore();
    this.ctx.wardrobe?.rearm();
    const p = this.player;
    if (p) {
      try { if (p.mounted) p.dismount?.(); } catch (e) {}
      try { p.clearPowerups?.(); } catch (e) {}
      try { p.respawn?.(this.spawnPoint.pos.clone(), this.spawnPoint.yaw); } catch (e) { console.error(e); }
      if (p.body) { p.body.groundCollider = null; p.body.grounded = false; }
      p.groundCollider = null;
    }
    try { this.camera.snapBehind?.(); } catch (e) {}
    // Challenge, match and race kits can restart in place without going
    // through App.restartPlay. The runner needs the rebuilt systems too.
    this.events.emit('worldRestart', this);
  }
  dispose() {
    if (this._disposed) return;
    this._disposed = true; this._rulesTearing = true;
    this._resumeEditor?.();this._resumeEditor=null;
    for (const c of this._frozenRoots || []) c.matrixWorldAutoUpdate = true;
    this._frozenRoots = [];
    this._disposeBatch();
    for (const e of this.entities.concat(this._spawnQ)) this._remove(e);
    this.entities = []; this._spawnQ = []; this._despawnQ = []; this.byId.clear();
    this._disposeSystems();
    try { this.player?.dispose?.(); } catch (e) { console.error(e); }
    try { this.camera?.dispose?.(); } catch (e) {}
    try { this.input?.dispose?.(); } catch (e) {}
    if (this._ownInput && this._ownInput !== this.input) { try { this._ownInput.dispose?.(); } catch (e) {} }
    this._ownInput = null;
    this.col.clear();
    this.root.traverse((m) => { if ((m.isMesh || m.isLine || m.isPoints) && !m.geometry?.userData?.shared && !m.userData?.sharedGeo) m.geometry?.dispose?.(); });
    this.root.parent?.remove(this.root);
    this.root.clear();
    this.events.clear();
  }
}

function plainPlacement(part) {
  if(!Array.isArray(part.pos)||!Array.isArray(part.scale)||!part.props||Object.getPrototypeOf(part.props)!==Object.prototype)return false;
  for(const key in part)if(key!=='pos'&&key!=='scale'&&key!=='props'&&typeof part[key]==='object')return false;
  for(const key in part.props)if(typeof part.props[key]==='object')return false;
  return part.pos.every(Number.isFinite)&&part.scale.every(Number.isFinite);
}
