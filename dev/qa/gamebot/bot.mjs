// W5a-INFRA (V3_WAVE5 1.5): closed-loop route executor and golden replays for built-in games (Node only, never shipped).
//   runRoute(G, route, { levelId, maxDeaths = 3, settle = 30 }) -> { ok, reason, frames, deaths, usedLook, segments, expectFails, cleared }
//     G = dev/qa/lib_game.mjs openGame(...) already in the level. Steps (dsl.mjs) run one after another; every frame writes one input
//     row [mx, mz, held, lookDx, lookDy] into G.input (edges derived from held transitions, like dev/qa/replay.mjs) and records the
//     hero position. Menu-driven kit steps and api() steps are logged as 'api' segments (the headless harness has no DOM).
//   replayGolden(G, golden) -> { ok, maxE, first, frames, expectFails }   re-applies the segments in a fresh World, compares the trace
//   checkExpect(G, levelId, expect) -> [failure text]
//   loadRoutes(gameId) -> { [routeKey]: route }   (every dev/qa/games/<gameId>/routes*.mjs, default export or `routes`)
//   levelOfKey('l1:star-b') -> 'l1'
// Golden format v2: { v: 2, game, key, level, dt, seed, save, segments: [{ kind: 'frames', frames, trace } | { kind: 'api', calls }], expect }
import fs from 'fs';
import path from 'path';
import { ROOT } from '../lib.mjs';

export const BTN = ['jump', 'crouch', 'action', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'respawn'];
const BIT = Object.fromEntries(BTN.map((k, i) => [k, 1 << i]));
export const GOLD_TOL = 0.25;
const r3 = (v) => Math.round(v * 1000) / 1000;
export const levelOfKey = (k) => String(k).split(':')[0];

export function applyRow(inp, row, prevHeld) {
  const [mx, mz, held, ldx, ldy] = row;
  inp.move.x = mx; inp.move.z = mz; inp.look.dx = ldx || 0; inp.look.dy = ldy || 0; inp.lookActive = !!(ldx || ldy);
  BTN.forEach((k, i) => { const b = 1 << i, h = !!(held & b), was = !!(prevHeld & b); inp[k].held = h; if (h && !was) inp[k].pressed = true; if (!h && was && 'released' in inp[k]) inp[k].released = true; });
  return held;
}

// ------------------------------------------------------------------ world queries
const ents = (w) => w?.entities || [];
const groupsOf = (e) => { const g = e?.part?.props?.$group; return Array.isArray(g) ? g : g == null || g === '' ? [] : [g]; };
const gone = (e) => !e || e.alive === false || e.dead || e.collected || e.inactive || e.removed;
export function findEntity(w, spec) {
  if (!spec || Array.isArray(spec)) return null;
  const L = ents(w).filter((e) => e?.part && (spec.pid == null || String(e.part.props?.$pid) === String(spec.pid)) && (spec.name == null || e.part.props?.name === spec.name)
    && (spec.type == null || e.part.type === spec.type) && (spec.group == null || groupsOf(e).includes(spec.group)));
  const live = L.filter((e) => !gone(e)); return (spec.i != null ? L[spec.i] : live[0] || L[0]) || null;
}
const posOf = (e) => { const p = e?.pos || e?.object3D?.position; return p ? [p.x, p.y, p.z] : e?.part?.pos ? [...e.part.pos] : null; };
export function resolvePoint(w, t) { if (Array.isArray(t)) return t; return posOf(findEntity(w, t)); }

// ------------------------------------------------------------------ steering
function steerRow(w, hero, tx, tz, mag = 1) {
  const cam = w.ctx.camera; const cy = (Number.isFinite(cam?.inputYaw) ? cam.inputYaw : cam?.yaw) ?? hero.yaw ?? 0;
  const dx = tx - hero.pos.x, dz = tz - hero.pos.z; const d = Math.hypot(dx, dz) || 1; const wx = dx / d, wz = dz / d;
  const fx = Math.sin(cy), fz = Math.cos(cy), rx = -fz, rz = fx;
  return [r3((wx * rx + wz * rz) * mag), r3((wx * fx + wz * fz) * mag)];
}
const hdist = (hero, t) => Math.hypot(t[0] - hero.pos.x, t[2] - hero.pos.z);
const speedH = (hero) => Math.hypot(hero.vel?.x || 0, hero.vel?.z || 0);
function gapAhead(w, hero, t, ahead = 1.1) {
  const d = hdist(hero, t); if (d < ahead + 0.3) return false;
  const dx = (t[0] - hero.pos.x) / d, dz = (t[2] - hero.pos.z) / d;
  try { return !w.col.groundAt(hero.pos.x + dx * ahead, hero.pos.z + dz * ahead, hero.pos.y + 0.4, 2.5); } catch (e) { return false; }
}

// ------------------------------------------------------------------ verbs -> per-frame controllers
// a controller: tick(env) -> { row?: [mx, mz, held, ldx, ldy], status: 'run' | 'done' | 'fail', reason?, api?: {path, args} }
const FPS = 60;
function mover(step, kind) {
  const tol = step.tol ?? 0.7, timeout = (step.timeout ?? 25) * FPS; let f = 0, hold = 0, stuck = 0, crouchT = 0, jumps = 0, wasGround = true, phase = 0, seen = false;
  return (env) => {
    const { w, hero } = env; f++; if (f > timeout) return { status: 'fail', reason: `${kind} timed out` };
    if (typeof step.until === 'function' && step.until(env.G)) return { status: 'done', row: [0, 0, 0, 0, 0] };
    // an entity target that is collected / defeated / removed on the way counts as reached
    const ent = Array.isArray(step.to) ? null : findEntity(w, step.to);
    if (!Array.isArray(step.to) && (gone(ent) && seen)) return { status: 'done', row: [0, 0, 0, 0, 0] };
    const t = resolvePoint(w, step.to); if (!t) return { status: 'fail', reason: `${kind}: target not found ${JSON.stringify(step.to)}` }; seen = true;
    const d = hdist(hero, t), dy = t[1] - hero.pos.y, g = !!hero.grounded;
    if (d < tol && g && Math.abs(dy) < (step.ytol ?? 1.2) && !hold) return { status: 'done', row: [0, 0, 0, 0, 0] };
    let held = 0; const mag = d < 1.5 ? Math.max(0.3, d / 1.5) : step.run === false ? 0.5 : 1;
    let [mx, mz] = d < tol * 0.5 ? [0, 0] : steerRow(w, hero, t[0], t[2], mag);
    // Take a running jump along a line through the marked centre of the gap.
    const arc=step.arc, ahead=arc?arc.z-hero.pos.z:-99;
    if(arc && ahead > -1.7){
      const slope=arc.dx/(arc.span||11);
      [mx,mz]=steerRow(w,hero,arc.x+slope*(2.4-ahead),hero.pos.z+2.4,1);
      if(g && ahead<=(step.arc.takeoff||3.6) && ahead>0)hold=16;
    }
    if (hold > 0) { held |= BIT.jump; hold--; }
    if (crouchT > 0) { held |= BIT.crouch; crouchT--; }
    if(hero.state==="ledge"&&dy>0&&f%8===0)held|=BIT.jump;
    if (g && !hold) {
      const landed = !wasGround;
      if (kind === 'jumpTo' && d <= (step.from ?? 3.4) && (dy > -3)) { hold = 16; held |= BIT.jump; }
      else if (kind === 'longJumpTo' && d <= (step.from ?? 8.5) && speedH(hero) > 5) { held |= BIT.jump | BIT.crouch; crouchT = 2; hold = 4; }
      else if (kind === 'tripleTo' && jumps < 3 && (jumps === 0 ? d <= (step.from ?? 9) && speedH(hero) > 4 : landed)) { hold = 16; held |= BIT.jump; jumps++; }
      else if (kind === 'poundAt' && d <= 1.6 && phase === 0) { hold = 16; held |= BIT.jump; phase = 1; }
      else if (gapAhead(w, hero, t) || (dy > 0.8 && d < 3.2) || stuck > 18) { hold = 14; held |= BIT.jump; stuck = 0; }
      stuck = speedH(hero) < 0.6 && d > tol ? stuck + 1 : 0;
    } else if (!g) {
      if (kind === 'wallKickTo' && (hero.state === 'wallslide' || hero.wallNormal)) { held |= BIT.jump; hold = 10; const n = hero.wallNormal; if (n) [mx, mz] = steerRow(w, hero, hero.pos.x + n.x * 3, hero.pos.z + n.z * 3, 1); }
      if (kind === 'poundAt' && phase === 1 && d < 0.6 && (hero.vel?.y ?? 0) < 1) { held |= BIT.crouch; phase = 2; }
      if (kind === 'swimTo' && hero.isSwimming && dy > 0.3 && (hero.swimSub !== 'surface' || f % 20 === 0)) held |= BIT.jump; // hold to rise, press to hop out
    }
    if (kind === 'swimTo' && hero.isSwimming && dy > 0.3 && (hero.swimSub !== 'surface' || f % 20 === 0)) held |= BIT.jump; // hold to rise, press to hop out
    if(step.holdAction)held|=BIT[step.holdAction]||0;
    if(step.dive&&d<step.dive&&hero.pos.y>t[1])held=(held&~BIT.jump)|BIT.crouch;
    wasGround = g;
    return { status: 'run', row: [mx, mz, held, 0, 0] };
  };
}
function framesFor(s) { return Math.max(1, Math.round((+s || 0) * FPS)); }
function controller(step) {
  switch (step.v) {
    case 'steer': {
      let frame = 0;
      const limit = (step.timeout ?? 60) * FPS;
      return ({ G }) => {
        if (step.until(G)) return { status: 'done', row: [0, 0, 0, 0, 0] };
        if (++frame > limit) return { status: 'fail', reason: 'steer timed out' };
        const { x, z, buttons = [] } = step.control(G, frame);
        if (![x, z].every(Number.isFinite) || buttons.some(k => !BIT[k])) return { status: 'fail', reason: 'invalid control input' };
        const axis = v => r3(Math.min(1, Math.max(-1, v)));
        return { status: 'run', row: [axis(x), axis(z), buttons.reduce((mask, k) => mask | BIT[k], 0), 0, 0] };
      };
    }
    case 'go': case 'jumpTo': case 'longJumpTo': case 'tripleTo': case 'wallKickTo': case 'climbTo': case 'swimTo': case 'poundAt': return mover(step, step.v);
    case 'spin': { let f = 0; return () => (++f > 20 ? { status: 'done', row: [0, 0, 0, 0, 0] } : { status: 'run', row: [0, 0, f <= 2 ? BIT.attack : 0, 0, 0] }); }
    case 'press': { let f = 0; const n = (step.frames || 1) + (step.hold || 0); return () => (++f > n + 1 ? { status: 'done', row: [0, 0, 0, 0, 0] } : { status: 'run', row: [0, 0, f <= n ? BIT[step.action] || 0 : 0, 0, 0] }); }
    case 'wait': { let f = 0; const n = step.until ? (step.timeout ?? 30) * FPS : framesFor(step.s); return (env) => { f++; if (step.until && step.until(env.G)) return { status: 'done', row: [0, 0, 0, 0, 0] }; if (f >= n) return step.until ? { status: 'fail', reason: 'wait: condition not met' } : { status: 'done', row: [0, 0, 0, 0, 0] }; return { status: 'run', row: [0, 0, 0, 0, 0] }; }; }
    case 'until': { const c = step.cond; const test = typeof c === 'function' ? c : (G) => condTrue(G, c); return controller({ v: 'wait', until: test, timeout: step.timeout ?? 30 }); }
    case 'look': { let f = 0; return () => (++f > step.frames ? { status: 'done', row: [0, 0, 0, 0, 0] } : { status: 'run', row: [0, 0, 0, step.dx, 0], look: true }); }
    case 'interact': { const near = mover({ to: step.target, tol: step.tol ?? 1.3, timeout: step.timeout }, 'go'); let ph = 0, f = 0;
      return (env) => { if (ph === 0) { const r = near(env); if (r.status !== 'done') return r; ph = 1; } f++; return f > 12 ? { status: 'done', row: [0, 0, 0, 0, 0] } : { status: 'run', row: [0, 0, f <= 2 ? BIT.action : 0, 0, 0] }; }; }
    case 'carry': { const seq = [controller({ v: 'interact', target: step.target }), controller({ v: 'go', to: step.to, tol: step.tol ?? 0.8 }), controller({ v: 'press', action: 'action' })]; let i = 0;
      return (env) => { const r = seq[i](env); if (r.status === 'done' && ++i < seq.length) return { ...r, status: 'run' }; return r; }; }
    case 'defeat': { let f = 0; const timeout = (step.timeout ?? 30) * FPS; let hold = 0;
      return (env) => { f++; const e = findEntity(env.w, typeof step.target === 'string' ? { group: step.target } : step.target); if (gone(e)) return { status: 'done', row: [0, 0, 0, 0, 0] }; if (f > timeout) return { status: 'fail', reason: 'defeat timed out' };
        const t = posOf(e); const d = hdist(env.hero, t); let [mx, mz] = steerRow(env.w, env.hero, t[0], t[2], d < 1 ? 0.4 : 1); let held = 0;
    if (hold > 0) { held |= BIT.jump; hold--; } else if (env.hero.grounded && d < 2.6) { if (f % 40 < 20) { hold = 14; held |= BIT.jump; } else if (f % 40 === 25) held |= BIT.attack; }
        return { status: 'run', row: [mx, mz, held, 0, 0] }; }; }
    case 'ride': { const on = mover({ to: step.target, tol: step.tol ?? 0.6, ytol: 0.8, timeout: step.timeout }, 'jumpTo'); let ph = 0, f = 0; const n = step.until ? (step.timeout ?? 40) * FPS : framesFor(step.s ?? 3);
      return (env) => { if (ph === 0) { const r = on(env); if (r.status !== 'done') return r; ph = 1; } f++; if (step.until ? step.until(env.G) : f >= n) return { status: 'done', row: [0, 0, 0, 0, 0] }; if (f >= n) return { status: 'fail', reason: 'ride: condition not met' };
        const t = resolvePoint(env.w, step.target); const d = t ? hdist(env.hero, t) : 0; return { status: 'run', row: d > 0.35 && t ? [...steerRow(env.w, env.hero, t[0], t[2], Math.min(1, d)), 0, 0, 0] : [0, 0, 0, 0, 0] }; }; }
    case 'drive': case 'race': return pointsRunner(step);
    case 'kit': case 'api': return () => ({ status: 'api', api: step.v === 'kit' ? { path: `kits.${step.kit}.${step.fn}`, args: step.args, kit: step.kit } : { path: step.path, args: step.args } });
    case 'talk': { let f = 0, opened = false, ci = 0; const timeout = (step.timeout ?? 30) * FPS;
      return (env) => { f++; const hub = env.w.ctx._npcHub; const dlg = hub?.dlg; if (dlg) opened = true; if (opened && !hub?.panel) return { status: 'done', row: [0, 0, 0, 0, 0] }; if (f > timeout) return { status: opened ? 'done' : 'fail', reason: 'talk: no talk opened' };
        if (dlg?.choices?.length && ci < step.choices.length && dlg.sel !== step.choices[ci] && f % 12 === 5) return { status: 'api', api: { path: '_npcHub.dlg.sel', set: step.choices[ci] } };
        const press = f % 12 === 0; if (press && dlg?.choices?.length) ci++; return { status: 'run', row: [0, 0, press ? BIT.action : 0, 0, 0] }; }; }
    case 'checkpoint': return () => ({ status: 'done', mark: true });
    default: return () => ({ status: 'fail', reason: 'unknown verb ' + step.v });
  }
}
function pointsRunner(step) {
  let pts = null, i = 0, cur = null, lap = 0;
  return (env) => {
    if (!pts) {
      if (step.v === 'race') {
        const rings = ents(env.w).filter((e) => e.part?.type === 'race_ring').sort((a, b) => (+a.part.props.index || 0) - (+b.part.props.index || 0)).map(posOf);
        const fin = ents(env.w).find((e) => ['finish_line', 'race_finish'].includes(e.part?.type)); const laps = step.laps ?? env.w.level.settings?.race?.laps ?? 1;
        pts = []; for (let k = 0; k < laps; k++) pts.push(...rings, ...(fin ? [posOf(fin)] : []));
      } else if (typeof step.path === 'string') { const tr = env.w.ctx.motion?.track?.(step.path); if (!tr) return { status: 'fail', reason: 'drive: no track ' + step.path }; pts = tr.sample(step.step ?? 3).map((p) => (Array.isArray(p) ? p : [p.x, p.y, p.z])); }
      else pts = step.path.map((p) => resolvePoint(env.w, p));
    }
    if (i >= pts.length) return step.v === 'race' ? (env.G.phase() === 'clear' || lap++ > 600 ? { status: 'done', row: [0, 0, 0, 0, 0] } : { status: 'run', row: [0, 0, 0, 0, 0] }) : { status: 'done', row: [0, 0, 0, 0, 0] };
    if (!cur) cur = mover({ to: pts[i], tol: step.tol ?? 2.5, ytol: 99, timeout: step.timeout ?? 30 }, 'go');
    const r = cur(env); if (r.status === 'done') { i++; cur = null; return { status: 'run', row: [0, 0, 0, 0, 0] }; } return r;
  };
}
function condTrue(G, c) {
  const s = G.save; const m = /^(flag|var):([^<>=!]+)(?:(>=|<=|==|>|<)(-?[\d.]+))?$/.exec(String(c));
  if (c === 'cleared') return G.phase() === 'clear' || s.isCleared(G.levelId());
  if (!m) return false;
  if (m[1] === 'flag') return !!(s.getFlag(m[2]) || G.world()?.ctx?.rules?.flags?.get?.(m[2]));
  const v = G.world()?.ctx?.rules?.vars?.get?.(m[2]) ?? s.getVar(m[2]); const n = +m[4];
  return m[3] === '>=' ? v >= n : m[3] === '<=' ? v <= n : m[3] === '>' ? v > n : m[3] === '<' ? v < n : m[3] === '==' ? v === n : !!v;
}
// api calls: a dotted path on world.ctx; `set` assigns, otherwise the function is called with args. Returns a serialisable result.
export function callApi(w, call) {
  const parts = call.path.split('.'); let o = w.ctx;
  for (let i = 0; i < parts.length - 1; i++) { o = o?.[parts[i]]; if (o == null) throw new Error(`api: ${call.path} not found`); }
  const k = parts[parts.length - 1];
  if ('set' in call) { o[k] = call.set; return null; }
  if (typeof o[k] !== 'function') throw new Error(call.kit ? `kit "${call.kit}" has no ${k}() bot API (request it from the kit owner, V3_WAVE5 1.5)` : `api: ${call.path} is not a function`);
  const r = o[k](...(call.args || [])); try { return JSON.parse(JSON.stringify(r ?? null)); } catch (e) { return null; }
}

// ------------------------------------------------------------------ route runner
export function checkExpect(G, levelId, ex = {}) {
  const s = G.save; const out = [];
  if (ex.cleared && !s.isCleared(levelId)) out.push(`${levelId} not cleared`);
  for (const pid of ex.stars || []) if (!s.isGot(levelId, pid)) out.push(`${levelId}: star ${pid} not got`);
  for (const pid of ex.pids || []) if (!s.isGot(levelId, pid)) out.push(`${levelId}: ${pid} not got`);
  for (const [k, n] of Object.entries(ex.kinds || {})) { const have = typeof s.gotBy === 'function' ? s.gotBy(k, levelId) : 0; if (have < n) out.push(`${levelId}: ${k} ${have}/${n}`); }
  for (const f of ex.flags || []) if (!s.getFlag(f)) out.push(`flag ${f} not set`);
  for (const [k, n] of Object.entries(ex.vars || {})) if (s.getVar(k) < n) out.push(`var ${k} ${s.getVar(k)} < ${n}`);
  return out;
}
export function runRoute(G, route, o = {}) {
  const levelId = o.levelId || G.levelId(); const maxDeaths = o.maxDeaths ?? 3;
  const segs = []; let seg = null; let prevHeld = 0, frames = 0, deaths = 0, usedLook = false, reason = '', ok = true;
  const newSeg = () => { seg = { kind: 'frames', frames: [], trace: [] }; segs.push(seg); };
  const frame = (row) => {
    if (!seg || seg.kind !== 'frames') newSeg();
    prevHeld = applyRow(G.input, row, prevHeld); G.step(1 / 60); frames++;
    const p = G.hero()?.pos; seg.frames.push(row); seg.trace.push(p ? [r3(p.x), r3(p.y), r3(p.z)] : [0, 0, 0]);
  };
  const steps = route.steps || []; let i = 0, mark = 0, ctl = null; const cap = (o.maxSeconds ?? 600) * 60;
  while (i < steps.length && frames < cap) {
    if (G.phase() === 'clear' || !G.world()) break;
    const hero = G.hero(); if (!hero) { reason = 'no hero'; ok = false; break; }
    if (hero.dead) {
      deaths++; if (deaths > maxDeaths) { ok = false; reason = `died ${deaths} times (step ${i + 1} ${steps[i].v})`; break; }
      let n = 0; while (G.hero()?.dead && n++ < 300) frame([0, 0, 0, 0, 0]);
      i = mark; ctl = null; continue;
    }
    if (!ctl) ctl = controller(steps[i]);
    const r = ctl({ G, w: G.world(), hero });
    if (r.look) usedLook = true;
    if (r.status === 'api') {
      seg = { kind: 'api', calls: [] }; segs.push(seg); let res;
      try { res = callApi(G.world(), r.api); } catch (e) { ok = false; reason = e.message; break; }
      seg.calls.push({ ...r.api, result: res }); seg = null;
      if (steps[i].v === 'kit' || steps[i].v === 'api') { i++; ctl = null; }
      continue;
    }
    if (r.status === 'fail') { ok = false; reason = `step ${i + 1} (${steps[i].v}): ${r.reason}`; break; }
    if (r.row) frame(r.row);
    if (r.status === 'done') { if (r.mark) mark = i + 1; i++; ctl = null; }
  }
  if (frames >= cap) { ok = false; reason = reason || 'route ran out of time'; }
  for (let k = 0; k < (o.settle ?? 30) && G.world() && G.phase() !== 'clear'; k++) frame([0, 0, 0, 0, 0]);
  const expectFails = checkExpect(G, levelId, route.expect);
  if (expectFails.length) { ok = false; reason = reason || expectFails.join('; '); }
  return { ok, reason, frames, deaths, usedLook, segments: segs, expectFails, cleared: G.save.isCleared(levelId) };
}

export function replayGolden(G, gold) {
  let prevHeld = 0, maxE = 0, first = -1, n = 0; const errs = [];
  for (const s of gold.segments || []) {
    if (s.kind === 'api') { for (const c of s.calls) { try { callApi(G.world(), c); } catch (e) { errs.push(e.message); } } continue; }
    for (let k = 0; k < s.frames.length; k++) {
      if (!G.world()) { errs.push('world gone at frame ' + n); break; }
      prevHeld = applyRow(G.input, s.frames[k], prevHeld); G.step(gold.dt || 1 / 60);
      const p = G.hero()?.pos; const t = s.trace[k];
      if (p && t) { const e = Math.hypot(p.x - t[0], p.y - t[1], p.z - t[2]); if (e > 0.01 && first < 0) first = n; if (e > maxE) maxE = e; }
      n++;
    }
  }
  const expectFails = checkExpect(G, gold.level, gold.expect);
  return { ok: maxE <= GOLD_TOL && !errs.length && !expectFails.length, maxE, first, frames: n, errs, expectFails };
}

// ------------------------------------------------------------------ files
export const ROUTES_DIR = (id) => path.join(ROOT, 'dev/qa/games', id);
export const GOLDEN_DIR = (id) => path.join(ROOT, 'dev/qa/replays/games', id);
export const goldenFile = (id, key) => path.join(GOLDEN_DIR(id), String(key).replace(/[^\w.-]+/g, '__') + '.json');
export async function loadRoutes(id) {
  const dir = ROUTES_DIR(id); if (!fs.existsSync(dir)) return {};
  const out = {};
  for (const f of fs.readdirSync(dir).filter((x) => /^routes.*\.mjs$/.test(x)).sort()) {
    const m = await import(path.join(dir, f)); const r = m.default || m.routes || {};
    for (const [k, v] of Object.entries(r)) { if (k in out) throw new Error(`${id}: route ${k} defined twice (${f})`); out[k] = { ...v, file: f }; }
  }
  return out;
}
