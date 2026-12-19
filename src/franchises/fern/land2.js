// fern Wave 4 land: (1) three Thunderfern soil styles and the 60 universal terrain shapes in jungle-floor style (makeShapeDefs,
// prefix fern_shape_; every shape's Style select still offers every style); (2) signature land and decor: the canopy layer (giant
// trunk, branch walkway, canopy platform, buttress ramp, root arch, hollow log), the volcano layer (basalt columns, lava tube,
// caldera rim, ash cone), the temple layer (glyph wall, broken column, sun altar) and jungle decor (cycad, pitcher plant, glow
// mushrooms, horsetail reeds, amber crystals, nest mound, tusk fence, spine ridge). Scenery only; bottom-centre origin, +Z front.
import * as THREE from 'three';
import { box, cyl, poly, surface, oneWay, ramp } from '../../collision/shapes.js';
import { kit as meshkit } from '../../gfx/meshkit.js';
import { makeShapeDefs, ALL_STYLES } from '../../terrain/shapes.js';
import { FERN, F_, frond } from './models.js';

const TAU = Math.PI * 2;
// ------------------------------------------------------------------ styles + universal shapes
meshkit.registerSoil?.('fern_jungle_floor', { label: 'Jungle floor', top: ['checker', 0x3f9a3a], lip: 0x358a34, body: 0x8a5a36 });
meshkit.registerSoil?.('fern_temple', { label: 'Temple sandstone', top: ['stone', 0xd8c49a], side: ['strata', 0xc8a878], vTile: 2, sideTile: 2 });
meshkit.registerSoil?.('fern_basalt', { label: 'Volcanic basalt', top: ['cracks', 0x6a5a52], side: ['strata', 0x4a3e38], vTile: 2, sideTile: 2, topTile: 2 });
const FERN_STYLES = ['fern_jungle_floor', 'fern_temple', 'fern_basalt', ...ALL_STYLES];
export const SHAPES = makeShapeDefs({ prefix: 'fern_shape_', style: 'fern_jungle_floor', styles: FERN_STYLES, franchise: 'fern' });

// ------------------------------------------------------------------ helpers
const L = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0, ...(extra.scaleLimits ? { scaleLimits: extra.scaleLimits } : {}),
  tags: ['fern', 'jungle', 'scenery', ...(extra.tags || [])], props: extra.props || {}, buildMesh, colliders: colliders || (() => []),
});
const leafy = (kit, r, c) => { const l = kit.blob(r, c, undefined, 1, 0.45, 1); l.castShadow = true; return l; };

// ================================================================== canopy layer
const giantTrunk = L('fern_giant_trunk', 'Giant Trunk', 'The trunk of a canopy giant: a thick buttressed column with moss rings and a leafy crown at the top you can stand on.', [4, 12, 4],
  (part, kit) => { const g = kit.group(); const t = kit.cyl(1.2, 1.5, 11.6, 0x6a4628, 14); g.add(t);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; const b = kit.wedge(0.5, 2.4, 1.4, 0x5a3a22); b.rotation.y = a + Math.PI; b.position.set(Math.sin(a) * 1.75, 0, Math.cos(a) * 1.75); g.add(b); }
    for (const y of [3, 6.5, 9.5]) { const m = kit.trim(kit.cyl(1.36 - y * 0.02, 1.38 - y * 0.02, 0.35, FERN.moss, 14)); m.position.y = y; g.add(m); }
    const crown = kit.cyl(2, 1.6, 0.5, FERN.jungle, 16); crown.position.y = 11.5; g.add(crown);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; const l = leafy(kit, 0.9, i % 2 ? FERN.leaf : FERN.jungle); l.position.set(Math.sin(a) * 2.2, 11.4, Math.cos(a) * 2.2); g.add(l); }
    return g; },
  () => [cyl(1.45, 11.5), cyl(2, 12)], { tags: ['tree', 'trunk', 'canopy', 'big'], tier: 1 });
const branchWalk = L('fern_branch_walkway', 'Branch Walkway', 'A thick mossy branch to run along (along Z), with a few leaf tufts. Narrow: mind your footing.', [1.4, 1, 8],
  (part, kit) => { const g = kit.group(); const b = kit.cyl(0.55, 0.65, 8, 0x6a4628, 10); b.rotation.x = Math.PI / 2; b.position.set(0, 0.6, -4); g.add(b);
    const moss = kit.trim(kit.box(0.7, 0.06, 7.6, FERN.moss)); moss.position.set(0, 1.17, 0); g.add(moss);
    for (const z of [-2.6, 1, 3.2]) { const t = frond(kit, 0.5, FERN.leaf, 4); t.position.set(0.5, 0.9, z); g.add(t); }
    return g; },
  () => [box(1.1, 1.2, 8)], { tags: ['branch', 'walkway', 'canopy', 'narrow'], scaleMode: 'none' });
const canopyPlatform = L('fern_canopy_platform', 'Canopy Platform', 'A round mat of woven leaves on a branch fork: jump up through it from below and land on top.', [4, 1, 4],
  (part, kit) => { const g = kit.group(); const mat = kit.cyl(2, 1.8, 0.3, 0x5a8a2a, 18); mat.position.y = 0.7; g.add(mat);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const l = kit.blob(0.55, i % 2 ? FERN.leaf : FERN.jungle, undefined, 1, 0.25, 1.4); l.position.set(Math.sin(a) * 1.95, 0.72, Math.cos(a) * 1.95); l.rotation.y = a; l.userData.passable='leaf fringe'; g.add(l); }
    for (const sx of [-1, 1]) { const br = kit.cyl(0.12, 0.18, 1.2, 0x6a4628, 6); br.position.set(sx * 0.6, -0.4, 0); br.rotation.z = sx * 0.5; g.add(br); }
    return g; },
  () => [cyl(2,.3,[0,.7,0],{oneWay:true}),
    ...[-1,1].flatMap(s=>Array.from({length:3},(_,i)=>cyl(.17-i*.02,.36,[s*(.6-(i+.5)*.192),-.4+i*.35,0])))], { tags: ['platform', 'one way', 'canopy', 'leaf'], scaleMode: 'none' });
const buttressRamp = L('fern_buttress_ramp', 'Buttress Root Ramp', 'A huge root flaring out of a trunk: a ramp up along +Z with moss on its back.', [2.4, 3, 6],
  (part, kit) => { const g = kit.group(); const w = kit.wedge(2.4, 3, 6, 0x6a4628); g.add(w); const m = kit.trim(kit.wedge(1.4, 3.02, 6.02, FERN.moss)); g.add(m); return g; },
  () => [ramp(2.4, 3, 6)], { tags: ['ramp', 'root', 'canopy'], scaleMode: 'xyz', scaleLimits: [0.25, 16] });
const rootArch = L('fern_root_arch', 'Root Arch', 'Two great roots arching over a path (along Z): walk under, or climb the gentle back of the arch.', [6, 4, 2],
  (part, kit) => { const g = kit.group(); const a = kit.archX(6, 4, 2, 0.9, 0x6a4628); g.add(a); for (const sx of [-1, 1]) { const t = frond(kit, 0.7, FERN.jungle, 5); t.position.set(sx * 2.6, 0, 0.6); t.userData.passable='fronds'; g.add(t); } return g; },
  () => [surface(6,4,2,u=>Math.cos(u*Math.PI/2),[0,0,0],{},u=>Math.max(0, Math.cos(u*Math.PI/2)-.9/4))], { tags: ['arch', 'root', 'gate'], scaleMode: 'uniform' });
const hollowLog = L('fern_hollow_log', 'Hollow Log', 'A fallen hollow log to run through (along Z); the round top is walkable.', [3, 3, 7],
  (part, kit) => { const g = kit.group(); const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 7, 18, 1, true).rotateX(Math.PI / 2).translate(0, 1.5, 0), kit.mat(0x7a5030, { side: THREE.DoubleSide })); shell.castShadow = true; g.add(shell);
    for (const z of [-3.5, 3.5]) { const r = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.5, 18).translate(0, 1.5, z), kit.mat(0xe0b080, { side: THREE.DoubleSide })); g.add(kit.trim(r)); }
    const floor = kit.box(2.2, 0.3, 7, 0x5a3a22); g.add(floor); const moss = kit.trim(kit.box(1.4, 0.06, 5, FERN.moss)); moss.position.set(0.3, 2.98, 0); g.add(moss);
    return g; },
  () => [box(2.2, 0.3, 7), box(0.4, 2.4, 7, [-1.35, 0.3, 0]), box(0.4, 2.4, 7, [1.35, 0.3, 0]), box(2.4, 0.4, 7, [0, 2.6, 0])], { tags: ['log', 'tunnel', 'passage'], scaleMode: 'none' });

// ================================================================== volcano layer
const basalt = L('fern_basalt_columns', 'Basalt Columns', 'A cluster of hexagonal basalt columns at different heights: a natural staircase.', [4, 3, 4],
  (part, kit) => { const g = kit.group(); const cols = [[0, 0, 3], [1.2, 0.7, 2.2], [-1.2, 0.7, 1.6], [0, -1.4, 1], [1.2, -0.7, 2.6], [-1.2, -0.7, 0.6]];
    for (const [x, z, h] of cols) { const c = kit.cyl(0.66, 0.68, h, x > 0 ? 0x4a3e38 : 0x5a4c44, 6); c.position.set(x, 0, z); g.add(c); const cap = kit.trim(kit.cyl(0.6, 0.6, 0.04, 0x6a5a52, 6)); cap.position.set(x, h, z); g.add(cap); }
    return g; },
  () => [[0, 0, 3], [1.2, 0.7, 2.2], [-1.2, 0.7, 1.6], [0, -1.4, 1], [1.2, -0.7, 2.6], [-1.2, -0.7, 0.6]].map(([x, z, h]) => cyl(0.62, h, [x, 0, z])), { tags: ['basalt', 'volcano', 'stairs', 'columns'] });
const lavaTube = L('fern_lava_tube', 'Lava Tube', 'A cooled lava tube (along Z): a black rock tunnel with glowing cracks; walk through or over it.', [5, 4, 8],
  (part, kit) => { const g = kit.group(); const a = kit.archX(5, 4, 8, 1, 0x3a302c); g.add(a);
    for (const [sx, y] of [[-1, 0.9], [1, 1.7], [-1, 2.7]]) { const ax = (5 / Math.PI) * Math.acos(y / 4); const m = (4 * Math.PI / 5) * Math.sin(Math.PI * ax / 5); const c = kit.trim(kit.box(0.08, 0.9, 6, FERN.lava, { emissive: FERN.lava, emissiveIntensity: 0.8 }), 2); c.position.set(sx * (ax + 0.03), y, 0); c.rotation.z = sx * Math.atan2(1, m); g.add(c); } // cracks lie on the arch's outer skin
    return g; },
  () => [surface(5,4,8,u=>Math.cos(u*Math.PI/2),[0,0,0],{},u=>Math.max(0, Math.cos(u*Math.PI/2)-.25))], { tags: ['volcano', 'tunnel', 'lava'], scaleMode: 'uniform', tier: 1 });
// Trace the inside and outside of the same quarter circle for the rim and
// the collider. Previously the lid faced -Z and left the rock wall open.
const rimArc = r => Array.from({length:21},(_,i)=>[-3.6+r*Math.sin(i*Math.PI/40),-3.6+r*Math.cos(i*Math.PI/40)]);
const rimPoints = [...rimArc(7.6),...rimArc(7).reverse()];
const calderaRim = L('fern_caldera_rim', 'Caldera Rim', 'A curved segment of a crater wall (a quarter ring): line them up to ring an arena.', [8, 3, 8],
  (part, kit) => {
    const path=new THREE.Shape(rimPoints.map(([x,z])=>new THREE.Vector2(x,-z)));
    const geo=new THREE.ExtrudeGeometry(path,{depth:3,bevelEnabled:false}).rotateX(-Math.PI/2);
    const wall=new THREE.Mesh(geo,[kit.mat(0x6a5a52),kit.mat(0x4a3e38)]);
    wall.castShadow=wall.receiveShadow=true;
    return kit.group(wall);
  },
  () => [poly(rimPoints,3)], { tags: ['volcano', 'crater', 'wall', 'arena'], scaleMode: 'none' });
const ashCone = L('fern_ash_cone', 'Ash Cone', 'A small smoking cinder cone: a walkable hill with a hot glowing vent on top (decor).', [5, 2.5, 5],
  (part, kit) => { const g = kit.group(); const c = kit.cyl(0.9, 2.5, 2.4, 0x5a4c44, 16); g.add(c); const v = kit.trim(kit.cyl(0.6, 0.6, 0.05, FERN.lava, 12, { emissive: FERN.lava, emissiveIntensity: 1 }), 2); v.position.y = 2.4; g.add(v); return g; },
  () => [surface(5, 2.4, 5, (u, v) => { const r = Math.hypot(u, v); return r > 1 ? 0 : r < 0.36 ? 1 : 1 - (r - 0.36) / 0.64; })], { tags: ['volcano', 'hill', 'cinder'] });

// ================================================================== temple layer
const glyphWall = L('fern_glyph_wall', 'Glyph Wall', 'A carved temple wall with a band of clay glyphs (dino, sun, egg) and a vine trailing over it.', [4, 3, 0.8],
  (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(4, 3, 0.8, 'stone', 0.08));
    for (let i = 0; i < 5; i++) { const gl = kit.trim(kit.box(0.42, 0.42, 0.06, i % 2 ? FERN.clay : FERN.dark)); gl.position.set(-1.6 + i * 0.8, 1.6, 0.42); gl.rotation.z = i % 2 ? Math.PI / 4 : 0; g.add(gl); }
    const band = kit.trim(kit.box(3.6, 0.12, 0.05, FERN.clayDark)); band.position.set(0, 1.2, 0.42); g.add(band); const band2 = band.clone(); band2.position.y = 2.1; g.add(band2);
    return g; },
  () => [box(4, 3, 0.8)], { tags: ['temple', 'wall', 'glyph'], scaleMode: 'uniform' });
const brokenColumn = L('fern_broken_column', 'Broken Column', 'A toppled temple column: the standing stump and its fallen drum (both solid).', [3, 2.4, 2],
  (part, kit) => { const F = F_(kit); const g = kit.group(); const base = F.panel(1.4, 0.3, 1.4, 'stone', 0.04); base.position.x = -0.6; g.add(base); const st = kit.cyl(0.5, 0.55, 2, FERN.stone, 12); st.position.set(-0.6, 0.3, 0); g.add(st);
    const drum = kit.cyl(0.5, 0.5, 1.2, 0xb8aa8e, 12); drum.rotation.z = Math.PI / 2; drum.position.set(1.4, 0, 0.2); g.add(drum); return g; },
  () => [box(1.4, 0.3, 1.4, [-0.6, 0, 0]), cyl(0.55, 2.3, [-0.6, 0, 0]), box(1.2, 1, 1, [0.8, 0, 0.2])], { tags: ['temple', 'ruin', 'column'] });
const sunAltar = L('fern_sun_altar', 'Sun Altar', 'A stepped altar with an amber sun disc: a stage for an idol, a key item or a boss reward.', [3, 1.4, 3],
  (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(3, 0.6, 3, 'stone', 0.05)); const t = F.panel(2, 0.6, 2, 'stone', 0.05); t.position.y = 0.6; g.add(t);
    const disc = kit.trim(kit.cyl(0.6, 0.6, 0.06, FERN.amber, 20, { emissive: FERN.amber, emissiveIntensity: 0.5 })); disc.position.y = 1.2; g.add(disc);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const ray = kit.trim(kit.box(0.08, 0.04, 0.35, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.4 })); ray.position.set(Math.sin(a) * 0.8, 1.2, Math.cos(a) * 0.8); ray.rotation.y = a; g.add(ray); }
    return g; },
  () => [box(3, 0.6, 3), box(2, 1.2, 2)], { tags: ['temple', 'altar', 'sun', 'stage'] });

// ================================================================== jungle decor
const cycad = L('fern_cycad', 'Cycad', 'A stout prehistoric cycad: a scaly trunk with a crown of stiff fronds (the trunk is solid).', [2.4, 2.6, 2.4],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const s = kit.cyl(0.34 - i * 0.02, 0.4 - i * 0.02, 0.42, i % 2 ? 0x7a5a36 : 0x8a6a40, 10); s.position.y = i * 0.4; g.add(s); }
    const cr = kit.group(); cr.position.y = 1.62; g.add(cr); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const f = kit.group(); f.rotation.y = a; const l = kit.blob(0.2, i % 2 ? FERN.jungle : FERN.dark, undefined, 0.6, 0.15, 5); l.position.set(0, 0.2, 1.1); l.rotation.x = -0.5; f.add(l); cr.add(f); }
    const cone = kit.cone(0.22, 0.5, FERN.clay, 8); cone.position.y = 1.6; g.add(cone); return g; },
  () => [cyl(0.38, 1.6)], { tags: ['plant', 'tree', 'decor'] });
const pitcher = L('fern_pitcher_plant', 'Giant Pitcher Plant', 'A tall pitcher plant with a lidded cup (decor; the stem is solid).', [1.4, 2.4, 1.4],
  (part, kit) => { const g = kit.group(); const st = kit.cyl(0.08, 0.1, 0.9, FERN.jungle, 6); g.add(st); const cup = kit.cyl(0.42, 0.26, 1.2, 0x9a3a4a, 14); cup.position.y = 0.9; g.add(cup);
    const rim = kit.trim(kit.torus(0.42, 0.06, 0xd8a83a)); rim.rotation.x = Math.PI / 2; rim.geometry.translate(0, -(0.42 + 0.06), 0); rim.position.y = 2.1; g.add(rim);
    const lid = kit.blob(0.36, 0x7a2a3a, undefined, 1, 0.2, 1); lid.position.set(0, 2.25, -0.25); lid.rotation.x = -0.6; g.add(lid);
    for (const a of [0.6, 2.8, 4.6]) { const l = kit.blob(0.24, FERN.leaf, undefined, 0.5, 0.12, 1.8); l.position.set(Math.sin(a) * 0.4, 0.1, Math.cos(a) * 0.4); l.rotation.y = a; g.add(l); }
    return g; },
  () => [cyl(0.42, 2.1)], { tags: ['plant', 'decor', 'carnivorous'] });
const glowShrooms = L('fern_glow_mushrooms', 'Glow Mushrooms', 'A clump of glowing teal mushrooms for caves and night (decor, not solid).', [1.6, 1.2, 1.6],
  (part, kit) => { const g = kit.group(); for (const [x, z, h, r] of [[0, 0, 1, 0.42], [0.55, 0.3, 0.6, 0.28], [-0.5, 0.35, 0.5, 0.24], [0.2, -0.55, 0.7, 0.3]]) { const s = kit.cyl(r * 0.25, r * 0.3, h, 0xe8e0c8, 8); s.position.set(x, 0, z); g.add(s); const c = kit.blob(r, FERN.teal, { emissive: kit.col(FERN.teal), emissiveIntensity: 0.6 }, 1, 0.5, 1); c.position.set(x, h - r * 0.2, z); g.add(c); } return g; },
  null, { tags: ['plant', 'decor', 'glow', 'cave', 'mushroom'] });
const reeds = L('fern_horsetail_reeds', 'Horsetail Reeds', 'Jointed prehistoric reeds for pond edges and tar flats (decor, not solid).', [1.6, 2, 1.6],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.2 + (i % 3) * 0.22, h = 1.2 + ((i * 0.37) % 1) * 0.8; const s = kit.cyl(0.035, 0.045, h, i % 2 ? FERN.lime : FERN.moss, 5); s.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); g.add(s); const tip = kit.cone(0.05, 0.16, 0x8a6a40, 5); tip.position.set(Math.sin(a) * r, h, Math.cos(a) * r); g.add(tip); } return g; },
  null, { tags: ['plant', 'decor', 'reeds', 'pond'] });
const amberCrystals = L('fern_amber_crystals', 'Amber Crystals', 'A glowing cluster of raw amber spikes (decor; the base is solid).', [1.6, 1.6, 1.6],
  (part, kit) => { const g = kit.group(); g.userData.fitSolids='replace'; const base = kit.blob(0.6, FERN.stoneDark, undefined, 1.2, 0.35, 1.2); g.add(base);
    for (const [x, z, h, tx, tz] of [[0, 0, 1.4, 0, 0], [0.35, 0.2, 0.9, 0.3, 0.2], [-0.35, 0.15, 0.8, -0.35, 0.1], [0.05, -0.4, 1, 0, -0.35]]) { const c = kit.cone(0.16, h, FERN.amber, 6, { emissive: kit.col(FERN.amber), emissiveIntensity: 0.5, transparent: true, opacity: 0.9 }); c.position.set(x, 0.3, z); c.rotation.set(tz, 0, -tx); g.add(c); }
    return g; },
  null, { tags: ['amber', 'crystal', 'decor', 'glow'] });
const nestMound = L('fern_nest_mound', 'Nest Mound', 'A giant woven nest: a low walkable mound with a hollow in the middle (put eggs in it).', [4, 1.2, 4],
  (part, kit) => { const g = kit.group(); const tor = kit.torus(1.4, 0.55, 0x9a7a4a); tor.rotation.x = Math.PI / 2; tor.geometry.translate(0, -(1.4 + 0.55), 0); g.add(tor); const bed = kit.cyl(1.2, 1.3, 0.3, 0x7a5a36, 16); g.add(bed);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; const st = kit.trim(kit.cyl(0.04, 0.04, 1.2, 0xc8a870, 4)); st.rotation.z = Math.PI / 2; st.rotation.y = a + 0.6; st.position.set(Math.sin(a) * 1.4, 1.02, Math.cos(a) * 1.4); g.add(st); }
    return g; },
  () => [surface(4, 1.1, 4, (u, v) => { const r = Math.hypot(u, v); return r > 1 ? 0 : r < 0.6 ? 0.28 : Math.max(0.28, 1 - Math.abs(r - 0.7) / 0.3); })], { tags: ['nest', 'egg', 'mound'] });
const tuskFence = L('fern_tusk_fence', 'Tusk Fence', 'A fence of curved bone tusks lashed to a rail (along X): a pen wall for raptors.', [4, 1.6, 0.6],
  (part, kit) => { const g = kit.group(); const rail = kit.cyl(0.08, 0.08, 4, 0x8a6a40, 6); rail.rotation.z = Math.PI / 2; rail.position.set(2, 0.9, 0); g.add(rail);
    for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.09, 6, 10, Math.PI / 2), kit.mat(FERN.bone)); t.castShadow = true; t.rotation.y = Math.PI / 2; t.position.set(-1.6 + i * 0.8, 0, 0); g.add(t); }
    return g; },
  () => [box(4,.16,.16,[0,.82,0]),...Array.from({length:5},(_,i)=>
    surface(.18,.89,.89,(u,v)=>Math.sqrt(Math.max(0,1-((1-v)/2)**2)),[-1.6+i*.8,0,-.445],{},
      (u,v)=>Math.sqrt(Math.max(0,(.71/.89)**2-((1-v)/2)**2))))], { tags: ['bone', 'fence', 'pen', 'wall'], scaleMode: 'none' });
const spineRidge = L('fern_spine_ridge', 'Spine Ridge', 'The half-buried back of a giant fossil: a hump of vertebrae with tall dorsal plates along Z. Walk the spine.', [2, 2.6, 8],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 7; i++) { const z = -3 + i; const h = 0.6 + Math.sin(((i + 0.5) / 7) * Math.PI) * 0.6; const v = kit.roundedBox(1.4, h, 0.9, 0.2, FERN.bone); v.position.set(0, 0, z); g.add(v); const p = kit.cone(0.3, 0.9, 0xe0d4b8, 4); p.scale.z = 0.3; p.position.set(0, h, z); g.add(p); } return g; },
  () => { const out = []; for (let i = 0; i < 7; i++) out.push(box(1.4, 0.6 + Math.sin(((i + 0.5) / 7) * Math.PI) * 0.6, 0.9, [0, 0, -3 + i])); return out; }, { tags: ['bone', 'fossil', 'spine', 'path'], scaleMode: 'none' });

export const LAND2 = [giantTrunk, branchWalk, canopyPlatform, buttressRamp, rootArch, hollowLog, basalt, lavaTube, calderaRim, ashCone, glyphWall, brokenColumn, sunAltar, cycad, pitcher, glowShrooms, reeds, amberCrystals, nestMound, tuskFence, spineRidge];
