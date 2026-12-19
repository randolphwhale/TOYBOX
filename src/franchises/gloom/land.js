// gloom scenery (no create): crooked house, iron fence, gravestones, crypt, dead tree, pumpkin patch, cobweb arch, candelabra,
// bookshelf wall, grandfather clock, fog marsh slab, lantern post, stained window, organ, ground blocks and dressing.
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { box, cyl, ellipsoid, ramp, surface, waterVolume } from '../../collision/shapes.js';
import { GL, gk, emis, pumpkin, candle, fenceBar, wisp, cobweb, moon } from './models.js';

const VEIL_PROP = { veil: { type: 'select', label: 'Veil world', default: 'both', options: ['both', 'waking', 'veil'] } };
const scen = (o) => ({ category: 'land', scaleMode: 'xyz', tier: 0, props: { ...VEIL_PROP }, ...o, tags: ['scenery', 'spooky', 'gloom', ...(o.tags || [])] });

// ---------------------------------------------------------------- ground
export const graveGround = scen({
  id: 'gloom_grave_ground', label: 'Graveyard Ground', description: 'Mossy violet earth block with tufts and pebbles', size: [4, 1, 4], tags: ['ground', 'block'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(4, 0.8, 4, GL.woodDark, 0.12));
    const top = F.panel(4.04, 0.24, 4.04, GL.moss, 0.1); top.position.y = 0.78; g.add(top);
    for (const [x, z, s] of [[-1.4, -1.2, 1], [1.2, 1.3, 0.8], [0.3, -1.6, 0.6], [-1.6, 1.5, 0.7]]) { const t = kit.blob(0.18 * s, F.m(0x4f7a3c), undefined, 1.4, 0.6, 1.2); t.position.set(x, 1.0, z); g.add(t); }
    for (const [x, z] of [[1.6, -1.4], [-0.6, 0.9]]) { const p = kit.blob(0.12, F.m(GL.stone), undefined, 1.3, 0.6, 1); p.position.set(x, 1.0, z); g.add(p); }
    return g;
  },
  colliders: () => [box(4, 1, 4)],
});
export const cobblePath = scen({
  id: 'gloom_cobble_path', label: 'Crooked Cobble Path', description: 'Wobbly violet cobbles, walkable slab', size: [2, 0.3, 4], tags: ['ground', 'path', 'road'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group(); g.add(F.panel(2, 0.2, 4, GL.deep, 0.05));
    let i = 0;
    for (let z = -1.7; z <= 1.71; z += 0.55) for (let x = -0.7; x <= 0.71; x += 0.47) { i++; const c = F.panel(0.4, 0.12, 0.45, i % 3 ? GL.stone : 0x8f86a3, 0.05); c.position.set(x + ((i * 37) % 7) * 0.012, 0.18, z); c.rotation.y = ((i * 13) % 5 - 2) * 0.06; g.add(c); }
    return g;
  },
  colliders: () => [box(2, 0.3, 4)],
});
export const fogMarsh = scen({
  id: 'gloom_fog_marsh', label: 'Fog Marsh Slab', description: 'Soggy green-glow marsh you can wade through (slows nothing, looks eerie)', size: [4, 0.6, 4], tags: ['ground', 'swamp', 'bog'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(4, 0.4, 4, 0x2c3a2c, 0.1));
    const water = kit.box(3.6, 0.06, 3.6, F.m(0x3e6b4a, { transparent: true, opacity: 0.85, emissive: 0x1a4a2a, emissiveIntensity: 0.5 })); water.position.y = 0.4; g.add(water);
    for (const [x, z, s] of [[-1, 1, 1], [1.1, -0.8, 1.3], [0.2, 0.2, 0.8], [-1.3, -1.2, 1], [1.4, 1.3, 0.9]]) { const f = kit.blob(0.45 * s, kit.glow(0xcfe8d8, { opacity: 0.22 }), undefined, 1.6, 0.35, 1.3); f.position.set(x, 0.42, z); f.castShadow = false; g.add(f); }
    for (const [x, z] of [[-1.6, 0.2], [1.5, 0.4], [0.4, -1.6]]) { for (let k = 0; k < 3; k++) { const r = kit.cyl(0.025, 0.03, 0.6 + k * 0.15, F.m(GL.moss), 5); r.position.set(x + k * 0.08, 0.4, z + (k % 2) * 0.06); r.rotation.z = (k - 1) * 0.15; g.add(r); } const cat = kit.capsule(0.04, 0.12, F.m(GL.wood)); cat.position.set(x + 0.08, 1.0, z); g.add(cat); }
    const lily = kit.cyl(0.25, 0.25, 0.03, F.m(GL.moss), 10); lily.position.set(0.9, 0.45, 0.9); g.add(lily);
    const w = wisp(kit, F, 0.08); w.position.set(-0.4, 0.9, -0.5); g.add(w);
    return g;
  },
  colliders: () => [box(4, 0.4, 4)],
});
export const hillMound = scen({
  id: 'gloom_grave_mound', label: 'Grave Hill', description: 'Rounded mossy hill, walkable', size: [5, 1.6, 5], tags: ['hill', 'ground'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    const h = kit.blob(2.5, F.m(GL.moss), undefined, 1, 0.64, 1); h.position.y = -1.6; g.add(h);
    const base = F.panel(5, 0.2, 5, GL.woodDark, 0.08); g.add(base);
    const st = F.panel(0.5, 0.6, 0.16, GL.stone, 0.12); st.position.set(0, 1.45, 0); st.rotation.z = 0.1; g.add(st);
    return g;
  },
  colliders: () => [surface(5, 1.6, 5, (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return Math.sqrt(Math.max(0, 1 - r * r)); })],
});
export const boneRamp = scen({
  id: 'gloom_crypt_ramp', label: 'Crypt Stair Ramp', description: 'Stone ramp with bone-white step edges', size: [2, 1, 3], tags: ['ramp', 'stairs'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(kit.wedge(2, 1, 3, F.m(GL.stone)));
    for (let i = 0; i < 5; i++) { const t = F.trim(1.9, 0.05, 0.08, GL.bone); t.position.set(0, (i + 0.5) / 5 - 0.02, -1.5 + ((i + 0.5) / 5) * 3); g.add(t); }
    return g;
  },
  colliders: () => [ramp(2, 1, 3)],
});

// ---------------------------------------------------------------- buildings
export const crookedHouse = scen({
  id: 'gloom_crooked_house', label: 'Crooked House', description: 'Leaning cottage with a glowing window and a witchy roof (roof is walkable)', size: [4, 6, 4], tags: ['house', 'building', 'haunted'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    const body = kit.group(); body.rotation.z = 0.05; g.add(body);
    body.add(F.panel(3.6, 3.2, 3.4, GL.plum, 0.1));
    for (let y = 0.4; y < 3.1; y += 0.5) { const b = F.trim(3.64, 0.06, 3.44, GL.violet); b.position.y = y; body.add(b); }
    const door = F.panel(0.9, 1.6, 0.12, GL.wood, 0.1); door.position.set(-0.7, 0, 1.72); body.add(door);
    const knob = kit.sphere(0.06, F.m(GL.gold)); knob.position.set(-0.4, 0.75, 1.8); body.add(knob);
    for (const [x, y] of [[0.9, 1.8], [-0.7, 2.4]]) {
      const fr = F.panel(0.8, 0.8, 0.1, GL.woodDark, 0.04); fr.position.set(x, y - 0.4, 1.72); body.add(fr);
      const gl = kit.box(0.6, 0.6, 0.06, emis(F, GL.flame, 0.9)); gl.position.set(x, y - 0.3, 1.76); body.add(gl);
      const cx = F.trim(0.6, 0.05, 0.05, GL.woodDark); cx.position.set(x, y - 0.03, 1.8); body.add(cx);
    }
    const roof = kit.cone(2.9, 2.6, F.m(GL.deep), 4); roof.rotation.y = Math.PI / 4; roof.position.y = 3.1; roof.rotation.z = -0.08; body.add(roof);
    const tip = kit.cone(0.3, 0.8, F.m(GL.deep), 6); tip.position.set(0.25, 5.55, 0); tip.rotation.z = -0.6; body.add(tip);
    const chim = F.panel(0.5, 1.4, 0.5, GL.stone, 0.06); chim.position.set(1.0, 3.4, -0.6); chim.rotation.z = 0.12; body.add(chim);
    const pmp = pumpkin(kit, F, 0.3); pmp.position.set(0.6, 0, 2.0); g.add(pmp);
    const step = F.panel(1.2, 0.2, 0.5, GL.stone, 0.05); step.position.set(-0.7, 0, 1.95); g.add(step);
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: () => [box(3.6, 3.2, 3.4), box(2.6, 1.0, 2.6, [0, 3.2, 0]), box(1.4, 0.8, 1.4, [0, 4.2, 0])],
});
export const crypt = scen({
  id: 'gloom_crypt', label: 'Crypt', description: 'Little stone mausoleum with pillars, a moon emblem and a flat roof', size: [4, 3.6, 4], tags: ['tomb', 'mausoleum', 'building'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(4, 0.3, 4, GL.stone, 0.05));
    const core = F.panel(3.2, 2.6, 3.0, 0x6d6580, 0.08); core.position.set(0, 0.3, -0.3); g.add(core);
    for (const sx of [-1.5, 1.5]) { const p = kit.cyl(0.22, 0.26, 2.6, F.m(GL.bone), 12); p.position.set(sx, 0.3, 1.4); g.add(p); }
    const roof = F.panel(4, 0.4, 4, GL.stone, 0.08); roof.position.y = 2.9; g.add(roof);
    const ped = kit.wedge(4, 0.5, 0.01, F.m(GL.stone)); ped.position.set(0, 3.3, 1.8); g.add(ped);
    const tri = kit.cone(1.2, 0.6, F.m(GL.stone), 3); tri.rotation.set(0, 0, 0); tri.scale.set(1.4, 1, 0.25); tri.position.set(0, 3.3, 1.7); g.add(tri);
    const door = F.panel(1.2, 1.9, 0.1, GL.iron, 0.08); door.position.set(0, 0.3, 1.22); g.add(door);
    const m = moon(kit, F, 0.3); m.position.set(0, 3.42, 1.87); g.add(m);
    const ivy = kit.blob(0.4, F.m(GL.moss), undefined, 1, 1.6, 0.4); ivy.position.set(1.4, 1.2, 1.6); g.add(ivy);
    return g;
  },
  colliders: () => [box(4, 0.3, 4), box(3.2, 2.6, 3.0, [0, 0.3, -0.3]), box(4, 0.4, 4, [0, 2.9, 0]), cyl(0.26, 2.6, [-1.5, 0.3, 1.4]), cyl(0.26, 2.6, [1.5, 0.3, 1.4])],
});
export const witchHut = scen({
  id: 'gloom_witch_hut', label: 'Witch Hut on Legs', description: 'Tiny hut perched on spindly chicken-ish stilts; the porch is walkable', size: [3, 5, 3], tags: ['house', 'stilts'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { const l = kit.cyl(0.1, 0.14, 2.2, F.m(GL.wood), 6); l.position.set(x, 0, z); l.rotation.z = x * 0.06; g.add(l); }
    const deck = F.panel(3, 0.2, 3, GL.wood, 0.05); deck.position.y = 2.2; g.add(deck);
    const hut = F.panel(2, 1.6, 2, GL.violet, 0.1); hut.position.set(0, 2.4, -0.3); g.add(hut);
    const roof = kit.cone(1.7, 1.6, F.m(GL.moss), 6); roof.position.set(0, 4.0, -0.3); g.add(roof);
    const win = kit.box(0.5, 0.5, 0.05, emis(F, GL.slime, 0.9)); win.position.set(0, 3.0, 0.72); g.add(win);
    const pot = kit.cyl(0.3, 0.22, 0.35, F.m(GL.iron), 10); pot.position.set(1.0, 2.4, 1.0); g.add(pot);
    const brew = kit.cyl(0.26, 0.26, 0.04, emis(F, GL.slime, 1)); brew.position.set(1.0, 2.73, 1.0); g.add(brew);
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: () => [box(3, 0.2, 3, [0, 2.2, 0]), box(2, 1.6, 2, [0, 2.4, -0.3]), cyl(0.15, 2.2, [-0.8, 0, -0.8]), cyl(0.15, 2.2, [0.8, 0, 0.8])],
});

// ---------------------------------------------------------------- yard dressing
export const ironFence = scen({
  id: 'gloom_iron_fence', label: 'Iron Fence', description: 'Spiky wrought-iron fence section with curly finials', size: [3, 1.4, 0.3], tags: ['fence', 'wall'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    for (let i = 0; i < 9; i++) { const b = fenceBar(kit, F, 1.15 + (i % 2) * 0.1); b.position.x = -1.4 + i * 0.35; g.add(b); }
    for (const y of [0.25, 0.95]) { const r = F.trim(2.95, 0.06, 0.06, GL.iron); r.position.y = y; g.add(r); }
    for (const x of [-1.5, 1.5]) { const p = F.panel(0.22, 1.4, 0.22, GL.stone, 0.04); p.position.x = x; g.add(p); const cap = kit.sphere(0.12, F.m(GL.bone)); cap.position.set(x, 1.4, 0); g.add(cap); }
    return g;
  },
  colliders: () => [box(3, 1.4, 0.3)],
});
export const gravestoneCross = scen({
  id: 'gloom_grave_cross', label: 'Celtic Grave Cross', description: 'Tall bone-white cross with a ring and a sleepy moss cap', size: [0.9, 1.9, 0.4], tags: ['grave', 'tomb'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(0.7, 0.25, 0.4, GL.stone, 0.05));
    const v = F.panel(0.22, 1.6, 0.2, GL.bone, 0.05); v.position.y = 0.25; g.add(v);
    const h = F.panel(0.8, 0.2, 0.2, GL.bone, 0.05); h.position.y = 1.25; g.add(h);
    const ring = kit.torus(0.26, 0.04, F.m(GL.bone)); ring.position.set(0, 1.05, 0); g.add(ring);
    const moss = kit.blob(0.12, F.m(GL.moss), undefined, 1.4, 0.5, 1.3); moss.position.set(0, 1.83, 0); g.add(moss);
    return g;
  },
  colliders: () => [box(0.7, 1.85, 0.4)],
});
export const tombSlab = scen({
  id: 'gloom_tomb_slab', label: 'Tomb Slab', description: 'Low stone sarcophagus lid you can stand on', size: [1.4, 0.7, 2.4], tags: ['grave', 'platform'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(1.4, 0.55, 2.4, GL.stone, 0.06));
    const lid = F.panel(1.5, 0.16, 2.5, 0x8f86a3, 0.06); lid.position.y = 0.55; g.add(lid);
    const cross = F.trim(0.12, 0.04, 1.2, GL.bone); cross.position.set(0, 0.71, 0); g.add(cross);
    const cross2 = F.trim(0.6, 0.04, 0.12, GL.bone); cross2.position.set(0, 0.71, -0.25); g.add(cross2);
    return g;
  },
  colliders: () => [box(1.5, 0.71, 2.5)],
});
export const deadTree = scen({
  id: 'gloom_dead_tree', label: 'Twisty Dead Tree', description: 'Curly leafless tree with a hanging lantern and a sleepy owl-knot', size: [3, 5, 3], scaleMode: 'uniform', tags: ['tree', 'plant'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group(); const wm = F.m(GL.woodDark);
    const trunk = kit.cyl(0.28, 0.45, 2.6, wm, 8); trunk.rotation.z = 0.08; g.add(trunk);
    for (const [ang, h, len, tilt] of [[0.3, 2.2, 1.6, 0.9], [2.4, 2.5, 1.4, 1.0], [4.3, 1.9, 1.2, 0.8], [1.2, 2.7, 1.1, 0.4]]) {
      const b = kit.cyl(0.07, 0.15, len, wm, 6); b.position.set(Math.sin(ang) * 0.1, h, Math.cos(ang) * 0.1);
      b.rotation.order = 'YXZ'; b.rotation.y = ang; b.rotation.x = tilt; g.add(b);
      const tw = kit.cyl(0.03, 0.06, len * 0.5, wm, 5); tw.position.set(Math.sin(ang) * (0.1 + Math.sin(tilt) * len), h + Math.cos(tilt) * len, Math.cos(ang) * (0.1 + Math.sin(tilt) * len)); tw.rotation.order = 'YXZ'; tw.rotation.y = ang + 0.6; tw.rotation.x = 0.3; g.add(tw);
    }
    const knot = kit.blob(0.16, F.m(GL.deep), undefined, 1, 1.3, 0.5); knot.position.set(0, 1.4, 0.36); g.add(knot);
    const ey = F.eyes('glow'); ey.scale.setScalar(0.5); ey.position.set(0, 1.6, 0.42); g.add(ey);
    const roots = [0, 2.1, 4.2].map((a) => { const r = kit.blob(0.3, wm, undefined, 1.8, 0.5, 0.8); r.position.set(Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4); r.rotation.y = a; return r; }); roots.forEach((r) => g.add(r));
    const lanternG = kit.group(); lanternG.position.set(Math.sin(0.3) * 1.3, 2.9, Math.cos(0.3) * 1.3);
    const str = kit.cyl(0.01, 0.01, 0.4, F.m(GL.iron), 4); str.position.y = -0.4; lanternG.add(str);
    const lb = kit.box(0.2, 0.26, 0.2, emis(F, GL.flame, 0.9)); lb.position.y = -0.66; lanternG.add(lb);
    g.add(lanternG);
    return g;
  },
  colliders: () => [cyl(0.4, 2.6)],
});
const patchSpots = [[-0.8, -0.6, 0.35, 1], [0.7, -0.4, 0.42, 1], [0.0, 0.6, 0.3, 0], [-0.9, 0.8, 0.22, 0], [1.0, 0.8, 0.26, 1], [0.2, -1.1, 0.2, 0]];
export const pumpkinPatch = scen({
  id: 'gloom_pumpkin_patch', label: 'Pumpkin Patch', description: 'Cluster of grinning jack-o-lanterns on curly vines', size: [3, 0.9, 3], tags: ['pumpkin', 'garden', 'plant', 'halloween'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    const soil = kit.blob(1.5, F.m(GL.woodDark), undefined, 1, 0.12, 1); g.add(soil);
    for (const [x, z, r, face] of patchSpots) { const p = pumpkin(kit, F, r, { face: !!face,patch:true }); p.position.set(x, 0.1, z); p.rotation.y = x * 0.8; g.add(p); }
    for (let i = 0; i < 6; i++) { const a = i * 1.1; const v = kit.torus(0.3, 0.025, F.m(GL.moss)); v.geometry.translate(0, -(0.3 + 0.025), 0); v.rotation.x = Math.PI / 2; v.position.set(Math.sin(a) * 0.9, 0.12, Math.cos(a) * 0.9); g.add(v); }
    return g;
  },
  colliders: () => [ellipsoid(1.5, 0.18, 1.5),
    ...patchSpots.map(([x, z, r]) => ellipsoid(r * 1.15, r * 0.82, r * 1.15, [x, 0.1, z]))],
});
export const bonePile = scen({
  id: 'gloom_bone_pile', label: 'Bone Pile', description: 'Silly heap of bones with a grinning skull', size: [1.4, 0.8, 1.4], tags: ['bones', 'skull'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group(); const bm = F.m(GL.bone);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; const b = kit.group(); const s = kit.cyl(0.04, 0.04, 0.6, bm, 6); s.position.y = -0.3; b.add(s); for (const y of [-0.3, 0.3]) for (const k of [-1, 1]) { const n = kit.sphere(0.06, bm); n.position.set(k * 0.04, y - 0.06, 0); b.add(n); } b.rotation.set(Math.PI / 2, a, (i % 3) * 0.3); b.position.set(Math.sin(a) * 0.35, 0.1 + (i % 3) * 0.08, Math.cos(a) * 0.35); g.add(b); }
    const skull = kit.blob(0.24, bm, undefined, 1, 0.95, 1); skull.position.set(0, 0.28, 0.1); g.add(skull);
    for (const sx of [-1, 1]) { const e = kit.sphere(0.06, F.m(GL.deep)); e.position.set(sx * 0.09, 0.47, 0.3); g.add(e); }
    return g;
  },
  colliders: () => [cyl(0.6, 0.6)],
});
export const cobwebArch = scen({
  id: 'gloom_cobweb_arch', label: 'Cobweb Arch', description: 'Spooky stone arch draped with cobwebs and a dangling plush spider', size: [4, 4, 1], tags: ['arch', 'gate', 'web'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    for (const sx of [-1, 1]) { const p = F.panel(0.7, 3.3, 1, GL.stone, 0.06); p.position.x = sx * 1.65; g.add(p); const cap = F.panel(0.86, 0.2, 1.1, 0x5f5872, 0.04); cap.position.set(sx * 1.65, 0, 0); g.add(cap); }
    const lintel = F.panel(4.1, 0.7, 1.04, GL.stone, 0.08); lintel.position.y = 3.3; g.add(lintel);
    const w1 = cobweb(kit, F, 0.9); w1.position.set(-1.25, 2.6, 0.52); w1.rotation.z = Math.PI / 2; w1.rotation.y = 0; g.add(w1);
    const w2 = cobweb(kit, F, 0.9); w2.position.set(1.25, 2.6, 0.52); g.add(w2);
    const thread = kit.cyl(0.01, 0.01, 1.0, kit.glow(0xe8e0f8), 4); thread.position.set(0.3, 2.3, 0.2); g.add(thread);
    const sp = kit.blob(0.16, F.m(GL.deep)); sp.position.set(0.3, 2.1, 0.2); g.add(sp);
    const se = F.eyes('glow'); se.scale.setScalar(0.4); se.position.set(0.3, 2.3, 0.35); g.add(se);
    return g;
  },
  colliders: () => [box(0.7, 4, 1, [-1.65, 0, 0]), box(0.7, 4, 1, [1.65, 0, 0]), box(4, 0.7, 1, [0, 3.3, 0])],
});
export const candelabra = scen({
  id: 'gloom_candelabra', label: 'Candelabra', description: 'Tall five-candle brass candelabra with drippy wax', size: [1, 2.2, 1], scaleMode: 'uniform', tags: ['candle', 'light', 'decor'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group(); const br = F.m(GL.gold);
    g.add(kit.cyl(0.3, 0.38, 0.12, br, 12));
    const pole = kit.cyl(0.05, 0.06, 1.5, br, 8); pole.position.y = 0.1; g.add(pole);
    const arm = kit.torus(0.38, 0.035, br); arm.rotation.x = 0; arm.position.y = 1.2; arm.scale.y = 0.6; g.add(arm);
    for (const x of [-0.76, -0.38, 0, 0.38, 0.76]) { const c = candle(kit, F, 0.3 + (x === 0 ? 0.15 : 0), 0.06); c.position.set(x, x === 0 ? 1.6 : 1.55 - Math.abs(x) * 0.1, 0); g.add(c); const cup = kit.cyl(0.09, 0.05, 0.06, br, 8); cup.position.set(x, c.position.y - 0.05, 0); g.add(cup); }
    return g;
  },
  colliders: () => [cyl(0.3, 2)],
});
export const bookshelf = scen({
  id: 'gloom_bookshelf_wall', label: 'Bookshelf Wall', description: 'Towering shelf of spellbooks, potions and a skull bookend', size: [3, 3.6, 0.8], tags: ['library', 'books', 'wall'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(3, 3.6, 0.8, GL.wood, 0.05));
    const cols = [GL.red, GL.violet, GL.moss, GL.pumpkin, GL.plum, 0x3f6fb5, GL.bone];
    for (let s = 0; s < 4; s++) {
      const y = 0.15 + s * 0.85;
      const back = kit.box(2.7, 0.7, 0.05, F.m(GL.woodDark)); back.position.set(0, y, 0.12); g.add(back);
      let x = -1.3, i = s * 3;
      while (x < 1.25) { const w = 0.1 + ((i * 7) % 4) * 0.03, h = 0.45 + ((i * 5) % 3) * 0.08; const b = kit.box(w, h, 0.4, F.m(cols[i % cols.length])); b.position.set(x + w / 2, y, 0.3); b.rotation.z = i % 9 === 4 ? 0.25 : 0; g.add(b); x += w + 0.02; i++; if (i % 6 === 5) x += 0.25; }
    }
    const sk = kit.blob(0.16, F.m(GL.bone)); sk.position.set(1.1, 0.15 + 2 * 0.85, 0.4); g.add(sk);
    const pot = kit.sphere(0.12, emis(F, GL.slime, 0.8)); pot.position.set(-1.1, 0.15 + 3 * 0.85, 0.4); g.add(pot);
    return g;
  },
  colliders: () => [box(3, 3.6, 0.8)],
});
export const grandClock = scen({
  id: 'gloom_grandfather_clock', label: 'Grandfather Clock', description: 'Tall clock with a swaying pendulum glow and a moon dial (decorative)', size: [1, 3, 0.7], tags: ['clock', 'furniture'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(1, 0.4, 0.7, GL.woodDark, 0.05));
    const body = F.panel(0.8, 1.7, 0.55, GL.wood, 0.05); body.position.y = 0.4; g.add(body);
    const glass = kit.box(0.5, 1.2, 0.04, F.m(GL.glass, { transparent: true, opacity: 0.35 })); glass.position.set(0, 0.6, 0.29); g.add(glass);
    const pend = kit.group(); pend.position.set(0, 1.75, 0.2); const rod = kit.cyl(0.015, 0.015, 0.9, F.m(GL.gold), 4); rod.position.y = -0.9; pend.add(rod); const bob = kit.cyl(0.12, 0.12, 0.04, F.m(GL.gold), 14); bob.rotation.x = Math.PI / 2; bob.position.y = -1.0; pend.add(bob); pend.rotation.z = 0.2; g.add(pend);
    const head = F.panel(1.0, 0.9, 0.7, GL.woodDark, 0.08); head.position.y = 2.1; g.add(head);
    const face = kit.cyl(0.34, 0.34, 0.04, F.m(GL.bone), 20); face.rotation.x = Math.PI / 2; face.position.set(0, 2.55, 0.36); g.add(face);
    for (const [a, l] of [[0.4, 0.22], [2.1, 0.15]]) { const hnd = kit.box(0.03, l, 0.02, F.m(GL.deep)); hnd.geometry.translate(0, 0, 0); hnd.position.set(0, 2.55, 0.39); hnd.rotation.z = a; g.add(hnd); }
    const cap = kit.cone(0.55, 0.4, F.m(GL.woodDark), 4); cap.rotation.y = Math.PI / 4; cap.scale.z = 0.6; cap.position.y = 3.0; g.add(cap);
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: () => [box(1, 3, 0.7)],
});
export const lanternPost = scen({
  id: 'gloom_lantern_post', label: 'Lantern Post', description: 'Crooked iron lamp post with a green-flame lantern', size: [0.8, 3, 0.8], scaleMode: 'uniform', tags: ['lamp', 'light', 'street'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(kit.cyl(0.22, 0.3, 0.25, F.m(GL.stone), 8));
    const pole = kit.cyl(0.06, 0.08, 2.5, F.m(GL.iron), 8); pole.position.y = 0.2; pole.rotation.z = 0.05; g.add(pole);
    const hook = kit.torus(0.22, 0.04, F.m(GL.iron)); hook.position.set(0.18, 2.45, 0); hook.rotation.y = 0; g.add(hook);
    const lan = kit.group(); lan.position.set(0.4, 2.1, 0); g.add(lan);
    lan.add(kit.cyl(0.14, 0.18, 0.05, F.m(GL.iron), 6));
    const glass = kit.cyl(0.13, 0.13, 0.32, emis(F, GL.slime, 1.1), 6); glass.position.y = 0.05; glass.castShadow = false; lan.add(glass);
    const top = kit.cone(0.2, 0.2, F.m(GL.iron), 6); top.position.y = 0.37; lan.add(top);
    return g;
  },
  colliders: () => [cyl(0.25, 2.7)],
});
export const stainedWindow = scen({
  id: 'gloom_stained_window', label: 'Stained Window', description: 'Pointed glowing church window with a moon & pumpkin mosaic', size: [1.6, 2.8, 0.4], tags: ['window', 'church', 'glass', 'light'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(1.6, 2.2, 0.4, GL.stone, 0.05));
    const point = kit.cone(0.8, 0.8, F.m(GL.stone), 4); point.rotation.y = Math.PI / 4; point.scale.z = 0.35; point.position.y = 2.2; g.add(point);
    const cols = [GL.violet, GL.pumpkin, GL.slime, 0x3f6fb5, GL.lilac, GL.red];
    let i = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) { const p = kit.box(0.36, 0.42, 0.06, emis(F, cols[(i++ * 5) % cols.length], 0.7)); p.position.set(-0.4 + x * 0.4, 0.25 + y * 0.46, 0.2); p.castShadow = false; g.add(p); }
    const m = kit.sphere(0.16, emis(F, 0xfff4c2, 1)); m.scale.z = 0.3; m.position.set(0, 2.05, 0.2); g.add(m);
    for (let k = 0; k < 3; k++) { const l = F.trim(1.2, 0.04, 0.08, GL.iron); l.position.set(0, 0.7 + k * 0.46, 0.22); g.add(l); }
    return g;
  },
  colliders: () => [box(1.6, 2.6, 0.4)],
});
export const organ = scen({
  id: 'gloom_pipe_organ', label: 'Pipe Organ', description: 'Grand haunted organ with tall pipes; the keyboard ledge is a platform', size: [4, 5, 1.6], tags: ['music', 'church', 'organ'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(4, 1.2, 1.6, GL.woodDark, 0.06));
    const keys = kit.box(3.2, 0.1, 0.5, F.m(GL.bone)); keys.position.set(0, 1.2, 0.5); g.add(keys);
    for (let i = 0; i < 12; i++) { const k = kit.box(0.12, 0.06, 0.3, F.m(GL.deep)); k.position.set(-1.5 + i * 0.27, 1.27, 0.45); g.add(k); }
    const back = F.panel(4, 2.2, 0.6, GL.wood, 0.06); back.position.set(0, 1.2, -0.5); g.add(back);
    for (let i = 0; i < 11; i++) { const h = 2.2 + Math.sin((i / 10) * Math.PI) * 1.6; const p = kit.cyl(0.14, 0.14, h, F.m(GL.gold), 10); p.position.set(-1.7 + i * 0.34, 2.2, -0.3); g.add(p); const mouth = kit.box(0.14, 0.1, 0.04, F.m(GL.deep)); mouth.position.set(-1.7 + i * 0.34, 2.5, -0.15); g.add(mouth); }
    const c1 = candle(kit, F, 0.3); c1.position.set(-1.8, 1.25, 0.6); g.add(c1); const c2 = candle(kit, F, 0.3); c2.position.set(1.8, 1.25, 0.6); g.add(c2);
    return g;
  },
  // console + back panel, then one cylinder per pipe so the top follows the pipes' arch (was one flat box at 4.6 m)
  colliders: () => [box(4, 1.3, 1.6), box(4, 2.2, 0.8, [0, 1.2, -0.5]), ...Array.from({ length: 11 }, (_, i) => cyl(0.14, 1 + Math.sin((i / 10) * Math.PI) * 1.6, [-1.7 + i * 0.34, 3.4, -0.3]))],
});
export const coffinStand = scen({
  id: 'gloom_coffin_stand', label: 'Standing Coffin', description: 'Upright coffin with a lid left ajar (just decoration... probably)', size: [1, 2.2, 0.6], tags: ['coffin', 'decor'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    const shape = new THREE.Shape(); shape.moveTo(-0.3, 0); shape.lineTo(0.3, 0); shape.lineTo(0.45, 1.5); shape.lineTo(0.25, 2.1); shape.lineTo(-0.25, 2.1); shape.lineTo(-0.45, 1.5); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }); geo.translate(0, 0, -0.25);
    g.add(kit.mesh(geo, F.m(GL.wood)));
    const lid = kit.mesh(geo.clone().scale(0.92, 0.96, 0.15), F.m(GL.woodDark)); lid.position.set(0.1, 0.03, 0.3); lid.rotation.y = -0.25; g.add(lid);
    const cr = F.trim(0.06, 0.6, 0.04, GL.bone); cr.position.set(0.12, 1.1, 0.42); cr.rotation.y = -0.25; g.add(cr);
    const cr2 = F.trim(0.34, 0.06, 0.04, GL.bone); cr2.position.set(0.12, 1.5, 0.42); cr2.rotation.y = -0.25; g.add(cr2);
    const eyes = F.eyes('glow'); eyes.scale.setScalar(0.45); eyes.position.set(-0.15, 1.75, 0.28); g.add(eyes);
    return g;
  },
  colliders: () => [box(0.9, 2.1, 0.6)],
});
export const mushrooms = scen({
  id: 'gloom_glow_shrooms', label: 'Glow Shrooms', description: 'Cluster of bioluminescent toadstools', size: [1.2, 0.8, 1.2], tags: ['mushroom', 'plant', 'light'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    for (const [x, z, s, c] of [[0, 0, 1, GL.slime], [0.35, 0.2, 0.7, GL.lilac], [-0.3, 0.25, 0.6, GL.slime], [0.1, -0.35, 0.5, 0x6ad8ff]]) {
      const st = kit.cyl(0.05 * s, 0.07 * s, 0.4 * s, F.m(GL.bone), 8); st.position.set(x, 0, z); g.add(st);
      const cap = kit.blob(0.2 * s, emis(F, c, 0.8), undefined, 1.2, 0.6, 1.2); cap.position.set(x, 0.36 * s, z); g.add(cap);
    }
    return g;
  },
  colliders: () => [],
});
export const witchCauldron = scen({
  id: 'gloom_cauldron', label: 'Bubbling Cauldron', description: 'Big iron cauldron of green brew on little legs', size: [1.4, 1.2, 1.4], tags: ['cauldron', 'potion', 'witch'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const l = kit.cyl(0.05, 0.05, 0.3, F.m(GL.iron), 5); l.position.set(Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4); g.add(l); }
    const pot = kit.blob(0.62, F.m(GL.iron), undefined, 1, 0.75, 1); pot.position.y = 0.15; g.add(pot);
    const rim = kit.torus(0.5, 0.07, F.m(GL.iron)); rim.geometry.translate(0, -(0.5 + 0.07), 0); rim.rotation.x = Math.PI / 2; rim.position.y = 0.95; g.add(rim);
    const brew = kit.cyl(0.5, 0.5, 0.05, emis(F, GL.slime, 1)); brew.position.y = 0.93; g.add(brew);
    for (const [x, z, r] of [[0.15, 0.1, 0.1], [-0.2, -0.1, 0.07], [0.05, -0.25, 0.06]]) { const b = kit.sphere(r, emis(F, 0xc8ff9a, 1)); b.position.set(x, 0.95, z); b.castShadow = false; g.add(b); }
    return g;
  },
  colliders: () => [cyl(0.62, 1.05)],
});
export const signpost = scen({
  id: 'gloom_signpost', label: 'Spooky Signpost', description: 'Crooked arrows pointing to "Hollow", "Crypt" and "Snacks"', size: [1.2, 2.2, 0.4], tags: ['sign', 'decor'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    const pole = kit.cyl(0.07, 0.09, 2.1, F.m(GL.wood), 6); g.add(pole);
    for (const [y, r, c] of [[1.8, 0.2, GL.bone], [1.45, -0.3, GL.pumpkin], [1.1, 0.15, GL.lilac]]) {
      const b = F.panel(0.9, 0.22, 0.06, c, 0.04); b.position.set(0.3 * Math.sign(r), y, 0.06); b.rotation.y = r; g.add(b);
      const tip = kit.cone(0.13, 0.2, F.m(c), 3); tip.rotation.z = -Math.PI / 2 * Math.sign(r); tip.position.set(0.3 * Math.sign(r) + 0.5 * Math.sign(r), y + 0.11, 0.06); g.add(tip);
    }
    const crow = kit.blob(0.13, F.m(GL.deep), undefined, 1, 1, 1.4); crow.position.set(0, 2.1, 0); g.add(crow);
    const beak = kit.cone(0.04, 0.12, F.m(GL.pumpkin), 4); beak.rotation.x = Math.PI / 2; beak.position.set(0, 2.25, 0.18); g.add(beak);
    return g;
  },
  colliders: () => [cyl(0.12, 2.1)],
});
export const moonProp = scen({
  id: 'gloom_big_moon', label: 'Big Moon Backdrop', description: 'Huge glowing crescent moon billboard for skylines', size: [6, 6, 0.4], scaleMode: 'uniform', tags: ['moon', 'sky', 'backdrop'],
  buildMesh(part, kit) { const F = gk(kit); const g = kit.group(); const m = moon(kit, F, 3); m.userData.passable = 'projected moonlight'; m.position.y = 3; g.add(m); const halo = kit.mesh(new THREE.CircleGeometry(3.6, 32), kit.glow(0xb79cff, { opacity: 0.18 })); halo.position.set(0, 3, -0.05); g.add(halo); return kit.shadowless(g); },
  colliders: () => [],
  // W7: the moon lights the night. A night level was too dark to read the ground and enemies, so while playing, a Big Moon adds
  // a cool moonlight fill (hemisphere, sky lilac / ground plum) to the scene; one per level, removed on dispose.
  create: (part, ctx) => new MoonEnt(part, ctx),
});
class MoonEnt extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this._static = true;
    const root = ctx.root || ctx.scene;
    if (root && !(ctx._gloomMoonLit > 0)) {
      ctx._gloomMoonLit = 1;
      this.light = new THREE.HemisphereLight(0xb8c4ff, 0x5a4a86, 1.05); this.light.name = 'gloom_moonlight'; root.add(this.light);
      this.key = new THREE.DirectionalLight(0xd8dcff, 0.55); this.key.position.set(-0.4, 0.8, 0.45).multiplyScalar(50); root.add(this.key);
    }
  }
  dispose() {
    for (const l of [this.light, this.key]) { if (l) { l.parent?.remove(l); l.dispose?.(); } }
    if (this.light) this.ctx._gloomMoonLit = 0; this.light = this.key = null;
  }
}
export const gravestone2 = scen({
  id: 'gloom_gravestone_round', label: 'Round Gravestone', description: 'Chunky rounded headstone with "BOO" carved on it and a candle', size: [1.0, 1.2, 0.5], tags: ['grave', 'tomb'],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(1.0, 0.8, 0.35, 0x8f86a3, 0.1));
    const top = kit.cyl(0.5, 0.5, 0.35, F.m(0x8f86a3), 18); top.rotation.x = Math.PI / 2; top.position.set(0, 0.8, -0.175); g.add(top);
    for (const [x, w] of [[-0.25, 0.14], [0, 0.16], [0.25, 0.16]]) { const l = kit.torus(0.07, 0.025, F.m(GL.deep)); l.position.set(x, 0.62, 0.18); l.scale.z = 0.4; g.add(l); }
    const c = candle(kit, F, 0.22, 0.05); c.position.set(0.38, 0, 0.32); g.add(c);
    return g;
  },
  colliders: () => [box(1.0, 1.2, 0.4)],
});

export const LAND = [graveGround, cobblePath, fogMarsh, hillMound, boneRamp, crookedHouse, crypt, witchHut, ironFence, gravestoneCross, gravestone2, tombSlab,
  deadTree, pumpkinPatch, bonePile, cobwebArch, candelabra, bookshelf, grandClock, lanternPost, stainedWindow, organ, coffinStand, mushrooms, witchCauldron, signpost, moonProp];
