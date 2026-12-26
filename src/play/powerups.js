// Stream B owns. Powerup definitions consumed by PlayerController.
// Entry: { id, label, color, duration (s, 0 = until hit), absorbsHit (false = never consumed by a hit), onGain(player, ctx), onLose(player, ctx),
//          tuning(t) (mutates the per-step tuning copy; may run several times per substep: keep it pure),
//          tuning gets the running powerup as well: { id, t: seconds left, worn }
//          pace({ t, worn }) -> how fast the world around him runs meanwhile, 1 = as always (World.pace),
//          step(player, dt, ctx) (W4: once per physics substep, before tuning; may call player.removePowerup(id)),
//          onAction(player, ctx) -> true if it consumed the action press }
//          remade: what the remade pickup is called, where that differs. powerupName(def, remade) says the right one
// player.removePowerup(id) removes one (onLose runs).
// Pickup parts (stream D) call player.givePowerup(id). Taking a hit removes the newest non-timed powerup instead of a heart.
import * as THREE from 'three';

const _v = new THREE.Vector3();

// Zoom Boots: the world at a crawl, coming back to its own speed over the last WAKE seconds, so nobody is caught out
export const CRAWL = 0.12, WAKE = 1.5;
// ... and Lad far too fast to handle: he needs a run-up, turns in wide curves and slides on when he wants to stop. Moves with a speed of
// their own keep up with the run, or a long jump would be a brake.
function zoom(t) {
  t.runSpeed *= 2.35; t.groundAccel *= 0.72; t.groundDecel *= 0.5; t.groundGrip *= 0.5; t.skidAccel *= 0.5; t.airDecel *= 0.7;
  for (const k of ['longJumpFwd', 'longJumpMinFwd', 'longJumpChainCap', 'diveFwd', 'diveMaxFwd', 'poundDiveFwd']) t[k] *= 1.5;
}

export const POWERUPS = {
  wings: {
    id: 'wings', label: 'Wings', color: 0xffffff, duration: 0,
    description: 'One extra jump in mid-air',
    tuning(t) { t.airJumps += 1; },
    onGain(p) { p.airJumpsLeft = Math.max(p.airJumpsLeft, 1); },
    onLose() {},
  },
  boots: {
    id: 'boots', label: 'Zoom Boots', color: 0xff4d4d, duration: 15,
    description: 'The world slows to a crawl and Lad runs super fast for 15 s',
    // in a level from Build 42 (worn: false) they are as they were there: a run half as fast again, and nothing else
    tuning(t, { worn } = {}) { if (worn) zoom(t); else { t.runSpeed *= 1.5; t.groundAccel *= 1.3; t.skidAccel *= 1.3; t.airAccel *= 1.3; } },
    pace: ({ worn, t }) => (worn ? CRAWL + (1 - CRAWL) * (1 - Math.min(1, t / WAKE)) : 1),
    onGain() {}, onLose() {},
  },
  grow: {
    id: 'grow', label: 'Grow', color: 0x52d06a, duration: 0,
    description: 'Big and tough: +1 hit, breaks bricks',
    tuning(t) { t.scale = 1.5; t.jumpVel *= 1.04; },
    onGain(p) { p.setScale(1.5); },
    onLose(p) { p.setScale(1); },
  },
  blaster: {
    id: 'blaster', label: 'Blaster', color: 0xff7a1a, duration: 0,
    description: 'Attack unarmed to throw fireballs. Hold Jump and fire while falling for one recoil hop per landing.',
    tuning() {},
    onGain(p) { p.emberSpent = false; },
    step(p) { if (p.grounded && !p.mounted) p.emberSpent = false; },
    onLose(p) { p.fireballs.length = 0; p.emberSpent = false; },
    onAction(p, ctx) {
      p.fireballs = p.fireballs.filter((f) => f && f.alive !== false);
      if (p.fireballs.length >= 2) return true; // still consume: no accidental dive
      const fwd = _v.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      const s = p.scale;
      const pos = new THREE.Vector3(p.pos.x + fwd.x * 0.6 * s, p.pos.y + 0.8 * s, p.pos.z + fwd.z * 0.6 * s);
      const palm = p.model?.sockets?.handR;
      if (palm) {
        const h = palm.getWorldPosition(new THREE.Vector3());
        if (h.distanceToSquared(p.pos) < 4*s*s && h.y > p.pos.y + .35*s) pos.copy(h).addScaledVector(fwd, .18*s);
      }
      const kick = !p.emberSpent && !p.grounded && p.vel.y <= 0 && p._lastInput?.jump?.held &&
        ['fall','jump','jump2','jump3','airjump','walljump','bounce','longjump'].includes(p.state);
      const vel = kick ? new THREE.Vector3(fwd.x*8,-18,fwd.z*8) : new THREE.Vector3(fwd.x * 14 + p.vel.x * 0.3, 3, fwd.z * 14 + p.vel.z * 0.3);
      let e = null;
      try { e = ctx.spawn?.('proj_fireball', { pos: [pos.x, pos.y, pos.z], yawRad: p.yaw, vel, props: { owner: 'player' } }); } catch (err) { console.warn('fireball spawn failed', err); }
      if (e) { e.fromPlayer = true; p.fireballs.push(e); }
      if (e && kick) {
        p.emberSpent = true;
        p.vel.y = 10.5;
        p.jumpCutDone = true;
        p.setState('bounce');
        p.model?.squash?.(1.22);
        ctx.particles?.burst?.('ring', pos, { count: 1, color: 0xffaa33, size: .85 });
      }
      ctx.audio?.play?.('fire', { pos });
      ctx.particles?.burst?.('fire', pos, { count: 6, speed: 2, size: 0.25 });
      p.model?.throwAnim?.(kick);
      return true;
    },
  },
  starshine: {
    id: 'starshine', label: 'Starshine', color: 0xffd23f, duration: 10,
    description: 'Invincible for 10 s',
    tuning(t) { t.runSpeed *= 1.15; t.invincible = true; },
    onGain() {}, onLose() {},
  },
  cape: {
    id: 'cape', label: 'Glide Cape', remade: 'Gilded Cape', color: 0x9b6bff, duration: 0,
    description: 'Hold jump while falling to glide',
    tuning(t) { t.glide = true; },
    onGain() {}, onLose() {},
  },
};

export const powerupName = (def, remade) => (remade && def?.remade) || def?.label;
export const POWERUP_IDS = Object.keys(POWERUPS);
export const getPowerup = (id) => POWERUPS[id] || null;
// PLAN2: data-driven powerups from franchises / systems. def = {id, label, color, duration, description, tuning(t),
// onGain(p,ctx), onLose(p,ctx), onAction(p,ctx)->bool, absorbsHit (default true for duration 0; false = a hit never removes it)}
// Give it with player.givePowerup(id). Returns the stored def (or null for a bad def). Call lazily (not at import time) or at
// module level: it only writes to this table.
export function registerPowerup(def) {
  if (!def || typeof def.id !== 'string' || !def.id) { console.error('[registerPowerup] def.id required'); return null; }
  const d = { label: def.id, color: 0xffffff, duration: 0, description: '', tuning() {}, onGain() {}, onLose() {}, ...def };
  if (!POWERUPS[d.id]) POWERUP_IDS.push(d.id);
  POWERUPS[d.id] = d;
  return d;
}
