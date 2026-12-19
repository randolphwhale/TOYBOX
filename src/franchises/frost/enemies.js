// frost enemies (14 regulars). Mini-boss + boss live in bosses.js.
import * as THREE from 'three';
import { Foe, lobDir, enemy, SPEED, PATROL, LOOT, fwd, yawOf, num, chill } from './foe.js';
import { spawnPart } from '../../parts/mech_util.js';
import { T, C, ball, glowM, iceM, yetiBody, yetiArm, snowmanBody, beanie, scarf, skis, iceCrystal, crystalCluster, snowPile, icicle } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const fire = (self, ctx, id, from, dir) => { try { return ctx.combat.fire(id, { from, dir, owner: self }); } catch (e) { return null; } };
const FIRE_WEAK = { fire: 2 };

// ============================================================ 1. Snowball Imp (packs and lobs snowballs)
class SnowballImp extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.9, hp: 1, speed: 2.4, weak: FIRE_WEAK }); this.cd = 1 + Math.random(); this.held = this.object3D.getObjectByName('held'); this.arm = this.object3D.getObjectByName('arm'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (d < 3) { this.chase(dt, 3.4, -1); return; }
    if (d < 15) {
      this.stopH(dt); this.turnToPlayer(6, dt);
      if (this.held) this.held.visible = this.cd < 0.8;
      if (this.cd <= 0) { this.cd = num(this.props.interval, 2.2); const from = _w.set(this.pos.x, this.pos.y + 1.0, this.pos.z); const p = this.plr(); if (p) { fire(this, ctx, 'frost_snowball_e', from.clone(), lobDir(from, _u.set(p.pos.x, p.pos.y + 0.8, p.pos.z), 14, 16).clone()); this.sfx('swing', { pitch: 1.5 }); this._throwT = 0.25; this.poke(0.4); } }
    } else this.patrol(dt);
  }
  animate(dt) { if (this._throwT > 0) this._throwT -= dt; if (this.arm) this.arm.rotation.x = this._throwT > 0 ? 1.2 : -2 + Math.sin(this.t * 4) * 0.2; this.rig.spin.rotation.z = Math.sin(this.t * 10) * 0.05; }
}
export const snowballImp = enemy('frost_snowball_imp', 'Snowball Imp', 'Mischievous blue imp that packs snowballs and lobs them at you (fire melts it)', [0.9, 1, 0.9],
  { tags: ['imp', 'thrower', 'snow'], props: { interval: { type: 'number', label: 'Throw every (s)', default: 2.2, min: 1, max: 8, step: 0.5 }, patrol: PATROL, loot: LOOT('frost_snowflake') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.9); const body = kit.blob(0.38, 0x6fb0e8, undefined, 1, 1.05, 0.95); r.inner.add(body);
    const belly = kit.blob(0.26, C.snow, undefined, 1, 0.9, 0.5); belly.position.set(0, 0.12, 0.2); r.inner.add(belly);
    for (const sx of [-1, 1]) { const ear = kit.cone(0.1, 0.3, 0x6fb0e8, 5); ear.position.set(sx * 0.28, 0.62, 0); ear.rotation.z = -sx * 0.6; r.inner.add(ear); const ft = kit.blob(0.12, 0x4a86c0, undefined, 1.2, 0.5, 1.4); ft.position.set(sx * 0.17, 0, 0.06); r.inner.add(ft); }
    r.inner.add(eyesAt(F, 'angry', 0, 0.5, 0.33, 0.8));
    const hat = beanie(kit, 0.7); hat.position.y = 0.7; r.inner.add(hat);
    const arm = kit.group(); arm.name = 'arm'; arm.position.set(0.32, 0.45, 0); r.inner.add(arm); const a = kit.cyl(0.06, 0.06, 0.3, 0x6fb0e8, 6); arm.add(a);
    const held = ball(kit, 0.16, C.snow); held.name = 'held'; held.position.y = 0.35; arm.add(held);
    return r.root; }, SnowballImp);

// ============================================================ 2. Icicle Bat (hangs, swoops, drops icicles)
class IcicleBat extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, hp: 1, gravity: 0, weak: FIRE_WEAK }); this.noPhysics = true; this.st = 'hang'; this.stt = 0; this.wings = this.object3D.getObjectByName('wings'); this.a = Math.random() * 6; this.dropCd = 1; }
  think(dt, ctx) {
    this.stt += dt; const p = this.plr(); const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : Infinity;
    if (this.st === 'hang') { this.rig.spin.rotation.x = Math.PI; if (d < 8) { this.st = 'fly'; this.stt = 0; this.showAlert(); this.sfx('whistle', { pitch: 2.2 }); } return; }
    this.rig.spin.rotation.x = 0;
    if (this.st === 'fly') {
      this.a += dt * 1.4; const R = 3; const tx = p ? p.pos.x : this.home.x, tz = p ? p.pos.z : this.home.z;
      _w.set(tx + Math.cos(this.a) * R, (p ? p.pos.y : this.home.y) + 3.2 + Math.sin(this.t * 2) * 0.4, tz + Math.sin(this.a) * R); this.moveTo(_w, dt, 5);
      this.dropCd -= dt;
      if (this.dropCd <= 0 && d < 3.5) { this.dropCd = 2.2; fire(this, ctx, 'frost_icicle_fall', this.pos.clone().setY(this.pos.y - 0.3), _u.set(0, -1, 0).clone()); this.sfx('break', { pitch: 2 }); }
      if (this.stt > 5 && p) { this.st = 'swoop'; this.stt = 0; this.tgt = p.pos.clone().setY(p.pos.y + 0.8); this.showAlert(); }
      if (!p || d > 20) { this.st = 'home'; this.stt = 0; }
    } else if (this.st === 'swoop') { this.moveTo(this.tgt, dt, 10); if (p && p.pos.distanceTo(this.pos) < 1.0) this.hurtPlayer(1, 0.8); if (this.pos.distanceTo(this.tgt) < 0.3 || this.stt > 1.5) { this.st = 'fly'; this.stt = 0; } }
    else if (this.st === 'home') { if (this.moveTo(this.home, dt, 5) < 0.1) { this.st = 'hang'; this.stt = 0; } }
  }
  animate() { if (this.wings) this.wings.children.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (this.st === 'hang' ? 1.2 : Math.sin(this.t * 22) * 0.7); }); }
}
export const icicleBat = enemy('frost_icicle_bat', 'Icicle Bat', 'Hangs upside down from ledges; wakes to circle overhead dropping icicles, then swoops', [1.2, 0.7, 0.8],
  { tags: ['bat', 'flying', 'ice', 'cave'], props: { loot: LOOT() } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.6); const body = ball(kit, 0.25, 0x4a5a8a); body.position.y = 0.28; r.inner.add(body);
    for (const sx of [-1, 1]) { const ear = kit.cone(0.07, 0.2, 0x4a5a8a, 4); ear.position.set(sx * 0.12, 0.45, 0); r.inner.add(ear); }
    r.inner.add(eyesAt(F, 'glow', 0, 0.32, 0.22, 0.6));
    const wings = kit.group(); wings.name = 'wings'; wings.position.y = 0.3; r.inner.add(wings);
    for (const sx of [-1, 1]) { const w = kit.group(); const m = kit.box(0.55, 0.04, 0.35, 0x6a7ab0); m.position.x = sx * 0.3; w.add(m); for (let i = 0; i < 3; i++) { const ic = kit.cone(0.04, 0.18, iceM(kit), 4); ic.rotation.x = Math.PI; ic.position.set(sx * (0.15 + i * 0.17), -0.18, 0); w.add(ic); } wings.add(w); }
    const tusk = kit.cone(0.05, 0.35, iceM(kit), 5); tusk.rotation.x = Math.PI; tusk.position.set(0, -0.3, 0.1); r.inner.add(tusk);
    return r.root; }, IcicleBat);

// ============================================================ 3. Ski Bandit (fast straight ski rushes, wide turns)
class SkiBandit extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.5, hp: 2, speed: 3, loot: 'frost_snowflake' }); this.vx = 0; this.vz = 0; this.cd = 0; this.st = 'eye'; this.stt = 0; this.pole = this.object3D.getObjectByName('pole'); }
  think(dt) {
    this.stt += dt; const d = this.toPlayer(_v);
    if (this.st === 'eye') { this.stopH(dt, 20); this.turnToPlayer(4, dt); if (d < 14 && this.stt > 0.8) { this.st = 'rush'; this.stt = 0; this.showAlert(); this.sfx('whoosh'); } else if (d > 14) this.patrol(dt); return; }
    if (this.st === 'rush') {
      this.turnToPlayer(1.2, dt); const sp = Math.min(11, 4 + this.stt * 6); this.walk(sp);
      if (d < 1.6) this.strike(1.8, 0.2, 1, 1.6);
      if (this.stt > 2.4 || (this.body.grounded && this.ledgeAhead(0.9)) || this._wall) { this._wall = false; this.st = 'eye'; this.stt = 0; this.poke(-0.4); this.fx('ice', this.pos.clone(), { count: 8 }); }
      if (Math.random() < dt * 12) this.fx('ice', this.pos.clone(), { count: 1 });
    }
  }
  animate() { if (this.pole) this.pole.rotation.x = this.st === 'rush' ? -0.9 + Math.sin(this.t * 12) * 0.3 : -0.2; this.rig.spin.rotation.x = this.st === 'rush' ? 0.25 : 0; }
}
export const skiBandit = enemy('frost_ski_bandit', 'Ski Bandit', 'Masked ski racer: lines you up, then rockets downhill in a straight line (side-step and stomp!)', [1, 1.6, 1.4],
  { tags: ['skier', 'bandit', 'charger', 'humanoid'], props: { patrol: PATROL, loot: LOOT('frost_snowflake') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.5); const sk = skis(kit, 1.4, C.ink); r.inner.add(sk);
    const legs = kit.cyl(0.18, 0.2, 0.5, C.ink, 8); legs.position.y = 0.05; r.inner.add(legs);
    const torso = kit.blob(0.32, 0x7a3aa8, undefined, 1, 1.15, 0.85); torso.position.y = 0.5; r.inner.add(torso);
    const sc = scarf(kit, 0.24, C.gold); sc.position.y = 1.08; r.inner.add(sc);
    const head = ball(kit, 0.24, C.skin); head.position.y = 1.38; r.inner.add(head);
    const mask = kit.box(0.42, 0.12, 0.2, C.ink); mask.position.set(0, 1.4, 0.13); r.inner.add(mask); r.inner.add(eyesAt(F, 'angry', 0, 1.46, 0.24, 0.55));
    const goggles = kit.box(0.36, 0.1, 0.05, glowM(kit, C.gold, 0.5)); goggles.position.set(0, 1.55, 0.2); r.inner.add(goggles);
    const hat = beanie(kit, 0.85, 0x7a3aa8, C.gold); hat.position.y = 1.52; r.inner.add(hat);
    const pole = kit.group(); pole.name = 'pole'; pole.position.set(0.38, 0.85, 0); r.inner.add(pole); const ps = kit.cyl(0.02, 0.02, 1.1, C.metal, 5); ps.rotation.x = Math.PI; pole.add(ps);
    return r.root; }, SkiBandit);

// ============================================================ 4. Frost Ram (charges; dizzy after a wall bonk)
class FrostRam extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.1, hp: 3, speed: 1.8, heavy: true, loot: 'frost_snowflake', resist: { blunt: 0.5 } }); this.st = 'graze'; this.stt = 0; this.dizzy = this.object3D.getObjectByName('dz'); }
  think(dt) {
    this.stt += dt; const d = this.toPlayer(_v);
    if (this.dizzy) this.dizzy.visible = this.st === 'dizzy';
    if (this.st === 'graze') { this.patrol(dt, this.speed); if (d < 10 && Math.abs(this.playerDY()) < 2) { this.st = 'paw'; this.stt = 0; this.showAlert(); } return; }
    if (this.st === 'paw') { this.stopH(dt); this.turnToPlayer(5, dt); this.poke(Math.sin(this.stt * 20) * 0.05); if (this.stt > 0.9) { this.st = 'charge'; this.stt = 0; this.sfx('gallop'); } return; }
    if (this.st === 'charge') {
      this.walk(9.5); if (d < 1.5) this.strike(1.6, 0, 1, 2.4);
      if (Math.random() < dt * 14) this.fx('snowpuff', this.pos.clone(), { count: 1 });
      if (this._wall) { this._wall = false; this.st = 'dizzy'; this.stt = 0; this.sfx('clang', { pitch: 0.6 }); this.shake(0.25, 200); this.fx('star', this.center(), { count: 6 }); this.stompable = true; }
      else if (this.stt > 1.8 || (this.body.grounded && this.ledgeAhead(0.6))) { this.st = 'graze'; this.stt = 0; }
      return;
    }
    if (this.st === 'dizzy') { this.stopH(dt); if (this.stt > 2.5) { this.st = 'graze'; this.stt = 0; } }
  }
  onHit(hit, ctx) { if (this.st === 'dizzy' && hit) hit = { ...hit, damage: (hit.damage ?? 1) * 2 }; return super.onHit(hit, ctx); }
  animate() { if (this.dizzy?.visible) this.dizzy.rotation.y += 0.15; this.rig.spin.rotation.x = this.st === 'charge' ? 0.15 : 0; }
}
export const frostRam = enemy('frost_frost_ram', 'Frost Ram', 'Curly-horned ram that paws the snow and charges: dodge so it bonks a wall and goes dizzy (double damage)', [1.4, 1.3, 1.8],
  { tags: ['ram', 'charger', 'beast', 'heavy'], tier: 1, props: { patrol: PATROL, loot: LOOT('frost_snowflake') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.1); const body = kit.blob(0.55, C.fur, undefined, 1, 0.8, 1.35); body.position.y = 0.35; r.inner.add(body);
    for (let i = 0; i < 8; i++) { const p = ball(kit, 0.2, C.furShade); p.position.set(Math.sin(i * 1.7) * 0.35, 0.8 + (i % 2) * 0.08, -0.4 + (i / 8) * 0.9); r.inner.add(p); }
    for (const [x, z] of [[-0.3, 0.4], [0.3, 0.4], [-0.3, -0.4], [0.3, -0.4]]) { const l = kit.cyl(0.07, 0.07, 0.4, C.ink, 6); l.position.set(x, 0, z); r.inner.add(l); }
    const head = kit.blob(0.28, 0x5a6a80, undefined, 1, 1, 1.2); head.position.set(0, 0.6, 0.75); r.inner.add(head);
    r.inner.add(eyesAt(F, 'angry', 0, 0.88, 0.98, 0.6));
    for (const sx of [-1, 1]) { const h = kit.torus(0.16, 0.06, C.ice); h.position.set(sx * 0.27, 0.72, 0.68); h.rotation.y = Math.PI / 2; r.inner.add(h); }
    const dz = kit.group(); dz.name = 'dz'; dz.visible = false; dz.position.y = 1.35; r.inner.add(dz); for (let i = 0; i < 3; i++) { const s = kit.star(0.12, 0.05, C.gold); s.position.set(Math.cos(i * 2.1) * 0.4, 0, Math.sin(i * 2.1) * 0.4); dz.add(s); }
    return r.root; }, FrostRam);

// ============================================================ 5. Avalanche Roller (rolls, grows; stomp it while small)
class AvalancheRoller extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1, hp: 2, speed: 3, weak: FIRE_WEAK }); this.size = 1; this.ballN = this.object3D.getObjectByName('ball'); this.cd = 0; }
  think(dt) {
    const d = this.toPlayer(_v);
    if (d < 16) { this.chase(dt, 3 + this.size * 2.2, 1, 2.2); const h = Math.hypot(this.body.vel.x, this.body.vel.z); this.size = Math.min(2.2, this.size + h * dt * 0.04); }
    else { this.stopH(dt, 6); this.size = Math.max(1, this.size - dt * 0.2); }
    this.body.radius = 0.5 * this.sc * this.size; this.body.height = 1 * this.sc * this.size;
    this.stompable = this.size < 1.5; this.contactDamage = this.size > 1.8 ? 2 : 1;
    if (this._wall && this.size > 1.4) { this._wall = false; this.fx('snowpuff', this.center(), { count: 14 }); this.sfx('stomp'); this.size = 1; }
  }
  animate(dt) { if (this.ballN) { const h = Math.hypot(this.body.vel.x, this.body.vel.z); this.ballN.rotation.x += h * dt / (0.5 * this.size); } this.rig.inner.scale.setScalar(this.size); }
}
export const avalancheRoller = enemy('frost_avalanche_roller', 'Avalanche Roller', 'Grumpy snowball critter that rolls after you and GROWS as it rolls: stomp it while small, or make it smash a wall', [1, 1, 1],
  { tags: ['roller', 'snowball', 'grows'], props: { loot: LOOT('frost_snowflake') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1); const ballN = kit.group(); ballN.name = 'ball'; ballN.position.y = 0.5; r.inner.add(ballN);
    const b = ball(kit, 0.5, C.snow); ballN.add(b); for (let i = 0; i < 6; i++) { const rk = ball(kit, 0.08, C.rock); const a = i * 1.1; rk.position.set(Math.cos(a) * 0.46, Math.sin(a * 1.7) * 0.3, Math.sin(a) * 0.46); ballN.add(rk); }
    const face = kit.group(); face.position.set(0, 0.55, 0.45); r.inner.add(face); face.add(eyesAt(F, 'angry', 0, 0, 0, 0.7));
    const brow = kit.box(0.4, 0.06, 0.06, C.ink); brow.position.set(0, 0.12, 0.02); face.add(brow);
    return r.root; }, AvalancheRoller);

// ============================================================ 6. Aurora Wisp (phases in/out, homing bolts)
class AuroraWisp extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.8, hp: 2, gravity: 0, stompable: false }); this.noPhysics = true; this.cd = 2; this.phase = 0; this.trails = this.object3D.getObjectByName('trails'); }
  get phased() { return Math.sin(this.t * 0.9) < -0.35; }
  think(dt, ctx) {
    const p = this.plr(); const ph = this.phased;
    this.noContact = ph; this.setOpacity(ph ? 0.25 : 1);
    _w.set(this.home.x + Math.sin(this.t * 0.6) * 3, this.home.y + 1.5 + Math.sin(this.t * 1.7) * 0.6, this.home.z + Math.cos(this.t * 0.45) * 3); this.moveTo(_w, dt, 3);
    if (p) this.turnToPlayer(4, dt);
    this.cd -= dt;
    if (!ph && p && this.cd <= 0 && p.pos.distanceTo(this.pos) < 16) { this.cd = 2.6; fire(this, ctx, 'frost_aurora_bolt_e', this.center(), _u.set(p.pos.x - this.pos.x, p.pos.y + 0.9 - this.pos.y - 0.4, p.pos.z - this.pos.z).normalize().clone()); this.sfx('cast', { pitch: 1.6 }); }
  }
  onHit(hit, ctx) { if (this.phased && hit?.kind !== 'magic') return false; return super.onHit(hit, ctx); }
  animate(dt) { if (this.trails) this.trails.children.forEach((c, i) => { c.rotation.z = Math.sin(this.t * 3 + i) * 0.4; }); this.rig.spin.rotation.y += dt * 1.5; }
}
export const auroraWisp = enemy('frost_aurora_wisp', 'Aurora Wisp', 'A ribbon of northern light that drifts and fires homing sparks; it fades out of reach now and then (magic still hits)', [0.9, 1.2, 0.9],
  { tags: ['wisp', 'flying', 'magic', 'aurora', 'ghost'], tier: 1, props: { loot: LOOT('frost_aurora_shard') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.8); const core = ball(kit, 0.28, glowM(kit, C.aurora, 0.9)); core.position.y = 0.4; core.castShadow = false; r.inner.add(core);
    r.inner.add(eyesAt(F, 'button', 0, 0.48, 0.24, 0.7));
    const trails = kit.group(); trails.name = 'trails'; trails.position.y = 0.35; r.inner.add(trails);
    [C.aurora, C.auroraV, C.auroraP].forEach((c, i) => { const t = kit.box(0.08, 0.7, 0.02, glowM(kit, c, 0.9)); t.castShadow = false; t.geometry.translate(0, -0.35, 0); t.position.set((i - 1) * 0.14, 0, -0.1); trails.add(t); });
    return r.root; }, AuroraWisp);

// ============================================================ 7. Yodel Yeti (echo shockwave rings)
class YodelYeti extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 2, hp: 4, speed: 1.8, heavy: true, loot: 'frost_cocoa_mug', weak: FIRE_WEAK, stepHeight: 0.5 }); this.cd = 2; this.waves = []; this.armL = this.object3D.getObjectByName('armL'); this.armR = this.object3D.getObjectByName('armR'); this.st = 'walk'; this.stt = 0; }
  think(dt, ctx) {
    this.stt += dt; const d = this.toPlayer(_v); this.cd -= dt;
    if (this.st === 'yodel') { this.stopH(dt); if (this.stt > 0.6 && !this._done) { this._done = true; this.emitWave(ctx); } if (this.stt > 1.1) { this.st = 'walk'; this.stt = 0; this._done = false; } }
    else if (d < 12) { if (d > 2.5) this.chase(dt, this.speed * 1.4, 1, 3); else { this.stopH(dt); this.turnToPlayer(4, dt); if (this.cd < 1.2) this.strike(2.4, 0.2, 1, 2); } if (this.cd <= 0) { this.cd = 3.4; this.st = 'yodel'; this.stt = 0; this.sfx('roar', { pitch: 1.5 }); this.showAlert(); } }
    else this.patrol(dt);
    // expanding echo rings: hurt the player if grounded on the ring
    const p = this.plr();
    for (const w of this.waves) {
      if (!w.alive) continue; w.r += dt * 7; w.mesh.scale.set(w.r, 1, w.r); w.mesh.position.set(w.x, w.y + 0.1, w.z); w.mesh.material.opacity = Math.max(0, 0.8 - w.r / 12);
      if (p && !w.hit && p.grounded !== false && Math.abs(p.pos.y - w.y) < 0.8) { const dd = Math.hypot(p.pos.x - w.x, p.pos.z - w.z); if (Math.abs(dd - w.r) < 0.6) { w.hit = true; this.hurtPlayer(1, 1.4, _u.set(w.x, w.y, w.z)); } }
      if (w.r > 10) { w.alive = false; w.mesh.visible = false; }
    }
  }
  emitWave(ctx) {
    let w = this.waves.find((x) => !x.alive);
    if (!w) { const g = new THREE.RingGeometry(0.85, 1, 40); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: C.ice, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })); w = { mesh: this.addFx(m) }; this.waves.push(w); }
    w.alive = true; w.hit = false; w.r = 0.6; w.x = this.pos.x; w.y = this.pos.y; w.z = this.pos.z; w.mesh.visible = true;
    this.shake(0.2, 200); this.fx('ring', this.pos.clone(), { size: 3, color: C.ice }); this.fx('snowpuff', this.pos.clone(), { count: 10 });
  }
  animate() { const y = this.st === 'yodel'; if (this.armL) this.armL.rotation.x = y ? -2.6 : Math.sin(this.t * 3) * 0.3; if (this.armR) this.armR.rotation.x = y ? -2.6 : -Math.sin(this.t * 3) * 0.3; this.rig.spin.rotation.z = Math.sin(this.t * 3) * 0.04; }
  dispose() { for (const w of this.waves) { w.mesh.geometry?.dispose(); w.mesh.material?.dispose(); } super.dispose(); }
}
export const yodelYeti = enemy('frost_yodel_yeti', 'Yodel Yeti', 'Shaggy yeti whose booming yodel sends echo rings rolling across the ground: jump over them!', [1.6, 2.2, 1.4],
  { tags: ['yeti', 'beast', 'shockwave', 'big'], tier: 1, props: { patrol: PATROL, loot: LOOT('frost_cocoa_mug') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(2); const b = yetiBody(kit, 1); r.inner.add(b); r.inner.add(eyesAt(F, 'round', 0, 1.48, 0.33, 0.8));
    for (const [n, sx] of [['armL', -1], ['armR', 1]]) { const a = yetiArm(kit, 1); a.name = n; a.position.set(sx * 0.62, 1.05, 0); r.inner.add(a); }
    return r.root; }, YodelYeti);

// ============================================================ 8. Penguin Courier (belly slides, bounces off walls)
class PenguinCourier extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.9, hp: 1, speed: 2 }); this.st = 'waddle'; this.stt = 0; }
  think(dt) {
    this.stt += dt; const d = this.toPlayer(_v);
    if (this.st === 'waddle') { this.patrol(dt, 1.4); if (d < 9 && this.stt > 1) { this.st = 'slide'; this.stt = 0; this.turnToPlayer(20, 1); this.sfx('whoosh', { pitch: 1.6 }); } return; }
    this.walk(9); if (d < 1.1) this.hurtPlayer(1, 1.2);
    if (this._wall) { this._wall = false; this.yaw += Math.PI + (Math.random() - 0.5); this.poke(-0.4); this.sfx('bounce'); }
    if (this.stt > 3 || (this.body.grounded && this.ledgeAhead(0.8))) { this.st = 'waddle'; this.stt = 0; this.yaw += Math.PI; }
  }
  animate() { this.rig.spin.rotation.x = this.st === 'slide' ? Math.PI / 2 - 0.2 : 0; this.rig.spin.position.y = this.st === 'slide' ? 0.35 : 0; this.rig.spin.rotation.z = this.st === 'waddle' ? Math.sin(this.t * 10) * 0.15 : 0; }
}
export const penguinCourier = enemy('frost_penguin_courier', 'Penguin Courier', 'Hasty mail penguin: waddles, then belly-slides at you and ricochets off walls', [0.8, 1, 0.8],
  { tags: ['penguin', 'slider', 'bird'], props: { patrol: PATROL, loot: LOOT('frost_festival_ticket') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.9); const body = kit.blob(0.36, C.ink, undefined, 1, 1.25, 0.9); r.inner.add(body);
    const belly = kit.blob(0.28, C.snow, undefined, 0.95, 1.15, 0.6); belly.position.set(0, 0.04, 0.12); r.inner.add(belly);
    const beak = kit.cone(0.07, 0.18, C.carrot, 6); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.68, 0.32); r.inner.add(beak);
    r.inner.add(eyesAt(F, 'round', 0, 0.75, 0.25, 0.55));
    for (const sx of [-1, 1]) { const f = kit.blob(0.1, C.carrot, undefined, 1.2, 0.4, 1.4); f.position.set(sx * 0.15, 0, 0.1); r.inner.add(f); const w = kit.blob(0.1, C.ink, undefined, 0.4, 1.6, 0.8); w.position.set(sx * 0.36, 0.2, 0); w.rotation.z = sx * 0.3; r.inner.add(w); }
    const bag = kit.roundedBox(0.3, 0.24, 0.12, 0.04, C.wool); bag.position.set(0.25, 0.25, 0.18); bag.rotation.y = 0.4; r.inner.add(bag);
    const cap = kit.cyl(0.18, 0.2, 0.1, C.wool, 12); cap.position.y = 0.88; r.inner.add(cap);
    return r.root; }, PenguinCourier);

// ============================================================ 9. Snowman Sentry (turret; regrows its head; fire melts it)
class SnowmanSentry extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 2, hp: 3, heavy: true, weak: { fire: 3 }, resist: { ice: 0 }, freezable: false }); this.cd = 1.5; this.head = this.object3D.getObjectByName('head'); this.regrow = 0; }
  think(dt, ctx) {
    this.stopH(dt); const p = this.plr(); const d = this.toPlayer(_v); this.cd -= dt;
    if (this.regrow > 0) { this.regrow -= dt; if (this.head) this.head.scale.setScalar(Math.max(0.01, 1 - this.regrow / 3)); return; }
    if (d < 18) { this.turnToPlayer(3, dt); if (this.cd <= 0 && p) { this.cd = num(this.props.interval, 1.8); const from = _w.set(this.pos.x, this.pos.y + 1.6, this.pos.z); fire(this, ctx, 'frost_snowball_e', from.clone(), lobDir(from, _u.set(p.pos.x, p.pos.y + 0.6, p.pos.z), 15, 16).clone()); this.poke(0.3); this.sfx('swing'); } }
  }
  onDamaged(hit, dmg, ctx) { super.onDamaged(hit, dmg, ctx); if (hit.kind === 'stomp' || hit.kind === 'pound') { this.regrow = 3; this.fx('snowpuff', this.center().setY(this.pos.y + 1.7), { count: 12 }); } }
}
export const snowmanSentry = enemy('frost_snowman_sentry', 'Snowman Sentry', 'A grumpy snowman turret that lobs snowballs. Stomp its head off (it regrows!) and melt it with fire', [1.1, 2.2, 1.1],
  { tags: ['snowman', 'turret', 'thrower', 'stationary'], props: { interval: { type: 'number', label: 'Throw every (s)', default: 1.8, min: 0.8, max: 6, step: 0.2 }, loot: LOOT('frost_snowflake') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(2); r.inner.add(snowmanBody(kit, 1)); const e = eyesAt(F, 'angry', 0, 0.08, 0.22, 0.6);
    const h = r.inner.getObjectByName('head'); (h || r.inner).add(e);
    for (const sx of [-1, 1]) { const arm = kit.cyl(0.025, 0.03, 0.7, C.woodDark, 5); arm.position.set(sx * 0.35, 1.15, 0); arm.rotation.z = -sx * 1.0; r.inner.add(arm); }
    return r.root; }, SnowmanSentry);

// ============================================================ 10. Frostbite Fox (hides in snow, pounces)
class FrostbiteFox extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.8, hp: 2, speed: 3, chill: 0.25 }); this.st = 'hide'; this.stt = 0; this.bodyN = this.object3D.getObjectByName('fbody'); }
  think(dt) {
    this.stt += dt; const d = this.toPlayer(_v);
    if (this.st === 'hide') { this.stopH(dt); this.noContact = true; if (d < 4.5) { this.st = 'pounce'; this.stt = 0; this.noContact = false; this.turnToPlayer(30, 1); this.body.vel.set(_v.x * 8, 8, _v.z * 8); this.body.grounded = false; this.sfx('roar', { pitch: 2.2 }); this.fx('snowpuff', this.pos.clone(), { count: 12 }); } return; }
    if (this.st === 'pounce') { if (d < 1.2) this.strike(1.4, -1, 1, 1.4); if (this.body.grounded && this.stt > 0.3) { this.st = 'prowl'; this.stt = 0; } return; }
    if (this.st === 'prowl') { if (d < 10) this.chase(dt, this.speed * 1.6, 1, 6); else this.stopH(dt); if (d < 1.2) this.strike(1.4, 0.2); if (this.stt > 5) { this.st = 'burrow'; this.stt = 0; } return; }
    if (this.st === 'burrow') { this.stopH(dt); if (this.stt > 0.6) { this.st = 'hide'; this.stt = 0; this.fx('snowpuff', this.pos.clone(), { count: 10 }); } }
  }
  animate() { if (this.bodyN) { const k = this.st === 'hide' ? -0.55 : this.st === 'burrow' ? -0.55 * Math.min(1, this.stt / 0.6) : 0; this.bodyN.position.y = k; } }
}
export const frostbiteFox = enemy('frost_frostbite_fox', 'Frostbite Fox', 'White fox hiding under the snow (watch for twitching ears): it pounces and its bite steals lots of warmth', [0.8, 0.9, 1.3],
  { tags: ['fox', 'ambush', 'beast', 'stealth'], props: { loot: LOOT('frost_snowflake') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.8); const fb = kit.group(); fb.name = 'fbody'; r.inner.add(fb);
    const body = kit.blob(0.3, C.fur, undefined, 0.9, 0.85, 1.5); body.position.y = 0.2; fb.add(body);
    const head = kit.blob(0.22, C.fur, undefined, 1, 0.9, 1.1); head.position.set(0, 0.52, 0.4); fb.add(head);
    const snout = kit.cone(0.1, 0.22, C.fur, 6); snout.rotation.x = Math.PI / 2; snout.position.set(0, 0.6, 0.62); fb.add(snout); const nose = ball(kit, 0.03, C.ink); nose.position.set(0, 0.6, 0.74); fb.add(nose);
    for (const sx of [-1, 1]) { const ear = kit.cone(0.08, 0.22, C.fur, 4); ear.position.set(sx * 0.12, 0.85, 0.38); fb.add(ear); const inr = kit.cone(0.04, 0.12, C.auroraP, 4); inr.position.set(sx * 0.12, 0.87, 0.41); fb.add(inr); }
    fb.add(eyesAt(F, 'slit', 0, 0.66, 0.55, 0.5));
    const tail = kit.blob(0.16, C.fur, undefined, 1, 1, 2.4); tail.position.set(0, 0.3, -0.55); tail.rotation.x = 0.6; fb.add(tail);
    const mound = snowPile(kit, 0.55, 0.32); r.inner.add(mound);
    return r.root; }, FrostbiteFox);

// ============================================================ 11. Icicle Hedgehog (spiky: no stomp; curls and rolls)
class IcicleHog extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.7, hp: 2, speed: 1.6, stompable: false, weak: { fire: 2, blunt: 2 }, resist: { pierce: 0.5, ice: 0 }, freezable: false }); this.st = 'walk'; this.stt = 0; this.spikes = this.object3D.getObjectByName('spikes'); }
  think(dt) {
    this.stt += dt; const d = this.toPlayer(_v);
    if (this.st === 'walk') { this.patrol(dt); if (d < 6 && this.stt > 1.5) { this.st = 'curl'; this.stt = 0; this.showAlert(); } }
    else if (this.st === 'curl') { this.stopH(dt); this.turnToPlayer(8, dt); if (this.stt > 0.5) { this.st = 'roll'; this.stt = 0; } }
    else if (this.st === 'roll') { this.walk(7); if (this._wall || this.stt > 1.8) { this._wall = false; this.st = 'walk'; this.stt = 0; } }
  }
  onStomp(player, ctx) { this.hurtPlayer(1, 1.4); try { player.bounce?.(9); } catch (e) {} this.fx('ice', this.center(), { count: 6 }); }
  animate(dt) { const rolling = this.st !== 'walk'; this.rig.spin.rotation.x = rolling ? this.rig.spin.rotation.x + dt * (this.st === 'roll' ? 14 : 3) : 0; this.rig.spin.position.y = rolling ? 0.35 : 0; if (this.spikes) this.spikes.scale.setScalar(rolling ? 1.25 : 1); }
}
export const icicleHog = enemy('frost_icicle_hog', 'Icicle Hedgehog', 'Prickly hedgehog bristling with icicles: never stomp it! Bonk it with blunt weapons or melt it, and dodge its rolling charge', [0.9, 0.8, 1],
  { tags: ['hedgehog', 'spiky', 'roller', 'ice'], props: { patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.7); const body = kit.blob(0.36, 0x8a6a5a, undefined, 1, 0.8, 1.1); body.position.y = 0.0; r.inner.add(body);
    const face = kit.blob(0.16, 0xe8cfb0, undefined, 1, 0.9, 1.2); face.position.set(0, 0.15, 0.32); r.inner.add(face); r.inner.add(eyesAt(F, 'button', 0, 0.35, 0.38, 0.5));
    const spikes = kit.group(); spikes.name = 'spikes'; spikes.position.y = 0.3; r.inner.add(spikes);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, b = 0.3 + (i % 3) * 0.35; const s = kit.cone(0.06, 0.34, iceM(kit), 5); s.position.set(Math.sin(a) * 0.28 * Math.cos(b), Math.sin(b) * 0.25, Math.cos(a) * 0.28 * Math.cos(b) - 0.05); s.rotation.set(Math.cos(a) * (1.2 - b), 0, -Math.sin(a) * (1.2 - b)); spikes.add(s); }
    return r.root; }, IcicleHog);

// ============================================================ 12. Blizzard Sprite (cloud that blasts wind gusts + snow)
class BlizzardSprite extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8, hp: 2, gravity: 0, stompable: true, weak: FIRE_WEAK }); this.noPhysics = true; this.cd = 2; this.gust = 0; }
  think(dt, ctx) {
    const p = this.plr(); _w.set(this.home.x + Math.sin(this.t * 0.5) * 2, this.home.y + 2.5 + Math.sin(this.t * 1.3) * 0.3, this.home.z); this.moveTo(_w, dt, 2);
    if (p) this.turnToPlayer(3, dt);
    this.cd -= dt;
    if (this.cd <= 0 && p && p.pos.distanceTo(this.pos) < 12) { this.cd = 4; this.gust = 1.5; this.sfx('whoosh', { pitch: 0.6 }); this.showAlert(); }
    if (this.gust > 0) {
      this.gust -= dt; const f = fwd(this.yaw);
      if (p && p.pos.distanceTo(this.pos) < 12) { p.addExternalVelocity?.(_u.set(f.x * 9, 0, f.z * 9)); chill(ctx, dt * 0.05); }
      if (Math.random() < dt * 20) this.fx('wind', _u.copy(this.pos).addScaledVector(f, 1), { dir: [f.x * 10, 0, f.z * 10], count: 2 });
      if (Math.random() < dt * 10) this.fx('snowpuff', _u.copy(this.pos).addScaledVector(f, 2), { count: 2 });
    }
  }
  animate(dt) { const k = this.gust > 0 ? 1.25 : 1; this.rig.inner.scale.set(k, 1 / k, k); this.rig.spin.rotation.y += dt * 0.5; }
}
export const blizzardSprite = enemy('frost_blizzard_sprite', 'Blizzard Sprite', 'Puffy storm cloud with cheeks: puffs icy gusts that shove you off ledges and chill you', [1.4, 1, 1.2],
  { tags: ['cloud', 'flying', 'wind', 'weather'], props: { loot: LOOT() } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.8); const cl = kit.cloud(0.6, 0xdfe8f5); r.inner.add(cl); r.inner.add(eyesAt(F, 'angry', 0, 0.55, 0.42, 0.6));
    const mouth = kit.torus(0.08, 0.03, C.night); mouth.position.set(0, 0.25, 0.45); r.inner.add(mouth);
    for (let i = 0; i < 4; i++) { const f = iceCrystal(kit, 0.18, C.ice); f.position.set(-0.4 + i * 0.27, -0.25, 0); r.inner.add(f); }
    return r.root; }, BlizzardSprite);

// ============================================================ 13. Ice Statue Knight (dormant sculpture -> thaws into a knight)
class IceStatueKnight extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.8, hp: 3, speed: 2.2, resist: { ice: 0 }, weak: { fire: 2, blunt: 1.5 }, freezable: false }); this.st = 'statue'; this.stt = 0; this.arm = this.object3D.getObjectByName('arm'); this.stompable = false; this.cd = 0; this.wakeR = num(this.props.wake, 5); this.isStatue = true; }
  wake() { if (this.st !== 'statue') return; this.st = 'thaw'; this.stt = 0; this.sfx('break', { pitch: 0.8 }); this.fx('ice', this.center(), { count: 16 }); this.showAlert(); }
  think(dt) {
    this.stt += dt; const d = this.toPlayer(_v);
    if (this.st === 'statue') { this.stopH(dt); this.glow = 0; if (d < this.wakeR && this.props.wake !== 0) this.wake(); return; }
    if (this.st === 'thaw') { this.stopH(dt); this.poke(Math.sin(this.stt * 40) * 0.03); this.glow = 0.5; if (this.stt > 1) { this.st = 'fight'; this.stt = 0; this.stompable = true; this.glow = 0; } return; }
    this.cd -= dt;
    if (this.st === 'wind') { this.stopH(dt); this.turnToPlayer(5, dt); if (this.stt > 0.45) { this.st = 'slash'; this.stt = 0; this.walk(5); this.sfx('swing'); this.strike(2.3, 0.2, 1, 1.5); } return; }
    if (this.st === 'slash') { if (this.stt > 0.35) { this.st = 'fight'; this.cd = 1.1; } return; }
    if (d < 14) { if (d < 2 && this.cd <= 0) { this.st = 'wind'; this.stt = 0; } else this.chase(dt, this.speed * 1.5); } else this.stopH(dt);
  }
  onHit(hit, ctx) { if (this.st === 'statue') { if (hit?.kind === 'fire' || hit?.element === 'fire' || hit?.element === 'sun') this.wake(); else { this.sfx('clang', { pitch: 1.6 }); this.fx('ice', this.center(), { count: 4 }); } return false; } return super.onHit(hit, ctx); }
  animate() { if (this.arm) this.arm.rotation.x = this.st === 'wind' ? -2.4 : this.st === 'slash' ? 0.8 : this.st === 'statue' ? -1.2 : -0.4; }
}
export const iceStatueKnight = enemy('frost_ice_statue_knight', 'Ice Statue Knight', 'A glittering ice sculpture in the festival gallery... that thaws into a sword-swinging knight when you get close or warm it', [1, 2, 1],
  { tags: ['statue', 'knight', 'ice', 'gallery', 'sword'], tier: 1, props: { wake: { type: 'number', label: 'Wake range (m, 0 = heat only)', default: 5, min: 0, max: 20, step: 1 }, loot: LOOT('frost_snowflake') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.8); const m = iceM(kit, C.ice, 0.85), m2 = iceM(kit, C.iceDeep, 0.9);
    const base = kit.cyl(0.5, 0.55, 0.2, m2, 10); r.inner.add(base);
    for (const sx of [-1, 1]) { const l = kit.cyl(0.12, 0.14, 0.6, m, 6); l.position.set(sx * 0.16, 0.2, 0); r.inner.add(l); }
    const torso = kit.roundedBox(0.6, 0.65, 0.4, 0.12, m); torso.position.y = 0.75; r.inner.add(torso);
    const helm = kit.roundedBox(0.4, 0.42, 0.4, 0.14, m2); helm.position.y = 1.4; r.inner.add(helm);
    const plume = kit.cone(0.08, 0.35, glowM(kit, C.aurora, 0.6), 6); plume.position.y = 1.8; r.inner.add(plume);
    const visor = kit.box(0.3, 0.06, 0.05, glowM(kit, C.ice, 0.8)); visor.position.set(0, 1.6, 0.2); r.inner.add(visor);
    const shield = kit.roundedBox(0.08, 0.6, 0.45, 0.04, m2); shield.position.set(-0.4, 0.7, 0.05); r.inner.add(shield);
    const arm = kit.group(); arm.name = 'arm'; arm.position.set(0.4, 1.2, 0); r.inner.add(arm); const blade = kit.box(0.08, 0.9, 0.03, glowM(kit, C.ice, 0.4)); blade.rotation.x = Math.PI; blade.position.set(0, -0.1, 0.2); arm.add(blade); const g = kit.box(0.26, 0.05, 0.08, m2); g.position.set(0, -0.15, 0.2); arm.add(g);
    return r.root; }, IceStatueKnight);

// ============================================================ 14. Crag Marmot (burrow pop-up, pinecone toss, whistles alarm)
class CragMarmot extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.8, hp: 1, gravity: 40 }); this.st = 'down'; this.stt = Math.random() * 2; this.bodyN = this.object3D.getObjectByName('mbody'); this.cd = 0; }
  think(dt, ctx) {
    this.stt += dt; this.stopH(dt); const d = this.toPlayer(_v);
    if (this.st === 'down') { this.noContact = true; if (d < 12 && this.stt > 1.6) { this.st = 'up'; this.stt = 0; this.noContact = false; this.sfx('whistle', { pitch: 2.4 }); this.turnToPlayer(30, 1); for (const e of this.nearbyActors(10)) if (e.isEnemy && typeof e.showAlert === 'function') e.showAlert(); } return; }
    this.turnToPlayer(6, dt);
    if (this.stt > 0.5 && !this._threw) { this._threw = true; const p = this.plr(); if (p) { const from = _w.set(this.pos.x, this.pos.y + 0.8, this.pos.z); fire(this, ctx, 'frost_pinecone_e', from.clone(), lobDir(from, _u.set(p.pos.x, p.pos.y + 0.5, p.pos.z), 13, 14).clone()); } }
    if (this.stt > 1.6) { this.st = 'down'; this.stt = 0; this._threw = false; }
  }
  animate() { if (this.bodyN) { const up = this.st === 'up' ? Math.min(1, this.stt * 6) : 0; this.bodyN.position.y = -0.7 + up * 0.7; } }
}
export const cragMarmot = enemy('frost_crag_marmot', 'Crag Marmot', 'Pops out of its burrow, whistles to warn its friends, tosses a pinecone and ducks back down: time your bonk!', [0.9, 0.9, 0.9],
  { tags: ['marmot', 'popup', 'thrower', 'burrow'], props: { loot: LOOT('frost_snowflake') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.8); const hole = kit.cyl(0.42, 0.45, 0.12, C.rockDark, 12); r.inner.add(hole); const rim = kit.torus(0.38, 0.08, C.snow); rim.rotation.x = Math.PI / 2; rim.position.y = 0.04; r.inner.add(rim);
    const mb = kit.group(); mb.name = 'mbody'; r.inner.add(mb);
    const body = kit.blob(0.3, 0xa87a4a, undefined, 1, 1.3, 0.9); mb.add(body); const belly = kit.blob(0.2, 0xe8cfa0, undefined, 1, 1.2, 0.5); belly.position.set(0, 0.08, 0.17); mb.add(belly);
    mb.add(eyesAt(F, 'round', 0, 0.6, 0.24, 0.5)); const teeth = kit.box(0.08, 0.06, 0.02, C.snow); teeth.position.set(0, 0.45, 0.28); mb.add(teeth);
    for (const sx of [-1, 1]) { const ear = ball(kit, 0.06, 0x8a5a3a); ear.position.set(sx * 0.17, 0.72, 0); mb.add(ear); }
    return r.root; }, CragMarmot);

export const ENEMIES = [snowballImp, icicleBat, skiBandit, frostRam, avalancheRoller, auroraWisp, yodelYeti, penguinCourier, snowmanSentry, frostbiteFox, icicleHog, blizzardSprite, iceStatueKnight, cragMarmot];
