// volt enemies: neon ninjas, bots and drones of Voltage City + MB Mecha-Bouncer + B Overlord MAINFRAME.
// All extend VoltEnemy (EnemyBase): chase holo decoys, get dazed by smoke, stunned by EMP, feed the Flow meter on death.
import * as THREE from 'three';
import { EnemyBase, fwd, yawOf, wrapAngle } from '../../parts/enemies_base.js';
import { Patroller } from '../../parts/enemies_ai.js';
import { alertMark, dizzyStars } from '../../parts/enemies_models.js';
import { spawnPart, capsuleHitsPlayer, toast } from '../../parts/mech_util.js';
import { VF, C, glowM, ghostM, neonBar, neonRing, botHead, textTex, texPlane, adTex } from './models.js';
import { addFlow, tickFlow } from './flow.js';
import { decoyFor } from './spells.js';
import { keycardMesh } from './items.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
const pn = (props, k, d) => { const v = Number(props?.[k]); return props?.[k] == null || !Number.isFinite(v) ? d : v; };
const E = (o) => ({ category: 'enemies', scaleMode: 'uniform', tier: 0, tags: ['enemy', 'robot'], props: {}, ...o });
const rigOf = (kit, h, alertY) => { const F = VF(kit); const r = F.rigBase(h); r.alert = alertMark(kit, alertY ?? h + 0.3); r.root.add(r.alert); r.dizzy = dizzyStars(kit, h + 0.1); r.dizzy.visible = false; r.root.add(r.dizzy); return { F, r }; };

// ================================================================= base
export class VoltEnemy extends EnemyBase {
  constructor(part, ctx, opts = {}) { super(part, ctx, opts); this.dazedT = 0; this.empT = 0; this.robot = opts.robot ?? true; this._tp = new THREE.Vector3(); this.hp = opts.hp ?? 1; }
  // target = holo decoy if one is up, else the player (writes horizontal dir into out, returns distance)
  toTarget(out = _v) {
    const d = decoyFor(this.ctx);
    if (d && d.pos.distanceTo(this.pos) < 25) { out.set(d.pos.x - this.pos.x, 0, d.pos.z - this.pos.z); const l = out.length(); if (l > 1e-4) out.divideScalar(l); this._tp.copy(d.pos); return l; }
    const l = this.toPlayer(out); const p = this.plr(); if (p) this._tp.copy(p.pos); return l;
  }
  turnToTarget(rate, dt) { const d = this.toTarget(_w); if (d < Infinity && d > 0.01) this.turnToward(yawOf(_w.x, _w.z), rate, dt); return d; }
  aimAt(from, out = new THREE.Vector3(), lead = 0.8) { return out.set(this._tp.x - from.x, this._tp.y + lead - from.y, this._tp.z - from.z).normalize(); }
  think(dt, ctx) {
    tickFlow(ctx, dt);
    if (this.dazedT > 0) { this.dazedT -= dt; this.stopH(dt); if (this.rig.dizzy) this.rig.dizzy.visible = this.dazedT > 0; return; }
    if (this.empT > 0) this.empT -= dt;
    this.brain(dt, ctx);
  }
  brain(dt, ctx) {}
  onDeath(style, hit) { const by = hit?.from; if (by && (by === this.ctx.player || by.isPlayer || by === 'player' || this.ctx.player && hit?.from === this.ctx.player)) addFlow(this.ctx, 6, 'kill'); else if (style === 'squash') addFlow(this.ctx, 6, 'stomp'); this.onVoltDeath?.(style, hit); }
  shoot(projId, from, dir) { try { const e = this.ctx.combat?.fire?.(projId, { from, dir, owner: this }); if (e) e.spawner = this; return e; } catch (err) { return null; } }
}

// ================================================================= 1. Patrol Drone (searchlight alarm + zaps)
class PatrolDrone extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.8, gravity: 0, hp: 2 }); this.flightHeight = pn(this.props, 'hover', 2.5); this.patrol = pn(this.props, 'patrol', 6); this.cd = 1; this.alarm = 0; this.ch = this.props.channel || ''; this.robot = true;
    this.hackable = { label: 'Patrol Drone', onHack: () => { this.friendly = true; this.glowColor.setHex(C.cyan); this.glow = 0.4; } }; }
  brain(dt) {
    this.body.vel.y = ((this.home.y + this.flightHeight) + Math.sin(this.t * 2) * 0.3 - this.pos.y) * 3;
    if (this.friendly) { // hacked: zaps enemies near it
      const list = this.nearbyActors(12).filter((e) => e.isEnemy && e !== this); this.stopH(dt);
      if (list[0] && (this.cd -= dt) <= 0) { this.cd = 1.2; const c = this.center(); this.ctx.combat?.fire?.('volt_drone_zap', { from: c, dir: V(list[0].pos.x - c.x, list[0].pos.y + 0.5 - c.y, list[0].pos.z - c.z).normalize(), owner: this.ctx.player }); }
      return;
    }
    const d = this.toTarget(_v); const dy = this._tp.y - this.pos.y;
    const seen = d < 11 && dy < 1 && dy > -12 && Math.abs(wrapAngle(Math.atan2(_v.x, _v.z) - this.yaw)) < 0.6;
    if (seen || this.alarm > 0) {
      if (this.alarm <= 0) { this.showAlert(); this.sfx('alarm', { volume: 0.5 }); if (this.ch) try { this.ctx.signals?.set?.(this.ch, true); } catch (e) {} }
      this.alarm = seen ? 3 : this.alarm - dt; this.turnToTarget(5, dt);
      if (d > 5) this.walk(3); else this.stopH(dt);
      if ((this.cd -= dt) <= 0) { this.cd = 1.4; const c = this.center(); this.shoot('volt_drone_zap', c, this.aimAt(c)); this.sfx('laser', { pitch: 1.3 }); }
      if (this.cd < 0.4) { this._tell = true; this.glowColor.setHex(0xff3a3a); this.glow = Math.min(0.8, (0.4 - this.cd) * 2); } else if (this._tell) { this._tell = false; this.glow = 0; } // telegraph: charges red before zapping
      if (this.alarm <= 0 && this.ch) try { this.ctx.signals?.set?.(this.ch, false); } catch (e) {}
    } else {
      if (this._tell) { this._tell = false; this.glow = 0; }
      const along = _a.copy(this.pos).sub(this.home); if (along.length() > this.patrol) this.turnToward(yawOf(-along.x, -along.z), 2, dt); else this.yaw += dt * 0.4;
      this.walk(2);
    }
  }
  animate(dt) { const { beam, rotors } = this.rig; if (rotors) rotors.forEach((r) => (r.rotation.y += dt * 30)); if (beam) beam.material = this.alarm > 0 ? this.rig.red : this.rig.cyan; this.rig.spin.rotation.z = Math.sin(this.t * 2) * 0.08; }
}
export const patrolDrone = E({ id: 'volt_patrol_drone', label: 'Patrol Drone', description: 'Hovering sentry with a searchlight: spots you, raises the alarm (optional channel) and zaps. Hack it to make it fight for you', size: [1.2, 1, 1.2], tags: ['enemy', 'drone', 'flying', 'hackable'],
  props: { hover: { type: 'number', label: 'Hover height', default: 2.5, min: 0.5, max: 10, step: 0.5 }, patrol: { type: 'number', label: 'Patrol radius', default: 6, min: 0, max: 20, step: 1 }, channel: { type: 'text', label: 'Alarm channel (optional)', default: '' } },
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 0.8); const body = F.panel(0.9, 0.4, 0.9, 'light', 0.18); body.position.y = 0.2; r.inner.add(body);
    const band = kit.box(0.92, 0.08, 0.92, glowM(kit, 'magenta')); band.position.y = 0.35; r.inner.add(band);
    const e = F.eyes('visor'); e.position.set(0, 0.48, 0.46); r.inner.add(e);
    const rotors = []; for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) { const arm = kit.box(0.3, 0.05, 0.05, F.m('dark')); arm.position.set(x * 0.7, 0.55, z * 0.7); r.inner.add(arm); const ro = kit.box(0.5, 0.02, 0.07, F.m('dark')); ro.position.set(x, 0.62, z); r.inner.add(ro); rotors.push(ro); }
    const cyan = ghostM(kit, 'cyan', 0.16), red = ghostM(kit, 'red', 0.22);
    const cg = new THREE.ConeGeometry(1.6, 4, 12, 1, true); cg.translate(0, -2, 0); const beam = new THREE.Mesh(cg, cyan); beam.rotation.x = -0.6; beam.position.set(0, 0.2, 0.3); beam.castShadow = false; r.inner.add(beam);
    Object.assign(r, { rotors, beam, cyan, red }); return r.root;
  }, create: (p, c) => new PatrolDrone(p, c) });

// ================================================================= 2. Riot Bot (front shield)
class RiotBot extends Patroller {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.6, speed: 1.6, hp: 3 }); this.hp = 3; this.robot = true; this.dazedT = 0; this.empT = 0; }
  think(dt, ctx) {
    tickFlow(ctx, dt); if (this.dazedT > 0) { this.dazedT -= dt; this.stopH(dt); return; }
    const d = this.toPlayer(_v);
    if (d < 7 && Math.abs(this.playerDY()) < 2) { this.turnToPlayer(3, dt); this.walk(this.speed * 1.6); if (this.state !== 'chase') { this.setState('chase'); this.showAlert(); } }
    else { if (this.state === 'chase') this.setState('patrol'); this.patrolStep(dt); }
  }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    const dir = hit?.dir; const front = dir && (fwd(this.yaw).dot(_a.set(dir.x, 0, dir.z).normalize()) < -0.3);
    if (front && this.empT <= 0 && ['slash', 'shot', 'pierce', 'blunt', 'ball', 'magic', 'water'].includes(hit.kind)) { this.sfx('clang'); this.fx('sparkle', this.center(), { count: 6, color: C.cyan }); this.poke(-0.2); if (hit.kind === 'water') { this.body.vel.x += dir.x * 4; this.body.vel.z += dir.z * 4; } return false; }
    return super.onHit(hit, ctx);
  }
  onDeath(style, hit) { addFlow(this.ctx, 8, 'kill'); }
  animate() { this.waddle(this.rig.feet, 8, 0.06); if (this.rig.baton) this.rig.baton.rotation.x = this.state === 'chase' ? -0.6 + Math.sin(this.t * 10) * 0.5 : -0.2; }
}
export const riotBot = E({ id: 'volt_riot_bot', label: 'Riot Bot', description: 'Armoured cop-bot with a riot shield: blocks frontal hits; attack from behind, stomp it, or EMP it', size: [1.2, 1.8, 1.2], tags: ['enemy', 'robot', 'shield'],
  props: { patrol: { type: 'number', label: 'Patrol', default: 4, min: 0, max: 20, step: 1 }, speed: { type: 'number', label: 'Speed', default: 1.6, min: 0.5, max: 4, step: 0.1 } },
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.6); const body = F.panel(0.9, 0.8, 0.7, 'asphalt', 0.15); body.position.y = 0.3; r.inner.add(body);
    const head = botHead(kit, 0.7, 0.5, 0.6, 'red'); head.position.y = 1.1; r.inner.add(head);
    const shield = kit.roundedBox(1.1, 1.2, 0.1, 0.05, ghostM(kit, 'cyan', 0.5)); shield.position.set(0, 0.25, 0.55); r.inner.add(shield);
    const sb = kit.box(1.12, 0.12, 0.12, glowM(kit, 'cyan')); sb.position.set(0, 1.35, 0.55); r.inner.add(sb);
    const lights = kit.box(0.3, 0.1, 0.2, glowM(kit, 'magenta')); lights.position.set(0, 1.62, 0); r.inner.add(lights);
    const baton = kit.group(); baton.position.set(0.6, 0.7, 0); const bb = kit.cyl(0.05, 0.05, 0.7, glowM(kit, 'acid'), 6); bb.rotation.x = Math.PI / 2; bb.position.z = 0.35; baton.add(bb); r.inner.add(baton);
    const feet = []; for (const x of [-0.25, 0.25]) { const f = F.panel(0.3, 0.3, 0.45, 'dark', 0.08); f.position.set(x, 0, 0); r.inner.add(f); feet.push(f); }
    Object.assign(r, { feet, baton }); return r.root;
  }, create: (p, c) => new RiotBot(p, c) });

// ================================================================= 3. Neon Ninja (teleport slash, shuriken)
class NeonNinja extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.5, hp: 3, robot: false }); this.cd = rnd(1, 2); this.setState('idle'); this.robot = false; }
  brain(dt, ctx) {
    const d = this.turnToTarget(8, dt);
    switch (this.state) {
      case 'idle': this.stopH(dt); if (d < 16) { this.setState('stalk'); this.showAlert(); } break;
      case 'stalk':
        if (d > 5) this.walk(3); else this.stopH(dt);
        if ((this.cd -= dt) <= 0) { this.cd = rnd(1.4, 2.4); if (d < 9 && Math.random() < 0.6) this.setState('vanish'); else { const c = this.center(); for (const a of [-0.2, 0, 0.2]) { const dir = this.aimAt(c, new THREE.Vector3()); dir.applyAxisAngle(V(0, 1, 0), a); this.shoot('volt_ninja_star', c, dir); } this.sfx('swing', { pitch: 1.4 }); } }
        if (d > 22) this.setState('idle'); break;
      case 'vanish': this.stopH(dt, 60); this.setOpacity(Math.max(0.05, 1 - this.stateT * 3));
        if (this.stateT > 0.35) { const p = this._tp; const back = Math.random() < 0.5 ? 1 : -1; const pl = this.plr(); const py = pl?.yaw ?? 0; const to = V(p.x - Math.sin(py) * 2 * back, p.y + 0.2, p.z - Math.cos(py) * 2 * back);
          try { const g = ctx.world?.groundAt?.(to.x, to.z, to.y + 2, 4); if (g) to.y = g.y; else to.copy(this.pos); } catch (e) {}
          this.pos.copy(to); this.setPose?.(this.pos, this.yaw); this.fx('shock', this.center(), { count: 10, color: C.magenta }); this.sfx('zap', { pitch: 1.6 }); this.setState('strike'); } break;
      case 'strike': this.setOpacity(Math.min(1, this.stateT * 5)); this.turnToTarget(14, dt); this.stopH(dt);
        if (this.stateT > 0.45 && !this._sl) { this._sl = true; if (d < 2.4) this.hurtPlayer(1, 1.2); this.fx('slashArc', this.center(), { size: 2, color: C.magenta }); this.sfx('slash'); }
        if (this.stateT > 0.8) { this._sl = false; this.setOpacity(1); this.setState('stalk'); } break;
    }
  }
  animate() { if (this.rig.blade) this.rig.blade.rotation.x = this.state === 'strike' ? -1.4 + Math.min(1, this.stateT * 3) * 2.4 : -0.4; if (this.rig.scarf) this.rig.scarf.rotation.x = 0.3 + Math.sin(this.t * 8) * 0.2; }
}
export const neonNinja = E({ id: 'volt_neon_ninja', label: 'Neon Ninja', description: 'Throws shuriken fans, vanishes and reappears behind you to slash (watch for the magenta flash!)', size: [1, 1.6, 1], tier: 1, tags: ['enemy', 'ninja', 'teleport'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.5); const body = F.panel(0.7, 0.75, 0.5, 'dark', 0.2); body.position.y = 0.35; r.inner.add(body);
    const head = kit.sphere(0.32, F.m('dark')); head.position.y = 1.0; r.inner.add(head);
    const mask = kit.box(0.6, 0.14, 0.1, glowM(kit, 'magenta')); mask.position.set(0, 1.28, 0.24); r.inner.add(mask);
    const e = F.eyes('slit'); e.scale.setScalar(0.7); e.position.set(0, 1.3, 0.3); r.inner.add(e);
    const scarf = kit.group(); scarf.position.set(0, 1.0, -0.25); const sc = kit.box(0.18, 0.06, 0.7, glowM(kit, 'cyan')); sc.position.z = -0.35; scarf.add(sc); r.inner.add(scarf);
    const belt = kit.box(0.72, 0.08, 0.52, glowM(kit, 'acid')); belt.position.y = 0.55; r.inner.add(belt);
    const blade = kit.group(); blade.position.set(0.45, 0.8, 0.1); const b = kit.box(0.05, 0.9, 0.08, glowM(kit, 'magenta', 1.2)); blade.add(b); r.inner.add(blade);
    for (const x of [-0.18, 0.18]) { const f = F.panel(0.2, 0.35, 0.3, 'asphalt', 0.05); f.position.set(x, 0, 0); r.inner.add(f); }
    Object.assign(r, { blade, scarf }); return r.root;
  }, create: (p, c) => new NeonNinja(p, c) });

// ================================================================= 4. Hack Spider (disables gear 3 s)
class HackSpider extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.5, hp: 1 }); this.stolen = null; this.stolenT = 0; this.cd = 0; }
  brain(dt) {
    this.cd -= dt; const d = this.turnToTarget(6, dt);
    if (d < 12) this.walk(this.stolen ? -2 : 4.2); else this.stopH(dt);
    if (this.stolen) { this.stolenT -= dt; if (this.stolenT <= 0) this.giveBack(); }
  }
  onTouch(player) {
    if (this.cd > 0) return; this.cd = 2;
    const eq = this.ctx.equipment; const id = eq?.active;
    if (id && !this.stolen) { try { eq.remove(id); } catch (e) {} this.stolen = id; this.stolenT = 3; this.sfx('zap'); this.fx('shock', player.pos.clone().setY(player.pos.y + 1), { count: 12, color: C.acid }); toast(this.ctx, 'Hack Spider jammed your gear! (3 s)'); }
    else this.hurtPlayer(1, 0.8);
  }
  giveBack() { if (!this.stolen) return; try { const eq = this.ctx.equipment; const before = eq.ammo?.(this.stolen); eq.give(this.stolen); const after = eq.ammo?.(this.stolen); if (Number.isFinite(before) && Number.isFinite(after) && after > before) eq.addAmmo(this.stolen, before - after); } catch (e) {} this.stolen = null; }
  onVoltDeath() { this.giveBack(); }
  dispose() { this.giveBack(); super.dispose(); }
  animate() { (this.rig.legs || []).forEach((l, i) => { l.rotation.z = (i % 2 ? 1 : -1) * (0.5 + Math.sin(this.t * 22 + i) * 0.25); }); }
}
export const hackSpider = E({ id: 'volt_hack_spider', label: 'Hack Spider', description: 'Skittering bug-bot: a touch jams your held gear for 3 s (stomp it to get it back sooner)', size: [1, 0.6, 1], tags: ['enemy', 'robot', 'spider', 'hacker'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 0.5); const body = kit.blob(0.32, F.m('dark'), undefined, 1.2, 0.6, 1.3); body.position.y = 0.15; r.inner.add(body);
    const chip = kit.box(0.3, 0.06, 0.3, glowM(kit, 'acid')); chip.position.y = 0.52; r.inner.add(chip);
    const e = F.eyes('glow'); e.scale.setScalar(0.55); e.position.set(0, 0.38, 0.38); r.inner.add(e);
    const legs = []; for (let i = 0; i < 6; i++) { const side = i < 3 ? -1 : 1; const z = -0.25 + (i % 3) * 0.25; const leg = kit.group(); leg.position.set(side * 0.3, 0.3, z); const l = kit.box(0.5, 0.05, 0.05, glowM(kit, i % 2 ? 'magenta' : 'cyan')); l.position.x = side * 0.25; leg.add(l); r.inner.add(leg); legs.push(leg); }
    r.legs = legs; return r.root;
  }, create: (p, c) => new HackSpider(p, c) });

// ================================================================= 5. Turbo Skater (trail hazard)
class TurboSkater extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.3, hp: 2, stepHeight: 0.4 }); this.trail = []; for (let i = 0; i < 24; i++) this.trail.push({ p: new THREE.Vector3(), t: -9 }); this.ti = 0; this.dropT = 0; this.setState('skate'); this.cd = 0; }
  brain(dt, ctx) {
    const T = this.t; const d = this.toTarget(_v);
    if (this.state === 'skate') { this.turnToTarget(1.4, dt); this.walk(d < 18 ? 7.5 : 3); if (this.wallHit(dt) || this.ledgeAheadFast(7.5)) { this.yaw += Math.PI * 0.7; this.poke(-0.4); } }
    if ((this.dropT -= dt) <= 0 && this.body.grounded) { this.dropT = 0.12; const s = this.trail[this.ti++ % this.trail.length]; s.p.copy(this.pos); s.t = T; this.fx('trail', this.pos.clone().setY(this.pos.y + 0.1), { count: 1, color: C.magenta }); }
    const p = this.plr(); this.cd -= dt;
    if (p && p.grounded && this.cd <= 0) for (const s of this.trail) if (T - s.t < 2.2 && T - s.t > 0.3 && Math.hypot(p.pos.x - s.p.x, p.pos.z - s.p.z) < 0.6 && Math.abs(p.pos.y - s.p.y) < 0.5) { this.cd = 1; this.hurtPlayer(1, 0.6, s.p); break; }
  }
  animate() { this.rig.spin.rotation.z = Math.sin(this.t * 3) * 0.2; if (this.rig.wheels) this.rig.wheels.forEach((w) => (w.rotation.x += 0.5)); }
}
export const turboSkater = E({ id: 'volt_turbo_skater', label: 'Turbo Skater', description: 'Roller punk who leaves a crackling magenta trail: don\'t step on it', size: [1, 1.4, 1], tags: ['enemy', 'skater', 'trail'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.3); const body = F.panel(0.6, 0.6, 0.45, 'magenta', 0.18); body.position.y = 0.4; r.inner.add(body);
    const head = kit.sphere(0.28, F.m('light')); head.position.y = 0.95; r.inner.add(head);
    const hair = kit.cone(0.18, 0.45, glowM(kit, 'acid'), 6); hair.position.set(0, 1.4, -0.05); r.inner.add(hair);
    const vis = kit.box(0.5, 0.12, 0.1, glowM(kit, 'cyan')); vis.position.set(0, 1.18, 0.23); r.inner.add(vis);
    const board = F.panel(0.4, 0.08, 1.0, 'dark', 0.04); board.position.y = 0.18; r.inner.add(board);
    for (const x of [-0.14, 0.14]) { const leg = F.panel(0.14, 0.2, 0.16, 'dark', 0.04); leg.position.set(x, 0.24, 0); r.inner.add(leg); }
    const wheels = []; for (const z of [-0.35, 0.35]) { const w = kit.cyl(0.1, 0.1, 0.42, glowM(kit, 'magenta'), 10); w.rotation.z = Math.PI / 2; w.position.set(0.21, 0, 0); const g = kit.group(w); g.position.set(0, 0.1, z); r.inner.add(g); wheels.push(g); }
    r.wheels = wheels; return r.root;
  }, create: (p, c) => new TurboSkater(p, c) });

// ================================================================= 6. Billboard Bot (hack -> platform)
class BillboardBot extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 1.2, height: 3, hp: 4, stompable: false, gravity: 40 }); this.heavy = true; this.cd = 2; this.stompable = false;
    this.hackable = { label: 'Billboard Bot', onHack: () => { this.tamed = true; this.contactDamage = 0; this.glowColor.setHex(C.acid); this.glow = 0.35; } }; }
  brain(dt) {
    this.stopH(dt); if (this.tamed) return;
    const d = this.turnToTarget(1.5, dt);
    if (d < 14 && (this.cd -= dt) <= 0) { this.cd = 2.2; const c = this.center(); c.y += 0.6; for (const a of [-0.25, 0.25]) { const dir = this.aimAt(c, new THREE.Vector3()); dir.applyAxisAngle(V(0, 1, 0), a); this.shoot('volt_sniper_bolt', c, dir); } this.sfx('laser'); this.poke(0.3); }
  }
  onTouch() { if (!this.tamed) this.hurtPlayer(1, 1.2); }
  animate() { if (this.rig.screen) this.rig.screen.position.z = 0.26 + (this.cd < 0.4 && !this.tamed ? Math.sin(this.t * 40) * 0.03 : 0); }
}
export const billboardBot = E({ id: 'volt_billboard_bot', label: 'Billboard Bot', description: 'Walking ad board that blasts twin bolts. Hack it and it becomes a friendly platform (stand on top)', size: [2.6, 3.2, 1], tier: 1, tags: ['enemy', 'robot', 'hackable', 'billboard'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 3, 3.4); for (const x of [-0.7, 0.7]) { const l = F.panel(0.3, 1.2, 0.4, 'metal', 0.08); l.position.x = x; r.inner.add(l); const f = F.panel(0.5, 0.2, 0.7, 'dark', 0.05); f.position.x = x; r.inner.add(f); }
    const board = F.panel(2.4, 1.8, 0.4, 'dark', 0.1); board.position.y = 1.2; r.inner.add(board);
    const screen = texPlane(kit, 2.2, 1.6, adTex(1)); screen.position.set(0, 2.1, 0.21); r.inner.add(screen);
    const e = F.eyes('angry'); e.position.set(0, 2.55, 0.3); r.inner.add(e);
    const top = kit.box(2.4, 0.1, 0.45, glowM(kit, 'acid')); top.position.y = 3.0; r.inner.add(top);
    r.screen = screen; return r.root;
  }, create: (p, c) => new BillboardBot(p, c) });

// ================================================================= 7. Taser Cable (swinging live wire; water shorts it)
class TaserCable extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 4.5, hp: 999, stompable: false, contactDamage: 0, gravity: 0 }); this.noPhysics = true; this.shorted = 0; this.len = 3.6; this.amp = pn(this.props, 'swing', 50) * Math.PI / 180; }
  brain(dt) {
    this.shorted -= dt; const th = Math.sin(this.t * 1.6) * this.amp; if (this.rig.piv) this.rig.piv.rotation.x = th;
    if (this.shorted > 0) return;
    const top = this.pos.clone().setY(this.pos.y + 4.4); const tip = top.clone().add(V(0, -Math.cos(th) * this.len, Math.sin(th) * this.len).applyAxisAngle(V(0, 1, 0), this.yaw));
    if (capsuleHitsPlayer(this.ctx, top.clone().lerp(tip, 0.5), tip, 0.25)) this.hurtPlayer(1, 1.3, tip);
    if (Math.random() < dt * 6) this.fx('shock', tip, { count: 2, color: C.cyan });
  }
  onHit(hit) { if (hit?.kind === 'water' || hit?.kind === 'ice') { this.shorted = 5; this.sfx('zap', { pitch: 0.6 }); this.fx('smoke', this.center(), { count: 8 }); toast(this.ctx, 'Shorted out!'); } else { this.sfx('zap'); this.fx('shock', this.center(), { count: 4, color: C.cyan }); } return false; }
  animate() { if (this.rig.tip) this.rig.tip.material = this.shorted > 0 ? this.rig.dead : this.rig.live; }
}
export const taserCable = E({ id: 'volt_taser_cable', label: 'Taser Cable', description: 'A snapped power line swinging from a pole: time your run. Water shorts it out for 5 s', size: [1, 4.6, 1], scaleMode: 'none', tags: ['enemy', 'hazard', 'shock', 'swing'],
  props: { swing: { type: 'number', label: 'Swing (deg)', default: 50, min: 0, max: 80, step: 5 } },
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 4.5, 5); const pole = kit.cyl(0.12, 0.16, 4.6, F.m('metal'), 8); r.inner.add(pole);
    const arm = kit.box(0.12, 0.12, 0.9, F.m('metal')); arm.position.set(0, 4.4, 0.3); r.inner.add(arm);
    const piv = kit.group(); piv.position.set(0, 4.4, 0); r.inner.add(piv);
    const w = kit.cyl(0.05, 0.05, 3.6, F.m('dark'), 6); w.rotation.x = Math.PI; piv.add(w);
    const live = glowM(kit, 'cyan', 1.6), dead = kit.mat(0x333344); const tip = kit.sphere(0.2, live); tip.position.y = -3.8; piv.add(tip);
    Object.assign(r, { piv, tip, live, dead }); return r.root;
  }, create: (p, c) => new TaserCable(p, c) });

// ================================================================= 8. Sniper Drone (laser sight)
class SniperDrone extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, gravity: 0, hp: 1 }); this.flightHeight = pn(this.props, 'hover', 5); this.cd = 2; this.aimT = 0; }
  brain(dt) {
    this.body.vel.y = ((this.home.y + this.flightHeight) - this.pos.y) * 3; this.stopH(dt); const d = this.turnToTarget(3, dt);
    const sight = this.rig.sight;
    if (d < 26) {
      if ((this.cd -= dt) <= 0) {
        this.aimT += dt; const c = this.center(); const dir = this.aimAt(c, _b); const len = c.distanceTo(_a.copy(this._tp).setY(this._tp.y + 0.8));
        if (sight) { sight.visible = Math.floor(this.aimT * (this.aimT > 0.9 ? 20 : 8)) % 2 === 0; sight.scale.set(1, len, 1); sight.lookAt?.(this._tp.x, this._tp.y + 0.8, this._tp.z); }
        if (this.aimT > 1.2) { this.shoot('volt_sniper_bolt', c, dir); this.sfx('laser', { pitch: 0.8 }); this.aimT = 0; this.cd = 2.2; if (sight) sight.visible = false; }
      }
    } else if (sight) sight.visible = false;
  }
  animate(dt) { this.rig.spin.rotation.z = Math.sin(this.t * 1.5) * 0.1; if (this.rig.ring) this.rig.ring.rotation.y += dt * 4; }
}
export const sniperDrone = E({ id: 'volt_sniper_drone', label: 'Sniper Drone', description: 'High-flying drone: a blinking red laser sight, then a fast bolt. Move when the sight blinks fast!', size: [1, 0.8, 1], tier: 1, tags: ['enemy', 'drone', 'flying', 'sniper'],
  props: { hover: { type: 'number', label: 'Hover height', default: 5, min: 1, max: 14, step: 0.5 } },
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 0.6); const body = kit.blob(0.3, F.m('asphalt'), undefined, 1, 0.8, 1.6); body.position.y = 0.06; r.inner.add(body);
    const eye = kit.sphere(0.12, glowM(kit, 'red', 1.6)); eye.position.set(0, 0.2, 0.4); r.inner.add(eye);
    const ring = neonRing(kit, 0.55, 0.04, 'magenta'); ring.position.y = 0.3; r.inner.add(ring);
    const sightG = new THREE.CylinderGeometry(0.02, 0.02, 1, 4); sightG.translate(0, 0.5, 0); sightG.rotateX(Math.PI / 2);
    const sight = new THREE.Mesh(sightG, glowM(kit, 'red', 2)); sight.position.set(0, 0.3, 0); sight.visible = false; sight.castShadow = false;
    // sight lives on root (world-aligned via lookAt) so it can point anywhere
    const holder = kit.group(sight); holder.position.y = 0; r.root.add(holder);
    Object.assign(r, { ring, sight }); return r.root;
  }, create: (p, c) => new SniperDrone(p, c) });

// ================================================================= 9. Compactor Mimic (dumpster ambush)
class Compactor extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 1.0, height: 1.3, hp: 3 }); this.setState('sleep'); this.weak = { water: 2 }; }
  brain(dt) {
    const d = this.toTarget(_v);
    if (this.state === 'sleep') { this.stopH(dt); if (d < 4) { this.setState('wake'); this.showAlert(); this.sfx('roar', { pitch: 1.6 }); } return; }
    if (this.state === 'wake') { this.stopH(dt); this.turnToTarget(6, dt); if (this.stateT > 0.5) this.setState('lunge'); return; }
    if (this.state === 'lunge') { this.walk(8); if (this.stateT > 0.6) this.setState('chomp'); return; }
    if (this.state === 'chomp') { this.stopH(dt); if (this.stateT > 1.0) this.setState(d < 10 ? 'wake' : 'sleep'); }
  }
  animate() { const lid = this.rig.lid; if (lid) lid.rotation.x = this.state === 'sleep' ? 0 : this.state === 'chomp' ? -Math.abs(Math.sin(this.stateT * 14)) * 0.9 : -0.9; if (this.rig.teeth) this.rig.teeth.visible = this.state !== 'sleep'; }
  onTouch() { if (this.state !== 'sleep') this.hurtPlayer(1, 1.4); }
}
export const compactor = E({ id: 'volt_compactor_mimic', label: 'Compactor Mimic', description: 'Looks like an alley dumpster... until you get close. Weak to water', size: [2.2, 1.5, 1.4], tags: ['enemy', 'mimic', 'ambush'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.3, 1.9); const body = F.panel(2.0, 1.0, 1.2, 0x2f6a5a, 0.08); r.inner.add(body);
    const lid = kit.group(); lid.position.set(0, 1.0, -0.6); const l = F.panel(2.1, 0.18, 1.3, 'dark', 0.05); l.position.z = 0.65; lid.add(l); r.inner.add(lid);
    const teeth = kit.group(); for (let i = 0; i < 6; i++) { const t = kit.cone(0.1, 0.22, F.m('light'), 4); t.rotation.x = Math.PI; t.position.set(-0.8 + i * 0.32, 1.0, 0.55); teeth.add(t); } teeth.visible = false; r.inner.add(teeth);
    const e = F.eyes('angry'); e.position.set(0, 0.75, 0.62); r.inner.add(e);
    const tag = texPlane(kit, 1.2, 0.3, textTex('NO DUMP', 'acid')); tag.position.set(0, 0.4, 0.61); r.inner.add(tag);
    Object.assign(r, { lid, teeth }); return r.root;
  }, create: (p, c) => new Compactor(p, c) });

// ================================================================= 10. Firewall (moving energy barrier; hack to pass)
class Firewall extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 3, hp: 999, stompable: false, contactDamage: 0, gravity: 0 }); this.noPhysics = true; this.travel = pn(this.props, 'travel', 6); this.speed = pn(this.props, 'speed', 2); this.off = false; this.w = pn(this.props, 'width', 4);
    this.hackable = { label: 'Firewall', onHack: () => { this.off = true; this.sfx('zap', { pitch: 0.6 }); addFlow(this.ctx, 10, 'firewall'); } }; }
  brain(dt) {
    if (this.off) { if (this.rig.wall) this.rig.wall.visible = Math.random() < 0.1; return; }
    const s = Math.sin(this.t * this.speed / Math.max(1, this.travel) * 2) * this.travel / 2; const f = fwd(this.homeYaw);
    this.pos.copy(this.home).addScaledVector(f, s); this.setPose?.(this.pos, this.yaw);
    _a.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const A = this.pos.clone().addScaledVector(_a, -this.w / 2).setY(this.pos.y + 0.2), B = this.pos.clone().addScaledVector(_a, this.w / 2).setY(this.pos.y + 0.2);
    for (const y of [0, 1.3, 2.6]) { A.y = B.y = this.pos.y + 0.2 + y; if (capsuleHitsPlayer(this.ctx, A, B, 0.2)) { this.hurtPlayer(1, 1.4); break; } }
  }
  onHit(hit) { this.sfx('clang'); this.fx('shock', this.center(), { count: 4, color: C.red }); return false; }
  animate() { if (this.rig.wall && !this.off) this.rig.wall.material.opacity = 0.45 + Math.sin(this.t * 10) * 0.1; }
}
export const firewall = E({ id: 'volt_firewall', label: 'Firewall', description: 'A sliding wall of red code: can\'t be hurt; time your dash past it, or hack it to drop it for good', size: [4, 3, 0.6], scaleMode: 'none', tier: 1, tags: ['enemy', 'barrier', 'hackable', 'hazard'],
  props: { width: { type: 'number', label: 'Width', default: 4, min: 1, max: 12, step: 0.5 }, travel: { type: 'number', label: 'Travel', default: 6, min: 0, max: 20, step: 1 }, speed: { type: 'number', label: 'Speed', default: 2, min: 0.5, max: 8, step: 0.5 } },
  buildMesh(part, kit) {
    const w = pn(part.props, 'width', 4); const { F, r } = rigOf(kit, 3, 3.4);
    const m = new THREE.MeshBasicMaterial({ color: C.red, transparent: true, opacity: 0.5, side: THREE.DoubleSide, toneMapped: false, depthWrite: false });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.8), m); wall.position.y = 1.6; r.inner.add(wall);
    for (const x of [-w / 2, w / 2]) { const p = F.panel(0.3, 3, 0.4, 'asphalt', 0.06); p.position.x = x; r.inner.add(p); }
    for (let i = 0; i < 5; i++) r.inner.add(neonBar(kit, V(-w / 2, 0.4 + i * 0.6, 0), V(w / 2, 0.4 + i * 0.6, 0), 'red', 0.03));
    const t = texPlane(kit, Math.min(3, w * 0.8), 0.5, textTex('ACCESS DENIED', 'red')); t.position.set(0, 2.85, 0.02); r.inner.add(t);
    r.wall = wall; return r.root;
  }, create: (p, c) => new Firewall(p, c) });

// ================================================================= 11. Courier Bot (flees with keycard)
class Courier extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.9, hp: 1 }); this.diveable = true; }
  brain(dt) {
    const d = this.toPlayer(_v);
    if (d < 10) { this.turnToward(yawOf(-_v.x, -_v.z) + Math.sin(this.t * 2) * 0.6, 6, dt); this.walk(d < 4 ? 6.5 : 5); if (this.wallHit(dt) || this.ledgeAhead(0.6)) this.yaw += 2; if (this.state !== 'flee') { this.setState('flee'); this.showAlert(); this.sfx('whistle', { pitch: 1.6 }); } }
    else { this.setState('idle'); this.stopH(dt); this.yaw += dt * 0.5; }
  }
  onVoltDeath() { spawnPart(this.ctx, this.props.drop || 'volt_keycard', this.pos.clone().setY(this.pos.y + 0.3), 0, { pop: true }); }
  animate() { if (this.rig.wheel) this.rig.wheel.rotation.x += Math.hypot(this.body.vel.x, this.body.vel.z) * 0.05; }
}
export const courier = E({ id: 'volt_courier_bot', label: 'Courier Bot', description: 'Speedy delivery bot carrying a keycard: chase it down and bonk it to get the card', size: [1, 1, 1], tags: ['enemy', 'chase', 'key'],
  props: { drop: { type: 'select', label: 'Carries', options: ['volt_keycard', 'volt_token', 'volt_battery', 'volt_data_shard'], default: 'volt_keycard' } },
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 0.9); const box = F.panel(0.7, 0.55, 0.6, 'acid', 0.12); box.position.y = 0.3; r.inner.add(box);
    const lid = kit.box(0.72, 0.06, 0.62, glowM(kit, 'magenta')); lid.position.y = 0.85; r.inner.add(lid);
    const scr = kit.box(0.4, 0.22, 0.05, glowM(kit, 'cyan')); scr.position.set(0, 0.6, 0.31); r.inner.add(scr);
    const e = F.eyes('button'); e.scale.setScalar(0.7); e.position.set(0, 0.6, 0.34); r.inner.add(e);
    const card = keycardMesh(kit); card.scale.setScalar(0.6); card.position.set(0, 1.15, 0); r.inner.add(card);
    const wheel = kit.group(); const wh = kit.cyl(0.18, 0.18, 0.5, F.m('dark'), 12); wh.rotation.z = Math.PI / 2; wh.position.x = 0.25; wheel.add(wh); wheel.position.y = 0.18; r.inner.add(wheel);
    r.wheel = wheel; return r.root;
  }, create: (p, c) => new Courier(p, c) });

// ================================================================= 12. Spam Popup (HUD nuisance; swat with attack)
const POP = new WeakMap();
function popupOverlay(ctx, on) {
  if (typeof document === 'undefined') return;
  let s = POP.get(ctx); if (!s) { s = { el: null, n: 0 }; POP.set(ctx, s); }
  s.n = Math.max(0, s.n + (on ? 1 : -1));
  if (s.n > 0 && !s.el) {
    const el = document.createElement('div'); el.className = 'volt-popup';
    el.style.cssText = 'position:fixed;left:50%;top:38%;transform:translate(-50%,-50%) rotate(-3deg);width:300px;padding:14px 16px;background:linear-gradient(135deg,#ff2fa8,#5a1d8a);border:3px solid #2ff3ff;border-radius:14px;box-shadow:0 0 24px #ff2fa8;color:#fff;font:900 20px Arial Black,Impact,sans-serif;text-align:center;pointer-events:none;z-index:31';
    el.innerHTML = 'YOU WON A FREE<br>NEON NOODLE!!!<div style="font:700 12px Arial,sans-serif;margin-top:6px;color:#e8ff3a">press ATTACK to close</div>';
    document.body.appendChild(el); s.el = el;
  }
  if (s.n === 0 && s.el) { s.el.remove(); s.el = null; }
  if (s.el) s.el.style.transform = `translate(-50%,-50%) rotate(${(Math.random() - 0.5) * 8}deg) scale(${1 + s.n * 0.1})`;
}
class SpamPopup extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.0, gravity: 0, hp: 1, contactDamage: 0 }); this.stuck = false; this.stuckT = 0; this.swats = 0; this.y0 = this.pos.y + 1.5; }
  brain(dt, ctx) {
    if (this.stuck) {
      this.stuckT += dt; const p = this.plr(); if (p) { this.pos.set(p.pos.x, p.pos.y + 2.6, p.pos.z); }
      if (ctx.input?.attack?.pressed || ctx.input?.action?.pressed) { this.swats++; this.sfx('pop', { pitch: 1 + this.swats * 0.2 }); }
      if (this.swats >= 2 || this.stuckT > 7) { this.unstick(); this.die('poof', { kind: 'slash', from: this.ctx.player }); }
      return;
    }
    const d = this.turnToTarget(4, dt); this.body.vel.y = (this.y0 + Math.sin(this.t * 3) * 0.4 - this.pos.y) * 3;
    if (d < 18) { this.walk(3.2); this.y0 = this._tp.y + 1.4; } else this.stopH(dt);
  }
  onTouch() { if (this.stuck || this.dead) return; this.stuck = true; this.noPhysics = true; this.noContact = true; this.sfx('ui', { pitch: 2 }); popupOverlay(this.ctx, true); this.object3D.scale.setScalar(0.5); }
  unstick() { if (this.stuck) { this.stuck = false; popupOverlay(this.ctx, false); } }
  onVoltDeath() { this.unstick(); }
  dispose() { this.unstick(); super.dispose(); }
  animate() { this.rig.spin.rotation.y = Math.sin(this.t * 4) * 0.3; }
}
export const spamPopup = E({ id: 'volt_spam_popup', label: 'Spam Popup', description: 'Floating holo-ad: if it touches you it pops up over your screen until you swat it (attack x2)', size: [1.4, 1.1, 0.4], tags: ['enemy', 'hologram', 'nuisance', 'flying'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.0); const frame = kit.roundedBox(1.3, 0.9, 0.12, 0.08, glowM(kit, 'magenta', 0.6)); frame.position.y = 0.05; r.inner.add(frame);
    const scr = texPlane(kit, 1.15, 0.6, textTex('WIN!!!', 'acid')); scr.position.set(0, 0.5, 0.07); r.inner.add(scr);
    const x = kit.box(0.18, 0.18, 0.05, glowM(kit, 'red')); x.position.set(0.55, 0.85, 0.08); r.inner.add(x);
    const e = F.eyes('round'); e.scale.setScalar(0.5); e.position.set(0, 0.25, 0.1); r.inner.add(e);
    return r.root;
  }, create: (p, c) => new SpamPopup(p, c) });

// ================================================================= 13. Glitch (erratic teleports; EMP freezes it)
class Glitch extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.1, hp: 2, gravity: 0 }); this.noPhysics = true; this.jT = 1; this.base = this.pos.clone(); }
  brain(dt) {
    const d = this.turnToTarget(5, dt);
    if (this.empT > 0) { this.object3D.visible = true; this.glowColor.setHex(C.cyan); this.glow = 0.6; return; } this.glow = 0;
    this.object3D.visible = Math.random() > 0.06;
    if ((this.jT -= dt) <= 0) {
      this.jT = rnd(0.6, 1.4); const tgt = d < 14 ? this._tp : this.home;
      const to = V(tgt.x + rnd(-3, 3), (tgt.y ?? this.home.y) + rnd(0.3, 1.8), tgt.z + rnd(-3, 3));
      if (to.distanceTo(this.home) > 18) to.copy(this.home);
      this.fx('shock', this.center(), { count: 6, color: C.violet }); this.pos.copy(to); this.setPose?.(this.pos, this.yaw); this.sfx('zap', { pitch: rnd(1.4, 2) });
    }
  }
  onTouch() { if (this.empT <= 0) this.hurtPlayer(1, 1); }
  onHit(hit, ctx) { if (this.empT <= 0 && hit?.kind !== 'shock' && !['stomp', 'pound', 'star', 'explosion'].includes(hit?.kind)) { if (Math.random() < 0.6) { this.jT = 0; this.sfx('ui', { pitch: 2.4 }); return false; } } return super.onHit(hit, ctx); }
  animate() { const s = this.rig.slices; if (s) s.forEach((m, i) => { m.position.x = Math.random() < 0.15 ? rnd(-0.15, 0.15) : 0; }); }
}
export const glitch = E({ id: 'volt_glitch', label: 'Glitch Sprite', description: 'A corrupted sprite that teleports erratically and dodges most hits. EMP or shock freezes it in place', size: [1, 1.2, 1], tier: 2, tags: ['enemy', 'teleport', 'hologram'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.1); const slices = [];
    const cols = ['violet', 'magenta', 'cyan', 'violet']; for (let i = 0; i < 4; i++) { const s = kit.box(0.8 - Math.abs(i - 1.5) * 0.15, 0.22, 0.7, ghostM(kit, cols[i], 0.75)); s.position.y = 0.1 + i * 0.25; r.inner.add(s); slices.push(s); }
    const e = F.eyes('glow'); e.position.set(0, 0.75, 0.37); r.inner.add(e);
    r.slices = slices; return r.root;
  }, create: (p, c) => new Glitch(p, c) });

// ================================================================= 14. Volt Hound (pack rusher)
class VoltHound extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.8, hp: 2 }); this.cd = rnd(0, 1); this.setState('prowl'); }
  brain(dt) {
    const d = this.turnToTarget(this.state === 'pounce' ? 1 : 7, dt);
    if (this.state === 'prowl') { if (d < 14) this.walk(d > 4 ? 5.5 : 2); else this.stopH(dt); if (d < 4.5 && (this.cd -= dt) <= 0) { this.setState('crouch'); this.sfx('roar', { pitch: 2 }); } }
    else if (this.state === 'crouch') { this.stopH(dt); this.poke(-0.05); if (this.stateT > 0.35) { this.setState('pounce'); this.walk(10); this.body.vel.y = 8; this.body.grounded = false; } }
    else if (this.state === 'pounce') { if (this.body.grounded && this.stateT > 0.2) { this.setState('prowl'); this.cd = 1.2; } }
  }
  animate() { const m = Math.min(1, Math.hypot(this.body.vel.x, this.body.vel.z) / 4); (this.rig.legs || []).forEach((l, i) => { l.rotation.x = Math.sin(this.t * 16 + (i % 2) * Math.PI) * 0.6 * m; }); if (this.rig.tail) this.rig.tail.rotation.y = Math.sin(this.t * 10) * 0.5; }
}
export const voltHound = E({ id: 'volt_volt_hound', label: 'Volt Hound', description: 'Robo-dog that runs in packs: crouches, then pounces', size: [0.9, 0.9, 1.3], tags: ['enemy', 'robot', 'dog', 'pack'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 0.8); const body = F.panel(0.5, 0.35, 0.9, 'asphalt', 0.12); body.position.y = 0.35; r.inner.add(body);
    const stripe = kit.box(0.52, 0.06, 0.92, glowM(kit, 'acid')); stripe.position.y = 0.6; r.inner.add(stripe);
    const head = F.panel(0.4, 0.32, 0.4, 'dark', 0.1); head.position.set(0, 0.55, 0.55); r.inner.add(head);
    const e = F.eyes('visor'); e.scale.setScalar(0.65); e.position.set(0, 0.75, 0.76); r.inner.add(e);
    for (const x of [-0.12, 0.12]) { const ear = kit.cone(0.07, 0.2, glowM(kit, 'magenta'), 4); ear.position.set(x, 0.87, 0.5); r.inner.add(ear); }
    const legs = []; for (const [x, z] of [[-0.18, 0.3], [0.18, 0.3], [-0.18, -0.3], [0.18, -0.3]]) { const g = kit.group(); g.position.set(x, 0.38, z); const l = kit.box(0.1, 0.38, 0.1, F.m('metal')); l.position.y = -0.38; g.add(l); r.inner.add(g); legs.push(g); }
    const tail = kit.group(); tail.position.set(0, 0.6, -0.45); const t = kit.box(0.05, 0.05, 0.35, glowM(kit, 'cyan')); t.position.z = -0.17; tail.add(t); r.inner.add(tail);
    Object.assign(r, { legs, tail }); return r.root;
  }, create: (p, c) => new VoltHound(p, c) });

// ================================================================= 15. Hack Turret (hack flips its team)
class HackTurret extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.4, hp: 3, stompable: true }); this.cd = 1.5; this.ally = false;
    this.hackable = { label: 'Turret', onHack: () => { this.ally = true; this.glowColor.setHex(C.cyan); this.glow = 0.35; if (this.rig.lamp) this.rig.lamp.material = this.rig.blue; } }; }
  brain(dt) {
    this.stopH(dt); let tgt = null;
    if (this.ally) { let bd = 16; for (const e of this.nearbyActors(16)) { if (!e.isEnemy || e === this || e.hackable?.done && e.ally) continue; const d = e.pos.distanceTo(this.pos); if (d < bd) { bd = d; tgt = e.pos; } } }
    else { const d = this.toTarget(_v); if (d < 15) tgt = this._tp; }
    if (!tgt) { this.yaw += dt * 0.6; return; }
    this.turnToward(yawOf(tgt.x - this.pos.x, tgt.z - this.pos.z), 3, dt);
    if ((this.cd -= dt) <= 0) { this.cd = this.ally ? 0.7 : 1.3; const c = this.center(); c.y += 0.3; const dir = V(tgt.x - c.x, tgt.y + 0.6 - c.y, tgt.z - c.z).normalize();
      if (this.ally) this.ctx.combat?.fire?.('volt_plasma_bolt', { from: c, dir, owner: this.ctx.player }); else this.shoot('volt_drone_zap', c, dir); this.sfx('laser', { pitch: this.ally ? 1.5 : 1 }); }
  }
  onTouch() { if (!this.ally) this.hurtPlayer(1); }
  onStomp(p, ctx) { if (this.ally) { this.bouncePlayer(11); return; } return super.onStomp(p, ctx); }
  onHit(hit, ctx) { if (this.ally && (hit?.from === this.ctx.player)) return false; return super.onHit(hit, ctx); }
}
export const hackTurret = E({ id: 'volt_hack_turret', label: 'Sentry Turret', description: 'Rooftop turret that zaps intruders. Hack it and it fires on other enemies instead', size: [1.2, 1.4, 1.2], tags: ['enemy', 'turret', 'hackable'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.4); r.inner.add(kit.cyl(0.55, 0.65, 0.5, F.m('asphalt'), 12));
    const ring = kit.cyl(0.57, 0.57, 0.08, glowM(kit, 'acid'), 12); ring.position.y = 0.45; r.inner.add(ring);
    const head = F.panel(0.8, 0.55, 0.8, 'light', 0.15); head.position.y = 0.55; r.inner.add(head);
    for (const x of [-0.15, 0.15]) { const b = kit.cyl(0.07, 0.07, 0.6, F.m('dark'), 8); b.rotation.x = Math.PI / 2; b.position.set(x, 0.85, 0.5); r.inner.add(b); }
    const red = glowM(kit, 'red', 1.5), blue = glowM(kit, 'cyan', 1.5); const lamp = kit.sphere(0.12, red); lamp.position.set(0, 1.12, 0.1); r.inner.add(lamp);
    Object.assign(r, { lamp, red, blue }); return r.root;
  }, create: (p, c) => new HackTurret(p, c) });

// ================================================================= 16. Synth Siren (sound-wave rings: jump them)
class SynthSiren extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.6, hp: 3, stompable: true }); this.rings = []; this.cd = 1.5; this.hitT = 0; }
  brain(dt) {
    this.stopH(dt); this.turnToTarget(2, dt); const d = this.toTarget(_v); this.hitT -= dt;
    if (d < 16 && (this.cd -= dt) <= 0) { this.cd = 2.2; const m = this.rig.pool?.find((x) => !x.visible); if (m) { m.visible = true; m.userData.r = 0.6; this.rings.push(m); } this.sfx('whistle', { pitch: 0.8 }); }
    const p = this.plr();
    for (let i = this.rings.length - 1; i >= 0; i--) { const m = this.rings[i]; m.userData.r += dt * 6; const R = m.userData.r; m.scale.set(R, 1, R); m.material.opacity = Math.max(0, 1 - R / 14);
      if (p && this.hitT <= 0 && Math.abs(p.pos.y - this.pos.y) < 0.6 && Math.abs(Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - R) < 0.45) { this.hitT = 1; this.hurtPlayer(1, 0.8); }
      if (R > 14) { m.visible = false; this.rings.splice(i, 1); } }
  }
  animate() { if (this.rig.mic) this.rig.mic.rotation.z = Math.sin(this.t * 6) * 0.2; }
  dispose() { super.dispose(); }
}
export const synthSiren = E({ id: 'volt_synth_siren', label: 'Synth Siren', description: 'Pop-bot diva: her song sends out ground rings. Jump over each ring!', size: [1.2, 1.8, 1.2], tier: 1, tags: ['enemy', 'sonic', 'music'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.6); const dress = kit.cone(0.6, 1.0, F.m('violet' in F.pal ? 'violet' : C.violet), 10); r.inner.add(dress);
    const torso = F.panel(0.45, 0.4, 0.35, 'magenta', 0.12); torso.position.y = 0.95; r.inner.add(torso);
    const head = kit.sphere(0.27, F.m('light')); head.position.y = 1.32; r.inner.add(head);
    const hair = kit.blob(0.32, glowM(kit, 'cyan', 0.8), undefined, 1.1, 0.8, 1.1); hair.position.set(0, 1.5, -0.05); r.inner.add(hair);
    const e = F.eyes('round'); e.scale.setScalar(0.6); e.position.set(0, 1.55, 0.25); r.inner.add(e);
    const mic = kit.group(); mic.position.set(0.3, 1.1, 0.25); const mm = kit.sphere(0.08, glowM(kit, 'acid')); mm.position.y = 0.2; mic.add(kit.cyl(0.02, 0.02, 0.2, F.m('dark'), 6), mm); r.inner.add(mic);
    const pool = []; for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 4, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.violet, transparent: true, toneMapped: false })); m.position.y = 0.15; m.visible = false; m.castShadow = false; r.root.add(m); pool.push(m); }
    Object.assign(r, { mic, pool }); return r.root;
  }, create: (p, c) => new SynthSiren(p, c) });

// ================================================================= 17. Data Leech (drains mana)
class DataLeech extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.6, gravity: 0, hp: 1, contactDamage: 0 }); this.y0 = this.pos.y + 1.5; }
  brain(dt, ctx) {
    const d = this.turnToTarget(5, dt); this.body.vel.y = (this.y0 + Math.sin(this.t * 4) * 0.3 - this.pos.y) * 3;
    if (d < 14) { this.walk(d > 2.2 ? 3.5 : 0); this.y0 = this._tp.y + 1.6; } else this.stopH(dt);
    if (d < 3 && ctx.spells && ctx.spells.mana > 0) { ctx.spells.mana = Math.max(0, ctx.spells.mana - dt * 14); if (Math.random() < dt * 8) { this.fx('magic', this.center(), { count: 1, color: C.violet }); try { ctx.events?.emit?.('mana', { mana: ctx.spells.mana, maxMana: ctx.spells.maxMana }); } catch (e) {} } this.glow = 0.4 + Math.sin(this.t * 12) * 0.2; } else this.glow = 0;
  }
  animate() { (this.rig.tendrils || []).forEach((t, i) => (t.rotation.x = Math.sin(this.t * 6 + i) * 0.5)); }
}
export const dataLeech = E({ id: 'volt_data_leech', label: 'Data Leech', description: 'Floating jellyfish of code: hovers near you and drains your mana', size: [0.8, 0.9, 0.8], tags: ['enemy', 'flying', 'mana'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 0.6); const dome = kit.blob(0.35, ghostM(kit, 'violet', 0.7), undefined, 1, 0.7, 1); dome.position.y = 0.25; r.inner.add(dome);
    const core = kit.sphere(0.12, glowM(kit, 'acid')); core.position.y = 0.32; r.inner.add(core);
    const e = F.eyes('glow'); e.scale.setScalar(0.5); e.position.set(0, 0.45, 0.3); r.inner.add(e);
    const tendrils = []; for (let i = 0; i < 4; i++) { const g = kit.group(); const a = (i / 4) * Math.PI * 2; g.position.set(Math.sin(a) * 0.2, 0.25, Math.cos(a) * 0.2); const t = kit.box(0.04, 0.5, 0.04, glowM(kit, 'magenta')); t.position.y = -0.5; g.add(t); r.inner.add(g); tendrils.push(g); }
    r.tendrils = tendrils; return r.root;
  }, create: (p, c) => new DataLeech(p, c) });

// ================================================================= MB Mecha-Bouncer (charge + shockwave; weak back battery)
class MechaBouncer extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 1.2, height: 3, hp: 10, stompable: true, contactDamage: 1 }); this.heavy = true; this.maxHp = 10; this.hp = 10; this.cd = 2; this.setState('idle'); this.waves = []; this.hitT = 0; this.isBoss = true; this.miniBoss = true; this.stomps = 0; }
  brain(dt) {
    const d = this.toTarget(_v); this.hitT -= dt;
    switch (this.state) {
      case 'idle': this.stopH(dt); if (d < 16 && this.inArena(this.plr(), 7)) { this.setState('stare'); this.showAlert(); toast(this.ctx, 'MECHA-BOUNCER: "Not on the list!"'); this.sfx('roar'); } break;
      case 'stare': this.stopH(dt); this.turnToTarget(3, dt); if (this.stateT > 1.0) this.setState(Math.random() < 0.55 ? 'charge' : 'jump'); break;
      case 'charge': if (this.stateT < 0.5) { this.stopH(dt); this.turnToTarget(4, dt); this.poke(-0.03); } else { this.walk(11); if (this.wallHit(dt) || this.stateT > 2.2 || this.ledgeAhead(1.2)) { this.setState('dazed'); this.shake(0.3, 250); this.sfx('clang'); } } break;
      case 'jump': if (this.stateT < 0.05) { this.body.vel.y = 15; this.body.grounded = false; this.sfx('jump', { pitch: 0.5 }); } this.turnToTarget(2, dt); this.walk(Math.min(6, d)); if (this.stateT > 0.3 && this.body.grounded) { this.slam(); this.setState('recover'); } break;
      case 'recover': this.stopH(dt); if (this.stateT > 1.2) this.setState('stare'); break;
      case 'dazed': this.stopH(dt); if (this.rig.dizzy) this.rig.dizzy.visible = true; if (this.stateT > 2.4) { if (this.rig.dizzy) this.rig.dizzy.visible = false; this.setState('stare'); } break;
    }
    const p = this.plr();
    for (let i = this.waves.length - 1; i >= 0; i--) { const m = this.waves[i]; m.userData.r += dt * 9; const R = m.userData.r; m.scale.set(R, 1, R); m.position.set(m.userData.x, m.userData.y + 0.1, m.userData.z); m.material.opacity = Math.max(0, 1 - R / 12);
      if (p && this.hitT <= 0 && this.inArena(p, 6.5) && Math.abs(p.pos.y - m.userData.y) < 0.6 && Math.abs(Math.hypot(p.pos.x - m.userData.x, p.pos.z - m.userData.z) - R) < 0.6) { this.hitT = 1; this.hurtPlayer(1, 1); }
      if (R > 12) { m.visible = false; this.waves.splice(i, 1); } }
  }
  // its 'club' is the platform it stands on: it wakes and its shockwaves bite only within ~7 m of home, so it can't knock a
  // player who is still crossing a bridge / gap toward it into the pit.
  inArena(p, r) { if (!p) return false; const h = this.home || this.pos; return Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < r * Math.max(1, this.scale?.x ?? 1); }
  slam() { this.shake(0.5, 350); this.sfx('stomp', { pitch: 0.5 }); this.fx('dust', this.pos, { count: 20, speed: 6 }); const m = this.rig.pool?.find((x) => !x.visible); if (m) { m.visible = true; m.userData = { r: 1, x: this.pos.x, y: this.pos.y, z: this.pos.z }; if (!this.extras.includes(m)) { m.parent?.remove(m); this.addFx(m); } this.waves.push(m); } }
  onStomp(player, ctx) { this.bouncePlayer(14); if (this.state === 'dazed' || this.stomps < 2) { this.stomps++; this.damage(2, { kind: 'stomp', from: player }); } else { this.sfx('clang'); } }
  onHit(hit, ctx) {
    if (this.dying || this.dead || !hit) return;
    const dir = hit.dir; const behind = dir && fwd(this.yaw).dot(_a.set(dir.x, 0, dir.z).normalize()) > 0.3;
    if (this.state === 'dazed' || behind || hit.kind === 'explosion' || hit.kind === 'shock') return this.damage(hit.kind === 'explosion' ? 2 : (hit.damage ?? 1), hit);
    this.sfx('clang'); this.fx('sparkle', this.center(), { count: 5, color: C.acid }); return false;
  }
  damage(n, hit) { if (this.invuln > 0) return false; this.invuln = 0.3; this.hp -= n; this.hurtFlash(0.4); this.poke(-0.3); try { this.ctx.events?.emit?.('bossHp', { id: this.id, label: 'Mecha-Bouncer', hp: this.hp, max: this.maxHp }); } catch (e) {} if (this.hp <= 0) { this.die('launch', hit); toast(this.ctx, 'Mecha-Bouncer is OUT!'); } return true; }
  onTouch() { this.hurtPlayer(1, this.state === 'charge' ? 2 : 1.2); }
  onVoltDeath() { addFlow(this.ctx, 40, 'boss'); spawnPart(this.ctx, 'volt_token', this.pos.clone().setY(this.pos.y + 0.5), 0, { pop: true }); }
  dispose() { super.dispose(); }
  animate() { const s = this.state; if (this.rig.arms) this.rig.arms.forEach((a, i) => (a.rotation.x = s === 'charge' ? -1.3 : s === 'jump' ? -2.6 : Math.sin(this.t * 2 + i) * 0.1)); if (this.rig.batt) this.rig.batt.material = Math.floor(this.t * 4) % 2 ? this.rig.hi : this.rig.lo; }
}
export const mechaBouncer = E({ id: 'volt_mecha_bouncer', label: 'Mecha-Bouncer', description: 'MINI-BOSS. Club doorman mech: charges and slams shockwave rings (jump them). Its back battery is weak; make it crash into a wall to daze it, then stomp!', size: [2.6, 3.2, 2.4], tier: 2, boss: true, tags: ['enemy', 'miniboss', 'boss', 'robot'],
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 3, 3.6); const legs = []; for (const x of [-0.55, 0.55]) { const l = F.panel(0.6, 1.0, 0.8, 'asphalt', 0.12); l.position.set(x, 0, 0); r.inner.add(l); legs.push(l); }
    const body = F.panel(2.2, 1.5, 1.6, 'dark', 0.3); body.position.y = 0.9; r.inner.add(body);
    const chest = kit.box(1.6, 0.3, 0.1, glowM(kit, 'magenta')); chest.position.set(0, 1.9, 0.81); r.inner.add(chest);
    const tag = texPlane(kit, 1.4, 0.35, textTex('SECURITY', 'acid')); tag.position.set(0, 1.45, 0.82); r.inner.add(tag);
    const head = botHead(kit, 0.9, 0.6, 0.7, 'magenta'); head.position.set(0, 2.4, 0.2); r.inner.add(head);
    const shades = kit.box(0.8, 0.18, 0.1, F.m('dark')); shades.position.set(0, 2.68, 0.58); r.inner.add(shades);
    const arms = []; for (const x of [-1.3, 1.3]) { const g = kit.group(); g.position.set(x, 2.1, 0); const a = F.panel(0.55, 1.3, 0.55, 'asphalt', 0.12); a.position.y = -1.3; g.add(a); const fist = F.panel(0.75, 0.6, 0.75, 'acid', 0.2); fist.position.y = -1.6; g.add(fist); r.inner.add(g); arms.push(g); }
    const lo = glowM(kit, 'cyan', 0.6), hi = glowM(kit, 'acid', 1.6); const batt = kit.box(1.0, 0.9, 0.3, lo); batt.position.set(0, 1.2, -0.95); r.inner.add(batt);
    const pool = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 4, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.acid, transparent: true, toneMapped: false })); m.visible = false; m.castShadow = false; m.userData.noClone = true; r.root.add(m); pool.push(m); }
    Object.assign(r, { arms, batt, lo, hi, pool }); return r.root;
  }, create: (p, c) => new MechaBouncer(p, c) });

// ================================================================= B Overlord MAINFRAME (tower climb, power nodes)
class PowerNode extends VoltEnemy {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.2, hp: 3, gravity: 0, stompable: true, contactDamage: 0 }); this.noPhysics = true; this.boss = null; this.isBoss = true; }
  brain(dt) { if (this.rig.orb) { this.rig.orb.position.y = 0.7 + Math.sin(this.t * 3) * 0.08; this.rig.orb.rotation.y += dt * 2; } if (this.boss?.shielded && Math.random() < dt * 3) this.fx('shock', this.center(), { count: 1, color: C.cyan }); }
  onStomp(p, ctx) { this.bouncePlayer(12); this.onHit({ kind: 'shock', damage: 2, from: p }, ctx); }
  onHit(hit, ctx) { if (['stomp', 'pound', 'explosion', 'star', 'dive'].includes(hit?.kind)) hit = { ...hit, kind: 'blunt', damage: 2 }; return super.onHit(hit, ctx); }
  onVoltDeath() { try { this.boss?.nodeDown(this); } catch (e) {} this.fx('shock', this.center(), { count: 20, color: C.acid }); }
}
export const powerNode = E({ id: 'volt_power_node', label: 'Power Node', hidden: true, description: 'Mainframe power node', size: [1, 1.3, 1], boss: true,
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 1.2); r.inner.add(F.panel(0.9, 0.4, 0.9, 'asphalt', 0.1));
    const orb = kit.group(); orb.position.y = 0.7; const o = kit.sphere(0.3, glowM(kit, 'acid', 1.4)); o.position.y = -0.3; orb.add(o); const ring = neonRing(kit, 0.45, 0.04, 'cyan'); orb.add(ring); r.inner.add(orb);
    r.orb = orb; return r.root;
  }, create: (p, c) => new PowerNode(p, c) });

class Mainframe extends VoltEnemy {
  constructor(part, ctx) {
    super(part, ctx, { radius: 2.2, height: 6, hp: 12, gravity: 0, stompable: true, contactDamage: 0 }); this.noPhysics = true; this.heavy = true; this.isBoss = true; this.alwaysActive = true;
    this.maxHp = 12; this.hp = 12; this.phase = 0; this.nodes = new Set(); this.shielded = true; this.cd = 3; this.sweepT = 0; this.minions = 0; this.started = false; this.hitT = 0;
  }
  setup() {
    if(this.ledges)return;
    this.ledges = [];
    const width = Math.max(1.5, Math.min(3.6, +this.part.props?.catwalkWidth || 1.5));
    // Keep the length radial. Its inner end carries the node, leaving
    // a separate outside route for players jumping up the spiral.
    for (let i = 0; i < 8; i++) {
      const a = this.yaw + i * Math.PI * 3 / 8;
      const y = this.pos.y + 1.6 + i * 1.5;
      const pos = V(this.pos.x + Math.sin(a) * 5.2, y, this.pos.z + Math.cos(a) * 5.2);
      const deck = this.ctx.spawn('volt_catwalk', { pos, yawRad: a + Math.PI / 2, scale: [1, 1, width / 1.5] });
      this.ledges.push({ a, y, deck });
    }
    this.spawnNodes();
  }
  spawnNodes() {
    const g = this.ctx.worldRef?.gravity;
    const picks = [[1, 3, 5], [2, 4, 6, 0], [3, 5, 7, 1]][this.phase % 3];
    for (const index of picks) {
      const { deck, a } = this.ledges[index];
      if (!deck) continue;
      // A hit can be delivered in the attacker's frame, or with no
      // temporary frame at all. The actual ledge owns the socket.
      const offset = V(-1.35 * Math.sin(a), .15, -1.35 * Math.cos(a));
      const q = deck.towerBasis;
      if (q) offset.applyQuaternion(q);
      if (g?.inFrame) offset.applyQuaternion(g.inFrame.inv);
      const foot = g ? g.aimPoint(deck, 0, V()) : deck.pos.clone();
      const node = spawnPart(this.ctx, 'volt_power_node', foot.add(offset), a);
      if (!node) continue;
      if (q) node._deckFrame = node.towerBasis = q.clone();
      node.boss = this;
      node.hp = node.maxHp = 3 + this.phase;
      this.nodes.add(node);
    }
    this.shielded = true; if (this.rig.shield) this.rig.shield.visible = true;
  }
  nodeDown(n) { this.nodes.delete(n); if (this.nodes.size === 0) { this.shielded = false; if (this.rig.shield) this.rig.shield.visible = false; toast(this.ctx, 'Shield DOWN! Strike the core!'); this.sfx('unlock'); this.coreT = 10; } else toast(this.ctx, `Power node down (${this.nodes.size} left)`); }
  brain(dt, ctx) {
    const d = this.toTarget(_v); this.hitT -= dt;
    if (!this.started) { if (d < 22) { this.started = true; this.setup(); toast(ctx, 'OVERLORD MAINFRAME: "UNAUTHORISED USER DETECTED."'); this.sfx('alarm'); } else return; }
    this.turnToTarget(0.8, dt);
    if (!this.shielded) { this.coreT -= dt; if (this.coreT <= 0) { toast(ctx, 'MAINFRAME: "REBOOTING DEFENCES."'); this.spawnNodes(); } }
    // attacks: laser sweep ring at the player's height + drone spawns
    if ((this.cd -= dt) <= 0) {
      this.cd = Math.max(2.2, 4 - this.phase * 0.6);
      if (Math.random() < 0.6) { this.sweepT = 2.2; this.sweepY = Math.max(this.pos.y + 0.6, this._tp.y + 0.6); this.sweepA = this.yaw - 1.2; this.sfx('laser', { pitch: 0.5 }); }
      else if (this.minions < 4) { const a = Math.random() * Math.PI * 2; const e = spawnPart(ctx, Math.random() < 0.5 ? 'volt_patrol_drone' : 'volt_glitch', V(this.pos.x + Math.sin(a) * 6, this._tp.y + 1, this.pos.z + Math.cos(a) * 6), a, { hover: 1.5, patrol: 4 }); if (e) { this.minions++; const od = e.onDeath?.bind(e); e.onDeath = (s, h) => { this.minions--; od?.(s, h); }; } }
    }
    const beam = this.rig.beam;
    if (this.sweepT > 0) {
      this.sweepT -= dt; this.sweepA += dt * 1.1; const warm = this.sweepT > 1.6;
      if (beam) { beam.visible = true; beam.position.y = this.sweepY - this.pos.y; beam.rotation.y = this.sweepA - this.yaw; beam.material = warm ? this.rig.warn : this.rig.hot; beam.scale.y = warm ? 0.3 : 1; }
      if (!warm && this.hitT <= 0) { _a.set(this.pos.x, this.sweepY, this.pos.z); _b.set(this.pos.x + Math.sin(this.sweepA) * 16, this.sweepY, this.pos.z + Math.cos(this.sweepA) * 16); if (capsuleHitsPlayer(ctx, _a, _b, 0.25)) { this.hitT = 1; this.hurtPlayer(1, 1.2); } }
    } else if (beam) beam.visible = false;
    if (this.rig.ring) this.rig.ring.rotation.y += dt * (this.shielded ? 1 : 4);
  }
  onStomp(p, ctx) { this.bouncePlayer(16); this.onHit({ kind: 'blunt', damage: 2, from: p }, ctx); }
  onHit(hit, ctx) {
    if (this.dying || this.dead) return;
    if (this.shielded) { this.sfx('clang'); this.fx('shock', this.center(), { count: 6, color: C.cyan }); return false; }
    if (this.invuln > 0) return false; this.invuln = 0.35;
    this.hp -= Math.max(1, Math.min(3, hit?.damage ?? 1)); this.hurtFlash(0.5); this.shake(0.2, 200);
    try { this.ctx.events?.emit?.('bossHp', { id: this.id, label: 'Overlord MAINFRAME', hp: this.hp, max: this.maxHp }); } catch (e) {}
    if (this.hp <= 0) { this.die('poof', hit); return true; }
    const ph = this.hp <= this.maxHp / 3 ? 2 : this.hp <= (this.maxHp * 2) / 3 ? 1 : 0;
    if (ph !== this.phase) { this.phase = ph; toast(this.ctx, ph === 2 ? 'MAINFRAME: "CRITICAL. ALL POWER TO DEFENCES."' : 'MAINFRAME: "REROUTING POWER."'); this.spawnNodes(); }
    return true;
  }
  dispose() {
    // A defeated tower keeps its stairs for the prize. Direct removal
    // of a live encounter also retires its sockets and temporary decks.
    if(!this.dead&&!this.dying){
      for(const node of this.nodes){node.boss=null;this.ctx.despawn?.(node)}
      this.nodes.clear();
      for(const step of this.ledges||[])if(step.deck)this.ctx.despawn?.(step.deck);
    }
    super.dispose();
  }
  onVoltDeath() {
    for (const n of this.nodes) try { n.die('poof'); } catch (e) {} this.nodes.clear();
    toast(this.ctx, 'OVERLORD MAINFRAME offline! Voltage City is free!'); this.shake(0.8, 800); addFlow(this.ctx, 100, 'boss');
    for (let i = 0; i < 3; i++) spawnPart(this.ctx, 'volt_token', V(this.pos.x + (i - 1) * 1.5, this.pos.y + 0.5, this.pos.z + 3), 0, { pop: true });
    // the showcase's finale: like every other boss, the MAINFRAME drops the level's goal star (unless the level already has one)
    if (!this.ctx.world?.entities?.some?.((e) => e.part?.type === 'goal_star' && e.alive !== false)) {
      // Keep the prize inside the spiral, clear of the ledges. A final
      // shot can be coming from an entirely different face of the planet.
      const at=this.gravityFrame?this.ctx.worldRef.gravity.aimPoint(this,.55,V(0,0,0)):V(this.pos.x,this.pos.y+1,this.pos.z+4.5);
      spawnPart(this.ctx,'goal_star',at,0,{pop:true,popHeight:this.gravityFrame?.35:1.2});
    }
    try { this.ctx.objectives?.report?.('defeat', { tag: 'volt_mainframe' }); } catch (e) {}
  }
}
export const mainframe = E({ id: 'volt_overlord_mainframe', label: 'Overlord MAINFRAME', description: 'BOSS. A server-tower tyrant: climb its spiral catwalks and smash the glowing power nodes to drop its shield, then strike the core. Sweeping lasers + drone minions', size: [4.4, 12, 4.4], scaleMode: 'none', tier: 3, boss: true, tags: ['enemy', 'boss', 'tower', 'robot'],
  props: { catwalkWidth: { type: 'number', label: 'Catwalk width (m)', default: 1.5, min: 1.5, max: 3.6, step: .1,
    tip: 'Wider steps give more room to land and run past the power nodes. Leave clear space above the top step for jumps.' } },
  buildMesh(part, kit) {
    const { F, r } = rigOf(kit, 6, 13); r.inner.add(F.panel(4.4, 1, 4.4, 'asphalt', 0.15));
    const tower = F.panel(3.2, 11, 3.2, 'dark', 0.2); r.inner.add(tower);
    for (let i = 0; i < 10; i++) { const b = kit.box(3.25, 0.08, 3.25, glowM(kit, i % 3 === 0 ? 'magenta' : 'cyan', 0.7)); b.position.y = 1 + i * 1.05; r.inner.add(b); }
    const face = F.panel(2.4, 1.6, 0.2, 'asphalt', 0.1); face.position.set(0, 9.2, 1.62); r.inner.add(face);
    const scr = texPlane(kit, 2.2, 0.5, textTex('M41NFR4ME', 'magenta')); scr.position.set(0, 10.4, 1.73); r.inner.add(scr);
    const e = F.eyes('glow'); e.scale.setScalar(2.2); e.position.set(0, 10, 1.75); r.inner.add(e);
    const core = kit.sphere(0.9, glowM(kit, 'acid', 1.5)); core.position.y = 11; r.inner.add(core);
    const ring = neonRing(kit, 1.5, 0.08, 'magenta'); ring.position.y = 11.9; r.inner.add(ring);
    const shield = kit.sphere(1.6, ghostM(kit, 'cyan', 0.3)); shield.position.y = 10.3; r.inner.add(shield);
    const warn = new THREE.MeshBasicMaterial({ color: C.red, transparent: true, opacity: 0.35, toneMapped: false }), hot = new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false });
    const bg = new THREE.BoxGeometry(0.15, 0.15, 16); bg.translate(0, 0, 8); const beam = new THREE.Mesh(bg, hot); beam.visible = false; beam.castShadow = false; beam.userData.noClone = true; r.root.add(beam);
    Object.assign(r, { shield, ring, beam, warn, hot }); return r.root;
  }, colliders: () => [], create: (p, c) => new Mainframe(p, c) });

export default [patrolDrone, riotBot, neonNinja, hackSpider, turboSkater, billboardBot, taserCable, sniperDrone, compactor, firewall, courier, spamPopup, glitch, voltHound, hackTurret, synthSiren, dataLeech, mechaBouncer, powerNode, mainframe];
