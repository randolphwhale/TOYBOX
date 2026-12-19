// gulch scenery (no create = static). Sandstone mesas, saloon fronts, water towers, boardwalks, cog walls...
import { box, cyl, ramp, oneWay, hazardVolume } from '../../collision/shapes.js';
import { rand } from '../../parts/enemies_base.js';
import { Mech } from '../../parts/mech_util.js';
import { C, G, at, cog, wagonWheel, barrel, stack, hat, badge, puff, rivetRow, plank, bulb, cylX, cylZ, ballC } from './models.js';

const def = (o) => ({ category: 'land', scaleMode: 'xyz', tier: 0, props: {}, ...o, tags: ['scenery', 'western', ...(o.tags || [])] });

export const mesaBlock = def({
  id: 'gulch_mesa_block', label: 'Mesa Block', description: 'Layered sandstone block with rusty strata and a brass cog bolt', size: [4, 2, 4], tags: ['ground', 'rock'],
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group();
    g.add(F.panel(4, 2, 4, 'sandstone', 0.15));
    for (const y of [0.55, 1.25]) g.add(at(F.panel(4.06, 0.22, 4.06, 'rust', 0.05), 0, y));
    g.add(at(F.panel(4, 0.12, 4, C.sandLight, 0.05), 0, 1.92));
    g.add(at(cog(kit, 0.35, 0.12), 1.2, 0.9, 2.02));
    return g;
  },
  colliders: () => [box(4, 2, 4)],
});

export const mesaPillar = def({
  id: 'gulch_mesa_pillar', label: 'Hoodoo Pillar', description: 'Tall wobbly rock stack with a flat top to stand on', size: [2.4, 6, 2.4], tags: ['rock', 'pillar'],
  buildMesh(part, kit) {
    const g = kit.group(); let y = 0;
    for (const [w, h, c] of [[2.4, 1.6, C.sandDark], [1.9, 1.3, C.sand], [1.6, 1.2, C.rust], [1.9, 1.1, C.sand], [2.4, 0.8, C.sandLight]]) { g.add(at(kit.roundedBox(w, h, w, 0.2, c), 0, y)); y += h; }
    return g;
  },
  colliders: () => [cyl(0.95, 5.2), box(2.4, 0.8, 2.4, [0, 5.2, 0])],
});

export const canyonRamp = def({
  id: 'gulch_canyon_ramp', label: 'Canyon Ramp', description: 'Sandstone slope rising toward +Z with rusty layers', size: [4, 2, 4], tags: ['ramp', 'slope'],
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.wedge(4, 2, 4, C.sand));
    const s = kit.wedge(4.04, 0.9, 1.86, C.rust); s.position.z = 1.1; s.scale.y = 1; g.add(at(s, 0, 0, 1.1));
    const r1 = kit.wedge(4.06, 0.5, 4.04, C.sandDark); g.add(r1);
    return g;
  },
  colliders: () => [ramp(4, 2, 4)],
});

export const saloonFront = def({
  id: 'gulch_saloon_front', label: 'Saloon Front', description: 'Tall false-front saloon with a porch roof you can stand on and a brass sign', size: [8, 7, 4], scaleMode: 'none', tags: ['building', 'town'],
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group();
    g.add(at(F.panel(8, 5, 3, 'rust', 0.08), 0, 0, -0.5));
    g.add(at(F.panel(8.2, 1.8, 0.4, C.woodLight, 0.06), 0, 5, 0.8)); // false front
    g.add(at(F.panel(8.4, 0.25, 0.5, C.woodDark, 0.05), 0, 6.8, 0.8));
    const sign = F.panel(4.2, 1.1, 0.2, C.cream, 0.08); g.add(at(sign, 0, 5.3, 1.05));
    for (let i = 0; i < 5; i++) g.add(at(kit.box(0.42, 0.5, 0.06, i % 2 ? C.rust : C.brassDark), -1.4 + i * 0.7, 5.6, 1.17));
    g.add(at(cog(kit, 0.45, 0.14), -2.6, 5.85, 1.12)); g.add(at(cog(kit, 0.45, 0.14), 2.6, 5.85, 1.12));
    g.add(at(F.panel(8.6, 0.25, 2.4, C.woodDark, 0.05), 0, 3.2, 2.2)); // porch roof
    for (const x of [-3.9, -1.3, 1.3, 3.9]) g.add(at(kit.cyl(0.12, 0.14, 3.2, C.wood, 8), x, 0, 3.2));
    g.add(at(F.panel(8.4, 0.25, 2.4, C.woodLight, 0.04), 0, 0, 2.2)); // porch deck
    for (const x of [-2.6, 2.6]) { g.add(at(F.panel(1.6, 1.8, 0.1, C.steam, 0.05), x, 2.2, 1.02)); g.add(at(kit.box(1.7, 0.12, 0.14, C.brass), x, 2.1, 1.05)); }
    for (const x of [-0.45, 0.45]) g.add(at(F.panel(0.8, 1.2, 0.08, C.woodLight, 0.03), x, 0.8, 1.04)); // batwing doors
    g.add(at(kit.box(1.9, 2.4, 0.04, C.black), 0, 0.25, 1.0));
    for (const x of [-3.5, 3.5]) g.add(at(bulb(kit, 0.12), x, 2.9, 3.1));
    return g;
  },
  colliders: () => [box(8, 5, 3, [0, 0, -0.5]), box(8.2, 1.8, 0.4, [0, 5, 0.8]), oneWay(8.6, 0.25, 2.4, [0, 3.2, 2.2]), box(8.4, 0.25, 2.4, [0, 0, 2.2])],
});

export const waterTower = def({
  id: 'gulch_water_tower', label: 'Water Tower', description: 'Stilted wooden tank with a brass spout; the lid is a lookout', size: [4, 8, 4], scaleMode: 'none', tags: ['tower'],
  buildMesh(part, kit) {
    const g = kit.group();
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) g.add(at(kit.cyl(0.14, 0.18, 5, C.woodDark, 8), x, 0, z));
    for (const y of [1.6, 3.4]) { g.add(at(kit.box(3, 0.12, 0.12, C.wood), 0, y, 1.4)); g.add(at(kit.box(3, 0.12, 0.12, C.wood), 0, y, -1.4)); g.add(at(kit.box(0.12, 0.12, 3, C.wood), 1.4, y, 0)); g.add(at(kit.box(0.12, 0.12, 3, C.wood), -1.4, y, 0)); }
    g.add(at(kit.cyl(1.9, 1.9, 0.2, C.woodDark, 20), 0, 5));
    const tank = barrel(kit, 1.8, 2.4, C.woodLight, C.rust); tank.position.y = 5.2; g.add(tank);
    g.add(at(kit.cone(2.05, 0.9, C.rust, 20), 0, 7.62));
    const sp = cylZ(kit, 0.12, 1.4, C.brass, 10); g.add(at(sp, 0, 5.6, 2.2));
    return g;
  },
  colliders: () => [cyl(0.4, 5, [-1.4, 0, -1.4]), cyl(0.4, 5, [1.4, 0, 1.4]), cyl(0.4, 5, [1.4, 0, -1.4]), cyl(0.4, 5, [-1.4, 0, 1.4]), cyl(1.9, 2.6, [0, 5, 0]), cyl(1.3, 0.9, [0, 7.6, 0])],
});

class WindmillEnt extends Mech { step(dt) { const r = this.refs.rotor; if (r) r.rotation.z += dt * (1.2 + Math.sin(this.t * 0.3) * 0.5); const v = this.refs.vane; if (v) v.rotation.y = Math.sin(this.t * 0.4) * 0.3; } }
export const windmill = def({
  id: 'gulch_windmill', label: 'Ranch Windmill', description: 'Lattice windmill with a spinning fan of rusty blades', size: [3, 9, 3], scaleMode: 'none', tags: ['tower', 'animated'],
  buildMesh(part, kit) {
    const g = kit.group();
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = kit.cyl(0.07, 0.09, 7.4, C.steel, 6); l.position.set(x, 0, z); l.rotation.set(-z * 0.11, 0, x * 0.11); g.add(l); }
    for (const y of [1.5, 3.5, 5.5]) { const w = 1 - y * 0.11; g.add(at(kit.box(w * 2, 0.08, 0.08, C.steel), 0, y, w)); g.add(at(kit.box(w * 2, 0.08, 0.08, C.steel), 0, y, -w)); g.add(at(kit.box(0.08, 0.08, w * 2, C.steel), w, y, 0)); g.add(at(kit.box(0.08, 0.08, w * 2, C.steel), -w, y, 0)); }
    const head = kit.group(); head.position.y = 7.4; g.add(head);
    head.add(at(kit.roundedBox(0.6, 0.6, 1.0, 0.12, C.rust), 0, -0.3, 0));
    const rotor = kit.group(); rotor.position.set(0, 0, 0.6); head.add(rotor);
    for (let i = 0; i < 12; i++) { const b = kit.box(0.32, 1.6, 0.04, i % 2 ? C.rust : C.cream); b.geometry.translate(0, 0.3, 0); b.rotation.z = (i / 12) * Math.PI * 2; b.rotation.y = 0.35; rotor.add(b); }
    rotor.add(at(ballC(kit, 0.22, C.brass), 0, 0, 0.05));
    const vane = kit.group(); head.add(vane); vane.add(at(kit.box(0.08, 0.08, 1.6, C.steel), 0, 0, -1.1)); vane.add(at(kit.box(0.05, 0.9, 0.9, C.rust), 0, -0.45, -1.8));
    g.userData.refs = { rotor, vane };
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: () => [box(2.4, 6.8, 2.4)],
  create: (part, ctx) => new WindmillEnt(part, ctx),
});

export const mineEntrance = def({
  id: 'gulch_mine_entrance', label: 'Mine Entrance', description: 'Timber-braced tunnel mouth in a sandstone bluff; walk (or ride rails) straight through', size: [6, 5, 4], scaleMode: 'none', tags: ['mine', 'tunnel'],
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group();
    for (const sx of [-1, 1]) g.add(at(F.panel(1.8, 5, 4, 'sandstone', 0.2), sx * 2.1, 0, 0));
    g.add(at(F.panel(6, 1.4, 4, 'sandstone', 0.2), 0, 3.6, 0));
    g.add(at(F.panel(6.1, 0.3, 4.1, 'rust', 0.05), 0, 4.2, 0));
    for (const sx of [-1, 1]) g.add(at(kit.box(0.35, 3.6, 0.35, C.woodDark), sx * 1.15, 0, 2.0));
    g.add(at(kit.box(2.8, 0.4, 0.4, C.woodDark), 0, 3.4, 2.0));
    const sign = F.panel(1.6, 0.5, 0.1, C.cream, 0.05); sign.rotation.z = 0.08; g.add(at(sign, 0, 3.95, 2.12));
    g.add(at(kit.box(2.2, 3.4, 3.6, C.black), 0, 0, -0.2));
    g.add(at(bulb(kit, 0.12), 0.9, 2.9, 2.2));
    return g;
  },
  colliders: () => [box(1.8, 5, 4, [-2.1, 0, 0]), box(1.8, 5, 4, [2.1, 0, 0]), box(6, 1.4, 4, [0, 3.6, 0])],
});

export const boardwalk = def({
  id: 'gulch_boardwalk', label: 'Boardwalk', description: 'Raised plank walkway on stilts', size: [2, 1, 6], tags: ['platform', 'walkway'],
  buildMesh(part, kit) {
    const g = kit.group();
    for (let i = 0; i < 10; i++) g.add(at(plank(kit, 2, 0.16, 0.56, i % 3 === 0 ? C.wood : C.woodLight), 0, 0.84, -2.7 + i * 0.6));
    for (const z of [-2.6, 0, 2.6]) for (const sx of [-1, 1]) g.add(at(kit.cyl(0.09, 0.1, 0.84, C.woodDark, 8), sx * 0.85, 0, z));
    for (const sx of [-1, 1]) g.add(at(kit.box(0.1, 0.12, 6, C.woodDark), sx * 0.95, 0.74, 0));
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: () => [box(2, 0.16, 6, [0, 0.84, 0])],
});

export const barrelStack = def({
  id: 'gulch_barrel_stack', label: 'Barrel Stack', description: 'Pyramid of iron-banded barrels', size: [2.4, 2, 1.2], tags: ['clutter'],
  buildMesh(part, kit) { const g = kit.group(); for (const x of [-0.6, 0.6]) g.add(at(barrel(kit, 0.5, 1), x, 0, 0)); g.add(at(barrel(kit, 0.5, 1, C.rust, C.brass), 0, 1, 0)); return g; },
  colliders: () => [box(2.2, 1, 1), box(1, 1, 1, [0, 1, 0])],
});

export const wheelFence = def({
  id: 'gulch_wheel_fence', label: 'Wagon-Wheel Fence', description: 'Split-rail fence with wagon wheels', size: [4, 1.4, 0.4], tags: ['fence'],
  buildMesh(part, kit) {
    const g = kit.group();
    for (const x of [-1.9, 0, 1.9]) g.add(at(kit.box(0.2, 1.4, 0.2, C.woodDark), x, 0, 0));
    for (const y of [0.5, 1.05]) g.add(at(kit.box(4, 0.14, 0.1, C.wood), 0, y, 0.06));
    for (const x of [-0.95, 0.95]) { const w = wagonWheel(kit, 0.5); w.rotation.y = Math.PI / 2; g.add(at(w, x, 0.6, -0.1)); w.rotation.y = Math.PI / 2; }
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: () => [box(4, 1.4, 0.3)],
});

export const cogWall = def({
  id: 'gulch_cog_wall', label: 'Cog Wall', description: 'Riveted rust wall decorated with interlocking brass cogs', size: [4, 3, 0.6], tags: ['wall', 'steampunk'],
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group(); g.add(F.panel(4, 3, 0.6, 'rust', 0.06));
    g.add(at(F.trim(4.04, 0.16, 0.66, 'brass'), 0, 2.86)); g.add(at(F.trim(4.04, 0.16, 0.66, 'brass'), 0, 0));
    g.add(at(cog(kit, 0.8, 0.14), -0.8, 1.6, 0.34)); g.add(at(cog(kit, 0.55, 0.14, C.brassDark, 8), 0.65, 1.0, 0.34)); g.add(at(cog(kit, 0.4, 0.14, C.brass, 7), 1.35, 2.1, 0.34));
    g.add(rivetRow(kit, 3.6, 2.6, 0.31, 7)); g.add(rivetRow(kit, 3.6, 0.3, 0.31, 7));
    return g;
  },
  colliders: () => [box(4, 3, 0.6)],
});

class SmokeEnt extends Mech { step(dt) { this.pt = (this.pt ?? rand()) - dt; if (this.pt <= 0) { this.pt = 0.35; this.burst('smoke', this.world(0, (this.refs.h ?? 6) + 0.4, 0), { count: 2, size: 1.2, speed: 1.2, color: 0xf5f5f0 }); } } }
export const smokestack = def({
  id: 'gulch_smokestack', label: 'Smokestack', description: 'Tall riveted chimney that puffs steam', size: [1.6, 6, 1.6], scaleMode: 'none', tags: ['tower', 'steampunk', 'animated'],
  buildMesh(part, kit) { const g = kit.group(); g.add(at(kit.roundedBox(1.6, 0.8, 1.6, 0.1, C.rustDark))); g.add(at(stack(kit, 0.55, 5.2), 0, 0.8)); g.userData.refs = { h: 6 }; return g; },
  colliders: () => [box(1.6, 0.8, 1.6), cyl(0.6, 6)],
  create: (part, ctx) => new SmokeEnt(part, ctx),
});

export const cactus = def({
  id: 'gulch_cactus', label: 'Saguaro', description: 'Prickly saguaro cactus (ouch on touch)', size: [1.6, 3.4, 1], scaleMode: 'uniform', tags: ['plant', 'hazard'],
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.capsule(0.32, 2.8, C.cactus));
    for (const sx of [-1, 1]) { const a = kit.capsule(0.2, 0.7, C.cactus); a.rotation.z = sx * Math.PI / 2; a.position.set(sx * 0.2, 1.3 + (sx > 0 ? 0.4 : 0), 0); g.add(a); const u = kit.capsule(0.2, 0.8, C.cactus); u.position.set(sx * 0.75, 1.3 + (sx > 0 ? 0.4 : 0), 0); g.add(u); }
    g.add(at(ballC(kit, 0.13, C.red), 0, 3.4, 0));
    return g;
  },
  colliders: () => [cyl(0.34, 3.2), hazardVolume(0.9, 3, 0.9, 'spike')],
});

export const wantedBoard = def({
  id: 'gulch_wanted_board', label: 'Wanted Board', description: 'Notice board plastered with WANTED posters', size: [2.4, 2.6, 0.4], tags: ['sign', 'town'],
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group();
    for (const sx of [-1, 1]) g.add(at(kit.box(0.16, 2.6, 0.16, C.woodDark), sx * 1.1, 0, 0));
    g.add(at(F.panel(2.4, 1.5, 0.12, C.wood, 0.03), 0, 0.95, 0.04));
    g.add(at(kit.box(2.6, 0.1, 0.4, C.rust), 0, 2.5, 0.06));
    for (const [x, y, r] of [[-0.6, 1.2, 0.05], [0.55, 1.15, -0.08], [0, 1.6, 0.02]]) { const p = F.panel(0.7, 0.85, 0.03, C.cream, 0.02); p.rotation.z = r; g.add(at(p, x, y, 0.12)); g.add(at(ballC(kit, 0.12, C.woodDark), x, y + 0.48, 0.15)); g.add(at(kit.box(0.4, 0.06, 0.02, C.red), x, y + 0.72, 0.15)); }
    return g;
  },
  colliders: () => [box(2.4, 2.6, 0.3)],
});

export const hitchPost = def({
  id: 'gulch_hitch_post', label: 'Lasso Hitching Rail', description: 'Post and rail; the brass ring is a lasso anchor', size: [2.2, 1.3, 0.4], tags: ['lasso', 'anchor'],
  lassoAnchor: true,
  buildMesh(part, kit) {
    const g = kit.group(); for (const sx of [-1, 1]) g.add(at(kit.box(0.18, 1.2, 0.18, C.woodDark), sx * 0.95, 0, 0));
    g.add(at(kit.box(2.2, 0.14, 0.16, C.wood), 0, 1.05));
    const ring = kit.torus(0.14, 0.035, C.brass); ring.position.set(0, 0.8, 0.1); g.add(ring);
    return g;
  },
  colliders: () => [box(2.2, 1.2, 0.3)],
});

export const trough = def({
  id: 'gulch_water_trough', label: 'Water Trough', description: 'Wooden trough full of cool water', size: [2.2, 0.8, 0.9], tags: ['ranch', 'water'],
  buildMesh(part, kit) {
    const g = kit.group(); g.add(plank(kit, 2.2, 0.7, 0.9, C.wood));
    const w = kit.box(2.0, 0.04, 0.7, 0x3fb7ff, { transparent: true, opacity: 0.8 }); w.position.y = 0.62; g.add(w);
    for (const sx of [-1, 1]) g.add(at(kit.box(0.1, 0.8, 1.0, C.iron), sx * 1.0, 0, 0));
    return g;
  },
  colliders: () => [box(2.2, 0.7, 0.9)],
});

export const oreRockPile = def({
  id: 'gulch_rock_pile', label: 'Rock Pile', description: 'Heap of sandstone boulders', size: [3, 1.6, 3], tags: ['rock', 'clutter'],
  buildMesh(part, kit) {
    const g = kit.group();
    for (const [x, z, r, c] of [[0, 0, 0.9, C.sand], [0.9, 0.5, 0.6, C.sandDark], [-0.8, 0.4, 0.55, C.rust], [0.3, -0.8, 0.5, C.sandLight], [-0.4, -0.5, 0.45, C.sandDark]]) { const b = kit.blob(r, c, undefined, 1.1, 0.75, 1); b.position.set(x, 0, z); g.add(b); }
    return g;
  },
  colliders: () => [cyl(1.2, 1.3)],
});

export const stationPlatform = def({
  id: 'gulch_station', label: 'Train Station', description: 'Station platform with a canopy, bench and a schedule board', size: [8, 4, 3], scaleMode: 'none', tags: ['town', 'rail', 'building'],
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group();
    g.add(F.panel(8, 0.8, 3, 'sandstone', 0.08)); g.add(at(F.trim(8.04, 0.12, 0.2, 'brass'), 0, 0.7, 1.45));
    for (const x of [-3.6, 0, 3.6]) g.add(at(kit.cyl(0.12, 0.14, 3, C.iron, 8), x, 0.8, -1));
    const roof = F.panel(8.6, 0.2, 3.2, 'rust', 0.05); roof.rotation.x = -0.12; g.add(at(roof, 0, 3.9, -0.3));
    const board = F.panel(2.2, 0.9, 0.12, C.black, 0.04); g.add(at(board, 0, 2.6, -0.95));
    for (let i = 0; i < 3; i++) g.add(at(F.glowStrip(1.6, 'glow', 0.06), 0, 2.75 + i * 0.22, -0.88));
    const clock = kit.cyl(0.32, 0.32, 0.1, C.cream, 18); clock.rotation.x = Math.PI / 2; g.add(at(clock, 0, 3.4, -0.85));
    g.add(at(plank(kit, 1.8, 0.12, 0.5, C.woodLight), -2.2, 1.25, -0.9)); for (const sx of [-1, 1]) g.add(at(kit.box(0.1, 0.45, 0.45, C.iron), -2.2 + sx * 0.8, 0.8, -0.9));
    return g;
  },
  colliders: () => [box(8, 0.8, 3), cyl(0.2, 3, [-3.6, 0.8, -1]), cyl(0.2, 3, [0, 0.8, -1]), cyl(0.2, 3, [3.6, 0.8, -1]), oneWay(8.6, 0.25, 3.2, [0, 3.8, -0.3])],
});

export const crateStack = def({
  id: 'gulch_freight_crate', label: 'Freight Crate', description: 'Big slatted freight crate stencilled BWG', size: [1.6, 1.6, 1.6], scaleMode: 'uniform', tags: ['clutter', 'block'],
  buildMesh(part, kit) {
    const F = G(kit); const g = kit.group(); g.add(F.panel(1.6, 1.6, 1.6, C.woodLight, 0.05));
    for (const sz of [-1, 1]) { g.add(at(kit.box(1.62, 0.14, 0.04, C.woodDark), 0, 0.2, sz * 0.8)); g.add(at(kit.box(1.62, 0.14, 0.04, C.woodDark), 0, 1.3, sz * 0.8)); const d = kit.box(1.9, 0.14, 0.04, C.woodDark); d.rotation.z = 0.78; g.add(at(d, 0, 0.73, sz * 0.8)); }
    g.add(at(kit.box(0.6, 0.25, 0.02, C.rust), 0.35, 1.0, 0.82));
    return g;
  },
  colliders: () => [box(1.6, 1.6, 1.6)],
});

export const signpost = def({
  id: 'gulch_signpost', label: 'Gulch Signpost', description: 'Crooked arrow signs pointing every which way', size: [1.4, 2.6, 0.4], tags: ['sign'],
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.box(0.16, 2.6, 0.16, C.woodDark));
    for (const [y, r, c] of [[2.2, 0.3, C.cream], [1.8, -0.5, C.woodLight], [1.4, 2.6, C.sandLight]]) { const s = kit.box(1.2, 0.28, 0.06, c); s.geometry.translate(0.45, 0, 0); s.rotation.y = r; g.add(at(s, 0, y, 0)); s.rotation.y = r; }
    g.add(at(hat(kit, 0.7), 0, 2.6, 0));
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: () => [cyl(0.15, 2.6)],
});

export const bonesDecor = def({
  id: 'gulch_cow_skull', label: 'Cow Skull Rock', description: 'Bleached horned skull on a rock', size: [1.6, 1.2, 1], tags: ['decor'],
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.blob(0.7, C.sandDark, undefined, 1.2, 0.6, 1));
    const sk = kit.roundedBox(0.6, 0.5, 0.7, 0.18, C.cream); g.add(at(sk, 0, 0.45, 0.1));
    for (const sx of [-1, 1]) { const h = kit.cone(0.08, 0.6, C.cream, 8); h.rotation.z = -sx * 1.2; g.add(at(h, sx * 0.3, 0.8, 0.1)); }
    for (const sx of [-1, 1]) g.add(at(ballC(kit, 0.08, C.black), sx * 0.13, 0.75, 0.45));
    return g;
  },
  colliders: () => [cyl(0.6, 0.9)],
});


// big sandstone desert floor (8x1x8, scale freely) - quick ground for gulch levels
export const desertFloor = def({
  id: 'gulch_desert_floor', label: 'Desert Floor', description: 'Large 8x8 sandstone slab with layered strata sides (quick ground)', size: [8, 1, 8], tags: ['ground', 'floor', 'desert', 'sand'],
  buildMesh: (part, kit) => kit.group(kit.landBlock(8, 1, 8, 'sandstone', { scale: part.scale || [1, 1, 1] })),
  colliders: () => [box(8, 1, 8)],
});

export const landDefs = [desertFloor, mesaBlock, mesaPillar, canyonRamp, saloonFront, waterTower, windmill, mineEntrance, boardwalk, barrelStack, wheelFence, cogWall, smokestack, cactus, wantedBoard, hitchPost, trough, oreRockPile, stationPlatform, crateStack, signpost, bonesDecor];
