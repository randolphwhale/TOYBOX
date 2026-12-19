// crumb rides & friends: mounts (Wind-up Mouse, Butter-Dish Sled, Sugar Ant, Teacup Paddler), craft (Soap Bubble,
// Cupcake-Case Copter, Saucer Hover), props (Gumball, Egg, Sugar Crate, Cherry Bomb, Meatball), NPCs (Nana Nibbles,
// Sir Sprinkleton, Pip Pepperpot) and costumes (Pastry Chef, Jam Knight, Butter Pat Hoodie).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume, defineProp } from '../../systems/api.js';
import { defineNPC } from '../../systems/npc.js';
import { K, C, ball, cylC, coneC, butterPat, chefHat, sugarCube, cookie, emis, glass, sprinkles, spoonMesh } from './models.js';
import { legPivot } from '../../systems/mounts.js';

const FR = 'crumb';
const fwdOf = (m) => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
const local = (m, x, y, z) => { const s = Math.sin(m.yaw), c = Math.cos(m.yaw); return new THREE.Vector3(m.pos.x + x * c + z * s, m.pos.y + y, m.pos.z - x * s + z * c); };
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };
const melee = (m, ctx, range, arc, dmg, kind = 'blunt', knock = 8) => { try { return ctx.combat?.meleeArc?.(local(m, 0, 0.6, 0.6), m.yaw, { range, arcDeg: arc, height: 2, hit: { kind, damage: dmg, knock }, owner: ctx.player }) || []; } catch (e) { return []; } };
const fire = (ctx, id, from, dir) => { try { const e = ctx.combat?.fire?.(id, { from, dir, owner: ctx.player }); const m = ctx.player?.mounted; if (e && m && !e.spawner) e.spawner = m; return e; } catch (e) { return null; } };

// ---------------------------------------------------------------- mounts
export const windupMouse = defineMount({
  id: 'crumb_windup_mouse', franchise: FR, label: 'Wind-up Mouse', gait: { walk: 6, run: 15, accel: 40, turn: 7 }, jump: { vel: 14, airJumps: 1 }, swim: 'none', radius: 0.6, height: 1.0, tier: 0,
  tags: ['mouse', 'clockwork', 'fast', 'toy'], description: 'A clockwork tin mouse: zippy, double-jumps, and attack = wind-up DASH that bowls foes over',
  ability(m, ctx) { const f = fwdOf(m); m.body.vel.x = f.x * 20; m.body.vel.z = f.z * 20; melee(m, ctx, 2.2, 120, 2, 'blunt', 12); sfx(ctx, 'whoosh'); fx(ctx, 'dust', m.pos.clone(), { count: 10 }); return 1.0; },
  buildMesh: (kit) => {
    const F = K(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.3; root.add(body);
    const b = kit.blob(0.55, C.steel, undefined, 0.9, 0.75, 1.4); body.add(b); const ear = (s) => { const e = kit.cyl(0.25, 0.25, 0.05, C.pink, 14); e.rotation.x = Math.PI / 2; e.position.set(s * 0.28, 0.85, 0.5); return e; }; body.add(ear(-1), ear(1));
    const nose = kit.sphere(0.08, C.jam); nose.position.set(0, 0.35, 0.95); body.add(nose); const e = F.eyes('button'); e.position.set(0, 0.55, 0.72); e.scale.setScalar(0.8); body.add(e);
    const key = kit.group(); key.name = 'tail'; key.position.set(0, 0.6, -0.65); body.add(key); const shaft = kit.cyl(0.04, 0.04, 0.3, C.butterDark, 6); shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.15; key.add(shaft); for (const s of [-1, 1]) { const loop = kit.torus(0.12, 0.04, C.butterDark); loop.position.set(s * 0.15, -0.1, -0.32); key.add(loop); }
    for (const [n, x, z] of [['legFL', -0.3, 0.4], ['legFR', 0.3, 0.4], ['legBL', -0.3, -0.4], ['legBR', 0.3, -0.4]]) root.add(legPivot(kit, n, x, 0.3, z, 0.08, C.steelDark, C.black));
    const saddle = F.panel(0.5, 0.1, 0.5, C.jam, 0.04); saddle.position.set(0, 0.68, -0.05); body.add(saddle); return root;
  },
});
export const butterSled = defineMount({
  id: 'crumb_butter_sled', franchise: FR, label: 'Butter-Dish Sled', gait: { walk: 7, run: 17, accel: 12, turn: 3.5 }, jump: { vel: 11 }, swim: 'surface', swimSpeed: 1.2, radius: 0.8, height: 0.6, tier: 1, riderPose: 'sit',
  tags: ['sled', 'slide', 'butter', 'fast', 'slippery'], description: 'A porcelain butter dish greased up as a sled: slow to steer but SUPER slippery-fast, floats on dishwater. Attack = butter boost',
  ability(m, ctx) { const f = fwdOf(m); m.body.vel.x += f.x * 12; m.body.vel.z += f.z * 12; sfx(ctx, 'whoosh', { pitch: 0.8 }); fx(ctx, 'splash', m.pos.clone(), { count: 10, color: C.butter }); return 1.5; },
  buildMesh: (kit) => { const F = K(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body); const dish = F.panel(1.4, 0.25, 2.0, C.porcelain, 0.12); body.add(dish); const band = kit.box(1.42, 0.06, 2.02, C.china); band.position.y = 0.15; body.add(band);
    const b = butterPat(kit, 0.8, 0.35, 0.6); b.position.set(0, 0.25, 0.6); body.add(b); for (const s of [-1, 1]) { const run = kit.box(0.08, 0.08, 2.2, C.steel); run.position.set(s * 0.6, -0.05, 0); body.add(run); } const tip = kit.cyl(0.08, 0.08, 1.3, C.steel, 8); tip.rotation.z = Math.PI / 2; tip.position.set(0, 0.1, 1.1); body.add(tip); return root; },
});
export const sugarAnt = defineMount({
  id: 'crumb_sugar_ant', franchise: FR, label: 'Sugar Ant', gait: { walk: 4, run: 10, accel: 30, turn: 6 }, jump: { vel: 17, airJumps: 1 }, swim: 'none', radius: 0.7, height: 1.0, tier: 1,
  tags: ['ant', 'bug', 'jumper', 'strong'], description: 'A friendly giant ant carrying a sugar cube: huge leaps. Attack = pincer CHOMP',
  ability: 'bite',
  buildMesh: (kit) => { const F = K(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.55; root.add(body); const red = 0x8a2a1a;
    const abd = kit.blob(0.42, red, undefined, 1, 0.85, 1.3); abd.position.z = -0.6; body.add(abd); const th = kit.blob(0.25, red, undefined, 1, 0.9, 1.2); body.add(th); const head = kit.group(); head.name = 'head'; head.position.set(0, 0.15, 0.45); body.add(head); head.add(kit.blob(0.28, red)); const e = F.eyes('round'); e.scale.setScalar(0.6); e.position.set(0, 0.32, 0.22); head.add(e);
    for (const s of [-1, 1]) { const an = kit.cyl(0.02, 0.02, 0.5, red, 4); an.position.set(s * 0.12, 0.45, 0.1); an.rotation.set(0.6, 0, s * 0.4); head.add(an); }
    const cube = sugarCube(kit, 0.45); cube.position.set(0, 0.25, -0.15); body.add(cube);
    for (const [n, x, z] of [['legFL', -0.25, 0.2], ['legFR', 0.25, 0.2], ['legBL', -0.25, -0.25], ['legBR', 0.25, -0.25]]) root.add(legPivot(kit, n, x * 1.6, 0.55, z, 0.05, red)); return root; },
});
export const teacupPaddler = defineMount({
  id: 'crumb_teacup_paddler', franchise: FR, label: 'Teacup Paddler', gait: { walk: 2, run: 4, accel: 10, turn: 3 }, jump: { vel: 8 }, swim: 'surface', swimSpeed: 2.8, radius: 0.9, height: 1.0, tier: 1, riderPose: 'sit', seat: [0, 0.5, 0],
  tags: ['boat', 'teacup', 'water', 'paddle'], description: 'Paddle across the sink sea in a teacup with a teaspoon oar: wobbly on land, swift on water. Attack = splash spray',
  ability(m, ctx) { const f = fwdOf(m); for (const a of [-0.3, 0, 0.3]) fire(ctx, 'crumb_jam_blob', local(m, 0, 0.8, 0.9), new THREE.Vector3(f.x * Math.cos(a) + f.z * Math.sin(a), 0.15, f.z * Math.cos(a) - f.x * Math.sin(a))); sfx(ctx, 'splash'); return 0.8; },
  buildMesh: (kit) => { const F = K(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body); const cup = kit.cyl(0.85, 0.6, 0.9, C.porcelain, 20); cup.position.y = -0.2; body.add(cup); const band = kit.cyl(0.86, 0.86, 0.12, C.jam, 20); band.position.y = 0.5; body.add(band);
    const h = kit.torus(0.3, 0.08, C.porcelain); h.rotation.y = Math.PI / 2; h.position.set(0, 0.05, -0.9); body.add(h); const tea = kit.cyl(0.75, 0.75, 0.04, C.tea, 18); tea.position.y = 0.55; body.add(tea); const oar = spoonMesh(kit, 1.6); oar.position.set(0.8, 0.5, 0); oar.rotation.z = -0.5; body.add(oar); return root; },
});

// ---------------------------------------------------------------- craft
export const soapBubble = defineCraft({
  id: 'crumb_soap_bubble', franchise: FR, label: 'Soap Bubble', model: 'balloon', speed: { min: 0, cruise: 5, boost: 8 }, turn: { yaw: 1.4, pitch: 1 }, hull: 2, radius: 1.1, height: 2.2, tier: 0,
  tags: ['bubble', 'float', 'balloon', 'soap'], description: 'Hop into a shimmering soap bubble and float over the kitchen (jump = rise, release = gently sink). Pops after 2 hits!',
  buildMesh: (kit) => { const vis = kit.group(); vis.name = 'vis'; const b = kit.sphere(1.1, kit.mat(0xd6f4ff, { transparent: true, opacity: 0.35, emissive: 0x6a5aff, emissiveIntensity: 0.15 })); b.castShadow = false; vis.add(b); const shine = kit.sphere(0.2, kit.glow(0xffffff, { opacity: 0.8 })); shine.position.set(-0.45, 1.65, 0.6); vis.add(shine);
    const swirl = kit.torus(1.0, 0.03, kit.mat(0xff9ec4, { transparent: true, opacity: 0.5 })); swirl.geometry.translate(0, -1.03, 0); swirl.position.y = 1.1; swirl.rotation.x = 1.2; vis.add(swirl); const flame = kit.group(); flame.name = 'flame'; flame.position.y = 0.2; vis.add(flame); const fizz = kit.sphere(0.12, kit.glow(0xffffff, { opacity: 0.6 })); flame.add(fizz); return kit.group(vis); },
});
export const cupcakeCopter = defineCraft({
  id: 'crumb_cupcake_copter', franchise: FR, label: 'Cupcake-Case Copter', model: 'heli', speed: { min: 0, cruise: 10, boost: 16 }, turn: { yaw: 2, pitch: 1.2 }, hull: 4, radius: 1, height: 1.4, tier: 2,
  tags: ['copter', 'heli', 'cupcake', 'flying'], weapons: [{ projectile: 'crumb_sprinkle', rate: 6, mounts: [[-0.4, 0.4, 0.9], [0.4, 0.4, 0.9]] }],
  description: 'A paper cupcake case with a paper-cocktail-umbrella rotor. Fires sprinkles!',
  buildMesh: (kit) => { const vis = kit.group(); vis.name = 'vis'; const cup = kit.cyl(0.8, 0.6, 0.8, C.pink, 14); vis.add(cup); for (let i = 0; i < 14; i++) { const r = kit.box(0.03, 0.8, 0.03, 0xff7fb0); const a = (i / 14) * Math.PI * 2; r.position.set(Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72); vis.add(r); }
    const seat = kit.cyl(0.6, 0.6, 0.1, C.cream, 14); seat.position.y = 0.55; vis.add(seat); const mast = kit.cyl(0.04, 0.04, 1.2, C.wood, 6); mast.position.y = 0.6; vis.add(mast);
    const rotor = kit.group(); rotor.name = 'rotor'; rotor.position.y = 1.8; vis.add(rotor); for (let i = 0; i < 6; i++) { const p = kit.box(0.9, 0.02, 0.45, i % 2 ? C.jam : C.butter); const a = (i / 6) * Math.PI * 2; p.position.set(Math.sin(a) * 0.45, -0.1 + i * 0.005, Math.cos(a) * 0.45); p.rotation.set(0.2, a, 0); rotor.add(p); } const tip = kit.sphere(0.07, C.mint); tip.position.y = 0.05; rotor.add(tip);
    const ch = kit.sphere(0.15, C.jam); ch.position.set(0.4, 0.75, -0.3); vis.add(ch); return kit.group(vis); },
});
export const saucerHover = defineCraft({
  id: 'crumb_saucer_hover', franchise: FR, label: 'Flying Saucer', model: 'hover', speed: { min: 0, cruise: 12, boost: 20 }, turn: { yaw: 2.2, pitch: 1 }, hull: 5, radius: 1.2, height: 1.0, tier: 2,
  tags: ['saucer', 'hover', 'ufo', 'porcelain'], weapons: [{ projectile: 'crumb_pea_p', rate: 5, mounts: [[0, 0.3, 1.2]] }],
  description: 'A literal flying saucer: china-blue porcelain hover-disc with a teacup cockpit. Fires peas!',
  buildMesh: (kit) => { const vis = kit.group(); vis.name = 'vis'; const d = kit.cyl(1.3, 0.9, 0.3, C.porcelain, 24); vis.add(d); const band = kit.torus(1.1, 0.05, C.china); band.geometry.translate(0, -1.15, 0); band.rotation.x = Math.PI / 2; band.position.y = 0.3; vis.add(band);
    const cup = kit.cyl(0.55, 0.42, 0.5, C.porcelain, 16); cup.position.y = 0.3; vis.add(cup); const glow = kit.cyl(0.6, 0.6, 0.05, kit.glow(0x8fe3c4, { opacity: 0.7 }), 16); glow.name = 'thrust'; glow.position.y = -0.03; vis.add(glow); return kit.group(vis); },
});

// ---------------------------------------------------------------- props
export const gumball = defineProp({ id: 'crumb_gumball', franchise: FR, label: 'Giant Gumball', radius: 0.45, mass: 0.8, bounce: 0.75, shape: 'ball', kickable: true, carry: 'overhead', category: 'sports', tags: ['ball', 'gumball', 'bouncy'],
  description: 'A super-bouncy gumball: kick it, throw it, bonk foes with it', buildMesh: (kit, part) => { const cs = [C.jam, C.mint, C.butter, C.pink, C.china]; const c = cs[Math.abs(Math.round((part?.pos?.[0] ?? 0) * 3 + (part?.pos?.[2] ?? 0))) % 5]; const g = kit.group(); const b = ball(kit, 0.45, kit.mat(c, { emissive: c, emissiveIntensity: 0.1 })); b.position.y = 0.45; g.add(b); const sh = kit.sphere(0.1, kit.glow(0xffffff, { opacity: 0.7 })); sh.position.set(-0.18, 0.7, 0.22); g.add(sh); const s = kit.group(g); s.name = 'spin'; return kit.group(s); } });
export const egg = defineProp({ id: 'crumb_egg', franchise: FR, label: 'Fresh Egg', radius: 0.4, height: 1.0, mass: 1.2, bounce: 0.1, shape: 'oval', kickable: false, carry: 'overhead', tags: ['egg', 'carry', 'fragile', 'deliver'], hit: { kind: 'blunt', damage: 2 },
  description: 'A big fragile egg: carry it (gently!) to where it is needed. Breaks on a hard landing and reappears at home',
  onImpact: (prop, info, ctx) => { if ((info?.speed ?? 0) > 9 && prop.breakAndRespawn) prop.breakAndRespawn(); else if ((info?.speed ?? 0) > 9) { try { ctx.particles?.burst('splash', prop.pos.clone(), { count: 14, color: C.butterDark }); ctx.audio?.play('crack', { pos: prop.pos }); prop.pos.copy(prop.home); prop.body.vel.set(0, 0, 0); } catch (e) {} } },
  buildMesh: (kit) => { const g = kit.group(); const e = kit.blob(0.4, C.cream, undefined, 1, 1.3, 1); g.add(e); const s = kit.group(g); s.name = 'spin'; return kit.group(s); } });
export const sugarCrate = defineProp({ id: 'crumb_sugar_crate', franchise: FR, label: 'Sugar Cube Crate', radius: 0.5, mass: 2, bounce: 0.15, shape: 'box', kickable: true, carry: 'overhead', tags: ['crate', 'box', 'sugar', 'stack'],
  description: 'A big sugar cube: stack it, stand on it, press coaster plates with it', buildMesh: (kit) => { const s = sugarCube(kit, 1); return kit.group(s); } });
export const cherryBomb = defineProp({ id: 'crumb_cherry_bomb', franchise: FR, label: 'Cherry Bomb', radius: 0.4, mass: 0.8, bounce: 0.4, shape: 'ball', kickable: true, carry: 'overhead', fuse: 3, hit: { kind: 'explosion', damage: 3 }, category: 'items', tags: ['bomb', 'cherry', 'explosive'],
  description: 'A fizzing glacé cherry bomb: pick it up to light the stalk, throw it before it POPS',
  buildMesh: (kit) => { const g = kit.group(); const b = ball(kit, 0.4, emis(kit, C.jam, 0.25)); b.position.y = 0.4; g.add(b); const st = kit.cyl(0.03, 0.03, 0.35, C.mintDark, 5); st.position.set(0, 0.8, 0); st.rotation.z = 0.3; g.add(st); const sp = kit.sphere(0.07, kit.glow(0xffc94a)); sp.position.set(-0.08, 1.12, 0); g.add(sp); const s = kit.group(g); s.name = 'spin'; return kit.group(s); } });
export const meatballProp = defineProp({ id: 'crumb_meatball_ball', franchise: FR, label: 'Rolling Meatball', radius: 0.55, mass: 3, bounce: 0.2, shape: 'ball', kickable: true, carry: 'overhead', category: 'items', hit: { kind: 'blunt', damage: 2 }, tags: ['ball', 'heavy', 'meatball', 'roll'],
  description: 'A heavy saucy meatball: roll it down slides, knock foes over, weigh down plates', buildMesh: (kit) => { const g = kit.group(); const b = ball(kit, 0.55, 0x8a4a2a); b.position.y = 0.55; g.add(b); for (let i = 0; i < 6; i++) { const k = ball(kit, 0.12, 0x6e3a20); const a = i * 1.05; k.position.set(Math.cos(a) * 0.5, 0.55 + Math.sin(i * 2.1) * 0.25, Math.sin(a) * 0.5); g.add(k); } const s = kit.group(g); s.name = 'spin'; return kit.group(s); } });

// ---------------------------------------------------------------- NPCs
export const nanaNibbles = defineNPC({ id: 'crumb_nana_nibbles', franchise: FR, label: 'Nana Nibbles', idle: 'tap', voice: { pitch: 1.4, rate: 1.1 }, height: 1.2,
  look: { fr: 'crumb', shape: 'round', h: 1.1, body: C.pink, legs: 0x7a5a5a, accent: C.jam, skin: 0xd8c8c0, hat: 'chef', extras: ['apron', 'ears_round', 'tail', 'nose_long'], apron: C.cream, hair: 0xeeeeee, prop: 'tray', tailC: 0xd8c8c0, noseC: C.pink },
  lines: 'Oh my crumbs, a visitor! Welcome to the Crumb Kingdom, dearie.|Everything up here is GIANT. Hobs heat things, freezers chill them.|Melt the butter for a slide, chill the jelly for a trampoline!|{Any tips?>>Light a hob with its knob and stand well back, dear.} {Thanks Nana!}',
  bark: 'Mind the hobs, dearie!', tags: ['baker', 'mouse', 'granny'], description: 'Nana Nibbles: a kindly mouse grandma baker who explains Heat & Chill. Give her a quest channel or wants.' });
export const sirSprinkleton = defineNPC({ id: 'crumb_sir_sprinkleton', franchise: FR, label: 'Sir Sprinkleton', idle: 'sway', voice: { pitch: 0.9, rate: 1 }, height: 1.5,
  look: { fr: 'crumb', shape: 'stout', body: C.mint, legs: C.mintDark, accent: C.butter, skin: 0xffe0f0, hat: 'helmet', hatC: C.steel, extras: ['cape', 'shoulder'], capeC: C.jam, prop: 'spear', hair: 0xff6fa8 },
  lines: 'Halt! Sir Sprinkleton, Knight of the Gumdrop Guard, at your service.|The Head Chef has gone ROGUE. His gloves rampage through the kitchen!|Bring me three Recipe Pages and I shall open the Cake Door.|{I will find them!>H>Splendid! Bravery is the finest sprinkle.} {Maybe later}',
  bark: 'For the Crumb Kingdom!', tags: ['knight', 'guard', 'quest'], description: 'Sir Sprinkleton: a gumdrop knight who hands out quests (default: switches channel H).' });
export const pipPepperpot = defineNPC({ id: 'crumb_pip_pepperpot', franchise: FR, label: 'Pip Pepperpot', idle: 'hop', voice: { pitch: 1.6, rate: 1.3 }, height: 1.0,
  look: { fr: 'crumb', shape: 'tall', h: 1.0, body: C.porcelain, legs: C.steelDark, accent: C.black, skin: C.porcelain, hat: 'cap', hatC: C.steel, extras: ['scarf'], scarfC: C.jam, hair: 0x2e2e2e },
  lines: 'Achoo! Oh, sorry. I am Pip, a pepper pot. Everyone sneezes near me.|Want to buy something? I sell the best kitchen gear around!|{Show me your wares>shop} {No thanks}',
  bark: 'Ah... ah... hello!', tags: ['shop', 'vendor', 'pepper'], description: 'Pip Pepperpot: a sneezy little shopkeeper (link a vendor stall id in Shop).' });

// ---------------------------------------------------------------- costumes
export const pastryChef = defineCostume({ id: 'crumb_pastry_chef', franchise: FR, label: 'Pastry Chef', colors: { body: C.porcelain, accent: C.jam, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const g = kit.group(); const h = chefHat(kit, 1.05); h.position.y = -0.05; g.add(h); return g; },
  back: (kit) => { const g = kit.group(); const s = spoonMesh(kit, 0.9, C.wood); s.rotation.x = -Math.PI / 2; s.rotation.z = 0.5; s.position.set(0.1, -0.4, -0.05); g.add(s); return g; } });
export const jamKnight = defineCostume({ id: 'crumb_jam_knight', franchise: FR, label: 'Jam Knight', colors: { body: C.jam, accent: C.steel, skin: 0xffd6a8 }, face: 'grin',
  hat: (kit) => { const g = kit.group(); const lid = kit.cyl(0.36, 0.36, 0.14, C.porcelain, 16); lid.position.y = -0.05; g.add(lid); for (let i = 0; i < 8; i += 2) { const sq = kit.box(0.2, 0.15, 0.2, C.jam); const a = (i / 8) * Math.PI * 2; sq.position.set(Math.sin(a) * 0.26, -0.05, Math.cos(a) * 0.26); g.add(sq); } const plume = kit.cone(0.08, 0.4, C.mint, 6); plume.position.y = 0.08; g.add(plume); return g; },
  back: (kit) => { const g = kit.group(); const c = cookie(kit, 0.32, 0.08); c.rotation.x = Math.PI / 2; c.position.set(0, -0.55, -0.12); g.add(c); return g; } });
export const butterHoodie = defineCostume({ id: 'crumb_butter_hoodie', franchise: FR, label: 'Butter Pat Hoodie', colors: { body: C.butter, accent: C.butterDark, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const g = kit.group(); const b = butterPat(kit, 0.7, 0.3, 0.6); b.position.y = -0.12; g.add(b); return g; },
  back: (kit) => { const g = kit.group(); const k = kit.box(0.5, 0.6, 0.12, C.porcelain); k.position.set(0, -0.6, -0.1); g.add(k); const band = kit.box(0.52, 0.08, 0.13, C.china); band.position.set(0, -0.45, -0.1); g.add(band); return g; } });

export const MOUNTS = [windupMouse, butterSled, sugarAnt, teacupPaddler, soapBubble, cupcakeCopter, saucerHover];
export const PROPS = [gumball, egg, sugarCrate, cherryBomb, meatballProp];
export const NPCS = [nanaNibbles, sirSprinkleton, pipPepperpot];
export const COSTUMES = [pastryChef, jamKnight, butterHoodie];
