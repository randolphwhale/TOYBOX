// realm "Emberhold" shared helpers: extra colours, RealmFoe base (hp, resist/weak, element statuses), curses, Imbue & Forge.
// Nothing here runs at import time.
import * as THREE from 'three';
import { EnemyBase } from '../../parts/enemies_base.js';
import { fkit } from '../_shared/fkit.js';

// extra Emberhold colours (beyond fkit PALETTES.realm)
export const C = {
  parchment: 0xd9c9a3, stone: 0xbfb49a, stoneDark: 0x8f8570, mortar: 0x7d725e, green: 0x2f7a3a, leaf: 0x3f9a46, moss: 0x5aa64a,
  purple: 0x6b3fa0, purpleLight: 0x9d6fd6, ember: 0xff7a2a, flame: 0xffc23a, wood: 0x8a5a2e, woodDark: 0x5e3b1e, straw: 0xe8c65a,
  steel: 0xc9ced8, steelDark: 0x6d7382, gold: 0xf2c14e, leather: 0x7a4a2a, bone: 0xeee4cc, slime: 0x7fc94a, frost: 0x9fe3ff,
  storm: 0xffe45a, bloom: 0x7dff7a, red: 0xc8403a, cream: 0xf2e6c8, skinGob: 0x8cc152, troll: 0x7d9a6a, night: 0x2b2440, crystal: 0xb48cff,
};
export const ELEMENT_COLOR = { fire: 0xff7a2a, frost: 0x9fe3ff, ice: 0x9fe3ff, storm: 0xffe45a, shock: 0xffe45a, bloom: 0x7dff7a };
export const R = (kit) => fkit(kit, 'realm');
export const glowMat = (F, c, i = 0.9) => F.m(c, { emissive: c, emissiveIntensity: i });

// per-level realm state (gems, forge levels, imbue), stored on ctx so it resets with the world
export function realmState(ctx) {
  if (!ctx) return { gems: 0, forge: {}, imbue: null };
  return (ctx.__realm ||= { gems: 0, forge: {}, imbue: null, curse: null });
}

// ------------------------------------------------------------------ Imbue & Forge
// The font sets an element on the active weapon for 30 s (ctx.equipment.imbue: loadout stamps it on weapon swings); forge
// levels add bonus damage. Both reach every player melee hit through a ctx.hitHooks entry 'realmForge' (installed once per
// world): pre() stamps hit.element (when the hit has none) and the forge bonus on player-owned, non-projectile weapon hits.
const FORGE_KINDS = new Set(['slash', 'pierce', 'blunt', 'magic', 'fire', 'ice', 'shock', 'crush']);
const _fx = new THREE.Vector3();
export function installForge(ctx) {
  const hk = ctx?.hitHooks; if (!Array.isArray(hk) || hk.some((h) => h?.name === 'realmForge')) return;
  hk.push({
    name: 'realmForge',
    pre(e, hit, c) {
      const st = c.__realm, pl = c.player;
      if (!st || !pl || hit.projectile || (hit.from !== pl && !hit.from?.isPlayer) || !FORGE_KINDS.has(hit.kind)) return;
      const now = c.time || 0; const im = st.imbue && st.imbue.until > now ? st.imbue : null;
      const act = c.equipment?.active; const bonus = (act && st.forge[act]) || 0;
      if (!(im && !hit.element) && !bonus) return;
      const h = { ...hit };
      if (im && !h.element) h.element = im.el;
      if (bonus) h.damage = (h.damage ?? 1) + bonus;
      return { hit: h, data: im ? im.el : null };
    },
    post(e, hit, el, res, c) {
      if (!el) return;
      try { c.particles?.burst(el === 'fire' ? 'ember' : el === 'frost' ? 'ice' : el === 'storm' ? 'shock' : 'leaf', _fx.set(e.pos.x, e.pos.y + 1, e.pos.z), { count: 8, color: ELEMENT_COLOR[el] }); } catch (er) {}
    },
  });
}
export function imbue(ctx, el, secs = 30) {
  const st = realmState(ctx); installForge(ctx);
  st.imbue = { el, until: (ctx.time || 0) + secs };
  try { if (ctx.equipment) ctx.equipment.element = el; ctx.equipment?.imbue?.(el, secs); } catch (e) {}
  try { ctx.events?.emit('equip', { id: ctx.equipment?.active, active: ctx.equipment?.active, element: el }); } catch (e) {}
}
// ------------------------------------------------------------------ curses (slow / frog), via a hidden ticking entity
export function curse(ctx, kind = 'slow', secs = 3) {
  const p = ctx?.player; if (!p || p.dead) return;
  const st = realmState(ctx);
  if (st.curse && st.curse.ent && st.curse.ent.alive !== false) { st.curse.kind = kind; st.curse.t = secs; st.curse.ent.refresh?.(); return; }
  st.curse = { kind, t: secs, ent: null };
  try { st.curse.ent = ctx.spawn?.('realm_curse_fx', { pos: [p.pos.x, p.pos.y, p.pos.z] }); } catch (e) { console.error(e); }
  try { ctx.game?.toast?.(kind === 'frog' ? 'Ribbit! You were turned into a frog!' : 'Hexed! You feel sluggish...'); } catch (e) {}
}

// ------------------------------------------------------------------ RealmFoe: hp + resist/weak + element statuses
const _t = new THREE.Vector3();
const LETHAL = new Set(['star', 'crush']);
export class RealmFoe extends EnemyBase {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.hp = this.maxHp = o.hp ?? 1; this.resist = o.resist || {}; this.weak = o.weak || {};
    this.frozenT = 0; this.rootT = 0; this.burnT = 0; this.stunT = 0; this.buffT = 0; this.iT = 0;
    this.stompable = o.stompable ?? true; this.contactDamage = o.contactDamage ?? 1;
  }
  get buffed() { return this.buffT > 0; }
  think(dt, ctx) {
    if (this.iT > 0) this.iT -= dt;
    if (this.buffT > 0) this.buffT -= dt;
    if (this.burnT > 0) { this.burnT -= dt; if (((this.burnT * 4) | 0) !== (((this.burnT + dt) * 4) | 0)) this.fx('ember', this.center(), { count: 2, color: 0xff7a2a }); if (this.burnT <= 0 && !this.dead) this.damage({ kind: 'burn', damage: 1 }); }
    if (this.frozenT > 0) { this.frozenT -= dt; this.stopH(dt, 60); if (this.frozenT <= 0) { this.glow = 0; this.fx('ice', this.center(), { count: 6 }); } return; }
    if (this.stunT > 0) { this.stunT -= dt; this.stopH(dt); if (this.rig.dizzy) this.rig.dizzy.visible = this.stunT > 0; return; }
    this.act(dt, ctx);
    if (this.rootT > 0) { this.rootT -= dt; this.body.vel.x = 0; this.body.vel.z = 0; }
    if (this.buffed) { this.glowColor.setHex(0x9d6fd6); this.glow = 0.25 + 0.15 * Math.sin(this.t * 8); } else if (this.glow > 0 && this.frozenT <= 0 && this.burnT <= 0) this.glow = 0;
  }
  act(dt, ctx) {}
  // returns the damage multiplier for a hit (0 = immune)
  mult(hit) {
    const k = hit?.kind, el = hit?.element;
    let m = 1;
    if (k && this.resist[k] !== undefined) m *= this.resist[k];
    if (el && this.resist[el] !== undefined) m *= this.resist[el];
    if (k && this.weak[k] !== undefined) m *= this.weak[k];
    if (el && this.weak[el] !== undefined) m *= this.weak[el];
    return m;
  }
  applyElement(hit) {
    const el = hit.element || (hit.kind === 'fire' ? 'fire' : hit.kind === 'ice' ? 'frost' : hit.kind === 'shock' ? 'storm' : null);
    if (!el || this.dead) return;
    if (el === 'fire') { this.burnT = 2; this.glowColor.setHex(0xff5a1a); this.glow = 0.5; }
    else if (el === 'frost' || el === 'ice') { this.frozenT = this.isBoss ? 0.8 : 2.2; this.glowColor.setHex(0x9fe3ff); this.glow = 0.8; this.fx('ice', this.center(), { count: 10 }); this.sfx('freeze'); }
    else if (el === 'storm' || el === 'shock') {
      this.stunT = Math.max(this.stunT, 0.6);
      if (!hit.chained) for (const e of this.nearbyActors(5)) { if (!e.isEnemy || e === this) continue; this.fx('shock', e.center ? e.center() : e.pos, { count: 6 }); try { e.onHit({ kind: 'shock', damage: 1, chained: true, from: hit.from, dir: _t.copy(e.pos).sub(this.pos).setY(0).normalize().clone() }, this.ctx); } catch (er) {} break; }
    } else if (el === 'bloom') { this.rootT = 3; this.fx('leaf', this.pos, { count: 10 }); }
  }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead || !hit) return;
    if (LETHAL.has(hit.kind)) { this.die(hit.kind === 'crush' ? 'squash' : 'launch', hit); return; }
    if (this.iT > 0 && hit.kind !== 'burn') return;
    if (this.block?.(hit)) { this.sfx('clang'); this.fx('sparkle', this.center(), { count: 6, color: 0xffffff }); this.poke(-0.15); return; }
    const m = this.mult(hit);
    if (m <= 0) { this.sfx('clang', { pitch: 1.3 }); this.fx('sparkle', this.center(), { count: 4, color: 0xcccccc }); return; }
    this.applyElement(hit);
    this.damage(hit, m);
  }
  damage(hit, m = 1) {
    if (this.dead) return;
    let d = (hit.damage ?? (hit.kind === 'explosion' ? 2 : 1)) * m;
    if (hit.kind === 'stomp' || hit.kind === 'pound' || hit.kind === 'dive') d = Math.max(d, hit.kind === 'pound' ? 2 : 1);
    this.hp -= d; this.iT = 0.22; this.hurtFlash(); this.poke(-0.25);
    if (hit.dir && hit.knock !== 0 && !this.heavy) { this.body.vel.x += hit.dir.x * (3 + (hit.knock || 0)); this.body.vel.z += hit.dir.z * (3 + (hit.knock || 0)); }
    this.onDamaged?.(hit);
    if (this.hp <= 0) this.die(this.deathStyle?.(hit) ?? (hit.kind === 'fire' || hit.element === 'fire' ? 'burn' : hit.kind === 'stomp' || hit.kind === 'pound' ? 'squash' : hit.kind === 'explosion' ? 'launch' : 'poof'), hit);
  }
  // simple face/approach helpers
  approach(speed, dt, rate = 6) { this.turnToPlayer(rate, dt); if (this.ledgeAhead()) { this.stopH(dt); return false; } this.walk(speed * (this.buffed ? 1.4 : 1)); return true; }
}

// small shared rig bits
export function addEyes(F, rig, style, y, z, s = 1) { const e = F.eyes(style); e.position.set(0, y, z); e.scale.setScalar(s); rig.inner.add(e); rig.root.userData.eyes = e; return e; }
