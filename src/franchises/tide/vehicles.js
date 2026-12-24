// tide mounts (defineMount), craft (defineCraft) and costumes (defineCostume).
// Boats: slow on land, fast on water (swimSpeed multiplier), float on any water volume incl. Tide Risers.
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume } from '../../systems/api.js';
import { T, C, plankDeck, tricorn, bandana, cannonBarrel, ball } from './models.js';

const FR = 'tide';
const _v = new THREE.Vector3();
const fwdOf = (m) => new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw));
// shots from a ridden mount: friendly (owner = player) and never hit the mount itself (spawner is skipped by projectileKit)
const fire = (ctx, id, from, dir, owner) => { try { const e = ctx.combat?.fire?.(id, { from, dir, owner }); const m = ctx.player?.mounted; if (e && m && !e.spawner) e.spawner = m; return e; } catch (e) { console.error(e); return null; } };
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };
// world point from mount-local offset
const local = (m, x, y, z) => { const s = Math.sin(m.yaw), c = Math.cos(m.yaw); return new THREE.Vector3(m.pos.x + x * c + z * s, m.pos.y + y, m.pos.z - x * s + z * c); };
const melee = (m, ctx, range, arc, dmg, kind = 'blunt', knock = 8) => { try { return ctx.combat?.meleeArc?.(local(m, 0, 0.8, 0.6), m.yaw, { range, arcDeg: arc, height: 2, hit: { kind, damage: dmg, knock }, owner: ctx.player }) || []; } catch (e) { return []; } };

function hullMesh(kit, F, len, wid, h, wood = C.darkwood) {
  const g = kit.group();
  const hull = kit.blob(wid * 0.5, wood, undefined, 1, h / (wid * 0.5) * 0.5, len / wid); hull.position.y = -h * 0.35; g.add(hull);
  const rim = kit.torus(wid * 0.5, 0.06, F.m('brass')); rim.geometry.translate(0, -wid * 0.5 - 0.06, 0); rim.rotation.x = Math.PI / 2; rim.scale.set(1, len / wid, 1); rim.position.y = h * 0.62; g.add(rim);
  const stripe = kit.torus(wid * 0.5, 0.07, F.m('sea')); stripe.geometry.translate(0, -wid * 0.5 - 0.07, 0); stripe.rotation.x = Math.PI / 2; stripe.scale.set(0.98, (len / wid) * 0.98, 1); stripe.position.y = h * 0.4; g.add(stripe);
  return g;
}

// ---------------------------------------------------------------- 1. Wave Rider (Summon Wave Rider spell; also placeable)
export const waveRider = defineMount({
  id: 'tide_wave_rider', franchise: FR, label: 'Wave Rider', gait: { walk: 6, run: 13, accel: 34, turn: 6 }, jump: { vel: 14, airJumps: 1 }, swim: 'surface', swimSpeed: 1.35, radius: 0.6, height: 0.6, riderPose: 'stand', tier: 3,
  tags: ['surf', 'board', 'water', 'magic'], seat: [0, 0.35, 0], description: 'A surfboard of living water: carves over the sea, hops twice, and splashes foes when you land. Attack = spray burst',
  ability(m, ctx) { const f = fwdOf(m); for (const a of [-0.25, 0, 0.25]) fire(ctx, 'tide_water_jet', local(m, 0, 0.6, 0.8), new THREE.Vector3(f.x * Math.cos(a) + f.z * Math.sin(a), 0.05, f.z * Math.cos(a) - f.x * Math.sin(a)), ctx.player); sfx(ctx, 'splash'); return 0.6; },
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    const board = kit.blob(0.45, kit.mat(0x7ff5e8, { transparent: true, opacity: 0.8 }), undefined, 1, 0.16, 2.6); body.add(board);
    const stripe = kit.box(0.08, 0.02, 2.0, F.m('light')); stripe.position.y = 0.14; body.add(stripe);
    const fin = kit.wedge(0.05, 0.3, 0.4, F.m('sea')); fin.position.set(0, -0.2, -0.9); body.add(fin);
    const foam = kit.sparkleRing(0.7, 0xf4fffd); foam.scale.set(1, 1, 1.8); foam.position.y = 0.05; body.add(foam);
    return root;
  },
});

// ---------------------------------------------------------------- 2. Sea Turtle (dives)
export const seaTurtle = defineMount({
  id: 'tide_sea_turtle', franchise: FR, label: 'Sea Turtle', gait: { walk: 2.5, run: 5, accel: 14, turn: 3.5 }, jump: { vel: 9 }, swim: 'dive', swimSpeed: 2.2, radius: 0.9, height: 1.0, tier: 1,
  tags: ['turtle', 'swim', 'underwater', 'dive'], description: 'Gentle giant turtle: plods on land, glides underwater (crouch = dive, jump = rise). Attack = shell spin',
  ability(m, ctx) { melee(m, ctx, 2.6, 360, 2, 'blunt', 10); sfx(ctx, 'whoosh'); fx(ctx, 'bubble', m.pos.clone().setY(m.pos.y + 0.6), { count: 12 }); m.yaw += Math.PI * 2; return 1.2; },
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.25; root.add(body);
    const shell = kit.blob(0.85, 0x3f9a5a, undefined, 1, 0.5, 1.15); body.add(shell);
    for (let i = 0; i < 7; i++) { const a = i * 0.9, rr = i ? 0.5 : 0; const sc = kit.blob(0.24, 0x6fbf5a, undefined, 1, 0.35, 1); sc.position.set(Math.sin(a) * rr, 0.36 - rr * 0.18, Math.cos(a) * rr); body.add(sc); }
    const belly = kit.blob(0.82, 0xf2d98d, undefined, 1, 0.18, 1.12); belly.position.y = -0.05; body.add(belly);
    const head = kit.group(); head.name = 'head'; head.position.set(0, 0.15, 0.95); body.add(head);
    const hd = kit.blob(0.25, 0x8fd0a0, undefined, 1, 0.85, 1.2); hd.position.y = -0.1; head.add(hd);
    const e = F.eyes('round'); e.scale.setScalar(0.7); e.position.set(0, 0.12, 0.22); head.add(e);
    for (const [nm, x, z, s] of [['legFL', -0.7, 0.55, 1], ['legFR', 0.7, 0.55, 1], ['legBL', -0.55, -0.6, 0.7], ['legBR', 0.55, -0.6, 0.7]]) {
      const l = kit.group(); l.name = nm; l.position.set(x, 0.3, z); root.add(l);
      const fl = kit.blob(0.28 * s, 0x8fd0a0, undefined, 1.6, 0.3, 0.8); fl.position.set(Math.sign(x) * 0.15, -0.3, 0); fl.rotation.y = Math.sign(x) * 0.4; l.add(fl);
    }
    const saddle = kit.roundedBox(0.6, 0.1, 0.5, 0.04, F.m('coral')); saddle.position.set(0, 0.68, -0.05); body.add(saddle);
    return root;
  },
});

// ---------------------------------------------------------------- 3. Skipjack (leaping fish)
export const skipjack = defineMount({
  id: 'tide_skipjack', franchise: FR, label: 'Skipjack', gait: { walk: 4, run: 9, accel: 30, turn: 5 }, jump: { vel: 17, airJumps: 1, glide: true }, swim: 'surface', swimSpeed: 1.6, radius: 0.6, height: 1.0, tier: 1,
  tags: ['fish', 'leap', 'jump', 'water'], description: 'Springy striped fish you ride like a pony: huge leaps out of the water, a mid-air flip, and fins to glide. Attack = tail slap',
  ability(m, ctx) { melee(m, ctx, 2.4, 200, 1, 'blunt', 12); sfx(ctx, 'splash', { pitch: 1.4 }); return 0.5; },
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.5; root.add(body);
    const b = kit.blob(0.45, 0x2a7f9e, undefined, 1, 0.9, 2.0); b.position.y = -0.4; body.add(b);
    const belly = kit.blob(0.4, 0xe8f6ff, undefined, 0.9, 0.6, 1.8); belly.position.set(0, -0.48, 0.05); body.add(belly);
    for (let i = 0; i < 3; i++) { const st = kit.box(0.9, 0.06, 0.1, 0x173f5a); st.position.set(0, 0.1, -0.4 + i * 0.35); st.rotation.x = 0.2; body.add(st); }
    const head = kit.group(); head.name = 'head'; head.position.set(0, -0.1, 0.8); body.add(head);
    const e = F.eyes('round'); e.scale.setScalar(0.8); e.position.set(0, 0.05, 0.05); head.add(e);
    const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, -0.05, -0.9); body.add(tail);
    const tf = kit.wedge(0.06, 0.8, 0.5, F.m('coral')); tf.position.set(0, -0.4, -0.3); tail.add(tf);
    for (const [nm, sx] of [['wingL', -1], ['wingR', 1]]) { const w = kit.group(); w.name = nm; w.position.set(sx * 0.42, -0.1, 0.2); const fn = kit.blob(0.3, F.m('coral'), undefined, 1.4, 0.12, 0.8); fn.position.x = sx * 0.3; w.add(fn); body.add(w); }
    const dorsal = kit.wedge(0.06, 0.4, 0.6, F.m('coral')); dorsal.position.set(0, 0.42, -0.4); body.add(dorsal);
    const saddle = kit.roundedBox(0.55, 0.1, 0.5, 0.04, F.m('brass')); saddle.position.set(0, 0.38, 0.05); body.add(saddle);
    return root;
  },
});

// ---------------------------------------------------------------- 4. Rowboat
export const rowboat = defineMount({
  id: 'tide_rowboat', franchise: FR, label: 'Rowboat', gait: { walk: 1.5, run: 3, accel: 10, turn: 2.5 }, jump: { vel: 6 }, swim: 'surface', swimSpeed: 2.6, radius: 0.9, height: 0.9, riderPose: 'sit', tier: 0,
  tags: ['boat', 'row', 'oar', 'water'], seat: [0, 0.45, -0.2], floatDepth: 0.25, description: 'Little dinghy: row across the bay (crawls on sand). Attack = oar bonk',
  ability(m, ctx) { melee(m, ctx, 2.6, 160, 1, 'blunt', 10); sfx(ctx, 'swing'); return 0.6; },
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    body.add(hullMesh(kit, F, 2.6, 1.3, 0.8));
    const deck = plankDeck(kit, 1.0, 2.0, 0.06); deck.position.y = 0.2; body.add(deck);
    for (const z of [0.5, -0.2]) { const seat = F.panel(1.1, 0.08, 0.3, 'wood', 0.03); seat.position.set(0, 0.38, z); body.add(seat); }
    for (const sx of [-1, 1]) { const oar = kit.cyl(0.04, 0.04, 1.8, C.plank, 6); oar.rotation.z = sx * 1.2; oar.position.set(sx * 0.55, 0.5, 0); body.add(oar); const bl = kit.box(0.08, 0.4, 0.2, C.plank); bl.position.set(sx * 1.35, 0.05, 0); body.add(bl); }
    const lamp = ball(kit, 0.1, F.m('glow')); lamp.position.set(0, 0.6, 1.1); body.add(lamp);
    return root;
  },
});

// ---------------------------------------------------------------- 5. Sloop (broadside)
export const sloop = defineMount({
  id: 'tide_sloop', franchise: FR, label: 'Brinebeard Sloop', gait: { walk: 1.2, run: 2.5, accel: 6, turn: 1.6 }, jump: { vel: 5 }, swim: 'surface', swimSpeed: 4.6, radius: 1.6, height: 2.2, riderPose: 'stand', protectsPlayer: true, tier: 3,
  tags: ['ship', 'boat', 'pirate', 'cannon', 'broadside', 'water'], seat: [0, 0.95, -1.2], floatDepth: 0.35, abilityCd: 1.6,
  description: 'Your own little pirate ship! Sails fast on water (crawls aground). Attack = BROADSIDE: cannons fire from both sides',
  ability(m, ctx) {
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw);
    for (const side of [-1, 1]) for (const z of [-0.6, 0.4, 1.4]) { const from = local(m, side * 1.4, 1.0, z); const dir = new THREE.Vector3(side * c, 0.25, -side * s).normalize(); fire(ctx, 'tide_cannonball_p', from, dir, ctx.player); fx(ctx, 'smoke', from, { count: 4 }); }
    sfx(ctx, 'cannon'); sfx(ctx, 'blast', { pitch: 0.7 }); try { ctx.camera?.shake?.(0.3, 250); } catch (e) {} return 1.6;
  },
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    body.add(hullMesh(kit, F, 5.2, 2.6, 1.6));
    const deck = plankDeck(kit, 2.2, 4.4, 0.12); deck.position.y = 0.6; body.add(deck);
    const bow = kit.cone(0.5, 1.4, C.darkwood, 6); bow.rotation.x = Math.PI / 2 - 0.25; bow.position.set(0, 0.9, 2.5); body.add(bow);
    for (const side of [-1, 1]) for (const z of [-0.6, 0.4, 1.4]) { const cb = cannonBarrel(kit, 0.7, 0.13); cb.rotation.y = side * Math.PI / 2; cb.position.set(side * 1.15, 0.85, z); body.add(cb); }
    const mast = kit.cyl(0.11, 0.13, 4.8, C.darkwood, 8); mast.position.set(0, 0.6, 0.6); body.add(mast);
    const yard = kit.cyl(0.06, 0.06, 2.6, C.darkwood, 6); yard.rotation.z = Math.PI / 2; yard.position.set(1.3, 4.6, 0.6); body.add(yard);
    const sail = kit.blob(1.2, C.sail, undefined, 1, 1.4, 0.25); sail.position.set(0, 1.9, 0.75); body.add(sail);
    for (let i = 0; i < 2; i++) { const st = kit.box(2.2, 0.25, 0.05, F.m('sea')); st.position.set(0, 2.8 + i * 0.7, 1.05); body.add(st); }
    const flag = kit.box(0.7, 0.4, 0.04, F.m('coral')); flag.position.set(0.35, 5.2, 0.6); body.add(flag);
    const wheel = kit.torus(0.3, 0.04, F.m('brass')); wheel.position.set(0, 1.0, -1.6); body.add(wheel);
    const lantern = ball(kit, 0.14, F.m('glow')); lantern.position.set(0, 1.3, -2.5); body.add(lantern);
    return root;
  },
});

// ---------------------------------------------------------------- 6. Cannon-raft
export const cannonRaft = defineMount({
  id: 'tide_cannon_raft', franchise: FR, label: 'Cannon-Raft', gait: { walk: 1.5, run: 3, accel: 8, turn: 2 }, jump: { vel: 6 }, swim: 'surface', swimSpeed: 2.8, radius: 1.2, height: 1.0, riderPose: 'stand', tier: 1,
  tags: ['raft', 'boat', 'cannon', 'water'], seat: [0, 0.45, -0.5], floatDepth: 0.2, abilityCd: 1.1, description: 'Buoyant log raft with one forward cannon. Attack = fire!',
  ability(m, ctx) { const f = fwdOf(m).setY(0.22).normalize(); const from = local(m, 0, 1.0, 1.3); fire(ctx, 'tide_cannonball_p', from, f, ctx.player); fx(ctx, 'smoke', from, { count: 6 }); sfx(ctx, 'cannon'); m.body.vel.addScaledVector(f, -3); return 1.1; },
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    for (let i = 0; i < 5; i++) { const log = kit.cyl(0.22, 0.22, 2.6, i % 2 ? C.darkwood : C.plank2, 10); log.geometry.translate(0, -1.3, 0); log.rotation.x = Math.PI / 2; log.position.set(-0.88 + i * 0.44, 0.1, 0); body.add(log); }
    for (const z of [-0.9, 0.9]) { const lash = kit.box(2.3, 0.08, 0.12, C.rope); lash.position.set(0, 0.3, z); body.add(lash); }
    const cn = cannonBarrel(kit, 1.0, 0.18); cn.position.set(0, 0.35, 0.6); body.add(cn);
    const pile = kit.group(); pile.position.set(0.7, 0.32, -0.8); body.add(pile); for (let i = 0; i < 3; i++) { const b = ball(kit, 0.13, C.iron); b.position.set((i - 1) * 0.2, 0.1, 0); pile.add(b); }
    const flag = kit.cyl(0.03, 0.03, 1.3, C.darkwood, 5); flag.position.set(-0.8, 0.3, -1); body.add(flag); const pen = kit.box(0.5, 0.3, 0.03, F.m('coral')); pen.position.set(-0.55, 1.35, -1); body.add(pen);
    return root;
  },
});

// ---------------------------------------------------------------- 7. Giant Crab Walker
export const crabWalker = defineMount({
  id: 'tide_crab_walker', franchise: FR, label: 'Giant Crab Walker', gait: { walk: 4, run: 9, accel: 28, turn: 5 }, jump: { vel: 12 }, swim: 'dive', swimSpeed: 0.8, radius: 1.0, height: 1.4, tier: 2,
  tags: ['crab', 'walker', 'pincer', 'beach'], description: 'Huge friendly crab: scuttles fast, walks along the sea floor. Attack = PINCER snap (2 damage, smashes crates)',
  ability(m, ctx) { const hits = melee(m, ctx, 2.6, 110, 2, 'crush', 9); sfx(ctx, 'clang', { pitch: 1.3 }); fx(ctx, 'slashArc', local(m, 0, 1, 1.4), { count: 3 }); m._snap = 0.25; return hits.length ? 0.4 : 0.6; },
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.75; root.add(body);
    const shell = kit.blob(0.85, C.crab, undefined, 1.3, 0.55, 1); shell.position.y = -0.2; body.add(shell);
    const belly = kit.blob(0.75, 0xffb08a, undefined, 1.2, 0.3, 0.9); belly.position.y = -0.3; body.add(belly);
    const head = kit.group(); head.name = 'head'; head.position.set(0, 0.3, 0.6); body.add(head);
    for (const sx of [-1, 1]) { const st = kit.cyl(0.04, 0.04, 0.4, C.crab, 5); st.position.set(sx * 0.25, 0, 0); head.add(st); const ey = ball(kit, 0.12, 0xffffff); ey.position.set(sx * 0.25, 0.45, 0); head.add(ey); const pu = ball(kit, 0.06, 0x111111); pu.position.set(sx * 0.25, 0.46, 0.09); head.add(pu); }
    for (const sx of [-1, 1]) { const c = kit.group(); c.position.set(sx * 0.95, 0, 0.7); body.add(c); const arm = kit.cyl(0.1, 0.12, 0.5, C.crab, 6); arm.rotation.x = Math.PI / 2; c.add(arm); const p1 = kit.blob(0.3, C.crab, undefined, 1, 0.7, 1.4); p1.position.set(0, -0.2, 0.6); c.add(p1); const p2 = kit.blob(0.16, 0xff8a6a, undefined, 1, 0.5, 1.4); p2.position.set(0, 0, 0.75); c.add(p2); }
    for (const [nm, sx, z] of [['legFL', -1, 0.3], ['legFR', 1, 0.3], ['legBL', -1, -0.3], ['legBR', 1, -0.3]]) {
      const l = kit.group(); l.name = nm; l.position.set(sx * 0.9, 0.75, z); root.add(l);
      const up = kit.cyl(0.07, 0.06, 0.6, C.crab, 6); up.rotation.z = sx * 1.0; up.position.set(sx * 0.0, -0.1, 0); l.add(up);
      const lo = kit.cyl(0.06, 0.03, 0.75, 0xd9502f, 6); lo.position.set(sx * 0.5, -0.75, 0); l.add(lo);
    }
    const saddle = kit.roundedBox(0.7, 0.12, 0.55, 0.05, F.m('sea')); saddle.position.set(0, 0.28, -0.1); body.add(saddle);
    return root;
  },
});

// ---------------------------------------------------------------- 8. Bathy-Bulb submarine (torpedoes)
export const bathyBulb = defineMount({
  id: 'tide_bathy_bulb', franchise: FR, label: 'Bathy-Bulb Sub', gait: { walk: 1.5, run: 3, accel: 10, turn: 2.5 }, jump: { vel: 7 }, swim: 'dive', swimSpeed: 3.2, radius: 1.0, height: 1.8, riderPose: 'sit', protectsPlayer: true, tier: 3,
  tags: ['submarine', 'sub', 'underwater', 'torpedo', 'dive'], seat: [0, 0.6, 0], abilityCd: 1.2, description: 'Brass bubble-sub: dive deep (crouch), rise (jump). Attack = homing torpedo + sonar ping that reveals foes',
  ability(m, ctx) { const f = fwdOf(m); fire(ctx, 'tide_torpedo', local(m, 0, 0.6, 1.3), f, ctx.player); sfx(ctx, 'whoosh', { pitch: 0.6 }); fx(ctx, 'ring', m.pos.clone().setY(m.pos.y + 0.8), { size: 10, color: 0x7ff5e8 }); for (const e of ctx.world?.entitiesInRadius?.(m.pos, 20, (e) => e.isEnemy && !e.dead) || []) { try { e.showAlert?.(1); } catch (err) {} } return 1.2; },
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; root.add(body);
    const hull = kit.blob(0.95, F.m('brass'), undefined, 1, 0.9, 1.3); body.add(hull);
    const dome = kit.sphere(0.6, kit.mat(0x9ff5ff, { transparent: true, opacity: 0.45 })); dome.position.set(0, 1.0, 0.2); dome.castShadow = false; body.add(dome);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const r = ball(kit, 0.06, 0xa8782a); r.position.set(Math.sin(a) * 0.98, 0.9, Math.cos(a) * 1.25); body.add(r); }
    const port = kit.torus(0.25, 0.05, F.m('sea')); port.position.set(0, 0.6, 1.2); body.add(port);
    const prop = kit.group(); prop.name = 'tail'; prop.position.set(0, 0.85, -1.3); body.add(prop); for (let i = 0; i < 3; i++) { const b = kit.box(0.1, 0.5, 0.04, F.m('coral')); b.rotation.z = (i / 3) * Math.PI * 2; prop.add(b); }
    const peri = kit.cyl(0.05, 0.05, 0.8, C.iron, 6); peri.position.set(0.3, 1.4, -0.1); body.add(peri); const lamp = ball(kit, 0.12, F.m('glow')); lamp.position.set(0, 1.0, 1.25); body.add(lamp);
    for (const sx of [-1, 1]) { const fin = kit.wedge(0.5, 0.06, 0.5, F.m('sea')); fin.position.set(sx * 1.0, 0.7, -0.6); body.add(fin); }
    return root;
  },
});

// ---------------------------------------------------------------- 9. Wave Dancer (finned leaper: triple jump through rings)
export const waveDancer = defineMount({
  id: 'tide_wave_dancer', franchise: FR, label: 'Wave Dancer', gait: { walk: 5, run: 12, accel: 34, turn: 5.5 }, jump: { vel: 15, airJumps: 2, glide: true }, swim: 'dive', swimSpeed: 1.8, radius: 0.7, height: 1.2, tier: 2,
  tags: ['dolphin', 'leap', 'swim', 'rings', 'water'], description: 'Sleek finned leaper: dives and breaches, triple jumps, glides on its fins. Attack = nose bump',
  ability: 'charge',
  buildMesh: (kit) => {
    const F = T(kit); const root = kit.group(); const body = kit.group(); body.name = 'body'; body.position.y = 0.6; root.add(body);
    const b = kit.blob(0.48, 0x5fb0d8, undefined, 1, 0.9, 2.3); b.position.y = -0.45; body.add(b);
    const belly = kit.blob(0.42, 0xeaf6ff, undefined, 0.9, 0.55, 2.0); belly.position.set(0, -0.55, 0.1); body.add(belly);
    const head = kit.group(); head.name = 'head'; head.position.set(0, -0.05, 1.0); body.add(head);
    const snout = kit.blob(0.16, 0x5fb0d8, undefined, 1, 0.8, 1.6); snout.position.set(0, -0.2, 0.25); head.add(snout);
    const e = F.eyes('round'); e.scale.setScalar(0.7); e.position.set(0, 0.06, 0.05); head.add(e);
    const dorsal = kit.wedge(0.08, 0.5, 0.6, 0x3f86b0); dorsal.position.set(0, 0.35, -0.3); body.add(dorsal);
    const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, -0.1, -1.05); body.add(tail); const fl = kit.blob(0.3, 0x3f86b0, undefined, 1.8, 0.15, 0.7); fl.position.set(0, -0.08, -0.2); tail.add(fl);
    for (const [nm, sx] of [['wingL', -1], ['wingR', 1]]) { const w = kit.group(); w.name = nm; w.position.set(sx * 0.4, -0.3, 0.3); const fn = kit.blob(0.3, 0x3f86b0, undefined, 1.5, 0.12, 0.8); fn.position.x = sx * 0.3; w.add(fn); body.add(w); }
    const harness = kit.torus(0.48, 0.05, F.m('coral')); harness.rotation.x = Math.PI / 2; harness.geometry.translate(0, -0.53, 0); harness.position.set(0, 0, 0.1); body.add(harness);
    return root;
  },
});

// ---------------------------------------------------------------- craft
export const gullGlider = defineCraft({
  id: 'tide_gull_glider', riderPose: 'stand', franchise: FR, label: 'Gull Glider', model: 'plane', speed: { min: 6, cruise: 14, boost: 22 }, turn: { yaw: 1.8, pitch: 1.2 }, hull: 4, radius: 1.2, height: 1.0, tier: 2,
  tags: ['glider', 'plane', 'gull', 'kite', 'fly'], description: 'Canvas-and-driftwood glider with gull wings: soar over the bay, pop corks at foes',
  weapons: [{ projectile: 'tide_cork', rate: 4, mounts: [[-0.4, 0.4, 1.0], [0.4, 0.4, 1.0]] }],
  buildMesh: (kit) => {
    const F = T(kit); const vis = kit.group(); vis.name = 'vis';
    const fus = kit.blob(0.32, C.plank, undefined, 1, 0.9, 3.2); fus.position.y = 0.2; vis.add(fus);
    for (const sx of [-1, 1]) { const w = kit.box(2.4, 0.08, 0.8, C.sail); w.position.set(sx * 1.35, 0.6, 0.1); w.rotation.z = sx * 0.12; vis.add(w); const tip = kit.box(0.5, 0.09, 0.6, 0x3a4450); tip.position.set(sx * 2.5, 0.75, 0.05); tip.rotation.z = sx * 0.12; vis.add(tip); }
    const tailW = kit.box(1.2, 0.06, 0.4, C.sail); tailW.position.set(0, 0.55, -1.0); vis.add(tailW);
    const fin = kit.wedge(0.06, 0.5, 0.5, F.m('coral')); fin.position.set(0, 0.55, -1.05); vis.add(fin);
    const head = ball(kit, 0.24, 0xffffff); head.position.set(0, 0.55, 1.15); vis.add(head); const beak = kit.cone(0.08, 0.3, 0xffb020, 6); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.55, 1.4); vis.add(beak);
    const e = F.eyes('round'); e.scale.setScalar(0.5); e.position.set(0, 0.68, 1.33); vis.add(e);
    const prop = kit.group(); prop.name = 'prop'; prop.position.set(0, 0.35, -1.45); vis.add(prop); for (let i = 0; i < 2; i++) { const b = kit.box(0.9, 0.1, 0.03, C.darkwood); b.rotation.z = i * Math.PI / 2; prop.add(b); }
    return kit.group(vis);
  },
});
export const jetSkiff = defineCraft({
  id: 'tide_jet_skiff', franchise: FR, label: 'Spout Skiff', model: 'hover', water: true, speed: { min: 0, cruise: 14, boost: 22 }, turn: { yaw: 2.2, pitch: 1 }, hull: 5, radius: 0.9, height: 0.9, tier: 1,
  tags: ['boat', 'jetski', 'water', 'skiff'], description: 'Whale-spout powered skiff: skims across any water (jump = hop), crawls on land. Attack = blunderbuss bow gun',
  weapons: [{ projectile: 'tide_pellet', rate: 3, spread: 0.12, mounts: [[0, 0.6, 1.2], [0.15, 0.6, 1.2], [-0.15, 0.6, 1.2]] }],
  buildMesh: (kit) => {
    const F = T(kit); const vis = kit.group(); vis.name = 'vis';
    vis.add(hullMesh(kit, F, 2.4, 1.1, 0.7, F.m('coral')));
    const seat = kit.roundedBox(0.5, 0.2, 0.7, 0.05, C.plank); seat.position.set(0, 0.3, -0.3); vis.add(seat);
    const bars = kit.cyl(0.04, 0.04, 0.9, F.m('brass'), 6); bars.rotation.z = Math.PI / 2; bars.position.set(0.45, 0.85, 0.5); vis.add(bars);
    const gun = cannonBarrel(kit, 0.5, 0.09); gun.position.set(0, 0.5, 0.9); vis.add(gun);
    const spout = kit.cyl(0.18, 0.1, 0.3, F.m('glow'), 8); spout.rotation.x = -Math.PI / 2; spout.position.set(0, 0.25, -1.15); spout.name = 'thrust'; vis.add(spout);
    return kit.group(vis);
  },
});

// ---------------------------------------------------------------- costumes
export const captainCostume = defineCostume({
  id: 'tide_captain', franchise: FR, label: 'Captain Brinebeard', colors: { body: 0x7a1f3a, accent: 0x2a2340, skin: 0xffd0a6 }, face: 'grin',
  hat: (kit) => { const g = kit.group(); const h = tricorn(kit, 1.25); h.position.y = 0.02; g.add(h); const feather = kit.cone(0.06, 0.45, 0xff7f6e, 6); feather.position.set(-0.2, 0.2, -0.05); feather.rotation.z = 0.9; g.add(feather); return g; },
  back: (kit) => { const F = T(kit); const g = kit.group(); const coat = kit.box(0.62, 0.8, 0.05, 0x7a1f3a); coat.position.y = -0.8; g.add(coat); const trim = kit.box(0.64, 0.06, 0.06, F.m('brass')); trim.position.y = -0.8; g.add(trim); return g; },
});
export const diverCostume = defineCostume({
  id: 'tide_deep_diver', franchise: FR, label: 'Deep Diver', colors: { body: 0x2a7f9e, accent: 0xc9a43a, skin: 0xffd0a6 }, face: 'happy',
  hat: (kit) => { const F = T(kit); const g = kit.group(); const helm = kit.sphere(0.42, F.m('brass')); helm.position.y = -0.3; g.add(helm); const glass = kit.cyl(0.22, 0.22, 0.06, kit.mat(0x9ff5ff, { transparent: true, opacity: 0.6 }), 16); glass.rotation.x = Math.PI / 2; glass.position.set(0, 0.0, 0.4); g.add(glass); const rim = kit.torus(0.22, 0.04, F.m('brass')); rim.geometry.translate(0, -0.26, 0); rim.position.set(0, 0.0, 0.42); g.add(rim); for (const sx of [-1, 1]) { const p = kit.cyl(0.09, 0.09, 0.1, F.m('brass'), 10); p.rotation.z = Math.PI / 2; p.position.set(sx * 0.42, -0.05, 0); g.add(p); } return g; },
  back: (kit) => { const F = T(kit); const g = kit.group(); for (const sx of [-1, 1]) { const tank = kit.cyl(0.11, 0.11, 0.55, F.m('coral'), 10); tank.position.set(sx * 0.13, -0.55, -0.05); g.add(tank); } return g; },
});
export const deckhandCostume = defineCostume({
  id: 'tide_deckhand', franchise: FR, label: 'Striped Deckhand', colors: { body: 0x2a7f9e, accent: 0xd94a3a, skin: 0xffd0a6 }, face: 'happy',
  hat: (kit) => { const g = kit.group(); const b = bandana(kit, 1.05, C.sash); b.position.y = -0.1; g.add(b); return g; },
  back: (kit) => { const g = kit.group(); const pack = kit.cyl(0.18, 0.18, 0.5, C.darkwood, 10); pack.position.set(0, -0.6, -0.05); g.add(pack); const band = kit.cyl(0.19, 0.19, 0.05, C.iron, 10); band.position.set(0, -0.4, -0.05); g.add(band); return g; },
});

export const MOUNTS = [waveRider, seaTurtle, skipjack, rowboat, sloop, cannonRaft, crabWalker, bathyBulb, waveDancer, gullGlider, jetSkiff];
export const COSTUMES = [captainCostume, diverCostume, deckhandCostume];
