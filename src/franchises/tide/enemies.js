// tide enemies (21 regulars). Bosses live in bosses.js.
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js'; // seeded per-enemy stream (determinism)
import { Foe, lobDir, enemy, SPEED, PATROL, LOOT, fwd, yawOf, num } from './foe.js';
import { spawnPart, liveSet } from '../../parts/mech_util.js';
import { MASK } from '../../core/constants.js';
import { T, C, sailorBody, tricorn, bandana, cutlassMesh, cannonBarrel, keg, anchor, coralBranch, kelpStrand, barrel, chestMesh, ball, cylC, coneC, torusC } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };

// ============================================================ 1. Deckhand Crab
class DeckhandCrab extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.7, hp: 1, speed: 2.2, loot: null }); this.claws = this.object3D.getObjectByName('claws'); this.rush = 0; }
  think(dt) {
    const d = this.toPlayer(_v);
    if (this.rush > 0) { this.rush -= dt; this.chase(dt, 5.5, 1, 8); if (this.rush <= 0) this.pause = 0.8; }
    else if (this.pause > 0) { this.pause -= dt; this.stopH(dt); }
    else if (d < 5 && Math.abs(this.playerDY()) < 1.5) { this.rush = 1.4; this.showAlert(); this.poke(0.5); }
    else this.patrol(dt);
  }
  animate() { if (this.claws) this.claws.children.forEach((c, i) => { c.rotation.z = (i ? -1 : 1) * (0.3 + Math.abs(Math.sin(this.t * (this.rush > 0 ? 18 : 5))) * 0.4); }); this.rig.spin.rotation.z = Math.sin(this.t * 14) * 0.06; }
}
export const deckhandCrab = enemy('tide_deckhand_crab', 'Deckhand Crab', 'Scuttles sideways on patrol, then rushes you with snapping claws (stomp it)', [1.2, 0.8, 1],
  { tags: ['crab', 'walker', 'beach'], props: { patrol: PATROL, speed: SPEED(2.2), loot: LOOT() } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.7); const body = kit.group(); body.rotation.y = Math.PI / 2; r.inner.add(body);
    const shell = kit.blob(0.48, C.crab, undefined, 1.2, 0.55, 0.9); shell.position.y = 0.15; body.add(shell); body.add(eyesAt(F, 'round', 0, 0.72, 0.25, 0.9));
    for (const sx of [-1, 1]) { const st = kit.cyl(0.03, 0.03, 0.25, C.crab, 5); st.position.set(sx * 0.15, 0.5, 0.25); body.add(st); for (let i = 0; i < 3; i++) { const l = kit.cyl(0.04, 0.03, 0.4, 0xd9502f, 5); l.position.set(sx * 0.5, 0.05, -0.2 + i * 0.2); l.rotation.z = sx * 0.8; body.add(l); } }
    const claws = kit.group(); claws.name = 'claws'; claws.position.set(0, 0.35, 0.45); body.add(claws);
    for (const sx of [-1, 1]) { const c = kit.group(); c.position.x = sx * 0.45; const p1 = kit.blob(0.16, C.crab, undefined, 1, 0.7, 1.4); c.add(p1); const p2 = kit.blob(0.1, 0xff8a6a, undefined, 1, 0.5, 1.4); p2.position.set(0, 0.1, 0.06); c.add(p2); claws.add(c); }
    return r.root; }, DeckhandCrab);

// ============================================================ 2. Cutlass Swab
class CutlassSwab extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.3, hp: 2, speed: 2, loot: 'tide_doubloon' }); this.arm = this.object3D.getObjectByName('arm'); this.cd = 0; this.st = 'walk'; this.stt = 0; }
  think(dt) {
    this.cd -= dt; this.stt += dt; const d = this.toPlayer(_v);
    if (this.st === 'wind') { this.stopH(dt); this.turnToPlayer(6, dt); if (this.stt > 0.4) { this.st = 'slash'; this.stt = 0; this.walk(4); this.sfx('swing'); this.strike(2.1, 0.2); } return; }
    if (this.st === 'slash') { if (this.stt > 0.3) { this.st = 'walk'; this.cd = 1; } return; }
    const sees = d < (this.alerted ? 16 : 9) && Math.abs(this.playerDY()) < 2.5;
    if (sees) { if (!this._saw) { this._saw = true; this.showAlert(); } if (d < 1.9 && this.cd <= 0) { this.st = 'wind'; this.stt = 0; this.glow = 0.5; } else this.chase(dt, this.speed * 2); }
    else { this._saw = false; this.patrol(dt); }
  }
  animate(dt) { this.glow = this.st === 'wind' ? 0.6 : 0; if (this.arm) this.arm.rotation.x = this.st === 'wind' ? -2.2 : this.st === 'slash' ? 0.9 : -0.3 + Math.sin(this.t * 6) * 0.1; this.rig.spin.rotation.z = Math.sin(this.t * 9) * 0.05 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); }
}
export const cutlassSwab = enemy('tide_cutlass_swab', 'Cutlass Swab', 'Striped-shirt deckhand: patrols, spots you, winds up a cutlass slash', [1, 1.6, 1],
  { tags: ['pirate', 'sword', 'walker', 'melee'], props: { patrol: PATROL, speed: SPEED(2), loot: LOOT('tide_doubloon') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.3); const b = sailorBody(kit, 1, C.stripe); r.inner.add(b); const hat = bandana(kit, 0.95, C.sash); hat.position.y = 1.0; r.inner.add(hat); r.inner.add(eyesAt(F, 'angry', 0, 0.98, 0.22, 0.8));
    const arm = kit.group(); arm.name = 'arm'; arm.position.set(0.38, 0.62, 0); r.inner.add(arm); const sl = kit.cyl(0.07, 0.07, 0.3, C.foam, 6); sl.rotation.x = Math.PI; sl.position.y = 0; arm.add(sl); const sw = cutlassMesh(kit, 0.6); sw.rotation.x = Math.PI / 2; sw.position.set(0, -0.28, 0.05); arm.add(sw);
    return r.root; }, CutlassSwab);

// ============================================================ 3. Powder Monkey (throws lit kegs you can throw back)
class PowderMonkey extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1, hp: 1, loot: 'tide_powder_pouch' }); this.cd = 2; this.held = this.object3D.getObjectByName('held'); }
  think(dt, ctx) {
    this.cd -= dt; const d = this.toPlayer(_v); this.turnToPlayer(5, dt);
    if (d < 3.2) { this.chase(dt, 3.5, -1); return; } this.stopH(dt);
    if (this.held) this.held.visible = this.cd < 1;
    if (d < 16 && this.cd <= 0 && this.body.grounded) {
      this.cd = num(this.props.interval, 3.5); const p = this.plr();
      const from = _w.set(this.pos.x, this.pos.y + 1.3, this.pos.z); const e = spawnPart(ctx, 'tide_powder_keg', from, this.yaw, { lit: true, fuse: 2.4 });
      if (e?.body && p) { const T_ = Math.max(0.6, d / 9); e.body.vel.set((p.pos.x - from.x) / T_, Math.min(16, 15 * T_ + (p.pos.y - from.y) / T_), (p.pos.z - from.z) / T_); e.body.grounded = false; }
      this.sfx('whoosh'); this.poke(0.6); this.body.vel.y = 6;
    }
  }
}
export const powderMonkey = enemy('tide_powder_monkey', 'Powder Monkey', 'Lobs lit powder kegs at you: grab one and throw it back before it pops!', [0.9, 1.2, 0.9],
  { tags: ['bomb', 'thrower', 'pirate', 'kid'], props: { interval: { type: 'number', label: 'Throw every (s)', default: 3.5, min: 1.5, max: 10, step: 0.5 }, loot: LOOT('tide_powder_pouch') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1); const b = sailorBody(kit, 0.75, C.sash, 0xf0deb0); r.inner.add(b); const cap = bandana(kit, 0.75, C.stripe); cap.position.y = 0.76; r.inner.add(cap); r.inner.add(eyesAt(F, 'round', 0, 0.74, 0.17, 0.7));
    const held = keg(kit, 0.2, true); held.name = 'held'; held.position.set(0, 0.95, 0.1); r.inner.add(held); return r.root; }, PowderMonkey);

// ============================================================ 4. Gull Bandit (steals carried items)
class GullBandit extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.6, hp: 1, gravity: 0 }); this.noPhysics = true; this.a = rand() * 6; this.st = 'circle'; this.stt = 0; this.loot = null; this.wings = this.object3D.getObjectByName('wings'); this.stolen = null; this.flightHeight = num(this.props.height, 4); }
  think(dt, ctx) {
    this.stt += dt; const p = this.plr(); const R = 4;
    if (this.st === 'circle') { this.a += dt * 0.9; _w.set(this.home.x + Math.cos(this.a) * R, (this.home.y + this.flightHeight) + Math.sin(this.t * 1.3) * 0.3, this.home.z + Math.sin(this.a) * R); this.moveTo(_w, dt, 6);
      if (p && this.stt > 2 && p.pos.distanceTo(this.pos) < 11) { this.st = 'swoop'; this.stt = 0; this.showAlert(); this.sfx('whistle', { pitch: 1.6 }); this.tgt = p.pos.clone().setY(p.pos.y + 0.8); } }
    else if (this.st === 'swoop') { this.moveTo(this.tgt, dt, 11); if (p && p.pos.distanceTo(this.pos) < 1.1) this.grab(ctx, p); if (this.pos.distanceTo(this.tgt) < 0.4 || this.stt > 1.6) { this.st = this.stolen ? 'flee' : 'rise'; this.stt = 0; } }
    else if (this.st === 'rise') { _w.set(this.pos.x, (this.home.y + this.flightHeight), this.pos.z); this.moveTo(_w, dt, 6); if (this.stt > 1.2) { this.st = 'circle'; this.stt = 0; } }
    else if (this.st === 'flee') { _w.set(this.home.x, (this.home.y + this.flightHeight) + 3, this.home.z); this.moveTo(_w, dt, 5); if (this.stt > 4) this.drop(); }
    if (this.stolen) { const s = this.stolen; if (!s.alive) this.stolen = null; else { s.pos.set(this.pos.x, this.pos.y - 0.9, this.pos.z); s.body?.vel?.set(0, 0, 0); } }
  }
  grab(ctx, p) { const carry = p.loadout?.carry; const item = carry?.item; if (item && !this.stolen) { try { carry.drop?.(); } catch (e) {} this.stolen = item; item.carriedBy = this; this.sfx('whistle', { pitch: 2 }); try { ctx.game?.toast?.('A gull snatched your loot! Bop it!'); } catch (e) {} this.st = 'flee'; this.stt = 0; } else if (this.stt > 0.1 && !this._hit) { this._hit = true; this.hurtPlayer(1, 0.8); } }
  drop() { if (this.stolen) { this.stolen.carriedBy = null; this.stolen = null; } this.st = 'circle'; this.stt = 0; this._hit = false; }
  moveTo(t, dt, sp) { _u.copy(t).sub(this.pos); const d = _u.length(); if (d > 0.01) { const s = Math.min(d, sp * dt); this.pos.addScaledVector(_u, s / d); this.turnToward(yawOf(_u.x, _u.z), 6, dt); } }
  onDeath() { this.drop(); }
  animate() { if (this.wings) this.wings.children.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * (this.st === 'swoop' ? 6 : 12)) * 0.6; }); }
}
export const gullBandit = enemy('tide_gull_bandit', 'Gull Bandit', 'Circling gull in a tiny eye mask: swoops at you and STEALS whatever you carry', [1.6, 0.8, 1],
  { tags: ['bird', 'flyer', 'thief'], props: { height: { type: 'number', label: 'Circle height', default: 4, min: 1, max: 12, step: 0.5 } } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.6); const body = kit.blob(0.3, 0xf4f8ff, undefined, 0.9, 0.8, 1.5); body.position.y = 0.05; r.inner.add(body); const head = ball(kit, 0.2, 0xf4f8ff); head.position.set(0, 0.5, 0.38); r.inner.add(head);
    const mask = kit.box(0.42, 0.1, 0.1, C.ink); mask.position.set(0, 0.55, 0.5); r.inner.add(mask); r.inner.add(eyesAt(F, 'angry', 0, 0.55, 0.55, 0.5)); const beak = coneC(kit, 0.07, 0.25, 0xffc94a, 6); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.45, 0.62); r.inner.add(beak);
    const wings = kit.group(); wings.name = 'wings'; wings.position.y = 0.4; r.inner.add(wings); for (const sx of [-1, 1]) { const w = kit.group(); const wm = kit.box(0.75, 0.05, 0.3, 0xdfe7ee); wm.position.x = sx * 0.38; w.add(wm); const tip = kit.box(0.2, 0.05, 0.25, 0x3b4450); tip.position.x = sx * 0.8; w.add(tip); wings.add(w); }
    const tail = kit.box(0.2, 0.04, 0.25, 0x3b4450); tail.position.set(0, 0.25, -0.45); r.inner.add(tail); return r.root; }, GullBandit);

// ============================================================ 5. Urchin (spiky; fires spines)
class Urchin extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.9, hp: 1, stompable: false, speed: 1 }); this.cd = 2 + rand(); this.swims = true; }
  think(dt, ctx) {
    const d = this.toPlayer(_v); if (d < 7) this.chase(dt, this.speed, 1, 2); else this.stopH(dt);
    this.cd -= dt; if (this.cd < 0.6) this.glow = 0.7; else this.glow = 0;
    if (this.cd <= 0 && d < 8) { this.cd = num(this.props.interval, 4); const c = this.center(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.combat?.fire('tide_spine', { from: c, dir: _w.set(Math.sin(a), 0, Math.cos(a)), owner: this }); } this.sfx('shoot', { pitch: 1.5 }); this.poke(0.8); }
  }
  animate(dt) { this.rig.spin.rotation.y += dt * (0.5 + Math.hypot(this.body.vel.x, this.body.vel.z)); }
}
export const urchin = enemy('tide_urchin', 'Urchin', 'Spiky sea ball: do NOT stomp. Rolls slowly and bristles out a ring of spines', [1, 1, 1],
  { tags: ['spiky', 'spikes', 'shooter', 'undersea'], props: { interval: { type: 'number', label: 'Spine burst (s)', default: 4, min: 1.5, max: 10, step: 0.5 } } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.9); const b = kit.sphere(0.38, 0x5a2a7a); b.position.y = 0.07; r.inner.add(b);
    for (let i = 0; i < 26; i++) { const phi = Math.acos(1 - (2 * (i + 0.5)) / 26), th = i * 2.4; const sp = coneC(kit, 0.06, 0.4, i % 3 ? 0x6a3a8a : 0xff7f6e, 5); const n = _w.set(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)); sp.position.set(n.x * 0.52, 0.45 + n.y * 0.52, n.z * 0.52); sp.quaternion.setFromUnitVectors(_u.set(0, 1, 0), n); r.inner.add(sp); }
    r.inner.add(eyesAt(F, 'angry', 0, 0.5, 0.33, 0.7)); return r.root; }, Urchin);

// ============================================================ 6. Jelly Lantern (shock aura)
class JellyLantern extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.0, hp: 1, gravity: 0, contactDamage: 0, resist: { shock: 0 } }); this.noPhysics = true; this.swims = true; this.cyc = rand() * 2; this.aura = this.object3D.getObjectByName('aura'); this.tent = this.object3D.getObjectByName('tent'); }
  think(dt, ctx) {
    this.cyc += dt; const per = 3.4; const ph = this.cyc % per; this.pulsing = ph > per - 0.45; const charging = ph > per - 1.25 && !this.pulsing;
    const d = this.toPlayer(_v); if (d < 9 && d > 1.2) this.pos.addScaledVector(_v, 1.0 * dt);
    this.pos.y += ((this.home.y + 0.6 + Math.sin(this.t * 1.6) * 0.4) - this.pos.y) * Math.min(1, dt * 2);
    this.glow = charging ? 0.4 + Math.sin(this.t * 30) * 0.3 : this.pulsing ? 1 : 0; this.glowColor.setHex(0x7ff5e8);
    if (this.pulsing) { if (!this._p) { this._p = true; this.fx('shock', this.center(), { count: 14, size: 1.5, color: 0x7ff5e8 }); this.sfx('zap'); } const p = this.plr(); if (p && p.pos.distanceTo(this.center()) < 2.6) this.hurtPlayer(1, 1); } else this._p = false;
    if (this.aura) { this.aura.visible = this.pulsing || charging; this.aura.scale.setScalar(this.pulsing ? 2.6 : 1 + (ph - (per - 1.25)) * 0.6); }
  }
  onStomp(player, ctx) { if (this.pulsing) { this.hurtPlayer(1, 1); return; } super.onStomp(player, ctx); }
  animate() { if (this.tent) this.tent.children.forEach((t, i) => { t.rotation.x = Math.sin(this.t * 3 + i) * 0.25; }); }
}
export const jellyLantern = enemy('tide_jelly_lantern', 'Jelly Lantern', 'Glowing jellyfish: flickers, then pulses a shock ring. Stomp between pulses', [1, 1.6, 1],
  { tags: ['jellyfish', 'shock', 'floater', 'undersea', 'light'] },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.0); const bell = kit.blob(0.48, C.jelly, { transparent: true, opacity: 0.85, emissive: 0x5a1a40 }, 1, 0.8, 1); bell.position.y = 0.4; r.inner.add(bell);
    const core = ball(kit, 0.2, 0xfff0a0, { emissive: 0xffc94a }); core.position.y = 0.72; r.inner.add(core); r.inner.add(eyesAt(F, 'round', 0, 0.68, 0.38, 0.7));
    const tent = kit.group(); tent.name = 'tent'; tent.position.y = 0.42; r.inner.add(tent); for (let i = 0; i < 6; i++) { const t = kit.group(); t.position.set(Math.cos(i) * 0.28, 0, Math.sin(i) * 0.28); const s = kit.cyl(0.03, 0.05, 0.7, C.jelly, 5); s.rotation.x = Math.PI; t.add(s); tent.add(t); }
    const aura = kit.torus(0.6, 0.05, 0x7ff5e8, { emissive: 0x7ff5e8 }); aura.geometry.translate(0, -0.65, 0); aura.rotation.x = Math.PI / 2; aura.position.y = 0.55; aura.name = 'aura'; aura.visible = false; aura.castShadow = false; r.inner.add(aura); return r.root; }, JellyLantern);

// ============================================================ 7. Eel Dart (burrow ambusher)
class EelDart extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, hp: 1, gravity: 0 }); this.noPhysics = true; this.swims = true; this.st = 'hide'; this.stt = 0; this.dashLen = num(this.props.reach, 8); }
  immune() { return this.st === 'hide'; }
  think(dt) {
    this.stt += dt; const p = this.plr(); const f = fwd(this.homeYaw, _w);
    if (this.st === 'hide') { this.pos.y = this.home.y - 0.45; if (p) { const dx = p.pos.x - this.home.x, dz = p.pos.z - this.home.z; const along = dx * f.x + dz * f.z, lat = Math.abs(dx * f.z - dz * f.x); if (along > 0 && along < this.dashLen + 1 && lat < 1.4 && Math.abs(p.pos.y - this.home.y) < 2) { this.st = 'peek'; this.stt = 0; this.showAlert(); } } }
    else if (this.st === 'peek') { this.pos.y = this.home.y - 0.45 + Math.min(1, this.stt * 3) * 0.75; this.glow = 0.5; if (this.stt > 0.5) { this.st = 'dash'; this.stt = 0; this.glow = 0; this.sfx('whoosh'); } }
    else if (this.st === 'dash') { this.pos.addScaledVector(f, 14 * dt); if (this.pos.distanceTo(this.home) > this.dashLen) { this.st = 'back'; this.stt = 0; } }
    else if (this.st === 'back') { _u.copy(this.home).setY(this.home.y + 0.3).sub(this.pos); const d = _u.length(); if (d < 0.2) { this.st = 'hide'; this.stt = 0; } else this.pos.addScaledVector(_u, Math.min(d, 4 * dt) / d); }
    this.yaw = this.homeYaw;
  }
  onTouch(player) { if (this.st !== 'hide') this.hurtPlayer(1, 1); }
  onStomp(player, ctx) { if (this.st === 'hide') return; super.onStomp(player, ctx); }
  animate() { this.rig.spin.rotation.y = Math.sin(this.t * (this.st === 'dash' ? 20 : 4)) * 0.15; }
}
export const eelDart = enemy('tide_eel_dart', 'Eel Dart', 'Hides in a burrow; when you cross its line it peeks, then darts out like an arrow', [0.8, 0.8, 2],
  { tags: ['eel', 'ambush', 'dash', 'undersea'], props: { reach: { type: 'number', label: 'Dash reach (m)', default: 8, min: 3, max: 16, step: 1 } } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.6); for (let i = 0; i < 6; i++) { const s = ball(kit, 0.28 - i * 0.03, i % 2 ? C.eel : 0x8fd66a); s.position.set(0, 0.3, 0.3 - i * 0.32); s.scale.set(0.9, 0.9, 1.3); r.inner.add(s); }
    const jaw = coneC(kit, 0.22, 0.4, 0x6fbf5a, 8); jaw.rotation.x = Math.PI / 2; jaw.position.set(0, 0.25, 0.6); r.inner.add(jaw); r.inner.add(eyesAt(F, 'slit', 0, 0.5, 0.45, 0.7)); const fin = kit.box(0.04, 0.25, 1.4, 0xffc94a); fin.position.set(0, 0.5, -0.5); r.inner.add(fin);
    const hole = kit.torus(0.42, 0.14, C.rockDark); hole.geometry.translate(0, -0.56, 0); hole.rotation.x = Math.PI / 2; hole.position.y = 0.45; r.inner.add(hole); return r.root; }, EelDart);

// ============================================================ 8. Barnacle Turret (lobs cannonballs)
class BarnacleTurret extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.2, hp: 3, heavy: true, resist: { pierce: 0.5 }, loot: 'tide_doubloon' }); this.cd = 1.5; this.gun = this.object3D.getObjectByName('gun'); }
  think(dt, ctx) { this.stopH(dt); const d = this.toPlayer(_v); if (d > 22) return; this.turnToPlayer(3, dt); this.cd -= dt; this.glow = this.cd < 0.5 ? 0.6 : 0;
    if (this.cd <= 0) { this.cd = num(this.props.interval, 2.6); const p = this.plr(); const from = this.center().setY(this.pos.y + 1.2); const dir = lobDir(from, _w.set(p.pos.x, p.pos.y + 0.5, p.pos.z), 17, 14 * (ctx.gravityScale ?? 1), new THREE.Vector3()); ctx.combat?.fire('tide_cannonball', { from: from.addScaledVector(dir, 0.6), dir, owner: this }); this.sfx('cannon'); this.fx('smoke', from, { count: 6 }); this.poke(-0.5); } }
  animate() { if (this.gun) this.gun.rotation.x = -0.5 + (this.cd < 0.5 ? Math.sin(this.t * 40) * 0.05 : 0); }
}
export const barnacleTurret = enemy('tide_barnacle_turret', 'Barnacle Turret', 'Crusty rock-turret that lobs cannonballs in an arc', [1.4, 1.4, 1.4],
  { tags: ['turret', 'cannon', 'shooter', 'stationary'], props: { interval: { type: 'number', label: 'Fire every (s)', default: 2.6, min: 1, max: 8, step: 0.2 }, loot: LOOT('tide_doubloon') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.2); const rock = kit.blob(0.7, C.rock, undefined, 1, 0.6, 1); r.inner.add(rock); for (let i = 0; i < 7; i++) { const b = kit.cone(0.15, 0.22, 0xe8e0d0, 7); b.position.set(Math.cos(i * 0.9) * 0.55, 0.3 + (i % 3) * 0.15, Math.sin(i * 0.9) * 0.55); r.inner.add(b); }
    const gun = kit.group(); gun.name = 'gun'; gun.position.set(0, 0.85, 0); r.inner.add(gun); const br = cannonBarrel(kit, 0.8, 0.2); gun.add(br); r.inner.add(eyesAt(F, 'angry', 0, 0.62, 0.58, 0.8)); return r.root; }, BarnacleTurret);

// ============================================================ 9. Ghost Sailor (hittable only while attacking)
class GhostSailor extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.4, hp: 2, gravity: 0, contactDamage: 0 }); this.noPhysics = true; this.swims = true; this.st = 'drift'; this.stt = 0; this.alpha = 0.4; this.setOpacity(0.4); this.arm = this.object3D.getObjectByName('arm'); }
  get solid() { return this.st === 'wind' || this.st === 'slash' || this.st === 'recover'; }
  immune() { return !this.solid; }
  think(dt) {
    this.stt += dt; const d = this.toPlayer(_v); const p = this.plr();
    this.pos.y += ((this.home.y + 0.3 + Math.sin(this.t * 2) * 0.2 + (p && d < 12 ? Math.max(-1, Math.min(3, p.pos.y - this.home.y)) : 0)) - this.pos.y) * Math.min(1, dt * 1.5);
    if (this.st === 'drift') { if (d < 12 && d > 1.6) { this.pos.addScaledVector(_v, num(this.props.speed, 2.2) * dt); this.turnToPlayer(4, dt); } else if (d >= 12) { _u.copy(this.home).sub(this.pos).setY(0); const l = _u.length(); if (l > 0.3) this.pos.addScaledVector(_u, Math.min(l, 1.5 * dt) / l); }
      if (d < 2.2) { this.st = 'wind'; this.stt = 0; this.sfx('whoosh', { pitch: 0.6 }); } }
    else if (this.st === 'wind') { this.turnToPlayer(5, dt); if (this.stt > 0.55) { this.st = 'slash'; this.stt = 0; this.sfx('slash'); this.strike(2.4, 0); } }
    else if (this.st === 'slash') { if (this.stt > 0.25) { this.st = 'recover'; this.stt = 0; } }
    else if (this.st === 'recover') { if (this.stt > 0.9) { this.st = 'drift'; this.stt = 0; } }
    const ta = this.solid ? 1 : 0.35; if (Math.abs(ta - this.alpha) > 0.01) { this.alpha += (ta - this.alpha) * Math.min(1, dt * 8); this.setOpacity(this.alpha); }
  }
  onPlayerContact(player, c, ctx) { if (!this.solid) return; super.onPlayerContact(player, c, ctx); }
  animate() { if (this.arm) this.arm.rotation.x = this.st === 'wind' ? -2.3 : this.st === 'slash' ? 1 : -0.2; this.rig.spin.rotation.z = Math.sin(this.t * 1.5) * 0.08; }
}
export const ghostSailor = enemy('tide_ghost_sailor', 'Ghost Sailor', 'See-through spectral deckhand: blows pass right through it, except while it swings', [1, 1.6, 1],
  { tags: ['ghost', 'spirit', 'floater', 'sword'], tier: 1, props: { speed: SPEED(2.2) } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.4); const tail = kit.cone(0.35, 0.6, C.ghost, 10); tail.rotation.x = Math.PI; tail.position.y = 0.6; r.inner.add(tail); const body = kit.blob(0.36, C.ghost, { emissive: 0x2a7a6a }, 1, 1.1, 0.9); body.position.y = 0.45; r.inner.add(body);
    const head = kit.sphere(0.26, C.ghost, { emissive: 0x2a7a6a }); head.position.y = 1.1; r.inner.add(head); const hat = tricorn(kit, 0.9, 0x3a5a6a); hat.position.y = 1.5; r.inner.add(hat); r.inner.add(eyesAt(F, 'glow', 0, 1.32, 0.22, 0.75));
    const arm = kit.group(); arm.name = 'arm'; arm.position.set(0.36, 0.85, 0); r.inner.add(arm); const sw = cutlassMesh(kit, 0.6); sw.rotation.x = Math.PI / 2; sw.position.set(0, -0.15, 0.05); arm.add(sw); return r.root; }, GhostSailor);

// ============================================================ 10. Hammerhead (circling swimmer)
class Hammerhead extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.8, hp: 2, gravity: 0, loot: 'tide_pearl' }); this.noPhysics = true; this.swims = true; this.a = 0; this.st = 'circle'; this.stt = 0; this.tail = this.object3D.getObjectByName('tail'); }
  think(dt, ctx) {
    this.stt += dt; const R = num(this.props.patrol, 4); const p = this.plr();
    if (this.st === 'circle') { this.a += (dt * num(this.props.speed, 3)) / R; _w.set(this.home.x + Math.cos(this.a) * R, this.home.y + 0.4, this.home.z + Math.sin(this.a) * R); _u.copy(_w).sub(this.pos); const l = _u.length(); if (l > 0.01) { this.pos.addScaledVector(_u, Math.min(l, 6 * dt) / l); this.turnToward(yawOf(_u.x, _u.z), 6, dt); }
      if (p && this.stt > 1.5 && p.pos.distanceTo(this.pos) < 9 && (p.isSwimming || !bool(this.props.waterOnly))) { this.st = 'aim'; this.stt = 0; this.showAlert(); } }
    else if (this.st === 'aim') { this.turnToPlayer(5, dt); if (this.stt > 0.6 && p) { this.st = 'charge'; this.stt = 0; this.dir = new THREE.Vector3(p.pos.x - this.pos.x, p.pos.y + 0.4 - this.pos.y, p.pos.z - this.pos.z).normalize(); this.sfx('whoosh'); } }
    else if (this.st === 'charge') { this.pos.addScaledVector(this.dir, 9 * dt); if (this.stt > 1.1) { this.st = 'back'; this.stt = 0; } }
    else { _u.set(this.home.x + Math.cos(this.a) * R, this.home.y + 0.4, this.home.z + Math.sin(this.a) * R).sub(this.pos); const l = _u.length(); this.turnToward(yawOf(_u.x, _u.z), 5, dt); if (l < 0.5) { this.st = 'circle'; this.stt = 0; } else this.pos.addScaledVector(_u, Math.min(l, 4 * dt) / l); }
  }
  onTouch() { this.hurtPlayer(1, 1.3); }
  animate() { if (this.tail) this.tail.rotation.y = Math.sin(this.t * (this.st === 'charge' ? 18 : 7)) * 0.4; }
}
const bool = (v) => !!v;
export const hammerhead = enemy('tide_hammerhead', 'Hammerhead', 'T-headed shark that circles its patch of sea, then charges', [1, 0.9, 2.2],
  { tags: ['shark', 'fish', 'swimmer', 'undersea'], tier: 1, props: { patrol: PATROL, speed: SPEED(3), waterOnly: { type: 'bool', label: 'Only charges swimmers', default: false }, loot: LOOT('tide_pearl') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.8); const body = ball(kit, 0.4, C.shark); body.scale.set(0.8, 0.8, 2.0); body.position.y = 0.4; r.inner.add(body); const belly = ball(kit, 0.34, 0xe8eef3); belly.scale.set(0.75, 0.6, 1.8); belly.position.y = 0.3; r.inner.add(belly);
    const hammer = kit.blob(0.25, C.shark, undefined, 3.2, 0.5, 1); hammer.position.set(0, 0.32, 0.85); r.inner.add(hammer); for (const sx of [-1, 1]) { const e = eyesAt(F, 'slit', 0, 0, 0, 0.6); e.position.set(sx * 0.72, 0.45, 0.9); e.scale.x = 0.4; r.inner.add(e); }
    const fin = kit.cone(0.25, 0.5, C.shark, 4); fin.scale.z = 0.3; fin.position.set(0, 0.7, -0.1); r.inner.add(fin); const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, 0.4, -0.75); r.inner.add(tail); const tf = kit.box(0.06, 0.6, 0.4, C.shark); tf.position.set(0, -0.2, -0.2); tail.add(tf);
    for (const sx of [-1, 1]) { const pf = kit.box(0.5, 0.05, 0.25, C.shark); pf.position.set(sx * 0.4, 0.2, 0.1); pf.rotation.z = sx * -0.4; r.inner.add(pf); } return r.root; }, Hammerhead);

// ============================================================ 11. Squid Inker (ink splats your screen)
class SquidInker extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.1, hp: 1, gravity: 0 }); this.noPhysics = true; this.swims = true; this.cd = 2; this.arms = this.object3D.getObjectByName('arms'); }
  think(dt, ctx) { const d = this.toPlayer(_v); this.turnToPlayer(4, dt); this.cd -= dt;
    if (d < 5) this.pos.addScaledVector(_v, -3 * dt); else if (d > 10 && d < 16) this.pos.addScaledVector(_v, 1.5 * dt);
    this.pos.y += ((this.home.y + 1 + Math.sin(this.t * 2.2) * 0.5) - this.pos.y) * Math.min(1, dt * 2);
    if (this.cd <= 0 && d < 14) { this.cd = num(this.props.interval, 3); const p = this.plr(); const from = this.center(); const dir = lobDir(from, _w.set(p.pos.x, p.pos.y + 1, p.pos.z), 13, 9 * (ctx.gravityScale ?? 1), new THREE.Vector3()); ctx.combat?.fire('tide_ink', { from, dir, owner: this }); this.sfx('splash', { pitch: 1.5 }); this.poke(-0.6); } }
  animate() { if (this.arms) this.arms.children.forEach((a, i) => { a.rotation.x = Math.sin(this.t * 5 + i) * 0.4; }); }
}
export const squidInker = enemy('tide_squid_inker', 'Squid Inker', 'Keeps its distance and spits ink that splats across your screen for a few seconds', [1, 1.4, 1],
  { tags: ['squid', 'ink', 'shooter', 'undersea'], tier: 1, props: { interval: { type: 'number', label: 'Ink every (s)', default: 3, min: 1.5, max: 10, step: 0.5 } } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.1); const mantle = kit.blob(0.36, 0xc85aa8, undefined, 1, 1.4, 1); mantle.position.y = 0.4; r.inner.add(mantle); const fin = kit.cone(0.4, 0.4, 0xc85aa8, 4); fin.scale.z = 0.3; fin.position.y = 1.3; r.inner.add(fin);
    r.inner.add(eyesAt(F, 'round', 0, 0.62, 0.3, 0.8)); const arms = kit.group(); arms.name = 'arms'; arms.position.y = 0.42; r.inner.add(arms); for (let i = 0; i < 6; i++) { const a = kit.group(); a.position.set(Math.cos(i) * 0.2, 0, Math.sin(i) * 0.2); const s = kit.cyl(0.05, 0.08, 0.45, 0xd86ab8, 5); s.rotation.x = Math.PI; a.add(s); arms.add(a); } return r.root; }, SquidInker);

// ============================================================ 12. Pufferbomb
class Pufferbomb extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.9, hp: 1, gravity: 0 }); this.noPhysics = true; this.swims = true; this.inflate = 0; this.spikes = this.object3D.getObjectByName('spikes'); }
  think(dt) { const d = this.toPlayer(_v);
    if (this.inflate > 0) { this.inflate += dt; this.glow = Math.sin(this.t * 30) > 0 ? 0.9 : 0.2; this.glowColor.setHex(0xff5a3a); const s = 1 + this.inflate * 0.7; this.rig.base.scale.setScalar(s); if (this.inflate > 1.1) { this.quietDeath = false; this.explode(2.6, 1); this.die('poof'); } return; }
    if (d < 10 && d > 0.5) { this.pos.addScaledVector(_v, num(this.props.speed, 1.6) * dt); this.turnToPlayer(3, dt); } this.pos.y += ((this.home.y + 0.6 + Math.sin(this.t * 1.7) * 0.3) - this.pos.y) * Math.min(1, dt * 2);
    if (d < 2.3) { this.inflate = 0.01; this.showAlert(); this.sfx('whoosh', { pitch: 1.8 }); } }
  onHit(hit, ctx) { if (this.dead || this.dying) return false; if (hit?.kind === 'stomp' || hit?.kind === 'pound') return super.onHit(hit, ctx); this.explode(2.6, hit?.from === ctx?.player ? 0 : 1); this.die('poof', hit); return true; }
  updateVisualFx(dt) { const s = this.inflate > 0 ? this.rig.base.scale.x : null; super.updateVisualFx(dt); if (s) this.rig.base.scale.setScalar(s); }
  animate() { if (this.spikes) this.spikes.visible = this.inflate > 0.2; }
}
export const pufferbomb = enemy('tide_pufferbomb', 'Pufferbomb', 'Drifts after you and puffs up to explode. Stomp it flat, or pop it from afar near other foes', [1, 1, 1],
  { tags: ['bomb', 'fish', 'explosive', 'undersea'], props: { speed: SPEED(1.6) } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.9); const b = kit.sphere(0.42, 0xffd24a); b.position.y = 0.03; r.inner.add(b); const belly = kit.blob(0.32, 0xfff3c0, undefined, 1, 0.8, 1); belly.position.set(0, 0.05, 0.12); r.inner.add(belly); r.inner.add(eyesAt(F, 'round', 0, 0.6, 0.35, 0.8));
    const mouth = torusC(kit, 0.07, 0.03, 0xff7f6e); mouth.position.set(0, 0.35, 0.42); r.inner.add(mouth); for (const sx of [-1, 1]) { const f = kit.box(0.04, 0.2, 0.2, 0xffb03a); f.position.set(sx * 0.43, 0.35, 0); r.inner.add(f); } const tail = kit.box(0.04, 0.3, 0.25, 0xffb03a); tail.position.set(0, 0.32, -0.5); r.inner.add(tail);
    const spikes = kit.group(); spikes.name = 'spikes'; spikes.visible = false; r.inner.add(spikes); for (let i = 0; i < 14; i++) { const phi = Math.acos(1 - (2 * (i + 0.5)) / 14), th = i * 2.4; const n = new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)); const sp = coneC(kit, 0.04, 0.18, 0xc9a43a, 4); sp.position.set(n.x * 0.45, 0.45 + n.y * 0.45, n.z * 0.45); sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); spikes.add(sp); }
    return r.root; }, Pufferbomb);

// ============================================================ 13. Cannon Hermit
class CannonHermit extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.9, hp: 2, heavy: true, loot: 'tide_doubloon' }); this.cd = 1.5; this.hideT = 0; this.crab = this.object3D.getObjectByName('crab'); }
  immune(hit) { return this.hideT > 0 && hit?.kind !== 'explosion' && hit?.kind !== 'pound'; }
  think(dt, ctx) { this.stopH(dt); const d = this.toPlayer(_v); this.cd -= dt; if (this.hideT > 0) { this.hideT -= dt; return; }
    if (d < 2.8) { this.hideT = 2; this.sfx('clang', { pitch: 0.7 }); return; }
    this.turnToPlayer(1.6, dt); const f = fwd(this.yaw, _w);
    if (d < 18 && this.cd <= 0 && (f.x * _v.x + f.z * _v.z) > 0.93) { this.cd = num(this.props.interval, 2.2); const from = this.center().setY(this.pos.y + 0.55).addScaledVector(f, 0.9); ctx.combat?.fire('tide_cannonball', { from, dir: _u.set(f.x, 0.12, f.z).normalize(), owner: this, speedMul: 1.1 }); this.sfx('cannon'); this.fx('smoke', from, { count: 6 }); this.body.vel.x -= f.x * 3; this.body.vel.z -= f.z * 3; this.poke(-0.4); } }
  onStomp(player, ctx) { if (this.hideT > 0) { this.bouncePlayer(12); this.sfx('clang'); return; } super.onStomp(player, ctx); }
  onTouch() { if (this.hideT <= 0) this.hurtPlayer(1); }
  animate(dt) { if (this.crab) { const k = this.hideT > 0 ? 0 : 1; this.crab.scale.setScalar(Math.max(0.05, this.crab.scale.x + (k - this.crab.scale.x) * Math.min(1, dt * 10))); } }
}
export const cannonHermit = enemy('tide_cannon_hermit', 'Cannon Hermit', 'Hermit crab living in an old cannon: fires straight shots, ducks inside when you get close', [1.4, 1, 1.6],
  { tags: ['crab', 'cannon', 'turret', 'shooter'], props: { interval: { type: 'number', label: 'Fire every (s)', default: 2.2, min: 1, max: 8, step: 0.2 }, loot: LOOT('tide_doubloon') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.9); const bar = cannonBarrel(kit, 1.3, 0.38); bar.position.set(0, 0.42, -0.6); r.inner.add(bar); for (const sx of [-1, 1]) { const w = cylC(kit, 0.25, 0.25, 0.1, C.darkwood, 10); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.45, 0.25, -0.2); r.inner.add(w); }
    const crab = kit.group(); crab.name = 'crab'; crab.position.set(0, 0.42, -0.8); r.inner.add(crab); const cb = ball(kit, 0.25, C.crab); crab.add(cb); const ey = eyesAt(F, 'angry', 0, 0.22, 0, 0.6); crab.add(ey); for (const sx of [-1, 1]) { const cl = kit.blob(0.12, C.crab, undefined, 1, 0.7, 1.4); cl.position.set(sx * 0.32, -0.15, 0.1); crab.add(cl); for (let i = 0; i < 2; i++) { const l = kit.cyl(0.03, 0.03, 0.35, 0xd9502f, 5); l.position.set(sx * 0.25, -0.35, -0.1 - i * 0.15); l.rotation.z = sx * 0.6; crab.add(l); } }
    return r.root; }, CannonHermit);

// ============================================================ 14. Siren Shell (pulls you in)
class SirenShell extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.0, hp: 3, heavy: true, stompable: true, loot: 'tide_pearl' }); this.cyc = 0; this.lid = this.object3D.getObjectByName('lid'); this.pearl = this.object3D.getObjectByName('pearl'); this.openK = 0; }
  get open() { return this.cyc % 5.7 < 3.5; }
  immune() { return !this.open; }
  think(dt, ctx) { this.stopH(dt); this.cyc += dt; const p = this.plr(); this.openK += ((this.open ? 1 : 0) - this.openK) * Math.min(1, dt * 6);
    if (!this.open || !p) return; const d = this.toPlayer(_v); const R = num(this.props.range, 12);
    if (d < R && d > 0.9) { let los = true; try { const o = _w.set(this.pos.x, this.pos.y + 0.8, this.pos.z); _u.set(p.pos.x - o.x, p.pos.y + 1 - o.y, p.pos.z - o.z); const l = _u.length(); _u.divideScalar(l); const h = ctx.world?.raycast?.(o, _u, l, MASK.SOLID); los = !h || h.collider?.owner === this; } catch (e) {}
      if (los) { const pull = num(this.props.pull, 3.5) * (1 - d / R * 0.5); p.addExternalVelocity?.(_w.set(-_v.x * pull, 0, -_v.z * pull)); if (rand() < dt * 3) this.fx('magic', _w.set(p.pos.x, p.pos.y + 1, p.pos.z), { count: 2, color: 0xffb0e0 }); if (!this._sing) { this._sing = true; this.sfx('whistle', { pitch: 0.7 }); } } }
    else this._sing = false; }
  onTouch() { if (this.open) this.hurtPlayer(1, 1.5); }
  onStomp(player, ctx) { if (!this.open) { this.bouncePlayer(12); return; } super.onStomp(player, ctx); }
  animate() { if (this.lid) this.lid.rotation.x = -this.openK * 1.0; if (this.pearl) this.pearl.scale.setScalar(0.5 + this.openK * 0.5); this.glow = this.open ? 0.25 + Math.sin(this.t * 4) * 0.15 : 0; this.glowColor.setHex(0xffb0e0); }
}
export const sirenShell = enemy('tide_siren_shell', 'Siren Shell', 'Giant singing clam: while open it tugs you toward its snapping lips. Break line of sight or strike it while open', [1.8, 1.3, 1.8],
  { tags: ['clam', 'pull', 'trap', 'undersea'], tier: 1, props: { range: { type: 'number', label: 'Pull range', default: 12, min: 4, max: 25, step: 1 }, pull: { type: 'number', label: 'Pull strength', default: 3.5, min: 1, max: 8, step: 0.5 }, loot: LOOT('tide_pearl') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.0); const bot = kit.blob(0.85, 0xc88ad8, undefined, 1, 0.35, 0.9); r.inner.add(bot); const pearl = ball(kit, 0.25, C.pearl, { emissive: 0x6a6088 }); pearl.name = 'pearl'; pearl.position.set(0, 0.5, 0.15); r.inner.add(pearl);
    const lid = kit.group(); lid.name = 'lid'; lid.position.set(0, 0.45, -0.7); r.inner.add(lid); const top = kit.blob(0.85, 0xd8a0e8, undefined, 1, 0.38, 0.9); top.position.set(0, -0.1, 0.7); lid.add(top); for (let i = -2; i <= 2; i++) { const rib = kit.box(0.06, 0.06, 1.4, 0xb878c8); rib.position.set(i * 0.3, 0.52, 0.7); rib.rotation.y = i * 0.18; lid.add(rib); }
    const e = eyesAt(F, 'round', 0, 0.55, 1.45, 0.8); lid.add(e); return r.root; }, SirenShell);

// ============================================================ 15. Anchor Chucker
class AnchorChucker extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.65, height: 1.8, hp: 3, heavy: true, speed: 1.4, loot: 'tide_doubloon' }); this.cd = 2; this.st = 'walk'; this.stt = 0; this.arm = this.object3D.getObjectByName('arm'); }
  think(dt, ctx) { this.stt += dt; this.cd -= dt; const d = this.toPlayer(_v);
    if (this.st === 'wind') { this.stopH(dt); this.turnToPlayer(4, dt); if (this.stt > 0.7) { const p = this.plr(); if (p) { const from = this.center().setY(this.pos.y + 2.1); const dir = lobDir(from, _w.set(p.pos.x, p.pos.y + 0.5, p.pos.z), 15, 20 * (ctx.gravityScale ?? 1), new THREE.Vector3()); ctx.combat?.fire('tide_anchor_throw', { from, dir, owner: this }); this.sfx('swing', { pitch: 0.6 }); } this.st = 'walk'; this.cd = num(this.props.interval, 3); } return; }
    if (d < 2.2) { this.stopH(dt); if (this.cd <= 0.5) { this.strike(2.4, 0.2, 1, 2); this.cd = 1.2; this.poke(0.6); } return; }
    if (d < 15 && Math.abs(this.playerDY()) < 6) { if (d > 4.5 && this.cd <= 0) { this.st = 'wind'; this.stt = 0; this.showAlert(); return; } this.chase(dt, this.speed); } else this.patrol(dt, this.speed * 0.7); }
  animate() { if (this.arm) this.arm.rotation.x = this.st === 'wind' ? -2.6 + Math.sin(this.t * 25) * 0.1 : -0.4; this.glow = this.st === 'wind' ? 0.4 : 0; }
}
export const anchorChucker = enemy('tide_anchor_chucker', 'Anchor Chucker', 'Barrel-chested bosun who hurls a whole anchor in a big arc (and shoulder-bashes up close)', [1.4, 2.2, 1.4],
  { tags: ['pirate', 'thrower', 'heavy', 'brute'], tier: 1, props: { patrol: PATROL, speed: SPEED(1.4), interval: { type: 'number', label: 'Throw every (s)', default: 3, min: 1.5, max: 8, step: 0.5 }, loot: LOOT('tide_doubloon') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.8); const b = sailorBody(kit, 1.4, 0x2a2340, 0xf0deb0); r.inner.add(b); const beard = kit.blob(0.25, C.beard, undefined, 1.2, 0.8, 0.8); beard.position.set(0, 1.05, 0.22); r.inner.add(beard); const hat = bandana(kit, 1.3, 0x2a7f9e); hat.position.y = 1.45; r.inner.add(hat); r.inner.add(eyesAt(F, 'angry', 0, 1.42, 0.33, 1));
    const arm = kit.group(); arm.name = 'arm'; arm.position.set(0.55, 1.0, 0); r.inner.add(arm); const fore = kit.cyl(0.13, 0.13, 0.5, C.skin, 8); fore.rotation.x = Math.PI; arm.add(fore); const an = anchor(kit, 0.5); an.rotation.x = Math.PI; an.position.set(0, -0.4, 0); arm.add(an); return r.root; }, AnchorChucker);

// ============================================================ 16. Parrot Spy (alerts everyone)
class ParrotSpy extends Foe {
  get borrowAttackName(){return 'Rally squawk'}
  squawk(ctx,reach=1){
    this.sfx('whistle',{pitch:2.2});this.sfx('whistle',{pitch:1.6});
    let n=0;
    for(const e of this.nearbyActors(num(this.props.alertRadius,24)*reach)){
      if(!e.isEnemy||e===this||e._borrowed||e._borrowGrace>ctx.time)continue;
      if(typeof e.alert==='function'){e.alert(8);n++}
      else e.showAlert?.();
    }
    if(n)ctx.game?.toast?.('SQUAWK! Intruder!');
  }
  onBorrowAttack(h){this.squawk(this.ctx,h.reach)}
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.6, hp: 1, gravity: 0, contactDamage: 0 }); this.noPhysics = true; this.cd = 0; this.st = 'perch'; this.stt = 0; this.wings = this.object3D.getObjectByName('wings'); }
  think(dt, ctx) { this.stt += dt; this.cd -= dt; const p = this.plr(); const d = this.toPlayer(_v);
    if (this.st === 'perch') { this.pos.lerp(this.home, Math.min(1, dt * 2)); this.turnToPlayer(2, dt);
      if (p && d < num(this.props.range, 12) && this.cd <= 0) { this.st = 'squawk'; this.stt = 0; this.showAlert(1);this.squawk(ctx); } }
    else if (this.st === 'squawk') { this.poke(Math.sin(this.t * 40) * 0.4); if (this.stt > 0.8) { this.st = 'flutter'; this.stt = 0; } }
    else if (this.st === 'flutter') { if (p) { _w.set(p.pos.x + Math.cos(this.t * 2) * 3, p.pos.y + 3.2, p.pos.z + Math.sin(this.t * 2) * 3); _u.copy(_w).sub(this.pos); const l = _u.length(); if (l > 0.05) this.pos.addScaledVector(_u, Math.min(l, 7 * dt) / l); this.turnToward(yawOf(_u.x, _u.z), 6, dt); } if (this.stt > 5) { this.st = 'perch'; this.cd = 8; } } }
  animate() { if (this.wings) this.wings.children.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (this.st === 'perch' ? 0.1 : Math.sin(this.t * 16) * 0.7); }); }
}
export const parrotSpy = enemy('tide_parrot_spy', 'Parrot Spy', 'Lookout parrot: squawks when it spots you and alerts every foe nearby (Fog Bank sneaks past)', [0.8, 0.8, 0.8],
  { tags: ['bird', 'alarm', 'lookout', 'flyer'], props: { range: { type: 'number', label: 'Sight range', default: 12, min: 4, max: 30, step: 1 }, alertRadius: { type: 'number', label: 'Alert radius', default: 24, min: 6, max: 60, step: 2 } } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.6); const perch = kit.cyl(0.05, 0.05, 0.6, C.darkwood, 6); perch.rotation.z = Math.PI / 2; perch.position.set(0.3, 0, 0); r.inner.add(perch); const body = ball(kit, 0.22, 0xe84a3a); body.scale.set(0.9, 1.2, 0.9); body.position.y = 0.25; r.inner.add(body);
    const head = ball(kit, 0.16, 0xe84a3a); head.position.set(0, 0.52, 0.05); r.inner.add(head); r.inner.add(eyesAt(F, 'round', 0, 0.56, 0.16, 0.5)); const beak = coneC(kit, 0.06, 0.15, 0xffc94a, 6); beak.rotation.x = Math.PI / 2 + 0.6; beak.position.set(0, 0.47, 0.2); r.inner.add(beak);
    const wings = kit.group(); wings.name = 'wings'; wings.position.y = 0.32; r.inner.add(wings); for (const sx of [-1, 1]) { const w = kit.group(); const wm = kit.box(0.35, 0.05, 0.2, 0x2f7ad9); wm.position.x = sx * 0.2; w.add(wm); const y = kit.box(0.15, 0.05, 0.2, 0xffd23f); y.position.x = sx * 0.4; w.add(y); wings.add(w); }
    const tail = kit.box(0.08, 0.04, 0.35, 0x2f7ad9); tail.position.set(0, 0.1, -0.25); tail.rotation.x = 0.6; r.inner.add(tail); const spy = cylC(kit, 0.05, 0.05, 0.2, F.m('brass'), 8); spy.rotation.x = Math.PI / 2; spy.position.set(0.12, 0.56, 0.18); r.inner.add(spy); return r.root; }, ParrotSpy);

// ============================================================ 17. Bilge Rat (pack chaser)
class BilgeRat extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5, hp: 1, speed: 2 }); this.hopT = 0; this.tailN = this.object3D.getObjectByName('tail'); this.packDone = false; }
  think(dt, ctx) {
    if (!this.packDone) { this.packDone = true; const n = Math.round(num(this.props.pack, 1)); for (let i = 1; i < n; i++) spawnPart(ctx, 'tide_bilge_rat', _w.set(this.pos.x + Math.cos(i * 2.1) * 1.2, this.pos.y + 0.2, this.pos.z + Math.sin(i * 2.1) * 1.2), this.yaw, { pack: 1, speed: num(this.props.speed, 2) }); }
    const d = this.toPlayer(_v); if (d < (this.alerted ? 18 : 10) && Math.abs(this.playerDY()) < 2) { this.chase(dt, 6.2, 1, 10); this.hopT -= dt; if (this.hopT <= 0 && this.body.grounded) { this.hopT = 0.35 + rand() * 0.2; this.body.vel.y = 4; } } else this.patrol(dt);
  }
  animate() { if (this.tailN) this.tailN.rotation.y = Math.sin(this.t * 14) * 0.5; }
}
export const bilgeRat = enemy('tide_bilge_rat', 'Bilge Rat', 'Scurrying ship rat: hops after you in packs (set Pack size)', [0.7, 0.6, 1],
  { tags: ['rat', 'pack', 'chaser', 'small'], props: { pack: { type: 'number', label: 'Pack size', default: 3, min: 1, max: 6, step: 1 }, patrol: PATROL, speed: SPEED(2) } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(0.5); const b = kit.blob(0.28, 0x8a7a7a, undefined, 0.9, 0.8, 1.3); r.inner.add(b); const head = ball(kit, 0.17, 0x8a7a7a); head.position.set(0, 0.32, 0.35); r.inner.add(head); const nose = ball(kit, 0.05, 0xff9ec0); nose.position.set(0, 0.3, 0.52); r.inner.add(nose);
    for (const sx of [-1, 1]) { const ear = kit.cyl(0.09, 0.09, 0.03, 0xffb0c8, 10); ear.rotation.x = Math.PI / 2; ear.position.set(sx * 0.13, 0.5, 0.3); r.inner.add(ear); } r.inner.add(eyesAt(F, 'angry', 0, 0.4, 0.46, 0.45));
    const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, 0.2, -0.35); r.inner.add(tail); const tl = kit.cyl(0.02, 0.03, 0.5, 0xff9ec0, 5); tl.rotation.x = -Math.PI / 2 - 0.4; tail.add(tl); const band = bandana(kit, 0.5, C.sash); band.position.set(0, 0.42, 0.33); r.inner.add(band); return r.root; }, BilgeRat);

// ============================================================ 18. Coral Golem (regrows unless hit at low tide)
class CoralGolem extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 2.0, hp: 4, heavy: true, speed: 1.5, loot: 'tide_pearl' }); this.regenT = 0; this.cd = 0; this.fist = this.object3D.getObjectByName('fist'); }
  lowTide() { let near = null, best = 40; for (const r of liveSet(this.ctx, 'tide_riser')) { const d = r.home.distanceTo(this.pos); if (d < best) { best = d; near = r; } } if (!near) return null; return near.level < (near.low + near.high) / 2; }
  think(dt, ctx) { this.cd -= dt; const low = this.lowTide(); this.weak = low ? { slash: 2, blunt: 2, pierce: 2, shot: 2 } : {};
    if (low !== true && this.hp < this.maxHp) { this.regenT += dt; if (this.regenT > (low === false ? 2.5 : 5)) { this.regenT = 0; this.hp = Math.min(this.maxHp, this.hp + 1); this.fx('leaf', this.center(), { count: 8, color: 0xff7f6e }); this.glow = 0.6; this.glowColor.setHex(0xff7f6e); } } else this.regenT = 0;
    if (this.glow > 0) this.glow = Math.max(0, this.glow - dt);
    const d = this.toPlayer(_v); if (d < 2.4) { this.stopH(dt); this.turnToPlayer(4, dt); if (this.cd <= 0) { this.cd = 1.4; this.punch = 0.3; this.sfx('swing', { pitch: 0.6 }); } } else if (d < 14) this.chase(dt, this.speed, 1, 3); else this.patrol(dt, this.speed * 0.6);
    if (this.punch > 0) { this.punch -= dt; if (this.punch <= 0) this.strike(2.6, 0.1, 1, 2); } }
  animate() { if (this.fist) this.fist.position.z = this.punch > 0 ? 0.5 + (0.3 - this.punch) * 3 : 0.4; this.rig.spin.rotation.z = Math.sin(this.t * 4) * 0.04 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); }
}
export const coralGolem = enemy('tide_coral_golem', 'Coral Golem', 'Living reef that regrows its wounds; at LOW tide (near a Tide Riser) it stops healing and cracks easily', [1.8, 2.4, 1.6],
  { tags: ['golem', 'coral', 'tide', 'brute', 'heavy'], tier: 2, props: { patrol: PATROL, speed: SPEED(1.5), loot: LOOT('tide_pearl') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(2.0); for (const sx of [-1, 1]) { const leg = kit.blob(0.28, C.rock, undefined, 1, 1.4, 1); leg.position.x = sx * 0.35; r.inner.add(leg); } const torso = kit.blob(0.75, C.rock, undefined, 1.1, 0.9, 0.9); torso.position.y = 0.6; r.inner.add(torso);
    for (let i = 0; i < 5; i++) { const c = coralBranch(kit, 0.7, ['coral', 0x8a5ad6, 0xff9f4a][i % 3], i); c.position.set(-0.5 + i * 0.25, 1.75, -0.1 + (i % 2) * 0.2); r.inner.add(c); } r.inner.add(eyesAt(F, 'glow', 0, 1.45, 0.62, 1));
    const fist = kit.group(); fist.name = 'fist'; fist.position.set(0.85, 0.9, 0.4); r.inner.add(fist); fist.add(kit.at(kit.blob(0.32, C.rockDark, undefined, 1, 1, 1), 0, -0.3, 0)); const f2 = kit.blob(0.32, C.rockDark, undefined, 1, 1, 1); f2.position.set(-0.85, 0.6, 0.3); r.inner.add(f2); return r.root; }, CoralGolem);

// ============================================================ 19. Kelp Strangler
class KelpStrangler extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 2.4, hp: 2, stompable: false, contactDamage: 0, heavy: true, weak: { slash: 2, fire: 3 }, resist: { pierce: 0.5, shot: 0.5 } }); this.grip = 0; this.swims = true; this.strands = this.object3D.getObjectByName('strands'); }
  think(dt, ctx) { this.stopH(dt); const p = this.plr(); const d = this.toPlayer(_v);
    if (p && d < num(this.props.reach, 2.4) && Math.abs(this.playerDY()) < 2.4) { this.grip += dt; p.addExternalVelocity?.(_w.set(-_v.x * 3, 0, -_v.z * 3)); this.glow = Math.min(1, this.grip); this.glowColor.setHex(0x9adf4a);
      if (this.grip > 1.3) { this.grip = 0.3; this.hurtPlayer(1, 0.5); this.sfx('stomp', { pitch: 0.6 }); } } else { this.grip = Math.max(0, this.grip - dt); this.glow = 0; } }
  onStomp(player) { this.bouncePlayer(10); }
  animate() { if (this.strands) this.strands.children.forEach((s, i) => { s.rotation.z = Math.sin(this.t * 1.4 + i) * (0.12 + this.grip * 0.4); s.rotation.x = Math.cos(this.t * 1.1 + i) * 0.1; }); }
}
export const kelpStrangler = enemy('tide_kelp_strangler', 'Kelp Strangler', 'Kelp that wraps around you and squeezes. Slash it (blades do double) or keep your distance', [1.6, 3, 1.6],
  { tags: ['plant', 'kelp', 'grab', 'trap', 'undersea'], props: { reach: { type: 'number', label: 'Reach', default: 2.4, min: 1, max: 5, step: 0.2 } } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(2.4); const base = kit.blob(0.55, C.rockDark, undefined, 1, 0.5, 1); r.inner.add(base); const strands = kit.group(); strands.name = 'strands'; r.inner.add(strands);
    for (let i = 0; i < 5; i++) { const k = kelpStrand(kit, 2.2 + (i % 2) * 0.5, i % 2 ? C.kelp : 0x4fae5a); k.position.set(Math.cos(i * 1.3) * 0.3, 0.3, Math.sin(i * 1.3) * 0.3); strands.add(k); } const face = eyesAt(F, 'angry', 0, 1.4, 0.35, 0.8); r.inner.add(face); return r.root; }, KelpStrangler);

// ============================================================ 20. Treasure Ghoul (sleeps until loot moves)
class TreasureGhoul extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.5, hp: 3, speed: 3.8, loot: 'tide_doubloon' }); this.st = 'sleep'; this.zz = 0; this.watch = null; this.far = 0; }
  think(dt, ctx) {
    if (this.st === 'sleep') { this.stopH(dt); this.zz -= dt; if (this.zz <= 0) { this.zz = 1.2; this.fx('poof', _w.set(this.pos.x + 0.3, this.pos.y + 1.8, this.pos.z), { count: 1, size: 0.6 }); }
      if (!this.watch) { this.watch = []; for (const e of ctx.world?.entitiesInRadius?.(this.pos, num(this.props.guard, 8), (e) => e.isProp && /chest|keg|barrel/.test(e.rec?.id || '')) || []) this.watch.push({ e, p: e.pos.clone() }); }
      const d = this.toPlayer(_v); let wake = d < 2.2; for (const w of this.watch) if (!w.e.alive || w.e.carriedBy || w.e.pos.distanceTo(w.p) > 0.6) wake = true;
      if (wake || this.alerted) { this.st = 'chase'; this.showAlert(); this.sfx('roar', { pitch: 1.3 }); try { ctx.game?.toast?.('The Treasure Ghoul wakes!'); } catch (e) {} } return; }
    const d = this.chase(dt, this.speed, 1, 7); if (d < 1.4) { if (!this._cd || this.t - this._cd > 1) { this._cd = this.t; this.strike(1.8, 0); } }
    if (d > 20) { this.far += dt; if (this.far > 10) { this.st = 'sleep'; this.watch = null; this.far = 0; } } else this.far = 0; }
  onHurt() { if (this.st === 'sleep') this.st = 'chase'; }
  animate() { this.rig.spin.rotation.x = this.st === 'sleep' ? 0.35 : 0; this.rig.spin.rotation.z = this.st === 'sleep' ? Math.sin(this.t) * 0.05 : Math.sin(this.t * 10) * 0.08; }
}
export const treasureGhoul = enemy('tide_treasure_ghoul', 'Treasure Ghoul', 'Barnacled guardian snoozing by the loot: move a chest or keg near it and it wakes up angry', [1.1, 1.8, 1.1],
  { tags: ['guardian', 'zombie', 'sleeper', 'treasure'], tier: 1, props: { guard: { type: 'number', label: 'Guard radius', default: 8, min: 2, max: 20, step: 1 }, speed: SPEED(3.8), loot: LOOT('tide_doubloon') } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.5); const b = sailorBody(kit, 1.05, 0x6a8a7a, 0x9ab8a8); r.inner.add(b); for (let i = 0; i < 6; i++) { const bn = kit.cone(0.08, 0.12, 0xe8e0d0, 6); bn.position.set(Math.cos(i * 1.1) * 0.3, 0.5 + (i % 3) * 0.2, Math.sin(i * 1.1) * 0.3 + 0.05); r.inner.add(bn); }
    const hat = tricorn(kit, 0.95, 0x3a4a44); hat.position.y = 1.18; r.inner.add(hat); r.inner.add(eyesAt(F, 'glow', 0, 1.0, 0.24, 0.8)); const weed = kelpStrand(kit, 0.6); weed.position.set(-0.25, 1.2, 0); r.inner.add(weed); return r.root; }, TreasureGhoul);

// ============================================================ 21. Barrel Roller
class BarrelRoller extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.0, hp: 1, speed: 5 }); this.roll = this.object3D.getObjectByName('roll'); }
  think(dt) { this.walk(num(this.props.speed, 5)); if (this._wall) { this._wall = false; this.yaw += Math.PI; this.sfx('bounce'); this.poke(-0.5); } }
  animate(dt) { if (this.roll) this.roll.rotation.x += dt * num(this.props.speed, 5) / 0.5; }
  onDeath() { this.fx('debris', this.center(), { count: 10, color: C.plank2 }); this.sfx('break'); }
}
export const barrelRoller = enemy('tide_barrel_roller', 'Barrel Roller', 'Runaway barrel with angry eyes: rolls straight, bounces off walls. Jump it or stomp it', [1, 1, 1.2],
  { tags: ['barrel', 'roller', 'hazard'], props: { speed: SPEED(5) } },
  (part, kit) => { const F = T(kit); const r = F.rigBase(1.0); const roll = kit.group(); roll.name = 'roll'; roll.position.y = 0.5; r.inner.add(roll); const b = barrel(kit, 0.45, 1.0, C.plank2); b.rotation.z = Math.PI / 2; b.position.set(0.5, 0, 0); roll.add(b);
    const face = kit.group(); face.position.y = 0.5; r.inner.add(face); face.add(eyesAt(F, 'angry', 0, 0.15, 0.48, 0.8)); return r.root; }, BarrelRoller);

export const ENEMIES = [deckhandCrab, cutlassSwab, powderMonkey, gullBandit, urchin, jellyLantern, eelDart, barnacleTurret, ghostSailor, hammerhead, squidInker, pufferbomb, cannonHermit, sirenShell, anchorChucker, parrotSpy, bilgeRat, coralGolem, kelpStrangler, treasureGhoul, barrelRoller];
