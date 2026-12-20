// champ enemies: toy-sports rivals (EnemyBase). Foam & vinyl athletes built by athlete() below.
// Goalie Glove, Linebacker Lug, Dodge Baller, Puck Pup, Referee Whistle, Tennis Turret, Sumo Bumper, Hurdle Hopper,
// Shuttle Birdie, Mascot Mob (splits), Cheer Pyramid, Zamboni Brute, Ping-Pong Paddle, Rival Striker (plays ball!),
// MINI-BOSS Coach Klaxon, BOSS The Grand Champion (multi-event gauntlet).
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf } from '../../parts/enemies_base.js';
import { alertMark, dizzyStars } from '../../parts/enemies_models.js';
import { C, F, ballMesh, foamFinger } from './models.js';
import { hype } from './hype.js';
import {dressCoach,dressChampion,poseCoach,poseChampion} from './contest.js';
import {drawPulse,pulseMesh,startPulse} from '../../play/pulseMesh.js';
import {getProjectile} from '../../systems/api.js';
import {arcVelocity,arenaPoint,floorDistance,floorMark,impactRing,strikeGuide,surfaceLine} from '../../parts/bossPath.js';
import {markedLob,trackLobs} from '../../parts/bossLobs.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const aimAt = (from, to, up = 0.15, out = new THREE.Vector3()) => out.set(to.x - from.x, 0, to.z - from.z).normalize().setY(up).normalize();
const lob = (from, to, speed, g, out = new THREE.Vector3()) => { const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, T = Math.max(0.5, d / speed); return out.set(dx / T, (to.y + 0.5 - from.y + 0.5 * g * T * T) / T, dz / T); };

// ------------------------------------------------------------------ models
function rig(kit, h, build) {
  const r = F(kit).rigBase(h);
  const res = build(r) || {}; if (res.g) r.inner.add(res.g);
  r.alert = alertMark(kit, h + 0.35); r.root.add(r.alert);
  r.dizzy = dizzyStars(kit, h + 0.1, 0.45); r.dizzy.visible = false; r.root.add(r.dizzy);
  r.root.userData.champ = res.refs || null;
  return r.root;
}
// chunky toy athlete. o: {h (total height), jersey, shorts, skin, w (width), helmet, cap, band, eyes, num (stripe colour)}
function athlete(kit, o = {}) {
  const f = F(kit); const g = kit.group(); const refs = { arms: [], legs: [], head: null };
  const h = o.h ?? 1.4, w = o.w ?? 0.5, legH = h * 0.32, bodyH = h * 0.4;
  for (const sx of [-1, 1]) {
    const lp = kit.group(); lp.position.set(sx * w * 0.24, legH, 0);
    const leg = kit.cyl(w * 0.13, w * 0.12, legH - 0.06, o.skin ?? C.skin, 8); leg.position.y = -legH + 0.06; lp.add(leg);
    const sock = kit.cyl(w * 0.135, w * 0.135, legH * 0.35, o.sock ?? C.chalk, 8); sock.position.y = -legH + 0.08; lp.add(sock);
    const shoe = kit.roundedBox(w * 0.3, 0.12, w * 0.45, 0.05, o.shoe ?? C.black); shoe.position.set(0, -legH, w * 0.06); lp.add(shoe);
    g.add(lp); refs.legs.push(lp);
  }
  const shorts = kit.roundedBox(w * 0.85, h * 0.12, w * 0.6, 0.06, o.shorts ?? C.navy); shorts.position.y = legH - 0.04; g.add(shorts);
  const body = kit.roundedBox(w, bodyH, w * 0.68, w * 0.22, o.jersey ?? C.track); body.position.y = legH + h * 0.05; g.add(body);
  const stripe = kit.box(w * 1.01, bodyH * 0.16, w * 0.69, o.num ?? C.chalk); stripe.position.y = legH + h * 0.05 + bodyH * 0.45; g.add(stripe);
  if (o.pads) for (const sx of [-1, 1]) { const p = kit.roundedBox(w * 0.45, w * 0.22, w * 0.7, 0.08, o.jersey ?? C.track); p.position.set(sx * w * 0.42, legH + h * 0.05 + bodyH - w * 0.08, 0); g.add(p); }
  const top = legH + h * 0.05 + bodyH;
  for (const sx of [-1, 1]) {
    const ap = kit.group(); ap.position.set(sx * (w * 0.56 + (o.pads ? 0.12 : 0)), top - 0.08, 0);
    const arm = kit.cyl(w * 0.1, w * 0.1, bodyH * 0.85, o.skin ?? C.skin, 8); arm.position.y = -bodyH * 0.85; ap.add(arm);
    const sl = kit.cyl(w * 0.12, w * 0.12, bodyH * 0.3, o.jersey ?? C.track, 8); sl.position.y = -bodyH * 0.3; ap.add(sl);
    const hand = kit.sphere(w * 0.13, o.glove ?? o.skin ?? C.skin); hand.position.y = -bodyH * 0.85 - w * 0.13; ap.add(hand);
    g.add(ap); refs.arms.push(ap);
  }
  const hp = kit.group(); hp.position.y = top; g.add(hp); refs.head = hp;
  const hr = o.headR ?? w * 0.42;
  const head = kit.sphere(hr, o.skin ?? C.skin); hp.add(head);
  const eyes = f.eyes(o.eyes ?? 'angry'); eyes.scale.setScalar(hr * 1.7); eyes.position.set(0, hr * 1.05, hr * 0.92); hp.add(eyes); refs.eyes = eyes;
  if (o.helmet) { const hm = kit.sphere(hr * 1.12, o.helmet); hm.scale.set(1, 0.9, 1.05); hm.position.y = hr * 0.15; hp.add(hm); const mask = kit.torus(hr * 0.7, 0.025, C.silver); mask.rotation.x = 0.2; mask.position.set(0, hr * 0.2, hr * 0.85); hp.add(mask); }
  if (o.cap) { const cp = kit.sphere(hr * 1.04, o.cap); cp.scale.set(1, 0.55, 1); cp.position.y = hr * 0.95; hp.add(cp); const bill = kit.roundedBox(hr * 1.2, 0.04, hr * 0.9, 0.02, o.cap); bill.position.set(0, hr * 1.4, hr * 0.85); hp.add(bill); }
  if (o.band) { const b = kit.cyl(hr * 1.02, hr * 1.02, hr * 0.25, o.band, 14); b.position.y = hr * 1.3; hp.add(b); }
  if (o.hair) { const hh = kit.blob(hr * 1.02, o.hair, undefined, 1, 0.6, 1); hh.position.y = hr * 1.0; hp.add(hh); }
  return { g, refs };
}
function animAthlete(refs, t, moving, rate = 10) {
  if (!refs) return;
  for (const [i, l] of refs.legs.entries()) l.rotation.x = Math.sin(t * rate + i * Math.PI) * 0.7 * moving;
  for (const [i, a] of refs.arms.entries()) if (!a.userData.hold) a.rotation.x = Math.sin(t * rate + i * Math.PI + Math.PI) * 0.6 * moving;
}

// ------------------------------------------------------------------ base: champ rival (hp, alerts, hype on defeat, sport anim)
class Rival extends EnemyBase {
  constructor(part, ctx, o) { super(part, ctx, { stompable: true, contactDamage: 1, ...o }); this.hp = o.hp ?? 1; this.maxHp = this.hp; this.refs = this.object3D.userData.champ || this.rig?.root?.userData?.champ || null; this.cd = rnd(0.8, 1.8); this.stunT = 0; }
  stun(t = 2) { this.stunT = Math.max(this.stunT, t); if (this.rig.dizzy) this.rig.dizzy.visible = true; }
  stunStep(dt) { if (this.stunT <= 0) return false; this.stunT -= dt; this.stopH(dt); if (this.stunT <= 0 && this.rig.dizzy) this.rig.dizzy.visible = false; return true; }
  onTouch(player) { if (this.stunT > 0) return; if (this.contactDamage > 0) this.hurtPlayer(this.contactDamage); }
  afterPhysics(dt) { this._wall = !!this.wallHit(dt); } // wallHit only meaningful after the physics step; think() reads the flag
  moving() { const v = this.body.vel; return Math.min(1, Math.hypot(v.x, v.z) / 4); }
  animate(dt) { animAthlete(this.refs, this.t, this.moving(), 11); if (this.refs?.eyes) this.eyeAnim(this.refs.eyes); }
  fire(id, dir, from = this.center().addScaledVector(fwd(this.yaw, v4), 0.6)) { return safe(() => this.ctx.combat.fire(id, { from, dir, owner: this })); }
  roam(dt, r = 5, sp = 1.6) { if (this.pos.distanceTo(this.home) > r) { v2.copy(this.home).sub(this.pos); this.turnToward(yawOf(v2.x, v2.z), 4, dt); this.walk(sp); } else if (Math.sin(this.t * 0.6) > 0.3) { this.turnToward(this.homeYaw + Math.sin(this.t * 0.31) * 2.5, 2, dt); if (!this.ledgeAhead(0.4)) this.walk(sp); else this.stopH(dt); } else this.stopH(dt); }
}
const def = (id, label, description, o) => ({ id, category: 'enemies', franchise: 'champ', label, description, size: o.size ?? [1, 1.5, 1], scaleMode: 'uniform', tier: o.tier ?? 0,
  tags: ['sports', 'champ', ...(o.tags || [])], props: o.props ?? {}, buildMesh: o.buildMesh, create: o.create });

// ================================================================== 1. Goalie Glove (blocks + catches + returns balls)
class GoalieGlove extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.6, height: 1.3, hp: 3, gravity: 0, contactDamage: 1 }); this.flightHeight = 0.6; this.slapT = 0; }
  think(dt) {
    if (this.stunStep(dt)) { this.body.vel.y = ((this.home.y + this.flightHeight) - 0.4 - this.pos.y) * 4; return; }
    const d = this.toPlayer(v1); this.turnToPlayer(5, dt);
    const side = Math.sin(this.t * 1.3) * 2.6; v2.set(this.home.x + Math.cos(this.homeYaw) * side, 0, this.home.z - Math.sin(this.homeYaw) * side);
    if (this.slapT > 0) { this.slapT -= dt; this.walk(this.slapT > 0.25 ? 9 : 0); }
    else { this.body.vel.x = (v2.x - this.pos.x) * 3; this.body.vel.z = (v2.z - this.pos.z) * 3; if (d < 3.2 && (this.cd -= dt) <= 0) { this.cd = 1.6; this.slapT = 0.5; this.showAlert(0.4); this.sfx('whoosh'); } }
    this.body.vel.y = ((this.home.y + this.flightHeight) + Math.sin(this.t * 2.2) * 0.2 - this.pos.y) * 5;
    // catch balls that fly into the glove and fire them straight back
    for (const e of this.nearbyActors(1.6)) if (e.isProp && !e.carriedBy && e.body && e.body.vel.lengthSq() > 16 && (e.lastTouch === 'player' || e.lastTouch === this.ctx.player)) {
      e.body.vel.set(0, 0, 0); e.setPose?.(this.home.clone().setY(this.home.y + 0.4)); this.poke(0.5); this.sfx('kick', { pitch: 0.7 }); safe(() => this.ctx.game.toast('SAVED!'));
      const p = this.plr(); if (p) this.fire('champ_dodge_shot', aimAt(this.center(), p.pos, 0.2, v3));
    }
  }
  animate(dt) { const s = this.slapT > 0 ? 1.25 : 1; this.rig.inner.scale.set(s, s, s); this.rig.spin.rotation.z = Math.sin(this.t * 3) * 0.12; }
}
export const goalieGlove = def('champ_goalie_glove', 'Goalie Glove', 'Giant floating keeper glove: patrols side to side, slaps you, and CATCHES balls you kick at it (then fires them back). Hit it 3 times or stomp it.', {
  size: [1.3, 1.6, 0.8], tags: ['goalie', 'soccer', 'flying'],
  buildMesh: (part, kit) => rig(kit, 1.6, () => { const g = kit.group(); const palm = kit.roundedBox(1.0, 1.0, 0.4, 0.18, C.lime); palm.position.y = 0.3; g.add(palm); for (let i = 0; i < 4; i++) { const fg = kit.capsule ? kit.capsule(0.11, 0.35, C.lime) : kit.cyl(0.11, 0.11, 0.5, C.lime, 8); fg.position.set(-0.36 + i * 0.24, 1.2, 0); g.add(fg); } const th = kit.cyl(0.12, 0.12, 0.45, C.lime, 8); th.rotation.z = 1.0; th.position.set(0.55, 0.65, 0); g.add(th); const cuff = kit.roundedBox(0.8, 0.3, 0.42, 0.1, C.black); cuff.position.y = 0.05; g.add(cuff); const strap = kit.box(0.82, 0.1, 0.44, C.track); strap.position.y = 0.14; g.add(strap); const e = F(kit).eyes('angry'); e.scale.setScalar(0.6); e.position.set(0, 0.8, 0.21); g.add(e); return { g }; }),
  create: (p, c) => new GoalieGlove(p, c) });

// ================================================================== 2. Linebacker Lug (charges, dazed on walls)
class Linebacker extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.6, height: 1.7, hp: 3 }); this.heavy = true; }
  think(dt) {
    if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1);
    switch (this.state) {
      case 'idle': this.roam(dt, 4, 1.4); if (d < 10) { this.setState('set'); this.showAlert(); this.sfx('whistle', { pitch: 0.8, volume: 0.5 }); } break;
      case 'set': this.stopH(dt); this.turnToPlayer(6, dt); this.rig.spin.rotation.x = 0.3; if (this.stateT > 0.8) { this.setState('rush'); this.sfx('gallop'); } break;
      case 'rush': this.walk(10); if (this.stateT > 0.3 && this._wall) { this.rig.spin.rotation.x = 0; this.stun(2.2); this.shake(0.3, 250); this.sfx('stomp'); this.fx('star', this.center(), { count: 6 }); this.setState('idle'); } else if (this.stateT > 1.2 || this.ledgeAhead(0.6)) { this.rig.spin.rotation.x = 0; this.setState('cool'); } break;
      default: this.stopH(dt); if (this.stateT > 1) this.setState(d < 10 ? 'set' : 'idle');
    }
  }
  onTouch() { if (this.stunT > 0) return; if (this.state === 'rush') { this.hurtPlayer(1, 2.2); this.setState('cool'); } else this.hurtPlayer(1); }
}
export const linebacker = def('champ_linebacker_lug', 'Linebacker Lug', 'Padded football bruiser: crouches, then TACKLES in a straight line. Dodge so he hits a wall and gets dazed.', {
  size: [1.4, 1.9, 1.2], tags: ['football', 'charger'],
  buildMesh: (part, kit) => rig(kit, 1.9, () => athlete(kit, { h: 1.75, w: 0.85, jersey: C.navy, num: C.gold, shorts: C.chalk, helmet: C.navy, pads: true, eyes: 'angry' })),
  create: (p, c) => new Linebacker(p, c) });

// Keep the actual projectile speed while refining the time to a point
// on the target's local upright axis. The force rotates along the arc.
function contestThrow(owner,id,from,target){
  const rec=getProjectile(id);if(!rec?.speed)return null;
  let time=Math.max(.05,target.distanceTo(from)/rec.speed),v;
  for(let i=0;i<3;i++){
    v=arcVelocity(owner,rec,from,target,time);
    time*=v.length()/rec.speed;
  }
  return owner.fire(id,v.normalize(),from);
}

// ================================================================== 3. Dodge Baller (throws dodgeballs, keeps distance)
class DodgeBaller extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.4, height: 1.4, hp: 2 }); }
  think(dt) {
    if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1);
    if (d > 16) { this.roam(dt); return; }
    this.turnToPlayer(6, dt);
    if (d < 5 && !this.ledgeAhead(0.5)) { this.walk(-2.5); } else if (d > 10) this.walk(2.5); else this.stopH(dt);
    if (this.refs) this.refs.arms[1].userData.hold = this.cd < 0.5;
    if (this.refs && this.cd < 0.5) this.refs.arms[1].rotation.x = -2.6;
    if((this.cd-=dt)<=0){
      this.cd=rnd(1.4,2.2);
      const p=this.plr();
      if(p){
        const from=this.center().setY(this.pos.y+1.4*this.sc);
        const h=Math.min(.8,(p.body?.height??1.6)*.5);
        const target=this.ctx.worldRef?.gravity?.aimPoint(p,h,new THREE.Vector3())??p.pos.clone().setY(p.pos.y+h);
        contestThrow(this,'champ_dodge_shot',from,target);
        this.sfx('swing');
      }
    }
  }
}
export const dodgeBaller = def('champ_dodge_baller', 'Dodge Baller', 'Lobs squishy dodgeballs from range and backs away if you get close.', {
  size: [0.9, 1.5, 0.8], tags: ['dodgeball', 'thrower'],
  buildMesh: (part, kit) => rig(kit, 1.5, () => { const a = athlete(kit, { h: 1.35, w: 0.55, jersey: C.purple, num: C.yellow, shorts: C.black, band: C.track, hair: C.brown }); const b = ballMesh(kit, 'dodge', 0.22); b.position.set(0.3, 1.25, 0.15); a.g.add(b); return a; }),
  create: (p, c) => new DodgeBaller(p, c) });

// ================================================================== 4. Puck Pup (zig-zag slider)
class PuckPup extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.38, height: 0.5, hp: 1 }); this.zig = 1; }
  think(dt) {
    if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1);
    if (d < 12) { this.turnToward(yawOf(v1.x, v1.z) + this.zig * 0.6, 7, dt); if ((this.cd -= dt) <= 0) { this.cd = 0.6; this.zig *= -1; this.sfx('whoosh', { pitch: 1.8, volume: 0.3 }); } if (!this.ledgeAhead(0.4)) this.walk(7.5); else this.stopH(dt); }
    else this.roam(dt, 4, 2);
  }
  animate(dt) { this.rig.spin.rotation.y += dt * 8; const tail = this.refs?.tail; if (tail) tail.rotation.y = Math.sin(this.t * 18) * 0.5; }
}
export const puckPup = def('champ_puck_pup', 'Puck Pup', 'A hockey puck with puppy ears that zig-zags at you on its belly. Stomp it!', {
  size: [0.9, 0.6, 0.9], tags: ['hockey', 'ice', 'fast'],
  buildMesh: (part, kit) => rig(kit, 0.6, () => { const g = kit.group(); const d = kit.cyl(0.38, 0.38, 0.3, C.black, 18); g.add(d); const rim = kit.cyl(0.39, 0.39, 0.06, C.track, 18); rim.position.y = 0.12; g.add(rim); for (const sx of [-1, 1]) { const ear = kit.blob(0.1, C.brown, undefined, 0.6, 1.4, 0.4); ear.position.set(sx * 0.2, 0.28, 0.12); ear.rotation.z = sx * 0.4; g.add(ear); } const e = F(kit).eyes('round'); e.scale.setScalar(0.4); e.position.set(0, 0.2, 0.36); g.add(e); const nose = kit.sphere(0.05, C.pink); nose.position.set(0, 0.08, 0.4); g.add(nose); const tail = kit.group(); tail.position.set(0, 0.2, -0.36); const tl = kit.cone(0.05, 0.2, C.brown, 6); tl.rotation.x = -2.2; tail.add(tl); g.add(tail); return { g, refs: { tail } }; }),
  create: (p, c) => new PuckPup(p, c) });

// ================================================================== 5. Referee Whistle (homing whistle notes, red-card dash)
class Referee extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.42, height: 1.5, hp: 2 }); }
  think(dt) {
    if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1);
    if (d > 14) { this.roam(dt, 5, 1.8); return; }
    this.turnToPlayer(5, dt); if (d > 6 && !this.ledgeAhead(0.5)) this.walk(2.2); else this.stopH(dt);
    if ((this.cd -= dt) <= 0) { this.cd = rnd(2, 2.8); this.showAlert(0.4); this.sfx('whistle'); for (const a of [-0.3, 0, 0.3]) { v3.set(Math.sin(this.yaw + a), 0.08, Math.cos(this.yaw + a)); this.fire('champ_whistle_note', v3.clone(), this.center().setY(this.pos.y + 1.3)); } }
  }
}
export const referee = def('champ_referee_whistle', 'Referee Whistle', 'Stripy ref who blows a fan of homing whistle notes (they zap!). Jump over or swat them.', {
  size: [0.9, 1.6, 0.8], tags: ['referee', 'shooter'],
  buildMesh: (part, kit) => rig(kit, 1.6, () => { const a = athlete(kit, { h: 1.45, w: 0.55, jersey: C.chalk, num: C.black, shorts: C.black, cap: C.black, eyes: 'angry' }); for (let i = 0; i < 3; i++) { const s = kit.box(0.56, 0.06, 0.38, C.black); s.position.y = 0.62 + i * 0.13; a.g.add(s); } const w = kit.cyl(0.04, 0.04, 0.14, C.silver, 8); w.rotation.x = Math.PI / 2; a.refs.head.add(w); w.position.set(0, 0.12, 0.26); const card = kit.box(0.16, 0.22, 0.02, C.red); card.position.set(-0.36, 0.55, 0.15); a.g.add(card); return a; }),
  create: (p, c) => new Referee(p, c) });

// ================================================================== 6. Tennis Turret (stationary ball machine: reflect its shots!)
class TennisTurret extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.55, height: 1.3, hp: 2, gravity: 30 }); this.burst = 0; }
  think(dt) {
    this.stopH(dt); if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1); if (d > 18) return; this.turnToPlayer(3, dt);
    if ((this.cd -= dt) <= 0) { if (this.burst <= 0) this.burst = 3; this.burst--; this.cd = this.burst > 0 ? 0.35 : 2.4; const p = this.plr(); if (p) { this.fire('champ_tennis_shot', aimAt(this.center(), p.pos, 0.12 + d * 0.012, v3), this.center().setY(this.pos.y + 0.95).addScaledVector(fwd(this.yaw, v2), 0.6)); this.sfx('shoot', { pitch: 1.5 }); this.poke(-0.2); } }
  }
  animate() {}
}
export const tennisTurret = def('champ_tennis_turret', 'Tennis Turret', 'Ball machine that serves bursts of 3 fuzzy shots. Return them with a Tennis Racket to break it!', {
  size: [1.1, 1.4, 1.1], tags: ['tennis', 'turret', 'shooter'],
  buildMesh: (part, kit) => rig(kit, 1.4, () => { const g = kit.group(); const base = kit.roundedBox(1.0, 0.5, 0.9, 0.12, C.teal); g.add(base); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = kit.cyl(0.1, 0.1, 0.06, C.black, 10); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.52, 0.1, sz * 0.3); g.add(w); } const hop = kit.cyl(0.42, 0.28, 0.4, C.chalk, 14, { transparent: true, opacity: 0.7 }); hop.position.y = 0.5; g.add(hop); for (let i = 0; i < 5; i++) { const b = ballMesh(kit, 'tennis', 0.1); b.position.set(Math.sin(i * 2) * 0.2, 0.62 + (i % 2) * 0.1, Math.cos(i * 2) * 0.2); g.add(b); } const barrel = kit.cyl(0.13, 0.15, 0.6, C.navy, 12); barrel.rotation.x = Math.PI / 2 - 0.2; barrel.position.set(0, 0.85, 0.35); g.add(barrel); const e = F(kit).eyes('visor'); e.scale.setScalar(0.6); e.position.set(0, 0.32, 0.46); g.add(e); return { g }; }),
  create: (p, c) => { const t = new TennisTurret(p, c); t.resist = { blunt: 0.5 }; t.weak = { ball: 2 }; return t; } });

// ================================================================== 7. Sumo Bumper (belly bump, front-proof)
class Sumo extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.85, height: 1.6, hp: 3 }); this.heavy = true; this.stompWindow = 0.4; }
  think(dt) {
    if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1);
    if (d < 9) { this.turnToPlayer(3, dt); if (this.stateT > 0.6 && d < 2.6 && this.state !== 'bump') { this.setState('bump'); this.poke(0.6); this.sfx('stomp', { pitch: 0.7 }); } if (this.state === 'bump') { this.walk(this.stateT < 0.25 ? 7 : 0); if (this.stateT > 0.8) this.setState('push'); } else { this.walk(1.8); if (this.state !== 'push') this.setState('push'); } }
    else { this.roam(dt, 3, 1.2); if (this.state !== 'idle') this.setState('idle'); }
  }
  onTouch(player) { if (this.stunT > 0) return; const p = this.plr(); if (!p) return; v2.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize(); if (this.state === 'bump') this.hurtPlayer(1, 2.4); else safe(() => p.addExternalVelocity({ x: v2.x * 9, y: 4, z: v2.z * 9 })); this.poke(0.4); }
  onHit(hit, ctx) { if (!hit) return; if (hit.from?.pos && ['slash', 'blunt', 'ball', 'pierce', 'shot'].includes(hit.kind)) { v2.set(hit.from.pos.x - this.pos.x, 0, hit.from.pos.z - this.pos.z).normalize(); if (v2.dot(fwd(this.yaw, v3)) > 0.4) { this.poke(0.5); this.sfx('bounce', { pitch: 0.6 }); return false; } } return super.onHit(hit, ctx); }
  animate(dt) { animAthlete(this.refs, this.t, this.moving(), 6); const s = this.state === 'bump' ? 1 + Math.sin(this.stateT * 20) * 0.06 : 1; this.rig.inner.scale.set(s, 1, s); }
}
export const sumo = def('champ_sumo_bumper', 'Sumo Bumper', 'Round foam sumo: belly-bumps you across the ring. Its tummy shrugs off hits: strike from behind or stomp.', {
  size: [1.8, 1.7, 1.6], tags: ['sumo', 'heavy', 'knockback'],
  buildMesh: (part, kit) => rig(kit, 1.7, () => { const g = kit.group(); const refs = { arms: [], legs: [] }; const belly = kit.blob(0.8, C.skin, undefined, 1.05, 0.9, 0.95); belly.position.y = 0.25; g.add(belly); const belt = kit.cyl(0.84, 0.84, 0.25, C.purple, 18); belt.position.y = 0.45; g.add(belt); const knot = kit.roundedBox(0.3, 0.3, 0.12, 0.05, C.purple); knot.position.set(0, 0.42, 0.8); g.add(knot); const head = kit.sphere(0.32, C.skin); head.position.y = 1.55; g.add(head); const bun = kit.sphere(0.13, C.black); bun.position.set(0, 2.1, -0.1); g.add(bun); const hair = kit.blob(0.33, C.black, undefined, 1, 0.5, 1); hair.position.y = 1.8; g.add(hair); const e = F(kit).eyes('angry'); e.scale.setScalar(0.5); e.position.set(0, 1.85, 0.29); g.add(e); refs.eyes = e; for (const sx of [-1, 1]) { const ap = kit.group(); ap.position.set(sx * 0.85, 1.1, 0); const arm = kit.cyl(0.16, 0.14, 0.6, C.skin, 8); arm.position.y = -0.6; ap.add(arm); g.add(ap); refs.arms.push(ap); const lp = kit.group(); lp.position.set(sx * 0.4, 0.35, 0); const leg = kit.cyl(0.2, 0.22, 0.35, C.skin, 8); leg.position.y = -0.35; lp.add(leg); g.add(lp); refs.legs.push(lp); } return { g, refs }; }),
  create: (p, c) => new Sumo(p, c) });

// ================================================================== 8. Hurdle Hopper (bounds over in arcs, rolls hurdles)
class HurdleHopper extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.4, height: 1.4, hp: 2 }); }
  think(dt) {
    if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1);
    if (d > 15) { this.roam(dt); return; }
    this.turnToPlayer(4, dt);
    if (this.body.grounded) { this.stopH(dt, 20); if ((this.cd -= dt) <= 0) { this.cd = rnd(0.9, 1.4); if (d > 6 && Math.random() < 0.45) { this.fire('champ_hurdle_roll', fwd(this.yaw, v3).clone().setY(0.1), this.pos.clone().setY(this.pos.y + 0.6).addScaledVector(fwd(this.yaw, v2), 0.8)); this.sfx('swing', { pitch: 0.8 }); } else { this.walk(Math.min(8, d * 1.3)); this.body.vel.y = 11; this.body.grounded = false; this.sfx('jump', { pitch: 1.3 }); } } }
  }
  animate() { animAthlete(this.refs, this.t, this.body.grounded ? 0 : 1, 6); if (this.refs && !this.body.grounded) { this.refs.legs[0].rotation.x = -1.2; this.refs.legs[1].rotation.x = 0.8; } }
}
export const hurdleHopper = def('champ_hurdle_hopper', 'Hurdle Hopper', 'Track star that bounds at you in big leaps and rolls tumbling hurdles along the ground. Jump them!', {
  size: [0.8, 1.5, 0.8], tags: ['athletics', 'jumper'],
  buildMesh: (part, kit) => rig(kit, 1.5, () => athlete(kit, { h: 1.4, w: 0.5, jersey: C.yellow, num: C.track, shorts: C.track, band: C.foam, eyes: 'angry', hair: C.black })),
  create: (p, c) => new HurdleHopper(p, c) });

// ================================================================== 9. Shuttle Birdie (floaty swooper)
class Birdie extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.4, height: 0.8, hp: 1, gravity: 0 }); this.flightHeight = 3.5; }
  think(dt) {
    if (this.stunT > 0) { this.stunT -= dt; this.body.vel.set(0, -3, 0); if (this.stunT <= 0 && this.rig.dizzy) this.rig.dizzy.visible = false; return; }
    const p = this.plr(); const d = this.toPlayer(v1);
    if (this.state === 'swoop') { if (this.stateT > 1.4 || this.body.grounded) this.setState('climb'); return; }
    const ty = this.state === 'climb' || d > 14 ? (this.home.y + this.flightHeight) : (this.home.y + this.flightHeight);
    this.body.vel.y = (ty - this.pos.y) * 2;
    if (d < 14) { this.turnToPlayer(3, dt); this.walk(d > 4 ? 3 : 0.5); if ((this.cd -= dt) <= 0 && p) { this.cd = rnd(2.2, 3.2); this.setState('swoop'); this.showAlert(0.4); this.sfx('whoosh'); const T = 1; this.body.vel.set((p.pos.x - this.pos.x) / T, (p.pos.y + 0.5 - this.pos.y) / T, (p.pos.z - this.pos.z) / T); } }
    else { this.turnToward(this.yaw + 0.8, 1, dt); this.walk(2); }
  }
  onStomp(player, ctx) { this.bouncePlayer(13); this.die('squash'); }
  animate() { this.rig.spin.rotation.y += 0.05 + (this.state === 'swoop' ? 0.25 : 0); this.rig.spin.rotation.x = this.state === 'swoop' ? 0.6 : 0; }
}
export const shuttleBirdie = def('champ_shuttle_birdie', 'Shuttle Birdie', 'Feathery shuttlecock that circles overhead and dive-bombs you. Bop it out of the air!', {
  size: [0.9, 1, 0.9], tags: ['badminton', 'flying'],
  buildMesh: (part, kit) => rig(kit, 1.0, () => { const g = kit.group(); const cork = kit.sphere(0.22, C.chalk); g.add(cork); const band = kit.cyl(0.23, 0.23, 0.08, C.track, 14); band.position.y = 0.2; g.add(band); const sk = kit.cone(0.45, 0.6, C.net, 12, { transparent: true, opacity: 0.85 }); sk.rotation.x = Math.PI; sk.position.y = 0.95; g.add(sk); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const q = kit.cyl(0.015, 0.015, 0.62, C.silver, 4); q.position.set(Math.sin(a) * 0.3, 0.3, Math.cos(a) * 0.3); q.rotation.set(Math.cos(a) * -0.5, 0, Math.sin(a) * 0.5); g.add(q); } const e = F(kit).eyes('angry'); e.scale.setScalar(0.38); e.position.set(0, 0.17, 0.2); g.add(e); return { g }; }),
  create: (p, c) => new Birdie(p, c) });

// ================================================================== 10. Mascot Mob (splits into minis)
class Mascot extends Rival {
  constructor(p, c) { const mini = !!p.props?.mini; super(p, c, { radius: mini ? 0.35 : 0.6, height: mini ? 0.9 : 1.6, hp: mini ? 1 : 2 }); this.mini = mini; this.dance = rnd(0, 6); }
  think(dt) {
    if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1);
    if (d < 11) { this.turnToPlayer(6, dt); if (!this.ledgeAhead(0.4)) this.walk(this.mini ? 4.6 : 3.2); else this.stopH(dt); if (this.body.grounded && Math.random() < dt * 0.8) { this.body.vel.y = 7; this.body.grounded = false; } }
    else { this.stopH(dt); this.rig.spin.rotation.y = Math.sin(this.t * 3 + this.dance) * 0.6; }
  }
  onDeath(style, hit) { if (this.mini) return; for (const s of [-1, 1]) safe(() => { const e = this.ctx.spawn('champ_mascot_mob', { pos: [this.pos.x + s * 0.8, this.pos.y + 0.5, this.pos.z], yawRad: this.yaw, props: { mini: true } }); if (e?.body) { e.body.vel.set(s * 4, 7, 0); } }); }
}
export const mascotMob = def('champ_mascot_mob', 'Mascot Mob', 'Fuzzy team mascot that dances, then rushes you in hops. Pop it and it splits into two mini mascots!', {
  size: [1.2, 1.7, 1.1], tags: ['mascot', 'splitter'], props: { mini: { type: 'bool', label: 'Mini', default: false } },
  buildMesh: (part, kit) => { const mini = !!part?.props?.mini; const s = mini ? 0.55 : 1; return rig(kit, 1.7 * s, () => { const g = kit.group(); g.scale.setScalar(s); const body = kit.blob(0.6, C.orange, undefined, 1, 1.1, 0.9); g.add(body); const tum = kit.blob(0.42, C.yellow, undefined, 1, 1, 0.5); tum.position.set(0, 0.15, 0.35); g.add(tum); const head = kit.sphere(0.45, C.orange); head.position.y = 1.15; g.add(head); for (const sx of [-1, 1]) { const ear = kit.cone(0.16, 0.36, C.orange, 8); ear.position.set(sx * 0.3, 1.85, 0); ear.rotation.z = -sx * 0.4; g.add(ear); const arm = kit.blob(0.15, C.orange, undefined, 1, 2.2, 1); arm.position.set(sx * 0.66, 0.6, 0.1); arm.rotation.z = -sx * 0.7; g.add(arm); const ff = foamFinger(kit, 0.75, sx < 0 ? C.foam : C.track); ff.position.set(sx * 0.9, 0.8, 0.12); g.add(ff); } const e = F(kit).eyes('round'); e.scale.setScalar(0.75); e.position.set(0, 1.45, 0.4); g.add(e); const smile = kit.torus(0.14, 0.03, C.black); smile.rotation.x = Math.PI; smile.scale.y = 0.6; smile.position.set(0, 1.42, 0.43); g.add(smile); return { g }; }); },
  create: (p, c) => new Mascot(p, c) });

// ================================================================== 11. Cheer Pyramid (stack of 6; topples tier by tier)
class CheerPyramid extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.9, height: 2.4, hp: 3 }); this.heavy = true; this.tiers = this.object3D.getObjectByName ? [1, 2].map((i) => this.object3D.getObjectByName('tier' + i)) : []; }
  think(dt) {
    this.stopH(dt); if (this.stunStep(dt)) return;
    const d = this.toPlayer(v1); if (d > 16) return; this.turnToPlayer(2, dt);
    if ((this.cd -= dt) <= 0) { this.cd = rnd(1.6, 2.4); const p = this.plr(); if (p) { const from = this.center().setY(this.pos.y + this.hp * 0.7 + 0.4); this.fire('champ_confetti_shot', lob(from, p.pos, 12, 12, v3).normalize(), from); this.sfx('cheer', { volume: 0.4, pitch: 1.3 }); } }
  }
  onDamaged(hit, dmg, ctx) { super.onDamaged(hit, dmg, ctx); const t = this.tiers[Math.max(0, Math.min(1, Math.ceil(this.hp) - 1))]; if (t) { t.visible = false; this.fx('confetti', this.center().setY(this.pos.y + 2), { count: 20 }); } this.body.height = Math.max(0.9, this.hp * 0.8); }
  animate() { const s = Math.sin(this.t * 8) * 0.04; this.rig.inner.rotation.z = s; }
}
export const cheerPyramid = def('champ_cheer_pyramid', 'Cheer Pyramid', 'Six cheerleaders stacked in a pyramid tossing confetti bombs. Knock tiers off (3 hits) or stomp the top.', {
  size: [2, 2.6, 1.2], tier: 1, tags: ['cheer', 'stack', 'thrower'],
  buildMesh: (part, kit) => rig(kit, 2.6, () => { const g = kit.group(); const cols = [C.track, C.foam, C.gold]; const mk = (x, y) => { const a = athlete(kit, { h: 0.85, w: 0.36, jersey: cols[(x * 2 + y) % 3 | 0] ?? C.track, num: C.chalk, shorts: C.chalk, hair: C.yellow, eyes: 'round' }); a.g.position.set(x, y, 0); return a.g; }; for (const x of [-0.6, 0, 0.6]) g.add(mk(x, 0)); const t1 = kit.group(); t1.name = 'tier1'; for (const x of [-0.3, 0.3]) t1.add(mk(x, 0.82)); g.add(t1); const t2 = kit.group(); t2.name = 'tier2'; t2.add(mk(0, 1.64)); const pp = kit.sphere(0.14, C.gold); pp.position.set(0.25, 2.4, 0.1); t2.add(pp); g.add(t2); return { g }; }),
  create: (p, c) => new CheerPyramid(p, c) });

// ================================================================== 12. Zamboni Brute (patrolling ice truck)
class Zamboni extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.95, height: 1.6, hp: 4, stompable: true }); this.heavy = true; this.dir = 1; this.span = Math.max(2, +(p.props?.patrol ?? 6)); this.resist = { slash: 0.5, ball: 0.5, shot: 0.5 }; }
  think(dt) {
    if (this.stunStep(dt)) return;
    v2.set(Math.sin(this.homeYaw), 0, Math.cos(this.homeYaw)); const along = (this.pos.x - this.home.x) * v2.x + (this.pos.z - this.home.z) * v2.z;
    this.flipT = (this.flipT || 0) - dt;
    if ((along > this.span && this.dir > 0) || (along < -this.span && this.dir < 0) || (this.flipT <= 0 && (this._wall || this.ledgeAhead(0.8)))) { this.dir *= -1; this.flipT = 1.2; this.sfx('engine', { pitch: 0.6, volume: 0.5 }); }
    this.turnToward(this.homeYaw + (this.dir > 0 ? 0 : Math.PI), 3, dt); this.walk(3.8);
    if ((this.cd -= dt) <= 0) { this.cd = 0.15; this.fx('ice', this.pos.clone().addScaledVector(fwd(this.yaw, v3), -1.1).setY(this.pos.y + 0.1), { count: 1 }); }
  }
  onTouch() { this.hurtPlayer(1, 1.6); }
  animate() { const b = this.refs?.brush; if (b) b.rotation.x += 0.3; }
}
export const zamboni = def('champ_zamboni_brute', 'Zamboni Brute', 'Grumpy ice-resurfacing truck that plows back and forth (prop patrol). Stomp the driver\'s seat or bash it 4 times.', {
  size: [1.8, 1.8, 2.6], tier: 1, tags: ['ice', 'vehicle', 'patrol'], props: { patrol: { type: 'number', label: 'Patrol', default: 6, min: 2, max: 20, step: 1 } },
  buildMesh: (part, kit) => rig(kit, 1.8, () => { const g = kit.group(); const f = F(kit); const body = f.panel(1.6, 0.9, 2.4, 'foam', 0.18); body.position.y = 0.2; g.add(body); const tank = kit.roundedBox(1.4, 0.6, 1.0, 0.12, C.chalk); tank.position.set(0, 1.1, -0.6); g.add(tank); const seat = kit.roundedBox(0.6, 0.2, 0.5, 0.06, C.black); seat.position.set(0, 1.1, 0.4); g.add(seat); const drv = athlete(kit, { h: 0.9, w: 0.42, jersey: C.track, cap: C.track, eyes: 'angry' }); drv.g.position.set(0, 0.95, 0.4); g.add(drv.g); for (const sx of [-1, 1]) for (const sz of [-0.8, 0.8]) { const w = kit.cyl(0.25, 0.25, 0.2, C.black, 12); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.82 + 0.1, 0.22, sz); g.add(w); } const brush = kit.group(); brush.position.set(0, 0.2, -1.3); const br = kit.cyl(0.2, 0.2, 1.5, C.yellow, 10); br.rotation.z = Math.PI / 2; br.position.x = 0.75; brush.add(br); g.add(brush); const e = f.eyes('angry'); e.scale.setScalar(0.7); e.position.set(0, 0.75, 1.21); g.add(e); const lamp = kit.sphere(0.1, C.gold, { emissive: C.gold }); lamp.position.set(0, 1.5, -0.6); g.add(lamp); return { g, refs: { brush } }; }),
  create: (p, c) => new Zamboni(p, c) });

// ================================================================== 13. Ping-Pong Paddle (volleys; only its own returned ball hurts it)
class Paddle extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.55, height: 1.4, hp: 2, gravity: 0 }); this.flightHeight = 0.4; this.resist = { slash: 0.25, blunt: 0.25, pierce: 0.25 }; this.weak = { ball: 2 }; }
  think(dt) {
    if (this.stunStep(dt)) return;
    this.body.vel.y = ((this.home.y + this.flightHeight) + Math.sin(this.t * 2) * 0.25 - this.pos.y) * 4;
    const d = this.toPlayer(v1); if (d > 16) { this.stopH(dt); return; }
    this.turnToPlayer(4, dt); const side = Math.sin(this.t * 0.9) * 2; this.body.vel.x = (this.home.x + Math.cos(this.yaw) * side - this.pos.x) * 2; this.body.vel.z = (this.home.z - Math.sin(this.yaw) * side - this.pos.z) * 2;
    if ((this.cd -= dt) <= 0) { this.cd = rnd(1.3, 1.9); this.swing = 0.3; const p = this.plr(); if (p) { this.fire('champ_pingpong_shot', aimAt(this.center(), p.pos, 0.05, v3)); this.sfx('kick', { pitch: 2 }); } }
  }
  animate(dt) { this.swing = Math.max(0, (this.swing ?? 0) - dt); this.rig.spin.rotation.y = this.swing > 0 ? Math.sin((this.swing / 0.3) * Math.PI) * 0.9 : 0; }
}
export const paddle = def('champ_pingpong_paddle', 'Ping-Pong Paddle', 'Hovering paddle that volleys ping-pong balls. Weapons barely dent it: smack its own ball back (racket, bat) to win the rally!', {
  size: [1, 1.6, 0.4], tier: 1, tags: ['pingpong', 'shooter', 'flying'],
  buildMesh: (part, kit) => rig(kit, 1.6, () => { const g = kit.group(); const face = kit.cyl(0.5, 0.5, 0.08, C.red, 22); face.rotation.x = Math.PI / 2; face.position.y = 0.9; g.add(face); const back = kit.cyl(0.5, 0.5, 0.04, C.black, 22); back.rotation.x = Math.PI / 2; back.position.set(0, 0.9, -0.06); g.add(back); const h = kit.roundedBox(0.14, 0.5, 0.12, 0.04, C.wood); h.position.y = 0.0; g.add(h); const e = F(kit).eyes('angry'); e.scale.setScalar(0.6); e.position.set(0, 1.3, 0.06); g.add(e); return { g }; }),
  create: (p, c) => new Paddle(p, c) });

// ================================================================== 14. Rival Striker (chases balls and shoots at goals)
class Striker extends Rival {
  constructor(p, c) { super(p, c, { radius: 0.42, height: 1.4, hp: 2, contactDamage: 0 }); this.team = p.props?.team === 'player' ? 'player' : 'rival'; this.ball = null; this.goal = null; this.scanT = 0; this.kickCd = 0; if (this.team === 'player') { this.isEnemy = false; this.friendly = true; } }
  think(dt, ctx) {
    if (this.stunStep(dt)) return;
    if ((this.scanT -= dt) <= 0) {
      this.scanT = 0.5;
      const balls = ctx.world?.entitiesInRadius?.(this.pos, 24, (e) => e.isProp && e.kickable && !e.carriedBy && e.rec?.shape === 'ball' && (e.rec?.mass ?? 1) < 3) || [];
      let bd = Infinity; this.ball = null; for (const b of balls) { const d = b.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; this.ball = b; } }
      const goals = (ctx.entities || []).filter((e) => e.isGoal && e.side === this.team && e.cfg?.zone);
      let gd = Infinity; this.goal = null; for (const g of goals) { const d = g.pos.distanceToSquared(this.pos); if (d < gd) { gd = d; this.goal = g; } }
    }
    if (this.kickCd > 0) this.kickCd -= dt;
    const b = this.ball;
    if (!b || !b.alive || b.carriedBy) { this.roam(dt, 6, 2); return; }
    const tgt = this.goal ? this.goal.zoneCenter() : this.plr()?.pos ?? this.home;
    v2.set(tgt.x - b.pos.x, 0, tgt.z - b.pos.z).normalize(); // shot direction
    v3.set(b.pos.x - v2.x * 0.9 - this.pos.x, 0, b.pos.z - v2.z * 0.9 - this.pos.z); // get behind the ball
    const d = v3.length(), db = Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z);
    if (d > 0.5 && db > 1.0) { this.turnToward(yawOf(v3.x, v3.z), 9, dt); this.walk(Math.min(6.5, 2 + d * 2)); }
    else { this.turnToward(yawOf(v2.x, v2.z), 12, dt); this.walk(4.5); if (db < 1.3 && this.kickCd <= 0) { this.kickCd = 0.8; const near = this.goal ? this.goal.pos.distanceTo(b.pos) : 20; b.kick?.({ x: v2.x, z: v2.z }, near < 10 ? 1.2 : 0.8, this); this.sfx('kick'); this.poke(0.3); } }
  }
  onTouch(player) { const p = this.plr(); if (!p) return; v2.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize(); safe(() => p.addExternalVelocity({ x: v2.x * 5, y: 2, z: v2.z * 5 })); }
}
export const striker = def('champ_rival_striker', 'Rival Striker', 'AI footballer: hunts the nearest ball and shoots it into goals of its team (prop team: rival = scores in goals set to side "rival"; player = your teammate). Harmless, but steals the ball!', {
  size: [0.8, 1.5, 0.8], tags: ['soccer', 'ai', 'team', 'match'], props: { team: { type: 'select', label: 'Team', options: ['rival', 'player'], default: 'rival' } },
  buildMesh: (part, kit) => { const mine = part?.props?.team === 'player'; return rig(kit, 1.5, () => athlete(kit, { h: 1.4, w: 0.52, jersey: mine ? C.foam : C.track, num: C.chalk, shorts: mine ? C.chalk : C.black, hair: mine ? C.yellow : C.brown, band: mine ? C.gold : undefined, eyes: mine ? 'round' : 'angry' })); },
  create: (p, c) => new Striker(p, c) });

// Native contest rules. Existing placements without options retain
// their starting health, three-athlete limit and victory timing.
const eventHP=hp=>({type:'number',label:'Boss HP',default:hp,min:1,max:60,step:1});
function rating(value,base,min,max){
  const n=typeof value==='string'&&value.trim()?Number(value):value;
  return Number.isFinite(n)?THREE.MathUtils.clamp(n,min,max):base;
}
const contestHP=(part,base)=>Math.round(rating(part.props?.hp,base,1,60));
const inGame=x=>x&&x.alive!==false&&!x.dead&&!x.dying;

// ================================================================== MINI-BOSS: Coach Klaxon
class Klaxon extends Rival {
  constructor(p,c){
    super(p,c,{radius:.7,height:2.1,hp:contestHP(p,6),stompable:false});
    this.isBoss=true;this.seq=0;this.setState('wait');this.vuln=0;
    this.drillCap=Math.round(rating(this.props.drillCap,3,1,8));
    this.drillTeam=[];this.pitchers=new WeakSet();this.bossPhases=[.5];
    this.bossSubtitle='Jump the siren and dodge the team. Strike when Coach is winded.';
  }
  clearDrill(defeated=false){
    if(this.siren)this.siren.visible=false;
    trackLobs(this,true,this.pitchers);
    for(const ally of this.drillTeam){
      if(ally.alive===false)continue;
      if(defeated&&!ally.inactive&&!ally.dead)ally.die('poof');
      else this.ctx.despawn?.(ally);
    }
    this.drillTeam.length=0;
  }
  onActiveChange(on){
    if(!on){
      if(this.siren)this.siren.visible=false;
      trackLobs(this,true,this.pitchers);
      this.pausedTeam=this.drillTeam.filter(x=>inGame(x)&&!x.inactive);
    }
    for(const x of this.pausedTeam||[])if(inGame(x)){
      x.setActive(on,{fx:false});
    }
    if(on)this.pausedTeam=null;
  }
  dispose(){
    if(!this.ctx.worldRef?._disposed)this.clearDrill();
    super.dispose();
  }
  teamDrill(){
    const ctx=this.ctx;
    this.drillTeam=this.drillTeam.filter(inGame);
    const count=Math.min(this._angry?3:2,this.drillCap-this.drillTeam.length);
    for(let i=0;i<count;i++){
      const offset=i===2?Math.PI:(i?1:-1)*Math.PI/2;
      const site=surfaceLine(this,this.yaw+offset,3,.5).at(-1);
      const ally=ctx.spawn('champ_dodge_baller',{pos:site.toArray(),yawRad:this.yaw});
      if(ally){ally._klaxonPal=true;this.drillTeam.push(ally);this.pitchers.add(ally)}
    }
  }
  bossEvt() { safe(() => this.ctx.events.emit('boss', { entity: this, label: 'Coach Klaxon', hp: Math.max(0, this.hp), maxHp: this.maxHp })); }
  think(dt, ctx) {
    const d = this.toPlayer(v1);
    trackLobs(this);
    if(this.state!=='blast'&&this.siren)this.siren.visible=false;
    if (this.vuln > 0) { this.vuln -= dt; this.stopH(dt); this.stompable = true; if (this.vuln <= 0) { this.stompable = false; if (this.rig.dizzy) this.rig.dizzy.visible = false; } return; }
    switch (this.state) {
      case 'wait': this.stopH(dt); if (d < 15) { this.setState('blast'); safe(() => ctx.game.toast('Coach Klaxon: "DROP AND GIVE ME TWENTY!"')); this.bossEvt(); } break;
      case 'walk': this.turnToPlayer(3, dt); if (d > 5 && !this.ledgeAhead(0.6)) this.walk(2.6); else this.stopH(dt); if (this.stateT > 2) this.setState(['blast', 'drill', 'medicine', 'blast'][this.seq++ % 4]); break;
      case 'blast': // klaxon shockwave: ground ring you must jump over
        this.stopH(dt); this.turnToPlayer(4, dt);
        if(this.stateT>.6&&!this._b){
          this._b=true;this.ringT=0;this.pulse=startPulse(this,0);
          this.siren??=this.addFx(pulseMesh(new THREE.MeshBasicMaterial({
            color:0xff5b31,toneMapped:false,transparent:true,depthWrite:false
          }),true));
          this.sfx('cannon',{pitch:.5});this.shake(.3,300);
        }
        if(this._b){
          this.ringT+=dt;
          this.siren.material.opacity=.95-.27*this.ringT;
          if(drawPulse(this,this.pulse,this.siren,this.plr(),this.ringT*9))this.hurtPlayer(1,1.5);
        }
        if(this.stateT>1.8){
          this._b=false;this.pulse=null;this.siren.visible=false;this.setState('walk');
        }
        break;
      case 'drill':
        this.stopH(dt);
        if(!this._d){this._d=true;this.sfx('whistle');this.teamDrill()}
        if(this.stateT>1.2){this._d=false;this.winded()}
        break;
      case 'medicine': {
        this.stopH(dt);this.turnToPlayer(5,dt);
        const n=Math.floor(this.stateT/.5),shots=this._angry?4:3,p=this.plr();
        if(n>(this._m??-1)&&n<shots&&p){
          this._m=n;
          const from=this.center().setY(this.pos.y+2.2);
          const target=p.pos.clone();
          target.x+=(this.rng()-.5)*3;target.z+=(this.rng()-.5)*3;
          markedLob(this,'champ_shot_lob',from,target);
          this.sfx('swing',{pitch:.6});
        }
        if(this.stateT>shots*.5+.3){this._m=-1;this.winded()}
        break;
      }
      default: this.setState('walk');
    }
  }
  winded() { this.vuln = 3; this.setState('walk'); if (this.rig.dizzy) this.rig.dizzy.visible = true; safe(() => this.ctx.game.toast('Coach is out of breath: get him!')); this.sfx('hurt', { pitch: 0.6 }); }
  onHit(hit,ctx=this.ctx){
    if (this.dying || this.dead || this.invuln > 0) return false;
    if (this.vuln <= 0 && !['explosion', 'star'].includes(hit?.kind)) { this.poke(-0.2); this.sfx('clang', { pitch: 0.7 }); return false; }
    this.hp -= Math.max(1, Math.min(2, hit?.damage ?? 1)); this.hurtFlash(0.6); this.invuln = 0.6; this.poke(-0.4); this.bossEvt(); hype(ctx, 6, 'Coach Down');
    if (this.hp <= 0) { this.die('launch', hit); return true; }
    if(this.hp<=this.maxHp*.5&&!this._angry) { this._angry = true; this.glowColor.setHex(0xff3a1a); this.glow = 0.3; safe(() => ctx.game.toast('Coach Klaxon: "OVERTIME!"')); }
    return true;
  }
  onStomp(player, ctx) { if (this.vuln > 0) { this.bouncePlayer(14); this.onHit({ kind: 'stomp', damage: 2, from: player }, ctx); this.vuln = Math.min(this.vuln, 0.6); } else { this.bouncePlayer(12); } }
  onTouch() { this.hurtPlayer(1, 1.4); }
  animate(dt){
    super.animate(dt);
    poseCoach(this.refs,this.state,this.stateT,this.t,this.vuln>0);
  }
  onDeath() { this.clearDrill(true);const p = this.pos; safe(() => { this.ctx.spawn('champ_trophy', { pos: [p.x, p.y + 1, p.z], props: { pop: true } }); this.ctx.particles.burst('confetti', p.clone().setY(p.y + 2), { count: 50 }); this.ctx.game.toast('Coach Klaxon benched!'); }); this.bossEvt(); }
}
export const coachKlaxon = def('champ_coach_klaxon', 'Coach Klaxon', 'MINI-BOSS. Megaphone coach. Jump his klaxon shockwave rings, dodge medicine balls; after each drill he is winded: stomp or hit him then!', {
  size: [1.5, 2.3, 1.2], tier: 2, tags: ['boss', 'miniboss', 'coach'],
  props:{hp:eventHP(6),drillCap:{type:'number',label:'Team limit',default:3,min:1,max:8,step:1,
    tip:'Maximum Dodge Ballers on this coach’s team. Two enter each drill and three in overtime.'}},
  buildMesh:(part,kit)=>rig(kit,2.3,()=>dressCoach(athlete(kit,{
    h:2.1,w:.85,jersey:C.navy,num:C.gold,shorts:C.navy,sock:C.navy,cap:C.track,eyes:'angry',headR:.38
  }),kit)),
  create: (p, c) => new Klaxon(p, c) });

// ================================================================== BOSS: The Grand Champion (multi-event gauntlet)
const EVENTS = ['sprint', 'shotput', 'javelin', 'discus'];
class GrandChampion extends Rival {
  constructor(p,c){
    super(p,c,{radius:.9,height:2.6,hp:contestHP(p,8),stompable:false,stepHeight:.5});
    this.isBoss=true;this.ev=0;this.pose=0;this.setState('intro');
    this.poseTime=rating(this.props.poseTime,2.4,.4,60);
    this.bossSubtitle='Strike the victory pose or return a javelin or discus.';
    this.bossPhases=[.5];this.issued=new WeakSet();
    this.javelinGuides=[];this.discusGuides=[];
  }
  get phase2(){return this.hp<=this.maxHp*.5}
  hideLanes(){
    this.sprintCue?.hide();this.javelinCue?.hide();
    for(const g of this.javelinGuides)g.hide();
    for(const g of this.discusGuides)g.hide();
  }
  stopAttacks(){this.hideLanes();trackLobs(this,true)}
  onActiveChange(on){if(!on)this.stopAttacks()}
  dispose(){this.stopAttacks();super.dispose()}
  // A player's own javelin, or another Champion's, is not a return.
  // Only this actor's actual throw can earn the counter.
  send(id,from,target){
    const shot=contestThrow(this,id,from,target);
    if(shot)this.issued.add(shot);
    return shot;
  }
  spearEvent(dt,p){
    const t=this.stateT;this.stopH(dt);
    // Give a runner time to leave the predicted lane. Do not snap
    // the throw to a new heading after the countdown ends.
    if(t<.64)this.turnToPlayer(5,dt);
    if(this._j||!p)return;
    if(t<.64||!this.javelinTarget)this.javelinTarget=floorMark(this,p.pos.clone());
    const aim=arenaPoint(this,this.javelinTarget,.87);
    const from=this.center().setY(this.pos.y+2.4);
    const yaw=Math.atan2(aim.x-this.pos.x,aim.z-this.pos.z);
    const angles=this.phase2?[-.15,0,.15]:[0];
    if(t<.9){
      this.javelinCue??=impactRing(this,0xf18b36);
      this.javelinCue.draw(arenaPoint(this,this.javelinTarget),.59,t<.64?.61:.95);
      for(const [i,a]of angles.entries()){
        const guide=this.javelinGuides[i]??=strikeGuide(this,0xd45222,0xffdd55);
        const reach=Math.min(26,Math.max(4,floorDistance(this,aim)+2));
        guide.draw(surfaceLine(this,yaw+a,reach,.076),yaw+a,.202,t<.64?.38:.82);
      }
      return;
    }
    this._j=true;this.hideLanes();
    for(const a of angles){
      const target=aim.clone().sub(from).applyAxisAngle(THREE.Object3D.DEFAULT_UP,a).add(from);
      this.send('champ_javelin',from,target);
    }
    this.sfx('whoosh',{pitch:.7});
  }
  discusEvent(dt,p){
    this.stopH(dt);
    if(this._dd)return;
    const t=this.stateT,n=this.phase2?7:5;
    if(t<.58){this.turnToPlayer(5,dt);this.discusRange=null}
    this.rig.spin.rotation.y+=dt*t*25;
    if(t<.58)return;
    this.discusRange??=p?THREE.MathUtils.clamp(floorDistance(this,p.pos),3,18):8;
    for(let i=0;i<n;i++){
      const a=this.yaw+i/n*Math.PI*2;
      if(t<1){
        const guide=this.discusGuides[i]??=strikeGuide(this,0xba51cc,0xffd665);
        guide.draw(surfaceLine(this,a,this.discusRange+2,.082),a,.225,t*.7);
      }else{
        const from=this.center().setY(this.pos.y+1.6);
        this.send('champ_discus_shot',from,surfaceLine(this,a,this.discusRange,1.03).at(-1));
      }
    }
    if(t>=1){
      this._dd=true;this.rig.spin.rotation.y=0;
      this.hideLanes();this.sfx('swing',{pitch:.8});
    }
  }
  bossEvt() { safe(() => this.ctx.events.emit('boss', { entity: this, label: 'The Grand Champion', hp: Math.max(0, this.hp), maxHp: this.maxHp })); }
  think(dt, ctx) {
    const d = this.toPlayer(v1), p = this.plr();
    trackLobs(this);
    if (this.pose > 0) { this.pose -= dt; this.stopH(dt); this.stompable = true; if (this.pose <= 0) { this.stompable = false; this.setState(EVENTS[this.ev++ % EVENTS.length]); this.announce(); } return; }
    switch (this.state) {
      case 'intro': this.stopH(dt); if (d < 18) { safe(() => ctx.game.toast('THE GRAND CHAMPION enters the arena!')); this.sfx('cheer'); this.bossEvt(); this.setState('sprint'); this.ev = 1; this.announce(); } break;
      case 'sprint': {
        const pace=this.phase2?15:12;
        if(this.stateT<.6){
          this.stopH(dt);if(this.stateT<.46)this.turnToPlayer(6,dt);
          this.rig.spin.rotation.x=.35;this.cd=.116;
          this.sprintCue??=strikeGuide(this);
          this.sprintCue.draw(surfaceLine(this,this.yaw,pace*1.2,.064),this.yaw,.879,.28+this.stateT);
          break;
        }
        this.sprintCue?.hide();this.rig.spin.rotation.x=.15;this.walk(pace);
        if((this.cd-=dt)<=0){
          this.cd=.45;
          this.fire('champ_hurdle_roll',fwd(this.yaw+Math.PI,v3).clone().setY(.1),
            this.pos.clone().setY(this.pos.y+.5).addScaledVector(fwd(this.yaw,v2),-1));
        }
        if(this.stateT>1.8||(this.stateT>.8&&this._wall)||this.ledgeAhead(1)){
          this.rig.spin.rotation.x=0;this.victory();
        }
        break;
      }
      case 'shotput': {
        this.stopH(dt);this.turnToPlayer(5,dt);
        const n=Math.floor(this.stateT/.55),shots=this.phase2?4:3;
        if(n>(this._s??-1)&&n<shots&&p){
          this._s=n;
          const from=this.center().setY(this.pos.y+2.6),target=p.pos.clone();
          target.x+=(p.vel?.x||0)*.5;target.z+=(p.vel?.z||0)*.5;
          markedLob(this,'champ_shot_lob',from,target);
          this.sfx('swing',{pitch:.5});
        }
        if(this.stateT>shots*.55+.5){this._s=-1;this.victory()}
        break;
      }
      case 'javelin':
        this.spearEvent(dt,p);
        if(this.stateT>1.6){this._j=false;this.javelinTarget=null;this.victory()}
        break;
      case 'discus':
        this.discusEvent(dt,p);
        if(this.stateT>1.6){this._dd=false;this.victory()}
        break;
      default: this.setState('sprint');
    }
  }
  announce() { const names = { sprint: 'Event: SPRINT!', shotput: 'Event: SHOT PUT!', javelin: 'Event: JAVELIN!', discus: 'Event: DISCUS!' }; safe(() => this.ctx.game.toast(names[this.state] || '')); this.sfx('whistle', { volume: 0.6 }); }
  victory() { this.setState('pose'); this.hideLanes();this.pose=this.poseTime*(this.phase2?.75:1); this.sfx('cheer', { volume: 0.4 }); this.showAlert(0.5); }
  onHit(hit,ctx=this.ctx){
    if (this.dying || this.dead || this.invuln > 0) return false;
    const shot=hit?.projectile;
    const returned=shot&&this.issued.has(shot)&&shot.fromPlayer&&shot.owner===ctx.player&&hit.from===ctx.player;
    if (this.pose<=0&&!returned&&!['explosion','star'].includes(hit?.kind)) { this.poke(-0.15); this.sfx('clang', { pitch: 0.6 }); return false; }
    if(returned){
      this.issued.delete(shot);this.sfx('clang');this.showAlert(.56);
      safe(()=>ctx.game.toast('Return winner!'));
    }
    this.hp -= Math.max(1, Math.min(2, hit?.damage ?? 1)); this.hurtFlash(0.6); this.invuln = 0.5; this.poke(-0.4); this.bossEvt(); hype(ctx, 8, 'Upset');
    if (this.hp <= 0) { this.die('launch', hit); return true; }
    if (this.phase2 && !this._p2) { this._p2 = true; this.glowColor.setHex(0xffc61a); this.glow = 0.4; safe(() => ctx.game.toast('The Grand Champion goes for GOLD!')); }
    return true;
  }
  onStomp(player, ctx) { if (this.pose > 0) { this.bouncePlayer(15); this.onHit({ kind: 'stomp', damage: 2, from: player }, ctx); this.pose = Math.min(this.pose, 0.5); } else this.bouncePlayer(12); }
  onTouch() { this.hurtPlayer(1, this.state === 'sprint' ? 2.5 : 1.3); }
  onDeath() { this.stopAttacks();const p = this.pos; safe(() => { this.ctx.spawn('goal_star', { pos: [p.x, p.y + 1, p.z], props: { pop: true } }); this.ctx.spawn('champ_trophy', { pos: [p.x + 2, p.y + 1, p.z] }); this.ctx.particles.burst('confetti', p.clone().setY(p.y + 3), { count: 80 }); this.ctx.game.toast('YOU are the Grand Champion!'); }); hype(this.ctx, 40, 'NEW CHAMPION'); this.bossEvt(); }
  animate(dt) {
    animAthlete(this.refs, this.t, this.moving(), this.state === 'sprint' ? 16 : 8);
    poseChampion(this.refs,this.state,this.stateT,this.t);
    if (this.refs?.eyes) this.eyeAnim(this.refs.eyes);
  }
}
export const grandChampion = def('champ_grand_champion', 'The Grand Champion', 'BOSS. A multi-event gauntlet. Sprint (jump the hurdles), Shot Put, Javelin, Discus... after each event it strikes a victory pose: stomp or strike then. Bat its javelin or discus back at any time!', {
  size: [2, 2.8, 1.4], tier: 3, tags: ['boss', 'champion', 'decathlon'],
  props:{hp:eventHP(8),poseTime:{type:'number',label:'Victory pose (s)',default:2.4,min:.8,max:8,hard:[.4,60],step:.1,
    tip:'Time to strike after an event. A quarter shorter at half health. Type 0.4 to 60 seconds.'}},
  buildMesh:(part,kit)=>rig(kit,2.8,()=>dressChampion(athlete(kit,{
    h:2.6,w:.95,jersey:C.gold,num:C.track,shorts:C.track,sock:C.gold,shoe:C.track,band:C.track,eyes:'angry',hair:C.black,headR:.42
  }),kit)),
  create: (p, c) => new GrandChampion(p, c) });

export const ENEMIES = [goalieGlove, linebacker, dodgeBaller, puckPup, referee, tennisTurret, sumo, hurdleHopper, shuttleBirdie, mascotMob, cheerPyramid, zamboni, paddle, striker, coachKlaxon, grandChampion];
