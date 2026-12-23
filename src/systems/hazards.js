// v3 polish p1_function: shared hazard primitives + the walker bridge for kart hazards.
//
// Primitives (use these instead of hand-rolled player.hurt calls so every crusher / launcher in the game feels the same):
//   crushPlayer(ctx, player, {from, away, by})  flattened: 1 heart (reason 'crush', so suits / shields / mounts treat it as a
//        crush), a squash to the flattest pose, dizzy for 0.6 s, star burst + thud + shake, event 'playerCrushed' {by}, and the hero
//        is shoved out of the crush zone along `away` (a world direction, e.g. along the road) even while still blinking.
//   crushActor(ctx, actor, {from, by})          an enemy / pal / carried prop under a crusher: onHit {kind 'crush', damage 3}.
//   hitPlayer(ctx, player, kind, {from, by})    what a kart hit kind means to a hero on foot (or riding a mount):
//        'squash' -> crushPlayer, 'tumble' / 'spin' -> 1 heart + knockback, 'bump' -> shoved aside, 'wobble' / 'stuck' -> slowed hard,
//        {launch: v} -> thrown up at v (capped 24).
//   launchPlayer(ctx, player, vy)               one launch primitive (bounce with a sound + puff).
// Walker bridge (createHazards(ctx), a World system, phase 'post'): every kart hazard piece (entity with kartHit + def.hazard or def.kartHazard,
//   the same contract the kart physics reads) also acts on
//     - the hero on foot or on a mount (not in a kit kart: the kart physics already handles those),
//     - class vehicles (systems/vehicles: cars, bikes, hover craft, class karts) driven by anyone: vehicle.hitReact(kind) / launch,
//     - enemies walking the track (squash crushes them, tumble / spin knock them).
//   The piece's own kartHit decides WHERE and WHEN (one source of truth for its timing); the actor gets a kart-shaped adapter
//   (pos, fwd, speed, boostT, airborne, boost(), hitReact()) so kart-only side effects (speed drag, boosts) map to walkers too.
//   Pieces whose entity (or retro rig) defines onFoot() handle walkers themselves and are skipped for the hero.
import * as THREE from 'three';
import { rewindTable } from '../play/rewindOrder.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const vec = (v, out = new THREE.Vector3()) => (v ? (Array.isArray(v) ? out.set(+v[0] || 0, +v[1] || 0, +v[2] || 0) : out.set(v.x || 0, v.y || 0, v.z || 0)) : null);
const fx = (ctx, kind, pos, o) => { try { ctx?.particles?.burst?.(kind, pos, o); } catch (e) { /* */ } };
const snd = (ctx, name, pos, o = {}) => { try { ctx?.audio?.play?.(name, { pos, ...o }); } catch (e) { /* */ } };

// ------------------------------------------------------------------ primitives
export function crushPlayer(ctx, p, o = {}) {
  if (!p || p.dead || !p.pos) return false;
  if (p.invincible || p.invincibleCrush) return false;
  const from = vec(o.from, _a) || _a.set(p.pos.x, p.pos.y + (p.height ?? 1.6) + 1, p.pos.z);
  let hurt = false; try { hurt = !!p.hurt?.(1, { from: from.clone(), knockback: false, reason: 'crush' }); } catch (e) { console.error(e); }
  // out of the crush zone whether or not a heart was lost (blinking heroes must not stand inside a slab)
  const away = vec(o.away, _b); let dx = 0, dz = 0;
  if (away && Math.hypot(away.x, away.z) > 1e-3) { const l = Math.hypot(away.x, away.z); dx = away.x / l; dz = away.z / l; }
  else { const ddx = p.pos.x - from.x, ddz = p.pos.z - from.z, l = Math.hypot(ddx, ddz); if (l > 0.05) { dx = ddx / l; dz = ddz / l; } else { dx = -Math.sin(p.yaw || 0); dz = -Math.cos(p.yaw || 0); } }
  if (p.vel && !p.dead) { p.vel.x = dx * (o.push ?? 7); p.vel.z = dz * (o.push ?? 7); p.vel.y = Math.max(p.vel.y || 0, 4); p.grounded = false; if (p.body) p.body.grounded = false; }
  if (!p.dead) { try { p.model?.squash?.(0.55); } catch (e) { /* */ } try { if (hurt) p.stun?.(0.6); } catch (e) { /* */ } }
  if (hurt) {
    try { p._emit?.('playerCrushed', { by: o.by || null }); } catch (e) { /* */ }
    fx(ctx, 'star', _a.copy(p.pos).setY(p.pos.y + (p.height ?? 1.6)), { count: 8 }); fx(ctx, 'dust', p.pos, { count: 10, speed: 4 });
    snd(ctx, 'stomp', p.pos, { pitch: 0.6 }); try { ctx?.camera?.shake?.(0.35, 220); } catch (e) { /* */ }
  }
  return hurt;
}
export function crushActor(ctx, e, o = {}) {
  if (!e || e.dead || e.alive === false || !e.pos) return false;
  const from = vec(o.from, _a) || _a.set(e.pos.x, e.pos.y + 3, e.pos.z);
  let r = false; try { r = e.onHit?.({ kind: 'crush', damage: o.damage ?? 3, from: o.by || null, dir: new THREE.Vector3(0, -1, 0), pos: from.clone(), big: true }, ctx); } catch (err) { console.error(err); }
  fx(ctx, 'dust', e.pos, { count: 8, speed: 4 });
  return r !== false;
}
// crush every enemy whose position, in the crusher entity's local frame (unscaled yaw frame), passes test(l, e). Per-crusher
// cooldown per foe (0.8 s) so a slab resting on a foe hits it once.
const _crushCd = rewindTable(new WeakMap());
export function crushEnemiesIn(ctx, ent, r, test, o = {}) {
  let list = null; try { list = ctx?.world?.entitiesInRadius?.(ent.pos, r, (e) => e && e !== ent && e.isEnemy && !e.isBoss && e.alive !== false && !e.dead) || null; } catch (e) { list = null; }
  if (!list || !list.length) return 0;
  let cd = _crushCd.get(ent); if (!cd) { cd = new WeakMap(); _crushCd.set(ent, cd); }
  const now = ctx?.time ?? 0; let n = 0; const c = Math.cos(ent.yaw || 0), s = Math.sin(ent.yaw || 0);
  for (const e of list) {
    const dx = e.pos.x - ent.pos.x, dz = e.pos.z - ent.pos.z; const l = { x: dx * c - dz * s, y: e.pos.y - ent.pos.y, z: dx * s + dz * c };
    if (!test(l, e) || (cd.get(e) || -1) > now) continue; cd.set(e, now + 0.8);
    if (crushActor(ctx, e, { from: o.from || e.pos.clone().setY(e.pos.y + 3), by: ent })) n++;
  }
  return n;
}
export function launchPlayer(ctx, p, vy, o = {}) {
  if (!p || p.dead) return false;
  const v = Math.min(24, Math.max(10, +vy || 14)); // a kart's small crest hop (6) still reads as a launch on foot
  try { p.bounce?.(v, o.vel ? { vel: o.vel } : {}); } catch (e) { console.error(e); return false; }
  snd(ctx, 'spring', p.pos, { pitch: 1.1 }); fx(ctx, 'poof', p.pos, { count: 6 });
  return true;
}
// push primitive: shove the hero along a world vector (m/s) this substep as a displacement (conveyors, wind, jets): unlike adding to
// vel it is not eaten by the hero's ground friction, so a standing hero really moves. Enemies / props get it as velocity.
export function pushActor(a, vx, vz) {
  if (!a || a.dead) return;
  if (typeof a.addExternalVelocity === 'function') { a.addExternalVelocity({ x: vx, y: 0, z: vz }); return; }
  const v = a.body?.vel || a.vel; if (v) { v.x += vx * 0.25; v.z += vz * 0.25; }
}
// a kart hit kind applied to the hero on foot / on a mount. o.from: the hazard point (world), o.away: the way out
export function hitPlayer(ctx, p, kind, o = {}) {
  if (!p || p.dead || !kind) return false;
  if (typeof kind === 'object') { if (kind.launch) return launchPlayer(ctx, p, kind.launch); return false; }
  const from = vec(o.from, new THREE.Vector3()) || p.pos.clone();
  switch (kind) {
    case 'squash': return crushPlayer(ctx, p, o);
    // tumble: struck by something big (always a heart). spin: a kart spins out; a walker is hurt when the thing that spins karts
    // is harmful (a beam, flame, lightning, blade: o.harmful), else just spun dizzy (a teacup floor, a slick, a bumper)
    case 'tumble': return !!p.hurt?.(1, { from, knockback: 9, reason: o.reason || 'hazard' });
    case 'spin': if (o.harmful !== false) return !!p.hurt?.(1, { from, knockback: 7, reason: o.reason || 'hazard' });
      { const ok = !!p.stun?.(0.8); const dx = p.pos.x - from.x, dz = p.pos.z - from.z, l = Math.hypot(dx, dz) || 1; if (ok && p.vel) { p.vel.x = dx / l * 4; p.vel.z = dz / l * 4; } return ok; }
    case 'bump': { const dx = p.pos.x - from.x, dz = p.pos.z - from.z, l = Math.hypot(dx, dz) || 1; if (p.vel) { p.vel.x = dx / l * 7; p.vel.z = dz / l * 7; p.vel.y = Math.max(p.vel.y, 4); p.grounded = false; } snd(ctx, 'bounce', p.pos, { pitch: 0.8 }); return true; }
    case 'wobble': case 'stuck': if (p.vel) { p.vel.x *= 0.3; p.vel.z *= 0.3; } return true;
    case 'launch': return launchPlayer(ctx, p, 14);
    default: return false;
  }
}

// a boost for a walker: its speed along `fwd` is lifted to (run speed x 1.5..2) (idempotent per substep, so a strip that boosts
// every frame does not stack into a runaway)
export function boostWalker(v, fwd, s = 1, run = 8.5) {
  if (!v || !fwd) return; const want = run * (1 + 0.6 * Math.min(2, Math.max(0.5, +s || 1))); const along = v.x * fwd.x + v.z * fwd.z;
  if (along < want) { v.x += fwd.x * (want - along); v.z += fwd.z * (want - along); }
}
// ------------------------------------------------------------------ walker bridge for kart hazards
const isHazard = (e) => e && typeof e.kartHit === 'function' && (e.def?.hazard || e.def?.kartHazard) && e.alive !== false;
const ownFoot = (e) => typeof e.onFoot === 'function' || (Array.isArray(e.rigs) && e.rigs.some((r) => typeof r?.onFoot === 'function'));
const HARMFUL = /\b(beams?|laser|flames?|fire|burn\w*|scorch\w*|lightning|strikes?|bolt|zap\w*|shock\w*|blades?|snip\w*|cleaver|scissors?|spikes?|saw|teeth|jaws?|snap\w*|chomp\w*|punch\w*|mallet|hammer|boulder|rock|meteor|comet|ball|swing\w*|sweep\w*|arm|lunge\w*|crash\w*)\b/i;
const _harm = new WeakMap();
const harmfulDef = (d) => { if (!d) return true; let v = _harm.get(d); if (v === undefined) { v = HARMFUL.test(`${d.label || ''} ${d.description || ''} ${(d.tags || []).join(' ')}`); _harm.set(d, v); } return v; };
export function hazardRange(h,minRange=30){
  const scale=h.scale,size=h.def?.size;
  if(!scale||!size)return minRange;
  return Math.max(minRange, Math.abs(scale.x||1)*size[0]+Math.abs(scale.z||1)*size[2]+2);
}
 const WALK_TO_KART = 20 / 8.5;
// kart-shaped adapter around a walker (cached per actor so the pieces' per-kart cooldown maps work)
function adapter(map, a) {
  let k = map.get(a);
  if (!k) {
    k = { isKart: false, isWalker: true, actor: a, pos: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, 1), speed: 0, topSpeed: 8, boostT: 0, airborne: false, traits: {}, coins: 0, invulnT: 0, mode: 'free', v3: new THREE.Vector3(), lat: 0,
      _boost: 0, _kind: null, _jump: 0, bT: 0, bS: 1, jump(v) { this._jump = Math.max(this._jump, +v || 0); }, boost(s = 1, secs = 0.6) { this._boost = Math.max(this._boost, +s || 1); this.bT = Math.max(this.bT, Math.min(2, +secs || 0.6)); this.bS = this._boost; return true; }, hitReact(kind) { this._kind = kind; return true; } };
    map.set(a, k);
  }
  return k;
}
function fillAdapter(k, a, isPlayer) {
  k.pos.set(a.pos.x, a.pos.y + 0.4, a.pos.z); const v = isPlayer ? a.vel : a.body?.vel || a.vel; const sp = v ? Math.hypot(v.x, v.z) : 0;
  if (sp > 0.2) k.fwd.set(v.x / sp, 0, v.z / sp); else { const y = a.yaw || 0; k.fwd.set(Math.sin(y), 0, Math.cos(y)); }
  // a walker at a full run (8.5 m/s) counts as a kart at full speed (20): the pieces' speed thresholds / drags keep their meaning
  k.speed = isPlayer ? Math.min(sp * WALK_TO_KART, k.vs ?? Infinity) : sp; k.airborne = isPlayer ? !a.grounded : !(a.body?.grounded ?? a.grounded ?? true); k.boostT = 0; k._boost = 0; k._kind = null; k._jump = 0; if (v) k.v3.copy(v);
  return k.speed;
}
const toLocalH = (h, p) => { const dx = p.x - h.pos.x, dz = p.z - h.pos.z, c = Math.cos(h.yaw || 0), s = Math.sin(h.yaw || 0); return { x: dx * c - dz * s, y: p.y - h.pos.y, z: dx * s + dz * c }; };
// way out of the hazard: back along the piece's own +Z (the road direction) from the hazard's centre, so a crushed hero lands clear
const awayOf = (h, p) => { const l = toLocalH(h, p); const s = Math.sin(h.yaw || 0), c = Math.cos(h.yaw || 0); const sg = l.z >= 0 ? 1 : -1; return new THREE.Vector3(s * sg, 0, c * sg); };

// Pull-style kart pieces (fern / fold: the piece looks up the karts near it each step and calls kart.hitReact / boost / speed)
// call kartsAndWalkers(ctx, pos, r) instead of a bare isKart query: it returns the karts plus class vehicles and a kart-shaped
// stand-in for the hero on foot / on a mount and for each enemy near, so the same piece code acts on every actor.
const WALK = rewindTable(new WeakMap()); const BOOSTED = rewindTable(new WeakMap()); // ctx -> Set of walker stand-ins with a boost still running
const boosted = (ctx) => { let b = BOOSTED.get(ctx); if (!b) { b = new Set(); BOOSTED.set(ctx, b); } return b; };
function walkerFor(ctx, a, isPlayer) {
  let m = WALK.get(ctx); if (!m) { m = new WeakMap(); WALK.set(ctx, m); }
  let k = m.get(a); if (k) return k;
  const fwd = new THREE.Vector3(0, 0, 1), kpos = new THREE.Vector3();
  const vel = () => (isPlayer ? a.vel : a.body?.vel || a.vel);
  const ahead = () => { const f = k.fwd; return a.pos.clone().add(new THREE.Vector3(f.x, 1, f.z)); };
  k = { isKart: false, isWalker: true, isPlayer, actor: a, boostT: 0, folded: false, flatT: 0, drifting: false, isDrifting: false, traits: {},
    // pos: where a kart body's origin would sit for this walker (0.4 m above the feet), so the pieces' kart heights fit walkers
    get alive() { return a.alive !== false && !a.dead; }, get pos() { return kpos.set(a.pos.x, a.pos.y + 0.4, a.pos.z); }, get yaw() { return a.yaw || 0; },
    get fwd() { const v = vel(); const h = v ? Math.hypot(v.x, v.z) : 0; if (h > 0.2) fwd.set(v.x / h, 0, v.z / h); else fwd.set(Math.sin(a.yaw || 0), 0, Math.cos(a.yaw || 0)); return fwd; },
    get airborne() { return isPlayer ? !a.grounded : !(a.body?.grounded ?? true); },
    get body() { return isPlayer ? { vel: a.vel } : a.body; },
    get topSpeed() { return isPlayer ? 20 : 8; },
    get speed() { const v = vel(); return v ? Math.hypot(v.x, v.z) * (isPlayer ? WALK_TO_KART : 1) : 0; },
    set speed(s) { const v = vel(); if (!v) return; const cur = Math.hypot(v.x, v.z) * (isPlayer ? WALK_TO_KART : 1); if (!(cur > 1e-3) || !(s < cur)) return; const f = Math.max(0, s / cur); v.x *= f; v.z *= f; },
    bT: 0, bS: 1, run: isPlayer ? 8.5 : 6, vel,
    boost(sv = 1, secs = 0.6) { this.bS = +sv || 1; this.bT = Math.max(this.bT, Math.min(2, +secs || 0.6)); boosted(ctx).add(this); const v = vel(); if (v) boostWalker(v, this.fwd, this.bS, this.run); return true; },
    jump(vy) { if (isPlayer) launchPlayer(ctx, a, vy); else { const v = vel(); if (v) v.y = Math.max(v.y, Math.min(20, +vy || 8)); } },
    hitReact(kind) {
      if (isPlayer) return hitPlayer(ctx, a, kind, { from: ahead(), away: this.fwd.clone().negate(), by: null });
      if (kind === 'squash') return crushActor(ctx, a, { from: a.pos.clone().setY(a.pos.y + 3) });
      if (kind === 'tumble' || kind === 'spin') { try { a.onHit?.({ kind: 'blunt', damage: 1, from: null, dir: this.fwd.clone().negate(), pos: a.pos.clone() }, ctx); } catch (e) { /* */ } }
      return true;
    } };
  m.set(a, k); return k;
}
export function kartsAndWalkers(ctx, pos, r) {
  const out = []; const W = ctx?.world;
  try { for (const e of W?.entitiesInRadius?.(pos, r, (e) => e && e.alive !== false && (e.isKart || e.isClassVehicle)) || []) out.push(e); } catch (e) { /* */ }
  const p = ctx?.player; const pm = p?.mounted;
  if (p && !p.dead && p.pos && !(pm && (pm.kb || pm.isKart || pm.isClassVehicle)) && p.pos.distanceTo(pos) <= r) out.push(walkerFor(ctx, p, true));
  try { for (const e of W?.entitiesInRadius?.(pos, r, (e) => e && e.isEnemy && !e.isBoss && e.alive !== false && !e.dead) || []) out.push(walkerFor(ctx, e, false)); } catch (e) { /* */ }
  return out;
}

export function createHazards(ctx) {
  const targets = [], hits = [];
  const target = e => e && ((e.isClassVehicle && !e.kb) || (e.isEnemy && !e.isBoss));
  const eligible = e => target(e) && !e.dead;
  let list = null; let scanT = 0; const maps = new WeakMap();
  const mapFor = (h) => { let m = maps.get(h); if (!m) { m = new WeakMap(); maps.set(h, m); } return m; };
  const rescan = () => { const ents = ctx.worldRef?._liveEntities?.() || ctx.worldRef?.entities || ctx.world?.entities || []; list = []; for (const e of ents) if (isHazard(e)) list.push(e); };
  const off = [];
  try { off.push(ctx.events?.on?.('entitySpawned', (e) => { if (isHazard(e)) { list ||= []; if (!list.includes(e)) list.push(e); } })); off.push(ctx.events?.on?.('entityRemoved', (e) => { if (list) { const i = list.indexOf(e); if (i >= 0) list.splice(i, 1); } })); } catch (e) { /* */ }
  // one actor against one hazard: ask the piece, then apply the answer
  function probe(h, a, kind, dt) {
    const isPlayer = kind === 'player';
    const k = adapter(mapFor(h), a); const sp0 = fillAdapter(k, a, isPlayer);
    let r = null; try { r = h.kartHit(toLocalH(h, k.pos), k); } catch (e) { r = null; }
    if (!r && k._kind) r = k._kind;
    if (!r && k._jump > 0) r = { launch: k._jump };
    const from = h.pos.clone(); from.y = a.pos.y + 1;
    if (r) {
      if (isPlayer) hitPlayer(ctx, a, r, { from, away: awayOf(h, a.pos), by: h, harmful: harmfulDef(h.def) });
      else if (kind === 'vehicle') { if (typeof r === 'object' && r.launch) { const b = a.body; if (b) { b.vel.y = Math.max(b.vel.y, Math.min(24, r.launch)); b.grounded = false; } } else a.hitReact?.(r); }
      else if (r === 'squash') crushActor(ctx, a, { from, by: h });
      else if (typeof r === 'object' && r.launch) { const v = a.body?.vel || a.vel; if (v) { v.y = Math.max(v.y, Math.min(20, r.launch)); if (a.body) a.body.grounded = false; } }
      else if (r === 'tumble' || r === 'spin') { try { a.onHit?.({ kind: 'blunt', damage: 1, from: h, dir: new THREE.Vector3(0, 0, 0).subVectors(a.pos, h.pos).setY(0).normalize(), pos: a.pos.clone() }, ctx); } catch (e) { /* */ } }
    }
    // kart-only side effects: the piece slowed the "kart" (quicksand, sand curtain) or boosted it (glyph strips). The walker keeps a
    // virtual kart speed (vs) so a drag accumulates (and floors) exactly as it does for a kart, and its run is capped to it.
    if (isPlayer && a.vel) {
      if (k.speed < sp0 - 1e-3 && sp0 > 0.3) k.vs = k.speed; else if (k.vs != null) { k.vs += 14 * dt; if (k.vs > 40) k.vs = null; }
      if (k.vs != null) { const cap = k.vs / WALK_TO_KART, h = Math.hypot(a.vel.x, a.vel.z); if (h > cap && h > 1e-3) { a.vel.x *= cap / h; a.vel.z *= cap / h; } }
      if (r === 'wobble' || r === 'stuck') k.vs = sp0 * (r === 'stuck' ? 0.15 : 0.45); // the kart's hit slow-down, carried by the walker
      if (k.bT > 0) { k.bT -= dt; if (!r) boostWalker(a.vel, k.fwd, k.bS); } // a kart boost lasts its seconds: so does the walker's
    }
  }
  return {
    name: 'hazards',
    update(dt) {
      const B = BOOSTED.get(ctx); if (B && B.size) for (const k of B) { k.bT -= dt; if (k.bT <= 0 || !k.alive) { B.delete(k); continue; } boostWalker(k.vel(), k.fwd, k.bS, k.run); }
      scanT -= dt; if (!list || scanT <= 0) { scanT = 2; rescan(); }
      if (!list.length) return;
      const p = ctx.player; const pm = p?.mounted;
      // the hero: on foot or on a mount / non-kart ride (kit karts get kart physics; class vehicles get the vehicle path below)
      const heroOn = p && !p.dead && p.pos && !(pm && (pm.kb || pm.isKart || pm.isClassVehicle));
      const W = ctx.world;
      // Dense courses can have hundreds of obstacles but just a handful of
      // targets. Preserve world order and the same body-distance predicate.
      const world = ctx.worldRef;
      let sparse = list.length >= 8 && !!world?._eirTest && Array.isArray(world.entities);
      targets.length = 0;
      if (sparse) for (const e of world._liveEntities?.() ?? world.entities) {
        if (target(e)) targets.push(e);
        if (targets.length > 96) { sparse = false; break; }
      }
      for (const h of list) {
        if (h.alive === false || h.inactive || !h.pos) continue;
        const reach=hazardRange(h);
        if (heroOn && !ownFoot(h)) { const dx = p.pos.x - h.pos.x, dz = p.pos.z - h.pos.z; if (dx * dx + dz * dz < reach*reach) probe(h, p, 'player', dt); }
        if (sparse) {
          hits.length = 0;
          for (const e of targets) if (e !== h && !e.dead) world._eirTest(e,h.pos,reach,eligible,hits);
          for (const e of hits) probe(h,e,e.isClassVehicle ? 'vehicle' : 'enemy',dt);
          continue;
        }
        let near = null; try { near = W?.entitiesInRadius?.(h.pos, reach, (e) => e && e !== h && e.alive !== false && !e.dead && ((e.isClassVehicle && !e.kb) || (e.isEnemy && !e.isBoss))) || null; } catch (e) { near = null; }
        if (near) for (const e of near) probe(h, e, e.isClassVehicle ? 'vehicle' : 'enemy', dt);
      }
    },
    dispose() { for (const f of off) { try { f?.(); } catch (e) { /* */ } } list = null; },
  };
}
