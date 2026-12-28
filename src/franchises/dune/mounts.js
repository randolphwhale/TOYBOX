// dune mounts (defineMount), craft (defineCraft), costumes (defineCostume) and townsfolk (defineNPC).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { buildQuadruped, buildBiped, buildWings, legPivot } from '../../systems/mounts.js';
import { defineNPC } from '../../systems/npc.js';
import { D, C, scarabBody, sunDisc, jackalHead, glyph, glyphBand, ball, cylC, coneC, torusC } from './models.js';

const FR = 'dune';
const fwdOf = (m) => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
const local = (m, x, y, z) => { const c = Math.cos(m.yaw), s = Math.sin(m.yaw); return new THREE.Vector3(m.pos.x + x * c + z * s, m.pos.y + y, m.pos.z - x * s + z * c); };
const fire = (ctx, id, from, dir, owner) => { try { ctx.combat?.fire?.(id, { from, dir, owner }); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
function melee(m, ctx, range, arc, dmg, kind, knock) {
  const hit = { kind, damage: dmg, knock, from: ctx.player };
  try { if (ctx.combat?.meleeArc) return ctx.combat.meleeArc(m.pos.clone().setY(m.pos.y + 0.6), m.yaw, { range, arcDeg: arc, height: 2, hit, owner: m }) || []; } catch (e) {}
  return [];
}

// ---------------------------------------------------------------- Camel-Strider
export const camelStrider = defineMount({
  id: 'dune_camel_strider', franchise: FR, label: 'Camel-Strider', gait: { walk: 5, run: 13, accel: 26, turn: 5 }, jump: { vel: 13.5, airJumps: 0 }, swim: 'none', radius: 0.8, height: 2.2, tier: 0,
  tags: ['camel', 'ride', 'desert', 'fast'], seat: [0, 2.15, -0.15], description: 'Long-legged desert camel with tasselled tack: tireless sprinter over the dunes. Attack = sand spit',
  ability(m, ctx) { const f = fwdOf(m).setY(0.08); fire(ctx, 'dune_sand_spit', local(m, 0, 2.2, 1.6), f, ctx.player); fire(ctx, 'dune_sand_spit', local(m, 0, 2.2, 1.6), f.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.15), ctx.player); sfx(ctx, 'whoosh', { pitch: 1.4 }); return 0.7; },
  buildMesh: (kit) => {
    const F = D(kit); const root = buildQuadruped(kit, { len: 1.9, wid: 0.75, hgt: 0.75, legH: 1.25, legR: 0.1, color: 0xd9a868, dark: 0x8a5a2e, belly: 0xe8c89a, head: { r: 0.3, y: 2.0, z: 0.25, ears: true }, tail: { len: 0.5, r: 0.07, color: 0x8a5a2e }, saddle: 0x2a4fa8 });
    const body = root.getObjectByName('body');
    if (body) { for (const z of [-0.45, 0.35]) { const h = kit.blob(0.38, F.m('stone'), undefined, 1, 0.9, 1); h.position.set(0, 0.6, z); body.add(h); }
      const blanket = kit.box(0.9, 0.06, 0.8, F.m('turq')); blanket.position.set(0, 0.72, -0.05); body.add(blanket); for (let i = 0; i < 5; i++) { const t = kit.cone(0.04, 0.16, F.m('red'), 5); t.rotation.x = Math.PI; t.position.set(i % 2 ? 0.46 : -0.46, 0.48, -0.4 + i * 0.2); body.add(t); }
      const band = kit.box(0.92, 0.04, 0.82, F.m('gold')); band.position.set(0, 0.76, -0.05); body.add(band); }
    return root;
  },
});

// ---------------------------------------------------------------- Sand Skiff (wind sail)
export const sandSkiff = defineMount({
  id: 'dune_sand_skiff', franchise: FR, label: 'Sand Skiff', gait: { walk: 7, run: 17, accel: 18, turn: 3.2 }, jump: { vel: 10, airJumps: 0, glide: true }, swim: 'surface', radius: 0.9, height: 1.0, riderPose: 'stand', tier: 1,
  tags: ['boat', 'sail', 'wind', 'sand', 'skiff', 'vehicle'], seat: [0, 0.55, -0.6], description: 'Runner-boat with a lapis wind sail: glides over sand (and water) at speed, hold jump to sail-glide. Attack = gust boost',
  ability(m, ctx) { const f = fwdOf(m); m.body.vel.x += f.x * 14; m.body.vel.z += f.z * 14; fire(ctx, 'dune_gust', local(m, 0, 0.6, 1.4), f, ctx.player); fx(ctx, 'dust', m.pos.clone(), { count: 12, color: 0xedcf8e }); sfx(ctx, 'whoosh', { pitch: 0.7 }); return 1.4; },
  buildMesh: (kit) => {
    const F = D(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.25; root.add(body);
    const hull = kit.blob(0.6, F.m('clay'), undefined, 1, 0.38, 2.4); hull.position.y = -0.1; body.add(hull); const deck = kit.box(0.9, 0.06, 2.4, F.m('stone')); deck.position.y = 0.32; body.add(deck);
    for (const sx of [-1, 1]) { const run = kit.box(0.08, 0.08, 3.0, F.m('gold')); run.position.set(sx * 0.5, -0.2, 0); body.add(run); const tip = coneC(kit, 0.05, 0.25, F.m('gold'), 5); tip.rotation.x = Math.PI / 2; tip.position.set(sx * 0.5, -0.16, 1.6); body.add(tip); }
    const mast = kit.cyl(0.05, 0.06, 2.6, F.m('clay'), 6); mast.position.set(0, 0.35, 0.35); body.add(mast); const yard = cylC(kit, 0.03, 0.03, 1.8, F.m('clay'), 6); yard.rotation.z = Math.PI / 2; yard.position.set(0, 2.7, 0.35); body.add(yard);
    const sail = kit.box(1.7, 1.9, 0.04, F.m('lapis')); sail.position.set(0, 0.75, 0.4); body.add(sail); const sd = sunDisc(kit, 0.35); sd.position.set(0, 1.6, 0.44); body.add(sd); for (let i = 0; i < 3; i++) { const s = kit.box(1.72, 0.05, 0.05, F.m('gold')); s.position.set(0, 0.85 + i * 0.6, 0.42); body.add(s); }
    const fig = jackalHead(kit, 0.35, 'gold', 'lapis'); fig.position.set(0, 0.35, 1.35); body.add(fig); return root;
  },
});

// ---------------------------------------------------------------- Giant Scarab (rolls a ball platform)
export const giantScarab = defineMount({
  id: 'dune_giant_scarab', franchise: FR, label: 'Giant Scarab', gait: { walk: 3.5, run: 8, accel: 20, turn: 4 }, jump: { vel: 11 }, swim: 'none', radius: 1.1, height: 1.6, tier: 2, ability: 'charge', abilityCd: 2,
  tags: ['beetle', 'scarab', 'bug', 'ride', 'charge', 'ball'], seat: [0, 1.5, -0.6], description: 'A lapis beetle the size of a cart pushing a giant sand ball: tramples foes; attack = rolling charge that bowls everything over',
  buildMesh: (kit) => {
    const F = D(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    const sb = scarabBody(kit, 0.95, 'lapis'); sb.position.set(0, 0.2, -0.6); body.add(sb); const sad = kit.roundedBox(0.8, 0.14, 0.7, 0.05, F.m('red')); sad.position.set(0, 1.35, -0.6); body.add(sad);
    const ballG = kit.group(); ballG.name = 'head'; ballG.position.set(0, 0.0, 1.25); root.add(ballG); const bl = ball(kit, 0.85, F.m('sand')); bl.position.y = 0.85; ballG.add(bl); for (let i = 0; i < 8; i++) { const p = ball(kit, 0.12, F.m(i % 2 ? 'stone' : 'clay')); p.position.set(Math.sin(i * 2.3) * 0.8, 0.85 + Math.cos(i * 1.7) * 0.8, Math.sin(i) * 0.3); ballG.add(p); }
    for (const [nm, x, z] of [['legFL', -0.8, 0.0], ['legFR', 0.8, 0.0], ['legBL', -0.8, -1.1], ['legBR', 0.8, -1.1]]) root.add(legPivot(kit, nm, x, 0.55, z, 0.08, 0x23202a, 0xf2b632));
    return root;
  },
});

// ---------------------------------------------------------------- Sun Falcon (flapping flyer)
export const sunFalcon = defineMount({
  id: 'dune_sun_falcon', franchise: FR, label: 'Sun Falcon', gait: { walk: 4, run: 10, accel: 24, turn: 5 }, jump: { vel: 12, airJumps: 0, flap: 5, glide: true }, swim: 'none', radius: 0.8, height: 1.7, tier: 3,
  tags: ['bird', 'falcon', 'flying', 'glide', 'wings'], seat: [0, 1.55, -0.2], description: 'Great gold-and-lapis falcon: five wing flaps, then a long glide. Attack = sun-spark volley',
  ability(m, ctx) { const f = fwdOf(m); for (const a of [-0.2, 0, 0.2]) fire(ctx, 'dune_sun_spark', local(m, 0, 1.4, 1.2), f.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a), ctx.player); sfx(ctx, 'zap', { pitch: 1.3 }); return 0.8; },
  buildMesh: (kit) => {
    const F = D(kit); const root = buildBiped(kit, { bodyR: 0.6, legH: 0.8, color: 0x8a5a2e, leg: 0xf2b632, neckLen: 0.35, beak: 0xf2b632, crest: 0x2a4fa8, tailFan: 0x2a4fa8, saddle: 0x2fc6b8 });
    const body = root.getObjectByName('body'); if (body) { buildWings(kit, body, { span: 1.3, chord: 0.7, color: 0x8a5a2e, tip: 0x2a4fa8, y: 0.05, x: 0.45 }); const chest = kit.blob(0.4, F.m('light'), undefined, 1, 1, 0.6); chest.position.set(0, -0.4, 0.45); body.add(chest); }
    return root;
  },
});

// ---------------------------------------------------------------- craft
export const sunBarge = defineCraft({
  id: 'dune_sun_barge', franchise: FR, label: 'Sun Barge', model: 'hover', speed: { min: 0, cruise: 12, boost: 20 }, turn: { yaw: 1.6, pitch: 1 }, hull: 8, radius: 1.3, height: 1.4, seat: [0, 0.9, -0.8], tier: 2,
  tags: ['boat', 'barge', 'flying', 'hover', 'sun'], description: 'Floating reed barge carried by a captive sun: hover over the dunes (jump = rise, crouch = sink) firing sun bolts',
  weapons: [{ projectile: 'dune_sun_bolt', rate: 3, mounts: [[0, 1.2, 2.2]] }],
  buildMesh: (kit) => { const F = D(kit); const vis = kit.group(); vis.name = 'vis';
    const hull = kit.blob(0.9, F.m('clay'), undefined, 1, 0.35, 2.4); vis.add(hull); for (const z of [-2.1, 2.1]) { const curl = torusC(kit, 0.35, 0.12, F.m('gold'), undefined, 12, Math.PI); curl.rotation.y = Math.PI / 2; curl.position.set(0, 0.7, z); vis.add(curl); }
    const deck = kit.box(1.4, 0.08, 3.4, F.m('stone')); deck.position.y = 0.62; vis.add(deck); const canopy = kit.box(1.4, 0.05, 1.4, F.m('turq')); canopy.position.set(0, 2.0, -0.7); vis.add(canopy); for (const [x, z] of [[-0.65, -1.35], [0.65, -1.35], [-0.65, -0.05], [0.65, -0.05]]) { const p = kit.cyl(0.04, 0.04, 1.4, F.m('gold'), 6); p.position.set(x, 0.62, z); vis.add(p); }
    const sun = sunDisc(kit, 0.45, 1); sun.position.set(0, 1.5, 1.4); vis.add(sun); const th = kit.cyl(0.6, 0.4, 0.12, F.g('glow', 1), 14); th.name = 'thrust'; th.position.y = -0.1; vis.add(th); const band = glyphBand(kit, 2.8, 0.2); band.rotation.y = Math.PI / 2; band.position.set(0.9, 0.35, 0); vis.add(band);
    return kit.group(vis); },
});
export const glyphKite = defineCraft({
  id: 'dune_glyph_kite', franchise: FR, label: 'Glyph Kite', model: 'plane', speed: { min: 6, cruise: 14, boost: 22 }, turn: { yaw: 1.8, pitch: 1.2 }, hull: 4, radius: 1.2, height: 0.8, riderPose: 'hang', tier: 1,
  tags: ['kite', 'glider', 'plane', 'flying'], description: 'A great painted kite you hang beneath: soars on desert thermals',
  buildMesh: (kit) => { const F = D(kit); const vis = kit.group(); vis.name = 'vis'; const geo = new THREE.CylinderGeometry(1.6, 1.6, 0.04, 4); geo.scale(1, 1, 0.75); const w = kit.mesh(geo, F.m('lapis')); w.position.y = 3.15; vis.add(w);
    for (const rz of [0, Math.PI / 2]) { const spar = kit.box(3.1, 0.05, 0.05, F.m('gold')); spar.rotation.y = rz; spar.position.y = 3.18; vis.add(spar); } const gl = glyph(kit, 'eye', 1.6, 'gold'); gl.rotation.x = -Math.PI / 2; gl.position.set(0, 3.21, 0.5); vis.add(gl);
    const bar = cylC(kit, 0.03, 0.03, 1.3, F.m('clay'), 6); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.695, 0.325); vis.add(bar); for (const sx of [-1, 1]) { const r = kit.cyl(0.01, 0.01, 1.455, F.m('linen'), 4); r.position.set(sx * 0.6, 1.695, 0.325); vis.add(r); } const tail = kit.box(0.2, 0.02, 1.6, F.m('turq')); tail.position.set(0, 3.15, -1.8); vis.add(tail); return kit.group(vis); },
});
export const MOUNTS = [camelStrider, sandSkiff, giantScarab, sunFalcon, sunBarge, glyphKite];

// ---------------------------------------------------------------- costumes
export const regalia = defineCostume({
  id: 'dune_solstice_regalia', franchise: FR, label: 'Solstice Regalia', colors: { body: 0xf0e6cc, accent: 0x2a4fa8, skin: 0xe0b080 }, face: 'grin',
  hat: (kit) => { const F = D(kit); const g = kit.group(); const n = kit.roundedBox(0.62, 0.36, 0.55, 0.12, F.m('gold')); n.position.set(0, -0.12, -0.04); g.add(n); for (let i = 0; i < 3; i++) { const s = kit.box(0.64, 0.05, 0.57, F.m('lapis')); s.position.set(0, -0.05 + i * 0.1, -0.04); g.add(s); } for (const sx of [-1, 1]) { const l = kit.box(0.14, 0.4, 0.1, F.m('gold')); l.position.set(sx * 0.3, -0.5, 0.1); g.add(l); } const d = sunDisc(kit, 0.16); d.position.set(0, 0.32, 0); g.add(d); return g; },
  back: (kit) => { const F = D(kit); const g = kit.group(); const c = kit.box(0.6, 0.85, 0.04, F.m('turq')); c.position.y = -0.85; g.add(c); const t = kit.box(0.62, 0.06, 0.06, F.m('gold')); t.position.y = -0.04; g.add(t); return g; },
});
export const explorer = defineCostume({
  id: 'dune_tomb_explorer', franchise: FR, label: 'Tomb Explorer', colors: { body: 0xc9a56a, accent: 0x6a4a2a, skin: 0xffd0a6 }, face: 'happy',
  hat: (kit) => { const F = D(kit); const g = kit.group(); const brim = kit.cyl(0.42, 0.42, 0.04, F.m('linen'), 18); brim.position.y = -0.05; g.add(brim); const top = kit.blob(0.26, F.m('linen'), undefined, 1, 0.8, 1.05); top.position.y = -0.05; g.add(top); const b = kit.cyl(0.265, 0.265, 0.06, F.m('clay'), 18); b.position.y = 0.0; g.add(b); return g; },
  back: (kit) => { const F = D(kit); const g = kit.group(); const s = kit.roundedBox(0.36, 0.34, 0.18, 0.06, F.m('clay')); s.position.set(0, -0.6, -0.05); g.add(s); const r = kit.torus(0.12, 0.03, F.m('linen')); r.position.set(0.12, -0.45, -0.1); g.add(r); return g; },
});
export const nomad = defineCostume({
  id: 'dune_desert_nomad', franchise: FR, label: 'Desert Nomad', colors: { body: 0x2fc6b8, accent: 0xf0e6cc, skin: 0xd9a070 }, face: 'happy',
  hat: (kit) => { const F = D(kit); const g = kit.group(); for (let i = 0; i < 3; i++) { const t = kit.torus(0.27 - i * 0.04, 0.07, F.m(i % 2 ? 'linen' : 'turq')); t.geometry.translate(0, -0.34 + i * 0.04, 0); t.rotation.x = Math.PI / 2; t.position.y = 0.0 + i * 0.1; g.add(t); } const gem = ball(kit, 0.05, F.m('lapis')); gem.position.set(0, 0.05, 0.3); g.add(gem); return g; },
  back: (kit) => { const F = D(kit); const g = kit.group(); const c = kit.box(0.66, 0.95, 0.04, F.m('linen')); c.position.y = -0.95; c.rotation.x = 0.1; g.add(c); return g; },
});
export const COSTUMES = [regalia, explorer, nomad];

// ---------------------------------------------------------------- townsfolk
export const tombKeeper = defineNPC({
  id: 'dune_npc_tomb_keeper', franchise: FR, label: 'Archivist Nefret', idle: 'sway', voice: { pitch: 0.85, rate: 0.9 }, tier: 0, tags: ['scribe', 'guide', 'dune'],
  look: { shape: 'tall', body: 0xf0e6cc, legs: 0x8a5a2e, accent: 0x2a4fa8, sleeves: 0xf0e6cc, hat: 'hood', hatC: 0x2a4fa8, hair: 0x23202a, prop: 'scroll', skin: 0xb8743a, extras: ['collar', 'belt'], beltC: 0xf2b632 },
  lines: 'Welcome, runner, to the Sunscript Dunes.|Sunbeams sleep in the altars. Turn the mirrors with {action} to wake the glyphs.|A lens focuses light hot enough to melt glass-sand. {Tell me of the Sphinx>} {Farewell}|The Sphinx answers only riddles. Stand upon the glyph that answers truly!',
  bark: 'Mind the sunbeams!', description: 'Hooded tomb archivist with a scroll of sunscript: explains mirrors, lenses and riddles. Give her quests or lines.',
});
export const caravanTrader = defineNPC({
  id: 'dune_npc_caravan_trader', franchise: FR, label: 'Caravaneer Hasim', idle: 'bob', voice: { pitch: 1.1, rate: 1.1 }, tier: 0, tags: ['merchant', 'trader', 'shop', 'dune'],
  look: { shape: 'round', body: 0x2fc6b8, legs: 0xf0e6cc, accent: 0xc0443a, hat: 'bandana', hatC: 0xf0e6cc, hair: 0x23202a, prop: 'basket', skin: 0xd9a070, extras: ['vest', 'mustache', 'scarf'], scarfC: 0xc0443a },
  lines: 'Dates! Lamp oil! Slightly cursed scarabs!|My camel ran off past the hourglass lift... if you find a Camel-Strider, she is friendly.|Sand chutes fill a basin like an hourglass: pull the right switch and the floor rises!',
  bark: 'Fine wares!', description: 'Cheerful caravan trader in a turquoise vest: link him to a vendor stall to run a shop.',
});
export const NPCS = [tombKeeper, caravanTrader];
