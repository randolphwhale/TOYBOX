// champ sports league: SPOT KICK (a penalty shootout). Pure deterministic core (no THREE / DOM); sports/mode.js draws it.
// Five kicks each, alternating, then sudden death; a shootout ends as soon as one side cannot be caught.
// Goal frame: x = -1 (left post) .. 1 (right post) seen by the kicker, y = 0 (grass) .. 1 (crossbar). The spot is 11 m out.
//
// KICKING (you): 'aim' - steer the target ring (direction keys / mouse, AIM speed caps) for up to 4 s; Attack starts the run-up.
//   'runup' - the power needle swings 0 -> 1 -> 0 (PERIOD); Attack again strikes. Power sets ball speed (flight 0.73 s .. 0.37 s)
//   and the miss spread: the sweet zone is 0.7 - 0.85; above it the ball starts flying high and wide (skied over the bar).
//   The keeper reads you three ways (all fair, all shown on the results card): your run-up angle gives your side away with a
//   tier chance (READ); it remembers which side you kick to (MEMORY: repeat a corner and it guesses it); after the strike it
//   reacts (REACT) and dives (DIVE units/s) with a reach that shrinks for high balls. Corners + pace beat it; the middle beats a
//   keeper who guessed early, but a keeper who waits saves it easily.
// KEEPING (you): the rival's run-up leans toward its side (TELL: how honest / how readable by tier; a Champion can stutter-step and
//   switch). Hold a direction (+ up for high) and press Attack to dive, or Attack alone to stand tall in the middle. Dive early and
//   a sharp kicker sees it and goes the other way; dive late and a fast corner beats your reach.
export const GOAL = { W: 7.32, H: 2.44, DIST: 11 };
export const PERIOD = 1.1; // power needle period (s)
export const AIM = { keys: 1.1, mouse: 3 }; // aim ring speed (goal units / s)
export const HUMAN_KEEP = { dive: 2.3, reach: 0.175, adj: 0.12, react: 0.26 }; // your keeper (dive speed units/s, reach, late adjust)
export const DIVE_TO = 0.68, PUSH = 0.08; // a dive heads for this spot after a push-off (s); late adjust after REACT
export const HUMAN_KICK = { tell: 0.8, lean: 0.85 }; // your run-up gives your side away like this
export const TIERS = {
  // keeper: read (run-up read chance), memory (weight of your past sides), guess (chance it commits at the strike), react (s), dive
  // (units/s), reach (units). kicker: acc (power timing sd), corner (aim spread to the corners 0..1), tell (honesty of the lean),
  // lean (how big the lean is), fake (chance to switch on an early dive), vary (how well it mixes its sides)
  easy: { label: 'Rookie', read: 0.06, memory: 0.2, guess: 0.72, react: 0.34, dive: 1.9, reach: 0.16, adj: 0.08, acc: 0.11, corner: 0.45, tell: 0.92, lean: 1, fake: 0, vary: 0.4 },
  medium: { label: 'Club', read: 0.12, memory: 0.4, guess: 0.8, react: 0.3, dive: 2.05, reach: 0.165, adj: 0.1, acc: 0.075, corner: 0.62, tell: 0.84, lean: 0.8, fake: 0.15, vary: 0.65 },
  hard: { label: 'Pro', read: 0.18, memory: 0.55, guess: 0.85, react: 0.27, dive: 2.2, reach: 0.17, adj: 0.12, acc: 0.055, corner: 0.72, tell: 0.76, lean: 0.65, fake: 0.3, vary: 0.8 },
  pro: { label: 'Champion', read: 0.24, memory: 0.7, guess: 0.88, react: 0.24, dive: 2.3, reach: 0.175, adj: 0.13, acc: 0.042, corner: 0.8, tell: 0.7, lean: 0.55, fake: 0.45, vary: 0.92 },
};
export const TIER_IDS = Object.keys(TIERS);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const other = (s) => (s === 'player' ? 'rival' : 'player');
const DT = 1 / 120;
// power -> flight time and miss spread
export const flightTime = (p) => GOAL.DIST / (14 + 16 * clamp(p, 0, 1));
export function spread(p) { const o = Math.max(0, p - 0.85); return { sx: 0.055 + o * 0.9, sy: 0.045 + o * 1.3, lift: o * 1.5 }; }
export const needle = (t) => { const q = (t / PERIOD) % 1; return q < 0.5 ? q * 2 : 2 - q * 2; };

export class SpotKickGame {
  constructor({ seed = 1, kicks = 5, first = 'player' } = {}) {
    this.rng = rng(seed); this.kicks = kicks; this.t = 0; this.acc = 0; this.subs = []; this.ctrl = {};
    this.score = { player: 0, rival: 0 }; this.taken = { player: 0, rival: 0 }; this.log = []; this.winner = null; this.state = 'idle';
    this.history = { player: [], rival: [] }; // sides each kicker went (for the keepers' memory)
    this.kicker = first; this.stats = { saves: { player: 0, rival: 0 }, misses: { player: 0, rival: 0 }, reads: 0 };
    this._next(first);
  }
  on(fn) { this.subs.push(fn); }
  emit(type, d = {}) { for (const f of this.subs) { try { f(type, d); } catch (e) { /* listeners never break the match */ } } }
  setController(side, c) { this.ctrl[side] = c; c?.attach?.(this, side); }
  get keeper() { return other(this.kicker); }
  gauss() { let u = 0; for (let i = 0; i < 4; i++) u += this.rng(); return (u - 2) / 0.5774; }
  _next(kicker) {
    this.kicker = kicker; this.state = 'aim'; this.stateT = 0;
    this.k = { aimX: 0, aimY: 0.35, runT: 0, power: 0, ball: null, flight: 0, keeper: { x: 0, y: 0.45, commit: 0, commitT: -1, high: false, react: false }, lean: 0, fake: false, result: null, read: false };
    this.emit('kick', { kicker, n: this.taken[kicker] + 1, sudden: this.taken[kicker] >= this.kicks });
  }
  // ------------------------------------------------------------------ inputs (kicker side: aim / press; keeper side: dive)
  aim(dx, dy, dt, speed = AIM.keys) { if (this.state !== 'aim') return; const k = this.k; k.aimX = clamp(k.aimX + dx * speed * dt, -1.1, 1.1); k.aimY = clamp(k.aimY + dy * speed * 0.8 * dt, 0.05, 1.1); }
  aimTo(x, y, dt, speed = AIM.mouse) { if (this.state !== 'aim') return; const k = this.k, dx = x - k.aimX, dy = y - k.aimY, d = Math.hypot(dx, dy), s = speed * dt; if (d <= s) { k.aimX = x; k.aimY = y; } else { k.aimX += (dx / d) * s; k.aimY += (dy / d) * s; } k.aimX = clamp(k.aimX, -1.1, 1.1); k.aimY = clamp(k.aimY, 0.05, 1.1); }
  press(side) {
    const k = this.k;
    if (side === this.kicker) {
      if (this.state === 'aim') { this.state = 'runup'; this.stateT = 0; k.runT = 0; this._lean(); this.emit('runup', { kicker: side }); return true; }
      if (this.state === 'runup' && k.runT > 0.25) { this._strike(needle(k.runT - 0.25)); return true; }
    }
    return false;
  }
  dive(side, dir, high) { // keeper: dir -1 left .. 1 right (goal frame, as seen by the kicker), 0 = stand tall
    const K = this.k.keeper; if (side !== this.keeper || K.commitT >= 0 || !(this.state === 'runup' || this.state === 'flight' || this.state === 'aim')) return false;
    K.commit = Math.sign(dir || 0); K.high = !!high; K.commitT = this.t; K.early = this.state !== 'flight' ? Math.max(0, (this._strikeEta ?? 0)) : 0;
    this.emit('dive', { side, dir: K.commit, high: K.high, early: this.state !== 'flight' }); return true;
  }
  // the kicker's lean (body shape in the run-up): toward the aimed side when honest
  _lean() { const k = this.k, c = this.ctrl[this.kicker]; const side = Math.sign(k.aimX) || (this.rng() < 0.5 ? -1 : 1); const T = c?.autoKeep ? c.T : HUMAN_KICK; const honest = this.rng() < (T.tell ?? 0.8); k.lean = (honest ? side : -side) * (T.lean ?? 0.8) * (0.6 + 0.4 * Math.min(1, Math.abs(k.aimX))); k.honest = honest; }
  _strike(p) {
    const k = this.k, sp = spread(p); k.power = p;
    const bx = k.aimX + this.gauss() * sp.sx, by = clamp(k.aimY + this.gauss() * sp.sy + sp.lift, 0.02, 2);
    k.ball = { x: bx, y: by, T: flightTime(p) }; k.flight = 0; this.state = 'flight'; this.stateT = 0;
    this.emit('strike', { kicker: this.kicker, power: p, x: bx, y: by });
  }
  update(dt) { this.acc += Math.min(dt, 0.1); while (this.acc >= DT) { this.acc -= DT; this.step(DT); if (this.state === 'over') break; } }
  step(dt) {
    this.t += dt; this.stateT += dt; const k = this.k;
    for (const s of ['player', 'rival']) this.ctrl[s]?.think?.(this, s, dt);
    if (this.state === 'aim' && this.stateT > 4) this.press(this.kicker); // the referee's whistle: run up now
    if (this.state === 'runup') { k.runT += dt; this._strikeEta = Math.max(0, 0.25 - k.runT); if (k.runT > 0.25 + PERIOD * 2) this._strike(needle(k.runT - 0.25)); }
    if (this.state === 'flight') { k.flight += dt; this._keeper(dt); if (k.flight >= k.ball.T) this._resolve(); }
    else if (this.state === 'runup') this._keeper(dt, true);
    if (this.state === 'result' && this.stateT > 1.6) this._advance();
  }
  // keeper motion: a committed dive goes at DIVE speed toward its side from the commit time; an uncommitted keeper reacts to the
  // real ball after REACT and moves toward it. Height: a dive covers up to y 1; standing covers y < 0.85 within the middle.
  _keeper(dt, pre = false) {
    const K = this.k.keeper, C = this.ctrl[this.keeper], T = C?.autoKeep ? C.T : HUMAN_KEEP, b = this.k.ball;
    if (K.commitT >= 0 && K.commit !== 0) {
      if (this.t - K.commitT < PUSH) return; // the push-off
      let tx = K.commit * DIVE_TO; if (b && this.k.flight >= T.react) tx += clamp(b.x - tx, -T.adj, T.adj); // a late reach toward the ball
      K.x += clamp(tx - K.x, -T.dive * dt, T.dive * dt); K.y += clamp((K.high ? 0.8 : 0.3) - K.y, -dt * 1.5, dt * 1.5); return;
    }
    if (pre || !b || K.commitT >= 0) return; // (commit 0: stood tall in the middle)
    if (C?.autoKeep && this.k.flight >= T.react) { K.x += clamp(b.x - K.x, -T.dive * dt, T.dive * dt); K.y += clamp(b.y - K.y, -dt * 1.2, dt * 1.2); } // waited, then reacts
  }
  _resolve() {
    const k = this.k, b = k.ball, K = k.keeper, C = this.ctrl[this.keeper], T = C?.autoKeep ? C.T : HUMAN_KEEP; let res;
    const reach = T.reach - Math.max(0, b.y - 0.72) * 0.35;
    if (Math.abs(b.x) > 1.03 || b.y > 1.04) res = 'miss';
    else if (Math.abs(b.x) > 0.97 || (b.y > 0.97 && b.y <= 1.04)) res = 'post';
    else if (Math.abs(K.x - b.x) < reach && Math.abs(K.y - b.y) < 0.45 + reach) res = 'save';
    else if (K.commitT >= 0 && K.commit === 0 && Math.abs(b.x) < 0.26 && b.y < 0.92) res = 'save'; // stood tall: the middle is covered
    else res = 'goal';
    k.result = res; const kicker = this.kicker; this.taken[kicker]++;
    const side = Math.abs(b.x) < 0.3 ? 0 : Math.sign(b.x); this.history[kicker].push(side);
    if (res === 'goal') this.score[kicker]++; else if (res === 'save') this.stats.saves[this.keeper]++; else this.stats.misses[kicker]++;
    this.log.push({ kicker, res, x: b.x, y: b.y, power: k.power, read: k.read });
    this.state = 'result'; this.stateT = 0; this.emit('result', { kicker, res, x: b.x, y: b.y, keeper: { x: K.x, y: K.y }, score: { ...this.score }, read: k.read });
  }
  decided() {
    const n = this.kicks, P = this.score.player, R = this.score.rival, tp = this.taken.player, tr = this.taken.rival;
    if (tp < n || tr < n) { const leftP = n - Math.min(n, tp), leftR = n - Math.min(n, tr); if (P > R + leftR) return 'player'; if (R > P + leftP) return 'rival'; return null; }
    if (tp === tr && P !== R) return P > R ? 'player' : 'rival';
    return null;
  }
  _advance() {
    const w = this.decided(); if (w) { this.state = 'over'; this.winner = w; this.emit('over', { winner: w, score: { ...this.score } }); return; }
    if (this.taken.player + this.taken.rival > 60) { this.state = 'over'; this.winner = this.score.player >= this.score.rival ? 'player' : 'rival'; this.emit('over', { winner: this.winner, score: { ...this.score } }); return; }
    this._next(other(this.kicker));
  }
}

// ======================================================================================================================== AI
// One brain for both roles. As KICKER: picks a side (mixing well by tier and away from where you dived before), a corner depth
// and height, aims at human aim speed (it must steer its ring too) and times the needle with its tier's sd; a Champion who sees
// you dive early switches. As KEEPER: at the strike it guesses (memory of your sides + a run-up read), else waits and reacts.
export class SpotKickAI {
  constructor({ tier = 'medium', caps = null } = {}) { this.tierId = TIERS[tier] ? tier : 'medium'; this.T = { ...TIERS[this.tierId], ...(caps || {}) }; this.autoKeep = true; }
  attach(g, side) { this.g = g; this.side = side; g.on((type, d) => { if (type === 'kick') { this.plan = null; if (d.kicker !== side) this._shade(); } if (type === 'strike' && d.kicker !== side) this._keep(); }); }
  gauss() { return this.g.gauss(); }
  _pickSide() {
    const g = this.g, T = this.T, opp = other(this.side); const dives = g.log.filter((l) => l.kicker !== this.side).length; void dives;
    // avoid my own pattern (a good kicker mixes) and lean away from the side the keeper favoured on my last kicks
    const mine = g.history[this.side].slice(-3); const bias = mine.reduce((a, s) => a + s, 0) / 3;
    const r = g.rng(); let side = r < 0.5 ? -1 : 1; if (g.rng() < T.vary) side = bias > 0.2 ? -1 : bias < -0.2 ? 1 : side;
    const centre = g.rng() < 0.12 * (1 - T.corner); void opp; return centre ? 0 : side;
  }
  think(g, side, dt) {
    const k = g.k, T = this.T;
    if (g.kicker === side) {
      if (g.state === 'aim') {
        if (!this.plan) { const s = this._pickSide(); const depth = s === 0 ? 0 : 0.5 + T.corner * 0.3 + g.rng() * 0.12; const y = g.rng() < 0.5 ? 0.18 + g.rng() * 0.2 : 0.55 + T.corner * 0.25 * g.rng(); this.plan = { x: s * depth, y, wait: 0.6 + g.rng() * 0.9, p: 0.72 + g.rng() * 0.1 }; }
        g.aimTo(this.plan.x, this.plan.y, dt, AIM.keys * 1.2);
        if (g.stateT > this.plan.wait && Math.hypot(k.aimX - this.plan.x, k.aimY - this.plan.y) < 0.03) g.press(side);
      } else if (g.state === 'runup') {
        const K = k.keeper; if (K.commitT >= 0 && K.commit !== 0 && !this.switched && Math.sign(k.aimX) === K.commit && g.rng() < T.fake * dt * 8) { this.switched = true; k.aimX = -k.aimX * 0.9; } // saw the early dive: switch
        const want = this.plan?.p ?? 0.78; if (!this.pt) { this.pt = this._needleTime(want) + this.gauss() * T.acc * PERIOD * 0.5; } // when to press
        if (k.runT - 0.25 >= this.pt) { this.pt = 0; g.press(side); }
      } else { this.switched = false; this.pt = 0; }
      return;
    }
  }
  _needleTime(p) { return (p * PERIOD) / 2; } // the first upswing
  // keeper at the strike: guess from memory + read, or wait and react
  // a keeper who has seen a habit cheats a step toward it before the run-up (you can see it: aim the other way)
  _shade() { const g = this.g, h = g.history[other(this.side)].slice(-3).filter((x) => x); const fav = h.reduce((a, s) => a + s, 0); if (h.length >= 2 && Math.abs(fav) >= 2) g.k.keeper.x = Math.sign(fav) * 0.22 * this.T.memory; }
  _keep() {
    const g = this.g, T = this.T, k = g.k, opp = g.kicker; if (k.keeper.commitT >= 0) return;
    const hist = g.history[opp].slice(-4).filter((x) => x); const fav = hist.reduce((a, s) => a + s, 0);
    let side;
    if (g.rng() < T.read) { side = Math.sign(k.lean) || (g.rng() < 0.5 ? -1 : 1); k.read = k.honest; if (k.honest) g.stats.reads++; } // reads the run-up
    else if (hist.length >= 2 && Math.abs(fav) >= 2 && g.rng() < T.memory) side = Math.sign(fav); // remembers your habit
    else side = g.rng() < 0.5 ? -1 : 1; // a guess
    if (g.rng() < T.guess) g.dive(this.side, side, g.rng() < 0.45);
    else if (g.rng() < 0.3) g.dive(this.side, 0, false); // stands tall
  }
}

// ======================================================================================================================== human-like bot
// Kicks like a person with the keys (steers the ring at AIM.keys, picks corners with a habit strength, times the needle with a
// sd) and keeps like one (reads the lean with noise, dives near the strike or waits for the ball with a human reaction).
export const BOT_SKILLS = {
  novice: { acc: 0.13, corner: 0.45, habit: 0.6, readLean: 0.45, react: 0.32, early: 0.25, wait: 0.35 },
  decent: { acc: 0.085, corner: 0.68, habit: 0.3, readLean: 0.62, react: 0.26, early: 0.12, wait: 0.35 },
  strong: { acc: 0.06, corner: 0.8, habit: 0.12, readLean: 0.75, react: 0.22, early: 0.08, wait: 0.3 },
  perfect: { acc: 0.0, corner: 0.86, habit: 0, readLean: 0.9, react: 0.18, early: 0.04, wait: 0.25 },
};
export class SpotKickBot {
  constructor({ skill = 'decent', style = 'normal' } = {}) { this.S = BOT_SKILLS[skill] || BOT_SKILLS.decent; this.style = style; }
  attach(g, side) { this.g = g; this.side = side; g.on((type) => { if (type === 'kick') { this.plan = null; this.diveAt = null; this.pt = 0; } }); }
  think(g, side, dt) {
    const S = this.S, k = g.k;
    if (g.kicker === side) {
      if (g.state === 'aim') {
        if (!this.plan) {
          const last = g.history[side].slice(-1)[0]; let s = g.rng() < 0.5 ? -1 : 1; if (last && g.rng() < S.habit) s = last; if (this.style === 'corner') s = 1; // exploit check: always the top-right corner
          const depth = this.style === 'corner' ? 0.9 : 0.5 + S.corner * 0.35 + g.rng() * 0.1; const y = this.style === 'corner' ? 0.85 : g.rng() < 0.5 ? 0.2 + g.rng() * 0.2 : 0.5 + S.corner * 0.3 * g.rng();
          this.plan = { x: s * depth, y, p: this.style === 'blast' ? 1 : 0.74 + g.rng() * 0.08 };
        }
        const dx = this.plan.x - k.aimX, dy = this.plan.y - k.aimY; g.aim(Math.abs(dx) < 0.02 ? 0 : Math.sign(dx), Math.abs(dy) < 0.02 ? 0 : Math.sign(dy), dt, AIM.keys);
        if (Math.abs(dx) < 0.03 && Math.abs(dy) < 0.03 && g.stateT > 0.4) g.press(side);
      } else if (g.state === 'runup') {
        if (!this.pt) this.pt = (this.plan?.p ?? 0.78) * PERIOD / 2 + g.gauss() * S.acc * PERIOD * 0.5;
        if (k.runT - 0.25 >= this.pt) { this.pt = 9; g.press(side); }
      }
      return;
    }
    // keeping: read the lean during the run-up, dive near the strike (some early), or wait and react to the ball
    if (g.state === 'runup' && !this.diveAt) {
      const seen = k.lean + g.gauss() * (1 - S.readLean) * 0.8; const conf = Math.abs(seen);
      if (this.style === 'stand') { this.diveAt = { t: 0, dir: 0 }; return; }
      if (conf > 0.35 && g.rng() > S.wait) this.diveAt = { early: g.rng() < S.early, dir: Math.sign(seen), high: g.rng() < 0.4 };
      else this.diveAt = { wait: true };
    }
    if (!this.diveAt || k.keeper.commitT >= 0) return;
    const D = this.diveAt;
    if (this.style === 'stand' && g.state === 'flight') { g.dive(side, 0, false); return; }
    if (D.wait) { if (g.state === 'flight' && k.flight >= S.react) g.dive(side, Math.abs(k.ball.x) < 0.25 ? 0 : Math.sign(k.ball.x), k.ball.y > 0.6); return; }
    if (D.early && g.state === 'runup' && k.runT > 0.3) g.dive(side, D.dir, D.high);
    else if (g.state === 'flight' && k.flight >= 0.02 + g.rng() * 0.06) g.dive(side, D.dir, D.high);
  }
}

export function simMatch({ seed = 1, player, rival, kicks = 5 } = {}) {
  const g = new SpotKickGame({ seed, kicks, first: seed % 2 ? 'player' : 'rival' });
  g.setController('player', player); g.setController('rival', rival);
  while (g.state !== 'over' && g.t < 900) g.update(0.05);
  const rate = (side, what) => { const L = g.log.filter((l) => l.kicker === side); return L.length ? L.filter((l) => l.res === what).length / L.length : 0; };
  return { winner: g.winner, score: { ...g.score }, t: g.t, scored: rate('player', 'goal'), conceded: rate('rival', 'goal'), saved: rate('rival', 'save'), missed: 1 - rate('player', 'goal') - rate('player', 'save') };
}
