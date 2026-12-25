import {touches} from '../../play/contactShape.js';
import { interceptPoint } from '../flightLead.js';
import { pedalGain } from '../../parts/kart_axes.js';
const independentAxes = new Set(['kart','bike','buggy','boat','sub','tank','sled','plane','glider','airship']);
// W3-01 Vehicles: the one entity class every drivable machine runs on (docs/design/mech_vehicles.md section 2).
// new VehicleEntity(part, ctx, rec) — rec from defineVehicle (index.js). The handling lives in the class module
// (classes/<class>.js: step(v, input, env, dt)); this file owns the shared services:
//   seat + enter / exit (Mountable contract: mountable, seatOffset, riderPose, usesJump, usesAttack, protectsPlayer, drive, onMount,
//   onDismount, seatRider), camera profile (a 'zoom' hint per class + the flight / kart / mount mode through isCraft / vclass),
//   hull with damage states (60 %: smoke, 30 %: sparks + one trait degraded, 0: wreck, eject, respawn at home after 4 s),
//   water modes ('sink' dunks and pops home, 'float' rides the waterline, 'ford' wades to fordDepth, 'dive' floats until ballasted),
//   surfaces (ice / snow / sand / mud / grass / metal / water grip and drag per class), mass bumps between vehicles, ramming and
//   crushing, horn, fuel, garage multipliers (setGarage), editor props (stat sliders, locked + key, startOccupied, driver / AI,
//   respawn, invulnerable, allowWeapons), rules (emits / accepts), and the HUD card (hud.js reads hudState()).
// Visual conventions: child 'vis' (or the first child) takes pitch (+ = nose down) / roll (+ = bank right) / lean / visYaw;
// named nodes animate if present: wheel* (spin X), steer* (yaw with the steering), rotor (spin Y), prop (spin Z), turret (camera yaw),
// flame / thrust (throttle glow), legL / legR / legFL / legFR / legBL / legBR (walk cycle), sail (wind), lamp (headlamp).
import * as THREE from 'three';
import { Actor } from '../../play/Actor.js';
import { clamp, damp, approach, wrapAngle } from '../../core/math.js';
import { getClass } from './registry.js';
import { neutralInput, rotOffset, steerTo, localVel } from './common.js';
import { getAim } from '../aim.js';
import { isFan } from '../updraft.js';
import { getProjectile } from '../api.js';
import { vehicleHud } from './hud.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _cv = new THREE.Vector3();
// surface ids from collider flags / part types (shared with the kart kit's surface ids)
const SURF_RE = [['ice', /ice|frozen|rink|glacier/], ['snow', /snow|powder|drift/], ['sand', /sand|dune|desert/], ['mud', /mud|swamp|bog|marsh/],
  ['grass', /grass|meadow|turf|lawn|hill/], ['metal', /metal|steel|iron|rail|grate|pipe/], ['wood', /wood|plank|deck|log/], ['road', /road|track|asphalt|ramp|kart/]];
export function surfaceIdOf(col) {
  if (!col) return 'road';
  const f = col.flags || {}; if (typeof f.surface === 'string') return f.surface; if (f.ice || f.slippery) return 'ice';
  const own = col.owner, t = (own?.part?.type || '') + ' ' + (own?.part?.props?.style || own?.part?.props?.theme || '');
  for (const [id, re] of SURF_RE) if (re.test(t)) return id;
  return 'road';
}
// default grip (lateral) / drag (rolling) per surface; classes scale them with their own `surfaces` table
export const SURFACES = { road: { grip: 1, drag: 1 }, grass: { grip: 0.85, drag: 1.25 }, wood: { grip: 0.95, drag: 1 }, metal: { grip: 0.9, drag: 0.9 },
  sand: { grip: 0.6, drag: 2.2 }, mud: { grip: 0.45, drag: 2.8 }, snow: { grip: 0.55, drag: 1.5 }, ice: { grip: 0.12, drag: 0.35 }, water: { grip: 0.3, drag: 3 } };

let _uid = 0;
export class VehicleEntity extends Actor {
  constructor(part, ctx, rec, extra = {}) {
    const cls = getClass(rec.class);
    const bd = { ...(cls?.body || {}), ...(rec.body || {}), ...(extra.body || {}) };
    const factor=part.scale?.[0]||1,hp=Number.isFinite(part.props?.hullPoints)?clamp(Math.round(part.props.hullPoints),1,999):rec.stats.hull??4;
    super(part, ctx, { radius: (bd.radius ?? .9)*factor, height: (bd.height ?? 1.2)*factor, gravity: 40, hp, stompable: false, contactDamage: 0 });
    this.rec = rec; this.cls = cls; this.vclass = rec.class === 'kart' ? 'drift_kart' : rec.class; this.vid = rec.id; this.uid = ++_uid;
    this.isVehicle = true; this.isClassVehicle = true; this.noContact = true; this.noSeparate = true; this.isKart = rec.class === 'kart';
    this.isCraft = !!cls?.air; // flight camera, dogfight targeting, aim reticle, HUD flight hints
    this.usesJump = true; this.usesAttack = true;
    this.seatOffset = extra.seat || rec.seat || this.object3D?.userData?.seat || bd.seat || [0, (bd.height ?? 1.2) * 0.55, 0]; this.seatOffset=this.seatOffset.map(v=>v*factor); this.seatYaw = 0;
    const pose = rec.riderPose || cls?.riderPose || 'sit'; this.riderPose = pose === 'hang' && extra.legacy?.riderPose === 'stand' ? 'stand' : pose; // an older glider keeps its own model, and on some he stands on top
    this.protectsPlayer = rec.protectsPlayer ?? cls?.protects ?? true; this.hidePlayer = !!(rec.hidePlayer ?? cls?.hidePlayer);
    this.traits = new Set(rec.traits || []);
    const b = this.body; b.stepHeight = bd.step ?? 0.4; b.maxSlopeDeg = bd.slope ?? 46; b.snap = bd.snap ?? 0.35;
    this.home = this.pos.clone(); this.homeYaw = this.yaw; this.t = 0; this.downT = 0; this.sinkT = 0;
    // motion state shared by the classes (each class adds its own in init)
    this.speed = 0; this.yawRate = 0; this.pitch = 0; this.roll = 0; this.lean = 0; this.visYaw = 0; this.visLift = 0; this.visQuat = null;
    this.throttle = 0; this.steer = 0; this.boostT = 0; this.heat = 0; this.airT = 0; this.gauge = null; this.stunt = 0;
    this.camPitch = 0; // read by the flight camera (as Craft.pitch)
    this.inp = null; this._neutral = neutralInput(); this._ai = null; this.garageMult = null; this.degraded = false; this.wet = false;
    this.water = false; // Craft-compat flag (garage: flyers settle on the turntable)
    this.waterMode = rec.water || cls?.water || 'sink';
    const pr = part.props || {};
    this.locked = !!pr.locked; this.keyItem = typeof pr.key === 'string' ? pr.key : '';
    this.invulnerable = !!pr.invulnerable; this.respawnMode = pr.respawn || 'home';
    this.maxHull = hp; this.fuelMax = pr.fuel === 'finite' ? (rec.stats.fuel ?? 60) : Infinity; this.fuel = this.fuelMax;
    this.allowWeapons = pr.allowWeapons !== false;
    this.restat();
    const o = this.object3D, n = (k) => o.getObjectByName(k) || null;
    this.vis = n('vis') || o.children[0] || null;
    this.nodes = { wheels: [], steer: [], legs: [], rotor: n('rotor'), prop: n('prop'), turret: n('turret'), flame: n('flame'), thrust: n('thrust'), sail: n('sail'), lamp: n('lamp'), barrel: n('barrel') };
    o.traverse((c) => {
      const nm = c.name || ''; if (!nm || c === o) return;
      if (/^wheel/i.test(nm)) this.nodes.wheels.push(c);
      else if (/^steer/i.test(nm)) this.nodes.steer.push(c);
      else if (/^leg(L|R|FL|FR|BL|BR|\d)$/.test(nm)) this.nodes.legs.push({ o: c, ph: /R$|FR|BL|[13579]$/.test(nm) ? Math.PI : 0, x0: c.rotation.x });
    });
    this.wheelR = rec.wheelR ?? cls?.wheelR ?? 0.35;
    this.env = makeEnv(this);
    this._startOcc = !!pr.startOccupied; this._hint = null; this._smokeT = 0;
    if (pr.driver && pr.driver !== 'none') this.setDriver(pr.driver, pr.track, pr.aiSpeed);
    try { cls?.init?.(this); } catch (e) { console.error('[vehicle init ' + rec.id + ']', e); }
  }
  // ---------------------------------------------------------------- stats (class defaults x record x props sliders x garage x damage)
  restat() {
    const rec = this.rec, pr = this.part.props || {}, base = { ...(this.cls?.defaults || {}), ...rec.stats };
    const k = (name) => { const v = +pr[name]; return Number.isFinite(v) && v > 0 ? clamp(v, .5, 2) : 1; };
    const g = this.garageMult || {};
    const S = { ...base };
    S.top = base.top * k('topMul') * (g.top ?? 1) * (this.degraded && this.cls?.degrade === 'top' ? 0.85 : 1);
    S.acc = base.acc / (k('accMul') * (g.accel ?? 1));
    S.turn = base.turn * k('turnMul') * (g.handling ?? 1) * (this.degraded && this.cls?.degrade === 'turn' ? 0.8 : 1);
    S.boost = (base.boost ?? 1) * (g.boost ?? 1);
    if (base.turret != null) S.turret = base.turret * (this.degraded && this.cls?.degrade === 'turret' ? 0.5 : 1);
    S.mass = base.mass ?? 5;
    this.S = S; this.mass = S.mass; this.heavy = S.mass >= 8;
    return S;
  }
  setGarage(mult) { this.garageMult = mult || null; this.restat(); }
  has(trait) { return this.traits.has(trait); }
  // ---------------------------------------------------------------- mountable contract
  get ridden() { const p = this.ctx.player; return !!p && p.mounted === this; }
  get alwaysActive() { return this.ridden || this.downT > 0 || !!this._ai; }
  get mountable() { return this.downT <= 0 && (!this.locked || this._hasKey()); }
  get mountableNow() { return this.downT <= 0 && (!this.locked || this._hasKey()); }
  _hasKey() { if (!this.keyItem) return false; try { return (this.ctx.rules?.inventory?.get?.(this.keyItem) || 0) > 0; } catch (e) { return false; } }
  drive(input) { this.inp = input; }
  onMount(p) {
    this.yawRate = 0;
    const cam = this.cls?.camera || {};
    try {
      if (this.isCraft) this.ctx.camera?.setMode?.('flight');
      if (this.ctx.camera?.hint && (cam.dist || cam.fov)) this._hint = this.ctx.camera.hint({ mode: 'zoom', priority: -1, blend: 0.45, dist: cam.dist ? cam.dist * Math.max(1, (this.rec.camScale ?? 1)) : undefined, fov: cam.fov, allowManual: 'full', source: 'vehicle' });
    } catch (e) {}
    this.sfx(this.cls?.startSound || 'engine', { pitch: 0.8 }); this.fx('poof', this._rel(0, 0.4, 0, _v).clone(), { count: 6 });
    try { this.ctx.lastCraft = this; this.ctx.events?.emit('mount', { entity: this, on: true, kind: this.isCraft ? 'craft' : 'vehicle' }); this.ctx.events?.emit('vehicle', { kind: 'entered', entity: this }); } catch (e) {}
    this._ruleFire('entered');
    try { this.cls?.onMount?.(this, p); } catch (e) { console.error(e); }
  }
  onDismount(p) {
    this.inp = null;
    try { if (this._hint != null) this.ctx.camera?.clearHint?.(this._hint, 0.4); } catch (e) {} this._hint = null;
    try { if (this.isCraft) this.ctx.camera?.setMode?.('follow'); } catch (e) {}
    try { if (p?.model?.root) p.model.root.visible = true; } catch (e) {}
    try { this.ctx.events?.emit('mount', { entity: this, on: false, kind: this.isCraft ? 'craft' : 'vehicle' }); this.ctx.events?.emit('vehicle', { kind: 'exited', entity: this }); } catch (e) {}
    this._ruleFire('exited');
    try { this.cls?.onDismount?.(this, p); } catch (e) { console.error(e); }
  }
  onAttack(player, ctx) { if (this.downT > 0) return; try { if (this.cls?.verb) this.cls.verb(this, ctx || this.ctx); else this.horn(); } catch (e) { console.error('[vehicle verb]', e); } }
  // ---------------------------------------------------------------- AI driver (any class: the class step reads a synthesised input)
  setDriver(mode, track, speed) {
    if (!mode || mode === 'none') { this._ai = null; return; }
    this._ai = { mode, track: track || '', speed: clamp(+speed || 0.8, 0.2, 1), s: 0, dir: 1, inp: neutralInput(), stuckT: 0, lastP: this.pos.clone() };
  }
  _aiInput(dt) {
    const A = this._ai, inp = A.inp, ctx = this.ctx; inp.move.x = 0; inp.move.z = 0; inp.jump.held = false; inp.jump.pressed = false; inp.crouch.held = false;
    let tx = null, tz = null, ty = null;
    if (A.mode === 'chase' || A.mode === 'flee') { const p = ctx.player; if (p && !p.dead) { tx = p.pos.x; tz = p.pos.z; ty = p.pos.y; if (A.mode === 'flee') { tx = this.pos.x * 2 - tx; tz = this.pos.z * 2 - tz; } } }
    else {
      const path = A.track ? ctx.motion?.track?.(A.track) : null;
      if (path) {
        const near = path.nearest(this.pos); const look = Math.max(4, Math.abs(this.speed) * 0.9);
        let s = near.s + look * A.dir;
        if (!path.closed && (s > path.length || s < 0)) { if (A.mode === 'patrol') { A.dir = -A.dir; s = near.s + look * A.dir; } else s = clamp(s, 0, path.length); }
        const P = path.at(path.closed ? ((s % path.length) + path.length) % path.length : clamp(s, 0, path.length), _w); tx = P.x; tz = P.z; ty = P.y;
        if (!path.closed && A.mode !== 'patrol' && near.s >= path.length - 1.5) { inp.move.z = 0; return inp; }
      } else { const r = 10, a = (this.t * A.speed * 0.4) % (Math.PI * 2); tx = this.home.x + Math.sin(a) * r; tz = this.home.z + Math.cos(a) * r - r; ty = this.home.y; }
    }
    if (tx == null) return inp;
    const target = Math.atan2(tx - this.pos.x, tz - this.pos.z), d = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    inp.move.x = steerTo(this.yaw, target, 1.6); inp.move.z = d > 1.5 ? A.speed * (1 - Math.min(0.6, Math.abs(inp.move.x) * 0.5)) : 0;
    if (this.isCraft && ty != null) { const dy = ty + 3 - this.pos.y; inp.jump.held = dy > 1; inp.crouch.held = dy < -1.5; }
    // unstick: reverse for a moment when blocked
    A.stuckT = this.pos.distanceTo(A.lastP) < 0.02 && inp.move.z > 0 ? A.stuckT + dt : 0; A.lastP.copy(this.pos);
    if (A.stuckT > 1.2) { inp.move.z = -1; inp.move.x = -inp.move.x; if (A.stuckT > 2.2) A.stuckT = 0; }
    return inp;
  }
  // ---------------------------------------------------------------- race layer duck API (W3-03 kart kit; HOOKS3 'kart entity')
  get topSpeed() { return this.S.top; }
  get airborne() { return !this.body.grounded && !this.wet; }
  get driftTier() { return this.drift ? (this.cls.gauge?.(this)?.tier ?? 0) : 0; }
  boost(strength = 1, secs = 1) { this.boostT = Math.max(this.boostT, secs * clamp(strength, 0.2, 3)); }
  hitReact(kind = 'spin') {
    try { if (this.rec?.hooks?.hitReact?.(this, kind) === true) return; } catch (e) { console.error('[vehicle hook ' + this.vid + ']', e); }
    const b = this.body;
    if (kind === 'launch' || kind === 'tumble') { b.vel.y = Math.max(b.vel.y, kind === 'launch' ? 14 : 8); b.grounded = false; }
    if (kind === 'stuck') { b.vel.x *= 0.2; b.vel.z *= 0.2; }
    else { b.vel.x *= 0.45; b.vel.z *= 0.45; this.yawRate += kind === 'spin' ? 9 : 4; }
    this.speed *= 0.4; this.drift = 0; this.charge = 0; this.sfx('bounce', { pitch: 0.8 });
  }
  freeze(on = true) { this.frozen = !!on; }
  respawnAt(pos, yawRad = this.yaw) { this.pos.set(pos.x ?? pos[0], pos.y ?? pos[1], pos.z ?? pos[2]); this.body.vel.set(0, 0, 0); this.speed = 0; this.yaw = yawRad; this.yawRate = 0; this.cls.reset?.(this); }
  // aiControl = {steer -1..1 (+ right), throttle 0..1, brake 0..1, drift, hop}: replaces the rider input while set
  _ctlInput() {
    const c = this.aiControl, inp = (this._ctl ||= neutralInput());
    inp.move.x = clamp(+c.steer || 0, -1, 1); inp.move.z = clamp((+c.throttle || 0) - (+c.brake || 0), -1, 1);
    const hop = !!c.hop || !!c.drift; inp.jump.pressed = hop && !inp.jump.held; inp.jump.released = !hop && inp.jump.held; inp.jump.held = hop;
    return inp;
  }
  // ---------------------------------------------------------------- per substep
  update(dt, ctx = this.ctx) {
    this.t += dt;
    if (this.downT > 0) { this.downT -= dt; if (this.downT <= 0) this._respawn(); return; }
    if (this.invuln > 0) this.invuln -= dt;
    this._flashStep(dt);
    if (this._startOcc && this.t > 0.05) { this._startOcc = false; const p = ctx.player; if (p && !p.mounted && !p.dead) { try { p.mount(this); } catch (e) {} } }
    const ridden = this.ridden;
    if (this.frozen) { this.body.vel.set(0, Math.min(0, this.body.vel.y), 0); this.speed = 0; }
    let inp = this.frozen ? this._neutral : this.aiControl ? this._ctlInput() : ridden ? (ctx.input || this.inp || this._neutral) : this._ai ? this._aiInput(dt) : this._neutral;
    const live = (ridden || !!this._ai || !!this.aiControl) && !this.frozen;
    const env = this.env; env.dt = dt; env.g = 40 * (ctx.gravityScale ?? 1); env.camYaw = ctx.camera?.yaw ?? this.yaw; env.live = live;
    this.boostT = Math.max(0, this.boostT - dt);
    // Keep steering independent from throttle. Never mutate the shared
    // walking input, including when a machine runs out of fuel.
    if (live && (this.fuel <= 0 || (ridden && !this.aiControl && independentAxes.has(this.cls.id)))) {
      if (this._source !== inp) {
        this._source = inp;
        this._driveInput = Object.create(inp, { move: { value: {x: 0, z: 0} } });
      }
      const x = inp.move?.x || 0, z = inp.move?.z || 0;
      const gain = ridden && !this.aiControl && independentAxes.has(this.cls.id) ? pedalGain(x,z) : 1;
      inp = this._driveInput;
      inp.move.x = x * gain;
      inp.move.z = (this.fuel <= 0 ? Math.min(0, z) : z) * gain;
    }
    const b = this.body; const pre = Math.hypot(b.vel.x, b.vel.y, b.vel.z), wasGrounded = b.grounded;
    try { this.cls.step(this, inp, env, dt, live); } catch (e) { console.error('[vehicle step ' + this.vid + ']', e); this.cls._err = true; }
    if (this.rec?.hooks?.update) { try { this.rec.hooks.update(this, dt, inp, live); } catch (e) { console.error('[vehicle hook ' + this.vid + ']', e); } }
    if (this.frozen) { b.vel.x = 0; b.vel.z = 0; this.speed = 0; }
    // left alone on the ground: the parking brake bites (a machine you hop out of does not roll off)
    // p2_moving: ground steeper than it can hold (a tilting slab under a parked machine): no brake, it slides off
    if (b.grounded && b.steep && b.groundNormal && !this.kinematic && !this.cls.air) { const k = env.g * dt; b.vel.x += b.groundNormal.x * k; b.vel.z += b.groundNormal.z * k; }
    else if (!live && !this.cls.air && !this.kinematic && (b.grounded || this.wet || this.cls.id === 'hover')) { /* boats ride at anchor, hovers settle */ const k = Math.exp(-2.5 * dt); b.vel.x *= k; b.vel.z *= k; this.speed *= k; }
    if (live && this.fuelMax < Infinity && Math.abs(this.throttle) > 0.05) this.fuel = Math.max(0, this.fuel - Math.abs(this.throttle) * dt);
    if (!this.kinematic) {
      this._waterPhase(dt, env);
      const cv = b.grounded ? b.groundCollider?.conveyorWorld : null; if (cv) { b.vel.x += cv[0]; b.vel.z += cv[1]; }
      try { ctx.world.moveBody(b, dt); } catch (e) { b.pos.addScaledVector(b.vel, dt); }
      if (cv) { b.vel.x -= cv[0]; b.vel.z -= cv[1]; }
      if (b.grounded && b.vel.y < 0 && !this.cls.keepVy) b.vel.y = 0;
      if (b.carryYaw) this.yaw += b.carryYaw;
      // p3_motion_cam (approved design: moving solids push, pinned = crushed): squeezed by a moving solid with no way out (a slab,
      // a mushroom cap, a press came down on it): the machine is crushed: wrecked (rider thrown clear, back home after the wreck
      // delay); an invulnerable one is set back home at once. Never left inside the solid.
      const sq = b.squeezedBy;
      if (sq && sq.owner !== this && this.downT <= 0 && (sq._prev || sq.angVel || (sq.vel && sq.vel.lengthSq() > 0.04))) { b.squeezedBy = null; if (this.invulnerable) this.resetHome(); else { this.sfx('break'); this.damage(Math.max(1, this.hp)); } if (this.downT > 0) { this.setPose(this.pos, this.yaw); return; } }
      this._crash(pre, wasGrounded, dt);
      if (live && pre > 4) this._ram(ctx, pre);
      if (!this.cls.noBump) this._bump(dt);
    }
    this.airT = b.grounded || this.wet ? 0 : this.airT + dt;
    this._respawnCheck(dt);
    if (live) { this._hullFx(dt); if (pressed1(inp, 'trick')) { try { this.cls.trick?.(this, ctx); } catch (e) { console.error(e); } } }
    this.setPose(this.pos, this.yaw);
    this._visual(dt, inp);
    if (ridden) { this.seatRider(); this._hudT = (this._hudT ?? 0) - dt; if (this._hudT <= 0) { this._hudT = 0.1; try { vehicleHud(this.hudState()); } catch (e) { /* */ } } }
  }
  // water per mode; classes that float themselves set this.waterHandled = true in step
  _waterPhase(dt, env) {
    if (this.waterHandled) return;
    const mode = this.waterMode, b = this.body, H = b.height;
    const w = env.water(this.pos, 0.4); this.wet = !!w && w.surfaceY > this.pos.y - 0.05;
    if (!w) { this.sinkT = 0; return; }
    const depth = w.surfaceY - this.pos.y;
    if (mode === 'float' || mode === 'dive' || (mode === 'ford' && depth > (this.rec.fordDepth ?? H * 1.4))) {
      // too deep to wade: walkers / heavy machines tread water (cockpit above the surface, slow paddle) instead of sinking
      const tread = mode === 'ford';
      const draft = tread ? H * 0.55 : this.rec.draft ?? H * 0.22, target = w.surfaceY - draft;
      if (this.pos.y + Math.min(0, b.vel.y) * dt < target + 0.05) {
        b.vel.y = Math.max(b.vel.y, (target - this.pos.y) / Math.max(dt, 1e-3) * (this.pos.y < target ? 0.12 : 1));
        if (!this._splashed) { this._splashed = true; this.sfx('splash'); this.fx('splash', _v.set(this.pos.x, w.surfaceY, this.pos.z), { count: 8, size: 1 }); }
      } else if (this.pos.y > target + 0.6) this._splashed = false;
      const drag = Math.exp(-(tread ? 2.6 : this.cls.waterDrag ?? 1.2) * dt); b.vel.x *= drag; b.vel.z *= drag;
    } else if (mode === 'ford') {
      const k = Math.exp(-dt * clamp(depth, 0, 2) * 0.8); b.vel.x *= k; b.vel.z *= k;
    } else this._sink(dt, w);
  }
  _sink(dt, w) {
    if (w.surfaceY - this.pos.y > Math.min(0.75, this.body.height * 0.6)) {
      this.sinkT += dt; if (this.sinkT > 0.15) {
        this.fx('splash', _v.set(this.pos.x, w.surfaceY, this.pos.z), { count: 16 }); this.sfx('splash');
        const p = this.ctx.player; if (p && p.mounted === this) { try { p.dismount?.(true); } catch (e) {} }
        this.resetHome();
      }
    } else this.sinkT = 0;
  }
  _crash(pre, wasGrounded, dt) {
    const b = this.body, wn = b.wallNormal; let impact = 0;
    if (wn && (Math.abs(wn.x) + Math.abs(wn.z)) > 0.3) {
      impact = Math.max(Math.abs(this.speed) * 0.9 * (this._wallDot(wn)), 0);
      try { this.cls.onWall?.(this, wn, impact); } catch (e) {}
    }
    if (b.landed) { const ls = b.landingSpeed ?? 0; try { this.cls.onLand?.(this, ls); } catch (e) {} if (ls > (this.cls.soak ?? 16) * (this.has('soak') ? 1.6 : 1)) impact = Math.max(impact, ls * 0.8); if (ls > 6) { this.sfx('land', { volume: Math.min(1, ls / 16), pitch: 0.7 }); this.fx('dust', null, { count: Math.min(14, ls | 0) }); if (this.ridden) this.ctx.camera?.shake?.(Math.min(0.5, ls / 40), 160); } if (this.airT > 0.9 && this.ridden) this._stunt('air', Math.round(this.airT * 10)); }
    if (b.hitCeiling) impact = Math.max(impact, pre * 0.5);
    const cs = this.cls.crashSpeed ?? 18;
    if (impact > cs && !this.invulnerable && (this._crashCd ?? 0) <= this.t) {
      this._crashCd = this.t + 0.8; this.speed *= -0.25; if (wn) { b.vel.x += wn.x * 5; b.vel.z += wn.z * 5; }
      this.fx('debris', null, { count: 8 }); this.fx('smoke', null, { count: 5 }); this.sfx('break'); if (this.ridden) this.ctx.camera?.shake?.(0.45, 280);
      this.damage(Math.max(1, Math.floor(impact / cs)));
    } else if (impact > 6 && (this._bonkCd ?? 0) <= this.t) { this._bonkCd = this.t + 0.3; this.sfx('kick', { volume: 0.5, pitch: 0.6 }); this.fx('star', this._rel(0, this.body.height * 0.5, this.body.radius, _v).clone(), { count: 3 }); }
  }
  _wallDot(wn) { const f = Math.sin(this.yaw) * wn.x + Math.cos(this.yaw) * wn.z; return clamp(-f * Math.sign(this.speed || 1), 0, 1); }
  // mass bumps between vehicles: overlap pushes apart; the lighter takes more of the shove (bumper cars bounce 2x)
  _bump(dt) {
    const r = this.body.radius; let list = null;
    try { list = this.ctx.world?.entitiesInRadius?.(this.pos, r + 2, (e) => e !== this && e.isClassVehicle && !e.kinematic && e.downT <= 0) || []; } catch (e) { list = []; }
    for (const o of list) {
      if (o.uid < this.uid && o.alwaysActive) continue; // each pair once (when both simulate)
      const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, d = Math.hypot(dx, dz), min = r + o.body.radius;
      if (d >= min || d < 1e-4 || Math.abs(o.pos.y - this.pos.y) > Math.max(this.body.height, o.body.height)) continue;
      const nx = dx / d, nz = dz / d, pen = min - d, ma = this.mass, mb = o.mass, ka = mb / (ma + mb), kb = ma / (ma + mb);
      this.pos.x -= nx * pen * ka; this.pos.z -= nz * pen * ka; o.pos.x += nx * pen * kb; o.pos.z += nz * pen * kb;
      const va = this.body.vel, vb = o.body.vel, rel = (vb.x - va.x) * nx + (vb.z - va.z) * nz;
      if (rel < 0) {
        const e = this.has('bumper') || o.has('bumper') ? 1.6 : 0.4, j = -(1 + e) * rel / (1 / ma + 1 / mb);
        va.x -= nx * j / ma; va.z -= nz * j / ma; vb.x += nx * j / mb; vb.z += nz * j / mb;
        for (const q of [this, o]) { const [f] = localVel(q.body.vel, q.yaw); q.speed = f; }
        if (-rel > 3) { this.sfx('bounce', { pitch: 0.7 }); this.fx('star', _v.set((this.pos.x + o.pos.x) / 2, this.pos.y + 0.8, (this.pos.z + o.pos.z) / 2).clone(), { count: 4 }); }
      }
    }
  }
  // driving into enemies: blunt knock scaled by mass; mass >= 8 crushes small ones
  _ram(ctx, spd) {
    const t = ctx.time ?? this.t, r = this.body.radius + 0.5;
    const list = ctx.world?.entitiesInRadius?.(this.pos, r, (e) => e.isEnemy && !e.dead && !e.dying) || [];
    if (!list.length) return; const m = (this._rams ||= new Map()); let n = 0;
    for (const e of list) {
      if (e.noContact||!touches(this,e)||(m.get(e) ?? -1) > t) continue; m.set(e, t + 0.6); n++;
      const d = new THREE.Vector3(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z); if (d.lengthSq() < 1e-4) d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); d.normalize();
      const crush = this.mass >= 8 && !e.isBoss && !e.heavy && (e.body?.height ?? 1) < this.body.height;
      try { e.onHit?.({ kind: crush ? 'crush' : 'blunt', damage: 1 + (this.mass >= 6 ? 1 : 0), knock: 6 + spd * 0.35 + this.mass * 0.5, from: ctx.player, dir: d }, ctx); } catch (err) { console.error(err); }
    }
    if (m.size > 32) for (const [k, v] of m) if (v < t) m.delete(k);
    if (n) { this.sfx('kick'); this.fx('star', null, { count: 4 }); ctx.camera?.shake?.(0.15, 120); this.speed *= this.mass >= 7 ? 0.97 : 0.85; }
  }
  // ---------------------------------------------------------------- hull
  get hull() { return Math.max(0, this.hp); }
  set hull(v) { this.hp = v; }
  damage(n = 1) {
    if (this.downT > 0 || this.invulnerable) return;
    this.hp -= n; this.invuln = 0.5; this.hitFlash?.(0.4);
    const f = this.hp / this.maxHull; if (f <= 0.3 && !this.degraded) { this.degraded = true; this.restat(); }
    try { this.ctx.events?.emit('mount', { entity: this, on: this.ridden, hull: this.hull, maxHull: this.maxHull, kind: this.isCraft ? 'craft' : 'vehicle' }); } catch (e) {}
    if (this.hp <= 0) this._wreck();
  }
  repair(n = Infinity) { this.hp = Math.min(this.maxHull, this.hp + n); if (this.hp / this.maxHull > 0.3 && this.degraded) { this.degraded = false; this.restat(); } }
  onHit(hit, ctx = this.ctx) {
    if (!hit || this.downT > 0 || this.invuln > 0 || this.rollT > 0) return false;
    const p = ctx.player, from = hit.from?.owner ?? hit.from;
    if (from === p || hit.from?.isPlayer || hit.owner === p || from === this) return false;
    this.damage(Number.isFinite(hit.damage) ? hit.damage : 1); this.sfx('clang'); this.fx('debris', null, { count: 4 });
    try { this.cls.onHurt?.(this, hit); } catch (e) {}
    return true;
  }
  onRiderHurt(n = 1) { if (this.invuln > 0 || this.rollT > 0) return true; this.damage(n); return true; }
  _hullFx(dt) {
    const f = this.hp / this.maxHull; if (f > 0.6) return;
    this._smokeT -= dt; if (this._smokeT > 0) return; this._smokeT = f <= 0.3 ? 0.08 : 0.2;
    this.fx('smoke', this._rel(0, this.body.height * 0.8, this.body.radius * 0.3, _v).clone(), { count: 1, size: 0.6 });
    if (f <= 0.3 && Math.random() < 0.4) this.fx('spark', this._rel((Math.random() - 0.5) * this.body.radius, this.body.height * 0.6, 0, _v).clone(), { count: 2 });
  }
  _wreck() {
    const ctx = this.ctx, c = this.pos.clone().setY(this.pos.y + this.body.height * 0.5);
    try { ctx.particles?.burst('fire', c, { count: 26, speed: 7, size: 1.3 }); ctx.particles?.burst('smoke', c, { count: 12 }); ctx.particles?.burst('debris', c, { count: 12 }); ctx.audio?.play('explode', { pos: this.pos }); ctx.camera?.shake?.(0.6, 420); } catch (e) {}
    const p = ctx.player;
    if (this.ridden && p) { try { p.dismount?.(true); if (p.vel) p.vel.y = 13; } catch (e) {} }
    this.downT = 4; this.object3D.visible = false; this.setCollidersEnabled(false);
    try { ctx.events?.emit('vehicle', { kind: 'destroyed', entity: this }); } catch (e) {}
    this._ruleFire('destroyed');
  }
  _respawn() { this.object3D.visible = true; this.setCollidersEnabled(true); this.hp = this.maxHull; this.degraded = false; this.restat(); this.resetHome(); }
  resetHome() {
    this.pos.copy(this.home); this.body.vel.set(0, 0, 0); this.speed = 0; this.yaw = this.homeYaw; this.pitch = 0; this.roll = 0; this.yawRate = 0; this.sinkT = 0; this.visQuat = null;
    try { this.cls.reset?.(this); } catch (e) {}
    this.fx('poof', this._rel(0, 0.5, 0, _v).clone(), { count: 10 });
  }
  _respawnCheck() {
    const ky = this.ctx.world?.killY ?? this.ctx.killY ?? -30;
    const zones = this.ctx.worldRef?.deathZones; // a rider past a side falls first, then the ride goes home
    // heights as the world has them: beside a planet, y is measured along that planet's down
    const f = this.ctx.worldRef?.gravity?.inFrame, high = (v) => (f ? _d.copy(v).applyQuaternion(f.q).y : v.y);
    if (high(this.pos) < Math.min(high(this.home) - 40, ky - 2) || (!this.ridden && zones?.wallPast(zones.worldPos(this.pos))) || !Number.isFinite(this.pos.x + this.pos.y + this.pos.z)) {
      const p = this.ctx.player; if (p && p.mounted === this && this.isCraft) { /* fliers keep the rider */ }
      if (this.respawnMode === 'never') { this._wreck(); return; }
      this.resetHome();
    }
  }
  // ---------------------------------------------------------------- shared verbs
  horn() {
    if ((this._hornCd ?? 0) > this.t) return; this._hornCd = this.t + 1.2;
    if (this.ctx.garage?.riding === this) { try { this.ctx.garage.honk(this, this._ga?.setup?.horn || 'classic'); } catch (e) {} } else this.sfx(this.rec.horn || 'whistle', { pitch: this.rec.hornPitch ?? 0.7 });
    this.fx('ring', this._rel(0, this.body.height * 0.6, 0, _v).clone(), { size: 4 });
    for (const e of this.ctx.world?.entitiesInRadius?.(this.pos, 5, (e) => e.isEnemy && !e.dead && !e.dying) || []) {
      const d = _d.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); d.normalize();
      if (e.body?.vel && !e.heavy && !e.isBoss) { e.body.vel.x = d.x * 9; e.body.vel.z = d.z * 9; e.body.vel.y = Math.max(e.body.vel.y, 5); e.body.grounded = false; if ('knockT' in e) e.knockT = 0.4; }
    }
    try { this.ctx.events?.emit('vehicle', { kind: 'honk', entity: this }); } catch (e) {}
  }
  // fire a projectile from a local mount point toward a world direction (combat.fire, aim service convergence for craft)
  shoot(projId, mount, dir, o = {}) {
    if (!this.allowWeapons) return null;
    const ctx = this.ctx, from = rotOffset(mount, this.yaw, this.pitch, this.roll, new THREE.Vector3(), this.visQuat).add(this.pos);
    const d = dir.clone().normalize(); let e = null;
    const pj = getProjectile(projId), speed = (pj?.speed ?? 30) * (o.speedMul ?? 1);
    if (o.converge !== false && this.isCraft) {
      const aim = getAim(ctx);
      const target = interceptPoint(from, d, this.lockTarget, speed, _cv) || aim?.craftConverge(this, d, _cv);
      if (target && aim) aim.shotDir(from, target, speed, pj?.gravity || 0, d);
      else if (target) d.copy(target).sub(from).normalize();
    }
    try {
      if (ctx.combat?.fire) e = ctx.combat.fire(projId, { from, dir: d, owner: ctx.player, speedMul: o.speedMul ?? 1, aimed: true });
      else e = ctx.spawn?.(projId, { pos: [from.x, from.y, from.z], yawRad: Math.atan2(d.x, d.z), vel: [d.x * speed, d.y * speed, d.z * speed], owner: ctx.player });
    } catch (err) { console.error(err); }
    if (e) { e.spawner = this; if (e.owner == null) e.owner = ctx.player; }
    this.fx('muzzle', from, { count: 2, color: o.color ?? 0xffe08a });
    try { ctx.events?.emit('craftFire', { craft: this }); } catch (er) {}
    return e;
  }
  _stunt(kind, pts) { if (!(pts > 0)) return; this.stunt += pts; try { this.ctx.events?.emit('vehicle', { kind: 'stuntScored', entity: this, stunt: kind, points: pts }); } catch (e) {} this._ruleFire('stuntScored'); }
  _ruleFire(name) { try { const n = this.part.props?.name; if (this.ctx.rules?.fire) this.ctx.rules.fire('vehicle_' + name, { entity: this, name: n, _internal: true }); } catch (e) {} }
  onRuleAction(verb, args = {}, ctx = this.ctx) {
    const p = ctx.player;
    switch (verb) {
      case 'lock': this.locked = true; if (this.ridden) p?.dismount?.(); return true;
      case 'unlock': this.locked = false; return true;
      case 'refuel': this.fuel = this.fuelMax; return true;
      case 'repair': case 'heal': this.repair(); this.fx('sparkle', null, { count: 10 }); return true;
      case 'destroy': this._wreck(); return true;
      case 'eject': if (this.ridden) { p.dismount?.(); if (p.vel) p.vel.y = 14; } return true;
      case 'honk': this.horn(); return true;
      case 'setDriver': this.setDriver(args.value || args.text || 'path', args.target || args.track || this.part.props?.track); return true;
      default: return false;
    }
  }
  // ---------------------------------------------------------------- rider seat + visuals
  seatRider() {
    const p = this.ctx.player; if (!p) return;
    const s = this.seatOffset, out = rotOffset([s[0], s[1] + this.visLift, s[2]], this.yaw + this.visYaw, this.pitch, this.roll, _w, this.visQuat);
    p.pos.copy(this.pos).add(out); if (p.vel) p.vel.copy(this.body.vel); p.yaw = this.yaw + (this.seatYaw || 0) + (this.cls.seatFollowsVisYaw ? this.visYaw : 0);
    // upside down in a loop: the pilot model cannot roll, so it tucks into the cockpit (hidden) until level again
    if (p.model?.root) { const inv = !this.hidePlayer && (this.visQuat ? _v.set(0, 1, 0).applyQuaternion(this.visQuat).y < 0.2 : (Math.abs(this.roll) > 1.25 || Math.abs(this.pitch) > 1.3)); p.model.root.visible = !this.hidePlayer && !inv; }
  }
  _visual(dt, inp) {
    const v = this.vis;
    if (v) {
      if (this.visQuat) v.quaternion.copy(this.visQuat);
      else { v.rotation.order = 'YXZ'; v.rotation.set(this.pitch, this.visYaw, this.roll + this.lean); }
      if (this.visLift || v.position.y) v.position.y = this.visLift;
    }
    const N = this.nodes, sp = this.speed;
    if (N.wheels.length) { const w = sp / Math.max(0.1, this.wheelR) * dt; for (const n of N.wheels) n.rotation.x += w; }
    if (N.steer.length) { for (const n of N.steer) n.rotation.y = this.steer * 0.45; }
    const spin = (this.ridden || this._ai ? 1 : 0.15) * (0.4 + Math.abs(this.throttle));
    if (N.rotor) N.rotor.rotation.y += dt * 30 * spin;
    if (N.prop) N.prop.rotation.z += dt * 40 * spin;
    if (N.flame) { const on = (this.ridden || this._ai) && this.throttle > 0.4; N.flame.visible = on; if (on) N.flame.scale.set(1, 0.7 + Math.random() * 0.6 * this.throttle, 1); }
    if (N.thrust) { const k = 0.5 + Math.abs(this.throttle) * 0.8 + (this.boostT > 0 ? 0.5 : 0); N.thrust.scale.setScalar(k); }
    if (N.legs.length) { const ph = this.gaitPh ?? 0, amp = this.gaitAmp ?? 0; for (const L of N.legs) L.o.rotation.x = L.x0 + Math.sin(ph + L.ph) * amp; }
    try { this.cls.visual?.(this, dt, inp); } catch (e) {}
  }
  pt(x, y, z) { return this._rel(x, y, z, new THREE.Vector3()); }
  _rel(x, y, z, out) { return rotOffset([x, y, z], this.yaw, this.pitch, this.roll, out, this.visQuat).add(this.pos); }
  sfx(name, o = {}) { try { this.ctx.audio?.play(name, { pos: this.pos, ...o }); } catch (e) {} }
  fx(kind, pos, o = {}) { try { this.ctx.particles?.burst(kind, pos || this.pos.clone(), o); } catch (e) {} }
  engine(dt, pitch, vol = 0.32) { this._engT = (this._engT ?? 0) - dt; if ((this.ridden || this._ai) && this._engT <= 0) { this._engT = 0.3; this.sfx(this.cls.engineSound || 'engine', { pitch, volume: vol }); } }
  // ---------------------------------------------------------------- HUD (hud.js) and editor helpers
  hudState() {
    const S = this.S, g = this.cls.gauge?.(this) || this.gauge;
    return { label: this.rec.label, cls: this.cls.label, speed: Math.hypot(this.body.vel.x, this.body.vel.z, this.isCraft ? this.body.vel.y : 0), top: S.top,
      hull: this.hull, maxHull: this.maxHull, gauge: g, fuel: this.fuelMax < Infinity ? this.fuel / this.fuelMax : null, hints: this.cls.hints?.(this) || [], boost: this.boostT > 0 };
  }
  rideHint() { return (this.cls.hints?.(this) || []).map(([a, l]) => [a, l]); }
  get alive_() { return this.alive; }
}
const pressed1 = (inp, k) => !!inp?.[k]?.pressed;

// per-entity environment adapter passed to the class steps (cheap closures over ctx.world)
function makeEnv(v) {
  const ctx = v.ctx; const W = () => ctx.world;
  const env = {
    ctx, dt: 1 / 60, g: 40, camYaw: 0, live: false,
    ground(x, z, yFrom, drop = 3, opts) { try { return W()?.groundAt?.(x, z, yFrom, drop, opts) || null; } catch (e) { return null; } },
    water(pos, above = 1) { try { return W()?.waterAt?.(pos, above) || null; } catch (e) { return null; } },
    surface(b = v.body) {
      if (v.wet) return 'water';
      const id = b.grounded ? surfaceIdOf(b.groundCollider) : 'air';
      return id;
    },
    grip(id) { const base = SURFACES[id] || SURFACES.road, t = v.rec.surfaces?.[id] || v.cls.surfaces?.[id]; return { grip: base.grip * (t?.grip ?? 1), drag: base.drag * (t?.drag ?? 1), speed: t?.speed ?? 1 }; },
    // wind: level settings.wind [x, z] (m/s) or a gentle default; altitude bands rotate it (airships steer by height)
    wind(y = 0) {
      const s = ctx._vhWind || ctx.settings?.wind || ctx.level?.settings?.wind, wx = Array.isArray(s) ? +s[0] || 0 : 4, wz = Array.isArray(s) ? +s[1] || 0 : 1.5;
      const band = Math.floor(Math.max(0, y - (v.home.y || 0)) / 8), a = band * 1.1, c = Math.cos(a), sn = Math.sin(a);
      return { x: wx * c + wz * sn, z: -wx * sn + wz * c, band };
    },
    near(r, filter) { try { return W()?.entitiesInRadius?.(v.pos, r, filter) || []; } catch (e) { return []; } },
    lift(pos) { // thermals / fans / updraft volumes: upward m/s at pos
      let up = 0;
      if (ctx._vhLifts) for (const e of ctx._vhLifts) { if (e.alive === false || e._removed) { ctx._vhLifts.delete(e); continue; } up = Math.max(up, e.liftAt(pos) || 0); }
      for (const e of env.near(14, (e) => (e.liftAt && !ctx._vhLifts?.has(e)) || isFan(e))) {
        if (e.liftAt) { up = Math.max(up, e.liftAt(pos) || 0); continue; }
        const dy = pos.y - e.pos.y, H = e.height ?? 8; if (dy > -0.5 && dy < H + 4 && Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z) < (e.r ?? 1.3) + 0.8) up = Math.max(up, (e.strength ?? 12) * 0.8 * clamp(1 - dy / (H + 4), 0.25, 1));
      }
      return up;
    },
  };
  return env;
}
