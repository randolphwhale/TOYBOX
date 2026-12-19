// gloom enemies (PLAN2 list + IDEAS 2.6 / 4.1 extras). All cute-spooky, toon, chunky.
import * as THREE from 'three';
import { Gloomy, _v1, _v2, fwd, yawOf } from './enemies_base.js';
import { GL, gk, emis, ghostMat, pumpkin, ghost, candle, batWings, wisp } from './models.js';
import { getProjectile } from '../../systems/api.js';
import { arenaPoint, clearBossShots, floorMark, homeLevel, impactRing, lobVelocity, surfaceLine, surfaceHeight, strikeGuide } from '../../parts/bossPath.js';
import { veilOn } from './veil.js';

const T = Math.PI * 2;
const en = (o) => ({ category: 'enemies', scaleMode: 'uniform', tier: 0, ...o, props: { tough: { type: 'bool', label: 'Tough (2x HP)', default: false }, ...(o.props || {}) }, tags: ['gloom', 'spooky', 'enemy', ...(o.tags || [])] });
const lerp = (a, b, k) => a + (b - a) * k;
const ACTIVE_AT = { activeAt: { type: 'select', label: 'Haunts', options: ['auto', 'night', 'day', 'always'], default: 'auto' } }; // auto = nights only when Day & night is on

// ============================================================ 1. Shylight: solid only in lantern light
class Shylight extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.1, hp: 1, flying: true, ghost: true }); this.solid = 0; this.flightHeight = 0.6; }
  get isSolid() { return this.solid > 0.5; }
  canBeHit(hit) { return this.isSolid || hit.kind === 'magic' || hit.element === 'light'; }
  act(dt) {
    const lit = this.lit() || this.veil();
    this.solid = lerp(this.solid, lit ? 1 : 0, Math.min(1, dt * 6));
    this.stompable = this.isSolid; this.diveable = this.isSolid;
    const d = this.dist();
    if (lit) { this.vel.multiplyScalar(Math.max(0, 1 - dt * 5)); this.turnToPlayer(4, dt); this.vel.y = ((this.home.y + this.flightHeight) - this.pos.y) * 2; return; }
    if (d < 16) { const p = this.plr(); this.flyTo(p.pos.x, Math.max(p.pos.y + 0.4, (this.home.y + this.flightHeight) - 2), p.pos.z, 2.6, dt, 2); }
    else this.flyTo(this.home.x + Math.sin(this.t * 0.6) * 1.5, (this.home.y + this.flightHeight), this.home.z + Math.cos(this.t * 0.6) * 1.5, 1.2, dt, 2);
  }
  onTouch(player) { if (!this.isSolid && this.stunT <= 0 && !this._doze) this.hurtPlayer(1, 0.8); }
  onStomp(player, ctx) { if (!this.isSolid) return this.onTouch(player); return super.onStomp(player, ctx); }
  animate() {
    const r = this.rig, s = this.solid;
    r.inner.position.y = -r.h / 2 + Math.sin(this.t * 2.2) * 0.08;
    this.setOpacity(0.28 + 0.72 * s);
    r.arms.forEach((a, i) => { const sx = i ? 1 : -1; a.position.set(sx * lerp(0.45, 0.16, s), lerp(0.4, 0.62, s), lerp(0.05, 0.42, s)); });
    r.tails.forEach((t, i) => { t.position.y = 0.02 + Math.sin(this.t * 5 + i) * 0.04; });
    r.blushes.forEach((b) => b.scale.setScalar(0.6 + s));
    r.eyes.scale.y = s > 0.5 ? 0.25 : 1;
  }
}
export const shylight = en({
  id: 'gloom_shylight', label: 'Shylight', description: 'Shy ghost: drifts after you and passes through everything, but freezes (and becomes solid and stompable) in lantern light or the Veil', size: [1, 1.2, 1], tags: ['ghost', 'boo'], props: ACTIVE_AT,
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1.1); const gh = ghost(kit, F, 0.42); r.inner.add(gh.g);
    r.arms = gh.arms; r.tails = gh.tails; r.eyes = gh.eyes; r.blushes = gh.body.children.filter((c) => c.material === F.m(GL.blush));
    return r.root;
  },
  create: (part, ctx) => new Shylight(part, ctx),
});

// ============================================================ 2. Pumpkin Hopper
class Hopper extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.85, hp: 1 }); this.cd = 1 + Math.random(); this.wasG = true; }
  act(dt) {
    const d = this.dist();
    if (this.body.grounded) {
      this.stopH(dt, 30); this.cd -= dt;
      if (!this.wasG) { this.poke(-0.6); this.fx('dust', this.pos, { count: 5 }); this.sfx('land', { pitch: 1.6, volume: 0.4 }); }
      if (d < 10) this.turnToPlayer(6, dt); else this.turnToward(this.homeYaw + Math.sin(this.t * 0.4) * 2, 2, dt);
      if (this.cd <= 0) { this.cd = d < 10 ? 0.7 : 1.6; const sp = this.ledgeAhead(1.4) ? 0 : d < 10 ? 4.5 : 2; this.walk(sp); this.body.vel.y = d < 10 ? 9 : 7; this.poke(0.5); this.sfx('jump', { pitch: 1.6, volume: 0.35 }); }
    }
    this.wasG = this.body.grounded;
  }
  animate() { this.rig.spin.rotation.x = this.body.grounded ? 0 : -this.body.vel.y * 0.02; }
  onDeath() { if (Math.random() < 0.6) this.drop('gloom_candy_corn'); }
}
export const pumpkinHopper = en({
  id: 'gloom_pumpkin_hopper', label: 'Pumpkin Hopper', description: 'Grinning jack-o-lantern that boings toward you', size: [0.9, 0.9, 0.9], tags: ['pumpkin', 'jumper'],
  buildMesh(part, kit) { const F = gk(kit); const r = F.rigBase(0.85); const p = pumpkin(kit, F, 0.36, { angry: true }); r.inner.add(p); for (const sx of [-1, 1]) { const f = kit.blob(0.1, F.m(GL.moss), undefined, 1.3, 0.6, 1.6); f.position.set(sx * 0.22, 0, 0.12); r.inner.add(f); } return r.root; },
  create: (part, ctx) => new Hopper(part, ctx),
});

// ============================================================ 3. Web Dangler
class Dangler extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.7, hp: 1, flying: true }); this.drop0 = Math.max(1.5, +this.props.drop || 3.5); this.depth = 0; this.vel.set(0, 0, 0); this.stompable = true; }
  act(dt) {
    const p = this.plr(); let want = 0;
    if (p && !this.playerHidden()) { const dx = p.pos.x - this.home.x, dz = p.pos.z - this.home.z; if (dx * dx + dz * dz < 2.2 * 2.2 && p.pos.y < this.home.y + 0.5) want = 1; }
    const sp = want ? 9 : 2.5; const target = want ? Math.min(this.drop0, Math.max(0, this.home.y - (p.pos.y + 0.6))) : 0;
    this.depth += Math.sign(target - this.depth) * Math.min(Math.abs(target - this.depth), sp * dt);
    this.pos.set(this.home.x, this.home.y - this.depth, this.home.z); this.vel.set(0, 0, 0);
    this.yaw += dt * (want ? 4 : 0.6);
  }
  animate() {
    const r = this.rig; r.thread.scale.y = Math.max(0.05, this.depth + 0.1); r.thread.position.y = 0.6;
    r.legs.forEach((l, i) => { l.rotation.z = (i % 2 ? 1 : -1) * (0.5 + Math.sin(this.t * 10 + i) * 0.15); });
  }
}
export const webDangler = en({
  id: 'gloom_web_dangler', label: 'Web Dangler', description: 'Fuzzy spider that zips down its thread when you walk underneath. Place it up high.', size: [0.8, 0.8, 0.8], tags: ['spider', 'ceiling'],
  props: { drop: { type: 'number', label: 'Drop distance', default: 3.5, min: 1, max: 10, step: 0.5 } },
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(0.7);
    const body = kit.blob(0.32, F.m(GL.deep), undefined, 1, 0.9, 1.1); r.inner.add(body);
    const fuzz = kit.blob(0.2, F.m(GL.plum)); fuzz.position.set(0, 0.36, -0.2); r.inner.add(fuzz);
    const e = F.eyes('glow'); e.scale.setScalar(0.7); e.position.set(0, 0.38, 0.27); r.inner.add(e);
    const extra = F.eyes('glow'); extra.scale.setScalar(0.35); extra.position.set(0, 0.5, 0.27); r.inner.add(extra);
    r.legs = [];
    for (let i = 0; i < 8; i++) { const side = i < 4 ? -1 : 1; const leg = kit.group(); const s = kit.cyl(0.025, 0.03, 0.45, F.m(GL.deep), 5); s.rotation.z = Math.PI / 2; s.position.x = side * 0.22; leg.add(s); leg.position.set(side * 0.2, 0.25, -0.18 + (i % 4) * 0.12); leg.scale.x = side; r.inner.add(leg); r.legs.push(leg); }
    const th = kit.cyl(0.012, 0.012, 1, kit.glow(0xe8e0f8), 4); r.thread = th; r.root.add(th);
    return r.root;
  },
  editorGizmo(part, kit) { const d = +part.props?.drop || 3.5; const m = kit.cyl(0.02, 0.02, d, kit.glow(0xe8e0f8, { opacity: 0.6 }), 4); m.position.y = -d; return m; },
  create: (part, ctx) => new Dangler(part, ctx),
});

// ============================================================ 4. Candle Imp: leaves a fire trail
class CandleImp extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.9, hp: 1 }); this.trailT = 0; this.fireproof = true; this.weak = { water: 3, ice: 3 }; }
  act(dt, ctx) {
    const d = this.dist();
    if (d < 9 && Math.abs(this.playerDY()) < 3) {
      this.turnToPlayer(5, dt); if (this.ledgeAhead(0.4)) this.stopH(dt); else this.walk(3.6);
      if ((this.trailT -= dt) <= 0 && this.body.grounded) { this.trailT = 0.45; ctx.spawn?.('gloom_fire_puddle', { pos: [this.pos.x - Math.sin(this.yaw) * 0.6, this.pos.y + 0.02, this.pos.z - Math.cos(this.yaw) * 0.6] }); }
    } else { this.turnToward(this.homeYaw + Math.sin(this.t * 0.7) * 1.5, 2, dt); this.walk(this.ledgeAhead(0.4) ? 0 : 1); }
  }
  animate() { const r = this.rig; r.flame.scale.set(1 + Math.sin(this.t * 20) * 0.15, 1 + Math.sin(this.t * 13) * 0.2, 1); r.spin.rotation.z = Math.sin(this.t * 12) * 0.08 * Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z)); }
}
export const candleImp = en({
  id: 'gloom_candle_imp', label: 'Candle Imp', description: 'Scampering candle that leaves a trail of fire puddles (douse it with water)', size: [0.7, 1, 0.7], tags: ['fire', 'candle'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(0.9);
    const c = candle(kit, F, 0.6, 0.24); r.inner.add(c); r.flame = c.getObjectByName('flame'); r.flame.scale.setScalar(1.4);
    const e = F.eyes('angry'); e.scale.setScalar(0.6); e.position.set(0, 0.42, 0.22); r.inner.add(e);
    for (const sx of [-1, 1]) { const f = kit.blob(0.08, F.m(GL.candle), undefined, 1, 0.6, 1.5); f.position.set(sx * 0.12, 0, 0.1); r.inner.add(f); }
    return r.root;
  },
  create: (part, ctx) => new CandleImp(part, ctx),
});

// ============================================================ 5/16. Poppers: Coffin Lurker + Jack-in-the-Hex
class Popper extends Gloomy {
  constructor(part, ctx, o) { super(part, ctx, { radius: o.r, height: o.h, hp: o.hp }); this.open = 0; this.cool = 0; this.range = o.range; this.heavy = true; this.stompBounceOnly = true; this.stompable = false; }
  act(dt) {
    const d = this.dist(); this.stopH(dt, 40);
    if (this.state === 'idle') { this.open = Math.max(0, this.open - dt * 3); this.cool -= dt; if (d < this.range && this.cool <= 0) { this.setState('pop'); this.sfx('spring', { pitch: 0.8 }); this.showAlert(); } }
    else if (this.state === 'pop') { this.open = Math.min(1, this.open + dt * 6); this.turnToPlayer(6, dt); if (this.stateT > 0.3 && this.stateT < 0.45) this.walk(5); if (this.stateT > 1.8) { this.setState('idle'); this.cool = 1.2; } }
    this.stompable = this.open > 0.6;
  }
  onTouch(p, ctx) { if (this.open > 0.4) super.onTouch(p, ctx); }
}
class Coffin extends Popper {
  constructor(part, ctx) { super(part, ctx, { r: 0.6, h: 0.8, hp: 2, range: 3.5 }); }
  animate() { const r = this.rig; r.lid.rotation.x = -this.open * 1.9; r.mummy.position.y = lerp(-0.4, 0.35, this.open); r.mummy.visible = this.open > 0.05; r.arms.forEach((a, i) => (a.rotation.x = -1.2 * this.open + Math.sin(this.t * 8 + i) * 0.2)); }
}
export const coffinLurker = en({
  id: 'gloom_coffin_lurker', label: 'Coffin Lurker', description: 'Coffin that flips open when you come close: something wrapped lunges out (stomp it while it is open)', size: [1.2, 0.9, 2], tags: ['coffin', 'mummy', 'ambush'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(0.8);
    const box = F.panel(1.0, 0.5, 1.8, GL.wood, 0.06); r.inner.add(box);
    const inside = kit.box(0.8, 0.05, 1.6, F.m(GL.red)); inside.position.y = 0.42; r.inner.add(inside);
    const hinge = kit.group(); hinge.position.set(0, 0.5, -0.9); r.inner.add(hinge); r.lid = hinge;
    const lid = F.panel(1.06, 0.14, 1.86, GL.woodDark, 0.05); lid.position.z = 0.93; hinge.add(lid);
    const c1 = F.trim(0.1, 0.04, 0.8, GL.bone); c1.position.set(0, 0.14, 0.9); hinge.add(c1); const c2 = F.trim(0.5, 0.04, 0.1, GL.bone); c2.position.set(0, 0.14, 0.7); hinge.add(c2);
    const mm = kit.group(); r.inner.add(mm); r.mummy = mm;
    const head = kit.blob(0.3, F.m(GL.bone)); head.position.set(0, 0.2, 0.4); mm.add(head);
    for (let i = 0; i < 3; i++) { const b = kit.torus(0.29, 0.03, F.m(0xd8cdb5)); b.geometry.translate(0, -(0.29 + 0.03), 0); b.rotation.x = Math.PI / 2 + (i - 1) * 0.2; b.position.set(0, 0.25 + i * 0.13, 0.4); mm.add(b); }
    const e = F.eyes('glow'); e.scale.setScalar(0.6); e.position.set(0, 0.5, 0.67); mm.add(e);
    r.arms = [-1, 1].map((sx) => { const a = kit.group(); a.position.set(sx * 0.3, 0.45, 0.4); const s = kit.capsule(0.07, 0.4, F.m(GL.bone)); s.rotation.x = Math.PI / 2; s.position.z = 0; a.add(s); mm.add(a); return a; });
    return r.root;
  },
  create: (part, ctx) => new Coffin(part, ctx),
});
class Hex extends Popper {
  constructor(part, ctx) { super(part, ctx, { r: 0.5, h: 1, hp: 1, range: 3.2 }); }
  animate() { const r = this.rig; const o = this.open; r.lid.rotation.x = -o * 2.2; r.spring.scale.y = 0.05 + o * 1.3; r.head.position.y = 0.5 + o * 1.2; r.head.rotation.z = Math.sin(this.t * 14) * 0.25 * o; r.head.visible = o > 0.05; }
}
export const jackHex = en({
  id: 'gloom_jack_in_the_hex', label: 'Jack-in-the-Hex', description: 'Innocent toy box... BOING! A spring-loaded pumpkin jester pops out to bite', size: [1, 1, 1], tags: ['box', 'toy', 'ambush', 'pumpkin'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1);
    const box = F.panel(0.9, 0.85, 0.9, GL.plum, 0.06); r.inner.add(box);
    for (const [y, c] of [[0.1, GL.pumpkin], [0.7, GL.pumpkin]]) { const b = F.trim(0.94, 0.08, 0.94, c); b.position.y = y; r.inner.add(b); }
    const star = kit.star(0.18, 0.05, F.m(GL.gold)); star.position.set(0, 0.25, 0.45); r.inner.add(star);
    const crank = kit.cyl(0.04, 0.04, 0.3, F.m(GL.gold), 6); crank.rotation.z = Math.PI / 2; crank.position.set(0.55, 0.45, 0); r.inner.add(crank);
    const hinge = kit.group(); hinge.position.set(0, 0.85, -0.45); r.inner.add(hinge); r.lid = hinge; const lid = F.panel(0.94, 0.1, 0.94, GL.violet, 0.04); lid.position.z = 0.47; hinge.add(lid);
    const spring = kit.group(); spring.position.y = 0.5; for (let i = 0; i < 5; i++) { const t = kit.torus(0.12, 0.025, F.m(GL.iron)); t.geometry.translate(0, -(0.12 + 0.025), 0); t.rotation.x = Math.PI / 2; t.position.y = i * 0.18; spring.add(t); } r.inner.add(spring); r.spring = spring;
    const head = kit.group(); const p = pumpkin(kit, F, 0.3, { angry: true }); head.add(p); const hat = kit.cone(0.22, 0.4, F.m(GL.violet), 3); hat.position.y = 0.55; hat.rotation.z = 0.4; head.add(hat); const bell = kit.sphere(0.06, F.m(GL.gold)); bell.position.set(0.3, 0.75, 0); head.add(bell);
    r.inner.add(head); r.head = head;
    return r.root;
  },
  create: (part, ctx) => new Hex(part, ctx),
});

// ============================================================ 6. Scare Crow: moves only while your back is turned
class ScareCrow extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.9, hp: 2 }); this.hopT = 0; this.weak = { fire: 3 }; }
  act(dt) {
    const d = this.dist(); const watched = d < 20 && this.playerFacingMe(0.3);
    if (d < 18 && !watched) { this.turnToPlayer(5, dt); if (this.body.grounded && (this.hopT -= dt) <= 0) { this.hopT = 0.35; this.body.vel.y = 4.5; if (!this.ledgeAhead(1)) this.walk(4); this.sfx('whoosh', { pitch: 1.8, volume: 0.15 }); } }
    else { this.stopH(dt, 60); }
    this.frozen = watched;
  }
  animate() { const r = this.rig; r.arms.rotation.z = this.frozen ? 0 : Math.sin(this.t * 10) * 0.15; r.head.rotation.z = this.frozen ? 0.25 : Math.sin(this.t * 6) * 0.2; }
}
export const scareCrow = en({
  id: 'gloom_scare_crow', label: 'Scare Crow', description: 'Patchwork scarecrow on a pole: hops closer only while you look away', size: [1.6, 2, 0.6], tags: ['scarecrow', 'statue'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1.9);
    const pole = kit.cyl(0.06, 0.06, 1.0, F.m(GL.wood), 6); r.inner.add(pole);
    const body = kit.cone(0.42, 0.9, F.m(0x8a6a3a), 8); body.rotation.x = Math.PI; body.position.y = 1.65; r.inner.add(body);
    const patch = kit.box(0.2, 0.2, 0.05, F.m(GL.violet)); patch.position.set(0.1, 1.15, 0.33); patch.rotation.z = 0.3; r.inner.add(patch);
    const arms = kit.group(); arms.position.y = 1.45; const bar = kit.cyl(0.05, 0.05, 1.5, F.m(GL.wood), 6); bar.rotation.z = Math.PI / 2; bar.position.x = 0.75; bar.position.y = 0; const bw = kit.group(bar); bw.position.x = -0.75; arms.add(bw);
    for (const sx of [-1, 1]) { const straw = kit.cone(0.1, 0.25, F.m(GL.gold), 6); straw.rotation.z = sx * Math.PI / 2; straw.position.set(sx * 0.85, -0.1, 0); arms.add(straw); }
    r.inner.add(arms); r.arms = arms;
    const head = kit.group(); head.position.y = 1.65; const sack = kit.blob(0.3, F.m(0xd9c9a3), undefined, 1, 1.05, 1); head.add(sack);
    const hat = kit.cone(0.32, 0.5, F.m(GL.violet), 10); hat.position.y = 0.5; hat.rotation.z = 0.2; head.add(hat); const brim = kit.cyl(0.45, 0.45, 0.04, F.m(GL.violet), 14); brim.position.y = 0.5; head.add(brim);
    const e = F.eyes('button'); e.scale.setScalar(0.8); e.position.set(0, 0.35, 0.27); head.add(e);
    const smile = kit.torus(0.11, 0.02, F.m(GL.deep)); smile.position.set(0, 0.1, 0.27); smile.scale.y = 0.6; head.add(smile);
    r.inner.add(head); r.head = head;
    return r.root;
  },
  create: (part, ctx) => new ScareCrow(part, ctx),
});

// ============================================================ 7. Gloom Bat: circles, then swoops
class Bat extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, hp: 1, flying: true }); this.ang = Math.random() * T; this.cd = 2 + Math.random() * 2; this.target = new THREE.Vector3(); this.leash = part.spawned ? 30 : 12; }
  act(dt) {
    const d = this.dist(); const p = this.plr();
    const frame = this.gravityFrame;
    if (this.state === 'swoop') {
      // A dive commits to a scene point. Re-express it in each new frame
      // rather than turning the target with the circling bat.
      const target = _v1.copy(this.target);
      if (frame) target.applyQuaternion(frame.inv);
      this.flyTo(target.x, target.y, target.z, 9, dt, 5);
      if (this.stateT > 1.4 || this.pos.distanceTo(target) < 0.6) this.setState('rise');
      return;
    }
    const level = homeLevel(this);
    if (this.state === 'rise') { this.flyTo(this.pos.x, level, this.pos.z, 6, dt, 4); if (this.stateT > 0.9) this.setState('idle'); return; }
    this.ang += dt * 1.6; const cx = this.part.spawned && p ? p.pos.x : this.home.x, cz = this.part.spawned && p ? p.pos.z : this.home.z;
    this.flyTo(cx + Math.cos(this.ang) * 2.5, level + Math.sin(this.t * 2) * 0.3, cz + Math.sin(this.ang) * 2.5, 4.5, dt, 3);
    if (d < this.leash && (this.cd -= dt) <= 0) {
      this.cd = 2.2 + Math.random();
      const gravity = this.ctx.worldRef?.gravity;
      if (gravity) gravity.aimPoint(p, 0.6, this.target);
      else this.target.set(p.pos.x, p.pos.y + 0.6, p.pos.z);
      if (frame) this.target.applyQuaternion(frame.q);
      this.setState('swoop'); this.sfx('whoosh', { pitch: 1.8, volume: 0.3 }); this.showAlert(0.4);
    }
  }
  animate() { const f = Math.sin(this.t * (this.state === 'swoop' ? 30 : 18)); this.rig.wings[0].rotation.z = f * 0.7; this.rig.wings[1].rotation.z = -f * 0.7; this.rig.inner.position.y = -this.rig.h / 2 + f * 0.04; }
}
// Thin straps, rails and ribs meet at their actual endpoints. Group the
// moving parts under their hinge so their ends never circle the pivot.
function spar(kit,parent,start,end,r,mat){
  const a=new THREE.Vector3(...start),axis=new THREE.Vector3(...end).sub(a);
  const part=kit.cyl(r,r,axis.length(),mat,6);
  part.position.copy(a);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  parent.add(part);return part;
}

function batMesh(kit, F, s = 1) {
  const r = F.rigBase(0.6);
  const body = kit.blob(0.22, emis(F,GL.violet,.36), undefined, 1, 1, 0.95); body.position.y = 0.1; r.inner.add(body);
  for(const side of [-1,1]){
    const ear=kit.cone(.09,.19,emis(F,GL.violet,.32),5);
    ear.position.set(side*.12,.46,0);ear.rotation.z=-side*.3;r.inner.add(ear);
    const earTip=kit.cone(.047,.126,emis(F,GL.blush,.46),4);
    earTip.position.set(0,.012,.036);ear.add(earTip);
  }
  const e = F.eyes('round'); e.scale.setScalar(0.55); e.position.set(0, 0.36, 0.18); r.inner.add(e);
  for (const sx of [-1, 1]) { const f = kit.cone(0.025, 0.07, F.m(0xffffff), 4); f.rotation.x = Math.PI; f.position.set(sx * 0.05, 0.22, 0.2); r.inner.add(f); }
  r.wings=batWings(kit,F,.55,GL.plum);
  r.wings.forEach((wing,i)=>{
    const side=i?1:-1;
    wing.children[0].material=emis(F,GL.plum,.36);
    spar(kit,wing,[0,0,0],[side*.55,.18,0],.017,emis(F,GL.lilac,.62));
    wing.position.set(side*.15,.3,-.02);r.inner.add(wing);
  });
  r.root.scale.setScalar(s);
  return r.root;
}
export const gloomBat = en({
  id: 'gloom_bat', label: 'Gloom Bat', description: 'Little violet bat: circles its roost, then swoops at you', size: [1.2, 0.7, 0.6], tags: ['bat', 'flying'],
  buildMesh(part, kit) { return batMesh(kit, gk(kit)); },
  create: (part, ctx) => new Bat(part, ctx),
});

// ============================================================ 8. Cauldron Blob: lobs goo
class Cauldron extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.1, hp: 2 }); this.cd = 1.5; this.heavy = true; }
  act(dt, ctx) {
    this.stopH(dt, 40); const d = this.dist();
    if (d < 13) { this.turnToPlayer(3, dt); if ((this.cd -= dt) <= 0) { this.cd = 2.2; this.poke(0.7); this.sfx('splash', { pitch: 1.5 }); const p = this.plr(); const c = this.center(); c.y += 0.5;
      const dx = p.pos.x - c.x, dz = p.pos.z - c.z, h = Math.hypot(dx, dz) || 1; const t = Math.max(0.6, h / 9); const vy = (p.pos.y - c.y) / t + 0.5 * 20 * t;
      const e = ctx.combat?.fire?.('gloom_goo', { from: c, dir: new THREE.Vector3(dx / t, vy, dz / t).normalize(), owner: this, speedMul: Math.hypot(dx / t, vy, dz / t) / 12 }); } }
  }
  animate() { const r = this.rig; r.blob.position.y = 0.75 + Math.sin(this.t * 3) * 0.05; r.blob.scale.set(1 + Math.sin(this.t * 4) * 0.05, 1 - Math.sin(this.t * 4) * 0.05, 1); }
}
export const cauldronBlob = en({
  id: 'gloom_cauldron_blob', label: 'Cauldron Blob', description: 'Gloopy green brew that lives in a pot and lobs goo balls', size: [1.3, 1.3, 1.3], tags: ['slime', 'turret', 'witch'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1.1);
    const pot = kit.blob(0.55, F.m(GL.iron), undefined, 1, 0.75, 1); r.inner.add(pot);
    const rim = kit.torus(0.45, 0.07, F.m(GL.iron)); rim.geometry.translate(0, -(0.45 + 0.07), 0); rim.rotation.x = Math.PI / 2; rim.position.y = 0.72; r.inner.add(rim);
    const blob = kit.group(); blob.position.y = 0.75; const goo = kit.blob(0.38, emis(F, GL.slime, 0.5), undefined, 1, 0.9, 1); goo.position.y = -0.15; blob.add(goo);
    const e = F.eyes('round'); e.scale.setScalar(0.7); e.position.set(0, 0.38, 0.3); blob.add(e); r.inner.add(blob); r.blob = blob;
    return r.root;
  },
  create: (part, ctx) => new Cauldron(part, ctx),
});

// ============================================================ 9. Poltergeist: hurls nearby props (or spectral plates)
class Poltergeist extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.2, hp: 2, flying: true, ghost: true }); this.cd = 2; this.held = null; this.flightHeight = 1; }
  act(dt, ctx) {
    const d = this.dist(); const p = this.plr();
    this.flyTo(this.home.x + Math.sin(this.t * 0.8) * 2, (this.home.y + this.flightHeight) + Math.sin(this.t * 1.7) * 0.4, this.home.z + Math.cos(this.t * 0.6) * 2, 2, dt, 2);
    if (d < 14) this.turnToPlayer(4, dt);
    if (this.held) {
      const h = this.held; if (h.alive === false || h.carriedBy) { this.held = null; return; }
      const c = this.center(); h.pos.set(c.x + Math.sin(this.t * 6) * 0.2, c.y + 1.3, c.z); h.body?.vel?.set(0, 0, 0); h.wake?.(); h.ctx.world?._refreshOwner?.(h);
      if (this.stateT > 1.0 && p) { const dir = _v2.set(p.pos.x - h.pos.x, p.pos.y + 0.8 - h.pos.y, p.pos.z - h.pos.z).normalize(); h.body?.vel?.copy(dir).multiplyScalar(14); h.thrownT = 1; h.lastTouch = this; this.held = null; this.sfx('whoosh'); }
      return;
    }
    if (d < 12 && (this.cd -= dt) <= 0) {
      this.cd = 2.6; this.setState('grab');
      const props = ctx.world?.entitiesInRadius?.(this.pos, 9, (e) => e.isProp && !e.carriedBy && e.alive !== false) || [];
      if (props.length) { this.held = props[0]; this.fx('magic', this.held.pos, { count: 10, color: GL.lilac }); this.sfx('cast', { pitch: 0.7 }); }
      else { const c = this.center(); ctx.combat?.fire?.('gloom_plate', { from: c, dir: _v2.set(p.pos.x - c.x, p.pos.y + 0.8 - c.y, p.pos.z - c.z).normalize(), owner: this }); this.sfx('whoosh', { pitch: 1.4 }); }
    }
  }
  animate() { const r = this.rig; this.setOpacity(0.55 + Math.sin(this.t * 3) * 0.2); r.arms.forEach((a, i) => { a.position.y = 0.55 + (this.held ? 0.35 : Math.sin(this.t * 4 + i) * 0.05); }); }
}
export const poltergeist = en({
  id: 'gloom_poltergeist', label: 'Poltergeist', description: 'Mischievous ghost that flings nearby crates and balls at you (or spectral dinner plates)', size: [1.1, 1.4, 1.1], tags: ['ghost', 'thrower'], props: ACTIVE_AT,
  buildMesh(part, kit) { const F = gk(kit); const r = F.rigBase(1.2); const gh = ghost(kit, F, 0.48, { color: 0xd6c8ff, eyes: 'angry', blush: false }); r.inner.add(gh.g); r.arms = gh.arms; const mouth = kit.blob(0.12, F.m(GL.deep), undefined, 1.3, 0.6, 0.4); mouth.position.set(0, 0.42, 0.44); r.inner.add(mouth); return r.root; },
  create: (part, ctx) => new Poltergeist(part, ctx),
});

// ============================================================ 10. Wailing Portrait
class Portrait extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.6, hp: 3, gravity: 0, stompable: false, contactDamage: 0 }); this.noPhysics = true; this.cd = 1.5; this.wail = 0; }
  act(dt, ctx) {
    const p = this.plr(); const d = this.dist(); const f = fwd(this.yaw, _v2); let infront = false;
    if (p && d < 12) infront = (p.pos.x - this.pos.x) * f.x + (p.pos.z - this.pos.z) * f.z > 0.5;
    this.wail = Math.max(0, this.wail - dt * 2);
    if (infront && (this.cd -= dt) <= 0) { this.cd = 2.4; this.wail = 1; this.sfx('roar', { pitch: 1.7, volume: 0.5 }); const c = this.center(); c.addScaledVector(f, 0.4);
      for (const a of [-0.25, 0, 0.25]) ctx.combat?.fire?.('gloom_wail', { from: c, dir: new THREE.Vector3(Math.sin(this.yaw + a), 0, Math.cos(this.yaw + a)), owner: this }); }
  }
  animate() { const r = this.rig; r.mouth.scale.set(1, 0.3 + this.wail * 1.3, 1); r.eyes.scale.y = 1 - this.wail * 0.5; r.frame.rotation.z = Math.sin(this.t * 30) * 0.03 * this.wail; }
}
export const wailingPortrait = en({
  id: 'gloom_wailing_portrait', label: 'Wailing Portrait', description: 'Gloomy painting that wails sound-rings at anyone standing in front of it. Hit it 3 times to quiet it.', size: [1.4, 1.8, 0.3], tags: ['painting', 'turret', 'wall'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1.6); const fr = kit.group(); r.inner.add(fr); r.frame = fr;
    fr.add(F.panel(1.4, 1.8, 0.16, GL.gold, 0.06));
    const canvas = kit.box(1.1, 1.45, 0.04, F.m(0x3a5a6a)); canvas.position.set(0, 0.17, 0.08); fr.add(canvas);
    const face = kit.blob(0.38, F.m(0xd6d0e8), undefined, 0.9, 1.2, 0.3); face.position.set(0, 0.55, 0.1); fr.add(face);
    const hair = kit.blob(0.42, F.m(GL.deep), undefined, 1, 0.6, 0.3); hair.position.set(0, 1.15, 0.08); fr.add(hair);
    const e = F.eyes('glow'); e.scale.setScalar(0.6); e.position.set(0, 1.0, 0.22); fr.add(e); r.eyes = e;
    const mouth = kit.blob(0.09, F.m(GL.deep), undefined, 1, 1, 0.4); mouth.position.set(0, 0.75, 0.2); fr.add(mouth); r.mouth = mouth;
    const collar = kit.blob(0.45, F.m(GL.violet), undefined, 1.2, 0.4, 0.2); collar.position.set(0, 0.18, 0.08); fr.add(collar);
    return r.root;
  },
  create: (part, ctx) => new Portrait(part, ctx),
});

// ============================================================ 11. Mirror Twin: mirrored copy of your moves
class MirrorTwin extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.5, hp: 1 }); this.anchor = null; this.pyPrev = 0; }
  act(dt) {
    const p = this.plr(); const d = this.dist();
    if (!this.anchor) { if (d < 9) { this.anchor = p.pos.clone(); this.showAlert(); this.sfx('cast', { pitch: 1.6, volume: 0.4 }); } else { this.stopH(dt); return; } }
    if (!p || d > 25) { this.anchor = null; return; }
    // mirror across the twin's local X axis: player's displacement from the anchor, with the sideways component flipped
    const dx = p.pos.x - this.anchor.x, dz = p.pos.z - this.anchor.z; const c = Math.cos(this.homeYaw), s = Math.sin(this.homeYaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c; const mx = -lx, mz = lz;
    const tx = this.home.x + mx * c + mz * s, tz = this.home.z - mx * s + mz * c;
    _v2.set(tx - this.pos.x, 0, tz - this.pos.z); const k = _v2.length();
    if (k > 0.15) { this.body.vel.x = (_v2.x / k) * Math.min(7, k * 6); this.body.vel.z = (_v2.z / k) * Math.min(7, k * 6); this.turnToward(yawOf(_v2.x, _v2.z), 12, dt); } else this.stopH(dt, 50);
    if (this.body.grounded && p.vel && p.vel.y > 6 && this.pyPrev <= 6) this.body.vel.y = Math.min(13, p.vel.y);
    this.pyPrev = p.vel?.y ?? 0;
  }
  animate() { this.setOpacity(0.85 + Math.sin(this.t * 4) * 0.1); this.rig.shine.rotation.z = this.t; }
}
export const mirrorTwin = en({
  id: 'gloom_mirror_twin', label: 'Mirror Twin', description: 'Glassy look-alike that copies your moves mirrored left-right (and jumps when you jump)', size: [0.9, 1.6, 0.9], tier: 1, tags: ['mirror', 'copycat'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1.5); const gm = F.m(0xbfe8ff, { transparent: true, opacity: 0.85, emissive: 0x5aa8d8, emissiveIntensity: 0.35 });
    const body = kit.capsule(0.32, 0.5, gm); body.position.y = 0.05; r.inner.add(body);
    const head = kit.sphere(0.33, gm); head.position.y = 0.85; r.inner.add(head);
    const cap = kit.cone(0.3, 0.35, F.m(GL.lilac), 12); cap.position.y = 1.4; cap.rotation.z = 0.3; r.inner.add(cap);
    const e = F.eyes('slit'); e.scale.setScalar(0.8); e.position.set(0, 1.1, 0.28); r.inner.add(e);
    const shine = kit.group(); const sb = kit.box(0.06, 0.5, 0.02, kit.glow(0xffffff, { opacity: 0.8 })); sb.position.y = -0.25; shine.add(sb); shine.position.set(0.15, 0.7, 0.33); r.inner.add(shine); r.shine = shine;
    return r.root;
  },
  create: (part, ctx) => new MirrorTwin(part, ctx),
});

// ============================================================ 12. Mummy Wrap: each hit unravels it into a dizzy spin
class Mummy extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, hp: 3 }); this.spinT = 0; this.weak = { fire: 3 }; }
  act(dt) {
    if (this.spinT > 0) { this.spinT -= dt; this.yaw += dt * 18; this.stopH(dt, 10); return; }
    const d = this.dist(); if (d < 8) { this.turnToPlayer(3, dt); this.walk(this.ledgeAhead(0.4) ? 0 : 1.8); } else { this.turnToward(this.homeYaw + Math.sin(this.t * 0.5) * 2, 1, dt); this.walk(this.ledgeAhead(0.4) ? 0 : 0.8); }
  }
  onDamaged(hit) { this.spinT = 1.4; this.sfx('whoosh', { pitch: 0.8 }); this.fx('poof', this.center(), { count: 6, color: 0xd8cdb5 }); }
  onTouch(p, ctx) { if (this.spinT > 0) return; super.onTouch(p, ctx); }
  animate() { const r = this.rig; const k = this.hp / this.maxHp; r.wraps.forEach((w, i) => (w.visible = i / r.wraps.length < k + 0.1)); r.tail.visible = this.spinT > 0; r.tail.rotation.y = -this.t * 8; r.arms.forEach((a, i) => (a.rotation.x = -1.3 + Math.sin(this.t * 3 + i) * 0.1)); r.spin.rotation.z = Math.sin(this.t * 4) * 0.05; }
}
export const mummyWrap = en({
  id: 'gloom_mummy_wrap', label: 'Mummy Wrap', description: 'Shuffling mummy: every hit pulls a bandage and spins it around, dizzy and harmless for a moment', size: [1, 1.7, 1], tags: ['mummy', 'tank'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1.6); const bm = F.m(0xd8cdb5);
    const body = kit.capsule(0.36, 0.6, F.m(0xb8ab92)); r.inner.add(body);
    r.wraps = []; for (let i = 0; i < 6; i++) { const w = kit.torus(0.36, 0.05, bm); w.geometry.translate(0, -(0.36 + 0.05), 0); w.rotation.x = Math.PI / 2 + (i % 2 ? 0.2 : -0.2); w.position.y = 0.2 + i * 0.2; r.inner.add(w); r.wraps.push(w); }
    const e = F.eyes('glow'); e.scale.setScalar(0.7); e.position.set(0, 1.05, 0.32); r.inner.add(e);
    r.arms = [-1, 1].map((sx) => { const a = kit.group(); a.position.set(sx * 0.4, 0.9, 0); const c = kit.capsule(0.09, 0.4, bm); c.position.y = -0.55; a.add(c); r.inner.add(a); return a; });
    const tail = kit.group(); const strip = kit.box(1.6, 0.12, 0.02, bm); strip.position.set(0.8, 0.8, 0); tail.add(strip); tail.visible = false; r.inner.add(tail); r.tail = tail;
    return r.root;
  },
  create: (part, ctx) => new Mummy(part, ctx),
});

// ============================================================ 13. Tome Biter: flying snapping book (flock)
class Tome extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.5, hp: 1, flying: true }); this.ph = Math.random() * T; this.lunge = 0; }
  act(dt, ctx) {
    const d = this.dist(); const p = this.plr();
    if (d < 11) { const tx = p.pos.x + Math.sin(this.t * 1.3 + this.ph) * 1.6, tz = p.pos.z + Math.cos(this.t * 1.1 + this.ph) * 1.6; this.flyTo(tx, p.pos.y + 1.1 + Math.sin(this.t * 3 + this.ph) * 0.4, tz, 5.5, dt, 3); }
    else this.flyTo(this.home.x + Math.sin(this.t + this.ph) * 1.2, this.home.y + 0.5, this.home.z + Math.cos(this.t * 0.8 + this.ph) * 1.2, 2, dt, 2);
    if (!this.spawnedFlock && this.props.flock > 1 && !this.part.spawned) { this.spawnedFlock = true; for (let i = 1; i < Math.min(5, this.props.flock); i++) ctx.spawn?.('gloom_tome_biter', { pos: [this.pos.x + i * 0.7, this.pos.y + i * 0.3, this.pos.z], props: { flock: 1 } }); }
  }
  animate() { const o = (Math.sin(this.t * 14 + this.ph) * 0.5 + 0.5) * 0.9; this.rig.cover.rotation.x = -0.1 - o; this.rig.inner.rotation.z = Math.sin(this.t * 3 + this.ph) * 0.2; }
}
export const tomeBiter = en({
  id: 'gloom_tome_biter', label: 'Tome Biter', description: 'Flapping spellbook with pointy page-teeth; set Flock to bring friends', size: [0.7, 0.6, 0.8], tags: ['book', 'flying', 'library'],
  props: { flock: { type: 'number', label: 'Flock size', default: 3, min: 1, max: 5, step: 1 } },
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(0.5);
    const back = F.panel(0.6, 0.08, 0.75, GL.red, 0.03); r.inner.add(back);
    const pages = kit.box(0.54, 0.12, 0.68, F.m(0xfff6e0)); pages.position.y = 0.06; r.inner.add(pages);
    const hinge = kit.group(); hinge.position.set(0, 0.16, -0.37); r.inner.add(hinge); r.cover = hinge;
    const cov = F.panel(0.6, 0.08, 0.75, GL.red, 0.03); cov.position.z = 0.375; hinge.add(cov);
    for (let i = 0; i < 4; i++) { const t = kit.cone(0.04, 0.1, F.m(0xffffff), 4); t.rotation.x = Math.PI; t.position.set(-0.2 + i * 0.13, 0.02, 0.72); hinge.add(t); }
    const e = F.eyes('angry'); e.scale.setScalar(0.5); e.position.set(0, 0.14, 0.5); hinge.add(e);
    const gem = kit.sphere(0.06, emis(F, GL.slime, 1)); gem.position.set(0, 0.09, 0.4); hinge.add(gem);
    return r.root;
  },
  create: (part, ctx) => new Tome(part, ctx),
});

// ============================================================ 14. Chandelier Spider: drops its chandelier on you
class Chandelier extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 0.9, hp: 1, gravity: 0 }); this.noPhysics = true; this.dropped = false; this.stompable = false; }
  act(dt, ctx) {
    if (!this.dropped) {
      this.noPhysics = true; this.yaw += dt * 0.4; const p = this.plr();
      if (p && !this.playerHidden() && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.8 && p.pos.y < this.pos.y) { this.dropped = true; this.noPhysics = false; this.gravity = 40; this.sfx('whoosh', { pitch: 0.6 }); this.showAlert(); }
      return;
    }
    if (this.body.grounded && !this.landed) { this.landed = true; this.sfx('break'); this.shake(0.3, 250); this.fx('debris', this.pos, { count: 10, color: GL.gold }); this.fx('dust', this.pos, { count: 12 });
      const p = this.plr(); if (p && p.pos.distanceTo(this.pos) < 1.8) this.hurtPlayer(1, 1.2); this.stompable = true; this.setState('scurry'); }
    if (this.landed) { const d = this.dist(); if (d < 10) { this.turnToPlayer(5, dt); this.walk(this.ledgeAhead(0.4) ? 0 : 3.2); } else this.stopH(dt); }
  }
  animate() { const r = this.rig; r.chain.visible = !this.dropped; r.ring.visible = !this.landed; r.legs.forEach((l, i) => (l.rotation.z = (i % 2 ? 1 : -1) * (0.6 + Math.sin(this.t * (this.landed ? 16 : 4) + i) * 0.2))); }
}
export const chandelierSpider = en({
  id: 'gloom_chandelier_spider', label: 'Chandelier Spider', description: 'Spider riding a candle chandelier; it lets go when you walk underneath, then scurries after you. Place it high.', size: [1.6, 1, 1.6], tier: 1, tags: ['spider', 'ceiling', 'trap'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(0.9);
    const ring = kit.group(); r.inner.add(ring); r.ring = ring;
    const hoop = kit.torus(0.7, 0.06, F.m(GL.gold)); hoop.geometry.translate(0, -(0.7 + 0.06), 0); hoop.rotation.x = Math.PI / 2; hoop.position.y = 0.1; ring.add(hoop);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * T; const c = candle(kit, F, 0.25, 0.05); c.position.set(Math.sin(a) * 0.7, 0.15, Math.cos(a) * 0.7); ring.add(c); }
    const body = kit.blob(0.3, F.m(GL.deep), undefined, 1.1, 0.8, 1.2); body.position.y = 0.15; r.inner.add(body);
    const e = F.eyes('glow'); e.scale.setScalar(0.6); e.position.set(0, 0.38, 0.3); r.inner.add(e);
    r.legs = []; for (let i = 0; i < 6; i++) { const side = i < 3 ? -1 : 1; const leg = kit.group(); const s = kit.cyl(0.025, 0.03, 0.45, F.m(GL.deep), 5); s.rotation.z = Math.PI / 2; s.position.x = 0.22; leg.add(s); leg.position.set(side * 0.2, 0.25, -0.15 + (i % 3) * 0.15); leg.scale.x = side; r.inner.add(leg); r.legs.push(leg); }
    const chain = kit.cyl(0.03, 0.03, 6, F.m(GL.iron), 4); chain.position.y = 0.4; r.inner.add(chain); r.chain = chain;
    return r.root;
  },
  create: (part, ctx) => new Chandelier(part, ctx),
});

// ============================================================ 15. Lamp Moth: steals your lantern
class LampMoth extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, hp: 1, flying: true }); this.hasLamp = false; }
  act(dt, ctx) {
    const p = this.plr(); const d = this.dist();
    if (this.hasLamp) { this.flyTo(this.home.x, this.home.y + 3, this.home.z, 4, dt, 2); return; }
    const lantern = ctx.equipment?.has?.('gloom_lantern') || ctx.equipment?.has?.('gloom_candle_staff');
    if (p && d < (lantern ? 14 : 6)) this.flyTo(p.pos.x + Math.sin(this.t * 3) * 0.6, p.pos.y + 1.2 + Math.sin(this.t * 5) * 0.3, p.pos.z + Math.cos(this.t * 3) * 0.6, lantern ? 4.5 : 2.5, dt, 3);
    else this.flyTo(this.home.x + Math.sin(this.t * 1.4) * 1.5, this.home.y + Math.sin(this.t * 2.3) * 0.5, this.home.z + Math.cos(this.t * 1.1) * 1.5, 2, dt, 2);
  }
  onTouch(p, ctx) {
    const eq = ctx?.equipment ?? this.ctx.equipment; const id = eq?.has?.('gloom_lantern') ? 'gloom_lantern' : eq?.has?.('gloom_candle_staff') ? 'gloom_candle_staff' : null;
    if (id && !this.hasLamp && eq.recovery?.takeBy(this, id, 'hasLamp')) { this.sfx('whoosh', { pitch: 1.6 }); this.ctx.game?.toast?.('A Lamp Moth stole your light! Catch it!'); return; }
    if (!this.hasLamp) super.onTouch(p, ctx);
  }
  onDeath() { this.ctx.equipment?.recovery?.release(this, (type, props) => this.drop(type, props)); }
  dispose() { this.ctx.equipment?.recovery?.release(this); super.dispose(); }
  animate() { const f = Math.sin(this.t * 22); this.rig.wings.forEach((w, i) => (w.rotation.y = (i ? 1 : -1) * (0.3 + f * 0.6))); this.rig.lamp.visible = !!this.hasLamp; }
}
export const lampMoth = en({
  id: 'gloom_lamp_moth', label: 'Lamp Moth', description: 'Fluffy moth drawn to light: it snatches your lantern and flutters off. Bop it to get it back.', size: [1, 0.7, 0.8], tier: 1, tags: ['moth', 'flying', 'thief'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(0.6);
    const body = kit.capsule(0.13, 0.25, F.m(0xcbb8e8)); body.rotation.x = Math.PI / 2; body.position.set(0, 0.25, -0.2); r.inner.add(body);
    const fluff = kit.blob(0.17, F.m(0xffffff)); fluff.position.set(0, 0.18, 0.1); r.inner.add(fluff);
    const e = F.eyes('round'); e.scale.setScalar(0.45); e.position.set(0, 0.38, 0.22); r.inner.add(e);
    for (const sx of [-1, 1]) { const ant = kit.cyl(0.01, 0.01, 0.3, F.m(GL.deep), 4); ant.position.set(sx * 0.06, 0.48, 0.15); ant.rotation.z = -sx * 0.4; ant.rotation.x = 0.4; r.inner.add(ant); }
    r.wings = [-1, 1].map((sx) => { const w = kit.group(); w.position.set(sx * 0.08, 0.3, 0); const wm = kit.blob(0.28, F.m(GL.lilac, { transparent: true, opacity: 0.9 }), undefined, 1.4, 0.1, 1); wm.position.set(sx * 0.35, 0, 0); w.add(wm); const spot = kit.sphere(0.07, emis(F, GL.pumpkin, 0.6)); spot.scale.y = 0.3; spot.position.set(sx * 0.4, 0.03, 0.05); w.add(spot); r.inner.add(w); return w; });
    const lamp = kit.box(0.18, 0.22, 0.18, emis(F, GL.flame, 1)); lamp.position.set(0, -0.15, 0); r.inner.add(lamp); r.lamp = lamp;
    return r.root;
  },
  create: (part, ctx) => new LampMoth(part, ctx),
});

// ============================================================ 17. Bog Hand: grabs your ankles from the marsh
class BogHand extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.0, hp: 1, gravity: 0, contactDamage: 0 }); this.noPhysics = true; this.up = 0; this.grabT = 0; this.cool = 0; this.stompable = false; }
  canBeHit() { return this.up > 0.5; }
  act(dt) {
    const p = this.plr(); this.cool -= dt;
    const near = p && !this.playerHidden() && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.2 && Math.abs(p.pos.y - this.pos.y) < 1;
    if (this.state === 'idle' && near && this.cool <= 0) { this.setState('grab'); this.sfx('splash', { pitch: 0.7 }); this.fx('splash', this.pos, { count: 10 }); }
    if (this.state === 'grab') {
      this.up = Math.min(1, this.up + dt * 6);
      if (near && p.vel) { p.vel.x *= 0.15; p.vel.z *= 0.15; if (this.stateT > 0.25 && !this.bit) { this.bit = true; this.hurtPlayer(1, 0.4); } }
      if (this.stateT > 1.6) { this.setState('idle'); this.cool = 1.5; this.bit = false; }
    } else this.up = Math.max(0, this.up - dt * 2);
  }
  animate() { const r = this.rig; r.hand.position.y = lerp(-1.0, 0, this.up); r.fingers.forEach((f, i) => (f.rotation.x = this.state === 'grab' && this.stateT > 0.2 ? -0.9 : -0.2 + Math.sin(this.t * 6 + i) * 0.1)); r.ripple.scale.setScalar(1 + Math.sin(this.t * 3) * 0.1); }
}
export const bogHand = en({
  id: 'gloom_bog_hand', label: 'Bog Hand', description: 'Lurks under a marsh ripple: steps on it and a slimy hand grabs your ankles (slows and nips). Hit it while it is up.', size: [1, 1, 1], tier: 1, tags: ['swamp', 'trap', 'hand'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1);
    const rip = kit.torus(0.45, 0.03, kit.glow(GL.slime, { opacity: 0.6 })); rip.geometry.translate(0, -(0.45 + 0.03), 0); rip.rotation.x = Math.PI / 2; rip.position.y = 0.02; r.inner.add(rip); r.ripple = rip;
    const hand = kit.group(); r.inner.add(hand); r.hand = hand; const hm = F.m(0x6a9a5a);
    const arm = kit.cyl(0.14, 0.18, 0.7, hm, 8); hand.add(arm); const palm = kit.blob(0.2, hm, undefined, 1.1, 0.8, 0.6); palm.position.y = 0.65; hand.add(palm);
    r.fingers = []; for (let i = 0; i < 4; i++) { const f = kit.group(); f.position.set(-0.14 + i * 0.095, 0.92, 0); const c = kit.capsule(0.04, 0.16, hm); f.add(c); hand.add(f); r.fingers.push(f); }
    const th = kit.group(); th.position.set(0.2, 0.75, 0.05); th.rotation.z = -0.8; th.add(kit.capsule(0.045, 0.12, hm)); hand.add(th);
    const wart = kit.sphere(0.04, F.m(GL.moss)); wart.position.set(0.05, 0.8, 0.12); hand.add(wart);
    return r.root;
  },
  create: (part, ctx) => new BogHand(part, ctx),
});

// ============================================================ 18. Witchling on Besom: circles high and dive-bombs with hex bolts
class Witchling extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.2, hp: 2, flying: true }); this.ang = 0; this.cd = 2; }
  act(dt, ctx) {
    const d = this.dist(); const p = this.plr(); this.ang += dt * 0.9;
    const cx = d < 18 ? p.pos.x : this.home.x, cz = d < 18 ? p.pos.z : this.home.z;
    if (this.state === 'dive') { this.flyTo(this.tgt.x, this.tgt.y, this.tgt.z, 11, dt, 4); if (this.stateT > 1.1) this.setState('idle'); return; }
    this.flyTo(cx + Math.cos(this.ang) * 5, this.home.y + 1 + Math.sin(this.t) * 0.5, cz + Math.sin(this.ang) * 5, 6, dt, 2);
    if (d < 16 && (this.cd -= dt) <= 0) {
      this.cd = 2.4;
      if (Math.random() < 0.5) { this.tgt = p.pos.clone().setY(p.pos.y + 0.8); this.setState('dive'); this.sfx('whoosh', { pitch: 1.2 }); this.showAlert(0.4); }
      else { const c = this.center(); ctx.combat?.fire?.('gloom_hex_bolt', { from: c, dir: _v2.set(p.pos.x - c.x, p.pos.y + 0.8 - c.y, p.pos.z - c.z).normalize(), owner: this }); this.sfx('zap', { pitch: 1.3 }); }
    }
  }
  animate() { const r = this.rig; r.inner.rotation.z = Math.sin(this.t * 2) * 0.15; r.cape.rotation.x = 0.3 + Math.sin(this.t * 10) * 0.15; r.inner.rotation.x = this.state === 'dive' ? 0.4 : 0; }
}
export const witchling = en({
  id: 'gloom_witchling', label: 'Witchling on Besom', description: 'Giggly little witch on a broom: circles overhead, throws hex bolts and dive-bombs', size: [1.4, 1.3, 1.4], tier: 1, tags: ['witch', 'flying', 'broom'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(1.2);
    const broom = kit.group(); broom.position.y = 0.35; const stick = kit.cyl(0.04, 0.04, 1.4, F.m(GL.wood), 6); stick.rotation.x = Math.PI / 2; stick.position.z = -0.7; broom.add(stick);
    const bristle = kit.cone(0.22, 0.5, F.m(GL.gold), 8); bristle.rotation.x = Math.PI / 2; bristle.position.z = -1.0; bristle.position.y = 0; broom.add(bristle); r.inner.add(broom);
    const dress = kit.cone(0.3, 0.55, F.m(GL.violet), 10); dress.position.y = 0.3; r.inner.add(dress);
    const head = kit.sphere(0.22, F.m(0x9be08a)); head.position.y = 0.75; r.inner.add(head);
    const e = F.eyes('round'); e.scale.setScalar(0.5); e.position.set(0, 0.97, 0.18); r.inner.add(e);
    const hat = kit.cone(0.22, 0.55, F.m(GL.deep), 10); hat.position.y = 1.08; hat.rotation.z = -0.3; r.inner.add(hat); const brim = kit.cyl(0.36, 0.36, 0.03, F.m(GL.deep), 14); brim.position.y = 1.08; r.inner.add(brim);
    const band = kit.cyl(0.22, 0.22, 0.06, F.m(GL.pumpkin), 12); band.position.y = 1.1; r.inner.add(band);
    const cape = kit.group(); cape.position.set(0, 0.7, -0.15); const cm = kit.box(0.4, 0.5, 0.03, F.m(GL.plum)); cm.position.y = -0.5; cape.add(cm); r.inner.add(cape); r.cape = cape;
    return r.root;
  },
  create: (part, ctx) => new Witchling(part, ctx),
});

// ============================================================ MB: Headless Coachman
class Coachman extends Gloomy {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 2.2, hp: 6, boss: true, stompable: false }); this.cd = 2; this.heavy = true; this.noPush = true; this.stompBounceOnly = true; this.dir = new THREE.Vector3(); this.headMarks = []; }
  planThrow(p){
    const side = fwd(yawOf(p.pos.x-this.pos.x,p.pos.z-this.pos.z) + Math.PI/2);
    for(let i=0;i<3;i++){
      const target=this.headMarks[i]??={ring:impactRing(this,i===1?0xff5020:0xff9b19)};
      target.mark=floorMark(this,p.pos.clone().addScaledVector(side,(i-1)*2.15));
      target.shot=null;
    }
    this.sfx('cast',{pitch:.75});
  }
  throwHeads(){
    const id='gloom_pumpkin_head',rec=getProjectile(id);
    const origin=this.pos.clone().addScaledVector(fwd(this.yaw),.45*this.sc);
    origin.y+=2.75*this.sc;
    for(const target of this.headMarks){
      const duration=THREE.MathUtils.clamp(Math.sqrt(origin.distanceTo(arenaPoint(this,target.mark))/10),.76,1.4);
      const velocity=lobVelocity(this,rec,origin,target.mark,duration);
      target.shot=this.ctx.combat?.fire?.(id,{from:origin.clone(),owner:this,
        speedMul:velocity.length()/rec.speed,dir:velocity.normalize()});
      if(!target.shot)target.mark=null;
    }
    this.thrown=true;this.sfx('whoosh');
  }
  cancelTell(){
    this.guide?.hide();
    if(this.state==='windup'||this.state==='throw'){
      this.setState('idle');this.cd=1.25;
      this.thrown=false;
      for(const t of this.headMarks)if(!t.shot){t.ring.hide();t.mark=null}
    }
  }
  onStun(){this.cancelTell()}
  stopAttacks(){
    this.cancelTell();
    for(const t of this.headMarks){t.ring.hide();t.mark=t.shot=null}
    clearBossShots(this);
  }
  act(dt, ctx) {
    const d = this.toPlayer(_v1); const p = this.plr();
    if (!this.awake) { if (d < 16) { this.awake = true; this.showAlert(1); this.sfx('neigh'); ctx.game?.toast?.('The Headless Coachman rides!'); } else return; }
    switch (this.state) {
      case 'idle': case 'patrol':
        this.stopH(dt, 20); this.turnToPlayer(3, dt);
        if ((this.cd -= dt) <= 0) { if (Math.random() < 0.55) { this.setState('windup'); this.sfx('neigh'); } else { this.setState('throw'); } }
        break;
      case 'windup': {
        this.stopH(dt);
        if (this.stateT < 0.52) this.turnToPlayer(6, dt);
        this.poke(Math.sin(this.stateT * 30) * 0.02);
        this.guide ??= strikeGuide(this, 0x6c278a, GL.slime);
        const path = surfaceLine(this, this.yaw, 10, surfaceHeight(this) + 0.08);
        this.guide.draw(path, this.yaw, this.body.radius, this.stateT < 0.52 ? 0.42 : 0.7);
        if (this.stateT > 0.8) {
          this.guide.hide(); this.dir.copy(fwd(this.yaw));
          this.setState('charge'); this.sfx('gallop');
        }
        break;
      }
      case 'charge':
        this.body.vel.x = this.dir.x * 13; this.body.vel.z = this.dir.z * 13;
        if ((this.stateT * 6) % 1 < 0.1) this.fx('dust', this.pos, { count: 4 });
        if (this.stateT > 0.25 && (this.wallHit(dt) || this.ledgeAhead(1.2))) { this.stopH(dt, 200); this.body.vel.x = this.body.vel.z = 0; this.setState('dazed'); this.stun(3); this.shake(0.4, 300); this.sfx('break'); this.stompable = true; this.stompBounceOnly = false; }
        else if (this.stateT > 2.2) { this.setState('idle'); this.cd = 1.5; }
        break;
      case 'throw':
        this.stopH(dt); this.turnToPlayer(5, dt);
        if (!this.thrown&&!this.headMarks.some(t=>t.mark)) this.planThrow(p);
        if (this.stateT >= .55 && !this.thrown) this.throwHeads();
        if (this.stateT > 1.2) { this.thrown = false; this.setState('idle'); this.cd = 1.6; }
        break;
      case 'dazed': if (this.stunT <= 0 || this.stateT > 3) { this.setState('idle'); this.cd = 1.2; this.stompable = false; this.stompBounceOnly = true; } break;
    }
  }
  think(dt, ctx) { if (this.stunT > 0 && this.state === 'dazed') { this.stunT -= dt; this.stopH(dt, 40); this.act(dt, ctx); return; } super.think(dt, ctx); }
  onActiveChange(on) { if (!on) this.stopAttacks(); }
  dispose(){this.stopAttacks();super.dispose()}
  onDeath() { this.stopAttacks(); this.drop('gloom_token_capsule'); this.fx('confetti', this.center(), { count: 40 }); this.ctx.game?.toast?.('The Coachman tips his (missing) hat. Defeated!'); }
  animate(dt) {
    for(const t of this.headMarks){
      if(!t.mark)continue;
      if(t.shot&&(t.shot.alive===false||t.shot.fromPlayer)){
        t.mark=t.shot=null;t.ring.hide();continue;
      }
      t.ring.draw(arenaPoint(this,t.mark),getProjectile('gloom_pumpkin_head').splash,.72+.24*Math.cos(this.t*12));
    }
    const r = this.rig; const sp = Math.hypot(this.body.vel.x, this.body.vel.z);
    r.legs.forEach((l, i) => (l.rotation.x = Math.sin(this.t * (sp > 1 ? 16 : 3) + i * 1.6) * (sp > 1 ? 0.7 : 0.1)));
    r.wheels.forEach((w) => (w.rotation.x += sp * dt / (0.48 * this.sc)));
    const toss = this.state === 'throw' ? Math.max(0, 1 - Math.abs(this.stateT - 0.55) / 0.52) : 0;
    r.head.position.set(0.7 - 0.6 * toss, 2.35 + Math.sin(this.t * 3) * 0.08 + 0.5 * toss, -0.6 + toss);
    r.head.rotation.y = Math.sin(this.t) * 0.5;
    r.head.scale.setScalar(this.thrown ? THREE.MathUtils.clamp((this.stateT-.8)*2.5,.001,1) : 1 + .2*toss);
    r.dizzy.visible = this.stunT > 0;
    if (this.stunT > 0) {r.dizzy.rotation.y+=dt*4;this.guide?.hide()}
    r.whip.rotation.z = this.state === 'windup' ? Math.sin(this.t * 20) * 0.8 : 0.3;
    this.setOpacity(1);
  }
}
export const headlessCoachman = en({
  id: 'gloom_headless_coachman', label: 'Headless Coachman (mini-boss)', description: 'Spectral horse-and-cart driver: charges in lines and lobs flaming pumpkin heads. Make him crash into a wall, then stomp him while dazed.', size: [2.4, 2.8, 3.4], tier: 2, tags: ['boss', 'miniboss', 'horse', 'carriage'],
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(2.2); const hm = ghostMat(F, 0xc8f0ff, 0.8);
    const brass=emis(F,GL.gold,.37),lacquer=emis(F,GL.violet,.33),magic=emis(F,GL.slime,.98);
    const horse=kit.group();horse.position.z=.61;r.inner.add(horse);
    const body=kit.capsule(.35,.78,hm);
    body.rotation.x=Math.PI/2;body.position.set(0,.76,-.74);horse.add(body);
    const neck=kit.capsule(.21,.54,hm);
    neck.rotation.x=.54;neck.position.set(0,.72,.24);horse.add(neck);
    const mane=kit.group();horse.add(mane);
    for(let j=0;j<4;j++){
      const tuft=kit.cone(.14,.47-j*.05,magic,6);
      tuft.position.set(0,1.55-j*.17,.63-j*.11);tuft.rotation.x=-1.75;mane.add(tuft);
    }
    const head=kit.blob(.29,hm,undefined,1,.96,1.33);
    head.position.set(0,1.25,.84);horse.add(head);
    const muzzle=kit.blob(.21,hm,undefined,1.1,.96,1.08);
    muzzle.position.set(0,1.19,1.09);horse.add(muzzle);
    const band=kit.torus(.192,.034,brass);band.scale.x=1.12;band.position.set(0,1.175,1.16);horse.add(band);
    const eyes=F.eyes('glow');eyes.scale.setScalar(.76);eyes.position.set(0,1.59,1.094);horse.add(eyes);
    for(const side of [-1,1]){
      const ear=kit.cone(.085,.28,hm,6);
      ear.position.set(side*.156,1.68,.73);ear.rotation.z=-side*.26;horse.add(ear);
      const nose=kit.blob(.041,lacquer,undefined,1,.78,.64);
      nose.position.set(side*.087,1.37,1.28);horse.add(nose);
      spar(kit,horse,[side*.206,1.47,1.12],[side*.324,.82,-.22],.024,lacquer);
      spar(kit,horse,[side*.34,.85,.36],[side*.46,.82,-1.03],.058,brass);
    }
    r.legs=[];
    for(const [x,z] of [[-.2,.42],[.2,.42],[.2,-.42],[-.2,-.42]]){
      const leg=kit.group();leg.position.set(x,.72,z);
      const shin=kit.capsule(.081,.52,hm);shin.position.y=-.68;leg.add(shin);
      const hoof=kit.cyl(.092,.13,.156,lacquer,8);hoof.position.y=-.72;leg.add(hoof);
      const shoe=kit.cyl(.125,.13,.056,magic,8);shoe.position.y=-.72;leg.add(shoe);
      horse.add(leg);r.legs.push(leg);
    }
    const cart=kit.group();cart.position.z=-.8;r.inner.add(cart);
    const bed=F.panel(1.6,.7,1.4,GL.deep,.08);bed.position.y=.45;cart.add(bed);
    for(const y of [.45,1.1]){
      const trim=kit.box(1.64,.078,1.44,brass);trim.position.y=y;cart.add(trim);
    }
    const back=F.panel(1.44,.46,.11,GL.violet,.04);back.position.set(0,.57,-.69);cart.add(back);
    const crest=kit.star(.205,.045,magic);crest.position.set(0,.60,-.772);cart.add(crest);
    r.wheels=[];
    for(const side of [-1,1]){
      const wheel=kit.group();wheel.position.set(side*.86,.48,0);
      const rim=kit.torus(.42,.06,F.m(GL.wood));rim.rotation.y=Math.PI/2;rim.position.y=-.48;wheel.add(rim);
      for(let j=0;j<4;j++){
        const spoke=kit.box(.047,.82,.047,brass);spoke.position.y=-.41;
        const pivot=kit.group(spoke);pivot.rotation.x=j*Math.PI/4;wheel.add(pivot);
      }
      const hub=kit.sphere(.107,magic);hub.position.y=-.107;wheel.add(hub);
      cart.add(wheel);r.wheels.push(wheel);
      const lamp=kit.group();lamp.position.set(side*.702,.87,-.76);
      lamp.add(kit.cyl(.12,.085,.24,magic,6));
      const lid=kit.cone(.154,.13,brass,6);lid.position.y=.24;lamp.add(lid);cart.add(lamp);
    }
    const driver=kit.group();driver.position.set(0,1.15,.2);cart.add(driver);
    const coat=kit.cyl(.26,.39,.87,lacquer,10);driver.add(coat);
    const cape=kit.cyl(.24,.48,.39,emis(F,GL.plum,.22),9);cape.position.set(0,.50,-.06);driver.add(cape);
    const collar=kit.cyl(.27,.209,.154,brass,10);collar.position.y=.86;driver.add(collar);
    const glow=kit.cyl(.195,.195,.054,magic,10);glow.position.y=1;driver.add(glow);
    for(const side of [-1,1]){
      spar(kit,driver,[side*.21,.69,.04],[side*.44,.47,.36],.121,lacquer);
      const hand=kit.sphere(.118,hm);hand.position.set(side*.44,.34,.36);driver.add(hand);
    }
    const whip=kit.group();whip.position.set(-.44,.47,.36);
    spar(kit,whip,[0,-.15,0],[0,1,.19],.027,F.m(GL.wood));
    spar(kit,whip,[0,1,.19],[0,1.11,.52],.018,magic);
    driver.add(whip);r.whip=whip;
    const lantern=kit.group();lantern.position.set(.7,2.35,-.6);r.inner.add(lantern);r.head=lantern;
    lantern.add(pumpkin(kit,F,.28,{angry:true}));
    const hat=kit.cyl(.18,.2,.35,lacquer,10);hat.position.y=.5;lantern.add(hat);
    const brim=kit.cyl(.298,.31,.05,lacquer,10);brim.position.y=.455;lantern.add(brim);
    const ribbon=kit.cyl(.201,.207,.065,magic,10);ribbon.position.y=.52;lantern.add(ribbon);
    const ring = kit.group(); ring.visible = false; r.dizzy = ring;
    ring.position.set(0, 2.9, -0.6); r.inner.add(ring);
    for (let j = 0; j < 4; j++) {
      const a = j * Math.PI / 2, star = kit.star(0.15, 0.04, emis(F, j % 2 ? GL.gold : GL.lilac, 1));
      star.position.set(Math.sin(a) * 0.63, j % 2 ? 0.1 : 0, Math.cos(a) * 0.63);
      star.rotation.y = a; ring.add(star);
    }
    return r.root;
  },
  create: (part, ctx) => new Coachman(part, ctx),
});

// ============================================================ B: Countess Vesper
class Vesper extends Gloomy {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.7, height: 2.2, hp: 10, boss: true, flying: true, stompable: false, ghost: false }); this.cd = 2; this.spots = [];
    const R = Math.max(4, +this.props.arena || 8);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * T; this.spots.push(new THREE.Vector3(this.home.x + Math.sin(a) * R, this.home.y + 1.2, this.home.z + Math.cos(a) * R)); }
    this.spots.push(this.home.clone().setY(this.home.y + 1.2)); this.cur = 5; this.weak = { magic: 1.5 }; this.alpha = 1;
    this.bossPhases = [0.5]; this.mirrorFrames = []; this.nextMirror = null; this.court = []; this.lastShot = 0; this.hexClock = 0;
  }
  act(dt, ctx) {
    const d = this.toPlayer(_v1); const p = this.plr();
    if (!this.awake) { if (d < 18) { this.awake = true; this.sfx('cast', { pitch: 0.5 }); ctx.game?.toast?.('Countess Vesper: "Welcome to my masquerade, darling!"'); this.mirrors(); } else { this.vel.set(0, 0, 0); return; } }
    const sp = this.spots[this.cur];
    switch (this.state) {
      case 'idle': case 'patrol':
        this.flyTo(sp.x, sp.y + Math.sin(this.t * 2) * 0.3, sp.z, 3, dt, 3); this.turnToPlayer(4, dt);
        if ((this.cd -= dt) <= 0) { const r = Math.random(); this.setState(r < 0.35 ? 'vanish' : r < 0.7 ? 'bolts' : 'bats'); }
        break;
      case 'vanish': {
        if (this.nextMirror === null) {
          do this.nextMirror = (Math.random() * this.spots.length) | 0;
          while (this.nextMirror === this.cur);
        }
        const site = this.spots[this.nextMirror];
        if (this.sigil) {
          this.sigil.visible = true;
          this.sigil.position.copy(site);
          if (this.gravityFrame) this.sigil.position.applyQuaternion(this.gravityFrame.q);
          const normal = this._mirrorNormals?.[this.nextMirror];
          if (normal) this.sigil.quaternion.setFromUnitVectors(_v2.set(0, 1, 0), normal);
          else if (this.gravityFrame) this.sigil.quaternion.copy(this.gravityFrame.q);
          else this.sigil.quaternion.identity();
          this.sigil.rotateY(this.stateT * 6);
        }
        this.alpha = Math.max(0, 1 - this.stateT * 3);
        if (this.stateT > 0.4) {
          this.fx('poof', this.center(), { count: 14, color: GL.plum });
          this.cur = this.nextMirror; this.nextMirror = null;
          this.pos.copy(site); this.vel.set(0, 0, 0);
          this.fx('magic', this.center(), { count: 20, color: GL.red });
          this.sfx('whoosh', { pitch: 0.7 }); this.setState('appear');
        }
        break;
      }
      case 'appear': this.alpha = Math.min(1, this.stateT * 3); if (this.stateT > 0.5) { if (this.sigil) this.sigil.visible = false; this.setState('bolts'); } break;
      case 'bolts':
        this.vel.multiplyScalar(0.9); this.turnToPlayer(6, dt);
        // The fan opens before each note. An even cadence leaves room to
        // dodge the first heart before the second leaves her hand.
        // Stun pauses this clock. Resuming a delayed cast must never
        // squeeze three overdue shots into three consecutive updates.
        this.hexClock+=dt;
        if (p && this.lastShot<4 && this.hexClock+1e-6 >= (this.lastShot+1)*.35) {
          this.lastShot++;
          const from=this.center();from.y+=.5*this.sc;
          const aim=ctx.worldRef?.gravity?.aimPoint?.(p,.8,_v2)??_v2.copy(p.pos).setY(p.pos.y+.8);
          ctx.combat?.fire?.('gloom_vesper_bolt',{from,dir:aim.sub(from).normalize(),owner:this});
          this.sfx('zap',{pitch:.8+this.lastShot*.07});
        }
        if (this.hexClock>2) { this.setState('idle'); this.cd = 1.4; this.lastShot=this.hexClock=0; }
        break;
      case 'bats':
        this.vel.multiplyScalar(0.9); this.turnToPlayer(4, dt);
        if (this.stateT > 0.5 && !this.batted) {
          this.batted = true; this.sfx('roar', { pitch: 1.6 });
          const n=this.hp < this.maxHp/2?4:3;
          this.court=this.court.filter(bat=>bat.alive!==false&&!bat.dead);
          const count=Math.min(n,6-this.court.length);
          for(let i=0;i<count;i++){
            const a=i*T/count;
            const bat=ctx.spawn?.('gloom_bat',{pos:[this.pos.x+Math.sin(a)*1.5,this.pos.y+1,this.pos.z+Math.cos(a)*1.5]});
            if(bat)this.court.push(bat);
          }
        }
        if (this.stateT > 1.2) { this.batted = false; this.setState('curtsy'); this.sfx('cheer', { pitch: 1.3, volume: 0.4 }); }
        break;
      case 'curtsy': // vulnerable: she floats down for a bow
        this.flyTo(sp.x, sp.y - 1.15, sp.z, 6, dt, 4);
        // The site is 1.2 m above its own floor. Respect the hem clearance
        // even when the damped descent would overshoot a short bow.
        this.vel.y = Math.max(this.vel.y, (sp.y - 1.15 - this.pos.y) / Math.max(1e-6, dt));
        this.stompable = true; this.rig.spin.rotation.x = Math.min(0.5, this.stateT);
        if (this.stateT > 2.6) { this.stompable = false; this.rig.spin.rotation.x = 0; this.setState('vanish'); }
        break;
    }
  }
  mirrors() { const kit = this.ctx.kit; if (!kit) return; const F = gk(kit); for (const s of this.spots.slice(0, 5)) { const g = kit.group(); const fr = kit.torus(0.6, 0.08, F.m(GL.gold)); fr.scale.y = 1.5; g.add(fr); const gl = kit.mesh(new THREE.CircleGeometry(0.6, 20), F.m(0xbfe8ff, { transparent: true, opacity: 0.5, emissive: 0x7aa8d8, emissiveIntensity: 0.4 })); gl.scale.y = 1.5; gl.position.y = 0.9; g.add(gl); g.position.set(s.x, s.y - 1.2, s.z); g.lookAt(this.home.x, s.y - 1.2, this.home.z);
      if(this.gravityFrame){
        const f=this.gravityFrame;
        g.position.copy(s).applyQuaternion(f.q);g.quaternion.premultiply(f.q);
        const up=new THREE.Vector3(0,1,0).applyQuaternion(f.q);
        const normal=this._mirrorNormals?.[this.spots.indexOf(s)]||up;
        g.position.addScaledVector(normal,-1.2);
        g.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(up,normal));
      }
      this.mirrorFrames.push(this.addFx(g));
    }
    // Only the destination lights up. A ring of stars also identifies the
    // centre site, where there is no standing mirror.
    const sigil = kit.group();
    for (let j = 0; j < 6; j++) {
      const a = j * Math.PI / 3, star = kit.star(0.14, 0.04, emis(F, GL.gold, 1));
      star.position.set(Math.sin(a) * 0.85, 0.5 + j % 2 * 0.3, Math.cos(a) * 0.85);
      star.rotation.y = a; sigil.add(star);
    }
    sigil.visible = false; this.sigil = this.addFx(sigil);
  }
  canBeHit() { return this.alpha >= 0.25; }
  onTouch(player, ctx) { if (this.canBeHit()) super.onTouch(player, ctx); }
  onStomp(player, ctx) { if (this.canBeHit()) super.onStomp(player, ctx); }
  onActiveChange(on) {
    if(!on)this.dismiss();
    for (const mirror of this.mirrorFrames) mirror.visible = on;
    if (this.sigil) this.sigil.visible = on && (this.state === 'vanish' || this.state === 'appear');
  }
  onDamaged() { if (this.state !== 'curtsy') { this.cd = Math.min(this.cd, 0.4); } else if (Math.random() < 0.5) { this.setState('vanish'); this.stompable = false; this.rig.spin.rotation.x = 0; } }
  dismiss(){
    if(!this.ctx.worldRef?._disposed&&!this.ctx.world?._disposed){
      for(const bat of this.court)if(bat.alive!==false&&!bat.dead)this.ctx.despawn?.(bat);
    }
    this.court.length=0;
    clearBossShots(this);
  }
  dispose(){this.dismiss();super.dispose()}
  onDeath() { this.onActiveChange(false); this.drop('gloom_token_capsule'); this.fx('confetti', this.center(), { count: 60 }); this.ctx.game?.toast?.('Countess Vesper bows out... "What a delightful dance!"'); try { this.ctx.spawn?.('goal_star', { pos: [this.home.x, this.home.y + 0.2, this.home.z] }); } catch (e) {} }
  animate() {
    const r=this.rig,bolts=this.state==='bolts'&&this.lastShot<4;
    const draw=bolts?THREE.MathUtils.clamp((this.hexClock-this.lastShot*.35)/.35,0,1):0;
    const summon=this.state==='bats'?Math.min(1,this.stateT*2):0;
    this.setOpacity(this.alpha);
    r.cape.rotation.x=.2+Math.sin(this.t*3)*.1+.17*summon;
    r.fan.rotation.z=-.42+Math.sin(this.t*4)*.22+.65*draw-1.08*summon;
    r.fan.scale.x=.61+.39*Math.max(draw,summon);
    r.spell.visible=bolts;r.spell.scale.setScalar(.15+draw);
    r.skirt.rotation.y=this.t*.6;
  }
}
export const countessVesper = en({
  id: 'gloom_countess_vesper', label: 'Countess Vesper (boss)', description: 'Glamorous vampire countess: teleports between her magic mirrors, fires heart-hex bolts and summons bat storms. Stomp her when she curtsies!', size: [2, 2.6, 2], tier: 3, tags: ['boss', 'vampire', 'countess'],
  props: { arena: { type: 'number', label: 'Mirror ring radius', default: 8, min: 4, max: 16, step: 1 } },
  buildMesh(part, kit) {
    const F = gk(kit); const r = F.rigBase(2.2);
    const skirt = kit.group(); r.inner.add(skirt); r.skirt = skirt;
    const wine=emis(F,GL.red,.29),silk=emis(F,GL.violet,.31),gold=emis(F,GL.gold,.46);
    const hairMat=emis(F,0x4c296a,.38),gloss=emis(F,GL.lilac,.42);
    const sk=kit.cyl(.23,.73,1.13,wine,12);skirt.add(sk);
    const hem=kit.cyl(.697,.744,.1,gold,12);hem.position.y=.025;skirt.add(hem);
    for(let i=0;i<6;i++){
      const a=i*T/6,x=Math.sin(a),z=Math.cos(a);
      spar(kit,skirt,[x*.72,.07,z*.72],[x*.25,1.13,z*.25],.029,silk);
      const petal=kit.blob(.109,silk,undefined,1,.85,1);
      petal.position.set(x*.674,.026,z*.674);skirt.add(petal);
    }
    const bodice=kit.cyl(.31,.235,.59,silk,10);bodice.position.y=1.115;r.inner.add(bodice);
    const sash=kit.cyl(.272,.286,.105,gold,12);sash.position.y=1.045;r.inner.add(sash);
    const brooch=kit.heart(.126,emis(F,0xff6192,.66));brooch.position.set(0,1.36,.31);r.inner.add(brooch);
    const face=kit.sphere(.319,emis(F,0xfeeaff,.23));face.position.y=1.693;r.inner.add(face);
    const hair=kit.blob(.363,hairMat,undefined,1,.77,1);hair.position.set(0,1.945,-.07);r.inner.add(hair);
    const bun=kit.sphere(.18,hairMat);bun.position.set(0,2.36,-.1);r.inner.add(bun);
    const tiara=kit.cyl(.323,.307,.061,gold,14);tiara.position.y=2.239;r.inner.add(tiara);
    const eyes=F.eyes('round');eyes.scale.setScalar(.76);eyes.position.set(0,1.996,.265);r.inner.add(eyes);
    for(const side of [-1,1]){
      const fang=kit.cone(.026,.085,F.m(0xffffff),5);
      fang.rotation.x=Math.PI;fang.position.set(side*.059,1.889,.287);r.inner.add(fang);
      spar(kit,r.inner,[side*.155,2.065,.325],[side*.237,2.109,.31],.019,hairMat);
      const lock=kit.blob(.111,hairMat,undefined,.91,1.87,1.09);
      lock.position.set(side*.298,1.872,0);r.inner.add(lock);
      const jewel=kit.sphere(.047,gold);jewel.position.set(side*.305,1.819,.109);r.inner.add(jewel);
      spar(kit,r.inner,[side*.238,1.56,.016],[side*.482,1.281,.346],.105,wine);
      const hand=kit.sphere(.114,emis(F,GL.bone,.21));hand.position.set(side*.482,1.167,.346);r.inner.add(hand);
    }
    for(let j=-1;j<=1;j++){
      const peak=kit.cone(.087,j===0?.209:.141,gold,4);
      peak.position.set(j*.168,2.257,.302-.056*Math.abs(j));r.inner.add(peak);
    }
    const ruby=kit.heart(.074,wine);ruby.position.set(0,2.23,.357);r.inner.add(ruby);
    const collar=kit.cyl(.561,.286,.406,silk,10);
    collar.position.set(0,1.46,-.186);collar.scale.z=.42;r.inner.add(collar);
    const cape=kit.group();cape.position.set(0,1.62,-.19);
    const fabric=kit.cyl(.462,.821,1.41,silk,10);fabric.position.y=-1.41;fabric.scale.z=.336;cape.add(fabric);
    const lining=kit.cyl(.451,.797,1.343,wine,10);lining.position.set(0,-1.367,.066);lining.scale.z=.367;cape.add(lining);
    r.inner.add(cape);r.cape=cape;
    const fan=kit.group();fan.position.set(.482,1.284,.426);fan.rotation.z=-.42;
    const leaf=kit.mesh(new THREE.CircleGeometry(.492,16,Math.PI*.15,Math.PI*.7),
      F.m(GL.plum,{side:THREE.DoubleSide,emissive:GL.plum,emissiveIntensity:.53}));
    fan.add(leaf);
    for(let j=0;j<=6;j++){
      const a=(j/6-.5)*Math.PI*.7;
      spar(kit,fan,[0,0,.013],[Math.sin(a)*.517,Math.cos(a)*.517,.013],.016,j%2?gold:gloss);
    }
    const hinge=kit.heart(.078,gold);hinge.position.set(0,-.06,.054);fan.add(hinge);
    r.inner.add(fan);r.fan=fan;
    r.spell=kit.heart(.215,emis(F,0xff6192,.94));r.spell.position.set(0,1.463,.53);
    r.spell.visible=false;r.inner.add(r.spell);
    return r.root;
  },
  editorGizmo(part, kit) { const R = +part.props?.arena || 8; const ring = kit.sparkleRing(R, 0xd2344a); ring.position.y = 0.1; return ring; },
  create: (part, ctx) => new Vesper(part, ctx),
});

export const ENEMIES = [shylight, pumpkinHopper, webDangler, candleImp, coffinLurker, jackHex, scareCrow, gloomBat, cauldronBlob, poltergeist, wailingPortrait,
  mirrorTwin, mummyWrap, tomeBiter, chandelierSpider, lampMoth, bogHand, witchling, headlessCoachman, countessVesper];
