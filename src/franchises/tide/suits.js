// tide Wave 4B power suits (W3-10 suits engine, src/play/player/suits.js defineSuit) + their looks (registerSuitLook) + pickups.
//   Pearl Diver   brass-helmeted diving suit. Air never runs out; Depth Hatches crank open and Breath Gates let you through; the
//                 helmet lamp lights the water around you. Action under water = a bubble-jet dash (long, steerable); on land you are
//                 a little slower. (The built-in Anchor suit walks the bottom; the Diver swims.)
//   Gullwing      gull-feather cape. Up to three wing flaps in the air (each a small jump), a long soaring glide; Action in the air
//                 = a dive-bomb straight down that pounds whatever you land on and snatches coins on the way.
// Pickups `tide_suit_diver` / `tide_suit_gull` (the shared kit_suits pickups only list suits defined before it loaded).
import * as THREE from 'three';
import { defineSuit, suitPid } from '../../play/player/suits.js';
import { registerSuitLook } from '../../play/player/suitlook.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { T, C, ball } from './models.js';

const _a = new THREE.Vector3();

export const DIVER = defineSuit({
  id: 'pearl_diver', label: 'Pearl Diver', color: 0xc9a43a, accent: 0x1fa6a8, P: 1, aspects: ['water'], tags: ['tide'],
  verb: 'Your air never runs out under water: Depth Hatches crank open by hand and Breath Gates let you through. The helmet lamp lights the deep. Slightly slower on land',
  actionHint: 'Under water: a long bubble-jet dash where you steer', limit: 'Slower running on dry land',
  course: 'Long dives, flooded wrecks, dark trenches, pressure-door puzzles',
  tune(t) { t.swimSpeed *= 1.35; t.swimAccel *= 1.3; t.runSpeed *= 0.9; },
  step(p, dt) {
    if (p.airMax && p.airLeft < p.airMax) { p.airLeft = p.airMax; }
    if (p.state === 'swim' && (p.suit.data.b = (p.suit.data.b || 0) - dt) <= 0) { p.suit.data.b = 0.4; p._burst?.('bubble', _a.copy(p.pos).setY(p.pos.y + 1.6), { count: 1, color: 0xdffbff }); }
    if (p.suit.data.jet > 0) { p.suit.data.jet -= dt; const f = p.forward; const k = 13; p.vel.x = f.x * k; p.vel.z = f.z * k; if (p.water) p.vel.y = Math.max(-4, Math.min(4, p.vel.y)); if ((p.suit.data.jb = (p.suit.data.jb || 0) - dt) <= 0) { p.suit.data.jb = 0.05; p._burst?.('bubble', _a.copy(p.pos).setY(p.pos.y + 0.8), { count: 2 }); } }
    return false;
  },
  action(p) {
    if (!(p.state === 'swim' || p.water)) return false;
    if ((p.suit.data.cd || 0) > (p.ctx?.time ?? 0)) return false;
    p.suit.data.jet = 0.7; p.suit.data.cd = (p.ctx?.time ?? 0) + 1.1; p._audio?.('whoosh', { pitch: 0.7 }); p._burst?.('bubble', p.pos, { count: 14 }); p._move_?.('diverJet'); return true;
  },
});

export const GULL = defineSuit({
  id: 'gullwing', label: 'Gullwing', color: 0xf4f7fa, accent: 0xffb02e, P: 1, aspects: ['wind'], tags: ['tide'],
  verb: 'Flap up to three times in the air (press Jump again), then hold Jump to soar in a long, slow glide over the bay',
  actionHint: 'In the air: dive-bomb straight down, pounding what you land on and grabbing coins on the way', limit: 'Flaps come back only when you land',
  course: 'Wide gaps between masts and islands, high crow\'s nests, coin trails in the sky',
  tune(t) { t.airJumps = Math.max(t.airJumps, 3); t.airJumpVel = Math.min(t.airJumpVel, 10.5); t.glide = true; t.glideFall = Math.min(t.glideFall, 1.8); t.glideSpeed = Math.max(t.glideSpeed, 10); },
  step(p, dt) {
    if (p.suit.data.bomb) {
      if (p.grounded || p.water) { p.suit.data.bomb = false; p._audio?.('pound', { pitch: 1.2 }); p._burst?.('poof', p.pos, { count: 12, color: 0xffffff });
        let foes = []; try { foes = p.ctx.world?.entitiesInRadius?.(p.pos, 1.8, (e) => e && e.isActor && e.isEnemy && e.alive !== false && !e.dead) || []; } catch (e) {}
        for (const e of foes) { try { e.onHit({ kind: 'pound', from: p, dir: new THREE.Vector3(0, -1, 0), pos: p.pos.clone() }, p.ctx); } catch (er) {} } }
      else { p.vel.y = Math.min(p.vel.y, -24); p.vel.x *= 0.9; p.vel.z *= 0.9; }
    }
    return false;
  },
  action(p) {
    if (p.grounded || p.water || p.suit.data.bomb) return false;
    p.suit.data.bomb = true; p.vel.y = -24; p._audio?.('whoosh', { pitch: 1.5 }); p._move_?.('gullDive'); return true;
  },
});

// looks (W4 registerSuitLook): helmet + air tank / feather hood + wings
registerSuitLook('pearl_diver', {
  colors: { shirt: 0xc9a43a, shorts: 0x2a4a5a, hat: 0xc9a43a, hatDark: 0x8a6a20, pom: 0x9ff5ff, scarf: 0x1fa6a8, mitten: 0x3b4450, boot: 0x3b4450, badge: 0x9ff5ff },
  scarf: false,
  hat(B, g, L) { B.sph(0.48, L.hat, g, 0, 0, 0, 1, 1, 1, 20); const w = B.mesh(new THREE.CircleGeometry(0.23, 20), B.glow(0x9ff5ff), g, 0, 0.02, 0.47); w.material.transparent = true; w.material.opacity = 0.75; B.tor(0.25, 0.04, L.hatDark, g, 0, 0.02, 0.45).rotation.x = 0; for (const sx of [-1, 1]) B.sph(0.1, L.hatDark, g, sx * 0.44, 0, 0); B.sph(0.08, B.glow(0xfff2a8), g, 0, 0.45, 0.2); },
  back(B, g) { B.cyl(0.13, 0.13, 0.5, 0xc9a43a, g, -0.12, -0.2, -0.08); B.cyl(0.13, 0.13, 0.5, 0xc9a43a, g, 0.12, -0.2, -0.08); B.box(0.36, 0.06, 0.06, 0x3b4450, g, 0, 0.0, -0.08); },
  extras(B, m) { for (const b of m.boots) B.box(0.34, 0.16, 0.42, 0x3b4450, b, 0, -0.06, 0.02); return null; },
});
registerSuitLook('gullwing', {
  colors: { shirt: 0xf4f7fa, shorts: 0x8a96a8, hat: 0xf4f7fa, hatDark: 0x8a96a8, pom: 0xffb02e, scarf: 0xffb02e, mitten: 0xf4f7fa, boot: 0xffb02e, badge: 0xffb02e },
  hat(B, g, L) { B.hemi(0.41, L.hat, g, 0, 0, 0, 1, 0.95, 1.05); const bk = B.cone(0.12, 0.32, L.pom, g, 0, 0.12, 0.45, 8); bk.rotation.x = Math.PI / 2; for (const sx of [-1, 1]) B.sph(0.06, 0x15152a, g, sx * 0.18, 0.25, 0.32); },
  back(B, g) { for (const sx of [-1, 1]) { const w = B.group(g, sx * 0.12, -0.05, -0.08); w.name="seawing"+sx; for (let i = 0; i < 4; i++) { const f = B.box(0.5 - i * 0.08, 0.05, 0.14, i === 3 ? 0x5a6678 : 0xf4f7fa, w, sx * (0.25 + i * 0.05), -0.08 * i, 0); f.rotation.z = sx * (0.35 + i * 0.12); } } },
  extras() { return null; },
});

// ------------------------------------------------------------------ pickups (spinning suit capsules)
class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.7, centerY: 0.75 }); this.suitId = id; }
  onCollect(ctx) {
    const p = ctx.player; try { p?.giveSuit?.(this.suitId); } catch (e) { console.error(e); }
    const at = toWorld(this, 0, 0.7, 0); sound(ctx, 'powerup', { pos: at, pitch: 0.95 }); burst(ctx, 'sparkle', at, { count: 18, color: this.suitId === 'pearl_diver' ? C.gold : 0xffffff });
  }
}
function capsule(kit, id) {
  const F = T(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.75; const g = kit.group(); g.position.y = -0.55; s.add(g);
  const gl = ball(kit, 0.55, kit.mat(0xdff4ff, { transparent: true, opacity: 0.35 })); gl.position.y = 0.55; gl.castShadow = false; g.add(gl);
  if (id === 'pearl_diver') { const h = ball(kit, 0.3, F.m('brass')); h.position.y = 0.25; g.add(h); const w = kit.cyl(0.16, 0.16, 0.05, kit.mat(0x9ff5ff, { emissive: 0x9ff5ff, emissiveIntensity: 0.6 }), 16); w.rotation.x = Math.PI / 2; w.position.set(0, 0.55, 0.28); g.add(w); }
  else { const b = kit.blob(0.24, 0xf4f7fa, undefined, 1, 1.1, 1.2); b.position.y = 0.25; g.add(b); for (const sx of [-1, 1]) { const wg = kit.blob(0.2, 0xd8dee8, undefined, 1.8, 0.3, 0.8); wg.position.set(sx * 0.32, 0.5, 0); wg.rotation.z = sx * 0.4; g.add(wg); } const bk = kit.cone(0.06, 0.18, 0xffb02e, 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.6, 0.28); g.add(bk); }
  const base = kit.cyl(0.5, 0.55, 0.12, C.gold, 18, { emissive: 0x553300 }); base.position.y = -0.05; g.add(base);
  return kit.group(s);
}
const pickup = (key, id, sd) => ({
  id: 'tide_suit_' + key, category: 'powerups', franchise: 'tide', label: sd.label + ' Suit', tags: ['tide', 'suit', 'power suit', 'costume', key, ...(sd.aspects || [])],
  description: `Power suit. ${sd.verb}. Action: ${sd.actionHint || sd.actionText || sd.verb}. Lost on a hit unless the level says otherwise`, size: [1.4, 1.5, 1.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => capsule(kit, id), colliders: () => [sensorCyl(0.7, 1.4)], create: (part, ctx) => new SuitPickup(part, ctx, id),
});
export const SUIT_DEFS = [DIVER && pickup('diver', 'pearl_diver', DIVER), GULL && pickup('gull', 'gullwing', GULL)].filter(Boolean);
export const SUIT_POWERUP_IDS = [suitPid('pearl_diver'), suitPid('gullwing')];
