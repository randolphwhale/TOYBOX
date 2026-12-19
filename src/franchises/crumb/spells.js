// crumb spells (defineSpell) + the hidden `crumb_fx` effect entity and `crumb_jelly_pad` they spawn. Heat Wave and Flash
// Freeze drive the Heat & Chill field (heat.js), so spells solve kitchen puzzles too.
import * as THREE from 'three';
import { defineSpell } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { box } from '../../collision/shapes.js';
import { Mech, despawn, liveSet } from '../../parts/mech_util.js';
import { K, C, cookie, toastSlice, jellyDome, ball } from './models.js';
import { heatPuff } from './heat.js';

const FR = 'crumb';
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const spawn = (ctx, type, pos, props) => { try { return ctx.spawn?.(type, { pos: [pos.x, pos.y, pos.z], props }); } catch (e) { console.error(e); return null; } };
const foes = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || [];
const ahead = (p, d, out = new THREE.Vector3()) => out.set(p.pos.x + Math.sin(p.yaw) * d, p.pos.y, p.pos.z + Math.cos(p.yaw) * d);
const aimPoint = (p, aim, maxD = 12) => { if (aim?.entity?.pos) return aim.entity.pos.clone(); if (aim?.point) { const d = aim.point.distanceTo(p.pos); if (d < maxD) return aim.point.clone(); } return ahead(p, maxD * 0.6); };

// ============================================================ effect entity
class CrumbFx extends Entity {
  constructor(part, ctx) {
    super(part, ctx); const pr = part.props || {}; this.kind = pr.kind || 'rush'; this.level = pr.level || 1; this.t = 0; this.dur = pr.dur ?? 5; this.hit = new Map(); this.tick = 0;
    this.toasts = this.object3D.getObjectByName('toasts'); this.cookieM = this.object3D.getObjectByName('cookie'); this.y0 = this.pos.y;
    for (const n of ['toasts', 'cookie', 'ring']) { const o = this.object3D.getObjectByName(n); if (o) o.visible = (n === 'toasts' && this.kind === 'toasts') || (n === 'cookie' && this.kind === 'meteor') || (n === 'ring' && (this.kind === 'heat' || this.kind === 'freeze')); }
    const ring = this.object3D.getObjectByName('ring'); if (ring && this.kind === 'freeze') ring.children.forEach((c) => { c.material = ctx.kit.mat(C.ice, { transparent: true, opacity: 0.5, emissive: C.ice }); });
    if (this.kind === 'meteor') this.pos.y += 14;
  }
  update(dt, ctx) {
    this.t += dt; const p = ctx.player; const k = this.t / this.dur; const o = this.object3D;
    if (this.kind === 'rush') {
      if (p && !p.dead) { this.pos.copy(p.pos); const h = Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0); if (h > 1 && p.grounded) p.addExternalVelocity?.(_v.set((p.vel.x / h) * (3 + this.level), 0, (p.vel.z / h) * (3 + this.level))); if ((this.tick -= dt) <= 0) { this.tick = 0.06; fx(ctx, 'sparkle', _w.set(p.pos.x, p.pos.y + 0.3, p.pos.z), { count: 1, color: [C.sprinkle1, C.sprinkle2, C.sprinkle3][(Math.random() * 3) | 0] }); } }
    } else if (this.kind === 'toasts') {
      if (p && !p.dead) this.pos.copy(p.pos);
      if (this.toasts) { this.toasts.rotation.y += dt * 4; this.toasts.scale.setScalar(Math.min(1, this.t * 4) * (k > 0.9 ? (1 - k) * 10 : 1)); }
      const R = 1.8; for (let i = 0; i < 3; i++) { const a = (this.toasts?.rotation.y ?? 0) + (i * Math.PI * 2) / 3; _w.set(this.pos.x + Math.sin(a) * R, this.pos.y + 1, this.pos.z + Math.cos(a) * R);
        for (const e of foes(ctx, _w, 0.9)) { if ((this.hit.get(e) ?? -9) > this.t - 0.6) continue; this.hit.set(e, this.t); try { e.onHit?.({ kind: 'blunt', damage: this.level, knock: 8, from: p, dir: _v.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize().clone() }, ctx); } catch (err) {} }
        for (const pr of ctx.world?.entitiesInRadius?.(_w, 0.9, (e) => e.isProjectile && !e.fromPlayer && e.alive) || []) { fx(ctx, 'debris', pr.pos.clone(), { count: 4, color: C.toast }); despawn(ctx, pr); } }
    } else if (this.kind === 'meteor') {
      this.pos.y -= dt * (8 + this.t * 30); if (this.cookieM) this.cookieM.rotation.x += dt * 6;
      if (this.pos.y <= this.y0 || this.t > 3) { this.pos.y = this.y0; const c = this.pos.clone().setY(this.y0 + 0.5); try { ctx.combat?.explode?.(c, 3 + this.level * 0.5, { kind: 'explosion', damage: 2 + this.level, owner: p }); } catch (e) {} fx(ctx, 'debris', c, { count: 24, color: C.cookie }); fx(ctx, 'ring', c, { size: 4, color: C.cookie }); sfx(ctx, 'explode', c); try { ctx.camera?.shake?.(0.5, 300); } catch (e) {} despawn(ctx, this); return; }
    } else if (this.kind === 'heat' || this.kind === 'freeze') {
      const r = this.object3D.getObjectByName('ring'); if (r) { r.scale.setScalar(1 + this.t * 6); r.children.forEach((c) => { if (c.material?.opacity !== undefined) {} }); }
      if (this.t > 0.6) { despawn(ctx, this); return; }
    }
    if (this.t >= this.dur) despawn(ctx, this);
  }
}
export const fxPart = { id: 'crumb_fx', category: 'gear', label: 'Crumb Spell Effect', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, franchise: FR,
  buildMesh: (part, kit) => { const g = kit.group(); const ts = kit.group(); ts.name = 'toasts'; g.add(ts); for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; const t = toastSlice(kit, 0.8, 0.15, 0.8); t.rotation.set(Math.PI / 2, 0, 0); t.position.set(Math.sin(a) * 1.8, 0.6, Math.cos(a) * 1.8); t.rotation.y = a; ts.add(t); }
    const ck = kit.group(); ck.name = 'cookie'; g.add(ck); const c = cookie(kit, 1.6, 0.5); c.rotation.x = Math.PI / 2; c.position.set(0, 1.6, 0.25); ck.add(c);
    const ring = kit.group(); ring.name = 'ring'; g.add(ring); const rm = kit.torus(1, 0.12, kit.mat(0xff7a3a, { transparent: true, opacity: 0.6, emissive: 0xff5a2a })); rm.geometry.translate(0, -1.12, 0); rm.rotation.x = Math.PI / 2; rm.position.y = 0.3; rm.castShadow = false; ring.add(rm); return g; },
  create: (part, ctx) => new CrumbFx(part, ctx) };

// temporary set-jelly trampoline (Jelly Bounce spell)
class JellyPad extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = part.props?.life ?? 10; const s = liveSet(ctx, 'crumb_jelly_pad'); s.add(this); if (s.size > 3) { const old = [...s][0]; s.delete(old); despawn(ctx, old); } }
  step(dt, ctx) { this.life -= dt; const k = Math.min(1, this.t * 5) * (this.life < 1 ? Math.max(0.05, this.life) : 1); this.object3D.scale.set(k * (1 + Math.sin(this.t * 12) * 0.04), k, k); if (this.life <= 0) { liveSet(ctx, 'crumb_jelly_pad').delete(this); fx(ctx, 'splash', this.pos.clone(), { count: 10, color: C.jelly }); despawn(ctx, this); } }
}
export const jellyPad = { id: 'crumb_jelly_pad', category: 'contraptions', label: 'Jelly Pad', hidden: true, size: [2.4, 0.8, 2.4], scaleMode: 'none', props: {}, franchise: FR,
  buildMesh: (part, kit) => { const g = kit.group(); const j = kit.roundedBox(2.4, 0.8, 2.4, 0.3, kit.mat(C.jelly, { transparent: true, opacity: 0.85, emissive: C.jelly, emissiveIntensity: 0.25 })); g.add(j); const c = kit.sphere(0.2, C.jam); c.position.y = 0.8; g.add(c); return g; },
  colliders: () => [box(2.4, 0.8, 2.4, [0, 0, 0], { bouncy: 22 })], create: (part, ctx) => new JellyPad(part, ctx) };

// ============================================================ spells
// Wave 4: each spell declares its school / card type / aspects (+ rider) itself (the W3 SPELL_META placements, owned here now)
const DECL = {
  crumb_heat_wave: 'ember|zone|fire', crumb_flash_freeze: 'rime|zone|ice', crumb_jelly_bounce: 'grove|shape|nature,gravity', crumb_sugar_rush: 'tempest|ward|wind',
  crumb_toast_shield: 'ember|ward|shield,fire', crumb_cookie_meteor: 'grove|bolt|earth|bounce3', crumb_wind_up_call: 'clockwork|summon|summon,time',
};
const declared = (id) => { const r = DECL[id]; if (!r) return {}; const [school, type, asp, rider] = r.split('|'); return { school, type, aspects: asp.split(','), ...(rider ? { rider } : {}) }; };
const S = (spec) => defineSpell({ franchise: FR, ...declared(spec.id), ...spec });
export const heatWave = S({ id: 'crumb_heat_wave', label: 'Heat Wave', color: 0xff7a3a, glyph: '♨', mana: 30, cooldown: 3, tags: ['fire', 'heat', 'melt'],
  description: 'A blast of oven heat around you: scorches nearby foes and HEATS the area for 6 s (melts butter, boils kettles, softens jelly).',
  cast: (p, ctx, aim, level) => { const c = p.pos.clone(); heatPuff(ctx, c.clone().setY(c.y + 0.5), 1.6 + level * 0.4, 6 + level, 6); for (const e of foes(ctx, c, 4 + level)) { try { e.onHit?.({ kind: 'fire', element: 'fire', damage: level, knock: 6, from: p, dir: _v.set(e.pos.x - c.x, 0, e.pos.z - c.z).normalize().clone() }, ctx); } catch (err) {} } spawn(ctx, 'crumb_fx', c, { kind: 'heat', dur: 0.6 }); fx(ctx, 'fire', c.setY(c.y + 0.5), { count: 26, speed: 6 }); sfx(ctx, 'fire', p.pos); return true; } });
export const flashFreeze = S({ id: 'crumb_flash_freeze', label: 'Flash Freeze', color: C.ice, glyph: '❄', mana: 30, cooldown: 3, tags: ['ice', 'chill', 'freeze'],
  description: 'Open the freezer door! Freezes nearby foes solid and CHILLS the area for 6 s (sets jelly into trampolines, re-sets butter, grows ice cubes).',
  cast: (p, ctx, aim, level) => { const c = p.pos.clone(); heatPuff(ctx, c.clone().setY(c.y + 0.5), -(1.6 + level * 0.4), 6 + level, 6); for (const e of foes(ctx, c, 4 + level)) { try { e.onHit?.({ kind: 'ice', element: 'ice', damage: 1, freeze: 3 + level, from: p }, ctx); } catch (err) {} } spawn(ctx, 'crumb_fx', c, { kind: 'freeze', dur: 0.6 }); fx(ctx, 'ice', c.setY(c.y + 0.5), { count: 26, speed: 6 }); sfx(ctx, 'freeze', p.pos); return true; } });
export const jellyBounce = S({ id: 'crumb_jelly_bounce', label: 'Jelly Bounce', color: C.jelly, glyph: 'J', mana: 25, cooldown: 1.5, tags: ['jelly', 'trampoline', 'platform'],
  description: 'Plops a wobbly set-jelly trampoline in front of you (10 s, up to 3).',
  cast: (p, ctx, aim, level) => { const at = ahead(p, 2.5); let y = p.pos.y; try { const g = ctx.world?.groundAt?.(at.x, at.z, p.pos.y + 1, 6); if (g) y = g.y; } catch (e) {} spawn(ctx, 'crumb_jelly_pad', at.setY(y), { life: 8 + level * 2 }); sfx(ctx, 'bounce', at); return true; } });
export const sugarRush = S({ id: 'crumb_sugar_rush', label: 'Sugar Rush', color: C.sprinkle1, glyph: '⚡', mana: 25, cooldown: 6, tags: ['speed', 'boost', 'sugar'],
  description: 'A sprinkle-fuelled burst of speed for 5 s (faster with level).',
  cast: (p, ctx, aim, level) => { spawn(ctx, 'crumb_fx', p.pos, { kind: 'rush', level, dur: 5 }); sfx(ctx, 'powerup', p.pos); toast(ctx, 'SUGAR RUSH!'); return true; } });
export const toastShield = S({ id: 'crumb_toast_shield', label: 'Toast Shield', color: C.toast, glyph: 'T', mana: 35, cooldown: 8, tags: ['shield', 'orbit', 'toast'],
  description: 'Three slices of toast orbit you for 8 s, bonking foes and blocking enemy shots.',
  cast: (p, ctx, aim, level) => { spawn(ctx, 'crumb_fx', p.pos, { kind: 'toasts', level, dur: 8 }); sfx(ctx, 'spring', p.pos); return true; } });
export const cookieMeteor = S({ id: 'crumb_cookie_meteor', label: 'Cookie Meteor', color: C.cookie, glyph: '●', mana: 50, cooldown: 6, tags: ['meteor', 'explosion', 'cookie'],
  description: 'Summon a GIANT cookie from the sky onto your target: a crunchy explosion.',
  cast: (p, ctx, aim, level) => { const at = aimPoint(p, aim, 14); spawn(ctx, 'crumb_fx', at, { kind: 'meteor', level, dur: 4 }); sfx(ctx, 'whoosh', at); return true; } });
export const callMouse = S({ id: 'crumb_wind_up_call', label: 'Wind-up Call', color: C.steel, glyph: 'M', mana: 40, cooldown: 20, tags: ['summon', 'mount', 'mouse'],
  description: 'Turn the key! Summons a clockwork Wind-up Mouse to ride.',
  cast: (p, ctx) => { const at = ahead(p, 2); const e = spawn(ctx, 'crumb_windup_mouse', at, {}); fx(ctx, 'poof', at, { count: 12 }); sfx(ctx, 'unlock', at); return !!e; } });

export const SPELLS = [heatWave, flashFreeze, jellyBounce, sugarRush, toastShield, cookieMeteor, callMouse];
