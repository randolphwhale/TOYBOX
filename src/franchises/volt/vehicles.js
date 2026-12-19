// volt vehicles & mounts (defineCraft / defineMount) + the Voltage Vigilante costume.
import * as THREE from 'three';
import { defineCraft, defineMount, defineCostume } from '../../systems/api.js';
import { VF, C, glowM, ghostM, neonBar, neonRing } from './models.js';
import { addFlow } from './flow.js';

const FR = 'volt';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const visWrap = (kit, ...kids) => { const vis = kit.group(...kids); vis.name = 'vis'; return kit.group(vis); };

// ---------------------------------------------------------------- Hoverbike
export const hoverbike = defineCraft({ id: 'volt_hoverbike', franchise: FR, label: 'Hoverbike', model: 'hover', speed: { min: 0, cruise: 18, boost: 30 }, turn: { yaw: 2.4, pitch: 1 }, hull: 6, radius: 1.1, height: 1.1, tier: 1, tags: ['bike', 'hover', 'fast'],
  description: 'Sleek neon hoverbike: skims rooftops (jump = rise, crouch = sink, attack = plasma)', seat: [0, 0.95, -0.1],
  weapons: [{ projectile: 'volt_plasma_bolt', rate: 8, mounts: [[-0.4, 0.6, 1.3], [0.4, 0.6, 1.3]] }],
  buildMesh(kit) {
    const F = VF(kit); const g = kit.group();
    const body = kit.capsule(0.35, 1.6, F.m('dark')); body.rotation.x = Math.PI / 2; body.position.set(0, 0.55, -0.9); g.add(body);
    const nose = kit.cone(0.36, 0.7, F.m('magenta'), 12); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.55, 1.1); g.add(nose);
    const seat = F.panel(0.5, 0.15, 0.8, 'asphalt', 0.06); seat.position.set(0, 0.85, -0.2); g.add(seat);
    const bars = kit.box(0.9, 0.06, 0.06, F.m('metal')); bars.position.set(0, 1.15, 0.55); g.add(bars);
    const shield = kit.box(0.6, 0.35, 0.05, ghostM(kit, 'cyan', 0.45)); shield.position.set(0, 1.1, 0.7); shield.rotation.x = -0.5; g.add(shield);
    for (const z of [-0.8, 0.7]) { const pad = kit.cyl(0.42, 0.5, 0.12, glowM(kit, 'cyan', 1.2), 16); pad.position.set(0, 0.15, z); g.add(pad); }
    g.add(neonBar(kit, V(-0.36, 0.55, -1.4), V(-0.36, 0.55, 1.0), 'acid', 0.04)); g.add(neonBar(kit, V(0.36, 0.55, -1.4), V(0.36, 0.55, 1.0), 'acid', 0.04));
    const tail = kit.box(0.5, 0.3, 0.1, glowM(kit, 'magenta')); tail.position.set(0, 0.6, -1.5); g.add(tail);
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Rooftop Copter
export const copter = defineCraft({ id: 'volt_rooftop_copter', franchise: FR, label: 'Rooftop Copter', model: 'heli', speed: { min: 0, cruise: 13, boost: 20 }, turn: { yaw: 1.8, pitch: 1 }, hull: 8, radius: 1.4, height: 1.8, tier: 2, tags: ['helicopter', 'flying'],
  description: 'Bubble-canopy news copter: hover between towers (jump = up, crouch = down)', seat: [0, 0.75, 0.1],
  buildMesh(kit) {
    const F = VF(kit); const g = kit.group();
    const cab = kit.blob(0.9, F.m('acid'), undefined, 1, 0.8, 1.3); cab.position.y = 0.3; g.add(cab);
    const glass = kit.blob(0.7, ghostM(kit, 'cyan', 0.45), undefined, 1, 0.7, 1); glass.position.set(0, 0.85, 0.45); g.add(glass);
    const boom = kit.cyl(0.12, 0.08, 2.2, F.m('dark'), 8); boom.rotation.x = -Math.PI / 2; boom.position.set(0, 0.9, -0.9); g.add(boom);
    const fin = kit.box(0.06, 0.6, 0.4, F.m('magenta')); fin.position.set(0, 0.9, -3.0); g.add(fin);
    const mast = kit.cyl(0.06, 0.06, 0.4, F.m('metal'), 6); mast.position.y = 1.7; g.add(mast);
    const rotor = kit.group(); rotor.name = 'rotor'; rotor.position.y = 2.1; for (let i = 0; i < 3; i++) { const b = kit.box(3.6, 0.04, 0.2, F.m('dark')); b.rotation.y = (i * Math.PI) / 3; rotor.add(b); } g.add(rotor);
    for (const x of [-0.6, 0.6]) { const sk = kit.box(0.08, 0.08, 1.8, F.m('metal')); sk.position.set(x, 0, 0); g.add(sk); g.add(neonBar(kit, V(x, 0.09, -0.9), V(x, 0.09, 0.9), 'magenta', 0.04)); }
    const lamp = kit.sphere(0.1, glowM(kit, 'red')); lamp.position.set(0, 1.2, -3.1); g.add(lamp);
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Delivery Drone platform
export const droneDeck = defineCraft({ id: 'volt_delivery_drone', franchise: FR, label: 'Delivery Drone', model: 'hover', speed: { min: 0, cruise: 9, boost: 14 }, turn: { yaw: 2, pitch: 1 }, hull: 4, radius: 1.2, height: 0.8, tier: 1, tags: ['drone', 'platform', 'flying'],
  description: 'Stand on a cargo drone and steer it through the sky (slow but steady)', seat: [0, 0.7, 0],
  buildMesh(kit) {
    const F = VF(kit); const g = kit.group(); const deck = F.panel(1.8, 0.25, 1.8, 'light', 0.08); deck.position.y = 0.35; g.add(deck);
    const stripe = kit.box(1.82, 0.06, 0.3, glowM(kit, 'acid')); stripe.position.y = 0.55; g.add(stripe);
    for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) { const arm = kit.box(0.5, 0.06, 0.06, F.m('dark')); arm.position.set(x * 0.8, 0.45, z * 0.8); arm.rotation.y = Math.atan2(x, z); g.add(arm); const r = neonRing(kit, 0.5, 0.04, 'cyan'); r.position.set(x, 0.42, z); g.add(r); const prop = kit.box(0.8, 0.02, 0.08, F.m('dark')); prop.position.set(x, 0.5, z); g.add(prop); }
    const box = F.panel(0.6, 0.4, 0.6, 'magenta', 0.08); box.position.set(0, 0, 0); g.add(box);
    return visWrap(kit, g);
  } });

// ---------------------------------------------------------------- Mono-wheel (mount)
export const monowheel = defineMount({ id: 'volt_monowheel', franchise: FR, label: 'Mono-Wheel', gait: { walk: 7, run: 17, accel: 26, turn: 4.5 }, jump: { vel: 13, airJumps: 0 }, swim: 'none', radius: 0.8, height: 1.6, tier: 1, tags: ['wheel', 'fast', 'ride'],
  description: 'Giant glowing single wheel: blistering speed, wide turns', seat: [0, 1.15, 0], riderPose: 'sit',
  buildMesh(kit) {
    const F = VF(kit); const g = kit.group(); const wheel = kit.group(); wheel.name = 'spin'; wheel.position.y = 0.8;
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.12, 8, 28), F.m('dark')); tyre.rotation.y = Math.PI / 2; wheel.add(tyre);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.04, 6, 28), glowM(kit, 'magenta', 1.3)); rim.rotation.y = Math.PI / 2; wheel.add(rim);
    for (let i = 0; i < 4; i++) { const s = kit.box(0.04, 1.2, 0.04, glowM(kit, 'cyan')); s.position.y = -0.6; const w = kit.group(s); w.rotation.x = (i * Math.PI) / 4; wheel.add(w); }
    g.add(wheel); const seat = F.panel(0.45, 0.15, 0.5, 'asphalt', 0.06); seat.position.set(0, 1.0, 0); g.add(seat);
    const fork = kit.box(0.08, 0.3, 0.08, F.m('metal')); fork.position.set(0, 0.8, 0); g.add(fork);
    const lamp = kit.box(0.3, 0.1, 0.06, glowM(kit, 'acid', 1.5)); lamp.position.set(0, 0.9, 0.78); g.add(lamp);
    return g;
  },
  ability(m, ctx) { if (!m.body?.grounded) return; const f = V(Math.sin(m.yaw), 0, Math.cos(m.yaw)); m.body.vel.x += f.x * 10; m.body.vel.z += f.z * 10; try { ctx.audio?.play?.('thrust'); ctx.particles?.burst?.('trail', m.pos.clone().setY(m.pos.y + 0.3), { count: 8, color: C.magenta }); } catch (e) {} addFlow(ctx, 5, 'boost'); } });

// ---------------------------------------------------------------- Mag-Lev Board (mount)
export const maglev = defineMount({ id: 'volt_maglev_board', franchise: FR, label: 'Mag-Lev Board', gait: { walk: 6, run: 15, accel: 34, turn: 6 }, jump: { vel: 15, airJumps: 1, glide: true }, swim: 'surface', radius: 0.6, height: 0.6, tier: 2, tags: ['board', 'hover', 'glide', 'grind'],
  description: 'Hover-board: double jump, glide (hold jump), floats on water. Attack = surge to the nearest grind cable', seat: [0, 0.45, 0], riderPose: 'stand',
  buildMesh(kit) {
    const F = VF(kit); const g = kit.group(); const deck = kit.roundedBox(0.7, 0.1, 1.7, 0.05, F.m('asphalt')); deck.position.y = 0.3; g.add(deck);
    const top = kit.box(0.6, 0.02, 1.5, glowM(kit, 'magenta', 0.6)); top.position.y = 0.4; g.add(top);
    for (const z of [-0.6, 0.6]) { const pad = kit.cyl(0.25, 0.3, 0.08, glowM(kit, 'cyan', 1.4), 12); pad.position.set(0, 0.2, z); g.add(pad); }
    g.add(neonBar(kit, V(-0.36, 0.33, -0.85), V(-0.36, 0.33, 0.85), 'acid', 0.03)); g.add(neonBar(kit, V(0.36, 0.33, -0.85), V(0.36, 0.33, 0.85), 'acid', 0.03));
    return g;
  },
  ability(m, ctx) {
    const list = ctx.world?.entitiesInRadius?.(m.pos, 14, (e) => /grind_rail|grind_cable|kunai_cable/.test(e.part?.type || '')) || [];
    if (!list.length) { try { ctx.game?.toast?.('No cable in range'); } catch (e) {} return; }
    list.sort((a, b) => a.pos.distanceTo(m.pos) - b.pos.distanceTo(m.pos)); const c = list[0];
    const to = V(c.pos.x - m.pos.x, c.pos.y + 1.6 - m.pos.y, c.pos.z - m.pos.z); const t = 0.5;
    m.body.vel.set(to.x / t, to.y / t + 0.5 * 40 * t, to.z / t); m.body.grounded = false; m.yaw = Math.atan2(to.x, to.z);
    try { ctx.audio?.play?.('zap', { pitch: 1.5 }); } catch (e) {} addFlow(ctx, 8, 'maglev');
  } });

// ---------------------------------------------------------------- Mech suit "Tall Order" (mount)
export const mechSuit = defineMount({ id: 'volt_mech_tall_order', franchise: FR, label: 'Mech Suit "Tall Order"', gait: { walk: 3.5, run: 7, accel: 18, turn: 3.5 }, jump: { vel: 12, airJumps: 0 }, swim: 'none', radius: 1.0, height: 2.8, tier: 3, tags: ['mech', 'robot', 'punch'],
  description: 'Climb into a hulking city mech: attack fires a rocket fist that smashes enemies', seat: [0, 1.9, -0.1], riderPose: 'pilot', protectsPlayer: true,
  buildMesh(kit) {
    const F = VF(kit); const g = kit.group();
    for (const x of [-0.5, 0.5]) { const l = F.panel(0.5, 1.2, 0.6, 'asphalt', 0.1); l.position.x = x; g.add(l); const f = F.panel(0.6, 0.2, 0.9, 'dark', 0.05); f.position.set(x, 0, 0.1); g.add(f); }
    const hull = F.panel(1.7, 1.1, 1.3, 'acid', 0.25); hull.position.y = 1.1; g.add(hull);
    const cock = kit.box(1.2, 0.6, 0.06, ghostM(kit, 'cyan', 0.35)); cock.position.set(0, 2.0, 0.55); g.add(cock);
    for (const x of [-1.05, 1.05]) { const a = F.panel(0.45, 1.1, 0.5, 'dark', 0.1); a.position.set(x, 0.9, 0.1); g.add(a); const fist = F.panel(0.6, 0.5, 0.6, 'magenta', 0.15); fist.position.set(x, 0.55, 0.3); g.add(fist); }
    g.add(neonBar(kit, V(-0.85, 1.1, 0.66), V(0.85, 1.1, 0.66), 'magenta', 0.06));
    const lamp = kit.sphere(0.1, glowM(kit, 'red')); lamp.position.set(0.6, 2.25, 0.4); g.add(lamp);
    return g;
  },
  ability(m, ctx) {
    const from = V(m.pos.x + Math.sin(m.yaw) * 1.2, m.pos.y + 1.2, m.pos.z + Math.cos(m.yaw) * 1.2);
    ctx.combat?.fire?.('volt_rail_slug', { from, dir: V(Math.sin(m.yaw), 0, Math.cos(m.yaw)), owner: ctx.player });
    ctx.combat?.meleeArc?.(m.pos, m.yaw, { range: 2.6, arcDeg: 90, owner: ctx.player, hit: { kind: 'blunt', damage: 3, knock: 14 } });
    try { ctx.audio?.play?.('blast'); ctx.particles?.burst?.('muzzle', from, { count: 10, size: 1 }); ctx.camera?.shake?.(0.2, 150); } catch (e) {}
  } });

// ---------------------------------------------------------------- costumes
export const vigilante = defineCostume({ id: 'volt_vigilante', franchise: FR, label: 'Voltage Vigilante', colors: { body: 0x2a2a36, accent: 0xff2fa8, skin: 0xffd6a8 }, face: 'visor',
  hat(kit) { const g = kit.group(); const mask = kit.box(0.5, 0.12, 0.08, glowM(kit, 'cyan', 1.2)); mask.position.set(0, 0.05, 0.25); g.add(mask); for (const x of [-0.17, 0.17]) { const ear = kit.cone(0.06, 0.2, kit.mat(C.dark), 4); ear.position.set(x, 0.2, 0); g.add(ear); } return g; },
  back(kit) { const g = kit.group(); const cape = kit.box(0.7, 0.9, 0.05, kit.mat(C.magenta)); cape.position.set(0, -0.9, -0.05); cape.rotation.x = 0.15; g.add(cape); const trim = kit.box(0.72, 0.05, 0.07, glowM(kit, 'acid')); trim.position.set(0, -0.92, -0.05); g.add(trim); return g; } });
export const neonNinjaCostume = defineCostume({ id: 'volt_neon_ninja', franchise: FR, label: 'Neon Ninja', colors: { body: 0x16161e, accent: 0x2ff3ff, skin: 0xffd6a8 }, face: 'visor',
  hat(kit) { const g = kit.group(); const band = kit.box(0.52, 0.08, 0.52, glowM(kit, 'magenta')); band.position.y = 0.05; g.add(band); const tail = kit.box(0.06, 0.04, 0.5, glowM(kit, 'magenta')); tail.position.set(0, 0.05, -0.45); tail.rotation.x = 0.3; g.add(tail); return g; },
  back(kit) { const g = kit.group(); const sword = kit.box(0.05, 1.0, 0.08, glowM(kit, 'cyan')); sword.rotation.z = 0.7; sword.position.set(0, -0.3, -0.12); g.add(sword); return g; } });

export const crafts = [hoverbike, copter, droneDeck];
export const mounts = [monowheel, maglev, mechSuit];
export const costumes = [vigilante, neonNinjaCostume].filter(Boolean);
export default [...crafts, ...mounts].filter(Boolean);
