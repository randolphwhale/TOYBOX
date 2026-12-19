// realm scenery (no create): castle pieces, village, forest, caves, throne room.
import * as THREE from 'three';
import { box, cyl, oneWay, ellipsoid, stairs, arcBridge, surface } from '../../collision/shapes.js';
import { C, R, glowMat } from './common.js';
import { stepsFor, stairMeshes, partScale } from '../../terrain/index.js';

// brick block: rounded parchment-stone body + mortar bands + staggered joints on the front/back faces
function bricks(kit, F, w, h, d, o = {}) {
  const g = kit.group();
  g.add(F.panel(w, h, d, o.color ?? 'stone', 0.08));
  const mort = F.m(o.mortar ?? C.mortar), rows = Math.max(1, Math.round(h / 0.55)), rh = h / rows;
  for (let i = 1; i < rows; i++) { const b = kit.box(w + 0.02, 0.05, d + 0.02, mort); b.position.y = i * rh - 0.025; g.add(b); }
  const cols = Math.max(1, Math.round(w / 0.9));
  for (let i = 0; i < rows; i++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + ((c + (i % 2 ? 0.5 : 1)) * w) / cols; if (x >= w / 2 - 0.1 || x <= -w / 2 + 0.1) continue;
    for (const s of [-1, 1]) { const j = kit.box(0.05, rh - 0.06, 0.02, mort); j.position.set(x, i * rh + 0.03, s * (d / 2 + 0.005)); g.add(j); }
  }
  if (o.moss) { const m = kit.blob(Math.min(w, d) * 0.3, F.m(C.moss), undefined, 1.6, 0.35, 1.2); m.position.set(-w * 0.2, h - 0.08, d * 0.1); m.userData.passable = 'moss'; g.add(m); }
  return g;
}
const merlons = (kit, F, w, d, y, n, c = 'stone') => { const g = kit.group(); const mw = w / (n * 2 - 1); for (let i = 0; i < n; i++) { const m = F.panel(mw, 0.6, d, c, 0.05); m.position.set(-w / 2 + mw / 2 + i * mw * 2, y, 0); g.add(m); } return g; };
const sz = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);

const S = (spec) => ({ category: 'land', scaleMode: 'xyz', props: {}, tier: 0, ...spec });

const oakCrown = [[0, 5.2, 0, 2.4], [-1.8, 5.0, 0.5, 1.6], [1.8, 5.1, -0.4, 1.7], [0.5, 6.4, 0.6, 1.5], [-0.6, 6.2, -0.9, 1.4], [0.2, 4.9, 1.8, 1.4], [-0.2, 4.8, -1.8, 1.4]];

export const LAND = [
  S({ id: 'realm_castle_block', label: 'Castle Block', description: 'Parchment-stone brick block (stretch it into walls and floors)', size: [2, 2, 2], tags: ['castle', 'block', 'stone'],
    buildMesh: (part, kit) => bricks(kit, R(kit), 2, 2, 2, { moss: true }), colliders: () => [box(2, 2, 2)] }),
  S({ id: 'realm_crenel_wall', label: 'Crenellated Wall', description: 'Castle wall with walkable battlements', size: [4, 3.6, 1.2], tags: ['castle', 'wall', 'battlement'],
    buildMesh: (part, kit) => { const F = R(kit); const g = bricks(kit, F, 4, 3, 1.2); g.add(merlons(kit, F, 4, 1.2, 3, 4)); const ban = kit.box(0.7, 1.4, 0.05, F.m(C.purple)); ban.position.set(0, 1.1, 0.63); g.add(ban); const tr = kit.box(0.7, 0.12, 0.06, F.m(C.gold)); tr.position.set(0, 2.45, 0.64); g.add(tr); const em = kit.sphere(0.16, glowMat(F, C.ember, 0.8)); em.position.set(0, 1.75, 0.6); em.scale.z = 0.3; g.add(em); return g; },
    colliders: () => [box(4, 3, 1.2), box(0.57, 0.6, 1.2, [-1.71, 3, 0]), box(0.57, 0.6, 1.2, [-0.57, 3, 0]), box(0.57, 0.6, 1.2, [0.57, 3, 0]), box(0.57, 0.6, 1.2, [1.71, 3, 0])] }),
  S({ id: 'realm_round_tower', label: 'Castle Round Tower', description: 'Tall round tower with a walkable crenellated top', size: [4, 7, 4], scaleMode: 'uniform', tier: 0, tags: ['castle', 'tower'],
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group();
      g.add(kit.cyl(1.8, 1.95, 6, F.m(C.stone), 20));
      for (let i = 1; i < 10; i++) { const b = kit.cyl(1.82 + 0.15 * (1 - i / 10), 1.82 + 0.15 * (1 - i / 10), 0.05, F.m(C.mortar), 20); b.position.y = i * 0.6; g.add(b); }
      const cap = kit.cyl(2.05, 2.05, 0.3, F.m(C.stoneDark), 20); cap.position.y = 6; g.add(cap);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const m = F.panel(0.7, 0.7, 0.45, 'stone', 0.05); m.position.set(Math.sin(a) * 1.85, 6.3, Math.cos(a) * 1.85); m.rotation.y = a; g.add(m); }
      for (const y of [2, 4.2]) { const w = kit.roundedBox(0.45, 0.8, 0.2, 0.1, F.m(0x2b2440)); w.position.set(0, y, 1.88); g.add(w); const gl = kit.box(0.3, 0.55, 0.05, glowMat(F, C.flame, 0.6)); gl.position.set(0, y + 0.1, 1.97); g.add(gl); }
      const door = kit.roundedBox(1.0, 1.6, 0.2, 0.1, F.m(C.woodDark)); door.position.set(0, 0, 1.9); g.add(door);
      const ban = kit.box(0.9, 1.8, 0.05, F.m(C.purple)); ban.position.set(1.3, 3, 1.35); ban.rotation.y = 0.75; g.add(ban);
      return g;
    }, colliders: () => [cyl(1.95, 6.3)] }),
  S({ id: 'realm_keep_roof', label: 'Keep Roof', description: 'Pointed royal-purple roof with a golden finial and pennant', size: [4.4, 4, 4.4], scaleMode: 'uniform', tags: ['castle', 'roof'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const rim = kit.cyl(2.2, 2.2, 0.25, F.m(C.stoneDark), 20); g.add(rim); const c = kit.cone(2.2, 3.2, F.m(C.purple), 20); c.position.y = 0.25; g.add(c); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const rg = kit.group(); rg.rotation.y = a; const s = kit.box(0.07, 3.86, 0.07, F.m(0x55308a)); s.position.set(0, 0.22, 2.2); s.rotation.x = -Math.atan2(2.2, 3.2); rg.add(s); g.add(rg); } const f = kit.sphere(0.18, F.m(C.gold)); f.position.y = 3.4; g.add(f); const pole = kit.cyl(0.03, 0.03, 0.8, F.m(C.gold), 6); pole.position.y = 3.6; g.add(pole); const pen = kit.cone(0.2, 0.7, F.m(C.ember), 3); pen.rotation.z = -Math.PI / 2; pen.scale.z = 0.15; pen.position.set(0.35, 4.15, 0); g.add(pen); g.userData.fitSolids = 'replace'; return g; },
    colliders: () => [cyl(2.2, 1.2), cyl(1.2, 2.2, [0, 1.2, 0])] }),
  S({ id: 'realm_castle_stairs', label: 'Castle Stairs', description: 'Stone steps (rise toward +Z)', size: [3, 2, 4], tags: ['castle', 'stairs'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const n = stepsFor(part, 5); if (n > 10) { g.add(stairMeshes(kit, 3, 2, 4, n, [F.m('base'), F.m('stone')], partScale(part))); return g; } for (let i = 0; i < n; i++) { const s = F.panel(3, (2 * (i + 1)) / n, 4 / n, i % 2 ? 'stone' : 'base', 0.05); s.position.z = -2 + (4 / n) * (i + 0.5); g.add(s); } return g; },
    colliders: (part) => stairs(3, 2, 4, stepsFor(part, 5)) }),
  S({ id: 'realm_castle_gate', label: 'Castle Gate Arch', description: 'Grand arched gateway with towers (fits a Portcullis inside)', size: [7, 6, 2], scaleMode: 'none', tags: ['castle', 'gate', 'arch'],
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group();
      for (const s of [-1, 1]) { const p = bricks(kit, F, 2, 5, 2); p.position.x = s * 2.5; g.add(p); const t = merlons(kit, F, 2, 2, 5, 2); t.position.x = s * 2.5; g.add(t); const tc = F.panel(0.6, 0.6, 2, 'stone'); tc.position.set(s * 2.5, 5, 0); }
      const top = bricks(kit, F, 3, 1.4, 2); top.position.y = 3.6; g.add(top);
      const ar = kit.archX(3, 3.6, 2.02, 0.35, F.m(C.stoneDark)); g.add(ar);
      const key = kit.roundedBox(0.5, 0.6, 2.1, 0.06, F.m(C.gold)); key.position.y = 3.45; g.add(key);
      const crest = kit.sphere(0.3, glowMat(F, C.ember, 0.8)); crest.position.set(0, 4.3, 1.02); crest.scale.z = 0.3; g.add(crest);
      for (const s of [-1, 1]) { const b = kit.box(1.0, 2.2, 0.05, F.m(C.purple)); b.position.set(s * 2.5, 2.2, 1.03); g.add(b); const t = kit.box(1.0, 0.12, 0.06, F.m(C.gold)); t.position.set(s * 2.5, 4.3, 1.04); g.add(t); }
      return g;
    }, colliders: () => [box(2, 5, 2, [-2.5, 0, 0]), box(2, 5, 2, [2.5, 0, 0]), box(3, 1.4, 2, [0, 3.6, 0]), box(0.67, 0.6, 2, [-3.17, 5, 0]), box(0.67, 0.6, 2, [-1.83, 5, 0]), box(0.67, 0.6, 2, [1.83, 5, 0]), box(0.67, 0.6, 2, [3.17, 5, 0])] }),
  S({ id: 'realm_drawbridge_deck', label: 'Drawbridge Deck', description: 'Sturdy plank bridge with iron bands and chains', size: [3, 0.4, 6], tags: ['bridge', 'wood'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); for (let i = 0; i < 6; i++) { const p = kit.roundedBox(0.48, 0.3, 6, 0.04, F.m(i % 2 ? C.wood : 0x7a4e28)); p.position.x = -1.25 + i * 0.5; g.add(p); } for (const z of [-2.2, 0, 2.2]) { const b = kit.box(3.04, 0.32, 0.15, F.m(C.steelDark)); b.position.z = z; g.add(b); } for (const s of [-1, 1]) { const c = kit.cyl(0.05, 0.05, 2.4, F.m(C.steelDark), 6); c.position.set(s * 1.45, 0.3, 2.6); c.rotation.x = -0.5; g.add(c); } return g; },
    colliders: () => [box(3, 0.3, 6)] }),
  S({ id: 'realm_cobble_road', label: 'Cobble Road', description: 'Cobblestone road slab', size: [4, 0.3, 4], tags: ['road', 'path', 'floor'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(F.panel(4, 0.2, 4, 'dark', 0.05)); let k = 0; for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) { const c = kit.roundedBox(0.68, 0.12, 0.68, 0.08, F.m([C.stone, C.parchment, 0xcfc3a5][(k++) % 3])); c.position.set(-1.6 + x * 0.8 + (z % 2 ? 0.1 : -0.1), 0.15, -1.6 + z * 0.8); g.add(c); } return g; },
    colliders: () => [box(4, 0.27, 4)] }),
  S({ id: 'realm_thatched_hut', label: 'Thatched Hut', description: 'Cosy village cottage with a straw roof (walkable roof edge)', size: [3.6, 4, 3.6], scaleMode: 'uniform', tags: ['village', 'house'],
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group();
      g.add(F.panel(3.2, 2.2, 3.2, 'light', 0.06));
      for (const x of [-1.55, 1.55]) for (const z of [-1.55, 1.55]) { const b = kit.box(0.18, 2.25, 0.18, F.m(C.woodDark)); b.position.set(x, 0, z); g.add(b); }
      const beam = kit.box(3.3, 0.16, 0.18, F.m(C.woodDark)); beam.position.set(0, 1.2, 1.62); g.add(beam);
      const roof = kit.cone(2.7, 2.0, F.m(C.straw), 4); roof.rotation.y = Math.PI / 4; roof.position.y = 2.1; g.add(roof);
      const tuft = kit.cone(0.4, 0.5, F.m(0xd2ad46), 6); tuft.position.y = 3.95; g.add(tuft);
      const door = kit.roundedBox(0.9, 1.5, 0.12, 0.08, F.m(C.wood)); door.position.set(-0.6, 0, 1.6); g.add(door);
      const knob = kit.sphere(0.06, F.m(C.gold)); knob.position.set(-0.3, 0.7, 1.68); g.add(knob);
      const win = kit.roundedBox(0.7, 0.6, 0.1, 0.06, glowMat(F, C.flame, 0.5)); win.position.set(0.75, 0.9, 1.6); g.add(win);
      const sill = kit.box(0.8, 0.08, 0.2, F.m(C.woodDark)); sill.position.set(0.75, 0.85, 1.65); g.add(sill);
      for (let i = 0; i < 3; i++) { const fl = kit.sphere(0.08, F.m([0xff7ab8, C.gold, C.purpleLight][i])); fl.position.set(0.5 + i * 0.25, 0.95, 1.75); g.add(fl); }
      const ch = kit.box(0.4, 1.4, 0.4, F.m(C.stoneDark)); ch.position.set(1.0, 2.6, -0.6); g.add(ch);
      g.userData.fitSolids = 'replace'; return g;
    }, colliders: () => [box(3.2, 2.2, 3.2), cyl(1.6, 1.0, [0, 2.2, 0])] }),
  S({ id: 'realm_market_stall', label: 'Market Stall', description: 'Striped-canopy stall piled with fruit and wares (canopy is a bouncy-ish one-way top)', size: [3, 2.8, 2], scaleMode: 'none', tags: ['village', 'market', 'shop'],
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group();
      const ctr = kit.roundedBox(2.8, 1.0, 1.0, 0.05, F.m(C.wood)); ctr.position.z = 0.4; g.add(ctr);
      const top = kit.box(2.9, 0.08, 1.1, F.m(C.woodDark)); top.position.set(0, 1.0, 0.4); g.add(top);
      for (const x of [-1.35, 1.35]) for (const z of [-0.8, 0.85]) { const p = kit.cyl(0.06, 0.06, 2.6, F.m(C.woodDark), 6); p.position.set(x, 0, z); g.add(p); }
      for (let i = 0; i < 6; i++) { const s = kit.box(0.5, 0.1, 2.0, F.m(i % 2 ? C.cream : C.purple)); s.position.set(-1.25 + i * 0.5, 2.6, 0); s.rotation.x = 0.12; g.add(s); const fr = kit.cone(0.25, 0.25, F.m(i % 2 ? C.cream : C.purple), 3); fr.rotation.x = Math.PI; fr.position.set(-1.25 + i * 0.5, 2.3, 1.05); g.add(fr); }
      const fruit = [0xd94a3a, 0xf2c14e, 0x7fc94a, 0xff9a2e, 0x9d6fd6];
      for (let i = 0; i < 14; i++) { const f = kit.sphere(0.11, F.m(fruit[i % 5])); f.position.set(-1.2 + (i % 7) * 0.4, 1.08, 0.2 + ((i / 7) | 0) * 0.3); g.add(f); }
      const sign = kit.roundedBox(1.0, 0.35, 0.06, 0.04, F.m(C.cream)); sign.position.set(0, 0.35, 0.92); g.add(sign);
      const coin = kit.cyl(0.12, 0.12, 0.04, F.m(C.gold), 12); coin.rotation.x = Math.PI / 2; coin.position.set(0, 0.52, 0.96); g.add(coin);
      return g;
    }, colliders: () => [box(2.8, 1.08, 1.0, [0, 0, 0.4]), ...[-1.35, 1.35].flatMap(x => [-0.8, 0.85].map(z => cyl(0.06, 2.6, [x, 0, z]))), ...Array.from({ length: 14 }, (_, i) =>
      ellipsoid(0.11, 0.11, 0.11, [-1.2 + i % 7 * 0.4, 1.08, 0.2 + Math.floor(i / 7) * 0.3])), oneWay(2.9, 0.2, 2.0, [0, 2.55, 0], { bouncy: 13 })] }),
  S({ id: 'realm_well', label: 'Village Well', description: 'Round stone well with a little roof and bucket', size: [2.2, 3, 2.2], scaleMode: 'uniform', tags: ['village', 'well', 'water'],
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group();
      g.add(kit.cyl(1.0, 1.05, 0.9, F.m(C.stone), 16)); const lip = kit.cyl(1.08, 1.08, 0.15, F.m(C.stoneDark), 16); lip.position.y = 0.85; g.add(lip);
      const wat = kit.cyl(0.85, 0.85, 0.05, F.m(0x3a8ac8, { emissive: 0x123a5a }), 16); wat.position.y = 0.7; g.add(wat);
      for (const s of [-1, 1]) { const p = kit.cyl(0.07, 0.07, 1.9, F.m(C.woodDark), 6); p.position.set(s * 0.9, 0.9, 0); g.add(p); }
      const ax = kit.cyl(0.05, 0.05, 1.8, F.m(C.wood), 6); ax.rotation.z = Math.PI / 2; ax.position.set(0.9, 2.2, 0); g.add(ax);
      const rf = kit.cone(1.4, 0.8, F.m(C.red), 4); rf.rotation.y = Math.PI / 4; rf.position.y = 2.6; rf.scale.z = 0.7; g.add(rf);
      const rope = kit.cyl(0.015, 0.015, 0.8, F.m(C.cream), 4); rope.position.set(0, 1.4, 0); g.add(rope);
      const bucket = kit.cyl(0.18, 0.15, 0.25, F.m(C.wood), 10); bucket.position.set(0, 1.18, 0); g.add(bucket);
      g.userData.fitSolids = 'replace'; return g;
    }, colliders: () => [cyl(1.08, 1.0)] }),
  S({ id: 'realm_hay_bale', label: 'Round Straw Bale', description: 'Round straw bale (soft landing!)', size: [1.4, 1.2, 1.4], tags: ['farm', 'village', 'straw'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const b = kit.cyl(0.6, 0.6, 1.4, F.m(C.straw), 16); b.rotation.z = Math.PI / 2; b.position.set(0.7, 0.6, 0); g.add(b); for (const x of [-0.35, 0.35]) { const band = kit.cyl(0.62, 0.62, 0.06, F.m(0xb5852a), 16); band.rotation.z = Math.PI / 2; band.position.set(x + 0.03, 0.6, 0); g.add(band); } const sp = kit.blob(0.3, F.m(0xd8b44a), undefined, 1.2, 0.4, 1); sp.position.set(0, 1.12, 0.1); g.add(sp); return g; },
    colliders: () => [box(1.4, 1.2, 1.2)] }),
  S({ id: 'realm_great_oak', label: 'Great Oak', description: 'Ancient oak; its leafy crown is a platform you can land on', size: [6, 8, 6], scaleMode: 'uniform', tags: ['forest', 'tree'],
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group();
      const tr = kit.cyl(0.6, 0.95, 5.2, F.m(0x6b4626), 10); g.add(tr);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const rt = kit.cone(0.35, 1.2, F.m(0x6b4626), 6); rt.position.set(Math.sin(a) * 0.8, 0, Math.cos(a) * 0.8); rt.rotation.set(Math.cos(a) * 0.8, 0, -Math.sin(a) * 0.8); g.add(rt); }
      for (const s of [-1, 1]) { const br = kit.cyl(0.2, 0.32, 1.8, F.m(0x6b4626), 8); br.position.set(s * 0.4, 3.6, 0); br.rotation.z = -s * 0.9; g.add(br); }
      for (const [x, y, z, r] of oakCrown) { const p = kit.leafBall(r, F.m(r > 2 ? C.green : C.leaf)); p.position.set(x, y - r * 0.6, z); g.add(p); }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const ac = kit.sphere(0.12, F.m(0xa8743a)); ac.position.set(Math.sin(a) * 2.2, 4.8, Math.cos(a) * 2.2); g.add(ac); }
      const door = kit.roundedBox(0.6, 0.9, 0.1, 0.1, F.m(C.purple)); door.position.set(0, 0, 0.88); door.rotation.x = -0.1; g.add(door);
      return g;
    }, colliders: () => [cyl(0.85, 5.2), ...oakCrown.map(([x, y, z, r]) => ellipsoid(r, r, r, [x, y - r * 0.6, z], { oneWay: true }))] }),
  S({ id: 'realm_mushroom_ring', label: 'Mushroom Ring', description: 'Fairy ring of glowing mushrooms; the big caps are bouncy', size: [4, 1.2, 4], scaleMode: 'uniform', tags: ['forest', 'mushroom', 'fairy', 'bouncy'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const cols = [C.purpleLight, C.ember, C.bloom]; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, big = i % 3 === 0; const st = kit.cyl(big ? 0.14 : 0.07, big ? 0.18 : 0.09, big ? 0.7 : 0.35, F.m(C.cream), 8); st.position.set(Math.sin(a) * 1.7, 0, Math.cos(a) * 1.7); g.add(st); const cap = kit.blob(big ? 0.45 : 0.22, glowMat(F, cols[i % 3], big ? 0.5 : 0.8), undefined, 1, 0.5, 1); cap.position.set(Math.sin(a) * 1.7, big ? 0.62 : 0.3, Math.cos(a) * 1.7); g.add(cap); } const sp = kit.sparkleRing(1.7, C.purpleLight); sp.position.y = 0.05; g.add(sp); return g; },
    colliders: () => Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return cyl(i % 3 ? 0.22 : 0.45, i % 3 ? 0.5 : 1, [Math.sin(a) * 1.7, 0, Math.cos(a) * 1.7], i % 3 ? {} : { bouncy: 15 }); }) }),
  S({ id: 'realm_crystal_cave_wall', label: 'Crystal Cave Wall', description: 'Craggy cave rock studded with glowing purple crystals', size: [4, 4, 1.6], tags: ['cave', 'crystal', 'rock'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const rk = F.m(0x5a5068); for (const [x, y, z, s] of [[-1.1, 0, 0, 1.3], [1.0, 0, 0.1, 1.2], [0, 1.6, -0.1, 1.4], [-1.2, 2.4, 0, 1.0], [1.2, 2.2, 0, 1.1], [0, 0, 0, 1.2]]) { const b = kit.blob(s, rk, undefined, 1, 1.05, 0.6); b.position.set(x, y, z); g.add(b); } for (const [x, y, r] of [[-0.6, 1.0, 0.4], [0.9, 2.6, -0.5], [0.3, 0.3, 0.3], [-1.3, 3.0, 0.6], [1.4, 0.8, -0.3]]) { const c = kit.cone(0.22, 0.9, glowMat(F, C.crystal, 0.9), 5); c.position.set(x, y, 0.75); c.rotation.set(0.9, 0, r); g.add(c); const c2 = kit.cone(0.12, 0.5, glowMat(F, 0xe0c8ff, 1), 5); c2.position.set(x + 0.2, y, 0.7); c2.rotation.set(0.8, 0, r - 0.6); g.add(c2); } g.userData.fitSolids = 'replace'; return g; },
    colliders: () => [box(4, 4, 1.4)] }),
  S({ id: 'realm_crystal_cluster', label: 'Crystal Cluster', description: 'Free-standing cluster of glowing crystals', size: [1.6, 2, 1.6], scaleMode: 'uniform', tags: ['cave', 'crystal'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const base = kit.blob(0.7, F.m(0x5a5068), undefined, 1.1, 0.5, 1); g.add(base); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const c = kit.cone(0.16 + (i % 2) * 0.08, 0.9 + (i % 3) * 0.4, glowMat(F, i % 2 ? C.crystal : 0x7fd4ff, 0.9), 5); c.position.set(Math.sin(a) * 0.3, 0.4, Math.cos(a) * 0.3); c.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4); g.add(c); } const big = kit.cone(0.28, 1.8, glowMat(F, C.crystal, 1), 5); big.position.y = 0.3; g.add(big); g.userData.fitSolids = 'replace'; return g; },
    colliders: () => [cyl(0.6, 1.6)] }),
  S({ id: 'realm_throne', label: 'Ember Throne', description: 'Royal throne on a dais: gold, purple velvet and an ember crest', size: [3, 3.6, 3], scaleMode: 'uniform', tags: ['castle', 'throne', 'royal'],
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group();
      const d1 = F.panel(3, 0.3, 3, 'stone', 0.05); g.add(d1); const d2 = F.panel(2.4, 0.3, 2.4, 'light', 0.05); d2.position.y = 0.3; g.add(d2);
      const rug = kit.box(0.9, 0.02, 1.6, F.m(C.purple)); rug.position.set(0, 0.6, 0.9); g.add(rug);
      const seat = kit.roundedBox(1.2, 0.7, 1.0, 0.1, F.m(C.gold)); seat.position.y = 0.6; g.add(seat);
      const cush = kit.roundedBox(1.0, 0.18, 0.85, 0.08, F.m(C.purple)); cush.position.set(0, 1.3, 0.05); g.add(cush);
      const back = kit.roundedBox(1.2, 2.2, 0.3, 0.12, F.m(C.gold)); back.position.set(0, 1.3, -0.4); g.add(back);
      const vel = kit.roundedBox(0.9, 1.6, 0.06, 0.08, F.m(C.purple)); vel.position.set(0, 1.5, -0.24); g.add(vel);
      for (const s of [-1, 1]) { const arm = kit.roundedBox(0.2, 0.4, 1.0, 0.06, F.m(C.gold)); arm.position.set(s * 0.6, 1.3, 0); g.add(arm); const kn = kit.sphere(0.13, F.m(C.gold)); kn.position.set(s * 0.6, 1.62, 0.45); g.add(kn); const sp = kit.cone(0.1, 0.4, F.m(C.gold), 6); sp.position.set(s * 0.5, 3.5, -0.4); g.add(sp); }
      const crest = kit.sphere(0.25, glowMat(F, C.ember, 1)); crest.position.set(0, 3.2, -0.25); crest.scale.z = 0.4; g.add(crest);
      const crown = kit.cyl(0.3, 0.25, 0.2, F.m(C.gold), 8); crown.position.set(0, 3.45, -0.4); g.add(crown);
      return g;
    }, colliders: () => [box(3, 0.3, 3), box(2.4, 0.6, 2.4), box(1.2, 1.3, 1.0, [0, 0, 0]), box(1.2, 3.5, 0.3, [0, 0, -0.4])] }),
  S({ id: 'realm_stone_bridge', label: 'Stone Arch Bridge', description: 'Humped stone bridge (walk over it, sail under it)', size: [3, 2.5, 8], tags: ['bridge', 'stone'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const n = 10; for (let i = 0; i < n; i++) { const v = -1 + (2 * (i + 0.5)) / n; const y = Math.cos((v * Math.PI) / 2) * 2.5; const s = F.panel(3, 0.5, 8 / n + 0.05, i % 2 ? 'stone' : 'base', 0.04); s.position.set(0, y - 0.45, v * 4); s.rotation.x = Math.sin((v * Math.PI) / 2) * 0.55; g.add(s); for (const sx of [-1, 1]) { const r = kit.box(0.2, 0.35, 8 / n + 0.05, F.m(C.stoneDark)); r.position.set(sx * 1.42, y - 0.05, v * 4); r.rotation.x = s.rotation.x; g.add(r); } } return g; },
    colliders: () => [arcBridge(3, 2.55, 8, 0.6), ...[-1.42, 1.42].map(x => arcBridge(0.2, 2.5, 8, 0.35, [x, 0.3, 0]))] }),
  S({ id: 'realm_forest_block', label: 'Forest Earth Block', description: 'Enchanted-wood earth block: mossy flagstone top, root-veined dark loam sides, ferns, a toadstool and a glowing rune stone', size: [4, 2, 4], tags: ['forest', 'ground', 'block', 'grass', 'moss'],
    // W7: was a plain meadow grass block (realm levels read as meadow). Now: deep moss flagstones on top, plum-brown loam
    // sides with a moss lip, gnarled roots over the edges, fern tufts, a red toadstool and a faintly glowing rune stone.
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group(); const sc = sz(part);
      const top = kit.texMat('stone', 0x53933f), side = kit.texMat('soil:0x3e7f34:0x5b4034', 0xffffff, { ao: 0.42 });
      g.add(kit.terrain(kit.geo.rounded(4, 2, 4, 0.14, sc), { top: 2, scale: sc, topMat: top, sideMat: side, topTile: 1.5 }));
      const root = F.m(0x6b4a33), moss = F.m(C.moss), fern = F.m(C.leaf);
      for (const [x, z, ry] of [[-2, 0.6, 0], [2, -0.9, Math.PI], [0.7, 2, -Math.PI / 2], [-1.1, -2, Math.PI / 2]]) { // roots curling over the rim
        const r = kit.torus(0.42, 0.09, root); r.geometry.translate(0, -0.51, 0); r.rotation.set(0, ry, Math.PI / 2); r.scale.set(1, 1, 1.4); r.position.set(x, 1.62, z); g.add(r);
      }
      for (const [x, z, k] of [[-1.3, 1.2, 1], [1.25, -1.15, 0.8], [1.45, 1.45, 1.1]]) { // fern tufts (fanned leaves)
        for (let i = 0; i < 5; i++) { const l = kit.cone(0.09 * k, 0.6 * k, fern, 4); l.position.set(x, 2, z); l.rotation.set(Math.cos(i * 1.26) * 0.7, 0, Math.sin(i * 1.26) * 0.7); g.add(l); }
      }
      const stem = kit.cyl(0.07, 0.09, 0.3, F.m(0xf3ead2), 8); stem.position.set(0.3, 2, 1.55); g.add(stem); // toadstool
      const cap = kit.sphere(0.2, F.m(0xd8402e)); cap.scale.set(1.1, 0.55, 1.1); cap.position.set(0.3, 2.24, 1.55); g.add(cap);
      for (const [dx, dz] of [[0.08, 0.05], [-0.07, 0.08], [0, -0.1]]) { const d = kit.sphere(0.035, F.m(0xfff6e8)); d.position.set(0.3 + dx, 2.42, 1.55 + dz); g.add(d); }
      const st = kit.blob(0.3, F.m(C.stone), undefined, 1.2, 0.9, 1); st.position.set(-1.25, 2, -1.25); g.add(st); // rune stone
      const rune = kit.box(0.04, 0.22, 0.12, glowMat(F, 0x7fe0ff, 0.9)); rune.position.set(-1.25, 2.16, -0.92); rune.castShadow = false; g.add(rune);
      const mp = kit.blob(0.35, moss, undefined, 1.6, 0.25, 1.2); mp.position.set(0.9, 1.97, 0.2); g.add(mp); // moss cushion
      return g;
    },
    colliders: () => [box(4, 2, 4)] }),
  S({ id: 'realm_wood_fence', label: 'Wooden Fence', description: 'Rustic fence segment', size: [3, 1.1, 0.3], tags: ['village', 'fence', 'farm'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); for (const x of [-1.4, 0, 1.4]) { const p = kit.box(0.16, 1.1, 0.16, F.m(C.woodDark)); p.position.x = x; g.add(p); const c = kit.cone(0.11, 0.15, F.m(C.woodDark), 4); c.position.set(x, 1.1, 0); c.rotation.y = Math.PI / 4; g.add(c); } for (const y of [0.35, 0.75]) { const r = kit.box(3, 0.12, 0.08, F.m(C.wood)); r.position.set(0, y, 0.06); g.add(r); } g.userData.fitSolids = 'replace'; return g; },
    colliders: () => [box(3, 1.1, 0.25)] }),
  S({ id: 'realm_banner_post', label: 'Banner Post', description: 'Tall pole with an Emberhold banner', size: [1, 4, 0.4], scaleMode: 'uniform', tags: ['decor', 'banner', 'flag'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(kit.cyl(0.07, 0.09, 4, F.m(C.woodDark), 8)); const ban = kit.box(0.05, 1.6, 0.9, F.m(C.purple)); ban.position.set(0, 2.2, 0.48); g.add(ban); const tr = kit.box(0.06, 0.12, 0.92, F.m(C.gold)); tr.position.set(0, 3.68, 0.48); g.add(tr); const em = kit.sphere(0.2, glowMat(F, C.ember, 0.9)); em.position.set(0.03, 3.1, 0.48); em.scale.x = 0.3; g.add(em); const tip = kit.cone(0.1, 0.25, F.m(C.gold), 6); tip.position.y = 4; g.add(tip); const swallow = kit.cone(0.3, 0.4, F.m(C.purple), 3); swallow.rotation.x = Math.PI; swallow.scale.x = 0.12; swallow.position.set(0, 2.2, 0.48); g.add(swallow); return g; },
    colliders: () => [cyl(0.12, 4)] }),
  S({ id: 'realm_torch_post', label: 'Torch Post', description: 'Iron torch stand with a flickering ember flame', size: [0.6, 2, 0.6], scaleMode: 'uniform', tags: ['decor', 'light', 'torch'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(kit.cyl(0.05, 0.08, 1.6, F.m(C.steelDark), 6)); const cup = kit.cyl(0.2, 0.1, 0.25, F.m(C.steelDark), 8); cup.position.y = 1.55; g.add(cup); const fl = kit.cone(0.16, 0.45, glowMat(F, C.ember, 1.4), 7); fl.position.y = 1.75; fl.castShadow = false; g.add(fl); const fl2 = kit.cone(0.09, 0.3, glowMat(F, C.flame, 1.6), 7); fl2.position.y = 1.78; fl2.castShadow = false; g.add(fl2); return g; },
    colliders: () => [cyl(0.15, 1.8)] }),
  S({ id: 'realm_weapon_rack', label: 'Weapon Rack', description: 'Armoury rack of swords, spears and a shield (decor)', size: [2.2, 2, 0.7], scaleMode: 'none', tags: ['decor', 'armoury'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); for (const x of [-1, 1]) { const p = kit.box(0.14, 1.9, 0.14, F.m(C.woodDark)); p.position.x = x; g.add(p); } for (const y of [0.3, 1.5]) { const r = kit.box(2.2, 0.12, 0.3, F.m(C.wood)); r.position.y = y; g.add(r); } for (let i = 0; i < 4; i++) { const b = kit.box(0.08, 1.3, 0.03, F.m(C.steel)); b.position.set(-0.7 + i * 0.45, 0.42, 0.1); b.rotation.z = (i % 2 ? 0.08 : -0.08); g.add(b); const gd = kit.box(0.26, 0.05, 0.06, F.m(C.gold)); gd.position.set(-0.7 + i * 0.45, 1.55, 0.1); g.add(gd); } const sh = kit.roundedBox(0.6, 0.75, 0.06, 0.05, F.m(C.purple)); sh.position.set(0.75, 0.55, 0.22); g.add(sh); return g; },
    colliders: () => [box(2.2, 1.9, 0.5)] }),
  S({ id: 'realm_tourney_tent', label: 'Tourney Tent', description: 'Striped pavilion tent with pennant', size: [3.4, 4, 3.4], scaleMode: 'uniform', tags: ['tourney', 'tent', 'festival'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const n = 10; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const p = kit.box(1.08, 2.2, 0.06, F.m(i % 2 ? C.cream : C.purple)); p.position.set(Math.sin(a + Math.PI / n) * 1.6, 0, Math.cos(a + Math.PI / n) * 1.6); p.rotation.y = a + Math.PI / n; g.add(p); } const rf = kit.cone(2.1, 1.6, F.m(C.purple), n); rf.position.y = 2.2; g.add(rf); const rim = kit.cyl(2.1, 2.1, 0.15, F.m(C.gold), n); rim.position.y = 2.15; g.add(rim); const pole = kit.cyl(0.04, 0.04, 0.8, F.m(C.gold), 6); pole.position.y = 3.7; g.add(pole); const pen = kit.cone(0.2, 0.8, F.m(C.ember), 3); pen.rotation.z = -Math.PI / 2; pen.scale.z = 0.15; pen.position.set(0.4, 4.3, 0); g.add(pen); const fl = kit.box(0.9, 1.6, 0.04, F.m(0x2b2440)); fl.position.set(0, 0, 1.62); g.add(fl); g.userData.fitSolids = 'replace'; return g; },
    colliders: () => [cyl(1.6, 2.2), cyl(1.0, 1.4, [0, 2.2, 0])] }),
  S({ id: 'realm_knight_statue', label: 'Knight Statue', description: 'Stone knight with sword raised on a plinth', size: [1.6, 4.4, 1.6], scaleMode: 'uniform', tags: ['castle', 'statue', 'decor'],
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const S2 = F.m(0xc8c0ae); g.add(F.panel(1.6, 1.2, 1.6, 'stone', 0.06)); const pl = kit.box(1.0, 0.1, 0.05, F.m(C.gold)); pl.position.set(0, 0.5, 0.81); g.add(pl); const b = kit.roundedBox(0.8, 1.1, 0.5, 0.15, S2); b.position.y = 1.9; g.add(b); for (const s of [-1, 1]) { const l = kit.cyl(0.14, 0.16, 0.7, S2, 8); l.position.set(s * 0.2, 1.2, 0); g.add(l); } const cape = kit.box(0.8, 1.6, 0.08, S2); cape.position.set(0, 1.3, -0.3); g.add(cape); const h = kit.cyl(0.24, 0.26, 0.45, S2, 10); h.position.y = 3.0; g.add(h); const pl2 = kit.blob(0.14, S2, undefined, 0.6, 1.4, 1.5); pl2.position.set(0, 3.42, -0.05); g.add(pl2); const arm = kit.cyl(0.1, 0.1, 0.8, S2, 6); arm.position.set(0.5, 2.6, 0); arm.rotation.z = -0.2; g.add(arm); const sw = kit.box(0.1, 1.3, 0.04, S2); sw.position.set(0.62, 3.3, 0); g.add(sw); const gd = kit.box(0.3, 0.06, 0.08, S2); gd.position.set(0.62, 3.3, 0); g.add(gd); const sh = kit.roundedBox(0.5, 0.65, 0.08, 0.06, S2); sh.position.set(-0.45, 1.8, 0.25); g.add(sh); const moss = kit.blob(0.25, F.m(C.moss), undefined, 1.5, 0.3, 1); moss.position.set(0.4, 1.2, 0.5); g.add(moss); return g; },
    colliders: () => [box(1.6, 1.2, 1.6), cyl(0.45, 3.2, [0, 1.2, 0])] }),
  S({ id: 'realm_tavern', label: 'Ember & Tankard Tavern', description: 'Two-storey timber tavern with a hanging sign and walkable balcony', size: [6, 6, 5], scaleMode: 'none', tier: 1, tags: ['village', 'tavern', 'building'],
    buildMesh: (part, kit) => {
      const F = R(kit); const g = kit.group();
      g.add(bricks(kit, F, 6, 2.5, 5, { color: 'stone' }));
      const up = F.panel(6.4, 2.2, 5.4, 'light', 0.05); up.position.y = 2.5; g.add(up);
      for (const x of [-3.15, -1.05, 1.05, 3.15]) { const b = kit.box(0.2, 2.2, 0.2, F.m(C.woodDark)); b.position.set(x, 2.5, 2.72); g.add(b); }
      for (const y of [2.47, 4.6]) { const b = kit.box(6.5, 0.18, 0.22, F.m(C.woodDark)); b.position.set(0, y, 2.72); g.add(b); }
      for (const s of [-1, 1]) { const x = kit.box(0.14, 2.6, 0.1, F.m(C.woodDark)); x.position.set(s * 2.1, 2.6, 2.74); x.rotation.z = s * 0.75; g.add(x); }
      const roof = kit.wedge(6.8, 1.6, 3.0, F.m(0x8a3a2a)); roof.rotation.y = Math.PI; roof.position.set(0, 4.7, 1.4); g.add(roof); const roof2 = kit.wedge(6.8, 1.6, 3.0, F.m(0x8a3a2a)); roof2.position.set(0, 4.7, -1.4); g.add(roof2);
      const door = kit.roundedBox(1.3, 2.0, 0.15, 0.1, F.m(C.wood)); door.position.set(0, 0, 2.52); g.add(door);
      for (const x of [-2, 2]) { const w = kit.roundedBox(1.0, 0.9, 0.1, 0.08, glowMat(F, C.flame, 0.6)); w.position.set(x, 0.9, 2.52); g.add(w); const w2 = kit.roundedBox(0.9, 0.8, 0.1, 0.08, glowMat(F, C.flame, 0.5)); w2.position.set(x, 3.2, 2.72); g.add(w2); }
      const arm = kit.box(1.2, 0.1, 0.1, F.m(C.steelDark)); arm.position.set(3.4, 2.4, 2.6); g.add(arm);
      const sign = kit.roundedBox(0.08, 0.8, 1.0, 0.05, F.m(C.wood)); sign.position.set(3.8, 1.6, 2.6); g.add(sign);
      const mug = kit.cyl(0.18, 0.18, 0.35, F.m(C.gold), 10); mug.position.set(3.86, 1.8, 2.6); g.add(mug); const fl = kit.cone(0.15, 0.25, glowMat(F, C.ember, 1), 6); fl.position.set(3.86, 1.95, 2.35); g.add(fl);
      const bal = kit.box(6.4, 0.2, 1.2, F.m(C.wood)); bal.position.set(0, 2.48, 3.2); g.add(bal);
      for (let i = 0; i < 9; i++) { const p = kit.box(0.08, 0.6, 0.08, F.m(C.woodDark)); p.position.set(-3 + i * 0.75, 2.7, 3.75); g.add(p); }
      const rail = kit.box(6.4, 0.1, 0.12, F.m(C.woodDark)); rail.position.set(0, 3.3, 3.75); g.add(rail);
      const chim = kit.box(0.7, 2.0, 0.7, F.m(C.stoneDark)); chim.position.set(-2.2, 5, -1); g.add(chim);
      return g;
    }, colliders: () => [box(6, 2.5, 5), box(6.4, 2.2, 5.4, [0, 2.5, 0]), oneWay(6.4, 0.2, 1.2, [0, 2.5, 3.2]), surface(6.8, 1.6, 5.6, (u, v) => 1 - Math.abs(v), [0, 4.7, 0])] }),
];
