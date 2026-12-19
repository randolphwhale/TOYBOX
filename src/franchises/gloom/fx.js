// gloom hidden helper parts spawned at runtime: fire puddle (candle imp trail), planted candle (candle staff light),
// spirit ally (summon), temporary bone bridge (spell), aura (levitate / pumpkin curse timers).
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { Actor } from '../../play/Actor.js';
import { hazardVolume, box, sensorCyl } from '../../collision/shapes.js';
import { GL, gk, emis, candle, ghost, pumpkin } from './models.js';
import { lightSet } from './veil.js';
import { gloomLive } from './enemies_base.js';

const hidden = (o) => ({ category: 'items', hidden: true, scaleMode: 'none', tier: 0, props: {}, tags: ['gloom'], ...o });
const _v = new THREE.Vector3();
const burst = (ctx, k, p, o) => { try { ctx.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, o || {}); } catch (e) {} };

// ---------------------------------------------------------------- fire puddle
class Puddle extends Entity {
  constructor(part, ctx) { super(part, ctx); this.life = 2.6; this.t = 0; }
  update(dt) { this.t += dt; const k = this.t < 0.15 ? this.t / 0.15 : this.life - this.t < 0.4 ? Math.max(0.01, (this.life - this.t) / 0.4) : 1; this.visScale.set(k, 0.6 + Math.sin(this.t * 14) * 0.25 * k, k); if (this.t > this.life) this.destroy(); }
}
export const firePuddle = hidden({
  id: 'gloom_fire_puddle', label: 'Fire Puddle', size: [0.8, 0.4, 0.8],
  buildMesh(part, kit) { const F = gk(kit); const g = kit.group(); for (const [x, z, s] of [[0, 0, 1], [0.15, 0.1, 0.7], [-0.15, -0.05, 0.6]]) { const f = kit.cone(0.22 * s, 0.45 * s, emis(F, s === 1 ? GL.flame : GL.pumpkin, 1.2), 6); f.position.set(x, 0, z); f.castShadow = false; g.add(f); } return g; },
  colliders: () => [hazardVolume(0.6, 0.35, 0.6, 'fire')],
  create: (part, ctx) => new Puddle(part, ctx),
});

// ---------------------------------------------------------------- planted candle (light source for Shylights)
class Planted extends Entity {
  constructor(part, ctx) { super(part, ctx); this.t = 0; this.life = 25; this.lightRadius = 4.5; this.lit = true; this.flame = this.object3D.getObjectByName('flame'); lightSet(ctx).add(this);
    const mine = [...lightSet(ctx)].filter((e) => e.part?.type === 'gloom_planted_candle'); if (mine.length > 3) mine[0].destroy(); }
  update(dt) { this.t += dt; if (this.flame) this.flame.scale.set(1 + Math.sin(this.t * 17) * 0.12, 1 + Math.sin(this.t * 11) * 0.2, 1); if (this.t > this.life) this.destroy(); }
  dispose() { lightSet(this.ctx).delete(this); }
  destroy() { lightSet(this.ctx).delete(this); super.destroy(); }
}
export const plantedCandle = hidden({
  id: 'gloom_planted_candle', label: 'Planted Candle', size: [0.5, 0.7, 0.5],
  buildMesh(part, kit) { const F = gk(kit); const g = kit.group(); const dish = kit.cyl(0.2, 0.16, 0.05, F.m(GL.gold), 10); g.add(dish); const c = candle(kit, F, 0.4, 0.09); c.position.y = 0.05; g.add(c); const halo = kit.sparkleRing(0.5, GL.flame); halo.position.y = 0.03; g.add(halo); return g; },
  create: (part, ctx) => new Planted(part, ctx),
});

// ---------------------------------------------------------------- spirit ally: friendly ghost that bonks enemies
class SpiritAlly extends Actor {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.35, height: 0.9 }); this.t = 0; this.level = +part.props?.level || 1; this.life = 10 + this.level * 4; this.cd = 0; this.vel = new THREE.Vector3(); this.isAlly = true; this.noSeparate = true; this.target = null;
    this.contactDamage = 0; this.stompable = false;
  }
  onPlayerContact() {}
  onHit() {}
  update(dt, ctx) {
    this.t += dt; const p = ctx.player; if (this.t > this.life || !p) { burst(ctx, 'poof', this.pos.clone().setY(this.pos.y + 0.5), { count: 10, color: GL.lilac }); this.destroy(); return; }
    this.cd -= dt;
    if (!this.target || this.target.dead || this.target.alive === false || this.target.pos.distanceTo(p.pos) > 16) {
      this.target = null; let best = 14 * 14;
      for (const e of ctx.world?.entitiesInRadius?.(p.pos, 14, (e) => e.isEnemy && !e.dead && !e.dying) || []) { const d = e.pos.distanceToSquared(this.pos); if (d < best) { best = d; this.target = e; } }
    }
    let tx, ty, tz;
    if (this.target) { tx = this.target.pos.x; ty = this.target.pos.y + 0.5; tz = this.target.pos.z; }
    else { const a = this.t * 1.5; tx = p.pos.x + Math.sin(a) * 1.4; ty = p.pos.y + 1.6 + Math.sin(this.t * 3) * 0.2; tz = p.pos.z + Math.cos(a) * 1.4; }
    _v.set(tx - this.pos.x, ty - this.pos.y, tz - this.pos.z); const d = _v.length();
    _v.multiplyScalar(Math.min(this.target ? 9 : 7, d * 3) / Math.max(d, 1e-3)); this.vel.lerp(_v, Math.min(1, dt * 5));
    this.pos.addScaledVector(this.vel, dt); if (Math.abs(this.vel.x) + Math.abs(this.vel.z) > 0.3) this.yaw = Math.atan2(this.vel.x, this.vel.z);
    if (this.target && d < 1.0 && this.cd <= 0) { this.cd = 0.8; try { this.target.onHit?.({ kind: 'magic', damage: this.level, from: p, dir: this.vel.clone().setY(0).normalize(), pos: this.target.pos.clone() }, ctx); } catch (e) {} burst(ctx, 'magic', this.pos.clone(), { count: 10, color: GL.slime }); sfx(ctx, 'zap', { pos: this.pos, pitch: 1.6, volume: 0.5 }); }
    const b = this.object3D.getObjectByName('bob'); if (b) b.position.y = Math.sin(this.t * 4) * 0.08;
    const fade = this.life - this.t < 1.5 ? (this.life - this.t) / 1.5 : 1; this.visScale.setScalar(Math.max(0.05, fade));
  }
  physicsStep() {}
}
export const spiritAlly = hidden({
  id: 'gloom_spirit_ally', label: 'Spirit Ally', size: [0.8, 1, 0.8],
  buildMesh(part, kit) { const F = gk(kit); const gh = ghost(kit, F, 0.3, { color: 0xc8ffd8 }); gh.g.name = 'bob'; const crown = kit.cone(0.12, 0.16, emis(F, GL.slime, 1), 5); crown.position.y = 0.72; gh.g.add(crown); return kit.group(gh.g); },
  create: (part, ctx) => new SpiritAlly(part, ctx),
});

// ---------------------------------------------------------------- temporary bone bridge
class TempBridge extends Entity {
  constructor(part, ctx) { super(part, ctx); this.t = 0; this.life = +part.props?.life || 9; this.visScale.set(1, 1, 0.01); }
  update(dt) {
    this.t += dt; const grow = Math.min(1, this.t / 0.35); const left = this.life - this.t;
    this.visScale.set(1, left < 1.5 ? 1 + Math.sin(this.t * 40) * 0.08 : 1, Math.max(0.01, grow));
    if (left <= 0) { burst(this.ctx, 'debris', this.pos.clone(), { count: 12, color: GL.bone }); this.destroy(); }
  }
}
export const tempBridge = hidden({
  id: 'gloom_bone_bridge_temp', label: 'Bone Bridge (spell)', size: [1.6, 0.3, 7],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group(); const bm = F.m(GL.bone);
    for (let i = 0; i < 12; i++) { const z = 0.3 + i * 0.58; const rib = kit.capsule(0.07, 1.3, bm); rib.rotation.z = Math.PI / 2; rib.position.set(0.72, 0.1, z); g.add(rib); }
    for (const x of [-0.75, 0.75]) { const sp = kit.cyl(0.08, 0.08, 7, bm, 6); sp.rotation.x = Math.PI / 2; sp.position.set(x, 0.12, 0); g.add(sp); }
    for (let i = 0; i < 3; i++) { const s = kit.blob(0.16, bm); s.position.set(-0.75, 0.15, 1 + i * 2.5); g.add(s); }
    return g;
  },
  colliders: () => [box(1.6, 0.3, 7, [0, 0, 3.5])],
  create: (part, ctx) => new TempBridge(part, ctx),
});

// ---------------------------------------------------------------- aura: timed effect bound to a target (player or enemy)
class Aura extends Entity {
  constructor(part, ctx) { super(part, ctx); const p = part.props || {}; this.kind = p.kind || 'levitate'; this.target = p.target || ctx.player; this.life = +p.life || 4; this.t = 0; this.level = +p.level || 1; this.tick = 0; }
  update(dt, ctx) {
    this.t += dt; const tg = this.target;
    if (!tg || tg.dead || tg.alive === false || this.t > this.life) { this.finish(ctx); return; }
    this.pos.copy(tg.pos);
    const ring = this.object3D.getObjectByName('ring'); if (ring) { ring.rotation.y += dt * 3; ring.position.y = (tg.body?.height ?? 1.6) * (0.2 + 0.3 * Math.sin(this.t * 3) ** 2); }
    if (this.kind === 'levitate') {
      if (tg.vel) { if (this.t < 0.1) tg.vel.y = Math.max(tg.vel.y, 7); else if (tg.vel.y < 0.8) tg.vel.y = Math.min(0.8, tg.vel.y + 60 * dt); }
      if ((this.tick -= dt) <= 0) { this.tick = 0.12; burst(ctx, 'magic', tg.pos.clone(), { count: 2, color: GL.lilac }); }
    } else if (this.kind === 'curse') {
      const hd = this.object3D.getObjectByName('phead'); if (hd) { hd.visible = true; hd.position.y = (tg.body?.height ?? 1) + 0.05; hd.rotation.y = this.t * 3; }
      if (tg.isGloom) tg.fearT = Math.max(tg.fearT, 0.2);
      else if (tg.body?.vel && (this.tick -= dt) <= 0) { this.tick = 0.5; const a = Math.random() * Math.PI * 2; tg.body.vel.x = Math.sin(a) * 4; tg.body.vel.z = Math.cos(a) * 4; tg.yaw = a; }
    }
  }
  finish(ctx) {
    if (this._done) return; this._done = true;
    if (this.kind === 'curse' && this.target && !this.target.dead) { try { this.target.onHit?.({ kind: 'magic', damage: this.level, from: ctx.player, dir: new THREE.Vector3(0, 0, 1) }, ctx); } catch (e) {} burst(ctx, 'confetti', this.target.pos.clone().setY(this.target.pos.y + 1), { count: 14 }); sfx(ctx, 'break', { pos: this.target.pos }); }
    this.destroy();
  }
}
export const aura = hidden({
  id: 'gloom_aura', label: 'Gloom Aura', size: [1, 1, 1],
  buildMesh(part, kit) {
    const F = gk(kit); const g = kit.group(); const kind = part.props?.kind || 'levitate';
    if (kind === 'curse') { const h = pumpkin(kit, F, 0.35, { angry: false }); h.name = 'phead'; g.add(h); }
    else { const r = kit.sparkleRing(0.7, GL.lilac); r.name = 'ring'; g.add(r); const r2 = kit.sparkleRing(0.5, GL.slime); r2.position.y = 0.3; r.add(r2); }
    return g;
  },
  create: (part, ctx) => new Aura(part, ctx),
});

export const FX = [firePuddle, plantedCandle, spiritAlly, tempBridge, aura];
export { gloomLive };
