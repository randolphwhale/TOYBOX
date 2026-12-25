// realm enemies (regular foes). All extend RealmFoe (hp, resist/weak, element statuses: burn, freeze, chain, root).
import { arc } from '../../parts/mech_gizmo.js';
import * as THREE from 'three';
import { alertMark, dizzyStars } from '../../parts/enemies_models.js';
import { C, R, glowMat, RealmFoe, addEyes, realmState } from './common.js';

const _v = new THREE.Vector3();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// editor gizmo: a flat range ring (EditorScene expects an Object3D)
const ring = (r, c) => arc([0, 0.1, 0], r, 0, Math.PI * 2, 'xz', c ?? 0xff7a2a, 48);
const gz = (r, c) => () => ring(r, c);
const pnum = (part, k, d) => { const v = Number(part?.props?.[k]); return Number.isFinite(v) && part?.props?.[k] !== undefined ? v : d; };
function finishRig(kit, r, h) { r.alert = alertMark(kit, h + 0.35); r.root.add(r.alert); r.dizzy = dizzyStars(kit, h + 0.15); r.root.add(r.dizzy); return r.root; }

// melee strike helper: hurts the player if within range and in front
function strike(foe, range, dmg = 1, cos = 0.2, kb = 1.2) {
  const d = foe.toPlayer(_v); if (d > range + foe.body.radius) return false;
  const fx = Math.sin(foe.yaw), fz = Math.cos(foe.yaw); if (_v.x * fx + _v.z * fz < cos) return false;
  if (Math.abs(foe.playerDY()) > 2) return false;
  foe.fx('slashArc', V(foe.pos.x + fx, foe.pos.y + 1, foe.pos.z + fz), { size: range });
  return foe.hurtPlayer(dmg, kb);
}
function frontal(foe, hit, cos = -0.3) { if (!hit?.dir) return false; const fx = Math.sin(foe.yaw), fz = Math.cos(foe.yaw); return hit.dir.x * fx + hit.dir.z * fz < cos; }
function shoot(foe, proj, speedMul = 1, up = 0, yOff = 0.9) {
  const p = foe.plr(); if (!p) return;
  const from = V(foe.pos.x + Math.sin(foe.yaw) * 0.6, foe.pos.y + yOff * foe.sc, foe.pos.z + Math.cos(foe.yaw) * 0.6);
  const dir = V(p.pos.x - from.x, p.pos.y + 0.8 - from.y, p.pos.z - from.z); const d = dir.length(); dir.y += d * up; dir.normalize();
  foe.ctx.combat?.fire?.(proj, { from, dir, owner: foe, speedMul });
}
function dropCoins(foe, n, type = 'realm_crown_coin') {
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; try { foe.ctx.spawn?.(type, { pos: [foe.pos.x, foe.pos.y + 0.6, foe.pos.z], vel: [Math.sin(a) * 3, 7, Math.cos(a) * 3] }); } catch (e) {} }
}

// ================================================================== 1. Squire Tin (frontal shield)
function tinMesh(kit) {
  const F = R(kit); const r = F.rigBase(1.3); const I = r.inner;
  const body = kit.cyl(0.36, 0.4, 0.7, F.m(C.steel), 14); body.position.y = 0.25; I.add(body);
  const rim = kit.cyl(0.42, 0.42, 0.08, F.m(C.steelDark), 14); rim.position.y = 0.25; I.add(rim);
  const tab = kit.box(0.5, 0.5, 0.05, F.m(C.purple)); tab.position.set(0, 0.35, 0.37); I.add(tab);
  const crest = kit.box(0.08, 0.36, 0.06, F.m(C.gold)); crest.position.set(0, 0.4, 0.4); I.add(crest);
  const helm = kit.cyl(0.3, 0.3, 0.45, F.m(C.steel), 14); helm.position.y = 0.92; I.add(helm);
  const slit = kit.box(0.42, 0.06, 0.1, F.m(0x1b1530)); slit.position.set(0, 1.15, 0.26); I.add(slit);
  for (const s of [-1, 1]) { const ey = kit.sphere(0.04, glowMat(F, C.flame, 1)); ey.position.set(s * 0.09, 1.14, 0.29); I.add(ey); }
  const plume = kit.blob(0.14, F.m(C.purple), undefined, 0.6, 1.5, 1.4); plume.position.set(0, 1.36, -0.05); I.add(plume);
  for (const s of [-1, 1]) { const leg = kit.cyl(0.09, 0.1, 0.25, F.m(C.steelDark), 8); leg.position.set(s * 0.16, 0, 0); I.add(leg); }
  const sh = kit.group(); sh.position.set(-0.35, 0.3, 0.38);
  const face = kit.roundedBox(0.55, 0.65, 0.08, 0.05, F.m(C.purple)); sh.add(face);
  const st = kit.box(0.08, 0.6, 0.1, F.m(C.gold)); sh.add(st); const st2 = kit.box(0.5, 0.08, 0.1, F.m(C.gold)); st2.position.y = 0.4; sh.add(st2);
  I.add(sh);
  const sw = kit.group(); sw.position.set(0.45, 0.45, 0.1); sw.name = 'sword';
  const blade = kit.box(0.07, 0.6, 0.03, F.m(C.steel)); blade.position.y = 0.05; sw.add(blade); const gd = kit.box(0.22, 0.05, 0.06, F.m(C.gold)); sw.add(gd);
  I.add(sw); r.sword = sw;
  return finishRig(kit, r, 1.4);
}
class SquireTin extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.4, hp: 2, weak: { blunt: 1.5 } }); this.dir = 1; this.cd = 0; this.patrol = pnum(part, 'patrol', 3); }
  block(hit) { return ['slash', 'pierce', 'shot', 'ball', 'magic'].includes(hit.kind) && !hit.element && frontal(this, hit) && this.state !== 'swing'; }
  act(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'windup') { this.stopH(dt); if (this.rig.sword) this.rig.sword.rotation.x = -1.2 * Math.min(1, this.stateT / 0.4); if (this.stateT > 0.45) { this.setState('swing'); strike(this, 1.5); this.sfx('swing'); } return; }
    if (this.state === 'swing') { if (this.rig.sword) this.rig.sword.rotation.x = 1.2; this.stopH(dt); if (this.stateT > 0.35) { this.setState('idle'); this.cd = 1; if (this.rig.sword) this.rig.sword.rotation.x = 0; } return; }
    if (d < 8 && Math.abs(this.playerDY()) < 3) {
      if (this.state !== 'chase') { this.setState('chase'); this.showAlert(); }
      if (d < 1.7 && this.cd <= 0) { this.setState('windup'); return; }
      this.approach(2.4, dt);
    } else {
      if (this.state === 'chase') this.setState('idle');
      const off = (this.pos.x - this.home.x) * Math.sin(this.homeYaw + Math.PI / 2) + (this.pos.z - this.home.z) * Math.cos(this.homeYaw + Math.PI / 2);
      if (off > this.patrol) this.dir = -1; else if (off < -this.patrol) this.dir = 1;
      this.turnToward(this.homeYaw + (this.dir > 0 ? Math.PI / 2 : -Math.PI / 2), 5, dt);
      if (this.ledgeAhead() || this.wallHit(dt)) this.dir *= -1;
      this.walk(1.4);
    }
  }
  animate() { this.rig.inner.rotation.z = Math.sin(this.t * 10) * 0.06 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); this.eyeAnim(this.rig.root.userData.eyes); }
}
const squireTin = { id: 'realm_squire_tin', category: 'enemies', label: 'Squire Tin', description: 'Tin-can knight: its shield blocks frontal slashes and arrows. Hit from behind, stomp it or use blunt weapons.',
  size: [0.9, 1.4, 0.9], scaleMode: 'uniform', tier: 0, tags: ['knight', 'shield'], props: { patrol: { type: 'number', label: 'Patrol', default: 3, min: 0, max: 12, step: 0.5 } },
  buildMesh: (part, kit) => tinMesh(kit), create: (part, ctx) => new SquireTin(part, ctx), editorGizmo: gz(8) };

// ================================================================== 2. Gobbin (pack rusher)
function gobbinMesh(kit, o = {}) {
  const F = R(kit); const r = F.rigBase(1); const I = r.inner;
  const body = kit.blob(0.34, F.m(o.cloth ?? C.leather), undefined, 1, 0.9, 0.9); body.position.y = 0.12; I.add(body);
  const head = kit.blob(0.32, F.m(C.skinGob), undefined, 1.15, 0.95, 1); head.position.y = 0.55; I.add(head);
  for (const s of [-1, 1]) { const ear = kit.cone(0.14, 0.42, F.m(C.skinGob), 6); ear.rotation.z = -s * 1.25; ear.position.set(s * 0.32, 0.82, 0); I.add(ear); const ft = kit.blob(0.11, F.m(C.woodDark), undefined, 1, 0.6, 1.4); ft.position.set(s * 0.16, 0, 0.05); I.add(ft); }
  const nose = kit.cone(0.07, 0.18, F.m(0x6fa840), 6); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.68, 0.33); I.add(nose);
  addEyes(F, r, 'angry', 0.82, 0.26, 0.8);
  if (o.hat === 'top') { const brim = kit.cyl(0.3, 0.3, 0.04, F.m(0x2b2440), 14); brim.position.y = 1.0; I.add(brim); const top = kit.cyl(0.2, 0.2, 0.38, F.m(0x2b2440), 14); top.position.y = 1.02; I.add(top); const band = kit.cyl(0.205, 0.205, 0.07, F.m(C.gold), 14); band.position.y = 1.06; I.add(band); }
  else { const cap = kit.blob(0.24, F.m(o.cap ?? C.red), undefined, 1.1, 0.5, 1.1); cap.position.y = 0.88; I.add(cap); }
  if (o.item) { const it = o.item(kit, F); I.add(it); r.item = it; }
  else { const dag = kit.box(0.05, 0.32, 0.03, F.m(C.steel)); dag.position.set(0.36, 0.25, 0.2); dag.rotation.x = 0.6; I.add(dag); }
  return finishRig(kit, r, 1.05);
}
class Gobbin extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.38, height: 1.0, hp: 1 }); this.sight = pnum(part, 'sight', 12); }
  alertPack() { for (const e of this.nearbyActors(9)) if (e instanceof Gobbin && e.state === 'idle') { e.setState('rush'); e.showAlert(); } }
  act(dt) {
    const d = this.toPlayer(_v);
    if (this.state === 'idle') { this.stopH(dt); this.turnToward(this.homeYaw + Math.sin(this.t) * 0.6, 2, dt); if (d < this.sight && Math.abs(this.playerDY()) < 4) { this.setState('rush'); this.showAlert(); this.sfx('roar', { pitch: 2, volume: 0.4 }); this.alertPack(); } return; }
    if (this.state === 'rush') {
      if (d > this.sight * 1.6) { this.setState('home'); return; }
      if (this.stateT < 0.35) { this.stopH(dt); this.body.vel.y = this.stateT < 0.05 && this.body.grounded ? 5 : this.body.vel.y; return; }
      this.approach(6.2, dt, 8);
      if (d < 1.2) this.hurtPlayer(1, 1);
    }
    if (this.state === 'home') { const dx = this.home.x - this.pos.x, dz = this.home.z - this.pos.z; if (Math.hypot(dx, dz) < 0.6) { this.setState('idle'); return; } this.turnToward(Math.atan2(dx, dz), 6, dt); this.walk(3); if (d < this.sight * 0.7) this.setState('rush'); }
  }
  animate() { const sp = Math.hypot(this.body.vel.x, this.body.vel.z); this.rig.inner.position.y = -0.5 + Math.abs(Math.sin(this.t * 16)) * 0.08 * Math.min(1, sp / 3); this.eyeAnim(this.rig.root.userData.eyes); }
}
const gobbin = { id: 'realm_gobbin', category: 'enemies', label: 'Gobbin', description: 'Sneaky goblin that rushes in packs once one of them spots you',
  size: [0.8, 1, 0.8], scaleMode: 'uniform', tier: 0, tags: ['goblin', 'pack'], props: { sight: { type: 'number', label: 'Sight', default: 12, min: 4, max: 30, step: 1 } },
  buildMesh: (part, kit) => gobbinMesh(kit), create: (part, ctx) => new Gobbin(part, ctx), editorGizmo: (part) => ring(pnum(part, 'sight', 12)) };

// ================================================================== 3. Bone Rattler (reassembles unless blunt / fire)
function boneMesh(kit) {
  const F = R(kit); const r = F.rigBase(1.3); const I = r.inner; const B = F.m(C.bone);
  const pelvis = kit.blob(0.2, B, undefined, 1.3, 0.6, 0.9); pelvis.position.y = 0.38; I.add(pelvis);
  const spine = kit.cyl(0.05, 0.05, 0.4, B, 6); spine.position.y = 0.5; I.add(spine);
  for (let i = 0; i < 3; i++) { const rib = kit.blob(0.22 - i * 0.03, B, undefined, 1.2, 0.3, 0.8); rib.position.y = 0.6 + i * 0.12; I.add(rib); }
  const skull = kit.blob(0.26, B, undefined, 1, 1, 1.05); skull.position.y = 0.95; I.add(skull); r.skull = skull;
  const jaw = kit.roundedBox(0.3, 0.1, 0.22, 0.04, B); jaw.position.set(0, 0.93, 0.08); I.add(jaw);
  for (const s of [-1, 1]) {
    const so = kit.sphere(0.075, F.m(0x1b1530)); so.position.set(s * 0.1, 1.12, 0.21); I.add(so);
    const gl = kit.sphere(0.035, glowMat(F, C.ember, 1.2)); gl.position.set(s * 0.1, 1.14, 0.26); I.add(gl);
    const leg = kit.cyl(0.045, 0.045, 0.38, B, 6); leg.position.set(s * 0.12, 0, 0); I.add(leg);
    const arm = kit.cyl(0.04, 0.04, 0.42, B, 6); arm.position.set(s * 0.3, 0.45, 0.05); arm.rotation.z = s * 0.3; I.add(arm);
  }
  const helm = kit.blob(0.27, F.m(C.steelDark), undefined, 1.02, 0.6, 1.05); helm.position.y = 1.12; I.add(helm);
  const sw = kit.box(0.06, 0.5, 0.03, F.m(0x8a8f99)); sw.position.set(0.42, 0.45, 0.2); sw.rotation.x = 0.4; I.add(sw);
  return finishRig(kit, r, 1.35);
}
class BoneRattler extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.3, hp: 1, weak: { blunt: 2, magic: 2 } }); this.piles = 0; }
  act(dt) {
    if (this.state === 'pile') { this.stopH(dt); const k = Math.min(1, this.stateT / 0.2); this.rig.base.scale.y = Math.max(0.2, 1 - 0.8 * k); if (this.stateT > 3) { this.setState('rise'); this.sfx('stomp', { pitch: 1.8 }); } return; }
    if (this.state === 'rise') { this.rig.base.scale.y = Math.min(1, 0.2 + this.stateT * 1.6); if (this.stateT > 0.5) { this.rig.base.scale.y = 1; this.hp = 1; this.stompable = true; this.contactDamage = 1; this.setState('idle'); } return; }
    const d = this.toPlayer(_v);
    if (d < 10) { this.approach(2.1, dt, 4); if (d < 1.2) this.hurtPlayer(1); } else this.stopH(dt);
  }
  onHit(hit, ctx) {
    if (this.state === 'pile' || this.state === 'rise') { if (['blunt', 'fire', 'explosion', 'pound', 'crush', 'star', 'magic'].includes(hit?.kind) || hit?.element === 'fire') { this.state = 'x'; this.die(hit.kind === 'fire' ? 'burn' : 'poof', hit); } return; }
    super.onHit(hit, ctx);
  }
  die(style, hit) {
    const final = ['blunt', 'fire', 'explosion', 'pound', 'crush', 'star', 'magic'].includes(hit?.kind) || hit?.element === 'fire' || this.state === 'x';
    if (!final) { this.setState('pile'); this.hp = 1; this.stompable = false; this.contactDamage = 0; this.sfx('break', { pitch: 1.6 }); this.fx('debris', this.center(), { count: 10, color: C.bone }); return; }
    super.die(style, hit);
  }
}
const boneRattler = { id: 'realm_bone_rattler', category: 'enemies', label: 'Bone Rattler', description: 'Skeleton that clatters back together. Finish the pile with blunt, fire or magic!',
  size: [0.8, 1.3, 0.8], scaleMode: 'uniform', tier: 1, tags: ['skeleton', 'undead'], props: {},
  buildMesh: (part, kit) => boneMesh(kit), create: (part, ctx) => new BoneRattler(part, ctx), editorGizmo: gz(10) };

// ================================================================== 4. Hex Imp (slow curse bolts)
function impMesh(kit) {
  const F = R(kit); const r = F.rigBase(0.9); const I = r.inner;
  const body = kit.blob(0.32, F.m(C.purple), undefined, 1, 1.1, 0.95); body.position.y = 0.2; I.add(body);
  const belly = kit.blob(0.2, F.m(C.purpleLight), undefined, 1, 1, 0.5); belly.position.set(0, 0.24, 0.18); I.add(belly);
  for (const s of [-1, 1]) {
    const horn = kit.cone(0.06, 0.22, F.m(C.cream), 6); horn.position.set(s * 0.17, 0.82, 0); horn.rotation.z = -s * 0.4; I.add(horn);
    const w = kit.group(); w.position.set(s * 0.28, 0.5, -0.08); w.name = s < 0 ? 'wl' : 'wr';
    const m = kit.cone(0.28, 0.5, F.m(0x3b2060), 3); m.rotation.z = -s * Math.PI / 2; m.scale.z = 0.15; m.position.x = s * 0.22; w.add(m); I.add(w); r[w.name] = w;
  }
  const tail = kit.cone(0.05, 0.4, F.m(C.purple), 5); tail.position.set(0, 0.1, -0.3); tail.rotation.x = -2.2; I.add(tail);
  addEyes(F, r, 'slit', 0.55, 0.27, 0.9);
  const orbM = kit.sphere(0.1, glowMat(F, C.purpleLight, 1.2)); orbM.position.set(0.32, 0.3, 0.2); I.add(orbM); r.orb = orbM;
  return finishRig(kit, r, 0.95);
}
class HexImp extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.9, hp: 1, gravity: 0 }); this.cd = 1.5 + Math.random(); this.hover = pnum(part, 'hover', 1.6); this.baseY = this.pos.y; }
  act(dt, ctx) {
    const d = this.toPlayer(_v); this.turnToPlayer(4, dt);
    const ty = this.baseY + this.hover + Math.sin(this.t * 2) * 0.3; this.body.vel.y = (ty - this.pos.y) * 3;
    if (d < 14) {
      const want = d < 5 ? -2.5 : d > 8 ? 2 : 0; this.body.vel.x = _v.x * want + Math.cos(this.t) * 0.8; this.body.vel.z = _v.z * want - Math.sin(this.t) * 0.8;
      if ((this.cd -= dt) <= 0.5) { this.glowColor.setHex(C.purpleLight); this.glow = 0.6; }
      if (this.cd <= 0) { this.cd = 3.2; this.glow = 0; shoot(this, 'realm_hex_bolt', 1, 0, 0.5); this.sfx('cast', { pitch: 1.4 }); }
    } else this.stopH(dt);
  }
  animate() { const f = Math.sin(this.t * 18) * 0.5; if (this.rig.wl) this.rig.wl.rotation.y = f; if (this.rig.wr) this.rig.wr.rotation.y = -f; this.eyeAnim(this.rig.root.userData.eyes); }
}
const hexImp = { id: 'realm_hex_imp', category: 'enemies', label: 'Hex Imp', description: 'Flapping imp that lobs slow-curse bolts (being hit makes you sluggish for 3 s)',
  size: [0.8, 0.9, 0.8], scaleMode: 'uniform', tier: 1, tags: ['imp', 'flying', 'curse'], props: { hover: { type: 'number', label: 'Hover height', default: 1.6, min: 0, max: 6, step: 0.2 } },
  buildMesh: (part, kit) => impMesh(kit), create: (part, ctx) => new HexImp(part, ctx), editorGizmo: gz(14, C.purple) };

// ================================================================== 5. Bog Slime (splits, immune to pierce)
function slimeMesh(kit, small) {
  const F = R(kit); const s = small ? 0.55 : 1; const r = F.rigBase(0.9 * s); const I = r.inner;
  const b = kit.blob(0.5 * s, F.m(C.slime, { transparent: true, opacity: 0.85 }), undefined, 1.1, 0.85, 1.1); I.add(b);
  const core = kit.blob(0.2 * s, F.m(0x3f7a2a), undefined, 1, 1, 1); core.position.y = 0.2 * s; I.add(core);
  const lily = kit.cyl(0.22 * s, 0.22 * s, 0.03, F.m(C.leaf), 10); lily.position.y = 0.84 * s; I.add(lily);
  if (!small) { const fl = kit.sphere(0.07, F.m(0xff9ad0)); fl.position.set(0.08, 0.87, 0); I.add(fl); }
  addEyes(F, r, 'round', 0.52 * s, 0.42 * s, 0.9 * s);
  return finishRig(kit, r, 0.9 * s);
}
class BogSlime extends RealmFoe {
  constructor(part, ctx, small) { super(part, ctx, { radius: small ? 0.3 : 0.55, height: small ? 0.5 : 0.85, hp: small ? 1 : 2, resist: { pierce: 0, shot: 0.5 }, weak: { fire: 2 } }); this.small = small; this.hopT = Math.random(); }
  act(dt) {
    const d = this.toPlayer(_v);
    if (this.body.grounded) { this.stopH(dt, 20); if ((this.hopT -= dt) <= 0) { this.hopT = this.small ? 0.6 : 1.1; if (d < 12) this.turnToPlayer(20, 1); else this.yaw += (Math.random() - 0.5) * 2; if (!this.ledgeAhead(1.2)) { this.walk(this.small ? 3.5 : 2.6); this.body.vel.y = this.small ? 6 : 7; this.body.grounded = false; this.poke(0.4); } } }
    if (d < (this.small ? 0.7 : 1.0)) this.hurtPlayer(1);
  }
  afterPhysics() { if (this.body.grounded && this._air) this.poke(-0.4); this._air = !this.body.grounded; }
  onDeath() {
    if (this.small) return;
    for (const s of [-1, 1]) { try { const e = this.ctx.spawn?.('realm_bog_slimelet', { pos: [this.pos.x + s * 0.5, this.pos.y + 0.2, this.pos.z], yawRad: this.yaw + s }); if (e?.body) { e.body.vel.set(s * 3, 6, 0); } } catch (er) {} }
    this.fx('bubble', this.center(), { count: 12, color: C.slime });
  }
}
const bogSlime = { id: 'realm_bog_slime', category: 'enemies', label: 'Bog Slime', description: 'Hopping swamp slime: arrows sink right in (immune to pierce). Splits in two when popped. Hates fire.',
  size: [1.1, 0.9, 1.1], scaleMode: 'uniform', tier: 0, tags: ['slime', 'split'], props: {},
  buildMesh: (part, kit) => slimeMesh(kit, false), create: (part, ctx) => new BogSlime(part, ctx, false) };
const bogSlimelet = { id: 'realm_bog_slimelet', category: 'enemies', label: 'Bog Slimelet', description: 'Small bog slime (no further splitting)',
  size: [0.6, 0.5, 0.6], scaleMode: 'uniform', tier: 0, tags: ['slime'], props: {},
  buildMesh: (part, kit) => slimeMesh(kit, true), create: (part, ctx) => new BogSlime(part, ctx, true) };

// ================================================================== 6. Archer Reed (arcing arrows)
function archerMesh(kit) {
  const F = R(kit); const r = F.rigBase(1.6); const I = r.inner;
  const robe = kit.cone(0.4, 1.1, F.m(C.green), 10); I.add(robe);
  const belt = kit.cyl(0.25, 0.27, 0.08, F.m(C.leather), 10); belt.position.y = 0.6; I.add(belt);
  const head = kit.sphere(0.22, F.m(0xd9b48a)); head.position.y = 1.02; I.add(head);
  const hood = kit.cone(0.3, 0.55, F.m(0x24602e), 10); hood.position.set(0, 1.08, -0.04); I.add(hood);
  const scarf = kit.cyl(0.24, 0.26, 0.12, F.m(C.purple), 10); scarf.position.y = 0.94; I.add(scarf);
  addEyes(F, r, 'angry', 1.22, 0.18, 0.6);
  const quiver = kit.cyl(0.09, 0.09, 0.5, F.m(C.leather), 8); quiver.position.set(0.15, 0.6, -0.28); quiver.rotation.z = 0.3; I.add(quiver);
  for (let i = 0; i < 3; i++) { const f = kit.box(0.04, 0.12, 0.04, F.m(C.red)); f.position.set(0.25 + i * 0.03, 1.08, -0.3); I.add(f); }
  const bw = kit.group(); bw.position.set(-0.38, 0.75, 0.22);
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 12, Math.PI), F.m(C.woodDark)); arc.rotation.z = Math.PI / 2; arc.castShadow = true; bw.add(arc);
  const str = kit.box(0.01, 0.8, 0.01, F.m(C.cream)); str.position.y = -0.4; bw.add(str); I.add(bw); r.bow = bw;
  return finishRig(kit, r, 1.6);
}
class ArcherReed extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.5, hp: 1 }); this.cd = 1 + Math.random(); this.range = pnum(part, 'range', 20); }
  act(dt) {
    const d = this.toPlayer(_v);
    if (d > this.range) { this.stopH(dt); return; }
    this.turnToPlayer(5, dt);
    if (d < 3.5 && !this.ledgeAhead()) { this.body.vel.x = -_v.x * 2.5; this.body.vel.z = -_v.z * 2.5; } else this.stopH(dt);
    this.cd -= dt;
    if (this.cd < 0.7 && this.cd > 0) { this.glowColor.setHex(C.red); this.glow = (0.7 - this.cd) * 0.8; if (this.rig.bow) this.rig.bow.position.z = 0.22 + (0.7 - this.cd) * 0.15; }
    if (this.cd <= 0) { this.cd = 2.3; this.glow = 0; if (this.rig.bow) this.rig.bow.position.z = 0.22; shoot(this, 'realm_foe_arrow', 1, Math.min(0.12, d * 0.006), 1.0); this.sfx('bow'); }
  }
}
const archerReed = { id: 'realm_archer_reed', category: 'enemies', label: 'Archer Reed', description: 'Hooded archer that keeps its distance and looses arcing arrows (watch for the red glint)',
  size: [0.8, 1.6, 0.8], scaleMode: 'uniform', tier: 0, tags: ['archer', 'ranged'], props: { range: { type: 'number', label: 'Range', default: 20, min: 6, max: 40, step: 1 } },
  buildMesh: (part, kit) => archerMesh(kit), create: (part, ctx) => new ArcherReed(part, ctx), editorGizmo: (part) => ring(pnum(part, 'range', 20), C.red) };

// ================================================================== 7. Mimic Chest
function chestParts(kit, F, mimic) {
  const g = kit.group();
  const base = kit.roundedBox(1.1, 0.55, 0.75, 0.05, F.m(C.wood)); g.add(base);
  for (const x of [-0.45, 0.45]) { const b = kit.box(0.08, 0.57, 0.77, F.m(C.gold)); b.position.x = x; g.add(b); }
  const lid = kit.group(); lid.position.set(0, 0.55, -0.37); lid.name = 'lid';
  const top = kit.cyl(0.38, 0.38, 1.1, F.m(C.wood), 12, undefined); top.rotation.z = Math.PI / 2; top.position.set(0.55, 0, 0.37); top.scale.set(1, 1, 1); lid.add(top);
  const bandL = kit.cyl(0.39, 0.39, 0.08, F.m(C.gold), 12); bandL.rotation.z = Math.PI / 2; bandL.position.set(-0.41, 0, 0.37); lid.add(bandL);
  const bandR = kit.cyl(0.39, 0.39, 0.08, F.m(C.gold), 12); bandR.rotation.z = Math.PI / 2; bandR.position.set(0.49, 0, 0.37); lid.add(bandR);
  const lock = kit.roundedBox(0.16, 0.2, 0.06, 0.03, F.m(C.gold)); lock.position.set(0, -0.1, 0.76); lid.add(lock);
  if (mimic) {
    for (let i = 0; i < 6; i++) { const t = kit.cone(0.06, 0.14, F.m(0xffffff), 4); t.rotation.x = Math.PI; t.position.set(-0.4 + i * 0.16, -0.02, 0.7); lid.add(t); const t2 = kit.cone(0.06, 0.14, F.m(0xffffff), 4); t2.position.set(-0.32 + i * 0.16, 0.5, 0.33); g.add(t2); }
    const tongue = kit.blob(0.22, F.m(0xd94a6a), undefined, 1.3, 0.4, 1.6); tongue.position.set(0, 0.45, 0.1); tongue.name = 'tongue'; g.add(tongue);
    const e = F.eyes('angry'); e.position.set(0, 0.2, 0.75); e.scale.setScalar(0.9); lid.add(e); e.visible = false; e.name = 'eyes';
  }
  g.add(lid);
  return g;
}
class MimicChest extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.9, hp: 3, weak: { fire: 1.5 } }); this.lid = this.object3D.getObjectByName('lid'); this.eyes = this.object3D.getObjectByName('eyes'); this.stompable = false; this.contactDamage = 0; this.setState('sleep'); }
  block(hit) { return this.state === 'sleep' && !['explosion', 'pound', 'blunt'].includes(hit.kind); }
  act(dt) {
    const d = this.toPlayer(_v);
    if (this.state === 'sleep') { this.stopH(dt); if (this.lid) this.lid.rotation.x = Math.max(0, this.lid.rotation.x - dt * 4); if (d < 3.2) { this.setState('wake'); this.showAlert(); this.sfx('roar', { pitch: 1.6 }); if (this.eyes) this.eyes.visible = true; } return; }
    if (this.state === 'wake') { if (this.lid) this.lid.rotation.x = -0.9 * Math.min(1, this.stateT / 0.3); this.turnToPlayer(8, dt); if (this.stateT > 0.5) { this.setState('chomp'); this.stompable = true; this.contactDamage = 1; } return; }
    if (this.state === 'chomp') {
      if (this.lid) this.lid.rotation.x = -0.5 - Math.abs(Math.sin(this.t * 10)) * 0.6;
      if (this.body.grounded) { this.turnToPlayer(6, dt); this.walk(4.2); if (Math.random() < dt * 3) { this.body.vel.y = 6; this.sfx('kick', { pitch: 0.6 }); } }
      if (d < 1.1) this.hurtPlayer(1);
      if (this.stateT > 4.5) { this.setState('tired'); this.stompable = true; this.contactDamage = 0; if (this.rig.dizzy) this.rig.dizzy.visible = true; }
      return;
    }
    if (this.state === 'tired') { this.stopH(dt); if (this.lid) this.lid.rotation.x = -0.25; if (this.stateT > 2.2) { if (this.rig.dizzy) this.rig.dizzy.visible = false; this.setState(d < 5 ? 'chomp' : 'sleep'); if (this.state === 'sleep' && this.eyes) this.eyes.visible = false; this.stompable = this.state !== 'sleep'; } }
  }
  onDeath() { dropCoins(this, 6); }
}
const mimicChest = { id: 'realm_mimic_chest', category: 'enemies', label: 'Mimic Chest', description: 'A treasure chest... with teeth! Wakes when you come close; tough while shut. Drops crown coins.',
  size: [1.1, 0.95, 0.8], scaleMode: 'uniform', tier: 1, tags: ['chest', 'treasure', 'ambush'], props: {},
  buildMesh: (part, kit) => { const F = R(kit); const r = F.rigBase(0.95); r.inner.add(chestParts(kit, F, true)); return finishRig(kit, r, 0.95); },
  create: (part, ctx) => new MimicChest(part, ctx), editorGizmo: gz(3.2) };

// ================================================================== 8. Stone Gargoyle (swoops, vulnerable after landing)
function gargMesh(kit) {
  const F = R(kit); const r = F.rigBase(1.2); const I = r.inner; const S = F.m(0x9a948a), D = F.m(0x6f6a62);
  const body = kit.blob(0.38, S, undefined, 1, 1.1, 0.9); body.position.y = 0.2; I.add(body);
  const head = kit.blob(0.3, S, undefined, 1.1, 0.9, 1); head.position.set(0, 0.78, 0.12); I.add(head);
  const snout = kit.blob(0.15, D, undefined, 1.2, 0.8, 1.2); snout.position.set(0, 0.8, 0.38); I.add(snout);
  for (const s of [-1, 1]) {
    const horn = kit.cone(0.07, 0.3, D, 6); horn.position.set(s * 0.2, 1.0, 0); horn.rotation.set(-0.5, 0, -s * 0.5); I.add(horn);
    const w = kit.group(); w.position.set(s * 0.3, 0.6, -0.2); w.name = s < 0 ? 'wl' : 'wr';
    const m = kit.cone(0.42, 0.8, D, 3); m.rotation.z = -s * Math.PI / 2; m.scale.z = 0.12; m.position.x = s * 0.38; w.add(m); I.add(w); r[w.name] = w;
    const claw = kit.blob(0.12, D, undefined, 1, 0.6, 1.4); claw.position.set(s * 0.22, 0, 0.18); I.add(claw);
  }
  addEyes(F, r, 'glow', 0.86, 0.38, 0.7);
  const ped = kit.cyl(0.5, 0.55, 0.15, F.m(C.stoneDark), 10); ped.position.y = -0.15; ped.name = 'ped'; I.add(ped);
  return finishRig(kit, r, 1.25);
}
class Gargoyle extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.2, hp: 2, gravity: 0, weak: { blunt: 2 } }); this.noPhysics = true; this.setState('perch'); this.tgt = V(); this.contactDamage = 0; this.stompable = false; this.range = pnum(part, 'range', 7); }
  block(hit) { return (this.state === 'perch' || this.state === 'return') && !['blunt', 'explosion', 'pound'].includes(hit.kind); }
  act(dt, ctx) {
    const p = this.plr();
    if (this.state === 'perch') { this.glow = 0; if (p) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; if (Math.hypot(dx, dz) < this.range && p.pos.y < this.pos.y + 1) { this.setState('swoop'); this.showAlert(); this.sfx('roar', { pitch: 1.3 }); this.tgt.copy(p.pos); this.contactDamage = 1; } } return; }
    if (this.state === 'swoop') {
      const k = Math.min(1, dt * 3.5); this.pos.lerp(this.tgt, k); this.turnToward(Math.atan2(this.tgt.x - this.pos.x, this.tgt.z - this.pos.z), 8, dt);
      if (this.pos.distanceTo(this.tgt) < 0.3 || this.stateT > 1.6) { let gy = this.tgt.y; try { const g = ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 1, 4); if (g) gy = g.y; } catch (e) {} this.pos.y = gy; this.setState('vuln'); this.stompable = true; this.contactDamage = 0; this.fx('dust', this.pos, { count: 10 }); this.shake(0.15, 120); this.poke(-0.5); if (this.rig.dizzy) this.rig.dizzy.visible = true; }
      return;
    }
    if (this.state === 'vuln') { if (this.stateT > 2.4) { this.setState('return'); this.stompable = false; if (this.rig.dizzy) this.rig.dizzy.visible = false; } return; }
    if (this.state === 'return') { const k = Math.min(1, dt * 2.5); this.pos.lerp(this.home, k); if (this.pos.distanceTo(this.home) < 0.1) { this.pos.copy(this.home); this.yaw = this.homeYaw; this.setState('perch'); this.contactDamage = 0; } }
  }
  onTouch() { if (this.state === 'swoop') this.hurtPlayer(1); }
  animate() { const fly = this.state === 'swoop' || this.state === 'return'; const f = fly ? Math.sin(this.t * 16) * 0.7 : 0.2; if (this.rig.wl) this.rig.wl.rotation.y = f; if (this.rig.wr) this.rig.wr.rotation.y = -f; }
}
const gargoyle = { id: 'realm_stone_gargoyle', category: 'enemies', label: 'Stone Gargoyle', description: 'Perched statue that swoops when you pass below. Strike it after it lands (blunt cracks it anytime).',
  size: [1, 1.2, 1], scaleMode: 'uniform', tier: 1, tags: ['gargoyle', 'statue', 'flying'], props: { range: { type: 'number', label: 'Swoop range', default: 7, min: 3, max: 15, step: 0.5 } },
  buildMesh: (part, kit) => gargMesh(kit), create: (part, ctx) => new Gargoyle(part, ctx), editorGizmo: (part) => ring(pnum(part, 'range', 7)) };

// ================================================================== 9. Bat Swarm
function batMesh(kit) {
  const F = R(kit); const r = F.rigBase(1); const I = r.inner; const bats = [];
  for (let i = 0; i < 5; i++) {
    const b = kit.group(); const body = kit.blob(0.13, F.m(C.night), undefined, 1, 1.1, 1); b.add(body);
    for (const s of [-1, 1]) { const w = kit.cone(0.16, 0.3, F.m(0x4a3a70), 3); w.rotation.z = -s * Math.PI / 2; w.scale.z = 0.15; w.position.set(s * 0.2, 0.14, 0); w.name = 'w'; b.add(w); const e = kit.sphere(0.03, glowMat(F, C.ember, 1.2)); e.position.set(s * 0.05, 0.18, 0.11); b.add(e); }
    I.add(b); bats.push(b);
  }
  r.bats = bats; r.root.userData.bats = bats;
  return finishRig(kit, r, 1.2);
}
class BatSwarm extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1, hp: 5, gravity: 0 }); this.bats = this.object3D.userData.bats || []; this.alive5 = this.bats.map(() => true); this.baseY = this.pos.y; this.stompable = false; }
  act(dt, ctx) {
    const d = this.toPlayer(_v); const p = this.plr();
    let ty = this.baseY + 1.2;
    if (p && d < 14) { this.turnToPlayer(3, dt); this.walk(3.2); ty = p.pos.y + 1.0; } else { const dx = this.home.x - this.pos.x, dz = this.home.z - this.pos.z; this.body.vel.x = dx; this.body.vel.z = dz; }
    this.body.vel.y = (ty - this.pos.y) * 2;
    if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.1 && Math.abs(p.pos.y + 0.8 - this.pos.y - 0.5) < 1.2) this.hurtPlayer(1, 0.8);
  }
  onPlayerContact() {}
  onHit(hit, ctx) {
    if (this.dead || !hit) return;
    if (['fire', 'explosion', 'shock', 'star', 'ice'].includes(hit.kind) || hit.element) { this.applyElement(hit); this.die(hit.kind === 'fire' ? 'burn' : 'poof', hit); return; }
    const i = this.alive5.indexOf(true); if (i >= 0) { this.alive5[i] = false; this.bats[i].visible = false; this.fx('poof', this.center(), { count: 6 }); this.sfx('stomp', { pitch: 2 }); }
    this.hp = this.alive5.filter(Boolean).length; if (this.hp <= 0) this.die('poof', hit);
  }
  animate(dt) { this.bats.forEach((b, i) => { const a = this.t * 3 + (i / 5) * Math.PI * 2; b.position.set(Math.sin(a) * 0.7, 0.5 + Math.sin(this.t * 5 + i) * 0.25, Math.cos(a) * 0.7); b.rotation.y = a + Math.PI / 2; const f = Math.sin(this.t * 30 + i) * 0.8; b.children.forEach((c) => { if (c.name === 'w') c.rotation.y = f * Math.sign(c.position.x); }); }); }
}
const batSwarm = { id: 'realm_bat_swarm', category: 'enemies', label: 'Bat Swarm', description: 'Five bats in a whirling cloud. Each hit knocks out one bat; fire or magic scatters them all.',
  size: [1.6, 1.2, 1.6], scaleMode: 'uniform', tier: 0, tags: ['bat', 'flying', 'swarm'], props: {},
  buildMesh: (part, kit) => batMesh(kit), create: (part, ctx) => new BatSwarm(part, ctx), editorGizmo: gz(14, C.purple) };

// ================================================================== 10. Troll Bridgekeeper
function trollMesh(kit) {
  const F = R(kit); const r = F.rigBase(2.6); const I = r.inner; const T = F.m(C.troll);
  const body = kit.blob(0.85, T, undefined, 1.1, 1, 0.9); body.position.y = 0.45; I.add(body);
  const belly = kit.blob(0.55, F.m(0xa8b88a), undefined, 1, 1, 0.6); belly.position.set(0, 0.6, 0.45); I.add(belly);
  const loin = kit.cyl(0.8, 0.85, 0.35, F.m(C.leather), 12); loin.position.y = 0.45; I.add(loin);
  const head = kit.blob(0.45, T, undefined, 1.2, 0.9, 1); head.position.set(0, 1.95, 0.2); I.add(head);
  const nose = kit.blob(0.16, F.m(0x6a8a5a), undefined, 1, 0.9, 1.3); nose.position.set(0, 2.05, 0.65); I.add(nose);
  for (const s of [-1, 1]) {
    const tusk = kit.cone(0.06, 0.22, F.m(C.bone), 6); tusk.position.set(s * 0.2, 1.88, 0.55); I.add(tusk);
    const leg = kit.cyl(0.22, 0.26, 0.5, T, 10); leg.position.set(s * 0.4, 0, 0); I.add(leg);
    const ear = kit.blob(0.14, T, undefined, 0.5, 1, 1.4); ear.position.set(s * 0.55, 2.15, 0.1); I.add(ear);
  }
  const armL = kit.cyl(0.2, 0.2, 1.0, T, 10); armL.position.set(-0.95, 0.6, 0.2); armL.rotation.z = -0.2; I.add(armL);
  addEyes(F, r, 'angry', 2.15, 0.55, 1.1);
  const club = kit.group(); club.position.set(0.95, 1.3, 0.3); club.name = 'club';
  const arm = kit.cyl(0.2, 0.2, 0.9, T, 10); arm.position.y = -0.7; club.add(arm);
  const shaft = kit.cyl(0.1, 0.22, 1.5, F.m(C.woodDark), 8); club.add(shaft);
  for (let i = 0; i < 4; i++) { const sp = kit.cone(0.06, 0.18, F.m(C.steel), 5); const a = (i / 4) * Math.PI * 2; sp.position.set(Math.sin(a) * 0.2, 1.2, Math.cos(a) * 0.2); sp.rotation.set(Math.cos(a) * 1.5, 0, -Math.sin(a) * 1.5); club.add(sp); }
  I.add(club); r.club = club;
  return finishRig(kit, r, 2.6);
}
class Troll extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 1.0, height: 2.6, hp: 6, weak: { fire: 1.5 }, stepHeight: 0.5 }); this.heavy = true; this.stompable = false; this.contactDamage = 1; this.guard = pnum(part, 'guard', 9); }
  act(dt, ctx) {
    const d = this.toPlayer(_v);
    if (this.state === 'windup') { this.stopH(dt); if (this.rig.club) this.rig.club.rotation.x = -1.6 * Math.min(1, this.stateT / 0.8); if (this.stateT > 0.85) this.slam(ctx); return; }
    if (this.state === 'dazed') { this.stopH(dt); if (this.rig.club) this.rig.club.rotation.x = 1.4; if (this.stateT > 1.8) { this.setState('idle'); this.stompable = false; if (this.rig.dizzy) this.rig.dizzy.visible = false; if (this.rig.club) this.rig.club.rotation.x = 0; } return; }
    const hd = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
    if (d < this.guard) { if (d < 3.4) { this.setState('windup'); this.showAlert(); this.sfx('roar', { pitch: 0.6 }); return; } if (hd < this.guard) this.approach(1.9, dt, 3); else this.stopH(dt); }
    else if (hd > 0.5) { this.turnToward(Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z), 3, dt); this.walk(1.5); } else { this.stopH(dt); this.turnToward(this.homeYaw, 2, dt); }
  }
  slam(ctx) {
    this.setState('dazed'); this.stompable = true; if (this.rig.dizzy) this.rig.dizzy.visible = true;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const c = V(this.pos.x + fx * 2.2, this.pos.y + 0.1, this.pos.z + fz * 2.2);
    this.fx('ring', c, { size: 4.5, color: C.stone }); this.fx('dust', c, { count: 20, speed: 6 }); this.fx('debris', c, { count: 10, color: C.stoneDark }); this.sfx('pound'); this.shake(0.5, 300);
    const p = this.plr(); if (p && p.grounded !== false && p.pos.distanceTo(c) < 4.5 && Math.abs(p.pos.y - this.pos.y) < 1) this.hurtPlayer(1, 1.6, c);
  }
  onStomp(player, ctx) { if (this.state === 'dazed') { this.bouncePlayer(13); this.damage({ kind: 'stomp', damage: 2 }); } else { this.bouncePlayer(10); this.poke(-0.2); } }
}
const troll = { id: 'realm_troll_bridgekeeper', category: 'enemies', label: 'Troll Bridgekeeper', description: 'Hulking troll guarding a spot. Jump its club shockwave, then stomp it while it is dazed.',
  size: [2.2, 2.6, 2], scaleMode: 'uniform', tier: 2, tags: ['troll', 'brute', 'guard'], props: { guard: { type: 'number', label: 'Guard radius', default: 9, min: 4, max: 20, step: 1 } },
  buildMesh: (part, kit) => trollMesh(kit), create: (part, ctx) => new Troll(part, ctx), editorGizmo: (part) => ring(pnum(part, 'guard', 9)) };

// ================================================================== 11. Banner Bearer (aura buff)
class BannerBearer extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.0, hp: 2 }); this.auraT = 0; }
  act(dt) {
    const d = this.toPlayer(_v);
    if ((this.auraT -= dt) <= 0) { this.auraT = 0.5; let n = 0; for (const e of this.nearbyActors(7)) if (e instanceof RealmFoe && e !== this) { e.buffT = 1; n++; } if (n) this.fx('magic', V(this.pos.x, this.pos.y + 2.4, this.pos.z), { count: 3, color: C.purpleLight }); }
    if (d < 5) { this.turnToward(Math.atan2(-_v.x, -_v.z), 5, dt); if (!this.ledgeAhead() ) this.walk(3); else this.stopH(dt); }
    else if (d < 14) { this.turnToPlayer(3, dt); this.stopH(dt); }
    else this.stopH(dt);
  }
  animate() { if (this.rig.item) this.rig.item.rotation.z = Math.sin(this.t * 3) * 0.1; }
}
const bannerBearer = { id: 'realm_banner_bearer', category: 'enemies', label: 'Banner Bearer', description: 'Goblin standard-bearer: nearby foes glow purple and move 40% faster. Take it out first!',
  size: [0.8, 2.6, 0.8], scaleMode: 'uniform', tier: 1, tags: ['goblin', 'buff', 'support'], props: {},
  buildMesh: (part, kit) => gobbinMesh(kit, { cloth: C.purple, cap: C.gold, item: (kit, F) => { const g = kit.group(); g.position.set(0.38, 0.1, 0); const p = kit.cyl(0.04, 0.04, 2.3, F.m(C.woodDark), 6); g.add(p); const fl = kit.box(0.04, 0.7, 0.6, F.m(C.purple)); fl.position.set(0, 1.45, 0.32); g.add(fl); const em = kit.sphere(0.12, glowMat(F, C.ember, 1)); em.position.set(0.03, 1.75, 0.32); g.add(em); const tip = kit.cone(0.07, 0.18, F.m(C.gold), 6); tip.position.y = 2.3; g.add(tip); return g; } }),
  create: (part, ctx) => new BannerBearer(part, ctx), editorGizmo: gz(7, C.purple) };

// ================================================================== 12. Bard Goblin (song buffs + homing notes; hit the lute)
class BardGoblin extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.0, hp: 2 }); this.cd = 2; this.auraT = 0; }
  act(dt) {
    const d = this.toPlayer(_v);
    if ((this.auraT -= dt) <= 0) { this.auraT = 0.5; for (const e of this.nearbyActors(7)) if (e instanceof RealmFoe && e !== this) e.buffT = 1; }
    if (d < 16) { this.turnToPlayer(4, dt); if ((this.cd -= dt) <= 0) { this.cd = 2.6; shoot(this, 'realm_song_note', 1, 0.05, 0.7); this.sfx('whistle', { pitch: 1.2 + Math.random() * 0.5, volume: 0.5 }); this.fx('sparkle', this.center(), { count: 4, color: C.gold }); } }
    if (d < 4 && !this.ledgeAhead()) { this.body.vel.x = -_v.x * 2; this.body.vel.z = -_v.z * 2; } else this.stopH(dt);
  }
  onDamaged(hit) { if (frontal(this, hit, -0.2)) { this.stunT = 2.5; this.sfx('clang', { pitch: 2 }); this.fx('star', this.center(), { count: 5 }); if (this.rig.dizzy) this.rig.dizzy.visible = true; } }
  animate() { if (this.rig.item) this.rig.item.rotation.z = Math.sin(this.t * 12) * 0.12; this.rig.inner.rotation.z = Math.sin(this.t * 4) * 0.08; if (this.rig.dizzy && this.stunT <= 0) this.rig.dizzy.visible = false; }
}
const bardGoblin = { id: 'realm_bard_goblin', category: 'enemies', label: 'Bard Goblin', description: 'Strums a lute: its song speeds up allies and floats homing notes at you. Smack it from the front to break the tune.',
  size: [0.8, 1.1, 0.8], scaleMode: 'uniform', tier: 1, tags: ['goblin', 'music', 'support'], props: {},
  buildMesh: (part, kit) => gobbinMesh(kit, { cloth: C.green, cap: C.purple, item: (kit, F) => { const g = kit.group(); g.position.set(0, 0.25, 0.34); g.rotation.z = 0.7; const b = kit.blob(0.2, F.m(C.wood), undefined, 1, 1.2, 0.4); g.add(b); const n = kit.box(0.06, 0.5, 0.04, F.m(C.woodDark)); n.position.y = 0.4; g.add(n); const h = kit.sphere(0.06, F.m(0x1b1530)); h.position.set(0, 0.22, 0.07); g.add(h); return g; } }),
  create: (part, ctx) => new BardGoblin(part, ctx), editorGizmo: gz(7, C.gold) };

// ================================================================== 13. Cursed Armour (reanimates until its helm is carried away)
function armourMesh(kit) {
  const F = R(kit); const r = F.rigBase(1.8); const I = r.inner; const A = F.m(0x7c8393), D = F.m(0x4d5260);
  const pieces = kit.group(); pieces.name = 'pieces'; I.add(pieces);
  const chest = kit.roundedBox(0.75, 0.6, 0.48, 0.12, A); chest.position.y = 0.75; pieces.add(chest);
  const skirt = kit.cone(0.45, 0.4, D, 8); skirt.position.y = 0.42; skirt.rotation.x = Math.PI; skirt.position.y = 0.82; pieces.add(skirt);
  for (const s of [-1, 1]) { const leg = kit.cyl(0.11, 0.13, 0.5, D, 8); leg.position.set(s * 0.17, 0, 0); pieces.add(leg); const pa = kit.sphere(0.18, A); pa.position.set(s * 0.45, 1.12, 0); pieces.add(pa); const arm = kit.cyl(0.09, 0.09, 0.5, D, 8); arm.position.set(s * 0.48, 0.62, 0.05); pieces.add(arm); }
  const helm = kit.group(); helm.name = 'helm'; helm.position.y = 1.35;
  const h = kit.cyl(0.26, 0.28, 0.42, A, 12); helm.add(h); const top = kit.sphere(0.26, A); top.position.y = 0.16; top.scale.y = 0.7; helm.add(top);
  const vis = kit.box(0.36, 0.06, 0.1, F.m(0x10101a)); vis.position.set(0, 0.22, 0.22); helm.add(vis);
  for (const s of [-1, 1]) { const ey = kit.sphere(0.045, glowMat(F, C.purpleLight, 1.4)); ey.position.set(s * 0.08, 0.24, 0.27); helm.add(ey); }
  pieces.add(helm);
  const sw = kit.box(0.09, 0.9, 0.04, F.m(C.steel)); sw.position.set(0.52, 0.2, 0.25); sw.rotation.x = 0.5; sw.name = 'sword'; pieces.add(sw);
  const wisp = kit.sphere(0.2, kit.glow(C.purpleLight, { opacity: 0.4 })); wisp.position.y = 1.0; wisp.castShadow = false; pieces.add(wisp);
  return finishRig(kit, r, 1.85);
}
class CursedArmour extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.8, hp: 2, resist: { pierce: 0.5, shot: 0.5 }, weak: { magic: 2 } }); this.cd = 0; this.helmEnt = null; this.pieces = this.object3D.getObjectByName('pieces'); this.helm = this.object3D.getObjectByName('helm'); }
  act(dt, ctx) {
    if (this.state === 'heap') {
      this.stopH(dt);
      if (this.pieces) this.pieces.scale.y = Math.max(0.25, 1 - this.stateT * 4);
      if (this.stateT > 4) {
        const h = this.helmEnt; const near = h && h.alive !== false && !h._removed && !h.carriedBy && h.pos.distanceTo(this.pos) < 5;
        if (near) { try { ctx.despawn?.(h); } catch (e) {} this.helmEnt = null; if (this.helm) this.helm.visible = true; this.setState('rise'); this.sfx('cast', { pitch: 0.5 }); this.fx('magic', this.center(), { count: 16, color: C.purpleLight }); }
        else { this.final = true; this.die('poof', { kind: 'magic' }); }
      }
      return;
    }
    if (this.state === 'rise') { if (this.pieces) this.pieces.scale.y = Math.min(1, 0.25 + this.stateT * 1.5); if (this.stateT > 0.6) { this.hp = 2; this.stompable = true; this.contactDamage = 1; this.setState('idle'); } return; }
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'windup') { this.stopH(dt); if (this.stateT > 0.5) { strike(this, 1.7); this.sfx('swing'); this.setState('idle'); this.cd = 1.4; } return; }
    if (d < 10) { if (d < 1.9 && this.cd <= 0) { this.setState('windup'); this.glowColor.setHex(C.purpleLight); this.glow = 0.6; return; } this.glow = 0; this.approach(1.7, dt, 3); } else this.stopH(dt);
  }
  die(style, hit) {
    if (this.final || hit?.kind === 'star' || hit?.kind === 'crush') return super.die(style, hit);
    if (this.state === 'heap') return;
    this.setState('heap'); this.hp = 99; this.stompable = false; this.contactDamage = 0; this.glow = 0;
    this.sfx('break'); this.fx('debris', this.center(), { count: 10, color: 0x7c8393 });
    if (this.helm) this.helm.visible = false;
    try { this.helmEnt = this.ctx.spawn?.('realm_cursed_helm', { pos: [this.pos.x, this.pos.y + 1.4, this.pos.z] }); this.helmEnt?.impulse?.(V(Math.sin(this.yaw + 2) * 3, 6, Math.cos(this.yaw + 2) * 3)); } catch (e) { this.helmEnt = null; }
    try { this.ctx.game?.toast?.('Carry the cursed helm away before the armour rises!'); } catch (e) {}
  }
}
const cursedArmour = { id: 'realm_cursed_armour', category: 'enemies', label: 'Cursed Armour', description: 'Empty suit of armour. Knock it apart, then carry its helm (5 m+) away or it reassembles!',
  size: [1, 1.85, 0.8], scaleMode: 'uniform', tier: 2, tags: ['armour', 'undead', 'puzzle'], props: {},
  buildMesh: (part, kit) => armourMesh(kit), create: (part, ctx) => new CursedArmour(part, ctx), editorGizmo: gz(5, C.purpleLight) };

// ================================================================== 14. Hedge Witch (frog curse)
function witchMesh(kit) {
  const F = R(kit); const r = F.rigBase(1.7); const I = r.inner;
  const dress = kit.cone(0.5, 1.0, F.m(0x3a5a2e), 10); I.add(dress);
  const shawl = kit.cone(0.38, 0.45, F.m(C.purple), 10); shawl.position.y = 0.6; I.add(shawl);
  const head = kit.sphere(0.24, F.m(0xa9d17a)); head.position.y = 0.95; I.add(head);
  const nose = kit.cone(0.05, 0.2, F.m(0x8cb85a), 6); nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.1, 0.25); I.add(nose);
  const brim = kit.cyl(0.42, 0.42, 0.04, F.m(0x2b2440), 16); brim.position.y = 1.32; I.add(brim);
  const hat = kit.cone(0.24, 0.6, F.m(0x2b2440), 10); hat.position.y = 1.34; hat.rotation.z = 0.2; I.add(hat);
  const band = kit.cyl(0.235, 0.24, 0.06, F.m(C.bloom), 10); band.position.y = 1.36; I.add(band);
  for (let i = 0; i < 4; i++) { const leaf = kit.blob(0.07, F.m(C.leaf), undefined, 1.5, 0.4, 0.8); const a = i * 1.6; leaf.position.set(Math.sin(a) * 0.36, 0.95 + (i % 2) * 0.1, Math.cos(a) * 0.36); I.add(leaf); }
  addEyes(F, r, 'slit', 1.12, 0.2, 0.6);
  const broom = kit.group(); broom.position.set(0.4, 0.2, 0.05); broom.rotation.z = -0.2; const st = kit.cyl(0.03, 0.03, 1.4, F.m(C.wood), 6); broom.add(st); const bri = kit.cone(0.14, 0.35, F.m(C.straw), 8); bri.rotation.x = Math.PI; bri.position.y = 0.35; broom.add(bri); I.add(broom);
  const orb = kit.sphere(0.09, glowMat(F, C.bloom, 1.2)); orb.position.set(-0.35, 0.75, 0.25); I.add(orb);
  return finishRig(kit, r, 1.75);
}
class HedgeWitch extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, hp: 2 }); this.cd = 2.5; }
  act(dt) {
    const d = this.toPlayer(_v);
    if (d > 18) { this.stopH(dt); return; }
    this.turnToPlayer(4, dt);
    const want = d < 6 ? -2.6 : d > 10 ? 1.6 : 0; if (this.ledgeAhead() && want > 0) this.stopH(dt); else { this.body.vel.x = _v.x * want; this.body.vel.z = _v.z * want; }
    this.cd -= dt; if (this.cd < 0.8) { this.glowColor.setHex(C.bloom); this.glow = 0.7 * (1 - this.cd / 0.8); }
    if (this.cd <= 0) { this.cd = 4; this.glow = 0; shoot(this, 'realm_frog_hex', 1, 0, 0.8); this.sfx('cast', { pitch: 0.8 }); this.fx('leaf', this.center(), { count: 8 }); }
  }
}
const hedgeWitch = { id: 'realm_hedge_witch', category: 'enemies', label: 'Hedge Witch', description: 'Keeps her distance and casts a green hex that turns you into a frog for 4 s (low jumps!)',
  size: [1, 1.75, 1], scaleMode: 'uniform', tier: 2, tags: ['witch', 'curse', 'frog'], props: {},
  buildMesh: (part, kit) => witchMesh(kit), create: (part, ctx) => new HedgeWitch(part, ctx), editorGizmo: gz(18, C.bloom) };

// ================================================================== 15. Lantern Knight (shield breaks only to blunt)
function lanternKnightMesh(kit) {
  const F = R(kit); const r = F.rigBase(2); const I = r.inner; const A = F.m(0x4d5260), G = F.m(C.gold);
  const body = kit.roundedBox(0.9, 0.9, 0.6, 0.15, A); body.position.y = 0.5; I.add(body);
  const tabard = kit.box(0.6, 0.8, 0.05, F.m(C.green)); tabard.position.set(0, 0.45, 0.31); I.add(tabard);
  const emb = kit.sphere(0.1, glowMat(F, C.flame, 1)); emb.position.set(0, 0.9, 0.34); I.add(emb);
  const helm = kit.cyl(0.3, 0.32, 0.5, A, 12); helm.position.y = 1.4; I.add(helm);
  const crest = kit.box(0.06, 0.2, 0.5, G); crest.position.y = 1.85; I.add(crest);
  const vis = kit.box(0.4, 0.08, 0.1, F.m(0x10101a)); vis.position.set(0, 1.68, 0.27); I.add(vis);
  for (const s of [-1, 1]) { const ey = kit.sphere(0.04, glowMat(F, C.flame, 1.4)); ey.position.set(s * 0.09, 1.7, 0.31); I.add(ey); const leg = kit.cyl(0.14, 0.16, 0.5, A, 8); leg.position.set(s * 0.22, 0, 0); I.add(leg); }
  const lan = kit.group(); lan.position.set(0.62, 0.6, 0.2); lan.name = 'lantern';
  const cage = kit.roundedBox(0.26, 0.34, 0.26, 0.04, G); lan.add(cage); const fl = kit.sphere(0.13, glowMat(F, C.flame, 1.6)); fl.position.y = 0.04; lan.add(fl); const hook = kit.cyl(0.02, 0.02, 0.3, G, 6); hook.position.y = 0.34; lan.add(hook); I.add(lan);
  const sh = kit.group(); sh.name = 'shield'; sh.position.set(-0.3, 0.3, 0.5);
  const face = kit.roundedBox(0.8, 1.2, 0.1, 0.08, F.m(C.green)); sh.add(face); const rim = kit.box(0.1, 1.22, 0.12, G); sh.add(rim); const rim2 = kit.box(0.82, 0.1, 0.12, G); rim2.position.y = 0.8; sh.add(rim2);
  const lamp = kit.sphere(0.1, glowMat(F, C.flame, 1)); lamp.position.set(0, 0.8, 0.08); sh.add(lamp);
  I.add(sh);
  return finishRig(kit, r, 2.05);
}
class LanternKnight extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 2, hp: 3, weak: { blunt: 1.5 } }); this.shieldUp = true; this.shield = this.object3D.getObjectByName('shield'); this.lan = this.object3D.getObjectByName('lantern'); this.cd = 0; this.heavy = true; }
  block(hit) {
    if (!this.shieldUp || !frontal(this, hit)) return false;
    if (['blunt', 'explosion', 'pound', 'crush'].includes(hit.kind)) { this.shieldUp = false; if (this.shield) this.shield.visible = false; this.fx('debris', this.center(), { count: 14, color: C.green }); this.sfx('break'); this.stunT = 1.2; this.ctx.game?.toast?.('Shield shattered!'); return true; }
    return true;
  }
  act(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'windup') { this.stopH(dt); if (this.lan) this.lan.rotation.x = -1.4 * Math.min(1, this.stateT / 0.6); if (this.stateT > 0.65) { strike(this, 2.0, 1, 0, 1.5); this.sfx('fire'); this.fx('fire', V(this.pos.x + Math.sin(this.yaw) * 1.5, this.pos.y + 0.8, this.pos.z + Math.cos(this.yaw) * 1.5), { count: 10 }); this.setState('idle'); this.cd = 1.6; if (this.lan) this.lan.rotation.x = 0; } return; }
    if (d < 11) { if (d < 2.2 && this.cd <= 0) { this.setState('windup'); return; } this.approach(this.shieldUp ? 1.4 : 2.4, dt, 2.5); } else this.stopH(dt);
  }
}
const lanternKnight = { id: 'realm_lantern_knight', category: 'enemies', label: 'Lantern Knight', description: 'Towering knight with a tower shield that only blunt blows can shatter. Swings a burning lantern.',
  size: [1.3, 2.05, 1.2], scaleMode: 'uniform', tier: 2, tags: ['knight', 'shield', 'heavy'], props: {},
  buildMesh: (part, kit) => lanternKnightMesh(kit), create: (part, ctx) => new LanternKnight(part, ctx), editorGizmo: gz(11) };

// ================================================================== 16. Tax Collector (steals coins and flees)
class TaxCollector extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.1, hp: 2 }); this.loot = 0; this.cd = 0; }
  act(dt, ctx) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'flee') { this.turnToward(Math.atan2(-_v.x, -_v.z), 6, dt); if (this.ledgeAhead() || this.wallHit(dt)) this.yaw += 1.5; this.walk(5.2); if (d > 25) this.stopH(dt); return; }
    if (d < 12) { this.approach(3.6, dt); if (d < 1.1 && this.cd <= 0) this.steal(ctx); } else this.stopH(dt);
  }
  steal(ctx) {
    const g = ctx.game; const n = Math.min(5, g?.coins ?? 0); this.cd = 2;
    if (n > 0) { g.found = Math.max(0, g.found - n); g.addCoins(-n); this.loot += n; /* he drops them again: found twice is found once */ g.toast?.(`The Tax Collector took ${n} coins! Catch him!`); this.sfx('coin', { pitch: 0.6 }); }
    else this.hurtPlayer(1);
    this.setState('flee'); this.showAlert();
  }
  onDeath() { dropCoins(this, Math.max(3, this.loot)); }
  animate() { this.rig.inner.position.y = -0.55 + Math.abs(Math.sin(this.t * (this.state === 'flee' ? 18 : 10))) * 0.06; }
}
const taxCollector = { id: 'realm_tax_collector', category: 'enemies', label: 'Tax Collector', description: 'Top-hatted goblin that snatches up to 5 coins and runs. Catch him to get them back (with interest!)',
  size: [0.8, 1.4, 0.8], scaleMode: 'uniform', tier: 1, tags: ['goblin', 'thief', 'coins'], props: {},
  buildMesh: (part, kit) => gobbinMesh(kit, { cloth: 0x2b2440, hat: 'top', item: (kit, F) => { const g = kit.group(); const sack = kit.blob(0.2, F.m(C.straw), undefined, 1, 1.1, 1); sack.position.set(-0.3, 0.1, -0.2); g.add(sack); const c = kit.cyl(0.08, 0.08, 0.03, F.m(C.gold), 10); c.position.set(-0.3, 0.42, -0.2); g.add(c); const book = kit.roundedBox(0.22, 0.28, 0.06, 0.02, F.m(C.red)); book.position.set(0.32, 0.25, 0.2); g.add(book); return g; } }),
  create: (part, ctx) => new TaxCollector(part, ctx), editorGizmo: gz(12, C.gold) };

export { strike, frontal, shoot, dropCoins, finishRig, chestParts, gobbinMesh };
export const ENEMIES = [squireTin, gobbin, boneRattler, hexImp, bogSlime, bogSlimelet, archerReed, mimicChest, gargoyle, batSwarm, troll, bannerBearer, bardGoblin, cursedArmour, hedgeWitch, lanternKnight, taxCollector];
