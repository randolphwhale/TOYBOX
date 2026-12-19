// fold mounts (defineMount), craft (defineCraft) and costumes (defineCostume).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { C, FK, sheet, tri, facet, pyramid, crane, frog, plane, boat, pinwheel, at, named, M } from './models.js';

const FR = 'fold';
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };
const local = (m, x, y, z) => { const s = Math.sin(m.yaw), c = Math.cos(m.yaw); return new THREE.Vector3(m.pos.x + x * c + z * s, m.pos.y + y, m.pos.z - x * s + z * c); };
const melee = (m, ctx, range, arc, dmg, kind = 'blunt', knock = 8) => { try { return ctx.combat?.meleeArc?.(local(m, 0, 0.8, 0.6), m.yaw, { range, arcDeg: arc, height: 2, hit: { kind, damage: dmg, knock }, owner: ctx.player, statics: true }) || []; } catch (e) { return []; } };
const shoot = (ctx, id, from, dir) => { try { const e = ctx.combat?.fire?.(id, { from, dir, owner: ctx.player }); const m = ctx.player?.mounted; if (e && m && !e.spawner) e.spawner = m; return e; } catch (e) { return null; } };
const fwdOf = (m) => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));

export const origamiFrog = defineMount({
  id: 'fold_origami_frog', franchise: FR, label: 'Origami Frog', gait: { walk: 4, run: 9, accel: 30, turn: 6 }, jump: { vel: 18, airJumps: 1 }, swim: 'surface', swimSpeed: 1.4, radius: 0.7, height: 1.0, tier: 1,
  tags: ['frog', 'jump', 'leap', 'origami'], ability: 'tongue', description: 'A folded green frog: HUGE springy leaps, a double hop, and a sticky tongue (attack) that snaps foes and grabs items',
  buildMesh: (kit) => { const root = kit.group(); const body = named(kit.group(), 'body'); root.add(body); const f = frog(kit, C.green, 1.3); body.add(f); for (const n of ['legFL', 'legFR', 'legBL', 'legBR']) { const l = f.getObjectByName(n); if (l) { l.name = n; } } return root; },
});
export const paperBoat = defineMount({
  id: 'fold_paper_boat', franchise: FR, label: 'Paper Boat', gait: { walk: 1.2, run: 2.5, accel: 8, turn: 2.4 }, jump: { vel: 6 }, swim: 'surface', swimSpeed: 3.2, radius: 0.9, height: 0.9, riderPose: 'sit', tier: 0,
  tags: ['boat', 'water', 'ink', 'sail'], seat: [0, 0.35, -0.1], floatDepth: 0.25, description: 'A newspaper boat big enough to sit in: sails rivers of ink and water (crawls on land). Attack = splash paddle',
  ability(m, ctx) { melee(m, ctx, 2.4, 160, 1, 'water', 9); fx(ctx, 'splash', local(m, 0, 0.4, 1.2), { count: 10 }); sfx(ctx, 'splash'); return 0.6; },
  buildMesh: (kit) => { const root = kit.group(); const body = named(kit.group(), 'body'); root.add(body); const b = boat(kit, 'ruled', 1); b.scale.set(1.1, 0.9, 1.2); body.add(b); return root; },
});
export const craneSteed = defineMount({
  id: 'fold_crane_steed', franchise: FR, label: 'Crane Steed', gait: { walk: 4, run: 10, accel: 26, turn: 5 }, jump: { vel: 12, flap: 3, glide: true }, swim: 'surface', radius: 0.8, height: 1.4, tier: 2,
  tags: ['bird', 'crane', 'fly', 'glide', 'flap'], description: 'A great red paper crane: flap three times in the air, then glide far. Attack = wing gust',
  ability(m, ctx) { const hits = melee(m, ctx, 3, 140, 1, 'blunt', 14); fx(ctx, 'ring', local(m, 0, 1, 1.2), { size: 2, color: 0xffffff }); sfx(ctx, 'whoosh', { pitch: 1.2 }); return 0.7; },
  buildMesh: (kit) => { const root = kit.group(); const body = named(kit.group(), 'body'); body.position.y = 0.4; root.add(body); const c = crane(kit, C.red, 2.0, 'dots'); body.add(c); return root; },
});
export const boxKart = defineMount({
  id: 'fold_box_kart', franchise: FR, label: 'Box Kart', gait: { walk: 6, run: 15, accel: 24, turn: 3.4 }, jump: { vel: 9 }, swim: 'none', radius: 0.8, height: 1.0, riderPose: 'sit', tier: 1,
  tags: ['kart', 'car', 'cardboard', 'race'], seat: [0, 0.55, -0.15], ability: 'charge', description: 'A cardboard box with bottle-cap wheels and a crayon steering wheel. Fast! Attack = ramming charge',
  buildMesh: (kit) => { const root = kit.group(); const body = named(kit.group(), 'body'); root.add(body); const b = sheet(kit, 1.3, 0.6, 1.8, 'card'); b.position.y = 0.25; body.add(b); const seat = kit.box(1.1, 0.06, 1.0, C.cardDark); seat.position.set(0, 0.86, -0.2); body.add(seat);
    for (const [x, z] of [[-0.7, 0.6], [0.7, 0.6], [-0.7, -0.6], [0.7, -0.6]]) { const w = kit.cyl(0.28, 0.28, 0.16, C.red, 12); w.rotation.z = Math.PI / 2; w.position.set(x, 0.28, z); w.geometry.translate(0, -0.08, 0); body.add(w); }
    const sw = kit.torus(0.18, 0.04, C.blue); sw.position.set(0, 0.95, 0.4); sw.rotation.x = -0.6; body.add(sw); const flag = tri(kit, 0.3, 0.25, C.yellow); flag.rotation.z = -Math.PI / 2; flag.position.set(-0.5, 1.5, -0.8); body.add(flag); const pole = kit.cyl(0.02, 0.02, 0.8, C.ink, 4); pole.position.set(-0.5, 0.85, -0.8); body.add(pole); return root; },
});
export const paperPlane = defineCraft({
  id: 'fold_paper_plane', franchise: FR, label: 'Paper Plane', model: 'plane', speed: { min: 6, cruise: 15, boost: 24 }, turn: { yaw: 1.9, pitch: 1.3 }, hull: 4, radius: 1.2, height: 0.8, tier: 1,
  tags: ['plane', 'fly', 'glide', 'origami'], description: 'A giant folded paper plane you ride on top of. Attack = launch paper darts',
  weapons: [{ projectile: 'fold_plane_dart', rate: 2.5, mounts: [[0, 0.5, 1.5]] }],
  buildMesh: (kit) => { const vis = named(kit.group(), 'vis'); const p = plane(kit, C.paper, 1.4, C.blue); p.position.z = 0.4; vis.add(p); return kit.group(vis); },
});
export const pinwheelCopter = defineCraft({
  id: 'fold_pinwheel_copter', franchise: FR, label: 'Pinwheel Copter', model: 'heli', speed: { min: 0, cruise: 10, boost: 16 }, turn: { yaw: 2.4, pitch: 1 }, hull: 5, radius: 1.0, height: 1.6, tier: 2,
  tags: ['helicopter', 'copter', 'pinwheel', 'hover'], description: 'A cardboard gondola under a giant spinning pinwheel: hover anywhere. Attack = shuriken volley',
  weapons: [{ projectile: 'fold_shuriken', rate: 4, mounts: [[-0.4, 0.4, 0.8], [0.4, 0.4, 0.8]] }],
  buildMesh: (kit) => { const vis = named(kit.group(), 'vis'); const pod = sheet(kit, 1.2, 0.8, 1.6, 'card'); vis.add(pod); const rim = kit.box(1.25, 0.08, 1.65, C.red); rim.position.y = 0.8; vis.add(rim); const mast = kit.cyl(0.05, 0.05, 1.2, C.wood, 6); mast.position.y = 0.8; vis.add(mast);
    const rot = named(kit.group(), 'rotor'); rot.position.y = 2.0; vis.add(rot); const pw = pinwheel(kit, 1.2); pw.rotation.x = -Math.PI / 2; rot.add(pw); return kit.group(vis); },
});
export const dragonKite = defineCraft({
  id: 'fold_dragon_kite', franchise: FR, label: 'Dragon Kite', model: 'balloon', speed: { min: 0, cruise: 7, boost: 11 }, turn: { yaw: 1.6, pitch: 0.8 }, hull: 3, radius: 1.2, height: 1.6, tier: 1,
  tags: ['kite', 'float', 'dragon', 'balloon'], description: 'Hang below a big paper dragon kite and drift on the breeze. Attack = drop paper bombs',
  weapons: [{ projectile: 'fold_paper_bomb', rate: 1, mounts: [[0, -0.2, 0]] }],
  buildMesh: (kit) => { const vis = named(kit.group(), 'vis'); const sail = sheet(kit, 2.2, 1.4, 0.08, 'scales'); sail.position.y = 1.8; sail.rotation.x = -0.5; vis.add(sail); const face = facet(kit, 0.35, C.red, 1.2, 1, 0.4); face.position.set(0, 2.3, 0.35); vis.add(face); const e = FK(kit).eyes('angry'); e.position.set(0, 2.55, 0.55); e.scale.setScalar(0.8); vis.add(e);
    for (let i = 0; i < 6; i++) { const t = tri(kit, 0.25, 0.3, i % 2 ? C.gold : C.red); t.position.set(0, 1.1 - i * 0.25, -0.5 - i * 0.2); vis.add(t); } const bar = kit.cyl(0.04, 0.04, 1.4, C.wood, 6); bar.rotation.z = Math.PI / 2; bar.position.y = 1.0; bar.geometry.translate(0, -0.7, 0); vis.add(bar); for (const sx of [-1, 1]) { const st = kit.cyl(0.01, 0.01, 1.2, C.ink, 3); st.position.set(sx * 0.6, 0.9, 0); vis.add(st); } return kit.group(vis); },
});

export const MOUNTS = [origamiFrog, paperBoat, craneSteed, boxKart, paperPlane, pinwheelCopter, dragonKite];

// ---------------------------------------------------------------- costumes
export const COSTUMES = [
  defineCostume({ id: 'fold_origami_ninja', franchise: FR, label: 'Origami Ninja', colors: { body: 0x1e1e26, accent: 0xe8443a, skin: 0xffd9b3 }, face: 'grin',
    hat: (kit) => { const g = kit.group(); const hood = pyramid(kit, 0.42, 0.5, C.ink, 4); hood.rotation.y = Math.PI / 4; hood.position.y = -0.15; g.add(hood); const band = kit.box(0.62, 0.08, 0.05, C.red); band.position.set(0, 0.0, 0.3); g.add(band); for (const sx of [-1, 1]) { const tail = tri(kit, 0.1, 0.4, C.red); tail.rotation.set(0, Math.PI / 2, -sx * 2.2); tail.position.set(sx * 0.1, 0.0, -0.32); g.add(tail); } return g; },
    back: (kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const t = tri(kit, 0.18, 0.3, i % 2 ? C.red : C.paper, 0.06); t.rotation.z = (i * Math.PI) / 2; t.position.set(0, -0.5, -0.05); g.add(t); } return g; } }),
  defineCostume({ id: 'fold_paper_samurai', franchise: FR, label: 'Paper Samurai', colors: { body: 0x2b6cff, accent: 0xffd35a, skin: 0xffd9b3 }, face: 'determined',
    hat: (kit) => { const g = kit.group(); const k = pyramid(kit, 0.5, 0.35, C.ink, 4); k.rotation.y = Math.PI / 4; k.position.y = -0.05; g.add(k); for (const sx of [-1, 1]) { const h = tri(kit, 0.16, 0.5, C.gold, sx * 0.12); h.position.set(sx * 0.14, 0.15, 0.25); h.rotation.z = -sx * 0.3; g.add(h); } return g; },
    back: (kit) => { const g = kit.group(); const flag = sheet(kit, 0.35, 0.7, 0.03, 'waves'); flag.position.set(0, -0.3, -0.1); g.add(flag); const pole = kit.cyl(0.02, 0.02, 1.0, C.ink, 4); pole.position.set(-0.2, -0.6, -0.1); g.add(pole); return g; } }),
  defineCostume({ id: 'fold_crane_princess', franchise: FR, label: 'Crane Princess', colors: { body: 0xf7f3ea, accent: 0xe8443a, skin: 0xffd9b3 }, face: 'happy',
    hat: (kit) => { const g = kit.group(); const c = crane(kit, C.red, 0.5, C.paper); c.position.y = 0.0; g.add(c); return g; },
    back: (kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const w = tri(kit, 0.35, 0.8, sx < 0 ? 'sakura' : C.paper, sx * 0.2); w.rotation.z = -sx * 1.2; w.position.set(sx * 0.1, -0.4, -0.08); g.add(w); } return g; } }),
];
