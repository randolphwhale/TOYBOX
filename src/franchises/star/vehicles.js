// star crafts & mounts (defineCraft / defineMount): the Starhopper Squadron's signature spacecraft.
// Models: front +Z, bottom-centre origin; crafts bank child 'vis', animate 'rotor' / 'thrust' if present (systems/flight.js).
import * as THREE from 'three';
import { defineCraft, defineMount, defineCostume } from '../../systems/api.js';
import { SF, CYAN, ORANGE, NAVY, RED, LIME, VIOLET, glowMat, glassMat, thruster, antenna, ringFlat } from './models.js';

const FR = 'star';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// position helper that keeps any rotation already set (unless rotations are passed)
function at(o, x = 0, y = 0, z = 0, rx, ry, rz) { o.position.set(x, y, z); if (rx !== undefined) o.rotation.set(rx, ry ?? 0, rz ?? 0); return o; }
const visWrap = (kit, ...kids) => { const vis = kit.group(...kids); vis.name = 'vis'; return kit.group(vis); };
// engine glow pod: nozzle extends from the mount point toward -Z, flame behind it (group named 'thrust' so flight.js scales it)
function engine(kit, r, len, c = ORANGE) {
  const F = SF(kit); const g = kit.group();
  const n = kit.cyl(r * 0.85, r, len, F.m('metal'), 14); n.rotation.x = -Math.PI / 2; g.add(n);
  const ring = kit.cyl(r * 1.08, r * 1.08, len * 0.2, F.m('accent'), 14); ring.rotation.x = -Math.PI / 2; ring.position.z = -len * 0.1; g.add(ring);
  const fl = kit.cone(r * 0.75, len * 1.6, glowMat(kit, c, 1.4), 12); fl.rotation.x = -Math.PI / 2; fl.castShadow = false;
  const th = kit.group(fl); th.name = 'thrust'; th.position.z = -len * 0.95; g.add(th);
  return g;
}
const H = Math.PI / 2; // rotation.x = H lays a lifted cyl/cone/capsule along +Z (axis height = position.y, starting at position.z)

// ---------------------------------------------------------------- Dart Fighter (agile starter fighter)
export const dart = defineCraft({ id: 'star_dart_fighter', franchise: FR, label: 'Dart Fighter', model: 'fighter', speed: { min: 6, cruise: 16, boost: 28 }, turn: { yaw: 1.9, pitch: 1.3 }, hull: 6, radius: 1.2, height: 1.1, tier: 1,
  tags: ['spaceship', 'fighter', 'starfighter', 'signature'], description: 'Nimble white-and-orange starfighter: twin cyan blasters (attack), boost (jump), brake (crouch)', seat: [0, 0.85, -0.1],
  weapons: [{ projectile: 'star_pip_bolt', rate: 7, mounts: [[-1.05, 0.45, 1.1], [1.05, 0.45, 1.1]] }],
  buildMesh(kit) {
    const F = SF(kit); const g = kit.group();
    g.add(at(kit.capsule(0.36, 1.8, F.m('hull')), 0, 0.55, -1.4, H, 0, 0));
    g.add(at(kit.cone(0.3, 0.75, F.m('accent'), 14), 0, 0.55, 1.0, H, 0, 0));
    const can = kit.sphere(0.32, glassMat(kit, 0x9feaff, 0.6)); can.scale.set(0.85, 0.75, 1.7); g.add(at(can, 0, 0.72, -0.35));
    for (const s of [-1, 1]) {
      g.add(at(F.panel(1.5, 0.1, 1.0, 'hull', 0.04), s * 1.0, 0.45, -0.55, 0, s * 0.3, 0));
      g.add(at(kit.box(1.3, 0.03, 0.22, F.m('accent')), s * 1.0, 0.555, -0.4, 0, s * 0.3, 0));
      g.add(at(F.panel(0.12, 0.5, 0.8, 'navy', 0.04), s * 1.72, 0.3, -0.95));
      g.add(at(kit.cyl(0.06, 0.06, 0.9, F.m('navy'), 8), s * 1.05, 0.5, -0.25, H, 0, 0));
      g.add(at(kit.sphere(0.07, glowMat(kit, CYAN)), s * 1.05, 0.44, 0.65));
      g.add(at(kit.box(0.06, 0.5, 0.45, F.m('accent')), s * 0.3, 0.8, -1.45, 0, 0, s * -0.35));
    }
    g.add(at(F.glowStrip(1.2, 'glow', 0.05), 0, 0.9, -1.15, 0, H, 0));
    g.add(at(engine(kit, 0.3, 0.4), 0, 0.55, -1.6));
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Nova Lancer (heavy rocket fighter)
export const lancer = defineCraft({ id: 'star_nova_lancer', franchise: FR, label: 'Nova Lancer', model: 'fighter', speed: { min: 8, cruise: 19, boost: 32 }, turn: { yaw: 1.5, pitch: 1.1 }, hull: 9, radius: 1.5, height: 1.2, tier: 2,
  tags: ['spaceship', 'fighter', 'heavy', 'rockets', 'signature'], description: 'Navy heavy fighter with forward-swept wings and homing rocket pods', seat: [0, 0.95, -0.2],
  weapons: [{ projectile: 'star_rocket', rate: 2.2, mounts: [[-1.5, 0.35, 0.6], [1.5, 0.35, 0.6]] }, { projectile: 'star_pulse_bolt', rate: 6, mounts: [[0, 0.4, 1.9]] }],
  buildMesh(kit) {
    const F = SF(kit); const g = kit.group();
    g.add(at(F.panel(0.95, 0.6, 2.8, 'navy', 0.25), 0, 0.3, -0.3));
    g.add(at(kit.cone(0.45, 1.0, F.m('hull'), 6), 0, 0.6, 1.05, H, 0, 0));
    const can = kit.sphere(0.3, glassMat(kit, 0xffd08a, 0.55)); can.scale.set(1, 0.7, 1.6); g.add(at(can, 0, 0.82, -0.1));
    g.add(at(F.trim(0.97, 0.1, 2.0, 'accent'), 0, 0.55, -0.5));
    for (const s of [-1, 1]) {
      g.add(at(F.panel(1.8, 0.1, 0.85, 'hull', 0.04), s * 1.25, 0.45, -0.5, 0, -s * 0.3, 0));
      g.add(at(F.trim(1.8, 0.05, 0.14, 'accent'), s * 1.3, 0.55, -0.12, 0, -s * 0.3, 0));
      g.add(at(kit.capsule(0.17, 0.8, F.m('accent')), s * 1.55, 0.42, -0.2, H, 0, 0));
      for (let i = 0; i < 3; i++) g.add(at(kit.sphere(0.045, glowMat(kit, RED)), s * 1.55 + (i - 1) * 0.08, 0.38, 0.93));
      g.add(at(kit.box(0.07, 0.7, 0.6, F.m('navy')), s * 0.42, 0.85, -1.45, 0, 0, s * -0.25));
      g.add(at(engine(kit, 0.22, 0.4, CYAN), s * 0.28, 0.6, -1.7));
    }
    g.add(at(F.glowStrip(0.8, 'glow', 0.05), 0, 0.92, -1.0, 0, H, 0));
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Comet Courier (VTOL hover shuttle)
export const shuttle = defineCraft({ id: 'star_comet_courier', franchise: FR, label: 'Comet Courier', model: 'hover', speed: { min: 0, cruise: 12, boost: 20 }, turn: { yaw: 2.0, pitch: 1 }, hull: 8, radius: 1.4, height: 1.4, tier: 1,
  tags: ['spaceship', 'shuttle', 'hover', 'vtol', 'signature'], description: 'Chunky hover shuttle: hovers and strafes between platforms (jump = rise, crouch = sink)', seat: [0, 1.05, 0.1],
  weapons: [{ projectile: 'star_pip_bolt', rate: 4, mounts: [[0, 0.5, 1.5]] }],
  buildMesh(kit) {
    const F = SF(kit); const g = kit.group();
    const hull = F.panel(1.8, 0.9, 2.4, 'hull', 0.4); at(hull, 0, 0.25, 0); g.add(hull);
    const band = F.trim(1.84, 0.18, 2.44, 'accent'); at(band, 0, 0.55, 0); g.add(band);
    const can = kit.sphere(0.55, glassMat(kit, 0x9feaff, 0.55)); can.scale.set(1.1, 0.7, 1.1); at(can, 0, 0.9, 0.55); g.add(can);
    const visorS = F.glowStrip(1.2, 'glow', 0.07); at(visorS, 0, 0.5, 1.22); g.add(visorS);
    for (const s of [-1, 1]) {
      const pod = kit.cyl(0.42, 0.5, 0.5, F.m('navy'), 16); at(pod, s * 1.25, 0.2, -0.3); g.add(pod);
      const glowR = kit.cyl(0.36, 0.36, 0.06, glowMat(kit, CYAN, 1.3), 16); at(glowR, s * 1.25, 0.14, -0.3); glowR.castShadow = false; g.add(glowR);
      const strut = kit.box(0.4, 0.12, 0.2, F.m('metal')); at(strut, s * 0.95, 0.45, -0.3); g.add(strut);
      const lamp = kit.sphere(0.07, glowMat(kit, s < 0 ? RED : LIME)); at(lamp, s * 0.92, 0.75, 0.9); g.add(lamp);
    }
    const ant = antenna(kit, 0.5); at(ant, -0.5, 1.15, -0.7); g.add(ant);
    g.add(at(engine(kit, 0.28, 0.35), 0, 0.7, -1.2));
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Mining Pod (heli-style pod with a claw)
export const miningPod = defineCraft({ id: 'star_mining_pod', franchise: FR, label: 'Mining Pod', model: 'heli', speed: { min: 0, cruise: 9, boost: 14 }, turn: { yaw: 2.2, pitch: 1 }, hull: 10, radius: 1.1, height: 1.6, tier: 1,
  tags: ['spaceship', 'pod', 'mining', 'claw'], description: 'Round yellow-orange mining pod with a claw arm and a cutting laser (attack)', seat: [0, 0.9, 0], riderPose: 'pilot',
  weapons: [{ projectile: 'star_pulse_bolt', rate: 5, spread: 2, mounts: [[0, 0.3, 1.2]] }],
  buildMesh(kit) {
    const F = SF(kit); const g = kit.group();
    const ball = kit.sphere(0.9, F.m(0xffb23a)); ball.scale.set(1, 0.9, 1); at(ball, 0, 0.1, 0); g.add(ball);
    const win = kit.sphere(0.55, glassMat(kit, 0x9feaff, 0.55)); win.scale.set(1, 0.85, 0.7); at(win, 0, 0.55, 0.45); g.add(win);
    const belt = ringFlat(kit, 0.92, 0.07, F.m('navy')); at(belt, 0, 0.9, 0); g.add(belt);
    // claw arm
    const arm = kit.box(0.14, 0.14, 0.8, F.m('metal')); at(arm, 0, 0.25, 0.9); g.add(arm);
    for (const s of [-1, 1]) { const c = kit.box(0.08, 0.35, 0.08, F.m('accent')); at(c, s * 0.14, 0.0, 1.3, 0.4, 0, s * 0.35); g.add(c); }
    // ring rotor guard + rotor
    const mast = kit.cyl(0.07, 0.07, 0.4, F.m('metal'), 6); at(mast, 0, 1.6, 0); g.add(mast);
    const guard = ringFlat(kit, 1.1, 0.05, glowMat(kit, CYAN, 0.9)); at(guard, 0, 2.0, 0); g.add(guard);
    const rotor = kit.group(); rotor.name = 'rotor'; rotor.position.y = 1.98;
    for (let i = 0; i < 3; i++) { const b = kit.box(2.0, 0.04, 0.2, F.m('navy')); b.rotation.y = (i * Math.PI) / 3; rotor.add(b); }
    g.add(rotor);
    for (const s of [-1, 1]) { const leg = kit.box(0.08, 0.5, 0.08, F.m('metal')); at(leg, s * 0.6, -0.25, 0, 0, 0, s * 0.3); g.add(leg); const ft = kit.box(0.3, 0.06, 0.6, F.m('navy')); at(ft, s * 0.75, -0.3, 0); g.add(ft); }
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Star Whale (living transport)
export const starWhale = defineCraft({ id: 'star_star_whale', franchise: FR, label: 'Star Whale', model: 'hover', speed: { min: 0, cruise: 8, boost: 13 }, turn: { yaw: 1.2, pitch: 0.8 }, hull: 20, radius: 2.2, height: 2, tier: 2,
  tags: ['creature', 'whale', 'transport', 'living'], description: 'Gentle cosmic whale: ride on its back across the void (slow, tough, glowing freckles)', seat: [0, 2.3, -0.3], riderPose: 'ride',
  buildMesh(kit) {
    const F = SF(kit); const g = kit.group();
    const body = kit.sphere(1.4, F.m(0x3b4ea8)); body.scale.set(1.0, 0.8, 1.9); at(body, 0, 0.2, 0); g.add(body);
    const belly = kit.sphere(1.25, F.m(0xbfe8ff)); belly.scale.set(0.9, 0.55, 1.7); at(belly, 0, 0.1, 0.15); g.add(belly);
    const eyes = kit.eyes(0.2, 0.9); at(eyes, 0, 1.3, 1.75); g.add(eyes);
    for (let i = 0; i < 10; i++) { const a = i * 2.39, y = 1.5 + Math.sin(i * 1.7) * 0.3; const d = kit.sphere(0.07, glowMat(kit, i % 3 ? CYAN : VIOLET, 1.2)); at(d, Math.sin(a) * 0.7, y + 0.6, Math.cos(a) * 1.6 - 0.2); d.castShadow = false; g.add(d); }
    const tail = kit.group(); tail.position.set(0, 1.2, -2.6);
    const flk = kit.box(2.0, 0.12, 0.7, F.m(0x3b4ea8)); at(flk, 0, 0, -0.3); tail.add(flk);
    const flkG = kit.box(2.04, 0.04, 0.2, glowMat(kit, CYAN, 0.9)); at(flkG, 0, 0.05, -0.6); tail.add(flkG); g.add(tail);
    for (const s of [-1, 1]) { const fin = kit.box(1.0, 0.1, 0.6, F.m(0x2c3a86)); at(fin, s * 1.5, 0.6, 0.6, 0, s * 0.4, s * -0.3); g.add(fin); }
    const saddle = F.panel(0.8, 0.18, 0.9, 'accent', 0.08); at(saddle, 0, 2.1, -0.3); g.add(saddle);
    const halo = ringFlat(kit, 0.35, 0.04, glowMat(kit, VIOLET, 1)); at(halo, 0, 2.6, 0.9); g.add(halo);
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Carrier Skiff (drivable deck you can stand on)
export const carrier = defineCraft({ id: 'star_carrier_skiff', franchise: FR, label: 'Carrier Skiff', model: 'hover', speed: { min: 0, cruise: 7, boost: 11 }, turn: { yaw: 1.3, pitch: 1 }, hull: 16, radius: 2.4, height: 1.2, tier: 2,
  tags: ['spaceship', 'carrier', 'platform', 'landing pad'], description: 'Mini carrier with a landing-pad deck: pilot it from the bridge tower', seat: [1.6, 1.85, -1.2],
  weapons: [{ projectile: 'star_pulse_bolt', rate: 4, mounts: [[-2, 0.8, 2.5], [2, 0.8, 2.5]] }],
  buildMesh(kit) {
    const F = SF(kit); const g = kit.group();
    const deck = F.panel(4.4, 0.5, 5.6, 'navy', 0.2); at(deck, 0, 0.4, 0); g.add(deck);
    const top = F.panel(4.2, 0.08, 5.4, 'hull', 0.04); at(top, 0, 0.9, 0); g.add(top);
    const pad = ringFlat(kit, 1.2, 0.08, glowMat(kit, CYAN, 1)); at(pad, -0.5, 0.99, 0.6); g.add(pad);
    for (const s of [-1, 1]) { const st = F.trim(4.3, 0.06, 0.2, 'accent'); at(st, 0, 0.95, s * 2.5); g.add(st); }
    const bridge = F.panel(0.9, 0.9, 1.2, 'hull', 0.15); at(bridge, 1.6, 0.95, -1.2); g.add(bridge);
    const bw = F.glowStrip(0.7, 'glow', 0.08); at(bw, 1.6, 1.6, -0.58); g.add(bw);
    const ant = antenna(kit, 0.7); at(ant, 1.9, 1.85, -1.5); g.add(ant);
    for (const x of [-1.4, 1.4]) { g.add(at(engine(kit, 0.35, 0.5), x, 0.6, -2.8)); }
    for (const [x, z] of [[-1.6, 2], [1.6, 2], [-1.6, -2], [1.6, -2]]) { const hv = kit.cyl(0.45, 0.45, 0.08, glowMat(kit, CYAN, 1.2), 14); at(hv, x, 0.32, z); hv.castShadow = false; g.add(hv); }
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Rocket Sled (ground mount)
export const rocketSled = defineMount({ id: 'star_rocket_sled', franchise: FR, label: 'Rocket Sled', gait: { walk: 7, run: 18, accel: 30, turn: 4.2 }, jump: { vel: 12, airJumps: 0, glide: true }, swim: 'none', radius: 0.8, height: 1.0, tier: 1,
  tags: ['sled', 'rocket', 'fast', 'ride'], description: 'Low rocket sled for moon-dust racing: hold jump in the air to glide, attack = rocket burst', seat: [0, 0.75, -0.2], riderPose: 'sit',
  buildMesh(kit) {
    const F = SF(kit); const g = kit.group();
    const body = F.panel(1.1, 0.45, 2.0, 'hull', 0.18); at(body, 0, 0.25, 0); g.add(body);
    g.add(at(kit.wedge(1.1, 0.45, 0.6, F.m('accent')), 0, 0.25, 1.3, 0, Math.PI, 0));
    for (const s of [-1, 1]) { const ski = kit.box(0.14, 0.08, 2.4, F.m('navy')); at(ski, s * 0.45, 0, 0.1); g.add(ski); const tipS = kit.box(0.14, 0.2, 0.1, F.m('navy')); at(tipS, s * 0.45, 0.04, 1.3, -0.6, 0, 0); g.add(tipS); }
    const seat = F.panel(0.6, 0.15, 0.6, 'navy', 0.05); at(seat, 0, 0.7, -0.2); g.add(seat);
    const st = F.glowStrip(0.9, 'glow', 0.05); at(st, 0, 0.5, 1.02); g.add(st);
    for (const s of [-1, 1]) { g.add(at(thruster(kit, 0.18, 0.3), s * 0.3, 0.5, -1.0, -H, 0, 0)); }
    return g;
  },
  ability(m, ctx) {
    const f = V(Math.sin(m.yaw), 0, Math.cos(m.yaw)); m.body.vel.x += f.x * 12; m.body.vel.z += f.z * 12; if (!m.body.grounded) m.body.vel.y = Math.max(m.body.vel.y, 4);
    try { ctx.audio?.play?.('thrust'); ctx.particles?.burst?.('ember', m.pos.clone().addScaledVector(f, -1.2).setY(m.pos.y + 0.5), { count: 10, color: ORANGE }); } catch (e) {}
  }, abilityCd: 1.2 });

// ---------------------------------------------------------------- Walker Loader (biped cargo mech mount)
export const walkerLoader = defineMount({ id: 'star_walker_loader', franchise: FR, label: 'Walker Loader', gait: { walk: 3.5, run: 7.5, accel: 18, turn: 3.6 }, jump: { vel: 11, airJumps: 0 }, swim: 'none', radius: 1.0, height: 2.6, tier: 2,
  tags: ['mech', 'loader', 'walker', 'robot'], description: 'Dockyard cargo walker: stomps foes flat, attack = shockwave ground slam', seat: [0, 2.0, -0.2], riderPose: 'pilot', protectsPlayer: true, ability: 'stomp',
  buildMesh(kit) {
    const F = SF(kit); const root = kit.group();
    for (const [name, x] of [['legL', -0.5], ['legR', 0.5]]) {
      const leg = kit.group(); leg.name = name; leg.position.set(x, 1.3, 0);
      const thigh = F.panel(0.32, 0.7, 0.4, 'navy', 0.08); at(thigh, 0, -0.7, 0); leg.add(thigh);
      const shin = F.panel(0.4, 0.6, 0.45, 'hull', 0.1); at(shin, 0, -1.25, 0.05); leg.add(shin);
      const foot = F.panel(0.55, 0.18, 0.8, 'accent', 0.05); at(foot, 0, -1.3, 0.12); leg.add(foot);
      root.add(leg);
    }
    const body = kit.group(); body.name = 'body'; body.position.y = 1.2; root.add(body);
    const cab = F.panel(1.5, 0.9, 1.2, 'hull', 0.2); body.add(cab);
    const cage = kit.box(1.1, 0.55, 0.05, glassMat(kit, 0x9feaff, 0.4)); at(cage, 0, 0.95, 0.4); body.add(cage);
    for (const s of [-1, 1]) {
      const bar = kit.box(0.06, 0.6, 0.06, F.m('accent')); at(bar, s * 0.58, 0.9, 0.4); body.add(bar);
      const arm = F.panel(0.25, 0.25, 1.0, 'navy', 0.06); at(arm, s * 0.9, 0.35, 0.35); body.add(arm);
      const fork = kit.box(0.08, 0.05, 0.9, F.m('metal')); at(fork, s * 0.9, 0.25, 1.15); body.add(fork);
      const haz = kit.box(0.02, 0.5, 1.0, F.m('accent')); at(haz, s * 0.76, 0.1, 0); body.add(haz);
    }
    const st = F.glowStrip(1.0, 'glow', 0.06); at(st, 0, 0.6, 0.61); body.add(st);
    const lamp = kit.sphere(0.1, glowMat(kit, ORANGE)); at(lamp, 0, 1.5, -0.2); body.add(lamp);
    return root;
  } });

// ---------------------------------------------------------------- extra costumes
export const ace = defineCostume({ id: 'star_ace_pilot', franchise: FR, label: 'Ace Pilot', colors: { body: 0xff8a1f, accent: 0x1f2a5c, skin: 0xffd6a8 }, face: 'goggles',
  hat(kit) { const F = SF(kit); const g = kit.group(); const h = kit.sphere(0.3, F.m('hull')); h.scale.set(1, 0.85, 1); g.add(h); const v = kit.box(0.42, 0.1, 0.06, glowMat(kit, CYAN)); at(v, 0, 0.2, 0.27); g.add(v); return g; },
  back(kit) { const F = SF(kit); const g = kit.group(); for (const x of [-0.12, 0.12]) { const t = kit.cyl(0.08, 0.08, 0.4, F.m('hull'), 10); at(t, x, -0.55, -0.12); g.add(t); } return g; } });
export const engineer = defineCostume({ id: 'star_deck_engineer', franchise: FR, label: 'Deck Engineer', colors: { body: 0xffd23f, accent: 0x1f2a5c, skin: 0xc68a5a }, face: 'happy',
  hat(kit) { const F = SF(kit); const g = kit.group(); const h = kit.cyl(0.26, 0.3, 0.16, F.m('accent'), 16); g.add(h); const l = kit.sphere(0.06, glowMat(kit, LIME)); at(l, 0, 0.05, 0.28); g.add(l); return g; } });

export const crafts = [dart, lancer, shuttle, miningPod, starWhale, carrier];
export const mounts = [rocketSled, walkerLoader];
export const costumes = [ace, engineer].filter(Boolean);
export default [...crafts, ...mounts].filter(Boolean);
