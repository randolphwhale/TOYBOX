// frost spells (defineSpell) + the hidden `frost_fx` effect entity they spawn: Blizzard Burst, Aurora Veil, Avalanche,
// Snow Golem, Ice Bridge, Hearthglow, Yodel Echo, Icicle Volley. Effects are short-lived entities (one call per spell).
import * as THREE from 'three';
import { defineSpell } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { T, C, ball, glowM, iceM, campfireMesh, snowPile, iceCrystal } from './models.js';
import { warm } from './foe.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
export const spawnFx = (ctx, pos, props) => { try { return ctx.spawn?.('frost_fx', { pos: [pos.x, pos.y, pos.z], yaw: ((props?.yaw ?? 0) * 180) / Math.PI, props }); } catch (e) { console.error(e); return null; } };
const foes = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || [];
const chest = (p) => new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z);
const facing = (p) => new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));

// ============================================================ effect entity
class FrostFx extends Entity {
  constructor(part, ctx) {
    super(part, ctx); const pr = part.props || {};
    this.kind = pr.kind || 'veil'; this.level = pr.level || 1; this.t = 0; this.dur = pr.dur ?? 5; this.tick = 0; this.hitSet = new Set();
    this.dir = new THREE.Vector3(Math.sin(pr.yaw || 0), 0, Math.cos(pr.yaw || 0));
    for (const k of ['veil', 'blizzard', 'bridge', 'hearth', 'scarf']) { const n = this.object3D.getObjectByName(k); if (n) n.visible = k === this.kind; }
    if (this.kind === 'bridge') { this.colEnabled = true; }
    if (this.kind === 'scarf') this.dur = pr.dur ?? 30;
  }
  update(dt, ctx) {
    this.t += dt; const k = this.t / this.dur; const p = ctx.player; const o = this.object3D;
    if (this.kind === 'veil' || this.kind === 'scarf') {
      if (p && !p.dead) this.pos.set(p.pos.x, p.pos.y, p.pos.z);
      if (this.kind === 'veil') { o.rotation.y += dt * 2; const fade = k > 0.85 ? Math.max(0.01, (1 - k) / 0.15) : Math.min(1, this.t * 4); o.scale.setScalar(fade); if (p) { p._frostVeil = this.t < this.dur; if ((this.tick -= dt) <= 0) { this.tick = 0.15; for (const e of ctx.world?.entitiesInRadius?.(this.pos, 1.8, (e) => e.isProjectile && e.alive !== false && !e.fromPlayer && e.owner !== p) || []) { try { ctx.despawn?.(e); fx(ctx, 'sparkle', e.pos.clone(), { count: 6, color: C.aurora }); } catch (err) {} } } } }
      warm(ctx, dt * (this.kind === 'scarf' ? 2 : 0.4));
      if (this.kind === 'scarf' && (this.tick -= dt) <= 0) { this.tick = 0.4; fx(ctx, 'ember', _w.copy(this.pos).setY(this.pos.y + 1.3), { count: 1, size: 0.4 }); }
    } else if (this.kind === 'blizzard') {
      o.rotation.y += dt * 4; o.scale.setScalar(Math.min(1, this.t * 3) * (k > 0.85 ? Math.max(0.01, (1 - k) / 0.15) : 1));
      if (p && !p.dead) this.pos.set(p.pos.x, p.pos.y, p.pos.z);
      const R = 4 + this.level;
      if ((this.tick -= dt) <= 0) { this.tick = 0.6; for (const e of foes(ctx, this.pos, R)) { try { e.onHit?.({ kind: 'ice', element: 'ice', damage: 1, freeze: 2 + this.level, from: p, dir: _v.copy(e.pos).sub(this.pos).setY(0).normalize().clone(), pos: e.pos.clone() }, ctx); } catch (err) {} } }
      if (Math.random() < dt * 30) { const a = Math.random() * 6.28, r = Math.random() * R; fx(ctx, 'snowpuff', _w.set(this.pos.x + Math.cos(a) * r, this.pos.y + 0.5 + Math.random() * 2, this.pos.z + Math.sin(a) * r), { count: 1, size: 0.8 }); }
    } else if (this.kind === 'bridge') {
      const show = Math.min(1, this.t * 4) * (k > 0.9 ? Math.max(0.01, (1 - k) / 0.1) : 1); o.scale.set(1, show, 1);
      if (k > 0.8 && Math.sin(this.t * 30) > 0) o.position.x = 0.02;
    } else if (this.kind === 'hearth') {
      if (p && !p.dead && this.t < 0.05) this.pos.set(p.pos.x, p.pos.y, p.pos.z);
      this.heatRadius = 4 + this.level;
      const f = o.getObjectByName('flames'); if (f) { const s = 1 + Math.sin(this.t * 13) * 0.1; f.scale.set(s, 1 + Math.sin(this.t * 9) * 0.2, s); }
      o.scale.setScalar(k > 0.9 ? Math.max(0.01, (1 - k) / 0.1) : Math.min(1, this.t * 3));
      if (p && p.pos.distanceTo(this.pos) < this.heatRadius) warm(ctx, dt * 0.5);
      if ((this.tick -= dt) <= 0) { this.tick = 0.7; for (const e of foes(ctx, this.pos, 2.6)) { try { e.onHit?.({ kind: 'fire', element: 'fire', damage: 1, from: p, dir: _v.copy(e.pos).sub(this.pos).setY(0).normalize().clone(), pos: e.pos.clone() }, ctx); } catch (err) {} } fx(ctx, 'ember', _w.copy(this.pos).setY(this.pos.y + 0.6), { count: 2 }); }
    }
    if (this.t >= this.dur) { if (p && this.kind === 'veil') p._frostVeil = false; try { ctx.despawn?.(this); } catch (e) { this.destroy?.(); } }
  }
}
export const fxPart = {
  id: 'frost_fx', category: 'items', label: 'Frost Effect', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, tags: ['frost'],
  buildMesh: (part, kit) => {
    const g = kit.group();
    const veil = kit.group(); veil.name = 'veil'; g.add(veil); [C.aurora, C.auroraV, C.auroraP].forEach((c, i) => { const r = kit.torus(1.1 + i * 0.12, 0.04, kit.mat(c, { emissive: c, emissiveIntensity: 1, transparent: true, opacity: 0.7 })); r.rotation.x = Math.PI / 2 + (i - 1) * 0.35; r.position.y = 0.2 + i * 0.5; r.castShadow = false; veil.add(r); });
    const bl = kit.group(); bl.name = 'blizzard'; g.add(bl); for (let i = 0; i < 18; i++) { const s = kit.star(0.18, 0.04, kit.mat(C.snow, { transparent: true, opacity: 0.85 })); s.castShadow = false; const a = i * 0.7; s.position.set(Math.cos(a) * (2 + (i % 4)), 0.4 + (i % 5) * 0.5, Math.sin(a) * (2 + (i % 4))); bl.add(s); }
    const br = kit.group(); br.name = 'bridge'; g.add(br); const slab = kit.roundedBox(2.4, 0.3, 8, 0.08, iceM(kit, C.ice, 0.8)); slab.position.set(0, -0.3, 4); br.add(slab); for (let i = 0; i < 4; i++) { const c = iceCrystal(kit, 0.3, C.iceDeep); c.position.set(i % 2 ? 1.1 : -1.1, 0, 1 + i * 2); br.add(c); }
    const he = campfireMesh(kit, 1.1); he.name = 'hearth'; g.add(he);
    const sc = kit.group(); sc.name = 'scarf'; g.add(sc);
    return g;
  },
  colliders: (part) => (part?.props?.kind === 'bridge' ? [{ shape: 'box', offset: [0, -0.3, 4], half: [1.2, 4], h: 0.3, flags: { solid: true, ice: true } }] : []),
  create: (part, ctx) => new FrostFx(part, ctx),
};

// ============================================================ spell icons
const icon = (fn) => (kit) => { const g = kit.group(); g.add(fn(kit, T(kit))); return g; };
// Wave 4: each spell declares its school / card type / aspects (+ rider) itself (the W3 SPELL_META placements, owned here now)
const DECL = {
  frost_blizzard_burst: 'rime|zone|ice,wind', frost_aurora_veil: 'dawn|ward|light,ice', frost_avalanche: 'rime|summon|ice,earth', frost_snow_golem: 'rime|summon|summon,ice',
  frost_ice_bridge: 'rime|shape|ice', frost_hearthglow: 'ember|zone|fire,heal', frost_yodel_echo: 'tempest|bolt|wind', frost_icicle_volley: 'rime|bolt|ice',
};
const declared = (id) => { const r = DECL[id]; if (!r) return {}; const [school, type, asp, rider] = r.split('|'); return { school, type, aspects: asp.split(','), ...(rider ? { rider } : {}) }; };
const SP = (spec) => defineSpell({ franchise: 'frost', ...declared(spec.id), ...spec });

export const SPELLS = [
  SP({ id: 'frost_blizzard_burst', label: 'Blizzard Burst', color: C.ice, glyph: '❄', mana: 35, cooldown: 6, tier: 1, tags: ['ice', 'area', 'freeze'], description: 'A whirling blizzard around you freezes every foe nearby (lasts 4 s)',
    buildMesh: icon((kit) => { const s = kit.star(0.3, 0.06, C.ice); return s; }),
    cast: (p, ctx, aim, lv) => { spawnFx(ctx, p.pos, { kind: 'blizzard', level: lv, dur: 4 }); sfx(ctx, 'freeze', p.pos); fx(ctx, 'ring', p.pos.clone(), { size: 5, color: C.ice }); return true; } }),
  SP({ id: 'frost_aurora_veil', label: 'Aurora Veil', color: C.aurora, glyph: 'V', mana: 30, cooldown: 10, tier: 1, tags: ['shield', 'aurora', 'warmth'], description: 'Shimmering aurora rings that erase enemy shots and keep you warm for 6 s',
    buildMesh: icon((kit) => kit.torus(0.22, 0.05, glowM(kit, C.aurora, 1))),
    cast: (p, ctx, aim, lv) => { spawnFx(ctx, p.pos, { kind: 'veil', level: lv, dur: 5 + lv }); sfx(ctx, 'cast', p.pos, { pitch: 1.3 }); return true; } }),
  SP({ id: 'frost_avalanche', label: 'Avalanche', color: C.snow, glyph: 'A', mana: 45, cooldown: 8, tier: 2, tags: ['snow', 'boulder', 'push'], description: 'Summon three rolling giant snowballs that thunder forward and bowl over foes',
    buildMesh: icon((kit) => { const s = ball(kit, 0.25, C.snow); s.position.y = 0.25; return s; }),
    cast: (p, ctx, aim, lv) => { const f = facing(p); for (const a of [-0.35, 0, 0.35]) { const d = new THREE.Vector3(Math.sin(p.yaw + a), 0, Math.cos(p.yaw + a)); try { const e = ctx.spawn('frost_giant_snowball', { pos: [p.pos.x + d.x * 2, p.pos.y + 0.5, p.pos.z + d.z * 2], props: { size: 0.7 + lv * 0.1, pack: false } }); if (e?.body) { e.body.vel.set(d.x * 14, 3, d.z * 14); e.lastTouch = 'player'; e.thrownT = 3; e.wake?.(); } } catch (err) {} } sfx(ctx, 'roar', p.pos, { pitch: 0.5 }); fx(ctx, 'snowpuff', p.pos.clone().addScaledVector(f, 2), { count: 16 }); return true; } }),
  SP({ id: 'frost_snow_golem', label: 'Snow Golem', color: C.snowShade, glyph: 'G', mana: 60, cooldown: 25, tier: 2, tags: ['summon', 'golem', 'ally'], description: 'Pack a snow golem buddy out of thin air: it fights beside you for 30 s',
    buildMesh: icon((kit) => { const g = kit.group(); const a = ball(kit, 0.2, C.snow); a.position.y = 0.2; g.add(a); const b = ball(kit, 0.14, C.snow); b.position.y = 0.5; g.add(b); return g; }),
    cast: (p, ctx, aim, lv) => { const f = facing(p); try { ctx.spawn('frost_snow_golem', { pos: [p.pos.x + f.x * 2, p.pos.y + 0.3, p.pos.z + f.z * 2], yaw: (p.yaw * 180) / Math.PI, props: { life: 20 + lv * 10 } }); } catch (e) { return false; } fx(ctx, 'snowpuff', p.pos.clone().addScaledVector(f, 2), { count: 20 }); sfx(ctx, 'cast', p.pos); return true; } }),
  SP({ id: 'frost_ice_bridge', label: 'Ice Bridge', color: C.iceDeep, glyph: '=', mana: 30, cooldown: 4, tier: 1, tags: ['ice', 'platform', 'travel'], description: 'Freeze an 8 m slippery ice bridge out in front of you for 8 s',
    buildMesh: icon((kit) => kit.roundedBox(0.5, 0.1, 0.3, 0.03, iceM(kit))),
    cast: (p, ctx, aim, lv) => { const f = facing(p); spawnFx(ctx, _v.set(p.pos.x + f.x * 0.8, p.pos.y, p.pos.z + f.z * 0.8), { kind: 'bridge', level: lv, dur: 6 + lv * 2, yaw: p.yaw }); sfx(ctx, 'freeze', p.pos); return true; } }),
  SP({ id: 'frost_hearthglow', label: 'Hearthglow', color: C.ember, glyph: 'H', mana: 25, cooldown: 12, tier: 0, tags: ['fire', 'warmth', 'campfire'], description: 'Conjure a crackling campfire at your feet: warms you up and scorches frosty foes for 10 s',
    buildMesh: icon((kit) => kit.cone(0.18, 0.4, glowM(kit, C.ember, 1), 7)),
    cast: (p, ctx, aim, lv) => { spawnFx(ctx, p.pos, { kind: 'hearth', level: lv, dur: 8 + lv * 2 }); sfx(ctx, 'fire', p.pos); warm(ctx, 0.3); return true; } }),
  SP({ id: 'frost_yodel_echo', label: 'Yodel Echo', color: C.gold, glyph: 'Y', mana: 20, cooldown: 2.5, tier: 0, tags: ['sound', 'shockwave', 'push'], description: 'YODEL-AY-HEE-HOO! Three echo rings blast forward, knocking foes flying',
    buildMesh: icon((kit) => kit.torus(0.2, 0.05, glowM(kit, C.gold, 0.8))),
    cast: (p, ctx, aim, lv) => { const d = aim?.dir?.lengthSq?.() > 0 ? aim.dir.clone().normalize() : facing(p); for (let i = 0; i < 2 + lv; i++) { try { ctx.combat.fire('frost_echo_note', { from: chest(p).addScaledVector(d, 0.5 + i * 0.6), dir: d, owner: p, speedMul: 1 + i * 0.15 }); } catch (e) {} } sfx(ctx, 'whistle', p.pos, { pitch: 0.9 }); return true; } }),
  SP({ id: 'frost_icicle_volley', label: 'Icicle Volley', color: C.ice, glyph: 'I', mana: 25, cooldown: 1.5, tier: 1, tags: ['ice', 'projectile', 'pierce'], description: 'A fan of five icicle javelins that pierce and freeze',
    buildMesh: icon((kit) => { const c = kit.cone(0.08, 0.5, iceM(kit), 6); return c; }),
    cast: (p, ctx, aim, lv) => { const base = aim?.dir?.lengthSq?.() > 0 ? Math.atan2(aim.dir.x, aim.dir.z) : p.yaw; for (let i = -2; i <= 2; i++) { const a = base + i * 0.14; try { ctx.combat.fire('frost_icicle_javelin', { from: chest(p), dir: new THREE.Vector3(Math.sin(a), 0.05, Math.cos(a)), owner: p }); } catch (e) {} } sfx(ctx, 'freeze', p.pos, { pitch: 1.4 }); return true; } }),
].filter(Boolean);
