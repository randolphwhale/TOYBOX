// W7-08 Athletics: a ten-event decathlon and bat-and-base (a toy baseball-like game).
// ctx.athletics = AthHub (made by the first athletics part that spawns; one 'post' system; re-made after a World restart).
//
// EVENT STATIONS (each part is one event; logic in the AthStation subclasses below, meshes in franchises/_base/w7_athletics.js)
//   ath_sprint_lane   timed dash: stand in the blocks -> "On your marks" -> random GO (leaving early = FALSE START) -> finish line.
//   ath_hurdle_lane   same, with champ_hurdle parts spawned along the lane (+0.3 s per toppled hurdle).
//   ath_relay_lane    Shuttle Relay: grab the baton at the far end, bring it back, legs x length; two champ_sprint_strip boost pads.
//   ath_swim_lane     pool with a start deck: dive in on GO, touch the far wall.
//   ath_long_jump     runway + take-off board + sand pit: distance measured from the board's front edge; take-off past it = FOUL.
//   ath_high_jump     bar between stands: cross it (from -Z) with your feet above the bar; 3 tries per height, the bar rises.
//   ath_vault_pit     Trampoline Vault: bounce on the pad (each bounce in a row goes higher), drift over a higher bar.
//   ath_javelin_runway  gives gear_champ_javelin_thrower; the champ_javelin's landing is measured from the foul line (20 deg sector).
//   ath_shot_circle   a champ_shot_put waits in the circle: carry it, throw it (hold = power) from inside the circle; sector 25 deg.
//   ath_archery_range gives the champ_archery_bow; three tiered targets (x1 / x2 / x3), six arrows, rings score 10-8-6-4-2.
//   Results: a medal (gold / silver / bronze by thresholds from EVENT_SPEC, scaled by lane length) and 0..1200 decathlon points.
//   Bests per event (and lane length) persist in the game's save (game/gameStore.js), or for a level on its own in localStorage 'toybox.athletics.v1' (try/catch; sandboxed iframes may throw).
// DECATHLON (decathlon_controller): step onto its podium pad to start; it runs every station within `radius` in order (station
//   prop `order`, then the classic order), a light beacon marks the current event, the medal table HUD fills in, total points
//   get a medal (gold >= 850 x events, silver >= 600 x, bronze >= 350 x) and the best total persists. Stand on the pad 2 s
//   during a run to skip the current event (0 points). Optional: winLevel, winChannel.
// BAT-AND-BASE (bnb_controller + base_plate x4 + bnb_pitcher + bnb_fielder x7 + champ_baseball; anything missing is spawned):
//   you always bat; the rival half-innings are quick simulations. Walk up to the plate: the pitcher throws strikes and balls; press
//   Attack to swing (early = pull to left field, late = opposite field, timing = power). Fair hits are live: run the bases
//   (touch them in order). Fielders chase the ball, catch fly balls (out), and throw to the base you are running to: ball beats you
//   to 1st = FORCE OUT, a fielder holding the ball touching you off base = TAGGED OUT. Safe on a base when the ball comes back:
//   your runner stays there (toy runner) and moves up by as many bases as later batters reach. Over the fence = HOME RUN.
//   3 strikes = out, 4 balls = walk, foul = strike (not the third). 3 outs = the rival bats. `innings` innings (+2 extra max).
// Events: ctx.events 'athletics' {kind:'result'|'decathlon'|'bnb', ...}. HUD: src/ui/hud/athletics.js (self-mounting overlay).
import { strikeBtn } from '../input/strike.js';
import * as THREE from 'three';
import { Mech, num, str, bool, toLocal } from '../parts/mech_util.js';
import { Actor } from '../play/Actor.js';
import { angleApproach, approach, clamp } from '../core/math.js';
import { ballisticVel } from './sports.js';
import { teamPlayerMesh } from './match.js';
import { AthleticsHud } from '../ui/hud/athletics.js';
import { gameStore } from '../game/gameStore.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3(), _l = new THREE.Vector3();
const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const shake = (ctx, a, ms) => { try { ctx?.camera?.shake?.(a, ms); } catch (e) {} };
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
const hyp = (x, z) => Math.sqrt(x * x + z * z);

// ------------------------------------------------------------------ event specs, points, medals
export const EVENT_KINDS = ['sprint', 'longjump', 'shotput', 'highjump', 'hurdles', 'archery', 'javelin', 'vault', 'swim', 'relay'];
export const EVENT_INFO = {
  sprint: { label: 'Sprint', part: 'ath_sprint_lane', hint: 'Stand in the blocks, wait for GO, run through the finish' },
  hurdles: { label: 'Hurdles', part: 'ath_hurdle_lane', hint: 'Wait for GO and jump every hurdle (+0.3 s each one you knock)' },
  relay: { label: 'Shuttle Relay', part: 'ath_relay_lane', hint: 'Grab the baton at the glowing end, bring it back, repeat' },
  swim: { label: 'Swim', part: 'ath_swim_lane', hint: 'On GO dive in and touch the far wall' },
  longjump: { label: 'Long Jump', part: 'ath_long_jump', hint: 'Sprint, take off ON the white board (crouch + jump = long jump)' },
  highjump: { label: 'High Jump', part: 'ath_high_jump', hint: 'Run at the bar and jump over it, feet first. Chain jumps go higher' },
  vault: { label: 'Trampoline Vault', part: 'ath_vault_pit', hint: 'Bounce on the pad (each bounce goes higher), drift over the bar' },
  javelin: { label: 'Javelin', part: 'ath_javelin_runway', hint: 'Hold Attack to wind up, sprint up the runway, release before the foul line' },
  shotput: { label: 'Shot Put', part: 'ath_shot_circle', hint: 'Pick up the shot, hold Attack in the circle for power, release' },
  archery: { label: 'Archery', part: 'ath_archery_range', hint: 'Hold Attack to draw: light draw = near target, full = far (x3)' },
};
// thresholds: better 'low' (times) or 'high'; zero = 0 points, gold = 1000 points (up to 1200 beyond gold)
export function eventSpec(kind, d = {}) {
  const time = (par) => ({ better: 'low', unit: 's', gold: +(par + 0.6).toFixed(2), silver: +(par * 1.15 + 0.9).toFixed(2), bronze: +(par * 1.4 + 2).toFixed(2), zero: +(par * 2.6 + 6).toFixed(2) });
  switch (kind) {
    case 'sprint': return time((d.len || 40) / 8.5);
    case 'hurdles': return time((d.len || 40) / 8.5 + (d.n ?? 6) * 0.12);
    case 'relay': return time(((d.len || 20) * (d.legs || 4)) / 8.5 + (d.legs || 4) * 0.6);
    case 'swim': return time((d.len || 25) / 5.4 + 0.3);
    case 'longjump': return { better: 'high', unit: 'm', gold: 9, silver: 7, bronze: 5, zero: 1 };
    case 'highjump': return { better: 'high', unit: 'm', gold: 4, silver: 3, bronze: 2.25, zero: 0.75 };
    case 'vault': return { better: 'high', unit: 'm', gold: 8, silver: 6, bronze: 4.5, zero: 1.5 };
    case 'javelin': return { better: 'high', unit: 'm', gold: 88, silver: 68, bronze: 45, zero: 8 };
    case 'shotput': return { better: 'high', unit: 'm', gold: 7.5, silver: 5.5, bronze: 3.5, zero: 1 };
    case 'archery': return { better: 'high', unit: 'pts', gold: 80, silver: 50, bronze: 24, zero: 0 };
  }
  return { better: 'high', unit: '', gold: 3, silver: 2, bronze: 1, zero: 0 };
}
export function medalFor(spec, v) {
  if (!Number.isFinite(v)) return null;
  const ok = (t) => (spec.better === 'low' ? v <= t : v >= t);
  return ok(spec.gold) ? 'gold' : ok(spec.silver) ? 'silver' : ok(spec.bronze) ? 'bronze' : null;
}
export function pointsFor(spec, v) {
  if (!Number.isFinite(v)) return 0;
  const f = spec.better === 'low' ? (spec.zero - v) / (spec.zero - spec.gold) : (v - spec.zero) / (spec.gold - spec.zero);
  return Math.round(clamp(f, 0, 1.2) * 1000);
}
export function fmtVal(spec, v) {
  if (!Number.isFinite(v)) return '-';
  return spec.unit === 's' ? v.toFixed(2) + ' s' : spec.unit === 'm' ? v.toFixed(2) + ' m' : Math.round(v) + ' ' + spec.unit;
}
export const DECA_MEDAL = { gold: 850, silver: 600, bronze: 350 };
export const decaMedal = (total, n) => (total >= DECA_MEDAL.gold * n ? 'gold' : total >= DECA_MEDAL.silver * n ? 'silver' : total >= DECA_MEDAL.bronze * n ? 'bronze' : null);

// ------------------------------------------------------------------ persistence
export const STORE_KEY = 'toybox.athletics.v1';
const blankStore = () => ({ v: 1, bests: {}, medals: {}, deca: { best: 0, runs: 0, medal: null }, bnb: { games: 0, wins: 0, bestRuns: 0, homers: 0 } });
export function loadStore() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORE_KEY) : null;
    return tidyStore(raw ? JSON.parse(raw) : null);
  } catch (e) {}
  return blankStore();
}
function tidyStore(s) {
  try {
    if (s && s.v === 1) { const b = blankStore(); return { ...b, ...s, deca: { ...b.deca, ...(s.deca || {}) }, bnb: { ...b.bnb, ...(s.bnb || {}) }, bests: { ...(s.bests || {}) }, medals: { ...(s.medals || {}) } }; }
  } catch (e) {}
  return blankStore();
}
export function saveStore(d) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch (e) {} }

// ------------------------------------------------------------------ hub (one per play session)
export function athHub(ctx) {
  let h = ctx.athletics;
  if (!h || h.disposed || h.gen !== ctx.combat) { try { if (h && !h.disposed) h.dispose(); } catch (e) {} h = ctx.athletics = new AthHub(ctx); }
  return h;
}
const MEDAL_RANK = { gold: 3, silver: 2, bronze: 1 };
export class AthHub {
  constructor(ctx) {
    this.ctx = ctx; this.gen = ctx.combat; this.disposed = false; this.t = 0;
    this.stations = []; this.decas = []; this.newProj = []; this.games = []; this.plates = []; this.fielders = [];
    this.kept = gameStore(ctx, 'athletics', tidyStore, loadStore, saveStore); this.store = this.kept.data; this.banner = null; this.bannerId = 0; this.hud = null; this.focus = null; this.beacon = null;
    this.unreg = ctx.registerSystem?.(this, { phase: 'post', name: 'athletics', pausable: true }) || null;
    this.unsub = null; try { this.unsub = ctx.events?.on?.('entitySpawned', (e) => this.onSpawn(e)) || null; } catch (e) {}
  }
  add(list, e) { if (!this[list].includes(e)) this[list].push(e); }
  remove(list, e) {
    const a = this[list], i = a.indexOf(e); if (i >= 0) a.splice(i, 1);
    if (this.focus === e) this.focus = null;
    if (!this.stations.length && !this.decas.length && !this.games.length && !this.plates.length && !this.fielders.length) this.dispose();
  }
  // projectiles are handed to the stations on the next update (combat.fire may set the owner after the spawn event)
  onSpawn(e) { if (e && e.isProjectile && (e.rec?.id === 'champ_javelin' || e.rec?.id === 'champ_arrow')) this.newProj.push(e); }
  _flushProj() {
    const list = this.newProj; if (!list.length) return; this.newProj = [];
    for (const e of list) { if (e.alive === false && !e._done) continue; for (const s of this.stations) { try { s.onSpawn?.(e); } catch (err) { console.error('[athletics]', err); } } }
  }
  say(text, sub = '', o = {}) { this.banner = { text, sub, t: o.t ?? 1.8, cls: o.cls || '', big: !!o.big, id: ++this.bannerId }; }
  get deca() { return this.decas.find((d) => d.run && d.run.state === 'run') || null; }
  // a station finished a series: medal, points, bests, decathlon hand-off
  record(st, value, note = '') {
    const spec = st.spec, medal = medalFor(spec, value), pts = pointsFor(spec, value);
    const key = st.storeKey, prev = this.store.bests[key];
    const better = Number.isFinite(value) && (prev == null || (spec.better === 'low' ? value < prev : value > prev)) && pts > 0;
    if (better) this.store.bests[key] = +value.toFixed(3);
    if (medal && (MEDAL_RANK[medal] || 0) > (MEDAL_RANK[this.store.medals[key]] || 0)) this.store.medals[key] = medal;
    if (better || medal) this.kept.save();
    const r = { kind: st.kind, label: st.label, value, txt: fmtVal(spec, value), medal, pts, best: better, prevBest: prev, note };
    const ctx = this.ctx, pos = st.beaconPos(_a).clone();
    if (medal) {
      burst(ctx, 'confetti', pos.setY(pos.y + 2), { count: medal === 'gold' ? 70 : 40 });
      sound(ctx, medal === 'gold' ? 'cheer' : 'coin', { pitch: medal === 'gold' ? 1 : 1.2 }); if (medal === 'gold') sound(ctx, 'unlock');
    } else sound(ctx, 'whistle', { volume: 0.6 });
    this.say(medal ? medal.toUpperCase() + '!' : r.txt, `${st.label} ${r.txt} · ${pts} pts` + (better ? ' · NEW BEST!' : ''), { t: 3.6, cls: medal || 'none', big: medal === 'gold' });
    try { ctx.objectives?.report?.('score', { tag: 'athletics', n: 1, points: pts }); } catch (e) {}
    try { ctx.events?.emit?.('athletics', { kind: 'result', event: st.kind, value, medal, points: pts, best: better }); } catch (e) {}
    for (const d of this.decas) { try { d.run?.onResult(st, r); } catch (e) { console.error('[decathlon]', e); } }
    return r;
  }
  update(dt) {
    if (this.disposed) return;
    this.t += dt;
    this._flushProj();
    if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null;
    for (const d of this.decas) { try { d.run?.update(dt); } catch (e) { console.error('[decathlon]', e); } }
    for (const g of this.games) { try { g.game?.update(dt); } catch (e) { if (!g._errd) { g._errd = true; console.error('[bat-and-base]', e); } } }
    // HUD focus: an engaged station (series in progress) or the one the player stands in
    const p = this.ctx.player; let best = null, bd = Infinity;
    if (p?.pos) for (const s of this.stations) {
      if (s.alive === false) continue;
      const eng = s.state !== 'idle' || s.tries.length > 0;
      if (!s.inZone && !eng) continue;
      const d = s.beaconPos(_a).distanceTo(p.pos) - (s.inZone ? 1000 : 0);
      if (eng && d > 25 && !s.inZone) continue;
      if (d < bd) { bd = d; best = s; }
    }
    this.focus = best;
  }
  activeGame() {
    const p = this.ctx.player; if (!p?.pos) return null;
    let best = null, bd = 60;
    for (const g of this.games) { const gm = g.game; if (!gm || !gm.H) continue; const d = gm.busy ? -1 : gm.H.distanceTo(p.pos); if (d < bd) { bd = d; best = gm; } }
    return best;
  }
  hudState() {
    const s = this.focus, deca = this.deca, gm = this.activeGame();
    return {
      station: s ? s.hud() : null,
      banner: this.banner,
      deca: deca ? deca.run.hud() : (this.decas.find((d) => d.run?.state === 'over')?.run.hud() || null),
      bnb: gm && (gm.state !== 'idle' || gm.H.distanceTo(this.ctx.player.pos) < 14) ? gm.hud() : null,
    };
  }
  frameUpdate(dt) {
    if (this.disposed) return;
    if (!this.hud && typeof document !== 'undefined') { try { this.hud = new AthleticsHud(); } catch (e) { this.hud = null; } }
    try { this.hud?.update(this.hudState(), dt); } catch (e) { if (!this._hudErr) { this._hudErr = true; console.error('[athletics hud]', e); } }
    this._beacon(dt);
  }
  _beacon(dt) {
    const ctx = this.ctx, root = ctx.root || ctx.scene; if (!root) return;
    const d = this.deca, cur = d?.run?.current;
    if (!this.beacon) {
      if (!cur) return;
      const g = new THREE.Group(); g.name = 'ath-beacon';
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      col.position.y = 20; g.add(col);
      const rg = new THREE.RingGeometry(1.4, 1.9, 32); rg.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })); ring.position.y = 0.08; g.add(ring);
      g.userData.ring = ring; this.beacon = g; root.add(g);
    }
    const b = this.beacon; b.visible = !!cur;
    if (cur) { cur.beaconPos(b.position); const s = 1 + 0.15 * Math.sin(this.t * 6); b.userData.ring.scale.set(s, 1, s); }
  }
  dispose() {
    if (this.disposed) return; this.disposed = true;
    try { this.unreg?.(); } catch (e) {}
    try { this.unsub?.(); } catch (e) {}
    try { this.hud?.dispose(); } catch (e) {} this.hud = null;
    if (this.beacon) { this.beacon.parent?.remove(this.beacon); this.beacon.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.beacon = null; }
    for (const g of [...this.games]) { try { g.game?.dispose(); } catch (e) {} }
    if (this.ctx.athletics === this) this.ctx.athletics = null;
  }
}

// ------------------------------------------------------------------ station base
export class AthStation extends Mech {
  constructor(part, ctx, kind) {
    super(part, ctx);
    this.kind = kind; this.isAthStation = true; this.alwaysActive = true;
    this.order = num(part, 'order', 0); this.label = String(str(part, 'label', '') || EVENT_INFO[kind].label);
    this.state = 'idle'; this.stT = 0; this.tries = []; this.inZone = false; this.live = ''; this.sub = ''; this.result = null;
    this.spec = eventSpec(kind, this.dims());
    this.hub = athHub(ctx); this.hub.add('stations', this);
  }
  dims() { return {}; }
  get storeKey() { const d = this.dims(); return this.kind + (d.len ? ':' + d.len : '') + (d.legs ? 'x' + d.legs : ''); }
  get best() { return this.hub.store.bests[this.storeKey]; }
  set(s) { this.state = s; this.stT = 0; }
  // local point (unscaled) -> world
  beaconPos(out) { const z = this.startZ ?? 0; return toWorldYaw(this, 0, 0, z, out); }
  step(dt, ctx) {
    this.stT += dt;
    const l = this.playerLocal(); this.inZone = !!l && this.zone(l);
    this.tick(dt, ctx, l);
  }
  zone() { return false; }
  tick() {}
  say(t, s, o) { this.hub.say(t, s, o); }
  finish(value, note) { this.result = this.hub.record(this, value, note); this.set('done'); }
  resetSeries() { this.tries = []; this.result = null; this.live = ''; this.sub = ''; this.fly = null; this.air = null; this.set('idle'); }
  equip(id) {
    const eq = this.ctx.equipment; if (!eq) return;
    try { if (eq.active !== id) eq.give(id); } catch (e) {}
  }
  hud() {
    const sp = this.spec;
    return { kind: this.kind, label: this.label, live: this.live, sub: this.sub, hint: EVENT_INFO[this.kind].hint, state: this.state,
      tries: this.tries.map((t) => ({ txt: t.foul ? (t.why || 'FOUL') : fmtVal(sp, t.v), foul: !!t.foul })),
      best: Number.isFinite(this.best) ? fmtVal(sp, this.best) : '', medals: [fmtVal(sp, sp.gold), fmtVal(sp, sp.silver), fmtVal(sp, sp.bronze)],
      result: this.result ? { txt: this.result.txt, medal: this.result.medal, pts: this.result.pts } : null };
  }
  dispose() { try { this.cleanup?.(); } catch (e) {} this.hub?.remove('stations', this); }
}
function toWorldYaw(ent, x, y, z, out = new THREE.Vector3()) {
  const c = Math.cos(ent.yaw), s = Math.sin(ent.yaw);
  return out.set(ent.pos.x + x * c + z * s, ent.pos.y + y, ent.pos.z - x * s + z * c);
}
export { toWorldYaw };

// ------------------------------------------------------------------ timed lanes: sprint, hurdles, relay, swim
export const laneLen = (part, d) => clamp(Math.round(num(part, 'length', d)), 10, 120);
export class RunStation extends AthStation {
  constructor(part, ctx, kind) {
    super(part, ctx, kind);
    this.len = laneLen(part, kind === 'relay' ? 20 : kind === 'swim' ? 25 : 40);
    this.z0 = -this.len / 2; this.z1 = this.len / 2; this.startZ = this.z0 - 1;
    this.readyT = 0; this.setDelay = 1.5; this.pen = 0; this.leg = 0; this.knocks = 0; this.spawned = null;
    this.swim = kind === 'swim'; this.deckY = this.swim ? 1.6 : 0.12;
    this.spec = eventSpec(kind, this.dims());
  }
  dims() { return { len: this.len || laneLen(this.part, 40), n: this.kind === 'hurdles' ? this.nHurdles : 0, legs: this.kind === 'relay' ? this.legs : 0 }; }
  get nHurdles() { return clamp(Math.round(num(this.part, 'hurdles', 6)), 1, 12); }
  get legs() { return clamp(Math.round(num(this.part, 'legs', 4)), 2, 8); }
  zone(l) { return Math.abs(l.x) < 3 && l.z > this.z0 - 4 && l.z < this.z1 + 3 && l.y > -3 && l.y < 6; }
  inStart(l) { return l && Math.abs(l.x) < 1.3 && l.z > this.z0 - 2.4 && l.z < this.z0 + 0.15 && Math.abs(l.y - this.deckY) < 0.6; }
  _spawnExtras(ctx) {
    this.spawned = [];
    const sp = (type, z, x = 0, yawOff = 0, props, scale) => { try { const w = toWorldYaw(this, x, 0.12, z, _a); const e = ctx.spawn(type, { pos: [w.x, w.y, w.z], yawRad: this.yaw + yawOff, props: props || {}, scale }); if (e) this.spawned.push(e); return e; } catch (err) { console.error(err); return null; } };
    if (this.kind === 'hurdles' && ctx.registry?.getDef?.('champ_hurdle')) {
      const n = this.nHurdles, a = this.z0 + this.len * 0.18, b = this.z1 - this.len * 0.12;
      this.hurdles = []; for (let i = 0; i < n; i++) { const h = sp('champ_hurdle', n > 1 ? a + (b - a) * (i / (n - 1)) : (a + b) / 2); if (h) this.hurdles.push(h); }
    }
    if (this.kind === 'relay' && bool(this.part, 'boostPads', true) && ctx.registry?.getDef?.('champ_sprint_strip')) {
      sp('champ_sprint_strip', this.z0 + this.len * 0.35, 0.6, 0, {}, [0.5, 1, 0.6]);
      sp('champ_sprint_strip', this.z1 - this.len * 0.35, -0.6, Math.PI, {}, [0.5, 1, 0.6]);
    }
  }
  cleanup() { for (const e of this.spawned || []) { try { if (e.alive !== false) this.ctx.despawn?.(e); } catch (err) {} } this.spawned = null; }
  _lights(n) { const L = this.refs.lights; if (!L) return; for (let i = 0; i < L.length; i++) L[i].visible = i < n; }
  _batonAt(z) { const b = this.refs.baton; if (b) { b.position.z = z; b.visible = true; } }
  tick(dt, ctx, l) {
    if (!this.spawned) this._spawnExtras(ctx);
    const p = this.player;
    if (this.refs.baton) this.refs.baton.rotation.y += dt * 3;
    switch (this.state) {
      case 'idle': {
        this._lights(0); this.live = '';
        if (this.kind === 'relay') this._batonAt(this.z1 - 0.6);
        if (this.inStart(l) && (p.grounded || this.swim)) {
          this.readyT += dt;
          if (this.readyT > 0.45) { this.set('set'); this.setDelay = rnd(1.3, 2.4); this.say('On your marks...', this.label + ' · stay in the blocks', { t: 1.4 }); sound(ctx, 'ui', { pitch: 0.8 }); this.pen = 0; this.leg = 0; this.knocks = 0; this.lastLegAt = 0; this.splits = []; this.sub = ''; this.tries = []; this.result = null; }
        } else this.readyT = 0;
        break;
      }
      case 'set': {
        this._lights(this.stT > this.setDelay * 0.5 ? 2 : 1);
        this.live = this.stT < this.setDelay * 0.5 ? 'ON YOUR MARKS' : 'SET...';
        if (!this.inStart(l)) { this.say('FALSE START!', 'Back to the blocks', { t: 1.6, cls: 'none' }); sound(ctx, 'empty'); sound(ctx, 'whistle', { pitch: 0.8 }); this.readyT = -0.6; this.set('idle'); break; }
        if (this.stT >= this.setDelay) {
          this.set('run'); this._lights(3); this.say('GO!', '', { t: 0.9, cls: 'go' }); sound(ctx, 'whistle', { pitch: 1.2, volume: 1 }); sound(ctx, 'cannon', { volume: 0.5, pitch: 1.6 });
          burst(ctx, 'sparkle', toWorldYaw(this, 1.4, 2, this.z0 - 0.4, _a).clone(), { count: 8, color: 0x52d06a });
          for (const h of this.hurdles || []) h._athDown = h.down > 0;
        }
        break;
      }
      case 'run': {
        const t = this.stT;
        this.live = (t + this.pen).toFixed(2) + ' s';
        if (!l || Math.abs(l.x) > 6 || l.z < this.z0 - 6 || l.z > this.z1 + 8 || t > Math.max(30, this.spec.zero * 1.6) || p.dead) { this.say('DNF', 'Did not finish: back to the blocks', { t: 1.8, cls: 'none' }); sound(ctx, 'whistle', { pitch: 0.7 }); this.set('idle'); break; }
        if (this.kind === 'hurdles') for (const h of this.hurdles || []) {
          const down = h.down > 0;
          if (down && !h._athDown) { this.pen += 0.3; this.knocks++; this.sub = `${this.knocks} hurdle${this.knocks > 1 ? 's' : ''} down (+${(this.knocks * 0.3).toFixed(1)} s)`; sound(ctx, 'clang', { pitch: 0.9 }); }
          h._athDown = down;
        }
        if (this.kind === 'relay') {
          const out = this.leg % 2 === 0, tz = out ? this.z1 - 0.6 : this.z0 + 0.6;
          this._batonAt(tz);
          if (Math.abs(l.x) < 1.8 && (out ? l.z >= tz - 0.4 : l.z <= tz + 0.4)) {
            const split = t - this.lastLegAt;
            this.lastLegAt = t; this.splits.push(split);
            this.leg++; sound(ctx, 'pickup', { pitch: 1 + this.leg * 0.08 }); burst(ctx, 'sparkle', toWorldYaw(this, 0, 1, tz, _a).clone(), { count: 12 });
            this.sub = `Leg ${Math.min(this.leg + 1, this.legs)} / ${this.legs} · Last ${split.toFixed(2)} s`;
            if (this.leg >= this.legs) { this._fin(t); break; }
          }
          if (!this.sub) this.sub = `Leg 1 / ${this.legs}`;
          break;
        }
        const fz = this.swim ? this.z1 - 0.7 : this.z1;
        if (l.z >= fz && Math.abs(l.x) < 2.2) this._fin(t);
        break;
      }
      case 'done': this._lights(0); if (this.stT > 3.5) this.resetSeries(); break;
    }
  }
  _fin(t) {
    const v = +(t + this.pen).toFixed(2);
    this.tries = [{ v }]; this.live = v.toFixed(2) + ' s';
    burst(this.ctx, 'star', toWorldYaw(this, 0, 1.5, this.z1, _a).clone(), { count: 12 });
    this.finish(v, this.knocks ? `${this.knocks} knocked` : this.splits?.length ? `Best leg ${Math.min(...this.splits).toFixed(2)} s` : '');
  }
}

// ------------------------------------------------------------------ long jump
export const LJ = { runway: 24, pit: 12, board: 0.4, off: 5.8 }; // board front edge at local z = LJ.off
export class LongJumpStation extends AthStation {
  constructor(part, ctx) { super(part, ctx, 'longjump'); this.startZ = LJ.off - 6; this.air = null; this.wasG = true; this.mT = 0; }
  zone(l) { const z = l.z - LJ.off; return Math.abs(l.x) < 3 && z > -LJ.runway - 2 && z < LJ.pit + 1.5 && l.y > -2 && l.y < 8; }
  tick(dt, ctx, l) {
    const p = this.player;
    if (this.state === 'done') { if (this.stT > 4) this.resetSeries(); this.wasG = true; return; }
    if (this.mT > 0 && (this.mT -= dt) <= 0 && this.refs.marker) this.refs.marker.visible = false;
    if (!l) { this.air = null; return; }
    const z = l.z - LJ.off, g = !!p.grounded;
    if (this.wasG && !g && !this.air && Math.abs(l.x) < 2 && z > -3.2 && z < 0.9 && l.y < 1) this.air = { z0: z, foul: z > 0.04 };
    if (this.air && g && !this.wasG) {
      const a = this.air; this.air = null;
      const inPit = z > 0.25 && Math.abs(l.x) < 1.7;
      if (!inPit && z < 0.25) { /* a hop on the runway: no attempt */ }
      else {
        let t;
        if (a.foul) { t = { foul: true, why: 'FOUL' }; this.say('FOUL!', 'You took off past the board', { t: 1.6, cls: 'none' }); sound(ctx, 'whistle', { pitch: 0.75 }); }
        else if (!inPit) { t = { foul: true, why: 'NO MARK' }; this.say('NO MARK', 'Land in the sand pit', { t: 1.6, cls: 'none' }); sound(ctx, 'empty'); }
        else {
          const v = +z.toFixed(2); t = { v };
          this.say(v.toFixed(2) + ' m', a.z0 < -0.6 ? 'Take off closer to the board!' : 'Nice take-off!', { t: 1.6 });
          sound(ctx, 'land', { pitch: 0.8 }); burst(ctx, 'dust', p.pos.clone(), { count: 14, color: 0xf1d28a });
          const m = this.refs.marker; if (m) { m.position.set(l.x, 0, l.z); m.visible = true; this.mT = 5; }
        }
        this.tries.push(t);
        const valid = this.tries.filter((x) => !x.foul).map((x) => x.v), best = valid.length ? Math.max(...valid) : 0;
        this.live = valid.length ? 'Best ' + best.toFixed(2) + ' m' : '';
        this.sub = `Jump ${Math.min(3, this.tries.length + 1)} / 3`;
        if (this.tries.length >= 3) this.finish(best);
      }
    }
    if (this.air && (Math.abs(l.x) > 5 || z > LJ.pit + 4)) this.air = null;
    this.wasG = g;
    if (!this.tries.length && this.state === 'idle') { this.live = ''; this.sub = this.inZone ? 'Jump 1 / 3' : ''; }
  }
}

// ------------------------------------------------------------------ high jump + trampoline vault (bar stations)
export const BAR = { half: 2.1 };
export class BarStation extends AthStation {
  constructor(part, ctx, kind) {
    super(part, ctx, kind);
    this.vault = kind === 'vault';
    this.h0 = clamp(num(part, 'startHeight', this.vault ? 3 : 1), 0.5, 12); this.dh = clamp(num(part, 'step', this.vault ? 0.75 : 0.25), 0.1, 2);
    this.h = this.h0; this.cleared = 0; this.fails = 0; this.prevZ = null; this.fallT = 0; this.chain = 0; this.lastB = -9; this.startZ = -4;
  }
  zone(l) { return Math.abs(l.x) < 5 && l.z > -12 && l.z < 6 && l.y > -2 && l.y < 16; }
  resetSeries() { super.resetSeries(); this.h = this.h0; this.cleared = 0; this.fails = 0; this._bar(); }
  _bar() { const b = this.refs.bar; if (!b) return; b.position.y = this.h; const pg = this.refs.pegs; if (pg) for (const q of pg) q.position.y = this.h - 0.12; }
  onContact(player, c) {
    if (!this.vault || c?.kind !== 'ground' || c.collider?.desc !== this.colliderDescs[0]) return;
    const now = this.t; this.chain = now - this.lastB < 1.5 ? Math.min(3, this.chain + 1) : 0; this.lastB = now;
    const vy = 13 + this.chain * 4;
    try { player.bounce?.(vy); } catch (e) {}
    const pad = this.refs.pad; if (pad) pad.scale.y = 0.4;
    sound(this.ctx, 'spring', { pitch: 0.9 + this.chain * 0.12 }); burst(this.ctx, 'ring', player.pos.clone(), { color: 0x7ad8ff, size: 0.8 + this.chain * 0.3 });
  }
  tick(dt, ctx, l) {
    const pad = this.refs.pad; if (pad && pad.scale.y < 1) pad.scale.y = Math.min(1, pad.scale.y + dt * 4);
    const bar = this.refs.bar;
    if (this.fallT > 0) { this.fallT -= dt; if (bar) { bar.rotation.x = Math.min(1.2, bar.rotation.x + dt * 6); bar.position.y = Math.max(0.6, bar.position.y - dt * 7); } if (this.fallT <= 0) { if (bar) bar.rotation.x = 0; this._bar(); } }
    if (this.state === 'done') { if (this.stT > 4) this.resetSeries(); this.prevZ = null; return; }
    if (this.state === 'idle' && !this.tries.length) { this.live = this.inZone ? `Bar ${this.h.toFixed(2)} m` : ''; this.sub = this.inZone ? 'Try 1 / 3' : ''; }
    if (!l || Math.abs(l.x) > BAR.half + 1.5) { this.prevZ = null; return; }
    const z = l.z;
    if (this.prevZ != null && this.prevZ < 0 && z >= 0 && Math.abs(l.x) < BAR.half + 0.25 && this.fallT <= 0) {
      if (this.state === 'idle') this.set('run');
      if (l.y > this.h + 0.02) {
        this.cleared = this.h; this.tries.push({ v: this.h }); this.fails = 0;
        this.say('CLEARED!', this.h.toFixed(2) + ' m', { t: 1.3, cls: 'go' }); sound(ctx, 'coin', { pitch: 1 + Math.min(0.6, this.h * 0.05) });
        burst(ctx, 'star', toWorldYaw(this, 0, this.h + 0.3, 0, _a).clone(), { count: 12 });
        this.h = +(this.h + this.dh).toFixed(2); this._bar();
        if (this.h > 14) { this.finish(this.cleared); return; }
      } else {
        this.fails++; this.fallT = 1.1; sound(ctx, 'clang', { pitch: 1.2 }); shake(ctx, 0.05, 120);
        this.say('KNOCKED!', `${this.h.toFixed(2)} m · miss ${this.fails} / 3`, { t: 1.3, cls: 'none' });
        if (this.fails >= 3) { this.tries.push({ foul: true, why: 'X ' + this.h.toFixed(2) }); this.finish(this.cleared); return; }
      }
      this.live = `Bar ${this.h.toFixed(2)} m`; this.sub = `Try ${this.fails + 1} / 3` + (this.cleared ? ` · cleared ${this.cleared.toFixed(2)} m` : '');
    }
    this.prevZ = z;
  }
}

// ------------------------------------------------------------------ javelin
export const JAV = { runway: 14, off: 7, sector: 0.35 }; // foul line at local z = JAV.off
export class JavelinStation extends AthStation {
  constructor(part, ctx) { super(part, ctx, 'javelin'); this.fly = null; this.startZ = JAV.off - 6; this.mT = 0; this.gaveT = -9; }
  zone(l) { const z = l.z - JAV.off; return Math.abs(l.x) < 3 && z > -JAV.runway - 1.5 && z < 1.5 && l.y > -2 && l.y < 6; }
  onSpawn(e) {
    if (e.rec?.id !== 'champ_javelin' || !e.fromPlayer || this.state === 'done' || this.fly) return;
    const l = this.playerLocal(); if (!l || !this.zone(l)) return;
    this.fly = { e, foul: l.z - JAV.off > 0.05, last: e.pos.clone(), t: 0 };
    // run-up bonus: the javelin keeps most of your forward running speed
    const p = this.player, v = e.body?.vel;
    if (p && v) { const hs = hyp(v.x, v.z) || 1, along = (p.vel.x * v.x + p.vel.z * v.z) / hs; if (along > 0.5) { const k = (along * 0.75) / hs; v.x += v.x * k; v.z += v.z * k; this.fly.runup = along; } }
    if (this.state === 'idle') this.set('run');
  }
  tick(dt, ctx, l) {
    if (this.mT > 0 && (this.mT -= dt) <= 0 && this.refs.marker) this.refs.marker.visible = false;
    if (this.state === 'done') { if (this.stT > 4) this.resetSeries(); return; }
    if (this.inZone && this.t - this.gaveT > 2 && ctx.equipment?.active !== 'champ_javelin_thrower') { this.gaveT = this.t; this.equip('champ_javelin_thrower'); }
    if (!this.tries.length && !this.fly) { this.live = ''; this.sub = this.inZone ? 'Throw 1 / 3' : ''; }
    const f = this.fly; if (!f) return;
    f.t += dt;
    if (f.e.alive !== false && !f.e._done && f.t < 6) { f.last.copy(f.e.pos); this.live = 'In flight...'; return; }
    this.fly = null;
    const q = toLocal(this, f.last, _l), z = q.z - JAV.off, ang = Math.atan2(q.x, Math.max(0.01, z));
    let t;
    if (f.foul) { t = { foul: true, why: 'FOUL' }; this.say('FOUL!', 'Release before the foul line', { t: 1.6, cls: 'none' }); sound(ctx, 'whistle', { pitch: 0.75 }); }
    else if (z < 1 || Math.abs(ang) > JAV.sector) { t = { foul: true, why: 'OUT' }; this.say('OUT OF SECTOR', 'Throw between the white lines', { t: 1.6, cls: 'none' }); sound(ctx, 'empty'); }
    else {
      t = { v: +z.toFixed(2) }; this.say(z.toFixed(2) + ' m', z > this.spec.gold ? 'What a throw!' : !f.runup ? 'Sprint up the runway as you throw!' : 'Hold Attack longer for more power', { t: 1.6 });
      sound(ctx, 'thrust'); const m = this.refs.marker; if (m) { m.position.set(q.x, 0, q.z); m.visible = true; this.mT = 6; }
    }
    this.tries.push(t);
    const valid = this.tries.filter((x) => !x.foul).map((x) => x.v), best = valid.length ? Math.max(...valid) : 0;
    this.live = valid.length ? 'Best ' + best.toFixed(2) + ' m' : ''; this.sub = `Throw ${Math.min(3, this.tries.length + 1)} / 3`;
    if (this.tries.length >= 3) this.finish(best);
  }
}

// ------------------------------------------------------------------ shot put
export const SHOT = { r: 1.1, sector: 0.45 };
export class ShotStation extends AthStation {
  constructor(part, ctx) { super(part, ctx, 'shotput'); this.shot = null; this.holding = false; this.fly = null; this.retT = 0; this.startZ = 0; this.mT = 0; }
  zone(l) { return hyp(l.x, l.z) < 4 && l.y > -2 && l.y < 5; }
  _rack(ctx) {
    const w = toWorldYaw(this, 0, 0.35, -0.7, _a);
    let s = this.shot;
    if (!s || s.alive === false) {
      s = null; this.shot = null;
      const near = ctx.world?.entitiesInRadius?.(this.pos, 3, (e) => e.isProp && e.rec?.id === 'champ_shot_put' && e.alive !== false && !e._athOwner) || [];
      if (near[0]) s = near[0];
      else if (ctx.registry?.getDef?.('champ_shot_put')) { try { s = ctx.spawn('champ_shot_put', { pos: [w.x, w.y, w.z] }); } catch (e) { s = null; } }
      if (!s) return; s._athOwner = this; this.shot = s;
    }
    if (s.carriedBy) s.carriedBy = null;
    s.pos.copy(w); s.body.vel.set(0, 0, 0); s.body.grounded = false; s.wake?.(); s.lastTouch = null; s.thrownT = 0;
    burst(ctx, 'sparkle', w.clone(), { count: 8 });
  }
  cleanup() { const s = this.shot; if (s && s._athOwner === this) s._athOwner = null; }
  tick(dt, ctx, l) {
    if (this.mT > 0 && (this.mT -= dt) <= 0 && this.refs.marker) this.refs.marker.visible = false;
    if (!this.shot || this.shot.alive === false) { this._rack(ctx); if (!this.shot) return; }
    const s = this.shot, p = this.player;
    if (this.retT > 0 && (this.retT -= dt) <= 0) this._rack(ctx);
    if (this.state === 'done') { if (this.stT > 4) this.resetSeries(); }
    if (!this.tries.length && !this.fly && this.state === 'idle') { this.live = ''; this.sub = this.inZone ? 'Put 1 / 3' : ''; }
    if (p && s.carriedBy === p) { this.holding = true; return; }
    if (this.holding) {
      this.holding = false;
      if (s.thrownT > 1 && l && this.state !== 'done') {
        const foul = hyp(l.x, l.z) > SHOT.r + 0.35;
        // a strong put: speed from the throw charge (carry.js: 0.8..1.35 x the base speed), 38 deg release
        const v = s.body.vel, sp = v.length(), charge = clamp((sp / 3.62 - 1) / 0.6875, 0, 1);
        const yaw = Math.atan2(v.x, v.z) || p?.yaw || 0, put = 8.5 + 7 * charge, up = 0.66;
        v.set(Math.sin(yaw) * Math.cos(up) * put, Math.sin(up) * put, Math.cos(yaw) * Math.cos(up) * put);
        sound(ctx, 'thrust', { pitch: 0.8 }); burst(ctx, 'dust', p.pos.clone(), { count: 6 });
        this.fly = { foul, t: 0, vy: v.y };
        if (this.state === 'idle') this.set('run');
      }
    }
    const f = this.fly; if (!f) return;
    f.t += dt;
    const vy = s.body.vel.y, landed = f.t > 0.08 && ((f.vy < -1 && vy > -0.3) || s.body.grounded) || f.t > 4;
    f.vy = vy;
    if (!landed) { this.live = 'In flight...'; return; }
    this.fly = null; this.retT = 1.6;
    const q = toLocal(this, s.pos, _l), d = hyp(q.x, q.z) - SHOT.r, ang = Math.atan2(q.x, q.z);
    let t;
    if (f.foul) { t = { foul: true, why: 'FOUL' }; this.say('FOUL!', 'Throw from inside the circle', { t: 1.6, cls: 'none' }); sound(ctx, 'whistle', { pitch: 0.75 }); }
    else if (d < 0.3 || Math.abs(ang) > SHOT.sector || q.z < 0) { t = { foul: true, why: 'OUT' }; this.say('OUT OF SECTOR', 'Put it forward between the lines', { t: 1.6, cls: 'none' }); sound(ctx, 'empty'); }
    else {
      t = { v: +d.toFixed(2) }; this.say(d.toFixed(2) + ' m', d > this.spec.silver ? 'Mighty put!' : 'Hold Attack longer for power', { t: 1.6 });
      sound(ctx, 'pound', { pitch: 1.1 }); shake(ctx, 0.08, 120); burst(ctx, 'dust', s.pos.clone(), { count: 14 });
      const m = this.refs.marker; if (m) { m.position.set(q.x, 0, q.z); m.visible = true; this.mT = 5; }
    }
    this.tries.push(t);
    const valid = this.tries.filter((x) => !x.foul).map((x) => x.v), best = valid.length ? Math.max(...valid) : 0;
    this.live = valid.length ? 'Best ' + best.toFixed(2) + ' m' : ''; this.sub = `Put ${Math.min(3, this.tries.length + 1)} / 3`;
    if (this.tries.length >= 3) this.finish(best);
  }
}

// ------------------------------------------------------------------ archery
// targets: local z (from the part origin), face centre height, multiplier. Heights match the bow's arc at a light / half / full draw.
export const ARCH = { line: -12, targets: [{ x: -2.6, z: -4, y: 1.4, mult: 1 }, { x: 0.2, z: 2, y: 2.7, mult: 2 }, { x: 3, z: 8, y: 4.7, mult: 3 }], r: 1.2, arrows: 6 };
export class ArcheryStation extends AthStation {
  constructor(part, ctx) { super(part, ctx, 'archery'); this.arrows = []; this.score = 0; this.startZ = ARCH.line - 1; this.gaveT = -9; }
  zone(l) { return Math.abs(l.x) < 3 && l.z > ARCH.line - 2.5 && l.z < ARCH.line + 0.6 && l.y > -2 && l.y < 5; }
  resetSeries() { super.resetSeries(); this.arrows = []; this.score = 0; }
  onSpawn(e) {
    if (e.rec?.id !== 'champ_arrow' || !e.fromPlayer || this.state === 'done' || !this.inZone || this.arrows.length >= ARCH.arrows) return;
    this.arrows.push({ e, t: 0, done: false, pts: 0 }); if (this.state === 'idle') { this.set('run'); this.score = 0; }
  }
  // called by the projectile system when an arrow (or anything) hits one of our solid colliders
  onProjectileHit(proj, info) {
    if (proj?.rec?.id !== 'champ_arrow') return false;
    const q = toLocal(this, info.point, _l), ctx = this.ctx;
    const rec = this.arrows.find((a) => a.e === proj);
    let best = null; for (const t of ARCH.targets) if (Math.abs(q.z - t.z) < 0.7 && Math.abs(q.x - t.x) < 2) best = t;
    let pts = 0;
    if (best) {
      const r = Math.hypot(q.x - best.x, q.y - best.y), R = ARCH.r;
      const ring = r < R * 0.17 ? 10 : r < R * 0.38 ? 8 : r < R * 0.6 ? 6 : r < R * 0.8 ? 4 : r <= R * 1.02 ? 2 : 0;
      pts = ring * best.mult;
      if (pts) {
        sound(ctx, ring === 10 ? 'star' : 'coin', { pitch: 0.9 + ring * 0.04 }); burst(ctx, ring === 10 ? 'star' : 'sparkle', info.point.clone(), { count: ring === 10 ? 16 : 8 });
        this.say(ring === 10 ? 'BULLSEYE!' : `+${pts}`, best.mult > 1 ? `${ring} x${best.mult}` : `${ring} ring`, { t: 1.1, cls: ring === 10 ? 'gold' : 'go' });
      }
    }
    if (rec && !rec.done && rec.e.fromPlayer) { rec.done = true; rec.pts = pts; this.score += pts; }
    return true;
  }
  tick(dt, ctx) {
    if (this.state === 'done') { if (this.stT > 4) this.resetSeries(); return; }
    if (this.inZone && this.t - this.gaveT > 2 && ctx.equipment?.active !== 'champ_archery_bow') { this.gaveT = this.t; this.equip('champ_archery_bow'); }
    for (const a of this.arrows) { a.t += dt; if (!a.done && (a.e.alive === false || a.e._done || a.e.stuckT > 0 || a.t > 4)) { a.done = true; } }
    const n = this.arrows.length;
    this.live = n ? `${this.score} pts` : ''; this.sub = n || this.inZone ? `Arrow ${Math.min(ARCH.arrows, n + 1)} / ${ARCH.arrows}` : '';
    this.tries = this.arrows.filter((a) => a.done).map((a) => (a.pts ? { v: a.pts } : { foul: true, why: 'miss' }));
    if (n >= ARCH.arrows && this.arrows.every((a) => a.done)) this.finish(this.score);
  }
}

// ------------------------------------------------------------------ decathlon controller
export class DecathlonController extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.isDecathlon = true;
    this.hub = athHub(ctx); this.run = new Decathlon(this, ctx); this.hub.add('decas', this);
  }
  step(dt) { const f = this.refs.flag; if (f) f.rotation.y = Math.sin(this.t * 2.5) * 0.3; const m = this.refs.medal; if (m) m.rotation.y += dt * 1.5; }
  dispose() { this.hub?.remove('decas', this); }
}
const KIND_ORDER = Object.fromEntries(EVENT_KINDS.map((k, i) => [k, i]));
export class Decathlon {
  constructor(ent, ctx) {
    this.ent = ent; this.ctx = ctx; this.state = 'idle'; this.list = []; this.idx = 0; this.rows = []; this.padT = 0; this.overT = 0; this.total = 0;
    this.radius = clamp(num(ent.part, 'radius', 160), 10, 400); this.winLevel = bool(ent.part, 'winLevel', false); this.winChannel = str(ent.part, 'winChannel', '');
  }
  get hub() { return this.ent.hub; }
  get current() { return this.state === 'run' ? this.list[this.idx] || null : null; }
  onPad() { const p = this.ctx.player; if (!p?.pos || p.dead) return false; const l = toLocal(this.ent, p.pos, _l); return Math.abs(l.x) < 2.2 && l.z > -0.2 && l.z < 3.2 && l.y > -0.5 && l.y < 2; }
  start() {
    const c = this.ent.pos, R = this.radius;
    const st = this.hub.stations.filter((s) => s.alive !== false && s.pos.distanceTo(c) <= R);
    st.sort((a, b) => ((a.order > 0 ? a.order : 99) - (b.order > 0 ? b.order : 99)) || (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) || (a.pos.distanceTo(c) - b.pos.distanceTo(c)));
    if (!st.length) { this.hub.say('No events nearby', 'Place athletics stations around the controller', { t: 2.4 }); return; }
    this.list = st; this.idx = 0; this.total = 0; this.state = 'run'; this.padArm = false; this.padT = 0; this._later = null;
    this.rows = st.map((s) => ({ label: s.label, kind: s.kind, txt: '', medal: null, pts: 0 }));
    for (const s of st) if (s.state !== 'set' && s.state !== 'run' || s.kind === 'highjump' || s.kind === 'vault' || s.kind === 'archery') s.resetSeries();
    this.hub.say('DECATHLON!', `${st.length} events · follow the golden beacon`, { t: 3, big: true, cls: 'gold' });
    sound(this.ctx, 'whistle', { volume: 1 }); sound(this.ctx, 'cheer', { volume: 0.6 });
    burst(this.ctx, 'confetti', this.ent.pos.clone().setY(this.ent.pos.y + 3), { count: 40 });
    this.store.deca.runs = (this.store.deca.runs | 0) + 1; this.hub.kept.save();
    try { this.ctx.events?.emit?.('athletics', { kind: 'decathlon', state: 'start', events: st.length }); } catch (e) {}
  }
  get store() { return this.hub.store; }
  onResult(st, r) {
    if (this.state !== 'run' || this.list[this.idx] !== st) return;
    const row = this.rows[this.idx]; row.txt = r.txt; row.medal = r.medal; row.pts = r.pts; this.total += r.pts;
    this._next();
  }
  _next() {
    this.idx++;
    if (this.idx >= this.list.length) return this._over();
    const nx = this.list[this.idx]; if (nx.state === 'done' || nx.state === 'idle') nx.resetSeries?.();
    setTimeout0(this, () => this.hub.say(`Event ${this.idx + 1} / ${this.list.length}: ${nx.label}`, 'Follow the golden beacon', { t: 2.6 }));
  }
  _over() {
    const n = this.list.length, medal = decaMedal(this.total, n), D = this.store.deca, newBest = this.total > (D.best | 0);
    if (newBest) D.best = this.total;
    if (medal && (MEDAL_RANK[medal] || 0) > (MEDAL_RANK[D.medal] || 0)) D.medal = medal;
    this.hub.kept.save();
    this.state = 'over'; this.overT = 0; this.medal = medal; this.newBest = newBest;
    setTimeout0(this, () => this.hub.say(medal ? `DECATHLON ${medal.toUpperCase()}!` : 'DECATHLON DONE', `${this.total} points` + (newBest ? ' · NEW BEST!' : ''), { t: 5, big: true, cls: medal || 'none' }));
    const ctx = this.ctx; burst(ctx, 'confetti', this.ent.pos.clone().setY(this.ent.pos.y + 4), { count: 100 }); sound(ctx, 'cheer'); sound(ctx, 'win');
    try { ctx.events?.emit?.('athletics', { kind: 'decathlon', state: 'over', total: this.total, medal, best: newBest }); } catch (e) {}
    if (medal && this.winChannel) { try { ctx.signals?.set?.(this.winChannel, true); } catch (e) {} }
  }
  update(dt) {
    if (this._later && (this._later.t -= dt) <= 0) { const f = this._later.f; this._later = null; f(); }
    const pad = this.onPad();
    if (this.state === 'idle') { if (pad) { this.padT += dt; if (this.padT > 0.5) { this.padT = 0; this.start(); } } else this.padT = 0; return; }
    if (this.state === 'run') {
      const cur = this.current;
      if (!cur || cur.alive === false) { this.rows[this.idx].txt = 'skipped'; this._next(); return; }
      if (pad) { if (this.padArm) { this.padT += dt; if (this.padT > 2) { this.padArm = false; this.padT = 0; this.rows[this.idx].txt = 'skipped'; this.hub.say('Event skipped', '0 points', { t: 1.5, cls: 'none' }); this._next(); } } }
      else { this.padArm = true; this.padT = 0; }
      return;
    }
    if (this.state === 'over') {
      this.overT += dt;
      if (this.medal && this.winLevel && this.overT > 4 && !this._won) { this._won = true; try { this.ctx.game?.win?.({ force: true }); } catch (e) { console.error(e); } }
      if (this.overT > 12 && !pad) this.state = 'idle';
    }
  }
  hud() {
    const n = this.list.length;
    return { state: this.state, idx: this.idx, n, total: this.total, best: this.store.deca.best | 0, medal: this.state === 'over' ? this.medal : null,
      goal: { gold: DECA_MEDAL.gold * n, silver: DECA_MEDAL.silver * n, bronze: DECA_MEDAL.bronze * n }, rows: this.rows.map((r, i) => ({ ...r, cur: this.state === 'run' && i === this.idx })) };
  }
}
function setTimeout0(o, f, t = 3.4) { o._later = { f, t }; } // run a little later (after the station's own result banner)

// ======================================================================== BAT-AND-BASE
export const BASES = ['home', 'first', 'second', 'third'];
export const BNB = { path: 12, mound: 8.5, fence: 34, zoneHalf: 0.45, zoneLo: 0.45, zoneHi: 1.35, touch: 1.15 };
// fielder spots in diamond coords (a = toward 2nd base, l = toward 1st base side)
export const ROLES = ['P', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF'];
export const ROLE_SPOT = { P: [8.5, 0], '1B': [9.6, 7.4], '2B': [14.8, 4], SS: [14.8, -4], '3B': [9.6, -7.4], LF: [24, -11.5], CF: [27.5, 0], RF: [24, 11.5] };
export const ROLE_LABEL = { P: 'Pitcher', '1B': 'First Base', '2B': 'Second Base', SS: 'Shortstop', '3B': 'Third Base', LF: 'Left Field', CF: 'Center Field', RF: 'Right Field' };
const COVER = { 1: ['1B', '2B', 'P'], 2: ['2B', 'SS', 'CF'], 3: ['3B', 'SS', 'LF'], 4: ['P', '3B', '1B'] };

export class BasePlate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isBasePlate = true; this.base = str(part, 'base', 'home', BASES); this.lit = false; this.hub = athHub(ctx); this.hub.add('plates', this); }
  step(dt) { const g = this.refs.lit; if (g) { g.visible = this.lit; if (this.lit) { const s = 1 + 0.18 * Math.sin(this.t * 8); g.scale.set(s, 1, s); } } }
  dispose() { this.hub?.remove('plates', this); }
}
export class BnbController extends Mech {
  constructor(part, ctx) { super(part, ctx); this.alwaysActive = true; this.hub = athHub(ctx); this.game = new BnbGame(this, ctx); this.hub.add('games', this); }
  step(dt) { const f = this.refs.flag; if (f) f.rotation.y = Math.sin(this.t * 2) * 0.3; }
  dispose() { try { this.game?.dispose(); } catch (e) {} this.hub?.remove('games', this); }
}

export function fielderMesh(kit, { team = 'blue', num = 5, role = 'CF' } = {}) {
  const m = teamPlayerMesh(kit, { team, role: 'striker', sport: 'auto', num });
  const head = m.getObjectByName('head');
  if (head) { const cap = kit.sphere(0.29, team === 'blue' ? 0x2f6fe6 : 0xe8552f); cap.scale.set(1, 0.6, 1); cap.position.y = 0.2; head.add(cap); const bill = kit.box(0.34, 0.05, 0.26, team === 'blue' ? 0x1f2a55 : 0xffffff); bill.position.set(0, 0.32, 0.26); head.add(bill); }
  const armL = m.getObjectByName('armL');
  if (armL && team === 'blue') { const glove = kit.blob(0.14, 0x9a5b2a, undefined, 1, 1.15, 0.7); glove.position.set(0, -0.62, 0.02); armL.add(glove); }
  if (role === 'P') { const armR = m.getObjectByName('armR'); if (armR) { const wb = kit.cyl(0.085, 0.085, 0.06, 0xffffff, 10); wb.position.y = -0.4; armR.add(wb); } }
  return m;
}

export class BnbFielder extends Actor {
  constructor(part, ctx, role) {
    super(part, ctx, { radius: 0.42, height: 1.65, hp: Infinity, stompable: false, contactDamage: 0, gravity: 40 });
    this.isBnbFielder = true; this.alwaysActive = true; this.friendly = true;
    this.role = ROLES.includes(role) ? role : str(part, 'position', 'CF', ROLES);
    this.skill = clamp(num(part, 'skill', 3), 1, 5);
    this.spot = this.pos.clone(); this.goal = null; this.look = null; this.speedMul = 1; this.vx = 0; this.vz = 0; this.stride = Math.random() * 6;
    this.throwA = 0; this.celebT = 0; this.windT = 0; this.game = null;
    const o = this.object3D, n = (k) => o.getObjectByName(k);
    this.rig = { body: n('body'), legL: n('legL'), legR: n('legR'), armL: n('armL'), armR: n('armR') };
    this.body.stepHeight = 0.4;
    this.hub = athHub(ctx); this.hub.add('fielders', this);
  }
  get speed() { return (4.6 + this.skill * 0.45) * this.speedMul; }
  hand(out) { return out.set(this.pos.x + Math.sin(this.yaw) * 0.3 + Math.cos(this.yaw) * 0.35, this.pos.y + 1.2, this.pos.z + Math.cos(this.yaw) * 0.3 - Math.sin(this.yaw) * 0.35); }
  think(dt) {
    if (this.throwA > 0) this.throwA -= dt; if (this.celebT > 0) this.celebT -= dt;
    const tgt = this.goal || this.spot, b = this.body;
    const dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z, d = hyp(dx, dz), sp = this.speed;
    const want = d > 0.15 ? Math.min(sp, d * 4) : 0;
    const acc = (b.grounded ? 32 : 8) * dt;
    this.vx = approach(this.vx, d > 1e-3 ? (dx / d) * want : 0, acc); this.vz = approach(this.vz, d > 1e-3 ? (dz / d) * want : 0, acc);
    b.vel.x = this.vx; b.vel.z = this.vz;
    if (Math.hypot(this.vx, this.vz) > 1.2) this.yaw = angleApproach(this.yaw, Math.atan2(this.vx, this.vz), 10 * dt);
    else if (this.look) this.yaw = angleApproach(this.yaw, Math.atan2(this.look.x - this.pos.x, this.look.z - this.pos.z), 8 * dt);
  }
  onHit() { return false; }
  onPlayerContact(player, c) { if (c?.kind === 'stomp') player.bounce?.(9); }
  update(dt, ctx = this.ctx) {
    super.update(dt, ctx);
    const r = this.rig, sp = Math.hypot(this.vx, this.vz); this.stride += sp * dt * 1.5;
    const sw = Math.sin(this.stride * 1.4) * Math.min(1, sp * 0.16), cel = this.celebT > 0, hold = this.game?.holder === this;
    const wind = this.windT > 0 ? 1 : 0, k = this.throwA > 0 ? Math.sin((this.throwA / 0.3) * Math.PI) : 0;
    if (r.legL) r.legL.rotation.x = sw; if (r.legR) r.legR.rotation.x = -sw;
    if (r.armL) { r.armL.rotation.z = cel ? -2.6 : -0.15; r.armL.rotation.x = cel ? 0 : hold ? -0.6 : -sw * 0.8 - (this.game?.ballNear?.(this) ? 1.3 : 0); }
    if (r.armR) { r.armR.rotation.z = cel ? 2.6 : 0.15; r.armR.rotation.x = cel ? 0 : wind ? -2.8 : k ? -2.6 + k * 3.2 : sw * 0.8; }
    if (r.body) r.body.position.y = cel && this.body.grounded ? Math.abs(Math.sin((this.ctx.time || 0) * 10)) * 0.25 : Math.abs(Math.sin(this.stride * 1.4)) * Math.min(0.08, sp * 0.012);
  }
  dispose() { if (this.game?.holder === this) this.game.holder = null; this.hub?.remove('fielders', this); }
}

export class BnbGame {
  constructor(ctrl, ctx) {
    this.ctrl = ctrl; this.ctx = ctx; this.hub = ctrl.hub; this.disposed = false;
    const P = ctrl.part;
    this.innings = clamp(Math.round(num(P, 'innings', 3)), 1, 9); this.skill = clamp(num(P, 'skill', 3), 1, 5);
    this.fence = clamp(num(P, 'fence', BNB.fence), 15, 120); this.winLevel = bool(P, 'winLevel', false); this.winChannel = str(P, 'winChannel', '');
    this.H = null; this.F = new THREE.Vector3(0, 0, 1); this.L = new THREE.Vector3(1, 0, 0); this.plateY = 0;
    this.state = 'idle'; this.stT = 0; this.t = 0; this.ready = false; this.ghosts = []; this.zoneObj = null; this.holder = null; this.ball = null;
    this.resetGame();
  }
  resetGame() {
    this.inning = 1; this.half = 'top'; this.runs = { you: 0, rival: 0 }; this.line = { you: [], rival: [] };
    this.balls = 0; this.strikes = 0; this.outs = 0; this.bases = [false, false, false]; this.hits = 0; this.result = null;
    this.clearGhosts();
  }
  get busy() { return this.state !== 'idle' && this.state !== 'over'; }
  // ---- setup
  setup() {
    const ctx = this.ctx, hub = this.hub, c = this.ctrl.pos;
    const near = hub.plates.filter((p) => p.alive !== false && p.pos.distanceTo(c) < 90);
    let home = near.filter((p) => p.base === 'home').sort((a, b) => a.pos.distanceTo(c) - b.pos.distanceTo(c))[0];
    if (!home) {
      const w = toWorldYaw(this.ctrl, 0, 0, 6, _a);
      try { home = ctx.spawn('base_plate', { pos: [w.x, w.y, w.z], yawRad: this.ctrl.yaw, props: { base: 'home' } }); } catch (e) { home = null; }
      if (!home) return false;
    }
    this.home = home; this.H = home.pos.clone(); this.plateY = home.pos.y;
    const pick = (name) => near.filter((p) => p.base === name).sort((a, b) => a.pos.distanceTo(home.pos) - b.pos.distanceTo(home.pos))[0] || null;
    let second = pick('second');
    if (second) { this.F.set(second.pos.x - this.H.x, 0, second.pos.z - this.H.z).normalize(); }
    else this.F.set(Math.sin(home.yaw), 0, Math.cos(home.yaw));
    const first0 = pick('first');
    // L points toward first base (fallback: the right-hand side of F)
    this.L.set(-this.F.z, 0, this.F.x); if (first0) { const d = _a.set(first0.pos.x - this.H.x, 0, first0.pos.z - this.H.z); if (d.dot(this.L) < 0) this.L.negate(); } else this.L.negate();
    const s = BNB.path / Math.SQRT2, spots = { first: [s, s], second: [2 * s, 0], third: [s, -s] };
    this.plates = [home];
    for (const name of ['first', 'second', 'third']) {
      let pl = pick(name);
      if (!pl) { const [a, l] = spots[name], w = this.at(a, l, _a); try { pl = ctx.spawn('base_plate', { pos: [w.x, this.plateY, w.z], yawRad: Math.atan2(this.F.x, this.F.z), props: { base: name } }); } catch (e) { pl = null; } }
      this.plates.push(pl);
    }
    if (this.plates.some((p) => !p)) return false;
    // fielders
    const fl = hub.fielders.filter((f) => f.alive !== false && f.pos.distanceTo(this.H) < 70);
    this.fielders = [];
    for (const role of ROLES) {
      let f = fl.find((x) => x.role === role && !this.fielders.includes(x));
      if (!f && ctx.registry?.getDef?.(role === 'P' ? 'bnb_pitcher' : 'bnb_fielder')) {
        const [a, l] = ROLE_SPOT[role], w = this.at(a, l, _a);
        try { f = ctx.spawn(role === 'P' ? 'bnb_pitcher' : 'bnb_fielder', { pos: [w.x, this.plateY + 0.05, w.z], yawRad: Math.atan2(-this.F.x, -this.F.z), props: { position: role, skill: this.skill } }); } catch (e) { f = null; }
      }
      if (f) { f.game = this; f.role = role; this.fielders.push(f); }
    }
    this.pitcher = this.fielders.find((f) => f.role === 'P') || null;
    if (!this.pitcher) return false;
    // ball
    const balls = ctx.world?.entitiesInRadius?.(this.H, 45, (e) => e.isProp && e.rec?.id === 'champ_baseball' && e.alive !== false) || [];
    let b = balls[0];
    if (!b && ctx.registry?.getDef?.('champ_baseball')) { try { b = ctx.spawn('champ_baseball', { pos: [this.H.x, this.plateY + 1, this.H.z] }); } catch (e) { b = null; } }
    if (!b) return false;
    this.setBall(b);
    this.ready = true; return true;
  }
  setBall(b) {
    if (this.ball && this.ball !== b) this.releaseBall();
    this.ball = b; this._orig = { carry: b.carryable, kick: b.kickable }; b.carryable = false; b.kickable = false; b._bnb = this;
  }
  releaseBall() { const b = this.ball; if (!b) return; if (this._orig) { b.carryable = this._orig.carry; b.kickable = this._orig.kick; } if (b.carriedBy && b.carriedBy !== this.ctx.player) b.carriedBy = null; b._bnb = null; }
  at(a, l, out = new THREE.Vector3()) { return out.set(this.H.x + this.F.x * a + this.L.x * l, this.plateY, this.H.z + this.F.z * a + this.L.z * l); }
  coords(p, out = { a: 0, l: 0 }) { const dx = p.x - this.H.x, dz = p.z - this.H.z; out.a = dx * this.F.x + dz * this.F.z; out.l = dx * this.L.x + dz * this.L.z; return out; }
  basePos(i, out = new THREE.Vector3()) { const pl = this.plates[i % 4]; return out.copy(pl.pos); }
  onBase(p) { for (let i = 0; i < 4; i++) { const b = this.plates[i]; if (!b) continue; if (hyp(p.x - b.pos.x, p.z - b.pos.z) < BNB.touch && Math.abs(p.y - b.pos.y) < 1.4) return i; } return -1; }
  role(r) { return this.fielders.find((f) => f.role === r && f.alive !== false) || null; }
  ballNear(f) { const b = this.ball; return !!(b && this.state === 'live' && !this.holder && f === this.chaser && b.pos.distanceTo(f.pos) < 4); }
  say(t, s, o) { this.hub.say(t, s, o); }
  set(s) { this.state = s; this.stT = 0; }
  // ---- ball holding
  hold(f) {
    const b = this.ball; if (!b) return;
    this.holder = f; b.carriedBy = f; b.body.vel.set(0, 0, 0); this.thrown = null;
  }
  _carry() { const b = this.ball, f = this.holder; if (!b || !f) return; f.hand(b.pos); b.body.vel.set(0, 0, 0); b.carriedBy = f; }
  freeBall() { const b = this.ball; if (b && b.carriedBy && b.carriedBy !== this.ctx.player) b.carriedBy = null; this.holder = null; b?.wake?.(); if (b) { b.sleepT = 0; b.body.grounded = false; } }
  ballToPitcher() { const p = this.pitcher; if (!p) return; this.hold(p); this._carry(); burst(this.ctx, 'sparkle', this.ball.pos.clone(), { count: 6 }); }
  // ---- update
  update(dt) {
    if (this.disposed) return;
    this.t += dt; this.stT += dt;
    const ctx = this.ctx, p = ctx.player;
    if (!this.ready) { if (this.t > 0.2 && !this._triedSetup) { this._triedSetup = true; try { this.setup(); } catch (e) { console.error('[bat-and-base setup]', e); } } return; }
    if (!this.ball || this.ball.alive === false) { this.ready = false; this._triedSetup = false; this.holder = null; return; }
    if (this.holder && this.holder.alive === false) this.holder = null;
    if (this.holder) this._carry();
    this._ghostStep(dt);
    this._zone();
    for (const pl of this.plates) if (pl) pl.lit = false;
    const pp = p?.pos && !p.dead ? p.pos : null;
    switch (this.state) {
      case 'idle': {
        this._fieldersHome(); if (!this.holder) this.ballToPitcher();
        if (pp && hyp(pp.x - this.H.x, pp.z - this.H.z) < 3.5) this.startGame();
        break;
      }
      case 'atbat': this._atbat(dt, pp); break;
      case 'windup': this._windup(dt); break;
      case 'pitch': this._pitch(dt, pp); break;
      case 'live': this._live(dt, pp); break;
      case 'dead': if (this.stT > (this.deadT ?? 1.6)) this._afterPlay(); break;
      case 'advance': if (!this.ghosts.some((g) => g.path)) { this.set('atbat'); } break;
      case 'rival': this._rival(dt); break;
      case 'over': this._fieldersHome(); if (this.stT > 4 && this.result?.won && this.winLevel && !this._won) { this._won = true; try { ctx.game?.win?.({ force: true }); } catch (e) { console.error(e); } } if (this.stT > 9) { this.resetGame(); this.set('idle'); } break;
    }
  }
  startGame() {
    this.resetGame(); this.set('atbat');
    this.say('PLAY BALL!', `${this.innings} inning${this.innings > 1 ? 's' : ''} · you bat first`, { t: 2.4, big: true, cls: 'go' });
    sound(this.ctx, 'whistle', { volume: 1 }); sound(this.ctx, 'cheer', { volume: 0.5 });
    const eq = this.ctx.equipment;
    try { if (eq && !eq.has?.('champ_baseball_bat') && !eq.has?.('base_club')) eq.give('champ_baseball_bat'); else if (eq?.has?.('champ_baseball_bat') && eq.active !== 'champ_baseball_bat') eq.give('champ_baseball_bat'); } catch (e) {}
    this.store.bnb.games = (this.store.bnb.games | 0) + 1; this.hub.kept.save();
    try { this.ctx.events?.emit?.('athletics', { kind: 'bnb', state: 'start' }); } catch (e) {}
  }
  get store() { return this.hub.store; }
  _fieldersHome() { for (const f of this.fielders) { if (f.alive === false) continue; f.goal = null; f.speedMul = 0.7; f.look = this.H; } }
  _inBox(pp) { return pp && hyp(pp.x - this.H.x, pp.z - this.H.z) < 3.2 && Math.abs(pp.y - this.plateY) < 1.5; }
  _atbat(dt, pp) {
    this._fieldersHome(); if (this.holder !== this.pitcher) this.ballToPitcher();
    this.plates[0].lit = !this._inBox(pp);
    if (this._inBox(pp) && this.stT > 1.3) { this.set('windup'); this.windT = rnd(0.7, 1.3) - this.skill * 0.06; if (this.pitcher) this.pitcher.windT = this.windT; }
  }
  _windup() {
    const P = this.pitcher; if (P) P.look = this.H;
    if (this.stT < this.windT) return;
    if (P) { P.windT = 0; P.throwA = 0.3; }
    // pick the pitch: strikes more often for skilled pitchers; pitch speed by skill
    const sk = this.skill, strike = Math.random() < 0.55 + sk * 0.04, kinds = ['fast', 'fast', 'lob', 'curve'], kind = kinds[Math.floor(Math.random() * (sk >= 3 ? 4 : 3))];
    let l, h;
    if (strike) { l = rnd(-0.38, 0.38); h = rnd(BNB.zoneLo + 0.08, BNB.zoneHi - 0.08); }
    else if (Math.random() < 0.6) { l = (Math.random() < 0.5 ? -1 : 1) * rnd(0.75, 1.25); h = rnd(0.5, 1.4); }
    else { l = rnd(-0.5, 0.5); h = Math.random() < 0.5 ? rnd(0.0, 0.25) : rnd(1.65, 2.0); }
    const curve = kind === 'curve' ? (Math.random() < 0.5 ? -1 : 1) * rnd(3, 5) : 0;
    const from = P ? P.hand(_a) : this.at(BNB.mound, 0, _a).setY(this.plateY + 1.6);
    const tgt = this.at(-0.2, l, _b).setY(this.plateY + h);
    // compensate the curve's sideways drift (aim the other way by ~0.5 a t^2)
    const apex = kind === 'lob' ? rnd(1.6, 2.2) : kind === 'curve' ? 0.55 : 0.18 + (5 - sk) * 0.09;
    const g = 30 * (this.ball.rec?.gravityScale ?? 1) * (this.ctx.gravityScale ?? 1);
    ballisticVel(from, tgt, apex, g, _v);
    const T = from.distanceTo(tgt) / Math.max(1, hyp(_v.x, _v.z));
    if (curve) { tgt.addScaledVector(this.L, -0.5 * curve * T * T); ballisticVel(from, tgt, apex, g, _v); }
    this.freeBall(); const b = this.ball; b.pos.copy(from); b.body.vel.copy(_v); b.lastTouch = 'bnb'; b.thrownT = 0;
    this.pitch = { kind, curve, swung: false, swingT: 0, crossed: null, strike, t: 0, prevVy: _v.y };
    this.set('pitch'); sound(this.ctx, 'swing', { pos: from, pitch: 1.2 }); sound(this.ctx, 'whoosh', { pos: from, pitch: 1.4, volume: 0.5 });
  }
  _pitch(dt, pp) {
    const ctx = this.ctx, b = this.ball, pc = this.pitch, p = ctx.player;
    pc.t += dt;
    if (pc.curve) b.body.vel.addScaledVector(this.L, pc.curve * dt);
    if (strikeBtn(ctx.input)?.pressed && !pc.swung && pp) { pc.swung = true; pc.swingT = 0.24; try { p.model?.swingAnim?.({ anim: 'slashR', dur: 0.3, active: [0.02, 0.15], color: 0xc98a4b }); } catch (e) {} sound(ctx, 'swing', { pos: pp, pitch: 0.9 }); }
    const q = this.coords(b.pos, _q), hy = b.pos.y - this.plateY;
    const reachable = pp && hyp(pp.x - this.H.x, pp.z - this.H.z) < 2.9 && q.a > -1.1 && q.a < 2.4 && Math.abs(q.l) < 1.35 && hy > -0.2 && hy < 2.3;
    // contact: inside the swing window, or the bat's own swing touched the ball
    if ((reachable && pc.swingT > 0) || (b.lastTouch === 'player' && pc.swung)) { this._hit(q.a); return; }
    if (pc.swingT > 0) pc.swingT -= dt;
    // a pitch that hits the batter
    if (pp && !pc.swung && b.pos.distanceTo(_c.set(pp.x, pp.y + 0.9, pp.z)) < 0.6 && q.a > -0.5) { this.say('HIT BY PITCH!', 'Take your base', { t: 1.6 }); sound(ctx, 'bonk'); return this._walk(); }
    if (q.a <= 0 && !pc.crossed) pc.crossed = { l: q.l, h: hy };
    const vy = b.body.vel.y, bounced = pc.prevVy < -1 && vy > -0.2; pc.prevVy = vy;
    if (q.a < -2.2 || bounced && q.a < 0.5 || pc.t > 3) {
      const cr = pc.crossed, inZone = !!cr && Math.abs(cr.l) <= BNB.zoneHalf + 0.12 && cr.h >= BNB.zoneLo - 0.12 && cr.h <= BNB.zoneHi + 0.12;
      if (pc.swung) this._strike('SWING AND A MISS!');
      else if (inZone) this._strike('STRIKE!');
      else this._ball();
    }
  }
  _hit(a) {
    const ctx = this.ctx, b = this.ball, p = ctx.player;
    // timing: ideal contact ~0.6 m in front of the plate. Early (a big) pulls to left field, late goes the other way.
    const err = a - 0.6, q = clamp(1 - Math.abs(err) / 1.5, 0, 1) * rnd(0.85, 1.08);
    let ang = clamp(-err * 0.75, -0.95, 0.95) + gauss() * 0.16; // radians; + = toward first base (right field)
    // aim a bit with your facing
    if (p) { const fa = Math.atan2(Math.sin(p.yaw) * this.L.x + Math.cos(p.yaw) * this.L.z, Math.sin(p.yaw) * this.F.x + Math.cos(p.yaw) * this.F.z); if (Math.abs(fa) < 1.2) ang += clamp(fa, -0.6, 0.6) * 0.3; }
    let speed, elev;
    if (q < 0.3) { speed = 13 + q * 20; elev = rnd(-0.12, 0.1); }
    else if (q < 0.72) { speed = 18 + q * 16; elev = rnd(0.12, 0.42); }
    else { speed = 21 + q * 15; elev = rnd(0.36, 0.6); }
    const h = Math.cos(elev) * speed, dir = _a.copy(this.F).multiplyScalar(Math.cos(ang)).addScaledVector(this.L, Math.sin(ang));
    this.freeBall(); b.body.vel.set(dir.x * h, Math.sin(elev) * speed, dir.z * h); b.lastTouch = 'bnb'; b.thrownT = 0; b.body.grounded = false;
    sound(ctx, 'kick', { pos: b.pos, pitch: 1.5 + q * 0.3, volume: 1 }); sound(ctx, 'clang', { pos: b.pos, pitch: 1.7, volume: 0.6 });
    burst(ctx, 'star', b.pos.clone(), { count: 6 + Math.round(q * 10) }); if (q > 0.75) { shake(ctx, 0.12, 150); try { ctx.hitstop?.(0.05); } catch (e) {} }
    const fair = Math.abs(ang) <= Math.PI / 4 - 0.02;
    if (!fair) { this.say('FOUL BALL', this.strikes < 2 ? 'Strike' : 'Still alive', { t: 1.3, cls: 'none' }); if (this.strikes < 2) this.strikes++; this.deadT = 1.5; this.next = 'atbat'; this.set('dead'); return; }
    this.hits++;
    this.say(q > 0.75 ? 'CRACK!' : q > 0.35 ? 'HIT!' : 'GROUNDER!', 'RUN to first base!', { t: 1.3, cls: 'go' });
    this.runner = { target: 1, safe: 0, safeT: 0 }; this.landed = false; this._pvy = 0; this.reactT = 0.5 - this.skill * 0.05; this.hr = false; this.chaser = null; this.chaseT = 0; this.thrown = null; this.balls = 0; this.strikes = 0;
    this.set('live');
  }
  _strike(why) {
    this.strikes++;
    if (this.strikes >= 3) { this._out('STRIKE THREE!', 'Struck out'); return; }
    this.say(why, `Count ${this.balls}-${this.strikes}`, { t: 1.2, cls: 'none' }); sound(this.ctx, 'whistle', { pitch: 1.3, volume: 0.5 });
    this.deadT = 0.9; this.next = 'atbat'; this.set('dead');
  }
  _ball() {
    this.balls++;
    if (this.balls >= 4) { this.say('BALL FOUR!', 'Take your base', { t: 1.6, cls: 'go' }); return this._walk(); }
    this.say('BALL', `Count ${this.balls}-${this.strikes}`, { t: 1.1 }); sound(this.ctx, 'ui', { pitch: 0.9 });
    this.deadT = 0.9; this.next = 'atbat'; this.set('dead');
  }
  _walk() {
    // forced advances only
    const B = this.bases, moves = [];
    if (B[0]) { if (B[1]) { if (B[2]) moves.push([3, 4]); moves.push([2, 3]); } moves.push([1, 2]); }
    this._moveGhosts(moves, 1);
    this.balls = 0; this.strikes = 0; this.deadT = 1.4; this.next = 'advance'; this.set('dead');
  }
  _out(text, sub) {
    this.outs++; this.balls = 0; this.strikes = 0;
    this.say(text, sub + ` · ${this.outs} out${this.outs > 1 ? 's' : ''}`, { t: 1.8, cls: 'none' }); sound(this.ctx, 'whistle', { pitch: 0.8 });
    for (const f of this.fielders) f.celebT = 0.8;
    this.deadT = 1.8; this.next = this.outs >= 3 ? 'side' : 'atbat'; this.set('dead');
  }
  _afterPlay() {
    const ctx = this.ctx, p = ctx.player;
    if (p?.pos && !p.dead && (this.next !== 'atbat' || hyp(p.pos.x - this.H.x, p.pos.z - this.H.z) > 4)) {
      const box = this.at(-0.4, -1.0, _a); try { p.teleport?.([box.x, this.plateY + 0.2, box.z], Math.atan2(this.F.x, this.F.z)); } catch (e) {}
    }
    this.ballToPitcher();
    if (this.next === 'side') return this._sideRetired();
    if (this.next === 'advance') { this.set('advance'); return; }
    this.set('atbat');
  }
  _sideRetired() {
    this.line.you[this.inning - 1] = this.line.you[this.inning - 1] | 0;
    this.clearGhosts(); this.bases = [false, false, false]; this.outs = 0; this.balls = 0; this.strikes = 0;
    // the rival bats only when needed
    if (this.inning >= this.innings && this.runs.rival > this.runs.you) return this._over();
    this.half = 'bottom'; this.set('rival');
    const sk = this.skill, w = [0.5 + (3 - sk) * 0.06, 0.28, 0.15, 0.07 + (sk - 3) * 0.02], tot = w.reduce((a, x) => a + x, 0);
    let r = Math.random() * tot, n = 0; while (n < 3 && r > w[n]) { r -= w[n]; n++; }
    this.rivalPlan = n; this.rivalGot = 0; this.rivalT = 1.8;
    this.say('SIDE RETIRED', `Rival bats · bottom ${this.inning}`, { t: 1.8 });
  }
  _rival(dt) {
    this._fieldersHome();
    if (this.stT < 1.6) return;
    this.rivalT -= dt;
    if (this.rivalT > 0) return;
    if (this.rivalGot < this.rivalPlan) {
      this.rivalGot++; this.runs.rival++; this.line.rival[this.inning - 1] = (this.line.rival[this.inning - 1] | 0) + 1;
      this.say('RIVAL SCORES', `${this.runs.you} - ${this.runs.rival}`, { t: 1.2, cls: 'none' }); sound(this.ctx, 'whistle', { pitch: 1.1 });
      for (const f of this.fielders) f.celebT = 1; this.rivalT = 1.3; return;
    }
    this.line.rival[this.inning - 1] = this.line.rival[this.inning - 1] | 0;
    if (this.rivalPlan === 0) this.say('Rival goes down in order', `${this.runs.you} - ${this.runs.rival}`, { t: 1.6 });
    if (this.inning >= this.innings && (this.runs.you !== this.runs.rival || this.inning >= this.innings + 2)) return this._over();
    this.inning++; this.half = 'top'; this.set('atbat');
    this.say(this.inning > this.innings ? 'EXTRA INNINGS!' : `INNING ${this.inning}`, 'You are up', { t: 1.8, cls: 'go' });
  }
  _over() {
    const ctx = this.ctx, you = this.runs.you, riv = this.runs.rival, won = you > riv, tie = you === riv;
    this.result = { won, tie, you, rival: riv }; this.set('over');
    const S = this.store.bnb; if (won) S.wins = (S.wins | 0) + 1; if (you > (S.bestRuns | 0)) S.bestRuns = you; this.hub.kept.save();
    this.say(won ? 'YOU WIN!' : tie ? 'TIE GAME' : 'RIVAL WINS', `${you} - ${riv}` + (won ? '' : ' · step up to play again'), { t: 5, big: true, cls: won ? 'gold' : 'none' });
    if (won) { burst(ctx, 'confetti', this.H.clone().setY(this.plateY + 3), { count: 90 }); sound(ctx, 'cheer'); sound(ctx, 'win'); if (this.winChannel) { try { ctx.signals?.set?.(this.winChannel, true); } catch (e) {} } }
    else { sound(ctx, 'whistle'); for (const f of this.fielders) f.celebT = 4; }
    try { ctx.events?.emit?.('athletics', { kind: 'bnb', state: 'over', won, you, rival: riv }); } catch (e) {}
  }
  // ---- the live play
  _live(dt, pp) {
    const ctx = this.ctx, b = this.ball, R = this.runner, p = ctx.player;
    if (!pp) { this._out('OUT', 'Runner down'); return; }
    // runner
    const ob = this.onBase(pp);
    const tIdx = R.target % 4;
    if (ob === tIdx) {
      if (R.target === 4) { this._score(); return; }
      R.safe = R.target; R.target++; sound(ctx, 'coin', { pitch: 0.8 + R.safe * 0.15 }); burst(ctx, 'sparkle', this.plates[R.safe].pos.clone(), { count: 10 });
      this.say(['', 'SAFE AT 1ST', 'DOUBLE!', 'TRIPLE!'][R.safe], R.safe < 3 ? 'Keep running or stay put' : 'Run home!', { t: 1.1, cls: 'go' });
    }
    if (this.plates[R.target % 4]) this.plates[R.target % 4].lit = true;
    // ball flight: home run / first landing
    if (!this.holder) {
      const q = this.coords(b.pos, _q);
      if (!this.landed) {
        if (hyp(q.a, q.l) > this.fence && b.pos.y > this.plateY + 1.4 && Math.abs(Math.atan2(q.l, q.a)) < Math.PI / 4 + 0.05) { this._homer(); return; }
        const vy = b.body.vel.y; if ((this._pvy ?? 0) < -1 && vy > -0.3 || b.body.grounded) { this.landed = true; burst(ctx, 'dust', b.pos.clone(), { count: 5 }); } this._pvy = vy;
      }
    }
    // fielders
    this._field(dt, pp);
    if (this.state !== 'live') return;
    // outs
    const h = this.holder;
    if (h) {
      if (R.safe === 0 && R.target === 1 && hyp(h.pos.x - this.plates[1].pos.x, h.pos.z - this.plates[1].pos.z) < 1.4 && ob !== 1) { this._out('OUT AT FIRST!', 'The throw beat you'); return; }
      if (ob === -1 && hyp(h.pos.x - pp.x, h.pos.z - pp.z) < 1.25 && Math.abs(h.pos.y - pp.y) < 2) { this._out('TAGGED OUT!', 'Stay on the bag'); return; }
      if (ob !== -1 && ob === R.safe % 4 && ob !== 0) { R.safeT += dt; if (R.safeT > 0.7) { this._safe(); return; } } else R.safeT = 0;
      if (R.safe === 0 && ob === 0 && this.stT > 2.5) { /* never left home */ }
    }
    if (this.stT > 30) { if (ob !== -1 && ob !== 0) this._safe(); else this._out('OUT', 'Too slow'); }
  }
  _field(dt, pp) {
    const b = this.ball, R = this.runner, sk = this.skill;
    const g = 30 * (b.rec?.gravityScale ?? 1) * (this.ctx.gravityScale ?? 1);
    // predicted landing (or rolling spot)
    const land = _c;
    if (!this.landed && !this.holder) {
      const vy = b.body.vel.y, y0 = b.pos.y - this.plateY - 0.2, disc = vy * vy + 2 * g * Math.max(0, y0), tl = (vy + Math.sqrt(Math.max(0, disc))) / g;
      land.set(b.pos.x + b.body.vel.x * tl, this.plateY, b.pos.z + b.body.vel.z * tl);
    } else land.set(b.pos.x + b.body.vel.x * 0.35, this.plateY, b.pos.z + b.body.vel.z * 0.35);
    // choose a chaser (re-evaluated a few times a second) after a short reaction time
    const react = (this.reactT -= dt) > 0;
    if (!react && !this.holder && !this.thrown && (this.chaseT -= dt) <= 0) {
      this.chaseT = 0.3; let best = null, bt = Infinity;
      for (const f of this.fielders) { if (f.alive === false) continue; const t = hyp(f.pos.x - land.x, f.pos.z - land.z) / f.speed + (f.role === 'P' ? 0.6 : 0); if (t < bt) { bt = t; best = f; } }
      this.chaser = best;
    }
    // coverers: the base the runner is heading to (and first base early on)
    const tgt = R.target, cover = {};
    for (const base of [1, 2, 3, 4]) { for (const r of COVER[base]) { const f = this.role(r); if (f && f !== this.chaser && f !== this.holder && !Object.values(cover).includes(f)) { cover[base] = f; break; } } }
    this.cover = cover;
    for (const f of this.fielders) {
      if (f.alive === false) continue; f.speedMul = 1;
      if (f === this.holder) continue;
      if (react) { f.goal = null; f.look = b.pos; continue; }
      if (f === this.chaser && !this.thrown) { f.goal = gv(f).copy(land); f.look = b.pos; continue; }
      const base = Object.keys(cover).find((k) => cover[k] === f);
      if (base) { f.goal = gv(f).copy(this.plates[+base % 4].pos); f.look = b.pos; }
      else { f.goal = null; f.look = b.pos; }
    }
    // catches / pick-ups
    if (!this.holder) {
      for (const f of this.fielders) {
        if (f.alive === false) continue;
        const dx = b.pos.x - f.pos.x, dz = b.pos.z - f.pos.z, dh = hyp(dx, dz), dy = b.pos.y - f.pos.y;
        if (this.thrown) {
          if (f === this.thrown.to && dh < 1.5 && dy > -0.3 && dy < 2.6) { this.hold(f); sound(this.ctx, 'pickup', { pos: b.pos, pitch: 0.8 }); f.windT = 0; break; }
          if (!this.landed || (f === this.thrown.from && this.thrown.t < 0.5)) continue;
        } else if (!this.landed && dh < 0.95 + sk * 0.06 && dy > -0.2 && dy < 2.6) {
          this.hold(f); this._out('CAUGHT!', 'Fly out'); burst(this.ctx, 'star', b.pos.clone(), { count: 10 }); sound(this.ctx, 'pickup'); return;
        }
        if (this.landed && dh < 1.0 && dy < 1.3 && dy > -0.4) { this.hold(f); sound(this.ctx, 'pickup', { pos: b.pos, pitch: 0.9 }); f.windT = 0.25 + (5 - sk) * 0.08; this.thrown = null; break; }
      }
    }
    if (this.thrown) { this.thrown.t += dt; if (this.thrown.t > 3 || this.landed || (!this.holder && b.body.grounded)) { this.landed = true; this.thrown = null; } }
    // the holder: throw to the runner's base, or run it in
    const h = this.holder;
    if (h) {
      h.goal = null;
      const toBase = cover[tgt] || null, bp = this.plates[tgt % 4].pos, dBase = hyp(h.pos.x - bp.x, h.pos.z - bp.z);
      const runnerOff = this.onBase(pp) === -1 || (R.safe === 0 && R.target === 1);
      if (!runnerOff) { h.look = this.pitcher?.pos || this.H; return; }
      const dRun = hyp(h.pos.x - pp.x, h.pos.z - pp.z);
      if (dRun < 6 || dBase < 5 || !toBase) { h.goal = gv(h).copy(dRun < 6 ? pp : bp); h.look = pp; return; }
      if ((h.windT -= dt) > 0) { h.look = toBase.pos; return; }
      // throw
      const from = h.hand(_a), to = _b.copy(toBase.pos).setY(toBase.pos.y + 1.2), dist = from.distanceTo(to);
      to.x += gauss() * (5.5 - sk) * 0.22; to.z += gauss() * (5.5 - sk) * 0.22;
      ballisticVel(from, to, 0.8 + dist * 0.035, g, _v);
      this.freeBall(); b.pos.copy(from); b.body.vel.copy(_v); b.lastTouch = 'bnb'; this.landed = false; this.thrown = { from: h, to: toBase, t: 0 };
      h.throwA = 0.3; h.yaw = Math.atan2(to.x - from.x, to.z - from.z); sound(this.ctx, 'swing', { pos: from, pitch: 1.05 });
      this.chaser = null;
    }
  }
  _score() {
    const ctx = this.ctx; this.runs.you++; this.line.you[this.inning - 1] = (this.line.you[this.inning - 1] | 0) + 1;
    this.say('RUN SCORES!', 'Inside-the-park!', { t: 1.8, cls: 'gold' }); burst(ctx, 'confetti', this.H.clone().setY(this.plateY + 1.5), { count: 40 }); sound(ctx, 'coin', { pitch: 1.4 }); sound(ctx, 'cheer', { volume: 0.7 });
    try { ctx.game?.score?.add?.('player', 1, 'bnb'); } catch (e) {}
    try { ctx.objectives?.report?.('score', { tag: 'run', n: 1, points: 1 }); } catch (e) {}
    this._advanceAll(4, false); this.deadT = 1.6; this.next = 'advance'; this.set('dead');
  }
  _homer() {
    const ctx = this.ctx, n = 1 + this.bases.filter(Boolean).length;
    this.say(n === 4 ? 'GRAND SLAM!' : 'HOME RUN!', `${n} run${n > 1 ? 's' : ''} score!`, { t: 2.6, big: true, cls: 'gold' });
    burst(ctx, 'confetti', this.ball.pos.clone(), { count: 60 }); burst(ctx, 'confetti', this.H.clone().setY(this.plateY + 2), { count: 60 }); sound(ctx, 'cheer'); sound(ctx, 'unlock'); shake(ctx, 0.15, 250);
    this.store.bnb.homers = (this.store.bnb.homers | 0) + 1; this.hub.kept.save();
    this.runs.you++; this.line.you[this.inning - 1] = (this.line.you[this.inning - 1] | 0) + 1;
    try { ctx.game?.score?.add?.('player', 1, 'bnb'); } catch (e) {}
    try { ctx.objectives?.report?.('score', { tag: 'run', n: 1, points: 1 }); } catch (e) {}
    this._advanceAll(4, false); this.deadT = 2.6; this.next = 'advance'; this.set('dead');
  }
  _safe() {
    const k = this.runner.safe;
    this.say(['', 'SINGLE!', 'DOUBLE!', 'TRIPLE!'][k] || 'SAFE!', 'Your runner holds the base', { t: 1.4, cls: 'go' });
    this._advanceAll(k, true); this.deadT = 1.2; this.next = 'advance'; this.set('dead');
  }
  // every runner on base moves up k bases; the batter (unless scored already) takes base k
  _advanceAll(k, batterStays) {
    const moves = [];
    for (let i = 2; i >= 0; i--) if (this.bases[i]) moves.push([i + 1, Math.min(4, i + 1 + k)]);
    this._moveGhosts(moves, batterStays && k < 4 ? k : 0);
  }
  _moveGhosts(moves, batterBase) {
    const nb = [...this.bases];
    for (const [from] of moves) nb[from - 1] = false;
    for (const [from, to] of moves) {
      const g = this.ghosts.find((x) => x.base === from && !x.path) || this._ghost(from);
      g.path = { from, to, u: 0 }; g.base = to;
      if (to >= 4) this._ghostRun(); else nb[to - 1] = true;
    }
    if (batterBase > 0) { nb[batterBase - 1] = true; this._ghost(batterBase); }
    this.bases = nb;
  }
  _ghostRun() { this.runs.you++; this.line.you[this.inning - 1] = (this.line.you[this.inning - 1] | 0) + 1; try { this.ctx.game?.score?.add?.('player', 1, 'bnb'); } catch (e) {} }
  _ghost(base) {
    const kit = this.ctx.kit, root = this.ctx.root || this.ctx.scene;
    let mesh = null;
    try { mesh = fielderMesh(kit, { team: 'red', num: 10 + this.ghosts.length }); } catch (e) { mesh = new THREE.Group(); }
    mesh.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root?.add(mesh); const g = { mesh, base, path: null, stride: 0 };
    this.basePos(base, mesh.position); this.ghosts.push(g); return g;
  }
  _ghostStep(dt) {
    for (const g of this.ghosts) {
      const m = g.mesh, legs = [m.getObjectByName('legL'), m.getObjectByName('legR')];
      if (g.path) {
        const P = g.path; P.u += dt * 8.5 / BNB.path;
        const seg = Math.min(Math.floor(P.u), P.to - P.from - 1), f = Math.min(1, P.u - seg), a = this.basePos(P.from + seg, _a), b2 = this.basePos(P.from + seg + 1, _b);
        m.position.lerpVectors(a, b2, f); m.rotation.y = Math.atan2(b2.x - a.x, b2.z - a.z); g.stride += dt * 14;
        if (P.from + seg + 1 >= P.to && f >= 1) {
          g.path = null;
          if (P.to >= 4) { g.gone = true; burst(this.ctx, 'confetti', m.position.clone().setY(m.position.y + 1.5), { count: 25 }); sound(this.ctx, 'coin', { pitch: 1.3 }); this.say('RUN SCORES!', `${this.runs.you} - ${this.runs.rival}`, { t: 1.3, cls: 'gold' }); }
        }
      } else { g.stride = 0; m.rotation.y = Math.atan2(-this.F.x, -this.F.z) + 0.6; }
      const s = Math.sin(g.stride) * (g.path ? 0.9 : 0); if (legs[0]) legs[0].rotation.x = s; if (legs[1]) legs[1].rotation.x = -s;
    }
    for (const g of this.ghosts) if (g.gone) this._dropGhost(g);
    this.ghosts = this.ghosts.filter((g) => !g.gone);
  }
  _dropGhost(g) { const m = g.mesh; m.parent?.remove(m); m.traverse((o) => { if (o.isMesh && !o.geometry?.userData?.shared) o.geometry?.dispose?.(); }); }
  clearGhosts() { for (const g of this.ghosts || []) this._dropGhost(g); this.ghosts = []; }
  _zone() {
    const show = this.state === 'atbat' || this.state === 'windup' || this.state === 'pitch';
    if (!this.zoneObj && show && this.H) {
      const kit = this.ctx.kit, g = new THREE.Group(), w = BNB.zoneHalf * 2, h = BNB.zoneHi - BNB.zoneLo;
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
      const add = (bw, bh, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.02), m); b.position.set(x, y, 0); g.add(b); };
      add(w, 0.03, 0, BNB.zoneLo); add(w, 0.03, 0, BNB.zoneHi); add(0.03, h, -w / 2, BNB.zoneLo + h / 2); add(0.03, h, w / 2, BNB.zoneLo + h / 2);
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); fill.position.y = BNB.zoneLo + h / 2; g.add(fill);
      void kit; (this.ctx.root || this.ctx.scene)?.add(g); this.zoneObj = g;
    }
    const z = this.zoneObj; if (!z) return;
    z.visible = show;
    if (show) { z.position.copy(this.H); z.position.y = this.plateY; z.rotation.y = Math.atan2(this.F.x, this.F.z); }
  }
  hud() {
    const R = this.runner, st = this.state;
    const hint = st === 'idle' ? 'Walk up to home plate to play ball' : st === 'atbat' ? (this._inBox(this.ctx.player?.pos) ? 'Get ready...' : 'Step into the batter\'s box') : st === 'windup' || st === 'pitch' ? 'Press Attack to swing! Early = pull, late = opposite field'
      : st === 'live' ? `RUN to ${['home', '1st', '2nd', '3rd', 'home'][R?.target ?? 1]}! Stay on a base when the ball comes back` : st === 'rival' ? 'Rival batting...' : '';
    return { state: st, inning: this.inning, innings: this.innings, half: this.half, you: this.runs.you, rival: this.runs.rival, balls: this.balls, strikes: this.strikes, outs: this.outs,
      bases: [...this.bases], runner: st === 'live' ? (R?.safe ?? 0) : -1, line: { you: [...this.line.you], rival: [...this.line.rival] }, hint, result: this.result,
      record: `${this.store.bnb.wins | 0} W · ${this.store.bnb.homers | 0} HR` };
  }
  dispose() {
    if (this.disposed) return; this.disposed = true;
    this.clearGhosts(); this.releaseBall();
    if (this.zoneObj) { this.zoneObj.parent?.remove(this.zoneObj); this.zoneObj.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.zoneObj = null; }
    for (const f of this.fielders || []) if (f.game === this) f.game = null;
  }
}
const _q = { a: 0, l: 0 };
const gv = (f) => (f._gv ||= new THREE.Vector3());
