// crumb gear (defineWeapon): Toothpick Rapier, Spatula (launcher), Whipped-Cream Cannon (foam platforms), Sprinkle Shotgun,
// Wooden Spoon, Chili Squirter (fire: melts butter), Frost-Pop Blaster (ice: sets jelly), Pepper Shaker (sneeze stun),
// Fork Javelins, Whisk Flail, Sugar-Cube Mortar, Jam Jar Splatter, Tea-Towel Glider (back), Oven-Mitt Shield, Bottle-cap
// Pogo Shoes (back).
import * as THREE from 'three';
import { defineWeapon } from '../../systems/api.js';
import { ARCHETYPES } from '../../systems/weapons.js';
import { K, C, ball, cylC, coneC, whiskMesh, forkMesh, spoonMesh, sugarCube, mitt, emis } from './models.js';

const FR = 'crumb';
// Wave 4: each weapon declares its own combat family / archetype / traits (same placements as the W3 REHOME table, now owned here)
const DECL = {
  crumb_bottlecap_pogo: 'rig', crumb_tea_towel_glider: 'rig', crumb_chili_squirter: 'torch:kindling', crumb_cream_cannon: 'painter:reach',
  crumb_fork_javelins: 'trident:piercer', crumb_frost_pop_blaster: 'froster:chilling', crumb_jam_splatter: 'painter:piercer', crumb_oven_mitt_shield: 'buckler:gilded',
  crumb_pepper_shaker: 'scatter:jolting', crumb_spatula: 'racket:heavyhand', crumb_sprinkle_shotgun: 'scatter:harvest', crumb_sugar_mortar: 'mortar:reach',
  crumb_toothpick_rapier: 'quickblade:miner', crumb_whisk_flail: 'lash:wide', crumb_wooden_spoon: 'mallet:heavyhand',
};
function declared(id) {
  const row = DECL[id]; if (!row) return {};
  const [a, t] = row.split(':');
  if (a === 'rig' || a === 'gadget') return { family: a, traits: [] };
  return { family: ARCHETYPES[a]?.family, archetype: a, traits: t ? t.split(',') : [] };
}
const W = (spec) => defineWeapon({ franchise: FR, ...declared(spec.id), ...spec });
const _v = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };

// ---------- held meshes (melee: grip at origin, along +Y; ranged: barrel along +Z)
const rapierMesh = (kit) => { const g = kit.group(); const grip = kit.cyl(0.04, 0.04, 0.2, C.jam, 6); g.add(grip); const guard = kit.sphere(0.08, C.jam); guard.position.y = 0.2; g.add(guard); const blade = kit.cyl(0.02, 0.035, 0.9, C.wood, 6); blade.position.y = 0.24; g.add(blade); const tip = kit.cone(0.02, 0.12, C.wood, 6); tip.position.y = 1.14; g.add(tip); const olive = kit.sphere(0.07, 0x6a8a2a); olive.position.y = 0.55; g.add(olive); return g; };
const spatulaMesh = (kit) => { const F = K(kit); const g = kit.group(); const h = kit.cyl(0.04, 0.045, 0.55, C.mint, 8); g.add(h); const neck = kit.box(0.06, 0.15, 0.03, C.steel); neck.position.y = 0.55; g.add(neck); const head = F.panel(0.34, 0.42, 0.03, C.steel, 0.01); head.position.y = .681; g.add(head); for (let i = 0; i < 3; i++) { const sl = kit.box(0.04, 0.26, 0.035, C.steelDark); sl.position.set(-0.09 + i * 0.09, 0.78, 0); g.add(sl); } return g; };
const cannonMesh = (kit) => { const g = kit.group(); const can = cylC(kit, 0.14, 0.14, 0.55, C.porcelain, 12); can.rotation.x = Math.PI / 2; can.position.z = 0.15; g.add(can); const band = cylC(kit, 0.145, 0.145, 0.15, C.jam, 12); band.rotation.x = Math.PI / 2; band.position.z = 0.1; g.add(band); const nozzle = coneC(kit, 0.08, 0.25, C.steel, 8); nozzle.rotation.x = Math.PI / 2; nozzle.position.z = 0.55; g.add(nozzle); const blob = kit.sphere(0.07, C.cream); blob.position.set(0,-.07,.684);g.add(blob); return g; };
const shotgunMesh = (kit) => { const g = kit.group(); const jar = cylC(kit, 0.13, 0.13, 0.45, kit.mat(0xffffff, { transparent: true, opacity: 0.5 }), 12); jar.rotation.x = Math.PI / 2; jar.position.z = 0.1; g.add(jar); for (let i = 0; i < 8; i++) { const s = kit.capsule(0.02, 0.05, [C.sprinkle1, C.sprinkle2, C.sprinkle3, C.mint][i % 4]); s.position.set(((i * 37) % 10) / 50 - 0.1, -0.08 + (i % 3) * 0.06, -0.08 + (i % 4) * 0.08); g.add(s); } const cap = cylC(kit, 0.14, 0.14, 0.08, C.pink, 12); cap.rotation.x = Math.PI / 2; cap.position.z = 0.36; g.add(cap); const grip = kit.box(0.06, 0.22, 0.08, C.pink); grip.position.set(0, -0.2, -0.05); g.add(grip); return g; };
const woodSpoonMesh = (kit) => { const g = kit.group(); const h = kit.cyl(0.035, 0.045, 0.75, C.wood, 8); g.add(h); const bowl = kit.blob(0.14, C.wood, undefined, 1, 1.5, 0.45); bowl.position.y = 0.72; g.add(bowl); return g; };
const squirtMesh = (kit) => { const g = kit.group(); const b = kit.blob(0.13, emis(kit, C.tomato, 0.2), undefined, 1, 1, 2.2); b.position.set(0,-.13,-.05); g.add(b); const cap = coneC(kit, 0.06, .327, C.butter, 8); cap.rotation.x = Math.PI / 2; cap.position.z=.336;g.add(cap); const chili = kit.box(0.12, 0.08, 0.02, C.mintDark); chili.position.set(0, 0.1, 0.05); g.add(chili); return g; };
const frostMesh = (kit) => { const g = kit.group(); const pop = kit.roundedBox(0.16, 0.5, 0.12, 0.06, kit.mat(0x9fe0ff, { emissive: 0x3a90c0, emissiveIntensity: 0.4 })); pop.rotation.x = Math.PI / 2; pop.position.set(0,.06,-.09); g.add(pop); const stick = kit.box(0.05, 0.05, 0.25, C.wood); stick.position.set(0,.034,-.17); g.add(stick); return g; };
const pepperMesh = (kit) => { const g = kit.group(); const b = cylC(kit, 0.09, 0.11, 0.3, C.porcelain, 10); b.rotation.x = Math.PI / 2; g.add(b); const cap = kit.sphere(0.1, C.steel); cap.position.set(0,-.1,.158);g.add(cap);
  for(const x of [-.035,0,.035]){
    const hole=kit.cyl(.009,.009,.018,C.black,6);hole.rotation.x=Math.PI/2;
    hole.position.set(x,0,x?.239:.247);g.add(hole);
  } return g; };
const forkHeld = (kit) => forkMesh(kit, 0.9);
const whiskHeld = (kit) => whiskMesh(kit, 1.0);
const mortarMesh = (kit) => { const g = kit.group(); const tube = cylC(kit, 0.16, 0.18, 0.5, C.mint, 12); tube.rotation.x = Math.PI / 2 - 0.4; tube.position.set(0, 0.08, 0.1); g.add(tube); const cube = sugarCube(kit, 0.18); cube.position.set(-0.09, 0.15, 0.3); g.add(cube); return g; };
const jamMesh = (kit) => { const g = kit.group(); const j = cylC(kit, 0.13, 0.13, 0.3, emis(kit, C.jam, 0.3), 12); j.rotation.x = Math.PI / 2; g.add(j); const lid = cylC(kit, 0.14, 0.14, 0.06, C.porcelain, 12); lid.rotation.x = Math.PI / 2; lid.position.z = 0.17; g.add(lid); return g; };
const towelMesh = (kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const t = kit.box(0.22, 0.02, 0.22, (i + j) % 2 ? C.jam : C.porcelain); t.position.set(-0.33 + i * 0.22, 0.05 - Math.abs(i - 1.5) * 0.03, -0.25 + j * 0.22); g.add(t); } const rod = kit.cyl(0.02, 0.02, 0.9, C.wood, 6); rod.rotation.z = Math.PI / 2; rod.position.set(0, 0.08, -0.3); g.add(rod); return g; };
const mittShieldMesh = (kit) => { const m = mitt(kit, 0.32, C.jam); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.2, 0.1); return kit.group(m); };
const pogoMesh = (kit) => { const g = kit.group(); for (const s of [-1, 1]) { const cap = kit.cyl(0.13, 0.13, 0.05, C.jam, 14); cap.position.set(s * 0.15, -0.05, 0); g.add(cap); const spring = kit.torus(0.07, 0.02, C.steel); spring.position.set(s * 0.15, -0.15, 0); g.add(spring); } return g; };

export const toothpickRapier = W({ id: 'crumb_toothpick_rapier', label: 'Toothpick Rapier', kind: 'melee', tier: 0, color: C.wood, tags: ['rapier', 'pierce', 'fast', 'sword'],
  description: 'A cocktail toothpick (olive included): lightning-fast pokes, the third one lunges you forward.',
  combo: [{ time: 0.22, range: 1.9, arcDeg: 50, damage: 1, hit: 'pierce', anim: 'thrust', lunge: 2 }, { time: 0.22, range: 1.9, arcDeg: 50, damage: 1, hit: 'pierce', anim: 'thrust', lunge: 2 }, { time: 0.4, range: 2.3, arcDeg: 60, damage: 2, hit: 'pierce', anim: 'thrust', lunge: 7, knock: 7 }],
  buildMesh: rapierMesh });
export const spatula = W({ id: 'crumb_spatula', label: 'Spatula', kind: 'melee', tier: 0, color: C.steel, tags: ['spatula', 'launcher', 'flip', 'blunt'],
  description: 'FLIP! The third swing launches foes high into the air. Hold attack for a pancake-flip heavy that pops you up too.',
  combo: [{ time: 0.34, range: 1.9, damage: 1, hit: 'blunt', anim: 'slashR', knock: 5 }, { time: 0.34, range: 1.9, damage: 1, hit: 'blunt', anim: 'slashL', knock: 5 }, { time: 0.5, range: 2.1, arcDeg: 140, damage: 2, hit: 'blunt', anim: 'chop', knock: 14 }],
  heavy: { charge: 0.5, time: 0.55, range: 2.4, arcDeg: 200, damage: 2, hit: 'blunt', anim: 'spin', knock: 16 },
  onHold: (p, ctx, dt) => { p._crumbHeld = true; if (p._crumbFlip === undefined) p._crumbFlip = 0; p._crumbFlip += dt; if (p._crumbFlip > 0.55 && p.grounded && !p._crumbFlipped) { p._crumbFlipped = true; try { p.bounce?.(13); } catch (e) {} fx(ctx, 'dust', p.pos.clone(), { count: 8 }); } },
  passive: (p) => { if (!p) return; if (!p._crumbHeld) { p._crumbFlip = 0; p._crumbFlipped = false; } p._crumbHeld = false; },
  buildMesh: spatulaMesh });
export const creamCannon = W({ id: 'crumb_cream_cannon', label: 'Whipped-Cream Cannon', kind: 'ranged', tier: 1, color: C.cream, projectile: 'crumb_cream_glob', fireRate: 1.6, ammo: 20, tags: ['cream', 'platform', 'foam', 'builder'],
  description: 'SPLURT! Globs of whipped cream that puff into soft bouncy foam platforms wherever they land (8 s). Build your own path!', muzzle: [0, 0, 0.7], buildMesh: cannonMesh });
export const sprinkleShotgun = W({ id: 'crumb_sprinkle_shotgun', label: 'Sprinkle Shotgun', kind: 'ranged', tier: 1, color: C.sprinkle1, projectile: 'crumb_sprinkle', fireRate: 1.3, pellets: 7, spread: 16, ammo: 40, recoil: 3, tags: ['shotgun', 'spread', 'sprinkles'],
  description: 'A shaker jar that blasts a rainbow cone of sprinkles. Great up close!', muzzle: [0, 0, 0.42], buildMesh: shotgunMesh });
export const woodenSpoon = W({ id: 'crumb_wooden_spoon', label: 'Wooden Spoon', kind: 'melee', tier: 0, color: C.wood, tags: ['spoon', 'mace', 'blunt', 'stir'],
  description: 'Grandma\'s wooden spoon: big bonks, and a heavy STIR that spins you around hitting everything.',
  combo: [{ time: 0.38, range: 1.8, damage: 1, hit: 'blunt', anim: 'slashR', knock: 6 }, { time: 0.38, range: 1.8, damage: 1, hit: 'blunt', anim: 'slashL', knock: 6 }, { time: 0.55, range: 2.0, damage: 2, hit: 'blunt', anim: 'chop', knock: 10 }],
  heavy: { charge: 0.45, time: 0.7, range: 2.4, arcDeg: 360, damage: 2, hit: 'blunt', anim: 'spin', knock: 12 }, buildMesh: woodSpoonMesh });
export const chiliSquirter = W({ id: 'crumb_chili_squirter', label: 'Chili Squirter', kind: 'ranged', tier: 1, color: C.ember, projectile: 'crumb_chili_squirt', fireRate: 6, auto: true, spread: 6, ammo: 90, tags: ['fire', 'heat', 'hot sauce', 'melt'],
  description: 'Hot-sauce squirter: a stream of FIRE that leaves heat behind. Melts Butter Slabs into slides, boils kettles, thaws the Fridge Yeti.', muzzle: [0, 0, 0.5], buildMesh: squirtMesh });
export const frostPopBlaster = W({ id: 'crumb_frost_pop_blaster', label: 'Frost-Pop Blaster', kind: 'ranged', tier: 1, color: C.ice, projectile: 'crumb_frost_pop', fireRate: 3, ammo: 40, tags: ['ice', 'chill', 'freeze', 'cold'],
  description: 'An ice-lolly blaster: CHILL shots freeze foes solid and leave cold behind. Sets Jelly Moulds into trampolines, re-sets butter.', muzzle: [0, 0, 0.4], buildMesh: frostMesh });
export const pepperShaker = W({ id: 'crumb_pepper_shaker', label: 'Pepper Shaker', kind: 'ranged', tier: 0, color: 0x6a6a6a, projectile: 'crumb_pepper_puff', fireRate: 2, pellets: 3, spread: 22, ammo: 30, tags: ['pepper', 'stun', 'sneeze'],
  description: 'Shake a cloud of pepper: everything it touches stops to SNEEZE (stunned 1.2 s).', muzzle: [0, 0, 0.3], buildMesh: pepperMesh });
export const forkJavelins = W({ id: 'crumb_fork_javelins', label: 'Fork Javelins', kind: 'ranged', tier: 1, color: C.steel, projectile: 'crumb_fork_throw', fireRate: 1.6, charge: 0.6, ammo: 16, tags: ['fork', 'throw', 'pierce', 'javelin'],
  description: 'Hold to wind up, release to hurl a fork that pierces two foes and sticks in walls.', muzzle: [0, 0, 0.9], buildMesh: (kit) => { const f = forkHeld(kit); f.rotation.x = Math.PI / 2; return kit.group(f); } });
export const whiskFlail = W({ id: 'crumb_whisk_flail', label: 'Whisk Flail', kind: 'melee', tier: 2, color: C.steel, tags: ['whisk', 'spin', 'flail'],
  description: 'Whisk it up! Wide sweeping swings; hold for a whirlwind that whips foes away in a full circle.',
  combo: [{ time: 0.36, range: 2.1, arcDeg: 150, damage: 1, hit: 'blunt', anim: 'slashR', knock: 7 }, { time: 0.36, range: 2.1, arcDeg: 150, damage: 1, hit: 'blunt', anim: 'slashL', knock: 7 }, { time: 0.6, range: 2.4, arcDeg: 360, damage: 2, hit: 'blunt', anim: 'spin', knock: 11 }],
  heavy: { charge: 0.5, time: 0.8, range: 2.8, arcDeg: 360, damage: 3, hit: 'blunt', anim: 'spin', knock: 14 }, buildMesh: whiskHeld });
export const sugarMortar = W({ id: 'crumb_sugar_mortar', label: 'Sugar-Cube Mortar', kind: 'ranged', tier: 2, color: C.sugar, projectile: 'crumb_sugar_shell', fireRate: 1, ammo: 12, speedMul: 1, tags: ['mortar', 'lob', 'splash', 'sugar'],
  description: 'Lobs sugar cubes in a high arc that burst on impact (splash damage).', muzzle: [0, 0.2, 0.4], buildMesh: mortarMesh });
export const jamSplatter = W({ id: 'crumb_jam_splatter', label: 'Jam Jar Splatter', kind: 'ranged', tier: 1, color: C.jam, projectile: 'crumb_jam_blob', fireRate: 2.2, ammo: 24, tags: ['jam', 'sticky', 'slow'],
  description: 'Splat sticky strawberry jam: gummed-up foes are stuck in place for 2 seconds.', muzzle: [0, 0, 0.3], buildMesh: jamMesh });
export const teaTowelGlider = W({ id: 'crumb_tea_towel_glider', label: 'Tea-Towel Glider', slot: 'back', tool: 'glider', glideFall: 1.4, tier: 0, color: C.jam, tags: ['glide', 'back', 'towel'],
  description: 'A gingham tea towel on a stick (back slot): hold jump while falling to float down like a crumb on the breeze.', buildMesh: towelMesh });
export const mittShield = W({ id: 'crumb_oven_mitt_shield', label: 'Oven-Mitt Shield', kind: 'tool', tool: 'shield', block: { arcDeg: 120, parry: 0.25 }, tier: 1, color: C.jam, tags: ['shield', 'block', 'mitt'],
  description: 'A padded oven mitt: hold aim to block shots and heat (parry to bounce them back). Attack to bop.', buildMesh: mittShieldMesh });
export const pogoShoes = W({ id: 'crumb_bottlecap_pogo', label: 'Bottle-Cap Pogo Shoes', slot: 'back', kind: 'tool', tier: 2, color: C.jam, tags: ['boots', 'jump', 'double jump', 'spring'],
  description: 'Back slot (worn): springy bottle caps give you a boingy double jump.', tuning: (t) => { t.airJumps = Math.max(t.airJumps ?? 0, 1); }, buildMesh: pogoMesh });

export const WEAPONS = [toothpickRapier, spatula, creamCannon, sprinkleShotgun, woodenSpoon, chiliSquirter, frostPopBlaster, pepperShaker, forkJavelins, whiskFlail, sugarMortar, jamSplatter, teaTowelGlider, mittShield, pogoShoes];
