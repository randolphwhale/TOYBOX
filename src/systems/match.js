// W3-12 Match Day AI (W3-games stream). Team sports with AI players: soccer, kickball, hockey (box goals) and hoops (rings).
// ctx.match = new MatchState(controller, ctx) (built by the 'match_controller' part; a restart builds a fresh one).
//   Config: level settings.match {sport, teamSize, time, difficulty} overrides the controller's props.
//   The player is always on RED; red attacks the BLUE goal. Field frame: centre + axis (red goal -> blue goal) from a
//   'match_field' part, else from the two team goals. Missing pieces are filled in at start: team goals (at the field ends),
//   a ball for the sport, and AI team players up to teamSize per side (red gets teamSize - 1 because you play too).
//   Flow: 'kickoff' (3 s, everyone to formation, ball on the spot) -> 'play' (clock runs) -> 'goal' (celebrate 2.5 s)
//   -> kickoff ... -> clock 0: draw = golden goal (60 s max), else 'over' (results: win -> level won, else rematch).
//   Ball out of play for 1 s -> referee whistles and puts it back in at the nearest point inside the lines.
// class TeamPlayer (Actor): roles keeper (stays in the goal box, parries shots, clears), defender (marks between ball and
//   own goal), striker (attacks; chases, dribbles, passes, shoots), mid (both ways). One non-keeper per team (closest to
//   the ball; the human counts for red) chases; the rest hold formation shifted by the ball. Hoops: possession (dribble,
//   pass, jump-shot on a ballistic arc), defenders mark the holder and steal (also from you when you carry the ball).
// class Referee (Actor): runs the touchline level with the ball, whistles kickoffs / goals / outs / full time.
import * as THREE from 'three';
import { Actor } from '../play/Actor.js';
import { angleApproach, approach, clamp, wrapAngle } from '../core/math.js';
import { isMatchBall, kickProp, ballisticVel, goalMouth, TEAM_COLORS } from './sports.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p, o || {}); } catch (e) {} };
export const SPORTS = ['soccer', 'kickball', 'hockey', 'hoops'];
export const SPORT_LABEL = { soccer: 'Soccer', kickball: 'Kickball', hockey: 'Hockey', hoops: 'Hoops' };
const BALL_FOR = { soccer: ['champ_soccer_ball', 'sport_ball'], kickball: ['champ_kickball', 'sport_ball'], hockey: ['champ_hockey_puck', 'sport_ball'], hoops: ['champ_basketball', 'sport_ball'] };
// sport tuning: shoot range, shot speed, lift, dribble speed, run speed
const TUNE = {
  soccer: { range: 15, shot: 17, lift: 2.5, drib: 8.2, run: 6.4, pass: 1.2 },
  kickball: { range: 14, shot: 15, lift: 6, drib: 7.8, run: 6.2, pass: 3 },
  hockey: { range: 13, shot: 19, lift: 0.4, drib: 8.8, run: 7.0, pass: 0 },
  hoops: { range: 6.5, shot: 0, lift: 0, drib: 0, run: 6.0, pass: 0 },
};
export const sportOf = (s) => (SPORTS.includes(s) ? s : 'soccer');

// ------------------------------------------------------------------ match state
export class MatchState {
  constructor(ctrl, ctx) {
    this.ctx = ctx; this.ctrl = ctrl;
    const S = ctx.settings?.match || {}, P = ctrl.part.props || {};
    this.sport = sportOf(S.sport || P.sport);
    this.teamSize = clamp(Math.round(+(S.teamSize ?? P.teamSize) || 3), 1, 6);
    this.length = clamp(+(S.time ?? P.time) || 120, 20, 900);
    this.difficulty = clamp(+(S.difficulty ?? P.difficulty) || 3, 1, 5);
    this.clock = this.length; this.state = 'pregame'; this.stateT = 0; this.score = { red: 0, blue: 0 }; this.golden = false; this.goldenT = 0;
    this.players = []; this.ball = null; this.goals = { red: null, blue: null }; this.ref = null; this.built = false;
    this.field = { c: new THREE.Vector3(), A: new THREE.Vector3(0, 0, 1), L: new THREE.Vector3(1, 0, 0), halfLen: 16, halfW: 10, goalHalf: 2 };
    this.chaser = { red: null, blue: null }; this.holder = null; this.kickoffTeam = 'red'; this.banner = null; this.result = null; this.outT = 0; this.lastTouch = null;
    this.tune = TUNE[this.sport]; this.version = 0;
    ctx.match = this;
  }
  register(p) { if (!this.players.includes(p)) this.players.push(p); }
  team(t) { return this.players.filter((p) => p.team === t && p.alive !== false); }
  // field coordinates: a = along the axis (+ toward the blue goal), l = lateral
  toField(pos) { const f = this.field, dx = pos.x - f.c.x, dz = pos.z - f.c.z; return { a: dx * f.A.x + dz * f.A.z, l: dx * f.L.x + dz * f.L.z }; }
  fromField(a, l, out, y = null) { const f = this.field; return out.set(f.c.x + f.A.x * a + f.L.x * l, y ?? f.c.y, f.c.z + f.A.z * a + f.L.z * l); }
  build() {
    this.built = true; const ctx = this.ctx, ents = ctx.entities || [], f = this.field, c = this.ctrl;
    // field frame
    const fieldE = ents.find((e) => e.alive !== false && e.part?.type === 'match_field');
    const goalsE = ents.filter((e) => e.alive !== false && e.isGoal && e._matchSide);
    this.goals.red = goalsE.find((g) => g._matchSide === 'red') || null; this.goals.blue = goalsE.find((g) => g._matchSide === 'blue') || null;
    if (fieldE) {
      const s = fieldE.scale; const len = (+fieldE.part.props?.length || 32) * (s?.z || 1), wid = (+fieldE.part.props?.width || 20) * (s?.x || 1);
      f.c.copy(fieldE.pos); f.A.set(Math.sin(fieldE.yaw), 0, Math.cos(fieldE.yaw)); f.halfLen = len / 2; f.halfW = wid / 2;
      if (this.goals.red && this.goals.blue) { _a.copy(this.goals.blue.pos).sub(this.goals.red.pos); _a.y = 0; if (_a.dot(f.A) < 0) f.A.negate(); }
    } else if (this.goals.red && this.goals.blue) {
      f.c.copy(this.goals.red.pos).add(this.goals.blue.pos).multiplyScalar(0.5); _a.copy(this.goals.blue.pos).sub(this.goals.red.pos); _a.y = 0;
      f.halfLen = Math.max(6, _a.length() / 2); f.A.copy(_a.normalize()); f.halfW = Math.max(6, f.halfLen * 0.62);
    } else {
      // the controller stands at the touchline facing the pitch: field centre in front of it, length along its left-right
      f.halfLen = this.sport === 'hoops' ? 12 : 16; f.halfW = this.sport === 'hoops' ? 8 : 10;
      f.A.set(Math.cos(c.yaw), 0, -Math.sin(c.yaw)); f.c.copy(c.pos); f.c.x += Math.sin(c.yaw) * (f.halfW + 3); f.c.z += Math.cos(c.yaw) * (f.halfW + 3);
      const gl = ctx.world?.groundAt?.(f.c.x, f.c.z, c.pos.y + 4, 12); f.c.y = gl ? gl.y : c.pos.y;
    }
    f.L.set(f.A.z, 0, -f.A.x);
    if (!fieldE && !(this.goals.red && this.goals.blue)) { const gl = ctx.world?.groundAt?.(f.c.x, f.c.z, f.c.y + 4, 12); if (gl) f.c.y = gl.y; }
    // goals
    const hoops = this.sport === 'hoops';
    for (const side of ['red', 'blue']) {
      if (this.goals[side]) continue;
      const a = (side === 'red' ? -1 : 1) * (f.halfLen - (hoops ? 1.2 : 0.2));
      const p = this.fromField(a, 0, new THREE.Vector3());
      const gl = ctx.world?.groundAt?.(p.x, p.z, f.c.y + 3, 10); p.y = gl ? gl.y : f.c.y;
      const yaw = Math.atan2(f.A.x, f.A.z) + (side === 'red' ? 0 : Math.PI);
      const g = ctx.spawn?.(hoops ? `match_hoop_${side}` : `match_goal_${side}`, { pos: p, yawRad: yaw });
      if (g) this.goals[side] = g;
    }
    if (hoops) f.goalHalf = 0.6; else { const g = this.goals.red; f.goalHalf = g ? 2.1 * (g.scale?.x || 1) : 2; }
    // ball
    let best = null, bd = Infinity;
    for (const e of ents) if (isMatchBall(e)) { const d = e.pos.distanceToSquared(f.c); if (d < bd) { bd = d; best = e; } }
    if (!best || bd > (f.halfLen + 10) ** 2) {
      for (const id of BALL_FOR[this.sport]) { if (!ctx.registry?.getDef?.(id)) continue; best = ctx.spawn?.(id, { pos: this.fromField(0, 0, new THREE.Vector3(), f.c.y + 0.4) }); if (best) break; }
    }
    this.ball = best || null;
    if (this.ball) { this.ball.home?.copy?.(this.fromField(0, 0, _a, f.c.y + 0.3)); this.ball.alwaysActive = true; }
    // fill the teams
    const have = { red: 0, blue: 0 }, roles = { red: [], blue: [] };
    for (const e of ents) if (e.alive !== false && e.isTeamPlayer) { have[e.team]++; roles[e.team].push(e.role); }
    const want = { red: Math.max(0, this.teamSize - 1), blue: this.teamSize };
    for (const side of ['red', 'blue']) {
      for (let i = have[side]; i < want[side]; i++) {
        const has = (r) => roles[side].includes(r);
        const role = !hoops && !has('keeper') && (side === 'blue' || this.teamSize >= 2) ? 'keeper' : !has('defender') ? 'defender' : !has('striker') && side === 'blue' ? 'striker' : i % 2 ? 'mid' : 'defender';
        roles[side].push(role);
        const kp = this._kickoffSpot(side, role, i, new THREE.Vector3());
        const e = ctx.spawn?.('match_player', { pos: kp, yawRad: Math.atan2(f.A.x, f.A.z) + (side === 'red' ? 0 : Math.PI), props: { team: side, role, sport: 'auto' } });
        if (e) this.register(e);
      }
    }
    this.toKickoff('red', true);
  }
  _kickoffSpot(team, role, slot, out) {
    const f = this.field, s = team === 'red' ? -1 : 1;
    const lat = ((slot % 3) - 1) * f.halfW * 0.45 || (slot % 2 ? 2.5 : -2.5);
    const a = role === 'keeper' ? f.halfLen - 1.4 : role === 'defender' ? f.halfLen * 0.55 : role === 'mid' ? f.halfLen * 0.35 : f.halfLen * 0.2;
    return this.fromField(s * a, role === 'keeper' ? 0 : lat, out, f.c.y + 0.1);
  }
  toKickoff(team, first = false) {
    this.state = 'kickoff'; this.stateT = 0; this.kickoffTeam = team; this.releaseBall(); this.outT = 0;
    const b = this.ball; if (b) { this.fromField(0, 0, b.pos, this.field.c.y + 0.35); b.body?.vel?.set(0, 0, 0); b.lastTouch = null; b.wake?.(); burst(this.ctx, 'sparkle', b.pos.clone().setY(b.pos.y + 0.5), { count: 10 }); }
    this.banner = { text: first ? `${SPORT_LABEL[this.sport]}! ${this.teamSize} v ${this.teamSize}` : 'KICK OFF', sub: first ? 'Red (you) vs Blue' : '', t: 2.2 };
    this.version++;
  }
  releaseBall() { const h = this.holder; if (h && h !== 'human' && this.ball?.carriedBy === h) this.ball.carriedBy = null; this.holder = null; }
  onGoal(goal) {
    if (this.state !== 'play') return false;
    const scorer = goal._matchSide === 'red' ? 'blue' : 'red';
    this.score[scorer] += this.sport === 'hoops' ? 2 : 1; this.version++;
    this.state = 'goal'; this.stateT = 0; this.releaseBall();
    this.banner = { text: this.sport === 'hoops' ? 'SWISH!' : 'GOAL!', sub: scorer === 'red' ? 'Red scores!' : 'Blue scores!', t: 2.4, team: scorer };
    this.ref?.whistle(2);
    for (const p of this.players) if (p.alive !== false) p.celebrate(p.team === scorer ? 2.4 : 0);
    sound(this.ctx, scorer === 'red' ? 'cheer' : 'whistle');
    if (this.golden) this._fullTime();
    return true;
  }
  _fullTime() {
    const ctx = this.ctx; this.state = 'over'; this.stateT = 0; this.releaseBall(); this.ref?.whistle(3);
    const r = this.score.red, b = this.score.blue;
    this.result = { won: r > b, draw: r === b, red: r, blue: b };
    this.banner = { text: 'FULL TIME', sub: r > b ? `You win ${r}-${b}!` : r === b ? `Draw ${r}-${b}` : `Blue wins ${b}-${r}`, t: 3, team: r > b ? 'red' : r === b ? null : 'blue' };
    for (const p of this.players) if (p.alive !== false) p.celebrate((p.team === 'red') === (r > b) && r !== b ? 5 : 0);
    sound(ctx, r > b ? 'cheer' : 'whistle');
    if (r > b) burst(ctx, 'confetti', ctx.player?.pos?.clone?.().setY(ctx.player.pos.y + 2), { count: 90 });
    try { ctx.events?.emit('match', { over: true, ...this.result }); } catch (e) {}
    this.version++;
  }
  continue() { if (this._continued) return; this._continued = true; try { if (this.result?.won) this.ctx.game?.win?.({ force: true }); } catch (e) { console.error(e); } }
  restart() { try { this.ctx.worldRef?.restart?.(); } catch (e) { console.error(e); } }
  update(dt) {
    const ctx = this.ctx; if (!this.built) this.build();
    this.stateT += dt; if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    const b = this.ball;
    if (b && b.alive === false) this.ball = null;
    // who holds the ball (hoops): the human carrying it counts
    const pc = ctx.player?.loadout?.carry?.item;
    if (b && pc === b) this.holder = 'human'; else if (this.holder === 'human') this.holder = null;
    if (this.holder && this.holder !== 'human' && (this.holder.alive === false || b?.carriedBy !== this.holder)) this.holder = null;
    if (this.state === 'kickoff') {
      if (b) { // ball stays on the spot
        if (b.carriedBy === ctx.player) { try { ctx.player.loadout.carry.drop?.(); } catch (e) {} }
        this.fromField(0, 0, b.pos, Math.max(b.pos.y, this.field.c.y + 0.05)); b.body.vel.x = 0; b.body.vel.z = 0;
      }
      if (this.stateT > 3) { this.state = 'play'; this.stateT = 0; this.ref?.whistle(1); this.banner = { text: 'GO!', t: 0.8 }; this.version++; }
    } else if (this.state === 'play') {
      if (!this.golden) { this.clock -= dt; if (this.clock <= 0) { this.clock = 0; if (this.score.red === this.score.blue) { this.golden = true; this.goldenT = 60; this.banner = { text: 'GOLDEN GOAL', sub: 'Next goal wins!', t: 2.5 }; this.ref?.whistle(2); } else this._fullTime(); } }
      else { this.goldenT -= dt; if (this.goldenT <= 0) this._fullTime(); }
      this._outOfPlay(dt);
    } else if (this.state === 'goal') {
      if (this.stateT > 2.6 && this.state !== 'over') this.toKickoff(this.banner?.team === 'red' ? 'blue' : 'red');
    } else if (this.state === 'over') {
      if (this.result?.won && this.stateT > 7) this.continue();
    }
    // chasers (closest non-keeper per team; the human counts for red)
    if ((this._chT = (this._chT || 0) - dt) <= 0 && b) {
      this._chT = 0.2;
      for (const t of ['red', 'blue']) {
        let best = null, bd = Infinity;
        for (const p of this.players) { if (p.team !== t || p.alive === false || p.stunT > 0 || (p.role === 'keeper' && this.sport !== 'hoops')) continue; const d = p.pos.distanceToSquared(b.pos) * (p === this.chaser[t] ? 0.8 : 1); if (d < bd) { bd = d; best = p; } }
        if (t === 'red' && ctx.player?.pos && !ctx.player.dead && ctx.player.pos.distanceToSquared(b.pos) < bd * 0.9) best = 'human';
        this.chaser[t] = best;
      }
    }
  }
  _outOfPlay(dt) {
    const b = this.ball; if (!b || b.carriedBy) { this.outT = 0; return; }
    const f = this.field, q = this.toField(b.pos);
    const out = Math.abs(q.l) > f.halfW + 1 || Math.abs(q.a) > f.halfLen + 2.5 || b.pos.y < f.c.y - 4;
    this.outT = out ? this.outT + dt : 0;
    if (this.outT > 1) {
      this.outT = 0; burst(this.ctx, 'poof', b.pos.clone(), { count: 8 });
      this.fromField(clamp(q.a, -f.halfLen + 3, f.halfLen - 3), clamp(q.l, -f.halfW + 1.5, f.halfW - 1.5), b.pos, f.c.y + 1.2);
      b.body.vel.set(0, 2, 0); b.wake?.(); this.ref?.whistle(1); try { this.ctx.game?.toast?.('Out! Back in play'); } catch (e) {}
    }
  }
}

// ------------------------------------------------------------------ meshes
const G = {};
const shared = (k, mk) => { let g = G[k]; if (!g) { g = mk(); g.userData.shared = true; G[k] = g; } return g; };
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
export function digitsMesh(kit, num, col, s = 0.3) {
  const str = String(num), g = kit.group(), w = s * 0.55, h = s, t = s * 0.16;
  const segs = { a: [0, h, w, t], g: [0, h / 2, w, t], d: [0, 0, w, t], f: [-w / 2, h * 0.75, t, h / 2], b: [w / 2, h * 0.75, t, h / 2], e: [-w / 2, h * 0.25, t, h / 2], c: [w / 2, h * 0.25, t, h / 2] };
  [...str].forEach((ch, i) => { for (const sg of SEG[ch] || '') { const [x, y, ww, hh] = segs[sg]; const b = kit.box(ww, hh, t * 0.6, col); b.position.set(x + (i - (str.length - 1) / 2) * s * 0.8, y - hh / 2, 0); g.add(b); } });
  return g;
}
export function teamPlayerMesh(kit, { team = 'red', role = 'striker', sport = 'auto', num = 7 } = {}) {
  const jersey = role === 'keeper' ? (team === 'red' ? 0xffb347 : 0x6be0a0) : TEAM_COLORS[team] ?? 0xff4d4d;
  const shorts = team === 'red' ? 0xffffff : 0x1f2a55, skin = 0xffd2a6, shoe = 0x2a3252;
  const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
  for (const [n, x] of [['legL', -0.14], ['legR', 0.14]]) {
    const leg = kit.group(); leg.name = n; leg.position.set(x, 0.72, 0);
    const th = kit.capsule(0.09, 0.42, skin); th.position.y = -0.66; leg.add(th);
    const sh = kit.roundedBox(0.16, 0.12, 0.28, 0.05, shoe); sh.position.set(0, -0.74, 0.05); leg.add(sh);
    const sock = kit.cyl(0.095, 0.095, 0.2, team === 'red' ? 0xffffff : 0x1f2a55, 10); sock.position.y = -0.62; leg.add(sock);
    body.add(leg);
  }
  const hips = kit.roundedBox(0.42, 0.24, 0.28, 0.08, shorts); hips.position.y = 0.6; body.add(hips);
  const torso = kit.roundedBox(0.5, 0.52, 0.32, 0.14, jersey); torso.position.y = 0.8; body.add(torso);
  const trim = kit.box(0.52, 0.07, 0.34, 0xffffff); trim.position.y = 1.258; // top sits 8 mm above the torso top (no coplanar flicker) body.add(trim);
  const nb = digitsMesh(kit, num, 0xffffff, 0.22); nb.position.set(0, 0.95, -0.17); nb.rotation.y = Math.PI; body.add(nb);
  for (const [n, x] of [['armL', -0.31], ['armR', 0.31]]) {
    const arm = kit.group(); arm.name = n; arm.position.set(x, 1.24, 0);
    const sl = kit.capsule(0.075, 0.18, jersey); sl.position.y = -0.3; arm.add(sl);
    const hand = kit.sphere(role === 'keeper' ? 0.11 : 0.075, role === 'keeper' ? 0xffffff : skin); hand.position.y = -0.48; arm.add(hand);
    body.add(arm);
  }
  const head = kit.group(); head.name = 'head'; head.position.y = 1.32; body.add(head);
  const sk = kit.sphere(0.27, skin); head.add(sk);
  const eyes = kit.eyes(0.06, 0.1); eyes.position.set(0, 0.3, 0.23); head.add(eyes);
  if (sport === 'hockey') { const hm = kit.sphere(0.3, jersey); hm.scale.set(1, 0.75, 1.05); hm.position.y = 0.17; head.add(hm); }
  else if (sport === 'hoops') { const hb = kit.cyl(0.285, 0.285, 0.07, 0xffffff, 16); hb.position.y = 0.36; head.add(hb); }
  else { const hair = kit.blob(0.24, team === 'red' ? 0x6b3a1e : 0x2a2a2a, undefined, 1.1, 0.5, 1.1); hair.position.y = 0.36; head.add(hair); }
  if (role === 'keeper') { const cap = kit.cyl(0.2, 0.26, 0.12, jersey, 14); cap.position.y = 0.46; head.add(cap); }
  return root;
}
export function stickMesh(kit) {
  const g = kit.group(); g.name = 'stick';
  const shaft = kit.cyl(0.03, 0.03, 1.1, 0x8a5a2b, 6); shaft.rotation.x = 0.5; g.add(shaft);
  const blade = kit.roundedBox(0.08, 0.1, 0.36, 0.03, 0x2a3252); blade.position.set(0, -0.05, 0.62); g.add(blade);
  return g;
}

// ------------------------------------------------------------------ team player
export class TeamPlayer extends Actor {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.42, height: 1.65, hp: Infinity, stompable: false, contactDamage: 0, gravity: 40 });
    this.isTeamPlayer = true; this.alwaysActive = true; this.friendly = true;
    this.team = part.props?.team === 'blue' ? 'blue' : 'red'; this.role = ['keeper', 'defender', 'striker', 'mid'].includes(part.props?.role) ? part.props.role : 'striker';
    this.sportP = String(part.props?.sport || 'auto'); this.body.stepHeight = 0.4;
    this.kickCd = 0.5 + Math.random() * 0.4; this.stunT = 0; this.celebT = 0; this.kickAnim = 0; this.diveT = 0; this.diveDir = 0; this.stride = Math.random() * 6; this.thinkT = 0;
    this.slot = Math.abs([...String(part.id || 'p')].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 3)) % 3;
    this.target = new THREE.Vector3().copy(this.pos); this.aim = new THREE.Vector3(); this.aimT = 0; this.vx = 0; this.vz = 0;
    const o = this.object3D, n = (k) => o.getObjectByName(k);
    this.rig = { body: n('body'), legL: n('legL'), legR: n('legR'), armL: n('armL'), armR: n('armR'), head: n('head') };
  }
  get M() { const m = this.ctx.match; return m && m.ctrl?.alive !== false ? m : null; }
  get sport() { return this.sportP !== 'auto' && SPORTS.includes(this.sportP) ? this.sportP : this.M?.sport || 'soccer'; }
  celebrate(t) { this.celebT = t; }
  dispose() { const M = this.ctx.match; if (M && M.holder === this) M.releaseBall(); }
  think(dt, ctx) {
    const M = this.M, b = this.body;
    if (this.kickCd > 0) this.kickCd -= dt; if (this.kickAnim > 0) this.kickAnim -= dt; if (this.diveT > 0) this.diveT -= dt;
    if (!M) { this._move(dt, this.pos, 0); return; }
    M.register(this);
    if (!this._stick && this.sport === 'hockey' && this.rig.armR) { const s = stickMesh(ctx.kit); s.position.set(0, -0.45, 0.1); this.rig.armR.add(s); this._stick = s; }
    if (this.stunT > 0) { this.stunT -= dt; this._move(dt, this.pos, 0); if (M.holder === this) M.releaseBall(); return; }
    const ball = M.ball, T = M.tune, f = M.field, dirS = this.team === 'red' ? 1 : -1;
    const speed = T.run * (this.team === 'blue' ? 0.82 + M.difficulty * 0.06 : 0.98) * (this.role === 'keeper' ? 0.9 : 1);
    if (M.state === 'kickoff' || M.state === 'goal' || M.state === 'pregame' || M.state === 'over') {
      const spot = M._kickoffSpot(this.team, this.role, this.slot + (this.role === 'mid' ? 1 : 0), _a);
      if (M.state === 'kickoff' && this.team === M.kickoffTeam && M.chaser[this.team] === this) M.fromField(-dirS * 1.3, 0, spot);
      const celeb = this.celebT > 0; if (celeb) this.celebT -= dt;
      this._move(dt, M.state === 'goal' && celeb ? this.pos : spot, M.state === 'over' ? 0 : speed * 0.9, ball?.pos);
      if (celeb && b.grounded && Math.random() < dt * 3) { b.vel.y = 7; b.grounded = false; }
      return;
    }
    if (!ball) { this._move(dt, this.pos, 0); return; }
    if (M.sport === 'hoops') return this._hoops(dt, M, ball, speed, dirS);
    const q = M.toField(ball.pos), me = M.toField(this.pos), oppGoal = M.goals[this.team === 'red' ? 'blue' : 'red'], ownGoal = M.goals[this.team];
    const reach = this.body.radius + (ball.rec?.radius ?? 0.35) + 0.45;
    const dB = Math.hypot(ball.pos.x - this.pos.x, ball.pos.z - this.pos.z);
    // keeper
    if (this.role === 'keeper') {
      const ownA = -dirS * f.halfLen, dGoal = Math.abs(q.a - ownA);
      const bv = ball.body.vel, toward = (bv.x * f.A.x + bv.z * f.A.z) * -dirS; // + = ball heading at my goal
      const lat = clamp(q.l * (dGoal < 10 ? 0.75 : 0.4), -(f.goalHalf - 0.3), f.goalHalf - 0.3);
      let tgt = M.fromField(ownA + dirS * 1.1, lat, _a);
      if (dGoal < 6.5 && Math.abs(q.l) < f.goalHalf + 4 && (M.chaser[this.team] === null || dB < 3 || toward < 2)) tgt = _a.copy(ball.pos);
      // parry a hot shot
      if (dB < 1.7 && toward > 6 && this.kickCd <= 0 && ball.pos.y < this.pos.y + 2.4) {
        this.kickCd = 0.6; const saveP = this.team === 'blue' ? 0.35 + M.difficulty * 0.1 : 0.6;
        this.diveT = 0.5; this.diveDir = Math.sign(M.toField(ball.pos).l - me.l) || 1;
        if (Math.random() < saveP) { const away = _b.set(f.A.x * dirS + f.L.x * this.diveDir * 0.6, 0, f.A.z * dirS + f.L.z * this.diveDir * 0.6); kickProp(ctx, ball, away, 9, 3, this); burst(ctx, 'star', ball.pos.clone(), { count: 6 }); try { ctx.game?.toast?.(this.team === 'red' ? 'Great save!' : 'Saved!'); } catch (e) {} return; }
      }
      if (dB < reach && this.kickCd <= 0) { // clear it upfield toward a wing
        const side = Math.random() < 0.5 ? -1 : 1; this._kick(ctx, ball, _b.set(f.A.x * dirS + f.L.x * side * 0.5, 0, f.A.z * dirS + f.L.z * side * 0.5), T.shot * 0.95, M.sport === 'hockey' ? 0.6 : 6, 0.9);
        return;
      }
      this._move(dt, tgt, speed, ball.pos); return;
    }
    const chasing = M.chaser[this.team] === this;
    if (chasing) {
      // kick direction: at the far goal (jittered by skill), or a pass when pressed
      if ((this.aimT -= dt) <= 0 && oppGoal) { this.aimT = 0.5; goalMouth(oppGoal, this.aim); const j = (this.team === 'blue' ? 1.4 - M.difficulty * 0.22 : 0.6) * f.goalHalf; this.aim.x += f.L.x * (Math.random() * 2 - 1) * j; this.aim.z += f.L.z * (Math.random() * 2 - 1) * j; }
      const D = _b.set(this.aim.x - ball.pos.x, 0, this.aim.z - ball.pos.z); const dGoal = D.length(); D.normalize();
      const behind = (this.pos.x - ball.pos.x) * D.x + (this.pos.z - ball.pos.z) * D.z; // < 0 = I'm behind the ball (good)
      let tgt;
      if (behind > -0.2 && dB < 3.5) { const px = -D.z, pz = D.x, sd = ((this.pos.x - ball.pos.x) * px + (this.pos.z - ball.pos.z) * pz) >= 0 ? 1 : -1; tgt = _a.set(ball.pos.x - D.x * 1.4 + px * sd * 1.3, ball.pos.y, ball.pos.z - D.z * 1.4 + pz * sd * 1.3); }
      else tgt = _a.set(ball.pos.x - D.x * (reach - 0.25) + ball.body.vel.x * 0.15, ball.pos.y, ball.pos.z - D.z * (reach - 0.25) + ball.body.vel.z * 0.15);
      if (dB < reach && this.kickCd <= 0 && behind < 0.25 && ball.pos.y < this.pos.y + 1.2) {
        if (dGoal < T.range) { const sp = T.shot * (this.team === 'blue' ? 0.82 + M.difficulty * 0.05 : 0.95) * (0.8 + Math.min(1, dGoal / T.range) * 0.3); this._kick(ctx, ball, D, sp, T.lift * (0.6 + Math.random() * 0.8), 0.9); return; }
        const mate = this._openMate(M, dirS);
        if (mate && Math.random() < 0.6) { _c.set(mate.pos.x - ball.pos.x, 0, mate.pos.z - ball.pos.z); const d = _c.length(); this._kick(ctx, ball, _c, Math.min(15, 4 + d * 0.9), T.pass, 0.6); return; }
        this._kick(ctx, ball, D, T.drib * (0.95 + Math.random() * 0.12), 0, 0.32); return;
      }
      this._move(dt, tgt, speed * 1.08, ball.pos); return;
    }
    // formation
    const ballF = q.a * dirS, sl = (this.slot - 1) * 3.2;
    let fa, fl;
    if (this.role === 'defender') { fa = clamp(ballF - 7, -f.halfLen * 0.75, f.halfLen * 0.05); fl = q.l * 0.55 + sl * 0.6; }
    else if (this.role === 'mid') { fa = clamp(ballF - 1, -f.halfLen * 0.45, f.halfLen * 0.45); fl = q.l * 0.3 + sl + (this.slot === 1 ? 3 : 0); }
    else { fa = clamp(ballF + 6, -f.halfLen * 0.1, f.halfLen * 0.7); fl = q.l * 0.35 + (sl || (q.l > 0 ? -3.5 : 3.5)); }
    const tgt = M.fromField(fa * dirS, clamp(fl, -f.halfW + 1, f.halfW - 1), _a);
    // defenders step in when the ball is loose nearby in our half
    if (this.role === 'defender' && dB < 4.5 && ballF < 0 && this.kickCd <= 0) { if (dB < reach) { this._kick(ctx, ball, _b.set(f.A.x * dirS, 0, f.A.z * dirS), T.shot * 0.85, T.lift + 2, 0.8); return; } tgt.copy(ball.pos); }
    this._move(dt, tgt, speed * 0.9, ball.pos);
  }
  _openMate(M, dirS) {
    let best = null, bs = -Infinity; const me = M.toField(this.pos);
    for (const p of M.players) { if (p === this || p.team !== this.team || p.alive === false || p.role === 'keeper' || p.stunT > 0) continue; const q = M.toField(p.pos); const fwd = (q.a - me.a) * dirS; if (fwd < 2) continue; let near = 99; for (const o of M.players) if (o.team !== this.team && o.alive !== false) near = Math.min(near, o.pos.distanceTo(p.pos)); const sc = fwd + near * 1.5; if (near > 3 && sc > bs) { bs = sc; best = p; } }
    const h = this.ctx.player; if (this.team === 'red' && h?.pos && !h.dead) { const q = M.toField(h.pos); const fwd = (q.a - me.a) * dirS; if (fwd > 1 && fwd + 6 > bs) best = h; }
    return best;
  }
  _kick(ctx, ball, dir, speed, lift, cd) {
    if (kickProp(ctx, ball, dir, speed, lift, this)) { this.kickCd = cd; this.kickAnim = 0.25; this.yaw = Math.atan2(dir.x, dir.z); if (this.M) this.M.lastTouch = this.team; }
  }
  _hoops(dt, M, ball, speed, dirS) {
    const ctx = this.ctx, f = M.field, oppHoop = M.goals[this.team === 'red' ? 'blue' : 'red'];
    const holder = M.holder, mine = holder === this, teamHas = mine || (holder && holder !== 'human' ? holder.team === this.team : holder === 'human' && this.team === 'red');
    if (mine) {
      // dribble: ball bounces at my side
      const hx = this.pos.x + Math.sin(this.yaw) * 0.35 + Math.cos(this.yaw) * 0.3, hz = this.pos.z + Math.cos(this.yaw) * 0.35 - Math.sin(this.yaw) * 0.3;
      const bounce = Math.abs(Math.sin(this.stride * 2.2)); ball.pos.set(hx, this.pos.y + 0.05 + bounce * 0.75, hz); ball.body.vel.set(this.vx, 0, this.vz);
      const rim = oppHoop ? goalMouth(oppHoop, _c) : M.fromField(dirS * f.halfLen, 0, _c, f.c.y + 3);
      const d = Math.hypot(rim.x - this.pos.x, rim.z - this.pos.z);
      if (d < M.tune.range && this.kickCd <= 0) { // jump shot
        ball.carriedBy = null; M.holder = null; this.kickCd = 1.2; this.kickAnim = 0.3; if (this.body.grounded) { this.body.vel.y = 6; this.body.grounded = false; }
        const from = _a.set(this.pos.x, this.pos.y + 2.0, this.pos.z); ball.pos.copy(from);
        const err = (this.team === 'blue' ? 0.55 - M.difficulty * 0.09 : 0.2) + d * 0.015; const to = _b.set(rim.x + (Math.random() * 2 - 1) * err, rim.y + 0.15, rim.z + (Math.random() * 2 - 1) * err);
        const g = 30 * (ball.gravityScale ?? 1); ballisticVel(from, to, 1.4 + d * 0.08, g, ball.body.vel); ball.body.grounded = false; ball.wake?.(); ball.lastTouch = this; ball.sleepT = 0;
        sound(ctx, 'whoosh', { pos: this.pos }); return;
      }
      // pass when pressed
      let press = 99; for (const o of M.players) if (o.team !== this.team && o.alive !== false) press = Math.min(press, o.pos.distanceTo(this.pos));
      if (press < 1.4 && this.kickCd <= 0 && Math.random() < dt * 2) { const mate = this._openMate(M, dirS); if (mate && mate !== ctx.player) { ball.carriedBy = null; M.holder = null; this.kickCd = 0.8; const to = _b.set(mate.pos.x, mate.pos.y + 1.2, mate.pos.z); ball.pos.set(this.pos.x, this.pos.y + 1.3, this.pos.z); ballisticVel(ball.pos, to, 0.8, 30, ball.body.vel); ball.wake?.(); return; } }
      const spot = M.fromField(dirS * (f.halfLen - 4.5), M.toField(this.pos).l * 0.5, _a);
      this._move(dt, spot, speed * 0.85, rim); return;
    }
    // loose ball: grab it
    const loose = !holder && !ball.carriedBy;
    const dB = Math.hypot(ball.pos.x - this.pos.x, ball.pos.z - this.pos.z);
    if (loose && dB < 0.95 && ball.pos.y < this.pos.y + 2.3 && this.kickCd <= 0) { ball.carriedBy = this; M.holder = this; ball.body.vel.set(0, 0, 0); sound(ctx, 'bounce', { pos: ball.pos, volume: 0.4 }); return; }
    if (loose && M.chaser[this.team] === this) { this._move(dt, ball.pos, speed * 1.05, ball.pos); return; }
    if (teamHas) { // get open in the attacking half
      const l = (this.slot - 1) * f.halfW * 0.6 || 3; const spot = M.fromField(dirS * f.halfLen * 0.45, l, _a); this._move(dt, spot, speed * 0.9, ball.pos); return;
    }
    // defend: mark the holder (closest defender), others guard the hoop
    const hp = holder === 'human' ? ctx.player : holder;
    if (hp && M.chaser[this.team] === this || (hp && hp.pos.distanceTo(this.pos) < 3)) {
      const own = M.goals[this.team]; const g = own ? own.pos : M.fromField(-dirS * f.halfLen, 0, _c);
      const dx = g.x - hp.pos.x, dz = g.z - hp.pos.z, l = Math.hypot(dx, dz) || 1; const tgt = _a.set(hp.pos.x + (dx / l) * 1.1, hp.pos.y, hp.pos.z + (dz / l) * 1.1);
      if (hp.pos.distanceTo(this.pos) < 1.3 && this.kickCd <= 0 && Math.random() < dt * (this.team === 'blue' ? 0.25 + M.difficulty * 0.12 : 0.6)) this._steal(hp);
      this._move(dt, tgt, speed, hp.pos); return;
    }
    const spot = M.fromField(-dirS * (f.halfLen - 3), (this.slot - 1) * 2.5, _a); this._move(dt, spot, speed * 0.9, ball.pos);
  }
  _steal(hp) {
    const M = this.M, ball = M?.ball; if (!ball) return; this.kickCd = 0.8;
    if (hp === this.ctx.player) { try { this.ctx.player.loadout?.carry?.drop?.(); } catch (e) {} }
    else if (M.holder === hp) { M.releaseBall(); }
    ball.carriedBy = null; ball.pos.set(this.pos.x, this.pos.y + 1, this.pos.z); ball.body.vel.set(0, 2, 0); ball.wake?.();
    ball.carriedBy = this; M.holder = this; sound(this.ctx, 'kick', { pos: this.pos }); burst(this.ctx, 'star', ball.pos.clone(), { count: 5 });
    try { this.ctx.game?.toast?.(hp === this.ctx.player ? 'Stolen!' : 'Steal!'); } catch (e) {}
  }
  // steer toward `tgt` at up to `speed` (arrive), face `look` when slow
  _move(dt, tgt, speed, look = null) {
    const b = this.body, dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z, d = Math.hypot(dx, dz);
    const want = d > 0.25 ? Math.min(speed, d * 3) : 0;
    const wx = d > 1e-3 ? (dx / d) * want : 0, wz = d > 1e-3 ? (dz / d) * want : 0;
    const acc = (b.grounded ? 26 : 8) * dt;
    this.vx = approach(this.vx, wx, acc); this.vz = approach(this.vz, wz, acc);
    b.vel.x = this.vx; b.vel.z = this.vz;
    const sp = Math.hypot(this.vx, this.vz);
    if (sp > 1) this.yaw = angleApproach(this.yaw, Math.atan2(this.vx, this.vz), 10 * dt);
    else if (look) this.yaw = angleApproach(this.yaw, Math.atan2(look.x - this.pos.x, look.z - this.pos.z), 6 * dt);
  }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    const r = this.rig, sp = Math.hypot(this.vx, this.vz); this.stride += sp * dt * 1.5;
    const sw = Math.sin(this.stride * 1.4) * Math.min(1, sp * 0.16);
    if (r.legL) r.legL.rotation.x = sw; if (r.legR) r.legR.rotation.x = this.kickAnim > 0 ? -1.4 * Math.sin((this.kickAnim / 0.25) * Math.PI) : -sw;
    const cel = this.celebT > 0 || (this.M?.state === 'over' && this.M.result && this.M.result.won === (this.team === 'red') && !this.M.result.draw);
    if (r.armL) r.armL.rotation.z = cel ? -2.6 : -0.15; if (r.armR) r.armR.rotation.z = cel ? 2.6 : 0.15;
    if (r.armL) r.armL.rotation.x = cel ? 0 : -sw * 0.8; if (r.armR) r.armR.rotation.x = cel ? 0 : sw * 0.8;
    if (r.body) { r.body.rotation.z = this.diveT > 0 ? this.diveDir * -1.2 * Math.sin((this.diveT / 0.5) * Math.PI) : 0; r.body.position.y = Math.abs(Math.sin(this.stride * 1.4)) * Math.min(0.08, sp * 0.012); r.body.rotation.y = this.stunT > 0 ? this.stunT * 12 : 0; }
  }
  onHit(hit) {
    if (this.stunT > 0) return false; this.stunT = 1.3;
    const d = hit?.dir?.isVector3 ? hit.dir : _d.set(this.pos.x - (this.ctx.player?.pos?.x ?? this.pos.x), 0, this.pos.z - (this.ctx.player?.pos?.z ?? this.pos.z)).normalize();
    this.vx = d.x * 6; this.vz = d.z * 6; this.body.vel.y = 5; this.body.grounded = false;
    sound(this.ctx, 'bonk', { pos: this.pos }); burst(this.ctx, 'star', this.pos.clone().setY(this.pos.y + 1.8), { count: 6 });
    const M = this.M; if (M?.holder === this) { M.releaseBall(); if (M.ball) { M.ball.body.vel.set(d.x * 3, 4, d.z * 3); M.ball.wake?.(); } }
    return true;
  }
  onPlayerContact(player, contact) {
    if (contact?.kind === 'stomp') { player.bounce?.(9); this.onHit({ kind: 'stomp' }); return; }
    const M = this.M; if (!M || M.state !== 'play') return;
    // run into an opponent holding the ball (hoops) = steal it
    if (M.holder === this && this.team === 'blue' && Math.random() < 0.5) { M.releaseBall(); const b = M.ball; if (b) { b.pos.set(this.pos.x, this.pos.y + 1, this.pos.z); b.body.vel.set((player.pos.x - this.pos.x) * 2, 4, (player.pos.z - this.pos.z) * 2); b.wake?.(); } this.kickCd = 1; try { this.ctx.game?.toast?.('Steal!'); } catch (e) {} }
  }
}

// ------------------------------------------------------------------ referee
export function refereeMesh(kit) {
  const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
  for (const [n, x] of [['legL', -0.14], ['legR', 0.14]]) { const leg = kit.group(); leg.name = n; leg.position.set(x, 0.72, 0); const th = kit.capsule(0.09, 0.42, 0x2a2a2a); th.position.y = -0.66; leg.add(th); const sh = kit.roundedBox(0.16, 0.12, 0.28, 0.05, 0x111111); sh.position.set(0, -0.74, 0.05); leg.add(sh); body.add(leg); }
  const torso = kit.roundedBox(0.52, 0.56, 0.34, 0.14, 0xffffff); torso.position.y = 0.66; body.add(torso);
  for (let i = 0; i < 4; i++) { const s = kit.box(0.54, 0.07, 0.36, 0x1a1a1a); s.position.y = 0.74 + i * 0.12; body.add(s); }
  for (const [n, x] of [['armL', -0.32], ['armR', 0.32]]) { const arm = kit.group(); arm.name = n; arm.position.set(x, 1.2, 0); const sl = kit.capsule(0.075, 0.2, 0xffffff); sl.position.y = -0.32; arm.add(sl); const hand = kit.sphere(0.075, 0xffd2a6); hand.position.y = -0.5; arm.add(hand); body.add(arm); }
  const card = kit.box(0.14, 0.2, 0.02, 0xffd23f); card.name = 'card'; card.position.set(0, -0.62, 0.08); card.visible = false; body.getObjectByName('armR').add(card);
  const head = kit.group(); head.name = 'head'; head.position.y = 1.3; body.add(head);
  head.add(kit.sphere(0.27, 0xffd2a6)); const eyes = kit.eyes(0.06, 0.1); eyes.position.set(0, 0.3, 0.23); head.add(eyes);
  const cap = kit.cyl(0.27, 0.28, 0.14, 0x1a1a1a, 16); cap.position.y = 0.4; head.add(cap); const brim = kit.box(0.3, 0.03, 0.22, 0x1a1a1a); brim.position.set(0, 0.42, 0.24); head.add(brim);
  const wh = kit.cyl(0.04, 0.04, 0.12, 0xc0c8d8, 8); wh.rotation.x = Math.PI / 2; wh.position.set(0.04, 0.18, 0.3); head.add(wh);
  return root;
}
export class Referee extends Actor {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 1.65, hp: Infinity, stompable: false, contactDamage: 0, gravity: 40 });
    this.isReferee = true; this.alwaysActive = true; this.friendly = true; this.noSeparate = false; this.blowT = 0; this.stride = 0; this.vx = 0; this.vz = 0;
    const o = this.object3D, n = (k) => o.getObjectByName(k); this.rig = { legL: n('legL'), legR: n('legR'), armL: n('armL'), armR: n('armR'), card: n('card') };
    this.side = 1;
  }
  whistle(n = 1) { this.blowT = 1.2; for (let i = 0; i < n; i++) setTimeout(() => sound(this.ctx, 'whistle', { pos: this.pos, pitch: 1.1 + i * 0.05 }), i * 260); }
  think(dt, ctx) {
    const M = ctx.match && ctx.match.ctrl?.alive !== false ? ctx.match : null; const b = this.body;
    if (this.blowT > 0) this.blowT -= dt;
    let tx = this.pos.x, tz = this.pos.z;
    if (M) {
      M.ref = this; const f = M.field;
      if (this._side == null) { const q = M.toField(this.pos); this.side = q.l >= 0 ? 1 : -1; this._side = true; }
      const a = M.ball ? clamp(M.toField(M.ball.pos).a, -f.halfLen * 0.8, f.halfLen * 0.8) : 0;
      M.fromField(a, this.side * (f.halfW + 1.3), _a); tx = _a.x; tz = _a.z;
    }
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz), sp = d > 0.4 ? Math.min(6, d * 2) : 0;
    this.vx = approach(this.vx, d > 1e-3 ? (dx / d) * sp : 0, 20 * dt); this.vz = approach(this.vz, d > 1e-3 ? (dz / d) * sp : 0, 20 * dt);
    b.vel.x = this.vx; b.vel.z = this.vz;
    const look = M?.ball?.pos; if (look) this.yaw = angleApproach(this.yaw, Math.atan2(look.x - this.pos.x, look.z - this.pos.z), 5 * dt);
  }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx); const r = this.rig, sp = Math.hypot(this.vx, this.vz); this.stride += sp * dt * 1.5; const sw = Math.sin(this.stride * 1.4) * Math.min(1, sp * 0.16);
    if (r.legL) r.legL.rotation.x = sw; if (r.legR) r.legR.rotation.x = -sw;
    if (r.armR) r.armR.rotation.z = this.blowT > 0 ? 2.7 : 0.15; if (r.armL) r.armL.rotation.x = -sw * 0.7;
    if (r.card) r.card.visible = this.blowT > 0 && this.ctx.match?.state === 'over';
  }
  onHit() { sound(this.ctx, 'whistle', { pos: this.pos, pitch: 1.5 }); try { this.ctx.game?.toast?.('Hey! No hitting the ref!'); } catch (e) {} return false; }
  onPlayerContact() {}
}
