// crumb collectibles: sugar-crystal coin, sprinkle gem (+5), golden spoon (key), cupcake heart, jam jar (mana), recipe
// page (collect quest: complete the recipe), sugar-cube ammo, butter pat (heat charm: next melt is instant), cherry (+1up-ish).
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { K, C, ball, cupcake, sugarCube, spoonMesh, sprinkles, emis } from './models.js';

const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };

class Item extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } }
}
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, tags: ['kitchen', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: extra.spin ?? 3, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});

export const sugarCoin = item('crumb_sugar_coin', 'Sugar Coin', 'A crystal sugar coin with a jam centre (+1 coin)', [0.8, 1, 0.3],
  (part, kit) => { const g = kit.group(); const body = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 8); body.rotateX(Math.PI / 2); g.add(kit.mesh(body, kit.mat(C.sugar, { emissive: 0x554422, emissiveIntensity: 0.4 }))); const jam = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12); jam.rotateX(Math.PI / 2); g.add(kit.mesh(jam, emis(kit, C.jam, 0.4))); return kit.group(spinG(kit, 0.5, g)); },
  (ctx, it) => { ctx.game?.addCoins?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.1 }); burst(ctx, 'sparkle', p, { count: 6, color: C.butter }); report(ctx, 'coin'); },
  { r: 0.45, spin: 4, tags: ['coin', 'sugar', 'money'] });

export const sprinkleGem = item('crumb_sprinkle_gem', 'Sprinkle Gem', 'A glittering hard candy studded with sprinkles (+5 coins)', [0.9, 1.1, 0.9],
  (part, kit) => { const g = kit.group(); const gem = new THREE.OctahedronGeometry(0.32, 0); g.add(kit.mesh(gem, kit.mat(C.pink, { emissive: C.pink, emissiveIntensity: 0.35 }))); sprinkles(kit, g, 0.25, 0.05, 6); return kit.group(spinG(kit, 0.55, g), kit.at(kit.sparkleRing(0.42, C.pink), 0, 0.05, 0)); },
  (ctx, it) => { ctx.game?.addCoins?.(5); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.5 }); burst(ctx, 'confetti', p, { count: 12 }); report(ctx, 'gem'); },
  { r: 0.5, spin: 2, tags: ['coin', 'gem', 'treasure', 'candy'] });

export const goldenSpoon = item('crumb_golden_spoon', 'Golden Spoon', 'Opens locked doors and cake doors (counts as a key)', [0.6, 1.2, 0.4],
  (part, kit) => { const s = spoonMesh(kit, 1.1, kit.mat(0xffc94a, { emissive: 0x664400 })); s.rotation.x = -Math.PI / 2; s.position.y = -0.1; return kit.group(spinG(kit, 0.6, s)); },
  (ctx, it) => { ctx.game?.addKey?.(); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0xffc94a }); report(ctx, 'spoon'); },
  { r: 0.45, spin: 2.5, tags: ['key', 'unlock', 'spoon'] });

export const cupcakeHeart = item('crumb_cupcake_heart', 'Cupcake Heart', 'A cupcake with a heart on top: restores a heart', [0.8, 1.1, 0.8],
  (part, kit) => { const c = cupcake(kit, 0.6); c.position.y = -0.45; const h = kit.heart(0.16, C.jam); h.position.y = 0.15; return kit.group(spinG(kit, 0.5, c, h)); },
  (ctx, it) => { ctx.game?.heal?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 10, color: C.pink }); },
  { r: 0.5, spin: 2, tags: ['heart', 'health', 'heal', 'cupcake'] });

export const jamJarMana = item('crumb_jam_jar_mana', 'Magic Jam Jar', 'A tiny glowing jar of jam: restores 40 mana', [0.7, 1, 0.7],
  (part, kit) => { const j = kit.cyl(0.2, 0.2, 0.36, emis(kit, C.jam, 0.5), 12); j.position.y = -0.25; const lid = kit.cyl(0.22, 0.22, 0.1, C.porcelain, 12); lid.position.y = 0.1; const bow = kit.torus(0.08, 0.03, C.mint); bow.position.y = 0.18; return kit.group(spinG(kit, 0.45, j, lid, bow)); },
  (ctx, it) => { const s = ctx.spells; if (s && Number.isFinite(s.mana)) s.mana = Math.min(s.maxMana ?? 100, s.mana + 40); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'cast', { pos: p, pitch: 1.4 }); burst(ctx, 'magic', p, { count: 12, color: C.jam }); },
  { r: 0.45, spin: 2, tags: ['mana', 'potion', 'jam'] });

export const recipePage = item('crumb_recipe_page', 'Recipe Page', 'A page of the Grand Recipe. Collect every page in the level to finish the dish!', [0.9, 1.1, 0.3],
  (part, kit) => { const F = K(kit); const pg = F.panel(0.55, 0.7, 0.03, C.cream, 0.02); pg.position.y = -0.35; const ln = []; for (let i = 0; i < 4; i++) { const l = kit.box(0.4, 0.03, 0.04, i ? C.choc : C.jam); l.position.set(0, -0.12 - i * 0.12, 0.01); ln.push(l); } const pin = kit.sphere(0.05, C.mint); pin.position.set(0, 0.02, 0.03); return kit.group(spinG(kit, 0.6, pg, pin, ...ln)); },
  (ctx, it) => {
    const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: p, pitch: 1.2 }); burst(ctx, 'confetti', p, { count: 14 }); report(ctx, 'recipe');
    const w = ctx.world; w._crumbRecipe = (w._crumbRecipe || 0) + 1; const total = (ctx.level?.parts || []).filter((q) => q.type === 'crumb_recipe_page').length || 3;
    if (w._crumbRecipe >= total) { toast(ctx, 'The Grand Recipe is complete! Delicious!'); try { ctx.signals?.set(typeof it.part?.props?.channel === 'string' && it.part.props.channel ? it.part.props.channel : 'H', true); } catch (e) {} }
    else toast(ctx, `Recipe page ${w._crumbRecipe} / ${total}`);
  }, { r: 0.5, spin: 2, tags: ['recipe', 'quest', 'paper', 'collect'], props: { channel: { type: 'channel', label: 'Channel when all found', default: 'H' } } });

export const sugarAmmo = item('crumb_sugar_ammo', 'Sugar Cube Pack', 'Refills ammo for your active launcher or blaster (+12)', [0.7, 0.9, 0.7],
  (part, kit) => { const a = sugarCube(kit, 0.3); a.position.set(-0.17, -0.3, 0); const b = sugarCube(kit, 0.3); b.position.set(0.17, -0.3, 0); const c = sugarCube(kit, 0.3); c.position.set(0, 0, 0); return kit.group(spinG(kit, 0.45, a, b, c)); },
  (ctx, it) => { const eq = ctx.equipment; const id = eq?.active; const n = id && Number.isFinite(eq.ammo?.(id)) ? 12 : 0; if (n) eq.addAmmo(id, n); sound(ctx, 'reload', { pos: toWorld(it, 0, 0.5, 0) }); toast(ctx, n ? '+12 ammo' : 'Sugar cubes (nothing to refill)'); },
  { r: 0.45, spin: 2, tags: ['ammo', 'refill', 'sugar'] });

export const cherryLife = item('crumb_cherry_bunch', 'Cherry Bunch', 'Twin glacé cherries: +2 hearts (over the top!)', [0.8, 1.1, 0.8],
  (part, kit) => { const g = kit.group(); for (const s of [-1, 1]) { const c = ball(kit, 0.17, emis(kit, C.jam, 0.3)); c.position.set(s * 0.15, -0.3, 0); g.add(c); const st = kit.cyl(0.015, 0.015, 0.45, C.mintDark, 4); st.position.set(s * 0.08, -0.15, 0); st.rotation.z = s * 0.35; g.add(st); } const leaf = kit.blob(0.1, C.mintDark, undefined, 1.6, 0.3, 0.8); leaf.position.set(0.05, 0.25, 0); g.add(leaf); return kit.group(spinG(kit, 0.55, g)); },
  (ctx, it) => { ctx.game?.heal?.(2); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'oneup', { pos: p }); burst(ctx, 'sparkle', p, { count: 14, color: C.jam }); },
  { r: 0.45, spin: 2, tier: 1, tags: ['heart', 'health', 'cherry'] });

export const ITEMS = [sugarCoin, sprinkleGem, goldenSpoon, cupcakeHeart, jamJarMana, recipePage, sugarAmmo, cherryLife];
