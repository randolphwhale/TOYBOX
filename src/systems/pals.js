// W3-08 Critter Pals (stream W3-creatures). ctx.pals = createPals(ctx) (built + ticked by World: registered system, phase 'post').
//
// Taming: throw (or drop) a pet treat near an enemy (treats lure enemies within 7 m; it eats a treat within 2.6 m), or swing
//   the Bug Net at it. Each adds affection (hearts above its head): favourite treat = instant, other treats 1/2, net 1/3
//   +1/3 if the enemy is unaware (stealth calm/curious or facing away) +1/3 if weakened (frozen, stunned, under half hp).
//   Full hearts -> the enemy is replaced by a Pal (same model, pink ring + name tag) that follows the player in a slot,
//   auto-attacks the nearest aware enemy and has one verb: fetch (grabs coins for you), dig (digs dig spots and the odd
//   coin), light (carries a lamp, fire-element bites), carry (brings loose props to you). Max 3 (the oldest leaves);
//   pals count against ctx.spells.summons. Knocked-out pals revive after 10 s, at a pal house or when the player respawns.
//   Pals persist across respawns and level restarts of the same play session (records kept per World).
// Enemy opt-out: tameable:false and favouriteFood (franchise id or treat id) are official EnemyBase fields (initialised from
//   part.props / def; other actors may set them directly); palVerb.
// Hooks used by parts: tame(e, how), adopt(type, pos), affection(e, amount, how), netSwing(player), healAll(),
//   lure(e) (teams.resolve asks it first), count, list. Events: 'palTamed' {pal, rec}, 'palReleased' {pal}.
// W7-07 Hatchery (systems/hatchery.js, ctx.pals.hatch): pal XP / levels, two-branch evolution (blaze / bloom, bigger model +
//   abilities), eggs + nests, a persisted roster (localStorage 'toybox.pals.v1') and the Pal Den. A full party now sends the
//   oldest pal to rest in the roster instead of losing it. Persisted followers come out in levels with a den or nest.
//   Events: 'palLevel' {pal, rec, lvl}, 'palEvolved' {pal, rec, branch, stage}, 'palHatched' {pal, rec, fr}.
import * as THREE from 'three';
import { EnemyBase, yawOf } from '../parts/enemies_base.js';
import { sizedName } from '../parts/sizes.js';
import { makeIcons, iconMat } from './stealth.js';
import { createHatchery, normRec, decoratePal, animateDecor, formScale, formName, canEvolve, leaning, levelHasHatchery, BRANCHES } from './hatchery.js';

export const MAX_PALS = 3;
export const VERB_BY_FR = { meadow: 'fetch', star: 'carry', realm: 'light', tide: 'fetch', gulch: 'dig', gloom: 'light', fern: 'dig', volt: 'carry', champ: 'fetch' };
export const treatId = (fr) => 'pal_treat_' + fr;
const INSTANT = new Set(['stomp', 'pound', 'dive', 'head', 'star', 'shell', 'crush', 'explosion']);
const SLOTS = [[-1.35, -1.5], [1.35, -1.5], [0, -2.7]];
const STORE = new WeakMap();
const COINISH = /coin|gem|ruby|jewel|gold|doubloon|token/i;
const ZERO = new THREE.Vector3();
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
let PRING_G = null; const PRING_M = new Map();
function palRing(color = 0xff7ab8) {
  if (!PRING_G) { PRING_G = new THREE.RingGeometry(0.6, 0.82, 28); PRING_G.rotateX(-Math.PI / 2); PRING_G.userData.shared = true; }
  let mat = PRING_M.get(color);
  if (!mat) { mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); PRING_M.set(color, mat); }
  const m = new THREE.Mesh(PRING_G, mat); m.renderOrder = 2; m.castShadow = false; m.userData.noClone = true; m.raycast = () => {}; return m;
}
const sfx = (ctx, n, pos, o = {}) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const burst = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };

// ------------------------------------------------------------------ the Pal actor (spawned as part 'pal_critter')
export class Pal extends EnemyBase {
  constructor(part, ctx) {
    const rec = part.props?.rec || { src: 'enemy_walker', name: 'Pal', verb: 'fetch', radius: 0.5, height: 0.9 };
    let obj = null;
    const sd = ctx.registry?.getDef?.(rec.src);
    if (sd?.buildMesh) { try { obj = sd.buildMesh({ ...part, type: rec.src, props: { ...(rec.props || {}) } }, ctx.kit); } catch (e) { obj = null; } }
    if (!obj) { obj = new THREE.Group(); try { obj.add(ctx.kit.blob(0.45, 0xff9ac8, undefined, 1, 0.9, 1)); const ey = ctx.kit.eyes(0.14, 0.2); ey.position.set(0, 0.55, 0.38); obj.add(ey); } catch (e) {} }
    super(part, ctx, { object3D: obj, radius: rec.radius ?? 0.5, height: rec.height ?? 1, stompable: false, contactDamage: 0, hp: 5 });
    this.rec = rec; this.verb = rec.verb || 'fetch'; this.name = rec.name || 'Pal';
    const br = BRANCHES[rec.branch] && rec.stage > 0 ? rec.branch : null, stg = br ? rec.stage : 0;
    this.isEnemy = false; this.isPal = true; this.friendly = true; this.team = 'player'; this.alwaysActive = true; this.noContact = true;
    this.stompable = false; this.contactDamage = 0; this.quietDeath = true; this.tameable = false;
    this.favouriteFood = rec.franchise || 'meadow';
    this.hp = this.maxHp = 5 + stg * 3 + (br === 'bloom' ? 1 : 0); this.vel = this.body.vel; this.slot = 0; this.ko = 0; this.cd = 0.5; this.retT = Math.random() * 0.3;
    this.target = null; this.job = null; this.carrying = null; this.digT = 0; this.stuckT = 0; this.farT = 0; this.hopT = 0; this.petT = 0; this.petCd = 0; this.idleDigT = 20 + Math.random() * 15;
    this.hitEl = this.verb === 'light' || br === 'blaze' ? 'fire' : null;
    this.branch = br; this.stage = stg; this.dmg = 1 + (br === 'blaze' ? stg : 0) + Math.floor((rec.lvl || 1) / 6);
    this.reach = br === 'bloom' ? 1.5 : 1; this.koTime = br === 'bloom' ? 5 : 10;
    this.abT = 3; this.healT = 8; this.roamT = 0; this.trailT = 0; this.evo = null;
    this.ring = palRing(br ? BRANCHES[br].ring : 0xff7ab8); this.object3D.add(this.ring);
    try { this.decor = decoratePal(this, ctx.kit); } catch (e) { this.decor = null; console.error('[pal decor]', e); }
    const s = this.scale; const rr = this.body.radius / 0.62; this.ring.position.y = 0.05 / (s.y || 1); this.ring.scale.set(rr / (s.x || 1), 1, rr / (s.z || 1));
    const lm = iconMat(`n:\u2665 ${this.name} \u00b7 ${br ? formName(rec) : this.verb}`);
    if (lm) { this.tag = new THREE.Sprite(lm); this.tag.renderOrder = 998; this.tag.userData.noClone = true; this.object3D.add(this.tag); const k = 0.42, a = lm.userData.aspect || 4; this.tag.scale.set((k * a) / (s.x || 1), k / (s.y || 1), 1); this.tag.position.y = (this.body.height + 0.35) / (s.y || 1); }
    this.iconH = this.body.height + 0.55;
    if (this.verb === 'light') {
      const g = new THREE.Group(); g.position.y = (this.body.height + 0.15) / (s.y || 1);
      try { const bulb = ctx.kit.sphere(0.13, 0xffd27a, { emissive: 0xffb030 }); bulb.castShadow = false; bulb.position.y = -0.13; g.add(bulb); } catch (e) {}
      const L = new THREE.PointLight(0xffc56a, 2.4, 10, 1.5); L.castShadow = false; g.add(L);
      this.lamp = g; this.object3D.add(g);
    }
  }
  get P() { return this.ctx.pals; }
  // enemy AI that chases us "hurts the player": route it through onHit
  hurt(n, o) {
    if (this.ko > 0 || this.invuln > 0 || this.dead) return false;
    const from = o?.from?.isVector3 ? o.from : null;
    this.onHit({ kind: 'blunt', damage: Number.isFinite(n) ? n : 1, knock: 6, from, dir: from ? new THREE.Vector3(this.pos.x - from.x, 0, this.pos.z - from.z).normalize() : null }, this.ctx);
    this.invuln = Math.max(this.invuln, 0.5);
    return true;
  }
  onHit(hit, ctx = this.ctx) {
    if (this.ko > 0 || this.dying || this.dead || !hit) return false;
    const f = hit.from, o = hit.owner, pl = this.ctx.player;
    if (f === pl || o === pl || f === 'player' || f?.isPlayer || f?.isPal || f?.friendly) return false;
    const h = INSTANT.has(hit.kind) || !hit.kind ? { ...hit, kind: 'blunt', damage: 2 } : hit;
    return this.applyDamage(h, ctx);
  }
  onPlayerContact() {}
  die(style, hit) {
    if (this.released) return super.die(style, hit);
    if (this.ko > 0) return;
    if (this.evo) { this.evo = null; try { this.rig.inner.scale.setScalar(1); this.glow = 0; } catch (e) {} }
    this.hp = 0; this.ko = this.koTime || 10; this.target = null; this.job = null; this.dropCarry();
    try { this.thaw(); } catch (e) {}
    this.setOpacity(0.45); this.rig.spin.rotation.z = 1.35; this.poke(-0.4);
    this.P?.icons.show(this, 'zz', Infinity, 0.6);
    this.sfx('hurt', { pitch: 1.5 }); this.fx('star', null, { count: 8 });
    toast(this.ctx, `${this.name} is knocked out! (back in ${this.ko} s)`);
  }
  revive() {
    if (!(this.ko > 0) && this.hp >= this.maxHp) return;
    this.ko = 0; this.hp = this.maxHp; this.setOpacity(1); this.rig.spin.rotation.z = 0; this.invuln = 1;
    this.P?.icons.show(this, 'heart', 1.4, 0.7); this.fx('sparkle', null, { count: 12, color: 0xff7ab8 }); this.sfx('heal', { pitch: 1.3 });
  }
  finishDeath() { if (this.released) return super.finishDeath(); this.warpToPlayer(); } // fell out of the world: come back
  release() {
    if (this.released) return; this.released = true; this.dropCarry();
    this.fx('sparkle', null, { count: 16, color: 0xff7ab8 }); this.fx('poof', null, { count: 10 }); this.sfx('whoosh', { pitch: 1.4 });
    if (this.ko > 0 || this.dying) { this._removed = true; this.dead = true; try { this.destroy(); } catch (e) {} return; }
    super.die('poof', null);
  }
  slotPos(out) {
    const p = this.ctx.player; const sl = SLOTS[this.slot % SLOTS.length]; const y = p.yaw ?? 0, c = Math.cos(y), s = Math.sin(y);
    return out.set(p.pos.x + sl[0] * c + sl[1] * s, p.pos.y, p.pos.z - sl[0] * s + sl[1] * c);
  }
  warpToPlayer() {
    const p = this.ctx.player; if (!p?.pos) return;
    this.fx('poof', null, { count: 8 });
    this.slotPos(_w); this.pos.set(_w.x, p.pos.y + 0.6, _w.z); this.body.vel.set(0, 0, 0); this.farT = 0; this.stuckT = 0;
    this.home.copy(this.pos); this.fx('sparkle', null, { count: 10, color: 0xff7ab8 }); this.sfx('whoosh', { pitch: 1.6, volume: 0.5 });
  }
  dropCarry() {
    const it = this.carrying; this.carrying = null;
    if (it && it.carriedBy === this) { it.carriedBy = null; try { it.body?.vel?.set((Math.random() - 0.5) * 2, 3, (Math.random() - 0.5) * 2); it.wake?.(); } catch (e) {} }
  }
  // ---------------------------------------------------------------- brain
  moveTo(goal, speed, dt, stop) {
    const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d <= stop) { this.stopH(dt, 28); return d; }
    this.turnToward(yawOf(dx, dz), 11, dt);
    const sp = Math.min(speed, 1.5 + d * 3);
    this.walk(sp);
    if (this.body.grounded) {
      this.stuckT = this.wallHit(dt) ? this.stuckT + dt : Math.max(0, this.stuckT - dt);
      if (this.stuckT > 0.15 || (goal.y > this.pos.y + 1 && d < 3.5)) { this.body.vel.y = 11; this.body.grounded = false; this.poke(0.45); this.stuckT = 0; }
      this.hopT -= dt * sp; if (this.hopT <= 0) { this.hopT = 1.7; this.poke(-0.16); }
    }
    return d;
  }
  findTarget() {
    const p = this.ctx.player;
    const list = this.ctx.world?.entitiesInRadius?.(p.pos, 9, (x) => x.isEnemy && x.isActor && !x.dead && !x.dying && x.alive !== false && !x.isPal && !x.friendly && !x.isProp && !x.isProjectile && !x.carriedBy && x._act !== 2 && !(x._aff > 0) && !(x._w3st && x._w3st.state !== 'alert')) || [];
    let best = null, bd = 13 * 13;
    for (const x of list) { const d = x.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; best = x; } }
    return best;
  }
  findJob() {
    const ctx = this.ctx, p = ctx.player, P = this.P;
    if (this.verb === 'fetch') {
      const list = ctx.world?.entitiesInRadius?.(p.pos, 12 * this.reach, (x) => typeof x.collect === 'function' && !x.collected && x.alive !== false && COINISH.test(x.part?.type || '') && !(x.pop && x.pop.t < 0.35) && (!x._palClaim || x._palClaim === this || x._palClaim.alive === false)) || [];
      let best = null, bd = Infinity; for (const x of list) { const d = x.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; best = x; } }
      if (best) { best._palClaim = this; return { kind: 'fetch', e: best }; }
    } else if (this.verb === 'dig') {
      const list = ctx.world?.entitiesInRadius?.(p.pos, 16 * this.reach, (x) => x.isDigSpot && !x.dug && x.alive !== false && (!x._palClaim || x._palClaim === this || x._palClaim.alive === false)) || [];
      let best = null, bd = Infinity; for (const x of list) { const d = x.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; best = x; } }
      if (best) { best._palClaim = this; this.digT = 0; return { kind: 'dig', e: best }; }
    } else if (this.verb === 'carry' && !this.carrying) {
      const list = ctx.world?.entitiesInRadius?.(p.pos, 11, (x) => x.isProp && x.carryable && !x.carriedBy && x.alive !== false && !(x._goneT > 0) && !x.rec?.fuse && !x.rec?.treat && (x.mass ?? 1) <= 3 && x.pos.distanceToSquared(p.pos) > 3.5 * 3.5 && !(x._palDropT > ctx.time)) || [];
      let best = null, bd = Infinity; for (const x of list) { const d = x.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; best = x; } }
      if (best) return { kind: 'carry', e: best };
    }
    void P; return null;
  }
  think(dt, ctx) {
    const p = ctx.player;
    if (this.cd > 0) this.cd -= dt; if (this.petCd > 0) this.petCd -= dt;
    if (this.lamp) this.lamp.position.x = Math.sin(this.t * 2) * 0.05;
    if (this.decor) animateDecor(this.decor, this.t, dt);
    if (!p || p.dead || !p.pos) { this.stopH(dt); return; }
    if (this.ko > 0) { this.ko -= dt; this.stopH(dt); if (this.ko <= 0) this.revive(); return; }
    if (this.evo) { this.evolveStep(dt); return; }
    this.ability(dt, ctx);
    // time together: moving with the player earns roam XP
    if ((p.hSpeed ?? 0) > 2 && !this.target) { this.roamT += dt; if (this.roamT >= 3) { this.roamT = 0; this.P?.hatch?.giveXp(this, 1, 'roam'); } }
    const dpx = p.pos.x - this.pos.x, dpz = p.pos.z - this.pos.z, dP = Math.hypot(dpx, dpz);
    if (dP > 28 || this.pos.y < p.pos.y - 14) { this.warpToPlayer(); return; }
    this.farT = dP > 9 ? this.farT + dt : 0; if (this.farT > 5) { this.warpToPlayer(); return; }
    if (this.carrying) { const it = this.carrying; if (it.alive === false || it.carriedBy !== this) this.carrying = null; else { it.pos.set(this.pos.x, this.pos.y + this.body.height + 0.05, this.pos.z); it.body?.vel?.set(0, 0, 0); } }
    if ((this.retT -= dt) <= 0) {
      this.retT = 0.3;
      const hidden = ctx.stealth?.playerHidden?.();
      this.target = hidden || p.mounted?.isSpectatorBooth ? null : this.findTarget();
      if (!this.target && !this.job && !this.carrying) this.job = this.findJob();
    }
    const T = this.target;
    if (T && !T.dead && !T.dying && T.alive !== false) {
      const reach = this.body.radius + (T.body?.radius ?? 0.5) + 0.55;
      const d = this.moveTo(T.pos, 9.5, dt, reach * 0.8);
      if (d <= reach + 0.2 && this.cd <= 0) this.attack(T);
      return;
    }
    this.target = null;
    const J = this.job;
    if (J) {
      const e = J.e;
      if (!e || e.alive === false || (J.kind === 'fetch' && e.collected) || (J.kind === 'dig' && e.dug) || (J.kind === 'carry' && e.carriedBy && e.carriedBy !== this)) { this.job = null; return; }
      if (J.kind === 'carry' && this.carrying) {
        const d = this.moveTo(p.pos, 9, dt, 1.7);
        if (d <= 1.8) { const it = this.carrying; this.carrying = null; it.carriedBy = null; it._palDropT = ctx.time + 6; const fy = Math.sin(this.yaw), fz = Math.cos(this.yaw); it.pos.set(this.pos.x + fy * 0.8, this.pos.y + 0.6, this.pos.z + fz * 0.8); it.body?.vel?.set(fy * 2, 3, fz * 2); try { it.wake?.(); } catch (err) {} this.P?.icons.show(this, 'heart', 0.9, 0.55); this.sfx('pickup', { pitch: 1.4 }); this.job = null; }
        return;
      }
      const d = this.moveTo(e.pos, 10, dt, 0.55);
      if (J.kind === 'fetch' && d < 1.0) { try { e.collect(ctx); } catch (err) { console.error(err); } this.P?.icons.show(this, '$', 0.9, 0.55); this.poke(0.4); this.job = null; }
      else if (J.kind === 'dig' && d < 1.1) {
        this.digT += dt; this.stopH(dt);
        if (Math.floor(this.digT * 6) !== Math.floor((this.digT - dt) * 6)) { this.poke(-0.3); this.fx('dust', this.pos.clone(), { count: 4, speed: 3 }); this.fx('debris', this.pos.clone(), { count: 2, color: 0x9a6a3a }); }
        if (this.digT > 1.5) { try { e.dig?.(this, ctx); } catch (err) { console.error(err); } this.job = null; }
      } else if (J.kind === 'carry' && d < 1.0) { if (!e.carriedBy) { e.carriedBy = this; this.carrying = e; this.poke(0.4); this.sfx('pickup', { pitch: 1.2 }); } else this.job = null; }
      return;
    }
    // follow the player in a slot; idle tricks
    this.slotPos(_v);
    const d = this.moveTo(_v, dP > 6 ? 11 : 8.5, dt, 0.45);
    if (d <= 0.5) {
      this.turnToward(p.yaw ?? this.yaw, 4, dt);
      if (dP < 1.6 && (p.hSpeed ?? 0) < 0.4 && p.grounded) { this.petT += dt; if (this.petT > 1.3 && this.petCd <= 0) { this.petCd = 7; this.petT = 0; this.P?.hatch?.giveXp(this, 3, 'roam'); this.P?.icons.show(this, 'heart', 1.3, 0.65); this.poke(0.5); this.body.vel.y = 5; this.sfx('heal', { pitch: 1.6, volume: 0.5 }); } } else this.petT = 0;
      if (this.verb === 'dig' && (this.idleDigT -= dt) <= 0) { this.idleDigT = 25 + Math.random() * 20; this.fx('dust', this.pos.clone(), { count: 10, speed: 3 }); this.poke(-0.4); try { ctx.spawn?.('coin', { pos: [this.pos.x, this.pos.y + 0.2, this.pos.z], props: { pop: true, autoCollect: true, popHeight: 1.6 } }); } catch (err) {} this.P?.icons.show(this, '$', 1, 0.55); }
    }
  }
  attack(T) {
    this.cd = 0.85;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.body.vel.x += fx * 4; this.body.vel.z += fz * 4; if (this.body.grounded) { this.body.vel.y = 4; this.body.grounded = false; }
    this.poke(0.5);
    try { this.ctx.combat?.meleeArc?.(this.pos, this.yaw, { range: this.body.radius + 1.0, arcDeg: 150, height: 2, owner: this, juice: false, hit: { kind: 'blunt', damage: this.dmg || 1, knock: 5, element: this.hitEl || undefined } }); } catch (e) { console.error(e); }
    this.sfx('kick', { pitch: 1.5 }); this.fx('slashArc', _w.set(this.pos.x + fx * 0.6, this.pos.y + this.body.height * 0.5, this.pos.z + fz * 0.6).clone(), { size: 0.6, color: this.branch === 'blaze' ? 0xff7a2a : 0xff7ab8 });
    if (this.branch === 'blaze') this.fx('ember', _w.clone(), { count: 5 });
    this.P?.hatch?.giveXp(this, 1, 'fight');
    void T;
  }
  // ---------------------------------------------------------------- evolved abilities
  ability(dt, ctx) {
    if (!this.branch) return;
    const st = this.stage, p = ctx.player;
    if (this.abT > 0) this.abT -= dt;
    if (this.branch === 'blaze') {
      if (st >= 2 && (p.hSpeed ?? 0) > 3 && (this.trailT -= dt) <= 0) { this.trailT = 0.22; this.fx('ember', _w.set(this.pos.x, this.pos.y + 0.3, this.pos.z).clone(), { count: 2 }); }
      const T = this.target;
      if (this.abT <= 0 && T && !T.dead && T.pos.distanceTo(this.pos) < 3.2 + st * 0.6) {
        this.abT = st >= 2 ? 5 : 8;
        const r = 2.4 + st * 0.8, c = this.pos.clone().setY(this.pos.y + 0.4);
        this.fx('fire', c, { count: 18 + st * 8, speed: 6 }); this.fx('ring', this.pos.clone().setY(this.pos.y + 0.1), { size: r, color: 0xff7a2a }); this.fx('ember', c, { count: 12 });
        this.sfx('fire', { pitch: 1.2 }); this.sfx('blast', { pitch: 1.4, volume: 0.6 }); this.poke(0.8);
        const list = ctx.world?.entitiesInRadius?.(this.pos, r, (x) => x.isEnemy && x.isActor && !x.dead && !x.dying && !x.isPal && !x.friendly && x.alive !== false) || [];
        for (const e of list) { const d = _v.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z); if (d.lengthSq() < 1e-6) d.set(0, 0, 1); d.normalize(); try { e.onHit?.({ kind: 'fire', element: 'fire', damage: 1 + st, knock: 7, dir: d.clone(), from: this, owner: this }, ctx); } catch (err) { console.error(err); } }
        this.P?.icons.show(this, 't:Flare Burst!', 1.1, 0.55);
      }
    } else {
      if ((this.healT -= dt) <= 0) {
        const g = ctx.game;
        if (g && g.hearts > 0 && g.hearts < (g.maxHearts ?? 3) && !p.dead) {
          this.healT = st >= 2 ? 14 : 22;
          try { g.heal(1); } catch (e) {}
          this.fx('sparkle', p.pos.clone().setY(p.pos.y + 1.2), { count: 18, color: 0x9ff2a0 }); this.fx('leaf', p.pos.clone().setY(p.pos.y + 1), { count: 8 });
          this.sfx('heal', { pitch: 1.2 }); this.P?.icons.show(this, `t:\u266a +${g.healthText?.() || '1 heart'}`, 1.4, 0.55);
          toast(ctx, `${this.name} sings: +${g.healthText?.() || '1 heart'}`);
        } else this.healT = 2;
      }
      if (st >= 2 && this.abT <= 0) {
        const list = ctx.world?.entitiesInRadius?.(p.pos, 6, (x) => x.isEnemy && x.isActor && !x.dead && !x.dying && !x.isPal && !x.friendly && !x.isBoss && x.alive !== false && !(x.stopT > 0.5)) || [];
        if (list.length) {
          this.abT = 10;
          this.fx('ring', this.pos.clone().setY(this.pos.y + 0.2), { size: 6, color: 0xffc8e8 }); this.fx('sparkle', this.pos.clone().setY(this.pos.y + 1), { count: 20, color: 0xfff2a8 });
          this.sfx('cast', { pitch: 1.5 });
          for (const e of list) { e.stopT = Math.max(e.stopT || 0, 2.5); this.P?.icons.show(e, 'zz', 2.5, 0.6); }
          this.P?.icons.show(this, 't:Lullaby!', 1.1, 0.55);
        }
      }
    }
  }
  // ---------------------------------------------------------------- evolution cutscene (2.6 s, then ctx.pals.finishEvolve respawns us)
  startEvolve() {
    if (this.evo || this.ko > 0 || this.released) return false;
    const br = this.rec.branch || leaning(this.rec).branch;
    this.evo = { t: 0, br, fxT: 0 }; this.target = null; this.job = null; this.dropCarry(); this.invuln = 4;
    this.glowColor.setHex(BRANCHES[br].color);
    this.P?.hatch?.evolveStart(this);
    return true;
  }
  evolveStep(dt) {
    const v = this.evo; v.t += dt; this.invuln = Math.max(this.invuln, 0.5);
    this.stopH(dt, 20);
    const k = Math.min(1, v.t / 2.6);
    this.rig.spin.rotation.y += dt * (3 + k * 22);
    const pulse = 1 + Math.sin(v.t * (6 + k * 20)) * 0.12 * k + k * 0.25;
    this.rig.inner.scale.setScalar(pulse);
    this.glow = 0.3 + k * 0.7;
    if ((v.fxT -= dt) <= 0) {
      v.fxT = 0.12;
      const a = v.t * 7, r = 1.4 - k * 0.9, h = this.body.height;
      const c = BRANCHES[v.br].color;
      this.fx('sparkle', _w.set(this.pos.x + Math.sin(a) * r, this.pos.y + h * (0.2 + k * 0.9), this.pos.z + Math.cos(a) * r).clone(), { count: 3, color: c });
      this.fx('sparkle', _w.set(this.pos.x - Math.sin(a) * r, this.pos.y + h * (1.1 - k * 0.9), this.pos.z - Math.cos(a) * r).clone(), { count: 3, color: 0xffffff });
      if (Math.random() < 0.3) this.sfx('ui', { pitch: 1 + k * 1.2, volume: 0.4 });
    }
    if (v.t >= 2.6) { this.evo = null; this.rig.spin.rotation.y = 0; this.rig.inner.scale.setScalar(1); this.glow = 0; this.P?.finishEvolve(this, v.br); }
  }
  dispose() { this.dropCarry(); super.dispose(); }
}

// ------------------------------------------------------------------ system
export function createPals(ctx) {
  const icons = makeIcons();
  let store = ctx.worldRef ? STORE.get(ctx.worldRef) : null;
  if (!store) { store = { recs: [] }; if (ctx.worldRef) STORE.set(ctx.worldRef, store); }
  const list = [], eating = [], lures = [];
  let pending = store.recs.length ? store.recs.slice() : null, respawnQ = [];
  let treatT = 0, favToastT = -9, wildToastT = -9;
  const offs = [];
  try { offs.push(ctx.events?.on?.('respawn', () => P.onRespawn())); } catch (e) {}
  // spawn hp, for the net's "weakened" bonus (under half of it)
  try { offs.push(ctx.events?.on?.('entitySpawned', (e) => { if (e.isActor && !e.isProjectile && e !== ctx.player && Number.isFinite(e.hp) && e._w3maxHp == null) e._w3maxHp = e.hp; })); } catch (e) {}
  const names = () => new Set(list.map((p) => p.name));
  let H = null, evoT = 0;
  // fighting alongside you: a defeated enemy near your pals gives each of them XP
  try { offs.push(ctx.events?.on?.('enemyDied', (ev) => { const at = ev?.pos || ev?.entity?.pos; if (!at || !H || ev?.entity?.isPal) return; for (const p of list) if (!(p.ko > 0) && !p.evo && p.pos.distanceToSquared(at) < 14 * 14) H.giveXp(p, 6, 'fight'); })); } catch (e) {}
  const P = {
    list, icons, max: MAX_PALS, lures,
    get count() { return list.length; },
    get hatch() { return H; },
    tameable(e) {
      if (!e || !e.isEnemy || e.isPal || e.dead || e.dying) return 'Nope';
      if (e.tameable === false || (e.tameable == null && (e.def?.tameable === false || e.part?.props?.tameable === false))) return 'Too wild!';
      if (e.isBoss || e.def?.boss || e.boss || (e.body?.height ?? 1) > 3.2 || (e.body?.radius ?? 0.5) > 2) return 'Too big!';
      if (e.mountable || e.isProp || e.isProjectile) return 'Nope';
      return true;
    },
    favourite(e, fr) { const ff = e.favouriteFood ?? e.def?.favouriteFood ?? e.part?.props?.favouriteFood ?? e.def?.franchise ?? 'meadow'; return ff === fr || ff === treatId(fr); },
    affection(e, amt, how) {
      if (P.tameable(e) !== true) return false;
      e._aff = Math.min(1, (e._aff || 0) + amt);
      if (e._aff >= 0.999) return !!P.tame(e, how);
      const n = Math.max(1, Math.min(2, Math.floor(e._aff * 3 + 0.001)));
      icons.show(e, 'h' + n, 3, 0.75);
      burst(ctx, 'sparkle', e.pos.clone().setY(e.pos.y + (e.body?.height ?? 1)), { count: 8, color: 0xff7ab8 });
      sfx(ctx, 'heal', e.pos, { pitch: 1 + e._aff * 0.6, volume: 0.6 });
      try { e.poke?.(0.3); } catch (err) {}
      return false;
    },
    tame(e, how = 'treat') {
      if (!e || e.dead || e.dying || e.alive === false || e.isPal) return null;
      const def = e.def || ctx.registry?.getDef?.(e.part?.type);
      const s = e.sc ?? e.scale?.x ?? 1;
      const used = names(); let name = def?.label || 'Critter'; if (used.has(name)) name += ' Jr.'; if (used.has(name)) name = name.replace(' Jr.', ' III');
      let props = {}; try { props = structuredClone(e.part?.props || {}); } catch (err) { props = { ...(e.part?.props || {}) }; }
      const rec = normRec({
        src: e.part.type, props, scale: Math.max(0.5, Math.min(1.3, s * 0.85)), name,
        verb: e.palVerb ?? def?.palVerb ?? e.part?.props?.palVerb ?? VERB_BY_FR[def?.franchise] ?? 'fetch', franchise: def?.franchise ?? 'meadow',
        radius: (e.body?.radius ?? 0.5) / s || 0.5, height: (e.body?.height ?? 1) / s || 1, born: how,
      });
      while (list.length >= MAX_PALS) P.release(list[0], true, true);
      const pos = e.pos.clone(), yaw = e.yaw ?? 0;
      try { e.thaw?.(); } catch (err) {}
      e.dead = true; e.quietDeath = true; e._tamed = true;
      try { e.destroy(); } catch (err) {}
      burst(ctx, 'confetti', pos.clone().setY(pos.y + 0.8), { count: 22, speed: 5 });
      burst(ctx, 'sparkle', pos.clone().setY(pos.y + 0.8), { count: 18, color: 0xff7ab8 });
      burst(ctx, 'ring', pos.clone().setY(pos.y + 0.1), { size: 1.6, color: 0xff7ab8 });
      sfx(ctx, 'oneup', pos, { pitch: 1.1 });
      const pal = P._spawn(rec, pos, yaw);
      if (!pal) return null;
      try { H?.adoptRec(rec); H?.save(); } catch (err) { console.error('[hatchery]', err); }
      if (how !== 'hatch') toast(ctx, `\u2665 ${rec.name} is your pal now! (${rec.verb})`);
      try { ctx.events?.emit?.('palTamed', { pal, rec, how }); } catch (err) {}
      return pal;
    },
    _spawn(rec, pos, yaw = 0) {
      normRec(rec);
      const sc = Math.min(2, (rec.scale || 1) * formScale(rec));
      const e = ctx.spawn?.('pal_critter', { pos: [pos.x, pos.y + 0.05, pos.z], yawRad: yaw, scale: [sc, sc, sc], props: { rec } });
      if (!e || !e.isPal) { if (e) try { e.destroy(); } catch (err) {} return null; }
      e.slot = list.length; list.push(e);
      if (!store.recs.includes(rec)) store.recs.push(rec);
      try { H?.syncActive(); } catch (err) {}
      if (ctx.spells) ctx.spells.summons = (ctx.spells.summons | 0) + 1;
      icons.show(e, 'heart', 1.8, 0.85);
      return e;
    },
    adopt(type, pos) {
      if (list.length >= MAX_PALS) return null;
      const e = ctx.spawn?.(type, { pos: pos.isVector3 ? [pos.x, pos.y, pos.z] : pos });
      if (!e) return null;
      if (!e.isEnemy || P.tameable(e) !== true) { try { e.destroy(); } catch (err) {} return null; }
      return P.tame(e, 'house');
    },
    // toDen: the pal goes to rest in your roster (Pal Den) instead of leaving for good
    release(pal, room = false, toDen = false) {
      const i = list.indexOf(pal); if (i < 0) return;
      list.splice(i, 1); list.forEach((p, k) => { p.slot = k; });
      const j = store.recs.indexOf(pal.rec); if (j >= 0) store.recs.splice(j, 1);
      if (ctx.spells) ctx.spells.summons = Math.max(0, (ctx.spells.summons | 0) - 1);
      if (room) toast(ctx, toDen ? `${pal.name} goes to rest in your Pal Den (max ${MAX_PALS} follow you)` : `${pal.name} waves goodbye (max ${MAX_PALS} pals)`);
      if (!toDen && H) { const r = H.data.roster.indexOf(pal.rec); if (r >= 0) H.data.roster.splice(r, 1); }
      try { H?.syncActive(); } catch (err) {}
      try { pal.release(); ctx.events?.emit?.('palReleased', { pal, toDen }); } catch (err) { console.error(err); }
    },
    // eggs: spawn a critter of this type at pos and make it a pal (full party: the oldest pal rests in the den)
    hatchPal(type, pos) {
      const e = ctx.spawn?.(type, { pos: pos.isVector3 ? [pos.x, pos.y, pos.z] : pos, props: {} });
      if (!e) return null;
      if (!e.isEnemy || P.tameable(e) !== true) { try { e.destroy(); } catch (err) {} return null; }
      return P.tame(e, 'hatch');
    },
    // the evolution cutscene finished: grow the record and respawn the pal in its new form
    finishEvolve(pal, br) {
      const rec = pal.rec; if (!rec || !canEvolve(rec)) return null;
      if (!rec.branch) rec.branch = br || leaning(rec).branch;
      rec.stage = Math.min(2, (rec.stage | 0) + 1);
      const i = list.indexOf(pal); if (i < 0) return null;
      const pos = pal.pos.clone(), yaw = pal.yaw;
      list.splice(i, 1); const j = store.recs.indexOf(rec); if (j >= 0) store.recs.splice(j, 1);
      if (ctx.spells) ctx.spells.summons = Math.max(0, (ctx.spells.summons | 0) - 1);
      pal.released = true; pal._removed = true; pal.dead = true; try { pal.dropCarry(); pal.destroy(); } catch (err) {}
      const np = P._spawn(rec, pos, yaw);
      if (np) { list.splice(list.indexOf(np), 1); list.splice(i, 0, np); list.forEach((p, k) => { p.slot = k; }); np.invuln = 1.5; np.poke?.(0.9); np.body.vel.y = 6; }
      const c = pos.clone().setY(pos.y + 1);
      const col = BRANCHES[rec.branch].color;
      burst(ctx, 'sparkle', c, { count: 40, color: col, speed: 7 }); burst(ctx, 'confetti', c, { count: 30, speed: 6 }); burst(ctx, 'ring', pos.clone().setY(pos.y + 0.1), { size: 3, color: col });
      burst(ctx, rec.branch === 'blaze' ? 'fire' : 'leaf', c, { count: 16, speed: 5 });
      sfx(ctx, 'powerup', pos); sfx(ctx, 'cheer', pos, { volume: 0.6 });
      try { ctx.camera?.shake?.(0.2, 300); } catch (err) {}
      H?.evolveDone(rec, np);
      return np;
    },
    healAll() { let n = 0; for (const p of list) if (p.ko > 0 || p.hp < p.maxHp) { p.revive(); n++; } return n; },
    onRespawn() { for (const p of list) { if (p.alive === false) continue; if (p.ko > 0) p.revive(); p.warpToPlayer(); } },
    // ---------------------------------------------------------------- bug net
    netSwing(player) {
      const p = player || ctx.player; if (!p?.pos) return false;
      const yaw = ctx.aim?.active && Number.isFinite(ctx.aim.yaw) ? ctx.aim.yaw : p.yaw ?? 0;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      burst(ctx, 'leaf', _v.set(p.pos.x + fx * 1.4, p.pos.y + 0.9, p.pos.z + fz * 1.4).clone(), { count: 5, speed: 2 });
      const cand = ctx.world?.entitiesInRadius?.(p.pos, 3.5, (x) => x.isEnemy && x.isActor && !x.dead && !x.dying && !x.isPal && x.alive !== false) || [];
      let best = null, bd = Infinity;
      for (const x of cand) {
        const dx = x.pos.x - p.pos.x, dz = x.pos.z - p.pos.z, d = Math.hypot(dx, dz), r = x.body?.radius ?? 0.5;
        if (d - r > 2.3 || x.pos.y > p.pos.y + 2.4 || x.pos.y + (x.body?.height ?? 1) < p.pos.y - 0.8) continue;
        if (d > 0.6 + r && (dx * fx + dz * fz) / d < 0.3) continue;
        if (d < bd) { bd = d; best = x; }
      }
      if (!best) return false;
      const ok = P.tameable(best);
      if (ok !== true) { sfx(ctx, 'clang', best.pos, { pitch: 1.2 }); icons.show(best, 't:' + ok, 1.2, 0.5); if (ctx.time - wildToastT > 4) { wildToastT = ctx.time; toast(ctx, `${sizedName(best.def, best.part) || 'That one'} can't be netted`); } return true; }
      let amt = 0.34;
      const st = best._w3st;
      const bfx = Math.sin(best.yaw ?? 0), bfz = Math.cos(best.yaw ?? 0);
      const away = (p.pos.x - best.pos.x) * bfx + (p.pos.z - best.pos.z) * bfz < 0;
      const unaware = st ? st.state !== 'alert' : away;
      const weak = best.frozenT > 0 || best._es?.stun > 0 || (best._w3maxHp > 1 && best.hp <= best._w3maxHp * 0.5);
      if (unaware) amt += 0.33; if (weak) amt += 0.33;
      if ('stopT' in best) best.stopT = Math.max(best.stopT || 0, 0.8);
      try { best.poke?.(-0.45); } catch (err) {}
      burst(ctx, 'sparkle', best.pos.clone().setY(best.pos.y + (best.body?.height ?? 1) * 0.6), { count: 10, color: 0xffffff });
      sfx(ctx, 'whoosh', best.pos, { pitch: 1.5 });
      const tamed = P.affection(best, amt, 'net');
      if (!tamed && (unaware || weak)) icons.show(best, `h${Math.max(1, Math.min(2, Math.floor((best._aff || 0) * 3 + 0.001)))}`, 3, 0.75);
      if (!tamed && st && st.state !== 'alert') ctx.stealth?.alert?.(best, p.pos);
      return true;
    },
    // ---------------------------------------------------------------- treats
    lure(e) {
      if (!lures.length || !e || e.isPal || e.isBoss || e._tamed) return null;
      let best = null, bd = 49;
      for (const t of lures) { if (t.alive === false || t._eaten) continue; const d = t.pos.distanceToSquared(e.pos); if (d < bd) { bd = d; best = t; } }
      if (!best) return null;
      return (best._lureD ||= { pos: best.pos, dead: false, alive: true, yaw: 0, vel: ZERO, height: 0.4, radius: 0.2, isDecoy: true, hurt() { return false; }, bounce() {} });
    },
    _treats() {
      lures.length = 0;
      for (const t of ctx.entities) {
        if (!t.isProp || !t.rec?.treat || t.alive === false || t._eaten || t.carriedBy) continue;
        const v = t.body?.vel; const sp = v ? Math.hypot(v.x, v.y, v.z) : 0;
        if (sp < 3) lures.push(t);
        if (sp > 6) continue;
        const near = ctx.world?.entitiesInRadius?.(t.pos, 2.6, (x) => x.isEnemy && x.isActor && !x.dead && !x.dying && !x.isPal && x.alive !== false && !x._eating) || [];
        let best = null, bd = Infinity;
        for (const x of near) { if (P.tameable(x) !== true) continue; const d = x.pos.distanceToSquared(t.pos); if (d < bd) { bd = d; best = x; } }
        // no wild critter wants it: one of your pals gobbles it (XP + diet)
        if (!best && sp < 3) for (const x of list) { if (x.ko > 0 || x.evo || x._eating || x.alive === false) continue; const d = x.pos.distanceToSquared(t.pos); if (d < 2.4 * 2.4 && d < bd) { bd = d; best = x; } }
        if (!best) continue;
        t._eaten = true; t.carriedBy = P; best._eating = true;
        eating.push({ t, e: best, k: 0, from: t.pos.clone() });
        icons.show(best, '!', 0.6, 0.55);
      }
    },
    update(dt) {
      try { H?.update(dt); } catch (err) { if (!P._herr) { P._herr = true; console.error('[hatchery]', err); } }
      if ((evoT -= dt) <= 0) { evoT = 0.5; for (const p of list) if (!p.evo && !(p.ko > 0) && p.alive !== false && canEvolve(p.rec)) { p.startEvolve(); break; } }
      if (pending && ctx.player?.pos) { const p = ctx.player; for (const rec of pending) { _w.set(p.pos.x + (Math.random() - 0.5) * 2, p.pos.y + 0.3, p.pos.z + (Math.random() - 0.5) * 2); P._spawn(rec, _w, p.yaw); } pending = null; }
      // prune pals removed by something else (respawn them at the player)
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        if (p.alive === false || p._removed) { list.splice(i, 1); if (ctx.spells) ctx.spells.summons = Math.max(0, (ctx.spells.summons | 0) - 1); if (!p.released) respawnQ.push(p.rec); }
      }
      list.forEach((p, k) => { p.slot = k; });
      if (respawnQ.length && ctx.player?.pos && !ctx.player.dead) { const p = ctx.player; for (const rec of respawnQ) P._spawn(rec, _w.set(p.pos.x, p.pos.y + 0.3, p.pos.z), p.yaw); respawnQ = []; }
      if ((treatT -= dt) <= 0) { treatT = 0.15; P._treats(); }
      for (let i = eating.length - 1; i >= 0; i--) {
        const a = eating[i], t = a.t, e = a.e;
        if (t.alive === false || e.alive === false || e.dead || e.dying) { eating.splice(i, 1); if (t.alive !== false) { t.carriedBy = null; t._eaten = false; } e._eating = false; continue; }
        a.k += dt / 0.55;
        if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 0.3);
        const mouth = _v.set(e.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.6, e.pos.z);
        const k = Math.min(1, a.k);
        t.pos.lerpVectors(a.from, mouth, k); t.pos.y += Math.sin(k * Math.PI) * 0.7; t.body?.vel?.set(0, 0, 0);
        if (e.turnToward) { try { e.turnToward(yawOf(a.from.x - e.pos.x, a.from.z - e.pos.z), 8, dt); } catch (err) {} }
        if (a.k >= 1) {
          eating.splice(i, 1); e._eating = false;
          const fr = t.rec.treat, fav = P.favourite(e, fr);
          if (e.isPal) { const trec = t.rec; try { t.destroy(); } catch (err) {} try { H?.feed(e, trec); } catch (err) { console.error('[hatchery feed]', err); } continue; }
          try { t.destroy(); } catch (err) {}
          burst(ctx, 'sparkle', mouth.clone(), { count: 10, color: 0xffd23f });
          sfx(ctx, 'coin', mouth, { pitch: 1.7, volume: 0.6 });
          try { e.poke?.(0.5); } catch (err) {}
          if (fav && ctx.time - favToastT > 3) { favToastT = ctx.time; toast(ctx, 'Yum! Its favourite treat!'); }
          P.affection(e, fav ? 1 : 0.5, 'treat');
        }
      }
      icons.update(dt);
    },
    frameUpdate() { try { H?.frameUpdate(); } catch (e) {} },
    dispose() {
      try { H?.dispose(); } catch (e) {}
      for (const off of offs) { try { off?.(); } catch (e) {} }
      for (const a of eating) { if (a.t.alive !== false) { a.t.carriedBy = null; a.t._eaten = false; } }
      eating.length = 0; icons.dispose();
    },
  };
  // hatchery + persisted roster; session records (restart) map onto the saved ones; persisted followers come out at dens / nests
  try {
    H = createHatchery(ctx, P);
    if (pending) pending = pending.map((r) => H.resolve(r));
    else if (levelHasHatchery(ctx)) { const act = H.activeRecs().slice(0, MAX_PALS); if (act.length) pending = act; }
    store.recs = pending ? pending.slice() : [];
  } catch (e) { console.error('[hatchery]', e); H = null; }
  ctx.rewind?.add({ name: 'pals', roots: [store, list, eating, lures], get: () => [pending, respawnQ, treatT, favToastT, wildToastT], set: (v) => { [pending, respawnQ, treatT, favToastT, wildToastT] = v; } }); // checkpoint rewind (play/rewind.js)
  return P;
}
