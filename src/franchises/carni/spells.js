// carni spells (defineSpell) + the hidden `carni_fx` effect entity (spotlight beam, bouncy tent).
// Spotlight (stuns everything inside the beam), Encore (repeat your last cast for free), Sawdust Step (dash that trips foes),
// Master Key (winds every wind-up key around you), Calliope Chord (music shockwave), Big Top Tent (bouncy tent pad).
import * as THREE from 'three';
import { defineSpell, getSpell } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { K, C, FR, ball, coneC, stripeCone, bulb, bulbRow } from './models.js';
import { windAround, toast } from './windup.js';

const _v = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const enemiesNear = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile && e.team !== 'player') || [];
const aimPoint = (p, aim, maxD = 12) => {
  if (aim?.entity?.pos) return aim.entity.pos.clone();
  const d = aim?.point ? Math.min(maxD, aim.point.distanceTo(p.pos)) : maxD * 0.6;
  return new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * d, p.pos.y, p.pos.z + Math.cos(p.yaw) * d);
};
const ground = (ctx, at) => { const g = ctx.world?.groundAt?.(at.x, at.z, at.y + 4, 20); if (g) at.y = g.y; return at; };

// ============================================================ effect entity
class CarniFx extends Entity {
  constructor(part, ctx) {
    super(part, ctx); const pr = part.props || {}; this.kind = pr.kind || 'spot'; this.level = pr.level || 1; this.t = 0; this.dur = pr.dur ?? 4; this.tick = 0; this.cd = 0;
    this.beam = this.object3D.getObjectByName('beam'); this.tent = this.object3D.getObjectByName('tent');
    if (this.beam) this.beam.visible = this.kind === 'spot'; if (this.tent) this.tent.visible = this.kind === 'tent';
    this.R = this.kind === 'spot' ? 2.6 + this.level * 0.6 : 1.6;
    if (this.beam) this.beam.scale.set(this.R / 3, 1, this.R / 3);
  }
  update(dt, ctx) {
    this.t += dt; const p = ctx.player; const grow = Math.min(1, this.t * 5) * (this.t > this.dur - 0.3 ? Math.max(0, (this.dur - this.t) / 0.3) : 1);
    if (this.kind === 'spot') {
      if (this.beam) { this.beam.scale.y = grow; this.beam.rotation.y += dt * 0.5; }
      if ((this.tick -= dt) <= 0) { this.tick = 0.2; for (const e of enemiesNear(ctx, this.pos, this.R)) { if (Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) > this.R) continue; if (!e.isBoss) { e.stopT = Math.max(e.stopT || 0, 0.35); e.alertT = 0; } else if (this.t < 0.25) { try { e.onHit?.({ kind: 'magic', damage: 1, from: p, dir: new THREE.Vector3(0, -1, 0) }, ctx); } catch (er) {} } if (Math.random() < 0.3) fx(ctx, 'star', e.center ? e.center() : e.pos.clone(), { count: 2, color: C.bulb }); } }
    } else if (this.kind === 'tent') {
      if (this.tent) this.tent.scale.setScalar(grow);
      if (this.cd > 0) this.cd -= dt;
      if (p && !p.dead && this.cd <= 0) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const top = this.pos.y + 1.3; if (Math.hypot(dx, dz) < 1.8 && p.pos.y < top + 0.3 && p.pos.y > top - 0.9 && (p.vel?.y ?? 0) <= 0.5) { this.cd = 0.3; try { p.bounce(22 + this.level * 3); } catch (e) {} sfx(ctx, 'spring', this.pos, { pitch: 1.2 }); fx(ctx, 'confetti', _v.set(this.pos.x, top, this.pos.z), { count: 10 }); if (this.tent) this.tent.scale.y = 0.6; } }
    }
    if (this.t >= this.dur) this.destroy();
  }
}
function fxMesh(part, kit) {
  const F = K(kit); const g = kit.group();
  const beam = kit.group(); beam.name = 'beam'; g.add(beam);
  const cone = kit.cyl(0.4, 3, 12, kit.mat(C.bulb, { transparent: true, opacity: 0.22, emissive: C.bulb, emissiveIntensity: 0.6, depthWrite: false }), 24); cone.castShadow = false; beam.add(cone);
  const pool = kit.cyl(3, 3, 0.03, kit.mat(C.bulb, { transparent: true, opacity: 0.45, emissive: C.bulb, emissiveIntensity: 0.9 }), 28); pool.castShadow = false; pool.position.y = 0.04; beam.add(pool);
  const lamp = kit.cyl(0.5, 0.35, 0.6, F.m('ink'), 12); lamp.position.y = 12; beam.add(lamp);
  const tent = kit.group(); tent.name = 'tent'; g.add(tent); const t = stripeCone(kit, 1.9, 1.3, 10, 'crimson', 'cream'); tent.add(t); const flag = coneC(kit, 0.12, 0.3, F.m('bulb'), 3); flag.rotation.z = -Math.PI / 2; flag.position.set(0.15, 1.45, 0); tent.add(flag); const br = bulbRow(kit, 3.4, 8, 'bulb', 'crimson', 0.06); br.position.y = 0.1; tent.add(br);
  return g;
}
export const fxPart = { id: 'carni_fx', category: 'items', label: 'Carnival FX', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, buildMesh: fxMesh, create: (part, ctx) => new CarniFx(part, ctx) };
const spawnFx = (ctx, pos, props) => { try { return ctx.spawn?.('carni_fx', { pos: [pos.x, pos.y, pos.z], props }); } catch (e) { console.error(e); return null; } };

// ============================================================ spells
const SP = (spec) => defineSpell({ franchise: FR, ...spec });
export const spotlight = SP({ id: 'carni_spotlight', school: 'dawn', type: 'zone', aspects: ['light'], label: 'Spotlight', color: C.bulb, glyph: 'S', mana: 35, cooldown: 6, tier: 1, tags: ['stun', 'light', 'area', 'spotlight'], description: 'A blazing circus spotlight drops where you aim: everything inside the beam freezes, stage-struck (bigger and longer per level)',
  cast: (p, ctx, aim, lvl) => { const at = ground(ctx, aimPoint(p, aim, 14)); spawnFx(ctx, at, { kind: 'spot', level: lvl, dur: 2.5 + lvl }); sfx(ctx, 'switch', at, { pitch: 0.6 }); sfx(ctx, 'cheer', at, { pitch: 1.2, volume: 0.5 }); fx(ctx, 'sparkle', at, { count: 20, color: C.bulb }); return true; } });
export const encore = SP({ id: 'carni_encore', school: 'clockwork', type: 'trick', aspects: ['arcane'], label: 'Encore!', color: C.crimson, glyph: 'E', mana: 8, cooldown: 4, tier: 2, tags: ['repeat', 'copy', 'free'], description: 'The crowd demands it! Repeat the last spell you cast, for free (no mana for the repeat)',
  cast: (p, ctx, aim) => {
    const S = ctx.spells; const last = S?.lastCast?.id; const id = last && last !== 'carni_encore' ? last : ctx._carniLastSpell;
    if (!id || id === 'carni_encore') { toast(ctx, 'Encore needs a spell to repeat: cast another first!'); return false; }
    const rec = getSpell(id); if (!rec) return false; const lvl = S?.deck?.find?.((d) => d.id === id)?.level ?? 1; ctx._carniLastSpell = id;
    let ok = false; try { ok = !!rec.cast(p, ctx, aim, lvl); } catch (e) { console.error(e); }
    if (ok) { fx(ctx, 'confetti', _v.set(p.pos.x, p.pos.y + 2, p.pos.z), { count: 20 }); sfx(ctx, 'cheer', p.pos, { pitch: 1.1 }); toast(ctx, `Encore: ${rec.label}!`); }
    return ok;
  } });
export const sawdustStep = SP({ id: 'carni_sawdust_step', school: 'grove', type: 'move', aspects: ['blink', 'earth'], rider: 'blindCloud', label: 'Sawdust Step', color: C.sawdust, glyph: '>', mana: 15, cooldown: 1.2, tier: 0, tags: ['dash', 'dodge', 'trip', 'movement'], description: 'A quick acrobat\'s dash in a puff of sawdust: brief invulnerability, and foes you dash past trip over',
  cast: (p, ctx, aim, lvl) => {
    const f = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)); const L = 5 + lvl;
    for (let s = 0; s <= L; s += 1.2) { _v.copy(p.pos).addScaledVector(f, s); for (const e of enemiesNear(ctx, _v, 1.4)) { if (!e.isBoss) e.stopT = Math.max(e.stopT || 0, 1 + lvl * 0.3); e.poke?.(-0.6); try { e.onHit?.({ kind: 'blunt', damage: lvl > 2 ? 1 : 0.5, knock: 3, from: p, dir: f.clone() }, ctx); } catch (er) {} } fx(ctx, 'dust', _v.clone(), { count: 3, color: C.sawdust }); }
    p.iframes = Math.max(p.iframes || 0, 0.45); try { p.launch(new THREE.Vector3(f.x * (20 + lvl * 2), 4, f.z * (20 + lvl * 2)), { lockMs: 220 }); } catch (e) {}
    sfx(ctx, 'whoosh', p.pos, { pitch: 1.3 }); return true;
  } });
export const masterKey = SP({ id: 'carni_master_key', school: 'clockwork', type: 'trick', aspects: ['time'], label: 'Master Key', color: C.brass, glyph: 'K', mana: 25, cooldown: 3, tier: 1, tags: ['windup', 'wind', 'utility', 'signature'], description: 'Wind-Up magic: every wind-up key around you turns one notch (free: does not spend the Key Keeper\'s allowance). Range grows per level',
  cast: (p, ctx, aim, lvl) => { const R = 5 + lvl * 2; const n = windAround(ctx, p.pos, R, 'spell', true); fx(ctx, 'ring', _v.set(p.pos.x, p.pos.y + 0.5, p.pos.z), { size: R, color: C.brass }); if (!n) { toast(ctx, 'No wind-up keys nearby'); return false; } sfx(ctx, 'unlock', p.pos, { pitch: 1.2 }); toast(ctx, `Master Key wound ${n} key${n === 1 ? '' : 's'}!`); return true; } });
export const calliope = SP({ id: 'carni_calliope_chord', school: 'tempest', type: 'zone', aspects: ['wind'], label: 'Calliope Chord', color: C.teal, glyph: '~', mana: 28, cooldown: 3, tier: 1, tags: ['music', 'shockwave', 'area', 'knockback'], description: 'A blast of steam-organ music: knocks everything around you back and leaves them dancing helplessly',
  cast: (p, ctx, aim, lvl) => {
    const R = 4.5 + lvl * 1.2; for (const e of enemiesNear(ctx, p.pos, R)) { _v.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z); if (_v.lengthSq() < 1e-4) _v.set(0, 0, 1); _v.normalize(); try { e.onHit?.({ kind: 'magic', damage: lvl, knock: 11, from: p, dir: _v.clone() }, ctx); } catch (er) {} if (!e.dead && !e.isBoss) e.stopT = Math.max(e.stopT || 0, 0.8 + lvl * 0.3); }
    for (let i = 0; i < 3; i++) fx(ctx, 'ring', _v.set(p.pos.x, p.pos.y + 0.4 + i * 0.5, p.pos.z), { size: R * (0.6 + i * 0.2), color: [C.teal, C.bulb, C.crimson][i] });
    for (const pitch of [1, 1.26, 1.5]) sfx(ctx, 'ui', p.pos, { pitch, volume: 0.8 }); sfx(ctx, 'whistle', p.pos, { pitch: 0.9 }); return true;
  } });
export const bigTopTent = SP({ id: 'carni_big_top_tent', school: 'grove', type: 'shape', aspects: ['gravity'], label: 'Big Top Tent', color: C.crimson, glyph: 'A', mana: 30, cooldown: 5, tier: 2, tags: ['bounce', 'trampoline', 'summon', 'movement'], description: 'Pop up a little striped tent where you aim: land on its roof for a huge bounce (lasts a while)',
  cast: (p, ctx, aim, lvl) => { const at = ground(ctx, aimPoint(p, aim, 6)); spawnFx(ctx, at, { kind: 'tent', level: lvl, dur: 8 + lvl * 3 }); sfx(ctx, 'bounce', at, { pitch: 0.8 }); fx(ctx, 'confetti', at, { count: 16 }); return true; } });
export const SPELLS = [spotlight, encore, sawdustStep, masterKey, calliope, bigTopTent];
