// dune gear: projectiles (enemy + player) and weapons/tools. Mirror Shield (blocks; reflects SUNBEAMS where you face),
// Crescent Blade (reflects shots), Sand Glass (local time-slow bubble), Scarab Sling, Sun Staff (light bolts that wake glyph
// receivers), Lapis Spear, Obsidian Maul, Dune Bow, Glyph Chakram, Feather Fan (glider), Sunburst Censer.
import * as THREE from 'three';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { D, C, scarabBody, sunDisc, glyph, ball, cylC, coneC, torusC } from './models.js';
import { spawnFx } from './spells.js';

const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };
const mk = (fn) => (kit) => fn(kit, D(kit));
const lift = (o, y) => { o.position.y = y; return o; };
// light projectiles wake whatever they hit like a short sunbeam (receivers light for a moment, braziers ignite, glass warms)
const lightImpact = (secs) => (proj, info, ctx) => {
  const e = info?.entity; if (!e) return;
  try { if (typeof e.solarFlare === 'function') e.solarFlare(secs); else if (typeof e.beamHit === 'function' && !e.isEnemy) e.beamHit({ o: proj.pos.clone(), d: proj.body?.vel?.clone().normalize() || new THREE.Vector3(0, 0, 1), point: info.point || proj.pos.clone(), color: 'gold', power: 2, src: proj }, ctx); } catch (err) {}
};

// ============================================================ projectiles
export const lapisBolt = defineProjectile({ id: 'dune_lapis_bolt', franchise: 'dune', speed: 16, gravity: 0, radius: 0.18, life: 2.2, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: 0x4f7cff,
  buildMesh: mk((kit, F) => { const g = kit.group(); const b = coneC(kit, 0.14, 0.5, F.g(0x4f7cff, 1), 4); b.rotation.x = Math.PI / 2; b.position.y = 0.18; g.add(b); return g; }) });
export const sandBomb = defineProjectile({ id: 'dune_sand_bomb', franchise: 'dune', speed: 13, gravity: 18, radius: 0.3, life: 4, hit: { kind: 'blunt', damage: 1, knock: 4 }, splash: 1.6, trail: 'dust', color: 0xedcf8e,
  buildMesh: mk((kit, F) => kit.group(lift(ball(kit, 0.3, F.m('sand')), 0.3))) });
export const sandSpit = defineProjectile({ id: 'dune_sand_spit', franchise: 'dune', speed: 14, gravity: 6, radius: 0.2, life: 2, hit: { kind: 'blunt', damage: 1, knock: 3 }, trail: 'dust', color: 0xd6a85c,
  buildMesh: mk((kit, F) => kit.group(lift(ball(kit, 0.2, F.m('sandDark')), 0.2))) });
export const venom = defineProjectile({ id: 'dune_venom', franchise: 'dune', speed: 15, gravity: 4, radius: 0.18, life: 2, hit: { kind: 'magic', damage: 1 }, trail: 'bubble', color: 0x8cff6a,
  buildMesh: mk((kit) => kit.group(lift(ball(kit, 0.18, kit.mat(0x8cff6a, { emissive: 0x3a8a20 })), 0.18))) });
export const spiritPuff = defineProjectile({ id: 'dune_spirit_puff', franchise: 'dune', speed: 6, gravity: 0, radius: 0.25, life: 3.5, homing: 2.5, hit: { kind: 'magic', damage: 1 }, trail: 'magic', color: 0x3ff0dc,
  buildMesh: mk((kit) => { const s = ball(kit, 0.25, kit.mat(0x9ff8ee, { transparent: true, opacity: 0.7, emissive: 0x2fc6b8 })); s.position.y = 0.25; s.castShadow = false; return kit.group(s); }) });
export const sunSpark = defineProjectile({ id: 'dune_sun_spark', franchise: 'dune', speed: 14, gravity: 2, radius: 0.18, life: 2, hit: { kind: 'fire', damage: 1, element: 'fire' }, trail: 'ember', color: 0xffd65a,
  buildMesh: mk((kit, F) => kit.group(lift(ball(kit, 0.16, F.g('glow', 1)), 0.18))) });
export const solarOrb = defineProjectile({ id: 'dune_solar_orb', franchise: 'dune', speed: 9, gravity: 0, radius: 0.45, life: 5, homing: 1.4, hit: { kind: 'fire', damage: 1, element: 'light', knock: 5 }, trail: 'ember', color: 0xffb020,
  buildMesh: mk((kit, F) => { const g = kit.group(); g.add(lift(ball(kit, 0.35, F.g('glow', 1)), 0.45)); const t = torusC(kit, 0.45, 0.04, F.m('gold')); t.position.y = 0.45; t.rotation.x = Math.PI / 2; g.add(t); return g; }) });
export const glyphDart = defineProjectile({ id: 'dune_glyph_dart', franchise: 'dune', speed: 22, gravity: 0, radius: 0.1, life: 1.6, hit: { kind: 'pierce', damage: 1 }, color: 0x2a4fa8,
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.025, 0.025, 0.5, F.m('lapis'), 5); s.rotation.x = Math.PI / 2; s.position.y = 0.1; g.add(s); const h = coneC(kit, 0.05, 0.14, F.m('gold'), 4); h.rotation.x = Math.PI / 2; h.position.set(0, 0.1, 0.3); g.add(h); return g; }) });
export const scarabShot = defineProjectile({ id: 'dune_scarab_shot', franchise: 'dune', speed: 24, gravity: 9, radius: 0.16, life: 2, bounce: 2, hit: { kind: 'blunt', damage: 1, knock: 4 }, color: 0x2fc6b8,
  buildMesh: mk((kit) => { const s = scarabBody(kit, 0.14, 'turq'); s.position.y = 0.04; return kit.group(s); }) });
export const sunBolt = defineProjectile({ id: 'dune_sun_bolt', franchise: 'dune', speed: 34, gravity: 0, radius: 0.2, life: 1.2, pierce: 2, hit: { kind: 'fire', damage: 2, element: 'light', knock: 3 }, trail: 'trail', color: 0xffd65a, onImpact: lightImpact(1.5),
  buildMesh: mk((kit, F) => { const g = kit.group(); const c = cylC(kit, 0.09, 0.09, 1.1, F.g('glow', 1), 6); c.rotation.x = Math.PI / 2; c.position.y = 0.2; c.castShadow = false; g.add(c); g.add(lift(ball(kit, 0.18, F.g('gold', 1)), 0.2)); return g; }) });
export const chakram = defineProjectile({ id: 'dune_chakram', franchise: 'dune', speed: 20, gravity: 0, radius: 0.3, life: 1.6, bounce: 3, pierce: 2, hit: { kind: 'slash', damage: 2, knock: 4 }, trail: 'trail', color: 0x2fc6b8,
  buildMesh: mk((kit, F) => { const g = kit.group(); const t = torusC(kit, 0.26, 0.05, F.m('gold'), undefined, 16); t.rotation.x = Math.PI / 2; t.position.y = 0.3; g.add(t); const i = torusC(kit, 0.16, 0.03, F.m('turq'), undefined, 12); i.rotation.x = Math.PI / 2; i.position.y = 0.3; g.add(i); return g; }) });
export const javelin = defineProjectile({ id: 'dune_lapis_javelin', franchise: 'dune', speed: 28, gravity: 8, radius: 0.16, life: 2, pierce: 2, hit: { kind: 'pierce', damage: 3, knock: 5 }, color: 0x2a4fa8,
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.035, 0.035, 1.4, F.m('lapis'), 6); s.rotation.x = Math.PI / 2; s.position.y = 0.16; g.add(s); const h = coneC(kit, 0.08, 0.3, F.m('gold'), 4); h.rotation.x = Math.PI / 2; h.position.set(0, 0.16, 0.8); g.add(h); return g; }) });
export const sandArrow = defineProjectile({ id: 'dune_sand_arrow', franchise: 'dune', speed: 30, gravity: 7, radius: 0.12, life: 2, hit: { kind: 'pierce', damage: 2 }, color: 0xf2b632,
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.025, 0.025, 0.9, F.m('clay'), 5); s.rotation.x = Math.PI / 2; s.position.y = 0.12; g.add(s); const h = coneC(kit, 0.05, 0.16, F.m('obsidian'), 4); h.rotation.x = Math.PI / 2; h.position.set(0, 0.12, 0.5); g.add(h); const f = kit.box(0.14, 0.02, 0.16, F.m('turq')); f.position.set(0, 0.12, -0.4); g.add(f); return g; }) });
export const gust = defineProjectile({ id: 'dune_gust', franchise: 'dune', speed: 18, gravity: 0, radius: 0.7, life: 0.55, pierce: 6, hit: { kind: 'blunt', damage: 1, knock: 13 }, trail: 'dust', color: 0xf4e7c8,
  buildMesh: mk((kit) => { const s = torusC(kit, 0.5, 0.08, kit.mat(0xf4e7c8, { transparent: true, opacity: 0.6 }), undefined, 16); s.position.y = 0.7; s.castShadow = false; return kit.group(s); }) });
export const swarmScarab = defineProjectile({ id: 'dune_swarm_scarab', franchise: 'dune', speed: 13, gravity: 0, radius: 0.18, life: 3, homing: 6, hit: { kind: 'pierce', damage: 1, knock: 2 }, trail: 'magic', color: 0xf2b632,
  buildMesh: mk((kit) => { const s = scarabBody(kit, 0.16, 'gold', { trim: 'lapis' }); s.position.y = 0.05; return kit.group(s); }) });
export const PROJECTILES = [lapisBolt, sandBomb, sandSpit, venom, spiritPuff, sunSpark, solarOrb, glyphDart, scarabShot, sunBolt, chakram, javelin, sandArrow, gust, swarmScarab];

// ============================================================ weapons
// Wave 4 re-home: every dune weapon declares its combat family / archetype / traits (values from the W3-12 REHOME table)
const DECL = {
  dune_crescent_blade: ['blades', 'curveblade', ['returning']], dune_dune_bow: ['bows', 'longbow', ['twin']], dune_feather_fan: ['rig', null, []],
  dune_glyph_chakram: ['returners', 'chakram', ['ricochet']], dune_gust_censer: ['staves', 'censer', ['gust']], dune_lapis_spear: ['polearms', 'trident', ['chilling']],
  dune_mirror_shield: ['shields', 'mirror', ['lantern']], dune_obsidian_maul: ['greats', 'maul', ['giantkiller']], dune_sand_glass: ['gadget', null, []],
  dune_scarab_sling: ['blasters', 'popper', ['ricochet']], dune_sun_staff: ['staves', 'rod', ['lantern']],
};
const W = (spec) => { const d = DECL[spec.id]; return defineWeapon({ franchise: 'dune', ...(d ? { family: d[0], ...(d[1] ? { archetype: d[1] } : {}), traits: d[2] } : {}), ...spec }); };
export const mirrorShield = W({ id: 'dune_mirror_shield', label: 'Mirror Shield', kind: 'tool', tool: 'shield', block: { arcDeg: 140, parry: 0.35 }, color: 0xffd65a, tags: ['shield', 'mirror', 'block', 'reflect', 'light'],
  description: 'Hold aim/attack to block. Blocking turns you into a MIRROR: sunbeams that hit you shoot off the way you face. Parry reflects shots',
  combo: [{ time: 0.4, active: [0.08, 0.2], range: 1.5, arcDeg: 100, damage: 1, hit: 'blunt', knock: 7, anim: 'bash' }],
  buildMesh: mk((kit, F) => { const g = kit.group(); const back = cylC(kit, 0.42, 0.42, 0.08, F.m('lapis'), 20); back.rotation.x = Math.PI / 2; g.add(back); const face = cylC(kit, 0.36, 0.36, 0.06, kit.mat(0xfff4d0, { emissive: 0x8a7a40 }), 20); face.rotation.x = Math.PI / 2; face.position.z = 0.04; g.add(face);
    const rim = torusC(kit, 0.42, 0.04, F.m('gold'), undefined, 20); g.add(rim); const sd = sunDisc(kit, 0.1, 0.8); sd.position.z = 0.08; g.add(sd); return g; }) });
export const crescentBlade = W({ id: 'dune_crescent_blade', label: 'Crescent Blade', kind: 'melee', reflect: true, color: 0x2fc6b8, tags: ['sword', 'blade', 'khopesh', 'reflect'],
  description: 'Hooked bronze blade: a quick 3-hit combo whose swing knocks shots (and solar orbs!) back',
  combo: [{ time: 0.32, active: [0.05, 0.16], range: 1.9, arcDeg: 120, damage: 1, hit: 'slash', anim: 'slashR' }, { time: 0.32, active: [0.05, 0.16], range: 1.9, arcDeg: 120, damage: 1, hit: 'slash', anim: 'slashL' }, { time: 0.5, active: [0.08, 0.22], range: 2.2, arcDeg: 160, damage: 2, hit: 'slash', lunge: 4, knock: 7, anim: 'spin' }],
  buildMesh: mk((kit, F) => { const g = kit.group(); const h = cylC(kit, 0.04, 0.045, 0.3, F.m('lapis'), 8); h.position.y = 0.0; g.add(h); const gd = kit.box(0.2, 0.05, 0.08, F.m('gold')); gd.position.y = 0.15; g.add(gd);
    const shaft = kit.box(0.06, 0.45, 0.03, F.m('gold')); shaft.position.y = 0.17; g.add(shaft); const hook = torusC(kit, 0.2, 0.05, F.m('gold'), undefined, 12, Math.PI * 1.1); hook.position.set(0.12, 0.72, 0); hook.rotation.z = .524; hook.scale.z = 0.4; g.add(hook); return g; }) });
export const sandGlass = W({ id: 'dune_sand_glass', label: 'Sand Glass', kind: 'tool', color: 0xedcf8e, tags: ['time', 'slow', 'hourglass', 'tool'],
  description: 'Flip it: a bubble of slow sand (8 m) makes foes and their shots crawl for 5 s. 8 s recharge',
  onUse: (player, ctx) => { const now = ctx.time || 0; if ((player._duneGlassT ?? -99) > now) { sfx(ctx, 'empty'); return; } player._duneGlassT = now + 8; spawnFx(ctx, player.pos, { kind: 'slow', dur: 5, r: 8 }); sfx(ctx, 'cast', { pitch: 0.6 }); try { ctx.game?.toast?.('Time pours like sand...'); } catch (e) {} },
  buildMesh: mk((kit, F) => { const g = kit.group(); for (const y of [0, 0.5]) { const p = cylC(kit, 0.16, 0.16, 0.04, F.m('gold'), 10); p.position.y = y; g.add(p); } const gm = kit.mat(0xdff8ff, { transparent: true, opacity: 0.4 }); const a = coneC(kit, 0.13, 0.22, gm, 10); a.rotation.x = Math.PI; a.position.y = 0.37; g.add(a); const b = coneC(kit, 0.13, 0.22, gm, 10); b.position.y = 0.13; g.add(b); const s = coneC(kit, 0.1, 0.14, F.m('sand'), 10); s.position.y = 0.09; g.add(s);
    const throat=cylC(kit,.022,.022,.075,F.m('gold'),8);throat.position.y=.25;g.add(throat);
    for(const sign of [-1,1]){
      const pillar=cylC(kit,.012,.012,.49,F.m('lapis'),6);
      pillar.position.set(sign*.138,.25,0);g.add(pillar);
    }
    return g; }) });
export const scarabSling = W({ id: 'dune_scarab_sling', label: 'Scarab Sling', kind: 'ranged', projectile: 'dune_scarab_shot', fireRate: 2.6, color: 0x2fc6b8, tags: ['sling', 'slingshot', 'ranged', 'bounce'],
  description: 'Flings little turquoise scarab stones that bounce twice', muzzle: [0, 0.1, 0.35],
  buildMesh: mk((kit, F) => { const g = kit.group(); const h = cylC(kit, 0.035, 0.035, 0.3, F.m('clay'), 6); h.position.y = -0.05; g.add(h); const pouch = kit.blob(0.09, F.m('linen'), undefined, 1, 0.6, 1); pouch.position.set(0, 0.05, 0.2); g.add(pouch); for (const sx of [-1, 1]) { const c = kit.box(0.015, 0.015, 0.25, F.m('clay')); c.position.set(sx * 0.05, 0.1, 0.1); c.rotation.y = sx * 0.2; g.add(c); } return g; }) });
export const sunStaff = W({ id: 'dune_sun_staff', label: 'Sun Staff', kind: 'ranged', projectile: 'dune_sun_bolt', fireRate: 1.6, color: 0xffd65a, tags: ['staff', 'magic', 'light', 'ranged', 'beam'],
  description: 'Gold staff crowned with a sun disc: fires piercing light bolts that burn foes and briefly wake Glyph Receivers they hit', muzzle: [0, 0.4, 0.5],
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.035, 0.035, 1.2, F.m('gold'), 8); s.rotation.x = Math.PI / 2; s.position.z = 0.1; g.add(s); const d = sunDisc(kit, 0.16, 1); d.position.set(0, 0.0, 0.72); d.rotation.y = Math.PI / 2; g.add(d); const b = cylC(kit, 0.045, 0.045, 0.1, F.m('lapis'), 8); b.rotation.x = Math.PI / 2; b.position.z = 0.55; g.add(b); return g; }) });
export const lapisSpear = W({ id: 'dune_lapis_spear', label: 'Lapis Spear', kind: 'melee', color: 0x2a4fa8, tags: ['spear', 'polearm', 'reach', 'throw'],
  description: 'Long reach thrusts; hold attack and release to hurl a lapis javelin',
  combo: [{ time: 0.38, active: [0.08, 0.2], range: 2.7, arcDeg: 45, damage: 1, hit: 'pierce', lunge: 3, anim: 'thrust' }, { time: 0.45, active: [0.08, 0.22], range: 2.9, arcDeg: 45, damage: 2, hit: 'pierce', lunge: 4, anim: 'thrust' }],
  onHold: (player, ctx, dt) => { player._duneSpearHold = (player._duneSpearHold || 0) + dt; },
  passive: (player, ctx) => { const inp = ctx.input; if (player._duneSpearHold > 0.55 && inp?.attack?.released && ctx.equipment?.active === 'dune_lapis_spear') { ctx.combat?.fire?.('dune_lapis_javelin', { dir: new THREE.Vector3(Math.sin(player.yaw), 0.08, Math.cos(player.yaw)), owner: player }); sfx(ctx, 'bow', { pitch: 0.8 }); } if (!inp?.attack?.held) player._duneSpearHold = 0; },
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.03, 0.03, 1.8, F.m('lapis'), 6); s.position.y = 0.5; g.add(s); const h = coneC(kit, 0.07, 0.3, F.m('gold'), 4); h.position.y = 1.55; g.add(h); const t = kit.box(0.14, 0.04, 0.04, F.m('gold')); t.position.y = 1.38; g.add(t); return g; }) });
export const obsidianMaul = W({ id: 'dune_obsidian_maul', label: 'Obsidian Maul', kind: 'melee', color: 0x23202a, tags: ['hammer', 'mace', 'blunt', 'heavy'],
  description: 'Volcanic-glass maul: slow, crushing blunt blows that crack statues and golems',
  combo: [{ time: 0.55, active: [0.15, 0.3], range: 2.0, arcDeg: 120, damage: 2, hit: 'blunt', knock: 9, anim: 'chop' }, { time: 0.65, active: [0.18, 0.34], range: 2.2, arcDeg: 200, damage: 3, hit: 'blunt', knock: 11, lunge: 3, anim: 'spin' }],
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.04, 0.045, 0.9, F.m('clay'), 6); s.position.y = 0.3; g.add(s); const hd = kit.roundedBox(0.36, 0.26, 0.26, 0.06, F.m('obsidian')); hd.position.y = 0.72; g.add(hd); const b = kit.box(0.38, 0.05, 0.28, F.m('gold')); b.position.y = 0.82; g.add(b); const c = ball(kit, 0.05, F.g('turq', 1)); c.position.set(0, 0.85, 0.13); g.add(c); return g; }) });
export const duneBow = W({ id: 'dune_dune_bow', label: 'Dune Bow', kind: 'ranged', projectile: 'dune_sand_arrow', fireRate: 1.4, charge: 0.8, color: 0xf2b632, tags: ['bow', 'arrow', 'ranged', 'charge'],
  description: 'Recurve bow of horn and gold: hold to draw for a stronger arrow', muzzle: [0, 0, 0.3],
  buildMesh: mk((kit, F) => { const g = kit.group(); const arc = torusC(kit, 0.45, 0.03, F.m('clay'), undefined, 16, Math.PI); arc.rotation.y = Math.PI / 2; arc.rotation.z = Math.PI / 2; g.add(arc); const str = cylC(kit, 0.006, 0.006, 0.9, F.m('linen'), 4); str.position.z = -0.02; g.add(str); for (const y of [-0.45, 0.45]) { const t = ball(kit, 0.04, F.m('gold')); t.position.y = y; g.add(t); } return g; }) });
export const glyphChakram = W({ id: 'dune_glyph_chakram', label: 'Glyph Chakram', kind: 'ranged', projectile: 'dune_chakram', fireRate: 1.5, color: 0x2fc6b8, tags: ['chakram', 'ring', 'throw', 'bounce'],
  description: 'Spinning gold ring that ricochets off walls and slices through two foes', muzzle: [0, 0, 0.3],
  buildMesh: mk((kit, F) => { const g = kit.group(); const t = torusC(kit, 0.24, 0.045, F.m('gold'), undefined, 16); g.add(t); const i = torusC(kit, 0.15, 0.025, F.m('turq'), undefined, 12); g.add(i);
    for(let n=0;n<4;n++){
      const spoke=kit.box(.038,.09,.045,F.m('gold'));
      spoke.rotation.z=n*Math.PI/2;
      spoke.position.set(-.15*Math.sin(spoke.rotation.z),.15*Math.cos(spoke.rotation.z),0);g.add(spoke);
    } return g; }) });
export const featherFan = W({ id: 'dune_feather_fan', label: 'Feather Fan', slot: 'back', kind: 'tool', tool: 'glider', glideFall: 2.2, color: 0xf4e7c8, tags: ['glider', 'wing', 'back', 'feather'],
  description: 'Great fan of desert feathers worn on the back: hold jump in the air to glide down the dunes',
  buildMesh: mk((kit, F) => { const g = kit.group(); for (let i = 0; i < 7; i++) { const f = kit.blob(0.1, F.m(i % 2 ? 'linen' : 'turq'), undefined, 1, 4, 0.2); f.rotation.z = (i - 3) * 0.28; f.position.y = 0.1; g.add(f); } const hub = ball(kit, 0.08, F.m('gold')); g.add(hub); return g; }) });
export const gustCenser = W({ id: 'dune_gust_censer', label: 'Gust Censer', kind: 'ranged', projectile: 'dune_gust', fireRate: 1.2, color: 0xf4e7c8, tags: ['wind', 'gust', 'push', 'knockback'],
  description: 'Swing the incense censer to blast a ring of desert wind that shoves foes (and props) away', muzzle: [0, 0, 0.3],
  buildMesh: mk((kit, F) => { const g = kit.group(); const ch = cylC(kit, 0.01, 0.01, 0.4, F.m('gold'), 4); ch.position.y = 0.0; g.add(ch); const pot = kit.blob(0.12, F.m('gold'), undefined, 1, 1.1, 1); pot.position.y = -0.35; g.add(pot); const lid = coneC(kit, 0.1, 0.12, F.m('lapis'), 8); lid.position.y = -0.05; g.add(lid); return g; }) });
export const WEAPONS = [mirrorShield, crescentBlade, sandGlass, scarabSling, sunStaff, lapisSpear, obsidianMaul, duneBow, glyphChakram, featherFan, gustCenser];
