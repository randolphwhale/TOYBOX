// stomp signature mechanic: the RAMPAGE METER.
//  - MonsterSuit (Mount subclass, defineMount record): zip into a monster suit and you ARE the giant monster. Wrecking toy
//    buildings / Defence Corps vehicles fills the Rampage Meter (HUD stamina bar, labelled "Rampage Lv N"); a full meter
//    grows you a size (bus -> house -> tower -> skyscraper) and unlocks verbs:
//      Lv1 claw swipe (LMB)   Lv2 + tail sweep (every 3rd swipe) + landing shockwave   Lv3 + beam breath (Cast)
//      Lv4 + building throw (Swap: rip a building / car out and hurl it; Swap or Attack throws)
//    The suit soaks hits (HUD hull pips); Corps Shrink Rays knock you a size down; at 0 hull the suit deflates.
//  - ToyBuilding (Breakable subclass from systems/breakables.js): pastel toy buildings with structural collapse; breaking one
//    feeds the meter (and the city-wide destruction tally read by Rampage Gauges / gates).
//  - gainRampage(ctx, pts, pos) is the single entry point (enemies call it on death).
import { consumePress } from '../../play/Input.js';
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js';
import { Mount } from '../../systems/mounts.js';
import { Breakable, BREAK_BY } from '../../systems/breakables.js';
import { liveSet, num, str, bool } from '../../parts/mech_util.js';
import { box, surface } from '../../collision/shapes.js';
import { C, S, monsterRig, toyHouse, toyShop, toyTower, waterTank, hazardStripes, at, ball } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3();
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };

export const LEVELS = [
  { s: 1, label: 'Bus-size', unlock: 'Claw swipe ({attack})' },
  { s: 1.55, label: 'House-size', unlock: 'Tail sweep (every 3rd swipe) + landing shockwave' },
  { s: 2.2, label: 'Tower-size', unlock: 'BEAM BREATH ({cast})' },
  { s: 3.0, label: 'Skyscraper-size', unlock: 'BUILDING THROW ({swap})' },
];
const GAIN = [1, 0.75, 0.6, 1];

// ------------------------------------------------------------------ city-wide tally (per play session)
export function cityState(ctx) {
  let st = ctx._stompCity;
  if (!st || st.obj !== ctx.objectives) st = ctx._stompCity = { obj: ctx.objectives, score: 0, broken: 0 };
  return st;
}
export const activeMonster = (ctx) => { const m = ctx?.player?.mounted; return m && m.isMonsterSuit ? m : null; };
export function gainRampage(ctx, pts, pos) {
  if (!ctx || !(pts > 0)) return;
  const st = cityState(ctx); st.score += pts; st.broken++;
  const m = activeMonster(ctx); if (m) m.feed(pts, pos);
  try { ctx.events?.emit('stompRampage', { score: st.score, pts }); } catch (e) {}
  try { ctx.rules?.vars?.add?.('rampage', pts); } catch (e) {}
  // score-attack arenas (level.ext.mode, the mode kit): wreckage feeds the mode score + combo
  try { ctx.kits?.mode?.addScore?.(pts, { pos, source: 'rampage' }); } catch (e) {}
}

// ------------------------------------------------------------------ monster suit
export class MonsterSuit extends Mount {
  constructor(part, ctx, rec) {
    super(part, ctx, rec);
    this.isMonsterSuit = true; this.protectsPlayer = true; this.hidePlayer = true; this.isBigMonster = true;
    this.base = { r: rec.radius, h: rec.height, walk: rec.gait.walk, run: rec.gait.run, jump: rec.jump.vel };
    this.rec = { ...rec, gait: { ...rec.gait }, jump: { ...rec.jump } }; // per-instance (label / gait change with size)
    this.grow = this.object3D.getObjectByName('grow') || this.object3D;
    this.headN = this.object3D.getObjectByName('head'); this.jawN = this.object3D.getObjectByName('jaw'); this.mouthGlow = this.object3D.getObjectByName('mouthGlow');
    this.armL = this.object3D.getObjectByName('armL'); this.armR = this.object3D.getObjectByName('armR'); this.held = this.object3D.getObjectByName('heldChunk');
    this.level = Math.max(0, Math.min(3, (num(part, 'level', 1) | 0) - 1)); this.meter = 0;
    this.maxHull = 8; this.hullV = 8; this.invuln = 0; this.combo = 0; this.armT = 0; this.armSide = 1; this.tailT = 0;
    this.beamT = 0; this.beamTick = 0; this.beamCd = 0; this.throwCd = 0; this.holding = false; this.scanT = 0; this._hitCd = new Map(); this.deflateT = 0;
    this.curS = LEVELS[this.level].s; this.applySize(this.curS); this._label();
    this.rec.ability = (m, c) => m.claw(c);
    this.ability = this.rec.ability;
  }
  // HUD: stamina bar = rampage meter, hull pips = suit health
  get stamina() { return Math.max(0.5, this.meter ?? 0); } set stamina(v) {}
  get maxStamina() { return 100; } set maxStamina(v) {}
  get exhausted() { return false; } set exhausted(v) {}
  get sprinting() { return false; } set sprinting(v) {}
  get hull() { return this.hullV; } set hull(v) { this.hullV = v; }
  get alwaysActive() { return true; }
  _label() {
    const L = LEVELS[this.level]; this.rec.label = `Rampage Lv${this.level + 1} ${L.label}`;
    this.rec.abilityLabel = ['claw', 'claw / tail', 'claw · {cast} beam', 'claw · {cast} beam · {swap} throw'][this.level];
  }
  applySize(s) {
    const b = this.base; this.grow.scale.setScalar(s);
    this.body.radius = b.r * s; this.body.height = b.h * s; this.body.stepHeight = Math.max(0.5, b.h * s * 0.3);
    this.seatOffset = [0, b.h * s * 0.92, 0];
    this.rec.gait.walk = b.walk * (1 + 0.22 * (s - 1)); this.rec.gait.run = b.run * (1 + 0.22 * (s - 1)); this.rec.jump.vel = b.jump * (1 + 0.15 * (s - 1));
    this.rec.stompRadius = 2.6 * s;
  }
  feed(pts, pos) {
    if (this.deflateT > 0) return;
    this.meter += pts * GAIN[this.level];
    while (this.meter >= 100 && this.level < 3) { this.meter = Math.min(60, this.meter - 100); this.levelUp(); }
    if (this.meter > 100) this.meter = 100;
  }
  levelUp() {
    this.level = Math.min(3, this.level + 1); this._label();
    this.hullV = Math.min(this.maxHull, this.hullV + 3);
    const c = this.pos.clone().setY(this.pos.y + this.body.height);
    fx(this.ctx, 'ring', this.pos.clone(), { size: 6, color: C.beam }); fx(this.ctx, 'confetti', c, { count: 30 }); fx(this.ctx, 'sparkle', c, { count: 20, color: C.hazard });
    sfx(this.ctx, 'roar', this.pos, { pitch: 0.7 }); sfx(this.ctx, 'powerup', this.pos);
    try { this.ctx.camera?.shake?.(0.5, 500); } catch (e) {}
    toast(this.ctx, `RAMPAGE! Grew to ${LEVELS[this.level].label}: ${LEVELS[this.level].unlock} unlocked!`);
    try { this.ctx.objectives?.report?.('collect', { tag: 'stomp_rampage_level', n: 1 }); } catch (e) {}
  }
  shrink() {
    if (this.level <= 0) { this.meter = Math.max(0, this.meter - 40); return; }
    this.level--; this.meter = 60; this._label(); this.dropHeld();
    fx(this.ctx, 'poof', this.pos.clone().setY(this.pos.y + 1), { count: 20 }); sfx(this.ctx, 'whoosh', this.pos, { pitch: 1.8 });
    toast(this.ctx, `Shrink-rayed! Down to ${LEVELS[this.level].label}`);
  }
  onRiderHurt(n = 1) {
    if (this.invuln > 0 || this.deflateT > 0) return true;
    this.invuln = 0.9; this.hullV -= 1; this.meter = Math.max(0, this.meter - 8);
    fx(this.ctx, 'star', this.pos.clone().setY(this.pos.y + this.body.height * 0.7), { count: 6 }); sfx(this.ctx, 'hurt', this.pos, { pitch: 0.6 });
    if (this.hullV <= 0) this.deflate();
    return true;
  }
  // the monster's body is the hitbox while ridden (enemy shells / beams / blasts hit the suit, not a heart)
  onHit(hit) {
    if (this.ridden && hit) { const f = hit.from; if (f === this.ctx.player || f?.isPlayer || f === this) return false; this.onRiderHurt(1); return true; }
    return super.onHit(hit);
  }
  deflate() {
    const p = this.ctx.player; this.deflateT = 4; this.dropHeld();
    toast(this.ctx, 'Your monster suit deflated! It re-inflates in a few seconds');
    fx(this.ctx, 'poof', this.pos.clone().setY(this.pos.y + 1), { count: 30 }); sfx(this.ctx, 'whoosh', this.pos, { pitch: 0.6 });
    if (p && p.mounted === this) { try { p.dismount(true); } catch (e) {} }
    this.level = 0; this.meter = 0; this._label();
  }
  onMount(player) {
    if (this.deflateT > 0) { try { player.dismount(true); } catch (e) {} return; }
    super.onMount(player);
    const cam = this.ctx.camera; if (cam && Number.isFinite(cam.distTarget)) this._camD = cam.distTarget;
    if (!this._told) { this._told = true; toast(this.ctx, 'MONSTER MODE! Smash toy buildings to fill the Rampage Meter and GROW'); }
    sfx(this.ctx, 'roar', this.pos, { pitch: 0.9 });
  }
  onDismount(player) {
    super.onDismount(player);
    const cam = this.ctx.camera; if (cam && Number.isFinite(this._camD)) { cam.distTarget = this._camD; this._camD = null; }
    this.beamT = 0; if (this.mouthGlow) this.mouthGlow.visible = false;
  }
  canMount() { return this.deflateT <= 0; }
  // ---------------------------------------------------------------- abilities
  claw(ctx) {
    if (this.holding) { this.throwHeld(ctx); return 0.5; }
    const s = this.curS, b = this.body, p = ctx.player;
    this.combo = (this.combo + 1) % 3;
    if (this.level >= 1 && this.combo === 0) {
      // tail sweep: full circle
      this.tailT = 0.5; const R = b.radius + 2.2 * s;
      const ex = new Set([this]);
      this.hitBuildings(this.pos, R, -2, { kind: 'crush', damage: 2 + this.level, from: p }, ex);
      ctx.combat?.meleeArc(this.pos, this.yaw, { range: R, arcDeg: 360, height: b.height, hit: { kind: 'blunt', damage: 2 + this.level, knock: 14 }, owner: p, statics: true, staticKind: 'blunt', exclude: ex });
      fx(ctx, 'ring', this.pos.clone().setY(this.pos.y + 0.3), { size: R, color: C.hazard }); fx(ctx, 'dust', this.pos.clone(), { count: 16, speed: 3 });
      sfx(ctx, 'whoosh', this.pos, { pitch: 0.6 }); try { ctx.camera?.shake?.(0.3, 220); } catch (e) {}
      return 0.6;
    }
    this.armT = 0.3; this.armSide = -this.armSide;
    const f = _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const o = _v.copy(this.pos).addScaledVector(f, b.radius * 0.6);
    const R = b.radius + 1.3 * s; const ex = new Set([this]);
    this.hitBuildings(o, R, 0.2, { kind: this.level >= 2 ? 'crush' : 'blunt', damage: 1 + this.level, from: p }, ex);
    ctx.combat?.meleeArc(o, this.yaw, { range: R, arcDeg: 130, height: b.height, hit: { kind: 'slash', damage: 1 + this.level, knock: 9 }, owner: p, statics: true, staticKind: 'blunt', exclude: ex });
    fx(ctx, 'slashArc', o.clone().setY(this.pos.y + b.height * 0.55), { size: R, color: C.beam }); sfx(ctx, 'swing', this.pos, { pitch: 0.7 });
    return 0.32;
  }
  // box-distance hits on breakables (big buildings: centre is far from their faces)
  hitBuildings(origin, range, minDot, hit, exclude) {
    const yawF = _u.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); let n = 0;
    for (const bk of liveSet(this.ctx, 'fun_breakables')) {
      if (!bk.solid?.() || exclude?.has(bk)) continue;
      const dx = Math.max(0, Math.abs(bk.pos.x - origin.x) - bk.hx()), dz = Math.max(0, Math.abs(bk.pos.z - origin.z) - bk.hz());
      if (Math.hypot(dx, dz) > range) continue;
      if (bk.pos.y > this.pos.y + this.body.height + 0.5 || bk.top() < this.pos.y - 1) continue;
      if (minDot > -1) { const ddx = bk.pos.x - this.pos.x, ddz = bk.pos.z - this.pos.z, d = Math.hypot(ddx, ddz) || 1; if ((ddx * yawF.x + ddz * yawF.z) / d < minDot && Math.hypot(dx, dz) > 0.6) continue; }
      exclude?.add(bk); n++;
      try { bk.onHit({ ...hit, dir: _w.set(bk.pos.x - this.pos.x, 0, bk.pos.z - this.pos.z).normalize().clone(), pos: bk.pos.clone() }, this.ctx); } catch (e) { console.error(e); }
    }
    return n;
  }
  startBeam(ctx) {
    if (this.level < 2) { if (!this._beamHint) { this._beamHint = true; toast(ctx, 'Beam breath unlocks at Tower-size (Rampage Lv3)'); } return; }
    if (this.beamCd > 0 || this.beamT > 0) return;
    this.beamT = 1.6; this.beamCd = 3.2; this.beamTick = 0; sfx(ctx, 'roar', this.pos, { pitch: 1.2 }); sfx(ctx, 'laser', this.pos, { pitch: 0.5 });
  }
  beamStep(dt, ctx) {
    if (this.beamT <= 0) return;
    this.beamT -= dt; this.beamTick -= dt;
    if (this.beamTick > 0) return; this.beamTick = 0.06;
    const h = this.headN; if (!h) return;
    h.getWorldPosition(_v); const s = this.curS;
    const f = _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _v.addScaledVector(f, 0.6 * s);
    // aim slightly down toward the street, follow the camera aim if any
    // sweep down onto the street a few body-lengths ahead
    const dy = -Math.min(0.7, Math.max(0.12, (_v.y - this.pos.y) / (6 + 4 * s)));
    _w.set(f.x, dy, f.z).normalize();
    ctx.combat?.fire('stomp_beam_breath', { from: _v, dir: _w, owner: ctx.player, speedMul: 1 });
    if (rand() < 0.5) fx(ctx, 'magic', _v.clone(), { count: 2, color: C.beam });
  }
  grabSomething(ctx) {
    if (this.level < 3) { if (!this._throwHint) { this._throwHint = true; toast(ctx, 'Building throw unlocks at Skyscraper-size (Rampage Lv4)'); } return; }
    if (this.throwCd > 0) return;
    if (this.holding) { this.throwHeld(ctx); return; }
    const reach = this.body.radius + 3;
    let best = null, bd = Infinity;
    for (const bk of liveSet(ctx, 'fun_breakables')) {
      if (!bk.solid?.()) continue;
      const dx = Math.max(0, Math.abs(bk.pos.x - this.pos.x) - bk.hx()), dz = Math.max(0, Math.abs(bk.pos.z - this.pos.z) - bk.hz()); const d = Math.hypot(dx, dz);
      if (d < reach && d < bd && bk.top() > this.pos.y - 0.5) { bd = d; best = bk; }
    }
    if (!best) {
      const props = ctx.world?.entitiesInRadius?.(this.pos, reach + 1, (e) => e.isProp && e.alive !== false && !e.carriedBy) || [];
      if (props.length) { const pr = props[0]; try { ctx.despawn?.(pr); } catch (e) {} this.hold(ctx); return; }
      toast(ctx, 'Nothing to grab: get next to a building or car'); return;
    }
    try { best.breakApart({ kind: 'crush', from: ctx.player }); } catch (e) { console.error(e); }
    this.hold(ctx);
  }
  hold(ctx) { this.holding = true; this.throwCd = 0.3; if (this.held) this.held.visible = true; sfx(ctx, 'crumble', this.pos, { pitch: 0.6 }); this.armT = 0.4; }
  dropHeld() { this.holding = false; if (this.held) this.held.visible = false; }
  throwHeld(ctx) {
    this.dropHeld(); this.throwCd = 0.8; this.armT = 0.4;
    const f = _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _v.copy(this.pos).addScaledVector(f, this.body.radius + 0.6); _v.y += this.body.height * 1.02;
    _w.set(f.x, 0.22, f.z).normalize();
    ctx.combat?.fire('stomp_thrown_building', { from: _v, dir: _w, owner: ctx.player });
    sfx(ctx, 'whoosh', this.pos, { pitch: 0.5 }); try { ctx.camera?.shake?.(0.2, 150); } catch (e) {}
  }
  // ---------------------------------------------------------------- simulation
  think(dt, ctx) {
    if (this.deflateT > 0) {
      this.deflateT -= dt; this.grow.scale.set(this.curS * 1.1, this.curS * Math.max(0.15, 1 - (4 - this.deflateT) * 2), this.curS * 1.1);
      this.body.vel.x = this.body.vel.z = 0;
      if (this.deflateT <= 0) { this.hullV = this.maxHull; this.curS = LEVELS[0].s; this.applySize(this.curS); fx(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 1), { count: 16 }); }
      return;
    }
    // grow / shrink tween
    const tS = LEVELS[this.level].s;
    if (Math.abs(this.curS - tS) > 0.002) { this.curS += Math.sign(tS - this.curS) * Math.min(Math.abs(tS - this.curS), dt * 1.4); this.applySize(this.curS); }
    if (this.invuln > 0) this.invuln -= dt; if (this.beamCd > 0) this.beamCd -= dt; if (this.throwCd > 0) this.throwCd -= dt;
    if (this.armT > 0) this.armT -= dt; if (this.tailT > 0) this.tailT -= dt;
    super.think(dt, ctx);
    if (!this.ridden) { this.beamT = 0; return; }
    const inp = this.inp || ctx.input || {};
    if (consumePress(inp, 'cast')) this.startBeam(ctx); // consumed: the same G / T must not also cast a spell / cycle gear
    if (consumePress(inp, 'swap')) this.grabSomething(ctx);
    this.beamStep(dt, ctx);
    const cam = ctx.camera; if (cam && Number.isFinite(cam.distTarget)) cam.distTarget = Math.max(this._camD ?? 9, Math.min(30, 7 + this.body.height * 2.1));
    // walk-through destruction + crushing tiny foes
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.1; this.rampageContact(ctx); }
  }
  rampageContact(ctx) {
    const b = this.body, sp = Math.hypot(b.vel.x, b.vel.z), t = ctx.time ?? 0;
    for (const [k, v] of this._hitCd) if (v < t) this._hitCd.delete(k);
    if (sp > 2) {
      const f = _f.set(b.vel.x / sp, 0, b.vel.z / sp);
      for (const bk of liveSet(ctx, 'fun_breakables')) {
        if (!bk.solid?.() || this._hitCd.has(bk)) continue;
        const dx = Math.max(0, Math.abs(bk.pos.x - this.pos.x) - bk.hx()), dz = Math.max(0, Math.abs(bk.pos.z - this.pos.z) - bk.hz());
        if (Math.hypot(dx, dz) > b.radius + 0.5) continue;
        if (bk.pos.y > this.pos.y + b.height * 0.8 || bk.top() < this.pos.y + 0.2) continue;
        const ddx = bk.pos.x - this.pos.x, ddz = bk.pos.z - this.pos.z; if ((ddx * f.x + ddz * f.z) < -0.2) continue;
        this._hitCd.set(bk, t + 0.45);
        const hgt = bk.dims[1] * bk.scale.y, tower = hgt > b.height * 0.75;
        try { bk.onHit({ kind: tower ? 'blunt' : 'crush', damage: 1 + this.level, from: ctx.player, dir: f.clone(), pos: bk.pos.clone() }, ctx); } catch (e) { console.error(e); }
        try { ctx.camera?.shake?.(0.12, 100); } catch (e) {}
      }
    }
    if (this.level >= 1) {
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, b.radius + 0.3, (e) => e.isEnemy && !e.dead && !e.dying && !e.isBoss && !e.isBigMonster) || []) {
        if ((e.body?.height ?? 1) > b.height * 0.34 || this._hitCd.has(e)) continue;
        this._hitCd.set(e, t + 0.5);
        try { e.onHit?.({ kind: 'crush', damage: 5, from: ctx.player, dir: _w.set(0, -1, 0).clone() }, ctx); } catch (err) { console.error(err); }
      }
    }
  }
  _afterMove(dt, ctx) {
    super._afterMove(dt, ctx);
    const b = this.body;
    if (this.ridden && b.landed && (b.landingSpeed ?? 0) > 9 && this.level >= 1) {
      const R = 2 + this.curS * 1.6; const ex = new Set([this]);
      this.hitBuildings(this.pos, R, -2, { kind: 'pound', damage: 1 + this.level, from: ctx.player }, ex);
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, R, (e) => e.isActor && e.isEnemy && !e.dead && !e.dying) || []) {
        _w.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z); if (_w.lengthSq() < 1e-4) _w.set(0, 0, 1); _w.normalize();
        try { e.onHit?.({ kind: 'pound', damage: 1 + this.level, knock: 10, from: ctx.player, dir: _w.clone() }, ctx); } catch (err) { console.error(err); }
      }
      fx(ctx, 'ring', this.pos.clone().setY(this.pos.y + 0.1), { size: R, color: C.hazard }); fx(ctx, 'dust', this.pos.clone(), { count: 20, speed: 3 });
      sfx(ctx, 'pound', this.pos, { pitch: 0.6 }); try { ctx.camera?.shake?.(0.5, 320); } catch (e) {}
    }
  }
  _animate(dt) {
    super._animate(dt);
    const k = this.armT > 0 ? Math.sin((this.armT / 0.3) * Math.PI) : 0;
    if (this.armL) this.armL.rotation.x = this.holding ? -2.6 : -(this.armSide < 0 ? k * 1.6 : k * 0.3) + Math.sin(this.phase) * 0.15;
    if (this.armR) this.armR.rotation.x = this.holding ? -2.6 : -(this.armSide > 0 ? k * 1.6 : k * 0.3) - Math.sin(this.phase) * 0.15;
    if (this.jawN) this.jawN.rotation.x = this.beamT > 0 ? 0.55 : this.armT > 0 ? 0.25 : 0;
    if (this.mouthGlow) this.mouthGlow.visible = this.beamT > 0;
    if (this.tailT > 0) this.grow.rotation.y = (1 - this.tailT / 0.5) * Math.PI * 2; else if (this.grow.rotation.y !== 0) this.grow.rotation.y = 0;
    this.object3D.visible = this.invuln > 0 ? Math.sin(this.invuln * 40) > -0.3 : true;
  }
}

export function monsterSuitMesh(kit, look) {
  const root = monsterRig(kit, look);
  const grow = root.getObjectByName('grow');
  const chunk = kit.group(); chunk.name = 'heldChunk'; chunk.visible = false; chunk.position.set(0, 2.55, 0.3);
  const blk = toyTower(kit, 1.1, 1.2, 1.1, C.pink, 2); blk.position.y = -0.2; chunk.add(blk);
  grow.add(chunk);
  // zipper on the back (it's a suit!)
  const zip = kit.box(0.06, 1.0, 0.04, C.hazard); zip.position.set(0, 0.8, -0.58); grow.getObjectByName('body')?.add(zip) ?? grow.add(zip);
  return root;
}

// ------------------------------------------------------------------ toy buildings
// big buildings: heavy hits (pound, crush, blunt, explosions...) plus monster beam breath (fire / shock)
const MONSTER_BY = new Set([...BREAK_BY.heavy, 'fire', 'shock']);
const MAT = (o) => ({ label: o.label, style: 'toy', color: o.color, dark: o.dark ?? C.cream, debris: o.debris ?? o.color, by: 'any', sfx: o.sfx ?? 'crumble', pitch: o.pitch ?? 1, explode: o.explode });
export class ToyBuilding extends Breakable {
  constructor(part, ctx, spec) {
    super(part, ctx, 'stomp', 'block');
    this.spec = spec; this.dims = spec.size.slice(); this.M = MAT(spec);
    this.maxHp = Math.max(1, num(part, 'hp', spec.hp)); this.hp = this.maxHp;
    const by = str(part, 'breakBy', 'default'); this.by = by === 'default' ? (spec.by === 'monster' ? MONSTER_BY : spec.by ? BREAK_BY[spec.by] : null) : BREAK_BY[by] ?? null;
    this.isToyBuilding = true; this.points = spec.points;
  }
  breakApart(hit) {
    const was = this.broken; super.breakApart(hit);
    if (was || !this.broken) return;
    const c = this.center(new THREE.Vector3());
    fx(this.ctx, 'confetti', c, { count: 8 });
    gainRampage(this.ctx, this.points, c);
  }
}
function crackGroup(kit, w, h, d, name, n) {
  const g = kit.group(); g.name = name; g.visible = false; const m = kit.mat(C.ink);
  for (let i = 0; i < n; i++) { const c = kit.box(Math.min(w, h) * 0.3, 0.05, 0.03, m); c.castShadow = false; c.position.set((((i * 0.37) % 1) - 0.5) * w * 0.6, h * (0.25 + ((i * 0.29) % 0.5)), d / 2 + 0.03); c.rotation.z = (i % 2 ? 1 : -1) * (0.5 + i * 0.2); g.add(c); }
  return g;
}
const PROPS = (hp) => ({
  hp: { type: 'number', label: 'Hit points', default: hp, min: 1, max: 30, step: 1 },
  breakBy: { type: 'select', label: 'Breaks from', options: ['default', 'any', 'heavy', 'pound', 'explosive'], default: 'default' },
  drops: { type: 'select', label: 'Drops', options: ['none', 'coin', 'coins', 'gem', 'heart', 'random'], default: 'random' },
  dropType: { type: 'parttype', label: 'Drop part (overrides)', default: '' },
  structural: { type: 'bool', label: 'Falls without support', default: true },
  respawn: { type: 'number', label: 'Respawn after (s, 0 = never)', default: 0, min: 0, max: 60, step: 1 },
  channel: { type: 'text', label: 'Signal on break (A-H, blank = none)', default: '' },
});
function building(spec, build) {
  const [w, h, d] = spec.size;
  return {
    id: spec.id, category: 'land', label: spec.label, description: spec.description, size: [w, h, d], scaleMode: 'xyz', tier: spec.tier ?? 0,
    tags: ['breakable', 'building', 'rampage', 'city', 'toy', ...(spec.tags || [])], props: PROPS(spec.hp),
    buildMesh: (part, kit) => { const root = kit.group(), body = kit.group(); body.name = 'body'; root.add(body); body.add(build(kit, w, h, d)); body.add(crackGroup(kit, w, h, d, 'crack1', 3)); body.add(crackGroup(kit, w, h, d, 'crack2', 5)); return root; },
    // pitched roofs / domes get a matching top so you do not stand on thin air above the slope
    colliders: () => spec.top === 'roof' ? [box(w, h * 0.62, d), surface(w * 1.04, h * 0.38, d * 1.04, (u) => 1 - Math.abs(u), [0, h * 0.62, 0])]
      : spec.top === 'dome' ? [box(w, h * 0.8, d), surface(w * 0.9, h * 0.2, d * 0.9, (u, v) => Math.sqrt(Math.max(0, 1 - u * u - v * v)), [0, h * 0.8, 0])] : spec.id === 'stomp_corner_shop' ? [box(w,h,d), box(w*.86,.15,.5,[0,h*.55-.05,d/2+.25])] : [box(w, h, d)],
    create: (part, ctx) => new ToyBuilding(part, ctx, spec),
  };
}
export const toyHouseDef = building({ id: 'stomp_toy_house', label: 'Toy House', description: 'Pastel toy house: smash it to feed the Rampage Meter (+25)', size: [2.4, 2.6, 2.4], hp: 3, points: 25, color: C.peach, debris: C.peach, top: 'roof', tags: ['house'] },
  (kit, w, h, d) => toyHouse(kit, w, h, d, C.peach, C.red));
export const toyCottage = building({ id: 'stomp_toy_cottage', label: 'Mint Cottage', description: 'Little mint cottage with a lemon roof (+20)', size: [2, 2.2, 2], hp: 2, points: 20, color: C.mint, top: 'roof', tags: ['house'] },
  (kit, w, h, d) => toyHouse(kit, w, h, d, C.mint, C.hazard));
export const cornerShop = building({ id: 'stomp_corner_shop', label: 'Corner Shop', description: 'Striped-awning corner shop (+30)', size: [3, 2.4, 2.4], hp: 4, points: 30, color: C.mint, tags: ['shop', 'store'] },
  (kit, w, h, d) => toyShop(kit, w, h, d, C.mint, C.pink));
export const apartment = building({ id: 'stomp_apartment', label: 'Apartment Block', description: 'Five-floor pastel apartment: needs heavy hits (monster, pound, blunt) (+50)', size: [3, 6, 3], hp: 6, points: 50, by: 'monster', color: C.pink, tier: 1, tags: ['tower', 'flat'] },
  (kit, w, h, d) => { const g = toyTower(kit, w, h, d, C.pink, 5); const wt = waterTank(kit, 0.4); wt.position.set(0.6, h + 0.2, 0.4); g.add(wt); return g; });
export const officeTower = building({ id: 'stomp_office_tower', label: 'Office Tower', description: 'Sky-blue glass tower: only a big monster topples it (+80)', size: [3.5, 9, 3.5], hp: 10, points: 80, by: 'monster', color: C.sky, tier: 2, tags: ['skyscraper', 'tower'] },
  (kit, w, h, d) => { const g = toyTower(kit, w, h, d, C.sky, 8, 0.15); const ant = kit.cyl(0.05, 0.08, 1.4, C.steel, 6); ant.position.y = h + 0.2; g.add(ant); const tip = ball(kit, 0.1, C.red, { emissive: C.red }); tip.position.y = h + 1.65; g.add(tip); return g; });
export const floorBlock = building({ id: 'stomp_floor_block', label: 'Stackable Floor', description: 'One storey of a toy building: stack them into towers that topple floor by floor (+15)', size: [3, 2, 3], hp: 3, points: 15, color: C.lilac, tags: ['stack', 'floor', 'module'] },
  (kit, w, h, d) => toyTower(kit, w, h, d, C.lilac, 1));
export const gasStation = building({ id: 'stomp_gas_station', label: 'Fizz Pump Station', description: 'Soda-fuel station: goes BOOM when broken (chain reactions!) (+40)', size: [3, 2.2, 2.4], hp: 2, points: 40, color: C.lemon, explode: 3.2, sfx: 'break', tier: 1, tags: ['explosive', 'boom'] },
  (kit, w, h, d) => { const g = kit.group(); const base = kit.roundedBox(w * 0.5, h * 0.7, d * 0.7, 0.05, C.cream); base.position.x = -w * 0.22; g.add(base);
    const roof = kit.roundedBox(w, 0.2, d, 0.05, C.red); roof.position.y = h - 0.2; g.add(roof); for (const x of [-0.45, 0.45]) { const post = kit.cyl(0.08, 0.08, h - 0.2, C.cream, 8); post.position.set(w * x, 0, d * 0.35); g.add(post); }
    for (const x of [0.15, 0.35]) { const pump = kit.roundedBox(0.3, 0.8, 0.3, 0.06, C.lemon); pump.position.set(w * x, 0, 0); g.add(pump); const sc = kit.box(0.2, 0.15, 0.02, C.glass); sc.position.set(w * x, 0.55, 0.16); g.add(sc); }
    const st = hazardStripes(kit, w, 0.1, d * 1.01); st.position.y = h - 0.05; g.add(st); return g; });
export const corpsDepot = building({ id: 'stomp_corps_depot', label: 'Corps Depot', description: 'Defence Corps supply hut: drops a heart when wrecked (+35)', size: [3, 2.2, 3], hp: 5, points: 35, color: C.corps, debris: C.corps, tier: 1, top: 'dome', tags: ['military', 'corps', 'bunker'] },
  (kit, w, h, d) => { const g = kit.group(); g.add(kit.roundedBox(w, h * 0.8, d, 0.2, C.olive)); const dome = ball(kit, w * 0.45, C.olive); dome.scale.y = 0.35; dome.position.y = h * 0.8; g.add(dome); const st = hazardStripes(kit, w * 0.6, 0.18, 0.05); st.position.set(0, h * 0.55, d / 2 + 0.02); g.add(st); const dr = kit.box(w * 0.3, h * 0.45, 0.05, C.ink); dr.position.set(0, 0, d / 2 + 0.02); g.add(dr); const star = kit.box(0.4, 0.4, 0.02, C.white); star.rotation.z = Math.PI / 4; star.position.set(0, h * 0.62, d / 2 + 0.05); g.add(star); return g; });
export const BUILDINGS = [toyHouseDef, toyCottage, cornerShop, apartment, officeTower, floorBlock, gasStation, corpsDepot];
