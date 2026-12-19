// frost Wave 4 power suits (W3-10 suits engine, src/play/player/suits.js defineSuit) + their pickup parts.
//   Penguin Suit   Action = belly-flop into a toboggan slide that never runs out on snow and ice, speeds up downhill and steers
//                  hard; a fast slide bowls over small foes. Swims fast with breach jumps. Passive: the cold never gets to you.
//   Snowsmith Suit Action on the ground = pack a snow step in front of you (up to 3 at once, they melt in 10 s); in the air = throw a
//                  freezing snowball. Passive: on snow you run on packed powder (faster), leaving a grippy trail.
// Pickups `frost_suit_penguin` / `frost_suit_snowsmith` (the shared kit_suits pickups only list suits defined before it loaded).
import * as THREE from 'three';
import { defineSuit, suitPid, hasTag } from '../../play/player/suits.js';
import { sensorCyl, box } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { T, C, ball, glowM, beanie, scarf } from './models.js';

const _a = new THREE.Vector3();
const angleTo = (a, b, step) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d) <= step ? b : a + Math.sign(d) * step; };
const snowy = (p) => { const c = p.groundCollider; if (!c) return false; return hasTag(c, 'soft') || hasTag(c, 'ice') || /snow|powder|frost|glacier/.test(c.owner?.part?.type || '') || /snow|frost/.test(c.owner?.part?.props?.style || ''); };
const keepWarm = (p) => { const w = p.ctx?.weather; if (w && typeof w.warmth === 'number') w.warmth = 1; };

export const PENGUIN = defineSuit({
  id: 'penguin', label: 'Penguin', color: 0x24405a, accent: 0xf2c14e, P: 1, aspects: ['ice'], tags: ['frost'],
  verb: 'Belly-slide anywhere: slides never slow down on snow or ice, speed up downhill and steer hard. Swim fast and breach out of the water',
  actionHint: 'Belly flop: dive into a toboggan slide (bowls over small foes); in water, a breach leap', limit: 'Slow to climb out of a slide uphill',
  course: 'Long downhill chutes, frozen lakes, under-ice swims',
  tune(t) { t.slideFriction *= 0.12; t.swimSpeed *= 1.7; t.swimAccel *= 1.4; t.breachVy *= 1.3; },
  step(p, dt, input, w) {
    keepWarm(p);
    if (p.state === 'slide') {
      const sp = Math.hypot(p.vel.x, p.vel.z);
      if (snowy(p) && sp < 9 && sp > 0.5) { const k = Math.min(9, sp + 6 * dt) / sp; p.vel.x *= k; p.vel.z *= k; } // snow and ice keep you going
      if (w.mag > 0.2 && sp > 0.5) { const cur = Math.atan2(p.vel.x, p.vel.z), na = angleTo(cur, Math.atan2(w.x, w.z), 3.2 * dt * w.mag); p.vel.x = Math.sin(na) * sp; p.vel.z = Math.cos(na) * sp; p.yaw = na; }
      if (sp > 6) { let foes = []; try { foes = p.ctx.world?.entitiesInRadius?.(p.pos, 1.1, (e) => e && e.isActor && e.isEnemy && !e.isBoss && e.alive !== false && !e.dead) || []; } catch (e) {} for (const e of foes) { try { e.onHit({ kind: 'dive', from: p, dir: _a.set(p.vel.x, 0, p.vel.z).normalize().clone(), pos: p.pos.clone() }, p.ctx); } catch (er) {} } }
      if ((p.suit.data.sp = (p.suit.data.sp || 0) - dt) <= 0 && sp > 3) { p.suit.data.sp = 0.06; p._burst?.('ice', _a.copy(p.pos).setY(p.pos.y + 0.1), { count: 1, size: 0.3 }); }
    }
    return false;
  },
  action(p) {
    if (p.state === 'swim' || p.water?.mode === 'pool') { p.vel.y = Math.max(p.vel.y, 13); p._audio?.('splash', { pitch: 1.2 }); p._move_?.('penguinBreach'); return true; }
    if (!p.grounded) return false;
    const f = p.forward, sp = Math.max(Math.hypot(p.vel.x, p.vel.z), 10.5); p.vel.x = f.x * sp; p.vel.z = f.z * sp; p.setState('slide');
    p._audio?.('whoosh', { pitch: 0.9 }); p._burst?.('poof', p.pos, { count: 8, color: 0xffffff }); p.model?.squash?.(0.7); p._move_?.('bellySlide'); return true;
  },
  hurt(p, o) { if (o && (o.kind === 'ice' || o.element === 'ice' || o.cold)) return 'immune'; return undefined; },
});

export const SNOWSMITH = defineSuit({
  id: 'snowsmith', label: 'Snowsmith', color: 0xf4f9ff, accent: 0xd23c3c, P: 1, aspects: ['ice'], tags: ['frost'],
  verb: 'On snow you run on packed powder (faster), leaving a grippy trail. Build your own steps out of snow',
  actionHint: 'On the ground: pack a snow step in front of you (3 at most, they melt after 10 s). In the air: throw a freezing snowball', limit: 'Steps melt fast next to fire',
  course: 'Missing stairs, high ledges without a route, frozen foes as platforms',
  tune(t) { t.runSpeed *= 1.04; },
  step(p, dt) {
    if (p.grounded && snowy(p) && Math.hypot(p.vel.x, p.vel.z) > 3) {
      const sp = Math.hypot(p.vel.x, p.vel.z); if (sp < 9.5) { const k = Math.min(9.5, sp + 2 * dt) / sp; p.vel.x *= k; p.vel.z *= k; }
      if ((p.suit.data.tr = (p.suit.data.tr || 0) - dt) <= 0) { p.suit.data.tr = 0.08; p._burst?.('poof', _a.copy(p.pos).setY(p.pos.y + 0.05), { count: 1, color: 0xffffff, size: 0.3 }); }
    }
    return false;
  },
  action(p) {
    const f = p.forward;
    if (!p.grounded) {
      try { p.ctx.combat?.fire?.('frost_snowball_p', { from: _a.set(p.pos.x + f.x * 0.6, p.pos.y + 1.2, p.pos.z + f.z * 0.6).clone(), dir: new THREE.Vector3(f.x, 0.15, f.z).normalize(), owner: p, hit: { kind: 'ice', element: 'ice', damage: 1, freeze: 4 } }); } catch (e) {}
      p._audio?.('swing', { pitch: 1.4 }); p._move_?.('snowsmithThrow'); return true;
    }
    const steps = p.suitPropsOf?.('snowsmith_step') || []; if (steps.length >= 3) steps[0].remove?.();
    const kit = p.ctx.kit; const g = new THREE.Group(); if (kit) { const b = kit.roundedBox(1.3, 0.8, 1.3, 0.2, C.snow); g.add(b); const cap = kit.blob(0.5, C.snowShade, undefined, 1.1, 0.2, 1.1); cap.position.y = 0.78; g.add(cap); }
    p.suitProp({ type: 'snowsmith_step', tags: ['soft'], pos: _a.set(p.pos.x + f.x * 1.4, p.pos.y, p.pos.z + f.z * 1.4), life: 10, mesh: g, colliders: [box(1.3, 0.8, 1.3, [0, 0, 0], { soft: true })] });
    p._audio?.('pound', { pitch: 1.3, volume: 0.6 }); p._burst?.('poof', _a, { count: 10, color: 0xffffff }); p._move_?.('snowStep'); return true;
  },
});

// ------------------------------------------------------------------ pickups (spinning suit capsules)
class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.7, centerY: 0.75 }); this.suitId = id; }
  onCollect(ctx) {
    const p = ctx.player; try { p?.giveSuit?.(this.suitId); } catch (e) { console.error(e); }
    const at = toWorld(this, 0, 0.7, 0); sound(ctx, 'powerup', { pos: at, pitch: 0.95 }); burst(ctx, 'sparkle', at, { count: 18, color: this.suitId === 'penguin' ? C.night : C.snow });
  }
}
function capsule(kit, id) {
  const F = T(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.75; const g = kit.group(); g.position.y = -0.55; s.add(g);
  const glass = ball(kit, 0.55, kit.mat(0xdff4ff, { transparent: true, opacity: 0.35 })); glass.position.y = 0.55; glass.castShadow = false; g.add(glass);
  if (id === 'penguin') { const b = kit.blob(0.28, C.night, undefined, 1, 1.3, 1); b.position.y = 0.2; g.add(b); const w = kit.blob(0.2, C.snow, undefined, 1, 1.2, 0.6); w.position.set(0, 0.25, 0.12); g.add(w); const bk = kit.cone(0.06, 0.16, C.gold, 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.62, 0.26); g.add(bk); const e = F.eyes('round'); e.scale.setScalar(0.5); e.position.set(0, 0.7, 0.22); g.add(e); }
  else { const b = kit.blob(0.26, C.snow, undefined, 1, 1.3, 1); b.position.y = 0.18; g.add(b); const h = beanie(kit, 0.5, C.wool, C.cream); h.position.y = 0.78; g.add(h); const sc = scarf(kit, 0.2, C.wool); sc.position.y = 0.55; g.add(sc); const ham = kit.box(0.08, 0.3, 0.08, C.wood); ham.position.set(0.3, 0.3, 0.1); g.add(ham); const hd = kit.box(0.2, 0.12, 0.12, C.ice); hd.position.set(0.3, 0.6, 0.1); g.add(hd); }
  const base = kit.cyl(0.5, 0.55, 0.12, C.gold, 18, { emissive: 0x553300 }); base.position.y = -0.05; g.add(base);
  return kit.group(s);
}
const pickup = (id, sd) => ({
  id: 'frost_suit_' + id, category: 'powerups', label: sd.label + ' Suit', tags: ['frost', 'suit', 'power suit', 'costume', id, ...(sd.aspects || [])],
  description: `Power suit. ${sd.verb}. Action: ${sd.actionHint || sd.actionText || sd.verb}. Lost on a hit unless the level says otherwise`, size: [1.4, 1.5, 1.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => capsule(kit, id), colliders: () => [sensorCyl(0.7, 1.4)], create: (part, ctx) => new SuitPickup(part, ctx, id),
});
export const SUIT_DEFS = [PENGUIN && pickup('penguin', PENGUIN), SNOWSMITH && pickup('snowsmith', SNOWSMITH)].filter(Boolean);
export const SUIT_POWERUP_IDS = [suitPid('penguin'), suitPid('snowsmith')];
