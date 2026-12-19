// cloud mounts (defineMount), craft (defineCraft), costumes (defineCostume) and academy townsfolk (defineNPC).
// The walkable-deck Galleon Airship lives in mechs.js (it is a moving platform with a helm, not a seat).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { buildQuadruped, legPivot } from '../../systems/mounts.js';
import { defineNPC } from '../../systems/npc.js';
import { CK, C, puff, balloon, propeller, sail, hullMesh, goggles, cadetCap, tricorn, ball, cylC, coneC, torusC } from './models.js';

const FR = 'cloud';
const fwdOf = (m) => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
const local = (m, x, y, z) => { const c = Math.cos(m.yaw), s = Math.sin(m.yaw); return new THREE.Vector3(m.pos.x + x * c + z * s, m.pos.y + y, m.pos.z - x * s + z * c); };
const fire = (ctx, id, from, dir, owner) => { try { ctx.combat?.fire?.(id, { from, dir, owner }); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };

// ---------------------------------------------------------------- Sky Whale (slow, many flaps: a flying platform friend)
export const skyWhale = defineMount({
  id: 'cloud_sky_whale', franchise: FR, label: 'Sky Whale', gait: { walk: 3, run: 6.5, accel: 10, turn: 2.2 }, jump: { vel: 9, airJumps: 0, flap: 10, glide: true }, glideFall: 1.2, flapVel: 7, swim: 'surface', radius: 1.8, height: 2.6, tier: 3,
  tags: ['whale', 'flying', 'glide', 'big', 'gentle', 'sky'], seat: [0, 2.7, -0.3], riderPose: 'sit', description: 'A gentle cloud-whale the size of a cottage: slow, but flaps TEN times and glides forever (hold jump). Attack = blowhole spout that shoves foes away',
  ability(m, ctx) { fire(ctx, 'cloud_gust_ring', local(m, 0, 2.6, 2.2), fwdOf(m), ctx.player); fx(ctx, 'splash', local(m, 0, 3.1, 0.3), { count: 14 }); sfx(ctx, 'whoosh', { pitch: 0.4 }); return 1.0; },
  buildMesh: (kit) => {
    const F = CK(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 1.4; root.add(body);
    const b = kit.blob(1.3, F.m('skyDeep'), undefined, 1.15, 0.9, 2.0); b.position.y = -1.2; body.add(b); const belly = kit.blob(1.15, F.m('canvas'), undefined, 1.05, 0.6, 1.8); belly.position.y = -1.35; body.add(belly);
    for (let i = 0; i < 5; i++) { const gr = kit.box(1.6, 0.04, 0.08, F.m('cloudShade')); gr.position.set(0, -0.75, 0.6 - i * 0.3); body.add(gr); }
    const e = F.eyes('round'); e.scale.setScalar(1.3); e.position.set(0, 0.0, 2.1); body.add(e); for (const sx of [-1, 1]) { const ch = cylC(kit, 0.12, 0.12, 0.02, F.m('pink'), 10); ch.rotation.x = Math.PI / 2; ch.position.set(sx * 0.7, -0.35, 2.15); body.add(ch); }
    const sad = kit.roundedBox(1.1, 0.2, 1.0, 0.08, F.m('cadet')); sad.position.set(0, 1.1, -0.3); body.add(sad); const rug = kit.box(1.4, 0.05, 1.3, F.m('gold')); rug.position.set(0, 1.05, -0.3); body.add(rug);
    for (const sx of [-1, 1]) { const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(sx * 1.3, -0.3, 0.4); body.add(w); const fin = kit.blob(0.5, F.m('skyDeep'), undefined, 2.2, 0.25, 1); fin.position.x = sx * 0.9; w.add(fin); }
    const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, -0.3, -2.4); body.add(tail); const fl = kit.blob(0.5, F.m('skyDeep'), undefined, 2.4, 0.25, 0.9); fl.position.set(0, -0.2, -0.5); tail.add(fl);
    const c = puff(kit, 1.2, 0.5, 1.0); c.position.set(0.6, 0.9, 0.9); body.add(c);
    return root;
  },
});

// ---------------------------------------------------------------- Nimbus Ram (fluffy cloud sheep: double jump + glide)
export const nimbusRam = defineMount({
  id: 'cloud_nimbus_ram', franchise: FR, label: 'Nimbus Ram', gait: { walk: 5, run: 12, accel: 28, turn: 5.5 }, jump: { vel: 13, airJumps: 1, glide: true }, glideFall: 2.2, swim: 'none', radius: 0.8, height: 1.6, tier: 1, ability: 'charge', abilityCd: 1.6,
  tags: ['sheep', 'ram', 'cloud', 'ride', 'glide', 'charge'], seat: [0, 1.6, -0.15], description: 'A ram whose fleece is a living cumulus: double-jumps, floats down on its fluff (hold jump) and butts foes off decks (attack = charge)',
  buildMesh: (kit) => {
    const F = CK(kit); const root = buildQuadruped(kit, { len: 1.3, wid: 0.75, hgt: 0.7, legH: 0.8, legR: 0.08, color: 0xffffff, dark: 0x3a4658, belly: 0xdbe8f7, head: { r: 0.28, y: 1.1, z: 0.1, ears: true, snoutColor: 0x3a4658, earColor: 0x3a4658 }, tail: { len: 0.25, r: 0.1, color: 0xffffff }, saddle: 0xd8342c });
    const body = root.getObjectByName('body'); if (body) { const f = puff(kit, 1.3, 0.7, 1.7); f.position.y = 0.05; body.add(f); const head = root.getObjectByName('head');
      if (head) for (const sx of [-1, 1]) { const h = torusC(kit, 0.16, 0.06, F.m('copper'), undefined, 12, Math.PI * 1.4); h.position.set(sx * 0.25, 0.05, 0); h.rotation.y = sx * Math.PI / 2; head.add(h); } }
    return root;
  },
});

// ---------------------------------------------------------------- craft
export const cadetSkiff = defineCraft({
  id: 'cloud_cadet_skiff', franchise: FR, label: 'Cadet Skiff', model: 'hover', speed: { min: 0, cruise: 14, boost: 22 }, turn: { yaw: 2.6, pitch: 1.2 }, hull: 5, radius: 1.1, height: 1.2, seat: [0, 0.75, -0.5], tier: 0, climb: 8, accel: 22,
  tags: ['boat', 'skiff', 'airship', 'flying', 'nimble', 'academy'], description: 'The academy\'s nimble training skiff: a little balloon-lifted boat. Move to steer, jump to rise, crouch to sink, attack fires twin rivet guns. Rides Wind Lanes beautifully',
  weapons: [{ projectile: 'cloud_rivet', rate: 6, mounts: [[-0.5, 0.6, 1.4], [0.5, 0.6, 1.4]] }],
  buildMesh: (kit) => { const F = CK(kit); const vis = kit.group(); vis.name = 'vis';
    const h = hullMesh(kit, 3, 1.4, 0.6, { hull: 'woodLight', band: 'cadet' }); h.position.y = 0.0; vis.add(h);
    const b = balloon(kit, 0.9, 'cadet', 'canvas', 1.0); b.scale.set(0.9, 0.8, 1.6); b.position.y = 1.7; vis.add(b); for (const [x, z] of [[-0.5, -0.8], [0.5, -0.8], [-0.5, 0.8], [0.5, 0.8]]) { const r = kit.cyl(0.015, 0.015, 1.3, F.m('rope'), 4); r.position.set(x, 0.55, z); vis.add(r); }
    const pr = propeller(kit, 0.45, 3); pr.position.set(0, 0.35, -1.55); vis.add(pr); const th = kit.cyl(0.25, 0.2, 0.15, F.g('glow', 1), 10); th.name = 'thrust'; th.rotation.x = Math.PI / 2; th.position.set(0, 0.35, -1.45); vis.add(th);
    for (const sx of [-1, 1]) { const g = cylC(kit, 0.05, 0.05, 0.4, F.m('copper'), 6); g.rotation.x = Math.PI / 2; g.position.set(sx * 0.5, 0.6, 1.3); vis.add(g); const fin = kit.box(0.6, 0.04, 0.4, F.m('canvas')); fin.position.set(sx * 0.95, 0.35, -0.5); vis.add(fin); }
    return kit.group(vis); },
});
export const gyroKite = defineCraft({
  id: 'cloud_gyro_kite', franchise: FR, label: 'Gyro-Kite', model: 'heli', speed: { min: 0, cruise: 11, boost: 16 }, turn: { yaw: 2.0, pitch: 1.0 }, hull: 4, radius: 1.2, height: 1.4, seat: [0, 0.5, 0], riderPose: 'sit', tier: 1, climb: 7,
  tags: ['gyrocopter', 'kite', 'heli', 'flying', 'rotor'], description: 'A box-kite gyrocopter with a pedal rotor: hovers, strafes and climbs (jump) - perfect for picking off Anvilhead engines with its flare gun',
  weapons: [{ projectile: 'cloud_flare', rate: 2, mounts: [[0, 0.6, 1.2]] }],
  buildMesh: (kit) => { const F = CK(kit); const vis = kit.group(); vis.name = 'vis';
    const frame = kit.box(0.12, 0.12, 2.6, F.m('woodDark')); frame.position.set(0, 0.35, -0.3); vis.add(frame); const seat = F.panel(0.6, 0.2, 0.6, 'cadet', 0.05); seat.position.y = 0.3; vis.add(seat);
    for (const sx of [-1, 1]) { const sk = kit.box(0.06, 0.06, 1.6, F.m('copper')); sk.position.set(sx * 0.5, 0, 0); vis.add(sk); const st = kit.cyl(0.03, 0.03, 0.35, F.m('copper'), 4); st.position.set(sx * 0.5, 0, 0.4); vis.add(st); }
    const box1 = kit.group(); box1.position.set(0, 0.9, -1.6); vis.add(box1); for (const y of [0, 0.5]) for (const sx of [-1, 1]) { const s = kit.box(0.02, 0.3, 0.9, F.m(y ? 'cadet' : 'canvas')); s.position.set(sx * 0.35, y, 0); box1.add(s); const t = kit.box(0.7, 0.02, 0.9, F.m(y ? 'canvas' : 'cadet')); t.position.set(0, y + (sx > 0 ? 0.3 : 0), 0); box1.add(t); }
    const mast = kit.cyl(0.04, 0.04, 1.3, F.m('copper'), 6); mast.position.y = 0.4; vis.add(mast);
    const rotor = kit.group(); rotor.name = 'rotor'; rotor.position.y = 1.75; vis.add(rotor); for (let i = 0; i < 3; i++) { const bl = kit.box(2.6, 0.03, 0.2, F.m(i ? 'woodLight' : 'cadet')); bl.geometry.translate(1.3, 0, 0); bl.rotation.y = (i / 3) * Math.PI * 2; rotor.add(bl); }
    const pr = propeller(kit, 0.4, 2); pr.position.set(0, 0.45, 1.05); vis.add(pr); return kit.group(vis); },
});
export const stormCutter = defineCraft({
  id: 'cloud_storm_cutter', franchise: FR, label: 'Storm Cutter', model: 'plane', speed: { min: 7, cruise: 17, boost: 27 }, turn: { yaw: 1.9, pitch: 1.3 }, hull: 5, radius: 1.3, height: 1.0, tier: 2, riderPose: 'pilot',
  tags: ['plane', 'glider', 'flying', 'fast', 'corsair'], description: 'A captured Gale Corsair glider-plane with a lightning-coil nose gun: fast, swoopy, stalls if you slow down',
  weapons: [{ projectile: 'cloud_spark_bolt', rate: 2.5, mounts: [[0, 0.5, 1.6]] }],
  buildMesh: (kit) => { const F = CK(kit); const vis = kit.group(); vis.name = 'vis';
    const fus = kit.blob(0.35, F.m('stormDark'), undefined, 1, 0.9, 4.2); fus.position.y = 0.2; vis.add(fus); const nose = coneC(kit, 0.25, 0.6, F.m('copper'), 8); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.5, 1.7); vis.add(nose);
    for (const sx of [-1, 1]) { const w = kit.box(1.9, 0.06, 0.8, F.m('canvas')); w.position.set(sx * 1.1, 0.55, 0.1); w.rotation.z = sx * 0.08; vis.add(w); const st = kit.box(1.9, 0.07, 0.18, F.m('cadetDark')); st.position.set(sx * 1.1, 0.56, 0.45); st.rotation.z = sx * 0.08; vis.add(st); }
    const tail = kit.box(0.06, 0.6, 0.5, F.m('stormDark')); tail.position.set(0, 0.6, -1.4); vis.add(tail); const tw = kit.box(1.0, 0.05, 0.35, F.m('canvas')); tw.position.set(0, 0.5, -1.4); vis.add(tw);
    const coil = torusC(kit, 0.18, 0.04, F.g('bolt', 0.8), undefined, 12); coil.position.set(0, 0.5, 1.45); vis.add(coil); const pr = propeller(kit, 0.4, 2); pr.position.set(0, 0.5, -1.75); vis.add(pr); return kit.group(vis); },
});
export const MOUNTS = [skyWhale, nimbusRam, cadetSkiff, gyroKite, stormCutter];

// ---------------------------------------------------------------- costumes
export const cadetUniform = defineCostume({
  id: 'cloud_cadet_uniform', franchise: FR, label: 'Academy Cadet', colors: { body: 0x2a3a6a, accent: 0xd8342c, skin: 0xffd6a8 }, face: 'happy',
  hat: (kit) => { const g = kit.group(); const c = cadetCap(kit, 1.2); c.position.y = -0.04; g.add(c); const gg = goggles(kit, 0.28); gg.position.set(0, 0.12, 0); g.add(gg); return g; },
  back: (kit) => { const F = CK(kit); const g = kit.group(); for (const sx of [-1, 1]) { const w = kit.box(0.5, 0.03, 0.26, F.m('canvas')); w.position.set(sx * 0.32, -0.45, -0.05); w.rotation.z = sx * 0.35; g.add(w); const s = kit.box(0.5, 0.035, 0.07, F.m('cadet')); s.position.set(sx * 0.32, -0.44, 0.05); s.rotation.z = sx * 0.35; g.add(s); } return g; },
});
export const corsairCaptain = defineCostume({
  id: 'cloud_corsair_captain', franchise: FR, label: 'Gale Corsair Captain', colors: { body: 0x5a6678, accent: 0xf2c14e, skin: 0xf2c49a }, face: 'grin',
  hat: (kit) => { const F = CK(kit); const g = kit.group(); const t = tricorn(kit, 1.25, 'stormDark'); t.position.y = -0.05; g.add(t); const f = kit.box(0.04, 0.45, 0.14, F.m('cadet')); f.position.set(0.28, 0.25, -0.05); f.rotation.z = -0.4; g.add(f); return g; },
  back: (kit) => { const F = CK(kit); const g = kit.group(); const c = kit.box(0.66, 0.95, 0.04, F.m('cadetDark')); c.position.y = -0.95; c.rotation.x = 0.1; g.add(c); const t = kit.box(0.68, 0.06, 0.06, F.m('gold')); t.position.y = -0.04; g.add(t); return g; },
});
export const stormChaser = defineCostume({
  id: 'cloud_storm_chaser', franchise: FR, label: 'Storm Chaser', colors: { body: 0xf2c14e, accent: 0x3a4658, skin: 0xe0b080 }, face: 'happy',
  hat: (kit) => { const F = CK(kit); const g = kit.group(); const h = kit.blob(0.3, F.m('gold'), undefined, 1.05, 0.75, 1.1); h.position.y = -0.12; g.add(h); const brim = kit.cyl(0.36, 0.4, 0.04, F.m('gold'), 16); brim.position.set(0, -0.1, -0.05); g.add(brim); const rod = kit.cyl(0.015, 0.02, 0.5, F.m('copper'), 5); rod.position.y = 0.05; g.add(rod); const tip = ball(kit, 0.05, F.g('bolt', 1)); tip.position.y = 0.58; g.add(tip); return g; },
  back: (kit) => { const F = CK(kit); const g = kit.group(); const tank = kit.cyl(0.14, 0.14, 0.5, F.m('copper'), 10); tank.position.set(0, -0.75, -0.06); g.add(tank); const coil = torusC(kit, 0.16, 0.03, F.g('bolt', 0.8), undefined, 12); coil.rotation.x = Math.PI / 2; coil.position.set(0, -0.35, -0.06); g.add(coil); return g; },
});
export const COSTUMES = [cadetUniform, corsairCaptain, stormChaser];

// ---------------------------------------------------------------- townsfolk
export const wingmaster = defineNPC({
  id: 'cloud_npc_wingmaster', franchise: FR, label: 'Wingmaster Halloway', idle: 'sway', voice: { pitch: 0.8, rate: 0.95 }, tier: 0, tags: ['teacher', 'guide', 'academy', 'cloud'],
  look: { shape: 'tall', body: 0x2a3a6a, legs: 0xf6f2e6, accent: 0xd8342c, sleeves: 0x2a3a6a, hat: 'cap', hatC: 0xd8342c, hair: 0xe8e8e8, prop: 'flag', skin: 0xf2c49a, extras: ['mustache', 'goggles', 'belt'], beltC: 0xc87a3a },
  lines: 'Attention, cadet! Welcome to the Cloudcastle Academy.|See those shimmering ribbons? WIND LANES. Step in and the trade winds carry you. Glide into one for extra speed!|Turn a Wind Vane and every lane on its channel bends. Raise a Storm Sail to block a current. {How do I reverse a lane?>} {Dismissed!}|Strike a Spark Coil, cadet. Sparkwire flips any lane wired to its channel. Now - the Gale Corsairs await. Fly well!',
  bark: 'Eyes on the wind, cadet!', description: 'The academy\'s gruff, kindly flight instructor: explains Wind Lanes, vanes, sails and Spark Coils. Give him quests or lines.',
});
export const quartermistress = defineNPC({
  id: 'cloud_npc_quartermistress', franchise: FR, label: 'Quartermistress Pip', idle: 'bob', voice: { pitch: 1.25, rate: 1.15 }, tier: 0, tags: ['merchant', 'trader', 'shop', 'engineer', 'cloud'],
  look: { shape: 'round', body: 0xc87a3a, legs: 0x3a4658, accent: 0xf2c14e, hat: 'beanie', hatC: 0xd8342c, hair: 0x8a5a2e, prop: 'wrench', skin: 0xe0b080, extras: ['apron', 'goggles'] },
  lines: 'Rivets! Storm Bottles! Slightly singed Flare Pistols!|Light cargo crates ride the Wind Lanes all by themselves - the academy delivers half its post that way.|Careful with the Ballast Sacks: throw one on a Weak Deck and you will be on the deck BELOW.',
  bark: 'Spares and repairs!', description: 'Cheerful academy engineer and quartermistress: link her to a vendor stall to run a shop.',
});
export const NPCS = [wingmaster, quartermistress];
