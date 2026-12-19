// gloom Wave 4 land: the universal shapes pack in four Gloomwick styles (registered soils) + the MANSION ROOM KIT (2 m grid) and grounds.
// Soils (kit.registerSoil, registered lazily the first time any gloom piece builds; idempotent):
//   gloom_graveyard  dark mossy grave turf (default of every gloom_shape_*)
//   gloom_boards     violet-stained manor floorboards
//   gloom_checker    black-and-bone checker tiles (halls, ballrooms)
//   gloom_crypt      cold crypt stone
// Every room-kit piece carries the Light rule select (light.js): a wall that is only there in the dark, a floor only in the light...
import * as THREE from 'three';
import { box, cyl, oneWay, stairs } from '../../collision/shapes.js';
import { makeShapeDefs } from '../../terrain/shapes.js';
import { GL, gk, emis, ghostMat, cobweb, moon } from './models.js';
import { LIGHT_RULE_PROP } from './light.js';

let soils = false;
export function gloomSoils(kit) {
  if (soils || !kit?.registerSoil) return; soils = true;
  kit.registerSoil('gloom_graveyard', { label: 'Grave turf', top: ['checker', 0x5a7a52], side: ['stone', 0x4a4058], sideTile: 2, vTile: 2 });
  kit.registerSoil('gloom_boards', { label: 'Manor boards', top: ['planks', 0x7a5468], side: ['planks', 0x4a3448] });
  kit.registerSoil('gloom_checker', { label: 'Hall checker', top: ['checker', 0xe8e0d0], side: ['stone', 0x3b3550] });
  kit.registerSoil('gloom_crypt', { label: 'Crypt stone', top: ['stone', 0x8a8098], side: ['stone', 0x6a6278] });
}
const withSoils = (d) => { const b = d.buildMesh; d.buildMesh = (part, kit) => { gloomSoils(kit); return b(part, kit); }; return d; };
const STYLES = ['gloom_graveyard', 'gloom_boards', 'gloom_checker', 'gloom_crypt', 'stone', 'brick', 'wood', 'moss', 'mud'];
export const SHAPES = makeShapeDefs({ prefix: 'gloom_shape_', style: 'gloom_graveyard', styles: STYLES, franchise: 'gloom' }).map((d) => { d.tags = [...d.tags, 'gloom', 'spooky']; return withSoils(d); });

// ------------------------------------------------------------------ helpers
const at = (o, x = 0, y = 0, z = 0, ry = 0) => { o.position.set(x, y, z); if (ry) o.rotation.y = ry; return o; };
const S3 = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);
const STR = (part, k, d) => (typeof part?.props?.[k] === 'string' && part.props[k] ? part.props[k] : d);
const L = (id, label, description, size, buildMesh, colliders, extra = {}) => withSoils({
  id, category: 'land', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0, franchise: 'gloom', w4: true,
  tags: ['scenery', 'gloom', 'spooky', 'signature', ...(extra.tags || [])], props: { ...(extra.props || {}), lightRule: LIGHT_RULE_PROP }, buildMesh, colliders,
});
const FLOORS = { boards: 'gloom_boards', checker: 'gloom_checker', carpet: 'gloom_boards', crypt: 'gloom_crypt' };
function wainscot(kit, F, w, h, g) { g.add(at(kit.box(w, h * 0.32, 0.06, F.m(GL.woodDark)), 0, 0, 0.21)); g.add(at(kit.box(w, 0.08, 0.1, F.m(GL.wood)), 0, h * 0.32, 0.21)); g.add(at(kit.box(w, 0.14, 0.1, F.m(GL.wood)), 0, h - 0.14, 0.21)); for (let x = -w / 2 + 0.5; x < w / 2; x += 1) g.add(at(kit.box(0.6, h * 0.22, 0.03, F.m(GL.wood)), x, h * 0.05, 0.25)); }
const wallMat = (kit) => kit.mat(0x5a3a6a);

// Manor Floor: a 4 x 4 floor slab in boards / checker / carpet / crypt stone
const floor = L('gloom_manor_floor', 'Manor Floor', 'A 4 x 4 m floor slab for mansion rooms: violet floorboards, a black-and-bone checker hall, a carpet runner, or crypt flagstones. Stretch it, tile it', [4, 0.4, 4],
  (part, kit) => { const F = gk(kit); const st = STR(part, 'style', 'boards'); const g = kit.group(); const b = kit.landBlock(4, 0.4, 4, FLOORS[st] || 'gloom_boards', { scale: S3(part), radius: 0.04 }); g.add(b);
    if (st === 'carpet') { g.add(at(kit.box(2.4, 0.03, 3.96, F.m(GL.red)), 0, 0.4)); for (const sx of [-1, 1]) g.add(at(kit.box(0.12, 0.035, 3.96, F.m(GL.gold)), sx * 1.1, 0.4)); } return g; },
  () => [box(4, 0.4, 4)], { scaleMode: 'xyz', tags: ['floor', 'room kit', 'boards', 'checker', 'carpet'], props: { style: { type: 'select', label: 'Style', options: ['boards', 'checker', 'carpet', 'crypt'], default: 'boards' } } });

// Manor Wall: 4 m wall panel with wainscot, picture rail and skirting
const wall = L('gloom_manor_wall', 'Manor Wall', 'A 4 m mansion wall with dark wainscot panelling and a picture rail (front = +Z). Snap them on the 2 m grid to build rooms', [4, 4, 0.4],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.box(4, 4, 0.4, wallMat(kit))); wainscot(kit, F, 4, 4, g); g.add(at(kit.box(4, 0.08, 0.06, F.m(GL.gold)), 0, 3.0, 0.22)); return g; },
  () => [box(4, 4, 0.4)], { scaleMode: 'xyz', tags: ['wall', 'room kit', 'wainscot'] });

// Window Wall: a wall with an arched window (moonlight, curtains). Solid all round the window
const winWall = L('gloom_manor_window_wall', 'Window Wall', 'A mansion wall with a tall arched window and velvet curtains. Pair it with a Moon Window for real moonlight', [4, 4, 0.4],
  (part, kit) => { const F = gk(kit); const g = kit.group(); for (const sx of [-1, 1]) g.add(at(kit.box(1.2, 4, 0.4, wallMat(kit)), sx * 1.4)); g.add(at(kit.box(1.6, 1.0, 0.4, wallMat(kit)), 0)); g.add(at(kit.box(1.6, 0.6, 0.4, wallMat(kit)), 0, 3.4));
    g.add(at(kit.box(1.6, 2.4, 0.05, kit.mat(0x6a8acf, { transparent: true, opacity: 0.4, emissive: 0x3a4a8a, emissiveIntensity: 0.5 })), 0, 1.0)); g.add(at(kit.box(0.06, 2.4, 0.1, F.m(GL.iron)), 0, 1.0)); const mn = moon(kit, F, 0.25); mn.position.set(0.35, 2.7, -0.05); g.add(mn);
    for (const sx of [-1, 1]) { const c = kit.box(0.4, 2.8, 0.1, F.m(GL.red)); c.position.set(sx * 0.95, 0.8, 0.28); g.add(c); } g.add(at(kit.box(2.2, 0.1, 0.14, F.m(GL.gold)), 0, 3.5, 0.28)); return g; },
  () => [box(1.2, 4, 0.4, [-1.4, 0, 0]), box(1.2, 4, 0.4, [1.4, 0, 0]), box(1.6, 1, 0.4), box(1.6, 2.4, 0.06, [0, 1, 0], { camIgnore: true }), box(1.6, 0.6, 0.4, [0, 3.4, 0])], { scaleMode: 'none', tags: ['wall', 'window', 'room kit', 'curtains'] });

// Doorway Wall: a wall with a 2 m doorway and a carved lintel
const doorWall = L('gloom_manor_door_wall', 'Doorway Wall', 'A mansion wall with an open 2 m doorway under a carved lintel: room-to-room. Put a door, shutter or Ability Gate in the gap', [4, 4, 0.4],
  (part, kit) => { const F = gk(kit); const g = kit.group(); for (const sx of [-1, 1]) { g.add(at(kit.box(1, 4, 0.4, wallMat(kit)), sx * 1.5)); g.add(at(kit.box(0.16, 3, 0.5, F.m(GL.wood)), sx * 1.05)); } g.add(at(kit.box(2, 1, 0.4, wallMat(kit)), 0, 3)); g.add(at(kit.box(2.4, 0.2, 0.5, F.m(GL.wood)), 0, 2.95)); const sk = kit.sphere(0.14, F.m(GL.bone)); sk.position.set(0, 3.3, 0.22); g.add(sk); return g; },
  () => [box(1, 4, 0.4, [-1.5, 0, 0]), box(1, 4, 0.4, [1.5, 0, 0]), box(2, 1, 0.4, [0, 3, 0])], { scaleMode: 'none', tags: ['wall', 'door', 'doorway', 'room kit'] });

// Fireplace Wall: a wall with a stone hearth (decor; light it with a Candle Stand set to hearth)
const fireWall = L('gloom_fireplace_wall', 'Fireplace Wall', 'A mansion wall with a stone fireplace, mantel clock and a portrait over it. Pair it with a Candle Stand (Style: hearth) for a real light', [4, 4, 0.9],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(at(kit.box(4, 4, 0.4, wallMat(kit)), 0, 0, -0.25)); wainscot(kit, F, 4, 4, g); g.add(at(F.panel(2.6, 0.3, 0.9, GL.stone, 0.05), 0, 1.6, 0)); for (const sx of [-1, 1]) g.add(at(F.panel(0.5, 1.6, 0.8, GL.stone, 0.05), sx * 1.0)); g.add(at(kit.box(1.5, 1.2, 0.1, F.m(0x1a1020)), 0, 0, -0.04));
    g.add(at(F.panel(1.1, 1.0, 0.08, GL.gold, 0.04), 0, 2.4, -0.03)); g.add(at(kit.box(0.85, 0.75, 0.04, F.m(0x4a2a3a)), 0, 2.52, 0.02)); g.add(at(kit.cyl(0.14, 0.14, 0.3, F.m(GL.wood), 10), 0.9, 1.9, 0)); return g; },
  () => [box(4, 4, 0.4, [0, 0, -0.25]), box(2.6, 0.3, 0.9, [0, 1.6, 0]), box(0.5, 1.6, 0.8, [-1, 0, 0]), box(0.5, 1.6, 0.8, [1, 0, 0])], { scaleMode: 'none', tags: ['wall', 'fireplace', 'hearth', 'room kit'] });

// Grand Staircase: a straight 4 m wide flight with banisters
const stairCount = part => Math.ceil(10*Math.max(1,part?.scale?.[1]||1));
const stair = L('gloom_grand_stair', 'Grand Staircase', 'A sweeping straight staircase with carved banisters and a red runner, rising 3 m over 6 m (+Z). Great for hall landings and balconies', [4.4, 4, 6],
  (part, kit) => { const F = gk(kit); const g = kit.group(); const n = stairCount(part); for (let i = 0; i < n; i++) { g.add(at(kit.box(4, 3 * (i + 1) / n, 6 / n, F.m(GL.woodDark)), 0, 0, -3 + (6 / n) * (i + 0.5))); g.add(at(kit.box(2.2, 0.03, 6 / n, F.m(GL.red)), 0, 3 * (i + 1) / n, -3 + (6 / n) * (i + 0.5))); }
    for (const sx of [-1, 1]) { const rail = kit.box(0.14, 0.14, 6.6, F.m(GL.wood)); rail.position.set(sx * 2.05, 1.9, 0.1); rail.rotation.x = -Math.atan2(3, 6); g.add(rail); for (let i = 0; i < 7; i++) g.add(at(kit.box(0.08, 1.0, 0.08, F.m(GL.wood)), sx * 2.05, 3 * (i + 0.5) / 7, -3 + (6 / 7) * (i + 0.5))); g.add(at(kit.cyl(0.14, 0.18, 1.3, F.m(GL.wood), 8), sx * 2.05, 0, -3)); g.add(at(kit.sphere(0.16, F.m(GL.gold)), sx * 2.05, 1.3, -3)); } return g; },
  p => stairs(4, 3, 6, stairCount(p)), { scaleMode: 'none', tags: ['stairs', 'staircase', 'room kit', 'banister'] });

// Banister: 4 m balcony rail (a low wall you can walk on)
const banister = L('gloom_banister', 'Banister Rail', 'A 4 m carved balcony rail for landings and galleries (stops walkers, hop over it)', [4, 1.1, 0.3],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(at(kit.box(4, 0.12, 0.3, F.m(GL.wood)), 0, 1.0)); g.add(kit.box(4, 0.12, 0.25, F.m(GL.woodDark))); for (let x = -1.8; x <= 1.81; x += 0.45) g.add(at(kit.cyl(0.05, 0.07, 0.9, F.m(GL.wood), 6), x, 0.1)); return g; },
  () => [box(4, 1.1, 0.3)], { scaleMode: 'xyz', tags: ['railing', 'balcony', 'room kit'] });

// Four-Poster Bed: the mattress is springy (a gentle bounce)
const bed = L('gloom_four_poster', 'Four-Poster Bed', 'A huge four-poster with violet drapes and a plump quilt. Its mattress is a soft springboard', [2.6, 3, 3.2],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(2.4, 0.6, 3, GL.woodDark, 0.05)); g.add(at(kit.roundedBox(2.3, 0.35, 2.9, 0.12, F.m(GL.plum)), 0, 0.6)); g.add(at(kit.roundedBox(1.9, 0.25, 0.6, 0.1, F.m(GL.bone)), 0, 0.92, -1.0));
    for (const [x, z] of [[-1.15, -1.45], [1.15, -1.45], [-1.15, 1.45], [1.15, 1.45]]) g.add(at(kit.cyl(0.08, 0.1, 3, F.m(GL.wood), 8), x, 0, z)); g.add(at(kit.box(2.5, 0.15, 3.1, F.m(GL.violet)), 0, 2.95)); for (const sx of [-1, 1]) {
      const drape = at(kit.box(0.06, 2.2, 3.0, ghostMat(F, GL.violet, 0.6)), sx * 1.2, 0.75);
      drape.userData.passable = 'curtain';
      g.add(drape);
    } return g; },
  () => [box(2.4, 0.95, 3, [0, 0, 0], { bouncy: 12 }),
    box(1.9, 0.25, 0.6, [0, 0.92, -1], { bouncy: 12 }),
    oneWay(2.5, 0.15, 3.1, [0, 2.95, 0]),
    ...[-1.15, 1.15].flatMap(x => [-1.45, 1.45].map(z => cyl(0.09, 3, [x, 0, z])))], { tags: ['bed', 'furniture', 'bounce', 'bedroom'] });

// Wingback Armchair
const chair = L('gloom_armchair', 'Wingback Armchair', 'A tall wingback armchair in faded velvet, a doily on its back. Climbable furniture for mansion rooms', [1.2, 1.7, 1.1],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(1.1, 0.55, 1, GL.red, 0.12)); g.add(at(F.panel(1.1, 1.1, 0.25, GL.red, 0.12), 0, 0.5, -0.42)); for (const sx of [-1, 1]) g.add(at(F.panel(0.2, 0.4, 0.9, GL.red, 0.08), sx * 0.5, 0.55)); for (const [x, z] of [[-0.45, -0.4], [0.45, -0.4], [-0.45, 0.4], [0.45, 0.4]]) g.add(at(kit.cyl(0.05, 0.04, 0.15, F.m(GL.wood), 6), x, -0.12, z)); g.add(at(kit.box(0.5, 0.35, 0.02, F.m(0xf4ecdc)), 0, 1.1, -0.29)); return g; },
  () => [box(1.1, 0.6, 1), box(1.1, 1.6, 0.25, [0, 0, -0.42])], { tags: ['chair', 'furniture', 'sitting room'] });

// Portrait: tintable framed portrait for walls
const PORTRAIT_TINTS = { violet: 0x4a2a5a, teal: 0x2a4a4a, wine: 0x5a2a2a, moss: 0x3a4a2a, night: 0x1a2440, gold: 0x5a4a20 };
const portrait = L('gloom_portrait', 'Portrait', 'A gilt-framed ancestor portrait (pick the background tint). Hang it on a Manor Wall at 2 m', [1.4, 1.8, 0.15],
  (part, kit) => { const F = gk(kit); const g = kit.group(); const c = PORTRAIT_TINTS[STR(part, 'tint', 'violet')] ?? PORTRAIT_TINTS.violet; g.add(F.panel(1.4, 1.8, 0.1, GL.gold, 0.05)); g.add(at(kit.box(1.1, 1.45, 0.04, F.m(c)), 0, 0.18, 0.05));
    g.add(at(kit.blob(0.22, F.m(0xe8c8a8), undefined, 1, 1.2, 0.3), 0, 1.0, 0.07)); g.add(at(kit.cone(0.4, 0.55, F.m(0x2a1a2a), 10), 0, 0.25, 0.06)); const e = F.eyes('round'); e.scale.setScalar(0.3); e.position.set(0, 1.2, 0.12); g.add(e); g.add(at(kit.box(0.5, 0.1, 0.03, F.m(GL.gold)), 0, 0.08, 0.08)); g.userData.fitSolids = 'replace'; return g; },
  () => [], { scaleMode: 'uniform', tags: ['portrait', 'painting', 'wall decor', 'tintable'], props: { tint: { type: 'select', label: 'Tint', options: Object.keys(PORTRAIT_TINTS), default: 'violet' } } });

// Rug
const rug = L('gloom_rug', 'Moth-Eaten Rug', 'An oval rug with a faded pumpkin pattern and a few moth holes. Flat decor', [3, 0.05, 2],
  (part, kit) => { const F = gk(kit); const g = kit.group(); const r = new THREE.Mesh(new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), F.m(GL.plum)); r.scale.set(1.5, 1, 1); r.position.y = 0.02; g.add(r); const r2 = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.85, 36).rotateX(-Math.PI / 2), F.m(GL.pumpkin)); r2.scale.set(1.5, 1, 1); r2.position.y = 0.03; g.add(r2);
    for (const [x, z] of [[0.6, 0.3], [-0.8, -0.2]]) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.08, 8).rotateX(-Math.PI / 2), F.m(0x1a1020)); h.position.set(x, 0.035, z); g.add(h); } g.traverse((o) => { if (o.isMesh) o.castShadow = false; }); return g; },
  () => [], { scaleMode: 'xyz', tags: ['rug', 'carpet', 'floor decor'] });

// Suit of Armour (decor)
const armour = L('gloom_armour_stand', 'Suit of Armour', 'A suit of armour on a plinth holding a halberd: decor (the Statue Knight is the one that moves...)', [1, 2.6, 1],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(0.9, 0.3, 0.9, GL.stone, 0.05)); for (const sx of [-1, 1]) g.add(at(kit.box(0.2, 0.7, 0.25, F.m(0x9a9ab0)), sx * 0.15, 0.3)); g.add(at(F.panel(0.6, 0.7, 0.4, 0x9a9ab0, 0.1), 0, 1.0)); g.add(at(kit.sphere(0.24, F.m(0x9a9ab0)), 0, 1.65)); g.add(at(kit.box(0.34, 0.05, 0.05, F.m(0x1a1a2a)), 0, 1.92, 0.22)); g.add(at(kit.box(0.05, 2.4, 0.05, F.m(GL.wood)), 0.45, 0.3)); const ax = kit.cone(0.2, 0.3, F.m(0xb0b0c0), 3); ax.position.set(0.45, 2.6, 0); g.add(ax); return g; },
  () => [box(0.9, 2.2, 0.9)], { tags: ['armour', 'statue', 'knight', 'decor'] });

// Dead Hedge Wall (maze)
const hedge = L('gloom_hedge_wall', 'Dead Hedge Wall', 'A 4 m wall of grey, twiggy hedge for garden mazes, with the odd glowing berry', [4, 2.6, 1],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.roundedBox(4, 2.5, 1, 0.3, F.m(0x4a5240))); for (let i = 0; i < 9; i++) { const b = kit.blob(0.45, F.m(0x5a6248), undefined, 1, 0.8, 0.8); b.position.set(-1.8 + i * 0.45, 2.2 + ((i * 7) % 3) * 0.08, ((i % 2) - 0.5) * 0.3); g.add(b); } for (const [x, y] of [[-1.2, 1.4], [0.6, 0.8], [1.5, 1.9]]) g.add(at(kit.sphere(0.07, emis(F, GL.slime, 1)), x, y, 0.5)); g.userData.fitSolids = 'replace'; return g; },
  () => [box(4, 2.6, 1)], { scaleMode: 'xyz', tags: ['hedge', 'maze', 'garden', 'wall'] });

// Mausoleum
const mausoleum = L('gloom_mausoleum', 'Mausoleum', 'A small family mausoleum with columns, a pediment and an iron door (decor; climb its roof)', [4, 4.4, 4],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(4, 0.4, 4, GL.stone, 0.05)); g.add(at(F.panel(3.2, 2.8, 3.2, GL.stone, 0.05), 0, 0.4, -0.2)); for (const sx of [-1.4, -0.6, 0.6, 1.4]) g.add(at(kit.cyl(0.16, 0.18, 2.8, F.m(GL.bone), 10), sx, 0.4, 1.6)); g.add(at(F.panel(3.8, 0.35, 3.8, GL.stone, 0.05), 0, 3.2)); const ped = kit.cone(2.6, 0.9, F.m(GL.stone), 4); ped.rotation.y = Math.PI / 4; ped.scale.set(1, 1, 0.75); ped.position.y = 3.55; g.add(ped);
    g.add(at(kit.box(1.2, 2.0, 0.08, F.m(GL.iron)), 0, 0.4, 1.42)); g.add(at(kit.torus(0.12, 0.03, F.m(GL.gold)), 0.3, 1.1, 1.48)); g.userData.fitSolids = 'replace'; return g; },
  () => [box(4, 0.4, 4), box(3.2, 2.8, 3.2, [0, 0.4, -0.2]), box(3.8, 0.35, 3.8, [0, 3.2, 0])], { tags: ['tomb', 'crypt', 'graveyard', 'building'] });

// Weeping Willow
const willow = L('gloom_willow', 'Weeping Willow', 'A drooping marsh willow, its curtains of leaves glowing faintly at the tips', [4, 5, 4],
  (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(kit.cyl(0.35, 0.55, 3, F.m(GL.woodDark), 8)); g.add(at(kit.blob(1.8, F.m(0x4a6a50), undefined, 1, 0.55, 1), 0, 3.3)); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const s = kit.box(0.12, 2.2, 0.12, F.m(0x5a7a58)); s.position.set(Math.sin(a) * 1.6, 1.5, Math.cos(a) * 1.6); g.add(s); g.add(at(kit.sphere(0.07, emis(F, GL.slime, 0.8)), Math.sin(a) * 1.6, 1.45, Math.cos(a) * 1.6)); } return g; },
  () => [box(0.8, 3, 0.8)], { tags: ['tree', 'willow', 'marsh', 'garden'] });

// Mist Pool (non-solid decor)
const mist = L('gloom_mist_pool', 'Mist Pool', 'A shallow pool of ground mist that glows violet: soft decor for cellars and graveyards (no collision)', [4, 0.4, 4],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(2 - i * 0.4, 32).rotateX(-Math.PI / 2), kit.mat(0xb79cff, { transparent: true, opacity: 0.14, depthWrite: false })); m.position.y = 0.05 + i * 0.12; m.castShadow = false; m.renderOrder = 2; g.add(m); } return g; },
  () => [], { scaleMode: 'xyz', tags: ['mist', 'fog', 'decor'] });

// Cobweb Corner (decor)
const web = L('gloom_cobweb_corner', 'Cobweb Corner', 'A big dusty cobweb for room corners and door frames (decor)', [2, 2, 0.2],
  (part, kit) => { const F = gk(kit); const g = kit.group(); const w = cobweb(kit, F, 1.8); w.position.y = 0.1; g.add(w); return g; }, () => [], { tags: ['cobweb', 'decor', 'corner'] });

export const LAND2 = [floor, wall, winWall, doorWall, fireWall, stair, banister, bed, chair, portrait, rug, armour, hedge, mausoleum, willow, mist, web];
