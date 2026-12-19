// frost collectibles: snowflake (+1 coin), cocoa mug (warmth + heart), aurora shard (+5 coins), ice key, festival ticket,
// wool scarf (30 s of toasty cold-immunity), pinecone pouch (snowball sling ammo), gold medal. (frost_token comes from _base.)
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { T, C, ball, glowM, iceM, cocoaMug, iceCrystal, scarf } from './models.js';
import { warm } from './foe.js';
import { spawnFx } from './spells.js';

const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };

class Item extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } }
}
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, tags: ['frost', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: extra.spin ?? 3, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});
function flakeMesh(kit, r = 0.32, c = C.ice, glow = 0.5) {
  const g = kit.group(); const m = glowM(kit, c, glow);
  for (let i = 0; i < 3; i++) { const arm = kit.box(r * 2, r * 0.16, r * 0.12, m); arm.geometry.translate(0, -r * 0.08, 0); arm.rotation.z = (i * Math.PI) / 3; g.add(arm); }
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; for (const s of [-1, 1]) { const tw = kit.box(r * 0.4, r * 0.1, r * 0.1, m); tw.geometry.translate(0, -r * 0.05, 0); tw.position.set(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0); tw.rotation.z = a + s * 0.8; g.add(tw); } }
  const hub = ball(kit, r * 0.18, m); g.add(hub);
  return g;
}

export const snowflake = item('frost_snowflake', 'Snowflake', 'A glittering festival snowflake (+1 coin)', [0.8, 1, 0.3],
  (part, kit) => kit.group(spinG(kit, 0.5, flakeMesh(kit, 0.32))),
  (ctx, it) => { ctx.game?.addCoins?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.3 }); burst(ctx, 'sparkle', p, { count: 6, color: C.ice }); report(ctx, 'snowflake'); },
  { r: 0.45, spin: 2.5, tags: ['coin', 'money', 'snowflake'] });
export const auroraShard = item('frost_aurora_shard', 'Aurora Shard', 'A crystal of frozen northern light (+5 coins)', [0.8, 1.2, 0.8],
  (part, kit) => { const s = kit.group(); [[0, C.aurora, 0.55], [0.15, C.auroraV, 0.35], [-0.15, C.auroraP, 0.35]].forEach(([x, c, h], i) => { const k = iceCrystal(kit, h, c, true); k.position.set(x, -0.35, 0); k.rotation.z = -x * 2; k.castShadow = false; s.add(k); }); return kit.group(spinG(kit, 0.6, s)); },
  (ctx, it) => { ctx.game?.addCoins?.(5); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'coin', { pos: p, pitch: 1.7 }); burst(ctx, 'sparkle', p, { count: 16, color: C.aurora }); report(ctx, 'aurora_shard'); },
  { r: 0.5, spin: 1.5, tags: ['coin', 'gem', 'aurora', 'treasure'] });
export const cocoaItem = item('frost_cocoa_mug', 'Mug of Cocoa', 'Steaming cocoa with marshmallows: fully refills warmth and heals 1 heart', [0.7, 0.9, 0.7],
  (part, kit) => kit.group(spinG(kit, 0.25, cocoaMug(kit, 1.2))),
  (ctx, it) => { warm(ctx, 1); try { ctx.game?.heal?.(1); } catch (e) {} const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'heal', { pos: p }); burst(ctx, 'steam', p, { count: 6 }); report(ctx, 'cocoa'); toast(ctx, 'Cocoa! Warm all over.'); },
  { r: 0.45, spin: 1.2, tags: ['heal', 'warmth', 'cocoa', 'food'] });
export const iceKey = item('frost_ice_key', 'Ice Key', 'A key carved from blue ice (opens locks)', [0.6, 1.1, 0.3],
  (part, kit) => { const g = kit.group(); const m = iceM(kit, C.iceDeep, 0.9); const ring = kit.torus(0.16, 0.05, m); ring.position.y = 0.32; g.add(ring); const sh = kit.box(0.08, 0.45, 0.06, m); sh.position.y = -0.15; g.add(sh); for (const y of [-0.12, 0.0]) { const t = kit.box(0.14, 0.06, 0.06, m); t.position.set(0.1, y - 0.1, 0); g.add(t); } return kit.group(spinG(kit, 0.5, g)); },
  (ctx, it) => { ctx.game?.addKey?.(); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'unlock', { pos: p, pitch: 1.4 }); burst(ctx, 'sparkle', p, { count: 10, color: C.ice }); report(ctx, 'key'); },
  { r: 0.45, spin: 2, tags: ['key'] });
export const ticket = item('frost_festival_ticket', 'Festival Ticket', 'A golden ticket for the Frostfiddle festival (collect them for quests)', [0.7, 0.9, 0.2],
  (part, kit) => { const g = kit.group(); const t = kit.roundedBox(0.55, 0.32, 0.04, 0.03, C.gold, { emissive: 0x553300 }); t.position.y = -0.16; g.add(t); const s = kit.box(0.4, 0.06, 0.05, C.wool); s.position.y = 0.02; g.add(s); const f = flakeMesh(kit, 0.07, C.wool, 0.2); f.position.set(-0.18, 0, 0.03); g.add(f); return kit.group(spinG(kit, 0.45, g)); },
  (ctx, it) => { ctx.game?.addSparks?.(2, 'ticket'); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'pickup', { pos: p, pitch: 1.2 }); burst(ctx, 'confetti', p, { count: 12 }); report(ctx, 'ticket'); },
  { r: 0.45, spin: 2, tags: ['ticket', 'quest', 'festival'] });
export const woolScarf = item('frost_wool_scarf', 'Wool Scarf', 'POWERUP: a toasty knitted scarf. Your warmth stays full for 30 s, even in a blizzard', [0.8, 1, 0.8],
  (part, kit) => { const s = scarf(kit, 0.26, C.wool); s.position.y = -0.1; return kit.group(spinG(kit, 0.45, s)); },
  (ctx, it) => { const p = ctx.player; if (p) spawnFx(ctx, p.pos, { kind: 'scarf', dur: 30 }); warm(ctx, 1); sound(ctx, 'powerup', { pos: toWorld(it, 0, 0.5, 0) }); toast(ctx, 'Wool Scarf: cosy for 30 s!'); report(ctx, 'scarf'); },
  { r: 0.5, spin: 2, tags: ['powerup', 'warmth', 'scarf'] });
export const snowballPouch = item('frost_snowball_pouch', 'Snowball Pouch', 'A mitten full of packed snowballs: +20 Snowball Sling and +4 Javelin ammo', [0.7, 0.9, 0.7],
  (part, kit) => { const g = kit.group(); const m = kit.blob(0.25, C.wool, undefined, 1, 1.2, 0.8); m.position.y = -0.3; g.add(m); const cuff = kit.cyl(0.2, 0.2, 0.1, C.cream, 12); cuff.position.y = 0.2; g.add(cuff); for (let i = 0; i < 3; i++) { const b = ball(kit, 0.1, C.snow); b.position.set(-0.1 + i * 0.1, 0.32, 0); g.add(b); } return kit.group(spinG(kit, 0.45, g)); },
  (ctx, it) => { try { ctx.equipment?.addAmmo?.('frost_snowball_sling', 20); ctx.equipment?.addAmmo?.('frost_icicle_javelins', 4); } catch (e) {} sound(ctx, 'reload', { pos: toWorld(it, 0, 0.5, 0) }); report(ctx, 'ammo'); },
  { r: 0.45, spin: 2, tags: ['ammo', 'snowball'] });
export const goldMedal = item('frost_race_medal', 'Slalom Medal', 'Gold medal of the festival slalom race (+10 coins)', [0.7, 1.1, 0.3],
  (part, kit) => { const g = kit.group(); const rib = kit.box(0.14, 0.4, 0.03, C.wool); rib.position.y = 0.1; g.add(rib); const m = kit.cyl(0.22, 0.22, 0.06, C.gold, 18, { emissive: 0x553300 }); m.rotation.x = Math.PI / 2; m.position.y = -0.1; g.add(m); const f = flakeMesh(kit, 0.1, C.snow, 0.3); f.position.set(0, 0.12, 0.04); g.add(f); return kit.group(spinG(kit, 0.55, g)); },
  (ctx, it) => { ctx.game?.addCoins?.(10); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'cheer', { pos: p }); burst(ctx, 'confetti', p, { count: 20 }); report(ctx, 'medal'); },
  { r: 0.45, spin: 2, tags: ['medal', 'coin', 'race', 'prize'] });

export const ITEMS = [snowflake, auroraShard, cocoaItem, iceKey, ticket, woolScarf, snowballPouch, goldMedal];
