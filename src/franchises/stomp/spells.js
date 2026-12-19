// stomp spells (defineSpell) + the hidden `stomp_fx` effect entity (force-field bubble, airstrike markers).
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js';
import { defineSpell } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { spawnPart, liveSet } from '../../parts/mech_util.js';
import { C, FR, ball, coneC } from './models.js';
import { activeMonster } from './rampage.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const enemiesNear = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || [];
const aimPoint = (p, aim, maxD = 12) => {
  if (aim?.entity?.pos) return aim.entity.pos.clone();
  const d = aim?.point ? Math.min(maxD, aim.point.distanceTo(p.pos)) : maxD * 0.7;
  return new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * d, p.pos.y, p.pos.z + Math.cos(p.yaw) * d);
};
// the hero, or the monster they're wearing
const body = (p, ctx) => activeMonster(ctx) || p;

// ============================================================ effect entity
class StompFx extends Entity {
  constructor(part, ctx) {
    super(part, ctx); const pr = part.props || {};
    this.kind = pr.kind || 'shield'; this.level = pr.level || 1; this.t = 0; this.dur = pr.dur ?? 4; this.tick = 0; this.n = 0;
    this.bubble = this.object3D.getObjectByName('bubble'); this.marker = this.object3D.getObjectByName('marker');
    if (this.bubble) this.bubble.visible = this.kind === 'shield'; if (this.marker) this.marker.visible = this.kind === 'strike';
  }
  update(dt, ctx) {
    this.t += dt; const p = ctx.player;
    if (this.kind === 'shield') {
      const b = p ? body(p, ctx) : null;
      if (b) { this.pos.set(b.pos.x, b.pos.y, b.pos.z); const s = (b.body?.height ?? 1.6) / 1.6; this.object3D.scale.setScalar(s * Math.min(1, this.t * 6) * (1 + Math.sin(this.t * 9) * 0.03)); }
      if (p) { p.iframes = Math.max(p.iframes || 0, 0.15); const m = activeMonster(ctx); if (m) m.invuln = Math.max(m.invuln, 0.15); }
      // shove foes that touch the bubble
      if ((this.tick -= dt) <= 0) { this.tick = 0.2; for (const e of enemiesNear(ctx, this.pos, 2.2 * this.object3D.scale.x)) { _v.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize(); try { e.onHit?.({ kind: 'shock', damage: 1, knock: 10, from: p, dir: _v.clone() }, ctx); } catch (err) {} } }
    } else if (this.kind === 'strike') {
      if (this.marker) this.marker.rotation.y += dt * 4;
      const N = 4 + this.level * 2;
      if (this.t > 0.8 && (this.tick -= dt) <= 0 && this.n < N) { this.tick = 0.14; this.n++; const a = rand() * Math.PI * 2, r = rand() * (2 + this.level); _w.set(this.pos.x + Math.cos(a) * r, this.pos.y + 14, this.pos.z + Math.sin(a) * r);
        try { ctx.combat?.fire('stomp_tank_shell_p', { from: _w.clone(), dir: new THREE.Vector3((rand() - 0.5) * 0.1, -1, (rand() - 0.5) * 0.1), owner: p, speedMul: 1.2 }); } catch (e) {} if (this.n === 1) sfx(ctx, 'thrust', this.pos); }
      if (this.n >= N && this.t > 3) this.dur = 0;
    }
    if (this.t >= this.dur) this.destroy();
  }
}
function fxMesh(part, kit) {
  const g = kit.group();
  const b = kit.sphere(1.6, kit.mat(0x7fe8ff, { transparent: true, opacity: 0.28, emissive: 0x7fe8ff, emissiveIntensity: 0.5 })); b.name = 'bubble'; b.castShadow = false; b.position.y = -0.4; g.add(b);
  const mk = kit.group(); mk.name = 'marker'; const ring = kit.torus(1.6, 0.08, kit.mat(C.red, { emissive: C.red })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; ring.castShadow = false; mk.add(ring);
  for (let i = 0; i < 4; i++) { const a = coneC(kit, 0.2, 0.5, C.hazard, 4); a.rotation.x = Math.PI; a.position.set(Math.cos(i * 1.57) * 1.6, 0.6, Math.sin(i * 1.57) * 1.6); mk.add(a); } g.add(mk);
  return g;
}
export const fxPart = { id: 'stomp_fx', category: 'items', label: 'Stomp FX', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, buildMesh: fxMesh, create: (part, ctx) => new StompFx(part, ctx) };
const spawnFx = (ctx, pos, props) => { try { return ctx.spawn?.('stomp_fx', { pos: [pos.x, pos.y, pos.z], props }); } catch (e) { console.error(e); return null; } };

// ============================================================ spells
// Wave 4: each spell declares its school / card type / aspects (+ rider) itself (the W3 SPELL_META placements, owned here now)
const DECL = {
  stomp_monster_roar: 'tempest|zone|wind', stomp_beam_breath_spell: 'ember|bolt|fire,light', stomp_airstrike: 'ember|zone|fire', stomp_rampage_rush: 'grove|move|earth',
  stomp_tail_whip: 'grove|zone|earth', stomp_force_field: 'tempest|ward|shield,shock', stomp_grow_spurt: 'grove|trick|gravity,nature',
};
const declared = (id) => { const r = DECL[id]; if (!r) return {}; const [school, type, asp, rider] = r.split('|'); return { school, type, aspects: asp.split(','), ...(rider ? { rider } : {}) }; };
const SP = (spec) => defineSpell({ franchise: FR, ...declared(spec.id), ...spec });
export const roar = SP({ id: 'stomp_monster_roar', label: 'Monster Roar', color: C.green, glyph: 'R', mana: 22, cooldown: 3, tier: 0, tags: ['roar', 'stun', 'area', 'monster'], description: 'A mighty ROAR: knocks back and stuns everything nearby (bigger as a monster, and it feeds the Rampage Meter)',
  cast: (p, ctx, aim, lvl) => {
    const b = body(p, ctx); const R = 5 + lvl * 1.5 + ((b.body?.height ?? 1.6) - 1.6) * 0.8;
    for (const e of enemiesNear(ctx, b.pos, R)) { _v.set(e.pos.x - b.pos.x, 0, e.pos.z - b.pos.z); if (_v.lengthSq() < 1e-4) _v.set(0, 0, 1); _v.normalize(); try { e.onHit?.({ kind: 'shock', damage: lvl, knock: 12, from: p, dir: _v.clone() }, ctx); } catch (err) {} if (!e.dead && !e.isBoss) e.stopT = Math.max(e.stopT || 0, 1 + lvl * 0.4); }
    fx(ctx, 'ring', b.pos.clone().setY(b.pos.y + 0.3), { size: R, color: C.green }); fx(ctx, 'ring', b.pos.clone().setY(b.pos.y + 1.2), { size: R * 0.7, color: C.beam }); sfx(ctx, 'roar', b.pos, { pitch: 0.8 }); try { ctx.camera?.shake?.(0.4, 350); } catch (e) {}
    const m = activeMonster(ctx); if (m) m.feed(8 + lvl * 4, m.pos);
    return true;
  } });
export const breath = SP({ id: 'stomp_beam_breath_spell', label: 'Beam Breath', color: C.beam, glyph: 'B', mana: 30, cooldown: 2, tier: 1, tags: ['beam', 'fire', 'breath', 'cone'], description: 'Exhale a fan of glowing monster beam (wider per level)',
  cast: (p, ctx, aim, lvl) => {
    const b = body(p, ctx); const h = (b.body?.height ?? 1.6) * 0.85; const from = new THREE.Vector3(b.pos.x + Math.sin(p.yaw) * 0.6, b.pos.y + h, b.pos.z + Math.cos(p.yaw) * 0.6);
    const base = aim?.entity ? Math.atan2(aim.entity.pos.x - b.pos.x, aim.entity.pos.z - b.pos.z) : (activeMonster(ctx)?.yaw ?? p.yaw); const n = 3 + lvl * 2; const dy = h > 3 ? -0.3 : -0.05;
    for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * 0.12; ctx.combat?.fire('stomp_beam_breath', { from, dir: new THREE.Vector3(Math.sin(a), dy, Math.cos(a)).normalize(), owner: p }); }
    sfx(ctx, 'roar', from, { pitch: 1.3 }); fx(ctx, 'magic', from, { count: 10, color: C.beam }); return true;
  } });
export const airstrike = SP({ id: 'stomp_airstrike', label: 'Corps Airstrike', color: C.corps, glyph: 'A', mana: 45, cooldown: 6, tier: 2, tags: ['airstrike', 'bombs', 'area', 'corps'], description: 'Radio the Defence Corps: a target marker appears, then shells rain down on it',
  cast: (p, ctx, aim, lvl) => { const at = aimPoint(p, aim, 14); const g = ctx.world?.groundAt?.(at.x, at.z, at.y + 6, 20); if (g) at.y = g.y; spawnFx(ctx, at, { kind: 'strike', level: lvl, dur: 4 }); sfx(ctx, 'whistle', p.pos, { pitch: 1.2 }); toast(ctx, 'Airstrike inbound!'); return true; } });
export const rush = SP({ id: 'stomp_rampage_rush', label: 'Rampage Rush', color: C.hazard, glyph: '>', mana: 25, cooldown: 2.5, tier: 1, tags: ['dash', 'charge', 'crush'], description: 'Charge forward, flattening foes and toy buildings in a line',
  cast: (p, ctx, aim, lvl) => {
    const m = activeMonster(ctx); const b = m || p; const yaw = m ? m.yaw : p.yaw; const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); const L = 6 + lvl * 2, w = (b.body?.radius ?? 0.5) + 1;
    for (let s = 0; s <= L; s += 1.5) { _v.copy(b.pos).addScaledVector(f, s); for (const e of enemiesNear(ctx, _v, w)) { try { e.onHit?.({ kind: 'blunt', damage: 1 + lvl, knock: 12, from: p, dir: f.clone() }, ctx); } catch (err) {} }
      for (const bk of liveSet(ctx, 'fun_breakables')) { if (!bk.solid?.()) continue; const dx = Math.max(0, Math.abs(bk.pos.x - _v.x) - bk.hx()), dz = Math.max(0, Math.abs(bk.pos.z - _v.z) - bk.hz()); if (Math.hypot(dx, dz) < w && bk.pos.y < b.pos.y + 2 && bk.top() > b.pos.y) { try { bk.onHit({ kind: 'crush', damage: 2 + lvl, from: p, dir: f.clone() }, ctx); } catch (err) {} } } }
    if (m) { m.body.vel.x = f.x * 24; m.body.vel.z = f.z * 24; m.speed = 24; m._momT = 0.5; } else try { p.launch?.(new THREE.Vector3(f.x * 22, 4, f.z * 22), { lockMs: 250 }); } catch (e) {}
    fx(ctx, 'dust', b.pos.clone(), { count: 16, speed: 3 }); sfx(ctx, 'whoosh', b.pos, { pitch: 0.7 }); return true;
  } });
export const tailWhip = SP({ id: 'stomp_tail_whip', label: 'Tail Whip', color: C.purple, glyph: '@', mana: 18, cooldown: 1.2, tier: 0, tags: ['tail', 'spin', 'area'], description: 'Sprout a monster tail for a moment and whip it all around you',
  cast: (p, ctx, aim, lvl) => { const b = body(p, ctx); const R = 2.6 + lvl * 0.6 + (b.body?.radius ?? 0.5); ctx.combat?.meleeArc(b.pos, p.yaw, { range: R, arcDeg: 360, height: (b.body?.height ?? 1.6) + 0.5, hit: { kind: 'blunt', damage: 1 + lvl, knock: 12 }, owner: p, statics: true, staticKind: 'blunt' }); fx(ctx, 'ring', b.pos.clone().setY(b.pos.y + 0.4), { size: R, color: C.purple }); sfx(ctx, 'swing', b.pos, { pitch: 0.6 }); return true; } });
export const forceField = SP({ id: 'stomp_force_field', label: 'Corps Force Field', color: 0x7fe8ff, glyph: 'O', mana: 35, cooldown: 8, tier: 2, tags: ['shield', 'bubble', 'defence', 'corps'], description: 'A Defence Corps energy bubble: blocks all damage and zaps foes that touch it (longer per level)',
  cast: (p, ctx, aim, lvl) => { spawnFx(ctx, p.pos, { kind: 'shield', level: lvl, dur: 3 + lvl * 1.5 }); sfx(ctx, 'zap', p.pos, { pitch: 0.7 }); return true; } });
export const growSpurt = SP({ id: 'stomp_grow_spurt', label: 'Grow Spurt', color: C.beam, glyph: '^', mana: 50, cooldown: 10, tier: 2, tags: ['grow', 'monster', 'summon', 'rampage'], description: 'In a monster suit: +50 Rampage Meter. Otherwise: a monster suit pops out of thin air in front of you',
  cast: (p, ctx, aim, lvl) => { const m = activeMonster(ctx); if (m) { m.feed(35 + lvl * 15, m.pos); fx(ctx, 'magic', m.pos.clone().setY(m.pos.y + m.body.height * 0.5), { count: 20, color: C.beam }); sfx(ctx, 'powerup', m.pos); return true; }
    if (p.mounted) return false; _v.set(p.pos.x + Math.sin(p.yaw) * 2.5, p.pos.y + 0.2, p.pos.z + Math.cos(p.yaw) * 2.5); const e = spawnPart(ctx, 'stomp_monster_suit', _v, p.yaw, {}); fx(ctx, 'poof', _v.clone(), { count: 24 }); sfx(ctx, 'powerup', _v); toast(ctx, 'A monster suit! Press {action} to zip in'); return !!e; } });
export const SPELLS = [roar, breath, airstrike, rush, tailWhip, forceField, growSpurt];
