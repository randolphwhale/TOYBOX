// champ rides, spells & costumes.
// Mounts (defineMount): Bobsled, Sprintbird (relay runner bird), Race Kart 2, Ice Buffer, Zorb Ball, BMX Bike, Monster
// Truck. Craft: Jet-Ski (water). Spells: Super Kick, Magnet Hands, Home Run, Time Out, Team Huddle, Hype Horn Blast.
// Costumes: Star Striker, Ace Server, Golden Champ. Air time on champ rides and BMX tricks feed the Hype meter.
import * as THREE from 'three';
import { defineMount, defineCraft, defineSpell, defineCostume } from '../../systems/api.js';
import { C, F, ballMesh, trophyCup, medal } from './models.js';
import { hype, hypeOf, isGolden } from './hype.js';
import { freezeEnemy } from './items.js';

const _f = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const toast = (ctx, t) => safe(() => ctx.game.toast(t));

// ------------------------------------------------------------------ shared ride bits
function wheel(kit, r, w, c = C.black, hub = C.silver) { const g = kit.group(); const t = kit.cyl(r, r, w, c, 14); t.rotation.z = Math.PI / 2; t.geometry.translate(0, -w / 2, 0); g.add(t); const h = kit.cyl(r * 0.45, r * 0.45, w + 0.02, hub, 10); h.rotation.z = Math.PI / 2; h.geometry.translate(0, -(w + 0.02) / 2, 0); g.add(h); return g; }
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
// ride ability that works in the air (trick spin, + Hype) and on the ground (bump / horn)
function trickOrBump(spin = 'y') {
  return (m, ctx) => {
    if (!m.body.grounded) { m._trickT = 0.5; m._trickAxis = spin; hype(ctx, 8, spin === 'x' ? 'Backflip' : '360 Spin'); m.sfx('whoosh', { pitch: 1.2 }); return 0.55; }
    const f = _f.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    safe(() => ctx.combat.meleeArc(m.pos.clone().setY(m.pos.y + 0.3), m.yaw, { range: m.body.radius + 1.4, arcDeg: 90, height: 1.6, hit: { kind: 'blunt', damage: 1, knock: 10, from: ctx.player }, owner: m }));
    m.sfx('bounce', { pitch: 0.8 }); safe(() => ctx.particles.burst('star', m.pos.clone().addScaledVector(f, 1).setY(m.pos.y + 0.8), { count: 6 }));
    return 0.6;
  };
}
// per-frame extras for champ rides: trick spin visual + big-air Hype (hype.js only counts the player's own air time)
function rideTick(m, dt) {
  const ctx = m.ctx; const vis = m.object3D.children[0];
  if (m._trickT > 0 && vis) { m._trickT -= dt; const a = (1 - Math.max(0, m._trickT) / 0.5) * Math.PI * 2; if (m._trickAxis === 'x') vis.rotation.x = -a; else vis.rotation.y = a; if (m._trickT <= 0) vis.rotation.set(0, 0, 0); }
  if (!m.ridden) { m._airT = 0; return; }
  safe(() => hypeOf(ctx)?.tick?.(dt));
  if (!m.body.grounded) m._airT = (m._airT ?? 0) + dt; else { if ((m._airT ?? 0) > 0.9) hype(ctx, Math.min(14, Math.round(m._airT * 6)), m._airT > 1.8 ? 'Mega Air' : 'Big Air'); m._airT = 0; }
}
function withTick(spec) {
  const build = spec.buildMesh;
  return { ...spec, buildMesh: (kit, part) => { const root = kit.group(); const vis = build(kit, part); root.add(vis); return root; },
    ability: spec.ability ? (m, ctx) => { hookTick(m); return spec.ability(m, ctx); } : (m) => { hookTick(m); return 0.5; } };
}
function hookTick(m) { if (m._champTick) return; m._champTick = true; const up = m.update.bind(m); m.update = (dt, c) => { up(dt, c); rideTick(m, dt); }; }
const MD = (spec) => { const d = defineMount({ franchise: 'champ', tags: ['sports', 'ride', ...(spec.tags || [])], ...withTick(spec) }); if (d) { const cr = d.create; d.create = (part, ctx) => { const e = cr(part, ctx); hookTick(e); return e; }; } return d; };

// ------------------------------------------------------------------ mounts
export const bobsled = MD({ id: 'champ_bobsled', label: 'Bobsled', tier: 1, tags: ['ice', 'sled', 'race'], radius: 0.7, height: 1.0, seat: [0, 0.55, -0.1], riderPose: 'sit', protectsPlayer: true,
  description: 'Two-runner racing sled: very fast, low and slidey. Attack = shoulder-bump (or a 360 in the air).',
  gait: { walk: 7, run: 18, accel: 14, turn: 3.2 }, jump: { vel: 8 }, swim: 'none', abilityCd: 0.6, ability: trickOrBump('y'),
  buildMesh: (kit) => { const g = kit.group(); const f = F(kit); const hull = kit.roundedBox(1.0, 0.55, 2.2, 0.25, C.track); hull.position.y = 0.18; g.add(hull); const nose = kit.blob(0.5, C.track, undefined, 1, 0.55, 1.2); nose.position.set(0, 0.2, 0.95); g.add(nose); const stripe = kit.box(1.02, 0.08, 2.0, C.chalk); stripe.position.set(0, 0.5, -0.05); g.add(stripe); const pit = kit.roundedBox(0.7, 0.2, 1.3, 0.08, C.black); pit.position.set(0, 0.6, -0.2); g.add(pit); for (const sx of [-1, 1]) { const run = kit.roundedBox(0.06, 0.06, 2.4, 0.02, C.silver); run.position.set(sx * 0.4, 0.0, 0.05); g.add(run); const tip = kit.torus(0.12, 0.03, C.silver); tip.rotation.y = Math.PI / 2; tip.position.set(sx * 0.4, -0.02, 1.15); g.add(tip); } const num = f.panel(0.3, 0.3, 0.02, 'gold', 0.05); num.position.set(0, 0.3, 1.38); g.add(num); return g; } });
export const sprintbird = MD({ id: 'champ_sprintbird', label: 'Sprintbird', tier: 0, tags: ['bird', 'relay', 'fast'], radius: 0.6, height: 1.9, seat: [0, 1.55, -0.1],
  description: 'Long-legged relay bird with a racing number: huge stride, double jump and a flappy glide.',
  gait: { walk: 6, run: 16, accel: 34, turn: 6.5 }, jump: { vel: 14, airJumps: 1, glide: true }, swim: 'surface', abilityCd: 0.6, ability: trickOrBump('x'),
  buildMesh: (kit) => { const g = kit.group(); const refs = {}; for (const sx of [-1, 1]) { const lp = kit.group(); lp.name = sx < 0 ? 'legL' : 'legR'; lp.position.set(sx * 0.2, 1.1, 0); const l = kit.cyl(0.05, 0.05, 1.05, C.orange, 6); l.position.y = -1.05; lp.add(l); const ft = kit.roundedBox(0.2, 0.06, 0.32, 0.02, C.orange); ft.position.set(0, -1.08, 0.1); lp.add(ft); g.add(lp); } const body = kit.group(); body.name = 'body'; body.position.y = 1.1; g.add(body); const tor = kit.sphere(0.5, C.foam); tor.scale.set(0.9, 0.8, 1.2); tor.position.y = -0.3; body.add(tor); const bib = kit.box(0.5, 0.36, 0.04, C.chalk); bib.position.set(0, 0.0, 0.52); body.add(bib); const n7 = kit.box(0.08, 0.24, 0.02, C.track); n7.position.set(0, 0.02, 0.55); body.add(n7); const sad = kit.roundedBox(0.5, 0.1, 0.45, 0.04, C.gold); sad.position.set(0, 0.32, -0.1); body.add(sad); const nk = kit.cyl(0.08, 0.12, 0.8, C.foam, 8); nk.position.set(0, 0.2, 0.45); nk.rotation.x = 0.3; body.add(nk); const head = kit.group(); head.name = 'head'; head.position.set(0, 0.95, 0.68); const sk = kit.sphere(0.18, C.foam); sk.position.y = -0.18; head.add(sk); const bk = kit.cone(0.07, 0.3, C.yellow, 8); bk.rotation.x = Math.PI / 2; bk.position.set(0, -0.02, 0.15); head.add(bk); const eyes = kit.eyes(0.06, 0.08); eyes.position.set(0, 0.06, 0.12); head.add(eyes); const band = kit.cyl(0.19, 0.19, 0.06, C.track, 12); band.position.y = 0.0; head.add(band); for (let i = 0; i < 3; i++) { const fth = kit.cone(0.04, 0.25, C.gold, 5); fth.position.set(0, 0.15, -0.05 - i * 0.06); fth.rotation.x = -0.6 - i * 0.2; head.add(fth); } body.add(head); const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, -0.2, -0.55); for (let i = -1; i <= 1; i++) { const fth = kit.cone(0.09, 0.5, i ? C.foam : C.track, 5); fth.rotation.x = -2.0; fth.rotation.z = i * 0.4; tail.add(fth); } body.add(tail); for (const sx of [-1, 1]) { const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(sx * 0.42, -0.15, 0); w.userData.side = sx; const wm = kit.roundedBox(0.6, 0.06, 0.4, 0.03, C.foam); wm.position.x = sx * 0.3; w.add(wm); body.add(w); } return g; } });
export const raceKart = MD({ id: 'champ_race_kart', label: 'Race Kart 2', tier: 1, tags: ['kart', 'race', 'car'], radius: 0.8, height: 0.9, seat: [0, 0.45, -0.25], riderPose: 'sit', protectsPlayer: true,
  description: 'Zippy go-kart with a spoiler: sharp turns, boost when you sprint. Attack = bumper bash (or a mid-air 360).',
  gait: { walk: 6, run: 16, accel: 26, turn: 4.5 }, jump: { vel: 10 }, swim: 'none', abilityCd: 0.6, ability: trickOrBump('y'),
  buildMesh: (kit) => { const g = kit.group(); const f = F(kit); const ch = f.panel(1.2, 0.2, 1.9, 'track', 0.06); ch.position.y = 0.15; g.add(ch); const nose = kit.wedge(1.0, 0.25, 0.6, C.track); nose.rotation.y = Math.PI; nose.position.set(0, 0.35, 0.75); g.add(nose); const seat = kit.roundedBox(0.6, 0.45, 0.35, 0.08, C.black); seat.position.set(0, 0.35, -0.45); g.add(seat); const sw = kit.torus(0.16, 0.03, C.black); sw.rotation.x = -0.9; sw.position.set(0, 0.55, 0.25); g.add(sw); const sp = kit.box(1.3, 0.06, 0.3, C.gold); sp.position.set(0, 0.85, -0.9); g.add(sp); for (const sx of [-0.5, 0.5]) { const st = kit.box(0.05, 0.35, 0.05, C.black); st.position.set(sx, 0.5, -0.9); g.add(st); } for (const sx of [-1, 1]) for (const sz of [-0.65, 0.65]) g.add(at(wheel(kit, 0.24, 0.22), sx * 0.72, 0.24, sz)); const num = kit.cyl(0.15, 0.15, 0.02, C.chalk, 14); num.rotation.x = Math.PI / 2; num.position.set(0, 0.42, 1.03); g.add(num); return g; } });
export const iceBuffer = MD({ id: 'champ_ice_buffer', label: 'Ice Buffer', tier: 1, tags: ['ice', 'zamboni', 'vehicle'], radius: 0.95, height: 1.6, seat: [0, 1.25, 0.2], riderPose: 'sit', protectsPlayer: true,
  description: 'Rideable rink-polishing machine: slow but unstoppable. Attack = spinning brush that sweeps foes and balls aside.',
  gait: { walk: 3, run: 7, accel: 12, turn: 3 }, jump: { vel: 7 }, swim: 'none', abilityCd: 0.8,
  ability: (m, ctx) => { m._trickT = 0.5; m._trickAxis = 'y'; const pos = m.pos.clone().setY(m.pos.y + 0.3); safe(() => ctx.combat.meleeArc(pos, m.yaw, { range: m.body.radius + 1.8, arcDeg: 360, height: 1.5, hit: { kind: 'blunt', damage: 1, knock: 12, from: ctx.player }, owner: m })); for (const e of safe(() => ctx.world.entitiesInRadius(m.pos, 3, (e) => e.isProp && !e.carriedBy)) || []) { const d = _f.set(e.pos.x - m.pos.x, 0, e.pos.z - m.pos.z).normalize(); e.body.vel.set(d.x * 10, 4, d.z * 10); e.body.grounded = false; e.lastTouch = 'player'; e.wake?.(); } safe(() => ctx.particles.burst('ice', pos, { count: 16 })); m.sfx('whoosh', { pitch: 0.6 }); return 0.8; },
  buildMesh: (kit) => { const g = kit.group(); const f = F(kit); const b = f.panel(1.6, 0.9, 2.2, 'foam', 0.18); b.position.y = 0.2; g.add(b); const tank = kit.roundedBox(1.4, 0.6, 0.8, 0.12, C.chalk); tank.position.set(0, 1.1, -0.6); g.add(tank); const seat = kit.roundedBox(0.6, 0.2, 0.5, 0.06, C.black); seat.position.set(0, 1.1, 0.2); g.add(seat); const sw = kit.cyl(0.04, 0.04, 0.5, C.black, 6); sw.position.set(0, 1.1, 0.75); sw.rotation.x = 0.5; g.add(sw); for (const sx of [-1, 1]) for (const sz of [-0.7, 0.7]) g.add(at(wheel(kit, 0.25, 0.2), sx * 0.9, 0.25, sz)); const br = kit.cyl(0.2, 0.2, 1.5, C.yellow, 10); br.rotation.z = Math.PI / 2; br.position.set(0.75, 0.2, -1.2); g.add(br); const lamp = kit.sphere(0.1, C.gold, { emissive: C.gold }); lamp.position.set(0, 1.5, -0.6); g.add(lamp); return g; } });
export const zorbBall = MD({ id: 'champ_zorb_ball', label: 'Zorb Ball', tier: 2, tags: ['ball', 'roll', 'bounce'], radius: 1.0, height: 2.0, seat: [0, 0.65, 0], riderPose: 'stand', protectsPlayer: true,
  description: 'Climb inside a giant clear ball and roll! Bouncy jumps, bowls over everything. Attack = big bounce slam.',
  gait: { walk: 5, run: 13, accel: 16, turn: 5 }, jump: { vel: 15, airJumps: 1 }, swim: 'surface', abilityCd: 1, stompRadius: 3.5,
  ability: (m, ctx) => { if (!m.body.grounded) { m.body.vel.y = -20; m._slam = true; return 0.8; } m.body.vel.y = 12; m.body.grounded = false; m._slam = true; m.sfx('bounce'); return 1; },
  buildMesh: (kit) => { const g = kit.group(); const shell = kit.sphere(1.0, 0xbfe8ff, { transparent: true, opacity: 0.28, shininess: 120 }); shell.castShadow = false; g.add(shell); for (let i = 0; i < 3; i++) { const band = kit.torus(1.0, 0.03, [C.track, C.gold, C.foam][i], { transparent: true, opacity: 0.8 }); band.geometry.translate(0, -1.03, 0); band.rotation.set(i === 1 ? Math.PI / 2 : 0, i * 1.05, i === 2 ? Math.PI / 2 : 0); band.position.y = 1.0; g.add(band); } return g; } });
export const bmxBike = MD({ id: 'champ_bmx_bike', label: 'BMX Bike', tier: 0, tags: ['bike', 'bmx', 'trick'], radius: 0.5, height: 1.2, seat: [0, 0.85, -0.2], riderPose: 'stand',
  description: 'Stunt bike: bunny-hop high and press attack in the air for flips and spins (+Hype). Big air = big Hype.',
  gait: { walk: 5, run: 14, accel: 30, turn: 6 }, jump: { vel: 13 }, swim: 'none', abilityCd: 0.55, ability: trickOrBump('x'),
  buildMesh: (kit) => { const g = kit.group(); const fc = C.pink; for (const z of [-0.55, 0.55]) { const w = kit.torus(0.32, 0.05, C.black); w.rotation.y = Math.PI / 2; w.position.set(0, 0.0, z); g.add(w); const hub = kit.cyl(0.06, 0.06, 0.12, C.silver, 8); hub.rotation.z = Math.PI / 2; hub.position.set(0.06, 0.32, z); g.add(hub); } const top = kit.cyl(0.04, 0.04, 1.0, fc, 6); top.rotation.x = Math.PI / 2 - 0.15; top.position.set(0, 0.55, -0.5); top.geometry.translate(0, 0, 0); g.add(top); const down = kit.cyl(0.04, 0.04, 0.85, fc, 6); down.rotation.x = 0.9; down.position.set(0, 0.32, -0.15); g.add(down); const fork = kit.cyl(0.035, 0.035, 0.7, C.silver, 6); fork.rotation.x = -0.3; fork.position.set(0, 0.32, 0.5); g.add(fork); const bar = kit.cyl(0.03, 0.03, 0.6, C.black, 6); bar.rotation.z = Math.PI / 2; bar.position.set(0.3, 1.0, 0.36); g.add(bar); const seat = kit.roundedBox(0.14, 0.06, 0.3, 0.03, C.black); seat.position.set(0, 0.8, -0.35); g.add(seat); for (const sx of [-1, 1]) { const p = kit.box(0.12, 0.03, 0.08, C.gold); p.position.set(sx * 0.14, 0.3, 0); g.add(p); } return g; } });
export const monsterTruck = MD({ id: 'champ_monster_truck', label: 'Monster Truck', tier: 2, tags: ['truck', 'jump', 'crush'], radius: 1.3, height: 2.2, seat: [0, 1.75, 0], riderPose: 'sit', protectsPlayer: true,
  description: 'Giant-wheeled stunt truck: huge jumps, crushes anything it lands on. Attack = ground-pound slam (or a backflip in the air).',
  gait: { walk: 5, run: 13, accel: 18, turn: 3.4 }, jump: { vel: 16 }, swim: 'none', stompRadius: 4, abilityCd: 1.2,
  ability: (m, ctx) => { if (!m.body.grounded) { m._trickT = 0.5; m._trickAxis = 'x'; hype(ctx, 10, 'Truck Flip'); m.body.vel.y = Math.min(m.body.vel.y, -6); m._slam = true; return 0.9; } m.body.vel.y = 9; m.body.grounded = false; m._slam = true; m.sfx('engine'); return 1.2; },
  buildMesh: (kit) => { const g = kit.group(); const f = F(kit); for (const sx of [-1, 1]) for (const sz of [-0.85, 0.85]) g.add(at(wheel(kit, 0.62, 0.5, C.black, C.gold), sx * 1.1, 0.62, sz)); const ch = kit.box(1.4, 0.2, 2.2, C.rubber); ch.position.y = 0.55; g.add(ch); for (const sx of [-0.5, 0.5]) { const sp = kit.cyl(0.06, 0.06, 0.5, C.silver, 6); sp.position.set(sx, 0.62, 0); g.add(sp); } const body = f.panel(1.7, 0.6, 2.4, 'foam', 0.18); body.position.y = 1.05; g.add(body); const cab = f.panel(1.4, 0.55, 1.1, 'foam', 0.2); cab.position.set(0, 1.6, -0.2); g.add(cab); const glass = kit.box(1.3, 0.38, 0.04, 0x9fe0ff, { emissive: 0x1a4a60 }); glass.position.set(0, 1.68, 0.36); g.add(glass); for (const sx of [-1, 1]) { const fl = kit.box(0.04, 0.5, 2.0, C.track); fl.position.set(sx * 0.86, 1.1, 0); g.add(fl); } const star = kit.star ? kit.star(0.25, 0.06, C.gold) : kit.sphere(0.2, C.gold); star.position.set(0, 1.3, 1.22); g.add(star); const bar = kit.box(1.5, 0.12, 0.12, C.silver); bar.position.set(0, 0.9, 1.25); g.add(bar); return g; } });

// ------------------------------------------------------------------ craft: jet-ski (water)
export const jetSki = defineCraft({ id: 'champ_jet_ski', franchise: 'champ', label: 'Jet-Ski', model: 'hover', water: true, tier: 1, tags: ['water', 'boat', 'race', 'sports'],
  description: 'Zippy water scooter: skims across pools and lakes (jump = wave hop). Crawls slowly on land.',
  speed: { min: 0, cruise: 13, boost: 22 }, turn: { yaw: 2.4, pitch: 1 }, hull: 5, radius: 0.8, height: 0.9, seat: [0, 0.7, -0.2],
  buildMesh: (kit) => { const root = kit.group(); const vis = kit.group(); vis.name = 'vis'; root.add(vis); const hull = kit.roundedBox(0.9, 0.4, 2.0, 0.18, C.yellow); hull.position.y = 0.05; vis.add(hull); const nose = kit.blob(0.45, C.yellow, undefined, 1, 0.45, 1.1); nose.position.set(0, 0.05, 0.85); vis.add(nose); const stripe = kit.box(0.92, 0.08, 1.9, C.track); stripe.position.y = 0.3; vis.add(stripe); const seat = kit.roundedBox(0.4, 0.18, 0.8, 0.06, C.black); seat.position.set(0, 0.45, -0.25); vis.add(seat); const col = kit.cyl(0.05, 0.05, 0.4, C.black, 6); col.position.set(0, 0.45, 0.4); col.rotation.x = -0.4; vis.add(col); const bar = kit.cyl(0.03, 0.03, 0.6, C.black, 6); bar.rotation.z = Math.PI / 2; bar.position.set(0.3, 0.8, 0.52); vis.add(bar); const th = kit.cyl(0.12, 0.08, 0.2, kit.glow ? kit.glow(0x9fe0ff) : 0x9fe0ff, 10); th.rotation.x = -Math.PI / 2; th.position.set(0, 0.1, -1.05); th.name = 'thrust'; vis.add(th); return root; } });

// ------------------------------------------------------------------ spells
const icon = (draw) => (kit) => { const g = kit.group(); draw(kit, g); return g; };
const SP = (spec) => defineSpell({ franchise: 'champ', tags: ['sports', ...(spec.tags || [])], ...spec });
export const SPELLS = [
  SP({ id: 'champ_super_kick', label: 'Super Kick', color: C.gold, glyph: 'K', mana: 25, cooldown: 1.2, tier: 0, tags: ['kick', 'ball'],
    description: 'Boot a blazing golden ball that pierces a line of foes and explodes. Also super-kicks any ball at your feet!',
    buildMesh: icon((kit, g) => { const b = ballMesh(kit, 'soccer', 0.12); b.position.set(0, -0.48, 0.05); g.add(b); for (let i = 0; i < 3; i++) { const s = kit.box(0.14, 0.025, 0.02, C.gold, { emissive: C.gold }); s.position.set(-0.18, -0.4 + i * 0.06, 0.05); g.add(s); } }),
    cast: (p, ctx, aim, lv) => {
      const yaw = aim?.entity ? Math.atan2(aim.entity.pos.x - p.pos.x, aim.entity.pos.z - p.pos.z) : p.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
      let kicked = 0; for (const e of safe(() => ctx.world.entitiesInRadius(p.pos, 2, (e) => e.isProp && e.kickable && !e.carriedBy)) || []) { e.body.vel.set(fx * 30, 6, fz * 30); e.body.grounded = false; e.lastTouch = 'player'; e.thrownT = 1.5; e.wake?.(); kicked++; safe(() => ctx.particles.burst('fire', e.pos.clone(), { count: 10 })); }
      if (!kicked) safe(() => ctx.combat.fire('champ_super_kick_ball', { from: new THREE.Vector3(p.pos.x + fx * 0.7, p.pos.y + 0.5, p.pos.z + fz * 0.7), dir: new THREE.Vector3(fx, 0.02, fz), owner: p, damageMul: lv }));
      safe(() => p.model?.kickAnim?.()); safe(() => ctx.audio.play('kick', { pos: p.pos, pitch: 0.7 })); hype(ctx, 4, 'Super Kick'); return true;
    } }),
  SP({ id: 'champ_magnet_hands', label: 'Magnet Hands', color: C.track, glyph: 'M', mana: 20, cooldown: 1.5, tier: 0, tags: ['catch', 'ball', 'pull'],
    description: 'Every loose ball within 12 m (more per level) zooms to you; the nearest lands right in your hands.',
    buildMesh: icon((kit, g) => { const u = kit.torus(0.13, 0.04, C.track); u.position.set(0, -0.5, 0.05); u.scale.y = 1.2; g.add(u); for (const sx of [-1, 1]) { const tip = kit.box(0.08, 0.06, 0.08, C.silver); tip.position.set(sx * 0.13, -0.53, 0.05); g.add(tip); } }),
    cast: (p, ctx, aim, lv) => {
      const r = 8 + lv * 4; const list = (safe(() => ctx.world.entitiesInRadius(p.pos, r, (e) => e.isProp && !e.carriedBy && e.carryable)) || []).sort((a, b) => a.pos.distanceToSquared(p.pos) - b.pos.distanceToSquared(p.pos));
      if (!list.length) { toast(ctx, 'No balls nearby'); return false; }
      list.forEach((e, i) => { if (i === 0 && !p.loadout?.carry?.item && safe(() => p.loadout.carry.pickUp(e))) return; const T = 0.6; e.body.vel.set((p.pos.x - e.pos.x) / T, (p.pos.y + 1.6 - e.pos.y) / T + 9, (p.pos.z - e.pos.z) / T); e.body.grounded = false; e.wake?.(); });
      safe(() => ctx.particles.burst('ring', p.pos.clone().setY(p.pos.y + 1), { size: 3, color: C.track })); safe(() => ctx.audio.play('zap', { pos: p.pos })); return true;
    } }),
  SP({ id: 'champ_home_run', label: 'Home Run', color: C.wood, glyph: 'H', mana: 30, cooldown: 4, tier: 1, tags: ['bat', 'launch'],
    description: 'For 8 s, your next swing (any sports gear) launches its target over the horizon and fire-blasts balls.',
    buildMesh: icon((kit, g) => { const b = kit.cyl(0.04, 0.02, 0.4, C.wood, 8); b.rotation.z = -0.7; b.position.set(-0.05, -0.55, 0.05); g.add(b); const ball = ballMesh(kit, 'baseball', 0.06); ball.position.set(0.15, -0.3, 0.06); g.add(ball); }),
    cast: (p, ctx) => { p._champHomeRun = (ctx.time ?? 0) + 8; safe(() => ctx.particles.burst('fire', p.pos.clone().setY(p.pos.y + 1), { count: 14 })); toast(ctx, 'Home Run swing ready!'); return true; } }),
  SP({ id: 'champ_time_out', label: 'Time Out', color: C.foam, glyph: 'T', mana: 40, cooldown: 8, tier: 1, tags: ['freeze', 'whistle'],
    description: 'TWEEET! Every foe within 16 m freezes for 2 s (+1 s per level).',
    buildMesh: icon((kit, g) => { const t = kit.box(0.3, 0.06, 0.04, C.foam); t.position.set(0, -0.3, 0.05); g.add(t); const s = kit.box(0.06, 0.26, 0.04, C.foam); s.position.set(0, -0.56, 0.05); g.add(s); }),
    cast: (p, ctx, aim, lv) => { const list = safe(() => ctx.world.entitiesInRadius(p.pos, 16, (e) => e.isEnemy && !e.dead && !e.dying)) || []; for (const e of list) freezeEnemy(e, 1 + lv); safe(() => ctx.audio.play('whistle', { pos: p.pos })); safe(() => ctx.particles.burst('ring', p.pos.clone().setY(p.pos.y + 0.5), { size: 10, color: C.foam })); toast(ctx, list.length ? `TIME OUT! ${list.length} frozen` : 'TIME OUT!'); return true; } }),
  SP({ id: 'champ_team_huddle', label: 'Team Huddle', color: C.foam, glyph: 'U', mana: 50, cooldown: 10, tier: 2, tags: ['summon', 'team', 'ally'],
    description: 'Two teammates in your colours jog in: they chase balls and shoot them into goals set to side "player".',
    buildMesh: icon((kit, g) => { for (const x of [-0.12, 0.12]) { const h = kit.sphere(0.07, C.skin); h.position.set(x, -0.32, 0.05); g.add(h); const b = kit.roundedBox(0.14, 0.18, 0.06, 0.03, C.foam); b.position.set(x, -0.52, 0.05); g.add(b); } }),
    cast: (p, ctx) => { const old = (ctx.entities || []).filter((e) => e._champMate && !e.dead && e.alive !== false); while (old.length > 2) safe(() => old.shift().destroy()); for (const s of [-1, 1]) { const a = p.yaw + Math.PI / 2 * s; const e = safe(() => ctx.spawn('champ_rival_striker', { pos: [p.pos.x + Math.sin(a) * 2, p.pos.y + 0.3, p.pos.z + Math.cos(a) * 2], yawRad: p.yaw, props: { team: 'player' } })); if (e) e._champMate = true; } safe(() => ctx.audio.play('cheer', { pos: p.pos })); toast(ctx, 'Huddle up, team!'); return true; } }),
  SP({ id: 'champ_crowd_roar', label: 'Crowd Roar', color: C.yellow, glyph: 'R', mana: 35, cooldown: 6, tier: 1, tags: ['hype', 'knockback'],
    description: 'The crowd ROARS: +2 Hype stars and a shockwave that blows nearby foes and balls away from you.',
    buildMesh: icon((kit, g) => { for (let i = 0; i < 3; i++) { const t = kit.torus(0.08 + i * 0.06, 0.015, C.yellow); t.position.set(0, -0.5 - 0.08 - i * 0.06, 0.05); g.add(t); } }),
    cast: (p, ctx) => { hype(ctx, 40, 'Crowd Roar'); for (const e of safe(() => ctx.world.entitiesInRadius(p.pos, 7, (e) => (e.isEnemy || e.isProp) && !e.dead && !e.carriedBy)) || []) { const d = _f.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize(); if (e.isProp) { e.body.vel.set(d.x * 12, 6, d.z * 12); e.body.grounded = false; e.wake?.(); } else safe(() => e.onHit({ kind: 'blunt', damage: 1, knock: 12, from: p, dir: d.clone() }, ctx)); } safe(() => ctx.audio.play('cheer', { pos: p.pos, volume: 1 })); safe(() => ctx.particles.burst('confetti', p.pos.clone().setY(p.pos.y + 2), { count: 40 })); safe(() => ctx.particles.burst('ring', p.pos.clone().setY(p.pos.y + 0.4), { size: 7, color: C.yellow })); return true; } }),
];

// ------------------------------------------------------------------ costumes
export const COSTUMES = [
  defineCostume({ id: 'champ_star_striker', franchise: 'champ', label: 'Star Striker', colors: { body: C.track, accent: C.chalk, skin: 0xffd6a8, trim: C.gold },
    hat: (kit) => { const g = kit.group(); const hair = kit.blob(0.32, C.brown, undefined, 1.05, 0.55, 1.05); hair.position.y = -0.05; g.add(hair); const band = kit.cyl(0.33, 0.33, 0.08, C.chalk, 16); band.position.y = 0.02; g.add(band); return g; },
    back: (kit) => { const g = kit.group(); const n = kit.box(0.08, 0.35, 0.02, C.chalk); n.position.set(0.06, -0.6, 0.0); g.add(n); const n2 = kit.box(0.2, 0.06, 0.02, C.chalk); n2.position.set(0.0, -0.45, 0.0); g.add(n2); return g; } }),
  defineCostume({ id: 'champ_ace_server', franchise: 'champ', label: 'Ace Server', colors: { body: C.chalk, accent: C.lime, skin: 0xffd6a8, trim: C.lime },
    hat: (kit) => { const g = kit.group(); const v = kit.cyl(0.34, 0.34, 0.1, C.chalk, 16); g.add(v); const bill = kit.roundedBox(0.4, 0.03, 0.3, 0.01, C.lime); bill.position.set(0, 0.02, 0.32); g.add(bill); return g; },
    back: (kit) => { const g = kit.group(); const r = kit.torus(0.2, 0.03, C.track); r.rotation.x = 0; r.position.set(0, -0.7, 0); g.add(r); const h = kit.cyl(0.03, 0.03, 0.3, C.navy, 6); h.position.y = -0.95; g.add(h); return g; } }),
  defineCostume({ id: 'champ_golden_champ', franchise: 'champ', label: 'Golden Champ', colors: { body: C.gold, accent: C.track, skin: 0xffd6a8, trim: C.chalk },
    hat: (kit) => { const g = kit.group(); const l = kit.torus(0.3, 0.05, 0x6ab04a); l.rotation.x = Math.PI / 2; l.geometry.translate(0, -0.35, 0); l.position.y = 0.0; g.add(l); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const lf = kit.blob(0.06, 0x6ab04a, undefined, 1, 0.4, 1.8); lf.position.set(Math.sin(a) * 0.3, 0.02, Math.cos(a) * 0.3); lf.rotation.y = a; g.add(lf); } return g; },
    back: (kit) => { const g = kit.group(); const c = kit.box(0.65, 0.8, 0.04, C.track); c.position.y = -0.8; g.add(c); const m = medal(kit, 0.12); m.position.set(0, -0.55, 0.05); g.add(m); return g; } }),
].filter(Boolean);

export const MOUNTS = [bobsled, sprintbird, raceKart, iceBuffer, zorbBall, bmxBike, monsterTruck, jetSki].filter(Boolean);
export const RIDE_DEFS = [...MOUNTS, ...SPELLS].filter(Boolean);
