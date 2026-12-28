// champ Wave 4B power suits (W3-10 suits engine, src/play/player/suits.js defineSuit) + looks (registerSuitLook) + pickups.
//   Pole-Vaulter  carries a fibreglass pole. RUN-UP matters: keep running and the gauge fills (1.2 s); press Action on the ground to
//                 plant the pole and vault, from a 1.5 m hop at a jog to an 8 m soar at a full run-up, keeping your speed. No run-up,
//                 no vault (Springtail coils standing still; Fizzrocket shakes up; this one is speed into height).
//   Goalkeeper    padded gloves. HOLD Action to set your feet: you shuffle slowly, nothing from the front hurts you, and enemy shots
//                 (balls, orbs, arrows) that reach your gloves are CAUGHT and held; let go to throw the catch where you face (it now
//                 hits enemies; return a boss's own orbs). TAP Action for a diving save that catches shots on the way.
//                 (Mirror spells bounce shots back at once; the keeper holds, aims and times the return.)
// Pickups `champ_suit_vaulter` / `champ_suit_keeper`.
import { diveBtn } from '../../input/diveButton.js';
import * as THREE from 'three';
import { defineSuit, suitPid } from '../../play/player/suits.js';
import { registerSuitLook } from '../../play/player/suitlook.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { C } from './models.js';

const _a = new THREE.Vector3(), _f = new THREE.Vector3();
const leap = (p, state, vy) => { p.vel.y = vy; p.grounded = false; if (p.body) p.body.grounded = false; p.coyoteT = 1; p.jumpCutDone = true; p.bufferT = 0; p.pos.y += 0.05; p.setState(state); };
const onGround = (p) => p.grounded && !p._isAir?.(p.state);
const fwdOf = (p, out) => { const f = p.forward; if (f) out.set(f.x, 0, f.z); else out.set(Math.sin(p.yaw || 0), 0, Math.cos(p.yaw || 0)); if (out.lengthSq() < 1e-6) out.set(0, 0, 1); return out.normalize(); };

export const VAULTER = defineSuit({
  id: 'champ_pole_vaulter', label: 'Pole-Vaulter', color: C.track, accent: C.chalk, P: 1, aspects: ['air'], tags: ['champ', 'sports', 'vault'],
  verb: 'Keep running to fill your run-up (1.2 s), then press Action to plant the pole and vault: a jog gives a hop, a full run-up an 8 m soar that keeps your speed',
  actionHint: 'On the ground after a run-up: plant the pole and vault', limit: 'No run-up, no vault; the pole is too long to plant in mid-air',
  course: 'High ledges at the end of long run-ups, walls with a running track in front, gaps that need height AND distance',
  gauge: (p) => Math.min(1, (p.suit.data.run || 0) / 1.2),
  step(p, dt) {
    const d = p.suit.data, sp = Math.hypot(p.vel.x, p.vel.z), need = (p.tuning?.runSpeed ?? 7) * 0.7;
    if (onGround(p) && sp > need) d.run = Math.min(1.5, (d.run || 0) + dt); else if (onGround(p)) d.run = Math.max(0, (d.run || 0) - dt * 2.5);
    if (d.vault > 0) { d.vault -= dt; if ((d.tr = (d.tr || 0) - dt) <= 0) { d.tr = 0.06; p._burst?.('sparkle', _a.copy(p.pos).setY(p.pos.y + 0.8), { count: 1, color: C.gold }); } }
    return false;
  },
  action(p) {
    const d = p.suit.data; if (!onGround(p)) return false;
    const k = Math.min(1, (d.run || 0) / 1.2); if (k < 0.2) { p._audio?.('empty', { pitch: 1.4, volume: 0.4 }); return true; }
    const sp = Math.hypot(p.vel.x, p.vel.z); fwdOf(p, _f); const keep = Math.max(sp, 4) * 1.05;
    leap(p, 'jump2', 7 + 10.5 * k * k); p.vel.x = _f.x * keep; p.vel.z = _f.z * keep; d.run = 0; d.vault = 0.9;
    p._audio?.('whoosh', { pitch: 0.8 + k * 0.4 }); p._dust?.(8, 1.2); p._move_?.('poleVault'); return true;
  },
});

const isFoeShot = (pr, p) => pr && pr.alive !== false && !pr.dead && !pr.dying && !pr.fromPlayer && pr.owner !== p && pr.body?.vel;
export const KEEPER = defineSuit({
  id: 'champ_goalkeeper', label: 'Goalkeeper', color: C.lime, accent: C.black, P: 1, aspects: ['earth'], tags: ['champ', 'sports', 'catch'],
  verb: 'Hold Action to set your feet: shots from the front cannot hurt you and the ones that reach your gloves are caught; let go to throw the catch back where you face. Tap Action for a diving save',
  actionHint: 'Tap: diving save (catches shots). Hold: set and catch; release: throw', limit: 'You shuffle slowly while set; one catch at a time',
  course: 'Turret alleys, ball machines, bosses that throw (return their own orbs), shots you need to carry to a target',
  gauge: (p) => (p.suit.data.held ? 1 : p.state === 'champKeep' ? 0.5 : 0),
  action(p) { const d = p.suit.data; if (d.pressT != null) return true; d.pressT = 0; return true; },
  hold(p, dt, input) {
    const d = p.suit.data;
    if (d.pressT != null) {
      if (diveBtn(input).held) { d.pressT += dt; if (d.pressT > 0.18 && onGround(p) && p.state !== 'champKeep') { p.setState('champKeep'); p._audio?.('stomp', { pitch: 1.4, volume: 0.4 }); } }
      else {
        if(p.state!=='champKeep' && d.held) KEEPER_THROW(p,d);
        if (p.state === 'champKeep') { if (d.held) KEEPER_THROW(p, d); p.setState('idle'); }
        else if (d.pressT <= 0.18 && !d.dive) { fwdOf(p, _f); d.dive = 0.55; if (onGround(p)) leap(p, 'jump', 4.5); p.vel.x = _f.x * 11; p.vel.z = _f.z * 11; p._audio?.('whoosh', { pitch: 1.2 }); p._move_?.('keeperDive'); }
        d.pressT = null;
      }
    }
  },
  step(p, dt) {
    const d = p.suit.data;
    if (d.dive > 0) { d.dive = Math.max(0,d.dive-dt); if (onGround(p) && d.dive < 0.35) d.dive = 0; }
    if ((p.state === 'champKeep' || d.dive > 0) && !d.held) { // catch window: shots inside the gloves' reach, in front
      fwdOf(p, _f); const cx = p.pos.x + _f.x * 0.5, cy = p.pos.y + 1.0, cz = p.pos.z + _f.z * 0.5;
      for (const pr of p.ctx?.projectiles || []) { if (!isFoeShot(pr, p)) continue; const dx = pr.pos.x - cx, dy = pr.pos.y - cy, dz = pr.pos.z - cz; if (dx * dx + dy * dy + dz * dz > 1.6 * 1.6) continue; if ((pr.pos.x - p.pos.x) * _f.x + (pr.pos.z - p.pos.z) * _f.z < -0.2) continue;
        d.catchOwner=pr.owner; d.held = pr; pr.fromPlayer = true; pr.owner = p; pr._keeperHeld = true; p._audio?.('catch', { pitch: 1.2 }); p._burst?.('ring', pr.pos.clone(), { color: C.lime, size: 0.5 }); p.ctx?.events?.emit?.('suitAction', { id: 'champ_goalkeeper', kind: 'catch' }); break; }
    }
    if (d.held) { const pr = d.held; if (pr.dead || pr.alive === false || pr.dying) { d.held = null; } else { fwdOf(p, _f); _a.set(p.pos.x + _f.x * 0.75, p.pos.y + 1.05, p.pos.z + _f.z * 0.75); pr.pos.copy(_a); if (pr.body?.pos && pr.body.pos !== pr.pos) pr.body.pos.copy(_a); pr.body.vel.set(0, 0, 0); if ('life' in pr) pr.life = Math.max(pr.life, 2); } }
    if (p.state !== 'champKeep' && d.held && !(d.dive > 0) && d.pressT == null) KEEPER_THROW(p, d); // a diving save throws on landing
    return false;
  },
  hurt(p, o) { if (p.state !== 'champKeep' && !(p.suit.data.dive > 0)) return undefined; const f = o?.from?.pos || (o?.from?.isVector3 ? o.from : null); if (!f) return 'immune'; fwdOf(p, _f); return (f.x - p.pos.x) * _f.x + (f.z - p.pos.z) * _f.z > -0.3 ? 'immune' : undefined; },
  lose(p) { const d = p.suit?.data; if (d?.held) { d.held.fromPlayer = false; d.held._keeperHeld=false; d.held.owner=d.catchOwner; d.held = null; } },
  states: { champKeep(p, dt, input, w, t) {
    const d=p.suit.data;
    if(input.jump?.pressed && d.held && !p._ceilingLow()){
      leap(p,'jump',t.jumpVel);p.bufferT=0;p._suitJump('jump',t);return;
    }
    p._accelH(dt,w,2.8,18,23,25);
    if(w.mag>.2)p._faceToward(w.x,w.z,dt*5);
    p.vel.y-=t.gravityDown*dt;p._suitMove(dt,input,t);
    if(!p.grounded)p.setState('fall');else if(!diveBtn(input).held)p.setState('idle'); } },
});
function KEEPER_THROW(p, d) {
  const pr = d.held; d.held = null; if (!pr || pr.dead || pr.alive === false) return; fwdOf(p, _f);
  pr.body.vel.set(_f.x * 20, 2.5, _f.z * 20); pr.fromPlayer = true; pr.owner = p; pr._cbRefl = true; pr._keeperHeld = false; if ('life' in pr) pr.life = Math.max(pr.life, 2.5);
  if (typeof pr.start === 'function' && 'started' in pr) { pr.started = false; }
  p._audio?.('kick', { pitch: 1.1 }); p._move_?.('keeperThrow'); p.ctx?.events?.emit?.('suitAction', { id: 'champ_goalkeeper', kind: 'throw' });
}

// looks (W4 registerSuitLook)
registerSuitLook('champ_pole_vaulter', {
  colors: { shirt: C.track, shorts: C.navy, hat: C.track, hatDark: C.chalk, pom: C.gold, scarf: C.chalk, mitten: C.skin, boot: C.chalk, badge: C.gold },
  scarf: false,
  hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.6, 1); B.tor(0.39, 0.04, L.hatDark, g, 0, 0.1, 0); },
  back(B, g) { const pole = B.cyl(0.03, 0.03, 2.6, 0xffe14d, g, 0, -0.1, -0.14); pole.rotation.z = 1.25; B.sph(0.05, 0x24262e, g, -1.2, 0.27, -0.14); B.sph(0.05, 0x24262e, g, 1.2, -0.48, -0.14); },
  extras(B, m) { for (const b of m.boots) B.box(0.3, 0.05, 0.4, C.gold, b, 0, -0.12, 0.02); return null; },
});
registerSuitLook('champ_goalkeeper', {
  colors: { shirt: C.lime, shorts: C.black, hat: C.black, hatDark: C.lime, pom: C.lime, scarf: C.black, mitten: C.chalk, boot: C.black, badge: C.black },
  scarf: false,
  hat(B, g, L) { B.hemi(0.4, L.hat, g, 0, 0.02, -0.02, 1, 0.7, 1.05); const peak = B.box(0.36, 0.03, 0.2, L.hat, g, 0, 0.04, 0.42); peak.rotation.x = -0.15; },
  back(B, g) { B.box(0.22, 0.26, 0.02, C.chalk, g, 0, -0.1, -0.2); B.box(0.04, 0.18, 0.03, C.black, g, 0, -0.1, -0.215); },
  extras(B, m) { for (const h of m.mittens || []) { B.sph(0.16, C.chalk, h, 0, 0, 0, 1.1, 1.2, 0.7); B.box(0.24, 0.06, 0.12, C.lime, h, 0, -0.1, 0); } return null; },
});

// ------------------------------------------------------------------ pickups (spinning suit capsules)
class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.7, centerY: 0.75 }); this.suitId = id; }
  onCollect(ctx) { const p = ctx.player; try { p?.giveSuit?.(this.suitId); } catch (e) { console.error(e); } const at = toWorld(this, 0, 0.7, 0); sound(ctx, 'powerup', { pos: at, pitch: 1.05 }); burst(ctx, 'confetti', at, { count: 20 }); }
}
function capsule(kit, id) {
  const s = kit.group(); s.name = 'spin'; s.position.y = 0.75; const g = kit.group(); g.position.y = -0.55; s.add(g);
  const gl = kit.sphere(0.55, kit.mat(0xffffff, { transparent: true, opacity: 0.3 })); gl.position.y = 0.0; gl.castShadow = false; g.add(gl);
  if (id === 'champ_pole_vaulter') { const p = kit.cyl(0.04, 0.04, 1.0, C.yellow, 8); p.rotation.z = 0.8; p.position.set(0, 0.2, 0); g.add(p); const bar = kit.box(0.8, 0.05, 0.05, C.track); bar.position.set(0, 0.75, 0); g.add(bar); }
  else { for (const sx of [-1, 1]) { const m = kit.sphere(0.2, C.chalk); m.scale.set(1, 1.2, 0.6); m.position.set(sx * 0.18, 0.5, 0); g.add(m); const cuff = kit.cyl(0.13, 0.13, 0.1, C.lime, 12); cuff.position.set(sx * 0.18, 0.22, 0); g.add(cuff); } }
  const base = kit.cyl(0.5, 0.55, 0.12, C.gold, 18, { emissive: 0x553300 }); base.position.y = -0.05; g.add(base);
  return kit.group(s);
}
const pickup = (key, id, sd) => ({
  id: 'champ_suit_' + key, category: 'powerups', franchise: 'champ', label: sd.label + ' Suit', tags: ['champ', 'sports', 'suit', 'power suit', 'costume', key, ...(sd.aspects || [])],
  description: `Power suit. ${sd.verb}. Action: ${sd.actionHint || sd.actionText || sd.verb}. Lost on a hit unless the level says otherwise`, size: [1.4, 1.5, 1.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => capsule(kit, id), colliders: () => [sensorCyl(0.7, 1.4)], create: (part, ctx) => new SuitPickup(part, ctx, id),
});
export const SUIT_DEFS = [VAULTER && pickup('vaulter', 'champ_pole_vaulter', VAULTER), KEEPER && pickup('keeper', 'champ_goalkeeper', KEEPER)].filter(Boolean);
export const SUIT_POWERUP_IDS = [suitPid('champ_pole_vaulter'), suitPid('champ_goalkeeper')];
