// stomp mounts (defineMount), craft (defineCraft), costumes (defineCostume) and townsfolk (defineNPC).
// The two Monster Suits are defineMount records whose entity is the MonsterSuit class from rampage.js (the Rampage Meter).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume, getMount } from '../../systems/api.js';
import { defineNPC } from '../../systems/npc.js';
import { C, S, FR, tankMesh, jetMesh, heliMesh, robotRig, ball, cylC, coneC, hazardStripes } from './models.js';
import { MonsterSuit, monsterSuitMesh } from './rampage.js';

const _v = new THREE.Vector3(), _f = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };

// ============================================================ monster suits (signature)
function suit(id, label, look, extra = {}) {
  const def = defineMount({ id, franchise: FR, label, radius: 0.9, height: 2.4, gait: { walk: 4.5, run: 8.5, accel: 22, turn: 4.5 }, jump: { vel: 13, airJumps: 0, ...(extra.jump || {}) }, swim: 'surface',
    hidePlayer: true, protectsPlayer: true, riderPose: 'ride', abilityLabel: 'claw', tier: extra.tier ?? 0, tags: ['monster', 'suit', 'kaiju', 'rampage', 'grow', ...(extra.tags || [])],
    description: extra.description, buildMesh: (kit) => monsterSuitMesh(kit, look) });
  if (!def) return null;
  return { ...def, props: { level: { type: 'number', label: 'Starting Rampage level', default: 1, min: 1, max: 4, step: 1 } }, create: (part, ctx) => new MonsterSuit(part, ctx, getMount(id)) };
}
export const mungoSuit = suit('stomp_monster_suit', 'Monster Suit: Mega Mungo', { body: C.green, dark: C.greenDark, belly: C.belly, spike: C.purple, beam: C.beam },
  { description: 'SIGNATURE: zip in and become MEGA MUNGO! Smash toy buildings and Corps units to fill the Rampage Meter and GROW (bus -> house -> tower -> skyscraper): tail sweep, beam breath (Cast), building throw (Swap)' });
export const vexaSuit = suit('stomp_monster_suit_vexa', 'Monster Suit: Vexa Wyrmling', { body: C.purple, dark: C.purpleDark, belly: C.lilac, spike: C.hazard, beam: C.beamP, wings: C.mothWing },
  { tier: 1, jump: { flap: 2, glide: true }, tags: ['wings', 'flying'], description: 'Purple winged monster suit: same Rampage Meter growth, plus two wing flaps and a glide' });

// ============================================================ Beam Tank (Corps-side ride)
export const beamTank = defineMount({ id: 'stomp_beam_tank', franchise: FR, label: 'Beam Tank', radius: 0.9, height: 1.3, gait: { walk: 4, run: 8, accel: 14, turn: 2.6 }, jump: { vel: 6 }, swim: 'none', riderPose: 'sit', seat: [0, 1.05, -0.2], protectsPlayer: false,
  abilityLabel: 'fire shell', tier: 1, tags: ['tank', 'vehicle', 'corps', 'cannon'], description: 'Defence Corps beam tank: rumble around and fire explosive shells (Attack). Crushes toy buildings at speed',
  ability: (m, ctx) => { const f = _f.set(Math.sin(m.yaw), 0.08, Math.cos(m.yaw)).normalize(); _v.copy(m.pos).addScaledVector(f, 1.6); _v.y += 1.0; ctx.combat?.fire('stomp_tank_shell_p', { from: _v, dir: f, owner: ctx.player }); sfx(ctx, 'cannon', m.pos); fx(ctx, 'smoke', _v.clone(), { count: 6 }); m.body.vel.x -= f.x * 3; m.body.vel.z -= f.z * 3; try { ctx.camera?.shake?.(0.15, 120); } catch (e) {} return 0.9; },
  buildMesh: (kit) => { const g = kit.group(); const t = tankMesh(kit, 1.2, C.corps, { wide: true }); g.add(t); const dish = cylC(kit, 0.2, 0.2, 0.04, 0x7fe8ff, 12, { emissive: 0x7fe8ff }); dish.rotation.x = Math.PI / 2; dish.position.set(0, 0.92, 1.18); g.add(dish); return g; } });

// ============================================================ Unity Megabot (combining super-robot)
export const megabot = defineMount({ id: 'stomp_unity_megabot', franchise: FR, label: 'Unity Megabot', radius: 1.1, height: 3.8, gait: { walk: 4, run: 8, accel: 18, turn: 3.2 }, jump: { vel: 15, airJumps: 1 }, swim: 'none', riderPose: 'pilot', seat: [0, 2.6, 0.45], protectsPlayer: false,
  abilityLabel: 'rocket punch + blasters', stompRadius: 4, tier: 2, tags: ['robot', 'mech', 'combine', 'super', 'corps', 'pilot'], description: 'The combining super-robot! Rocket punch + chest blasters (Attack), double jump, and stomp landings',
  ability: (m, ctx) => {
    m._side = -(m._side || 1); const f = _f.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    ctx.combat?.meleeArc(_v.copy(m.pos).addScaledVector(f, 0.8), m.yaw, { range: 3, arcDeg: 90, height: 4, hit: { kind: 'blunt', damage: 3, knock: 14 }, owner: ctx.player, statics: true, staticKind: 'crush' });
    _v.copy(m.pos).addScaledVector(f, 1.2); _v.y += 2.4; _v.x += Math.cos(m.yaw) * m._side * 0.6; _v.z -= Math.sin(m.yaw) * m._side * 0.6;
    ctx.combat?.fire('stomp_robot_bolt', { from: _v, dir: _f.set(f.x, -0.05, f.z).normalize(), owner: ctx.player });
    m._snapT = 0.25; sfx(ctx, 'laser', m.pos, { pitch: 0.7 }); fx(ctx, 'slashArc', _v.clone(), { size: 2, color: 0x7fe8ff }); return 0.4;
  },
  buildMesh: (kit) => { const g = kit.group(); const r = robotRig(kit); r.scale.setScalar(1.25); g.add(r); return g; } });

// ============================================================ craft
export const corpsJet = defineCraft({ id: 'stomp_corps_jet', franchise: FR, label: 'Corps Jet', model: 'plane', speed: { min: 8, cruise: 18, boost: 30 }, turn: { yaw: 1.7, pitch: 1.2 }, hull: 6, radius: 1.2, height: 1, tier: 1, tags: ['jet', 'plane', 'corps', 'flying'],
  description: 'Defence Corps fighter jet: twin cannons, loops and dives over Big Stomp Boulevard', weapons: [{ projectile: 'stomp_jet_cannon', rate: 8, mounts: [[-0.9, 0.4, 0.5], [0.9, 0.4, 0.5]] }],
  buildMesh: (kit) => { const g = kit.group(); const v = kit.group(); v.name = 'vis'; v.add(jetMesh(kit, 1.2)); g.add(v); return g; } });
export const corpsChopper = defineCraft({ id: 'stomp_corps_chopper', franchise: FR, label: 'Corps Chopper', model: 'heli', speed: { min: 0, cruise: 11, boost: 17 }, turn: { yaw: 2.2, pitch: 1 }, hull: 7, radius: 1.2, height: 1.4, vtol: true, tier: 1, tags: ['helicopter', 'corps', 'flying', 'hover'],
  description: 'Hovering Corps chopper with a blaster pod (Attack): perfect for scouting the city from above', weapons: [{ projectile: 'stomp_corps_bolt', rate: 6, mounts: [[0, 0.2, 1.1]] }],
  buildMesh: (kit) => { const g = kit.group(); const v = kit.group(); v.name = 'vis'; v.add(heliMesh(kit, 1.1)); g.add(v); return g; } });
export const toyScooter = defineMount({ id: 'stomp_toy_scooter', franchise: FR, label: 'Pastel Scooter', radius: 0.6, height: 1, gait: { walk: 6, run: 14, accel: 26, turn: 5 }, jump: { vel: 11 }, swim: 'none', riderPose: 'stand', seat: [0, 0.45, 0], tier: 0, tags: ['scooter', 'vehicle', 'fast', 'city'],
  description: 'Zippy pastel city scooter (fast, nimble)', ability: 'charge',
  buildMesh: (kit) => { const g = kit.group(); const body = kit.group(); body.name = 'body'; g.add(body); const deck = kit.roundedBox(0.4, 0.12, 1.2, 0.05, C.pink); deck.position.y = 0.2; body.add(deck); for (const z of [-0.5, 0.5]) { const w = cylC(kit, 0.18, 0.18, 0.12, C.ink, 12); w.rotation.z = Math.PI / 2; w.position.set(0, 0.18, z); body.add(w); } const stem = kit.cyl(0.04, 0.04, 0.9, C.steel, 6); stem.position.set(0, 0.25, 0.55); stem.rotation.x = -0.2; body.add(stem); const bar = kit.box(0.6, 0.05, 0.05, C.hazard); bar.position.set(0, 1.1, 0.72); body.add(bar); const lamp = ball(kit, 0.08, C.lemon, { emissive: C.lemon }); lamp.position.set(0, 0.95, 0.75); body.add(lamp); return g; } });
export const MOUNTS = [mungoSuit, vexaSuit, beamTank, megabot, corpsJet, corpsChopper, toyScooter];

// ============================================================ costumes
export const hoodieCostume = defineCostume({ id: 'stomp_monster_hoodie', franchise: FR, label: 'Monster Hoodie', colors: { body: C.green, accent: C.purple, skin: 0xffd6a8 }, face: 'grin',
  hat: (kit) => { const g = kit.group(); const hood = kit.sphere(0.42, C.green); hood.scale.set(1, 0.85, 1); hood.position.set(0, -0.32, -0.05); g.add(hood); for (let i = 0; i < 3; i++) { const sp = kit.cone(0.08, 0.22, C.purple, 5); sp.position.set(0, 0.1 - i * 0.12, -0.15 - i * 0.12); sp.rotation.x = -0.6 - i * 0.3; g.add(sp); } for (const sx of [-1, 1]) { const e = kit.sphere(0.07, 0xffffff); e.position.set(sx * 0.15, 0.0, 0.3); g.add(e); } return g; },
  back: (kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const t = kit.sphere(0.16 - i * 0.04, C.green); t.position.set(0, -1.1 - i * 0.08, -0.15 - i * 0.2); g.add(t); } return g; } });
export const cadetCostume = defineCostume({ id: 'stomp_corps_cadet', franchise: FR, label: 'Corps Cadet', colors: { body: C.corps, accent: C.hazard, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const g = kit.group(); const h = kit.sphere(0.38, C.olive); h.scale.y = 0.6; h.position.y = -0.12; g.add(h); const st = kit.box(0.12, 0.12, 0.02, C.white); st.rotation.z = Math.PI / 4; st.position.set(0, 0.0, 0.36); g.add(st); const brim = kit.cyl(0.42, 0.42, 0.03, C.olive, 18); brim.position.y = -0.12; g.add(brim); return g; },
  back: (kit) => { const g = kit.group(); const pk = kit.roundedBox(0.4, 0.45, 0.2, 0.06, C.olive); pk.position.set(0, -0.75, -0.08); g.add(pk); const rad = kit.cyl(0.015, 0.015, 0.5, C.ink, 5); rad.position.set(0.12, -0.5, -0.1); g.add(rad); return g; } });
export const pilotCostume = defineCostume({ id: 'stomp_robot_pilot', franchise: FR, label: 'Megabot Pilot', colors: { body: C.white, accent: C.red, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const g = kit.group(); const h = kit.sphere(0.4, C.white); h.position.y = -0.38; g.add(h); const v = kit.box(0.5, 0.14, 0.1, 0x7fe8ff, { emissive: 0x7fe8ff }); v.position.set(0, -0.05, 0.33); g.add(v); const fin = kit.cone(0.06, 0.25, C.hazard, 4); fin.position.set(0, 0.35, 0); g.add(fin); return g; },
  back: (kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const t = kit.capsule(0.1, 0.3, C.red); t.position.set(sx * 0.13, -0.85, -0.05); g.add(t); } return g; } });
export const COSTUMES = [hoodieCostume, cadetCostume, pilotCostume];

// ============================================================ townsfolk
export const mayor = defineNPC({ id: 'stomp_npc_mayor', franchise: FR, label: 'Mayor Plumtree', idle: 'tap', voice: { pitch: 0.85 },
  look: { shape: 'round', body: 0x8a52e0, legs: 0x3b2f5a, accent: 0xffd23f, hat: 'tophat', hatC: 0x3b2f5a, extras: ['mustache', 'scarf'], scarfC: 0xffd23f, hair: 0xd9d6e3, prop: 'clipboard', skin: 0xffd9b3 },
  bark: 'My beautiful boulevard!', tags: ['mayor', 'city', 'quest'],
  lines: 'Oh dear, oh dear. Monsters on Tuesday AGAIN.|The Defence Corps says they can stop it. They said that last Tuesday too.|Between you and me... the toy buildings snap right back together overnight. {Then why worry?>>Because the paperwork, dear hero. THE PAPERWORK.}{I will help!>>Splendid! Mind the Titan-Bot. It has a temper.}' });
export const sergeant = defineNPC({ id: 'stomp_npc_sergeant', franchise: FR, label: 'Sergeant Sparkplug', idle: 'wave', voice: { pitch: 1.2, rate: 1.2 },
  look: { shape: 'stout', body: 0x3f7fd8, legs: 0x24508f, accent: 0xffd23f, hat: 'helmet', hatC: 0x7f9a4a, extras: ['belt'], beltC: 0xffd23f, prop: 'whistle', skin: 0xf2c19a },
  bark: 'TEN-HUT!', tags: ['corps', 'soldier', 'quest'],
  lines: 'Defence Corps, Toy Division! Sergeant Sparkplug reporting!|Our Megabot combines from three vehicles. Step on the big red button at the dock and stand back!|If you see a monster suit lying around... do NOT zip it up. {Why not?>>Because it is TOO MUCH FUN, cadet!}{Understood!>>Good. Carry on!}' });
export const fanKid = defineNPC({ id: 'stomp_npc_fan', franchise: FR, label: 'Kiko the Kaiju Fan', idle: 'hop', height: 1.1, voice: { pitch: 1.6, rate: 1.2 },
  look: { shape: 'bean', h: 1.1, body: 0x5fd35a, legs: 0x4a2a8a, accent: 0x8a52e0, hat: 'horns', hatC: 0x8a52e0, extras: ['tail'], tailC: 0x5fd35a, prop: 'flag', skin: 0xd99a6c },
  bark: 'RAWR! Did I scare you?', tags: ['kid', 'fan', 'monster'],
  lines: 'Mega Mungo is the BEST monster! Lumawing is second best. Krabbadon is... crabby.|If you grow all the way to skyscraper size you can THROW buildings! Press {swap}!|Beam breath comes at tower size. Press {cast} and go FWOOOSH!' });
export const NPCS = [mayor, sergeant, fanKid];
