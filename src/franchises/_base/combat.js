// S1 Combat: generic (franchise-neutral) combat content. Appears under franchise "meadow" (via meadow/index.js).
// Props (carry / kick / throw), weapons (melee, ranged, tools) and their projectiles, all through define* factories.
// Meshes are built lazily in buildMesh (nothing runs at import time except the define* records).
// Held-item conventions (systems/weapons.js): grip at the origin; melee blades / handles along +Y; ranged barrels along +Z.
import {drawString} from '../../systems/weaponMotion.js';
import * as THREE from 'three';
import { defineWeapon, defineProjectile, defineProp } from '../../systems/api.js';

// ------------------------------------------------------------------ shared geometry helpers (cached, flagged shared)
const G = new Map();
function geo(key, make) { let g = G.get(key); if (!g) { g = make(); g.userData.shared = true; G.set(key, g); } return g; }
const M = (kit, c, o) => kit.mat(c, o);
const mesh = (g, m) => { const x = new THREE.Mesh(g, m); x.castShadow = true; return x; };
function place(o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); if (s !== 1) o.scale.setScalar(s); return o; }
const boxG = (w, h, d) => geo(`b${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
const cylG = (r1, r2, h, s = 10) => geo(`c${r1}_${r2}_${h}_${s}`, () => new THREE.CylinderGeometry(r1, r2, h, s));
const sphG = (r, s = 14) => geo(`s${r}_${s}`, () => new THREE.SphereGeometry(r, s, Math.max(6, (s * 0.7) | 0)));
const coneG = (r, h, s = 10) => geo(`k${r}_${h}_${s}`, () => new THREE.ConeGeometry(r, h, s));
const torG = (R, r, s = 16, arc = Math.PI * 2) => geo(`t${R}_${r}_${s}_${arc}`, () => new THREE.TorusGeometry(R, r, 8, s, arc));
// blade: a flat tapered prism along +Y from y=0..len
const bladeG = (w, len, t = 0.05, tip = 0.22) => geo(`bl${w}_${len}_${t}_${tip}`, () => {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, len - tip); s.lineTo(0, len); s.lineTo(-w / 2, len - tip); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: t * 0.4, bevelSize: t * 0.35, bevelSegments: 1 }); g.translate(0, 0, -t / 2); return g;
});
const add = (parent, ...objs) => { for (const o of objs) parent.add(o); return parent; };

// ------------------------------------------------------------------ PROJECTILES
const pivot = (kit, r, ...children) => { const p = new THREE.Group(); p.position.y = r; add(p, ...children); return new THREE.Group().add(p); };

export const arrow = defineProjectile({ id: 'base_arrow', label: 'Arrow', speed: 36, gravity: 14, radius: 0.12, life: 3, stick: 2.5, hit: { kind: 'pierce', damage: 1, knock: 3 }, color: 0xffe066,
  buildMesh: (kit) => {
    const shaft = place(mesh(cylG(0.022, 0.022, 0.9, 6), M(kit, 0xc58a4a)), 0, 0, 0, Math.PI / 2);
    const head = place(mesh(coneG(0.06, 0.16, 6), M(kit, 0xd8dde6)), 0, 0, 0.52, Math.PI / 2);
    const f1 = place(mesh(boxG(0.005, 0.1, 0.16), M(kit, 0xff5a5a)), 0, 0.03, -0.38);
    const f2 = place(mesh(boxG(0.1, 0.005, 0.16), M(kit, 0xff5a5a)), 0.03, 0, -0.38);
    return pivot(kit, 0.12, shaft, head, f1, f2);
  } });
export const pebble = defineProjectile({ id: 'base_pebble', label: 'Pebble', speed: 28, gravity: 20, radius: 0.12, life: 2.5, bounce: 1, hit: { kind: 'blunt', damage: 1, knock: 4 }, color: 0xb9c2cf,
  buildMesh: (kit) => pivot(kit, 0.12, place(mesh(geo('pebble', () => new THREE.DodecahedronGeometry(0.1, 0)), M(kit, 0x9aa6b5)), 0, 0, 0, 0.4, 0.3)) });
export const laser = defineProjectile({ id: 'base_laser', label: 'Toy Laser', speed: 50, radius: 0.1, life: 1.1, hit: { kind: 'shot', damage: 1, knock: 1.5 }, color: 0x39e6ff, trail: 'trail',
  buildMesh: (kit) => pivot(kit, 0.1, place(mesh(cylG(0.05, 0.05, 0.7, 8), kit.glow(0x7ff2ff, { opacity: 0.95 })), 0, 0, 0, Math.PI / 2), place(mesh(cylG(0.1, 0.1, 0.5, 8), kit.glow(0x39e6ff, { opacity: 0.35 })), 0, 0, 0, Math.PI / 2)) });
export const water = defineProjectile({ id: 'base_water_shot', label: 'Water Splash', speed: 24, gravity: 12, radius: 0.13, life: 0.9, hitsProps: true, hit: { kind: 'water', damage: 0.25, element: 'water', knock: 3 }, color: 0x7fd6ff,
  onImpact: (proj, info, ctx) => { try { ctx.particles?.burst('splash', info.point, { count: 3, size: 0.2, speed: 1.5 }); } catch (e) {} },
  buildMesh: (kit) => pivot(kit, 0.13, place(mesh(sphG(0.12, 10), M(kit, 0x7fd6ff, { transparent: true, opacity: 0.75, emissive: 0x1a5a8a })), 0, 0, 0, 0, 0, 0), place(mesh(sphG(0.07, 8), M(kit, 0xffffff, { transparent: true, opacity: 0.8 })), 0.03, 0.04, 0.05)) });
export const boomerangProj = defineProjectile({ id: 'base_boomerang_spin', label: 'Boomerang', speed: 22, radius: 0.32, life: 1.1, returns: true, spin: 24, pierce: 99, hit: { kind: 'blunt', damage: 1, knock: 5 }, color: 0xff9a2e,
  buildMesh: (kit) => pivot(kit, 0.32, boomerangMesh(kit)) });
export const confetti = defineProjectile({ id: 'base_confetti_pellet', label: 'Confetti Pellet', speed: 30, gravity: 6, radius: 0.09, life: 0.45, hit: { kind: 'blunt', damage: 0.5, knock: 4 }, color: 0xff7ab8,
  buildMesh: (kit) => pivot(kit, 0.09, place(mesh(boxG(0.14, 0.03, 0.1), M(kit, [0xff7ab8, 0xffd23f, 0x52d06a, 0x4d8dff][(Math.random() * 4) | 0], { emissive: 0x222222 })), 0, 0, 0, 0.5, 0.7, 0.2)) });

// ------------------------------------------------------------------ WEAPON MESHES
function swordMesh(kit, { blade = 0xd8e3ee, edge = 0xffffff, guard = 0xffc61a, grip = 0x6b3d1f, pommel = 0xffc61a, len = 0.85, w = 0.13, wood = false } = {}) {
  const g = new THREE.Group();
  add(g,
    place(mesh(cylG(0.035, 0.04, 0.24, 8), M(kit, grip)), 0, 0.02, 0),
    place(mesh(sphG(0.055, 10), M(kit, pommel)), 0, -0.12, 0),
    place(mesh(boxG(0.32, 0.06, 0.09), M(kit, guard)), 0, 0.16, 0),
    place(mesh(bladeG(w, len, wood ? 0.06 : 0.035, wood ? 0.14 : 0.22), M(kit, blade)), 0, 0.18, 0),
  );
  if (!wood) add(g, place(mesh(boxG(0.025, len - 0.25, 0.05), M(kit, edge, { emissive: 0x223344 })), 0, 0.18 + (len - 0.25) / 2, 0));
  else add(g, place(mesh(boxG(0.03, 0.18, 0.075), M(kit, 0xff4d4d)), 0, 0.32, 0));
  return g;
}
function boomerangMesh(kit) {
  const g = new THREE.Group(), m = M(kit, 0xff9a2e), m2 = M(kit, 0xffd23f);
  const a = place(mesh(boxG(0.5, 0.05, 0.12), m), 0.2, 0, 0.0, 0, 0.5, 0); const b = place(mesh(boxG(0.5, 0.05, 0.12), m), -0.2, 0, 0.0, 0, -0.5, 0);
  const s1 = place(mesh(boxG(0.16, 0.055, 0.05), m2), 0.3, 0, -0.07, 0, 0.5, 0), s2 = place(mesh(boxG(0.16, 0.055, 0.05), m2), -0.3, 0, -0.07, 0, -0.5, 0);
  return add(g, a, b, s1, s2);
}
function gunBody(kit, body, accent, len = 0.45, h = 0.16) {
  const g = new THREE.Group();
  add(g,
    place(mesh(boxG(0.1, 0.2, 0.12), M(kit, accent)), 0, -0.06, -0.02, 0.35), // grip
    place(mesh(geo(`gb${len}_${h}`, () => new THREE.CapsuleGeometry(h / 2, len - h, 4, 10)), M(kit, body)), 0, 0.08, len / 2 - 0.08, Math.PI / 2),
  );
  return g;
}

// ------------------------------------------------------------------ WEAPONS
const W = [];
const def = (spec) => { const d = defineWeapon(spec); if (d) W.push(d); return d; };

def({ id: 'base_wooden_sword', label: 'Wooden Sword', kind: 'melee', color: 0xffe7a0, tags: ['sword', 'melee', 'starter'],
  description: 'Tap Attack as the tip flashes to power the next cut. Time the last cut for a wooden shockwave.',
  combo: [{ time: 0.3, active: [0.06, 0.17], range: 1.7, arcDeg: 120, damage: 1, anim: 'slashR', knock: 5 }, { time: 0.3, active: [0.06, 0.17], range: 1.7, arcDeg: 120, damage: 1, anim: 'slashL', knock: 5 }, { time: 0.45, active: [0.1, 0.22], range: 1.9, arcDeg: 90, damage: 2, anim: 'chop', knock: 9, lunge: 3 }],
  buildMesh: (kit) => swordMesh(kit, { blade: 0xd9a066, guard: 0x8a5a2e, pommel: 0x8a5a2e, grip: 0x5a3a1a, wood: true, len: 0.75, w: 0.14 }) });
def({ id: 'base_steel_sword', label: 'Steel Sword', kind: 'melee', color: 0x9fe8ff, reflect: true, tags: ['sword', 'melee'],
  description: '3-hit combo, reflects shots; hold attack to charge a spin slash', sfx: { hit: 'slash' },
  combo: [{ time: 0.28, active: [0.05, 0.16], range: 1.9, arcDeg: 125, damage: 1, anim: 'slashR', knock: 6 }, { time: 0.28, active: [0.05, 0.16], range: 1.9, arcDeg: 125, damage: 1, anim: 'slashL', knock: 6 }, { time: 0.42, active: [0.1, 0.22], range: 2.1, arcDeg: 70, damage: 2, anim: 'thrust', knock: 10, lunge: 5 }],
  heavy: { time: 0.55, active: [0.08, 0.4], range: 2.5, arcDeg: 360, damage: 2, anim: 'spin', knock: 12, charge: 0.55 },
  buildMesh: (kit) => swordMesh(kit, { len: 0.95, w: 0.12 }) });
def({ id: 'base_club', label: 'Big Club', kind: 'melee', color: 0xffb36b, tags: ['club', 'blunt', 'melee'],
  description: 'Hold until the head flashes and release to bat a shot or launch a foe.',
  combo: [{ time: 0.45, active: [0.12, 0.24], range: 1.8, arcDeg: 110, damage: 1, hit: 'blunt', anim: 'slashR', knock: 11 }, { time: 0.6, active: [0.16, 0.3], range: 1.9, arcDeg: 80, damage: 2, hit: 'blunt', anim: 'chop', knock: 15, lunge: 2 }],
  heavy: { time: 0.7, active: [0.2, 0.34], range: 2.2, arcDeg: 120, damage: 3, hit: 'blunt', anim: 'chop', knock: 18, charge: 0.6 },
  buildMesh: (kit) => { const g = new THREE.Group(); const w = M(kit, 0xb57a43), d = M(kit, 0x8a5a2e);
    add(g, place(mesh(cylG(0.05, 0.04, 0.35, 8), d), 0, 0.12, 0), place(mesh(cylG(0.13, 0.06, 0.6, 10), w), 0, 0.55, 0), place(mesh(sphG(0.135, 12), w), 0, 0.85, 0),
      place(mesh(coneG(0.04, 0.1, 5), M(kit, 0xeeeeee)), 0.12, 0.72, 0, 0, 0, -1.4), place(mesh(coneG(0.04, 0.1, 5), M(kit, 0xeeeeee)), -0.1, 0.62, 0.05, 0, 0, 1.4), place(mesh(coneG(0.04, 0.1, 5), M(kit, 0xeeeeee)), 0, 0.8, 0.12, 1.4)); return g; } });
def({ id: 'base_spear', label: 'Spear', kind: 'melee', color: 0xd8e3ee, tags: ['spear', 'pierce', 'melee'],
  description: 'Long reach thrusts with a lunge',
  combo: [{ time: 0.34, active: [0.08, 0.18], range: 2.7, arcDeg: 45, damage: 1, hit: 'pierce', anim: 'thrust', lunge: 3, knock: 6 }, { time: 0.34, active: [0.08, 0.18], range: 2.7, arcDeg: 45, damage: 1, hit: 'pierce', anim: 'thrust', lunge: 3, knock: 6 }, { time: 0.5, active: [0.1, 0.24], range: 2.4, arcDeg: 160, damage: 2, hit: 'slash', anim: 'slashR', knock: 9 }],
  buildMesh: (kit) => { const g = new THREE.Group();
    add(g, place(mesh(cylG(0.03, 0.03, 1.5, 8), M(kit, 0xb57a43)), 0, 0.25, 0), place(mesh(geo('spearhead', () => new THREE.OctahedronGeometry(0.1, 0).scale(0.8, 2.2, 0.35)), M(kit, 0xd8e3ee)), 0, 1.12, 0),
      place(mesh(torG(0.04, 0.015, 10), M(kit, 0xff4d4d)), 0, 0.92, 0, Math.PI / 2), place(mesh(boxG(0.03, 0.18, 0.03), M(kit, 0xff4d4d)), 0.05, 0.84, 0, 0, 0, 0.3)); return g; } });
def({ id: 'base_toy_mallet', label: 'Squeaky Mallet', kind: 'melee', color: 0xff7ab8, tags: ['hammer', 'blunt', 'melee', 'toy'],
  description: 'BOINK! Huge knockback, squeaky overhead bonks',
  sfx: { hit: 'bounce', swing: 'whoosh' },
  combo: [{ time: 0.42, active: [0.12, 0.24], range: 1.8, arcDeg: 90, damage: 1, hit: 'blunt', anim: 'chop', knock: 16 }],
  heavy: { time: 0.6, active: [0.15, 0.3], range: 2.0, arcDeg: 140, damage: 2, hit: 'blunt', anim: 'chop', knock: 22, charge: 0.5 },
  buildMesh: (kit) => { const g = new THREE.Group();
    add(g, place(mesh(cylG(0.035, 0.035, 0.7, 8), M(kit, 0xffd23f)), 0, 0.25, 0), place(mesh(cylG(0.17, 0.17, 0.36, 14), M(kit, 0xff7ab8)), 0, 0.68, 0, 0, 0, Math.PI / 2),
      place(mesh(cylG(0.18, 0.18, 0.05, 14), M(kit, 0xffffff)), 0.18, 0.68, 0, 0, 0, Math.PI / 2), place(mesh(cylG(0.18, 0.18, 0.05, 14), M(kit, 0xffffff)), -0.18, 0.68, 0, 0, 0, Math.PI / 2)); return g; } });
def({ id: 'base_twin_dagger', label: 'Quick Dagger', kind: 'melee', color: 0xc58cff, tags: ['dagger', 'melee', 'fast'],
  description: 'Very fast 4-hit flurry, short reach',
  combo: [{ time: 0.18, active: [0.03, 0.1], range: 1.35, arcDeg: 100, damage: 1, anim: 'slashR', knock: 3, lunge: 1.5 }, { time: 0.18, active: [0.03, 0.1], range: 1.35, arcDeg: 100, damage: 1, anim: 'slashL', knock: 3, lunge: 1.5 }, { time: 0.2, active: [0.04, 0.12], range: 1.5, arcDeg: 50, damage: 1, anim: 'thrust', knock: 3, lunge: 2 }, { time: 0.36, active: [0.06, 0.2], range: 1.6, arcDeg: 360, damage: 1, anim: 'spin', knock: 8 }],
  buildMesh: (kit) => swordMesh(kit, { blade: 0xe6d8ff, guard: 0x9b6bff, pommel: 0x9b6bff, grip: 0x34449a, len: 0.45, w: 0.11 }) });
def({ id: 'base_pickaxe', label: 'Pickaxe', kind: 'tool', tool: 'pickaxe', color: 0xb9c2cf, tags: ['pickaxe', 'tool', 'mining'],
  description: 'Chop at enemies; smashes breakable bricks',
  sfx: { hit: 'break' },
  combo: [{ time: 0.42, active: [0.12, 0.24], range: 1.7, arcDeg: 80, damage: 1, hit: 'blunt', anim: 'chop', knock: 6 }],
  buildMesh: (kit) => { const g = new THREE.Group();
    add(g, place(mesh(cylG(0.035, 0.035, 0.85, 8), M(kit, 0xb57a43)), 0, 0.3, 0),
      place(mesh(geo('pickhead', () => { const s = new THREE.Shape(); s.moveTo(-0.38, -0.02); s.quadraticCurveTo(0, 0.16, 0.38, -0.02); s.lineTo(0.3, 0.05); s.quadraticCurveTo(0, 0.2, -0.3, 0.05); s.closePath(); const x = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }); x.translate(0, 0, -0.035); return x; }), M(kit, 0x9aa6b5)), 0, 0.66, 0),
      place(mesh(boxG(0.09, 0.1, 0.09), M(kit, 0x5d6673)), 0, 0.7, 0)); return g; } });
def({ id: 'base_shield', label: 'Round Shield', kind: 'tool', tool: 'shield', color: 0xffd23f, tags: ['shield', 'block', 'tool'],
  description: 'Hold attack (or aim) to block and bounce shots back; tap to bash',
  combo: [{ time: 0.35, active: [0.06, 0.16], range: 1.5, arcDeg: 100, damage: 1, hit: 'blunt', anim: 'bash', knock: 13, lunge: 3 }],
  buildMesh: (kit) => { const g = new THREE.Group();
    const face = place(mesh(cylG(0.38, 0.38, 0.07, 20), M(kit, 0x4d8dff)), 0, 0, 0.05, Math.PI / 2);
    add(g, face, place(mesh(torG(0.38, 0.035, 24), M(kit, 0xffc61a)), 0, 0, 0.09), place(mesh(sphG(0.09, 12), M(kit, 0xffc61a)), 0, 0, 0.1),
      place(mesh(boxG(0.06, 0.22, 0.06), M(kit, 0xffffff)), 0.18, 0.1, 0.1, 0, 0, 0.8), place(mesh(boxG(0.06, 0.22, 0.06), M(kit, 0xffffff)), -0.18, -0.12, 0.1, 0, 0, 0.8)); return g; } });

def({ id: 'base_bow', muzzle:[0,0,.54], label: 'Bow', kind: 'ranged', projectile: 'base_arrow', charge: 0.7, fireRate: 2.6, ammo: 30, color: 0xffe066, aimAssist: 30, tags: ['bow', 'ranged', 'arrow'],
  description: 'Hold attack to draw, release to loose an arrow (hold aim to zoom)', sfx: { fire: 'bow' },
  buildMesh: (kit) => { const g = new THREE.Group(); const w = M(kit, 0x8a5a2e);
    // The bow curves back from the grip at z=.04. The string endpoints
    // belong to the two actual tips, not to a translated display model.
    const limb = place(mesh(torG(0.5, 0.03, 18, Math.PI * 0.75), w), 0, 0, -0.46, 0, Math.PI / 2, Math.PI * 0.625);
    const lines=[0,1].map(()=>mesh(cylG(.009,.009,1,6),M(kit,0xfff3b8)));
    const load=add(new THREE.Group(),
      place(mesh(cylG(.018,.018,.94),w),0,0,.47,Math.PI/2),
      place(mesh(coneG(.062,.133,6),M(kit,0xc9e2ff)),0,0,.992,Math.PI/2),
      place(mesh(boxG(.015,.105,.115),M(kit,0xff4d4d)),0,0,.065));
    load.position.y=.101;
    add(g,limb,...lines,load,place(mesh(cylG(.04,.04,.16,8),M(kit,0xff4d4d)),0,0,.04));
    g.stockDraw={load,lines,half:.462,rest:-.269,pull:.25};drawString(g,0);return g; } });
def({ id: 'base_slingshot', muzzle:[0,.17,.12], label: 'Slingshot', kind: 'ranged', projectile: 'base_pebble', charge: 0.4, fireRate: 3.5, ammo: 50, color: 0xb9c2cf, tags: ['slingshot', 'ranged', 'toy'],
  description: 'Pull to the flash for two extra bank shots off walls.', sfx: { fire: 'spring' },
  buildMesh: (kit) => { const g = new THREE.Group(); const w = M(kit, 0xb57a43), b = M(kit, 0xff4d4d);
    add(g, place(mesh(cylG(0.035, 0.035, 0.22, 8), w), 0, -0.1, 0.05), place(mesh(cylG(0.03, 0.03, 0.22, 8), w), 0.08, 0.08, 0.1, 0, 0, -0.5), place(mesh(cylG(0.03, 0.03, 0.22, 8), w), -0.08, 0.08, 0.1, 0, 0, 0.5));
    const lines=[0,1].map(()=>mesh(cylG(.012,.012,1,6),b));
    const load=place(add(new THREE.Group(),
      mesh(boxG(.12,.064,.03),M(kit,0x6b3d1f)),
      place(mesh(sphG(.055),M(kit,0xb4c5e6)),0,0,.04)),0,.17);
    add(g,...lines,load);g.stockDraw={load,lines,sling:true};drawString(g,0);return g; } });
def({ id: 'base_toy_blaster', label: 'Toy Blaster', kind: 'ranged', projectile: 'base_laser', fireRate: 6, clip: 12, reload: 1.1, ammo: 96, color: 0x39e6ff, recoil: 0.6, tags: ['blaster', 'laser', 'ranged'],
  description: 'Pew pew! 12-shot clip, auto reload', sfx: { fire: 'laser' },
  buildMesh: (kit) => { const g = gunBody(kit, 0xff9a2e, 0x34449a, 0.46, 0.17);
    add(g, place(mesh(cylG(0.05, 0.06, 0.16, 10), M(kit, 0x34449a)), 0, 0.08, 0.42, Math.PI / 2), place(mesh(cylG(0.035, 0.035, 0.04, 10), kit.glow(0x39e6ff)), 0, 0.08, 0.5, Math.PI / 2),
      place(mesh(boxG(0.04, 0.06, 0.2), kit.glow(0x39e6ff, { opacity: 0.9 })), 0, 0.18, 0.15), place(mesh(torG(0.05, 0.015, 10), M(kit, 0x34449a)), 0, 0.08, 0.28)); return g; } });
def({ id: 'base_water_pistol', label: 'Water Pistol', kind: 'ranged', projectile: 'base_water_shot', auto: true, fireRate: 14, spread: 5, clip: 80, reload: 1.3, color: 0x7fd6ff, aimAssist: 25, tags: ['water', 'squirt', 'ranged', 'toy'],
  description: 'Hold attack to squirt: pushes enemies and balls around', sfx: { fire: 'splash' },
  buildMesh: (kit) => { const g = gunBody(kit, 0x2ec4b6, 0xffd23f, 0.4, 0.18);
    add(g, place(mesh(sphG(0.13, 12), M(kit, 0x7fd6ff, { transparent: true, opacity: 0.7 })), 0, 0.26, 0.08), place(mesh(cylG(0.025, 0.03, 0.18, 8), M(kit, 0xffd23f)), 0, 0.08, 0.38, Math.PI / 2)); return g; } });
def({ id: 'base_confetti_cannon', label: 'Confetti Popper', kind: 'ranged', projectile: 'base_confetti_pellet', pellets: 8, spread: 24, fireRate: 1.6, clip: 2, reload: 1.2, ammo: 40, recoil: 5, color: 0xff7ab8, tags: ['shotgun', 'spread', 'ranged', 'party'],
  description: 'Close-range party blast; big recoil hop (shoot down mid-air!)', sfx: { fire: 'blast' },
  buildMesh: (kit) => { const g = new THREE.Group();
    add(g, place(mesh(boxG(0.1, 0.2, 0.12), M(kit, 0x9b6bff)), 0, -0.06, -0.02, 0.35), place(mesh(cylG(0.15, 0.08, 0.6, 14), M(kit, 0xff7ab8)), 0, 0.09, 0.2, Math.PI / 2),
      place(mesh(torG(0.15, 0.025, 16), M(kit, 0xffd23f)), 0, 0.09, 0.5), place(mesh(torG(0.11, 0.02, 14), M(kit, 0x52d06a)), 0, 0.09, 0.25)); return g; } });
def({ id: 'base_boomerang', label: 'Boomerang', kind: 'ranged', projectile: 'base_boomerang_spin', fireRate: 3, maxActive: 1, color: 0xff9a2e, aimAssist: 30, tags: ['boomerang', 'thrown', 'ranged'],
  description: 'Throw it, it hits everything on the way out and back', sfx: { fire: 'whoosh' },
  buildMesh: (kit) => place(boomerangMesh(kit), 0, 0.05, 0.15) });

def({ id: 'base_grappling_hook', label: 'Grappling Hook', kind: 'tool', tool: 'grapple', range: 22, color: 0xd8e3ee, tags: ['grapple', 'hook', 'tool', 'traversal'],
  description: 'Attack: zip to a wall or ledge in front (aim for precision). Jump to let go with a fling. Yanks enemies to you.',
  buildMesh: (kit) => { const g = gunBody(kit, 0x5d6673, 0xff4d4d, 0.36, 0.16); const hk = M(kit, 0xd8e3ee);
    const claw = new THREE.Group(); claw.position.set(0, 0.08, 0.36);
    add(claw, place(mesh(coneG(0.06, 0.14, 8), hk), 0, 0, 0.06, Math.PI / 2));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add(claw, place(mesh(boxG(0.025, 0.1, 0.025), hk), Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.0, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9)); }
    add(g, place(mesh(cylG(.048,.059,.164,10),M(kit,0xb57a43)),0,.08,.288,Math.PI/2));
    add(g, claw, place(mesh(torG(0.06, 0.02, 12), M(kit, 0xb57a43)), 0, 0.08, 0.05)); return g; } });
def({ id: 'base_jetpack', label: 'Jetpack', kind: 'tool', tool: 'jetpack', slot: 'back', fuel: 1.8, color: 0xff7a2a, tags: ['jetpack', 'fly', 'back', 'tool'],
  description: 'Back slot. Hold jump in the air to fly up (fuel refills on the ground)',
  buildMesh: (kit) => { const g = new THREE.Group(); const body = M(kit, 0xd8e3ee), red = M(kit, 0xff4d4d), dark = M(kit, 0x5d6673);
    for (const x of [-0.14, 0.14]) {
      add(g, place(mesh(geo('jtank', () => new THREE.CapsuleGeometry(0.11, 0.32, 4, 12)), body), x, 0.05, -0.12), place(mesh(coneG(0.12, 0.12, 12), red), x, 0.36, -0.12),
        place(mesh(cylG(0.07, 0.1, 0.1, 10), dark), x, -0.27, -0.12), place(mesh(cylG(0.05, 0.05, 0.02, 10), kit.glow(0xff9a2e)), x, -0.33, -0.12));
    }
    add(g, place(mesh(boxG(0.3, 0.3, 0.06), dark), 0, -0.1, -0.02), place(mesh(boxG(0.08, 0.06, 0.08), kit.glow(0x52d06a)), 0, 0.1, -0.04)); return g; } });
def({ id: 'base_umbrella', label: 'Umbrella Glider', kind: 'tool', tool: 'glider', slot: 'back', glideFall: 1.5, color: 0xff7ab8, tags: ['glider', 'umbrella', 'back', 'tool'],
  description: 'Back slot. Hold jump while falling to float down slowly',
  buildMesh: (kit) => { const g = new THREE.Group();
    const can = mesh(geo('umbr', () => new THREE.SphereGeometry(0.75, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.38)), M(kit, 0xff7ab8, { side: THREE.DoubleSide }));
    const stripes = mesh(geo('umbr2', () => new THREE.SphereGeometry(0.752, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.38)), M(kit, 0xffffff, { side: THREE.DoubleSide, transparent: true, opacity: 0.0 }));
    add(g, place(mesh(cylG(0.025, 0.025, 1.2, 6), M(kit, 0x34449a)), 0, 0.45, 0), place(can, 0, 0.65, 0), stripes && place(stripes, 0, 0.65, 0), place(mesh(sphG(0.05, 8), M(kit, 0xffd23f)), 0, 1.4, 0),
      place(mesh(torG(0.07, 0.022, 10, Math.PI), M(kit, 0x34449a)), 0.07, -0.15, 0, 0, 0, Math.PI));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(g, place(mesh(sphG(0.035, 6), M(kit, 0xffd23f)), Math.cos(a) * 0.7, 0.92, Math.sin(a) * 0.7)); }
    stripes.visible = false; return g; } });

// The gallery shares normal gear slots, ammo and damage events with the
// rest of the game. Each cartridge is an actual travelling projectile.
const cartridges=[];
// Sound, pitch, gain, hand travel and time back on target. The hand
// motion never turns the lens or changes the trajectory of another shot.
const reports={
 flint:['cannon',1.32,.67,1.12,.19],musket:['blast',.86,.70,1.26,.24],
 blunder:['cannon',.73,.78,1.50,.28],six:['shoot',.78,1,1.06,.18],
 pistol:['shoot',1.23,.88,.57,.11],smg:['shoot',1.51,.61,.34,.072],
 carbine:['shoot',.97,.86,.62,.13],pump:['blast',1.07,.70,1.34,.23],
 scope:['blast',1.41,.59,.93,.20],prism:['laser',1.28,.84,.49,.105],
 comet:['laser',.48,1,1.24,.23],wisp:['zap',.76,.94,.38,.18],
 rail:['laser',.81,1,1.05,.21]
};
function roundMesh(k,id,era,color,r){
 const shell=k.glow(color),core=k.glow(0xfff9d7);
 const g=pivot(k,r),body=g.children[0];
 if(id==='prism'){
  const oct=mesh(geo('prismRound',()=>new THREE.OctahedronGeometry(.092)),M(k,color));
  oct.scale.z=1.65;body.add(oct,mesh(torG(.066,.012,8),core));
 }else if(id==='wisp'){
  body.add(mesh(sphG(.064,8),core));
  for(const s of [-1,1])body.add(place(mesh(coneG(.04,.23,6),shell),s*.069,0,-.062,-Math.PI/2,0,-.12*s));
 }else if(id==='comet'){
  body.add(mesh(sphG(.145,10),shell),mesh(torG(.153,.016,12),core));
  body.add(place(mesh(coneG(.078,.27,7),core),0,0,-.156,-Math.PI/2));
 }else if(id==='rail'){
  body.add(mesh(sphG(.073,8),core),place(mesh(cylG(.047,.021,.49,7),shell),0,0,-.235,Math.PI/2));
 }else if(era==='antique'||id==='pump'){
  body.add(mesh(sphG(.084,8),shell));
  if(id==='musket'||id==='flint')body.add(place(mesh(sphG(.048,7),core),0,0,-.053));
 }else{
  const l=id==='scope'?.36:id==='pistol'?.125:.21;
  body.add(mesh(sphG(.061,8),core),place(mesh(coneG(.063,l,7),shell),0,0,-l*.5,-Math.PI/2));
 }
 return g;
}
const arsenal=[
 ['flint','Firefly Flintlock','antique',0xc07840,1,18,1.45,1,2,1,38,5,{knock:15,gravity:4},'One emphatic shot pushes a foe off a ledge.'],
 ['musket','Longleaf Musket','antique',0x81503a,1,15,2.2,1,.4,1,67,6,{pierce:3,zoom:.45},'Line up several targets before committing.'],
 ['blunder','Bellmouth Blunderbuss','antique',0xe8ab44,1,20,1.8,1,32,9,24,1,{life:.52,knock:7},'A wide, short-lived fan for crowded doorways.'],
 ['six','Canyon Revolver','western',0xed974b,6,48,1.5,3,2,1,49,2,{bounce:1},'Bank a shot around a corner.'],
 ['pistol','Ribbon Pistol','modern',0x389bb5,12,96,.8,6,1,1,50,1,{},'Quick reload and predictable single shots.'],
 ['smg','Hornet SMG','modern',0xe9bb37,28,196,1.35,13,8,1,43,1,{auto:true},'Run down a swarm with short bursts.'],
 ['carbine','Spruce Carbine','modern',0x4ea781,20,140,1.6,7,2.6,1,60,1.5,{auto:true,zoom:.55},'Sustained fire at middle distance.'],
 ['pump','Boardwalk Shotgun','modern',0xde515a,5,40,2.1,1.35,16,6,38,1,{life:.55},'A tight group of pellets for a close charge.'],
 ['scope','Lookout Rifle','modern',0x647cd4,4,28,2.4,1.1,.12,1,75,4,{zoom:.32,pierce:1},'Focus for a long shot through two foes.'],
 ['prism','Prism Repeater','future',0x24ded8,14,112,1.6,5,2,1,42,1,{auto:true,bounce:4,life:2.2},'Send bright ricochets through a narrow corridor.'],
 ['comet','Comet Lobber','future',0xff62a4,3,21,2,1.2,1,1,23,2,{gravity:18,splash:3},'Arc a splash over low cover.'],
 ['wisp','Wisp Beacon','future',0xb77afa,6,36,1.8,2.5,5,1,16,2,{homing:6,life:3},'Slow lights steer toward nearby enemies.'],
 ['rail','Aurora Rail','future',0x9bfa61,2,20,2.1,1,.18,1,72,3,{pierce:12,zoom:.48},'Drive a green beam through a whole column.']
];
for(const [id,label,era,color,clip,ammo,reload,fireRate,spread,pellets,speed,damage,o,role] of arsenal){
 const projectile='gallery_round_'+id,radius=o.splash?.18:.09;
 const [fire,firePitch,fireVolume,kick,settle]=reports[id];
 cartridges.push(defineProjectile({id:projectile,label:label+' shot',speed,radius,life:o.life||1.45,
  gravity:o.gravity,bounce:o.bounce,pierce:o.pierce,splash:o.splash,homing:o.homing,color,
  hit:{kind:'shot',damage,knock:o.knock||2},buildMesh:k=>roundMesh(k,id,era,color,radius)}));
 def({id:'gallery_'+id,label,kind:'ranged',projectile,color,clip,ammo,reload,fireRate,spread,pellets,auto:!!o.auto,zoom:o.zoom,
  sfx:{fire,firePitch,fireVolume},tags:['gun','fps',era,'shooter','ranged',id],description:role+' '+clip+' per reload · '+reload+' s · '+ammo+' rounds.',
  buildMesh:k=>{
   const antique=era==='antique',future=era==='future',compact=['six','flint','pistol','smg'].includes(id);
   const L=compact?.43:id==='musket'||id==='scope'?.93:.7;
   const steel=M(k,0x293353),light=M(k,0xd1e3ef),paint=M(k,color),lit=k.glow(color),gold=M(k,0xf4bf57);
   const g=gunBody(k,antique?0xa35930:color,0x25304d,L*.75,.17);
   // Separate moving parts from the stock. Both the hand model and the
   // eye model read a shared clock, including if the camera changes.
   const rig=g.galleryRig={id,kick,settle,tip:L+.034,flashColor:future?color:0xffde7d};
   const mount=child=>{g.add(child);return child};
   const block=(x,y,z,w,h,d,m)=>mount(place(mesh(boxG(w,h,d),m),x,y,z));
   const barrel=(y,z,r,l,m,r2=r)=>mount(place(mesh(cylG(r2,r,l,12),m),0,y,z,Math.PI/2));
   if(!compact)block(0,.05,-.18,.135,.16,.32,antique?paint:steel);
   if(era==='modern'){
    rig.slide=block(0,.14,.13,.16,.115,.43,steel);
    block(0,.207,.16,.066,.022,.36,light);
    if(id!=='pistol'&&id!=='pump')rig.mag=block(0,-.065,.18,.094,.21,.13,steel);
    if(id==='smg'){
     rig.mag.rotation.x=-.32;
     for(const x of [-.063,.063])block(x,.112,-.14,.031,.05,.26,light);
     block(0,.067,-.285,.148,.14,.046,steel);
    }
    if(id==='pistol')for(const x of [-.058,.058])block(x,.204,-.047,.025,.048,.044,lit);
    if(id==='scope')for(const x of [-1,1])block(x*.082,.022,.464,.038,.054,.4,steel).rotation.y=.1*x;
    for(let j=0;j<4;j++)block(0,.142,.22+j*.045,.17,.067,.017,paint);
   }
   if(id==='six'){
    const drum=rig.drum=barrel(.13,.094,.122,.166,gold);
    for(let n=0;n<6;n++){
     const a=n*Math.PI/3;
     drum.add(place(mesh(cylG(.022,.022,.17,6),steel),.103*Math.sin(a),0,.103*Math.cos(a)));
    }
    block(0,.191,-.06,.07,.051,.09,steel).rotation.x=.52;
   }
   if(antique){
    const cock=rig.cock=mount(place(new THREE.Group(),.076,.145,.017));
    cock.add(place(mesh(boxG(.038,.118,.04),gold),0,.052,0),
     place(mesh(boxG(.044,.034,.068),steel),0,.102,.02),
     place(mesh(boxG(.038,.027,.04),light),0,.098,.067));
    barrel(.16,.2,.092,.045,gold);
    if(id==='musket'){
     barrel(.039,.53,.028,.76,gold);
     for(const at of [.45,.81])block(0,.092,at,.14,.17,.046,paint);
    }else if(id==='flint')barrel(.113,-.056,.099,.068,gold);
    else for(const x of [-1,1])block(x*.09,.096,.37,.024,.05,.315,gold).rotation.y=.13*x;
   }
   barrel(.127,L*.65,.062,L*.7,steel,id==='blunder'?.17:.062);
   barrel(.127,L,id==='blunder'?.185:.075,.05,antique?gold:light);
   barrel(.127,L+.026,id==='blunder'?.15:.05,.012,future?lit:steel);
   if(id==='pump'){
    barrel(.022,.34,.045,.61,steel);
    const pump=rig.pump=barrel(.02,.45,.068,.27,paint);
    for(let j=-1;j<2;j++)pump.add(place(mesh(cylG(.071,.071,.016),steel),0,.06*j,0));
   }
   if(o.zoom&&id!=='musket'){
    block(0,.21,.12,.078,.12,.15,steel);
    barrel(.30,.12,.082,.33,steel);barrel(.30,-.055,.085,.028,paint);
    barrel(.30,-.075,.068,.016,steel);barrel(.30,-.085,.051,.012,M(k,0x396c98));
    const glint=mount(place(mesh(sphG(.011,8),k.glow(0xcfebff)),.017,.321,-.092));
    glint.scale.x=1.72;glint.rotation.z=-.52;
    block(0,.3,-.094,.012,.012,.012,lit);
   }else block(0,.217,L*.52,.034,.065,.034,future?lit:gold);
   if(future){
    rig.rings=[];
    for(let j=0;j<(id==='rail'?6:3);j++)rig.rings.push(barrel(.127,.32+.063*j,id==='comet'?.15:.104,.03,j%2?light:lit));
    block(0,.142,.02,.19,.072,.18,lit);
    if(id==='wisp'){
     rig.fins=[];
     // Both vanes rock around the same fixed axle.
     block(0,.12,.31,.289,.049,.061,steel);
     for(const side of [-1,1]){
      const fin=block(side*.136,.12,.31,.05,.22,.27,paint);
      fin.add(place(mesh(sphG(.045,8),lit),0,.095,.107));rig.fins.push(fin);
     }
    }
    if(id==='comet'){
     rig.core=mount(place(mesh(sphG(.136,10),lit),0,.112,.379));
     barrel(.127,.552,.163,.054,steel);
    }
    if(id==='prism'){
     rig.prism=mount(place(mesh(geo('prism',()=>new THREE.OctahedronGeometry(.083)),paint),0,.25,.106));
     rig.prism.scale.y=1.36;
     rig.prism.add(place(mesh(torG(.09,.008,10),k.glow(0xeaffff)),0,0,0,Math.PI/2));
    }
    if(id==='rail')for(const side of [-1,1])block(side*.091,.127,.488,.033,.07,.48,light);
   }
   return g;
  }});
}

export const weapons = W;

// ------------------------------------------------------------------ PROPS
const P = [];
const prop = (spec) => { const d = defineProp(spec); if (d) P.push(d); return d; };
const ballMesh = (r, build) => (kit) => { const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = r; build(kit, spin); return new THREE.Group().add(spin); };

prop({ id: 'base_crate', label: 'Wooden Crate', category: 'items', radius: 0.45, mass: 3, bounce: 0.15, shape: 'box', carry: 'overhead', kickable: false, throwSpeed: 13, hit: { kind: 'blunt', damage: 2 }, roll: false, tags: ['crate', 'box', 'throw'],
  description: 'Pick up (action), throw (attack) at enemies',
  buildMesh: (kit) => { const g = new THREE.Group(); const w = M(kit, 0xc98a4b), d = M(kit, 0x8a5a2e);
    add(g, place(mesh(boxG(0.84, 0.84, 0.84), w), 0, 0.45, 0));
    for (const [x, z, ry] of [[0, 0.43, 0], [0, -0.43, 0], [0.43, 0, Math.PI / 2], [-0.43, 0, Math.PI / 2]]) {
      add(g, place(mesh(boxG(0.9, 0.1, 0.05), d), x, 0.08, z, 0, ry), place(mesh(boxG(0.9, 0.1, 0.05), d), x, 0.82, z, 0, ry), place(mesh(boxG(1.1, 0.09, 0.04), d), x, 0.45, z, 0, ry, Math.PI / 4.4));
    }
    return g; } });
prop({ id: 'base_barrel', label: 'Barrel', category: 'items', radius: 0.4, height: 0.95, mass: 2.5, bounce: 0.2, shape: 'oval', roll: false, carry: 'overhead', kickable: true, throwSpeed: 12, hit: { kind: 'blunt', damage: 2 }, tags: ['barrel', 'throw'],
  buildMesh: (kit) => { const g = new THREE.Group(); const w = M(kit, 0xb57a43), band = M(kit, 0x5d6673);
    add(g, place(mesh(geo('barrel', () => { const pts = []; for (let i = 0; i <= 8; i++) { const v = i / 8; pts.push(new THREE.Vector2(0.33 + Math.sin(v * Math.PI) * 0.07, v * 0.92)); } return new THREE.LatheGeometry(pts, 16); }), w), 0, 0.01, 0),
      place(mesh(cylG(0.335, 0.335, 0.02, 16), M(kit, 0x8a5a2e)), 0, 0.93, 0));
    for (const y of [0.14, 0.78]) add(g, place(mesh(torG(0.36, 0.025, 18), band), 0, y, 0, Math.PI / 2));
    return g; } });
prop({ id: 'base_bomb', label: 'Fuse Bomb', category: 'items', radius: 0.32, mass: 1.2, bounce: 0.35, shape: 'ball', carry: 'overhead', kickable: true, throwSpeed: 15, fuse: 3, blast: 3.2, blastDamage: 3, hit: { kind: 'blunt', damage: 1 }, tags: ['bomb', 'explosive', 'throw'],
  description: 'Lights when you pick it up, kick it or hit it: 3 s fuse, then BOOM (respawns)',
  buildMesh: ballMesh(0.32, (kit, spin) => {
    add(spin, place(mesh(sphG(0.32, 18), M(kit, 0x2a2a3a)), 0, 0, 0), place(mesh(cylG(0.11, 0.12, 0.1, 12), M(kit, 0x5d6673)), 0, 0.31, 0),
      place(mesh(geo('fuse', () => new THREE.TorusGeometry(0.1, 0.02, 6, 10, Math.PI * 0.8)), M(kit, 0xc98a4b)), 0.08, 0.38, 0, 0, 0, 0.2), place(mesh(sphG(0.045, 8), kit.glow(0xffd23f)), 0.17, 0.43, 0),
      place(mesh(sphG(0.08, 8), M(kit, 0xffffff, { transparent: true, opacity: 0.6 })), -0.12, 0.14, 0.22));
  }) });
prop({ id: 'base_beach_ball', label: 'Beach Ball', category: 'sports', radius: 0.45, mass: 0.3, bounce: 0.8, shape: 'ball', carry: 'overhead', kickable: true, throwSpeed: 16, gravityScale: 0.55, hit: { kind: 'ball', damage: 1 }, tags: ['ball', 'beach', 'kick'],
  buildMesh: ballMesh(0.45, (kit, spin) => {
    const cols = [0xff4d4d, 0xffffff, 0x4d8dff, 0xffd23f, 0xffffff, 0x52d06a];
    for (let i = 0; i < 6; i++) add(spin, mesh(geo('bb' + i, () => new THREE.SphereGeometry(0.45, 4, 12, (i / 6) * Math.PI * 2, Math.PI / 3)), M(kit, cols[i])));
    add(spin, place(mesh(cylG(0.08, 0.08, 0.92, 10), M(kit, 0xffffff)), 0, -0.46, 0));
  }) });
prop({ id: 'base_ball', label: 'Rubber Ball', category: 'sports', radius: 0.32, mass: 0.6, bounce: 0.7, shape: 'ball', carry: 'overhead', kickable: true, throwSpeed: 18, hit: { kind: 'ball', damage: 1 }, tags: ['ball', 'kick'],
  buildMesh: ballMesh(0.32, (kit, spin) => { add(spin, mesh(sphG(0.32, 18), M(kit, 0xff4d4d)), place(mesh(torG(0.322, 0.03, 24), M(kit, 0xffffff)), 0, 0, 0), place(mesh(torG(0.322, 0.03, 24), M(kit, 0xffffff)), 0, 0, 0, Math.PI / 2)); }) });
prop({ id: 'base_boulder', label: 'Heavy Boulder', category: 'items', radius: 0.6, mass: 7, bounce: 0.1, shape: 'ball', carry: 'none', kickable: true, hit: { kind: 'crush', damage: 3 }, tags: ['rock', 'boulder', 'heavy'],
  description: 'Too heavy to lift: dive into it or blast it to roll it',
  buildMesh: ballMesh(0.6, (kit, spin) => { add(spin, place(mesh(geo('boulder', () => new THREE.DodecahedronGeometry(0.6, 1)), M(kit, 0x8d96a3)), 0, 0, 0, 0.3, 0.2), place(mesh(geo('boulder2', () => new THREE.DodecahedronGeometry(0.22, 0)), M(kit, 0x6cd24a)), 0.25, 0.42, 0.1)); }) });
prop({ id: 'base_clay_pot', label: 'Clay Pot', category: 'items', radius: 0.32, height: 0.7, mass: 1, bounce: 0.1, shape: 'box', roll: false, carry: 'overhead', kickable: false, throwSpeed: 14, hit: { kind: 'blunt', damage: 1 }, respawn: false, tags: ['pot', 'breakable', 'coin'],
  description: 'Throw it: it shatters and drops a coin',
  onImpact: (prop, info, ctx) => { if (info.speed > 7 && prop.lastTouch && !prop._broken) breakPot(prop, ctx); },
  buildMesh: (kit) => { const g = new THREE.Group();
    add(g, place(mesh(geo('pot', () => { const pts = [[0.0, 0], [0.2, 0.02], [0.3, 0.2], [0.3, 0.38], [0.18, 0.56], [0.15, 0.62], [0.2, 0.68]].map(([x, y]) => new THREE.Vector2(x, y)); return new THREE.LatheGeometry(pts, 14); }), M(kit, 0xd8743a)), 0, 0, 0),
      place(mesh(torG(0.3, 0.025, 16), M(kit, 0x8a5a2e)), 0, 0.3, 0, Math.PI / 2)); return g; } });
prop({ id: 'base_tnt_crate', label: 'Boom Crate', category: 'items', radius: 0.4, mass: 2.5, bounce: 0.1, shape: 'box', roll: false, carry: 'overhead', kickable: false, throwSpeed: 12, fuse: 0.9, blast: 3.6, blastDamage: 4, respawn: false, hit: { kind: 'blunt', damage: 2 }, tags: ['tnt', 'explosive', 'crate'],
  description: 'Lights when picked up or hit: throw it quickly!',
  buildMesh: (kit) => { const g = new THREE.Group();
    add(g, place(mesh(boxG(0.76, 0.76, 0.76), M(kit, 0xff4d4d)), 0, 0.4, 0), place(mesh(boxG(0.8, 0.14, 0.8), M(kit, 0xffd23f)), 0, 0.4, 0),
      place(mesh(boxG(0.12, 0.3, 0.02), M(kit, 0x222233)), 0, 0.4, 0.41), place(mesh(boxG(0.3, 0.1, 0.02), M(kit, 0x222233)), 0, 0.52, 0.41)); return g; } });

function breakPot(prop, ctx) {
  prop._broken = true;
  const c = prop.pos.clone(); c.y += 0.35;
  try { ctx.particles?.burst('debris', c, { count: 10, color: 0xd8743a }); ctx.audio?.play('break', { pos: c }); } catch (e) {}
  try { ctx.spawn?.('coin', { pos: [c.x, c.y, c.z], props: { pop: true, autoCollect: false } }); } catch (e) {}
  prop.object3D.visible = false; prop.destroy();
}

export const props = P;
export default [...P, ...W, ...cartridges, arrow, pebble, laser, water, boomerangProj, confetti].filter(Boolean);
