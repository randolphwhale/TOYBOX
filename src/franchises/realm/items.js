// realm "Emberhold" items: crown coin, crown purse, mana potion, heart potion, forge gem, castle key, elixir.
// (realm_token / realm_token_capsule come from franchises/_base/magic.js.)
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { sensorCyl } from '../../collision/shapes.js';
import { C, R, glowMat, realmState } from './common.js';

const item = (o) => ({ category: 'items', scaleMode: 'none', tier: 0, props: {}, ...o, tags: ['realm', 'collectible', ...(o.tags || [])] });
class Pickup extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, toWorld(this, 0, this.centerY, 0), this); } catch (e) { console.error(e); } }
}
const spinWrap = (kit, inner, y = 0.1) => { const spin = kit.group(); spin.name = 'spin'; spin.add(inner); spin.position.y = y; return kit.group(spin); };

function coinMesh(kit, F, r = 0.32) {
  const g = kit.group();
  const d = kit.cyl(r, r, 0.1, F.m(C.gold), 20); d.rotation.x = Math.PI / 2; d.position.y = r; g.add(d);
  const rim = kit.torus(r, 0.035, F.m(0xd99a2b)); rim.position.y = r; g.add(rim);
  // tiny crown embossed on both faces
  for (const s of [-1, 1]) {
    const band = kit.box(r * 0.9, r * 0.25, 0.04, F.m(0xffe08a)); band.position.set(0, r * 0.8, s * 0.06); g.add(band);
    for (const x of [-1, 0, 1]) { const p = kit.cone(r * 0.12, r * 0.35, F.m(0xffe08a), 4); p.position.set(x * r * 0.32, r * 1.1, s * 0.06); g.add(p); }
  }
  return g;
}
function potionMesh(kit, F, color, s = 1) {
  const g = kit.group();
  const b = kit.sphere(0.24 * s, F.m(color, { emissive: color, emissiveIntensity: 0.35, transparent: true, opacity: 0.9 })); b.position.y = 0.26 * s; g.add(b);
  const shine = kit.sphere(0.06 * s, F.m(0xffffff)); shine.position.set(0.09 * s, 0.36 * s, 0.16 * s); g.add(shine);
  const neck = kit.cyl(0.07 * s, 0.09 * s, 0.18 * s, F.m(0xdff4ff, { transparent: true, opacity: 0.7 }), 10); neck.position.y = 0.52 * s; g.add(neck);
  const cork = kit.cyl(0.075 * s, 0.065 * s, 0.1 * s, F.m(C.wood), 8); cork.position.y = 0.65 * s; g.add(cork);
  const tag = kit.box(0.1 * s, 0.12 * s, 0.02 * s, F.m(C.parchment)); tag.position.set(0.1 * s, 0.5 * s, 0.07 * s); tag.rotation.z = -0.4; g.add(tag);
  return g;
}

export const crownCoin = item({
  id: 'realm_crown_coin', label: 'Crown Coin', description: 'Gold coin stamped with the Emberhold crown: worth one coin', size: [0.7, 0.8, 0.3], tags: ['coin'],
  buildMesh: (part, kit) => spinWrap(kit, coinMesh(kit, R(kit))),
  colliders: () => [sensorCyl(0.42, 0.8)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 3, radius: 0.45, centerY: 0.4 }, (ctx, p) => { ctx.game?.addCoins?.(1); sound(ctx, 'coin', { pos: p }); burst(ctx, 'sparkle', p, { count: 6, color: C.gold }); }),
});
export const crownPurse = item({
  id: 'realm_crown_purse', label: 'Crown Purse', description: 'Velvet purse bulging with crown coins: worth 10', size: [0.8, 0.9, 0.8], tier: 1, tags: ['coin', 'bonus'],
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    const bag = kit.blob(0.3, F.m(C.purple), undefined, 1, 1.05, 1); bag.position.y = 0.3; g.add(bag);
    const neck = kit.cyl(0.12, 0.16, 0.12, F.m(C.purple), 10); neck.position.y = 0.6; g.add(neck);
    const tie = kit.torus(0.13, 0.03, F.m(C.gold)); tie.position.y = 0.6; g.add(tie);
    for (const [x, z] of [[0.05, 0.02], [-0.08, -0.04]]) { const c = kit.cyl(0.08, 0.08, 0.03, F.m(C.gold), 12); c.position.set(x, 0.72, z); c.rotation.z = 0.5; g.add(c); }
    const em = kit.sphere(0.08, glowMat(F, C.gold, 0.6)); em.scale.z = 0.4; em.position.set(0, 0.32, 0.29); g.add(em);
    return spinWrap(kit, g);
  },
  colliders: () => [sensorCyl(0.5, 0.9)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 1.5, radius: 0.55, centerY: 0.45 }, (ctx, p) => { ctx.game?.addCoins?.(10); sound(ctx, 'coin', { pos: p, pitch: 0.8 }); burst(ctx, 'confetti', p, { count: 18 }); ctx.game?.toast?.('A purse of crowns! +10'); }),
});
const manaFn = (n) => (ctx, p) => { const S = ctx.spells; if (S) { S.mana = Math.min(S.maxMana ?? 100, (S.mana ?? 0) + n); try { ctx.events?.emit?.('mana', { mana: S.mana, maxMana: S.maxMana }); } catch (e) {} } sound(ctx, 'heal', { pos: p, pitch: 1.2 }); burst(ctx, 'magic', p, { count: 14, color: C.purpleLight }); };
export const manaPotion = item({
  id: 'realm_mana_potion', label: 'Violet Mana Potion', description: 'Fizzy violet potion: restores 40 mana', size: [0.6, 0.8, 0.6], tags: ['mana', 'potion'],
  buildMesh: (part, kit) => spinWrap(kit, potionMesh(kit, R(kit), 0x7a4dff)),
  colliders: () => [sensorCyl(0.4, 0.8)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 1.5, radius: 0.45, centerY: 0.4 }, manaFn(40)),
});
export const heartPotion = item({
  id: 'realm_heart_potion', label: 'Heart Potion', description: 'Rosy potion: heals one heart', size: [0.6, 0.8, 0.6], tags: ['heart', 'heal', 'potion'],
  buildMesh: (part, kit) => spinWrap(kit, potionMesh(kit, R(kit), 0xff4a6a)),
  colliders: () => [sensorCyl(0.4, 0.8)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 1.5, radius: 0.45, centerY: 0.4 }, (ctx, p) => { ctx.game?.heal?.(1); sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0xff7ab8 }); }),
});
export const grandElixir = item({
  id: 'realm_grand_elixir', label: 'Grand Elixir', description: 'Big golden flask: full hearts and full mana', size: [0.8, 1.1, 0.8], tier: 2, tags: ['heart', 'mana', 'potion', 'bonus'],
  buildMesh: (part, kit) => spinWrap(kit, potionMesh(kit, R(kit), 0xffc23a, 1.4)),
  colliders: () => [sensorCyl(0.5, 1.1)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 1.2, radius: 0.55, centerY: 0.5 }, (ctx, p) => { ctx.game?.heal?.(9); manaFn(100)(ctx, p); burst(ctx, 'confetti', p, { count: 24 }); ctx.game?.toast?.('Grand Elixir! Fully restored'); }),
});
export const forgeGem = item({
  id: 'realm_forge_gem', label: 'Forge Gem', description: 'Glowing gem: bring it to an Anvil to permanently upgrade your weapon (this level)', size: [0.6, 0.9, 0.6], tags: ['gem', 'forge', 'imbue'],
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    const top = kit.cone(0.26, 0.32, glowMat(F, C.crystal, 0.7), 6); top.position.y = 0.58; g.add(top);
    const bot = kit.cone(0.26, 0.42, glowMat(F, C.crystal, 0.7), 6); bot.rotation.x = Math.PI; bot.position.y = 0.22; g.add(bot);
    const glint = kit.sphere(0.05, F.m(0xffffff)); glint.position.set(0.08, 0.55, 0.15); g.add(glint);
    return kit.group(spinWrap(kit, g, 0.05), kit.at(kit.sparkleRing(0.4, C.crystal), 0, 0.05, 0));
  },
  colliders: () => [sensorCyl(0.4, 0.9)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 2, radius: 0.45, centerY: 0.45 }, (ctx, p) => {
    const st = realmState(ctx); st.gems++; sound(ctx, 'pickup', { pos: p, pitch: 1.3 }); burst(ctx, 'magic', p, { count: 16, color: C.crystal });
    ctx.game?.toast?.(`Forge gem! (${st.gems}) Take it to an anvil`);
  }),
});
export const castleKey = item({
  id: 'realm_castle_key', label: 'Castle Key', description: 'Heavy iron key with a crown bow: opens locked doors', size: [0.5, 1, 0.3], tags: ['key', 'unlock'],
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group(); const m = F.m(C.gold);
    const bow = kit.torus(0.14, 0.05, m); bow.position.y = 0.75; g.add(bow);
    for (const x of [-1, 0, 1]) { const p = kit.cone(0.04, 0.1, m, 4); p.position.set(x * 0.08, 0.95, 0); g.add(p); }
    const shaft = kit.cyl(0.04, 0.04, 0.55, m, 6); shaft.position.y = 0.33; g.add(shaft);
    for (const y of [0.1, 0.22]) { const t = kit.box(0.14, 0.06, 0.05, m); t.position.set(0.08, y, 0); g.add(t); }
    const gem = kit.sphere(0.05, glowMat(F, C.ember, 1)); gem.position.y = 0.75; g.add(gem);
    return spinWrap(kit, g, 0.05);
  },
  colliders: () => [sensorCyl(0.4, 1)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 2, radius: 0.45, centerY: 0.5 }, (ctx, p) => { ctx.game?.addKey?.(); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 10, color: C.gold }); }),
});

export const ITEMS = [crownCoin, crownPurse, manaPotion, heartPotion, grandElixir, forgeGem, castleKey];
