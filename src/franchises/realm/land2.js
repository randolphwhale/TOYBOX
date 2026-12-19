// realm Wave 4B land: the universal shapes pack in four Emberhold styles (registered soils) + signature land / decor for the two
// signature genres: the DUNGEON (flagstone floor, dungeon wall, pillar, vaulted arch, barred cell, stair down, chandelier, bones)
// and the SIEGE (curtain-wall corner, gatehouse, palisade, wall-walk, earthwork), plus great-hall dressing (bookshelf, armour
// stand, feast table, hearth). Soils (kit.registerSoil, lazily on the first realm build, idempotent):
//   realm_keepstone   pale castle ashlar                       (default of every realm_shape_*)
//   realm_cobble      cobbled courtyard over brown earth
//   realm_flagstone   dark dungeon flagstones over damp stone
//   realm_meadow      tourney-field grass over earth
import { box, cyl, oneWay, ramp, surface } from '../../collision/shapes.js';
import { makeShapeDefs } from '../../terrain/shapes.js';
import { C } from './common.js';

let soils = false;
export function realmSoils(kit) {
  if (soils || !kit?.registerSoil) return; soils = true;
  kit.registerSoil('realm_keepstone', { label: 'Keep stone', top: ['stone', 0xcfc4a8], side: ['brick', 0xbfb49a], sideTile: 2, vTile: 2 });
  kit.registerSoil('realm_cobble', { label: 'Cobbles', top: ['stone', 0xa89a82], side: ['strata', 0x7a5e40], sideTile: 2, vTile: 2 });
  kit.registerSoil('realm_flagstone', { label: 'Dungeon flagstone', top: ['checker', 0x6e6a66], side: ['stone', 0x55504a], sideTile: 2, vTile: 2 });
  kit.registerSoil('realm_meadow', { label: 'Tourney meadow', top: ['dots', 0x6cb04a], side: ['strata', 0x7a5e40], sideTile: 2, vTile: 2 });
}
const withSoils = (d) => { const b = d.buildMesh; d.buildMesh = (part, kit) => { realmSoils(kit); return b(part, kit); }; return d; };
const STYLES = ['realm_keepstone', 'realm_cobble', 'realm_flagstone', 'realm_meadow', 'castle', 'stone', 'grass', 'dirt'];
export const SHAPES = makeShapeDefs({ prefix: 'realm_shape_', style: 'realm_keepstone', styles: STYLES, franchise: 'realm' }).map((d) => { d.tags = [...d.tags, 'realm', 'castle', 'medieval']; return withSoils(d); });

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => withSoils({
  id, category: 'land', franchise: 'realm', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0, tags: ['scenery', 'realm', 'signature', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders,
});
const S = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const glow = (kit, c, k = 0.9) => kit.mat(c, { emissive: c, emissiveIntensity: k });
const flame = (kit, s = 1) => { const g = kit.group(); g.userData.passable = 'flame'; g.add(at(kit.cone(0.1 * s, 0.3 * s, glow(kit, C.flame, 1.2), 6), 0, 0, 0)); g.add(at(kit.cone(0.06 * s, 0.18 * s, glow(kit, 0xfff2b0, 1.4), 6), 0, 0.02 * s, 0)); return g; };

// 1. Dungeon floor
const dFloor = sc('realm_dungeon_floor', 'Dungeon Floor', 'A slab of dark, worn flagstones with a drain grate: the ground of a dungeon room (stretch it to the room)', [10, 1, 10],
  (part, kit) => { const g = kit.group(); g.add(kit.landBlock(10, 1, 10, 'realm_flagstone', { scale: S(part) }));
    const gr = kit.box(1, 0.04, 1, 0x2b2830); gr.position.set(3, 1.0, -3); g.add(gr); for (let i = 0; i < 4; i++) g.add(at(kit.box(0.08, 0.05, 1, C.steelDark), 2.62 + i * 0.25, 1.01, -3)); return g; },
  () => [box(10, 1, 10)], { scaleMode: 'xyz', tags: ['floor', 'ground', 'dungeon'] });
// 2. Dungeon wall
const dWall = sc('realm_dungeon_wall', 'Dungeon Wall', 'A thick wall of damp dark stone with an iron ring and a dripping moss streak: the walls of a dungeon room', [6, 4, 1],
  (part, kit) => { const g = kit.group(); g.add(kit.landBlock(6, 4, 1, 'realm_flagstone', { scale: S(part) }));
    const r = kit.torus(0.18, 0.04, C.steelDark); r.position.set(-1.5, 2.2, 0.55); g.add(r); g.add(at(kit.box(0.5, 1.6, 0.04, C.moss), 1.6, 2.2, 0.52)); return g; },
  () => [box(6, 4, 1)], { scaleMode: 'xyz', tags: ['wall', 'dungeon'] });
// 3. Dungeon pillar
const dPillar = sc('realm_dungeon_pillar', 'Dungeon Pillar', 'A squat stone pillar with a carved capital and a chained torch bracket', [1.4, 4, 1.4],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(1.4, 0.4, 1.4, C.stoneDark), 0, 0, 0)); g.add(at(kit.cyl(0.5, 0.55, 3.2, C.mortar, 10), 0, 0.4, 0)); g.add(at(kit.box(1.4, 0.4, 1.4, C.stoneDark), 0, 3.6, 0));
    g.add(at(kit.cyl(0.05, 0.08, 0.4, C.steelDark, 6), 0, 2.4, 0.62)); g.add(at(flame(kit), 0, 2.62, 0.62)); return g; },
  () => [box(1.4, 4, 1.4)], { tags: ['pillar', 'column', 'dungeon', 'torch'] });
// 4. Vaulted arch
const vArch = sc('realm_vaulted_arch', 'Vaulted Arch', 'A ribbed stone archway with a keystone: a doorway between dungeon rooms or the nave of a great hall', [5, 5, 1.2],
  (part, kit) => { const g = kit.group(); g.add(kit.archX(5, 5, 1.2, 1, kit.soilInfo('realm_keepstone').side)); g.add(at(kit.box(0.7, 0.9, 1.3, C.gold), 0, 4.3, 0)); return g; },
  () => [surface(5, 5, 1.2, u => Math.cos(u * Math.PI / 2), [0, 0, 0], {}, u => Math.max(0, Math.cos(u * Math.PI / 2) - 0.2)), box(0.7, 0.9, 1.3, [0, 4.3, 0])], { tags: ['arch', 'doorway', 'dungeon', 'hall'] });
// 5. Barred cell
const cell = sc('realm_barred_cell', 'Barred Cell', 'A dungeon cell front of thick iron bars with a locked hatch: see in, but not walk in (a Mage Robe blink passes iron bars)', [4, 3.2, 0.4],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(4, 0.3, 0.4, C.steelDark), 0, 0, 0)); g.add(at(kit.box(4, 0.3, 0.4, C.steelDark), 0, 2.9, 0));
    for (let i = 0; i < 11; i++) g.add(at(kit.cyl(0.05, 0.05, 2.6, C.steelDark, 6), -1.8 + i * 0.36, 0.3, 0)); g.add(at(kit.box(0.3, 0.4, 0.2, C.gold), 0.9, 1.3, 0.12)); return g; },
  () => [box(4, 3.2, 0.4, [0, 0, 0], { grate: true, thinGap: true })], { tags: ['bars', 'cell', 'prison', 'dungeon', 'grate'] });
// 6. Stair down
const stairDown = sc('realm_dungeon_descent', 'Dungeon Stairwell', 'A stone stair dropping into a dark stairwell under an arch: the way down to the next dungeon floor (use it as a warp entrance)', [3, 3.5, 4],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(3, 0.3, 4, C.stoneDark), 0, 0, 0)); g.add(at(kit.box(2.2, 0.02, 3, 0x0e0c12), 0, 0.31, 0));
    for (let i = 0; i < 5; i++) g.add(at(kit.box(2.2, 0.05, 0.4, C.mortar), 0, 0.32, -1.2 + i * 0.6)); g.add(kit.archX(3, 3.5, 0.6, 0.4, kit.soilInfo('realm_flagstone').side)); return g; },
  () => [box(3, 0.3, 4), box(0.4, 3.5, 0.6, [-1.3, 0, 0]), box(0.4, 3.5, 0.6, [1.3, 0, 0])], { tags: ['stairwell', 'down', 'dungeon', 'entrance', 'warp'] });
// 7. Chandelier (hangs from a ceiling)
const chand = sc('realm_chandelier', 'Iron Chandelier', 'A cartwheel chandelier of iron and candles hanging on a chain: lights a hall or a dungeon room', [2.4, 3, 2.4],
  (part, kit) => { const g = kit.group(); g.add(at(kit.cyl(0.03, 0.03, 2, C.steelDark, 5), 0, 1, 0)); const w = kit.torus(1.1, 0.06, C.steelDark); w.geometry.translate(0, -1.16, 0); w.rotation.x = Math.PI / 2; w.position.y = 0.2; g.add(w);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(at(kit.cyl(0.07, 0.07, 0.25, C.cream, 6), Math.cos(a) * 1.1, 0.26, Math.sin(a) * 1.1)); g.add(at(flame(kit, 0.6), Math.cos(a) * 1.1, 0.53, Math.sin(a) * 1.1)); } g.userData.fitSolids = 'replace'; return g; },
  () => [], { tags: ['light', 'candles', 'hall', 'decor', 'ceiling'] });
// 8. Bone pile
const bones = sc('realm_bone_pile', 'Bone Pile', 'A heap of old bones, a dented helm and a rusty sword: dungeon dressing', [1.8, 0.7, 1.4],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 7; i++) g.add(at(kit.cyl(0.05, 0.05, 0.7, C.bone, 5), -0.6 + i * 0.2, 0.1 + (i % 3) * 0.08, (i % 2) * 0.3 - 0.15, 0, i * 0.9, Math.PI / 2));
    g.add(at(kit.sphere(0.2, C.bone), 0.3, 0.2, 0.1)); g.add(at(kit.cyl(0.22, 0.25, 0.3, C.steelDark, 8), -0.4, 0.05, 0.3, 0.6)); g.add(at(kit.box(0.08, 0.04, 1.0, C.steelDark), 0.1, 0.05, -0.4, 0, 0.7)); g.userData.fitSolids = 'replace'; return g; },
  () => [], { tags: ['bones', 'dungeon', 'decor'] });
// 9. Curtain wall corner
const corner = sc('realm_curtain_corner', 'Curtain Wall Corner', 'An L-shaped corner of the outer curtain wall with crenels and a walkway on top: join two Crenel Walls round a bastion', [5, 6, 5],
  (part, kit) => { const g = kit.group(); g.add(at(kit.landBlock(5, 6, 1.6, 'realm_keepstone', { scale: [1, 1, 1] }), 0, 0, -1.7)); g.add(at(kit.landBlock(1.6, 5.98, 3.36, 'realm_keepstone', { scale: [1, 1, 1] }), -1.7, 0, 0.82));
    for (let i = 0; i < 4; i++) { g.add(at(kit.box(0.6, 0.7, 0.4, C.stone), -2 + i * 1.3, 6, -2.4)); if (i) g.add(at(kit.box(0.4, 0.7, 0.6, C.stone), -2.4, 5.98, -2 + i * 1.3)); } return g; },
  () => [box(5, 6, 1.6, [0, 0, -1.7]), box(1.6, 6, 3.36, [-1.7, 0, 0.82])], { tags: ['wall', 'castle', 'corner', 'siege', 'battlement'] });
// 10. Gatehouse
const gatehouse = sc('realm_gatehouse', 'Gatehouse', 'Twin round towers over a gate passage with a murder-hole ledge: the front of a fort under siege (put a Fort Wall or Gate Winch in the passage)', [10, 8, 4],
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { g.add(at(kit.cyl(1.8, 2, 8, C.stone, 14), sx * 3.4, 0, 0)); g.add(at(kit.cone(2.2, 2.2, C.red, 14), sx * 3.4, 8, 0)); }
    g.add(at(kit.box(5, 2.4, 4, C.stone), 0, 5.6, 0)); for (let i = 0; i < 5; i++) g.add(at(kit.box(0.6, 0.6, 0.5, C.stone), -2 + i, 8, 1.8)); g.add(at(kit.box(1.2, 1.6, 0.06, C.purple), 0, 6, 2.03)); g.add(at(kit.box(0.5, 0.5, 0.07, C.gold), 0, 6.2, 2.05)); g.userData.fitSolids = 'replace'; return g; },
  () => [cyl(1.8, 8, [-3.4, 0, 0]), cyl(1.8, 8, [3.4, 0, 0]), box(5, 2.4, 4, [0, 5.6, 0])], { tags: ['gate', 'castle', 'siege', 'tower', 'fort'] });
// 11. Palisade
const palisade = sc('realm_palisade', 'Palisade', 'A wall of sharpened logs lashed together: the outer ring of a frontier fort (a Fort Wall with the palisade look can be burned and broken)', [6, 3.2, 0.6],
  (part, kit) => { const g = kit.group(); const n = 12; for (let i = 0; i < n; i++) { const x = -2.75 + i * 0.5; g.add(at(kit.cyl(0.24, 0.26, 2.8 - (i % 3) * 0.1, C.wood, 7), x, 0, 0)); g.add(at(kit.cone(0.24, 0.4, C.woodDark, 7), x, 2.8 - (i % 3) * 0.1, 0)); }
    for (const y of [0.7, 2.0]) g.add(at(kit.box(6, 0.12, 0.08, C.leather), 0, y, 0.27)); return g; },
  () => [box(6, 3.2, 0.6)], { tags: ['wall', 'wood', 'fort', 'siege', 'logs'] });
// 12. Wall-walk
const wallWalk = sc('realm_wall_walk', 'Wall-Walk', 'A timber walkway on brackets with a crenellated parapet: the defenders\' run along the top of a wall. Jump up through it from below', [6, 1, 2],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(6, 0.25, 2, C.wood), 0, 0.75, 0)); for (const x of [-2.5, 0, 2.5]) g.add(at(kit.box(0.2, 0.75, 0.2, C.woodDark), x, 0, -0.8));
    for (let i = 0; i < 5; i++) g.add(at(kit.box(0.7, 0.9, 0.3, C.stone), -2.4 + i * 1.2, 1, 0.85)); return g; },
  () => [oneWay(6, 0.25, 2, [0, 0.75, 0]), ...[-2.5, 0, 2.5].map(x => box(0.2, 0.75, 0.2, [x, 0, -0.8])), ...Array.from({length: 5}, (_, i) => box(0.7, 0.9, 0.3, [-2.4 + 1.2 * i, 1, 0.85]))], { scaleMode: 'xyz', tags: ['walkway', 'battlement', 'siege', 'platform'] });
// 13. Earthwork
const earthwork = sc('realm_earthwork', 'Earthwork Rampart', 'A sloped bank of packed earth and stakes before a wall: slows attackers, a ramp for defenders', [6, 2, 4],
  (part, kit) => { const g = kit.group(); const w = kit.wedge ? kit.wedge(6, 2, 4, 0x7a5e40) : kit.box(6, 2, 4, 0x7a5e40); g.add(w);
    for (let i = 0; i < 6; i++) g.add(at(kit.cone(0.1, 1.2, C.woodDark, 5), -2.5 + i, 0.6, 1.4, 0.9)); return g; },
  () => [ramp(6, 2, 4)], { tags: ['ramp', 'earth', 'siege', 'stakes'] });
// 14. Bookshelf
const bookshelf = sc('realm_bookshelf', 'Wizard\'s Bookshelf', 'A tall shelf of spellbooks, scrolls and a skull candle: the wizard\'s tower or the castle library', [2.4, 3, 0.7],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(2.4, 3, 0.1, C.woodDark), 0, 0, -0.3)); for (const sx of [-1, 1]) g.add(at(kit.box(0.1, 3, 0.7, C.woodDark), sx * 1.15, 0, 0));
    const cols = [C.red, C.purple, C.green, C.gold, C.night, C.steel]; for (let s = 0; s < 4; s++) { g.add(at(kit.box(2.3, 0.08, 0.7, C.wood), 0, 0.1 + s * 0.72, 0)); for (let b = 0; b < 8; b++) g.add(at(kit.box(0.22, 0.5 - ((b + s) % 3) * 0.06, 0.5, cols[(b * 3 + s) % 6]), -0.9 + b * 0.25, 0.19 + s * 0.72, 0)); }
    g.add(at(kit.sphere(0.14, C.bone), 0.8, 2.95, 0)); g.add(at(flame(kit, 0.5), 0.8, 3.15, 0)); return g; },
  () => [box(2.4, 3, 0.7)], { tags: ['books', 'library', 'wizard', 'furniture', 'decor'] });
// 15. Armour stand
const armour = sc('realm_armour_stand', 'Armour Stand', 'A full suit of plate on a wooden stand: castle hall dressing (the Knight Suit Stand is the one you can wear)', [1, 2.4, 0.8],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(0.9, 0.12, 0.7, C.woodDark), 0, 0, 0)); g.add(at(kit.cyl(0.05, 0.05, 1.2, C.woodDark, 5), 0, 0.1, 0));
    g.add(at(kit.roundedBox(0.7, 0.8, 0.45, 0.12, C.steel), 0, 1.2, 0)); for (const sx of [-1, 1]) g.add(at(kit.sphere(0.18, C.steel), sx * 0.42, 1.85, 0)); g.add(at(kit.cyl(0.22, 0.24, 0.4, C.steel, 10), 0, 2.0, 0)); g.add(at(kit.box(0.3, 0.04, 0.05, C.night), 0, 2.2, 0.23)); g.add(at(kit.cone(0.06, 0.3, C.red, 6), 0, 2.4, 0)); return g; },
  () => [box(0.8, 2.4, 0.6)], { tags: ['armour', 'knight', 'hall', 'decor'] });
// 16. Feast table
const feast = sc('realm_feast_table', 'Feast Table', 'A long trestle table laid for a feast: roast fowl, goblets, bread and a candelabra. You can stand on it', [6, 1, 1.6],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(6, 0.15, 1.6, C.wood), 0, 0.85, 0)); for (const sx of [-1, 1]) g.add(at(kit.box(0.15, 0.85, 1.2, C.woodDark), sx * 2.6, 0, 0)); g.add(at(kit.box(6.02, 0.02, 0.6, C.red), 0, 1.0, 0));
    g.add(at(kit.blob(0.3, 0xc8803a, undefined, 1.3, 0.8, 1), -1.4, 1.0, 0)); for (let i = 0; i < 4; i++) g.add(at(kit.cyl(0.08, 0.05, 0.25, C.gold, 8), -2.2 + i * 1.4, 1.0, 0.5)); g.add(at(kit.blob(0.2, C.straw, undefined, 1.5, 0.7, 1), 1.2, 1.0, -0.3));
    g.add(at(kit.cyl(0.04, 0.08, 0.5, C.gold, 6), 0.3, 1.0, 0)); g.add(at(flame(kit, 0.5), 0.3, 1.52, 0)); return g; },
  () => [box(6, 1, 1.6)], { tags: ['table', 'feast', 'hall', 'furniture', 'platform'] });
// 17. Great hearth
const hearth = sc('realm_great_hearth', 'Great Hearth', 'A walk-in stone fireplace with a roaring fire, a spit and a crest above: the heart of a great hall (decor: the fire does not burn)', [4, 4, 1.4],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(4, 4, 0.5, C.stone), 0, 0, -0.45)); for (const sx of [-1, 1]) g.add(at(kit.box(0.6, 2.38, 1.36, C.stone), sx * 1.7, 0, 0.03)); g.add(at(kit.box(4.04, 0.4, 1.5, C.stoneDark), 0, 2.41, 0.01));
    g.add(at(kit.box(2.8, 0.1, 1, 0x1a1210), 0, 0.02, 0)); for (let i = 0; i < 3; i++) g.add(at(kit.cyl(0.12, 0.12, 1.4, C.woodDark, 6), -0.3 + i * 0.3, 0.15, 0, 0, i, Math.PI / 2)); g.add(at(flame(kit, 3), 0, 0.3, 0));
    g.add(at(kit.roundedBox(1, 1.1, 0.1, 0.1, C.red), 0, 3.0, -0.15)); g.add(at(kit.box(0.4, 0.4, 0.12, C.gold), 0, 3.3, -0.12)); return g; },
  () => [box(4, 4, 0.5, [0, 0, -0.45]), box(0.6, 2.4, 1.4, [-1.7, 0, 0]), box(0.6, 2.4, 1.4, [1.7, 0, 0]), box(4, 0.4, 1.5, [0, 2.4, 0])], { tags: ['fireplace', 'hall', 'fire', 'decor'] });

export const LAND2 = [dFloor, dWall, dPillar, vArch, cell, stairDown, chand, bones, corner, gatehouse, palisade, wallWalk, earthwork, bookshelf, armour, feast, hearth];
