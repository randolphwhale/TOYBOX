// Wave 6 content (W6 stream 'mods'): Tinker Bench weapon mods. Runtime: src/systems/mods.js (+ HUD src/ui/hud/mods.js).
// 14 mods (defineMod records): splitter bouncer frostcoil emberwick zapline featherweight heavy_head lucky_spark seeker
//   popcorn needle echo gale leech. Each has a pickup part `mod_<id>` (touch = fit to the ACTIVE weapon, max 2 per weapon,
//   a third pops the oldest back out as a pickup), plus `mod_mystery` (random mod not already fitted),
//   `tinker_bench` (stand close + Action/E: pops every mod off the active weapon so you can re-fit) and `tinker_dummy`
//   (sturdy target that shows damage numbers, topples at 0 hp and pops back up). Showcase level: `modsShowcase()`.
// Mod visuals: projectiles from a modded weapon get a glow shell (mod 1) + spinning ring (mod 2) and per-mod trails;
//   melee swings draw coloured crescent ribbons per mod; chains / pops / crits have their own effects.
import { pressHere } from '../../input/pressPrompt.js';
import { consumePress } from '../../play/Input.js';
import * as THREE from 'three';
import { defineProjectile } from '../../systems/api.js';
import { defineMod, allMods, getMod, ensureMods, attachMod, detachMods, modsOf } from '../../systems/mods.js';
import { getWeapon } from '../../systems/api.js';
import { Collectible } from '../../gfx/partkit.js';
import { EnemyBase } from '../../parts/enemies_base.js';
import { Mech, num, str } from '../../parts/mech_util.js';
import { box, sensorCyl } from '../../collision/shapes.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };
const toast = (ctx, t) => { try { if (ctx.game?.toast) ctx.game.toast(t); else ctx.events?.emit('toast', t); } catch (e) {} };
const centerOf = (e, out = new THREE.Vector3()) => out.set(e.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.55, e.pos.z);
const horizDir = (from, to, out = new THREE.Vector3()) => { out.set(to.x - from.x, 0, to.z - from.z); if (out.lengthSq() < 1e-6) out.set(0, 0, 1); return out.normalize(); };
const shove = (e, vx, vy, vz) => {
  if (!e?.body?.vel || e.dead || e.heavy || e.isBoss) return;
  e.body.vel.x += vx; e.body.vel.z += vz; if (vy) e.body.vel.y = Math.max(e.body.vel.y, vy);
  e.body.grounded = false; if ('knockT' in e || e.isEnemy) e.knockT = Math.max(e.knockT || 0, 0.45);
};
const projDir = (proj, out = new THREE.Vector3()) => { out.copy(proj.body.vel); if (out.lengthSq() < 1e-6) out.set(0, 0, 1); return out.normalize(); };
const chest = (p, dir, out = new THREE.Vector3()) => out.set(p.pos.x + dir.x * 0.6, p.pos.y + 1.1, p.pos.z + dir.z * 0.6);
const yawDir = (yaw, out = new THREE.Vector3()) => out.set(Math.sin(yaw), 0, Math.cos(yaw));
const rotY = (v, a, out = new THREE.Vector3()) => { const c = Math.cos(a), s = Math.sin(a); return out.set(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); };

// ------------------------------------------------------------------ the shard projectile (Splitter)
const shard = defineProjectile({ id: 'mod_shard', label: 'Mod Shard', speed: 24, radius: 0.12, life: 0.55, hit: { kind: 'shot', damage: 0.5, knock: 1 }, trail: 'sparkle', color: 0xff6fb0, spin: 22,
  buildMesh: (kit) => { const g = new THREE.OctahedronGeometry(0.16, 0); g.translate(0, 0.12, 0); const m = new THREE.Mesh(g, kit.mat(0xff9ac8, { emissive: kit.col(0xff5fa2) })); m.castShadow = false; return kit.group(m); } });

// ------------------------------------------------------------------ the 14 mods
export const MOD_DEFS = [
  defineMod({ id: 'splitter', label: 'Splitter', color: 0xff5fa2, glyph: '✳', trail: 'sparkle', desc: 'Shots burst into 3 shards on impact; swings fling 2 shards',
    onImpact(proj, pt, shot) {
      const d = projDir(proj, _a); d.y = 0; if (d.lengthSq() < 1e-4) d.set(0, 0, 1); d.normalize();
      const hitActor = proj._modLastHit || null;
      const base = hitActor ? d : d.multiplyScalar(-1);
      const from = _b.copy(pt).addScaledVector(base, 0.25); from.y += 0.1;
      for (const a of [-0.55, 0, 0.55]) shot.state.fireShard('mod_shard', from, rotY(base, a), { skip: hitActor || undefined });
      fx(shot.ctx, 'sparkle', pt.clone(), { count: 8, color: 0xff5fa2 }); sfx(shot.ctx, 'break', pt, { pitch: 1.8, volume: 0.5 });
    },
    onSwing(sw, shot) {
      const p = shot.player; if (!p) return;
      const f = yawDir(sw.yaw, _a);
      for (const a of [-0.32, 0.32]) shot.state.fireShard('mod_shard', chest(p, f, _b), rotY(f, a));
    },
    after(e, hit, shot) { if (shot.projectile) shot.projectile._modLastHit = e; } }),

  defineMod({ id: 'bouncer', label: 'Bouncer', color: 0x6be36b, glyph: '⤴', trail: 'sparkle', desc: 'Shots ricochet 3 extra times; hits pop foes into the air',
    onShot(proj) { proj.bouncesLeft = (proj.bouncesLeft || 0) + 3; proj.life *= 1.7; },
    after(e, hit, shot) { if (!e.dead) { shove(e, 0, 10, 0); sfx(shot.ctx, 'bounce', e.pos, { pitch: 1.3 }); fx(shot.ctx, 'ring', e.pos.clone(), { size: 1.2, color: 0x6be36b }); } } }),

  defineMod({ id: 'frostcoil', label: 'Frostcoil', color: 0x8fe6ff, glyph: '❄', trail: 'ice', desc: 'Hits carry ice: chill and freeze',
    apply(h) { h.element = 'ice'; },
    after(e, hit, shot) { fx(shot.ctx, 'ice', centerOf(e), { count: 6 }); } }),

  defineMod({ id: 'emberwick', label: 'Emberwick', color: 0xff7a2a, glyph: '♨', trail: 'ember', desc: 'Hits carry fire: set foes and wood alight',
    apply(h) { h.element = 'fire'; },
    after(e, hit, shot) { fx(shot.ctx, 'fire', centerOf(e), { count: 5, size: 0.7 }); } }),

  defineMod({ id: 'zapline', label: 'Zapline', color: 0xfff04a, glyph: 'ϟ', trail: 'shock', desc: 'Lightning leaps from each hit to 2 more foes',
    after(e, hit, shot) {
      const S = shot.state, seen = new Set([e]); let from = centerOf(e, new THREE.Vector3());
      for (let hop = 0; hop < 2; hop++) {
        let best = null, bd = 49;
        for (const o of S.enemiesNear(from, 7, seen)) { const d = o.pos.distanceToSquared(from); if (d < bd) { bd = d; best = o; } }
        if (!best) break;
        seen.add(best);
        const to = centerOf(best, new THREE.Vector3());
        S.bolt(from, to, 0xfff04a);
        S.fxHit(best, { kind: 'shock', element: 'shock', damage: 0.75, knock: 2, dir: horizDir(from, to) });
        from = to;
      }
      if (seen.size > 1) sfx(shot.ctx, 'zap', e.pos, { pitch: 1.2 });
    } }),

  defineMod({ id: 'featherweight', label: 'Featherweight', color: 0xeadcff, glyph: '❦', trail: 'sparkle', desc: 'Fast shots that ignore gravity; foes go floaty',
    onShot(proj) { proj.body.vel.multiplyScalar(1.45); proj.life *= 1.25; },
    tick(proj, dt, shot) { const g = proj.rec?.gravity; if (g) proj.body.vel.y += g * (shot.ctx.gravityScale ?? 1) * dt; },
    after(e, hit, shot) { if (!e.dead) { shot.state.float(e, 1.8); shove(e, 0, 6, 0); } } }),

  defineMod({ id: 'heavy_head', label: 'Heavy Head', color: 0xc9a46a, glyph: '⬢', desc: 'Big, slow, hard-hitting shots and swings',
    onShot(proj) { proj.damageMul = (proj.damageMul ?? 1) * 1.75; proj.object3D?.scale.multiplyScalar(1.7); proj.body.vel.multiplyScalar(0.8); },
    apply(h, shot) { if (shot.melee) { h.damage = (h.damage ?? 1) * 1.6; h.knock = (h.knock ?? 4) + 5; } },
    after(e, hit, shot) {
      try { shot.ctx.camera?.shake?.(0.18, 140); } catch (err) {}
      fx(shot.ctx, 'ring', e.pos.clone(), { size: 1.8, color: 0xc9a46a }); fx(shot.ctx, 'dust', e.pos.clone(), { count: 8, speed: 3 });
      sfx(shot.ctx, 'stomp', e.pos, { pitch: 0.6 });
    } }),

  defineMod({ id: 'lucky_spark', label: 'Lucky Spark', color: 0xffd23f, glyph: '★', trail: 'sparkle', desc: '1 in 4 hits crit for triple damage; crit KOs may drop a coin',
    apply(h) { if (Math.random() < 0.25) { h.damage = (h.damage ?? 1) * 3; h.modCrit = true; h.modColor = 0xffd23f; } },
    after(e, hit, shot) {
      if (!hit.modCrit) return;
      const c = centerOf(e); fx(shot.ctx, 'star', c, { count: 10, color: 0xffd23f, speed: 5 }); fx(shot.ctx, 'sparkle', c, { count: 10, color: 0xfff6a0 });
      sfx(shot.ctx, 'unlock', c, { pitch: 1.6, volume: 0.7 });
      try { shot.ctx.combat?.hitstop?.(0.07); } catch (err) {}
      if (e.dead && !e.isTinkerDummy && Math.random() < 0.5) { try { shot.ctx.spawn?.('coin', { pos: [e.pos.x, e.pos.y + 0.6, e.pos.z] }); } catch (err) {} }
    } }),

  defineMod({ id: 'seeker', label: 'Seeker', color: 0x39e6c8, glyph: '◎', trail: 'magic', desc: 'Shots home in on foes; swings yank foes toward you',
    tick(proj, dt, shot) {
      if ((proj._seekT = (proj._seekT ?? 0) - dt) <= 0) {
        proj._seekT = 0.2;
        const c = proj.center(_a), v = projDir(proj, _b); let best = null, bs = Infinity;
        for (const e of shot.state.enemiesNear(c, 22)) {
          const dx = e.pos.x - c.x, dz = e.pos.z - c.z, d = Math.hypot(dx, dz) || 1;
          const dot = (dx * v.x + dz * v.z) / d; if (dot < 0.15) continue;
          const sc = d * (2 - dot); if (sc < bs) { bs = sc; best = e; }
        }
        proj._seek = best;
      }
      const t = proj._seek; if (!t || t.dead) return;
      const vel = proj.body.vel, sp = vel.length(), c = proj.center(_a);
      _b.set(t.pos.x - c.x, t.pos.y + (t.body?.height ?? 1) * 0.5 - c.y, t.pos.z - c.z).normalize().multiplyScalar(sp);
      vel.lerp(_b, Math.min(1, dt * 5)).setLength(sp);
    },
    after(e, hit, shot) { if (shot.melee && shot.player && !e.dead) { const d = horizDir(e.pos, shot.player.pos, _a); shove(e, d.x * 7, 3, d.z * 7); fx(shot.ctx, 'magic', centerOf(e), { count: 6, color: 0x39e6c8 }); } } }),

  defineMod({ id: 'popcorn', label: 'Popcorn', color: 0xff4d4d, glyph: '✸', trail: 'ember', desc: 'Shots pop in a small blast; swings pop on every hit',
    onImpact(proj, pt, shot) { shot.ctx.combat?.explode?.(pt, 1.9, { kind: 'explosion', damage: 1, owner: shot.player, from: shot.player, modFx: true, selfPush: false }); },
    after(e, hit, shot) { if (shot.melee) shot.ctx.combat?.explode?.(centerOf(e), 1.5, { kind: 'explosion', damage: 1, owner: shot.player, from: shot.player, modFx: true, selfPush: false }); } }),

  defineMod({ id: 'needle', label: 'Needle', color: 0xdfe8f2, glyph: '➹', trail: 'trail', desc: 'Long, fast shots pierce 3 foes; swings ignore guard frames',
    onShot(proj) { proj.pierceLeft = (proj.pierceLeft || 0) + 3; const s = proj.object3D?.scale; if (s) { s.x *= 0.75; s.y *= 0.75; s.z *= 2.4; } proj.body.vel.multiplyScalar(1.25); },
    apply(h, shot) { if (shot.melee) { h.damage = (h.damage ?? 1) + 0.5; h.pierceInvuln = true; } } }),

  defineMod({ id: 'echo', label: 'Echo', color: 0xb58cff, glyph: '◐', trail: 'magic', desc: 'Every shot and swing repeats itself a beat later',
    onShot(proj, shot) {
      if (proj._modEcho) return;
      const id = proj.rec?.id, dir = projDir(proj, new THREE.Vector3()), dm = (proj.damageMul ?? 1) * 0.7, ctx = shot.ctx;
      shot.state.later(0.14, () => {
        const p = ctx.player; if (!p || p.dead) return;
        const e = ctx.combat?.fire?.(id, { from: chest(p, dir, new THREE.Vector3()), dir, owner: p, damageMul: dm });
        if (e) { e._modEcho = true; sfx(ctx, 'shoot', p.pos, { pitch: 1.5, volume: 0.4 }); }
      });
    },
    onSwing(sw, shot) {
      const ctx = shot.ctx, S = shot.state;
      S.later(0.2, () => {
        const p = ctx.player; if (!p || p.dead) return;
        S.arc(p.pos, p.yaw, sw.range + 0.6, sw.arcDeg, 0xb58cff, -0.5);
        ctx.combat?.meleeArc?.(new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z), p.yaw, { range: sw.range + 0.3, arcDeg: sw.arcDeg, owner: p, knock: 3, hit: { kind: 'slash', damage: 0.7, modEcho: true, color: 0xb58cff } });
        sfx(ctx, 'swing', p.pos, { pitch: 1.45, volume: 0.6 });
      });
    } }),

  defineMod({ id: 'gale', label: 'Gale', color: 0x9fd8ff, glyph: '≋', trail: 'wind', desc: 'Hits blow foes far away',
    after(e, hit, shot) {
      if (e.dead) return;
      const src = shot.projectile ? shot.projectile.pos : shot.player?.pos; if (!src) return;
      const d = horizDir(src, e.pos, _a); shove(e, d.x * 13, 5, d.z * 13);
      fx(shot.ctx, 'wind', centerOf(e), { count: 6, color: 0xdff4ff }); sfx(shot.ctx, 'whoosh', e.pos, { pitch: 1.2 });
    } }),

  defineMod({ id: 'leech', label: 'Leech', color: 0xff3b6b, glyph: '♥', trail: 'sparkle', desc: 'Every 6 hits heals a heart',
    after(e, hit, shot) {
      const S = shot.state, ctx = shot.ctx, p = shot.player; if (!p) return;
      S.leech = (S.leech || 0) + 1;
      fx(ctx, 'sparkle', centerOf(e), { count: 2, color: 0xff3b6b });
      if (S.leech % 6) return;
      const g = ctx.game; if (!g) return;
      if ((g.hearts ?? 0) < (g.maxHearts ?? 3)) { try { g.heal ? g.heal(1) : (g.hearts += 1); } catch (err) {} toast(ctx, `Leech: +${g.healthText?.() || '1 heart'}`); }
      fx(ctx, 'sparkle', _a.set(p.pos.x, p.pos.y + 1.2, p.pos.z), { count: 14, color: 0xff3b6b, speed: 3 }); sfx(ctx, 'heal', p.pos);
    } }),
].filter(Boolean);

// ------------------------------------------------------------------ pickup models
const MAT = { dark: 0x2a2f45, metal: 0xb8c2d6, wood: 0x9a6a3c, woodD: 0x6e4826, bench: 0xd9a066, red: 0xe94b4b, cream: 0xfff3dc, burlap: 0xd8b887 };
let _rainbow = null;
const rainbowMat = () => (_rainbow ||= new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
function chipMesh(kit, color, glyphLike = 'hex') {
  const root = kit.group(); const spin = kit.group(); spin.name = 'spin'; root.add(spin);
  // hex chip standing upright, coloured rim, glowing core
  const body = kit.cyl(0.36, 0.36, 0.14, MAT.dark, 6); body.geometry.translate(0, -0.07, 0); body.rotation.x = Math.PI / 2; body.position.y = 0.8; spin.add(body);
  const rim = kit.cyl(0.42, 0.42, 0.08, kit.mat(color, { emissive: kit.col(color) }), 6); rim.geometry.translate(0, -0.04, 0); rim.rotation.x = Math.PI / 2; rim.position.y = 0.8; spin.add(rim);
  const core = kit.sphere(0.15, color, { emissive: kit.col(color) }); core.position.y = 0.65; spin.add(core);
  for (const s of [-1, 1]) { const b = kit.box(0.08, 0.1, 0.08, MAT.metal); b.position.set(s * 0.22, 0.75, s * 0.08); spin.add(b); }
  if (glyphLike === 'mystery') { const q = kit.torus(0.12, 0.04, kit.mat(0xffffff, { emissive: kit.col(0xffffff) })); q.position.set(0, 0.8, 0.09); spin.add(q); }
  // little floor halo
  const halo = kit.cyl(0.5, 0.55, 0.04, glyphLike === 'mystery' ? rainbowMat() : kit.mat(color, { transparent: true, opacity: 0.45, emissive: kit.col(color) }), 20); halo.castShadow = false; root.add(halo);
  return root;
}

class ModPickup extends Collectible {
  constructor(part, ctx, modId) {
    super(part, ctx, { spinRate: 2.2, bobAmp: 0.13, radius: 0.75, centerY: 0.8 });
    this.modId = modId; this.hold = num(part, 'hold', 0); this.msgCd = 0; this.sparkT = Math.random();
    ensureMods(ctx);
    this.colorRec = modId === 'mystery' ? null : getMod(modId);
  }
  update(dt, ctx) {
    if (this.hold > 0) this.hold -= dt;
    if (this.msgCd > 0) this.msgCd -= dt;
    if (!this.collected && (this.sparkT -= dt) <= 0) { this.sparkT = 0.5; fx(ctx, 'sparkle', _a.set(this.pos.x, this.pos.y + 0.8, this.pos.z), { count: 1, color: this.colorRec?.color ?? 0xffffff, size: 0.5 }); }
    super.update(dt, ctx);
  }
  collect(ctx) {
    if (this.collected || this.hold > 0) return;
    let id = this.modId;
    const wid = ctx.equipment?.active;
    if (id === 'mystery') {
      const have = new Set(wid ? modsOf(ctx, wid) : []); const pool = allMods().filter((m) => !have.has(m.id));
      id = pool.length ? pool[(Math.random() * pool.length) | 0].id : null;
      if (!id) return this._nag(ctx, 'Every mod is already fitted!');
    }
    const r = attachMod(ctx, id);
    if (!r.ok) {
      const m = getMod(id);
      const msg = r.reason === 'noweapon' ? `Hold a weapon to fit ${m?.label ?? 'this mod'}` : r.reason === 'dupe' ? `${m?.label} is already fitted` : r.reason === 'tool' ? 'Tools cannot take mods' : 'Cannot fit that mod';
      return this._nag(ctx, msg);
    }
    super.collect(ctx);
    const m = getMod(id), w = getWeapon(wid);
    const c = _a.set(this.pos.x, this.pos.y + 0.8, this.pos.z).clone();
    fx(ctx, 'sparkle', c, { count: 16, color: m.color, speed: 3 }); fx(ctx, 'ring', c, { size: 1.4, color: m.color });
    sfx(ctx, 'unlock', c, { pitch: 1.25 });
    toast(ctx, `${m.label} fitted to ${w?.label ?? 'weapon'}!${this.modId === 'mystery' ? ' (mystery)' : ''}  ${m.desc || ''}`);
    if (r.ejected) popOut(ctx, r.ejected, this.pos, ctx.player?.pos);
  }
  _nag(ctx, msg) { if (this.msgCd <= 0) { this.msgCd = 2.5; toast(ctx, msg); sfx(ctx, 'empty', this.pos); } }
}
// spawn a mod pickup that hops away from `away` (no collect for 1.1 s)
function popOut(ctx, modId, from, away, i = 0, n = 1) {
  const d = away ? horizDir(away, from, new THREE.Vector3()) : new THREE.Vector3(0, 0, 1);
  rotY(d, (i - (n - 1) / 2) * 0.7, d);
  try { ctx.spawn?.('mod_' + modId, { pos: [from.x + d.x * 0.6, from.y + 0.4, from.z + d.z * 0.6], props: { hold: 1.1 }, vel: [d.x * 4.5, 7, d.z * 4.5] }); } catch (e) { console.error(e); }
}

const pickupDef = (m) => ({
  id: 'mod_' + m.id, category: 'gear', label: 'Mod: ' + m.label, description: m.desc + ' (touch with a weapon in hand; max 2 per weapon)', size: [1, 1.4, 1], scaleMode: 'none', tags: ['mod', 'tinker', 'upgrade'],
  props: {}, buildMesh: (part, kit) => chipMesh(kit, m.color), colliders: () => [sensorCyl(0.6, 1.4)], create: (part, ctx) => new ModPickup(part, ctx, m.id),
});
const MYSTERY = {
  id: 'mod_mystery', category: 'gear', label: 'Mystery Mod', description: 'Fits a random mod your weapon does not have yet', size: [1, 1.4, 1], scaleMode: 'none', tags: ['mod', 'tinker', 'random'],
  props: {}, buildMesh: (part, kit) => chipMesh(kit, 0xffffff, 'mystery'), colliders: () => [sensorCyl(0.6, 1.4)],
  create: (part, ctx) => { const e = new ModPickup(part, ctx, 'mystery'); const u = e.update.bind(e); e.update = (dt, c) => { u(dt, c); rainbowMat().color.setHSL(((c?.time ?? 0) * 0.3) % 1, 0.85, 0.6); }; return e; },
};

// ------------------------------------------------------------------ Tinker Bench
class TinkerBench extends Mech {
  constructor(part, ctx) { super(part, ctx); ensureMods(ctx); this.near = false; this.hintCd = 0; this.glowT = 0; this.lamp = this.refs.lamp || this.object3D.getObjectByName('benchLamp'); }
  step(dt, ctx) {
    const p = this.player; if (this.hintCd > 0) this.hintCd -= dt;
    const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 99;
    const near = d < 2.6 && Math.abs((p?.pos.y ?? 0) - this.pos.y) < 2;
    if (near && !this.near && this.hintCd <= 0) {
      this.hintCd = 8;
      const wid = ctx.equipment?.active, ids = wid ? modsOf(ctx, wid) : [];
      toast(ctx, ids.length ? `On your weapon: ${ids.map((i) => getMod(i)?.label).join(' + ')}` : wid ? 'Tinker Bench: touch chips to fit them' : 'Tinker Bench: grab a weapon, then fit mods');
    }
    this.near = near; if (near && ctx.equipment?.active && modsOf(ctx, ctx.equipment.active).length) pressHere(ctx, this, 'Remove');
    if (this.lamp?.material?.emissiveIntensity != null) this.lamp.material.emissiveIntensity = near ? 1.6 + Math.sin(this.t * 6) * 0.4 : 0.8;
    const inp = ctx.input;
    if (near && inp?.action?.pressed && !inp?.attack?.pressed && consumePress(inp)) this.strip(ctx);
  }
  strip(ctx) {
    const wid = ctx.equipment?.active;
    if (!wid) { toast(ctx, 'Hold the weapon you want to tinker with'); return; }
    const ids = detachMods(ctx, wid);
    if (!ids.length) { toast(ctx, 'No mods on ' + (getWeapon(wid)?.label ?? 'that weapon')); sfx(ctx, 'empty', this.pos); return; }
    const top = this.world(0, 1.15, 0);
    ids.forEach((id, i) => popOut(ctx, id, top, ctx.player?.pos ?? null, i, ids.length));
    sfx(ctx, 'clang', top, { pitch: 1.2 }); fx(ctx, 'sparkle', top, { count: 14, color: 0xffd23f, speed: 3 });
    toast(ctx, 'Popped off: ' + ids.map((i) => getMod(i)?.label).join(', '));
  }
}
const bench = {
  id: 'tinker_bench', category: 'gear', label: 'Tinker Bench', description: 'Stand close and press Action to pop every mod off the weapon in your hand', size: [2.4, 1.9, 1.2], scaleMode: 'none', tags: ['mod', 'tinker', 'bench'], props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    const top = kit.roundedBox(2.4, 0.16, 1.2, 0.05, MAT.bench); top.position.y = 0.9; g.add(top);
    for (const [x, z] of [[-1.05, -0.45], [1.05, -0.45], [-1.05, 0.45], [1.05, 0.45]]) { const l = kit.box(0.14, 0.9, 0.14, MAT.woodD); l.position.set(x, 0, z); g.add(l); }
    const shelf = kit.box(2.1, 0.08, 0.9, MAT.wood); shelf.position.y = 0.3; g.add(shelf);
    const back = kit.box(2.4, 1.0, 0.08, MAT.wood); back.position.set(0, 1.06, -0.56); g.add(back);
    // pegboard tools
    const wr = kit.box(0.08, 0.5, 0.05, MAT.metal); wr.position.set(-0.7, 1.25, -0.5); wr.rotation.z = 0.4; g.add(wr);
    const ham = kit.box(0.07, 0.45, 0.05, MAT.woodD); ham.position.set(-0.35, 1.22, -0.5); g.add(ham);
    const hh = kit.box(0.24, 0.1, 0.08, MAT.metal); hh.position.set(-0.35, 1.62, -0.5); g.add(hh);
    for (let i = 0; i < 4; i++) { const ch = kit.cyl(0.11, 0.11, 0.05, kit.mat([0xff5fa2, 0x8fe6ff, 0xfff04a, 0x6be36b][i], { emissive: kit.col([0xff5fa2, 0x8fe6ff, 0xfff04a, 0x6be36b][i]) }), 6); ch.rotation.x = Math.PI / 2; ch.position.set(0.15 + i * 0.26, 1.35, -0.5); g.add(ch); }
    // vise + lamp
    const vise = kit.box(0.4, 0.25, 0.3, MAT.red); vise.position.set(0.8, 0.98, 0.25); g.add(vise);
    const arm = kit.cyl(0.03, 0.03, 0.7, MAT.metal, 8); arm.position.set(-0.95, 0.98, 0.1); g.add(arm);
    const shade = kit.cone(0.18, 0.2, MAT.red, 12); shade.rotation.x = Math.PI; shade.position.set(-0.95, 1.85, 0.1); g.add(shade);
    const bulb = kit.sphere(0.08, 0xfff1b0, { emissive: kit.col(0xfff1b0) }); bulb.name = 'benchLamp'; bulb.position.set(-0.95, 1.55, 0.1); g.add(bulb);
    // glowing work mat
    const mat = kit.box(0.9, 0.02, 0.6, kit.mat(0x39e6c8, { emissive: kit.col(0x39e6c8), transparent: true, opacity: 0.8 })); mat.position.set(0, 0.98, 0.1); g.add(mat);
    g.userData.refs = { lamp: bulb };
    return g;
  },
  colliders: () => [box(2.4, 1.0, 1.2)],
  create: (part, ctx) => new TinkerBench(part, ctx),
};

// ------------------------------------------------------------------ target dummy
class TinkerDummy extends EnemyBase {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1.7, hp: 1, stompable: true, contactDamage: 0 });
    this.maxHp = num(part, 'hp', 20); this.hp = this.maxHp; this.isTinkerDummy = true; this.quietDeath = true; this.downT = 0; this.wob = 0; this.wobV = 0;
    this.material = 'wood'; this.freezable = true; this.alwaysActive = false;
    ensureMods(ctx);
  }
  think(dt) {
    // spring back home
    const dx = this.home.x - this.pos.x, dz = this.home.z - this.pos.z;
    this.body.vel.x += dx * 18 * dt; this.body.vel.z += dz * 18 * dt; this.stopH(dt, 6);
    if (Math.hypot(dx, dz) < 0.05) { this.body.vel.x *= 0.5; this.body.vel.z *= 0.5; }
  }
  animate(dt) {
    this.wobV += (-this.wob * 90 - this.wobV * 7) * dt; this.wob += this.wobV * dt;
    const sp = this.rig.spin;
    if (this.downT > 0) {
      this.downT -= dt; const k = this.downT > 1.4 ? Math.min(1, (1.8 - this.downT) / 0.25) : this.downT > 0.3 ? 1 : this.downT / 0.3;
      sp.rotation.x = -1.45 * k;
      if (this.downT <= 0) { this.hp = this.maxHp; this.invuln = 0.2; this.sfx('spring', { pitch: 1.3 }); this.fx('star', this.center(), { count: 6 }); this.ctx.events?.emit?.('modDamage', { pos: this.center(), amount: this.maxHp, color: 0x6be36b }); }
    } else { sp.rotation.x = this.wob; sp.rotation.z = this.wob * 0.4; }
  }
  onHit(hit, ctx = this.ctx) {
    if (!hit || this.downT > 0) return false;
    const kind = hit.kind;
    let dmg = Number.isFinite(hit.damage) ? hit.damage : 1;
    if (kind === 'stomp' || kind === 'pound' || kind === 'dive' || kind === 'head') dmg = kind === 'pound' ? 4 : 2;
    else if (kind === 'star' || kind === 'crush') dmg = 10;
    if (this.invuln > 0 && !hit.pierceInvuln) return false;
    if (kind === 'ice' || hit.element === 'ice') { if (!(this.frozenT > 0)) this.freeze(2); }
    this.hp -= dmg;
    this.wobV += -4 - dmg * 2;
    ctx.events?.emit?.('modDamage', { pos: this.center(), amount: dmg, color: hit.modColor ?? (hit.element === 'fire' ? 0xff7a2a : hit.element === 'shock' ? 0xfff04a : 0xffffff), crit: !!hit.modCrit });
    this.hurtFlash(0.25); this.poke(-0.3);
    this.sfx(kind === 'blunt' ? 'kick' : 'stomp', { pitch: 1.3 + Math.random() * 0.3 });
    if (this.hp <= 0) { this.thaw(); this.downT = 1.8; this.sfx('break', { pitch: 0.8 }); this.fx('debris', this.center(), { count: 8 }); this.fx('star', this.center(), { count: 8 }); }
    return true;
  }
}
const dummy = {
  id: 'tinker_dummy', category: 'enemies', label: 'Tinker Target Dummy', description: 'Sturdy straw target: shows damage numbers, topples at 0 and pops back up', size: [1, 1.8, 1], scaleMode: 'uniform', tags: ['target', 'dummy', 'tinker', 'training'],
  props: { hp: { type: 'number', label: 'HP', default: 20, min: 1, max: 999, step: 1 } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    const base = kit.cyl(0.45, 0.5, 0.15, MAT.woodD, 16); g.add(base);
    const spring = kit.cyl(0.1, 0.1, 0.35, MAT.metal, 8); spring.position.y = 0.15; g.add(spring);
    const body = kit.cyl(0.42, 0.36, 0.95, MAT.burlap, 14); body.position.y = 0.45; g.add(body);
    for (const [r, c, z] of [[0.3, MAT.red, 0.36], [0.2, MAT.cream, 0.38], [0.1, MAT.red, 0.4]]) { const d = kit.cyl(r, r, 0.03, c, 18); d.rotation.x = Math.PI / 2; d.position.set(0, 0.95, z); g.add(d); }
    const rope = kit.cyl(0.43, 0.43, 0.06, 0xa77a43, 14); rope.position.y = 1.32; g.add(rope);
    const head = kit.sphere(0.3, MAT.burlap); head.position.y = 1.36; g.add(head);
    const e = kit.eyes(0.08, 0.11); e.position.set(0, 1.7, 0.26); g.add(e);
    for (const s of [-1, 1]) { const a = kit.cyl(0.07, 0.07, 0.55, MAT.wood, 8); a.rotation.z = (Math.PI / 2) * s; a.position.set(s * 0.4, 1.12, 0); g.add(a); }
    return g;
  },
  create: (part, ctx) => new TinkerDummy(part, ctx),
};

// ------------------------------------------------------------------ showcase: Tinker Target Range
let _show = null;
function buildModsShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => { const p = { id: o.id || 'tk' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; P.push(p); return p; };
  add('ground_slab', [0, 0, 0], { scale: [4, 1, 5] });
  add('start', [0, 1, -16]);
  // weapon rack: 2 ranged, 2 combo melee, 1 onUse melee
  [['gear_star_pip_blaster', -4], ['gear_star_scatter_beam', -2], ['gear_star_arc_baton', 0], ['gear_star_thud_maul', 2], ['gear_volt_katana', 4]].forEach(([id, x]) => add(id, [x, 1, -12.5]));
  // the bench
  add('tinker_bench', [8, 1, -14], { yaw: -90 });
  // mod chips: two rows flanking the lane + a mystery chip
  const ids = MOD_DEFS.map((m) => m.id);
  ids.forEach((id, i) => { const left = i < 7, k = left ? i : i - 7; add('mod_' + id, [left ? -9 : 9, 1, -9 + k * 2.4]); });
  add('mod_mystery', [0, 1, -8]);
  // R3-A wayfinding: the three steps, readable from the start
  add('signpost', [-2.4, 1, -10.4], { scale: [1.3, 1.3, 1.3], props: { text: '1. Grab a weapon from the rack' } });
  add('signpost', [6.4, 1, -11.6], { props: { text: '2. Snap mod chips on at the bench ({action})' } });
  add('signpost', [2.4, 1, -4], { props: { text: '3. Test it on the dummies!' } });

  // target range
  for (const [x, z] of [[-5, 6], [0, 8], [5, 6], [-2.5, 12], [2.5, 12], [-8, 13], [8, 13]]) add('tinker_dummy', [x, 1, z], { yaw: 180 });
  // back wall + angled bumpers for ricochets
  add('block', [0, 1, 17], { scale: [8, 3, 0.5] });
  add('block', [-12, 1, 12], { scale: [3, 2.5, 0.5], yaw: 50 });
  add('block', [12, 1, 12], { scale: [3, 2.5, 0.5], yaw: -50 });
  for (const [x, z] of [[-14, -18], [14, -18], [-14, 18], [14, 18]]) add('lamp_post', [x, 1, z]);
  for (const [x, z] of [[-12, -4], [12, -4], [-12, 4], [12, 4]]) add('flowers', [x, 1, z]);
  return {
    version: 1, name: 'Tinker Bench: Target Range',
    settings: { sky: 'day', killY: -30, timeLimit: 0, hearts: 5 },
    parts: P,
  };
}
export const modsShowcase = () => (_show ||= buildModsShowcase());

export default [shard, ...MOD_DEFS.map(pickupDef), MYSTERY, bench, dummy].filter(Boolean);
