// fx_pingpong: the table-tennis match core (headless; the view in mode.js draws it, the HUD in ui/minigames reads it).
//   const g = new PingPongGame({points, bestOf, winBy2, pace, seed, firstServer});
//   g.setController('player', ctrl) / g.setController('rival', new PingPongAI({tier, personality}))
//   g.start(); per frame: g.update(dtSeconds)  (the match runs in real-unit physics at `pace` x real time, fixed 240 Hz steps)
//   human input: g.paddles.player.{mode:'mouse'|'keys', tx, ty, moveX, mods}; g.press('player', mods) on the hit button
//   g.on((type, data) => ...)  events: serve toss hit swing whiff bounce net point game match let
// Paddles live in their own side frame (the hitter at z < 0 facing +z; right hand = -x); the rival's frame is the world
// frame turned 180 degrees about y. Depth (footwork) is automatic for everyone: each paddle steps to where the ball will be at
// the top of its bounce (limited by foot speed). Mouse / AI paddles chase a target (x, y) at a capped speed and hit
// automatically when the ball passes through the paddle (quality = how central). Keys paddles move left / right, their
// height follows the ball, and the hit needs a timed press (quality = timing; early pulls left, late pushes right).
import { TABLE, BALL, DT, makeBall, copyBall, step, simulate, topspinOf } from './physics.js';
import { MatchScore, Rally, other, sideOfZ } from './rules.js';
import { executeShot, serveShot, clamp } from './shots.js';

export const PACE = { slow: 0.5, normal: 0.6, fast: 0.72 };
export const HUMAN = { reachMouse: 0.14, reachKeys: 0.2, maxV: 5.0, keyV: 2.9, keyAcc: 28, foot: 2.6, window: 0.1, serveWindow: 0.18, recover: 0.42 };
export const HOME_Z = -1.75, SERVE_Z = -1.55, TOSS_VY = 2.8, HOLD_Y = 0.2, NEAR_Z = -0.95, OVER_Z = -0.55, FAR_Z = -2.8;
export function mulberry32(a) { a = (a >>> 0) || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// world <-> side frame (the rival's frame is the world turned 180 deg about y: x -> -x, z -> -z, spin likewise)
export function flip(b) { b.p.x = -b.p.x; b.p.z = -b.p.z; b.v.x = -b.v.x; b.v.z = -b.v.z; b.w.x = -b.w.x; b.w.z = -b.w.z; return b; }
export const toSide = (side, b, out = makeBall()) => { copyBall(b, out); out._netT = b._netT || 0; return side === 'rival' ? flip(out) : out; };

export class Paddle {
  constructor(side) {
    this.side = side; this.mode = side === 'player' ? 'keys' : 'ai';
    this.x = 0; this.y = 0.22; this.z = HOME_Z; this.vx = 0; this.vy = 0; this.svx = 0; this.svy = 0;
    this.tx = 0; this.ty = 0.22; this.moveX = 0; this.mods = {}; this.swingAt = -9; this.swingMods = {}; this.pending = null;
    this.reach = HUMAN.reachKeys; this.maxV = HUMAN.maxV; this.foot = HUMAN.foot; this.keyV = HUMAN.keyV; this.swingAnim = 0; this.lastQ = null;
  }
}

export class PingPongGame {
  constructor(o = {}) {
    this.opts = { points: 11, bestOf: 3, winBy2: true, pace: PACE.normal, firstServer: 'player', seed: 0, ...o };
    this.rng = mulberry32(this.opts.seed || ((Math.random() * 2 ** 31) | 0));
    this.score = new MatchScore({ points: this.opts.points, bestOf: this.opts.bestOf, winBy2: this.opts.winBy2, firstServer: this.opts.firstServer });
    this.ball = makeBall(); this.prev = makeBall();
    this.paddles = { player: new Paddle('player'), rival: new Paddle('rival') };
    this.ctrl = { player: null, rival: null };
    this.state = 'idle'; this.t = 0; this.stateT = 0; this.acc = 0; this.rally = new Rally('player');
    this.pred = { player: null, rival: null }; this.subs = []; this.lastPoint = null; this.stats = { points: [], hits: { player: 0, rival: 0 } };
    this.tossT = 0; this.quietT = 0; this.trail = [];
  }
  get pace() { return this.opts.pace; }
  on(fn) { this.subs.push(fn); return () => { const i = this.subs.indexOf(fn); if (i >= 0) this.subs.splice(i, 1); }; }
  emit(type, d = {}) { for (const f of this.subs) { try { f(type, d); } catch (e) { console.error('[pingpong]', e); } } }
  setController(side, c) { this.ctrl[side] = c; c?.attach?.(this, side); }
  start() { this.toServe(); }
  // ---------------------------------------------------------------- loop
  update(dtReal) {
    this.acc += Math.min(0.1, Math.max(0, dtReal)) * this.pace;
    let n = 0; while (this.acc >= DT && n < 60) { this.acc -= DT; this.step(DT); n++; }
  }
  step(dt) {
    this.t += dt; this.stateT += dt;
    for (const s of ['player', 'rival']) { try { this.ctrl[s]?.think?.(this, s, dt); } catch (e) { console.error('[pingpong ctrl]', e); } }
    for (const s of ['player', 'rival']) this.movePaddle(this.paddles[s], dt);
    const st = this.state, b = this.ball;
    if (st === 'serve') { this.holdBall(); return; }
    if (st === 'toss') {
      copyBall(b, this.prev); step(b, dt);
      const s = this.rally.server, bs = toSide(s, b, _s1);
      if (bs.p.y < 0.01) { this.endPoint(this.rally.missedToss()); }
      return;
    }
    if (st === 'idle' || st === 'over') return;
    // rally / point / between: the ball flies on
    copyBall(b, this.prev); const ev = step(b, dt);
    if (st === 'rally') {
      if (ev) this.onBallEvent(ev);
      if (this.state === 'rally') for (const s of ['player', 'rival']) this.contact(this.paddles[s]);
      if (this.state === 'rally') {
        const sp = Math.hypot(b.v.x, b.v.y, b.v.z); this.quietT = sp < 0.4 ? this.quietT + dt : 0;
        if (this.quietT > 1.2 || this.stateT > 30 || b.p.y < TABLE.floorY - 1 || Math.abs(b.p.z) > 8) this.endPoint(this.rally.end(other(this.rally.lastHitter || this.rally.server), 'DEAD BALL'));
      }
    } else if (st === 'point' && this.stateT > 1.25) this.afterPoint();
    else if (st === 'between' && this.stateT > 2.2) this.toServe();
  }
  // ---------------------------------------------------------------- paddles
  movePaddle(P, dt) {
    const x0 = P.x, y0 = P.y, pr = this.pred[P.side], incoming = this.state === 'rally' && this.rally.lastHitter === other(P.side) && pr;
    let tz = this.state === 'serve' || this.state === 'toss' ? (P.side === this.rally.server ? SERVE_Z : HOME_Z) : HOME_Z;
    if (incoming && pr.ok) tz = pr.z;
    P.z += clamp(tz - P.z, -P.foot * dt, P.foot * dt);
    if (P.mode === 'keys') {
      P.vx += clamp(P.moveX * P.keyV - P.vx, -HUMAN.keyAcc * dt, HUMAN.keyAcc * dt); P.x += P.vx * dt;
      const ty = incoming && pr.ok ? pr.y : this.state === 'serve' || this.state === 'toss' ? HOLD_Y + 0.05 : 0.22;
      P.y += clamp(ty - P.y, -P.maxV * 0.7 * dt, P.maxV * 0.7 * dt);
    } else {
      const dx = P.tx - P.x, dy = P.ty - P.y, d = Math.hypot(dx, dy), m = P.maxV * dt;
      if (d > m) { P.x += dx / d * m; P.y += dy / d * m; } else { P.x = P.tx; P.y = P.ty; }
    }
    P.x = clamp(P.x, -1.6, 1.6); P.y = clamp(P.y, -0.15, 0.95);
    if (P.mode === 'keys' && (P.x === -1.6 || P.x === 1.6)) P.vx = 0;
    const vx = (P.x - x0) / dt, vy = (P.y - y0) / dt, k = 1 - Math.exp(-dt / 0.06);
    P.svx += (vx - P.svx) * k; P.svy += (vy - P.svy) * k; P.vxNow = vx; P.vyNow = vy;
    if (P.swingAnim > 0) P.swingAnim -= dt;
    if (P.pending && this.t > P.pending.until) { P.pending = null; this.emit('whiff', { side: P.side, late: true }); }
  }
  holdBall() {
    const s = this.rally.server, P = this.paddles[s], b = this.ball;
    b.p.x = P.x + 0.06; b.p.y = HOLD_Y; b.p.z = SERVE_Z + 0.05; b.v.x = b.v.y = b.v.z = 0; b.w.x = b.w.y = b.w.z = 0;
    if (s === 'rival') flip(b);
    copyBall(b, this.prev);
  }
  // the hit button (keys mode, the serve for everyone, AI / bot swings). mods: {top, back, smash, drop, aim, side, kind}
  press(side, mods = {}) {
    const P = this.paddles[side];
    if (this.state === 'serve' && this.rally.server === side) return this.toss(side);
    if (this.state === 'toss' && this.rally.server === side) return this.strikeServe(side, mods);
    if (this.t - P.swingAt < HUMAN.recover) return false; // a swing needs its recovery: mashing the button is not timing
    P.swingAt = this.t; P.swingMods = { ...mods }; P.swingAnim = 0.22;
    if (this.state === 'rally' && P.pending && this.rally.lastHitter !== side) { // late press for a ball that already passed the plane
      const off = this.t - P.pending.t; P.pending = null;
      return this.hit(P, { offset: off });
    }
    this.emit('swing', { side });
    return false;
  }
  toss(side) {
    if (this.state !== 'serve') return false;
    this.state = 'toss'; this.stateT = 0; this.tossT = this.t;
    const b = this.ball; b.v.y = TOSS_VY; b.v.x = 0; b.v.z = 0;
    this.emit('toss', { side });
    return true;
  }
  // ideal strike: the falling ball passes 12 cm above the hand (the toss rises ~40 cm); below the table top = fault
  get tossIdeal() { const g = BALL.g, d = 0.12; return (TOSS_VY + Math.sqrt(TOSS_VY * TOSS_VY - 2 * g * d)) / g; }
  strikeServe(side, mods = {}) {
    const P = this.paddles[side], off = this.t - this.tossT - this.tossIdeal, W = HUMAN.serveWindow;
    const q = clamp(1 - Math.pow(Math.abs(off) / W, 1.3), 0, 1);
    const ctl = this.ctrl[side]; const stroke = ctl?.serveStroke?.(this, side, mods) || mods;
    const bs = toSide(side, this.ball, _s1);
    const res = serveShot(bs, stroke, { quality: q, rng: this.rng, errMul: ctl?.errMul?.(this, side) ?? 1 });
    copyBall(side === 'rival' ? flip(bs) : bs, this.ball); this.ball._netT = 0;
    this.rally.hit(side); this.state = 'rally'; this.stateT = 0; P.swingAnim = 0.25;
    const label = timingLabel(off, 0.05, 0.11);
    P.lastQ = { q, label, t: this.t };
    this.stats.hits[side]++;
    this.emit('hit', { side, serve: true, kind: res.kind, quality: q, label, offset: off, shots: this.rally.shots });
    this.predictFor(other(side));
    return true;
  }
  // ---------------------------------------------------------------- contact
  contact(P) {
    const side = P.side, R = this.rally;
    if (R.lastHitter === side || !R.lastHitter) return;
    const a = toSide(side, this.prev, _s1), b = toSide(side, this.ball, _s2);
    if (!(b.v.z < 0 && a.p.z > P.z && b.p.z <= P.z)) return;
    const k = (a.p.z - P.z) / Math.max(1e-6, a.p.z - b.p.z), cx = a.p.x + (b.p.x - a.p.x) * k, cy = a.p.y + (b.p.y - a.p.y) * k;
    const dx = cx - P.x, dy = cy - P.y;
    if (P.mode === 'keys') {
      if (Math.abs(dx) > P.reach || Math.abs(dy) > 0.3) { this.emit('miss', { side, dx, dy }); return; }
      const since = this.t - P.swingAt;
      if (since <= HUMAN.window) return this.hit(P, { offset: -since, dx });
      P.pending = { t: this.t, until: this.t + HUMAN.window, dx };
      return;
    }
    const d = Math.hypot(dx, dy);
    if (d > P.reach) { this.emit('miss', { side, dx, dy }); return; }
    return this.hit(P, { dist: d });
  }
  hit(P, o = {}) {
    const side = P.side, b = this.ball, R = this.rally;
    if (this.state !== 'rally' || R.lastHitter === side) return false;
    // rules first (volley / out)
    let wouldLand = true;
    if (R.bounce[side] === 0) { let land = null; simulate(b, { maxT: 2, stopAt: (ev) => { if (ev.type === 'table' || ev.type === 'floor') { land = ev; return true; } return false; } }); wouldLand = !!(land && land.type === 'table' && sideOfZ(land.z) === side); }
    const ballOver = Math.abs(b.p.x) <= TABLE.halfW && Math.abs(b.p.z) <= TABLE.halfL;
    const res = R.hit(side, { ballOver, wouldLand });
    if (res) { this.endPoint(res); return true; }
    // quality
    let q, label;
    if (P.mode === 'keys') {
      const off = o.offset || 0, tq = clamp(1 - Math.pow(Math.abs(off) / HUMAN.window, 1.3), 0, 1), gq = clamp(1 - Math.pow(Math.abs(o.dx || 0) / P.reach, 2.5), 0, 1);
      q = Math.min(tq, gq); label = gq < tq - 0.15 ? 'EDGE' : timingLabel(off, 0.025, 0.055);
    } else {
      const g = clamp(1 - Math.pow((o.dist || 0) / P.reach, 1.6), 0, 1); q = g; label = g > 0.8 ? 'PERFECT' : g > 0.45 ? 'GOOD' : 'EDGE';
    }
    const ctl = this.ctrl[side];
    if (ctl?.quality) q = ctl.quality(this, side, q);
    const bs = toSide(side, b, _s1);
    const stroke = (ctl?.stroke?.(this, side, bs, o)) || strokeFromPaddle(P, o);
    const res2 = executeShot(bs, stroke, { quality: q, rng: this.rng, errMul: ctl?.errMul?.(this, side) ?? 1, spinBlind: !!stroke.spinBlind });
    copyBall(side === 'rival' ? flip(bs) : bs, b); b._netT = 0;
    P.swingAnim = 0.22; P.pending = null; P.lastQ = { q, label, t: this.t, kind: res2.kind };
    this.stats.hits[side]++;
    this.emit('hit', { side, kind: res2.kind, quality: q, label, shots: R.shots, speed: Math.hypot(b.v.x, b.v.y, b.v.z), top: res2.intended.top });
    this.predictFor(other(side)); this.pred[side] = null;
    return true;
  }
  // ---------------------------------------------------------------- ball events / referee
  onBallEvent(ev) {
    const R = this.rally; let res = null;
    if (ev.type === 'table') {
      const s = sideOfZ(ev.z); res = R.table(s);
      if (res && res.why === 'NET!' && Math.abs(ev.z) > 0.5) res.why = 'FAULT!';
      this.emit('bounce', { side: s, x: ev.x, z: ev.z });
    } else if (ev.type === 'net') { R.net(); this.emit('net', { cord: ev.cord }); }
    else if (ev.type === 'floor') { res = R.floor(); this.emit('floor', {}); }
    if (res) return this.endPoint(res);
    // re-plan the receiver after any contact (it sees the real kick now)
    const recv = R.lastHitter ? other(R.lastHitter) : null;
    if (recv) { this.predictFor(recv); this.ctrl[recv]?.onBallEvent?.(this, recv, ev); }
  }
  // where `side` should meet the ball: after its bounce on side's half, at the top of the bounce (or once it is past the
  // end line), never closer to the net than NEAR_Z; a ball that would bounce twice first is met over the table (OVER_Z). pred = {ok, x, y, z, t, bounceZ} in side's frame (ok false: no bounce on my half)
  predictFor(side, ball = this.ball, opts = {}) {
    const bs = toSide(side, ball, _s3); if (opts.noSpin) { bs.w.x = 0; bs.w.y = 0; bs.w.z = 0; }
    let bounced = (this.rally.bounce[side] || 0) > 0 && !opts.fresh, out = null, peakY = -9, peak = null, best = null, n = 0;
    simulate(bs, { maxT: 2.6, stopAt: (ev, s) => {
      if (ev.type === 'table') {
        if (ev.side < 0) { if (bounced) { out = 'double'; return true; } bounced = true; out = null; }
        return false;
      }
      if (ev.type === 'floor') { out = out || 'floor'; return true; }
      return false;
    }, onStep: (s, t) => {
      if (!bounced) return false;
      n++;
      if (s.p.y > peakY && s.p.z <= OVER_Z) { peakY = s.p.y; peak = { x: s.p.x, y: s.p.y, z: s.p.z, t }; } // a short ball: reach in over the table
      if (!best && s.p.z <= NEAR_Z && (s.v.y <= 0 || s.p.z <= -1.5)) best = { x: s.p.x, y: s.p.y, z: s.p.z, t };
      if (best) return true;
      return s.p.z < FAR_Z || s.p.y < -0.25;
    } });
    const r = best || peak;
    const pr = r ? { ok: true, x: r.x, y: Math.max(-0.1, r.y), z: clamp(r.z, FAR_Z, best ? NEAR_Z : OVER_Z), t: r.t, out, short: !best } : { ok: false, out: out || 'out' };
    if (!opts.noStore) this.pred[side] = pr;
    return pr;
  }
  // ---------------------------------------------------------------- points
  endPoint(res) {
    if (!res || this.state === 'point' || this.state === 'between' || this.state === 'over') return;
    this.pred.player = this.pred.rival = null;
    for (const s of ['player', 'rival']) this.paddles[s].pending = null;
    if (res.let) { this.state = 'point'; this.stateT = 0; this.lastPoint = { ...res, let: true }; this.emit('let', res); this._let = true; return; }
    this._let = false;
    const r = this.score.award(res.winner);
    this.lastPoint = { ...res, ...r, server: this.rally.server, t: this.t };
    this.stats.points.push({ winner: res.winner, why: res.why, detail: res.detail, shots: res.shots, server: this.rally.server });
    this.state = 'point'; this.stateT = 0;
    this.emit('point', { ...res, game: r.game, match: r.match, score: this.snapshot() });
    if (r.game) this.emit('game', { winner: r.game, games: { ...this.score.games }, match: r.match });
    if (r.match) this.emit('match', { winner: r.match, games: { ...this.score.games } });
  }
  afterPoint() {
    if (this.score.over) { this.state = 'over'; this.stateT = 0; return; }
    if (this.lastPoint?.game && !this._let) { this.state = 'between'; this.stateT = 0; return; }
    this.toServe();
  }
  toServe() {
    const s = this.score.server; this.rally.reset(s); this.state = 'serve'; this.stateT = 0; this.quietT = 0;
    this.pred.player = this.pred.rival = null; this.holdBall();
    this.emit('serve', { server: s });
  }
  snapshot() { return { pts: { ...this.score.pts }, games: { ...this.score.games }, server: this.score.server, game: this.score.gameNo, over: this.score.over, winner: this.score.winner }; }
  // incoming spin as seen by side (topspin + / backspin -), for the HUD and the AI
  spinSeenBy(side) { const b = toSide(side, this.ball, _s3); return topspinOf(b); }
}
export function timingLabel(off, perfect, good) { const a = Math.abs(off); return a <= perfect ? 'PERFECT' : a <= good ? 'GOOD' : off < 0 ? 'EARLY' : 'LATE'; }
// stroke of a human paddle (keys: modifiers + timing; mouse: the paddle's own motion through the ball + modifiers)
export function strokeFromPaddle(P, o = {}) {
  const m = P.mode === 'keys' ? { ...P.mods, ...P.swingMods } : P.mods || {};
  if (P.mode === 'keys') {
    const W = HUMAN.window, off = o.offset || 0;
    const aim = m.aim ? clamp(m.aim, -1, 1) * 0.85 : clamp((off / W) * 0.9, -0.8, 0.8);
    const spin = m.top ? 0.8 : m.back ? -0.7 : 0.15, power = m.smash ? 1 : m.drop ? 0 : m.top ? 0.62 : m.back ? 0.35 : 0.5;
    return { aim, spin, power, smash: !!m.smash, drop: !!m.drop, side: m.side || 0 };
  }
  const svx = P.svx, svy = P.svy, sp = Math.hypot(svx, svy);
  let spin = clamp(svy / 2.0, -1, 1), power = clamp((sp - 0.35) / 3.0, 0, 1);
  if (m.top) spin = Math.max(spin, 0.75); if (m.back) spin = Math.min(spin, -0.65);
  const aim = clamp(-svx / 2.8 + (-P.x / TABLE.halfW) * 0.25 + (m.aim || 0) * 0.6, -1, 1);
  return { aim, spin, power, smash: !!m.smash, drop: !!m.drop, side: clamp(-svx / 4, -0.6, 0.6) };
}
const _s1 = makeBall(), _s2 = makeBall(), _s3 = makeBall();
