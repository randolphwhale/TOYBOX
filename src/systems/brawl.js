// What a fist or a boot does to a foe: hits that carry `brawl: '<move>'` (src/play/player/fight.js) and foes that hit each other.
//
// A foe in a brawl has a record e._brawl = { mode, t, ... } and does nothing of its own until it ends:
//   'stun'  a hit it survived: leaning back from it, drifting; hangs in the air while Lad kicks it there
//   'fly'   sent off its feet: tumbles, bounces once, knocks over the foes it meets; then lies down (or, beaten, is gone in a puff)
//   'down'  on its back, legs in the air; harmless; can be picked up (systems/carry.js), thrown and hit
//   'held'  in Lad's arms, wriggling harder and harder until it hops free (HOLD seconds)
//   'free'  that hop
//   'buried' hammered half into the ground: stuck for a moment, open to hits, can be plucked out and thrown
//   'up'    getting back on its feet
// Foes without a record never enter this file, so nothing changes for the hits of older levels.
// A foe flying at BEATS m/s or more takes the ones it hits with it; slower, it only knocks them down.
// Everything here is horizontal speed in the foe's own gravity frame, like the rest of EnemyBase.
import * as THREE from 'three';

export const BEATS = 9;
export const HOLD = 2.6; // seconds Lad can carry a foe before it is out of his arms
const BURIED = 1.35, SUNK = 0.52; // seconds stuck in the ground, share of its height that is under it
const G = 32, DOWN = 1.9, UP = 0.3, KEEP = 0.62; // gravity while tumbling, seconds on its back, seconds to get up, share of the speed a bowled foe takes on
// a foe beaten by this move leaves with: speed along the blow, speed up, turns (radians a second)
// (w: the endings of the ground combos are the best throws; one press alone never sends a foe as far as they do, and only trips it or shoves it)
const FLING = { smash: [12, 5.5, 22], twister: [10, 7, 18], sky: [1, 19, 9], slap: [1.3, 3.6, 9], punch: [6, 6.5, 11], hook: [2.6, 14, 15], kick: [6, 5, 12], kickLast: [9, 4, 15], sweep: [3.4, 8, 17], slide: [4.5, 10, 16], lunge: [7, 4.5, 14], boot: [7, 6, 12], burst: [13, 8, 17], over: [9.5, 12, 14], fly: [6, 6, 12], flip: [6.5, 10, 17], bury: [4, 9, 12], whirl: [8, 6, 19], bowl: [0, 6, 13], thrown: [5, 7, 13] };
const _d = new THREE.Vector3(), _c = new THREE.Vector3();
const rigOf = (e) => e.rig;
const mid = (r) => -(r.inner?.position.y ?? r.spin.children[0]?.position.y ?? 0); // how high the middle of its body is when it stands
const flat = (e) => Math.hypot(e.body.vel.x, e.body.vel.z);
const moveOf = (hit) => (hit.brawl === 'kick' && hit.last ? 'kickLast' : hit.brawl === 'punch' && hit.launch > 0 ? 'hook' : hit.brawl);
const tough = (e) => !!(e.heavy || e.isBoss || e.behavior?.kinematic);
function dirOf(e, hit, out = _d) {
  if (hit?.toward) out.copy(hit.toward); else if (hit?.dir?.isVector3) out.copy(hit.dir); else if (hit?.from?.pos) out.copy(e.pos).sub(hit.from.pos); else out.set(-Math.sin(e.yaw), 0, -Math.cos(e.yaw));
  out.y = 0; return out.lengthSq() > 1e-6 ? out.normalize() : out.set(0, 0, 1);
}
function enter(e, mode, o = {}) {
  const was = e._brawl; e.releaseTurn?.(1.2);
  const B = (e._brawl = { a: was?.a || 0, cy: was?.cy ?? null, g0: was ? was.g0 : e.gravity, hits: was?.hits || new Set(), lean: 0, leanV: 0, hang: 0, bounced: 0, ...o, mode, t: o.t ?? 0 });
  if (mode === 'fly') { B.puff = o.clear ? 0.3 : 0; B.hits = new Set([e]); e.gravity = G; }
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
  const d = dirOf(e, hit), v = e.body.vel, was = e._brawl, move = moveOf(hit), kn = hit.shove ?? (hit.knock || 0), off = hit.trip || hit.shove == null && kn >= BEATS || hit.brawl === 'bowl' || hit.brawl === 'thrown';
  if (e.carriedBy) return;
  if (hit.brawl === 'bury') return bury(e, d);
  e.yaw = Math.atan2(-d.x, -d.z);                                   // it takes the blow from the front, so it always falls on its back
  if (off) { // off its feet
    const [f, u, spin] = FLING[move] || FLING.punch;
    enter(e, 'fly', { clear: !!hit.toward, spin: hit.trip ? 9 : spin, whole: hit.trip ? 0.25 : 1, down: hit.down, noGrab: hit.noGrab });
    const go = hit.brawl === 'bowl' ? kn : f * 0.8 * (hit.power || 1); v.set(d.x * go, Math.min(u, hit.brawl === 'over' || hit.brawl === 'flip' ? 12 : 7) * (hit.trip ? 0.75 : 0.9), d.z * go); e.body.grounded = false; return;
  }
  if (was?.mode === 'buried') { if ((hit.knock || 0) < BEATS && !(hit.launch > 9)) { was.wob = 1; was.t = Math.max(was.t, 0.45); return; } pluck(e); } // small hits rock it where it sticks, a big one knocks it out
  if (was?.mode === 'down' || was?.mode === 'fly') { v.x = d.x * 3; v.z = d.z * 3; if (was.mode === 'down') was.t = Math.max(was.t, 0.9); else was.t = 0; return; }
  const B = enter(e, 'stun', { t: hit.stun ?? 0.35, leanV: -9 - kn });
  v.x = d.x * kn; v.z = d.z * kn;
  if (hit.brawl === 'kick') { v.y = 2.2; B.hang = 0.42; e.body.grounded = false; B.high = true; }
  else if (hit.launch > 0 && (hit.shove == null || hit.pop)) { v.y = hit.pop || hit.launch; e.body.grounded = false; B.high = true; B.leanV = -16; }
  else if (was?.high && !e.body.grounded) { v.y = Math.max(v.y, 3); B.high = true; }
}
// Laid flat by something that does no harm by itself: a slow body rolling into it.
export function knockDown(e, dir, speed = 4) {
  if (tough(e) || e.dying || e.dead || e.carriedBy || !e.rig) return false;
  e.yaw = Math.atan2(-dir.x, -dir.z); enter(e, 'fly', { spin: 8, whole: 0.25 });
  e.body.vel.set(dir.x * speed * 0.6, 4.5, dir.z * speed * 0.6); e.body.grounded = false; e.poke(-0.4); return true;
}

// Rocked back on its heels, unharmed: a ground pound that came down beside it.
export function rockBack(e, dir) {
  if (tough(e) || e.dying || e.dead || e.carriedBy || !e.rig || e._brawl || !e.body?.grounded) return false;
  e.yaw = Math.atan2(-dir.x, -dir.z); enter(e, 'stun', { t: 0.45, leanV: -8 }); e.body.vel.set(dir.x * 4, 0, dir.z * 4); return true;
}

// ------------------------------------------------------------------ the last hit (EnemyBase.die): beaten, but still flying
export function brawlDeath(e, hit) {
  if (tough(e) || !e.rig) return false;
  const d = dirOf(e, hit), move = moveOf(hit), [f, u, spin] = FLING[move] || FLING.punch, go = hit.brawl === 'bowl' ? hit.knock || 6 : f * (hit.power || 1);
  const it = e.carriedBy; if (it) { try { it.loadout?.carry?.release?.(); } catch (err) {} }
  e.yaw = Math.atan2(-d.x, -d.z);
  if (hit.brawl === 'bury' && e.body.grounded) { bury(e, d, true); return true; }
  if (e._brawl?.mode === 'buried') pluck(e);
  enter(e, 'fly', { clear: !!hit.toward, spin, whole: 1, beaten: true });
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
  if (B.mode === 'buried') return stuck(e, B, dt, ctx);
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
  } else if (B.mode === 'free') {
    B.a -= (B.a + 0) * (1 - Math.exp(-dt / 0.06)); lay(e, B.a); if (e.body.grounded && B.t < 0.5 || B.t < -1) { leave(e); e.poke(-0.4); e.fx('dust', e.pos, { count: 4, speed: 1.6 }); }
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
  if (e.body.grounded && B.bury) { bury(e, _d.set(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)), beaten); return true; }
  if (e.body.grounded && B.t > 0.06) {
    if (thrown(e, B, vx, vz)) return true;
    e.fx('dust', e.pos, { count: 6, speed: 2.4 }); e.sfx('land', { pitch: 0.9, volume: 0.6 }); e.poke(-0.45);
    if (!B.bounced && fall < -5) { B.bounced = 1; v.y = Math.min(7, -fall * 0.42); v.x = vx * 0.62; v.z = vz * 0.62; e.body.grounded = false; if (!beaten) B.whole = 0, B.a = Math.max(B.a % (Math.PI * 2), -Math.PI / 2 - 0.4), B.spin = 9; }
    else if (beaten) return gone(e);
    else lieDown(e, B.down, B.noGrab);
  }
  if (beaten && B.t > 1.6) return gone(e);
  if (!beaten && B.t > 4) lieDown(e);
  return true;
}
function lieDown(e, t = DOWN, noGrab = false) { const a = Math.max(-Math.PI / 2 - 0.4, Math.min(0, e._brawl?.a % (Math.PI * 2) || 0)); const B = enter(e, 'down', { t, noGrab }); B.a = a; e.gravity = B.g0 || G; }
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
  const late = Math.max(0, Math.min(1, (0.9 - B.t) / 0.9)); B.ph = (B.ph || 0) + dt * (19 + 24 * late); // B.t runs down: the last second it fights to get out
  lay(e, B.a); rigOf(e).spin.rotation.z = Math.sin(B.ph) * (0.07 + 0.22 * late); rigOf(e).spin.position.y += Math.abs(Math.sin(B.ph * 0.5)) * 0.12 * late;
  if (late > 0 && (B.say = (B.say || 0) - dt) <= 0) { B.say = 0.24; e.sfx('jump', { pitch: 1.9 + late * 0.4, volume: 0.16 }); }
  if (B.t <= 0) return hopFree(e);
  e.body.vel.set(0, 0, 0); return true;
}
export function foeHeld(e) {
  const s = e.body.radius; e.rec ||= { radius: s, shape: 'foe', throwSpeed: 17 }; e.mass ??= 1; e.carryable = false;
  if (e._brawl?.mode === 'buried') pluck(e);
  enter(e, 'held', { t: HOLD }); e.sfx('jump', { pitch: 1.9, volume: 0.35 });
}
// Time is up: out of his arms with a hop over his head or away in front of him, back on its feet, and on with what it was doing
function hopFree(e) {
  const p = e.carriedBy, a = p?.yaw || 0; try { p?.loadout?.carry?.release?.(); } catch (err) {}
  e.invuln = 0; e._kickCd = 0.3; const B = enter(e, 'free', { t: 0.7 }); e.gravity = G; B.a = 0; e.yaw = a + Math.PI;
  e.body.vel.set(Math.sin(a) * 5.5, 9, Math.cos(a) * 5.5); e.body.grounded = false; if (p) { p.model?.squash?.(0.84); p.iframes = Math.max(p.iframes || 0, 0.4); }
  e.poke(0.5); e.fx('star', e.center(_c), { count: 5 }); e.sfx('jump', { pitch: 1.4, volume: 0.6 });
  return true;
}

// ------------------------------------------------------------------ hammered into the ground
function mound(e) { // the ring of earth it sticks in
  const r = rigOf(e); if (!r) return null; let m = r.mound; if (m) return m;
  const g = new THREE.TorusGeometry(1, 0.3, 5, 11), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getY(i), P.getX(i)), k = 1 + 0.16 * Math.sin(a * 5 + 1) + 0.08 * Math.sin(a * 9); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * (0.85 + 0.3 * Math.sin(a * 4))); }
  g.rotateX(-Math.PI / 2); g.computeVertexNormals(); m = r.mound = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8a5a34, flatShading: true })); m.name = 'mound'; m.castShadow = false; m.receiveShadow = true; m.userData.noBatch = true;
  m.scale.setScalar(e.body.radius / (e.sc || 1) * 1.12); (r.spin.parent || e.object3D).add(m); return m;
}
function bury(e, d, beaten = false) {
  if (!e.body.grounded && !beaten) { const B = enter(e, 'fly', { spin: 7, whole: 0.25 }); e.body.vel.set(0, -22, 0); B.bury = true; return; } // out of the air: down it goes first
  e.yaw = Math.atan2(-d.x, -d.z); const B = enter(e, 'buried', { t: beaten ? 0.55 : BURIED, sunk: 0, beaten, wob: 1 }); B.a = 0;
  const m = mound(e); if (m) m.visible = true; e.body.vel.set(0, 0, 0);
  e.fx('dust', e.pos, { count: 7, speed: 4.2 }); e.sfx('pound', { pitch: 1.15, volume: 0.8 }); if (beaten) e.hurtFlash(0.12, 0xffffff);
}
function pluck(e) { const r = rigOf(e); if (r?.mound) r.mound.visible = false; if (r?.spin) { r.spin.rotation.set(0, 0, 0); r.spin.position.y = mid(r); } e.carryable = false; e.fx('dust', e.pos, { count: 9, speed: 3 }); e.sfx('stomp', { pitch: 1.7, volume: 0.5 }); }
function stuck(e, B, dt, ctx) {
  B.sunk += (SUNK - B.sunk) * (1 - Math.exp(-dt / 0.035)); B.wob = Math.max(0, B.wob - dt * 2.4); e.stopH(dt, 60); e.physicsStep(dt, ctx); if (e._brawl !== B) return true;
  try { e.animate(dt, ctx); } catch (err) {}
  const r = rigOf(e), late = Math.max(0, 1 - B.t / 0.4), w = Math.sin(e.t * 34) * (0.16 * B.wob + 0.12 * late) + Math.sin(e.t * 9) * 0.05;
  lay(e, w * 0.5); r.spin.rotation.z = w; r.spin.position.y -= mid(r) * 2 * B.sunk;
  if (!e.body.grounded) { pluck(e); leave(e); return true; } // the ground went away under it
  e.carryable = !B.beaten;
  if (B.t > 0) return true;
  pluck(e); if (B.beaten) { gone(e); return true; }
  e.gravity = B.g0; const N = enter(e, 'free', { t: 0.4 }); e.gravity = G; N.a = 0; e.body.vel.set(0, 8, 0); e.body.grounded = false; e.poke(0.6); return true;
}
export function foeThrown(e) { e.invuln = 0; enter(e, 'fly', { spin: 13, whole: 1, thrown: true }); }
// can he pick this up now? (carry.js; the move 'grabFoe' has to be his)
export const grabbable = (e, p) => !!(e.isEnemy && e.carryable && (e._brawl?.mode === 'down' || e._brawl?.mode === 'buried') && e.body.radius <= 0.8 * (p.scale || 1) && p.moveEnabled?.('grabFoe'));

// ------------------------------------------------------------------ the blow that ends a fight: three foes or more, and nobody left standing near
export function lastFoe(ctx, p, foe) {
  const now = ctx.time || 0, F = (p._fight ||= { at: -9, foes: new Set() }); if (now - F.at > 6 || now < F.at) F.foes.clear(); F.at = now; F.foes.add(foe);
  if (!foe.dead && !foe.dying || F.foes.size < 3) return false;
  const near = ctx.world?.entitiesInRadius?.(p.pos, 14, (e) => e.isEnemy && e.alive !== false && !e.dead && !e.dying && !e.friendly) || [];
  if (near.length) return false; F.foes.clear(); return true;
}
