// crumb enemies: Whisk Whirler, Angry Toaster (pops toast platforms), Pepper Grinder (sneeze stun), Jelly Wobbler (splits,
// super bounce), Fork Lancer (charges, sticks in walls), Gingerbread Guard (icing shield), Sugar Mite, Pea Pod, Meatball
// Roller, Teabag Drifter (drips hot tea: a heat source), Chili Imp (heat source: melts butter), Ice Lolly Bat (chill
// source), Mousetrap Snapper, Egg Trooper (cracks into a speedy yolk).
import * as THREE from 'three';
import { Foe, enemy, LOOT, SPEED, PATROL, fwd, yawOf, num, lobDir, stunPlayer } from './foe.js';
import { K, C, ball, cylC, coneC, torusC, whiskMesh, forkMesh, toastSlice, sugarCube, emis, named } from './models.js';
import { spawnPart } from '../../parts/mech_util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fire = (self, ctx, id, from, dir, sm) => { try { return ctx.combat?.fire?.(id, { from, dir, owner: self, speedMul: sm }); } catch (e) { return null; } };
const eyesAt = (F, g, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); g.add(e); return e; };

// ============================================================ 1. Whisk Whirler
class WhiskWhirler extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.3, hp: 2, speed: 2, loot: 'crumb_sugar_coin', resist: { pierce: 0.5 } }); this.loops = this.object3D.getObjectByName('loops'); this.setState('patrol'); this.spinV = 2; }
  think(dt, ctx) {
    const d = this.toPlayer(_v);
    if (this.state === 'patrol') { this.patrol(dt); this.spinV = 3; if (d < 7 && Math.abs(this.playerDY()) < 2) { this.setState('wind'); this.showAlert(); } }
    else if (this.state === 'wind') { this.stopH(dt); this.turnToPlayer(8, dt); this.spinV = 6 + this.stateT * 30; if (this.stateT > 0.6) { this.setState('dash'); this.sfx('whoosh'); } }
    else if (this.state === 'dash') { this.walk(8); this.spinV = 30; if (this.stateT > 1.1 || this._wall) { this._wall = false; this.setState('dizzy'); this.sfx('clang', { pitch: 0.8 }); } }
    else if (this.state === 'dizzy') { this.stopH(dt, 12); this.spinV = Math.max(0, this.spinV - dt * 30); if (this.stateT > 1.3) this.setState('patrol'); }
    this.stompable = this.state !== 'dash';
  }
  onStomp(p, ctx) { if (this.state === 'dash') { this.hurtPlayer(1); return; } super.onStomp(p, ctx); }
  animate(dt) { if (this.loops) this.loops.rotation.y += this.spinV * dt; this.rig.spin.rotation.z = this.state === 'dizzy' ? Math.sin(this.t * 12) * 0.15 : 0; }
}
export const whiskWhirler = enemy('crumb_whisk_whirler', 'Whisk Whirler', 'Patrols, then spins up and whirls at you. Stomp it while it is dizzy; can not be stomped mid-whirl', [1, 1.4, 1],
  { tags: ['whisk', 'spinner', 'dasher'], props: { patrol: PATROL, speed: SPEED(2), loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.3); const w = whiskMesh(kit, 1.25); r.inner.add(w); const face = kit.sphere(0.22, C.mint); face.position.set(0, 0.15, 0.08); r.inner.add(face); eyesAt(F, r.inner, 'angry', 0, 0.33, 0.27, 0.6); for (const s of [-1, 1]) { const f = kit.blob(0.12, C.jam, undefined, 1, 0.6, 1.4); f.position.set(s * 0.15, 0, 0.05); r.inner.add(f); } return r.root; }, WhiskWhirler);

// ============================================================ 2. Angry Toaster
class AngryToaster extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.2, hp: 3, speed: 2, loot: 'crumb_sugar_coin', resist: { fire: 0 }, heatPower: 0.3, heatR: 2 }); this.cd = 2 + Math.random(); this.toasts = [this.object3D.getObjectByName('toastA'), this.object3D.getObjectByName('toastB')]; this.lever = this.object3D.getObjectByName('lever'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); this.turnToPlayer(3, dt);
    if (this.body.grounded) { this.stopH(dt, 20); if (d < 14 && (this._hop = (this._hop ?? 1) - dt) <= 0) { this._hop = 1.4; this.body.vel.y = 6; this.body.grounded = false; this.walk(d > 5 ? 2.5 : -1.5); this.poke(0.3); this.sfx('jump', { pitch: 0.7 }); } }
    this.cd -= dt; const pop = this.cd < 0.5;
    for (const t of this.toasts) if (t) t.position.y = pop ? 0.6 + Math.max(0, 0.5 - this.cd) * 0.6 : 0.6;
    if (this.lever) this.lever.position.y = pop ? 0.3 : 0.75;
    if (this.cd <= 0 && d < 16) {
      this.cd = num(this.props.interval, 3.2); const p = this.plr(); const from = this.center().setY(this.pos.y + 1.3);
      for (const off of [-1.6, 1.6]) { if (!p) break; _w.set(p.pos.x + Math.cos(this.yaw) * off, p.pos.y, p.pos.z - Math.sin(this.yaw) * off); fire(this, ctx, 'crumb_toast_lob', from, lobDir(from, _w, 11, 16, _v.clone()), 1); }
      this.sfx('spring', { pitch: 1.3 }); this.poke(-0.5); this.fx('smoke', from, { count: 4, color: 0x9a7a5a });
    } else if (this.cd <= 0) this.cd = 1;
  }
}
export const angryToaster = enemy('crumb_angry_toaster', 'Angry Toaster', 'Hops after you and POPS toast slices that land as temporary platforms (climb them!). Immune to fire', [1.3, 1.4, 1],
  { tags: ['toaster', 'shooter', 'platforms'], props: { interval: { type: 'number', label: 'Pop every (s)', default: 3.2, min: 1, max: 10, step: 0.2 }, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.2); r.inner.add(F.panel(1.3, 1.0, 0.9, C.steel, 0.22)); const band = F.panel(1.32, 0.18, 0.92, C.jam, 0.06); band.position.y = 0.15; r.inner.add(band);
    for (const [n, x] of [['toastA', -0.28], ['toastB', 0.28]]) { const sl = kit.box(0.42, 0.12, 0.7, 0x333338); sl.position.set(x, 0.97, 0); r.inner.add(sl); const t = toastSlice(kit, 0.5, 0.12, 0.6); t.rotation.x = Math.PI / 2; t.rotation.z = Math.PI / 2; t.name = n; t.position.set(x, 0.6, 0); r.inner.add(t); }
    const lever = F.panel(0.12, 0.12, 0.25, C.black, 0.04); lever.name = 'lever'; lever.position.set(0.7, 0.75, 0); r.inner.add(lever); eyesAt(F, r.inner, 'angry', 0, 0.62, 0.46, 0.9);
    const mouth = kit.box(0.4, 0.06, 0.04, C.black); mouth.position.set(0, 0.38, 0.46); r.inner.add(mouth); for (const s of [-1, 1]) { const ft = kit.box(0.2, 0.08, 0.2, C.black); ft.position.set(s * 0.45, -0.02, 0); r.inner.add(ft); } return r.root; }, AngryToaster);

// ============================================================ 3. Pepper Grinder (turret: sneeze stun)
class PepperGrinder extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.9, hp: 3, speed: 0, heavy: true, loot: 'crumb_sugar_coin' }); this.capTop = this.object3D.getObjectByName('top'); this.cd = 2; }
  think(dt, ctx) {
    this.stopH(dt, 60); const d = this.toPlayer(_v); if (d < 14) this.turnToPlayer(2.5, dt);
    this.cd -= dt; const wind = this.cd < 1;
    if (this.capTop) this.capTop.rotation.y += dt * (wind ? 14 : 1);
    if (wind) { this.poke(Math.sin(this.t * 40) * 0.02); if (Math.random() < dt * 20) this.fx('smoke', this.center().setY(this.pos.y + 1.9), { count: 1, color: 0x555555 }); }
    if (this.cd <= 0) {
      this.cd = num(this.props.interval, 3.5); if (d > 9) return;
      this.sfx('whoosh', { pitch: 1.6 }); this.poke(-0.8); const f = fwd(this.yaw);
      for (let i = 0; i < 8; i++) this.fx('smoke', _w.set(this.pos.x + f.x * (1 + i * 0.6), this.pos.y + 1.2, this.pos.z + f.z * (1 + i * 0.6)), { count: 2, color: 0x6a6a6a, size: 1.2 });
      const p = this.plr(); if (p && d < 6 && Math.abs(this.playerDY()) < 2.5 && (f.x * _v.x + f.z * _v.z) > 0.5) { stunPlayer(ctx, 1.1); try { ctx.game?.toast?.('Ah... ah... ACHOO! (pepper stun)'); } catch (e) {} }
    }
  }
}
export const pepperGrinder = enemy('crumb_pepper_grinder', 'Pepper Grinder', 'Turret: grinds up, then SNEEZES a pepper cloud that stuns you. Sneak behind and stomp the cap', [1, 2, 1],
  { tags: ['turret', 'pepper', 'stun'], props: { interval: { type: 'number', label: 'Sneeze every (s)', default: 3.5, min: 1.5, max: 10, step: 0.5 }, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.9); const body = kit.cyl(0.42, 0.5, 1.4, C.woodDark, 12); r.inner.add(body); for (const y of [0.3, 1.1]) { const b = kit.cyl(0.44, 0.44, 0.08, C.steel, 12); b.position.y = y; r.inner.add(b); }
    const top = kit.group(); top.name = 'top'; top.position.y = 1.4; r.inner.add(top); top.add(kit.cyl(0.25, 0.38, 0.35, C.woodDark, 10)); const knob = kit.sphere(0.13, C.steel); knob.position.y = 0.33; top.add(knob);
    eyesAt(F, r.inner, 'angry', 0, 0.95, 0.44, 0.9); const nose = kit.sphere(0.12, 0xd0805a); nose.position.set(0, 0.72, 0.48); r.inner.add(nose); const mous = kit.blob(0.2, C.black, undefined, 1.6, 0.4, 0.6); mous.position.set(0, 0.55, 0.45); r.inner.add(mous); return r.root; }, PepperGrinder);

// ============================================================ 4. Jelly Wobbler (bouncy; splits)
class JellyWobbler extends Foe {
  constructor(part, ctx) { const mini = !!part.props?.mini; super(part, ctx, { radius: mini ? 0.35 : 0.6, height: mini ? 0.6 : 1.0, hp: mini ? 1 : 2, speed: mini ? 3 : 2, loot: mini ? 'none' : 'crumb_sugar_coin', weak: { ice: 2 }, resist: { pierce: 0.5, slash: 0.5 } }); this.mini = mini; this.hopT = Math.random(); }
  think(dt, ctx) {
    const d = this.toPlayer(_v);
    if (this.body.grounded) { this.stopH(dt, 25); if ((this.hopT -= dt) <= 0) { this.hopT = this.mini ? 0.5 : 0.9; if (d < 10) this.turnToward(yawOf(_v.x, _v.z), 99, 1); else this.yaw += (Math.random() - 0.5) * 2; this.body.vel.y = this.mini ? 6 : 7.5; this.body.grounded = false; this.walk(this.speed + (d < 10 ? 1.2 : 0)); this.poke(0.6); this.sfx('bounce', { pitch: this.mini ? 1.6 : 1.1, volume: 0.4 }); } }
  }
  onStomp(p, ctx) { this.bouncePlayer(this.mini ? 14 : 19); this.poke(-1); this.sfx('spring'); this.onHit({ kind: 'jelly', damage: 1, from: p, dir: _v.set(0, -1, 0).clone() }, ctx); }
  onDeath(style, hit) { super.onDeath(style, hit); if (!this.mini) for (const s of [-1, 1]) spawnPart(this.ctx, 'crumb_jelly_wobbler', _w.set(this.pos.x + s * 0.7, this.pos.y + 0.3, this.pos.z), this.yaw, { mini: true }); this.fx('splash', this.center(), { count: 12, color: C.jelly }); }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * 9) * 0.08; }
}
export const jellyWobbler = enemy('crumb_jelly_wobbler', 'Jelly Wobbler', 'Wobbly jelly that hops after you. Stomping it gives a SUPER bounce; it splits into two minis. Weak to ice', [1.2, 1, 1.2],
  { tags: ['jelly', 'bouncy', 'splitter'], props: { mini: { type: 'bool', label: 'Mini', default: false }, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const mini = !!part?.props?.mini; const s = mini ? 0.6 : 1; const r = F.rigBase(s); const m = kit.mat(C.jelly, { transparent: true, opacity: 0.8, emissive: C.jelly, emissiveIntensity: 0.15 });
    const b = kit.cyl(0.5 * s, 0.6 * s, 0.55 * s, m, 16); r.inner.add(b); const t2 = kit.cyl(0.36 * s, 0.48 * s, 0.35 * s, m, 16); t2.position.y = 0.55 * s; r.inner.add(t2); const ch = kit.sphere(0.12 * s, C.jam); ch.position.y = 0.9 * s; r.inner.add(ch);
    eyesAt(F, r.inner, 'round', 0, 0.5 * s, 0.5 * s, 0.9 * s); return r.root; }, JellyWobbler);

// ============================================================ 5. Fork Lancer (charger)
class ForkLancer extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.7, hp: 2, speed: 2, loot: 'crumb_sugar_coin' }); this.setState('patrol'); }
  think(dt, ctx) {
    const d = this.toPlayer(_v); const f = fwd(this.yaw); const ahead = f.x * _v.x + f.z * _v.z;
    if (this.state === 'patrol') { this.patrol(dt); if (d < 10 && ahead > 0.6 && Math.abs(this.playerDY()) < 2) { this.setState('aim'); this.showAlert(); } }
    else if (this.state === 'aim') { this.stopH(dt); this.turnToPlayer(5, dt); this.poke(-0.03); if (this.stateT > 0.55) { this.setState('charge'); this.sfx('whoosh', { pitch: 0.8 }); } }
    else if (this.state === 'charge') { this.walk(9.5); this.strike(1.3, 0.5, 1, 1.6); if (this._wall) { this._wall = false; this.setState('stuck'); this.sfx('clang'); this.shake(0.15, 120); this.fx('debris', this.center(), { count: 6, color: C.steel }); } else if (this.stateT > 1.6 || (this.body.grounded && this.ledgeAhead(0.4))) this.setState('patrol'); }
    else if (this.state === 'stuck') { this.stopH(dt, 80); this.rig.spin.rotation.x = Math.sin(this.t * 25) * 0.05; if (this.stateT > 1.8) { this.rig.spin.rotation.x = 0; this.yaw += Math.PI; this.setState('patrol'); } }
  }
  immune(hit) { return this.state === 'charge' && this.fromFront(hit) && hit?.kind !== 'explosion'; }
}
export const forkLancer = enemy('crumb_fork_lancer', 'Fork Lancer', 'A marching fork knight: spots you, lowers its tines and CHARGES. Dodge so it sticks in a wall, then strike', [1, 1.8, 1],
  { tags: ['fork', 'charger', 'knight'], props: { patrol: PATROL, speed: SPEED(2), loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.7); const fk = forkMesh(kit, 1.5); fk.rotation.x = 0.35; fk.position.set(0, 0.25, 0.15); r.inner.add(fk);
    const body = kit.capsule(0.28, 0.5, C.steel); body.position.y = 0.3; r.inner.add(body); const sash = kit.cyl(0.3, 0.3, 0.12, C.jam, 12); sash.position.y = 0.65; r.inner.add(sash);
    eyesAt(F, r.inner, 'angry', 0, 0.95, 0.24, 0.7); for (const s of [-1, 1]) { const l = kit.cyl(0.07, 0.07, 0.35, C.steelDark, 6); l.position.set(s * 0.13, 0, 0); r.inner.add(l); } return r.root; }, ForkLancer);

// ============================================================ 6. Gingerbread Guard (icing shield)
class GingerGuard extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.6, hp: 3, speed: 2.2, loot: 'crumb_sugar_coin', weak: { fire: 2, water: 2 } }); this.cane = this.object3D.getObjectByName('cane'); this.cd = 0; }
  think(dt, ctx) {
    const d = this.toPlayer(_v);
    if (d < 11 && Math.abs(this.playerDY()) < 2.5) { if (d > 1.6) this.chase(dt, this.speed, 1, 4); else { this.stopH(dt); this.turnToPlayer(5, dt); } } else this.patrol(dt, 1.2);
    if ((this.cd -= dt) <= 0 && d < 2) { this.cd = 1.4; this.swing = 0.35; this.sfx('swing'); this.strike(2, 0.3, 1, 1.4); }
    if (this.swing > 0) this.swing -= dt;
    if (this.cane) this.cane.rotation.x = this.swing > 0 ? -1.4 + (0.35 - this.swing) * 6 : -0.2;
  }
  immune(hit) { const k = hit?.kind; return this.fromFront(hit) && !['fire', 'explosion', 'water', 'pound', 'stomp'].includes(k) && hit?.element !== 'fire'; }
}
export const gingerGuard = enemy('crumb_gingerbread_guard', 'Gingerbread Guard', 'A biscuit sentry with a hard icing shield in front: hit it from behind, stomp it, or melt it with fire / soak it with water', [1, 1.7, 1],
  { tags: ['gingerbread', 'shield', 'guard'], props: { patrol: PATROL, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.6); const body = F.panel(0.8, 0.9, 0.3, C.ginger, 0.15); body.position.y = 0.3; r.inner.add(body); const head = kit.cyl(0.38, 0.38, 0.28, C.ginger, 16); head.rotation.x = Math.PI / 2; head.position.set(0, 1.45, -0.14); r.inner.add(head);
    for (const s of [-1, 1]) { const leg = F.panel(0.25, 0.4, 0.28, C.ginger, 0.1); leg.position.x = s * 0.2; r.inner.add(leg); const arm = F.panel(0.3, 0.22, 0.26, C.ginger, 0.1); arm.position.set(s * 0.52, 0.9, 0); r.inner.add(arm); }
    for (let i = 0; i < 3; i++) { const b = kit.sphere(0.06, i === 1 ? C.mint : C.jam); b.position.set(0, 0.5 + i * 0.22, 0.15); r.inner.add(b); } const zig = kit.box(0.7, 0.05, 0.02, C.icing); zig.position.set(0, 0.42, 0.16); r.inner.add(zig);
    eyesAt(F, r.inner, 'button', 0, 1.42, 0.06, 0.8); const smile = kit.torus(0.12, 0.02, C.icing, undefined); smile.rotation.z = Math.PI; smile.position.set(0, 1.42, 0.05); smile.scale.y = 0.5; r.inner.add(smile);
    const sh = kit.group(); sh.position.set(0.05, 0.4, 0.3); r.inner.add(sh); const shield = kit.cyl(0.45, 0.45, 0.1, C.icing, 18); shield.rotation.x = Math.PI / 2; shield.position.y = 0.4; sh.add(shield); const swirl = kit.torus(0.25, 0.05, C.pink); swirl.position.set(0, 0.15, 0.06); sh.add(swirl);
    const cane = kit.group(); cane.name = 'cane'; cane.position.set(0.55, 0.9, 0); r.inner.add(cane); for (let i = 0; i < 5; i++) { const s = kit.cyl(0.05, 0.05, 0.2, i % 2 ? C.jam : C.icing, 8); s.position.y = i * 0.2; cane.add(s); } const hook = kit.torus(0.12, 0.05, C.jam); hook.rotation.y = Math.PI / 2; hook.position.set(0, 0.95, 0.12); cane.add(hook); return r.root; }, GingerGuard);

// ============================================================ 7. Sugar Mite (tiny swarm hopper)
class SugarMite extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5, hp: 1, speed: 4, loot: Math.random() < 0.3 ? 'crumb_sugar_coin' : 'none' }); this.hopT = Math.random() * 0.6; }
  think(dt, ctx) { const d = this.toPlayer(_v); if (this.body.grounded) { this.stopH(dt, 30); if ((this.hopT -= dt) <= 0) { this.hopT = 0.35 + Math.random() * 0.3; if (d < 9) this.turnToward(yawOf(_v.x, _v.z) + (Math.random() - 0.5) * 0.8, 99, 1); else this.yaw += (Math.random() - 0.5) * 2.5; this.body.vel.y = 4.5; this.body.grounded = false; this.walk(d < 9 ? this.speed : 1.5); this.poke(0.4); } } }
  animate() { this.rig.spin.rotation.y = Math.sin(this.t * 20) * 0.1; }
}
export const sugarMite = enemy('crumb_sugar_mite', 'Sugar Mite', 'Tiny sugar-cube critter that hops at you in swarms (one hit pops it)', [0.6, 0.6, 0.6],
  { tags: ['swarm', 'tiny', 'sugar'], props: { loot: LOOT('none') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(0.5); const s = sugarCube(kit, 0.45); s.position.y = 0.04; r.inner.add(s); eyesAt(F, r.inner, 'round', 0, 0.3, 0.23, 0.45); for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) { const l = kit.box(0.2, 0.03, 0.03, C.black); l.position.set(sx * 0.3, 0.05, -0.12 + i * 0.12); l.rotation.z = sx * -0.5; r.inner.add(l); } return r.root; }, SugarMite);

// ============================================================ 8. Pea Pod (lobs peas)
class PeaPod extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.2, hp: 2, speed: 0, heavy: true, loot: 'crumb_sugar_coin', weak: { fire: 2 } }); this.cd = 1.5 + Math.random(); this.pod = this.object3D.getObjectByName('pod'); }
  think(dt, ctx) {
    this.stopH(dt, 60); const d = this.toPlayer(_v); if (d < 18) this.turnToPlayer(3, dt);
    this.cd -= dt; if (this.pod) this.pod.scale.y = this.cd < 0.4 ? 1.25 : 1;
    if (this.cd <= 0) { this.cd = num(this.props.interval, 2.2); const p = this.plr(); if (p && d < 18) { const from = this.center().setY(this.pos.y + 1.2); fire(this, ctx, 'crumb_pea', from, lobDir(from, p.pos, 13, 14, _v.clone()), 1); this.sfx('pop'); this.poke(-0.4); } }
  }
}
export const peaPod = enemy('crumb_pea_pod', 'Pea Pod Popper', 'A pea plant in a ramekin that lobs bouncing peas at you. Weak to fire', [1, 1.3, 1],
  { tags: ['turret', 'plant', 'pea', 'lob'], props: { interval: { type: 'number', label: 'Fire every (s)', default: 2.2, min: 0.8, max: 8, step: 0.2 }, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.2); const pot = kit.cyl(0.5, 0.42, 0.45, C.porcelain, 16); r.inner.add(pot); for (let i = 0; i < 10; i++) { const f = kit.box(0.04, 0.42, 0.04, C.shade); const a = (i / 10) * Math.PI * 2; f.position.set(Math.sin(a) * 0.5, 0.01, Math.cos(a) * 0.5); r.inner.add(f); }
    const pod = kit.group(); pod.name = 'pod'; pod.position.y = 0.4; r.inner.add(pod); const shell = kit.blob(0.32, C.pea, undefined, 0.8, 1.6, 0.8); pod.add(shell); for (let i = 0; i < 3; i++) { const p = ball(kit, 0.1, 0xa8e070); p.position.set(0, 0.25 + i * 0.2, 0.2); pod.add(p); }
    eyesAt(F, pod, 'angry', 0, 0.75, 0.24, 0.55); const leaf = kit.blob(0.2, C.mintDark, undefined, 1.6, 0.2, 0.7); leaf.position.set(0.25, 0.9, 0); leaf.rotation.z = 0.5; pod.add(leaf); return r.root; }, PeaPod);

// ============================================================ 9. Meatball Roller
class MeatballRoller extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.1, hp: 2, speed: 5, loot: 'crumb_sugar_coin', heavy: false, weak: { water: 2 } }); this.ball = this.object3D.getObjectByName('meat'); this.v = 0; }
  think(dt, ctx) {
    const d = this.toPlayer(_v);
    if (d < 12 && Math.abs(this.playerDY()) < 3) { this.turnToward(yawOf(_v.x, _v.z), 1.6, dt); this.v = Math.min(this.speed, this.v + dt * 4); } else { this.v = Math.max(0, this.v - dt * 3); }
    if (this.body.grounded && this.ledgeAhead(0.3)) { this.v = 0; this.yaw += Math.PI * 0.5; }
    this.walk(this.v); if (this._wall) { this._wall = false; this.v = 0; this.yaw += Math.PI * 0.7; this.poke(-0.6); this.sfx('kick', { pitch: 0.6 }); }
  }
  onStomp(p, ctx) { this.bouncePlayer(12); this.v = 0; this.onHit({ kind: 'stomp', from: p, dir: _v.set(0, -1, 0).clone() }, ctx); }
  animate(dt) { if (this.ball) this.ball.rotation.x += (this.v * dt) / 0.5; }
}
export const meatballRoller = enemy('crumb_meatball_roller', 'Meatball Roller', 'A saucy meatball that rolls after you, faster and faster. Stomp it twice; weak to water', [1.1, 1.1, 1.1],
  { tags: ['roller', 'ball', 'meatball'], props: { speed: SPEED(5), loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.1); const meat = kit.group(); meat.name = 'meat'; meat.position.y = 0.55; r.inner.add(meat); const b = ball(kit, 0.55, 0x8a4a2a); meat.add(b); for (let i = 0; i < 8; i++) { const bump = ball(kit, 0.12, 0x6e3a20); const a = i * 2.4, e = (i / 8 - 0.5) * 2.4; bump.position.set(Math.cos(a) * Math.cos(e) * 0.52, Math.sin(e) * 0.52, Math.sin(a) * Math.cos(e) * 0.52); meat.add(bump); }
    const sauce = kit.blob(0.45, C.tomato, undefined, 1.1, 0.35, 1.1); sauce.position.y = 0.88; r.inner.add(sauce); const basil = kit.blob(0.12, C.mintDark, undefined, 1.6, 0.2, 0.8); basil.position.set(0.1, 1.1, 0); r.inner.add(basil); eyesAt(F, r.inner, 'angry', 0, 0.75, 0.5, 0.7); return r.root; }, MeatballRoller);

// ============================================================ 10. Teabag Drifter (floats, drips hot tea; heat source)
class TeabagDrifter extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.0, hp: 2, speed: 2.5, gravity: 0, loot: 'crumb_sugar_coin', heatPower: 0.7, heatR: 3, weak: { ice: 2 } }); this.cd = 1; this.flightHeight = num(this.props.hover, 3); }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v);
    const tx = p && d < 12 ? p.pos.x : this.home.x + Math.sin(this.t * 0.6) * 3, tz = p && d < 12 ? p.pos.z : this.home.z + Math.cos(this.t * 0.5) * 3;
    const ty = (p && d < 12 ? Math.max(p.pos.y + 3, this.home.y + 1) : (this.home.y + this.flightHeight)) + Math.sin(this.t * 2) * 0.3;
    this.body.vel.set((tx - this.pos.x) * 1.2, (ty - this.pos.y) * 2, (tz - this.pos.z) * 1.2); const h = Math.hypot(this.body.vel.x, this.body.vel.z); if (h > this.speed) { this.body.vel.x *= this.speed / h; this.body.vel.z *= this.speed / h; }
    this.turnToward(this.t * 0.8, 2, dt);
    if ((this.cd -= dt) <= 0) { this.cd = 0.9; fire(this, ctx, 'crumb_tea_drop', this.pos.clone().setY(this.pos.y - 0.1), _v.set(0, -1, 0), 1); }
  }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * 2) * 0.15; }
}
export const teabagDrifter = enemy('crumb_teabag_drifter', 'Teabag Drifter', 'Floats over you dripping HOT tea. It is a heat source: lure it over butter to melt slides! Weak to ice', [1, 1.2, 1],
  { tags: ['flying', 'heat', 'tea', 'dripper'], props: { hover: { type: 'number', label: 'Hover height', default: 3, min: 1, max: 8, step: 0.5 }, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1); const bag = F.panel(0.75, 0.8, 0.3, C.tea, 0.15); bag.position.y = 0.1; r.inner.add(bag); const fold = F.panel(0.77, 0.12, 0.32, 0xb8865a, 0.05); fold.position.y = 0.78; r.inner.add(fold);
    const str = kit.cyl(0.015, 0.015, 0.9, C.cream, 4); str.position.y = 0.9; r.inner.add(str); const tag = F.panel(0.3, 0.22, 0.04, C.jam, 0.03); tag.position.y = 1.7; r.inner.add(tag); eyesAt(F, r.inner, 'round', 0, 0.5, 0.17, 0.7);
    const steam = kit.group(); for (let i = 0; i < 3; i++) { const s = kit.sphere(0.08, kit.mat(0xffffff, { transparent: true, opacity: 0.5 })); s.position.set((i - 1) * 0.2, -0.1, 0); steam.add(s); } r.inner.add(steam); return r.root; }, TeabagDrifter);

// ============================================================ 11. Chili Imp (heat source; fire trail)
class ChiliImp extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 1.0, hp: 2, speed: 4, loot: 'crumb_sugar_coin', heatPower: 1.1, heatR: 3.2, weak: { water: 3, ice: 2 }, resist: { fire: 0 } }); this.trailT = 0; this.turnT = 0; }
  think(dt, ctx) {
    const d = this.toPlayer(_v);
    if (d < 6) this.chase(dt, this.speed, -1, 5); // scampers away from you
    else { if ((this.turnT -= dt) <= 0) { this.turnT = 0.8 + Math.random(); this._tgt2 = this.yaw + (Math.random() - 0.5) * 2.5; } this.turnToward(this._tgt2 ?? this.yaw, 4, dt); if (this.body.grounded && this.ledgeAhead(0.4)) { this.yaw += Math.PI; this._tgt2 = this.yaw; } this.walk(this.speed * 0.6); if (Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > num(this.props.patrol, 6)) this._tgt2 = yawOf(this.home.x - this.pos.x, this.home.z - this.pos.z); }
    if ((this.trailT -= dt) <= 0) { this.trailT = 0.12; this.fx('fire', this.pos.clone().setY(this.pos.y + 0.2), { count: 1, size: 0.6 }); }
  }
  onTouch(p) { this.hurtPlayer(1); }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * 16) * 0.12; }
}
export const chiliImp = enemy('crumb_chili_imp', 'Chili Imp', 'A red-hot chili pepper that scampers about trailing sparks. A HEAT SOURCE: it melts butter and wobbles jelly. Weak to water', [0.8, 1.1, 0.8],
  { tags: ['fire', 'heat', 'imp', 'chili'], props: { patrol: { type: 'number', label: 'Roam (m)', default: 6, min: 1, max: 20, step: 1 }, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1); const body = kit.blob(0.3, emis(kit, C.tomato, 0.35), undefined, 1, 1.5, 1); r.inner.add(body); const tip = coneC(kit, 0.18, 0.35, emis(kit, C.tomato, 0.35), 10); tip.rotation.x = Math.PI; tip.position.y = 0.05; r.inner.add(tip);
    const stem = kit.cyl(0.05, 0.1, 0.25, C.mintDark, 6); stem.position.y = 0.88; stem.rotation.z = 0.4; r.inner.add(stem); const cap = kit.blob(0.14, C.mintDark, undefined, 1.4, 0.4, 1.4); cap.position.y = 0.85; r.inner.add(cap);
    eyesAt(F, r.inner, 'angry', 0, 0.6, 0.27, 0.55); const fl = kit.cone(0.12, 0.3, emis(kit, 0xffb347, 1), 6); fl.position.set(0, 1.0, -0.1); fl.castShadow = false; r.inner.add(fl); return r.root; }, ChiliImp);

// ============================================================ 12. Ice Lolly Bat (chill source)
class LollyBat extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.9, hp: 1, speed: 4, gravity: 0, loot: 'crumb_sugar_coin', heatPower: -0.9, heatR: 3, weak: { fire: 3 }, meltsInHeat: true }); this.cd = 2; this.wL = this.object3D.getObjectByName('wingL'); this.wR = this.object3D.getObjectByName('wingR'); this.setState('circle'); }
  think(dt, ctx) {
    const p = this.plr(); const d = this.toPlayer(_v);
    if (this.state === 'circle') { const R = num(this.props.radius, 4); const a = this.t * 0.9; _w.set(this.home.x + Math.cos(a) * R, this.home.y + 2 + Math.sin(this.t * 2) * 0.4, this.home.z + Math.sin(a) * R); this.body.vel.set((_w.x - this.pos.x) * 2, (_w.y - this.pos.y) * 2, (_w.z - this.pos.z) * 2); this.yaw = a + Math.PI; if (p && d < 8 && this.stateT > 2.5) this.setState('swoop');
      if ((this.cd -= dt) <= 0) { this.cd = 2.4; if (p && d < 10) fire(this, ctx, 'crumb_ice_shard', this.center(), this.dirToPlayer(), 1); } }
    else if (this.state === 'swoop') { if (p) { this.body.vel.set((p.pos.x - this.pos.x) * 2.4, (p.pos.y + 0.8 - this.pos.y) * 2.4, (p.pos.z - this.pos.z) * 2.4); this.turnToPlayer(8, dt); } if (this.stateT > 1.2) this.setState('circle'); }
  }
  onHeat() { this.onHit({ kind: 'fire', damage: 1, from: null, dir: _v.set(0, 1, 0).clone() }, this.ctx); }
  animate() { const f = Math.sin(this.t * 18) * 0.7; if (this.wL) this.wL.rotation.z = f; if (this.wR) this.wR.rotation.z = -f; }
}
export const lollyBat = enemy('crumb_ice_lolly_bat', 'Ice Lolly Bat', 'A frosty popsicle bat that circles, swoops and spits ice shards. A CHILL source (sets jelly). Melts near heat', [1, 1, 1],
  { tags: ['flying', 'ice', 'cold', 'bat'], props: { radius: { type: 'number', label: 'Circle radius', default: 4, min: 1, max: 12, step: 0.5 }, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(0.9); const pop = F.panel(0.45, 0.65, 0.22, 0x9fe0ff, 0.18); pop.position.y = 0.2; r.inner.add(pop); const bite = F.panel(0.46, 0.2, 0.23, C.pink, 0.08); bite.position.y = 0.66; r.inner.add(bite);
    const stick = kit.box(0.08, 0.3, 0.04, C.wood); stick.position.y = -0.08; r.inner.add(stick); eyesAt(F, r.inner, 'slit', 0, 0.48, 0.12, 0.6);
    for (const [n, s] of [['wingL', -1], ['wingR', 1]]) { const w = kit.group(); w.name = n; w.position.set(s * 0.22, 0.5, 0); r.inner.add(w); const m = kit.blob(0.3, 0x6fb8e0, undefined, 1.6, 0.15, 0.9); m.position.x = s * 0.35; w.add(m); } return r.root; }, LollyBat);

// ============================================================ 13. Mousetrap Snapper
class MousetrapSnapper extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.6, hp: 2, speed: 0, heavy: true, loot: 'crumb_sugar_coin', stompable: false }); this.arm = this.object3D.getObjectByName('arm'); this.setState('armed'); }
  think(dt, ctx) {
    this.stopH(dt, 60); const d = this.toPlayer(_v);
    if (this.state === 'armed') { if (this.arm) this.arm.rotation.x = -2.6; if (d < 1.9 && Math.abs(this.playerDY()) < 1.5) { this.setState('snap'); this.sfx('crack', { pitch: 1.4 }); this.shake(0.15, 100); if (d < 1.6) this.hurtPlayer(1, 1.4); } }
    else if (this.state === 'snap') { if (this.arm) this.arm.rotation.x = Math.min(0, -2.6 + this.stateT * 30); if (this.stateT > 2.2) { this.setState('reset'); } }
    else if (this.state === 'reset') { if (this.arm) this.arm.rotation.x = -this.stateT * 2.6; if (this.stateT > 1) this.setState('armed'); }
    this.stompable = this.state === 'snap';
  }
  immune(hit) { return this.state === 'armed' && !['explosion', 'pound', 'fire'].includes(hit?.kind) && (hit?.kind !== 'shot' && hit?.kind !== 'ball'); }
}
export const mousetrap = enemy('crumb_mousetrap_snapper', 'Mousetrap Snapper', 'A cheesy mousetrap that SNAPS when you get close. Bait it, then stomp or hit it while it is sprung (shots work any time)', [1.4, 0.6, 1.8],
  { tags: ['trap', 'snapper', 'cheese'], props: { loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(0.6); r.inner.add(F.panel(1.2, 0.15, 1.7, C.wood, 0.04)); const ch = kit.wedge(0.4, 0.25, 0.4, C.cheese); ch.position.set(0, 0.15, 0.5); r.inner.add(ch);
    const arm = kit.group(); arm.name = 'arm'; arm.position.set(0, 0.17, 0); r.inner.add(arm); const bar = kit.box(1.0, 0.06, 0.06, C.steel); bar.position.set(0, 0, 0.7); arm.add(bar); for (const s of [-1, 1]) { const side = kit.box(0.06, 0.06, 0.7, C.steel); side.position.set(s * 0.5, 0, 0.35); arm.add(side); }
    const spring = kit.torus(0.12, 0.04, C.steelDark); spring.rotation.y = Math.PI / 2; spring.position.set(0, 0.12, 0); r.inner.add(spring); eyesAt(F, r.inner, 'angry', 0, 0.3, -0.55, 0.6); return r.root; }, MousetrapSnapper);

// ============================================================ 14. Egg Trooper (cracks into a speedy yolk)
class EggTrooper extends Foe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.3, hp: 2, speed: 1.6, loot: 'crumb_sugar_coin' }); this.shell = this.object3D.getObjectByName('shell'); this.cracked = false; }
  think(dt, ctx) { const d = this.toPlayer(_v); if (d < 10 && Math.abs(this.playerDY()) < 2) this.chase(dt, this.cracked ? 5 : this.speed, 1, this.cracked ? 8 : 4); else this.patrol(dt, 1); if (this.cracked) this.strike(1.1, 0.2, 1, 1); }
  onHurt() { if (!this.cracked) { this.cracked = true; if (this.shell) this.shell.visible = false; this.sfx('crack'); this.fx('debris', this.center(), { count: 10, color: 0xfff6e0 }); this.body.vel.y = 6; this.body.grounded = false; } }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * (this.cracked ? 18 : 6)) * 0.08; }
}
export const eggTrooper = enemy('crumb_egg_trooper', 'Egg Trooper', 'An egg in an eggcup helmet. The first hit cracks its shell and the angry yolk inside goes ZOOM', [1, 1.4, 1],
  { tags: ['egg', 'trooper'], props: { patrol: PATROL, loot: LOOT('crumb_sugar_coin') } },
  (part, kit) => { const F = K(kit); const r = F.rigBase(1.3); const yolk = kit.blob(0.32, C.butterDark, undefined, 1, 0.9, 1); yolk.position.y = 0.3; r.inner.add(yolk); eyesAt(F, r.inner, 'angry', 0, 0.55, 0.28, 0.6);
    const shell = kit.group(); shell.name = 'shell'; r.inner.add(shell); const egg = kit.blob(0.45, C.cream, undefined, 1, 1.35, 1); egg.position.y = 0.05; shell.add(egg); const cup = kit.cyl(0.42, 0.28, 0.4, C.jam, 14); cup.position.y = 0; shell.add(cup); const foot = kit.cyl(0.3, 0.3, 0.06, C.jam, 14); shell.add(foot);
    eyesAt(F, shell, 'round', 0, 0.75, 0.42, 0.7); for (let i = 0; i < 2; i++) { const c = kit.box(0.2, 0.02, 0.02, 0xc9b490); c.position.set(-0.1 + i * 0.18, 0.95 - i * 0.08, 0.38); c.rotation.z = i ? 0.7 : -0.6; shell.add(c); } return r.root; }, EggTrooper);

export const ENEMIES = [whiskWhirler, angryToaster, pepperGrinder, jellyWobbler, forkLancer, gingerGuard, sugarMite, peaPod, meatballRoller, teabagDrifter, chiliImp, lollyBat, mousetrap, eggTrooper];
