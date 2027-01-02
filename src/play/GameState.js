// Stream A. Per-play-session game state (ctx.game). Events (ctx.events) emitted with one payload object:
//   'coin' (below)  'key' {keys}  'star' {stars}  'checkpoint' {pos, yaw}  'win' {time, coins (found), stars, score}  'toast' (text: string)
// S2 (PLAN2 3f): ctx.game.score = { add(team:'player'|'rival', n=1, tag), get(team), set(team,n), reset() } emits 'score'
//   {team, n, tag, player, rival}. Win gate: when settings.objectives is non-empty, win() (e.g. the goal star) reports
//   'reach_goal' and only wins once ctx.objectives.allDone; win({force:true}) always wins (objectives call it when done).
//   W4K: setWinGate(fn(opts) -> undefined | bool) -> unset(); consulted first by win() (cleared by reset()).
//   Mana passthrough: game.mana / game.maxMana read ctx.spells.
// Coins are the only money (w, 25 December 2026). Two numbers:
//   game.coins  what Lad has: the counter on screen, and what shops take
//   game.found  every coin picked up in this level. Spending never lowers it, so the coin bonus and the level's result go by it
// addCoins(n) = n coins picked up (goals and the bonus count them; n < 0 takes coins away). earnCoins(n, why) = he is paid: a quest, loot,
// something sold; no goal or bonus counts that. spendCoins(n) -> bool (false = can't afford), canAfford(n).
// Events: 'coin' {coins, found, added} for coins picked up or taken, 'purse' {coins, added, why} for every change of the counter.
// The coin bonus (settings.coinBonus, core/coinBonus.js): every 100 found => +1 heart unless the maker chose otherwise.
// Health (settings.health, core/health.js): hearts, or points shown as a number or a bar. `hearts` counts ordinary hits either way; health and
// maxHealth are what the player reads. Event 'health' {change, health} in the same amounts, for the pop-up numbers.
// checkpoint is {pos: Vector3, yaw} or null (PlayerController falls back to its spawn point).
import * as THREE from 'three';
import { coinBonus } from '../core/coinBonus.js';
import { healthOf, healthWords } from '../core/health.js';

const toV = (p) => (p && p.isVector3 ? p.clone() : Array.isArray(p) ? new THREE.Vector3(+p[0] || 0, +p[1] || 0, +p[2] || 0) : new THREE.Vector3());

export class GameState {
  constructor(host = null) {
    this.host = host; this.reset();
  }
  reset() {
    try { this.host?.sim?.reset?.(); } catch (e) {}
    this.coins = 0; this.keys = 0; this.stars = 0; this.found = 0;
    this.recovery=0;this.wound=0;
    this.setHealth(healthOf(this.host?.level?.settings)); this.time = 0;
    this.finished = false; this.checkpoint = null; this._cpPrev = []; this.deaths = 0;
    this._bonuses = 0;
    const sc = { player: 0, rival: 0 }, self = this;
    this.score = {
      add(team = 'player', n = 1, tag) {
        team = team === 'rival' ? 'rival' : 'player'; n = Number.isFinite(+n) ? +n : 1;
        sc[team] = Math.max(0, sc[team] + n);
        self._emit('score', { team, n, tag: tag ?? null, player: sc.player, rival: sc.rival });
        return sc[team];
      },
      get: (team = 'player') => sc[team === 'rival' ? 'rival' : 'player'] || 0,
      set(team, n) { sc[team === 'rival' ? 'rival' : 'player'] = Math.max(0, +n || 0); self._emit('score', { team, n: 0, tag: null, player: sc.player, rival: sc.rival }); },
      reset() { sc.player = 0; sc.rival = 0; },
      get player() { return sc.player; },
      get rival() { return sc.rival; },
    };
    this._gateToastT = -10; this._winGate = null;
    this._scoreBox = sc; // the two team scores, reachable for the checkpoint rewind
  }
  // how health works from here on (core/health.js healthOf), starting full. The RPG kit has a health of its own and asks for plain hearts
  setHealth(h = healthOf()) { this.healthKind = h; this.startHearts = h.points ? h.max / h.hit : h.max; this.baseHearts = this.startHearts; this._heartDebt = 0; this.hearts = this.baseHearts; }
  // points are whole: a tenth of a hit left over is a point, never less
  _whole(hearts) { const h = this.healthKind; return h.points ? Math.round(hearts * h.hit) / h.hit : hearts; }
  get health() { const h = this.healthKind; return h.points ? Math.round(this.hearts * h.hit) : this.hearts; }
  get maxHealth() { const h = this.healthKind; return h.points ? Math.round(this.maxHearts * h.hit) : this.maxHearts; }
  // an amount of what the player reads (hearts or points) as hearts, for heal() and damage(): rules count in what is on screen
  toHearts(n) { const h = this.healthKind; return h.points ? n / h.hit : n; }
  healthText(n = 1) { return healthWords(this.healthKind, n); } // "1 heart", "10 health"
  // what one hit takes, in hearts: n = how hard (1 = ordinary), power = the enemy's own (systems/toughness.js)
  hitHearts(n, power = 1) { const h = this.healthKind; return h.points ? Math.max(1 / h.hit, n * power) : power === 1 ? n * h.hit : Math.max(1, Math.round(n * h.hit * power)); }
  // Hearts he can have: his own (baseHearts: what he starts with, plus the containers he found, for good) and what ctx.effects adds while it lasts.
  // Setting maxHearts sets his own share, so that the total comes out as asked.
  get maxHearts() { const e = this.ctx?.effects, own = this.baseHearts; return this._whole(Math.max(1, Math.min(own + (e?.total('hearts') || 0), this.healthKind.points ? Infinity : Math.max(10, own), e?.total('heartLimit') ?? Infinity))); }
  set maxHearts(v) { this.baseHearts = Math.max(1, (+v || 1) - (this.ctx?.effects?.total('hearts') || 0)); }
  // one more heart container of his own, up to three more than he starts with (hearts never pass ten); false when he has that many
  get mostHearts() { const top = this.startHearts + 3; return this.healthKind.points ? top : Math.min(10, top); }
  addHeart(most = this.mostHearts) { if (this.baseHearts >= most - 1e-6) return false; this.baseHearts++; return true; }
  fillHearts() { this._heartDebt = 0; this.hearts = this.maxHearts; }
  // an effect gave or took hearts: they come and go filled. Taking never knocks him out, and what was let off is owed, so that putting
  // a hat off and on again never heals.
  heartsMoved(d) {
    if (d && this.hearts > 0 && !this.wound) {
      const want = this.hearts + d - this._heartDebt; this.hearts = Math.max(1, this._whole(want)); this._heartDebt = this.hearts - want;
    }
    this.hearts = Math.min(this.hearts, this.maxHearts);
  }
  get mana() { return this.ctx?.spells?.mana ?? 0; }
  get maxMana() { return this.ctx?.spells?.maxMana ?? 100; }
  get ctx() { return this.host?.ctx; }
  _emit(name, payload) { try { this.ctx?.events?.emit(name, payload); } catch (e) { console.error(e); } }
  _sound(name, opts) { try { this.ctx?.audio?.play(name, opts || {}); } catch (e) {} }
  _note(what, n, why, more) { this.ctx?.rewind?.stays.note(what, n, why, more); } // where it came from, for a death that puts back some things only (play/stays.js)
  _purse(n, why, buys = null) { const was = this.coins; this.coins = Math.max(0, was + n); this._note('coins', this.coins - was, why, buys && { buys }); if (this.coins !== was) this._emit('purse', { coins: this.coins, added: this.coins - was, why }); }
  // what his effects add to coins he gets: parts of a coin wait for the next one
  _more(n) { const k = this.ctx?.effects?.total('coins') ?? 1; if (k === 1) return Math.round(n); const all = n * k + (this._bit || 0), got = Math.floor(all + 1e-6); this._bit = all - got; return got; }
  addCoins(n = 1) {
    n = Number.isFinite(+n) ? +n : 1;
    if (n > 0) { this.found += n; this._note('found', n); }
    this._purse(n > 0 ? this._more(n * Math.max(1, this.host?.level?.ext?.balance?.sparks ?? 1)) : n, n > 0 ? 'coin' : 'lost');
    this._emit('coin', { coins: this.coins, found: this.found, added: n });
    const B = coinBonus(this.ctx?.settings);
    while (this.found >= (this._bonuses + 1) * B.every) { this._bonuses++; this._giveBonus(B); }
    return this.coins;
  }
  // coins picked up in an earlier visit: their bonuses were given then
  countFound(n) { this.found = Math.max(0, +n || 0); this._bonuses = Math.floor(this.found / coinBonus(this.ctx?.settings).every); }
  _giveBonus(B) {
    if (B.give === 'none') return;
    const said = `${this._bonuses * B.every} coins!`, rules = this.ctx?.rules;
    if (B.give === 'life') {
      const got = this.ctx?.lives?.bonus(this._bonuses);
      if (got === null) return; // these coins gave their life before the rewind
      if (got) { this.toast(said + ' +1 life'); this._sound('oneup'); return; }
    }
    if (B.give === 'heart' || B.give === 'life') { // lives without a limit: a heart instead
      if (this.recovery) { this.heal(); return; }
      if (this.hearts >= this.maxHearts) this.addHeart();
      this.hearts = this._whole(Math.min(this.maxHearts, this.hearts + 1));
      this.toast(`${said} +${this.healthText()}`);
    } else if (B.give === 'channel') { this.toast(said); rules?.run?.({ do: 'pulse', channel: B.channel }); } else {
      this.toast(said); rules?.run?.({ do: 'give', value: B.give, n: 1 });
      return; // the rule brings its own sound and words
    }
    this._sound('oneup');
  }
  earnCoins(n = 1, why = null) { this._purse(Math.max(0, Number.isFinite(+n) ? Math.round(+n) : 1), why); return this.coins; }
  canAfford(n) { return this.coins >= Math.max(0, +n || 0); }
  spendCoins(n, buys = null) { // buys: the group of what is bought (deathRule.js), when it is no ordinary item. A death that takes it back gives the price back
    n = Math.max(0, Math.round(+n || 0));
    if (this.coins < n) return false;
    this._purse(-n, 'spend', buys);
    return true;
  }
  addKey() { this.keys++; this._note('keys', 1); this._emit('key', { keys: this.keys }); return this.keys; }
  useKey() { if (this.keys <= 0) return false; this.keys--; this._note('keys', -1); this._emit('key', { keys: this.keys }); return true; }
  // a star saves progress as a checkpoint does, only that he still comes back at the last one (keep: false for a star that is to come back)
  addStar({ keep = true } = {}) { this.stars++; this._note('stars', 1); if (keep) this.ctx?.rewind?.save?.(); this._emit('star', { stars: this.stars }); return this.stars; }
  recover(dt){
    if(!this.recovery||!this.wound)return;
    this.wound=this.wound<=dt+1e-9?0:this.wound-dt;
    if(!this.wound&&this.hearts>0)this.hearts=this.maxHearts;
  }
  heal(n = 1) { if(this.recovery&&n>0){this.wound=0;return this.hearts=this.maxHearts} n = Number.isFinite(+n) ? +n : 1; this._health(this._whole(Math.min(this.maxHearts, Math.max(0, this.hearts + n)))); return this.hearts; }
  // hearts change while he plays; coming back after a defeat is no healing to tell about
  _health(to, moved = to - this.hearts) { const h = this.healthKind, was = this.hearts, by = h.points ? Math.round(moved * h.hit) : moved; this.hearts = to; if (was > 0 && by) this._emit('health', { change: by, health: this.health }); }
  // used by PlayerController.hurt when present
  damage(n = 1) {
    if(this.recovery&&n>0){
      if(this.wound>0||this.hearts<=0)return this.hearts=0;
      this.wound=this.recovery;return this.hearts=1;
    } n = Number.isFinite(+n) ? +n : 1; this._health(this._whole(Math.max(0, this.hearts - n)), -n); return this.hearts; }
  // S2 sweep: a checkpoint remembers what it stands on (anchor: the supporting collider and its owner, in the owner's frame), so
  // respawnPoint() follows a checkpoint that rides a mover and skips one whose support vanished (crumbled / rule-hidden / removed)
  // or that has nothing under it at all. Earlier checkpoints are kept (newest last) as fallbacks; then the level start.
  setCheckpoint(pos, yaw = 0) {
    const p = toV(pos);
    if (this.checkpoint && this.checkpoint.pos.distanceToSquared(p) < 0.25) { this.checkpoint.yaw = yaw ?? this.checkpoint.yaw; return false; }
    if (this.checkpoint) { (this._cpPrev ||= []).push(this.checkpoint); if (this._cpPrev.length > 6) this._cpPrev.shift(); }
    this.checkpoint = { pos: p, yaw: Number.isFinite(yaw) ? yaw : 0 };
    Object.defineProperty(this.checkpoint, 'anchor', { value: this._anchorFor(p), enumerable: false, writable: true });
    this.ctx?.rewind?.reached(this.checkpoint);
    this._emit('checkpoint', { pos: p.clone(), yaw: this.checkpoint.yaw });
    return true;
  }
  _anchorFor(p) {
    const col = this.host?.col; if (!col?.groundAt) return null;
    let g = null; try { g = col.groundAt(p.x, p.z, p.y + 1.0, 3, { water: true, ignore: this.host?.player }); } catch (e) { g = null; }
    const c = g?.collider; if (!c) return null;
    const o = c.owner && c.owner.pos?.isVector3 && !c.owner.isPlayer ? c.owner : null;
    if (!o) return { collider: c, owner: null };
    const y0 = o.yaw || 0, dx = p.x - o.pos.x, dz = p.z - o.pos.z, cs = Math.cos(-y0), sn = Math.sin(-y0);
    return { collider: c, owner: o, yaw0: y0, lx: dx * cs + dz * sn, ly: p.y - o.pos.y, lz: -dx * sn + dz * cs };
  }
  // live {pos, yaw} of a checkpoint record, or null when it is no longer a safe place to stand
  _resolveCheckpoint(cp) {
    if (!cp?.pos?.isVector3 || this.host?.deathZones?.wallPast(cp.pos)) return null;
    const a = cp.anchor, col = this.host?.col;
    if (a) {
      const c = a.collider, o = a.owner;
      if (!c || c.removed || c.enabled === false) return null;
      if (o) {
        if (o.alive === false || o.inactive || o._removed) return null;
        const y = o.yaw || 0, cs = Math.cos(y), sn = Math.sin(y);
        return { pos: new THREE.Vector3(o.pos.x + a.lx * cs + a.lz * sn, o.pos.y + a.ly, o.pos.z - a.lx * sn + a.lz * cs), yaw: cp.yaw + (y - a.yaw0) };
      }
      return { pos: cp.pos.clone(), yaw: cp.yaw };
    }
    // set in mid-air (no support then): only usable if there is ground or water somewhere below it now
    if (col?.groundAt) {
      const ky = this.host?.killY ?? -30;
      let g = null; try { g = col.groundAt(cp.pos.x, cp.pos.z, cp.pos.y + 1.0, Math.max(1, cp.pos.y - ky), { water: true, ignore: this.host?.player }); } catch (e) { g = null; }
      if (!g) return null;
    }
    return { pos: cp.pos.clone(), yaw: cp.yaw };
  }
  // where the hero comes back: the newest checkpoint that is still safe, else an older one, else null (= the level start)
  respawnPoint() {
    const list = [this.checkpoint, ...(this._cpPrev || []).slice().reverse()];
    for (const cp of list) { const r = this._resolveCheckpoint(cp); if (r) return r; }
    return null;
  }
  // the newest checkpoint killed the hero again before they ever stood anywhere: drop it (death-loop breaker, World calls it)
  rejectCheckpoint() {
    if (!this.checkpoint) return false;
    this.checkpoint = (this._cpPrev && this._cpPrev.pop()) || null;
    return true;
  }
  // W4K win gate (one per World; reset() clears it, so a restart starts ungated): fn(opts) -> undefined (go on as normal) | bool
  // (the result of win(), nothing else happens). The mode kit routes the goal star and forced wins through its mode card.
  setWinGate(fn) { this._winGate = typeof fn === 'function' ? fn : null; return () => { if (this._winGate === fn) this._winGate = null; }; }
  get winGate() { return this._winGate || null; }
  win(opts = null) {
    if (this.finished) return false;
    const gate = this._winGate;
    if (gate) { const r = gate(opts); if (r !== undefined) return !!r; }
    const force = opts === true || !!opts?.force;
    const obj = this.ctx?.objectives;
    if (!force && obj && Array.isArray(obj.list) && obj.list.length) {
      try { obj.report('reach_goal', { tag: opts?.tag ?? null }); } catch (e) { console.error(e); }
      if (this.finished) return true; // objectives finished the level from inside report()
      if (obj.blocking ?? !obj.allDone) {
        if (this.time - this._gateToastT > 2) { this._gateToastT = this.time; const left = obj.list.filter((o, i) => !o.optional && !obj.done(i)).length; this.toast(left > 1 ? `Finish the goals first: ${left} left!` : left === 1 ? 'Finish the goals first: one more to go!' : 'Finish the goals first!'); }
        return false;
      }
    }
    this.finished = true;
    if (this.host) this.host.finished = true;
    this._sound('win');
    try { const p = this.ctx?.player?.pos; if (p) this.ctx.particles.burst('confetti', p.clone().setY(p.y + 1.5), { count: 60 }); } catch (e) {}
    this._emit('win', { time: this.time, coins: this.found, stars: this.stars, score: this.score.get('player'), rival: this.score.get('rival') });
    return true;
  }
  toast(text) { this._emit('toast', String(text ?? '')); }
}

// =====================================================================================================================
// V1-11 engine services: deterministic simulation randomness, replay record / play, perf counters.
// installSimServices(world) -> world.sim (idempotent). World calls it from its constructor (right after this._perf).
//
// 1. Deterministic Math.random inside the simulation. Gameplay code all over the tree still calls Math.random, and three.js
//    draws 4 Math.random values for every new material / geometry / object UUID, so the number of draws depends on what
//    module caches already hold (the first play of a level builds materials, a restart reuses them): every later random draw
//    shifts and enemies diverge. While World builds or steps, Math.random is replaced by a counter-based generator scoped
//    to (level seed, scope, tick): each entity's construction is its own scope (re-keyed after its mesh is built, see
//    Actor), each entity's update() each substep is its own scope, and everything else in a substep shares a world scope.
//    A cache hit / miss can only perturb draws inside the one scope that built something, and adding a part to a level
//    does not reshuffle any other part. Outside World (editor, UI, render-side particles) Math.random is the real one.
//    world.sim.random() is the current scope's generator; world.sim.scoped(key, fn) runs fn in a fresh named scope.
//    Opt out per level: settings.realRandom = true.
// 2. Replay: world.sim.record() starts recording the input facade each render frame; world.sim.stopRecording() -> rec
//    { v:1, level, seed, dt (number, or one per frame when it varied), frames:[[mx, mz, held, lookDx, lookDy]], hashes:[[frame, hash]] } (format shared with
//    dev/qa/replay.mjs; held bits in REPLAY_BUTTONS order). scheme:3 marks recordings with a dive button of its own; scheme:2 marks recordings made since running and the spin button: two more
//    held bits (REPLAY_EXTRA) and, on frames that pick a spell, [.., spellSel, spellCycle]. Without it the old attack = spin rule plays. world.sim.play(rec, {onEnd}) feeds the rows back into the input
//    facade (World's real Input keeps polling but its values are overwritten before every frame) and checks hashes;
//    world.sim.playing / .replayFrame / .mismatch. stateHash(world) hashes hero + entity poses (32-bit).
// 3. Perf counters: world._perf gains {frame ms, subs (substeps last frame), ents, awake, slow, frozen, statics, sys:{pre,
//    world, post} ms, ents ms, hot:[{type, ms}] (top entity types by update cost, sampled every 30 frames), batch {static
//    meshes in/out, actor rigs / merged / restores}, inst {sets, instances}, draw {calls, tris} (when a renderer is
//    known)}; world.sim.perf() returns a fresh snapshot.
// =====================================================================================================================
export const REPLAY_BUTTONS = ['jump', 'crouch', 'action', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'respawn'];
const REPLAY_EXTRA = ['run', 'spin', 'dive'], REPLAY_ALL = [...REPLAY_BUTTONS, ...REPLAY_EXTRA], LINKED = 1 << 20; // LINKED: Interact and dive were one press (a controller)
const MIX = (h) => { h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); return (h ^ (h >>> 16)) >>> 0; };
const strHash = (s) => { s = String(s); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const r3 = (v) => Math.round(v * 1000) / 1000;

// key of an entity's random stream: persistent id, then level part id, then type + position (stable across runs)
function entityKey(e, part) {
  const p = part || e?.part; if (!p) return 0x5eed;
  const pr = p.props; if (pr && pr.$pid) return strHash('p:' + pr.$pid);
  if (p.id != null && !p.spawned) return strHash('i:' + p.id);
  const q = Array.isArray(p.pos) ? p.pos : [0, 0, 0];
  return strHash('t:' + p.type + ':' + r3(+q[0] || 0) + ',' + r3(+q[1] || 0) + ',' + r3(+q[2] || 0));
}

export function stateHash(world) {
  let h = 0x811c9dc5;
  const f = (v) => { h = MIX(h ^ (Math.round((+v || 0) * 1000) | 0)); };
  const p = world?.player; if (p?.pos) { f(p.pos.x); f(p.pos.y); f(p.pos.z); f(p.vel?.y); }
  for (const e of world?._liveEntities?.() || world?.entities || []) { if (e._static || e.alive === false || !e.pos) continue; f(e.pos.x); f(e.pos.y); f(e.pos.z); f(e.yaw); }
  return h >>> 0;
}

export function installSimServices(world) {
  if (!world || typeof world._create !== 'function' || typeof world.update !== 'function') return null;
  if (world.sim) return world.sim;
  const seed0 = () => { const s = world.ctx?.rng?.seed; return Number.isFinite(s) ? s >>> 0 : strHash(world.level?.name ?? 'level'); };
  const real = Math.random;
  let base = 0, n = 0, depth = 0, savedRandom = null, spawnN = 0, frames = 0;
  const random = () => MIX((base + Math.imul(++n, 0x9e3779b9)) | 0) / 4294967296;
  let seedC = null; // cached level seed (ctx.rng is rebuilt on restart: reset() clears the cache)
  const enter = (key, tick) => { if (seedC === null && world.ctx) seedC = seed0(); base = MIX((seedC ?? seed0()) ^ MIX((key >>> 0) ^ MIX((tick | 0) + 0x632be5ab))); n = 0; };
  const on = () => !world.level?.settings?.realRandom;
  // swap Math.random for the scoped generator for the duration of fn (re-entrant)
  const within = (key, tick, fn) => {
    const pb = base, pn = n;
    if (depth++ === 0) { savedRandom = Math.random; if (on()) Math.random = random; }
    enter(key, tick);
    try { return fn(); } finally { base = pb; n = pn; if (--depth === 0) { Math.random = savedRandom; savedRandom = null; } }
  };
  const WORLD = strHash('world'), FRAME = strHash('frame'), BUILD = strHash('build'), SYSTEMS = strHash('systems');
  const tick = () => world.ctx?.tick | 0;

  // ---- perf counters (augment World's own _perf object; World may (re)create it after this install)
  const PERF0 = { frame: 0, subs: 0, ents: 0, awake: 0, slow: 0, frozen: 0, statics: 0, sys: { pre: 0, world: 0, post: 0 }, entsMs: 0, hot: [], batch: null, inst: null, draw: null };
  const perfObj = () => { const p = world._perf || (world._perf = { n: 0, ms: 0, max: 0 }); if (!('subs' in p)) Object.assign(p, structuredClone(PERF0)); return p; };
  let sample = false, frameN = 0; const hotAcc = new Map(); const sysAcc = { pre: 0, world: 0, post: 0 }; let entAcc = 0, subs = 0;

  // ---- wrap entity creation: one scope per entity, keyed by its part
  // ---- wrap entity creation: one scope per entity, keyed by its part; re-keyed right after def.buildMesh so the number of
  // UUID draws spent building (cache dependent) never shifts the constructor's own random choices
  const create = world._create;
  world._create = function (part, fromLevel) {
    const key = part?.spawned || !fromLevel ? strHash('s' + ++spawnN + ':' + part?.type) : entityKey(null, part);
    const def = this.deps?.registry?.getDef?.(part?.type), bm = def?.buildMesh;
    let wrapped = false;
    if (typeof bm === 'function' && on()) { try { def.buildMesh = function (...a) { try { return bm.apply(this, a); } finally { sim.rekey('mesh'); } }; wrapped = true; } catch (e) {} }
    try { return within(key, 0, () => create.call(this, part, fromLevel)); } finally { if (wrapped) def.buildMesh = bm; }
  };
  // ---- wrap update(): every entity's update runs in its own scope each substep
  const wrapEntity = (e) => {
    if (!e || e._simWrapped || typeof e.update !== 'function' || e === world.player) return;
    const upd = e.update; const key = entityKey(e);
    e._simWrapped = true; e._simKey = key;
    e.update = function (dt, ctx) {
      if (depth === 0) return within(key, tick(), () => upd.call(this, dt, ctx)); // called from outside a substep
      const pb = base, pn = n; enter(key, world.ctx.tick | 0); // fast path (no closure): already inside the substep scope
      if (!sample) { try { return upd.call(this, dt, ctx); } finally { base = pb; n = pn; } }
      const t0 = nowMs();
      try { return upd.call(this, dt, ctx); } finally { base = pb; n = pn; const ms = nowMs() - t0; entAcc += ms; const ty = this.part?.type || '?'; hotAcc.set(ty, (hotAcc.get(ty) || 0) + ms); }
    };
  };
  world.events?.on?.('entitySpawned', wrapEntity);
  for (const e of world.entities || []) wrapEntity(e);
  const sub = world._substep;
  world._substep = function (h, first) { subs++; return within(WORLD, tick() + 1, () => sub.call(this, h, first)); };
  const ticker = world._tickSystems;
  world._tickSystems = function (phase, h) {
    if (!sample) return ticker.call(this, phase, h);
    const t0 = nowMs(); try { return ticker.call(this, phase, h); } finally { sysAcc[phase] = (sysAcc[phase] || 0) + nowMs() - t0; }
  };
  const bs = world._buildSystems;
  world._buildSystems = function () {
    const r = within(SYSTEMS, 0, () => bs.call(this));
    // services that act at level start or from inside other scopes get scopes of their own (keyed by name / trigger + tick)
    const c = this.ctx;
    const m = c?.mutators; if (m && typeof m.start === 'function' && !m.start._sim) { const st = m.start; m.start = function (...a) { return within(strHash('mutators'), 0, () => st.apply(this, a)); }; m.start._sim = true; }
    const ru = c?.rules; if (ru && typeof ru.fire === 'function' && !ru.fire._sim) { const fi = ru.fire; ru.fire = function (trigger, payload) { return within(strHash('rule:' + trigger), tick(), () => fi.call(this, trigger, payload)); }; ru.fire._sim = true; }
    return r;
  };
  const ab = world._afterBuild;
  world._afterBuild = function () { return within(BUILD, 0, () => ab.call(this)); };

  // ---- replay
  const R = { rec: null, play: null };
  const snap = (inp) => {
    let held = 0; REPLAY_ALL.forEach((k, i) => { if (inp?.[k]?.held) held |= 1 << i; }); if (inp?.dive?.linked) held |= LINKED;
    const pick = inp?.spellSel >= 0 || inp?.spellCycle ? [inp.spellSel ?? -1, inp.spellCycle || 0] : [];
    return [r3(inp?.move?.x || 0), r3(inp?.move?.z || 0), held, r3(inp?.look?.dx || 0), r3(inp?.look?.dy || 0), ...pick];
  };
  const feed = (inp, row, prev, scheme) => {
    const [mx, mz, held, ldx, ldy, sel = -1, cycle = 0] = row, old = !(scheme >= 2);
    inp.oldScheme = old; if (!old) { inp.spellSel = sel; inp.spellCycle = cycle; }
    inp.move.x = mx; inp.move.z = mz; if (inp.look) { inp.look.dx = ldx; inp.look.dy = ldy; } inp.lookActive = !!(ldx || ldy);
    REPLAY_ALL.forEach((k, i) => { const b = inp[k]; if (!b) return; if (old && i >= REPLAY_BUTTONS.length) { b.held = b.pressed = b.released = false; return; } const bit = 1 << i, h = !!(held & bit), was = !!(prev & bit); b.held = h; if (h && !was) b.pressed = true; if (!h && was && 'released' in b) b.released = true; });
    if (inp.dive) { inp.dive.linked = !(scheme >= 3) || !!(held & LINKED); if (!(scheme >= 3)) for (const k of ['pressed', 'held', 'released']) inp.dive[k] = inp.action[k]; } // recorded when Interact was also the dive
    return held;
  };
  const upd0 = world.update;
  const upd = { call: (self, d) => within(FRAME, ++frames, () => upd0.call(self, d)) }; // per-frame code (camera, frame hooks) scoped too
  world.update = function (dt) {
    const inp = world.input; const t0 = nowMs();
    sample = ++frameN % 30 === 0; if (sample) { hotAcc.clear(); entAcc = 0; sysAcc.pre = sysAcc.world = sysAcc.post = 0; }
    subs = 0;
    const P = R.play;
    if (P && inp) {
      if (P.i < P.rec.frames.length) { const poll = inp.poll; inp.poll = (d) => { try { poll?.call(inp, d); } catch (e) {} P.prev = feed(inp, P.rec.frames[P.i], P.prev, P.rec.scheme); }; try { upd.call(this, typeof P.rec.dt === 'number' ? P.rec.dt : P.rec.dt?.[P.i] ?? dt); } finally { inp.poll = poll; } }
      else upd.call(this, dt);
      const hs = P.rec.hashes; while (P.h < hs.length && hs[P.h][0] === P.i) { const got = stateHash(world); if (got !== hs[P.h][1] && P.mismatch < 0) P.mismatch = P.i; P.h++; }
      P.i++;
      if (P.i >= P.rec.frames.length && !P.done) { P.done = true; R.play = null; try { P.onEnd?.({ frames: P.i, mismatch: P.mismatch }); } catch (e) { console.error(e); } }
    } else {
      if (R.rec && inp) {
        const poll = inp.poll;
        let rowNow = null;
        // Let the same World guard handle a failed read during recording.
        // If polling fails, record the neutral input the simulation consumed.
        inp.poll = (d) => { poll?.call(inp, d); rowNow = snap(inp); };
        try { upd.call(this, dt); } finally { inp.poll = poll; }
        R.rec.frames.push(rowNow || snap(inp));
        R.rec.dt.push(dt);
        const f = R.rec.frames.length - 1;
        if (f % (R.rec.every || 30) === 0) R.rec.hashes.push([f, stateHash(world)]);
      } else upd.call(this, dt);
    }
    const perf = perfObj(); perf.frame = r3(nowMs() - t0); perf.subs = subs;
    if (sample) {
      perf.sys = { pre: r3(sysAcc.pre), world: r3(sysAcc.world), post: r3(sysAcc.post) }; perf.entsMs = r3(entAcc);
      perf.hot = [...hotAcc].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([type, ms]) => ({ type, ms: r3(ms) }));
      counts();
    }
  };
  function counts() {
    const perf = perfObj(); let ents = 0, awake = 0, slow = 0, frozen = 0, statics = 0;
    const live=world._liveEntities?.() || world.entities;
    ents=statics=world.entities.length-live.length;
    for (const e of live) { if (e.alive === false) continue; ents++; if (e._static) statics++; else if (e._act === 2) frozen++; else if (e._act === 1) slow++; else awake++; }
    Object.assign(perf, { ents, awake, slow, frozen, statics });
    const sb = world._batch?.stats, abs = world._actorBatch?.stats;
    perf.batch = { staticIn: sb?.meshesIn ?? 0, staticOut: sb?.meshesOut ?? 0, actorMerged: abs?.merged ?? 0, rigs: abs?.rigs ?? 0, restores: abs?.restores ?? 0, actorIn: abs?.meshesIn ?? 0, actorOut: abs?.meshesOut ?? 0 };
    let sets = 0, inst = 0; world.root?.children?.forEach?.((c) => { const s = c.userData?.instanceSet; if (s) { sets++; inst += s.count; } });
    perf.inst = { sets, instances: inst };
    const info = world.deps?.renderer?.info?.render; perf.draw = info ? { calls: info.calls, tris: info.triangles } : null;
  }

  // a restarted World must step exactly like a fresh one (replays start from either): World.restart keeps its activation
  // substep counter / classify timer / spawn id counter (docs/HOOKS3.md V1-11 asks World to reset them itself)
  function restartClean() {
    try { world.restart(); } catch (e) { console.error('[sim] restart', e); }
    world._subN = 0; world._actT = 0; world._spawnN = 0; world._hitstop = 0;
  }
  const sim = {
    get random() { return random; },
    real,
    scoped: (key, fn) => within(typeof key === 'number' ? key : strHash(key), tick(), fn),
    // re-key the current scope (Actor calls this after its mesh is built so cache-dependent UUID draws never shift gameplay draws)
    rekey(key) { if (depth > 0) enter(MIX(base ^ (typeof key === 'number' ? key : strHash(key ?? 'rekey'))), 0); },
    reset() { spawnN = 0; frames = 0; seedC = null; },
    stateHash: () => stateHash(world),
    record(o = {}) { if (o.restart) restartClean(); R.play = null; R.rec = { v: 1, scheme: 3, level: world.level?.name ?? '', seed: seed0(), every: o.hashEvery || 30, dt: [], frames: [], hashes: [] }; return true; },
    stopRecording() { const r = R.rec; R.rec = null; if (r) { delete r.every; if (r.dt.length && r.dt.every((d) => d === r.dt[0])) r.dt = r.dt[0]; } return r; },
    get recording() { return !!R.rec; },
    play(rec, o = {}) {
      if (!rec || !Array.isArray(rec.frames)) return false;
      R.rec = null; R.play = { rec: { ...rec, hashes: Array.isArray(rec.hashes) ? rec.hashes : [] }, i: 0, h: 0, prev: 0, mismatch: -1, done: false, onEnd: o.onEnd };
      if (o.restart ?? (world.ctx?.tick | 0) > 0) restartClean();
      return true;
    },
    stop() { R.play = null; },
    get playing() { return !!R.play; },
    get replayFrame() { return R.play ? R.play.i : -1; },
    get mismatch() { return R.play ? R.play.mismatch : -1; },
    perf() { counts(); return JSON.parse(JSON.stringify(perfObj())); },
  };
  world.sim = sim;
  return sim;
}
// re-key helper for entity constructors (no-op outside a World build scope)
export function simRekey(ctx, key) { try { ctx?.worldRef?.sim?.rekey?.(key); } catch (e) {} }
