// Starhopper gear (defineWeapon), spells (defineSpell) and costumes (defineCostume).
import * as THREE from 'three';
import { defineWeapon, defineSpell, defineCostume } from '../../systems/api.js';
import { MASK } from '../../core/constants.js';
import { SF, blasterModel, glowMat, glassMat, at, thruster, ringFlat, antenna, CYAN, ORANGE, NAVY, RED, LIME, VIOLET } from './models.js';
import { o2State } from './mechs.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, p, o) => { try { ctx.audio?.play(n, { pos: p, ...(o || {}) }); } catch (e) {} };
const chest = (p, out = new THREE.Vector3()) => out.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
const fwdOf = (p, aim) => (aim?.dir ? _a.copy(aim.dir).setY(0).normalize() : _a.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)));
const enemiesNear = (ctx, pos, r) => { try { return ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying) || []; } catch (e) { return []; } };
const S = 'star';

// ------------------------------------------------------------------ hand gear
export const WEAPONS = [
  defineWeapon({ id: 'star_pip_blaster', family: 'blasters', archetype: 'popper', traits: ['jolting'], franchise: S, label: 'Pip Blaster', description: 'Trusty cadet sidearm: quick cyan bolts', kind: 'ranged', projectile: 'star_pip_bolt', fireRate: 5, sfx: 'laser', tags: ['gun', 'blaster', 'pistol'], buildMesh: (kit) => blasterModel(kit) }),
  defineWeapon({ id: 'star_pulse_rifle', family: 'blasters', archetype: 'repeater', traits: ['key'], franchise: S, label: 'Pulse Rifle', description: 'Hold attack for full-auto pulses (120 charge)', kind: 'ranged', projectile: 'star_pulse_bolt', fireRate: 10, auto: true, spread: 4, ammo: 120, sfx: 'laser', tier: 1, tags: ['gun', 'rifle', 'auto'],
    buildMesh: (kit) => { const g = blasterModel(kit, { len: 0.95, body: 'navy', barrel: 'hull' }); const F = SF(kit); g.add(at(F.panel(0.12, 0.18, 0.3, 'accent', 0.04), 0, -0.12, -0.45)); g.add(at(kit.cyl(0.05, 0.05, 0.3, F.m('metal'), 8), 0, 0.28, 0.1, Math.PI / 2)); return g; } }),
  defineWeapon({ id: 'star_scatter_beam', family: 'blasters', archetype: 'scatter', traits: ['crowdpleaser'], franchise: S, label: 'Scatter Beam', description: 'Wide spray of six orange pellets, short range', kind: 'ranged', projectile: 'star_scatter_pellet', fireRate: 1.6, pellets: 6, spread: 34, ammo: 40, recoil: 2, sfx: 'blast', tier: 1, tags: ['shotgun', 'spread'],
    buildMesh: (kit) => { const g = blasterModel(kit, { len: 0.7, body: 'accent', barrel: 'navy', fat: 1.3 }); const F = SF(kit); for (const s of [-1, 1]) g.add(at(kit.cyl(0.05, 0.07, 0.3, F.m('navy'), 8), s * 0.09, 0.08, 0.45, Math.PI / 2)); return g; } }),
  defineWeapon({ id: 'star_rocket_pod', family: 'lobbers', archetype: 'keg', traits: ['chain'], franchise: S, label: 'Rocket Pod Launcher', description: 'Homing mini-rockets with a big blast', kind: 'ranged', projectile: 'star_rocket', fireRate: 1.1, ammo: 12, recoil: 3, sfx: 'cannon', tier: 2, tags: ['rocket', 'launcher', 'explosive'],
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(F.panel(0.42, 0.42, 0.7, 'navy', 0.1)); for (const [x, y] of [[-0.1, 0.1], [0.1, 0.1], [-0.1, 0.3], [0.1, 0.3]]) { const t = kit.cyl(0.07, 0.07, 0.06, F.m('accent'), 10); t.geometry.rotateX(Math.PI / 2); at(t, x, y - 0.07, 0.35); g.add(t); } g.add(at(F.glowStrip(0.5, 'glow', 0.04), 0.22, 0.2, 0, 0, Math.PI / 2)); g.add(at(F.panel(0.12, 0.2, 0.12, 'hull', 0.03), 0, -0.2, -0.1)); return g; } }),
  defineWeapon({ id: 'star_arc_baton', family: 'bats', archetype: 'stick', traits: ['jolting'], franchise: S, label: 'Arc Baton', description: 'Crackling shock baton: 3-hit combo', kind: 'melee', sfx: 'zap', tags: ['melee', 'baton', 'shock', 'stick'],
    combo: [{ time: 0.3, active: [0.06, 0.18], range: 1.8, arcDeg: 110, damage: 1, hit: 'shock' }, { time: 0.3, active: [0.06, 0.18], range: 1.8, arcDeg: 110, damage: 1, hit: 'shock' }, { time: 0.5, active: [0.1, 0.26], range: 2.2, arcDeg: 160, damage: 2, hit: 'shock', lunge: 4, knock: 4 }],
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(at(kit.cyl(0.05, 0.05, 0.35, F.m('navy'), 8), 0, -0.35, 0)); g.add(at(kit.cyl(0.07, 0.07, 0.06, F.m('accent'), 10), 0, 0, 0)); const rod = kit.cyl(0.06, 0.05, 0.6, glowMat(kit, CYAN, 1), 10); at(rod, 0, 0.06, 0); g.add(rod); g.add(at(kit.sphere(0.08, glowMat(kit, 0xffffff)), 0, 0.62, 0)); return g; } }),
  defineWeapon({ id: 'star_thud_maul', family: 'greats', archetype: 'maul', traits: ['giantkiller'], franchise: S, label: 'Thud Maul', description: 'Heavy hammer: every swing sends out a shock ring', kind: 'melee', fireRate: 1.2, sfx: 'pound', tier: 2, tags: ['hammer', 'melee', 'heavy', 'shockwave'],
    combo: [{ time: 0.8, active: [0.2, 0.35], range: 2.2, arcDeg: 140, damage: 2, hit: 'blunt', knock: 6 }],
    onUse: (p, ctx) => {
      const c = _b.set(p.pos.x + Math.sin(p.yaw) * 1.2, p.pos.y + 0.3, p.pos.z + Math.cos(p.yaw) * 1.2).clone();
      ctx.combat?.meleeArc?.(p.pos, p.yaw, { range: 2.2, arcDeg: 140, hit: { kind: 'blunt', damage: 2, knock: 6 }, owner: p });
      for (const e of enemiesNear(ctx, c, 3.2)) { try { e.onHit?.({ kind: 'shock', damage: 1, from: p, dir: _a.set(e.pos.x - c.x, 0, e.pos.z - c.z).normalize().clone() }, ctx); } catch (er) {} }
      fx(ctx, 'ring', c, { size: 3.2, color: CYAN }); fx(ctx, 'shock', c, { count: 12, color: CYAN }); fx(ctx, 'dust', c, { count: 10 }); sfx(ctx, 'pound', c); try { ctx.camera?.shake?.(0.25, 200); } catch (e) {}
      p.model?.throwAnim?.();
    },
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(at(kit.cyl(0.05, 0.05, 0.9, F.m('metal'), 8), 0, -0.5, 0)); g.add(at(F.panel(0.55, 0.32, 0.32, 'navy', 0.08), 0, 0.35, 0)); for (const s of [-1, 1]) g.add(at(F.panel(0.08, 0.36, 0.36, 'accent', 0.04), s * 0.3, 0.33, 0)); g.add(at(F.glowStrip(0.5, 'glow', 0.06), 0, 0.651, 0)); return g; } }),
  defineWeapon({ id: 'star_plasma_wrench', family: 'greats', archetype: 'maul', traits: ['conductor'], franchise: S, label: 'Plasma Wrench', description: 'Mechanic\'s wrench: fast bonks that also fix crafts', kind: 'melee', sfx: 'clang', tags: ['wrench', 'tool', 'melee'],
    combo: [{ time: 0.28, active: [0.05, 0.16], range: 1.6, arcDeg: 100, damage: 1, hit: 'blunt' }, { time: 0.32, active: [0.06, 0.18], range: 1.7, arcDeg: 120, damage: 1, hit: 'blunt', knock: 3 }],
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(at(F.panel(0.1, 0.7, 0.06, 'metal', 0.03), 0, -0.3, 0)); const h = kit.torus(0.13, 0.05, F.m('accent')); at(h, 0, 0.36, 0); g.add(h); g.add(at(F.glowStrip(0.3, 'glow', 0.04), 0, 0.1, 0.04, 0, 0, Math.PI / 2)); return g; } }),
  defineWeapon({ id: 'star_tether_gun', family: 'flails', archetype: 'anchor', traits: ['glass'], franchise: S, label: 'Tether Gun', description: 'Shoot a tether: yanks props and foes to you, or reels you to walls', kind: 'ranged', projectile: 'star_tether_bolt', fireRate: 1.8, sfx: 'whoosh', tier: 1, tags: ['grapple', 'hook', 'rope', 'tool'],
    buildMesh: (kit) => { const g = blasterModel(kit, { len: 0.6, body: 'hull', barrel: 'navy', glow: LIME }); const F = SF(kit); const c = kit.torus(0.1, 0.04, glowMat(kit, LIME)); at(c, 0, 0.05, 0.42); g.add(c); g.add(at(kit.cyl(0.1, 0.1, 0.12, F.m('accent'), 12), 0.16, 0.05, -0.05, 0, 0, Math.PI / 2)); return g; } }),
  defineWeapon({ id: 'star_mining_laser', family: 'streams', archetype: 'torch', traits: ['miner'], franchise: S, label: 'Mining Laser', description: 'Hold attack for a short cutting beam that melts through foes', kind: 'tool', fireRate: 6, auto: true, sfx: 'zap', tier: 1, tags: ['laser', 'beam', 'tool', 'mining'],
    onUse: (p, ctx, aim) => {
      const o = chest(p, new THREE.Vector3()); const d = fwdOf(p, aim).clone(); let len = 7;
      try { const h = ctx.world?.raycast?.(o, d, 7, MASK.SOLID); if (h) len = h.dist; } catch (e) {}
      ctx.combat?.meleeArc?.(p.pos, Math.atan2(d.x, d.z), { range: len, arcDeg: 14, hit: { kind: 'fire', damage: 1, element: 'fire' }, owner: p });
      for (let i = 1; i <= 4; i++) fx(ctx, 'ember', _b.copy(o).addScaledVector(d, (len * i) / 4).clone(), { count: 1, color: ORANGE, size: 0.5 });
      fx(ctx, 'sparkle', _b.copy(o).addScaledVector(d, len).clone(), { count: 3, color: 0xfff1a0 });
      if (Math.random() < 0.3) sfx(ctx, 'zap', o, { volume: 0.4, pitch: 1.6 });
    },
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(F.panel(0.24, 0.26, 0.6, 'accent', 0.06)); const l = kit.cone(0.1, 0.25, F.m('navy'), 10); at(l, 0, 0.13, 0.42, Math.PI / 2); g.add(l);
      const barrel=kit.cyl(.084,.095,.192,F.m('metal'),10);
      at(barrel,0,.13,.244,Math.PI/2);g.add(barrel); g.add(at(kit.sphere(0.05, glowMat(kit, RED)), 0, 0.08, 0.55)); g.add(at(F.panel(0.12, 0.22, 0.12, 'navy', 0.03), 0, -0.2, -0.1)); return g; } }),
  defineWeapon({ id: 'star_freeze_foam', family: 'streams', archetype: 'froster', traits: ['chilling','featherstep'], franchise: S, label: 'Freeze Foam Sprayer', description: 'Lob foam globs that harden into temporary platforms', kind: 'ranged', projectile: 'star_foam_glob', fireRate: 2, ammo: 24, sfx: 'freeze', tier: 2, tags: ['foam', 'ice', 'builder', 'platform'],
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(kit.capsule(0.14, 0.3, F.m('light'))); g.add(at(F.panel(0.18, 0.18, 0.5, 'navy', 0.05), 0, 0.1, 0.15)); const n = kit.cone(0.1, 0.2, glowMat(kit, 0xbff6ff), 10); n.rotation.x = Math.PI / 2; at(n, 0, 0.2, 0.368, Math.PI / 2); g.add(n); return g; } }),
  // ---------------------------------------------------------------- back slot
  defineWeapon({ id: 'star_jetpack', family: 'rig', franchise: S, label: 'Squadron Jetpack', description: 'Back slot: hold jump in the air to thrust upward (fuel refills on the ground)', slot: 'back', kind: 'tool', tier: 1, tags: ['jetpack', 'fly', 'back'], tool: 'jetpack', fuel: 1.6,
    passive: (p, ctx, dt) => {
      if (!p || !Number.isFinite(dt)) return; const st = (p._starJet ||= { fuel: 1.6 });
      if (p.grounded) { st.fuel = Math.min(1.6, st.fuel + dt * 1.2); return; }
      if (p._lastInput?.jump?.held && st.fuel > 0 && (p.vel?.y ?? 0) < 6) { st.fuel -= dt; p.addExternalVelocity?.({ x: 0, y: 9, z: 0 }); if (Math.random() < dt * 20) fx(ctx, 'fire', _a.set(p.pos.x - Math.sin(p.yaw) * 0.35, p.pos.y + 0.6, p.pos.z - Math.cos(p.yaw) * 0.35).clone(), { count: 1, size: 0.4 }); }
    },
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); for (const s of [-1, 1]) { g.add(at(kit.capsule(0.13, 0.3, F.m('hull')), s * 0.15, 0, 0)); g.add(at(thruster(kit, 0.1, 0.15), s * 0.15, -0.12, 0)); } g.add(at(F.panel(0.26, 0.3, 0.12, 'navy', 0.04), 0, 0.1, 0.08)); g.add(at(F.glowStrip(0.2, 'glow', 0.04), 0, 0.42, 0.14)); return g; } }),
  defineWeapon({ id: 'star_grav_boots', family: 'rig', franchise: S, label: 'Grav Boots', description: 'Back slot (worn): moon-hop double jump', slot: 'back', kind: 'tool', tags: ['boots', 'jump', 'double jump'],
    tuning: (t) => { t.airJumps = Math.max(t.airJumps ?? 0, 1); },
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); for (const s of [-1, 1]) { g.add(at(F.panel(0.22, 0.3, 0.34, 'hull', 0.06), s * 0.16, 0, 0)); g.add(at(F.panel(0.24, 0.1, 0.38, 'accent', 0.04), s * 0.16, -0.02, 0.02)); g.add(at(kit.cyl(0.07, 0.07, 0.04, glowMat(kit, CYAN), 10), s * 0.16, -0.06, 0)); } return g; } }),
  defineWeapon({ id: 'star_bubble_helmet', family: 'rig', franchise: S, label: 'Bubble Helmet', description: 'Back slot (worn): oxygen lasts twice as long', slot: 'back', kind: 'tool', tags: ['helmet', 'oxygen', 'o2'],
    passive: (p, ctx, dt) => { const s = o2State(ctx); if (s.on && Number.isFinite(dt)) s.o2 = Math.min(1, s.o2 + dt / s.max / 2); },
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(at(kit.sphere(0.3, glassMat(kit, 0xbff6ff, 0.4)), 0, 0, 0)); g.add(at(ringFlat(kit, 0.28, 0.05, F.m('accent')), 0, 0.05, 0)); g.add(at(antenna(kit, 0.2), 0.15, 0.5, 0)); return g; } }),
  defineWeapon({ id: 'star_drone_buddy', family: 'rig', franchise: S, label: 'Drone Buddy', description: 'Back slot: a little drone that auto-zaps nearby foes', slot: 'back', kind: 'tool', tier: 2, tags: ['drone', 'turret', 'helper', 'pet'],
    passive: (p, ctx, dt) => {
      if (!p || !Number.isFinite(dt)) return; const st = (p._starDrone ||= { cd: 0 }); if ((st.cd -= dt) > 0) return; st.cd = 0.8;
      const from = _b.set(p.pos.x - Math.cos(p.yaw) * 0.6, p.pos.y + 2.0, p.pos.z + Math.sin(p.yaw) * 0.6).clone();
      let best = null, bd = 14 * 14; for (const e of enemiesNear(ctx, from, 14)) { const d = e.pos.distanceToSquared(from); if (d < bd) { bd = d; best = e; } }
      if (!best) return; const dir = new THREE.Vector3(best.pos.x - from.x, best.pos.y + (best.body?.height ?? 1) * 0.5 - from.y, best.pos.z - from.z).normalize();
      ctx.combat?.fire?.('star_drone_bolt', { from, dir, owner: p }); sfx(ctx, 'laser', from, { pitch: 1.8, volume: 0.4 });
    },
    buildMesh: (kit) => { const F = SF(kit); const g = kit.group(); g.add(kit.sphere(0.18, F.m('hull'))); g.add(at(kit.box(0.5, 0.03, 0.08, F.m('navy')), 0, 0.3, 0)); g.add(at(kit.sphere(0.07, glowMat(kit, LIME)), 0, 0.15, 0.15)); return g; } }),
].filter(Boolean);

// ------------------------------------------------------------------ spells
let wormSeq = 0;
function groundBelow(ctx, x, z, y) { try { const g = ctx.world?.groundAt?.(x, z, y + 2, 12); return g ? g.y : y; } catch (e) { return y; } }
export const SPELLS = [
  defineSpell({ id: 'star_gravity_flip', school: 'clockwork', type: 'zone', aspects: ['gravity'], franchise: S, label: 'Gravity Flip', color: VIOLET, glyph: '⇅', mana: 30, cooldown: 5, description: 'Flip gravity around you: foes and props float up, then crash down',
    cast: (p, ctx, aim, lv) => {
      const R = 7 + lv * 2; let n = 0;
      for (const e of ctx.world?.entitiesInRadius?.(p.pos, R, (e) => (e.isEnemy || e.isProp) && !e.dead && e.body) || []) { e.body.vel.y = 13 + lv * 2; e.body.grounded = false; if (e.isEnemy) { try { e.onHit?.({ kind: 'magic', damage: lv >= 3 ? 2 : 1, from: p, dir: _a.set(0, 1, 0).clone() }, ctx); } catch (er) {} } n++; }
      fx(ctx, 'ring', p.pos.clone(), { size: R, color: VIOLET }); fx(ctx, 'magic', chest(p), { count: 20, color: VIOLET }); sfx(ctx, 'whoosh', p.pos, { pitch: 0.6 });
      return true;
    } }),
  defineSpell({ id: 'star_shield_bubble', school: 'dawn', type: 'ward', aspects: ['shield','light'], rider: 'reflect', franchise: S, label: 'Force Bubble', color: CYAN, glyph: '◯', mana: 35, cooldown: 10, description: 'A force bubble that blocks hits and pops enemy shots',
    cast: (p, ctx, aim, lv) => !!ctx.spawn?.('star_shield_fx', { pos: [p.pos.x, p.pos.y, p.pos.z], props: { life: 3 + lv * 2 } }) }),
  defineSpell({ id: 'star_tractor_pull', school: 'clockwork', type: 'charm', aspects: ['gravity'], franchise: S, label: 'Tractor Pull', color: LIME, glyph: '⬇', mana: 15, cooldown: 1.5, description: 'Haul the targeted foe or prop over to you',
    cast: (p, ctx, aim, lv) => {
      const f = fwdOf(p, aim); let tgt = aim?.entity && !aim.entity.dead ? aim.entity : null;
      if (!tgt) { let best = Infinity; for (const e of ctx.world?.entitiesInRadius?.(p.pos, 14 + lv * 3, (e) => (e.isEnemy || e.isProp) && !e.dead && e.body) || []) { _b.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z); const d = _b.length(); if (d < 0.5 || _b.dot(f) / d < 0.6) continue; if (d < best) { best = d; tgt = e; } } }
      if (!tgt) return false;
      _b.set(p.pos.x - tgt.pos.x, 0, p.pos.z - tgt.pos.z); const d = _b.length(); _b.multiplyScalar(Math.min(18, 3 + d * 1.4) / Math.max(0.1, d));
      if (tgt.impulse) tgt.impulse(_b.setY(6).clone(), p); else { tgt.body.vel.set(_b.x, 7, _b.z); tgt.body.grounded = false; }
      fx(ctx, 'magic', tgt.pos.clone(), { count: 12, color: LIME }); sfx(ctx, 'whoosh', tgt.pos, { pitch: 1.3 });
      return true;
    } }),
  defineSpell({ id: 'star_wormhole', school: 'dusk', type: 'shape', aspects: ['blink'], franchise: S, label: 'Wormhole', color: VIOLET, glyph: '⦿', mana: 40, cooldown: 12, tier: 2, description: 'Open two linked portals: one here, one far ahead (10 s)',
    cast: (p, ctx, aim, lv) => {
      const f = fwdOf(p, aim).clone(); const o = chest(p); let dist = 10 + lv * 4;
      try { const h = ctx.world?.raycast?.(o, f, dist, MASK.SOLID); if (h) dist = Math.max(3, h.dist - 1.5); } catch (e) {}
      const ch = 'star_wh_' + (wormSeq++ % 3); const yawDeg = (p.yaw * 180) / Math.PI; const life = 8 + lv * 2;
      const ax = p.pos.x + f.x * 2.2, az = p.pos.z + f.z * 2.2; const bx = p.pos.x + f.x * dist, bz = p.pos.z + f.z * dist;
      const A = ctx.spawn?.('star_wormhole', { pos: [ax, groundBelow(ctx, ax, az, p.pos.y), az], yaw: yawDeg + 180, props: { channel: ch, life } });
      const B = ctx.spawn?.('star_wormhole', { pos: [bx, groundBelow(ctx, bx, bz, p.pos.y), bz], yaw: yawDeg, props: { channel: ch, life } });
      return !!(A && B);
    } }),
  defineSpell({ id: 'star_meteor_call', school: 'ember', type: 'bolt', aspects: ['fire','earth'], rider: 'boulder', franchise: S, label: 'Meteor Call', color: ORANGE, glyph: '☄', mana: 45, cooldown: 8, tier: 2, description: 'Call down a meteor shower on foes ahead',
    cast: (p, ctx, aim, lv) => {
      const f = fwdOf(p, aim); const c = aim?.point ? aim.point.clone() : p.pos.clone().addScaledVector(f, 8);
      const tg = enemiesNear(ctx, c, 10).slice(0, 2 + lv);
      const n = 3 + lv;
      for (let i = 0; i < n; i++) {
        const t = tg[i % Math.max(1, tg.length)]; const x = t ? t.pos.x : c.x + (Math.random() - 0.5) * 6, z = t ? t.pos.z : c.z + (Math.random() - 0.5) * 6;
        const from = new THREE.Vector3(x - 3, (t ? t.pos.y : c.y) + 16 + i * 2.5, z - 2);
        ctx.combat?.fire?.('star_meteor', { from, dir: new THREE.Vector3(3, -16, 2).normalize(), owner: p });
      }
      sfx(ctx, 'roar', p.pos, { pitch: 0.5 }); return true;
    } }),
  defineSpell({ id: 'star_time_dilation', school: 'clockwork', type: 'zone', aspects: ['time'], rider: 'slowBubble', franchise: S, label: 'Time Dilation', color: 0x8cf0ff, glyph: '⧗', mana: 50, cooldown: 15, tier: 3, description: 'Slow everything but you for a few seconds',
    cast: (p, ctx, aim, lv) => !!ctx.spawn?.('star_time_field', { pos: [p.pos.x, p.pos.y, p.pos.z], props: { life: 3 + lv * 1.5, scale: 0.4 } }) }),
  defineSpell({ id: 'star_magnetise', school: 'clockwork', type: 'trick', aspects: ['treasure','gravity'], rider: 'metalTug', franchise: S, label: 'Magnetise', color: 0xffd23f, glyph: '⌖', mana: 20, cooldown: 4, description: 'Pull in every chip and loot nearby, and tug metal props',
    cast: (p, ctx, aim, lv) => {
      const R = 12 + lv * 4; let n = 0;
      for (const e of ctx.entities || []) {
        if (!e || e.alive === false || !e.pos || e.pos.distanceTo(p.pos) > R) continue;
        if (typeof e.collect === 'function' && !e.collected && !e.rec && e.spinNode) { fx(ctx, 'trail', e.pos.clone(), { count: 3, color: 0xffd23f }); try { e.collect(ctx); } catch (er) {} n++; }
        else if (e.isProp && e.body) { _b.set(p.pos.x - e.pos.x, 0, p.pos.z - e.pos.z).normalize().multiplyScalar(8); e.impulse?.(_b.setY(4).clone(), p); }
      }
      fx(ctx, 'ring', p.pos.clone(), { size: R, color: 0xffd23f }); sfx(ctx, 'coin', p.pos, { pitch: 1.4 });
      return true;
    } }),
  defineSpell({ id: 'star_nova_burst', school: 'dawn', type: 'bolt', aspects: ['light'], franchise: S, label: 'Nova Burst', color: 0xffffff, glyph: '✸', mana: 30, cooldown: 4, description: 'Blast a ring of star bolts in every direction',
    cast: (p, ctx, aim, lv) => {
      const n = 8 + lv * 4; const o = chest(p);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ctx.combat?.fire?.('star_pip_bolt', { from: o.clone(), dir: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), owner: p }); }
      fx(ctx, 'ring', o, { size: 3, color: 0xffffff }); sfx(ctx, 'blast', o); return true;
    } }),
].filter(Boolean);

// ------------------------------------------------------------------ costumes
export const COSTUMES = [
  defineCostume({ id: 'star_cadet', franchise: S, label: 'Starhopper Cadet', colors: { body: 0xf2f5fa, accent: 0xff8a1f, skin: 0xffd6a8 }, face: 'visor',
    hat: (kit) => { const g = kit.group(); g.add(at(kit.sphere(0.42, glassMat(kit, 0xbff6ff, 0.3)), 0, -0.3, 0)); g.add(at(ringFlat(kit, 0.4, 0.05, kit.mat(ORANGE)), 0, -0.25, 0)); g.add(at(antenna(kit, 0.25, CYAN), 0.22, 0.35, 0)); return g; },
    back: (kit) => { const F = SF(kit); const g = kit.group(); for (const s of [-1, 1]) { g.add(at(kit.capsule(0.11, 0.25, F.m('hull')), s * 0.13, 0, 0)); g.add(at(thruster(kit, 0.08, 0.12), s * 0.13, -0.1, 0)); } g.add(at(F.glowStrip(0.2, 'glow', 0.04), 0, 0.3, 0.12)); return g; } }),
  defineCostume({ id: 'star_navigator', franchise: S, label: 'Navy Navigator', colors: { body: 0x1f2a5c, accent: 0x39e6ff, skin: 0xffd6a8 }, face: 'goggles',
    hat: (kit) => { const F = SF(kit); const g = kit.group(); g.add(kit.cyl(0.3, 0.33, 0.18, F.m('navy'), 16)); g.add(at(kit.box(0.4, 0.04, 0.2, F.m('accent')), 0, 0.02, 0.25)); g.add(at(kit.star(0.08, 0.04, glowMat(kit, 0xffd23f)), 0, 0.05, 0.31)); return g; },
    back: (kit) => { const F = SF(kit); const g = kit.group(); const c = F.panel(0.6, 0.8, 0.05, 0x2c3a7a, 0.02); at(c, 0, -0.6, 0); g.add(c); g.add(at(F.trim(0.62, 0.06, 0.06, 'glow'), 0, 0.15, 0)); return g; } }),
].filter(Boolean);
