// W3-11 Grand Circuit (W3-games stream). Lap racing with AI rivals along numbered race_ring checkpoints.
// ctx.racing = new RaceState(gate, ctx) (built by the 'circuit_start_gate' part; a restart builds a fresh one).
//   Path: closed centripetal Catmull-Rom through [lap line, race_ring 1..N] (lap line = 'circuit_finish' part if present,
//   else the start gate). Gates are crossed in order (wide planes: |lateral| < halfWidth), N rings then the lap line = 1 lap.
//   States: 'grid' (waiting; starts when the player sits in a vehicle near the gate, after 6 s on foot, or on the gate's
//   channel) -> 'countdown' (3-2-1, everyone held) -> 'racing' -> 'done' (player finished: results board).
//   Positions = laps + checkpoints + metres along the path. Rivals rubber-band against the player.
//   Objectives: while a circuit exists it drives ctx.objectives.race (k / active / t / finished) so the race rings glow
//   in order, and claims ringPassed/finishPassed (lap logic lives here). A 'race' objective completes when the player
//   finishes at or above the gate's winPlace; without objectives a good finish wins the level from the results board.
// class RivalRacer (Actor): drives a kart or any defineMount def (vehicle prop) along the path: lookahead steering, lane
//   offsets, corner braking, rubber-banding, boost pads / item boxes, spin-out when hit, stuck/fall recovery.
// Item boxes: grantRandomItem(ctx) gives a random gear or spell for 10 s (timed grants auto-expire); when the player is
//   on a vehicle in a race, the Trick button spends the kart item (Turbo x3, Zap Bolt x3 or Star Dash).
import * as THREE from 'three';
import { glyph } from '../input/glyphs.js';
import { Actor } from '../play/Actor.js';
import { angleApproach, approach, clamp, wrapAngle } from '../core/math.js';
import { allWeapons, allSpells, getMount, getProjectile } from './api.js';
import { mountMesh } from './mounts.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const toast = (ctx, s) => { try { ctx?.game?.toast?.(s); } catch (e) {} };
export const RIVAL_NAMES = ['Zippy Zed', 'Turbo Tilly', 'Captain Cog', 'Nitro Nell', 'Bolt Bramble', 'Dash Dumpling', 'Rusty Rocket', 'Pip Piston', 'Wheelie Wren', 'Gravel Gus'];
export const RIVAL_COLORS = ['#ff5a5a', '#4d8dff', '#ffc61a', '#34c768', '#9b6bff', '#ff8a1f', '#2ec4b6', '#ff6ab8'];
export const VEHICLES = ['kart', 'champ_race_kart', 'volt_monowheel', 'travel_zoomstrut', 'travel_trotter', 'fern_raptor_mount', 'champ_bobsled', 'champ_sprintbird'];
export const ordinal = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
export const fmtRace = (t) => { if (!Number.isFinite(t)) return '--:--.--'; t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
const hexNum = (c, d) => { if (typeof c === 'number') return c; const n = parseInt(String(c || '').replace('#', ''), 16); return Number.isFinite(n) ? n : d; };

// ------------------------------------------------------------------ path (sampled closed spline)
// RacePath(points, { surface: 'ground' | 'water' }): surface 'water' = a race laid over water: RivalRacer rides at the water surface
// (ctx.water.sample) instead of falling to the seabed, and ride recovery puts boats back on the surface (W4K; gate prop Surface).
export class RacePath {
  constructor(points, o = {}) {
    this.surface = o?.surface === 'water' ? 'water' : 'ground';
    const curve = new THREE.CatmullRomCurve3(points.map((p) => p.clone()), true, 'centripetal', 0.5);
    const L = Math.max(1, curve.getLength());
    const M = Math.max(48, Math.min(1600, Math.round(L / 0.75)));
    const pts = curve.getSpacedPoints(M);
    this.M = M; this.L = L; this.step = L / M;
    this.x = new Float32Array(M); this.y = new Float32Array(M); this.z = new Float32Array(M); this.tx = new Float32Array(M); this.tz = new Float32Array(M);
    for (let i = 0; i < M; i++) { this.x[i] = pts[i].x; this.y[i] = pts[i].y; this.z[i] = pts[i].z; }
    for (let i = 0; i < M; i++) { const j = (i + 1) % M; let dx = this.x[j] - this.x[i], dz = this.z[j] - this.z[i]; const l = Math.hypot(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; }
  }
  wrap(s) { const L = this.L; return ((s % L) + L) % L; }
  idx(s) { return Math.floor(this.wrap(s) / this.step) % this.M; }
  at(s, out) { const u = this.wrap(s) / this.step, i = Math.floor(u) % this.M, j = (i + 1) % this.M, f = u - Math.floor(u); return out.set(this.x[i] + (this.x[j] - this.x[i]) * f, this.y[i] + (this.y[j] - this.y[i]) * f, this.z[i] + (this.z[j] - this.z[i]) * f); }
  tangent(s, out) { const i = this.idx(s); return out.set(this.tx[i], 0, this.tz[i]); }
  // heading change (rad) between s and s + ahead
  bend(s, ahead) { const i = this.idx(s), j = this.idx(s + ahead); return Math.abs(wrapAngle(Math.atan2(this.tx[j], this.tz[j]) - Math.atan2(this.tx[i], this.tz[i]))); }
  // nearest arc length to pos (windowed search around hint s, full search when far or no hint)
  project(pos, hint = null) {
    const M = this.M; let best = Infinity, bi = 0;
    const scan = (i0, n) => { for (let k = 0; k < n; k++) { const i = ((i0 + k) % M + M) % M; const dx = pos.x - this.x[i], dz = pos.z - this.z[i], dy = (pos.y - this.y[i]) * 0.5; const d = dx * dx + dz * dz + dy * dy; if (d < best) { best = d; bi = i; } } };
    if (hint != null) { const W = Math.min(M, 48); scan(this.idx(hint) - W, W * 2 + 1); }
    if (hint == null || best > 15 * 15) scan(0, M);
    // refine between neighbours
    const i = bi, j = (bi + 1) % M; const ex = this.x[j] - this.x[i], ez = this.z[j] - this.z[i], el = ex * ex + ez * ez || 1;
    let f = ((pos.x - this.x[i]) * ex + (pos.z - this.z[i]) * ez) / el; f = clamp(f, -0.5, 1);
    return { s: this.wrap((i + f) * this.step), d: Math.sqrt(best) };
  }
}

// ------------------------------------------------------------------ timed item grants (item boxes)
const GRANT_SECS = 10;
export function tickGrants(ctx, dt) {
  const g = ctx._timedGrants; if (!g || !g.length || ctx.paused || ctx._grantTick === ctx.time) return; ctx._grantTick = ctx.time;
  for (let i = g.length - 1; i >= 0; i--) {
    const r = g[i];
    // A real pickup, deck replacement or new owner can supersede a
    // temporary copy. Don't show its chip or announce a false expiry.
    if (!r.live()) { g.splice(i, 1); continue; }
    r.t -= dt; if (r.t > 1e-8) continue;
    g.splice(i, 1);
    try {
      if (r.release() === false || r.live()) continue;
      toast(ctx, `${r.label} wore off`); burst(ctx, 'poof', ctx.player?.pos?.clone?.(), { count: 6 });
    } catch (e) { console.error(e); }
  }
}
// The grants belong to the world. Removing one box must never cancel
// the other boxes' timers, including a final grant in an emptied room.
function grantList(ctx) {
  if (ctx._timedGrants) return ctx._timedGrants;
  const list=ctx._timedGrants=[];
  ctx.registerSystem?.({
    update(dt) {tickGrants(ctx,dt)},
    dispose() {ctx._timedGrants=null;ctx._grantTick=null;list.length=0}
  },{name:'items',phase:'post',pausable:true,builtin:true});
  return list;
}
export function activeGrants(ctx) { return ctx._timedGrants || []; }
// Vehicle input forwards Trick to Cast. The foot Cast binding may be
// entirely different, especially with a mouse or a custom layout.
export function kartItemKey(ctx) {
  return glyph('trick',{context:'vehicle',family:ctx.input?.family,bindings:ctx.input?.bindings});
}
const KART_ITEMS = [
  { id: 'turbo', label: 'Turbo', glyph: '»', color: '#ff8a1f', uses: 3 },
  { id: 'zap', label: 'Zap Bolt', glyph: 'ϟ', color: '#4dd0ff', uses: 3 },
  { id: 'star', label: 'Star Dash', glyph: '★', color: '#ffd23f', uses: 1 },
];
export function grantRandomItem(ctx, by = null) {
  const p = ctx.player; if (!p || p.dead || ctx.paused) return null;
  const mounted = p.mounted && !p.mounted.allowLoadout;
  if (mounted && ctx.racing) { // gear & spells are locked while riding: kart item instead
    const it = KART_ITEMS[(Math.random() * KART_ITEMS.length) | 0];
    ctx._kartItem = { ...it, n: it.uses };
    toast(ctx, `Item: ${it.label}${it.uses > 1 ? ' x' + it.uses : ''}! (${kartItemKey(ctx)} to use)`); sound(ctx, 'powerup');
    return ctx._kartItem;
  }
  const eq=ctx.equipment, S=ctx.spells;
  const select={select:true};
  const usable=w=>w && w.slot!=='back' && (w.kind==='ranged'||w.kind==='melee') && !w.hidden &&
    eq?.canLoan?.(w.id);
  const choices=kind=>kind==='gear' ? allWeapons().filter(usable)
    : allSpells().filter(s=>s && !s.hidden && S?.canLoan?.(s.spellId||s.id,select));
  const gearFirst=Math.random()<.5;
  let kind=gearFirst?'gear':'spell', options=choices(kind);
  if (!options.length) {kind=gearFirst?'spell':'gear';options=choices(kind)}
  if (!options.length) {
    // Nothing legal to borrow. Keep earned and pinned cards intact.
    if (S && S.mana<S.maxMana && S.deck.length) {
      S.addMana(S.maxMana);toast(ctx,'Mana restored');sound(ctx,'powerup');
      return {kind:'mana',id:'mana',label:'Mana'};
    }
    return null;
  }
  const rec=options[(Math.random()*options.length)|0];
  const id=kind==='spell'?(rec.spellId||rec.id):rec.id, label=rec.label||id;
  let release,live;
  if (kind==='spell') {
    release=S.loan(id,select);
    const card=(S.mode==='deck'?S.library:S.deck).find(c=>c.id===id&&c.loan);
    live=()=>!!card?.loan&&(S.mode==='deck'?S.library:S.deck).includes(card);
    if (release && S.mana<60) S.addMana(60-S.mana);
  } else {
    release=eq.loan(id);
    const token=eq.receipt(id);
    live=()=>eq.receipt(id)===token&&eq.isLoan(id);
  }
  if (!release) return null;
  const list=grantList(ctx);
  const old=list.find(r=>r.id===id&&r.kind===kind);
  if (old) {
    old.release();Object.assign(old,{release,live,t:GRANT_SECS});
  } else list.push({kind,id,label,release,live,t:GRANT_SECS,max:GRANT_SECS});
  toast(ctx,`${kind==='gear'?'Gear':'Spell'}: ${label} (10 s)`);sound(ctx,'powerup');
  return {kind,id,label};
}

// boost the player's ride (Mount instances) or give the on-foot player a push
export function boostPlayer(ctx, secs = 1, mul = 1.6) {
  const p = ctx.player; if (!p || p.dead) return;
  const m = p.mounted;
  if (m && m.isMount && m.rec?.gait) { m._raceBoostT = Math.max(m._raceBoostT || 0, secs); m._raceBoostMul = mul; m.speed = Math.max(m.speed || 0, m.rec.gait.run * mul); m._momT = Math.max(m._momT || 0, 0.25); }
  else if (!m) { const f = _d.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); p.vel?.addScaledVector?.(f, 6 * mul); }
  ctx._boostFx = Math.max(ctx._boostFx || 0, secs);
}
function stepPlayerBoost(ctx, dt) {
  const m = ctx.player?.mounted;
  if (m && m._raceBoostT > 0) { m._raceBoostT -= dt; m.speed = Math.max(m.speed || 0, m.rec.gait.run * (m._raceBoostMul || 1.6)); m._momT = Math.max(m._momT || 0, 0.12); if (Math.random() < dt * 30) burst(ctx, 'trail', m.pos.clone().setY(m.pos.y + 0.4), { count: 1, color: 0xffb000 }); }
  if (ctx._boostFx > 0) ctx._boostFx -= dt;
}

// ------------------------------------------------------------------ race state
const GRID_RADIUS = 18;
// the player's ride for the grid hold / fall recovery: a defineMount Mount or any vehicle entity (VehicleEntity boats, karts) with a position
const isRide = (m) => !!m && !!m.pos?.isVector3 && (m.isMount || !!m.body || m.isVehicle || m.isKart || m.isCraft);
// water surface height under a point (RacePath surface 'water'), or null
const _ws = new THREE.Vector3();
export function waterY(ctx, p) { try { const s = ctx?.water?.sample?.(_ws.set(p.x, p.y, p.z), null, { above: 8, below: 14 }); return s?.inWater ? s.surfaceY : null; } catch (e) { return null; } }
export class RaceState {
  constructor(gate, ctx) {
    this.ctx = ctx; this.gate = gate; this.laps = clamp(Math.round(+gate.part.props?.laps || 3), 1, 9);
    this.surface = gate.part.props?.surface === 'water' ? 'water' : 'ground';
    this.winPlace = clamp(Math.round(+gate.part.props?.winPlace || 3), 1, 12); this.width = clamp(+gate.part.props?.width || 8, 3, 30); this.halfW = this.width / 2 + 2; this.laneHalf = Math.max(0.3, this.width / 2 - 2); this._finN = 0;
    this.state = 'grid'; this.t = 0; this.cd = 0; this.gridT = 0; this.rivals = []; this.boxes = []; this.pads = [];
    this.built = false; this.path = null; this.gates = []; this.lapLine = null; this.results = null; this.doneT = 0; this.version = 0;
    this.player = { isPlayer: true, name: 'You', color: '#ffffff', lap: 1, next: 0, s: null, prog: 0, finished: false, time: 0, lapStart: 0, lapTimes: [], best: null, prev: new THREE.Vector3(), hasPrev: false, place: 1 };
    this.order = []; this.hudSig = '';
    ctx.racing = this;
  }
  register(r) { if (!this.rivals.includes(r)) { this.rivals.push(r); r.rec.color ||= RIVAL_COLORS[(this.rivals.length) % RIVAL_COLORS.length]; } }
  get racers() { return [this.player, ...this.rivals.filter((r) => r.alive !== false).map((r) => r.rec)]; }
  // build the path once all entities exist (first update)
  build() {
    this.built = true; const ctx = this.ctx;
    const ents = ctx.entities || [];
    const rings = ents.filter((e) => e.alive !== false && e.part?.type === 'race_ring').sort((a, b) => (+a.part.props?.index || 1) - (+b.part.props?.index || 1));
    const fin = ents.find((e) => e.alive !== false && e.part?.type === 'circuit_finish');
    this.lapLine = fin || this.gate; this.lapLine.isLapLine = true;
    const pts = [this.lapLine.pos.clone().setY(this.lapLine.pos.y + 0.4), ...rings.map((r) => r.pos.clone().setY(r.pos.y + 0.4))];
    if (pts.length < 3) { // no rings: a loop around the gate (tiny oval) so rivals still drive
      const f = _a.set(Math.sin(this.gate.yaw), 0, Math.cos(this.gate.yaw)), l = _b.set(f.z, 0, -f.x), c = this.gate.pos;
      pts.length = 0; for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2; pts.push(new THREE.Vector3(c.x + l.x * (1 - Math.cos(an)) * -12 + f.x * Math.sin(an) * 22, c.y + 0.4, c.z + l.z * (1 - Math.cos(an)) * -12 + f.z * Math.sin(an) * 22)); }
      this.noRings = true;
    }
    this.path = new RacePath(pts, { surface: this.surface });
    // gates: rings (by order) then the lap line; plane normal = path tangent there
    const mk = (e, isLap) => { const s = this.path.project(e.pos).s; const t = this.path.tangent(s, new THREE.Vector3()); const sc = e.scale?.x || 1; return { e, s, n: t, pos: e.pos.clone(), half: Math.max(this.halfW, isLap ? this.halfW : 1.7 * sc + 1.2), isLap, index: isLap ? 0 : Math.round(+e.part.props?.index || 1) }; };
    this.gates = this.noRings ? [] : rings.map((r) => mk(r, false)); this.gates.push(mk(this.lapLine, true));
    this.sLap = this.gates[this.gates.length - 1].s;
    this.player.s = null;
    for (const r of this.rivals) r.onTrackBuilt?.();
  }
  // signed distance of p in front of a gate plane + lateral / vertical offsets
  _gateSide(g, p) { const dx = p.x - g.pos.x, dz = p.z - g.pos.z; return { d: dx * g.n.x + dz * g.n.z, lat: dx * g.n.z - dz * g.n.x, dy: p.y - g.pos.y }; }
  // advance a racer record through its next gate if `pos` crossed it since `prev`; returns 'gate' | 'lap' | 'finish' | null
  checkGates(rec, pos, auto = false) {
    if (!this.path || rec.finished) return null;
    if (!rec.hasPrev) { rec.prev.copy(pos); rec.hasPrev = true; return null; }
    const g = this.gates[rec.next]; if (!g) return null;
    if (g.isLap && this.gates.length === 1 && this.t - rec.lapStart < 5) { rec.prev.copy(pos); return null; }
    const a = this._gateSide(g, rec.prev), b = this._gateSide(g, pos);
    rec.prev.copy(pos);
    // Score at the plane, even on a fast, glancing pass at the edge of a ring.
    const u = a.d < 0 && b.d >= 0 ? -a.d / (b.d - a.d) : -1;
    let crossed = u >= 0 && b.d - a.d < 8 && Math.abs(a.lat + u * (b.lat - a.lat)) < g.half && Math.abs(a.dy + u * (b.dy - a.dy)) < 9;
    if (!crossed && auto) { // AI safety net: credit a gate it went around (well past it along the path)
      const ds = this.path.wrap((rec.s ?? 0) - g.s); if (ds > 4 && ds < 30) crossed = true;
    }
    if (!crossed) return null;
    return this._advance(rec, g);
  }
  _advance(rec, g) {
    if (!g.isLap) {
      if (rec.isPlayer) {
        rec.splits ||= [];
        const t = this.t - rec.lapStart, best = rec.splits[rec.next];
        rec.delta = best == null ? null : t - best;
        rec.splits[rec.next] = Math.min(best ?? Infinity, t);
      }
      rec.next++; return 'gate';
    }
    // lap line: a full lap only counts once every ring was passed
    const lapT = this.t - rec.lapStart; rec.lapStart = this.t; rec.next = 0;
    rec.lapTimes.push(lapT); if (rec.best == null || lapT < rec.best) rec.best = lapT;
    if (rec.lap >= this.laps) { rec.finished = true; rec.time = this.t; rec.finishOrder = ++this._finN; return 'finish'; }
    rec.lap++; return 'lap';
  }
  // progress in metres (for positions and rubber-banding)
  progress(rec) {
    if (rec.finished) return 1e9 - (rec.finishOrder || 0);
    const P = this.path; if (!P || rec.s == null) return 0;
    let along = P.wrap(rec.s - this.sLap);
    if (rec.next === 0 && along > P.L * 0.5) along -= P.L; // still behind the line (start grid / just before the first ring)
    if (rec.next >= this.gates.length - 1 && this.gates.length > 1 && along < P.L * 0.25) along += P.L; // all rings done, past the seam
    return (rec.lap - 1) * P.L + along + rec.next * 1e-3;
  }
  start() { if (this.state !== 'grid') return; this.state = 'countdown'; this.cd = 3.999; this._lastCd = 4; this.hold = null; sound(this.ctx, 'whistle', { pitch: 1.3 }); }
  update(dt) {
    const ctx = this.ctx; if (!this.built) this.build();
    stepPlayerBoost(ctx, dt);
    const p = ctx.player, pr = this.player;
    // player path projection + gates
    if (p?.pos && !p.dead) {
      const proj = this.path.project(p.pos, pr.s); pr.s = proj.s; pr.offTrack = proj.d;
      if (this.state === 'racing') {
        const r = this.checkGates(pr, p.pos);
        if (r === 'gate') {
          if (pr.delta != null) toast(ctx, `Ring ${pr.next} · ${pr.delta < 0 ? '−' : '+'}${Math.abs(pr.delta).toFixed(2)} s vs best`);
          sound(ctx, 'checkpoint', { pitch: 1 + pr.next * 0.04 }); const g = this.gates[pr.next - 1]; burst(ctx, 'ring', g.pos.clone().setY(g.pos.y + 2), { color: 0xffd23f, size: 3 }); }
        else if (r === 'lap') { sound(ctx, 'oneup'); toast(ctx, pr.lap === this.laps ? 'FINAL LAP!' : `Lap ${pr.lap} / ${this.laps}`); this.flash = { text: pr.lap === this.laps ? 'FINAL LAP!' : `LAP ${pr.lap}`, t: 1.6 }; }
        else if (r === 'finish') this._playerFinished();
      } else { pr.prev.copy(p.pos); pr.hasPrev = true; }
      // ride fell off the course: put it back on the path
      const m = p.mounted;
      if (isRide(m) && this.state !== 'grid' && m.pos.y < this.path.at(pr.s, _c).y - 7) this._recoverRide(m, pr.s);
    }
    if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = null; }
    if (this.state === 'grid') {
      const near = p?.pos && !p.dead && p.pos.distanceTo(this.gate.pos) < GRID_RADIUS;
      if (near) { this.gridT += dt; if (this.gate.autoStart && (p.mounted ? this.gridT > 1 : this.gridT > 6)) this.start(); } else this.gridT = 0;
    } else if (this.state === 'countdown') {
      this.cd -= dt; const n = Math.ceil(this.cd);
      if (n !== this._lastCd && n >= 1) { this._lastCd = n; sound(ctx, 'checkpoint', { pitch: 0.8 }); this.flash = { text: String(n), t: 0.9, big: true }; }
      // hold the player's ride on the grid
      const m = p?.mounted;
      if (isRide(m)) { if (!this.hold) this.hold = m.pos.clone(); if ('speed' in m) m.speed = 0; m.pos.x = this.hold.x; m.pos.z = this.hold.z; if (m.body?.vel) { m.body.vel.x = 0; m.body.vel.z = 0; } if (m.vel?.isVector3) { m.vel.x = 0; m.vel.z = 0; } }
      if (this.cd <= 0) { this.state = 'racing'; this.t = 0; pr.lapStart = 0; for (const r of this.rivals) r.rec.lapStart = 0; this.flash = { text: 'GO!', t: 1.1, big: true, go: true }; sound(ctx, 'whistle'); sound(ctx, 'cheer'); try { ctx.camera?.shake?.(0.2, 250); } catch (e) {} }
    } else if (this.state === 'racing') {
      this.t += dt;
    } else if (this.state === 'done') {
      this.t += dt; this.doneT += dt;
      if (this.doneT > 9 && !this._continued && this.results?.won) this.continue();
    }
    // standings
    if ((this._ordT = (this._ordT || 0) - dt) <= 0) {
      this._ordT = 0.15;
      const all = this.racers; for (const r of all) r._prog = this.progress(r);
      all.sort((a, b) => b._prog - a._prog); all.forEach((r, i) => { r.place = i + 1; });
      this.order = all;
    }
    this._syncObjectives();
  }
  _recoverRide(m, s) {
    const P = this.path, at = P.at(s, _c), t = P.tangent(s, _d);
    burst(this.ctx, 'poof', m.pos.clone(), { count: 8 });
    let y = at.y + 1; if (P.surface === 'water') { const sy = waterY(this.ctx, at); if (sy != null) y = sy + 0.3; }
    m.pos.set(at.x, y, at.z); m.yaw = Math.atan2(t.x, t.z); if (m.body?.vel) m.body.vel.set(0, 0, 0); if (m.vel?.isVector3) m.vel.set(0, 0, 0); if ('speed' in m) m.speed = 0;
    burst(this.ctx, 'sparkle', m.pos.clone(), { count: 12 }); toast(this.ctx, 'Back on track!');
  }
  _playerFinished() {
    const ctx = this.ctx, pr = this.player; this.state = 'done'; this.doneT = 0;
    const P = this.path;
    // estimated finish times for rivals still racing (remaining distance at their average pace)
    const rows = this.racers.map((r) => {
      if (r.finished) return { name: r.name, color: r.color, time: r.time, best: r.best, isPlayer: !!r.isPlayer, est: false };
      const prog = Math.max(1, this.progress(r)), total = this.laps * P.L, pace = prog / Math.max(1, this.t);
      return { name: r.name, color: r.color, time: this.t + Math.max(0.5, total - prog) / Math.max(4, pace), best: r.best, isPlayer: !!r.isPlayer, est: true };
    }).sort((a, b) => a.time - b.time);
    const place = rows.findIndex((r) => r.isPlayer) + 1;
    this.results = { rows, place, won: place <= this.winPlace, time: pr.time, best: pr.best };
    sound(ctx, 'cheer'); burst(ctx, 'confetti', ctx.player.pos.clone().setY(ctx.player.pos.y + 2), { count: 90 });
    this.flash = { text: place === 1 ? '1ST PLACE!' : `${ordinal(place).toUpperCase()} PLACE`, t: 2.4, big: true, go: place <= this.winPlace };
    try { ctx.events?.emit('race', { finished: true, place, time: pr.time }); } catch (e) {}
    const O = ctx.objectives; const rob = O?.list?.find?.((o) => o.type === 'race');
    if (rob && this.results.won) { try { O.report('race', { n: 999 }); } catch (e) {} this._continued = true; }
  }
  continue() { if (this._continued) return; this._continued = true; try { if (this.results?.won) this.ctx.game?.win?.({ force: true }); } catch (e) { console.error(e); } }
  restart() { try { this.ctx.worldRef?.restart?.(); } catch (e) { console.error(e); } }
  _syncObjectives() {
    const O = this.ctx.objectives; if (!O || !O.race) return;
    if (O._circuit !== this) { O._circuit = this; O.ringPassed = () => false; O.finishPassed = () => false; }
    const R = O.race, pr = this.player;
    R.active = this.state === 'racing' && !pr.finished; R.finished = pr.finished; R.t = this.state === 'grid' || this.state === 'countdown' ? 0 : (pr.finished ? pr.time : this.t);
    R.k = Math.min(R.rings.length, pr.finished ? R.rings.length : pr.next); R.limit = 0;
  }
  // player kart items (Trick / cast while riding)
  useKartItem() {
    const ctx = this.ctx, it = ctx._kartItem, p = ctx.player; if (!it || !p || this.state === 'countdown') return;
    if (it.id === 'turbo') { boostPlayer(ctx, 1.1, 1.65); sound(ctx, 'whoosh', { pitch: 1.3 }); }
    else if (it.id === 'star') { boostPlayer(ctx, 3, 1.8); ctx._starDash = 3; sound(ctx, 'powerup', { pitch: 1.4 }); }
    else if (it.id === 'zap') {
      const from = _a.copy(p.pos).setY(p.pos.y + 1.2); let tgt = null, bd = 45;
      for (const r of this.rivals) { if (r.alive === false) continue; const dx = r.pos.x - from.x, dz = r.pos.z - from.z, d = Math.hypot(dx, dz); const fwd = (dx * Math.sin(p.mounted?.yaw ?? p.yaw) + dz * Math.cos(p.mounted?.yaw ?? p.yaw)) / (d || 1); if (d < bd && fwd > 0.3) { bd = d; tgt = r; } }
      const dir = tgt ? _b.set(tgt.pos.x - from.x, tgt.pos.y + 0.6 - from.y, tgt.pos.z - from.z).normalize() : _b.set(Math.sin(p.mounted?.yaw ?? p.yaw), 0, Math.cos(p.mounted?.yaw ?? p.yaw));
      const proj = getProjectile('magic_fireball') ? 'magic_fireball' : getProjectile('magic_bolt') ? 'magic_bolt' : null;
      if (proj) { try { ctx.combat?.fire?.(proj, { from: from.clone(), dir: dir.clone(), owner: p, speedMul: 1.6 }); } catch (e) {} }
      if (tgt && (!proj || bd < 30)) tgt._zapT = Math.max(0.15, bd / 40); // guaranteed hit after travel time
      sound(ctx, 'zap');
    }
    if (--it.n <= 0) ctx._kartItem = null;
  }
}

// ------------------------------------------------------------------ meshes
const G = {};
const shared = (k, mk) => { let g = G[k]; if (!g) { g = mk(); g.userData.shared = true; G[k] = g; } return g; };
export function kartMesh(kit, color = 0xff5a5a, num = 1) {
  const g = kit.group(); const c = hexNum(color, 0xff5a5a);
  const body = kit.group(); body.name = 'body'; g.add(body);
  const ch = kit.roundedBox(1.25, 0.28, 2.0, 0.1, c); ch.position.y = 0.2; body.add(ch);
  const nose = kit.roundedBox(0.95, 0.24, 0.6, 0.1, c); nose.position.set(0, 0.32, 0.85); body.add(nose);
  const bump = kit.roundedBox(1.35, 0.16, 0.2, 0.06, 0x2a3252); bump.position.set(0, 0.16, 1.08); body.add(bump);
  const seat = kit.roundedBox(0.66, 0.5, 0.36, 0.1, 0x2a3252); seat.position.set(0, 0.36, -0.42); body.add(seat);
  const wheel = kit.torus(0.14, 0.04, 0x2a3252); wheel.rotation.x = -1.0; wheel.position.set(0, 0.5, 0.3); body.add(wheel);
  const wing = kit.roundedBox(1.4, 0.07, 0.34, 0.03, 0xffffff); wing.position.set(0, 0.9, -0.95); body.add(wing);
  for (const sx of [-0.5, 0.5]) { const st = kit.box(0.06, 0.4, 0.06, 0x2a3252); st.position.set(sx, 0.5, -0.95); body.add(st); const ex = kit.cyl(0.07, 0.08, 0.3, 0xb0b8c4, 10); ex.rotation.x = Math.PI / 2; ex.position.set(sx * 0.6, 0.35, -1.1); body.add(ex); }
  const plate = kit.cyl(0.18, 0.18, 0.03, 0xffffff, 16); plate.rotation.x = Math.PI / 2; plate.position.set(0, 0.36, 1.16); body.add(plate);
  const dot = kit.cyl(0.1, 0.1, 0.035, c, 12); dot.rotation.x = Math.PI / 2; dot.position.set(0, 0.36, 1.17); body.add(dot);
  for (const sx of [-1, 1]) for (const sz of [-0.68, 0.7]) {
    const w = kit.group(); w.name = 'wheel'; w.position.set(sx * 0.72, 0.26, sz);
    const t = new THREE.Mesh(shared('kartTire', () => { const t = new THREE.CylinderGeometry(0.26, 0.26, 0.26, 14); t.rotateZ(Math.PI / 2); return t; }), kit.mat(0x2a2e3a)); w.add(t);
    const hub = new THREE.Mesh(shared('kartHub', () => { const t = new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10); t.rotateZ(Math.PI / 2); return t; }), kit.mat(0xd0d6e6)); w.add(hub);
    g.add(w);
  }
  return g;
}
// seated driver figure: torso in team colour, helmet + visor
export function driverMesh(kit, color = 0xff5a5a) {
  const c = hexNum(color, 0xff5a5a); const g = kit.group(); g.name = 'driver';
  const torso = kit.roundedBox(0.5, 0.5, 0.36, 0.14, c); g.add(torso);
  const arms = kit.roundedBox(0.7, 0.14, 0.14, 0.06, c); arms.position.set(0, 0.32, 0.18); g.add(arms);
  const head = kit.sphere(0.24, 0xffd9b0); head.position.y = 0.46; g.add(head);
  const helm = kit.sphere(0.28, 0xffffff); helm.scale.set(1, 0.95, 1.05); helm.position.y = 0.44; g.add(helm);
  const stripe = kit.box(0.08, 0.06, 0.6, c); stripe.position.set(0, 0.98, 0); g.add(stripe);
  const visor = kit.roundedBox(0.4, 0.14, 0.12, 0.05, 0x1c2238, { emissive: 0x2244aa, emissiveIntensity: 0.4 }); visor.position.set(0, 0.62, 0.22); g.add(visor);
  return g;
}

// ------------------------------------------------------------------ rival racer
export class RivalRacer extends Actor {
  constructor(part, ctx) {
    const veh = String(part.props?.vehicle || 'kart');
    const mrec = veh !== 'kart' ? getMount(veh) : null;
    super(part, ctx, { radius: mrec ? Math.min(1, mrec.radius) : 0.85, height: mrec ? Math.min(2.2, mrec.height) : 1.1, hp: Infinity, stompable: false, contactDamage: 0, gravity: 40 });
    this.isRival = true; this.alwaysActive = true; this.noContact = false; this.mrec = mrec;
    this.body.stepHeight = 0.55;
    const skill = clamp(+part.props?.skill || 3, 1, 5); this.skill = skill;
    const nameP = String(part.props?.name || '').trim();
    const idx = Math.abs([...String(part.id || 'r')].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)) % RIVAL_NAMES.length;
    this.rec = { isPlayer: false, name: nameP || RIVAL_NAMES[idx], color: String(part.props?.color || '') || RIVAL_COLORS[idx % RIVAL_COLORS.length], lap: 1, next: 0, s: null, prog: 0, finished: false, time: 0, lapStart: 0, lapTimes: [], best: null, prev: new THREE.Vector3(), hasPrev: false, place: 1, ent: this };
    this.speed = 0; this.lane = Number.isFinite(+part.props?.lane) && part.props?.lane !== '' ? clamp(+part.props.lane, -1, 1) : ((idx % 5) - 2) * 0.4;
    this.laneT = this.lane; this.weave = Math.random() * 6; this.boostT = 0; this.spinT = 0; this.stuckT = 0; this.lastPos = this.pos.clone(); this.spin = 0;
    this.base = 12.8 * (mrec ? clamp((mrec.gait?.run || 16) / 16, 0.9, 1.1) : 1); this.turn = mrec ? Math.max(3.2, mrec.gait?.turn || 4) : 4.4;
    this.vis = this.object3D.getObjectByName('rv') || this.object3D; this.wheels = []; this.object3D.traverse((o) => { if (o.name === 'wheel') this.wheels.push(o); });
    this.legs = []; for (const [k, ph] of [['legFL', 0], ['legBR', 0], ['legFR', Math.PI], ['legBL', Math.PI], ['legL', 0], ['legR', Math.PI]]) { const l = this.object3D.getObjectByName(k); if (l) this.legs.push({ o: l, ph }); }
    this.stride = 0; this.flagT = 0;
  }
  onTrackBuilt() { this.rec.s = null; }
  get R() { const r = this.ctx.racing; return r && r.gate?.alive !== false ? r : null; }
  think(dt, ctx) {
    const R = this.R; const b = this.body;
    if (R) R.register(this);
    if (!R || !R.path) { this.speed = approach(this.speed, 0, 20 * dt); b.vel.x = b.vel.z = 0; return; }
    const P = R.path, rec = this.rec;
    rec.s = P.project(this.pos, rec.s).s;
    // water race (RacePath surface 'water'): ride on the surface (float up from below, never sink)
    if (P.surface === 'water') { const sy = waterY(ctx, this.pos); if (sy != null && this.pos.y < sy + 0.15) { this.pos.y = sy + 0.15; if (b.vel.y < 0) b.vel.y = 0; } }
    if (R.state === 'grid' || R.state === 'countdown') { // revving on the grid
      this.speed = 0; b.vel.x = b.vel.z = 0; const t = P.tangent(rec.s, _a); this.yaw = angleApproach(this.yaw, Math.atan2(t.x, t.z), 2 * dt);
      if (R.state === 'countdown' && Math.random() < dt * 6) burst(ctx, 'dust', _b.set(this.pos.x - Math.sin(this.yaw) * 1.1, this.pos.y + 0.2, this.pos.z - Math.cos(this.yaw) * 1.1).clone(), { count: 1 });
      rec.prev.copy(this.pos); rec.hasPrev = true; return;
    }
    if (R.state === 'racing' || R.state === 'done') {
      const res = R.checkGates(rec, this.pos, true);
      if (res === 'finish') { burst(ctx, 'confetti', this.pos.clone().setY(this.pos.y + 1.5), { count: 30 }); sound(ctx, 'cheer', { pos: this.pos, volume: 0.5 }); }
    }
    if (this._zapT > 0) { this._zapT -= dt; if (this._zapT <= 0) this.spinOut(); }
    // starred player rams rivals
    const pl = ctx.player;
    if (ctx._starDash > 0 && pl?.pos && pl.pos.distanceToSquared(this.pos) < 4) this.spinOut();
    // ---- steering target
    const ahead = 4 + this.speed * 0.42;
    const tgt = P.at(rec.s + ahead, _a), tan = P.tangent(rec.s + ahead, _b);
    this.weave += dt * (0.4 + this.skill * 0.05);
    // lane: dodge racers just ahead
    let laneWant = this.lane + Math.sin(this.weave) * 0.15;
    for (const o of R.rivals) { if (o === this || o.alive === false) continue; const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z; const fwd = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw); if (fwd > 0 && fwd < 6 && Math.abs(dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) < 1.6) laneWant += this.laneT >= o.laneT ? 0.6 : -0.6; }
    this.laneT = approach(this.laneT, clamp(laneWant, -1, 1), 0.8 * dt);
    const half = R.laneHalf;
    tgt.x += tan.z * this.laneT * half; tgt.z += -tan.x * this.laneT * half;
    const want = Math.atan2(tgt.x - this.pos.x, tgt.z - this.pos.z);
    const spinning = this.spinT > 0;
    if (!spinning) this.yaw = angleApproach(this.yaw, want, this.turn * (b.grounded ? 1 : 0.4) * dt);
    // ---- speed: skill, corners, rubber band, boosts
    let top = this.base * (0.8 + this.skill * 0.065);
    const bend = P.bend(rec.s + 2, 10 + this.speed * 0.5); top *= 1 - Math.min(0.38, bend * (0.3 - this.skill * 0.02));
    if (R.state === 'racing' && !R.player.finished) {
      const gap = R.progress(R.player) - R.progress(rec); // + = player ahead
      top *= gap > 0 ? 1 + Math.min(0.2, gap / 150) : 1 - Math.min(0.15, -gap / 200);
    }
    if (R.state === 'done' && rec.finished) top *= 0.4;
    if (this.boostT > 0) { this.boostT -= dt; top = Math.max(top, this.base * 1.6); if (Math.random() < dt * 25) burst(ctx, 'trail', this.pos.clone().setY(this.pos.y + 0.4), { count: 1, color: 0xffb000 }); }
    if (Math.abs(wrapAngle(want - this.yaw)) > 1.2) top *= 0.5;
    if (spinning) { this.spinT -= dt; top = 0; this.spin += dt * 16; }
    else this.spin = approach(this.spin, Math.round(this.spin / (Math.PI * 2)) * Math.PI * 2, 10 * dt);
    this.speed = approach(this.speed, top, (top < this.speed ? 18 : 9 + this.skill) * dt);
    b.vel.x = Math.sin(this.yaw) * this.speed; b.vel.z = Math.cos(this.yaw) * this.speed;
    // boost pads / item boxes
    for (const pad of R.pads) if (pad.alive !== false && pad.contains(this.pos)) this.boostT = Math.max(this.boostT, 1.0);
    for (const box of R.boxes) if (box.alive !== false && box.ready && box.pos.distanceToSquared(this.pos) < 2.6) { box.take(this); this.boostT = Math.max(this.boostT, 1.3); }
    // ---- recovery: stuck or fell off
    const at = P.at(rec.s, _c);
    if (this.pos.y < at.y - 6 && !(P.surface === 'water' && waterY(ctx, this.pos) != null)) this.recover(rec.s);
    this.stuckT = this.lastPos.distanceToSquared(this.pos) < (0.6 * dt) ** 2 * 4 && top > 4 ? this.stuckT + dt : Math.max(0, this.stuckT - dt);
    this.lastPos.copy(this.pos);
    if (this.stuckT > 1.6) this.recover(rec.s + 3);
  }
  recover(s) {
    const P = this.R?.path; if (!P) return; const at = P.at(s, _c), t = P.tangent(s, _d);
    burst(this.ctx, 'poof', this.pos.clone(), { count: 8 });
    let y = at.y + 0.8; if (P.surface === 'water') { const sy = waterY(this.ctx, at); if (sy != null) y = sy + 0.3; }
    this.pos.set(at.x + t.z * this.laneT * 1.5, y, at.z - t.x * this.laneT * 1.5); this.yaw = Math.atan2(t.x, t.z); this.body.vel.set(0, 0, 0); this.speed = 0; this.stuckT = 0; this.rec.hasPrev = false;
    burst(this.ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 0.6), { count: 10 });
  }
  spinOut(t = 1.1) {
    if (this.spinT > 0 || this.invuln > 0) return; this.spinT = t; this.invuln = t + 0.8; this.speed *= 0.3;
    sound(this.ctx, 'bonk', { pos: this.pos }); burst(this.ctx, 'star', this.pos.clone().setY(this.pos.y + 1.4), { count: 8 });
  }
  boost(t = 1) { this.boostT = Math.max(this.boostT, t); }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    // visuals: wheel spin, leg gallop, bob, spin-out twirl
    const sp = this.speed; this.stride += sp * dt;
    for (const w of this.wheels) w.rotation.x += sp * dt / 0.26;
    for (const l of this.legs) l.o.rotation.x = sp > 0.5 ? Math.sin(this.stride * 1.6 + l.ph) * Math.min(0.9, sp * 0.08) : 0;
    if (this.vis) { this.vis.rotation.y = this.spin; this.vis.position.y = this.body.grounded && sp > 2 ? Math.abs(Math.sin(this.stride * 1.6)) * (this.mrec ? 0.12 : 0.03) : 0; }
  }
  onHit(hit) { if (hit?.kind === 'stomp') { this.spinOut(0.8); return true; } this.spinOut(); return true; }
  onPlayerContact(player, contact) {
    if (contact?.kind === 'stomp') { player.bounce?.(10); this.spinOut(0.8); return; }
    if (this.ctx._starDash > 0) this.spinOut();
  }
}
export function rivalMesh(part, kit) {
  const veh = String(part.props?.vehicle || 'kart');
  const color = String(part.props?.color || '') || RIVAL_COLORS[0];
  const root = kit.group(); const rv = kit.group(); rv.name = 'rv'; root.add(rv);
  let seat = [0, 0.42, -0.4];
  let vm = null;
  const mrec = veh !== 'kart' ? getMount(veh) : null;
  if (mrec) { try { vm = mountMesh(mrec, kit, { type: veh, props: {}, pos: [0, 0, 0], scale: [1, 1, 1] }); } catch (e) { vm = null; } seat = mrec.seat || [0, mrec.height * 0.75, 0]; }
  if (!vm) vm = kartMesh(kit, color);
  rv.add(vm);
  const drv = driverMesh(kit, color); drv.position.set(seat[0], seat[1] + 0.05, seat[2]); rv.add(drv);
  // pennant on a whip antenna (team colour) so rivals read from far away
  const pole = kit.cyl(0.02, 0.02, 1.3, 0xffffff, 6); pole.position.set(0.35, seat[1] + 0.1, seat[2] - 0.35); rv.add(pole);
  const flag = kit.box(0.04, 0.24, 0.36, hexNum(color, 0xff5a5a), { emissive: hexNum(color, 0xff5a5a), emissiveIntensity: 0.25 }); flag.position.set(0.35, seat[1] + 1.15, seat[2] - 0.55); rv.add(flag);
  return root;
}
