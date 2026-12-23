// realm Wave 4B power suits (W3-10 suits engine, defineSuit) + their looks (registerSuitLook) + pickups (suitPickupDef with realm ids).
//   Knight Suit  Emberhold plate. Crouch = shield up: hits from the front clang off. Action = Shield Charge: a short armoured rush
//                that bowls foes over and batters Fort Walls, gates and hollow walls (blunt). Heavier jumps, shrugs off knockback.
//                (The built-in Anchor is the sea-floor slammer; the Knight is the wall-breaker that blocks.)
//   Mage Robe    Wizard Quillon's robe. Action in the air = Blink: a short teleport forward that passes iron grates and bars
//                (stops at solid walls). Action on the ground = Arcane Bolt (free, homing). Lighter, floatier jumps.
// Exploration abilities knight_suit / mage_robe (dungeon.js) grant these suits on pickup.
import * as THREE from 'three';
import { defineSuit } from '../../play/player/suits.js';
import { registerSuitLook } from '../../play/player/suitlook.js';
import { suitPickupDef } from '../../parts/kit_suits.js';
import { MASK } from '../../core/constants.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const fwd = (p, out = _a) => out.set(Math.sin(p.yaw || 0), 0, Math.cos(p.yaw || 0));
const ray = (p, o, dir, max) => { try { return p.ctx.world?.raycast?.(o, dir, max, MASK.SOLID, { skipOneWay: true }) || null; } catch (e) { return null; } };
const thin = (c) => !!c && (c.flags?.thinGap || c.flags?.grate || /grate|bars|portcullis|fence/.test(c.owner?.part?.type || ''));
const BREAKS = /realm_fort_wall|mv_realm_hollow_wall|realm_crystal_switch|mv_secret_wall|crate|barrel/;

export const KNIGHT = defineSuit({
  id: 'realm_knight', label: 'Knight Suit', color: 0xc9ced8, accent: 0x6b3fa0, P: 1, aspects: ['metal'], tags: ['realm'],
  verb: 'Crouch to raise your shield: hits from the front clang off. Heavy plate shrugs off knockback',
  actionHint: 'Shield Charge: a short armoured rush that bowls foes over and batters walls, gates and hollow walls', limit: 'Lower, heavier jumps',
  course: 'Siege breaches, gauntlets of archers and arrow walls, rooms of shielded foes',
  tune(t) { for (const k of ['jumpVel', 'jump2Vel', 'jump3Vel']) t[k] *= 0.92; t.knockH *= 0.35; t.knockV *= 0.6; t.runSpeed *= 0.94; },
  hurt(p, o) {
    const low = p.state === 'crouch' || p.state === 'crouchslide' || p.suit?.data.charge > 0; const f = o?.from?.pos||o?.from; if (!low || !f) return undefined;
    const dx = (f.x ?? 0) - p.pos.x, dz = (f.z ?? 0) - p.pos.z, d = Math.hypot(dx, dz) || 1; fwd(p);
    if ((_a.x * dx + _a.z * dz) / d > 0.2) { p.suit.data.counter=1.4;p._audio?.('shield_block'); p._burst?.('sparkle', _b.set(p.pos.x + _a.x * 0.6, p.pos.y + 0.9, p.pos.z + _a.z * 0.6), { count: 8, color: 0xffffff }); return 'immune'; }
    return undefined;
  },
  step(p, dt) {
    const d = p.suit.data; if (!(d.charge > 0)) return false;
    d.charge -= dt; fwd(p); p.vel.x = _a.x * 13; p.vel.z = _a.z * 13;
    _b.set(p.pos.x + _a.x * 0.9, p.pos.y + 0.8, p.pos.z + _a.z * 0.9); d.hit ||= new Set();
    p.suitHitAround?.(1.3, 'blunt', { at: _b, damage: 2, skip: d.hit, dy: 1.6 });
    let list = []; try { list = p.ctx.world?.entitiesInRadius?.(_b, 1.8, (e) => e && !d.hit.has(e) && typeof e.onHit === 'function' && BREAKS.test(e.part?.type || '')) || []; } catch (e) {}
    for (const e of list) { d.hit.add(e); try { e.onHit({ kind: 'blunt', damage: 2, from: p, dir: _a.clone(), pos: _b.clone() }, p.ctx); } catch (er) {} }
    if (d.charge <= 0) { d.hit = null; p.vel.x *= 0.3; p.vel.z *= 0.3; }
    return false;
  },
  action(p) {
    const d = p.suit.data, now = p.ctx?.time ?? 0; if (!p.grounded || (d.cd || 0) > now) return false;
    d.charge = 0.42; d.cd = now + 0.9; d.hit = new Set(); p._audio?.('charge_release', { pitch: 0.8 }); p._dust?.(8, 2); p._move_?.('shieldCharge'); return true;
  },
});

export const MAGE = defineSuit({
  id: 'realm_mage', label: 'Mage Robe', color: 0x6b3fa0, accent: 0xf2c14e, P: 1, aspects: ['arcane'], tags: ['realm'],
  verb: 'Lighter, floatier jumps. Blink through iron grates and bars in the air',
  actionHint: 'In the air: Blink 4 m forward (once per jump; passes grates, stops at walls). On the ground: an Arcane Bolt', limit: 'Knocked back further',
  course: 'Barred cells and grate mazes, long gaps, rooms of distant foes',
  tune(t) { t.jumpVel *= 1.04; t.gravityDown *= 0.88; t.knockH *= 1.25; },
  land(p) { p.suit.data.blinked = false; return false; },
  action(p) {
    const d = p.suit.data, now = p.ctx?.time ?? 0;
    if (!p.grounded) {
      if (d.blinked) return false; d.blinked = true; fwd(p);
      const o = _b.set(p.pos.x, p.pos.y + 0.9, p.pos.z); let dist = 4;
      for (let k = 0; k < 3; k++) { const h = ray(p, o, _a, dist); if (!h) break; if (thin(h.collider)) { o.addScaledVector(_a, (h.distance ?? 0) + 0.3); dist -= (h.distance ?? 0) + 0.3; continue; } dist = Math.max(0, (h.distance ?? 0) - 0.45); break; }
      const tx = o.x + _a.x * Math.max(0, dist), tz = o.z + _a.z * Math.max(0, dist);
      p._burst?.('magic', _b.set(p.pos.x, p.pos.y + 0.9, p.pos.z), { count: 14, color: 0xb48cff });
      p.pos.x = tx; p.pos.z = tz; p.vel.y = Math.max(p.vel.y, 2); p._apiMoved = true;
      p._burst?.('magic', _b.set(tx, p.pos.y + 0.9, tz), { count: 14, color: 0xb48cff }); p._audio?.('warp', { pitch: 1.3 }); p._move_?.('blink'); return true;
    }
    if ((d.cd || 0) > now) return false; d.cd = now + 0.6; fwd(p);
    try { p.ctx.combat?.fire?.('realm_arcane_missile', { from: new THREE.Vector3(p.pos.x + _a.x * 0.6, p.pos.y + 1.1, p.pos.z + _a.z * 0.6), dir: _a.clone(), owner: p }); } catch (e) {}
    p._audio?.('cast', { pitch: 1.2 }); p._move_?.('arcaneBolt'); return true;
  },
});

registerSuitLook('realm_knight', {
  colors: { shirt: 0xc9ced8, shorts: 0x6d7382, hat: 0xc9ced8, hatDark: 0x6d7382, pom: 0x6b3fa0, scarf: 0x6b3fa0, mitten: 0x6d7382, boot: 0x6d7382, badge: 0xf2c14e },
  scarf: false,
  hat(B, g, L) { B.sph(0.46, L.hat, g, 0, 0, 0, 1, 1.02, 1.05, 18); B.box(0.5, 0.06, 0.12, 0x1b1530, g, 0, 0.02, 0.42); const c = B.cone(0.08, 0.42, L.pom, g, 0, 0.5, -0.05, 6); c.rotation.x = -0.3; },
  back(B, g) { B.box(0.5, 0.62, 0.06, 0x6b3fa0, g, 0, -0.15, -0.1); B.box(0.08, 0.5, 0.07, 0xf2c14e, g, 0, -0.1, -0.13); },
  extras(B, m) { for (const b of m.boots || []) B.box(0.34, 0.18, 0.42, 0x6d7382, b, 0, -0.05, 0.02); return null; },
});
registerSuitLook('realm_mage', {
  colors: { shirt: 0x6b3fa0, shorts: 0x4a2a70, hat: 0x6b3fa0, hatDark: 0x4a2a70, pom: 0xf2c14e, scarf: 0xf2c14e, mitten: 0x9d6fd6, boot: 0x4a2a70, badge: 0xf2c14e },
  hat(B, g, L) { B.hemi(0.4, L.hat, g, 0, 0, -0.02, 1, 1, 1.04); const c = B.cone(0.42, 0.9, L.hat, g, 0, 0.35, -0.05, 12); c.rotation.x = -0.18; B.tor(0.42, 0.06, L.pom, g, 0, 0.0, 0).rotation.x = Math.PI / 2; B.sph(0.07, L.pom, g, 0, 0.85, -0.2); },
  back(B, g) { B.box(0.56, 0.8, 0.05, 0x4a2a70, g, 0, -0.3, -0.1); },
  extras() { return null; },
});

const P = (id, key) => suitPickupDef(id, { id: 'realm_suit_' + key, franchise: 'realm', tags: ['realm', 'suit', 'power suit', 'costume', key] });
export const SUIT_DEFS = [KNIGHT && P('realm_knight', 'knight'), MAGE && P('realm_mage', 'mage')].filter(Boolean);
