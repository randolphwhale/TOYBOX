// cloud spells (defineSpell) + hidden helper entities: `cloud_fx` (lightning strike telegraph, Eye of the Storm vortex, Tailwind
// aura, zap flash), `cloud_step_puff` (temporary cloud platform of Cloud Step) and `cloud_wingmate` (Signal Flags ally).
// Spells: Tailwind, Cloud Step, Eye of the Storm, Thunderclap, Squall Line, Silver Lining, Rain Squall.
import * as THREE from 'three';
import { defineSpell } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { Mech, num } from '../../parts/mech_util.js';
import { box } from '../../collision/shapes.js';
import { CK, C, puff, boltMesh, propeller, ball, cylC, coneC, torusC } from './models.js';
import { skyState } from './common.js';
import {updateMark} from '../../play/materialMark.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const foes = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || [];
export const spawnFx = (ctx, pos, props) => { try { return ctx.spawn?.('cloud_fx', { pos: [pos.x, pos.y, pos.z], props }); } catch (e) { console.error(e); return null; } };
const aimPoint = (p, aim, maxD = 10) => {
  if (aim?.entity?.pos) return aim.entity.pos.clone();
  const d = aim?.point ? Math.min(maxD, aim.point.distanceTo(p.pos)) : maxD * 0.7;
  return new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * d, p.pos.y, p.pos.z + Math.cos(p.yaw) * d);
};
const hitFoe = (ctx, e, hit) => { try { e.onHit?.(hit, ctx); } catch (er) { console.error(er); } };

// ============================================================ effect entity
class CloudFx extends Entity {
  constructor(part, ctx) { super(part, ctx); const pr = part.props || {}; this.kind = pr.kind || 'strike'; this.level = pr.level || 1; this.dur = pr.dur ?? (this.kind === 'strike' ? (pr.delay ?? 0.8) + 0.45 : 4); this.r = pr.r ?? 1.6; this.T = 0; this.hits = new Map(); this.vis = this.object3D.getObjectByName('vis'); this.bolt = this.object3D.getObjectByName('bolt'); this.ring = this.object3D.getObjectByName('ring'); this.pr = pr; if (this.bolt) this.bolt.visible = false; }
  update(dt, ctx) {
    this.T += dt; const k = this.T / this.dur; const o = this.object3D; const p = ctx.player;
    const fade = Math.min(1, this.T * 5) * (k > 0.85 ? Math.max(0.01, (1 - k) / 0.15) : 1);
    if (this.kind === 'strike') {
      const delay = this.pr.delay ?? 0.8;
      if(this.strikeMark)this.pos.copy(updateMark(this.strikeMark).pos);
      if(this.T<delay&&this.strikeMark){
        // The outer ring is the danger radius throughout the warning.
        // The inner ring closes towards it without blinking out.
        const inner=this.ring?.children[1];
        if(inner)inner.scale.setScalar(.32+1.5*this.T/delay);
      }else if (this.T < delay) { if (this.ring) { this.ring.scale.setScalar(0.4 + (this.T / delay) * 0.6); this.ring.rotation.y += dt * 4; this.ring.visible = Math.sin(this.T * 30) > -0.5; } }
      else if (!this._struck) { this._struck = true; if (this.ring) this.ring.visible = false; if (this.bolt) this.bolt.visible = true; sfx(ctx, 'zap', this.pos, { pitch: 0.5 }); sfx(ctx, 'explode', this.pos, { pitch: 1.6, volume: 0.6 }); const frame=this.strikeMark?.rotation;
        const rise=new THREE.Vector3(0,.5,0);
        if(frame)rise.applyQuaternion(frame);
        fx(ctx,'shock',rise.add(this.pos),{count:20,color:0xfff36a,frame});
        fx(ctx,'ring',this.pos.clone(),{size:this.r*1.6,color:0xfff36a,frame}); try { ctx.camera?.shake?.(0.25, 160); } catch (e) {}
        const friendly = !!this.pr.friendly;
        if(!friendly&&p&&!p.dead){
          const d=_v.subVectors(p.pos,this.pos);
          if(frame)d.applyQuaternion(frame.clone().invert());
          if(Math.hypot(d.x,d.z)<this.r&&Math.abs(d.y)<2.5)
            p.hurt?.(this.pr.dmg??1,{from:this.pos.clone(),knockback:9});
        }
        for (const e of foes(ctx, this.pos, this.r + (friendly ? 0.6 : 0))) if (friendly || !e.isBoss) hitFoe(ctx, e, { kind: 'shock', element: 'shock', damage: friendly ? 1 + this.level : 1, knock: 5, from: friendly ? p : null, dir: _v.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize().clone(), pos: e.pos.clone() });
        for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.r + 1, (x) => x.part?.type === 'cloud_spark_coil') || []) e.zap?.();
      } else if (this.bolt) { this.bolt.scale.x = this.bolt.scale.z = Math.max(0.05, 1 - (this.T - delay) / 0.45); }
    } else if (this.kind === 'eye') {
      o.scale.setScalar(fade); if (this.vis) this.vis.rotation.y -= dt * 5;
      for (const e of foes(ctx, this.pos, this.r + 3)) { if (e.isBoss) continue; const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1; if (e.body) { const pull = 7 + this.level * 2; e.body.vel.x = (dx / d) * pull - (dz / d) * 3; e.body.vel.z = (dz / d) * pull + (dx / d) * 3; if (e.gravity > 0 && e.body.grounded) e.body.vel.y = Math.max(e.body.vel.y, 2); }
        const last = this.hits.get(e) ?? -9; if (d < this.r && this.T - last > 0.7) { this.hits.set(e, this.T); hitFoe(ctx, e, { kind: 'blunt', element: 'shock', damage: this.level >= 3 ? 2 : 1, knock: 0.5, from: p, dir: _v.set(dx / d, 0, dz / d).clone(), pos: e.pos.clone() }); } }
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.r + 3, (x) => x.isProp && !x.carriedBy) || []) { if (!e.body) continue; const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1; e.body.vel.x += (dx / d) * 10 * dt; e.body.vel.z += (dz / d) * 10 * dt; e.wake?.(); }
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.r + 2, (x) => x.isProjectile && !x.fromPlayer && x.owner !== p) || []) { try { e.destroy(); } catch (er) {} }
      if (Math.random() < dt * 25) { const a = Math.random() * 6.28; fx(ctx, 'poof', _w.set(this.pos.x + Math.cos(a) * this.r, this.pos.y + Math.random() * 2.5, this.pos.z + Math.sin(a) * this.r), { count: 1, color: 0xdbe8f7, speed: 2 }); }
      if (k > 0.97 && !this._boom) { this._boom = true; fx(ctx, 'ring', this.pos.clone(), { size: this.r + 2, color: 0x9fe8ff }); sfx(ctx, 'blast', this.pos, { pitch: 1.2 }); for (const e of foes(ctx, this.pos, this.r + 1)) hitFoe(ctx, e, { kind: 'blunt', element: 'shock', damage: this.level, knock: 10, from: p, dir: _v.set(e.pos.x - this.pos.x, 0.3, e.pos.z - this.pos.z).normalize().clone(), pos: e.pos.clone() }); }
    } else if (this.kind === 'tailwind') {
      const S = skyState(ctx); S.tailwindT = Math.max(0, this.dur - this.T);
      if (p && !p.dead) { this.pos.set(p.pos.x, p.pos.y, p.pos.z); const v = p.vel; const h = v ? Math.hypot(v.x, v.z) : 0;
        if (!p.mounted && h > 1) { const boost = 5 + this.level * 1.5; p.addExternalVelocity?.(_v.set((v.x / h) * boost, p.state === 'glide' ? 1.2 : 0, (v.z / h) * boost)); }
        if (p.mounted && (p.mounted.isCraft || p.mounted.isMount) && typeof p.mounted.speed === 'number') p.mounted.speed *= 1 + dt * 0.4;
        if (Math.random() < dt * 14) fx(ctx, 'poof', _w.set(p.pos.x - Math.sin(p.yaw) * 0.6, p.pos.y + 0.4 + Math.random(), p.pos.z - Math.cos(p.yaw) * 0.6), { count: 1, color: 0xffffff, speed: 1.5 }); }
      o.scale.setScalar(fade); if (this.vis) this.vis.rotation.y += dt * 8;
    } else if (this.kind === 'zapflash') { o.scale.setScalar(1 + k * 2); if (this.vis) this.vis.rotation.y += dt * 20; }
    else if (this.kind === 'rain') {
      o.scale.setScalar(fade); if (this.vis) this.vis.rotation.y += dt * 0.6;
      if (Math.random() < dt * 30) fx(ctx, 'splash', _w.set(this.pos.x + (Math.random() - 0.5) * this.r * 1.6, this.pos.y + 0.1, this.pos.z + (Math.random() - 0.5) * this.r * 1.6), { count: 1, size: 0.6 });
      if ((this._tick = (this._tick ?? 0) - dt) <= 0) { this._tick = 0.8; for (const e of foes(ctx, this.pos, this.r)) { hitFoe(ctx, e, { kind: 'water', element: 'water', damage: 1, knock: 0.5, from: p, dir: _v.set(0, -1, 0).clone(), pos: e.pos.clone() }); if (e.stopT !== undefined) e.stopT = Math.max(e.stopT, 0.15); }
        for (const e of ctx.world?.entitiesInRadius?.(this.pos, this.r, (x) => x.ignite || x.burning || x.extinguish) || []) { try { e.extinguish?.(); } catch (er) {} } }
      if (p && !p.dead && this.level >= 2 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < this.r && (this._heal = (this._heal ?? 0) + dt) > 3) { this._heal = 0; try { ctx.game?.heal?.(1); } catch (e) {} fx(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 6, color: 0x9fe8ff }); }
    }
    this.setPose(this.pos);
    if (this.T >= this.dur) this.finish();
  }
  finish() { if (this._fin) return; this._fin = true; this.destroy(); }
  dispose() { if (this.kind === 'tailwind') { try { skyState(this.ctx).tailwindT = 0; } catch (e) {} } }
}
function fxMesh(part, kit) {
  const F = CK(kit); const g = kit.group(); const pr = part?.props || {}; const kind = pr.kind || 'strike'; const r = pr.r ?? 1.6; const vis = kit.group(); vis.name = 'vis'; g.add(vis);
  if (kind === 'strike') { const ring = kit.group(); ring.name = 'ring'; g.add(ring); const t = torusC(kit, r, 0.06, F.g('bolt', 1), undefined, 28); t.rotation.x = Math.PI / 2; t.position.y = 0.08; t.castShadow = false; ring.add(t); const t2 = torusC(kit, r * 0.5, 0.04, F.g('bolt', 1), undefined, 20); t2.rotation.x = Math.PI / 2; t2.position.y = 0.08; ring.add(t2);
    const bolt = kit.group(); bolt.name = 'bolt'; g.add(bolt); for (let i = 0; i < 3; i++) { const b = boltMesh(kit, 4); b.position.y = i * 3.8; b.rotation.y = i * 1.3; b.scale.set(1.4, 1, 1.4); bolt.add(b); } const cl = puff(kit, 3, 1.2, 3, F.m('stormDark'), false); cl.position.y = 11.4; bolt.add(cl); }
  else if (kind === 'eye') { for (let i = 0; i < 6; i++) { const t = torusC(kit, r * (0.35 + i * 0.13), 0.08, kit.mat(0xdbe8f7, { transparent: true, opacity: 0.55 }), undefined, 20, Math.PI * 1.4); t.rotation.set(Math.PI / 2, 0, i * 1.1); t.position.y = 0.3 + i * 0.4; t.castShadow = false; vis.add(t); } const core = ball(kit, 0.4, F.g('glow', 1)); core.position.y = 1.2; vis.add(core); }
  else if (kind === 'tailwind') { for (let i = 0; i < 3; i++) { const t = torusC(kit, 0.7 + i * 0.12, 0.04, kit.mat(0xffffff, { transparent: true, opacity: 0.6, emissive: 0x9fe8ff, emissiveIntensity: 0.5 }), undefined, 16, Math.PI); t.rotation.set(Math.PI / 2, 0, i * 2); t.position.y = 0.2 + i * 0.5; t.castShadow = false; vis.add(t); } }
  else if (kind === 'zapflash') { for (let i = 0; i < 4; i++) { const b = boltMesh(kit, 1.2); b.rotation.set(Math.PI / 2, 0, i * 1.57); vis.add(b); } }
  else if (kind === 'rain') { const c = puff(kit, r * 1.8, 1.2, r * 1.8, F.m('storm'), false); c.position.y = 5; vis.add(c); for (let i = 0; i < 14; i++) { const d = kit.box(0.04, 0.6, 0.04, kit.mat(0x9fd8ff, { transparent: true, opacity: 0.6 })); d.position.set(Math.sin(i * 2.4) * r * 0.7, 1 + (i % 4), Math.cos(i * 2.4) * r * 0.7); d.castShadow = false; vis.add(d); } }
  return g;
}
export const fxPart = { id: 'cloud_fx', category: 'items', label: 'Cloud FX', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, buildMesh: fxMesh, create: (part, ctx) => new CloudFx(part, ctx) };

// ============================================================ Cloud Step puff (temporary platform)
class StepPuff extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = num(part, 'life', 6); this.object3D.scale.setScalar(0.01); }
  step(dt) {
    const k = this.t / this.life; const s = this.t < 0.25 ? this.t / 0.25 : k > 0.85 ? Math.max(0.05, (1 - k) / 0.15) : 1; this.object3D.scale.setScalar(s);
    if (k > 0.85 && Math.random() < dt * 10) this.burst('poof', this.world(0, 0.3, 0), { count: 1, color: 0xffffff });
    if (this.t >= this.life) { this.burst('poof', this.world(0, 0.3, 0), { count: 8, color: 0xffffff }); this.destroy(); }
  }
}
export const stepPuff = { id: 'cloud_step_puff', category: 'items', label: 'Cloud Step Puff', hidden: true, size: [1.8, 0.5, 1.8], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => { const F = CK(kit); const g = kit.group(); const p = puff(kit, 1.9, 0.55, 1.9); g.add(p); const ring = torusC(kit, 0.95, 0.03, F.g('glow', 0.8), undefined, 18); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; ring.castShadow = false; g.add(ring); return g; },
  colliders: () => [box(1.7, 0.45, 1.7)], create: (part, ctx) => new StepPuff(part, ctx) };

// ============================================================ Cadet Wingmate (Signal Flags ally)
class Wingmate extends Entity {
  constructor(part, ctx) { super(part, ctx); this.T = 0; this.life = 25; this.cd = 0.8; this.side = Math.random() < 0.5 ? -1 : 1; this.friendly = true; this.prop = this.object3D.getObjectByName('prop'); this.vel = new THREE.Vector3(); this.volley = 0; }
  order() { this.volley = 3; this.cd = 0; try { this.ctx.game?.toast?.('Wingmate: "Covering fire!"'); } catch (e) {} }
  update(dt, ctx) {
    this.T += dt; const p = ctx.player; if (!p || this.T > this.life) { this.leave(); return; }
    const tx = p.pos.x + Math.cos(p.yaw) * 2.2 * this.side - Math.sin(p.yaw) * 1.2, tz = p.pos.z - Math.sin(p.yaw) * 2.2 * this.side - Math.cos(p.yaw) * 1.2, ty = p.pos.y + 2.4 + Math.sin(this.T * 2) * 0.3;
    _v.set(tx - this.pos.x, ty - this.pos.y, tz - this.pos.z); const d = _v.length(); if (d > 40) { this.pos.set(tx, ty, tz); } else { this.vel.lerp(_v.multiplyScalar(Math.min(14, d * 3) / (d || 1)), Math.min(1, dt * 4)); this.pos.addScaledVector(this.vel, dt); }
    const h = Math.hypot(this.vel.x, this.vel.z); if (h > 0.5) this.yaw = Math.atan2(this.vel.x, this.vel.z); else this.yaw = p.yaw;
    this.object3D.rotation.z = Math.max(-0.5, Math.min(0.5, -this.vel.x * 0.03));
    if (this.prop) this.prop.rotation.z += dt * 30;
    if ((this.cd -= dt) <= 0) {
      const list = foes(ctx, this.pos, 16); let best = null, bd = 1e9; for (const e of list) { const dd = e.pos.distanceTo(this.pos); if (dd < bd) { bd = dd; best = e; } }
      if (best) { const from = this.pos.clone().setY(this.pos.y + 0.4); const dir = new THREE.Vector3(best.pos.x - from.x, best.pos.y + 0.6 - from.y, best.pos.z - from.z).normalize(); try { ctx.combat?.fire?.('cloud_wing_bolt', { from, dir, owner: p }); } catch (e) {} sfx(ctx, 'shoot', from, { pitch: 1.6, volume: 0.5 }); this.cd = this.volley > 0 ? 0.25 : 1.1; if (this.volley > 0) this.volley--; } else this.cd = 0.4;
    }
    this.setPose(this.pos, this.yaw);
  }
  leave() { if (this._left) return; this._left = true; fx(this.ctx, 'poof', this.pos.clone(), { count: 10, color: 0xffffff }); try { const pl = this.ctx.player; if (pl) pl._cloudWingT = (this.ctx.time || 0) + 6; } catch (e) {} this.destroy(); }
}
export const wingmate = { id: 'cloud_wingmate', category: 'items', label: 'Cadet Wingmate', hidden: true, size: [1.6, 1, 1.2], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => { const F = CK(kit); const g = kit.group(); for (const sx of [-1, 1]) { const w = kit.box(1.4, 0.04, 0.5, F.m('canvas')); w.position.set(sx * 0.7, 0.9, 0); w.rotation.z = sx * 0.12; g.add(w); const s = kit.box(1.4, 0.05, 0.12, F.m('cadet')); s.position.set(sx * 0.7, 0.92, 0.18); s.rotation.z = sx * 0.12; g.add(s); }
    const body = kit.roundedBox(0.3, 0.5, 0.3, 0.1, F.m('navy')); body.position.y = 0.3; g.add(body); const hd = ball(kit, 0.17, F.m(0xf2c49a)); hd.position.y = 0.95; g.add(hd); const cap = kit.cyl(0.15, 0.17, 0.1, F.m('cadet'), 10); cap.position.y = 1.05; g.add(cap); const e = F.eyes('round'); e.scale.setScalar(0.35); e.position.set(0, 0.97, 0.15); g.add(e);
    const pr = propeller(kit, 0.25, 2); pr.position.set(0, 0.6, -0.3); g.add(pr); return g; },
  create: (part, ctx) => new Wingmate(part, ctx) };

// ============================================================ spells
// Wave 4 re-home (W3-12): school / type / aspects (+ rider) declared on every cloud spell (spells.js reads these before SPELL_META)
const META = { cloud_tailwind: ['tempest', 'ward', ['wind']], cloud_cloud_step: ['tempest', 'shape', ['wind']], cloud_eye_of_storm: ['tempest', 'zone', ['wind', 'shock']],
  cloud_thunderclap: ['tempest', 'bolt', ['shock']], cloud_squall_line: ['tempest', 'bolt', ['wind']], cloud_silver_lining: ['dawn', 'ward', ['heal', 'light'], 'glowPool'],
  cloud_rain_squall: ['tide', 'zone', ['water']] };
const S = (spec) => { const m = META[spec.id]; return defineSpell({ franchise: 'cloud', ...(m ? { school: m[0], type: m[1], aspects: m[2], ...(m[3] ? { rider: m[3] } : {}) } : {}), ...spec }); };
export const tailwind = S({ id: 'cloud_tailwind', label: 'Tailwind', color: 0xbfeeff, glyph: '➾', mana: 22, cooldown: 6, tags: ['wind', 'speed', 'buff', 'movement'], description: 'A following wind for 6 s (+2 per level): you run and glide faster, every Wind Lane and Updraft gets 35% stronger, and your craft picks up speed',
  cast: (p, ctx, aim, lvl) => { if (skyState(ctx).tailwindT > 0.5) return false; spawnFx(ctx, p.pos, { kind: 'tailwind', level: lvl, dur: 4 + lvl * 2 }); sfx(ctx, 'whoosh', p.pos, { pitch: 0.8 }); try { ctx.game?.toast?.('Tailwind!'); } catch (e) {} return true; } });
export const cloudStep = S({ id: 'cloud_cloud_step', label: 'Cloud Step', color: 0xffffff, glyph: '☁', mana: 26, cooldown: 3, tags: ['platform', 'cloud', 'movement', 'build'], description: 'Conjure THREE cloud platforms stepping up and ahead of you (they last 6 s, +1 per level). Bridge gaps between sky islands!',
  cast: (p, ctx, aim, lvl) => { const f = _v.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)).clone(); let ok = false;
    for (let i = 0; i < 3; i++) { const d = 2.4 + i * 2.6, y = p.pos.y + 0.2 + i * 1.1; try { if (ctx.spawn?.('cloud_step_puff', { pos: [p.pos.x + f.x * d, y, p.pos.z + f.z * d], props: { life: 5 + lvl + i * 0.4 } })) ok = true; } catch (e) {} }
    if (ok) { sfx(ctx, 'cast', p.pos, { pitch: 1.4 }); fx(ctx, 'poof', p.pos.clone().addScaledVector(f, 2.5).setY(p.pos.y + 0.3), { count: 10, color: 0xffffff }); } return ok; } });
export const eyeOfStorm = S({ id: 'cloud_eye_of_storm', label: 'Eye of the Storm', color: 0x9fe8ff, glyph: '֎', mana: 40, cooldown: 9, tier: 2, tags: ['vortex', 'pull', 'control', 'storm', 'area'], description: 'Open a howling vortex where you aim: it PULLS foes (and props) into its eye, batters them, swallows enemy shots and bursts outward at the end',
  cast: (p, ctx, aim, lvl) => { const at = aimPoint(p, aim, 10); try { const g = ctx.world?.groundAt?.(at.x, at.z, at.y + 3, 8); if (g) at.y = g.y; } catch (e) {} spawnFx(ctx, at, { kind: 'eye', level: lvl, dur: 3 + lvl, r: 2.2 + lvl * 0.4 }); sfx(ctx, 'whoosh', at, { pitch: 0.4 }); return true; } });
export const thunderclap = S({ id: 'cloud_thunderclap', label: 'Sky Thunderclap', color: 0xfff36a, glyph: 'ϟ', mana: 28, cooldown: 2.5, tier: 1, tags: ['lightning', 'strike', 'damage', 'shock'], description: 'Call a bolt down on your target (or ahead of you): big shock damage in a ring, and it powers Spark Coils',
  cast: (p, ctx, aim, lvl) => { const at = aimPoint(p, aim, 14); try { const g = ctx.world?.groundAt?.(at.x, at.z, at.y + 3, 10); if (g) at.y = g.y; } catch (e) {} spawnFx(ctx, at, { kind: 'strike', delay: 0.35, r: 1.8 + lvl * 0.3, level: lvl, friendly: true }); sfx(ctx, 'cast', p.pos, { pitch: 0.7 }); return true; } });
export const squallLine = S({ id: 'cloud_squall_line', label: 'Squall Line', color: 0xdff6ff, glyph: '≈', mana: 20, cooldown: 2, tags: ['wind', 'push', 'knockback', 'fan'], description: 'Sweep a fan of wind rings ahead (3 + level) that hurl foes, props and boarders away',
  cast: (p, ctx, aim, lvl) => { const n = 3 + lvl; for (let i = 0; i < n; i++) { const a = p.yaw + (i - (n - 1) / 2) * 0.22; ctx.combat?.fire?.('cloud_gust_ring', { from: new THREE.Vector3(p.pos.x, p.pos.y + 0.3, p.pos.z), dir: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), owner: p }); } sfx(ctx, 'whoosh', p.pos, { pitch: 0.6 }); return true; } });
export const silverLining = S({ id: 'cloud_silver_lining', label: 'Silver Lining', color: 0xe8f0ff, glyph: '✧', mana: 35, cooldown: 10, tags: ['heal', 'support'], description: 'Every cloud has one: heal a heart (two at level 3) in a shower of silver sparkles',
  cast: (p, ctx, aim, lvl) => { try { ctx.game?.heal?.(lvl >= 3 ? 2 : 1); } catch (e) { return false; } fx(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 24, color: 0xe8f0ff }); sfx(ctx, 'heal', p.pos); return true; } });
export const rainSquall = S({ id: 'cloud_rain_squall', label: 'Rain Squall', color: 0x5a9fd8, glyph: '☔', mana: 24, cooldown: 6, tier: 1, tags: ['water', 'rain', 'area', 'extinguish'], description: 'A private raincloud over the target area for 6 s: soaks and slows foes, douses fires; at level 2+ it slowly heals you while you stand under it',
  cast: (p, ctx, aim, lvl) => { const at = aimPoint(p, aim, 9); try { const g = ctx.world?.groundAt?.(at.x, at.z, at.y + 3, 8); if (g) at.y = g.y; } catch (e) {} spawnFx(ctx, at, { kind: 'rain', level: lvl, dur: 6, r: 3 + lvl * 0.5 }); sfx(ctx, 'splash', at, { pitch: 0.6 }); return true; } });
export const SPELLS = [tailwind, cloudStep, eyeOfStorm, thunderclap, squallLine, silverLining, rainSquall];
