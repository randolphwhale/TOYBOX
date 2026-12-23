// S2 Magic & rules owns. Sports helpers (PLAN2 3f): goal sensors, scoring, pins, ball reset, generic goal parts.
// Goal parts detect PhysProps (entity.isProp; rec.id / rec.tags / rec.shape) or the player and score through scoreGoal():
//   ctx.game.score.add(team, n, tag) + ctx.objectives.report('score', {tag, n}) (player team only) + confetti + cheer.
// Exports:
//   isBall(e), propsInBox(ctx, ent, box), scoreGoal(ctx, {team, n, tag, pos, color, text}), resetProp(ctx, prop, delay)
//   class GoalSensor(host, {box:{hx,hy,hz,y0}, ring:{r,y,depth}, detect:'props'|'player'|'both', filter(e), descending})
//     .step(ctx) -> array of entities that just entered (reused array; copy if you keep it)
//   class GoalEntity (Entity) / TargetEntity (Actor, scores on onHit) / PinEntity (Actor, topples > 45 deg -> report 'pins')
//   makeGoalPart({id,label,tag,shape:'box'|'ring'|'target',size,buildMesh(kit,part),sensor,detect,points,colliders,...}) -> part def
//   makePinPart({id,label,buildMesh(kit,part),radius,height,...}) -> part def
// Goal part props: team ('player' | 'rival': who gets the point), points, tag (objective tag), resetBall (bool), accepts
// (prop id / tag filter, blank = any ball-ish prop).
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { Actor } from '../play/Actor.js';
import { cyl, box as boxCol } from '../collision/shapes.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export const isBall = (e) => !!(e && e.isProp && e.rec?.shape === 'ball');
const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p, o || {}); } catch (e) {} };

// props inside a local box of an entity (helper for goal sensors); box = {hx, hy, hz, y0}
export function propsInBox(ctx, ent, box, out = []) {
  out.length = 0; const list = ctx.world?.entitiesInRadius?.(ent.pos, Math.hypot(box.hx, box.hz, box.hy) + 2, (e) => e.isProp && !e.carriedBy) || [];
  const c = Math.cos(-ent.yaw), s = Math.sin(-ent.yaw);
  for (const e of list) {
    const dx = e.pos.x - ent.pos.x, dz = e.pos.z - ent.pos.z; const lx = dx * c + dz * s, lz = -dx * s + dz * c; const ly = e.pos.y - ent.pos.y - (box.y0 ?? 0);
    if (Math.abs(lx) <= box.hx && Math.abs(lz) <= box.hz && ly >= -0.2 && ly <= box.hy * 2) out.push(e);
  }
  return out;
}

export function scoreGoal(ctx, { team = 'player', n = 1, tag = null, pos = null, color = 0xffd23f, text = null } = {}) {
  team = team === 'rival' ? 'rival' : 'player';
  try { ctx.game?.score?.add?.(team, n, tag); } catch (e) { console.error(e); }
  if (team === 'player') { try { ctx.objectives?.report?.('score', { tag, n: 1, points: n }); } catch (e) { console.error(e); } } // objectives count goals; the scoreboard counts points
  const p = pos || ctx.player?.pos;
  if (p) {
    const q = new THREE.Vector3(p.x, p.y + 1, p.z);
    burst(ctx, 'confetti', q, { count: 50 }); burst(ctx, 'ring', q, { color, size: 2.5 }); burst(ctx, 'star', q, { count: 8 });
  }
  sound(ctx, team === 'player' ? 'cheer' : 'whistle', { pos: p || undefined }); if (team === 'player') sound(ctx, 'coin', { pitch: 1.4 });
  try { ctx.camera?.shake?.(0.15, 200); } catch (e) {}
  try { ctx.game?.toast?.(text || (team === 'player' ? `GOAL! +${n}` : 'Rival scores!')); } catch (e) {}
}

// teleport a prop back to where it was placed (after `delay` s) with a poof at both ends
export function resetProp(ctx, prop, delay = 1.0) {
  if (!prop || prop.alive === false) return;
  prop._resetT = delay;
  if (prop._resetHooked) return; prop._resetHooked = true;
  const home = Array.isArray(prop.part?.pos) ? new THREE.Vector3(+prop.part.pos[0] || 0, (+prop.part.pos[1] || 0) + 0.3, +prop.part.pos[2] || 0) : prop.pos.clone();
  const tick = (dt) => {
    if (prop.alive === false) return true;
    if ((prop._resetT -= dt) > 0) return false;
    burst(ctx, 'poof', prop.pos.clone(), { count: 8 });
    if (prop.carriedBy) { try { ctx.player?.loadout?.carry?.drop?.(); } catch (e) {} }
    prop.pos.copy(home); if (prop.body) { prop.body.vel.set(0, 0, 0); prop.body.grounded = false; } prop.sleepT = 0; prop.lastTouch = null;
    try { prop.setPose?.(prop.pos, prop.yaw); } catch (e) {}
    burst(ctx, 'sparkle', home.clone().setY(home.y + 0.5), { count: 10 });
    prop._resetHooked = false; return true;
  };
  (ctx._sportsTimers ||= []).push(tick);
}
// called by goal entities each step: advances pending ball resets (no extra system needed)
function runTimers(ctx, dt) { const t = ctx._sportsTimers; if (!t || !t.length || ctx._sportsTick === ctx.time) return; ctx._sportsTick = ctx.time; for (let i = t.length - 1; i >= 0; i--) { let done = true; try { done = t[i](dt); } catch (e) {} if (done) t.splice(i, 1); } }

function acceptsProp(e, accepts) {
  if (!e?.isProp) return false;
  if (!accepts) return e.rec?.shape === 'ball' || e.rec?.kickable || (e.rec?.tags || []).includes('ball');
  return e.rec?.id === accepts || (e.rec?.tags || []).includes(accepts) || e.rec?.shape === accepts;
}

// A ball that comes to rest on a thin rim rolls off it: in when most of it is over the hole, else away from the board.
// One left on top of the backboard drops off its front. ring = { r: middle of the band, y, z, board: its top } local metres. Called by hoops each step.
export function rollOffRim(host, ring, ctx) {
  const s = host.scale?.x || 1, sy = host.scale?.y || 1, sn = Math.sin(host.yaw), cs = Math.cos(host.yaw), y = host.pos.y + ring.y * sy;
  const x = host.pos.x + sn * ring.z * s, z = host.pos.z + cs * ring.z * s;
  for (const e of ctx.world?.entitiesInRadius?.(_v.set(x, y, z), (ring.r + 1) * s, (q) => q.isProp && !q.carriedBy && q.body?.grounded) || []) {
    if (ring.board && Math.abs(e.pos.y - host.pos.y - ring.board * sy) < 0.15) { e.body.vel.x = sn * 1.6; e.body.vel.z = cs * 1.6; continue; }
    if (Math.abs(e.pos.y - y) > 0.15) continue;
    let dx = e.pos.x - x, dz = e.pos.z - z; const d = Math.hypot(dx, dz); if (d > (ring.r + 0.45) * s) continue;
    let k = -1; if (d < 1e-3) { dx = sn; dz = cs; } else { dx /= d; dz /= d; if (d > ring.r * s) { k = 1; if (dx * sn + dz * cs < 0) { dx = sn; dz = cs; } } }
    e.body.vel.x = dx * k * 1.6; e.body.vel.z = dz * k * 1.6;
  }
}

// Shot assist: a ball Pip throws roughly toward a hoop from within 10 m becomes a lob that drops through it. A plain throw is too
// flat to come down on a 3 m rim. Close shots go up steeper, to clear the solid rim; from right under it the ball passes the rim going up.
export function shotAssist(host, ring, ctx) {
  const s = host.scale?.x || 1, sy = host.scale?.y || 1, now = ctx.time ?? 0;
  if (host._dunks?.length) host._dunks = host._dunks.filter((q) => {
    const b = q.e.body; if (!q.e.carriedBy && now < q.end && !(b.vel.y < 0 && q.e.pos.y > host.pos.y + ring.y * sy)) return true;
    if (b.ignore === host) b.ignore = q.was; return false;
  });
  if (now < (host._assistAt ?? 0)) return; host._assistAt = now + 0.03;
  const x = host.pos.x + Math.sin(host.yaw) * ring.z * s, y = host.pos.y + (ring.y + 0.11) * sy, z = host.pos.z + Math.cos(host.yaw) * ring.z * s;
  const list = ctx.world?.entitiesInRadius?.(_v.set(x, y, z), 11, (e) => e.isProp && !e.carriedBy && e.thrownT > 1.2 && !((e._hoopShotAt ?? -9) > now - 1.5 && (e._hoopShotAt ?? 0) <= now) && (e.lastTouch === 'player' || e.lastTouch === ctx.player)) || [];
  for (const e of list) {
    const b = e.body, r = e.rec?.radius ?? 0.3, dx = x - e.pos.x, dz = z - e.pos.z, d = Math.hypot(dx, dz), h = Math.hypot(b.vel.x, b.vel.z);
    e._hoopShotAt = now; // once per throw
    if (d > 10 || h < 2 || (b.vel.x * dx + b.vel.z * dz) / (h * (d || 1)) < 0.72 || r > 0.6) continue;
    const g = (e.gravity ?? 30) * (e.gravityScale ?? 1), dy = y - (e.pos.y + r), clear = (ring.r + 0.08) * s + r + 0.1;
    // Down through the hole without touching: the bigger the ball in it, the steeper it has to fall
    const fit = Math.min(0.85, r * 1.08 / ((ring.r - 0.08) * s)), fall = Math.sqrt(2 * (Math.max(0, dy) + d * fit / Math.sqrt(1 - fit * fit)) / g);
    let T = Math.max(0.5 + d * 0.085, fall); const steep = d > clear ? Math.sqrt(2 * Math.max(0, dy) / (g * (1 - clear / d))) * 1.04 : Infinity;
    if (steep <= 1.15 * Math.sqrt(30 / g)) T = Math.max(T, steep);
    else { (host._dunks ||= []).push({ e, was: b.ignore ?? null, end: now + 1.5 }); b.ignore = host; }
    b.vel.set(dx / T, (dy + 0.5 * g * T * T) / T, dz / T); b.grounded = false;
    burst(ctx, 'sparkle', e.pos.clone(), { count: 6, color: 0xff8a1f });
  }
}

export class GoalSensor {
  constructor(host, o = {}) {
    this.host = host; this.box = o.box || null; this.ring = o.ring || null; this.detect = o.detect || 'props';
    this.filter = o.filter || null; this.descending = !!o.descending; this.frame = 0; this.samples = this.ring ? new WeakMap() : null; this.inside = new Set(); this.now = new Set(); this.out = []; this._tmp = [];
  }
  _inRing(e, ctx) {
    const h = this.host, r = this.ring, s = h.scale?.x || 1;
    const c = Math.cos(-h.yaw), sn = Math.sin(-h.yaw);
    const ey = e.isProp ? e.pos.y + (e.rec?.radius ?? 0.3) : e.pos.y + 0.9;
    const dx = e.pos.x - (h.pos.x + Math.sin(h.yaw) * (r.z || 0) * s), dz = e.pos.z - (h.pos.z + Math.cos(h.yaw) * (r.z || 0) * s);
    const lx = dx * c + dz * sn, lz = -dx * sn + dz * c, ly = ey - (h.pos.y + r.y * s);
    // Sweep across the rim between consecutive samples. A ball falling
    // beside the hoop then rolling under it must not be credited.
    let prev = this.samples.get(e);
    const a = this.descending ? ly : lz, b = this.descending ? lz : ly;
    const radius = r.r * s, depth = (r.depth ?? 0.6) * s;
    let hit = !this.descending && Math.abs(a) < depth && Math.hypot(lx, b) < radius;
    if (prev && prev.frame === this.frame - 1) {
      const crosses = prev.a > 0 && a <= 0 || !this.descending && prev.a < 0 && a >= 0;
      if (crosses && Math.abs(a - prev.a) < 8) {
        const u = prev.a / (prev.a - a);
        hit ||= Math.hypot(prev.x + (lx - prev.x) * u, prev.b + (b - prev.b) * u) < radius;
      }
    } else if (this.descending) {
      hit = (e.body?.vel?.y ?? 0) < 0 && a <= 0 && a > -depth && Math.hypot(lx, b) < radius;
    }
    if (!prev) { prev = {}; this.samples.set(e, prev); }
    prev.frame = this.frame; prev.x = lx; prev.a = a; prev.b = b;
    return hit;
  }
  step(ctx) {
    this.frame++;
    const now = this.now; now.clear(); const out = this.out; out.length = 0; const h = this.host;
    if (this.detect !== 'player') {
      let cand;
      if (this.box) cand = propsInBox(ctx, h, this.box, this._tmp);
      else { cand = this._tmp; cand.length = 0; const r = ((this.ring?.r ?? 1) + Math.hypot(this.ring?.y || 0, this.ring?.z || 0)) * (h.scale?.x || 1) + 3; for (const e of ctx.world?.entitiesInRadius?.(h.pos, r, (x) => x.isProp && !x.carriedBy) || []) if (this._inRing(e, ctx)) cand.push(e); }
      for (const e of cand) if (!this.filter || this.filter(e)) now.add(e);
    }
    if (this.detect !== 'props') {
      const p = ctx.player;
      if (p && !p.dead && p.pos) {
        let inside = false;
        if (this.ring) inside = this._inRing(p, ctx);
        else if (this.box) { const b = this.box, c = Math.cos(-h.yaw), s = Math.sin(-h.yaw); const dx = p.pos.x - h.pos.x, dz = p.pos.z - h.pos.z; const lx = dx * c + dz * s, lz = -dx * s + dz * c, ly = p.pos.y - h.pos.y - (b.y0 ?? 0); inside = Math.abs(lx) <= b.hx && Math.abs(lz) <= b.hz && ly >= -0.3 && ly <= b.hy * 2; }
        if (inside) now.add(p);
      }
    }
    for (const e of now) if (!this.inside.has(e)) out.push(e);
    const keep = this.inside; this.inside = now; this.now = keep;
    return out;
  }
}

const propOf = (part, k, d) => { const v = part?.props?.[k]; return v === undefined || v === null || v === '' ? d : v; };

export class GoalEntity extends Entity {
  constructor(part, ctx, spec) {
    super(part, ctx);
    this.spec = spec; this.isGoal = true; this.t = 0; this.cd = 0;
    const accepts = String(propOf(part, 'accepts', spec.accepts || '')).trim() || null;
    this.team = propOf(part, 'team', 'player'); this.points = Math.max(1, +propOf(part, 'points', spec.points ?? 1) || 1);
    this.tag = String(propOf(part, 'tag', spec.tag || '')).trim() || spec.tag || null; this.resetBall = propOf(part, 'resetBall', true) !== false;
    const detect = spec.detect || 'props';
    this.sensor = new GoalSensor(this, { box: spec.sensor?.box, ring: spec.sensor?.ring, descending: !!spec.sensor?.descending, detect,
      filter: (e) => acceptsProp(e, accepts) });
    this.flash = this.object3D.getObjectByName('flash'); this.flashT = 0;
  }
  update(dt, ctx) {
    this.t += dt; runTimers(ctx, dt);
    if (this.cd > 0) this.cd -= dt;
    if (this.flash) { this.flashT = Math.max(0, this.flashT - dt); this.flash.visible = this.flashT > 0 && Math.sin(this.flashT * 30) > -0.3; }
    if (this.spec.solidRim) { rollOffRim(this, this.spec.solidRim, ctx); shotAssist(this, this.spec.solidRim, ctx); }
    const entered = this.sensor.step(ctx);
    for (const e of entered) {
      if (this.cd > 0) continue;
      this.cd = 0.6; this.flashT = 1.2;
      const pos = _w.copy(e.pos); pos.y += 0.5;
      scoreGoal(ctx, { team: this.team, n: this.points, tag: this.tag, pos: pos.clone(), color: this.spec.color ?? 0xffd23f, text: this.spec.cheer?.(this.points) });
      try { this.spec.onScore?.(this, e, ctx); } catch (err) { console.error(err); }
      if (e.isProp && this.resetBall) resetProp(ctx, e, 1.1);
    }
    try { this.spec.animate?.(this, dt, ctx); } catch (err) {}
  }
}

// Target: an Actor so projectiles, melee arcs, explosions and thrown props (onHit) all score. Bullseye = +2 bonus.
export class TargetEntity extends Actor {
  constructor(part, ctx, spec) {
    super(part, ctx, { radius: spec.radius ?? 0.9, height: spec.height ?? 2, hp: Infinity, stompable: false, contactDamage: 0, gravity: 0 });
    this.spec = spec; this.isTarget = true; this.noSeparate = true; this.noPush = true; this.heavy = true; this.noContact = true;
    this.team = propOf(part, 'team', 'player'); this.points = Math.max(1, +propOf(part, 'points', 1) || 1); this.tag = String(propOf(part, 'tag', spec.tag || 'target')) || 'target';
    this.cd = 0; this.t = 0; this.face = this.object3D.getObjectByName('face') || this.object3D; this.wob = 0;
    this.propSensor = new GoalSensor(this, { ring: { r: (spec.faceR ?? 0.8), y: spec.faceY ?? 1.2, depth: 0.5 }, detect: 'props', filter: (e) => e.isProp && (e.body?.vel?.lengthSq?.() ?? 0) > 9 });
  }
  update(dt, ctx) {
    this.t += dt; if (this.cd > 0) this.cd -= dt; runTimers(ctx, dt);
    if (this.wob > 0) { this.wob = Math.max(0, this.wob - dt * 2.5); this.face.rotation.x = Math.sin(this.wob * 30) * this.wob * 0.35; }
    for (const e of this.propSensor.step(ctx)) this._score(e.pos, e);
  }
  _score(pos, src) {
    if (this.cd > 0) return false; this.cd = 0.25; this.wob = 1;
    const s = this.scale.x || 1, fy = this.pos.y + (this.spec.faceY ?? 1.2) * s;
    const off = pos ? Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z, pos.y - fy) / s : 1;
    const bull = off < (this.spec.faceR ?? 0.8) * 0.3;
    const n = this.points + (bull ? 2 : 0);
    scoreGoal(this.ctx, { team: this.team, n, tag: this.tag, pos: new THREE.Vector3(this.pos.x, fy - 0.5, this.pos.z), color: bull ? 0xff4d6d : 0xffd23f, text: bull ? `BULLSEYE! +${n}` : `Hit! +${n}` });
    if (src?.isProp) resetProp(this.ctx, src, 1.2);
    return true;
  }
  onHit(hit) { if (hit?.kind === 'stomp') return false; return this._score(hit?.pos || hit?.projectile?.pos || null, null); }
  onPlayerContact() {}
  physicsStep() {}
}

// Bowling pin: topples (> 45 deg) when a moving prop, the running/diving player or any hit touches it; reports 'pins' once.
export class PinEntity extends Actor {
  constructor(part, ctx, spec) {
    super(part, ctx, { radius: spec.radius ?? 0.22, height: spec.height ?? 0.9, hp: Infinity, stompable: false, contactDamage: 0, gravity: 0 });
    this.spec = spec; this.isPin = true; this.noSeparate = true; this.noContact = false; this.down = false; this.tilt = 0; this.tiltV = 0; this.dir = new THREE.Vector3(0, 0, 1);
    this.vis = this.object3D.getObjectByName('pin') || this.object3D.children[0] || this.object3D; this.slide = new THREE.Vector3();
  }
  knock(dir, power = 4) {
    if (this.tiltV > 0 || this.down) return;
    this.dir.set(dir.x, 0, dir.z); if (this.dir.lengthSq() < 1e-6) this.dir.set(Math.random() - 0.5, 0, Math.random() - 0.5); this.dir.normalize();
    this.tiltV = Math.min(9, 3 + power * 0.6); this.slide.copy(this.dir).multiplyScalar(Math.min(4, power * 0.4));
    sound(this.ctx, 'clang', { pos: this.pos, pitch: 1.5 + Math.random() * 0.3 });
    for (const o of this.ctx.world?.entitiesInRadius?.(this.pos, 0.9, (e) => e.isPin && e !== this) || []) { _v.copy(o.pos).sub(this.pos); o._chain = { dir: _v.clone(), power: power * 0.7, t: 0.06 }; }
  }
  update(dt, ctx) {
    if (this._chain) { if ((this._chain.t -= dt) <= 0) { const c = this._chain; this._chain = null; this.knock(c.dir, c.power); } }
    if (!this.down && this.tiltV === 0) {
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, (this.spec.radius ?? 0.22) + 0.25, (x) => x.isProp && !x.carriedBy) || []) {
        const v = e.body?.vel; if (v && v.lengthSq() > 4) { this.knock(v, v.length()); break; }
      }
      const p = ctx.player;
      if (p && !p.dead && p.pos && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 0.7 && p.pos.y < this.pos.y + 1) {
        const sp = Math.hypot(p.vel?.x || 0, p.vel?.z || 0); if (sp > 2.5 || p.isDiving) this.knock(_v.set(p.vel?.x || Math.sin(p.yaw), 0, p.vel?.z || Math.cos(p.yaw)), sp + 2);
      }
    }
    if (this.tiltV > 0 && this.tilt < Math.PI / 2) {
      this.tilt = Math.min(Math.PI / 2, this.tilt + this.tiltV * dt); this.tiltV += 14 * dt;
      this.pos.addScaledVector(this.slide, dt); this.slide.multiplyScalar(Math.max(0, 1 - 4 * dt));
      const ax = _w.set(this.dir.z, 0, -this.dir.x); // world axis -> rotate the vis node in local space
      const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
      this.vis.quaternion.setFromAxisAngle(_v.set(ax.x * c + ax.z * s, 0, -ax.x * s + ax.z * c).normalize(), this.tilt);
      if (!this.down && this.tilt > Math.PI / 4) {
        this.down = true; this.setCollidersEnabled(false);
        try { ctx.objectives?.report?.('pins', { tag: this.spec.tag || 'pin' }); } catch (e) {}
        burst(ctx, 'dust', this.pos.clone(), { count: 5 });
      }
      if (this.tilt >= Math.PI / 2) { this.tiltV = 0; sound(ctx, 'land', { pos: this.pos, volume: 0.4 }); }
    }
  }
  onHit(hit) { const d = hit?.dir || _v.copy(this.pos).sub(this.ctx.player?.pos || this.pos); this.knock(d, 6); return true; }
  onPlayerContact(player) { if (this.down) return; this.knock(_v.copy(this.pos).sub(player.pos), 5); }
  physicsStep() {}
}

const sz = (s, d) => (Array.isArray(s) && s.length === 3 ? s : d);
// Generic goal part factory. shape 'box' (soccer-style mouth: sensor box), 'ring' (hoop / ring: sensor disc), 'target'.
export function makeGoalPart(spec = {}) {
  const shape = spec.shape === 'ring' || spec.shape === 'target' ? spec.shape : 'box';
  const size = sz(spec.size, shape === 'target' ? [1.8, 2.2, 0.4] : shape === 'ring' ? [1.4, 3.4, 1.4] : [4, 2.2, 1.6]);
  const sensor = spec.sensor || (shape === 'box' ? { box: { hx: size[0] / 2 - 0.25, hy: (size[1] - 0.3) / 2, hz: size[2] / 2 - 0.2, y0: 0 } } : shape === 'ring' ? { ring: { r: 0.45, y: size[1] - 0.4, z: 0.55, depth: 0.7 }, descending: true } : null);
  const def = {
    id: spec.id, category: spec.category || 'sports', label: spec.label || spec.id, franchise: spec.franchise, tier: spec.tier ?? 0,
    tags: [...new Set(['goal', 'sports', ...(spec.tags || [])])], description: spec.description || `${spec.label || 'Goal'}: get a ball in to score (counts for 'score' objectives)`,
    size, scaleMode: spec.scaleMode || 'uniform',
    props: {
      team: { type: 'select', options: ['player', 'rival'], default: 'player', label: 'Point goes to' },
      points: { type: 'number', min: 1, max: 10, step: 1, default: spec.points ?? 1, label: 'Points' },
      tag: { type: 'text', default: spec.tag || '', label: 'Objective tag' },
      ...(shape !== 'target' ? { accepts: { type: 'text', default: '', label: 'Only this ball (id/tag)' }, resetBall: { type: 'bool', default: true, label: 'Return ball after goal' } } : {}),
      ...(spec.props || {}),
    },
    buildMesh: (part, kit) => { try { return spec.buildMesh?.(kit, part) || kit.box(size[0], size[1], size[2], 0xffffff); } catch (e) { console.error('[goal ' + spec.id + ']', e); return kit.box(1, 1, 1, 0xff00ff); } },
    colliders: typeof spec.colliders === 'function' ? spec.colliders : () => [],
    create: (part, ctx) => (shape === 'target' ? new TargetEntity(part, ctx, { ...spec, tag: spec.tag || 'target' }) : new GoalEntity(part, ctx, { ...spec, sensor, tag: spec.tag || null })),
  };
  if (spec.editorGizmo) def.editorGizmo = spec.editorGizmo;
  return def;
}

export function makePinPart(spec = {}) {
  const r = spec.radius ?? 0.22, h = spec.height ?? 0.9;
  return {
    id: spec.id, category: spec.category || 'sports', label: spec.label || 'Pin', franchise: spec.franchise, tier: spec.tier ?? 0, tags: [...new Set(['pin', 'sports', 'bowling', ...(spec.tags || [])])],
    description: spec.description || 'Bowling pin: knock it over (counts for "pins" objectives)', size: [r * 2, h, r * 2], scaleMode: 'uniform', props: {},
    buildMesh: (part, kit) => { const m = spec.buildMesh?.(kit, part) || kit.capsule(r * 0.7, h - r * 1.4, 0xffffff); const pin = kit.group(m); pin.name = 'pin'; return kit.group(pin); },
    colliders: () => [cyl(r, h)],
    create: (part, ctx) => new PinEntity(part, ctx, { ...spec, radius: r, height: h }),
  };
}
export { boxCol };

// ------------------------------------------------------------------ W3-12 helpers (match AI, team goals)
export const TEAM_COLORS = { red: 0xff4d4d, blue: 0x3d7bff };
// a ball-ish prop for team sports (balls + pucks + anything tagged ball / kickable)
export const isMatchBall = (e) => !!(e && e.isProp && e.alive !== false && (e.rec?.shape === 'ball' || e.rec?.kickable || (e.rec?.tags || []).includes('ball') || (e.rec?.tags || []).includes('puck')));
// AI kick: set the prop's velocity directly (horizontal dir normalised, `speed` m/s, `lift` m/s up) and wake it
export function kickProp(ctx, prop, dir, speed, lift = 0, from = null) {
  if (!prop || prop.carriedBy || prop._goneT > 0) return false;
  _v.set(dir.x, 0, dir.z); if (_v.lengthSq() < 1e-6) return false; _v.normalize();
  prop.wake?.(); const b = prop.body; if (!b) return false;
  b.vel.set(_v.x * speed, Math.max(b.vel.y, lift), _v.z * speed); if (lift > 0) b.grounded = false;
  prop.sleepT = 0; prop.asleep = false; prop._kickCd = 0.25; if (from) prop.lastTouch = from;
  sound(ctx, 'kick', { pos: prop.pos, pitch: 0.9 + Math.random() * 0.25 }); burst(ctx, 'dust', prop.pos.clone(), { count: 3 });
  return true;
}
// launch velocity that sends a body from `a` to `b` peaking `apex` m above the higher end (gravity g); writes `out`
export function ballisticVel(a, b, apex = 1.5, g = 30, out = new THREE.Vector3()) {
  const top = Math.max(a.y, b.y) + Math.max(0.2, apex);
  const vy = Math.sqrt(2 * g * (top - a.y)); const tUp = vy / g, tDown = Math.sqrt(2 * Math.max(0.01, top - b.y) / g), T = tUp + tDown;
  return out.set((b.x - a.x) / T, vy, (b.z - a.z) / T);
}
// world-space centre of a goal's scoring mouth (box goals: sensor box centre; ring goals: rim centre)
export function goalMouth(goal, out = new THREE.Vector3()) {
  const s = goal.scale?.x || 1, r = goal.sensor?.ring;
  if (r) return out.set(goal.pos.x + Math.sin(goal.yaw) * (r.z || 0) * s, goal.pos.y + r.y * s, goal.pos.z + Math.cos(goal.yaw) * (r.z || 0) * s);
  const bx = goal.sensor?.box; return out.set(goal.pos.x, goal.pos.y + ((bx?.y0 ?? 0) + (bx?.hy ?? 1) * 0.6) * s, goal.pos.z);
}
