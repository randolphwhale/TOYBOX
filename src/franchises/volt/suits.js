// volt Wave 4 power suits (W3-10 suits engine, defineSuit) + their looks (registerSuitLook) + pickups.
//   Circuit Suit  a glowing circuit-traced bodysuit. Wall-runs last twice as long (towers, up-run strips, Sign Spinners); Data Streams
//                 lift you at any Flow; touching a hackable bot or device hacks it at once. Action in the air = a neon air-dash
//                 straight ahead (once per jump) that adds Flow.
//   Skater Rig    always-on inline skates and a helmet. You roll faster and keep your speed (less braking); Flow drains slowly while you
//                 keep rolling. Action on the ground = a kickflip ollie that keeps your full speed and adds Flow; in the air = a
//                 board-slam straight down that bowls over small bots where you land.
// Pickups `volt_suit_circuit` / `volt_suit_skater`.
import * as THREE from 'three';
import { defineSuit } from '../../play/player/suits.js';
import { registerSuitLook } from '../../play/player/suitlook.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { C, glowM, ghostM } from './models.js';
import { addFlow } from './flow.js';

const _a = new THREE.Vector3();
const foesNear = (p, r) => { try { return p.ctx.world?.entitiesInRadius?.(p.pos, r, (e) => e && e.isActor && e.isEnemy && !e.isBoss && !e.dead) || []; } catch (e) { return []; } };

export const CIRCUIT = defineSuit({
  id: 'volt_circuit', label: 'Circuit Suit', color: 0x2ff3ff, accent: 0xff2fa8, P: 1, aspects: ['shock'], tags: ['volt'],
  verb: 'Wall-runs last twice as long, Data Streams lift you at any Flow, and touching a hackable bot or device hacks it on the spot',
  actionText: 'In the air: a neon air-dash straight ahead (once per jump)', limit: 'One air-dash per jump',
  course: 'Wall-run towers, up-run shafts, Data Streams, hackable doors and turrets',
  step(p, dt) {
    const d = p.suit.data; if (p.grounded) d.dashed = false;
    if (d.dash > 0) { d.dash -= dt; const f = p.forward; p.vel.x = f.x * 17; p.vel.z = f.z * 17; p.vel.y = Math.max(p.vel.y, 0.5); if ((d.db = (d.db || 0) - dt) <= 0) { d.db = 0.03; p._burst?.('sparkle', _a.copy(p.pos).setY(p.pos.y + 0.8), { count: 2, color: C.cyan }); } }
    if ((d.hk = (d.hk || 0) - dt) <= 0) { d.hk = 0.15; // hack by touch
      try { for (const e of p.ctx.world?.entitiesInRadius?.(p.pos, 1.6, (e) => e && e.hackable && !e.hackable.done && !e.dead) || []) { e.hackable.onHack?.(p.ctx, p); if (e.hackable.once !== false) e.hackable.done = true; p._audio?.('unlock'); p.ctx.game?.toast?.('Hacked: ' + (e.hackable.label || 'device')); addFlow(p.ctx, 15, 'hack'); } } catch (e) { /* */ } }
    return false;
  },
  action(p) {
    const d = p.suit.data; if (p.grounded || p.water || d.dashed) return false;
    d.dashed = true; d.dash = 0.22; p._audio?.('zap', { pitch: 1.4 }); p._burst?.('shock', p.pos, { count: 12, color: C.cyan }); addFlow(p.ctx, 8, 'dash'); p._move_?.('circuitDash'); return true;
  },
});

export const SKATER = defineSuit({
  id: 'volt_skater', label: 'Skater Rig', color: 0xe8ff3a, accent: 0x2a2a36, P: 1, aspects: ['wind'], tags: ['volt'],
  verb: 'Always-on skates: you roll faster and keep your speed; Flow drains slowly while you keep rolling',
  actionText: 'On the ground: a kickflip ollie that keeps your speed. In the air: a board-slam straight down', limit: 'Turning is a little wider; braking takes longer',
  course: 'Long streets, rail networks, kicker ramps, speed cameras and Flow gates',
  tune(t) { t.runSpeed *= 1.3; t.groundAccel *= 0.8; t.groundDecel *= 0.35; t.skidAccel *= 0.6; t.turnRate *= 0.8; },
  step(p, dt) {
    const d = p.suit.data; const sp = Math.hypot(p.vel.x, p.vel.z);
    if (p.grounded && sp > 6 && (d.f = (d.f || 0) - dt) <= 0) { d.f = 0.5; addFlow(p.ctx, 2, 'skate'); }
    if (p.grounded && sp > 4 && (d.sp = (d.sp || 0) - dt) <= 0) { d.sp = 0.08; p._burst?.('sparkle', _a.copy(p.pos), { count: 1, color: C.acid }); }
    if (d.slam) { if (p.grounded || p.water) { d.slam = false; p._audio?.('pound', { pitch: 1.3 }); p._burst?.('poof', p.pos, { count: 10, color: 0xffffff });
        for (const e of foesNear(p, 1.8)) { try { e.onHit({ kind: 'pound', from: p, dir: new THREE.Vector3(0, -1, 0), pos: p.pos.clone() }, p.ctx); } catch (er) { /* */ } } }
      else { p.vel.y = Math.min(p.vel.y, -22); } }
    return false;
  },
  action(p) {
    const d = p.suit.data;
    if (p.grounded && !p.water) { const vx = p.vel.x, vz = p.vel.z; try { p.launch?.({ x: vx * 1.05, y: 10.5, z: vz * 1.05 }, { lockMs: 120 }); } catch (e) { p.vel.y = 10.5; } addFlow(p.ctx, 6, 'ollie'); p._audio?.('jump2', { pitch: 1.3 }); p._move_?.('kickflip'); return true; }
    if (!p.water && !d.slam) { d.slam = true; p.vel.y = -22; p._audio?.('whoosh', { pitch: 1.4 }); p._move_?.('boardSlam'); return true; }
    return false;
  },
});

// looks (W4 registerSuitLook)
registerSuitLook('volt_circuit', {
  colors: { shirt: 0x16161e, shorts: 0x16161e, hat: 0x16161e, hatDark: 0x2a2a36, pom: 0x2ff3ff, scarf: 0xff2fa8, mitten: 0x2ff3ff, boot: 0x2a2a36, badge: 0x2ff3ff },
  scarf: false,
  hat(B, g, L) { B.sph(0.47, L.hat, g, 0, 0, 0, 1, 1, 1, 20); const v = B.box(0.6, 0.14, 0.1, B.glow(0x2ff3ff), g, 0, 0.02, 0.42); void v; for (const sx of [-1, 1]) B.box(0.04, 0.3, 0.04, B.glow(0xff2fa8), g, sx * 0.3, 0.3, 0.1); },
  back(B, g) { B.box(0.06, 0.5, 0.04, B.glow(0x2ff3ff), g, -0.08, -0.15, -0.1); B.box(0.06, 0.35, 0.04, B.glow(0xff2fa8), g, 0.08, -0.08, -0.1); },
  extras(B, m) { for (const b of m.boots || []) B.box(0.34, 0.05, 0.42, B.glow(0x2ff3ff), b, 0, 0.02, 0.02); return null; },
});
registerSuitLook('volt_skater', {
  colors: { shirt: 0xe8ff3a, shorts: 0x2a2a36, hat: 0xff2fa8, hatDark: 0x2a2a36, pom: 0xe8ff3a, scarf: 0x2ff3ff, mitten: 0x2a2a36, boot: 0xf4f4f8, badge: 0xff2fa8 },
  scarf: false,
  hat(B, g, L) { B.hemi(0.46, L.hat, g, 0, 0.02, 0, 1, 0.9, 1.05); B.box(0.5, 0.06, 0.08, B.glow(0xe8ff3a), g, 0, 0.2, 0.4); },
  back() {},
  extras(B, m) { for (const b of m.boots || []) { B.box(0.12, 0.05, 0.5, 0x2a2a36, b, 0, -0.14, 0.02); for (const z of [-0.18, 0, 0.18]) B.sph(0.06, B.glow(0x2ff3ff), b, 0, -0.2, z, 1, 1, 1, 8); } return null; },
});

// ------------------------------------------------------------------ pickups (spinning suit capsules)
class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.7, centerY: 0.75 }); this.suitId = id; }
  onCollect(ctx) { try { ctx.player?.giveSuit?.(this.suitId); } catch (e) { console.error(e); } const at = toWorld(this, 0, 0.7, 0); sound(ctx, 'powerup', { pos: at, pitch: 1.05 }); burst(ctx, 'sparkle', at, { count: 18, color: this.suitId === 'volt_circuit' ? C.cyan : C.acid }); }
}
function capsule(kit, id) {
  const s = kit.group(); s.name = 'spin'; s.position.y = 0.75; const g = kit.group(); g.position.y = -0.55; s.add(g);
  const gl = kit.sphere(0.55, ghostM(kit, id === 'volt_circuit' ? 'cyan' : 'acid', 0.25)); gl.castShadow = false; g.add(gl);
  if (id === 'volt_circuit') { const b = kit.roundedBox(0.36, 0.5, 0.24, 0.1, C.dark); b.position.y = 0.3; g.add(b); for (const y of [0.42, 0.6]) { const l = kit.box(0.38, 0.03, 0.26, glowM(kit, 'cyan', 1.2)); l.position.y = y; g.add(l); } }
  else { const deck = kit.roundedBox(0.7, 0.06, 0.22, 0.03, glowM(kit, 'magenta', 0.7)); deck.position.y = 0.4; deck.rotation.z = 0.3; g.add(deck); for (const x of [-0.22, 0.22]) { const w = kit.sphere(0.06, glowM(kit, 'acid', 1)); w.position.set(x, 0.3 + x * 0.3, 0); g.add(w); } }
  const base = kit.cyl(0.5, 0.55, 0.12, C.dark, 18); base.position.y = -0.05; g.add(base); const rim = kit.cyl(0.56, 0.56, 0.04, glowM(kit, 'magenta', 0.9), 18); rim.position.y = 0.05; g.add(rim);
  return kit.group(s);
}
const pickup = (key, id, sd) => ({
  id: 'volt_suit_' + key, category: 'powerups', franchise: 'volt', label: sd.label, tags: ['volt', 'suit', 'power suit', 'costume', key, ...(sd.aspects || [])],
  description: `Power suit. ${sd.verb}. Action: ${sd.actionText}. Lost on a hit unless the level says otherwise`, size: [1.4, 1.5, 1.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => capsule(kit, id), colliders: () => [sensorCyl(0.7, 1.4)], create: (part, ctx) => new SuitPickup(part, ctx, id),
});
export const SUIT_DEFS = [CIRCUIT && pickup('circuit', 'volt_circuit', CIRCUIT), SKATER && pickup('skater', 'volt_skater', SKATER)].filter(Boolean);
