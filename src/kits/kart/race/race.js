// W3-03 Kart race: the race service (ctx.kits.kart.race, also ctx.race). One per World build.
//   States: idle (no controller: free roam, items still work on any kart) -> grid -> intro (fly-by, skippable) -> countdown
//   (3-2-1, start boost window) -> racing -> done (results card; rivals finish or get estimated) -> next (GP: next round).
//   Modes: race | gp | timetrial | balloon | coins | elimination (data.js RACE_MODES).
//   Racer record: {id, name, color, isPlayer, ent, handle, ai, pers, lap, lapIdx, dist, best, s, u, prog, place, finished, time,
//     lapTimes[], item, roulette, trail, orbit, coins, fx{}, balloons, pops, points, out, hits}
//   Positions = continuous distance along the baked track (closed: laps * L + s), so they are exact everywhere on the lap.
//   Rule triggers fired (see kit_kart_race.js vocabulary): kartRaceStart, kartCountdown, kartLap, kartFinalLap, kartFinish,
//   kartPlace, kartItemUsed, kartHit, kartCoins, kartBalloon, kartBattleOver. ctx.events 'kartRace' {type, ...} mirrors them.
//   API: attach(ctrl), detach(ctrl), addRival(ent), removeRival(ent), start(spec), restart(), endRace(), nextRound(),
//   playerRec, racers, order, state, mode, laps, raceT, track, items, hitRacer(rec, kind, src, o), addCoins(rec, n),
//   giveItem(rec|'player', id), recFor(ent), topFor(rec), racerAhead/Behind(rec), emit(type, rec, data), flashPlayer(text)
import * as THREE from 'three';
import { clamp, wrapAngle, approach } from '../../../core/math.js';
import { createRng } from '../../../core/rng.js';
import { CLASSES, BASE_TOP, BOOST, HIT, PERSONALITIES, PERSONALITY_BY_ID, RACER_COLORS, pointsFor, ITEM_BY_ID, GP_POINTS, TROPHY } from './data.js';
import { findTrack } from './track.js';
import { handleFor } from './kartHandle.js';
import { ItemSystem } from './items.js';
import { AIDriver } from './ai.js';
import { Crown, Mission } from './events.js';
import { staffPlayers, GhostRecorder, GhostPlayer, loadGhost, saveGhost, ghostKey } from './ghost.js';
import { gpSession, recordGpRound, gpStandings, resetGp } from './gp.js';
import { KartHud } from '../../../ui/kart/hud.js';

let RACE_UID = 0;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const sfx = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p?.clone ? p.clone() : p, o || {}); } catch (e) {} };
export const ordinal = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
export const fmtTime = (t) => { if (!Number.isFinite(t)) return '--:--.--'; t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
const num = (v, d) => { const n = +v; return Number.isFinite(n) ? n : d; };

export function readOpts(props = {}) {
  const mode = ['race', 'gp', 'timetrial', 'balloon', 'coins', 'tag', 'elimination'].includes(props.mode) ? props.mode : 'race';
  return {
    mode, laps: clamp(Math.round(num(props.laps, 3)), 1, 9), racers: clamp(Math.round(num(props.racers, 8)), 1, 12),
    cls: CLASSES[props.cls] ? props.cls : 'brisk', items: props.items || 'all', itemList: String(props.itemList || '').split(/[,\s]+/).filter(Boolean),
    rubber: clamp(num(props.rubber, 50), 0, 100) / 100, difficulty: clamp(num(props.difficulty, 5), 1, 10), winPlace: clamp(Math.round(num(props.winPlace, 3)), 1, 12),
    autoStart: props.autoStart !== false, channel: String(props.channel || ''), winChannel: String(props.winChannel || ''), intro: props.intro !== false,
    gridSpot: props.gridSpot || 'back', playerKart: props.playerKart !== false, time: clamp(num(props.time, 150), 30, 600), balloons: clamp(Math.round(num(props.balloons, 3)), 1, 5),
    cup: String(props.cup || ''), round: clamp(Math.round(num(props.round, 1)), 1, 4), next: String(props.next || ''), name: String(props.trackName || props.name || ''),
    coinsOnTrack: props.coins !== false, ghost: props.ghost !== false, autoFill: props.autoFill !== false, startBoost: props.startBoost !== false,
    rival: String(props.rival || ''), music: props.music || '', staffGhost: String(props.staffGhost || ''),
  };
}

export class KartRace {
  constructor(ctx, kit) {
    this.ctx = ctx; this.kit = kit; this.state = 'idle'; this.ctrl = null; this.ctrls = []; this.rivalEnts = new Set();
    this.racers = []; this.order = []; this.track = null; this.opts = readOpts({}); this.mode = 'race'; this.cls = CLASSES.brisk; this.baseTop = BASE_TOP;
    this.raceT = 0; this.cd = 0; this.flash = null; this.flashes = []; this.results = null; this.doneT = 0; this.avgSpeed = 16;
    this.rng = (() => { try { return ctx.rng?.fork ? ctx.rng.fork('kartRace') : createRng(7); } catch (e) { return createRng(7); } })();
    this.items = new ItemSystem(this); this.hud = null; this._finN = 0; this.balloonMeshes = new Map(); this.version = 0;
    this.uid = ++RACE_UID;
    this.playerRec = this._mkRec({ isPlayer: true, name: 'You', color: '#ffffff', ent: null });
    this.racers.push(this.playerRec);
    this.offCrane=ctx.events?.on?.('kartCrane',({kart})=>{
      const r=this.recFor(kart);
      if(!r||!kart?.kb)return;
      r.coins=kart.coins;
      r.recoveries=(r.recoveries||0)+1;
    });
  }
  get busy() { return this.state === 'countdown' || this.state === 'racing' || this.state === 'intro'; }
  get active() { return this.state !== 'idle'; }
  get laps() { return this.opts.laps; }
  get isBattle() { return this.mode === 'balloon' || this.mode === 'coins' || this.mode === 'tag'; }
  _mkRec(o) {
    return { id: o.id || (o.isPlayer ? 'player' : 'r' + this.racers.length), name: o.name, color: o.color, isPlayer: !!o.isPlayer, ent: o.ent || null, handle: null, ai: null, pers: o.pers || null,
      lap: 1, lapIdx: -1, dist: 0, best: -1e9, s: null, u: 0, d: 0, prog: 0, place: 1, finished: false, finishOrder: 0, time: 0, lapTimes: [], lapStart: 0, bestLap: null,
      item: null, roulette: null, trail: null, orbit: 0, coins: 0, fx: {}, balloons: 3, pops: 0, points: 0, out: false, hits: 0, hitsDealt: 0, hitAt: null, slipT: 0, wrongT: 0, stuckT: 0,
      offT: 0, gumT: 0, iceT: 0, pogoT: 0, sector: 0, sectors: [], towS: null, kartHidden: false, gridSlot: 0, itemsUsed: 0, tricks: 0 };
  }
  // ------------------------------------------------------------------ registration
  attach(ctrl) {
    if (!this.ctrls.includes(ctrl)) this.ctrls.push(ctrl);
    // the active controller: GP round 1 / the first one placed; others wait for nextRound()
    if (!this.ctrl) { const first = this.ctrls.slice().sort((a, b) => (num(a.part.props?.round, 1) - num(b.part.props?.round, 1)))[0]; this._use(first); }
    else if (num(ctrl.part.props?.round, 1) < num(this.ctrl.part.props?.round, 1) && this.state === 'grid' && !this.built) this._use(ctrl);
  }
  detach(ctrl) { this.ctrls = this.ctrls.filter((c) => c !== ctrl); if (this.ctrl === ctrl) { this.ctrl = null; this.state = 'idle'; this.track = null; this.built = false; this._teardownRivals(); } }
  _use(ctrl) {
    this.ctrl = ctrl; this.opts = readOpts(ctrl.part.props || {}); this.mode = this.opts.mode; this.cls = CLASSES[this.opts.cls] || CLASSES.brisk;
    this.baseTop = BASE_TOP * this.cls.speed; this.state = 'grid'; this.built = false; this.gridT = 0; this.results = null; this.doneT = 0; this.raceT = 0; this._finN = 0;
    if (this.mode === 'timetrial') { this.opts.items = 'none'; this.opts.racers = 1; }
    this.version++;
  }
  addRival(ent) { this.rivalEnts.add(ent); if (this.built && !this.racers.some((r) => r.ent === ent)) this._addRivalRec(ent); }
  removeRival(ent) { this.rivalEnts.delete(ent); const r = this.racers.find((x) => x.ent === ent); if (r) { this.items.clearFor(r); this.racers = this.racers.filter((x) => x !== r); this._dropBalloons(r); } }
  // Wave 4 lap hook: the lap a kart (entity) is on (1-based; 0 = not racing)
  lapOf(ent) { const r = this.recFor(ent); return r && this.state && this.state !== 'idle' ? r.lap : 0; }
  recFor(ent) { if (!ent) return null; if (ent === this.ctx.player || ent === this.ctx.player?.mounted) return this.playerRec; return this.racers.find((r) => r.ent === ent) || null; }
  _addRivalRec(ent) {
    const had = this.racers.find((r) => r.ent === ent); if (had) return had;
    const props = ent.part?.props || {}; const idx = this.racers.length;
    const pers = PERSONALITY_BY_ID[props.personality] || PERSONALITIES[(idx - 1 + PERSONALITIES.length) % PERSONALITIES.length];
    const isRival = this.opts.rival && pers.id === this.opts.rival;
    const diff = clamp(num(props.difficulty, this.opts.difficulty) + (isRival ? 1 : 0), 1, 10);
    const rec = this._mkRec({ name: String(props.name || '').trim() || pers.name, color: String(props.color || '') || pers.color || RACER_COLORS[idx % RACER_COLORS.length], ent, pers });
    rec.id = 'r' + (ent.part?.id || idx); rec.rivalMark = isRival;
    rec.ai = new AIDriver(rec, pers, diff * (this.cls.ai ?? 1), this.rng.fork ? this.rng.fork(rec.id) : this.rng);
    rec.handle = handleFor(ent); rec.balloons = this.opts.balloons;
    // GP points carry over
    const sess = gpSession(this); if (sess) { const row = sess.rows.find((r) => r.name === rec.name); if (row) rec.points = row.points; }
    this.racers.push(rec); return rec;
  }
  _teardownRivals() { for (const r of this.racers) if (!r.isPlayer) { this.items.clearFor(r); this._dropBalloons(r); } this.racers = [this.playerRec]; }
  // ------------------------------------------------------------------ build (first update after the controller exists)
  build() {
    const ctx = this.ctx, C = this.ctrl; if (!C) return;
    this.built = true; this.items.dispose(); this._teardownRivals();
    this.track = this.isBattle && C.part.props?.arenaTrack !== true ? (this._battleTrack()) : findTrack(ctx, C);
    if (this.track) this.track.setMirror(!!this.cls.mirror);
    if (this.track && !this.track.closed) this.opts.laps = 1;
    // rivals: placed ones (nearest this controller first), then auto-fill personalities up to the racer count
    const mine = [...this.rivalEnts].filter((e) => e.alive !== false && (!e.part?.props?.controller || e.part.props.controller === (C.part.props?.name || '')));
    const want = this.mode === 'timetrial' ? 0 : Math.max(0, this.opts.racers - 1);
    for (const e of mine.slice(0, Math.max(want, 0))) this._addRivalRec(e);
    for (const e of mine.slice(want)) e.setActive?.(false, { fx: false });
    if (this.opts.autoFill && this.racers.length - 1 < want) this._autoFill(want - (this.racers.length - 1));
    // grid
    const pr = this.playerRec; pr.balloons = this.opts.balloons; pr.coins = 0; pr.fx = {}; pr.finished = false; pr.out = false;
    const sess = gpSession(this); if (sess) for (const r of this.racers) { const row = sess.rows.find((y) => (r.isPlayer ? y.isPlayer : y.name === r.name)); r.points = row ? row.points : 0; }
    this._grid(); this.state = 'grid'; this.gridT = 0;
    this.mission?.dispose(); this.crown?.dispose(); this.battleT=null;
    const cfg=ctx.level?.ext?.kart;
    this.crown=this.mode==='tag'?new Crown(this):null;
    this.mission=cfg?.mission?new Mission(this,cfg.mission):null;
    this.ghost?.dispose();
    this.staff?.forEach(g=>g.dispose());
    this.staff=this.mode==='timetrial'?staffPlayers(this,cfg?.staff):[];
    // ghost (time trial)
    this.ghostRec = null; this.ghost = null;
    if (this.mode === 'timetrial' && this.opts.ghost) {
      const g = loadGhost(ghostKey(ctx, this), null, ctx.save) || (this.opts.staffGhost ? loadGhost(null, this.opts.staffGhost) : null);
      if (g) this.ghost = new GhostPlayer(ctx, g, this);
    }
    // ctx.racing compatibility (PlayerController hold-to-exit, old HUD bits read state / player)
    if (!ctx.racing || ctx.racing._kart) ctx.racing = { _kart: true, gate: C, get state() { return 'racing'; }, player: pr, laps: this.opts.laps, register() {}, flash: null };
    this.emit('built', null, {});
  }
  _battleTrack() {
    // battle arenas do not need a track; if checkpoints / a path exist they still give the minimap a ring
    const C = this.ctrl; const t = findTrack(this.ctx, C); return t && t.source !== 'oval' ? t : null;
  }
  _autoFill(n) {
    const ctx = this.ctx, C = this.ctrl; if (!ctx.spawn) return;
    const used = new Set(this.racers.map((r) => r.pers?.id).filter(Boolean));
    const pool = PERSONALITIES.filter((p) => !used.has(p.id)).concat(PERSONALITIES.filter((p) => used.has(p.id)));
    // the maker's chosen rival always races
    if (this.opts.rival) { const i = pool.findIndex((p) => p.id === this.opts.rival); if (i > 0) pool.unshift(pool.splice(i, 1)[0]); }
    for (let i = 0; i < n; i++) {
      const pers = pool[i % pool.length];
      let e = null;
      try { e = ctx.spawn('kart_rival', { pos: [C.pos.x, C.pos.y + 0.5, C.pos.z], yaw: (C.yaw * 180) / Math.PI, props: { personality: pers.id, difficulty: this.opts.difficulty, $autoFill: true } }); } catch (err) { console.error('[kart race] spawn rival', err); }
      if (e) { this.rivalEnts.add(e); this._addRivalRec(e); }
    }
  }
  gridPose(slot, out = new THREE.Vector3()) {
    const T = this.track, C = this.ctrl;
    if (!T || this.isBattle) { // battle: a ring around the controller
      const n = Math.max(2, this.racers.length), a = (slot / n) * Math.PI * 2 + C.yaw, R = 9 + n * 0.6;
      out.set(C.pos.x + Math.sin(a) * R, C.pos.y + 0.4, C.pos.z + Math.cos(a) * R); return { pos: out, yaw: a + Math.PI };
    }
    const row = Math.floor(slot / 2), side = slot % 2 ? 1 : -1;
    const s = T.closed ? T.wrap(-5 - row * 4.2 - (side > 0 ? 2.1 : 0)) : 4 + (12 - row) * 0.1 + (this.racers.length - slot) * 0;
    const hw = T.halfWidth(s); const u = side * Math.min(hw * 0.45, 2.6);
    const sOpen = T.closed ? s : Math.max(2, 2 + (Math.ceil(this.racers.length / 2) - row) * 4.2);
    T.world(T.closed ? s : sOpen, u, out); out.y += 0.6;
    return { pos: out, yaw: T.heading(T.closed ? s : sOpen) };
  }
  _grid() {
    const n = this.racers.length; const pr = this.playerRec; let order = this.racers.slice();
    const sess = gpSession(this);
    if (sess && sess.round > 1) { // GP: reverse of the standings so far (top 8), player included
      const pts = (r) => r.points || 0; order.sort((a, b) => pts(a) - pts(b));
    } else {
      order = order.filter((r) => !r.isPlayer);
      const spot = this.opts.gridSpot === 'front' ? 0 : this.opts.gridSpot === 'middle' ? Math.floor(n / 2) : n - 1;
      order.splice(Math.min(spot, order.length), 0, pr);
    }
    this._gridMarks(); // before the karts stand on them
    order.forEach((r, i) => {
      r.gridSlot = i; const g = this.gridPose(i, new THREE.Vector3());
      r.lap = 1; r.lapIdx = -1; r.finished = false; r.finishOrder = 0; r.time = 0; r.lapTimes = []; r.bestLap = null; r.item = null; r.roulette = null; r.trail = null; r.orbit = 0; r.fx = {}; r.coins = 0; r.out = false; r.balloons = this.opts.balloons; r.pops = 0; r.hits = 0; r.sector = 0; r.sectors = [];
      r.gridPos = g.pos.clone(); r.gridYaw = g.yaw;
      if (!r.isPlayer && r.handle) { r.handle.respawn(g.pos, g.yaw); r.handle.freeze(true); }
      if (this.track) { const pj = this.track.project(g.pos, null); r.s = pj.s; r.u = pj.u; r.dist = this.track.closed ? (pj.s > this.track.L / 2 ? pj.s - this.track.L : pj.s) : pj.s; r.best = r.dist; r.lapIdx = Math.floor(r.best / this.track.L); r.startDist = r.dist; }
    });
    // player: park their kart on the slot if they are already driving one; otherwise they get one at the countdown
    const pm = this.ctx.player?.mounted; if (pm) { const h = handleFor(pm); h.respawn(pr.gridPos, pr.gridYaw); }
  }
  // the painted slot marks lie on the road, round its bend and up its bank
  _gridMarks() {
    const T = this.track, C = this.ctrl, o = C?.object3D; if (!T?.closed || this.isBattle || !o || !this.ctx.world?.groundAt) return;
    o.updateMatrixWorld(true); const q = o.getWorldQuaternion(new THREE.Quaternion()).invert(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), side = new THREE.Vector3(), ahead = new THREE.Vector3(), M = new THREE.Matrix4();
    const lay = (m, yaw) => { // false: no road there
      const g = this.ctx.world.groundAt(at.x, at.z, at.y + 1.5, 4); if (!g) return false;
      const n = g.normal && g.normal.y > 0.5 ? g.normal : up; side.set(Math.cos(yaw), 0, -Math.sin(yaw)); side.addScaledVector(n, -side.dot(n)).normalize(); ahead.crossVectors(side, n);
      m.quaternion.setFromRotationMatrix(M.makeBasis(side, n, ahead)).premultiply(q); m.position.copy(o.worldToLocal(at.setY(g.y).addScaledVector(n, 0.02))); return true;
    };
    for (let i = 0; i < 12; i++) { const m = o.getObjectByName('slot' + i); if (m) { const { yaw } = this.gridPose(i, at); m.visible = lay(m, yaw); } }
    const line = o.getObjectByName('line'), road = this.ctx.level?.parts?.find((p) => p.type === 'terrain_ribbon' && p.props?.profile === 'track' && p.props.pts?.[0] && Math.hypot(...[0, 1, 2].map((k) => p.pos[k] + p.props.pts[0][k] - C.pos.toArray()[k])) < 1.5);
    if (line) line.visible = !road; // a drawn track paints its own line, square to the road
    const edge = (s) => { at.set(s * (T.halfWidth(0) - 1), 0, 0).applyQuaternion(o.quaternion).add(C.pos); return this.ctx.world.groundAt(at.x, at.z, at.y + 1.5, 4)?.y ?? C.pos.y; }, lean = edge(1) - edge(-1);
    this._foot?.removeFromParent(); this._foot = null; // a post beside the low edge of a leaning road reaches down to it
    const post = o.getObjectByName('post' + (lean < 0 ? 1 : -1)); if (Math.abs(lean) > 0.2 && post) { this._foot = post.clone(); this._foot.name = ''; this._foot.position.y -= 1.6; post.parent.add(this._foot); }
  }
  // ------------------------------------------------------------------ start
  start(spec) {
    // A rule can pick a specific grid by track name. Unknown or shared
    // names keep the selected grid (including the current cup round).
    const key = typeof spec === 'string' ? spec.trim().toLowerCase() : '';
    if (key && (this.state === 'grid' || this.state === 'idle')) {
      const matches = this.ctrls.filter(c => c.alive !== false && !c.inactive &&
        String(c.part.props?.trackName || '').trim().toLowerCase() === key);
      if (matches.length === 1 && matches[0] !== this.ctrl) this._use(matches[0]);
    }
    if (!this.ctrl) { const c = this.ctrls[0]; if (!c) return false; this._use(c); }
    if (!this.built) this.build();
    if (this.state === 'done') { this.restart(); return true; }
    if (this.state !== 'grid') return false;
    const ctx = this.ctx, pr = this.playerRec;
    // seat the player in a kart on the grid
    const p = ctx.player;
    if (p && !p.dead && this.opts.playerKart) {
      if (!p.mounted) this._givePlayerKart(); else { const h = handleFor(p.mounted); h.respawn(pr.gridPos, pr.gridYaw); }
    }
    if (this.opts.intro && this.track && ctx.director?.play && !this._introDone) { this._introDone = true; if (this._intro()) { this.state = 'intro'; return true; } }
    this._countdown(); return true;
  }
  _givePlayerKart() {
    const ctx = this.ctx, pr = this.playerRec, p = ctx.player; if (!ctx.spawn) return null;
    const phys = this.kit.physics; const reg = ctx.registry;
    const type = (ctx.level?.ext?.kart?.setup?.body && 'kart_racer') || phys?.kartType || (reg?.getDef?.('kart_racer') ? 'kart_racer' : reg?.getDef?.('kt_kart') ? 'kt_kart' : 'kart');
    const {body,wheels,kite,paint,number,driver}=ctx.level?.ext?.kart?.setup || {};
    const setup=body?{body,wheels,kite,paint,number,driver,cc:this.opts.cls}:{};
    let e = null; try { e = ctx.spawn(type, { pos: [pr.gridPos.x, pr.gridPos.y, pr.gridPos.z], yawRad: pr.gridYaw, yaw: (pr.gridYaw * 180) / Math.PI, props: { $raceKart: true, ...setup } }); } catch (err) { console.error('[kart race] player kart', err); }
    if (e) { e.yaw = pr.gridYaw; try { p.mount(e); } catch (err) {} this._spawnedKart = e; burst(ctx, 'poof', pr.gridPos, { count: 12 }); }
    return e;
  }
  _intro() {
    const T = this.track, ctx = this.ctx; const L = T.L; const shots = [];
    const at = (s, u, h) => { const p = T.world(s, u, new THREE.Vector3()); p.y += h; return p; };
    const b = T.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, R = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const cy = T.y[0];
    shots.push({ pos: new THREE.Vector3(cx + R * 0.55, cy + R * 0.45 + 12, cz + R * 0.55), look: new THREE.Vector3(cx, cy, cz), dur: 0.01, hold: 1.4, caption: this.opts.name || this.ctrl.part.props?.trackName || 'Ready to race' });
    shots.push({ pos: at(L * 0.33, 8, 6), look: at(L * 0.38, 0, 0), dur: 1.0, hold: 0.5 });
    shots.push({ pos: at(L * 0.66, -8, 5), look: at(L * 0.7, 0, 0), dur: 1.0, hold: 0.5 });
    const g = this.playerRec.gridPos || at(L - 6, 0, 0);
    shots.push({ pos: at(T.closed ? L - 22 : 0, 0, 4.5), look: g.clone(), dur: 1.1, hold: 0.3 });
    let ok = false;
    try { ok = ctx.director.play(shots, { letterbox: true, lockControls: true, skippable: true, freeze: false, onEnd: () => { if (this.state === 'intro') this._countdown(); } }) !== false; } catch (e) { ok = false; }
    return ok;
  }
  _countdown() {
    this.state = 'countdown'; this.cd = 3.6; this._lastCd = 5; this.startPress = null; this.stall = false;
    for (const r of this.racers) { r.handle?.freeze(true); r.startTiming = null; }
    this.emit('countdown', null, { n: 3 });
    sfx(this.ctx, 'whistle', { pitch: 1.3 });
  }
  _go() {
    const ctx = this.ctx; this.state = 'racing'; this.raceT = 0;
    for (const r of this.racers) {
      r.lapStart = 0; r.handle?.freeze(false);
      if (this.opts.startBoost && r.startTiming) { const B = r.startTiming === 'perfect' ? BOOST.startPerfect : r.startTiming === 'good' ? BOOST.startGood : null; if (B) r.handle?.boost(B.k, B.t, 'start'); if (r.startTiming === 'stall') r.stallT = 0.8; }
    }
    const pt = this.playerRec.startTiming;
    this.flashPlayer(pt === 'perfect' ? 'GO!  ROCKET START!' : pt === 'good' ? 'GO!  Good start' : pt === 'stall' ? 'GO!  (Stalled: too early!)' : 'GO!', pt === 'stall' ? 'warn' : 'go', 1.2);
    sfx(ctx, 'whistle'); sfx(ctx, 'cheer'); try { ctx.camera?.shake?.(0.15, 200); } catch (e) {}
    if (this.mode === 'timetrial') { this.giveItem(this.playerRec, 'fizz_crate'); this.ghostRec = new GhostRecorder(this); this.ghost?.start(); }
    this.staff?.forEach(g=>g.start());
    const kind=this.mission?.spec.kind;
    if(kind==='fire'||kind==='hit')this.giveItem(this.playerRec,kind==='fire'?'fizz_crate':'bonk_trio');
    if(kind==='clean' && this.playerRec.ent?.kb)this.playerRec.ent.kb.autoDrift=false;
    this.emit('start', null, {});
  }
  restart() { try { this.ctx.worldRef?.restart?.(); } catch (e) { console.error(e); } }
  // ------------------------------------------------------------------ per substep (registered system, 'post' phase)
  update(dt) {
    const ctx = this.ctx;
    // the player's racer follows whatever ride they sit in (any kart in any level)
    const pr = this.playerRec, P = ctx.player, m = P?.mounted || null;
    // The drivable body's tolls, hits and crane already debit its purse.
    // Mirror that value before handling race pickups. Never bill a tow twice.
    if(m?.kb && m===pr.ent && Number.isFinite(m.coins)) pr.coins=m.coins;
    pr.ent = m; pr.handle = m ? handleFor(m) : (P ? handleFor(P) : null);
    if (this.ctrl && !this.built) this.build();
    if (!this.ctrl) { this._freeRoam(dt); return; }
    const T = this.track;
    if (this.state === 'grid') {
      for (const r of this.racers) if (!r.isPlayer) r.handle?.freeze(true);
      const near = P?.pos && !P.dead && P.pos.distanceTo(this.ctrl.pos) < 24;
      if (near) { this.gridT += dt; if (this.opts.autoStart && (m ? this.gridT > 1.2 : this.gridT > (this.opts.playerKart ? 2.5 : 6))) this.start(); } else this.gridT = 0;
    } else if (this.state === 'intro') {
      if (!ctx.director?.active) this._countdown();
    } else if (this.state === 'countdown') {
      this.cd -= dt; const n = Math.ceil(this.cd);
      if (n !== this._lastCd && n >= 1 && n <= 3) { this._lastCd = n; sfx(ctx, 'checkpoint', { pitch: 0.7 + (3 - n) * 0.08 }); this.flashPlayer(String(n), 'count', 0.9); this.emit('countdown', null, { n }); }
      this._startTimings(dt);
      for (const r of this.racers) r.handle?.freeze(true);
      if (pr.handle && pr.gridPos && m) pr.handle.post?.(0);
      if (this.cd <= 0) this._go();
    } else if (this.state === 'racing' || this.state === 'done') {
      this.raceT += dt; if (this.state === 'done') this.doneT += dt;
      if (this.isBattle) this._battleTick(dt);
      if (this.mode === 'elimination') this._elimTick(dt);
    }
    if(this.state==='racing')this.mission?.update();
    // racers: projection, laps, effects, AI, recovery
    let spSum = 0, spN = 0;
    for (const r of this.racers) {
      const h = r.handle; if (!h) continue;
      this._fxTick(r, dt);
      if (T && h.pos) this._track(r, dt);
      if (!r.isPlayer && r.ai && r.ent?.alive !== false) this._driveAI(r, dt);
      if (r.isPlayer && m) this._playerInput(r, dt);
      if (this.state === 'racing') { this._slip(r, dt); this._recover(r, dt); }
      const sp = h.speed; if (Number.isFinite(sp)) { spSum += Math.abs(sp); spN++; }
      h.post(dt);
    }
    this.avgSpeed = spN ? Math.max(8, spSum / spN) : 16;
    if (this.state === 'racing' || this.state === 'done') { this._contacts(dt); this.items.update(dt); }
    else if (this.state !== 'grid') this.items.update(dt);
    this._standings(dt);
    this._balloonsTick(dt);
    if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = this.flashes.shift() || null; }
    if (this.ghostRec && this.state === 'racing' && !pr.finished) this.ghostRec.tick(dt);
    if (this.ghost) this.ghost.tick(dt);
    this.staff?.forEach(g=>g.tick(dt));
    if (this.state === 'done' && !this._continued && this.results?.won && this.doneT > 14 && !this.results.gp) this.continue();
    if (ctx.racing?._kart) { ctx.racing.laps = this.opts.laps; ctx.racing.player = pr; }
  }
  frameUpdate(dt) {
    if (!this.ctrl && !this.playerRec.item && !this.playerRec.roulette && !this.playerRec.orbit && !this.playerRec.trail && !(this.playerRec.coins > 0)) { if (this.hud) this.hud.hide(); return; }
    if (!this.hud && typeof document !== 'undefined') this.hud = new KartHud(this);
    this.hud?.update(dt);
  }
  _freeRoam(dt) {
    // no controller: items / boosts / coins still work for the player's kart
    const pr = this.playerRec; if (!pr.handle) return;
    this._fxTick(pr, dt); if (pr.ent) this._playerInput(pr, dt); pr.handle.post(dt);
    for (const r of this.racers) if (!r.isPlayer && r.handle) r.handle.post(dt);
    this.items.update(dt);
  }
  // ------------------------------------------------------------------ track progress / laps
  _track(r, dt) {
    const T = this.track, h = r.handle, prevS = r.s;
    const pj = T.project(h.pos, r.s, _pj);
    if (prevS == null) { r.s = pj.s; r.u = pj.u; r.d = pj.d; return; }
    let ds = T.delta(prevS, pj.s);
    if (Math.abs(ds) > 45) ds = 0; // a jump across the infield or a respawn: no free distance
    r.s = pj.s; r.u = pj.u; r.d = pj.d; r.h = pj.h;
    if (this.state !== 'racing' && this.state !== 'done') return;
    if (r.finished || this.isBattle) { r.dist += ds; return; }
    r.dist += ds; if (r.dist > r.best) r.best = r.dist;
    // wrong way (facing back along the track while moving)
    const hd = T.heading(r.s); const fwd = Math.cos(wrapAngle(h.yaw - hd));
    if (fwd < -0.3 && Math.abs(h.speed) > 4) r.wrongT += dt; else r.wrongT = Math.max(0, r.wrongT - dt * 2);
    if (!T.closed) { if (r.best >= T.L - 3) this._finish(r); return; }
    const k = Math.floor(r.best / T.L);
    if (k > r.lapIdx) {
      r.lapIdx = k;
      if (k >= 1) {
        const lt = this.raceT - r.lapStart; r.lapStart = this.raceT; r.lapTimes.push(lt); if (r.bestLap == null || lt < r.bestLap) r.bestLap = lt;
        if (k >= this.opts.laps) { this._finish(r); return; }
        r.lap = k + 1;
        this.emit('lap', r, { lap: r.lap, lapTime: lt });
        try { this.ctx.events?.emit?.('kartLap', { kart: r.ent || null, racer: r, lap: r.lap, laps: this.opts.laps, lapTime: lt, player: !!r.isPlayer }); } catch (e) { /* */ }
        if (r.lap === this.opts.laps) this.emit('finalLap', r, { lap: r.lap });
        if (r.isPlayer) { sfx(this.ctx, 'oneup'); this.flashPlayer(r.lap === this.opts.laps ? 'FINAL LAP!' : `LAP ${r.lap} / ${this.opts.laps}`, r.lap === this.opts.laps ? 'final' : 'lap', 1.6); }
      } else r.lapStart = this.raceT;
    }
    // time-trial sectors
    if (r.isPlayer && this.mode === 'timetrial') {
      const sec = Math.floor(clamp(T.wrap(r.s) / T.L, 0, 0.999) * 3);
      if (r.sector !== sec && sec === (r.sector + 1) % 3) { const st = this.raceT - (r.sectorStart || 0); r.sectorStart = this.raceT; r.sectors.push(st); this._split(r, r.sectors.length - 1, st); r.sector = sec; }
    }
  }
  _split(r, i, st) {
    const best = this.bestSectors; if (!best || best[i % 3] == null) return;
    const d = st - best[i % 3]; this.splitT = 2.2; this.split = d;
  }
  _finish(r) {
    if (r.finished) return; r.finished = true; r.time = this.raceT; r.finishOrder = ++this._finN;
    const place = r.finishOrder;
    this.emit('finish', r, { place, time: r.time });
    if (r.isPlayer) this._playerFinished();
    else { burst(this.ctx, 'confetti', r.handle.pos.clone().setY(r.handle.pos.y + 1.5), { count: 26 }); sfx(this.ctx, 'cheer', { pos: r.handle.pos, volume: 0.5 }); }
  }
  _estimate(r) {
    if (r.finished) return r.time; const T = this.track; if (!T) return this.raceT + 99;
    const total = T.closed ? this.opts.laps * T.L : T.L, prog = Math.max(1, r.best - (r.startDist || 0));
    const pace = prog / Math.max(1, this.raceT); return this.raceT + Math.max(0.5, total - r.best) / Math.max(5, pace);
  }
  _playerFinished() {
    const ctx = this.ctx, pr = this.playerRec; this.state = 'done'; this.doneT = 0;
    const rows = this.racers.map((r) => ({ rec: r, name: r.name, color: r.color, isPlayer: r.isPlayer, time: this._estimate(r), est: !r.finished, bestLap: r.bestLap, pers: r.pers?.arche || '' })).sort((a, b) => a.time - b.time);
    const place = rows.findIndex((x) => x.isPlayer) + 1;
    const won = this.mode === 'timetrial' ? true : place <= this.opts.winPlace;
    this.results = { kind: this.mode === 'timetrial' ? 'timetrial' : 'race', rows, place, won, time: pr.time, best: pr.bestLap, hits: pr.hits, coins: pr.coins };
    this.mission?.finish(this.results);
    // Grand Prix points
    if (this.mode === 'gp' || this.opts.cup) {
      rows.forEach((x, i) => { x.points = pointsFor(i + 1, rows.length); });
      const sess = recordGpRound(this, rows);
      rows.forEach((x) => { const row = sess?.rows.find((y) => y.name === x.name); x.total = row ? row.points : x.points; x.rec.points = x.total; }); this.results.gp = sess; this.results.standings = gpStandings(sess);
      const last = sess && sess.round >= sess.rounds;
      this.results.gpLast = last;
      if (last) { const st = this.results.standings; const me = st.findIndex((x) => x.isPlayer) + 1; this.results.cupPlace = me; this.results.trophy = TROPHY(me); this.results.won = me <= 3; try { ctx.save?.setFlag?.(`kart.cup.${sess.cup}.${this.results.trophy || 'done'}`, true); } catch (e) {} }
      else this.results.won = true;
    }
    // time trial: ghost + record
    if (this.mode === 'timetrial' && this.ghostRec) {
      const beaten=this.staff?.filter(g=>pr.time<g.g.time).length||0;
      const medalKey='kart.trial.'+ctx.level?.id+'.'+this.opts.cls;
      if(beaten>(ctx.save?.getVar?.(medalKey)||0)) {ctx.save?.setVar?.(medalKey,beaten);ctx.save?.commit?.();}
      const key = ghostKey(ctx, this); const old = loadGhost(key, null, ctx.save);
      const rec = this.ghostRec.finish(pr.time, pr.lapTimes, pr.sectors);
      this.results.record = !old || pr.time < old.time; this.results.prevBest = old?.time ?? null; this.results.ghostCode = rec ? rec.code : '';
      if (this.results.record && rec) saveGhost(key, rec, ctx.save);
      const best = old && !this.results.record ? old : rec; this.bestSectors = best?.sectors?.slice(0, 3) || null;
    }
    sfx(ctx, 'cheer'); burst(ctx, 'confetti', pr.handle?.pos?.clone?.().setY(pr.handle.pos.y + 2) || ctx.player?.pos, { count: 90 });
    this.flashPlayer(this.mode === 'timetrial' ? (this.results.record ? 'NEW RECORD!' : 'FINISH!') : place === 1 ? '1ST PLACE!' : `${ordinal(place).toUpperCase()} PLACE`, place <= this.opts.winPlace ? 'win' : 'lose', 2.4);
    if (won && this.opts.winChannel) { try { ctx.signals?.set?.(this.opts.winChannel, true); } catch (e) {} }
    try { ctx.save?.addStat?.('kartRaces', 1); if (place === 1) ctx.save?.addStat?.('kartWins', 1); } catch (e) {}
    // the level objective is reported when the player leaves the results card (continue()), so the kart results show first
  }
  _reportObjective() {
    const O = this.ctx.objectives; const rob = O?.list?.find?.((o) => o.type === 'race' || o.type === 'kartRace');
    if (rob && this.results?.won) { try { O.report(rob.type, { n: 999 }); } catch (e) {} }
  }
  continue() {
    if (this._continued) return; this._continued = true;
    if (this.ctx.level?.ext?.kart?.practice && this.ctx.gameInfo?.runner) {
      this.ctx.gameInfo.runner.leaveLevel();
      return;
    }
    if (this.results?.gp && !this.results.gpLast) { this.nextRound(); return; }
    this._reportObjective();
    try { if (this.results?.won) this.ctx.game?.win?.({ force: true }); } catch (e) { console.error(e); }
  }
  // GP: next round on the next controller of the same cup in this level, else travel to the controller's `next` level
  nextRound() {
    const cur = this.ctrl, round = num(cur?.part.props?.round, 1), cup = this.opts.cup;
    const nxt = this.ctrls.filter((c) => c !== cur && String(c.part.props?.cup || '') === cup && num(c.part.props?.round, 1) > round).sort((a, b) => num(a.part.props?.round, 1) - num(b.part.props?.round, 1))[0];
    this.hud?.closeResults();
    if (nxt) {
      // move everyone to the next track's grid, keep points
      const keepPts = new Map(this.racers.map((r) => [r.name, r.points]));
      for (const r of this.racers) { this.items.clearFor(r); }
      this._use(nxt); this._continued = false; this._introDone = false; this.build();
      for (const r of this.racers) if (keepPts.has(r.name)) r.points = keepPts.get(r.name);
      const pm = this.ctx.player?.mounted; if (pm) handleFor(pm).respawn(this.playerRec.gridPos, this.playerRec.gridYaw);
      else if (this.ctx.player) { try { this.ctx.player.teleport?.(this.playerRec.gridPos) ?? this.ctx.player.pos.copy(this.playerRec.gridPos); } catch (e) {} }
      this.start(); return true;
    }
    // GameRunner must clear this race before the next link can unlock.
    const info = this.ctx.gameInfo;
    if (info?.game?.levels?.[this.opts.next] && info.runner && this.results?.won) {
      this._reportObjective();
      this.ctx.game.win({ force: true });
      return true;
    }
    if (this.opts.next) {
      import('../../../systems/hub.js').then((m) => m.travelVia(this.ctx, this.opts.next, { title: 'Next race' })).catch((e) => console.error(e));
      return true;
    }
    this._reportObjective();
    if (this.results?.won) this.ctx.game?.win?.({force:true});
    return false;
  }
  endRace() { if (this.state === 'racing') { for (const r of this.racers) if (r.isPlayer && !r.finished) this._finish(r); } }
  // ------------------------------------------------------------------ inputs / AI
  _startTimings(dt) {
    const inp = this.ctx.input, pr = this.playerRec; const thr = inp?.kart ? inp.kart.start : (inp?.move?.z ?? 0) > 0.3; // a kart that goes by itself has a press of its own for the start
    const cd = this.cd; // 3 -> 0 ("2" shows while 2 >= cd > 1)
    const window=Math.min(2,Math.max(1,pr.ent?.startWindow||1));
    if (thr && pr.startTiming == null) pr.startTiming = cd > 2 ? 'stall' : cd >= 2-.3*window ? 'perfect' : cd >= 2-window ? 'good' : 'none';
    if (!thr && pr.startTiming && pr.startTiming !== 'stall') pr.startTiming = null; // let go: try again
    if (this.playerRec.startTiming === 'stall' && !this._stallFx) { this._stallFx = true; burst(this.ctx, 'smoke', pr.handle?.pos || this.ctx.player?.pos, { count: 10 }); sfx(this.ctx, 'fizzle'); }
    for (const r of this.racers) {
      if (r.isPlayer || r.startTiming != null || !r.ai) continue;
      const st = r.ai.steady, p = r.pers;
      if (p?.perfectStart) r.startTiming = 'perfect';
      else { const roll = this.rng(); r.startTiming = roll < 0.12 + st * 0.05 ? 'perfect' : roll < 0.55 + st * 0.03 ? 'good' : roll > 0.96 ? 'stall' : 'none'; }
    }
  }
  _playerInput(r, dt) {
    const inp = this.ctx.input; if (!inp) return;
    if (this.state === 'countdown' || this.state === 'intro' || this.state === 'grid' && this.ctrl) return;
    const back = (inp.move?.z ?? 0) < -0.4;
    if (inp.attack?.pressed) { r._holdT = 0; r._pressed = true; if (r.roulette || !r.item || !ITEM_BY_ID[r.item.id]?.hold || r.orbit > 0) { this.items.press(r, { back }); r._pressed = false; } }
    if (r._pressed && inp.attack?.held) { r._holdT += dt; if (r._holdT > 0.28 && r.item && ITEM_BY_ID[r.item.id]?.hold) { this.items.holdStart(r); r._pressed = false; } }
    if (inp.attack?.released) { if (r._pressed && r.item) this.items.press(r, { back }); r._pressed = false; if (r.trail) this.items.holdEnd(r, { back, forward: !back }); }
    // golden fizz: every press kicks again
    // horn: tap honks, hold requests a tow
    if (inp.whistle?.pressed) { this.honk(r); r._towReq = 0; }
    if (inp.whistle?.held) { r._towReq = (r._towReq || 0) + dt; if (r._towReq > 1.0 && this.state === 'racing' && this.track) { r._towReq = -99; this._tow(r); } }
    if (r.stallT > 0) { r.stallT -= dt; r.handle.setSpeed(0); }
  }
  _driveAI(r, dt) {
    const ai = r.ai, h = r.handle;
    if (this.state !== 'racing' && this.state !== 'done') { h.setAI({ steer: 0, throttle: 0, brake: 1, drift: false, hop: false }); return; }
    if (r.out && this.mode === 'elimination') { h.setAI({ steer: 0, throttle: 0, brake: 1, drift: false, hop: false }); return; }
    const ctl = this.isBattle ? this._battleAI(r, dt) : ai.think(dt, this);
    if (r.stallT > 0) { r.stallT -= dt; ctl.throttle = 0; }
    if (r.finished) { ctl.throttle = Math.min(ctl.throttle, 0.55); }
    h.setAI(ctl);
    if (r.ent) r.ent.topNow = this.topFor(r);
    // items
    const want = ai.wantsItem(dt, this);
    if (want) {
      if (want.hold) this.items.holdStart(r);
      else if (want.release) this.items.holdEnd(r, { back: !!want.back, forward: !want.back });
      else if (want.press) this.items.press(r, { back: !!want.back });
      if (!r.item && !r.trail && !r.roulette) ai.resetItemWait();
    }
  }
  // ------------------------------------------------------------------ speed model
  topFor(r) {
    let t = this.baseTop * (1 + Math.min(10, r.coins || 0) * 0.01);
    if (r.fx.jumbo > 0) t *= 1.1;
    if (r.gumT > 0) t *= 0.5;
    if (r.ai) t *= r.ai.paceMul(this) * this.rubberFor(r);
    if (r.fx.tow > 0) t *= 1.6;
    return t;
  }
  rubberFor(r) {
    if (this.mode === 'timetrial' || !this.opts.rubber || this.isBattle) return 1;
    const pr = this.playerRec; if (pr.finished || r.finished || !pr.ent || pr.out) return 1; // player not racing (on foot / spectating): no band
    const gap = (pr.prog || 0) - (r.prog || 0); // + = this rival is behind the player
    const k = this.opts.rubber;
    // fairness: no catch-up boost in the last 15% of the final lap; leaders ease off gently, never more than 6%
    const T = this.track; const late = T && T.closed && r.lap >= this.opts.laps && T.wrap(r.s) > T.L * 0.85;
    return 1 + (gap > 0 ? (late ? 0 : 0.16) * clamp(gap / 60, 0, 1) : -0.12 * clamp(-gap / 60, 0, 1)) * k;
  }
  _fxTick(r, dt) {
    const f = r.fx; for (const k in f) if (f[k] > 0) { f[k] -= dt; if (f[k] <= 0) { f[k] = 0; if (k === 'star' || k === 'jumbo') this.emit('fxEnd', r, { fx: k }); } }
    if (r.gumT > 0) r.gumT -= dt; if (r.iceT > 0) r.iceT -= dt; if (r.pogoT > 0) r.pogoT -= dt;
    const h = r.handle; if (!h) return;
    // top speed multiplier for rides that are not SimKarts (class, coins, Jumbo, gum)
    if (!r.ai) { let m = this.cls.speed * (1 + Math.min(10, r.coins || 0) * 0.01); if (f.jumbo > 0) m *= 1.1; if (r.gumT > 0) m *= 0.5; h.setTopMul(m); }
    h.scaleVis(f.jumbo > 0 ? 1.8 : 1);
    if (f.star > 0 && h.ent?.object3D && Math.floor((this.ctx.time || 0) * 12) % 2 === 0 && this.rng() < dt * 30) burst(this.ctx, 'sparkle', h.pos.clone().setY(h.pos.y + 0.8), { count: 1, color: [0xffd23f, 0xff7ab8, 0x4dd0ff][Math.floor(this.rng() * 3)] });
    // Tow Kite autopilot: glide along the racing line
    if (f.tow > 0 && this.track && r.s != null) {
      const T = this.track; const sp = this.baseTop * 1.6; r.towS = (r.towS ?? r.s) + sp * dt;
      const u = T.lineU(r.towS); const p = T.world(r.towS, u, _c); p.y += 0.3; h.place(p, T.heading(r.towS)); h.setSpeed(sp * 0.7);
      if (r.place <= 4 && this.racers.length > 4) f.tow = 0;
    } else r.towS = null;
  }
  _slip(r, dt) {
    const h = r.handle; if (!h || h.speed < 10) { r.slipT = 0; if (h?.ent?.kb) h.ent.kb.slipAt = 0; return; }
    const fy = h.yaw, fx = Math.sin(fy), fz = Math.cos(fy); let ok = false;
    for (const o of this.racers) {
      if (o === r || !o.handle || o.out) continue; const dx = o.handle.pos.x - h.pos.x, dz = o.handle.pos.z - h.pos.z; const d = Math.hypot(dx, dz);
      if (d < 2 || d > 14) continue; const cos = (dx * fx + dz * fz) / d; if (cos > Math.cos(12 * Math.PI / 180)) { ok = true; break; }
    }
    if (h.ent?.kb) h.ent.kb.slipAt = ok ? Math.min(1, r.slipT / 1.2) : 0; // drawn in drive/fx.js
    if (ok) { r.slipT += dt; if (r.slipT >= 1.2) { r.slipT = 0; h.boost(BOOST.slip.k, BOOST.slip.t, 'slip'); if (r.isPlayer) { sfx(this.ctx, 'whoosh', { pitch: 1.2 }); } } }
    else r.slipT = Math.max(0, r.slipT - dt * 3);
  }
  _recover(r, dt) {
    const T = this.track, h = r.handle; if (!T || !h || r.finished || r.fx.tow > 0) return;
    if (r.isPlayer && !r.ent) return; // on foot: no tow
    if (h.ent?.kb?.mode === 'crane') { r.stuckT = 0; r.belowT = 0; r.underT = 0; r.noProgT = 0; return; } // the toy crane is already carrying it back
    const surfY = T.world(r.s, Math.min(Math.abs(r.u), T.halfWidth(r.s)) * Math.sign(r.u || 1), _b).y;
    const fell = h.pos.y < surfY - 9 || h.pos.y < (this.ctx.world?.killY ?? -30) + 4 || !!this.ctx.worldRef?.deathZones?.wallPast(h.pos, h.ent?.kb?.airborne ? -3 : -0.4);
    const far = r.d > T.halfWidth(r.s) + 34;
    if (!r.isPlayer) {
      if (Math.abs(h.speed) < 1.2 && !r.hitKindNow) r.stuckT += dt; else r.stuckT = Math.max(0, r.stuckT - dt * 2);
      // no real progress (pinned against a wall while the wheels spin) or dropped off a raised road beside it
      if (r.best > (r._pb ?? -1e9) + 0.8 || h.hitting) { r._pb = r.best; r.noProgT = 0; } else r.noProgT = (r.noProgT || 0) + dt;
      const below = h.pos.y < surfY - 1.2 && r.d > T.halfWidth(r.s) + 0.4;
      r.belowT = below ? (r.belowT || 0) + dt : 0;
      if (r.noProgT > 3.5 || r.belowT > 2) r.stuckT = 9;
    }
    if (r.wrongT > 6 && !r.isPlayer) r.stuckT = 9;
    // driving UNDER the road (HOOKS3 w4_champ): a deck raised over open ground lets a kart that dropped off run on beneath it, out of
    // sight and off the line, with no tow until it reaches a raised piece. Well below its own stretch of road, inside the road's
    // footprint, for 2 s = tow (player too). surfY is the kart's own stretch (r.s), so crossovers and loops do not count.
    const under = h.pos.y < surfY - 2.5 && r.d <= T.halfWidth(r.s) + 0.4;
    r.underT = under ? (r.underT || 0) + dt : 0;
    if (fell || far || r.stuckT > 3 || r.underT > 2) this._tow(r);
  }
  _tow(r) {
    const T = this.track, h = r.handle; if (!T || !h) return;
    // a kit kart (W3-02 physics) is fetched by its toy crane: it lifts the kart clear of the track and lowers it onto the road
    if (h.kind === 'kit' && typeof h.ent?.crane === 'function' && h.ent.kb && h.ent.kb.mode !== 'crane' && h.ent.crane(r.isPlayer ? 'tow' : 'fall')) {
      r.stuckT = 0; r.wrongT = 0; r.noProgT = 0; r.belowT = 0; r.underT = 0; return;
    }
    // back to the last flat stretch (a kart set down on a loop or corkscrew at no speed cannot climb it)
    let s = T.wrap(r.s - 4); if (T.ny) for (let k = 0; k < 60 && (T.ny[T.idx(s)] < 0.92 || T.ny[T.idx(s + 8)] < 0.92); k++) s = T.wrap(s - 2);
    // A missed jump needs a fresh run-up. The race line across a gap has no deck.
    for (const j of T.jumps || []) {
      if (T.delta(j.lip, s) >= -18 && T.delta(s, j.land) >= -2) s = T.wrap(j.lip - 24);
    }
    // ... and never at the foot of (or on) a climb a standing kart cannot take: back off until the next 28 m rise less than 1.6 m,
    // so a towed kart gets a run-up (towing onto a ramp's foot rolled it back down into another tow, again and again)
    const rise = (s0) => { const y0 = T.world(s0, 0, _tw).y; let m = 0; for (let k = 4; k <= 28; k += 4) m = Math.max(m, T.world(T.wrap(s0 + k), 0, _tw).y - y0); return m; };
    for (let k = 0; k < 40 && rise(s) > 1.6; k++) s = T.wrap(s - 2);
    const u = T.lineU(s) * 0.5; const p = T.world(s, u, new THREE.Vector3()); p.y += 0.8;
    burst(this.ctx, 'poof', h.pos, { count: 10 }); h.respawn(p, T.heading(s)); burst(this.ctx, 'sparkle', p, { count: 12, color: 0x9ff3ff });
    r.stuckT = 0; r.wrongT = 0; r.noProgT = 0; r.belowT = 0; r.underT = 0; r.s = s; r.recoveries = (r.recoveries || 0) + 1; this.addCoins(r, -2);
    if (r.isPlayer) { this.flashPlayer('Tow balloon!', 'info', 1); sfx(this.ctx, 'balloon'); }
  }
  honk(r) { sfx(this.ctx, 'horn', { pos: r.handle?.pos, pitch: r.isPlayer ? 1 : 0.8 + this.rng() * 0.6, volume: r.isPlayer ? 0.8 : 0.4 }); }
  // ------------------------------------------------------------------ kart contacts (bumps, Starburst / Jumbo)
  _contacts(dt) {
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j], ha = a.handle, hb = b.handle; if (!ha || !hb || a.out || b.out) continue;
      if ((a.isPlayer && !a.ent) || (b.isPlayer && !b.ent)) continue;
      const ra = a.fx.jumbo > 0 ? 1.7 : 0.85, rb = b.fx.jumbo > 0 ? 1.7 : 0.85;
      const dx = hb.pos.x - ha.pos.x, dz = hb.pos.z - ha.pos.z, dy = hb.pos.y - ha.pos.y; const d = Math.hypot(dx, dz); const min = ra + rb;
      if (d >= min || Math.abs(dy) > 1.6 || d < 1e-4) continue;
      if(this.state==='racing')this.crown?.touch(a,b);
      // power-ups win contacts
      const pa = a.fx.star > 0 ? 2 : a.fx.jumbo > 0 ? 1 : 0, pb = b.fx.star > 0 ? 2 : b.fx.jumbo > 0 ? 1 : 0;
      if (pa > pb) { this.hitRacer(b, a.fx.star > 0 ? 'tumble' : 'squash', a, { item: a.fx.star > 0 ? 'starburst' : 'jumbo_juice' }); continue; }
      if (pb > pa) { this.hitRacer(a, b.fx.star > 0 ? 'tumble' : 'squash', b, { item: b.fx.star > 0 ? 'starburst' : 'jumbo_juice' }); continue; }
      if (a.fx.tow > 0) { this.hitRacer(b, 'bump', a, {}); continue; } if (b.fx.tow > 0) { this.hitRacer(a, 'bump', b, {}); continue; }
      // shove apart by weight
      const wa = a.pers?.weight ?? a.ent?.sim?.weight ?? a.ent?.stats?.weight ?? 5, wb = b.pers?.weight ?? b.ent?.sim?.weight ?? b.ent?.stats?.weight ?? 5; const tot = wa + wb;
      const push = (min - d) + 0.02, nx = dx / d, nz = dz / d;
      // Balloon battle only. Score clean nose-to-side or rear rams, never
      // a scrape, a symmetric head-on collision or a sustained pin.
      if (this.mode === 'balloon' && this.state === 'racing' && !pa && !pb &&
          this.raceT > Math.max(a.ramUntil || 0, b.ramUntil || 0)) {
        const fa = nx*Math.sin(ha.yaw) + nz*Math.cos(ha.yaw);
        const fb = -nx*Math.sin(hb.yaw) - nz*Math.cos(hb.yaw);
        if (fa*ha.speed + fb*hb.speed >= 7) {
          const fromA = fa > .77 && ha.speed >= 8 && fb < .45;
          const fromB = fb > .77 && hb.speed >= 8 && fa < .45;
          if (fromA || fromB) {
            a.ramUntil = b.ramUntil = this.raceT + 1.5;
            this.hitRacer(fromA ? b : a, 'wobble', fromA ? a : b, {});
          }
        }
      }
      const ka = wb / tot, kb = wa / tot;
      _a.copy(ha.pos); _a.x -= nx * push * ka; _a.z -= nz * push * ka; ha.place(_a, undefined);
      _b.copy(hb.pos); _b.x += nx * push * kb; _b.z += nz * push * kb; hb.place(_b, undefined);
      if (!a._bumpCd || this.raceT > a._bumpCd) { a._bumpCd = this.raceT + 0.4; sfx(this.ctx, 'bump', { pos: ha.pos, volume: 0.5 }); burst(this.ctx, 'star', _a.lerp(_b, 0.5).setY(ha.pos.y + 0.6), { count: 3 }); if (wa < wb - 1) ha.setSpeed(ha.speed * 0.9); if (wb < wa - 1) hb.setSpeed(hb.speed * 0.9); }
    }
  }
  // ------------------------------------------------------------------ hits, coins, items
  hitRacer(r, kind, src = null, o = {}) {
    const h = r.handle; if (!h || r.out && this.mode === 'balloon' && kind !== 'bump') return false;
    if (r.fx.star > 0 || r.fx.jumbo > 0) return false;
    if (kind !== 'bump' && !o.unblockable) {
      if (r.fx.shield > 0) { r.fx.shield = 0; h.jump(4); burst(this.ctx, 'ring', h.pos.clone().setY(h.pos.y + 1), { color: 0x7fe8ff, size: 3 }); sfx(this.ctx, 'pop', { pos: h.pos }); return false; }
      if (r.orbit > 0) { r.orbit--; const n = r.orbitMesh?.getObjectByName('n' + r.orbit); if (n) n.visible = false; if (r.orbit <= 0) { this.items._drop(r.orbitMesh); r.orbitMesh = null; } burst(this.ctx, 'debris', h.pos, { count: 6, color: 0xb0703a }); sfx(this.ctx, 'crunch', { pos: h.pos }); return false; }
      if (r.trail) { this.items._drop(r.trailMesh); r.trailMesh = null; r.trail = null; burst(this.ctx, 'poof', h.pos, { count: 8 }); sfx(this.ctx, 'crunch', { pos: h.pos }); return false; }
    }
    if (!h.hit(kind)) return false;
    const H = HIT[kind] || {};
    if (kind !== 'bump') {
      r.hits++; r.hitAt = this.raceT; if (src && src !== r) src.hitsDealt = (src.hitsDealt || 0) + 1;
      if (H.coins) { const n = Math.min(r.coins || 0, H.coins); this.addCoins(r, -n); this.items.spillCoins(r, n); }
      if (H.dropItem) this.items.clearFor(r);
      if (r.ai) r.ai.resetItemWait();
      sfx(this.ctx, kind === 'squash' ? 'squash' : kind === 'wobble' ? 'gong' : 'hurt', { pos: h.pos, pitch: r.isPlayer ? 1 : 1.2 });
      burst(this.ctx, 'star', h.pos.clone().setY(h.pos.y + 0.9), { count: 6 });
      if (r.isPlayer) { try { this.ctx.camera?.shake?.(0.18, 220); } catch (e) {} }
      if (this.mode === 'balloon' && !r.out) this._pop(r, src);
      if (this.mode === 'coins') { const n = Math.floor((r.coins || 0) / 2); this.addCoins(r, -n); this.items.spillCoins(r, n); }
      this.emit('hit', r, { kind, by: o.item || (src ? 'kart' : ''), from: src?.name || '' });
    }
    return true;
  }
  addCoins(r, n) {
    if (!r || !n) return; const max = this.mode === 'coins' ? 999 : 10;
    const before = r.coins || 0; r.coins = clamp(before + n, 0, max);
    if (r.ent?.kb) r.ent.coins=r.coins;
    if (r.coins !== before && n > 0) { this.emit('coins', r, { coins: r.coins }); if (r.isPlayer) { try { this.ctx.game?.addCoins?.(0); } catch (e) {} } }
  }
  giveItem(r, id) { if (r === 'player') r = this.playerRec; if (!r || !ITEM_BY_ID[id]) return false; if (r.item || r.trail || r.orbit > 0) this.items.clearFor(r); return this.items.give(r, id); }
  racerAhead(r) { const i = this.order.indexOf(r); for (let k = i - 1; k >= 0; k--) { const o = this.order[k]; if (!o.finished && !o.out && o.handle) return o; } return null; }
  racerBehind(r) { const i = this.order.indexOf(r); for (let k = i + 1; k < this.order.length; k++) { const o = this.order[k]; if (!o.finished && !o.out && o.handle) return o; } return null; }
  finalStretch(r) { const T = this.track; return !!T && r.lap >= this.opts.laps && T.wrap(r.s) > T.L * 0.8; }
  breakWalls(r) { try { for (const e of this.ctx.entities || []) if (e.breakableByBoost && e.pos?.distanceTo?.(r.handle.pos) < 6) e.onHit?.({ kind: 'explosion', from: r.handle.pos.clone() }, this.ctx); } catch (e) {} }
  // ------------------------------------------------------------------ standings
  _standings(dt) {
    if ((this._ordT = (this._ordT || 0) - dt) > 0) return; this._ordT = 0.12;
    const all = this.racers.filter((r) => r.handle || r.isPlayer);
    if (this.isBattle) {
      for (const r of all) r.prog = this.crown ? r.hold : this.mode === 'balloon' ? (r.out ? -100 + (r.outAt || 0) * 0.001 : r.balloons * 100 + r.pops) : (r.coins || 0) * 10 + r.pops;
    } else for (const r of all) r.prog = r.finished ? 1e9 - r.finishOrder : r.best ?? 0;
    all.sort((a, b) => b.prog - a.prog);
    all.forEach((r, i) => { const old = r.place; r.place = i + 1; if (old !== r.place && (this.state === 'racing') && r.isPlayer) this.emit('place', r, { place: r.place, was: old }); });
    this.order = all;
  }
  // ------------------------------------------------------------------ battles
  _battleTick(dt) {
    if (this.state !== 'racing') return;
    this.crown?.tick(dt);
    this.battleT = (this.battleT ?? this.opts.time) - dt;
    const alive = this.racers.filter((r) => !r.out && (r.handle || r.isPlayer));
    // ghosts of popped-out racers get a Soap Bar every 8 s
    for (const r of this.racers) if (r.out && this.mode === 'balloon') { r._ghostItemT = (r._ghostItemT ?? 8) - dt; if (r._ghostItemT <= 0 && !r.item) { r._ghostItemT = 8; this.items.give(r, 'soap_bar'); } }
    if ((this.mode === 'balloon' && alive.length <= 1) || this.battleT <= 0) this._battleOver();
  }
  _pop(r, src) {
    r.balloons = Math.max(0, r.balloons - 1); if (src && src !== r) { src.pops = (src.pops || 0) + 1; if (src.balloons < this.opts.balloons && this.rng() < 0.0) src.balloons++; }
    const bm = this.balloonMeshes.get(r); const b = bm?.children?.[r.balloons]; if (b) { burst(this.ctx, 'confetti', b.getWorldPosition(new THREE.Vector3()), { count: 14 }); b.visible = false; }
    sfx(this.ctx, 'pop', { pos: r.handle?.pos });
    this.emit('balloon', r, { left: r.balloons, by: src?.name || '' });
    if (r.balloons <= 0) { r.out = true; r.outAt = this.raceT; if (r.isPlayer) this.flashPlayer('Out of balloons! Haunt them with traps', 'lose', 2); this._ghostify(r, true); }
  }
  _ghostify(r, on) { const o = r.handle?.ent?.object3D; if (!o) return; o.traverse((m) => { if (m.isMesh && m.material) { if (on) { if (!m.userData._om) { m.userData._om = m.material; m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.4; } } else if (m.userData._om) { m.material.dispose?.(); m.material = m.userData._om; delete m.userData._om; } } }); }
  _battleOver() {
    if (this.state !== 'racing') return; const ctx = this.ctx;
    this._standings(0.2); this._ordT = 0;
    const rows = this.order.map((r) => ({ rec: r, name: r.name, color: r.color, isPlayer: r.isPlayer, balloons: r.balloons, pops: r.pops, coins: r.coins, out: r.out }));
    const place = rows.findIndex((x) => x.isPlayer) + 1;
    this.state = 'done'; this.doneT = 0;
    this.results = { kind: 'battle', mode: this.mode, rows, place, won: place === 1, time: this.raceT };
    for (const r of this.racers) r.finished = true;
    this.flashPlayer(place === 1 ? 'YOU WIN THE BATTLE!' : `${ordinal(place).toUpperCase()} PLACE`, place === 1 ? 'win' : 'lose', 2.4);
    sfx(ctx, 'cheer'); this.emit('battleOver', this.playerRec, { place });
    if (place === 1 && this.opts.winChannel) { try { ctx.signals?.set?.(this.opts.winChannel, true); } catch (e) {} }
  }
  _battleAI(r, dt) {
    const h = r.handle, ctl = r.ai.ctl; ctl.hop = false; ctl.drift = false; ctl.brake = 0;
    if (r.out && this.mode === 'balloon') { /* ghosts roam toward the leader to lay traps */ }
    // target: nearest opponent with balloons (or coins), else the nearest item box
    let tgt = null, td = 1e9;
    for (const o of this.racers) { if (o === r || !o.handle || (this.mode === 'balloon' && o.out)) continue; const d = o.handle.pos.distanceTo(h.pos); const w = d * (o.isPlayer ? 0.85 : 1) * (this.mode === 'coins' ? 1 / (1 + (o.coins || 0) * 0.1) : 1); if (w < td) { td = w; tgt = o.handle.pos; } }
    if (!r.item && !r.roulette && this.kit.boxes?.length) { let bd = 1e9, bp = null; for (const b of this.kit.boxes) { if (!b.ready) continue; const d = b.pos.distanceTo(h.pos); if (d < bd) { bd = d; bp = b.pos; } } if (bp && bd < td * 0.8) tgt = bp; }
    if (this.mode === 'coins' && this.items.coins.length) { let bd = 1e9, bp = null; for (const c of this.items.coins) { const d = c.pos.distanceTo(h.pos); if (d < bd) { bd = d; bp = c.pos; } } if (bp && bd < 25) tgt = bp; }
    const goal = this.crown?.target(r) || tgt || this.ctrl.pos;
    let want = Math.atan2(goal.x - h.pos.x, goal.z - h.pos.z);
    // wall feelers
    try {
      const w = this.ctx.world; if (w?.sweepSphere) {
        const probe = (off) => { const a = h.yaw + off; _a.set(Math.sin(a), 0, Math.cos(a)); const hit = w.sweepSphere(_b.copy(h.pos).setY(h.pos.y + 0.6), _a, 7, 0.5); return hit ? (hit.dist ?? hit.distance ?? 3) : 99; };
        const f = probe(0); if (f < 6) { const l = probe(0.7), rr = probe(-0.7); want = h.yaw + (l > rr ? 1.2 : -1.2); }
      }
    } catch (e) {}
    const err = wrapAngle(want - h.yaw); ctl.steer = clamp(-err / 0.5, -1, 1); ctl.throttle = Math.abs(err) > 2.2 ? 0.4 : 1;
    if (Math.abs(err) > 2.5 && h.speed < 3) { ctl.throttle = 0; ctl.brake = 1; ctl.steer = -ctl.steer; }
    return ctl;
  }
  _balloonsTick(dt) {
    if (this.mode !== 'balloon' || !this.ctx.kit) { if (this.balloonMeshes.size) { for (const r of [...this.balloonMeshes.keys()]) this._dropBalloons(r); } return; }
    const k = this.ctx.kit, t = this.ctx.time || 0;
    for (const r of this.racers) {
      const h = r.handle; if (!h || (r.isPlayer && !r.ent)) { this._dropBalloons(r); continue; }
      let g = this.balloonMeshes.get(r);
      if (!g) {
        g = k.group(); const c = parseInt(String(r.color || '#ff5a5a').replace('#', ''), 16) || 0xff5a5a;
        for (let i = 0; i < this.opts.balloons; i++) { const b = k.group(); const ball = k.sphere(0.42, c, { emissive: c, emissiveIntensity: 0.15 }); ball.scale.y = 1.15; ball.position.y = 0.9; b.add(ball); const knot = k.cone(0.08, 0.12, c, 6); knot.position.y = 0.82; b.add(knot); const str = k.cyl(0.01, 0.01, 0.9, 0xffffff, 4); b.add(str); g.add(b); }
        this.ctx.root?.add(g); this.balloonMeshes.set(r, g);
      }
      g.position.copy(h.pos).setY(h.pos.y + 1.1); g.rotation.y = h.yaw;
      g.children.forEach((b, i) => { b.visible = i < r.balloons; const a = (i - (this.opts.balloons - 1) / 2) * 0.5; b.position.set(Math.sin(a) * 0.5, 0, -0.7 + Math.cos(a) * 0.1); b.rotation.z = a * 0.6 + Math.sin(t * 2 + i) * 0.08; b.rotation.x = -0.25; });
    }
  }
  _dropBalloons(r) { const g = this.balloonMeshes.get(r); if (!g) return; g.parent?.remove(g); this.balloonMeshes.delete(r); g.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose(); }); }
  _elimTick(dt) {
    if (this.state !== 'racing' || this.raceT < 8) return;
    this.elimT = (this.elimT ?? 25) - dt;
    if (this.elimT <= 0) {
      this.elimT = 25; const live = this.order.filter((r) => !r.out && !r.finished);
      if (live.length > 1) { const last = live[live.length - 1]; last.out = true; last.finished = true; last.time = this.raceT; this.emit('eliminated', last, {}); this.flashPlayer(`${last.isPlayer ? 'You were' : last.name + ' was'} towed away!`, last.isPlayer ? 'lose' : 'info', 2); if (last.handle && !last.isPlayer) { burst(this.ctx, 'poof', last.handle.pos, { count: 14 }); last.ent?.setActive?.(false, { fx: true }); last.handle = null; } if (last.isPlayer) this._playerFinished(); }
      if (live.length - 1 <= 1) { const w = live[0]; if (w && !w.finished) this._finish(w); }
    }
  }
  // ------------------------------------------------------------------ events / flashes
  flashPlayer(text, kind = 'info', t = 1.4) { const f = { text, kind, t, t0: t }; if (!this.flash || kind === 'count' || kind === 'go') this.flash = f; else { this.flashes.push(f); if (this.flashes.length > 3) this.flashes.shift(); } }
  flashAll(text, kind) { this.flashPlayer(text, kind, 1.6); }
  emit(type, rec, data = {}) {
    const ctx = this.ctx; const who = rec ? (rec.isPlayer ? 'player' : 'rival') : 'race';
    const payload = { ...data, who, name: rec?.name, place: data.place ?? rec?.place, lap: data.lap ?? rec?.lap, entity: rec?.ent || null, racer: rec };
    try { ctx.events?.emit?.('kartRace', { type, ...payload }); } catch (e) {}
    const trig = { start: 'kartRaceStart', countdown: 'kartCountdown', lap: 'kartLap', finalLap: 'kartFinalLap', finish: 'kartFinish', place: 'kartPlace', itemUsed: 'kartItemUsed', hit: 'kartHit', coins: 'kartCoins', balloon: 'kartBalloon', battleOver: 'kartBattleOver', eliminated: 'kartEliminated' }[type];
    if (!trig || !ctx.rules?.fire) return;
    // group tokens so a card's GROUP slot can say "player", "lap 2", "final lap", "place 1", "top 3", an item id (HOOKS3 W3-03)
    const g = [who]; if (rec?.name) g.push(rec.name); if (rec === this.order[0]) g.push('leader');
    if (payload.lap != null) g.push('lap ' + payload.lap); if (type === 'finalLap' || (rec && rec.lap === this.opts.laps)) g.push('final lap');
    if (payload.place != null) { g.push('place ' + payload.place); for (let n = payload.place; n <= 12; n++) g.push('top ' + n); }
    if (data.item) g.push(String(data.item), ITEM_BY_ID[data.item]?.label || ''); if (data.kind) g.push(String(data.kind));
    if (data.n != null) g.push(String(data.n)); if (data.coins != null) g.push('coins ' + data.coins);
    try { ctx.rules.vars?.set?.('kartPlace', this.playerRec.place || 0); ctx.rules.vars?.set?.('kartLap', this.playerRec.lap || 0); ctx.rules.vars?.set?.('kartCoins', this.playerRec.coins || 0); } catch (e) {}
    try { ctx.rules.fire(trig, { ...payload, groups: g.filter(Boolean), group: undefined, entity: rec?.ent || null }); } catch (e) { console.error('[kart race] rules', e); }
  }
  // ------------------------------------------------------------------ rule actions handled by the service
  ruleAction(verb, a = {}) {
    const v = a.value; const pr = this.playerRec;
    switch (verb) {
      case 'kartGiveItem': { const tgt = a.target === 'all' ? this.racers : a.target === 'leader' ? [this.order[0]] : a.target === 'last' ? [this.order[this.order.length - 1]] : [pr]; for (const r of tgt) if (r) { if (v && ITEM_BY_ID[v]) this.giveItem(r, v); else this.items.startRoulette(r); } return true; }
      case 'kartBoost': { const r = a.target === 'leader' ? this.order[0] : pr; r?.handle?.boost(BOOST.pad.k, num(v, 1.2), 'rule'); return true; }
      case 'kartSlow': { const r = a.target === 'leader' ? this.order[0] : pr; if (r) this.hitRacer(r, 'wobble', null, { unblockable: true }); return true; }
      case 'kartCoins': this.addCoins(pr, num(v, 1)); return true;
      case 'kartSetLaps': this.opts.laps = clamp(Math.round(num(v, 3)), 1, 9); return true;
      case 'kartEndRace': this.endRace(); return true;
      case 'kartRestart': this.restart(); return true;
      case 'kartTow': this._tow(pr); return true;
      case 'kartSetDifficulty': for (const r of this.racers) if (r.ai) { r.ai = new AIDriver(r, r.pers, clamp(num(v, 5), 1, 10), this.rng); } return true;
    }
    return false;
  }
  dispose() {
    this.items.dispose(); for (const r of [...this.balloonMeshes.keys()]) this._dropBalloons(r);
    this.offCrane?.(); this.mission?.dispose(); this.crown?.dispose(); this.staff?.forEach(g=>g.dispose());
    this.ghost?.dispose(); this.hud?.dispose(); this.hud = null;
    if (this.ctx.racing?._kart) this.ctx.racing = null;
  }
}
const _pj = {}; const _tw = new THREE.Vector3();
export { GP_POINTS };
