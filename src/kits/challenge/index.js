// W3-09 Challenge kit (CONTRACTS3.md section 17). Loaded on demand when a level uses a `ch_` part (or level.ext.challenge).
// install(ctx, world) runs on every World build / restart and returns the service at ctx.kits.challenge:
//   create(part, ctx) -> Entity for every ch_ part of src/parts/kit_challenge.js (parts.js)
//   course(name) -> Course (course.js)   courses.all()   addScore(n)   addTime(sec)   failRunning(reason)   retry()
//   beats() -> float beats of the level Beat Clock (ctx.beat; one is installed when the music system has not made one)
//   setBpm(bpm) (Beat Conductor)   group(key) -> shared bag for sets (bells, hoops, sequence / trail blocks)
//   addChallenge(e) -> {cleared}   maxScore()   ui (ui.js)
// System 'challenge' (phase world): course clocks, clear conditions, instant retry (the Retry action while a course is
// running / done / failed restarts the level at once), ghost of the best run, HUD.
import { createPart, CH_CLASSES } from './parts.js';
import { createCourses } from './course.js';
import { createChallengeUi } from './ui.js';
import { createBeatClock } from '../../audio/beat.js';
import { levelBpm } from '../../systems/behaviors.js';

export const id = 'challenge';
export { CH_CLASSES };
const clampBpm = (b) => Math.max(60, Math.min(200, +b || 120));

export function install(ctx, world) {
  const level = ctx.level || world?.level || {};
  const parts = Array.isArray(level.parts) ? level.parts : [];
  const K = {
    id, ctx, world, score: 0, challenges: [], groups: new Map(), bpm: 0, disposed: false, offs: [], _retrying: false,
    group(k) { let g = K.groups.get(k); if (!g) K.groups.set(k, (g = {})); return g; },
    addChallenge(e) { const c = { e, cleared: false }; K.challenges.push(c); return c; },
    create(part, c) { try { return createPart(part, c || ctx, K); } catch (e) { console.error('[challenge] create ' + part?.type, e); return undefined; } },
    fire(trigger, payload = {}) { try { ctx.rules?.fire?.(trigger, payload); } catch (e) { /* ignore */ } try { ctx.events?.emit?.('challenge:' + trigger, payload); } catch (e) { /* ignore */ } },
    sfx(name, o) { try { ctx.audio?.play?.(name, { volume: 0.6, ...(o || {}) }); } catch (e) { /* ignore */ } },
    beats() { const b = ctx.beat, t = Number.isFinite(ctx.time) ? ctx.time : 0; if (b?.at) return b.at(t); return t * levelBpm(ctx) / 60; },
    setBpm(bpm) { K.bpm = clampBpm(bpm); try { if (ctx.beat?.setBpm && ctx.beat.bpm !== K.bpm) ctx.beat.setBpm(K.bpm); } catch (e) { /* ignore */ } },
    addScore(n, quiet) { n = Math.round(+n || 0); if (!n) return; K.score += n; if (!quiet) for (const c of K.courses.running()) c.score += n; try { ctx.game?.score?.add?.('player', n, 'challenge'); } catch (e) { /* ignore */ } },
    addTime(sec) { for (const c of K.courses.running()) { c.time = Math.max(0, c.time + sec); K.ui?.splitFlash(c.time, sec); } },
    failRunning(reason) { for (const c of K.courses.running()) c.fail(reason); },
    retry() {
      if (K._retrying || K.disposed || ctx.lives?.holding) return; K._retrying = true;
      const go = () => { try { if (world?.restart) world.restart(); else ctx.hud?.handlers?.onRestart?.(); } catch (e) { console.error('[challenge] retry', e); } };
      try { (globalThis.queueMicrotask || ((f) => Promise.resolve().then(f)))(go); } catch (e) { go(); }
    },
    maxScore() { // what a perfect run can collect (auto gold for Score courses)
      let s = 0; for (const p of parts) { const pr = p?.props || {}; switch (p?.type) {
        case 'ch_gem': s += +pr.value || 100; break; case 'ch_gem_ring': s += (+pr.points || 500) + 20 * (+pr.count || 8); break;
        case 'ch_timer_bell': s += +pr.points || 500; break; case 'ch_timer_coin': s += 50; break; case 'ch_fire_ring': s += +pr.points || 200; break;
        case 'ch_goal_flag': case 'ch_goal_pole': s += +pr.bonus || 1000; break; case 'ch_hoop': s += 30; break; default: } }
      return s;
    },
  };
  // ---- beat clock: the music system's ctx.beat when present, else our own (pure f(ctx.time)); a conductor sets the tempo
  const cond = parts.find((p) => p?.type === 'ch_beat_conductor' && +p.props?.bpm > 0);
  if (cond) K.bpm = clampBpm(cond.props.bpm);
  if (!ctx.beat) { const sb = +level.settings?.bpm; try { ctx.beat = createBeatClock(ctx, { bpm: K.bpm || (sb >= 60 && sb <= 200 ? sb : 120), sig: +level.settings?.timeSig === 3 ? 3 : 4 }); } catch (e) { /* ignore */ } }
  else if (K.bpm) K.setBpm(K.bpm);
  K.courses = createCourses(K); K.course = (name) => K.courses.get(name);
  K.ui = createChallengeUi(K);
  // ---- events: hits (no-hit), defeats (pacifist), deaths (instant retry)
  const on = (name, fn) => { try { const off = ctx.events?.on?.(name, fn); K.offs.push(typeof off === 'function' ? off : () => { try { ctx.events?.off?.(name, fn); } catch (e) { /* ignore */ } }); } catch (e) { /* ignore */ } };
  on('playerHurt', (p) => { if (p && p.amount === 0 && !p.powerupLost) return; for (const c of K.courses.running()) c.onHurt(); });
  on('playerDied', () => { for (const c of K.courses.all()) if (c.state === 'running' && (c.cfg.retry || 'instant') === 'instant' && c.start) { K._deathRetry = 0.9; } });
  let armed = false, groupsHooked = false;
  // checkpoint rewind (play/rewind.js): a run's clock, hits and recorded ghost carry on over a death, so times and medals stay honest
  ctx.rewind?.add({
    name: 'courses',
    keep: () => K.courses.running().map((c) => ({ c, time: c.time, rawTime: c.rawTime, hits: c.hits, samples: c.samples.slice(), sampleT: c.sampleT })),
    put: (list) => { for (const { c, ...v } of list) if (c.state === 'running') Object.assign(c, v); },
  });
  const sys = {
    update(dt) {
      if (K.disposed) return;
      if (K.pendingWin) { K.pendingWin = false; ctx.game?.win?.(); return; }
      if (!armed) { armed = true; for (const c of K.courses.all()) c.arm(); const any = K.courses.all().some((c) => c.start && (c.cfg.retry || 'instant') === 'instant'); if (any && ctx.input) ctx.input.instantRetry = true; }
      if (!groupsHooked && ctx.rules?.groups?.onChange) { groupsHooked = true; try { const off = ctx.rules.groups.onChange((e, kind) => { if (kind === 'defeated') for (const c of K.courses.running()) c.onDefeat(); }); if (typeof off === 'function') K.offs.push(off); } catch (e) { /* ignore */ } }
      if (K.bpm && ctx.beat?.setBpm && ctx.beat.bpm !== K.bpm) K.setBpm(K.bpm); // the music system replaced ctx.beat
      K.courses.update(dt);
      if (K._deathRetry > 0) { K._deathRetry -= dt; if (K._deathRetry <= 0) K.retry(); }
      const press = ctx.input?.respawn?.pressed;
      if (press) for (const c of K.courses.all()) { if (c.start && c.state !== 'idle' && (c.cfg.retry || 'instant') === 'instant') { K.retry(); break; } }
    },
    frameUpdate(dt) { if (K.disposed) return; try { K.courses.frame(dt); } catch (e) { console.error('[challenge ghost]', e); } try { K.ui.frame(dt); } catch (e) { console.error('[challenge ui]', e); } },
    dispose() { K.dispose(); },
  };
  K.dispose = () => { if (K.disposed) return; K.disposed = true; for (const f of K.offs) { try { f(); } catch (e) { /* ignore */ } } K.offs.length = 0; try { K.courses.dispose(); } catch (e) { /* ignore */ } try { K.ui.dispose(); } catch (e) { /* ignore */ } };
  try { ctx.registerSystem?.(sys, { phase: 'world', name: 'challenge', pausable: true, builtin: true }); } catch (e) { console.error('[challenge] registerSystem', e); }
  K.system = sys;
  return K;
}
export default { id, install };
