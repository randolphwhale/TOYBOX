// fx_pingpong: a scripted HUMAN-LIKE player for balance simulations (and attract demos). It drives a paddle exactly the way the
// human controls do (keys: left / right + a timed press with modifiers; mouse: chase the ball with the paddle and stroke
// through it), with human limits: reaction time, a position misjudgement per ball, timing spread, imperfect spin reading.
// Times are match time (x 1 / pace on the clock: decent = ~0.22 s reaction, ~45 ms timing spread at normal pace).
// Skill presets: 'novice' (just learning), 'decent' (a decent player: the medium AI should be a coin flip), 'strong', 'perfect'.
import { other } from './rules.js';
import { clamp } from './shots.js';
import { toSide, HUMAN } from './game.js';

export const BOT_SKILLS = {
  novice: { react: 0.19, posErr: 0.08, mouseErr: 0.09, timingSd: 0.042, spinRead: 0.3, aggr: 0.25, smash: 0.25, wide: 0.3, serveSd: 0.06 },
  decent: { react: 0.13, posErr: 0.05, mouseErr: 0.056, timingSd: 0.026, spinRead: 0.65, aggr: 0.4, smash: 0.5, wide: 0.55, serveSd: 0.04 },
  strong: { react: 0.1, posErr: 0.03, mouseErr: 0.04, timingSd: 0.016, spinRead: 0.85, aggr: 0.55, smash: 0.7, wide: 0.7, serveSd: 0.035 },
  perfect: { react: 0.05, posErr: 0.0, mouseErr: 0, timingSd: 0.0, spinRead: 1, aggr: 0.5, smash: 0.9, wide: 0.6, serveSd: 0 },
};
export class PingPongBot {
  constructor({ skill = 'decent', mode = 'keys', passive = false } = {}) { this.S = BOT_SKILLS[skill] || BOT_SKILLS.decent; this.mode = mode; this.passive = passive; this.plan = null; }
  attach(g, side) {
    this.g = g; this.side = side; const P = g.paddles[side]; P.mode = this.mode; P.reach = this.mode === 'keys' ? HUMAN.reachKeys : HUMAN.reachMouse;
    g.on((type, d) => {
      if (type === 'serve') { this.plan = null; if (d.server === side) { this.serveAt = g.t + 0.6 + g.rng() * 0.6; this.strikeOff = this.gauss() * this.S.serveSd; } }
      if (type === 'hit') { if (d.side !== side) this._newBall(); else this.plan = null; }
    });
  }
  gauss() { const r = this.g.rng; let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) / 0.5774; }
  _newBall() {
    const g = this.g, S = this.S; this.hitT = g.t; this.read = g.rng() < S.spinRead || Math.abs(g.spinSeenBy(this.side)) < 40;
    // keys: the height follows the ball, only the side-to-side judgement can be off; mouse: both, and judging the height
    // of a ball in a perspective view from behind is as hard as judging its side (mouseErr per axis)
    const e = this.mode === 'mouse' ? S.mouseErr : S.posErr;
    this.err = this.gauss() * e; this.errY = this.gauss() * (this.mode === 'mouse' ? e : e * 0.6); this.pressOff = this.gauss() * S.timingSd; this.pressed = false; this.plan = null;
    this.mods = null;
  }
  onBallEvent(g, side, ev) { if (ev.type === 'table' && (ev.z < 0) === (side === 'player')) { this.read = true; this.plan = null; this.err *= 0.6; } }
  think(g, side, dt) {
    const P = g.paddles[side], R = g.rally, S = this.S;
    P.moveX = 0;
    if (g.state === 'serve' && R.server === side) { if (g.t >= this.serveAt) g.press(side, this.serveMods()); return; }
    if (g.state === 'toss' && R.server === side) { if (g.t - g.tossT >= g.tossIdeal + this.strikeOff) g.press(side, this.serveMods()); return; }
    const incoming = g.state === 'rally' && R.lastHitter === other(side);
    if (!incoming || this.passive) { this._goto(P, 0, 0.22, dt); return; }
    if (g.t - this.hitT < S.react) return;
    if (!this.plan) {
      const pr = this.read ? g.pred[side] : g.predictFor(side, g.ball, { noSpin: true, noStore: true });
      this.plan = pr && pr.ok ? { x: pr.x + this.err, y: pr.y + this.errY } : { out: true };
    }
    if (this.plan.out) { this._goto(P, 0, 0.3, dt); return; }
    const bs = toSide(side, g.ball);
    const bounced = R.bounce[side] > 0, tCross = bounced && bs.v.z < 0 ? (bs.p.z - P.z) / -bs.v.z : 9;
    if (this.mode === 'keys') {
      this._goto(P, this.plan.x, this.plan.y, dt);
      if (!this.pressed && tCross <= -this.pressOff + 0.0) { this.pressed = true; g.press(side, this.strokeMods(g, side, bs)); }
    } else {
      if (!this.mods) this.mods = this.strokeMods(g, side, bs);
      const m = this.mods, sv = { x: -(m.aim || 0) * 1.4, y: m.top ? 2.2 : m.back ? -1.6 : 0.8 };
      if (tCross < 0.13) { P.tx = this.plan.x - sv.x * tCross; P.ty = this.plan.y - sv.y * tCross; }
      else { P.tx = this.plan.x - sv.x * 0.13; P.ty = this.plan.y - sv.y * 0.13; }
      P.mods = { smash: m.smash, drop: m.drop };
    }
  }
  _goto(P, x, y, dt) {
    if (this.mode === 'keys') { const d = x - P.x; P.moveX = Math.abs(d) < 0.012 ? 0 : clamp(d * 9, -1, 1) * (Math.sign(d) === Math.sign(P.vx) || Math.abs(P.vx) < 0.3 ? 1 : 1); }
    else { P.tx = x; P.ty = y; }
  }
  // keys-style modifiers for the stroke: up = topspin, down = push, jump = smash, crouch = drop, left / right = aim
  strokeMods(g, side, bs) {
    const S = this.S, r = g.rng, seen = this.read ? g.spinSeenBy(side) : 0, h = this.plan?.y ?? bs.p.y;
    const opp = g.paddles[other(side)], oppX = -opp.x;
    const aim = r() < S.wide ? (oppX > 0 ? -1 : 1) : 0; // aim -1 = my left (+x), away from the opponent
    if (h > 0.3 && r() < S.smash) return { smash: true, aim };
    if (seen < -60) return r() < S.aggr ? { top: true, aim } : { back: true, aim };
    if (seen > 80) return r() < 0.5 ? { aim } : { top: true, aim };
    return r() < S.aggr ? { top: true, aim } : { aim: r() < 0.5 ? aim : 0 };
  }
  serveMods() { const r = this.g.rng; return { drop: r() < 0.3, back: r() < 0.4, top: r() < 0.2, aim: (r() - 0.5) * 1.6 }; }
}
