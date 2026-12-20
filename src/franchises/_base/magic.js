// S2 Magic & rules owns. Generic (non-franchise-specific) magic + rules content. Appears under franchise "meadow"
// (tokens carry their own franchise). Default export = array of part defs.
//  Spells (16, defineSpell -> spell_<id>): fireball, ice_bolt, chain_lightning, heal, shield_bubble, blink, levitate, gust,
//    quake, time_slow, summon_sprite, star_rain, bubble_trap, spring_leap, treasure_magnet, sparkle_nova
//  Pickups: mana_potion, mana_crystal, soul_wisp; tokens <fr>_token / <fr>_token_capsule (x9 franchises)
//  Sports: sport_ball (defineProp), sport_soccer_goal, sport_hoop, sport_target, sport_bowling_pin, delivery_pad
//  Objective markers: race_ring (numbered), finish_line
//  Hidden helpers: magic_fireball, magic_star_drop (projectiles), magic_bolt, magic_ice_block, magic_helper_sprite
import * as THREE from 'three';
import { defineSpell, defineProjectile, defineProp } from '../../systems/api.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { Entity } from '../../play/Entity.js';
import { materialMark, updateMark } from '../../play/materialMark.js';
import { FRANCHISES, MASK } from '../../core/constants.js';
import { box, sensorCyl } from '../../collision/shapes.js';
import { makeGoalPart, makePinPart } from '../../systems/sports.js';

// ------------------------------------------------------------------ shared helpers (no work at import time)
const G = {};
const sharedGeo = (name, make) => { let g = G[name]; if (!g) { g = make(); g.userData.shared = true; G[name] = g; } return g; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), IDENTITY = new THREE.Quaternion();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const actorPoint = (e, h, out) => e.ctx?.worldRef?.gravity?.aimPoint(e, h, out) || out.copy(e.pos).addScaledVector(UP, h);
const chest = (p, out = V()) => actorPoint(p, p.scale || 1, out);
const say = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const isPl = (o) => !!o && (o.isPlayer || o.isPlayerController);

export function isFoe(e) {
  if (!e || !e.isActor || e.dead || e.dying || e.alive === false) return false;
  if (e.isProp || e.isProjectile || e.friendly || e.isSummon || e.isMount || e.isCraft || e.mountable || e.isTarget || e.isPin || e.isPlayer) return false;
  return !!(e.isEnemy || e.def?.category === 'enemies');
}
const foesNear = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, isFoe) || [];
const centerOf = (e, out = V()) => actorPoint(e, (e.body?.height ?? 1) * 0.5, out);

// soft auto-aim: aiming = camera ray; enemy under reticle; nearest foe within 35 deg of facing (25 m); else facing
function castDir(p, ctx, aim, out = V()) {
  const from = chest(p, _a);
  if (aim?.entity && isFoe(aim.entity)) return out.copy(centerOf(aim.entity, _b)).sub(from).normalize();
  if ((p.aiming || ctx.aim?.active) && aim?.dir) return out.copy(aim.dir).normalize();
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); let best = null, bs = -Infinity;
  for (const e of foesNear(ctx, p.pos, 25)) {
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.1) continue;
    const dot = (dx * fx + dz * fz) / d; if (dot < 0.82) continue; const s = dot * 2 - d / 25; if (s > bs) { bs = s; best = e; }
  }
  if (best) return out.copy(centerOf(best, _b)).sub(from).normalize();
  return out.set(fx, 0, fz);
}
const faceDir = (p, d) => { if (Math.abs(d.x) + Math.abs(d.z) > 1e-3) p.yaw = Math.atan2(d.x, d.z); };

// Spells simulate in the caster's frame, while their meshes live in the
// scene. Keep a trail in its launch frame. Only worn effects follow turns.
function orientEffect(ctx, group, follow) {
  const frame = ctx.worldRef?.gravity?.inFrame;
  if (frame) group.quaternion.copy(frame.q); else group.quaternion.identity();
  if (follow && ctx.player?._laneOffset) group.position.copy(ctx.player._laneOffset);
  else group.position.set(0, 0, 0);
}
function tempVis(ctx, obj, dur, step, follow = false) {
  const root = ctx.root || ctx.scene; if (!root) return null;
  const holder = new THREE.Group(); holder.add(obj);
  orientEffect(ctx, holder, follow);
  step?.(obj, 0, 0);
  root.add(holder);
  const end = () => {
    holder.parent?.remove(holder);
    obj.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose(); });
  };
  return ctx.spells?.effect?.({ dur, step: (dt, k, e) => {
    if (follow) orientEffect(ctx, holder, true);
    step?.(obj, k, dt, e);
  }, end }) || (setTimeout(end, dur * 1000), null);
}
// jagged bolt between points (cylinder segments, shared geometry)
function boltMesh(ctx, a, b, color = 0x9fe8ff, width = 0.07) {
  const kit = ctx.kit; const g = new THREE.Group();
  const geo = sharedGeo('unitCyl', () => new THREE.CylinderGeometry(1, 1, 1, 5));
  const m = kit.glow(color), core = kit.glow(0xffffff);
  const n = 6; let prev = a.clone();
  for (let i = 1; i <= n; i++) {
    const t = i / n; const pt = a.clone().lerp(b, t);
    if (i < n) pt.add(_c.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7));
    const mid = prev.clone().add(pt).multiplyScalar(0.5), d = pt.clone().sub(prev), len = d.length();
    for (const [mat, w] of [[m, width], [core, width * 0.4]]) {
      const s = new THREE.Mesh(geo, mat); s.position.copy(mid); s.quaternion.setFromUnitVectors(UP, d.clone().normalize()); s.scale.set(w, len, w); g.add(s);
    }
    prev = pt;
  }
  return g;
}

// suspend an actor (freeze / bubble): stops its update; restore() resumes. Prefers an S3 freeze(dur) hook when present.
function suspend(e, dur, step) {
  if (!e || e._suspended) return false;
  const own = Object.prototype.hasOwnProperty.call(e, 'update'), prev = e.update;
  const cd = e.contactDamage;
  e._suspended = { own, prev, cd, t: dur };
  e.frozen = true; e.contactDamage = 0; if (e.body?.vel) e.body.vel.set(0, 0, 0);
  e.update = function (dt, ctx) { const s = this._suspended; if (!s) return; s.t -= dt; try { step?.(this, dt, s); this._flashStep?.(dt); } catch (err) {} if (s.t <= 0 || this.dead) release(this); };
  return true;
}
function release(e) {
  const s = e?._suspended; if (!s) return;
  if (s.own) e.update = s.prev; else delete e.update;
  e._suspended = null; e.frozen = false; if (!e.dead) e.contactDamage = s.cd;
  s.end?.();
}

// ------------------------------------------------------------------ hidden helper entities
const MAGIC_BOLT_STYLE = { ice: { color: 0x8fe3ff, trail: 'ice', speed: 26 }, bubble: { color: 0x7fd8ff, trail: 'bubble', speed: 15 } };
class MagicBolt extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    this.kind = part.props?.kind || 'ice'; this.st = MAGIC_BOLT_STYLE[this.kind] || MAGIC_BOLT_STYLE.ice;
    this.life = 1.6; this.level = 1; this.owner = null; this.trailT = 0; this.vel = this.vel || V(Math.sin(this.yaw) * this.st.speed, 0, Math.cos(this.yaw) * this.st.speed);
    this.isProjectile = true; this.spin = this.object3D.getObjectByName('spin');
  }
  update(dt, ctx) {
    if ((this.life -= dt) <= 0) return this.strike(null, this.pos.clone());
    const sp = this.vel.length();
    if (sp > 1e-3) {
      _a.copy(this.vel).divideScalar(sp);
      let hit = null; try { hit = ctx.world.raycast(this.pos, _a, sp * dt + 0.2, MASK.SOLID); } catch (e) {}
      if (hit && hit.collider?.flags?.solid !== false && hit.collider?.owner !== this.ignore) return this.strike(null, hit.point.clone(), hit);
    }
    this.pos.addScaledVector(this.vel, dt);
    if (this.spin) { this.spin.rotation.z += dt * 12; this.spin.rotation.x += dt * 7; }
    for (const e of foesNear(ctx, this.pos, 0.55)) return this.strike(e, this.pos.clone());
    if ((this.trailT -= dt) <= 0) { this.trailT = 0.04; burst(ctx, this.st.trail, this.pos.clone(), { count: 1, size: 0.5, speed: 0.4, color: this.st.color }); }
  }
  strike(e, point) {
    if (this._done) return; this._done = true; const ctx = this.ctx, lv = this.level;
    if (this.kind === 'ice') {
      burst(ctx, 'ice', point, { count: 14, color: 0xbff3ff }); sound(ctx, 'freeze', { pos: point });
      if (e) freezeFoe(ctx, e, 3.5 + lv * 1.5);
      else if (lv >= 2) { // ice patch platform where it hits
        const g = ctx.world?.groundAt?.(point.x, point.z, point.y + 0.5, 3);
        if (g) {
          const ice = ctx.spawn?.('magic_ice_block', { pos: [point.x, g.y - 0.6, point.z], props: { w: 1.6, h: 0.75, d: 1.6, life: 4 } });
          const owner = (g.collider?.original || g.collider)?.owner;
          if (ice) ice.bind(ctx.worldRef?.gravity?.inFrame?.q, owner?.pos && !owner.isActor ? owner : null);
        }
      }
    } else if (this.kind === 'bubble') {
      burst(ctx, 'bubble', point, { count: 16 }); sound(ctx, 'bounce', { pos: point, pitch: 1.6 });
      if (e) bubbleFoe(ctx, e, 2.5 + lv * 0.5, lv);
    }
    this.destroy();
  }
}
function freezeFoe(ctx, e, dur) {
  if (typeof e.freeze === 'function') { try { e.freeze(dur); } catch (err) {} }
  if (e.isBoss) dur = Math.min(dur, 1.8);
  if (!suspend(e, dur)) return false;
  const r = (e.body?.radius ?? 0.5) * 1.25 + 0.15, h = (e.body?.height ?? 1) + 0.25;
  const blk = ctx.spawn?.('magic_ice_block', { pos: actorPoint(e, -0.05, V()), props: { w: r * 2, h, d: r * 2, life: dur } });
  if (blk) {
    blk.victim = e; blk.trap = e._suspended;
    blk.bind(e.gravityFrame?.q);
  }
  return true;
}
function bubbleFoe(ctx, e, dur, lv) {
  if (e._suspended) return;
  const vis = ctx.kit.mesh(sharedGeo('bubble', () => new THREE.SphereGeometry(1, 18, 12)), 0xbfefff, { transparent: true, opacity: 0.4, emissive: 0x2a6f8f });
  const r = (e.body?.radius ?? 0.5) + 0.35; vis.scale.setScalar(Math.max(r, (e.body?.height ?? 1) * 0.6));
  function pose() {
    centerOf(e, vis.position);
    const frame = ctx.worldRef?.gravity?.inFrame;
    if (frame) vis.position.applyQuaternion(frame.q);
  }
  pose();
  const root = ctx.root; root?.add(vis);
  let lift = 0;
  suspend(e, dur, (en, dt, s) => {
    // A turn changes the victim's entire coordinate system. Add this
    // step's rise in the new up instead of retaining the old floor height.
    const next = Math.min(2.6, (1 - s.t / dur) * 4);
    en.pos.y += next - lift; lift = next;
    pose(); vis.rotation.y += dt;
    if (s.t <= 0 && !en.dead) {
      burst(ctx, 'bubble', centerOf(en), { count: 20 }); sound(ctx, 'bounce', { pos: en.pos, pitch: 2 });
      ctx.combat?.hitstop?.(0.04);
      en.onHit?.({ kind: 'magic', damage: lv, from: ctx.player, dir: V(0, -1, 0), pos: en.pos.clone() }, ctx);
    }
  });
  const off = ctx.events?.on?.('entityRemoved', actor => { if (actor === e) release(e); });
  e._suspended.end = () => { off?.(); vis.parent?.remove(vis); };
}

class IceBlock extends Entity {
  constructor(part, ctx) { super(part, ctx); this.life = +part.props?.life || 4; this.t = 0; this.victim = null; this.vis = this.object3D.getObjectByName('ice'); if (this.vis) this.vis.scale.setScalar(0.2); }
  bind(rotation, support) {
    if (!rotation && !support) return;
    const m = this.arenaMark = materialMark(this.pos, rotation || new THREE.Quaternion(), support);
    this._colTilt = m.rotation.toArray();
    this.ctx.world?._refreshOwner?.(this);
  }
  update(dt, ctx) {
    this.t += dt;
    if (this.victim) {
      const v = this.victim, rotation = v.gravityFrame?.q;
      actorPoint(v, -0.05, this.pos);
      if (rotation) {
        if (!this.arenaMark) this.bind(rotation);
        else if (this.arenaMark.rotation.angleTo(rotation) > 1e-7) {
          this.arenaMark.rotation.copy(rotation); this._colTilt = rotation.toArray();
        }
      } else if (this.arenaMark) {
        this._colTilt = this.arenaMark = null; this.object3D.quaternion.identity();
      }
    } else if (this.arenaMark) {
      const m = updateMark(this.arenaMark);
      this.pos.copy(m.pos);
      if (this.markTurn !== m.turn) { this.markTurn = m.turn; this._colTilt = m.rotation.toArray(); }
    }
    if (this.vis) { const k = Math.min(1, this.t / 0.15); this.vis.scale.setScalar(0.2 + 0.8 * k); const end = this.life - this.t; if (end < 0.8) this.vis.position.x = Math.sin(this.t * 60) * 0.03; }
    if (this.t >= this.life || (this.victim && this.victim.alive === false)) {
      const c = V(0, 0.6, 0); if (this.arenaMark) c.applyQuaternion(this.arenaMark.rotation); c.add(this.pos);
      burst(ctx, 'ice', c, { count: 18 }); burst(ctx, 'debris', c, { count: 6, color: 0xcff6ff }); sound(ctx, 'break', { pos: c, pitch: 1.4 });
      this.dispose(); this.destroy();
    }
  }
  dispose() { if (this.victim && this.victim._suspended === this.trap) release(this.victim); }
  onHit(hit) { if (hit?.kind === 'fire' || hit?.kind === 'explosion') { this.t = this.life; } }
}

class HelperSprite extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.isSummon = true; this.friendly = true; this.t = Math.random() * 6; this.life = +part.props?.life || 18; this.cd = 0.5; this.target = null; this.dash = 0;
    this.home = V(); this.vel = V(); this.wing = this.object3D.getObjectByName('wings');
    try { if (ctx.spells) ctx.spells.summons = (ctx.spells.summons | 0) + 1; } catch (e) {}
  }
  update(dt, ctx) {
    this.t += dt; this.life -= dt; if (this.cd > 0) this.cd -= dt;
    const p = ctx.player; if (!p?.pos || this.life <= 0) return this.vanish();
    // Summons update in scene coordinates. Stay upright over the caster,
    // including while the player transitions to a different support.
    const frame = p.gravityFrame;
    this.towerBasis = frame?.q || IDENTITY;
    if (this.wing) this.wing.rotation.z = Math.sin(this.t * 30) * 0.5;
    if (this.target && !isFoe(this.target)) this.target = null;
    if (!this.target && this.cd <= 0) { let bd = 12 * 12; for (const e of foesNear(ctx, p.pos, 12)) { const d = e.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; this.target = e; } } }
    const ang = this.t * 2.2 + (this.part.props?.slot || 0) * Math.PI;
    if (this.target && this.cd <= 0) { centerOf(this.target, _a); }
    else _a.set(Math.cos(ang) * 1.4, 1.9 + Math.sin(this.t * 3) * 0.2, Math.sin(ang) * 1.4).applyQuaternion(this.towerBasis).add(p.pos);
    _b.copy(_a).sub(this.pos); const d = _b.length();
    const speed = this.target && this.cd <= 0 ? 16 : Math.min(14, 3 + d * 4);
    if (d > 1e-3) this.pos.addScaledVector(_b, Math.min(1, (speed * dt) / d));
    const bearing = _c.copy(_b).applyQuaternion(frame?.inv || IDENTITY);
    if (Math.abs(bearing.x) + Math.abs(bearing.z) > 0.05) this.yaw = Math.atan2(bearing.x, bearing.z);
    if (this.target && this.cd <= 0 && d < 0.8) {
      const e = this.target; this.cd = 0.9; this.target = null;
      try { e.onHit?.({ kind: 'magic', damage: 1, from: p, dir: bearing.clone().setY(0).normalize().applyQuaternion(this.towerBasis), pos: e.pos.clone() }, ctx); } catch (err) {}
      burst(ctx, 'star', this.pos.clone(), { count: 6 }); burst(ctx, 'magic', this.pos.clone(), { count: 8, color: 0xffe36b }); sound(ctx, 'zap', { pos: this.pos, pitch: 1.6 });
      this.pos.add(_a.set(0, 1.2, 0).applyQuaternion(this.towerBasis));
    }
    if (((this.t * 10) | 0) % 3 === 0) burst(ctx, 'sparkle', this.pos.clone(), { count: 1, size: 0.3, speed: 0.2, color: 0xffe36b });
    if (this.pos.distanceToSquared(p.pos) > 40 * 40) this.pos.set(0, 2, 0).applyQuaternion(this.towerBasis).add(p.pos);
  }
  vanish() { if (!this.alive) return; burst(this.ctx, 'poof', this.pos.clone(), { count: 8 }); this.destroy(); }
  dispose() {
    if (this._v) return;
    this._v = true;
    const s = this.ctx.spells;
    if (s) s.summons = Math.max(0, (s.summons | 0) - 1);
  }
}

const hiddenDefs = [
  { id: 'magic_bolt', category: 'spells', label: 'Magic Bolt', hidden: true, size: [0.4, 0.4, 0.4], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => {
      const kind = part.props?.kind || 'ice', spin = kit.group(); spin.name = 'spin';
      if (kind === 'bubble') { spin.add(kit.at(kit.mesh(sharedGeo('bubbleS', () => new THREE.SphereGeometry(0.32, 14, 10)), 0xbfefff, { transparent: true, opacity: 0.55, emissive: 0x3a8fb0 }), 0, 0, 0)); }
      else { const g = sharedGeo('iceShard', () => new THREE.OctahedronGeometry(0.26, 0)); const m = new THREE.Mesh(g, kit.glow(0xbff3ff)); m.scale.set(0.8, 0.8, 1.6); spin.add(m); const h = new THREE.Mesh(g, kit.glow(0x58c8ff, { opacity: 0.5 })); h.scale.setScalar(1.5); spin.add(h); }
      spin.position.y = 0; return kit.group(spin);
    },
    create: (part, ctx) => new MagicBolt(part, ctx) },
  { id: 'magic_ice_block', category: 'spells', label: 'Ice Block', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => {
      const w = +part.props?.w || 1.2, h = +part.props?.h || 1.2, d = +part.props?.d || w;
      const ice = kit.group(kit.roundedBox(w, h, d, Math.min(0.15, h * 0.2), 0xbdefff, { transparent: true, opacity: 0.62, emissive: 0x2f7fa8, emissiveIntensity: 0.6 }));
      const top = kit.roundedBox(w * 0.96, 0.1, d * 0.96, 0.04, 0xf2fdff); top.position.y = h - 0.06; ice.add(top);
      for (let i = 0; i < 3; i++) { const c = kit.cone(0.12, 0.3, 0xe6fbff, 5); c.position.set((i - 1) * w * 0.3, h - 0.05, (i % 2 ? 1 : -1) * d * 0.25); c.rotation.z = (i - 1) * 0.3; ice.add(c); }
      ice.name = 'ice'; return kit.group(ice);
    },
    colliders: (part) => { const w = +part.props?.w || 1.2, h = +part.props?.h || 1.2, d = +part.props?.d || w; return [box(w, h, d, [0, 0, 0], { ice: true })]; },
    create: (part, ctx) => new IceBlock(part, ctx) },
  { id: 'magic_helper_sprite', category: 'spells', label: 'Helper Sprite', hidden: true, size: [0.6, 0.6, 0.6], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group(); const body = kit.sphere(0.24, 0xffe36b, { emissive: 0xffb300, emissiveIntensity: 0.6 }); body.position.y = -0.24; g.add(body);
      const halo = new THREE.Mesh(sharedGeo('spriteHalo', () => new THREE.SphereGeometry(0.4, 12, 8)), kit.glow(0xfff3a0, { opacity: 0.3 })); g.add(halo);
      const e = kit.eyes(0.07, 0.11); e.position.set(0, 0.0, 0.2); g.add(e);
      const wings = kit.group(); wings.name = 'wings';
      for (const s of [-1, 1]) { const w = kit.blob(0.16, 0xffffff, { transparent: true, opacity: 0.8 }, 1.4, 0.4, 0.8); w.position.set(s * 0.3, 0.05, -0.08); w.rotation.z = s * 0.4; wings.add(w); }
      g.add(wings); return g;
    },
    create: (part, ctx) => new HelperSprite(part, ctx) },
];

// projectiles (defineProjectile records + hidden parts)
const fireballProj = defineProjectile({ id: 'magic_fireball', speed: 24, radius: 0.32, life: 2.2, hit: { kind: 'fire', damage: 2, element: 'fire' }, trail: 'ember', color: 0xff7a1a,
  buildMesh: (kit) => {
    const g = kit.group(); const core = kit.sphere(0.2, 0xfff0a0, { emissive: 0xffd040 }); core.position.y = 0.12; g.add(core);
    const shell = new THREE.Mesh(sharedGeo('fbShell', () => new THREE.SphereGeometry(0.34, 12, 8)), kit.glow(0xff6a1a, { opacity: 0.75 })); shell.position.y = 0.32; g.add(shell);
    const tail = kit.cone(0.3, 0.7, 0xff9a2e, 8, { emissive: 0xff5a00 }); tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.32, -0.15); g.add(tail);
    return g;
  },
  onImpact: (proj, info, ctx) => {
    const p = info.point; burst(ctx, 'fire', p, { count: 12, size: 0.9 }); burst(ctx, 'ember', p, { count: 8 });
    if ((proj.level | 0) >= 2 && !info.expired) ctx.combat?.explode?.(p, 2 + proj.level * 0.4, { kind: 'fire', damage: 2, owner: ctx.player, from: ctx.player });
    else sound(ctx, 'fire', { pos: p });
  } });
const starDropProj = defineProjectile({ id: 'magic_star_drop', speed: 18, gravity: 14, radius: 0.3, life: 3, hit: { kind: 'star', damage: 3 }, trail: 'sparkle', color: 0xffe14a,
  buildMesh: (kit) => { const s = kit.star(0.32, 0.14, 0xffe14a, { emissive: 0xffb000, emissiveIntensity: 0.5 }); return kit.group(s); },
  onImpact: (proj, info, ctx) => {
    const p = info.point; burst(ctx, 'star', p, { count: 5 }); burst(ctx, 'sparkle', p, { count: 8, color: 0xffe14a }); sound(ctx, 'star', { pos: p, volume: 0.35, pitch: 1.3 + Math.random() * 0.4 });
    for (const e of foesNear(ctx, p, 1.5)) { try { e.onHit?.({ kind: 'star', damage: 3, from: ctx.player, dir: V(0, -1, 0), pos: p.clone() }, ctx); } catch (err) {} }
  } });

// ------------------------------------------------------------------ spell icons (small meshes on the pickup card)
const icon = {
  fire: (kit) => { const g = kit.group(kit.sphere(0.11, 0xffd040, { emissive: 0xff8a00 })); const c = kit.cone(0.1, 0.22, 0xff5a1a, 8, { emissive: 0xff3a00 }); c.position.y = 0.1; g.add(c); return g; },
  ice: (kit) => { const m = new THREE.Mesh(sharedGeo('icoIce', () => new THREE.OctahedronGeometry(0.13, 0)), kit.mat(0xbff3ff, { emissive: 0x3aa8d8 })); m.scale.y = 1.5; m.position.y = 0.18; return kit.group(m); },
  bolt: (kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const b = kit.box(0.05, 0.13, 0.05, 0xfff36b, { emissive: 0xffd000 }); b.position.set((i % 2 ? 0.04 : -0.04), i * 0.1, 0); b.rotation.z = i % 2 ? -0.6 : 0.6; g.add(b); } return g; },
  heart: (kit) => kit.heart(0.26, 0xff5a8a),
  bubble: (kit) => kit.group(kit.sphere(0.14, 0xbfefff, { transparent: true, opacity: 0.7, emissive: 0x2a8fb0 })),
  ring: (kit) => { const t = kit.torus(0.11, 0.03, 0xc58cff, { emissive: 0x7a3aff }); return kit.group(t); },
  cloud: (kit) => kit.cloud(0.22, 0xffffff),
  swirl: (kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const t = kit.torus(0.06 + i * 0.03, 0.015, 0xb8f5d0); t.position.y = i * 0.05; t.rotation.x = Math.PI / 2; g.add(t); } return g; },
  rock: (kit) => { const m = new THREE.Mesh(sharedGeo('icoRock', () => new THREE.DodecahedronGeometry(0.13, 0)), kit.mat(0xa07a55)); m.position.y = 0.13; return kit.group(m); },
  clock: (kit) => { const d = kit.disc(0.14, 0.04, 0xfff6e0); d.rotation.x = Math.PI / 2; d.position.set(0, 0.14, 0); const h = kit.box(0.02, 0.1, 0.02, 0x2a3252); h.position.set(0, 0.14, 0.03); return kit.group(d, h); },
  sprite: (kit) => { const g = kit.group(kit.sphere(0.11, 0xffe36b, { emissive: 0xffb300, emissiveIntensity: 0.5 })); const e = kit.eyes(0.04, 0.06); e.position.set(0, 0.11, 0.1); g.add(e); return g; },
  stars: (kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const s = kit.star(0.07, 0.04, 0xffe14a, { emissive: 0xffb000 }); s.position.set((i - 1) * 0.1, (i % 2) * 0.1, 0); g.add(s); } return g; },
  spring: (kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const t = kit.torus(0.08, 0.02, 0x9fe86b); t.rotation.x = Math.PI / 2; t.position.y = i * 0.07; g.add(t); } return g; },
  magnet: (kit) => { const g = kit.group(); const t = new THREE.Mesh(sharedGeo('icoMag', () => new THREE.TorusGeometry(0.1, 0.04, 6, 14, Math.PI)), kit.mat(0xff4d4d)); t.rotation.z = Math.PI; t.position.y = 0.16; g.add(t); for (const s of [-1, 1]) { const b = kit.box(0.08, 0.06, 0.08, 0xe6ecf5); b.position.set(s * 0.1, 0.1, 0); g.add(b); } return g; },
  nova: (kit) => kit.group(kit.star(0.16, 0.06, 0xff8ae0, { emissive: 0xff3ac8, emissiveIntensity: 0.5 })),
};

// ------------------------------------------------------------------ spells
const spells = [
  defineSpell({ id: 'fireball', label: 'Fireball', color: 0xff6a1a, glyph: '\u{1F525}', mana: 18, cooldown: 0.55, tags: ['fire', 'attack'], buildMesh: icon.fire,
    description: 'Hurl a blazing fireball. Lv2 explodes on impact, Lv3 throws three.',
    cast: (p, ctx, aim, lv) => {
      const d = castDir(p, ctx, aim); faceDir(p, d); const from = chest(p).addScaledVector(d, 0.7);
      const n = lv >= 3 ? 3 : 1; let ok = false;
      for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * 0.16, dd = d.clone().applyAxisAngle(UP, a);
        const e = ctx.combat?.fire?.('magic_fireball', { from, dir: dd, owner: p, speedMul: 1 + (lv - 1) * 0.15 }); if (e) { e.level = lv; ok = true; }
      }
      if (ok) { sound(ctx, 'fire', { pos: p.pos }); burst(ctx, 'fire', from, { count: 6, size: 0.6 }); }
      return ok;
    } }),
  defineSpell({ id: 'ice_bolt', label: 'Frost Bolt', color: 0x6fd8ff, glyph: '❄', mana: 22, cooldown: 0.9, tags: ['ice', 'freeze', 'platform'], buildMesh: icon.ice,
    description: 'Freezes an enemy solid into an ice block you can stand on. Lv2+ makes ice platforms where it lands.',
    cast: (p, ctx, aim, lv) => {
      const d = castDir(p, ctx, aim); faceDir(p, d); const from = chest(p).addScaledVector(d, 0.7);
      const e = ctx.spawn?.('magic_bolt', { pos: [from.x, from.y, from.z], yawRad: Math.atan2(d.x, d.z), props: { kind: 'ice' }, vel: [d.x * 26, d.y * 26, d.z * 26] });
      if (!e) return false; e.level = lv; e.owner = p; sound(ctx, 'freeze', { pos: from, pitch: 1.3 }); burst(ctx, 'ice', from, { count: 6 });
      return true;
    } }),
  defineSpell({ id: 'chain_lightning', label: 'Chain Lightning', color: 0x9fe8ff, glyph: '⚡', mana: 28, cooldown: 1.4, tags: ['shock', 'lightning', 'attack'], buildMesh: icon.bolt,
    description: 'Lightning leaps between up to 3 enemies (+1 per level).',
    cast: (p, ctx, aim, lv) => {
      const from = chest(p), d = castDir(p, ctx, aim);
      let first = aim?.entity && isFoe(aim.entity) ? aim.entity : null;
      if (!first) { let bs = -Infinity; for (const e of foesNear(ctx, p.pos, 18)) { const v = centerOf(e, _b).sub(from); const dist = v.length(); const dot = v.dot(d) / Math.max(0.01, dist); if (dot < 0.6) continue; const s = dot * 3 - dist / 18; if (s > bs) { bs = s; first = e; } } }
      if (!first) { say(ctx, 'No target in reach'); sound(ctx, 'empty'); return false; }
      faceDir(p, centerOf(first, _b).sub(from));
      const hits = [first], max = 2 + lv; let cur = first;
      while (hits.length < max) { let nx = null, bd = 8 * 8; for (const e of foesNear(ctx, cur.pos, 8)) { if (hits.includes(e)) continue; const dd = e.pos.distanceToSquared(cur.pos); if (dd < bd) { bd = dd; nx = e; } } if (!nx) break; hits.push(nx); cur = nx; }
      let a = from.clone(); const grp = new THREE.Group();
      for (const e of hits) {
        const b = centerOf(e, V()); grp.add(boltMesh(ctx, a, b)); burst(ctx, 'shock', b, { count: 10, color: 0x9fe8ff });
        try { e.onHit?.({ kind: 'shock', damage: 1 + (lv >= 3 ? 1 : 0), element: 'shock', from: p, dir: b.clone().sub(a).setY(0).normalize(), pos: b.clone() }, ctx); } catch (err) { console.error(err); }
        a = b;
      }
      tempVis(ctx, grp, 0.28, (o, k) => { o.visible = Math.sin(k * 40) > -0.6; });
      sound(ctx, 'zap', { pos: from }); try { ctx.camera?.shake?.(0.12, 150); } catch (e) {}
      return true;
    } }),
  defineSpell({ id: 'heal', label: 'Mend', color: 0x6cf08a, glyph: '♥', mana: 35, cooldown: 3, tags: ['heal', 'support'], buildMesh: icon.heart,
    description: 'Restore a heart (two at Lv3).',
    cast: (p, ctx, aim, lv) => {
      const g = ctx.game; if (!g || g.hearts >= g.maxHearts) { say(ctx, 'Already full of hearts!'); return false; }
      g.heal(lv >= 3 ? 2 : 1); sound(ctx, 'heal', { pos: p.pos }); sound(ctx, 'oneup', { pos: p.pos, volume: 0.5 });
      const c = chest(p); burst(ctx, 'sparkle', c, { count: 18, color: 0x6cf08a }); burst(ctx, 'ring', c, { color: 0x6cf08a, size: 1.6 });
      const h = ctx.kit.heart(0.4, 0xff5a8a); h.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      tempVis(ctx, h, 0.9, (o, k) => { o.position.set(p.pos.x, p.pos.y + 2 + k * 1.2, p.pos.z); o.rotation.y = k * 8; o.scale.setScalar(k < 0.2 ? k * 5 : 1 - Math.max(0, k - 0.7) * 3.3); }, true);
      return true;
    } }),
  defineSpell({ id: 'shield_bubble', label: 'Shield Bubble', color: 0x7fd8ff, glyph: '\u{1F6E1}', mana: 40, cooldown: 6, tags: ['shield', 'support'], buildMesh: icon.bubble,
    description: 'A bubble that absorbs 2 hits (3 at Lv3) for 15 s.',
    cast: (p, ctx, aim, lv) => {
      const kit = ctx.kit; const hits0 = lv >= 3 ? 3 : 2;
      if (ctx.spells.shield?.eff && !ctx.spells.shield.eff.done) { const o = ctx.spells.shield; o.hits = Math.max(o.hits, hits0); o.eff.t = 0; sound(ctx, 'powerup', { pos: p.pos, pitch: 1.3 }); return true; }
      const bub = new THREE.Group();
      const shell = new THREE.Mesh(sharedGeo('shield', () => new THREE.SphereGeometry(1.15, 24, 16)), kit.mat(0x9fe6ff, { transparent: true, opacity: 0.28, emissive: 0x3aa8d8, emissiveIntensity: 0.8 }));
      const rim = new THREE.Mesh(sharedGeo('shieldRim', () => new THREE.TorusGeometry(1.15, 0.03, 6, 40)), kit.glow(0xdff8ff, { opacity: 0.8 })); rim.rotation.x = Math.PI / 2;
      bub.add(shell, rim); bub.traverse((o) => { o.castShadow = false; });
      const st = { hits: hits0 };
      const own = Object.prototype.hasOwnProperty.call(p, 'hurt'), prev = p.hurt;
      const shieldHurt = function (n, o) {
        if (st.hits > 0 && !this.dead && !this.invincible && !(this.iframes > 0)) {
          st.hits--; this.iframes = Math.max(this.iframes || 0, 0.8);
          const c = chest(this); burst(ctx, 'bubble', c, { count: 14 }); burst(ctx, 'ring', c, { color: 0x9fe6ff, size: 1.8 }); sound(ctx, 'clang', { pos: c, pitch: 1.6 });
          try { ctx.events?.emit('spell', { deck: ctx.spells.deck, selected: ctx.spells.selected, shield: st.hits }); } catch (e) {}
          if (st.hits <= 0) eff.t = eff.dur; return false;
        }
        return prev.call(this, n, o);
      };
      p.hurt = shieldHurt; ctx.spells.shield = st;
      const holder = new THREE.Group(); holder.add(bub);
      const step = (dt, k) => {
        orientEffect(ctx, holder, true);
        bub.position.set(p.pos.x, p.pos.y + 0.95 * (p.scale || 1), p.pos.z); rim.rotation.z += dt * 2; bub.rotation.y += dt;
        const pulse = 1 + Math.sin(ctx.time * 6) * 0.03 + (st.hits < hits0 ? 0.06 : 0); bub.scale.setScalar(pulse * (k > 0.85 && Math.sin(ctx.time * 30) > 0 ? 0.9 : 1));
        bub.visible = !p.dead;
      };
      const eff = ctx.spells.effect({ dur: 15, tag: 'shield', step, end: () => {
        holder.parent?.remove(holder); if (p.hurt === shieldHurt) { if (own) p.hurt = prev; else delete p.hurt; } if (ctx.spells.shield === st) ctx.spells.shield = null;
        burst(ctx, 'bubble', chest(p), { count: 18 }); sound(ctx, 'bounce', { pos: p.pos, pitch: 1.8 });
      } });
      st.eff = eff; step(0, 0); (ctx.root || ctx.scene).add(holder); sound(ctx, 'powerup', { pos: p.pos, pitch: 1.3 });
      return true;
    } }),
  defineSpell({ id: 'blink', label: 'Blink', color: 0xc58cff, glyph: '⇨', mana: 20, cooldown: 1.2, tags: ['teleport', 'movement'], buildMesh: icon.ring,
    description: 'Teleport forward (9 m, +2 m per level). Stops at walls.',
    cast: (p, ctx, aim, lv) => {
      if (p.mounted) return false;
      const d = (p.aiming || ctx.aim?.active) && aim?.dir ? aim.dir.clone() : V(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      d.y = Math.max(-0.3, Math.min(0.5, d.y)); d.normalize();
      const dist = 7 + lv * 2, from = chest(p, V()); let reach = dist;
      for (const yo of [-0.6, 0, 0.6]) { let hit = null; try { hit = ctx.world.raycast(_a.set(from.x, from.y + yo, from.z), d, dist + 0.6, MASK.SOLID); } catch (e) {} if (hit && !hit.collider?.flags?.oneWay) reach = Math.min(reach, Math.max(0, hit.dist - 0.6)); }
      if (reach < 0.8) { say(ctx, 'Blocked!'); return false; }
      const to = from.clone().addScaledVector(d, reach); to.y -= 1.0 * (p.scale || 1);
      const g = ctx.world?.groundAt?.(to.x, to.z, to.y + 1.2, 1.4); if (g) to.y = Math.max(to.y, g.y + 0.02);
      const old = p.pos.clone();
      burst(ctx, 'magic', chest(p), { count: 18, color: 0xc58cff }); burst(ctx, 'ring', chest(p), { color: 0xc58cff, size: 1.4 });
      const vx = p.vel?.x || 0, vz = p.vel?.z || 0;
      if (typeof p.teleport === 'function') p.teleport(to, p.yaw); else p.pos.copy(to);
      if (p.vel) { p.vel.x = vx * 0.6; p.vel.z = vz * 0.6; }
      const trail = new THREE.Group(); const m = ctx.kit.glow(0xd9b8ff, { opacity: 0.45 }); const geo = sharedGeo('blinkGhost', () => { const g2 = new THREE.CapsuleGeometry(0.35, 0.8, 4, 8); g2.translate(0, 0.75, 0); return g2; });
      for (let i = 0; i < 4; i++) { const gh = new THREE.Mesh(geo, m); gh.position.copy(old).lerp(to, i / 4); gh.castShadow = false; trail.add(gh); }
      tempVis(ctx, trail, 0.35, (o, k) => { o.children.forEach((c, i) => c.scale.setScalar(Math.max(0.01, 1 - k - i * 0.1))); });
      burst(ctx, 'magic', chest(p), { count: 18, color: 0xc58cff }); sound(ctx, 'whoosh', { pos: p.pos, pitch: 1.5 });
      return true;
    } }),
  defineSpell({ id: 'levitate', label: 'Levitate', color: 0xb8e1ff, glyph: '☁', mana: 30, cooldown: 4, tags: ['float', 'movement'], buildMesh: icon.cloud,
    description: 'Float gently upward and hover for 4 s (+1.5 s per level). Jump to drop.',
    cast: (p, ctx, aim, lv) => {
      if (p.mounted) return false;
      const dur = 2.5 + lv * 1.5, y0 = p.pos.y; const cloud = ctx.kit.cloud(0.5, 0xffffff); cloud.traverse((o) => { o.castShadow = false; });
      (ctx.root || ctx.scene).add(cloud);
      let jumpT = 0;
      ctx.spells.effect({ dur, tag: 'levitate', step: (dt, k, e) => {
        if (p.dead || p.mounted) { e.t = e.dur; return; }
        if (ctx.input?.jump?.pressed && e.t > 0.3) { jumpT++; if (jumpT > 0) { e.t = e.dur; return; } }
        const target = e.t < 0.7 ? 3.2 : (y0 + 2.4 - p.pos.y) * 2 + Math.sin(e.t * 3) * 0.4;
        if (p.vel) p.vel.y = Math.max(p.vel.y, Math.min(3.5, target));
        if (p.body) p.body.grounded = false;
        cloud.position.set(p.pos.x, p.pos.y - 0.35, p.pos.z); cloud.rotation.y += dt; cloud.scale.setScalar(k > 0.85 ? (1 - k) * 6.6 : Math.min(1, e.t * 5));
        if (((e.t * 20) | 0) % 2 === 0) burst(ctx, 'sparkle', _a.set(p.pos.x, p.pos.y - 0.2, p.pos.z).clone(), { count: 1, size: 0.3, color: 0xb8e1ff });
      }, end: () => { cloud.parent?.remove(cloud); burst(ctx, 'poof', p.pos.clone(), { count: 6 }); } });
      sound(ctx, 'whoosh', { pos: p.pos, pitch: 0.7 });
      return true;
    } }),
  defineSpell({ id: 'gust', label: 'Gust', color: 0x8ff0c0, glyph: '\u{1F32C}', mana: 16, cooldown: 0.9, tags: ['wind', 'push'], buildMesh: icon.swirl,
    description: 'A blast of wind that shoves enemies and balls away and turns enemy shots around.',
    cast: (p, ctx, aim, lv) => {
      const d = castDir(p, ctx, aim); d.y = 0; d.normalize(); faceDir(p, d);
      const range = 8 + lv * 2, from = chest(p); let n = 0;
      for (const e of ctx.world?.entitiesInRadius?.(p.pos, range, (x) => x !== p && (x.isActor || x.isProjectile)) || []) {
        _b.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z); const dist = _b.length(); if (dist < 0.05) continue; _b.divideScalar(dist);
        if (_b.dot(d) < 0.55) continue;
        const f = (1 - dist / (range + 1)) * (10 + lv * 4);
        if (e.isProjectile) { if (!e.fromPlayer && e.body?.vel) { e.body.vel.reflect(_b).multiplyScalar(1.1); e.owner = p; e.fromPlayerShot = true; } else if (!e.fromPlayer && e.vel) { e.vel.multiplyScalar(-1); } continue; }
        if (e.isProp && e.impulse) { e.impulse(_c.copy(_b).multiplyScalar(f * 1.2).setY(4 + lv), p); n++; continue; }
        if (!isFoe(e)) continue;
        if (lv >= 2) { try { e.onHit?.({ kind: 'magic', damage: 1, from: p, dir: _b.clone(), pos: e.pos.clone(), knock: f }, ctx); } catch (err) {} }
        if (e.body?.vel && !e.dead) { e.body.vel.x += _b.x * f; e.body.vel.z += _b.z * f; e.body.vel.y = Math.max(e.body.vel.y, 5); e.body.grounded = false; }
        n++;
      }
      const kit = ctx.kit; const grp = new THREE.Group(); const geo = sharedGeo('gustRing', () => new THREE.TorusGeometry(0.6, 0.06, 6, 20)); const m = kit.glow(0xd8fff0, { opacity: 0.6 });
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(geo, m); r.userData.o = i * 0.12; grp.add(r); }
      const yaw = Math.atan2(d.x, d.z);
      tempVis(ctx, grp, 0.5, (o, k) => { o.children.forEach((r) => { const kk = Math.max(0, k * 1.4 - r.userData.o); r.position.set(from.x + d.x * kk * range, from.y, from.z + d.z * kk * range); r.rotation.set(0, yaw, 0); r.scale.setScalar(0.5 + kk * 2.5); r.visible = kk > 0 && kk < 1; }); });
      for (let i = 0; i < 6; i++) burst(ctx, 'leaf', from.clone().addScaledVector(d, i * 1.2), { count: 2, speed: 4, color: 0xb8f5d0 });
      sound(ctx, 'whoosh', { pos: from, pitch: 1.1 });
      return true;
    } }),
  defineSpell({ id: 'quake', label: 'Quake Stomp', color: 0xc98a4b, glyph: '\u{1FAA8}', mana: 32, cooldown: 2.5, tags: ['earth', 'stomp', 'area'], buildMesh: icon.rock,
    description: 'Slam the ground: stuns and hurts grounded enemies around you, bounces balls.',
    cast: (p, ctx, aim, lv) => {
      const r = 4.5 + lv * 1.2, c = p.pos.clone();
      for (const e of ctx.world?.entitiesInRadius?.(c, r, (x) => x.isActor && x !== p) || []) {
        if (Math.abs(e.pos.y - c.y) > 2.5) continue;
        if (e.isProp && e.impulse) { e.impulse(_b.set(e.pos.x - c.x, 0, e.pos.z - c.z).normalize().multiplyScalar(3).setY(9), p); continue; }
        if (!isFoe(e)) continue;
        try { e.onHit?.({ kind: 'pound', damage: lv >= 3 ? 2 : 1, from: p, dir: V(e.pos.x - c.x, 0, e.pos.z - c.z).normalize(), pos: e.pos.clone() }, ctx); } catch (err) {}
        if (e.body?.vel && !e.dead) { e.body.vel.y = 9; e.body.grounded = false; }
      }
      const ring = new THREE.Mesh(sharedGeo('quakeRing', () => { const g = new THREE.TorusGeometry(1, 0.12, 6, 36); g.rotateX(Math.PI / 2); return g; }), ctx.kit.mat(0xc98a4b));
      const ring2 = new THREE.Mesh(sharedGeo('quakeRing2', () => { const g = new THREE.RingGeometry(0.85, 1, 36); g.rotateX(-Math.PI / 2); return g; }), ctx.kit.glow(0xffe0a0, { opacity: 0.5, side: THREE.DoubleSide }));
      const grp = new THREE.Group(); grp.add(ring, ring2); grp.position.set(c.x, c.y + 0.08, c.z);
      tempVis(ctx, grp, 0.55, (o, k) => { o.scale.setScalar(0.3 + k * r); o.position.y = c.y + 0.08 + Math.sin(k * Math.PI) * 0.3; });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; burst(ctx, 'debris', V(c.x + Math.cos(a) * 1.5, c.y + 0.2, c.z + Math.sin(a) * 1.5), { count: 1, color: 0xa07a55 }); }
      burst(ctx, 'dust', c, { count: 20, speed: 6 }); burst(ctx, 'ring', c.clone().setY(c.y + 0.1), { color: 0xffe0a0, size: r });
      sound(ctx, 'pound', { pos: c }); sound(ctx, 'explode', { pos: c, volume: 0.5, pitch: 0.6 }); try { ctx.camera?.shake?.(0.5, 400); } catch (e) {}
      if (p.vel && !p.mounted) p.vel.y = Math.max(p.vel.y, 6);
      return true;
    } }),
  defineSpell({ id: 'time_slow', label: 'Slow Time', color: 0xffd27a, glyph: '⌛', mana: 50, cooldown: 12, tags: ['time', 'support'], buildMesh: icon.clock,
    description: 'Everything but you moves at 30% speed for 4 s (+1.5 s per level).',
    cast: (p, ctx, aim, lv) => {
      const w = ctx.worldRef; if (!w || ctx.spells.hasEffect('timeslow')) return false;
      const slow = 0.3, dur = 2.5 + lv * 1.5; w.timeScale = slow;
      ctx.spells.timeSlow = { t: 0, dur };
      ctx.spells.effect({ dur, tag: 'timeslow', step: (dt, k, e) => { if (w.timeScale === 1) w.timeScale = slow; ctx.spells.timeSlow = { t: e.t, dur }; },
        end: () => { if (w.timeScale === slow) w.timeScale = 1; ctx.spells.timeSlow = null; sound(ctx, 'whoosh', { pos: ctx.player?.pos, pitch: 1.6 }); } });
      burst(ctx, 'ring', chest(p), { color: 0xffd27a, size: 6 }); burst(ctx, 'magic', chest(p), { count: 24, color: 0xffd27a }); sound(ctx, 'whoosh', { pos: p.pos, pitch: 0.5 });
      return true;
    } }),
  defineSpell({ id: 'summon_sprite', label: 'Summon Sprite', color: 0xffe36b, glyph: '✧', mana: 45, cooldown: 8, tags: ['summon', 'helper'], buildMesh: icon.sprite,
    description: 'Calls a little sprite that zips at nearby enemies for 18 s. Lv3 calls two.',
    cast: (p, ctx, aim, lv) => {
      const n = lv >= 3 ? 2 : 1; let ok = false;
      for (let i = 0; i < n; i++) {
        if ((ctx.spells.summons | 0) >= 6) break;
        const pos = V(p.pos.x + (i ? -1 : 1), p.pos.y + 2, p.pos.z);
        const e = ctx.spawn?.('magic_helper_sprite', { pos, props: { life: 14 + lv * 4, slot: i } });
        if (e) { e.towerBasis = p.gravityFrame?.q || IDENTITY; ok = true; burst(ctx, 'sparkle', pos, { count: 14, color: 0xffe36b }); burst(ctx, 'ring', pos, { color: 0xffe36b, size: 1 }); }
      }
      if (!ok) say(ctx, 'Too many helpers already!'); else sound(ctx, 'powerup', { pos: p.pos, pitch: 1.6 });
      return ok;
    } }),
  defineSpell({ id: 'star_rain', label: 'Star Shower', color: 0xffe14a, glyph: '★', mana: 60, cooldown: 10, tags: ['star', 'area', 'attack'], buildMesh: icon.stars,
    description: 'Stars rain down around where you aim for 2.5 s. Each star knocks out an enemy.',
    cast: (p, ctx, aim, lv) => {
      const d = castDir(p, ctx, aim); let c;
      if ((p.aiming || ctx.aim?.active) && aim?.point) c = aim.point.clone(); else { const tgt = foesNear(ctx, p.pos, 14)[0]; c = tgt ? tgt.pos.clone() : p.pos.clone().addScaledVector(V(d.x, 0, d.z).normalize(), 6); }
      const r = 3.5 + lv * 0.8, dur = 2.5; let acc = 0;
      // Keep the shower where the cast landed, even as the caster moves.
      const gravity = ctx.worldRef?.gravity, launch = gravity?.inFrame?.q || IDENTITY;
      ctx.spells.effect({ dur, step: (dt) => {
        acc += dt * (8 + lv * 3);
        while (acc >= 1) { acc -= 1; const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r; const from = V(c.x + Math.cos(a) * rr + 1.5, c.y + 13, c.z + Math.sin(a) * rr);
          const inv = gravity?.inFrame?.inv || IDENTITY;
          from.applyQuaternion(launch).applyQuaternion(inv);
          const dir = V(-0.12, -1, 0).applyQuaternion(launch).applyQuaternion(inv);
          const e = ctx.combat?.fire?.('magic_star_drop', { from, dir, owner: p, aimed: true }); if (e) e.fromPlayerShot = true; }
      } });
      burst(ctx, 'ring', c.clone().setY(c.y + 0.1), { color: 0xffe14a, size: r }); sound(ctx, 'star', { pos: c }); sound(ctx, 'whistle', { pos: c, volume: 0.4 });
      return true;
    } }),
  defineSpell({ id: 'bubble_trap', label: 'Bubble Trap', color: 0x7fd8ff, glyph: '○', mana: 24, cooldown: 1.6, tags: ['water', 'trap'], buildMesh: icon.bubble,
    description: 'A slow bubble that traps an enemy, floats it up and pops.',
    cast: (p, ctx, aim, lv) => {
      const d = castDir(p, ctx, aim); faceDir(p, d); const from = chest(p).addScaledVector(d, 0.8);
      const e = ctx.spawn?.('magic_bolt', { pos: [from.x, from.y, from.z], yawRad: Math.atan2(d.x, d.z), props: { kind: 'bubble' }, vel: [d.x * 15, d.y * 15, d.z * 15] });
      if (!e) return false; e.level = lv; e.owner = p; e.life = 2.4; sound(ctx, 'bounce', { pos: from, pitch: 1.4 }); return true;
    } }),
  defineSpell({ id: 'spring_leap', label: 'Spring Leap', color: 0x9fe86b, glyph: '⬆', mana: 18, cooldown: 1.5, tags: ['jump', 'movement'], buildMesh: icon.spring,
    description: 'A magic super-bounce, even in mid-air. Higher per level.',
    cast: (p, ctx, aim, lv) => {
      if (p.mounted || typeof p.bounce !== 'function') return false;
      p.bounce(17 + lv * 3); sound(ctx, 'spring', { pos: p.pos }); burst(ctx, 'ring', p.pos.clone(), { color: 0x9fe86b, size: 1.5 }); burst(ctx, 'sparkle', p.pos.clone(), { count: 12, color: 0x9fe86b });
      return true;
    } }),
  defineSpell({ id: 'treasure_magnet', label: 'Treasure Magnet', color: 0xff6b6b, glyph: '\u{1F9F2}', mana: 30, cooldown: 8, tags: ['coins', 'support'], buildMesh: icon.magnet,
    description: 'Pulls nearby coins and pickups to you for 6 s (+2 s per level).',
    cast: (p, ctx, aim, lv) => {
      const dur = 4 + lv * 2, range = 12 + lv * 2;
      ctx.spells.effect({ dur, tag: 'magnet', step: (dt, k, e) => {
        e.data.t = (e.data.t || 0) + dt;
        const g = ctx.worldRef?.gravity, frame = g?.inFrame;
        for (const c of ctx.world?.entitiesInRadius?.(p.pos, range, (x) => typeof x.collect === 'function' && !x.collected && x.part?.type !== 'goal_star' && !x._gone) || []) {
          // Respect locked and display-only stands. A collectible can stay
          // in scene coordinates while the caster and actors run locally.
          if (c.canCollect && !c.canCollect(ctx)) continue;
          const scene = frame && !g.localVectors.has(c.pos);
          actorPoint(p, .6, _b);
          if (scene) _b.applyQuaternion(frame.q);
          _b.sub(c.pos); const dd = _b.length(); if (dd < 0.05) continue;
          c.pos.addScaledVector(_b, Math.min(1, (14 * dt) / dd)); try { c.setPose?.(c.pos, c.yaw); } catch (err) {}
          // Scene collectibles handle their own touch on the next substep,
          // including visual feedback, in their own frame.
          if (dd < 1.0 && !(scene && c.isCollectible)) { try { c.collect(ctx); } catch (err) {} }
        }
        if (e.data.t > 0.15) { e.data.t = 0; burst(ctx, 'magic', chest(p), { count: 2, color: 0xff6b6b, speed: 2 }); }
      } });
      burst(ctx, 'ring', chest(p), { color: 0xff6b6b, size: range * 0.5 }); sound(ctx, 'powerup', { pos: p.pos, pitch: 0.8 });
      return true;
    } }),
  defineSpell({ id: 'sparkle_nova', label: 'Sparkle Nova', color: 0xff8ae0, glyph: '✸', mana: 34, cooldown: 3, tags: ['area', 'attack'], buildMesh: icon.nova,
    description: 'Burst of sparkles all around you that knocks enemies back.',
    cast: (p, ctx, aim, lv) => {
      const r = 3.2 + lv * 0.9, c = chest(p);
      for (const e of foesNear(ctx, c, r)) { const dir = V(e.pos.x - c.x, 0, e.pos.z - c.z).normalize(); try { e.onHit?.({ kind: 'magic', damage: lv, from: p, dir, pos: e.pos.clone(), knock: 8 }, ctx); } catch (err) {} if (e.body?.vel && !e.dead) { e.body.vel.x += dir.x * 9; e.body.vel.z += dir.z * 9; e.body.vel.y = 6; } }
      const s = new THREE.Mesh(sharedGeo('nova', () => new THREE.IcosahedronGeometry(1, 1)), ctx.kit.glow(0xffb8f0, { opacity: 0.35 })); s.position.copy(c); s.castShadow = false;
      tempVis(ctx, s, 0.35, (o, k) => { o.scale.setScalar(0.3 + k * r); o.rotation.y = k * 3; });
      burst(ctx, 'star', c, { count: 14 }); burst(ctx, 'confetti', c, { count: 24 }); burst(ctx, 'ring', c, { color: 0xff8ae0, size: r });
      sound(ctx, 'star', { pos: c, pitch: 1.4 }); sound(ctx, 'blast', { pos: c, volume: 0.5 });
      return true;
    } }),
];

// ------------------------------------------------------------------ mana pickups
class ManaPickup extends Collectible {
  constructor(part, ctx, o) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: o.radius ?? 0.55, centerY: 0.5 }); this.o = o; this.home0 = this.pos.clone(); }
  update(dt, ctx) {
    if (this.o.wisp && !this.collected) {
      const p = ctx.player; if (p?.pos && !p.dead) {
        _a.set(p.pos.x - this.pos.x, p.pos.y + 0.6 - this.pos.y, p.pos.z - this.pos.z); const d = _a.length();
        if (d < 6 && d > 0.05) { this.pos.addScaledVector(_a, Math.min(1, ((10 - d) * dt) / d)); this.setPose(this.pos, this.yaw); }
      }
      if (((this.t * 12) | 0) % 2 === 0) burst(ctx, 'sparkle', toWorld(this, 0, 0.6, 0), { count: 1, size: 0.25, speed: 0.2, color: 0x9ff7e6 });
    }
    super.update(dt, ctx);
  }
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.5, 0), o = this.o;
    try { ctx.spells?.addMana?.(o.mana); } catch (e) {}
    try { ctx.objectives?.report?.('collect', { tag: o.tag, tags: [this.part.type] }); } catch (e) {}
    sound(ctx, o.wisp ? 'pickup' : 'heal', { pos: p, pitch: o.wisp ? 1.6 : 1.2 }); burst(ctx, 'magic', p, { count: 12, color: o.color }); burst(ctx, 'ring', p, { color: o.color, size: 1 });
  }
}
const pickups = [
  { id: 'mana_potion', category: 'items', label: 'Mana Potion', description: 'Refills 40 mana for your spell deck', tags: ['mana', 'potion', 'magic'], size: [0.6, 0.9, 0.6], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => {
      const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.1;
      const body = kit.sphere(0.26, 0x5aa8ff, { transparent: true, opacity: 0.85, emissive: 0x2a5cff, emissiveIntensity: 0.6 }); spin.add(body);
      const liquid = kit.sphere(0.2, 0x8fd0ff, { emissive: 0x4d8dff }); liquid.position.y = 0.04; spin.add(liquid);
      const neck = kit.cyl(0.08, 0.1, 0.18, 0xdff3ff, 12); neck.position.y = 0.46; spin.add(neck);
      const cork = kit.cyl(0.09, 0.07, 0.1, 0xc98a4b, 10); cork.position.y = 0.62; spin.add(cork);
      const shine = kit.sphere(0.05, 0xffffff, { emissive: 0xffffff }); shine.position.set(0.1, 0.3, 0.17); spin.add(shine);
      const halo = kit.sparkleRing(0.38, 0x7fb8ff); halo.position.y = 0.05; return kit.group(spin, halo);
    },
    colliders: () => [sensorCyl(0.5, 0.9)], create: (part, ctx) => new ManaPickup(part, ctx, { mana: 40, tag: 'mana', color: 0x5aa8ff }) },
  { id: 'mana_crystal', category: 'items', label: 'Mana Crystal', description: 'Fully refills mana', tags: ['mana', 'crystal', 'magic'], size: [0.7, 1.2, 0.7], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => {
      const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.6;
      const g = sharedGeo('manaCrystal', () => new THREE.OctahedronGeometry(0.32, 0)); const m = new THREE.Mesh(g, kit.mat(0x7a8cff, { emissive: 0x3a3aff, emissiveIntensity: 0.6 })); m.scale.y = 1.6; m.castShadow = true; spin.add(m);
      const h = new THREE.Mesh(g, kit.glow(0xb8c4ff, { opacity: 0.35 })); h.scale.set(1.4, 2.1, 1.4); spin.add(h);
      const halo = kit.sparkleRing(0.45, 0x9fa8ff); halo.position.y = 0.05; return kit.group(spin, halo);
    },
    colliders: () => [sensorCyl(0.55, 1.2)], create: (part, ctx) => new ManaPickup(part, ctx, { mana: 100, tag: 'mana', color: 0x7a8cff, radius: 0.65 }) },
  { id: 'soul_wisp', category: 'items', label: 'Soul Wisp', description: 'A friendly wisp that drifts to you: +15 mana', tags: ['mana', 'wisp', 'spirit', 'magic'], size: [0.5, 0.8, 0.5], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => {
      const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.45;
      const core = kit.sphere(0.13, 0xe6fff9, { emissive: 0x6ff7d8 }); core.position.y = -0.13; spin.add(core);
      const glow = new THREE.Mesh(sharedGeo('wispGlow', () => new THREE.SphereGeometry(0.26, 12, 8)), kit.glow(0x6ff7d8, { opacity: 0.35 })); spin.add(glow);
      const tail = kit.cone(0.11, 0.35, 0x9ff7e6, 8, { transparent: true, opacity: 0.6, emissive: 0x3fd8b8 }); tail.rotation.x = Math.PI; tail.position.y = -0.05; spin.add(tail);
      const e = kit.eyes(0.04, 0.07); e.position.set(0, -0.02, 0.11); spin.add(e);
      return kit.group(spin);
    },
    colliders: () => [sensorCyl(0.45, 0.9)], create: (part, ctx) => new ManaPickup(part, ctx, { mana: 15, tag: 'wisp', color: 0x6ff7d8, wisp: true, radius: 0.5 }) },
];

// ------------------------------------------------------------------ franchise tokens (PLAN2 3g)
class TokenPickup extends Collectible {
  constructor(part, ctx, fr, worth) { super(part, ctx, { spinRate: 2.4, bobAmp: 0.14, radius: worth > 1 ? 0.7 : 0.55, centerY: 0.6 }); this.fr = fr; this.worth = worth; }
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.6, 0), f = this.fr;
    const col = ctx.collection; let total = 0;
    try { total = col?.addTokens ? col.addTokens(f.id, this.worth, ctx.events) : 0; } catch (e) { console.error(e); }
    try { ctx.objectives?.report?.('collect', { tag: 'token', tags: [this.part.type, f.id + '_token'], n: this.worth }); } catch (e) {}
    sound(ctx, 'coin', { pos: p, pitch: 0.8 }); sound(ctx, 'pickup', { pos: p }); burst(ctx, 'sparkle', p, { count: 16, color: f.accent }); burst(ctx, 'ring', p, { color: f.color, size: 1.4 });
    if (this.worth > 1) burst(ctx, 'confetti', p, { count: 30 });
    let prog = null; try { prog = col?.progress?.(f.id); } catch (e) {}
    const tail = prog && prog.nextAt != null ? ` (${prog.tokens}/${prog.nextAt})` : prog ? ' (all unlocked!)' : '';
    try { ctx.events?.emit('token', { franchise: f.id, tokens: total, worth: this.worth }); } catch (e) {}
    say(ctx, `+${this.worth} ${f.label} token${this.worth > 1 ? 's' : ''}${tail}`);
  }
}
const tokenMesh = (kit, f, capsule) => {
  const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.6;
  if (capsule) {
    const top = kit.sphere(0.36, f.color, { emissive: f.color, emissiveIntensity: 0.25 }); top.scale.y = 0.85; top.position.y = -0.3; spin.add(top);
    const band = kit.cyl(0.38, 0.38, 0.12, f.accent, 24); band.position.y = -0.06; spin.add(band);
    const bot = kit.sphere(0.36, 0xfff6e0); bot.scale.y = 0.85; bot.position.y = -0.52; spin.add(bot);
    const s = kit.star(0.16, 0.08, f.accent, { emissive: f.accent, emissiveIntensity: 0.4 }); s.position.set(0, -0.2, 0.33); spin.add(s);
  } else {
    const d = kit.cyl(0.36, 0.36, 0.12, f.color, 28, { emissive: f.color, emissiveIntensity: 0.2 }); d.rotation.x = Math.PI / 2; d.position.set(0, 0, -0.06); spin.add(d);
    const rim = kit.torus(0.34, 0.05, f.accent); rim.position.y = -0.39; spin.add(rim);
    const s = kit.star(0.18, 0.08, f.accent, { emissive: f.accent, emissiveIntensity: 0.4 }); s.position.set(0, -0.17, 0.04); spin.add(s);
    const s2 = s.clone(); s2.rotation.y = Math.PI; s2.position.z = -0.04; spin.add(s2);
  }
  const halo = kit.sparkleRing(0.5, f.accent); halo.position.y = 0.05;
  return kit.group(spin, halo);
};
let tokenDefs = null;
function makeTokens() {
  if (tokenDefs) return tokenDefs; tokenDefs = [];
  for (const f of FRANCHISES) {
    tokenDefs.push({ id: `${f.id}_token`, category: 'items', franchise: f.id, tier: 0, label: `${f.label} Token`, tags: ['token', 'unlock', 'collect'],
      description: `Collect ${f.label} tokens to unlock more ${f.label} toys (5 / 15 / 30)`, size: [0.8, 1.2, 0.3], scaleMode: 'none', props: {},
      buildMesh: (part, kit) => tokenMesh(kit, f, false), colliders: () => [sensorCyl(0.55, 1.2)], create: (part, ctx) => new TokenPickup(part, ctx, f, 1) });
    tokenDefs.push({ id: `${f.id}_token_capsule`, category: 'items', franchise: f.id, tier: 0, label: `${f.label} Token Capsule`, tags: ['token', 'unlock', 'capsule'],
      description: `Worth 5 ${f.label} tokens`, size: [0.8, 1.3, 0.8], scaleMode: 'none', props: {},
      buildMesh: (part, kit) => tokenMesh(kit, f, true), colliders: () => [sensorCyl(0.65, 1.3)], create: (part, ctx) => new TokenPickup(part, ctx, f, 5) });
  }
  return tokenDefs;
}

// ------------------------------------------------------------------ sports
const ball = defineProp({ id: 'sport_ball', label: 'Play Ball', radius: 0.38, mass: 0.6, bounce: 0.65, shape: 'ball', kickable: true, carry: 'overhead', throwSpeed: 16, tags: ['ball', 'kickball', 'sports'],
  description: 'A bouncy play ball: kick it, carry it, throw it into goals and hoops',
  buildMesh: (kit) => {
    const r = 0.38, spin = kit.group(); spin.name = 'spin'; spin.position.y = r;
    const b = kit.sphere(r, 0xff5a5a); b.position.y = -r; spin.add(b);
    const band = new THREE.Mesh(sharedGeo('ballBand', () => new THREE.TorusGeometry(r * 1.005, 0.04, 6, 28)), kit.mat(0xffffff)); spin.add(band);
    const band2 = band.clone(); band2.rotation.y = Math.PI / 2; spin.add(band2);
    return kit.group(spin);
  } });

const net = (kit, w, h, d) => { // net made of thin bars (cheap, chunky)
  const g = kit.group(), m = 0xffffff;
  for (let i = 0; i <= 6; i++) { const b = kit.box(0.03, h, 0.03, m); b.position.set(-w / 2 + (w * i) / 6, 0, -d); g.add(b); }
  for (let j = 1; j <= 3; j++) { const b = kit.box(w, 0.03, 0.03, m); b.position.set(0, (h * j) / 4, -d); g.add(b); }
  for (let i = 0; i <= 3; i++) { const b = kit.box(0.03, 0.03, d, m); b.position.set(-w / 2 + (w * i) / 3, h - 0.02, -d / 2); g.add(b); }
  return g;
};
const soccerGoal = makeGoalPart({ id: 'sport_soccer_goal', label: 'Kickball Goal', tag: 'goal', shape: 'box', size: [4.2, 2.3, 1.8], color: 0xffd23f, tags: ['soccer', 'kickball', 'net'],
  description: 'Kick or throw a ball into the net to score. Front faces +Z.',
  sensor: { box: { hx: 1.85, hy: 1.0, hz: 0.45, y0: 0 } },
  buildMesh: (kit) => {
    const W = 4.2, H = 2.3, D = 1.8, g = kit.group(), post = 0xffffff;
    for (const s of [-1, 1]) { const p = kit.cyl(0.1, 0.1, H, post, 12); p.position.set(s * W / 2, 0, 0.5); g.add(p); const bp = kit.cyl(0.06, 0.06, H * 0.6, post, 8); bp.position.set(s * W / 2, 0, -D + 0.5); g.add(bp); }
    const bar = kit.cyl(0.1, 0.1, W + 0.2, post, 12); bar.rotation.z = Math.PI / 2; bar.position.set(W / 2 + 0.1, H - 0.1, 0.5); g.add(bar);
    const nt = net(kit, W, H - 0.1, D - 0.5); nt.position.z = 0.5; g.add(nt);
    const flash = kit.group(); flash.name = 'flash'; flash.visible = false;
    const lamp = kit.box(W, 0.12, 0.12, 0xffd23f, { emissive: 0xffb000 }); lamp.position.set(0, H + 0.05, 0.5); flash.add(lamp); g.add(flash);
    const mat = kit.box(W, 0.04, D - 0.3, 0xf2f2f2); mat.position.set(0, 0, -0.15); g.add(mat);
    return g;
  },
  colliders: () => [box(0.24, 2.3, 0.24, [-2.1, 0, 0.5]), box(0.24, 2.3, 0.24, [2.1, 0, 0.5]), box(4.4, 0.2, 0.24, [0, 2.1, 0.5]), box(4.2, 2.2, 0.1, [0, 0, -0.85], { }), box(0.1, 1.6, 1.3, [-2.1, 0, -0.2]), box(0.1, 1.6, 1.3, [2.1, 0, -0.2])],
  editorGizmo: undefined });
const hoop = makeGoalPart({ id: 'sport_hoop', label: 'Hoop', tag: 'hoop', shape: 'ring', size: [1.6, 3.6, 1.6], points: 2, color: 0xff8a1f, tags: ['basketball', 'hoop', 'ring'],
  description: 'Drop or throw a ball through the hoop from above (2 points).',
  sensor: { ring: { r: 0.45, y: 3.05, z: 0.55, depth: 0.7 }, descending: true },
  cheer: (n) => `SWISH! +${n}`,
  buildMesh: (kit) => {
    const g = kit.group();
    const base = kit.roundedBox(0.9, 0.3, 0.9, 0.1, 0x2a3252); g.add(base);
    const pole = kit.cyl(0.09, 0.11, 3.2, 0xd0d6e6, 12); pole.position.set(0, 0.3, -0.25); g.add(pole);
    const board = kit.roundedBox(1.4, 0.95, 0.08, 0.04, 0xffffff); board.position.set(0, 2.75, 0.05); g.add(board);
    const sq = kit.box(0.5, 0.36, 0.09, 0xff5a5a); sq.position.set(0, 2.9, 0.07); g.add(sq); const sq2 = kit.box(0.4, 0.26, 0.1, 0xffffff); sq2.position.set(0, 2.95, 0.07); g.add(sq2);
    const rim = new THREE.Mesh(sharedGeo('hoopRim', () => { const t = new THREE.TorusGeometry(0.42, 0.035, 8, 28); t.rotateX(Math.PI / 2); return t; }), kit.mat(0xff6a1a)); rim.position.set(0, 3.05, 0.55); rim.castShadow = true; g.add(rim);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const s = kit.box(0.02, 0.4, 0.02, 0xffffff); s.position.set(Math.cos(a) * 0.36, 2.65, 0.55 + Math.sin(a) * 0.36); s.rotation.z = Math.cos(a) * 0.15; s.rotation.x = -Math.sin(a) * 0.15; g.add(s); }
    const flash = kit.group(); flash.name = 'flash'; flash.visible = false; const fl = kit.box(1.44, 0.08, 0.14, 0xffd23f, { emissive: 0xffb000 }); fl.position.set(0, 3.25, 0.06); flash.add(fl); g.add(flash);
    return g;
  },
  colliders: () => [box(0.9, 0.3, 0.9), box(0.24, 3.2, 0.24, [0, 0.3, -0.25]), box(1.4, 0.95, 0.12, [0, 2.3, 0.05])] });
const target = makeGoalPart({ id: 'sport_target', label: 'Bullseye Target', tag: 'target', shape: 'target', size: [1.8, 2.4, 0.5], tags: ['target', 'archery', 'shooting'],
  description: 'Hit it with shots, spells, swings or thrown balls. Bullseye = +2 bonus.',
  faceY: 1.4, faceR: 0.85, radius: 0.9, height: 2.3,
  buildMesh: (kit) => {
    const g = kit.group(); const legs = 0xb87a3f;
    for (const s of [-1, 1]) { const l = kit.box(0.12, 1.5, 0.12, legs); l.position.set(s * 0.55, 0, -0.15); l.rotation.z = s * -0.12; g.add(l); }
    const back = kit.box(0.12, 1.3, 0.12, legs); back.position.set(0, 0, -0.55); back.rotation.x = 0.45; g.add(back);
    const face = kit.group(); face.name = 'face'; face.position.set(0, 1.4, 0);
    const cols = [0xffffff, 0xff4d6d, 0xffffff, 0xff4d6d, 0xffd23f];
    cols.forEach((c, i) => { const r = 0.9 - i * 0.18; const d = kit.cyl(r, r, 0.08 + i * 0.02, c, 32); d.rotation.x = Math.PI / 2; d.position.set(0, 0, 0.04 + i * 0.012); face.add(d); });
    g.add(face); return g;
  },
  colliders: () => [] });
const pin = makePinPart({ id: 'sport_bowling_pin', label: 'Sport Bowling Pin', radius: 0.2, height: 0.85,
  buildMesh: (kit) => {
    const g = kit.group();
    const body = kit.blob(0.2, 0xffffff, undefined, 1, 1.25, 1); g.add(body);
    const neck = kit.cyl(0.08, 0.13, 0.25, 0xffffff, 14); neck.position.y = 0.42; g.add(neck);
    const head = kit.sphere(0.11, 0xffffff); head.position.y = 0.62; g.add(head);
    const s1 = kit.cyl(0.085, 0.09, 0.04, 0xff4d6d, 14); s1.position.y = 0.5; g.add(s1); const s2 = s1.clone(); s2.position.y = 0.56; g.add(s2);
    return g;
  } });

class DeliveryPad extends Entity {
  constructor(part, ctx) { super(part, ctx); this.t = 0; this.accepts = String(part.props?.accepts || '').trim(); this.tag = String(part.props?.tag || '').trim(); this.arrow = this.object3D.getObjectByName('arrow'); this.flash = 0; this.got = 0; }
  update(dt, ctx) {
    this.t += dt; if (this.arrow) { this.arrow.position.y = 1.6 + Math.sin(this.t * 3) * 0.15; this.arrow.rotation.y += dt * 1.5; }
    if (this.flash > 0) this.flash -= dt;
    const s = this.scale.x || 1, R = 1.3 * s;
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, R, (x) => x.isProp && !x._delivered) || []) {
      if (Math.abs(e.pos.y - this.pos.y) > 2.5 || Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) > R) continue;
      const tags = e.rec?.tags || [];
      if (this.accepts && e.rec?.id !== this.accepts && !tags.includes(this.accepts)) continue;
      if (e.carriedBy) { try { ctx.player?.loadout?.carry?.drop?.(); } catch (err) {} if (e.carriedBy) continue; }
      e._delivered = true; this.got++; this.flash = 0.6;
      const pos = e.pos.clone(); burst(ctx, 'sparkle', pos, { count: 18, color: 0x6cf08a }); burst(ctx, 'ring', pos, { color: 0x6cf08a, size: 1.4 }); sound(ctx, 'checkpoint', { pos }); sound(ctx, 'coin', { pos, pitch: 1.2 });
      try { ctx.objectives?.report?.('deliver', { tag: this.tag || e.rec?.id, tags: [e.rec?.id, ...tags] }); } catch (err) {}
      say(ctx, `Delivered! ${this.got > 1 ? '(' + this.got + ')' : ''}`.trim());
      try { e.destroy(); } catch (err) {}
    }
  }
}
const deliveryPad = { id: 'delivery_pad', category: 'sports', label: 'Delivery Pad', tags: ['deliver', 'objective', 'zone'], description: 'Carry props here to deliver them (counts for "deliver" objectives)',
  size: [2.8, 0.2, 2.8], scaleMode: 'uniform',
  props: { accepts: { type: 'text', default: '', label: 'Only this prop (id/tag)' }, tag: { type: 'text', default: '', label: 'Objective tag' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const base = kit.cyl(1.4, 1.45, 0.14, 0x2fbf71, 32); g.add(base);
    const inner = kit.cyl(1.1, 1.1, 0.16, 0xe8fff2, 32); g.add(inner);
    const ring = kit.sparkleRing(1.25, 0x6cf08a); ring.position.y = 0.18; g.add(ring);
    const arrow = kit.group(); arrow.name = 'arrow'; arrow.position.y = 1.6;
    const cone = kit.cone(0.3, 0.45, 0x2fbf71, 4, { emissive: 0x1f8f50, emissiveIntensity: 0.4 }); cone.rotation.x = Math.PI; cone.position.y = 0.45; arrow.add(cone);
    const st = kit.box(0.14, 0.35, 0.14, 0x2fbf71); st.position.y = 0.45; arrow.add(st); g.add(arrow);
    return g;
  },
  colliders: () => [box(2.8, 0.15, 2.8)],
  create: (part, ctx) => new DeliveryPad(part, ctx) };

// ------------------------------------------------------------------ objective markers: race ring + finish line
// seven-segment digits from boxes (no textures)
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function digitMesh(kit, n, col, s = 0.5) {
  const g = kit.group(); const w = s * 0.55, h = s, t = s * 0.14;
  const segs = { a: [0, h, w, t], g: [0, h / 2, w, t], d: [0, 0, w, t], f: [-w / 2, h * 0.75, t, h / 2], b: [w / 2, h * 0.75, t, h / 2], e: [-w / 2, h * 0.25, t, h / 2], c: [w / 2, h * 0.25, t, h / 2] };
  for (const ch of SEG[n] || '') { const [x, y, ww, hh] = segs[ch]; const b = kit.box(ww, hh, t, col, { emissive: col, emissiveIntensity: 0.5 }); b.position.set(x, y - hh / 2, 0); g.add(b); }
  return g;
}
function numberMesh(kit, num, col, s = 0.5) {
  const str = String(num), g = kit.group(), step = s * 0.8;
  [...str].forEach((c, i) => { const d = digitMesh(kit, +c, col, s); d.position.x = (i - (str.length - 1) / 2) * step; g.add(d); });
  return g;
}
const RING_R = 1.7;
class RaceRing extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.index = Math.max(1, Math.round(+part.props?.index || 1)); this.t = 0; this.prevZ = null; this.state = '';
    this.ring = this.object3D.getObjectByName('ring'); this.halo = this.object3D.getObjectByName('halo');
    const kit = ctx.kit; this.mats = { idle: kit.mat(0xe6ecf5, { emissive: 0x6a7aa8, emissiveIntensity: 0.3 }), next: kit.mat(0xffd23f, { emissive: 0xffb000, emissiveIntensity: 0.8 }), done: kit.mat(0x6cf08a, { emissive: 0x1f8f50, emissiveIntensity: 0.5 }) };
  }
  update(dt, ctx) {
    this.t += dt; const race = ctx.objectives?.race; const s = this.scale.x || 1;
    let st = 'idle'; if (race) { if (race.finished || (race.active && race.rings.indexOf(this.index) < race.k && race.k > 0)) st = 'done'; else if (race.nextIndex === this.index || (!race.active && race.rings[0] === this.index)) st = 'next'; }
    if (st !== this.state) { this.state = st; if (this.ring) this.ring.material = this.mats[st]; if (this.halo) this.halo.visible = st === 'next'; }
    if (this.halo && st === 'next') { this.halo.scale.setScalar(1 + Math.sin(this.t * 5) * 0.06); this.halo.rotation.z += dt; }
    const p = ctx.player; if (!p?.pos || p.dead) { this.prevZ = null; return; }
    const cy = this.pos.y + (RING_R + 0.2) * s, c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw);
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, ly = p.pos.y + 0.8 - cy;
    const lx = dx * c + dz * sn, lz = -dx * sn + dz * c;
    const inside = Math.hypot(lx, ly) < RING_R * s + 0.2;
    if (this.prevZ != null && inside && Math.sign(lz) !== Math.sign(this.prevZ) && Math.abs(lz - this.prevZ) < 4) {
      const ok = ctx.objectives?.ringPassed?.(this.index, this);
      if (ok) { const q = V(this.pos.x, cy, this.pos.z); burst(ctx, 'ring', q, { color: 0xffd23f, size: 2.5 * s }); burst(ctx, 'sparkle', q, { count: 20, color: 0xffd23f }); }
    }
    this.prevZ = Math.abs(lz) < 3 * s && Math.hypot(lx, ly) < RING_R * s + 2 ? lz : null;
  }
}
const raceRing = { id: 'race_ring', category: 'sports', label: 'Race Ring', tags: ['race', 'checkpoint', 'ring', 'objective', 'flying'],
  description: 'Numbered race checkpoint: pass rings 1, 2, 3... in order (on foot, riding or flying). Timer starts at ring 1.',
  size: [3.8, 3.8, 0.5], scaleMode: 'uniform', props: { index: { type: 'number', min: 1, max: 99, step: 1, default: 1, label: 'Ring number' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const n = Math.max(1, Math.round(+part.props?.index || 1));
    const ring = new THREE.Mesh(sharedGeo('raceRing', () => { const t = new THREE.TorusGeometry(RING_R, 0.16, 10, 40); t.translate(0, RING_R + 0.2, 0); return t; }), kit.mat(0xe6ecf5, { emissive: 0x6a7aa8, emissiveIntensity: 0.3 }));
    ring.name = 'ring'; ring.castShadow = true; g.add(ring);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const b = kit.box(0.2, 0.2, 0.36, i % 2 ? 0xff4d6d : 0xffffff); b.position.set(Math.cos(a) * RING_R, RING_R + 0.2 + Math.sin(a) * RING_R - 0.1, 0); b.rotation.z = a; g.add(b); }
    const halo = new THREE.Mesh(sharedGeo('raceHalo', () => new THREE.TorusGeometry(RING_R + 0.35, 0.05, 6, 40)), kit.glow(0xffe680, { opacity: 0.7 })); halo.position.y = RING_R + 0.2; halo.name = 'halo'; halo.visible = false; g.add(halo);
    const plate = kit.roundedBox(0.4 + String(n).length * 0.42, 0.75, 0.14, 0.08, 0x2a3252); plate.position.set(0, RING_R * 2 + 0.38, 0); g.add(plate);
    for (const z of [0.08, -0.08]) { const num = numberMesh(kit, n, 0xffd23f, 0.48); num.position.set(0, RING_R * 2 + 0.88, z); if (z < 0) num.rotation.y = Math.PI; g.add(num); }
    return g;
  },
  colliders: () => [],
  create: (part, ctx) => new RaceRing(part, ctx) };

class FinishLine extends Entity {
  constructor(part, ctx) { super(part, ctx); this.prevZ = null; this.t = 0; this.banner = this.object3D.getObjectByName('banner'); }
  update(dt, ctx) {
    this.t += dt; if (this.banner) this.banner.rotation.x = Math.sin(this.t * 2.5) * 0.06;
    const p = ctx.player; if (!p?.pos || p.dead) { this.prevZ = null; return; }
    const s = this.scale.x || 1, c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw);
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, lx = dx * c + dz * sn, lz = -dx * sn + dz * c, ly = p.pos.y - this.pos.y;
    const inside = Math.abs(lx) < 3 * s && ly > -1 && ly < 4.5 * s;
    if (this.prevZ != null && inside && Math.sign(lz) !== Math.sign(this.prevZ) && Math.abs(lz - this.prevZ) < 4) {
      if (ctx.objectives?.finishPassed?.(this)) { const q = V(this.pos.x, this.pos.y + 3 * s, this.pos.z); burst(ctx, 'confetti', q, { count: 80 }); burst(ctx, 'star', q, { count: 10 }); }
    }
    this.prevZ = inside && Math.abs(lz) < 3 ? lz : null;
  }
}
const finishLine = { id: 'finish_line', category: 'sports', label: 'Finish Line', tags: ['race', 'finish', 'objective'],
  description: 'Race finish arch: cross it after all race rings to finish the race.', size: [6.4, 4.6, 0.6], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (const s of [-1, 1]) { const post = kit.roundedBox(0.4, 4.2, 0.4, 0.08, 0xffffff); post.position.set(s * 3, 0, 0); g.add(post); const cap = kit.sphere(0.3, 0xff4d6d); cap.position.set(s * 3, 4.15, 0); g.add(cap); }
    const banner = kit.group(); banner.name = 'banner'; banner.position.set(0, 3.5, 0);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) { const b = kit.box(0.48, 0.32, 0.08, (i + r) % 2 ? 0x2a3252 : 0xffffff); b.position.set(-2.64 + i * 0.48, r * 0.32 - 0.32, 0); banner.add(b); }
    g.add(banner);
    const stripe = kit.box(6, 0.03, 0.5, 0xffffff); g.add(stripe);
    for (let i = 0; i < 12; i++) { const b = kit.box(0.25, 0.035, 0.24, 0x2a3252); b.position.set(-2.75 + i * 0.5, 0, (i % 2 ? 0.125 : -0.125)); g.add(b); }
    return g;
  },
  colliders: () => [box(0.4, 4.2, 0.4, [-3, 0, 0]), box(0.4, 4.2, 0.4, [3, 0, 0])],
  create: (part, ctx) => new FinishLine(part, ctx) };

// ------------------------------------------------------------------ export
const projectiles = [fireballProj, starDropProj];
export const MAGIC_SPELL_IDS = spells.filter(Boolean).map((d) => d.spellId);
export default [...spells, ...projectiles, ...hiddenDefs, ...pickups, ...makeTokens(), ball, soccerGoal, hoop, target, pin, deliveryPad, raceRing, finishLine].filter(Boolean);
