// fern items: amber coins, idols (open stone-face doors), Thunderfern token, carry props (dino egg, food, boulder).
import * as THREE from 'three';
import { defineProp } from '../../systems/api.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { collection as sharedCollection } from '../../core/Collection.js';
import { sensorCyl } from '../../collision/shapes.js';
import { FERN, F_, frond } from './models.js';
import { fernState } from './pecking.js';

const spinWrap = (kit, obj, y = 0.5) => { const s = kit.group(obj); s.name = 'spin'; s.position.y = y; return kit.group(s); };
const pickup = (id, label, description, o) => ({ id, category: 'items', label, description, size: o.size ?? [0.8, 1, 0.8], scaleMode: 'none', tier: o.tier ?? 0, tags: ['fern', ...(o.tags || [])], props: o.props ?? {},
  buildMesh: o.buildMesh, colliders: () => [sensorCyl(o.r ?? 0.5, o.h ?? 1)], create: o.create });

// ------------------------------------------------------------------ amber coin (1) / amber gem (5)
function amberMesh(kit, r, big) {
  const g = kit.group();
  const gem = kit.mesh(new THREE.OctahedronGeometry(r, 0), FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.35, transparent: true, opacity: 0.92 }); gem.scale.set(0.8, 1.2, 0.5); g.add(gem);
  const bug = kit.sphere(r * 0.22, FERN.tar); bug.position.set(0, -r * 0.2, 0); g.add(bug);
  if (big) for (const sx of [-1, 1]) { const w = kit.box(r * 0.5, 0.03, r * 0.2, 0xffe6a0); w.position.set(sx * r * 0.3, 0, 0); g.add(w); }
  return g;
}
class AmberCoin extends Collectible {
  constructor(part, ctx, n) { super(part, ctx, { spinRate: 3, radius: 0.5, centerY: 0.5 }); this.n = n; }
  onCollect(ctx) { try { ctx.game?.addCoins?.(this.n); } catch (e) {} const p = toWorld(this, 0, 0.5, 0); sound(ctx, 'coin', { pos: p, pitch: this.n > 1 ? 0.8 : 1.1 }); burst(ctx, 'sparkle', p, { count: this.n > 1 ? 16 : 8, color: FERN.amber }); }
}
export const amberCoin = pickup('fern_amber_coin', 'Amber Coin', 'Coin of golden amber with a tiny bug inside (+1 coin)', { tags: ['coin'], buildMesh: (part, kit) => spinWrap(kit, amberMesh(kit, 0.32, false)), create: (p, c) => new AmberCoin(p, c, 1) });
export const amberGem = pickup('fern_amber_gem', 'Big Amber', 'Chunky amber gem worth 5 coins', { size: [1.2, 1.5, 1.2], r: 0.7, h: 1.5, tags: ['coin'], buildMesh: (part, kit) => spinWrap(kit, amberMesh(kit, 0.55, true), 0.75), create: (p, c) => new AmberCoin(p, c, 5) });

// ------------------------------------------------------------------ idol (counts toward fern_stone_face_door)
function idolMesh(kit) {
  const g = kit.group();
  const base = kit.roundedBox(0.4, 0.12, 0.4, 0.04, FERN.stoneDark); base.position.y = -0.45; g.add(base);
  const body = kit.roundedBox(0.36, 0.5, 0.3, 0.1, 0xf2c14a, { emissive: 0x7a5010, emissiveIntensity: 0.4 }); body.position.y = -0.33; g.add(body);
  const head = kit.sphere(0.22, 0xf2c14a, { emissive: 0x7a5010, emissiveIntensity: 0.4 }); head.scale.set(1.15, 1, 1); head.position.y = 0.1; g.add(head);
  for (const sx of [-1, 1]) { const e = kit.box(0.08, 0.05, 0.04, FERN.lava, { emissive: FERN.lava }); e.position.set(sx * 0.08, 0.3, 0.2); g.add(e); const ear = kit.cyl(0.07, 0.07, 0.05, FERN.jungle, 8); ear.rotation.z = Math.PI / 2; ear.position.set(sx * 0.27, 0.3, 0); g.add(ear); }
  const m = kit.box(0.16, 0.04, 0.04, FERN.clayDark); m.position.set(0, 0.17, 0.21); g.add(m);
  return g;
}
class Idol extends Collectible {
  onCollect(ctx) {
    const s = fernState(ctx); s.idols++;
    const p = toWorld(this, 0, 0.5, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 20, color: 0xf2c14a }); burst(ctx, 'ring', p, { color: 0xf2c14a, size: 1.4 });
    try { ctx.events?.emit('fernIdol', { count: s.idols }); ctx.game?.toast?.(`Golden idol! (${s.idols})`); ctx.objectives?.report?.('collect', { tag: 'idol' }); } catch (e) {}
  }
}
export const idol = pickup('fern_idol', 'Golden Idol', 'Temple idol: collect enough to open a Stone Face Door', { size: [0.8, 1.3, 0.8], h: 1.3, tags: ['idol', 'key'], props: { pop: { type: 'bool', label: 'Pop up', default: false } }, buildMesh: (part, kit) => spinWrap(kit, idolMesh(kit), 0.7), create: (p, c) => new Idol(p, c, { spinRate: 2, radius: 0.55, centerY: 0.6 }) });

// ------------------------------------------------------------------ Thunderfern token (collection)
function tokenMesh(kit) {
  const g = kit.group();
  const disc = kit.cyl(0.42, 0.42, 0.12, FERN.jungle, 20); disc.rotation.x = Math.PI / 2; disc.position.set(0, 0, -0.06); g.add(disc);
  const rim = kit.torus(0.4, 0.05, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.4 }); rim.position.y = -0.45; const rw = kit.group(rim); g.add(rw);
  const leaf = kit.blob(0.12, FERN.lime, undefined, 1, 0.3, 2.2); leaf.rotation.x = Math.PI / 2; leaf.position.set(0, -0.2, 0.08); g.add(leaf);
  const fp = kit.cone(0.06, 0.18, FERN.bone, 5); fp.position.set(-0.13, 0.05, 0.08); fp.rotation.z = 0.6; g.add(fp); const fp2 = fp.clone(); fp2.position.x = 0.13; fp2.rotation.z = -0.6; g.add(fp2); const fp3 = fp.clone(); fp3.position.set(0, 0.12, 0.08); fp3.rotation.z = 0; g.add(fp3);
  return g;
}
class Token extends Collectible {
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.6, 0);
    let n = 0;
    try {
      const c = ctx.collection;
      if (c?.addToken) n = c.addToken('fern');
      else if (c?.addTokens) n = c.addTokens('fern', 1);
      else n = sharedCollection().addTokens('fern', 1);
    } catch (e) { console.warn('[fern_token]', e); }
    sound(ctx, 'star', { pos: p }); burst(ctx, 'confetti', p, { count: 24 }); burst(ctx, 'ring', p, { color: FERN.jungle, size: 1.6 });
    try { ctx.game?.toast?.(`Thunderfern token!${typeof n === 'number' && n ? ` (${n})` : ''}`); ctx.objectives?.report?.('collect', { tag: 'token' }); } catch (e) {}
  }
}
export const token = pickup('fern_token', 'Thunderfern Token', 'Franchise token: collect them to unlock more Thunderfern Valley toys', { size: [1, 1.4, 1], h: 1.4, r: 0.6, tags: ['token', 'unlock'], buildMesh: (part, kit) => { const g = spinWrap(kit, tokenMesh(kit), 0.75); const h = kit.sparkleRing(0.5, FERN.amber); h.position.y = 0.05; g.add(h); return g; }, create: (p, c) => new Token(p, c, { spinRate: 2.2, radius: 0.6, centerY: 0.7 }) });

// ------------------------------------------------------------------ carry props
export const dinoEgg = defineProp({ id: 'fern_dino_egg', franchise: 'fern', label: 'Dino Egg', category: 'items', description: 'Speckled egg: carry it to a Nest (or an Incubator to hatch a pal). Egg Thieves love these',
  radius: 0.35, height: 0.85, mass: 1.2, bounce: 0.25, shape: 'oval', carry: 'overhead', kickable: false, throwSpeed: 9, tags: ['egg', 'carry'],
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.42; const e = kit.blob(0.35, 0xf6efd8, undefined, 0.85, 1.2, 0.85); e.position.y = -0.42; spin.add(e); for (const [x, y, z, c] of [[0.2, 0.1, 0.17, FERN.clay], [-0.15, -0.05, 0.22, FERN.jungle], [0.05, 0.25, -0.25, FERN.clay], [-0.25, 0.15, -0.05, FERN.jungle], [0.25, -0.2, -0.1, FERN.clay]]) { const s = kit.sphere(0.06, c); s.scale.set(1, 1, 0.4); s.position.set(x, y - 0.06, z); s.lookAt(0, 0, 0); spin.add(s); } return kit.group(spin); } });
export const meat = defineProp({ id: 'fern_meat', franchise: 'fern', label: 'Meat Haunch', category: 'items', description: 'Food for meat-eaters (Nippers, Sabre Cubs...): throw it near one to distract and tame it',
  radius: 0.3, height: 0.5, mass: 0.8, bounce: 0.3, shape: 'box', carry: 'hand', throwSpeed: 13, tags: ['food', 'tame'],
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.25; const m = kit.blob(0.25, 0xc2483a, undefined, 1.1, 0.9, 1.3); m.position.set(0, -0.22, 0.05); spin.add(m); const fat = kit.blob(0.2, 0xffd0c0, undefined, 1, 0.5, 1); fat.position.set(0, 0.04, 0.05); spin.add(fat); const b = kit.cyl(0.06, 0.06, 0.5, FERN.bone, 8); b.rotation.x = Math.PI / 2; b.position.set(0, -0.05, -0.15); spin.add(b); for (const sx of [-1, 1]) { const k = kit.sphere(0.08, FERN.bone); k.position.set(sx * 0.06, -0.1, -0.42); spin.add(k); } return kit.group(spin); } });
export const melon = defineProp({ id: 'fern_melon', franchise: 'fern', label: 'Jungle Melon', category: 'items', description: 'Food for plant-eaters (Bonk-heads, Ankylos...): throw it near one to calm and tame it',
  radius: 0.35, mass: 1, bounce: 0.35, shape: 'ball', carry: 'overhead', throwSpeed: 12, tags: ['food', 'tame', 'fruit'],
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.35; const m = kit.sphere(0.35, FERN.leaf); m.position.y = -0.35; spin.add(m); for (let i = 0; i < 4; i++) { const s = kit.torus(0.34, 0.025, FERN.dark); s.rotation.y = (i / 4) * Math.PI; s.position.y = -0.37; spin.add(s); } const st = kit.cyl(0.03, 0.03, 0.12, FERN.mud, 5); st.position.y = 0.3; spin.add(st); return kit.group(spin); } });
export const fernBundle = defineProp({ id: 'fern_fern_bundle', franchise: 'fern', label: 'Fern Bundle', category: 'items', description: 'Tasty bundle of fronds for plant-eaters',
  radius: 0.3, height: 0.5, mass: 0.4, bounce: 0.1, shape: 'box', carry: 'hand', throwSpeed: 12, tags: ['food', 'tame'],
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.05; const f = frond(kit, 0.6, FERN.leaf, 6); f.position.y = -0.05; spin.add(f); const tie = kit.cyl(0.08, 0.08, 0.12, FERN.clay, 8); tie.position.y = 0; spin.add(tie); return kit.group(spin); } });
export const boulder = defineProp({ id: 'fern_boulder', franchise: 'fern', label: 'Round Boulder', category: 'items', description: 'Heavy stone ball: roll it, throw it, plug vents, flip Ankylos and feed Quicksand Maws',
  radius: 0.55, mass: 4, bounce: 0.2, shape: 'ball', carry: 'overhead', kickable: true, throwSpeed: 8, hit: { kind: 'ball', damage: 2 }, tags: ['boulder', 'rock'],
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.55; const b = kit.blob(0.55, FERN.stone, undefined, 1, 0.96, 1); b.position.y = -0.53; spin.add(b); for (const [x, y, z] of [[0.3, 0.15, 0.35], [-0.35, -0.1, 0.25], [0.05, 0.35, -0.35], [-0.2, -0.3, -0.3]]) { const c = kit.sphere(0.12, FERN.stoneDark); c.position.set(x, y - 0.12, z); spin.add(c); } const moss = kit.blob(0.3, FERN.moss, undefined, 1, 0.3, 1); moss.position.set(0, 0.4, 0); spin.add(moss); return kit.group(spin); } });
export const tarBombProp = defineProp({ id: 'fern_tar_bomb_pot', franchise: 'fern', label: 'Tar Pot', category: 'items', description: 'Clay pot of tar: throw it to splat a sticky puddle',
  radius: 0.3, height: 0.55, mass: 0.8, bounce: 0.1, shape: 'box', carry: 'hand', throwSpeed: 13, hit: { kind: 'blunt', damage: 1 }, tags: ['tar', 'throw'],
  onImpact: (prop, hit, ctx) => { if (hit.speed < 5 || prop._splat) return; prop._splat = true; try { ctx.spawn?.('fern_tar_puddle', { pos: [prop.pos.x, prop.pos.y, prop.pos.z] }); ctx.particles?.burst('splash', prop.pos.clone(), { count: 12, color: FERN.tar }); ctx.despawn(prop); } catch (e) {} },
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.28; const p = kit.blob(0.28, FERN.clay, undefined, 1, 0.9, 1); p.position.y = -0.28; spin.add(p); const n = kit.cyl(0.13, 0.16, 0.12, FERN.clayDark, 10); n.position.y = 0.18; spin.add(n); const t = kit.sphere(0.1, FERN.tar); t.position.y = 0.22; spin.add(t); return kit.group(spin); } });

export const itemDefs = [amberCoin, amberGem, idol, token, dinoEgg, meat, melon, fernBundle, boulder, tarBombProp];
