// cloud enemies (Gale Corsairs and sky critters): Gale Corsair (swings in on a rope), Kite Sniper, Balloon Bomber (pop the balloon),
// Storm Petrel (flock), Ballast Brute (smashes weak decks), Propeller Imp (stalls your craft), Thunder Eel-cloud (calls lightning),
// Puffling, Deck Swabber, Cannon Gremlin, Gust Sprite, Hail Hopper, Rigging Rat.
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, styleFor } from '../../parts/enemies_base.js';
import { spawnPart, liveSet } from '../../parts/mech_util.js';
import { CK, C, puff, balloon, propeller, tricorn, cadetCap, goggles, boltMesh, ropeCoil, ball, cylC, coneC, torusC } from './models.js';
import { skyState } from './common.js';
import {strikeCloud} from './skyFight.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const LETHAL = new Set(['star', 'crush', 'shell']);
export const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
export const spawnFx = (ctx, pos, props) => { try { return ctx.spawn?.('cloud_fx', { pos: [pos.x, pos.y, pos.z], props }); } catch (e) { console.error(e); return null; } };

// ---------------------------------------------------------------- shared foe base (HP, resist/weak, loot, helpers)
export class Foe extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = num(this.props.hp, o.hp ?? 1); this.resist = o.resist || {}; this.weak = { ...(o.weak || {}) };
    this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1; this.heavy = !!o.heavy; this.loot = o.loot ?? 'cloud_feather_coin'; this.speed = num(this.props.speed, o.speed ?? 2);
    if (o.gravity === 0) this.gravity = 0; this.windborne = !!o.windborne;
  }
  immune(hit) { return false; }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    const k = hit?.kind;
    if (this.immune(hit)) { this.sfx('clang', { pitch: 1.3 }); this.fx('sparkle', this.center(), { count: 5, color: 0xffffff }); this.poke(-0.3); return false; }
    if (LETHAL.has(k) && !this.isBoss) { this.die(styleFor(k), hit); return true; }
    if (this.invuln > 0) return false;
    let d = (hit?.damage ?? 1) * (this.weak[k] ?? 1) * (this.resist[k] ?? 1); const el = hit?.element; if (el && el !== k) d *= (this.weak[el] ?? 1) * (this.resist[el] ?? 1);
    if (k === 'stomp' || k === 'dive' || k === 'head') d = Math.max(d, 1); if (k === 'pound' || k === 'explosion') d = Math.max(d, 2);
    if (d <= 0) { this.sfx('clang'); this.poke(-0.2); return false; }
    this.hp -= d; this.hurtFlash(); this.poke(-0.6); this.invuln = this.isBoss ? 0.5 : 0.22;
    if (!this.heavy && hit?.dir && this.body && !this.noPhysics && this.hp > 0) { const kb = hit.knock ?? 3; this.body.vel.x += hit.dir.x * kb; this.body.vel.z += hit.dir.z * kb; if (this.gravity > 0) { this.body.vel.y = Math.max(this.body.vel.y, 4); this.body.grounded = false; } }
    if (this.hp <= 0) this.die(el === 'fire' ? 'burn' : styleFor(k), hit); else this.onHurt?.(hit);
    return true;
  }
  onDeath() { const l = this.props.loot ?? this.loot; if (!l || l === 'none') return; spawnPart(this.ctx, l, _v.set(this.pos.x, this.pos.y + 0.3, this.pos.z), 0, { pop: true, popHeight: 1.2 }); }
  chase(dt, speed, sign = 1, rate = 6) {
    const d = this.toPlayer(_v); if (d === Infinity) { this.stopH(dt); return d; }
    this.turnToward(yawOf(_v.x * sign, _v.z * sign), rate, dt);
    if (this.gravity > 0 && this.body.grounded && this.ledgeAhead(0.5)) this.stopH(dt, 40); else this.walk(speed);
    return d;
  }
  patrol(dt, speed = this.speed) {
    if (this._turn > 0) { this._turn -= dt; this.stopH(dt, 40); this.turnToward(this._tgt, 8, dt); return; }
    this.walk(speed);
    const dist = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z), R = num(this.props.patrol, 4);
    const out = (this.pos.x - this.home.x) * Math.sin(this.yaw) + (this.pos.z - this.home.z) * Math.cos(this.yaw) > 0;
    if ((this.body.grounded && this.ledgeAhead(0.4)) || (dist > R && out) || this._wall) { this._wall = false; this._turn = 0.35; this._tgt = this.yaw + Math.PI; this.poke(-0.4); }
  }
  afterPhysics(dt) { if (this.gravity > 0 && this.wallHit(dt)) this._wall = true; }
  strike(r = 2, arcCos = 0.2, n = 1, kb = 1.2) {
    const p = this.plr(); if (!p) return false; const d = this.toPlayer(_v);
    if (d > r || Math.abs(p.pos.y - this.pos.y) > 1.8) return false;
    // toPlayer normalises XZ before returning the surface distance.
    const f=fwd(this.yaw);
    if(d>.4&&f.x*_v.x+f.z*_v.z<arcCos)return false;
    return this.hurtPlayer(n, kb);
  }
  aimAt(from,out=_u){
    const p=this.plr();
    if(!p)return out.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
    const field=this.ctx.worldRef?.gravity;
    if(field)field.aimPoint(p,.9,out);
    else out.copy(p.pos).y+=.9;
    return out.sub(from).normalize();
  }
  shoot(id, from, dir, mul = 1) { try { this.ctx.combat?.fire?.(id, { from, dir, owner: this, speedMul: mul }); } catch (e) {} }
  flyTo(dt, x, y, z, speed, rate = 4) { _w.set(x - this.pos.x, y - this.pos.y, z - this.pos.z); const d = _w.length(); if (d > 0.05) { _w.multiplyScalar(speed / d); const v = this.body.vel; const k = Math.min(1, dt * rate); v.x += (_w.x - v.x) * k; v.y += (_w.y - v.y) * k; v.z += (_w.z - v.z) * k; if (Math.hypot(_w.x, _w.z) > 0.1) this.turnToward(yawOf(_w.x, _w.z), 6, dt); } return d; }
}
export function lobDir(from, to, v, g, out = new THREE.Vector3()) {
  const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y; const d = Math.hypot(dx, dz) || 1; const v2 = v * v;
  const disc = v2 * v2 - g * (g * d * d + 2 * dy * v2); const th = disc < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(disc)) / (g * d));
  return out.set((dx / d) * Math.cos(th), Math.sin(th), (dz / d) * Math.cos(th));
}
export const LOOT = (d = 'cloud_feather_coin') => ({ type: 'select', label: 'Drops', options: ['none', 'cloud_feather_coin', 'cloud_sky_pearl', 'cloud_compass_key', 'cloud_ration_tin', 'cloud_static_jar', 'cloud_token', 'goal_star'], default: d });
export const HP = (d) => ({ type: 'number', label: 'HP', default: d, min: 1, max: 60, step: 1 });
const SPEED = (d) => ({ type: 'number', label: 'Speed', default: d, min: 0.5, max: 14, step: 0.5 });
const PATROL = { type: 'number', label: 'Patrol (m)', default: 4, min: 0, max: 20, step: 1 };
export const enemy = (id, label, description, size, extra, buildMesh, Cls) => ({
  id, category: 'enemies', label, description, size, scaleMode: 'uniform', tier: extra.tier ?? 0, tags: extra.tags || [], hidden: !!extra.hidden, boss: !!extra.boss,
  props: { ...(extra.props || {}) }, buildMesh, create: (part, ctx) => new Cls(part, ctx), max: extra.max, material: extra.material,
});
const named = (o, n) => { o.name = n; return o; };
// corsair body: stout torso with sash, head, arms named armL/armR (pivot at shoulder)
function corsairBody(kit, F, o = {}) {
  const g = kit.group(); const coat = o.coat || 'stormDark';
  const legs = kit.group(); legs.name = 'legs'; g.add(legs); for (const sx of [-1, 1]) { const l = kit.cyl(0.09, 0.1, 0.45, F.m('navy'), 8); l.position.set(sx * 0.15, 0, 0); legs.add(l); const b = kit.box(0.18, 0.12, 0.26, F.m('woodDark')); b.position.set(sx * 0.15, 0, 0.04); legs.add(b); }
  const torso = kit.roundedBox(0.62, 0.62, 0.44, 0.16, F.m(coat)); torso.position.y = 0.42; g.add(torso);
  const sash = kit.box(0.64, 0.12, 0.46, F.m(o.sash || 'cadet')); sash.position.y = 0.5; g.add(sash); const buckle = kit.box(0.12, 0.1, 0.04, F.m('gold')); buckle.position.set(0, 0.51, 0.24); g.add(buckle);
  const head = kit.group(); head.name = 'head'; head.position.y = 1.1; g.add(head); const hd = ball(kit, 0.25, F.m(o.skin ?? 0xf2c49a)); hd.position.y = 0.0; head.add(hd);
  const e = F.eyes(o.eyes || 'angry'); e.scale.setScalar(0.55); e.position.set(0, 0.04, 0.22); head.add(e);
  if (o.beard) { const bd = kit.blob(0.18, F.m(o.beard), undefined, 1.1, 0.8, 0.7); bd.position.set(0, -0.28, 0.1); head.add(bd); }
  if (o.hat !== false) { const h = tricorn(kit, 0.95, o.hatC || 'stormDark'); h.position.y = 0.18; head.add(h); }
  for (const sx of [-1, 1]) { const a = named(kit.group(), sx < 0 ? 'armL' : 'armR'); a.position.set(sx * 0.36, 0.95, 0); g.add(a); const arm = kit.cyl(0.07, 0.08, 0.45, F.m(coat), 8); arm.position.y = -0.45; a.add(arm); const hand = ball(kit, 0.08, F.m(o.skin ?? 0xf2c49a)); hand.position.y = -0.47; a.add(hand); }
  return g;
}
function cutlass(kit, F) { const g = kit.group(); const bl = kit.box(0.06, 0.7, 0.03, F.m('light')); bl.position.y = 0.05; g.add(bl); const gd = torusC(kit, 0.08, 0.02, F.m('gold'), undefined, 10, Math.PI); gd.position.y = 0.02; g.add(gd); const hd = kit.cyl(0.03, 0.03, 0.14, F.m('woodDark'), 6); hd.position.y = -0.12; g.add(hd); return g; }

// ============================================================ 1. Gale Corsair (boards by rope)
class GaleCorsair extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.5, hp: 3, speed: 2.2, resist: {} }); this.armR = this.object3D.getObjectByName('armR'); this.rope = this.object3D.getObjectByName('rope'); this.cd = 1; this.slash = 0; this.swung = this.props.rope === false; this.setState('watch'); if (this.rope) this.rope.visible = false; }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt; const p = this.plr();
    if (this.state === 'watch') { this.patrol(dt, this.speed * 0.6); if (d < 14 && p) { this.showAlert(); if (this.props.rope !== false && !this.swung && d > 4) { this.swung = true; this.setState('swing'); this.anchor = new THREE.Vector3((this.pos.x + p.pos.x) / 2, Math.max(this.pos.y, p.pos.y) + 6, (this.pos.z + p.pos.z) / 2); const dir = lobDir(this.pos, p.pos, 13, 26, _w); this.body.vel.set(dir.x * 13, dir.y * 13, dir.z * 13); this.body.grounded = false; this.turnToPlayer(20, 1); this.sfx('whoosh', { pitch: 0.8 }); toast(this.ctx, '"Boarders away!"'); } else this.setState('fight'); } }
    else if (this.state === 'swing') { if (this.rope) this.rope.visible = true; if (this.stateT > 0.25 && this.body.grounded) { this.setState('fight'); this.sfx('stomp'); this.fx('dust', this.pos.clone(), { count: 6 }); } else if (this.stateT > 3) this.setState('fight'); this.strike(1.4, -1, 1, 1.5); }
    else if (this.state === 'fight') { if (this.rope) this.rope.visible = false; if (d > 18) this.setState('watch'); else if (d > 1.8) this.chase(dt, this.speed * 1.4, 1, 6); else { this.stopH(dt); this.turnToPlayer(8, dt); if (this.cd <= 0 && !(this.windT > 0)) { this.windT = 0.3; this.glowColor.setHex(0xffe080); this.glow = 0.6; } } } // telegraph: raises the cutlass 0.3 s before the slash
    if (this.windT > 0 && (this.windT -= dt) <= 0) { this.glow = 0; if (this.state === 'fight') { this.cd = 1.1; this.slash = 0.3; this.sfx('swing'); this.strike(2.0, 0.3, 1, 1.4); } }
  }
  animate(dt) {
    if (this.slash > 0) this.slash -= dt; if (this.armR) this.armR.rotation.x = this.slash > 0 ? -2.2 + (0.3 - this.slash) * 9 : this.windT > 0 ? -2.2 + this.windT * 2 : -0.4 + Math.sin(this.t * 3) * 0.1;
    if (this.rope && this.rope.visible && this.anchor) { const len = Math.max(0.5, this.anchor.distanceTo(_w.set(this.pos.x, this.pos.y + 1.3, this.pos.z))); this.rope.scale.set(1, 1, len); this.rope.lookAt(this.anchor); }
  }
}
export const galeCorsair = enemy('cloud_gale_corsair', 'Gale Corsair', 'Sky pirate of the Gale Corsairs: spots you, swings across on a boarding rope and lands cutlass first. Stomp or out-duel it', [1, 1.6, 1],
  { tags: ['pirate', 'corsair', 'humanoid', 'sword', 'boarding'], props: { hp: HP(3), speed: SPEED(2.2), patrol: PATROL, rope: { type: 'bool', label: 'Swings in on a rope', default: true }, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(1.5); const b = corsairBody(kit, F, { beard: 0x4a3a30 }); r.inner.add(b); const arm = b.getObjectByName('armR'); const s = cutlass(kit, F); s.position.y = -0.5; s.rotation.x = Math.PI / 2; arm.add(s);
    const rope = named(kit.group(), 'rope'); rope.position.set(0, 1.3, 0); const rl = kit.cyl(0.025, 0.025, 1, F.m('rope'), 5); rl.rotation.x = Math.PI / 2; rope.add(rl); r.root.add(rope); return r.root; }, GaleCorsair);

// ============================================================ 2. Kite Sniper
class KiteSniper extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.4, hp: 2, speed: 2, gravity: 0, windborne: true }); this.kite = this.object3D.getObjectByName('kite'); this.cd = 2; this.aimT = 0; this.torn = false; this.setState('fly'); this.alt = num(this.props.altitude, 5); this.stompable = true; }
  onHurt() { if (!this.torn) this.tear(); }
  onStomp(player, ctx) { if (!this.torn) { this.tear(); this.bouncePlayer(12); return; } super.onStomp?.(player, ctx); }
  tear() { this.torn = true; this.gravity = 40; this.setState('fall'); if (this.kite) this.kite.visible = false; this.sfx('break', { pitch: 1.4 }); this.fx('confetti', this.center().setY(this.pos.y + 2), { count: 12 }); toast(this.ctx, 'Kite torn! The sniper tumbles!'); }
  think(dt) {
    const d = this.toPlayer(_v); const p = this.plr();
    if (this.state === 'fly') {
      const tx = this.home.x + Math.sin(this.t * 0.6) * 3, tz = this.home.z + Math.cos(this.t * 0.4) * 2; this.flyTo(dt, tx, this.home.y + this.alt + Math.sin(this.t * 1.3) * 0.4, tz, 2.5, 2); if (p) this.turnToPlayer(4, dt);
      this.cd -= dt; if (p && d < num(this.props.range, 22) && this.cd <= 0) { this.setState('aim'); this.showAlert(0.5); }
    } else if (this.state === 'aim') { this.stopH(dt); this.body.vel.y *= 0.9; this.turnToPlayer(8, dt); if (this.stateT > 0.7) { const o = this.center().clone(); this.shoot('cloud_harpoon_dart', o, this.aimAt(o).clone()); this.sfx('bow', { pitch: 0.8 }); this.cd = num(this.props.interval, 2.6); this.setState('fly'); } }
    else if (this.state === 'fall') { if (this.body.grounded) { this.setState('dazed'); this.sfx('stomp'); } }
    else if (this.state === 'dazed') { this.stopH(dt, 30); if (this.stateT > 2.2) this.setState('scramble'); }
    else if (this.state === 'scramble') { this.chase(dt, -3, -1, 4); if (this.stateT > 3) this.setState('dazed'); }
  }
  animate() { if (this.kite && !this.torn) { this.kite.rotation.z = Math.sin(this.t * 2) * 0.15; this.kite.rotation.x = -0.25 + Math.sin(this.t * 1.4) * 0.08; } if (this.state === 'aim') this.rig.spin.rotation.x = -0.1; else this.rig.spin.rotation.x = 0; if (this.state === 'dazed') this.rig.spin.rotation.z = Math.sin(this.t * 10) * 0.2; else this.rig.spin.rotation.z = 0; }
}
export const kiteSniper = enemy('cloud_kite_sniper', 'Kite Sniper', 'Corsair marksman dangling from a war-kite high above: aims (watch for the "!") then fires harpoon darts. Any hit tears the kite and drops it to the deck', [1, 3.6, 1],
  { tags: ['pirate', 'flying', 'sniper', 'shooter', 'kite'], props: { hp: HP(2), altitude: { type: 'number', label: 'Hover height (m)', default: 5, min: 1, max: 20, step: 0.5 }, range: { type: 'number', label: 'Range', default: 22, min: 5, max: 50, step: 1 }, interval: { type: 'number', label: 'Shot interval (s)', default: 2.6, min: 0.8, max: 10, step: 0.2 }, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(1.4); const b = corsairBody(kit, F, { coat: 'navy', sash: 'gold', eyes: 'slit' }); b.scale.setScalar(0.85); r.inner.add(b); const arm = b.getObjectByName('armR'); arm.rotation.x = -1.4; const gun = kit.cyl(0.04, 0.05, 0.8, F.m('copper'), 6); gun.position.y = -0.9; arm.add(gun);
    const kite = named(kit.group(), 'kite'); kite.position.y = 2.2; r.inner.add(kite); const geo = new THREE.CylinderGeometry(1.1, 1.1, 0.04, 4); geo.rotateX(Math.PI / 2); geo.scale(0.75, 1, 1); const sailM = kit.mesh(geo, kit.mat(0xd8342c, { side: THREE.DoubleSide })); sailM.position.y = 0.9; kite.add(sailM);
    const cross = kit.box(0.05, 2.1, 0.05, F.m('woodDark')); cross.position.y = -0.15; kite.add(cross); const cross2 = kit.box(1.6, 0.05, 0.05, F.m('woodDark')); cross2.position.y = 0.9; kite.add(cross2); for (const sx of [-1, 1]) { const ln = kit.cyl(0.01, 0.01, 1.2, F.m('rope'), 4); ln.position.set(sx * 0.2, -0.9, 0); ln.rotation.z = sx * 0.3; kite.add(ln); }
    const tail = kit.group(); tail.position.y = -0.2; kite.add(tail); for (let i = 0; i < 4; i++) { const bw = kit.box(0.2, 0.08, 0.02, F.m(i % 2 ? 'canvas' : 'cadet')); bw.position.set(0.5 + i * 0.12, -0.2 - i * 0.3, 0); tail.add(bw); } return r.root; }, KiteSniper);

// ============================================================ 3. Balloon Bomber
class BalloonBomber extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.3, hp: 2, speed: 3, gravity: 0, windborne: true }); this.bal = this.object3D.getObjectByName('balloon'); this.cd = 2; this.popped = false; this.setState('fly'); this.alt = num(this.props.altitude, 6); }
  pop() { if (this.popped) return; this.popped = true; this.windborne = false; this.gravity = 40; if (this.bal) this.bal.visible = false; this.sfx('explode', { pitch: 1.8, volume: 0.5 }); this.fx('confetti', this.center().setY(this.pos.y + 2.2), { count: 18 }); this.fx('poof', this.center().setY(this.pos.y + 2.2), { count: 8, color: 0xffffff }); this.setState('fall'); toast(this.ctx, 'POP!'); }
  onHit(hit, ctx) { if (!this.popped && !LETHAL.has(hit?.kind)) { this.pop(); this.invuln = 0.4; return true; } return super.onHit(hit, ctx); }
  onStomp(player, ctx) { if (!this.popped) { this.pop(); this.bouncePlayer(14); return; } super.onStomp?.(player, ctx); }
  think(dt) {
    const p = this.plr(); const d = this.toPlayer(_v);
    if (this.state === 'fly') {
      if (p && d < 20) { this.flyTo(dt, p.pos.x - _v.x * 1.5, Math.max(p.pos.y, this.home.y) + this.alt, p.pos.z - _v.z * 1.5, this.speed, 1.5); this.cd -= dt;
        if (this.cd <= 0 && d < 4) { this.cd = num(this.props.interval, 2.2); this.shoot('cloud_bomb', this.center().clone().setY(this.pos.y - 0.1), _w.set(_v.x * 0.1, -1, _v.z * 0.1).normalize().clone(), 0.3); this.sfx('whistle', { pitch: 1.5 }); } }
      else this.flyTo(dt, this.home.x + Math.sin(this.t * 0.5) * 3, this.home.y + this.alt, this.home.z + Math.cos(this.t * 0.5) * 3, 2, 1.5);
    } else if (this.state === 'fall') { if (this.body.grounded) { this.setState('crashed'); this.sfx('stomp'); this.fx('dust', this.pos.clone(), { count: 10 }); } }
    else if (this.state === 'crashed') { this.stopH(dt, 20); if (this.stateT > 1.5) { if (d < 8) this.chase(dt, 2.5, 1, 4); else this.stopH(dt); } }
  }
  animate() { if (this.bal && !this.popped) { this.bal.rotation.z = Math.sin(this.t * 1.2) * 0.06; this.bal.position.y = 1.2 + Math.sin(this.t * 2) * 0.05; } if (this.state === 'crashed' && this.stateT < 1.5) this.rig.spin.rotation.z = Math.sin(this.t * 12) * 0.2; else this.rig.spin.rotation.z = Math.sin(this.t * 1.5) * 0.05; }
}
export const balloonBomber = enemy('cloud_balloon_bomber', 'Balloon Bomber', 'A goggled gremlin in a basket under a striped balloon: drifts over you and drops fizzing bombs. Pop the balloon (any hit or a stomp) and it crashes', [1.4, 3.4, 1.4],
  { tags: ['flying', 'bomber', 'balloon', 'pirate', 'pop'], props: { hp: HP(2), speed: SPEED(3), altitude: { type: 'number', label: 'Height above you', default: 6, min: 2, max: 16, step: 0.5 }, interval: { type: 'number', label: 'Bomb interval (s)', default: 2.2, min: 0.6, max: 8, step: 0.2 }, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(1.3); const g = r.inner; const bask = kit.cyl(0.45, 0.38, 0.5, F.m('woodLight'), 10); g.add(bask); for (let i = 0; i < 3; i++) { const band = kit.cyl(0.46, 0.46, 0.04, F.m('woodDark'), 10); band.position.y = 0.1 + i * 0.15; g.add(band); }
    const gr = ball(kit, 0.28, F.m(0x8ac060)); gr.position.y = 0.62; g.add(gr); const gg = goggles(kit, 0.28); gg.position.y = 0.66; g.add(gg); const e = F.eyes('angry'); e.scale.setScalar(0.4); e.position.set(0, 0.66, 0.24); g.add(e);
    for (const sx of [-1, 1]) { const ear = coneC(kit, 0.07, 0.25, F.m(0x8ac060), 5); ear.rotation.z = -sx * 1.2; ear.position.set(sx * 0.3, 0.72, 0); g.add(ear); }
    const bomb = ball(kit, 0.12, F.m('iron')); bomb.position.set(0.25, 0.55, 0.2); g.add(bomb);
    const bal = named(kit.group(), 'balloon'); bal.position.y = 1.2; g.add(bal); const bb = balloon(kit, 0.85, 'cadet', 'canvas'); bb.position.y = 0.4; bal.add(bb); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; const rp = kit.cyl(0.012, 0.012, 0.9, F.m('rope'), 4); rp.position.set(Math.cos(a) * 0.35, -0.6, Math.sin(a) * 0.35); bal.add(rp); } return r.root; }, BalloonBomber);

// ============================================================ 4. Storm Petrel (flock)
class StormPetrel extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, hp: 1, speed: 6, gravity: 0, windborne: true, loot: part.props?.member ? 'none' : 'cloud_feather_coin' }); this.wings = [this.object3D.getObjectByName('wingL'), this.object3D.getObjectByName('wingR')]; this.ang = Math.random() * 6; this.cd = 1.5 + Math.random() * 2; this.setState('circle'); this.flockCalled = !!this.props.member; this.flockDelay = .15; this.R = 3 + Math.random() * 2; }
  think(dt, ctx) {
    if(!this.flockCalled&&(this.flockDelay-=dt)<=0){
      this.flockCalled=true;
      const n=Math.min(8,Math.round(num(this.props.flock,3)));
      for(let i=0;i<n;i++){
        const at=_v.set(this.pos.x+Math.cos(i*2)*1.5,this.pos.y+(i%2)*.6,this.pos.z+Math.sin(i*2)*1.5);
        const member=spawnPart(ctx,'cloud_storm_petrel',at,this.yaw,{member:true,flock:0});
        this.skyCrew?.recruit(member);
      }
    }
    const p = this.plr(); const d = this.toPlayer(_v);
    if (this.state === 'circle') { this.ang += dt * 1.3; const c = p && d < 16 ? p.pos : this.home; const cy = p && d < 16 ? p.pos.y + 3.5 : this.home.y + 1; this.flyTo(dt, c.x + Math.cos(this.ang) * this.R, cy + Math.sin(this.ang * 2) * 0.5, c.z + Math.sin(this.ang) * this.R, this.speed, 3);
      if (p && d < 16 && (this.cd -= dt) <= 0) { this.setState('dive'); const g=ctx.worldRef?.gravity;
        this.diveTo=g?g.aimPoint(p,.8,new THREE.Vector3()):p.pos.clone().setY(p.pos.y+.8);
        if(this.gravityFrame)this.diveTo.applyQuaternion(this.gravityFrame.q); this.sfx('whistle', { pitch: 2 }); } }
    else if(this.state==='dive'){
      _v.copy(this.diveTo);
      if(this.gravityFrame)_v.applyQuaternion(this.gravityFrame.inv);
      const dd=this.flyTo(dt,_v.x,_v.y,_v.z,12,8),g=ctx.worldRef?.gravity;
      if(p&&this.center().distanceTo(g?g.aimPoint(p,.8,_w):_w.copy(p.pos).setY(p.pos.y+.8))<.9)this.hurtPlayer(1,.8);
      if(dd<.6||this.stateT>1.4){this.setState('circle');this.cd=2+Math.random()*2.5}
    }
  }
  animate() { const k = this.state === 'dive' ? 0.2 : Math.sin(this.t * 14) * 0.7; if (this.wings[0]) this.wings[0].rotation.z = k; if (this.wings[1]) this.wings[1].rotation.z = -k; }
}
export const stormPetrel = enemy('cloud_storm_petrel', 'Storm Petrel', 'Slate-grey seabird of the high winds that hunts in flocks: circles overhead, then dive-bombs. Set Flock for how many friends it brings', [0.8, 0.6, 0.8],
  { tags: ['bird', 'flying', 'swarm', 'flock', 'diver'], props: { hp: HP(1), speed: SPEED(6), flock: { type: 'number', label: 'Flock size (extra birds)', default: 3, min: 0, max: 8, step: 1 }, member: { type: 'bool', label: 'Flock member (internal)', default: false }, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(0.6); const g = r.inner; const b = kit.blob(0.2, F.m('storm'), undefined, 0.9, 0.8, 1.6); b.position.y = 0.15; g.add(b); const belly = kit.blob(0.16, F.m('canvas'), undefined, 0.8, 0.6, 1.3); belly.position.y = 0.13; g.add(belly);
    const hd = ball(kit, 0.13, F.m('stormDark')); hd.position.set(0, 0.42, 0.25); g.add(hd); const bk = coneC(kit, 0.04, 0.16, F.m('gold'), 5); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.4, 0.42); g.add(bk); const e = F.eyes('angry'); e.scale.setScalar(0.3); e.position.set(0, 0.46, 0.34); g.add(e);
    for (const sx of [-1, 1]) { const w = named(kit.group(), sx < 0 ? 'wingL' : 'wingR'); w.position.set(sx * 0.15, 0.32, 0); g.add(w); const wm = kit.box(0.6, 0.03, 0.26, F.m('stormDark')); wm.position.x = sx * 0.3; w.add(wm); const tip = kit.box(0.2, 0.03, 0.2, F.m('light')); tip.position.x = sx * 0.55; w.add(tip); }
    const tail = kit.box(0.14, 0.03, 0.25, F.m('stormDark')); tail.position.set(0, 0.25, -0.35); g.add(tail); return r.root; }, StormPetrel);

// ============================================================ 5. Ballast Brute (falls through weak decks)
class BallastBrute extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 2.0, hp: 5, speed: 1.5, heavy: true, stompable: false, resist: { slash: 0.5, pierce: 0.5 }, weak: { blunt: 1.5 }, loot: 'cloud_sky_pearl' }); this.cd = 2; this.armL = this.object3D.getObjectByName('armL'); this.armR = this.object3D.getObjectByName('armR'); this.setState('stomp'); }
  onStomp() { this.bouncePlayer(12); this.poke(-0.5); this.sfx('bounce', { pitch: 0.6 }); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'stomp') { if (d < 14) this.chase(dt, this.speed, 1, 3); else this.patrol(dt, 1); if (d < 5 && this.cd <= 0 && this.body.grounded) { this.setState('leap'); this.body.vel.y = 13; this.body.grounded = false; this.walk(d * 1.1); this.sfx('roar', { pitch: 0.7 }); } }
    else if (this.state === 'leap') { if (this.stateT > 0.2 && this.body.grounded) { this.slam(ctx); this.setState('recover'); this.cd = 3; } }
    else if (this.state === 'recover') { this.stopH(dt, 40); if (this.stateT > 1.4) this.setState('stomp'); }
  }
  slam(ctx) {
    this.sfx('pound'); this.shake(0.4, 250); this.fx('ring', this.pos.clone(), { size: 4, color: 0xdbe8f7 }); this.fx('dust', this.pos.clone(), { count: 16 });
    const p = this.plr(); if (p && p.grounded !== false && this.toPlayer(_v) < 3.6 && Math.abs(this.playerDY()) < 1.2) this.hurtPlayer(1, 2);
    for (const deck of liveSet(ctx, 'cloud_weak_deck')) if (deck.alive !== false && Math.hypot(deck.pos.x - this.pos.x, deck.pos.z - this.pos.z) < 3 && Math.abs(deck.pos.y - this.pos.y) < 1.5) deck.crack?.(true);
  }
  animate() { const lift = this.state === 'leap' ? -2.6 : -0.3 + Math.sin(this.t * 2) * 0.15; if (this.armL) this.armL.rotation.x = lift; if (this.armR) this.armR.rotation.x = lift; }
}
export const ballastBrute = enemy('cloud_ballast_brute', 'Ballast Brute', 'Huge corsair hauling ballast weights: leaps and slams the deck in a shockwave. Its slams SMASH Weak Decks (it may fall right through!). Stomping just bounces off; hit it with blunt blows', [1.8, 2.2, 1.8],
  { tags: ['pirate', 'brute', 'heavy', 'pound', 'big'], tier: 1, props: { hp: HP(5), speed: SPEED(1.5), patrol: PATROL, loot: LOOT('cloud_sky_pearl') } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(2.0); const b = corsairBody(kit, F, { coat: 'woodDark', sash: 'stormDark', hatC: 'cadetDark', beard: 0xb05a2a }); b.scale.set(1.5, 1.3, 1.4); r.inner.add(b);
    for (const nm of ['armL', 'armR']) { const a = b.getObjectByName(nm); const w = kit.cyl(0.22, 0.22, 0.32, F.m('iron'), 10); w.rotation.z = Math.PI / 2; w.position.y = -0.6; a.add(w); for (const sx of [-1, 1]) { const ring = kit.cyl(0.24, 0.24, 0.04, F.m('copper'), 10); ring.rotation.z = Math.PI / 2; ring.position.set(sx * 0.16, -0.6, 0); a.add(ring); } }
    const sack = kit.blob(0.32, F.m('canvasDark'), undefined, 1, 1.1, 0.8); sack.position.set(0, 0.5, -0.45); b.add(sack); return r.root; }, BallastBrute);

// ============================================================ 6. Propeller Imp (stalls your engine)
class PropellerImp extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.7, hp: 1, speed: 7, gravity: 0, windborne: true, contactDamage: 0 }); this.prop = this.object3D.getObjectByName('prop'); this.latched = null; this.cd = 1; this.setState('buzz'); this.ang = Math.random() * 6; }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v);
    if (this.state === 'buzz') { this.ang += dt * 2; const c = p && d < 18 ? p.pos : this.home; this.flyTo(dt, c.x + Math.cos(this.ang) * 3, c.y + 2 + Math.sin(this.t * 3) * 0.5, c.z + Math.sin(this.ang) * 3, this.speed * 0.6, 3);
      if (p && d < 14 && (this.cd -= dt) <= 0) { this.setState('dart'); this.sfx('whistle', { pitch: 2.4 }); } }
    else if (this.state === 'dart') { const veh = p?.mounted && (p.mounted.isCraft || p.mounted.isMount) ? p.mounted : null; const tgt = veh ? veh.pos : p?.pos; if (!tgt) { this.setState('buzz'); return; }
      this.flyTo(dt, tgt.x, tgt.y + 0.9, tgt.z, this.speed, 6); const dd = this.center().distanceTo(_w.set(tgt.x, tgt.y + 0.9, tgt.z));
      if (dd < 1.4) { if (veh) { this.latched = veh; this.setState('latch'); this.sfx('clang', { pitch: 1.8 }); toast(ctx, 'A Propeller Imp is jamming your engine! Shake it off - attack!'); } else { this.hurtPlayer(1, 0.6); this.setState('buzz'); this.cd = 2.5; } }
      else if (this.stateT > 2.5) { this.setState('buzz'); this.cd = 1.5; } }
    else if (this.state === 'latch') { const v = this.latched; if (!v || v.alive === false || p?.mounted !== v) { this.latched = null; this.setState('buzz'); this.cd = 3; return; }
      this.body.vel.set(0, 0, 0); this.pos.set(v.pos.x + Math.sin(v.yaw + 2.4) * 0.8, v.pos.y + 1.2, v.pos.z + Math.cos(v.yaw + 2.4) * 0.8);
      if (typeof v.speed === 'number') v.speed *= Math.max(0, 1 - dt * 1.5); if (typeof v.fuel === 'number') v.fuel = Math.max(0, v.fuel - 20 * dt); if (Math.random() < dt * 8) this.fx('smoke', this.center(), { count: 1 });
      if (ctx.input?.attack?.pressed || this.stateT > 7) { this.latched = null; this.setState('buzz'); this.cd = 3; this.body.vel.set(0, 6, 0); this.sfx('whoosh'); } }
  }
  animate(dt) { if (this.prop) this.prop.rotation.y += dt * (this.state === 'latch' ? 8 : 40); }
}
export const propellerImp = enemy('cloud_propeller_imp', 'Propeller Imp', 'Buzzing gremlin with a beanie propeller: darts at you, or LATCHES onto your skiff / mount and stalls its engine (drains speed and fuel) until you attack to shake it off', [0.8, 0.9, 0.8],
  { tags: ['gremlin', 'flying', 'imp', 'saboteur', 'small'], props: { hp: HP(1), speed: SPEED(7), loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(0.7); const g = r.inner; const b = ball(kit, 0.28, F.m(0x8ac060)); b.position.y = 0.32; g.add(b); const e = F.eyes('angry'); e.scale.setScalar(0.45); e.position.set(0, 0.38, 0.24); g.add(e);
    const grin = kit.box(0.2, 0.03, 0.02, F.m('dark')); grin.position.set(0, 0.22, 0.27); g.add(grin); for (const sx of [-1, 1]) { const ear = coneC(kit, 0.06, 0.22, F.m(0x8ac060), 5); ear.rotation.z = -sx * 1.3; ear.position.set(sx * 0.3, 0.42, 0); g.add(ear); }
    const cap = kit.cyl(0.2, 0.24, 0.1, F.m('cadet'), 12); cap.position.y = 0.55; g.add(cap); const stem = kit.cyl(0.02, 0.02, 0.14, F.m('copper'), 5); stem.position.y = 0.64; g.add(stem);
    const pr = named(kit.group(), 'prop'); pr.position.y = 0.78; g.add(pr); for (let i = 0; i < 3; i++) { const bl = kit.box(0.4, 0.02, 0.08, F.m(i ? 'gold' : 'navy')); bl.geometry.translate(0.2, 0, 0); bl.rotation.y = (i / 3) * Math.PI * 2; pr.add(bl); }
    const wr = kit.box(0.06, 0.25, 0.06, F.m('iron')); wr.position.set(0.28, 0.1, 0.1); wr.rotation.z = 0.5; g.add(wr); return r.root; }, PropellerImp);

// ============================================================ 7. Thunder Eel-cloud
class ThunderEel extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1, hp: 3, speed: 2.5, gravity: 0, windborne: true, weak: { water: 2 }, resist: { shock: 0 } }); this.segs = []; for (let i = 0; i < 5; i++) { const s = this.object3D.getObjectByName('seg' + i); if (s) this.segs.push(s); } this.cd = 2.5; this.glowO = this.object3D.getObjectByName('spark'); this.setState('drift'); }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v);
    const R = num(this.props.patrol, 5); this.flyTo(dt, this.home.x + Math.sin(this.t * 0.5) * R, this.home.y + 1 + Math.sin(this.t * 1.1) * 0.8, this.home.z + Math.sin(this.t * 0.25) * R, this.speed, 2);
    if (this.state === 'drift') { if (p && d < num(this.props.range, 16) && (this.cd -= dt) <= 0) { this.setState('charge'); this.sfx('zap', { pitch: 0.6 }); this.showAlert(); } }
    else if (this.state === 'charge') { if (Math.random() < dt * 20) this.fx('shock', this.center(), { count: 1, color: 0xfff36a }); if (this.stateT > 0.9) { const at = p ? p.pos.clone() : this.pos.clone(); strikeCloud(this,at,1.6,.85); this.setState('drift'); this.cd = num(this.props.interval, 3.5); } }
  }
  onTouch() { if (this.hurtPlayer(1, 1)) this.fx('shock', this.center(), { count: 8, color: 0xfff36a }); }
  animate() { this.segs.forEach((s, i) => { s.position.y = Math.sin(this.t * 3 - i * 0.8) * 0.25 + 0.5; s.position.x = Math.sin(this.t * 2 - i * 0.6) * 0.15 * i; }); if (this.glowO) this.glowO.visible = this.state === 'charge' && Math.sin(this.t * 40) > -0.3; }
}
export const thunderEel = enemy('cloud_thunder_eel', 'Thunder Eel-cloud', 'A long eel woven from a storm cloud: undulates through the air and calls lightning down where you stand (watch the ring and move!). Shocking to touch', [1.6, 1.4, 3],
  { tags: ['eel', 'storm', 'lightning', 'flying', 'cloud', 'caster'], tier: 1, material: 'water', props: { hp: HP(3), speed: SPEED(2.5), patrol: { type: 'number', label: 'Drift range (m)', default: 5, min: 0, max: 20, step: 1 }, range: { type: 'number', label: 'Strike range', default: 16, min: 4, max: 40, step: 1 }, interval: { type: 'number', label: 'Strike interval (s)', default: 3.5, min: 1, max: 12, step: 0.5 }, loot: LOOT('cloud_static_jar') } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(1); const g = r.inner;
    for (let i = 0; i < 5; i++) { const s = named(kit.group(), 'seg' + i); s.position.z = 0.9 - i * 0.55; g.add(s); const cl = puff(kit, 0.9 - i * 0.1, 0.6 - i * 0.05, 0.8 - i * 0.08, F.m(i % 2 ? 'storm' : 'stormDark'), false); cl.position.y = -0.3; s.add(cl); if (i === 4) { const fin = coneC(kit, 0.25, 0.5, F.m('storm'), 4); fin.rotation.x = -Math.PI / 2; fin.position.set(0, 0, -0.4); fin.scale.x = 0.3; s.add(fin); } }
    const hd = g.getObjectByName('seg0'); const e = F.eyes('glow'); e.scale.setScalar(0.6); e.position.set(0, 0.15, 0.4); hd.add(e); for (const sx of [-1, 1]) { const w = kit.cyl(0.015, 0.01, 0.5, F.g('bolt', 1), 4); w.rotation.z = sx * 1.2; w.position.set(sx * 0.3, 0, 0.35); hd.add(w); }
    const sp = named(kit.group(), 'spark'); sp.visible = false; hd.add(sp); for (let i = 0; i < 3; i++) { const b = boltMesh(kit, 0.7); b.position.set((i - 1) * 0.4, 0.2, 0); b.rotation.z = (i - 1) * 0.4; sp.add(b); } return r.root; }, ThunderEel);

// ============================================================ 8. Puffling
class Puffling extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.9, hp: 1, speed: 2.2 }); this.hopT = Math.random(); this.setState('wander'); }
  onStomp(player, ctx) { this.bouncePlayer(num(this.props.bounce, 18)); this.sfx('bounce', { pitch: 1.4 }); this.fx('poof', this.center(), { count: 12, color: 0xffffff }); this.die('poof'); }
  think(dt) {
    const d = this.toPlayer(_v); this.hopT -= dt;
    if (d < 9) this.turnToPlayer(4, dt); else if (this._wall) { this.yaw += Math.PI; this._wall = false; }
    if (this.body.grounded) { this.stopH(dt, 20); if (this.hopT <= 0 && !(this.ledgeAhead(0.6))) { this.hopT = 0.7 + Math.random() * 0.4; this.body.vel.y = 6; this.body.grounded = false; this.walk(d < 9 ? this.speed * 1.4 : this.speed); this.poke(0.5); } }
  }
  animate() { this.rig.spin.scale.y = 1 + Math.sin(this.t * 6) * 0.05; }
}
export const puffling = enemy('cloud_puffling', 'Puffling', 'A grumpy little cumulus that hops after you. Stomp it for a HUGE springy bounce (it bursts into mist)', [1, 1, 1],
  { tags: ['cloud', 'cute', 'hopper', 'bounce', 'small'], props: { hp: HP(1), speed: SPEED(2.2), bounce: { type: 'number', label: 'Stomp bounce', default: 18, min: 8, max: 30, step: 1 }, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(0.9); const g = r.inner; const c = puff(kit, 1.0, 0.85, 0.9); g.add(c); const e = F.eyes('angry'); e.scale.setScalar(0.6); e.position.set(0, 0.5, 0.42); g.add(e);
    const ch = kit.box(0.12, 0.03, 0.02, F.m('pink')); ch.position.set(0.22, 0.4, 0.44); g.add(ch); const ch2 = ch.clone(); ch2.position.x = -0.22; g.add(ch2); return r.root; }, Puffling);

// ============================================================ 9. Deck Swabber
class DeckSwabber extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.2, hp: 2, speed: 1.8 }); this.mop = this.object3D.getObjectByName('mop'); this.setState('swab'); this.cd = 1; }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'swab') { this.patrol(dt, this.speed); if (d < 9 && Math.abs(this.playerDY()) < 1.5 && this.cd <= 0) { this.showAlert(); this.setState('wind'); } }
    else if (this.state === 'wind') { this.stopH(dt); this.turnToPlayer(8, dt); if (this.stateT > 0.5) { this.setState('slide'); this.sfx('whoosh', { pitch: 1.5 }); } }
    else if (this.state === 'slide') { this.walk(num(this.props.charge, 8)); this.strike(1.3, 0.2, 1, 1.6); if (Math.random() < dt * 20) this.fx('splash', this.pos.clone(), { count: 1 }); if (this._wall || this.stateT > 1.4 || (this.body.grounded && this.ledgeAhead(0.6))) { this._wall = false; this.setState('slip'); this.sfx('splash'); } }
    else if (this.state === 'slip') { this.stopH(dt, 12); if (this.stateT > 1.3) { this.setState('swab'); this.cd = 2; } }
  }
  animate() { if (this.mop) this.mop.rotation.x = this.state === 'slide' ? 1.2 : 0.4 + Math.sin(this.t * 6) * 0.3; this.rig.spin.rotation.z = this.state === 'slip' ? Math.sin(this.t * 10) * 0.3 : 0; }
}
export const deckSwabber = enemy('cloud_deck_swabber', 'Deck Swabber', 'Corsair deckhand with a soapy mop: winds up and belly-slides across the deck at you, then slips over. Hit it while it is down', [0.9, 1.3, 0.9],
  { tags: ['pirate', 'charger', 'deckhand', 'slide'], props: { hp: HP(2), speed: SPEED(1.8), charge: SPEED(8), patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(1.2); const b = corsairBody(kit, F, { coat: 'canvas', sash: 'cadet', hat: false, eyes: 'round' }); b.scale.setScalar(0.8); r.inner.add(b); const hd = b.getObjectByName('head'); const band = kit.cyl(0.26, 0.26, 0.1, F.m('cadet'), 12); band.position.y = 0.1; hd.add(band);
    const mop = named(kit.group(), 'mop'); mop.position.set(0.3, 0.6, 0.2); r.inner.add(mop); const st = kit.cyl(0.03, 0.03, 1.2, F.m('woodLight'), 6); st.position.y = -0.2; mop.add(st); const hdm = kit.blob(0.14, F.m('canvasDark'), undefined, 1.2, 1.2, 1.2); hdm.position.y = -0.4; mop.add(hdm);
    const bucket = kit.cyl(0.14, 0.11, 0.22, F.m('woodDark'), 8); bucket.position.set(-0.4, 0, 0.1); r.inner.add(bucket); return r.root; }, DeckSwabber);

// ============================================================ 10. Cannon Gremlin (deck turret)
class CannonGremlin extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.2, hp: 3, heavy: true, stompable: true, resist: { slash: 0.7 } }); this.barrel = this.object3D.getObjectByName('barrel'); this.cd = 2; this.recoil = 0; this.body.vel.set(0, 0, 0); }
  think(dt) {
    this.stopH(dt, 60); const d = this.toPlayer(_v); const p = this.plr(); this.cd -= dt;
    if (p && d < num(this.props.range, 22)) { this.turnToPlayer(1.6, dt); if (this.cd <= 0 && d > 2.5) { this.cd = num(this.props.interval, 3); const from = this.center().clone().setY(this.pos.y + 1).addScaledVector(fwd(this.yaw), 1.1); this.shoot('cloud_cannonball', from, lobDir(from, p.pos, 16, 20, _w).clone()); this.recoil = 0.35; this.sfx('cannon'); this.fx('smoke', from, { count: 6 }); this.shake(0.1, 100); } }
  }
  animate(dt) { if (this.recoil > 0) this.recoil -= dt; if (this.barrel) this.barrel.position.z = 0.25 - Math.max(0, this.recoil) * 0.6; }
}
export const cannonGremlin = enemy('cloud_cannon_gremlin', 'Cannon Gremlin', 'A gremlin gunner crewing a brass deck cannon: turns slowly and lobs cannonballs at you. Get close (it cannot hit you at point blank) and stomp it', [1.6, 1.4, 1.8],
  { tags: ['turret', 'cannon', 'artillery', 'gremlin', 'pirate'], props: { hp: HP(3), range: { type: 'number', label: 'Range', default: 22, min: 6, max: 40, step: 1 }, interval: { type: 'number', label: 'Fire interval (s)', default: 3, min: 1, max: 10, step: 0.5 }, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(1.2); const g = r.inner; const carriage = F.panel(1.1, 0.4, 1.4, 'woodDark', 0.05); g.add(carriage); for (const sx of [-1, 1]) for (const z of [-0.45, 0.45]) { const w = cylC(kit, 0.2, 0.2, 0.12, F.m('wood'), 10); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.6, 0.2, z); g.add(w); }
    const br = named(kit.group(), 'barrel'); br.position.set(0, 0.62, 0.25); g.add(br); const bar = cylC(kit, 0.2, 0.26, 1.3, F.m('copper'), 12); bar.rotation.x = Math.PI / 2 - 0.25; br.add(bar); const muz = torusC(kit, 0.2, 0.05, F.m('copperDark'), undefined, 12); muz.position.set(0, 0.16, 0.62); muz.rotation.x = -0.25; br.add(muz);
    const gr = ball(kit, 0.24, F.m(0x8ac060)); gr.position.set(0.0, 0.8, -0.5); g.add(gr); const e = F.eyes('angry'); e.scale.setScalar(0.4); e.position.set(0, 0.86, -0.3); g.add(e); const hat = tricorn(kit, 0.7); hat.position.set(0, 1.0, -0.5); g.add(hat);
    const pile = kit.group(); pile.position.set(-0.45, 0.4, -0.5); g.add(pile); for (let i = 0; i < 3; i++) { const c = ball(kit, 0.1, F.m('iron')); c.position.set(i * 0.12 - 0.12, 0.1, 0); pile.add(c); } return r.root; }, CannonGremlin);

// ============================================================ 11. Gust Sprite
class GustSprite extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.9, hp: 1, speed: 2.5, gravity: 0, windborne: true, contactDamage: 0 }); this.cheeks = this.object3D.getObjectByName('cheeks'); this.cd = 2; this.setState('float'); this.blowT = 0; }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v);
    this.flyTo(dt, this.home.x + Math.sin(this.t * 0.7) * 1.5, this.home.y + 1.5 + Math.sin(this.t * 1.7) * 0.3, this.home.z + Math.cos(this.t * 0.5) * 1.5, this.speed, 2);
    if (p && d < 12) this.turnToPlayer(5, dt);
    if (this.state === 'float') { if (p && d < num(this.props.range, 10) && (this.cd -= dt) <= 0) { this.setState('inhale'); this.sfx('whoosh', { pitch: 0.4, volume: 0.4 }); } }
    else if (this.state === 'inhale') { if (this.stateT > 0.8) { this.setState('blow'); this.sfx('whoosh', { pitch: 0.7 }); } }
    else if (this.state === 'blow') {
      const f = fwd(this.yaw); if (p && !p.dead && d < num(this.props.range, 10) + 2) { const dot = (f.x * _v.x + f.z * _v.z); if (dot > 0.6) { const F = num(this.props.force, 14); if (p.mounted) { p.mounted.pos.x += f.x * F * 0.5 * dt; p.mounted.pos.z += f.z * F * 0.5 * dt; } else p.addExternalVelocity?.(_w.set(f.x * F, 1.5, f.z * F)); } }
      if (Math.random() < dt * 20) this.fx('poof', this.center().addScaledVector(f, 1 + Math.random() * 4), { count: 1, color: 0xffffff, speed: 3 });
      if (this.stateT > 1.3) { this.setState('float'); this.cd = num(this.props.interval, 3); }
    }
  }
  animate() { if (this.cheeks) { const s = this.state === 'inhale' ? 1 + this.stateT * 0.6 : this.state === 'blow' ? 0.8 : 1; this.cheeks.scale.setScalar(s); } }
}
export const gustSprite = enemy('cloud_gust_sprite', 'Gust Sprite', 'A puff-cheeked wind spirit: inhales, then blasts a gale that shoves you (no damage... unless there is a long drop behind you). Pop it with one hit', [1, 1, 1],
  { tags: ['wind', 'spirit', 'flying', 'push', 'hazard'], props: { hp: HP(1), range: { type: 'number', label: 'Range', default: 10, min: 3, max: 30, step: 1 }, force: { type: 'number', label: 'Gust force', default: 14, min: 3, max: 30, step: 1 }, interval: { type: 'number', label: 'Interval (s)', default: 3, min: 1, max: 10, step: 0.5 }, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(0.9); const g = r.inner; const c = named(kit.group(), 'cheeks'); c.position.y = 0.45; g.add(c); const b = ball(kit, 0.4, F.m('cloud')); c.add(b); for (const sx of [-1, 1]) { const ck = ball(kit, 0.16, F.m('sky')); ck.position.set(sx * 0.28, -0.05, 0.22); c.add(ck); }
    const e = F.eyes('round'); e.scale.setScalar(0.55); e.position.set(0, 0.55, 0.34); g.add(e); const mouth = torusC(kit, 0.07, 0.03, F.m('skyDeep'), undefined, 10); mouth.position.set(0, 0.35, 0.4); g.add(mouth);
    for (let i = 0; i < 3; i++) { const t = torusC(kit, 0.15 + i * 0.06, 0.02, F.m('cloudShade'), undefined, 10, Math.PI); t.rotation.set(0, 0, Math.PI / 2); t.position.set(0, 0.45, -0.4 - i * 0.12); g.add(t); } return r.root; }, GustSprite);

// ============================================================ 12. Hail Hopper
class HailHopper extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8, hp: 2, speed: 3, weak: { fire: 2 }, resist: { ice: 0 } }); this.hopT = 1; }
  think(dt) {
    const d = this.toPlayer(_v); this.hopT -= dt;
    if (this.body.grounded) { this.stopH(dt, 25); if (this.hopT <= 0) { this.hopT = 1.1; if (d < 12) this.turnToPlayer(20, 1); else this.yaw += (Math.random() - 0.5) * 2; if (!this.ledgeAhead(1)) { this.body.vel.y = 8; this.body.grounded = false; this.walk(d < 12 ? this.speed * 1.5 : this.speed); this.sfx('jump', { pitch: 1.8, volume: 0.4 }); } } }
    else this.strike(1.0, -1, 1, 1);
  }
  onDeath(style, hit) { super.onDeath(style, hit); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; this.shoot('cloud_hail_shard', this.center().clone(), new THREE.Vector3(Math.sin(a), 0.6, Math.cos(a)).normalize()); } this.fx('ice', this.center(), { count: 12 }); }
  animate() { this.rig.spin.rotation.x = this.body.grounded ? 0 : -0.3; }
}
export const hailHopper = enemy('cloud_hail_hopper', 'Hail Hopper', 'An icy beetle with a hailstone shell: hops toward you, and SHATTERS into flying hail when beaten. Fire melts it fast', [1, 0.9, 1],
  { tags: ['bug', 'beetle', 'ice', 'hopper', 'hail'], material: 'ice', props: { hp: HP(2), speed: SPEED(3), loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(0.8); const g = r.inner; const shell = kit.blob(0.45, kit.mat(0xd6f3ff, { emissive: 0x2a5a7a, emissiveIntensity: 0.3 }), undefined, 1, 0.7, 1.1); shell.position.y = 0.15; g.add(shell);
    for (let i = 0; i < 6; i++) { const c = new THREE.OctahedronGeometry(0.12, 0); const m = kit.mesh(c, kit.mat(0xffffff)); m.position.set(Math.sin(i * 1.1) * 0.3, 0.6 + (i % 2) * 0.05, Math.cos(i * 1.1) * 0.3); g.add(m); }
    const hd = ball(kit, 0.18, F.m('navy')); hd.position.set(0, 0.3, 0.45); g.add(hd); const e = F.eyes('angry'); e.scale.setScalar(0.4); e.position.set(0, 0.36, 0.6); g.add(e);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const l = kit.box(0.35, 0.05, 0.05, F.m('navy')); l.geometry.translate(sx * 0.17, 0, 0); l.position.set(sx * 0.35, 0.15, -0.2 + i * 0.22); l.rotation.z = -sx * 0.5; g.add(l); } return r.root; }, HailHopper);

// ============================================================ 13. Rigging Rat
class RiggingRat extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.5, hp: 1, speed: 4.5 }); this.tail = this.object3D.getObjectByName('tail'); this.cd = 0; this.setState('scurry'); }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'scurry') { if (d < 10) this.chase(dt, this.speed, 1, 8); else this.patrol(dt, this.speed * 0.6); if (d < 3 && this.cd <= 0 && this.body.grounded) { this.setState('pounce'); this.body.vel.y = 9; this.body.grounded = false; this.walk(7); this.sfx('jump', { pitch: 2 }); } }
    else if (this.state === 'pounce') { this.strike(1.0, -1, 1, 1); if (this.stateT > 0.2 && this.body.grounded) { this.setState('scurry'); this.cd = 1.5; } }
  }
  animate() { if (this.tail) this.tail.rotation.y = Math.sin(this.t * 12) * 0.5; }
}
export const riggingRat = enemy('cloud_rigging_rat', 'Rigging Rat', 'A ship rat in a tiny bandana: scurries along decks and rigging and pounces at your ankles', [0.7, 0.6, 1],
  { tags: ['rat', 'critter', 'small', 'fast', 'pounce'], props: { hp: HP(1), speed: SPEED(4.5), patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = CK(kit); const r = F.rigBase(0.5); const g = r.inner; const b = kit.blob(0.24, F.m('storm'), undefined, 0.9, 0.8, 1.5); g.add(b); const hd = kit.blob(0.15, F.m('storm'), undefined, 1, 0.9, 1.3); hd.position.set(0, 0.15, 0.36); g.add(hd);
    const nose = ball(kit, 0.04, F.m('pink')); nose.position.set(0, 0.24, 0.56); g.add(nose); const e = F.eyes('angry'); e.scale.setScalar(0.3); e.position.set(0, 0.32, 0.46); g.add(e); for (const sx of [-1, 1]) { const ear = cylC(kit, 0.09, 0.09, 0.03, F.m('pink'), 10); ear.rotation.x = Math.PI / 2; ear.position.set(sx * 0.13, 0.42, 0.3); g.add(ear); }
    const band = kit.box(0.26, 0.05, 0.26, F.m('cadet')); band.position.set(0, 0.36, 0.34); g.add(band); const tail = named(kit.group(), 'tail'); tail.position.set(0, 0.15, -0.35); g.add(tail); const tl = kit.cyl(0.02, 0.03, 0.6, F.m('pink'), 5); tl.rotation.x = -Math.PI / 2 + 0.3; tail.add(tl); return r.root; }, RiggingRat);

export const ENEMIES = [galeCorsair, kiteSniper, balloonBomber, stormPetrel, ballastBrute, propellerImp, thunderEel, puffling, deckSwabber, cannonGremlin, gustSprite, hailHopper, riggingRat];
