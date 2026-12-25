// Wave 3 stream W3-creatures: parts for Elements (W3-02), Critter Pals (W3-08), Allegiance (W3-24) and Hide & Sneak (W3-25).
// Systems live in src/systems/{elements,pals,teams,stealth}.js (built by systems/combat.js); these are the toys that use them.
//   Pals:     gear_pal_bug_net (Bug Net tool), pal_treat_<franchise> x9 (throwable pet treats), pal_house (heals pals, adopts a
//             starter critter), pal_dig_spot (dig pals unearth rewards), pal_critter (hidden: the Pal actor itself)
//   Sneak:    sneak_hiding_barrel (action to hide; waddle around inside), sneak_bush_hideout, sneak_alarm_bell (alerts -> channel),
//             sneak_sentry_tower (sweeping searchlight cone), sneak_lantern_guard (patrolling guard with a vision cone)
//   Teams:    team_flag (enemies near it join its team; war=true turns on team fights), arena_spectator_booth (fly a camera
//             chair over the arena while critters brawl)
//   Elements: elem_shrine_fire|ice|shock|water (touch: infuse your attacks; hit with its element: channel), elem_oil_puddle
//             (flammable), elem_metal_plate (conductive, shock -> channel), elem_wet_floor (conducts, freezes to ice),
//             elem_brazier (fire source / torch puzzle), elem_tinder_crate (burns + spreads, breaks)
import * as THREE from 'three';
import { defineWeapon, defineProp } from '../../systems/api.js';
import { Mech } from '../../parts/mech_util.js';
import { EnemyBase, yawOf } from '../../parts/enemies_base.js';
import { Pal, treatId } from '../../systems/pals.js';
import { teamColor } from '../../systems/teams.js';
import { EL_COLOR } from '../../systems/elements.js';
import { box, cyl, sensorCyl } from '../../collision/shapes.js';
import { brush, newBrush, deepIn } from '../../play/foliage.js';
import { LEAVES_SLOT, hideoutColliders, hideoutMesh } from '../../gfx/foliage.js';
const leafColour = (part) => part?.props?.$look?.palette?.leaves || LEAVES_SLOT.design(part);
import { FRANCHISES } from '../../core/constants.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const sh = (o) => { o.traverse?.((m) => { if (m.isMesh) m.castShadow = false; }); return o; };
const at = (o, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const named = (o, n) => { o.name = n; return o; };
const strP = (part, k, d) => { const v = part?.props?.[k]; return typeof v === 'string' && v ? v : d; };
const numP = (part, k, d) => { const v = Number(part?.props?.[k]); return part?.props?.[k] == null || !Number.isFinite(v) ? d : v; };
const boolP = (part, k, d) => { const v = part?.props?.[k]; return v == null ? d : !!v; };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const elOf = (ctx, hit) => { const el = ctx.elements?.elementOf?.(hit); if (el) return el; const pl = ctx.player; return (hit?.from === pl || hit?.owner === pl) && ctx.elements?.infused ? ctx.elements.infused.el : null; };
const playerOn = (ent, hx, hz, top = 0.2) => {
  const p = ent.ctx.player; if (!p || p.dead || !p.pos) return false;
  const l = ent.playerLocal(); if (!l) return false;
  return Math.abs(l.x) <= hx * (ent.scale?.x || 1) + 0.3 && Math.abs(l.z) <= hz * (ent.scale?.z || 1) + 0.3 && l.y > -0.3 && l.y < top + 0.6;
};
// local-to-world with scale (Mech.world ignores scale for our flat pads)
const actorsOn = (ent, hx, hz, top = 0.6) => (ent.ctx.world?.entitiesInRadius?.(ent.pos, Math.hypot(hx * (ent.scale?.x || 1), hz * (ent.scale?.z || 1)) + 0.4, (e) => e.isActor && !e.dead && !e.dying && !e.isProjectile && !e.isProp && e.pos.y < ent.pos.y + top + 0.8 && e.pos.y > ent.pos.y - 0.6) || []);

// ================================================================== PALS
// ---------- Bug Net (melee tool; onUse -> ctx.pals.netSwing)
export const bugNet = defineWeapon({
  id: 'pal_bug_net', label: 'Bug Net', kind: 'melee', fireRate: 2.2, color: 0xff7ab8, tier: 0, tags: ['tool', 'net', 'pal', 'tame'],
  description: 'Swing at a critter to befriend it. Sneak up from behind or weaken it first (freeze, shock) for a one-swing catch!',
  combo: [{ time: 0.34, active: [0.05, 0.2], range: 2.2, arcDeg: 120, damage: 0, anim: 'chop' }],
  onUse: (player, ctx) => { try { ctx.pals?.netSwing(player); } catch (e) { console.error(e); } },
  buildMesh: (kit) => {
    const g = kit.group();
    g.add(kit.cyl(0.028, 0.034, 1.05, 0xc58a4a, 8));
    g.add(at(kit.cyl(0.04, 0.04, 0.22, 0xff7ab8, 8), 0, 0.05, 0));
    const hoop = at(kit.torus(0.26, 0.025, 0xffd23f), 0, 1.0, 0); g.add(hoop);
    const net = at(kit.cone(0.25, 0.5, 0xffffff, 12, { transparent: true, opacity: 0.45 }), 0, 1.28, 0, 0, -Math.PI / 2); g.add(sh(net));
    return g;
  },
});

// ---------- treats (one per franchise; carry + throw; enemies of that franchise love theirs)
const TREATS = [
  { fr: 'meadow', label: 'Berry Tart', make: (kit) => kit.group(at(kit.cyl(0.19, 0.15, 0.12, 0xe6b46a, 14), 0, -0.1, 0), at(kit.blob(0.07, 0xff3b6b), 0.06, 0.0, 0.03), at(kit.blob(0.07, 0x7a3bff), -0.06, 0.0, -0.02), at(kit.blob(0.06, 0xff3b6b), 0, 0.01, -0.08)) },
  { fr: 'star', label: 'Star Cube', make: (kit) => { const m = at(kit.roundedBox(0.28, 0.28, 0.28, 0.05, 0x39e6ff, { emissive: 0x1a6a88 }), 0, -0.14, 0, 0.4); const s = at(kit.star(0.1, 0.05, 'gold'), 0, -0.05, 0.14); return kit.group(m, s); } },
  { fr: 'realm', label: 'Roast Drumstick', make: (kit) => kit.group(at(kit.blob(0.16, 0xa8582a, undefined, 1, 0.9, 1.2), 0, -0.14, -0.04), at(kit.cyl(0.035, 0.035, 0.2, 0xfff4de, 8), 0, -0.04, 0.12, 0, Math.PI / 2), at(kit.sphere(0.05, 0xfff4de), 0.03, -0.05, 0.22), at(kit.sphere(0.05, 0xfff4de), -0.03, -0.05, 0.22)) },
  { fr: 'tide', label: 'Fish Biscuit', make: (kit) => kit.group(at(kit.blob(0.15, 0xff9a2e, undefined, 0.6, 0.7, 1.3), 0, -0.1, 0), at(kit.cone(0.12, 0.16, 0xffc070, 4), 0, -0.02, -0.18, 0, -Math.PI / 2), at(kit.sphere(0.03, 0x222233), 0.06, 0.0, 0.12)) },
  { fr: 'gulch', label: 'Cog Cookie', make: (kit) => { const g = kit.group(at(kit.cyl(0.2, 0.2, 0.07, 0xc98a4b, 12), 0, -0.04, 0)); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(at(kit.box(0.07, 0.07, 0.07, 0xb5742f), Math.sin(a) * 0.21, -0.04, Math.cos(a) * 0.21, a)); } g.add(at(kit.cyl(0.07, 0.07, 0.08, 0x6b3d1f, 10), 0, -0.035, 0)); return g; } },
  { fr: 'gloom', label: 'Candy Corn', make: (kit) => kit.group(at(kit.cone(0.17, 0.14, 0xfff4de, 10), 0, -0.02, 0), at(kit.cyl(0.17, 0.2, 0.08, 0xff8c1a, 10), 0, -0.1, 0), at(kit.cyl(0.2, 0.21, 0.06, 0xffd23f, 10), 0, -0.16, 0)) },
  { fr: 'fern', label: 'Fern Bone', make: (kit) => kit.group(at(kit.cyl(0.045, 0.045, 0.34, 0xfff4de, 8), 0, 0, -0.17, 0, Math.PI / 2), at(kit.sphere(0.07, 0xfff4de), 0.05, -0.07, 0.17), at(kit.sphere(0.07, 0xfff4de), -0.05, -0.07, 0.17), at(kit.sphere(0.07, 0xfff4de), 0.05, -0.07, -0.17), at(kit.sphere(0.07, 0xfff4de), -0.05, -0.07, -0.17)) },
  { fr: 'volt', label: 'Pocket Battery', make: (kit) => kit.group(at(kit.cyl(0.12, 0.12, 0.3, 0x2f2f44, 12), 0, -0.15, 0), at(kit.cyl(0.125, 0.125, 0.1, 0xff2fa8, 12, { emissive: 0x88104f }), 0, -0.02, 0), at(kit.cyl(0.05, 0.05, 0.05, 0x2ff3ff, 8, { emissive: 0x1a8a99 }), 0, 0.15, 0)) },
  { fr: 'champ', label: 'Energy Bar', make: (kit) => kit.group(at(kit.roundedBox(0.36, 0.1, 0.16, 0.04, 0xe0453a), 0, -0.05, 0), at(kit.box(0.08, 0.105, 0.165, 0xffc61a), 0, -0.052, 0)) },
];
export const treats = TREATS.map((t) => defineProp({
  id: treatId(t.fr), franchise: t.fr, label: t.label, category: 'items', tier: 0, tags: ['treat', 'pal', 'food', 'tame'],
  description: `Pet treat. Throw it near a critter: it trots over and eats it (+hearts). ${FRANCHISES.find((f) => f.id === t.fr)?.label ?? ''} critters love this one: instant pal!`,
  shape: 'ball', radius: 0.22, mass: 0.3, bounce: 0.25, roll: false, carry: 'hand', kickable: true, throwSpeed: 12, hit: { kind: 'ball', damage: 0 }, treat: t.fr,
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.22; const m = t.make(kit); spin.add(m); return kit.group(spin); },
}));

// ---------- the Pal actor (spawned by ctx.pals; hidden from the palette)
export const palCritter = { id: 'pal_critter', category: 'enemies', label: 'Pal', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => kit.group(), create: (part, ctx) => new Pal(part, ctx) };

// ---------- pal house
class PalHouse extends Mech {
  constructor(part, ctx) { super(part, ctx); this.adopt = strP(part, 'adopt', 'enemy_walker'); this.adopted = this.adopt === 'none'; this.cd = 0; this.heart = this.object3D.getObjectByName('heart'); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if (this.heart) { this.heart.rotation.y += dt * (this.adopted ? 0.6 : 2.4); this.heart.position.y = 2.75 + Math.sin(this.t * 2.5) * 0.08; this.heart.visible = !this.adopted || (ctx.pals?.count ?? 0) > 0; }
  }
  onContact(player, c, ctx) {
    if (c?.kind !== 'overlap' || this.cd > 0) return;
    this.cd = 1.2;
    const P = ctx.pals; if (!P) return;
    const n = P.healAll();
    if (n) { toast(ctx, 'Your pals had a nap and feel great!'); this.burst('sparkle', this.world(0, 1.5, 1), { count: 14, color: 0xff7ab8 }); this.sfx('heal'); }
    if (!this.adopted && P.count < P.max) {
      this.adopted = true;
      const pal = P.adopt(this.adopt, this.world(0, 0.1, 1.9));
      if (!pal) toast(ctx, 'Nobody home...');
    } else if (!this.adopted && P.count >= P.max) toast(ctx, `You already have ${P.max} pals`);
  }
}
export const palHouse = { id: 'pal_house', category: 'items', label: 'Pal House', tier: 0, tags: ['pal', 'pet', 'house', 'tame'], size: [2.4, 2.8, 2.4], scaleMode: 'none',
  description: 'A cosy critter kennel. Walk up to it: knocked-out pals revive, and the critter living here (Adopt) joins you as a pal.',
  props: { adopt: { type: 'text', label: 'Adopt (enemy type, none = no)', default: 'enemy_walker' } },
  colliders: () => [box(2, 1.6, 1.8, [0, 0, -0.2]), sensorCyl(2.3, 2.2)],
  buildMesh: (part, kit) => {
    const g = kit.group();
    g.add(at(kit.roundedBox(2, 1.6, 1.8, 0.08, 0xff9ac8), 0, 0, -0.2));
    g.add(at(kit.box(0.9, 1.05, 0.06, 0x5a2e4a), 0, 0, 0.71));
    g.add(at(kit.cyl(0.45, 0.45, 0.06, 0x5a2e4a, 16), 0, 1.05, 0.71, 0, Math.PI / 2));
    const roofL = at(kit.box(1.45, 0.14, 2.1, 0xd94f8a), -0.5, 1.95, -0.2, 0, 0, 0.62); const roofR = at(kit.box(1.45, 0.14, 2.1, 0xd94f8a), 0.5, 1.95, -0.2, 0, 0, -0.62);
    g.add(roofL, roofR);
    g.add(at(kit.box(2.1, 0.1, 0.1, 0xffd23f), 0, 1.56, 0.72));
    g.add(at(kit.box(0.7, 0.25, 0.05, 0xfff4de), 0, 1.65, 0.75));
    const bowl = at(kit.cyl(0.22, 0.16, 0.12, 0x4d8dff, 14), 0.75, 0, 1.0); g.add(bowl, at(kit.blob(0.12, 0xc98a4b, undefined, 1.4, 0.4, 1.4), 0.75, 0.1, 1.0));
    const heart = named(at(kit.heart(0.45, 0xff5fa2, { emissive: 0x88204a }), 0, 2.75, 0), 'heart'); g.add(heart);
    return g;
  },
  create: (part, ctx) => new PalHouse(part, ctx) };

// ---------- dig spot
class DigSpot extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isDigSpot = true; this.dug = false; this.mound = this.object3D.getObjectByName('mound'); this.mark = this.object3D.getObjectByName('mark'); }
  step(dt) { if (!this.dug && this.mark) this.mark.position.y = 0.32 + Math.sin(this.t * 3) * 0.04; }
  dig(pal, ctx) {
    if (this.dug) return; this.dug = true;
    if (this.mound) this.mound.scale.set(1.2, 0.2, 1.2); if (this.mark) this.mark.visible = false;
    this.burst('dust', this.pos.clone(), { count: 16, speed: 4 }); this.burst('debris', this.pos.clone().setY(this.pos.y + 0.3), { count: 8, color: 0x9a6a3a }); this.sfx('pickup', { pitch: 0.8 });
    const reward = strP(this.part, 'reward', 'coins'), n = Math.max(1, Math.min(10, numP(this.part, 'amount', 3) | 0));
    if (reward === 'coins') for (let i = 0; i < n; i++) ctx.spawn?.('coin', { pos: [this.pos.x + (Math.random() - 0.5) * 0.6, this.pos.y + 0.3, this.pos.z + (Math.random() - 0.5) * 0.6], props: { pop: true, autoCollect: true, popHeight: 1.4 + i * 0.3 } });
    else { const e = ctx.spawn?.(reward, { pos: [this.pos.x, this.pos.y + 0.4, this.pos.z] }); if (!e) ctx.spawn?.('coin', { pos: [this.pos.x, this.pos.y + 0.3, this.pos.z], props: { pop: true, autoCollect: true } }); }
    toast(ctx, `${pal?.name ?? 'Your pal'} dug something up!`);
  }
}
export const digSpot = { id: 'pal_dig_spot', category: 'items', label: 'Dig Spot', tier: 0, tags: ['pal', 'dig', 'treasure', 'buried'], size: [1.4, 0.5, 1.4], scaleMode: 'none',
  description: 'A suspicious mound with an X. Only a digging pal can unearth what is buried here.',
  props: { reward: { type: 'text', label: 'Reward (coins or a part type)', default: 'coins' }, amount: { type: 'number', label: 'Coins', default: 3, min: 1, max: 10, step: 1 } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    g.add(named(kit.blob(0.65, 0x9a6a3a, undefined, 1, 0.35, 1), 'mound'));
    const mk = named(kit.group(at(kit.box(0.7, 0.05, 0.14, 0xff4d4d), 0, 0, 0, Math.PI / 4), at(kit.box(0.7, 0.05, 0.14, 0xff4d4d), 0, 0, 0, -Math.PI / 4)), 'mark'); mk.position.y = 0.32; g.add(mk);
    for (let i = 0; i < 4; i++) g.add(at(kit.sphere(0.07, 0x7a5030), Math.sin(i * 1.7) * 0.6, 0, Math.cos(i * 1.7) * 0.6));
    return g;
  } , create: (part, ctx) => new DigSpot(part, ctx) };

// ================================================================== HIDE & SNEAK
class HidingBarrel extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.mountable = true; this.isHideSpot = true; this.hidePlayer = true; this.protectsPlayer = true; this.riderPose = 'sit';
    this.seatOffset = [0, 0.25, 0]; this.vis = this.object3D.getObjectByName('vis'); this.lid = this.object3D.getObjectByName('lid'); this.eyes = this.object3D.getObjectByName('peek');
    this.inp = null; this.rider = null; this.coolT = 0; this.wob = 0; this.moveV = 0;
    try { ctx.stealth?.enable(); } catch (e) {}
  }
  get mountable() { return this._mountable && !(this.coolT > 0); }
  set mountable(v) { this._mountable = v; }
  onMount(p) { this.rider = p; this.sfx('door', { pitch: 1.5 }); this.burst('dust', this.pos.clone(), { count: 6 }); if (!this._told) { this._told = true; toast(this.ctx, 'Hidden! Move to waddle, jump or action to pop out'); } }
  onDismount() { this.rider = null; this.inp = null; this.coolT = 0.6; if (this.lid) this.lid.rotation.x = 0; }
  drive(input) { this.inp = input; }
  discover(by) {
    const p = this.ctx.player; if (!p || p.mounted !== this) return;
    p.dismount?.(); this.coolT = 2.5;
    toast(this.ctx, 'Found you!'); this.sfx('kick', { pitch: 0.8 }); this.burst('star', this.world(0, 1.4, 0), { count: 10 });
    try { this.ctx.stealth?.alert?.(by, p.pos); } catch (e) {}
  }
  step(dt, ctx) {
    if (this.coolT > 0) this.coolT -= dt;
    const m = this.inp?.move; let mv = 0;
    if (this.rider && m && Math.hypot(m.x || 0, m.z || 0) > 0.15) {
      const cy = ctx.camera?.yaw ?? 0, fx = Math.sin(cy), fz = Math.cos(cy);
      let wx = -fz * m.x + fx * m.z, wz = fx * m.x + fz * m.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l;
      const sp = 2.1 * dt;
      _v.set(this.pos.x + wx * 0.6, this.pos.y + 0.5, this.pos.z + wz * 0.6); _w.set(wx, 0, wz);
      let hit = null; try { hit = ctx.world.raycast(_v, _w, sp + 0.05); } catch (e) {}
      if (!hit || hit.collider?.owner === this) {
        const nx = this.pos.x + wx * sp, nz = this.pos.z + wz * sp;
        let g = null; try { g = ctx.world.groundAt(nx, nz, this.pos.y + 0.5, 1.2); } catch (e) {}
        if (g && Math.abs(g.y - this.pos.y) < 0.55) { this.pos.set(nx, g.y, nz); mv = 1; }
      }
      this.yaw = this.yaw + Math.atan2(Math.sin(Math.atan2(wx, wz) - this.yaw), Math.cos(Math.atan2(wx, wz) - this.yaw)) * Math.min(1, dt * 6);
      if (mv && Math.random() < dt * 4) this.burst('dust', this.pos.clone(), { count: 1, speed: 1 });
    }
    this.moveV += ((mv ? 1 : 0) - this.moveV) * Math.min(1, dt * 8);
    this.wob += dt * (6 + this.moveV * 8);
    if (this.vis) { this.vis.rotation.z = Math.sin(this.wob) * 0.12 * this.moveV + (this.rider && !mv ? Math.sin(this.t * 1.3) * 0.015 : 0); this.vis.position.y = Math.abs(Math.sin(this.wob)) * 0.08 * this.moveV; }
    // peek: lid lifts and eyes show while hidden & standing still
    const peek = this.rider && !mv ? 1 : 0;
    if (this.lid) this.lid.position.y = 1.12 + peek * (0.12 + Math.sin(this.t * 2) * 0.02);
    if (this.eyes) this.eyes.visible = !!peek;
    if (this.rider) this.setPose(this.pos, this.yaw);
  }
}
export const hidingBarrel = { id: 'sneak_hiding_barrel', category: 'obstacles', label: 'Hiding Barrel', tier: 0, tags: ['stealth', 'sneak', 'hide', 'barrel'], size: [1.2, 1.3, 1.2], scaleMode: 'none',
  description: 'Press action next to it to hide inside (enemies lose track of you; their cones turn yellow). Move to waddle around in it. Guards that saw you hop in will come knocking!',
  props: {}, colliders: () => [cyl(0.55, 1.15)],
  buildMesh: (part, kit) => {
    const vis = named(kit.group(), 'vis');
    vis.add(kit.cyl(0.52, 0.48, 1.12, 0xb57a43, 16));
    for (const y of [0.15, 0.85]) vis.add(at(kit.cyl(0.55, 0.55, 0.08, 0x5d6673, 16), 0, y, 0));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; vis.add(at(kit.box(0.03, 1.1, 0.04, 0x8a5a2e), Math.sin(a) * 0.52, 0.01, Math.cos(a) * 0.52, a)); }
    const lid = named(at(kit.cyl(0.5, 0.5, 0.07, 0x8a5a2e, 16), 0, 1.12, 0), 'lid'); vis.add(lid);
    const peek = named(kit.eyes(0.12, 0.16), 'peek'); peek.position.set(0, 1.0, 0.36); peek.visible = false; vis.add(peek);
    return kit.group(vis);
  },
  create: (part, ctx) => new HidingBarrel(part, ctx) };

class BushHideout extends Mech {
  constructor(part, ctx) { super(part, ctx); this.vis = this.object3D.getObjectByName('vis'); this.rust = 0; this.brushed = newBrush(); try { ctx.stealth?.enable(); } catch (e) {} }
  onContact(p, c, ctx) {
    if (c?.kind !== 'overlap') return;
    ctx.stealth?.inBush(this);
    if (brush(this.brushed, p, c, ctx, '#3faa4f')) this.rust = 1;
    else if ((p.hSpeed ?? 0) > 2) this.rust = Math.max(this.rust, 0.4);
  }
  step(dt) { this.rust = Math.max(0, this.rust - dt * 1.5); if (this.vis) { this.vis.rotation.z = Math.sin(this.t * 22) * 0.08 * this.rust; this.vis.rotation.x = Math.cos(this.t * 19) * 0.06 * this.rust; } }
}
export const bushHideout = { id: 'sneak_bush_hideout', category: 'obstacles', label: 'Bush Hideout', tier: 0, tags: ['stealth', 'sneak', 'hide', 'bush', 'plant'], size: [2.2, 1.6, 2.2], scaleMode: 'xyz',
  description: 'Thick shrub. Stand or creep inside it (do not run!) and enemies cannot see you unless they bump right into you.',
  props: {}, colliders: () => [sensorCyl(1.05, 1.5)],
  buildMesh: (part, kit) => {
    const vis = named(kit.group(), 'vis');
    const balls = [[0, 0, 0, 0.8], [0.55, 0, 0.3, 0.6], [-0.5, 0, 0.35, 0.62], [0.2, 0, -0.55, 0.6], [-0.35, 0, -0.4, 0.55], [0, 0.55, 0, 0.55]];
    for (const [x, y, z, r] of balls) vis.add(at(kit.leafBall(r, 0x3faa4f), x, y - 0.05, z));
    for (let i = 0; i < 6; i++) vis.add(at(kit.sphere(0.07, 0xff5a8a), Math.sin(i * 2.1) * 0.8, 0.55 + (i % 3) * 0.25, Math.cos(i * 2.1) * 0.8));
    return kit.group(vis);
  },
  create: (part, ctx) => new BushHideout(part, ctx) };

// The remade one (the one above is legacy: systems/pieceEra.js). Its leaves shake and drop like any other leaves
class LeafHideout extends Mech {
  constructor(part, ctx) { super(part, ctx); this.brushed = newBrush(); try { ctx.stealth?.enable(); } catch (e) {} }
  onContact(p, c, ctx) { if (c?.kind !== 'overlap') return; ctx.stealth?.inBush(this); brush(this.brushed, p, c, ctx, leafColour(this.part)); if (this.part.props?.$inside) deepIn(this.brushed, this, p, c, ctx); }
}
export const leafHideout = { id: 'bush_hideout', category: 'obstacles', inside: { when: ['leaves', 'hit'] }, foliage: leafColour, label: 'Bush Hideout', tier: 0, tags: ['stealth', 'sneak', 'hide', 'bush', 'plant'], size: [2.2, 1.6, 2.2], scaleMode: 'xyz',
  description: 'Thick bush. Stand or creep inside it (do not run!) and enemies cannot see you unless they bump right into you.',
  props: {}, palette: [LEAVES_SLOT], colliders: hideoutColliders, buildMesh: hideoutMesh, create: (part, ctx) => new LeafHideout(part, ctx) };

class AlarmBell extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.ch = strP(part, 'channel', 'A'); this.radius = numP(part, 'radius', 30); this.hold = numP(part, 'hold', 8);
    this.ringT = 0; this.swing = 0; this.dingT = 0; this.callT = 0; this.bell = this.object3D.getObjectByName('bell'); this.on = false;
    try { ctx.stealth?.enable(); } catch (e) {}
  }
  ring(t, ctx) {
    const fresh = this.ringT <= 0; this.ringT = Math.max(this.ringT, t);
    if (!this.on) { this.on = true; ctx.signals?.set?.(this.ch, true); }
    if (fresh) { toast(ctx, 'ALARM! The guards are on high alert'); this.callT = 0; }
  }
  step(dt, ctx) {
    const S = ctx.stealth;
    if (S && S.alertsNear(this.pos, this.radius) > 0) this.ring(this.hold, ctx);
    if (this.ringT > 0) {
      this.ringT -= dt; this.swing += dt * 14;
      if ((this.dingT -= dt) <= 0) { this.dingT = 0.42; this.sfx('clang', { pitch: 1.6 + Math.random() * 0.2, volume: 0.9 }); this.burst('ring', this.world(0, 2.6, 0), { size: 1.2, color: 0xffd23f }); }
      if ((this.callT -= dt) <= 0) { this.callT = 2; const p = ctx.player; if (p?.pos && !p.dead && S && !S.playerHidden()) S.alertAll(this.pos, this.radius, p.pos); }
      if (this.ringT <= 0 && this.on) { this.on = false; ctx.signals?.set?.(this.ch, false); }
    } else this.swing *= Math.max(0, 1 - dt * 3);
    if (this.bell) this.bell.rotation.z = Math.sin(this.swing) * (this.ringT > 0 ? 0.6 : 0.05);
  }
  onHit(hit, ctx = this.ctx) { // ring it yourself to lure guards away (noise), channel pulses briefly
    this.ringT = Math.max(this.ringT, 1.5); this.swing += 2; if (!this.on) { this.on = true; ctx.signals?.set?.(this.ch, true); }
    try { ctx.stealth?.noise(this.pos, 22, { fromPlayer: false }); } catch (e) {}
  }
}
export const alarmBell = { id: 'sneak_alarm_bell', category: 'contraptions', label: 'Alarm Bell', tier: 1, tags: ['stealth', 'sneak', 'alarm', 'bell', 'signal'], size: [1.4, 3.2, 1.4], scaleMode: 'none',
  description: 'Rings while any guard within range is alert ("!"): channel ON, every guard nearby joins the hunt. Hit it yourself to make a noise that lures guards over.',
  props: { channel: { type: 'channel', label: 'Channel', default: 'A' }, radius: { type: 'number', label: 'Listen radius', default: 30, min: 5, max: 80, step: 1 }, hold: { type: 'number', label: 'Ring time (s)', default: 8, min: 1, max: 60, step: 1 } },
  colliders: () => [cyl(0.25, 3.2)],
  buildMesh: (part, kit) => {
    const g = kit.group(at(kit.cyl(0.5, 0.6, 0.25, 0x8d96a3, 12), 0, 0, 0), at(kit.cyl(0.1, 0.12, 3, 0x6b3d1f, 8), 0, 0.2, 0), at(kit.box(1.2, 0.14, 0.18, 0x6b3d1f), 0, 3.0, 0));
    const bell = named(kit.group(), 'bell'); bell.position.y = 2.95;
    bell.add(at(kit.cone(0.42, 0.65, 0xffc61a, 16), 0, -0.68, 0), at(kit.cyl(0.46, 0.46, 0.08, 0xd9a53a, 16), 0, -0.72, 0), at(kit.sphere(0.1, 0x8a5a2e), 0, -0.85, 0));
    g.add(bell); return g;
  },
  create: (part, ctx) => new AlarmBell(part, ctx) };

class SentryTower extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.vision = { range: numP(part, 'range', 16), fov: 44 }; this.eyeH = 4.7; this.iconH = 5.6; this.coneY = 0.07;
    this.sweep = (numP(part, 'sweep', 70) * Math.PI) / 180; this.visionYaw = this.yaw; this.lamp = this.object3D.getObjectByName('lamp'); this.beam = this.object3D.getObjectByName('beam');
    this.callT = 0; this.isSentry = true;
    this.beamM = { calm: ctx.kit.glow(0xfff2a8, { opacity: 0.35 }), curious: ctx.kit.glow(0xffa526, { opacity: 0.35 }), alert: ctx.kit.glow(0xff3030, { opacity: 0.35 }) };
    try { ctx.stealth?.enable(); } catch (e) {}
  }
  step(dt, ctx) {
    const st = this._w3st; const s = st?.state ?? 'calm'; const p = ctx.player;
    let want = this.yaw + Math.sin(this.t * 0.55) * this.sweep;
    if ((s === 'curious' || s === 'alert') && st) want = Math.atan2(st.point.x - this.pos.x, st.point.z - this.pos.z);
    const d = Math.atan2(Math.sin(want - this.visionYaw), Math.cos(want - this.visionYaw));
    this.visionYaw += Math.sign(d) * Math.min(Math.abs(d), dt * (s === 'alert' ? 3 : 1.2));
    if (this.lamp) this.lamp.rotation.y = this.visionYaw - this.yaw;
    if (this.beam) this.beam.material = this.beamM[s] || this.beamM.calm;
    if (s === 'alert' && (this.callT -= dt) <= 0 && p?.pos) { this.callT = 2.5; ctx.stealth?.alertAll(this.pos, 22, p.pos); this.sfx('whistle', { pitch: 0.8 }); this.burst('ring', this.world(0, 4.8, 0), { size: 2, color: 0xff3030 }); }
    if (s !== 'alert') this.callT = 0;
  }
}
export const sentryTower = { id: 'sneak_sentry_tower', category: 'obstacles', label: 'Sentry Tower', tier: 1, tags: ['stealth', 'sneak', 'watchtower', 'searchlight', 'guard'], size: [2.4, 5.6, 2.4], scaleMode: 'none',
  description: 'Watchtower whose searchlight sweeps a long narrow cone. If it spots you it calls every guard within 22 m (and sets off alarm bells).',
  props: { range: { type: 'number', label: 'Light range', default: 16, min: 6, max: 30, step: 1 }, sweep: { type: 'number', label: 'Sweep (deg)', default: 70, min: 0, max: 180, step: 5 } },
  // legs block as one box; the lookout deck (top 4.38) and its four rails are solid so you stand on the planks, not in them
  colliders: () => [box(1.9, 4.2, 1.9), box(2.3, 0.18, 2.3, [0, 4.2, 0]), box(2.3, 0.5, 0.1, [0, 4.38, 1.1]), box(2.3, 0.5, 0.1, [0, 4.38, -1.1]), box(0.1, 0.5, 2.3, [1.1, 4.38, 0]), box(0.1, 0.5, 2.3, [-1.1, 4.38, 0])],
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) g.add(at(kit.cyl(0.11, 0.14, 4.2, 0x8a5a2e, 8), x, 0, z));
    for (const y of [1.3, 2.7]) { g.add(at(kit.box(1.8, 0.1, 0.1, 0x6b3d1f), 0, y, 0.8, 0, 0, 0.5), at(kit.box(1.8, 0.1, 0.1, 0x6b3d1f), 0, y, -0.8, 0, 0, -0.5)); }
    g.add(at(kit.box(2.3, 0.18, 2.3, 0xb57a43), 0, 4.2, 0));
    for (const [x, z, w, d] of [[0, 1.1, 2.3, 0.1], [0, -1.1, 2.3, 0.1], [1.1, 0, 0.1, 2.3], [-1.1, 0, 0.1, 2.3]]) g.add(at(kit.box(w, 0.5, d, 0x8a5a2e), x, 4.38, z));
    g.add(at(kit.cone(1.6, 0.9, 0xd94f4f, 4), 0, 5.35, 0, Math.PI / 4));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(at(kit.cyl(0.05, 0.05, 1, 0x6b3d1f, 6), x, 4.38, z));
    const lamp = named(kit.group(), 'lamp'); lamp.position.y = 4.7;
    lamp.add(at(kit.cyl(0.22, 0.28, 0.4, 0x444455, 12), 0, -0.2, 0.15, 0, Math.PI / 2), at(kit.cyl(0.2, 0.2, 0.04, 0xfff4b0, 12, { emissive: 0xffe080 }), 0, -0.02, 0.36, 0, Math.PI / 2));
    const beamG = new THREE.ConeGeometry(1.4, 5, 16, 1, true); beamG.translate(0, -2.5, 0); beamG.rotateX(-Math.PI / 2 - 0.55);
    const beam = named(new THREE.Mesh(beamG, kit.glow(0xfff2a8, { opacity: 0.35 })), 'beam'); beam.position.z = 0.4; beam.castShadow = false; lamp.add(beam);
    g.add(lamp); return g;
  },
  create: (part, ctx) => new SentryTower(part, ctx) };

// patrolling guard with a lantern and a vision cone (good stealth demo enemy; any enemy gets a cone once stealth is on)
class LanternGuard extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.45, height: 1.5, hp: 2, stompable: true, contactDamage: 1 });
    this.hp = 2; this.vision = { range: numP(part, 'sight', 11), fov: 80 };
    this.patrol = numP(part, 'patrol', 6); this.leg = 1; this.pauseT = 0; this.lookT = 0; this.material = 'metal';
    this.lantern = this.object3D.getObjectByName('lantern'); this.eyesN = this.object3D.getObjectByName('eyes');
    const f = Math.sin(this.yaw), z = Math.cos(this.yaw);
    this.pA = this.home.clone(); this.pB = this.home.clone().add(new THREE.Vector3(f * this.patrol, 0, z * this.patrol));
    try { ctx.stealth?.enable(); } catch (e) {}
  }
  think(dt) {
    const t = this.plr();
    if (t && t.pos) {
      _v.set(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z); const d = _v.length();
      if (t.isDecoy && d < 1.1) { this.stopH(dt); this.lookT += dt; this.yaw += Math.sin(this.lookT * 2.2) * dt * 2.2; return; }
      this.lookT = 0;
      this.turnToward(yawOf(_v.x, _v.z), 7, dt);
      if (d > 0.5 && !this.ledgeAhead()) this.walk(t.isDecoy ? 2.6 : 5.2); else this.stopH(dt);
      return;
    }
    if (this.patrol < 0.5) { this.stopH(dt); this.turnToward(this.homeYaw + Math.sin(this.t * 0.5) * 0.7, 2, dt); return; }
    if (this.pauseT > 0) { this.pauseT -= dt; this.stopH(dt); this.yaw += Math.sin(this.pauseT * 3) * dt * 1.5; return; }
    const goal = this.leg ? this.pB : this.pA; _v.set(goal.x - this.pos.x, 0, goal.z - this.pos.z); const d = _v.length();
    if (d < 0.4 || this.wallHit(dt) || this.ledgeAhead()) { this.leg ^= 1; this.pauseT = 1.4; this.stopH(dt); return; }
    this.turnToward(yawOf(_v.x, _v.z), 4, dt); this.walk(1.8);
  }
  animate(dt) {
    const sp = Math.hypot(this.body.vel.x, this.body.vel.z);
    if (this.lantern) this.lantern.rotation.x = Math.sin(this.t * 5) * 0.25 * Math.min(1, sp / 2);
    this.rig.spin.rotation.z = Math.sin(this.t * 9) * 0.05 * Math.min(1, sp / 2);
    this.eyeAnim(this.eyesN);
  }
}
export const lanternGuard = { id: 'sneak_lantern_guard', category: 'enemies', label: 'Lantern Guard', tier: 0, tags: ['stealth', 'guard', 'patrol', 'sneak'], size: [1, 1.6, 1], scaleMode: 'uniform',
  description: 'Patrols back and forth with a vision cone. "?" = heard or glimpsed you (it investigates), "!" = spotted (it chases). Sneak up behind for a x2.5 sneak attack, or net it while it is unaware.',
  props: { patrol: { type: 'number', label: 'Patrol length', default: 6, min: 0, max: 30, step: 1 }, sight: { type: 'number', label: 'Sight range', default: 11, min: 3, max: 25, step: 1 } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    g.add(at(kit.capsule(0.4, 0.55, 0x4d6fd0), 0, 0, 0));
    g.add(at(kit.cyl(0.42, 0.42, 0.14, 0x2e3e7a, 14), 0, 0.55, 0));
    g.add(at(kit.sphere(0.36, 0xffd6a8), 0, 0.95, 0.02));
    g.add(at(kit.cyl(0.4, 0.44, 0.22, 0x8d96a3, 14), 0, 1.38, 0), at(kit.cone(0.1, 0.22, 0xff4d4d, 8), 0, 1.58, 0));
    const ey = named(kit.eyes(0.11, 0.15), 'eyes'); ey.position.set(0, 1.12, 0.3); g.add(ey);
    for (const sx of [-1, 1]) g.add(at(kit.cyl(0.1, 0.1, 0.3, 0x2e3e7a, 8), sx * 0.2, -0.0, 0));
    const lan = named(kit.group(), 'lantern'); lan.position.set(0.48, 0.9, 0.25);
    lan.add(at(kit.cyl(0.02, 0.02, 0.25, 0x444455, 6), 0, -0.25, 0), at(kit.box(0.2, 0.26, 0.2, 0xffd27a, { emissive: 0xffa030 }), 0, -0.5, 0), at(kit.cone(0.15, 0.1, 0x444455, 4), 0, -0.25, 0, Math.PI / 4));
    g.add(lan); return g;
  },
  create: (part, ctx) => new LanternGuard(part, ctx) };

// ================================================================== TEAMS
const TEAM_OPTS = ['red', 'blue', 'green', 'gold', 'purple', 'orange', 'neutral'];
class TeamFlag extends Mech {
  constructor(part, ctx) { super(part, ctx); this.team = strP(part, 'team', 'red'); this.radius = numP(part, 'radius', 8); this.war = boolP(part, 'war', true); this.cloth = this.object3D.getObjectByName('cloth'); this.scanT = 0; }
  step(dt, ctx) {
    if (this.cloth) { this.cloth.rotation.y = Math.sin(this.t * 3) * 0.25; this.cloth.scale.x = 1 + Math.sin(this.t * 6) * 0.04; }
    if ((this.scanT -= dt) > 0) return; this.scanT = 1;
    if (this.war && ctx.teams && ctx.teams.mode === 'default') ctx.teams.setMode('teams');
    const list = ctx.world?.entitiesInRadius?.(this.pos, this.radius, (e) => e.isEnemy && e.isActor && !e.isPal && !e.dead && e._flagTeam == null) || [];
    for (const e of list) { e.team = this.team; e._flagTeam = this.team; }
  }
}
export const teamFlag = { id: 'team_flag', category: 'contraptions', label: 'Team Flag', tier: 0, tags: ['team', 'arena', 'brawl', 'allegiance', 'flag'], size: [1.2, 3.4, 1.2], scaleMode: 'none',
  description: 'Every enemy that starts within its radius joins this team (coloured rings). With War on, different teams fight each other (settings.hostility = teams).',
  props: { team: { type: 'select', label: 'Team', options: TEAM_OPTS, default: 'red' }, radius: { type: 'number', label: 'Radius', default: 8, min: 1, max: 40, step: 1 }, war: { type: 'bool', label: 'War (teams fight)', default: true } },
  colliders: () => [cyl(0.12, 3.2)],
  buildMesh: (part, kit) => {
    const c = teamColor(strP(part, 'team', 'red'));
    const g = kit.group(at(kit.cyl(0.4, 0.5, 0.2, 0x8d96a3, 12), 0, 0, 0), at(kit.cyl(0.06, 0.06, 3.2, 0xdfe6ee, 8), 0, 0.2, 0), at(kit.sphere(0.12, 0xffc61a), 0, 3.3, 0));
    const cloth = named(kit.group(), 'cloth'); cloth.position.set(0, 2.85, 0);
    cloth.add(at(kit.box(1.2, 0.75, 0.05, c), 0.62, -0.4, 0), at(kit.box(0.4, 0.4, 0.06, 0xffffff), 0.62, -0.22, 0, 0, 0, Math.PI / 4));
    g.add(cloth);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 24), kit.glow(c, { opacity: 0.7 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.castShadow = false; g.add(ring);
    return g;
  },
  create: (part, ctx) => new TeamFlag(part, ctx) };

class SpectatorBooth extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.mountable = true; this.isSpectatorBooth = true; this.protectsPlayer = true; this.riderPose = 'sit';
    this.alt = numP(part, 'height', 9); this.range = numP(part, 'range', 30); this.brawl = strP(part, 'brawl', 'auto');
    this.off = new THREE.Vector3(0, 2.2, 0); this.seatOffset = [0, 2.2, 0.2]; this.inp = null; this.rider = null; this.chair = this.object3D.getObjectByName('chair');
  }
  onMount(p) {
    this.rider = p; this.camT = 1.4;
    const cam = this.ctx.camera; if (cam) { this._camPrev = { pitch: cam.pitch, dist: cam.distTarget }; if ('distTarget' in cam) cam.distTarget = 15; }
    const T = this.ctx.teams;
    if (T && this.brawl !== 'off') {
      let m = this.brawl;
      if (m === 'auto') m = (T.patched || []).some((e) => e._flagTeam != null) ? 'teams' : 'ffa';
      if (T.mode === 'default') T.setMode(m);
    }
    toast(this.ctx, 'Spectating! Move to fly the camera chair. Jump to leave.');
    this.sfx('cheer');
  }
  onDismount(p) {
    const cam = this.ctx.camera; if (cam && this._camPrev) { if ('distTarget' in cam && Number.isFinite(this._camPrev.dist)) cam.distTarget = this._camPrev.dist; if (Number.isFinite(this._camPrev.pitch)) cam.pitch = Math.min(cam.pitch, this._camPrev.pitch); }
    this.rider = null; this.inp = null; this.off.set(0, 2.2, 0); if (p?.pos) p.pos.set(this.pos.x, this.pos.y + 2.6, this.pos.z + 1.2); }
  drive(input) { this.inp = input; }
  step(dt, ctx) {
    const o = this.off;
    if (this.rider) {
      const m = this.inp?.move || { x: 0, z: 0 };
      const cy = ctx.camera?.yaw ?? 0, fx = Math.sin(cy), fz = Math.cos(cy);
      const wx = -fz * (m.x || 0) + fx * (m.z || 0), wz = fx * (m.x || 0) + fz * (m.z || 0);
      // world-space offset -> local (booth yaw)
      const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
      o.x += (wx * c + wz * s) * 11 * dt; o.z += (-wx * s + wz * c) * 11 * dt;
      const l = Math.hypot(o.x, o.z); if (l > this.range) { o.x *= this.range / l; o.z *= this.range / l; }
      o.y += (this.alt - o.y) * Math.min(1, dt * 1.5);
      // tilt the camera down over the arena for the first moment (mouse look takes over afterwards)
      if (this.camT > 0) { this.camT -= dt; const cam = ctx.camera; if (cam && Number.isFinite(cam.pitch)) cam.pitch += (0.95 - cam.pitch) * Math.min(1, dt * 3); }
    } else { o.x *= Math.max(0, 1 - dt * 3); o.z *= Math.max(0, 1 - dt * 3); o.y += (2.2 - o.y) * Math.min(1, dt * 3); }
    this.seatOffset[0] = o.x; this.seatOffset[1] = o.y; this.seatOffset[2] = o.z + 0.2;
    if (this.chair) { this.chair.position.set(o.x, o.y - 0.45 + Math.sin(this.t * 2) * 0.05, o.z); this.chair.rotation.z = Math.sin(this.t * 1.3) * 0.04; }
  }
}
export const spectatorBooth = { id: 'arena_spectator_booth', category: 'contraptions', label: 'Arena Spectator Booth', tier: 1, tags: ['arena', 'spectator', 'camera', 'brawl', 'team'], size: [2.6, 3.2, 2.6], scaleMode: 'none',
  description: 'Hop in (action) to watch: the camera chair floats up and you fly it around while critters brawl (turns on hostility: teams if team flags exist, else free-for-all). Enemies ignore spectators.',
  props: { brawl: { type: 'select', label: 'Brawl mode', options: ['auto', 'teams', 'ffa', 'off'], default: 'auto' }, height: { type: 'number', label: 'Chair height', default: 9, min: 3, max: 30, step: 1 }, range: { type: 'number', label: 'Fly range', default: 30, min: 5, max: 80, step: 1 } },
  colliders: () => [box(2.4, 1.72, 2.4)],
  buildMesh: (part, kit) => {
    const g = kit.group(at(kit.roundedBox(2.4, 1.6, 2.4, 0.1, 0xe0453a), 0, 0, 0), at(kit.box(2.5, 0.12, 2.5, 0xffc61a), 0, 1.6, 0));
    for (let i = 0; i < 5; i++) g.add(at(kit.box(0.08, 0.5, 2.46, i % 2 ? 0xffffff : 0xe0453a), -1.0 + i * 0.5, 0.5, 0));
    const chair = named(kit.group(), 'chair'); chair.position.y = 1.75;
    chair.add(at(kit.roundedBox(0.9, 0.18, 0.8, 0.06, 0x4d8dff), 0, 0, 0), at(kit.roundedBox(0.9, 0.7, 0.14, 0.05, 0x4d8dff), 0, 0.15, -0.35));
    chair.add(at(kit.cyl(0.04, 0.04, 1.3, 0xdfe6ee, 6), 0.4, 0.1, -0.3), at(kit.cone(0.85, 0.35, 0xffc61a, 8), 0.4, 1.35, -0.3));
    chair.add(sh(at(kit.cyl(0.5, 0.3, 0.1, 0x39e6ff, 12, { emissive: 0x1a6a88 }), 0, -0.18, 0)));
    g.add(chair); return g;
  },
  create: (part, ctx) => new SpectatorBooth(part, ctx) };

// ================================================================== ELEMENTS
class ElemMech extends Mech {
  onHit(hit, ctx = this.ctx) { const el = elOf(ctx, hit); if (el) this.onElement(el, { from: hit.from, pos: hit.pos }, ctx); else this.onPhysical?.(hit, ctx); }
  onElement() {}
}
const SHRINE = { fire: { label: 'Fire Shrine', c: 0xff7a2a, p: 'fire' }, ice: { label: 'Frost Shrine', c: 0x9fe8ff, p: 'ice' }, shock: { label: 'Storm Shrine', c: 0xfff06a, p: 'shock' }, water: { label: 'Tide Shrine', c: 0x6fd0ff, p: 'bubble' } };
class Shrine extends ElemMech {
  constructor(part, ctx, el) { super(part, ctx); this.el = el; this.ch = strP(part, 'channel', ''); this.hold = numP(part, 'hold', 0); this.litT = 0; this.cd = 0; this.gem = this.object3D.getObjectByName('gem'); this.fxT = 0; }
  onContact(p, c, ctx) {
    if (c?.kind !== 'overlap' || this.cd > 0) return;
    this.cd = 1.5; const E = ctx.elements; if (!E) return;
    if (E.infused?.el === this.el) { E.infused.t = Math.max(E.infused.t, 20); return; }
    E.infuse(this.el, 20); this.sfx('cast', { pitch: 1.2 });
  }
  onElement(el, info, ctx) {
    if (el !== this.el) return;
    const fresh = this.litT <= 0; this.litT = this.hold > 0 ? this.hold : Infinity;
    if (fresh) { this.sfx('unlock'); this.burst('ring', this.world(0, 1.6, 0), { size: 1.4, color: SHRINE[this.el].c }); if (this.ch) ctx.signals?.set?.(this.ch, true); }
  }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    const lit = this.litT > 0;
    if (lit && this.litT !== Infinity) { this.litT -= dt; if (this.litT <= 0 && this.ch) ctx.signals?.set?.(this.ch, false); }
    if (this.gem) { this.gem.rotation.y += dt * (lit ? 3 : 1); this.gem.position.y = 1.55 + Math.sin(this.t * 2) * 0.08; }
    if ((this.fxT -= dt) <= 0) { this.fxT = lit ? 0.1 : 0.35; this.burst(SHRINE[this.el].p, this.world((Math.random() - 0.5) * 0.4, 1.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4), { count: 1, size: 0.5, speed: 0.8, color: SHRINE[this.el].c }); }
  }
}
export const shrines = Object.keys(SHRINE).map((el) => ({
  id: 'elem_shrine_' + el, category: 'contraptions', label: SHRINE[el].label, tier: 1, tags: ['element', el, 'shrine', 'infuse', 'magic'], size: [1.6, 2.2, 1.6], scaleMode: 'none',
  description: `Touch it: your attacks carry ${el} for 20 s (see the elements table). Hit it with ${el} to light it and switch its channel.`,
  props: { channel: { type: 'channel', label: 'Channel when lit', default: '' }, hold: { type: 'number', label: 'Stay lit (s, 0 = forever)', default: 0, min: 0, max: 60, step: 1 } },
  colliders: () => [cyl(0.55, 1.1), sensorCyl(1.0, 2.2)],
  buildMesh: (part, kit) => {
    const c = SHRINE[el].c;
    const g = kit.group(at(kit.cyl(0.75, 0.85, 0.3, 0xb9c2cf, 8), 0, 0, 0), at(kit.cyl(0.5, 0.6, 0.8, 0xdfe6ee, 8), 0, 0.3, 0), at(kit.cyl(0.65, 0.55, 0.12, c, 8), 0, 1.08, 0));
    const gem = named(kit.group(sh(at(new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), kit.mat(c, { emissive: c })), 0, 0, 0))), 'gem'); gem.position.y = 1.55; g.add(gem);
    return g;
  },
  create: (part, ctx) => new Shrine(part, ctx, el),
}));

class OilPuddle extends ElemMech {
  constructor(part, ctx) { super(part, ctx); this.material = 'oil'; this.flammable = true; this.burnT = 0; this.scorchT = 0; this.fxT = 0; this.hurtT = 0; this.oil = this.object3D.getObjectByName('oil'); this.r = 1 * Math.max(this.scale.x, this.scale.z); this.elemH = 0.1; }
  onElement(el, info, ctx) {
    if (el === 'fire') { if (this.scorchT <= 0 && this.burnT <= 0) { this.burnT = 7; this.sfx('fire', { volume: 0.9 }); this.burst('fire', this.world(0, 0.3, 0), { count: 20, speed: 4, size: 1.3 }); } }
    else if (el === 'water' && this.burnT > 0) { this.burst('fire', this.world(0, 0.5, 0), { count: 16, speed: 7 }); ctx.elements?.area(this.pos, 3.2, 'fire'); } // grease fire splatter
  }
  step(dt, ctx) {
    if (this.scorchT > 0) { this.scorchT -= dt; if (this.scorchT <= 0 && this.oil) { this.oil.visible = true; this.oil.scale.setScalar(1); } return; }
    if (this.burnT <= 0) return;
    this.burnT -= dt;
    if (this.burnT <= 0) { this.scorchT = numP(this.part, 'regrow', 14) || 1e9; if (this.oil) this.oil.visible = false; this.burst('smoke', this.world(0, 0.3, 0), { count: 10 }); return; }
    if ((this.fxT -= dt) <= 0) { this.fxT = 0.06; const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * this.r; this.burst('fire', _v.set(this.pos.x + Math.cos(a) * rr, this.pos.y + 0.15, this.pos.z + Math.sin(a) * rr).clone(), { count: 1, size: 1.1, speed: 2.2 }); }
    if ((this.hurtT -= dt) <= 0) {
      this.hurtT = 0.3;
      const p = ctx.player;
      if (p && !p.dead && p.pos && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < this.r + 0.2 && Math.abs(p.pos.y - this.pos.y) < 1.2) p.hurt?.(1, { from: p.pos.clone().setY(p.pos.y - 1), knockback: true, reason: 'fire' });
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.r + 0.5, (x) => x.isActor && !x.dead && !x.isProjectile && x !== p && Math.abs(x.pos.y - this.pos.y) < 1.2) || []) ctx.elements?.ignite(e, 4);
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.r + 1.6, (x) => x !== this && !x.isActor && x.flammable && typeof x.onElement === 'function') || []) e.onElement('fire', { spread: true }, ctx);
      ctx.elements?.area(this.pos, this.r + 0.8, 'fire');
    }
    if (this.oil) this.oil.scale.setScalar(Math.max(0.15, this.burnT / 7));
  }
}
export const oilPuddle = { id: 'elem_oil_puddle', category: 'obstacles', label: 'Oil Puddle', tier: 0, tags: ['element', 'fire', 'oil', 'flammable', 'puddle'], size: [2, 0.1, 2], scaleMode: 'xz',
  description: 'Flammable slick. Any fire (fire shots, burning critters, braziers, explosions) sets it ablaze for 7 s: burns whoever stands in it and spreads to nearby oil and wood. Water on burning oil splatters it!',
  props: { regrow: { type: 'number', label: 'Refills after (s, 0 = never)', default: 14, min: 0, max: 120, step: 1 } },
  buildMesh: (part, kit) => {
    const g = kit.group(at(kit.cyl(1, 1, 0.03, 0x3a2a3a, 28), 0, 0.005, 0));
    // Cut out the two highlights so their triangles never overlap the oil.
    const oil=named(kit.group(),'oil'),pool=new THREE.Shape();
    pool.absarc(0,0,.92,0,2*Math.PI,false);
    for(const [r,x,z,col,emissive] of [[.35,.3,-.2,0x6a4a8a,0x2a1a3a],[.18,-.35,.3,0x3a8a8a,0x103030]]){
      const hole=new THREE.Path();hole.absarc(x,-z,r,0,2*Math.PI,true);pool.holes.push(hole);
      const spot=new THREE.Mesh(new THREE.CircleGeometry(r,32).rotateX(-Math.PI/2),kit.mat(col,{emissive}));
      spot.position.set(x,.05,z);oil.add(kit.trim(spot,2));
    }
    const main=new THREE.Mesh(new THREE.ShapeGeometry(pool,16).rotateX(-Math.PI/2),kit.mat(0x1d1626));
    main.position.y=.05;oil.add(kit.trim(main,2));
    g.add(oil); g.traverse((m) => { if (m.isMesh) m.castShadow = false; }); return g;
  },
  create: (part, ctx) => new OilPuddle(part, ctx) };

// conductive pads: metal plates and wet floors share the electrify / chain logic
class Conductor extends ElemMech {
  constructor(part, ctx) { super(part, ctx); this.conductive = true; this.zapT = 0; this.fxT = 0; this.hurtT = 0; this.ch = strP(part, 'channel', ''); this.chOn = false; this.glowN = this.object3D.getObjectByName('glow'); this.elemH = 0.2; }
  electrify(info, ctx) {
    if (this.zapT > 0.5 || this.dry) return;
    this.zapT = 1.6; this.sfx('zap', { pitch: 0.9 + Math.random() * 0.2 });
    if (this.ch && !this.chOn) { this.chOn = true; ctx.signals?.set?.(this.ch, true); }
    // chain to touching conductors
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 2.4 * Math.max(this.scale.x, this.scale.z), (x) => x !== this && x.conductive && typeof x.onElement === 'function' && !(x.zapT > 0.5)) || []) { try { ctx.elements?._arc?.(this.pos.clone().setY(this.pos.y + 0.3), e.pos.clone().setY(e.pos.y + 0.3)); e.onElement('shock', { chain: true }, ctx); } catch (err) {} }
  }
  step(dt, ctx) {
    this.substep?.(dt, ctx);
    if (this.zapT <= 0) { if (this.chOn) { this.chOn = false; ctx.signals?.set?.(this.ch, false); } if (this.glowN) this.glowN.visible = false; return; }
    this.zapT -= dt;
    if (this.glowN) this.glowN.visible = Math.sin(this.t * 40) > -0.3;
    const hx = 1 * this.scale.x, hz = 1 * this.scale.z;
    if ((this.fxT -= dt) <= 0) { this.fxT = 0.05; this.burst('shock', _v.set(this.pos.x + (Math.random() - 0.5) * 2 * hx, this.pos.y + 0.25, this.pos.z + (Math.random() - 0.5) * 2 * hz).clone(), { count: 1, size: 0.7, speed: 2, color: 0xfff06a }); }
    if ((this.hurtT -= dt) <= 0) {
      this.hurtT = 0.25;
      if (playerOn(this, 1, 1, this.topY ?? 0.2)) { const p = ctx.player; p.hurt?.(1, { from: p.pos.clone().setY(p.pos.y - 1), knockback: true, reason: 'shock' }); }
      for (const e of actorsOn(this, 1, 1)) { if (e.isPal || e === ctx.player || e._zapCd > ctx.time) continue; e._zapCd = ctx.time + 0.8; try { e.onHit?.({ kind: 'shock', element: 'shock', damage: 1, knock: 1, _el: true }, ctx); if ('stopT' in e && !e.dead) e.stopT = Math.max(e.stopT || 0, 0.8); } catch (err) {} }
    }
  }
}
class MetalPlate extends Conductor {
  constructor(part, ctx) { super(part, ctx); this.material = 'metal'; this.heatT = 0; this.topY = 0.2; this.hotN = this.object3D.getObjectByName('hot'); }
  onElement(el, info, ctx) {
    if (el === 'shock') this.electrify(info, ctx);
    else if (el === 'fire') { this.heatT = 4; this.sfx('fire', { pitch: 0.7, volume: 0.5 }); }
    else if (el === 'water' || el === 'ice') { if (this.heatT > 0) { this.heatT = 0; this.burst('smoke', this.world(0, 0.4, 0), { count: 10, color: 0xeef6ff }); } }
  }
  substep(dt, ctx) {
    if (this.hotN) this.hotN.visible = this.heatT > 0;
    if (this.heatT <= 0) return;
    this.heatT -= dt;
    if (Math.random() < dt * 8) this.burst('ember', this.world((Math.random() - 0.5) * 1.6, 0.3, (Math.random() - 0.5) * 1.6), { count: 1 });
    for (const e of actorsOn(this, 1, 1)) if (!e.isPal && Math.random() < dt * 2) ctx.elements?.ignite(e, 3);
  }
}
export const metalPlate = { id: 'elem_metal_plate', category: 'land', label: 'Metal Plate', tier: 0, tags: ['element', 'shock', 'metal', 'conductive', 'plate', 'switch'], size: [2, 0.2, 2], scaleMode: 'xz',
  description: 'Conductive floor panel. Shock it (or anything on it) and it electrifies for 1.6 s: zaps whoever stands on it, arcs to touching plates and wet floors, and pulses its channel (a shock switch). Fire heats it.',
  props: { channel: { type: 'channel', label: 'Channel while charged', default: '' } },
  colliders: () => [box(2, 0.2, 2)],
  buildMesh: (part, kit) => {
    const g = kit.group(kit.box(2, 0.2, 2, 0x9aa6b5));
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) g.add(at(kit.cyl(0.06, 0.06, 0.04, 0x5d6673, 8), x, 0.2, z));
    g.add(at(kit.box(1.6, 0.02, 0.08, 0xfff06a), 0, 0.2, 0, Math.PI / 4), at(kit.box(1.6, 0.02, 0.08, 0xfff06a), 0, 0.2, 0, -Math.PI / 4));
    const glow = named(sh(at(kit.box(2.04, 0.03, 2.04, 0xfff06a, { emissive: 0xfff06a, transparent: true, opacity: 0.55 }), 0, 0.2, 0)), 'glow'); glow.visible = false; g.add(glow);
    const hot = named(sh(at(kit.box(2.02, 0.025, 2.02, 0xff5a1f, { emissive: 0xff3a00, transparent: true, opacity: 0.5 }), 0, 0.2, 0)), 'hot'); hot.visible = false; g.add(hot);
    return g;
  },
  create: (part, ctx) => new MetalPlate(part, ctx) };

class WetFloor extends Conductor {
  constructor(part, ctx) {
    super(part, ctx); this.material = 'water'; this.topY = 0.06; this.iceT = 0; this.dryT = 0; this.soakT = 0;
    this.water = this.object3D.getObjectByName('water'); this.ice = this.object3D.getObjectByName('ice');
    this.setColEnabled(1, false);
  }
  get dry() { return this.dryT > 0; }
  onElement(el, info, ctx) {
    if (el === 'shock') { if (this.iceT <= 0) this.electrify(info, ctx); }
    else if (el === 'ice') { if (this.dryT <= 0) { const fresh = this.iceT <= 0; this.iceT = 12; if (fresh) { this.sfx('freeze'); this.burst('ice', this.world(0, 0.2, 0), { count: 16 }); this.setColEnabled(0, false); this.setColEnabled(1, true); } } }
    else if (el === 'fire') { if (this.iceT > 0) this.thaw(); else if (this.dryT <= 0) { this.dryT = 12; this.burst('smoke', this.world(0, 0.3, 0), { count: 14, color: 0xeef6ff }); this.sfx('fire', { pitch: 1.8, volume: 0.5 }); } }
    else if (el === 'water') { this.dryT = 0; }
  }
  thaw() { this.iceT = 0; this.setColEnabled(1, false); this.setColEnabled(0, true); this.burst('splash', this.world(0, 0.2, 0), { count: 10 }); this.sfx('splash', { pitch: 1.3 }); }
  substep(dt, ctx) {
    if (this.iceT > 0) { this.iceT -= dt; if (this.iceT <= 0) this.thaw(); }
    if (this.dryT > 0) this.dryT -= dt;
    if (this.water) this.water.visible = this.iceT <= 0 && this.dryT <= 0;
    if (this.ice) this.ice.visible = this.iceT > 0;
    if (this.iceT <= 0 && this.dryT <= 0 && (this.soakT -= dt) <= 0) { this.soakT = 0.4; for (const e of actorsOn(this, 1, 1, 0.1)) if (!e.isPal && !(e._es?.wet > 2)) ctx.elements?.soak(e, 4); }
  }
}
export const wetFloor = { id: 'elem_wet_floor', category: 'land', label: 'Wet Floor', tier: 0, tags: ['element', 'water', 'wet', 'conductive', 'ice', 'puddle'], size: [2, 0.06, 2], scaleMode: 'xz',
  description: 'Shallow water: soaks critters walking through (wet things conduct shock and freeze solid). Shock it to electrify it, ice turns it into a slippery rink for 12 s, fire steams it dry.',
  props: { channel: { type: 'channel', label: 'Channel while charged', default: '' } },
  colliders: () => [box(2, 0.06, 2), box(2, 0.1, 2, [0, 0, 0], { ice: true })],
  buildMesh: (part, kit) => {
    const g = kit.group();
    g.add(named(sh(at(kit.box(2, 0.05, 2, 0x4fb8ff, { transparent: true, opacity: 0.6, emissive: 0x0a3050 }), 0, 0.005, 0)), 'water'));
    const ice = named(sh(at(kit.box(2, 0.1, 2, 0xd6f3ff, { transparent: true, opacity: 0.85, emissive: 0x3a6a8a }), 0, 0, 0)), 'ice'); ice.visible = false; g.add(ice);
    const glow = named(sh(at(kit.box(2.02, 0.07, 2.02, 0xfff06a, { emissive: 0xfff06a, transparent: true, opacity: 0.45 }), 0, 0, 0)), 'glow'); glow.visible = false; g.add(glow);
    for (let i = 0; i < 3; i++) g.add(sh(at(kit.cyl(0.25 + i * 0.1, 0.25 + i * 0.1, 0.055, 0xbfeaff, 16, { transparent: true, opacity: 0.5 }), Math.sin(i * 2.3) * 0.5, 0.008, Math.cos(i * 2.3) * 0.5)));
    return g;
  },
  create: (part, ctx) => new WetFloor(part, ctx) };

class Brazier extends ElemMech {
  constructor(part, ctx) { super(part, ctx); this.lit = boolP(part, 'lit', false); this.ch = strP(part, 'channel', ''); this.fxT = 0; this.spT = 0; this.coals = this.object3D.getObjectByName('coals'); this.flammable = false; this.elemH = 1.2; this._sync(ctx, true); }
  _sync(ctx, quiet) { if (this.coals) this.coals.material = this.ctx.kit.mat(this.lit ? 0xff6a10 : 0x3a3a46, this.lit ? { emissive: 0xff4a00 } : undefined); if (this.ch) ctx.signals?.set?.(this.ch, this.lit); if (!quiet) this.sfx(this.lit ? 'fire' : 'splash', { pitch: this.lit ? 1 : 1.5 }); }
  onElement(el, info, ctx) {
    if (el === 'fire' && !this.lit) { this.lit = true; this._sync(ctx); this.burst('fire', this.world(0, 1.3, 0), { count: 14, speed: 3 }); }
    else if ((el === 'water' || el === 'ice') && this.lit) { this.lit = false; this._sync(ctx); this.burst('smoke', this.world(0, 1.3, 0), { count: 12 }); }
  }
  onSignal() {}
  step(dt, ctx) {
    if (!this.lit) return;
    if ((this.fxT -= dt) <= 0) { this.fxT = 0.07; this.burst('fire', this.world((Math.random() - 0.5) * 0.4, 1.25, (Math.random() - 0.5) * 0.4), { count: 1, size: 0.9, speed: 2 }); if (Math.random() < 0.3) this.burst('ember', this.world(0, 1.6, 0), { count: 1, speed: 3 }); }
    if ((this.spT -= dt) <= 0) {
      this.spT = 0.5;
      // lights torches-in-reach: burning things / infused fire; anything flammable touching the bowl catches
      for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 1.1, 0), 1.3, (x) => x !== this && x.alive !== false && !x.isProjectile && x !== ctx.player && !x.isPal) || []) { if (typeof e.onElement === 'function') e.onElement('fire', { spread: true }, ctx); else if (e.isActor && !e.dead) ctx.elements?.ignite(e, 3); }
      const p = ctx.player; if (p?.pos && !p.dead && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 0.9 && Math.abs(p.pos.y - (this.pos.y + 1.2)) < 0.6) p.hurt?.(1, { from: this.pos.clone(), knockback: true, reason: 'fire' });
    }
  }
}
export const brazier = { id: 'elem_brazier', category: 'contraptions', label: 'Brazier', tier: 0, tags: ['element', 'fire', 'torch', 'brazier', 'puzzle', 'switch'], size: [1.2, 1.6, 1.2], scaleMode: 'none',
  description: 'Fire bowl. Light it with any fire (fire shots, burning critters, fire infusion); water or ice puts it out. Its channel follows lit / unlit: a torch puzzle in one part. Things touching the flames catch fire.',
  props: { lit: { type: 'bool', label: 'Starts lit', default: false }, channel: { type: 'channel', label: 'Channel while lit', default: '' } },
  colliders: () => [cyl(0.45, 1.25)],
  buildMesh: (part, kit) => {
    const g = kit.group(at(kit.cyl(0.4, 0.5, 0.15, 0x5d6673, 10), 0, 0, 0), at(kit.cyl(0.1, 0.14, 0.9, 0x5d6673, 8), 0, 0.15, 0), at(kit.cyl(0.55, 0.3, 0.3, 0x444455, 12), 0, 0.95, 0));
    g.add(named(at(kit.blob(0.38, 0x3a3a46, undefined, 1, 0.35, 1), 0, 1.15, 0), 'coals'));
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; g.add(at(kit.box(0.06, 0.25, 0.06, 0xffc61a), Math.sin(a) * 0.5, 1.05, Math.cos(a) * 0.5, a)); }
    return g;
  },
  create: (part, ctx) => new Brazier(part, ctx) };

class TinderCrate extends ElemMech {
  constructor(part, ctx) { super(part, ctx); this.material = 'wood'; this.flammable = true; this.burnT = 0; this.fxT = 0; this.spT = 0; this.broken = false; this.elemH = 1; }
  onElement(el, info, ctx) { if (el === 'fire' && this.burnT <= 0 && !this.broken && !this._lit) { this._lit = true; this.burnT = 3; this.sfx('fire'); } else if ((el === 'water' || el === 'ice') && this.burnT > 0) { this.burnT = 0; this._lit = false; this.burst('smoke', this.world(0, 0.6, 0), { count: 10 }); } }
  onPhysical(hit) { if (hit && hit.kind !== 'water') this.smash(); }
  smash() {
    if (this.broken) return; this.broken = true; const ctx = this.ctx;
    this.burst('debris', this.world(0, 0.5, 0), { count: 14, color: 0xb57a43 }); this.burst('poof', this.world(0, 0.5, 0), { count: 8 }); this.sfx('break');
    const drop = strP(this.part, 'drop', 'coin'); if (drop !== 'none') ctx.spawn?.(drop, { pos: [this.pos.x, this.pos.y + 0.4, this.pos.z], props: drop === 'coin' ? { pop: true, autoCollect: true } : {} });
    this.destroy();
  }
  step(dt, ctx) {
    if (this.burnT <= 0) return;
    this.burnT -= dt;
    if (this.burnT <= 0) { this.smash(); return; }
    if ((this.fxT -= dt) <= 0) { this.fxT = 0.08; this.burst('fire', this.world((Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8), { count: 1, size: 1, speed: 2 }); }
    if ((this.spT -= dt) <= 0) { this.spT = 0.5; ctx.elements?.area(this.pos, 1.9, 'fire'); for (const e of ctx.world?.entitiesInRadius?.(this.pos, 1.6, (x) => x.isActor && !x.dead && !x.isProjectile && !x.isPal && x !== ctx.player) || []) ctx.elements?.ignite(e, 3); }
    if (this.burnT <= 0) this.smash();
  }
}
export const tinderCrate = { id: 'elem_tinder_crate', category: 'obstacles', label: 'Tinder Crate', tier: 0, tags: ['element', 'fire', 'wood', 'crate', 'breakable', 'flammable'], size: [1, 1, 1], scaleMode: 'none',
  description: 'Dry wooden crate: any hit smashes it; fire makes it burn for 3 s (spreading to neighbours: line them up for a chain reaction) before it collapses. Drops a coin.',
  props: { drop: { type: 'text', label: 'Drop (part type or none)', default: 'coin' } },
  colliders: () => [box(1, 1, 1)],
  buildMesh: (part, kit) => {
    const g = kit.group(kit.box(1, 1, 1, 0xd9a35a));
    for (const y of [0.05, 0.91]) g.add(at(kit.box(1.04, 0.1, 1.04, 0x8a5a2e), 0, y, 0));
    for (const z of [0.51, -0.51]) g.add(at(kit.box(0.1, 1.2, 0.04, 0x8a5a2e), 0, -0.1, z, 0, 0, Math.PI / 4));
    g.add(at(kit.box(0.5, 0.18, 0.02, 0xff4d4d), 0, 0.42, 0.51));
    return g;
  },
  create: (part, ctx) => new TinderCrate(part, ctx) };

export default [bugNet, ...treats, palCritter, palHouse, digSpot, hidingBarrel, bushHideout, leafHideout, alarmBell, sentryTower, lanternGuard, teamFlag, spectatorBooth, ...shrines, oilPuddle, metalPlate, wetFloor, brazier, tinderCrate].filter(Boolean);
