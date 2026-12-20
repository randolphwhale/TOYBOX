// fold enemies (16 regulars). Mini-boss + boss live in bosses.js. All are paper (fire x1.5 and burns, water = soggy & slow)
// unless noted (metal Stapler / Snip / Tack resist fire; the Lantern Yokai IS fire and dies to water).
import * as THREE from 'three';
import { Foe, enemy, SPEED, PATROL, LOOT, fwd, yawOf, num } from './foe.js';
import { spawnPart } from '../../parts/mech_util.js';
import { C, sheet, tri, facet, gem, pyramid, crease, crane, plane, pencil, lantern, paperDoll, flameTuft, at, named, M } from './models.js';
import { FK } from './models.js';
import { slowPlayer } from './status.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const eyesAt = (F, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); return e; };
const fire = (ctx, id, from, dir, owner, speedMul) => { try { return ctx.combat?.fire?.(id, { from, dir, owner, speedMul }); } catch (e) { return null; } };
const NUMP = (label, d, min, max, step = 0.5) => ({ type: 'number', label, default: d, min, max, step });

// ============================================================ 1. Scissor Snip
class ScissorSnip extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.1, hp: 2, speed: 2.2, loot: 'fold_paper_coin', resist: { fire: 0.5 }, material: 'metal', paper: false }); this.bl = this.object3D.getObjectByName('bl'); this.br = this.object3D.getObjectByName('br'); this.setState('walk'); }
  think(dt) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'walk') { if (d < 7 && Math.abs(this.playerDY()) < 1.6) { this.setState('open'); this.showAlert(); this.sfx('slash', { pitch: 1.6, volume: 0.5 }); } else this.patrol(dt); }
    else if (s === 'open') { this.stopH(dt); this.turnToPlayer(6, dt); if (st > 0.5) { this.setState('lunge'); this.walk(9); } }
    else if (s === 'lunge') { this.walk(9); if (this.strike(1.4, 0.3)) { this.setState('rest'); } if (st > 0.45) { this.setState('rest'); this.sfx('slash', { pitch: 1.1 }); } }
    else if (s === 'rest') { this.stopH(dt); if (st > 0.9) this.setState('walk'); }
  }
  animate() { const open = this.state === 'open' ? 0.7 : this.state === 'lunge' ? 0.05 : 0.2 + Math.abs(Math.sin(this.t * 6)) * 0.25; if (this.bl) this.bl.rotation.y = open; if (this.br) this.br.rotation.y = -open; this.rig.spin.rotation.z = Math.sin(this.t * 12) * 0.05; }
}
export const scissorSnip = enemy('fold_scissor_snip', 'Scissor Snip', 'A pair of scissors on tiny legs: spots you, opens wide... and lunges with a SNIP. Metal: barely burns', [1, 1.3, 1.2],
  { tags: ['scissors', 'walker', 'melee', 'dash', 'metal'], props: { patrol: PATROL, speed: SPEED(2.2), loot: LOOT('fold_paper_coin') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1.1); const body = kit.group(); body.position.y = 0.6; r.inner.add(body);
    for (const [nm, c] of [['bl', C.red], ['br', C.blue]]) { const b = named(kit.group(), nm); body.add(b); const bl = kit.box(0.12, 0.06, 0.9, C.steel); bl.position.set(0, nm === 'bl' ? 0.04 : -0.04, 0.5); b.add(bl); const tip = pyramid(kit, 0.07, 0.25, C.steel, 3); tip.rotation.x = Math.PI / 2; tip.position.set(0, 0, 0.95); b.add(tip); const ring = kit.torus(0.22, 0.07, c); ring.rotation.x = Math.PI / 2; ring.position.set(0, -0.2, -0.3); b.add(ring); }
    const pin = kit.cyl(0.1, 0.1, 0.2, C.gold, 8); pin.position.y = -0.1; body.add(pin); body.add(eyesAt(F, 'angry', 0, 0.12, 0.12, 0.7));
    for (const sx of [-1, 1]) { const l = kit.cyl(0.04, 0.04, 0.6, C.ink, 5); l.position.set(sx * 0.18, 0, -0.2); r.inner.add(l); const ft = kit.blob(0.09, C.ink, undefined, 1, 0.5, 1.5); ft.position.set(sx * 0.18, 0, -0.15); r.inner.add(ft); }
    return r.root; }, ScissorSnip);

// ============================================================ 2. Stapler Chomper
class StaplerChomper extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.9, hp: 3, speed: 2, loot: 'fold_paper_coin', resist: { fire: 0.5 }, material: 'metal', paper: false }); this.jaw = this.object3D.getObjectByName('jaw'); this.cd = 1.5; this.chomp = 0; }
  think(dt, ctx) {
    const d = this.toPlayer(_v); this.cd -= dt; this.chomp = Math.max(0, this.chomp - dt * 4);
    if (d < 14) { this.turnToPlayer(4, dt);
      if (d > 5 && this.cd <= 0) { this.cd = num(this.props.interval, 1.8); for (let i = -1; i <= 1; i++) { const a = this.yaw + i * 0.12; fire(ctx, 'fold_staple', _w.set(this.pos.x, this.pos.y + 0.5, this.pos.z), new THREE.Vector3(Math.sin(a), 0.04, Math.cos(a)), this); } this.chomp = 1; this.sfx('clang', { pitch: 1.7 }); }
      else if (d <= 5) { if (this.body.grounded && this.hop(6)) { this.walk(this.spd * 2.2); this.chomp = 1; this.sfx('clang', { pitch: 1.2, volume: 0.6 }); } if (d < 1.3) this.strike(1.4, 0); }
      else this.stopH(dt);
    } else this.patrol(dt);
  }
  animate() { if (this.jaw) this.jaw.rotation.x = -0.5 * (1 - this.chomp) - Math.abs(Math.sin(this.t * 3)) * 0.1; }
}
export const staplerChomper = enemy('fold_stapler_chomper', 'Stapler Chomper', 'A grumpy stapler: fires fans of staples from range and hop-chomps when close. Metal shell (3 HP)', [1.2, 1, 1.4],
  { tags: ['stapler', 'shooter', 'hopper', 'metal'], props: { interval: NUMP('Shoot every (s)', 1.8, 0.8, 6), patrol: PATROL, loot: LOOT('fold_paper_coin') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(0.9); const base = sheet(kit, 0.9, 0.25, 1.3, C.ink, 0.08); r.inner.add(base);
    const jaw = named(kit.group(), 'jaw'); jaw.position.set(0, 0.3, -0.55); r.inner.add(jaw); const top = sheet(kit, 0.8, 0.3, 1.25, C.red, 0.12); top.position.z = 0.6; jaw.add(top); const lip = kit.box(0.6, 0.06, 0.1, C.steel); lip.position.set(0, -0.02, 1.15); jaw.add(lip); jaw.add(eyesAt(F, 'angry', 0, 0.34, 0.95, 0.75));
    const hinge = kit.cyl(0.12, 0.12, 0.85, C.steel, 8); hinge.rotation.z = Math.PI / 2; hinge.position.set(0, 0.3, -0.55); hinge.geometry.translate(0, 0, 0); r.inner.add(hinge); return r.root; }, StaplerChomper);

// ============================================================ 3. Paper Samurai (guards from the front)
class PaperSamurai extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.5, hp: 3, speed: 2, loot: 'fold_paper_coin' }); this.arm = this.object3D.getObjectByName('arm'); this.setState('stalk'); this.cd = 0; }
  immune(hit) { if (this.state !== 'guard' && this.state !== 'stalk') return false; if (hit?.kind === 'pound' || hit?.kind === 'stomp' || hit?.kind === 'fire' || hit?.element === 'fire' || hit?.kind === 'explosion') return false; const from = hit?.from?.pos || hit?.pos; if (!from) return false; const f = fwd(this.yaw); const dx = from.x - this.pos.x, dz = from.z - this.pos.z; const front = (f.x * dx + f.z * dz) / (Math.hypot(dx, dz) || 1) > 0.3; if (front) { this._counter = true; } return front; }
  think(dt) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT; this.cd -= dt;
    if (this._counter && (s === 'stalk' || s === 'guard')) { this._counter = false; this.setState('wind'); }
    if (s === 'stalk') { if (d < 10 && Math.abs(this.playerDY()) < 2) { this.turnToPlayer(5, dt); if (d < 1.8 && this.cd <= 0) this.setState('wind'); else if (d > 2.5) this.chase(dt, this.spd, 1, 5); else this.stopH(dt); } else this.patrol(dt); }
    else if (s === 'wind') { this.stopH(dt); this.turnToPlayer(8, dt); this.glow = 0.6; if (st > 0.45) { this.setState('slash'); this.walk(6); this.sfx('swing'); this.strike(2.2, 0.1); this.glow = 0; } }
    else if (s === 'slash') { this.stopH(dt, 20); if (st > 0.2) this.setState('open'); }
    else if (s === 'open') { this.stopH(dt); if (st > 1.0) { this.setState('stalk'); this.cd = 1.2; } }
  }
  animate() { if (this.arm) this.arm.rotation.x = this.state === 'wind' ? -2.4 : this.state === 'slash' ? 0.8 : this.state === 'open' ? 0.6 : -0.6; this.rig.spin.rotation.z = this.state === 'open' ? Math.sin(this.t * 8) * 0.06 : 0; }
}
export const paperSamurai = enemy('fold_paper_samurai', 'Paper Samurai', 'Folded-paper swordsman: GUARDS every frontal blow and counter-slashes. Strike after its slash, from behind, stomp it... or set it alight', [1, 1.8, 1],
  { tags: ['samurai', 'sword', 'guard', 'melee', 'warrior'], props: { patrol: PATROL, speed: SPEED(2), loot: LOOT('fold_paper_coin') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1.5); const b = paperDoll(kit, 1.2, C.blue, C.paper, 'waves'); r.inner.add(b); r.inner.add(eyesAt(F, 'angry', 0, 1.42, 0.09, 0.7));
    const helm = pyramid(kit, 0.45, 0.35, C.ink, 4); helm.rotation.y = Math.PI / 4; helm.position.y = 1.78; r.inner.add(helm); const crest = tri(kit, 0.5, 0.4, C.gold); crest.position.set(0, 1.85, 0.1); r.inner.add(crest);
    for (const sx of [-1, 1]) { const sh = pyramid(kit, 0.3, 0.3, C.red, 4); sh.rotation.set(0, Math.PI / 4, sx * 1.2); sh.position.set(sx * 0.45, 1.05, 0); r.inner.add(sh); }
    const arm = named(kit.group(), 'arm'); arm.position.set(0.42, 0.95, 0.05); r.inner.add(arm); const kat = kit.group(); kat.add(kit.box(0.05, 0.25, 0.05, C.ink)); const bl = kit.box(0.06, 1.0, 0.02, C.paper); bl.position.y = 0.25; kat.add(bl); kat.rotation.x = Math.PI / 2 - 0.2; kat.position.set(0, -0.3, 0.05); arm.add(kat); return r.root; }, PaperSamurai);

// ============================================================ 4. Ink Blot (splits)
class InkBlot extends Foe {
  constructor(part, ctx) { const small = !!part.props?.small; super(part, ctx, { radius: small ? 0.35 : 0.6, height: small ? 0.45 : 0.75, hp: small ? 1 : 2, speed: small ? 3 : 2, resist: { water: 0 }, weak: { fire: 1 }, paper: false, material: 'water' }); this.small = small; this.trailT = 0; }
  think(dt) { const d = this.toPlayer(_v); if (d < 9) { this.chase(dt, this.spd * 1.3, 1, 5); if (this.body.grounded && Math.random() < dt * 0.6) this.hop(5); } else this.patrol(dt); if ((this.trailT -= dt) <= 0) { this.trailT = 0.25; this.fx('splash', this.pos.clone().setY(this.pos.y + 0.05), { count: 1, color: C.inkBlue, size: 0.6 }); } }
  onDeath(style, hit) { super.onDeath(style, hit); if (!this.small) for (const s of [-1, 1]) spawnPart(this.ctx, 'fold_ink_blot', _v.set(this.pos.x + s * 0.6, this.pos.y + 0.2, this.pos.z), this.yaw + s, { small: true }); }
  onTouch() { this.hurtPlayer(1, 0.8); }
  animate() { this.rig.spin.scale.set(1 + Math.sin(this.t * 7) * 0.08, 1 - Math.sin(this.t * 7) * 0.08, 1 + Math.cos(this.t * 7) * 0.08); }
}
export const inkBlot = enemy('fold_ink_blot', 'Ink Blot', 'A wobbly splodge of ink that bounces after you and SPLITS in two when popped. Water does nothing to it', [1.2, 0.8, 1.2],
  { tags: ['blob', 'slime', 'ink', 'splitter'], props: { patrol: PATROL, small: { type: 'bool', label: 'Small (no split)', default: false } } },
  (part, kit) => { const F = FK(kit); const small = !!part?.props?.small; const r = F.rigBase(small ? 0.45 : 0.75); const s = small ? 0.6 : 1; const b = kit.blob(0.6 * s, kit.mat(C.inkBlue, { emissive: 0x0a0a30 }), undefined, 1, 0.6, 1); r.inner.add(b);
    for (let i = 0; i < 5; i++) { const d = kit.sphere(0.12 * s, C.inkBlue); d.position.set(Math.cos(i * 1.3) * 0.62 * s, 0.02, Math.sin(i * 1.3) * 0.62 * s); r.inner.add(d); } r.inner.add(eyesAt(F, 'round', 0, 0.5 * s, 0.45 * s, 0.8 * s)); return r.root; }, InkBlot);

// ============================================================ 5. Glue Slug (spits glue, sticky to stomp)
class GlueSlug extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.7, hp: 2, speed: 0.9, loot: 'fold_paper_coin' }); this.cd = 2; this._glueImmune = true; }
  think(dt, ctx) { const d = this.toPlayer(_v); this.cd -= dt; if (d < 12) { this.turnToPlayer(2, dt); if (d > 2.5) this.walk(this.spd); else this.stopH(dt); if (this.cd <= 0) { this.cd = num(this.props.interval, 2.6); fire(ctx, 'fold_glue_gob', this.center().setY(this.pos.y + 0.8), this.dirToPlayer().setY(0.25).normalize(), this); this.poke(0.6); this.sfx('splash', { pitch: 1.6 }); } } else this.patrol(dt, 0.7); }
  onStomp(player, ctx) { slowPlayer(ctx, 1.2); super.onStomp?.(player, ctx); }
  animate() { this.rig.spin.scale.z = 1 + Math.sin(this.t * 3) * 0.12; }
}
export const glueSlug = enemy('fold_glue_slug', 'Glue Slug', 'A slow slug of craft glue: spits sticky gobs that glue your feet (slow). Stomping it gets you a bit stuck too', [1.2, 0.8, 1.6],
  { tags: ['slug', 'glue', 'sticky', 'shooter', 'slow'], props: { interval: NUMP('Spit every (s)', 2.6, 1, 8), patrol: PATROL, loot: LOOT('fold_paper_coin') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(0.7); const b = kit.blob(0.5, kit.mat(C.glue, { transparent: true, opacity: 0.9 }), undefined, 1, 0.55, 1.6); r.inner.add(b); const cap = kit.cone(0.22, 0.4, C.orange, 8); cap.position.set(0, 0.45, -0.3); cap.rotation.x = -0.5; r.inner.add(cap);
    for (const sx of [-1, 1]) { const st = kit.cyl(0.03, 0.03, 0.35, C.glue, 5); st.position.set(sx * 0.15, 0.45, 0.5); st.rotation.x = 0.4; r.inner.add(st); const e = kit.sphere(0.08, C.ink); e.position.set(sx * 0.15, 0.75, 0.62); r.inner.add(e); } return r.root; }, GlueSlug);

// ============================================================ 6. Hole-Punch Hopper (shockwave slams)
class HolePunch extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1, hp: 3, speed: 3, loot: 'fold_paper_coin', resist: { fire: 0.6 }, paper: false, material: 'metal' }); this.cd = 1; this.air = false; }
  think(dt, ctx) {
    this.cd -= dt; const d = this.toPlayer(_v);
    if (this.body.grounded) { if (this.air) { this.air = false; this.slam(ctx); } this.stopH(dt, 20); if (this.cd <= 0 && d < 12) { this.cd = 1.4; this.turnToPlayer(20, 1); if (this.hop(11)) { this.walk(Math.min(6, d * 0.7)); this.air = true; this.poke(0.8); } } }
  }
  slam(ctx) { this.sfx('pound', { pitch: 1.3 }); this.fx('ring', this.pos.clone().setY(this.pos.y + 0.1), { size: 3.2, color: C.paper }); this.fx('confetti', this.pos.clone().setY(this.pos.y + 0.2), { count: 8 }); this.poke(-0.8); const p = this.plr(); if (p && p.grounded && p.pos.distanceTo(this.pos) < 3.2 && Math.abs(p.pos.y - this.pos.y) < 0.6) { if (Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.0) this.crushHero(this.pos.clone().setY(this.pos.y + 1.2)); else this.hurtPlayer(1, 1.2); } }
}
export const holePunch = enemy('fold_hole_punch', 'Hole-Punch Hopper', 'A two-hole punch that leaps at you and SLAMS down, sending a confetti shockwave along the ground: jump it!', [1.2, 1.1, 1.2],
  { tags: ['hopper', 'jumper', 'shockwave', 'metal'], props: { loot: LOOT('fold_paper_coin') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1); const base = sheet(kit, 1.1, 0.35, 1.0, C.steelDark, 0.1); r.inner.add(base); const top = sheet(kit, 1.0, 0.25, 0.9, C.blue, 0.1); top.position.y = 0.6; r.inner.add(top); for (const sx of [-1, 1]) { const p = kit.cyl(0.1, 0.1, 0.35, C.steel, 8); p.position.set(sx * 0.3, 0.3, 0.1); r.inner.add(p); } const lev = kit.box(0.9, 0.08, 0.5, C.blue); lev.position.set(0, 0.85, 0.3); lev.rotation.x = -0.3; r.inner.add(lev); r.inner.add(eyesAt(F, 'angry', 0, 0.48, 0.5, 0.75)); return r.root; }, HolePunch);

// ============================================================ 7. Origami Crane (flock dive-bombers)
class OrigamiCrane extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.6, hp: 1, gravity: 0 }); this.noPhysics = true; this.a = num(this.props.phase, Math.random() * 6); this.st = 'circle'; this.stt = Math.random() * 2; this.flightHeight = num(this.props.height, 4); this.wings = [this.object3D.getObjectByName('wingL'), this.object3D.getObjectByName('wingR')].filter(Boolean); this.flockReady = false; }
  think(dt, ctx) {
    if (!this.flockReady) { this.flockReady = true; const n = Math.min(7, Math.max(1, num(this.props.flock, 1) | 0)); for (let i = 1; i < n; i++) spawnPart(ctx, 'fold_origami_crane', _w.set(this.home.x, this.home.y, this.home.z), this.yaw, { flock: 1, phase: this.a + (i / n) * Math.PI * 2, height: num(this.props.height, 4) + (i % 2) * 0.6, delay: i * 0.9 }); this.stt = -num(this.props.delay, 0); }
    this.stt += dt; const p = this.plr(); const R = 4.5;
    if (this.st === 'circle') { this.a += dt * 0.8; _w.set(this.home.x + Math.cos(this.a) * R, (this.home.y + this.flightHeight) + Math.sin(this.t * 1.5) * 0.3, this.home.z + Math.sin(this.a) * R); this.moveTo(_w, dt, 6); if (p && this.stt > 3 && p.pos.distanceTo(this.pos) < 13) { this.st = 'dive'; this.stt = 0; this.showAlert(); this.sfx('whistle', { pitch: 1.8 }); this.tgt = p.pos.clone().setY(p.pos.y + 0.7); } }
    else if (this.st === 'dive') { this.moveTo(this.tgt, dt, 12); if (p && p.pos.distanceTo(this.pos) < 1.0) this.hurtPlayer(1, 0.8); if (this.pos.distanceTo(this.tgt) < 0.4 || this.stt > 1.6) { this.st = 'rise'; this.stt = 0; } }
    else { _w.set(this.pos.x, (this.home.y + this.flightHeight), this.pos.z); this.moveTo(_w, dt, 5); if (this.stt > 1.4) { this.st = 'circle'; this.stt = 0; } }
  }
  animate() { for (const w of this.wings) w.rotation.z = (w.name === 'wingL' ? 1 : -1) * Math.sin(this.t * (this.st === 'dive' ? 3 : 9)) * 0.6; }
}
export const origamiCrane = enemy('fold_origami_crane', 'Origami Crane', 'Folded paper crane that circles with its flock (set Flock size) and dive-bombs you one by one. Stomp or swat', [1.6, 0.8, 1.6],
  { tags: ['bird', 'flyer', 'flock', 'crane', 'origami'], props: { flock: NUMP('Flock size', 3, 1, 7, 1), height: NUMP('Circle height', 4, 1, 12), phase: NUMP('Phase', 0, 0, 6.28, 0.1), delay: NUMP('Start delay', 0, 0, 10) } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(0.6); const cols = [C.red, C.blue, C.yellow, C.pink, C.green]; const c = crane(kit, cols[Math.abs(Math.round(num(part?.props?.phase, 0) * 3)) % 5], 0.8, C.paper); r.inner.add(c); return r.root; }, OrigamiCrane);

// ============================================================ 8. Paper Plane Diver
class PlaneDiver extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.5, hp: 1, gravity: 0 }); this.noPhysics = true; this.st = 'loop'; this.stt = 0; this.a = 0; this.flightHeight = num(this.props.height, 5); this.dir = new THREE.Vector3(); }
  think(dt) {
    this.stt += dt; const p = this.plr();
    if (this.st === 'loop') { this.a += dt * 1.1; const R = num(this.props.radius, 6); _w.set(this.home.x + Math.sin(this.a) * R, (this.home.y + this.flightHeight), this.home.z + Math.sin(this.a * 2) * R * 0.4); this.moveTo(_w, dt, 9); if (p && this.stt > 2.5 && p.pos.distanceTo(this.pos) < 16 && p.pos.y < this.pos.y) { this.st = 'aim'; this.stt = 0; this.showAlert(); } }
    else if (this.st === 'aim') { if (p) { this.dir.copy(p.pos).setY(p.pos.y + 0.6).sub(this.pos).normalize(); this.turnToward(yawOf(this.dir.x, this.dir.z), 10, dt); } if (this.stt > 0.5) { this.st = 'dive'; this.stt = 0; this.sfx('whoosh', { pitch: 1.5 }); } }
    else if (this.st === 'dive') { this.pos.addScaledVector(this.dir, 16 * dt); if (p && p.pos.distanceTo(this.pos) < 1.0) { this.hurtPlayer(1, 1); this.st = 'climb'; this.stt = 0; } if (this.stt > 1.3 || this.pos.y < this.home.y - 1) { this.st = 'climb'; this.stt = 0; this.fx('dust', this.pos.clone(), { count: 4 }); } }
    else { _w.set(this.pos.x, (this.home.y + this.flightHeight), this.pos.z); if (this.moveTo(_w, dt, 6) < 0.3 || this.stt > 3) { this.st = 'loop'; this.stt = 0; } }
  }
  animate() { this.rig.spin.rotation.z = this.st === 'loop' ? Math.cos(this.a) * 0.5 : 0; this.rig.spin.rotation.x = this.st === 'dive' ? Math.max(-1.2, Math.min(1.2, -Math.asin(this.dir.y))) * -1 : 0; }
}
export const planeDiver = enemy('fold_plane_diver', 'Paper Plane Diver', 'A paper dart with a mean face: loops overhead, lines up, and DIVES straight at you', [1.4, 0.6, 2],
  { tags: ['flyer', 'plane', 'dive', 'dart'], props: { height: NUMP('Loop height', 5, 2, 14), radius: NUMP('Loop radius', 6, 2, 14) } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(0.5); const p = plane(kit, C.paper, 0.75, C.red); r.inner.add(p); r.inner.add(eyesAt(F, 'angry', 0, 0.28, 0.55, 0.5)); return r.root; }, PlaneDiver);

// ============================================================ 9. Pencil Lancer (charges, gets stuck)
class PencilLancer extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.4, hp: 2, speed: 1.8, loot: 'fold_paper_coin' }); this.lance = this.object3D.getObjectByName('lance'); this.setState('walk'); }
  immune(hit) { if (this.state !== 'charge') return false; const k = hit?.kind; return k === 'slash' || k === 'shot' || k === 'pierce'; }
  think(dt) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'walk') { if (d < 12 && Math.abs(this.playerDY()) < 1.5) { this.setState('aim'); this.showAlert(); } else this.patrol(dt); }
    else if (s === 'aim') { this.stopH(dt); this.turnToPlayer(5, dt); if (st > 0.7) { this.setState('charge'); this.sfx('thrust'); } }
    else if (s === 'charge') { this.walk(this.soggy ? 4 : 10); this.strike(1.6, 0.4, 1, 1.6); if (st > 1.3 || this._wall) { this._wall = false; this.setState('stuck'); this.sfx('pound', { pitch: 1.6 }); this.fx('dust', this.center(), { count: 8 }); } }
    else if (s === 'stuck') { this.stopH(dt, 60); if (st > 1.6) this.setState('walk'); }
  }
  animate() { if (this.lance) this.lance.rotation.x = this.state === 'stuck' ? 1.9 : this.state === 'charge' || this.state === 'aim' ? Math.PI / 2 : 0.3; this.rig.spin.rotation.z = this.state === 'stuck' ? Math.sin(this.t * 20) * 0.05 : 0; }
}
export const pencilLancer = enemy('fold_pencil_lancer', 'Pencil Lancer', 'A paper knight with a sharpened pencil lance: lowers it, CHARGES, and gets its tip stuck in the floor (hit it then). Blades bounce off mid-charge', [1, 1.6, 1],
  { tags: ['knight', 'charger', 'lance', 'pencil'], props: { patrol: PATROL, loot: LOOT('fold_paper_coin') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1.4); r.inner.add(paperDoll(kit, 1.1, C.green, C.paper, 'checker')); r.inner.add(eyesAt(F, 'angry', 0, 1.3, 0.08, 0.65)); const plume = pyramid(kit, 0.15, 0.5, C.red, 3); plume.position.y = 1.4; r.inner.add(plume);
    const l = named(kit.group(), 'lance'); l.position.set(0.4, 0.75, 0.1); r.inner.add(l); const pc = pencil(kit, 1.3, 0.09, C.yellow); l.add(pc); const sh = sheet(kit, 0.5, 0.6, 0.08, 'dots'); sh.position.set(-0.8, 0.7, 0.2); r.inner.add(sh); return r.root; }, PencilLancer);

// ============================================================ 10. Eraser Brute
class EraserBrute extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.3, hp: 5, speed: 1.6, heavy: true, loot: 'fold_paper_crane_gem', paper: false, material: 'flesh', weak: { fire: 1 } }); this.setState('walk'); }
  think(dt) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'walk') { if (d < 9) { this.chase(dt, this.spd, 1, 3); if (d < 2.4) this.setState('rub'); } else this.patrol(dt); }
    else if (s === 'rub') { this.stopH(dt); this.turnToPlayer(4, dt); if (st > 0.35 && st < 1.1) { this.walk(3); if (this.strike(1.8, 0.2, 1, 2.2)) { this.fx('dust', this.center(), { count: 10, color: C.eraser }); } } if (st > 1.6) this.setState('walk'); }
  }
  onStomp(player) { this.bouncePlayer(15); this.poke(-0.9); this.sfx('bounce', { pitch: 0.7 }); this.onHit({ kind: 'stomp', damage: 1, from: player }); }
  animate() { this.rig.spin.rotation.z = this.state === 'rub' ? Math.sin(this.t * 22) * 0.12 : Math.sin(this.t * 4) * 0.03; }
}
export const eraserBrute = enemy('fold_eraser_brute', 'Eraser Brute', 'A huge rubbery eraser that scrubs you clean off the page. Bouncy: stomps spring you up (5 HP)', [1.8, 1.5, 1.4],
  { tags: ['brute', 'heavy', 'tank', 'eraser', 'bouncy'], props: { patrol: PATROL, loot: LOOT('fold_paper_crane_gem') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1.3); const b = sheet(kit, 1.6, 1.2, 1.1, C.eraser, 0.25); r.inner.add(b); const sl = kit.box(0.7, 1.22, 1.12, C.blue); sl.position.x = -0.45; r.inner.add(sl); r.inner.add(eyesAt(F, 'angry', 0.25, 0.8, 0.56, 0.9)); const mouth = kit.box(0.4, 0.06, 0.02, C.ink); mouth.position.set(0.25, 0.45, 0.56); r.inner.add(mouth); for (let i = 0; i < 4; i++) { const cr = kit.sphere(0.06, C.eraser); cr.position.set(0.7 - i * 0.3, 0.02, 0.6); r.inner.add(cr); } return r.root; }, EraserBrute);

// ============================================================ 11. Crumple Ball (rolls; unfolds when hit)
class CrumpleBall extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1, hp: 2, speed: 3.5, weak: { fire: 3 } }); this.setState('roll'); this.ball = this.object3D.getObjectByName('ball'); this.flat = this.object3D.getObjectByName('flat'); }
  immune() { return this.state === 'roll' && false; }
  onHurt() { this.setState('flat'); this.stopH(1 / 60, 999); }
  think(dt) { const s = this.state; if (s === 'roll') { const d = this.toPlayer(_v); if (d < 14) this.chase(dt, this.spd, 1, 2.5); else this.patrol(dt); if (d < 1.1) this.hurtPlayer(1, 1); } else if (s === 'flat') { this.stopH(dt, 40); if (this.stateT > 2.2) { this.setState('roll'); this.sfx('break', { pitch: 1.8, volume: 0.5 }); } } }
  onTouch() { if (this.state === 'roll') this.hurtPlayer(1, 1); }
  animate(dt) { const flat = this.state === 'flat'; if (this.ball) { this.ball.visible = !flat; this.ball.rotation.x += Math.hypot(this.body.vel.x, this.body.vel.z) * dt * 2; } if (this.flat) this.flat.visible = flat; }
}
export const crumpleBall = enemy('fold_crumple_ball', 'Crumple Ball', 'A rolling ball of scrunched-up paper. Hit it and it unfolds flat for a moment (hit again!). Fire = instant ash', [1, 1, 1],
  { tags: ['ball', 'roller', 'paper', 'crumple'], props: { patrol: PATROL, speed: SPEED(3.5) } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1); const b = named(kit.group(), 'ball'); b.position.y = 0.5; r.inner.add(b); const g = gem(kit, 0.5, C.paper, 1); g.position.y = -0.5; b.add(g); b.add(eyesAt(F, 'angry', 0, 0.1, 0.45, 0.7)); for (let i = 0; i < 6; i++) { const c = crease(kit, 0.6, i % 2 === 0); c.position.set(Math.cos(i) * 0.3, Math.sin(i * 2) * 0.3, 0.47); c.rotation.set(1.57, 0, i); b.add(c); }
    const f = named(kit.group(), 'flat'); f.visible = false; r.inner.add(f); f.add(sheet(kit, 1.5, 0.06, 1.5, 'ruled')); f.add(eyesAt(F, 'button', 0, 0.1, 0.2, 0.8)); return r.root; }, CrumpleBall);

// ============================================================ 12. Thumbtack Turret (hides when close)
class TackTurret extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.9, hp: 2, gravity: 30, stompable: false, resist: { fire: 0.5 }, material: 'metal', paper: false }); this.cd = 1.5; this.burst = 0; this.head = this.object3D.getObjectByName('head'); this.hide = 0; }
  immune() { return this.hide > 0.6; }
  think(dt, ctx) {
    const d = this.toPlayer(_v); this.stopH(dt); this.turnToPlayer(3, dt); this.cd -= dt;
    this.hide += ((d < 2.6 ? 1 : 0) - this.hide) * Math.min(1, dt * 8);
    if (this.hide < 0.3 && d < num(this.props.range, 16) && this.cd <= 0) { this.burst++; this.cd = this.burst % 3 ? 0.18 : num(this.props.interval, 2); fire(ctx, 'fold_tack', _w.set(this.pos.x, this.pos.y + 0.7, this.pos.z).addScaledVector(fwd(this.yaw), 0.6), this.dirToPlayer(), this); this.sfx('shoot', { pitch: 1.6, volume: 0.5 }); this.poke(0.3); }
  }
  animate() { if (this.head) this.head.position.y = 0.35 - this.hide * 0.32; }
}
export const tackTurret = enemy('fold_tack_turret', 'Thumbtack Turret', 'A pincushion turret that spits bursts of thumbtacks; when you get close it ducks into its cushion (pound or flank it). Spiky: no stomping!', [1.2, 1, 1.2],
  { tags: ['turret', 'shooter', 'spiky', 'tack'], props: { interval: NUMP('Burst every (s)', 2, 0.8, 8), range: NUMP('Range', 16, 4, 40, 1) } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(0.9); const cush = kit.blob(0.55, C.red, undefined, 1, 0.6, 1); r.inner.add(cush); const h = named(kit.group(), 'head'); h.position.y = 0.35; r.inner.add(h);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; const t = kit.group(); t.position.set(Math.cos(a) * 0.32, 0.3, Math.sin(a) * 0.32); const pin = kit.cyl(0.02, 0.02, 0.3, C.steel, 4); t.add(pin); const hd = kit.cyl(0.1, 0.1, 0.06, i % 2 ? C.yellow : C.blue, 8); hd.position.y = 0.3; t.add(hd); h.add(t); }
    h.add(eyesAt(F, 'angry', 0, 0.38, 0.42, 0.7)); const barrel = kit.cyl(0.1, 0.12, 0.4, C.steel, 8); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.35, 0.5); h.add(barrel); return r.root; }, TackTurret);

// ============================================================ 13. Tape Mummy (snaring strips; unravels)
class TapeMummy extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.5, hp: 3, speed: 1.5, loot: 'fold_tape_roll_ammo' }); this.cd = 2; }
  think(dt, ctx) { const d = this.toPlayer(_v); this.cd -= dt; if (d < 12) { this.turnToPlayer(3, dt); if (d > 3) this.walk(this.spd); else { this.stopH(dt); this.strike(1.4, 0.2); } if (this.cd <= 0 && d > 2) { this.cd = num(this.props.interval, 2.8); fire(ctx, 'fold_tape_strip', this.center().setY(this.pos.y + 1.1), this.dirToPlayer().setY(0.08).normalize(), this); this.sfx('whoosh', { pitch: 1.3 }); } } else this.patrol(dt); }
  onHurt() { this.visScale.multiplyScalar(0.9); this.fx('leaf', this.center(), { count: 6, color: 0xe8dcb0 }); }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * 3) * 0.08; }
}
export const tapeMummy = enemy('fold_tape_mummy', 'Tape Mummy', 'A shambler wrapped in masking tape: flings sticky strips that slow you down, and unravels a little with every hit', [1, 1.7, 1],
  { tags: ['mummy', 'tape', 'snare', 'shooter', 'slow'], props: { interval: NUMP('Throw every (s)', 2.8, 1, 8), patrol: PATROL, loot: LOOT('fold_tape_roll_ammo') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1.5); const b = kit.capsule(0.38, 0.8, 0xe8dcb0); r.inner.add(b); for (let i = 0; i < 6; i++) { const band = kit.cyl(0.4, 0.4, 0.1, i % 2 ? 0xd8c890 : 0xf2e6c0, 10); band.position.y = 0.2 + i * 0.22; band.rotation.z = (i % 2 ? 0.15 : -0.15); r.inner.add(band); }
    const tail = kit.box(0.12, 0.6, 0.02, 0xe8dcb0); tail.position.set(0.3, 0.6, -0.38); tail.rotation.z = 0.3; r.inner.add(tail); r.inner.add(eyesAt(F, 'glow', 0, 1.3, 0.35, 0.7)); for (const sx of [-1, 1]) { const a = kit.cyl(0.1, 0.1, 0.6, 0xe8dcb0, 6); a.rotation.x = Math.PI / 2; a.position.set(sx * 0.42, 1.05, 0.1); r.inner.add(a); } return r.root; }, TapeMummy);

// ============================================================ 14. Shuriken Star (ricochets)
class ShurikenStar extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.5, hp: 2, gravity: 0, stompable: false }); this.noPhysics = true; const a = Math.random() * 6.28; this.v = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(num(this.props.speed, 5)); this.flightHeight = 0.8; }
  think(dt) { const R = num(this.props.zone, 5); this.pos.addScaledVector(this.v, dt * (this.soggy ? 0.4 : 1)); const dx = this.pos.x - this.home.x, dz = this.pos.z - this.home.z; if (Math.hypot(dx, dz) > R) { const n = _v.set(dx, 0, dz).normalize(); this.v.reflect(n); this.pos.x = this.home.x + n.x * R * 0.99; this.pos.z = this.home.z + n.z * R * 0.99; this.sfx('clang', { pitch: 2, volume: 0.3 }); } this.pos.y = (this.home.y + this.flightHeight) + Math.sin(this.t * 3) * 0.2; const p = this.plr(); if (p && p.pos.distanceTo(_w.copy(this.pos).setY(this.pos.y - 0.4)) < 1.0) this.hurtPlayer(1, 1.2); }
  onTouch() { this.hurtPlayer(1, 1.2); }
  animate(dt) { this.rig.spin.rotation.y += dt * 14; }
}
export const shurikenStar = enemy('fold_shuriken_star', 'Shuriken Star', 'A whirling origami throwing star that ricochets around its zone. Spiky: hit it with a weapon or spell', [1, 0.6, 1],
  { tags: ['spinner', 'hazard', 'spiky', 'ninja', 'origami'], props: { zone: NUMP('Zone radius', 5, 2, 15), speed: SPEED(5) } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(0.5); const s = kit.group(); s.position.y = 0.25; r.inner.add(s); for (let i = 0; i < 4; i++) { const t = tri(kit, 0.4, 0.6, i % 2 ? C.red : C.ink, 0.15); t.rotation.set(-Math.PI / 2, 0, (i * Math.PI) / 2); s.add(t); } const c = kit.cyl(0.12, 0.12, 0.08, C.gold, 8); c.position.y = -0.04; s.add(c); s.add(eyesAt(F, 'angry', 0, 0.06, 0.1, 0.45)); return r.root; }, ShurikenStar);

// ============================================================ 15. Fortune Snapper (ambush; open = vulnerable)
class FortuneSnapper extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1, hp: 2, speed: 2.5, loot: 'fold_paper_crane_gem' }); this.pt = []; for (let i = 0; i < 4; i++) this.pt.push(this.object3D.getObjectByName('fp' + i)); this.setState('hide'); this.open = 0; }
  immune() { return this.state === 'hide'; }
  think(dt) {
    const d = this.toPlayer(_v), s = this.state, st = this.stateT;
    if (s === 'hide') { this.stopH(dt); if (d < 4) { this.setState('snap'); this.showAlert(); } }
    else if (s === 'snap') { this.chase(dt, this.spd * 1.6, 1, 6); if (Math.floor(st * 4) !== Math.floor((st - dt) * 4)) { this.sfx('clang', { pitch: 1.9, volume: 0.4 }); if (d < 1.4) this.strike(1.5, 0); } if (st > 3) this.setState('tired'); }
    else if (s === 'tired') { this.stopH(dt); if (st > 1.5) this.setState('hide'); }
  }
  animate(dt) { const tgt = this.state === 'hide' ? 0 : this.state === 'tired' ? 1 : 0.5 + Math.abs(Math.sin(this.stateT * 12.5)) * 0.5; this.open += (tgt - this.open) * Math.min(1, dt * 14); this.pt.forEach((p) => { if (p) p.rotation.x = -0.1 - this.open * 0.7; }); }
}
export const fortuneSnapper = enemy('fold_fortune_snapper', 'Fortune Snapper', 'Looks like a harmless paper fortune-teller... until you get close: it snaps after you, then flops open, tired (hit it then)', [1.2, 1.1, 1.2],
  { tags: ['ambush', 'mimic', 'snapper', 'origami'], props: { loot: LOOT('fold_paper_crane_gem') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1); const cols = ['dots', C.blue, 'checker', C.yellow];
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const p = named(kit.group(), 'fp' + i); p.position.set(Math.sin(a) * 0.22, 0, Math.cos(a) * 0.22); p.rotation.y = a; const py = pyramid(kit, 0.45, 0.9, cols[i], 4); py.rotation.y = Math.PI / 4; py.scale.set(0.9, 1, 0.6); p.add(kit.group(py)); r.inner.add(p); }
    const tongue = kit.blob(0.18, C.red, undefined, 1, 0.4, 1); tongue.position.y = 0.15; r.inner.add(tongue); r.inner.add(eyesAt(F, 'slit', 0, 0.75, 0.0, 0.6)); return r.root; }, FortuneSnapper);

// ============================================================ 16. Lantern Yokai (fire! dies to water)
class LanternYokai extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1, hp: 2, gravity: 0, weak: { water: 4, ice: 3, fire: 0 }, resist: { fire: 0 }, paper: false, material: 'fire', loot: 'fold_paper_coin' }); this.noPhysics = true; this.cd = 2; this.a = Math.random() * 6; this.tongue = this.object3D.getObjectByName('tongue'); }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v); this.a += dt * 0.6; this.cd -= dt;
    const tgt = d < 12 && p ? _w.set(p.pos.x - _v.x * 4, this.home.y + 3 + Math.sin(this.t) * 0.4, p.pos.z - _v.z * 4) : _w.set(this.home.x + Math.cos(this.a) * 3, this.home.y + 3 + Math.sin(this.t) * 0.4, this.home.z + Math.sin(this.a) * 3);
    this.moveTo(tgt, dt, 2.5);
    if (this.cd <= 0 && d < 12) { this.cd = num(this.props.interval, 2.2); fire(ctx, 'fold_ember', this.center(), new THREE.Vector3(0, -1, 0).add(_u.copy(_v).multiplyScalar(0.5)).normalize(), this); this.sfx('fire', { pitch: 1.4 }); }
    if (Math.random() < dt * 3) this.fx('fire', this.center().setY(this.pos.y + 1.1), { count: 1, size: 0.6 });
    if ((this._ig = (this._ig || 0) - dt) <= 0) { this._ig = 0.8; try { ctx.elements?.area?.(this.pos, 1.6, 'fire', { from: this }); } catch (e) {} }
  }
  animate() { if (this.tongue) this.tongue.rotation.x = Math.sin(this.t * 5) * 0.4; this.rig.spin.rotation.z = Math.sin(this.t * 2) * 0.12; }
}
export const lanternYokai = enemy('fold_lantern_yokai', 'Lantern Yokai', 'A mischievous paper lantern spirit with a lolling tongue: drops fireballs that set paper ablaze. Douse it with water (or swat it)', [1, 1.4, 1],
  { tags: ['ghost', 'lantern', 'fire', 'floater', 'yokai'], props: { interval: NUMP('Drop fire every (s)', 2.2, 1, 8), loot: LOOT('fold_paper_coin') } },
  (part, kit) => { const F = FK(kit); const r = F.rigBase(1); const l = lantern(kit, 0.45, 0.8, C.orange, true); r.inner.add(l); r.inner.add(eyesAt(F, 'slit', -0.05, 0.6, 0.42, 0.85)); const t = named(kit.group(), 'tongue'); t.position.set(0, 0.35, 0.4); r.inner.add(t); const tg = kit.box(0.14, 0.04, 0.35, C.red); tg.position.z = 0.17; t.add(tg);
    const ft = flameTuft(kit, 0.8); ft.position.y = 0.95; r.inner.add(ft); return r.root; }, LanternYokai);

export const ENEMIES = [scissorSnip, staplerChomper, paperSamurai, inkBlot, glueSlug, holePunch, origamiCrane, planeDiver, pencilLancer, eraserBrute, crumpleBall, tackTurret, tapeMummy, shurikenStar, fortuneSnapper, lanternYokai];
