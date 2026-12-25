// tide scenery (no create): docks, ship pieces, islands, reef, wrecks, lighthouse, caves. Bleached wood + brass + coral.
import { cylVolume, ellipsoid, box, cyl, surface, oneWay, hill, climbVolume, netWeave } from '../../collision/shapes.js';
import { T, C, plankDeck, rope, ropeCoil, barrel, keg, cannonOnCarriage, anchor, coralBranch, kelpStrand, palmTree, rockLump, goldHeap, chestMesh, shellFan, ball, cylC } from './models.js';

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', ...(extra.tags || [])], props: {},
  buildMesh, colliders,
});

export const pierPost = sc('tide_pier_post', 'Pier Post', 'Bleached driftwood pier post with a brass band and a coiled rope', [0.8, 2.2, 0.8],
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.32, 0.36, 2.1, F.m('wood'), 10)); for (const y of [0.4, 1.7]) { const b = kit.cyl(0.38, 0.38, 0.14, F.m('brass'), 12); b.position.y = y; g.add(b); } const rp = ropeCoil(kit, 0.42); rp.position.y = 0.85; g.add(rp); const cap = kit.sphere(0.2, F.m('coral')); cap.position.y = 2.0; g.add(cap); const weed = kit.blob(0.3, F.m('sea'), undefined, 1.3, 0.5, 1.3); g.add(weed); return g; },
  () => [cyl(0.36, 2.1)], { tags: ['post', 'pole', 'dock'] });

export const dockPlanks = sc('tide_dock_planks', 'Dock Planks', 'Sun-bleached plank dock section on stout posts', [4, 1, 4],
  (part, kit) => { const F = T(kit); const g = kit.group(); const d = plankDeck(kit, 4, 4, 0.25); d.position.y = 0.75; g.add(d);
    for (const x of [-1.7, 1.7]) for (const z of [-1.7, 1.7]) { const p = kit.cyl(0.16, 0.18, 0.8, C.darkwood, 8); p.position.set(x, 0, z); g.add(p); }
    for (const x of [-1.95, 1.95]) { const s = F.trim(0.1, 0.1, 4, 'brass'); s.position.set(x, 0.92, 0); g.add(s); } return g; },
  () => [box(4, 1, 4)], { tags: ['dock', 'platform', 'wood', 'floor'] });

export const boardwalk = sc('tide_boardwalk', 'Pier Walk', 'Narrow pier walkway with rope rails', [2, 1.6, 6],
  (part, kit) => { const g = kit.group(); const d = plankDeck(kit, 2, 6, 0.22); d.position.y = 0.6; g.add(d);
    for (const x of [-0.9, 0.9]) { for (const z of [-2.8, 0, 2.8]) { const p = kit.cyl(0.09, 0.1, 1.6, C.darkwood, 8); p.position.set(x, 0, z); g.add(p); } const r = rope(kit, 5.6, 0.04); r.rotation.x = Math.PI / 2; r.position.set(x, 1.4, -2.8); g.add(r); } return g; },
  () => [box(2, 0.82, 6), box(0.15, 1.6, 6, [-0.95, 0, 0]), box(0.15, 1.6, 6, [0.95, 0, 0])], { tags: ['bridge', 'dock', 'walkway'] });

export const shipDeck = sc('tide_ship_deck', 'Ship Deck', 'Broad deck section with brass-capped railings and a hatch', [6, 1.5, 8],
  (part, kit) => { const F = T(kit); const g = kit.group(); const hull = F.panel(6, 0.5, 8, C.darkwood, 0.1); g.add(hull); const d = plankDeck(kit, 5.8, 7.8, 0.2); d.position.y = 0.5; g.add(d);
    for (const x of [-2.9, 2.9]) { const rl = F.trim(0.14, 0.14, 8, 'brass'); rl.position.set(x, 1.4, 0); g.add(rl); for (let z = -3.6; z <= 3.6; z += 1.2) { const b = kit.cyl(0.06, 0.06, 0.7, C.plank, 6); b.position.set(x, 0.7, z); g.add(b); } }
    const hatch = F.panel(1.4, 0.12, 1.4, C.darkwood, 0.04); hatch.position.set(0, 0.7, 1.5); g.add(hatch); for (let i = -2; i <= 2; i++) { const bar = kit.box(0.06, 0.04, 1.3, F.m('brass')); bar.position.set(i * 0.25, 0.82, 1.5); g.add(bar); } return g; },
  () => [box(6, 0.7, 8), box(0.3, 1.5, 8, [-2.9, 0, 0]), box(0.3, 1.5, 8, [2.9, 0, 0])], { tags: ['ship', 'boat', 'platform', 'floor'] });

export const hullSection = sc('tide_hull_section', 'Hull Section', 'Curved ship hull wall with portholes and a teal stripe; walkable rim', [6, 3.5, 1.2],
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(F.panel(6, 3.5, 1.2, C.darkwood, 0.15)); for (let i = 0; i < 5; i++) { const s = kit.box(6.02, 0.05, 1.22, 0x6a4c32); s.position.y = 0.6 + i * 0.6; g.add(s); }
    const stripe = kit.box(6.04, 0.35, 1.24, F.m('sea')); stripe.position.y = 2.6; g.add(stripe); const cap = F.panel(6.1, 0.15, 1.3, 'wood', 0.05); cap.position.y = 3.5; g.add(cap);
    for (const x of [-1.8, 0, 1.8]) { const ring = cylC(kit, 0.36, 0.36, 0.12, F.m('brass'), 14); ring.rotation.x = Math.PI / 2; ring.position.set(x, 1.6, 0.62); g.add(ring); const glass = cylC(kit, 0.26, 0.26, 0.13, 0x9ff5e8, 14, { emissive: 0x0d5f73 }); glass.rotation.x = Math.PI / 2; glass.position.set(x, 1.6, 0.63); g.add(glass); } return g; },
  () => [box(6, 3.65, 1.2)], { tags: ['ship', 'wall', 'boat'] });

export const mastSail = sc('tide_mast_sail', 'Mast & Sail', 'Tall mast with a billowing striped sail and rigging', [4, 9, 1.2],
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.18, 0.24, 9, C.darkwood, 10)); for (const y of [2, 7.2]) { const yard = kit.cyl(0.08, 0.08, 4, C.darkwood, 8); yard.rotation.z = Math.PI / 2; yard.position.set(2, y, 0.2); yard.geometry.translate(0, 0, 0); g.add(yard); }
    const sail = kit.group(); sail.position.set(0, 2.1, 0.35); sail.userData.passable = 'sailcloth'; g.add(sail); for (let i = 0; i < 5; i++) { const s = kit.box(3.8, 1.0, 0.08, i % 2 ? C.sail : 0xe6dcc0); s.position.set(0, i * 1.0, Math.sin((i / 4) * Math.PI) * 0.35); sail.add(s); }
    const emb = kit.sphere(0.4, F.m('coral')); emb.scale.z = 0.3; emb.position.set(0, 2.3, 0.6); sail.add(emb); const bone = kit.box(0.9, 0.12, 0.05, C.ink); bone.position.set(0, 2.6, 0.68); bone.rotation.z = 0.5; sail.add(bone);
    const flag = kit.box(0.9, 0.5, 0.04, F.m('coral')); flag.position.set(0.45, 8.6, 0); flag.userData.passable = 'cloth'; g.add(flag); for (const sx of [-1, 1]) { const r = rope(kit, 9.2, 0.03); r.position.set(sx * 0.15, 0, -0.5); r.rotation.x = 0.06; r.rotation.z = sx * 0.2; r.userData.passable = 'rigging'; g.add(r); } return g; },
  () => [cyl(0.21, 9), ...[2, 7.2].map(y => box(4, 0.16, 0.16, [0, y - 0.08, 0.2]))], { tags: ['ship', 'sail', 'pole'] });

export const crowsNest = sc('tide_crows_nest', "Crow's Nest", 'Lookout basket atop a mast: climb in from below (one-way floor)', [2.4, 8, 2.4],
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.18, 0.22, 8, C.darkwood, 10)); const basket = kit.cyl(1.15, 0.9, 1.0, C.plank2, 14); basket.position.y = 6.6; g.add(basket); const rim = kit.cyl(1.2, 1.2, 0.12, F.m('brass'), 16); rim.position.y = 7.55; g.add(rim);
    for (let i = 0; i < 10; i++) { const rung = kit.box(0.5, 0.06, 0.06, C.rope); rung.position.set(0, 0.5 + i * 0.6, 0.25); g.add(rung); } const flag = kit.box(0.8, 0.45, 0.04, F.m('sea')); flag.position.set(0.4, 7.8, 0); g.add(flag); return g; },
  () => [cyl(0.22, 8), { ...oneWay(2.2, 0.25, 2.2, [0, 6.75, 0]), shape: 'cyl', radius: 1.1 }], { tags: ['lookout', 'tower', 'ship'] });

export const sandCay = sc('tide_sand_cay', 'Sand Cay', 'Little round sandbar island with shells', [8, 1.6, 8],
  (part, kit) => { const g = kit.group(); const m = kit.soilMats('sand'); const isl = kit.blob(4, C.sand, undefined, 1, 0.4, 1); isl.material = m.top; isl.geometry = kit.boxUV(isl.geometry.clone(), kit.partScale(part), m.topTile); isl.position.y = -1.6; g.add(isl);
    for (let i = 0; i < 5; i++) { const s = shellFan(kit, 0.25, i % 2 ? C.shell : 0xffe0c0); s.position.set(Math.cos(i * 1.3) * 2.4, 1.22, Math.sin(i * 1.3) * 2.4); s.rotation.x = -0.6; g.add(s); } return g; },
  () => [surface(8, 1.6, 8, (u, v) => Math.sqrt(Math.max(0, 1 - u * u - v * v)))], { tags: ['island', 'beach', 'sand', 'hill'] });

export const sandBlock = sc('tide_sand_block', 'Beach Block', 'Chunky sand-topped block', [2, 2, 2],
  (part, kit) => kit.landBlock(2, 2, 2, 'sand', { scale: part?.scale || [1, 1, 1] }), () => [box(2, 2, 2)], { tags: ['block', 'sand', 'beach', 'ground'] });

export const reefBlock = sc('tide_reef_block', 'Reef Block', 'Coral-crusted rock block', [2, 2, 2],
  (part, kit) => { const F = T(kit); const g = kit.group(F.panel(2, 2, 2, C.rock, 0.25)); const cols = ['coral', 0xff9f4a, 0x8a5ad6, 'glow']; for (let i = 0; i < 6; i++) { const b = kit.blob(0.25 + (i % 3) * 0.08, F.m(cols[i % 4]), undefined, 1, 0.6, 1); b.position.set(((i * 37) % 13) / 8 - 0.8, 2 - 0.1, ((i * 53) % 11) / 7 - 0.75); g.add(b); } return g; },
  () => [box(2, 2.05, 2)], { tags: ['block', 'coral', 'rock', 'reef'] });

export const palm = sc('tide_palm', 'Bendy Palm', 'Leaning palm tree with coconuts', [3, 5, 3],
  (part, kit) => palmTree(kit, 4.4), () => [cyl(0.25, 4.2)], { tags: ['tree', 'plant', 'beach'] });

export const tidePool = sc('tide_tide_pool', 'Tide Pool', 'Rocky ring holding a shallow swimmable pool with anemones', [5, 1.2, 5],
  (part, kit) => { const F = T(kit); const g = kit.group(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const r = rockLump(kit, 0.75, i % 2 ? C.rock : C.rockDark, 1, 0.8, 1); r.position.set(Math.cos(a) * 2.1, 0, Math.sin(a) * 2.1); g.add(r); }
    const w = kit.cyl(1.9, 1.9, 0.8, kit.mat(0x2fc4c0, { transparent: true, opacity: 0.7 }), 24); w.userData.passable = "water"; w.castShadow = false; g.add(w); const floor = kit.cyl(2, 2, 0.1, C.sand, 20); g.add(floor);
    for (let i = 0; i < 4; i++) { const an = kit.cyl(0.08, 0.14, 0.35, F.m(i % 2 ? 'coral' : 0x8a5ad6), 6); an.position.set(Math.cos(i * 1.7) * 1, 0.1, Math.sin(i * 1.7) * 1); an.userData.passable = 'soft anemones'; g.add(an); } return g; },
  () => [cyl(2, 0.1), cylVolume(1.9, 0.8, [0, 0, 0], { water: true }),
    ...Array.from({ length: 9 }, (_, i) => {
      const a = i * 2 * Math.PI / 9;
      return ellipsoid(0.75, 0.6, 0.75, [Math.cos(a) * 2.1, -0.09, Math.sin(a) * 2.1]);
    })], { tags: ['water', 'pool', 'rock'] });

export const coralFan = sc('tide_coral_fan', 'Coral Fan', 'Branching coral cluster in reef colours', [1.6, 1.8, 1.6],
  (part, kit) => { const g = kit.group(); const a = coralBranch(kit, 1.6, 'coral', 1); g.add(a); const b = coralBranch(kit, 1.1, 0x8a5ad6, 2); b.position.set(0.5, 0, 0.2); b.rotation.y = 1.2; g.add(b); const c = coralBranch(kit, 0.9, 0xff9f4a, 3); c.position.set(-0.45, 0, -0.2); c.rotation.y = 2.4; g.add(c); return g; },
  () => [cyl(0.3, 1.2)], { tags: ['coral', 'plant', 'reef', 'undersea'] });

export const kelp = sc('tide_kelp', 'Kelp Bunch', 'Tall swaying kelp strands (walk through)', [1.4, 4, 1.4],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const k = kelpStrand(kit, 3 + (i % 3) * 0.5); k.position.set(Math.cos(i * 1.6) * 0.4, 0, Math.sin(i * 1.6) * 0.4); k.rotation.y = i; g.add(k); } return g; },
  () => [], { tags: ['plant', 'seaweed', 'undersea'] });

export const wreckRib = sc('tide_wreck_rib', 'Shipwreck Ribs', 'Bleached ribs of a sunken ship forming an archway', [5, 4, 6],
  (part, kit) => { const F = T(kit); const g = kit.group(); const keel = F.panel(0.5, 0.4, 6, C.plank2, 0.1); g.add(keel);
    for (let i = 0; i < 4; i++) { const z = -2.4 + i * 1.6; const rib = kit.arch(0.35, 3.8 - Math.abs(i - 1.5) * 0.3, 4.6, 0.4, C.plank); rib.rotation.y = Math.PI / 2; rib.position.z = z; g.add(rib); }
    const plank = F.panel(4.4, 0.15, 1.2, C.darkwood, 0.05); plank.position.set(0.2, 3.4, -1.6); plank.rotation.z = 0.15; g.add(plank); const weed = kelpStrand(kit, 2); weed.position.set(1.8, 0, 1); weed.userData.passable = 'kelp'; g.add(weed); return g; },
  () => [box(0.5, 0.4, 6),
    surface(4.36, 0.84, 1.2, u => (0.48 + 0.33*u)/0.84, [0.2, 3.07, -1.6], {}, u => (0.33 + 0.33*u)/0.84),
    ...[0, 1, 2, 3].map(i => {
      const h = 3.8 - Math.abs(i - 1.5)*0.3;
      return surface(4.6, h, 0.35, u => Math.cos(u*Math.PI/2), [0, 0, -2.4 + i*1.6], {}, u => Math.max(0, Math.cos(u*Math.PI/2) - 0.4/h));
    })], { tags: ['wreck', 'ship', 'arch', 'undersea'] });

export const treasurePile = sc('tide_treasure_pile', 'Treasure Pile', 'Heap of gold, gems and an open chest (decorative)', [3, 1.6, 3],
  (part, kit) => { const g = kit.group(); const h = goldHeap(kit, 1.3); g.add(h); const ch = chestMesh(kit, 1.0, 1.1); ch.position.set(0.85, 0.2, -0.8); ch.rotation.y = -0.6; g.add(ch); const gold = goldHeap(kit, 0.35); gold.position.set(0.85, 0.62, -0.78); g.add(gold);
    // p2: coins, gems and a goblet lying ON the heap (the dome alone read as a flat gold disc)
    for (let i = 0; i < 16; i++) { const a = i * 2.39, d = 0.25 + (i % 5) * 0.2, y = 1.17 * Math.sqrt(Math.max(0, 1 - (d / 1.3) ** 2)); const c = kit.cyl(0.16, 0.16, 0.04, C.gold, 12, { emissive: 0x664400 }); c.position.set(Math.cos(a) * d, y - 0.03, Math.sin(a) * d); c.rotation.set(0.5 * Math.sin(i * 1.7), 0, 0.5 * Math.cos(i * 1.3)); g.add(c); }
    for (const [x, z, col] of [[-0.45, 0.3, 0xff5e8a], [0.2, 0.55, 0x5ee0ff], [-0.2, -0.5, 0x7cff6a]]) { const d = Math.hypot(x, z); const gem = kit.sphere(0.12, col, { emissive: col, emissiveIntensity: 0.3 }); gem.position.set(x, 1.17 * Math.sqrt(1 - (d / 1.3) ** 2) - 0.08, z); g.add(gem); }
    const cup = kit.group(kit.cyl(0.12, 0.05, 0.2, C.gold, 10), kit.at(kit.cyl(0.03, 0.03, 0.18, C.gold, 6), 0, -0.18, 0), kit.at(kit.cyl(0.1, 0.1, 0.03, C.gold, 10), 0, -0.2, 0)); cup.position.set(-0.7, 0.86, -0.2); cup.rotation.z = 0.3; g.add(cup);
    return g; },
  () => [ellipsoid(1.3, 0.585, 1.3), box(1.2, 1, 0.95, [0.85, 0.2, -0.8])], { tags: ['gold', 'treasure', 'loot'] });

export const netWall = sc('tide_rope_net_wall', 'Rope Net Wall', 'Taut rigging net between posts', [4, 4, 0.4],
  (part, kit) => { const g = kit.group(); for (const x of [-1.9, 1.9]) { const p = kit.cyl(0.12, 0.14, 4, C.darkwood, 8); p.position.x = x; g.add(p); }
    for (let i = 0; i < 7; i++) { const h = rope(kit, 3.8, 0.035); h.rotation.z = Math.PI / 2; h.position.set(1.9, 0.4 + i * 0.55, 0); g.add(h); } for (let i = 0; i < 7; i++) { const v = rope(kit, 3.6, 0.035); v.position.set(-1.5 + i * 0.5, 0.3, 0); g.add(v); } return g; },
  () => [cyl(0.14, 4, [-1.9, 0, 0]), cyl(0.14, 4, [1.9, 0, 0]), climbVolume('net', 3.8, 3.6, 0.5, [0, 0.2, 0]), netWeave(3.8, 3.8, [0, 0.2, 0])], { tags: ['wall', 'fence', 'rope', 'net', 'climb'] });

export const lighthouse = sc('tide_lighthouse', 'Lighthouse', 'Striped lighthouse with a glowing lamp; flat lantern deck on top', [3.2, 12, 3.2],
  (part, kit) => { const F = T(kit); const g = kit.group(); for (let i = 0; i < 5; i++) { const s = kit.cyl(1.4 - (i + 1) * 0.08, 1.5 - i * 0.08, 2, i % 2 ? F.m('coral') : C.foam, 16); s.position.y = i * 2; g.add(s); }
    const deck = kit.cyl(1.6, 1.6, 0.25, F.m('brass'), 18); deck.position.y = 10; g.add(deck); const lamp = kit.cyl(0.6, 0.6, 1.0, F.m('glow'), 12); lamp.position.y = 10.25; g.add(lamp); const roof = kit.cone(0.85, 0.9, C.ink, 12); roof.position.y = 11.25; g.add(roof);
    const door = F.panel(0.8, 1.4, 0.2, C.darkwood, 0.1); door.position.set(0, 0, 1.42); g.add(door); return g; },
  () => [...[0, 1, 2, 3, 4].map(i => cyl(1.41 - i*0.08, 2, [0, i*2, 0])),
    cyl(1.6, 0.25, [0, 10, 0]), cyl(0.6, 1, [0, 10.25, 0]),
    surface(1.7, 0.9, 1.7, (u,v) => Math.max(0, 1 - Math.hypot(u,v)), [0, 11.25, 0], {}, () => 0)], { tags: ['tower', 'light', 'landmark'] });

export const caveArch = sc('tide_sea_cave_arch', 'Sea Cave Arch', 'Natural rock arch dripping with weed; walk under or across', [8, 5, 3],
  (part, kit) => { const g = kit.group(); const a = kit.arch(3, 5, 8, 1.4, C.rock); a.rotation.y = Math.PI / 2; g.add(a); for (const x of [-3.4, 3.4]) { const r = rockLump(kit, 1.1, C.rockDark, 1, 0.7, 1.2); r.position.x = x; g.add(r); }
    for (let i = 0; i < 5; i++) { const k = kelpStrand(kit, 0.8, C.kelp); k.rotation.x = Math.PI; k.position.set(-1.6 + i * 0.8, 3.6 + Math.cos(i) * 0.2, 1.1); k.userData.passable = 'kelp'; g.add(k); } return g; },
  () => [...[-3.4, 3.4].map(x => ellipsoid(1.1, 0.77, 1.32, [x, -0.115, 0])), surface(8, 5, 3, (u) => Math.cos((u * Math.PI) / 2), [0, 0, 0], {}, (u) => Math.max(0, Math.cos((u * Math.PI) / 2) - 1.4 / 5))], { tags: ['cave', 'arch', 'rock', 'bridge'] });

export const rockIslet = sc('tide_rock_islet', 'Rock Islet', 'Barnacled rock outcrop', [3, 2, 3],
  (part, kit) => { const g = kit.group(); const r = rockLump(kit, 1.5, C.rock, 1, 0.75, 1); g.add(r); for (let i = 0; i < 6; i++) { const b = kit.cone(0.12, 0.15, 0xe8e0d0, 6); b.position.set(Math.cos(i) * 1.1, 0.4 + (i % 3) * 0.3, Math.sin(i) * 1.1); g.add(b); } return g; },
  () => [cyl(1.4, 1.95)], { tags: ['rock', 'island', 'stone'] });

export const barrelStack = sc('tide_barrel_stack', 'Cargo Barrel Stack', 'Stacked cargo barrels and a keg', [2.4, 2, 1.4],
  (part, kit) => { const g = kit.group(); for (const x of [-0.6, 0.6]) { const b = barrel(kit, 0.5, 1.0, C.plank2); b.position.x = x; g.add(b); } const t = barrel(kit, 0.45, 0.9, C.darkwood); t.position.y = 1.0; g.add(t); const k = keg(kit, 0.25); k.position.set(1.0, 0, 0.6); g.add(k); return g; },
  () => [box(2.2, 1, 1.1), box(1, 1.9, 1, [0, 0, 0])], { tags: ['barrel', 'cargo', 'crate'] });

export const anchorStatue = sc('tide_anchor_monument', 'Anchor Monument', 'Huge brass anchor half-sunk in sand', [3, 4, 1.5],
  (part, kit) => { const F = T(kit); const g = kit.group(); const a = anchor(kit, 2.4, C.iron); a.position.y = -0.3; a.rotation.z = 0.12; g.add(a); const mound = kit.blob(1.2, C.sand, undefined, 1.3, 0.35, 1); g.add(mound); const band = kit.torus(0.42, 0.1, F.m('brass')); band.position.y = 3.15; g.add(band); return g; },
  () => [cyl(0.4, 3.4), hill(2.6, 0.5, 2)], { tags: ['statue', 'monument', 'landmark'] });

export const cannonDecor = sc('tide_cannon_emplacement', 'Cannon (decor)', 'A silent iron cannon on a wheeled carriage', [1.2, 1, 1.6],
  (part, kit) => cannonOnCarriage(kit, 1.3), () => [box(1, 0.9, 1.4)], { tags: ['cannon', 'gun', 'ship'] });

export const cannonballPile = sc('tide_cannonball_pile', 'Cannonball Pile', 'Pyramid of iron cannonballs', [1.2, 0.9, 1.2],
  (part, kit) => { const g = kit.group(); const r = 0.2; let n = 0; for (let l = 0; l < 3; l++) for (let i = 0; i < 3 - l; i++) for (let j = 0; j < 3 - l; j++) { const b = ball(kit, r, C.iron); b.position.set((i - (2 - l) / 2) * 0.4, r + l * 0.32, (j - (2 - l) / 2) * 0.4); g.add(b); n++; } return g; },
  () => [box(1.2, 0.8, 1.2)], { tags: ['cannon', 'ammo', 'decor'] });

export const signalLanternDeco = sc('tide_jolly_flag', 'Brinebeard Banner', 'Teal pennant with the crossed fishbone-and-anchor', [1.6, 5, 0.6],
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(kit.cyl(0.08, 0.1, 5, C.darkwood, 8)); const fl = kit.box(1.4, 0.9, 0.05, F.m('sea')); fl.position.set(0.72, 3.8, 0); g.add(fl); const a = anchor(kit, 0.35, C.foam); a.position.set(0.72, 3.95, 0.05); g.add(a); const fb = kit.box(0.7, 0.06, 0.06, C.foam); fb.position.set(0.72, 4.35, 0.05); fb.rotation.z = -0.5; g.add(fb); const top = kit.sphere(0.13, F.m('brass')); top.position.y = 5; g.add(top); return g; },
  () => [cyl(0.12, 5)], { tags: ['flag', 'banner', 'pole'] });

export const shellHut = sc('tide_shell_hut', 'Shell Hut', 'Round beach hut built inside a giant conch', [4, 4, 4],
  (part, kit) => { const F = T(kit); const g = kit.group(); const body = kit.blob(2, C.shell, undefined, 1, 0.9, 1); g.add(body); const tip = kit.cone(1.2, 1.8, 0xffe0cc, 12); tip.position.y = 3.2; g.add(tip); for (let i = 0; i < 3; i++) { const sp = kit.torus(1.6 - i * 0.4, 0.1, F.m('coral')); sp.geometry.translate(0, -(1.6 - i * 0.4) - 0.1, 0); sp.rotation.x = Math.PI / 2; sp.position.y = 1.9 + i * 0.6; g.add(sp); }
    const door = F.panel(1.0, 1.5, 0.3, C.darkwood, 0.3); door.position.set(0, 0, 1.85); g.add(door); const win = cylC(kit, 0.3, 0.3, 0.1, F.m('glow'), 12); win.rotation.x = Math.PI / 2; win.position.set(0.9, 2.0, 1.55); g.add(win); return g; },
  () => [ellipsoid(2, 1.8, 2), box(1, 1.5, 0.3, [0, 0, 1.85]),
    surface(2.4, 1.8, 2.4, (u,v) => Math.max(0, 1 - Math.hypot(u,v)), [0, 3.2, 0], {}, () => 0)], { tags: ['house', 'building', 'beach'] });


// big beach floor (8x1x8, scale freely) - quick sandy ground for tide levels
export const beachFloor = sc('tide_beach_floor', 'Beach Floor', 'Large 8x8 sandy slab (quick beach ground)', [8, 1, 8],
  (part, kit) => kit.group(kit.landBlock(8, 1, 8, 'sand', { scale: part.scale || [1, 1, 1] })), () => [box(8, 1, 8)], { tags: ['ground', 'floor', 'beach', 'sand'] });

export const LAND = [beachFloor, pierPost, dockPlanks, boardwalk, shipDeck, hullSection, mastSail, crowsNest, sandCay, sandBlock, reefBlock, palm, tidePool, coralFan, kelp, wreckRib, treasurePile, netWall, lighthouse, caveArch, rockIslet, barrelStack, anchorStatue, cannonDecor, cannonballPile, signalLanternDeco, shellHut];
