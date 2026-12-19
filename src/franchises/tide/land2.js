// tide Wave 4B land: the universal shapes pack in four Brinebeard styles (registered soils) + signature land / decor for the
// three stacked layers of the bay: the SEABED (sand floor, coral shelves, arches, domes, sponge pillars, sea-cave tunnel,
// sunken hull, climbable kelp and anchor chain, glow anemones), the HARBOUR (stilt house, sea wall, T jetty, tidal flat,
// mangrove arch, lobster pots, amphorae) and the ships (fallen-mast bridge).
// Soils (kit.registerSoil, lazily on the first tide build, idempotent):
//   tide_sand     warm beach sand top, sandstone strata sides                 (default of every tide_shape_*)
//   tide_reef     coral-pink reef top over teal-blue rock                     (underwater ledges)
//   tide_deck     bleached deck planks                                         (piers, ships)
//   tide_seastone barnacled grey sea stone                                     (sea walls, caves)
import * as THREE from 'three';
import { surface, sphere, box, cyl, oneWay, climbVolume } from '../../collision/shapes.js';
import { makeShapeDefs } from '../../terrain/shapes.js';
import { T, C, ball, coralBranch, kelpStrand, shellFan, rockLump, barrel, anchor, rope, plankDeck } from './models.js';

let soils = false;
export function tideSoils(kit) {
  if (soils || !kit?.registerSoil) return; soils = true;
  kit.registerSoil('tide_sand', { label: 'Bay sand', top: ['checker', 0xf2d98d], side: ['strata', 0xe2c27a], sideTile: 2, vTile: 2 });
  kit.registerSoil('tide_reef', { label: 'Coral reef', top: ['dots', 0xff9f8a], side: ['stone', 0x3f8f9a], sideTile: 2, vTile: 2 });
  kit.registerSoil('tide_deck', { label: 'Deck planks', top: ['planks', 0xd8c9a8], side: ['planks', 0xa98a62] });
  kit.registerSoil('tide_seastone', { label: 'Sea stone', top: ['stone', 0xa7b2b6], side: ['strata', 0x7f8c92], sideTile: 2, vTile: 2 });
}
const withSoils = (d) => { const b = d.buildMesh; d.buildMesh = (part, kit) => { tideSoils(kit); return b(part, kit); }; return d; };
const STYLES = ['tide_sand', 'tide_reef', 'tide_deck', 'tide_seastone', 'sand', 'rock', 'wood', 'stone'];
export const SHAPES = makeShapeDefs({ prefix: 'tide_shape_', style: 'tide_sand', styles: STYLES, franchise: 'tide' }).map((d) => { d.tags = [...d.tags, 'tide', 'beach', 'sea']; return withSoils(d); });

// ------------------------------------------------------------------ signature land / decor
const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => withSoils({
  id, category: 'land', franchise: 'tide', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0, tags: ['scenery', 'tide', 'signature', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders, create: extra.create,
});
const S = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const glow = (kit, c, k = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: k });
const seeded = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

// 1. Seabed floor: a broad sand slab with ripples, shells and pebbles (scales to a whole sea floor; detail repeats by area)
const seabed = sc('tide_seabed_floor', 'Seabed Floor', 'A broad slab of rippled sea-floor sand with shells and pebbles: the ground of an underwater level (stretch it as wide as the sea)', [10, 1, 10],
  (part, kit) => { const g = kit.group(); const s = S(part); g.add(kit.landBlock(10, 1, 10, 'tide_sand', { scale: s }));
    const r = seeded(7); const n = Math.min(24, Math.max(4, Math.round(6 * Math.sqrt((s[0] || 1) * (s[2] || 1)))));
    for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 9, z = (r() - 0.5) * 9; const k = r(); const o = k < 0.4 ? shellFan(kit, 0.2, k < 0.2 ? C.shell : C.coral2) : k < 0.7 ? rockLump(kit, 0.18, C.rock) : ball(kit, 0.08, C.pearl); o.position.set(x, 1, z); o.scale.set(1 / (s[0] || 1), 1 / (s[1] || 1), 1 / (s[2] || 1)); g.add(o); }
    for (let i = 0; i < 5; i++) { const rp = kit.box(9.2, 0.03, 0.12, 0xe8cf86); rp.position.set(0, 1.0, -4 + i * 2); rp.castShadow = false; g.add(rp); }
    return g; },
  () => [box(10, 1, 10)], { scaleMode: 'xyz', tags: ['floor', 'ground', 'seabed', 'sand', 'underwater'] });
// 2. Coral shelf: a reef ledge with coral growing on its lip
const coralShelf = sc('tide_coral_shelf', 'Coral Shelf', 'A reef rock ledge crowned with branching coral along its edge: steps and platforms for an underwater climb', [5, 2, 3],
  (part, kit) => { const g = kit.group(); g.add(kit.landBlock(5, 2, 3, 'tide_reef', { scale: S(part) }));
    for (let i = 0; i < 4; i++) { const c = coralBranch(kit, 0.6 + (i % 2) * 0.3, i % 2 ? 'coral' : C.coral2, i + 1); c.position.set(-1.8 + i * 1.2, 2, 1.2); c.scale.set(...S(part).map(v=>1/Math.max(1,v))); g.add(c); }
    return g; },
  () => [box(5, 2, 3)], { scaleMode: 'xyz', tags: ['ledge', 'platform', 'reef', 'coral', 'underwater'] });
// 3. Coral arch
const coralArch = sc('tide_coral_arch', 'Coral Arch', 'A sweeping arch of pink reef coral: swim under it, or walk over its crown', [6, 4.5, 2],
  (part, kit) => { const g = kit.group(); const a = kit.archX(6, 4.5, 2, 1, kit.soilInfo('tide_reef').side); g.add(a);
    for (let i = 0; i < 5; i++) { const t = (i / 4) * Math.PI; const c = coralBranch(kit, 0.5, i % 2 ? 'coral' : 0xffd84a, i + 3); c.position.set(-Math.cos(t) * 2.5, Math.sin(t) * 4.1 + 0.3, 0.6); g.add(c); }
    return g; },
  () => [surface(6, 4.5, 2, u => Math.cos(u*Math.PI/2), [0, 0, 0], {},
    u => Math.max(0, Math.cos(u*Math.PI/2) - 1/4.5))], { tags: ['arch', 'gate', 'coral', 'underwater'] });
// 4. Brain-coral dome
const brainDome = sc('tide_brain_coral_dome', 'Brain Coral Dome', 'A great round dome of brain coral with winding grooves: a soft hill to stand on', [5, 2.5, 5],
  (part, kit) => { const g = kit.group(); g.add(kit.blob(2.5, 0xf2a86a, undefined, 1, 1, 1)); for (let i = 0; i < 7; i++) { const t = kit.torus(0.6 + i * 0.28, 0.05, 0xd8844a); t.rotation.x = Math.PI / 2; t.position.y = 2.5 - (i * 0.32) - (0.6 + i * 0.28) - 0.05 + 0.2; t.scale.set(1, 1, 1); g.add(t); } return g; },
  () => [cyl(2.2, 1.9), cyl(1.4, 2.5)], { tags: ['dome', 'hill', 'coral', 'underwater'] });
// 5. Tube sponge pillars (walkable tops)
const sponges = sc('tide_tube_sponge', 'Tube Sponge Pillars', 'Three hollow tube sponges of different heights: stand on their rims like stepping posts', [3, 4, 3],
  (part, kit) => { const g = kit.group(); for (const [x, z, h, c] of [[-0.8, 0, 2.4, 0xb86ad8], [0.7, 0.5, 3.6, 0xffd84a], [0.4, -0.9, 1.6, 0x5ac8d8]]) { const t = kit.cyl(0.5, 0.42, h, c, 14); t.position.set(x, 0, z); g.add(t); const hole = kit.cyl(0.32, 0.32, 0.04, 0x2a2340, 12); hole.position.set(x, h - 0.02, z); g.add(hole); } return g; },
  () => [cyl(0.5, 2.4, [-0.8, 0, 0]), cyl(0.5, 3.6, [0.7, 0, 0.5]), cyl(0.5, 1.6, [0.4, 0, -0.9])], { tags: ['pillar', 'posts', 'sponge', 'stepping stones', 'underwater'] });
// 6. Sea cave tunnel (walls + ceiling, open ends; stretch it along Z)
const caveTunnel = sc('tide_sea_cave_tunnel', 'Sea Cave Tunnel', 'A tunnel through barnacled sea stone with kelp hanging from its roof (stretch it for a longer tunnel: rock texture keeps its size)', [6, 5, 8],
  (part, kit) => { const g = kit.group(); const s = S(part); for (const sx of [-1, 1]) { const w = kit.landBlock(1.2, 4, 8, 'tide_seastone', { scale: s }); w.position.x = sx * 2.4; g.add(w); } /* walls stop under the roof (no coplanar overlap) */ const r = kit.landBlock(6, 1, 8, 'tide_seastone', { scale: s }); r.position.y = 4; g.add(r);
    const n = Math.min(6, Math.max(2, Math.round(3 * (s[2] || 1)))); for (let i = 0; i < n; i++) { const k = kelpStrand(kit, 1.2, C.kelpDark); k.rotation.x = Math.PI; k.position.set(((i * 0.618) % 1 - 0.5) * 3, 4, -3.5 + (7 * (i + 0.5)) / n); k.scale.set(1 / (s[0] || 1), 1 / (s[1] || 1), 1 / (s[2] || 1)); g.add(k); }
    return g; },
  () => [box(1.2, 4, 8, [-2.4, 0, 0]), box(1.2, 4, 8, [2.4, 0, 0]), box(6, 1, 8, [0, 4, 0])], { scaleMode: 'xyz', tags: ['cave', 'tunnel', 'rock', 'underwater', 'secret'] });
// 7. Sunken hull: half a wreck lying on its side, with a hole to swim through
const sunkenHull = sc('tide_sunken_hull', 'Sunken Hull', 'Half a wrecked ship lying in the sand, its broken deck a slanting floor and a hole in its side to swim through', [6, 4, 10],
  (part, kit) => {
    const g = kit.group();
    // A breach in both sides leaves a continuous swim lane under the tipped deck.
    const F = T(kit);
    for (const x of [-1.68, 2.38]) {
      const h = 2.8 + Math.tan(0.3)*(x - 0.4);
      for (const [z, length] of [[-2.45, 4.1], [3.45, 2.1]]) {
        const wall = F.panel(0.32, h, length, C.darkwood, 0.08);
        wall.position.set(x, 0, z); g.add(wall);
        for (const end of [-1, 1]) {
          const rib = F.panel(0.48, h, 0.22, C.plank2, 0.04);
          rib.position.set(x, 0, z + end * (length/2 - 0.11)); g.add(rib);
        }
      }
    }
    const deck = plankDeck(kit, 4.6, 9, 0.2, true); deck.position.set(0.4, 2.8, 0); deck.rotation.z = 0.3; g.add(deck);
    for (const z of [-4.37, 4.37]) {
      const end = kit.box(4, 2.8, 0.26, C.darkwood);
      end.position.set(1.2, -0.12, z); end.rotation.z = 0.3; g.add(end);
    }
    g.userData.fitSolids = 'replace';
    const mast = kit.cyl(0.18, 0.22, 6, C.darkwood, 8); mast.rotation.z = -1.1; mast.position.set(1, 2.8, 0.5); g.add(mast); return g; },
  () => [], { tags: ['wreck', 'ship', 'hull', 'sunken', 'underwater'] });
// 8. Broken-mast bridge
const mastBridge = sc('tide_mast_bridge', 'Broken Mast Bridge', 'A fallen mast lying across a gap, its yard and torn sail still attached: a narrow balance bridge', [2, 1.2, 10],
  (part, kit) => { const g = kit.group(); const m = kit.tiledCyl(0.4, 0.45, 10, kit.soilInfo('wood').side, { scale: [S(part)[0], S(part)[2], S(part)[1]], seg: 10 }); m.geometry.userData.worldUV = true; m.rotation.x = Math.PI / 2; m.position.set(0, 0.4, -5); g.add(m);
    const top = kit.tiledBox(0.5, 0.05, 9.8, kit.soilInfo('tide_deck').top, { scale: S(part) }); top.position.y = 0.82; g.add(top);
    const yard = kit.cyl(0.12, 0.12, 4, C.darkwood, 6); yard.rotation.z = Math.PI / 2 + 0.2; yard.position.set(2, 1, 2); g.add(yard); const sl = kit.box(1.8, 0.04, 1.4, C.sail); sl.position.set(-1.1, 0.37, 2.6); sl.rotation.z = 0.15; sl.userData.passable = 'sailcloth'; g.add(sl); g.userData.fitSolids = 'replace'; return g; },
  () => [], { scaleMode: 'xyz', tags: ['bridge', 'mast', 'balance', 'wreck'] });
// 9. Anchor chain (climbable)
const chainClimb = sc('tide_anchor_chain', 'Anchor Chain', 'A huge anchor chain rising from a half-buried anchor: grab on and climb it like a rope (stretch it taller)', [2, 8, 2],
  (part, kit) => { const g = kit.group(); const s = S(part); const n = Math.min(16, Math.max(4, Math.round(8 * (s[1] || 1) / 0.55))); for (let i = 0; i < n; i++) { const l = kit.torus(0.22, 0.07, C.iron); l.position.y = 1 + (i * (7 / n)) - 0.29; l.rotation.y = i % 2 ? Math.PI / 2 : 0; l.scale.y = (7 / n) * 1.05 / 0.58; g.add(l); } /* capped link count: long chains stretch their links */ const a = anchor(kit, 1.2, C.iron); a.rotation.z = 0.3; g.add(a); return g; },
  () => [climbVolume('rope', 0.6, 7.2, 0.6, [0, 0.8, 0]), box(1.6, 0.6, 0.6, [0, 0, 0])], { scaleMode: 'xyz', tags: ['climb', 'chain', 'anchor', 'vertical', 'underwater'] });
// 10. Kelp ladder (climbable stalk)
const kelpLadder = sc('tide_kelp_ladder', 'Kelp Ladder', 'A thick, tough kelp stalk with leaf rungs: climb it like a pole up to the surface (stretch it taller)', [1.2, 8, 1.2],
  (part, kit) => { const g = kit.group(); const s = S(part); g.add(kit.cyl(0.16, 0.22, 8, C.kelpDark, 8)); const n = Math.min(20, Math.max(3, Math.round(8 * (s[1] || 1) / 1.2))); for (let i = 0; i < n; i++) { const l = kit.blob(0.25, C.kelp, undefined, 2, 0.25, 0.8); l.position.set(0, 0.4 + (i * 7.6) / n, 0); l.rotation.y = i * 1.7; l.scale.y = 0.25 / (s[1] || 1); g.add(l); } const bulb = ball(kit, 0.3, 0x8ac85a); bulb.position.y = 7.9; g.add(bulb); return g; },
  () => [climbVolume('pole', 0.5, 8, 0.5), cyl(0.2, 8)], { scaleMode: 'xyz', tags: ['climb', 'kelp', 'pole', 'vertical', 'underwater'] });
// 11. Glow anemone (light in dark water)
const anemone = sc('tide_glow_anemone', 'Glow Anemone', 'A cluster of softly glowing anemones: lights dark trenches and marks a safe path', [1.4, 1, 1.4],
  (part, kit) => { const g = kit.group(); const r = seeded(3); for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 1, z = (r() - 0.5) * 1; const b = kit.cyl(0.14, 0.18, 0.4, 0xff7fb0, 8); b.position.set(x, 0, z); g.add(b); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const t = kit.cyl(0.03, 0.02, 0.35, glow(kit, i % 2 ? 0x7ff5e8 : 0xffb0e0, 1), 5); t.position.set(x + Math.sin(a) * 0.1, 0.4, z + Math.cos(a) * 0.1); t.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); t.castShadow = false; t.userData.passable = 'soft tentacles'; g.add(t); } } return g; },
  () => {
    const r = seeded(3);
    return Array.from({ length: 5 }, () => cyl(0.16, 0.4, [r() - 0.5, 0, r() - 0.5]));
  }, { tags: ['light', 'glow', 'anemone', 'decor', 'underwater'] });
// 12. Stilt house
const stiltHouse = sc('tide_stilt_house', 'Stilt House', 'A fisher\'s shack on tall stilts over the water, with a porch deck, a ladder up and nets drying on the rail', [5, 7, 5],
  (part, kit) => { const g = kit.group(); for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const p = kit.cyl(0.18, 0.22, 3, C.darkwood, 8); p.position.set(x, 0, z); g.add(p); }
    const deck = plankDeck(kit, 5, 5, 0.25, true); deck.position.y = 3; g.add(deck);
    const hut = kit.roundedBox(3.4, 2.4, 3, 0.08, 0xe8dcc2); hut.position.set(0, 3.25, -0.6); g.add(hut);
    const roof = kit.cone(2.9, 1.6, C.stripe, 4); roof.rotation.y = Math.PI / 4; roof.position.set(0, 5.65, -0.6); g.add(roof);
    const door = kit.box(0.9, 1.6, 0.06, C.darkwood); door.position.set(0, 3.25, 0.92); g.add(door); const win = kit.cyl(0.32, 0.32, 0.08, 0x9ff5ff, 14); win.rotation.x = Math.PI / 2; win.position.set(1.1, 4.4, 0.92); g.add(win);
    for (let i = 0; i < 6; i++) { const r = rope(kit, 0.5, 0.03); r.position.set(-2.3, 2.4 + i * 0.5, 2.3); r.rotation.z = Math.PI / 2; g.add(r); }
    const rail = kit.box(5, 0.08, 0.08, C.darkwood); rail.position.set(0, 4, 2.45); g.add(rail); const net = kit.box(2.4, 0.8, 0.04, kit.mat(C.rope, { transparent: true, opacity: 0.7 })); net.position.set(0.8, 3.3, 2.5); g.add(net); return g; },
  () => [box(5, 0.25, 5, [0, 3, 0]), box(3.4, 2.4, 3, [0, 3.25, -0.6]), climbVolume('ladder', 0.8, 3.2, 0.4, [-2.3, 0, 2.3]), cyl(0.22, 3, [-2, 0, -2]), cyl(0.22, 3, [2, 0, -2]), cyl(0.22, 3, [-2, 0, 2]), cyl(0.22, 3, [2, 0, 2])], { tags: ['house', 'building', 'stilts', 'harbour', 'village', 'climb'] });
// 13. Sea wall with bollards
const seaWall = sc('tide_sea_wall', 'Sea Wall', 'A stone harbour wall with iron bollards on top (stretch it: more bollards, never fatter ones)', [8, 3, 2],
  (part, kit) => { const g = kit.group(); g.add(kit.landBlock(8, 3, 2, 'tide_seastone', { scale: S(part) }));
    g.add(kit.repeatAlong((i) => { const b = kit.group(); const c = kit.cyl(0.2, 0.25, 0.5, C.ironDark, 10); b.add(c); const cap = kit.cyl(0.28, 0.28, 0.08, C.iron, 10); cap.position.y = 0.5; b.add(cap); if (i % 2 === 0) { const r = kit.torus(0.25, 0.05, C.rope); r.rotation.x = Math.PI / 2; r.position.y = 0.05; b.add(r); } b.position.y = 3; return b; }, 8, 2.6, { axis: 'x', scale: S(part).map(v=>Math.max(1,v)), from: -3.4 }));
    return g; },
  () => [box(8, 3, 2)], { scaleMode: 'xyz', tags: ['wall', 'harbour', 'stone', 'quay'] });
// 14. T jetty
const jettyT = sc('tide_jetty_t', 'T Jetty', 'A plank jetty that ends in a cross-piece: a mooring head for boats, with a bell post', [8, 2, 12],
  (part, kit) => { const g = kit.group(); const a = plankDeck(kit, 2.4, 10, 0.25, true); a.position.set(0, 1.75, -1); g.add(a); const b = plankDeck(kit, 8, 2.4, 0.25, false); b.position.set(0, 1.75, 4.8); g.add(b);
    for (const [x, z] of [[-1.1, -5.8], [1.1, -5.8], [-1.1, -1], [1.1, -1], [-1.1, 3.6], [1.1, 3.6], [-3.8, 5.8], [3.8, 5.8], [-3.8, 3.8], [3.8, 3.8]]) { const p = kit.cyl(0.15, 0.18, 2.1, C.darkwood, 8); p.position.set(x, 0, z); g.add(p); }
    const post = kit.cyl(0.08, 0.08, 1.6, C.darkwood, 6); post.position.set(3.6, 2, 5.6); g.add(post); const bell = kit.cone(0.22, 0.32, T(kit).m('brass'), 12); bell.position.set(3.6, 3.3, 5.6); g.add(bell); return g; },
  () => [box(2.4, 2, 10, [0, 0, -1]), box(8, 2, 2.4, [0, 0, 4.8])], { tags: ['jetty', 'pier', 'dock', 'harbour', 'mooring'] });
// 15. Tidal flat (wet sand)
const tidalFlat = sc('tide_tidal_flat', 'Tidal Flat', 'A low, glistening wet-sand flat with rippled pools and crab holes: covered at high tide, a beach at low tide (stretch wide)', [10, 0.4, 10],
  (part, kit) => { const g = kit.group(); const s = S(part); g.add(kit.landBlock(10, 0.4, 10, 'sand', { scale: s }));
    const r = seeded(11); for (let i = 0; i < 6; i++) { const p = kit.cyl(0.6 + r() * 0.6, 0.6 + r() * 0.6, 0.02, kit.mat(0x8fdcff, { transparent: true, opacity: 0.6 }), 16); p.position.set((r() - 0.5) * 8, 0.405, (r() - 0.5) * 8); p.scale.set(1 / (s[0] || 1), 1, 1 / (s[2] || 1)); p.castShadow = false; g.add(p); }
    for (let i = 0; i < 6; i++) { const h = kit.cyl(0.08, 0.08, 0.02, 0x5a4a30, 8); h.position.set((r() - 0.5) * 8, 0.405, (r() - 0.5) * 8); h.castShadow = false; g.add(h); }
    return g; },
  () => [box(10, 0.4, 10)], { scaleMode: 'xyz', tags: ['floor', 'beach', 'flat', 'wet', 'tide'] });
// 16. Mangrove root arch
const mangrove = sc('tide_mangrove_arch', 'Mangrove Arch', 'A mangrove tree standing on arched roots over the shallows: wade under the roots, climb onto the knot of its trunk', [5, 6, 5],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const rt = kit.torus(1.2, 0.12, 0x6a5038); rt.rotation.set(0, a, 0); rt.position.set(Math.sin(a) * 1.2, -0.25, Math.cos(a) * 1.2); g.add(rt); }
    const tr = kit.cyl(0.35, 0.5, 3.5, 0x6a5038, 8); tr.position.y = 2; g.add(tr); const knot = kit.cyl(0.9, 0.7, 0.4, 0x7a6048, 10); knot.position.y = 2.2; g.add(knot);
    for (let i = 0; i < 5; i++) { const c = kit.blob(1.1, i % 2 ? C.kelp : 0x4fae5a, undefined, 1, 0.6, 1); const a = i * 1.26; c.position.set(Math.sin(a) * 1.2, 5 + (i % 2) * 0.4, Math.cos(a) * 1.2); g.add(c); } return g; },
  () => [cyl(0.9, 2.6), cyl(0.5, 5.5)], { tags: ['tree', 'mangrove', 'roots', 'arch', 'shallows'] });
// 17. Lobster pots (decor)
const pots = sc('tide_lobster_pots', 'Lobster Pots', 'A stack of slatted lobster pots with a coil of rope and a marker float', [2, 1.6, 1.6],
  (part, kit) => { const g = kit.group(); for (const [x, y, z] of [[-0.5, 0, 0], [0.5, 0, 0.1], [0, 0.7, 0.05]]) { const p = kit.group(); p.position.set(x, y, z); for (let i = 0; i < 5; i++) { const sl = kit.box(0.04, 0.6, 0.8, C.plank2); sl.position.x = -0.4 + i * 0.2; p.add(sl); } const top = kit.box(0.9, 0.06, 0.82, C.darkwood); top.position.y = 0.6; p.add(top); g.add(p); }
    const fl = ball(kit, 0.2, C.sash); fl.position.set(0.9, 0, 0.6); g.add(fl); return g; },
  () => [...[[-0.5, 0, 0], [0.5, 0, 0.1], [0, 0.7, 0.05]].map(at => box(0.9, 0.66, 0.82, at)),
    sphere(0.2, [0.9, -0.2, 0.6])], { tags: ['decor', 'harbour', 'pots', 'fishing'] });
// 18. Amphora pile (sunken cargo)
const amphorae = sc('tide_amphora_pile', 'Amphora Pile', 'Spilled clay amphorae from an ancient cargo, half sunk in the sand', [2.4, 1.2, 2],
  (part, kit) => { const g = kit.group(); for (const [x, z, ry, rz] of [[-0.6, 0, 0.3, 1.4], [0.5, 0.3, -0.8, 1.5], [0, -0.5, 1.4, 0.2]]) { const a = kit.group(); const b = kit.blob(0.32, 0xc87a4a, undefined, 1, 1.4, 1); a.add(b); const n = kit.cyl(0.1, 0.14, 0.3, 0xc87a4a, 10); n.position.y = 0.85; a.add(n); for (const sx of [-1, 1]) { const h = kit.torus(0.1, 0.03, 0xa85a2a); h.position.set(sx * 0.15, 0.85, 0); h.rotation.y = Math.PI / 2; a.add(h); } a.position.set(x, 0.3, z); a.rotation.set(0, ry, rz); g.add(a); } return g; },
  () => [box(2, 0.7, 1.6)], { tags: ['decor', 'cargo', 'amphora', 'wreck', 'underwater'] });

export const LAND2 = [seabed, coralShelf, coralArch, brainDome, sponges, caveTunnel, sunkenHull, mastBridge, chainClimb, kelpLadder, anemone, stiltHouse, seaWall, jettyT, tidalFlat, mangrove, pots, amphorae];
