// realm "Emberhold" mounts (defineMount), flying craft (defineCraft) and costumes (defineCostume).
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { buildQuadruped, buildBiped, buildWings } from '../../systems/mounts.js';
import { C, R, glowMat } from './common.js';

const FR = 'realm';
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };

// shared barding (cloth caparison) on a quadruped body
function caparison(kit, F, body, len, wid, th, color, trim = C.gold) {
  for (const sx of [-1, 1]) {
    const c = kit.box(0.04, th * 0.9, len * 0.7, F.m(color)); c.position.set(sx * (wid * 0.52), -th * 0.25, -0.05); body.add(c);
    const t = kit.box(0.05, 0.06, len * 0.7, F.m(trim)); t.position.set(sx * (wid * 0.53), -th * 0.7, -0.05); body.add(t);
    const crest = kit.sphere(0.1, F.m(trim)); crest.scale.x = 0.3; crest.position.set(sx * wid * 0.55, -th * 0.2, 0); body.add(crest);
  }
}

export const destrier = defineMount({
  id: 'realm_destrier', franchise: FR, label: 'Destrier', gait: { walk: 5, run: 14, accel: 30, turn: 6 }, jump: { vel: 14, airJumps: 0 }, swim: 'surface', radius: 0.7, height: 1.7, tier: 0, tags: ['horse', 'knight'],
  description: 'Brave royal warhorse in purple barding. Attack = galloping charge that bowls enemies over.',
  ability: 'charge',
  buildMesh: (kit) => {
    const F = R(kit);
    const root = buildQuadruped(kit, { len: 1.7, wid: 0.6, hgt: 0.62, legH: 0.9, legR: 0.09, color: 0xf2ede4, dark: 0x6b5a48, belly: 0xe2dccf, head: { r: 0.3, ears: true, snout: true, mane: 0x6b5a48 }, saddle: C.red, tail: { color: 0x6b5a48, len: 0.75, r: 0.13 } });
    const body = root.getObjectByName('body'); if (body) caparison(kit, F, body, 1.7, 0.6, 0.62, C.purple);
    const head = root.getObjectByName('head'); if (head) { const plume = kit.cone(0.07, 0.35, F.m(C.ember), 6); plume.position.set(0, 0.28, 0); head.add(plume); const chan = kit.box(0.3, 0.08, 0.5, F.m(C.steel)); chan.position.set(0, -0.0, 0.25); head.add(chan); }
    return root;
  },
});
export const ponyPip = defineMount({
  id: 'realm_pony', franchise: FR, label: 'Tourney Pony', gait: { walk: 4, run: 11, accel: 34, turn: 8 }, jump: { vel: 15, airJumps: 1 }, swim: 'none', radius: 0.55, height: 1.3, tier: 0, tags: ['horse', 'pony'],
  description: 'Chubby spotted pony: nimble, double jump, attack = buck kick',
  ability: 'stomp',
  buildMesh: (kit) => {
    const F = R(kit);
    const root = buildQuadruped(kit, { len: 1.2, wid: 0.55, hgt: 0.55, legH: 0.6, legR: 0.09, color: 0xc98a4a, dark: 0xf2e6c8, belly: 0xf2e6c8, head: { r: 0.3, ears: true, snout: true, mane: 0xf2e6c8 }, saddle: C.green, tail: { color: 0xf2e6c8, len: 0.5, r: 0.12 } });
    const body = root.getObjectByName('body'); if (body) for (const [x, z] of [[0.26, 0.3], [-0.26, -0.2], [0.26, -0.35]]) { const s = kit.sphere(0.12, F.m(0xf2e6c8)); s.scale.x = 0.3; s.position.set(x * 1.05, 0.05, z); body.add(s); }
    return root;
  },
});
export const warBoar = defineMount({
  id: 'realm_war_boar', franchise: FR, label: 'War Boar', gait: { walk: 4.5, run: 13, accel: 38, turn: 6.5 }, jump: { vel: 11, airJumps: 0 }, swim: 'none', radius: 0.75, height: 1.3, tier: 1, tags: ['boar', 'charge', 'breaks'],
  description: 'Tusked armoured boar: attack = head-down charge that smashes crates and enemies',
  ability: 'charge', abilityCd: 1.6,
  buildMesh: (kit) => {
    const F = R(kit);
    const root = buildQuadruped(kit, { len: 1.5, wid: 0.85, hgt: 0.75, legH: 0.5, legR: 0.11, color: 0x7a5038, dark: 0x3a2618, head: { r: 0.36, y: 0.75, z: 0.05, ears: true, snout: true, snoutColor: 0xd49a8a }, neck: false, saddle: C.purple, tail: { color: 0x3a2618, len: 0.3, r: 0.05 } });
    const body = root.getObjectByName('body');
    if (body) {
      for (let i = 0; i < 5; i++) { const sp = kit.cone(0.07, 0.3, F.m(0x3a2618), 5); sp.position.set(0, 0.42, 0.55 - i * 0.22); sp.rotation.x = -0.4; body.add(sp); }
      const plate = F.panel(0.9, 0.12, 0.6, C.steelDark, 0.05); plate.position.set(0, 0.32, 0.35); body.add(plate);
    }
    const head = root.getObjectByName('head'); if (head) for (const sx of [-1, 1]) { const t = kit.cone(0.05, 0.32, F.m(C.bone), 6); t.position.set(sx * 0.2, -0.32, 0.5); t.rotation.x = -0.6; t.rotation.z = sx * 0.3; head.add(t); }
    return root;
  },
});
export const griffet = defineMount({
  id: 'realm_griffet', franchise: FR, label: 'Griffet', gait: { walk: 5, run: 12, accel: 32, turn: 7 }, jump: { vel: 13, airJumps: 0, flap: 3, glide: true }, swim: 'none', radius: 0.7, height: 1.5, tier: 2, tags: ['griffin', 'flying', 'glide'],
  description: 'Eagle-headed lion pal: flap three times in the air, hold jump to glide. Attack = beak peck.',
  ability: 'bite',
  buildMesh: (kit) => {
    const F = R(kit);
    const root = buildQuadruped(kit, { len: 1.4, wid: 0.6, hgt: 0.6, legH: 0.7, legR: 0.1, color: 0xd9a24a, dark: 0x8a5a2e, belly: 0xf2e6c8, head: { r: 0.34, snout: false, ears: false }, saddle: C.purple, tail: { color: 0x8a5a2e, len: 0.8, r: 0.07, angle: 2.0 } });
    const body = root.getObjectByName('body');
    if (body) {
      buildWings(kit, body, { span: 1.0, chord: 0.5, color: 0xf2e6c8, tip: 0xd9a24a, x: 0.3, y: 0.3, z: 0.15 });
      const ruff = kit.blob(0.38, F.m(0xf2e6c8), undefined, 1.1, 0.8, 0.8); ruff.position.set(0, 0.3, 0.62); body.add(ruff);
    }
    const head = root.getObjectByName('head');
    if (head) {
      const beak = kit.cone(0.12, 0.35, F.m(C.flame), 6); beak.rotation.x = Math.PI / 2 + 0.3; beak.position.set(0, -0.35, 0.45); head.add(beak);
      for (const sx of [-1, 1]) { const tuft = kit.cone(0.06, 0.3, F.m(0xf2e6c8), 5); tuft.position.set(sx * 0.18, 0.08, -0.2); tuft.rotation.set(-0.6, 0, -sx * 0.4); head.add(tuft); }
    }
    return root;
  },
});
export const siegeTurtle = defineMount({
  id: 'realm_siege_turtle', franchise: FR, label: 'Siege Turtle', gait: { walk: 2.5, run: 5, accel: 12, turn: 2.5 }, jump: { vel: 7, airJumps: 0 }, swim: 'surface', radius: 1.2, height: 2.0, riderPose: 'stand', protectsPlayer: true, tier: 3, tags: ['turtle', 'siege', 'cannon'],
  description: 'Huge mossy turtle carrying a little castle howdah with a cannon. Slow but you ride safely. Attack = cannon shot.',
  seat: [0, 2.25, -0.2],
  ability(m, ctx) {
    const dir = { x: Math.sin(m.yaw), y: 0.12, z: Math.cos(m.yaw) };
    const from = m.pos.clone(); from.y += 2.2; from.x += dir.x * 1.3; from.z += dir.z * 1.3;
    try { ctx.combat?.fire?.('realm_cannonball', { from, dir: from.clone().set(dir.x, dir.y, dir.z).normalize(), owner: ctx.player }); } catch (e) {}
    try { ctx.audio?.play?.('blast', { pos: from }); } catch (e) {} fx(ctx, 'smoke', from, { count: 8 }); fx(ctx, 'muzzle', from, { count: 4 });
    return 1.4;
  },
  buildMesh: (kit) => {
    const F = R(kit); const root = kit.group();
    const body = kit.group(); body.name = 'body'; body.position.y = 0.6; root.add(body);
    const shell = kit.blob(1.2, F.m(0x4f7a3a), undefined, 1, 0.55, 1.15); body.add(shell);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const sc = kit.cyl(0.32, 0.36, 0.1, F.m(0x3a5a2a), 6); sc.position.set(Math.sin(a) * 0.7, 0.5, Math.cos(a) * 0.75); sc.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); body.add(sc); }
    const rim = kit.torus(1.18, 0.1, F.m(0xc9b27a)); rim.geometry.center(); rim.rotation.x = Math.PI / 2; rim.position.y = 0.0; body.add(rim);
    const head = kit.group(); head.name = 'head'; head.position.set(0, 0.2, 1.35); body.add(head);
    head.add(kit.blob(0.38, F.m(0x8fb86a), undefined, 1, 0.85, 1.1)); const e = F.eyes('round'); e.position.set(0, 0.15, 0.32); head.add(e);
    // castle howdah
    const how = F.panel(1.1, 0.5, 1.1, 'stone', 0.06); how.position.set(0, 1.15, -0.2); body.add(how);
    for (const [x, z] of [[-0.45, -0.65], [0.45, -0.65], [-0.45, 0.25], [0.45, 0.25]]) { const m = F.panel(0.22, 0.3, 0.22, 'stone', 0.04); m.position.set(x, 1.65, z); body.add(m); }
    const can = kit.cyl(0.13, 0.16, 0.8, F.m(0x333038), 10); can.rotation.x = Math.PI / 2 - 0.12; can.position.set(0, 1.75, 0.55); body.add(can);
    const flag = kit.box(0.4, 0.26, 0.02, F.m(C.purple)); flag.position.set(0.25, 2.5, -0.6); body.add(flag);
    const pole = kit.cyl(0.02, 0.02, 0.9, F.m(C.wood), 5); pole.position.set(0.04, 2.15, -0.6); body.add(pole);
    const legs = [['legFL', -0.85, 0.75], ['legFR', 0.85, 0.75], ['legBL', -0.85, -0.75], ['legBR', 0.85, -0.75]];
    for (const [n, x, z] of legs) { const g = kit.group(); g.name = n; g.position.set(x, 0.6, z); const l = kit.cyl(0.22, 0.26, 0.6, F.m(0x8fb86a), 8); l.position.y = -0.6; g.add(l); root.add(g); }
    return root;
  },
});
export const royalCart = defineMount({
  id: 'realm_royal_cart', franchise: FR, label: 'Royal Cart', gait: { walk: 4, run: 10, accel: 16, turn: 3.2 }, jump: { vel: 8, airJumps: 0 }, swim: 'none', radius: 1.0, height: 1.9, riderPose: 'sit', protectsPlayer: true, tier: 1, tags: ['cart', 'carriage', 'vehicle', 'horse'],
  description: 'Gilded two-wheel cart pulled by a sturdy pony. Ride in style; attack = trumpet fanfare that knocks foes back.',
  seat: [0, 0.95, -0.55],
  ability(m, ctx) {
    const c = m.pos.clone(); c.y += 1.4; try { ctx.audio?.play?.('cheer', { pos: c }); } catch (e) {} fx(ctx, 'ring', c, { size: 6, color: C.gold }); fx(ctx, 'confetti', c, { count: 16 });
    for (const e of ctx.world?.entitiesInRadius?.(m.pos, 6, (e) => e.isEnemy && !e.dead) || []) { const d = e.pos.clone().sub(m.pos).setY(0).normalize(); try { e.onHit?.({ kind: 'blunt', damage: 1, knock: 8, from: ctx.player, dir: d }, ctx); } catch (er) {} }
    return 2.5;
  },
  buildMesh: (kit) => {
    const F = R(kit); const root = kit.group();
    const pony = buildQuadruped(kit, { len: 1.1, wid: 0.5, hgt: 0.5, legH: 0.6, legR: 0.08, color: 0x9a6a3a, dark: 0x4a3020, head: { r: 0.27, ears: true, mane: 0x4a3020 }, saddle: C.purple, tail: { color: 0x4a3020, len: 0.4, r: 0.1 } });
    pony.position.z = 1.25; root.add(pony);
    const cart = kit.group(); cart.name = 'body'; cart.position.set(0, 0.35, -0.55); root.add(cart);
    const bed = F.panel(1.3, 0.5, 1.2, C.purple, 0.1); bed.position.y = 0.2; cart.add(bed);
    const trim = F.trim(1.34, 0.08, 1.24, C.gold); trim.position.y = 0.7; cart.add(trim);
    const seatBack = F.panel(1.2, 0.6, 0.15, C.red, 0.05); seatBack.position.set(0, 0.75, -0.55); cart.add(seatBack);
    const crown = kit.cone(0.18, 0.22, F.m(C.gold), 5); crown.position.set(0, 1.15, -0.55); cart.add(crown);
    for (const sx of [-1, 1]) { const w = kit.torus(0.42, 0.06, F.m(C.woodDark)); w.rotation.y = Math.PI / 2; w.position.set(sx * 0.72, 0.07, 0); cart.add(w); const hub = kit.cyl(0.08, 0.08, 0.12, F.m(C.gold), 8); hub.rotation.z = Math.PI / 2; hub.position.set(sx * 0.74, 0.07, 0); cart.add(hub); }
    for (const sx of [-1, 1]) { const sh = kit.cyl(0.03, 0.03, 1.3, F.m(C.wood), 5); sh.rotation.x = Math.PI / 2; sh.position.set(sx * 0.3, 0.65, 0.55); root.add(sh); }
    return root;
  },
});
export const tourneyChicken = defineMount({
  id: 'realm_cockerel', franchise: FR, label: 'Giant Cockerel', gait: { walk: 5, run: 12, accel: 40, turn: 9 }, jump: { vel: 12, airJumps: 0, flap: 2, glide: true }, swim: 'none', radius: 0.55, height: 1.6, tier: 1, tags: ['bird', 'glide', 'silly'],
  description: 'A very proud barnyard bird: two flaps then flutter-glide. Attack = peck.',
  ability: 'bite',
  buildMesh: (kit) => buildBiped(kit, { bodyR: 0.55, legH: 0.85, color: 0xf2e6c8, leg: 0xf0a030, beak: 0xffb020, crest: C.red, tailFan: 0x2f7a3a, saddle: C.purple }),
});

// ---------------------------------------------------------------- craft
export const dragonling = defineCraft({
  id: 'realm_dragonling', franchise: FR, label: 'Dragonling', model: 'hover', speed: { min: 0, cruise: 11, boost: 18 }, turn: { yaw: 2.4, pitch: 1.2 }, hull: 6, vtol: true, radius: 1.0, height: 1.3, tier: 2, tags: ['dragon', 'fly', 'fire'],
  description: 'Pudgy baby dragon that hovers and puffs short fire bursts (jump = rise, crouch = sink)',
  weapons: [{ projectile: 'realm_fireball', rate: 2.5, mounts: [[0, 0.9, 1.3]] }],
  buildMesh: (kit) => {
    const F = R(kit); const vis = kit.group(); vis.name = 'vis';
    const body = kit.blob(0.6, F.m(0xd9503a), undefined, 1, 0.85, 1.25); body.position.y = 0.35; vis.add(body);
    const belly = kit.blob(0.45, F.m(C.straw), undefined, 0.9, 0.75, 1.0); belly.position.set(0, 0.3, 0.25); vis.add(belly);
    const head = kit.blob(0.38, F.m(0xd9503a), undefined, 1, 0.9, 1.15); head.position.set(0, 1.0, 0.75); vis.add(head);
    const e = F.eyes('round'); e.position.set(0, 1.12, 1.08); vis.add(e);
    for (const sx of [-1, 1]) { const h = kit.cone(0.07, 0.3, F.m(C.cream), 6); h.position.set(sx * 0.18, 1.38, 0.62); h.rotation.x = -0.5; vis.add(h); const n = kit.sphere(0.04, F.m(0x5a2018)); n.position.set(sx * 0.1, 0.98, 1.12); vis.add(n); }
    for (let i = 0; i < 4; i++) { const sp = kit.cone(0.07, 0.2, F.m(C.flame), 4); sp.position.set(0, 0.85 - i * 0.05, 0.3 - i * 0.3); vis.add(sp); }
    for (const sx of [-1, 1]) {
      const w = kit.group(); w.name = 'rotor_' + (sx > 0 ? 1 : 0); w.position.set(sx * 0.45, 0.8, 0);
      const mem = kit.roundedBox(1.0, 0.05, 0.7, 0.02, F.m(0xf2a03a)); mem.position.x = sx * 0.5; w.add(mem);
      const bone = kit.cyl(0.04, 0.04, 1.1, F.m(0xb8402a), 5); bone.rotation.z = Math.PI / 2; bone.position.set(sx * 0.55, 0.03, 0.3); w.add(bone);
      vis.add(w);
    }
    const tail = kit.cone(0.2, 1.0, F.m(0xd9503a), 8); tail.rotation.x = -Math.PI / 2 - 0.3; tail.position.set(0, 0.3, -0.95); vis.add(tail);
    const saddle = F.panel(0.6, 0.12, 0.5, C.purple, 0.04); saddle.position.set(0, 0.95, -0.1); vis.add(saddle);
    return kit.group(vis);
  },
});
export const loomwing = defineCraft({
  id: 'realm_loomwing', franchise: FR, label: 'Loomwing', model: 'plane', speed: { min: 5, cruise: 15, boost: 24 }, turn: { yaw: 1.6, pitch: 1.1 }, hull: 4, vtol: false, radius: 1.3, height: 0.6, tier: 2, tags: ['carpet', 'tapestry', 'fly'],
  description: 'Enchanted flying tapestry: glides like a plane, fires little arcane sparks',
  weapons: [{ projectile: 'realm_spark', rate: 5, mounts: [[-0.6, 0.3, 1.2], [0.6, 0.3, 1.2]] }],
  buildMesh: (kit) => {
    const F = R(kit); const vis = kit.group(); vis.name = 'vis';
    const rug = kit.roundedBox(1.8, 0.08, 2.6, 0.03, F.m(C.purple)); rug.position.y = 0.2; vis.add(rug);
    const border = kit.roundedBox(1.9, 0.06, 2.7, 0.03, F.m(C.gold)); border.position.y = 0.16; vis.add(border);
    const mid = kit.roundedBox(1.1, 0.09, 1.7, 0.03, F.m(C.red)); mid.position.y = 0.21; vis.add(mid);
    const sun = kit.cyl(0.35, 0.35, 0.1, glowMat(F, C.ember, 0.6), 12); sun.position.y = 0.22; vis.add(sun);
    for (const z of [-1.35, 1.35]) for (let i = -3; i <= 3; i++) { const t = kit.cone(0.05, 0.2, F.m(C.gold), 4); t.rotation.x = z > 0 ? Math.PI / 2 : -Math.PI / 2; t.position.set(i * 0.25, 0.18, z + Math.sign(z) * 0.1); vis.add(t); }
    return kit.group(vis);
  },
});
export const siegeBalloon = defineCraft({
  id: 'realm_wizard_balloon', franchise: FR, label: "Wizard's Balloon", model: 'balloon', speed: { min: 0, cruise: 6, boost: 10 }, turn: { yaw: 1.2, pitch: 1 }, hull: 5, vtol: true, radius: 1.2, height: 3.2, tier: 1, tags: ['balloon', 'fly', 'wizard'],
  description: 'Patchwork hot-air balloon with a star-spangled envelope: slow, steady, drops little meteors',
  weapons: [{ projectile: 'realm_meteor', rate: 1, mounts: [[0, -0.2, 0]] }],
  buildMesh: (kit) => {
    const F = R(kit); const vis = kit.group(); vis.name = 'vis';
    const basket = F.panel(1.1, 0.7, 1.1, C.wood, 0.1); vis.add(basket);
    const rimB = F.trim(1.15, 0.1, 1.15, C.woodDark); rimB.position.y = 0.65; vis.add(rimB);
    const env = kit.blob(1.3, F.m(C.purple), undefined, 1, 1.15, 1); env.position.y = 2.8; vis.add(env);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const st = kit.box(0.25, 2.2, 0.06, F.m(C.gold)); st.position.set(Math.sin(a) * 1.15, 2.8, Math.cos(a) * 1.15); st.rotation.y = a; vis.add(st); }
    for (const [x, y, z] of [[0.6, 3.3, 1.05], [-0.8, 2.6, 0.95], [0.2, 2.2, -1.25]]) { const s = kit.star(0.15, 0.06, C.flame, { emissive: C.flame, emissiveIntensity: 0.6 }); s.position.set(x, y, z); s.lookAt(x * 2, y, z * 2); vis.add(s); }
    for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) { const r = kit.cyl(0.02, 0.02, 1.4, F.m(C.woodDark), 4); r.position.set(x, 1.4, z); vis.add(r); }
    const flame = kit.cone(0.15, 0.4, glowMat(F, C.flame, 1), 8); flame.position.y = 1.25; vis.add(flame);
    return kit.group(vis);
  },
});

// ---------------------------------------------------------------- costumes
export const knightCostume = defineCostume({
  id: 'realm_knight', franchise: FR, label: 'Ember Knight', colors: { body: C.steel, accent: C.purple, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const F = R(kit); const g = kit.group(); const helm = kit.blob(0.34, F.m(C.steel), undefined, 1, 0.85, 1); helm.position.y = -0.1; g.add(helm); const visor = kit.box(0.4, 0.05, 0.06, F.m(0x333038)); visor.position.set(0, 0.02, 0.32); g.add(visor); const plume = kit.cone(0.08, 0.45, F.m(C.ember), 6); plume.position.set(0, 0.35, -0.05); plume.rotation.x = -0.4; g.add(plume); return g; },
  back: (kit) => { const F = R(kit); const c = kit.box(0.65, 0.85, 0.04, F.m(C.purple)); c.position.y = -0.8; const t = kit.box(0.65, 0.06, 0.05, F.m(C.gold)); t.position.y = -1.2; return kit.group(c, t); },
});
export const wizardCostume = defineCostume({
  id: 'realm_wizard', franchise: FR, label: 'Star Wizard', colors: { body: 0x3a3a9a, accent: C.flame, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const F = R(kit); const g = kit.group(); const brim = kit.cyl(0.42, 0.42, 0.04, F.m(0x3a3a9a), 16); g.add(brim); const cone = kit.cone(0.28, 0.75, F.m(0x3a3a9a), 12); cone.position.y = 0.02; cone.rotation.z = 0.2; g.add(cone); const s = kit.star(0.08, 0.035, C.flame, { emissive: C.flame, emissiveIntensity: 0.6 }); s.position.set(0, 0.25, 0.22); g.add(s); return g; },
  back: (kit) => { const F = R(kit); const c = kit.box(0.6, 0.9, 0.04, F.m(0x2a2a7a)); c.position.y = -0.85; return kit.group(c); },
});
export const rangerCostume = defineCostume({
  id: 'realm_ranger', franchise: FR, label: 'Greenwood Ranger', colors: { body: C.green, accent: C.leather, skin: 0xffd6a8 }, face: 'grin',
  hat: (kit) => { const F = R(kit); const g = kit.group(); const cap = kit.cone(0.33, 0.35, F.m(C.green), 3); cap.rotation.z = Math.PI / 2 - 0.3; cap.scale.set(1, 1, 0.9); cap.position.y = 0.05; g.add(cap); const feather = kit.cone(0.04, 0.4, F.m(C.red), 5); feather.position.set(0.2, 0.2, -0.05); feather.rotation.z = -0.8; g.add(feather); return g; },
  back: (kit) => { const F = R(kit); const q = kit.cyl(0.1, 0.1, 0.6, F.m(C.leather), 8); q.position.y = -0.55; q.rotation.z = 0.4; const f = kit.cone(0.05, 0.15, F.m(C.cream), 4); f.position.set(-0.12, -0.2, 0); return kit.group(q, f); },
});
export const jesterCostume = defineCostume({
  id: 'realm_jester', franchise: FR, label: 'Court Jester', colors: { body: C.red, accent: C.gold, skin: 0xffd6a8 }, face: 'grin',
  hat: (kit) => { const F = R(kit); const g = kit.group(); const base = kit.cyl(0.3, 0.32, 0.12, F.m(C.purple), 12); g.add(base); for (const sx of [-1, 1]) { const horn = kit.cone(0.12, 0.5, F.m(sx < 0 ? C.red : C.green), 8); horn.position.set(sx * 0.25, 0.2, 0); horn.rotation.z = -sx * 0.9; g.add(horn); const bell = kit.sphere(0.06, F.m(C.gold)); bell.position.set(sx * 0.5, 0.35, 0); g.add(bell); } return g; },
  back: null,
});
export const royalCostume = defineCostume({
  id: 'realm_royal', franchise: FR, label: 'Little Monarch', colors: { body: C.purple, accent: C.gold, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const F = R(kit); const g = kit.group(); const band = kit.cyl(0.26, 0.27, 0.14, F.m(C.gold), 12); band.position.y = 0.05; g.add(band); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const p = kit.cone(0.06, 0.16, F.m(C.gold), 4); p.position.set(Math.sin(a) * 0.23, 0.2, Math.cos(a) * 0.23); g.add(p); } const gem = kit.sphere(0.05, glowMat(F, C.red, 0.6)); gem.position.set(0, 0.06, 0.27); g.add(gem); return g; },
  back: (kit) => { const F = R(kit); const c = kit.box(0.75, 0.95, 0.04, F.m(C.red)); c.position.y = -0.85; const fur = kit.box(0.8, 0.12, 0.08, F.m(0xffffff)); fur.position.y = -0.38; return kit.group(c, fur); },
});

export const MOUNTS = [destrier, ponyPip, warBoar, griffet, siegeTurtle, royalCart, tourneyChicken, dragonling, loomwing, siegeBalloon];
export const COSTUMES = [knightCostume, wizardCostume, rangerCostume, jesterCostume, royalCostume];
