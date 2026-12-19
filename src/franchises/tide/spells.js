// tide spells (defineSpell) + the hidden `tide_fx` effect entity they spawn (float bubble, maelstrom, kraken's grasp,
// tidal wave, fog bank). Effects are short-lived entities so spells stay one call each.
import * as THREE from 'three';
import { defineSpell } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { liveSet } from '../../parts/mech_util.js';
import { T, C, ball, tentacleSeg } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const spawnFx = (ctx, pos, props) => { try { return ctx.spawn?.('tide_fx', { pos: [pos.x, pos.y, pos.z], props }); } catch (e) { console.error(e); return null; } };
const enemiesNear = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile && !e.isBoss) || [];
const aimPoint = (p, aim, maxD = 10) => {
  if (aim?.entity?.pos) return aim.entity.pos.clone();
  const d = aim?.point ? Math.min(maxD, aim.point.distanceTo(p.pos)) : maxD * 0.7;
  return new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * d, p.pos.y, p.pos.z + Math.cos(p.yaw) * d);
};

// ============================================================ effect entity
class TideFx extends Entity {
  constructor(part, ctx) {
    super(part, ctx); const pr = part.props || {};
    this.kind = pr.kind || 'float'; this.level = pr.level || 1; this.t = 0; this.dur = pr.dur ?? 4; this.tick = 0;
    this.dir = new THREE.Vector3(Math.sin(pr.yaw || 0), 0, Math.cos(pr.yaw || 0)); this.hitSet = new Set(); this.target = null;
    if (this.kind === 'grasp') { const list = enemiesNear(ctx, this.pos, 3.5); this.target = list.sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0] || null; this.dur = 2.2 + this.level * 0.6; }
    this.tent = this.object3D.getObjectByName('tent');
  }
  update(dt, ctx) {
    this.t += dt; const k = this.t / this.dur; const p = ctx.player;
    const o = this.object3D;
    if (this.kind === 'float') {
      if (p && !p.dead) { this.pos.set(p.pos.x, p.pos.y, p.pos.z); p.addExternalVelocity?.(_v.set(0, 4.5, 0)); }
      o.scale.setScalar(Math.min(1, this.t * 6) * (1 + Math.sin(this.t * 8) * 0.04));
      if ((this.tick -= dt) <= 0) { this.tick = 0.25; fx(ctx, 'bubble', _w.copy(this.pos).setY(this.pos.y + 0.4), { count: 2, color: 0xbff8ff }); }
    } else if (this.kind === 'maelstrom') {
      o.rotation.y -= dt * 6; o.scale.setScalar(Math.min(1, this.t * 3) * (k > 0.85 ? Math.max(0.01, (1 - k) / 0.15) : 1));
      const R = 6 + this.level;
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, R, (e) => (e.isEnemy || e.isProp) && !e.dead && !e.dying && !e.isBoss && !e.isProjectile) || []) {
        _v.set(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z); const d = _v.length(); if (d < 0.01) continue; _v.divideScalar(d);
        const pull = 7 * (1 - d / R) + 2; const b = e.body; if (!b) continue;
        b.vel.x = _v.x * pull + -_v.z * pull * 0.8; b.vel.z = _v.z * pull + _v.x * pull * 0.8; if (b.vel.y < 2 && d < 2) b.vel.y = 3;
      }
      if ((this.tick -= dt) <= 0) { this.tick = 0.8; for (const e of enemiesNear(ctx, this.pos, 1.8)) { try { e.onHit?.({ kind: 'water', damage: this.level, from: p, dir: _v.set(0, 1, 0).clone(), pos: this.pos.clone() }, ctx); } catch (err) {} } fx(ctx, 'splash', _w.copy(this.pos).setY(this.pos.y + 0.5), { count: 10 }); }
    } else if (this.kind === 'grasp') {
      const e = this.target; const tn = this.tent;
      if (tn) { tn.scale.setScalar(Math.min(1, this.t * 4)); tn.rotation.y += dt * 2; const nodes = tn.userData.nodes || []; nodes.forEach((n, i) => { n.rotation.z = Math.sin(this.t * 4 + i) * 0.2; }); }
      if (e && !e.dead && !e.dying) {
        e.noPhysics = true; e.body?.vel?.set(0, 0, 0); e.pos.set(this.pos.x, this.pos.y + 1.4 + Math.sin(this.t * 5) * 0.2, this.pos.z); e.yaw += dt * 3;
        if (this.t >= this.dur - 0.05 && !this.slammed) { this.slammed = true; e.noPhysics = false; e.pos.y = this.pos.y + 0.2; fx(ctx, 'splash', this.pos.clone(), { count: 18 }); sfx(ctx, 'pound', this.pos); try { e.onHit?.({ kind: 'blunt', damage: 1 + this.level, knock: 6, from: p, dir: this.dir.clone(), pos: this.pos.clone() }, ctx); } catch (err) {} }
      }
    } else if (this.kind === 'wave') {
      const sp = 11; this.pos.addScaledVector(this.dir, sp * dt); o.rotation.y = Math.atan2(this.dir.x, this.dir.z);
      o.scale.set(1 + this.level * 0.3, Math.min(1, this.t * 5) * (k > 0.7 ? Math.max(0.01, (1 - k) / 0.3) : 1), 1);
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, 2.6 + this.level * 0.4, (e) => (e.isEnemy || e.isProp) && !e.dead && !e.dying && !e.isProjectile) || []) {
        if (e.body) { e.body.vel.x = this.dir.x * 12; e.body.vel.z = this.dir.z * 12; e.body.vel.y = Math.max(e.body.vel.y, 5); e.body.grounded = false; }
        if (!this.hitSet.has(e) && e.isEnemy) { this.hitSet.add(e); try { e.onHit?.({ kind: 'water', damage: this.level, knock: 10, element: 'water', from: p, dir: this.dir.clone(), pos: this.pos.clone() }, ctx); } catch (err) {} }
      }
      if ((this.tick -= dt) <= 0) { this.tick = 0.1; fx(ctx, 'splash', _w.copy(this.pos).setY(this.pos.y + 0.6), { count: 4 }); }
    } else if (this.kind === 'fog') {
      if (p) this.pos.lerp(_w.set(p.pos.x, p.pos.y, p.pos.z), Math.min(1, dt * 2));
      o.rotation.y += dt * 0.4; o.scale.setScalar(Math.min(1, this.t * 2) * (k > 0.85 ? Math.max(0.01, (1 - k) / 0.15) : 1));
      for (const e of enemiesNear(ctx, this.pos, 7 + this.level * 2)) e.fogT = 0.3;
    }
    this.setPose(this.pos, this.yaw);
    if (this.t >= this.dur) this.destroy();
  }
}

function fxMesh(part, kit) {
  const k = part.props?.kind || 'float'; const F = T(kit); const g = kit.group();
  if (k === 'float') { const b = ball(kit, 1.0, 0xbff8ff, { transparent: true, opacity: 0.28, emissive: 0x1fa6a8 }); b.position.y = 0.85; b.castShadow = false; g.add(b); const sh = ball(kit, 0.18, 0xffffff, { transparent: true, opacity: 0.6 }); sh.position.set(0.45, 1.4, 0.55); g.add(sh); }
  else if (k === 'maelstrom') { for (let i = 0; i < 4; i++) { const r = kit.torus(1.2 + i * 1.1, 0.12 + i * 0.03, 0x7ff5e8, { transparent: true, opacity: 0.55 - i * 0.1, emissive: 0x1fa6a8 }); r.geometry.translate(0, -(1.2 + i * 1.1) - 0.12, 0); r.rotation.x = Math.PI / 2; r.position.y = 0.1 + (3 - i) * 0.12; r.castShadow = false; g.add(r); } const c = kit.cone(1, 1.2, 0x0d5f73, 16, { transparent: true, opacity: 0.6 }); c.rotation.x = Math.PI; c.position.y = 1.2; g.add(c); }
  else if (k === 'grasp') { const t = tentacleSeg(kit, 2.4, 0.32, C.purple, 6); t.name = 'tent'; t.position.set(0.6, 0, 0); g.add(t); const sp = kit.blob(0.9, 0x7ff5e8, { transparent: true, opacity: 0.5 }, 1, 0.15, 1); g.add(sp); }
  else if (k === 'wave') { const w = kit.blob(1.6, 0x4fd6d0, { transparent: true, opacity: 0.75, emissive: 0x0d5f73 }, 1.6, 1.1, 0.5); g.add(w); const foam = kit.blob(1.3, C.foam, undefined, 1.8, 0.3, 0.5); foam.position.set(0, 1.9, 0.2); g.add(foam); }
  else if (k === 'fog') { for (let i = 0; i < 9; i++) { const a = i * 0.7; const c = kit.blob(1.2 + (i % 3) * 0.3, 0xe6f3f2, { transparent: true, opacity: 0.45 }, 1.3, 0.6, 1.3); c.position.set(Math.cos(a) * (2 + (i % 4)), 0.2 + (i % 2) * 0.6, Math.sin(a) * (2 + (i % 4))); c.castShadow = false; g.add(c); } }
  return g;
}
export const fxPart = { id: 'tide_fx', category: 'items', label: 'Tide FX', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, buildMesh: fxMesh, create: (part, ctx) => new TideFx(part, ctx) };

// ============================================================ spells
// Wave 4: each spell declares its school / card type / aspects (+ rider) itself (the W3 SPELL_META placements, owned here now)
const DECL = {
  tide_water_jet: 'tide|bolt|water|puddleShot', tide_tidal_wave: 'tide|zone|water', tide_bubble_float: 'tide|move|water,gravity', tide_maelstrom: 'tide|zone|water,wind',
  tide_krakens_grasp: 'tide|charm|water', tide_fog_bank: 'tide|zone|water,shadow', tide_lunar_pull: 'clockwork|trick|gravity,water', tide_summon_wave_rider: 'tide|summon|water,summon',
};
const declared = (id) => { const r = DECL[id]; if (!r) return {}; const [school, type, asp, rider] = r.split('|'); return { school, type, aspects: asp.split(','), ...(rider ? { rider } : {}) }; };
const S = (spec) => defineSpell({ franchise: 'tide', ...declared(spec.id), ...spec });
export const waterJet = S({ id: 'tide_water_jet', label: 'Water Jet', color: 0x7ff5e8, glyph: '~', mana: 14, cooldown: 0.45, tier: 0, tags: ['water', 'push'], description: 'Blast a piercing jet of seawater (more jets per level)',
  cast: (p, ctx, aim, lvl) => { const n = lvl; const base = aim?.entity ? Math.atan2(aim.entity.pos.x - p.pos.x, aim.entity.pos.z - p.pos.z) : p.yaw; const from = new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z);
    for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * 0.16; ctx.combat?.fire('tide_water_jet', { from, dir: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), owner: p }); }
    fx(ctx, 'splash', from, { count: 8 }); sfx(ctx, 'splash', from); return true; } });
export const tidalWave = S({ id: 'tide_tidal_wave', label: 'Tidal Wave', color: 0x4fd6d0, glyph: 'W', mana: 40, cooldown: 4, tier: 1, tags: ['water', 'wave', 'push'], description: 'Roll a wave forward that sweeps foes and props away',
  cast: (p, ctx, aim, lvl) => { const pos = new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * 1.5, p.pos.y, p.pos.z + Math.cos(p.yaw) * 1.5); sfx(ctx, 'whoosh', pos); return !!spawnFx(ctx, pos, { kind: 'wave', level: lvl, yaw: p.yaw, dur: 1.2 }); } });
export const bubbleFloat = S({ id: 'tide_bubble_float', label: 'Bubble Float', color: 0xbff8ff, glyph: 'o', mana: 25, cooldown: 3, tier: 0, tags: ['float', 'fly', 'bubble'], description: 'Wrap yourself in a bubble and drift upward',
  cast: (p, ctx, aim, lvl) => !!spawnFx(ctx, p.pos, { kind: 'float', level: lvl, dur: 2 + lvl }) });
export const maelstrom = S({ id: 'tide_maelstrom', label: 'Maelstrom', color: 0x1fa6a8, glyph: '@', mana: 45, cooldown: 6, tier: 2, tags: ['vortex', 'pull', 'whirlpool'], description: 'Open a whirlpool that drags foes and props into its spin',
  cast: (p, ctx, aim, lvl) => { const pt = aimPoint(p, aim, 9); sfx(ctx, 'splash', pt); return !!spawnFx(ctx, pt, { kind: 'maelstrom', level: lvl, dur: 4 + lvl }); } });
export const krakensGrasp = S({ id: 'tide_krakens_grasp', label: "Kraken's Grasp", color: 0x8a5ad6, glyph: 'K', mana: 35, cooldown: 5, tier: 2, tags: ['tentacle', 'hold', 'grab'], description: 'A tentacle bursts up, holds the nearest foe, then slams it',
  cast: (p, ctx, aim) => {
    let target = aim?.entity && aim.entity.isEnemy && !aim.entity.isBoss ? aim.entity : null;
    if (!target) { let best = 14; for (const e of enemiesNear(ctx, p.pos, 14)) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; const d = Math.hypot(dx, dz); if (d < best && (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) > -0.5) { best = d; target = e; } } }
    if (!target) { try { ctx.game?.toast?.('No foe in reach'); } catch (e) {} return false; }
    fx(ctx, 'splash', target.pos.clone(), { count: 14 }); return !!spawnFx(ctx, target.pos, { kind: 'grasp', level: 2 });
  } });
export const fogBank = S({ id: 'tide_fog_bank', label: 'Fog Bank', color: 0xe6f3f2, glyph: 'F', mana: 30, cooldown: 8, tier: 1, tags: ['stealth', 'fog', 'hide'], description: 'Roll in sea fog: nearby foes lose track of you',
  cast: (p, ctx, aim, lvl) => !!spawnFx(ctx, p.pos, { kind: 'fog', level: lvl, dur: 5 + lvl * 2 }) });
export const lunarPull = S({ id: 'tide_lunar_pull', label: 'Lunar Pull', color: 0xd8e4ff, glyph: 'C', mana: 30, cooldown: 3, tier: 1, tags: ['tide', 'moon', 'water'], description: 'Tug the moon: nearby Tide Risers swap between high and low tide',
  cast: (p, ctx) => { let n = 0; for (const r of liveSet(ctx, 'tide_riser')) if (r.pos.distanceTo(p.pos) < 60) { r.forceFlip?.(); n++; }
    if (!n) { try { ctx.game?.toast?.('No tide to pull here'); } catch (e) {} return false; }
    fx(ctx, 'magic', new THREE.Vector3(p.pos.x, p.pos.y + 2.5, p.pos.z), { count: 20, color: 0xd8e4ff }); return true; } });
export const summonRider = S({ id: 'tide_summon_wave_rider', label: 'Summon Wave Rider', color: 0x39d0ff, glyph: 'R', mana: 50, cooldown: 12, tier: 3, tags: ['mount', 'surf', 'board'], description: 'Conjure a surfboard of living water and hop on',
  cast: (p, ctx) => { if (p.mounted) return false; let e = null; try { const prev = ctx.world?._tideRider; if (prev && prev.alive !== false && p.mounted !== prev) ctx.despawn?.(prev); } catch (err) {} try { e = ctx.spawn?.('tide_wave_rider', { pos: [p.pos.x, p.pos.y + 0.1, p.pos.z], yaw: (p.yaw * 180) / Math.PI, props: {} }); } catch (err) { console.error(err); }
    if (!e) return false; try { if (ctx.world) ctx.world._tideRider = e; } catch (err) {} fx(ctx, 'splash', p.pos.clone(), { count: 20 }); try { p.mount?.(e); } catch (err) {} return true; } });

export const SPELLS = [waterJet, tidalWave, bubbleFloat, maelstrom, krakensGrasp, fogBank, lunarPull, summonRider];
