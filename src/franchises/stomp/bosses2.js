// stomp Boss Builder fights (bossCoreDef from src/parts/kit_combat.js, an app-chunk file: not a pack). Sub-file of the franchise index.
//   Gridlock            mini-boss, Machine Tender: a traffic jam that stood up. Invulnerable while its signal-box generators blink
//   Professor Minim     mini-boss, Shell Game: the shrink-ray scientist splits into pocket copies; light (or a stomp) finds the real one
//   Mega Mungo          boss, Climb the Giant: a wind-up toy gorilla the size of a tower block; its key is on top
// Meshes are built at body size 1 and scaled by the part's Size prop (BossCore's body is 0.55 x 1.15 x size).
import { bossCoreDef } from '../../parts/kit_combat.js';
import { C, S, ball, cylC, coneC, torusC, at, truckMesh, windows } from './models.js';

const sz = (part) => Math.max(1, Math.min(4, +(part?.props?.size ?? 2)));

function gridlockMesh(part, kit) {
  const s = sz(part); const F = S(kit); const r = F.rigBase(1.15 * s); const I = kit.group(); I.scale.setScalar(s); r.inner.add(I);
  // legs: two stacks of parked cars
  const cars = [C.red, C.lemon, C.sky, C.mint];
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) { const car = kit.roundedBox(0.34, 0.2, 0.5, 0.06, cars[(i + (sx > 0 ? 2 : 0)) % 4]); car.position.set(sx * 0.22, 0.1 + i * 0.21, 0); car.rotation.y = i * 0.3 * sx; I.add(car);
    const roof = kit.roundedBox(0.26, 0.1, 0.26, 0.04, C.glass); roof.position.set(sx * 0.22, 0.25 + i * 0.21, -0.03); roof.rotation.y = i * 0.3 * sx; I.add(roof); }
  // torso: a city bus on end
  const bus = kit.roundedBox(0.62, 0.62, 0.42, 0.08, C.hazard); bus.position.y = 0.78; I.add(bus);
  const strip = kit.box(0.63, 0.05, 0.43, C.ink); strip.position.y = 0.66; I.add(strip);
  I.add(at(windows(kit, 0.56, 0.3, 0.215, 2, 3, C.glass, 0.82, 0.4), 0, 0, 0));
  // arms: a delivery truck and a taxi
  const armL = kit.group(); armL.position.set(-0.45, 0.92, 0); armL.name = 'armL'; const tr = truckMesh(kit, 0.32, C.orange); tr.rotation.set(Math.PI / 2, 0, 0); tr.position.y = -0.2; armL.add(tr); I.add(armL);
  const armR = kit.group(); armR.position.set(0.45, 0.92, 0); armR.name = 'armR'; const tx = kit.roundedBox(0.2, 0.45, 0.22, 0.05, C.lemon); tx.position.y = -0.2; armR.add(tx); const chk = kit.box(0.21, 0.05, 0.23, C.ink); chk.position.y = -0.1; armR.add(chk); I.add(armR);
  // head: a traffic light
  const head = kit.roundedBox(0.2, 0.42, 0.18, 0.05, C.ink); head.position.y = 1.32; I.add(head);
  [0xff3b3b, 0xffc61a, 0x45e06a].forEach((c, i) => { const l = ball(kit, 0.055, c, { emissive: c, emissiveIntensity: i === 0 ? 1.2 : 0.3 }); l.position.set(0, 1.46 - i * 0.13, 0.095); I.add(l); });
  const visor = kit.box(0.24, 0.03, 0.12, C.ink); visor.position.set(0, 1.52, 0.12); I.add(visor);
  const cone = coneC(kit, 0.07, 0.18, C.orange, 10); cone.position.set(0.05, 1.6, 0); cone.rotation.z = -0.3; I.add(cone);
  return r.root;
}

function minimMesh(part, kit) {
  const s = sz(part); const F = S(kit); const r = F.rigBase(1.15 * s); const I = kit.group(); I.scale.setScalar(s); r.inner.add(I);
  // tiny scientist riding a hovering petri-dish saucer
  const dish = cylC(kit, 0.5, 0.4, 0.1, C.steel, 22); dish.position.y = 0.15; I.add(dish);
  const rim = torusC(kit, 0.5, 0.04, C.beamP, undefined, 24); rim.rotation.x = Math.PI / 2; rim.position.y = 0.2; I.add(rim);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const l = ball(kit, 0.04, C.beam, { emissive: C.beam }); l.position.set(Math.cos(a) * 0.44, 0.1, Math.sin(a) * 0.44); I.add(l); }
  const coat = kit.blob(0.2, C.white, undefined, 1, 1.4, 1); coat.position.y = 0.5; I.add(coat);
  const head = ball(kit, 0.17, C.peach); head.position.y = 0.85; I.add(head);
  const hair = kit.blob(0.15, 0xf4f6fb, undefined, 1.4, 0.7, 1.2); hair.position.set(0, 0.95, -0.05); I.add(hair);
  for (const sx of [-1, 1]) { const g = torusC(kit, 0.055, 0.014, C.ink, undefined, 12); g.position.set(sx * 0.07, 0.87, 0.15); I.add(g); const lens = ball(kit, 0.045, C.glass, { emissive: C.glass, emissiveIntensity: 0.4 }); lens.scale.z = 0.4; lens.position.set(sx * 0.07, 0.87, 0.15); I.add(lens); }
  // the shrink ray
  const ray = kit.group(); ray.name = 'ray'; ray.position.set(0.24, 0.55, 0.1); const body = cylC(kit, 0.05, 0.05, 0.3, C.purple, 10); body.rotation.x = Math.PI / 2; ray.add(body); const tip = coneC(kit, 0.08, 0.12, C.beamP, 10); tip.rotation.x = Math.PI / 2; tip.position.z = 0.2; ray.add(tip); const gl = ball(kit, 0.04, C.beamP, { emissive: C.beamP, emissiveIntensity: 1.2 }); gl.position.z = 0.28; ray.add(gl); I.add(ray);
  return r.root;
}

function mungoMesh(part, kit) {
  const s = sz(part); const F = S(kit); const r = F.rigBase(1.15 * s); const I = kit.group(); I.scale.setScalar(s); r.inner.add(I);
  const fur = 0x7a5a8a, face = 0xf2c9a0, dark = 0x4a3358;
  for (const sx of [-1, 1]) { const leg = kit.blob(0.14, fur, undefined, 1, 1.4, 1); leg.position.set(sx * 0.17, 0.16, 0); I.add(leg); const foot = kit.roundedBox(0.18, 0.06, 0.24, 0.03, dark); foot.position.set(sx * 0.17, 0.03, 0.04); I.add(foot); }
  const torso = kit.blob(0.36, fur, undefined, 1.1, 1.05, 0.9); torso.position.y = 0.6; I.add(torso);
  const chest = kit.blob(0.22, face, undefined, 1.2, 1, 0.5); chest.position.set(0, 0.6, 0.22); I.add(chest);
  for (const sx of [-1, 1]) { const arm = kit.group(); arm.name = sx < 0 ? 'armL' : 'armR'; arm.position.set(sx * 0.38, 0.8, 0); const up = cylC(kit, 0.09, 0.08, 0.6, fur, 10); up.position.y = -0.3; arm.add(up); const fist = ball(kit, 0.12, dark); fist.position.y = -0.62; arm.add(fist); arm.rotation.z = sx * 0.2; I.add(arm); }
  const head = kit.blob(0.2, fur, undefined, 1, 0.95, 1); head.position.y = 1.08; I.add(head);
  const muzzle = kit.blob(0.13, face, undefined, 1.2, 0.8, 0.8); muzzle.position.set(0, 1.03, 0.15); I.add(muzzle);
  const eyes = kit.eyes(0.045, 0.08); eyes.position.set(0, 1.13, 0.17); I.add(eyes);
  const brow = kit.box(0.26, 0.04, 0.06, dark); brow.position.set(0, 1.18, 0.17); I.add(brow);
  // the wind-up key on its back (the weak point on top is the head; the key glows on its back as the tell)
  const key = kit.group(); key.name = 'key'; key.position.set(0, 0.75, -0.36); const shaft = cylC(kit, 0.025, 0.025, 0.16, C.gold, 8); shaft.rotation.x = Math.PI / 2; key.add(shaft);
  for (const sx of [-1, 1]) { const lobe = ball(kit, 0.09, C.gold, { emissive: C.gold, emissiveIntensity: 0.3 }); lobe.scale.set(1, 1, 0.3); lobe.position.set(sx * 0.1, 0, -0.1); key.add(lobe); } I.add(key);
  // a toy crown it stole from the Mayor's float
  const crown = kit.group(); crown.position.y = 1.28; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; crown.add(at(coneC(kit, 0.03, 0.09, C.gold, 5), Math.cos(a) * 0.09, 0.04, Math.sin(a) * 0.09)); } crown.add(cylC(kit, 0.1, 0.1, 0.04, C.gold, 12)); I.add(crown);
  return r.root;
}

const T = (...t) => ['stomp', 'big stomp boulevard', ...t];
export const BOSSES2 = [
  bossCoreDef({ id: 'stomp_boss_gridlock', label: 'Gridlock (mini-boss)', name: 'Gridlock', subtitle: 'Switch off its signal boxes, then stomp the light on its head', franchise: 'stomp',
    pattern: 'machine_tender', modules: 'charge_lane,summon_adds,laser_grid', phases: 1, hp: 16, size: 2.4, color: C.hazard, arena: 16, tags: T('traffic', 'titan', 'mini-boss', 'miniboss', 'giant'), buildMesh: gridlockMesh,
    description: 'Mini-boss. A rush-hour jam that stood up: cars for legs, a bus for a body, a traffic light for a head. It honks down charge lanes, calls in Cone Hoppers and paints laser crossings. While its signal-box generators blink it cannot be hurt: smash them first.' }),
  bossCoreDef({ id: 'stomp_boss_minim', label: 'Professor Minim (mini-boss)', name: 'Professor Minim', subtitle: 'Which one is real? The real one casts a shadow', franchise: 'stomp',
    pattern: 'shell_game', modules: 'clone_split,homing_orb,burrow_erupt', phases: 1, hp: 12, size: 1.3, color: C.beamP, arena: 12, tags: T('scientist', 'tiny', 'shrink', 'mini-boss', 'miniboss'), buildMesh: minimMesh,
    description: 'Mini-boss. The pocket-sized inventor of the shrink ray hovers on a petri-dish saucer, splits into copies and fires homing shrink orbs (bat them back). Best fought tiny, in a dollhouse arena: light reveals the real one.' }),
  bossCoreDef({ id: 'stomp_boss_mega_mungo', label: 'Mega Mungo (boss)', name: 'Mega Mungo', subtitle: 'Climb the giant: stomp its crown', franchise: 'stomp',
    pattern: 'climb_giant', modules: 'slam_ring,ceiling_drop,floor_wave', phases: 3, hp: 34, size: 3.8, color: 0x7a5a8a, arena: 20, tier: 3, tags: T('ape', 'kaiju', 'giant', 'boss', 'climb', 'wind-up'), buildMesh: mungoMesh,
    description: 'Boss. A wind-up toy gorilla as tall as a tower block. Its chest-thump slams raise climbable pillars, rooftop rubble rains from above and floor waves ripple down the avenue. Climb up and stomp its stolen crown. Three phases.' }),
];
