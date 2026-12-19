// realm spells (defineSpell): elemental bolts, chain lightning, heals, summons, walls, polymorph, meteors, novas...
import * as THREE from 'three';
import { defineSpell, defineProjectile } from '../../systems/api.js';
import { MASK } from '../../core/constants.js';
import { C, R, glowMat, curse } from './common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst(k, p, o); } catch (e) {} };
const snd = (ctx, n, o) => { try { ctx.audio?.play(n, o); } catch (e) {} };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const chest = (p) => V(p.pos.x, p.pos.y + 1.1, p.pos.z);
const fwdOf = (p) => V(Math.sin(p.yaw), 0, Math.cos(p.yaw));
const foes = (ctx, pos, r) => { try { return ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || []; } catch (e) { return []; } };
function aimYaw(p, aim) { return aim?.entity ? Math.atan2(aim.entity.pos.x - p.pos.x, aim.entity.pos.z - p.pos.z) : p.yaw; }
function fan(ctx, p, aim, proj, n, spread) {
  const y = aimYaw(p, aim), from = chest(p).addScaledVector(fwdOf(p), 0.6);
  for (let i = 0; i < n; i++) { const a = y + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0); ctx.combat?.fire(proj, { from, dir: V(Math.sin(a), 0, Math.cos(a)), owner: p }); }
  return true;
}
function hitAll(ctx, p, list, hit) { for (const e of list) { try { e.onHit?.({ from: p, dir: V(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize(), pos: e.pos.clone(), ...hit }, ctx); } catch (er) { console.error(er); } } }
function groundAhead(ctx, p, d) {
  const x = p.pos.x + Math.sin(p.yaw) * d, z = p.pos.z + Math.cos(p.yaw) * d;
  let y = p.pos.y; try { const g = ctx.world?.groundAt?.(x, z, p.pos.y + 2, 6); if (g) y = g.y; } catch (e) {}
  return [x, y, z];
}
const icon = (c, shape) => (kit) => {
  const F = R(kit); const g = kit.group();
  if (shape === 'flame') { const f = kit.cone(0.1, 0.24, glowMat(F, c, 1), 8); f.position.set(0, -0.3, 0.05); g.add(f); }
  else if (shape === 'bolt') { for (let i = 0; i < 3; i++) { const b = kit.box(0.05, 0.12, 0.03, glowMat(F, c, 1)); b.position.set((i % 2 ? 0.04 : -0.04), -0.38 + i * 0.09, 0.05); b.rotation.z = i % 2 ? -0.5 : 0.5; g.add(b); } }
  else if (shape === 'heart') { const h = kit.heart(0.18, F.m(c)); h.position.set(0, -0.36, 0.04); g.add(h); }
  else if (shape === 'shard') { const s = kit.cone(0.06, 0.24, glowMat(F, c, 1), 5); s.position.set(0, -0.36, 0.05); g.add(s); }
  else { const s = kit.star(0.08, 0.03, F.m(c), {}); s.position.set(0, -0.36, 0.05); g.add(s); }
  return g;
};

// spell-only projectiles
const P_SUN = defineProjectile({ id: 'realm_sunbeam', franchise: 'realm', speed: 55, radius: 0.3, life: 0.9, pierce: 8, hit: { kind: 'magic', damage: 3, element: 'fire' }, trail: 'sparkle', color: C.gold,
  buildMesh: (kit) => { const F = R(kit); const g = kit.group(); const b = kit.box(0.2, 0.2, 1.6, glowMat(F, C.gold, 1.3)); b.castShadow = false; g.add(b); return g; } });
export const SPELL_PROJECTILES = [P_SUN];

// Wave 4: each spell declares its school / card type / aspects (+ rider) itself (the W3 SPELL_META placements, owned here now)
const DECL = {
  realm_fireball: 'ember|bolt|fire|splitOnWall',
  realm_ice_bolt: 'rime|bolt|ice|iceWalk',
  realm_lightning_chain: 'tempest|bolt|shock|chargePuddle',
  realm_heal: 'dawn|ward|heal|manaRegen',
  realm_summon_familiar: 'ember|summon|summon,fire',
  realm_stone_wall: 'grove|shape|earth,shield',
  realm_polymorph: 'dusk|charm|arcane',
  realm_feather_fall: 'tempest|move|wind,gravity',
  realm_meteor_rain: 'ember|zone|fire|walkLine',
  realm_flame_ring: 'ember|zone|fire|flameRing',
  realm_frost_nova: 'rime|zone|ice|iceRing',
  realm_thunderclap: 'tempest|zone|shock|chargeAround',
  realm_arcane_missiles: 'dusk|bolt|arcane',
  realm_bloom_roots: 'grove|charm|nature,earth',
  realm_blink: 'dusk|move|blink|toAim',
  realm_sunlance: 'dawn|bolt|light,fire',
  realm_gust: 'tempest|bolt|wind|updraftSelf',
};
const declared = (id) => { const r = DECL[id]; if (!r) return {}; const [school, type, asp, rider] = r.split('|'); return { school, type, aspects: asp.split(','), ...(rider ? { rider } : {}) }; };
const SP = (spec) => defineSpell({ franchise: 'realm', ...declared(spec.id), ...spec });
export const SPELLS = [
  SP({ id: 'realm_fireball', label: 'Ember Fireball', color: C.ember, glyph: 'F', mana: 20, cooldown: 0.7, tier: 0, tags: ['fire'], description: 'Exploding fireball (more fireballs per level)', buildMesh: icon(C.ember, 'flame'),
    cast: (p, ctx, aim, lv) => fan(ctx, p, aim, 'realm_fireball', lv, 0.35) }),
  SP({ id: 'realm_ice_bolt', label: 'Ice Bolt', color: C.frost, glyph: 'I', mana: 15, cooldown: 0.5, tier: 0, tags: ['ice', 'frost'], description: 'Piercing shard that freezes foes', buildMesh: icon(C.frost, 'shard'),
    cast: (p, ctx, aim, lv) => fan(ctx, p, aim, 'realm_ice_bolt', lv, 0.25) }),
  SP({ id: 'realm_lightning_chain', label: 'Lightning Chain', color: C.storm, glyph: 'L', mana: 30, cooldown: 1.2, tier: 1, tags: ['lightning', 'storm', 'shock'], description: 'Strikes the nearest foe and arcs to others', buildMesh: icon(C.storm, 'bolt'),
    cast: (p, ctx, aim, lv) => {
      const all = foes(ctx, p.pos, 16); if (!all.length) { toast(ctx, 'No target in range'); return false; }
      let cur = aim?.entity && !aim.entity.dead ? aim.entity : all.sort((a, b) => a.pos.distanceToSquared(p.pos) - b.pos.distanceToSquared(p.pos))[0];
      const hitSet = new Set(); let from = chest(p);
      for (let i = 0; i < 2 + lv && cur; i++) {
        hitSet.add(cur); const to = V(cur.pos.x, cur.pos.y + 0.6, cur.pos.z);
        for (let k = 1; k <= 5; k++) fx(ctx, 'shock', from.clone().lerp(to, k / 5), { count: 2, color: C.storm });
        try { cur.onHit?.({ kind: 'shock', damage: 2, element: 'storm', chained: true, from: p, dir: to.clone().sub(from).setY(0).normalize(), pos: to }, ctx); } catch (e) {}
        from = to; const nx = foes(ctx, cur.pos, 7).filter((e) => !hitSet.has(e)); cur = nx[0] || null;
      }
      snd(ctx, 'zap', { pos: p.pos }); try { ctx.camera?.shake?.(0.15, 150); } catch (e) {} return true;
    } }),
  SP({ id: 'realm_heal', label: 'Hearth Mend', color: 0xff7ab8, glyph: '+', mana: 35, cooldown: 3, tier: 0, tags: ['heal'], description: 'Restore hearts (more per level)', buildMesh: icon(0xff7ab8, 'heart'),
    cast: (p, ctx, aim, lv) => { const g = ctx.game; if (g && g.hearts >= g.maxHearts) { toast(ctx, 'Already at full health'); return false; } try { g?.heal?.(lv); ctx.events?.emit('heal', { hearts: g?.hearts }); } catch (e) {} fx(ctx, 'sparkle', chest(p), { count: 20, color: 0xff7ab8 }); fx(ctx, 'ring', p.pos.clone(), { color: 0xff7ab8, size: 1.5 }); snd(ctx, 'heal', { pos: p.pos }); return true; } }),
  SP({ id: 'realm_summon_familiar', label: 'Summon Familiar', color: C.purpleLight, glyph: 'S', mana: 40, cooldown: 4, tier: 1, tags: ['summon', 'owl'], description: 'A little ember-owl fights beside you for 20 s', buildMesh: icon(C.purpleLight),
    cast: (p, ctx, aim, lv) => {
      const n = ctx.world?.entitiesInRadius?.(p.pos, 200, (e) => e.isRealmSummon && !e.dead)?.length ?? 0; if (n >= 6) { toast(ctx, 'Too many familiars!'); return false; }
      for (let i = 0; i < (lv >= 3 ? 2 : 1); i++) ctx.spawn?.('realm_familiar', { pos: [p.pos.x + (i ? -1 : 1), p.pos.y + 1.6, p.pos.z], props: { level: lv } });
      fx(ctx, 'magic', chest(p), { count: 20, color: C.purpleLight }); return true;
    } }),
  SP({ id: 'realm_stone_wall', label: 'Stone Wall', color: C.stone, glyph: 'W', mana: 30, cooldown: 2, tier: 1, tags: ['earth', 'wall', 'platform'], description: 'Raise a stone wall (cover or a step up) for 10 s',
    cast: (p, ctx) => { const pos = groundAhead(ctx, p, 2.6); const e = ctx.spawn?.('realm_stone_wall', { pos, yawRad: p.yaw }); fx(ctx, 'dust', V(...pos), { count: 16, speed: 4 }); snd(ctx, 'pound', { pos: V(...pos) }); return !!e; } }),
  SP({ id: 'realm_polymorph', label: 'Polymorph', color: 0xf5f0e6, glyph: 'P', mana: 45, cooldown: 5, tier: 2, tags: ['sheep', 'transform'], description: 'Turn a foe into a harmless sheep for 6 s (bosses resist)',
    cast: (p, ctx, aim) => {
      let t = aim?.entity && !aim.entity.dead ? aim.entity : null;
      if (!t) { const f = fwdOf(p); t = foes(ctx, p.pos, 12).filter((e) => (e.pos.x - p.pos.x) * f.x + (e.pos.z - p.pos.z) * f.z > 0).sort((a, b) => a.pos.distanceToSquared(p.pos) - b.pos.distanceToSquared(p.pos))[0]; }
      if (!t) { toast(ctx, 'No target'); return false; }
      if (t.isBoss || t.noPolymorph) { toast(ctx, 'The foe shrugs off the spell!'); fx(ctx, 'poof', t.pos.clone(), { count: 8 }); return true; }
      const type = t.part?.type; if (!type) return false;
      const pos = [t.pos.x, t.pos.y, t.pos.z];
      const s = ctx.spawn?.('realm_sheep', { pos, yawRad: t.yaw, props: { restore: type, restoreProps: t.part?.props || {}, restoreYaw: t.yaw } });
      if (!s) return false;
      t.quietDeath = true; try { ctx.despawn?.(t); } catch (e) {}
      fx(ctx, 'poof', V(...pos), { count: 16 }); fx(ctx, 'magic', V(pos[0], pos[1] + 1, pos[2]), { count: 12 }); return true;
    } }),
  SP({ id: 'realm_feather_fall', label: 'Feather Fall', color: 0xffffff, glyph: 'v', mana: 20, cooldown: 2, tier: 0, tags: ['float', 'glide'], description: 'Drift gently down for 8 s',
    cast: (p, ctx) => { curse(ctx, 'feather', 8); fx(ctx, 'sparkle', chest(p), { count: 14, color: 0xffffff }); return true; } }),
  SP({ id: 'realm_meteor_rain', label: 'Meteor Rain', color: 0xff5a1f, glyph: 'M', mana: 60, cooldown: 6, tier: 3, tags: ['fire', 'meteor'], description: 'Rain burning meteors on the area ahead', buildMesh: icon(0xff5a1f, 'flame'),
    cast: (p, ctx, aim, lv) => {
      const c = aim?.entity ? aim.entity.pos.clone() : p.pos.clone().addScaledVector(fwdOf(p), 7);
      const n = 4 + lv * 2;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random(), r = Math.random() * 4; const from = V(c.x + Math.sin(a) * r - 3, c.y + 14 + i * 1.5, c.z + Math.cos(a) * r - 3); const dir = V(3, -14, 3).normalize(); ctx.combat?.fire('realm_meteor', { from, dir, owner: p, speedMul: 0.8 + Math.random() * 0.3 }); }
      snd(ctx, 'roar', { pos: c, pitch: 0.6 }); return true;
    } }),
  SP({ id: 'realm_flame_ring', label: 'Ring of Fire', color: C.flame, glyph: 'O', mana: 35, cooldown: 3, tier: 1, tags: ['fire', 'nova'], description: 'Burst of flame all around you',
    cast: (p, ctx, aim, lv) => { const r = 3 + lv * 0.6; hitAll(ctx, p, foes(ctx, p.pos, r), { kind: 'fire', damage: 1 + lv, element: 'fire', knock: 5 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; fx(ctx, 'fire', V(p.pos.x + Math.sin(a) * r * 0.8, p.pos.y + 0.4, p.pos.z + Math.cos(a) * r * 0.8), { count: 3 }); } fx(ctx, 'ring', p.pos.clone(), { color: C.ember, size: r }); snd(ctx, 'fire', { pos: p.pos }); return true; } }),
  SP({ id: 'realm_frost_nova', label: 'Frost Nova', color: 0xcff4ff, glyph: '*', mana: 35, cooldown: 4, tier: 1, tags: ['ice', 'nova', 'freeze'], description: 'Freeze every foe around you', buildMesh: icon(0xcff4ff, 'shard'),
    cast: (p, ctx, aim, lv) => { const r = 4 + lv; hitAll(ctx, p, foes(ctx, p.pos, r), { kind: 'ice', damage: 1, element: 'frost' }); fx(ctx, 'ice', chest(p), { count: 30, speed: 7 }); fx(ctx, 'ring', p.pos.clone(), { color: C.frost, size: r }); snd(ctx, 'freeze', { pos: p.pos }); return true; } }),
  SP({ id: 'realm_thunderclap', label: 'Thunderclap', color: C.storm, glyph: '!', mana: 30, cooldown: 3, tier: 2, tags: ['lightning', 'stun'], description: 'Deafening clap: shocks and stuns everything nearby', buildMesh: icon(C.storm, 'bolt'),
    cast: (p, ctx, aim, lv) => { hitAll(ctx, p, foes(ctx, p.pos, 5 + lv), { kind: 'shock', damage: 1, element: 'storm', chained: true, knock: 4 }); fx(ctx, 'shock', chest(p), { count: 24, speed: 8 }); fx(ctx, 'ring', p.pos.clone(), { color: C.storm, size: 5 + lv }); snd(ctx, 'zap', { pos: p.pos, pitch: 0.6 }); try { ctx.camera?.shake?.(0.3, 250); } catch (e) {} return true; } }),
  SP({ id: 'realm_arcane_missiles', label: 'Arcane Missiles', color: C.purple, glyph: 'A', mana: 25, cooldown: 1.2, tier: 0, tags: ['magic', 'homing'], description: 'Volley of homing purple missiles',
    cast: (p, ctx, aim, lv) => fan(ctx, p, aim, 'realm_arcane_missile', 2 + lv, 1.4) }),
  SP({ id: 'realm_bloom_roots', label: 'Bramble Roots', color: C.bloom, glyph: 'R', mana: 30, cooldown: 4, tier: 1, tags: ['nature', 'root', 'bloom'], description: 'Roots erupt and hold nearby foes in place',
    cast: (p, ctx, aim, lv) => { const list = foes(ctx, p.pos, 7 + lv * 2); for (const e of list) { if (typeof e.rootT === 'number') { e.rootT = 3 + lv; fx(ctx, 'leaf', e.pos.clone(), { count: 10 }); } else hitAll(ctx, p, [e], { kind: 'magic', damage: 1, element: 'bloom' }); } fx(ctx, 'leaf', p.pos.clone(), { count: 20, speed: 5 }); snd(ctx, 'cast', { pos: p.pos, pitch: 0.7 }); return true; } }),
  SP({ id: 'realm_blink', label: 'Arcane Blink', color: 0xd0b8ff, glyph: '>', mana: 20, cooldown: 1.5, tier: 1, tags: ['teleport', 'dash'], description: 'Teleport a short hop forward',
    cast: (p, ctx) => {
      const o = chest(p), d = fwdOf(p); let dist = 6;
      try { const h = ctx.world?.raycast?.(o, d, 6, MASK.SOLID); if (h) dist = Math.max(0, h.dist - 0.6); } catch (e) {}
      if (dist < 0.8) return false;
      fx(ctx, 'magic', o, { count: 12, color: 0xd0b8ff }); p.pos.addScaledVector(d, dist); if (p.vel) p.vel.y = Math.max(p.vel.y, 2); fx(ctx, 'magic', chest(p), { count: 12, color: 0xd0b8ff }); snd(ctx, 'whoosh', { pos: p.pos }); return true;
    } }),
  SP({ id: 'realm_sunlance', label: 'Sun Lance', color: C.gold, glyph: '|', mana: 40, cooldown: 2.5, tier: 2, tags: ['light', 'beam', 'pierce'], description: 'A piercing beam of sunlight through every foe in a line',
    cast: (p, ctx, aim) => { ctx.combat?.fire('realm_sunbeam', { from: chest(p).addScaledVector(fwdOf(p), 0.8), dir: V(Math.sin(aimYaw(p, aim)), 0, Math.cos(aimYaw(p, aim))), owner: p }); snd(ctx, 'laser', { pos: p.pos }); return true; } }),
  SP({ id: 'realm_gust', label: 'Gale Gust', color: 0xcfeee0, glyph: '~', mana: 20, cooldown: 1.5, tier: 0, tags: ['wind', 'push'], description: 'Blast foes and props away from you',
    cast: (p, ctx) => {
      const f = fwdOf(p);
      for (const e of ctx.world?.entitiesInRadius?.(p.pos, 7, (e) => e.isActor && !e.dead && !e.isProjectile && e !== p) || []) {
        const d = V(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z); const l = d.length() || 1; if (d.dot(f) / l < 0.2) continue; d.divideScalar(l);
        if (e.isProp && e.impulse) e.impulse(V(d.x * 12, 6, d.z * 12), 'player'); else if (e.body?.vel && !e.isBoss) { e.body.vel.x += d.x * 14; e.body.vel.z += d.z * 14; e.body.vel.y = Math.max(e.body.vel.y, 6); e.body.grounded = false; }
      }
      for (let i = 1; i < 6; i++) fx(ctx, 'poof', chest(p).addScaledVector(f, i), { count: 2 }); snd(ctx, 'whoosh', { pos: p.pos }); return true;
    } }),
];
