// gloom Wave 4 power suits (W3-10 suits engine, defineSuit) + looks (registerSuitLook) + pickups.
//   Ghost Sheet      a bedsheet with eye holes. Hold Jump in the air to float down slowly; Action = phase: for 1.5 s you pass
//                    through Ghost Walls and watchers cannot see you; standing still you are invisible to every watcher. Cannot carry
//                    a light (a carried Candle goes out).
//   Lamplighter Coat a lamplighter's long coat with a lantern pole: YOU are a light (3.5 m) - Dark Floors firm up round you - and you
//                    relight any light you touch. Action = light-dash: a quick dash that leaves a 3 s glowing trail of lit floor.
// Pickups `gloom_suit_ghost_sheet` / `gloom_suit_lamplighter`.
import * as THREE from 'three';
import { defineSuit } from '../../play/player/suits.js';
import { registerSuitLook } from '../../play/player/suitlook.js';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { GL, gk, emis, ghostMat, candle } from './models.js';
import { lightSet, lightsNear } from './light.js';

const _a = new THREE.Vector3();
const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
const ghostWalls = (p) => (p.ctx?.entities || []).filter((e) => e?.part?.type === 'gloom_ghost_wall' && e.alive !== false);

export const GHOST_SHEET = defineSuit({
  id: 'gloom_ghost_sheet', label: 'Ghost Sheet', color: 0xf2eeff, accent: 0x4a2d7a, P: 1, aspects: ['shadow'], tags: ['gloom'],
  verb: 'A bedsheet with eye holes: float down slowly with Jump held, phase through Ghost Walls, and stand still to vanish from every watcher',
  actionText: 'Phase for 1.5 s: walk through Ghost Walls, unseen', limit: 'Cannot carry a light; phasing needs 3 s to recharge',
  course: 'Stealth rooms, Ghost Wall mazes, long drops',
  tune(t) { t.runSpeed *= 0.95; },
  gain(p) { for (const L of lightSet(p.ctx)) if (L?.heroCandle) L.out = true; },
  lose(p) { p.unseen = false; const d = p.suit?.data; for (const w of d?.walls || []) for (const c of w.colliders || []) if (c) c.enabled = !w.veilHidden; },
  step(p, dt, input) {
    const d = p.suit.data; d.cd = Math.max(0, (d.cd || 0) - dt); d.ph = Math.max(0, (d.ph || 0) - dt);
    const still = p.grounded && (p.hSpeed ?? 0) < 0.6; p.unseen = still || d.ph > 0;
    if (!p.grounded && input?.jump?.held && p.vel.y < -2.2) p.vel.y = -2.2; // the sheet billows: a slow float down
    // phasing: ghost walls near you lose their colliders while it lasts
    const walls = d.walls || (d.walls = []); const want = d.ph > 0;
    for (const w of ghostWalls(p)) { const near = w.pos.distanceTo(p.pos) < 5; for (const c of w.colliders || []) if (c) c.enabled = want && near ? false : !w.veilHidden; if (!walls.includes(w)) walls.push(w); if (w.object3D) w.object3D.traverse((o) => { if (o.isMesh && o.material && 'opacity' in o.material && want && near) o.material.opacity = Math.min(o.material.opacity, 1); }); }
    return false;
  },
  action(p) { const d = p.suit.data; if (d.cd > 0) return false; d.cd = 3; d.ph = 1.5; p._audio?.('whoosh', { pitch: 0.5 }); p._burst?.('magic', p.pos, { count: 14, color: 0xf2eeff }); p._move_?.('ghostPhase'); return true; },
});

export const LAMPLIGHTER = defineSuit({
  id: 'gloom_lamplighter', label: 'Lamplighter Coat', color: 0x3a2a4a, accent: 0xffc24a, P: 1, aspects: ['light', 'fire'], tags: ['gloom'],
  verb: 'A lamplighter\'s coat and pole: you are a walking light (Dark Floors firm up round you) and every light you touch catches',
  actionText: 'Light-dash: a quick dash that leaves a glowing trail of lit floor for 3 s', limit: 'Watchers that need light can see you anywhere; the dash needs a moment',
  course: 'Dark Floor runs, candle-lighting relays, Dimling rooms',
  tune(t) { t.runSpeed *= 1.03; },
  gain(p) { const d = p.suit.data; d.L = { heroCandle: true, lightRadius: 3.5, alive: true, get pos() { return p.pos; }, get lit() { return !p.dead; } }; lightSet(p.ctx).add(d.L); d.trail = []; },
  lose(p) { const d = p.suit?.data; const S = lightSet(p.ctx); if (d?.L) S.delete(d.L); for (const t of d?.trail || []) S.delete(t); },
  step(p, dt) {
    const d = p.suit.data; d.cd = Math.max(0, (d.cd || 0) - dt); const now = p.ctx.time ?? 0; const S = lightSet(p.ctx);
    if (d.L && !S.has(d.L)) S.add(d.L);
    for (const L of lightsNear(p.ctx, p.pos, 1.6)) if (!L.lit && !(L.covers)) L.setLit?.(true, 'lamplighter');
    if (d.dash > 0) { d.dash -= dt; const f = p.forward; p.vel.x = f.x * 14; p.vel.z = f.z * 14; if ((d.dt = (d.dt || 0) - dt) <= 0) { d.dt = 0.08; const L = { trail: true, pos: p.pos.clone(), lightRadius: 1.6, alive: true, lit: true, until: now + 3 }; S.add(L); d.trail.push(L); p._burst?.('sparkle', p.pos, { count: 2, color: 0xffc24a }); } }
    if (d.trail?.length) d.trail = d.trail.filter((L) => { if (now > L.until) { S.delete(L); return false; } return true; });
    return false;
  },
  action(p) { const d = p.suit.data; if (d.cd > 0) return false; d.cd = 1.2; d.dash = 0.3; p._audio?.('whoosh', { pitch: 1.2 }); p._burst?.('sparkle', p.pos, { count: 12, color: 0xffc24a }); p._move_?.('lightDash'); return true; },
});

registerSuitLook('gloom_ghost_sheet', {
  colors: { shirt: 0xf2eeff, shorts: 0xe8e4f8, hat: 0xf2eeff, hatDark: 0xd8d0f0, pom: 0x4a2d7a, scarf: 0xf2eeff, mitten: 0xf2eeff, boot: 0xd8d0f0, badge: 0x4a2d7a },
  hat(B, g, L) { B.hemi(0.46, L.hat, g, 0, -0.05, 0, 1.05, 1.1, 1.05); for (const sx of [-1, 1]) B.sph(0.06, 0x241638, g, sx * 0.13, 0.05, 0.4); },
  back(B, g, L) { for (let i = 0; i < 3; i++) B.box(0.22, 0.5, 0.04, L.shirt, g, -0.22 + i * 0.22, -0.55, -0.12); },
  extras() { return null; },
});
registerSuitLook('gloom_lamplighter', {
  colors: { shirt: 0x3a2a4a, shorts: 0x241638, hat: 0x241638, hatDark: 0x120a1c, pom: 0xffc24a, scarf: 0xd2344a, mitten: 0x5a4038, boot: 0x120a1c, badge: 0xffc24a },
  hat(B, g, L) { B.cyl(0.36, 0.36, 0.05, L.hat, g, 0, 0.27, 0); B.cyl(0.23, 0.25, 0.4, L.hat, g, 0, 0.44, 0); B.tor(0.245, 0.025, L.pom, g, 0, 0.34, 0); },
  back(B, g, L) { B.cyl(0.03, 0.03, 1.4, 0x5a4038, g, 0.18, -0.4, -0.14); B.sph(0.1, L.pom, g, 0.18, 0.32, -0.14); for (const sx of [-1, 1]) { const t = B.box(0.18, 0.6, 0.05, L.shirt, g, sx * 0.12, -0.5, -0.12); t.rotation.z = sx * 0.1; } },
  extras() { return null; },
});

class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.7, centerY: 0.75 }); this.suitId = id; }
  onCollect(ctx) { try { ctx.player?.giveSuit?.(this.suitId); } catch (e) { console.error(e); } const w = toWorld(this, 0, 0.7, 0); sound(ctx, 'powerup', { pos: w, pitch: 0.8 }); burst(ctx, 'sparkle', w, { count: 18, color: GL.lilac }); }
}
function capsule(kit, id) {
  const F = gk(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.75; const g = kit.group(); g.position.y = -0.55; s.add(g);
  const gl = kit.sphere(0.55, kit.mat(0xeee8ff, { transparent: true, opacity: 0.3 })); gl.castShadow = false; g.add(gl);
  if (id === 'gloom_ghost_sheet') { g.add(at(kit.blob(0.34, ghostMat(F, GL.ghost, 0.9), undefined, 1, 1.3, 1), 0, 0.1)); for (const sx of [-1, 1]) g.add(at(kit.sphere(0.06, F.m(GL.deep)), sx * 0.12, 0.62, 0.3)); }
  else { g.add(at(kit.roundedBox(0.4, 0.55, 0.25, 0.08, F.m(0x3a2a4a)), 0, 0.05)); g.add(at(kit.box(0.04, 0.9, 0.04, F.m(GL.wood)), 0.25, 0.05)); g.add(at(candle(kit, F, 0.18, 0.05), 0.25, 0.95)); }
  g.add(at(kit.cyl(0.5, 0.55, 0.12, F.m(GL.violet), 18), 0, -0.05)); return kit.group(s);
}
const pickup = (key, sd) => ({
  id: 'gloom_suit_' + key, category: 'powerups', franchise: 'gloom', w4: true, label: sd.label, tags: ['gloom', 'spooky', 'suit', 'power suit', 'costume', key, ...(sd.aspects || [])],
  description: `Power suit. ${sd.verb}. Action: ${sd.actionText}. Lost on a hit unless the level says otherwise`, size: [1.4, 1.5, 1.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => capsule(kit, sd.id), colliders: () => [sensorCyl(0.7, 1.4)], create: (part, ctx) => new SuitPickup(part, ctx, sd.id),
});
export const SUIT_DEFS = [GHOST_SHEET && pickup('ghost_sheet', GHOST_SHEET), LAMPLIGHTER && pickup('lamplighter', LAMPLIGHTER)].filter(Boolean);
