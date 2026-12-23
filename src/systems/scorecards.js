// W6-03 "Lanes, strokes and frames": scorecard rules for ten-frame bowling and stroke golf, plus the per-play hub.
// New file (Wave 6, new-files-only). Parts live in franchises/_base/w6_scorecards.js; the overlay is ui/hud/scorecard.js.
//
// Pure scoring (node-safe, no DOM):
//   new BowlingGame() -> { rolls, frame (0..9), ball, standing, done, roll(n) -> {n, result, reset, frameDone, done}, card() }
//     result: 'strike' | 'spare' | 'gutter' | 'open' | 'hit'   reset: the next ball gets a full rack
//   scoreBowling(rolls) -> { frames: [{marks: ['X','/','-','7',..], score (running total | null)}], total }
//   golfName(strokes, par) -> 'Hole in one!' | 'Albatross' | 'Eagle' | 'Birdie' | 'Par' | 'Bogey' | 'Double bogey' | '+N'
//
// Runtime hub: scorecards(ctx) -> Hub (one per play ctx; created by the first scorecard part, torn down when the last one
// is disposed). Parts call hub.attach(entity) / hub.detach(entity). The hub registers ONE system (phase 'post') that runs
// golf ball tracking (stroke counting, out of bounds, max strokes), the putter charge + aim arrow, and drives the overlay.
//   Bowling: hub.bowlRoll(lane, pins) -> roll info (lane owns its BowlingGame; the overlay shows the last active lane).
//   Golf:    hub.addTee(tee) / hub.addFlag(flag); hub.startHole(n) / hub.sink(flag, ball) / hub.stroke(ball);
//            the putter (weapon sc_putter) calls hub.beginCharge(); the system releases on attack-up.
// Events: ctx.events 'scorecard' {mode:'bowling'|'golf', ...snapshot} on every change; 'golfSink' {hole, par, strokes,
//   name}; 'bowlRoll' {pins, result, frame, total}. Objectives: report('bowling', {tag: strike|spare|game}) and
//   report('golf', {tag: sink|birdie|ace|course}). Best scores persist in localStorage 'toybox.scorecards.v1'.
import { strikeBtn } from '../input/strike.js';
import * as THREE from 'three';
import { scorecardUI } from '../ui/hud/scorecard.js';
import { rewindKeep } from '../play/rewindOrder.js';

// ------------------------------------------------------------------ bowling rules
export function scoreBowling(rolls) {
  const frames = []; let i = 0, run = 0, broken = false;
  const m = (n) => (n === 0 ? '-' : String(n));
  for (let f = 0; f < 10; f++) {
    const fr = { marks: [], score: null }; let pts;
    if (f < 9) {
      const a = rolls[i];
      if (a !== undefined) {
        if (a === 10) { fr.marks = ['X']; const b = rolls[i + 1], c = rolls[i + 2]; if (c !== undefined) pts = 10 + b + c; i += 1; }
        else {
          fr.marks = [m(a)]; const b = rolls[i + 1];
          if (b !== undefined) { if (a + b >= 10) { fr.marks.push('/'); const c = rolls[i + 2]; if (c !== undefined) pts = 10 + c; } else { fr.marks.push(m(b)); pts = a + b; } i += 2; }
          else i += 1;
        }
      }
    } else {
      const r = rolls.slice(i, i + 3);
      let fresh = true, prev = 0;
      for (let k = 0; k < r.length; k++) {
        const n = r[k];
        if (fresh) { fr.marks.push(n === 10 ? 'X' : m(n)); fresh = n === 10; prev = n === 10 ? 0 : n; }
        else { fr.marks.push(prev + n >= 10 ? '/' : m(n)); fresh = prev + n >= 10; prev = 0; }
      }
      const done = r.length === 3 || (r.length === 2 && r[0] + r[1] < 10);
      if (done) pts = r.reduce((s, x) => s + x, 0);
    }
    if (pts !== undefined && !broken) { run += pts; fr.score = run; } else broken = true;
    frames.push(fr);
  }
  return { frames, total: run };
}

export class BowlingGame {
  constructor() { this.rolls = []; this.frame = 0; this.ball = 0; this.standing = 10; this.done = false; this.firstStrike = false; }
  roll(pins) {
    if (this.done) return { n: 0, result: 'over', reset: true, frameDone: true, done: true };
    const fresh = this.standing === 10;
    const n = Math.max(0, Math.min(this.standing, pins | 0));
    this.rolls.push(n); this.standing -= n;
    const cleared = this.standing === 0;
    const result = cleared ? (fresh ? 'strike' : 'spare') : n === 0 ? 'gutter' : this.ball > 0 ? 'open' : 'hit';
    let reset = false, frameDone = false;
    if (this.frame < 9) {
      if (cleared || this.ball === 1) { frameDone = true; reset = true; this.frame++; this.ball = 0; this.standing = 10; }
      else this.ball = 1;
    } else {
      if (this.ball === 0) { if (cleared) { reset = true; this.standing = 10; } this.ball = 1; }
      else if (this.ball === 1) {
        const bonus = this.rolls[this.rolls.length - 2] === 10 || cleared; // strike on ball 1, or a spare
        if (cleared) { reset = true; this.standing = 10; }
        if (bonus) this.ball = 2; else { this.done = true; frameDone = true; reset = true; }
      } else { this.done = true; frameDone = true; reset = true; }
    }
    return { n, result, reset, frameDone, done: this.done };
  }
  card() { const s = scoreBowling(this.rolls); return { frames: s.frames, total: s.total, frame: this.frame, ball: this.ball, standing: this.standing, done: this.done }; }
}

// ------------------------------------------------------------------ golf rules
export function golfName(strokes, par) {
  if (strokes === 1) return 'Hole in one!';
  const d = strokes - par;
  return d <= -3 ? 'Albatross!' : d === -2 ? 'Eagle!' : d === -1 ? 'Birdie!' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double bogey' : '+' + d;
}

// ------------------------------------------------------------------ best scores
const KEY = 'toybox.scorecards.v1';
function loadBest() { try { const s = globalThis.localStorage?.getItem(KEY); const o = s ? JSON.parse(s) : null; return o && typeof o === 'object' ? { bowl: +o.bowl || 0, golf: o.golf && typeof o.golf === 'object' ? o.golf : {} } : { bowl: 0, golf: {} }; } catch (e) { return { bowl: 0, golf: {} }; } }
function saveBest(b) { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(b)); } catch (e) {} }

// ------------------------------------------------------------------ hub
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const play = (ctx, n, pos, o) => safe(() => ctx.audio?.play(n, { pos, ...(o || {}) }));
const fx = (ctx, k, pos, o) => safe(() => ctx.particles?.burst(k, pos, o || {}));
const PUTTER = 'sc_putter';
export const isGolfBall = (e) => !!(e && e.isProp && e.alive !== false && (e.rec?.golf || e.rec?.tags?.includes?.('golf')));

export function scorecards(ctx) {
  let h = ctx._scorecards;
  if (!h || h.ctx !== ctx || h.dead) h = ctx._scorecards = new Hub(ctx);
  return h;
}

class Hub {
  constructor(ctx) {
    this.ctx = ctx; this.users = new Set(); this.unreg = null; this.dead = false; this.ui = null; this.mode = null; this.best = ctx.save?.active ? (ctx.save.data.scorecardBest ||= {bowl:0,golf:{}}) : loadBest(); rewindKeep(this.best);
    // bowling
    this.lane = null;
    // golf
    this.tees = new Map(); this.flags = new Map(); this.course = 'Mini Links';
    this.card = new Map(); // hole -> {par, strokes}
    this.hole = null; this.strokes = 0; this.ball = null; this.moving = false; this.rest = new THREE.Vector3(); this.restOk = false;
    this.pending = null; // {t, fn}
    this.charge = null; this.arrow = null; this.marker = null; this.nearT = 0; this.sig = '';
  }
  attach(ent) {
    this.users.add(ent);
    if (!this.unreg && this.ctx.registerSystem) this.unreg = this.ctx.registerSystem(this, { phase: 'post', name: 'scorecards' });
  }
  detach(ent) {
    this.users.delete(ent);
    if (ent && this.tees.get(ent.hole) === ent) this.tees.delete(ent.hole);
    if (ent && this.flags.get(ent.hole) === ent) this.flags.delete(ent.hole);
    if (this.lane === ent) this.lane = null;
    if (!this.users.size) this.dispose();
  }
  dispose() {
    if (this.dead) return; this.dead = true;
    safe(() => this.unreg?.()); this.unreg = null;
    for (const o of [this.arrow, this.marker]) if (o) { o.parent?.remove(o); o.traverse((m) => { if (m.isMesh) { m.geometry?.dispose?.(); } }); }
    this.arrow = this.marker = null;
    safe(() => this.ui?.hide());
    if (this.ctx._scorecards === this) this.ctx._scorecards = null;
  }
  get UI() { return (this.ui ||= scorecardUI()); }
  emit(name, data) { safe(() => this.ctx.events?.emit(name, data)); }
  report(kind, tag) { safe(() => this.ctx.objectives?.report?.(kind, { tag, n: 1 })); }
  toast(t) { safe(() => this.ctx.game?.toast?.(t)); }

  // ---------------- bowling
  bowlRoll(lane, pins) {
    const g = lane.game; const prevFrame = g.frame;
    const r = g.roll(pins); this.lane = lane; this.mode = 'bowling';
    const c = g.card();
    const big = { strike: ['STRIKE!', '#ffd23f'], spare: ['SPARE!', '#52d0ff'], gutter: ['Gutter ball', '#9aa3b8'] }[r.result];
    if (r.done) {
      const isBest = c.total > (this.best.bowl || 0);
      if (isBest) { this.best.bowl = c.total; if (this.ctx.save?.active) this.ctx.save.commit(); else saveBest(this.best); }
      this.UI.pop(big ? big[0] : `${r.n} pin${r.n === 1 ? '' : 's'}`, 'Game over: ' + c.total + (isBest ? '  NEW BEST!' : ''), big ? big[1] : '#ff7ab8');
      this.UI.final({ mode: 'bowling', title: lane.title || 'Bowling', card: c, best: this.best.bowl, isBest });
      this.report('bowling', 'game'); if (c.total >= 300) this.toast('PERFECT GAME!');
    } else if (big) this.UI.pop(big[0], r.result === 'gutter' ? 'Frame ' + (prevFrame + 1) : '', big[1]);
    else this.UI.pop(`${r.n} pin${r.n === 1 ? '' : 's'}`, r.result === 'open' ? `Frame ${prevFrame + 1}: ${c.frames[prevFrame]?.score ?? ''}` : 'Pick up the spare!', '#ff7ab8');
    if (r.result === 'strike' || r.result === 'spare') this.report('bowling', r.result);
    this.emit('bowlRoll', { pins: r.n, result: r.result, frame: prevFrame + 1, total: c.total });
    this.refresh(true);
    return r;
  }

  // ---------------- golf registry
  addTee(t) { this.tees.set(t.hole, t); if (t.course) this.course = t.course; }
  addFlag(f) { this.flags.set(f.hole, f); const e = this.card.get(f.hole); if (!e) this.card.set(f.hole, { par: f.par, strokes: null }); else e.par = f.par; }
  holes() { const s = new Set([...this.tees.keys(), ...this.flags.keys()]); return [...s].sort((a, b) => a - b); }
  parOf(n) { return this.flags.get(n)?.par ?? this.card.get(n)?.par ?? 3; }
  maxStrokes(n) { return this.parOf(n) + 5; }

  startHole(n, opts = {}) {
    const tee = this.tees.get(n); if (!tee) return false;
    if (this.ball && this.ball.alive !== false) safe(() => this.ctx.despawn(this.ball));
    const p = tee.world(0, 0.12, 0);
    this.ball = safe(() => this.ctx.spawn(tee.ballType, { pos: [p.x, p.y, p.z], props: {} })) || null;
    if (this.ball) { this.ball.home = p.clone(); this.ball.scHub = this; }
    if (!this.card.has(n)) this.card.set(n, { par: this.parOf(n), strokes: null });
    this.hole = n; this.strokes = 0; this.moving = false; this.rest.copy(p); this.restOk = true; this.mode = 'golf'; this.charge = null;
    const eq = this.ctx.equipment;
    if (eq && !eq.has?.(PUTTER)) safe(() => eq.give(PUTTER)); else if (eq && eq.active !== PUTTER) { const i = eq.list?.indexOf?.(PUTTER); if (i >= 0) safe(() => eq.select(i)); }
    this.UI.pop(`Hole ${n}`, `Par ${this.parOf(n)}`, '#52d06a', 1.6);
    play(this.ctx, 'checkpoint', p);
    this.refresh(true);
    return true;
  }
  stroke(ball) {
    if (ball !== this.ball || this.hole == null) return;
    this.strokes++; this.refresh(true);
  }
  sink(flag, ball) {
    if (ball !== this.ball || this.hole == null || this.pending) return false;
    const n = this.hole, par = this.parOf(n), s = Math.max(1, this.strokes);
    this.card.set(n, { par, strokes: s });
    const name = golfName(s, par), d = s - par;
    const col = s === 1 ? '#ffd23f' : d < 0 ? '#52d06a' : d === 0 ? '#52d0ff' : '#ff9a2e';
    this.UI.pop(name, `${s} stroke${s === 1 ? '' : 's'} on a par ${par}`, col, 2.2);
    const c = flag.world(0, 0.6, 0);
    fx(this.ctx, 'confetti', c, { count: d < 0 ? 60 : 30 }); if (d < 0) fx(this.ctx, 'star', c, { count: 14 });
    play(this.ctx, d < 0 ? 'win' : 'cheer', c, { volume: 0.7 });
    this.report('golf', 'sink'); if (d < 0) this.report('golf', 'birdie'); if (s === 1) this.report('golf', 'ace');
    this.emit('golfSink', { hole: n, par, strokes: s, name });
    this.hole = null; this.ball = null; this.charge = null; this.refresh(true);
    this.pending = { t: 2.4, fn: () => this.advance(flag, n) };
    return true;
  }
  pickUp() { // max strokes: record par + 5 and move on
    const n = this.hole; if (n == null || this.pending) return;
    const par = this.parOf(n), s = this.maxStrokes(n);
    this.card.set(n, { par, strokes: s });
    this.UI.pop('Pick up!', `Max ${s} strokes on hole ${n}`, '#ff9a2e', 2);
    if (this.ball) safe(() => this.ctx.despawn(this.ball));
    this.hole = null; this.ball = null; this.refresh(true);
    this.pending = { t: 2.0, fn: () => this.advance(this.flags.get(n), n) };
  }
  advance(flag, n) {
    const next = flag?.next > 0 ? flag.next : n + 1;
    const tee = this.tees.get(next);
    const played = this.holes().filter((h) => this.card.get(h)?.strokes != null).length;
    if (tee && next !== n && !(this.card.get(next)?.strokes != null && played >= this.holes().length)) {
      const p = this.ctx.player; const yaw = tee.yaw;
      const at = tee.world(0, 0.4, -1.6);
      safe(() => p?.teleport?.(at, yaw));
      fx(this.ctx, 'sparkle', at, { count: 16 }); play(this.ctx, 'whoosh', at);
      this.startHole(next);
    } else this.finishCourse();
  }
  finishCourse() {
    const rows = this.cardRows(); const total = rows.reduce((s, r) => s + (r.strokes ?? 0), 0), par = rows.reduce((s, r) => s + (r.strokes != null ? r.par : 0), 0);
    const all = rows.every((r) => r.strokes != null);
    const key = this.course + ':' + rows.length; const prev = +this.best.golf[key] || 0;
    const isBest = all && (!prev || total < prev);
    if (isBest) { this.best.golf[key] = total; if (this.ctx.save?.active) this.ctx.save.commit(); else saveBest(this.best); }
    this.UI.final({ mode: 'golf', title: this.course, rows, total, par, best: isBest ? total : prev || null, isBest, complete: all });
    this.UI.pop(all ? 'Course complete!' : 'Round over', `${total} strokes (${fmtPar(total - par)})`, '#ffd23f', 3);
    if (all) { this.report('golf', 'course'); play(this.ctx, 'win', this.ctx.player?.pos); }
    this.refresh(true);
  }
  resetRound() { for (const e of this.card.values()) e.strokes = null; }
  roundDone() { const r = this.cardRows(); return r.length > 0 && r.every((x) => x.strokes != null); }

  cardRows() { return this.holes().map((n) => ({ hole: n, par: this.parOf(n), strokes: this.card.get(n)?.strokes ?? null })); }
  snapshot() {
    if (this.mode === 'bowling' && this.lane) { const c = this.lane.game.card(); return { mode: 'bowling', title: this.lane.title || 'Bowling', ...c, best: this.best.bowl, pins: this.lane.standingMask?.() ?? null }; }
    if (this.mode === 'golf') {
      const rows = this.cardRows(); const tot = rows.reduce((s, r) => s + (r.strokes ?? 0), 0), par = rows.reduce((s, r) => s + (r.strokes != null ? r.par : 0), 0);
      return { mode: 'golf', title: this.course, rows, hole: this.hole, par: this.hole != null ? this.parOf(this.hole) : null, strokes: this.strokes, max: this.hole != null ? this.maxStrokes(this.hole) : null, total: tot, toPar: tot - par };
    }
    return null;
  }
  refresh(force) {
    const s = this.snapshot(); if (!s) return;
    const sig = JSON.stringify(s); if (!force && sig === this.sig) return; this.sig = sig;
    this.UI.render(s); this.emit('scorecard', s);
  }

  // ---------------- putter
  beginCharge() {
    if (this.charge || this.pending) return;
    const p = this.ctx.player; if (!p) return;
    const ball = this.nearestBall(p, 2.4);
    if (!ball) { this.toast('Walk up to your golf ball, then hold attack to putt'); return; }
    const dx = ball.pos.x - p.pos.x, dz = ball.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    const yaw = d > 0.25 ? Math.atan2(dx, dz) : p.yaw;
    this.charge = { t: 0, yaw, ball, pw: 0 };
    play(this.ctx, 'blip', ball.pos, { pitch: 0.8 });
  }
  nearestBall(p, r) {
    let best = null, bd = r;
    if (this.ball && this.ball.alive !== false && !this.ball.carriedBy) { const d = this.ball.pos.distanceTo(p.pos); if (d < bd) { best = this.ball; bd = d; } }
    if (!best) for (const e of safe(() => this.ctx.world.entitiesInRadius(p.pos, r, isGolfBall)) || []) { if (e.carriedBy) continue; const d = e.pos.distanceTo(p.pos); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  release() {
    const c = this.charge; this.charge = null; if (!c) return;
    const b = c.ball; if (!b || b.alive === false || b.carriedBy) return;
    const pw = Number.isFinite(c.pw) ? Math.max(0, Math.min(1, c.pw)) : 0, yaw = Number.isFinite(c.yaw) ? c.yaw : (this.ctx.player?.yaw ?? 0);
    const sp = 1.2 + 12.8 * pw * pw + 2 * pw;
    b.wake?.(); b.body.vel.set(Math.sin(yaw) * sp, 0.4, Math.cos(yaw) * sp); b.body.grounded = false; b.lastTouch = 'player'; b._scPutt = 0.4;
    this.moving = true; this.stroke(b);
    play(this.ctx, 'kick', b.pos, { pitch: 1.6 + pw * 0.4, volume: 0.5 + pw * 0.5 }); fx(this.ctx, 'dust', b.pos, { count: 3 + Math.round(pw * 6) });
    safe(() => this.ctx.player?.model?.throwAnim?.());
  }

  // ---------------- per-substep
  update(dt) {
    const ctx = this.ctx, p = ctx.player;
    if (this.pending) { this.pending.t -= dt; if (this.pending.t <= 0) { const f = this.pending.fn; this.pending = null; safe(f); } }
    // charge
    const c = this.charge;
    if (c) {
      const held = !!strikeBtn(ctx.input)?.held;
      if (!p || p.dead || ctx.borrow?.host || p.isHeldBy?.('glass') || !c.ball || c.ball.alive === false || ctx.equipment?.active !== PUTTER) { this.charge = null; }
      else if (!held) this.release();
      else {
        c.t += dt; const k = (c.t / 1.1) % 2; c.pw = k < 1 ? k : 2 - k; // ping-pong power
        c.yaw -= (ctx.input?.move?.x ?? 0) * dt * 1.4;
        safe(() => p.stun?.(0.12));
        // stand behind the ball, facing the putt
        const bx = c.ball.pos.x - Math.sin(c.yaw) * 0.75, bz = c.ball.pos.z - Math.cos(c.yaw) * 0.75;
        if (Math.hypot(bx - p.pos.x, bz - p.pos.z) < 1.4) { p.pos.x += (bx - p.pos.x) * Math.min(1, dt * 8); p.pos.z += (bz - p.pos.z) * Math.min(1, dt * 8); }
        p.yaw = c.yaw;
      }
    }
    this.drawArrow();
    this.UI.power(this.charge ? this.charge.pw : null);
    // ball tracking
    const b = this.ball;
    if (b && this.hole != null) {
      if (b.alive === false) { this.ball = null; this.startHole(this.hole, { keep: true }); return; }
      if (b._scPutt > 0) b._scPutt -= dt;
      const v = b.body.vel, sp = Math.hypot(v.x, v.z);
      const tee = this.tees.get(this.hole);
      const oob = !b.carriedBy && (b.body.water || (tee && (b.pos.y < tee.pos.y - 3 || b.pos.distanceTo(tee.pos) > 90)));
      if (oob) {
        this.strokes++;
        b.setPose(_a.copy(this.restOk ? this.rest : b.home)); b.body.vel.set(0, 0, 0); b.wake?.(); this.moving = false;
        this.UI.pop('Out of bounds', '+1 stroke', '#ff4d6d', 1.6); play(ctx, 'splash', b.pos); fx(ctx, 'poof', b.pos, { count: 10 });
        this.refresh(true);
      } else if (!this.moving && sp > 0.9 && !(b._scPutt > 0)) {
        // something other than the putter moved it (kick, champ club, spell): counts as a stroke when the player did it
        this.moving = true; if (p && p.pos.distanceTo(b.pos) < 3.5) this.stroke(b);
      } else if (this.moving && sp < 0.12 && (b.body.grounded || b.asleep) && !(b._scPutt > 0)) {
        this.moving = false; this.rest.copy(b.pos); this.restOk = true;
        if (this.strokes >= this.maxStrokes(this.hole)) this.pickUp();
      }
    }
    this.drawMarker(dt);
    this.refresh(false);
  }
  drawArrow() {
    const c = this.charge;
    if (!c) { if (this.arrow) this.arrow.visible = false; return; }
    if (!this.arrow) {
      const kit = this.ctx.kit; if (!kit) return;
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 1).translate(0, 0, 0.5), kit.glow ? kit.glow(0xffffff) : new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 3).rotateX(Math.PI / 2).translate(0, 0, 0.2), shaft.material);
      shaft.name = 'shaft'; head.name = 'head'; g.add(shaft, head);
      this.arrow = g; (this.ctx.root || this.ctx.scene)?.add(g);
    }
    const a = this.arrow, len = 0.5 + c.pw * 3.2;
    a.visible = true; a.position.set(c.ball.pos.x, c.ball.pos.y + 0.06, c.ball.pos.z); a.rotation.set(0, c.yaw, 0);
    const sh = a.getObjectByName('shaft'), hd = a.getObjectByName('head');
    sh.scale.z = len; hd.position.z = len;
    const col = c.pw < 0.5 ? _b.set(0.3 + c.pw * 1.4, 1, 0.35) : _b.set(1, 1 - (c.pw - 0.5) * 1.6, 0.25);
    if (sh.material.color) { if (!a.userData.own) { sh.material = sh.material.clone(); hd.material = sh.material; a.userData.own = true; } sh.material.color.setRGB(col.x, col.y, col.z); }
  }
  drawMarker(dt) {
    const b = this.ball, show = !!(b && this.hole != null && !this.moving && !this.charge);
    if (!show) { if (this.marker) this.marker.visible = false; return; }
    if (!this.marker) {
      const kit = this.ctx.kit; if (!kit) return;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4).rotateX(Math.PI), kit.glow ? kit.glow(0xffd23f) : new THREE.MeshBasicMaterial({ color: 0xffd23f }));
      this.marker = m; (this.ctx.root || this.ctx.scene)?.add(m);
    }
    this.nearT += dt;
    this.marker.visible = true; this.marker.position.set(b.pos.x, b.pos.y + 0.75 + Math.sin(this.nearT * 4) * 0.08, b.pos.z); this.marker.rotation.y += dt * 2;
  }
}
export const fmtPar = (d) => (d === 0 ? 'E' : d > 0 ? '+' + d : String(d));
