// gulch mounts (defineMount), craft (defineCraft) and costumes (defineCostume).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { buildQuadruped } from '../../systems/mounts.js';
import { C, G, at, cog, wagonWheel, barrel, stack, gauge, hat, topHat, badge, bandana, stache, cylX, cylZ, bulb } from './models.js';

const FR = 'gulch';
const fwdOf = (m) => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
const local = (m, x, y, z) => { const s = Math.sin(m.yaw), c = Math.cos(m.yaw); return new THREE.Vector3(m.pos.x + x * c + z * s, m.pos.y + y, m.pos.z - x * s + z * c); };
// shots from a ridden mount: friendly (owner = player) and never hit the mount itself (spawner is skipped by projectileKit)
const fire = (ctx, id, from, dir, owner) => { try { const e = ctx.combat?.fire?.(id, { from, dir, owner }); const m = ctx.player?.mounted; if (e && m && !e.spawner) e.spawner = m; return e; } catch (e) { console.error(e); return null; } };
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };
const melee = (m, ctx, range, arc, dmg, kind = 'blunt', knock = 8) => { try { return ctx.combat?.meleeArc?.(local(m, 0, 0.8, 0.6), m.yaw, { range, arcDeg: arc, height: 2, hit: { kind, damage: dmg, knock }, owner: ctx.player }) || []; } catch (e) { return []; } };

// brass clockwork key on the back of automatons
function windKey(kit, s = 1) { const g = kit.group(); const shaft = cylZ(kit, 0.05 * s, 0.3 * s, C.brassDark, 8); shaft.position.z = -0.15 * s; g.add(shaft); for (const sx of [-1, 1]) { const lobe = kit.torus(0.12 * s, 0.04 * s, C.brass); lobe.geometry.translate(0, -0.16 * s, 0); lobe.position.set(sx * 0.14 * s, 0, -0.32 * s); lobe.rotation.y = Math.PI / 2; g.add(lobe); } g.name = 'key'; return g; }

// ---------------------------------------------------------------- 1. Clockwork Mustang
export const clockworkMustang = defineMount({
  id: 'gulch_clockwork_mustang', franchise: FR, label: 'Clockwork Mustang', gait: { walk: 5, run: 14, accel: 32, turn: 6 }, jump: { vel: 14, airJumps: 1 }, swim: 'none', radius: 0.7, height: 1.6, tier: 1,
  tags: ['horse', 'clockwork', 'brass', 'gallop', 'steam'], description: 'Brass wind-up horse with a steam-puff mane: gallops (hold crouch to sprint), double jumps on a steam burst. Attack = hoof stomp',
  ability: 'stomp',
  buildMesh: (kit) => {
    const F = G(kit);
    const root = buildQuadruped(kit, { len: 1.6, wid: 0.6, hgt: 0.6, legH: 0.85, legR: 0.09, color: C.brass, dark: C.brassDark, belly: 0xe8c070, head: { r: 0.3, ears: true, snout: true, mane: C.steam }, saddle: C.rust, tail: { color: C.steam, len: 0.7, r: 0.13 } });
    const body = root.getObjectByName('body');
    if (body) {
      const c1 = cog(kit, 0.28, 0.06, C.brassDark, 9); c1.position.set(0.32, 0.35, 0.1); c1.rotation.y = Math.PI / 2; body.add(c1);
      const c2 = cog(kit, 0.18, 0.06, C.rust, 7); c2.position.set(-0.32, 0.3, -0.25); c2.rotation.y = Math.PI / 2; body.add(c2);
      for (let i = 0; i < 4; i++) { const r = kit.sphere(0.04, C.iron); r.position.set(0.31, 0.6, -0.5 + i * 0.3); body.add(r); }
      const k = windKey(kit, 1.2); k.position.set(0, 0.7, -0.6); body.add(k);
      const st = stack(kit, 0.07, 0.25, C.iron, C.brass); st.position.set(0, 0.6, 0.55); body.add(st);
    }
    const head = root.getObjectByName('head'); if (head) { const gg = kit.box(0.5, 0.08, 0.05, C.black); gg.position.set(0, 0.0, 0.22); head.add(gg); for (const sx of [-1, 1]) { const ey = bulb(kit, 0.06, C.glow); ey.position.set(sx * 0.14, -0.05, 0.25); head.add(ey); } }
    return root;
  },
});

// ---------------------------------------------------------------- 2. Mechanical Bison (charge breaks walls)
export const mechBison = defineMount({
  id: 'gulch_mech_bison', franchise: FR, label: 'Mechanical Bison', gait: { walk: 4, run: 10, accel: 22, turn: 4 }, jump: { vel: 11 }, swim: 'none', radius: 1.0, height: 1.9, tier: 2,
  tags: ['bison', 'buffalo', 'charge', 'ram', 'steam'], description: 'Riveted iron bison: slow to turn, unstoppable once rolling. Attack = steam CHARGE that bowls over outlaws and smashes crates & crumbly rock',
  ability: 'charge', abilityCd: 1.4,
  buildMesh: (kit) => {
    const F = G(kit);
    const root = buildQuadruped(kit, { len: 1.9, wid: 0.95, hgt: 0.95, legH: 0.75, legR: 0.14, color: C.iron, dark: 0x2e3238, belly: C.steel, head: { r: 0.42, ears: false, snout: true }, saddle: C.leather, tail: { color: C.rustDark, len: 0.5, r: 0.08 }, neck: false });
    const body = root.getObjectByName('body');
    if (body) {
      const hump = kit.blob(0.62, C.rustDark, undefined, 1.05, 0.8, 1.1); hump.position.set(0, 0.55, 0.45); body.add(hump);
      for (let i = 0; i < 5; i++) { const r = kit.sphere(0.05, C.brass); r.position.set(0.48, 0.5, -0.8 + i * 0.4); body.add(r); const r2 = r.clone(); r2.position.x = -0.48; body.add(r2); }
      const st = stack(kit, 0.12, 0.45, C.black, C.brass); st.position.set(0, 0.95, -0.3); body.add(st);
      const g = gauge(kit, 0.14); g.g.position.set(0.5, 0.6, 0.1); g.g.rotation.y = Math.PI / 2; body.add(g.g);
    }
    const head = root.getObjectByName('head');
    if (head) {
      for (const sx of [-1, 1]) { const horn = kit.cone(0.09, 0.5, C.cream, 8); horn.position.set(sx * 0.38, 0.05, 0); horn.rotation.z = -sx * 1.1; head.add(horn); }
      const plate = kit.box(0.6, 0.35, 0.1, C.brass); plate.position.set(0, -0.15, 0.36); head.add(plate);
      for (const sx of [-1, 1]) { const ey = bulb(kit, 0.07, 0xff5a1f); ey.position.set(sx * 0.2, 0.02, 0.38); head.add(ey); }
    }
    return root;
  },
});

// ---------------------------------------------------------------- 3. Steam Wagon (protective ride, steam blast)
export const steamWagon = defineMount({
  id: 'gulch_steam_wagon', franchise: FR, label: 'Steam Wagon', gait: { walk: 4, run: 11, accel: 16, turn: 2.8 }, jump: { vel: 9 }, swim: 'none', radius: 1.1, height: 2.0, riderPose: 'sit', protectsPlayer: true, tier: 2,
  tags: ['wagon', 'car', 'steam', 'vehicle', 'truck'], seat: [0, 1.05, -0.4], abilityCd: 1.2,
  description: 'Chuffing horseless wagon: you ride safely in the driver seat. Attack = steam blast from the front grille (pushes foes back)',
  ability(m, ctx) { const f = fwdOf(m); for (const a of [-0.3, 0, 0.3]) fire(ctx, 'gulch_steam_bolt', local(m, 0, 0.8, 1.4), new THREE.Vector3(f.x * Math.cos(a) + f.z * Math.sin(a), 0.05, f.z * Math.cos(a) - f.x * Math.sin(a)), ctx.player); sfx(ctx, 'whistle', { pitch: 1.2 }); fx(ctx, 'smoke', local(m, 0, 2.2, -0.9), { count: 8, color: 0xffffff }); return 1.2; },
  buildMesh: (kit) => {
    const F = G(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    const bed = F.panel(1.6, 0.5, 2.6, C.rust, 0.08); bed.position.y = 0.5; body.add(bed);
    const boiler = cylZ(kit, 0.42, 1.1, C.black, 14); boiler.position.set(0, 1.35, 0.6); body.add(boiler);
    for (const z of [0.25, 0.95]) { const b = cylZ(kit, 0.44, 0.08, C.brass, 14); b.position.set(0, 1.35, z); body.add(b); }
    const grille = F.panel(0.9, 0.6, 0.08, C.brass, 0.03); grille.position.set(0, 0.6, 1.32); body.add(grille);
    const st = stack(kit, 0.13, 0.9, C.black, C.brass); st.position.set(0, 1.7, 0.95); body.add(st);
    const seat = kit.roundedBox(1.1, 0.3, 0.6, 0.08, C.leather); seat.position.set(0, 1.0, -0.4); body.add(seat);
    const back = kit.roundedBox(1.1, 0.6, 0.12, 0.05, C.leather); back.position.set(0, 1.25, -0.72); body.add(back);
    const g = gauge(kit, 0.16); g.g.position.set(0, 1.4, 0.05); body.add(g.g);
    const lamp = bulb(kit, 0.12, C.glow); lamp.position.set(0.6, 0.95, 1.3); body.add(lamp); const l2 = lamp.clone(); l2.position.x = -0.6; body.add(l2);
    const wheels = []; for (const [x, z, r] of [[-0.85, 0.85, 0.45], [0.85, 0.85, 0.45], [-0.85, -0.8, 0.55], [0.85, -0.8, 0.55]]) { const w = wagonWheel(kit, r, 0.1, C.woodDark, C.brass); w.position.set(x, r, z); body.add(w); wheels.push(w); }
    const crate = F.panel(0.9, 0.5, 0.6, C.wood, 0.05); crate.position.set(0, 1.0, -1.05); body.add(crate);
    return root;
  },
});

// ---------------------------------------------------------------- 4. Jackalope Hopper (springy)
export const jackalope = defineMount({
  id: 'gulch_jackalope', franchise: FR, label: 'Spring-Leg Jackalope', gait: { walk: 4, run: 10, accel: 30, turn: 7 }, jump: { vel: 18, airJumps: 0 }, swim: 'none', radius: 0.6, height: 1.2, tier: 1,
  tags: ['rabbit', 'hop', 'spring', 'antlers', 'jump'], description: 'Desert hare with brass antlers and coil-spring legs: towering leaps. Attack = antler butt',
  ability(m, ctx) { melee(m, ctx, 2.2, 120, 1, 'blunt', 12); sfx(ctx, 'bounce'); return 0.5; },
  buildMesh: (kit) => {
    const F = G(kit);
    const root = buildQuadruped(kit, { len: 1.1, wid: 0.55, hgt: 0.6, legH: 0.55, legR: 0.07, color: C.sandDark, dark: C.leather, belly: C.cream, head: { r: 0.3, ears: true, snout: true }, saddle: C.teal, tail: { color: C.cream, len: 0.2, r: 0.14 } });
    const head = root.getObjectByName('head');
    if (head) for (const sx of [-1, 1]) { const a = kit.cyl(0.03, 0.04, 0.45, C.brass, 6); a.position.set(sx * 0.12, 0.2, -0.05); a.rotation.z = -sx * 0.5; head.add(a); const t = kit.cyl(0.025, 0.03, 0.22, C.brass, 6); t.position.set(sx * 0.28, 0.45, -0.05); t.rotation.z = sx * 0.4; head.add(t); }
    for (const n of ['legFL', 'legFR', 'legBL', 'legBR']) { const l = root.getObjectByName(n); if (!l) continue; for (let i = 0; i < 3; i++) { const coil = kit.torus(0.09, 0.025, C.steel); coil.geometry.translate(0, -0.115, 0); coil.rotation.x = Math.PI / 2; coil.position.y = -0.15 - i * 0.12; l.add(coil); } }
    return root;
  },
});

// ---------------------------------------------------------------- craft: Gyro-copter + Ornithopter
export const gyroCopter = defineCraft({
  id: 'gulch_gyro_copter', franchise: FR, label: 'Gyro-copter', model: 'heli', speed: { min: 0, cruise: 13, boost: 21 }, turn: { yaw: 2.0, pitch: 1.2 }, hull: 6, radius: 1.2, height: 1.8, tier: 2, vtol: true,
  tags: ['helicopter', 'gyro', 'copter', 'brass', 'fly', 'steam'], description: 'Brass-and-canvas gyro-copter: jump = climb, crouch = descend. Attack = crank gatling',
  weapons: [{ projectile: 'gulch_bullet', rate: 7, spread: 0.05, mounts: [[-0.35, 0.7, 1.2], [0.35, 0.7, 1.2]] }],
  buildMesh: (kit) => {
    const F = G(kit); const vis = kit.group(); vis.name = 'vis';
    const cab = kit.blob(0.62, C.brass, undefined, 1, 0.85, 1.25); cab.position.y = 0.35; vis.add(cab);
    const seat = kit.roundedBox(0.6, 0.15, 0.5, 0.05, C.leather); seat.position.set(0, 0.95, -0.15); vis.add(seat);
    const nose = bulb(kit, 0.12, C.glow); nose.position.set(0, 0.7, 0.95); vis.add(nose);
    for (const sx of [-1, 1]) { const gun = cylZ(kit, 0.06, 0.6, C.iron, 8); gun.position.set(sx * 0.35, 0.7, 1.0); vis.add(gun); }
    const boom = cylZ(kit, 0.08, 1.8, C.rust, 8); boom.position.set(0, 0.75, -1.3); vis.add(boom);
    const tailRot = kit.group(); tailRot.name = 'prop'; tailRot.position.set(0.12, 0.85, -2.1); vis.add(tailRot); for (let i = 0; i < 2; i++) { const b = kit.box(0.04, 0.7, 0.08, C.wood); b.rotation.z = i * Math.PI / 2; b.rotation.y = Math.PI / 2; tailRot.add(b); }
    const mast = kit.cyl(0.06, 0.06, 0.8, C.iron, 8); mast.position.set(0, 1.0, 0.05); vis.add(mast);
    const rotor = kit.group(); rotor.name = 'rotor'; rotor.position.set(0, 1.8, 0.05); vis.add(rotor);
    for (const a of [0, Math.PI / 2]) { const bl = kit.box(3.4, 0.05, 0.22, C.cream); bl.rotation.y = a; rotor.add(bl); }
    const hub = cog(kit, 0.2, 0.08, C.brassDark, 8); hub.rotation.x = Math.PI / 2; rotor.add(hub);
    const st = stack(kit, 0.08, 0.4, C.black, C.brass); st.position.set(0.35, 0.9, -0.55); vis.add(st);
    for (const sx of [-1, 1]) { const skid = cylZ(kit, 0.04, 1.6, C.iron, 6); skid.position.set(sx * 0.45, 0.02, 0); vis.add(skid); }
    return kit.group(vis);
  },
});
export const ornithopter = defineCraft({
  id: 'gulch_ornithopter', franchise: FR, label: 'Ornithopter', model: 'plane', speed: { min: 5, cruise: 15, boost: 24 }, turn: { yaw: 1.7, pitch: 1.3 }, hull: 5, radius: 1.3, height: 1.2, tier: 3,
  tags: ['plane', 'wings', 'flapping', 'brass', 'fly'], description: 'Flapping-wing flying machine: soar over mesas, rivet foes from above',
  weapons: [{ projectile: 'gulch_rivet', rate: 5, mounts: [[0, 0.5, 1.4]] }],
  buildMesh: (kit) => {
    const F = G(kit); const vis = kit.group(); vis.name = 'vis';
    const fus = kit.blob(0.35, C.wood, undefined, 1, 0.9, 3); fus.position.y = 0.2; vis.add(fus);
    const ring = cylZ(kit, 0.37, 0.1, C.brass, 12); ring.position.set(0, 0.52, 0.4); vis.add(ring);
    for (const sx of [-1, 1]) {
      const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(sx * 0.35, 0.7, 0.2); vis.add(w);
      for (let i = 0; i < 4; i++) { const rib = kit.cyl(0.025, 0.025, 2.2 - i * 0.3, C.woodDark, 5); rib.rotation.z = -sx * (Math.PI / 2 - 0.1); rib.rotation.y = sx * (i * 0.2 - 0.1); w.add(rib); }
      const canvas = kit.box(2.1, 0.03, 0.9, C.cream); canvas.position.set(sx * 1.05, 0.05, -0.1); w.add(canvas);
    }
    const tail = kit.box(1.0, 0.04, 0.5, C.cream); tail.position.set(0, 0.5, -1.4); vis.add(tail);
    const fin = kit.wedge(0.05, 0.5, 0.5, C.rust); fin.position.set(0, 0.5, -1.4); vis.add(fin);
    const prop = kit.group(); prop.name = 'prop'; prop.position.set(0, 0.5, 1.55); vis.add(prop); for (let i = 0; i < 2; i++) { const b = kit.box(1.0, 0.12, 0.03, C.wood); b.rotation.z = i * Math.PI / 2; prop.add(b); }
    const hubC = cog(kit, 0.12, 0.05, C.brass, 7); hubC.position.set(0, 0.5, 1.58); vis.add(hubC);
    const g = gauge(kit, 0.1); g.g.position.set(0, 0.75, 0.6); vis.add(g.g);
    return kit.group(vis);
  },
});

// ---------------------------------------------------------------- costumes
export const sheriffCostume = defineCostume({
  id: 'gulch_sheriff', franchise: FR, label: 'Sheriff', colors: { body: C.leather, accent: C.sandDark, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const g = kit.group(); const h = hat(kit, 1.1, C.sandDark, C.rust); h.position.y = -0.02; g.add(h); return g; },
  back: (kit) => { const g = kit.group(); const b = badge(kit, 0.12); b.position.set(0.12, -0.35, 0.55); g.add(b); const vest = kit.box(0.6, 0.5, 0.04, C.rustDark); vest.position.y = -0.7; g.add(vest); return g; },
});
export const engineerCostume = defineCostume({
  id: 'gulch_steam_engineer', franchise: FR, label: 'Steam Engineer', colors: { body: C.iron, accent: C.brass, skin: 0xffd6a8 }, face: 'grin',
  hat: (kit) => { const g = kit.group(); const h = topHat(kit, 0.9, C.leather, C.brass); h.position.y = -0.02; g.add(h); const gg = kit.group(); gg.position.set(0, 0.12, 0.28); g.add(gg); for (const sx of [-1, 1]) { const lens = cylZ(kit, 0.08, 0.08, C.brass, 12); lens.position.x = sx * 0.11; gg.add(lens); const glass = cylZ(kit, 0.06, 0.09, 0x7fe0ff, 12); glass.position.set(sx * 0.11, 0, 0.01); gg.add(glass); } return g; },
  back: (kit) => { const g = kit.group(); const b = barrel(kit, 0.18, 0.5, C.brass, C.rust); b.position.set(0, -0.75, -0.08); g.add(b); const st = stack(kit, 0.05, 0.3, C.black, C.brass); st.position.set(0.1, -0.25, -0.08); g.add(st); return g; },
});
export const outlawCostume = defineCostume({
  id: 'gulch_outlaw', franchise: FR, label: 'Masked Outlaw', colors: { body: C.black, accent: C.red, skin: 0xffd6a8 }, face: 'grin',
  hat: (kit) => { const g = kit.group(); const h = hat(kit, 1.05, C.black, C.red); h.position.y = -0.02; g.add(h); const b = bandana(kit, 0.5, C.red); b.position.set(0, -0.3, 0.3); g.add(b); return g; },
  back: (kit) => { const g = kit.group(); const poncho = kit.box(0.65, 0.7, 0.04, C.rust); poncho.position.y = -0.75; g.add(poncho); for (let i = 0; i < 3; i++) { const s = kit.box(0.66, 0.05, 0.05, C.gold); s.position.y = -0.55 - i * 0.2; g.add(s); } return g; },
});
export const prospectorCostume = defineCostume({
  id: 'gulch_prospector', franchise: FR, label: 'Prospector', colors: { body: 0x3a6a8a, accent: C.leather, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const g = kit.group(); const h = hat(kit, 0.95, C.leather, C.woodDark); h.position.y = -0.02; g.add(h); const s = stache(kit, 0.4, 0xd8d0c0); s.position.set(0, -0.32, 0.36); g.add(s); return g; },
  back: (kit) => { const g = kit.group(); const pan = kit.cyl(0.25, 0.2, 0.06, C.steel, 14); pan.rotation.x = Math.PI / 2; pan.position.set(0, -0.6, -0.1); g.add(pan); return g; },
});

export const vehicleDefs = [clockworkMustang, mechBison, steamWagon, jackalope, gyroCopter, ornithopter];
export const COSTUMES = [sheriffCostume, engineerCostume, outlawCostume, prospectorCostume];
