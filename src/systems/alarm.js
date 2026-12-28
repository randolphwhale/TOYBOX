// Foes that hear Lad fight. Hitting a foe is loud: the calm ones around it look up ("!"), turn to him and come, from farther off than they
// would have noticed him by themselves. Level setting `foeAlarm` is how far that carries, in metres (5 when unset, 0 = nobody minds).
// A hit marked `quiet` (the slap out of tiptoeing, play/player/fight.js) tells nobody.
// Tiptoeing: a foe that is not after him yet does not notice him, however close he comes; one on his trail stays on it (notices, behind
// EnemyBase.plr()). Bosses always know. Levels with the stealth system have sight and hearing of their own (stealth.js): there a loud hit
// alerts the guards around it, and tiptoeing only makes him harder to see.
// Giving up (trailStep, after every foe's own think): a foe whose own rules drop him because he got too far or too high keeps after him for
// KEEP seconds more. Its own rules take over again as soon as they have him back. This holds for every foe that turns to him and moves at
// him with EnemyBase's turnToPlayer / turnToward and body.vel; foes that hold still while he looks at them (playerFacingMe) are left alone.

import * as THREE from 'three';

export const ALARM = 5, ROUSED = 4; // metres, seconds a foe stays roused
const CALM = new Set(['patrol', 'idle', 'wander', 'hover', 'walk', 'roam', 'graze', 'watch', 'sleep', 'home', 'return']); // states in which a foe minds its own business
const KEEP = 3, FAR = 22; // seconds a foe goes on after its own rules have lost him, metres at which it lets him go at once
const NEAR = 12; // metres within which a foe that turns to him or is up to something is taken to be after him

// on tiptoe, counting a slap out of it and the moment it takes to go on (a small step, letting go of the key)
const sneaks = (p, now) => { if (p.state === 'tiptoe') p._tipAt = now; const s = now - (p._tipAt ?? -9); return s >= 0 && s < 0.5; };
export function notices(e, p, now) { return !sneaks(p, now) || !!e.isBoss || e._rouse > 0 || now - (e._trail ?? -99) < KEEP; }
// it was hit, or he ran into it: now it knows
export const aware = (e, now) => { e._trail = now; };

const dir = new THREE.Vector3();
const forget = (e) => { e._hunt = null; e._reach = e._lost = e._chase = 0; };
export function trailStep(e, dt, now) {
  e._calm0 ??= e.state; // what it was made doing
  if (e.isBoss || e._w3st || e.dying || e._brawl || e.carriedBy) return;
  const p = e.plr(); if (!p || e.fearT > 0 || e.stunT > 0 || now - (e._shy ?? -9) < 0.5) { if (e._hunt != null) forget(e); return; }
  const d = e.toPlayer(dir), v = e.body.vel, aimed = e._aim === now, busy = !CALM.has(e.state) && e.state !== e._calm0;
  if (e._rouse > 0 || (aimed || busy) && (d < NEAR || e._hunt != null)) e._trail = now;
  if (aimed || busy) {
    const to = v.x * dir.x + v.z * dir.z; e._lost = 0;
    if (aimed && to > 0.8 && to > 0.6 * Math.hypot(v.x, v.z)) { e._chase = (e._chase || 0) + dt; if (e._chase > 0.25) { e._hunt = now; e._reach = Math.max(e._reach || 0, d); e._pace = Math.min(5, to); } }
    else if (busy && e._hunt != null) e._hunt = now;
    e._trailYaw = e.yaw; return;
  }
  e._chase = 0; if (e._hunt == null) return;
  // its own rules have let go of him
  const high = Math.abs(p.pos.y - e.pos.y) > 1.2;
  if (!e._lost && (now - e._hunt > 0.6 || d < e._reach * 0.92 && !high)) { if (now - e._hunt > 0.6) forget(e); return; }
  e._lost += dt * (d > e._reach ? 1 : 0.5);
  if (e._lost > KEEP || d > Math.max(FAR, e._reach * 1.5) || e.noPhysics || e.behavior?.kinematic) { forget(e); e._trail = null; return; }
  e._trail = now; e.yaw = e._trailYaw ?? e.yaw;
  if (d > 0.01) e.turnToward(Math.atan2(dir.x, dir.z), 6, dt); e._aim = null; e._trailYaw = e.yaw;
  if (d < e.body.radius + 0.6 || e.ledgeAhead(0.4)) e.stopH(dt, 40); else e.walk(e._pace);
}

// one step of a foe that has just been roused: true while it only looks up
export function rousedStep(e, dt) {
  if (!(e._rouse > 0)) return false;
  e._rouse -= dt; if (e._rouse <= 0) return false;
  const t = ROUSED + e._rouseLag - e._rouse; if (t < e._rouseLag) return false; // the word takes a moment to reach the farther ones
  if (!e._rouseSaid) { if (!CALM.has(e.state)) { e._rouse = 0; return false; } e._rouseSaid = true; e.showAlert(0.7); if (e.body.grounded && !e.heavy) { e.body.vel.y = 4; e.body.grounded = false; } e.sfx('jump', { pitch: 1.8, volume: 0.35 }); }
  if (t > e._rouseLag + 0.45) return false;
  e.stopH(dt); e.turnToPlayer(10, dt); return true;
}

export function installAlarm(ctx) {
  const set = ctx.settings?.foeAlarm, r = Math.max(0, Math.min(30, Number.isFinite(+set) && set != null && set !== '' ? +set : ALARM));
  const rouse = (at) => {
    const p = ctx.player; if (!(r > 0) || !p || p.dead) return;
    if (ctx.stealth?.enabled) ctx.stealth.alertAll(at.pos, r, p.pos);
    let list = []; try { list = ctx.world?.entitiesInRadius?.(at.pos, r + 0.5, (e) => e !== at && e.isEnemy && !e.isBoss && !e._w3st && typeof e.rouse === 'function' && !e.dead && !e.dying) || []; } catch (e) { list = []; }
    for (const e of list) { const d = Math.hypot(e.pos.x - at.pos.x, e.pos.z - at.pos.z); if (d <= r && Math.abs(e.pos.y - at.pos.y) < 3) e.rouse(d); }
  };
  // every ball that hits says it comes from him, one another foe kicked too: lastTouch knows whose it was
  const hook = { name: 'alarm', post(e, hit) { const p = ctx.player; if (!e.isEnemy || !p || hit.from !== p && hit.owner !== p) return; const by = hit.prop?.lastTouch; if (hit.prop && by !== 'player' && by !== p) return; aware(e, ctx.time || 0); if (!hit.quiet) rouse(e); } };
  ctx.hitHooks?.push(hook);
  return { radius: r, dispose() { const i = ctx.hitHooks ? ctx.hitHooks.indexOf(hook) : -1; if (i >= 0) ctx.hitHooks.splice(i, 1); } };
}
