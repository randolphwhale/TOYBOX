// frost scenery (no create): snow & glacier blocks, slopes, ski jumps, moguls, half-pipe, sled chute, frozen pond, ice arch,
// pines, crags, cliffs, chalet, festival booth, igloo, frozen waterfall (climb it with Ice Picks), fences, aurora arch...
import * as THREE from 'three';
import { box, cyl, ellipsoid, surface, oneWay, hill, ramp, quarterPipe, arcBridge, stairs } from '../../collision/shapes.js';
import { T, C, ball, glowM, iceM, pine, rockLump, iceCrystal, crystalCluster, snowPile, icicleRow, bunting, lanternBall, flag, snowmanBody, signBoard } from './models.js';
import { stepsFor, stairMeshes, partScale } from '../../terrain/index.js';

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', 'frost', 'snow', ...(extra.tags || [])], props: {},
  buildMesh, colliders,
});
const ICE = { ice: true };
// a mesh from a heightfield top function over w x d (u,v in [-1,1]), solid down to y=0, with snow top / rock or ice sides
function heightMesh(kit, w, h, d, top, style = 'snow', segs = 24, scale = [1, 1, 1]) {
  const geo = new THREE.BoxGeometry(w, 1, d, segs, 1, segs); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y > 0) p.setY(i, Math.max(0.02, top((x / w) * 2, (z / d) * 2) * h)); else p.setY(i, 0); }
  geo.computeVertexNormals();
  const m = kit.soilMats(style);
  return kit.terrain(geo, { top: h, scale, topMat: m.top, sideMat: m.side, topThreshold: 0.3 });
}

export const snowBlock = sc('frost_snow_block', 'Alpine Snow Block', 'Chunky block with a fluffy snow top', [2, 2, 2],
  (part, kit) => kit.landBlock(2, 2, 2, 'snow', { scale: part?.scale || [1, 1, 1] }), () => [box(2, 2, 2)], { tags: ['block', 'ground'] });
export const glacierBlock = sc('frost_glacier_block', 'Glacier Block', 'Slippery blue glacier ice block (you slide on it)', [2, 2, 2],
  (part, kit) => kit.landBlock(2, 2, 2, 'ice', { scale: part?.scale || [1, 1, 1] }), () => [box(2, 2, 2, [0, 0, 0], ICE)], { tags: ['block', 'ice', 'slippery'] });
export const snowSlope = sc('frost_snow_slope', 'Snow Slope', 'Powder slope rising toward +Z: perfect for sledding and skiing', [4, 2, 6],
  (part, kit) => heightMesh(kit, 4, 2, 6, (u, v) => (v + 1) / 2, 'snow', 16, part?.scale), () => [ramp(4, 2, 6)], { tags: ['slope', 'ramp', 'ski'] });
export const iceSlope = sc('frost_ice_slope', 'Icy Slope', 'Glassy ice ramp: slide down at top speed', [4, 2, 6],
  (part, kit) => heightMesh(kit, 4, 2, 6, (u, v) => (v + 1) / 2, 'ice', 12, part?.scale), () => [ramp(4, 2, 6, [0, 0, 0], ICE)], { tags: ['slope', 'ramp', 'ice', 'slippery'] });
export const skiJump = sc('frost_ski_jump', 'Ski Jump', 'Curved snow kicker that launches skiers and sledders into the air', [4, 1.8, 4],
  (part, kit) => { const g = kit.group(heightMesh(kit, 4, 1.8, 4, (u, v) => { const t = Math.min(1, (v + 1) / 2); return 1 - Math.sqrt(Math.max(0, 1 - t * t)); }, 'snow', 16, part?.scale));
    for (const sx of [-1, 1]) { const f = flag(kit, sx < 0 ? C.wool : C.aurora, 2.4); f.position.set(sx * 2.1, 1.8, 1.9); g.add(f); } return g; },
  () => [quarterPipe(4, 1.8, 4)], { tags: ['jump', 'ramp', 'ski', 'curve'] });
export const moguls = sc('frost_mogul_field', 'Mogul Field', 'Bumpy snow moguls: bouncy fun on skis', [8, 1, 8],
  (part, kit) => heightMesh(kit, 8, 1, 8, (u, v) => 0.35 + 0.3 * Math.sin(u * 7.5) * Math.cos(v * 7.5) + 0.3, 'snow', 32, part?.scale),
  () => [surface(8, 1, 8, (u, v) => 0.35 + 0.3 * Math.sin(u * 7.5) * Math.cos(v * 7.5) + 0.3)], { scaleMode: 'xz', tags: ['bumps', 'hill', 'ski'] });
export const snowDrift = sc('frost_snow_drift', 'Snow Drift', 'Soft rounded drift of deep snow', [6, 1.5, 6],
  (part, kit) => heightMesh(kit, 6, 1.5, 6, (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return 0.5 + 0.5 * Math.cos(Math.PI * r); }, 'snow', 20, part?.scale), () => [hill(6, 1.5, 6)], { tags: ['hill', 'drift', 'mound'] });
export const halfPipe = sc('frost_half_pipe', 'Snow Half-Pipe', 'U-shaped snow trench for carving back and forth', [8, 3, 10],
  (part, kit) => { const g = kit.group(heightMesh(kit, 8, 3, 10, (u) => 0.08 + Math.pow(Math.abs(u), 2.2) * 0.92, 'snow', 24, part?.scale));
    for (const sx of [-1, 1]) for (const z of [-4, 0, 4]) { const l = lanternBall(kit, z === 0 ? C.aurora : C.gold, 0.14); l.position.set(sx * 3.9, 3, z); g.add(l); } return g; },
  () => [surface(8, 3, 10, (u) => 0.08 + Math.pow(Math.abs(u), 2.2) * 0.92)], { tags: ['halfpipe', 'curve', 'ski', 'trench'] });
export const sledChute = sc('frost_sled_chute', 'Sled Chute', 'Downhill sled run with banked walls (high end at -Z): ride it fast!', [4, 3, 10],
  (part, kit) => { const top = (u, v) => ((1 - v) / 2) * 0.62 + 0.05 + Math.pow(Math.abs(u), 3) * 0.33; const g = kit.group(heightMesh(kit, 4, 3, 10, top, 'ice', 20, part?.scale));
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -4 + i * 2.6; const st = kit.cyl(0.05, 0.05, 0.9, i % 2 ? C.wool : C.snow, 6); st.position.set(sx * 2, top(sx, z / 5) * 3, z); g.add(st); } return g; },
  () => [surface(4, 3, 10, (u, v) => ((1 - v) / 2) * 0.62 + 0.05 + Math.pow(Math.abs(u), 3) * 0.33, [0, 0, 0], ICE)], { tags: ['sled', 'slope', 'curve', 'ice', 'track'] });
export const frozenPond = sc('frost_frozen_pond', 'Frozen Pond', 'Round skating pond: very slippery!', [8, 0.4, 8],
  (part, kit) => { const g = kit.group(); // Bevel only the outer snow rim, preserving the cutout under the transparent ice.
    const ring = [new THREE.Vector2(4.05, 0), new THREE.Vector2(3.65, 0.37),
      new THREE.Vector2(3.58, 0.37), new THREE.Vector2(3.58, 0), new THREE.Vector2(4.05, 0)];
    g.add(kit.mesh(new THREE.LatheGeometry(ring, 64), C.snow));
    const ice = kit.cyl(3.6, 3.6, 0.38, iceM(kit, C.ice, 0.9), 32); g.add(ice);
    for (let i = 0; i < 6; i++) { const cr = kit.box(1 + (i % 3) * 0.4, 0.01, 0.04, C.snowShade); cr.position.set(Math.cos(i * 1.3) * 1.8, 0.385, Math.sin(i * 1.7) * 1.6); cr.rotation.y = i * 0.9; g.add(cr); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const s = snowPile(kit, 0.4 + (i % 3) * 0.12, 0.45); s.position.set(Math.cos(a) * 4.0, 0, Math.sin(a) * 4.0); g.add(s); } return g; },
  () => [{ ...cyl(4.05, 0.38, [0, 0, 0], ICE),
    top: (u, v) => Math.min(1, Math.max(0, (1 - Math.hypot(u, v)) * 4.05 / 0.4)) }, ...Array.from({length: 10}, (_, i) => {
    const a = i * Math.PI / 5, r = 0.4 + (i % 3) * 0.12;
    return ellipsoid(r, r * 0.45, r, [4 * Math.cos(a), 0, 4 * Math.sin(a)]);
  })], { tags: ['pond', 'ice', 'skating', 'slippery', 'floor'] });
export const iceArch = sc('frost_ice_arch', 'Ice Arch Bridge', 'Translucent arched ice bridge (slippery top, open underneath)', [3, 3, 8],
  (part, kit) => { const g = kit.group(); const a = kit.arch(3, 3, 8, 0.5, iceM(kit, C.ice, 0.85)); g.add(a); const sn = kit.arch(3.02, 3.08, 8, 0.12, C.snow); sn.position.y = 0.0; sn.scale.set(1, 1.02, 1); g.add(sn);
    g.add(icicleRow(kit, 2.8, 2.9, 0, 7)); return g; },
  () => [arcBridge(3, 3, 8, 0.5, [0, 0, 0], ICE)], { tags: ['bridge', 'arch', 'ice', 'curve'] });
export const pineTree = sc('frost_pine_tree', 'Alpine Pine', 'Tall pine tree dusted with snow', [2.6, 5, 2.6],
  (part, kit) => pine(kit, 5), () => [cyl(0.3, 5)], { tags: ['tree', 'pine', 'nature'] });
export const pineGrove = sc('frost_pine_grove', 'Pine Grove', 'Cluster of three snowy pines', [5, 6, 5],
  (part, kit) => { const g = kit.group(); [[0, 0, 6], [-1.6, 1, 4.2], [1.5, -1.2, 3.6]].forEach(([x, z, h], i) => { const t = pine(kit, h, true, i === 1 ? C.pineLight : C.pine); t.position.set(x, 0, z); g.add(t); }); const s = snowPile(kit, 1.2, 0.3); g.add(s); return g; },
  () => [cyl(0.35, 6), cyl(0.3, 4.2, [-1.6, 0, 1]), cyl(0.3, 3.6, [1.5, 0, -1.2])], { tags: ['tree', 'pine', 'forest', 'nature'] });
export const cragRock = sc('frost_crag_rock', 'Snowcapped Crag', 'Lumpy granite crag with a snow cap', [3, 2, 3],
  (part, kit) => rockLump(kit, 1.4, C.rock, 1, 0.75, 0.95), () => [cyl(1.4, 1.9)], { tags: ['rock', 'boulder'] });
export const cliffLedge = sc('frost_cliff_ledge', 'Alpine Cliff', 'Tall rocky cliff block with a snowy top ledge', [6, 6, 3],
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(F.panel(6, 5.7, 3, C.rockDark, 0.4)); for (let i = 0; i < 5; i++) { const r = F.panel(1.2 + (i % 2) * 0.6, 0.6, 0.3, C.rock, 0.15); r.position.set(-2.2 + i * 1.1, 1 + (i * 1.7) % 4, 1.5); g.add(r); }
    const top = kit.landBlock(6.2, 0.4, 3.2, 'snow', { scale: part?.scale || [1, 1, 1] }); top.position.y = 5.6; g.add(top); g.add(icicleRow(kit, 5.6, 5.6, 1.6, 9)); return g; },
  () => [box(6, 6, 3)], { tags: ['cliff', 'wall', 'rock'] });
export const icePillar = sc('frost_ice_pillar', 'Ice Pillar', 'Faceted pillar of glacier ice with a crystal crown', [1.4, 5, 1.4],
  (part, kit) => { const g = kit.group(); const p = kit.cyl(0.55, 0.7, 4.5, iceM(kit, C.ice, 0.85), 6); g.add(p); const top = crystalCluster(kit, 0.8); top.position.y = 4.4; g.add(top); return g; }, () => [cyl(0.65, 4.6, [0, 0, 0], ICE)], { tags: ['pillar', 'ice', 'column'] });
export const crystals = sc('frost_crystal_cluster', 'Ice Crystal Cluster', 'Glittering cluster of ice crystals', [1.6, 1.8, 1.6],
  (part, kit) => crystalCluster(kit, 1.2), () => [cyl(0.6, 1.5, [0, 0, 0], ICE)], { tags: ['crystal', 'ice', 'decor'] });
export const auroraCrystals = sc('frost_aurora_crystals', 'Aurora Crystals', 'Crystals glowing with captured aurora light', [1.6, 1.8, 1.6],
  (part, kit) => { const g = kit.group(); [[0, 0, 1.3, C.aurora], [0.4, 0.2, 0.8, C.auroraV], [-0.35, -0.2, 0.9, C.auroraP]].forEach(([x, z, h, c], i) => { const k = iceCrystal(kit, h, c, true); k.position.set(x, 0, z); k.rotation.z = (i - 1) * 0.3; k.castShadow = false; g.add(k); }); return g; },
  () => [cyl(0.5, 1.4)], { tags: ['crystal', 'aurora', 'glow', 'decor', 'light'] });
export const chalet = sc('frost_chalet', 'Alpine Chalet', 'Timber festival chalet with red shutters and a snowy gable roof you can walk on', [6, 6, 5],
  (part, kit) => { const F = T(kit); const g = kit.group(); g.add(F.panel(5.6, 0.6, 4.6, C.rockDark, 0.1)); const w = F.panel(5.4, 3.2, 4.4, C.cream, 0.05); w.position.y = 0.6; g.add(w);
    for (let i = 0; i < 4; i++) { const b = kit.box(5.45, 0.14, 4.45, C.woodDark); b.position.y = 0.9 + i * 0.85; g.add(b); }
    for (const x of [-1.6, 1.6]) { const win = kit.box(0.9, 0.9, 0.05, glowM(kit, C.flame, 0.5)); win.position.set(x, 2.1, 2.22); g.add(win); for (const sx of [-1, 1]) { const sh = kit.box(0.35, 1.0, 0.06, C.wool); sh.position.set(x + sx * 0.65, 2.05, 2.24); g.add(sh); } }
    const door = F.panel(1.1, 1.9, 0.12, C.wood, 0.04); door.position.set(0, 0.6, 2.2); g.add(door); const knob = ball(kit, 0.05, C.gold); knob.position.set(0.35, 1.5, 2.3); g.add(knob);
    const roofGeo = new THREE.BufferGeometry(); const hw = 3.2, hd = 2.8, rh = 2.2, ry = 3.8;
    const v = [-hw, ry, -hd, hw, ry, -hd, 0, ry + rh, -hd, -hw, ry, hd, hw, ry, hd, 0, ry + rh, hd]; roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    roofGeo.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]); const rg = roofGeo.toNonIndexed(); rg.computeVertexNormals(); g.add(kit.mesh(rg, C.wool));
    const snowGeo = rg.clone(); snowGeo.scale(0.85, 1, 1.02); snowGeo.translate(0, 0.28, 0); g.add(kit.mesh(snowGeo, C.snow));
    const sign = signBoard(kit, 1.6, 0.5); sign.position.set(0, 3.0, 2.3); g.add(sign); g.add(icicleRow(kit, 6, 3.85, 2.85, 10)); return g; },
  () => [box(5.6, 3.8, 4.6), surface(6.4, 2.35, 5.6, (u) => 1 - Math.abs(u), [0, 3.8, 0])], { tags: ['house', 'building', 'chalet', 'festival'] });
export const festivalBooth = sc('frost_festival_booth', 'Festival Booth', 'Wooden market stall with a striped awning (hop on the roof)', [3, 3, 2],
  (part, kit) => { const F = T(kit); const g = kit.group(); const counter = F.panel(2.8, 1, 1.2, C.wood, 0.05); counter.position.z = 0.3; g.add(counter); const top = F.panel(3, 0.1, 1.4, C.cream, 0.03); top.position.set(0, 1, 0.3); g.add(top);
    for (const x of [-1.4, 1.4]) for (const z of [-0.8, 0.8]) { const p = kit.cyl(0.06, 0.06, 2.6, C.woodDark, 6); p.position.set(x, 0, z); g.add(p); }
    for (let i = 0; i < 7; i++) { const s = kit.box(3.2 / 7, 0.1, 2, i % 2 ? C.snow : C.wool); s.position.set(-1.6 + (3.2 / 7) * (i + 0.5), 2.6, 0); s.rotation.x = 0.12; g.add(s); }
    for (let i = 0; i < 4; i++) { const m = kit.cyl(0.08, 0.07, 0.16, i % 2 ? C.wool : C.aurora, 10); m.position.set(-0.9 + i * 0.6, 1.1, 0.4); g.add(m); }
    const sign = signBoard(kit, 1.4, 0.4, C.aurora); sign.position.set(0, 2.75, 1.0); g.add(sign); return g; },
  () => [box(2.8, 1.1, 1.4, [0, 0, 0.3]), oneWay(3.2, 0.2, 2, [0, 2.55, 0])], { tags: ['stall', 'market', 'festival', 'shop'] });
export const buntingPoles = sc('frost_bunting_poles', 'Festival Bunting', 'Two tall poles strung with colourful festival bunting and lanterns', [8, 4, 0.6],
  (part, kit) => { const g = kit.group(); for (const x of [-4, 4]) { const p = kit.cyl(0.08, 0.1, 4, C.wood, 6); p.position.x = x; g.add(p); const t = ball(kit, 0.14, C.gold); t.position.set(x, 4.05, 0); g.add(t); }
    const b = bunting(kit, 8, 3.7); b.position.x = -4; g.add(b); for (let i = 0; i < 3; i++) { const l = lanternBall(kit, [C.wool, C.aurora, C.gold][i], 0.15); l.position.set(-2 + i * 2, 3.1, 0); g.add(l); } return g; },
  () => [cyl(0.12, 4, [-4, 0, 0]), cyl(0.12, 4, [4, 0, 0])], { tags: ['festival', 'decor', 'bunting', 'lights'] });
export const igloo = sc('frost_igloo', 'Igloo', 'Packed snow-brick dome with an entrance tunnel (climb on top)', [5, 2.6, 6],
  (part, kit) => { const g = kit.group(); const dome = kit.mesh(new THREE.SphereGeometry(2.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.04, 1), C.snow); dome.position.z = -0.5; g.add(dome); // p1_collide: a 2.6 m dome as its collider / size say (was a 5.2 m snowball)
    const tun = kit.archX(1.6, 1.6, 1.8, 0.35, C.snow); tun.position.set(0, 0, 2.6); g.add(tun); const dark = kit.box(1.0, 1.1, 0.05, C.night); dark.position.set(0, 0, 2.1); g.add(dark); return g; },
  () => [surface(5, 2.6, 5, (u, v) => Math.sqrt(Math.max(0, 1 - u * u - v * v)), [0, 0, -0.5]), box(1.7, 1.7, 1.6, [0, 0, 2.6])], { tags: ['igloo', 'house', 'dome'] });
export const frozenFalls = sc('frost_frozen_waterfall', 'Frozen Waterfall', 'A cascade frozen mid-fall: an icy wall you can climb with the Ice Pick pair', [4, 7, 1.6],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 6; i++) { const c = kit.cyl(0.42, 0.5, 7, iceM(kit, i % 2 ? C.ice : C.iceDeep, 0.8), 8); c.position.set(-1.6 + i * 0.64, 0, 0.1 * Math.sin(i * 2)); c.scale.z = 0.7; g.add(c); }
    const pool = kit.cyl(2.2, 2.2, 0.2, iceM(kit, C.ice, 0.9), 20); pool.position.z = 1; pool.scale.z = 0.5; g.add(pool); const top = kit.landBlock(4.2, 0.4, 1.8, 'snow', { scale: part?.scale || [1, 1, 1] }); top.position.y = 6.8; g.add(top); return g; },
  () => [box(4, 7.2, 1.2, [0, 0, 0], ICE)], { tags: ['waterfall', 'ice', 'wall', 'climb'] });
export const logFence = sc('frost_log_fence', 'Log Fence', 'Rustic split-log fence with snow on the rails', [4, 1.2, 0.4],
  (part, kit) => { const g = kit.group(); for (const x of [-1.9, 0, 1.9]) { const p = kit.cyl(0.1, 0.12, 1.2, C.woodDark, 6); p.position.x = x; g.add(p); const s = snowPile(kit, 0.14, 0.6); s.position.set(x, 1.18, 0); g.add(s); }
    for (const y of [0.45, 0.9]) { const r = kit.cyl(0.07, 0.07, 4, C.wood, 6); r.rotation.z = Math.PI / 2; r.position.set(0, y, 0); g.add(r); const sn = kit.box(3.9, 0.05, 0.14, C.snow); sn.position.y = y + 0.07; g.add(sn); } return g; },
  () => [box(4, 1.02, 0.2), ...[-1.9, 0, 1.9].map((x) => cyl(0.13, 1.28, [x, 0, 0]))], { tags: ['fence', 'wall', 'wood'] });
export const snowmanDeco = sc('frost_snowman_deco', 'Friendly Snowman', 'A cheerful snowman with a top hat and wool scarf', [1.2, 2.2, 1.2],
  (part, kit) => { const g = snowmanBody(kit, 1); const F = T(kit); const e = F.eyes('button'); e.position.set(0, 1.78, 0.24); e.scale.setScalar(0.6); g.add(e); return g; }, () => [cyl(0.5, 0.95), cyl(0.36, 0.6, [0, 0.95, 0]), cyl(0.27, 0.35, [0, 1.55, 0])], { tags: ['snowman', 'decor', 'festival'] });
export const auroraArch = sc('frost_aurora_arch', 'Aurora Arch', 'Festival archway of pine boughs crowned with shimmering aurora ribbons', [6, 5, 1],
  (part, kit) => { const g = kit.group(); for (const x of [-2.7, 2.7]) { const p = kit.cyl(0.25, 0.3, 4.2, C.woodDark, 8); p.position.x = x; g.add(p); for (let i = 0; i < 4; i++) { const b = kit.cone(0.55, 0.8, C.pine, 7); b.position.set(x, 0.6 + i * 0.9, 0); b.userData.passable = 'pine boughs'; g.add(b); } }
    const beam = kit.box(6, 0.4, 0.5, C.wood); beam.position.y = 4.2; g.add(beam); const sign = signBoard(kit, 3, 0.7, C.wool); sign.position.set(0, 3.5, 0.3); g.add(sign);
    [C.aurora, C.auroraV, C.auroraP].forEach((c, i) => { const rb = kit.box(5.8 - i * 0.6, 0.18, 0.04, glowM(kit, c, 0.9)); rb.position.set(0, 4.75 + i * 0.25, -0.1 + i * 0.05); rb.userData.passable = 'aurora light'; rb.castShadow = false; g.add(rb); }); g.userData.fitSolids = 'replace'; return g; },
  () => [cyl(0.3, 4.4, [-2.7, 0, 0]), cyl(0.3, 4.4, [2.7, 0, 0]), box(6, 0.4, 0.5, [0, 4.2, 0])], { tags: ['gate', 'arch', 'festival', 'aurora', 'decor'] });
export const snowStairs = sc('frost_snow_stairs', 'Packed-Snow Steps', 'Steps cut into packed snow, rising toward +Z', [3, 2, 4],
  (part, kit) => { const g = kit.group(); const n = stepsFor(part, 5); if (n > 10) { g.add(stairMeshes(kit, 3, 2, 4, n, [kit.soilInfo('snow').top], partScale(part), 2.8)); return g; } for (let i = 0; i < n; i++) { const s = kit.landBlock(3, (2 * (i + 1)) / n, 4 / n, 'snow', { scale: part?.scale || [1, 1, 1] }); s.position.z = -2 + (4 / n) * (i + 0.5); g.add(s); } return g; }, (part) => stairs(3, 2, 4, stepsFor(part, 5)), { tags: ['stairs', 'steps'] });
export const iceLedge = sc('frost_ice_ledge', 'Icicle Ledge', 'Thin ice ledge you can jump up through, fringed with icicles', [3, 0.3, 2],
  (part, kit) => { const g = kit.group(); const s = kit.roundedBox(3, 0.3, 2, 0.08, iceM(kit, C.ice, 0.85)); g.add(s); const sn = kit.box(2.9, 0.06, 1.9, C.snow); sn.position.y = 0.3; g.add(sn); g.add(icicleRow(kit, 2.8, 0, 0.9, 7)); return g; },
  () => [oneWay(3, 0.36, 2, [0, 0, 0], ICE)], { tags: ['platform', 'ledge', 'ice', 'oneway'] });
export const liftTower = sc('frost_lift_tower', 'Ski-Lift Pylon', 'Steel ski-lift tower with a cable wheel (decor; pair with the Ski-Lift)', [2.4, 7, 1],
  (part, kit) => { const F = T(kit); const g = kit.group(); const p = kit.cyl(0.2, 0.3, 6.5, C.metal, 8); g.add(p); const cross = kit.box(2.4, 0.25, 0.3, C.wool); cross.position.y = 6.4; g.add(cross);
    for (const x of [-1, 1]) { const w = kit.cyl(0.3, 0.3, 0.12, C.ink, 12); w.rotation.x = Math.PI / 2; w.position.set(x, 6.2, 0); g.add(w); } const base = F.panel(1, 0.4, 1, C.rockDark, 0.1); g.add(base); return g; },
  () => [cyl(0.3, 6.6)], { tags: ['lift', 'tower', 'metal', 'pole'] });
export const snowGround = sc('frost_snowfield', 'Snowfield', 'Wide flat snowfield floor', [10, 1, 10],
  (part, kit) => kit.landBlock(10, 1, 10, 'snow', { scale: part?.scale || [1, 1, 1], radius: 0.2 }), () => [box(10, 1, 10)], { tags: ['floor', 'ground', 'field'] });

export const LAND = [snowBlock, glacierBlock, snowSlope, iceSlope, skiJump, moguls, snowDrift, halfPipe, sledChute, frozenPond, iceArch, pineTree, pineGrove, cragRock, cliffLedge, icePillar, crystals, auroraCrystals, chalet, festivalBooth, buntingPoles, igloo, frozenFalls, logFence, snowmanDeco, auroraArch, snowStairs, iceLedge, liftTower, snowGround];
