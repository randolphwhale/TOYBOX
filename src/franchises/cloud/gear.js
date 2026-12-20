import {weaponShot} from '../../systems/rangedTuning.js';
// cloud gear: projectiles (enemy + player) and weapons/tools. Cadet Sabre, Flare Pistol (ignites sails, signals a channel),
// Grapnel Bow (grapple), Wing Pack (back glider with three flaps), Storm Bottle (throwable lightning), Signal Flags (call a cadet
// wingmate), Anchor Flail, Gust Bellows Gun, Boarding Pike, Rivet Carbine, Sky Shield.
import * as THREE from 'three';
import {rodBetween} from '../../gfx/gearMesh.js';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { CK, C, boltMesh, propeller, ball, cylC, coneC, torusC } from './models.js';

const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };
const mk = (fn) => (kit) => fn(kit, CK(kit));
const lift = (o, y) => { o.position.y = y; return o; };
const _v = new THREE.Vector3();

// ============================================================ projectiles
const PJ = (spec) => defineProjectile({ franchise: 'cloud', ...spec });
export const harpoonDart = PJ({ id: 'cloud_harpoon_dart', speed: 24, gravity: 2, radius: 0.12, life: 2, hit: { kind: 'pierce', damage: 1, knock: 3 }, trail: 'trail', color: 0xc87a3a,
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.025, 0.025, 0.8, F.m('woodDark'), 5); s.rotation.x = Math.PI / 2; s.position.y = 0.12; g.add(s); const h = coneC(kit, 0.06, 0.2, F.m('copper'), 4); h.rotation.x = Math.PI / 2; h.position.set(0, 0.12, 0.48); g.add(h); return g; }) });
export const bomb = PJ({ id: 'cloud_bomb', speed: 6, gravity: 20, radius: 0.25, life: 4, splash: 2, hit: { kind: 'explosion', damage: 1, knock: 5 }, trail: 'smoke', color: 0x4a5060,
  buildMesh: mk((kit, F) => { const g = kit.group(lift(ball(kit, 0.25, F.m('iron')), 0.25)); const fuse = kit.cyl(0.02, 0.02, 0.15, F.m('rope'), 4); fuse.position.y = 0.48; g.add(fuse); const sp = ball(kit, 0.05, F.g('gold', 1)); sp.position.y = 0.65; g.add(sp); return g; }) });
export const cannonball = PJ({ id: 'cloud_cannonball', speed: 16, gravity: 20, radius: 0.28, life: 4, splash: 1.6, hit: { kind: 'blunt', damage: 1, knock: 6 }, trail: 'smoke', color: 0x3a4658,
  buildMesh: mk((kit, F) => kit.group(lift(ball(kit, 0.28, F.m('iron')), 0.28))) });
export const hailShard = PJ({ id: 'cloud_hail_shard', speed: 9, gravity: 14, radius: 0.14, life: 1.6, hit: { kind: 'ice', damage: 1, knock: 2 }, trail: 'ice', color: 0xd6f3ff,
  buildMesh: mk((kit) => { const m = kit.mesh(new THREE.OctahedronGeometry(0.14, 0), kit.mat(0xe8f8ff, { emissive: 0x3a6a8a, emissiveIntensity: 0.4 })); m.position.y = 0.14; return kit.group(m); }) });
export const galeSlash = PJ({ id: 'cloud_gale_slash', speed: 15, gravity: 0, radius: 0.5, life: 1.4, pierce: 3, hit: { kind: 'slash', damage: 1, knock: 8 }, trail: 'trail', color: 0xdff6ff,
  buildMesh: mk((kit) => { const t = torusC(kit, 0.5, 0.07, kit.mat(0xeaf8ff, { transparent: true, opacity: 0.7, emissive: 0x9fe8ff, emissiveIntensity: 0.6 }), undefined, 16, Math.PI); t.rotation.set(Math.PI / 2, 0, 0); t.position.y = 0.5; t.castShadow = false; return kit.group(t); }) });
export const sparkBolt = PJ({ id: 'cloud_spark_bolt', speed: 26, gravity: 0, radius: 0.22, life: 1.5, pierce: 1, hit: { kind: 'shock', damage: 2, element: 'shock', knock: 4 }, trail: 'shock', color: 0xfff36a,
  onImpact: (proj, info, ctx) => { const e = info?.entity; try { if (e?.part?.type === 'cloud_spark_coil') e.zap?.(); } catch (er) {} fx(ctx, 'shock', proj.pos.clone(), { count: 6, color: 0xfff36a }); },
  buildMesh: mk((kit, F) => { const g = kit.group(); const b = boltMesh(kit, 0.6); b.rotation.x = Math.PI / 2; b.position.set(0, 0.22, -0.3); g.add(b); g.add(lift(ball(kit, 0.14, F.g('bolt', 1)), 0.22)); return g; }) });
// player
const SIGNAL = { type: 'flare' };
export const flare = PJ({ id: 'cloud_flare', speed: 26, gravity: 5, radius: 0.16, life: 2.2, hit: { kind: 'fire', damage: 1, element: 'fire', knock: 3 }, trail: 'ember', color: 0xff5a2a,
  onImpact: (proj, info, ctx) => {
    const e = info?.entity; try { if (e?.isSail) e.ignite?.(); } catch (er) {}
    // flares light sails near the impact too (they are big, thin targets)
    try { for (const s of ctx._cloudSky?.sails || []) if (s.pos && s.blocks?.(proj.pos, 1.2)) s.ignite?.(); } catch (er) {}
    fx(ctx, 'fire', proj.pos.clone(), { count: 8 }); fx(ctx, 'sparkle', proj.pos.clone().setY(proj.pos.y + 1), { count: 6, color: 0xff7a3a });
  },
  buildMesh: mk((kit, F) => { const g = kit.group(); g.add(lift(ball(kit, 0.14, kit.mat(0xff6a2a, { emissive: 0xff4a1a, emissiveIntensity: 1 })), 0.16)); return g; }) });
export const stormBottleProj = PJ({ id: 'cloud_storm_bottle_throw', speed: 15, gravity: 16, radius: 0.18, life: 3, splash: 3, hit: { kind: 'shock', damage: 3, element: 'shock', knock: 6 }, trail: 'shock', color: 0xfff36a,
  onImpact: (proj, info, ctx) => {
    fx(ctx, 'shock', proj.pos.clone(), { count: 20, color: 0xfff36a }); fx(ctx, 'ring', proj.pos.clone(), { size: 3, color: 0xfff36a }); sfx(ctx, 'zap', { pos: proj.pos.clone(), pitch: 0.7 });
    try { for (const e of ctx.world?.entitiesInRadius?.(proj.pos, 3.5, (x) => x.part?.type === 'cloud_spark_coil') || []) e.zap?.(); } catch (er) {}
    try { ctx.spawn?.('cloud_fx', { pos: [proj.pos.x, proj.pos.y, proj.pos.z], props: { kind: 'zapflash', dur: 0.35 } }); } catch (er) {}
  },
  buildMesh: mk((kit, F) => { const g = kit.group(); const b = kit.blob(0.13, kit.mat(0xdff4ff, { transparent: true, opacity: 0.55 }), undefined, 1, 1.3, 1); g.add(b); const c = boltMesh(kit, 0.22); c.position.y = 0.05; g.add(c); const cork = kit.cyl(0.05, 0.05, 0.08, F.m('woodLight'), 6); cork.position.y = 0.33; g.add(cork); return g; }) });
export const rivet = PJ({ id: 'cloud_rivet', speed: 34, gravity: 1, radius: 0.09, life: 1.2, hit: { kind: 'shot', damage: 1, knock: 2 }, trail: 'trail', color: 0xc87a3a,
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = cylC(kit, 0.05, 0.05, 0.22, F.m('copper'), 6); s.rotation.x = Math.PI / 2; s.position.y = 0.09; g.add(s); return g; }) });
export const gustRing = PJ({ id: 'cloud_gust_ring', speed: 19, gravity: 0, radius: 0.75, life: 0.6, pierce: 6, hit: { kind: 'blunt', damage: 1, knock: 14 }, trail: 'poof', color: 0xffffff,
  buildMesh: mk((kit) => { const s = torusC(kit, 0.55, 0.09, kit.mat(0xffffff, { transparent: true, opacity: 0.6 }), undefined, 16); s.position.y = 0.75; s.castShadow = false; return kit.group(s); }) });
export const wingBolt = PJ({ id: 'cloud_wing_bolt', speed: 28, gravity: 0, radius: 0.12, life: 1.4, homing: 3, hit: { kind: 'shot', damage: 1, knock: 2 }, trail: 'trail', color: 0xd8342c,
  buildMesh: mk((kit, F) => kit.group(lift(ball(kit, 0.11, F.g('cadet', 1)), 0.12))) });
export const PROJECTILES = [harpoonDart, bomb, cannonball, hailShard, galeSlash, sparkBolt, flare, stormBottleProj, rivet, gustRing, wingBolt];

// ============================================================ weapons
// Wave 4 re-home (W3-12): every cloud weapon declares family / archetype / traits (weapons.js weaponInfo reads them first)
const FAMILY = { cloud_anchor_flail: ['flails', 'anchor', ['wetwork']], cloud_boarding_pike: ['polearms', 'pike', ['tallorder']], cloud_cadet_sabre: ['blades', 'quickblade', ['tallorder']],
  cloud_flare_pistol: ['blasters', 'popper', ['tallorder']], cloud_grapnel_bow: ['flails', 'anchor', ['tallorder']], cloud_gust_gun: ['streams', 'hose', ['gust']],
  cloud_rivet_carbine: ['blasters', 'repeater', ['conductor']], cloud_signal_flags: ['gadget', null, []], cloud_sky_shield: ['shields', 'buckler', ['tallorder']],
  cloud_storm_bottle: ['lobbers', 'cluster', ['jolting']], cloud_wing_pack: ['rig', null, []] };
const W = (spec) => { const [family, archetype, traits] = FAMILY[spec.id] || ['gadget', null, []]; return defineWeapon({ franchise: 'cloud', family, ...(archetype ? { archetype } : {}), traits, ...spec }); };
export const cadetSabre = W({ id: 'cloud_cadet_sabre', label: 'Cadet Sabre', kind: 'melee', color: 0xd8342c, tags: ['sword', 'sabre', 'blade', 'starter'],
  description: 'The academy\'s brass-hilted training sabre: a fast three-hit flourish ending in a lunge', reflect: true,
  combo: [{ time: 0.3, active: [0.05, 0.15], range: 1.9, arcDeg: 110, damage: 1, hit: 'slash', anim: 'slashR' }, { time: 0.3, active: [0.05, 0.15], range: 1.9, arcDeg: 110, damage: 1, hit: 'slash', anim: 'slashL' }, { time: 0.45, active: [0.06, 0.2], range: 2.4, arcDeg: 40, damage: 2, hit: 'pierce', lunge: 6, knock: 7, anim: 'thrust' }],
  buildMesh: mk((kit, F) => { const g = kit.group(); const h = kit.cyl(0.035, 0.04, 0.22, F.m('navy'), 8); h.position.y = -0.1; g.add(h); const gd = torusC(kit, 0.1, 0.025, F.m('gold'), undefined, 12, Math.PI); gd.rotation.y = Math.PI / 2; gd.position.y = 0.06; g.add(gd);
    const bl = kit.box(0.05, 0.85, 0.02, F.m('light')); bl.position.y = 0.12; bl.rotation.z = 0.05; g.add(bl); const tip = coneC(kit, 0.025, 0.1, F.m('light'), 4); tip.position.y = 1.02; g.add(tip); const tassel = kit.box(0.04, 0.12, 0.04, F.m('cadet')); tassel.position.set(0.06, -0.15, 0); g.add(tassel); return g; }) });
export const flarePistol = W({ id: 'cloud_flare_pistol', label: 'Flare Pistol', kind: 'ranged', projectile: 'cloud_flare', fireRate: 1.6, color: 0xff5a2a, tags: ['pistol', 'flare', 'fire', 'ranged', 'signal'],
  description: 'Fat-barrelled signal pistol: burning flares set foes alight and BURN AWAY Storm Sails. Each shot also pulses the "flare" channel F (signal allies and doors)', muzzle: [0, 0.08, 0.4], sfx: { fire: 'fire' },
  passive: (player, ctx) => { const now = ctx.time || 0; if (player._cloudFlareT && now - player._cloudFlareT > 0.5) { player._cloudFlareT = 0; try { ctx.signals?.set('F', false); } catch (e) {} } },
  onUse: (player, ctx, aim) => { const now = ctx.time || 0; if ((player._cloudFlareCd ?? -9) > now) return; player._cloudFlareCd = now + .96/(ctx.equipment?.activeRec?.fireRate||1.6);
    const d=aim?.dir?.clone()??new THREE.Vector3(Math.sin(player.yaw),.15,Math.cos(player.yaw));
    ctx.combat?.fire?.('cloud_flare',weaponShot(ctx,player,undefined,d));
    sfx(ctx, 'fire', { pitch: 1.4 });
    try { ctx.signals?.set('F', true); player._cloudFlareT = now; } catch (e) {} },
  buildMesh: mk((kit, F) => { const g = kit.group(); const grip = kit.box(0.08, 0.2, 0.1, F.m('woodDark')); grip.position.set(0, -0.15, -0.05); grip.rotation.x = 0.3; g.add(grip); const barrel = cylC(kit, 0.07, 0.06, 0.4, F.m('cadet'), 10); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.0, 0.18); g.add(barrel); const muz = torusC(kit, 0.07, 0.02, F.m('gold'), undefined, 10); muz.position.z = 0.38; g.add(muz); return g; }) });
export const grapnelBow = W({ id: 'cloud_grapnel_bow', label: 'Grapnel Bow', kind: 'tool', tool: 'grapple', range: 24, color: 0xc87a3a, tags: ['grapple', 'hook', 'bow', 'traversal', 'boarding'],
  description: 'Crossbow that fires a hooked line: latch onto walls, masts and hulls and reel yourself across (boarding!)', muzzle: [0, 0.05, 0.4],
  buildMesh: mk((kit, F) => { const g = kit.group(); const stock = kit.box(0.08, 0.1, 0.6, F.m('wood')); stock.position.z = 0.05; g.add(stock); const arm = torusC(kit, 0.3, 0.025, F.m('copper'), undefined, 14, Math.PI * 0.8); arm.rotation.set(Math.PI/2,0,Math.PI*.1);arm.position.set(0,.082,.007);g.add(arm);
    for(const side of [-1,1])g.add(rodBetween(kit,[.285*side,.082,.10],[0,.087,-.12],.01,F.m('iron')));
    const hook = kit.group(); hook.position.z = 0.4; g.add(hook); for (let i = 0; i < 3; i++) { const h = torusC(kit, 0.05, 0.015, F.m('iron'), undefined, 8, Math.PI); h.rotation.set(0, (i / 3) * Math.PI * 2, 0); hook.add(h); } return g; }) });
export const wingPack = W({ id: 'cloud_wing_pack', label: 'Wing Pack', slot: 'back', kind: 'tool', tool: 'glider', glideFall: 1.4, color: 0xd8342c, tags: ['glider', 'wings', 'back', 'flap', 'flying'],
  description: 'Academy-issue canvas wings: hold jump in the air to glide (lanes carry gliders FAST) - and tap jump mid-air for up to THREE wing flaps per flight',
  passive: (player, ctx) => {
    const inp = ctx.input; if (!player || player.dead || player.mounted) return;
    if (player.grounded) { player._cloudFlaps = 3; return; }
    if (inp?.jump?.pressed && (player._cloudFlaps ?? 0) > 0 && (player.vel?.y ?? 0) < 6 && (player._cloudFlapT ?? 0) < (ctx.time || 0)) {
      player._cloudFlaps--; player._cloudFlapT = (ctx.time || 0) + 0.25; player.vel.y = 9; fx(ctx, 'poof', player.pos.clone(), { count: 6, color: 0xffffff }); sfx(ctx, 'whoosh', { pitch: 1.3 });
    }
  },
  buildMesh: mk((kit, F) => { const g = kit.group(); const pack = kit.roundedBox(0.32, 0.36, 0.16, 0.05, F.m('woodDark')); g.add(pack); for (const sx of [-1, 1]) { const w = kit.box(0.7, 0.03, 0.36, F.m('canvas')); w.position.set(sx * 0.48, 0.15, 0); w.rotation.z = sx * 0.25; g.add(w); const st = kit.box(0.7, 0.035, 0.08, F.m('cadet')); st.position.set(sx * 0.48, 0.16, 0.12); st.rotation.z = sx * 0.25; g.add(st); } const pr = propeller(kit, 0.2, 2); pr.position.set(0, 0.0, -0.12); g.add(pr); return g; }) });
export const stormBottle = W({ id: 'cloud_storm_bottle', label: 'Storm Bottle', kind: 'ranged', projectile: 'cloud_storm_bottle_throw', fireRate: 0.9, charge: 0.5, color: 0xfff36a, tags: ['bomb', 'throw', 'lightning', 'electric', 'splash'],
  description: 'A corked bottle of captured thunderstorm: throw it (hold to throw further) for a lightning burst that shocks a crowd and charges Spark Coils', muzzle: [0, 0.2, 0.2],
  buildMesh: mk((kit, F) => { const g = kit.group(); const b = kit.blob(0.13, kit.mat(0xdff4ff, { transparent: true, opacity: 0.55 }), undefined, 1, 1.3, 1); g.add(b); const c = boltMesh(kit, 0.22); c.position.y = 0.05; g.add(c); const neck = kit.cyl(0.05, 0.07, 0.1, kit.mat(0xdff4ff, { transparent: true, opacity: 0.55 }), 8); neck.position.y = 0.3; g.add(neck); const cork = kit.cyl(0.05, 0.05, 0.08, F.m('woodLight'), 6); cork.position.y = 0.38; g.add(cork); return g; }) });
export const signalFlags = W({ id: 'cloud_signal_flags', label: 'Signal Flags', kind: 'tool', color: 0xf2c14e, tags: ['flags', 'ally', 'summon', 'wingmate', 'support'],
  description: 'Wave the academy semaphore flags to call a Cadet Wingmate on a little glider: it flies beside you for 25 s and shoots at nearby foes (one at a time; 6 s recharge after it leaves)',
  onUse: (player, ctx) => {
    const now = ctx.time || 0; if ((player._cloudWingT ?? -99) > now) { sfx(ctx, 'empty'); return; }
    const old = player._cloudWing; if (old && old.alive !== false) { old.order?.(); return; }
    player._cloudWingT = now + 1; try { player._cloudWing = ctx.spawn?.('cloud_wingmate', { pos: [player.pos.x - Math.sin(player.yaw) * 2, player.pos.y + 3, player.pos.z - Math.cos(player.yaw) * 2], props: {} }); } catch (e) {}
    sfx(ctx, 'whistle'); fx(ctx, 'confetti', player.pos.clone().setY(player.pos.y + 2), { count: 10 }); try { ctx.game?.toast?.('Wingmate, form up!'); } catch (e) {}
  },
  buildMesh: mk((kit, F) => { const g = kit.group(); const st = kit.cyl(0.02, 0.02, 0.8, F.m('woodLight'), 6); st.position.y = -0.2; g.add(st); const f1 = kit.box(0.02, 0.28, 0.32, F.m('gold')); f1.position.set(0, 0.45, 0.17); g.add(f1); const f2 = kit.box(0.025, 0.14, 0.32, F.m('cadet')); f2.position.set(0, 0.45, 0.17); f2.scale.y = 1; f2.rotation.x = 0.78; g.add(f2); return g; }) });
export const anchorFlail = W({ id: 'cloud_anchor_flail', label: 'Sky Anchor Flail', kind: 'melee', color: 0x4a5060, tags: ['flail', 'anchor', 'heavy', 'blunt', 'chain'],
  description: 'A ship\'s anchor on a chain: slow, sweeping blunt blows with huge knockback (knock corsairs clean off the deck)',
  combo: [{ time: 0.6, active: [0.18, 0.34], range: 2.6, arcDeg: 200, damage: 2, hit: 'blunt', knock: 13, anim: 'spin' }, { time: 0.7, active: [0.2, 0.36], range: 2.2, arcDeg: 90, damage: 3, hit: 'blunt', knock: 10, lunge: 3, anim: 'chop' }],
  buildMesh: mk((kit, F) => { const g = kit.group(); const h = kit.cyl(0.04, 0.04, 0.3, F.m('woodDark'), 6); h.position.y = -0.15; g.add(h); // Alternate interlocking links right through the anchor eye.
    for(let i=0;i<6;i++){
      const link=torusC(kit,.05,.013,F.m('iron'),undefined,8);
      link.position.y=.194+i*.067;link.rotation.y=(i%2)*Math.PI/2;g.add(link);
    }
    const a=kit.group();a.position.y=1.101;a.rotation.z=Math.PI;g.add(a);
    const shank=kit.box(.06,.621,.06,F.m('iron'));shank.position.y=-.165;a.add(shank); const arm = torusC(kit, 0.2, 0.04, F.m('iron'), undefined, 12, Math.PI); arm.rotation.z = Math.PI; arm.position.y = 0.05; a.add(arm); for (const sx of [-1, 1]) { const fl = coneC(kit, 0.07, 0.15, F.m('iron'), 4); fl.position.set(sx * 0.2, 0.08, 0); fl.rotation.z = -sx * 0.6; a.add(fl); } const ring = torusC(kit, .055, .012, F.m('copper'), undefined, 8); ring.position.y = 0.5; a.add(ring); return g; }) });
export const gustGun = W({ id: 'cloud_gust_gun', label: 'Gust Gun', kind: 'ranged', projectile: 'cloud_gust_ring', fireRate: 1.4, color: 0xffffff, tags: ['wind', 'gust', 'push', 'knockback', 'bellows'],
  description: 'A hand-pumped bellows blunderbuss: blasts rings of wind that shove foes (and light props) a long way. Blow corsairs overboard!', muzzle: [0, 0.05, 0.5], recoil: 3,
  buildMesh: mk((kit, F) => { const g = kit.group(); const bel = kit.box(0.24, 0.2, 0.26, F.m('woodDark')); bel.position.z = -0.1; g.add(bel); const pl = kit.box(0.26, 0.04, 0.28, F.m('copper')); pl.position.set(0, 0.1, -0.1); g.add(pl); const horn = coneC(kit, 0.16, 0.5, F.m('copper'), 10); horn.rotation.x = -Math.PI / 2; horn.position.set(0,.103,.255);g.add(horn); return g; }) });
export const boardingPike = W({ id: 'cloud_boarding_pike', label: 'Boarding Pike', kind: 'melee', color: 0xc87a3a, tags: ['spear', 'pike', 'reach', 'polearm'],
  description: 'Long copper-tipped pike for repelling boarders: long-reach thrusts, then a sweeping spin', combo: [{ time: 0.38, active: [0.08, 0.2], range: 2.9, arcDeg: 40, damage: 1, hit: 'pierce', lunge: 3, anim: 'thrust' }, { time: 0.38, active: [0.08, 0.2], range: 2.9, arcDeg: 40, damage: 1, hit: 'pierce', lunge: 3, anim: 'thrust' }, { time: 0.55, active: [0.1, 0.28], range: 2.6, arcDeg: 300, damage: 2, hit: 'slash', knock: 9, anim: 'spin' }],
  buildMesh: mk((kit, F) => { const g = kit.group(); const s = kit.cyl(0.03, 0.03, 1.9, F.m('woodLight'), 6); s.position.y = -0.4; g.add(s); const h = coneC(kit, 0.07, 0.35, F.m('copper'), 4); h.position.y = 1.67; g.add(h); const hook = torusC(kit, 0.08, 0.02, F.m('copper'), undefined, 8, Math.PI); hook.position.set(0.07, 1.45, 0); g.add(hook); const rib = kit.box(0.04, 0.2, 0.02, F.m('cadet')); rib.position.set(0.04, 1.35, 0); g.add(rib); return g; }) });
export const rivetCarbine = W({ id: 'cloud_rivet_carbine', label: 'Rivet Carbine', kind: 'ranged', projectile: 'cloud_rivet', fireRate: 7, auto: true, clip: 18, reload: 1.3, spread: 3, color: 0xc87a3a, tags: ['gun', 'rapid', 'auto', 'ranged'],
  description: 'Engineers\' rivet gun turned carbine: rapid hot rivets (18 per clip)', muzzle: [0, 0.05, 0.55],
  buildMesh: mk((kit, F) => { const g = kit.group(); const body = kit.box(0.12, 0.16, 0.5, F.m('copperDark')); body.position.z = 0.05; g.add(body); const bar = cylC(kit, 0.035, 0.035, 0.35, F.m('iron'), 8); bar.rotation.x = Math.PI / 2; bar.position.set(0, 0.06, 0.42); g.add(bar); const tank = cylC(kit, 0.06, 0.06, 0.3, F.m('copper'), 10); tank.rotation.x = Math.PI / 2; tank.position.set(0, -0.08, 0.05); g.add(tank); const grip = kit.box(0.06, 0.18, 0.08, F.m('woodDark')); grip.position.set(0, -0.15, -0.12); g.add(grip); return g; }) });
export const skyShield = W({ id: 'cloud_sky_shield', label: 'Cadet Buckler', kind: 'tool', tool: 'shield', block: { arcDeg: 130, parry: 0.3 }, color: 0x2a3a6a, tags: ['shield', 'block', 'parry', 'defence'],
  description: 'Round navy buckler with the academy crest: hold to block, time it to parry harpoons back', combo: [{ time: 0.4, active: [0.08, 0.2], range: 1.5, arcDeg: 100, damage: 1, hit: 'blunt', knock: 8, anim: 'bash' }],
  buildMesh: mk((kit, F) => { const g = kit.group(); const d = cylC(kit, 0.38, 0.38, 0.07, F.m('navy'), 18); d.rotation.x = Math.PI / 2; g.add(d); const rim = torusC(kit, 0.38, 0.035, F.m('copper'), undefined, 18); g.add(rim); const boss = ball(kit, 0.09, F.m('gold')); boss.position.z = 0.05; g.add(boss); const wing = kit.box(0.4, 0.06, 0.02, F.m('canvas')); wing.position.set(0, 0.14, 0.04); g.add(wing); const wing2 = kit.box(0.3, 0.05, 0.02, F.m('cadet')); wing2.position.set(0, 0.06, 0.045); g.add(wing2); return g; }) });
export const WEAPONS = [cadetSabre, flarePistol, grapnelBow, wingPack, stormBottle, signalFlags, anchorFlail, gustGun, boardingPike, rivetCarbine, skyShield];
