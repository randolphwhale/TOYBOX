// Stream C. Shared base class for enemies and projectiles: hit routing, telegraph flashes, squash spring,
// satisfying death animations, player helpers. Codes against the documented Actor/World/ctx API only.
// W4 official creature fields (initialised from part.props, then the def; subclasses may overwrite them after super()):
//   team (props.team ?? def.team ?? def.franchise ?? 'wild'; systems/teams.js), vision ({range, fov} | true | false | null;
//   systems/stealth.js), tameable (bool; systems/pals.js), favouriteFood (franchise id or treat id; pals), material
//   ('wood' 'metal' 'water' 'ice' 'flesh' 'ghost' 'fire' 'oil' | null = inferred; systems/elements.js).
// plr() (and toPlayer / turnToPlayer / playerDY ...) target this.getTarget() (Actor): ctx.targetProvider for enemies
// (pal treat lures, stealth, team hostility) else the player; null when there is no live target.
import * as THREE from 'three';
import { Actor, damageMult, KNOCK, knockLift, knockStun } from '../play/Actor.js';
import { box as boxCol } from '../collision/shapes.js';
import { ensureRig } from './enemies_models.js';
import { angleApproach, wrapAngle } from '../core/math.js';
import { attachBehavior, territoryAt, bounceVy } from '../systems/behaviors.js';
import { createRng } from '../core/rng.js';
import { notices, rousedStep, trailStep, aware, ROUSED } from '../systems/alarm.js';
import { brawlHit, brawlDeath, brawlStep, foeHeld, foeThrown } from '../systems/brawl.js';
import { crushPlayer, crushEnemiesIn } from '../systems/hazards.js';

// V1-10 determinism: enemy code draws from the CURRENT enemy's seeded stream (ctx.rng.fork(per-part key)) instead of Math.random.
// EnemyBase sets the current stream in its constructor and at the top of every update, so module helpers in enemy files can
// call rand() / rnd(a, b) without threading the entity through. Outside an enemy step it falls back to the last stream used.
let _curRng = Math.random;
export const rand = () => _curRng();
export const rnd = (a, b) => a + _curRng() * (b - a);
export function rngKey(part) { const p = part?.props?.$pid; if (p) return String(p); const q = Array.isArray(part?.pos) ? part.pos : [0, 0, 0]; return (part?.type || 'enemy') + ':' + q.map((v) => Math.round((+v || 0) * 100)).join(',') + (part?.spawned ? ':s' + (part.id || '') : ''); }

const _v = new THREE.Vector3(), _soles = new THREE.Vector3();
const _c = new THREE.Color();
export const UP = new THREE.Vector3(0, 1, 0);

export const fwd = (yaw, out = new THREE.Vector3()) => out.set(Math.sin(yaw), 0, Math.cos(yaw));
export const yawOf = (x, z) => Math.atan2(x, z);
export const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export class EnemyBase extends Actor {
  constructor(part, ctx, opts = {}) {
    const s = Math.max(0.25, num(part?.scale?.[0], 1));
    super(part, ctx, { ...opts, radius: (opts.radius ?? 0.5) * s, height: (opts.height ?? 1) * s });
    this.sc = s;
    this.props = part.props || {};
    this.isEnemy = true;
    const def = this.def || {}, pp = this.props;
    this.team = pp.team ?? def.team ?? def.franchise ?? 'wild';
    this.vision = pp.vision ?? def.vision ?? null;
    this.tameable = (pp.tameable ?? def.tameable) !== false;
    this.favouriteFood = pp.favouriteFood ?? def.favouriteFood ?? def.franchise ?? 'meadow';
    this.material = def.material ?? pp.material ?? null;
    this.rig = ensureRig(this.object3D);
    this.home = this.pos.clone(); this.homeYaw = this.yaw;
    try { this.rng = ctx?.rng?.fork ? ctx.rng.fork(rngKey(part)) : createRng(rngKey(part)); } catch (e) { this.rng = createRng(rngKey(part)); }
    _curRng = this.rng;
    this.t = this.rng() * 10; this.state = 'idle'; this.stateT = 0;
    this.sq = 1; this.sqV = 0; // squash spring (1 = rest; <1 squashed, >1 stretched)
    this.flash = 0; this.flashColor = new THREE.Color(0xffffff); this.glow = 0; this.glowColor = new THREE.Color(0xffcc33);
    this.invuln = 0; this.dying = null; this.extras = []; this.prevPos = this.pos.clone(); this.alertT = 0;
    this.diveable = true; this.frozenT = 0; this.stopT = 0; this.knockT = 0;
    this.body.stepHeight = opts.stepHeight ?? 0.3 * s;
    if (opts.gravity !== undefined) this.gravity = opts.gravity;
    this._mats = [];
    this.object3D.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      o.material = o.material.clone();
      this._mats.push({ m: o.material, e: o.material.emissive ? o.material.emissive.clone() : null, op: o.material.opacity, tr: o.material.transparent });
    });
    // V1-10: $ai behaviour presets (systems/behaviors.js). Enemies without $ai pick up a territory they stand in on their first step.
    const ai = this.props.$ai;
    this.behavior = ai && !opts.noAI ? attachBehavior(this, ai, ctx) : null;
    this._autoZone = !ai && !opts.noAI;
  }
  // aggro gate: a behaviour can hide the hero from the native AI (aggro 'never', outside its territory, walking home)
  getTarget() { if(this._contactPlayer)return this._contactPlayer; const b = this.behavior; if (b && !b.allowTarget()) return null; return super.getTarget(); }
  // rule verbs (motionStart / motionStop / motionReverse / setSpeed) drive the behaviour clock
  onRuleAction(verb, args, ctx) { return !!this.behavior?.onRuleAction?.(verb, args, ctx); }

  // ---------- helpers ----------
  // the hero as it knows him: null as well while he tiptoes and it is not after him yet (systems/alarm.js). any = wherever he is (what hurts him needs no eyes)
  plr(any = false) { const p = this.getTarget(); return p && !p.dead && p.pos && (any || p !== this.ctx.player || this._w3st || notices(this, p, this.ctx.time || 0)) ? p : null; }
  get roused() { return this._rouse > 0 && !!this._rouseSaid; } // it has looked up, and for a while it sees farther
  // Lad has hit another foe d metres away. Those that never go for him don't mind.
  rouse(d = 0) { if (this._rouse > 0 || this._brawl || this.carriedBy || this.frozenT > 0 || this._doze || this.props.chase === false || this.isClockwork) return; this._rouseLag = d * 0.05; this._rouse = ROUSED + this._rouseLag; this._rouseSaid = false; }
  // horizontal vector to player (in out), returns distance (Infinity if none)
  toPlayer(out = _v) { const p = this.plr(); if (!p) { out.set(0, 0, 0); return Infinity; } out.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z); const d = out.length(); if (d > 1e-4) out.divideScalar(d);
    const along = this._band?.toPlayer(); if (along) { out.set(along.x, 0, along.z); return along.d; } // both on a 2D Path: along its bends (kits/view/bandPlay.js)
    const f=this.gravityFrame,o=f?.orbit;
    if(o&&p.gravityFrame?.orbit?.field===o.field&&this.ctx.worldRef?.gravity?.inFrame===f){
      if(o.field._surface){
        const n=new THREE.Vector3(0,1,0).applyQuaternion(p.gravityFrame.q).applyQuaternion(f.inv);
        const chord=p.pos.distanceTo(this.pos);
        if(d<.001&&chord>.5)out.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
        return chord*(1+.25*(1-n.y));
      }
      const c=o.center.clone().applyQuaternion(f.inv);
      const dist=o.r*this.pos.clone().sub(c).angleTo(p.pos.clone().sub(c));
      if(d<=1e-4&&dist>.1)out.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
      return dist;
    }
    return d; }
  playerDY() { const p = this.plr(); return p ? p.pos.y - this.pos.y : 0; }
  playerFacingMe(cosLimit = 0.35) { this._shy = this.ctx.time || 0;
    const p = this.plr(); if (!p) return false;
    const fx = Math.sin(p.yaw ?? 0), fz = Math.cos(p.yaw ?? 0);
    const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z; const d = Math.hypot(dx, dz) || 1;
    return (fx * dx + fz * dz) / d > cosLimit;
  }
  turnToward(yaw, rate, dt) { this._aimCheck(yaw); this.yaw = angleApproach(this.yaw, yaw, rate * dt); this.facing = this.yaw; }
  turnToPlayer(rate, dt) { const d = this.toPlayer(_v); if (d < Infinity && d > 0.01) this.turnToward(yawOf(_v.x, _v.z), rate, dt); }
  // turning straight at the hero = after him (trailStep in systems/alarm.js)
  _aimCheck(yaw) { const p = this.plr(); if (p && Math.cos(yaw - Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z)) > 0.9998) this._aim = this.ctx.time || 0; }
  walk(speed) { this.body.vel.x = Math.sin(this.yaw) * speed; this.body.vel.z = Math.cos(this.yaw) * speed; }
  stopH(dt, decel = 30) { const v = this.body.vel; const h = Math.hypot(v.x, v.z); if (h < 1e-3) { v.x = v.z = 0; return; } const k = Math.max(0, h - decel * dt) / h; v.x *= k; v.z *= k; }
  setState(s) { this.state = s; this.stateT = 0; }
  ledgeAhead(dist = 0.8) {
    const w = this.ctx.world; if (!w?.groundAt || !this.body.grounded) return false;
    const r = this.body.radius + dist;
    try { const g = w.groundAt(this.pos.x + Math.sin(this.yaw) * r, this.pos.z + Math.cos(this.yaw) * r, this.pos.y + 0.6, 1.1); return !g; } catch (e) { return false; }
  }
  // wall hit this step? returns a horizontal normal or null
  wallHit(dt) {
    const wn = this.body.wallNormal;
    if (wn && (Math.abs(wn.x) + Math.abs(wn.z)) > 0.3) return _v.set(wn.x, 0, wn.z).normalize();
    const v = this.body.vel; const sp = Math.hypot(v.x, v.z); if (sp < 0.5 || dt <= 0) return null;
    const moved = Math.hypot(this.pos.x - this.prevPos.x, this.pos.z - this.prevPos.z);
    if (moved < sp * dt * 0.2) return _v.set(-v.x, 0, -v.z).normalize();
    return null;
  }
  sfx(name, o = {}) { try { this.ctx.audio?.play?.(name, { pos: this.pos, ...o }); } catch (e) {} }
  fx(kind, pos, o = {}) { try { this.ctx.particles?.burst?.(kind, pos || this.center(), o); } catch (e) {} }
  shake(a, ms) { try { this.ctx.camera?.shake?.(a, ms); } catch (e) {} }
  center(out = new THREE.Vector3()) { return out.copy(this.pos).addScaledVector(UP, this.body.height * 0.5); }
  // kb is a multiplier of the player's standard knockback speed (8 m/s); PlayerController reads a number as m/s
  hurtPlayer(n = 1, kb = 1, from = this.pos) { const p = this.plr(true); if (!p || p.invincible) return false; try { return !!p.hurt?.(n, { attacker:this, from: from.clone(), knockback: typeof kb === 'number' ? 8 * kb : kb }); } catch (e) { return false; } }
  // p1_function: shared flatten (systems/hazards.js crushPlayer): for anything that drops / stamps / rolls onto the hero
  crushHero(from = this.pos, away = null) { const p = this.plr(true); if (!p || p !== this.ctx.player) return this.hurtPlayer(1, 1, from); return crushPlayer(this.ctx, p, { from, away, by: this }); }
  crushFoes(r, test) { return crushEnemiesIn(this.ctx, this, r, (l, e) => !e.isClockwork && test(e)); } // test(e): world-space, other clockworks are machinery
  bounceUp(height=3) { this.bouncePlayer(bounceVy(this.ctx.player,height)); }
  bouncePlayer(vy = 11) { try { this.ctx.player?.bounce?.(vy); } catch (e) {} }
  poke(v) { this.sqV += v; } // kick the squash spring (negative = squash)
  showAlert(t = 0.7) { if (this.rig.alert) { this.alertT = t; this.rig.alert.visible = true; } }
  addFx(obj) { (this.ctx.root || this.ctx.scene)?.add(obj); this.extras.push(obj); return obj; }
  removeFx(obj) { obj.parent?.remove(obj); const i = this.extras.indexOf(obj); if (i >= 0) this.extras.splice(i, 1); disposeTree(obj); }
  setOpacity(a) { for (const r of this._mats) { r.m.transparent = r.tr || a < 1; r.m.opacity = r.op * a; r.m.depthWrite = a >= 1 ? true : r.m.depthWrite; } }
  // radial blast: hits other actors and the player
  // re-entrancy guard (W5): two mines / bomb enemies in each other's radius used to blow each other up recursively
  // (stack overflow); an actor that is mid-explosion ignores chain explosions and is skipped as a target.
  explode(radius = 3, dmgPlayer = 1) {
    if (this._exploding) return;
    this._exploding = true;
    try { this._explode(radius, dmgPlayer); } finally { this._exploding = false; }
  }
  _explode(radius, dmgPlayer) {
    const c = this.center();
    this.fx('fire', c, { count: 26, speed: 7, size: 1.4 }); this.fx('smoke', c, { count: 14, speed: 4 }); this.fx('ring', c, { size: radius }); this.fx('debris', c, { count: 10, color: 0x52e0c4 });
    this.sfx('explode'); this.shake(0.5, 350);
    for (const e of this.nearbyActors(radius)) if (!e._exploding) e.onHit?.({ kind: 'explosion', from: this, dir: _v.copy(e.pos).sub(this.pos).setY(0).normalize().clone() }, this.ctx);
    const p = this.plr(true); if (p && dmgPlayer > 0 && p.pos.distanceTo(this.pos) < radius + 0.3) { if (p.invincible) {} else this.hurtPlayer(dmgPlayer, 1.5); }
  }
  nearbyActors(r, pos = this.pos) {
    const w = this.ctx.world; if (!w?.entitiesInRadius) return [];
    let list = [];
    try { list = w.entitiesInRadius(pos, r, (e) => e !== this && e.isActor && !e.dead && !e.dying && typeof e.onHit === 'function') || []; } catch (e) { list = []; }
    return list.filter((e) => e !== this && e.isActor && !e.dead && !e.dying && typeof e.onHit === 'function');
  }

  // ---------- main loop ----------
  update(dt, ctx = this.ctx) {
    if (this._removed) return;
    _curRng = this.rng || _curRng;
    if (this._autoZone) {
      this._autoZone = false;
      if (!this.isProjectile && this.def?.category === 'enemies' && !this.part?.spawned) {
        const t = territoryAt(ctx, this.home);
        if (t) {
          this.behavior = attachBehavior(this, { mode: 'native', zone: t, _auto: true }, ctx);
          // The behavior was created after gravity entered its temporary
          // frame. Restore its new anchor alongside the actor's own home.
          const gravity = ctx.worldRef?.gravity;
          if (gravity?.inFrame && this.behavior) {
            this.behavior.home = this.home.clone();
            gravity.localVectors.add(this.behavior.home);
          }
        }
      }
    }
    this.t += dt; this.stateT += dt;
    if (this._brawl && this.dying) { brawlStep(this, dt, ctx); if (!this._removed) this.updateVisualFx(dt); return; }
    if (this.dying) { this.updateDeath(dt); this.updateVisualFx(dt); return; }
    if (this.invuln > 0) this.invuln -= dt;
    if (this._brawl && brawlStep(this, dt, ctx)) { if (!this._removed) this.updateVisualFx(dt); return; } // knocked about by fists and boots (systems/brawl.js)
    this.prevPos.copy(this.pos);
    if (this.frozenT > 0) { this._frozenStep(dt, ctx); this.updateVisualFx(dt); return; }
    if (this.stopT > 0) { this.stopT -= dt; this.updateVisualFx(dt); return; } // hitstop: brief freeze-frame on impact
    const beh = this.behavior;
    if (this.knockT > 0 && !beh?.kinematic) { this.knockT -= dt; this.stopH(dt, 14); } else if (this._dozing(dt, ctx)) this.stopH(dt, 20); else if (!(beh && beh.update(dt, ctx)) && !rousedStep(this, dt)) { this.think(dt, ctx); trailStep(this, dt, ctx.time || 0); }
    const kin = !!this.behavior?.kinematic;
    if (!this.dying && !this.noPhysics && !kin) { this.physicsStep(dt, ctx); this.followPlatform(dt); }
    if (!this.dying) { if (!kin) this.afterPhysics(dt, ctx); this.behavior?.afterPhysics?.(dt); }
    if (!this.dying) this.animate(dt, ctx);
    this.updateVisualFx(dt);
    const zones = ctx.worldRef?.deathZones;
    if (!this.dying && (zones ? zones.enemyOut(this) : this.pos.y < (ctx.level?.settings?.killY ?? -30))) { this.dying = null; this.finishDeath(); }
  }
  // W3 Clockwork Sky: part.props.activeAt / def.activeAt / this.activeAt = 'night' | 'day' => the enemy dozes (stands still,
  // little Zzz puffs) outside its time of day (ctx.clock.night; no clock => the sky decides). Checked every 0.5 s.
  _dozing(dt, ctx) {
    const at = this.activeAt ?? this.props.activeAt ?? this.def?.activeAt; if (at !== 'night' && at !== 'day') return false;
    if ((this._dozeT = (this._dozeT ?? 0) - dt) <= 0) {
      this._dozeT = 0.5; const n = ctx.clock ? ctx.clock.night : 0;
      const doze = at === 'night' ? n < 0.5 : n > 0.5;
      if (doze && !this._doze && this.t > 0.6) { try { ctx.particles?.burst('poof', this._center(), { count: 3, size: 0.5 }); } catch (e) {} }
      this._doze = doze;
      if (doze && rand() < 0.35) { try { ctx.particles?.burst('sparkle', _v.copy(this.pos).setY(this.pos.y + this.body.height + 0.3), { count: 1, color: 0xdfe8ff, size: 0.8, speed: 0.3, noGlow: true }); } catch (e) {} }
    }
    return !!this._doze;
  }
  // keep home / patrol frame riding along with moving or rotating platforms (no turn-jitter on movers)
  followPlatform(dt) {
    const b = this.body; const pv = b.platformVel;
    if (b.grounded && !b.groundCollider?.carriesAir && pv && (pv.x || pv.y || pv.z)) this.home.addScaledVector(pv, dt);
    const a = b.carryYaw;
    if (a && Number.isFinite(a)) { this.yaw += a; this.homeYaw += a; if (this.turnTarget !== undefined) this.turnTarget += a; this.onCarryYaw?.(a); }
  }
  // ledge probe that scales with speed (fast dashers look further ahead)
  ledgeAheadFast(speed, min = 0.4) { return this.ledgeAhead(Math.max(min, Math.abs(speed) * 0.12 + 0.2)); }
  afterPhysics(dt, ctx) {}
  animate(dt, ctx) {}
  updateVisualFx(dt) {
    // squash spring
    const k = 260, c = 14; this.sqV += (-(this.sq - 1) * k - this.sqV * c) * dt; this.sq += this.sqV * dt;
    const s = Math.max(0.15, this.sq); const xz = 1 / Math.sqrt(s);
    if (!this.dying || this.dying.style === 'launch' || this.dying.style === 'burn') this.rig.base.scale.set(xz, s, xz);
    // flash / glow on cloned materials
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    const fl = this.flash > 0 ? (Math.sin(this.flash * 40) > 0 ? 1 : 0.2) : 0;
    const amt = Math.max(fl, this.glow);
    if (amt > 0 || this._glowOn) {
      this._glowOn = amt > 0;
      const col = fl > 0 ? this.flashColor : this.glowColor;
      for (const r of this._mats) if (r.e && r.m.emissive) r.m.emissive.copy(r.e).lerp(_c.copy(col), Math.min(1, amt) * 0.85);
    }
    if (this.rig.alert) {
      if (this.alertT > 0) { this.alertT -= dt; const a = this.rig.alert; const p = Math.min(1, (0.7 - this.alertT) * 8 + 0.2); a.scale.setScalar(Math.max(0.01, p * (1 + Math.sin(this.t * 30) * 0.05))); }
      else this.rig.alert.visible = false;
    }
    if (this.rig.dizzy?.visible) this.rig.dizzy.rotation.y += dt * 6;
  }
  // blink + glance toward the player (eyes = group from bigEyes)
  eyeAnim(eyes, look = 0.035) {
    if (!eyes) return;
    const ph = (this.t * 0.8 + (this.id ? this.id.length : 0) * 0.37 + this.home.x * 0.13) % 3.3;
    eyes.scale.y = ph < 0.1 ? 0.12 : 1;
    const pu = eyes.userData.pupils; if (!pu) return;
    const d = this.toPlayer(_v); let lx = 0;
    if (d < 12) { const f = fwd(this.yaw); lx = (f.z * _v.x - f.x * _v.z); }
    for (const p of pu) p.position.x += ((lx * look) - p.position.x) * 0.1;
  }
  hurtFlash(t = 0.5, color = 0xff2a2a) { this.flash = t; this.flashColor.setHex(color); }

  // ---------- contact & hits ----------
  onPlayerContact(player, contact, ctx = this.ctx) {
    if (this.dying || this.dead || !player || this.frozenT > 0) return;
    const kind = contact?.kind ?? 'side';
    if (this.carriedBy || this._brawl && kind === 'side' && !player.invincible && !player.diveHurts) return; // reeling, on its back or in his arms: harmless
    if (player.invincible) { this.onHit({ kind: 'star', from: player, dir: _v.copy(this.pos).sub(player.pos).setY(0).normalize().clone() }, ctx); return; }
    // forgiving stomp window: World only reports 'stomp' when the feet are in the top 35% of the body; we also accept
    // a falling player whose feet are above ~45% of our height (glancing / late stomps feel fair).
    if (kind === 'side' && !player.mounted && this.stompAssist !== false) {
      // Physical collider callbacks run in world coordinates. A sideways
      // step on a turning ride is not a descent onto its roof.
      const frame = ctx?.worldRef?.gravity?.inFrame;
      const normal = _v.set(0, 1, 0);
      if (this.gravityFrame) normal.applyQuaternion(this.gravityFrame.q);
      if (frame) normal.applyQuaternion(frame.inv);
      const up=_soles.set(0,1,0);
      if (player.gravityFrame) up.applyQuaternion(player.gravityFrame.q);
      if (frame) up.applyQuaternion(frame.inv);
      const speed = player.vel?.dot ? player.vel.dot(normal) : player.vel?.y ?? 0;
      const falling = player.vel?.dot ? player.vel.dot(up) : player.vel?.y ?? 0;
      const dx=player.pos.x-this.pos.x,dy=player.pos.y-this.pos.y,dz=player.pos.z-this.pos.z;
      const height=dx*normal.x+dy*normal.y+dz*normal.z;
      const alongUp=dx*up.x+dy*up.y+dz*up.z;
      const alignment=up.dot(normal);
      // Across a bend the leading rim of the sole can reach the stomp
      // window before its centre. Require a genuine descent relative to
      // both surfaces and keep the normal cutoff on the player's side.
      const rim=(player.radius??.4)*Math.sqrt(Math.max(0,1-alignment*alignment));
      const threshold=this.body.height*(this.stompWindow??.45);
      if (alignment>0 && falling<-.5 && speed<-.5 && Math.min(alongUp,height+rim)>=threshold) {
        this._stompGrace = (ctx?.time ?? 0) + 0.2; return this.onStomp(player, ctx);
      }
    }
    if (kind === 'stomp') return this.onStomp(player, ctx);
    if (player.diveHurts && this.diveable) { this.onHit({ kind: 'dive', from: player, dir: _v.copy(this.pos).sub(player.pos).setY(0).normalize().clone() }, ctx); return; }
    return this.onTouch(player, ctx);
  }
  onStomp(player, ctx) {
    if (!this.stompable) { const damage = this.contactDamage ?? 1; if (damage > 0) this.hurtPlayer(damage); return; }
    this.bouncePlayer(11);
    this.onHit({ kind: player.isPounding ? 'pound' : 'stomp', from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx);
  }
  onTouch(player, ctx) { aware(this, ctx?.time ?? this.ctx.time ?? 0); if (this.contactDamage > 0) { this.hurtPlayer(this.contactDamage); this.releaseTurn(1.6); } }
  onPickedUp() { foeHeld(this); }
  onThrown() { foeThrown(this); }
  // ---------- taking turns (level setting foeTurns: how many may go for the hero at once; systems/director.js) ----------
  // true = go ahead. A foe that has had its turn, or was hit, lets another one go first.
  myTurn(range = 8) {
    const sq = this.ctx.combat?.squad; if (!sq?.turns) return true;
    const now = this.ctx.time || 0; if (now < (this._turnCd || 0)) return false;
    if (!sq.request(this, { range })) { this._turnAt = null; return false; }
    if (this._turnAt == null) this._turnAt = now; else if (now - this._turnAt > 2.6 && sq.waiting?.(this)) { // only if another one wants to
      this.releaseTurn(1.2 + this.rng() * 0.8); return false; }
    return true;
  }
  releaseTurn(rest = 0) { const sq = this.ctx.combat?.squad; if (!sq?.turns) return; sq.release(this); this._turnAt = null; this._turnCd = (this.ctx.time || 0) + rest; }
  // waiting: walk round him at a distance, watching him, and never off an edge
  circleHero(dt, radius = 3.4, speed = 1.9) {
    const sq = this.ctx.combat?.squad, v = this.body.vel; this.turnToPlayer(6, dt); if (!sq || !this.body.grounded) return;
    const o = sq.circle(this, dt, { radius, speed }), l = Math.hypot(o.x, o.z), k = l > 4 ? 4 / l : 1; o.x *= k; o.z *= k;
    let g = true; try { g = this.ctx.world?.groundAt?.(this.pos.x + (o.x / (l * k || 1)) * (this.body.radius + 0.35), this.pos.z + (o.z / (l * k || 1)) * (this.body.radius + 0.35), this.pos.y + 0.6, 1.1); } catch (e) { g = true; }
    const wn = this.body.wallNormal; if (!g || wn && o.x * wn.x + o.z * wn.z < -0.3) { this._sqSide = -(this._sqSide || 1); this.stopH(dt, 40); return; }
    const e = 1 - Math.exp(-dt / 0.12); v.x += (o.x - v.x) * e; v.z += (o.z - v.z) * e;
  }
  // PLAN2 default: legacy kinds (stomp pound dive head star shell crush explosion) kill at once like before; every other kind
  // (slash blunt pierce shot ball ice shock magic water fire ...) applies hit.damage ?? 1 x resist/weak to this.hp
  // (default 1, so 1-hp enemies still die in one hit). ice freezes (solid ice block for 4 s, next hit shatters),
  // hit.knock (m/s) knocks back, every damaging hit gets a red flash + a short hitstop. Subclasses may still override onHit;
  // they can call this.applyDamage(hit) to reuse it.
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return;
    const kind = hit?.kind;
    if (INSTANT.has(kind) || !kind) { this.die(styleFor(kind), hit); return true; }
    return this.applyDamage(hit, ctx);
  }
  applyDamage(hit, ctx = this.ctx) {
    if (this.dying || this.dead || !hit) return false;
    const kind = hit.kind, mult = damageMult(this, hit);
    if (mult <= 0) { this.sfx('clang'); this.fx('sparkle', null, { count: 5, color: 0xcfd8e6 }); this.poke(-0.15); return false; }
    if (this.invuln > 0 && !hit.pierceInvuln) return false;
    let dmg = (Number.isFinite(hit.damage) ? hit.damage : 1) * mult;
    if (this.frozenT > 0 && kind !== 'ice') dmg = Math.max(dmg, this.hp); // frozen enemies shatter
    if (kind === 'ice' || hit.element === 'ice') {
      if (this.frozenT <= 0 && this.freezable !== false) { this.hp = Math.max(0.01, this.hp - dmg); this.freeze(hit.freeze ?? 4); return true; }
    }
    this.hp -= dmg;
    if (this.hp <= 0) { this.thaw(); this.die(this.frozenT > 0 || kind === 'ice' ? 'poof' : styleFor(kind), hit); if (kind === 'ice' || hit.element === 'ice') this.fx('ice', null, { count: 14 }); return true; }
    this.onDamaged(hit, dmg, ctx);
    return true;
  }
  // generic hit reaction: flash, squash, hitstop, knockback, sfx; override for custom reactions
  onDamaged(hit, dmg, ctx = this.ctx) {
    if (hit.brawl) return brawlHit(this, hit, dmg, ctx);
    this.hurtFlash(0.35); this.poke(-0.35); this.invuln = Math.max(this.invuln, 0.12);
    this.stopT = Math.min(0.12, 0.04 + dmg * 0.02);
    try { ctx?.hitstop?.(Math.min(0.06, 0.02 + dmg * 0.01)); } catch (e) {}
    const kn = Number.isFinite(hit.knock) ? hit.knock : KNOCK; // shared default with Actor.onHit
    if (kn > 0 && !this.heavy && this.frozenT <= 0 && !this.behavior?.kinematic) {
      let d = hit.dir?.isVector3 ? _v.copy(hit.dir) : null;
      const from = hit.from?.pos?.isVector3 ? hit.from.pos : hit.from?.isVector3 ? hit.from : null;
      if ((!d || d.lengthSq() < 1e-6) && from) d = _v.copy(this.pos).sub(from);
      if (d) { d.y = 0; if (d.lengthSq() > 1e-6) { d.normalize(); this.body.vel.x = d.x * kn; this.body.vel.z = d.z * kn; this.body.vel.y = Math.max(this.body.vel.y, knockLift(kn)); this.body.grounded = false; this.knockT = knockStun(kn); } }
    }
    this.sfx(hit.kind === 'blunt' ? 'kick' : hit.kind === 'shock' ? 'zap' : 'stomp', { pitch: 1.5 });
    this.fx(hit.kind === 'shock' ? 'shock' : hit.kind === 'water' ? 'splash' : 'star', null, { count: 4 });
  }
  // ---------- frozen status (ice) ----------
  freeze(t = 4) {
    if (this.dying || this.dead) return;
    const fresh = !(this.frozenT > 0);
    this.frozenT = Math.max(this.frozenT || 0, t);
    if (!fresh) return;
    this._preNoContact = this.noContact; this.noContact = true; this.body.vel.set(0, 0, 0);
    const r = this.body.radius, h = this.body.height;
    try { this._iceCol = this.ctx.world.addCollider(boxCol(r * 2.1, h * 1.05, r * 2.1, [0, 0, 0], { ice: true, tag: 'frozenEnemy' }), this); } catch (e) { this._iceCol = null; }
    this.glowColor.setHex(0x9fe8ff); this.glow = 0.8;
    if (!this._iceShell) {
      const m = this.ctx.kit?.mat?.(0xbfefff, { transparent: true, opacity: 0.45 });
      const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0);
      this._iceShell = new THREE.Mesh(g, m || new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.45 }));
      this._iceShell.userData.noClone = true;
    }
    const sc = this.scale, sh = this._iceShell; sh.scale.set((r * 2.15) / (sc.x || 1), (h * 1.08) / (sc.y || 1), (r * 2.15) / (sc.z || 1)); sh.visible = true;
    if (!sh.parent) this.object3D.add(sh);
    this.sfx('freeze'); this.fx('ice', null, { count: 12 });
  }
  thaw() {
    if (!(this.frozenT > 0) && !this._iceCol) return;
    this.frozenT = 0; this.noContact = this._preNoContact ?? false; this.glow = 0;
    if (this._iceCol) { try { this.ctx.world.removeCollider(this._iceCol); } catch (e) {} this._iceCol = null; }
    if (this._iceShell) this._iceShell.visible = false;
  }
  _frozenStep(dt) {
    this.frozenT -= dt;
    const shake = this.frozenT < 0.8 ? Math.sin(this.t * 60) * 0.04 : 0;
    if (this._iceShell) this._iceShell.position.x = shake;
    if (this.frozenT <= 0) { this.thaw(); this.fx('ice', null, { count: 8 }); this.sfx('break', { pitch: 1.5 }); this.invuln = 0.3; }
  }

  // ---------- death ----------
  die(style = 'poof', hit = null) {
    if (this.dying || this.dead) return;
    this.dead = true; // World contract: dead as soon as die() starts (contacts stop); _removed once the animation ends
    this.stompable = false; this.contactDamage = 0;
    const brawl = hit?.brawl && style === 'poof' && brawlDeath(this, hit); if (brawl) style = 'launch';
    const d = (this.dying = { style, t: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3() });
    this.glow = 0; this.flash = 0; this.alertT = 0;
    const c = this.center();
    if (brawl) { /* it is on its way already */ }
    else if (style === 'squash') { this.sfx('stomp'); this.fx('dust', this.pos, { count: 10, speed: 3 }); this.fx('star', c, { count: 5 }); }
    else if (style === 'launch' || style === 'burn') {
      let dir = hit?.dir?.isVector3 ? hit.dir.clone() : null;
      const from = hit?.from?.pos?.isVector3 ? hit.from.pos : hit?.from?.isVector3 ? hit.from : null;
      if ((!dir || dir.lengthSq() < 1e-4) && from) dir = this.pos.clone().sub(from);
      if (!dir) dir = new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5);
      dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize();
      d.vel.copy(dir).multiplyScalar(6).setY(13); d.spin.set(14 * (rand() < 0.5 ? -1 : 1), 0, 9);
      this.sfx(style === 'burn' ? 'fire' : 'kick'); this.fx(style === 'burn' ? 'fire' : 'star', c, { count: 8 });
      if (style === 'burn') { this.glowColor.setHex(0x221100); this.glow = 0.9; }
    } else { this.sfx('stomp', { pitch: 1.4 }); }
    if (!this.quietDeath) try { this.ctx.events?.emit?.('enemyDied', { entity: this, type: this.part?.type, pos: this.pos.clone(), style }); } catch (e) {}
    this.onDeath?.(style, hit);
  }
  updateDeath(dt) {
    const d = this.dying; d.t += dt; const b = this.rig.base;
    if (d.style === 'squash') {
      const k = Math.min(1, d.t / 0.08); b.scale.set(1 + 0.7 * k, 1 - 0.82 * k, 1 + 0.7 * k);
      if (d.t > 0.5) this.finishDeath();
    } else if (d.style === 'launch' || d.style === 'burn') {
      d.vel.y -= 40 * dt; this.pos.addScaledVector(d.vel, dt);
      this.rig.spin.rotation.x += d.spin.x * dt; this.rig.spin.rotation.z += d.spin.z * dt;
      if (d.t > 1.4) this.finishDeath();
    } else {
      const k = Math.max(0.01, 1 - d.t / 0.22); b.scale.set(1 + (1 - k) * 0.6, k, 1 + (1 - k) * 0.6);
      if (d.t > 0.22) this.finishDeath();
    }
  }
  finishDeath() {
    if (this._removed) return;
    if (!this.dying || this.dying.style !== 'launch') this.fx('poof', this.center(), { count: 12 });
    this._removed = true; this.dead = true; this.onRemoved?.();
    try { this.destroy(); } catch (e) {}
  }
  dispose() {
    this.behavior?.dispose?.(); this.behavior = null;
    if (this._iceCol) { try { this.ctx.world.removeCollider(this._iceCol); } catch (e) {} this._iceCol = null; }
    for (const o of [...this.extras]) this.removeFx(o);
    for (const r of this._mats) r.m.dispose?.();
    if (this._iceShell) { this._iceShell.geometry.dispose(); this._iceShell.parent?.remove(this._iceShell); }
    this.object3D.traverse((o) => { if (o.isMesh && !o.geometry?.userData?.shared) o.geometry?.dispose?.(); });
  }
}
EnemyBase.prototype.onStomp.plain = true; // the ordinary landing: World lets one plain stomp take one foe of a crowd

export function styleFor(kind) {
  switch (kind) {
    case 'stomp': case 'pound': case 'crush': return 'squash';
    case 'fire': return 'burn';
    case 'star': case 'shell': case 'dive': case 'explosion': return 'launch';
    default: return 'poof';
  }
}
const INSTANT = new Set(['stomp', 'pound', 'dive', 'head', 'star', 'shell', 'crush', 'explosion']);
export function disposeTree(o) { o.traverse?.((m) => { if (m.isMesh || m.isLine || m.isPoints) { if (!m.geometry?.userData?.shared) m.geometry?.dispose?.(); if (m.userData.ownMat) m.material?.dispose?.(); } }); }
export { wrapAngle, angleApproach };
