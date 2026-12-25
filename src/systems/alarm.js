// Foes that hear Lad fight. Hitting a foe is loud: the calm ones around it look up ("!"), turn to him and come, from farther off than they
// would have noticed him by themselves. Level setting `foeAlarm` is how far that carries, in metres (5 when unset, 0 = nobody minds).
// A hit marked `quiet` (the slap out of tiptoeing, play/player/fight.js) tells nobody.
// Tiptoeing hides him from a foe that looks the other way: it notices him only in front of it, or when he is about to touch it. That rule
// (notices) sits behind EnemyBase.plr(). Levels with the stealth system have sight and hearing of their own (stealth.js): there a loud hit
// alerts the guards around it, and tiptoeing only makes him harder to see.

export const ALARM = 5, ROUSED = 4; // metres, seconds a foe stays roused
const CALM = new Set(['patrol', 'idle', 'wander', 'hover', 'walk']); // states in which a foe minds its own business
const SIGHT = 6.5, FRONT = 0.25, FORGETS = 1.2; // how far ahead it sees a tiptoeing hero, cosine of half its view, seconds until it has lost him

export function notices(e, p, now) {
  const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz);
  if (p.state !== 'tiptoe' || e.isBoss || e._rouse > 0) { if (d < SIGHT) e._saw = now; return true; }
  const front = (Math.sin(e.yaw) * dx + Math.cos(e.yaw) * dz) / (d || 1) > FRONT;
  if (d < (e.body?.radius ?? 0.4) + 0.5 || front && d < SIGHT) e._saw = now;
  return now - (e._saw ?? -9) < FORGETS;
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
  const hook = { name: 'alarm', post(e, hit) { const p = ctx.player; if (!e.isEnemy || hit.quiet || !p || hit.from !== p && hit.owner !== p) return; rouse(e); } };
  ctx.hitHooks?.push(hook);
  return { radius: r, dispose() { const i = ctx.hitHooks ? ctx.hitHooks.indexOf(hook) : -1; if (i >= 0) ctx.hitHooks.splice(i, 1); } };
}
