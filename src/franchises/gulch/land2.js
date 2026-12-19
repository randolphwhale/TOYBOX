// gulch Wave 4 land: the universal shapes pack in four Brasswater styles (registered soils) + signature rail-country land / decor.
// Soils (kit.registerSoil, registered lazily the first time any gulch piece builds; idempotent):
//   gulch_redrock    banded red canyon rock (default of every gulch_shape_*)
//   gulch_mesa       pale sandstone mesa, cream strata
//   gulch_boardwalk  weathered boardwalk planks (town decks, depots)
//   gulch_ironplate  riveted iron plate (steam works, locomotive sheds)
// Signature pieces: Rail Tunnel, Station Platform, Coal Tipple, Water Tank Spout, Crossbuck, Ore Heap, Red Rock Arch, Hoodoo, Telegraph
// Line, Corral Fence, General Store, Mine Scaffold, Canyon Wall, Loading Ramp.
import * as THREE from 'three';
import { box, cyl, oneWay, ramp, surface } from '../../collision/shapes.js';
import { makeShapeDefs } from '../../terrain/shapes.js';
import { C, at, cog, barrel, stack, bulb, cylX, cylZ, ballC, wagonWheel, rivetRow } from './models.js';

let soils = false;
export function gulchSoils(kit) {
  if (soils || !kit?.registerSoil) return; soils = true;
  kit.registerSoil('gulch_redrock', { label: 'Red canyon rock', top: ['checker', 0xe9b07a], side: ['strata', 0xc0643c], sideTile: 2, vTile: 2 });
  kit.registerSoil('gulch_mesa', { label: 'Mesa sandstone', top: ['checker', 0xf3d6a0], side: ['strata', 0xe2b27a], sideTile: 2, vTile: 2 });
  kit.registerSoil('gulch_boardwalk', { label: 'Boardwalk planks', top: ['planks', 0xb57a43], side: ['planks', 0x7a4f2a] });
  kit.registerSoil('gulch_ironplate', { label: 'Riveted iron', top: ['stone', 0x6a707a], side: ['stone', 0x5a5f68] });
}
const withSoils = (d) => { const b = d.buildMesh; d.buildMesh = (part, kit) => { gulchSoils(kit); return b(part, kit); }; return d; };
const STYLES = ['gulch_redrock', 'gulch_mesa', 'gulch_boardwalk', 'gulch_ironplate', 'sandstone', 'rock', 'sand', 'wood', 'metal'];
export const SHAPES = makeShapeDefs({ prefix: 'gulch_shape_', style: 'gulch_redrock', styles: STYLES, franchise: 'gulch' }).map((d) => { d.tags = [...d.tags, 'gulch', 'western']; return withSoils(d); });

// ------------------------------------------------------------------ helpers
const S = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);
const P = (part, k, d) => { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; };
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => withSoils({
  id, category: 'land', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0, franchise: 'gulch',
  tags: ['scenery', 'western', 'gulch', 'signature', ...(extra.tags || [])], props: extra.props || {}, buildMesh, colliders, sizeFor: extra.sizeFor,
});
const soil = (kit, name, face = 'side') => kit.soilInfo(name)?.[face] || C.sand;

// Rail Tunnel: a timber-framed portal cut into a rock block (walls + roof are solid; track runs through)
const tunnel = sc('gulch_rail_tunnel', 'Rail Tunnel', 'A timber-shored tunnel mouth cut through a block of red rock. Lay rails through it: trains and carts pass, heroes can walk in or climb on top', [8, 7, 8],
  (part, kit) => { const g = kit.group(); const s = S(part);
    for (const sx of [-1, 1]) { const w = kit.landBlock(2.5, 7, 8, 'gulch_redrock', { scale: s }); w.position.x = sx * 2.75; g.add(w); }
    const roof = kit.landBlock(3, 2.4, 8, 'gulch_redrock', { scale: s }); roof.position.y = 4.6; g.add(roof);
    for (const z of [-3.9, 3.9]) { for (const sx of [-1, 1]) g.add(at(kit.box(0.35, 4.6, 0.35, C.woodDark), sx * 1.35, 0, z)); g.add(at(kit.box(3.2, 0.4, 0.4, C.woodDark), 0, 4.4, z)); }
    const lamp = bulb(kit, 0.14); g.add(at(lamp, 0, 4.1, 4.15)); return g; },
  () => [box(2.5, 7, 8, [-2.75, 0, 0]), box(2.5, 7, 8, [2.75, 0, 0]), box(3, 2.4, 8, [0, 4.6, 0])], { scaleMode: 'xyz', tags: ['tunnel', 'rail', 'mine', 'passage'] });

// Station Platform: raised plank deck with an awning on posts and a bench
const platform = sc('gulch_station_platform', 'Station Platform', 'A raised boardwalk platform beside the line with an awning, a bench and a hanging timetable board. Board trains from here', [10, 4, 3.5],
  (part, kit) => { const g = kit.group(); const s = S(part); const deck = kit.landBlock(10, 1, 3.5, 'gulch_boardwalk', { scale: s }); g.add(deck);
    for (const x of [-4.6, 0, 4.6]) g.add(at(kit.cyl(0.1, 0.1, 2.9, C.woodDark, 8), x, 1, -1.3));
    const aw = kit.box(10.4, 0.12, 2.4, C.rust); aw.position.set(0, 3.9, -0.5); aw.rotation.x = 0.12; g.add(aw);
    for (let i = 0; i < 10; i++) g.add(at(kit.box(1.02, 0.12, 0.06, i % 2 ? C.cream : C.rust), -4.6 + i * 1.02, 3.72, 0.7));
    g.add(at(kit.roundedBox(2, 0.12, 0.5, 0.04, C.woodLight), 2, 1.45, -1.1)); for (const x of [1.2, 2.8]) g.add(at(kit.box(0.1, 0.45, 0.45, C.iron), x, 1, -1.1));
    const board = kit.roundedBox(1.4, 0.8, 0.08, 0.04, C.black); board.position.set(-2, 2.6, -1.25); g.add(board); g.add(at(kit.box(1.2, 0.08, 0.02, C.cream), -2, 3.1, -1.2)); g.userData.fitSolids = 'replace'; return g; },
  () => [box(10, 1, 3.5)], { scaleMode: 'xyz', tags: ['station', 'platform', 'rail', 'building', 'deck'] });

// Coal Tipple: a tall timber tower with a chute, walkable top deck and a mid landing (one-way)
const tipple = sc('gulch_coal_tipple', 'Coal Tipple', 'A tall timber coal tower that leans over the track with a chute. Climb its landing (jump up through it) to the top deck', [4, 8, 4],
  (part, kit) => { const g = kit.group();
    for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) g.add(at(kit.box(0.3, 7.8, 0.3, C.woodDark), x, 0, z));
    for (const y of [2, 5]) for (const z of [-1.7, 1.7]) { const b = kit.box(0.12, 4.6, 0.12, C.wood); b.rotation.z = 0.75; g.add(at(b, 0, y - 1.4, z)); }
    const land = kit.landBlock(4, 0.3, 4, 'gulch_boardwalk', {}); land.position.y = 3.8; g.add(land);
    const top = kit.landBlock(4.4, 0.4, 4.4, 'gulch_boardwalk', {}); top.position.y = 7.6; g.add(top);
    const hop = kit.box(3, 1.4, 3, C.rustDark); hop.position.y = 6; g.add(hop);
    const ch = kit.box(1, 0.2, 3, C.iron); ch.position.set(0, 5.2, 3); ch.rotation.x = 0.5; g.add(ch);
    for (let i = 0; i < 5; i++) g.add(at(ballC(kit, 0.25, C.black), -0.8 + i * 0.4, 7.5, -0.5 + (i % 2) * 0.6)); return g; },
  () => [cyl(0.25, 8, [-1.7, 0, -1.7]), cyl(0.25, 8, [1.7, 0, -1.7]), cyl(0.25, 8, [-1.7, 0, 1.7]), cyl(0.25, 8, [1.7, 0, 1.7]), oneWay(4, 0.3, 4, [0, 3.8, 0]), box(4.4, 0.4, 4.4, [0, 7.6, 0]), box(3, 1.4, 3, [0, 6, 0])], { tags: ['tower', 'coal', 'mine', 'rail', 'climb'] });

// Water Tank Spout: trackside tank with a swinging spout
const tank = sc('gulch_water_tank_spout', 'Trackside Water Tank', 'A barrel-shaped water tank on stilts with a spout for topping up locomotives (its roof is a lookout)', [4, 7, 4],
  (part, kit) => { const g = kit.group(); for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) g.add(at(kit.box(0.25, 3.46, 0.25, C.woodDark), x, 0, z));
    g.add(at(barrel(kit, 1.8, 2.8, C.woodLight, C.iron), 0, 3.4, 0)); const roof = kit.cone(2.1, 1.1, C.rust, 12); roof.position.y = 6.26; g.add(roof);
    const sp = cylZ(kit, 0.18, 2.4, C.iron, 10); sp.position.set(0, 4, 2.6); sp.rotation.x = 0.4; g.add(sp); g.userData.fitSolids = 'replace'; return g; },
  () => [cyl(1.8, 6.2, [0, 0, 0])], { tags: ['water', 'tank', 'tower', 'rail'] });

// Crossbuck: level-crossing sign with a bell lamp
const crossbuck = sc('gulch_crossbuck', 'Crossing Sign', 'A railroad crossbuck with twin warning lamps: mark where a road crosses the line', [1.6, 3.6, 0.4],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.08, 0.1, 3.4, C.iron, 8));
    for (const a of [0.6, -0.6]) { const z = a > 0 ? 0.1 : 0.19; const b = kit.box(1.6, 0.26, 0.05, C.cream); b.position.set(0, 2.9, z); b.rotation.z = a; g.add(b); const s = kit.box(1.5, 0.08, 0.02, C.red); s.position.set(0, 2.9, z + 0.035); s.rotation.z = a; g.add(s); }
    const bar = kit.box(1.2, 0.1, 0.1, C.black); bar.position.y = 2.1; g.add(bar); for (const x of [-0.5, 0.5]) g.add(at(bulb(kit, 0.12, C.red), x, 2.12, 0.12)); return g; },
  () => [cyl(0.12, 3.4)], { tags: ['sign', 'crossing', 'rail', 'decor'] });

// Ore Heap: a lumpy walkable pile of copper ore
// The brass flecks sit in the gravel. Their high points follow the grade
// so a running player can climb the mound without catching a tiny ledge.
const heapTop = (u, v) => Math.max(0, 1 - Math.hypot(u, v)) * (0.98 + 0.02 * Math.cos(v * 12));
const oreHeap = sc('gulch_ore_heap', 'Ore Heap', 'A walkable mound of copper ore spilled from the tipple, glinting with brass flecks', [6, 2.4, 6],
  (part, kit) => { const geo = new THREE.CylinderGeometry(0.03, 3, 2.4, 24, 8); geo.translate(0, 1.2, 0); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); if (y > 0) p.setY(i, 2.4 * heapTop(x / 3, z / 3)); }
    geo.computeVertexNormals(); const g = kit.group(); g.add(kit.mesh(geo, C.rustDark));
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.6 + (i % 3) * 0.7; const n = kit.sphere(0.12, C.brass, { emissive: C.brass, emissiveIntensity: 0.25 }); const x = Math.cos(a) * r, z = Math.sin(a) * r; n.position.set(x, 2.4 * heapTop(x / 3, z / 3) - 0.16, z); g.add(n); } return g; },
  () => [{ ...cyl(3, 2.4), top: heapTop }], { scaleMode: 'xyz', tags: ['ore', 'pile', 'mound', 'mine'] });

// Red Rock Arch: a natural stone arch (walk under or on top)
const arch = sc('gulch_rock_arch', 'Red Rock Arch', 'A natural red-rock arch spanning a trail: walk beneath it or balance across the top', [10, 7, 3],
  (part, kit) => { const g = kit.group(); const s = S(part); for (const sx of [-1, 1]) { const l = kit.landBlock(2.4, 5.5, 3, 'gulch_redrock', { scale: s }); l.position.x = sx * 3.8; g.add(l); }
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(-4.4 + t * 8.8, 5.3 + Math.sin(t * Math.PI) * 1.2, 0)); }
    const tube = kit.mesh(kit.boxUV(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.85, 8), s, 2), soil(kit, 'gulch_redrock')); g.add(tube); return g; },
  () => [box(2.4, 5.5, 3, [-3.8, 0, 0]), box(2.4, 5.5, 3, [3.8, 0, 0]), surface(8.8, 2.05, 1.6, (u) => (0.85 + Math.cos(u * Math.PI / 2) * 1.2) / 2.05, [0, 5.3, 0])], { scaleMode: 'xyz', tags: ['arch', 'rock', 'natural', 'bridge'] });

// Hoodoo: stacked rock spire with a capstone (stand on top)
const hoodoo = sc('gulch_hoodoo', 'Hoodoo Spire', 'A tall stack of weathered rock with a flat capstone balanced on top: a lookout or a stepping pillar', [2.4, 7, 2.4],
  (part, kit) => { const g = kit.group(); const m = soil(kit, 'gulch_mesa'); let y = 0;
    for (const [r, h] of [[1, 1.6], [0.75, 1.3], [0.9, 1.4], [0.6, 1.2], [0.7, 1]]) { const c = kit.tiledCyl(r * 0.85, r, h, m, { seg: 9 }); c.position.y = y; g.add(c); y += h; }
    const cap = kit.roundedBox(2.4, 0.5, 2.2, 0.15, C.rustDark); cap.position.y = y; g.add(cap); return g; },
  () => [cyl(0.95, 6.5), box(2.4, 0.5, 2.2, [0, 6.5, 0])], { tags: ['spire', 'pillar', 'rock', 'platform'] });

// Telegraph Line: poles with sagging wires; stretch for more poles (never fatter ones)
const telegraph = sc('gulch_telegraph_line', 'Telegraph Line', 'A run of telegraph poles with sagging wires and glass insulators (stretch it: more poles, never thicker ones)', [12, 5, 0.6],
  (part, kit) => { const s = S(part)[0] || 1; const L = 12 * s, n = Math.max(2, Math.round(L / 6) + 1); const g = kit.group(); const inner = kit.group(); inner.scale.set(1 / s, 1, 1); g.add(inner);
    for (let i = 0; i < n; i++) { const x = -L / 2 + (i * L) / (n - 1); inner.add(at(kit.cyl(0.1, 0.13, 5, C.woodDark, 7), x, 0, 0)); inner.add(at(kit.box(1.2, 0.12, 0.12, C.wood), x, 4.6, 0)); for (const dx of [-0.45, 0.45]) inner.add(at(kit.box(0.12, 0.14, 0.12, 0x7fd4c8), x + dx, 4.72, 0)); }
    for (const dx of [-0.45, 0.45]) { const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, x = -L / 2 + t * L; const k = ((t * (n - 1)) % 1); pts.push(new THREE.Vector3(x + dx, 4.78 - 0.35 * Math.sin(k * Math.PI), 0)); } inner.add(kit.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.02, 4), C.black)); }
    g.userData.fitSolids = 'replace'; return g; },
  (part) => { const s = S(part)[0] || 1; const L = 12, n = Math.max(2, Math.round(L * s / 6) + 1); const out = []; for (let i = 0; i < n; i++) out.push(cyl(0.13 / s, 5, [-L / 2 + (i * L) / (n - 1), 0, 0])); return out; }, { scaleMode: 'xyz', tags: ['poles', 'wire', 'telegraph', 'decor', 'rail'] });

// Corral Fence: split-rail fence (repeats along X)
const corral = sc('gulch_corral_fence', 'Corral Fence', 'Split-rail corral fencing (stretch it: more posts, never wider ones). Keeps stampedes and walkers in', [6, 1.4, 0.3],
  (part, kit) => { const rails = kit.repeatAlong((i) => { const g = kit.group(); g.add(kit.box(0.18, 1.4, 0.18, C.woodDark)); for (const y of [0.45, 1.05]) { const r = kit.box(1.5, 0.12, 0.1, C.woodLight); r.position.set(0.75, y, 0); r.rotation.z = (i % 2 ? 0.03 : -0.03); g.add(r); } return g; }, 6, 1.5, { axis: 'x', scale: S(part), from: -3 }); rails.userData.fitSolids = 'replace'; return rails; },
  () => [box(6, 1.3, 0.2)], { scaleMode: 'xyz', tags: ['fence', 'wall', 'ranch', 'corral'] });

// General Store: a false-front store with a porch you can stand on and a walkable roof ledge
const store = sc('gulch_general_store', 'General Store', 'A false-front general store with a shaded porch, barrels by the door and a flat roof behind the sign', [7, 6, 6],
  (part, kit) => { const g = kit.group(); const body = kit.landBlock(7, 4.2, 5, 'gulch_boardwalk', {}); body.position.z = -0.5; g.add(body);
    const front = kit.box(7.4, 1.8, 0.25, C.woodLight); front.position.set(0, 4.2, 2.05); g.add(front); g.add(at(kit.box(5, 0.8, 0.06, C.cream), 0, 4.7, 2.2)); g.add(at(kit.box(4.6, 0.12, 0.07, C.rust), 0, 4.65, 2.24));
    const porch = kit.landBlock(7, 0.4, 1.6, 'gulch_boardwalk', {}); porch.position.z = 2.8; g.add(porch); for (const x of [-3.3, 3.3]) g.add(at(kit.box(0.15, 2.8, 0.15, C.woodDark), x, 0.4, 3.5));
    g.add(at(kit.box(7.2, 0.12, 1.8, C.rust), 0, 3.2, 2.8)); g.add(at(kit.box(1.2, 2.2, 0.08, C.woodDark), 0, 0.4, 2.02)); for (const x of [-2.2, 2.2]) g.add(at(kit.box(1.2, 1, 0.08, 0x9ad0e0), x, 1.4, 2.02));
    g.add(at(barrel(kit, 0.35, 0.9), 2.6, 0.4, 3.1)); g.add(at(barrel(kit, 0.35, 0.9), -2.6, 0.4, 3.1)); return g; },
  () => [box(7, 4.2, 5, [0, 0, -0.5]), box(7.4, 1.8, 0.25, [0, 4.2, 2.05]), box(7, 0.4, 1.6, [0, 0, 2.8]), box(7.2, 0.12, 1.8, [0, 3.2, 2.8])], { tags: ['building', 'store', 'shop', 'town'] });

// Mine Scaffold: stacked timber decks (jump-through) around a ladder shaft
const scaffold = sc('gulch_mine_scaffold', 'Mine Scaffold', 'Timber scaffolding with three jump-through decks: climb a mine face or a cliff in hops', [4, 9, 3],
  (part, kit) => { const g = kit.group(); for (const [x, z] of [[-1.8, -1.3], [1.8, -1.3], [-1.8, 1.3], [1.8, 1.3]]) g.add(at(kit.box(0.24, 9, 0.24, C.woodDark), x, 0, z));
    for (const y of [3, 6, 9]) { const d = kit.landBlock(4, 0.2, 3, 'gulch_boardwalk', {}); d.position.y = y - 0.2; g.add(d); }
    for (let y = 0.5; y < 9; y += 0.6) g.add(at(kit.box(0.5, 0.06, 0.06, C.wood), 1.55, y, 1.45));
    g.add(at(bulb(kit, 0.12), -1.8, 6.6, 1.45)); return g; },
  () => [oneWay(4, 0.2, 3, [0, 2.8, 0]), oneWay(4, 0.2, 3, [0, 5.8, 0]), oneWay(4, 0.2, 3, [0, 8.8, 0])], { tags: ['scaffold', 'climb', 'mine', 'platform', 'one way'] });

// Canyon Wall: a big banded cliff face with a lip (xyz)
const canyon = sc('gulch_canyon_wall', 'Canyon Wall', 'A towering banded cliff face with a rough lip: frame a canyon or a rail cut', [12, 10, 3],
  (part, kit) => { const g = kit.group(); const s = S(part); g.add(kit.landBlock(12, 10, 3, 'gulch_redrock', { scale: s }));
    for (let i = 0; i < 6; i++) { const r = kit.blob(0.9, C.rustDark, undefined, 1.4, 0.6, 1); r.position.set(-5 + i * 2, 10, ((i * 7) % 3 - 1) * 0.5); r.scale.set(1 / s[0], 1 / s[1], 1 / s[2]); g.add(r); } g.userData.fitSolids = 'replace'; return g; },
  () => [box(12, 10, 3)], { scaleMode: 'xyz', tags: ['cliff', 'wall', 'canyon', 'rock'] });

// Loading Ramp: a timber ramp up to a freight car deck (walkable)
const loadRamp = sc('gulch_loading_ramp', 'Loading Ramp', 'A plank ramp with side rails from the ground up to a freight-car or platform deck (1.5 m)', [2.6, 1.5, 4],
  (part, kit) => { const g = kit.group(); const w = kit.wedge(2.4, 1.5, 4, C.woodLight); g.add(w); for (let z = -1.8; z < 2; z += 0.5) g.add(at(kit.box(2.42, 0.04, 0.06, C.woodDark), 0, 1.5 * (z + 2) / 4 + 0.01, z));
    for (const sx of [-1, 1]) { const r = kit.box(0.08, 0.08, 4.2, C.iron); r.position.set(sx * 1.2, 1.5 * 0.5 + 0.9, 0); r.rotation.x = -Math.atan2(1.5, 4); g.add(r); } return g; },
  () => [ramp(2.4, 1.5, 4), ...[-1.2, 1.2].map(x => surface(0.08, 1.58, 4, (u, v) => (0.75 * (1 + v) + 0.08) / 1.58, [x, 0.9, 0], {}, (u, v) => 0.75 * (1 + v) / 1.58))], { scaleMode: 'xyz', tags: ['ramp', 'loading', 'freight', 'wood'] });

// Engine Shed: a riveted iron roof on brick posts (stable shelter, walkable roof)
const shed = sc('gulch_engine_shed', 'Engine Shed', 'An iron-roofed engine shed open at both ends: park trains and handcars out of the sun; the roof is walkable', [8, 6, 10],
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) for (const z of [-4.5, 0, 4.5]) { const p = kit.landBlock(0.8, 5, 0.8, 'gulch_redrock', { scale: S(part) }); p.position.set(sx * 3.6, 0, z); g.add(p); }
    const roof = kit.landBlock(8.4, 0.5, 10.4, 'gulch_ironplate', { scale: S(part) }); roof.position.y = 5; g.add(roof); g.add(rivetRow(kit, 8, 5.25, 5.21, 9));
    g.add(at(stack(kit, 0.35, 1.5), 2, 5.5, -3)); g.add(at(cog(kit, 0.6, 0.15), 0, 4.2, 5.2)); return g; },
  () => { const o = [box(8.4, 0.5, 10.4, [0, 5, 0])]; for (const sx of [-1, 1]) for (const z of [-4.5, 0, 4.5]) o.push(box(0.8, 5, 0.8, [sx * 3.6, 0, z])); return o; }, { scaleMode: 'xyz', tags: ['shed', 'building', 'rail', 'roof'] });

// Wagon Wreck: a tipped prospector wagon (cover + stepping block)
const wreck = sc('gulch_wagon_wreck', 'Wagon Wreck', 'A tipped-over prospector wagon with a cracked wheel: cover from gunfire and a block to hop from', [3.4, 1.8, 2],
  (part, kit) => { const g = kit.group(); const bed = kit.roundedBox(3.2, 1.2, 1.8, 0.06, C.woodLight); bed.rotation.z = 0.08; g.add(bed);
    const w = wagonWheel(kit, 0.6, 0.1); w.position.set(-1.1, 0.6, 1.05); w.rotation.y = Math.PI / 2; g.add(w); const w2 = wagonWheel(kit, 0.6, 0.1); w2.position.set(1.0, 1.5, 1.0); w2.rotation.set(0.6, Math.PI / 2, 0); g.add(w2);
    const can = kit.blob(0.9, C.cream, undefined, 1.5, 0.7, 1); can.position.set(-0.2, 1.1, -0.2); g.add(can); g.userData.fitSolids = 'replace'; return g; },
  () => [box(3.2, 1.3, 1.8)], { tags: ['wagon', 'cover', 'wreck', 'block'] });

export const LAND2 = [tunnel, platform, tipple, tank, crossbuck, oreHeap, arch, hoodoo, telegraph, corral, store, scaffold, canyon, loadRamp, shed, wreck];
