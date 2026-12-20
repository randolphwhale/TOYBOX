// tide bosses: MB Brine Bess (twin-cutlass captain who rope-leaps across the deck) and
// B The Maelstrom Kraken (chop its tentacles, then strike the eye while the head is exposed; friendly cannon shots hurt it).
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js'; // seeded per-enemy stream (determinism)
import { Foe, enemy, LOOT, fwd, yawOf, num } from './foe.js';
import { surfaceHeight, surfaceSite, surfaceLine, hitsLine, strikeGuide, impactRing } from '../../parts/bossPath.js';
import { spawnPart } from '../../parts/mech_util.js';
import { markedLob,trackLobs } from '../../parts/bossLobs.js';
import { getProjectile } from '../../systems/api.js';
import { T, C, sailorBody, tricorn, cutlassMesh, cannonBarrel, tentacleSeg, ball } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const frontOf = (self, hit, lim = -0.25) => {
  if (!hit?.dir) return true;
  const d = self.ctx.worldRef?.gravity?.hitDirection?.(self, hit) || hit.dir;
  const f = fwd(self.yaw);
  return f.x * d.x + f.z * d.z < lim * Math.hypot(d.x, d.y || 0, d.z);
};
const HARD = new Set(['stomp', 'pound', 'explosion', 'dive']);

// ============================================================ MB: Brine Bess
class BrineBess extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: 1.9, hp: 9, speed: 3.4, loot: null, stepHeight: 0.5 }); this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 9); this.setState('intro'); this.n = 0; this.cd = 0;
    const o = this.object3D; this.armL = o.getObjectByName('armL'); this.armR = o.getObjectByName('armR'); this.dizzy = o.getObjectByName('dizzy');
    this.gun = o.getObjectByName('corkPopper'); this.sword = this.armR?.getObjectByName('blade');
    this.fuse = o.getObjectByName('litFuse');
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  markLanding(ctx) {
    const { vel } = this.body, g = Math.max(1, this.gravity * (ctx.gravityScale ?? 1));
    const h = this.gravityFrame?.orbit ? surfaceHeight(this) : this.pos.y - this.launchY;
    const t = Math.max(0, (vel.y + Math.sqrt(Math.max(0, vel.y ** 2 + 2 * g * h))) / g);
    const at = this.pos.clone().addScaledVector(vel, t); at.y = this.pos.y - h;
    this.landing ??= impactRing(this, 0xff5837);
    this.landing.draw(surfaceSite(this, at), 3.6, 1 - Math.min(0.5, t * 0.6));
  }
  onActiveChange(on) { if (!on) this.landing?.hide(); }
  think(dt, ctx) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'intro') { this.stopH(dt); if (d < 16 && Math.abs(this.playerDY()) < 6) { toast(ctx, 'Captain Brine Bess! Her blades block from the front: strike when she is winded'); this.sfx('roar', { pitch: 1.4 }); this.setState('stalk'); } return; }
    if (s === 'stalk') {
      if (d === Infinity) { this.stopH(dt); return; }
      this.chase(dt, this.speed * (this.phase2 ? 1.3 : 1), 1, 7);
      this.cd -= dt;
      if (d < 2.2 && this.cd <= 0) this.setState('combo');
      else if (st > (this.phase2 ? 2.2 : 3.2) && d > 4) this.setState(this.phase2 && this.n++ % 2 ? 'pistol' : 'leap');
      return;
    }
    if (s === 'combo') {
      this.turnToPlayer(this.phase2 ? 5 : 3, dt);
      const k = Math.floor(st / 0.42);
      if (k !== this._k && k < 3) { this._k = k; this.walk(6.5); this.sfx('swing', { pitch: 1 + k * 0.1 }); this.fx('slashArc', this.center(), { count: 3 }); this.strike(2.5, 0.1, 1, 1.6); } else this.stopH(dt, 20);
      if (st > 1.35) { this._k = -1; this.setState('winded'); }
      return;
    }
    if (s === 'leap') {
      if (st < 0.45) { this.stopH(dt); this.turnToPlayer(8, dt); this.poke(-0.3); return; }
      if (!this._jumped) {
        this._jumped = true; const p = this.plr(); const tt = 1.15;
        if (p) { this.body.vel.set((p.pos.x - this.pos.x) / tt, 17, (p.pos.z - this.pos.z) / tt); this.body.grounded = false; }
        this.launchY = this.pos.y; this.markLanding(ctx);
        this.sfx('whoosh'); this.sfx('jump', { pitch: 0.7 });
        return;
      }
      if (this.body.grounded && st > 0.7) {
        this._jumped = false; this.body.vel.x = this.body.vel.z = 0;
        this.sfx('stomp'); this.shake(0.4, 260); this.fx('ring', this.pos.clone(), { size: 4, color: C.foam }); this.fx('dust', this.pos.clone(), { count: 14 });
        const p = this.plr(); if (p && p.grounded !== false && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 3.6 && Math.abs(p.pos.y - this.pos.y) < 1) this.hurtPlayer(1, 2);
        this.setState('winded');
      } else if (st > 3) { this._jumped = false; this.setState('winded'); }
      if (this._jumped) this.markLanding(ctx); else this.landing?.hide();
      return;
    }
    if (s === 'pistol') {
      this.stopH(dt); this.turnToPlayer(6, dt);
      const k = Math.floor((st - 0.4) / 0.35);
      if (st > 0.4 && k !== this._k && k < 3) {
        this._k = k;
        const from = new THREE.Vector3(0.48, 1.16, 1.05).multiplyScalar(this.sc).applyAxisAngle(Y, this.yaw).add(this.pos);
        const p = this.plr();
        if (p) { _u.set(p.pos.x - from.x, p.pos.y + 0.8 - from.y, p.pos.z - from.z).normalize(); const a = (k - 1) * 0.18, c = Math.cos(a), sn = Math.sin(a);
          const dir = new THREE.Vector3(_u.x * c - _u.z * sn, _u.y, _u.x * sn + _u.z * c);
          this.ctx.combat?.fire?.('tide_cork', { from, dir, owner: this }); this.sfx('shoot', { pitch: 1.2 }); this.fx('muzzle', from, { count: 3 }); }
      }
      if (st > 1.6) { this._k = -1; this.setState('stalk'); }
      return;
    }
    if (s === 'winded') { this.stopH(dt, 30); if (st > (this.phase2 ? 1.2 : 1.7)) { this.cd = 0.8; this.setState('stalk'); } return; }
    this.setState('stalk');
  }
  immune(hit) {
    if (this.state === 'winded' || this.state === 'intro' || HARD.has(hit?.kind)) return false;
    if (frontOf(this, hit)) { if (this.state === 'stalk' && this.cd <= 0) { this.setState('combo'); } return true; } // parry, then counter
    return false;
  }
  onHurt() { if (this.state === 'winded' && this.stateT > 0.6) this.stateT = 0.6; if (this.phase2 && !this.announced) { this.announced = true; toast(this.ctx, 'Bess draws her pistol: "Ye scurvy swab!"'); this.sfx('roar', { pitch: 1.5 }); } }
  onStomp(player, ctx) { if (this.state === 'combo' || this.state === 'leap') { this.bouncePlayer(13); return; } this.bouncePlayer(14); this.onHit({ kind: 'stomp', damage: 1, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); }
  onTouch() { this.hurtPlayer(1, 1.4); }
  onDeath(style, hit) {
    this.landing?.hide();
    super.onDeath(style, hit);
    try { toast(this.ctx, 'Brine Bess strikes her colours! The deck is yours.'); for (let i = 0; i < 6; i++) spawnPart(this.ctx, 'tide_doubloon', _w.set(this.pos.x + Math.sin(i) * 0.8, this.pos.y + 0.4, this.pos.z + Math.cos(i) * 0.8), 0, { pop: true, popHeight: 1.6 });
      const l = this.props.loot; if (!l || l === 'none') spawnPart(this.ctx, 'tide_token', _w.set(this.pos.x, this.pos.y + 0.3, this.pos.z), 0, { pop: true });
      this.ctx.particles?.burst?.('confetti', this.center(), { count: 40 }); } catch (e) {}
  }
  animate(dt) {
    const s = this.state, st = this.stateT;
    let l = -0.4, r = -0.4;
    if (s === 'stalk' || s === 'intro') { l = r = -1.3 + Math.sin(this.t * 4) * 0.08; } // crossed guard
    else if (s === 'combo') { const ph = (st % 0.42) / 0.42; const k = Math.floor(st / 0.42); const sw = ph < 0.35 ? -2.4 : 1.0; if (k % 2) l = sw; else r = sw; }
    else if (s === 'leap') { l = r = -2.6; }
    else if (s === 'pistol') {
      const shot = st - 0.4 - Math.min(2, Math.floor((st - 0.4) / 0.35)) * 0.35;
      r = -Math.PI / 2 - (st > 0.4 ? 0.45 * Math.max(0, 1 - shot / 0.15) : 0);
      if (this.fuse) {
        this.fuse.visible = st < 1.12;
        this.fuse.scale.setScalar(0.2 + 1.5 * Math.max(0, 1 - (0.35 - shot) / 0.23));
      }
    }
    else if (s === 'winded') { l = r = 0.3; }
    if (this.gun) this.gun.visible = s === 'pistol';
    if (this.sword) this.sword.visible = s !== 'pistol';
    if (this.armL) this.armL.rotation.x += (l - this.armL.rotation.x) * Math.min(1, dt * 18);
    if (this.armR) this.armR.rotation.x += (r - this.armR.rotation.x) * Math.min(1, dt * 18);
    if (this.armL) this.armL.rotation.z = s === 'stalk' ? -0.6 : 0.1; if (this.armR) this.armR.rotation.z = s === 'stalk' ? 0.6 : -0.1;
    if (this.dizzy) { this.dizzy.visible = s === 'winded'; this.dizzy.rotation.y += dt * 5; }
    this.rig.spin.rotation.z = s === 'winded' ? Math.sin(this.t * 6) * 0.08 : 0;
    if (this.state === 'leap' && !this.body.grounded) this.rig.spin.rotation.x = Math.min(0.5, this.rig.spin.rotation.x + dt); else this.rig.spin.rotation.x *= 0.85;
  }
}
export const brineBess = enemy('tide_brine_bess', 'Brine Bess (mini-boss)', 'Twin-cutlass pirate captain. Blocks blows from the front, counter-slashes, rope-leaps onto you (jump the shock ring!) and draws a cork pistol at half health. Hit her while she is winded, from behind, or stomp her',
  [1.4, 2.3, 1.4], { tier: 2, tags: ['boss', 'miniboss', 'pirate', 'captain', 'sword'], max: 4, props: { hp: { type: 'number', label: 'HP', default: 9, min: 3, max: 30, step: 1 }, loot: LOOT('none') } },
  (part, kit) => {
    const F = T(kit); const r = F.rigBase(1.9);
    const b = sailorBody(kit, 1.25, F.m('coral'), 0xf4fffd); r.inner.add(b);
    const coat = kit.cyl(0.46, 0.55, 0.75, 0x7a1f3a, 12); coat.position.y = 0.32; coat.scale.z = 0.85; r.inner.add(coat);
    for (const sx of [-1, 1]) { const lap = kit.box(0.08, 0.5, 0.04, F.m('brass')); lap.position.set(sx * 0.18, 0.55, 0.44); r.inner.add(lap); }
    const hair = kit.blob(0.36, 0xc0392b, undefined, 1.1, 0.9, 1.05); hair.position.set(0, 1.05, -0.06); r.inner.add(hair);
    for (const sx of [-1, 1]) { const braid = kit.cyl(0.07, 0.05, 0.55, 0xc0392b, 6); braid.position.set(sx * 0.3, 0.75, -0.12); r.inner.add(braid); }
    const face = kit.sphere(0.3, C.skin); face.position.set(0, 1.07, 0.06); r.inner.add(face);
    const hat = tricorn(kit, 1.35, 0x2a2340); hat.position.y = 1.62; r.inner.add(hat);
    const plume = kit.cone(0.09, 0.6, F.m('coral'), 6); plume.position.set(-0.22, 1.85, -0.1); plume.rotation.z = 0.9; r.inner.add(plume);
    const e = F.eyes('angry'); e.position.set(0, 1.32, 0.33); e.scale.setScalar(0.9); r.inner.add(e);
    const patch = kit.box(0.14, 0.12, 0.04, 0x1a1a22); patch.position.set(0.1, 1.3, 0.36); r.inner.add(patch);
    for (const [nm, sx] of [['armL', -1], ['armR', 1]]) {
      const arm = kit.group(); arm.name = nm; arm.position.set(sx * 0.52, 0.95, 0.05); r.inner.add(arm);
      const sl = kit.cyl(0.1, 0.1, 0.42, 0x7a1f3a, 8); sl.rotation.x = Math.PI; arm.add(sl);
      const cuff = kit.cyl(0.12, 0.12, 0.08, F.m('light'), 8); cuff.position.y = -0.44; arm.add(cuff);
      const sw = cutlassMesh(kit, 0.85); sw.name = 'blade'; sw.rotation.x = Math.PI / 2; sw.position.set(0, -0.48, 0.05); arm.add(sw);
      if (sx > 0) {
        const gun = kit.group(); gun.name = 'corkPopper'; gun.visible = false;
        gun.position.set(0, -0.46, 0); gun.rotation.x = Math.PI / 2; arm.add(gun);
        const barrel = cannonBarrel(kit, 0.57, 0.095); barrel.position.y = 0.17; gun.add(barrel);
        const grip = F.panel(0.13, 0.29, 0.14, C.darkwood, 0.03);
        grip.rotation.x = -0.4; grip.position.set(0, -0.04, -0.04); gun.add(grip);
        const fuse = kit.star(0.14, 0.04, F.m('glow'));
        fuse.name = 'litFuse'; fuse.position.set(0, 0.17, 0.63); gun.add(fuse);
      }
    }
    const dizzy = kit.group(); dizzy.name = 'dizzy'; dizzy.visible = false; dizzy.position.y = 2.15; r.inner.add(dizzy);
    for (let i = 0; i < 4; i++) { const s = kit.star(0.13, 0.05, C.gold); const a = (i / 4) * Math.PI * 2; s.position.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); dizzy.add(s); }
    return r.root;
  }, BrineBess);

// ============================================================ Kraken tentacle (spawned by the Kraken; also placeable on its own)
const TLEN = 5.2, Y = new THREE.Vector3(0, 1, 0);
class KrakenTentacle extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.6, height: TLEN, hp: num(part.props?.hp, 3), gravity: 0, contactDamage: 1, stompable: false, weak: { slash: 2 }, loot: null }); this.noPhysics = true;
    this.pivot = this.object3D.getObjectByName('pivot'); this.nodes = this.pivot?.children[0]?.userData?.nodes || [];
    this.setState('rise'); this.stateT = rand() * 0.5; this.anchor = this.pivot?.parent; this.weakSpot = this.object3D.getObjectByName('weakSpot'); this.cdT = 1 + rand() * 2.5; this.kraken = null;
  }
  think(dt, ctx) {
    const s = this.state, st = this.stateT; const d = this.toPlayer(_v);
    if (s === 'rise') { this.k = Math.min(1, st / 0.8); if (st > 0.8) this.setState('idle'); return; }
    if (s === 'idle') { this.k = 1; this.turnToPlayer(1.5, dt); if (d < 9 && (this.cdT -= dt) <= 0) { this.setState('wind'); this.sfx('whoosh', { pitch: 0.6 }); } return; }
    if (s === 'wind') {
      // Track for the first part of the tell, then commit. Give a late
      // sidestep a real chance of clearing the indicated splash zone.
      if (st < 0.58) this.turnToPlayer(3, dt);
      this.glow = 0.4 + Math.sin(st * 30) * 0.3;
      this.guide ??= strikeGuide(this, 0xe92865, 0xffcc3f);
      this.guide.draw(this.reach(0.06), this.yaw, 0.68 * this.sc, st < 0.58 ? 0.43 : 0.73);
      if (st > 0.9) this.setState('slam');
      return;
    }
    if (s === 'slam') {
      this.glow = 0;
      // A paused arm hides its lane. Restore the committed warning
      // through the descent, including when the arena moved meanwhile.
      if(!this._hit&&st<=.18)this.guide?.draw(this.reach(.06),this.yaw,.68*this.sc,.78);
      if (st > 0.18 && !this._hit) {
        this._hit = true; this.sfx('stomp', { pitch: 0.7 }); this.shake(0.35, 220);
        this.guide?.hide();
        const splash = this.reach(0.36);
        for (let i = 4; i < splash.length; i += 5) this.fx('splash', splash[i], { count: 4 });
        if (hitsLine(this, splash, 0.68 * this.sc, this.plr())) this.hurtPlayer(1, 2.2);
        this.lieDown();
      }
      if (st > 0.25) this.setState('down');
      return;
    }
    if (s === 'down') { if (st > (this.kraken?.phase >= 3 ? 1.6 : 2.2)) this.getUp(); return; }
    this.setState('idle');
  }
  reach(h) {
    return surfaceLine(this, this.yaw, TLEN * this.sc, surfaceHeight(this) + h * this.sc);
  }
  lieDown() {
    // The vulnerable body moves out to the middle sucker. The base must
    // stay planted even as the body's own gravity frame turns under it.
    const path = this.reach(0), f = this.gravityFrame;
    this.foot = this.pos.clone(); this.planted = new THREE.Quaternion().setFromAxisAngle(Y, this.yaw);
    if (f) { this.foot.applyQuaternion(f.q); this.planted.premultiply(f.q); }
    this.pos.copy(path[Math.floor((path.length - 1) * 0.46)]);
    this.body.height = 1.1 * this.sc; this.stompable = true; this.contactDamage = 0;
    if (this.weakSpot) this.weakSpot.visible = true;
    if (!this.pivot) return;
    this.pivot.rotation.set(Math.PI / 2, 0, 0);
    const v = new THREE.Vector3(), prior = this.pivot.quaternion.clone();
    for (let i = 0; i < this.nodes.length; i++) {
      const a = Math.round(i * (path.length - 1) / this.nodes.length);
      const b = Math.round((i + 1) * (path.length - 1) / this.nodes.length);
      v.subVectors(path[b], path[a]).applyAxisAngle(Y, -this.yaw).normalize();
      const joint = this.nodes[i].quaternion;
      joint.setFromUnitVectors(Y, v.applyQuaternion(prior.clone().invert()));
      prior.multiply(joint);
    }
  }
  poseBase() {
    const f = this.gravityFrame, node = this.anchor;
    node.position.copy(this.foot);
    if (f) node.position.applyQuaternion(f.inv);
    node.position.sub(this.pos).applyAxisAngle(Y, -this.yaw).divide(this.scale);
    node.quaternion.setFromAxisAngle(Y, -this.yaw);
    if (f) node.quaternion.multiply(f.inv);
    node.quaternion.multiply(this.planted);
    if (this.weakSpot) this.weakSpot.scale.setScalar(1 + 0.08 * Math.sin(11 * this.t));
  }
  getUp() {
    // A cannon hit on the guarded head can lift a different entity. Only
    // enter that caller's frame when it actually localized our position.
    if (this.foot) {
      const gravity = this.ctx.worldRef?.gravity;
      this.pos.copy(this.foot);
      if (gravity?.inFrame && gravity.localVectors.has(this.pos)) this.pos.applyQuaternion(gravity.inFrame.inv);
      this.foot = this.planted = null;
    }
    this.guide?.hide(); this.glow = 0; this._hit = false;
    this.body.height = TLEN * this.sc; this.stompable = false; this.contactDamage = 1;
    if (this.anchor) { this.anchor.quaternion.identity(); this.anchor.position.set(0, 0, 0); }
    if (this.weakSpot) this.weakSpot.visible = false;
    this.cdT = 1.5 + rand() * 2; this.setState('rise'); this.stateT = 0.3;
  }
  onActiveChange(on) { if (!on) this.guide?.hide(); }
  immune(hit) { return this.state === 'rise'; }
  onStomp(player, ctx) { if (this.state !== 'down') { this.hurtPlayer(1, 1.5); return; } this.bouncePlayer(12); this.onHit({ kind: 'stomp', damage: 1, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); }
  onHurt() { this.sfx('hurt', { pitch: 0.7 }); }
  onDeath(style, hit) { this.guide?.hide(); this.fx('splash', this.pos.clone(), { count: 20, color: C.purple }); try { this.kraken?.tentacleLost?.(this); } catch (e) {} }
  animate(dt) {
    if (!this.pivot) return;
    if (this.foot) { this.poseBase(); return; }
    const s = this.state, st = this.stateT;
    let pitch = 0;
    if (s === 'rise') { pitch = 0; this.pivot.scale.y = Math.max(0.05, this.k ?? 1); }
    else this.pivot.scale.y = 1;
    if (s === 'wind') pitch = -0.5 * Math.min(1, st / 0.5);
    else if (s === 'slam') pitch = -0.5 + Math.min(1, st / 0.18) * (Math.PI / 2 + 0.5);
    this.pivot.rotation.x = s === 'slam' ? pitch : this.pivot.rotation.x + (pitch - this.pivot.rotation.x) * Math.min(1, dt * 10);
    const sway = s === 'idle' || s === 'rise' ? 1 : s === 'wind' ? 0.3 : 0.05;
    for (let i = 0; i < this.nodes.length; i++) { const n = this.nodes[i]; n.rotation.x = Math.sin(this.t * 2.2 - i * 0.6) * 0.14 * sway - (s === 'wind' ? 0.08 : 0); n.rotation.z = Math.cos(this.t * 1.7 - i * 0.5) * 0.12 * sway; }
  }
}
export const krakenTentacle = enemy('tide_kraken_tentacle', 'Kraken Tentacle', 'A giant tentacle rising from the deep: it rears back, then SLAMS a line in front of it. Chop it while it lies flat (blades do double)',
  [1.4, 5.4, 1.4], { tier: 3, tags: ['tentacle', 'kraken', 'sea'], props: { hp: { type: 'number', label: 'HP', default: 3, min: 1, max: 12, step: 1 } } },
  (part, kit) => {
    const F = T(kit); const r = F.rigBase(TLEN);
    const anchor = kit.group(), pivot = kit.group(); pivot.name = 'pivot';
    r.root.add(anchor); anchor.add(pivot);
    pivot.add(tentacleSeg(kit, TLEN, 0.5, C.purple, 7));
    const spot = kit.torus(0.31, 0.06, F.m('glow'));
    spot.geometry.translate(0, -0.37, 0); spot.rotation.x = Math.PI / 2;
    spot.position.y = 0.44; spot.name = 'weakSpot'; spot.visible = false; r.root.add(spot);
    const ring = kit.torus(0.6, 0.12, F.m('sea')); ring.rotation.x = Math.PI / 2; ring.geometry.translate(0, -0.72, 0); ring.position.y = 0.06; anchor.add(ring);
    return r.root;
  }, KrakenTentacle);

// ============================================================ B: The Maelstrom Kraken
class MaelstromKraken extends Foe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 2.2, height: 5, hp: 12, gravity: 0, stompable: true, contactDamage: 1, heavy: true, loot: null }); this.noPhysics = true; this.isBoss = true;
    this.hp = this.maxHp = num(this.props.hp, 12); this.tents = []; this.setState('intro'); this.lift = 0; this.inkCd = 3; this.phase = 1;
    this.bossSubtitle='Chop the arms and strike the open eye. A deck cannon breaks its guard.';
    this.bossPhases=[.33,.66];
    const o = this.object3D; this.lid = o.getObjectByName('lid'); this.eye = o.getObjectByName('eye'); this.head = o.getObjectByName('head'); this.whirl = o.getObjectByName('whirl'); this.pupil = o.getObjectByName('pupil');
  }
  get phaseN() { return this.hp > this.maxHp * 0.66 ? 1 : this.hp > this.maxHp * 0.33 ? 2 : 3; }
  spawnTentacles() {
    const n = 2 + this.phase, R = num(this.props.reach, 5.5) * this.sc; this.tents = [];
    for (let i = 0; i < n; i++) {
      const a = this.yaw + (i / n) * Math.PI * 2 + 0.4;
      const place = this.home.clone().addScaledVector(fwd(a), R);
      const site = surfaceSite(this, place, surfaceHeight(this, this.home));
      const e = this.ctx.spawn?.('tide_kraken_tentacle', { pos: site.toArray(), yawRad: a, props: { hp: 2 + this.phase } });
      if (e) { e.kraken = this; this.tents.push(e); }
    }
    this.sfx('splash', { pitch: 0.6 }); this.shake(0.3, 300);
  }
  tentacleLost(t) { this.tents = this.tents.filter((x) => x !== t && !x.dead); }
  onActiveChange(on){
    if(!on){
      trackLobs(this,true);
      this.sleepingArms=this.tents.filter(t=>!t.dead&&t.alive&&!t.inactive);
    }
    for(const t of this.sleepingArms||[])if(!t.dead&&t.alive)t.setActive(on,{fx:false});
    if(on)this.sleepingArms=null;
  }
  clearArms(defeated){
    trackLobs(this,true);
    for(const t of this.tents){
      t.kraken=null;
      if(!t.alive||t.dead)continue;
      if(defeated&&!t.inactive)t.die('poof');
      else this.ctx.despawn?.(t);
    }
    this.tents=[];this.sleepingArms=null;
  }
  dispose(){
    if(!this.ctx.worldRef?._disposed)this.clearArms(false);
    super.dispose();
  }
  think(dt, ctx) {
    trackLobs(this);
    const s = this.state, st = this.stateT, d = this.toPlayer(_v);
    this.turnToPlayer(s === 'exposed' ? 0.6 : 1.2, dt);
    if (s === 'intro') { this.lift = -0.6; if (d < 24) { toast(ctx, 'THE MAELSTROM KRAKEN rises! Chop its tentacles, then strike the eye'); this.sfx('roar', { pitch: 0.5 }); this.phase = this.phaseN; this.spawnTentacles(); this.setState('guard'); } return; }
    if (s === 'guard') {
      this.lift += (0 - this.lift) * Math.min(1, dt * 2);
      this.tents = this.tents.filter((t) => !t.dead && t.alive !== false);
      if ((this.inkCd -= dt) <= 0 && d < 22) { this.inkCd = this.phase >= 2 ? 2.2 : 3.5; this.spit(); }
      if (!this.tents.length && st > 1) { this.setState('exposed'); toast(ctx, 'The Kraken\'s eye is open: hit it! (stomp its head)'); this.sfx('roar', { pitch: 0.7 }); }
      return;
    }
    if (s === 'exposed') { this.lift += (-1.1 - this.lift) * Math.min(1, dt * 3); if (st > 6) { this.phase = this.phaseN; this.setState('guard'); this.spawnTentacles(); this.inkCd = 1.5; } return; }
    this.setState('guard');
  }
  spit() {
    const p=this.plr();if(!p)return;
    const from=this.pos.clone().addScaledVector(fwd(this.yaw),1.8*this.sc);
    from.y+=2.6*this.sc;
    // Fire the cannon down the centre, with an ink blob on each flank
    // in the last round. Spread perpendicular to this shot, even when
    // the target is running along the cylinder instead of around it.
    const dx=p.pos.x-from.x,dz=p.pos.z-from.z;
    const side=new THREE.Vector3(dz,0,-dx);
    if(side.lengthSq()<1e-6)fwd(this.yaw+Math.PI/2,side);
    side.normalize();
    for(const lane of this.phase>=3?[0,-1,1]:[0]){
      const ball=this.phase>=2&&lane===0;
      const id=ball?'tide_cannonball':'tide_ink';
      const target=p.pos.clone().addScaledVector(side,lane*2.2);
      const speed=getProjectile(id)?.speed;
      if(!speed)continue;
      const time=Math.min(2.05,Math.max(.6,from.distanceTo(target)/(speed*.75)));
      markedLob(this,id,from,target,{
        time,radius:ball?undefined:.52,color:ball?0xff6026:0xae44fa
      });
    }
    this.sfx('splash', { pitch: 0.5 }); this.poke(0.4);
  }
  immune(hit) {
    if (this.state === 'exposed' || hit?._cannon) return false;
    // friendly cannon fire / explosions still sting while it guards
    if (hit?.kind === 'explosion' || (hit?.kind === 'blunt' && (hit.damage ?? 1) >= 3)) { const t = this.tents[0]; if (t && !t.dead) t.getUp?.(); return false; }
    return true;
  }
  onHit(hit, ctx = this.ctx) {
    if (this.state !== 'exposed' && !this.immune(hit)) { hit = { ...hit, damage: 1, knock: 0, _cannon: true }; }
    const r = super.onHit(hit, ctx);
    if (r && this.state === 'exposed' && this.hp > 0) this.stateT = Math.max(this.stateT, 3.5); // each hit shortens the window
    return r;
  }
  onStomp(player, ctx) { this.bouncePlayer(15); if (this.state !== 'exposed') { this.sfx('bounce'); return; } this.onHit({ kind: 'stomp', damage: 2, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); }
  onTouch() { if (this.state !== 'exposed') this.hurtPlayer(1, 2); }
  onDeath(style, hit) {
    this.clearArms(true);
    try {
      toast(this.ctx, 'The Maelstrom Kraken sinks into the deep! Brinebeard Bay is saved!'); this.ctx.particles?.burst?.('confetti', this.center(), { count: 70 });
      spawnPart(this.ctx, 'tide_token', _w.set(this.home.x, this.home.y + 0.5, this.home.z + 3), 0, { pop: true });
      for (let i = 0; i < 5; i++) spawnPart(this.ctx, 'tide_pearl', _w.set(this.home.x + Math.sin(i * 1.3) * 3, this.home.y + 0.5, this.home.z + Math.cos(i * 1.3) * 3), 0, { pop: true, popHeight: 2 });
      const l = this.props.loot ?? 'goal_star'; if (l && l !== 'none') spawnPart(this.ctx, l, _w.set(this.home.x, this.home.y + 0.5, this.home.z - 3), 0, { pop: true });
    } catch (e) {}
  }
  animate(dt) {
    this.pos.y = this.home.y + this.lift * this.sc + Math.sin(this.t * 1.3) * 0.12;
    const open = this.state === 'exposed' ? 1 : 0;
    if (this.lid) this.lid.scale.y += ((open ? 0.15 : 1) - this.lid.scale.y) * Math.min(1, dt * 8);
    if (this.pupil) this.pupil.visible = this.lid ? this.lid.scale.y < 0.6 : true;
    if (this.eye) this.eye.material && (this.eye.material.emissiveIntensity = open ? 1.2 : 0.2);
    if (this.head) this.head.rotation.z = Math.sin(this.t * 0.9) * 0.05;
    if (this.whirl) this.whirl.rotation.y -= dt * (open ? 0.8 : 2.2);
  }
}
export const maelstromKraken = enemy('tide_maelstrom_kraken', 'Maelstrom Kraken (boss)', 'Colossal squid-beast in a whirlpool. Its tentacles slam the deck: chop them all and its great eye opens - stomp its head or strike the eye. Friendly deck cannons hurt it even when guarded. Place it in water or beside a ship deck',
  [7, 5, 7], { tier: 3, tags: ['boss', 'kraken', 'squid', 'sea', 'tentacle'], max: 2, props: { hp: { type: 'number', label: 'HP', default: 12, min: 4, max: 40, step: 1 }, reach: { type: 'number', label: 'Tentacle ring (m)', default: 5.5, min: 3, max: 12, step: 0.5 }, loot: LOOT('goal_star') } },
  (part, kit) => {
    const F = T(kit); const r = F.rigBase(3.4);
    const whirl = kit.group(); whirl.name = 'whirl'; r.root.add(whirl);
    for (let i = 0; i < 3; i++) { const t = kit.torus(2.4 + i * 0.7, 0.1, F.m(i % 2 ? 'glow' : C.foam)); t.geometry.translate(0, -(2.4 + i * 0.7) - 0.1, 0); t.rotation.x = Math.PI / 2; t.position.y = 0.15 + i * 0.03; t.castShadow = false; whirl.add(t); }
    const head = kit.group(); head.name = 'head'; r.inner.add(head);
    const mantle = kit.blob(1.9, C.purple, undefined, 1, 1.25, 1); head.add(mantle);
    const cap = kit.cone(1.2, 1.6, C.purple, 12); cap.position.y = 4.3; head.add(cap);
    for (const sx of [-1, 1]) { const fin = kit.blob(0.7, 0x6e45b0, undefined, 0.3, 1, 1); fin.position.set(sx * 1.3, 3.6, -0.2); fin.rotation.z = sx * 0.6; head.add(fin); }
    for (let i = 0; i < 9; i++) { const a = i * 0.8; const sp = kit.sphere(0.12 + (i % 3) * 0.05, 0xc89af0); sp.position.set(Math.sin(a) * 1.5, 2.2 + (i % 4) * 0.5, Math.cos(a) * 1.4); head.add(sp); }
    // great eye
    const eyeG = kit.group(); eyeG.position.set(0, 2.3, 1.62); head.add(eyeG);
    const white = ball(kit, 0.7, 0xfff6d8); white.scale.z = 0.5; eyeG.add(white);
    const eye = ball(kit, 0.42, 0xffc94a, { emissive: 0xffa000, emissiveIntensity: 0.2 }); eye.name = 'eye'; eye.position.z = 0.25; eye.scale.z = 0.4; eyeG.add(eye);
    const pupil = kit.box(0.12, 0.55, 0.05, 0x1a1020); pupil.name = 'pupil'; pupil.position.set(0, -0.27, 0.43); eyeG.add(pupil);
    const lid = kit.group(); lid.name = 'lid'; lid.position.y = 0.72; eyeG.add(lid);
    const lidM = ball(kit, 0.76, 0x9a6ae0); lidM.geometry.translate(0, -0.76, 0); lidM.scale.set(1, 1, 0.665); lid.add(lidM);
    const lash = kit.box(1.1, 0.08, 0.06, 0x3e2468); lash.position.set(0, -0.72, 0.512); lid.add(lash);
    const brow = kit.box(1.4, 0.2, 0.3, 0x3e2468); brow.position.set(0, -0.15, 0.25); brow.rotation.z = 0.12; lid.add(brow);
    // stubby front arms + beak
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const arm = kit.blob(0.45, 0x7a4ac6, undefined, 1, 0.6, 1.6); arm.position.set(Math.sin(a) * 1.7, 0.05, Math.cos(a) * 1.7); arm.rotation.y = a; head.add(arm); }
    const beak = kit.cone(0.3, 0.5, 0x3a2a24, 6); beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.0, 1.85); head.add(beak);
    const crown=kit.group();crown.position.y=5.36;head.add(crown);
    crown.add(kit.cyl(.51,.49,.24,F.m('brass'),16));
    const lip=kit.torus(.49,.044,F.m('brass'));
    lip.geometry.translate(0,-.534,0);lip.rotation.x=Math.PI/2;crown.add(lip);
    for(let i=0;i<5;i++){
      const angle=i/5*Math.PI*2,x=Math.sin(angle),z=Math.cos(angle);
      const tine=kit.cone(.148,.46,F.m('brass'),6);
      tine.position.set(x*.42,.18,z*.42);crown.add(tine);
      const pearl=ball(kit,.066,C.foam);
      pearl.position.set(x*.42,.632,z*.42);crown.add(pearl);
      const gem=ball(kit,.072,0x67e4e4,{emissive:0x36bccc,emissiveIntensity:.4});
      gem.position.set(x*.496,.117,z*.496);crown.add(gem);
    }
    return r.root;
  }, MaelstromKraken);

export const BOSSES = [brineBess, krakenTentacle, maelstromKraken];
