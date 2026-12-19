// gloom items: candy corn coin, candy bucket, soul wisp (mana), skeleton key, pumpkin pie (heal), gloom token + token capsule.
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { sensorCyl } from '../../collision/shapes.js';
import { GL, gk, emis, wisp, pumpkin } from './models.js';

const item = (o) => ({ category: 'items', scaleMode: 'none', tier: 0, props: {}, ...o, tags: ['gloom', 'collectible', ...(o.tags || [])] });

class Pickup extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, toWorld(this, 0, this.centerY, 0), this); } catch (e) { console.error(e); } }
}

function candyCornMesh(kit, F, s = 1) {
  const g = kit.group();
  const a = kit.cone(0.22 * s, 0.22 * s, F.m(0xfff6e0), 12); a.position.y = 0.5 * s; a.rotation.x = 0; g.add(a);
  const b = kit.cyl(0.22 * s, 0.3 * s, 0.18 * s, F.m(GL.pumpkin), 12); b.position.y = 0.32 * s; g.add(b);
  const c = kit.cyl(0.3 * s, 0.34 * s, 0.14 * s, F.m(0xffd23f), 12); c.position.y = 0.18 * s; g.add(c);
  const sh = kit.sphere(0.05 * s, F.m(0xffffff)); sh.position.set(0.1 * s, 0.4 * s, 0.22 * s); g.add(sh);
  return g;
}

export const candyCorn = item({
  id: 'gloom_candy_corn', label: 'Candy Corn Coin', description: 'Sweet striped candy worth one coin', size: [0.7, 0.8, 0.7], tags: ['coin', 'candy'],
  buildMesh(part, kit) { const F = gk(kit); const spin = candyCornMesh(kit, F); spin.name = 'spin'; spin.position.y = 0.05; return kit.group(spin); },
  colliders: () => [sensorCyl(0.4, 0.8)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 3, radius: 0.45, centerY: 0.4 }, (ctx, p) => { ctx.game?.addCoins?.(1); sound(ctx, 'coin', { pos: p, pitch: 1.15 }); burst(ctx, 'sparkle', p, { count: 6, color: GL.pumpkin }); }),
});
export const candyBucket = item({
  id: 'gloom_candy_bucket', label: 'Trick-or-Treat Bucket', description: 'Jack-o-lantern pail overflowing with candy: 10 coins', size: [0.9, 1, 0.9], tags: ['coin', 'candy', 'bonus'],
  buildMesh(part, kit) {
    const F = gk(kit); const spin = kit.group(); spin.name = 'spin';
    const p = pumpkin(kit, F, 0.32); spin.add(p);
    const handle = kit.torus(0.3, 0.025, F.m(GL.iron)); handle.position.y = 0.45; spin.add(handle);
    for (const [x, z, c] of [[0.1, 0, 0xff5ab8], [-0.12, 0.06, 0x8cff6a], [0, -0.1, 0xffd23f]]) { const s = kit.sphere(0.08, F.m(c)); s.position.set(x, 0.55, z); spin.add(s); }
    return kit.group(spin);
  },
  colliders: () => [sensorCyl(0.5, 1)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 1.5, radius: 0.55, centerY: 0.45 }, (ctx, p) => { ctx.game?.addCoins?.(10); sound(ctx, 'coin', { pos: p, pitch: 0.8 }); burst(ctx, 'confetti', p, { count: 20 }); ctx.game?.toast?.('Trick-or-treat! +10'); }),
});
export const soulWisp = item({
  id: 'gloom_soul_wisp', label: 'Hollow Soul Wisp', description: 'Friendly green wisp: restores 35 mana', size: [0.6, 0.8, 0.6], tags: ['mana', 'magic', 'wisp'],
  buildMesh(part, kit) { const F = gk(kit); const spin = kit.group(); spin.name = 'spin'; const w = wisp(kit, F, 0.18); w.position.y = 0.2; spin.add(w); const ey = F.eyes('button'); ey.scale.setScalar(0.5); ey.position.set(0, 0.42, 0.17); spin.add(ey); return kit.group(spin); },
  colliders: () => [sensorCyl(0.4, 0.8)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 1, bobAmp: 0.2, radius: 0.45, centerY: 0.4 }, (ctx, p) => {
    const S = ctx.spells; if (S) { S.mana = Math.min(S.maxMana ?? 100, (S.mana ?? 0) + 35); try { ctx.events?.emit?.('mana', { mana: S.mana, maxMana: S.maxMana }); } catch (e) {} }
    sound(ctx, 'heal', { pos: p }); burst(ctx, 'magic', p, { count: 14, color: GL.slime });
  }),
});
export const skeletonKey = item({
  id: 'gloom_skeleton_key', label: 'Skeleton Key', description: 'Bony key: opens locked doors', size: [0.6, 1, 0.3], tags: ['key', 'unlock'],
  buildMesh(part, kit) {
    const F = gk(kit); const spin = kit.group(); spin.name = 'spin'; const bm = F.m(GL.bone);
    const sk = kit.blob(0.17, bm, undefined, 1, 0.95, 0.8); sk.position.y = 0.65; spin.add(sk);
    for (const sx of [-1, 1]) { const e = kit.sphere(0.045, emis(F, GL.slime, 1)); e.position.set(sx * 0.06, 0.8, 0.12); spin.add(e); }
    const shaft = kit.cyl(0.04, 0.04, 0.5, bm, 6); shaft.position.y = 0.15; spin.add(shaft);
    for (const y of [0.18, 0.3]) { const t = kit.box(0.14, 0.06, 0.05, bm); t.position.set(0.08, y, 0); spin.add(t); }
    return kit.group(spin);
  },
  colliders: () => [sensorCyl(0.4, 1)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 2, radius: 0.45, centerY: 0.5 }, (ctx, p) => { ctx.game?.addKey?.(); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 10, color: GL.bone }); }),
});
export const pumpkinPie = item({
  id: 'gloom_pumpkin_pie', label: 'Pumpkin Pie', description: 'Warm slice of pie: heals one heart', size: [0.7, 0.6, 0.7], tags: ['heart', 'heal', 'food'],
  buildMesh(part, kit) {
    const F = gk(kit); const spin = kit.group(); spin.name = 'spin';
    const plate = kit.cyl(0.32, 0.28, 0.04, F.m(GL.bone), 16); spin.add(plate);
    const pie = kit.cyl(0.26, 0.26, 0.12, F.m(GL.pumpkinDark), 16, ); pie.position.y = 0.04; spin.add(pie);
    const crust = kit.torus(0.25, 0.04, F.m(0xe2b27a)); crust.geometry.translate(0, -(0.25 + 0.04), 0); crust.rotation.x = Math.PI / 2; crust.position.y = 0.125; spin.add(crust);
    const cream = kit.blob(0.07, F.m(0xffffff), undefined, 1, 1.3, 1); cream.position.y = 0.16; spin.add(cream);
    spin.position.y = 0.1; return kit.group(spin);
  },
  colliders: () => [sensorCyl(0.4, 0.6)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 1.5, radius: 0.45, centerY: 0.3 }, (ctx, p) => { ctx.game?.heal?.(1); try { ctx.events?.emit?.('heal', {}); } catch (e) {} sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0xff7ab8 }); }),
});

export function addGloomTokens(ctx, n = 1) {
  const C = ctx.collection;
  let ok = false;
  try { if (typeof C?.addToken === 'function') { for (let i = 0; i < n; i++) C.addToken('gloom'); ok = true; } } catch (e) {}
  if (!ok) try { C?.addTokens?.('gloom', n); } catch (e) {}
  try { ctx.events?.emit?.('token', { franchise: 'gloom', n }); } catch (e) {}
}
function tokenMesh(kit, F, big) {
  const spin = kit.group(); spin.name = 'spin';
  const r = big ? 0.45 : 0.34;
  const disc = kit.cyl(r, r, 0.12, F.m(GL.violet), 24); disc.rotation.x = Math.PI / 2; disc.position.y = r; spin.add(disc);
  const rim = kit.torus(r, 0.05, F.m(GL.pumpkin)); rim.position.y = 0; spin.add(rim);
  const mo = kit.sphere(r * 0.45, emis(F, 0xfff4c2, 1)); mo.scale.z = 0.35; mo.position.set(0, r * 0.55, 0); spin.add(mo);
  const bite = kit.sphere(r * 0.4, F.m(GL.violet)); bite.scale.z = 0.45; bite.position.set(r * 0.22, r * 0.68, 0.02); spin.add(bite);
  if (big) { const cap = kit.blob(0.62, F.m(GL.lilac, { transparent: true, opacity: 0.35 })); cap.position.y = -0.17; spin.add(cap); }
  spin.position.y = 0.15;
  return kit.group(spin, kit.at(kit.sparkleRing(r + 0.1, GL.slime), 0, 0.05, 0));
}
export const token = item({
  id: 'gloom_token', label: 'Gloomwick Token', description: 'Collect tokens to unlock more Gloomwick Hollow toys', size: [0.8, 1, 0.8], tags: ['token', 'unlock'],
  buildMesh(part, kit) { return tokenMesh(kit, gk(kit), false); },
  colliders: () => [sensorCyl(0.45, 1)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 2.2, radius: 0.5, centerY: 0.5 }, (ctx, p) => { addGloomTokens(ctx, 1); sound(ctx, 'unlock', { pos: p }); burst(ctx, 'magic', p, { count: 16, color: GL.slime }); burst(ctx, 'ring', p, { color: GL.pumpkin, size: 1.4 }); ctx.game?.toast?.('Gloomwick token!'); }),
});
export const tokenCapsule = item({
  id: 'gloom_token_capsule', label: 'Gloomwick Token Capsule', description: 'Bubble holding a big token: worth 5 tokens', size: [1.3, 1.5, 1.3], tier: 1, tags: ['token', 'unlock', 'bonus'],
  buildMesh(part, kit) { return tokenMesh(kit, gk(kit), true); },
  colliders: () => [sensorCyl(0.65, 1.4)],
  create: (part, ctx) => new Pickup(part, ctx, { spinRate: 1.2, radius: 0.7, centerY: 0.6 }, (ctx, p) => { addGloomTokens(ctx, 5); sound(ctx, 'unlock', { pos: p, pitch: 0.8 }); burst(ctx, 'confetti', p, { count: 40 }); ctx.game?.toast?.('Token capsule! +5 Gloomwick tokens'); }),
});

// gloom_token / gloom_token_capsule are provided franchise-wide by franchises/_base/magic.js (registered first), so the
// local versions above stay unexported to avoid duplicate-id warnings.
export const ITEMS = [candyCorn, candyBucket, soulWisp, skeletonKey, pumpkinPie];
