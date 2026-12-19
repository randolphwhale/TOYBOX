// champ sports league: AIR PUCK (table air hockey). A pure, deterministic match core (no THREE, no DOM): the minigame view
// (sports/mode.js) draws it, the balance sims (dev/qa/w4_champ_sports.mjs) play it headless.
//   const g = new AirPuckGame({seed, target: 7}); g.setController('rival', new AirPuckAI({tier})); per frame g.update(dt)
//   human: g.paddle.player.inp = {mode: 'keys', mx, mz} (-1..1, + = right / forward) | {mode: 'mouse', tx, tz} (table metres)
// Table frame (metres): x across (-W/2..W/2), z along; the player defends z = -L/2, the rival z = +L/2. Each mallet stays in its
// own half. Goal: the puck crosses an end line inside the mouth (|x| < GOAL/2). Rules: first to `target` (default 7); the side
// that concedes serves (puck placed still in its half); a mallet may not enter its own crease (0.2 m in front of the end line, so
// nobody can park in the goal); a puck that idles slow in one half for 5 s is a possession foul and is
// handed to the other side.
// Human limits are baked into the mallet model (HUMAN.keys / HUMAN.mouse: speed + acceleration caps), and the AI drives the very
// same mallet model with its tier's caps, reaction time and read error, so nobody gets super powers (the old table tennis lesson:
// the rival must be a real opponent, measured by sims, not by feel).
export const TABLE = { W: 1.1, L: 2.0, GOAL: 0.36, PR: 0.045, MR: 0.068, MAXV: 4.6, DAMP: 0.22, WALL_E: 0.88, HIT_E: 0.92, IDLE: 5, CENTER_GAP: 0.02, CREASE: 0.2 };
export const HUMAN = { keys: { vmax: 2.05, acc: 17 }, mouse: { vmax: 2.2, acc: 20 } };
export const DT = 1 / 240;
export const TIERS = {
  easy: { label: 'Rookie', react: 0.36, vmax: 1.0, acc: 8, err: 0.11, aggr: 0.22, aim: 0.28, bank: 0.05, home: 0.2 },
  medium: { label: 'Club', react: 0.22, vmax: 1.5, acc: 11, err: 0.055, aggr: 0.48, aim: 0.13, bank: 0.25, home: 0.22 },
  hard: { label: 'Pro', react: 0.17, vmax: 1.75, acc: 13, err: 0.038, aggr: 0.62, aim: 0.1, bank: 0.32, home: 0.23 },
  pro: { label: 'Champion', react: 0.14, vmax: 2.0, acc: 15, err: 0.028, aggr: 0.72, aim: 0.07, bank: 0.42, home: 0.24 },
};
export const TIER_IDS = Object.keys(TIERS);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const other = (s) => (s === 'player' ? 'rival' : 'player');
const SG = (side) => (side === 'player' ? 1 : -1); // side frame: own goal at z = -L/2, x mirrored for the rival

export class AirPuckGame {
  constructor({ seed = 1, target = 7, firstServe = 'player' } = {}) {
    this.rng = rng(seed); this.target = target; this.t = 0; this.acc = 0;
    this.puck = { x: 0, z: 0, vx: 0, vz: 0 };
    this.paddle = { player: this._mallet('player'), rival: this._mallet('rival') };
    this.score = { player: 0, rival: 0 }; this.state = 'serve'; this.stateT = 0; this.winner = null; this.ctrl = {}; this.subs = [];
    this.idleT = 0; this.lastTouch = null; this.stats = { shots: { player: 0, rival: 0 }, saves: { player: 0, rival: 0 }, fouls: 0, longest: 0, rallyHits: 0 };
    this.serve(firstServe);
  }
  _mallet(side) { const z = -SG(side) * (TABLE.L / 2 - 0.25); return { side, x: 0, z, vx: 0, vz: 0, inp: { mode: 'keys', mx: 0, mz: 0 }, cap: HUMAN.keys }; }
  on(fn) { this.subs.push(fn); }
  emit(type, d = {}) { for (const f of this.subs) { try { f(type, d); } catch (e) { /* listeners never break the match */ } } }
  setController(side, c) { this.ctrl[side] = c; c?.attach?.(this, side); }
  serve(side) {
    const P = this.puck; P.x = (this.rng() - 0.5) * 0.3; P.z = -SG(side) * 0.42; P.vx = 0; P.vz = 0;
    for (const s of ['player', 'rival']) { const m = this.paddle[s]; m.x = 0; m.z = -SG(s) * (TABLE.L / 2 - 0.25); m.vx = m.vz = 0; }
    this.server = side; this.state = 'serve'; this.stateT = 0; this.idleT = 0; this.lastTouch = null; this.stats.rallyHits = 0; this.emit('serve', { side });
  }
  // side-frame views (own goal at -L/2) for controllers
  sideView(side) { const s = SG(side), P = this.puck; return { x: P.x * s, z: P.z * s, vx: P.vx * s, vz: P.vz * s }; }
  malletView(side, who = side) { const s = SG(side), m = this.paddle[who]; return { x: m.x * s, z: m.z * s, vx: m.vx * s, vz: m.vz * s }; }
  update(dt) {
    if (this.state === 'over') return;
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= DT) { this.acc -= DT; this.step(DT); if (this.state === 'over') break; }
  }
  step(dt) {
    this.t += dt; this.stateT += dt;
    for (const s of ['player', 'rival']) this.ctrl[s]?.think?.(this, s, dt);
    if (this.state === 'point') { if (this.stateT > 1.2) this.serve(this.pendingServe); return; }
    if (this.state === 'serve' && this.stateT > 0.6) this.state = 'play';
    for (const s of ['player', 'rival']) this._moveMallet(this.paddle[s], dt);
    if (this.state !== 'play') return;
    const P = this.puck, T = TABLE;
    const k = Math.exp(-T.DAMP * dt); P.vx *= k; P.vz *= k;
    P.x += P.vx * dt; P.z += P.vz * dt;
    // side walls
    const xr = T.W / 2 - T.PR;
    if (P.x > xr) { P.x = xr - (P.x - xr); P.vx = -Math.abs(P.vx) * T.WALL_E; this.emit('wall', { x: P.x, z: P.z }); }
    else if (P.x < -xr) { P.x = -xr + (-xr - P.x); P.vx = Math.abs(P.vx) * T.WALL_E; this.emit('wall', { x: P.x, z: P.z }); }
    // end lines: a goal inside the mouth, a bounce outside it (the corner posts are part of the end wall)
    const zr = T.L / 2 - T.PR;
    for (const sgn of [1, -1]) {
      if (P.z * sgn > zr) {
        if (Math.abs(P.x) < T.GOAL / 2 - T.PR * 0.3) { if (P.z * sgn > T.L / 2 + T.PR) { this._goal(sgn > 0 ? 'player' : 'rival'); return; } }
        else { P.z = sgn * (zr - (P.z * sgn - zr)); P.vz = -sgn * Math.abs(P.vz) * T.WALL_E; this.emit('wall', { x: P.x, z: P.z, end: true }); }
      }
    }
    for (const s of ['player', 'rival']) this._collide(this.paddle[s], dt);
    const sp = Math.hypot(P.vx, P.vz); if (sp > T.MAXV) { P.vx *= T.MAXV / sp; P.vz *= T.MAXV / sp; }
    // possession foul: a slow puck idling in one half
    const half = P.z < 0 ? 'player' : 'rival';
    if (sp < 0.35 && Math.abs(P.z) > 0.05) { this.idleT += dt; if (this.idleT > T.IDLE) { this.stats.fouls++; this.emit('foul', { side: half }); this.serve(other(half)); } } else this.idleT = 0;
  }
  _moveMallet(m, dt) {
    const T = TABLE, inp = m.inp || {}, cap = m.cap || HUMAN.keys; let wx = 0, wz = 0;
    if (inp.mode === 'mouse' || inp.mode === 'ai') { // chase a target point
      const dx = (inp.tx ?? m.x) - m.x, dz = (inp.tz ?? m.z) - m.z, d = Math.hypot(dx, dz);
      const vstop = Math.sqrt(2 * cap.acc * d * 0.9); const v = Math.min(cap.vmax, vstop);
      if (d > 1e-4) { wx = (dx / d) * v; wz = (dz / d) * v; }
    } else { const s = SG(m.side); let mx = clamp(inp.mx || 0, -1, 1) * s, mz = clamp(inp.mz || 0, -1, 1) * s; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } wx = mx * cap.vmax; wz = mz * cap.vmax; }
    const ax = wx - m.vx, az = wz - m.vz, al = Math.hypot(ax, az), amax = cap.acc * dt;
    if (al > amax) { m.vx += (ax / al) * amax; m.vz += (az / al) * amax; } else { m.vx = wx; m.vz = wz; }
    let x = m.x + m.vx * dt, z = m.z + m.vz * dt; const xr = T.W / 2 - T.MR, s = SG(m.side);
    x = clamp(x, -xr, xr);
    const zFar = T.L / 2 - T.CREASE, zNear = T.CENTER_GAP + T.MR; // own half only, out of the painted crease in front of the goal
    if (s > 0) z = clamp(z, -zFar, -zNear); else z = clamp(z, zNear, zFar);
    m.vx = (x - m.x) / dt; m.vz = (z - m.z) / dt; m.x = x; m.z = z;
  }
  _collide(m, dt) {
    const P = this.puck, T = TABLE, dx = P.x - m.x, dz = P.z - m.z, d = Math.hypot(dx, dz), R = T.PR + T.MR;
    if (d >= R || d < 1e-6) return;
    const nx = dx / d, nz = dz / d; P.x = m.x + nx * (R + 1e-4); P.z = m.z + nz * (R + 1e-4);
    const rv = (P.vx - m.vx) * nx + (P.vz - m.vz) * nz;
    if (rv < 0) { P.vx -= (1 + T.HIT_E) * rv * nx; P.vz -= (1 + T.HIT_E) * rv * nz; }
    const now = this.t; if (this._lastHit?.[m.side] && now - this._lastHit[m.side] < 0.08) return; (this._lastHit ||= {})[m.side] = now;
    const sp = Math.hypot(P.vx, P.vz); const towardOpp = P.vz * SG(m.side) > 0.4;
    if (this.lastTouch !== m.side) this.stats.rallyHits++;
    this.stats.longest = Math.max(this.stats.longest, this.stats.rallyHits);
    if (towardOpp && sp > 1.2) this.stats.shots[m.side]++;
    if (this.lastTouch === other(m.side) && P.z * SG(m.side) < -0.4) this.stats.saves[m.side]++;
    this.lastTouch = m.side; this.emit('hit', { side: m.side, speed: sp, x: P.x, z: P.z });
  }
  _goal(scorer) {
    this.score[scorer]++; this.emit('goal', { side: scorer, score: { ...this.score } });
    if (this.score[scorer] >= this.target) { this.state = 'over'; this.winner = scorer; this.emit('over', { winner: scorer, score: { ...this.score } }); return; }
    this.state = 'point'; this.stateT = 0; this.pendingServe = other(scorer);
  }
  // where (x) and when the puck crosses the side-frame line z = zl (own goal at -L/2), with wall bounces; null if it does not come
  predict(side, zl, maxT = 3) {
    const v = this.sideView(side); let { x, z, vx, vz } = v; if (vz >= -0.05) return null;
    const xr = TABLE.W / 2 - TABLE.PR; let t = 0; const step = 1 / 120; const k = Math.exp(-TABLE.DAMP * step);
    while (t < maxT) { vx *= k; vz *= k; x += vx * step; z += vz * step; t += step; if (x > xr) { x = 2 * xr - x; vx = -Math.abs(vx) * TABLE.WALL_E; } else if (x < -xr) { x = -2 * xr - x; vx = Math.abs(vx) * TABLE.WALL_E; } if (z <= zl) return { x, t, vx, vz }; if (vz > -0.02) return null; }
    return null;
  }
}

// ======================================================================================================================== rival AI
// Same mallet model as a mouse player (target point, tier speed / acceleration caps). React: it re-reads the puck only every
// `react` seconds (and after each touch), with a Gaussian read error that grows with puck speed. It defends a line in front of its
// goal (intercept prediction with wall bounces), attacks a slow puck in its half (line up behind it, drive through, straight or
// banked off a wall), and otherwise waits at home shading toward the puck. Aim error by tier.
export class AirPuckAI {
  constructor({ tier = 'medium', caps = null } = {}) { this.tierId = TIERS[tier] ? tier : 'medium'; this.T = { ...TIERS[this.tierId], ...(caps || {}) }; this.nextRead = 0; this.plan = null; this.attack = null; }
  attach(g, side) { this.g = g; this.side = side; const m = g.paddle[side]; m.cap = { vmax: this.T.vmax, acc: this.T.acc }; m.inp = { mode: 'ai', tx: m.x, tz: m.z }; g.on((t, d) => { if (t === 'hit' || t === 'serve' || t === 'wall') this.nextRead = Math.min(this.nextRead, g.t + this.T.react * (t === 'wall' ? 0.6 : 1) * (0.8 + 0.4 * g.rng())); if (t === 'serve') this.attack = null; }); }
  gauss() { const r = this.g.rng; let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) / 0.5774; }
  think(g, side, dt) {
    const T = this.T, m = g.paddle[side], s = SG(side), L = TABLE.L, W = TABLE.W;
    if (g.state === 'point' || g.state === 'over') return;
    const me = g.malletView(side), pk = g.sideView(side);
    if (g.t >= this.nextRead) { this.nextRead = g.t + T.react; const sp = Math.hypot(pk.vx, pk.vz); const e = T.err * (1 + sp * 0.35); this.read = { x: pk.x + this.gauss() * e, z: pk.z + this.gauss() * e * 0.5, vx: pk.vx * (1 + this.gauss() * 0.06), vz: pk.vz, t: g.t }; }
    const r = this.read || pk; let tx, tz;
    const zHome = -L / 2 + Math.max(T.home, TABLE.CREASE + 0.02), mine = r.z < 0, slow = Math.hypot(r.vx, r.vz) < 1.1;
    // extrapolate the read to now (it is a snapshot of up to `react` seconds ago; walls folded)
    const age = g.t - (this.read?.t ?? g.t); let ex = r.x + r.vx * age, ez = r.z + r.vz * age; const xr = W / 2 - TABLE.PR; if (ex > xr) ex = 2 * xr - ex; else if (ex < -xr) ex = -2 * xr - ex;
    const incoming = r.vz < -0.3;
    if (mine && (slow || (!incoming && ez < -0.05)) && g.state === 'play') {
      // ATTACK: pick an aim once per approach (straight at the goal, or a bank off a side wall), line up behind, drive through
      if (!this.attack || g.t - this.attack.t > 1.6) { const bank = g.rng() < T.bank; const opp = g.malletView(side, other(side)); const open = g.rng() < 0.35 + T.aggr * 0.6 ? (opp.x > 0 ? -1 : 1) : (g.rng() < 0.5 ? -1 : 1); const gx = open * (0.3 + 0.5 * g.rng()) * TABLE.GOAL * 0.45; const ax = bank ? (g.rng() < 0.5 ? 1 : -1) * W - gx : gx; this.attack = { t: g.t, ax: ax + this.gauss() * T.aim * L, az: L / 2, go: g.rng() < T.aggr + 0.25 }; }
      const A = this.attack, dx = A.ax - ex, dz = A.az - ez, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
      const R = TABLE.PR + TABLE.MR, wind = 0.06 + T.aggr * 0.1; const bx = ex - ux * (R + wind), bz = ez - uz * (R + wind);
      const off = Math.hypot(me.x - bx, me.z - bz), behind = (me.x - ex) * ux + (me.z - ez) * uz < -R * 0.6;
      if (A.go && behind && off < 0.05 + wind * 0.3) { tx = ex + ux * 0.35; tz = ez + uz * 0.35; }
      else if (!A.go) { tx = ex - ux * (R + 0.01); tz = Math.min(ez - uz * (R + 0.01), -0.05); if (off < 0.05) A.go = true; } // a push / block, then go
      else { const side2 = Math.abs(me.x - ex) < R && me.z > ez - R * 0.5; tx = side2 ? bx + (me.x > ex ? 1 : -1) * R * 1.4 : bx; tz = side2 ? Math.min(bz, ez - R * 1.6) : bz; }
    } else if (incoming) {
      this.attack = null;
      const zl = zHome; const p = predictFrom(ex, ez, r.vx, r.vz, zl);
      const ix = p ? p.x : ex; tx = ix; tz = zHome;
      // a meeting point a little forward when there is time (punch it back), otherwise block on the line
      if (p && p.t > 0.45 && Math.abs(ix) < W / 2 - 0.08) { tz = zHome + 0.12; }
    } else { this.attack = null; tx = ex * 0.45; tz = zHome; }
    const xr2 = W / 2 - TABLE.MR; tx = clamp(tx, -xr2, xr2);
    m.inp = { mode: 'ai', tx: tx * s, tz: tz * s };
  }
}
function predictFrom(x, z, vx, vz, zl, maxT = 3) {
  if (vz >= -0.05) return null; const xr = TABLE.W / 2 - TABLE.PR; let t = 0; const st = 1 / 120;
  while (t < maxT) { x += vx * st; z += vz * st; t += st; if (x > xr) { x = 2 * xr - x; vx = -vx; } else if (x < -xr) { x = -2 * xr - x; vx = -vx; } if (z <= zl) return { x, t }; }
  return null;
}

// ======================================================================================================================== human-like bot
// Drives the mallet the way a person does: KEYS (8-way, digital, the HUMAN.keys caps) or MOUSE (target point, HUMAN.mouse caps),
// human reaction time and misjudgement; it plays the same plan as the AI (defend the line, attack slow pucks). Skill presets:
// novice, decent (a decent player: Club should be a coin flip), strong, perfect (no human error: the ceiling).
export const BOT_SKILLS = {
  novice: { react: 0.3, err: 0.085, aim: 0.22, aggr: 0.3, bank: 0.05, home: 0.2 },
  decent: { react: 0.22, err: 0.055, aim: 0.13, aggr: 0.5, bank: 0.2, home: 0.22 },
  strong: { react: 0.17, err: 0.038, aim: 0.08, aggr: 0.62, bank: 0.35, home: 0.24 },
  perfect: { react: 0.1, err: 0.01, aim: 0.03, aggr: 0.8, bank: 0.5, home: 0.25 },
};
export class AirPuckBot extends AirPuckAI {
  constructor({ skill = 'decent', mode = 'keys', style = 'normal' } = {}) { super({ tier: 'medium' }); this.mode = mode; this.style = style; this.T = { ...this.T, ...(BOT_SKILLS[skill] || BOT_SKILLS.decent) }; }
  attach(g, side) { super.attach(g, side); const m = g.paddle[side]; m.cap = HUMAN[this.mode === 'mouse' ? 'mouse' : 'keys']; m.inp = this.mode === 'mouse' ? { mode: 'mouse', tx: m.x, tz: m.z } : { mode: 'keys', mx: 0, mz: 0 }; }
  think(g, side, dt) {
    const m = g.paddle[side];
    if (this.style === 'turtle') { // exploit check: hug the crease line and shadow the puck sideways (a person lags ~0.15 s)
      const s = SG(side); if (!this._tl || g.t - this._tl.t > 0.15) this._tl = { t: g.t, x: g.sideView(side).x }; m.inp = { mode: 'mouse', tx: clamp(this._tl.x, -0.24, 0.24) * s, tz: -TABLE.L * s }; m.cap = HUMAN.mouse; return; }
    if (this.style === 'spam') { const s = SG(side), pk = g.sideView(side); m.cap = HUMAN.mouse; m.inp = { mode: 'mouse', tx: pk.x * s, tz: Math.min(pk.z + 0.1, -0.1) * s }; return; } // exploit check: charge the puck all game
    super.think(g, side, dt); const want = m.inp; if (this.mode === 'mouse') { m.inp = { ...want, mode: 'mouse' }; return; }
    // keys: digital directions toward the target (with a dead zone and a person's overshoot)
    // a person lets go a little before the spot (stopping distance) and taps to correct; diagonal = both keys
    const s = SG(side), dx = (want.tx - m.x) * s, dz = (want.tz - m.z) * s, vx = m.vx * s, vz = m.vz * s, a = m.cap.acc;
    const key = (d, v) => { const stop = (v * v) / (2 * a) + 0.012; if (Math.abs(d) < 0.015) return 0; if (Math.sign(v) === Math.sign(d) && Math.abs(d) < stop) return 0; return Math.sign(d); };
    m.inp = { mode: 'keys', mx: key(dx, vx), mz: key(dz, vz) };
  }
}

// headless match (balance sims, attract mode, simmed bracket matches)
export function simMatch({ seed = 1, player, rival, target = 7, maxT = 900 } = {}) {
  const g = new AirPuckGame({ seed, target, firstServe: seed % 2 ? 'player' : 'rival' });
  g.setController('player', player); g.setController('rival', rival);
  while (g.state !== 'over' && g.t < maxT) g.update(0.05);
  return { winner: g.winner || (g.score.player >= g.score.rival ? 'player' : 'rival'), score: { ...g.score }, t: g.t, stats: g.stats };
}
