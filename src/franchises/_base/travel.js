// S3 Engine & travel: generic mounts, flying craft and travel parts (appear under franchise "meadow").
// Mounts: travel_trotter (horse, charge), travel_gustwing (giant bird, 3 flaps + glide, peck), travel_bounder (big frog,
//   huge jumps, dives, tongue), travel_shellback (turtle, swims fast, shell stomp), travel_dusklope (wolf, fast, bite),
//   travel_zoomstrut (runner bird, double jump, charge), travel_wild_trotter / travel_wild_zoomstrut (wild: ride 2 s to tame).
// Craft: travel_comet_dart (starfighter), travel_whirlybee (helicopter), travel_puddlejumper (biplane),
//   travel_driftbloom (hot-air balloon, sandbag drops), travel_wobble_saucer (UFO), travel_wave_zipper (jet-ski, water),
//   travel_twig_broom (broomstick), travel_paper_glider, travel_rocket_pod;
//   + mounts travel_glimmer_drake (flap x4 + glide), travel_stomp_beetle (heavy, stomp). Parts: travel_landing_pad (refuels craft + checkpoint), travel_hitching_post (whistle sign).
// Everything is lazy: meshes are built in buildMesh only; materials come from kit.mat's cache.
import { defineMount, defineCraft, defineProjectile } from '../../systems/api.js';
import { buildQuadruped, buildBiped, buildWings, legPivot } from '../../systems/mounts.js';
import { craftModel } from '../../systems/flight.js';
import { Entity } from '../../play/Entity.js';
import { box } from '../../collision/shapes.js';

// ------------------------------------------------------------------ projectiles for craft
const laser = defineProjectile({ id: 'travel_laser_bolt', speed: 46, radius: 0.16, life: 1.4, hit: { kind: 'shot', damage: 1 }, trail: 'trail', color: 0xff5a7a,
  buildMesh: (kit) => { const m = kit.cyl(0.07, 0.07, 1.0, kit.glow(0xff6a8a), 6); m.rotation.x = Math.PI / 2; m.position.z = -0.5; m.castShadow = false; return kit.group(m); } });
const pea = defineProjectile({ id: 'travel_pea_shell', speed: 34, radius: 0.18, life: 1.6, gravity: 4, hit: { kind: 'shot', damage: 1 }, color: 0xffd23f });
const sandbag = defineProjectile({ id: 'travel_sandbag', speed: 4, radius: 0.3, life: 5, gravity: 24, splash: 2.4, hit: { kind: 'blunt', damage: 2, knock: 6 }, color: 0xc8a064,
  buildMesh: (kit) => { const g = kit.roundedBox(0.5, 0.45, 0.4, 0.15, 0xc8a064); const t = kit.cyl(0.06, 0.12, 0.15, 0x8a6030, 6); t.position.y = 0.44; return kit.group(g, t); } });
const zap = defineProjectile({ id: 'travel_saucer_zap', speed: 30, radius: 0.22, life: 1.5, hit: { kind: 'shock', damage: 1, element: 'shock' }, trail: 'trail', color: 0x7dff6a });
const squirt = defineProjectile({ id: 'travel_water_squirt', speed: 26, radius: 0.2, life: 0.9, gravity: 10, hit: { kind: 'water', damage: 1, knock: 6 }, color: 0x6fd8ff });

// ------------------------------------------------------------------ mounts
const trotterMesh = (body, mane, saddle) => (kit) => buildQuadruped(kit, { len: 1.7, wid: 0.66, hgt: 0.66, legH: 0.85, legR: 0.1, color: body, belly: body, dark: mane,
  head: { r: 0.3, y: 1.45, z: 0.0, ears: true, mane, snoutColor: 0xf2dcc0 }, tail: { len: 0.75, r: 0.13, color: mane, angle: 2.5 }, saddle });
const trotter = defineMount({ id: 'travel_trotter', label: 'Trotter', tier: 0, tags: ['horse', 'pony', 'ride'], description: 'Sturdy horse: crouch to gallop (stamina), attack to charge',
  gait: { walk: 5, run: 12, accel: 26, turn: 5, sprint: 1.45 }, jump: { vel: 13, airJumps: 0 }, swim: 'surface', radius: 0.7, height: 1.6, seat: [0, 1.45, -0.05], ability: 'charge', abilityCd: 2.2,
  buildMesh: trotterMesh(0xc0763a, 0x5a2e14, 0x2f6fd0) });
const wildTrotter = defineMount({ id: 'travel_wild_trotter', label: 'Wild Trotter', tier: 1, tags: ['horse', 'wild', 'tame'], description: 'Wild horse that roams: ride it for 2 s to tame it',
  gait: { walk: 5, run: 13, accel: 28, turn: 5, sprint: 1.45 }, jump: { vel: 13, airJumps: 0 }, swim: 'surface', radius: 0.7, height: 1.6, seat: [0, 1.45, -0.05], ability: 'charge', abilityCd: 2.2, wild: true,
  buildMesh: (kit) => buildQuadruped(kit, { len: 1.7, wid: 0.66, hgt: 0.66, legH: 0.85, legR: 0.1, color: 0xf2efe6, dark: 0x3a3a46, head: { r: 0.3, y: 1.45, z: 0, ears: true, mane: 0x3a3a46, snoutColor: 0xd8d0c4 }, tail: { len: 0.75, r: 0.13, color: 0x3a3a46, angle: 2.5 }, saddle: false }) });

const gustwing = defineMount({ id: 'travel_gustwing', label: 'Gustwing', tier: 1, tags: ['bird', 'fly', 'glide', 'flap'], description: 'Giant bird: jump 3 extra flaps in the air, hold jump to glide, attack to peck',
  gait: { walk: 4.5, run: 10, accel: 24, turn: 6 }, jump: { vel: 12, airJumps: 0, flap: 3, glide: true }, swim: 'surface', radius: 0.75, height: 1.9, seat: [0, 1.55, -0.1], ability: 'bite', biteDamage: 1.5, glideFall: 2,
  buildMesh: (kit) => {
    const r = buildBiped(kit, { bodyR: 0.62, legH: 0.95, color: 0x5ab0ff, neckColor: 0x8fd0ff, headColor: 0xffffff, beak: 0xffb020, crest: 0xff5a5a, tailFan: 0x2f7fe0, saddle: 0xffd23f });
    buildWings(kit, r.getObjectByName('body'), { span: 1.25, chord: 0.7, color: 0x4a9ef0, tip: 0xffffff, x: 0.5, y: 0.0, z: -0.1 });
    return r;
  } });
const bounder = defineMount({ id: 'travel_bounder', label: 'Bounder Toad', tier: 1, tags: ['frog', 'toad', 'jump', 'swim'], description: 'A big toad that cannot walk, only jump: point it somewhere and it hops there, and Jump is a HUGE leap. Swims under water (crouch dives), attack = sticky tongue',
  hop: { vel: 8.5, rest: 0.1, turn: 9 }, gait: { walk: 3.5, run: 8, accel: 20, turn: 6, sprint: 1.3 }, jump: { vel: 22, airJumps: 0 }, swim: 'dive', swimSpeed: 1.25, radius: 0.8, height: 1.1, seat: [0, 1.05, -0.15], ability: 'tongue', abilityCd: 0.6,
  buildMesh: (kit) => {
    const root = kit.group();
    const body = kit.group(); body.name = 'body'; body.position.y = 0.25; root.add(body);
    const b = kit.sphere(0.65, 0x5fc84a); b.scale.set(1.15, 0.7, 1.1); body.add(b);
    const belly = kit.sphere(0.5, 0xf0e6a0); belly.scale.set(1.1, 0.55, 1.05); belly.position.set(0, -0.02, 0.18); body.add(belly);
    for (let i = 0; i < 5; i++) { const sp = kit.sphere(0.09 + (i % 2) * 0.04, 0x3a9a34); sp.position.set(Math.sin(i * 2.4) * 0.45, 0.72 + (i % 3) * 0.03, Math.cos(i * 2.4) * 0.35 - 0.1); body.add(sp); }
    const head = kit.group(); head.name = 'head'; head.position.set(0, 0.55, 0.55);
    for (const sx of [-1, 1]) { const eb = kit.sphere(0.2, 0x5fc84a); eb.position.set(sx * 0.3, 0.05, -0.05); head.add(eb); const e = kit.eyes(0.12, 0); e.position.set(sx * 0.3, 0.27, 0.08); head.add(e); }
    const mouth = kit.box(0.7, 0.04, 0.05, 0x2a5a24); mouth.position.set(0, -0.08, 0.3); head.add(mouth);
    body.add(head);
    root.add(legPivot(kit, 'legFL', -0.42, 0.45, 0.45, 0.09, 0x5fc84a, 0x3a9a34), legPivot(kit, 'legFR', 0.42, 0.45, 0.45, 0.09, 0x5fc84a, 0x3a9a34));
    for (const [nm, sx] of [['legBL', -1], ['legBR', 1]]) { const g = kit.group(); g.name = nm; g.position.set(sx * 0.6, 0.45, -0.35); const th = kit.sphere(0.32, 0x5fc84a); th.scale.set(0.8, 0.9, 1.3); th.position.set(sx * 0.05, -0.32, 0); g.add(th); const ft = kit.roundedBox(0.36, 0.08, 0.5, 0.03, 0x3a9a34); ft.position.set(sx * 0.08, -0.45, 0.15); g.add(ft); root.add(g); }
    const pad = kit.roundedBox(0.55, 0.1, 0.45, 0.04, 0xff7ab8); pad.position.set(0, 0.48, -0.1); body.add(pad);
    return root;
  } });
const shellback = defineMount({ id: 'travel_shellback', label: 'Shellback', tier: 0, tags: ['turtle', 'swim', 'water', 'dive'], description: 'Sea turtle: slow on land, fast swimmer (crouch dives, jump rises), attack = shell slam',
  gait: { walk: 2.5, run: 4.5, accel: 14, turn: 4, sprint: 1.3 }, jump: { vel: 9, airJumps: 0 }, swim: 'dive', swimSpeed: 2.4, radius: 0.95, height: 1.0, seat: [0, 1.0, -0.1], ability: 'stomp', abilityCd: 1.4, floatDepth: 0.55,
  buildMesh: (kit) => {
    const root = kit.group();
    const body = kit.group(); body.name = 'body'; body.position.y = 0.3; root.add(body);
    const shell = kit.sphere(0.85, 0x3f8a5a); shell.scale.set(1.0, 0.55, 1.15); body.add(shell);
    const rim = kit.cyl(0.9, 0.95, 0.14, 0xd8c07a, 16); rim.scale.z = 1.12; rim.position.y = 0.02; body.add(rim);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const p = kit.cyl(0.2, 0.24, 0.06, 0x2f6a44, 6); p.position.set(Math.sin(a) * 0.45, 0.4, Math.cos(a) * 0.5); p.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); body.add(p); }
    const top = kit.cyl(0.22, 0.26, 0.08, 0x2f6a44, 6); top.position.y = 0.46; body.add(top);
    const head = kit.group(); head.name = 'head'; head.position.set(0, 0.25, 1.0);
    const hd = kit.sphere(0.27, 0x9ad07a); hd.scale.set(1, 0.85, 1.15); hd.position.y = -0.2; head.add(hd);
    const e = kit.eyes(0.08, 0.13); e.position.set(0, 0.05, 0.2); head.add(e); body.add(head);
    const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, 0.05, -0.95); const tl = kit.cone(0.1, 0.3, 0x9ad07a, 6); tl.rotation.x = -Math.PI / 2; tail.add(tl); body.add(tail);
    for (const [nm, x, z] of [['legFL', -0.7, 0.55], ['legFR', 0.7, 0.55], ['legBL', -0.6, -0.6], ['legBR', 0.6, -0.6]]) {
      const g = kit.group(); g.name = nm; g.position.set(x, 0.3, z); const f = kit.roundedBox(0.5, 0.14, 0.3, 0.06, 0x9ad07a); f.position.set(Math.sign(x) * 0.12, -0.3, 0); f.rotation.y = Math.sign(x) * 0.4; g.add(f); root.add(g);
    }
    const saddle = kit.roundedBox(0.6, 0.1, 0.5, 0.04, 0xff8a3a); saddle.position.set(0, 0.48, -0.1); body.add(saddle);
    return root;
  } });
const dusklope = defineMount({ id: 'travel_dusklope', label: 'Dusk Lope', tier: 2, tags: ['wolf', 'fast', 'bite'], description: 'Swift wolf: fastest on four legs, double jump, attack to bite',
  gait: { walk: 6, run: 15, accel: 34, turn: 6.5, sprint: 1.4 }, jump: { vel: 14, airJumps: 1 }, swim: 'surface', radius: 0.65, height: 1.3, seat: [0, 1.25, -0.1], ability: 'bite', biteDamage: 2, staminaDrain: 24,
  buildMesh: (kit) => buildQuadruped(kit, { len: 1.6, wid: 0.58, hgt: 0.6, legH: 0.7, legR: 0.09, color: 0x6a7a9a, belly: 0xd8dcea, dark: 0x3a4258,
    head: { r: 0.28, y: 1.15, z: 0.05, ears: true, earColor: 0x3a4258, snoutColor: 0xd8dcea }, tail: { len: 0.8, r: 0.16, color: 0x3a4258, angle: 2.0 }, saddle: 0x9a3ad0 }) });
const strutMesh = (c, neck, crest, saddle) => (kit) => {
  const r = buildBiped(kit, { bodyR: 0.55, legH: 1.25, color: c, neckColor: neck, headColor: neck, beak: 0xff8a20, crest, tailFan: crest, leg: 0xff9a40, neckLen: 1.0, saddle });
  buildWings(kit, r.getObjectByName('body'), { span: 0.45, chord: 0.45, color: c, tip: crest, x: 0.45, y: -0.05, z: -0.05 });
  return r;
};
const zoomstrut = defineMount({ id: 'travel_zoomstrut', label: 'Zoomstrut', tier: 0, tags: ['ostrich', 'runner', 'bird', 'fast'], description: 'Long-legged runner bird: double jump, crouch to sprint, attack to charge',
  gait: { walk: 6, run: 16, accel: 30, turn: 6, sprint: 1.5 }, jump: { vel: 12.5, airJumps: 1 }, swim: 'none', radius: 0.6, height: 2.0, seat: [0, 1.55, -0.15], ability: 'charge', abilityCd: 2,
  buildMesh: strutMesh(0x3a3440, 0xf2c8b0, 0xff5aa0, 0x2fb0a0) });
const wildStrut = defineMount({ id: 'travel_wild_zoomstrut', label: 'Wild Zoomstrut', tier: 1, tags: ['ostrich', 'wild', 'tame'], description: 'A skittish wild runner: ride it for 2 s to tame it',
  gait: { walk: 6, run: 17, accel: 32, turn: 6, sprint: 1.5 }, jump: { vel: 12.5, airJumps: 1 }, swim: 'none', radius: 0.6, height: 2.0, seat: [0, 1.55, -0.15], ability: 'charge', abilityCd: 2, wild: true,
  buildMesh: strutMesh(0xc89a50, 0xf6e0c0, 0x40c0ff, false) });

// ------------------------------------------------------------------ craft
const fighter = defineCraft({ id: 'travel_comet_dart', label: 'Comet Dart', tier: 1, tags: ['space', 'starfighter', 'jet', 'fly'], model: 'fighter',
  description: 'Starfighter: W/S pitch, A/D turn, jump boost, crouch brake, attack fires twin lasers',
  speed: { min: 8, cruise: 20, boost: 34 }, turn: { yaw: 1.7, pitch: 1.4 }, hull: 6, radius: 1.3, height: 1.1, seat: [0, 0.55, -0.2],
  weapons: [{ projectile: 'travel_laser_bolt', rate: 8, mounts: [[-0.8, 0.45, 0.8], [0.8, 0.45, 0.8]] }],
  buildMesh: (kit) => craftModel(kit, 'fighter', { color: 0xf2f4fa, accent: 0xff6a2a, glass: 0x6fe8ff, dark: 0x2a3550, glow: 0x6ff6ff }) });
const heli = defineCraft({ id: 'travel_whirlybee', label: 'Whirlybee', tier: 0, tags: ['helicopter', 'chopper', 'fly'], model: 'heli',
  description: 'Helicopter: W/S fly forward/back, A/D turn, jump climbs, crouch descends, attack fires pea shells',
  speed: { min: 0, cruise: 12, boost: 16 }, turn: { yaw: 2.0, pitch: 1 }, hull: 5, radius: 1.1, height: 1.4, seat: [0, 0.35, 0.1], climb: 7,
  weapons: [{ projectile: 'travel_pea_shell', rate: 4, mounts: [[0, 0.1, 1.1]] }],
  buildMesh: (kit) => {
    const g = craftModel(kit, 'heli', { color: 0xffd23f, accent: 0x2a2a3a, glass: 0x9fe8ff, dark: 0x2a2a3a });
    const vis = g.getObjectByName('vis');
    for (let i = 0; i < 3; i++) { const st = kit.cyl(0.78, 0.78, 0.12, 0x2a2a3a, 18); st.scale.z = 1.25; st.position.set(0, 0.25 + i * 0.32, -0.15); vis.add(st); }
    for (const sx of [-1, 1]) { const w = kit.sphere(0.32, 0xffffff, { transparent: true, opacity: 0.7 }); w.scale.set(0.4, 1, 1.4); w.position.set(sx * 0.6, 1.05, -0.35); vis.add(w); }
    return g;
  } });
const biplane = defineCraft({ id: 'travel_puddlejumper', label: 'Puddlejumper', tier: 0, tags: ['plane', 'biplane', 'fly'], model: 'plane',
  description: 'Biplane: taxi, jump to throttle up and take off, W/S pitch, A/D turn, attack fires pea shells',
  speed: { min: 6, cruise: 15, boost: 24 }, turn: { yaw: 1.5, pitch: 1.2 }, hull: 5, radius: 1.2, height: 1.3, seat: [0, 0.7, -0.35],
  weapons: [{ projectile: 'travel_pea_shell', rate: 6, mounts: [[-0.5, 0.75, 1.1], [0.5, 0.75, 1.1]] }],
  buildMesh: (kit) => craftModel(kit, 'plane', { color: 0xe84a4a, accent: 0xfff2d0, dark: 0x3a2a20 }) });
const balloon = defineCraft({ id: 'travel_driftbloom', label: 'Driftbloom', tier: 0, tags: ['balloon', 'hot air', 'float'], model: 'balloon',
  description: 'Hot-air balloon: jump fires the burner to rise, W/S drift, attack drops sandbags',
  speed: { min: 0, cruise: 4.5, boost: 5 }, turn: { yaw: 1.0, pitch: 0.5 }, hull: 4, radius: 1.2, height: 1.0, seat: [0, 0.15, 0], protectsPlayer: false,
  weapons: [{ projectile: 'travel_sandbag', rate: 1.4, mounts: [[0, 0, 0.7]] }],
  buildMesh: (kit) => {
    const g = craftModel(kit, 'balloon', { color: 0xff8ab8, accent: 0xffe070, dark: 0x6a4a2a });
    const vis = g.getObjectByName('vis');
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.26; const s = kit.sphere(0.32, i % 2 ? 0xffe070 : 0x8ad8ff); s.position.set(Math.sin(a) * 1.55, 1.95, Math.cos(a) * 1.55); vis.add(s); }
    return g;
  } });
const saucer = defineCraft({ id: 'travel_wobble_saucer', label: 'Wobble Saucer', tier: 2, tags: ['ufo', 'saucer', 'space', 'hover', 'fly'], model: 'hover',
  description: 'Flying saucer: W/S glide, A/D turn, jump rises, crouch sinks, attack fires zap rings',
  speed: { min: 0, cruise: 14, boost: 20 }, turn: { yaw: 2.6, pitch: 1 }, hull: 6, radius: 1.3, height: 1.0, seat: [0, 0.3, 0], climb: 8,
  weapons: [{ projectile: 'travel_saucer_zap', rate: 5, mounts: [[0, 0.2, 1.3]] }],
  buildMesh: (kit) => {
    const g = craftModel(kit, 'hover', { color: 0xb8c2d8, accent: 0x7dff6a, glass: 0xc8f8ff, glow: 0x7dff6a, r: 1.1 });
    const vis = g.getObjectByName('vis');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const l = kit.sphere(0.1, kit.glow(i % 2 ? 0x7dff6a : 0xff6ad5)); l.position.set(Math.sin(a) * 1.25, 0.28, Math.cos(a) * 1.25); vis.add(l); }
    const ant = kit.cyl(0.03, 0.03, 0.5, 0x5a6070, 5); ant.position.set(0, 0.95, -0.2); vis.add(ant); const bob = kit.sphere(0.08, kit.glow(0xff6ad5)); bob.position.set(0, 1.42, -0.2); vis.add(bob);
    return g;
  } });
const jetski = defineCraft({ id: 'travel_wave_zipper', label: 'Wave Zipper', tier: 0, tags: ['jetski', 'boat', 'water', 'sea'], model: 'hover', water: true,
  description: 'Jet-ski: rides on water (slow on land), jump hops, jump + forward boosts, attack squirts water',
  speed: { min: 0, cruise: 14, boost: 22 }, turn: { yaw: 2.4, pitch: 1 }, hull: 5, radius: 0.9, height: 0.8, seat: [0, 0.55, -0.25], protectsPlayer: false, hop: 9,
  weapons: [{ projectile: 'travel_water_squirt', rate: 6, mounts: [[0, 0.4, 1.0]] }],
  buildMesh: (kit) => {
    const vis = kit.group(); vis.name = 'vis';
    const hull = kit.roundedBox(0.9, 0.42, 2.1, 0.18, 0x2fb8e0); vis.add(hull);
    const nose = kit.wedge(0.9, 0.42, 0.6, 0x2fb8e0); nose.rotation.y = Math.PI; nose.position.set(0, 0, 1.3); vis.add(nose);
    const stripe = kit.roundedBox(0.94, 0.1, 1.9, 0.04, 0xffffff); stripe.position.set(0, 0.22, 0); vis.add(stripe);
    const seat = kit.roundedBox(0.5, 0.2, 0.9, 0.08, 0x2a2a3a); seat.position.set(0, 0.42, -0.25); vis.add(seat);
    const bar = kit.roundedBox(0.8, 0.08, 0.08, 0.03, 0x2a2a3a); bar.position.set(0, 0.85, 0.45); vis.add(bar);
    const post = kit.cyl(0.06, 0.06, 0.45, 0x2a2a3a, 6); post.position.set(0, 0.42, 0.45); vis.add(post);
    const jet = kit.cyl(0.14, 0.18, 0.2, kit.glow(0x9ff0ff), 10); jet.rotation.x = -Math.PI / 2; jet.position.set(0, 0.12, -1.05); jet.name = 'thrust'; vis.add(jet);
    return kit.group(vis);
  } });
const broom = defineCraft({ id: 'travel_twig_broom', label: 'Twig Broom', tier: 1, tags: ['broom', 'broomstick', 'fly', 'magic'], model: 'broom',
  description: 'Broomstick: W/S fly, A/D swoop, jump climbs (jump + forward boosts), crouch dives',
  speed: { min: 0, cruise: 13, boost: 21 }, turn: { yaw: 2.4, pitch: 1 }, hull: 3, radius: 0.7, height: 0.9, seat: [0, 0.3, -0.5], protectsPlayer: false, climb: 8,
  buildMesh: (kit) => craftModel(kit, 'broom', { accent: 0xb06aff }) });


// ------------------------------------------------------------------ more travel content (wave 2b)
const drake = defineMount({ id: 'travel_glimmer_drake', label: 'Glimmer Drake', tier: 2, tags: ['dragon', 'drake', 'fly', 'flap', 'glide'], description: 'Little dragon: 4 wing flaps, hold jump to glide, attack to snap',
  gait: { walk: 5, run: 12, accel: 28, turn: 6 }, jump: { vel: 13, airJumps: 0, flap: 4, glide: true }, swim: 'surface', radius: 0.75, height: 1.5, seat: [0, 1.35, -0.1], ability: 'bite', biteDamage: 2, glideFall: 1.8, flapVel: 12.5,
  buildMesh: (kit) => {
    const r = buildQuadruped(kit, { len: 1.6, wid: 0.62, hgt: 0.62, legH: 0.6, legR: 0.11, color: 0x3fc89a, belly: 0xf4e08a, dark: 0x1f7a5a,
      head: { r: 0.3, y: 1.3, z: 0.05, horn: 0xfff2c0, snoutColor: 0x5ad8aa }, tail: { len: 1.0, r: 0.16, color: 0x2fa87a, angle: 2.2 }, saddle: 0xd04a8a });
    const body = r.getObjectByName('body');
    buildWings(kit, body, { span: 1.1, chord: 0.75, color: 0x2fa87a, tip: 0xf4e08a, x: 0.32, y: 0.32, z: 0.05 });
    for (let i = 0; i < 4; i++) { const sp = kit.cone(0.08, 0.22, 0xf4e08a, 5); sp.position.set(0, 0.38, 0.45 - i * 0.3); body.add(sp); }
    return r;
  } });
const beetle = defineMount({ id: 'travel_stomp_beetle', label: 'Stomp Beetle', tier: 2, tags: ['beetle', 'bug', 'heavy', 'stomp'], description: 'Huge armoured beetle: slow and sturdy, protects its rider; attack = ground-shaking stomp (in the air: slam)',
  gait: { walk: 3.5, run: 8, accel: 18, turn: 4, sprint: 1.3 }, jump: { vel: 11, airJumps: 0 }, swim: 'none', radius: 1.1, height: 1.5, seat: [0, 1.45, -0.2], ability: 'stomp', stompRadius: 4, protectsPlayer: true, riderPose: 'sit',
  buildMesh: (kit) => {
    const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.55; root.add(body);
    const shell = kit.sphere(1.0, 0x6a3ad0); shell.scale.set(0.95, 0.6, 1.2); shell.position.y = 0.2; body.add(shell);
    const seam = kit.box(0.05, 0.62, 2.3, 0x2a1a5a); seam.position.y = 0.32; body.add(seam);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const d = kit.sphere(0.13, 0xffd23f); d.position.set(sx * 0.5, 0.7 - i * 0.05, 0.5 - i * 0.5); body.add(d); }
    const head = kit.group(); head.name = 'head'; head.position.set(0, 0.15, 1.15); body.add(head);
    const hd = kit.sphere(0.4, 0x2a1a5a); hd.scale.set(1.1, 0.8, 0.9); head.add(hd);
    const horn = kit.cone(0.12, 0.7, 0x2a1a5a, 6); horn.position.set(0, 0.35, 0.3); horn.rotation.x = 0.7; head.add(horn);
    const e = kit.eyes(0.1, 0.16); e.position.set(0, 0.12, 0.33); head.add(e);
    const legs = [['legFL', -1, 0.6], ['legFR', 1, 0.6], ['legBL', -1, -0.6], ['legBR', 1, -0.6]];
    for (const [nm, sx, z] of legs) root.add(legPivot(kit, nm, sx * 0.75, 0.6, z, 0.12, 0x2a1a5a, 0x1a1040));
    const seat = kit.roundedBox(0.7, 0.12, 0.6, 0.05, 0xff8a3a); seat.position.set(0, 0.8, -0.2); body.add(seat);
    return root;
  } });
const glider = defineCraft({ id: 'travel_paper_glider', riderPose: 'stand', label: 'Paper Glider', tier: 0, tags: ['plane', 'glider', 'paper', 'fly'], model: 'plane', protectsPlayer: false,
  description: 'Giant paper plane: slow, floaty and forgiving. W/S pitch, A/D turn, jump = gust boost',
  speed: { min: 5, cruise: 10, boost: 16 }, turn: { yaw: 1.9, pitch: 1.3 }, hull: 2, radius: 1.2, height: 0.8, seat: [0, 0.35, -0.2], fuelDrain: 30,
  buildMesh: (kit) => {
    const vis = kit.group(); vis.name = 'vis';
    for (const sx of [-1, 1]) {
      const w = kit.box(1.0, 0.04, 2.3, 0xfaf6ea); w.position.set(sx * 0.62, 0.34, -0.35); w.rotation.set(0, -sx * 0.42, sx * -0.12); vis.add(w);
      const tip = kit.box(0.08, 0.22, 0.9, 0x5ab0ff); tip.position.set(sx * 1.05, 0.42, -1.2); tip.rotation.y = -sx * 0.42; vis.add(tip);
      const k = kit.box(0.04, 0.3, 2.4, 0xe8e2d0); k.position.set(sx * 0.07, 0.2, -0.2); k.rotation.y = sx * 0.04; vis.add(k);
    }
    const nose = kit.cone(0.12, 0.5, 0xfaf6ea, 4); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.3, 1.1); vis.add(nose);
    
    return kit.group(vis);
  } });
const rocketPod = defineCraft({ id: 'travel_rocket_pod', label: 'Rocket Pod', tier: 2, tags: ['space', 'rocket', 'jet', 'fly', 'fast'], model: 'fighter',
  description: 'Stubby one-seat rocket: very fast boost, triple blaster, tight turns',
  speed: { min: 10, cruise: 22, boost: 40 }, turn: { yaw: 2.1, pitch: 1.6 }, hull: 5, radius: 1.1, height: 1.1, seat: [0, 0.55, -0.1], fuelDrain: 30,
  weapons: [{ projectile: 'travel_laser_bolt', rate: 9, mounts: [[-0.6, 0.45, 0.9], [0, 0.8, 1.1], [0.6, 0.45, 0.9]] }],
  buildMesh: (kit) => craftModel(kit, 'fighter', { color: 0xffd23f, accent: 0xff4a6a, glass: 0x8ff0ff, dark: 0x30304a, glow: 0xffa040, r: 0.85 }) });

// ------------------------------------------------------------------ landing pad: refuels / repairs craft + checkpoint
class LandingPad extends Entity {
  constructor(part, ctx) { super(part, ctx); this.t = 0; this.lamps = []; this.object3D.traverse((o) => { if (o.name === 'padLamp') this.lamps.push(o); }); this.claimed = false; this._near = []; }
  update(dt, ctx) {
    this.t += dt;
    const on = (this.t * 2) % 1 < 0.5; for (let i = 0; i < this.lamps.length; i++) this.lamps[i].visible = ((i + (on ? 1 : 0)) % 2) === 0;
    const list = ctx.world.entitiesInRadius(this.pos, 2.6 * (this.scale.x || 1), (e) => e.isCraft && e.downT <= 0);
    for (const c of list) {
      if (c.pos.y > this.pos.y + 2.2 || Math.hypot(c.body.vel.x, c.body.vel.z) > 6) continue;
      const fixed = c.refuel?.(dt, this);
      if (fixed && Math.random() < dt * 8) ctx.particles?.burst('sparkle', c.pos.clone().setY(c.pos.y + 1), { count: 1 });
      if (c.ridden && !this.claimed) {
        this.claimed = true;
        try { ctx.game?.setCheckpoint?.(this.pos.clone().setY(this.pos.y + 0.4), this.yaw); ctx.audio?.play('checkpoint', { pos: this.pos }); ctx.particles?.burst('confetti', this.pos.clone().setY(this.pos.y + 1), { count: 20 }); ctx.game?.toast?.('Landing pad: refuel + checkpoint'); } catch (e) {}
      }
    }
  }
}
const landingPad = {
  id: 'travel_landing_pad', category: 'vehicles', label: 'Landing Pad', tier: 0, tags: ['pad', 'helipad', 'refuel', 'checkpoint', 'flying'],
  description: 'Land a flying craft here to repair and refuel it; also a checkpoint', size: [5, 0.4, 5], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    const base = kit.cyl(2.5, 2.6, 0.3, 0x4a5262, 32); g.add(base);
    const top = kit.cyl(2.3, 2.3, 0.04, 0x353b48, 32); top.position.y = 0.3; g.add(top);
    const ring = kit.torus(1.7, 0.07, 0xffd23f); ring.rotation.x = Math.PI / 2; ring.position.y = 0.28; g.add(ring);
    for (const [w, d, x, z] of [[0.24, 1.6, -0.55, 0], [0.24, 1.6, 0.55, 0], [1.1, 0.24, 0, 0]]) { const b = kit.box(w, 0.03, d, 0xffffff); b.position.set(x, 0.34, z); g.add(b); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const l = kit.sphere(0.11, kit.glow(i % 2 ? 0x6ff6ff : 0xff7a2a)); l.position.set(Math.sin(a) * 2.35, 0.28, Math.cos(a) * 2.35); l.name = 'padLamp'; l.castShadow = false; g.add(l); }
    return g;
  },
  colliders: () => [box(5, 0.34, 5)],
  create: (part, ctx) => new LandingPad(part, ctx),
};
// hitching post: decor that teaches the whistle (Whistle / pad R3 / CALL)
const hitchPost = {
  id: 'travel_hitching_post', category: 'mounts', label: 'Hitching Post', tier: 0, tags: ['whistle', 'stable', 'post', 'sign'],
  description: 'Stable post sign: press Whistle (pad R3 / touch CALL) to whistle for the last mount you rode', size: [1.6, 1.6, 0.4], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (const x of [-0.65, 0.65]) { const p = kit.cyl(0.08, 0.1, 1.3, 0x8a5a2a, 8); p.position.x = x; g.add(p); }
    const rail = kit.roundedBox(1.5, 0.14, 0.14, 0.04, 0xa06a32); rail.position.y = 0.95; g.add(rail);
    const sign = kit.roundedBox(0.8, 0.45, 0.08, 0.04, 0xf2e0b0); sign.position.set(0, 1.25, 0.05); g.add(sign);
    const shoe = kit.torus(0.13, 0.04, 0xb8c0cc); shoe.position.set(0, 1.12, 0.12); g.add(shoe);
    return g;
  },
  colliders: () => [box(1.5, 1.1, 0.3)],
};

export default [laser, pea, sandbag, zap, squirt, trotter, wildTrotter, gustwing, bounder, shellback, dusklope, zoomstrut, wildStrut,
  fighter, heli, biplane, balloon, saucer, jetski, broom, drake, beetle, glider, rocketPod, landingPad, hitchPost].filter(Boolean);
