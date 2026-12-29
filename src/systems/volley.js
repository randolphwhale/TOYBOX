// W6-02 Volley rules (net sports). Tennis, volleyball, badminton, table tennis and a dodgeball match mode.
// ctx.volley = VolleyHub (created by the first volley_net / volley_controller / volley_rival part; one 'post' system).
//   Every volley_net is its own court (Court): frame = net position (player side -Z, rival side +Z), dims from courtDims().
//   The ACTIVE court is the one the player stands on (bounds + 3 m); only it runs rules, the others wait (scores kept).
//   volley_controller binds to the nearest net (<= 30 m): sport ('auto' = the net's), points / games to win, skill, etc.
//   volley_rival binds to the nearest net: AI returner (team rival | player partner) that runs to the predicted hit point
//   and hits back with error by skill (1-5). A court with no rival AI spawns one. Missing balls are spawned.
// Rules (net sports): the ball touching down out of bounds or on the hitter's own side = point to the other side; a
//   touchdown in the receiver's court beyond the allowed bounces (tennis / table tennis 1, volleyball / badminton 0) =
//   point to the hitter. Serve -> rally -> point (1.8 s) -> serve. Tennis counts 15/30/40/deuce/advantage games
//   (ctx.game.score gets +1 per game); rally sports count points (ctx.game.score +1 per point, win by 2).
//   Player hits: any touch on the ball (racket swing, punch, bump) or Attack while it is within reach turns into an aimed
//   shot over the net (aim = your facing; jump + hit a high ball = smash). Auto-swing option for little players.
// Dodgeball: balls are carried / thrown with the normal carry button; a live throw that hits an opponent scores; Attack
//   right before a rival's throw reaches you = CATCH (+1). Hit players are stunned, hit AIs flop for a moment.
// Table tennis (fx_pingpong): by default a Table Tennis court is a MINIGAME station: walking up to the table shows a prompt,
//   {action} / {attack} opens src/minigames/pingpong/mode.js (its own close camera, controls, physics, rules to 11 / best of N,
//   rival AI tiers). The court's rules sleep while it runs; points still feed ctx.game.score, a won match wins the level /
//   fires the win channel. Controller props: minigame (off = the old walk-around rules), difficulty, bestOf, personality,
//   pace, hint. ctx.settings.volley may override them (QA).
// Events: ctx.events 'volley' {court, sport, kind:'start'|'hit'|'point'|'over', side, won, player, rival}.
import { strikeBtn } from '../input/strike.js';
import * as THREE from 'three';
import { Actor } from '../play/Actor.js';
import { angleApproach, approach, clamp } from '../core/math.js';
import { ballisticVel } from './sports.js';
import { teamPlayerMesh } from './match.js';
import { VolleyHud } from '../ui/hud/volley.js';
import { MinigamePrompt } from '../ui/minigames/prompt.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3();
const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; // ~[-1, 1], peaked at 0
const other = (s) => (s === 'player' ? 'rival' : 'player');
const sgn = (s) => (s === 'player' ? -1 : 1);

export const SPORTS = ['tennis', 'volleyball', 'badminton', 'tabletennis', 'dodgeball'];
export const SPORT_LABEL = { tennis: 'Tennis', volleyball: 'Volleyball', badminton: 'Badminton', tabletennis: 'Table Tennis', dodgeball: 'Dodgeball' };
// halfLen / halfW: court half sizes (m); net: net top above the playing surface; floor: court slab thickness; table: table
// height (table tennis); bounces allowed in the receiver's court; apex: shot height over the higher end; hitH: AI contact
// height above the surface; reach: player reach (m); target: points (games for tennis) to win.
export const SPORT_DEFS = {
  tennis: { halfLen: 9, halfW: 4.5, net: 1.05, band: 0, floor: 0.15, table: 0, bounces: 1, apex: 1.5, hitH: 0.95, reach: 1.8, target: 2, scoring: 'tennis', balls: ['champ_tennis_ball', 'volley_pingpong_ball'], racket: true, court: 0x3b7dd8, out: 0x4f9a5a, speed: 1 },
  volleyball: { halfLen: 7, halfW: 4.5, net: 2.45, band: 1.0, floor: 0.15, table: 0, bounces: 0, apex: 2.4, hitH: 1.7, reach: 1.9, target: 11, scoring: 'rally', balls: ['champ_volleyball', 'champ_beach_ball'], racket: false, court: 0xf2d38a, out: 0xe2bd6c, speed: 0.95 },
  badminton: { halfLen: 6.5, halfW: 3.2, net: 1.55, band: 0.7, floor: 0.15, table: 0, bounces: 0, apex: 2.2, hitH: 1.8, reach: 1.9, target: 11, scoring: 'rally', balls: ['champ_shuttlecock', 'volley_pingpong_ball'], racket: true, court: 0x3fa66a, out: 0x2f7d50, speed: 0.95 },
  tabletennis: { halfLen: 3, halfW: 1.8, net: 0.32, band: 0, floor: 0.15, table: 1.0, bounces: 1, apex: 0.75, hitH: 0.45, reach: 2.6, target: 11, scoring: 'rally', balls: ['volley_pingpong_ball', 'champ_tennis_ball'], racket: true, court: 0x2364a8, out: 0x58627e, speed: 0.8, serveAlt: 2 },
  dodgeball: { halfLen: 8, halfW: 5, net: 0, band: 0, floor: 0.15, table: 0, bounces: 0, apex: 0.6, hitH: 1, reach: 2, target: 5, scoring: 'hits', balls: ['champ_dodgeball', 'champ_kickball'], racket: false, court: 0xd9a35b, out: 0xb98443, speed: 1 },
};
export const sportOf = (s) => (SPORTS.includes(s) ? s : 'tennis');
// local court frame dims for a net part (also used by buildMesh / colliders)
export function courtDims(sport, props = {}) {
  const s = sportOf(sport), D = SPORT_DEFS[s];
  const L = +props.length > 0 ? clamp(+props.length / 2, 2, 30) : D.halfLen, W = +props.width > 0 ? clamp(+props.width / 2, 1.2, 20) : D.halfW;
  const floor = props.floor === false ? 0 : D.floor;
  const surfY = floor + D.table;
  return { ...D, sport: s, halfLen: L, halfW: W, floor, surfY, netTop: surfY + D.net, margin: s === 'tabletennis' ? 2.6 : 1.6 };
}

// ------------------------------------------------------------------ hub (one per play session)
export function volleyHub(ctx) {
  let h = ctx.volley;
  if (!h || h.disposed) h = ctx.volley = new VolleyHub(ctx);
  return h;
}
export class VolleyHub {
  constructor(ctx) {
    this.ctx = ctx; this.disposed = false; this.nets = []; this.ais = []; this.ctrls = []; this.active = null; this.t = 0; this.hud = null; this.marker = null;
    this.unreg = ctx.registerSystem?.(this, { phase: 'post', name: 'volley', pausable: true }) || null;
  }
  add(list, e) { if (!this[list].includes(e)) this[list].push(e); }
  remove(list, e) {
    const a = this[list], i = a.indexOf(e); if (i >= 0) a.splice(i, 1);
    if (list === 'nets' && e.court) { if (this.active === e.court) this.active = null; e.court.dispose(); }
    if (!this.nets.length && !this.ais.length && !this.ctrls.length) this.dispose();
  }
  courtNear(pos, maxD = 30) {
    let best = null, bd = maxD * maxD;
    for (const n of this.nets) { if (n.alive === false) continue; const d = n.pos.distanceToSquared(pos); if (d < bd) { bd = d; best = n; } }
    return best ? best.court : null;
  }
  update(dt) {
    if (this.disposed) return;
    const ctx = this.ctx; this.t += dt;
    for (const c of this.ctrls) if (!c._court) { const ct = this.courtNear(c.pos); if (ct) { c._court = ct; ct.ctrl = c; ct.configure(); } }
    for (const a of this.ais) if (!a.court) a.court = this.courtNear(a.pos);
    const p = ctx.player; let act = null;
    if (p && p.pos && !p.dead) {
      if (this.active && !this.active.disposed && this.active.contains(p.pos, 1.5)) act = this.active;
      else for (const n of this.nets) { if (n.court && !n.court.disposed && n.court.contains(p.pos, 1)) { act = n.court; break; } }
      if (!act && this.active && !this.active.disposed && this.active.contains(p.pos, 4)) act = this.active; // hysteresis
    }
    if (act !== this.active) { this.active?.deactivate(); this.active = act; act?.activate(); }
    if (act) act.update(dt);
    for (const n of this.nets) n.court?.countWin(dt);
  }
  frameUpdate(dt) {
    if (this.disposed) return;
    const c = this.active;
    if (!this.hud && c && !c.miniOn && typeof document !== 'undefined') { try { this.hud = new VolleyHud(); } catch (e) { this.hud = null; } }
    try { this.hud?.update(c && !c.miniOn ? c : null, dt); } catch (e) { console.error('[volley hud]', e); }
    // minigame stations: the prompt while idle, the minigame's own frame (input, view, HUD) while it runs
    const want = c && c.miniOn && !c.mini && !c._opening && c.ctx.player && !c.ctx.player.dead ? c.miniPrompt() : null;
    if (want && !this.prompt && typeof document !== 'undefined') { try { this.prompt = new MinigamePrompt(); } catch (e) { this.prompt = null; } }
    this.prompt?.show(want);
    try { c?.mini?.frame(dt); } catch (e) { console.error('[volley minigame]', e); }
    this._marker(c);
  }
  _marker(c) {
    const ctx = this.ctx, root = ctx.root || ctx.scene; if (!root) return;
    if (!this.marker) {
      const g = new THREE.RingGeometry(0.32, 0.46, 28); g.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
      this.marker = new THREE.Mesh(g, m); this.marker.renderOrder = 5; this.marker.visible = false; root.add(this.marker);
    }
    const mk = this.marker, show = !!(c && c.pred.show);
    mk.visible = show;
    if (show) { mk.position.copy(c.pred.land); mk.position.y += 0.03; const s = 0.8 + 0.25 * Math.sin(this.t * 12); mk.scale.set(s, 1, s); mk.material.color.setHex(c.pred.mine ? 0xffe14d : 0xff6b6b); }
  }
  dispose() {
    if (this.disposed) return; this.disposed = true;
    try { this.unreg?.(); } catch (e) {}
    for (const n of this.nets) n.court?.dispose();
    try { this.hud?.dispose(); } catch (e) {} this.hud = null;
    try { this.prompt?.dispose(); } catch (e) {} this.prompt = null;
    if (this.marker) { this.marker.parent?.remove(this.marker); this.marker.geometry.dispose(); this.marker.material.dispose(); this.marker = null; }
    if (this.ctx.volley === this) this.ctx.volley = null;
  }
}

// ------------------------------------------------------------------ court (rules for one net)
export class Court {
  constructor(net, ctx) {
    this.net = net; this.ctx = ctx; this.ctrl = null; this.disposed = false;
    this.netSport = sportOf(net.part?.props?.sport);
    this.A = new THREE.Vector3(); this.L = new THREE.Vector3(); this.c = new THREE.Vector3();
    this.pred = { show: false, mine: true, land: new THREE.Vector3(), hit: new THREE.Vector3(), t: 0 };
    this.configure();
  }
  configure() {
    const P = this.ctrl?.part?.props || {}, S = this.ctx.settings?.volley || {};
    const want = S.sport || P.sport; this.sport = want && want !== 'auto' && SPORTS.includes(want) ? want : this.netSport;
    this.D = courtDims(this.sport, this.net.part?.props || {});
    const tg = +(S.target ?? P.target); this.target = Number.isFinite(tg) && tg > 0 ? Math.round(tg) : this.D.target;
    const sk = +(S.skill ?? P.skill); this.skill = Number.isFinite(sk) && sk > 0 ? clamp(sk, 1, 5) : 0; // 0 = each rival's own
    this.autoSwing = !!(S.autoSwing ?? P.autoSwing);
    this.giveRacket = (P.giveRacket ?? true) !== false; this.winLevel = (S.winLevel ?? P.winLevel ?? true) !== false; this.winChannel = typeof P.winChannel === 'string' ? P.winChannel : '';
    this.ballCount = clamp(Math.round(+P.balls || 3), 1, 6);
    this.label = SPORT_LABEL[this.sport];
    // table tennis plays as a close-up minigame unless the maker turns it off
    const mg = S.minigame ?? P.minigame; this.miniOn = this.sport === 'tabletennis' && mg !== false && mg !== 'off';
    const pick = (k, d) => S[k] ?? P[k] ?? d;
    this.miniCfg = { difficulty: String(pick('difficulty', 'choose')), bestOf: Math.round(+pick('bestOf', 1)) || 1, personality: String(pick('personality', 'allround')), pace: String(pick('pace', 'normal')), hint: String(pick('hint', 'auto')), points: this.target };
    if (this.mini) { try { this.mini.exit('reconfigured'); } catch (e) {} this.mini = null; }
    this.started = false; this.reset();
  }
  reset() {
    this.state = 'idle'; this.stateT = 0; this.t = 0; this.server = 'player'; this.lastHitter = null; this.bounces = 0; this.prevVy = 0; this.rallyHits = 0;
    this.pts = { player: 0, rival: 0 }; this.games = { player: 0, rival: 0 }; this.totalPts = 0; this.banner = null; this.result = null; this.swingT = 0; this.hitT = -9;
    this.serverAI = null; this.chaser = { player: null, rival: null }; this.version = (this.version | 0) + 1; this._overT = 0; this._sent = false; this._pushT = -9; this.lastShot = null;
  }
  get dodge() { return this.sport === 'dodgeball'; }
  get aisHere() { const h = this.ctx.volley; return h ? h.ais.filter((a) => a.court === this && a.alive !== false) : []; }
  // frame
  frame() {
    const n = this.net, y = n.yaw; this.c.copy(n.pos); this.A.set(Math.sin(y), 0, Math.cos(y)); this.L.set(Math.cos(y), 0, -Math.sin(y));
    this.surfY = n.pos.y + this.D.surfY; this.netTopY = n.pos.y + this.D.netTop;
  }
  toCourt(p, out = { a: 0, l: 0 }) { const dx = p.x - this.c.x, dz = p.z - this.c.z; out.a = dx * this.A.x + dz * this.A.z; out.l = dx * this.L.x + dz * this.L.z; return out; }
  fromCourt(a, l, y, out = new THREE.Vector3()) { return out.set(this.c.x + this.A.x * a + this.L.x * l, y, this.c.z + this.A.z * a + this.L.z * l); }
  sideAt(p) { return this.toCourt(p, _q).a < 0 ? 'player' : 'rival'; }
  contains(p, m = 0) { this.frame(); const q = this.toCourt(p, _q); const D = this.D; return Math.abs(q.a) <= D.halfLen + D.margin + m && Math.abs(q.l) <= D.halfW + D.margin + m && p.y > this.net.pos.y - 3 && p.y < this.net.pos.y + 8; }
  // ---- lifecycle
  activate() {
    this.frame();
    if (this.miniOn) { if (!this.started) this.start(); this.state = 'station'; this.stateT = 0; this.banner = null; return; }
    if (!this.started) this.start();
    else if (this.state !== 'over') { if (this.dodge) { this.state = 'play'; this.stateT = 0; } else this.toServe('player', true); }
    this.banner = { text: this.label, sub: this.dodge ? `First to ${this.target} hits` : this.D.scoring === 'tennis' ? `First to ${this.target} game${this.target > 1 ? 's' : ''}` : `First to ${this.target}`, t: 2.4, side: null };
  }
  deactivate() { if (this.mini) { try { this.mini.exit('left'); } catch (e) {} this.mini = null; } this.pred.show = false; if (this.state === 'rally') this.state = 'serve'; for (const b of this.balls || []) { if (b?.carriedBy && b.carriedBy !== this.ctx.player) b.carriedBy = null; } }
  start() {
    const ctx = this.ctx; this.started = true; this.frame(); this.reset(); this.balls = [];
    // balls
    const D = this.D, want = this.dodge ? this.ballCount : 1, R = D.halfLen + D.margin + 3;
    const ids = D.balls;
    const near = ctx.world?.entitiesInRadius?.(this.c, R + D.halfW, (e) => e.isProp && e.alive !== false && ids.includes(e.rec?.id)) || [];
    near.sort((x, y) => x.pos.distanceToSquared(this.c) - y.pos.distanceToSquared(this.c));
    for (const e of near) { if (this.balls.length >= want) break; if (this.contains(e.pos, 2)) this.balls.push(e); }
    const reg = ctx.registry;
    const type = ids.find((id) => reg?.getDef?.(id)) || null;
    for (let i = this.balls.length; i < want && type; i++) {
      const l = want > 1 ? (i - (want - 1) / 2) * (D.halfW * 1.6 / Math.max(1, want - 1)) : 0;
      const p = this.fromCourt(this.dodge ? (i % 2 ? 1.6 : -1.6) : -D.halfLen * 0.5, l, this.surfY + 1.2, _a);
      try { const e = ctx.spawn(type, { pos: [p.x, p.y, p.z] }); if (e) this.balls.push(e); } catch (err) { console.error(err); }
    }
    this._orig = this.balls.map((b) => ({ b, carry: b.carryable, kick: b.kickable }));
    for (const b of this.balls) { if (!this.dodge) b.carryable = false; b.kickable = !!this.dodge; b._volleyCourt = this; }
    this.ball = this.balls[0] || null;
    // rivals: ensure at least one AI on the rival side
    if (!this.aisHere.some((a) => a.side === 'rival') && reg?.getDef?.('volley_rival')) {
      const p = this.fromCourt(D.halfLen * 0.7 + (D.table ? D.margin * 0.4 : 0), 0, this.net.pos.y + D.floor, _a);
      try { const e = ctx.spawn('volley_rival', { pos: [p.x, p.y, p.z], yawRad: this.net.yaw + Math.PI, props: { skill: this.skill || 3 } }); if (e) e.court = this; } catch (err) { console.error(err); }
    }
    // gear
    if (this.giveRacket && D.racket && !this.miniOn) { try { if (reg?.getDef?.('gear_champ_tennis_racket') && !ctx.equipment?.has?.('champ_tennis_racket')) ctx.equipment?.give?.('champ_tennis_racket'); } catch (e) {} }
    this.emit('start');
    if (this.dodge) { this.state = 'play'; this.stateT = 0; this.banner = { text: 'DODGEBALL!', sub: `First to ${this.target} hits`, t: 2.4 }; }
    else if (this.miniOn) { this.state = 'station'; this.stateT = 0; }
    else this.toServe('player', true);
  }
  emit(kind, extra = {}) { try { this.ctx.events?.emit?.('volley', { court: this, sport: this.sport, kind, player: this.scoreOf('player'), rival: this.scoreOf('rival'), ...extra }); } catch (e) {} }
  scoreOf(side) { return this.D.scoring === 'tennis' ? this.games[side] : this.pts[side]; }
  dispose() {
    if (this.disposed) return; this.disposed = true;
    if (this.mini) { try { this.mini.exit('disposed'); } catch (e) {} this.mini = null; }
    for (const o of this._orig || []) { if (o.b && o.b.alive !== false) { o.b.carryable = o.carry; o.b.kickable = o.kick; if (o.b.carriedBy && o.b.carriedBy !== this.ctx.player) o.b.carriedBy = null; o.b._volleyCourt = null; } }
    this.balls = []; this.ball = null;
  }
  // ---- per substep (active court only)
  update(dt) {
    if (this.disposed) return;
    const ctx = this.ctx; this.t += dt; this.stateT += dt; this.frame();
    if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null;
    const atk = strikeBtn(ctx.input)?.pressed; if (atk) { this.swingT = SWING_BUF; } else if (this.swingT > 0) this.swingT -= dt;
    this.balls = (this.balls || []).filter((b) => b && b.alive !== false);
    if (!this.balls.length) { if (this.stateT > 1) { this.started = false; this.start(); } return; }
    this.ball = this.balls[0];
    if (this.miniOn) return this._stationStep(dt);
    this._keepSide(dt);
    if (this.dodge) this._dodgeStep(dt); else this._netStep(dt);
    if (this.state === 'over') this._overStep(dt);
  }
  _keepSide(dt) {
    const p = this.ctx.player; if (!p?.pos || p.dead || this.state === 'over') return;
    const q = this.toCourt(p.pos, _q), D = this.D;
    if (q.a > 0.35 && Math.abs(q.l) < D.halfW + D.margin && q.a < D.halfLen + D.margin) {
      p.addExternalVelocity?.(_v.copy(this.A).multiplyScalar(-Math.min(9, 3 + q.a * 6)));
      if (this.t - this._pushT > 4) { this._pushT = this.t; this.banner = { text: 'Your side!', sub: 'Stay on the near half', t: 1.2 }; }
    }
  }
  // ================================================= minigame station (table tennis)
  get rivalName() { const a = this.aisHere.find((x) => x.side === 'rival'); return a?.name && a.name !== 'Rival' ? a.name : 'Rival'; }
  miniPrompt() { const c = this.miniCfg; return { key: '{action}', verb: 'Play' }; }
  _stationStep(dt) {
    const ctx = this.ctx, p = ctx.player, b = this.ball;
    if (this.mini) { this.mini.step(dt); return; }
    // the ball waits on the near half of the table
    if (b && !b.carriedBy) { const q = this.toCourt(b.pos, _q); if (Math.abs(q.a) > this.D.halfLen || Math.abs(q.l) > this.D.halfW || b.pos.y < this.surfY - 0.3) this._holdAt(b, this.fromCourt(-this.D.halfLen * 0.4, 0, this.surfY + (b.rec?.radius ?? 0.12) + 0.02, _a)); }
    if (!p?.pos || p.dead || this._opening) return;
    const inp = ctx.input; if (!(inp?.action?.pressed || strikeBtn(inp)?.pressed)) return;
    if (!this.contains(p.pos, 0.5)) return;
    this.openMinigame();
  }
  openMinigame() {
    if (this.mini || this._opening) return; this._opening = true;
    const ver = this.version, cfg = this.miniCfg;
    import('../minigames/pingpong/mode.js').then(({ PingPongMode }) => {
      this._opening = false; if (this.disposed || this.version !== ver || this.ctx.volley?.active !== this) return;
      let diff = cfg.difficulty;
      if (diff === 'auto') { const sk = this.skill || this.aisHere.find((a) => a.side === 'rival')?.skill0 || 3; diff = sk <= 2 ? 'easy' : sk === 3 ? 'medium' : sk === 4 ? 'hard' : 'pro'; }
      this.mini = new PingPongMode(this, this.ctx, { ...cfg, difficulty: diff, rivalName: this.rivalName,
        onPoint: (side) => { this._score(side, 1); this.emit('point', { side, why: 'minigame' }); },
        onMatch: ({ won }) => { this.emit('over', { side: won ? 'player' : 'rival', won }); if (won && this.winChannel && !this._sent) { this._sent = true; try { this.ctx.signals?.set?.(this.winChannel, true); } catch (e) {} } },
        onExit: (res) => this._miniClosed(res) });
      this.mini.open(); this.emit('start', { minigame: true });
    }).catch((e) => { this._opening = false; console.error('[volley minigame]', e); });
  }
  _miniClosed(res) {
    this.mini = null; this.state = 'station'; this.stateT = 0;
    if (res?.won && this.winLevel && !this._won) { this._won = true; this._winT = 0.4; }
  }
  // the level is won a moment after the table closes, in game time: a pause does not use the moment up
  countWin(dt) { if (this._winT > 0 && (this._winT -= dt) <= 0) { try { this.ctx.game?.win?.({ force: true }); } catch (e) { console.error(e); } } }
  // ================================================= net sports
  _holdAt(b, pos) { b.pos.copy(pos); b.body.vel.set(0, 0, 0); b.body.grounded = false; b.wake?.(); b.sleepT = 0; b.lastTouch = 'volley'; b.thrownT = 0; this.prevVy = 0; }
  toServe(side, quiet = false) {
    this.state = 'serve'; this.stateT = 0; this.server = side; this.lastHitter = null; this.bounces = 0; this.rallyHits = 0; this.pred.show = false;
    const ais = this.aisHere.filter((a) => a.side === side);
    this.serverAI = side === 'player' && this.ctx.player && !this.ctx.player.dead ? null : ais[0] || null;
    if (side === 'rival' && !this.serverAI) this.serverAI = null;
    this.serveL = (this.totalPts % 2 ? -1 : 1) * Math.min(1.6, this.D.halfW * 0.4);
    if (!quiet) sound(this.ctx, 'whistle', { pos: this.net.pos, volume: 0.6 });
  }
  servePos(side, out) { const D = this.D; return this.fromCourt(sgn(side) * (D.halfLen + (D.table ? 0.9 : -0.3)), this.serveL, this.net.pos.y + D.floor, out); }
  _netStep(dt) {
    const ctx = this.ctx, b = this.ball, p = ctx.player, D = this.D;
    if (this.state === 'serve') {
      if (this.server === 'player' || !this.serverAI) {
        if (this.server === 'rival') { this._holdAt(b, this.servePos('rival', _a).setY(this.surfY + 1.4)); if (this.stateT > 1.4) this.hitBy('rival', null, {}); return; }
        if (!p?.pos) return;
        const f = _b.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        this._holdAt(b, _a.copy(p.pos).addScaledVector(f, 0.55).setY(p.pos.y + 1.45 + Math.sin(this.t * 5) * 0.06));
        if ((this.swingT > 0 && this.stateT > 0.35) || this.stateT > 9 || (this.autoSwing && this.stateT > 1.6)) { this.swingT = 0; this.hitBy('player', p, { serve: true, q: this.autoSwing ? 0.8 : 0.85 }); }
      } else {
        const ai = this.serverAI; if (ai.alive === false) { this.serverAI = null; return; }
        this._holdAt(b, _a.copy(ai.pos).addScaledVector(_b.set(Math.sin(ai.yaw), 0, Math.cos(ai.yaw)), 0.5).setY(ai.pos.y + 1.4 + Math.sin(this.t * 5) * 0.05));
        if (ai.readyServe && this.stateT > 1.4) ai.serve(this);
        else if (this.stateT > 5) ai.serve(this);
      }
      return;
    }
    if (this.state === 'point') { if (b && !b.carriedBy) { /* let it roll */ } if (this.stateT > 1.8) this._afterPoint(); return; }
    if (this.state !== 'rally') return;
    // someone else's touch (racket swing, punch, header, thrown...) = the player's shot
    if (b.lastTouch === 'player' || b.carriedBy === p) {
      if (b.carriedBy === p) { try { p.loadout?.carry?.drop?.(); } catch (e) {} b.carriedBy = null; }
      if (this.canHit('player', b)) { this.hitBy('player', p, { q: this.contactQ(p, b, D.reach, 0.12) }); return; }
      b.lastTouch = 'volley'; b.thrownT = 0;
    }
    // Attack (or auto-swing) with the ball in reach
    if ((this.swingT > 0 || this.autoSwing) && this.playerInReach()) {
      const early = this.autoSwing ? 0.1 : SWING_BUF - this.swingT; // s between the press and the contact
      this.swingT = 0; const smash = p.grounded === false && b.pos.y > this.netTopY + 0.6 && !D.table;
      const q = this.autoSwing ? 0.7 : this.contactQ(p, b, D.reach, early);
      try { p.model?.swingAnim?.({ anim: smash ? 'slashD' : 'slashR', dur: 0.3, active: [0.02, 0.15], color: 0xd7f04a }); } catch (e) {}
      this.hitBy('player', p, { smash, q }); return;
    }
    // touchdown detection (bounce = vertical velocity flips up / stops)
    const vy = b.body.vel.y;
    if (this.prevVy < -1.2 && vy > -0.05 && b.pos.y < this.surfY + 0.9) this._touch(b.pos);
    else if (b.pos.y < this.surfY - (D.table ? D.table + 0.5 : 2.5)) this._touch(b.pos, true);
    this.prevVy = vy;
    if (this.state !== 'rally') return;
    // prediction for AIs + landing marker
    this._predict(b);
    if (b.asleep || this.stateT > 40) this.award(other(this.lastHitter || 'rival'), 'DEAD BALL');
  }
  playerInReach() {
    const p = this.ctx.player, b = this.ball;
    return !!(p?.pos && !p.dead && b?.pos && this.canHit('player', b) && this.inReach(p, b, this.D.reach, -0.7, p.grounded === false ? 3.6 : 3.0));
  }
  swingHint() {
    if (this.state !== 'rally' || this.dodge || this.autoSwing) return '';
    const p = this.ctx.player, b = this.ball;
    if (this.playerInReach()) {
      if (!this.D.table && p.grounded === false && b.pos.y > this.netTopY + 0.6) return '{attack} Smash now!';
      return this.contactQ(p, b, this.D.reach, 0) >= 0.8 ? '{attack} Sweet spot!' : '{attack} Return now';
    }
    return this.t < this.contactUntil ? this.contactText : '';
  }
  // contact quality 0..1: where the ball is relative to the hitter's sweet spot (an arm + racket away, about contact height)
  // and, for the hero, how long before the contact the button was pressed (a held / mashed swing is a late, weak one)
  contactQ(who, b, reach, early = 0.1) {
    const D = this.D, d = Math.hypot(b.pos.x - who.pos.x, b.pos.z - who.pos.z), dy = b.pos.y - (who.pos.y + D.hitH * 0.6 + 0.4);
    const geo = 1 - Math.pow(clamp(Math.abs(d - reach * 0.45) / (reach * 0.65), 0, 1), 1.6) * 0.75 - Math.pow(clamp(Math.abs(dy) / 2.2, 0, 1), 1.5) * 0.35;
    const tim = 1 - clamp((early - 0.12) / (SWING_BUF - 0.12), 0, 1) * 0.55;
    // hitting on the run: be in position (design doc 5.1) - a full sprint through the ball costs control
    const v = who.vel || who.body?.vel, run = v ? Math.hypot(v.x, v.z) : 0, set = 1 - clamp((run - 2.5) / 9, 0, 0.4);
    return clamp(geo * tim * set, 0.05, 1);
  }
  canHit(side, b = this.ball) {
    if (this.state !== 'rally' || this.lastHitter === side) return false;
    const a = this.toCourt(b.pos, _q).a; return a * sgn(side) > -0.6;
  }
  inReach(who, b, reach, dy0, dy1) {
    const dx = b.pos.x - who.pos.x, dz = b.pos.z - who.pos.z, dy = b.pos.y - who.pos.y;
    return dx * dx + dz * dz < reach * reach && dy > dy0 && dy < dy1;
  }
  get g() { const b = this.ball; return 30 * (b?.rec?.gravityScale ?? 1) * (this.ctx.gravityScale ?? 1); }
  // aimed shot over the net. o: {depth (0..1 of the half), lat (m), smash, serve, err (m), net (aim into the net)}
  hitBy(side, who, o = {}) {
    const ctx = this.ctx, b = this.ball, D = this.D; if (!b) return;
    if (side === 'player' && !o.serve && o.q != null) {
      this.contactUntil = this.t + 0.7;
      this.contactText = o.q >= 0.8 ? 'Clean contact!' : o.q >= 0.55 ? 'Good return' : 'Off centre · steady your feet';
    }
    const dest = other(side), s = sgn(dest);
    let depth = o.depth, lat = o.lat;
    if (who && who === ctx.player) { // aim with the player's facing (relative to the court axis)
      const fl = Math.sin(who.yaw) * this.L.x + Math.cos(who.yaw) * this.L.z;
      lat = clamp(fl * 1.25, -1, 1) * D.halfW * 0.78 + rnd(-0.3, 0.3);
      depth = o.smash ? rnd(0.35, 0.6) : rnd(0.5, 0.82);
    }
    if (depth == null) depth = rnd(0.45, 0.8);
    if (lat == null) lat = rnd(-0.7, 0.7) * D.halfW;
    if (o.serve && D.scoring !== 'tennis') depth = Math.max(depth, 0.45);
    // execution error from the stroke quality (same model for the hero and the AIs): a poor contact sprays the ball, may
    // net it; aiming wide / deep and smashing add risk. Before this the hero's shots were always perfect and only the AI erred.
    if (o.q != null) {
      const q = clamp(o.q, 0, 1), risk = 1 + Math.abs(lat ?? 0) / D.halfW * 0.4 + (o.smash ? 0.35 : 0);
      o.err = (o.err || 0) + (1 - q) * D.halfW * 1.25 * risk; // gauss() spans +-1 (sigma ~0.33): ~0.4 halfW sigma at q = 0
      if (!o.serve && !o.net && Math.random() < (1 - q) * (1 - q) * 0.25) o.net = true;
    }
    let ta = s * D.halfLen * depth, tl = clamp(lat, -D.halfW * 0.92, D.halfW * 0.92);
    if (o.err) { ta += gauss() * o.err; tl += gauss() * o.err; }
    const r = b.rec?.radius ?? 0.15;
    const tgt = this.fromCourt(ta, tl, this.surfY + r, _c), from = b.pos, g = this.g;
    let apex = o.smash ? 0.15 : D.apex * (o.serve ? 1.1 : 1) * rnd(0.85, 1.2);
    const v = _v; const q0 = this.toCourt(from, _q2);
    for (let i = 0; i < 8; i++) { // raise the arc until it clears the net (unless deliberately netted)
      ballisticVel(from, tgt, apex, g, v);
      const va = v.x * this.A.x + v.z * this.A.z; if (Math.abs(va) < 1e-3) break;
      const tn = -q0.a / va; if (tn <= 0) break;
      const yn = from.y + v.y * tn - 0.5 * g * tn * tn;
      const need = this.netTopY + r + (o.net ? -0.5 : 0.18);
      if (o.net ? yn < need : yn >= need) break;
      apex = o.net ? Math.max(0.05, apex * 0.5) : apex + 0.45;
    }
    b.carriedBy = null; b.wake?.(); b.body.vel.copy(v); b.body.grounded = false; b.sleepT = 0; b.lastTouch = 'volley'; b.thrownT = 0; b._hitSet?.clear?.();
    this.lastHitter = side; this.bounces = 0; this.prevVy = v.y; this.rallyHits++; this.hitT = this.t;
    if (this.state !== 'rally') { this.state = 'rally'; this.stateT = 0; }
    this.lastShot = { side, smash: !!o.smash, serve: !!o.serve };
    sound(ctx, D.racket ? 'clang' : 'kick', { pos: from, pitch: (D.table ? 1.9 : D.racket ? 1.5 : 1) + Math.random() * 0.15, volume: 0.7 });
    if (o.smash) { sound(ctx, 'swing', { pos: from, pitch: 0.8 }); try { ctx.camera?.shake?.(0.12, 140); } catch (e) {} burst(ctx, 'fire', from.clone(), { count: 6 }); }
    burst(ctx, 'star', from.clone(), { count: o.smash ? 8 : 4 });
    this.emit('hit', { side, smash: !!o.smash, serve: !!o.serve });
    this._predict(b);
  }
  _predict(b) {
    const P = this.pred, D = this.D, g = this.g, recv = other(this.lastHitter || 'player');
    P.mine = recv === 'player'; P.show = this.state === 'rally' && P.mine;
    const r = b.rec?.radius ?? 0.15, y0 = b.pos.y, vy = b.body.vel.y;
    const land = (yT) => { const d = vy * vy - 2 * g * (yT - y0); return d < 0 ? -1 : (vy + Math.sqrt(d)) / g; };
    const tl = Math.max(0, land(this.surfY + r));
    P.land.set(b.pos.x + b.body.vel.x * tl, this.surfY, b.pos.z + b.body.vel.z * tl);
    const th = land(this.surfY + D.hitH);
    if (th > 0) { P.hit.set(b.pos.x + b.body.vel.x * th, 0, b.pos.z + b.body.vel.z * th); P.t = th; }
    else { // below contact height: meet it after the bounce
      const k = D.bounces > 0 ? 0.45 : 0.1; P.hit.set(P.land.x + b.body.vel.x * k, 0, P.land.z + b.body.vel.z * k); P.t = tl + k;
    }
    // receiving side chaser (the human counts for the player side)
    const ais = this.aisHere.filter((a) => a.side === recv && !(a.outT > 0));
    let best = null, bd = Infinity;
    for (const a of ais) { const d = Math.hypot(a.pos.x - P.hit.x, a.pos.z - P.hit.z); if (d < bd) { bd = d; best = a; } }
    const pl = this.ctx.player;
    if (recv === 'player' && pl?.pos && Math.hypot(pl.pos.x - P.hit.x, pl.pos.z - P.hit.z) < bd + 1.2) best = null;
    this.chaser[recv] = best; this.chaser[this.lastHitter || 'rival'] = null;
  }
  _touch(pos, fell = false) {
    const D = this.D, q = this.toCourt(pos, _q), hitter = this.lastHitter || 'rival', recv = other(hitter), side = q.a < 0 ? 'player' : 'rival';
    const tol = (this.ball?.rec?.radius ?? 0.15) + 0.08;
    const onSurface = !fell && pos.y > this.surfY - 0.35;
    const inB = onSurface && Math.abs(q.a) <= D.halfLen + tol && Math.abs(q.l) <= D.halfW + tol;
    burst(this.ctx, 'dust', _a.copy(pos), { count: 4 });
    if (!inB) { if (this.bounces === 0) this.award(recv, this.rallyHits <= 1 && this.lastShot?.serve ? 'FAULT!' : 'OUT!'); else this.award(hitter, D.bounces ? 'WINNER!' : 'POINT!'); return; }
    if (side === hitter) { if (this.bounces === 0) this.award(recv, Math.abs(q.a) < 1.5 ? 'NET!' : 'FAULT!'); else this.award(hitter, 'WINNER!'); return; }
    this.bounces++;
    burst(this.ctx, 'ring', _a.copy(pos).setY(this.surfY + 0.05), { color: 0xffffff, size: 0.8 });
    if (this.bounces > D.bounces) this.award(hitter, this.rallyHits <= 1 && this.lastShot?.serve ? 'ACE!' : this.lastShot?.smash ? 'SMASH!' : D.bounces ? 'WINNER!' : 'IN!');
  }
  // point to `side`
  award(side, why = 'POINT!') {
    const ctx = this.ctx, D = this.D; if (this.state === 'over') return;
    this.pred.show = false; this.totalPts++;
    let sub = '', matchWon = null;
    if (D.scoring === 'tennis') {
      const P = this.pts; P[side]++;
      const me = P[side], op = P[other(side)];
      if (me >= 4 && me - op >= 2) {
        this.games[side]++; P.player = 0; P.rival = 0; sub = side === 'player' ? 'Game, you!' : 'Game, rival';
        this._score(side, 1);
        if (this.games[side] >= this.target) matchWon = side;
        this.server = other(this.server); // tennis: serve changes each game
      } else sub = tennisCall(P.player, P.rival);
    } else {
      this.pts[side]++; this._score(side, 1);
      const me = this.pts[side], op = this.pts[other(side)];
      if ((me >= this.target && me - op >= 2) || me >= this.target + 4) matchWon = side;
      sub = `${this.pts.player} - ${this.pts.rival}`;
      if (D.serveAlt) this.server = Math.floor(this.totalPts / D.serveAlt) % 2 ? 'rival' : 'player';
      else this.server = side; // rally scoring: the winner serves
    }
    const pos = this.ball?.pos?.clone() || this.c.clone();
    if (side === 'player') { burst(ctx, 'confetti', pos.setY(pos.y + 0.6), { count: 30 }); sound(ctx, 'coin', { pitch: 1.3 }); }
    else sound(ctx, 'whistle', { pos: this.net.pos, volume: 0.7 });
    for (const a of this.aisHere) if (a.side === side) a.cheer(1.2);
    this.banner = { text: why, sub: (side === 'player' ? 'Your point' : 'Rival point') + (sub ? ' · ' + sub : ''), t: 1.8, side };
    this.emit('point', { side, why });
    if (matchWon) return this._over(matchWon);
    if (this.dodge) return;
    this.state = 'point'; this.stateT = 0;
  }
  _score(side, n) {
    const ctx = this.ctx;
    try { ctx.game?.score?.add?.(side, n, 'volley'); } catch (e) { console.error(e); }
    if (side === 'player') { try { ctx.objectives?.report?.('score', { tag: 'volley', n: 1, points: n }); } catch (e) {} }
  }
  _afterPoint() { if (this.state !== 'over') this.toServe(this.server); }
  _over(side) {
    const ctx = this.ctx, won = side === 'player';
    this.state = 'over'; this.stateT = 0; this._overT = 0; this.pred.show = false;
    this.result = { won, player: this.scoreOf('player'), rival: this.scoreOf('rival') };
    this.banner = { text: won ? 'YOU WIN!' : 'RIVAL WINS', sub: `${this.label} ${this.result.player} - ${this.result.rival}` + (won ? '' : ' · rematch soon'), t: 4.5, side, big: true };
    if (won) { burst(ctx, 'confetti', this.c.clone().setY(this.surfY + 2), { count: 80 }); sound(ctx, 'cheer'); try { ctx.camera?.shake?.(0.1, 200); } catch (e) {} }
    else sound(ctx, 'whistle');
    for (const a of this.aisHere) a.cheer(a.side === side ? 4 : 0);
    this.emit('over', { side, won });
    if (won && this.winChannel && !this._sent) { this._sent = true; try { ctx.signals?.set?.(this.winChannel, true); } catch (e) {} }
  }
  _overStep(dt) {
    this._overT += dt;
    if (this.result?.won) { if (this.winLevel && this._overT > 3.5 && !this._won) { this._won = true; try { this.ctx.game?.win?.({ force: true }); } catch (e) { console.error(e); } } }
    else if (this._overT > 5.5) { // rematch
      const ver = this.version; this.reset(); this.version = ver + 1; this.started = true;
      this.banner = { text: 'REMATCH!', sub: this.label, t: 2 };
      if (this.dodge) { this.state = 'play'; this.stateT = 0; } else this.toServe('player');
    }
  }
  // ================================================= dodgeball
  _dodgeStep(dt) {
    const ctx = this.ctx, p = ctx.player, D = this.D;
    if (this.state !== 'play') return;
    for (const b of this.balls) {
      // the player's throws become live
      if (b._dbHeld && !b.carriedBy) { const sp = Math.hypot(b.body.vel.x, b.body.vel.y, b.body.vel.z); if (sp > 5) b._db = { side: 'player', by: p, t: 0 }; }
      b._dbHeld = b.carriedBy === p && !!p;
      const vy = b.body.vel.y;
      if (b._db) {
        b._db.t += dt;
        if ((b._prevVy < -1.2 && vy > -0.05 && b.pos.y < this.surfY + 0.9) || b._db.t > 2.5) b._db = null;
        else this._liveCheck(b);
      }
      b._prevVy = vy;
      // out of the arena: back to the centre line
      const q = this.toCourt(b.pos, _q);
      if (!b.carriedBy && (Math.abs(q.a) > D.halfLen + 5 || Math.abs(q.l) > D.halfW + 5 || b.pos.y < this.surfY - 4)) {
        if ((b._outT = (b._outT || 0) + dt) > 1.5) { b._outT = 0; this._holdAt(b, this.fromCourt(0, rnd(-1, 1) * D.halfW * 0.6, this.surfY + 1, _a)); b._db = null; burst(ctx, 'sparkle', b.pos.clone(), { count: 10 }); }
      } else b._outT = 0;
    }
    // catch: Attack with a rival's live ball about to hit you
    if (p?.pos && !p.dead && this.swingT > 0) {
      for (const b of this.balls) {
        if (!b._db || b._db.side === 'player') continue;
        const d = _a.set(p.pos.x - b.pos.x, p.pos.y + 0.9 - b.pos.y, p.pos.z - b.pos.z).length();
        if (d < 2.2) {
          b._db = null; this.swingT = 0; b.body.vel.set(0, 3, 0); b.lastTouch = 'player';
          burst(ctx, 'star', b.pos.clone(), { count: 10 }); sound(ctx, 'pickup', { pitch: 1.2 });
          this.award('player', 'CATCH!'); break;
        }
      }
    }
    this.pred.show = false;
  }
  _liveCheck(b) {
    const db = b._db, p = this.ctx.player, r = (b.rec?.radius ?? 0.3) + 0.5;
    const hits = (e, h = 0.9) => e && e.pos && Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) < r && b.pos.y > e.pos.y - 0.2 && b.pos.y < e.pos.y + h * 2;
    if (db.side === 'rival') {
      if (p && !p.dead && !(p.stunT > 0) && hits(p)) return this.dodgeHit(p, b);
      for (const a of this.aisHere) if (a.side === 'player' && !(a.outT > 0) && hits(a)) return this.dodgeHit(a, b);
    } else for (const a of this.aisHere) if (a.side === 'rival' && !(a.outT > 0) && a !== db.by && hits(a)) return this.dodgeHit(a, b);
  }
  dodgeHit(target, b) {
    const db = b._db; if (!db) return false; b._db = null;
    const ctx = this.ctx, side = db.side;
    const bv = b.body.vel; const hx = bv.x, hz = bv.z;
    bv.set(-hx * 0.25, 4, -hz * 0.25); b.body.grounded = false; b.lastTouch = null; b.thrownT = 0;
    burst(ctx, 'star', b.pos.clone(), { count: 10 }); sound(ctx, 'bounce', { pos: b.pos, volume: 1 }); try { ctx.hitstop?.(0.05); } catch (e) {}
    if (target === ctx.player) { try { target.stun?.(0.7); target.addExternalVelocity?.(_a.set(hx, 0, hz).normalize().multiplyScalar(6).setY(5)); } catch (e) {} }
    else target.knockOut?.(1.6, _a.set(hx, 0, hz));
    this.award(side, 'HIT!');
    return true;
  }
}
const _q = { a: 0, l: 0 }, _q2 = { a: 0, l: 0 };
const SWING_BUF = 0.35; // s an Attack press stays armed (pressed earlier than that = no swing)
export function tennisCall(p, r) {
  const N = ['0', '15', '30', '40'];
  if (p >= 3 && r >= 3) return p === r ? 'DEUCE' : p > r ? 'ADV YOU' : 'ADV RIVAL';
  return `${N[Math.min(3, p)]} - ${N[Math.min(3, r)]}`;
}

// ------------------------------------------------------------------ AI player (rival or partner)
export function racketMesh(kit, sport = 'tennis') {
  const g = kit.group(); g.name = 'racket';
  const pp = sport === 'tabletennis';
  const handle = kit.cyl(0.03, 0.03, pp ? 0.14 : 0.3, pp ? 0x8a5a2b : 0x2a3252, 8); g.add(handle);
  if (pp) { const pad = kit.cyl(0.16, 0.16, 0.03, 0xe03f3f, 18); pad.rotation.x = Math.PI / 2; pad.position.set(0, 0.28, 0.015); g.add(pad); }
  else {
    const ring = kit.torus(sport === 'badminton' ? 0.15 : 0.2, 0.025, sport === 'badminton' ? 0xffc61a : 0xd7f04a); ring.position.y = 0.28; g.add(ring);
    const str = kit.box(0.3, 0.32, 0.01, 0xffffff, { transparent: true, opacity: 0.45 }); str.position.y = 0.32; if (sport === 'badminton') str.scale.set(0.75, 0.75, 1); g.add(str);
  }
  g.rotation.x = -0.5; g.position.set(0, -0.5, 0.08);
  return g;
}
export function volleyPlayerMesh(kit, { team = 'rival', num = 9 } = {}) { return teamPlayerMesh(kit, { team: team === 'player' ? 'red' : 'blue', role: 'striker', sport: 'auto', num }); }

export class VolleyAI extends Actor {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.42, height: 1.65, hp: Infinity, stompable: false, contactDamage: 0, gravity: 40 });
    this.isVolleyAI = true; this.alwaysActive = true; this.friendly = true; this.noPush = false;
    this.side = part.props?.team === 'player' ? 'player' : 'rival';
    this.skill0 = clamp(+part.props?.skill || 3, 1, 5); this.name = String(part.props?.name || (this.side === 'player' ? 'Partner' : 'Rival'));
    this.court = null; this.vx = 0; this.vz = 0; this.stride = Math.random() * 6; this.swingA = 0; this.celebT = 0; this.outT = 0; this.whiffT = 0; this.cd = 0;
    this.readyServe = false; this.reactT = 0; this.hold = null; this.windT = 0; this.dodgeT = 0; this.wander = new THREE.Vector3(); this.wanderT = 0;
    const o = this.object3D, n = (k) => o.getObjectByName(k);
    this.rig = { body: n('body'), legL: n('legL'), legR: n('legR'), armL: n('armL'), armR: n('armR') };
    this._racketFor = null; this.body.stepHeight = 0.4;
    volleyHub(ctx).add('ais', this);
  }
  get skill() { return this.court?.skill || this.skill0; }
  get live() { const c = this.court; return !!(c && !c.disposed && c.ctx.volley?.active === c); }
  cheer(t) { this.celebT = Math.max(this.celebT, t); }
  knockOut(t, dir) { this.outT = t; this.dropHold(); if (dir) { this.body.vel.x = dir.x * 0.8; this.body.vel.z = dir.z * 0.8; } this.body.vel.y = 6; this.body.grounded = false; sound(this.ctx, 'bonk', { pos: this.pos }); }
  dropHold() { const b = this.hold; if (b) { if (b.carriedBy === this) b.carriedBy = null; b.wake?.(); this.hold = null; } }
  dispose() { this.dropHold(); try { this.ctx.volley?.remove('ais', this); } catch (e) {} }
  home(out) {
    const c = this.court, D = c.D, s = sgn(this.side);
    const mates = c.aisHere.filter((a) => a.side === this.side), i = mates.indexOf(this), n = mates.length + (this.side === 'player' ? 1 : 0);
    const lat = n > 1 ? ((i + (this.side === 'player' ? 1 : 0)) - (n - 1) / 2) * (D.halfW * 1.3 / Math.max(1, n - 1)) : 0;
    const depth = D.table ? D.halfLen + 1.1 : D.halfLen * (c.dodge ? 0.55 : D.bounces ? 0.85 : 0.5);
    return c.fromCourt(s * depth, lat, this.pos.y, out);
  }
  _move(dt, tgt, speed, look = null) {
    const b = this.body, dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z, d = Math.hypot(dx, dz);
    const want = d > 0.2 ? Math.min(speed, d * 4) : 0;
    const wx = d > 1e-3 ? (dx / d) * want : 0, wz = d > 1e-3 ? (dz / d) * want : 0;
    const acc = (b.grounded ? 30 : 8) * dt;
    this.vx = approach(this.vx, wx, acc); this.vz = approach(this.vz, wz, acc); b.vel.x = this.vx; b.vel.z = this.vz;
    const lk = look || null;
    if (lk) this.yaw = angleApproach(this.yaw, Math.atan2(lk.x - this.pos.x, lk.z - this.pos.z), 9 * dt);
    else if (Math.hypot(this.vx, this.vz) > 1) this.yaw = angleApproach(this.yaw, Math.atan2(this.vx, this.vz), 10 * dt);
    return d;
  }
  _clampSide(t) { // keep targets on my half (and behind the table for table tennis)
    const c = this.court, D = c.D, q = c.toCourt(t, _q), s = sgn(this.side);
    let a = q.a * s; a = D.table ? Math.max(a, D.halfLen + 0.55) : Math.max(a, 0.9); a = Math.min(a, D.halfLen + D.margin + 1);
    const l = clamp(q.l, -(D.halfW + D.margin), D.halfW + D.margin);
    return c.fromCourt(a * s, l, t.y, t);
  }
  think(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; if (this.whiffT > 0) this.whiffT -= dt; if (this.swingA > 0) this.swingA -= dt; if (this.celebT > 0) this.celebT -= dt;
    const c = this.court;
    if (!this.live) { if (c && !c.disposed) { c.frame(); this._move(dt, this.home(_a), 3, c.net.pos); } else this._move(dt, this.pos, 0); this.dropHold(); return; }
    this._ensureRacket(c);
    if (c.miniOn) { // table tennis minigame: the body follows the minigame's paddle (mode.js sets _mini), else waits at the far end
      const m = c.mini ? this._mini : null; if (!c.mini) this._mini = null;
      if (m) { this._move(dt, m.target, 9, m.look); if (m.swing && this.swingA <= 0) this.swingA = 0.3; }
      else this._move(dt, this.home(_a), 3, c.net.pos);
      return;
    }
    if (this.outT > 0) { this.outT -= dt; this._move(dt, this.pos, 0); return; }
    if (c.dodge) return this._dodge(dt, c, ctx);
    const D = c.D, sk = this.skill, speed = (4.4 + sk * 0.75) * D.speed, b = c.ball;
    if (!b) { this._move(dt, this.home(_a), speed); return; }
    if (c.state === 'serve') {
      if (c.serverAI === this) { const sp = c.servePos(this.side, _a); const d = this._move(dt, sp, speed, c.net.pos); this.readyServe = d < 0.5; }
      else { this.readyServe = false; this._move(dt, this.home(_a), speed, b.pos); }
      return;
    }
    if (c.state !== 'rally') { this._move(dt, this.home(_a), speed * 0.6, c.net.pos); return; }
    const incoming = c.lastHitter !== this.side;
    if (incoming && c.chaser[this.side] === this) {
      const react = Math.max(0.05, 0.5 - sk * 0.08);
      if (c.t - c.hitT < react) { this._move(dt, this.pos, 0, b.pos); }
      else {
        const t = this._clampSide(_a.set(c.pred.hit.x, this.pos.y, c.pred.hit.z));
        // stand a little behind / beside the contact point (racket arm)
        t.addScaledVector(c.A, sgn(this.side) * 0.35);
        this._move(dt, t, speed, b.pos);
      }
      // hit when it's in reach
      const reach = 1.45 + sk * 0.12 + (D.table ? 0.9 : 0);
      if (this.whiffT <= 0 && this.cd <= 0 && c.canHit(this.side, b) && c.inReach(this, b, reach, -0.4, D.net > 2 ? 3.2 : 2.7)) {
        const smashIn = c.lastShot?.smash;
        const miss = Math.max(0.02, 0.16 - sk * 0.03) + (smashIn ? 0.25 - sk * 0.03 : 0); // fumbles; shot errors come from contactQ
        this.swingA = 0.3; this.yaw = Math.atan2(c.A.x * -sgn(this.side), c.A.z * -sgn(this.side));
        if (Math.random() < miss) { this.whiffT = 0.8; sound(ctx, 'swing', { pos: this.pos, pitch: 0.9 }); return; }
        this.cd = 0.4; this._shoot(c, false);
        if (D.net > 2 && b.pos.y > this.pos.y + 2.2 && this.body.grounded) { this.body.vel.y = 8; this.body.grounded = false; }
      }
      // jump for high balls (volleyball / badminton)
      if (D.net > 1.4 && this.body.grounded && Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z) < 2 && b.pos.y > this.pos.y + 2.4 && b.body.vel.y < 0) { this.body.vel.y = 9; this.body.grounded = false; }
      return;
    }
    // not my ball: ready position, slightly toward the ball's lateral side
    const h = this.home(_a); const q = c.toCourt(b.pos, _q2); const hq = c.toCourt(h, _q);
    c.fromCourt(hq.a, hq.l * 0.6 + clamp(q.l, -c.D.halfW, c.D.halfW) * 0.4, this.pos.y, h);
    this._move(dt, h, speed * 0.8, b.pos);
  }
  _shoot(c, serve) {
    const sk = this.skill, D = c.D, s = sgn(other(this.side));
    // aim away from the nearest opponent (smart rivals), with skill-based error
    let lat = rnd(-0.75, 0.75) * D.halfW;
    if (sk >= 3) {
      let opL = 0, n = 0; const p = c.ctx.player;
      if (this.side === 'rival' && p?.pos) { opL += c.toCourt(p.pos, _q).l; n++; }
      for (const a of c.aisHere) if (a.side !== this.side) { opL += c.toCourt(a.pos, _q).l; n++; }
      if (n) { opL /= n; lat = (opL > 0 ? -1 : 1) * D.halfW * rnd(0.35, 0.8); }
    }
    // same error model as the hero: stroke quality from skill and from where the ball met the racket
    const q = clamp((0.42 + sk * 0.1 + gauss() * 0.1) * (serve ? 1 : 0.55 + 0.45 * c.contactQ(this, c.ball, 1.6 + sk * 0.12, 0.1)), 0.05, 1);
    const smash = !serve && !D.table && c.ball.pos.y > c.netTopY + 1 && Math.random() < sk * 0.12;
    c.hitBy(this.side, this, { depth: rnd(0.45, 0.78) + sk * 0.02, lat, q: serve ? Math.min(1, q + 0.15) : q, smash, serve });
    void s;
  }
  serve(c) { this.readyServe = false; this.swingA = 0.35; this.yaw = Math.atan2(c.A.x * -sgn(this.side), c.A.z * -sgn(this.side)); this._shoot(c, true); }
  // ---- dodgeball
  _dodge(dt, c, ctx) {
    const D = c.D, sk = this.skill, speed = 4.2 + sk * 0.6, s = sgn(this.side);
    if (c.state !== 'play') { this.dropHold(); this._move(dt, this.home(_a), speed * 0.6, c.net.pos); return; }
    const foes = [];
    const p = ctx.player; if (this.side === 'rival' && p?.pos && !p.dead) foes.push(p);
    for (const a of c.aisHere) if (a.side !== this.side && !(a.outT > 0)) foes.push(a);
    // incoming live ball: sidestep
    if (this.dodgeT <= 0) {
      for (const b of c.balls) {
        if (!b._db || b._db.side === this.side) continue;
        const dx = this.pos.x - b.pos.x, dz = this.pos.z - b.pos.z, d = Math.hypot(dx, dz), v = b.body.vel, vh = Math.hypot(v.x, v.z) || 1;
        if (d < 7 && (dx * v.x + dz * v.z) / (d * vh) > 0.8 && Math.random() < sk * 0.16) { this.dodgeT = 0.5; const px = -v.z / vh, pz = v.x / vh, side = Math.random() < 0.5 ? 1 : -1; this.wander.set(this.pos.x + px * side * 2.5, this.pos.y, this.pos.z + pz * side * 2.5); if (this.body.grounded && Math.random() < 0.4) { this.body.vel.y = 9; this.body.grounded = false; } break; }
      }
    }
    if (this.dodgeT > 0) { this.dodgeT -= dt; this._move(dt, this._clampSide(this.wander), speed * 1.3); this._carry(); return; }
    if (this.hold) {
      if (this.hold.alive === false || this.hold.carriedBy !== this) { this.hold = null; return; }
      const tgt = this._nearest(foes);
      this.windT -= dt;
      if (tgt) {
        this._move(dt, this._clampSide(_a.copy(this.pos).addScaledVector(c.A, s * 0.6 * dt)), speed * 0.4, tgt.pos);
        if (this.windT <= 0) this._throw(c, tgt);
      } else this._move(dt, this.home(_a), speed);
      this._carry(); return;
    }
    // fetch a free ball on my half
    let best = null, bd = Infinity;
    for (const b of c.balls) {
      if (b.carriedBy || b._db || b._claim && b._claim !== this && b._claim.alive !== false && b._claim.hold == null && b._claimT > c.t) continue;
      const a = c.toCourt(b.pos, _q).a * s; if (a < 0.05) continue;
      const d = this.pos.distanceTo(b.pos); if (d < bd) { bd = d; best = b; }
    }
    if (best) {
      best._claim = this; best._claimT = c.t + 0.5;
      this._move(dt, this._clampSide(_a.copy(best.pos)), speed);
      if (bd < 1.1 && best.pos.y < this.pos.y + 1.6) { this.hold = best; best.carriedBy = this; best.body.vel.set(0, 0, 0); this.windT = rnd(1.4, 2.4) - sk * 0.2; sound(ctx, 'pickup', { pos: this.pos, pitch: 0.9 }); }
      return;
    }
    // wander on my half
    if ((this.wanderT -= dt) <= 0) { this.wanderT = rnd(1, 2.2); this.home(this.wander); this.wander.addScaledVector(c.L, rnd(-1, 1) * D.halfW * 0.7).addScaledVector(c.A, rnd(-1, 1) * D.halfLen * 0.25); }
    this._move(dt, this._clampSide(this.wander), speed * 0.7, this._nearest(foes)?.pos || null);
  }
  _nearest(list) { let best = null, bd = Infinity; for (const e of list) { const d = e.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; best = e; } } return best; }
  _carry() { const b = this.hold; if (!b) return; b.pos.set(this.pos.x + Math.sin(this.yaw) * 0.3 + Math.cos(this.yaw) * 0.35, this.pos.y + 1.15, this.pos.z + Math.cos(this.yaw) * 0.3 - Math.sin(this.yaw) * 0.35); b.body.vel.set(0, 0, 0); }
  _throw(c, tgt) {
    const b = this.hold, sk = this.skill; if (!b) return;
    this._carry(); this.hold = null; b.carriedBy = null; b.wake?.();
    const from = b.pos, d = Math.hypot(tgt.pos.x - from.x, tgt.pos.z - from.z);
    const tFl = d / 16, lead = sk / 5;
    const tv = tgt.vel || tgt.body?.vel || _c.set(0, 0, 0);
    const err = (5.5 - sk) * 0.5;
    const aim = _b.set(tgt.pos.x + (tv.x || 0) * tFl * lead + gauss() * err, tgt.pos.y + 0.8, tgt.pos.z + (tv.z || 0) * tFl * lead + gauss() * err);
    const g = 30 * (b.rec?.gravityScale ?? 1) * (this.ctx.gravityScale ?? 1);
    ballisticVel(from, aim, 0.3 + d * 0.04, g, _v);
    b.body.vel.copy(_v); b.body.grounded = false; b.lastTouch = this; b.thrownT = 0; b._db = { side: this.side, by: this, t: 0 }; b._prevVy = _v.y;
    this.swingA = 0.3; this.yaw = Math.atan2(aim.x - this.pos.x, aim.z - this.pos.z);
    sound(this.ctx, 'swing', { pos: this.pos, pitch: 1.1 });
  }
  _ensureRacket(c) {
    const want = c.D.racket ? c.sport : null;
    if (this._racketFor === want || !this.rig.armR) return;
    const old = this.rig.armR.getObjectByName('racket'); if (old) { old.parent.remove(old); old.traverse((m) => m.geometry?.dispose?.()); }
    if (want) this.rig.armR.add(racketMesh(this.ctx.kit, want));
    this._racketFor = want;
  }
  onHit(hit) {
    const c = this.court;
    if (c?.dodge && hit?.prop?._db && hit.prop._db.side !== this.side) return c.dodgeHit(this, hit.prop);
    return false; // AI players can't be hurt
  }
  onPlayerContact(player, contact) { if (contact?.kind === 'stomp') { player.bounce?.(9); this.swingA = 0.2; } }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    const r = this.rig, sp = Math.hypot(this.vx, this.vz); this.stride += sp * dt * 1.5;
    const sw = Math.sin(this.stride * 1.4) * Math.min(1, sp * 0.16), cel = this.celebT > 0;
    if (r.legL) r.legL.rotation.x = sw; if (r.legR) r.legR.rotation.x = -sw;
    if (r.armL) { r.armL.rotation.z = cel ? -2.6 : -0.15; r.armL.rotation.x = cel ? 0 : -sw * 0.8; }
    if (r.armR) { const k = this.swingA > 0 ? Math.sin((this.swingA / 0.3) * Math.PI) : 0; r.armR.rotation.z = cel ? 2.6 : 0.15 + k * 0.6; r.armR.rotation.x = cel ? 0 : this.hold ? -2.6 : sw * 0.8 - k * 1.9; }
    if (r.body) {
      r.body.rotation.x = this.outT > 0 ? -Math.min(1.4, (1.6 - this.outT) * 6) : 0;
      r.body.position.y = cel && this.body.grounded ? Math.abs(Math.sin((this.ctx.time || 0) * 10)) * 0.25 : Math.abs(Math.sin(this.stride * 1.4)) * Math.min(0.08, sp * 0.012);
    }
  }
}
