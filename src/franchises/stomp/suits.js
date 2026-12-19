// stomp Wave 4 power suits (W3-10 suits engine, src/play/player/suits.js defineSuit) + their pickup parts.
//   Pocket Suit     Action = shrink to pocket size or grow back (any time, on the ground or in the air). Tiny, you fit drain pipes,
//                   dollhouse doors and storm vents, and Corps spotlights lose you. Passive: tiny falls never hurt.
//   Kaiju-ling Suit Action on the ground = tail spin (bowls over foes, cracks toy buildings); in the air = KAIJU DROP: slam down and
//                   crack the street in a ring. Passive: you are a little bigger (1.25x) and Brittle Facades crumble as you barge in.
// Pickups `stomp_suit_pocket` / `stomp_suit_kaijuling`.
import * as THREE from 'three';
import { defineSuit, suitPid } from '../../play/player/suits.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { C, S, ball, coneC, cylC } from './models.js';
import { heroSize, setHeroSize } from './scale.js';

const _a = new THREE.Vector3();
const foesNear = (p, r) => { try { return p.ctx.world?.entitiesInRadius?.(p.pos, r, (e) => e && ((e.isActor && e.isEnemy && !e.dead && e.alive !== false) || (e.isToyBuilding && !e.broken) || (e.isBrittleFacade && !e.down))) || []; } catch (e) { return []; } };
const strike = (p, list, kind, dmg) => { for (const e of list) { try { if (e.isBrittleFacade) { e.crumble?.(p); continue; } _a.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z); if (_a.lengthSq() > 1e-6) _a.normalize(); e.onHit?.({ kind, from: p, damage: dmg, dir: _a.clone(), pos: p.pos.clone(), knock: 4 }, p.ctx); } catch (er) {} } };

export const POCKET = defineSuit({
  id: 'stomp_pocket', label: 'Pocket', color: 0xff7ab8, accent: 0xffd23f, P: 1, aspects: ['gravity'], tags: ['stomp'],
  verb: 'Shrink to pocket size or grow back at will. Tiny, you fit drain pipes, dollhouse doors and storm vents, and Corps spotlights lose you',
  actionHint: 'Shrink / grow back (any time)', limit: 'Tiny legs: shorter jumps, and the wind blows you about',
  course: 'Kerb cliffs, drain grates, dollhouses, pencil bridges',
  tune(t) {},
  step(p, dt) {
    // tiny falls never hurt; the suit's tiny form lasts until you toggle back (no timer)
    if (heroSize(p) === 'tiny' && p.vel.y < -14) p.vel.y = -14;
    return false;
  },
  action(p) {
    const tiny = heroSize(p) === 'tiny'; setHeroSize(p.ctx, tiny ? 'toy' : 'tiny', 0); p._stompPocket = !tiny;
    p._audio?.(tiny ? 'powerup' : 'pop', { pitch: tiny ? 0.9 : 1.6 }); p._burst?.('sparkle', p.pos, { count: 12, color: 0xff7ab8 }); p._move_?.(tiny ? 'pocketGrow' : 'pocketShrink'); return true;
  },
});

export const KAIJULING = defineSuit({
  id: 'stomp_kaijuling', label: 'Kaiju-ling', color: 0x5fd35a, accent: 0x8a52e0, P: 1, aspects: ['earth'], tags: ['stomp'],
  verb: 'A little kaiju: 1.25x bigger, Brittle Facades crumble as you barge in, and toy buildings feel every step',
  actionHint: 'On the ground: tail spin (bowls over foes, cracks toy buildings). In the air: KAIJU DROP, a slam that cracks the street in a ring', limit: 'Too big for drain pipes and dollhouse doors',
  course: 'Toy-town blocks, Corps patrols, Brittle Facade shortcuts',
  tune(t) { t.scale = (t.scale || 1) * 1.25; t.jumpVel *= 1.05; },
  step(p, dt) {
    const d = p.suit.data;
    if (d.drop && p.grounded) {
      d.drop = false; strike(p, foesNear(p, 3.6), 'pound', 2);
      p._audio?.('pound', { pitch: 0.6 }); p._burst?.('ring', p.pos.clone(), { size: 4, color: 0x8a52e0 }); p._burst?.('dust', p.pos.clone(), { count: 16 }); try { p.ctx.camera?.shake?.(0.3, 220); } catch (e) {}
    }
    if ((d.spin = (d.spin || 0) - dt) > 0) { p.yaw += dt * 22; if ((d.hitT = (d.hitT || 0) - dt) <= 0) { d.hitT = 0.12; strike(p, foesNear(p, 2.4), 'spin', 1); } }
    // barge: a running kaiju-ling cracks Brittle Facades it touches
    if (p.grounded && Math.hypot(p.vel.x, p.vel.z) > 3) for (const e of foesNear(p, 2.2)) if (e.isBrittleFacade) e.crumble?.(p);
    return false;
  },
  action(p) {
    const d = p.suit.data;
    if (!p.grounded) { if (d.drop) return false; d.drop = true; p.vel.x *= 0.2; p.vel.z *= 0.2; p.vel.y = -26; p._audio?.('whoosh', { pitch: 0.6 }); p._move_?.('kaijuDrop'); return true; }
    if (d.spin > 0) return false; d.spin = 0.45; d.hitT = 0; p._audio?.('spin', { pitch: 0.8 }); p._burst?.('poof', p.pos, { count: 8, color: 0x5fd35a }); p._move_?.('tailSpin'); return true;
  },
  hurt(p, o) { if (o && (o.kind === 'stomp' || o.shockwave)) return 'immune'; return undefined; },
});

// ------------------------------------------------------------------ pickups (spinning suit capsules on a toy-town plinth)
class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.7, centerY: 0.75 }); this.suitId = id; }
  onCollect(ctx) {
    const p = ctx.player; try { p?.giveSuit?.(this.suitId); } catch (e) { console.error(e); }
    const at = toWorld(this, 0, 0.7, 0); sound(ctx, 'powerup', { pos: at, pitch: 0.95 }); burst(ctx, 'sparkle', at, { count: 18, color: this.suitId === 'stomp_pocket' ? C.pink : C.green });
  }
}
function capsule(kit, id) {
  const F = S(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.75; const g = kit.group(); g.position.y = -0.55; s.add(g);
  const glass = ball(kit, 0.55, kit.mat(0xffe8f4, { transparent: true, opacity: 0.35 })); glass.position.y = 0.55; glass.castShadow = false; g.add(glass);
  if (id === 'stomp_pocket') { const b = kit.blob(0.12, C.pink, undefined, 1, 1.3, 1); b.position.y = 0.4; g.add(b); const h = ball(kit, 0.09, C.peach); h.position.y = 0.6; g.add(h);
    const ray = cylC(kit, 0.04, 0.04, 0.3, C.purple, 8); ray.rotation.z = Math.PI / 2; ray.position.set(0.25, 0.45, 0); g.add(ray); const e = F.eyes('round'); e.scale.setScalar(0.25); e.position.set(0, 0.62, 0.08); g.add(e); }
  else { const b = kit.blob(0.26, C.green, undefined, 1, 1.2, 1); b.position.y = 0.3; g.add(b); const bl = kit.blob(0.17, C.belly, undefined, 1, 1.2, 0.5); bl.position.set(0, 0.3, 0.14); g.add(bl);
    for (let i = 0; i < 3; i++) { const sp = coneC(kit, 0.06, 0.16, C.purple, 5); sp.position.set(0, 0.6 - i * 0.12, -0.2 - i * 0.04); sp.rotation.x = -0.6; g.add(sp); }
    const e = F.eyes('round'); e.scale.setScalar(0.5); e.position.set(0, 0.5, 0.22); g.add(e); }
  const base = kit.cyl(0.5, 0.55, 0.12, C.hazard, 18, { emissive: 0x553300 }); base.position.y = -0.05; g.add(base);
  return kit.group(s);
}
const pickup = (id, short, sd) => ({
  id: 'stomp_suit_' + short, category: 'powerups', label: sd.label + ' Suit', franchise: 'stomp', tags: ['stomp', 'suit', 'power suit', 'costume', short, 'scale', ...(sd.aspects || [])],
  description: `Power suit. ${sd.verb}. Action: ${sd.actionHint || sd.actionText || sd.verb}. Lost on a hit unless the level says otherwise`, size: [1.4, 1.5, 1.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => capsule(kit, id), colliders: () => [sensorCyl(0.7, 1.4)], create: (part, ctx) => new SuitPickup(part, ctx, id),
});
export const SUIT_DEFS = [POCKET && pickup('stomp_pocket', 'pocket', POCKET), KAIJULING && pickup('stomp_kaijuling', 'kaijuling', KAIJULING)].filter(Boolean);
export const SUIT_POWERUP_IDS = [suitPid('stomp_pocket'), suitPid('stomp_kaijuling')];
