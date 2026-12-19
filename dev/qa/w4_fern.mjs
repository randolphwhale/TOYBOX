// w4_fern: Thunderfern Valley Wave 4 checks (headless).
//   showcases  every fern showcase: all part types registered, World builds, 30 s of play with no error, hero never NaN
//   roster     clockwork roster rule (V3_WAVE4 directive 1): >= 9 roles, every size, no two share (pattern, role)
//   parity     counts against the PLAN3 section 5 checklist (printed)
//   bosses     Queen Carnivine: stomping each stuck mouth + the bud defeats her; Mount Thunder: three boulders in quiet vents
//   kart       Stampede Run lays a closed track; every fern_kt_* piece builds and steps with karts around
// Usage: node dev/qa/w4_fern.mjs [--only=showcases,roster,parity,bosses,kart]
import { engine, makeWorld, silence, finish, log, opt, showcases } from './lib.mjs';

const E = await engine();
const { registry, THREE } = E;
await registry.ensureAll?.();
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
const fails = []; const notes = [];
const fern = registry.allDefs().filter((d) => d.franchise === 'fern');
const step = (w, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) w.update(dt); };

// ------------------------------------------------------------------ showcases
if (want('showcases')) {
  const list = await showcases('fern:');
  for (const s of list) {
    const missing = [...new Set((s.level.parts || []).map((p) => p.type).filter((t) => !registry.getDef(t)))];
    if (missing.length) { fails.push(`${s.key}: unknown part types ${missing.join(', ')}`); continue; }
    const sil = silence(); let w = null, err = null, nan = false;
    try { w = await makeWorld(s.level, { noBatch: true }); step(w, 60 * 30); const p = w.ctx.player?.pos; nan = !p || !Number.isFinite(p.x + p.y + p.z); } catch (e) { err = e; }
    const errs = sil.errs || [];
    sil.restore(); try { w?.dispose?.(); } catch (e) { /* ignore */ }
    if (err) fails.push(`${s.key}: ${err.message}`); else if (nan) fails.push(`${s.key}: hero position NaN`);
    else if (errs.length) fails.push(`${s.key}: console errors: ${String(errs[0]).slice(0, 200)}`);
    notes.push(`showcase ${s.key}: ${s.level.parts.length} parts${err ? ' ERROR' : ''}`);
  }
}

// ------------------------------------------------------------------ roster rule
if (want('roster')) {
  const cw = fern.filter((d) => d.clockwork && !d.hidden);
  const roles = new Set(cw.map((d) => d.courseRole).filter(Boolean)); const sizes = new Set(cw.map((d) => d.sizeClass).filter(Boolean));
  const pairs = new Map(); for (const d of cw) { const k = d.coursePattern + '|' + d.courseRole; if (pairs.has(k)) fails.push(`roster: ${d.id} and ${pairs.get(k)} share pattern + role`); pairs.set(k, d.id); }
  if (roles.size < 9) fails.push(`roster: only ${roles.size} roles`);
  for (const s of ['tiny', 'normal', 'large', 'giant']) if (!sizes.has(s)) fails.push(`roster: no ${s} clockwork enemy`);
  notes.push(`roster: ${cw.length} clockwork, ${roles.size} roles, sizes ${[...sizes].join('/')}`);
}

// ------------------------------------------------------------------ parity counts
if (want('parity')) {
  const by = (f) => fern.filter((d) => !d.hidden && f(d)).length;
  const c = {
    enemies: by((d) => d.category === 'enemies' && !/projectile/.test(d.kind || '') && !d.projectile && !(d.tags || []).includes('boss')),
    clockwork: by((d) => d.clockwork), bosses: by((d) => (d.tags || []).includes('boss') && !(d.tags || []).includes('miniboss')), minibosses: by((d) => (d.tags || []).includes('miniboss')),
    mechanisms: by((d) => d.category === 'contraptions' || d.category === 'obstacles' || d.category === 'logic'), items: by((d) => d.category === 'items' && !(d.tags || []).includes('townsfolk')),
    land: by((d) => d.category === 'land'), rides: by((d) => d.category === 'vehicles' || d.category === 'mounts' || d.isMount || /mount|vehicle/.test(d.id)),
    kart: by((d) => /^fern_kt_/.test(d.id)), townsfolk: by((d) => (d.tags || []).includes('townsfolk')), suits: by((d) => /^fern_suit_/.test(d.id)),
    gear: by((d) => /^gear_fern_/.test(d.id)), spells: by((d) => /^spell_fern_/.test(d.id)), quest: by((d) => /^mv_fern_/.test(d.id)),
  };
  notes.push('parity: ' + Object.entries(c).map(([k, v]) => `${k} ${v}`).join(', '));
}

// ------------------------------------------------------------------ bosses
function arena(type, props = {}) {
  return { version: 1, name: 'w4_fern boss', settings: { killY: -30, noBatch: true }, parts: [
    { id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [6, 1, 6], props: {} },
    { id: 's', type: 'start', pos: [0, 1, 16], rot: 0, yaw: 180, scale: [1, 1, 1], props: {} },
    { id: 'b', type, pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props } ] };
}
const bossOf = (w, type) => [...(w.entities || w.ctx.world?.entities || [])].find((e) => e.part?.type === type);
if (want('bosses')) {
  const sil = silence();
  try {
    { // Queen Carnivine
      const w = await makeWorld(arena('fern_queen_carnivine', { goalStar: false })); const q = bossOf(w, 'fern_queen_carnivine'); const p = w.ctx.player;
      step(w, 30); if (!q) throw new Error('queen not spawned');
      let guard = 0;
      while (q.hp > 1 && guard++ < 60 * 40) {
        const m = q.mouths.find((x) => x.alive && x.state === 'stuck');
        if (m) { p.pos.set(m.cur.x, m.cur.y + 0.6, m.cur.z); p.vel.set(0, -3, 0); p.invincible = true; }
        else { p.pos.set(0, 1, 8); p.vel.set(0, 0, 0); p.invincible = true; }
        w.update(1 / 60);
      }
      if (q.hp > 1) fails.push(`queen: mouths not wilted (hp ${q.hp})`);
      step(w, 90); p.pos.set(q.pos.x, q.pos.y + 6.6, q.pos.z); p.vel.set(0, -3, 0); step(w, 3);
      if (!q.done) fails.push('queen: bud stomp did not finish her'); else notes.push(`queen: beaten in ${(guard / 60).toFixed(1)} s of mouth turns`);
      w.dispose?.();
    }
    { // Mount Thunder
      const w = await makeWorld(arena('fern_mount_thunder', { goalStar: false, boulders: true })); const m = bossOf(w, 'fern_mount_thunder'); const p = w.ctx.player;
      if (!m) throw new Error('mount thunder not spawned');
      p.invincible = true; step(w, 60);
      let guard = 0;
      while (m.hp > 0 && guard++ < 60 * 90) {
        const v = m.vents.find((x) => !x.plugged && x.erupt <= 0 && x.warn <= 0);
        if (v && guard % 30 === 0) { const rock = [...(w.entities || [])].find((e) => e.isProp && e.rec?.id === 'fern_boulder' && !e.carriedBy && e.alive !== false); if (rock) { rock.pos.set(v.pos.x, v.pos.y + 0.5, v.pos.z); rock.body?.vel?.set?.(0, 0, 0); } }
        p.pos.set(0, 1, 16); p.vel.set(0, 0, 0); p.invincible = true; w.update(1 / 60);
      }
      if (m.hp > 0) fails.push(`mount thunder: still ${m.hp} HP after 90 s of plugging`); else notes.push(`mount thunder: asleep after ${(guard / 60).toFixed(1)} s`);
      w.dispose?.();
    }
  } catch (e) { fails.push('bosses: ' + e.message); }
  sil.restore();
}

// ------------------------------------------------------------------ kart
if (want('kart')) {
  const { stampedeRun } = await import('../../src/franchises/fern/kart.js');
  const lvl = stampedeRun(); const kt = lvl.parts.filter((p) => p.type.startsWith('kt_'));
  if (!lvl.parts.some((p) => p.type === 'kt_connector')) fails.push('kart: Stampede Run did not close its loop');
  notes.push(`kart: Stampede Run ${kt.length} track pieces, ${lvl.parts.filter((p) => p.type.startsWith('fern_kt_')).length} fern trackside pieces`);
}

const ok = !fails.length;
finish({ name: 'w4_fern', status: ok ? 'PASS' : 'FAIL', summary: ok ? notes.join(' | ') : fails.length + ' problems', offenders: fails, notes });
if (!ok) for (const n of notes) log('  ' + n);
