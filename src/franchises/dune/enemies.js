// dune enemies: Scarab Roller, Bandage Dancer, Sand Shark, Jackal Sentry, Scorpion Catapult, Mirage Twin, Canopic Hopper,
// Sun Wisp, Obsidian Golem, Vulture Glider, Sand Spout Worm, Lapis Bat, Basket Cobra, Glyph Slab. Sunbeams burn them all
// (traceBeams calls onHit with element 'light' or a custom onBeam).
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, num, styleFor } from '../../parts/enemies_base.js';
import { spawnPart } from '../../parts/mech_util.js';
import { D, C, scarabBody, wrapBody, jackalHead, canopic, glyph, glyphBand, sunDisc, ball, cylC, coneC, torusC } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const LETHAL = new Set(['star', 'crush', 'shell']);
export const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };

// ---------------------------------------------------------------- shared foe base (HP, resist/weak, loot, helpers)
export class Foe extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = num(this.props.hp, o.hp ?? 1); this.resist = o.resist || {}; this.weak = { light: 2, ...(o.weak || {}) };
    this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1; this.heavy = !!o.heavy; this.loot = o.loot ?? 'dune_sun_coin'; this.speed = num(this.props.speed, o.speed ?? 2);
    if (o.gravity === 0) this.gravity = 0;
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
    if (this.hp <= 0) this.die(el === 'light' ? 'burn' : styleFor(k), hit); else this.onHurt?.(hit);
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
    const f = fwd(this.yaw); if (d > 0.4 && (f.x * _v.x + f.z * _v.z) / d < arcCos) return false;
    return this.hurtPlayer(n, kb);
  }
  aimAt(from, out = _u) { const p = this.plr(); if (!p) return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); return out.set(p.pos.x - from.x, p.pos.y + 0.9 - from.y, p.pos.z - from.z).normalize(); }
  shoot(id, from, dir, mul = 1) { try { this.ctx.combat?.fire?.(id, { from, dir, owner: this, speedMul: mul }); } catch (e) {} }
  // fly toward a point (gravity 0 foes)
  flyTo(dt, x, y, z, speed, rate = 4) { _w.set(x - this.pos.x, y - this.pos.y, z - this.pos.z); const d = _w.length(); if (d > 0.05) { _w.multiplyScalar(speed / d); const v = this.body.vel; const k = Math.min(1, dt * rate); v.x += (_w.x - v.x) * k; v.y += (_w.y - v.y) * k; v.z += (_w.z - v.z) * k; if (Math.hypot(_w.x, _w.z) > 0.1) this.turnToward(yawOf(_w.x, _w.z), 6, dt); } return d; }
}
export function lobDir(from, to, v, g, out = new THREE.Vector3()) {
  const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y; const d = Math.hypot(dx, dz) || 1; const v2 = v * v;
  const disc = v2 * v2 - g * (g * d * d + 2 * dy * v2); const th = disc < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(disc)) / (g * d));
  return out.set((dx / d) * Math.cos(th), Math.sin(th), (dz / d) * Math.cos(th));
}
export const LOOT = (d = 'dune_sun_coin') => ({ type: 'select', label: 'Drops', options: ['none', 'dune_sun_coin', 'dune_lapis_gem', 'dune_scarab_key', 'dune_life_loop', 'dune_sun_shard', 'dune_token', 'goal_star'], default: d });
const HP = (d) => ({ type: 'number', label: 'HP', default: d, min: 1, max: 40, step: 1 });
const SPEED = (d) => ({ type: 'number', label: 'Speed', default: d, min: 0.5, max: 12, step: 0.5 });
const PATROL = { type: 'number', label: 'Patrol (m)', default: 4, min: 0, max: 20, step: 1 };
export const enemy = (id, label, description, size, extra, buildMesh, Cls) => ({
  id, category: 'enemies', label, description, size, scaleMode: 'uniform', tier: extra.tier ?? 0, tags: extra.tags || [], hidden: !!extra.hidden, boss: !!extra.boss,
  props: { ...(extra.props || {}) }, buildMesh, create: (part, ctx) => new Cls(part, ctx), max: extra.max,
});
const named = (o, n) => { o.name = n; return o; };

// ============================================================ 1. Scarab Roller
class ScarabRoller extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.9, hp: 1, speed: 2 }); this.ball = this.object3D.getObjectByName('ball'); this.legs = this.object3D.getObjectByName('legs'); this.setState('patrol'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v);
    if (this.state === 'patrol') { this.patrol(dt, this.speed); if (d < 10 && Math.abs(this.playerDY()) < 2.5) { this.showAlert(); this.setState('aim'); } }
    else if (this.state === 'aim') { this.stopH(dt); this.turnToPlayer(6, dt); this.poke(-0.1); if (this.stateT > 0.6) { this.setState('roll'); this.sfx('whoosh', { pitch: 0.7 }); } }
    else if (this.state === 'roll') { this.walk(num(this.props.charge, 7)); if (this._wall || this.stateT > 2.2 || (this.body.grounded && this.ledgeAhead(0.6))) { if (this._wall) { this.sfx('stomp'); this.fx('dust', this.center(), { count: 8, color: 0xedcf8e }); this.setState('dizzy'); } else this.setState('patrol'); this._wall = false; } this.strike(1.6, 0.5, 1, 2); }
    else if (this.state === 'dizzy') { this.stopH(dt, 20); if (this.stateT > 1.6) this.setState('patrol'); }
  }
  animate(dt) { const v = Math.hypot(this.body.vel.x, this.body.vel.z); if (this.ball) this.ball.rotation.x += v * dt / 0.55; if (this.legs) this.legs.children.forEach((l, i) => { l.rotation.x = Math.sin(this.t * v * 3 + i) * 0.5; }); if (this.state === 'dizzy') this.rig.spin.rotation.y = Math.sin(this.t * 12) * 0.2; else this.rig.spin.rotation.y = 0; }
}
export const scarabRoller = enemy('dune_scarab_roller', 'Scarab Roller', 'Beetle that spots you, then charges behind a big sand ball. Bonks itself on walls (dizzy). Stomp it', [1.1, 1.2, 2],
  { tags: ['beetle', 'bug', 'charger', 'roller'], props: { hp: HP(1), speed: SPEED(2), charge: SPEED(7), patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(0.9); const b = scarabBody(kit, 0.42, 'lapis'); b.position.z = -0.25; r.inner.add(b);
    const bl = kit.group(); bl.name = 'ball'; bl.position.set(0, 0.55, 0.75); r.inner.add(bl); const s = ball(kit, 0.55, F.m('sand')); bl.add(s); for (let i = 0; i < 5; i++) { const pb = ball(kit, 0.1, F.m(i % 2 ? 'stone' : 'clay')); pb.position.set(Math.sin(i * 2.3) * 0.5, Math.cos(i * 1.7) * 0.5, Math.sin(i) * 0.2); bl.add(pb); }
    const e = F.eyes('angry'); e.scale.setScalar(0.6); e.position.set(0, 0.45, 0.3); r.inner.add(e); return r.root; }, ScarabRoller);

// ============================================================ 2. Bandage Dancer
class BandageDancer extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, hp: 3, speed: 1.8, weak: { fire: 2, light: 3 }, resist: { pierce: 0.5 } }); this.armL = this.object3D.getObjectByName('armL'); this.armR = this.object3D.getObjectByName('armR'); this.rib = this.object3D.getObjectByName('ribbons'); this.setState('shamble'); this.cd = 2; }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'shamble') { if (d < 12) this.chase(dt, this.speed, 1, 3); else this.patrol(dt, 1); if (d < 5 && this.cd <= 0) { this.setState('spin'); this.sfx('whoosh'); } }
    else if (this.state === 'spin') { this.chase(dt, 4.5, 1, 2); this.strike(1.6, -1, 1, 2.5); if (this.stateT > 2.4) { this.setState('dizzy'); this.cd = 3; } }
    else if (this.state === 'dizzy') { this.stopH(dt, 20); if (this.stateT > 1.5) this.setState('shamble'); }
  }
  onStomp(player, ctx) { if (this.state === 'spin') { this.hurtPlayer(1); return; } super.onStomp(player, ctx); }
  animate(dt) {
    const sp = this.state === 'spin'; this.rig.spin.rotation.y = sp ? this.rig.spin.rotation.y + dt * 14 : Math.sin(this.t * 2) * 0.15;
    if (this.armL) this.armL.rotation.z = sp ? -1.4 : -0.3 + Math.sin(this.t * 3) * 0.2; if (this.armR) this.armR.rotation.z = sp ? 1.4 : 0.3 - Math.sin(this.t * 3) * 0.2;
    if (this.armL) this.armL.rotation.x = sp ? 0 : -1.2; if (this.armR) this.armR.rotation.x = sp ? 0 : -1.2;
    if (this.rib) { this.rib.visible = sp; this.rib.rotation.y += dt * 6; }
    if (this.state === 'dizzy') this.rig.spin.rotation.z = Math.sin(this.t * 10) * 0.15; else this.rig.spin.rotation.z = 0;
  }
}
export const bandageDancer = enemy('dune_bandage_dancer', 'Bandage Dancer', 'Wrapped tomb dancer that whirls into a bandage tornado (can\'t stomp it mid-spin), then gets dizzy. Sunbeams and fire burn it fast', [1, 1.7, 1],
  { tags: ['mummy', 'undead', 'spinner', 'tomb'], props: { hp: HP(3), speed: SPEED(1.8), patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(1.6); const w = wrapBody(kit, 1.6); w.armL.name = 'armL'; w.armR.name = 'armR'; r.inner.add(w.g);
    const e = F.eyes('glow'); e.scale.setScalar(0.7); e.position.set(0, 0.12, 0.2); w.head.add(e); const col = kit.box(0.5, 0.08, 0.36, F.m('lapis')); col.position.y = 1.1; w.g.add(col);
    const rib = kit.group(); rib.name = 'ribbons'; rib.visible = false; rib.position.y = 0.9; r.inner.add(rib); for (let i = 0; i < 4; i++) { const s = kit.box(1.2, 0.08, 0.02, F.m('linen')); s.geometry.translate(0.8, 0, 0); s.rotation.set(0.3 * (i % 2 ? 1 : -1), (i / 4) * Math.PI * 2, 0); s.position.y = (i - 1.5) * 0.18; rib.add(s); } return r.root; }, BandageDancer);

// ============================================================ 3. Sand Shark
class SandShark extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.0, hp: 2, speed: 5, contactDamage: 0 }); this.setState('swim'); this.fin = this.object3D.getObjectByName('fin'); this.bodyM = this.object3D.getObjectByName('sbody'); this.dep = 1; this.stompable = false; }
  immune(hit) { return this.state === 'swim' && hit?.kind !== 'explosion' && hit?.kind !== 'pound'; }
  think(dt) {
    const d = this.toPlayer(_v);
    if (this.state === 'swim') { this.contactDamage = 0; this.stompable = false; if (d < 14) this.chase(dt, this.speed, 1, 4); else this.patrol(dt, 2.5); if (Math.random() < dt * 10) this.fx('dust', this.pos.clone().setY(this.pos.y + 0.1), { count: 1, color: 0xedcf8e }); if (d < 2.6 && Math.abs(this.playerDY()) < 1.5) { this.setState('breach'); this.body.vel.y = 13; this.body.grounded = false; this.sfx('roar', { pitch: 1.4 }); this.fx('dust', this.pos.clone(), { count: 14, color: 0xedcf8e }); } }
    else if (this.state === 'breach') { this.contactDamage = 1; this.walk(3); if (this.stateT > 0.25 && this.body.grounded) { this.setState('beached'); this.sfx('stomp'); } }
    else if (this.state === 'beached') { this.contactDamage = 0; this.stompable = true; this.stopH(dt, 20); if (this.stateT > 1.8) { this.setState('swim'); this.fx('dust', this.pos.clone(), { count: 10, color: 0xedcf8e }); } }
  }
  animate(dt) { const tgt = this.state === 'swim' ? 1 : 0; this.dep += (tgt - this.dep) * Math.min(1, dt * 8); if (this.bodyM) this.bodyM.position.y = -this.dep * 0.95; if (this.state === 'beached') this.rig.spin.rotation.z = Math.sin(this.t * 14) * 0.25; else this.rig.spin.rotation.z = 0; if (this.state === 'breach') this.rig.spin.rotation.x = -0.5 + this.stateT * 1.5; else this.rig.spin.rotation.x = 0; }
}
export const sandShark = enemy('dune_sand_shark', 'Sand Shark', 'Only its fin shows as it cuts through the dunes toward you, then it breaches! Strike it while it flops on the surface (pound works anytime)', [1.2, 1, 2.4],
  { tags: ['shark', 'burrow', 'sand', 'fish'], props: { hp: HP(2), speed: SPEED(5), patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(1.0); const sb = named(kit.group(), 'sbody'); r.inner.add(sb);
    const b = kit.blob(0.5, F.m('stoneDark'), undefined, 0.9, 0.8, 2.2); sb.add(b); const belly = kit.blob(0.45, F.m('sand'), undefined, 0.85, 0.5, 2.0); belly.position.y = 0.05; sb.add(belly);
    const fin = named(coneC(kit, 0.25, 0.75, F.m('clay'), 4), 'fin'); fin.scale.x = 0.35; fin.position.set(0, 1.05, -0.1); sb.add(fin); const tail = coneC(kit, 0.3, 0.6, F.m('stoneDark'), 4); tail.rotation.x = -Math.PI / 2; tail.scale.x = 0.3; tail.position.set(0, 0.45, -1.3); sb.add(tail);
    const jaw = kit.box(0.6, 0.06, 0.3, F.m('light')); jaw.position.set(0, 0.35, 0.95); sb.add(jaw); const e = F.eyes('angry'); e.scale.setScalar(0.6); e.position.set(0, 0.6, 0.85); sb.add(e);
    for (let i = 0; i < 5; i++) { const t = coneC(kit, 0.04, 0.12, F.m('light'), 4); t.rotation.x = Math.PI; t.position.set(-0.22 + i * 0.11, 0.32, 1.03); sb.add(t); } return r.root; }, SandShark);

// ============================================================ 4. Jackal Sentry (statue)
class JackalSentry extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 2.0, hp: 4, heavy: true, stompable: false, resist: { slash: 0.3, pierce: 0, shot: 0.3 }, weak: { blunt: 2 } }); this.cd = 1.5; this.eyes = this.object3D.getObjectByName('eyesGlow'); this.burstN = 0; this.awake = false; this.body.vel.set(0, 0, 0); }
  think(dt, ctx) {
    this.stopH(dt, 60); const d = this.toPlayer(_v); const p = this.plr(); const range = num(this.props.range, 13);
    const f = fwd(this.yaw); const inFront = d < range && (f.x * _v.x + f.z * _v.z) / (d || 1) > 0.3 && Math.abs(this.playerDY()) < 5;
    if (inFront || (this.awake && d < range)) { if (!this.awake) { this.awake = true; this.showAlert(); this.sfx('rumble', { pitch: 1.5 }); } this.turnToPlayer(1.2, dt); } else this.awake = false;
    this.cd -= dt;
    if (this.awake && this.cd <= 0) { const o = _w.set(this.pos.x + f.x * 0.6, this.pos.y + 1.7, this.pos.z + f.z * 0.6); this.shoot('dune_lapis_bolt', o.clone(), this.aimAt(o).clone()); this.sfx('laser', { pitch: 0.8 }); this.burstN++; this.cd = this.burstN % 3 ? 0.28 : num(this.props.interval, 2.6); }
    if (this.eyes) this.eyes.visible = this.awake;
  }
  onTouch() {}
}
export const jackalSentry = enemy('dune_jackal_sentry', 'Jackal Sentry', 'Obsidian jackal statue: wakes when you pass in front and fires bursts of lapis bolts. Tough; hammers & pounds crack it', [1.4, 2.2, 1.4],
    { tags: ['statue', 'turret', 'shooter', 'guard'], props: { hp: HP(4), range: { type: 'number', label: 'Range', default: 13, min: 4, max: 40, step: 1 }, interval: { type: 'number', label: 'Burst interval (s)', default: 2.6, min: 0.8, max: 10, step: 0.2 }, loot: LOOT('dune_lapis_gem') } },
    (part, kit) => { const F = D(kit); const r = F.rigBase(2.0); const g = r.inner; const ped = F.panel(1.3, 0.6, 1.3, 'stone', 0.05); g.add(ped); const band = glyphBand(kit, 1.2, 0.18); band.position.set(0, 0.25, 0.66); g.add(band);
      const body = kit.roundedBox(0.7, 0.8, 1.0, 0.2, F.m('obsidian')); body.position.set(0, 0.6, -0.1); g.add(body); for (const sx of [-1, 1]) { const l = kit.box(0.16, 0.6, 0.16, F.m('obsidian')); l.position.set(sx * 0.22, 0.6, 0.35); g.add(l); }
      const h = jackalHead(kit, 1.0); h.position.set(0, 1.35, 0.25); g.add(h); const eg = named(kit.group(), 'eyesGlow'); eg.visible = false; h.add(eg); for (const sx of [-1, 1]) { const e = ball(kit, 0.06, F.g(0x4f7cff, 1.2)); e.position.set(sx * 0.13, 0.22, 0.25); eg.add(e); }
      const ec = kit.group(); for (const sx of [-1, 1]) { const e = ball(kit, 0.06, F.m('gold')); e.position.set(sx * 0.13, 0.22, 0.24); ec.add(e); } h.add(ec); return r.root; }, JackalSentry);

// ============================================================ 5. Scorpion Catapult
class ScorpionCatapult extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 0.9, hp: 3, speed: 1.6, resist: { slash: 0.5 } }); this.cd = 2; this.tail = this.object3D.getObjectByName('tail'); this.fling = 0; }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (d < 3) { this.turnToPlayer(5, dt); this.stopH(dt); if (this.cd <= 0) { this.cd = 1.3; this.fling = 0.4; this.sfx('swing'); this.strike(2.4, 0.4, 1, 2); } return; }
    if (d < 18) { this.turnToPlayer(3, dt); this.stopH(dt); if (this.cd <= 0) { this.cd = num(this.props.interval, 3); this.fling = 0.5; const p = this.plr(); const from = _w.set(this.pos.x, this.pos.y + 1.6, this.pos.z).clone(); this.shoot('dune_sand_bomb', from, lobDir(from, p.pos, 13, 18, _u).clone()); this.sfx('swing', { pitch: 0.6 }); } }
    else this.patrol(dt, this.speed);
  }
  animate(dt) { if (this.fling > 0) this.fling -= dt; if (this.tail) this.tail.rotation.x = this.fling > 0 ? -1.2 + (0.5 - this.fling) * 4 : -0.2 + Math.sin(this.t * 2) * 0.1; }
}
export const scorpionCatapult = enemy('dune_scorpion_catapult', 'Scorpion Catapult', 'Armoured scorpion whose tail is a sling: lobs sand bombs from range and jabs if you get close', [1.6, 1.6, 2],
  { tags: ['scorpion', 'artillery', 'lob', 'bug'], props: { hp: HP(3), speed: SPEED(1.6), interval: { type: 'number', label: 'Lob interval', default: 3, min: 1, max: 10, step: 0.5 }, patrol: PATROL, loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(0.9); const g = r.inner; const b = kit.blob(0.55, F.m('clay'), undefined, 1, 0.5, 1.4); b.position.y = 0.2; g.add(b);
    for (let i = 0; i < 3; i++) { const p = kit.box(0.9, 0.06, 0.2, F.m('gold')); p.position.set(0, 0.68 - i * 0.02, -0.3 + i * 0.3); g.add(p); }
    for (const sx of [-1, 1]) { for (let i = 0; i < 3; i++) { const l = kit.box(0.6, 0.08, 0.08, F.m('stoneDark')); l.geometry.translate(sx * 0.3, 0, 0); l.position.set(sx * 0.45, 0.3, -0.3 + i * 0.3); l.rotation.z = -sx * 0.5; g.add(l); }
      const cl = kit.group(); cl.position.set(sx * 0.45, 0.4, 0.8); g.add(cl); cl.add(kit.blob(0.2, F.m('clay'), undefined, 1, 0.7, 1.4)); const pin = coneC(kit, 0.08, 0.35, F.m('obsidian'), 5); pin.rotation.x = Math.PI / 2; pin.position.set(sx * 0.08, 0.14, 0.3); cl.add(pin); }
    const tail = named(kit.group(), 'tail'); tail.position.set(0, 0.55, -0.7); g.add(tail); for (let i = 0; i < 4; i++) { const s = ball(kit, 0.16 - i * 0.015, F.m(i % 2 ? 'clay' : 'gold')); s.position.set(0, 0.2 + i * 0.25, -0.1 - Math.sin(i * 0.6) * 0.2); tail.add(s); }
    const cup = kit.cyl(0.22, 0.12, 0.18, F.m('obsidian'), 8); cup.position.set(0, 1.15, 0.05); tail.add(cup); const sand = ball(kit, 0.16, F.m('sand')); sand.position.set(0, 1.3, 0.05); tail.add(sand);
    const e = F.eyes('angry'); e.scale.setScalar(0.55); e.position.set(0, 0.55, 0.62); g.add(e); return r.root; }, ScorpionCatapult);

// ============================================================ 6. Mirage Twin
class MirageTwin extends Foe {
  constructor(part, ctx) {
    const clone = !!part.props?.clone; super(part, ctx, { radius: 0.45, height: 1.5, hp: clone ? 1 : 2, speed: 3.5, gravity: 0, contactDamage: clone ? 0 : 1, loot: clone ? 'none' : 'dune_sun_coin' });
    this.isClone = clone; this.ang = Math.random() * 6; this.cd = 1.5 + Math.random(); this.twin = null; this.twinCalled = false; this.mirageAge = 0; if (clone) { this.quietDeath = true; this.setOpacity(0.55); this.object3D.traverse((o) => { if (o.isMesh) o.castShadow = false; }); }
  }
  think(dt, ctx) {
    // EnemyBase.t starts at a random animation phase.
    this.mirageAge+=dt;
    if (!this.isClone && !this.twinCalled && this.mirageAge >= 0.2) { this.twinCalled = true; const e = spawnPart(ctx, 'dune_mirage_twin', _v.set(this.pos.x + 2, this.pos.y, this.pos.z), this.yaw, { clone: true }); if (e) { this.twin = e; e.twin = this; e.ang = this.ang + Math.PI; } }
    if (this.isClone && (!this.twin || this.twin.dead)) { if (this.twin?.dead || this.mirageAge > 1) { this.die('poof'); return; } }
    const p = this.plr(); const d = this.toPlayer(_v);
    if (!p || d > 18) { this.flyTo(dt, this.home.x + Math.cos(this.t) * 2, this.home.y + 1, this.home.z + Math.sin(this.t) * 2, 2); return; }
    this.ang += dt * 0.9; const R = 5.5; const tx = p.pos.x + Math.cos(this.ang) * R, tz = p.pos.z + Math.sin(this.ang) * R;
    this.flyTo(dt, tx, p.pos.y + 0.6 + Math.sin(this.t * 2) * 0.3, tz, this.speed); this.turnToPlayer(8, dt);
    if ((this.cd -= dt) <= 0) { this.cd = 2.4; const o = this.center().clone(); this.shoot('dune_sand_spit', o, this.aimAt(o).clone()); this.sfx('whoosh', { pitch: 1.6 }); }
  }
  onHit(hit, ctx) { if (this.isClone) { if (this.dying || this.dead) return false; this.fx('sparkle', this.center(), { count: 12, color: 0x3ff0dc }); toast(ctx || this.ctx, 'Just a mirage!'); this.die('poof', hit); return true; } return super.onHit(hit, ctx); }
  onDeath(style, hit) { if (!this.isClone) { super.onDeath(style, hit); if (this.twin && !this.twin.dead) this.twin.die?.('poof'); } }
  dispose() {
    const peer=this.twin;
    this.twin=null;
    if(peer?.twin===this)peer.twin=null;
    if(!this.isClone&&peer?.isClone&&!peer.dead&&!peer.dying)this.ctx.despawn?.(peer);
    super.dispose();
  }
  animate() { this.rig.spin.position.y = 0.75 + Math.sin(this.t * 3) * 0.08; if (this.isClone) this.rig.spin.scale.x = 1 + Math.sin(this.t * 9) * 0.05; }
}
export const mirageTwin = enemy('dune_mirage_twin', 'Mirage Twin', 'A floating dune sprite that splits into two shimmering copies. Only one is real (it casts a shadow and drops loot); hitting the fake pops it', [1, 1.6, 1],
  { tags: ['illusion', 'ghost', 'flying', 'trick'], props: { hp: HP(2), speed: SPEED(3.5), loot: LOOT(), clone: { type: 'bool', label: 'Is the illusion (internal)', default: false } } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(1.5); const g = r.inner;
    const robe = kit.cone(0.45, 1.0, F.m('turq'), 12); robe.position.y = 0.2; g.add(robe); const sash = kit.cyl(0.32, 0.36, 0.12, F.m('gold'), 12); sash.position.y = 0.7; g.add(sash);
    const head = kit.sphere(0.28, F.m('sand')); head.position.y = 1.0; g.add(head); const veil = kit.box(0.46, 0.18, 0.1, F.m('lapis')); veil.position.set(0, 1.12, 0.22); g.add(veil); const e = F.eyes('glow'); e.scale.setScalar(0.55); e.position.set(0, 1.32, 0.24); g.add(e);
    for (let i = 0; i < 3; i++) { const w = kit.torus(0.3 + i * 0.08, 0.02, F.m('light')); w.geometry.translate(0, -(0.32 + i * 0.08), 0); w.rotation.x = Math.PI / 2; w.position.y = 0.1 - i * 0.12; g.add(w); } return r.root; }, MirageTwin);

// ============================================================ 7. Canopic Hopper
class CanopicHopper extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.38, height: 1.1, hp: 1, speed: 3 }); this.cd = 1 + Math.random(); this.n = 0; this.lid = this.object3D.getObjectByName('lid'); this.pop = 0; }
  think(dt) {
    const d = this.toPlayer(_v);
    if (this.body.grounded) { this.stopH(dt, 30); if ((this.cd -= dt) <= 0) { this.cd = 1.1; if (d < 12) this.turnToPlayer(20, 1); else this.yaw += (Math.random() - 0.5) * 2; this.walk(d < 12 ? this.speed : 1.5); this.body.vel.y = 7; this.body.grounded = false; this.poke(0.4); this.sfx('jump', { pitch: 1.6, volume: 0.5 });
      if (d < 10 && ++this.n % 3 === 0) { this.pop = 0.5; const o = this.center().setY(this.pos.y + 1.3); this.shoot('dune_spirit_puff', o.clone(), this.aimAt(o).clone()); this.sfx('magic', { pitch: 1.4 }); } } }
  }
  animate(dt) { if (this.pop > 0) this.pop -= dt; if (this.lid) this.lid.position.y = 0.704 + (this.pop > 0 ? 0.3 : 0); }
}
export const canopicHopper = enemy('dune_canopic_hopper', 'Canopic Hopper', 'Haunted canopic jar that hops after you and pops its jackal lid to puff out spirit wisps. Cracks in one hit', [0.8, 1.2, 0.8],
  { tags: ['jar', 'pot', 'hopper', 'spirit'], props: { hp: HP(1), speed: SPEED(3), loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(1.1); const c = canopic(kit, 0.32, 'jackal'); r.inner.add(c); const e = F.eyes('round'); e.scale.setScalar(0.5); e.position.set(0, 0.32, 0.3); r.inner.add(e); return r.root; }, CanopicHopper);

// ============================================================ 8. Sun Wisp
class SunWisp extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.8, hp: 2, speed: 4, gravity: 0, resist: { fire: 0, light: 0 }, weak: { water: 2, ice: 2, light: 0 } }); this.cd = 2; this.a = Math.random() * 6; this.rays = this.object3D.getObjectByName('rays'); this.beamThrough = true; }
  onBeam() { this.hp = Math.min(this.maxHp + 1, this.hp + 0.25); this.glow = 0.6; }
  think(dt) {
    const d = this.toPlayer(_v); const p = this.plr(); this.a += dt;
    if (p && d < 14) { if (this.state === 'dive') { this.flyTo(dt, p.pos.x, p.pos.y + 0.8, p.pos.z, 9, 6); this.strike(1.2, -1, 1, 1.5); if (this.stateT > 1.2) this.setState('orbit'); }
      else { this.flyTo(dt, p.pos.x + Math.cos(this.a) * 5, p.pos.y + 3.5, p.pos.z + Math.sin(this.a) * 5, this.speed); this.cd -= dt; if (this.cd < 0.5) { this._tell = true; this.glowColor.setHex(0xffffff); this.glow = Math.min(0.85, (0.5 - this.cd) * 1.7); } else if (this._tell) { this._tell = false; this.glow = 0; } if (this.cd <= 0) { this.cd = 2.2; if (Math.random() < 0.4) this.setState('dive'); else { const o = this.center().clone(); for (const a of [-0.2, 0, 0.2]) { const dd = this.aimAt(o).clone(); dd.applyAxisAngle(new THREE.Vector3(0, 1, 0), a); this.shoot('dune_sun_spark', o, dd); } this.sfx('zap', { pitch: 1.5 }); } } } }
    else this.flyTo(dt, this.home.x + Math.cos(this.a) * 2, this.home.y + 2, this.home.z + Math.sin(this.a) * 2, 2);
  }
  animate(dt) { if (this.rays) { this.rays.rotation.z += dt * 3; this.rays.rotation.y += dt; } }
}
export const sunWisp = enemy('dune_sun_wisp', 'Sun Wisp', 'Living mote of noon: circles overhead spraying sun sparks, sometimes divebombs. Immune to fire and light (beams feed it!); water and ice douse it', [1, 1, 1],
  { tags: ['flying', 'fire', 'light', 'wisp', 'spirit'], props: { hp: HP(2), speed: SPEED(4), loot: LOOT('dune_sun_shard') } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(0.8); const c = ball(kit, 0.32, F.g('glow', 1)); c.position.y = 0.4; r.inner.add(c); const halo = ball(kit, 0.45, kit.mat(0xffd65a, { transparent: true, opacity: 0.3, emissive: 0xffb020 })); halo.position.y = 0.4; halo.castShadow = false; r.inner.add(halo);
    const rays = named(kit.group(), 'rays'); rays.position.y = 0.4; r.inner.add(rays); for (let i = 0; i < 8; i++) { const s = coneC(kit, 0.07, 0.3, F.g('gold', 1), 4); s.geometry.translate(0, 0.55, 0); s.rotation.z = (i / 8) * Math.PI * 2; rays.add(s); }
    const e = F.eyes('button'); e.scale.setScalar(0.5); e.position.set(0, 0.45, 0.3); r.inner.add(e); return r.root; }, SunWisp);

// ============================================================ 9. Obsidian Golem
class ObsidianGolem extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 2.2, hp: 6, speed: 1.4, heavy: true, resist: { slash: 0.3, pierce: 0, shot: 0.3, fire: 0.5 }, weak: { blunt: 2, water: 1.5 }, stepHeight: 0.5, loot: 'dune_lapis_gem' }); this.cd = 2; this.armL = this.object3D.getObjectByName('armL'); this.armR = this.object3D.getObjectByName('armR'); this.setState('walk'); }
  think(dt) {
    const d = this.toPlayer(_v); this.cd -= dt;
    if (this.state === 'walk') { if (d < 14) this.chase(dt, this.speed, 1, 2); else this.patrol(dt, 1); if (d < 3.5 && this.cd <= 0) { this.setState('raise'); this.sfx('roar', { pitch: 0.5 }); } }
    else if (this.state === 'raise') { this.stopH(dt, 30); if (this.stateT > 0.7) { this.setState('slam'); this.sfx('pound'); this.shake(0.35, 250); this.fx('ring', this.pos.clone(), { size: 4.5, color: 0xedcf8e }); this.fx('dust', this.pos.clone(), { count: 18, color: 0xedcf8e });
      const p = this.plr(); if (p && p.grounded !== false && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 4.2 && Math.abs(p.pos.y - this.pos.y) < 0.8) this.hurtPlayer(1, 2.5); } }
    else if (this.state === 'slam') { this.stopH(dt, 30); if (this.stateT > 1.0) { this.setState('walk'); this.cd = 2.5; } }
  }
  onStomp(player, ctx) { this.bouncePlayer(13); this.onHit({ kind: player.isPounding ? 'pound' : 'stomp', damage: 1, from: player, dir: new THREE.Vector3(0, -1, 0) }, ctx); }
  animate() { const r = this.state === 'raise' ? -2.6 * Math.min(1, this.stateT / 0.5) : this.state === 'slam' ? -0.2 : Math.sin(this.t * 3) * 0.3; if (this.armL) this.armL.rotation.x = r; if (this.armR) this.armR.rotation.x = this.state === 'walk' ? -r : r; }
}
export const obsidianGolem = enemy('dune_obsidian_golem', 'Obsidian Golem', 'Hulking volcanic-glass guardian: blades and arrows glance off; hammers, pounds and blunt hits crack it. Its slam sends a shockwave (jump!)', [1.8, 2.4, 1.4],
  { tier: 1, tags: ['golem', 'heavy', 'tank', 'stone'], props: { hp: HP(6), speed: SPEED(1.4), patrol: PATROL, loot: LOOT('dune_lapis_gem') } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(2.2); const g = r.inner; const t = kit.roundedBox(1.2, 1.0, 0.8, 0.2, F.m('obsidian')); t.position.y = 0.85; g.add(t);
    const core = ball(kit, 0.18, F.g('turq', 1)); core.position.set(0, 1.25, 0.38); g.add(core); for (let i = 0; i < 3; i++) { const cr = kit.box(0.05, 0.4, 0.02, F.g('turq', 0.8)); cr.position.set(-0.35 + i * 0.35, 0.95, 0.41); cr.rotation.z = (i - 1) * 0.5; g.add(cr); }
    const hd = kit.roundedBox(0.6, 0.5, 0.55, 0.12, F.m('obsidian')); hd.position.set(0, 1.85, 0.05); g.add(hd); const e = F.eyes('glow'); e.scale.setScalar(0.6); e.position.set(0, 2.1, 0.33); g.add(e); const crown = kit.box(0.66, 0.1, 0.6, F.m('gold')); crown.position.y = 2.3; g.add(crown);
    for (const sx of [-1, 1]) { const l = kit.box(0.35, 0.7, 0.4, F.m('obsidian')); l.position.set(sx * 0.3, 0, 0); g.add(l); const a = named(kit.group(), sx < 0 ? 'armL' : 'armR'); a.position.set(sx * 0.78, 1.65, 0); g.add(a); const arm = kit.roundedBox(0.36, 1.1, 0.36, 0.1, F.m('obsidian')); arm.position.y = -1.1; a.add(arm); const fist = kit.roundedBox(0.5, 0.45, 0.5, 0.12, F.m('stoneDark')); fist.position.y = -1.45; a.add(fist); } return r.root; }, ObsidianGolem);

// ============================================================ 10. Vulture Glider
class VultureGlider extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.8, hp: 1, speed: 5, gravity: 0 }); this.a = Math.random() * 6; this.wL = this.object3D.getObjectByName('wingL'); this.wR = this.object3D.getObjectByName('wingR'); this.setState('circle'); this.tgt = new THREE.Vector3(); }
  think(dt) {
    const p = this.plr(); const H = num(this.props.height, 6); this.a += dt * 0.7;
    if (this.state === 'circle') { this.flyTo(dt, this.home.x + Math.cos(this.a) * 5, this.home.y + H, this.home.z + Math.sin(this.a) * 5, this.speed); if (p && this.stateT > 2 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 9 && p.pos.y < this.pos.y) { this.tgt.copy(p.pos); this.setState('dive'); this.sfx('whistle', { pitch: 0.6 }); this.showAlert(); } }
    else if (this.state === 'dive') { const d = this.flyTo(dt, this.tgt.x, this.tgt.y + 0.6, this.tgt.z, 11, 5); this.strike(1.3, -1, 1, 1.5); if (d < 0.8 || this.stateT > 2) this.setState('climb'); }
    else if (this.state === 'climb') { this.flyTo(dt, this.home.x, this.home.y + H, this.home.z, this.speed); if (this.stateT > 2) this.setState('circle'); }
  }
  animate() { const f = this.state === 'dive' ? 0.9 : Math.sin(this.t * (this.state === 'climb' ? 9 : 2)) * 0.35; if (this.wL) this.wL.rotation.z = f; if (this.wR) this.wR.rotation.z = -f; this.rig.spin.rotation.x = this.state === 'dive' ? 0.6 : 0; }
}
export const vultureGlider = enemy('dune_vulture_glider', 'Vulture Glider', 'Wide-winged desert vulture that circles high and divebombs anyone below. Bop it on the way down', [2.4, 0.8, 1.2],
  { tags: ['bird', 'flying', 'diver'], props: { hp: HP(1), speed: SPEED(5), height: { type: 'number', label: 'Circle height', default: 6, min: 2, max: 20, step: 1 }, loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(0.8); const g = r.inner; const b = kit.blob(0.32, F.m('stoneDark'), undefined, 1, 0.8, 1.5); b.position.y = 0.2; g.add(b);
    const ruff = kit.torus(0.2, 0.08, F.m('linen')); ruff.geometry.translate(0, -0.28, 0); ruff.rotation.x = Math.PI / 2 - 0.3; ruff.position.set(0, 0.55, 0.35); g.add(ruff); const hd = kit.sphere(0.16, F.m('clay')); hd.position.set(0, 0.55, 0.55); g.add(hd);
    const bk = coneC(kit, 0.06, 0.22, F.m('gold'), 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.68, 0.78); g.add(bk); const e = F.eyes('angry'); e.scale.setScalar(0.35); e.position.set(0, 0.76, 0.68); g.add(e);
    for (const sx of [-1, 1]) { const w = named(kit.group(), sx < 0 ? 'wingL' : 'wingR'); w.position.set(sx * 0.25, 0.4, 0); g.add(w); const a = kit.roundedBox(1.1, 0.06, 0.55, 0.03, F.m('stoneDark')); a.position.x = sx * 0.55; w.add(a); const tip = kit.roundedBox(0.4, 0.05, 0.4, 0.02, F.m('lapis')); tip.position.set(sx * 1.2, 0, -0.05); w.add(tip); } return r.root; }, VultureGlider);

// ============================================================ 11. Sand Spout Worm
class SpoutWorm extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, hp: 2, heavy: true, stompable: true }); this.up = 0; this.cd = 0; this.neck = this.object3D.getObjectByName('neck'); this.setState('hide'); }
  immune() { return this.up < 0.4; }
  think(dt) {
    this.stopH(dt, 60); const d = this.toPlayer(_v);
    if (this.state === 'hide') { if (d < 9 && this.stateT > 1.2) { this.setState('rise'); this.sfx('rumble', { pitch: 1.6, volume: 0.5 }); this.fx('dust', this.pos.clone(), { count: 10, color: 0xedcf8e }); } }
    else if (this.state === 'rise') { this.turnToPlayer(6, dt); if (this.stateT > 0.4) { this.setState('spit'); this.cd = 0.2; } }
    else if (this.state === 'spit') { this.turnToPlayer(6, dt); if ((this.cd -= dt) <= 0) { this.cd = 0.45; const o = _w.set(this.pos.x, this.pos.y + 1.4, this.pos.z).clone(); this.shoot('dune_sand_spit', o, this.aimAt(o).clone()); this.sfx('whoosh', { pitch: 1.4 }); } if (this.stateT > 1.6) this.setState('lower'); }
    else if (this.state === 'lower') { if (this.stateT > 0.5) this.setState('hide'); }
    const tgt = this.state === 'rise' || this.state === 'spit' ? 1 : 0; this.up += (tgt - this.up) * Math.min(1, dt * 8); this.contactDamage = this.up > 0.5 ? 1 : 0;
  }
  animate() { if (this.neck) { this.neck.position.y = -1.5 + this.up * 1.5; this.neck.rotation.z = Math.sin(this.t * 5) * 0.1 * this.up; } }
}
export const spoutWorm = enemy('dune_sand_spout_worm', 'Sand Spout Worm', 'Hides in a sandy burrow, pops up to spit sand blobs, then ducks back down. Only hittable while up', [1, 1.6, 1],
  { tags: ['worm', 'burrow', 'turret', 'sand'], props: { hp: HP(2), loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(1.6); const g = r.inner; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const m = kit.blob(0.25, F.m('sandDark'), undefined, 1, 0.5, 1); m.position.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); g.add(m); } const hole = kit.cyl(0.42, 0.42, 0.03, F.m('obsidian'), 12); g.add(hole);
    const neck = named(kit.group(), 'neck'); g.add(neck); for (let i = 0; i < 5; i++) { const s = kit.cyl(0.28 - i * 0.015, 0.3 - i * 0.015, 0.32, F.m(i % 2 ? 'clay' : 'sandDark'), 10); s.position.y = i * 0.3; neck.add(s); }
    const hd = kit.sphere(0.32, F.m('clay')); hd.position.y = 1.35; neck.add(hd); const mouth = kit.cyl(0.18, 0.18, 0.1, F.m('obsidian'), 10); mouth.rotation.x = Math.PI / 2; mouth.position.set(0, 1.6, 0.27); neck.add(mouth); const e = F.eyes('slit'); e.scale.setScalar(0.5); e.position.set(0, 1.85, 0.22); neck.add(e); return r.root; }, SpoutWorm);

// ============================================================ 12. Lapis Bat
class LapisBat extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.6, hp: 1, speed: 4.5, gravity: 0 }); this.ph = Math.random() * 6; this.wL = this.object3D.getObjectByName('wingL'); this.wR = this.object3D.getObjectByName('wingR'); }
  think(dt) {
    const p = this.plr(); const d = this.toPlayer(_v);
    if (p && d < 12) { this.flyTo(dt, p.pos.x + Math.sin(this.t * 3 + this.ph) * 1.5, p.pos.y + 1.2 + Math.sin(this.t * 5) * 0.6, p.pos.z + Math.cos(this.t * 2.3 + this.ph) * 1.5, this.speed, 3); this.strike(0.9, -1, 1, 1); }
    else this.flyTo(dt, this.home.x + Math.sin(this.t + this.ph) * 1.5, this.home.y + 1.5 + Math.sin(this.t * 2) * 0.4, this.home.z + Math.cos(this.t * 0.8) * 1.5, 2);
  }
  animate() { const f = Math.sin(this.t * 22) * 0.7; if (this.wL) this.wL.rotation.z = f; if (this.wR) this.wR.rotation.z = -f; }
}
export const lapisBat = enemy('dune_lapis_bat', 'Lapis Bat', 'Blue tomb bat with gold-tipped ears that flutters at your head in jittery loops', [1.2, 0.6, 0.6],
  { tags: ['bat', 'flying', 'tomb', 'swarm'], props: { hp: HP(1), speed: SPEED(4.5), loot: LOOT('none') } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(0.6); const g = r.inner; const b = ball(kit, 0.22, F.m('lapis')); b.position.y = 0.3; g.add(b); for (const sx of [-1, 1]) { const ear = coneC(kit, 0.06, 0.18, F.m('gold'), 4); ear.position.set(sx * 0.1, 0.55, 0); g.add(ear);
      const w = named(kit.group(), sx < 0 ? 'wingL' : 'wingR'); w.position.set(sx * 0.15, 0.32, 0); g.add(w); const m = kit.box(0.5, 0.03, 0.32, F.m('lapisDark')); m.position.x = sx * 0.27; w.add(m); }
    const e = F.eyes('glow'); e.scale.setScalar(0.4); e.position.set(0, 0.38, 0.18); g.add(e); return r.root; }, LapisBat);

// ============================================================ 13. Basket Cobra
class BasketCobra extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.4, hp: 2, heavy: true }); this.up = 0; this.cd = 1; this.snake = this.object3D.getObjectByName('snake'); this.lunge = 0; }
  think(dt) {
    this.stopH(dt, 60); const d = this.toPlayer(_v); const near = d < 7; this.up += ((near ? 1 : 0) - this.up) * Math.min(1, dt * 4); this.contactDamage = this.up > 0.5 ? 1 : 0;
    if (near) { this.turnToPlayer(4, dt); this.cd -= dt; if (this.cd <= 0) { if (d < 2.4) { this.cd = 1.4; this.lunge = 0.35; this.sfx('slash', { pitch: 1.4 }); this.strike(2.6, 0.5, 1, 1.5); } else { this.cd = 2; const o = _w.set(this.pos.x, this.pos.y + 1.3, this.pos.z).clone(); this.shoot('dune_venom', o, this.aimAt(o).clone()); this.sfx('whoosh', { pitch: 1.8 }); } } }
  }
  immune() { return this.up < 0.3; }
  animate(dt) { if (this.lunge > 0) this.lunge -= dt; if (this.snake) { this.snake.position.y = -0.9 + this.up * 0.9; this.snake.rotation.z = Math.sin(this.t * 2.5) * 0.25 * this.up; this.snake.position.z = this.lunge > 0 ? 0.5 : 0; } }
}
export const basketCobra = enemy('dune_basket_cobra', 'Basket Cobra', 'Hooded cobra coiled in a woven basket: rises and sways when you come close, spits venom from afar and lunges up close', [1, 1.5, 1],
  { tags: ['snake', 'cobra', 'turret', 'spitter'], props: { hp: HP(2), loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(1.4); const g = r.inner; const bk = kit.cyl(0.45, 0.38, 0.7, F.m('clay'), 12); g.add(bk); for (let i = 0; i < 3; i++) { const b = kit.cyl(0.455 - i * 0.02, 0.455 - i * 0.02, 0.06, F.m(i % 2 ? 'gold' : 'lapis'), 12); b.position.y = 0.15 + i * 0.2; g.add(b); }
    const s = named(kit.group(), 'snake'); g.add(s); const body = kit.cyl(0.13, 0.16, 1.2, F.m('turq'), 8); body.position.y = 0.3; s.add(body); const hood = kit.blob(0.35, F.m('turq'), undefined, 1, 1.1, 0.25); hood.position.set(0, 1.15, -0.03); s.add(hood);
    const mark = glyph(kit, 'eye', 0.4, 'gold'); mark.position.set(0, 1.3, 0.07); s.add(mark); const hd = kit.blob(0.16, F.m('turq'), undefined, 1, 0.8, 1.3); hd.position.set(0, 1.5, 0.12); s.add(hd); const e = F.eyes('slit'); e.scale.setScalar(0.35); e.position.set(0, 1.68, 0.26); s.add(e);
    const ton = kit.box(0.03, 0.02, 0.18, F.m('red')); ton.position.set(0, 1.55, 0.35); s.add(ton); return r.root; }, BasketCobra);

// ============================================================ 14. Glyph Slab (floating crusher)
class GlyphSlab extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 0.9, hp: 3, gravity: 0, heavy: true, stompable: false, contactDamage: 0, loot: 'dune_sun_coin' }); this.H = num(this.props.height, 4); this.setState('hover'); this.pos.y = this.home.y + this.H; this.eye = this.object3D.getObjectByName('eye'); }
  immune(hit) { return this.state !== 'stuck' && hit?.kind !== 'explosion'; }
  think(dt) {
    const p = this.plr(); const v = this.body.vel; v.x = v.z = 0;
    if (this.state === 'hover') { v.y = (this.home.y + this.H - this.pos.y) * 3; if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.6 && p.pos.y < this.pos.y && p.pos.y > this.home.y - 1) { this.setState('shake'); this.sfx('rumble', { pitch: 1.3 }); } }
    else if (this.state === 'shake') { v.y = 0; if (this.stateT > 0.45) { this.setState('fall'); } }
    else if (this.state === 'fall') { v.y = -22; this.contactDamage = 1; if (this.pos.y <= this.home.y + 0.02 || this.body.grounded) { this.pos.y = Math.max(this.pos.y, this.home.y); v.y = 0; this.contactDamage = 0; this.setState('stuck'); this.sfx('pound'); this.shake(0.3, 200); this.fx('dust', this.pos.clone(), { count: 16, color: 0xedcf8e });
      const under = e => Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < 1.3 && e.pos.y < this.pos.y + 0.9 && e.pos.y > this.pos.y - 0.6;
      this.crushFoes(2, under);
      if (p && under(p)) this.crushHero(); } }
    else if (this.state === 'stuck') { v.y = 0; if (this.stateT > num(this.props.rest, 1.6)) this.setState('rise'); }
    else if (this.state === 'rise') { v.y = 2.5; if (this.pos.y >= this.home.y + this.H) this.setState('hover'); }
  }
  animate() { this.rig.spin.rotation.z = this.state === 'shake' ? Math.sin(this.t * 50) * 0.05 : 0; if (this.eye) this.eye.scale.y = this.state === 'stuck' ? 0.2 : 1; }
  onTouch(player) { if (this.state === 'fall') this.crushHero(); }
}
export const glyphSlab = enemy('dune_glyph_slab', 'Glyph Slab', 'Floating carved block with a watching eye: slams down when you walk under it, then sits stunned (hit it then!) before rising', [1.8, 0.9, 1.8],
  { tags: ['crusher', 'slammer', 'block', 'trap', 'stone'], props: { hp: HP(3), height: { type: 'number', label: 'Hover height', default: 4, min: 1.5, max: 15, step: 0.5 }, rest: { type: 'number', label: 'Stunned time', default: 1.6, min: 0.3, max: 6, step: 0.1 }, loot: LOOT() } },
  (part, kit) => { const F = D(kit); const r = F.rigBase(0.9); const g = r.inner; g.add(F.panel(1.8, 0.9, 1.8, 'stone', 0.08)); for (const [z, ry] of [[0.91, 0], [-0.91, Math.PI]]) { const b = glyphBand(kit, 1.6, 0.18); b.position.set(0, 0.06, z); b.rotation.y = ry; g.add(b); }
    const ew = ball(kit, 0.25, F.m('light')); ew.scale.set(1.5, 0.8, 0.3); ew.position.set(0, 0.35, 0.92); g.add(ew); const eye = named(kit.group(), 'eye'); eye.position.set(0, 0.45, 0.97); g.add(eye); const pu = ball(kit, 0.12, F.m('lapis')); pu.scale.z = 0.4; pu.position.y = -0.1; eye.add(pu);
    for (let i = 0; i < 4; i++) { const t = coneC(kit, 0.12, 0.25, F.m('obsidian'), 4); t.rotation.x = Math.PI; t.position.set(i % 2 ? 0.6 : -0.6, -0.12, i > 1 ? 0.6 : -0.6); g.add(t); } return r.root; }, GlyphSlab);

export const ENEMIES = [scarabRoller, bandageDancer, sandShark, jackalSentry, scorpionCatapult, mirageTwin, canopicHopper, sunWisp, obsidianGolem, vultureGlider, spoutWorm, lapisBat, basketCobra, glyphSlab];
