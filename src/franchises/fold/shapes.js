// fold Wave 4: terrain in the Paperfold style.
//  - four paper soils registered on the shared meshkit (fold_card white card + corrugated kraft edge, fold_graph graph paper,
//    fold_washi dotted washi, fold_kraft brown kraft): any terrain shape, ribbon or patch can use them by style name.
//  - the 60 universal shapes as fold_shape_* (default style fold_card; every style selectable), via makeShapeDefs.
//  - 16 signature land / desk-scale / paper-nature pieces (fold_w4_*): walkable ones carry surface colliders that follow the
//    folds you see; large surfaces tile per world metre (kit.tiled) so they stay crisp at any scale.
import * as THREE from 'three';
import { kit as KIT } from '../../gfx/meshkit.js';
import { makeShapeDefs, ALL_STYLES } from '../../terrain/shapes.js';
import { box, cyl, surface, stairs, poly } from '../../collision/shapes.js';
import { partScale, stepsFor, stairMeshes } from '../../terrain/index.js';
import { str, num } from '../../parts/mech_util.js';
import { C, sheet, tri, facet, pyramid, crease, pencil, lantern, inkRim, at, M, G } from './models.js';

export const FOLD_SOILS = {
  fold_card: { label: 'Paper card', top: ['paper', 0xf7f3ea], side: ['stripes', 0xd8c4a0], lip: 0xefe6d2, sideTile: 0.5 },
  fold_graph: { label: 'Graph paper', top: ['grid', 0xf4f7ff], side: ['paper', 0xe3d2b0], topTile: 2 },
  fold_washi: { label: 'Washi tape', top: ['dots', 0xffc2cf], side: ['paper', 0xf0d9de] },
  fold_kraft: { label: 'Kraft paper', top: ['paper', 0xc8a26b], side: ['paper', 0xa88552] },
};
for (const [k, v] of Object.entries(FOLD_SOILS)) KIT.registerSoil(k, v);
const STYLES = [...Object.keys(FOLD_SOILS), ...ALL_STYLES];
export const SHAPES = makeShapeDefs({ prefix: 'fold_shape_', style: 'fold_card', styles: STYLES, franchise: 'fold' }).map((d) => ({ ...d, tags: [...d.tags, 'paper', 'fold'] }));

// ------------------------------------------------------------------ signature land
const L = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', 'paper', ...(extra.tags || [])], props: extra.props || {}, buildMesh, colliders,
});
const tiledSurf = (kit, w, h, d, top, mat, part, res = 24) => { // closed solid under a height field top(u,v) in 0..1 (matches surface())
  const geo = new THREE.BoxGeometry(w, h, d, res, 1, res); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) { const u = p.getX(i) / (w / 2), v = p.getZ(i) / (d / 2); p.setY(i, h * Math.max(0.02, top(u, v))); } else p.setY(i, 0); }
  geo.computeVertexNormals(); return kit.tiled(geo, mat, { scale: partScale(part), tile: 1, mode: 'box' }); // box: steep stretched slopes keep their texel density
};
const card = (kit) => kit.soilInfo('fold_card');
const ring3 = (kit, R, r, c) => kit.mesh(G(`fr${R}_${r}`, () => new THREE.TorusGeometry(R, r, 8, 28)), c); // centred torus (kit.torus is bottom-centred)
const FLOWER = { pink: C.pink, gold: C.yellow, violet: C.purple, orange: C.orange };

const valleyTop = (u) => 0.25 + 0.75 * Math.abs(u);
export const valleyFold = L('fold_w4_valley', 'Folded Valley', 'A sheet creased into a V: two slopes meeting at a crease. Walk down one side and up the other, or scale it into a canyon', [6, 2, 6],
  (part, kit) => { const g = kit.group(); g.add(tiledSurf(kit, 6, 2, 6, valleyTop, card(kit).top, part)); const c = crease(kit, 6, false, C.red); c.position.y = 0.51; g.add(c); return g; },
  () => [surface(6, 2, 6, valleyTop)], { tags: ['valley', 'crease', 'slope', 'v shape'] });
const zigTop = (u, v) => 0.35 + 0.65 * Math.abs(((v + 1) * 2) % 2 - 1);
export const zigzagPath = L('fold_w4_zigzag', 'Zig-Zag Screen Path', 'A concertina-folded walkway: rolling crease hills along its length. Rolling pins and balls bounce along it', [3, 1.2, 8],
  (part, kit) => { const g = kit.group(); g.add(tiledSurf(kit, 3, 1.2, 8, zigTop, M(kit, 'grid'), part, 32)); return g; },
  () => [surface(3, 1.2, 8, zigTop)], { tags: ['path', 'concertina', 'hills', 'walkway'] });
export const concertinaStair = L('fold_w4_concertina_stair', 'Concertina Stair', 'A folded-paper staircase: scale it taller and it gains more steps instead of fatter ones', [2.5, 2.5, 4],
  (part, kit) => { const n = stepsFor(part, 5); return stairMeshes(kit, 2.5, 2.5, 4, n, [M(kit, C.cream), M(kit, 'kraft')], partScale(part), 1); },
  (part) => stairs(2.5, 2.5, 4, Math.min(64, stepsFor(part, 5))), { tags: ['stairs', 'steps', 'climb'] });
export const craftCliff = L('fold_w4_cliff', 'Papercraft Cliff', 'A low-poly papercraft rock face: crisp facets you can stand on top of', [4, 4, 4],
  (part, kit) => { const g = kit.group(); const b = kit.box(4, 3.2, 4, M(kit, C.kraftLight)); g.add(b); const top = facet(kit, 2.3, C.kraft, 0.95, 0.3, 0.95); top.position.y = 2.8; g.add(top);
    for (const [x, z, s] of [[-1.6, 1.6, 1], [1.7, -1.5, 0.8], [1.5, 1.7, 0.7], [-1.7, -1.4, 0.9]]) { const f = facet(kit, 0.8 * s, C.card, 1, 1.6, 1); f.position.set(x, 0, z); g.add(f); } return g; },
  () => [box(4, 3.4, 4)], { tags: ['cliff', 'rock', 'low poly', 'wall'] });
export const notebookFloor = L('fold_w4_notebook', 'Notebook Floor', 'A giant ring-bound notebook to walk on: ruled pages and a spiral binding along one edge', [6, 0.6, 8],
  (part, kit) => { const g = kit.group(); const pg = kit.tiledBox(6, 0.5, 8, M(kit, 'grid'), { scale: partScale(part), tile: 2 }); g.add(pg); const cov = kit.tiledBox(6.2, 0.1, 8.2, M(kit, C.blue), { scale: partScale(part), tile: 2 }); cov.position.y = -0.08; g.add(cov);
    const sc = partScale(part); const n = Math.min(40, Math.max(4, Math.round(8 * sc[2] / 0.8))); for (let i = 0; i < n; i++) { const r = ring3(kit, 0.18, 0.035, C.steel); r.rotation.y = Math.PI / 2; r.position.set(-3, 0.5, -4 + (i + 0.5) * (8 / n)); r.scale.set(1 / sc[0], 1 / sc[1], 1 / sc[2]); g.add(r); } return g; },
  () => [box(6, 0.5, 8)], { tags: ['floor', 'notebook', 'ground', 'platform'] });
const bookTop = (u) => 0.55 + 0.45 * Math.pow(Math.abs(u), 0.6) * (1 - 0.1 * Math.abs(u));
export const openBook = L('fold_w4_open_book', 'Open Book Plateau', 'A huge open book lying on the desk: the pages curl up from the spine into gentle slopes', [8, 1.6, 6],
  (part, kit) => { const g = kit.group(); g.add(tiledSurf(kit, 8, 1.6, 6, bookTop, M(kit, C.cream), part)); const cover = kit.tiledBox(8.4, 0.12, 6.3, M(kit, C.red), { scale: partScale(part), tile: 2 }); g.add(cover); const sp = kit.box(0.3, 0.9, 6.3, C.red); g.add(sp); return g; },
  () => [surface(8, 1.6, 6, bookTop)], { tags: ['book', 'plateau', 'pages', 'hill'] });
export const cardTower = L('fold_w4_card_tower', 'House of Cards', 'A three-storey tower of playing cards: flat card floors between leaning card walls. Hop up storey by storey', [4, 4.5, 4],
  (part, kit) => { const g = kit.group(); for (let s = 0; s < 3; s++) { const w = 4 - s * 1.1, y = s * 1.5; for (const sx of [-1, 1]) { const c = sheet(kit, 0.04, 1.5, w * 0.9, s % 2 ? C.red : C.paper); c.position.set(sx * (w / 2 - 0.3), y, 0); c.rotation.z = sx * 0.18; g.add(c); } const fl = sheet(kit, w, 0.05, w, C.paper); fl.position.y = y + 1.45; g.add(fl); const pip = tri(kit, 0.3, 0.35, C.red); pip.rotation.x = -Math.PI / 2; pip.position.set(0, y + 1.51, 0); g.add(pip); } return g; },
  () => [0, 1, 2].map((s) => box(4 - s * 1.1, 0.1, 4 - s * 1.1, [0, s * 1.5 + 1.4, 0])), { tags: ['cards', 'tower', 'platforms', 'stack'], scaleMode: 'uniform' });
export const envelopeCave = L('fold_w4_envelope_cave', 'Envelope Cave', 'A giant envelope propped open: walk inside the flap tunnel or climb its back', [4, 3, 5],
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const w = sheet(kit, 0.15, 2.4, 5, C.cream); w.position.x = sx * 1.9; g.add(w); } const roof = sheet(kit, 4, 0.15, 5, C.cream); roof.position.y = 2.4; g.add(roof); const flap = tri(kit, 4, 1.6, C.cream); flap.position.set(0, 2.55, 2.5); flap.rotation.x = -0.4; g.add(flap); const seal = kit.cyl(0.35, 0.35, 0.08, C.red, 16); seal.rotation.x = Math.PI / 2; seal.position.set(0, 2.7, 2.65); g.add(seal); return g; },
  () => [box(0.15, 2.4, 5, [-1.9, 0, 0]), box(0.15, 2.4, 5, [1.9, 0, 0]), box(4, 0.2, 5, [0, 2.4, 0])], { tags: ['cave', 'tunnel', 'envelope', 'arch'], scaleMode: 'uniform' });
export const deskLamp = L('fold_w4_desk_lamp', 'Desk Lamp', 'A towering desk lamp: its warm cone of light lights the scene (stand-on base and head)', [3, 6, 3],
  (part, kit) => { const g = kit.group(); const base = kit.cyl(1.4, 1.5, 0.4, C.ink, 24); g.add(base); const arm1 = kit.cyl(0.12, 0.12, 3.2, C.steel, 8); arm1.position.y = 0.4; arm1.rotation.z = 0.35; g.add(arm1); const arm2 = kit.cyl(0.1, 0.1, 2.6, C.steel, 8); arm2.position.set(-1.1, 3.3, 0); arm2.rotation.z = -1.1; g.add(arm2);
    const head = kit.cone(0.9, 1.1, C.red, 20); head.rotation.z = Math.PI + 0.5; head.position.set(1.3, 4.7, 0); g.add(head); const bulb = kit.sphere(0.35, kit.mat(0xfff2c0, { emissive: 0xffe9a0, emissiveIntensity: 1 })); bulb.position.set(1.4, 4.1, 0); bulb.castShadow = false; g.add(bulb);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4, 24, 1, true), kit.mat(0xfff2c0, { transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })); cone.position.set(1.8, 2.1, 0); cone.castShadow = false; cone.userData.passable = 'lamp light'; g.add(cone); return g; },
  () => [cyl(1.5, 0.4)], { tags: ['lamp', 'light', 'desk', 'tall'], scaleMode: 'uniform' });
export const pencilPot = L('fold_w4_pencil_pot', 'Pencil Pot Tower', 'A tall pot of giant pencils: climb its rim, perch on the pencil tips', [3, 6, 3],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(1.3, 1.2, 3, M(kit, 'stripes'), 20)); const rim = ring3(kit, 1.3, 0.1, C.ink); rim.rotation.x = Math.PI / 2; rim.position.y = 3; g.add(rim);
    const cols = [C.yellow, C.red, C.blue, C.green, C.purple]; for (let i = 0; i < 5; i++) { const a = i * 1.26, p = pencil(kit, 2.4 + (i % 3) * 0.6, 0.2, cols[i]); p.position.set(Math.cos(a) * 0.6, 2.2, Math.sin(a) * 0.6); p.rotation.set(Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15); g.add(p); } return g; },
  () => [cyl(1.3, 3)], { tags: ['pencils', 'tower', 'pot', 'climb'], scaleMode: 'uniform' });
export const staplerArch = L('fold_w4_stapler_arch', 'Stapler Arch', 'A giant open stapler: run through underneath or ride along its spine', [2, 2.6, 7],
  (part, kit) => { const g = kit.group(); const base = kit.roundedBox(2, 0.4, 7, 0.1, kit.mat(C.ink)); g.add(base); const top = kit.roundedBox(1.9, 0.5, 6.5, 0.12, kit.mat(C.red)); top.position.set(0, 2.1, 0.2); g.add(top); const hinge = kit.box(1.9, 2.1, 0.8, C.steelDark); hinge.position.z = -3.1; g.add(hinge); const nose = kit.box(1.6, 0.1, 0.6, C.steel); nose.position.set(0, 2.05, 3.3); g.add(nose); return g; },
  () => [box(2, 0.4, 7), box(1.9, 0.5, 6.5, [0, 2.1, 0.2]), box(1.9, 2.1, 0.8, [0, 0, -3.1])], { tags: ['stapler', 'arch', 'tunnel', 'desk'], scaleMode: 'uniform' });
const palettePts = [[-3, -1.2], [-2.2, -2], [0, -2.2], [2.4, -1.8], [3.1, -0.2], [2.4, 1.6], [0.6, 2], [-0.4, 1.1], [-1.6, 1.8], [-3, 0.8]];
export const paintPalette = L('fold_w4_palette', 'Paint Palette Island', 'A painter\'s palette lying flat: a kidney-shaped island with paint wells', [6.4, 0.5, 4.4],
  (part, kit) => { const g = kit.group(); const sh = new THREE.Shape(palettePts.map(([x, z]) => new THREE.Vector2(x, -z))); const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false, curveSegments: 4 }); geo.rotateX(-Math.PI / 2); g.add(kit.mesh(geo, M(kit, C.wood)));
    const cols = [C.red, C.blue, C.yellow, C.green, C.purple]; [[-2, -0.8], [-0.6, -1.4], [1, -1.3], [2.2, -0.3], [1.8, 1.0]].forEach(([x, z], i) => { const d = kit.cyl(0.42, 0.42, 0.06, cols[i], 16); d.position.set(x, 0.5, z); g.add(d); }); const hole = kit.cyl(0.35, 0.35, 0.07, C.ink, 16); hole.position.set(-2.1, 0.5, 0.8); g.add(hole); return g; },
  () => [poly(palettePts, 0.5)], { tags: ['palette', 'island', 'paint', 'platform'], scaleMode: 'xyz' });
export const quilledFlower = L('fold_w4_quilled_flower', 'Quilled Flower', 'A flower of rolled paper coils on a wire stem (decor)', [1.2, 1.6, 1.2],
  (part, kit) => { const g = kit.group(); const st = kit.cyl(0.03, 0.03, 1.2, C.green, 5); g.add(st); const c = FLOWER[str(part, 'color', 'pink')] ?? C.pink;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const coil = ring3(kit, 0.16, 0.035, c); coil.position.set(Math.cos(a) * 0.3, 1.3, Math.sin(a) * 0.3); coil.rotation.set(Math.PI / 2, 0, a); g.add(coil); } const mid = ring3(kit, 0.1, 0.04, C.yellow); mid.rotation.x = Math.PI / 2; mid.position.y = 1.32; g.add(mid);
    const leaf = tri(kit, 0.3, 0.5, C.green); leaf.position.set(0.05, 0.4, 0); leaf.rotation.z = -0.6; g.add(leaf); return g; },
  null, { tags: ['flower', 'quilling', 'decor', 'plant'], scaleMode: 'uniform', props: { color: { type: 'select', label: 'Colour', options: ['pink', 'gold', 'violet', 'orange'], default: 'pink' } } });
export const cutoutMountains = L('fold_w4_backdrop', 'Cut-Out Mountain Backdrop', 'Three layers of cut-paper mountains standing behind the level: instant depth for skylines (decor, no collision)', [16, 8, 3],
  (part, kit) => { const g = kit.group(); g.userData.passable = 'distant painted skyline'; const cols = [0x9fb8e0, 0x7f9ccc, 0x5f7fb0]; for (let l = 0; l < 3; l++) { const sh = new THREE.Shape(); sh.moveTo(-8, 0); const n = 5 + l; for (let i = 0; i <= n; i++) sh.lineTo(-8 + (16 * i) / n, (i % 2 ? 7 - l * 1.6 : 3.5 - l) * (0.8 + 0.2 * Math.sin(i * 3.1 + l))); sh.lineTo(8, 0); const m = kit.mesh(new THREE.ShapeGeometry(sh), kit.mat(cols[l], { side: THREE.DoubleSide })); m.position.z = -l * 1.2; g.add(m); } return g; },
  null, { tags: ['backdrop', 'mountains', 'sky', 'decor', 'parallax'], scaleMode: 'uniform' });
export const honeycombTree = L('fold_w4_honeycomb_tree', 'Honeycomb Ball Tree', 'A tree whose crown is a folded tissue honeycomb ball (decor; the trunk is solid)', [2.6, 4.4, 2.6],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.18, 0.26, 2.4, C.kraft, 8)); const crown = kit.group(); crown.position.y = 3.2; g.add(crown); for (let i = 0; i < 8; i++) { const r = 1.15 * Math.sin(((i + 0.5) / 8) * Math.PI); const d = kit.cyl(r, r, 0.12, i % 2 ? C.pink : 0xffb3c8, 16); d.position.y = -1.1 + i * 0.29; crown.add(d); } return g; },
  () => [cyl(0.25, 2.4)], { tags: ['tree', 'honeycomb', 'tissue', 'decor'], scaleMode: 'uniform' });
export const paperGarland = L('fold_w4_garland', 'Paper Garland', 'A string of folded paper flags between two posts (decor)', [8, 3.4, 0.4],
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.08, 3.4, C.wood, 6); p.position.x = sx * 4; g.add(p); } const cols = [C.red, C.yellow, C.blue, C.green, C.pink]; for (let i = 0; i < 13; i++) { const x = -3.7 + (i * 7.4) / 12, y = 3.2 - 0.6 * Math.sin(((i) / 12) * Math.PI); const f = tri(kit, 0.4, 0.5, cols[i % 5]); f.rotation.z = Math.PI; f.position.set(x, y, 0); g.add(f); } return g; },
  () => [cyl(0.1, 3.4, [-4, 0, 0]), cyl(0.1, 3.4, [4, 0, 0])], { tags: ['garland', 'flags', 'festival', 'decor'], scaleMode: 'uniform' });
export const cuttingMat = L('fold_w4_cutting_mat', 'Cutting Mat Floor', 'A green self-healing cutting mat with a measuring grid that tiles per metre at any size', [8, 0.3, 8],
  (part, kit) => { const g = kit.group(); g.add(kit.tiledBox(8, 0.3, 8, M(kit, 'checker'), { scale: partScale(part), tile: 2 })); const sc = partScale(part); const rim = inkRim(kit, 8, 8, 0.3, 0.06); rim.scale.set(1, 1 / sc[1], 1); g.add(rim); return g; },
  () => [box(8, 0.3, 8)], { tags: ['floor', 'mat', 'grid', 'ground'] });

export const LAND2 = [valleyFold, zigzagPath, concertinaStair, craftCliff, notebookFloor, openBook, cardTower, envelopeCave, deskLamp, pencilPot, staplerArch, paintPalette, quilledFlower, cutoutMountains, honeycombTree, paperGarland, cuttingMat];

// Fit the individual rigid pieces so gaps and curved outlines remain traversable.
for (const def of [craftCliff, cardTower, deskLamp]) def.fitSolids = 'replace';
