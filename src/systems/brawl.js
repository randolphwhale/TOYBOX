// What a fist or a boot does to a foe: hits that carry `brawl: '<move>'` (src/play/player/fight.js) and foes that hit each other.
//
// A foe in a brawl has a record e._brawl = { mode, t, ... } and does nothing of its own until it ends:
//   'stun'  a hit it survived: leaning back from it, drifting; hangs in the air while Lad kicks it there
//   'fly'   sent off its feet: tumbles, bounces once, knocks over the foes it meets; then lies down (or, beaten, is gone in a puff)
//   'down'  on its back, legs in the air; harmless; can be picked up (systems/carry.js), thrown and hit
//   'held'  in Lad's arms
//   'up'    getting back on its feet
// Foes without a record never enter this file, so nothing changes for the hits of older levels.
// A foe flying at BEATS m/s or more takes the ones it hits with it; slower, it only knocks them down.
// Everything here is horizontal speed in the foe's own gravity frame, like the rest of EnemyBase.
import * as THREE from 'three';

export const BEATS = 9;
const G = 32, DOWN = 1.9, UP = 0.3, KEEP = 0.62; // gravity while tumbling, seconds on its back, seconds to get up, share of the speed a bowled foe takes on
// a foe beaten by this move leaves with: speed along the blow, speed up, turns (radians a second)
const FLING = { punch: [6, 6.5, 11], hook: [2.6, 14, 15], kick: [8, 5, 12], kickLast: [15, 4, 15], sweep: [3.4, 8, 17], slide: [4.5, 10, 16], lunge: [18, 3.6, 15], whirl: [21, 6, 21], bowl: [0, 6, 13], thrown: [5, 7, 13] };
const _d = new THREE.Vector3(), _c = new THREE.Vector3();
const rigOf = (e) => e.rig;
const mid = (r) => -(r.inner?.position.y ?? r.spin.children[0]?.position.y ?? 0); // how high the middle of its body is when it stands
const flat = (e) => Math.hypot(e.body.vel.x, e.body.vel.z);
const moveOf = (hit) => (hit.brawl === 'kick' && hit.last ? 'kickLast' : hit.brawl === 'punch' && hit.launch > 0 ? 'hook' : hit.brawl);
const tough = (e) => !!(e.heavy || e.isBoss || e.behavior?.kinematic);
function dirOf(e, hit, out = _d) {
  if (hit?.dir?.isVector3) out.copy(hit.dir); else if (hit?.from?.pos) out.copy(e.pos).sub(hit.from.pos); else out.set(-Math.sin(e.yaw), 0, -Math.cos(e.yaw));
  out.y = 0; return out.lengthSq() > 1e-6 ? out.normalize() : out.set(0, 0, 1);
}
function enter(e, mode, o = {}) {
  const was = e._brawl; e.releaseTurn?.(1.2);
  const B = (e._brawl = { a: was?.a || 0, cy: was?.cy ?? null, g0: was ? was.g0 : e.gravity, hits: was?.hits || new Set(), lean: 0, leanV: 0, hang: 0, bounced: 0, ...o, mode, t: o.t ?? 0 });
  if (mode === 'fly') { B.hits = new Set([e]); e.gravity = G; }
  if (e.glow) e.glow = 0;
  if (e.rig?.dizzy) e.rig.dizzy.visible = mode === 'down';
  return B;
}
function leave(e) {
  const B = e._brawl; if (!B) return; e.gravity = B.g0; e._brawl = null; e.carryable = false; e.knockT = 0;
  const r = rigOf(e); if (r) { r.spin.rotation.set(0, 0, 0); r.spin.position.set(0, mid(r), 0); if (r.dizzy) r.dizzy.visible = false; }
  if (!e.dying && !e.dead) { e.onBrawlEnd?.(); }
}
// lay the body over by angle a (0 = standing, -PI/2 = on its back), turning about its middle; cy = height of that middle
function lay(e, a, k = 0) { // the rig already turns about its middle (enemies_models.js rig())
  const r = rigOf(e), s = e.sc || 1; if (!r?.spin) return; const h = mid(r), low = Math.min(h, (e.body.radius / s) * 0.85);
  r.spin.rotation.x = a; r.spin.position.set(0, h + (low - h) * k, 0);
}

// ------------------------------------------------------------------ a hit it lives through (EnemyBase.onDamaged)
export function brawlHit(e, hit, dmg, ctx) {
  e.hurtFlash(0.3); e.poke(hit.trip ? -0.5 : -0.4); e.invuln = Math.max(e.invuln, 0.1);
  if (tough(e)) return;
  const d = dirOf(e, hit), v = e.body.vel, was = e._brawl, move = moveOf(hit), kn = hit.knock || 0;
  if (e.carriedBy) return;
  e.yaw = Math.atan2(-d.x, -d.z);                                   // it takes the blow from the front, so it always falls on its back
  if (hit.trip || kn >= BEATS || hit.brawl === 'bowl' || hit.brawl === 'thrown') { // off its feet
    const [f, u, spin] = FLING[move] || FLING.punch;
    enter(e, 'fly', { spin: hit.trip ? 9 : spin, whole: hit.trip ? 0.25 : 1, down: hit.down });
    const go = hit.brawl === 'bowl' ? kn : f * 0.8; v.set(d.x * go, Math.min(u, 7) * (hit.trip ? 0.75 : 0.9), d.z * go); e.body.grounded = false; return;
  }
  if (was?.mode === 'down' || was?.mode === 'fly') { v.x = d.x * 3; v.z = d.z * 3; if (was.mode === 'down') was.t = Math.max(was.t, 0.9); else was.t = 0; return; }
  const B = enter(e, 'stun', { t: hit.stun ?? 0.35, leanV: -9 - kn });
  v.x = d.x * kn; v.z = d.z * kn;
  if (hit.brawl === 'kick') { v.y = 2.2; B.hang = 0.42; e.body.grounded = false; B.high = true; }
  else if (hit.launch > 0) { v.y = hit.launch; e.body.grounded = false; B.high = true; B.leanV = -16; }
  else if (was?.high && !e.body.grounded) { v.y = Math.max(v.y, 3); B.high = true; }
}
// Laid flat by something that does no harm by itself: a slow body rolling into it.
export function knockDown(e, dir, speed = 4) {
  if (tough(e) || e.dying || e.dead || e.carriedBy || !e.rig) return false;
  e.yaw = Math.atan2(-dir.x, -dir.z); enter(e, 'fly', { spin: 8, whole: 0.25 });
  e.body.vel.set(dir.x * speed * 0.6, 4.5, dir.z * speed * 0.6); e.body.grounded = false; e.poke(-0.4); return true;
}

// ------------------------------------------------------------------ the last hit (EnemyBase.die): beaten, but still flying
export function brawlDeath(e, hit) {
  if (tough(e) || !e.rig) return false;
  const d = dirOf(e, hit), move = moveOf(hit), [f, u, spin] = FLING[move] || FLING.punch, go = hit.brawl === 'bowl' ? hit.knock || 6 : f;
  const it = e.carriedBy; if (it) { try { it.loadout?.carry?.release?.(); } catch (err) {} }
  e.yaw = Math.atan2(-d.x, -d.z);
  enter(e, 'fly', { spin, whole: 1, beaten: true });
  e.body.vel.set(d.x * go, u, d.z * go); e.body.grounded = false;
  if (e.rig.dizzy) e.rig.dizzy.visible = false;
  e.hurtFlash(0.12, 0xffffff); e.fx('star', e.center(), { count: 6 });
  return true;
}

// ------------------------------------------------------------------ one step (EnemyBase.update). true = it did nothing else this step
export function brawlStep(e, dt, ctx) {
  const B = e._brawl; if (!B) return false;
  if (e.stopT > 0) { e.stopT -= dt; return true; }
  B.t += B.mode === 'fly' ? dt : -dt; e.knockT = 0;
  if (B.mode === 'held') return held(e, B, dt);
  e.prevPos.copy(e.pos);
  const v = e.body.vel;
  if (B.mode === 'fly') return fly(e, B, dt, ctx);
  if (B.hang > 0) { B.hang -= dt; v.y += e.gravity * 0.82 * dt; v.x *= 1 - 5 * dt; v.z *= 1 - 5 * dt; }
  else if (e.body.grounded) e.stopH(dt, B.mode === 'down' ? 18 : 14);
  const fell = v.y; e.physicsStep(dt, ctx); if (e._brawl !== B) return true; // lava, a crusher
  try { e.animate(dt, ctx); } catch (err) {}
  if (B.mode === 'stun') {
    B.leanV += (-B.lean * 120 - B.leanV * 11) * dt; B.lean += B.leanV * dt; lay(e, B.high && !e.body.grounded ? Math.max(-1.1, B.lean - 0.5) : Math.max(-0.9, Math.min(0.35, B.lean)));
    if (B.high && e.body.grounded && fell < -1) { B.high = false; B.t = Math.max(B.t, 0.3); B.leanV = 5; e.poke(-0.5); e.fx('dust', e.pos, { count: 4, speed: 1.6 }); e.sfx('land', { pitch: 1.1, volume: 0.5 }); }
    if (B.t <= 0 && e.body.grounded) leave(e);
  } else if (B.mode === 'down') {
    B.a += (-Math.PI / 2 - B.a) * (1 - Math.exp(-dt / 0.05)); const kick = Math.sin(e.t * 15) * 0.09; lay(e, B.a + kick * 0.4, 1); rigOf(e).spin.rotation.z = kick;
    e.carryable = e.body.grounded && !B.noGrab;
    if (B.t <= 0) { e.carryable = false; B.mode = 'up'; B.t = UP; if (e.rig.dizzy) e.rig.dizzy.visible = false; e.sfx('jump', { pitch: 1.6, volume: 0.3 }); }
  } else { // up
    const k = Math.max(0, B.t / UP), s = k * k * (3 - 2 * k); lay(e, -Math.PI / 2 * s, s); rigOf(e).spin.position.y += Math.sin(Math.PI * k) * 0.22; rigOf(e).spin.rotation.z = 0;
    if (B.t <= 0) { leave(e); e.poke(-0.35); }
  }
  return true;
}
function fly(e, B, dt, ctx) {
  const v = e.body.vel, fall = v.y, vx = v.x, vz = v.z;
  e.physicsStep(dt, ctx); if (e._brawl !== B) return true;
  const beaten = B.beaten;
  // over the back, once round or only as far as lying down
  if (B.whole === 1) B.a -= B.spin * dt; else B.a = Math.max(-Math.PI / 2, B.a - B.spin * dt);
  lay(e, B.a, B.whole === 1 ? 0 : Math.min(1, -B.a / (Math.PI / 2)));
  if ((B.puff = (B.puff || 0) - dt) <= 0 && Math.hypot(vx, vz) > 7) { B.puff = 0.045; e.fx('dust', e.center(_c), { count: 1, speed: 0.4 }); }
  if (Math.hypot(vx, vz) > 3) bowl(e, B, vx, vz, ctx);
  if (e._brawl !== B) return true;
  const wall = B.t > 0.03 && Math.hypot(vx, vz) > 3 ? e.wallHit(dt) : null;
  if (wall) {
    e.fx('star', e.center(_c), { count: 7 }); e.sfx('pound', { pitch: 1.4, volume: 0.6 }); e.shake(0.12, 100); e.poke(-0.9);
    if (thrown(e, B, vx, vz)) return true;
    if (beaten) { v.set(0, 0, 0); return gone(e); }
    const into = vx * wall.x + vz * wall.z; v.x = (vx - 2 * into * wall.x) * 0.3; v.z = (vz - 2 * into * wall.z) * 0.3; v.y = Math.max(v.y, 2); B.whole = 0;
  }
  if (e.body.grounded && B.t > 0.06) {
    if (thrown(e, B, vx, vz)) return true;
    e.fx('dust', e.pos, { count: 6, speed: 2.4 }); e.sfx('land', { pitch: 0.9, volume: 0.6 }); e.poke(-0.45);
    if (!B.bounced && fall < -5) { B.bounced = 1; v.y = Math.min(7, -fall * 0.42); v.x = vx * 0.62; v.z = vz * 0.62; e.body.grounded = false; if (!beaten) B.whole = 0, B.a = Math.max(B.a % (Math.PI * 2), -Math.PI / 2 - 0.4), B.spin = 9; }
    else if (beaten) return gone(e);
    else lieDown(e, B.down);
  }
  if (beaten && B.t > 1.6) return gone(e);
  if (!beaten && B.t > 4) lieDown(e);
  return true;
}
function lieDown(e, t = DOWN) { const a = Math.max(-Math.PI / 2 - 0.4, Math.min(0, e._brawl?.a % (Math.PI * 2) || 0)); const B = enter(e, 'down', { t }); B.a = a; e.gravity = B.g0 || G; }
function gone(e) { e.fx('poof', e.center(), { count: 12 }); e.sfx('stomp', { pitch: 1.5, volume: 0.35 }); const B = e._brawl; if (B) e.gravity = B.g0; e._brawl = null; e.finishDeath(); return true; }

// one body meets the others
function bowl(e, B, vx, vz, ctx) {
  const sp = Math.hypot(vx, vz), r = e.body.radius, strong = sp >= BEATS;
  for (const o of e.nearbyActors(r + 1.4)) {
    if (B.hits.has(o) || o.carriedBy || !(o.isEnemy || o.punchable) || o.friendly) continue;
    const dx = o.pos.x - e.pos.x, dz = o.pos.z - e.pos.z, d = Math.hypot(dx, dz); if (d > r + (o.body?.radius ?? 0.5) + 0.12) continue;
    if (o.pos.y > e.pos.y + e.body.height || o.pos.y + (o.body?.height ?? 1) < e.pos.y) continue;
    if (d > 0.2 && dx * vx + dz * vz < 0) continue; // already past it
    B.hits.add(o);
    const dir = new THREE.Vector3(vx / sp + (d > 1e-3 ? dx / d : 0) * 0.55, 0, vz / sp + (d > 1e-3 ? dz / d : 0) * 0.55).normalize();
    let hit = true;
    if (strong || o.punchable) o.onHit?.({ kind: 'blunt', damage: 1, knock: Math.max(7, sp * KEEP), launch: 0, brawl: 'bowl', from: ctx.player || e, dir, pos: e.pos.clone() }, ctx);
    else hit = o.rig ? knockDown(o, dir, sp) : false;
    if (!hit) continue;
    if (o._brawl) o._brawl.hits?.add(e); // they part, rather than knock each other to and fro
    const at = e.center(_c).add(o.pos).multiplyScalar(0.5); at.y = e.pos.y + e.body.height * 0.6;
    e.fx('star', at.clone(), { count: 7 }); e.sfx('kick', { pitch: 0.95 + 0.06 * Math.min(6, B.hits.size), volume: 0.7 });
    try { ctx.hitstop?.(0.035); ctx.events?.emit?.('foeBowled', { entity: o, by: e, strong }); } catch (err) {}
    e.body.vel.x *= 0.72; e.body.vel.z *= 0.72;
    if (thrown(e, B, vx, vz)) return;
  }
}
// Lad threw it: the landing hurts it
function thrown(e, B, vx, vz) {
  if (!B.thrown) return false; B.thrown = false;
  const sp = Math.hypot(vx, vz) || 1; e.invuln = 0;
  e.onHit({ kind: 'blunt', damage: 2, knock: 5, brawl: 'thrown', from: e.ctx.player, dir: new THREE.Vector3(vx / sp, 0, vz / sp) }, e.ctx);
  return true;
}

// ------------------------------------------------------------------ in Lad's arms
function held(e, B, dt) {
  if (!e.carriedBy) { lieDown(e, 0.7); e.gravity = G; return true; }
  B.a += (0 - B.a) * (1 - Math.exp(-dt / 0.06)); try { e.animate(dt, e.ctx); } catch (err) {}
  lay(e, B.a); rigOf(e).spin.rotation.z = Math.sin(e.t * 19) * 0.07; // it wriggles
  e.body.vel.set(0, 0, 0); return true;
}
export function foeHeld(e) {
  const s = e.body.radius; e.rec ||= { radius: s, shape: 'foe', throwSpeed: 17 }; e.mass ??= 1; e.carryable = false;
  enter(e, 'held'); e.sfx('jump', { pitch: 1.9, volume: 0.35 });
}
export function foeThrown(e) { e.invuln = 0; enter(e, 'fly', { spin: 13, whole: 1, thrown: true }); }
// can he pick this up now? (carry.js; the move 'grabFoe' has to be his)
export const grabbable = (e, p) => !!(e.isEnemy && e.carryable && e._brawl?.mode === 'down' && e.body.radius <= 0.8 * (p.scale || 1) && p.moveEnabled?.('grabFoe'));

// ------------------------------------------------------------------ the blow that ends a fight: three foes or more, and nobody left standing near
export function lastFoe(ctx, p, foe) {
  const now = ctx.time || 0, F = (p._fight ||= { at: -9, foes: new Set() }); if (now - F.at > 6 || now < F.at) F.foes.clear(); F.at = now; F.foes.add(foe);
  if (!foe.dead && !foe.dying || F.foes.size < 3) return false;
  const near = ctx.world?.entitiesInRadius?.(p.pos, 14, (e) => e.isEnemy && e.alive !== false && !e.dead && !e.dying && !e.friendly) || [];
  if (near.length) return false; F.foes.clear(); return true;
}
