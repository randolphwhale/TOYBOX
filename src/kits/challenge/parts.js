// W3-09 Challenge kit: runtime for every `ch_` part of src/parts/kit_challenge.js (the part file builds meshes, colliders and
// props; create() hands the part here through ctx.kits.challenge.create). Climbing pieces (src/parts/climb.js) and the cw_
// clockwork enemies are self-contained and do not come here.
// Rules of the house:
//   - every pattern is a pure function of the part clock (Clock: ctx.time + phase) or the level Beat Clock, so a run replays
//     exactly; rule verbs motionStart / motionStop / motionReverse / setSpeed drive the clock AND are forwarded to the part's
//     $motion mover (the rules engine stops offering a verb to the mover once the part handled it);
//   - the part anchor is this.pos / this.yaw (moved by $motion through additive deltas): patterns move child meshes and
//     collider desc.offset only, so a whole contraption rides a motion path and still carries its riders;
//   - hit tests are fair capsules against the hero (heroDist / heroSegDist), hurts go through mech_util.hurtPlayer.
import * as THREE from 'three';
import { Mech, hurtPlayer, getPlayer, toLocal, toWorld } from '../../parts/mech_util.js';
import { crushPlayer, crushEnemiesIn } from '../../systems/hazards.js';
import { Clock, levelBpm, bounceVy } from '../../systems/behaviors.js';
import { num, bool, str, heroSegDist, heroDist, arcY, jumpCount } from '../../parts/kit_challenge.js';
import { routePath } from '../../parts/enemies_more.js';
import { clamp } from '../../core/math.js';
import {beatNumber,laneSolid,beatsLeft,patternAt,cleanPattern,warningSteps,hazardBeat,spikeDimension} from '../../audio/beatPattern.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const pp = (u, L) => { const m = mod(u, 2 * L); return m <= L ? m : 2 * L - m; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _l = new THREE.Vector3(), _n = new THREE.Vector3();
// hero capsule (axis samples) to a flat disc (centre c, unit normal n, radius R): surface distance (negative inside)
function heroDiscDist(ctx, c, n, R) {
  const p = ctx.player; if (!p?.pos || p.dead) return Infinity; const h = p.height ?? 1.6, r = p.radius ?? 0.4; let best = Infinity;
  for (let k = 0; k <= 6; k++) {
    const y = p.pos.y + r * 0.5 + ((h - r) * k) / 6, dx = p.pos.x - c.x, dy = y - c.y, dz = p.pos.z - c.z, dn = dx * n.x + dy * n.y + dz * n.z;
    const rad = Math.hypot(dx - dn * n.x, dy - dn * n.y, dz - dn * n.z), d = rad <= R ? Math.abs(dn) : Math.hypot(rad - R, dn);
    if (d < best) best = d;
  }
  return best - r;
}
const MOTION = ['motionStart', 'motionStop', 'motionReverse', 'setSpeed'];
// line route with pauses: distance along [0, L] at time T (ping-pong, pause at both ends)
function lineAt(T, L, v, pause) { const m = L / Math.max(0.01, v), C = 2 * (m + pause), c = mod(T, C); if (c < m) return c * v; if (c < m + pause) return L; if (c < 2 * m + pause) return L - (c - m - pause) * v; return 0; }
const lineCycle = (L, v, pause) => 2 * (L / Math.max(0.01, v) + pause);
const ownMat = (m) => { if (m?.material && !m.material._chOwn) { m.material = m.material.clone(); m.material._chOwn = true; } return m?.material; };
function setGlow(mesh, c, i) { const m = ownMat(mesh); if (!m) return; if (m.emissive) { m.emissive.setHex(c); m.emissiveIntensity = i; } }

// ===================================================================================================================== base
export class ChPart extends Mech {
  constructor(part, ctx, K) {
    super(part, ctx); this.K = K; this.pp = part.props || {}; this.clock = new Clock(ctx, 0, 0); this._P = null; this.defPeriod = 2;
    this._pl = new THREE.Vector3(); this._prevZ = null; this._hitCd = 0;
  }
  n(k, d, a = -1e9, b = 1e9) { return clamp(num(this.part, k, d), a, b); }
  s(k, d, al) { return str(this.part, k, d, al); }
  b(k, d) { return bool(this.part, k, d); }
  periodS(def = this.defPeriod) { return this.pp.sync === 'beat' ? Math.max(0.25, num(this.part, 'beats', 4)) * 60 / levelBpm(this.ctx) : Math.max(0.05, num(this.part, 'period', def)); }
  cycleLen() { return this.periodS(); }
  T() { if (this._P == null) { this._P = Math.max(1e-3, this.cycleLen()); this.clock.T0 = this.n('phase', 0) * this._P; } return this.clock.now(); }
  get P() { if (this._P == null) this.T(); return this._P; }
  u() { return mod(this.T(), this.P) / this.P; }
  beats(off = 0) { return this.K.beats() + off; }
  onRuleAction(verb, args) {
    if (!MOTION.includes(verb)) return this.onVerb ? this.onVerb(verb, args) === true : false;
    const c = this.clock; if (verb === 'motionStop') c.stop(); else if (verb === 'motionStart') c.start(); else if (verb === 'motionReverse') c.reverse(); else c.setSpeed(args?.value);
    this.onClockVerb?.(verb, args);
    const m = this.mover || this.ctx.motion?.get?.(this);
    if (m) { try { if (verb === 'motionStop') m.stop?.(); else if (verb === 'motionStart') m.start?.(); else if (verb === 'motionReverse') { m.reverse?.(); if (m.playing === false) m.start?.(); } else m.setSpeed?.(+args?.value || 1); } catch (e) { /* ignore */ } }
    return true;
  }
  hurt(at, kb = 1) { if (this._hitCd > 0) return false; const ok = hurtPlayer(this.ctx, at || this.pos, { knockback: kb }); if (ok) this._hitCd = 0.5; return ok; }
  w(lx, ly, lz, out = new THREE.Vector3()) { return toWorld(this, out.set(lx, ly, lz), out); }
  local() { const p = getPlayer(this.ctx); return p ? toLocal(this, p.pos, this._pl) : null; }
  // the hero crossed this part's local z = 0 plane (forward only unless anyDir) inside |x| < hw, 0 < y < h
  crossed(hw, h, anyDir = false, cx = 0, cy = 0) {
    const l = this.local(); if (!l) { this._prevZ = null; return false; }
    const z = l.z, was = this._prevZ; this._prevZ = z; if (was == null) return false;
    const inside = Math.abs(l.x - cx) < hw && l.y > cy - 0.8 && l.y < cy + h;
    if (!inside) return false;
    return (was < 0 && z >= 0) || (anyDir && was > 0 && z <= 0);
  }
  onTop(hx, hz, top, x = 0, z = 0) { // standing on our collider (contact) or geometrically on the box
    const p = getPlayer(this.ctx); if (!p) return false; if (this.standing()) return true;
    const l = this.local(); if (!l) return false;
    return p.grounded !== false && (p.vel?.y ?? 0) <= 0.5 && Math.abs(l.x - x) <= hx + 0.2 && Math.abs(l.z - z) <= hz + 0.2 && Math.abs(l.y - top) <= 0.25;
  }
  update(dt, ctx) { if (this._hitCd > 0) this._hitCd -= dt; super.update(dt, ctx); }
  setCol(i, on) { const h = this.handle(i); if (h && h.enabled !== on) h.enabled = on; }
  moveCol(i, x, y, z) { const d = this.colliderDescs?.[i]; if (!d) return; if (!d.offset) d.offset = [0, 0, 0]; if (x != null) d.offset[0] = x; if (y != null) d.offset[1] = y; if (z != null) d.offset[2] = z; }
  showGroup(name, on) { if (!name) return; const G = this.ctx.rules?.groups; const list = G?.get?.(name) || []; for (const e of list) { try { (e.setActive || ((o) => this.ctx.world?.setEntityActive?.(e, o)))?.call?.(e, on, { fx: true }); } catch (err) { /* ignore */ } } }
  pulse(ch) { if (!ch) return; try { this.ctx.signals?.pulse?.(ch); } catch (e) { /* ignore */ } }
  fire(trigger, payload = {}) { try { this.ctx.rules?.fire?.(trigger, { entity: this, ...payload }); } catch (e) { /* ignore */ } try { this.ctx.events?.emit?.('challenge:' + trigger, { entity: this, ...payload }); } catch (e) { /* ignore */ } }
  reward(kind, at) {
    const type = { star: 'big_coin', heart: 'heart', coin: 'coin' }[kind]; if (!type) return null;
    try { return this.ctx.spawn?.(type, { pos: [at.x, at.y, at.z], props: { pop: true, popHeight: 1.5 } }) || null; } catch (e) { return null; }
  }
}
// simple solid/ghost look toggle for refs.solids[i] / refs.ghosts[i]
function look(refs, i, solid, flick = false) { const s = refs.solids?.[i], g = refs.ghosts?.[i]; if (s) s.visible = solid && !flick; if (g) g.visible = !solid || flick; }

// ===================================================================================================================== 1 course
class CourseStart extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.C = K.course(this.s('course', '')); this.C.setStart(this); this.hw = this.n('width', 6, 2, 24) / 2; for (const l of this.refs.lamps || []) ownMat(l); }
  step() {
    if (this.crossed(this.hw, 4.4, false)) this.C.crossStart(this);
    const L = this.refs.lamps || [], st = this.C.lampState(); // 0..3 red lamps lit, 4 = all green, -1 off
    L.forEach((l, i) => { const on = st === 4 || (st > 0 && i < st); setGlow(l, st === 4 ? 0x52ff7a : on ? 0xff3344 : 0x000000, on ? 2 : 0); });
  }
}
class CourseGoal extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.C = K.course(this.s('course', '')); this.C.addGoal(this); this.hw = this.n('width', 6, 2, 24) / 2; }
  step() { if (this.crossed(this.hw, 4.8, true)) this.C.finish(this); }
}
class GoalFlag extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.C = K.course(this.s('course', '')); this.C.addGoal(this); this.H = this.n('height', 8, 3, 32); this.slide = 0; this.grabbed = false; }
  step(dt) {
    const l = this.local(); const f = this.refs.flag;
    if (l && !this.grabbed && Math.hypot(l.x, l.z) < 0.75 && l.y > -0.2 && l.y < this.H + 0.7) {
      const k = clamp((l.y + 1.2 - 0.6) / this.H, 0, 1), bonus = Math.round(this.n('bonus', 1000, 0, 10000) * k * k / 50) * 50;
      if (this.C.finish(this, { bonus })) { this.grabbed = true; this.slide = 0; this.sfx('coin', { pitch: 0.6 + k }); this.burst('confetti', this.w(0, l.y + 1.2, 0), { count: 30 }); }
    }
    if (this.grabbed && f) { this.slide = Math.min(1, this.slide + dt * 0.8); f.position.y = this.H + 0.4 - this.slide * (this.H - 0.8); }
  }
}
class SplitGate extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.C = K.course(this.s('course', '')); this.C.addSplit(this); this.hw = this.n('width', 6, 2, 24) / 2; this.passed = false; ownMat(this.refs.lamp); }
  step() {
    if (!this.passed && this.C.state === 'running' && this.crossed(this.hw, 4.2, true)) {
      this.passed = true; const r = this.C.split(this); const lines = [{ t: fmtT(r.t), size: 0.6, color: '#ffffff' }];
      if (r.delta != null) lines[0] = { t: (r.delta <= 0 ? '-' : '+') + fmtT(Math.abs(r.delta)), size: 0.6, color: r.delta <= 0 ? '#7dff9a' : '#ff7a7a' };
      this.refs.sign?.draw(lines); this.refs.sign2?.draw(lines); setGlow(this.refs.lamp, r.delta != null && r.delta > 0 ? 0xff5555 : 0x55ff88, 2);
      if (this.b('checkpoint', true)) { try { this.ctx.game?.setCheckpoint?.(this.w(0, 0.1, 1.2), this.yaw); } catch (e) { /* ignore */ } }
      this.pulse(this.s('channel', '')); this.sfx('checkpoint');
    }
    if (this.C.state === 'idle' && this.passed) this.clearDisplay();
  }
  clearDisplay() { this.passed = false; this.refs.sign?.draw([{ t: 'SPLIT', size: 0.68, color: '#9fd0ff' }]); this.refs.sign2?.draw([{ t: 'SPLIT', size: 0.68, color: '#9fd0ff' }]); setGlow(this.refs.lamp, 0, 0);
  }
}
export const fmtT = (t) => { if (!Number.isFinite(t)) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
class RecordBoard extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.C = K.course(this.s('course', '')); this.next = 0; }
  step() { if (this.t < this.next) return; this.next = this.t + 0.5; const L = this.C.boardLines(); this.refs.sign?.draw(L); }
}
class BeatConductor extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.lastN = null; ownMat(this.refs.lamp); const bpm = this.n('bpm', 0, 0, 240); if (bpm > 0) K.setBpm(bpm); this.bar = +this.s('perBar', '4', ['4', '3', '2']) || 4; }
  step() {
    const b = this.K.beats(), n = Math.floor(b + 1e-9); const arm = this.refs.arm; if (arm) arm.rotation.z = 0.45 * Math.cos(Math.PI * b);
    const f = b - n; setGlow(this.refs.lamp, mod(n, this.bar) === 0 ? 0xffd23f : 0x7fd3ff, Math.max(0, 1.6 * (1 - f * 3)));
    if (this.lastN !== null && n !== this.lastN) {
      const down = mod(n, this.bar) === 0;
      if (this.b('click', true)) this.sfx('blip', { pitch: down ? 1.6 : 1.1, volume: down ? 0.22 : 0.14 });
      if (down) this.pulse(this.s('channel', ''));
      this.fire('beat', { n, beat: mod(n, this.bar), down });
    }
    this.lastN = n;
  }
}
class CourseSign extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.C = K.course(this.s('course', '')); this.done = !!this.s('text', ''); }
  step() { if (this.done || this.t < 0.05) return; this.done = true; const lines = this.C.rulesLines(); this.refs.sign?.draw(lines.map((t, i) => ({ t, size: i ? 0.13 : 0.18, color: i ? '#f3e7cf' : '#ffd84a', bold: !i })), { bg: '#3a2a1a' }); }
}
class GhostLamp extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.C = K.course(this.s('course', '')); this.inside = false; ownMat(this.refs.glass); }
  step() {
    const l = this.local(); const inside = !!l && Math.hypot(l.x, l.z) < 0.95 && l.y > -0.5 && l.y < 2.4;
    if (inside && !this.inside) { const m = this.C.cycleGhost(); this.sfx('blip', { pitch: 1.4 }); try { this.ctx.game?.toast?.('Ghost: ' + ({ best: 'your best run', staff: 'staff run', medal: 'medal pacer', off: 'off' }[m] || m)); } catch (e) { /* ignore */ } }
    this.inside = inside; const m = this.C.ghostMode; setGlow(this.refs.glass, m === 'staff' ? 0x76ffe8 : m === 'best' ? 0x3fb8ff : m === 'medal' ? 0xffc61a : 0x222222, m === 'off' ? 0.1 : 0.9 + Math.sin(this.t * 3) * 0.3);
  }
}
// ---- timer bell + coins
class TimerBell extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.set = K.group('bell:' + this.s('set', 'bell')); this.set.bell = this; this.state = 'idle'; this.left = 0; this.ch = K.addChallenge(this); this.swing = 0; }
  ring() {
    if (this.state === 'running' || this.state === 'cleared') return; const coins = this.set.coins || []; if (!coins.length) return;
    this.state = 'running'; this.left = this.n('seconds', 10, 2, 120); for (const c of coins) c.wake(); this.swing = 1; this.sfx('bell', { pitch: 1 }); this.sfx('coin', { pitch: 0.7 }); this.fire('bellRung');
    this.K.ui?.challenge({ id: this, label: 'Bell coins', left: this.left, total: this.left, got: 0, of: coins.length });
  }
  onHit() { this.ring(); return true; }
  step(dt) {
    const bw = this.w(0, 1.9, 0, _a); if (this.state === 'idle' && heroDist(this.ctx, bw.x, bw.y, bw.z) < 0.7) this.ring();
    if (this.refs.bell) { this.swing = Math.max(0, this.swing - dt * 0.6); this.refs.bell.rotation.x = Math.sin(this.t * 9) * 0.5 * this.swing; }
    if (this.state !== 'running') return;
    const coins = this.set.coins, got = coins.filter((c) => c.got).length; this.left -= dt;
    this.K.ui?.challenge({ id: this, label: 'Bell coins', left: this.left, total: this.n('seconds', 10, 2, 120), got, of: coins.length });
    if (got >= coins.length) {
      this.state = 'cleared'; this.ch.cleared = true; this.sfx('win'); this.K.addScore(this.n('points', 500, 0, 10000)); this.reward(this.s('reward', 'star'), this.w(0, 1.2, 1.2));
      this.showGroup(this.s('group', ''), true); this.pulse(this.s('channel', '')); this.fire('bellClear'); this.K.ui?.challenge({ id: this, done: true, ok: true });
    } else if (this.left <= 0) {
      this.state = 'idle'; for (const c of coins) c.sleep(); this.sfx('error'); this.fire('bellFail'); this.K.ui?.challenge({ id: this, done: true, ok: false });
    }
  }
  onVerb(verb) { if (verb === 'start') { this.ring(); return true; } if (verb === 'reset') { this.state = 'idle'; for (const c of this.set.coins || []) c.sleep(); return true; } return false; }
}
function ghostRing(r = 0.42, c = 0xff6fae) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 6, 24), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, depthWrite: false })); m.position.y = 0.8; m.castShadow = false; return m; }
class TimerCoin extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.set = K.group('bell:' + this.s('set', 'bell')); (this.set.coins ||= []).push(this); this.awake = false; this.got = false; this.ring = ghostRing(); this.object3D.add(this.ring); this.sleep(); }
  wake() { this.awake = true; this.got = false; if (this.refs.spin) this.refs.spin.visible = true; this.ring.visible = false; this.burst('sparkle', this.w(0, 0.8, 0), { count: 6, color: 0xff6fae }); }
  sleep() { this.awake = false; this.got = false; if (this.refs.spin) this.refs.spin.visible = false; this.ring.visible = true; }
  step(dt) {
    const s = this.refs.spin; if (s) s.rotation.y += dt * 4; this.ring.rotation.y += dt * 1.5;
    if (!this.awake || this.got) return; const c = this.w(0, 0.8, 0, _a);
    if (heroDist(this.ctx, c.x, c.y, c.z) < 0.45) { this.got = true; if (s) s.visible = false; this.sfx('coin', { pitch: 1.3 }); this.burst('sparkle', c, { count: 10, color: 0xff6fae }); this.K.addScore(50); }
  }
}
// ---- gem ring: jump through, collect the burst before time runs out
const GEM_COLS = [0x52d06a, 0x4d8dff, 0xff6fae, 0xffcf3a];
function gemPts(pattern, n, R) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) : 0, a = (i / n) * TAU;
    if (pattern === 'line') out.push([0, 0.9, 2 + u * R]);
    else if (pattern === 'arc') out.push([Math.sin((u - 0.5) * Math.PI) * R, 0.9 + Math.cos((u - 0.5) * Math.PI) * 1.5, 2 + Math.cos((u - 0.5) * Math.PI) * R * 0.6]);
    else if (pattern === 'tower') out.push([0, 0.9 + u * R * 1.2, 2.2]);
    else if (pattern === 'zigzag') out.push([(i % 2 ? 1 : -1) * 1.4, 0.9, 2 + u * R]);
    else out.push([Math.sin(a) * R, 0.9, Math.cos(a) * R + 0.01]);
  }
  return out;
}
class GemRing extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.R = 1.6; this.state = 'idle'; this.gems = []; this.ch = K.addChallenge(this); }
  spawnGems() {
    const n = Math.round(this.n('count', 8, 2, 24)), pts = gemPts(this.s('pattern', 'circle'), n, this.n('spread', 4, 1, 24)), kit = this.ctx.kit;
    for (const m of this.gems) m.parent?.remove(m); this.gems = [];
    pts.forEach((p, i) => { const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0).scale(0.8, 1.15, 0.8), kit?.mat ? kit.mat(GEM_COLS[i % 4], { emissive: GEM_COLS[i % 4], emissiveIntensity: 0.4, flat: true }) : new THREE.MeshBasicMaterial({ color: GEM_COLS[i % 4] })); g.position.set(p[0], p[1], p[2]); g.userData.got = false; this.object3D.add(g); this.gems.push(g); });
  }
  start() { if (this.state === 'running' || this.state === 'cleared') return; this.state = 'running'; this.left = this.n('seconds', 8, 2, 60); this.spawnGems(); this.sfx('coin', { pitch: 0.6 }); this.burst('sparkle', this.w(0, this.R + 0.6, 0), { count: 20, color: 0x52d06a }); this.fire('ringStart'); }
  step(dt) {
    const ring = this.refs.ring; if (ring) ring.rotation.z += dt * (this.state === 'running' ? 3 : 0.6);
    if (this.state === 'idle' && this.crossed(this.R, this.R * 2 + 0.6, true, 0, 0)) { const l = this.local(); if (l && Math.hypot(l.x, l.y + 0.8 - (this.R + 0.6)) < this.R + 0.3) this.start(); }
    if (this.state !== 'running') return;
    this.left -= dt; let got = 0;
    for (const g of this.gems) { g.rotation.y += dt * 3; if (g.userData.got) { got++; continue; } this.w(g.position.x, g.position.y, g.position.z, _a); if (heroDist(this.ctx, _a.x, _a.y, _a.z) < 0.5) { g.userData.got = true; g.visible = false; got++; this.sfx('coin', { pitch: 1.2 + got * 0.05 }); this.burst('sparkle', _a, { count: 6 }); this.K.addScore(20); } }
    this.K.ui?.challenge({ id: this, label: 'Ring gems', left: this.left, total: this.n('seconds', 8, 2, 60), got, of: this.gems.length });
    if (got >= this.gems.length) { this.state = 'cleared'; this.ch.cleared = true; this.sfx('win'); this.K.addScore(this.n('points', 500, 0, 10000)); this.reward(this.s('reward', 'star'), this.w(0, this.R + 0.6, 0)); this.showGroup(this.s('group', ''), true); this.pulse(this.s('channel', '')); this.fire('ringClear'); this.K.ui?.challenge({ id: this, done: true, ok: true }); }
    else if (this.left <= 0) { this.state = 'idle'; for (const g of this.gems) g.parent?.remove(g); this.gems = []; this.sfx('error'); this.fire('ringFail'); this.K.ui?.challenge({ id: this, done: true, ok: false }); }
  }
  onVerb(verb) { if (verb === 'start') { this.start(); return true; } if (verb === 'reset') { this.state = 'idle'; for (const g of this.gems) g.parent?.remove(g); this.gems = []; return true; } return false; }
  dispose() { for (const g of this.gems) g.parent?.remove(g); this.gems = []; super.dispose?.(); }
}
class CourseGem extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.got = false; }
  step(dt) {
    const s = this.refs.spin; if (s) { s.rotation.y += dt * 2.5; s.position.y = 0.9 + Math.sin(this.t * 2.4) * 0.08; }
    if (this.got) return; const c = this.w(0, 0.9, 0, _a);
    if (heroDist(this.ctx, c.x, c.y, c.z) < 0.4) {
      this.got = true; this.sfx('coin', { pitch: 1.5 }); this.burst('sparkle', c, { count: 12 }); this.K.addScore(this.n('value', 100, 0, 5000)); this.K.gemGot?.(this);
      try { this.ctx.rules?.groups?.markCollected?.(this); } catch (e) { /* ignore */ } try { this.ctx.despawn?.(this); } catch (e) { this.object3D.visible = false; }
    }
  }
}
class Hoop extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.R = this.n('radius', 1.3, 0.6, 6); this.order = Math.round(this.n('order', 1, 1, 99)); this.chain = K.group('hoop:' + this.s('set', 'hoops')); (this.chain.hoops ||= []).push(this); if (!this.chain.ch) this.chain.ch = K.addChallenge(this); this.chain.next ??= 0; }
  sorted() { return (this.chain.sorted ||= this.chain.hoops.slice().sort((a, b) => a.order - b.order)); }
  step(dt) {
    const S = this.sorted(), C = this.chain, me = S.indexOf(this), last = me === S.length - 1;
    if (C.next > 0 && C.lastT != null && this.ctx.time - C.lastT > S[C.next - 1].n('gap', 6, 1, 60) && !C.done) { C.next = 0; C.lastT = null; if (me === 0) { this.sfx('error'); this.K.ui?.challenge({ id: C, done: true, ok: false }); } }
    const isNext = !C.done && me === C.next, ring = this.refs.ring;
    if (ring) { const k = isNext ? 1 + Math.sin(this.t * 6) * 0.06 : 1; ring.scale.setScalar(k); ring.rotation.z += dt * (isNext ? 2 : 0.3); }
    this.refs.digit?.set?.(String(this.order), isNext ? '#ffe14d' : me < C.next || C.done ? '#7dff9a' : '#ffffff');
    if (this.crossed(this.R + 0.2, 2 * this.R + 1.2, true)) {
      const l = this.local(); if (!l || Math.hypot(l.x, l.y + 0.8 - (this.R + 0.6)) > this.R + 0.3) return;
      if (isNext) {
        C.next++; C.lastT = this.ctx.time; this.sfx('coin', { pitch: 0.8 + me * 0.12 }); this.burst('sparkle', this.w(0, this.R + 0.6, 0), { count: 14, color: 0xff8a3d });
        this.K.ui?.challenge({ id: C, label: 'Hoops', left: this.n('gap', 6, 1, 60), total: this.n('gap', 6, 1, 60), got: C.next, of: S.length });
        if (last) { C.done = true; C.ch.cleared = true; this.sfx('win'); this.K.addScore(300); this.reward(this.s('reward', 'star'), this.w(0, this.R + 0.6, 0)); this.showGroup(this.s('group', ''), true); this.pulse(this.s('channel', '')); this.fire('hoopsDone'); this.K.ui?.challenge({ id: C, done: true, ok: true }); }
      }
    }
  }
}
class Stopwatch extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.got = false; }
  step(dt) {
    const s = this.refs.spin; if (s) s.rotation.y += dt * 2; if (this.got) return; const c = this.w(0, 0.9, 0, _a);
    if (heroDist(this.ctx, c.x, c.y, c.z) < 0.45) { this.got = true; this.sfx('powerup', { pitch: 1.3 }); this.burst('sparkle', c, { count: 12, color: 0xffcf3a }); this.K.addTime(-this.n('seconds', 3, 0.5, 60)); try { this.ctx.rules?.groups?.markCollected?.(this); } catch (e) { /* ignore */ } try { this.ctx.despawn?.(this); } catch (e) { this.object3D.visible = false; } }
  }
}
class ClockSwitch extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.left = 0; this.on = false; this.lastSec = -1; this.signal = 'switchOn'; }
  set(on) {
    this.on = on; const ch = this.s('channel', 'A'); try { if (ch) this.ctx.signals?.set?.(ch, on); } catch (e) { /* ignore */ }
    this.showGroup(this.s('group', ''), on); this.showGroup(this.s('hide', ''), !on); this.fire(on ? 'switchOn' : 'switchOff'); this.sfx(on ? 'switch' : 'blip', { pitch: on ? 1 : 0.6 });
  }
  step(dt) {
    const cap = this.refs.cap;
    if (!this.on && this.onTop(0.8, 0.8, 0.5)) { this.left = this.n('seconds', 6, 1, 120); this.set(true); }
    if (this.on) { this.left -= dt; const sec = Math.ceil(this.left); if (sec !== this.lastSec) { this.lastSec = sec; this.sfx('blip', { pitch: sec <= 3 ? 1.6 : 1.2, volume: 0.3 }); } if (this.left <= 0) this.set(false); }
    if (cap) { cap.position.y = this.on ? 0.06 : 0.2; cap.rotation.y = this.on ? -TAU * (this.left / Math.max(1, this.n('seconds', 6, 1, 120))) : 0; }
  }
}
class TimeGate extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.C = K.course(''); this.h = this.n('height', 3, 1, 12); this.openK = 1; }
  step(dt) {
    const C = this.C, lim = this.n('limit', 20, 1, 3600), until = this.s('mode', 'openUntil') !== 'openAfter', run = C.state === 'running';
    const open = until ? !(run && C.time >= lim) : run && C.time >= lim;
    this.openK = clamp(this.openK + (open ? dt * 2 : -dt * 4), 0, 1); if (this.refs.door) this.refs.door.position.y = this.openK * (this.h + 0.2);
    this.setCol(2, this.openK < 0.5);
    if (run && this.refs.sign && this.t > (this._sn || 0)) { this._sn = this.t + 0.2; const left = lim - C.time; this.refs.sign.draw([{ t: until ? (left > 0 ? 'SHUTS ' + Math.ceil(left) + 's' : 'SHUT') : left > 0 ? 'OPENS ' + Math.ceil(left) + 's' : 'OPEN', size: 0.6, color: left > 0 === until ? '#7dff9a' : '#ff7a7a' }]); }
  }
}

// ===================================================================================================================== 2 saws
function spinBlade(s, axis, dt, k = 18) { if (!s) return; if (axis === 'z') s.rotation.z -= dt * k; else if (axis === 'y') s.rotation.y += dt * k; else s.rotation.x += dt * k; }
class SawBase extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.R = this.n('size', 0.8, 0.3, 6); this.axis = 'x'; }
  // p2_moving: the hurt sphere sits where blade i IS (its mesh transform under the part root, incl. a $motion tilt), so it can never
  // drift from the visible blade (the Pendulum Saw's analytic point was mirrored); radius scales with the part. (lx,ly,lz): fallback
  // The blade is a flat disc: the hurt volume is that disc (radius = blade size, x the part scale) plus a 0.12 m skin, not a ball
  // that also reaches past its faces.
  hitBlade(i, lx, ly, lz, r = this.R * 0.78) {
    const s = this.scale ? Math.max(this.scale.x, this.scale.y, this.scale.z) : 1, w = this.bladeAt(i, _a, _b);
    if (w) { if (heroDiscDist(this.ctx, w, _b, this.R * s) < 0.12 * s) this.hurt(w.clone(), 1.2); return; }
    const f = this.w(lx, ly, lz, _a); if (heroDist(this.ctx, f.x, f.y, f.z) < r * s) this.hurt(f.clone(), 1.2);
  }
  // world centre (out) and disc normal (nOut) of blade i from its mesh transform chain under the part root
  bladeAt(i, out, nOut) {
    const root = this.object3D; let o = this.refs?.blades?.[i]; if (!o || !root) return null;
    const ax = o.userData?.bladeAxis || 'x'; _l.set(0, 0, 0); _n.set(ax === 'x' ? 1 : 0, ax === 'y' ? 1 : 0, ax === 'z' ? 1 : 0);
    for (; o && o !== root; o = o.parent) { if (o.matrixAutoUpdate) o.updateMatrix(); _l.applyMatrix4(o.matrix); _n.transformDirection(o.matrix); }
    if (o !== root) return null;
    if (nOut) { const c = Math.cos(this.yaw || 0), sn = Math.sin(this.yaw || 0), sc = this.scale || { x: 1, y: 1, z: 1 }; const x = _n.x / (sc.x || 1), y = _n.y / (sc.y || 1), z = _n.z / (sc.z || 1); nOut.set(x * c + z * sn, y, -x * sn + z * c).normalize(); }
    return this.w(_l.x, _l.y, _l.z, out);
  }
}
class PathSaw extends SawBase {
  constructor(part, ctx, K) { super(part, ctx, K); this.h = this.n('height', 0.8, 0, 8); this.v = this.n('speed', 4, 0.2, 20); this.pause = this.n('pause', 0.3, 0, 5); this.track = this.s('shape', 'line') === 'track' && !!this.s('track', ''); }
  path() { if (!this._path) { this._path = this.track ? routePath(this.ctx, this.part, this.pos, this.yaw) : routePath(this.ctx, this.part, new THREE.Vector3(), 0); this.L = Math.max(0.01, this._path.length); } return this._path; }
  cycleLen() { const P = this.path(); return P.closed || this.s('repeat', 'pingpong') === 'loop' ? this.L / this.v : lineCycle(this.L, this.v, this.pause); }
  step(dt) {
    const P = this.path(), T = this.T(); const s = P.closed || this.s('repeat', 'pingpong') === 'loop' ? mod(T * this.v, this.L) : lineAt(T, this.L, this.v, this.pause);
    const q = P.at(s, _b); let lx = q.x, ly = q.y, lz = q.z; if (this.track) { toLocal(this, q, _c); lx = _c.x; ly = _c.y; lz = _c.z; }
    const bl = this.refs.blades?.[0]; if (bl) bl.position.set(lx, ly + this.h, lz); spinBlade(this.refs.spins?.[0], 'x', dt);
    this.hitBlade(0, lx, ly + this.h, lz);
  }
}
class LineSaw extends SawBase { // groove / giant / wall: one blade on a straight track
  constructor(part, ctx, K, kind) { super(part, ctx, K); this.kind = kind; this.L = this.n('length', kind === 'giant' ? 12 : kind === 'wall' ? 6 : 8, 1, 64); this.v = this.n('speed', kind === 'giant' ? 3.5 : kind === 'wall' ? 3 : 5, 0.2, 20); this.pause = this.n('pause', kind === 'giant' ? 0.8 : kind === 'wall' ? 0.4 : 0.2, 0, 6); if (kind === 'giant') this.R = this.n('size', 2.2, 1, 6); }
  cycleLen() { return lineCycle(this.L, this.v, this.pause); }
  step(dt) {
    const d = lineAt(this.T(), this.L, this.v, this.pause), bl = this.refs.blades?.[0];
    let x = 0, y, z; if (this.kind === 'wall') { y = 0.6 + d; z = 0.12; } else { y = this.kind === 'giant' ? this.R * 0.72 : 0.18; z = d; }
    if (bl) bl.position.set(x, y, z); spinBlade(this.refs.spins?.[0], this.kind === 'wall' ? 'z' : 'x', dt, this.kind === 'giant' ? 6 : 18);
    this.hitBlade(0, x, y, z, this.kind === 'giant' ? this.R * 0.85 : this.kind === 'groove' ? this.R * 0.7 : this.R * 0.78);
  }
}
class SawRing extends SawBase {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 4; this.R0 = this.n('radius', 3, 0.5, 24); this.h = this.n('height', 0.8, 0, 8); this.R = this.n('size', 0.6, 0.3, 3); this.dir = this.s('dir', 'ccw') === 'cw' ? -1 : 1; }
  step(dt) { const a0 = this.dir * TAU * this.u(), bl = this.refs.blades || []; bl.forEach((b, i) => { const a = a0 + (i / bl.length) * TAU, x = Math.sin(a) * this.R0, z = Math.cos(a) * this.R0; b.position.set(x, this.h, z); spinBlade(this.refs.spins[i], 'y', dt); this.hitBlade(i, x, this.h, z, this.R * 0.85); }); }
}
class SawPendulum extends SawBase {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 3; this.L = this.n('length', 4, 1, 16); this.A = this.n('angle', 60, 5, 85) * DEG; this.R = this.n('size', 0.9, 0.3, 3); this.H = this.L + this.R + 0.5; }
  step(dt) { const a = this.A * Math.cos(TAU * this.u()); if (this.refs.piv) this.refs.piv.rotation.x = a; spinBlade(this.refs.spins?.[0], 'x', dt); this.hitBlade(0, 0, this.H - Math.cos(a) * this.L, -Math.sin(a) * this.L); }
}
class HoppingSaw extends SawBase {
  constructor(part, ctx, K) { super(part, ctx, K); this.hl = this.n('hopLen', 3, 0.5, 12); this.L = Math.max(this.hl, Math.round(this.n('length', 9, 1, 64) / this.hl) * this.hl); this.H = this.n('hop', 2.2, 0.3, 8); this.v = this.n('speed', 3, 0.2, 16); this.R = this.n('size', 0.6, 0.3, 3); }
  cycleLen() { return 2 * this.L / this.v; }
  step(dt) { const s = pp(this.T() * this.v, this.L), f = mod(s / this.hl, 1), y = 0.6 + this.H * 4 * f * (1 - f), bl = this.refs.blades?.[0]; if (bl) bl.position.set(0, y, s); spinBlade(this.refs.spins?.[0], 'x', dt); if (f < 0.05 || f > 0.95) { if (!this._land) { this._land = true; this.sfx('kick', { pitch: 1.4, volume: 0.25 }); } } else this._land = false; this.hitBlade(0, 0, y, s); }
}
class SawArm extends SawBase {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 4; this.L = this.n('length', 4, 1, 16); this.h = this.n('height', 0.7, 0, 6); this.dir = this.s('dir', 'ccw') === 'cw' ? -1 : 1; }
  step(dt) { const a = this.dir * TAU * this.u(); if (this.refs.arm) this.refs.arm.rotation.y = a; spinBlade(this.refs.spins?.[0], 'y', dt); this.hitBlade(0, Math.sin(a) * this.L, this.h, Math.cos(a) * this.L); const w0 = this.w(0, this.h, 0, _b), w1 = this.w(Math.sin(a) * this.L, this.h, Math.cos(a) * this.L, _c); if (heroSegDist(this.ctx, w0.x, w0.y, w0.z, w1.x, w1.y, w1.z) < 0.12) this.hurt(w1.clone(), 1); }
}

// ===================================================================================================================== 3 crushers
// phase helper: [{k:'name', d:seconds}...] laid out over the cycle; returns {k, f (0..1 inside), t}
function phaseOf(list, c) { let t = 0; for (const p of list) { if (c < t + p.d) return { k: p.k, f: p.d > 0 ? (c - t) / p.d : 1, t: c - t }; t += p.d; } const l = list[list.length - 1]; return { k: l.k, f: 1, t: l.d }; }
class Crusher extends ChPart {
  constructor(part, ctx, K, spike) {
    super(part, ctx, K); this.spike = spike; this.defPeriod = spike ? 3 : 4; this.H = this.n('height', 4, 1, 32); this.W = this.n('size', 2.4, 1, 8); this.hh = this.W * 0.66;
    this.rest = this.n('rest', spike ? 0.6 : 1, 0.1, 10); this.fall = this.H / this.n('dropSpeed', spike ? 26 : 18, 4, 60); this.rise = this.H / this.n('riseSpeed', spike ? 4 : 2.5, 0.5, 20); this.warnT = this.n('warn', 0.4, 0, 1.5); this.y = this.H;
  }
  cycleLen() { return Math.max(this.periodS(), this.fall + this.rest + this.rise + this.warnT + 0.1); }
  step(dt) {
    const P = this.P, wait = P - this.fall - this.rest - this.rise, ph = phaseOf([{ k: 'wait', d: wait }, { k: 'fall', d: this.fall }, { k: 'rest', d: this.rest }, { k: 'rise', d: this.rise }], mod(this.T(), P));
    const prev = this.y; let y = this.H; if (ph.k === 'fall') y = this.H * (1 - ph.f * ph.f); else if (ph.k === 'rest') y = 0; else if (ph.k === 'rise') y = this.H * ph.f;
    this.y = y; const head = this.refs.head; const warn = ph.k === 'wait' && wait - ph.t < this.warnT;
    if (head) { head.position.y = y; head.position.x = warn ? Math.sin(this.t * 70) * 0.04 : 0; }
    this.moveCol(0, null, y, null);
    if (ph.k === 'rest' && this._ph === 'fall') { this.sfx('pound', { pitch: this.spike ? 1.2 : 0.9 }); this.burst('dust', this.w(0, 0.1, 0), { count: 14 }); try { this.ctx.camera?.shake?.(0.18, 180); } catch (e) { /* ignore */ } this.fire('slam'); }
    this._ph = ph.k;
    // crush: hero under the head while it comes down (or touching spikes on the underside)
    const l = this.local(), p = getPlayer(this.ctx);
    if (l && p && Math.abs(l.x) < this.W / 2 + 0.2 && Math.abs(l.z) < this.W / 2 + 0.2 && l.y < y + 0.1) {
      const top = l.y + (p.height ?? 1.6);
      if ((ph.k === 'fall' && top > y - 0.05 && prev > y) || (this.spike && top > y - 0.12 && y > 0.05)) { if (this._hitCd <= 0) { const f = Math.abs(l.x) > Math.abs(l.z) ? [Math.sign(l.x) || 1, 0] : [0, Math.sign(l.z) || 1]; const d = toWorld(this, _c.set(f[0], 0, f[1]), _c).sub(this.pos); if (crushPlayer(this.ctx, p, { from: this.w(0, y, 0), away: d, by: this })) this._hitCd = 0.5; } }
    }
    // foes under the head are flattened too (same primitive as every crusher: systems/hazards.js)
    if (ph.k === 'fall' || (this.spike && y < 1.4)) crushEnemiesIn(this.ctx, this, this.W + 2, (q) => Math.abs(q.x) < this.W / 2 + 0.2 && Math.abs(q.z) < this.W / 2 + 0.2 && q.y < y && q.y + 1.2 > y - 0.15);
  }
}
class SideCrusher extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 3; this.R = this.n('reach', 3, 0.5, 16); this.W = this.n('size', 2.4, 1, 8); this.h = this.n('height', 2.4, 0.5, 12); this.out = this.n('out', 0.6, 0, 10); this.warnT = this.n('warn', 0.4, 0, 1.5); this.e = 0; }
  cycleLen() { return Math.max(this.periodS(), 0.15 + this.out + 0.6 + this.warnT + 0.1); }
  step() {
    const P = this.P, wait = P - 0.15 - this.out - 0.6, ph = phaseOf([{ k: 'wait', d: wait }, { k: 'punch', d: 0.15 }, { k: 'out', d: this.out }, { k: 'back', d: 0.6 }], mod(this.T(), P));
    const prev = this.e; let e = 0; if (ph.k === 'punch') e = ph.f; else if (ph.k === 'out') e = 1; else if (ph.k === 'back') e = 1 - sm(ph.f); this.e = e;
    const x = this.R * e, head = this.refs.head; if (head) { head.position.z = x; head.position.x = ph.k === 'wait' && wait - ph.t < this.warnT ? Math.sin(this.t * 70) * 0.04 : 0; }
    this.moveCol(1, null, null, 0.45 + x);
    if (ph.k === 'punch' && this._ph !== 'punch') this.sfx('whoosh', { pitch: 0.7 }); this._ph = ph.k;
    const l = this.local(), p = getPlayer(this.ctx);
    if (ph.k === 'punch' && l && p && Math.abs(l.x) < this.W / 2 + 0.3 && l.y > -1 && l.y < this.h + 0.3 && l.z > 0.6 + this.R * prev - 0.4 && l.z < 0.9 + x + 0.6) { const d = toWorld(this, _c.set(0, 0, 1), _c).sub(this.pos); try { p.launch?.({ x: d.x * 13, y: 5, z: d.z * 13 }, { lockMs: 300 }); } catch (err) { /* ignore */ } this.sfx('kick'); }
    // foes in front of the face are shoved the same way (pinned against a wall, the collider squeeze crushes them like the hero)
    if (ph.k === 'punch') { const d = toWorld(this, _c.set(0, 0, 1), _c).sub(this.pos); let foes = null; try { foes = this.ctx.world?.entitiesInRadius?.(this.pos, this.R + 3, (e) => e?.isEnemy && !e.isBoss && e.alive !== false) || null; } catch (err) { foes = null; }
      for (const e of foes || []) { const q = toLocal(this, e.pos); const v = e.body?.vel || e.vel; if (v && Math.abs(q.x) < this.W / 2 + 0.3 && q.y > -1 && q.y < this.h + 0.3 && q.z > 0.3 && q.z < 0.9 + x + 0.6) { v.x = d.x * 13; v.z = d.z * 13; v.y = Math.max(v.y, 5); } } }
  }
}
class ClapWalls extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 3; this.gap = this.n('gap', 4, 1.5, 16); this.h = this.n('height', 3, 0.5, 12); this.d = this.n('depth', 2.4, 0.5, 12); this.shut = this.n('shut', 0.5, 0.1, 5); this.warnT = this.n('warn', 0.4, 0, 1.5); }
  cycleLen() { return Math.max(this.periodS(), 0.2 + this.shut + 0.5 + this.warnT + 0.1); }
  step() {
    const P = this.P, wait = P - 0.2 - this.shut - 0.5, ph = phaseOf([{ k: 'wait', d: wait }, { k: 'close', d: 0.2 }, { k: 'shut', d: this.shut }, { k: 'open', d: 0.5 }], mod(this.T(), P));
    let c = 0; if (ph.k === 'close') c = ph.f * ph.f; else if (ph.k === 'shut') c = 1; else if (ph.k === 'open') c = 1 - sm(ph.f);
    const half = (this.gap / 2) * (1 - c) + 0.45, jit = ph.k === 'wait' && wait - ph.t < this.warnT ? Math.sin(this.t * 70) * 0.03 : 0;
    if (this.refs.head) this.refs.head.position.x = -half - jit; if (this.refs.head2) this.refs.head2.position.x = half + jit;
    this.moveCol(0, -half, null, null); this.moveCol(1, half, null, null);
    if (ph.k === 'shut' && this._ph === 'close') { this.sfx('slam', { pitch: 1.2 }); this.burst('dust', this.w(0, 0.3, 0), { count: 10 }); this.fire('slam'); } this._ph = ph.k;
    const l = this.local(); if (l && (ph.k === 'close' || ph.k === 'shut') && Math.abs(l.z) < this.d / 2 + 0.2 && l.y < this.h && l.y > -1 && Math.abs(l.x) > half - 0.45 - 0.5 && Math.abs(l.x) < half + 0.2) this.hurt(this.w(Math.sign(l.x) * half, 1, 0), 1.2);
    else if (l && c > 0.85 && Math.abs(l.z) < this.d / 2 && Math.abs(l.x) < half && l.y < this.h && l.y > -1) this.hurt(this.w(0, 1, 0), 1.5);
  }
}
class PistonColumn extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.H = this.n('height', 3, 0.5, 24); this.up = this.n('up', 1.2, 0, 20); this.down = this.n('down', 1.2, 0, 20); this.tr = this.n('travel', 0.7, 0.1, 10); }
  cycleLen() { const s = this.down + this.tr + this.up + this.tr; return this.pp.sync === 'beat' ? this.periodS() : Math.max(0.2, s); }
  step() {
    const sc = this.P / Math.max(0.2, this.down + 2 * this.tr + this.up), ph = phaseOf([{ k: 'down', d: this.down * sc }, { k: 'rise', d: this.tr * sc }, { k: 'up', d: this.up * sc }, { k: 'fall', d: this.tr * sc }], mod(this.T(), this.P));
    let e = 0; if (ph.k === 'rise') e = sm(ph.f); else if (ph.k === 'up') e = 1; else if (ph.k === 'fall') e = 1 - sm(ph.f);
    const y = this.H * e; if (this.refs.head) this.refs.head.position.y = y; this.moveCol(0, null, -this.H - 0.4 + y, null);
  }
}
class Mallet extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 3.5; this.L = this.n('length', 3.5, 1.5, 12); this.down = this.n('down', 0.8, 0.1, 10); this.warnT = this.n('warn', 0.4, 0, 1.5); }
  cycleLen() { return Math.max(this.periodS(), 0.35 + this.down + 1 + this.warnT + 0.1); }
  step() {
    const P = this.P, wait = P - 0.35 - this.down - 1, ph = phaseOf([{ k: 'wait', d: wait }, { k: 'fall', d: 0.35 }, { k: 'down', d: this.down }, { k: 'lift', d: 1 }], mod(this.T(), P));
    let a = 0; if (ph.k === 'fall') a = (Math.PI / 2) * ph.f * ph.f; else if (ph.k === 'down') a = Math.PI / 2; else if (ph.k === 'lift') a = (Math.PI / 2) * (1 - sm(ph.f));
    if (ph.k === 'wait' && wait - ph.t < this.warnT) a = -0.08 * Math.abs(Math.sin(this.t * 30));
    if (this.refs.head) this.refs.head.rotation.x = a;
    if (ph.k === 'down' && this._ph === 'fall') { this.sfx('pound'); this.burst('dust', this.w(0, 0.2, this.L), { count: 16 }); try { this.ctx.camera?.shake?.(0.15, 160); } catch (e) { /* ignore */ } this.fire('slam'); } this._ph = ph.k;
    if (ph.k === 'fall' && ph.f > 0.5 || ph.k === 'down' && ph.t < 0.08) { const hp = this.w(0, 0.9 + Math.cos(a) * this.L, Math.sin(a) * this.L, _a); if (heroDist(this.ctx, hp.x, hp.y, hp.z) < 0.85 && this._hitCd <= 0) { const p = this.ctx.player; if (p && crushPlayer(this.ctx, p, { from: hp.clone(), away: this.w(1, 0, this.L, _b).sub(this.w(0, 0, this.L, _c)), by: this })) this._hitCd = 0.5; } crushEnemiesIn(this.ctx, this, this.L + 1, (l) => Math.abs(l.x) < 0.9 && Math.abs(l.z - this.L) < 0.9 && l.y < 1.6); }
  }
}

// ===================================================================================================================== 4 lasers
function beamOn(beam, aim, on, warn, t) { if (beam) { beam.visible = on; if (on) beam.scale.y = beam.scale.z = 1 + Math.sin(t * 40) * 0.12; } if (aim) aim.visible = !on && warn && Math.sin(t * 30) > -0.3; }
class Laser extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 3; this.wd = this.n('width', 4, 1, 32); this.h = this.n('height', 1, 0.2, 12); this.sp = this.n('spacing', 0.9, 0.3, 4); this.on = this.n('on', 0.5, 0.05, 1); this.warnT = this.n('warn', 0.4, 0, 1.5); }
  step() {
    const c = this.u() * this.P, onT = this.on * this.P, on = this.on >= 1 || c < onT, warn = !on && c > this.P - this.warnT;
    const B = this.refs.beams || [], A = this.refs.aims || []; B.forEach((b, i) => beamOn(b, A[i], on, warn, this.t));
    if (on && !this._on) this.sfx('zap', { pitch: 1.4, volume: 0.25 }); this._on = on; if (!on) return;
    for (let i = 0; i < B.length; i++) { const y = this.h + i * this.sp, a = this.w(-this.wd / 2 + 0.18, y, 0, _b), b = this.w(this.wd / 2 - 0.18, y, 0, _c); if (heroSegDist(this.ctx, a.x, a.y, a.z, b.x, b.y, b.z) < 0.1) { this.hurt(a.clone().lerp(b, 0.5), 1); break; } }
  }
}
export function seqOn(pattern, i, n, k, custom = '') {
  const h = Math.ceil(n / 2);
  switch (pattern) {
    case 'alternate': return (i + k) % 2 === 0;
    case 'pairs': return Math.floor(i / 2) === mod(k, h);
    case 'inward': { const s = mod(k, h); return i === s || n - 1 - i === s; }
    case 'chase': return i === mod(k, n) || i === mod(k + 1, n);
    case 'custom': { const steps = String(custom || '').trim().split(/\s+/).filter(Boolean); if (!steps.length) return false; const st = steps[mod(k, steps.length)]; return st[i] === '1' || st[i] === 'x'; }
    default: return i === mod(k, n);
  }
}
class LaserSequence extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 1; this.nb = Math.round(this.n('count', 4, 2, 12)); this.gap = this.n('gap', 2, 0.5, 12); this.wd = this.n('width', 4, 1, 32); this.h = this.n('height', 0.9, 0.2, 12); this.pat = this.s('pattern', 'wave'); this.cus = this.s('custom', '1000 0100 0010 0001'); this.warnT = this.n('warn', 0.4, 0, 1.5); }
  step() {
    const T = this.T(), k = Math.floor(T / this.P), f = T - k * this.P, warn = f > this.P - Math.min(this.warnT, this.P * 0.6), B = this.refs.beams || [], A = this.refs.aims || [];
    let hit = false;
    for (let i = 0; i < B.length; i++) {
      const on = seqOn(this.pat, i, this.nb, k, this.cus), nxt = seqOn(this.pat, i, this.nb, k + 1, this.cus); beamOn(B[i], A[i], on, warn && nxt, this.t);
      if (on && !hit) { const z = i * this.gap, a = this.w(-this.wd / 2 + 0.18, this.h, z, _b), b = this.w(this.wd / 2 - 0.18, this.h, z, _c); if (heroSegDist(this.ctx, a.x, a.y, a.z, b.x, b.y, b.z) < 0.1) { hit = true; this.hurt(a.clone().lerp(b, 0.5), 1); } }
    }
    if (k !== this._k) { this._k = k; this.sfx('zap', { pitch: 1.6, volume: 0.15 }); }
  }
}
class LaserSweep extends ChPart {
  constructor(part, ctx, K, cross) { super(part, ctx, K); this.defPeriod = cross ? 6 : 4; this.L = this.n('length', cross ? 4 : 5, 1, 24); this.h = this.n('height', 0.6, 0.2, 8); this.mode = this.s('mode', 'spin'); this.arc = this.n('arc', cross ? 90 : 180, 10, 350) * DEG; this.dir = this.s('dir', 'ccw') === 'cw' ? -1 : 1; this.arms = cross ? 4 : this.s('sides', 'one') === 'two' ? 2 : 1; }
  step() {
    const u = this.u(), th = this.mode === 'sweep' ? this.dir * (this.arc * (0.5 - 0.5 * Math.cos(TAU * u)) - this.arc / 2) : this.dir * TAU * u;
    if (this.refs.rot) this.refs.rot.rotation.y = th; (this.refs.beams || []).forEach((b) => { b.visible = true; b.scale.y = b.scale.z = 1 + Math.sin(this.t * 40) * 0.12; });
    for (let i = 0; i < this.arms; i++) { const a = th + (i / this.arms) * TAU, p0 = this.w(Math.sin(a) * 0.3, this.h, Math.cos(a) * 0.3, _b), p1 = this.w(Math.sin(a) * this.L, this.h, Math.cos(a) * this.L, _c); if (heroSegDist(this.ctx, p0.x, p0.y, p0.z, p1.x, p1.y, p1.z) < 0.1) { this.hurt(p0.clone().lerp(p1, 0.5), 1); break; } }
  }
}
class LaserScanner extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.L = this.n('length', 8, 1, 64); this.wd = this.n('width', 4, 1, 24); this.h = this.n('height', 0.5, 0.2, 8); this.v = this.n('speed', 3, 0.2, 20); this.pause = this.n('pause', 0.5, 0, 6); }
  cycleLen() { return lineCycle(this.L, this.v, this.pause); }
  step() {
    const z = lineAt(this.T(), this.L, this.v, this.pause); if (this.refs.rot) this.refs.rot.position.z = z; const b0 = this.refs.beams?.[0]; if (b0) b0.scale.y = b0.scale.z = 1 + Math.sin(this.t * 40) * 0.12;
    const y = this.h + 0.3, a = this.w(-this.wd / 2 + 0.2, y, z, _b), b = this.w(this.wd / 2 - 0.2, y, z, _c); if (heroSegDist(this.ctx, a.x, a.y, a.z, b.x, b.y, b.z) < 0.1) this.hurt(a.clone().lerp(b, 0.5), 1);
  }
}
export function floorLit(pattern, i, j, nx, nz, k) {
  switch (pattern) {
    case 'rows': return j === mod(k, nz);
    case 'cols': return i === mod(k, nx);
    case 'rings': { const r = Math.min(i, j, nx - 1 - i, nz - 1 - j), R = Math.ceil(Math.min(nx, nz) / 2); return r === mod(k, R); }
    case 'snake': { const idx = j * nx + (j % 2 ? nx - 1 - i : i), N = nx * nz, h = mod(k, N); return idx === h || idx === mod(h + 1, N) || idx === mod(h + 2, N); }
    default: return (i + j + k) % 2 === 0;
  }
}
const _m4 = new THREE.Matrix4(), _zero = new THREE.Matrix4().makeScale(0, 0, 0);
class LaserFloor extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 1.6; this.pat = this.s('pattern', 'checker'); this.warnT = this.n('warn', 0.4, 0, 1.5); this.key = ''; }
  step() {
    const G = this.refs.tiles; if (!G) return; const { nx, nz, c } = G, T = this.T(), k = Math.floor(T / this.P), f = T - k * this.P, warn = f > this.P - Math.min(this.warnT, this.P * 0.6);
    const key = k + '|' + warn; if (key !== this.key) {
      this.key = key; let q = 0;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { _m4.makeTranslation(-nx * c / 2 + (i + 0.5) * c, 0.19, -nz * c / 2 + (j + 0.5) * c); const lit = floorLit(this.pat, i, j, nx, nz, k), nl = warn && !lit && floorLit(this.pat, i, j, nx, nz, k + 1); G.lit.setMatrixAt(q, lit ? _m4 : _zero); G.warn.setMatrixAt(q, nl ? _m4 : _zero); q++; }
      G.lit.instanceMatrix.needsUpdate = true; G.warn.instanceMatrix.needsUpdate = true; if (!warn) this.sfx('zap', { pitch: 1.2, volume: 0.12 });
    }
    const l = this.local(); if (!l || l.y > 0.9 || l.y < -0.3) return; const i = Math.floor((l.x + nx * c / 2) / c), j = Math.floor((l.z + nz * c / 2) / c);
    if (i >= 0 && j >= 0 && i < nx && j < nz && floorLit(this.pat, i, j, nx, nz, k)) { const cx = -nx * c / 2 + (i + 0.5) * c, cz = -nz * c / 2 + (j + 0.5) * c; if (Math.abs(l.x - cx) < c * 0.45 && Math.abs(l.z - cz) < c * 0.45) this.hurt(this.w(cx, 0.2, cz), 1); }
  }
}
class Tripwire extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.wd = this.n('width', 4, 1, 32); this.h = this.n('height', 0.4, 0.1, 6); this.inside = false; }
  step() {
    const a = this.w(-this.wd / 2, this.h, 0, _b), b = this.w(this.wd / 2, this.h, 0, _c), d = heroSegDist(this.ctx, a.x, a.y, a.z, b.x, b.y, b.z), inside = d < 0.05;
    const bm = this.refs.beams?.[0]; if (bm) ownMat(bm).opacity = inside ? 0.95 : 0.35 + Math.sin(this.t * 4) * 0.1;
    if (inside && !this.inside) {
      const eff = this.s('effect', 'signal'); this.sfx('alarm', { volume: 0.4 }); this.pulse(this.s('channel', 'A')); this.fire('tripped');
      if (eff === 'fail') this.K.failRunning('Tripwire!'); else if (eff === 'restart') this.K.retry();
    }
    this.inside = inside;
  }
}

// ===================================================================================================================== 5 rotating bars
class SpinBar extends ChPart {
  constructor(part, ctx, K, kind) {
    super(part, ctx, K); this.kind = kind; this.defPeriod = kind === 'turnstile' ? 10 : kind === 'bar' ? 4 : 5; this.L = this.n('length', 4, 1, 16); this.dir = this.s('dir', 'ccw') === 'cw' ? -1 : 1;
    this.h = this.n('height', kind === 'double' ? 0.45 : kind === 'chain' ? 1 : kind === 'paddle' ? 0.9 : kind === 'hammer' ? 1.1 : 0.5, 0.2, 8); this.hi = this.n('high', 2.5, 1.6, 6);
    this.two = kind === 'double' || kind === 'paddle' || (kind === 'bar' && this.s('sides', 'two') === 'two'); this.arms = Math.round(this.n('arms', kind === 'turnstile' ? 4 : 3, 1, 8)); this.cool = 0;
    if (kind === 'turnstile') { this.aw = this.n('armWidth', 1.4, 0.6, 4); this.segN = Math.max(1, Math.ceil(this.L / this.aw)); }
  }
  seg(th, y, from, to, r) { const a = this.w(Math.sin(th) * from, y, Math.cos(th) * from, _b), b = this.w(Math.sin(th) * to, y, Math.cos(th) * to, _c); return heroSegDist(this.ctx, a.x, a.y, a.z, b.x, b.y, b.z) < r; }
  push(th, k, up = 4) { const p = getPlayer(this.ctx); if (!p || this.cool > 0) return; this.cool = 0.35; const t = th + this.dir * Math.PI / 2, d = toWorld(this, _a.set(Math.sin(t), 0, Math.cos(t)), _a).sub(this.pos); try { p.launch?.({ x: d.x * k, y: up, z: d.z * k }, { lockMs: 280 }); } catch (e) { /* ignore */ } }
  step(dt) {
    this.cool -= dt; const R = this.refs.rots || [], th = this.dir * TAU * this.u();
    if (this.kind === 'bar' || this.kind === 'double') {
      if (R[0]) R[0].rotation.y = th; if (R[1]) R[1].rotation.y = th + Math.PI / 2;
      const from = this.two ? -this.L : 0.25; if (this.seg(th, this.h, from, this.L, 0.14)) { this.hurt(this.w(0, this.h, 0), 1); this.push(th, 6); }
      if (this.kind === 'double' && this.seg(th + Math.PI / 2, this.hi, -this.L, this.L, 0.14)) { this.hurt(this.w(0, this.hi, 0), 1); this.push(th + Math.PI / 2, 6); }
    } else if (this.kind === 'chain') {
      const br = this.n('breathe', 0, 0, 8), Lc = this.L + br * 0.5 * (1 - Math.cos(TAU * this.T() / (this.P * 2))), k = Lc / this.L;
      if (R[0]) { R[0].rotation.y = th; R[0].scale.z = k; } if (R[1]) { R[1].rotation.y = -th; R[1].scale.z = k; }
      if (this.seg(th, this.h, 0.3, Lc, 0.24) || this.seg(-th + Math.PI, this.h, 0.3, Lc, 0.24)) this.hurt(this.w(0, this.h, 0), 1);
    } else if (this.kind === 'paddle') {
      if (R[0]) R[0].rotation.y = th; for (const y of [this.h - 0.25, this.h + 0.25]) if (this.seg(th, y, -this.L, this.L, 0.3)) { this.push(th, this.n('push', 9, 2, 30), 3); this.sfx('boing', { pitch: 1.2, volume: 0.4 }); break; }
    } else if (this.kind === 'hammer') {
      if (R[0]) R[0].rotation.y = th; for (let i = 0; i < this.arms; i++) { const a = th + (i / this.arms) * TAU, hp = this.w(Math.sin(a) * this.L, this.h + 0.1, Math.cos(a) * this.L, _a); if (heroDist(this.ctx, hp.x, hp.y, hp.z) < 0.6) { if (this.hurt(hp.clone(), 1.5)) { this.push(a, 11, 6); this.sfx('kick', { pitch: 0.7 }); } break; } }
    } else if (this.kind === 'turnstile') {
      if (R[0]) R[0].rotation.y = th; let q = 1;
      for (let i = 0; i < this.arms; i++) { const a = th + (i / this.arms) * TAU; for (let k = 0; k < this.segN; k++) { const d = 0.5 + (k + 0.5) * (this.L / this.segN); this.moveCol(q++, Math.sin(a) * d, 0.3, Math.cos(a) * d); } }
    }
  }
}

// ===================================================================================================================== 6 blocks
class SolidToggle extends ChPart { // common: set collider(s) and solid/ghost look
  apply(i, solid, flick = false, col = i) { look(this.refs, i, solid, flick); this.setCol(col, solid); }
}
class SeqBlock extends SolidToggle {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 1; this.set = K.group('seq:' + this.s('set', 'seq')); (this.set.list ||= []).push(this); this.order = Math.round(this.n('order', 1, 1, 64)); this.show = Math.round(this.n('show', 2, 1, 16)); this.warnT = this.n('warn', 0.4, 0, 1.5); }
  step() {
    const N = Math.max(...this.set.list.map((b) => b.order)), T = this.T(), k = Math.floor(T / this.P), f = T - k * this.P;
    const on = (kk) => mod(kk - (this.order - 1), Math.max(N, this.show + 1)) < this.show, solid = on(k), flick = solid && !on(k + 1) && f > this.P - this.warnT && Math.sin(this.t * 40) > 0;
    this.apply(0, solid, flick, 0); this.refs.digit?.set?.(String(this.order), solid ? '#ffffff' : '#c9b6ff');
  }
}
class SeqRow extends SolidToggle {
  constructor(part, ctx, K, stair) { super(part, ctx, K); this.stair = stair; this.defPeriod = stair ? 0.8 : 0.6; this.cnt = Math.round(this.n('count', stair ? 8 : 6, 2, 32)); this.show = Math.round(this.n('show', 3, 1, 16)); this.loop = this.s('repeat', 'loop') !== 'pingpong'; this.warnT = this.n('warn', 0.4, 0, 1.5); }
  head(k) { const n = this.cnt; if (this.loop) return mod(k, n + this.show - 1); return pp(k, n - 1); }
  on(i, k) { const h = this.head(k); return i <= h && i > h - this.show; }
  step() {
    const T = this.T(), k = Math.floor(T / this.P), f = T - k * this.P, fl = f > this.P - this.warnT && Math.sin(this.t * 40) > 0;
    for (let i = 0; i < this.cnt; i++) { const s = this.on(i, k); this.apply(i, s, s && !this.on(i, k + 1) && fl, this.stair ? i + 1 : i); }
  }
}
class TrailBlock extends SolidToggle {
  constructor(part, ctx, K) { super(part, ctx, K); this.chain = K.group('trail:' + this.s('set', 'trail')); (this.chain.list ||= []).push(this); this.order = Math.round(this.n('order', 1, 1, 64)); this.solid = this.order === 1; this.leaveT = -1; this.was = false; this.used = false; }
  first() { return Math.min(...this.chain.list.map((b) => b.order)); }
  reset() { for (const b of this.chain.list) { b.solid = b.order === b.first(); b.leaveT = -1; b.was = false; b.used = false; } this.chain.brokeT = null; }
  step(dt) {
    if (this.order === this.first() && !this._init) { this._init = true; this.solid = true; }
    const on = this.solid && this.onTop(this.n('width', 2) / 2, this.n('depth', 2) / 2, 0.5);
    if (on && !this.was) { this.used = true; const nx = this.chain.list.filter((b) => b.order > this.order).sort((a, b) => a.order - b.order)[0]; if (nx && !nx.solid) { nx.solid = true; nx.sfx('pop', { pitch: 1 + nx.order * 0.05 }); nx.burst('sparkle', nx.w(0, 0.6, 0), { count: 6, color: 0x9b6bff }); } }
    if (!on && this.was) this.leaveT = this.n('life', 1.2, 0.2, 10);
    if (this.leaveT > 0) { this.leaveT -= dt; if (this.leaveT <= 0) { this.solid = false; this.sfx('crumble', { volume: 0.4 }); this.burst('dust', this.w(0, 0.3, 0), { count: 6 }); this.chain.brokeT = this.ctx.time; } }
    this.was = on;
    if (this.order === this.first() && this.chain.brokeT != null && this.ctx.time - this.chain.brokeT > this.n('reset', 3, 0.5, 30) && !this.chain.list.some((b) => b.solid && b.used && b.leaveT <= 0 && b !== this && b.was)) this.reset();
    this.apply(0, this.solid, this.leaveT > 0 && this.leaveT < 0.5 && Math.sin(this.t * 40) > 0, 0);
  }
}
function lamp(mesh,color,amount){
  const m=ownMat(mesh);
  if(!m)return;
  m.color?.setHex(color);
  if(m.emissive){m.emissive.setHex(color);m.emissiveIntensity=amount}
}
class BeatBlock extends SolidToggle {
  constructor(part,ctx,K,lane){
    super(part,ctx,K);
    this.lane=lane;
    this.off=Math.round(this.n('offset',0,-8,8));
  }
  step(){
    const b=this.beats(this.off),n=beatNumber(b),f=Math.max(0,b-n);
    const solid=laneSolid(this.lane,n),left=beatsLeft(this.lane,n);
    const warning=left===1&&f>=.5;
    // A tile never draws as a ghost while its collider is active. The lamps
    // count down for both states, shrinking on exit and filling on arrival.
    this.apply(0,solid);
    const lights=this.refs.pips;
    if(lights)for(let i=0;i<lights.length;i++){
      const light=lights[i],lit=i<left;
      const color=!lit?0x464969:solid?(warning?0xff9b25:0xfff5cd):(warning?0x6dffd5:0x82bdff);
      const k=warning?(2*f-1):0;
      const size=!lit?.54:solid?1-k*.56:.58+k*.42;
      light.scale.set(size,1,size);
      lamp(light,color,lit?.24+k*.35:0);
    }
    if(n!==this._n){
      if(this._n!=null&&left===1&&solid&&this.lane!=='blue'&&this.lane!=='green')
        this.sfx('blip',{pitch:1.3,volume:.15});
      this._n=n;
    }
  }
}
const patAt=(pat,n)=>patternAt(cleanPattern(pat),n);
class BeatHazard extends ChPart {
  constructor(part,ctx,K,flame){
    super(part,ctx,K);
    this.off=Math.round(this.n('offset',0,-16,16));
    this.pat=cleanPattern(this.s('pattern',flame?'x.x.':'x...'));
    this.warningLead=warningSteps(part.props)/4;
    this.chime=this.b('chime',false);
    this.isFlame=flame;
    this.phase={};
  }
  read(){
    const was=this.phase.warn;
    const phase=hazardBeat(this.beats(this.off),this.pat,this.warningLead,this.isFlame,this.phase);
    if(this.chime&&phase.warn&&!was)this.sfx('blip',{pitch:this.isFlame?1.5:1.22,volume:.16});
    const orange=phase.warn||phase.active;
    lamp(this.refs.warning,phase.hot?0xff263e:orange?0xffa51c:0x49c8c3,
      phase.hot?.8:orange?.22+.55*phase.progress:.12);
    return phase;
  }
}
class BeatSpikes extends BeatHazard {
  constructor(part,ctx,K){
    super(part,ctx,K,false);
    this.wd=spikeDimension(part.props,'width');
    this.d=spikeDimension(part.props,'depth');
  }
  step(){
    const {active,warn,progress,rise,hot}=this.read();
    const pins=this.refs.spikes;
    if(pins){
      pins.visible=active||warn;
      pins.scale.y=active?.19+.81*rise:.045+.145*progress;
    }
    if(active&&!this._up)this.sfx('stab',{pitch:1.3,volume:.3});
    this._up=active;
    if(hot){
      const l=this.local();
      if(l&&Math.abs(l.x)<this.wd/2+.1&&Math.abs(l.z)<this.d/2+.1&&l.y<.85&&l.y>-.2)
        this.hurt(this.w(0,.3,0),1);
    }
  }
}
class BeatPad extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.squash = 0; }
  step(dt) {
    const b = this.K.beats(), f = b - Math.floor(b), top = this.refs.top, p = getPlayer(this.ctx);
    if (p && this.onTop(1.1, 1.1, 0.5) && (p.vel?.y ?? 0) <= 0.5 && this.cool !== true) {
      const d = Math.min(f, 1 - f) * 60 / levelBpm(this.ctx), big = d <= this.n('window', 0.14, 0.04, 0.4), h = big ? this.n('big', 7, 1, 40) : this.n('small', 2.5, 0.5, 20);
      try { p.bounce?.(bounceVy(p, h)); } catch (e) { /* ignore */ } this.squash = 1; this.sfx(big ? 'spring' : 'boing', { pitch: big ? 1.4 : 1 }); if (big) this.burst('star', this.w(0, 0.6, 0), { count: 8 }); this.fire('beatBounce', { big });
    }
    this.squash = Math.max(0, this.squash - dt * 4); if (top) top.scale.y = 1 - 0.5 * this.squash + (f < 0.15 ? (0.15 - f) * 2 : 0);
  }
}
class BeatLift extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.off = Math.round(this.n('offset', 0, -16, 16)); this.steps = Math.round(this.n('steps', 4, 1, 16)); this.st = this.n('step', 0.8, 0.1, 4); }
  step() { const b = this.beats(this.off), n = Math.floor(b + 1e-9), f = b - n, i = mod(n, this.steps + 1), prev = mod(n - 1, this.steps + 1), e = sm(f / 0.18), y = (prev + (i - prev) * e) * this.st; if (this.refs.plat) this.refs.plat.position.y = y; this.moveCol(0, null, y, null); }
}
class BeatFlame extends BeatHazard {
  constructor(part,ctx,K){
    super(part,ctx,K,true);
    this.H=this.n('height',3,.5,12);
  }
  step(){
    const {active,warn,progress,rise,hot}=this.read();
    const fl=this.refs.flame;
    if(fl){
      fl.visible=active||warn;
      const width=.94+.06*Math.sin(this.t*28);
      fl.scale.set(width,active?.08+.92*rise:.03+.05*progress,width);
      fl.rotation.y=Math.sin(this.t*5)*.3;
    }
    if(active&&!this._on)this.sfx('fire',{volume:.35});
    this._on=active;
    if(hot){
      const l=this.local();
      if(l&&Math.hypot(l.x,l.z)<.75&&l.y> -1.4&&l.y<.6+this.H)this.hurt(this.w(0,1,0),1);
    }
  }
}
class BeatGate extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.off = Math.round(this.n('offset', 0, -16, 16)); this.pat = this.s('pattern', 'oxxx'); this.h = this.n('height', 2.5, 0.5, 8); this.k = 0; }
  step(dt) { const b = this.beats(this.off), n = Math.floor(b + 1e-9), open = patAt(this.pat, n) === 'o'; this.k = clamp(this.k + (open ? dt * 10 : -dt * 14), 0, 1); if (this.refs.bars) this.refs.bars.position.y = -this.k * (this.h - 0.05); this.setCol(3, this.k < 0.6); if (open !== this._o) { this._o = open; this.sfx(open ? 'switch' : 'slam', { pitch: 1.4, volume: 0.25 }); } }
}
class BeatConveyor extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.off = Math.round(this.n('offset', 0, -16, 16)); this.v = this.n('speed', 3, 0.5, 12); this.per = Math.max(1, Math.round(this.n('beats', 4, 1, 32))); this.L = this.n('length', 6, 1, 32); this.dirv = 0; this.scroll = 0; }
  step(dt) {
    const b = this.beats(this.off), dir = mod(Math.floor(b / this.per), 2) ? -1 : 1;
    if (dir !== this.dirv) { this.dirv = dir; const h = this.handle(0); if (h?.flags) { h.flags.conveyor = [0, this.v * dir]; try { this.ctx.world?._refreshOwner?.(this); } catch (e) { /* ignore */ } } this.sfx('switch', { pitch: 0.8, volume: 0.25 }); }
    this.scroll += dt * this.v * dir; const C = this.refs.chev || []; C.forEach((c, i) => { c.position.z = -this.L / 2 + mod(this.scroll + (i + 0.5) * this.L / C.length, this.L); c.rotation.y = dir > 0 ? 0 : Math.PI; });
  }
}
// ---- flip
class FlipPanel extends ChPart {
  constructor(part, ctx, K, kind) { super(part, ctx, K); this.kind = kind; this.defPeriod = 4; this.wd = this.n('width', 2, 0.5, 8); this.d = this.n('depth', kind === 'bridge' ? 1.6 : 2, 0.5, 8); this.cnt = kind === 'bridge' ? Math.round(this.n('count', 5, 2, 24)) : 1; this.wave = this.n('wave', 0.15, 0, 0.5); this.warnT = this.n('warn', 0.4, 0, 1.5); this.ang = []; this.flipped = this.s('start', 'safe') === 'spikes'; this.cur = this.flipped ? Math.PI : 0; }
  angAt(T) { const c = mod(T, this.P), half = this.P / 2, ft = Math.min(0.3, half * 0.4); if (c < half - ft) return 0; if (c < half) return Math.PI * sm((c - (half - ft)) / ft); if (c < this.P - ft) return Math.PI; return Math.PI + Math.PI * sm((c - (this.P - ft)) / ft); }
  step(dt) {
    const piv = this.refs.pivs || [], T = this.kind === 'jump' ? 0 : this.T();
    if (this.kind === 'jump') { const j = jumpCount(this.ctx); if (this._j == null) this._j = j; if (j !== this._j) { this.flipped = !this.flipped; this._j = j; this.sfx('flip', { pitch: 1.2, volume: 0.3 }); } this.cur += clamp((this.flipped ? Math.PI : 0) - this.cur, -dt * 12, dt * 12); }
    for (let i = 0; i < this.cnt; i++) {
      const a = this.kind === 'jump' ? this.cur : this.angAt(T - i * this.wave * this.P), p = piv[i]; if (p) { p.rotation.z = a; const c = this.kind !== 'jump' ? mod(T - i * this.wave * this.P, this.P) : 0; p.position.x = this.kind !== 'jump' && (Math.abs(c - (this.P / 2 - 0.3 - this.warnT / 2)) < this.warnT / 2 || Math.abs(c - (this.P - 0.3 - this.warnT / 2)) < this.warnT / 2) ? Math.sin(this.t * 60) * 0.02 : 0; }
      const am = mod(a, TAU), flat = am < 0.35 || Math.abs(am - Math.PI) < 0.35 || am > TAU - 0.35, spikesUp = Math.abs(am - Math.PI) < 0.35;
      this.setCol(i, flat);
      if (spikesUp) { const l = this.local(), z = this.kind === 'bridge' ? i * (this.d + 0.1) : 0; if (l && Math.abs(l.x) < this.wd / 2 + 0.1 && Math.abs(l.z - z) < this.d / 2 + 0.1 && l.y > -0.2 && l.y < 0.75) this.hurt(this.w(0, 0.3, z), 1); }
    }
  }
}
class Trapdoor extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 4; this.wd = this.n('width', 2, 0.5, 8); this.d = this.n('depth', 2, 0.5, 8); this.step_ = this.s('trigger', 'timer') === 'step'; this.k = 0; this.stT = -1; }
  step(dt) {
    let open, warn = false;
    if (this.step_) { if (this.stT < 0 && this.onTop(this.wd / 2, this.d / 2, 0.3)) this.stT = 0; if (this.stT >= 0) { this.stT += dt; warn = this.stT < 0.6; open = this.stT >= 0.6 && this.stT < 2.6; if (this.stT > 3.2) this.stT = -1; } else open = false; }
    else { const c = this.u() * this.P, sh = this.n('open', 0.4, 0.05, 0.95) * this.P; open = c >= this.P - sh; warn = !open && c > this.P - sh - this.n('warn', 0.4, 0, 1.5); }
    this.k = clamp(this.k + (open ? dt * 8 : -dt * 3), 0, 1); const piv = this.refs.pivs || [], jit = warn ? Math.sin(this.t * 60) * 0.04 : 0;
    if (piv[0]) piv[0].rotation.z = this.k * (Math.PI / 2) * 0.95 + jit; if (piv[1]) piv[1].rotation.z = -this.k * (Math.PI / 2) * 0.95 - jit;
    this.setCol(0, this.k < 0.25); if (open && !this._o) this.sfx('door', { pitch: 1.3 }); this._o = open;
  }
}
class FlipWall extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 4; this.k = 0; }
  step(dt) { const c = this.u() * this.P, sh = this.n('open', 0.5, 0.05, 0.95) * this.P, open = c < sh; this.k = clamp(this.k + (open ? dt * 3 : -dt * 3), 0, 1); const p = this.refs.pivs?.[0]; if (p) p.rotation.y = this.k * Math.PI / 2; this.setCol(1, this.k < 0.5); if (open !== this._o) { this._o = open; this.sfx('door', { pitch: 1.1, volume: 0.4 }); } }
}
// ---- course platforms
class CountdownPlat extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.state = 'idle'; this.left = 0; this.y = 0; this.vy = 0; this.back = 0; }
  step(dt) {
    const d = this.refs.digit, body = this.refs.body, N = Math.round(this.n('count', 3, 1, 9));
    if (this.state === 'idle') { if (d) d.set?.(String(N), '#ffffff'); if (this.onTop(this.n('width', 3) / 2, this.n('depth', 3) / 2, 0.5)) { this.state = 'count'; this.left = N; } }
    else if (this.state === 'count') { const before = Math.ceil(this.left); this.left -= dt; const now = Math.ceil(this.left); if (d) d.set?.(String(Math.max(0, now)), now <= 1 ? '#ff6a6a' : '#ffffff'); if (now !== before) this.sfx('blip', { pitch: 1 + (N - now) * 0.15, volume: 0.3 }); if (this.left <= 0) { this.state = 'fall'; this.vy = 0; this.sfx('crumble'); } }
    else if (this.state === 'fall') { this.vy -= 25 * dt; this.y += this.vy * dt; if (this.y < -1.2) this.setCol(0, false); if (this.y < -30) { this.state = 'gone'; this.back = this.n('respawn', 3, 0.5, 30); if (body) body.visible = false; } }
    else if (this.state === 'gone') { this.back -= dt; if (this.back <= 0) { this.state = 'idle'; this.y = 0; if (body) body.visible = true; this.setCol(0, true); this.burst('sparkle', this.w(0, 0.4, 0), { count: 10 }); } }
    if (body) body.position.y = this.y; this.moveCol(0, null, this.y, null);
  }
}
class ShrinkPlat extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 4; this.R = this.n('radius', 1.6, 0.5, 8); this.k = 1; }
  step() {
    const g = this.n('gone', 0.25, 0, 0.8), c = this.u(), sh = (1 - g) / 2; let k; if (c < sh * 0.5) k = 1; else if (c < sh) k = 1 - sm((c - sh * 0.5) / (sh * 0.5)); else if (c < sh + g) k = 0; else k = sm((c - sh - g) / (1 - sh - g));
    const body = this.refs.body; if (body) { body.scale.set(Math.max(0.001, k), 1, Math.max(0.001, k)); body.visible = k > 0.02; }
    if (Math.abs(k - this.k) > 0.01 || (k === 0) !== (this.k === 0)) { this.k = k; const d = this.colliderDescs?.[0]; if (d) d.radius = Math.max(0.05, this.R * k); this.setCol(0, k > 0.08); try { this.ctx.world?._refreshOwner?.(this); } catch (e) { /* ignore */ } }
  }
}
class BlinkPlat extends SolidToggle {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 0.75; this.pat = this.s('pattern', '1100').replace(/[^01xo.]/g, '') || '10'; }
  step() { const T = this.T(), k = Math.floor(T / this.P), f = T - k * this.P, on = (n) => '1x'.includes(patAt(this.pat, n)), s = on(k); this.apply(0, s, s && !on(k + 1) && f > this.P - this.n('warn', 0.4, 0, 1.5) && Math.sin(this.t * 40) > 0, 0); }
}
class JumpBlock extends SolidToggle {
  constructor(part, ctx, K, red) { super(part, ctx, K); this.red = red; }
  step() { const j = jumpCount(this.ctx), even = j % 2 === 0, solid = this.red ? even : !even; if (solid !== this._s) { if (this._s != null) this.sfx('switch', { pitch: this.red ? 1.2 : 0.9, volume: 0.2 }); this._s = solid; } this.apply(0, solid, false, 0); }
}
class DashPanel extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.cool = 0; }
  step(dt) {
    this.cool -= dt; const A = this.refs.arrows || []; A.forEach((a, i) => { a.position.y = 0.02 + (mod(this.t * 2 - i * 0.33, 1) < 0.3 ? 0.02 : 0); });
    const l = this.local(), p = getPlayer(this.ctx), L = this.n('length', 2, 1, 8);
    if (this.cool <= 0 && l && p && Math.abs(l.x) < this.n('width', 2, 0.5, 8) / 2 && l.z > 0 && l.z < L && l.y > -0.3 && l.y < 0.6) { this.cool = 0.4; const d = toWorld(this, _a.set(0, 0, 1), _a).sub(this.pos), v = this.n('speed', 16, 4, 40); try { p.launch?.({ x: d.x * v, y: 3.5, z: d.z * v }, { lockMs: 220 }); } catch (e) { /* ignore */ } this.sfx('dash', { pitch: 1.2 }); this.burst('sparkle', p.pos.clone(), { count: 8, color: 0xffb000 }); }
  }
}
class LaunchPad extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.cool = 0; }
  step(dt) {
    this.cool -= dt; const p = getPlayer(this.ctx), top = this.refs.top; if (top) top.rotation.x = -0.25 + (this.cool > 0.6 ? 0.25 : 0);
    if (!p || this.cool > 0 || !this.onTop(this.n('width', 2) / 2, this.n('depth', 2) / 2, 0.3)) return;
    const D = this.n('distance', 10, 1, 80), rise = this.n('rise', 0, -40, 40), apex = this.n('apex', 4, 0.5, 40), H = apex + Math.max(0, rise), vy = bounceVy(p, H), g = vy * vy / (2 * H);
    const tUp = vy / g, tDn = Math.sqrt(Math.max(0, 2 * (H - rise) / g)), Tt = tUp + tDn, vh = D / Tt, d = toWorld(this, _a.set(0, 0, 1), _a).sub(this.pos);
    try { p.launch?.({ x: d.x * vh, y: vy, z: d.z * vh }, { lockMs: Math.round(Tt * 1000) }); } catch (e) { /* ignore */ } this.cool = 1; this.sfx('spring', { pitch: 0.9 }); this.burst('star', this.w(0, 0.4, 0), { count: 10 }); this.fire('launched');
    void arcY;
  }
}
class BounceBlock extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.sq = 0; this.cool = 0; }
  step(dt) { this.cool -= dt; const p = getPlayer(this.ctx); if (p && this.cool <= 0 && this.onTop(this.n('width', 2) / 2, this.n('depth', 2) / 2, 1)) { try { p.bounce?.(bounceVy(p, this.n('height', 5, 1, 30))); } catch (e) { /* ignore */ } this.cool = 0.2; this.sq = 1; this.sfx('boing'); } this.sq = Math.max(0, this.sq - dt * 5); if (this.refs.body) this.refs.body.scale.y = 1 - this.sq * 0.25; }
}
class PuffCloud extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.on = 0; this.gone = 0; }
  step(dt) {
    const body = this.refs.body;
    if (this.gone > 0) { this.gone -= dt; if (this.gone <= 0) { if (body) body.visible = true; this.setCol(0, true); this.on = 0; this.burst('poof', this.w(0, 0.4, 0), { count: 6 }); } return; }
    if (this.onTop(this.n('width', 3) / 2, this.n('depth', 3) / 2, 0.55)) this.on += dt; else this.on = Math.max(0, this.on - dt * 0.5);
    if (body) { const k = this.on / this.n('life', 1.5, 0.2, 20); body.scale.setScalar(1 - k * 0.15); body.position.x = k > 0.6 ? Math.sin(this.t * 40) * 0.05 : 0; }
    if (this.on >= this.n('life', 1.5, 0.2, 20)) { this.gone = this.n('respawn', 3, 0.5, 30); if (body) body.visible = false; this.setCol(0, false); this.sfx('poof'); this.burst('poof', this.w(0, 0.4, 0), { count: 14 }); }
  }
}
class SpikeTrap extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 3; }
  step() {
    const c = this.u() * this.P, upT = this.n('up', 0.4, 0.05, 1) * this.P, up = c >= this.P - upT, warn = !up && c > this.P - upT - this.n('warn', 0.4, 0, 1.5), s = this.refs.spikes;
    if (s) s.position.y = up ? Math.min(0, -0.5 + (c - (this.P - upT)) * 8) : warn ? -0.36 : -0.5; if (up && !this._up) this.sfx('stab', { pitch: 1.2, volume: 0.35 }); this._up = up;
    if (up) { const l = this.local(); if (l && Math.abs(l.x) < this.n('width', 2) / 2 + 0.1 && Math.abs(l.z) < this.n('depth', 2) / 2 + 0.1 && l.y > -0.2 && l.y < 0.8) this.hurt(this.w(0, 0.3, 0), 1); }
  }
}
class DropBlock extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.state = 'idle'; this.y = 0; this.vy = 0; this.tt = 0; }
  step(dt) {
    const body = this.refs.body;
    if (this.state === 'idle' && this.onTop(this.n('width', 2) / 2, this.n('depth', 2) / 2, 0.6)) { this.state = 'shake'; this.tt = this.n('delay', 0.5, 0, 5); this.sfx('rumble', { volume: 0.3 }); }
    else if (this.state === 'shake') { this.tt -= dt; if (body) body.position.x = Math.sin(this.t * 60) * 0.05; if (this.tt <= 0) { this.state = 'fall'; this.vy = 0; if (body) body.position.x = 0; } }
    else if (this.state === 'fall') { this.vy -= 20 * dt; this.y += this.vy * dt; if (this.y < -25) { this.state = 'gone'; this.tt = this.n('respawn', 4, 0.5, 30); if (body) body.visible = false; this.setCol(0, false); } }
    else if (this.state === 'gone') { this.tt -= dt; if (this.tt <= 0) { this.state = 'idle'; this.y = 0; if (body) body.visible = true; this.setCol(0, true); this.burst('poof', this.w(0, 0.3, 0), { count: 8 }); } }
    if (body) body.position.y = this.y; this.moveCol(0, null, this.y, null);
  }
}
class GustGate extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 3; this.L = this.n('length', 6, 1, 32); this.h = this.n('height', 3, 1, 12); this.d = this.n('depth', 3, 0.5, 16); this.k = 0; }
  step(dt) {
    const c = this.u() * this.P, on = c < this.n('on', 0.5, 0.05, 1) * this.P; this.k = clamp(this.k + (on ? dt * 4 : -dt * 2), 0, 1);
    if (this.refs.fan) this.refs.fan.rotation.x += dt * (4 + this.k * 30); (this.refs.streaks || []).forEach((s, i) => { s.visible = this.k > 0.3; s.position.x = 1 + mod(this.t * 10 * this.k + (i * this.L) / 5, this.L); });
    if (on !== this._o) { this._o = on; if (on) this.sfx('whoosh', { volume: 0.4 }); }
    if (this.k > 0.05) { const l = this.local(), p = getPlayer(this.ctx); if (l && p && l.x > -0.2 && l.x < this.L && l.y > -1 && l.y < this.h && Math.abs(l.z) < this.d / 2) { const d = toWorld(this, _a.set(1, 0, 0), _a).sub(this.pos), v = this.n('push', 7, 1, 30) * this.k * (1 - 0.5 * l.x / this.L); try { p.addExternalVelocity?.({ x: d.x * v, y: 0, z: d.z * v }); } catch (e) { /* ignore */ } } }
  }
}
class Turntable extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 8; this.mode = this.s('dir', 'ccw'); }
  step(dt) { const T = this.T(), w = TAU / this.P; let dir = this.mode === 'cw' ? -1 : 1; if (this.mode === 'reverse') dir = mod(Math.floor(T / this.P), 2) ? -1 : 1; const r = this.clock.running ? this.clock.k : 0; this.yaw += dir * w * dt * r; }
}
class SwingPlat extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 4; this.L = this.n('length', 4, 1, 16); this.A = this.n('angle', 45, 5, 80) * DEG; this.pv = this.L + 1.3; this.step(); }
  step() { const a = this.A * Math.cos(TAU * this.u()), y = this.pv - Math.cos(a) * this.L - 0.3, z = -Math.sin(a) * this.L; if (this.refs.piv) this.refs.piv.rotation.x = a; if (this.refs.body) { this.refs.body.position.set(0, y, z); } this.moveCol(0, null, y, z); }
}
class BumperPost extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.cool = 0; this.sq = 0; }
  step(dt) {
    this.cool -= dt; this.sq = Math.max(0, this.sq - dt * 5); if (this.refs.body) this.refs.body.scale.set(1 + this.sq * 0.15, 1, 1 + this.sq * 0.15);
    const l = this.local(), p = getPlayer(this.ctx), R = this.n('radius', 0.8, 0.3, 4); if (!l || !p || this.cool > 0) return;
    const d = Math.hypot(l.x, l.z); if (d < R + 0.5 && l.y < this.n('height', 1.2, 0.3, 6) && l.y > -1.5) { this.cool = 0.3; this.sq = 1; const k = this.n('push', 12, 2, 40), dx = (p.pos.x - this.pos.x) / Math.max(0.01, Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z)), dz = (p.pos.z - this.pos.z) / Math.max(0.01, Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z)); try { p.launch?.({ x: dx * k, y: 5, z: dz * k }, { lockMs: 250 }); } catch (e) { /* ignore */ } this.sfx('boing', { pitch: 1.5 }); this.burst('star', this.w(0, 0.8, 0), { count: 5 }); }
  }
}
class FireRing extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.R = this.n('radius', 1.5, 0.6, 6); this.cy = this.R + 0.9; }
  step(dt) {
    if (this.refs.ring) this.refs.ring.rotation.z += dt * 1.5; const l = this.local(); if (!l) return;
    const r = Math.hypot(l.x, l.y + 0.8 - this.cy);
    if (Math.abs(l.z) < 0.45 && Math.abs(r - this.R) < 0.42) this.hurt(this.w(l.x, l.y + 0.8, 0), 1);
    if (this.crossed(this.R, this.cy + this.R, true) && r < this.R - 0.3) { this.K.addScore(this.n('points', 200, 0, 10000)); this.pulse(this.s('channel', '')); this.sfx('coin', { pitch: 1.6 }); this.burst('sparkle', this.w(0, this.cy, 0), { count: 12, color: 0xffa000 }); this.fire('ringPass'); }
  }
}
class SideSpring extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.cool = 0; this.out = 0; }
  step(dt) {
    this.cool -= dt; this.out = Math.max(0, this.out - dt * 4); if (this.refs.face) this.refs.face.position.z = 0.05 + this.out * 0.4;
    const l = this.local(), p = getPlayer(this.ctx); if (!l || !p || this.cool > 0) return;
    if (l.z > -0.1 && l.z < 0.75 && Math.abs(l.x) < this.n('width', 2, 0.5, 8) / 2 && l.y < this.n('height', 2, 0.6, 8) && l.y > -1.2) { this.cool = 0.4; this.out = 1; const d = toWorld(this, _a.set(0, 0, 1), _a).sub(this.pos), k = this.n('push', 12, 2, 40); try { p.launch?.({ x: d.x * k, y: this.n('lift', 10, 0, 30), z: d.z * k }, { lockMs: 300 }); } catch (e) { /* ignore */ } this.sfx('spring', { pitch: 1.1 }); }
  }
}
class PistonSteps extends ChPart {
  constructor(part, ctx, K) { super(part, ctx, K); this.defPeriod = 0.35; this.cnt = Math.round(this.n('count', 5, 2, 16)); this.st = this.n('step', 0.8, 0.2, 4); this.sw = this.n('width', 2, 0.6, 8); this.e = new Array(this.cnt).fill(0); }
  step(dt) {
    const hold = Math.max(1, Math.round(this.n('hold', 2, 0, 20) / this.P)), cyc = this.cnt + hold + 1, T = this.T(), k = mod(Math.floor(T / this.P), cyc);
    for (let i = 0; i < this.cnt; i++) { const up = k >= i && k < this.cnt + hold; this.e[i] = clamp(this.e[i] + (up ? dt * 6 : -dt * 3), 0, 1); const H = (i + 1) * this.st, y = 0.12 - H * (1 - this.e[i]), hm = this.refs.heads?.[i]; if (hm) hm.position.y = y; this.moveCol(i, null, y - H - 0.35, null); }
  }
}

// ===================================================================================================================== dispatch
export const CH_CLASSES = {
  ch_start_gate: CourseStart, ch_goal_gate: CourseGoal, ch_goal_flag: GoalFlag, ch_split_gate: SplitGate, ch_record_board: RecordBoard, ch_beat_conductor: BeatConductor,
  ch_course_sign: CourseSign, ch_ghost_lamp: GhostLamp, ch_timer_bell: TimerBell, ch_timer_coin: TimerCoin, ch_gem_ring: GemRing, ch_gem: CourseGem, ch_hoop: Hoop,
  ch_stopwatch: Stopwatch, ch_clock_switch: ClockSwitch, ch_time_gate: TimeGate,
  ch_path_saw: PathSaw, ch_groove_saw: [LineSaw, 'groove'], ch_wall_saw: [LineSaw, 'wall'], ch_giant_saw: [LineSaw, 'giant'], ch_saw_ring: SawRing, ch_saw_pendulum: SawPendulum, ch_hopping_saw: HoppingSaw, ch_saw_arm: SawArm,
  ch_crusher: [Crusher, false], ch_spike_press: [Crusher, true], ch_side_crusher: SideCrusher, ch_clap_walls: ClapWalls, ch_piston_column: PistonColumn, ch_mallet: Mallet,
  ch_laser: Laser, ch_laser_sequence: LaserSequence, ch_laser_sweep: [LaserSweep, false], ch_laser_cross: [LaserSweep, true], ch_laser_scanner: LaserScanner, ch_laser_floor: LaserFloor, ch_tripwire: Tripwire,
  ch_spin_bar: [SpinBar, 'bar'], ch_double_bar: [SpinBar, 'double'], ch_spark_chain: [SpinBar, 'chain'], ch_paddle_sweeper: [SpinBar, 'paddle'], ch_hammer_carousel: [SpinBar, 'hammer'], ch_turnstile: [SpinBar, 'turnstile'],
  ch_seq_block: SeqBlock, ch_seq_row: [SeqRow, false], ch_seq_stair: [SeqRow, true], ch_trail_block: TrailBlock,
  ch_beat_red: [BeatBlock, 'red'], ch_beat_blue: [BeatBlock, 'blue'], ch_beat_yellow: [BeatBlock, 'yellow'], ch_beat_green: [BeatBlock, 'green'],
  ch_beat_spikes: BeatSpikes, ch_beat_pad: BeatPad, ch_beat_lift: BeatLift, ch_beat_flame: BeatFlame, ch_beat_gate: BeatGate, ch_beat_conveyor: BeatConveyor,
  ch_flip_panel: [FlipPanel, 'panel'], ch_flip_jumper: [FlipPanel, 'jump'], ch_flip_bridge: [FlipPanel, 'bridge'], ch_trapdoor: Trapdoor, ch_flip_wall: FlipWall,
  ch_countdown_plat: CountdownPlat, ch_shrink_plat: ShrinkPlat, ch_blink_plat: BlinkPlat, ch_jump_block_red: [JumpBlock, true], ch_jump_block_blue: [JumpBlock, false],
  ch_dash_panel: DashPanel, ch_launch_pad: LaunchPad, ch_bounce_block: BounceBlock, ch_puff_cloud: PuffCloud, ch_spike_trap: SpikeTrap, ch_drop_block: DropBlock,
  ch_gust_gate: GustGate, ch_turntable: Turntable, ch_swing_plat: SwingPlat, ch_bumper_post: BumperPost, ch_fire_ring: FireRing, ch_side_spring: SideSpring, ch_piston_steps: PistonSteps,
};
export function createPart(part, ctx, K) {
  const c = CH_CLASSES[part?.type]; if (!c) return undefined;
  return Array.isArray(c) ? new c[0](part, ctx, K, c[1]) : new c(part, ctx, K);
}
