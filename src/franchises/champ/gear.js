import {weaponShot} from '../../systems/rangedTuning.js';
import {drawString} from '../../systems/weaponMotion.js';
// champ sports gear (defineWeapon) + projectiles (defineProjectile) + a hidden helper entity for charge / scoop / dash.
// Melee sports gear uses onUse so it can also LAUNCH balls (props) along the facing/aim direction, not just poke them.
import * as THREE from 'three';
import { defineWeapon, defineProjectile } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { C, F, foamFinger, ballMesh } from './models.js';
import { hype, hypeTick, isGolden } from './hype.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const aimYaw = (p, ctx) => (ctx.aim?.active && Number.isFinite(ctx.aim.yaw) ? ctx.aim.yaw : p.yaw);

// ------------------------------------------------------------------ shared swing
// o: {range, arc, kind, damage, knock, launch (prop speed), lift (0..1 vertical share), low (keep on ground)}
export function sportSwing(p, ctx, o) {
  if (!p?.pos) return [];
  const yaw = aimYaw(p, ctx); const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const props = safe(() => ctx.world.entitiesInRadius(p.pos, o.range + 0.6, (e) => e.isProp && !e.carriedBy)) || [];
  const hr = isGolden(ctx) || p._champHomeRun > (ctx.time ?? 0);
  const hits = safe(() => ctx.combat.meleeArc(p.pos, yaw, { range: o.range, arcDeg: o.arc ?? 110, height: o.height ?? 1.9, hit: { kind: hr ? 'star' : o.kind || 'blunt', damage: (o.damage ?? 1) * (hr ? 2 : 1), knock: (o.knock ?? 0) + (hr ? 12 : 0) }, owner: p })) || [];
  let launched = 0;
  for (const e of props) {
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > o.range + (e.rec?.radius ?? 0.3)) continue;
    if (d > 0.4 && (dx * fx + dz * fz) / d < Math.cos(((o.arc ?? 110) * Math.PI) / 360)) continue;
    if (e.pos.y > p.pos.y + 2.2 || e.pos.y < p.pos.y - 0.8) continue;
    const m = Math.sqrt(Math.max(0.2, e.mass ?? 1)); const sp = ((o.launch ?? 14) * (hr ? 1.8 : 1)) / Math.max(0.6, m * 0.75);
    const lift = o.low ? 0.08 : o.lift ?? 0.35;
    e.body.vel.set(fx * sp * (1 - lift * 0.5), sp * lift + (o.low ? 0 : 2), fz * sp * (1 - lift * 0.5)); e.body.grounded = false;
    e.lastTouch = 'player'; e.sleepT = 0; e._champStrokes = (e._champStrokes | 0) + 1; launched++;
    safe(() => ctx.particles.burst(hr ? 'fire' : 'star', e.pos.clone(), { count: 6 }));
  }
  if (launched) { safe(() => ctx.audio.play('kick', { pos: p.pos, pitch: 1.2 })); if (hr) { p._champHomeRun = 0; hype(ctx, 15, 'HOME RUN'); safe(() => ctx.camera.shake(0.25, 200)); } }
  safe(() => ctx.audio.play('swing', { pos: p.pos }));
  safe(() => ctx.particles.burst('slashArc', new THREE.Vector3(p.pos.x + fx, p.pos.y + 0.9, p.pos.z + fz), { size: o.range, color: o.color ?? 0xffffff }));
  safe(() => (p.model?.swingAnim ? p.model.swingAnim(0) : p.model?.throwAnim?.()));
  return hits;
}
// reflect enemy projectiles in front of the player (tennis racket, ping-pong)
export function reflectShots(p, ctx, range = 2.4, mul = 1.3) {
  const yaw = aimYaw(p, ctx); const fx = Math.sin(yaw), fz = Math.cos(yaw); let n = 0;
  const list = safe(() => ctx.world.entitiesInRadius(p.pos, range + 1, (e) => e.isProjectile && !e.fromPlayer)) || [];
  for (const e of list) {
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > range || (d > 0.3 && (dx * fx + dz * fz) / d < 0)) continue;
    const sp = Math.max(10, e.body.vel.length() * mul);
    let tx = fx, ty = 0.05, tz = fz;
    const src = e.owner?.pos?.isVector3 ? e.owner : null; // send it back to whoever threw it
    if (src && !src.dead) { tx = src.pos.x - e.pos.x; ty = src.pos.y + 0.8 - e.pos.y; tz = src.pos.z - e.pos.z; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; }
    e.body.vel.set(tx * sp, ty * sp, tz * sp); e.owner = p; e.fromPlayerShot = true; e.hitSet?.clear?.(); e.life = Math.max(e.life ?? 0, 2); n++;
    safe(() => ctx.particles.burst('sparkle', e.pos.clone(), { count: 8, color: 0xd7f04a }));
  }
  if (n) { safe(() => ctx.audio.play('clang', { pos: p.pos, pitch: 1.4 })); hype(ctx, 6 * n, 'Return Winner'); }
  return n;
}

// ------------------------------------------------------------------ helper entity: charge / scoop / dash (hidden part)
class ChampTicker extends Entity {
  constructor(part, ctx) {
    super(part, ctx, { object3D: new THREE.Group(), colliders: [] });
    this.kind = part.props?.kind || 'dash'; this.t = 0; this.prop = null; this.sparkT = 0;
    this.weapon = part.props?.weapon || null;
  }
  update(dt, ctx = this.ctx) {
    this.t += dt; const p = ctx.player, inp = ctx.input || {};
    hypeTick(ctx, dt);
    // This helper outlives the attack press. End a charge or scoop while
    // another body owns the buttons so its release never fires hero gear.
    if (!p || p.dead || ctx.borrow?.host || p.isHeldBy?.('glass') ||
        (this.weapon && this.weapon!==ctx.equipment?.active)) return this.end();
    if (this.kind === 'dash') {
      if (this.t > 0.45) return this.end();
      const yaw = p.yaw; p.addExternalVelocity?.(_v.set(Math.sin(yaw) * 9 * (1 - this.t / 0.5), 0, Math.cos(yaw) * 9 * (1 - this.t / 0.5)));
      if ((this.sparkT -= dt) <= 0) { this.sparkT = 0.06; safe(() => ctx.particles.burst('dust', p.pos.clone(), { count: 2 })); }
      return;
    }
    if (this.kind === 'scoop') return this.scoop(dt, ctx, p, inp);
    // charge kinds: golf, bow, javelin
    const held = inp.attack ? !!inp.attack.held : false;
    const pw = Math.min(1, this.t / 1.0);
    if (!ctx.firstPerson?.active&&(this.sparkT -= dt) <= 0) { this.sparkT = 0.1; safe(() => ctx.particles.burst('sparkle', new THREE.Vector3(p.pos.x, p.pos.y + 0.2 + pw, p.pos.z), { count: 2, color: pw >= 1 ? 0xffc61a : 0xffffff })); }
    if (held && this.t < 1.6) return;
    // This entity ticks after the player frame closes. Launch the arrow or
    // javelin in the owner's frame, including the projectile centre offset.
    const gravity=ctx.worldRef?.gravity;
    if(this.kind!=='golf'&&p.gravityFrame&&gravity)gravity.run(p,()=>this.release(pw,ctx,p));
    else this.release(pw, ctx, p);
    this.end();
  }
  release(pw, ctx, p) {
    const yaw = aimYaw(p, ctx), fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (this.kind === 'golf') {
      // sportSwing divides launch by ~0.6 for light balls: a tap is a ~3 m/s putt that rolls along the ground, full power is a lofted drive
      const putt = pw < 0.4, sp = 2.6 + 30 * pw * pw;
      sportSwing(p, ctx, { range: 1.6, arc: 100, kind: 'blunt', damage: 1 + Math.round(pw), launch: sp * 0.6, low: putt, lift: putt ? 0 : 0.2 + 0.35 * pw, height: 1.2, color: 0xffc61a });
      if (pw >= 1) hype(ctx, 3, 'Full Swing'); return;
    }
    const from = new THREE.Vector3(p.pos.x + fx * 0.6, p.pos.y + 1.2, p.pos.z + fz * 0.6);
    const dir = _d.set(fx, 0.08 + 0.12 * pw, fz).normalize();
    const ar = !ctx.firstPerson?.active&&ctx.combat?.aimRay?.(); if (ar?.entity) { dir.set(ar.entity.pos.x - from.x, ar.entity.pos.y + 0.6 - from.y, ar.entity.pos.z - from.z).normalize(); dir.y += 0.04; }
    const id = this.kind === 'bow' ? 'champ_arrow' : 'champ_javelin';
    safe(() => ctx.combat.fire(id, { ...weaponShot(ctx,p,from,dir), speedMul: 0.5 + pw }));
    safe(() => ctx.audio.play(this.kind === 'bow' ? 'bow' : 'swing', { pos: from }));
    safe(() => p.model?.throwAnim?.());
  }
  scoop(dt, ctx, p, inp) {
    if (!this.prop) {
      const yaw = p.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
      let best = null, bd = 3.2;
      for (const e of safe(() => ctx.world.entitiesInRadius(p.pos, 3.4, (e) => e.isProp && !e.carriedBy && e.alive !== false)) || []) {
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d > 0.4 && (dx * fx + dz * fz) / d < 0.2) continue;
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) { safe(() => ctx.audio.play('swing', { pos: p.pos, pitch: 1.5 })); return this.end(); }
      this.prop = best; best.carriedBy = this; best.body.vel.set(0, 0, 0); this.t = 0;
      safe(() => ctx.audio.play('pickup', { pos: p.pos })); hype(ctx, 2, 'Scooped');
    }
    const e = this.prop;
    if (!e.alive || ctx.equipment?.active !== 'champ_lacrosse_stick') return this.drop(false);
    const yaw = p.yaw;
    e.pos.set(p.pos.x + Math.sin(yaw) * 0.55 + Math.cos(yaw) * 0.35, p.pos.y + 2.0 * (p.scale || 1), p.pos.z + Math.cos(yaw) * 0.55 - Math.sin(yaw) * 0.35);
    e.setPose?.(e.pos); e.body.vel.set(0, 0, 0);
    if (this.t > 0.15 && inp.attack?.pressed) this.drop(true);
  }
  drop(sling) {
    const e = this.prop, ctx = this.ctx, p = ctx.player; this.prop = null;
    if (e) {
      e.carriedBy = null; e.sleepT = 0; e.lastTouch = 'player';
      if (sling && p) {
        const yaw = aimYaw(p, ctx); const sp = 24 / Math.max(0.8, Math.sqrt(e.mass ?? 1) * 0.8);
        e.body.vel.set(Math.sin(yaw) * sp, 5, Math.cos(yaw) * sp); e.body.grounded = false;
        safe(() => ctx.audio.play('whoosh', { pos: e.pos })); safe(() => p.model?.throwAnim?.());
      }
    }
    this.end();
  }
  end() { if (this._ended) return; this._ended = true; if (this.prop) { this.prop.carriedBy = null; this.prop = null; } this.destroy(); }
}
export const tickerDef = {
  id: 'champ_fx_ticker', category: 'gear', label: 'Champ FX', hidden: true, size: [0.2, 0.2, 0.2], scaleMode: 'none', props: {}, tier: 0,
  buildMesh: (part, kit) => kit.group(), create: (part, ctx) => new ChampTicker(part, ctx),
};
const startTicker = (p, ctx, kind) => {
  const weapon=kind==='bow'||kind==='javelin'?ctx.equipment?.active:null;
  if (kind !== 'dash' && p._champTicker && p._champTicker.alive && !p._champTicker._ended) {
    if(!p._champTicker.weapon||p._champTicker.weapon===weapon)return p._champTicker;
    p._champTicker.end();
  }
  const e = safe(() => ctx.spawn('champ_fx_ticker', { pos: [p.pos.x, p.pos.y, p.pos.z], props: { kind,weapon } }));
  if (e && kind !== 'dash') p._champTicker = e; return e;
};

// ------------------------------------------------------------------ projectiles
const projMesh = (fn) => (kit) => { const g = kit.group(); fn(kit, g); g.traverse((o) => { if (o.isMesh) o.castShadow = false; }); return g; };
export const P_TENNIS = defineProjectile({ id: 'champ_tennis_shot', franchise: 'champ', speed: 18, gravity: 6, radius: 0.16, life: 3, bounce: 3, hit: { kind: 'ball', damage: 1 }, color: C.lime, trail: 'trail',
  buildMesh: (kit) => ballMesh(kit, 'tennis', 0.15) });
export const P_ARROW = defineProjectile({ id: 'champ_arrow', franchise: 'champ', speed: 34, gravity: 5, radius: 0.12, life: 2.5, pierce: 0, hit: { kind: 'pierce', damage: 1 }, color: C.gold, trail: 'trail',
  buildMesh: projMesh((kit, g) => { const s = kit.cyl(0.025, 0.025, 0.9, C.wood, 6); s.rotation.x = Math.PI / 2; s.position.set(0, 0.12, -0.45); g.add(s); const h = kit.cone(0.06, 0.16, C.silver, 8); h.rotation.x = Math.PI / 2; h.position.set(0, 0.12, 0.45); g.add(h); for (const r of [0, Math.PI / 2]) { const f = kit.box(0.16, 0.01, 0.18, C.track); f.rotation.z = r; f.position.set(0, 0.12, -0.38); g.add(f); } }) });
export const P_JAV = defineProjectile({ id: 'champ_javelin', franchise: 'champ', speed: 28, gravity: 9, radius: 0.16, life: 3, pierce: 2, hit: { kind: 'pierce', damage: 2 }, color: C.track,
  buildMesh: projMesh((kit, g) => { const s = kit.cyl(0.035, 0.035, 2.0, C.silver, 6); s.rotation.x = Math.PI / 2; s.position.set(0, 0.16, -1.0); g.add(s); const h = kit.cone(0.06, 0.3, C.track, 8); h.rotation.x = Math.PI / 2; h.position.set(0, 0.16, 1.0); g.add(h); const gr = kit.cyl(0.05, 0.05, 0.3, C.foam, 8); gr.rotation.x = Math.PI / 2; gr.position.set(0, 0.16, -0.15); g.add(gr); }) });
export const P_DISCUS = defineProjectile({ id: 'champ_discus_shot', franchise: 'champ', speed: 22, gravity: 1, radius: 0.25, life: 2.2, bounce: 2, pierce: 1, hit: { kind: 'blunt', damage: 1 }, color: C.silver,
  buildMesh: projMesh((kit, g) => { const d = kit.cyl(0.26, 0.26, 0.08, C.silver, 18, { metalness: 0.4 }); d.position.y = 0.2; g.add(d); const c = kit.cyl(0.1, 0.1, 0.1, C.gold, 12); c.position.y = 0.19; g.add(c); }) });
export const P_PAINT = defineProjectile({ id: 'champ_paint_pellet', franchise: 'champ', speed: 30, gravity: 3, radius: 0.1, life: 1.5, hit: { kind: 'shot', damage: 1 }, color: C.pink, trail: 'trail',
  onImpact: (proj, h, ctx) => { safe(() => ctx.particles.burst('splash', h.point, { count: 6, color: [C.pink, C.lime, C.foam, C.yellow][(Math.random() * 4) | 0] })); } });
export const P_DODGE = defineProjectile({ id: 'champ_dodge_shot', franchise: 'champ', speed: 15, gravity: 9, radius: 0.3, life: 3, hit: { kind: 'ball', damage: 1 }, color: C.track,
  buildMesh: (kit) => ballMesh(kit, 'dodge', 0.3) });
export const P_PING = defineProjectile({ id: 'champ_pingpong_shot', franchise: 'champ', speed: 12, gravity: 0, radius: 0.14, life: 4, hit: { kind: 'ball', damage: 1 }, color: 0xfff0dd, trail: 'trail',
  buildMesh: (kit) => { const m = kit.sphere(0.13, 0xfff4e6, { emissive: 0x443322 }); m.position.y = 0.01; return kit.group(m); } });
export const P_WHISTLE = defineProjectile({ id: 'champ_whistle_note', franchise: 'champ', speed: 11, gravity: 0, radius: 0.28, life: 2.4, homing: 1.2, hit: { kind: 'shock', damage: 1 }, color: C.yellow,
  buildMesh: projMesh((kit, g) => { const n = kit.sphere(0.16, C.yellow, { emissive: 0x806000 }); n.scale.set(1.2, 0.9, 1); n.position.y = 0.05; g.add(n); const s = kit.box(0.04, 0.4, 0.04, C.yellow); s.position.set(0.15, 0.2, 0); g.add(s); const fl = kit.box(0.16, 0.06, 0.04, C.yellow); fl.position.set(0.22, 0.55, 0); g.add(fl); }) });
export const P_SHOTLOB = defineProjectile({ id: 'champ_shot_lob', franchise: 'champ', speed: 14, gravity: 20, radius: 0.32, life: 4, splash: 2.2, hit: { kind: 'explosion', damage: 1 }, color: 0x4a4f5a,
  buildMesh: (kit) => ballMesh(kit, 'shot', 0.32) });
export const P_HURDLE = defineProjectile({ id: 'champ_hurdle_roll', franchise: 'champ', speed: 10, gravity: 30, radius: 0.45, life: 5, bounce: 6, hit: { kind: 'blunt', damage: 1 }, color: C.track,
  buildMesh: projMesh((kit, g) => { const b = kit.box(1.6, 0.12, 0.12, C.track); b.position.y = 0.8; g.add(b); const b2 = kit.box(1.6, 0.1, 0.1, C.chalk); b2.position.y = 0.6; g.add(b2); for (const sx of [-0.75, 0.75]) { const l = kit.box(0.08, 0.85, 0.08, C.chalk); l.position.x = sx; g.add(l); const f = kit.box(0.08, 0.06, 0.6, C.black); f.position.x = sx; g.add(f); } }) });
export const P_SUPER = defineProjectile({ id: 'champ_super_kick_ball', franchise: 'champ', speed: 32, gravity: 0, radius: 0.4, life: 2, pierce: 4, splash: 2.5, hit: { kind: 'star', damage: 3 }, color: C.gold, trail: 'ember',
  buildMesh: (kit) => { const g = ballMesh(kit, 'soccer', 0.4); const halo = kit.sphere(0.55, C.gold, { transparent: true, opacity: 0.35, emissive: C.gold }); halo.position.y = -0.15; halo.castShadow = false; g.add(halo); return g; } });
export const P_PUCK = defineProjectile({ id: 'champ_puck_shot', franchise: 'champ', speed: 24, gravity: 0, radius: 0.2, life: 1.6, bounce: 2, hit: { kind: 'blunt', damage: 1 }, color: C.black,
  buildMesh: projMesh((kit, g) => { const d = kit.cyl(0.2, 0.2, 0.12, C.black, 16); g.add(d); }) });
export const P_SNOW = defineProjectile({ id: 'champ_confetti_shot', franchise: 'champ', speed: 20, gravity: 12, radius: 0.25, life: 2, splash: 1.6, hit: { kind: 'ball', damage: 1 }, color: C.gold, trail: 'sparkle' });

// ------------------------------------------------------------------ weapons (models point up +Y, grip at the origin)
const W = (o) => defineWeapon({ franchise: 'champ', tags: ['sports', ...(o.tags || [])], ...o });

export const bat = W({ id: 'champ_baseball_bat', label: 'Baseball Bat', kind: 'melee', tier: 0, fireRate: 2.6, color: C.wood, tags: ['baseball', 'club'],
  description: 'Swing just before an incoming shot reaches you to send it back. Hold for a stronger launch.',
  combo: [{ time: 0.38, active: [0.08, 0.2], range: 1.9, arcDeg: 120, damage: 1, hit: 'blunt', knock: 6 }],
  onUse: (p, ctx) => sportSwing(p, ctx, { range: 1.9, arc: 120, kind: 'blunt', damage: 1, knock: 6, launch: 22, lift: 0.45, color: C.wood }),
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.04, 0.035, 0.35, C.black, 8)); const b = kit.cyl(0.085, 0.045, 0.75, C.wood, 12); b.position.y = 0.33; g.add(b); const cap = kit.sphere(0.085, C.wood); cap.position.y = 1.0; g.add(cap); const knob = kit.cyl(0.06, 0.06, 0.04, C.black, 10); knob.position.y = -0.02; g.add(knob); return g; } });
export const racket = W({ id: 'champ_tennis_racket', label: 'Tennis Racket', kind: 'melee', tier: 0, fireRate: 3, color: C.lime, reflect: true, tags: ['tennis', 'reflect'],
  description: 'Swing to return enemy shots to sender (and smash balls).',
  combo: [{ time: 0.32, active: [0.05, 0.2], range: 1.8, arcDeg: 130, damage: 1, hit: 'blunt' }],
  onUse: (p, ctx) => { reflectShots(p, ctx, 2.6, 1.4); return sportSwing(p, ctx, { range: 1.8, arc: 130, kind: 'blunt', damage: 1, launch: 18, lift: 0.3, color: C.lime }); },
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.035, 0.035, 0.4, C.navy, 8)); const th = kit.cyl(0.03, 0.03, 0.18, C.chalk, 6); th.position.y = 0.4; g.add(th); const ring = kit.torus(0.22, 0.03, C.track); ring.rotation.x = 0; ring.position.y = 0.5; g.add(ring); const s = kit.box(0.36, 0.38, 0.01, C.net, { transparent: true, opacity: 0.55 }); s.position.y = 0.58; g.add(s); return g; } });
export const hockey = W({ id: 'champ_hockey_stick', label: 'Hockey Stick', kind: 'melee', tier: 0, fireRate: 3, color: C.foam, tags: ['hockey', 'ice'],
  description: 'Slap shots! Sends pucks and balls skimming along the ground.',
  combo: [{ time: 0.3, active: [0.05, 0.18], range: 1.9, arcDeg: 100, damage: 1, hit: 'blunt' }],
  onUse: (p, ctx) => sportSwing(p, ctx, { range: 2.0, arc: 100, kind: 'blunt', damage: 1, launch: 24, low: true, height: 1.0, color: C.foam }),
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.035, 0.035, 1.1, C.wood, 8); g.add(s); const tape = kit.cyl(0.04, 0.04, 0.2, C.black, 8); tape.position.y = 0.85; g.add(tape); const bl = kit.roundedBox(0.34, 0.1, 0.06, 0.03, C.foam); bl.position.set(0.14, -0.05, 0); g.add(bl); return g; } });
export const golfClub = W({ id: 'champ_golf_club', label: 'Golf Club', kind: 'tool', tier: 0, fireRate: 3, color: C.silver, charge: true, tags: ['golf', 'putter'],
  description: 'Hold attack to charge, release to swing. Full power = long drive.',
  onUse: (p, ctx) => { startTicker(p, ctx, 'golf'); },
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.022, 0.022, 1.1, C.silver, 8); g.add(s); const gr = kit.cyl(0.035, 0.035, 0.28, C.black, 8); gr.position.y = 0.82; g.add(gr); const h = kit.roundedBox(0.22, 0.1, 0.09, 0.04, C.gold); h.position.set(0.08, -0.06, 0); g.add(h); return g; } });
export const gloves = W({ id: 'champ_boxing_gloves', label: 'Boxing Gloves', kind: 'melee', tier: 0, fireRate: 6, color: C.track, tags: ['boxing', 'punch'],
  description: 'Fast jab-jab-uppercut. The uppercut pops balls skyward.',
  combo: [{ time: 0.18, active: [0.03, 0.12], range: 1.3, arcDeg: 70, damage: 1, hit: 'blunt', lunge: 2 }, { time: 0.18, active: [0.03, 0.12], range: 1.3, arcDeg: 70, damage: 1, hit: 'blunt', lunge: 2 }, { time: 0.4, active: [0.08, 0.2], range: 1.5, arcDeg: 90, damage: 2, hit: 'blunt', knock: 8 }],
  onUse: (p, ctx) => { const n = (p._champJab = ((p._champJab | 0) + 1) % 3); return n === 0 ? sportSwing(p, ctx, { range: 1.5, arc: 90, kind: 'blunt', damage: 2, knock: 8, launch: 14, lift: 0.85, color: C.track }) : sportSwing(p, ctx, { range: 1.3, arc: 70, kind: 'blunt', damage: 1, launch: 9, lift: 0.15, color: C.chalk }); },
  buildMesh: (kit) => { const g = kit.group(); const gl = kit.blob(0.2, C.track, undefined, 1, 1.1, 1.2); g.add(gl); const th = kit.sphere(0.08, C.track); th.position.set(0.16, 0.14, 0.08); g.add(th); const cuff = kit.cyl(0.13, 0.13, 0.14, C.chalk, 12); cuff.position.y = -0.12; g.add(cuff); return g; } });
export const cricketBat = W({ id: 'champ_cricket_bat', label: 'Cricket Bat', kind: 'melee', tier: 1, fireRate: 2.4, color: C.wood, tags: ['cricket', 'wicket'],
  description: 'A wide flat bat: big arc, long low drives along the ground.',
  combo: [{ time: 0.4, active: [0.08, 0.22], range: 2.0, arcDeg: 150, damage: 1, hit: 'blunt', knock: 4 }],
  onUse: (p, ctx) => sportSwing(p, ctx, { range: 2.0, arc: 150, kind: 'blunt', damage: 1, knock: 4, launch: 24, lift: 0.18, color: C.wood }),
  buildMesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.035, 0.035, 0.38, C.track, 8)); const b = kit.roundedBox(0.2, 0.72, 0.07, 0.03, 0xe8c48a); b.position.y = 0.36; g.add(b); const st = kit.box(0.2, 0.05, 0.075, C.navy); st.position.y = 0.5; g.add(st); return g; } });
export const lacrosse = W({ id: 'champ_lacrosse_stick', label: 'Lacrosse Scoop', kind: 'tool', tier: 1, fireRate: 3, color: C.purple, tags: ['lacrosse', 'catch', 'sling'],
  description: 'Attack scoops up ANY nearby prop into the net; attack again to sling it far.',
  onUse: (p, ctx) => { startTicker(p, ctx, 'scoop'); },
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.03, 0.03, 1.0, C.silver, 8); g.add(s); const h = kit.torus(0.16, 0.03, C.purple); h.scale.set(1, 1.3, 1); h.position.y = 0.98; g.add(h); const n = kit.sphere(0.13, C.net, { transparent: true, opacity: 0.6 }); n.scale.set(1, 1.1, 0.6); n.position.set(0, 1.03, -0.05); g.add(n); return g; } });
export const bow = W({ id: 'champ_archery_bow', label: 'Archery Bow', kind: 'ranged', tier: 1, fireRate: 3, color: C.gold, charge: true, projectile: 'champ_arrow', tags: ['archery', 'arrow'],
  description: 'Hold attack to draw, release to loose an arrow. Hit Archery Targets for points.',
  onUse: (p, ctx) => { startTicker(p, ctx, 'bow'); },
  muzzle:[0,.104,.35],
  buildMesh:kit=>{
    const g=kit.group(),load=kit.group(),lines=[];
    const piece=(parent,geometry,color,y,z,rx=0,rz=0)=>{
      const m=new THREE.Mesh(geometry,kit.mat(color));parent.add(m);
      m.position.set(0,y,z);m.rotation.set(rx,0,rz);return m;
    };
    // Recurved limbs, sight and two end cams distinguish the tournament
    // bow from the simple wooden arc. Grip centre is the hand socket.
    piece(g,new THREE.CylinderGeometry(.045,.045,.23,10),C.track,0,0);
    for(const s of [-1,1]){
      const path=new THREE.CatmullRomCurve3([[.08,0],[.20,.036],[.36,.015],[.50,-.076],[.565,-.073]]
        .map(([y,z])=>new THREE.Vector3(0,y*s,z)));
      piece(g,new THREE.TubeGeometry(path,12,.029,8),C.wood,0,0);
      piece(g,new THREE.CylinderGeometry(.039,.039,.042,8),C.gold,.167*s,.032);
      piece(g,new THREE.CylinderGeometry(.061,.061,.05,12),C.navy,.565*s,-.073,0,Math.PI/2);
      piece(g,new THREE.CylinderGeometry(.029,.029,.066,10),C.gold,.565*s,-.073,0,Math.PI/2);
      lines.push(piece(g,new THREE.CylinderGeometry(.009,.009,1,6),C.chalk,0,0));
    }
    piece(g,new THREE.BoxGeometry(.021,.029,.133),C.navy,.152,.102);
    piece(g,new THREE.TorusGeometry(.052,.011,6,14),C.track,.204,.158);
    piece(load,new THREE.CylinderGeometry(.014,.014,.77,8),C.silver,0,.385,Math.PI/2);
    piece(load,new THREE.ConeGeometry(.046,.122,8),C.navy,0,.82,Math.PI/2);
    piece(load,new THREE.BoxGeometry(.012,.096,.11),C.track,0,.081);
    piece(load,new THREE.BoxGeometry(.096,.012,.11),C.track,0,.081);
    g.add(load);load.position.y=.104;
    g.stockDraw={load,lines,half:.565,rest:-.129,pull:.40};drawString(g,0);
    return g;
  } });
export const javelin = W({ id: 'champ_javelin_thrower', label: 'Javelin', kind: 'ranged', tier: 1, fireRate: 1.5, color: C.track, charge: true, projectile: 'champ_javelin', tags: ['athletics', 'spear', 'throw'],
  description: 'Hold to wind up, release to hurl a piercing javelin.',
  onUse: (p, ctx) => { startTicker(p, ctx, 'javelin'); },
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.03, 0.03, 1.8, C.silver, 6); s.position.y = -0.6; g.add(s); const h = kit.cone(0.05, 0.25, C.track, 8); h.position.y = 1.2; g.add(h); const gr = kit.cyl(0.045, 0.045, 0.25, C.foam, 8); gr.position.y = -0.1; g.add(gr); return g; } });
export const discus = W({ id: 'champ_discus', label: 'Discus', kind: 'ranged', tier: 1, fireRate: 1.6, color: C.silver, projectile: 'champ_discus_shot', ammo: 12, tags: ['athletics', 'disc'],
  description: 'Spin and fling a ricocheting metal discus.',
  buildMesh: (kit) => { const g = kit.group(); const d = kit.cyl(0.24, 0.24, 0.07, C.silver, 18); d.rotation.x = Math.PI / 2; d.position.set(0, 0.24, -0.035); g.add(d); const c = kit.cyl(0.09, 0.09, 0.09, C.gold, 12); c.rotation.x = Math.PI / 2; c.position.set(0, 0.24, -0.045); g.add(c); return g; } });
export const paintball = W({ id: 'champ_paintball_marker', label: 'Paintball Marker', kind: 'ranged', tier: 2, fireRate: 7, auto: true, spread: 4, color: C.pink, projectile: 'champ_paint_pellet', ammo: 80, tags: ['paint', 'blaster'],
  description: 'Rapid splatty paint pellets in four flavours.',
  buildMesh: (kit) => { const g = kit.group(); const b = kit.roundedBox(0.14, 0.18, 0.5, 0.05, C.navy); b.position.set(0, 0.1, 0.1); g.add(b); const br = kit.cyl(0.03, 0.03, .605, C.black, 8); br.rotation.x = Math.PI / 2; br.position.set(0, 0.24, .295); g.add(br); const hop = kit.sphere(0.11, C.pink, { transparent: true, opacity: 0.8 }); hop.position.set(0, 0.26, 0); g.add(hop); const gr = kit.box(0.08, 0.2, 0.1, C.black); gr.position.set(0, -0.1, -0.05); g.add(gr); return g; } });
export const launcher = W({ id: 'champ_ball_launcher', label: 'Tennis Ball Launcher', kind: 'ranged', tier: 1, fireRate: 3.5, color: C.lime, projectile: 'champ_tennis_shot', ammo: 40, tags: ['tennis', 'cannon'],
  description: 'Lobs bouncy tennis balls that ricochet around corners.',
  buildMesh: (kit) => { const g = kit.group(); const t = kit.cyl(0.12, 0.1, .89, C.lime, 14); t.rotation.x = Math.PI / 2; t.position.set(0, 0.12, -.09); g.add(t); const h = kit.box(0.08, 0.22, 0.1, C.black); h.position.set(0, -0.12, -0.05); g.add(h); const r = kit.cyl(0.13, 0.13, 0.05, C.chalk, 14); r.rotation.x = Math.PI / 2; r.position.set(0, 0.12, 0.48); g.add(r); return g; } });
export const pogo = W({ id: 'champ_pogo_stick', label: 'Pogo Stick', kind: 'tool', tier: 0, fireRate: 2.2, color: C.track, tags: ['bounce', 'jump'],
  description: 'Attack on the ground for a mighty boing (and some Hype).',
  onUse: (p, ctx) => {
    if (p.grounded === false || p.mounted) return;
    safe(() => p.bounce(17)); safe(() => ctx.audio.play('bounce', { pos: p.pos })); safe(() => ctx.particles.burst('dust', p.pos.clone(), { count: 8 }));
    p._champPogo = (p._champPogo | 0) + 1; if (p._champPogo % 3 === 0) hype(ctx, 4, 'Pogo Pro');
  },
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.04, 0.04, 1.1, C.silver, 8); s.position.y = -0.5; g.add(s); const sp = kit.cyl(0.07, 0.07, 0.3, C.yellow, 10); sp.position.y = -0.5; g.add(sp); const h = kit.cyl(0.035, 0.035, 0.5, C.track, 8); h.rotation.z = Math.PI / 2; h.position.set(0.25, 0.55, 0); g.add(h); const f = kit.box(0.4, 0.04, 0.12, C.black); f.position.y = -0.3; g.add(f); return g; } });
const boardTuning = (k) => (t) => { t.runSpeed *= k; t.groundDecel *= 0.55; t.turnRate *= 0.85; };
export const skateboard = W({ id: 'champ_skateboard', label: 'Skateboard', slot: 'back', kind: 'tool', tier: 1, fireRate: 1.4, color: C.track, tags: ['skate', 'board', 'trick'],
  description: 'Back item: faster cruising; attack to kick-push a burst of speed.',
  tuning: boardTuning(1.3), onUse: (p, ctx) => { startTicker(p, ctx, 'dash'); hype(ctx, 1, 'Kickflip'); },
  buildMesh: (kit) => { const g = kit.group(); const d = kit.roundedBox(0.26, 0.05, 0.9, 0.03, C.track); d.position.y = 0.08; g.add(d); const grip = kit.box(0.24, 0.01, 0.84, C.black); grip.position.y = 0.13; g.add(grip); for (const z of [-0.32, 0.32]) for (const x of [-0.1, 0.1]) { const w = kit.cyl(0.04, 0.04, 0.05, C.yellow, 10); w.rotation.z = Math.PI / 2; w.position.set(x, 0.0, z); g.add(w); } return g; } });
export const skates = W({ id: 'champ_roller_skates', label: 'Roller Skates', slot: 'back', kind: 'tool', tier: 1, fireRate: 1.2, color: C.pink, tags: ['skate', 'drift', 'speed'],
  description: 'Back item: zoom! Faster run and slidey drifts; attack for a skate-dash.',
  tuning: boardTuning(1.4), onUse: (p, ctx) => { startTicker(p, ctx, 'dash'); },
  buildMesh: (kit) => { const g = kit.group(); for (const x of [-0.14, 0.14]) { const b = kit.roundedBox(0.16, 0.22, 0.3, 0.06, C.pink); b.position.set(x, 0.08, 0); g.add(b); for (const z of [-0.1, 0.1]) { const w = kit.cyl(0.045, 0.045, 0.05, C.yellow, 10); w.rotation.z = Math.PI / 2; w.position.set(x, 0.04, z); g.add(w); } } return g; } });
export const foamFingerW = W({ id: 'champ_foam_finger', label: 'Foam Finger', kind: 'tool', tier: 0, fireRate: 0.5, color: C.foam, tags: ['taunt', 'hype', 'fan'],
  description: 'Taunt! +Hype from the crowd, but nearby baddies come running.',
  onUse: (p, ctx) => {
    hype(ctx, 8, "We're #1"); safe(() => ctx.audio.play('cheer', { pos: p.pos }));
    for (const e of safe(() => ctx.world.entitiesInRadius(p.pos, 16, (e) => e.isEnemy && !e.dead)) || []) { safe(() => e.showAlert?.()); e.tauntT = 3; if (e.state === 'idle' || e.state === 'patrol') safe(() => e.setState?.('chase')); }
    safe(() => p.model?.throwAnim?.()); safe(() => ctx.particles.burst('star', new THREE.Vector3(p.pos.x, p.pos.y + 2.2, p.pos.z), { count: 6, color: C.foam }));
  },
  buildMesh: (kit) => foamFinger(kit, 1.2, C.foam) });
export const broom = W({ id: 'champ_curling_broom', label: 'Curling Broom', kind: 'melee', tier: 2, fireRate: 4, color: C.track, tags: ['curling', 'ice', 'sweep'],
  description: 'Sweep! Gently pushes props ahead of you along the ground.',
  onUse: (p, ctx) => sportSwing(p, ctx, { range: 1.7, arc: 80, kind: 'blunt', damage: 1, launch: 7, low: true, height: 0.9, color: C.ice }),
  buildMesh: (kit) => { const g = kit.group(); const s = kit.cyl(0.03, 0.03, 1.1, C.navy, 8); g.add(s); const h = kit.roundedBox(0.36, 0.1, 0.12, 0.04, C.track); h.position.y = -0.08; g.add(h); return g; } });
export const rope = W({ id: 'champ_jump_rope', label: 'Jump Rope', kind: 'tool', tier: 0, fireRate: 3, color: C.yellow, tags: ['rhythm', 'skip'],
  description: 'Skip in rhythm (tap every ~half second) for a growing speed streak and Hype.',
  onUse: (p, ctx) => {
    if (p.grounded === false || p.mounted) return;
    const t = ctx.time ?? 0, gap = t - (p._champRopeT ?? -9); p._champRopeT = t;
    p._champRope = gap > 0.32 && gap < 0.85 ? Math.min(8, (p._champRope | 0) + 1) : 0;
    safe(() => p.bounce(7 + p._champRope * 0.5)); safe(() => ctx.audio.play('jump', { pos: p.pos, pitch: 1.2 + p._champRope * 0.05 }));
    if (p._champRope >= 2) { startTicker(p, ctx, 'dash'); hype(ctx, p._champRope, 'Rhythm x' + p._champRope); }
  },
  buildMesh: (kit) => { const g = kit.group(); for (const x of [-0.25, 0.25]) { const h = kit.cyl(0.04, 0.04, 0.22, C.track, 8); h.position.x = x; g.add(h); } const r = kit.torus(0.26, 0.015, C.yellow); r.geometry.translate(0, -(0.26 + 0.015), 0); r.rotation.x = Math.PI / 2; r.position.y = 0.0; g.add(r); return g; } });
export const slingshotBall = W({ id: 'champ_puck_slinger', label: 'Puck Slinger', kind: 'ranged', tier: 2, fireRate: 2.5, color: C.black, projectile: 'champ_puck_shot', ammo: 30, tags: ['hockey', 'puck'],
  description: 'Fires ricocheting hard pucks.',
  buildMesh: (kit) => { const g = kit.group(); const b = kit.roundedBox(0.18, 0.18, 0.55, 0.06, C.foam); b.position.z = 0.1; g.add(b); const m = kit.cyl(0.12, 0.12, 0.08, C.black, 14); m.rotation.x = Math.PI / 2; m.position.set(0, 0.09, .345); g.add(m); return g; } });

export const PROJECTILES = [P_TENNIS, P_ARROW, P_JAV, P_DISCUS, P_PAINT, P_DODGE, P_PING, P_WHISTLE, P_SHOTLOB, P_HURDLE, P_SUPER, P_PUCK, P_SNOW];
export const GEAR = [bat, racket, hockey, golfClub, gloves, cricketBat, lacrosse, bow, javelin, discus, paintball, launcher, pogo, skateboard, skates, foamFingerW, broom, rope, slingshotBall];
export const GEAR_DEFS = [tickerDef, ...PROJECTILES, ...GEAR];
