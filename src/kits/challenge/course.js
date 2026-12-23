// W3-09 Challenge kit: courses (start / splits / goal), clear conditions, medals, records and the ghost of the best run.
// One Course per course name (empty = the level's course). Time is simulation time (sum of substep dt), so a replayed run
// gives the same clock. Records live in memory for the session and in localStorage (try/catch: the play iframe may block it);
// a game project also gets the best time through ctx.save.record when it has one.
//
// Course API (used by parts.js / index.js / ui.js):
//   state 'idle' | 'countdown' | 'running' | 'done' | 'failed', time, jumps, hits, score, cfg (start gate props), unit
//   setStart(e) addGoal(e) addSplit(e) crossStart(e) begin() split(e) -> {t, delta} finish(e, {bonus}) -> bool fail(reason)
//   medals() -> {gold, silver, bronze, unit, higher}   medalFor(v) -> 'gold'|'silver'|'bronze'|null   record (best, medal, ghost...)
//   boardLines() rulesLines() cycleGhost() lampState() update(dt) frame(dt) dispose()
import * as THREE from 'three';
import { jumpCount } from '../../parts/kit_challenge.js';
import { fmtT } from './parts.js';
import { rewindKeep } from '../../play/rewindOrder.js';

const LS_KEY = 'toybox.challenge.v1';
const MEM = new Map(); let LS = null;
function lsLoad() { if (LS) return LS; LS = {}; try { const s = globalThis.localStorage?.getItem?.(LS_KEY); if (s) LS = JSON.parse(s) || {}; } catch (e) { LS = {}; } return LS; }
function lsSave() { try { globalThis.localStorage?.setItem?.(LS_KEY, JSON.stringify(LS || {})); } catch (e) { /* sandboxed: memory only */ } }
export function getRecord(key) { if (MEM.has(key)) return MEM.get(key); const r = lsLoad()[key] || null; const rec = r ? { ...r, ghost: r.ghost ? Float32Array.from(r.ghost) : null } : { runs: 0 }; MEM.set(key, rec); return rec; }
export function putRecord(key, rec) {
  MEM.set(key, rec); const L = lsLoad(); const g = rec.ghost && rec.ghost.length <= 5 * 10 * 240 ? Array.from(rec.ghost, (v) => Math.round(v * 100) / 100) : null;
  L[key] = { ...rec, ghost: g }; lsSave();
}
export function clearRecords() { MEM.clear(); LS = {}; lsSave(); }

const UNIT = { thrift: 'jumps', score: 'points' };
const MEDALS = ['maker', 'gold', 'silver', 'bronze'];
const MCOL = { maker: 0x76ffe8, gold: 0xffcf3a, silver: 0xd8e0ea, bronze: 0xd08a4a };

// Convert a level recording into the challenge renderer's [t,x,y,z,yaw]
// format once per course. Keep this out of the player's personal records.
function staffTrace(run, name) {
  if (run?.course !== name || !Number.isFinite(run.dt) || run.dt <= 0 ||
      !Array.isArray(run.pts) || run.pts.length < 2 ||
      !run.pts.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))) return null;
  const data = new Float32Array(run.pts.length * 5);
  let yaw = 0;
  run.pts.forEach(([x, y, z], i, pts) => {
    const next = pts[i + 1];
    if (next && (next[0] !== x || next[2] !== z)) yaw = Math.atan2(next[0] - x, next[2] - z);
    data.set([i * run.dt, x, y, z, yaw], 5 * i);
  });
  return data;
}

export class Course {
  constructor(K, name) {
    this.K = K; this.ctx = K.ctx; this.name = name || ''; this.start = null; this.goals = []; this.splits = [];
    this.state = 'idle'; this.time = 0; this.jumps = 0; this.hits = 0; this.score = 0; this.defeats = 0; this.countT = 0; this.goT = 0;
    this.splitTimes = []; this.samples = []; this.sampleT = 0; this.result = null; this._j0 = 0; this._score0 = 0; this.ghost = null; this._autoGold = null;
    const lk = this.ctx.level?.id || this.ctx.level?.meta?.id || this.ctx.level?.name || 'level'; this.key = lk + '|' + this.name;
    // A game file owns its runs and ghosts. Free play keeps its existing local records.
    const save = this.ctx.save;
    const rec = save?.active && save.data?.challengeRecords?.[this.key];
    this.record = save?.active ? (rec ? { ...rec, ghost: rec.ghost ? Float32Array.from(rec.ghost) : null } : { runs: 0 }) : getRecord(this.key); rewindKeep(this.record);
    this.staff = staffTrace(this.ctx.level?.ext?.ghosts?.staff, this.name);
    this.ghostMode = this.record.ghostMode || null;
    if (!this.staff && this.ghostMode === 'staff') this.ghostMode = null;
  }
  saveRecord() {
    const save = this.ctx.save, rec = this.record;
    if (!save?.active) { putRecord(this.key, rec); return; }
    const records = save.data.challengeRecords || (save.data.challengeRecords = {});
    records[this.key] = { ...rec, ghost: rec.ghost && rec.ghost.length <= 12000 ? Array.from(rec.ghost, v => Math.round(v * 100) / 100) : null };
    save.commit();
  }
  get cfg() { return this.start?.pp || {}; }
  get clear() { return this.cfg.clear || 'reach'; }
  get unit() { return UNIT[this.clear] || 'seconds'; }
  get higher() { return this.unit === 'points'; }
  setStart(e) {
    this.start = e;
    if (!this.ghostMode) this.ghostMode = ['best', 'medal', 'off'].includes(e.pp.ghost) ? e.pp.ghost : 'best';
    if (this.staff && !this.record.ghost && this.ghostMode === 'best') this.ghostMode = 'staff';
  }
  addGoal(e) { this.goals.push(e); }
  addSplit(e) { this.splits.push(e); }
  cycleGhost() {
    const modes = this.staff ? (this.record.ghost ? ['best', 'staff', 'medal', 'off'] : ['staff', 'medal', 'off']) : ['best', 'medal', 'off'];
    this.ghostMode = modes[(modes.indexOf(this.ghostMode) + 1) % modes.length];
    this.record.ghostMode = this.ghostMode;
    this.saveRecord();
    return this.ghostMode;
  }
  // ---------------------------------------------------------------- medals
  pathLen() {
    const a = this.start?.pos || this.ctx.worldRef?.spawnPoint?.pos || this.ctx.player?.pos; if (!a) return 30;
    const pts = [a, ...this.splits.map((s) => s.pos).sort((p, q) => p.distanceTo(a) - q.distanceTo(a))];
    const g = this.goals.map((x) => x.pos).sort((p, q) => p.distanceTo(pts[pts.length - 1]) - q.distanceTo(pts[pts.length - 1]))[0]; if (g) pts.push(g);
    let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return Math.max(8, L);
  }
  autoGold() {
    if (this._autoGold != null) return this._autoGold; const L = this.pathLen();
    if (this.unit === 'jumps') this._autoGold = Math.max(1, Math.round(L / 5));
    else if (this.unit === 'points') this._autoGold = Math.max(100, Math.round(this.K.maxScore() * 0.9 / 50) * 50);
    else this._autoGold = Math.max(3, Math.round((L / 6.5 + 2) * 2) / 2);
    return this._autoGold;
  }
  medals() {
    const c = this.cfg, g = +c.gold > 0 ? +c.gold : this.autoGold(), hi = this.higher;
    const s = +c.silver > 0 ? +c.silver : hi ? Math.round(g * 0.75) : Math.round(g * 1.25 * 2) / 2, b = +c.bronze > 0 ? +c.bronze : hi ? Math.round(g * 0.5) : Math.round(g * 1.65 * 2) / 2;
    return { ...(+c.maker > 0 ? { maker: +c.maker } : {}), gold: g, silver: s, bronze: b, unit: this.unit, higher: hi };
  }
  medalFor(v) { const m = this.medals(); for (const k of MEDALS) if (this.higher ? v >= m[k] : v <= m[k]) return k; return null; }
  fmt(v, unit = this.unit) { return unit === 'seconds' ? fmtT(v) : Math.round(v) + ' ' + unit; }
  value() { return this.unit === 'jumps' ? this.jumps : this.unit === 'points' ? this.score : this.time; }
  better(a, b) { if (b == null) return true; return this.higher ? a > b : a < b; }
  // ---------------------------------------------------------------- flow
  lampState() { if (this.state === 'countdown') return Math.min(3, 3 - Math.floor(this.countT)); if (this.state === 'running' && this.time < 0.8) return 4; return this.state === 'idle' ? 0 : -1; }
  startMode() { return ['cross', 'levelStart', 'move'].includes(this.cfg.startOn) ? this.cfg.startOn : this.start ? 'cross' : 'levelStart'; }
  crossStart() { if (this.startMode() !== 'cross') return; if (this.state === 'idle' || this.state === 'done' || this.state === 'failed') this.begin(); }
  arm() { // called once after the level is built
    const m = this.startMode(), p = this.ctx.player;
    if (m === 'levelStart') { if (this.start && this.cfg.countdown !== false) { this.state = 'countdown'; this.countT = 0; this.K.ui?.countdown(3); } else this.begin(); }
    if (m === 'move') this._home = p?.pos?.clone?.() || null;
  }
  begin() {
    this.state = 'running'; this.time = 0; this.hits = 0; this.defeats = 0; this.splitTimes = []; this.samples = []; this.sampleT = 0; this.result = null;
    this._j0 = jumpCount(this.ctx); this.jumps = 0; this._score0 = this.K.score; this.score = 0; this.goT = 0;
    this.legs = []; this.rawTime = 0; this.lastSplit = 0; this.previousGate = 'start';
    for (const s of this.splits) { if (s.passed) s.clearDisplay?.(); s.passed = false; }
    this.record.runs = (this.record.runs || 0) + 1;
    try { if (this.cfg.channel) this.ctx.signals?.pulse?.(this.cfg.channel); } catch (e) { /* ignore */ }
    this.K.fire('courseStart', { course: this.name }); this.K.ui?.start(this); this.K.sfx('go');
    this.ghost?.reset();
  }
  // Compare only the same pair of gates. Optional branches may be taken
  // in different orders, so comparing split number alone is misleading.
  leg(id) {
    const key = JSON.stringify([this.previousGate,id]);
    const time = this.rawTime - this.lastSplit;
    const previous = this.record.legs?.[key];
    const data = {key, time, delta: previous == null ? null : time-previous};
    this.legs.push(data); this.previousGate = id; this.lastSplit = this.rawTime;
    return data;
  }
  split(e) {
    const i = this.splits.indexOf(e), t = this.time;
    this.splitTimes[i] = t;
    const b = this.record.splits?.[i];
    const leg = this.leg(e.part?.id ?? i);
    this.K.ui?.splitFlash(t, b != null ? t-b : null, leg);
    this.K.fire('courseSplit', {course:this.name,index:i,time:t});
    return {t,delta:b != null ? t-b : null};
  }
  clearCheck() {
    const c = this.clear, G = this.ctx.rules?.groups;
    if (c === 'collect') { const grp = this.cfg.collect || '#coin'; const left = G?.alive?.(grp) ?? 0; if (left > 0) return { ok: false, msg: `Collect them all first: ${left} left` }; }
    if (c === 'gems') { const left = this.K.challenges.filter((x) => !x.cleared).length; if (left > 0) return { ok: false, msg: `Clear every ring, bell and hoop first: ${left} left` }; }
    return { ok: true };
  }
  finish(goal, o = {}) {
    if (this.state !== 'running') return false;
    const chk = this.clearCheck(); if (!chk.ok) { if (this.ctx.time - (this._nagT ?? -9) > 2) { this._nagT = this.ctx.time; try { this.ctx.game?.toast?.(chk.msg); } catch (e) { /* ignore */ } } return false; }
    if (o.bonus) { this.score += o.bonus; this.K.addScore(o.bonus, true); }
    this.sample(true);
    const v = this.value(), medal = this.medalFor(v), rec = this.record, prevBest = rec.best, newBest = this.better(v, prevBest);
    let improvement = null;
    if (this.unit === 'seconds' && this.legs?.length) {
      this.leg(goal?.part?.id ?? 'finish');
      rec.legs ||= {};
      for (const [i, leg] of this.legs.entries()) {
        if (leg.delta == null || leg.delta < 0) rec.legs[leg.key] = leg.time;
        if (leg.delta > .01 && (!improvement || leg.delta > improvement.gap)) improvement = {section:i+1,gap:leg.delta};
      }
    }
    if (newBest) { rec.best = v; rec.bestTime = this.time; rec.splits = this.splitTimes.slice(); rec.ghost = Float32Array.from(this.samples); rec.ghostT = this.time; }
    const rank = (m) => (m ? MEDALS.length - MEDALS.indexOf(m) : 0); if (rank(medal) > rank(rec.medal)) rec.medal = medal;
    const previous = rec.unit === this.unit && Array.isArray(rec.top) ? rec.top : [];
    rec.top = [...previous, v].filter(Number.isFinite).sort((a, b) => this.higher ? b - a : a - b).slice(0, 5);
    rec.last = v; rec.unit = this.unit; this.saveRecord();
    // Medal rank is recorded above. Campaign stars belong to GameRunner,
    // which awards the clear and persistent bonus stars separately.
    try { const id = this.ctx.level?.id; if (id && this.unit === 'seconds') this.ctx.save?.record?.(id, { time: this.time }); } catch (e) { /* ignore */ }
    this.state = 'done'; this.result = { value: v, medal, newBest, prevBest, improvement, time: this.time, hits: this.hits, jumps: this.jumps, score: this.score };
    const gp = goal?.pp || {}; try { if (gp.channel) this.ctx.signals?.pulse?.(gp.channel); if (gp.medalChannel && (medal === 'gold' || medal === 'maker')) this.ctx.signals?.pulse?.(gp.medalChannel); } catch (e) { /* ignore */ }
    this.K.fire('courseClear', { course: this.name, value: v, medal, newBest }); this.K.sfx(medal ? 'win' : 'checkpoint');
    try { const p = this.ctx.player?.pos; if (p && medal) this.ctx.particles?.burst?.('confetti', p.clone().setY(p.y + 1.6), { count: 40, color: MCOL[medal] }); } catch (e) { /* ignore */ }
    this.K.ui?.results(this);
    // Finish in simulation time after other systems have processed this step's signals.
    if (gp.winLevel !== false) this.K.pendingWin = true;
    return true;
  }
  fail(reason) {
    if (this.state !== 'running' && this.state !== 'countdown') return; this.state = 'failed'; this.result = { failed: true, reason };
    this.K.fire('courseFail', { course: this.name, reason }); this.K.sfx('error'); this.K.ui?.failed(this, reason);
  }
  // ---------------------------------------------------------------- per substep
  update(dt) {
    const p = this.ctx.player;
    if (this.state === 'countdown') {
      const before = Math.floor(this.countT); this.countT += dt; const now = Math.floor(this.countT);
      if (now !== before && now < 3) this.K.sfx('blip', { pitch: 1 + now * 0.1 });
      if (p) { p.controlLock = Math.max(p.controlLock || 0, 0.05); if (p.vel) { p.vel.x = 0; p.vel.z = 0; } }
      if (this.countT >= 3) this.begin();
      return;
    }
    if (this.state === 'idle' && this.startMode() === 'move' && this._home && p?.pos && p.pos.distanceTo(this._home) > 0.6) this.begin();
    if (this.state !== 'running') return;
    this.rawTime += dt; this.time += dt; this.jumps = jumpCount(this.ctx) - this._j0;
    const lim = +this.cfg.limit || 0; if (lim > 0 && this.time >= lim) { this.fail("Time's up!"); return; }
    this.sampleT -= dt; if (this.sampleT <= 0) { this.sampleT += 0.1; this.sample(); }
  }
  sample(force) { const p = this.ctx.player; if (!p?.pos) return; if (this.samples.length > 5 * 10 * 900 && !force) return; this.samples.push(this.time, p.pos.x, p.pos.y, p.pos.z, p.yaw || 0); }
  onHurt() { if (this.state !== 'running') return; this.hits++; if (this.clear === 'nohit') this.fail('You got hit!'); }
  onDefeat() { if (this.state !== 'running') return; this.defeats++; if (this.clear === 'pacifist') this.fail('You defeated an enemy!'); }
  // ---------------------------------------------------------------- texts
  rulesLines() {
    const m = this.medals(), u = (v) => this.fmt(v), what = { reach: 'Reach the goal!', collect: 'Collect them all, then the goal', nohit: 'No hits allowed!', gems: 'Clear every ring and bell', thrift: 'Fewest jumps wins', pacifist: 'Defeat nothing!', score: 'Score as many points as you can' }[this.clear] || 'Reach the goal!';
    return [this.name || 'Challenge', what, `Gold ${u(m.gold)}  Silver ${u(m.silver)}`, `Bronze ${u(m.bronze)}`];
  }
  boardLines() {
    const m = this.medals(), r = this.record, u = (v) => (v == null ? '--' : this.fmt(v));
    const best = r.best != null ? u(r.best) : '--:--.--', medal = r.medal ? r.medal.toUpperCase() : 'no medal';
    return [{ t: this.name || 'Course', size: 0.15 }, { t: 'Best ' + best, size: 0.14, color: '#ffd84a' }, { t: medal + (r.runs ? '  -  ' + r.runs + ' runs' : ''), size: 0.1, color: '#cfd6ff', bold: false },
      { t: `G ${u(m.gold)}  S ${u(m.silver)}  B ${u(m.bronze)}`, size: 0.1, color: '#ffffff', bold: false }, ...(r.last != null ? [{ t: 'Last ' + u(r.last), size: 0.09, color: '#9fd0ff', bold: false }] : [])];
  }
  dispose() { this.ghost?.dispose(); }
}


// ===================================================================================================================== ghost
// An original translucent "echo" runner (rounded body, visor, a trailing ribbon): replays a recorded run [t,x,y,z,yaw]*N.
export class Ghost {
  constructor(ctx) { this.ctx = ctx; this.obj = null; this.i = 0; }
  build() {
    if (this.obj) return this.obj; const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.38, depthWrite: false });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.6, 4, 10), mat); body.position.y = 0.62; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), mat); head.position.y = 1.32; g.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false })); visor.position.set(0, 1.36, 0.25); g.add(visor);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 6, 24), mat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; g.add(ring);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 5; } });
    g.visible = false; g.userData.mat = mat; this.obj = g; (this.ctx.root || this.ctx.scene)?.add?.(g); return g;
  }
  reset() { this.i = 0; }
  // show the recorded run at time t (data: Float32Array of 5-tuples); color per mode
  show(data, t, color) {
    if (!data || data.length < 10) { if (this.obj) this.obj.visible = false; return; }
    const g = this.build(); const n = data.length / 5; let i = Math.min(this.i, n - 2); while (i > 0 && data[i * 5] > t) i--; while (i < n - 2 && data[(i + 1) * 5] <= t) i++; this.i = i;
    const a = i * 5, b = a + 5, ta = data[a], tb = data[b], k = tb > ta ? Math.min(1, Math.max(0, (t - ta) / (tb - ta))) : 0;
    if (t > data[(n - 1) * 5] + 0.6) { g.visible = false; return; }
    g.visible = true; g.position.set(data[a + 1] + (data[b + 1] - data[a + 1]) * k, data[a + 2] + (data[b + 2] - data[a + 2]) * k, data[a + 3] + (data[b + 3] - data[a + 3]) * k);
    let dy = data[b + 4] - data[a + 4]; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); g.rotation.y = data[a + 4] + dy * k; g.userData.mat.color.setHex(color);
  }
  hide() { if (this.obj) this.obj.visible = false; }
  dispose() {
    const mats = new Set();
    this.obj?.traverse(o=>{ if (o.isMesh) { o.geometry.dispose(); mats.add(o.material); } });
    for (const mat of mats) mat.dispose();
    this.obj?.removeFromParent(); this.obj = null;
  }
}
// ghost per course: best run, or the best run re-timed to finish exactly on the next medal ("pacer")
export function ghostStep(C) {
  if (!C.ghost) C.ghost = new Ghost(C.ctx);
  const r = C.record, mode = C.ghostMode || 'best';
  const data = mode === 'staff' ? C.staff : r.ghost || C.staff;
  if (mode === 'off' || !data || C.state !== 'running' || C.unit !== 'seconds') { C.ghost.hide(); return; }
  let t = C.time, col = data === C.staff ? MCOL.maker : 0x7fe8ff;
  const duration = data === C.staff ? data[data.length - 5] : r.ghostT;
  if (mode === 'medal') { const m = C.medals(), have = r.medal ? MEDALS.indexOf(r.medal) : MEDALS.length, next = m[MEDALS[have - 1]] ? MEDALS[have - 1] : m.maker ? 'maker' : 'gold', target = m[next]; if (duration > 0 && target > 0) t = C.time * duration / target; col = MCOL[next]; }
  C.ghost.show(data, t, col);
}

export function createCourses(K) {
  const map = new Map();
  return {
    get(name = '') { const k = String(name || ''); let c = map.get(k); if (!c) { c = new Course(K, k); map.set(k, c); } return c; },
    all() { return [...map.values()]; },
    running() { return [...map.values()].filter((c) => c.state === 'running'); },
    update(dt) { for (const c of map.values()) c.update(dt); },
    frame() { for (const c of map.values()) ghostStep(c); },
    dispose() { for (const c of map.values()) c.dispose(); map.clear(); },
  };
}
