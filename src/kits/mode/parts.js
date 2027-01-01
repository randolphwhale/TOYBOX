// k2_mode: runtime for every md_ part of src/parts/kit_mode.js (meshes, colliders and props live there). M = ctx.kits.mode (runtime.js).
// House rules: scoring goes through M.addScore (combos, onScore, win checks); counters are rule vars (M.V); nothing scores while the mode is
// in its intro, between rounds or over (M.running); randomness from ctx.rng forks, time from ctx.time.
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import {inheritBorrow} from '../../play/borrowForms.js';
import { Mech, toLocal, toWorld, dirWorld } from '../../parts/mech_util.js';
import { npcHub } from '../../systems/npc.js';
import { kickProp, isMatchBall } from '../../systems/sports.js';
import { parseWaves, WAVE_PRESETS, wavesHere } from '../../systems/waves.js';
import { anyOpen } from '../../input/uiStack.js';
import { teamColor, colorOf, productColor } from '../../parts/kit_mode.js';
import { RISE_SECONDS, moveFinishZone } from '../../gfx/endModels.js';
import { isHudType } from '../../packs/heads/mode.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _a = new THREE.Vector3(), _l = new THREE.Vector3();
const prop = (part, k) => { const v = part?.props?.[k]; return v === '' || v == null ? OWN.get(part)?.[k]?.default : v; };
const OWN = new WeakMap(); // part -> its def props (franchise copies of md_ parts keep their own defaults)
const num = (part, k, d) => { const v = prop(part, k); return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
const str = (part, k, d) => { const v = prop(part, k); return typeof v === 'string' && v !== '' ? v : d; };
const bool = (part, k, d) => { const v = prop(part, k); return v == null ? d : !!v; };

class MPart extends Mech {
  constructor(part, ctx, M, opts) { super(part, ctx, opts); this.M = M; M.add(this); this.noSlow = true; this.alwaysActive = true; }
  n(k, d, a = -1e9, b = 1e9) { return clamp(num(this.part, k, d), a, b); }
  s(k, d) { return str(this.part, k, d); }
  b(k, d) { return bool(this.part, k, d); }
  mdName() { return this.s('name', '') || this.def?.label || this.part?.type; }
  get hero() { const p = this.ctx.player; return p && p.pos && !p.dead ? p : null; }
  local(p) { return toLocal(this, p, _l); }
  pop(text, color, y = 2.6) { this.M.hud?.worldPop?.(text, color, this.pos.clone().add(_a.set(0, y, 0))); }
  dispose() { this.M.remove(this); super.dispose?.(); }
}
// props near an entity (balls and thrown things), via the World's spatial hash
const propsNear = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isProp && e.alive !== false && !e.carriedBy) || [];
const foesNear = (M, pos, r) => (M.ctx.world?.entitiesInRadius?.(pos, r, (e) => M.isFoe(e)) || []);
// a scored ball flies home: poof, then back to where the level placed it, at rest
function sendHome(ctx, ball, delay = 0.7) {
  if (!ball || ball._mdHome) return; const home = ball._mdHomePos || (Array.isArray(ball.part?.pos) ? new THREE.Vector3(+ball.part.pos[0] || 0, (+ball.part.pos[1] || 0) + 0.4, +ball.part.pos[2] || 0) : null); if (!home) return;
  ball._mdHomePos = home; ball._mdHome = delay;
}
function tickHome(ctx, ball, dt) {
  if (!(ball._mdHome > 0)) return; ball._mdHome -= dt; if (ball._mdHome > 0) return; ball._mdHome = 0;
  try { ctx.particles?.burst?.('poof', ball.pos.clone(), { count: 10 }); } catch (e) {}
  if (ball.carriedBy) { try { ctx.player?.loadout?.carry?.drop?.(); } catch (e) {} }
  ball.pos.copy(ball._mdHomePos); if (ball.body) { ball.body.vel.set(0, 0, 0); ball.body.grounded = false; } ball.sleepT = 0; ball.lastTouch = null;
  try { ball.setPose?.(ball.pos, ball.yaw); } catch (e) {}
  try { ctx.particles?.burst?.('sparkle', ball.pos.clone().setY(ball.pos.y + 0.5), { count: 10 }); } catch (e) {}
}

// ===================================================================================================================== Finish Zone
class GoalZone extends MPart {
  constructor(part, ctx, M) { super(part, ctx, M); this.w = this.n('width', 4, 2, 24); this.d = this.n('depth', 4, 2, 24); this.inside = false; this.ballsIn = new Set(); }
  step(dt) {
    this.wave(dt);
    const who = this.s('who', 'hero'); let entered = false;
    if (who !== 'ball') { const p = this.hero; let inn = false; if (p) { const l = this.local(p.pos); inn = Math.abs(l.x) <= this.w / 2 && Math.abs(l.z) <= this.d / 2 && l.y > -0.6 && l.y < 3.2; } if (inn && !this.inside) entered = true; this.inside = inn; }
    if (who !== 'hero') { const now = new Set(); for (const b of propsNear(this.ctx, this.pos, Math.hypot(this.w, this.d) / 2 + 1)) { if (!isMatchBall(b)) continue; const l = this.local(b.pos); if (Math.abs(l.x) <= this.w / 2 && Math.abs(l.z) <= this.d / 2 && l.y < 2) { now.add(b); if (!this.ballsIn.has(b)) { entered = true; sendHome(this.ctx, b, 1); } } tickHome(this.ctx, b, dt); } this.ballsIn = now; }
    if (!entered || !this.M.running) return;
    this.arrived();
    this.burst('confetti', this.pos.clone().add(_a.set(0, 2, 0)), { count: 40 }); this.sfx('checkpoint', { pitch: 1.2 });
    if (this.M.reachGoal(this)) return;
    const pts = this.n('points', 0, 0, 999); if (pts > 0) this.M.addScore(pts, { source: this, pos: this.pos });
    try { this.ctx.rules?.fire?.('enter', { zone: this.mdName(), entity: this.ctx.player }); } catch (e) {}
  }
  wave() { const f = this.refs.flag; if (f) f.rotation.y = Math.sin(this.t * 3) * 0.25; }
  arrived() {}
}
// the remade one: both flags shoot up when somebody arrives. Where the place is used again and again they sink once it is empty
class FinishZone extends GoalZone {
  constructor(part, ctx, M) { super(part, ctx, M); this.up = false; this.rise = 0; this.held = 0; this.rest = 0; }
  arrived() { if (this.up) return; this.up = true; this.rise = 0; this.rest = 0; }
  wave(dt) {
    if (!this.up) this.held = Math.max(0, this.held - dt / 0.9);
    else if (this.rise < 1) this.rise = Math.min(1, this.rise + dt / RISE_SECONDS);
    else if (this.M.running && !this.inside && !this.ballsIn.size && (this.rest += dt) > 1) { this.up = false; this.rise = 0; this.held = 1; }
    moveFinishZone(this, this.rise, this.held * this.held * (3 - 2 * this.held));
  }
}

// ===================================================================================================================== Score Zone
class ScoreZone extends MPart {
  constructor(part, ctx, M) {
    super(part, ctx, M);
    this.shape = this.s('shape', 'net'); this.team = this.s('team', 'player') === 'rival' ? 'rival' : 'player';
    this.w = this.n('width', this.shape === 'hoop' ? 2.4 : this.shape === 'pad' ? 3 : 6, 1, 20); this.h = this.n('height', 2.6, 0.8, 8);
    this.D = clamp(this.h * 0.6, 1.2, 3); this.r = this.w / 2; this.cy = 0.25 + this.r;
    this.cd = 0; this.prev = new Map(); this.in = new Set(); this.homes = new Set(); this.flash = 0;
  }
  accepts(e) {
    const a = this.s('accepts', 'ball');
    if (a === 'ball') return isMatchBall(e);
    if (a === 'prop') return !!e?.isProp;
    if (a === 'enemy') return this.M.isFoe(e);
    return e === this.ctx.player;
  }
  candidates() {
    const a = this.s('accepts', 'ball'), R = Math.max(this.w, this.h, this.D) + 2;
    if (a === 'hero') { const p = this.hero; return p ? [p] : []; }
    if (a === 'enemy') return foesNear(this.M, this.pos, R);
    return propsNear(this.ctx, this.pos, R).filter((e) => this.accepts(e));
  }
  // is e inside the scoring volume now? hoop: crossing the ring plane inside the ring (either way)
  test(e) {
    const p = e.pos; const l = this.local(p); const ey = e.isProp ? l.y : l.y + 0.9;
    if (this.shape === 'pad') return Math.hypot(l.x, l.z) <= this.r && ey < 1.8 && ey > -0.5;
    if (this.shape === 'hoop') {
      const prev = this.prev.get(e); this.prev.set(e, l.z);
      if (prev == null || Math.sign(prev) === Math.sign(l.z) || Math.abs(prev - l.z) > 3) return false;
      return Math.hypot(l.x, ey - this.cy) < this.r - 0.12;
    }
    return Math.abs(l.x) < this.w / 2 - 0.05 && ey > -0.3 && ey < this.h && l.z > 0.25 && l.z < this.D + 0.2;
  }
  step(dt) {
    if (this.cd > 0) this.cd -= dt;
    this.flash = Math.max(0, this.flash - dt); const d = this.refs.disc; if (d?.material) d.scale.setScalar(1 + this.flash * 0.25);
    for (const b of this.homes) { tickHome(this.ctx, b, dt); if (!(b._mdHome > 0)) this.homes.delete(b); }
    const now = new Set();
    for (const e of this.candidates()) {
      if (!this.test(e)) continue;
      if (this.shape !== 'hoop') { now.add(e); if (this.in.has(e)) continue; }
      if (this.cd > 0 || e._mdHome > 0) continue;
      this.score(e);
    }
    this.in = now;
  }
  score(e) {
    const M = this.M; if (!M.running) return;
    this.cd = this.n('cooldown', 0.8, 0, 10); this.flash = 0.6;
    const pts = Math.round(this.n('points', 1, 1, 100)); const at = e.pos.clone().add(_a.set(0, 1, 0));
    this.burst('confetti', at, { count: 46 }); this.burst('ring', at, { color: teamColor(this.team), size: 2.5 });
    this.sfx(this.team === 'player' ? 'cheer' : 'whistle'); if (this.team === 'player') this.sfx('coin', { pitch: 1.4 });
    try { this.ctx.camera?.shake?.(0.12, 180); } catch (err) {}
    M.stats.goals += this.team === 'player' ? 1 : 0;
    M.addScore(pts, { team: this.team, source: this, pos: at });
    if (this.team === 'player') { try { this.ctx.objectives?.report?.('score', { tag: this.s('name', '') || null, n: 1, points: pts }); } catch (err) {} }
    if (e.isProp && this.b('resetBall', true)) { sendHome(this.ctx, e, 0.8); this.homes.add(e); }
    else if (M.isFoe(e)) { try { this.burst('poof', e.pos.clone(), { count: 16 }); this.ctx.despawn?.(e); } catch (err) {} }
  }
  resetRound() { this.cd = 0; this.in.clear(); this.prev.clear(); }
}

// ===================================================================================================================== Capture Point
class CapturePoint extends MPart {
  constructor(part, ctx, M) {
    super(part, ctx, M); M.captures.add(this);
    this.r = this.n('radius', 3, 1.5, 10); this.ct = this.n('time', 3, 0.5, 30); this.start = this.s('start', 'none');
    this.resetRound();
  }
  resetRound() { this.owner = this.start; this.prog = this.owner === 'player' ? 1 : this.owner === 'rival' ? -1 : 0; this.tick = 0; this._seg = -1; this._own = null; }
  step(dt) {
    const M = this.M, p = this.hero; const live = M.running;
    let hero = false; if (p) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; hero = dx * dx + dz * dz < this.r * this.r && Math.abs(p.pos.y - this.pos.y) < 3; }
    const foes = foesNear(M, this.pos, this.r).length > 0;
    const rate = dt / this.ct;
    if (live) {
      if (hero && !foes) this.prog = Math.min(1, this.prog + rate);
      else if (foes && !hero) this.prog = Math.max(-1, this.prog - rate);
      else if (!hero && !foes && this.owner === 'none') this.prog *= Math.max(0, 1 - dt * 0.4);
      const was = this.owner;
      if (this.prog >= 1) this.owner = 'player'; else if (this.prog <= -1) this.owner = 'rival'; else if ((was === 'player' && this.prog <= 0) || (was === 'rival' && this.prog >= 0)) this.owner = 'none';
      if (was !== this.owner) {
        const nm = this.mdName();
        if (this.owner === 'player') { this.sfx('checkpoint', { pitch: 1.1 }); this.burst('sparkle', this.pos.clone().add(_a.set(0, 2.5, 0)), { count: 30, color: teamColor('player') }); M.hud?.banner(`${nm} captured!`, '', '#ffc61a', 1.1); }
        else if (this.owner === 'rival') { this.sfx('whistle'); M.hud?.banner(`${nm} lost!`, '', '#ff4d5a', 1.1); }
        try { this.ctx.rules?.fire?.('onScore', { entity: this, group: nm, groups: [nm, 'capture'], team: this.owner, points: 0 }); } catch (e) {}
      }
      if (this.owner !== 'none') { this.tick += dt; if (this.tick >= 1) { this.tick -= 1; const pts = this.n('points', 1, 0, 100); if (pts > 0) M.addScore(pts, { team: this.owner, source: this, noCombo: true, quiet: this.owner === 'rival', pos: this.pos.clone().add(_a.set(0, 2.2, 0)) }); } }
      else this.tick = 0;
    }
    // visuals: lit segments in the colour of whoever is winning it, the flag in the owner's colour
    const segs = this.refs.segs || []; const k = Math.round(Math.abs(this.prog) * segs.length); const side = this.prog >= 0 ? 'player' : 'rival';
    if (k !== this._seg || side !== this._side) {
      this._seg = k; this._side = side; const kit = this.ctx.kit; const on = teamColor(side);
      segs.forEach((s, i) => { const lit = i < k; s.material = kit?.mat ? kit.mat(lit ? on : 0xc9d3ee, { emissive: lit ? on : 0x222233, emissiveIntensity: lit ? 0.8 : 0.2 }) : s.material; });
    }
    const f = this.refs.flag; if (f) { f.rotation.y = Math.sin(this.t * 2.4) * 0.2; if (this._own !== this.owner) { this._own = this.owner; const kit = this.ctx.kit; if (kit?.mat) f.material = kit.mat(teamColor(this.owner), { emissive: teamColor(this.owner), emissiveIntensity: this.owner === 'none' ? 0 : 0.35 }); } }
  }
}

// ===================================================================================================================== Bumper Scorer
class BumperScorer extends MPart {
  constructor(part, ctx, M) { super(part, ctx, M); this.cd = 0; this.scd = 0; this.sq = 0; this.sv = 0; this.flash = 0; this.power = this.n('power', 15, 6, 30); }
  step(dt) {
    this.cd -= dt; this.scd -= dt; const p = this.hero;
    if (p && this.cd <= 0 && !p.mounted) {
      const l = this.local(p.pos); const d = Math.hypot(l.x, l.z); const R = 0.95 + (p.radius ?? 0.4) + 0.1;
      if (d < R && l.y > -1.4 && l.y < 1.1) {
        this.cd = 0.3; const dir = dirWorld(this.yaw, d > 0.01 ? l.x / d : 0, 0, d > 0.01 ? l.z / d : 1).normalize();
        const v = dir.multiplyScalar(this.power); v.y = 7;
        try { if (p.launch) p.launch(v, { lockMs: 300 }); else p.vel?.copy?.(v); } catch (e) { console.error(e); }
        this.hit(this.world(l.x * 0.5, 1, l.z * 0.5));
      } else if (d < 0.95 && Math.abs(l.y - 1.17) < 0.3 && (p.vel?.y ?? 0) <= 0.5) { this.cd = 0.3; try { p.bounce?.(15); } catch (e) {} this.sq = -0.3; this.hit(this.pos.clone().add(_a.set(0, 1.4, 0))); }
    }
    for (const b of propsNear(this.ctx, this.pos, 1.6)) { if ((b._mdBumpT || 0) > (this.ctx.time || 0)) continue; const dx = b.pos.x - this.pos.x, dz = b.pos.z - this.pos.z; const d = Math.hypot(dx, dz); if (d > 1.05 + (b.rec?.radius ?? 0.35) || b.pos.y > this.pos.y + 1.4) continue; b._mdBumpT = (this.ctx.time || 0) + 0.25; kickProp(this.ctx, b, _a.set(dx || 0.01, 0, dz), this.power * 0.9, 3, null); this.hit(b.pos.clone()); }
    this.sv += (-260 * this.sq - 12 * this.sv) * dt; this.sq += this.sv * dt; this.flash = Math.max(0, this.flash - dt);
    const body = this.refs.body; if (body) body.scale.set(1 + this.sq * 0.5, 1 - this.sq * 0.6, 1 + this.sq * 0.5);
    const k = Math.floor(this.t * (this.flash > 0 ? 20 : 4)); (this.refs.lamps || []).forEach((lp, i) => { lp.visible = this.flash > 0 ? k % 2 === 0 : (i + k) % 2 === 0; });
  }
  hit(at) {
    this.sq = Math.max(this.sq, 0.35); this.sv = 0; this.flash = 0.45; this.sfx('spring', { pitch: 1.7 }); this.sfx('kick', { volume: 0.6 }); this.burst('star', at, { count: 6 });
    const pts = this.n('points', 10, 0, 500); if (!(pts > 0) || this.scd > 0) return;
    this.scd = this.n('cooldown', 0.4, 0, 5);
    // no farming: a bumper scores only when it is not one of the last two that scored (no hands-free ping-pong between a pair)
    const recent = (this.M._bumps ||= []);
    if (recent.includes(this)) { if ((this.ctx.time || 0) - (this._nagT ?? -9) > 3) { this._nagT = this.ctx.time || 0; this.pop('Try another one!', '#c9d3ee', 2.2); } return; }
    recent.push(this); if (recent.length > 2) recent.shift(); this.M.addScore(pts, { source: this, pos: this.pos.clone().add(_a.set(0, 1.8, 0)) });
  }
}

// ===================================================================================================================== Guard Core
class GuardTarget extends MPart {
  constructor(part, ctx, M) { super(part, ctx, M); M.guards.add(this); this.max = Math.round(this.n('hp', 10, 1, 999)); this.hp = this.max; this.hitT = new Map(); this.regT = 0; this.flash = 0; this.down = false; this.isGuardTarget = true; }
  get hpVar() { return (this.s('name', 'Core').replace(/\s+/g, '') || 'Core') + 'HP'; }
  declare() { this.M.V.set(this.hpVar, this.hp); }
  onSignal(ch,on) {
    const repair=this.n('repair',0,0,999);
    if(!on||!repair||this.spent||this.down||!this.M.running||ch!==this.s('channel','A'))return;
    this.spent=true;this.hp=Math.min(this.max,this.hp+repair);this.declare();
    this.shieldTime=this.n('shield',3,0,20);
    this.sfx('powerup');this.burst('sparkle',this.pos.clone().add(_a.set(0,1.5,0)),{count:25});
    this.M.hud?.banner(this.mdName()+' repaired'+(this.shieldTime?' • Shield '+this.shieldTime+'s':''),'','#64ffcf',1.8);
  }
  resetRound() { this.spent=false;this.shieldTime=0; this.hp = this.max; this.down = false; this.hitT.clear(); this.object3D.visible = true; if (this.refs.gem) this.refs.gem.visible = true; this.declare(); }
  step(dt) {
    const gem = this.refs.gem; this.flash = Math.max(0, this.flash - dt);
    if (gem) { gem.rotation.y += dt * 0.8; gem.position.y = 1.9 + Math.sin(this.t * 1.6) * 0.1; gem.scale.setScalar(1 + this.flash * 0.3); }
    const bar = this.refs.bar; if (bar) { bar.scale.x = Math.max(0.001, this.hp / this.max); }
    if (this.down || !this.M.running) return;
    if(this.shieldTime>0){this.shieldTime=Math.max(0,this.shieldTime-dt);if(gem)gem.scale.multiplyScalar(1.24+.12*Math.sin(this.t*12));return;}
    const now = this.ctx.time || 0;
    for (const e of foesNear(this.M, this.pos, 2.1 + 0.5)) {
      if ((this.hitT.get(e) ?? -9) > now) continue; this.hitT.set(e, now + this.n('chip', 1.5, 0.3, 10));
      this.hp = Math.max(0, this.hp - 1); this.flash = 0.4; this.M.V.set(this.hpVar, this.hp); this.sfx('hurt', { pitch: 1.4 }); this.burst('sparks', this.pos.clone().add(_a.set(0, 2, 0)), { count: 10 });
      if (this.hp === Math.ceil(this.max / 3)) this.M.hud?.banner(`${this.mdName()} is in danger!`, '', '#ff4d5a', 1.2);
      if (this.hp <= 0) { this.down = true; if (gem) gem.visible = false; this.burst('shards', this.pos.clone().add(_a.set(0, 2, 0)), { count: 40, color: colorOf(this.part.props?.color, 0x7fe3ff) }); this.sfx('break'); this.M.guardDown(this); return; }
    }
    const rg = this.n('regen', 0, 0, 50); if (rg > 0 && this.hp < this.max) { this.regT += dt; if (this.regT >= 10 / rg) { this.regT = 0; this.hp++; this.M.V.set(this.hpVar, this.hp); } }
  }
}

// ===================================================================================================================== Wave Spawner
// state: wait (start condition) -> rest (count down) -> spawn (queue, gap, cap) -> clear (its enemies gone) -> rest / done
class Spawner extends MPart {
  constructor(part, ctx, M) {
    super(part, ctx, M); M.spawners.add(this);
    const src = this.s('waves', ''); const preset = WAVE_PRESETS[src.trim()]; this.waves = parseWaves(preset ? wavesHere(preset(), ctx.level) : src, ctx.registry);
    if (!this.waves.length) this.waves = parseWaves(wavesHere('enemy_walker*2 | enemy_walker*3', ctx.level), ctx.registry);
    this.rng = ctx.rng?.fork ? ctx.rng.fork('md_spawner:' + (part.props?.$pid || part.id || this.pos.toArray().join(','))) : null;
    this.isSpawner = true; this.channel = this.s('channel', 'A'); this.resetRound();
  }
  resetRound() {
    for (const e of this.crew || []) { if (e && e.alive !== false) { try { this.ctx.despawn?.(e); } catch (err) {} } }
    this.crew = []; this.state = 'wait'; this.idx = -1; this.cycle = 0; this.timer = 0; this.queue = []; this.gap = 0; this.done = false; this.waveNo = 0; this.cleared = 0;
    const st = this.s('start', 'level'); this.armed = st === 'level' || (st === 'channel' && !!this.ctx.signals?.get?.(this.channel));
  }
  onModeStart() { if (this.state === 'wait' && this.armed) this._nextWave(true); }
  onSignal(ch, on) { if (ch !== this.channel || this.s('start', 'level') !== 'channel') return; if (on && !this.armed) { this.armed = true; if (this.M.running && this.state === 'wait') this._nextWave(true); } }
  rand() { return this.rng ? this.rng() : 0.5; }
  get ramp() { return this.n('ramp', 0.15, 0, 1); }
  _nextWave(first) {
    this.idx++;
    if (this.idx >= this.waves.length) { if (this.b('loop', false)) { this.idx = 0; this.cycle++; } else { this.state = 'done'; this.done = true; return; } }
    this.state = 'rest'; this.timer = first ? 0.6 : this.n('rest', 5, 0, 60);
  }
  _spawnList() {
    const w = this.waves[this.idx]; const g = this.cycle * this.waves.length + this.idx; const k = 1 + this.ramp * g;
    const out = []; for (const s of w.spawns) { const n = Math.max(1, Math.round(s.count * k)); for (let i = 0; i < n; i++) out.push(s.id); }
    return out;
  }
  step(dt) {
    const sw = this.refs.swirl; if (sw) { sw.rotation.z -= dt * (this.state === 'spawn' ? 4 : 1.2); if (sw.material) sw.material.opacity = this.state === 'spawn' ? 0.75 : this.done ? 0.12 : 0.45; }
    const M = this.M; if (!M.running) return;
    this.crew = this.crew.filter((e) => e && e.alive !== false && !e.dead);
    if (this.state === 'wait') {
      if (!this.armed && this.s('start', 'level') === 'near') { const p = this.hero; if (p && p.pos.distanceTo(this.pos) < 14) this.armed = true; }
      if (this.armed) this._nextWave(true); return;
    }
    if (this.state === 'rest') { this.timer -= dt; if (this.timer <= 0) { this.state = 'spawn'; this.queue = this._spawnList(); this.gap = 0; this.ctx.inside?.fire(this, 'timer', this.mouth()); this.waveNo = this.cycle * this.waves.length + this.idx + 1; this._label(); } return; }
    if (this.state === 'spawn') {
      this.gap -= dt;
      const cap = Math.round(this.n('cap', 5, 1, 40));
      if (this.gap <= 0 && this.crew.length < cap && this.queue.length) { this._spawn(this.queue.shift()); const g = this.cycle * this.waves.length + this.idx; this.gap = this.n('interval', 1, 0.2, 10) / (1 + this.ramp * g * 0.5); }
      if (!this.queue.length) this.state = 'clear';
      return;
    }
    if (this.state === 'clear' && !this.crew.length) {
      this.cleared++; const r = this.part.props?.$inside ? 'none' : this.s('reward', 'none'); this.ctx.inside?.fire(this, 'cleared', this.mouth());
      if (r === 'heart' || r === 'coin') { try { const e = this.ctx.spawn(r === 'heart' ? 'heart' : 'big_coin', { pos: [this.pos.x, this.pos.y + 1.2, this.pos.z] }); if (e) this.burst('sparkle', this.pos.clone().add(_a.set(0, 1.5, 0)), { count: 20 }); } catch (e) {} }
      const pips = this.refs.pips || []; pips.forEach((p, i) => { p.visible = true; const kit = this.ctx.kit; if (kit?.mat) p.material = kit.mat(i < (this.cleared % 6) ? 0x52d06a : 0x555a6e, { emissive: i < (this.cleared % 6) ? 0x52d06a : 0x333344, emissiveIntensity: 0.6 }); });
      this._nextWave(false);
    }
  }
  mouth() { return this.pos.clone().add(_a.set(0, 1.6, 0)); }
  _label() { const nm = this.s('name', ''); const n = this.queue.length; this.M.hud?.banner(`Wave ${this.waveNo}`, `${nm ? nm + ': ' : ''}${n} foe${n === 1 ? '' : 's'}`, '#ff6b4a', 1.3); this.sfx('whistle', { pitch: 0.9 }); }
  _spawn(id) {
    const r = this.n('radius', 1.2, 0, 6); const a = this.rand() * Math.PI * 2, d = r * Math.sqrt(this.rand());
    const fwd = toWorld(this, _a.set(Math.cos(a) * d, 0.2, 1.6 + Math.sin(a) * d * 0.5));
    const props = {}; const tr = this.s('track', ''); const now = this.ctx.time || 0;
    if (tr) props.$ai = { mode: 'path', track: tr, aggro: 'native', repeat: 'once', delay: now };
    else if (this.s('advance', 'target') === 'target') {
      // march (a one-way clockwork path, deterministic) to the Guard Core's edge, else the Start; the native AI still chases the hero
      const g = [...this.M.guards].find((x) => !x.down); const sp = this.ctx.world?.spawnPoint?.pos || this.M.world?.spawnPoint?.pos;
      const T = g ? g.pos : sp; if (T) {
        const dx = T.x - fwd.x, dz = T.z - fwd.z, L = Math.hypot(dx, dz) || 1; const stop = g ? 1.6 : 2.5; const side = (this.rand() - 0.5) * 1.6;
        const ex = dx - (dx / L) * stop + (-dz / L) * side, ez = dz - (dz / L) * stop + (dx / L) * side;
        if (L > stop + 1) props.$ai = { mode: 'path', pts: [[0, 0, 0], [+(ex * 0.5).toFixed(2), 0, +(ez * 0.5).toFixed(2)], [+ex.toFixed(2), 0, +ez.toFixed(2)]], repeat: 'once', aggro: 'native', speed: 1.6 + 0.4 * this.rand(), delay: now };
      }
    }
    let e = null; try { e = this.ctx.spawn(id, { pos: [fwd.x, fwd.y, fwd.z], yaw: (this.yaw * 180) / Math.PI, props:inheritBorrow(this.part,props) }); } catch (err) { console.error('[md_spawner] spawn', id, err); }
    if (!e) return; e.alwaysActive = true; e._mdSpawner = this; this.crew.push(e);
    this.burst('poof', fwd.clone().setY(fwd.y + 0.8), { count: 16 }); this.sfx('pop', { pitch: 0.8 });
  }
}

// ===================================================================================================================== economy
class Producer extends MPart {
  constructor(part, ctx, M) {
    super(part, ctx, M); M.producers.add(this); this.isProducer = true;
    this.product = this.s('product', 'Berries').trim() || 'Berries'; this.lv = { speed: 0, cap: 0, value: 0, helper: 0 };
    this.stock = 0; this.timer = 0; this._shown = -1; this.picked = 0;
  }
  get rate() { return this.n('rate', 3, 0.3, 120) * Math.pow(0.75, this.lv.speed); }
  get cap() { return Math.round(this.n('cap', 6, 1, 12)) + 3 * this.lv.cap; }
  get value() { return this.n('value', 4, 0, 9999) * (1 + 0.5 * this.lv.value); }
  resetRound() { this.stock = 0; this.timer = 0; this.lv = { speed: 0, cap: 0, value: 0, helper: 0 }; }
  step(dt) {
    const M = this.M;
    if (M.running && this.stock < this.cap) { this.timer += dt; if (this.timer >= this.rate) { this.timer -= this.rate; this.stock++; if (this.lv.helper) this.take(true); } }
    else if (this.stock >= this.cap) this.timer = 0;
    // pick up: walk through the ring
    const p = this.hero;
    if (p && this.stock > 0 && M.running) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; if (dx * dx + dz * dz < 1.9 * 1.9 + 0.6 && Math.abs(p.pos.y - this.pos.y) < 2.5) this.take(false); }
    const items = this.refs.items || []; const shown = Math.min(items.length, this.stock);
    if (shown !== this._shown) { this._shown = shown; items.forEach((it, i) => { it.visible = i < shown; }); }
    items.forEach((it, i) => { if (i < shown) it.position.y = (it.userData.y0 ??= it.position.y) + Math.sin(this.t * 3 + i) * 0.03; });
    const f = this.refs.fill; if (f) f.scale.x = Math.max(0.001, this.stock >= this.cap ? 1 : this.timer / this.rate);
  }
  take(helper) {
    const n = this.stock; if (!n) return; this.stock = 0; this.picked += n;
    this.M.V.add(this.product, n);
    if (!helper) { this.sfx('coin', { pitch: 1.2 + Math.min(0.5, n * 0.05) }); this.burst('sparkle', this.pos.clone().add(_a.set(0, 1.4, 1.3)), { count: 8 + n * 2, color: productColor(this.product, this.part.props?.color) }); }
    this.pop(`+${n} ${this.product}`, '#' + productColor(this.product, this.part.props?.color).toString(16).padStart(6, '0'), helper ? 2.6 : 2.2);
  }
  upgrade(stat) { this.lv[stat] = (this.lv[stat] || 0) + 1; this.burst('sparkle', this.pos.clone().add(_a.set(0, 2, 0)), { count: 30, color: 0xffd23f }); }
}
class Seller extends MPart {
  constructor(part, ctx, M) { super(part, ctx, M); this.isSeller = true; this.cool = 0; this.wasIn = false; }
  get currency() { return this.s('currency', '') || this.M.cfg.currency; }
  step(dt) {
    this.cool -= dt; const p = this.hero; if (!p || !this.M.running) { this.wasIn = false; return; }
    const pad = toWorld(this, _a.set(0, 0, 1.9)); const dx = p.pos.x - pad.x, dz = p.pos.z - pad.z; const inn = dx * dx + dz * dz < 1.7 * 1.7 && Math.abs(p.pos.y - pad.y) < 2;
    if (inn && (!this.wasIn || this.cool <= 0)) { this.cool = 0.6; this.sell(); }
    this.wasIn = inn;
  }
  sell() {
    const M = this.M, want = this.s('product', 'any').trim().toLowerCase(); const price = this.n('price', 1, 0.1, 10);
    const byProduct = new Map(); for (const pr of M.producers) { const pi = M.prodInfo ? M.prodInfo(pr) : { name: pr.product, value: pr.value }; if (!pi) continue; const k = pi.name; const cur = byProduct.get(k); if (cur == null || pi.value > cur) byProduct.set(k, pi.value); }
    let gold = 0, units = 0;
    for (const [name, val] of byProduct) {
      if (want && want !== 'any' && name.toLowerCase() !== want) continue;
      const n = Math.floor(M.V.get(name)); if (n <= 0) continue;
      M.V.set(name, 0); units += n; gold += Math.round(n * val * price);
    }
    if (!units) return;
    const cur = this.currency; M.stats.earned += gold;
    if (cur === M.cfg.scoreVar) M.addScore(gold, { source: this, noCombo: true, pos: this.pos.clone().add(_a.set(0, 2.6, 0)) });
    else { M.V.add(cur, gold); this.pop(`+${gold} ${cur}`, '#ffd23f'); }
    this.sfx('coin', { pitch: 0.9 }); this.sfx('cheer', { volume: 0.4 }); this.burst('sparkle', this.pos.clone().add(_a.set(0, 1.6, 0.6)), { count: 24, color: 0xffd23f });
  }
}
const STAT_WORD = { speed: 'Faster', cap: 'Bigger', value: 'Worth more', helper: 'Helper' };
class UpgradeStation extends MPart {
  constructor(part, ctx, M) {
    super(part, ctx, M); this.isStation = true; this.talkRange = 2.6; this.bubbleY = 3.4; this.bubble = null; this.level = 0;
    this.hub = npcHub(ctx); this.hub.add(this); this._pips = -1;
  }
  get currency() { return this.s('currency', '') || this.M.cfg.currency; }
  get stat() { return this.s('stat', 'speed'); }
  get maxLv() { return Math.round(this.n('max', 3, 1, 5)); }
  get cost() { return Math.round(this.n('cost', 50, 0, 99999) * Math.pow(this.n('growth', 1.6, 1, 5), this.level)); }
  targets() {
    const want = this.s('target', '').trim().toLowerCase(); const list = [...this.M.producers];
    const nm = (p) => String(p.mdName?.() || p.part?.props?.name || p.def?.label || '').toLowerCase(), pn = (p) => String((this.M.prodInfo?.(p) || {}).name || '').toLowerCase();
    if (want) { const hit = list.filter((p) => nm(p) === want || pn(p) === want); if (hit.length) return hit; }
    let best = null, bd = Infinity; for (const p of list) { const d = p.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = p; } } return best ? [best] : [];
  }
  resetRound() { this.level = 0; }
  canInteract() { return !anyOpen() && this.M.running; }
  step(dt) {
    const hub = npcHub(this.ctx); if (hub !== this.hub) { this.hub = hub; hub.add(this); } hub.tick(dt);
    const maxed = this.level >= this.maxLv; const word = STAT_WORD[this.stat] || 'Upgrade'; const nm = this.s('name', '') || word;
    this.prompt = maxed ? '' : 'Upgrade'; const near = hub.near === this && !hub.panel, said = near ? this.level : -1; // the price is told once on walking up, and again after each level
    if (said !== this._said) { this._said = said; if (near) this.M.hud?.toast?.(maxed ? `${nm}: max level` : `${nm}, level ${this.level + 1} of ${this.maxLv}: ${this.cost} ${this.currency}`); }
    if (this._pips !== this.level) { this._pips = this.level; const kit = this.ctx.kit; const col = this.refs.col ?? 0x4d8dff; (this.refs.pips || []).forEach((p, i) => { p.visible = i < this.maxLv; if (kit?.mat) p.material = kit.mat(i < this.level ? col : 0x555a6e, { emissive: i < this.level ? col : 0x222233, emissiveIntensity: 0.7 }); }); }
  }
  interact() {
    if (!this.canInteract()) return; const M = this.M;
    if (this.level >= this.maxLv) { M.hud?.toast?.('Already at max level'); return; }
    const cost = this.cost, have = M.V.get(this.currency);
    if (have < cost) { M.hud?.toast?.(`Need ${cost - have} more ${this.currency}`); this.sfx('empty'); return; }
    const tg = this.targets(); if (!tg.length) { M.hud?.toast?.('Nothing to upgrade: give it a Producer name'); return; }
    if (this.currency === M.cfg.scoreVar) M.V.add(M.cfg.scoreVar, -cost); else M.V.add(this.currency, -cost);
    M.stats.spent += cost; this.level++; for (const p of tg) p.upgrade?.(this.stat);
    this.sfx('powerup'); this.burst('sparkle', this.pos.clone().add(_a.set(0, 2.6, 0)), { count: 26, color: 0xffd23f });
    this.pop(`${STAT_WORD[this.stat]}! Lv ${this.level}`, '#9bff9b', 3.2);
    try { this.ctx.rules?.fire?.('onScore', { entity: this, group: this.mdName(), groups: [this.mdName(), 'upgrade'], team: 'player', points: -cost }); } catch (e) {}
  }
  dispose() { try { this.hub?.remove?.(this); } catch (e) {} super.dispose(); }
}

// ===================================================================================================================== HUD widgets
// invisible in play: the kit HUD (src/ui/mode/hud.js) draws one DOM widget per entity; appear / vanish rules hide it (entity.inactive)
class HudWidget extends Entity {
  constructor(part, ctx, M) { super(part, ctx, { object3D: new THREE.Group(), colliders: [] }); this.M = M; M.hudParts.add(this); M.add(this); this.isHudWidget = true; this.alwaysActive = true; }
  spec() { const P = { ...(this.part.props || {}) }; for (const [k, sp] of Object.entries(this.def?.props || {})) if (P[k] == null && sp?.default != null) P[k] = sp.default; return P; }
  update() {}
  dispose() { this.M.remove(this); }
}

const MAKE = { md_goal_zone: GoalZone, md_finish_zone: FinishZone, md_score_zone: ScoreZone, md_capture_point: CapturePoint, md_bumper_scorer: BumperScorer, md_guard_target: GuardTarget,
  md_spawner: Spawner, md_producer: Producer, md_seller: Seller, md_upgrade_station: UpgradeStation };
export function createModePart(part, ctx, M) {
  const def = ctx.registry?.getDef?.(part.type); if (def?.props) OWN.set(part, def.props);
  const base = def?.modeBase || part.type;
  if (isHudType(base)) return new HudWidget(part, ctx, M);
  const C = MAKE[base]; if (!C) return undefined;
  return new C(part, ctx, M);
}
