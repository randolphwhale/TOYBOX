import { strikeBtn } from '../../input/strike.js';
import {markOnPlanet} from '../../play/orbits.js';
// fern enemies: Thunderfern creatures (all FernBeast -> Pecking Order ranks, fear, food & taming).
import * as THREE from 'three';
import { defineProjectile } from '../../systems/api.js';
import { alertMark, dizzyStars } from '../../parts/enemies_models.js';
import { FernBeast, fwd, yawOf, roar, playerRank, fernState } from './pecking.js';
import { dino, FERN, F_, hornZ, frond } from './models.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
import { rand, rnd } from '../../parts/enemies_base.js';

// ------------------------------------------------------------------ projectiles
export const spitProj = defineProjectile({ id: 'fern_spit', franchise: 'fern', label: 'Frill Spit', speed: 13, gravity: 14, radius: 0.18, life: 2.5, hit: { kind: 'water', damage: 1 }, trail: 'bubble', color: 0x9ad94a });
export const dartProj = defineProjectile({ id: 'fern_dart', franchise: 'fern', label: 'Temple Dart', speed: 22, radius: 0.1, life: 1.6, hit: { kind: 'pierce', damage: 1 }, color: 0xf0e8d6,
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.03, 0.03, 0.45, FERN.bone, 6); s.rotation.x = Math.PI / 2; s.position.set(0, 0.1, -0.2); g.add(s); const t = hornZ(kit, 0.05, 0.14, FERN.clay); t.position.set(0, 0.1, 0.22); g.add(t); const f = kit.box(0.14, 0.02, 0.1, FERN.berry); f.position.set(0, 0.1, -0.22); g.add(f); return g; } });
export const lavaRock = defineProjectile({ id: 'fern_lava_rock', franchise: 'fern', label: 'Lava Rock', speed: 14, gravity: 22, radius: 0.32, life: 4, splash: 1.8, hit: { kind: 'fire', damage: 1 }, trail: 'ember', color: 0xff5a1f,
  buildMesh: (kit) => { const g = kit.group(); const r = kit.blob(0.32, FERN.stoneDark, undefined, 1, 0.9, 1); g.add(r); for (const [x, y, z] of [[0.2, 0.35, 0.15], [-0.18, 0.2, 0.2], [0, 0.5, -0.2]]) { const c = kit.sphere(0.09, FERN.lava, { emissive: FERN.lava }); c.position.set(x, y, z); g.add(c); } return g; } });
export const fireSpit = defineProjectile({ id: 'fern_fire_spit', franchise: 'fern', label: 'Sail Fire', speed: 15, radius: 0.22, life: 1.4, hit: { kind: 'fire', damage: 1, element: 'fire' }, trail: 'ember', color: 0xff7a1a });

// ------------------------------------------------------------------ rig helper
function rig(kit, h, build) {
  const F = F_(kit); const r = F.rigBase(h);
  const res = build(F, r); const refs = res?.refs ?? null;
  if (res?.g) r.inner.add(res.g);
  r.alert = alertMark(kit, h + 0.35); r.root.add(r.alert);
  r.dizzy = dizzyStars(kit, h + 0.1, 0.45); r.root.add(r.dizzy);
  r.root.userData.fern = refs;
  return r.root;
}
const def = (id, label, description, o) => ({ id, category: 'enemies', label, description, size: o.size ?? [1, 1, 1], scaleMode: 'uniform', tier: o.tier ?? 0,
  tags: ['dino', 'fern', ...(o.tags || [])], props: o.props ?? {}, buildMesh: o.buildMesh, create: o.create, editorGizmo: o.editorGizmo });
const aimUp = (from, to, up = 0.35, out = new THREE.Vector3()) => out.set(to.x - from.x, 0, to.z - from.z).normalize().setY(up).normalize();

// ================================================================== 1. Nipper (raptor pack)
class Nipper extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.0, rank: 2, diet: 'meat', hunts: true, runSpeed: 6.5, contactDamage: 1, stompable: true }); this.leapCd = rnd(1, 2); this.side = rand() < 0.5 ? -1 : 1; }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    if (this.state === 'leap') { if (this.body.grounded && this.stateT > 0.2) this.setState('chase'); return; }
    if (d < 11 && Math.abs(this.playerDY()) < 3) {
      if (this.state !== 'chase') { this.setState('chase'); this.showAlert(); this.sfx('roar', { pitch: 2.2, volume: 0.4 }); }
      // pack flank: circle to one side when close
      const flank = d < 4 ? this.side * 0.9 : 0;
      this.turnToward(yawOf(v1.x, v1.z) + flank, 8, dt);
      if (!this.ledgeAhead(0.4)) this.walk(this.runSpeed * this.speedMul); else this.stopH(dt);
      if ((this.leapCd -= dt) <= 0 && d < 4.5 && this.body.grounded) { this.leapCd = rnd(1.6, 2.6); this.turnToPlayer(30, 1); this.body.vel.x = v1.x * 9; this.body.vel.z = v1.z * 9; this.body.vel.y = 8; this.body.grounded = false; this.setState('leap'); this.chomp(); }
    } else { this.setState('idle'); if (Math.sin(this.t * 0.7) > 0.6) { this.turnToward(this.homeYaw + Math.sin(this.t * 0.3) * 2, 2, dt); this.walk(1.5); } else this.stopH(dt); if (this.pos.distanceTo(this.home) > 6) { v2.copy(this.home).sub(this.pos); this.turnToward(yawOf(v2.x, v2.z), 4, dt); this.walk(2); } }
  }
  animate(dt) { this.gait(dt, { rate: 16 }); }
}
export const nipper = def('fern_nipper', 'Nipper', 'Quick raptor that hunts in packs and pounces; feed it meat to tame it (rank 2)', {
  size: [0.9, 1.1, 1.6], tags: ['raptor', 'pack'],
  buildMesh: (part, kit) => rig(kit, 1.1, () => dino(kit, { color: FERN.jungle, accent: FERN.clay, belly: FERN.bone, biped: true, r: 0.3, len: 0.42, legH: 0.42, head: 0.24, snout: 0.26, tail: 0.75, crest: 1, eyes: 'angry', claws: true })),
  create: (p, c) => new Nipper(p, c) });

// ================================================================== 2. Bonk-head (dome-headed charger)
class Bonkhead extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.3, rank: 3, diet: 'plant', runSpeed: 3, contactDamage: 1, stompable: true, hp: 2 }); }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    switch (this.state) {
      case 'idle': this.stopH(dt); this.turnToward(this.homeYaw + Math.sin(this.t * 0.5) * 0.8, 1.5, dt); if (d < 9) { this.setState('aim'); this.showAlert(); } break;
      case 'aim': this.stopH(dt); this.turnToPlayer(6, dt); this.rig.spin.rotation.x = -0.25; if (this.stateT > 0.7) { this.setState('charge'); this.sfx('whoosh'); } break;
      case 'charge': {
        this.rig.spin.rotation.x = 0.25; this.walk(11 * this.speedMul);
        if (this.stateT > 0.25 && this.wallHit(dt)) { this.setState('dazed'); this.stun(2); this.shake(0.3, 250); this.sfx('stomp'); this.body.vel.x *= -0.4; this.body.vel.z *= -0.4; this.body.vel.y = 5; this.fx('star', this.center(), { count: 6 }); }
        else if (this.stateT > 1.1 || this.ledgeAhead(0.6)) this.setState('cool');
        break; }
      case 'dazed': case 'cool': this.rig.spin.rotation.x *= 0.9; this.stopH(dt); if (this.stateT > 1) this.setState(d < 9 ? 'aim' : 'idle'); break;
      default: this.setState('idle');
    }
  }
  onTouch(player) { if (this.tamed || this.stunT > 0) return; if (this.state === 'charge') { this.hurtPlayer(1, 2); this.setState('cool'); } else if (this.contactDamage) this.hurtPlayer(1); }
  animate(dt) { this.gait(dt, { rate: this.state === 'charge' ? 18 : 10 }); }
}
export const bonkhead = def('fern_bonkhead', 'Bonk-head', 'Dome-headed dino: lowers its head, then charges; dazed if it hits a wall (rank 3)', {
  size: [1.1, 1.4, 1.8], tags: ['charger'],
  buildMesh: (part, kit) => rig(kit, 1.4, () => dino(kit, { color: 0x6f9a3a, accent: FERN.clay, biped: true, r: 0.45, len: 0.5, legH: 0.45, head: 0.32, snout: 0.2, tail: 0.9, dome: true, eyes: 'angry', teeth: false })),
  create: (p, c) => new Bonkhead(p, c) });

// ================================================================== 3. Spitter Frill
class SpitterFrill extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.1, rank: 2, diet: 'plant', runSpeed: 2, contactDamage: 1, stompable: true }); this.cd = 1.5; this.flare = 0; }
  think(dt, ctx) {
    this.flare = Math.max(0, this.flare - dt * 1.5);
    if (this.pecking(dt, ctx)) return;
    this.stopH(dt);
    const d = this.toPlayer(v1);
    if (d < 13) {
      this.turnToPlayer(4, dt);
      if ((this.cd -= dt) < 0.6) this.flare = 1;
      if (this.cd <= 0) { this.cd = 2.2 / this.speedMul; this.chomp(); const from = this.center().addScaledVector(fwd(this.yaw, v2), 0.6); const p = this.plr(); if (p) ctx.combat?.fire('fern_spit', { from, dir: aimUp(from, p.pos, 0.25 + d * 0.025), owner: this }); this.sfx('shoot', { pitch: 0.8 }); }
    }
  }
  animate(dt) { this.gait(dt); const fr = this.refs?.frill; if (fr) { const s = 0.6 + this.flare * 0.6; fr.scale.set(s, 1, s); } }
}
export const spitterFrill = def('fern_spitter_frill', 'Spitter Frill', 'Flares its frill and lobs sticky spit (rank 2)', {
  size: [1, 1.2, 1.4], tags: ['shooter'],
  buildMesh: (part, kit) => rig(kit, 1.2, () => dino(kit, { color: FERN.teal, accent: FERN.berry, biped: true, r: 0.32, len: 0.4, legH: 0.4, head: 0.26, snout: 0.2, tail: 0.7, frill: true, eyes: 'slit' })),
  create: (p, c) => new SpitterFrill(p, c) });

// ================================================================== 4. Ptero Snatcher (lifts & drops you)
class PteroSnatcher extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8, rank: 3, diet: 'meat', runSpeed: 6, contactDamage: 0, stompable: true, gravity: 0 }); this.hover = this.pos.y; this.setState('circle'); this.ang = rand() * 6; }
  think(dt, ctx) {
    const p = this.plr(); const b = this.body; b.vel.y = 0;
    if (this.state !== 'carry' && this.fearT > 0) { this.fearT -= dt; b.vel.y = 4; this.walk(8); return; }
    if (this.stunT > 0) { this.stunT -= dt; this.stopH(dt); b.vel.y = -1; return; }
    if (this.tamed) { this.palThink(dt, ctx); b.vel.y = (this.plr() ? this.plr().pos.y + 3 - this.pos.y : 0) * 2; return; }
    switch (this.state) {
      case 'circle': {
        this.ang += dt * 0.8; const cx = this.home.x + Math.cos(this.ang) * 4, cz = this.home.z + Math.sin(this.ang) * 4;
        v1.set(cx - this.pos.x, 0, cz - this.pos.z); this.turnToward(yawOf(v1.x, v1.z), 4, dt); this.walk(4); b.vel.y = (this.hover - this.pos.y) * 2;
        if (p && this.toPlayer(v2) < 9 && p.pos.y < this.pos.y && this.stateT > 2) { this.setState('dive'); this.showAlert(); this.sfx('whistle', { pitch: 1.5 }); }
        break; }
      case 'dive': {
        if (!p) { this.setState('circle'); break; }
        v1.set(p.pos.x - this.pos.x, p.pos.y + 1.9 - this.pos.y, p.pos.z - this.pos.z); const d = v1.length(); v1.normalize();
        this.turnToward(yawOf(v1.x, v1.z), 6, dt); b.vel.set(v1.x * 11, v1.y * 11, v1.z * 11);
        if (d < 1.1 && !p.mounted && !p.invincible) { this.setState('carry'); this.sfx('whoosh'); try { ctx.game?.toast?.('Snatched! Press attack or jump to wriggle free'); } catch (e) {} }
        else if (this.stateT > 2.2) this.setState('climb');
        break; }
      case 'carry': {
        if (!p || p.dead || p.mounted) { this.setState('climb'); break; }
        b.vel.set(Math.sin(this.yaw) * 4, this.pos.y < this.hover + 3 ? 4 : 0, Math.cos(this.yaw) * 4);
        p.pos.set(this.pos.x, this.pos.y - 1.85, this.pos.z); p.vel?.set?.(0, 0, 0);
        const inp = ctx.input; const esc = this.stateT > 0.4 && (inp?.jump?.pressed || strikeBtn(inp)?.pressed || inp?.action?.pressed);
        if (esc || this.stateT > 2.4) { this.setState('climb'); this.stun(esc ? 1.2 : 0); this.fx('leaf', this.center(), { count: 10 }); }
        break; }
      case 'climb': this.walk(5); b.vel.y = (this.hover - this.pos.y) * 2; if (this.stateT > 2) this.setState('circle'); break;
      default: this.setState('circle');
    }
  }
  onStomp(player, ctx) { if (this.state === 'carry') return; super.onStomp(player, ctx); }
  onTouch() {}
  animate(dt) { const f = Math.sin(this.t * (this.state === 'dive' ? 6 : 9)) * 0.6; if (this.refs) for (const w of this.refs.wings) w.rotation.z = f * w.userData.side; if (this.refs?.eyes) this.eyeAnim(this.refs.eyes); this.rig.spin.rotation.x = this.state === 'dive' ? 0.5 : 0; }
}
export const pteroSnatcher = def('fern_ptero_snatcher', 'Ptero Snatcher', 'Circles overhead, swoops, grabs you and drops you somewhere else! Wriggle free with attack/jump (rank 3)', {
  size: [2.6, 0.9, 1.4], tags: ['flyer', 'pterosaur'],
  buildMesh: (part, kit) => rig(kit, 0.9, () => dino(kit, { color: FERN.clay, accent: 0xb8562a, wingColor: 0xe8955a, belly: FERN.bone, r: 0.25, len: 0.35, legH: 0.15, legR: 0.04, head: 0.22, beak: true, snout: 0.3, crest: 1, tail: 0.2, wings: 1.1, eyes: 'angry' })),
  create: (p, c) => new PteroSnatcher(p, c) });

// ================================================================== 5. Tar Blob (splits)
class TarBlob extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8, rank: 1, runSpeed: 1.6, contactDamage: 1, stompable: true, hp: 1 }); this.small = !!this.props.small; this.hop = 0; }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    if (d < 9) { this.turnToPlayer(3, dt); if (!this.ledgeAhead(0.3)) this.walk(this.runSpeed * (this.small ? 1.6 : 1)); else this.stopH(dt); } else this.stopH(dt);
    // touching the player: sticky slow
    if (d < this.body.radius + 0.8) { const p = this.plr(); try { p?.addExternalVelocity?.({ x: -(p.vel?.x ?? 0) * 0.5, y: 0, z: -(p.vel?.z ?? 0) * 0.5 }); } catch (e) {} }
  }
  onStomp(player, ctx) {
    if (this.tamed) return;
    this.bouncePlayer(9);
    if (!this.small) { for (const s of [-1, 1]) { const e = ctx.spawn?.('fern_tar_blob', { pos: [this.pos.x + s * 0.7, this.pos.y + 0.3, this.pos.z], props: { small: true }, scale: [0.55, 0.55, 0.55] }); if (e?.body) { e.body.vel.set(s * 4, 6, 0); } } }
    this.die('squash', { kind: 'stomp' });
  }
  animate(dt) { const s = 1 + Math.sin(this.t * 5) * 0.06; this.rig.inner.scale.set(1 / s, s, 1 / s); }
}
export const tarBlob = def('fern_tar_blob', 'Tar Blob', 'Sticky tar glob that slows you; stomp it and it splits in two (rank 1)', {
  size: [1, 0.9, 1], tags: ['blob', 'tar'], props: { small: { type: 'bool', label: 'Small', default: false } },
  buildMesh: (part, kit) => rig(kit, 0.9, (F) => { const g = kit.group(); g.add(kit.blob(0.5, FERN.tar, { shininess: 80 }, 1, 0.8, 1)); for (const [x, y, z, r] of [[0.25, 0.55, 0.2, 0.12], [-0.3, 0.3, 0.1, 0.1], [0.05, 0.75, -0.15, 0.08]]) { const bb = kit.sphere(r, 0x463a55); bb.position.set(x, y, z); g.add(bb); } const e = F.eyes('round'); e.position.set(0, 0.5, 0.42); g.add(e); return { g, refs: { legs: [], arms: [], eyes: e } }; }),
  create: (p, c) => new TarBlob(p, c) });

// ================================================================== 6. Carnivine (eats props)
class Carnivine extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.8, rank: 3, runSpeed: 0, contactDamage: 1, stompable: false, hp: 2, gravity: 40 }); this.sleepT = 0; this.snapCd = 0; this.weak = { fire: 3, slash: 2 }; }
  think(dt, ctx) {
    this.stopH(dt, 60); if (this.stunT > 0) { this.stunT -= dt; return; }
    if (this.sleepT > 0) { this.sleepT -= dt; this.stompable = true; return; } this.stompable = false;
    if (this.snapCd > 0) this.snapCd -= dt;
    // gobble nearby physics props (thrown eggs, food, boulders, balls)
    const props = ctx.world?.entitiesInRadius?.(this.pos, 2.6, (e) => e.isProp && e.alive && !e.carriedBy) || [];
    if (props.length && this.snapCd <= 0) { const pr = props[0]; this.snapCd = 1; this.jawT = 0.4; this.fx('leaf', pr.pos.clone(), { count: 12 }); this.sfx('stomp', { pitch: 0.7 }); try { ctx.despawn(pr); } catch (e) {} this.sleepT = 4; this.stun(0); try { ctx.game?.toast?.('Carnivine is snoozing: stomp it!'); } catch (e) {} return; }
    const d = this.toPlayer(v1); this.turnToPlayer(3, dt);
    if (d < 2.6 && this.snapCd <= 0) { this.snapCd = 1.4; this.jawT = 0.35; this.sfx('stomp', { pitch: 1.3 }); if (d < 2.3) this.hurtPlayer(1); }
  }
  onTouch() { if (this.sleepT <= 0) this.hurtPlayer(1); }
  animate(dt) {
    const h = this.refs?.head; if (!h) return; const sl = this.sleepT > 0;
    this.jawT = Math.max(0, (this.jawT ?? 0) - dt);
    h.rotation.x = sl ? 0.9 : (this.jawT > 0 ? 0.6 : Math.sin(this.t * 2) * 0.15);
    h.position.y = sl ? 0.9 : 1.35 + Math.sin(this.t * 2.5) * 0.08;
    if (this.refs.jaw) this.refs.jaw.rotation.x = sl ? 0.05 : this.jawT > 0 ? -0.9 : -0.35 - Math.sin(this.t * 3) * 0.15;
  }
}
export const carnivine = def('fern_carnivine', 'Carnivine', 'Snapping jungle plant. Feed it a thrown prop and it falls asleep (stompable)', {
  size: [1.2, 2, 1.2], tags: ['plant'],
  buildMesh: (part, kit) => rig(kit, 2, (F) => {
    const g = kit.group(); g.add(frond(kit, 1.1, FERN.jungle, 7));
    const stem = kit.cyl(0.1, 0.16, 1.3, FERN.moss, 8); g.add(stem);
    const head = kit.group(); head.position.set(0, 1.35, 0.1); g.add(head);
    const top = kit.blob(0.38, FERN.berry, undefined, 1, 0.55, 1); top.position.y = 0; head.add(top);
    for (let i = 0; i < 6; i++) { const t = kit.cone(0.05, 0.14, FERN.bone, 5); t.rotation.x = Math.PI; t.position.set(-0.25 + i * 0.1, 0.02, 0.3); head.add(t); }
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const sp = kit.sphere(0.05, 0xfff0a0); sp.position.set(Math.sin(a) * 0.28, 0.33, Math.cos(a) * 0.28); head.add(sp); }
    const jaw = kit.group(); jaw.position.set(0, 0.02, -0.25); const jb = kit.blob(0.36, 0xa82c42, undefined, 1, 0.45, 1); jb.position.set(0, -0.3, 0.25); jaw.add(jb); for (let i = 0; i < 6; i++) { const t = kit.cone(0.05, 0.14, FERN.bone, 5); t.position.set(-0.25 + i * 0.1, -0.02, 0.55); jaw.add(t); } head.add(jaw);
    const e = F.eyes('angry'); e.scale.setScalar(0.8); e.position.set(0, 0.28, 0.3); head.add(e);
    return { g, refs: { legs: [], arms: [], head, jaw, eyes: e } };
  }),
  create: (p, c) => new Carnivine(p, c) });

// ================================================================== 7. Trilo-roller
class TriloRoller extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8, rank: 2, diet: 'plant', runSpeed: 2, contactDamage: 1, stompable: true, hp: 1 }); this.rollDir = new THREE.Vector3(); }
  think(dt, ctx) {
    if (this.state !== 'roll' && this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    if (this.state === 'roll') {
      this.body.vel.x = this.rollDir.x * 10; this.body.vel.z = this.rollDir.z * 10; this.rig.spin.rotation.x += dt * 14;
      const w = this.wallHit(dt); if (w) { const dn = this.rollDir.dot(w); this.rollDir.addScaledVector(w, -2 * dn); this.sfx('bounce'); this.poke(-0.4); }
      if (this.stateT > 2.5) { this.setState('uncurl'); this.rig.spin.rotation.x = 0; }
      return;
    }
    if (this.state === 'curl') { this.stopH(dt); this.rig.spin.rotation.x += dt * 8; if (this.stateT > 0.5) { this.setState('roll'); this.rollDir.copy(v1); this.sfx('whoosh'); } return; }
    if (this.state === 'uncurl') { this.stopH(dt); if (this.stateT > 1.4) this.setState('walk'); return; }
    if (d < 8 && this.stateT > 1) { this.setState('curl'); this.turnToPlayer(20, 1); this.showAlert(); return; }
    this.turnToward(this.homeYaw + Math.sin(this.t * 0.4) * 2, 2, dt); this.walk(1.2);
  }
  onStomp(player, ctx) { if (this.state === 'roll' || this.state === 'curl') { this.bouncePlayer(12); this.poke(-0.5); this.sfx('clang'); return; } super.onStomp(player, ctx); }
  onTouch() { if (!this.tamed && this.stunT <= 0) this.hurtPlayer(1, this.state === 'roll' ? 1.6 : 1); }
  animate(dt) { const c = this.state === 'roll' || this.state === 'curl'; if (this.refs?.curl) { this.refs.curl.scale.setScalar(c ? 1 : 0.001); this.refs.open.visible = !c; } }
}
export const triloRoller = def('fern_trilo_roller', 'Trilo-roller', 'Armoured bug that curls into a ball and bowls at you; stomp it when it uncurls', {
  size: [1, 0.9, 1.2], tags: ['bug', 'roller'],
  buildMesh: (part, kit) => rig(kit, 0.9, (F) => {
    const g = kit.group(); const open = kit.group(); g.add(open);
    for (let i = 0; i < 5; i++) { const s = kit.blob(0.42 - Math.abs(i - 2) * 0.06, i % 2 ? FERN.stone : 0xc4b494, undefined, 1.1, 0.6, 0.45); s.position.set(0, 0.08, -0.5 + i * 0.24); open.add(s); }
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const l = kit.cyl(0.03, 0.03, 0.2, FERN.stoneDark, 5); l.position.set(sx * 0.4, 0, -0.25 + i * 0.25); l.rotation.z = sx * 0.6; open.add(l); }
    const e = F.eyes('round'); e.scale.setScalar(0.7); e.position.set(0, 0.35, 0.55); open.add(e);
    const curl = kit.group(); const ball = kit.blob(0.45, 0xc4b494, undefined, 1, 1, 1); ball.position.y = -0.45; curl.add(ball);
    for (let i = 0; i < 4; i++) { const b = kit.torus(0.43, 0.04, FERN.stoneDark); b.rotation.y = (i / 4) * Math.PI; b.position.y = -0.47; curl.add(b); }
    curl.position.y = 0.45; curl.scale.setScalar(0.001); g.add(curl);
    return { g, refs: { legs: [], arms: [], curl, open, eyes: e } };
  }),
  create: (p, c) => new TriloRoller(p, c) });

// ================================================================== 8. Tribal Mask (floating spirit, shoots darts; hit from behind)
class TribalMask extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.2, rank: null, runSpeed: 3, contactDamage: 1, stompable: true, hp: 2, gravity: 0 }); this.cd = 2; this.flightHeight = 1; this.resist = { pierce: 0.5 }; }
  think(dt, ctx) {
    if (this.stunT > 0) { this.stunT -= dt; this.body.vel.set(0, -1, 0); return; }
    const d = this.toPlayer(v1); this.body.vel.y = ((this.home.y + this.flightHeight) + Math.sin(this.t * 2) * 0.3 - this.pos.y) * 3;
    if (d < 12) {
      this.turnToPlayer(2.5, dt);
      if (d > 5) this.walk(1.5); else if (d < 3) this.walk(-1.5); else this.stopH(dt);
      if ((this.cd -= dt) <= 0) { this.cd = 2; this.poke(0.4); const f = this.center(); this.sfx('whistle', { pitch: 1.8 }); for (const a of [-0.2, 0, 0.2]) ctx.combat?.fire('fern_dart', { from: f, dir: v2.set(Math.sin(this.yaw + a), 0, Math.cos(this.yaw + a)), owner: this }); }
    } else { this.stopH(dt); this.turnToward(this.yaw + dt, 1, dt); }
  }
  onHit(hit, ctx) {
    // only the back of the mask is vulnerable (or lethal kinds / stomps)
    const dir = hit?.dir; if (dir?.isVector3 && !['stomp', 'pound', 'star', 'explosion', 'fire', 'magic'].includes(hit.kind)) { const f = fwd(this.yaw, v2); if (f.x * dir.x + f.z * dir.z < -0.2) { this.poke(-0.3); this.sfx('clang'); this.fx('sparkle', this.center(), { count: 4 }); return; } }
    super.onHit(hit, ctx);
  }
  animate(dt) { this.rig.spin.rotation.z = Math.sin(this.t * 1.5) * 0.12; }
}
export const tribalMask = def('fern_tribal_mask', 'Tribal Mask', 'Floating temple mask that fires dart fans; its painted face blocks hits, so strike from behind or above', {
  size: [1.2, 1.6, 0.6], tags: ['temple', 'spirit', 'shooter'],
  buildMesh: (part, kit) => rig(kit, 1.4, (F) => {
    const g = kit.group();
    const face = kit.roundedBox(0.9, 1.2, 0.3, 0.14, FERN.clay); face.position.y = 0.1; g.add(face);
    const back = kit.roundedBox(0.8, 1.05, 0.12, 0.05, FERN.mud); back.position.set(0, 0.17, -0.18); g.add(back);
    for (const sx of [-1, 1]) { const st = kit.box(0.08, 0.5, 0.04, FERN.bone); st.position.set(sx * 0.3, 0.75, 0.16); g.add(st); const eye = kit.roundedBox(0.24, 0.14, 0.06, 0.03, FERN.lava, { emissive: FERN.lava }); eye.position.set(sx * 0.2, 0.75, 0.16); g.add(eye); }
    const mouth = kit.roundedBox(0.5, 0.18, 0.06, 0.04, FERN.tar); mouth.position.set(0, 0.35, 0.16); g.add(mouth);
    for (let i = 0; i < 4; i++) { const t = kit.box(0.08, 0.1, 0.07, FERN.bone); t.position.set(-0.18 + i * 0.12, 0.43, 0.17); g.add(t); }
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; const fth = kit.roundedBox(0.12, 0.55, 0.04, 0.04, i % 2 ? FERN.leaf : FERN.amber); fth.position.set(Math.sin(a) * 0.45, 1.05 + Math.cos(a) * 0.2, -0.05); fth.rotation.z = -a; g.add(fth); }
    return { g, refs: { legs: [], arms: [] } };
  }),
  create: (p, c) => new TribalMask(p, c) });

// ================================================================== 9. Boulder Beetle (pushes a boulder)
class BoulderBeetle extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.85, height: 1.4, rank: 2, diet: 'plant', runSpeed: 2.5, contactDamage: 1, stompable: true, hp: 1 }); this.roll = 0; }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    if (d < 10) { this.turnToPlayer(1.6, dt); this.walk(this.runSpeed * this.speedMul * (this.ledgeAhead(1.4) ? 0 : 1)); } else { this.turnToward(this.homeYaw + Math.sin(this.t * 0.3) * 1.5, 1, dt); this.walk(1); }
    this.roll += Math.hypot(this.body.vel.x, this.body.vel.z) * dt / 0.55;
    // the boulder in front hurts
    const f = fwd(this.yaw, v2); const bx = this.pos.x + f.x * 0.9, bz = this.pos.z + f.z * 0.9; const p = this.plr();
    if (p && !this.tamed && Math.hypot(p.pos.x - bx, p.pos.z - bz) < 0.95 && p.pos.y < this.pos.y + 1.1) this.hurtPlayer(1, 1.4);
  }
  onTouch(player) { /* the beetle itself is harmless from behind */ if (this.tamed) return; const f = fwd(this.yaw, v2); const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z; if (f.x * dx + f.z * dz > 0.2) this.hurtPlayer(1); }
  animate(dt) { if (this.refs?.boulder) this.refs.boulder.rotation.x = this.roll; this.gait(dt, { rate: 14, amp: 0.4 }); }
}
export const boulderBeetle = def('fern_boulder_beetle', 'Boulder Beetle', 'Beetle that rolls a huge boulder at you; hop on its shell from behind', {
  size: [1.4, 1.5, 2.4], tags: ['bug', 'boulder'],
  buildMesh: (part, kit) => rig(kit, 1.4, (F) => {
    const g = kit.group(); const legs = [];
    const shell = kit.blob(0.5, FERN.purple, { shininess: 90 }, 1, 0.7, 1.1); shell.position.set(0, 0.25, -0.35); g.add(shell);
    const line = kit.box(0.04, 0.05, 1.0, 0x5a2f8a); line.position.set(0, 0.95, -0.35); g.add(line);
    const head = kit.blob(0.22, 0x3a2050, undefined, 1, 0.8, 1); head.position.set(0, 0.35, 0.2); g.add(head);
    const e = F.eyes('round'); e.scale.setScalar(0.6); e.position.set(0, 0.55, 0.38); g.add(e);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const lp = kit.group(); lp.position.set(sx * 0.42, 0.4, -0.6 + i * 0.3); const l = kit.cyl(0.035, 0.03, 0.42, 0x3a2050, 5); l.position.y = -0.42; l.rotation.z = sx * 0.4; lp.add(l); lp.userData.phase = (i + (sx > 0 ? 1 : 0)) % 2 ? Math.PI : 0; g.add(lp); legs.push(lp); }
    const boulder = kit.group(); boulder.position.set(0, 0.6, 0.95); const bm = kit.blob(0.6, FERN.stone, undefined, 1, 1, 1); bm.position.y = -0.6; boulder.add(bm);
    for (const [x, y, z] of [[0.3, 0.2, 0.3], [-0.3, -0.2, 0.35], [0.1, 0.4, -0.4]]) { const c = kit.sphere(0.1, FERN.stoneDark); c.position.set(x, y - 0.1, z); boulder.add(c); }
    g.add(boulder);
    return { g, refs: { legs, arms: [], boulder, eyes: e } };
  }),
  create: (p, c) => new BoulderBeetle(p, c) });

// ================================================================== 10. Sabre Cub
class SabreCub extends FernBeast {
  _untell() { this._tell = false; if (this.rageT > 0) { this.glowColor.setHex(0xff3a1a); this.glow = 0.5; } else this.glow = 0; }
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.8, rank: 2, diet: 'meat', hunts: true, runSpeed: 5, contactDamage: 1, stompable: true, hp: 1 }); this.tameNeed = 1; this.cd = 1; }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    if (this.state === 'pounce') { if (this.body.grounded && this.stateT > 0.2) this.setState('play'); return; }
    if (d < 8) {
      this.turnToPlayer(6, dt);
      const crouch = this.cd < 0.35 && d < 5; // telegraph: stops, crouches and glows before the pounce
      if (crouch) { if (!this._tell) { this._tell = true; this.poke(-0.5); } this.glowColor.setHex(0xffd0a0); this.glow = 0.6; } else if (this._tell) { this._tell = false; this._untell(); }
      if (d > 2.5 && !crouch) this.walk(this.runSpeed * this.speedMul); else this.stopH(dt);
      if ((this.cd -= dt) <= 0 && d < 5 && this.body.grounded) { this.cd = 2; this._tell = false; this._untell(); this.body.vel.set(v1.x * 7, 9, v1.z * 7); this.body.grounded = false; this.setState('pounce'); this.sfx('roar', { pitch: 2.6, volume: 0.35 }); }
    } else { this.stopH(dt); if (rand() < dt * 0.3) this.poke(0.4); }
  }
  animate(dt) { this.gait(dt, { rate: 14 }); this.rig.spin.rotation.x = this.state === 'pounce' ? -0.3 : 0; }
}
export const sabreCub = def('fern_sabre_cub', 'Sabre Cub', 'Fluffy sabre-tooth kitten that pounces; one chunk of meat makes it your pal', {
  size: [0.8, 0.9, 1.2], tags: ['cat', 'cute'],
  buildMesh: (part, kit) => rig(kit, 0.9, () => {
    const r = dino(kit, { color: FERN.amber, belly: 0xfff0d0, accent: FERN.clay, r: 0.3, len: 0.36, legH: 0.25, head: 0.26, snout: 0.12, tail: 0.5, tailR: 0.25, tailLift: 0.6, ears: true, teeth: false, eyes: 'round' });
    for (const sx of [-1, 1]) { const f = kit.cone(0.04, 0.22, FERN.bone, 6); f.rotation.x = Math.PI; f.position.set(sx * 0.09, -0.15, 0.3); r.refs.head.add(f); }
    for (let i = 0; i < 3; i++) { const s = kit.box(0.5, 0.04, 0.06, FERN.clayDark); s.position.set(0, 0.55, -0.2 + i * 0.2); r.g.add(s); }
    return r;
  }),
  create: (p, c) => new SabreCub(p, c) });

// ================================================================== 11. Ankylo Basher (armour; flip with geyser/pound/explosion)
class AnkyloBasher extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.2, rank: 4, diet: 'plant', runSpeed: 2, contactDamage: 1, stompable: false, hp: 3 }); this.flipT = 0; this.swingCd = 0; }
  flip(t = 4) { if (this.dying) return; this.flipT = t; this.stompable = true; this.body.vel.y = 9; this.body.grounded = false; this.sfx('kick'); this.fx('dust', this.pos, { count: 12 }); this.poke(0.6); }
  think(dt, ctx) {
    if (this.flipT > 0) { this.flipT -= dt; this.stopH(dt); this.rig.spin.rotation.z += (Math.PI - this.rig.spin.rotation.z) * Math.min(1, dt * 10); if (this.flipT <= 0) { this.stompable = false; this.body.vel.y = 7; } return; }
    this.rig.spin.rotation.z += (0 - this.rig.spin.rotation.z) * Math.min(1, dt * 8);
    if (this.pecking(dt, ctx)) return;
    if (this.swingCd > 0) this.swingCd -= dt;
    const d = this.toPlayer(v1);
    if (this.state === 'swing') { this.stopH(dt); const k = this.stateT / 0.7; this.yaw += dt * 9 * (k < 1 ? 1 : 0); if (k > 0.25 && k < 0.85 && d < 3.2 && !this.tamed) this.hurtPlayer(1, 2); if (this.stateT > 0.9) { this.setState('walk'); this.swingCd = 2; } return; }
    if (d < 3 && this.swingCd <= 0) { this.setState('swing'); this.sfx('whoosh', { pitch: 0.6 }); return; }
    if (d < 10) { this.turnToPlayer(1.5, dt); if (!this.ledgeAhead(0.8)) this.walk(this.runSpeed * this.speedMul); else this.stopH(dt); } else { this.stopH(dt); }
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    if (this.flipT > 0) { if (hit?.kind === 'stomp' || hit?.kind === 'pound') { this.hp = 0; this.die('squash', hit); return; } return super.onHit({ ...hit, damage: Math.max(1, hit?.damage ?? 1) }, ctx); }
    if (['pound', 'explosion', 'water', 'ball'].includes(hit?.kind) || hit?.flip) { this.flip(); return; }
    if (hit?.kind === 'star') return super.onHit(hit, ctx);
    this.poke(-0.2); this.sfx('clang'); this.fx('sparkle', this.center(), { count: 5, color: 0xffffff });
  }
  onStomp(player, ctx) { if (this.flipT > 0) return super.onStomp(player, ctx); this.hurtPlayer(1, 1.2); this.bouncePlayer(10); }
  onTouch() { if (this.flipT <= 0 && !this.tamed && this.fearT <= 0) this.hurtPlayer(1); }
  animate(dt) { this.gait(dt, { rate: 7, amp: 0.4 }); if (this.refs?.tail && this.state === 'swing') this.refs.tail.rotation.y = Math.sin(this.stateT * 12) * 0.9; if (this.flipT > 0 && this.refs) for (const l of this.refs.legs) l.rotation.x = Math.sin(this.t * 20 + l.userData.phase) * 0.6; }
}
export const ankyloBasher = def('fern_ankylo_basher', 'Ankylo Basher', 'Armoured tank with a club tail. Weapons bounce off: flip it with a geyser, ground pound, bomb or thrown prop, then stomp its belly (rank 4)', {
  size: [1.9, 1.3, 2.8], tier: 1, tags: ['armour', 'tank'],
  buildMesh: (part, kit) => rig(kit, 1.3, () => dino(kit, { color: 0x8a7a4a, shell: 0x6b5a3a, accent: FERN.clay, belly: FERN.sand, r: 0.75, len: 1.0, sy: 0.6, legH: 0.35, legR: 0.14, head: 0.32, snout: 0.15, tail: 1.2, club: true, eyes: 'angry', teeth: false })),
  create: (p, c) => new AnkyloBasher(p, c) });

// ================================================================== 12. Quicksand Maw (antlion pit)
class QuicksandMaw extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1, rank: null, runSpeed: 0, contactDamage: 0, stompable: true, hp: 2, gravity: 0 }); this.noPhysics = true; this.pitR = 3 * this.sc; this.rise = 0; this.cd = 0; }
  think(dt, ctx) {
    const p = this.plr(); if (this.cd > 0) this.cd -= dt;
    let pull = false;
    if (p && !p.mounted) { const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < this.pitR && Math.abs(p.pos.y - this.pos.y) < 1.2) { pull = true; const k = (1 - d / this.pitR) * 3 + 1.2; try { p.addExternalVelocity?.({ x: (dx / (d || 1)) * k, y: 0, z: (dz / (d || 1)) * k }); } catch (e) {} if (d < 1.2 && this.cd <= 0) { this.cd = 1.5; this.jawT = 0.5; this.hurtPlayer(1, 1.6); this.sfx('stomp', { pitch: 0.7 }); } } }
    // thrown props sink into the maw (and stun it)
    const pr = ctx.world?.entitiesInRadius?.(this.pos, 1.2, (e) => e.isProp && e.alive && !e.carriedBy) || [];
    if (pr.length && this.stunT <= 0) { try { ctx.despawn(pr[0]); } catch (e) {} this.stun(3); this.fx('dust', this.pos, { count: 14 }); this.sfx('stomp'); }
    if (this.stunT > 0) this.stunT -= dt;
    const want = this.stunT > 0 ? 1 : pull ? 0.6 : 0; this.rise += (want - this.rise) * Math.min(1, dt * 4);
    this.stompable = this.rise > 0.5; this.diveable = this.rise > 0.3;
  }
  onTouch() {}
  animate(dt) { this.jawT = Math.max(0, (this.jawT ?? 0) - dt); const r = this.refs; if (!r) return; r.head.position.y = -0.8 + this.rise * 0.9 + (this.jawT > 0 ? 0.3 : 0); r.jaw.rotation.x = this.jawT > 0 ? -0.8 : -0.2 - Math.sin(this.t * 4) * 0.1; if (r.swirl) r.swirl.rotation.y += dt * 1.6; }
}
export const quicksandMaw = def('fern_quicksand_maw', 'Quicksand Maw', 'Sandy pit that drags you to its snapping mouth. Throw a prop in to stun it, then stomp', {
  size: [6, 0.6, 6], tier: 1, tags: ['pit', 'trap', 'sand'],
  buildMesh: (part, kit) => rig(kit, 0.6, (F) => {
    const g = kit.group(); const pit = kit.disc(3, 0.06, FERN.sand); g.add(pit);
    const swirl = kit.group(); for (let i = 0; i < 3; i++) { const t = kit.torus(0.8 + i * 0.7, 0.05, 0xc9a86a); t.geometry.translate(0, -(0.8 + i * 0.7 + 0.05), 0); t.rotation.x = Math.PI / 2; t.position.y = 0.05; swirl.add(t); } g.add(swirl);
    const head = kit.group(); head.position.y = -0.8; g.add(head);
    const top = kit.blob(0.55, 0x7a5a3a, undefined, 1, 0.5, 1); top.position.y = 0.2; head.add(top);
    for (const sx of [-1, 1]) { const m = kit.cone(0.08, 0.6, FERN.bone, 6); m.position.set(sx * 0.35, 0.5, 0.25); m.rotation.z = -sx * 0.5; head.add(m); }
    const jaw = kit.group(); jaw.position.set(0, 0.3, 0.1); const jb = kit.blob(0.5, 0x5a3a2a, undefined, 1, 0.4, 1); jb.position.y = -0.1; jaw.add(jb); head.add(jaw);
    const e = F.eyes('angry'); e.scale.setScalar(0.7); e.position.set(0, 0.6, 0.4); head.add(e);
    return { g, refs: { legs: [], arms: [], head, jaw, swirl, eyes: e } };
  }),
  create: (p, c) => new QuicksandMaw(p, c) });

// ================================================================== 13. Egg Thief
class EggThief extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.8, rank: 1, diet: 'egg', runSpeed: 5.5, contactDamage: 0, stompable: true, hp: 1 }); this.diet = null; this.has = false; this.scan = 0; this.egg = null; }
  think(dt, ctx) {
    if (this.stunT > 0 || this.fearT > 0 || this.tamed) { if (this.pecking(dt, ctx)) return; }
    if (this.has) { // flee from the player
      const d = this.toPlayer(v1); this.turnToward(yawOf(-v1.x, -v1.z), 6, dt); if (!this.ledgeAhead(0.5) && d < 14) this.walk(this.runSpeed); else this.stopH(dt); return; }
    if ((this.scan -= dt) <= 0) { this.scan = 0.5; const list = ctx.world?.entitiesInRadius?.(this.pos, 14, (e) => (e.isProp && e.rec?.id === 'fern_dino_egg' && !e.carriedBy) || (e.fernNest && e.eggs > 0)) || []; this.egg = list[0] ?? null; }
    const eg = this.egg;
    if (eg && eg.alive !== false) {
      v1.set(eg.pos.x - this.pos.x, 0, eg.pos.z - this.pos.z); const d = v1.length(); this.turnToward(yawOf(v1.x, v1.z), 7, dt);
      if (d > 0.9) { if (!this.ledgeAhead(0.4)) this.walk(this.runSpeed); else this.stopH(dt); }
      else { if (eg.fernNest) eg.takeEgg?.(); else { try { ctx.despawn(eg); } catch (e) {} } this.has = true; this.egg = null; this.showAlert(); this.sfx('coin', { pitch: 0.6 }); try { ctx.game?.toast?.('An Egg Thief grabbed an egg! Catch it!'); } catch (e) {} }
    } else { this.stopH(dt); this.turnToward(this.yaw + 1, 1.5, dt); }
  }
  die(style, hit) { if (this.has && !this.dying) { this.has = false; try { this.ctx.spawn?.('fern_dino_egg', { pos: [this.pos.x, this.pos.y + 0.6, this.pos.z], vel: [0, 5, 0] }); } catch (e) {} } super.die(style, hit); }
  onTouch(player) { if (!this.tamed && this.has) { this.die('launch', { kind: 'dive', from: player }); } }
  animate(dt) { this.gait(dt, { rate: 18 }); if (this.refs?.egg) this.refs.egg.visible = this.has; }
}
export const eggThief = def('fern_egg_thief', 'Egg Thief', 'Sneaky little dino that steals dino eggs (from the ground or nests) and runs; catch it to get the egg back (rank 1)', {
  size: [0.7, 0.9, 1.1], tags: ['thief', 'egg'],
  buildMesh: (part, kit) => rig(kit, 0.9, () => { const r = dino(kit, { color: 0x6a8a9a, accent: FERN.amber, belly: FERN.bone, biped: true, r: 0.22, len: 0.3, legH: 0.32, head: 0.18, beak: true, snout: 0.15, crest: 1, tail: 0.55, eyes: 'slit' }); const egg = kit.blob(0.2, 0xf6efd8, undefined, 0.85, 1.15, 0.85); egg.position.set(0, 0.55, 0.38); egg.visible = false; r.g.add(egg); r.refs.egg = egg; return r; }),
  create: (p, c) => new EggThief(p, c) });

// ================================================================== 14. Compy (swarm member) + swarm nest
class Compy extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.22, height: 0.45, rank: 1, diet: 'meat', runSpeed: 5, contactDamage: 1, stompable: true, hp: 1 }); this.hopCd = rnd(0.2, 1); this.off = rnd(0, 6); }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    if (d < 12) { this.turnToward(yawOf(v1.x, v1.z) + Math.sin(this.t * 3 + this.off) * 0.6, 8, dt); if (!this.ledgeAhead(0.3)) this.walk(this.runSpeed); else this.stopH(dt); if ((this.hopCd -= dt) <= 0 && this.body.grounded) { this.hopCd = rnd(0.5, 1.2); this.body.vel.y = 5; } }
    else { this.stopH(dt); }
  }
  animate(dt) { this.gait(dt, { rate: 22 }); }
}
export const compy = def('fern_compy', 'Compy', 'Tiny chirpy dino; harmless alone, pesky in swarms (rank 1)', {
  size: [0.4, 0.5, 0.7], tags: ['swarm', 'tiny'],
  buildMesh: (part, kit) => rig(kit, 0.5, () => dino(kit, { color: FERN.lime, accent: FERN.clay, biped: true, r: 0.14, len: 0.18, legH: 0.2, head: 0.13, snout: 0.12, tail: 0.35, eyes: 'round', eyeScale: 0.3 })),
  create: (p, c) => new Compy(p, c) });

// ================================================================== 15. Lava Newt (leaves burning trail)
class LavaNewt extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.5, rank: 1, runSpeed: 3, contactDamage: 1, stompable: true, hp: 1 }); this.weak = { water: 3, ice: 3 }; this.trailT = 0; }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    if (d < 9) { this.turnToPlayer(3, dt); } else this.turnToward(this.homeYaw + Math.sin(this.t * 0.6) * 2.5, 2, dt);
    if (!this.ledgeAhead(0.3)) this.walk(this.runSpeed); else { this.stopH(dt); this.turnToward(this.yaw + Math.PI, 6, dt); }
    if ((this.trailT -= dt) <= 0) { this.trailT = 0.5; try { ctx.spawn?.('fern_ember_patch', { pos: [this.pos.x, this.pos.y, this.pos.z] }); } catch (e) {} }
  }
  onTouch() { if (!this.tamed) this.hurtPlayer(1); }
  animate(dt) { this.gait(dt, { rate: 16, amp: 0.8 }); this.rig.spin.rotation.y = Math.sin(this.t * 16) * 0.15; }
}
export const lavaNewt = def('fern_lava_newt', 'Lava Newt', 'Glowing newt that leaves a trail of burning embers (rank 1)', {
  size: [0.6, 0.5, 1.2], tags: ['lava', 'fire'],
  buildMesh: (part, kit) => rig(kit, 0.5, () => { const r = dino(kit, { color: 0x3a2a30, accent: FERN.lava, belly: FERN.lava, r: 0.2, len: 0.36, sy: 0.6, legH: 0.1, legR: 0.05, head: 0.17, snout: 0.1, tail: 0.6, tailR: 0.4, eyes: 'glow', teeth: false }); for (let i = 0; i < 4; i++) { const s = kit.sphere(0.06, FERN.lava, { emissive: FERN.lava }); s.position.set(0, 0.32, 0.25 - i * 0.18); r.g.add(s); } return r; }),
  create: (p, c) => new LavaNewt(p, c) });

// ember patch (hidden, spawned by newts & flint): short-lived fire hazard
import { Mech } from '../../parts/mech_util.js';
import { hazardVolume } from '../../collision/shapes.js';
class EmberPatch extends Mech { constructor(part, ctx) { super(part, ctx); this.life = 2.2; } step(dt) { this.life -= dt; const k = Math.max(0, Math.min(1, this.life)); this.object3D.scale.setScalar(0.2 + k * 0.8); if (this.life <= 0) this.destroy(); } douse() { this.life = Math.min(this.life, 0.1); } }
export const emberPatch = { id: 'fern_ember_patch', category: 'enemies', label: 'Ember Patch', hidden: true, size: [0.8, 0.2, 0.8], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => { const g = kit.group(); const d = kit.disc(0.4, 0.04, 0x3a2020); g.add(d); for (let i = 0; i < 3; i++) { const f = kit.cone(0.12, 0.35, FERN.lava, 6, { emissive: FERN.lava }); f.position.set(Math.cos(i * 2.1) * 0.18, 0.03, Math.sin(i * 2.1) * 0.18); f.castShadow = false; g.add(f); } return g; },
  colliders: () => [hazardVolume(0.7, 0.4, 0.7, 'fire')], create: (p, c) => new EmberPatch(p, c) };

// ================================================================== 16. Dimetro Sail (sun-charged fire spit)
class DimetroSail extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.2, rank: 3, diet: 'meat', runSpeed: 2, contactDamage: 1, stompable: true, hp: 2 }); this.charge = 0; this.weak = { water: 2 }; }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    if (d < 12) {
      this.turnToPlayer(2.5, dt); this.stopH(dt); this.charge += dt * 0.6 * this.speedMul; this.glowColor.setHex(0xff7a1a); this.glow = Math.min(0.8, this.charge * 0.8);
      if (this.charge >= 1) { this.charge = 0; this.glow = 0; this.setState('fire'); }
    } else { this.charge = Math.max(0, this.charge - dt); this.glow = 0; this.turnToward(this.homeYaw + Math.sin(this.t * 0.4), 1, dt); this.walk(0.8); }
    if (this.state === 'fire') { const n = Math.floor(this.stateT / 0.25); if (n > (this._shot ?? -1) && n < 3) { this._shot = n; this.chomp(); const f = this.center().addScaledVector(fwd(this.yaw, v2), 0.9); ctx.combat?.fire('fern_fire_spit', { from: f, dir: v2.set(Math.sin(this.yaw + (n - 1) * 0.18), 0, Math.cos(this.yaw + (n - 1) * 0.18)), owner: this }); this.sfx('fire'); } if (this.stateT > 1) { this.setState('idle'); this._shot = -1; } }
  }
  animate(dt) { this.gait(dt, { rate: 8 }); if (this.refs?.sail) this.refs.sail.scale.y = 1 + this.charge * 0.15; }
}
export const dimetroSail = def('fern_dimetro_sail', 'Dimetro Sail', 'Sail-backed lizard: soaks up sun until its sail glows, then spits a fan of fire (rank 3)', {
  size: [1.2, 1.7, 2.4], tier: 1, tags: ['fire', 'sail'],
  buildMesh: (part, kit) => rig(kit, 1.6, () => dino(kit, { color: 0x4a7a6a, accent: FERN.clay, belly: FERN.sand, r: 0.45, len: 0.8, sy: 0.65, legH: 0.3, legR: 0.08, head: 0.3, snout: 0.3, tail: 1.1, sail: true, eyes: 'angry', claws: true })),
  create: (p, c) => new DimetroSail(p, c) });

// ================================================================== 17. Moss Sloth (drops from the canopy)
class MossSloth extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.2, rank: 3, diet: 'plant', runSpeed: 1.2, contactDamage: 1, stompable: true, hp: 2, gravity: 0 }); this.hanging = true; this.setState('hang'); }
  think(dt, ctx) {
    if (this.hanging) { this.body.vel.set(0, 0, 0); const p = this.plr(); if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.6 && p.pos.y < this.pos.y) { this.hanging = false; this.gravity = 40; this.setState('drop'); this.sfx('whoosh', { pitch: 0.6 }); this.showAlert(); } return; }
    if (this.state === 'drop') { if (this.body.grounded) { this.setState('walk'); this.shake(0.25, 200); this.fx('leaf', this.center(), { count: 16 }); this.fx('dust', this.pos, { count: 10 }); this.poke(-0.6); } return; }
    if (this.pecking(dt, ctx)) return;
    if (this.toPlayer(v1) < 8) { this.turnToPlayer(1.2, dt); this.walk(this.runSpeed); } else this.stopH(dt);
  }
  onTouch() { if (!this.tamed) this.hurtPlayer(this.state === 'drop' ? 1 : 1); }
  animate(dt) { this.gait(dt, { rate: 4, amp: 0.4 }); this.rig.spin.rotation.z = this.hanging ? Math.PI + Math.sin(this.t * 1.2) * 0.1 : 0; }
}
export const mossSloth = def('fern_moss_sloth', 'Moss Sloth', 'Hangs hidden in the canopy and drops on whoever walks underneath. Place it up high', {
  size: [1.2, 1.3, 1.4], tier: 1, tags: ['ambush', 'canopy'],
  buildMesh: (part, kit) => rig(kit, 1.3, () => { const r = dino(kit, { color: 0x7a6a4a, fur: FERN.moss, accent: FERN.leaf, belly: 0xb8a070, r: 0.5, len: 0.5, sy: 0.9, legH: 0.3, legR: 0.1, head: 0.3, snout: 0.08, tail: 0.2, teeth: false, eyes: 'button', claws: true }); r.g.add(frond(kit, 0.6, FERN.leaf, 5).translateY(1.2)); return r; }),
  create: (p, c) => new MossSloth(p, c) });

// ================================================================== 18. Terror Bird Sprinter
class TerrorBird extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, rank: 3, diet: 'meat', hunts: true, runSpeed: 5, contactDamage: 1, stompable: true, hp: 2 }); this.dashDir = new THREE.Vector3(); }
  think(dt, ctx) {
    if (this.pecking(dt, ctx)) return;
    const d = this.toPlayer(v1);
    switch (this.state) {
      case 'dash': this.walk(15); if (this.stateT > 0.9 || this.ledgeAhead(1.5) || this.wallHit(dt)) { this.setState('skid'); this.fx('dust', this.pos, { count: 8 }); } break;
      case 'skid': this.stopH(dt, 20); if (this.stateT > 0.8) this.setState('idle'); break;
      case 'scratch': this.stopH(dt); this.turnToPlayer(5, dt); if (this.stateT > 0.6) { this.setState('dash'); this.sfx('whoosh'); } break;
      default: this.stopH(dt); if (d < 14) { this.turnToPlayer(4, dt); if (this.stateT > 0.8) { this.setState('scratch'); this.showAlert(); } }
    }
  }
  onTouch() { if (!this.tamed) this.hurtPlayer(1, this.state === 'dash' ? 2 : 1); }
  animate(dt) { this.gait(dt, { rate: this.state === 'dash' ? 26 : 10, amp: 0.9 }); this.rig.spin.rotation.x = this.state === 'dash' ? 0.35 : 0; }
}
export const terrorBird = def('fern_terror_bird', 'Terror Bird', 'Huge-beaked flightless bird: scratches the dirt, then sprints in a straight line (rank 3)', {
  size: [1, 2, 1.4], tier: 1, tags: ['bird', 'runner'],
  buildMesh: (part, kit) => rig(kit, 1.9, () => { const r = dino(kit, { color: 0x3a5a8a, accent: FERN.amber, belly: FERN.bone, biped: true, r: 0.38, len: 0.42, legH: 0.85, legR: 0.07, neck: 0.4, neckTilt: 0.2, head: 0.28, beak: true, snout: 0.35, crest: 2, tail: 0.3, tailR: 0.8, eyes: 'angry', arms: false, claws: true }); return r; }),
  create: (p, c) => new TerrorBird(p, c) });

// ================================================================== MB: Stegoshield (mini-boss)
class Stegoshield extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 2, rank: 4, runSpeed: 2.5, contactDamage: 1, stompable: false, hp: 5 }); this.isMiniBoss = true; this.cd = 2; }
  think(dt, ctx) {
    if (this.stunT > 0) { this.stunT -= dt; this.stopH(dt); this.stompable = true; if (this.stunT <= 0 && this.rig.dizzy) this.rig.dizzy.visible = false; return; }
    this.stompable = false;
    if (this.fearT > 0) this.fearT = 0; // fearless
    const d = this.toPlayer(v1);
    const fv = fwd(this.yaw, v2); const behind = fv.x * v1.x + fv.z * v1.z < -0.3;
    switch (this.state) {
      case 'charge': this.walk(10 * this.speedMul); if (this.stateT > 0.3 && this.wallHit(dt)) { this.stun(2.5); this.setState('idle'); this.shake(0.5, 300); this.sfx('stomp'); this.fx('star', this.center(), { count: 8 }); this.body.vel.set(-fv.x * 4, 5, -fv.z * 4); } else if (this.stateT > 1.5 || this.ledgeAhead(1)) this.setState('idle'); break;
      case 'aim': this.stopH(dt); this.turnToPlayer(4, dt); this.glow = 0.4 + Math.sin(this.t * 25) * 0.3; if (this.stateT > 0.8) { this.glow = 0; this.setState('charge'); this.sfx('roar', { pitch: 0.8 }); } break;
      case 'sweep': this.stopH(dt); if (this.stateT > 0.2 && this.stateT < 0.6 && d < 3.6) this.hurtPlayer(1, 2.2); if (this.stateT > 0.9) this.setState('idle'); break;
      default:
        if (d < 3.4 && behind) { this.setState('sweep'); this.sfx('whoosh', { pitch: 0.5 }); break; }
        this.turnToPlayer(1.8 * this.speedMul, dt); if (d > 4 && d < 16) this.walk(this.runSpeed); else this.stopH(dt);
        if ((this.cd -= dt) <= 0 && d < 14) { this.cd = 3.2 - (5 - this.hp) * 0.3; this.setState('aim'); this.showAlert(); }
    }
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead || this.invuln > 0) return;
    if (this.stunT <= 0 && hit?.kind !== 'star') {
      const dir = hit?.dir; const f = fwd(this.yaw, v2);
      const front = dir?.isVector3 ? f.x * dir.x + f.z * dir.z < -0.4 : true;
      if (front || hit?.kind === 'stomp') { this.poke(-0.2); this.sfx('clang'); this.fx('sparkle', this.center(), { count: 6, color: 0xffffff }); return; }
    }
    if (hit?.kind === 'pound' && this.stunT <= 0) { this.stun(2); return; }
    super.onHit({ ...hit, damage: Math.min(2, hit?.damage ?? 1), knock: 2 }, ctx);
    if (!this.dying) { this.invuln = 0.8; this.stunT = 0; this.cd = 0.8; this.sfx('roar', { pitch: 0.9 }); }
  }
  onStomp(player, ctx) { if (this.stunT > 0) { this.bouncePlayer(13); this.onHit({ kind: 'pound', damage: 1, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); this.stunT = 0; } else { this.bouncePlayer(12); this.hurtPlayer(1, 1); } }
  onTouch() { if (this.stunT <= 0) this.hurtPlayer(1, this.state === 'charge' ? 2.5 : 1); }
  onDeath() {
    const p = this.pos; try { for (let i = 0; i < 6; i++) this.ctx.spawn?.('fern_amber_coin', { pos: [p.x, p.y + 1.5, p.z], vel: [rnd(-4, 4), 8, rnd(-4, 4)] }); this.ctx.spawn?.('fern_idol', { pos: [p.x, p.y + 0.5, p.z], props: { pop: true } }); this.ctx.game?.toast?.('Stegoshield toppled! It dropped an idol.'); } catch (e) {}
  }
  animate(dt) { this.gait(dt, { rate: this.state === 'charge' ? 14 : 6, amp: 0.45 }); if (this.refs?.tail && this.state === 'sweep') this.refs.tail.rotation.y = Math.sin(this.stateT * 14) * 1.1; }
}
export const stegoshield = def('fern_stegoshield', 'Stegoshield', 'MINI-BOSS: plated stego that blocks with its armoured front and back. Bait its charge into a wall, then stomp or strike its flanks', {
  size: [2.4, 2.6, 3.6], tier: 2, tags: ['miniboss', 'boss', 'stego'],
  buildMesh: (part, kit) => rig(kit, 2.4, () => dino(kit, { color: 0x5a8a4a, accent: FERN.clay, belly: FERN.sand, r: 0.95, len: 1.25, sy: 0.75, legH: 0.6, legR: 0.2, head: 0.38, snout: 0.25, tail: 1.6, plates: 7, plateScale: 1.6, spikes: true, eyes: 'angry', teeth: false })),
  create: (p, c) => new Stegoshield(p, c) });

// ================================================================== BOSS: Grumblejaw the Thunder Monarch
export function crumbleNear(ctx, pos, r) { for (const e of ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isFernTile) || []) e.collapse?.(0.15 + rand() * 0.4); }
class Grumblejaw extends FernBeast {
  constructor(part, ctx) { super(part, ctx, { radius: 1.4, height: 3.6, rank: 5, runSpeed: 3.5, contactDamage: 1, stompable: false, hp: 6, stepHeight: 0.6 }); this.isBoss = true; this.maxHp = 6; this.cd = 2.5; this.seq = 0; this.setState('sleep'); this.target = new THREE.Vector3(); }
  get phase2() { return this.hp <= 3; }
  think(dt, ctx) {
    const d = this.toPlayer(v1); const b = this.body;
    if (this.stunT > 0) { this.stunT -= dt; this.stopH(dt); this.stompable = true; if (this.stunT <= 0) { this.stompable = false; if (this.rig.dizzy) this.rig.dizzy.visible = false; this.setState('roar'); } return; }
    this.fearT = 0;
    switch (this.state) {
      case 'sleep': this.stopH(dt); if (d < 16) { this.setState('roar'); try { ctx.game?.toast?.('Grumblejaw the Thunder Monarch awakens!'); ctx.events?.emit('boss', { entity: this, label: 'Grumblejaw the Thunder Monarch', hp: this.hp, maxHp: this.maxHp }); } catch (e) {} } break;
      case 'roar':
        this.stopH(dt); this.turnToPlayer(3, dt);
        if (this.stateT > 0.5 && !this._roared) { this._roared = true; this.jawT = 1; roar(ctx, this.pos, 5, 12, { owner: this, pitch: 0.55 }); const p = this.plr(); if (p && d < 9 && !p.mounted) { try { p.addExternalVelocity?.({ x: v1.x * 14, y: 0, z: v1.z * 14 }); } catch (e) {} } if (this.phase2) crumbleNear(ctx, this.pos, 9); }
        if (this.stateT > 1.4) { this._roared = false; this.setState('stalk'); }
        break;
      case 'stalk':
        this.turnToPlayer(2.2, dt); if (d > 5 && !this.ledgeAhead(1.4)) this.walk(this.runSpeed * (this.phase2 ? 1.4 : 1)); else this.stopH(dt);
        if ((this.cd -= dt) <= 0) {
          this.cd = this.phase2 ? 1.6 : 2.4; const pick = ['charge', 'leap', 'spit', d < 6 ? 'chomp' : 'charge'][this.seq++ % 4];
          this.setState(pick === 'charge' ? 'aim' : pick); this.showAlert();
        }
        break;
      case 'aim': this.stopH(dt); this.turnToPlayer(5, dt); this.rig.spin.rotation.x = -0.15; if (this.stateT > 0.7) { this.rig.spin.rotation.x = 0.1; this.setState('charge'); this.sfx('roar', { pitch: 0.5 }); } break;
      case 'charge': this.walk(13 * (this.phase2 ? 1.15 : 1)); this.shake(0.08, 60);
        if (this.stateT > 0.3 && this.wallHit(dt)) { this.rig.spin.rotation.x = 0; this.stun(this.phase2 ? 2.4 : 3); this.shake(0.7, 400); this.sfx('explode'); this.fx('star', this.center(), { count: 10 }); this.fx('debris', this.center(), { count: 10, color: FERN.stone }); b.vel.set(-Math.sin(this.yaw) * 5, 6, -Math.cos(this.yaw) * 5); crumbleNear(ctx, this.pos, 4); try { ctx.game?.toast?.('Grumblejaw is dazed: stomp its head!'); } catch (e) {} }
        else if (this.stateT > 1.8 || this.ledgeAhead(1.6)) { this.rig.spin.rotation.x = 0; this.setState('stalk'); }
        break;
      case 'leap':
        if (this.stateT < 0.5) { this.stopH(dt); this.poke(-0.04); const p = this.plr(); if (p) this.target.copy(p.pos); }
        else if (!this._jumped) { this._jumped = true; v2.set(this.target.x - this.pos.x, 0, this.target.z - this.pos.z); const dist = v2.length(); this.turnToward(yawOf(v2.x, v2.z), 50, 1); const curved=this.gravityFrame?.orbit;
          // Keep a ballistic leap inside the capture shell even on the convex side.
          const lift=curved?16:22,T=lift/20,span=curved?10:18;
          b.vel.set(v2.x/T,lift,v2.z/T);
          if(dist>span)b.vel.multiplyScalar(span/dist).setY(lift); b.grounded = false; this.sfx('jump', { pitch: 0.4 }); }
        else if (b.grounded && this.stateT > 0.7) { this._jumped = false; this.slam(ctx); this.setState('stalk'); }
        break;
      case 'spit':
        this.stopH(dt); this.turnToPlayer(4, dt); this.jawT = 0.2;
        { const n = Math.floor(this.stateT / 0.35); const shots = this.phase2 ? 5 : 3; if (n > (this._shot ?? -1) && n < shots) { this._shot = n; const p = this.plr(); if (p) { const from = this.center().setY(this.pos.y + 3.2).addScaledVector(fwd(this.yaw, v2), 1.6); const spread = (n - (shots - 1) / 2) * 1.6; const tp = v2.set(p.pos.x + Math.cos(this.yaw) * spread, p.pos.y, p.pos.z - Math.sin(this.yaw) * spread); ctx.combat?.fire('fern_lava_rock', { from, dir: aimUp(from, tp, 0.45 + Math.min(0.4, d * 0.02)), owner: this, speedMul: Math.min(1.5, 0.6 + d * 0.05) }); this.sfx('fire', { pitch: 0.6 }); } } }
        if (this.stateT > (this.phase2 ? 2 : 1.3)) { this._shot = -1; this.setState('stalk'); }
        break;
      case 'chomp': this.stopH(dt); this.turnToPlayer(6, dt); this.jawT = 0.3; if (this.stateT > 0.35 && this.stateT < 0.6 && d < 4) this.hurtPlayer(1, 2); if (this.stateT > 0.9) this.setState('stalk'); break;
      default: this.setState('stalk');
    }
  }
  slam(ctx) {
    this.shake(0.9, 500); this.sfx('pound'); this.sfx('explode', { pitch: 0.6 }); this.fx('ring', this.pos.clone().setY(this.pos.y + 0.2), { size: 6, color: 0xff7a1a }); this.fx('dust', this.pos, { count: 26, speed: 8 });
    crumbleNear(ctx, this.pos, this.phase2 ? 7 : 5);
    const p = this.plr(); if (p && p.grounded !== false && Math.abs(p.pos.y - this.pos.y) < 1 && p.pos.distanceTo(this.pos) < 6) this.hurtPlayer(1, 1.6);
    for (const e of this.nearbyActors(5)) if (!e.isBoss) e.onHit?.({ kind: 'explosion', from: this, dir: v2.copy(e.pos).sub(this.pos).setY(0).normalize().clone() }, ctx);
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead || this.invuln > 0) return;
    if (this.stunT <= 0) { if (hit?.kind === 'explosion' || hit?.kind === 'star') { this.hp -= 1; this.hurtFlash(); this.invuln = 1.2; this.sfx('roar', { pitch: 0.6 }); this.cd = 0.5; if (this.hp <= 0) this.die('launch', hit); this.bossEvt(); return; } this.poke(-0.1); this.sfx('clang', { pitch: 0.6 }); return; }
    this.hp -= Math.max(1, Math.min(2, hit?.damage ?? 1)); this.hurtFlash(0.8); this.invuln = 1; this.stunT = 0; this.rig.dizzy && (this.rig.dizzy.visible = false); this.stompable = false;
    this.sfx('roar', { pitch: 0.7 }); this.shake(0.4, 300); this.bossEvt();
    if (this.hp <= 0) { this.die('launch', hit); return; }
    if (this.hp === 3) { try { ctx.game?.toast?.('Grumblejaw is FURIOUS! The floor is crumbling!'); } catch (e) {} this.glowColor.setHex(0xff3a1a); this.glow = 0.35; }
    this.setState('roar');
  }
  bossEvt() { try { this.ctx.events?.emit('boss', { entity: this, label: 'Grumblejaw', hp: Math.max(0, this.hp), maxHp: this.maxHp }); } catch (e) {} }
  onStomp(player, ctx) { if (this.stunT > 0) { this.bouncePlayer(15); this.onHit({ kind: 'stomp', damage: 1, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); } else { this.bouncePlayer(13); this.poke(-0.1); } }
  onTouch() { if (this.stunT <= 0) this.hurtPlayer(1, this.state === 'charge' ? 2.5 : 1.3); }
  onDeath() {
    const p = this.pos.clone(), c = this.ctx;
    try {
      c.particles?.burst('confetti', p.clone().setY(p.y + 3), { count: 40 });
      const f=this.gravityFrame,g=c.worldRef?.gravity;
      if(f?.orbit){
        const foot=p.clone();
        if(g?.localVectors?.has(this.pos))foot.applyQuaternion(g.inFrame.q);
        const hit=markOnPlanet(f,foot.applyQuaternion(f.inv));
        const at=hit.pos.addScaledVector(hit.axis,.45);
        if(g?.inFrame)at.applyQuaternion(g.inFrame.inv);
        c.spawn?.('goal_star',{pos:at,props:{pop:true}});
      }else c.spawn?.('goal_star', { pos: [p.x, p.y + 1, p.z], props: { pop: true } });
      c.spawn?.('fern_monarch_mount', { pos: [p.x + 3, p.y + 0.5, p.z], yawRad: this.yaw });
      for (let i = 0; i < 10; i++) c.spawn?.('fern_amber_coin', { pos: [p.x, p.y + 2, p.z], vel: [rnd(-6, 6), 10, rnd(-6, 6)] });
      c.game?.toast?.('Grumblejaw is humbled... and offers you a ride!'); this.bossEvt();
    } catch (e) {}
  }
  animate(dt) {
    this.gait(dt, { rate: this.state === 'charge' ? 12 : 5, amp: 0.5 });
    if (this.refs?.jaw) { this.jawT = Math.max(0, (this.jawT ?? 0) - dt); this.refs.jaw.rotation.x = this.state === 'sleep' ? 0 : this.state === 'roar' || this.jawT > 0 ? 0.7 : this.refs.jaw.rotation.x; }
    if (this.state === 'sleep') { this.rig.spin.rotation.x = 0.15; if (this.refs?.head) this.refs.head.rotation.x = 0.4 + Math.sin(this.t) * 0.05; if (this.refs?.eyes) this.refs.eyes.scale.y = 0.1; }
  }
}
export const grumblejaw = def('fern_grumblejaw', 'Grumblejaw the Thunder Monarch', 'BOSS (6 HP): charges, leaps, spits lava rocks and crumbles the floor. Make it charge into a wall, then stomp its head. Becomes rideable when defeated', {
  size: [3.2, 4, 5.5], tier: 3, tags: ['boss', 'tyrant', 'monarch'],
  buildMesh: (part, kit) => rig(kit, 3.8, () => {
    const r = dino(kit, { color: 0x3f7a3a, accent: FERN.clay, belly: FERN.sand, biped: true, r: 1.05, len: 1.25, legH: 1.3, legR: 0.3, head: 0.9, snout: 0.85, tail: 2.6, crest: 2, eyes: 'angry', eyeScale: 1.2, claws: true });
    // crown of bone + amber: the Thunder Monarch
    const crown = kit.group(); crown.position.set(0, 0.1, -0.2); r.refs.head.add(crown);
    for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4; const s = kit.cone(0.1, 0.45 + (i === 2 ? 0.25 : 0), FERN.bone, 6); s.position.set(Math.sin(a) * 0.55, 0, Math.cos(a) * 0.25); crown.add(s); }
    const gem = kit.sphere(0.16, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.6 }); gem.position.set(0, 0.05, 0.45); crown.add(gem);
    for (let i = 0; i < 6; i++) { const st = kit.box(0.08, 0.08, 1.6, FERN.lava, { emissive: FERN.lava, emissiveIntensity: 0.6 }); st.position.set(i % 2 ? 0.5 : -0.5, 1.6 + (i % 3) * 0.35, -0.2 + (i % 3) * 0.1); st.rotation.y = i % 2 ? 0.25 : -0.25; r.g.add(kit.trim(st)); }
    return r;
  }),
  create: (p, c) => new Grumblejaw(p, c) });

export const enemyDefs = [nipper, bonkhead, spitterFrill, pteroSnatcher, tarBlob, carnivine, triloRoller, tribalMask, boulderBeetle, sabreCub, ankyloBasher, quicksandMaw, eggThief, compy, lavaNewt, dimetroSail, mossSloth, terrorBird, stegoshield, grumblejaw, emberPatch, spitProj, dartProj, lavaRock, fireSpit];
