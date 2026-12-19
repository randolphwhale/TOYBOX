// dune spells (defineSpell) + the hidden `dune_fx` effect entity (slow-sand bubble, sandstorm, quicksand trap, solar flare ring,
// hourglass time-slow). Sunbeam, Sandstorm, Mirage Step, Scarab Swarm, Quicksand Trap, Solar Flare, Hourglass.
import * as THREE from 'three';
import { defineSpell } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { liveSet } from '../../parts/mech_util.js';
import { MASK } from '../../core/constants.js';
import { D, C, sunDisc, ball, cylC, coneC, torusC } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const foes = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || [];
export const spawnFx = (ctx, pos, props) => { try { return ctx.spawn?.('dune_fx', { pos: [pos.x, pos.y, pos.z], props }); } catch (e) { console.error(e); return null; } };
const aimPoint = (p, aim, maxD = 10) => {
  if (aim?.entity?.pos) return aim.entity.pos.clone();
  const d = aim?.point ? Math.min(maxD, aim.point.distanceTo(p.pos)) : maxD * 0.7;
  return new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * d, p.pos.y, p.pos.z + Math.cos(p.yaw) * d);
};

// ============================================================ effect entity
class DuneFx extends Entity {
  constructor(part, ctx) { super(part, ctx); const pr = part.props || {}; this.kind = pr.kind || 'slow'; this.level = pr.level || 1; this.dur = pr.dur ?? 4; this.r = pr.r ?? 6; this.T = 0; this.tick = 0; this.frame = 0; this.hits = new Map(); this.vis = this.object3D.getObjectByName('vis'); }
  update(dt, ctx) {
    const W = ctx.worldRef; const ts = Number.isFinite(W?.timeScale) && W.timeScale > 0 ? W.timeScale : 1; const rdt = dt / ts; this.T += rdt; this.frame++;
    const k = this.T / this.dur; const o = this.object3D; const p = ctx.player;
    const fade = Math.min(1, this.T * 5) * (k > 0.85 ? Math.max(0.01, (1 - k) / 0.15) : 1);
    if (this.kind === 'slow') {
      o.scale.setScalar(fade); if (this.vis) this.vis.rotation.y += rdt * 0.5;
      for (const e of foes(ctx, this.pos, this.r)) if (this.frame % 3 !== 0) e.stopT = Math.max(e.stopT || 0, 1e-4);
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.r, (e) => e.isProjectile && !e.fromPlayer && !e._duneSlowed) || []) { e._duneSlowed = true; e.body?.vel?.multiplyScalar(0.3); }
      if (Math.random() < rdt * 8) fx(ctx, 'dust', _w.set(this.pos.x + (Math.random() - 0.5) * this.r, this.pos.y + Math.random() * 3, this.pos.z + (Math.random() - 0.5) * this.r), { count: 1, color: 0xedcf8e, speed: 0.4 });
    } else if (this.kind === 'storm') {
      if (p && !p.dead) this.pos.set(p.pos.x, p.pos.y, p.pos.z); o.rotation.y += rdt * 6; o.scale.setScalar(fade);
      for (const e of foes(ctx, this.pos, this.r)) { const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1; if (e.body && !e.isBoss) { e.body.vel.x = (dx / d) * 5 - (dz / d) * 4; e.body.vel.z = (dz / d) * 5 + (dx / d) * 4; } const last = this.hits.get(e) ?? -9; if (this.T - last > 0.8) { this.hits.set(e, this.T); try { e.onHit?.({ kind: 'blunt', damage: this.level, knock: 2, from: p, dir: new THREE.Vector3(dx / d, 0, dz / d), pos: e.pos.clone() }, ctx); } catch (err) {} } }
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.r, (e) => e.isProjectile && !e.fromPlayer) || []) { try { e.destroy(); } catch (err) {} }
      if (Math.random() < rdt * 30) fx(ctx, 'dust', _w.set(this.pos.x + (Math.random() - 0.5) * this.r * 1.6, this.pos.y + Math.random() * 2.5, this.pos.z + (Math.random() - 0.5) * this.r * 1.6), { count: 1, color: 0xedcf8e, speed: 3 });
    } else if (this.kind === 'trap') {
      o.scale.setScalar(fade); if (this.vis) this.vis.rotation.y += rdt * 2;
      for (const e of foes(ctx, this.pos, this.r)) { if (e.isBoss) continue; e.stopT = Math.max(e.stopT || 0, 0.05); if (!this.hits.has(e)) { this.hits.set(e, 1); fx(ctx, 'dust', e.pos.clone(), { count: 8, color: 0xedcf8e }); } }
      if (this.T >= this.dur - 0.05 && !this._done) { this._done = true; for (const e of foes(ctx, this.pos, this.r)) try { e.onHit?.({ kind: 'crush', damage: 1 + this.level, from: p, dir: new THREE.Vector3(0, -1, 0), pos: e.pos.clone() }, ctx); } catch (err) {} sfx(ctx, 'pound', this.pos.clone()); }
    } else if (this.kind === 'flare') {
      o.scale.setScalar(0.3 + k * this.r); if (this.vis) this.vis.children.forEach((c) => { if (c.material) c.visible = k < 0.9; });
    } else if (this.kind === 'timeslow') {
      if (W) W.timeScale = this.T < this.dur - 0.4 ? 0.35 : 0.35 + 0.65 * Math.min(1, (this.T - (this.dur - 0.4)) / 0.4);
      if (p) { this.pos.copy(p.pos); if (Math.random() < rdt * 10) fx(ctx, 'sparkle', _w.set(p.pos.x, p.pos.y + 1, p.pos.z), { count: 1, color: 0xedcf8e }); } o.scale.setScalar(fade); if (this.vis) this.vis.rotation.z += rdt;
    }
    this.setPose(this.pos);
    if (this.T >= this.dur) this.finish();
  }
  finish() { if (this._fin) return; this._fin = true; if (this.kind === 'timeslow' && this.ctx.worldRef) this.ctx.worldRef.timeScale = 1; this.destroy(); }
  dispose() { if (this.kind === 'timeslow' && this.ctx.worldRef && !this._fin) this.ctx.worldRef.timeScale = 1; }
}
function fxMesh(part, kit) {
  const F = D(kit); const g = kit.group(); const kind = part?.props?.kind || 'slow'; const r = part?.props?.r ?? 6; const vis = kit.group(); vis.name = 'vis'; g.add(vis);
  if (kind === 'slow') { const d = ball(kit, r, kit.mat(0xedcf8e, { transparent: true, opacity: 0.12, emissive: 0x7a5a20, emissiveIntensity: 0.3 }), undefined, 24); d.scale.y = 0.45; d.castShadow = false; vis.add(d); for (let i = 0; i < 3; i++) { const t = torusC(kit, r * (0.5 + i * 0.25), 0.05, F.m('gold')); t.rotation.x = Math.PI / 2; t.position.y = 0.1; vis.add(t); } }
  else if (kind === 'storm') { for (let i = 0; i < 5; i++) { const t = torusC(kit, r * (0.4 + i * 0.13), 0.07, kit.mat(0xedcf8e, { transparent: true, opacity: 0.5 }), undefined, 20, Math.PI * 1.3); t.rotation.set(Math.PI / 2, 0, i * 1.3); t.position.y = 0.3 + i * 0.45; t.castShadow = false; vis.add(t); } }
  else if (kind === 'trap') { const d = cylC(kit, r, r, 0.05, F.m('sandDark'), 24); d.position.y = 0.04; vis.add(d); for (let i = 0; i < 4; i++) { const t = torusC(kit, r * (0.25 + i * 0.2), 0.06, F.m(i % 2 ? 'sand' : 'clay'), undefined, 20, Math.PI * 1.4); t.rotation.set(Math.PI / 2, 0, i * 1.7); t.position.y = 0.08; vis.add(t); } }
  else if (kind === 'flare') { const t = torusC(kit, 1, 0.08, F.g('glow', 1), undefined, 32); t.rotation.x = Math.PI / 2; t.position.y = 0.8; t.castShadow = false; vis.add(t); const t2 = torusC(kit, 0.8, 0.05, F.g('gold', 1), undefined, 32); t2.rotation.x = Math.PI / 2; t2.position.y = 1.2; vis.add(t2); }
  else if (kind === 'timeslow') { const s = sunDisc(kit, 0.25); s.position.y = 2.4; vis.add(s); for (let i = 0; i < 12; i++) { const m = kit.box(0.04, 0.12, 0.02, F.m('gold')); m.geometry.translate(0, 0.4, 0); m.rotation.z = (i / 12) * Math.PI * 2; m.position.y = 2.4; vis.add(m); } }
  return g;
}
export const fxPart = { id: 'dune_fx', category: 'items', label: 'Dune FX', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, buildMesh: fxMesh, create: (part, ctx) => new DuneFx(part, ctx) };

// ============================================================ spells
// Wave 4 re-home: every dune spell declares its school / type / aspects (values from SPELL_META)
const META = {
  dune_sunbeam: ['dawn', 'bolt', ['light', 'fire'], 'glowShot'], dune_sandstorm: ['grove', 'ward', ['earth', 'wind']], dune_mirage_step: ['ember', 'move', ['blink', 'fire'], 'decoy'],
  dune_scarab_swarm: ['grove', 'summon', ['summon', 'earth']], dune_quicksand_trap: ['grove', 'zone', ['earth']], dune_solar_flare: ['dawn', 'zone', ['light', 'fire']], dune_hourglass: ['clockwork', 'move', ['time'], 'rewind'],
};
const S = (spec) => { const m = META[spec.id]; return defineSpell({ franchise: 'dune', ...(m ? { school: m[0], type: m[1], aspects: m[2], ...(m[3] ? { rider: m[3] } : {}) } : {}), ...spec }); };
export const sunbeam = S({ id: 'dune_sunbeam', label: 'Sunbeam', color: 0xffd65a, glyph: '☀', mana: 16, cooldown: 0.6, tags: ['light', 'beam', 'fire'], description: 'Fire piercing bolts of noon light (more per level); they burn foes and wake Glyph Receivers',
  cast: (p, ctx, aim, lvl) => { const base = aim?.entity ? Math.atan2(aim.entity.pos.x - p.pos.x, aim.entity.pos.z - p.pos.z) : p.yaw; const from = new THREE.Vector3(p.pos.x, p.pos.y + 1.1, p.pos.z);
    for (let i = 0; i < lvl; i++) { const a = base + (i - (lvl - 1) / 2) * 0.12; ctx.combat?.fire('dune_sun_bolt', { from, dir: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), owner: p }); } sfx(ctx, 'laser', from, { pitch: 0.8 }); return true; } });
export const sandstorm = S({ id: 'dune_sandstorm', label: 'Sandstorm', color: 0xedcf8e, glyph: 'ॐ', mana: 35, cooldown: 8, tier: 1, tags: ['sand', 'wind', 'shield', 'aura'], description: 'Wrap yourself in a whirling storm: shoves and scours nearby foes and swallows enemy shots',
  cast: (p, ctx, aim, lvl) => { spawnFx(ctx, p.pos, { kind: 'storm', level: lvl, dur: 4 + lvl, r: 4.5 + lvl * 0.5 }); sfx(ctx, 'whoosh', p.pos, { pitch: 0.5 }); return true; } });
export const mirageStep = S({ id: 'dune_mirage_step', label: 'Mirage Step', color: 0x3ff0dc, glyph: '≈', mana: 18, cooldown: 1.5, tags: ['blink', 'teleport', 'dash'], description: 'Shimmer forward up to 6 m (8 at level 3), leaving a heat-haze afterimage',
  cast: (p, ctx, aim, lvl) => {
    const d = 4 + lvl * 1.3; const dir = _v.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); const from = new THREE.Vector3(p.pos.x, p.pos.y + 0.9, p.pos.z);
    let dist = d; try { const h = ctx.world?.raycast?.(from, dir, d + 0.6, MASK.SOLID); if (h) dist = Math.max(0, h.dist - 0.6); } catch (e) {}
    if (dist < 0.5) return false; fx(ctx, 'sparkle', from.clone(), { count: 14, color: 0x3ff0dc });
    const to = new THREE.Vector3(p.pos.x + dir.x * dist, p.pos.y + 0.05, p.pos.z + dir.z * dist);
    try { if (p.teleport) p.teleport(to, p.yaw); else p.pos.copy(to); } catch (e) { return false; }
    fx(ctx, 'sparkle', to.clone().setY(to.y + 0.9), { count: 14, color: 0x3ff0dc }); sfx(ctx, 'whoosh', to, { pitch: 1.6 }); return true; } });
export const scarabSwarm = S({ id: 'dune_scarab_swarm', label: 'Scarab Swarm', color: 0xf2b632, glyph: '❂', mana: 24, cooldown: 2.5, tags: ['homing', 'summon', 'bug'], description: 'Release golden scarabs that home in on foes (3 + level)',
  cast: (p, ctx, aim, lvl) => { const n = 3 + lvl; for (let i = 0; i < n; i++) { const a = p.yaw + (i - (n - 1) / 2) * 0.4; ctx.combat?.fire('dune_swarm_scarab', { from: new THREE.Vector3(p.pos.x, p.pos.y + 1.2, p.pos.z), dir: new THREE.Vector3(Math.sin(a), 0.35, Math.cos(a)), owner: p }); } sfx(ctx, 'cast', p.pos, { pitch: 1.3 }); return true; } });
export const quicksandTrap = S({ id: 'dune_quicksand_trap', label: 'Quicksand Trap', color: 0xd6a85c, glyph: '⦿', mana: 26, cooldown: 4, tier: 1, tags: ['trap', 'snare', 'sand'], description: 'Open a quicksand pit where you aim: foes inside are stuck, then swallowed for big damage',
  cast: (p, ctx, aim, lvl) => { const at = aimPoint(p, aim, 9); try { const g = ctx.world?.groundAt?.(at.x, at.z, at.y + 3, 8); if (g) at.y = g.y; } catch (e) {} spawnFx(ctx, at, { kind: 'trap', level: lvl, dur: 3, r: 2.2 + lvl * 0.4 }); sfx(ctx, 'rumble', at, { pitch: 1.4 }); return true; } });
export const solarFlare = S({ id: 'dune_solar_flare', label: 'Solar Flare', color: 0xffb020, glyph: '✸', mana: 30, cooldown: 5, tier: 1, tags: ['light', 'burst', 'fire', 'puzzle'], description: 'A ring of blinding sunlight: burns nearby foes, lights Glyph Receivers and braziers within 12 m for a few seconds',
  cast: (p, ctx, aim, lvl) => {
    spawnFx(ctx, p.pos, { kind: 'flare', dur: 0.6, r: 6 + lvl }); sfx(ctx, 'blast', p.pos, { pitch: 1.4 });
    for (const e of foes(ctx, p.pos, 6 + lvl)) try { e.onHit?.({ kind: 'fire', element: 'light', damage: lvl, knock: 6, from: p, dir: _w.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize().clone(), pos: e.pos.clone() }, ctx); } catch (er) {}
    for (const r of liveSet(ctx, 'dune_receiver')) if (r.pos.distanceTo(p.pos) < 12) r.solarFlare?.(2 + lvl * 1.5);
    for (const e of ctx.world?.entitiesInRadius?.(p.pos, 12, (e) => e.part?.type === 'dune_sun_brazier') || []) e.ignite?.();
    return true; } });
export const hourglass = S({ id: 'dune_hourglass', label: 'Hourglass', color: 0xf4e7c8, glyph: '⌛', mana: 40, cooldown: 12, tier: 2, tags: ['time', 'slow'], description: 'Turn the great hourglass: the whole world slows to a crawl for a few seconds',
  cast: (p, ctx, aim, lvl) => { if (ctx.worldRef && ctx.worldRef.timeScale < 0.99) return false; spawnFx(ctx, p.pos, { kind: 'timeslow', dur: 2.5 + lvl * 1.5 }); sfx(ctx, 'cast', p.pos, { pitch: 0.5 }); return true; } });
export const SPELLS = [sunbeam, sandstorm, mirageStep, scarabSwarm, quicksandTrap, solarFlare, hourglass];
