// fx_pingpong: table-tennis scoring (ITTF singles, simplified where the toy cannot tell: no hand / table touches).
// Sides are 'player' (near, z < 0) and 'rival' (far, z > 0).
//   game: first to `points` (11), win by 2 (option); serve passes every 2 points, every point once both reach points - 1 (deuce)
//   match: best of `bestOf` (1 / 3 / 5 / 7) games; the side that received first in a game serves first in the next
//   rally referee (Rally): serve must bounce on the server's half, then the receiver's; a serve touching the net and landing in
//   is a LET (replayed); in the rally each return must land on the other half without bouncing on the hitter's own half; a ball
//   that bounces twice on your half, a hit before your half bounced while the ball was still above the table (volley), or a
//   ball off the table after crossing = point. A volley of a ball that had already passed the end / side line = the volleyer
//   wins it (the other side's shot was out).
export const SIDES = ['player', 'rival'];
export const other = (s) => (s === 'player' ? 'rival' : 'player');
export const sideSign = (s) => (s === 'player' ? -1 : 1);
export const sideOfZ = (z) => (z < 0 ? 'player' : 'rival');

export class MatchScore {
  constructor({ points = 11, bestOf = 3, winBy2 = true, firstServer = 'player' } = {}) {
    this.points = Math.max(1, Math.round(points) || 11); this.bestOf = [1, 3, 5, 7].includes(+bestOf) ? +bestOf : Math.max(1, (Math.round(+bestOf) | 1) || 3);
    this.winBy2 = winBy2 !== false; this.firstServer = firstServer;
    this.games = { player: 0, rival: 0 }; this.pts = { player: 0, rival: 0 }; this.gameNo = 1; this.gameFirst = firstServer;
    this.over = false; this.winner = null; this.history = [];
  }
  get need() { return Math.floor(this.bestOf / 2) + 1; }
  get deuce() { return this.pts.player >= this.points - 1 && this.pts.rival >= this.points - 1; }
  // who serves the next point
  get server() {
    const n = this.pts.player + this.pts.rival, P = this.points;
    let swaps;
    if (n >= 2 * (P - 1)) swaps = (P - 1) + (n - 2 * (P - 1)); // from deuce: every point (2 per pair before)
    else swaps = Math.floor(n / 2);
    return swaps % 2 ? other(this.gameFirst) : this.gameFirst;
  }
  // game point / match point flags for the HUD
  pointFor(side) {
    const me = this.pts[side], op = this.pts[other(side)];
    return me + 1 >= this.points && (!this.winBy2 || me + 1 - op >= 2);
  }
  status() {
    const gp = SIDES.find((s) => this.pointFor(s)) || null;
    const mp = gp && this.games[gp] + 1 >= this.need;
    return { gamePoint: gp, matchPoint: mp ? gp : null, deuce: this.deuce && this.pts.player === this.pts.rival };
  }
  // award a point; returns {game: side|null, match: side|null}
  award(side) {
    if (this.over) return { game: null, match: this.winner };
    this.pts[side]++;
    const me = this.pts[side], op = this.pts[other(side)];
    let game = null, match = null;
    if (me >= this.points && (!this.winBy2 || me - op >= 2)) {
      game = side; this.games[side]++; this.history.push({ player: this.pts.player, rival: this.pts.rival });
      if (this.games[side] >= this.need) { this.over = true; this.winner = side; match = side; }
      else { this.gameNo++; this.pts.player = 0; this.pts.rival = 0; this.gameFirst = other(this.gameFirst); }
    }
    return { game, match };
  }
}

// rally referee: fed with the events of the ball (hits, table bounces, net, floor); decides the point
export class Rally {
  constructor(server) { this.reset(server); }
  reset(server) {
    this.server = server; this.serving = true; this.serveBounced = false; this.netOnServe = false;
    this.lastHitter = null; this.hits = 0; this.bounce = { player: 0, rival: 0 }; this.done = null; this.shots = 0;
  }
  // a paddle hit by `side`; ballOver = the ball is above the table footprint; wouldLand = its flight would come down on `side`'s half
  hit(side, { ballOver = false, wouldLand = true } = {}) {
    if (this.done) return this.done;
    if (this.hits === 0) { // the serve itself
      if (side !== this.server) return this.end(this.server, 'FAULT', 'receiver hit before the serve');
      this.lastHitter = side; this.hits = 1; this.shots = 1; return null;
    }
    if (this.lastHitter === side) return this.end(other(side), 'DOUBLE HIT');
    const o = other(side);
    if (this.serving && !this.serveBounced) return this.end(o, 'FAULT'); // cannot happen (served ball must bounce first)
    if (this.bounce[side] === 0) { // volley
      if (ballOver || wouldLand) return this.end(o, 'VOLLEY!', 'hit before it bounced');
      return this.end(side, 'OUT!', 'it was going out');
    }
    this.serving = false; this.lastHitter = side; this.hits++; this.shots++; this.bounce.player = 0; this.bounce.rival = 0;
    return null;
  }
  table(side) {
    if (this.done || !this.lastHitter) return this.done;
    const h = this.lastHitter, o = other(h);
    if (this.serving) {
      if (!this.serveBounced) {
        if (side === h) { this.serveBounced = true; this.bounce[side]++; return null; }
        return this.end(o, 'FAULT!', 'the serve must bounce on your half first');
      }
      if (side === h) return this.end(o, 'FAULT!', 'bounced twice on the server\'s half');
      if (this.netOnServe) return this.end(null, 'LET', 'net on the serve: serve again');
      this.bounce[side]++;
      if (this.bounce[side] >= 2) return this.end(h, 'ACE!');
      return null;
    }
    if (side === h) return this.end(o, this.bounce[o] ? 'NET!' : 'NET!');
    this.bounce[side]++;
    if (this.bounce[side] >= 2) return this.end(h, this.shots <= 2 ? 'WINNER!' : 'WINNER!');
    return null;
  }
  net() { if (this.serving && !this.serveBounced) return null; if (this.serving) this.netOnServe = true; return null; }
  floor() {
    if (this.done || !this.lastHitter) return this.done;
    const h = this.lastHitter, o = other(h);
    if (this.serving) {
      if (!this.serveBounced || this.bounce[o] === 0) return this.end(o, this.serveBounced ? 'FAULT!' : 'MISSED!');
      return this.end(h, 'ACE!');
    }
    if (this.bounce[o] === 0) return this.end(o, 'OUT!');
    return this.end(h, 'WINNER!');
  }
  // the server dropped the toss / did not strike it
  missedToss() { return this.end(other(this.server), 'FAULT!', 'missed the toss'); }
  end(winner, why, detail = '') { this.done = { winner, why, detail, shots: this.shots, let: winner == null }; return this.done; }
}
