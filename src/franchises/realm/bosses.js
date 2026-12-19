// realm bosses: MB Ser Cinder (mounted charge + parry windows) and B Wyrm Emberjaw (flies, fire-breath lanes, lands to be struck).
import { arc } from '../../parts/mech_gizmo.js';
import * as THREE from 'three';
import { C, R, glowMat, RealmFoe, addEyes } from './common.js';
import { strike, frontal, shoot, dropCoins, finishRig } from './enemies.js';

const _v = new THREE.Vector3();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const pnum = (part, k, d) => { const v = Number(part?.props?.[k]); return Number.isFinite(v) && part?.props?.[k] !== undefined ? v : d; };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };

// ================================================================== Ser Cinder
export function horseMesh(kit, o = {}) {
  const F = R(kit); const g = kit.group(); const coat = F.m(o.coat ?? 0x5a3a2a), mane = F.m(o.mane ?? 0x2b1d14);
  const body = kit.capsule(0.42, 1.0, coat); body.rotation.x = Math.PI / 2; body.position.set(0, 1.15, -1.0); g.add(body);
  const neck = kit.cyl(0.2, 0.28, 0.75, coat, 10); neck.position.set(0, 1.35, 0.6); neck.rotation.x = 0.6; g.add(neck);
  const head = kit.roundedBox(0.3, 0.32, 0.62, 0.1, coat); head.position.set(0, 1.78, 0.95); head.rotation.x = 0.5; g.add(head);
  const muz = kit.roundedBox(0.26, 0.24, 0.22, 0.08, F.m(o.muzzle ?? 0x3a2418)); muz.position.set(0, 1.6, 1.25); muz.rotation.x = 0.5; g.add(muz);
  for (const s of [-1, 1]) { const ear = kit.cone(0.06, 0.16, coat, 5); ear.position.set(s * 0.1, 2.0, 0.85); g.add(ear); const e = kit.sphere(0.045, F.m(0x111111)); e.position.set(s * 0.15, 1.88, 1.05); g.add(e); }
  const mn = kit.box(0.08, 0.5, 0.6, mane); mn.position.set(0, 1.55, 0.5); mn.rotation.x = 0.6; g.add(mn);
  const tail = kit.cone(0.12, 0.6, mane, 6); tail.position.set(0, 0.7, -1.05); tail.rotation.x = 2.7; g.add(tail);
  const legs = [];
  for (const [x, z] of [[-0.25, 0.45], [0.25, 0.45], [-0.25, -0.5], [0.25, -0.5]]) { const l = kit.group(); l.position.set(x, 0.85, z); const leg = kit.cyl(0.08, 0.1, 0.8, coat, 8); leg.position.y = -0.8; l.add(leg); const hoof = kit.cyl(0.11, 0.11, 0.1, F.m(0x222222), 8); hoof.position.y = -0.85; l.add(hoof); g.add(l); legs.push(l); }
  g.userData.legs = legs;
  if (o.caparison) {
    const cap = kit.box(0.95, 0.55, 1.25, F.m(o.caparison)); cap.position.set(0, 0.85, -0.2); g.add(cap);
    for (const s of [-1, 1]) { const tr = kit.box(0.02, 0.08, 1.27, glowMat(F, o.trim ?? C.ember, 0.7)); tr.position.set(s * 0.48, 0.85, -0.2); g.add(tr); const em = kit.sphere(0.12, F.m(C.gold)); em.position.set(s * 0.49, 1.1, -0.2); em.scale.x = 0.3; g.add(em); }
    const chanfron = kit.roundedBox(0.32, 0.18, 0.5, 0.05, F.m(C.steelDark)); chanfron.position.set(0, 1.92, 0.95); chanfron.rotation.x = 0.5; g.add(chanfron);
    const horn = kit.cone(0.05, 0.25, F.m(C.gold), 6); horn.position.set(0, 2.05, 1.15); horn.rotation.x = 1.0; g.add(horn);
  }
  if (o.saddle) { const sd = kit.roundedBox(0.55, 0.14, 0.55, 0.05, F.m(o.saddle)); sd.position.set(0, 1.55, -0.1); g.add(sd); }
  return g;
}
function knightMesh(kit) {
  const F = R(kit); const g = kit.group(); const A = F.m(0x3a3440), E = F.m(C.ember);
  const body = kit.roundedBox(0.6, 0.65, 0.42, 0.12, A); body.position.y = 0.3; g.add(body);
  const tabard = kit.box(0.45, 0.6, 0.05, F.m(0x8a2a1a)); tabard.position.set(0, 0.3, 0.22); g.add(tabard);
  const sun = kit.sphere(0.1, glowMat(F, C.ember, 1.2)); sun.position.set(0, 0.68, 0.25); g.add(sun);
  const helm = kit.cyl(0.24, 0.26, 0.4, A, 12); helm.position.y = 0.95; g.add(helm);
  const visor = kit.box(0.34, 0.05, 0.08, glowMat(F, C.ember, 1.4)); visor.position.set(0, 1.18, 0.22); g.add(visor);
  for (let i = 0; i < 5; i++) { const pl = kit.cone(0.06, 0.4 - i * 0.04, E, 5); pl.position.set(0, 1.32, -0.05 - i * 0.07); pl.rotation.x = -0.4 - i * 0.15; pl.material = glowMat(F, i % 2 ? C.flame : C.ember, 0.8); g.add(pl); }
  for (const s of [-1, 1]) { const p = kit.sphere(0.17, A); p.position.set(s * 0.38, 0.72, 0); g.add(p); const sp = kit.cone(0.05, 0.16, E, 5); sp.position.set(s * 0.45, 0.85, 0); g.add(sp); }
  const sh = kit.group(); sh.name = 'shield'; sh.position.set(-0.42, 0.25, 0.25);
  const f = kit.roundedBox(0.45, 0.6, 0.08, 0.06, F.m(0x8a2a1a)); sh.add(f); const b = kit.box(0.47, 0.08, 0.1, F.m(C.gold)); b.position.y = 0.48; sh.add(b); const em = kit.sphere(0.09, glowMat(F, C.flame, 1)); em.position.set(0, 0.3, 0.06); sh.add(em);
  g.add(sh);
  const arm = kit.group(); arm.name = 'arm'; arm.position.set(0.4, 0.6, 0.05);
  const blade = kit.box(0.09, 1.1, 0.04, glowMat(F, C.ember, 0.5)); blade.position.y = 0.05; arm.add(blade);
  const gd = kit.box(0.3, 0.06, 0.08, F.m(C.gold)); arm.add(gd);
  const lance = kit.cone(0.12, 1.9, F.m(C.purple), 10); lance.name = 'lance'; lance.rotation.x = Math.PI / 2; lance.position.set(0, 0, 0.2); arm.add(lance);
  g.add(arm);
  return g;
}
class SerCinder extends RealmFoe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.9, height: 2.6, hp: 14, stepHeight: 0.6 });
    this.isBoss = true; this.isMiniBoss = true; this.heavy = true; this.stompable = false; this.contactDamage = 1;
    this.mounted = true; this.cd = 2; this.chargeDir = V(); this.arena = pnum(part, 'arena', 14);
    const o = this.object3D; this.horse = o.getObjectByName('horse'); this.knight = o.getObjectByName('knight'); this.arm = o.getObjectByName('arm'); this.lance = o.getObjectByName('lance'); this.shieldM = o.getObjectByName('shield');
    this.legs = this.horse?.userData.legs || [];
    if (this.arm) this.arm.rotation.x = Math.PI / 2 * 0; this.setLance(true);
  }
  setLance(on) { if (this.lance) this.lance.visible = on; }
  block(hit) {
    if (this.state === 'windup' || this.state === 'stagger' || this.state === 'recover') return false;
    if (hit.kind === 'explosion' || hit.kind === 'pound') return false;
    if (frontal(this, hit, -0.2)) { if (this.state === 'guard' && Math.random() < 0.5 && this.toPlayer(_v) < 3) { this.setState('windup'); } return true; }
    return false;
  }
  onDamaged(hit) {
    // QA: a parry opens a short punish window (3 strikes), not a free kill
    if (this.state === 'stagger' && ++this.stagHits >= 3) { this.setState('guard'); this.stompable = false; this.cd = 2; if (this.rig.dizzy) this.rig.dizzy.visible = false; }
    if (this.state === 'windup') { this.stagHits = 0; this.setState('stagger'); this.ctx.game?.toast?.('Parried! Strike now!'); this.fx('star', this.center(), { count: 8 }); if (this.rig.dizzy) this.rig.dizzy.visible = true; }
    if (this.mounted && this.hp <= 7) this.dismount();
  }
  mult(hit) { return super.mult(hit) * (this.state === 'stagger' ? 1.25 : 1); }
  dismount() {
    this.mounted = false; this.body.height = 1.5; this.body.radius = 0.5; this.setLance(false);
    if (this.horse) this.horse.visible = false; if (this.knight) this.knight.position.set(0, 0.45, 0);
    this.fx('poof', this.center(), { count: 20 }); this.sfx('neigh'); this.setState('guard');
    toast(this.ctx, 'Ser Cinder is unhorsed! His steed is yours to ride...');
    try { this.ctx.spawn?.('realm_destrier', { pos: [this.pos.x + Math.sin(this.yaw + 1.6) * 2.5, this.pos.y + 0.2, this.pos.z + Math.cos(this.yaw + 1.6) * 2.5], yawRad: this.yaw }); } catch (e) {}
  }
  act(dt, ctx) {
    const d = this.toPlayer(_v); const hd = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
    if (this.rig.dizzy) this.rig.dizzy.visible = this.state === 'stagger' || this.state === 'recover';
    switch (this.state) {
      case 'idle': this.stopH(dt); if (d < this.arena + 4) { this.setState('guard'); this.showAlert(); this.sfx('roar', { pitch: 0.9 }); toast(ctx, 'Ser Cinder, the Ember Knight, lowers his lance!'); } return;
      case 'guard': {
        this.cd -= dt; this.turnToPlayer(4, dt);
        if (this.arm) this.arm.rotation.x = this.mounted ? Math.PI / 2 : 0.3;
        if (d > 3) this.walk(this.mounted ? 2.5 : 3.2); else this.stopH(dt);
        if (hd > this.arena) { this.turnToward(Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z), 6, dt); this.walk(4); }
        if (this.mounted && this.cd <= 0 && d > 4) { this.setState('prep'); this.chargeDir.copy(_v); this.showAlert(); this.sfx('neigh'); return; }
        if (!this.mounted && this.cd <= 0 && d > 6) { this.cd = 3; shoot(this, 'realm_wyrm_fire', 0.9, 0.05, 1.2); this.sfx('fire'); }
        if (d < 2.6 && this.stateT > (this.mounted ? 1.2 : 0.7)) this.setState('windup');
        return;
      }
      case 'prep': this.stopH(dt); this.turnToPlayer(6, dt); this.toPlayer(this.chargeDir); this.poke(Math.sin(this.stateT * 30) * 0.02); if (this.stateT > 0.9) { this.setState('charge'); this.contactDamage = 2; } return;
      case 'charge': {
        this.yaw = Math.atan2(this.chargeDir.x, this.chargeDir.z); this.walk(14);
        if (((this.stateT * 8) | 0) % 2 === 0) this.fx('dust', this.pos, { count: 1 });
        if (d < 1.8 && this.playerDY() < 2) this.hurtPlayer(2, 2.2);
        const wall = this.wallHit(dt);
        if (wall && this.stateT > 0.15) { this.setState('stagger'); this.shake(0.35, 250); this.sfx('pound'); this.fx('star', this.center(), { count: 8 }); this.contactDamage = 1; return; }
        if (this.stateT > 1.4 || hd > this.arena + 4 || this.ledgeAhead(1.5)) { this.setState('recover'); this.contactDamage = 1; this.cd = 3.5; }
        return;
      }
      case 'recover': this.stopH(dt, 20); if (this.stateT > 1.1) this.setState('guard'); return;
      case 'stagger': this.stopH(dt, 30); this.stompable = true; if (this.stateT > 2.0) { this.stompable = false; this.setState('guard'); this.cd = 2.5; } return;
      case 'windup': this.stopH(dt); this.glowColor.setHex(C.flame); this.glow = 0.8 * Math.min(1, this.stateT / 0.5); if (this.arm) this.arm.rotation.x = -1.4 * Math.min(1, this.stateT / 0.5);
        if (this.stateT > (this.mounted ? 0.7 : 0.55)) { this.glow = 0; this.setState('swing'); strike(this, this.mounted ? 2.6 : 2.0, 1, -0.1, 1.6); this.sfx('swing'); this.fx('fire', V(this.pos.x + Math.sin(this.yaw) * 1.8, this.pos.y + 1.2, this.pos.z + Math.cos(this.yaw) * 1.8), { count: 10 }); } return;
      case 'swing': this.stopH(dt); if (this.arm) this.arm.rotation.x = 1.2; if (this.stateT > 0.35) this.setState('guard'); return;
      default: this.setState('guard');
    }
  }
  onStomp(player) { if (this.state === 'stagger' || this.state === 'recover') { this.bouncePlayer(13); this.damage({ kind: 'stomp', damage: 2 }); } else { this.bouncePlayer(11); } }
  animate() {
    const sp = Math.hypot(this.body.vel.x, this.body.vel.z);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.t * (sp > 6 ? 16 : 9) + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.8 : 0)) * Math.min(0.8, sp * 0.12); });
    if (this.horse && this.mounted) this.horse.position.y = Math.abs(Math.sin(this.t * 8)) * 0.05 * Math.min(1, sp / 4);
  }
  onDeath() { dropCoins(this, 8); try { this.ctx.spawn?.('realm_heart_potion', { pos: [this.pos.x, this.pos.y + 0.5, this.pos.z], vel: [0, 8, 0] }); this.ctx.spawn?.('realm_token', { pos: [this.pos.x + 1, this.pos.y + 0.5, this.pos.z], vel: [1, 8, 0] }); } catch (e) {} toast(this.ctx, 'Ser Cinder yields! Honour is yours.'); }
}
const serCinder = { id: 'realm_ser_cinder', category: 'enemies', label: 'Ser Cinder (Mini-boss)', description: 'Ember Knight on an armoured steed. Dodge his lance charges (he staggers if he hits a wall), hit him during the glowing wind-up to parry, unhorse him at half health.',
  size: [1.8, 2.7, 2.4], scaleMode: 'uniform', tier: 2, tags: ['boss', 'miniboss', 'knight', 'mounted'], boss: true,
  props: { arena: { type: 'number', label: 'Arena radius', default: 14, min: 6, max: 30, step: 1 } },
  buildMesh: (part, kit) => { const F = R(kit); const r = F.rigBase(2.7); const h = horseMesh(kit, { coat: 0x3a2a2a, mane: 0x1b1514, caparison: 0x6b2a5a, trim: C.ember }); h.name = 'horse'; r.inner.add(h); const k = knightMesh(kit); k.name = 'knight'; k.position.set(0, 1.55, -0.1); r.inner.add(k); return finishRig(kit, r, 2.9); },
  create: (part, ctx) => new SerCinder(part, ctx), editorGizmo: (part) => arc([0, 0.1, 0], pnum(part, 'arena', 14), 0, Math.PI * 2, 'xz', C.ember, 48) };

// ================================================================== Wyrm Emberjaw
function wyrmMesh(kit) {
  const F = R(kit); const r = F.rigBase(3); const I = r.inner; const S = F.m(0x8a2a22), Sd = F.m(0x5a1a18), B = glowMat(F, C.ember, 0.5), H = F.m(C.cream);
  const body = kit.blob(1.1, S, undefined, 1, 0.85, 1.5); body.position.set(0, 0.8, 0); I.add(body);
  const belly = kit.blob(0.8, B, undefined, 0.9, 0.7, 1.4); belly.position.set(0, 0.75, 0.25); I.add(belly);
  for (let i = 0; i < 5; i++) { const sp = kit.cone(0.16, 0.4, F.m(C.purple), 4); sp.position.set(0, 2.5 - i * 0.05, -1.2 + i * 0.6); I.add(sp); }
  const neck = kit.group(); neck.name = 'neck'; neck.position.set(0, 1.9, 1.3); I.add(neck);
  for (let i = 0; i < 3; i++) { const n = kit.sphere(0.42 - i * 0.04, S); n.position.set(0, i * 0.35, i * 0.4); neck.add(n); }
  const head = kit.group(); head.name = 'head'; head.position.set(0, 1.2, 1.4); neck.add(head);
  const skull = kit.roundedBox(0.9, 0.6, 1.0, 0.2, S); skull.position.y = -0.3; head.add(skull);
  const snout = kit.roundedBox(0.7, 0.35, 0.7, 0.14, S); snout.position.set(0, -0.25, 0.75); head.add(snout);
  const jaw = kit.group(); jaw.name = 'jaw'; jaw.position.set(0, -0.3, 0.3); const jm = kit.roundedBox(0.65, 0.2, 1.05, 0.08, Sd); jm.position.set(0, -0.2, 0.45); jaw.add(jm);
  for (let i = 0; i < 4; i++) { const t = kit.cone(0.05, 0.14, H, 4); t.position.set(-0.24 + i * 0.16, 0, 0.85); jaw.add(t); }
  const glowIn = kit.sphere(0.2, glowMat(F, C.flame, 1.5)); glowIn.position.set(0, -0.05, 0.6); jaw.add(glowIn); head.add(jaw);
  for (const s of [-1, 1]) {
    const horn = kit.cone(0.12, 0.7, H, 6); horn.position.set(s * 0.32, 0.15, -0.3); horn.rotation.set(-1.1, 0, -s * 0.35); head.add(horn);
    const eye = kit.sphere(0.12, glowMat(F, C.flame, 1.4)); eye.position.set(s * 0.35, 0.05, 0.3); head.add(eye);
    const brow = kit.box(0.3, 0.08, 0.15, Sd); brow.position.set(s * 0.33, 0.2, 0.32); brow.rotation.z = s * 0.4; head.add(brow);
    const nostril = kit.sphere(0.05, F.m(0x1b0b0b)); nostril.position.set(s * 0.15, -0.05, 1.1); head.add(nostril);
    const wing = kit.group(); wing.name = s < 0 ? 'wl' : 'wr'; wing.position.set(s * 0.8, 1.7, 0.2);
    const arm = kit.cyl(0.08, 0.12, 2.6, Sd, 6); arm.rotation.z = -s * Math.PI / 2; wing.add(arm);
    for (let k = 0; k < 3; k++) { const m = kit.cone(0.9, 1.9, F.m(C.purple), 3); m.rotation.set(Math.PI / 2, 0, -s * 0.1); m.scale.set(0.9, 1, 0.06); m.position.set(s * (0.6 + k * 0.75), -0.1, -0.85); wing.add(m); }
    const claw = kit.cone(0.08, 0.3, H, 5); claw.position.set(s * 2.6, 0, 0); claw.rotation.z = -s * 1.2; wing.add(claw);
    I.add(wing); r[wing.name] = wing;
    for (const z of [0.6, -0.6]) { const leg = kit.cyl(0.2, 0.26, 1.15, S, 8); /* reaches into the belly (legs floated below it) */ leg.position.set(s * 0.65, 0, z); I.add(leg); const ft = kit.blob(0.22, Sd, undefined, 1, 0.5, 1.4); ft.position.set(s * 0.65, 0, z + 0.15); I.add(ft); }
  }
  const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, 0.8, -1.5); I.add(tail);
  for (let i = 0; i < 5; i++) { const t = kit.sphere(0.4 - i * 0.07, S); t.position.set(0, -i * 0.08, -i * 0.5); tail.add(t); }
  const tip = kit.cone(0.25, 0.5, F.m(C.purple), 4); tip.rotation.x = -Math.PI / 2; tip.position.set(0, -0.3, -2.4); tail.add(tip);
  return finishRig(kit, r, 3.3);
}
class WyrmEmberjaw extends RealmFoe {
  constructor(part, ctx) {
    super(part, ctx, { radius: 1.6, height: 2.6, hp: pnum(part, 'hp', 16), gravity: 0, stepHeight: 0.8 });
    this.isBoss = true; this.heavy = true; this.stompable = false; this.contactDamage = 1; this.noPolymorph = true;
    this.radiusFly = pnum(part, 'radius', 11); this.flyH = pnum(part, 'height', 8);
    this.ang = 0; this.cd = 1.5; this.lane = { a: V(), b: V() }; this.dropT = 0; this.groundY = this.pos.y;
    const o = this.object3D; this.wl = o.getObjectByName('wl'); this.wr = o.getObjectByName('wr'); this.jaw = o.getObjectByName('jaw'); this.neck = o.getObjectByName('neck'); this.tail = o.getObjectByName('tail');
    this.noPhysics = true; this.setState('sleep');
  }
  get airborne() { return this.state === 'fly' || this.state === 'lane' || this.state === 'takeoff' || this.state === 'descend'; }
  mult(hit) {
    let m = super.mult(hit);
    if (hit.kind === 'fire' || hit.element === 'fire') m *= 0.25;      // ember-scaled
    if (hit.kind === 'ice' || hit.element === 'frost') m *= 1.5;
    if (this.airborne) m *= ['pierce', 'shot', 'magic', 'shock', 'ice'].includes(hit.kind) ? 0.5 : 0;
    return m;
  }
  onDamaged() { if (this.hp <= this.maxHp / 2 && !this.enraged) { this.enraged = true; toast(this.ctx, 'Emberjaw is enraged!'); this.sfx('roar', { pitch: 0.5 }); } }
  act(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v);
    const spd = this.enraged ? 1.35 : 1;
    switch (this.state) {
      case 'sleep': if (d < 26) { this.setState('takeoff'); this.sfx('roar', { pitch: 0.5 }); this.shake(0.4, 500); toast(ctx, 'Wyrm Emberjaw awakens!'); } return;
      case 'takeoff': this.pos.y += dt * 6; if (this.pos.y > this.groundY + this.flyH) { this.setState('fly'); this.ang = Math.atan2(this.pos.x - this.home.x, this.pos.z - this.home.z); } this.contactDamage = 0; return;
      case 'fly': {
        this.ang += dt * 0.6 * spd;
        const tx = this.home.x + Math.sin(this.ang) * this.radiusFly, tz = this.home.z + Math.cos(this.ang) * this.radiusFly, ty = this.groundY + this.flyH + Math.sin(this.t * 1.5) * 0.6;
        const k = Math.min(1, dt * 2); const nx = this.pos.x + (tx - this.pos.x) * k, nz = this.pos.z + (tz - this.pos.z) * k;
        this.yaw = Math.atan2(nx - this.pos.x, nz - this.pos.z) || this.yaw; this.pos.set(nx, this.pos.y + (ty - this.pos.y) * k, nz);
        if ((this.cd -= dt) <= 0 && p) { this.cd = 1.6 / spd; this.spit(p.pos, 1); }
        if (this.stateT > 6 / spd && p) { this.setState('lane'); const dir = V(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize(); this.lane.a.copy(this.pos); this.lane.b.set(p.pos.x + dir.x * 10, this.groundY + 5, p.pos.z + dir.z * 10);
          const frame=this.gravityFrame,orbit=frame?.orbit;
          if(orbit){
            const c=orbit.center.clone().applyQuaternion(frame.inv);
            this.lane.b.sub(c).setLength(orbit.r+5).add(c);
          }
           this.yaw = Math.atan2(dir.x, dir.z); this.sfx('roar', { pitch: 0.7 }); }
        return;
      }
      case 'lane': {
        const dir = _v.copy(this.lane.b).sub(this.pos); const L = dir.length();
        if (L < 0.8 || this.stateT > 4) { this.setState('descend'); return; }
        dir.divideScalar(L); this.pos.addScaledVector(dir, Math.min(L, 15 * spd * dt));
        if(this.gravityFrame?.orbit){
          const o=this.gravityFrame.orbit,c=o.center.clone().applyQuaternion(this.gravityFrame.inv);
          this.pos.sub(c);if(this.pos.length()<o.r+4)this.pos.setLength(o.r+4);this.pos.add(c);
        } this.yaw = Math.atan2(dir.x, dir.z);
        if ((this.dropT -= dt) <= 0) { this.dropT = 0.18; const from = V(this.pos.x + Math.sin(this.yaw) * 2, this.pos.y + 1.2, this.pos.z + Math.cos(this.yaw) * 2); ctx.combat?.fire?.('realm_wyrm_fire', { from, dir: V(Math.sin(this.yaw) * 0.3, -1, Math.cos(this.yaw) * 0.3).normalize(), owner: this, speedMul: 1.2 }); }
        if (this.jaw) this.jaw.rotation.x = 0.5;
        return;
      }
      case 'descend': {
        let gy = this.groundY; try { const g = ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y, 30); if (g) gy = g.y; } catch (e) {}
        const tx = this.home.x, tz = this.home.z; const k = Math.min(1, dt * 1.6);
        this.pos.x += (tx - this.pos.x) * k; this.pos.z += (tz - this.pos.z) * k; this.pos.y = Math.max(gy, this.pos.y - dt * 7);
        if (this.jaw) this.jaw.rotation.x = 0;
        if (this.pos.y <= gy + 0.05 && Math.hypot(tx - this.pos.x, tz - this.pos.z) < 1.5) { this.pos.y = gy; this.setState('ground'); this.shake(0.5, 350); this.fx('dust', this.pos, { count: 30, speed: 7 }); this.fx('ring', this.pos, { size: 5, color: C.stone }); this.sfx('pound'); this.stompable = true; this.contactDamage = 1; this.noPhysics = false; this.gravity = 40; this.cd = 1.6;
          const pl = this.plr(); if (pl && pl.grounded !== false && pl.pos.distanceTo(this.pos) < 4.5) this.hurtPlayer(1, 1.5); }
        return;
      }
      case 'ground': {
        this.stopH(dt); this.turnToPlayer(1.5, dt);
        if (this.neck) this.neck.rotation.x = 0.55 + Math.sin(this.t * 2) * 0.05; // head low = stomp / strike target
        if ((this.cd -= dt) <= 0 && p && d < 14) { this.cd = 2.8 / spd; this.breath(p); }
        if (this.stateT > (this.enraged ? 4 : 5.5)) { this.setState('takeoff'); this.noPhysics = true; this.gravity = 0; this.stompable = false; this.groundY = this.pos.y; if (this.neck) this.neck.rotation.x = 0; this.fx('dust', this.pos, { count: 20, speed: 6 }); this.sfx('whoosh'); }
        return;
      }
      default: this.setState('fly');
    }
  }
  spit(target, n) { const from = V(this.pos.x + Math.sin(this.yaw) * 2.2, this.pos.y + 2.4, this.pos.z + Math.cos(this.yaw) * 2.2); const dir = V(target.x - from.x, target.y + 0.5 - from.y, target.z - from.z).normalize(); this.ctx.combat?.fire?.('realm_wyrm_fire', { from, dir, owner: this }); this.sfx('fire', { pitch: 0.7 }); }
  breath(p) {
    const base = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    for (let i = -1; i <= 1; i++) { const a = base + i * 0.3; const from = V(this.pos.x + Math.sin(this.yaw) * 2.4, this.pos.y + 1.4, this.pos.z + Math.cos(this.yaw) * 2.4); this.ctx.combat?.fire?.('realm_wyrm_fire', { from, dir: V(Math.sin(a), 0.15, Math.cos(a)).normalize(), owner: this, speedMul: 0.9 }); }
    if (this.jaw) this.jaw.rotation.x = 0.6; this.sfx('fire', { pitch: 0.5 }); this.fx('fire', this.center(), { count: 12 });
  }
  onStomp(player) { if (this.state === 'ground') { this.bouncePlayer(15); this.damage({ kind: 'stomp', damage: 2 }); this.sfx('roar', { pitch: 1.2 }); } else this.bouncePlayer(12); }
  onTouch() { if (this.state === 'ground' || this.state === 'descend') this.hurtPlayer(1, 1.4); }
  animate(dt) {
    const fly = this.airborne;
    const f = fly ? Math.sin(this.t * (this.state === 'lane' ? 9 : 5)) * 0.55 : 0.9;
    if (this.wl) { this.wl.rotation.z = fly ? f : 0.9; this.wl.rotation.y = fly ? 0 : 0.6; } if (this.wr) { this.wr.rotation.z = fly ? -f : -0.9; this.wr.rotation.y = fly ? 0 : -0.6; }
    if (this.tail) this.tail.rotation.y = Math.sin(this.t * 2) * 0.3;
    if (this.jaw && this.state !== 'lane') this.jaw.rotation.x = Math.max(0, this.jaw.rotation.x - dt * 1.5);
    if (fly && this.neck) this.neck.rotation.x = 0;
  }
  onDeath() {
    this.explode(5, 0); dropCoins(this, 12);
    try { this.ctx.spawn?.('realm_token', { pos: [this.pos.x, this.pos.y + 1, this.pos.z], vel: [0, 9, 0] }); this.ctx.spawn?.('goal_star', { pos: [this.home.x, this.groundY + 0.5, this.home.z] }); } catch (e) {}
    toast(this.ctx, 'Wyrm Emberjaw is defeated! Emberhold is saved!');
  }
}
const wyrm = { id: 'realm_wyrm_emberjaw', category: 'enemies', label: 'Wyrm Emberjaw (Boss)', description: 'Ember dragon boss: circles the arena spitting fire, strafes fire-breath lanes, then lands. Strike or stomp it while grounded. Frost hurts it most; fire barely.',
  size: [4, 3.3, 5], scaleMode: 'uniform', tier: 3, tags: ['boss', 'dragon', 'flying', 'fire'], boss: true,
  props: { hp: { type: 'number', label: 'HP', default: 16, min: 4, max: 60, step: 1 }, radius: { type: 'number', label: 'Flight radius', default: 11, min: 5, max: 30, step: 1 }, height: { type: 'number', label: 'Flight height', default: 8, min: 4, max: 20, step: 1 } },
  buildMesh: (part, kit) => wyrmMesh(kit), create: (part, ctx) => new WyrmEmberjaw(part, ctx),
  editorGizmo: (part) => arc([0, 0.1, 0], pnum(part, 'radius', 11), 0, Math.PI * 2, 'xz', C.ember, 48) };

export const BOSSES = [serCinder, wyrm];
