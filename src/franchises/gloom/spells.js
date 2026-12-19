// gloom spells (defineSpell): Blink, Spirit Ally, Fear Shout, Levitate, Moonbeam, Swap Places, Curse of Pumpkins, Bone Bridge, Wisp Swarm, Veil Step.
import * as THREE from 'three';
import { defineSpell as defineSpell0 } from '../../systems/api.js';
// Wave 4: each spell declares its school / card type / aspects (+ rider) itself (the W3 SPELL_META placements, owned here now)
const SDECL = { gloom_blink: 'dusk|move|blink,shadow|behindTarget', gloom_spirit_ally: 'dusk|summon|summon,shadow', gloom_fear_shout: 'dusk|charm|shadow', gloom_levitate: 'dusk|move|gravity,shadow|shadePool',
  gloom_moonbeam: 'dusk|bolt|light,shadow', gloom_swap_places: 'dusk|move|blink', gloom_pumpkin_curse: 'dusk|charm|shadow,nature', gloom_bone_bridge: 'dusk|shape|shadow,earth', gloom_wisp_swarm: 'dusk|summon|shadow,summon',
  gloom_veil_step: 'dusk|trick|shadow,blink', gloom_ghost_flash: 'dawn|zone|light' };
const sDeclared = (id) => { const r = SDECL[id]; if (!r) return {}; const [school, type, asp, rider] = r.split('|'); return { school, type, aspects: asp.split(','), ...(rider ? { rider } : {}) }; };
const defineSpell = (o) => defineSpell0({ ...sDeclared(o.id), ...o });
import { MASK } from '../../core/constants.js';
import { GL, gk, emis, pumpkin, ghost, wisp } from './models.js';
import { fearEnemy, stunEnemy } from './enemies_base.js';
import { toggleVeil } from './veil.js';

const FR = 'gloom';
const _v = new THREE.Vector3(), _o = new THREE.Vector3();
const fx = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };
const fdir = (p, aim) => (aim?.dir ? _v.set(aim.dir.x, 0, aim.dir.z) : _v.set(Math.sin(p.yaw), 0, Math.cos(p.yaw))).normalize();
const enemiesNear = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying) || [];
function frontEnemy(ctx, p, aim, range = 14) {
  if (aim?.entity && !aim.entity.dead && aim.entity.isEnemy) return aim.entity;
  const f = fdir(p, aim); let best = null, bs = -1;
  for (const e of enemiesNear(ctx, p.pos, range)) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; const c = (dx * f.x + dz * f.z) / d; const s = c - d / (range * 2); if (c > 0.4 && s > bs) { bs = s; best = e; } }
  return best;
}
const icon = (fn) => (kit) => { const F = gk(kit); const g = fn(kit, F); g.position.set(0, -0.3, 0.06); g.scale.setScalar(0.7); return g; };

export const blink = defineSpell({ id: 'gloom_blink', franchise: FR, label: 'Shadow Blink', color: GL.lilac, glyph: '⇢', mana: 20, cooldown: 0.8, tier: 0, tags: ['teleport', 'dash'],
  description: 'Vanish in a puff of bats and reappear up to 6 m ahead (8 / 10 m at higher levels)',
  buildMesh: icon((kit, F) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const s = kit.sphere(0.08 - i * 0.015, emis(F, GL.lilac, 1)); s.position.set(-0.15 + i * 0.15, 0.2, 0); g.add(s); } return g; }),
  cast(p, ctx, aim, level) {
    const f = fdir(p, aim).clone(); const dist = 4 + level * 2; _o.set(p.pos.x, p.pos.y + 0.8, p.pos.z);
    let d = dist; try { const h = ctx.world?.raycast?.(_o, f, dist, MASK.SOLID); if (h) d = Math.max(0, h.dist - 0.6); } catch (e) {}
    if (d < 0.5) return false;
    fx(ctx, 'poof', _o.clone(), { count: 14, color: GL.plum });
    const to = new THREE.Vector3(p.pos.x + f.x * d, p.pos.y + 0.15, p.pos.z + f.z * d);
    const keep = p.vel ? p.vel.clone() : null; p.teleport?.(to, p.yaw); if (keep && p.vel) { p.vel.x = keep.x; p.vel.z = keep.z; }
    fx(ctx, 'magic', to.clone().setY(to.y + 0.8), { count: 16, color: GL.lilac }); sfx(ctx, 'whoosh', { pos: to, pitch: 1.6 }); return true;
  } });
export const spiritAlly = defineSpell({ id: 'gloom_spirit_ally', franchise: FR, label: 'Spirit Ally', color: 0xc8ffd8, glyph: '❁', mana: 45, cooldown: 6, tier: 0, tags: ['summon', 'ghost', 'pet'],
  description: 'Summon a friendly ghost that bonks nearby enemies for 14 s (max 2)',
  buildMesh: icon((kit, F) => { const gh = ghost(kit, F, 0.22, { color: 0xc8ffd8 }); return gh.g; }),
  cast(p, ctx, aim, level) {
    const mine = ctx.entities?.filter?.((e) => e.part?.type === 'gloom_spirit_ally' && e.alive !== false) || [];
    if (mine.length >= 2) mine[0].destroy?.();
    const e = ctx.spawn?.('gloom_spirit_ally', { pos: [p.pos.x, p.pos.y + 1.4, p.pos.z], props: { level } });
    fx(ctx, 'magic', new THREE.Vector3(p.pos.x, p.pos.y + 1.4, p.pos.z), { count: 20, color: 0xc8ffd8 }); return !!e;
  } });
export const fearShout = defineSpell({ id: 'gloom_fear_shout', franchise: FR, label: 'Fear Shout', color: GL.red, glyph: '!', mana: 30, cooldown: 4, tier: 0, tags: ['scare', 'boo', 'crowd'],
  description: 'BOO! Enemies within 8 m flee in fright',
  buildMesh: icon((kit, F) => { const g = kit.group(); const m = kit.torus(0.12, 0.04, F.m(GL.red)); m.position.y = 0.05; g.add(m); return g; }),
  cast(p, ctx, aim, level) {
    const c = new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z); fx(ctx, 'ring', c, { size: 8, color: GL.red }); fx(ctx, 'ring', c, { size: 5, color: GL.lilac }); sfx(ctx, 'roar', { pos: c, pitch: 1.2 });
    try { ctx.camera?.shake?.(0.2, 200); } catch (e) {}
    for (const e of enemiesNear(ctx, p.pos, 6 + level * 2)) fearEnemy(e, 2 + level, p.pos); return true;
  } });
export const levitate = defineSpell({ id: 'gloom_levitate', franchise: FR, label: 'Moonlit Levitate', color: 0xb79cff, glyph: '↑', mana: 30, cooldown: 3, tier: 0, tags: ['float', 'fly', 'hover'],
  description: 'Float gently upward and drift for 4 s (longer at higher levels)',
  buildMesh: icon((kit, F) => { const g = kit.group(); const f = kit.blob(0.14, F.m(GL.ghost), undefined, 1, 0.5, 1); f.position.y = 0.1; g.add(f); const r = kit.sparkleRing(0.18, GL.lilac); r.position.y = 0.05; g.add(r); return g; }),
  cast(p, ctx, aim, level) { const e = ctx.spawn?.('gloom_aura', { pos: [p.pos.x, p.pos.y, p.pos.z], props: { kind: 'levitate', target: p, life: 3 + level, level } }); sfx(ctx, 'powerup', { pos: p.pos, pitch: 1.5 }); return !!e; } });
export const moonbeam = defineSpell({ id: 'gloom_moonbeam', franchise: FR, label: 'Moonbeam', color: 0xfff4c2, glyph: '☾', mana: 35, cooldown: 2, tier: 1, tags: ['light', 'beam', 'ghost'],
  description: 'A piercing ray of moonlight: hits everything in a line (ghosts take double)',
  buildMesh: icon((kit, F) => { const g = kit.group(); const m = kit.sphere(0.13, emis(F, 0xfff4c2, 1)); m.scale.z = 0.3; g.add(m); return g; }),
  cast(p, ctx, aim, level) {
    const f = fdir(p, aim).clone(); const o = new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z); const len = 14;
    for (let i = 1; i <= 10; i++) fx(ctx, 'sparkle', o.clone().addScaledVector(f, (i / 10) * len), { count: 3, color: 0xfff4c2 });
    sfx(ctx, 'laser', { pos: o, pitch: 0.8 });
    for (const e of enemiesNear(ctx, o.clone().addScaledVector(f, len / 2), len / 2 + 1)) {
      _v.set(e.pos.x - o.x, 0, e.pos.z - o.z); const t = _v.x * f.x + _v.z * f.z; if (t < 0 || t > len) continue;
      const off = Math.hypot(_v.x - f.x * t, _v.z - f.z * t); if (off > 1.3) continue;
      try { e.onHit?.({ kind: 'magic', damage: level, element: 'light', from: p, dir: f.clone(), pos: e.pos.clone() }, ctx); } catch (err) {}
    }
    return true;
  } });
export const swapPlaces = defineSpell({ id: 'gloom_swap_places', franchise: FR, label: 'Swap Places', color: 0x6ad8ff, glyph: '⇄', mana: 25, cooldown: 2, tier: 1, tags: ['teleport', 'trick'],
  description: 'Trade places with the enemy (or carryable prop) you are facing, up to 15 m away',
  buildMesh: icon((kit, F) => { const g = kit.group(); for (const sx of [-1, 1]) { const a = kit.cone(0.07, 0.15, emis(F, 0x6ad8ff, 1), 3); a.rotation.z = sx * Math.PI / 2; a.position.set(sx * 0.1, 0.1 + sx * 0.06, 0); g.add(a); } return g; }),
  cast(p, ctx, aim, level) {
    let t = frontEnemy(ctx, p, aim, 15);
    if (!t) { const f = fdir(p, aim); for (const e of ctx.world?.entitiesInRadius?.(p.pos, 15, (e) => e.isProp && !e.carriedBy) || []) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; if ((dx * f.x + dz * f.z) / (Math.hypot(dx, dz) || 1) > 0.6) { t = e; break; } } }
    if (!t || t.boss) return false;
    const a = p.pos.clone(), b = t.pos.clone();
    fx(ctx, 'magic', a.clone().setY(a.y + 1), { count: 14, color: 0x6ad8ff }); fx(ctx, 'magic', b.clone().setY(b.y + 0.6), { count: 14, color: 0x6ad8ff });
    p.teleport?.(b.clone().setY(b.y + 0.1), p.yaw);
    if (t.setPose) t.setPose(a); else t.pos.copy(a);
    if (t.home && t.isEnemy && !t.noPhysics) { /* keep their patrol home */ }
    stunEnemy(t, 1); sfx(ctx, 'whoosh', { pos: a, pitch: 1.3 }); return true;
  } });
export const pumpkinCurse = defineSpell({ id: 'gloom_pumpkin_curse', franchise: FR, label: 'Curse of Pumpkins', color: GL.pumpkin, glyph: '⬡', mana: 30, cooldown: 3, tier: 1, tags: ['curse', 'pumpkin', 'confuse'],
  description: 'Pop a pumpkin over an enemy\'s head: it stumbles around confused for 5 s, then the pumpkin bursts for damage',
  buildMesh: icon((kit, F) => pumpkin(kit, F, 0.14)),
  cast(p, ctx, aim, level) {
    const t = frontEnemy(ctx, p, aim, 12); if (!t) return false;
    ctx.spawn?.('gloom_aura', { pos: [t.pos.x, t.pos.y, t.pos.z], props: { kind: 'curse', target: t, life: 4 + level, level } });
    fx(ctx, 'confetti', t.pos.clone().setY(t.pos.y + 1.5), { count: 10 }); sfx(ctx, 'powerup', { pos: t.pos, pitch: 0.7 }); return true;
  } });
export const boneBridge = defineSpell({ id: 'gloom_bone_bridge', franchise: FR, label: 'Raise Bone Bridge', color: GL.bone, glyph: '═', mana: 40, cooldown: 5, tier: 1, tags: ['bridge', 'platform', 'build'],
  description: 'Rattle up a 7 m bridge of ribs in front of you for 9 s',
  buildMesh: icon((kit, F) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const b = kit.capsule(0.03, 0.2, F.m(GL.bone)); b.rotation.z = Math.PI / 2; b.position.set(0.12, 0.05 + i * 0.1, 0); g.add(b); } return g; }),
  cast(p, ctx, aim, level) {
    const f = fdir(p, aim); const yaw = Math.atan2(f.x, f.z);
    const e = ctx.spawn?.('gloom_bone_bridge_temp', { pos: [p.pos.x + f.x * 0.6, p.pos.y - 0.32, p.pos.z + f.z * 0.6], yawRad: yaw, props: { life: 6 + level * 3 } });
    sfx(ctx, 'break', { pos: p.pos, pitch: 1.6 }); fx(ctx, 'debris', p.pos.clone(), { count: 10, color: GL.bone }); return !!e;
  } });
export const wispSwarm = defineSpell({ id: 'gloom_wisp_swarm', franchise: FR, label: 'Wisp Swarm', color: GL.slime, glyph: '∴', mana: 30, cooldown: 1.5, tier: 0, tags: ['homing', 'magic', 'missiles'],
  description: 'Release 3 seeking wisps (5 at level 3)',
  buildMesh: icon((kit, F) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const w = wisp(kit, F, 0.05); w.position.set(-0.1 + i * 0.1, 0.05 + (i % 2) * 0.08, 0); g.add(w); } return g; }),
  cast(p, ctx, aim, level) {
    const n = 2 + level; const base = Math.atan2(fdir(p, aim).x, _v.z);
    for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * 0.35; ctx.combat?.fire?.('gloom_wisp_bolt', { from: new THREE.Vector3(p.pos.x, p.pos.y + 1.2, p.pos.z), dir: new THREE.Vector3(Math.sin(a), 0.2, Math.cos(a)), owner: p }); }
    return true;
  } });
export const veilStep = defineSpell({ id: 'gloom_veil_step', franchise: FR, label: 'Veil Step', color: 0x8cff6a, glyph: '◐', mana: 50, cooldown: 4, tier: 2, tags: ['veil', 'world', 'toggle'],
  description: 'Flip the whole level between the Waking world and the Veil (like ringing a veil bell)',
  buildMesh: icon((kit, F) => { const g = kit.group(); const a = kit.sphere(0.12, emis(F, GL.slime, 1)); a.scale.z = 0.3; g.add(a); const b = kit.sphere(0.12, F.m(GL.deep)); b.scale.z = 0.35; b.position.x = 0.06; g.add(b); return g; }),
  cast(p, ctx) { toggleVeil(ctx, p.pos.clone(), 0); return true; } });
export const lanternFlash = defineSpell({ id: 'gloom_ghost_flash', franchise: FR, label: 'Ghost Flash', color: 0xeaffd8, glyph: '☀', mana: 25, cooldown: 2.5, tier: 0, tags: ['stun', 'light'],
  description: 'Burst of lantern light: stuns every spook within 7 m',
  buildMesh: icon((kit, F) => { const s = kit.star(0.15, 0.05, emis(F, 0xeaffd8, 1)); return kit.group(s); }),
  cast(p, ctx) { const c = new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z); fx(ctx, 'ring', c, { size: 7, color: 0xeaffd8 }); fx(ctx, 'sparkle', c, { count: 30, color: 0xeaffd8 }); sfx(ctx, 'zap', { pos: c, pitch: 1.8 }); for (const e of enemiesNear(ctx, p.pos, 7)) stunEnemy(e, 2.5); return true; } });

export const SPELLS = [blink, spiritAlly, fearShout, levitate, moonbeam, swapPlaces, pumpkinCurse, boneBridge, wispSwarm, veilStep, lanternFlash];
