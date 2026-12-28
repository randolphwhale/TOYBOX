// F3 (Aiming) harness. Measures where aimed shots actually go versus the crosshair, for every aim path in the game:
//   - every ranged weapon family (loadout ranged path + franchise onUse gear that fires projectiles)
//   - spell projectiles (+ placement error of point-targeted spells)
//   - thrown props (carry.throw while aiming)
//   - craft guns (flight reticle vs where the shots go)
//   - aim-service math (ballistic solve, parallax correction, crosshair screen point incl. devicePixelRatio / letterbox)
// The crosshair point is computed INDEPENDENTLY here (camera centre ray vs world + actors), never through src/systems/aim.js.
// Run: node dev/qa/f3_aim.mjs [--json] [--quick] [--family=weapons|spells|throws|craft|math] [--verbose]
import * as L from './lib.mjs';

const { log, flag, opt, r2, pct } = L;
const QUICK = flag('quick'), VERBOSE = flag('verbose'), FAMILY = opt('family', ''), ONLY = opt('only', '');
const E = await L.engine();
const { THREE } = E;
const api = await import('../../src/systems/api.js');
const pk = await import('../../src/systems/projectileKit.js');
const { MASK } = await import('../../src/core/constants.js');
let aimMod = null; try { aimMod = await import('../../src/systems/aim.js'); } catch (e) { aimMod = null; }

const W = 1280, H = 720; // screen used for pixel errors
const DISTS = [2, 10, 40];
const want = (f) => !FAMILY || FAMILY === f;

// ------------------------------------------------------------------ projectile tracking (closest approach of the path to P)
const tracked = new Set();
const track = (Shot) => { const origUpdate = Shot.prototype.update;
Shot.prototype.update = function (dt, ctx) {
  const a = this.pos.clone().setY(this.pos.y + this.rec.radius);
  const r = origUpdate.call(this, dt, ctx);
  const b = this.pos.clone().setY(this.pos.y + this.rec.radius);
  // track from the first frame: a fast shot can cross the crosshair point (or, with the W3-12 burrowing trait, tunnel through the
  // wall it is on) during the firing frames, before follow() starts; those segments are kept in _pre and prepended
  if (this._trk) this._trk.segs.push([a, b]); else (this._pre || (this._pre = [])).push([a, b]);
  return r;
}; };
track(pk.ProjectileEntity);
track((await import('../../src/systems/discus.js')).DiscusShot); // it flies by an update of its own, which never calls the one above
const origImpact = pk.ProjectileEntity.prototype.impact;
pk.ProjectileEntity.prototype.impact = function (entity, point, normal, expired) {
  if (this._trk && !this._trk.impact) { this._trk.impact = (point || this.center(new THREE.Vector3())).clone(); this._trk.entity = entity; this._trk.expired = expired; }
  return origImpact.call(this, entity, point, normal, expired);
};
function segClosest(a, b, p) { const ab = b.clone().sub(a), t = ab.lengthSq() > 1e-12 ? Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())) : 0; return a.clone().addScaledVector(ab, t); }

// ------------------------------------------------------------------ world
const part = (id, type, pos, o = {}) => ({ id, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
function level(D, extra = []) {
  // ground top at y = 1 (ground_slab 8x1x8 scaled), player at z = 0 facing +Z, a big wall whose near face is at z = D
  return { version: 1, name: 'f3 aim range', settings: { sky: 'day', killY: -40, timeLimit: 0, noBatch: true, realRandom: true }, parts: [
    part('g', 'ground_slab', [0, 0, 20], { scale: [30, 1, 30] }),
    part('s', 'start', [0, 1, 0], { yaw: 0 }),
    part('wall', 'block', [0, 1, D + 0.5], { scale: [80, 40, 1] }),
    ...extra,
  ] };
}
async function makeWorld(D, extra) {
  const s = L.silence();
  let w; try { w = await L.makeWorld(level(D, extra), { aspect: W / H, noBatch: true }); } finally { s.restore(); }
  const inp = L.stubInput(); L.setInput(w, inp);
  w.ctx.camera?.camera && (w.ctx.camera.camera.aspect = W / H, w.ctx.camera.camera.updateProjectionMatrix());
  step(w, 2);
  return { w, ctx: w.ctx, inp, base: new Set(w.entities) };
}
const step = (w, n = 1) => { const s = L.silence(); try { for (let i = 0; i < n; i++) w.update(1 / 60); } finally { s.restore(); } };

// independent crosshair point: camera centre ray, starting at the hero's depth, vs SOLID colliders and live actors
function crosshair(ctx) {
  const cam = ctx.camera.camera; cam.updateMatrixWorld(true);
  const o = cam.getWorldPosition(new THREE.Vector3()), d = cam.getWorldDirection(new THREE.Vector3());
  const p = ctx.player, chest = new THREE.Vector3(p.pos.x, p.pos.y + 1.2, p.pos.z);
  const skip = Math.max(0, chest.clone().sub(o).dot(d));
  let best = 200, ent = null;
  const h = ctx.world.raycast(o.clone().addScaledVector(d, skip), d, 200 - skip, MASK.SOLID);
  if (h) best = skip + h.dist;
  for (const e of ctx.entities) {
    if (!e.isActor || e === p || e.isProjectile || e.dead || !e.body || e.isProp) continue;
    const r = e.body.radius ?? 0.5, hh = e.body.height ?? 1;
    const ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = d.x * d.x + d.z * d.z; if (a < 1e-9) continue;
    const bq = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, disc = bq * bq - a * c; if (disc < 0) continue;
    const t = (-bq - Math.sqrt(disc)) / a; if (t < skip || t > best) continue;
    const y = o.y + d.y * t; if (y < e.pos.y || y > e.pos.y + hh) continue;
    best = t; ent = e;
  }
  return { o, d, P: o.clone().addScaledVector(d, best), dist: best, ent };
}
// pixel distance between the screen centre and the projection of point q (camera as it is now)
function px(ctx, q, cam = ctx.camera.camera) { const v = q.clone().project(cam); return Math.hypot(v.x * W / 2, v.y * H / 2); }
const camAt = (ctx) => { const c = ctx.camera.camera.clone(); c.updateMatrixWorld(true); return c; };

// hero aiming: aim held, camera yaw / pitch set, settle
function aimAt(env, yaw, pitch, side = 1) {
  const { w, ctx, inp } = env;
  inp.aim.held = true; inp.aim.pressed = true;
  for (let i = 0; i < 40; i++) {
    ctx.camera.yaw = yaw; ctx.camera.pitch = pitch;
    if (ctx.camera.rig) ctx.camera.rig.sideSign = side;
    step(w, 1);
  }
}
function resetHero(env) {
  // every case starts clean: anything an earlier case spawned (stuck arrows, traps, summons, clouds) is removed
  const s = L.silence();
  try { for (const e of [...env.ctx.entities]) if (!env.base.has(e) && e !== env.ctx.player) { try { env.ctx.despawn?.(e); } catch (er) {} } env.w.update(1 / 60); env.w.update(1 / 60); } finally { s.restore(); }
  if (env.w.timeScale !== undefined) env.w.timeScale = 1;
  try { env.ctx.spells?.clearEffects?.(); } catch (e) {}
  const p = env.ctx.player; if (p.scale !== 1 && typeof p.setScale === 'function') { try { p.setScale(1); } catch (e) {} } p.pos.set(0, 1.02, 0); p.vel.set(0, 0, 0); p.yaw = 0; p.hp = p.maxHp ?? p.hp; p.invincible = true;
  if (p.mounted) p.dismount?.(true);
}
function newShots(ctx, before) { return ctx.entities.filter((e) => e.isProjectile && !before.has(e) && e.alive !== false); }
// run frames until all tracked shots are gone (or limit); return per-shot closest approach to P
function follow(env, shots, P, maxT = 3.2) { // miss = closest approach of the shot's centre path minus its radius (its body touches P)
  for (const s of shots) { const c0 = s.pos.clone().setY(s.pos.y + s.rec.radius); s._trk = { segs: [...(s._pre || []), [c0, c0.clone()]], impact: null, v0: s.body?.vel?.length() || 0, d0: (s.body?.vel?.clone() || new THREE.Vector3(0, 0, 1)).normalize(), c0 }; }
  const { w, ctx } = env;
  for (let t = 0; t < maxT && shots.some((s) => s.alive !== false && !s._done); t += 1 / 60) step(w, 1);
  return shots.map((s) => {
    let best = Infinity, bp = null;
    for (const [a, b] of s._trk.segs) { const c = segClosest(a, b, P); const d = c.distanceTo(P); if (d < best) { best = d; bp = c; } }
    const segs = s._trk.segs, first = segs[0]?.[0], last = segs[segs.length - 1]?.[1];
    let far = 0, farP = last; for (const [, b] of segs) { const d = b.distanceTo(first); if (d > far) { far = d; farP = b; } }
    // out of reach: the shot expired (short-range spray, lob that dies early) before it could get to P -> judge its heading
    // boomerangs (and W3-12 'returning' shots, _cbReturn) curve home by design: judged by their launch heading
    const short = !!first && s._trk.v0 > 1e-3 && (s.rec?.returns || s._cbReturn || ((s._trk.expired || s.caught) && far < first.distanceTo(P) - 0.5));
    const heading = first ? s._trk.d0.angleTo(P.clone().sub(first)) * 57.2958 : NaN; // launch direction vs the crosshair point
    // arcing shot: can it reach P at all at its launch speed? (v^4 >= g (g x^2 + 2 y v^2)); if not, judge its bearing only
    const g = (s.rec?.gravity || 0) * (env.ctx.gravityScale ?? 1), v = s._trk.v0;
    let reach = true;
    if (g > 0 && first) { const x = Math.hypot(P.x - first.x, P.z - first.z), y = P.y - first.y; reach = v ** 4 >= g * (g * x * x + 2 * y * v * v); }
    const bearing = first && farP ? Math.abs(Math.atan2(Math.sin(Math.atan2(farP.x - first.x, farP.z - first.z) - Math.atan2(P.x - first.x, P.z - first.z)), Math.cos(Math.atan2(farP.x - first.x, farP.z - first.z) - Math.atan2(P.x - first.x, P.z - first.z)))) * 57.2958 : NaN;
    if (!reach && s._trk.v0 > 1e-3) return { miss: NaN, at: bp, short: true, heading: bearing, unreachable: true };
    if (g > 0 && short) return { miss: NaN, at: bp, short: true, heading: bearing }; // a lob that expires mid-air: judge its bearing
    return { miss: Math.max(0, best - (s.rec?.radius ?? 0)), at: bp, impact: s._trk.impact, entity: s._trk.entity, short, heading };
  });
}

// ------------------------------------------------------------------ cases (camera framings)
const FRAMES = QUICK ? [{ yaw: 0, pitch: 0.05, side: 1 }] : [
  { yaw: 0, pitch: 0.05, side: 1, tag: 'level' },
  { yaw: 0.3, pitch: -0.12, side: 1, tag: 'up-right' },
  { yaw: -0.25, pitch: 0.18, side: -1, tag: 'down-left, shoulder swapped' },
];

const results = { weapons: [], spells: [], throws: [], craft: [], actors: [], math: [] };
const offenders = [];
const summarize = (rows, key = 'miss') => { const v = rows.map((r) => r[key]).filter(Number.isFinite); return { n: v.length, p50: r2(pct(v, 50)), p90: r2(pct(v, 90)), max: r2(Math.max(0, ...v)) }; };

// ------------------------------------------------------------------ 1. weapons
async function weapons() {
  const list = api.allWeapons().filter((r) => (r.kind === 'ranged' && r.projectile) || (typeof r.onUse === 'function' && r.kind === 'ranged'));
  const pick = ONLY ? list.filter((r) => ONLY.split(',').includes(r.id)) : QUICK ? list.filter((_, i) => i % 6 === 0) : list;
  for (const D of DISTS) {
    const env = await makeWorld(D); const { ctx, inp } = env;
    for (const rec of pick) {
      for (const fr of FRAMES) {
        resetHero(env);
        try { ctx.equipment.reset?.(); } catch (e) {}
        const s = L.silence(); try { ctx.equipment.give(rec.id); } finally { s.restore(); }
        if (ctx.equipment.active !== rec.id) { const i = ctx.equipment.list.indexOf(rec.id); if (i >= 0) ctx.equipment.select(i); }
        if (ctx.equipment.active !== rec.id) continue;
        aimAt(env, fr.yaw, fr.pitch, fr.side);
        if (!ctx.player.loadout?.aiming) { results.weapons.push({ id: rec.id, D, tag: fr.tag, miss: NaN, note: 'no aim' }); continue; }
        const X = crosshair(ctx); const cam0 = camAt(ctx);
        const before = new Set(ctx.entities);
        const lo = ctx.player.loadout; lo.cd = 0; lo.reloadT = 0;
        inp.attack.pressed = true; inp.attack.held = true;
        const hold = rec.charge > 0 ? Math.ceil(rec.charge * 60) + 2 : 1;
        let shots = [];
        const rnd = Math.random; Math.random = () => 0.5; // centre of every spread pattern: the aim line itself is measured
        for (let i = 0; i < hold; i++) { step(env.w, 1); shots.push(...newShots(ctx, before)); shots.forEach((e) => before.add(e)); if (i === 0) inp.attack.pressed = false; }
        inp.attack.held = false; inp.attack.released = true; step(env.w, 1); inp.attack.released = false;
        shots.push(...newShots(ctx, before));
        Math.random = rnd;
        shots = shots.filter((e) => e.fromPlayer);
        if (!shots.length) continue;
        const pj = shots[0].rec;
        // spread weapons: judge the pellet cloud centre (mean miss of the best half), single shots: the shot itself
        const res = follow(env, shots, X.P);
        if (process.env.F3_TRACE && rec.id === process.env.F3_TRACE) { log(`TRACE ${rec.id} D=${D} ${fr.tag} P=${X.P.toArray().map((v) => v.toFixed(2))} n=${X.d ? '' : ''}`); for (const sh of shots) { log('  v0 ' + sh._trk.d0.toArray().map((v) => v.toFixed(3)) + ' |v| ' + sh._trk.v0.toFixed(1) + ' impact ' + (sh._trk.impact?.toArray().map((v) => v.toFixed(2)) ?? '-') + ' exp ' + sh._trk.expired); sh._trk.segs.filter((_, i) => i % 3 === 0).slice(0, 12).forEach(([a]) => log('    ' + a.toArray().map((v) => v.toFixed(2)).join(','))); } }
        // fans / multi-shot: the shot closest to the crosshair is the aimed one (side shots of a fan fly wide on purpose)
        let miss = Math.min(...res.map((r) => (Number.isFinite(r.miss) ? r.miss : Infinity)));
        // a symmetric fan / pellet cloud: its mean direction must point at the crosshair (straight shots)
        if (shots.length > 1 && !(pj.gravity > 0)) { const m = new THREE.Vector3(), c = new THREE.Vector3(); for (const sh of shots) { m.add(sh._trk.d0); c.add(sh._trk.c0); } c.divideScalar(shots.length); m.normalize(); const ideal = X.P.clone().sub(c); miss = Math.min(miss, Math.tan(m.angleTo(ideal)) * ideal.length()); }
        const at = res[0].at || X.P;
        const short = res.every((r) => r.short) || !Number.isFinite(miss);
        const row = { id: rec.id, proj: pj.id, D, tag: fr.tag || '', dist: r2(X.dist), miss: short ? NaN : r2(miss, 3), head: short && (!(pj.gravity > 0) || res[0].unreachable) ? r2(Math.min(...res.map((r) => (Number.isFinite(r.heading) ? r.heading : Infinity))), 2) : NaN, px: r2(px(ctx, at, cam0), 1), gravity: pj.gravity, homing: pj.homing, spread: rec.spread || 0, ent: !!X.ent };
        results.weapons.push(row);
        inp.aim.held = false;
      }
    }
    const s = L.silence(); try { env.w.dispose(); } finally { s.restore(); }
  }
}

// ------------------------------------------------------------------ 2. spells
async function spells() {
  const list = api.allSpells();
  const pick = QUICK ? list.filter((_, i) => i % 5 === 0) : list;
  for (const D of DISTS) {
    const env = await makeWorld(D); const { ctx } = env;
    for (const rec of pick) {
      const fr = FRAMES[0];
      resetHero(env);
      const sp = ctx.spells; if (!sp) break;
      sp.deck.length = 0; sp.mana = sp.maxMana = 999;
      sp.add(rec.id);
      // give a bow so aim mode can be raised (spells are aimed with the crosshair while aiming)
      const s0 = L.silence(); try { ctx.equipment.reset?.(); ctx.equipment.give('base_bow'); } finally { s0.restore(); }
      aimAt(env, fr.yaw, fr.pitch, fr.side);
      const X = crosshair(ctx); const cam0 = camAt(ctx);
      const before = new Set(ctx.entities);
      const s = L.silence(); let ok = false; try { ok = sp.cast(0); } finally { s.restore(); }
      step(env.w, 1);
      if (!ok) continue;
      const fresh = ctx.entities.filter((e) => !before.has(e) && e.alive !== false);
      const shots = fresh.filter((e) => e.isProjectile && e.fromPlayer);
      const chest = ctx.player.pos.clone().setY(ctx.player.pos.y + 1.2);
      const fromHand = shots.filter((e) => e.center().distanceTo(chest) < 2.5);
      if (fromHand.length && !(fromHand.length > 2 && fromHand[0].rec.homing > 0)) { // swarms of homing motes roam by design
        const res = follow(env, fromHand, X.P);
        let miss = Math.min(...res.map((r) => (Number.isFinite(r.miss) ? r.miss : Infinity)));
        let head = Math.min(...res.map((r) => (Number.isFinite(r.heading) ? r.heading : Infinity)));
        if (fromHand.length > 1) { // fan: its mean launch direction must point at the crosshair
          const m = new THREE.Vector3(), c = new THREE.Vector3(); for (const sh of fromHand) { m.add(sh._trk.d0); c.add(sh._trk.c0); } c.divideScalar(fromHand.length); m.normalize();
          const ideal = X.P.clone().sub(c); const g0 = fromHand[0].rec.gravity > 0;
          const a = g0 ? Math.abs(Math.atan2(Math.sin(Math.atan2(m.x, m.z) - Math.atan2(ideal.x, ideal.z)), Math.cos(Math.atan2(m.x, m.z) - Math.atan2(ideal.x, ideal.z)))) : m.angleTo(ideal);
          if (!g0) miss = Math.min(miss, Math.tan(a) * ideal.length()); head = Math.min(head, a * 57.2958);
        }
        const short = res.every((r) => r.short) || !Number.isFinite(miss);
        results.spells.push({ id: rec.id, kind: 'projectile', D, dist: r2(X.dist), miss: short ? NaN : r2(miss, 3), head: short ? r2(head, 2) : NaN, px: r2(px(ctx, res[0].at || X.P, cam0), 1), n: fromHand.length, gravity: fromHand[0].rec.gravity });
      } else if (!shots.length) {
        // placed effect: horizontal distance between the spawned thing and the crosshair point (only when it is in the spell's reach)
        const placed = fresh.find((e) => e.pos && !e.isPlayer && e !== ctx.player && e.pos.distanceTo(ctx.player.pos) > 1.2);
        if (placed && X.dist < 14) results.spells.push({ id: rec.id, kind: 'placed', D, dist: r2(X.dist), miss: r2(Math.hypot(placed.pos.x - X.P.x, placed.pos.z - X.P.z), 3), px: NaN, n: 1 });
      }
      for (const e of fresh) { const s2 = L.silence(); try { ctx.world.despawn?.(e) ?? ctx.despawn?.(e); } catch (er) {} finally { s2.restore(); } }
      step(env.w, 2);
    }
    const s = L.silence(); try { env.w.dispose(); } finally { s.restore(); }
  }
}

// ------------------------------------------------------------------ 3. thrown props
async function throws() {
  const props = ['base_crate', 'quest_crate'].filter((id) => E.registry.getDef?.(id) || E.registry.allDefs().some((d) => d.id === id));
  for (const D of DISTS) {
    const env = await makeWorld(D); const { ctx, inp } = env;
    for (const id of props) for (const fr of FRAMES) for (const charge of [1]) { // aimed, a throw always has his full strength
      resetHero(env);
      const s = L.silence(); let prop; try { ctx.equipment.reset?.(); prop = ctx.spawn(id, { pos: [0, 1.1, 0.8] }); } finally { s.restore(); }
      step(env.w, 2);
      if (!prop || !ctx.player.loadout?.carry?.pickUp?.(prop)) continue;
      aimAt(env, fr.yaw, fr.pitch, fr.side);
      if (!ctx.player.loadout.aiming) { results.throws.push({ id, D, miss: NaN, note: 'no aim while carrying' }); continue; }
      const X = crosshair(ctx); const cam0 = camAt(ctx);
      const hold = 20; // Interact held carries it, let go throws it
      inp.action.pressed = true; inp.action.held = true;
      const segs = []; let last = null;
      const track = () => { const c = prop.pos.clone().setY(prop.pos.y + (prop.body?.height ?? 0.8) * 0.5); if (last) segs.push([last, c]); last = c; };
      for (let i = 0; i < hold; i++) { step(env.w, 1); if (i === 0) inp.action.pressed = false; }
      inp.action.held = false; inp.action.released = true;
      for (let t = 0; t < 3; t += 1 / 60) { step(env.w, 1); inp.action.released = false; track(); if (t > 0.1 && prop.body?.grounded) break; if (prop.carriedBy) break; }
      let best = Infinity, bp = null; for (const [a, b] of segs) { const c = segClosest(a, b, X.P); const d = c.distanceTo(X.P); if (d < best) { best = d; bp = c; } }
      best = Math.max(0, best - Math.min(prop.body?.radius ?? 0.4, (prop.body?.height ?? 0.8) * 0.5)); // its body touches P
      // reach (the throw model: throwSpeed x (0.8 + 0.55 charge) / sqrt(max(1, 0.7 mass)), up to x1.6 assist, g = 30 x scale)
      const v = (prop.rec?.throwSpeed ?? 14) * (0.8 + 0.55 * charge) / Math.sqrt(Math.max(1, (prop.mass ?? 1) * 0.7)) * 1.6, g = 30 * (prop.gravityScale ?? 1);
      const c0 = segs[0]?.[0] || X.P, hx = Math.hypot(X.P.x - c0.x, X.P.z - c0.z), hy = X.P.y - c0.y;
      const reach = v ** 4 >= g * (g * hx * hx + 2 * hy * v * v);
      const far = segs.length ? segs[segs.length - 1][1] : c0;
      const bearing = Math.abs(Math.atan2(Math.sin(Math.atan2(far.x - c0.x, far.z - c0.z) - Math.atan2(X.P.x - c0.x, X.P.z - c0.z)), Math.cos(Math.atan2(far.x - c0.x, far.z - c0.z) - Math.atan2(X.P.x - c0.x, X.P.z - c0.z)))) * 57.2958;
      results.throws.push({ id, D, tag: fr.tag || '', charge, dist: r2(X.dist), miss: reach ? r2(best, 3) : NaN, head: reach ? NaN : r2(bearing, 2), px: bp ? r2(px(ctx, bp, cam0), 1) : NaN });
      const s2 = L.silence(); try { ctx.despawn?.(prop); } catch (e) {} finally { s2.restore(); }
      inp.aim.held = false; step(env.w, 2);
    }
    const s = L.silence(); try { env.w.dispose(); } finally { s.restore(); }
  }
}

// ------------------------------------------------------------------ 4. craft guns: shots vs the flight reticle
async function craft() {
  const list = api.allCrafts().filter((c) => c.weapons?.some((w) => w?.projectile));
  const pick = QUICK ? list.slice(0, 4) : list;
  for (const D of [10, 40]) {
    const env = await makeWorld(D); const { ctx, inp } = env; // craft at the origin facing +Z, wall face at z = D
    for (const rec of pick) {
      resetHero(env);
      const s = L.silence(); let cr; try { cr = ctx.spawn(rec.id, { pos: [0, 8, 0] }); } finally { s.restore(); }
      step(env.w, 1);
      if (!cr) continue;
      try { ctx.player.mount(cr); } catch (e) {}
      const hold = () => { cr.pos.set(0, 1.02, 0); cr.yaw = 0; cr.pitch = 0; cr.body.vel.set(0, 0, 0); cr.parked = true; cr.speed = 0; }; // parked on the ground: no stall drift between the reticle sample and the shot
      for (let i = 0; i < 40; i++) { hold(); step(env.w, 1); }
      if (ctx.player.mounted !== cr) continue;
      hold();
      // the reticle as the HUD draws it (aim service; the pre-F3 HUD drew it at the fixed screen centre)
      const cam = ctx.camera.camera; cam.updateMatrixWorld(true);
      let ndc = { x: 0, y: 0 };
      try { const r = ctx.aim?.reticle?.(); if (r && Number.isFinite(r.ndcX)) ndc = { x: r.ndcX, y: r.ndcY }; } catch (e) {}
      // independent: the reticle ray (through the drawn screen point) vs the world = what the player is pointing at
      const o = cam.getWorldPosition(new THREE.Vector3());
      const v = new THREE.Vector3(ndc.x, ndc.y, 0.5).unproject(cam).sub(o).normalize();
      const h = ctx.world.raycast(o, v, 300, MASK.SOLID, { ignore: cr });
      if (!h) { ctx.player.dismount?.(true); continue; }
      const P = h.point.clone(); const cam0 = camAt(ctx);
      const before = new Set(ctx.entities);
      cr.fireCd = 0; inp.attack.held = true;
      const rnd = Math.random; Math.random = () => 0.5;
      step(env.w, 1); inp.attack.held = false; Math.random = rnd;
      const shots = newShots(ctx, before).filter((e) => e.fromPlayer || e.owner === ctx.player);
      if (!shots.length) { ctx.player.dismount?.(true); continue; }
      const res = follow(env, shots, P, 2.5);
      const ok = res.filter((r) => Number.isFinite(r.miss) && !r.short);
      if (!ok.length) { results.craft.push({ id: rec.id, D, miss: NaN, head: r2(Math.min(...res.map((r) => r.heading)), 2), px: NaN }); }
      else { const best = ok.reduce((a, b) => (b.miss < a.miss ? b : a)); const q = (best.at || P).clone().project(cam0);
        results.craft.push({ id: rec.id, D, miss: r2(Math.max(...ok.map((r) => r.miss)), 3), px: r2(Math.hypot((q.x - ndc.x) * W / 2, (q.y - ndc.y) * H / 2), 1), n: shots.length }); }
      ctx.player.dismount?.(true);
      const s2 = L.silence(); try { ctx.despawn?.(cr); } catch (e) {} finally { s2.restore(); }
      step(env.w, 2);
    }
    const s = L.silence(); try { env.w.dispose(); } finally { s.restore(); }
  }
}

// ------------------------------------------------------------------ 4b. actors: crosshair on a target dummy -> the shot hits it
async function actors() {
  const ids = ['base_bow', 'star_pip_blaster', 'base_slingshot', 'realm_frost_staff', 'gulch_scattergun', 'tide_trident', 'cloud_flare_pistol', 'champ_javelin_thrower'].filter((id) => api.getWeapon(id));
  for (const D of [3, 10, 40]) for (const lateral of [0, 3]) {
    const env = await makeWorld(D + 12, [part('dummy', 'tinker_dummy', [lateral, 1, D], {})]); const { ctx, inp } = env;
    const dummy = ctx.entities.find((e) => e.part?.id === 'dummy'); if (!dummy) continue;
    for (const id of ids) {
      resetHero(env); dummy.hp = 1e6; if (dummy.dead) continue;
      const s = L.silence(); try { ctx.equipment.reset?.(); ctx.equipment.give(id); } finally { s.restore(); }
      // steer the camera until the crosshair sits on the dummy's chest (independent crosshair())
      let yaw = Math.atan2(lateral, D), pitch = 0.05;
      for (let k = 0; k < 6; k++) {
        aimAt(env, yaw, pitch, 1);
        const cam = ctx.camera.camera, o = cam.getWorldPosition(new THREE.Vector3());
        const want = new THREE.Vector3(dummy.pos.x, dummy.pos.y + (dummy.body.height ?? 1.8) * 0.55, dummy.pos.z).sub(o);
        const d = cam.getWorldDirection(new THREE.Vector3());
        yaw += Math.atan2(want.x, want.z) - Math.atan2(d.x, d.z);
        pitch -= Math.atan2(want.y, Math.hypot(want.x, want.z)) - Math.atan2(d.y, Math.hypot(d.x, d.z));
      }
      aimAt(env, yaw, pitch, 1);
      const X = crosshair(ctx); if (X.ent !== dummy) { results.actors.push({ id, D, lateral, hit: NaN, note: 'crosshair not on dummy' }); continue; }
      let hot = null; try { hot = !!ctx.aim?.reticle?.()?.hot; } catch (e) {}
      const before = new Set(ctx.entities); const lo = ctx.player.loadout; lo.cd = 0; lo.reloadT = 0;
      const rec = api.getWeapon(id); const hold = rec.charge > 0 ? Math.ceil(rec.charge * 60) + 2 : 1;
      const rnd = Math.random; Math.random = () => 0.5;
      inp.attack.pressed = true; inp.attack.held = true; let shots = [];
      for (let i = 0; i < hold; i++) { step(env.w, 1); if (i === 0) inp.attack.pressed = false; shots.push(...newShots(ctx, before)); shots.forEach((e) => before.add(e)); }
      inp.attack.held = false; inp.attack.released = true; step(env.w, 1); inp.attack.released = false; shots.push(...newShots(ctx, before)); Math.random = rnd;
      shots = shots.filter((e) => e.fromPlayer); if (!shots.length) continue;
      const res = follow(env, shots, X.P, 3);
      const hit = res.some((r) => r.entity === dummy) || shots.some((sh) => sh.hitSet?.has?.(dummy));
      if (!hit && res.every((r) => r.short)) { results.actors.push({ id, D, lateral, hit: NaN, note: 'out of the weapon range' }); inp.aim.held = false; continue; }
      results.actors.push({ id, D, lateral, hit: hit ? 1 : 0, hot: hot ? 1 : 0, miss: r2(Math.min(...res.map((r) => r.miss)), 3) });
      inp.aim.held = false;
    }
    const s = L.silence(); try { env.w.dispose(); } finally { s.restore(); }
  }
}

// ------------------------------------------------------------------ 5. aim-service math (unit level)
function math() {
  const out = results.math, ok = (name, pass, info = '') => { out.push({ name, pass: !!pass, info }); if (!pass) offenders.push('math: ' + name + ' ' + info); };
  if (!aimMod) { ok('src/systems/aim.js exists', false); return; }
  const { solveBallistic, simulateBallistic, crosshairCss, rotateLike } = aimMod;
  // ballistic: the simulated arc passes through the target (dt = 1/60 Euler as ProjectileEntity integrates it)
  for (const [D, dy, sp, g] of [[2, 0, 20, 15], [10, 1, 20, 15], [40, 0, 26, 9.8], [40, 5, 34, 20], [25, -6, 18, 14], [12, 3, 34, 0]]) {
    const from = new THREE.Vector3(0.4, 1.5, 0), to = new THREE.Vector3(0.4 + D * 0.3, 1.5 + dy, D);
    const dir = new THREE.Vector3(); const s = solveBallistic(from, to, sp, g, dir, { dt: 1 / 120 });
    const miss = simulateBallistic(from, dir, s.speed, g, to, 1 / 120);
    ok(`ballistic D=${D} dy=${dy} v=${sp} g=${g}`, s.reachable && miss < 0.06, 'miss ' + r2(miss, 3) + ' m');
  }
  { const from = new THREE.Vector3(), to = new THREE.Vector3(0, 0, 200), dir = new THREE.Vector3(); const s = solveBallistic(from, to, 10, 20, dir); ok('ballistic out of range -> 45 deg max-range lob', !s.reachable && Math.abs(Math.asin(dir.y) - Math.PI / 4) < 0.02, 'pitch ' + r2(Math.asin(dir.y) * 57.3, 1)); }
  // crosshair css point: canvas centre in HUD-root css px, whatever the devicePixelRatio / letterbox
  for (const [cr, hr, dpr] of [[{ left: 0, top: 0, width: 1280, height: 720 }, { left: 0, top: 0 }, 1], [{ left: 0, top: 0, width: 1280, height: 720 }, { left: 0, top: 0 }, 2],
    [{ left: 160, top: 0, width: 960, height: 720 }, { left: 0, top: 0 }, 1.5], [{ left: 0, top: 90, width: 1280, height: 540 }, { left: 0, top: 0 }, 1], [{ left: 300, top: 40, width: 640, height: 360 }, { left: 100, top: 20 }, 3]]) {
    const c = crosshairCss(cr, hr, dpr); const ex = cr.left - hr.left + cr.width / 2, ey = cr.top - hr.top + cr.height / 2;
    ok(`crosshair css dpr=${dpr} canvas ${cr.width}x${cr.height}@${cr.left},${cr.top}`, Math.abs(c.x - ex) < 0.01 && Math.abs(c.y - ey) < 0.01, `${r2(c.x)},${r2(c.y)} vs ${ex},${ey}`);
  }
  // rotateLike: preserves a pellet's offset from the base aim direction
  { const base = new THREE.Vector3(0, 0, 1), corr = new THREE.Vector3(0.1, 0.05, 1).normalize(), pel = new THREE.Vector3(Math.sin(0.05), 0, Math.cos(0.05));
    const r = rotateLike(pel.clone(), base, corr); ok('rotateLike keeps spread offset', Math.abs(r.angleTo(corr) - pel.angleTo(base)) < 1e-6, r2(r.angleTo(corr), 5) + ' vs ' + r2(pel.angleTo(base), 5)); }
}

// ------------------------------------------------------------------ run
if (want('math')) math();
if (want('weapons')) await weapons();
if (want('spells')) await spells();
if (want('throws')) await throws();
if (want('craft')) await craft();
if (want('actors')) await actors();

const LIM = { weapons: 0.12, spells: 0.15, throws: 0.35, craft: 0.25 }; // metres: shot path within this of the crosshair point
const metrics = {};
for (const k of ['weapons', 'spells', 'throws', 'craft']) {
  const rows = results[k]; if (!rows.length) continue;
  const proj = k === 'spells' ? rows.filter((r) => r.kind === 'projectile') : rows;
  // homing shots and spread clouds are judged too (homing has no target here: it must fly straight at the crosshair)
  for (const D of [2, 10, 40]) { const sub = proj.filter((r) => r.D === D); if (sub.length) metrics[`${k}_D${D}`] = summarize(sub); }
  // miss > limit (metres at the target) AND visibly off on screen (> 3 px at 1280x720: grazing ground hits count by screen error)
  const bad = proj.filter((r) => (Number.isFinite(r.miss) && r.miss > LIM[k] && !(r.px <= 3)) || (Number.isFinite(r.head) && r.head > 1.5));
  metrics[`${k}_bad`] = `${bad.length}/${proj.length}`;
  bad.sort((a, b) => (Number.isFinite(b.miss) ? b.miss : b.head / 10) - (Number.isFinite(a.miss) ? a.miss : a.head / 10));
  const hd = proj.filter((r) => Number.isFinite(r.head)); if (hd.length) metrics[`${k}_shortHeadingDeg`] = summarize(hd, 'head');
  bad.slice(0, VERBOSE ? 60 : 12).forEach((r) => offenders.push(`${k} ${r.id} D=${r.D} ${r.tag || ''} ` + (Number.isFinite(r.miss) ? `miss ${r.miss} m (${r.px} px)` : `heading off ${r.head} deg (out of reach)`)));
  if (k === 'spells') { const pl = rows.filter((r) => r.kind === 'placed'); if (pl.length) metrics.spells_placed = summarize(pl); }
  if (VERBOSE) log('\n' + k + '\n' + L.table(rows));
}
if (results.actors.length) {
  const a = results.actors.filter((r) => Number.isFinite(r.hit)); const hits = a.filter((r) => r.hit).length, hot = a.filter((r) => r.hot).length;
  metrics.actors_hit = `${hits}/${a.length}`; metrics.actors_hotReticle = `${hot}/${a.length}`;
  a.filter((r) => !r.hit).forEach((r) => offenders.push(`actors ${r.id} D=${r.D} lateral=${r.lateral}: crosshair on the dummy but the shot missed (${r.miss} m)`));
  if (VERBOSE) log('\nactors\n' + L.table(results.actors));
}
if (results.math.length) { metrics.math = `${results.math.filter((m) => m.pass).length}/${results.math.length}`; if (VERBOSE) log(L.table(results.math)); }
log('\nF3 aim metrics'); for (const [k, v] of Object.entries(metrics)) log('  ' + k.padEnd(16) + ' ' + (typeof v === 'object' ? `n=${v.n} p50=${v.p50} p90=${v.p90} max=${v.max} m` : v));
const fail = offenders.length > 0;
L.finish({ name: 'f3_aim', status: fail ? 'FAIL' : 'PASS', summary: fail ? `${offenders.length} aim offenders` : 'every aimed shot passes through the crosshair point', metrics, offenders });
