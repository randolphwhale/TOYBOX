// dune Wave 4 terrain: three Sunscript soils on the shared meshkit, the 60 universal shapes in that look (dune_shape_*, every style
// selectable) and 14 more signature land pieces for the town, the rooftops and the deep desert.
//   soils: dune_ripple (wind-streaked sand over strata), dune_tomb (sandstone tiles over coursed blocks), dune_lapis (lapis tiles)
//   land:  Barchan Dune, Slot Canyon, Colossus Head, Colossus Hand, Ziggurat Tier, Causeway, Light Well, Salt Flat, Flat-Roof House,
//          Wadi Wall, Rooftop Plank Bridge, Town Well, Market Stall, Wind-Sculpted Arch Rock
import * as THREE from 'three';
import { kit as KIT } from '../../gfx/meshkit.js';
import { makeShapeDefs, ALL_STYLES } from '../../terrain/shapes.js';
import { box, cyl, surface, ramp, stairs } from '../../collision/shapes.js';
import { num } from '../../parts/mech_util.js';
import { D, C, tombBlock, glyphBand, glyph, column, palmTree, sunDisc, jackalHead, urn, ball, cylC, coneC, torusC } from './models.js';

export const DUNE_SOILS = {
  dune_ripple: { label: 'Rippled sand', top: ['streaks', 0xedcf8e], side: ['strata', 0xd6a85c], sideTile: 2, vTile: 2, lip: 0xe3c07c },
  dune_tomb: { label: 'Tomb sandstone', top: ['tiles', 0xe0b470], side: ['brick', 0xc99a58] },
  dune_lapis: { label: 'Lapis tiles', top: ['tiles', 0x2f58b8], side: ['stone', 0xd9a868] },
};
try { for (const [k, v] of Object.entries(DUNE_SOILS)) KIT.registerSoil(k, v); } catch (e) { /* headless: default looks */ }
export const SHAPES = makeShapeDefs({ prefix: 'dune_shape_', style: 'dune_ripple', styles: [...Object.keys(DUNE_SOILS), ...ALL_STYLES], franchise: 'dune' }).map((d) => ({ ...d, tags: [...d.tags, 'dune', 'desert'] }));

const L = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', 'dune', ...(extra.tags || [])], props: extra.props || {}, buildMesh, colliders,
});
function surfMesh(kit, w, h, d, top, mat, seg = 24) {
  const g = new THREE.PlaneGeometry(w, d, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w) * 2, v = (p.getZ(i) / d) * 2; p.setY(i, Math.max(0, top(u, v)) * h); }
  g.computeVertexNormals(); const m = kit.mesh(g, mat); m.receiveShadow = true; return kit.group(m);
}
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

// 1. Barchan dune: a crescent with a gentle windward back (-Z) and a steep slip face (+Z), horns curling forward
const barchanTop = (u, v) => { const r = Math.hypot(u * 0.9, v + 0.25); const back = Math.max(0, 1 - r); const horn = Math.max(0, 1 - Math.hypot(Math.abs(u) - 0.7, v - 0.45) * 2.6) * 0.35; const slip = v > 0.05 && Math.abs(u) < 0.5 ? Math.max(0, 1 - (v - 0.05) * 3.2) : 1; return Math.min(1, back * 1.25 * (v > 0.05 && Math.abs(u) < 0.5 ? slip : 1) + horn); };
export const barchan = L('dune_barchan', 'Barchan Dune', 'A crescent dune: a long gentle back to run up and a steep slip face with two curling horns', [10, 3, 10],
  (part, kit) => surfMesh(kit, 10, 3, 10, barchanTop, D(kit).m('sand'), 28), () => [surface(10, 3, 10, barchanTop)], { tags: ['dune', 'sand', 'hill', 'crescent'] });
// 2. Slot canyon: two wavy sandstone walls with a narrow gap between them (along Z)
export const slotCanyon = L('dune_slot_canyon', 'Slot Canyon', 'Two tall, wind-carved sandstone walls with a narrow winding gap to squeeze through (along Z). Wall-jump up between them', [6, 8, 10],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const w = 1.6 + 0.4 * Math.sin(i * 1.7 + sx); const b = F.panel(w, 8 - (i % 2) * 0.6, 2.05, i % 2 ? 'stone' : 'stoneDark', 0.25); b.position.set(sx * (1.1 + w / 2 + 0.25 * Math.sin(i * 1.3)), 0, -4 + i * 2); g.add(b); } return g; },
  () => { const o = []; for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const w = 1.6 + 0.4 * Math.sin(i * 1.7 + sx); o.push(box(w, 8 - (i % 2) * 0.6, 2.05, [sx * (1.1 + w / 2 + 0.25 * Math.sin(i * 1.3)), 0, -4 + i * 2])); } return o; }, { tags: ['canyon', 'wall', 'narrow', 'cliff'] });
// 3. Colossus head: a giant buried stone head, flat crown to stand on
export const colossusHead = L('dune_colossus_head', 'Colossus Head', 'The head of a buried colossus poking out of the sand: climb its brow to the flat crown; its eyes are deep alcoves', [7, 6, 6],
  (part, kit) => { const F = D(kit); const g = kit.group(); const h = F.panel(5.6, 5.4, 5, 'stone', 0.9); g.add(h); const crown = F.panel(6.2, 0.6, 5.4, 'gold', 0.15); crown.position.y = 5.4; g.add(crown); const nose = kit.wedge(1, 1.6, 0.9, F.m('stoneDark')); nose.rotation.y = Math.PI; nose.position.set(0, 2, 2.8); g.add(nose);
    for (const sx of [-1, 1]) { const e = kit.box(1.1, 0.5, 0.2, F.m('obsidian')); e.position.set(sx * 1.2, 3.3, 2.52); g.add(e); const ear = F.panel(0.6, 1.8, 1, 'stoneDark', 0.25); ear.position.set(sx * 3.05, 2, 0); g.add(ear); } const lip = kit.box(1.6, 0.18, 0.2, F.m('clay')); lip.position.set(0, 1.1, 2.52); g.add(lip);
    const s = kit.blob(3.4, F.m('sand'), undefined, 1.2, 0.3, 1.1); s.position.y = -0.2; g.add(s); return g; },
  () => [box(5.6, 5.4, 5), box(6.2, 0.6, 5.4, [0, 5.4, 0]), box(1, 1.6, 0.9, [0, 1.2, 2.9])], { tags: ['statue', 'colossus', 'ruin', 'giant', 'platform'] });
// 4. Colossus hand: a palm-up stone hand rising from the sand, the palm a platform
export const colossusHand = L('dune_colossus_hand', 'Colossus Hand', 'A giant stone hand reaching out of the sand, palm up: the palm is a platform and the fingers a fence', [4, 6, 4],
  (part, kit) => { const F = D(kit); const g = kit.group(); const arm = cylC(kit, 1.1, 1.3, 4.2, F.m('stone'), 12); arm.position.y = 2.1; g.add(arm); const palm = F.panel(3.2, 0.8, 3, 'stone', 0.3); palm.position.y = 4.2; g.add(palm);
    for (let i = 0; i < 4; i++) { const f = F.panel(0.55, 1.6 - Math.abs(i - 1.5) * 0.2, 0.6, 'stoneDark', 0.25); f.position.set(-1.2 + i * 0.8, 5, -1.25); f.rotation.x = -0.2; g.add(f); } const th = F.panel(0.6, 1.2, 0.6, 'stoneDark', 0.25); th.position.set(1.5, 5, 0.6); th.rotation.z = -0.5; g.add(th); const s = kit.blob(2, F.m('sand'), undefined, 1.2, 0.3, 1.2); g.add(s); return g; },
  () => [cyl(1.3, 4.2), box(3.2, 0.8, 3, [0, 4.2, 0]), box(3.2, 1.6, 0.6, [0, 5, -1.25])], { tags: ['statue', 'colossus', 'hand', 'platform', 'ruin'] });
// 5. Ziggurat tier: one stepped tier with a front stair
export const zigguratTier = L('dune_ziggurat_tier', 'Ziggurat Tier', 'One tier of a ziggurat with a central front stair: stack them (each smaller) for a temple mountain', [10, 3, 10],
  (part, kit) => { const F = D(kit); const g = kit.group(); const b = tombBlock(kit, 10, 3, 10, { band: true }); g.add(b); const st = kit.group(); for (let i = 0; i < 6; i++) { const s = F.panel(2.4, (i + 1) * 0.5, 0.6, 'sand', 0.04); s.position.set(0, 0, 6.7 - i * 0.6 - 0.3 + 0.0); st.add(s); } g.add(st); return g; },
  () => [box(10, 3, 10), ...Array.from({ length: 6 }, (_, i) => box(2.4, (i + 1) * 0.5, 0.6, [0, 0, 6.4 - i * 0.6]))], { tags: ['temple', 'stairs', 'tier', 'pyramid'] });
// 6. Causeway: a raised stone road on pillars
export const causeway = L('dune_causeway', 'Causeway', 'A raised stone road on squat pillars, crossing sand floods and quicksand (along Z)', [4, 3, 12],
  (part, kit) => { const F = D(kit); const g = kit.group(); const deck = F.panel(4, 0.6, 12, 'stone', 0.1); deck.position.y = 2.4; g.add(deck); for (const z of [-4.5, 0, 4.5]) for (const sx of [-1, 1]) { const p = column(kit, 2.4, 0.4); p.position.set(sx * 1.4, 0, z); g.add(p); } for (const sx of [-1, 1]) { const k = glyphBand(kit, 12, 0.25); k.rotation.y = Math.PI / 2; k.position.set(sx * 2.04, 2.7, 0); g.add(k); } return g; },
  () => [box(4, 0.6, 12, [0, 2.4, 0]), ...[-4.5, 0, 4.5].flatMap((z) => [-1, 1].map((sx) => cyl(0.45, 2.4, [sx * 1.4, 0, z])))], { tags: ['bridge', 'road', 'raised', 'causeway'] });
// 7. Light well: a round stone shaft open to the sky with a walkable rim; shows the shaft of light it lets in
export const lightWell = L('dune_light_well', 'Light Well', 'A round stone shaft that lets a column of daylight down into a tomb: a walkable rim around an open drop', [5, 1.2, 5],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const s = F.panel(1.3, 1.2, 0.8, i % 2 ? 'stone' : 'sand', 0.08); s.position.set(Math.sin(a) * 2.1, 0, Math.cos(a) * 2.1); s.rotation.y = a; g.add(s); }
    const shaft = kit.mesh(new THREE.CylinderGeometry(1.6, 1.6, 10, 16, 1, true), kit.mat(0xffe7a0, { transparent: true, opacity: 0.16, emissive: 0xffd65a, emissiveIntensity: 0.5 })); shaft.material.depthWrite = false; shaft.castShadow = false; shaft.position.y = -3; g.add(shaft); return g; },
  () => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return cyl(0.62, 1.2, [Math.sin(a) * 2.1, 0, Math.cos(a) * 2.1]); }), { tags: ['well', 'shaft', 'light', 'tomb', 'hole'], scaleMode: 'none' });
// 8. Salt flat: a cracked white pan
export const saltFlat = L('dune_salt_flat', 'Salt Flat', 'A cracked white salt pan: hard, fast ground in the middle of the dunes', [10, 0.4, 10],
  (part, kit) => { const F = D(kit); const g = kit.group(); const b = kit.box(10, 0.4, 10, kit.mat(0xf4efe2, { roughness: 0.9 })); g.add(b); for (let i = 0; i < 9; i++) { const c = kit.box(0.06, 0.02, 2 + (i % 3), F.m('stoneDark')); c.position.set(-4 + i, 0.41, Math.sin(i * 2.1) * 3); c.rotation.y = i * 0.9; g.add(kit.trim(c,2)); } return g; },
  () => [box(10, 0.4, 10)], { tags: ['ground', 'floor', 'salt', 'flat'], scaleMode: 'xz' });
// 9. Flat-roof house: mudbrick home, walkable roof with a parapet, open doorway, ladder pegs at the back
export const flatHouse = L('dune_flat_house', 'Flat-Roof House', 'A whitewashed mudbrick house with a flat roof to walk on (parapet round the edge, a gap at the back), a doorway and wall pegs to climb', [6, 4.4, 6],
  (part, kit) => { const F = D(kit); const g = kit.group(); const wm = kit.mat(0xf1e4c6, { roughness: 0.95 });
    for (const [w, d, x, z] of [[6, 0.4, 0, -2.8], [0.4, 6, -2.8, 0], [0.4, 6, 2.8, 0], [2.2, 0.4, -1.9, 2.8], [2.2, 0.4, 1.9, 2.8]]) g.add(at(kit.box(w, 3.6, d, wm), x, 1.8, z));
    g.add(at(kit.box(1.6, 0.8, 0.4, wm), 0, 3.2, 2.8)); g.add(at(kit.box(6.2, 0.3, 6.2, F.m('clay')), 0, 3.75, 0));
    for (const [w, d, x, z] of [[6.2, 0.25, 0, 3], [0.25, 6.2, -3, 0], [0.25, 6.2, 3, 0], [2.2, 0.25, -2, -3], [2.2, 0.25, 2, -3]]) g.add(at(kit.box(w, 0.5, d, wm), x, 4.15, z));
    for (let i = 0; i < 5; i++) { const peg = at(cylC(kit, 0.07, 0.07, 0.5, F.m('clay'), 6), -0.6 + (i % 2) * 1.2, 0.6 + i * 0.7, -3.2); peg.rotation.x = Math.PI / 2; g.add(peg); } // p2_reds: the rotation went to the whole house (g.add returns g): it lay on its side
    const aw = kit.box(1.8, 0.06, 0.9, F.m('red')); aw.position.set(0, 2.8, 3.4); aw.rotation.x = 0.3; g.add(aw); return g; },
  () => [box(6, 3.6, 0.4, [0, 0, -2.8]), box(0.4, 3.6, 6, [-2.8, 0, 0]), box(0.4, 3.6, 6, [2.8, 0, 0]), box(2.2, 3.6, 0.4, [-1.9, 0, 2.8]), box(2.2, 3.6, 0.4, [1.9, 0, 2.8]), box(1.6, 0.8, 0.4, [0, 2.8, 2.8]), box(6.2, 0.3, 6.2, [0, 3.6, 0]),
    box(6.2, 0.5, 0.25, [0, 3.9, 3]), box(0.25, 0.5, 6.2, [-3, 3.9, 0]), box(0.25, 0.5, 6.2, [3, 3.9, 0]), box(2.2, 0.5, 0.25, [-2, 3.9, -3]), box(2.2, 0.5, 0.25, [2, 3.9, -3]), ...Array.from({ length: 5 }, (_, i) => box(0.3, 0.14, 0.5, [-0.6 + (i % 2) * 1.2, 0.53 + i * 0.7, -3.2]))],
  { tags: ['house', 'home', 'roof', 'town', 'building'], scaleMode: 'none' });
// 10. Wadi wall: an eroded cliff face with ledges
export const wadiWall = L('dune_wadi_wall', 'Wadi Wall', 'An eroded dry-river cliff with ledges stepping up its face: a climbing wall for the desert', [10, 7, 3],
  (part, kit) => { const F = D(kit); const g = kit.group(); const w = F.panel(10, 7, 1.6, 'stoneDark', 0.4); w.position.z = -0.7; g.add(w); for (let i = 0; i < 5; i++) { const l = F.panel(1.8 + (i % 2) * 0.6, 0.5, 1.4, 'stone', 0.12); l.position.set(-3.6 + i * 1.8, 1.2 + i * 1.2, 0.6); g.add(l); } for (let i = 0; i < 4; i++) { const s = kit.box(10, 0.08, 0.06, F.m('sand')); s.position.set(0, 1 + i * 1.6, 0.11); g.add(s); } return g; },
  () => [box(10, 7, 1.6, [0, 0, -0.7]), ...Array.from({ length: 5 }, (_, i) => box(1.8 + (i % 2) * 0.6, 0.5, 1.4, [-3.6 + i * 1.8, 1.2 + i * 1.2, 0.6]))], { tags: ['cliff', 'wall', 'ledge', 'climb', 'canyon'] });
// 11. Rooftop plank bridge
export const plankBridge = L('dune_plank_bridge', 'Rooftop Plank Bridge', 'Palm-wood planks lashed between two roofs (along Z), with a cloth awning to keep the sun off: it casts shade', [2, 2.6, 6],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (let i = 0; i < 10; i++) g.add(at(kit.box(1.8, 0.12, 0.52, F.m(i % 2 ? 'clay' : 'stoneDark')), 0, 0.06, -2.7 + i * 0.6)); for (const sx of [-1, 1]) { g.add(at(kit.box(0.06, 0.06, 6, F.m('linen')), sx * 0.95, 0.9, 0)); for (const z of [-2.8, 2.8]) g.add(at(cylC(kit, 0.06, 0.06, 2.6, F.m('clay'), 6), sx * 0.95, 1.3, z)); } const aw = kit.box(2.2, 0.05, 6, F.m('red')); aw.position.y = 2.6; g.add(aw); return g; },
  () => [box(1.8,.12,5.92,[0,.06,0]),box(2.2,.05,6,[0,2.6,0]),
    ...[-.95,.95].flatMap(x=>[box(.06,.06,6,[x,.9,0]),...[-2.8,2.8].map(z=>cyl(.06,2.6,[x,0,z]))])], { tags: ['bridge', 'planks', 'roof', 'shade', 'town'] });
// 12. Town well
export const townWell = L('dune_town_well', 'Town Well', 'A round sandstone well under a little wooden frame, bucket and rope: the heart of an oasis town', [2.4, 2.8, 2.4],
  (part, kit) => { const F = D(kit); const g = kit.group(); const r = cylC(kit, 1.1, 1.15, 0.9, F.m('stone'), 16); r.position.y = 0.45; g.add(r); const wtr = cylC(kit, 0.92, 0.92, 0.04, kit.mat(0x3fd0d8, { emissive: 0x0a3a40 }), 16); wtr.position.y = 0.7; g.add(wtr);
    for (const sx of [-1, 1]) g.add(at(cylC(kit, 0.07, 0.07, 1.9, F.m('clay'), 6), sx * 0.95, 1.85, 0)); const bar = cylC(kit, 0.05, 0.05, 2.1, F.m('clay'), 6); bar.rotation.z = Math.PI / 2; bar.position.y = 2.6; g.add(bar); const b = cylC(kit, 0.18, 0.15, 0.25, F.m('clay'), 8); b.position.y = 1.9; g.add(b); g.add(at(cylC(kit, 0.01, 0.01, 0.6, F.m('linen'), 4), 0, 2.3, 0)); return g; },
  () => [cyl(1.15, 0.9)], { tags: ['well', 'water', 'town', 'oasis'], scaleMode: 'none' });
// 13. Market stall
export const marketStall = L('dune_market_stall', 'Market Stall', 'A trader\'s stall: striped awning, a counter of pots, lamps and rolled carpets', [3.4, 3, 2.4],
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(at(F.panel(3.2, 1, 1, 'clay', 0.06), 0, 0, 0.5)); for (const sx of [-1, 1]) for (const z of [-1, 1]) g.add(at(cylC(kit, 0.06, 0.06, 2.6, F.m('clay'), 6), sx * 1.55, 1.3, z * 1.0));
    for (let i = 0; i < 6; i++) { const s = kit.box(0.56, 0.05, 2.4, F.m(i % 2 ? 'linen' : 'turq')); s.position.set(-1.4 + i * 0.56, 2.65, 0); s.rotation.x = 0.12; g.add(s); } for (let i = 0; i < 4; i++) { const u = urn(kit, 0.18, i % 2 ? 'clay' : 'turq'); u.position.set(-1.1 + i * 0.7, 1.0, 0.5); g.add(u); } return g; },
  () => [box(3.2, 1, 1, [0, 0, 0.5])], { tags: ['market', 'stall', 'shop', 'town', 'trade'], scaleMode: 'none' });
// 14. Wind-sculpted arch rock
export const archRock = L('dune_arch_rock', 'Wind Arch Rock', 'A natural sandstone arch carved by the wind: walk under it, or along its narrow top', [10, 6, 3],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (const sx of [-1, 1]) g.add(at(F.panel(2.4, 5, 2.6, 'stoneDark', 0.6), sx * 3.8, 0, 0)); const top = F.panel(10, 1.2, 2, 'stone', 0.5); top.position.y = 4.8; g.add(top); return g; },
  () => [box(2.4, 5, 2.6, [-3.8, 0, 0]), box(2.4, 5, 2.6, [3.8, 0, 0]), box(10, 1.2, 2, [0, 4.8, 0])], { tags: ['arch', 'rock', 'natural', 'bridge'] });
export const LAND2 = [barchan, slotCanyon, colossusHead, colossusHand, zigguratTier, causeway, lightWell, saltFlat, flatHouse, wadiWall, plankBridge, townWell, marketStall, archRock];
