// dune collectibles (Sun Coin, Lapis Gem, Scarab Key, Life Loop, Sun Shard, Golden Mask) + physics props (Sun Orb, Canopic Jar,
// Sandstone Cube, Scarab Ball). dune_token comes from _base/magic.js.
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { defineProp } from '../../systems/api.js';
import { D, C, glyph, scarabBody, canopic, sunDisc, ball, cylC, coneC, torusC } from './models.js';
import { addKey, keyCount } from './mechs.js';

const report = (ctx, tag, n = 1) => { try { ctx.objectives?.report?.('collect', { tag, n }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };
class Item extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } }
}
const item = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, tags: extra.tags || [], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new Item(part, ctx, { spinRate: extra.spin ?? 3, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});
function coinMesh(kit, r = 0.34) {
  const F = D(kit); const g = kit.group(); const body = cylC(kit, r, r, r * 0.22, kit.mat(0xf2b632, { emissive: 0x553300 }), 20); body.rotation.x = Math.PI / 2; g.add(body);
  const rim = torusC(kit, r * 0.95, r * 0.07, F.m('lapis'), undefined, 20); g.add(rim);
  for (const z of [1, -1]) { const s = scarabBody(kit, r * 0.38, 'gold', { trim: 'lapis' }); s.rotation.x = z * Math.PI / 2; s.position.set(0, -r * 0.35, z * r * 0.1); g.add(s); }
  return g;
}
export const sunCoin = item('dune_sun_coin', 'Sun Coin', 'Gold coin stamped with a scarab (+1 coin)', [0.8, 1, 0.3],
  (part, kit) => kit.group(spinG(kit, 0.5, coinMesh(kit))),
  (ctx, it) => { ctx.game?.addCoins?.(1); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.05 }); burst(ctx, 'sparkle', p, { count: 6, color: 0xf2b632 }); report(ctx, 'sun_coin'); },
  { r: 0.45, spin: 4, tags: ['coin', 'gold', 'money'] });
export const lapisGem = item('dune_lapis_gem', 'Lapis Gem', 'Deep-blue lapis lazuli flecked with gold (+5 coins)', [0.8, 1, 0.8],
  (part, kit) => { const F = D(kit); const g = new THREE.OctahedronGeometry(0.3, 0); const m = kit.mesh(g, kit.mat(0x2a4fa8, { emissive: 0x10204a })); m.scale.y = 1.3; const f = ball(kit, 0.04, F.m('gold')); f.position.set(0.12, 0.1, 0.18); m.add(f); return kit.group(spinG(kit, 0.5, m), kit.at(kit.sparkleRing(0.4, 0xf2b632), 0, 0.05, 0)); },
  (ctx, it) => { ctx.game?.addCoins?.(5); const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: 1.4 }); burst(ctx, 'sparkle', p, { count: 14, color: 0x4f7cff }); report(ctx, 'lapis_gem'); },
  { r: 0.5, spin: 2, tags: ['gem', 'treasure', 'coin'] });
export const scarabKey = item('dune_scarab_key', 'Scarab Key', 'Golden scarab seal: fill the slots of a Scarab Seal Door (also counts as a key)', [0.7, 1.1, 0.7],
  (part, kit) => { const s = scarabBody(kit, 0.26, 'gold', { trim: 'lapis' }); s.rotation.x = -Math.PI / 2.4; return kit.group(spinG(kit, 0.45, s), kit.at(kit.sparkleRing(0.38, 0xffd65a), 0, 0.05, 0)); },
  (ctx, it) => { addKey(ctx, 1); try { ctx.game?.addKey?.(); } catch (e) {} const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0xf2b632 }); toast(ctx, `Scarab Key! (${keyCount(ctx)} held)`); report(ctx, 'scarab_key'); },
  { r: 0.45, spin: 2.5, tags: ['key', 'unlock', 'scarab'] });
export const lifeLoop = item('dune_life_loop', 'Life Loop', 'Turquoise loop-cross charm that restores a heart', [0.8, 1.2, 0.3],
  (part, kit) => { const F = D(kit); const g = kit.group(); const t = torusC(kit, 0.16, 0.06, F.m('turq'), undefined, 14); t.scale.y = 1.3; t.position.y = 0.52; g.add(t); const b = kit.box(0.46, 0.09, 0.09, F.m('turq')); b.position.y = 0.28; g.add(b); const s = kit.box(0.09, 0.4, 0.09, F.m('turq')); s.position.y = -0.1; g.add(s); const gd = kit.box(0.1, 0.1, 0.1, F.m('gold')); gd.position.y = 0.28; g.add(gd); return kit.group(spinG(kit, 0.3, g)); },
  (ctx, it) => { ctx.game?.heal?.(1); const p = toWorld(it, 0, 0.6, 0); sound(ctx, 'heal', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0x3ff0dc }); },
  { r: 0.5, spin: 2, tags: ['heart', 'health', 'heal'] });
export const sunShard = item('dune_sun_shard', 'Sun Shard', 'Splinter of captured noon: restores 40 mana', [0.6, 1, 0.6],
  (part, kit) => { const F = D(kit); const c = coneC(kit, 0.16, 0.4, F.g('glow', 1), 5); c.position.y = 0.2; const c2 = coneC(kit, 0.16, 0.25, F.g('glow', 1), 5); c2.rotation.x = Math.PI; c2.position.y = -0.1; return kit.group(spinG(kit, 0.45, c, c2)); },
  (ctx, it) => { try { ctx.spells?.addMana?.(40); } catch (e) {} const p = toWorld(it, 0, 0.5, 0); sound(ctx, 'magic', { pos: p, pitch: 1.4 }); burst(ctx, 'magic', p, { count: 12, color: 0xffd65a }); report(ctx, 'sun_shard'); },
  { r: 0.4, spin: 3, tags: ['mana', 'magic', 'crystal'] });
export const goldenMask = item('dune_golden_mask', 'Golden Mask', 'The radiant burial mask of a forgotten queen (+25 coins; a prize for quests)', [1, 1.4, 0.6],
  (part, kit) => { const F = D(kit); const g = kit.group(); const f = kit.roundedBox(0.5, 0.62, 0.3, 0.14, F.m('gold')); g.add(f); const n = kit.roundedBox(0.9, 0.7, 0.2, 0.1, F.m('gold')); n.position.set(0, 0.1, -0.12); g.add(n); for (let i = 0; i < 4; i++) { const s = kit.box(0.92, 0.05, 0.22, F.m('lapis')); s.position.set(0, 0.2 + i * 0.13, -0.12); g.add(s); }
    for (const sx of [-1, 1]) { const e = kit.box(0.12, 0.04, 0.04, F.m('obsidian')); e.position.set(sx * 0.12, 0.38, 0.16); g.add(e); } const b = cylC(kit, 0.03, 0.05, 0.2, F.m('lapis'), 6); b.position.set(0, -0.06, 0.13); g.add(b); return kit.group(spinG(kit, 0.4, g), kit.at(kit.sparkleRing(0.55, 0xffd65a), 0, 0.05, 0)); },
  (ctx, it) => { ctx.game?.addCoins?.(25); const p = toWorld(it, 0, 0.7, 0); sound(ctx, 'unlock', { pos: p }); burst(ctx, 'confetti', p, { count: 20 }); toast(ctx, 'The Golden Mask! +25'); report(ctx, 'golden_mask'); },
  { r: 0.55, spin: 1.5, tier: 1, tags: ['treasure', 'mask', 'quest', 'prize'] });
export const ITEMS = [sunCoin, lapisGem, scarabKey, lifeLoop, sunShard, goldenMask];

// ============================================================ props
export const sunOrb = defineProp({ id: 'dune_sun_orb', franchise: 'dune', label: 'Sun Orb', radius: 0.4, mass: 1.2, bounce: 0.3, shape: 'ball', carry: 'overhead', kickable: true, category: 'items', tags: ['orb', 'carry', 'deliver', 'light', 'puzzle'],
  description: 'Glowing orb of trapped sunlight: carry it to a Sun-Orb Pedestal',
  buildMesh: (kit) => { const F = D(kit); const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.4; g.add(s); s.add(kit.at(ball(kit, 0.34, F.g('glow', 1)), 0, 0, 0)); const t = torusC(kit, 0.4, 0.035, F.m('gold'), undefined, 20); t.rotation.x = Math.PI / 2; s.add(t); const t2 = torusC(kit, 0.4, 0.03, F.m('lapis'), undefined, 20); s.add(t2); return g; } });
export const canopicJar = defineProp({ id: 'dune_canopic_jar', franchise: 'dune', label: 'Canopic Jar', radius: 0.32, height: 0.95, mass: 0.8, bounce: 0.1, shape: 'box', carry: 'overhead', kickable: false, category: 'items', hit: { kind: 'blunt', damage: 2 }, tags: ['jar', 'pot', 'throw', 'breakable'],
  description: 'Lidded jar: throw it at foes - it shatters into a little treasure',
  onImpact: (prop, hit, ctx) => { if ((hit?.speed ?? 0) < 7 || prop._broke) return; prop._broke = true; try { burst(ctx, 'dust', prop.pos.clone(), { count: 10, color: 0xf0e6cc }); sound(ctx, 'break', { pos: prop.pos.clone() }); ctx.spawn?.('dune_sun_coin', { pos: [prop.pos.x, prop.pos.y + 0.3, prop.pos.z], props: { pop: true, popHeight: 1 } }); prop.destroy?.(); } catch (e) {} },
  buildMesh: (kit, part) => canopic(kit, 0.3, ['jackal', 'bird', 'ape', 'face'][String(part?.id || '').length % 4]) });
export const sandCube = defineProp({ id: 'dune_sandstone_cube', franchise: 'dune', label: 'Sandstone Cube', radius: 0.5, height: 1.0, mass: 4, bounce: 0.05, shape: 'box', carry: 'overhead', kickable: false, roll: false, category: 'items', hit: { kind: 'blunt', damage: 2 }, tags: ['block', 'crate', 'heavy', 'weight', 'puzzle'],
  description: 'Heavy carved block: weigh down Pressure Glyphs, stack it to climb',
  buildMesh: (kit) => { const F = D(kit); const g = kit.group(F.panel(1, 1, 1, 'stone', 0.06)); for (const [z, ry] of [[0.51, 0], [-0.51, Math.PI]]) { const gl = glyph(kit, 'scarab', 0.7, 'lapis'); gl.position.set(0, 0.15, z); gl.rotation.y = ry; g.add(gl); } return g; } });
export const scarabBall = defineProp({ id: 'dune_dung_ball', franchise: 'dune', label: 'Scarab Sand Ball', radius: 0.55, mass: 1.5, bounce: 0.35, shape: 'ball', carry: 'overhead', kickable: true, category: 'items', hit: { kind: 'ball', damage: 1 }, tags: ['ball', 'roll', 'kick'],
  description: 'A big packed ball of sand like the scarabs roll: kick it, throw it, bowl foes over',
  buildMesh: (kit) => { const F = D(kit); const g = kit.group(); const s = kit.group(); s.name = 'spin'; s.position.y = 0.55; g.add(s); s.add(kit.at(ball(kit, 0.55, F.m('sand')), 0, 0, 0)); for (let i = 0; i < 6; i++) { const p = ball(kit, 0.09, F.m(i % 2 ? 'stone' : 'clay')); p.position.set(Math.sin(i * 2.3) * 0.5, Math.cos(i * 1.7) * 0.5, Math.sin(i) * 0.25); s.add(p); } return g; } });
export const PROPS = [sunOrb, canopicJar, sandCube, scarabBall];
