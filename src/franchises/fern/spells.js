// fern spells (defineSpell): Vine Bridge, Earthquake Stomp, Beast Call, Fossil Rise, Primal Growth, Stampede, Monsoon,
// Sunstone Flare. Hidden helpers: fern_vine_plank (temporary bridge plank), fern_spell_fx (timed effects: growth, rain).
import * as THREE from 'three';
import { defineSpell } from '../../systems/api.js';
import { Mech, num, str } from '../../parts/mech_util.js';
import { box } from '../../collision/shapes.js';
import { FERN, frond } from './models.js';
import { roar, fernState, now, playerRank } from './pecking.js';
import { crumbleNear } from './enemies.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const toast = (ctx, t) => safe(() => ctx.game.toast(t));
const fx = (ctx, k, p, o) => safe(() => ctx.particles.burst(k, p, o));
const snd = (ctx, n, o) => safe(() => ctx.audio.play(n, o));
const yawOf = (p, aim) => (aim?.entity ? Math.atan2(aim.entity.pos.x - p.pos.x, aim.entity.pos.z - p.pos.z) : p.yaw);
const groundY = (ctx, x, z, y) => { const g = safe(() => ctx.world.groundAt(x, z, y + 2, 8)); return g ? g.y : null; };
const foes = (ctx, pos, r) => safe(() => ctx.world.entitiesInRadius(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile && !e.tamed)) || [];

// ------------------------------------------------------------------ hidden helpers
class VinePlank extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = num(part, 'life', 10); this.delay = num(part, 'delay', 0); this.grow = 0; this.setColEnabled(0, false); this.object3D.scale.setScalar(0.01); }
  step(dt) {
    if (this.delay > 0) { this.delay -= dt; return; }
    this.life -= dt;
    const want = this.life > 0 ? 1 : 0; this.grow += (want - this.grow) * Math.min(1, dt * (this.life > 0 ? 9 : 4));
    this.object3D.scale.setScalar(Math.max(0.01, this.grow));
    this.setColEnabled(0, this.grow > 0.6 && this.life > 0);
    if (this.life < 1.5 && this.life > 0) this.object3D.visible = Math.sin(this.t * 24) > -0.4;
    if (this.life < -0.8) this.destroy();
  }
}
export const vinePlank = { id: 'fern_vine_plank', category: 'contraptions', label: 'Vine Plank', hidden: true, size: [2, 0.3, 2], scaleMode: 'none', props: {}, tags: ['fern'],
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (let i = 0; i < 3; i++) { const l = kit.cyl(0.14, 0.14, 2, i % 2 ? FERN.mud : 0xa8703f, 8); l.rotation.z = Math.PI / 2; l.position.set(1, 0.14, -0.6 + i * 0.6); /* kit.cyl is base-anchored: span x 1..-1 */ g.add(l); }
    for (const sx of [-1, 1]) { const v = kit.cyl(0.05, 0.05, 2, FERN.jungle, 6); v.rotation.x = Math.PI / 2; v.position.set(sx * 0.85, 0.3, -1); g.add(v); }
    for (let i = 0; i < 3; i++) { const lf = kit.blob(0.16, FERN.leaf, undefined, 1, 0.25, 1.8); lf.position.set(-0.6 + i * 0.6, 0.32, 0.8 - i * 0.7); lf.rotation.y = i; g.add(lf); }
    return g;
  },
  colliders: () => [box(2, 0.3, 2)], create: (p, c) => new VinePlank(p, c) };

class SpellFx extends Mech {
  constructor(part, ctx) { super(part, ctx); this.kind = str(part, 'kind', 'growth'); this.life = num(part, 'life', 6); this.tick = 0; }
  step(dt, ctx) {
    this.life -= dt; const p = ctx.player;
    if (this.kind === 'growth') {
      if (this.life <= 0 || !p || p.dead) { if (p && !this.part.props?.had && fernState(ctx).giantUntil <= now(ctx) + 0.05) { safe(() => p._removePowerup('grow')); fx(ctx, 'leaf', p.pos.clone().setY(p.pos.y + 1), { count: 16 }); } this.destroy(); return; }
      if ((this.tick -= dt) <= 0) { this.tick = 0.15; fx(ctx, 'leaf', V(p.pos.x, p.pos.y + 0.3, p.pos.z), { count: 2, speed: 3 }); }
      // giant footsteps flatten small things
      if (p.grounded && Math.hypot(p.vel.x, p.vel.z) > 3) for (const e of foes(ctx, p.pos, 1.6)) if ((e.fernRank ?? 1) < 4 && !e.isBoss && Math.abs(e.pos.y - p.pos.y) < 1.2) safe(() => e.onHit({ kind: 'stomp', damage: 2, from: p, dir: V(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize() }, ctx));
      return;
    }
    if (this.kind === 'monsoon') {
      if (this.life <= 0 || !p) { this.destroy(); return; }
      this.setPose(V(p.pos.x, p.pos.y, p.pos.z));
      if ((this.tick -= dt) <= 0) {
        this.tick = 0.12;
        for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = Math.random() * 8; fx(ctx, 'splash', V(p.pos.x + Math.cos(a) * r, p.pos.y + 0.1, p.pos.z + Math.sin(a) * r), { count: 3, color: 0x7fc8ff }); fx(ctx, 'bubble', V(p.pos.x + Math.cos(a) * r, p.pos.y + 6, p.pos.z + Math.sin(a) * r), { count: 1 }); }
        this._hitT = (this._hitT ?? 0) - 0.12;
        if (this._hitT <= 0) {
          this._hitT = 1;
          for (const e of foes(ctx, p.pos, 8)) safe(() => e.onHit({ kind: 'water', damage: 1, element: 'water', knock: 5, from: p, dir: V(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize() }, ctx));
          for (const e of safe(() => ctx.world.entitiesInRadius(p.pos, 8, (e) => e.part?.type === 'fern_ember_patch' || e.part?.type === 'fern_lava_newt')) || []) { if (e.part.type === 'fern_ember_patch') safe(() => e.destroy()); else safe(() => e.onHit({ kind: 'water', damage: 1, element: 'water', from: p }, ctx)); }
        }
      }
    }
  }
}
export const spellFx = { id: 'fern_spell_fx', category: 'contraptions', label: 'Spell FX', hidden: true, size: [0.2, 0.2, 0.2], scaleMode: 'none', props: {}, tags: ['fern'],
  buildMesh: (part, kit) => kit.group(), create: (p, c) => new SpellFx(p, c) };

// ------------------------------------------------------------------ card icons (y around -0.36, facing +Z)
const icon = (draw) => (kit) => { const g = kit.group(); draw(kit, g); return g; };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

// Wave 4 re-home: school / card type / aspects declared on every spell (systems/spells.js spellMeta)
const META = { fern_vine_bridge: ['grove', 'shape', ['nature']], fern_earthquake_stomp: ['grove', 'zone', ['earth'], 'fissure'], fern_beast_call: ['grove', 'summon', ['summon', 'nature']],
  fern_fossil_rise: ['grove', 'shape', ['earth']], fern_primal_growth: ['grove', 'ward', ['nature', 'gravity']], fern_stampede: ['grove', 'summon', ['summon', 'earth']],
  fern_monsoon: ['tide', 'zone', ['water'], 'puddleRain'], fern_sunstone_flare: ['dawn', 'charm', ['light']] };
const meta = (id) => { const m = META[id]; return m ? { school: m[0], type: m[1], aspects: m[2], ...(m[3] ? { rider: m[3] } : {}) } : {}; };
const SP = (spec) => defineSpell({ franchise: 'fern', ...meta(spec.id), tags: ['fern', ...(spec.tags || [])], ...spec });
export const SPELLS = [
  SP({ id: 'fern_vine_bridge', label: 'Vine Bridge', color: FERN.leaf, glyph: 'V', mana: 30, cooldown: 2, tier: 0, tags: ['bridge', 'plant', 'platform'],
    description: 'Grow a bridge of vine-lashed logs straight ahead (4 planks, more per level). Lasts 10 s.',
    buildMesh: icon((kit, g) => { for (let i = 0; i < 3; i++) g.add(at(kit.box(0.3, 0.05, 0.08, FERN.mud), 0, -0.48 + i * 0.1, 0.05)); g.add(at(kit.box(0.04, 0.32, 0.04, FERN.jungle), -0.15, -0.38, 0.07)); g.add(at(kit.box(0.04, 0.32, 0.04, FERN.jungle), 0.15, -0.38, 0.07)); }),
    cast: (p, ctx, aim, lv) => {
      const yaw = p.yaw, fx_ = Math.sin(yaw), fz = Math.cos(yaw), n = 3 + lv;
      // Plank tops: over a gap the bridge spans level; over near-level ground (where flat planks would just lie buried in the
      // floor) it climbs as a vine stairway, 0.3 m per plank (under the 0.35 m step height), so the spell is useful anywhere.
      let top = p.grounded ? p.pos.y : p.pos.y - 0.3; const y0 = top;
      for (let i = 0; i < n; i++) {
        const d = 1.6 + i * 1.95, x = p.pos.x + fx_ * d, z = p.pos.z + fz * d;
        const gy = groundY(ctx, x, z, top + 0.6);
        if (gy !== null && gy > y0 - 0.6) top = Math.min(top + 0.3, Math.max(top, gy) + 0.3);
        const y = top - 0.3;
        safe(() => ctx.spawn('fern_vine_plank', { pos: [x, y, z], yawRad: yaw, props: { delay: i * 0.12, life: 10 + i * 0.12 } }));
      }
      fx(ctx, 'leaf', V(p.pos.x + fx_ * 2, p.pos.y, p.pos.z + fz * 2), { count: 20, speed: 5 }); snd(ctx, 'cast', { pos: p.pos }); return true;
    } }),
  SP({ id: 'fern_earthquake_stomp', label: 'Earthquake Stomp', color: FERN.clay, glyph: 'E', mana: 35, cooldown: 3, tier: 0, tags: ['quake', 'stomp', 'earth'],
    description: 'Stomp so hard the ground shakes: knocks every foe within 6 m off its feet and cracks collapsing tiles.',
    buildMesh: icon((kit, g) => { g.add(at(kit.cyl(0.2, 0.2, 0.04, FERN.clay, 10), 0, -0.48, 0.05)); for (let i = 0; i < 3; i++) { const c = kit.box(0.03, 0.18, 0.03, FERN.lava, { emissive: FERN.lava }); c.rotation.z = -0.8 + i * 0.8; g.add(at(c, -0.12 + i * 0.12, -0.36, 0.08)); } }),
    cast: (p, ctx, aim, lv) => {
      const r = 5 + lv;
      safe(() => ctx.combat.explode(V(p.pos.x, p.pos.y + 0.3, p.pos.z), r, { kind: 'blunt', damage: 1 + lv, knock: 10, owner: p, from: p }));
      for (const e of foes(ctx, p.pos, r)) { if (e.body) { e.body.vel.y = Math.max(e.body.vel.y, 7); e.body.grounded = false; } safe(() => e.stun?.(1.5)); }
      safe(() => crumbleNear(ctx, p.pos, r)); safe(() => ctx.camera.shake(0.7, 600));
      for (let i = 0; i < 3; i++) fx(ctx, 'ring', V(p.pos.x, p.pos.y + 0.1 + i * 0.1, p.pos.z), { size: r * (0.5 + i * 0.25), color: FERN.clay });
      fx(ctx, 'dust', p.pos.clone(), { count: 30, speed: 8 }); fx(ctx, 'debris', p.pos.clone(), { count: 12, color: FERN.stone }); snd(ctx, 'pound', { pos: p.pos }); snd(ctx, 'explode', { pos: p.pos, pitch: 0.5 });
      if (!p.grounded) p.vel.y = Math.min(p.vel.y, -15);
      return true;
    } }),
  SP({ id: 'fern_beast_call', label: 'Beast Call', color: FERN.amber, glyph: 'B', mana: 45, cooldown: 6, tier: 1, tags: ['summon', 'pal', 'dino'],
    description: 'A wild call that brings 2 friendly Nippers bounding in to fight beside you (3 at level 3).',
    buildMesh: icon((kit, g) => { const h = kit.cone(0.1, 0.3, FERN.bone, 8); h.rotation.z = -1.2; g.add(at(h, 0, -0.38, 0.06)); for (let i = 0; i < 3; i++) g.add(at(kit.torus(0.06 + i * 0.05, 0.012, FERN.amber), 0.12, -0.38 + 0.06 + i * 0.05, 0.06)); }),
    cast: (p, ctx, aim, lv) => {
      const old = (ctx.entities || []).filter((e) => e._fernCalled && !e.dead && e.alive !== false); while (old.length > 4) old.shift().die?.('poof');
      const n = lv >= 3 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const a = p.yaw + Math.PI + (i - (n - 1) / 2) * 0.9, x = p.pos.x + Math.sin(a) * 3, z = p.pos.z + Math.cos(a) * 3, y = groundY(ctx, x, z, p.pos.y) ?? p.pos.y;
        const e = safe(() => ctx.spawn('fern_nipper', { pos: [x, y + 0.2, z], yawRad: p.yaw, props: { tamed: true } }));
        if (e) { e._fernCalled = true; safe(() => e.makeTame?.(true)); fx(ctx, 'leaf', V(x, y + 0.5, z), { count: 12 }); }
      }
      snd(ctx, 'roar', { pos: p.pos, pitch: 1.8 }); toast(ctx, 'The pack answers your call!'); return true;
    } }),
  SP({ id: 'fern_fossil_rise', label: 'Fossil Rise', color: FERN.bone, glyph: 'F', mana: 25, cooldown: 1.5, tier: 0, tags: ['bone', 'platform'],
    description: 'Raise a fossil pillar-platform: ahead of you on the ground, or right under your feet in mid-air.',
    buildMesh: icon((kit, g) => { g.add(at(kit.box(0.3, 0.06, 0.1, FERN.bone), 0, -0.3, 0.05)); for (const sx of [-1, 1]) g.add(at(kit.cyl(0.03, 0.03, 0.22, FERN.bone, 6), sx * 0.1, -0.52, 0.05)); }),
    cast: (p, ctx, aim, lv) => {
      let x = p.pos.x, z = p.pos.z, y;
      if (p.grounded) { x += Math.sin(p.yaw) * 2.6; z += Math.cos(p.yaw) * 2.6; y = groundY(ctx, x, z, p.pos.y + 1) ?? p.pos.y; }
      else { y = p.pos.y - 2.45; }
      safe(() => ctx.spawn('fern_bone_platform', { pos: [x, y, z], yawRad: p.yaw, props: { life: 6 + lv * 3, rise: 2.2 } }));
      fx(ctx, 'debris', V(x, y + 0.3, z), { count: 12, color: FERN.bone }); snd(ctx, 'break', { pos: V(x, y, z), pitch: 0.7 }); return true;
    } }),
  SP({ id: 'fern_primal_growth', label: 'Primal Growth', color: 0x6aff8a, glyph: 'G', mana: 60, cooldown: 12, tier: 2, tags: ['giant', 'grow', 'pecking order'],
    description: 'Become GIANT for 6 s (+2 s per level): you count as rank 4 in the Pecking Order and trample small foes.',
    buildMesh: icon((kit, g) => { const s = kit.blob(0.1, FERN.leaf, undefined, 1, 1.3, 1); g.add(at(s, 0, -0.42, 0.05)); const b = kit.blob(0.16, 0x6aff8a, { emissive: 0x2a8a3a }, 1, 1.3, 1); g.add(at(b, 0, -0.3, 0.02)); }),
    cast: (p, ctx, aim, lv) => {
      const dur = 4 + lv * 2; fernState(ctx).giantUntil = now(ctx) + dur;
      const had = !!safe(() => p.hasPowerup('grow')); safe(() => p.givePowerup('grow'));
      safe(() => ctx.spawn('fern_spell_fx', { pos: [p.pos.x, p.pos.y, p.pos.z], props: { kind: 'growth', life: dur, had } }));
      roar(ctx, p.pos, 4, 9, { owner: p, color: 0x6aff8a, pitch: 0.7 });
      toast(ctx, 'PRIMAL GROWTH!'); return true;
    } }),
  SP({ id: 'fern_stampede', label: 'Stampede', color: 0x8a9a5a, glyph: 'S', mana: 50, cooldown: 8, tier: 2, tags: ['herd', 'stampede', 'summon'],
    description: 'A friendly herd thunders past you along your facing, trampling every foe in its path.',
    buildMesh: icon((kit, g) => { for (let i = 0; i < 3; i++) g.add(at(kit.cyl(0.05, 0.05, 0.03, FERN.bone, 8), -0.12 + i * 0.12, -0.4 + (i % 2) * 0.08, 0.06)); }),
    cast: (p, ctx, aim, lv) => {
      const yaw = yawOf(p, aim), fx_ = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), n = 4 + lv;
      for (let i = 0; i < n; i++) { const side = (i % 2 ? 1 : -1) * (1.6 + Math.random() * 2.2), back = 3 + i * 1.2; safe(() => ctx.spawn('fern_stampede_runner', { pos: [p.pos.x - fx_ * back + rx * side, p.pos.y + 0.2, p.pos.z - fz * back + rz * side], yawRad: yaw, props: { friendly: true, speed: 12 + Math.random() * 2, dist: 30 } })); }
      safe(() => ctx.camera.shake(0.35, 1500)); snd(ctx, 'roar', { pos: p.pos, pitch: 0.7 }); toast(ctx, 'STAMPEDE!'); return true;
    } }),
  SP({ id: 'fern_monsoon', label: 'Monsoon', color: 0x7fc8ff, glyph: 'M', mana: 40, cooldown: 8, tier: 1, tags: ['rain', 'water', 'weather'],
    description: 'Summon a jungle downpour around you for 6 s: soaks nearby foes every second and puts out embers.',
    buildMesh: icon((kit, g) => { g.add(at(kit.blob(0.14, 0xdfe8f0, undefined, 1.5, 0.7, 1), 0, -0.3, 0.05)); for (let i = 0; i < 3; i++) g.add(at(kit.box(0.025, 0.1, 0.02, 0x7fc8ff), -0.1 + i * 0.1, -0.48, 0.07)); }),
    cast: (p, ctx, aim, lv) => { safe(() => ctx.spawn('fern_spell_fx', { pos: [p.pos.x, p.pos.y, p.pos.z], props: { kind: 'monsoon', life: 4 + lv * 2 } })); snd(ctx, 'splash', { pos: p.pos }); toast(ctx, 'Monsoon!'); return true; } }),
  SP({ id: 'fern_sunstone_flare', label: 'Sunstone Flare', color: FERN.amber, glyph: 'O', mana: 35, cooldown: 5, tier: 1, tags: ['light', 'blind', 'sun'],
    description: 'A blinding flash of sunstone light: every foe within 10 m is dazzled and helpless for 3 s.',
    buildMesh: icon((kit, g) => { g.add(at(kit.sphere(0.1, FERN.amber, { emissive: FERN.amber }), 0, -0.38, 0.05)); for (let i = 0; i < 8; i++) { const r = kit.box(0.02, 0.08, 0.02, 0xffe080, { emissive: 0xffe080 }); const a = (i / 8) * Math.PI * 2; r.rotation.z = -a; g.add(at(r, Math.sin(a) * 0.17, -0.38 + Math.cos(a) * 0.17, 0.05)); } }),
    cast: (p, ctx, aim, lv) => {
      const c = V(p.pos.x, p.pos.y + 1.4, p.pos.z); fx(ctx, 'sparkle', c, { count: 50, speed: 10, color: 0xffe080 }); fx(ctx, 'ring', c, { size: 6, color: FERN.amber }); snd(ctx, 'zap', { pos: c, pitch: 1.4 });
      let n = 0; for (const e of foes(ctx, p.pos, 10)) { n++; if (typeof e.stun === 'function') e.stun(2 + lv); else safe(() => e.freeze?.(1.5 + lv * 0.5)); e.showAlert?.(0.8); }
      if (n) toast(ctx, `${n} foe${n > 1 ? 's' : ''} dazzled!`); return true;
    } }),
];
export const SPELL_DEFS = [vinePlank, spellFx, ...SPELLS].filter(Boolean);
