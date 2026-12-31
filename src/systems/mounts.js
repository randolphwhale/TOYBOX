import {riddenHeight} from '../play/player/sockets.js';
import {rideRecord} from '../systems/tuning.js';
// S3 Engine & travel owns. Rideable creatures from defineMount (systems/api.js).
// Mountable contract (PLAN.md + PLAN2 3d): mountable, seatOffset, seatYaw, riderPose, usesJump, usesAttack, allowLoadout,
// protectsPlayer, hidePlayer, drive(input, dt, ctx), onMount(player), onDismount(player).
// Riding (camera-relative steering, turn at gait.turn rad/s):
//   stick magnitude picks the gait (walk -> run); crouch HELD while moving = sprint (gait.run x gait.sprint (1.45)) that drains
//   stamina (mount.stamina 0..mount.maxStamina (100), regen after 0.6 s; empty = exhausted until 35). In water crouch dives.
//   jump: ground jump (jump.vel), jump.airJumps extra jumps, jump.flap flaps (wings), hold jump while falling = glide
//   (jump.glide). swim 'surface' floats on top, 'dive' swims under water (crouch = down, jump = up), 'none' wades slowly.
//   attack (usesAttack when spec.ability exists): spec.ability is a function(mount, ctx) or one of the built-ins
//   'bite' | 'charge' | 'stomp' | 'tongue' (cooldown spec.abilityCd). Landing on an enemy stomps it.
//   Mounts without an ability get a short buck-kick (big ones a stomp), so attack never dismounts. Abilities that change the
//   mount's velocity (dash / surge) keep that momentum for 0.6 s. Riding into enemies faster than ~walk speed tramples them
//   (blunt 1, 0.6 s per enemy). spec.waterWalk (default: tags include 'water') gallops across water while moving.
//   spec.hop = {vel, rest}: it cannot walk (w: "you can't walk normally and can only jump"). A direction makes it turn on the spot and hop
//   that way again and again, resting `rest` seconds between hops; jump is the big leap. Levels made in legacy keep the walk.
//   spec.flapVel (default jump.vel x 0.95) is the upward speed of each wing flap.
// Wild mounts (spec.wild or part.props.wild): wander around home; ride one for 2 s (it bucks) to tame it.
// Whistle (input.whistle: B / pad R3 / touch CALL): the last mount you rode runs to you (teleports if > 50 m).
// HUD: mount.stamina, mount.maxStamina, mount.sprinting, mount.exhausted, mount.tamed, mount.tameT (0..2 while taming).
// Rig animation by object names in the mesh: 'legFL','legFR','legBL','legBR' (quadruped) or 'legL','legR' (biped) pivot
// groups swing on X; 'wingL','wingR' flap on Z; 'head' bobs, 'tail' sways, 'body' bobs. buildQuadruped / buildBiped /
// buildWings below create such rigs (used by _base/travel.js; franchise streams may reuse them).
import * as THREE from 'three';
import { Actor } from '../play/Actor.js';
import { madeInLegacy } from './pieceEra.js';
import { angleApproach, approach, clamp, wrapAngle } from '../core/math.js';
import { migratedFor, createVehicle } from './vehicles/registry.js'; // W3-01: legacy ids rebuilt on a vehicle class

// ------------------------------------------------------------------ rig builders (kit = meshkit, colours hex)
// Leg pivot group at hip height `h`, leg hanging down to y=0 (local), foot slightly wider.
export function legPivot(kit, name, x, h, z, r, color, footColor) {
  const g = kit.group(); g.name = name; g.position.set(x, h, z);
  const leg = kit.cyl(r * 0.85, r, h, color, 8); leg.position.y = -h; g.add(leg);
  const foot = kit.cyl(r * 1.25, r * 1.35, Math.min(0.14, h * 0.18), footColor ?? color, 8); foot.position.y = -h; g.add(foot);
  return g;
}
// o: {len, wid, hgt (body thickness), legH, legR, color, belly, dark, head:{r, at:[y,z], snout, ears, horn, mane}, tail, neck}
export function buildQuadruped(kit, o = {}) {
  const len = o.len ?? 1.6, wid = o.wid ?? 0.7, th = o.hgt ?? 0.7, legH = o.legH ?? 0.8, legR = o.legR ?? 0.11;
  const c = o.color ?? 0xb57a43, dark = o.dark ?? 0x5a3a22, belly = o.belly ?? c;
  const root = kit.group();
  const body = kit.group(); body.name = 'body'; body.position.y = legH; root.add(body);
  const torso = kit.roundedBox(wid, th, len, Math.min(wid, th) * 0.45, c); body.add(torso);
  if (belly !== c) { const b = kit.roundedBox(wid * 0.8, th * 0.35, len * 0.8, th * 0.15, belly); b.position.y = -0.02; body.add(b); }
  // neck + head
  const hd = o.head || {}; const hr = hd.r ?? th * 0.42;
  const head = kit.group(); head.name = 'head';
  head.position.set(0, th * (hd.y ?? 1.25), len * 0.5 + (hd.z ?? 0.05));
  if (o.neck !== false) { const nk = kit.cyl(hr * 0.55, hr * 0.7, th * (hd.y ?? 1.25) * 0.8, c, 10); nk.rotation.x = 0.5; nk.position.set(0, th * 0.4, len * 0.42); body.add(nk); }
  const skull = kit.roundedBox(hr * 1.4, hr * 1.4, hr * 1.6, hr * 0.5, c); skull.position.y = -hr * 0.7; head.add(skull);
  if (hd.snout !== false) { const sn = kit.roundedBox(hr * 1.0, hr * 0.8, hr * 1.1, hr * 0.3, hd.snoutColor ?? belly); sn.position.set(0, -hr * 0.75, hr * 1.1); head.add(sn); }
  const eyes = kit.eyes(hr * 0.28, hr * 0.5); eyes.position.set(0, hr * 0.3, hr * 0.78); head.add(eyes);
  if (hd.ears) for (const sx of [-1, 1]) { const e = kit.cone(hr * 0.25, hr * 0.7, hd.earColor ?? c, 6); e.position.set(sx * hr * 0.45, hr * 0.6, -hr * 0.2); e.rotation.z = -sx * 0.25; head.add(e); }
  if (hd.horn) { const h = kit.cone(hr * 0.22, hr * 0.9, hd.horn, 8); h.position.set(0, hr * 0.6, hr * 0.5); h.rotation.x = 0.5; head.add(h); }
  if (hd.mane) { const m = kit.roundedBox(hr * 0.35, th * 0.9, len * 0.45, 0.05, hd.mane); m.position.set(0, th * 0.55, len * 0.25); body.add(m); }
  body.add(head);
  // tail
  if (o.tail !== false) {
    const t = kit.group(); t.name = 'tail'; t.position.set(0, th * 0.75, -len * 0.5);
    const tl = o.tail?.len ?? 0.6; const tm = kit.cone(o.tail?.r ?? 0.1, tl, o.tail?.color ?? dark, 8); tm.rotation.x = -(o.tail?.angle ?? 2.3); t.add(tm);
    body.add(t);
  }
  // legs (pivots on the root so the body bob doesn't stretch them)
  const lx = wid * 0.32, lz = len * 0.34;
  root.add(legPivot(kit, 'legFL', -lx, legH + th * 0.2, lz, legR, c, dark), legPivot(kit, 'legFR', lx, legH + th * 0.2, lz, legR, c, dark),
    legPivot(kit, 'legBL', -lx, legH + th * 0.2, -lz, legR, c, dark), legPivot(kit, 'legBR', lx, legH + th * 0.2, -lz, legR, c, dark));
  if (o.saddle !== false) { const s = kit.roundedBox(wid * 0.9, 0.12, len * 0.32, 0.05, o.saddle ?? 0x8a2a2a); s.position.set(0, th, -0.05); body.add(s); }
  return root;
}
// two-legged runner / bird: o: {bodyR, legH, color, leg, neckLen, beak, crest, tailFan}
export function buildBiped(kit, o = {}) {
  const br = o.bodyR ?? 0.5, legH = o.legH ?? 1.0, c = o.color ?? 0xd8c8a8, lc = o.leg ?? 0xf0a030;
  const root = kit.group();
  const body = kit.group(); body.name = 'body'; body.position.y = legH; root.add(body);
  const torso = kit.sphere(br, c); torso.scale.set(1, 0.85, 1.25); torso.position.y = -br * 0.3; body.add(torso);
  const nl = o.neckLen ?? br * 1.6;
  const neck = kit.cyl(br * 0.16, br * 0.22, nl, o.neckColor ?? c, 8); neck.position.set(0, br * 0.6, br * 0.75); neck.rotation.x = 0.25; body.add(neck);
  const head = kit.group(); head.name = 'head'; head.position.set(0, br * 0.6 + nl, br * 0.95);
  const sk = kit.sphere(br * 0.32, o.headColor ?? c); sk.position.y = -br * 0.2; head.add(sk);
  const beak = kit.cone(br * 0.14, br * 0.5, o.beak ?? 0xffb020, 8); beak.rotation.x = Math.PI / 2; beak.position.set(0, br * 0.1, br * 0.3); head.add(beak);
  const eyes = kit.eyes(br * 0.1, br * 0.15); eyes.position.set(0, br * 0.18, br * 0.22); head.add(eyes);
  if (o.crest) { for (let i = 0; i < 3; i++) { const f = kit.cone(br * 0.07, br * 0.45, o.crest, 6); f.position.set(0, br * 0.32, -br * 0.05 - i * br * 0.1); f.rotation.x = -0.5 - i * 0.25; head.add(f); } }
  body.add(head);
  const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, -br * 0.1, -br * 1.1);
  for (let i = -1; i <= 1; i++) { const f = kit.cone(br * 0.18, br * 0.9, o.tailFan ?? c, 6); f.rotation.x = -2.0; f.rotation.z = i * 0.35; tail.add(f); }
  body.add(tail);
  const lr = o.legR ?? br * 0.09;
  root.add(legPivot(kit, 'legL', -br * 0.4, legH, 0, lr, lc, lc), legPivot(kit, 'legR', br * 0.4, legH, 0, lr, lc, lc));
  if (o.saddle !== false) { const s = kit.roundedBox(br * 1.1, 0.1, br * 0.9, 0.04, o.saddle ?? 0x3a6ad0); s.position.set(0, br * 0.48, -br * 0.1); body.add(s); }
  return root;
}
// pair of wings attached to `parent` (pivot groups 'wingL' / 'wingR' flapping on Z); span = one wing length
export function buildWings(kit, parent, o = {}) {
  const span = o.span ?? 1.2, chord = o.chord ?? 0.6, c = o.color ?? 0xffffff, tip = o.tip ?? c;
  for (const sx of [-1, 1]) {
    const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(sx * (o.x ?? 0.35), o.y ?? 0, o.z ?? 0);
    const a = kit.roundedBox(span, 0.08, chord, 0.03, c); a.position.set(sx * span * 0.5, 0, 0); w.add(a);
    const b = kit.roundedBox(span * 0.55, 0.06, chord * 0.75, 0.03, tip); b.position.set(sx * span * 1.1, 0, -chord * 0.1); w.add(b);
    w.userData.side = sx; parent.add(w);
  }
  return parent;
}

export function mountMesh(rec, kit, part) {
  if (typeof rec.buildMesh === 'function') { try { const m = rec.buildMesh(kit, part); if (m) return m; } catch (e) { console.error('[mount buildMesh ' + rec.id + ']', e); } }
  const r = rec.radius, h = rec.height;
  return buildQuadruped(kit, { len: r * 2.2, wid: r * 0.9, hgt: h * 0.35, legH: h * 0.45, color: rec.color ?? 0xb57a43 });
}

const _w = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0);
const ABILITIES = {
  // default for mounts without an ability: a short forward buck-kick
  kick(m, ctx) {
    const f = _d.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    const o = _p.copy(m.pos).addScaledVector(f, m.body.radius * 0.5);
    const hit = { kind: 'blunt', damage: 1, knock: 9, from: ctx.player };
    if (ctx.combat?.meleeArc) ctx.combat.meleeArc(o, m.yaw, { range: m.body.radius + 1.3, arcDeg: 80, height: m.body.height + 0.4, hit, owner: m });
    else for (const e of m._enemiesNear(m.body.radius + 1.3)) e.onHit?.({ ...hit, dir: f.clone() }, ctx);
    m._snapT = 0.25; m.poke?.(0.15); m.sfx('kick', { pitch: 0.8 }); m.fx('dust', o.clone(), { count: 5 });
    return 0.5;
  },
  bite(m, ctx) {
    const f = _d.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    const o = _p.copy(m.pos).addScaledVector(f, m.body.radius * 0.6);
    const hit = { kind: 'slash', damage: m.rec.biteDamage ?? 2, knock: 7, from: ctx.player };
    if (ctx.combat?.meleeArc) ctx.combat.meleeArc(o, m.yaw, { range: m.body.radius + 1.6, arcDeg: 90, height: m.body.height + 0.5, hit, owner: m });
    else for (const e of m._enemiesNear(m.body.radius + 1.6)) e.onHit?.({ ...hit, dir: f.clone() }, ctx);
    m._snapT = 0.25; m.sfx('roar', { pitch: 1.6 }); m.fx('slashArc', o.clone().setY(m.pos.y + m.body.height * 0.7), { count: 4 });
    return 0.45;
  },
  charge(m) { m.chargeT = 0.9; m._charged.clear(); m.sfx('gallop'); m.sfx('roar', { pitch: 0.8 }); return 2.2; },
  stomp(m, ctx) {
    if (!m.body.grounded) { m.body.vel.y = -22; m._slam = true; return 0.6; }
    m._doStomp(ctx); return 1.2;
  },
  tongue(m, ctx) {
    // frog tongue: grabs the nearest enemy (or prop) in front within 6 m
    const f = _d.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)); let best = null, bd = 6.5;
    for (const e of ctx.world?.entitiesInRadius?.(m.pos, 6.5, (e) => e.isActor && !e.dead && !e.dying && e !== m && !e.isProjectile && (e.isEnemy || e.isProp)) || []) {
      _w.set(e.pos.x - m.pos.x, 0, e.pos.z - m.pos.z); const d = _w.length(); if (d < 0.01) continue;
      if (_w.dot(f) / d < 0.6) continue; if (d < bd) { bd = d; best = e; }
    }
    m._tongueT = 0.3;
    if (best) m._tongueTip = best.pos.clone().setY(best.pos.y + (best.centerY ?? 0.55));
    else m._tongueTip = null;
    if (best) { if (best.isEnemy) best.onHit?.({ kind: 'blunt', damage: 2, knock: 9, from: ctx.player, dir: f.clone().negate() }, ctx); else best.impulse?.(f.clone().multiplyScalar(-8).setY(4), m); }
    m.sfx('whoosh', { pitch: 1.8 });
    return 0.6;
  },
};

export class Mount extends Actor {
  constructor(part, ctx, rec) {
    // W3-01: an id listed in a defineVehicle `was` drives on its vehicle class (keeps this record's mesh, seat and size)
    if (migratedFor(rec?.id)) { const e = createVehicle(rec.id, part, ctx, { seat: rec.seat || [0, (rec.height ?? 1) * 0.75, 0], body: { radius: rec.radius, height: rec.height }, legacy: rec }); if (e) return e; }
    rec=rideRecord(part,rec,false);
    super(part, ctx, { radius: rec.radius, height: rec.height, gravity: rec.gravity ?? 40, hp: Infinity, stompable: false, contactDamage: 0 });
    this.rec = rec; this.isMount = true; this.mountable = true; this.noContact = true;
    this.seatOffset = rec.seat || [0, rec.height * 0.75, 0]; this.seatYaw = 0; this.riderPose = rec.riderPose || 'ride';
    this.hop = rec.hop && !madeInLegacy(ctx.level) ? rec.hop : null; this._restT = 0; this._leapT = 0; this._wading = false;
    this.usesJump = true; this.allowLoadout = !!rec.allowLoadout; this.protectsPlayer = !!rec.protectsPlayer; this.hidePlayer = !!rec.hidePlayer;
    this.ability = typeof rec.ability === 'function' ? rec.ability : ABILITIES[rec.ability] || (rec.height >= 2.2 || rec.radius >= 1 ? ABILITIES.stomp : ABILITIES.kick);
    this.usesAttack = true; // attack always belongs to the mount (never falls through to action = dismount)
    this.waterWalk = rec.waterWalk ?? ((rec.tags || []).includes('water') && rec.swim !== 'dive'); this._momT = 0; this._trample = new Map();
    this.rider = null; this.inp = null; this.speed = 0; this.airJumps = 0; this.flaps = 0; this.home = this.pos.clone(); this.homeYaw = this.yaw; this.wanderT = 0; this.wanderYaw = null;
    this.body.stepHeight = Math.max(0.5, rec.height * 0.35);
    this.wild = !!(part.props?.wild ?? rec.wild); this.tamed = !this.wild; this.tameT = 0;
    this.maxStamina = rec.stamina ?? 100; this.stamina = this.maxStamina; this.exhausted = false; this.sprinting = false; this._stDelay = 0;
    this.abilityCd = 0; this.chargeT = 0; this._charged = new Set(); this.following = false; this.followT = 0;
    this.gliding = false; this.flapT = 0; this.phase = Math.random() * 6; this._stepAcc = 0; this._snapT = 0; this._tongueT = 0; this._slam = false; this._buckT = 0;
    // rig
    const o = this.object3D, n = (k) => o.getObjectByName(k) || null;
    this.rig = { silks:[n('silkL'),n('silkR')].filter(Boolean),pole:n('puntPole'),body: n('body'), head: n('head'), tail: n('tail'), wings: [n('wingL'), n('wingR')].filter(Boolean), legs: [] };
    for (const [k, ph] of [['legFL', 0], ['legBR', 0], ['legFR', Math.PI], ['legBL', Math.PI],['legM1L',Math.PI],['legM1R',0],['legM2L',0],['legM2R',Math.PI], ['legL', 0], ['legR', Math.PI]]) { const l = n(k); if (l) this.rig.legs.push({ o: l, ph, front: k.includes('F') }); }
    this._bodyY = this.rig.body ? this.rig.body.position.y : 0; this._headRX = this.rig.head ? this.rig.head.rotation.x : 0;
    if (this.rec.tongue !== false && this.rec.ability === 'tongue') {
      const t = ctx.kit.cyl(0.06, 0.06, 1, 0xff5a8a, 6); t.rotation.x = Math.PI / 2; t.visible = false; t.name = 'tongueFx';
      const head = this.rig.head;
      (head || this.rig.body || o).add(t); this._tongue = t;
      // Both models face +Z. Bounder has a separate nodding head, the paper
      // frog's muzzle is folded into its body.
      if (head) t.position.set(0, -0.06, 0.31);
      else t.position.set(0, 0.29, 0.66);
      this._tonguePad = ctx.kit.sphere(0.105, 0xff7798);
      t.add(this._tonguePad);
    }
  }
  physicsStep(dt,ctx=this.ctx) {
    if (!this.ridden || !ctx.kits?.view?.rideClearance?.(this)) return super.physicsStep(dt,ctx);
    const b=this.body;
    b.solidHeight=riddenHeight(this,ctx.player);
    try { super.physicsStep(dt,ctx); }
    finally { b.solidHeight=0; }
  }
  get ridden() { const p = this.ctx.player; return !!p && p.mounted === this; }
  get alwaysActive() { return this.following || this.ridden; }
  drive(input) { this.inp = input; }
  onMount(player) {
    this.rider = player; this.following = false;
    try { this.ctx.lastMount = this; this.ctx.audio?.play('neigh', { pos: this.pos }); this.ctx.events?.emit('mount', { entity: this, on: true, kind: 'mount' }); } catch (e) {}
    if (!this.tamed) { this.tameT = 0; try { this.ctx.game?.toast?.('Hold on! Taming...'); } catch (e) {} }
  }
  onDismount(player) { this.rider = null; this.inp = null; this.sprinting = false; this.chargeT = 0; try { this.ctx.events?.emit('mount', { entity: this, on: false, kind: 'mount' }); } catch (e) {} }
  sfx(name, o = {}) { try { this.ctx.audio?.play(name, { pos: this.pos, ...o }); } catch (e) {} }
  fx(kind, pos, o = {}) { try { this.ctx.particles?.burst(kind, pos || this.pos.clone(), o); } catch (e) {} }
  _enemiesNear(r) { return this.ctx.world?.entitiesInRadius?.(this.pos, r, (e) => e.isEnemy && !e.dead && !e.dying) || []; }
  _doStomp(ctx) {
    const r = this.rec.stompRadius ?? 3.2;
    for (const e of this.ctx.world?.entitiesInRadius?.(this.pos, r, (e) => e.isActor && !e.dead && !e.dying && e !== this && !e.isProjectile) || []) {
      const dir = new THREE.Vector3(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
      if (e.isProp) e.impulse?.(dir.clone().multiplyScalar(7).setY(6), this); else e.onHit?.({ kind: 'blunt', damage: 2, knock: 10, from: ctx.player, dir }, ctx);
    }
    this.fx('ring', this.pos.clone().setY(this.pos.y + 0.1), { size: r }); this.fx('dust', null, { count: 14, speed: 2 });
    this.sfx('pound'); ctx.camera?.shake?.(0.45, 300);
  }
  // ---------------------------------------------------------------- simulation
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    this._afterMove(dt, ctx);
    this._animate(dt);
  }
  think(dt, ctx) {
    const b = this.body, rec = this.rec, g = rec.gait, j = rec.jump;
    const water = this._waterHere();
    if (b.grounded) { this.airJumps = j.airJumps; this.flaps = j.flap; this.gliding = false; if (this._slam) { this._slam = false; this._doStomp(ctx); } }
    if (this.abilityCd > 0) this.abilityCd -= dt;
    if (this._snapT > 0) this._snapT -= dt;
    if (this._tongueT > 0) this._tongueT -= dt;
    if (this.flapT > 0) this.flapT -= dt;
    // stamina
    if (!this.sprinting) { if ((this._stDelay -= dt) <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + (rec.staminaRegen ?? 22) * dt); }
    if (this.exhausted && this.stamina > this.maxStamina * 0.35) this.exhausted = false;
    if (!this.ridden) { this._idle(dt, ctx, water); return; }
    const inp = this.inp || ctx.input || {};
    // ---- taming: a wild mount bucks for 2 s before it accepts the rider
    if (!this.tamed) {
      this.tameT += dt; this._buckT -= dt;
      if (this._buckT <= 0) { this._buckT = 0.35 + Math.random() * 0.3; this.yaw += (Math.random() - 0.5) * 2.4; if (b.grounded) { b.vel.y = 6 + Math.random() * 3; b.grounded = false; } this.sfx('neigh', { pitch: 1.2 + Math.random() * 0.3 }); }
      this.speed = this.hop && b.grounded ? 0 : approach(this.speed, g.walk, g.accel * dt);
      b.vel.x = Math.sin(this.yaw) * this.speed; b.vel.z = Math.cos(this.yaw) * this.speed;
      if (this.tameT >= (rec.tameTime ?? 2)) {
        this.tamed = true; this.wild = false;
        this.fx('sparkle', this.pos.clone().setY(this.pos.y + this.body.height), { count: 16 }); this.fx('confetti', null, { count: 14 });
        this.sfx('powerup'); try { ctx.game?.toast?.(`${rec.label} tamed!`); ctx.events?.emit('mount', { entity: this, on: true, tamed: true }); } catch (e) {}
      }
      return;
    }
    const view=ctx.kits?.view, lane=view?.rideLane?.(this);
    const m=inp.move || {x:0,z:0};
    const mag=lane ? (Math.abs(m.x)<.2 ? 0 : Math.min(1,Math.abs(m.x)*1.42))
                   : Math.min(1,Math.hypot(m.x || 0,m.z || 0));
    // ---- steering
    let facing = true;
    if (lane) {
      // Honour charge direction and braking. A reversal must not sweep the
      // rider in an arc out of the lane. Do not spend stamina on Up alone.
      const old=Math.cos(this.yaw-lane.a)<0 ? -1 : 1;
      const sign=mag>.1 && this.chargeT<=0 ? Math.sign(m.x) : old;
      if (old!==sign) this.speed*=.3;
      this.yaw=lane.a+(sign<0 ? Math.PI : 0);
    } else if (mag > 0.1 && this.chargeT <= 0) {
      const cy = ctx.camera?.yaw ?? this.yaw, fx = Math.sin(cy), fz = Math.cos(cy);
      _w.set(-fz * m.x + fx * m.z, 0, fx * m.x + fz * m.z);
      const turn = g.turn * (b.grounded || water ? 1 : 0.6) * (this.sprinting ? 0.75 : 1);
      this.yaw = angleApproach(this.yaw, Math.atan2(_w.x, _w.z), turn * dt); facing = Math.abs(wrapAngle(Math.atan2(_w.x, _w.z) - this.yaw)) < 0.6;
    }
    // ---- gait: walk -> run by stick magnitude, crouch-hold sprint with stamina (crouch dives when swimming)
    const wantSprint = !!inp.crouch?.held && !water && mag > 0.3 && !this.exhausted && this.stamina > 0;
    this.sprinting = wantSprint;
    let top = mag < 0.6 ? g.walk * (mag / 0.6) : g.walk + (g.run - g.walk) * ((mag - 0.6) / 0.4);
    if (wantSprint) {
      top = g.run * (g.sprint ?? 1.45); this.stamina -= (rec.staminaDrain ?? 28) * dt; this._stDelay = 0.6;
      if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; this.sprinting = false; this.sfx('neigh', { pitch: 0.8 }); }
    }
    if (water) top *= rec.swim === 'none' ? 0.45 : rec.swimSpeed ?? 0.85;
    if (this.chargeT > 0) { this.chargeT -= dt; top = g.run * 1.9; this._chargeHits(ctx); if (this.body.wallNormal && this.chargeT < 0.8) { this.chargeT = 0; this.fx('star', null, { count: 6 }); ctx.camera?.shake?.(0.3, 200); } }
    const accel = b.grounded || water ? g.accel : g.accel * 0.35;
    if (this._momT > 0) { this._momT -= dt; top = Math.max(top, this.speed); }
    if (this.hop && !water && this.chargeT <= 0 && this._momT <= 0) this._hopAlong(dt, mag > 0.1 ? top : 0, facing, inp.jump);
    else this.speed = approach(this.speed, this.chargeT > 0 ? top : top * (mag > 0.1 || this.chargeT > 0 ? 1 : 0), (top < this.speed ? accel * 1.4 : accel) * dt);
    b.vel.x = Math.sin(this.yaw) * this.speed; b.vel.z = Math.cos(this.yaw) * this.speed;
    // ---- jumping / flapping / gliding
    if (inp.jump?.pressed && !(this.hop && !water && this.airJumps <= 0)) {
      if (b.grounded || (water && rec.swim === 'surface')) { b.vel.y = j.vel; b.grounded = false; this.sfx('jump', { pitch: 0.8 }); this.fx('dust', null, { count: 6 }); }
      else if (water && rec.swim === 'dive') { /* handled below (swim up) */ }
      else if (this.airJumps > 0) { this.airJumps--; b.vel.y = j.vel * 0.9; this.fx('poof', null, { count: 6 }); this.sfx('jump2'); }
      else if (this.flaps > 0) { this.flaps--; b.vel.y = Math.max(b.vel.y, j.flapVel ?? rec.flapVel ?? j.vel * 0.95); this.speed = Math.max(this.speed, g.run * 0.7); this.flapT = 0.35; this.sfx('whoosh', { pitch: 1.1 }); this.fx('poof', null, { count: 4, color: 0xffffff }); }
    }
    this.gliding = !!(j.glide && inp.jump?.held && !b.grounded && !water && b.vel.y < -(rec.glideFall ?? 2.2));
    if (this.gliding) { b.vel.y = -(rec.glideFall ?? 2.2); this.speed = approach(Math.max(this.speed, g.run * 0.8), g.run * 1.1, 4 * dt); }
    // ---- swimming (waterWalk mounts gallop across the surface while moving fast)
    if (water && this.waterWalk && this.speed > g.walk * 0.8 && this.pos.y > water.surfaceY - 0.6) {
      if (this.pos.y < water.surfaceY) this.pos.y = approach(this.pos.y, water.surfaceY, 6 * dt);
      if (this.pos.y <= water.surfaceY + 0.05 && b.vel.y <= 0) { b.vel.y = this.gravity * 0.25 * (ctx.gravityScale ?? 1) * dt; this.airJumps = j.airJumps; this.flaps = j.flap; this.gliding = false; }
      if (Math.random() < dt * 10) this.fx('splash', _p.set(this.pos.x, water.surfaceY, this.pos.z), { count: 2, size: 0.5 });
    } else if (water) this._swim(dt, inp, water);
    // ---- landing on enemies stomps them
    if (b.vel.y < -3) this._stompCheck(ctx);
    else if (this.speed > Math.max(4, g.walk * 1.15) && this.chargeT <= 0) this._trampleCheck(ctx);
    // ---- ability
    if (inp.attack?.pressed && this.ability && this.abilityCd <= 0) {
      const vx0 = b.vel.x, vz0 = b.vel.z;
      let cd = rec.abilityCd ?? 0.8; try { const r = this.ability(this, ctx); if (Number.isFinite(r)) cd = rec.abilityCd ?? r; } catch (e) { console.error('[mount ability ' + rec.id + ']', e); }
      this.abilityCd = cd;
      // abilities that push the mount (dash / surge) keep their momentum: velocity changes become speed + heading
      if (Math.abs(b.vel.x - vx0) + Math.abs(b.vel.z - vz0) > 0.5) { const hs = Math.hypot(b.vel.x, b.vel.z); if (hs > 0.5) { this.yaw = Math.atan2(b.vel.x, b.vel.z); this.speed = hs; this._momT = 0.6; } }
    }
    if (lane) {
      const drift=view.rideDepthSpeed(this,lane) - (b.vel.x*lane.cx + b.vel.z*lane.cz);
      b.vel.x+=drift*lane.cx;
      b.vel.z+=drift*lane.cz;
    }
  }
  // the water it swims in. A hopper in water too shallow to float in stands on the bottom and hops
  _waterHere() {
    const b = this.body, w = b.water && !this.ignoreWater ? b.water : null; if (!this.hop) return w;
    const deep = !!w && w.surfaceY - this.pos.y > b.height * 0.6;
    if (deep || !w && b.grounded) this._wading = false; else if (w && b.grounded) this._wading = true;
    return this._wading ? null : w;
  }
  // a hopper on land: no speed while its feet are down, a hop when it is asked to go somewhere, a leap when jump is pressed (or was, just before landing)
  _hopAlong(dt, top, facing, jump) {
    const b = this.body, h = this.hop, up = (v) => { b.vel.y = v; b.grounded = false; this.speed = top; this._restT = h.rest; this._leapT = 0; };
    this._leapT = jump?.pressed ? 0.25 : this._leapT - dt;
    if (!b.grounded) { this.speed = approach(this.speed, top, this.rec.gait.accel * 0.35 * dt); return; }
    this.speed = 0; this._restT -= dt;
    if (this._leapT > 0) { up(this.rec.jump.vel); this.sfx('jump', { pitch: 0.8 }); this.fx('dust', null, { count: 6 }); }
    else if (top > 0 && facing && this._restT <= 0) { up(h.vel); this.sfx('jump', { pitch: 1.2, volume: 0.25 }); }
  }
  _swim(dt, inp, water) {
    const b = this.body, rec = this.rec;
    const surfY = water.surfaceY, float = surfY - this.body.height * (rec.floatDepth ?? 0.45);
    if (rec.swim === 'dive') {
      const want = inp.crouch?.held ? -4 : inp.jump?.held ? 4 : 0;
      // neutral buoyancy below the surface; at the surface behave like 'surface'
      if (want === 0 && this.pos.y > float - 0.2) b.vel.y = approach(b.vel.y, (float - this.pos.y) * 4, 30 * dt);
      else b.vel.y = approach(b.vel.y, want, 20 * dt);
      b.vel.y += this.gravity * 0.25 * dt; // cancel Actor's water gravity
      if (this.pos.y > float + 0.05 && want > 0 && inp.jump?.pressed) { b.vel.y = rec.jump.vel * 0.8; } // breach
    } else {
      // surface / none: spring to floating depth
      if (this.pos.y < float + 0.3 || b.vel.y < 0) { b.vel.y = approach(b.vel.y, (float - this.pos.y) * 5, 40 * dt); b.vel.y += this.gravity * 0.25 * dt; }
    }
    if (Math.random() < dt * Math.min(4, this.speed)) this.fx('splash', _p.set(this.pos.x, surfY, this.pos.z), { count: 3, size: 0.6 });
  }
  _stompCheck(ctx) {
    const b = this.body;
    const list = ctx.world?.entitiesInRadius?.(this.pos, b.radius + 0.4, (e) => e.isEnemy && !e.dead && !e.dying) || [];
    for (const e of list) {
      const top = e.pos.y + (e.body?.height ?? 1);
      if (this.pos.y < top - 0.6 || this.pos.y > top + 0.5) continue;
      try { e.onHit?.({ kind: 'stomp', from: ctx.player, dir: new THREE.Vector3(0, -1, 0) }, ctx); } catch (err) { console.error(err); }
      b.vel.y = this.rec.jump.vel * 0.7; this.airJumps = Math.max(this.airJumps, this.rec.jump.airJumps); this.sfx('stomp');
      break;
    }
  }
  // riding into enemies at speed bowls them over (so the rider is not hurt by every touch); 0.6 s per-enemy cooldown
  _trampleCheck(ctx) {
    const f = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), t = ctx.time ?? 0;
    const o = _p.copy(this.pos).addScaledVector(f, this.body.radius * 0.6);
    const list = ctx.world?.entitiesInRadius?.(o, this.body.radius + 0.7, (e) => e.isEnemy && !e.dead && !e.dying) || [];
    for (const e of list) {
      if ((this._trample.get(e) ?? -1) > t) continue; this._trample.set(e, t + 0.6);
      if (this._trample.size > 32) for (const [k, v] of this._trample) if (v < t) this._trample.delete(k);
      try { e.onHit?.({ kind: 'blunt', damage: 1, knock: 6 + this.speed * 0.4, from: ctx.player, dir: f.clone() }, ctx); } catch (err) { console.error(err); }
      this.sfx('kick', { volume: 0.6 }); this.fx('star', e.pos.clone().setY(e.pos.y + 0.8), { count: 3 });
    }
  }
  _chargeHits(ctx) {
    const f = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const o = _p.copy(this.pos).addScaledVector(f, this.body.radius);
    for (const e of ctx.world?.entitiesInRadius?.(o, this.body.radius + 0.6, (e) => e.isActor && e !== this && !e.dead && !e.dying && !e.isProjectile) || []) {
      if (this._charged.has(e)) continue; this._charged.add(e);
      if (e.isProp) e.impulse?.(f.clone().multiplyScalar(12).setY(5), this); else e.onHit?.({ kind: 'blunt', damage: 3, knock: 14, from: ctx.player, dir: f.clone() }, ctx);
      this.sfx('kick'); ctx.camera?.shake?.(0.25, 150);
    }
    // crumbly / breakable parts in the way
    for (const e of ctx.world?.entitiesInRadius?.(o, this.body.radius + 0.4, (e) => !e.isActor && (e.breakable || e.crumble || /crate|crumble|brick/.test(e.part?.type || ''))) || []) {
      if (this._charged.has(e)) continue; this._charged.add(e);
      try { e.onHit?.({ kind: 'crush', damage: 3, from: ctx.player, dir: f.clone() }, ctx); } catch (err) {}
    }
    if (Math.random() < 0.5) this.fx('dust', null, { count: 2 });
  }
  // unridden: wild wander, idle graze, whistle-follow
  _idle(dt, ctx, water) {
    const b = this.body, g = this.rec.gait, p = ctx.player, inp = ctx.input;
    this.sprinting = false; this.chargeT = 0; this.inp = null;
    if (ctx.lastMount === this && this.tamed && inp?.whistle?.pressed && p && !p.dead && !p.mounted) {
      this.following = true; this.followT = 25; this.sfx('whistle'); this.sfx('neigh', { pitch: 1.1 });
    }
    let target = 0;
    if (this.following && p && !p.dead) {
      this.followT -= dt; if (this.followT <= 0 || p.mounted === this) this.following = false;
      _w.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z); const d = _w.length();
      if (d > 50) { // too far: trot in from just behind the player
        const by = p.yaw ?? 0; this.pos.set(p.pos.x - Math.sin(by) * 4, p.pos.y + 0.5, p.pos.z - Math.cos(by) * 4); b.vel.set(0, 0, 0); this.fx('poof', null, { count: 10 }); this.home.copy(this.pos);
      } else if (d > 2.6) {
        this.yaw = angleApproach(this.yaw, Math.atan2(_w.x, _w.z), g.turn * dt); target = d > 8 ? g.run : g.walk;
        if (b.grounded && this.body.wallNormal && this.rec.jump.vel > 0) { b.vel.y = this.rec.jump.vel; b.grounded = false; }
      } else { this.following = false; this.home.copy(this.pos); this.homeYaw = this.yaw; this.sfx('neigh', { pitch: 1.3 }); }
    } else if (this.wild || this.rec.wander) {
      this.wanderT -= dt;
      if (this.wanderT <= 0) { this.wanderT = 2 + Math.random() * 3; this.wanderYaw = Math.random() < 0.4 ? null : this.homeYaw + (Math.random() - 0.5) * 3; }
      const dh = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
      if (dh >= 7) { this.yaw = angleApproach(this.yaw, Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z), 3 * dt); target = g.walk * 0.5; }
      else if (this.wanderYaw != null) { this.yaw = angleApproach(this.yaw, this.wanderYaw, 2 * dt); target = g.walk * 0.4; }
      // skittish: wild mounts trot away from a running player until mounted
      if (this.wild && p && !p.dead) { const dp = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (dp < 3.2 && Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0) > 7) { this.yaw = angleApproach(this.yaw, Math.atan2(this.pos.x - p.pos.x, this.pos.z - p.pos.z), 6 * dt); target = g.walk; } }
    }
    if (this.hop && !water) this._hopAlong(dt, target, true); else this.speed = approach(this.speed, target, g.accel * dt);
    b.vel.x = Math.sin(this.yaw) * this.speed; b.vel.z = Math.cos(this.yaw) * this.speed;
    if (water) { const float = water.surfaceY - this.body.height * (this.rec.floatDepth ?? 0.45); if (this.pos.y < float + 0.3) { b.vel.y = approach(b.vel.y, (float - this.pos.y) * 4, 30 * dt); b.vel.y += this.gravity * 0.25 * dt; } }
  }
  _afterMove(dt, ctx) {
    // footfalls
    const b = this.body;
    if (b.grounded && this.speed > 1) {
      this._stepAcc += this.speed * dt;
      const stride = Math.max(0.9, this.rec.radius * 2.2);
      if (this._stepAcc > stride) { this._stepAcc = 0; if (this.speed > this.rec.gait.run * 0.7) this.sfx('gallop', { volume: 0.35, pitch: 0.9 + Math.random() * 0.2 }); if (this.sprinting || this.chargeT > 0) this.fx('dust', null, { count: 2, speed: 0.6 }); }
    }
    if (b.landed && (b.landingSpeed ?? 0) > (this.hop ? this.hop.vel + 1.5 : 8)) { this.fx('dust', null, { count: 8 }); this.sfx('land', { pitch: 0.7 }); }
  }
  _animate(dt) {
    const rig = this.rig, b = this.body, g = this.rec.gait;
    const sp = Math.hypot(b.vel.x, b.vel.z);
    this.phase += dt * (2 + sp * 5.5 / Math.max(0.6, this.rec.radius * 1.6));
    const amp = b.grounded ? Math.min(0.95, sp / Math.max(1, g.run) * 0.9) : 0;
    if(rig.silks.length){
      this._fan=approach(this._fan||0,this.gliding&&this.ridden&&!b.grounded?1:0,6*dt);
      for(const f of rig.silks){
        f.visible=this._fan>.001;f.scale.x=Math.max(.01,this._fan);
        f.rotation.z=(f.name==='silkL'?-1:1)*((1-this._fan)*1.25+.06*Math.sin(this.phase));
      }
    }
    if(rig.pole){
      this._poleT=Math.max(0,(this._poleT||0)-dt);
      const t=1-this._poleT/.48,k=Math.sin(Math.PI*t);
      rig.pole.rotation.x=k*(1.3*t-.65);
      rig.pole.position.y=.3-.61*k;
      rig.pole.position.z=-.6+k*(1-1.6*t);
    }
    for (const L of rig.legs) {
      if (b.grounded || b.water) L.o.rotation.x = Math.sin(this.phase + L.ph) * (b.water ? 0.6 : amp);
      else L.o.rotation.x = approach(L.o.rotation.x, L.front ? -0.7 : 0.6, 8 * dt);
    }
    if (rig.body) rig.body.position.y = this._bodyY + (b.grounded ? Math.abs(Math.sin(this.phase)) * 0.06 * amp : 0) + (this._buckT > 0 && !this.tamed && this.ridden ? Math.sin(this.tameT * 25) * 0.05 : 0);
    if (this.hop && rig.body) { this._squat = approach(this._squat || 0, b.grounded && !b.water && (this._restT > 0 && this.speed === 0) ? 1 : 0, 14 * dt); rig.body.position.y -= 0.1 * this._squat; } // sinks into its legs between hops
    if (rig.body) rig.body.rotation.x = approach(rig.body.rotation.x, b.grounded ? 0 : clamp(-b.vel.y * 0.03, -0.35, 0.35), 4 * dt);
    if (rig.head) rig.head.rotation.x = this._headRX + Math.sin(this.phase * 2) * 0.06 * amp + (this._snapT > 0 ? -0.5 * Math.sin((this._snapT / 0.25) * Math.PI) : 0) + (!this.ridden && sp < 0.3 && !this.following ? (Math.sin(this.phase * 0.3) > 0.6 ? 0.5 : 0) : 0);
    if (rig.tail) rig.tail.rotation.y = Math.sin(this.phase * 0.7) * 0.35;
    for (const w of rig.wings) {
      const s = w.userData.side ?? (w.name === 'wingL' ? -1 : 1);
      let target;
      if (this.flapT > 0 || (!b.grounded && b.vel.y > 2)) target = Math.sin(this.phase * 4 + this.flapT * 30) * 0.9;
      else if (this.gliding || (!b.grounded && !b.water)) target = 0.05 + Math.sin(this.phase) * 0.06;
      else target = -0.3; // folded: slightly drooped
      const cur = w.rotation.z * s;
      w.rotation.z = s * approach(cur, target, (this.flapT > 0 ? 30 : 8) * dt);
    }
    if (this._tongue) {
      const on = this._tongueT > 0; this._tongue.visible = on;
      if (on) {
        const tongue = this._tongue, u = 1 - this._tongueT / 0.3;
        const reach = u < 0.36 ? 1 - (1 - u / 0.36) ** 2 : 1 - ((u - 0.36) / 0.64) ** 1.4;
        const delta = this._tongueTip ? tongue.parent.worldToLocal(_w.copy(this._tongueTip)).sub(tongue.position) : _w.set(0, 0, 4);
        const len = Math.max(0.02, delta.length() * reach);
        tongue.scale.set(1, len, 1);
        tongue.quaternion.setFromUnitVectors(_d.set(0, 1, 0), delta.normalize());
        this._tonguePad.scale.y = 1 / len;
        this._tonguePad.position.y = 1 - 0.105 / len;
      }
    }
  }
  onHit(hit) { if (!hit || this.ridden) return false; if (hit.from === this.ctx.player) return false; this.body.vel.y = Math.max(this.body.vel.y, 4); return true; }
  onPlayerContact() {}
}
