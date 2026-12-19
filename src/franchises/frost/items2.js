// frost Wave 4 items (heat as a carried resource):
//   Hand Warmer  20 s: warmth stays full, touch an unlit Hearth Ring to light it, Frozen Seals melt when you stand at them
//   Wax Block    20 s: slides and ice keep (and slowly build) your speed
//   Snow Globe   shake it: every foe within 8 m freezes solid for 5 s
// Timed buffs run in one per-World system (ensureFrostBuffs), registered on first pickup.
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, burst, sound } from '../../gfx/partkit.js';
import { C, ball, glowM, iceM, snowPile } from './models.js';
import { warm } from './foe.js';

const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const plr = (ctx) => ctx.player || ctx.world?.player || null;

export function ensureFrostBuffs(ctx) {
  if (ctx._frostBuffs && ctx._frostBuffs.gen === ctx.combat) return ctx._frostBuffs;
  const S = { gen: ctx.combat, update(dt) {
    const p = plr(ctx); if (!p) return;
    if (p._frostWarmer > 0) { p._frostWarmer -= dt; warm(ctx, 1); if ((S._w = (S._w || 0) - dt) <= 0) { S._w = 0.4; try { burst(ctx, 'fire', new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z), { count: 1 }); } catch (e) {} } }
    if (p._frostWax > 0) {
      p._frostWax -= dt; const v = p.vel; if (!v) return;
      const icy = p.state === 'slide' || !!p.groundCollider?.flags?.ice || !!p.body?.groundCollider?.flags?.ice;
      if (icy && p.grounded !== false) { const h = Math.hypot(v.x, v.z); if (h > 1 && h < 15) { const k = 1 + dt * 0.5; v.x *= k; v.z *= k; } }
    }
  } };
  ctx._frostBuffs = S;
  try { ctx.registerSystem?.(S, { phase: 'world', name: 'frostBuffs', pausable: true }); } catch (e) {}
  return S;
}

class Item extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } }
}
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: extra.category || 'powerups', franchise: 'frost', label, description, size, scaleMode: 'none', tier: 1, tags: ['frost', 'item', ...(extra.tags || [])], props: {},
  buildMesh, colliders: () => [sensorCyl(0.5, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: 2.5, bobAmp: 0.12, radius: 0.5, centerY: size[1] / 2 }, fn),
});
const spin = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };

export const handWarmer = item('frost_hand_warmer', 'Hand Warmer', 'POWERUP: a knitted pouch with a glowing ember. 20 s of full warmth; touch an unlit Hearth Ring to light it and stand at a Frozen Seal to melt it', [0.7, 1, 0.7],
  (part, kit) => { const pouch = kit.roundedBox(0.5, 0.36, 0.22, 0.1, C.wool); const band = kit.box(0.52, 0.08, 0.24, C.cream); band.position.y = 0.06; const em = ball(kit, 0.09, glowM(kit, C.ember, 1)); em.position.set(0, 0.06, 0.12); em.castShadow = false; return kit.group(spin(kit, 0.45, pouch, band, em)); },
  (ctx) => { const p = plr(ctx); if (!p) return; ensureFrostBuffs(ctx); p._frostWarmer = 20; warm(ctx, 1); sound(ctx, 'powerup', p.pos); toast(ctx, 'Hand Warmer: 20 s of heat'); }, { tags: ['warmth', 'heat', 'fire'] });

export const waxBlock = item('frost_wax_block', 'Ski Wax Block', 'POWERUP: festival-grade ski wax. For 20 s, slides and ice keep your speed and slowly build it up', [0.7, 0.8, 0.7],
  (part, kit) => { const b = kit.roundedBox(0.5, 0.22, 0.3, 0.06, 0xff6fa8); const l = kit.box(0.42, 0.06, 0.32, C.cream); l.position.y = 0.05; return kit.group(spin(kit, 0.4, b, l)); },
  (ctx) => { const p = plr(ctx); if (!p) return; ensureFrostBuffs(ctx); p._frostWax = 20; sound(ctx, 'powerup', p.pos); toast(ctx, 'Waxed up: slides keep their speed'); }, { tags: ['slide', 'speed', 'ice'] });

export const snowGlobe = item('frost_snow_globe', 'Snow Globe', 'POWERUP: give it a shake: every foe within 8 m freezes solid for 5 s (bosses shrug it off)', [0.8, 1.1, 0.8],
  (part, kit) => { const base = kit.cyl(0.26, 0.3, 0.16, C.woodDark, 12); const gl = ball(kit, 0.3, iceM(kit, 0xd8f2ff, 0.45)); gl.position.y = 0.42; const tree = kit.cone(0.1, 0.24, C.pine, 6); tree.position.y = 0.2; const sn = snowPile(kit, 0.2, 0.3); sn.position.y = 0.14; return kit.group(spin(kit, 0.25, base, sn, tree, gl)); },
  (ctx, it) => {
    const p = plr(ctx); const at = p ? p.pos : it.pos; let n = 0;
    for (const e of ctx.world?.entitiesInRadius?.(at, 8, (x) => x !== p && typeof x.freeze === 'function' && x.alive !== false && !x.isBoss) || []) { try { e.freeze(5); n++; } catch (er) {} }
    sound(ctx, 'freeze', at); try { burst(ctx, 'ice', new THREE.Vector3(at.x, at.y + 1, at.z), { count: 30 }); } catch (e) {}
    toast(ctx, n ? `Snow Globe: ${n} foe${n > 1 ? 's' : ''} frozen` : 'Snow Globe: a pretty flurry');
  }, { tags: ['freeze', 'ice', 'crowd'] });

export const ITEMS2 = [handWarmer, waxBlock, snowGlobe];
