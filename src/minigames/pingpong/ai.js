// fx_pingpong: the rival AI. Plays through the same paddle model as a mouse player (chases a target point at a capped speed,
// hits automatically when the ball passes through the paddle, footwork automatic), so its limits are human-shaped:
//   react    s before it starts moving after your hit (and again, shorter, after the bounce)
//   posErr   m (1 sigma) where it thinks the ball will be; bigger for fast / spinny balls
//   spinRead chance it reads your spin; a misread plans the bounce without spin (wrong spot) and answers with the wrong stroke
//   maxV     paddle speed (m/s); foot = footwork speed
//   qual     typical stroke quality (0..1), qualSd its spread; errMul scales the execution error
//   aggr     how often it attacks (loops, smashes, wide angles) instead of rallying safely
//   nerve    long rallies make it a little shakier (per shot over 6)
// All times are match time (the match runs at `pace` x real time: 0.14 s here is ~0.23 s on the clock at normal pace).
// Personalities shape shot choice: allround, attacker (loops and smashes), defender (deep chops and blocks, few errors),
// trickster (short serves, drops, side spin, wide angles).
import { TABLE } from './physics.js';
import { other } from './rules.js';
import { clamp } from './shots.js';
import { toSide } from './game.js';

export const TIERS = {
  easy: { label: 'Easy', react: 0.2, posErr: 0.085, spinRead: 0.25, maxV: 2.4, foot: 1.9, qual: 0.55, qualSd: 0.2, errMul: 1.45, aggr: 0.2, aimW: 0.45, reach: 0.14, serveQ: 0.6 },
  medium: { label: 'Medium', react: 0.12, posErr: 0.047, spinRead: 0.7, maxV: 3.2, foot: 2.5, qual: 0.76, qualSd: 0.13, errMul: 1.07, aggr: 0.48, aimW: 0.68, reach: 0.14, serveQ: 0.78 },
  hard: { label: 'Hard', react: 0.105, posErr: 0.042, spinRead: 0.82, maxV: 3.6, foot: 2.8, qual: 0.8, qualSd: 0.1, errMul: 1.05, aggr: 0.56, aimW: 0.76, reach: 0.145, serveQ: 0.84 },
  pro: { label: 'Pro', react: 0.08, posErr: 0.03, spinRead: 0.93, maxV: 4.2, foot: 3.1, qual: 0.86, qualSd: 0.08, errMul: 0.88, aggr: 0.7, aimW: 0.88, reach: 0.15, serveQ: 0.9 },
};
export const TIER_IDS = Object.keys(TIERS);
export const PERSONALITIES = {
  allround: { label: 'All-rounder', err: 1.07, aggr: 0, loop: 0.5, chop: 0.18, drop: 0.08, side: 0.1, short: 0.35, safety: 0 },
  attacker: { label: 'Attacker', err: 1.1, aggr: 0.15, loop: 0.8, chop: 0.1, drop: 0.04, side: 0.1, short: 0.2, safety: -0.1 },
  defender: { label: 'Defender', err: 0.72, aggr: -0.15, loop: 0.2, chop: 0.8, drop: 0.05, side: 0.05, short: 0.25, safety: 0.15 },
  trickster: { label: 'Trickster', err: 0.95, aggr: 0, loop: 0.4, chop: 0.35, drop: 0.2, side: 0.45, short: 0.6, safety: 0 },
};
export const PERSONALITY_IDS = Object.keys(PERSONALITIES);

export class PingPongAI {
  constructor({ tier = 'medium', personality = 'allround' } = {}) {
    this.tierId = TIERS[tier] ? tier : 'medium'; this.T = TIERS[this.tierId];
    this.persId = PERSONALITIES[personality] ? personality : 'allround'; this.Pe = PERSONALITIES[this.persId];
    this.plan = null; this.hitT = -9; this.serveAt = 0; this.strikeOff = 0; this.read = true; this.err = { x: 0, y: 0 }; this.rallyShots = 0;
  }
  attach(g, side) { const P = g.paddles[side]; P.mode = 'ai'; P.maxV = this.T.maxV; P.foot = this.T.foot; P.reach = this.T.reach; this.g = g; this.side = side; g.on((type, d) => this._ev(type, d)); }
  gauss() { const r = this.g.rng; let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) / 0.5774; }
  _ev(type, d) {
    const g = this.g, side = this.side;
    if (type === 'serve') { this.plan = null; this.rallyShots = 0; if (d.server === side) { this.serveAt = g.t + 0.75 + g.rng() * 0.8; this.strikeOff = this.gauss() * (1 - this.T.serveQ) * 0.12; } }
    if (type === 'hit') { this.rallyShots = d.shots || 0; if (d.side !== side) this._newBall(); else this.plan = null; }
  }
  // a new incoming ball: read it (or not), sample my error, plan after the reaction time
  _newBall() {
    const g = this.g, T = this.T, spin = Math.abs(g.spinSeenBy(this.side));
    this.hitT = g.t; this.read = g.rng() < T.spinRead + (spin < 40 ? 0.5 : 0);
    const sp = Math.hypot(g.ball.v.x, g.ball.v.y, g.ball.v.z), hard = 1 + clamp((sp - 6) / 10, 0, 1) * 0.4 + clamp(spin / 200, 0, 1) * 0.3;
    this.err.x = this.gauss() * T.posErr * hard; this.err.y = this.gauss() * T.posErr * 0.6 * hard;
    this.plan = null; this.reactUntil = g.t + T.react * (0.85 + 0.3 * g.rng());
  }
  onBallEvent(g, side, ev) {
    // the bounce on my half shows the real kick: re-plan with the true spin after a short look (keep part of the error)
    if (ev.type === 'table' && ((side === 'player') === (ev.z < 0)) && this.plan) {
      this.read = true; this.err.x *= 0.65; this.err.y *= 0.65; this.reactUntil = Math.max(this.reactUntil, g.t + this.T.react * 0.45); this.plan = null; this._keep = true;
    }
  }
  errMul(g) { return this.T.errMul * this.Pe.err * (1 + Math.max(0, this.rallyShots - 6) * 0.035); } // styles trade risk for safety
  quality(g, side, geomQ) { const T = this.T; return Math.min(geomQ, clamp(T.qual + this.gauss() * T.qualSd, 0.05, 1)); }
  think(g, side, dt) {
    const P = g.paddles[side], R = g.rally;
    if (g.state === 'serve' && R.server === side) { P.tx = clamp(P.tx, -0.5, 0.5); if (g.t >= this.serveAt) g.press(side, this.serveStroke(g, side)); return; }
    if (g.state === 'toss' && R.server === side) { if (g.t - g.tossT >= g.tossIdeal + this.strikeOff) g.press(side, {}); return; }
    const incoming = g.state === 'rally' && R.lastHitter === other(side);
    if (!incoming) { // ready position: centre-ish, a little toward the ball
      const bs = toSide(side, g.ball); P.tx = clamp(bs.p.x * 0.3, -0.4, 0.4); P.ty = 0.22; return;
    }
    if (g.t < this.reactUntil) { if (!this._keep) return; }
    if (!this.plan) {
      this._keep = false;
      const pr = this.read ? g.pred[side] : g.predictFor(side, g.ball, { noSpin: true, noStore: true });
      this.plan = pr && pr.ok ? { x: pr.x + this.err.x, y: pr.y + this.err.y } : { x: 0, y: 0.22, out: true };
    }
    if (this.plan.out) { P.tx = 0; P.ty = 0.35; return; } // leave balls that are going out
    P.tx = this.plan.x; P.ty = this.plan.y;
  }
  // ------------------------------------------------------------- shot choice (hitter frame ball bs)
  stroke(g, side, bs) {
    const T = this.T, Pe = this.Pe, r = g.rng, aggr = clamp(T.aggr + Pe.aggr, 0, 1);
    const h = bs.p.y, seen = this.read ? g.spinSeenBy(side) : 0; // seen topspin (+) / backspin (-)
    const opp = g.paddles[other(side)];
    // aim away from the opponent's paddle (their x in my frame is mirrored)
    const oppX = -opp.x, away = oppX > 0.1 ? 1 : oppX < -0.1 ? -1 : (r() < 0.5 ? -1 : 1); // +x = my left = aim -1
    let aim = -away * T.aimW * (0.45 + 0.55 * r());
    if (r() < 0.25) aim = (r() - 0.5) * 0.6; // sometimes just safe to the middle
    let s;
    if (h > 0.3 && r() < 0.35 + aggr * 0.6) s = { kind: 'smash', power: 0.6 + 0.4 * aggr };
    else if (seen < -60) { // backspin: push it back or open with a loop
      if (r() < Pe.loop * (0.4 + aggr)) s = { kind: 'loop', spin: 0.85, power: 0.35 + 0.3 * aggr };
      else if (r() < Pe.drop) s = { kind: 'drop' };
      else s = { kind: 'push', spin: -0.8, power: 0.3 + 0.4 * r() };
    } else if (seen > 80) { // topspin: block, counter or chop it back
      if (r() < Pe.chop * 0.7) s = { kind: 'chop', spin: -0.9, power: 0.5 + 0.4 * r() };
      else if (r() < 0.4 + aggr * 0.5) s = { kind: 'loop', spin: 0.6, power: 0.35 + 0.4 * aggr };
      else s = { kind: 'block', power: 0 };
    } else {
      const oppDeep = opp.z < -2.1;
      if (oppDeep && r() < Pe.drop * 1.5) s = { kind: 'drop' };
      else if (r() < Pe.chop * 0.5) s = { kind: 'chop', spin: -0.7, power: 0.4 + 0.5 * r() };
      else s = { kind: r() < Pe.loop ? 'loop' : 'drive', spin: 0.3 + 0.5 * r(), power: clamp(0.25 + aggr * 0.55 + (r() - 0.5) * 0.3 - Pe.safety, 0, 1) };
    }
    s.aim = s.kind === 'drop' ? aim * 0.5 : aim; s.side = r() < Pe.side ? (r() - 0.5) * 1.6 : 0;
    s.spinBlind = !this.read;
    return s;
  }
  serveStroke(g, side) {
    const r = g.rng, Pe = this.Pe, aggr = this.T.aggr + Pe.aggr;
    const kind = r() < Pe.short ? 'short' : r() < aggr * 0.4 ? 'fast' : 'long';
    return { kind, spin: kind === 'short' ? -(0.4 + 0.6 * r()) : (r() - 0.4) * 1.4, aim: (r() - 0.5) * 2 * (0.4 + aggr * 0.6), side: r() < Pe.side ? (r() - 0.5) * 2 : 0 };
  }
}
void TABLE;
