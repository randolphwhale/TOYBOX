// champ sports league: STONE SLIDE (curling). Pure deterministic core (no THREE / DOM); sports/mode.js draws it.
// Sheet (metres): x across (-SHEET.W/2 .. W/2), z down the ice from the hack (0). Hog line at HOG (a stone must pass it), the
// house (rings) centred on the tee at TEE, back line at BACK (a stone past it is out), side boards at |x| = W/2 (out).
// A throw: angle (radians off the centre line, + = toward +x), spin (+1 / -1: which way it curls), weight (0..1 -> release speed).
// Physics: constant friction deceleration (less while swept), a curl that grows as the stone slows (sweeping halves it), stone
// on stone collisions (equal mass, restitution 0.85; a struck stone loses its spin). Time runs SPEED x faster than real ice.
// Format: ENDS ends of STONES stones a side (alternate, the hammer throws last). Scoring per end: the side with the stone nearest
// the button scores one per stone nearer than the other side's best (house only). Tie after the last end: an extra end.
// You: aim (left / right), curl (up / down flips the turn), Attack starts the weight needle, Attack again releases; then HOLD
// Attack (or Jump) to sweep while it slides (sweeping carries it further and straighter). The AI picks its shot by simulating
// draws, guards and take-outs with the same physics (no noise), then throws it with its tier's angle / weight error and sweeps
// with its tier's judgement.
export const SHEET = { W: 4.4, HOG: 21.9, TEE: 28.3, BACK: 30.13, R: 0.145, HOUSE: 1.83, MU: 0.075, SWEEP_MU: 0.6, CURL: 0.008, E: 0.85 };
export const SPEED = 3; // ice time per real second
export const PERIOD = 1.7; // weight needle period (real s)
export const DT = 1 / 60;
export const vOf = (w) => 1.5 + 1.25 * Math.max(0, Math.min(1, w)); // release speed (m/s): w 0.45 reaches the tee unswept
export const TIERS = {
  easy: { label: 'Rookie', aSd: 0.0085, wSd: 0.095, sweep: 0.25, think: 0.25, take: 0.2 },
  medium: { label: 'Club', aSd: 0.0042, wSd: 0.045, sweep: 0.6, think: 0.7, take: 0.55 },
  hard: { label: 'Pro', aSd: 0.0032, wSd: 0.032, sweep: 0.78, think: 0.9, take: 0.75 },
  pro: { label: 'Champion', aSd: 0.0024, wSd: 0.024, sweep: 0.9, think: 1, take: 0.9 },
};
export const TIER_IDS = Object.keys(TIERS);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const other = (s) => (s === 'player' ? 'rival' : 'player');
export const needle = (t) => { const q = (t / PERIOD) % 1; return q < 0.5 ? q * 2 : 2 - q * 2; };
const distT = (s) => Math.hypot(s.x, s.z - SHEET.TEE);

// one physics step for a set of stones (shared by the match and by the AI's planner). sweepFn(stone) -> 0..1
export function physStep(stones, dt, sweepFn) {
  const S = SHEET; let moving = false;
  for (const s of stones) {
    if (!s.live || !s.moving) continue; moving = true;
    const v = Math.hypot(s.vx, s.vz); if (v < 0.01) { s.vx = s.vz = 0; s.moving = false; continue; }
    const sw = sweepFn ? sweepFn(s) : 0; const mu = S.MU * (1 - (1 - S.SWEEP_MU) * sw);
    const dv = Math.min(v, mu * 9.81 * 0.1 * dt); // (the 0.1 folds g into the ice: decel ~0.074 m/s^2 like real pebbled ice)
    const ux = s.vx / v, uz = s.vz / v; s.vx -= ux * dv; s.vz -= uz * dv;
    if (s.spin) { const c = s.spin * S.CURL * (1 - 0.5 * sw) * clamp(1.5 - v * 0.55, 0.15, 1.5); s.vx += uz * c * dt; s.vz -= ux * c * dt; } // curl: sideways, grows as it slows
    s.x += s.vx * dt; s.z += s.vz * dt;
    if (Math.abs(s.x) > S.W / 2 - S.R || s.z > S.BACK + S.R) { s.live = false; s.moving = false; s.out = 'out'; }
  }
  // collisions
  for (let i = 0; i < stones.length; i++) for (let j = i + 1; j < stones.length; j++) {
    const a = stones[i], b = stones[j]; if (!a.live || !b.live) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= 2 * S.R || d < 1e-6) continue;
    const nx = dx / d, nz = dz / d, ov = 2 * S.R - d; a.x -= nx * ov / 2; a.z -= nz * ov / 2; b.x += nx * ov / 2; b.z += nz * ov / 2;
    const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv >= 0) continue;
    const jj = -(1 + S.E) * rv / 2; a.vx -= jj * nx; a.vz -= jj * nz; b.vx += jj * nx; b.vz += jj * nz; a.moving = b.moving = true; a.spin = a.spin * 0.3; b.spin = 0;
    a.hit = b.hit = true; moving = true;
  }
  return moving;
}
// throw a stone into a copy of the house and let everything settle (planner / previews). Returns the stones after.
export function simulateThrow(stones, team, { angle, spin, w, sweep = null }) {
  const S = SHEET; const st = stones.map((s) => ({ ...s })); const v = vOf(w);
  const me = { id: -1, team, x: 0, z: 0, vx: Math.sin(angle) * v, vz: Math.cos(angle) * v, spin, live: true, moving: true, thrown: true };
  st.push(me); let t = 0;
  while (t < 60) { const m = physStep(st, DT * 2, sweep ? (s) => (s === me ? sweep(s) : 0) : null); t += DT * 2; if (!m) break; }
  for (const s of st) if (s.live && !s.moving && s.thrown && s.z < S.HOG && !s.hit) { s.live = false; s.out = 'hog'; }
  if (me.live && me.z < S.HOG) { me.live = false; me.out = 'hog'; }
  return { stones: st, me };
}
// end score for a stone set: {team, pts}
export function endScore(stones) {
  const inH = stones.filter((s) => s.live && distT(s) <= SHEET.HOUSE + SHEET.R).sort((a, b) => distT(a) - distT(b));
  if (!inH.length) return { team: null, pts: 0 };
  const lead = inH[0].team; let n = 0; for (const s of inH) { if (s.team !== lead) break; n++; }
  return { team: lead, pts: n };
}

export class CurlingGame {
  constructor({ seed = 1, ends = 2, stones = 4, hammer = 'rival' } = {}) {
    this.rng = rng(seed); this.ends = ends; this.perSide = stones; this.t = 0; this.acc = 0; this.subs = []; this.ctrl = {};
    this.score = { player: 0, rival: 0 }; this.end = 1; this.hammer = hammer; this.winner = null; this.endLog = [];
    this.stats = { throws: { player: 0, rival: 0 }, inHouse: { player: 0, rival: 0 }, hogged: { player: 0, rival: 0 }, takeouts: { player: 0, rival: 0 } };
    this._newEnd();
  }
  on(fn) { this.subs.push(fn); }
  emit(type, d = {}) { for (const f of this.subs) { try { f(type, d); } catch (e) { /* listeners never break the match */ } } }
  setController(side, c) { this.ctrl[side] = c; c?.attach?.(this, side); }
  gauss() { let u = 0; for (let i = 0; i < 4; i++) u += this.rng(); return (u - 2) / 0.5774; }
  _newEnd() { this.stones = []; this.thrown = { player: 0, rival: 0 }; this.emit('end', { end: this.end, hammer: this.hammer }); this._nextThrow(); }
  get thrower() { const n = this.thrown.player + this.thrown.rival; return n % 2 === 0 ? other(this.hammer) : this.hammer; }
  _nextThrow() { this.state = 'aim'; this.stateT = 0; this.shot = { angle: 0, spin: 1, w: 0, needleT: 0, stone: null, sweep: 0 }; this.emit('turn', { side: this.thrower, left: { player: this.perSide - this.thrown.player, rival: this.perSide - this.thrown.rival } }); }
  // ------------------------------------------------------------------ inputs
  aim(d, dt, speed = 0.05) { if (this.state === 'aim') this.shot.angle = clamp(this.shot.angle + d * speed * dt, -0.09, 0.09); }
  setSpin(s) { if (this.state === 'aim') this.shot.spin = s >= 0 ? 1 : -1; }
  press(side) {
    if (side !== this.thrower) return false; const sh = this.shot;
    if (this.state === 'aim') { this.state = 'weight'; this.stateT = 0; sh.needleT = 0; return true; }
    if (this.state === 'weight' && sh.needleT > 0.15) { this.release(needle(sh.needleT - 0.15)); return true; }
    return false;
  }
  release(w) {
    const sh = this.shot, side = this.thrower, v = vOf(w); sh.w = w;
    const st = { id: this.stones.length, team: side, x: 0, z: 0, vx: Math.sin(sh.angle) * v, vz: Math.cos(sh.angle) * v, spin: sh.spin, live: true, moving: true, thrown: true };
    this.stones.push(st); sh.stone = st; this.state = 'slide'; this.stateT = 0; this.thrown[side]++; this.stats.throws[side]++;
    this.emit('release', { side, w, angle: sh.angle, spin: sh.spin });
  }
  sweep(side, on) { if (this.state === 'slide' && side === this.shot.stone?.team) this.shot.sweep = on ? 1 : 0; }
  update(dt) { this.acc += Math.min(dt, 0.1); while (this.acc >= DT) { this.acc -= DT; this.step(DT); if (this.state === 'over') break; } }
  step(dt) {
    this.t += dt; this.stateT += dt;
    for (const s of ['player', 'rival']) this.ctrl[s]?.think?.(this, s, dt);
    if (this.state === 'weight') { this.shot.needleT += dt; if (this.shot.needleT > 0.15 + PERIOD * 2) this.release(needle(this.shot.needleT - 0.15)); }
    if (this.state === 'slide') {
      const me = this.shot.stone, sw = this.shot.sweep; let moving = false;
      for (let i = 0; i < SPEED; i++) moving = physStep(this.stones, dt, (s) => (s === me && s.z < SHEET.TEE ? sw : 0)) || moving;
      if (!moving) this._settle();
    }
    if (this.state === 'settled' && this.stateT > 1.0) this._afterThrow();
    if (this.state === 'endScore' && this.stateT > 2.4) this._afterEnd();
  }
  _settle() {
    const me = this.shot.stone, side = me.team;
    for (const s of this.stones) if (s.live && s.thrown && s.z < SHEET.HOG && !s.hit) { s.live = false; s.out = 'hog'; }
    if (!me.live && me.out === 'hog') this.stats.hogged[side]++;
    const knocked = this.stones.filter((s) => !s.live && s.team !== side && s.out === 'out' && !s.counted); for (const s of knocked) { s.counted = true; this.stats.takeouts[side]++; }
    for (const s of this.stones) { s.hit = false; s.thrown = false; }
    this.state = 'settled'; this.stateT = 0; this.emit('settle', { side, inHouse: me.live && distT(me) <= SHEET.HOUSE + SHEET.R, out: me.out || null, shot: endScore(this.stones) });
  }
  _afterThrow() {
    if (this.thrown.player >= this.perSide && this.thrown.rival >= this.perSide) {
      const r = endScore(this.stones); if (r.team) { this.score[r.team] += r.pts; this.stats.inHouse[r.team] += r.pts; }
      this.endLog.push({ end: this.end, ...r }); this.state = 'endScore'; this.stateT = 0; this.emit('endScore', { end: this.end, ...r, score: { ...this.score } }); return;
    }
    this._nextThrow();
  }
  _afterEnd() {
    const last = this.endLog[this.endLog.length - 1];
    if (this.end >= this.ends && this.score.player !== this.score.rival) { this.state = 'over'; this.winner = this.score.player > this.score.rival ? 'player' : 'rival'; this.emit('over', { winner: this.winner, score: { ...this.score } }); return; }
    if (this.end >= this.ends + 4) { this.state = 'over'; this.winner = this.hammer; this.emit('over', { winner: this.winner, score: { ...this.score } }); return; }
    if (last?.team) this.hammer = other(last.team); // the side that scored gives up the hammer (a blank end keeps it)
    this.end++; this._newEnd();
  }
  // where a throw ends with no sweeping (the Rookie hint path) + the sampled path for drawing it
  preview(angle, spin, w) { const pts = []; const st = this.stones.map((s) => ({ ...s })); const v = vOf(w); const me = { team: this.thrower, x: 0, z: 0, vx: Math.sin(angle) * v, vz: Math.cos(angle) * v, spin, live: true, moving: true }; st.push(me); let t = 0, k = 0; while (t < 60 && me.moving) { physStep(st, DT * 4, null); t += DT * 4; if ((k++ % 6) === 0) pts.push([me.x, me.z]); } pts.push([me.x, me.z]); return pts; }
}

// ======================================================================================================================== AI
// Planner: for each candidate shot (draws to the button / top of the house / a centre guard, take-outs of each enemy stone in or
// near the house, both turns), solve angle + weight by shooting with the noiseless physics (twice, correcting), score the result
// (end points it would give, weighted by who has the hammer and stones left), keep the best; a lower tier sees fewer candidates
// (think) and prefers draws over take-outs (take). Execution: Gaussian angle / weight error; sweeping: it watches its stone and
// sweeps when it looks short of the planned stop (judgement: sweep).
export class CurlingAI {
  constructor({ tier = 'medium', caps = null } = {}) { this.tierId = TIERS[tier] ? tier : 'medium'; this.T = { ...TIERS[this.tierId], ...(caps || {}) }; }
  attach(g, side) { this.g = g; this.side = side; g.on((type, d) => { if (type === 'turn') this.plan = null; }); }
  think(g, side, dt) {
    if (g.thrower !== side && !(g.state === 'slide' && g.shot.stone?.team === side)) return;
    if (g.state === 'aim') {
      if (!this.plan) { this.plan = planShot(g, side, this.T); this.wait = 0.6 + g.rng() * 0.6; }
      if ((this.wait -= dt) <= 0) { g.shot.angle = this.plan.angle + g.gauss() * this.T.aSd; g.shot.spin = this.plan.spin; g.release(clamp(this.plan.w + g.gauss() * this.T.wSd, 0, 1)); }
    } else if (g.state === 'slide' && this.plan) {
      const st = g.shot.stone; if (!st?.moving) return;
      // judge the stop point from speed (with a tier error), sweep if it will stop short of the plan
      const v = Math.hypot(st.vx, st.vz), stop = st.z + (v * v) / (2 * SHEET.MU * 9.81 * 0.1) * (1 + g.gauss() * (1 - this.T.sweep) * 0.04);
      g.sweep(side, this.plan.kind !== 'take' && st.z < SHEET.TEE && stop < this.plan.tz - 0.15 * this.T.sweep);
    }
  }
}
// a take-out: full weight through the stone's spot (two passes correct for the little curl there is at that pace)
export function solveTake(tx, tz, spin, w = 0.95) {
  let angle = Math.atan2(tx, tz);
  for (let pass = 0; pass < 2; pass++) { const x = xAt(angle, spin, w, tz); if (x == null) break; angle += Math.atan2(tx - x, tz); }
  return { angle, w };
}
export function xAt(angle, spin, w, tz) { const v = vOf(w); const me = { x: 0, z: 0, vx: Math.sin(angle) * v, vz: Math.cos(angle) * v, spin, live: true, moving: true }; const st = [me]; let t = 0; while (t < 60 && me.moving && me.live) { physStep(st, DT * 2, null); t += DT * 2; if (me.z >= tz) return me.x; } return null; }
const SOLVED = new Map(); // draws / take-outs are solved on an empty sheet, so a solution only depends on (target, spin)
export function solveDraw(stones, team, tx, tz, spin) {
  const key = 'd' + tx.toFixed(2) + ',' + tz.toFixed(2) + ',' + spin; const hit = SOLVED.get(key); if (hit) return hit;
  // weight for distance: bisection on w; angle: correction passes on the final x
  let angle = Math.atan2(tx, tz) - spin * 0.04, w = 0.45;
  for (let pass = 0; pass < 3; pass++) {
    let lo = 0, hi = 1; for (let i = 0; i < 12; i++) { w = (lo + hi) / 2; const r = simulateThrow([], team, { angle, spin, w }).me; if (r.z < tz) lo = w; else hi = w; }
    const r = simulateThrow([], team, { angle, spin, w }).me; angle += Math.atan2(tx - r.x, tz);
  }
  const out = { angle, w }; if (SOLVED.size > 4000) SOLVED.clear(); SOLVED.set(key, out); void stones; return out;
}
// how good a stone set is for `side` (end points it would score now, plus the promise of stones near the house)
function evalStones(stones, side, hammer) {
  const sc = endScore(stones);
  let v = sc.team === side ? sc.pts : sc.team ? -sc.pts * 1.1 : (hammer === side ? -0.2 : 0.15);
  for (const s of stones) { if (!s.live) continue; const d = distT(s); if (d < SHEET.HOUSE + 1.2) v += (s.team === side ? 0.12 : -0.12) * (1 - d / (SHEET.HOUSE + 1.2)); }
  // a guard (my stone in front of my shot stone) protects it
  const shot = stones.filter((s) => s.live && distT(s) <= SHEET.HOUSE + SHEET.R).sort((a, b) => distT(a) - distT(b))[0];
  if (shot) for (const s of stones) if (s.live && s !== shot && s.z < shot.z - 1 && s.z > SHEET.HOG && Math.abs(s.x - shot.x) < 0.35) v += (s.team === shot.team ? 0.25 : -0.1) * (shot.team === side ? 1 : -1);
  return v;
}
function candidates(stones, side, T, r) {
  const S = SHEET, cands = []; const enemy = stones.filter((s) => s.live && s.team !== side && distT(s) < S.HOUSE + 1.2);
  const shot = stones.filter((s) => s.live && distT(s) <= S.HOUSE + S.R).sort((a, b) => distT(a) - distT(b))[0];
  for (const spin of [1, -1]) {
    cands.push({ kind: 'draw', tx: 0, tz: S.TEE, spin }); cands.push({ kind: 'draw', tx: 0, tz: S.TEE - 1.1, spin });
    if (r() < T.think) { cands.push({ kind: 'draw', tx: 0.6 * spin, tz: S.TEE - 0.3, spin }); cands.push({ kind: 'guard', tx: shot ? shot.x : 0, tz: S.HOG + 3, spin }); }
    if (shot && shot.team === side && r() < T.think) cands.push({ kind: 'guard', tx: shot.x, tz: shot.z - 3.2, spin });
    if (shot && shot.team !== side && r() < T.think) cands.push({ kind: 'freeze', tx: shot.x, tz: shot.z - 2 * S.R - 0.02, spin });
    for (const e of enemy) if (r() < T.take) cands.push({ kind: 'take', tx: e.x, tz: e.z, spin });
  }
  return cands;
}
const solveFor = (c, stones, side) => (c.kind === 'take' ? solveTake(c.tx, c.tz, c.spin) : solveDraw(stones, side, c.tx, c.tz, c.spin));
// Planner: 1 ply for everyone; a thinker (think >= 0.85) with a reply left also asks "what is the rival's best answer to this?"
export function planShot(g, side, T) {
  const stones = g.stones, r = g.rng, opp = other(side); const cands = candidates(stones, side, T, r);
  const oppLeft = g.perSide - g.thrown[opp]; const deep = T.think >= 0.85 && oppLeft > 0;
  let best = null;
  for (const c of cands) {
    const sol = solveFor(c, stones, side); const res = simulateThrow(stones, side, { angle: sol.angle, spin: c.spin, w: sol.w });
    let v = evalStones(res.stones, side, g.hammer);
    if (deep) { let worst = Infinity; for (const rc of candidates(res.stones, opp, { think: 0.6, take: 1 }, () => 0.5)) { const rs = solveFor(rc, res.stones, opp); const rr = simulateThrow(res.stones.filter((x) => x.live), opp, { angle: rs.angle, spin: rc.spin, w: rs.w }); worst = Math.min(worst, evalStones(rr.stones, side, g.hammer)); } v = 0.35 * v + 0.65 * worst; }
    if (c.kind === 'take') v -= 0.05; v += r() * 0.08 * (1 - T.think);
    if (!best || v > best.v) best = { ...c, ...sol, v };
  }
  return best || { kind: 'draw', tx: 0, tz: SHEET.TEE, spin: 1, ...solveDraw(stones, side, 0, SHEET.TEE, 1), v: 0 };
}

// ======================================================================================================================== human-like bot
// Plays like a person: aims with the arrow keys (angle steps), times the weight needle (sd by skill), chooses shots with a simpler
// eye (the same planner with fewer candidates) and sweeps when its stone looks short.
export const BOT_SKILLS = {
  novice: { aSd: 0.008, wSd: 0.09, sweep: 0.3, think: 0.3, take: 0.25 },
  decent: { aSd: 0.005, wSd: 0.055, sweep: 0.55, think: 0.6, take: 0.5 },
  strong: { aSd: 0.0036, wSd: 0.038, sweep: 0.75, think: 0.85, take: 0.7 },
  perfect: { aSd: 0.0, wSd: 0.0, sweep: 1, think: 1, take: 1 },
};
export class CurlingBot extends CurlingAI {
  constructor({ skill = 'decent', style = 'normal' } = {}) { super({ tier: 'medium' }); this.T = { ...this.T, ...(BOT_SKILLS[skill] || BOT_SKILLS.decent) }; this.style = style; }
  think(g, side, dt) {
    if (this.style === 'blast' && g.thrower === side && g.state === 'aim') { if (!this.plan) this.plan = { kind: 'take', angle: 0, spin: 1, w: 1, tz: 99 }; if ((this.wait = (this.wait ?? 0.5) - dt) <= 0) { this.wait = 0.5; g.shot.angle = g.gauss() * this.T.aSd; g.release(clamp(1 - Math.abs(g.gauss()) * this.T.wSd, 0, 1)); } return; } // exploit check: hurl every stone
    super.think(g, side, dt);
  }
}

export function simMatch({ seed = 1, player, rival, ends = 2, stones = 4 } = {}) {
  const g = new CurlingGame({ seed, ends, stones, hammer: seed % 2 ? 'player' : 'rival' });
  g.setController('player', player); g.setController('rival', rival);
  while (g.state !== 'over' && g.t < 1800) g.update(0.1);
  return { winner: g.winner, score: { ...g.score }, t: g.t, stats: g.stats };
}
