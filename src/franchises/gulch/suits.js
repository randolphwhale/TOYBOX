// gulch Wave 4 power suits (W3-10 suits engine, defineSuit) + their looks (registerSuitLook) + pickups.
//   Steamjack Rig  a brass boiler backpack with pressure gauges. Action in the air = one steam-burst jump (comes back on landing);
//                  on the ground = a short steam dash that knocks small outlaws over. Passive: steam vents and kettle rings cannot
//                  scald you. Opens Steam Valve gates in exploration levels.
//   Marshal's Duster long coat, star and wide hat. Action = throw a bola straight ahead (tangles outlaws, flips switches and
//                  levers it hits); passive: the tough coat survives the first hit.
// Pickups `gulch_suit_steamjack` / `gulch_suit_marshal`.
import * as THREE from 'three';
import { defineSuit } from '../../play/player/suits.js';
import { registerSuitLook } from '../../play/player/suitlook.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { C, at, ballC, stack, hat, badge, cylZ } from './models.js';

const _a = new THREE.Vector3();
const STEAMY = new Set(['steam', 'water', 'heat']);

export const STEAMJACK = defineSuit({
  id: 'gulch_steamjack', label: 'Steamjack Rig', color: 0xd9a53a, accent: 0xb5482a, P: 1, aspects: ['fire', 'water'], tags: ['gulch'],
  verb: 'A boiler backpack: one steam-burst jump in mid-air (back on every landing), a steam dash on the ground, and steam can never scald you',
  actionHint: 'In the air: steam-burst jump. On the ground: a short steam dash that bowls over small outlaws', limit: 'One burst per jump; the dash needs a moment to build pressure again',
  course: 'High ledges just out of reach, steam-vent corridors, kettle rings, Steam Valve gates',
  tune(t) { t.runSpeed *= 1.02; },
  step(p, dt) {
    const d = p.suit.data; if (p.grounded) d.burst = 0; d.cd = Math.max(0, (d.cd || 0) - dt);
    if (d.dash > 0) { d.dash -= dt; const f = p.forward; p.vel.x = f.x * 15; p.vel.z = f.z * 15; if ((d.db = (d.db || 0) - dt) <= 0) { d.db = 0.05; p._burst?.('steam', _a.copy(p.pos).setY(p.pos.y + 0.6), { count: 2 }); }
      let foes = []; try { foes = p.ctx.world?.entitiesInRadius?.(p.pos, 1.2, (e) => e && e.isActor && e.isEnemy && !e.isBoss && e.alive !== false && !e.dead) || []; } catch (e) {} for (const e of foes) { try { e.onHit({ kind: 'dive', from: p, dir: _a.set(p.forward.x, 0, p.forward.z).clone(), pos: p.pos.clone() }, p.ctx); } catch (er) {} } }
    return false;
  },
  action(p) {
    const d = p.suit.data;
    if (!p.grounded && !p.water) { if (d.burst) return false; d.burst = 1; p.vel.y = Math.max(p.vel.y, 13.5); p._audio?.('whistle', { pitch: 0.6 }); p._burst?.('steam', p.pos, { count: 14 }); p._move_?.('steamBurst'); return true; }
    if (d.cd > 0) return false; d.cd = 0.9; d.dash = 0.28; p._audio?.('whoosh', { pitch: 0.7 }); p._burst?.('steam', p.pos, { count: 10 }); p._move_?.('steamDash'); return true;
  },
  hurt(p, o) { if (o && (STEAMY.has(o.kind) || o.element === 'water' && o.steam)) return 'immune'; if (o?.source?.part?.type === 'gulch_cw_steam_kettle' || o?.source?.part?.type === 'gulch_steam_geyser') return 'immune'; return undefined; },
});

export const MARSHAL = defineSuit({
  id: 'gulch_marshal', label: "Marshal's Duster", color: 0x7a4a2a, accent: 0xffc61a, P: 1, aspects: ['earth'], tags: ['gulch'],
  verb: 'A long duster coat and a lawman star: throw a bola at outlaws, levers and switches. Tough coat: the first hit only knocks your hat, the suit stays on',
  actionHint: 'Throw a bola straight ahead: it tangles outlaws for a few seconds and throws levers or Block Signals it hits', limit: 'One bola at a time (short reload)',
  course: 'Outlaw hideouts, lever puzzles across gaps, train roofs',
  tune(t) { t.runSpeed *= 1.05; },
  step(p, dt) { const d = p.suit.data; d.cd = Math.max(0, (d.cd || 0) - dt); return false; },
  hurt(p) { const d = p.suit.data; if (!d.kept) { d.kept = 1; p._burst?.('star', p.pos, { count: 5 }); return 'kept'; } return undefined; },
  action(p) {
    const d = p.suit.data; if (d.cd > 0) return false; d.cd = .7;const f=p.forward;
    if(d.focus>=.9){d.recoil=.44;d.shotYaw=p.yaw;}d.focus=0;
    const hand=p.model?.sockets?.handR;
    const origin=hand?.getWorldPosition?.(new THREE.Vector3());
    const start=origin&&origin.distanceTo(p.pos)<2.3?origin:_a.set(p.pos.x+f.x*.45,p.pos.y+1.1,p.pos.z+f.z*.45).clone();
    try { p.ctx.combat?.fire?.('gulch_bola_shot', { from: start, dir: new THREE.Vector3(f.x, 0.05, f.z).normalize(), owner: p }); } catch (e) {}
    p._audio?.('whoosh', { pitch: 1.2 }); p._move_?.('marshalBola'); return true;
  },
});

// looks: boiler pack + goggles hat / wide hat, star and duster tails
registerSuitLook('gulch_steamjack', {
  colors: { shirt: 0xb5482a, shorts: 0x5a3a22, hat: 0x5a3a22, hatDark: 0x2a2228, pom: 0xd9a53a, scarf: 0xd9a53a, mitten: 0x7a4a2a, boot: 0x2a2228, badge: 0xd9a53a },
  hat(B, g, L) { B.hemi(0.4, L.hat, g, 0, 0, 0, 1, 0.8, 1); for (const sx of [-1, 1]) { const r = B.tor(0.09, 0.03, L.pom, g, sx * 0.14, 0.2, 0.33); r.rotation.y = 0; B.sph(0.07, 0x9ad0e0, g, sx * 0.14, 0.2, 0.34); } },
  back(B, g) { B.cyl(0.18, 0.18, 0.5, 0xd9a53a, g, 0, -0.25, -0.12); B.cyl(0.05, 0.05, 0.3, 0x2a2228, g, 0.1, 0.12, -0.12); B.cyl(0.05, 0.05, 0.22, 0x2a2228, g, -0.1, 0.08, -0.12); B.sph(0.07, 0xf5ead8, g, 0, -0.1, 0.06); },
  extras() { return null; },
});
registerSuitLook('gulch_marshal', {
  colors: { shirt: 0x7a4a2a, shorts: 0x3a2a1e, hat: 0x7a4a2a, hatDark: 0x3a2a1e, pom: 0xffc61a, scarf: 0xd8432e, mitten: 0x5a3a22, boot: 0x3a2a1e, badge: 0xffc61a },
  hat(B, g, L) { B.cyl(0.55, 0.55, 0.05, L.hat, g, 0, 0.12, 0); B.hemi(0.3, L.hat, g, 0, 0.12, 0, 1, 0.9, 1); B.tor(0.3, 0.03, L.hatDark, g, 0, 0.16, 0); },
  back(B, g, L) { for (const sx of [-1, 1]) { const t = B.box(0.18, 0.55, 0.05, L.shirt, g, sx * 0.12, -0.45, -0.12); t.rotation.z = sx * 0.12; } },
  extras() { return null; },
});

// ------------------------------------------------------------------ pickups (spinning suit capsules)
class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.7, centerY: 0.75 }); this.suitId = id; }
  onCollect(ctx) { const p = ctx.player; try { p?.giveSuit?.(this.suitId); } catch (e) { console.error(e); } const w = toWorld(this, 0, 0.7, 0); sound(ctx, 'powerup', { pos: w, pitch: 0.9 }); burst(ctx, 'sparkle', w, { count: 18, color: C.brass }); }
}
function capsule(kit, id) {
  const s = kit.group(); s.name = 'spin'; s.position.y = 0.75; const g = kit.group(); g.position.y = -0.55; s.add(g);
  const gl = kit.sphere(0.55, kit.mat(0xfff4dc, { transparent: true, opacity: 0.35 })); gl.castShadow = false; g.add(gl);
  if (id === 'gulch_steamjack') { g.add(at(kit.cyl(0.2, 0.2, 0.5, C.brass, 14), 0, 0.15)); g.add(at(stack(kit, 0.06, 0.25), 0.1, 0.65)); g.add(at(ballC(kit, 0.09, C.cream), 0, 0.42, 0.2)); }
  else { g.add(at(hat(kit, 0.7, C.leather), 0, 0.55)); g.add(at(kit.roundedBox(0.35, 0.4, 0.2, 0.08, C.leather), 0, 0.1)); const b = badge(kit, 0.12); b.position.set(0, 0.42, 0.11); g.add(b); }
  g.add(at(kit.cyl(0.5, 0.55, 0.12, C.brass, 18, { emissive: 0x553300 }), 0, -0.05));
  return kit.group(s);
}
const pickup = (key, sd) => ({
  id: 'gulch_suit_' + key, category: 'powerups', franchise: 'gulch', label: sd.label, tags: ['gulch', 'western', 'suit', 'power suit', 'costume', key, ...(sd.aspects || [])],
  description: `Power suit. ${sd.verb}. Action: ${sd.actionHint || sd.actionText || sd.verb}. Lost on a hit unless the level says otherwise`, size: [1.4, 1.5, 1.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => capsule(kit, sd.id), colliders: () => [sensorCyl(0.7, 1.4)], create: (part, ctx) => new SuitPickup(part, ctx, sd.id),
});
export const SUIT_DEFS = [STEAMJACK && pickup('steamjack', STEAMJACK), MARSHAL && pickup('marshal', MARSHAL)].filter(Boolean);
