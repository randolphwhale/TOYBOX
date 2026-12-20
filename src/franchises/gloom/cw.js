import {kartOf,hazardTouches} from '../../play/contactShape.js';
// gloom Wave 4 ENEMIES: fifteen original Gloomwick foes built around the franchise's rules (light and dark, the house's music and
// clock, watchers with vision cones). Written to the 2026-12-18 directive: every one has a verb no other enemy in the game has.
// Ten are CLOCKWORK (poses a pure function of the behaviour clock T = ctx.time + phase; rules motionStop / Start / Reverse / setSpeed
// drive it, Timing 'beat' locks it to the music); five REACT to the hero or the level's lights (still no dice: positions + ctx.time).
// Touch: S stomp / hit defeats it, B bounce / launch, P you stand on it, H harmful, X cannot be defeated (def.structural: a set piece).
// Watchers (W) carry a vision cone through the stealth system (src/systems/stealth.js): they fill '?' then '!' and fire ctx.events
// 'stealth' (the mode kit's onSpotted / "Getting spotted" rule); gloom watchers add a LIGHT RULE to what they can see.
//
// | Enemy            | Movement pattern                                   | Size   | Course role                 | Touch | Why pick it over every other enemy in the game                                          |
// |------------------|----------------------------------------------------|--------|-----------------------------|-------|------------------------------------------------------------------------------------------|
// | Candle Procession| hooded bearers walk a route in single file        | large  | light carpet (moving floor) | X     | it is not the platform: its candlelight is. Dark Floors exist only where the file walks  |
// | Falling Chandelier| hangs, shudders, drops, winches back up          | giant  | ceiling crusher             | X     | its kill zone is ALSO the only lit floor: stand in the light, but not when it shakes     |
// | Rocking Chair    | rocks on a beat, flings riders at the front peak  | large  | launcher (bounceable)       | B P X | a rhythmic forward catapult: when you board decides how far you fly                      |
// | Cobweb Shuttle   | shuttles a thread, spinning a bridge behind it    | tiny   | bridge builder              | S     | the enemy BUILDS the path (a decaying web); defeat it and the bridge never comes back    |
// | Grave Grabbers   | hands rise in a travelling wave along a row       | normal | floor hazard (catch + throw)| S     | no damage: a hand catches you and throws you back to the start of the row                |
// | Waltzing Pair    | two ghosts box-step round each other in 3/4 time  | normal | escort / patrol (dance)     | S H   | moves to the level MUSIC (a waltz bar per turn); the gap between the pair is safe        |
// | Portrait Hopper  | ghost teleports frame to frame in a set order     | normal | projectile lobber           | S*    | light the frame it is in and it is trapped there: the light, not a weapon, makes it mortal|
// | Gallery Gazer    | painted eyes sweep a cone back and forth          | normal | sentry (alarm)              | W S   | it sees you ONLY when you stand in light: snuff the candles and walk past                 |
// | Night Owl        | head turns a quarter on every beat (compass order)| tiny   | timing gate (sight)         | W S   | the inverse watcher: sees only in the DARK, and its hoot blows every nearby light out     |
// | Lantern Warden   | patrols a route, pauses and sweeps its lantern     | large  | shield (sneak from behind)  | W S*  | its vision cone IS a moving light: you need its beam on the Dark Floor, but not on you   |
// | Statue Knight    | steps toward you only while your back is turned   | normal | chaser                      | S H   | reacts to where the HERO FACES: look at it and it freezes mid-stride                     |
// | Snuffer          | walks to the nearest lit light and puts it out    | tiny   | saboteur (terrain changer)  | S     | it attacks the LEVEL, not you: every candle it snuffs turns lit floor back into a pit    |
// | Dimling          | drifts a little circle; breeds in the dark        | tiny   | swarm (grows)               | S H   | the population doubles while the room is dark; in light they freeze and pop on touch     |
// | Glare Bat        | hovers a figure-eight over a gap; flees light     | tiny   | gap guard (herdable)        | S H   | the only foe you HERD with light: raise the lantern and it backs off the gap             |
// | Moon Moths       | orbit the nearest lit light; migrate when it dies | tiny   | area denial (guards light)  | S H   | makes light dangerous: they guard whichever lamp burns, and follow it as you relight     |
// S* = only in its weak state (trapped / from behind). Sizes: tiny 6, normal 5, large 3, giant 1. Roles: 15 distinct.
import * as THREE from 'three';
import { Clockwork, CWD, ROUTE_PROPS, routePath } from '../../parts/enemies_more.js';
import { levelBpm } from '../../systems/behaviors.js';
import { yawOf } from '../../parts/enemies_base.js';
import { box as boxCollider } from '../../collision/shapes.js';
import { makePath } from '../../motion/Path.js';
import { liveSet } from '../../parts/mech_util.js';
import { GL, gk, emis, ghostMat, ghost, candle, batWings, pumpkin } from './models.js';
import { lightSet, litAt, coneCovers, heroLit, nearestLight, setLightsNear } from './light.js';

const TAU = Math.PI * 2;
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; };
const smooth = (t) => t * t * (3 - 2 * t);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };
const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const CS = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const CH = (label, tip) => ({ type: 'select', label, options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: '', tip });
// player capsule overlap with a point-ish body (x, y = body bottom, z, radius r, height h)
const touching = (p, x, y, z, r, h = 1.2) => p && p.pos && !p.dead && Math.hypot(p.pos.x - x, p.pos.z - z) < r + (p.radius ?? 0.4) && p.pos.y < y + h && p.pos.y + (p.height ?? 1.6) > y;
// a falling hero whose feet are on the top of that body
const stomping = (p, x, y, z, r, h) => p && !p.dead && (p.vel?.y ?? 0) < 0.5 && Math.hypot(p.pos.x - x, p.pos.z - z) < r + 0.25 && p.pos.y > y + h * 0.45 && p.pos.y < y + h + 0.45;
const cw = (o) => { const d = CWD({ tier: 1, franchise: 'gloom', w4: true, ...o, tags: ['gloom', 'spooky', o.sizeClass, o.role, ...(o.tags || [])] }); if (o.structural) { d.clockwork = true; d.structural = 'structural clockwork: part of the course (a power star still breaks it)'; d.tags = [...new Set([...d.tags, 'structural'])]; } return d; };
const rx = (o) => { const d = cw(o); d.clockwork = false; d.reactive = true; d.tags = d.tags.filter((t) => t !== 'clockwork'); d.tags.push('reactive', 'light rule'); return d; };
const rig = (kit, h) => { const F = gk(kit); const r = F.rigBase(h); return { F, r, I: r.inner }; };
function gLine(pts, color = 0xb79cff, closed = false) { const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false })); }
const gCircle = (R, y = 0.1, color) => { const pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, y, Math.cos(a) * R]); } return gLine(pts, color); };
function hood(kit, F, h = 1.4, c = GL.deep) { const g = kit.group(); const robe = kit.cone(0.42, h, F.m(c), 10); g.add(robe); const head = kit.sphere(0.22, F.m(c)); head.position.y = h * 0.78; g.add(head); const face = kit.sphere(0.15, F.m(0x120a1c)); face.position.set(0, h * 0.8, 0.1); g.add(face); const e = F.eyes('glow'); e.scale.setScalar(0.35); e.position.set(0, h * 0.86, 0.22); g.add(e); return g; }

// a watcher: registers a vision cone with the stealth system; blind(true) hides the hero from it (the light rule)
function watcher(e, range, fov) { e.vision = { range, fov }; try { e.ctx.stealth?.enable?.(); e.ctx.stealth?.consider?.(e); } catch (er) {} }
function blind(e, on) { e.visionDisabled = on; }
const alertState = (e) => { try { return e.ctx.stealth?.stateOf?.(e) ?? null; } catch (er) { return null; } };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, !!on); } catch (e) {} };

// =====================================================================================================================
// 1. Candle Procession: N hooded bearers walk a route in file; their pooled candlelight is lit floor (X, structural)
// =====================================================================================================================
class Procession extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 1.4 }); const pp = this.props; this.n = clamp(Math.round(num(pp.count, 4)), 1, 8); this.gap = clamp(num(pp.gap, 2.2), 0.8, 10); this.v = clamp(num(pp.speed, 1.4), 0.2, 8); this.R = clamp(num(pp.light, 2.6), 0.5, 8);
    this.noContact = true; this.stompable = false; this.members = []; for (let i = 0; i < this.n; i++) this.members.push(this.object3D.getObjectByName('b' + i));
    this.lights = this.members.map(() => ({ pos: new THREE.Vector3().copy(this.pos), lightRadius: this.R, lit: true, alive: true })); for (const L of this.lights) lightSet(ctx).add(L); }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.5, this.path.length); }
  cycleLen() { return this.period((this.path?.closed ? 1 : 2) * Math.max(1, this.L || 10) / this.v); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, 0, dt, { turnRate: Infinity }); const p = this.ctx.player; const L = this.L, cl = this.path.closed;
    for (let i = 0; i < this.n; i++) {
      let s = T * this.v - i * this.gap, dir = 1; if (cl) s = cmod(s, L); else { const u = cmod(s, 2 * L); dir = u < L ? 1 : -1; s = u < L ? u : 2 * L - u; }
      const q = this.path.at(s, _a), t = this.path.tangentAt(s, _b); const m = this.members[i];
      const lamp = this.lights[i].pos.set(q.x, q.y + 1.3, q.z);
      if (this.gravityFrame) lamp.applyQuaternion(this.gravityFrame.q);
      if (m) { m.position.set(q.x - this.home.x, q.y - this.home.y + Math.abs(Math.sin(T * 5 + i)) * 0.06, q.z - this.home.z); m.rotation.y = yawOf(t.x * dir, t.z * dir); }
      if (p && touching(p, q.x, q.y, q.z, 0.4, 1.5)) { const dx = p.pos.x - q.x, dz = p.pos.z - q.z, d = Math.hypot(dx, dz) || 1; p.addExternalVelocity?.({ x: (dx / d) * 2, y: 0, z: (dz / d) * 2 }); }
    }
  }
  onStomp() { this.clangStomp(2); }
  onActiveChange(on) { for (const L of this.lights) L.lit = on; }
  onRespawnHide() { this.onActiveChange(false); }
  onRevive() { this.onActiveChange(true); }
  dispose() { for (const L of this.lights) lightSet(this.ctx).delete(L); super.dispose?.(); }
}
function buildProcession(part, kit) {
  const { F, r, I } = rig(kit, 1.4); const n = clamp(Math.round(num(part?.props?.count, 4)), 1, 8);
  for (let i = 0; i < n; i++) { const b = named(kit.group(), 'b' + i); b.position.z = -i * num(part?.props?.gap, 2.2); b.add(hood(kit, F, 1.35, i % 2 ? GL.deep : GL.violet)); const c = candle(kit, F, 0.3, 0.07); c.position.set(0.22, 1.0, 0.3); b.add(c); const halo = new THREE.Mesh(new THREE.CircleGeometry(num(part?.props?.light, 2.6), 28).rotateX(-Math.PI / 2), kit.mat(0xffd27a, { transparent: true, opacity: 0.12, depthWrite: false })); halo.position.y = 0.05; halo.castShadow = false; b.add(halo); I.add(b); }
  return r.root;
}

// =====================================================================================================================
// 2. Falling Chandelier: hangs over a lit circle, shudders, drops, winches back up (X, structural)
// =====================================================================================================================
class Chandelier extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1 }); const pp = this.props; this.H = clamp(num(pp.height, 6), 2, 20); this.R = clamp(num(pp.radius, 2.5), 1, 6); this.hang = clamp(num(pp.hang, 3), 0.5, 20); this.rest = clamp(num(pp.rest, 1.2), 0.2, 10);
    this.noContact = true; this.stompable = false; this.ch = this.object3D.getObjectByName('ch'); this.chain = this.object3D.getObjectByName('chain'); this.y = this.H;
    const base = this.home.clone(), delta = new THREE.Vector3();
    this.light = { pos: this.pos.clone(), base, lightRadius: this.R, lit: true, alive: true, covers: (q, ex = 0) => {
      delta.subVectors(q, base);
      if (this.gravityFrame) delta.applyQuaternion(this.gravityFrame.inv);
      return Math.hypot(delta.x, delta.z) < this.R + ex && delta.y < this.y + 1 && delta.y > -1;
    } };
    lightSet(ctx).add(this.light);
  }
  onActiveChange(on) { this.light.lit = on; }
  onRespawnHide() { this.onActiveChange(false); }
  onRevive() { this.onActiveChange(true); }
  cycleLen() { return this.period(this.hang + 0.8 + 0.3 + this.rest + 1.6); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const L = this._cycleLen, k = L / (this.hang + 0.8 + 0.3 + this.rest + 1.6), c = cmod(T, L), h = this.hang * k, w = 0.8 * k, d = 0.3 * k, r = this.rest * k; let y = this.H, shake = 0;
    if (c < h) y = this.H; else if (c < h + w) { y = this.H; shake = 1; } else if (c < h + w + d) y = this.H * (1 - ((c - h - w) / d) ** 2); else if (c < h + w + d + r) y = 0; else y = this.H * smooth((c - h - w - d - r) / (L - h - w - d - r));
    this.telegraph(shake || (c > h - this.warnT && c < h) ? 1 : 0);
    const down = y < 0.2; if (down && !this._down) { this.fx('poof', _a.set(this.home.x, this.home.y + 0.3, this.home.z), { count: 14, color: 0xd8d0e8 }); this.sfx('stomp', { pitch: 0.5, volume: 0.8 }); try { this.ctx.camera?.shake?.(0.12, 160); } catch (e) {} } this._down = down;
    this.y = y; if (this.ch) { this.ch.position.y = y + (shake ? Math.sin(this.t * 70) * 0.05 : 0); this.ch.rotation.z = shake ? Math.sin(this.t * 40) * 0.05 : 0; } if (this.chain) { this.chain.position.y = y + 1.6; this.chain.scale.y = Math.max(0.05, this.H + 2 - y); }
    this.light.base.copy(this.home);
    this.light.pos.set(this.home.x, this.home.y + y + 0.8, this.home.z);
    if (this.gravityFrame) {
      this.light.base.applyQuaternion(this.gravityFrame.q);
      this.light.pos.applyQuaternion(this.gravityFrame.q);
    }
    // The descending lamp crushes once. Its resting and rising phases are safe.
    if(y<(this.prevLamp??y)){
      const under=e=>{
        const b=e.body||e;
        return Math.hypot(e.pos.x-this.home.x,e.pos.z-this.home.z)<this.R*.8+(b.radius??.4)&&
          e.pos.y<this.home.y+this.prevLamp+1.2&&e.pos.y+(b.height??1.6)>=this.home.y+y;
      };
      this.crushFoes(this.R+2,under);
      const p=this.ctx.player;
      if(p&&(under(p)||kartOf(p)&&under(kartOf(p))))this.crushHero();
    }
    this.prevLamp=y;
  }
  onStomp() { this.clangStomp(3); }
  dispose() { lightSet(this.ctx).delete(this.light); super.dispose?.(); }
}
function buildChandelier(part, kit) {
  const { F, r, I } = rig(kit, 1); const R = num(part?.props?.radius, 2.5), H = num(part?.props?.height, 6); const ch = named(kit.group(), 'ch'); ch.position.y = H; I.add(ch);
  ch.add(kit.torus(R * 0.55, 0.07, F.m(GL.gold))); const hub = kit.cyl(0.25, 0.12, 0.9, F.m(GL.gold), 10); hub.position.y = 0.2; ch.add(hub);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const c = candle(kit, F, 0.3, 0.07); c.position.set(Math.sin(a) * R * 0.55, 0.14, Math.cos(a) * R * 0.55); ch.add(c); const cr = kit.sphere(0.07, kit.mat(0xdff4ff, { transparent: true, opacity: 0.7 })); cr.position.set(Math.sin(a) * R * 0.5, -0.2, Math.cos(a) * R * 0.5); ch.add(cr); }
  const chain = named(kit.group(), 'chain'); chain.position.y = H + 1.6; const ln = kit.box(0.06, 1, 0.06, F.m(GL.iron)); chain.add(ln); I.add(chain);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(R, 32).rotateX(-Math.PI / 2), kit.mat(0xffd27a, { transparent: true, opacity: 0.16, depthWrite: false })); halo.position.y = 0.05; halo.castShadow = false; I.add(halo); return r.root;
}

// =====================================================================================================================
// 3. Rocking Chair: rocks on a period; whoever stands on the seat at the forward peak is flung forward (B P X, structural)
// =====================================================================================================================
class RockingChair extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.2 }); const pp = this.props; this.per = clamp(num(pp.rock, 2), 0.6, 10); this.power = clamp(num(pp.power, 11), 3, 30); this.noContact = true; this.stompable = false; this.seat = this.object3D.getObjectByName('rock'); }
  cycleLen() { return this.period(this.per); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const L = this._cycleLen, c = cmod(T, L) / L, a = Math.sin(c * TAU) * 0.35;
    if (this.seat) this.seat.rotation.x = a;
    const p = this.ctx.player; const fwd = c > 0.2 && c < 0.3; this.telegraph(c > 0.1 && c < 0.2 ? 1 : 0);
    if (p && fwd && !this._flung) { const [lx, lz] = LOCAL(-this.yaw, p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (Math.abs(lx) < 0.75 && Math.abs(lz) < 0.8 && p.pos.y > this.pos.y + 0.4 && p.pos.y < this.pos.y + 1.4 && (p.vel?.y ?? 0) < 2) { this._flung = true; const f = this.power; p.launch?.(new THREE.Vector3(Math.sin(this.yaw) * f * 0.8, f * 0.75, Math.cos(this.yaw) * f * 0.8), { lockMs: 250 }); this.sfx('spring', { pitch: 0.7 }); this.fx('star', this.center(), { count: 5 }); } }
    if (!fwd) this._flung = false;
  }
  onStomp() { this.springStomp(this.bounceH); }
}
function buildRocker(part, kit) {
  const { F, r, I } = rig(kit, 1.2); const rk = named(kit.group(), 'rock'); I.add(rk);
  for (const sx of [-1, 1]) { const run = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.06, 6, 20, 1.2).rotateZ(Math.PI * 1.5 - 0.6).rotateY(Math.PI / 2), F.m(GL.woodDark)); run.position.set(sx * 0.6, 1.62, 0); rk.add(run); }
  rk.add(at(F.panel(1.4, 0.15, 1.3, GL.wood, 0.05), 0, 0.45)); rk.add(at(F.panel(1.4, 1.4, 0.15, GL.wood, 0.05), 0, 0.55, -0.6)); rk.add(at(kit.box(1.2, 0.12, 1.1, F.m(GL.red)), 0, 0.6));
  for (const sx of [-1, 1]) rk.add(at(kit.box(0.1, 0.5, 1.1, F.m(GL.woodDark)), sx * 0.7, 0.6)); const e = F.eyes('button'); e.scale.setScalar(0.5); e.position.set(0, 1.55, -0.5); rk.add(e); return r.root;
}

// =====================================================================================================================
// 4. Cobweb Shuttle: a spider shuttles along a thread and spins a web bridge behind it that decays (S; defeat = no more bridge)
// =====================================================================================================================
const WEB_SEG = 1;
class CobwebShuttle extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5 }); const pp = this.props; this.len = clamp(num(pp.length, 8), 2, 24); this.v = clamp(num(pp.speed, 2.5), 0.3, 10); this.decay = clamp(num(pp.decay, 2.5), 0.3, 20); this.noContact = true; this.stompable = false;
    this.n = Math.max(1, Math.round(this.len / WEB_SEG)); this.spider = this.object3D.getObjectByName('spider'); this.segs = []; for (let i = 0; i < this.n; i++) this.segs.push(this.object3D.getObjectByName('w' + i)); this.dead_ = false; this.on = new Array(this.n).fill(false); this.contactDamage = 0; this.diveable = false; }
  cycleLen() { return this.period((2 * this.len) / this.v); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const L = this._cycleLen, k = (2 * this.len) / L, u = cmod(T, L) * k, s = u < this.len ? u : 2 * this.len - u;
    if (this.spider) { this.spider.position.z = s; this.spider.visible = !this.dead_; }
    for (let i = 0; i < this.n; i++) {
      const z = (i + 0.5) * this.len / this.n; // age of the web at segment z: time since the spider last passed it
      const passes = [z / this.len * (L / 2), L - (z / this.len) * (L / 2)].map((t0) => cmod(cmod(T, L) - t0, L)); const age = Math.min(...passes);
      // The colliders start enabled, even where no web was laid. Sync
      // from the live phase on first step, after revival and after toggles.
      const on = this.on[i] = !this.dead_ && age < this.decay;
      const c = this.colliders?.[i]; if (c) c.enabled = on;
      const m = this.segs[i];
      if (m) {
        const fall = clamp((age - this.decay) / .4, 0, 1);
        m.visible = fall < 1 && !this.dead_; m.position.y = -.5 * fall * fall;
        m.scale.set(1 - fall, 1, 1 - .7 * fall);
      }
    }
    if (this.dead_) return; const p = this.ctx.player; const [wx, wz] = LOCAL(this.homeYaw, 0, s); const sx = this.home.x + wx, sz = this.home.z + wz;
    if (p && !p.mounted && stomping(p, sx, this.home.y - 0.2, sz, 0.5, 0.5)) { this.squish(p); return; }
    if (p && hazardTouches(p, sx, this.home.y - 0.2, sz, 0.35, 0.5)) this.hurtPlayer(1, 1, _a.set(sx, p.pos.y, sz));
  }
  squish(p, hit = { kind: 'stomp' }) {
    this.dead_ = true; p?.bounce?.(11);
    this.fx('poof', this.center(), { count: 10 }); this.sfx('pop');
    for (const c of this.colliders || []) if (c) c.enabled = false;
    this.stompable = true; this.die('poof', hit);
  }
  onHit(hit) {
    if (this.dead_ || !(hit?.kind || hit?.element === 'fire')) return false;
    this.squish(null, hit); return true;
  }
  onRevive() { this.dead_ = false; }
}
function buildShuttle(part, kit) {
  const { F, r, I } = rig(kit, 0.5); const len = clamp(num(part?.props?.length, 8), 2, 24), n = Math.max(1, Math.round(len / WEB_SEG)), size = len / n; const wm = kit.mat(0xeee8ff, { transparent: true, opacity: 0.75 });
  for (let i = 0; i < n; i++) { const w = named(kit.group(), 'w' + i); w.position.z = (i + 0.5) * size; w.add(at(kit.box(1.4, 0.05, size * 0.98, wm), 0, -0.25)); for (const sx of [-0.5, 0, 0.5]) w.add(at(kit.box(0.03, 0.04, size, wm), sx, -0.2)); I.add(w); }
  I.add(at(kit.box(0.04, 0.04, len, wm), 0, 0.3, len / 2)); for (const z of [0, len]) I.add(at(kit.cyl(0.1, 0.12, 0.8, F.m(GL.woodDark), 6), 0, -0.5, z));
  const sp = named(kit.group(), 'spider'); sp.add(at(kit.blob(0.25, F.m(GL.deep), undefined, 1, 0.8, 1.2), 0, 0)); for (const sx of [-1, 1]) for (let j = 0; j < 3; j++) { const l = kit.box(0.4, 0.04, 0.04, F.m(GL.deep)); l.position.set(sx * 0.3, 0.1, -0.15 + j * 0.15); l.rotation.z = sx * 0.6; sp.add(l); } const e = F.eyes('glow'); e.scale.setScalar(0.35); e.position.set(0, 0.25, 0.25); sp.add(e); I.add(sp);
  return r.root;
}
const webColliders = (part) => { const len = clamp(num(part?.props?.length, 8), 2, 24), n = Math.max(1, Math.round(len / WEB_SEG)); const out = []; for (let i = 0; i < n; i++) out.push(boxCollider(1.4, 0.12, len / n, [0, -0.3, (i + 0.5) * len / n])); return out; };

// =====================================================================================================================
// 5. Grave Grabbers: hands rise from a row of graves in a travelling wave; a raised hand catches you and throws you back (S)
// =====================================================================================================================
class Grabbers extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 1 }); const pp = this.props; this.n = clamp(Math.round(num(pp.count, 5)), 2, 10); this.gap = clamp(num(pp.spacing, 1.6), 0.8, 5); this.step = clamp(num(pp.step, 0.45), 0.1, 3); this.up = clamp(num(pp.up, 0.9), 0.2, 5); this.hold = clamp(num(pp.hold, 0.8), 0.2, 4);
    this.noContact = true; this.stompable = false; this.hands = []; for (let i = 0; i < this.n; i++) this.hands.push(this.object3D.getObjectByName('h' + i)); this.gone = new Array(this.n).fill(false); this.grab = null; }
  cycleLen() { return this.period(this.n * this.step + this.up + 0.6); }
  handPos(i) { const [wx, wz] = LOCAL(this.homeYaw, 0, i * this.gap); return [this.home.x + wx, this.home.z + wz]; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const L = this._cycleLen, c = cmod(T, L), p = this.ctx.player;
    if (this.grab && (this.grab.player !== p || p.dead || p.mounted || !p.isHeldBy(this))) this.releaseGrab();
    if (this.grab) {
      this.grab.t -= dt;
      const [hx, hz] = this.handPos(this.grab.i);
      p.pos.set(hx, this.home.y + .9, hz); p.vel.set(0, 0, 0);
      if (this.grab.t <= 0) {
        const [sx, sz] = LOCAL(this.homeYaw, 0, -2);
        this.releaseGrab();
        p.teleport(new THREE.Vector3(this.home.x + sx, this.home.y + .3, this.home.z + sz));
        this.sfx('whoosh', { pitch: .7 });
      }
    }
    let warn = 0;
    for (let i = 0; i < this.n; i++) {
      const u = c - i * this.step; let h = 0; if (u > 0 && u < 0.15) h = u / 0.15; else if (u >= 0.15 && u < this.up) h = 1; else if (u >= this.up && u < this.up + 0.2) h = 1 - (u - this.up) / 0.2; if (u < 0 && u > -this.warnT) warn = 1;
      if (this.gone[i]) h = 0; const m = this.hands[i]; if (m) { m.position.y = -1.1 + h * 1.15; m.rotation.z = Math.sin(this.t * 9 + i) * 0.15 * h; }
      // A travelling hand tests the hero directly, outside actor contacts.
      // Respect the same dismount grace and exclusive riders as other foes.
      if (h < 0.7 || !p || p.dead || p.mounted || p.held || p._holds?.size || this._borrowGrace > this.ctx.time || this.grab || this.gone[i]) continue;
      const [hx, hz] = this.handPos(i);
      if (stomping(p, hx, this.home.y, hz, 0.4, 1.0)) { this.gone[i] = true; try { p.bounce?.(11); } catch (e) {} this.fx('poof', _a.set(hx, this.home.y + 0.6, hz), { count: 8, color: 0x9a90b0 }); this.sfx('pop', { pitch: 0.7 }); if (this.gone.every(Boolean)) { this.stompable = true; this.die('poof', { kind: 'stomp' }); } continue; }
      if (touching(p, hx, this.home.y, hz, 0.35, 1.0)) { this.grab = { i, t: this.hold, player: p }; p.hold(this, { hide: false }); this.sfx('kick', { pitch: 0.5 }); try { this.ctx.game?.toast?.('Grabbed! Back to the start of the row'); } catch (e) {} }
    }
    this.telegraph(warn);
  }
  onStomp() {}
  releaseGrab() { this.grab?.player?.release(this); this.grab = null; }
  onActiveChange(on) { if (!on) this.releaseGrab(); }
  die(style, hit) { this.releaseGrab(); super.die(style, hit); }
  onRevive() { this.gone.fill(false); }
  dispose() { this.releaseGrab(); super.dispose(); }
}
function buildGrabbers(part, kit) {
  const { F, r, I } = rig(kit, 1); const n = clamp(Math.round(num(part?.props?.count, 5)), 2, 10), gap = num(part?.props?.spacing, 1.6);
  for (let i = 0; i < n; i++) { const z = i * gap; I.add(at(kit.blob(0.5, F.m(0x4a3a30), undefined, 1.1, 0.25, 0.9), 0, -0.02, z)); const st = F.panel(0.7, 0.8, 0.16, GL.stone, 0.05); st.position.set(0.75, 0, z); I.add(st);
    const h = named(kit.group(), 'h' + i); h.position.set(0, -1.1, z); const arm = kit.cyl(0.11, 0.13, 0.75, F.m(0x8fb07a), 8); h.add(arm); const palm = kit.blob(0.2, F.m(0x8fb07a), undefined, 1, 0.8, 0.5); palm.position.y = 0.8; h.add(palm); for (let f = 0; f < 4; f++) { const fi = kit.cyl(0.035, 0.04, 0.22, F.m(0x8fb07a), 5); fi.position.set(-0.12 + f * 0.08, 1.0, 0); fi.rotation.z = (f - 1.5) * 0.15; h.add(fi); } const cuff = kit.cyl(0.15, 0.15, 0.12, F.m(GL.plum), 8); cuff.position.y = 0.05; h.add(cuff); I.add(h); }
  return r.root;
}

// =====================================================================================================================
// 6. Waltzing Pair: two ghosts box-step round each other to the level music (a third of a turn per beat, a bar per spin) (S H)
// =====================================================================================================================
class Waltz extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.4 }); const pp = this.props; this.span = clamp(num(pp.span, 3), 1.2, 8); this.len = clamp(num(pp.length, 8), 0, 40); this.bars = clamp(Math.round(num(pp.bars, 4)), 1, 32); this.noContact = true; this.stompable = false; this.g = [this.object3D.getObjectByName('g0'), this.object3D.getObjectByName('g1')]; }
  beatLen() { return 60 / levelBpm(this.ctx); }
  cycleLen() { return this.beatLen() * 3 * this.bars * 2; }
  clockStep(T, dt) {
    const B = this.beatLen(), bar = 3 * B, L = this._cycleLen, c = cmod(T, L), half = L / 2; const s = this.len * (c < half ? smooth(c / half) : 1 - smooth((c - half) / half));
    const [wx, wz] = LOCAL(this.homeYaw, 0, s); this.place(this.home.x + wx, this.home.y, this.home.z + wz, 0, dt, { turnRate: Infinity });
    // box step: the turn advances in a snap on each beat (eased), a full turn per bar
    const beats = T / B, bi = Math.floor(beats), f = beats - bi, ang = ((bi + smooth(Math.min(1, f * 1.6))) / 3) * TAU; const p = this.ctx.player;
    for (let i = 0; i < 2; i++) { const a = ang + i * Math.PI, x = Math.sin(a) * this.span / 2, z = Math.cos(a) * this.span / 2; const m = this.g[i]; if (m) { m.position.set(x, 0.2 + Math.abs(Math.sin(f * Math.PI)) * 0.15, z); m.rotation.y = a + Math.PI / 2; }
      const gx = this.pos.x + x, gz = this.pos.z + z; if (!p) continue; if (stomping(p, gx, this.pos.y, gz, 0.5, 1.4)) { try { p.bounce?.(11); } catch (e) {} this.stompable = true; this.fx('star', this.center(), { count: 8 }); this.die('poof', { kind: 'stomp' }); return; }
      if (hazardTouches(p, gx, this.pos.y, gz, 0.45, 1.4)) this.hurtPlayer(1, 1.2, _a.set(gx, p.pos.y, gz)); }
    if (Math.floor(T / bar) !== this._bar) { this._bar = Math.floor(T / bar); this.sfx('ui', { pitch: 1.6, volume: 0.25 }); }
  }
}
function buildWaltz(part, kit) { const { F, r, I } = rig(kit, 1.4); for (let i = 0; i < 2; i++) { const m = named(kit.group(), 'g' + i); const gh = ghost(kit, F, 0.42, { color: i ? 0xffe0f0 : GL.ghost }); m.add(gh.g); const bow = kit.blob(0.12, F.m(i ? GL.red : GL.plum), undefined, 1.6, 0.6, 0.6); bow.position.set(0, 0.95, 0.25); m.add(bow); I.add(m); } return r.root; }

// =====================================================================================================================
// 7. Portrait Hopper: a ghost teleports between N frames on the wall in a set order and spits wails; light its frame to trap it (S*)
// =====================================================================================================================
class PortraitHopper extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 2.6 }); const pp = this.props; this.n = clamp(Math.round(num(pp.frames, 3)), 2, 6); this.gap = clamp(num(pp.spacing, 4), 1.5, 12); this.dwell = clamp(num(pp.dwell, 1.8), 0.4, 10);
    const s = String(pp.order ?? '0121').replace(/[^0-9]/g, ''); this.order = (s || '0').split('').map((d) => Math.min(+d, this.n - 1)); this.noContact = true; this.stompable = false; this.gh = this.object3D.getObjectByName('gh'); this.trapT = 0; this.hp = 2; }
  cycleLen() { return this.period(this.order.length * this.dwell); }
  frameX(i) { return (i - (this.n - 1) / 2) * this.gap; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const L = this._cycleLen, k = L / (this.order.length * this.dwell), c = cmod(T, L), slot = Math.floor(c / (this.dwell * k)), f = (c - slot * this.dwell * k) / (this.dwell * k);
    let i = this.order[slot % this.order.length]; if (this.trapT > 0) i = this.trapAt; const [wx, wz] = LOCAL(this.homeYaw, this.frameX(i), 0.35); const gx = this.home.x + wx, gz = this.home.z + wz, gy = this.home.y + 2.1;
    const lit = litAt(this.ctx, _a.set(gx, gy, gz), 0.6);
    if (lit && this.trapT <= 0) { this.trapT = 0.3; this.trapAt = i; this.sfx('alarm', { pitch: 1.4, volume: 0.4 }); }
    if (this.trapT > 0) { this.trapT = lit ? 0.3 : this.trapT - dt; }
    const trapped = this.trapT > 0; this.stompable = trapped; this.contactDamage = trapped ? 0 : 1;
    if (this.gh) { this.gh.position.set(this.frameX(i), 1.6 + (trapped ? Math.sin(this.t * 30) * 0.03 : 0), 0.35 + (f < 0.15 || f > 0.85 ? -0.3 : 0)); this.gh.scale.setScalar(trapped ? 0.9 : f < 0.1 ? f * 10 : f > 0.9 ? (1 - f) * 10 : 1); }
    if (!trapped && f > 0.45 && f < 0.5 && !this._shot) { this._shot = true; const p = this.ctx.player; if (p) { const from = _b.set(gx, gy, gz); try { this.ctx.combat?.fire?.('gloom_wail', { from: from.clone(), dir: new THREE.Vector3(p.pos.x - gx, p.pos.y + 0.8 - gy, p.pos.z - gz).normalize(), owner: this }); } catch (e) {} this.sfx('whoosh', { pitch: 1.6, volume: 0.4 }); } }
    if (f < 0.45) this._shot = false;
    const p = this.ctx.player; if (trapped && p && touching(p, gx, gy - 0.6, gz, 0.6, 1.2) && (p.vel?.y ?? 0) < 0) { this.onHit({ kind: 'stomp' }); try { p.bounce?.(11); } catch (e) {} }
  }
  onHit(hit) { if (this.trapT <= 0 && hit?.kind !== 'star') { this.sfx('whoosh', { pitch: 2 }); return false; } this.hp -= hit?.kind === 'stomp' || hit?.kind === 'pound' ? 2 : (hit?.damage ?? 1); this.hurtFlash?.(0.3); if (this.hp <= 0) { this.stompable = true; this.die('poof', hit); } return true; }
}
function buildHopper(part, kit) {
  const { F, r, I } = rig(kit, 2.6); const n = clamp(Math.round(num(part?.props?.frames, 3)), 2, 6), gap = num(part?.props?.spacing, 4);
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * gap; I.add(at(F.panel(1.5, 1.9, 0.12, GL.gold, 0.06), x, 1.1)); I.add(at(kit.box(1.2, 1.55, 0.05, F.m([0x2a3a4a, 0x3a2a3a, 0x2a3a2a][i % 3])), x, 1.27, 0.06)); I.add(at(kit.box(0.08, 1.1, 0.06, F.m(GL.wood)), x, 0, -0.05)); }
  const gh = named(kit.group(), 'gh'); const g = ghost(kit, F, 0.4, { eyes: 'angry' }); g.g.position.y = -0.4; gh.add(g.g); I.add(gh); return r.root;
}

// =====================================================================================================================
// 8. Gallery Gazer (W): a portrait whose painted eyes sweep a vision cone; it only SEES a hero who stands in light (S: 2 hits)
// =====================================================================================================================
class Gazer extends Clockwork {
  get borrowAttackName(){return this.channel?'Alarm flash':'Dazzle'}
  onBorrowAttack(){
    if(this.channel&&!this.ctx.signals.get(this.channel))this.ctx.signals.pulse(this.channel);
    this.sfx('alarm',{pitch:1.2});
  }
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 2.4, hp: 2 }); const pp = this.props; this.sweep = (clamp(num(pp.sweep, 70), 0, 170) * Math.PI) / 180; this.per = clamp(num(pp.period, 4), 0.5, 30); this.channel = String(pp.alarm || ''); this.hp = this.maxHp = 2; this.noContact = true; this.stompable = false; this.coneY = 0.08; this.eyeH = 1.62; this.eyes = this.object3D.getObjectByName('eyes');
    watcher(this, clamp(num(pp.range, 12), 3, 40), clamp(num(pp.fov, 50), 10, 160)); }
  cycleLen() { return this.period(this.per); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const c = cmod(T, this._cycleLen) / this._cycleLen; const a = Math.sin(c * TAU) * this.sweep / 2;
    this.visionYaw = this.homeYaw + a; if (this.eyes) this.eyes.position.x = Math.sin(a) * 0.12;
    blind(this, !heroLit(this.ctx, 0.3)); const st = alertState(this);
    if (st === 'alert' && !this.sounding) {
      this.sounding = true; setSig(this.ctx, this.channel, true);
      this.ctx.stealth?.alertAll?.(this.pos, 18, this.ctx.player?.pos);
      this.sfx('alarm', { pitch: 1.2 });
    } else if (st !== 'alert') this.silence();
  }
  silence() {
    if (!this.sounding) return;
    this.sounding = false;
    const another = this.ctx.stealth?.viewers?.some(e => e !== this && e.sounding && e.channel === this.channel);
    if (!another) setSig(this.ctx, this.channel, false);
  }
  onActiveChange(on) { if (!on) this.silence(); }
  onDeath() { this.silence(); }
  dispose() {
    this.silence(); super.dispose();
  }
  onHit(hit) { this.hp -= hit?.kind === 'star' ? 9 : Math.max(1, hit?.damage ?? 1); this.hurtFlash?.(0.3); this.poke(-0.3); if (this.hp <= 0) { this.stompable = true; this.die('poof', hit); } return true; }
}
function buildGazer(part, kit) { const { F, r, I } = rig(kit, 2.4); I.add(at(F.panel(1.6, 2.1, 0.15, GL.gold, 0.06), 0, 0.5)); I.add(at(kit.box(1.3, 1.75, 0.05, F.m(0x3a2a4a)), 0, 0.68, 0.08)); I.add(at(kit.blob(0.38, F.m(0xd8b8a0), undefined, 1, 1.2, 0.3), 0, 1.25, 0.1)); I.add(at(kit.cone(0.55, 0.7, F.m(GL.plum), 10), 0, 0.68, 0.06)); const e = named(F.eyes('round'), 'eyes'); e.scale.setScalar(0.4); e.position.set(0, 1.62, 0.22); I.add(e); I.add(at(kit.box(0.08, 0.55, 0.08, F.m(GL.wood)), 0, 0)); return r.root; }

// =====================================================================================================================
// 9. Night Owl (W): perched; its head turns a quarter on every beat in a compass order; sees only in the DARK; its hoot snuffs lights
// =====================================================================================================================
const COMPASS = { N: 0, E: 1, S: 2, W: 3 };
class NightOwl extends Clockwork {
  get borrowAttackName(){return this.blackout?'Blackout dive':'Night swoop'}
  hoot(radius){
    this.sfx('whistle',{pitch:.5});
    if(radius>0&&setLightsNear(this.ctx,this.pos,radius,false))this.ctx.game?.toast?.('HOOO! The Night Owl blew the lights out');
  }
  onBorrowAttack(h){this.hoot(this.blackout*h.reach)}
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.9 }); const pp = this.props; const s = String(pp.order || 'NESW').toUpperCase().replace(/[^NESW]/g, '') || 'NESW'; this.order = s.split('').map((ch) => COMPASS[ch]); this.blackout = clamp(num(pp.blackout, 8), 0, 30); this.head = this.object3D.getObjectByName('head'); this.eyeH = 0.8;
    watcher(this, clamp(num(pp.range, 9), 2, 30), clamp(num(pp.fov, 40), 10, 120)); }
  beat() { return this.props.sync === 'time' ? clamp(num(this.props.every, 1), 0.2, 10) : 60 / levelBpm(this.ctx); }
  cycleLen() { return this.beat() * this.order.length; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const B = this.beat(), n = Math.floor(T / B), f = T / B - n;
    const a0 = this.order[cmod(n - 1, this.order.length)], a1 = this.order[cmod(n, this.order.length)]; let d = a1 - a0; if (d > 2) d -= 4; if (d < -2) d += 4; const q = a0 + d * smooth(Math.min(1, f * 3));
    const yaw = this.homeYaw - q * (Math.PI / 2); this.visionYaw = yaw; if (this.head) this.head.rotation.y = yaw - this.homeYaw;
    blind(this, heroLit(this.ctx, 0.2)); const st = alertState(this);
    if (st === 'alert' && this._st !== 'alert') this.hoot(this.blackout);
    this._st = st;
  }
}
function buildOwl(part, kit) { const { F, r, I } = rig(kit, 0.9); I.add(at(kit.box(0.9, 0.12, 0.2, F.m(GL.woodDark)), 0, -0.02)); I.add(at(kit.blob(0.32, F.m(0x6a5a7a), undefined, 1, 1.25, 0.95), 0, 0.05)); I.add(at(kit.blob(0.2, F.m(0xc8b8d0), undefined, 1, 1.2, 0.4), 0, 0.15, 0.2));
  const head = named(kit.group(), 'head'); head.position.y = 0.62; head.add(kit.blob(0.27, F.m(0x6a5a7a), undefined, 1.15, 0.9, 1)); for (const sx of [-1, 1]) { const ear = kit.cone(0.08, 0.22, F.m(0x6a5a7a), 4); ear.position.set(sx * 0.18, 0.4, 0); head.add(ear); const ring = kit.sphere(0.11, F.m(0xfff1c9)); ring.position.set(sx * 0.11, 0.2, 0.2); head.add(ring); const pu = kit.sphere(0.06, emis(F, GL.gold, 1)); pu.position.set(sx * 0.11, 0.22, 0.28); head.add(pu); } const bk = kit.cone(0.05, 0.12, F.m(GL.pumpkin), 4); bk.rotation.x = Math.PI; bk.position.set(0, 0.18, 0.28); head.add(bk); I.add(head); return r.root; }

// =====================================================================================================================
// 10. Lantern Warden (W): patrols a route, pauses and sweeps; its vision cone is its LANTERN BEAM (a light: Dark Floors solid in it)
// =====================================================================================================================
class Warden extends Clockwork {
  get borrowAttackName(){return 'Lantern flash'}
  onBorrowMove(){
    this.visionYaw=this.yaw;
    this.beam.pos.set(Math.sin(this.yaw)*.5,1.7,Math.cos(this.yaw)*.5);
    if(this.gravityFrame)this.beam.pos.applyQuaternion(this.gravityFrame.q);
    this.beam.pos.add(this.pos);
    if(this.lamp)this.lamp.rotation.y=0;
  }
  onBorrowAttack(){
    if(this.channel&&!this.ctx.signals.get(this.channel))this.ctx.signals.pulse(this.channel);
    this.sfx('whistle',{pitch:1.1});
  }
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 2.2 }); const pp = this.props; this.v = clamp(num(pp.speed, 1.6), 0.2, 6); this.pause = clamp(num(pp.pause, 1.5), 0, 10); this.onSpot = String(pp.onSpot || 'hurt'); this.channel = String(pp.alarm || ''); this.coneY = 0.08; this.eyeH = 1.8; this.hp = this.maxHp = 1; this.stompable = true;
    const R = clamp(num(pp.range, 9), 3, 30), fov = clamp(num(pp.fov, 50), 10, 120); watcher(this, R, fov); this.beam = { pos: new THREE.Vector3(), lit: true, alive: true, covers: (q, ex) => coneCovers(this.beam.pos, this.visionYaw ?? this.yaw, 0.32, (fov * Math.PI) / 360, R, q, ex) }; lightSet(ctx).add(this.beam); this.lamp = this.object3D.getObjectByName('lamp'); }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.5, this.path.length); }
  cycleLen() { const cl = this.path?.closed; return this.period((cl ? 1 : 2) * (this.L || 10) / this.v + (cl ? 1 : 2) * this.pause); }
  clockStep(T, dt) {
    const L = this.L, cl = this.path.closed, C = this._cycleLen, k = C / ((cl ? 1 : 2) * L / this.v + (cl ? 1 : 2) * this.pause), c = cmod(T, C), walk = (L / this.v) * k, ps = this.pause * k; let s, dir = 1, look = 0;
    if (cl) { if (c < walk) s = (c / walk) * L; else { s = L; look = (c - walk) / Math.max(1e-3, ps); } }
    else { if (c < walk) s = (c / walk) * L; else if (c < walk + ps) { s = L; look = (c - walk) / Math.max(1e-3, ps); } else if (c < 2 * walk + ps) { s = L - ((c - walk - ps) / walk) * L; dir = -1; } else { s = 0; dir = -1; look = (c - 2 * walk - ps) / Math.max(1e-3, ps); } }
    const q = this.path.at(cl ? cmod(s, L) : s, _a), t = this.path.tangentAt(cl ? cmod(s, L) : s, _b); const yaw = yawOf(t.x * dir, t.z * dir);
    this.place(q.x, q.y, q.z, yaw, dt, { turnRate: 6 }); this.visionYaw = this.yaw + (look > 0 ? Math.sin(look * TAU) * 0.9 : 0);
    this.beam.pos.set(this.pos.x + Math.sin(this.yaw) * 0.5, this.pos.y + 1.7, this.pos.z + Math.cos(this.yaw) * 0.5); if (this.lamp) this.lamp.rotation.y = this.visionYaw - this.yaw;
    const st = alertState(this);
    if (st === 'alert' && this._st !== 'alert') { setSig(this.ctx, this.channel, true); this.sfx('whistle', { pitch: 1.1 }); if (this.onSpot === 'hurt') this.hurtPlayer(1, 1.6); try { this.ctx.stealth?.alertAll?.(this.pos, 14, this.ctx.player?.pos); } catch (e) {} }
    if (st !== 'alert' && this._st === 'alert') setSig(this.ctx, this.channel, false); this._st = st;
  }
  fromBehind() { return !this.playerInFront(0.1); }
  onStomp(player, ctx) { if (!this.fromBehind()) { this.clangStomp(2.5); this.fx('sparkle', this.center(), { count: 6, color: GL.flame }); return; } this.bouncePlayer(11); this.onHit({ kind: 'stomp', from: player }, ctx); }
  onTouch() { if (!this.fromBehind()) this.hurtPlayer(1, 1.2); }
  onHit(hit, ctx) { if (hit?.kind !== 'star' && hit?.kind !== 'stomp' && !hit?.sneak && !this.fromBehind()) { this.sfx('clang'); this.fx('sparkle', null, { count: 5, color: GL.flame }); return false; } return super.onHit({ ...hit, kind: hit?.kind === 'stomp' ? 'stomp' : hit?.kind || 'stomp' }, ctx); }
  dispose() { lightSet(this.ctx).delete(this.beam); super.dispose?.(); }
}
function buildWarden(part, kit) { const { F, r, I } = rig(kit, 2.2); I.add(hood(kit, F, 2.0, 0x3a2a4a)); I.add(at(kit.cone(0.75, 0.5, F.m(GL.woodDark), 12), 0, 1.75)); const lamp = named(kit.group(), 'lamp'); lamp.position.set(0.35, 1.3, 0.35); const cage = kit.cyl(0.18, 0.14, 0.35, kit.mat(0xffe9b0, { transparent: true, opacity: 0.6, emissive: 0xffc24a, emissiveIntensity: 0.8 }), 8); lamp.add(cage); const cap = kit.cone(0.2, 0.15, F.m(GL.iron), 8); cap.position.y = 0.35; lamp.add(cap); I.add(lamp); return r.root; }

// =====================================================================================================================
// 11. Statue Knight: steps toward you only while your back is turned; freezes to stone the moment you face it (S H)
// =====================================================================================================================
class StatueKnight extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.9 }); const pp = this.props; this.v = clamp(num(pp.speed, 3), 0.5, 10); this.wake = clamp(num(pp.wake, 14), 2, 60); this.cur = this.home.clone(); this.moving = false; this.stone = this.object3D.getObjectByName('stone'); this.hp = this.maxHp = 1; }
  cycleLen() { return 1; }
  clockStep(T, dt) {
    const p = this.ctx.player; let mv = false;
    if (p && !p.dead) { const dx = this.cur.x - p.pos.x, dz = this.cur.z - p.pos.z, d = Math.hypot(dx, dz); const fy = p.yaw ?? 0; const facing = d > 0.01 ? (Math.sin(fy) * dx + Math.cos(fy) * dz) / d : 1;
      if (d < this.wake && d > 0.9 && facing < 0.35) { mv = true; const sp = this.v * dt, nx = this.cur.x - (dx / d) * sp, nz = this.cur.z - (dz / d) * sp; const gy = this.groundY(nx, nz, this.cur.y); if (gy != null && Math.abs(gy - this.cur.y) < 0.6) this.cur.set(nx, gy, nz); }
      this.place(this.cur.x, this.cur.y, this.cur.z, d > 0.01 ? yawOf(-dx, -dz) : this.yaw, dt, { turnRate: mv ? 8 : 0 }); }
    else this.place(this.cur.x, this.cur.y, this.cur.z, this.yaw, dt);
    if (mv !== this.moving) { this.moving = mv; this.sfx(mv ? 'kick' : 'clang', { pitch: mv ? 0.5 : 0.8, volume: 0.35 }); } this.contactDamage = mv ? 1 : 0; this.noContact = false;
    if (this.stone) this.stone.visible = !mv;
  }
  onTouch(player) { if (this.moving) this.hurtPlayer(1, 1.2); else this.gentlePush?.(player, 3); }
  animate() { const s = this.moving ? Math.sin(this.t * 10) * 0.25 : 0; const l = this.rig.inner.getObjectByName('legs'); if (l) l.rotation.x = s; }
}
function buildKnight(part, kit) { const { F, r, I } = rig(kit, 1.9); const legs = named(kit.group(), 'legs'); for (const sx of [-1, 1]) legs.add(at(kit.box(0.2, 0.7, 0.25, F.m(0x8a8aa0)), sx * 0.16, 0)); I.add(legs); I.add(at(F.panel(0.7, 0.75, 0.45, 0x9a9ab0, 0.1), 0, 0.65)); I.add(at(kit.sphere(0.27, F.m(0x9a9ab0)), 0, 1.35)); I.add(at(kit.box(0.4, 0.06, 0.05, F.m(0x1a1a2a)), 0, 1.6, 0.25)); I.add(at(kit.cone(0.07, 0.35, F.m(GL.red), 6), 0, 1.85, -0.05));
  for (const sx of [-1, 1]) I.add(at(kit.box(0.15, 0.6, 0.2, F.m(0x8a8aa0)), sx * 0.45, 0.65)); const sh = kit.box(0.1, 0.7, 0.55, F.m(GL.plum)); sh.position.set(-0.55, 0.6, 0.1); I.add(sh); const stone = named(kit.box(0.82, 1.95, 0.6, kit.mat(0x9a9aa8, { transparent: true, opacity: 0.35 })), 'stone'); I.add(stone); return r.root; }

// =====================================================================================================================
// 12. Snuffer: a little candle-snuffer imp that walks to the nearest lit light and puts it out (S)
// =====================================================================================================================
class Snuffer extends Clockwork {
  get borrowAttackName(){return 'Snuff and bind'}
  onBorrowAttack(h){
    const lamp=nearestLight(this.ctx,this.pos,true,Math.min(this.range,1.8*h.reach));
    if(lamp?.setLit(false,'snuffer'))this.sfx('whoosh',{pitch:1.8,volume:.4});
  }
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.8 }); this.v = clamp(num(this.props.speed, 2.2), 0.3, 8); this.range = clamp(num(this.props.range, 16), 2, 60); this.cur = this.home.clone(); this.busy = 0; this.cap = this.object3D.getObjectByName('cap'); this.hp = this.maxHp = 1; this.contactDamage = 0; }
  cycleLen() { return 1; }
  clockStep(T, dt) {
    if (this.busy > 0) { this.busy -= dt; if (this.cap) this.cap.rotation.x = -1.2 * Math.sin(Math.min(1, this.busy) * Math.PI); this.place(this.cur.x, this.cur.y, this.cur.z, this.yaw, dt); return; }
    let tgt = (this.acc = (this.acc || 0) - dt) <= 0 ? (this.acc = 0.25, this.tgt = nearestLight(this.ctx, this.home, true, this.range)) : this.tgt; if (tgt && tgt.lit === false) tgt = this.tgt = null;
    const gx = tgt ? tgt.pos.x : this.home.x, gz = tgt ? tgt.pos.z : this.home.z; const dx = gx - this.cur.x, dz = gz - this.cur.z, d = Math.hypot(dx, dz);
    if (tgt && d < 0.9) { tgt.setLit(false, 'snuffer'); this.busy = 1; this.sfx('whoosh', { pitch: 1.8, volume: 0.4 }); this.tgt = null; }
    else if (d > 0.2) { const sp = Math.min(d, this.v * dt), nx = this.cur.x + (dx / d) * sp, nz = this.cur.z + (dz / d) * sp; const gy = this.groundY(nx, nz, this.cur.y); if (gy != null && Math.abs(gy - this.cur.y) < 0.6) this.cur.set(nx, gy, nz); }
    this.place(this.cur.x, this.cur.y + (d > 0.2 ? Math.abs(Math.sin(this.t * 12)) * 0.08 : 0), this.cur.z, d > 0.2 ? yawOf(dx, dz) : this.yaw, dt);
  }
  onTouch(player) { this.gentlePush?.(player, 2); }
}
function buildSnuffer(part, kit) { const { F, r, I } = rig(kit, 0.8); I.add(at(kit.blob(0.26, F.m(GL.deep), undefined, 1, 1.1, 1), 0, 0.05)); const e = F.eyes('angry'); e.scale.setScalar(0.4); e.position.set(0, 0.38, 0.22); I.add(e); I.add(at(kit.box(0.04, 0.55, 0.04, F.m(GL.gold)), 0.25, 0.25, 0.1)); const cap = named(kit.group(), 'cap'); cap.position.set(0.25, 0.8, 0.1); const cn = kit.cone(0.12, 0.2, F.m(GL.gold), 8); cn.rotation.x = Math.PI; cn.position.y = 0.02; cap.add(cn); I.add(cap); for (const sx of [-1, 1]) I.add(at(kit.sphere(0.08, F.m(GL.deep)), sx * 0.14, -0.02, 0.05)); return r.root; }

// =====================================================================================================================
// 13. Dimling: drifts a little circle; in the dark it breeds (one more every N s, up to a cap); in light it freezes and pops (S H)
// =====================================================================================================================
class Dimling extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.28, height: 0.6 }); this.breed = clamp(num(this.props.breed, 6), 1, 60); this.cap = clamp(Math.round(num(this.props.cap, 12)), 1, 40); this.R = clamp(num(this.props.radius, 1.2), 0.2, 6); this.age = 0; this.gen = Math.round(num(this.props.gen, 0)); liveSet(ctx, 'gloom_dimling').add(this); this.lit = false; this.acc = 0; this.body0 = this.object3D.getObjectByName('blob'); if (this.body0?.material) this.body0.material = this.body0.material.clone(); }
  cycleLen() { return this.period(3 + (this.gen % 3)); }
  clockStep(T, dt) {
    if ((this.acc -= dt) <= 0) { this.acc = 0.15; this.lit = litAt(this.ctx, this.home, 0.2) || litAt(this.ctx, this.pos, 0.2); }
    const a = (cmod(T, this._cycleLen) / this._cycleLen) * TAU * (this.gen % 2 ? -1 : 1); const R = this.lit ? 0 : this.R;
    this.place(this.home.x + Math.sin(a) * R, this.home.y + 0.3 + Math.sin(T * 3) * 0.1, this.home.z + Math.cos(a) * R, a + Math.PI / 2, dt);
    this.contactDamage = this.lit ? 0 : 1; this.stompable = true; if (this.body0) this.body0.material.emissiveIntensity = this.lit ? 0.05 : 0.8;
    if (this.lit) return; this.age += dt;
    if (this.age >= this.breed) { this.age = 0; const live = [...liveSet(this.ctx, 'gloom_dimling')].filter((e) => e.alive !== false && !e.dead && !e.dying); if (live.length < this.cap) { const g = this.gen + 1, ang = g * 2.4 + this.home.x; const pos = [this.home.x + Math.sin(ang) * 1.4, this.home.y, this.home.z + Math.cos(ang) * 1.4]; try { this.ctx.spawn?.('gloom_dimling', { pos, yaw: 0, props: { breed: this.breed, cap: this.cap, radius: this.R, gen: g } }); this.fx('magic', this.center(), { count: 6, color: GL.lilac }); } catch (e) {} } }
  }
  onTouch(player) { if (this.lit) { this.die('poof', { kind: 'stomp' }); this.sfx('pop', { pitch: 1.8 }); return; } this.hurtPlayer(1, 0.8); }
  onRemoved() { liveSet(this.ctx, 'gloom_dimling').delete(this); super.onRemoved?.(); }
}
function buildDimling(part, kit) { const { F, r, I } = rig(kit, 0.6); const b = named(kit.blob(0.26, kit.mat(0x3a2a5a, { emissive: 0x8a5ad0, emissiveIntensity: 0.8 }), undefined, 1, 0.9, 1), 'blob'); I.add(b); const e = F.eyes('glow'); e.scale.setScalar(0.35); e.position.set(0, 0.28, 0.2); I.add(e); for (const sx of [-1, 1]) I.add(at(kit.cone(0.06, 0.18, F.m(0x3a2a5a), 4), sx * 0.12, 0.42)); return r.root; }

// =====================================================================================================================
// 14. Glare Bat: hovers a figure-eight over its spot; light near it drives it away from the light (herd it off a gap) (S H)
// =====================================================================================================================
class GlareBat extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6 }); this.w = clamp(num(this.props.width, 3), 0.5, 12); this.flee = clamp(num(this.props.flee, 6), 1, 20); this.off = new THREE.Vector3(); this.wings = [this.object3D.getObjectByName('wl'), this.object3D.getObjectByName('wr')]; this.hp = this.maxHp = 1; this.acc = 0; this.lit = false; }
  cycleLen() { return this.period(2.4); }
  clockStep(T, dt) {
    const a = (cmod(T, this._cycleLen) / this._cycleLen) * TAU; const bx = Math.sin(a) * this.w / 2, bz = Math.sin(2 * a) * this.w / 4; const [wx, wz] = LOCAL(this.homeYaw, bx, bz);
    if ((this.acc -= dt) <= 0) { this.acc = 0.1; this.lit = litAt(this.ctx, this.pos, 0.3); }
    const p = this.ctx.player; let tx = 0, tz = 0; if (this.lit) { const src = p && litAt(this.ctx, this.pos, 0) ? p.pos : null; const L = src ? null : nearestLight(this.ctx, this.pos, true, 12); const s = src || L?.pos; if (s) { const dx = this.home.x - s.x, dz = this.home.z - s.z, d = Math.hypot(dx, dz) || 1; tx = (dx / d) * this.flee; tz = (dz / d) * this.flee; } }
    const k = Math.min(1, dt * (this.lit ? 2 : 0.8)); this.off.x += (tx - this.off.x) * k; this.off.z += (tz - this.off.z) * k;
    this.place(this.home.x + wx + this.off.x, this.home.y + 1.2 + Math.sin(a * 3) * 0.2, this.home.z + wz + this.off.z, yawOf(Math.cos(a), Math.cos(2 * a)), dt, { air: true });
    for (const [i, w] of this.wings.entries()) if (w) w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * (this.lit ? 30 : 16)) * 0.7;
  }
}
function buildBat(part, kit) { const { F, r, I } = rig(kit, 0.6); I.add(at(kit.blob(0.24, F.m(GL.deep), undefined, 1, 0.9, 1), 0, 0.05)); const ws = batWings(kit, F, 0.55); for (const [i, w] of ws.entries()) { w.name = i ? 'wr' : 'wl'; w.position.set(i ? 0.15 : -0.15, 0.25, 0); I.add(w); } const e = F.eyes('slit'); e.scale.setScalar(0.4); e.position.set(0, 0.28, 0.2); I.add(e); const vis = kit.box(0.3, 0.06, 0.05, F.m(0x111111)); vis.position.set(0, 0.32, 0.24); I.add(vis); return r.root; }

// =====================================================================================================================
// 15. Moon Moths: a ring of moths orbiting the nearest lit light; when it goes out they migrate to the next lit one (S H, pop them)
// =====================================================================================================================
class MoonMoths extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5 }); const pp = this.props; this.n = clamp(Math.round(num(pp.moths, 5)), 1, 10); this.R = clamp(num(pp.radius, 1.8), 0.5, 6); this.lap = clamp(num(pp.lap, 3), 0.5, 20); this.range = clamp(num(pp.range, 20), 2, 60);
    this.noContact = true; this.stompable = false; this.m = []; for (let i = 0; i < this.n; i++) this.m.push(this.object3D.getObjectByName('m' + i)); this.gone = new Array(this.n).fill(false); this.ctr = this.home.clone().setY(this.home.y + 1.2); this.acc = 0; this.src = null; }
  cycleLen() { return this.period(this.lap); }
  clockStep(T, dt) {
    if ((this.acc -= dt) <= 0) { this.acc = 0.3; if (!this.src || this.src.lit === false) this.src = nearestLight(this.ctx, this.home, true, this.range); }
    const tgt = this.src ? _c.set(this.src.pos.x, this.src.pos.y + (this.src.part ? 1.4 : 0.2), this.src.pos.z) : _c.set(this.home.x, this.home.y + 1.2, this.home.z); this.ctr.lerp(tgt, Math.min(1, dt * 1.5));
    this.place(this.ctr.x, this.ctr.y - 0.3, this.ctr.z, 0, dt, { turnRate: Infinity, air: true }); const p = this.ctx.player; const a0 = (cmod(T, this._cycleLen) / this._cycleLen) * TAU;
    for (let i = 0; i < this.n; i++) { if (this.gone[i]) { if (this.m[i]) this.m[i].visible = false; continue; } const a = a0 + (i / this.n) * TAU, x = Math.sin(a) * this.R, z = Math.cos(a) * this.R, y = 0.3 + Math.sin(a * 2 + i) * 0.35; const o = this.m[i]; if (o) { o.position.set(x, y, z); o.rotation.y = a + Math.PI / 2; o.children.forEach((w, j) => { if (j) w.rotation.z = (j % 2 ? 1 : -1) * Math.sin(this.t * 28 + i) * 0.8; }); }
      const wx = this.pos.x + x, wy = this.pos.y + y - 0.2, wz = this.pos.z + z; if (!p) continue;
      if (stomping(p, wx, wy, wz, 0.3, 0.4)) { this.gone[i] = true; try { p.bounce?.(10); } catch (e) {} this.fx('sparkle', _a.set(wx, wy, wz), { count: 6, color: 0xdff4ff }); this.sfx('pop', { pitch: 1.9 }); if (this.gone.every(Boolean)) { this.stompable = true; this.die('poof', { kind: 'stomp' }); return; } continue; }
      if (hazardTouches(p, wx, wy, wz, 0.22, 0.4)) this.hurtPlayer(1, 0.8, _a.set(wx, p.pos.y, wz)); }
  }
  onHit(hit) { const i = this.gone.findIndex((g) => !g); if (i < 0) return false; this.gone[i] = true; this.sfx('pop', { pitch: 1.9 }); if (this.gone.every(Boolean)) { this.stompable = true; this.die('poof', hit); } return true; }
}
function buildMoths(part, kit) { const { F, r, I } = rig(kit, 0.5); const n = clamp(Math.round(num(part?.props?.moths, 5)), 1, 10); for (let i = 0; i < n; i++) { const m = named(kit.group(), 'm' + i); m.add(kit.blob(0.07, emis(F, 0xdff4ff, 0.6), undefined, 0.8, 0.8, 1.6)); for (const sx of [-1, 1]) { const w = kit.blob(0.13, kit.mat(0xe8f0ff, { transparent: true, opacity: 0.8, emissive: 0x9ab8ff, emissiveIntensity: 0.6 }), undefined, 1.4, 0.15, 1); w.position.set(sx * 0.13, 0.04, 0); m.add(w); } I.add(m); } return r.root; }

// =====================================================================================================================
// roster + defs
// =====================================================================================================================
export const ROSTER = [
  ['gloom_cw_candle_procession', 'single file along a route', 'large', 'light carpet', 'its candlelight, not its body, is the floor: Dark Floors exist only where the file walks'],
  ['gloom_cw_falling_chandelier', 'hang, shudder, drop, winch up', 'giant', 'ceiling crusher', 'its kill zone is also the only lit floor'],
  ['gloom_cw_rocking_chair', 'rock on a period, fling at the front peak', 'large', 'launcher', 'a rhythmic forward catapult'],
  ['gloom_cw_cobweb_shuttle', 'shuttle a thread, spin a decaying bridge', 'tiny', 'bridge builder', 'the enemy builds the path; defeating it removes the bridge for good'],
  ['gloom_cw_grave_grabbers', 'travelling wave of rising hands', 'normal', 'floor hazard', 'catches and throws you back to the row start instead of hurting'],
  ['gloom_cw_waltzing_pair', 'box-step spin to the music (3/4)', 'normal', 'escort / patrol', 'moves to the level music; the gap between the pair is safe'],
  ['gloom_cw_portrait_hopper', 'teleport frame to frame in order', 'normal', 'projectile lobber', 'lighting its frame traps it: light makes it mortal'],
  ['gloom_cw_gallery_gazer', 'eye sweep back and forth', 'normal', 'sentry', 'sees you only in light'],
  ['gloom_cw_night_owl', 'quarter turn per beat, compass order', 'tiny', 'timing gate', 'sees only in the dark; its hoot blows nearby lights out'],
  ['gloom_cw_lantern_warden', 'route patrol, pause and sweep', 'large', 'shield / needs a trick', 'its vision cone is a moving light you need on the floor but not on you'],
  ['gloom_statue_knight', 'steps only while your back is turned', 'normal', 'chaser', 'reacts to where the hero faces'],
  ['gloom_snuffer', 'walk to the nearest lit light', 'tiny', 'saboteur', 'attacks the level\'s lights, not you'],
  ['gloom_dimling', 'small circle; breeds in the dark', 'tiny', 'swarm', 'population grows in the dark, freezes and pops in light'],
  ['gloom_glare_bat', 'figure-eight hover, flees light', 'tiny', 'gap guard', 'herded with light'],
  ['gloom_moon_moths', 'orbit the nearest lit light, migrate', 'tiny', 'area denial', 'guards whichever light burns'],
];
const RANGE = (r) => CN('Sight range (m)', r, 2, 40, 0.5, 'How far the vision cone reaches');
const FOV = (f) => CN('Sight angle (deg)', f, 10, 160, 1, 'Width of the vision cone');
export const CLOCKWORK = [
  cw({ id: 'gloom_cw_candle_procession', label: 'Candle Procession', touch: 'X', structural: true, sizeClass: 'large', role: 'light carpet', size: [1, 1.5, 8], scaleMode: 'none', tags: ['procession', 'candles', 'monks', 'light', 'route', 'parade'],
    description: 'A file of hooded candle-bearers walking a route, a few metres apart. Their pooled candlelight is LIT space: Dark Floors turn solid around each bearer and fade again behind them. Walk in their light; the dark gaps between them are pits.',
    props: { ...ROUTE_PROPS(12), shape: { ...ROUTE_PROPS(12).shape, default: 'loop' }, count: CN('Bearers', 4, 1, 8, 1), gap: CN('Gap (m)', 2.2, 0.8, 10, 0.1, 'Distance between bearers along the route'), speed: CN('Speed (m/s)', 1.4, 0.2, 8, 0.1), light: CN('Candle light (m)', 2.6, 0.5, 8, 0.1, 'Radius of each bearer\'s light') },
    buildMesh: buildProcession, create: (part, ctx) => new Procession(part, ctx) }),
  cw({ id: 'gloom_cw_falling_chandelier', label: 'Falling Chandelier', touch: 'X', structural: true, sizeClass: 'giant', role: 'ceiling crusher', tier: 2, size: [5, 8, 5], scaleMode: 'none', tags: ['chandelier', 'crusher', 'drop', 'light', 'ballroom'],
    description: 'A great crystal chandelier on a chain. Its candles light the floor beneath it (Dark Floors there are solid), then it shudders, drops and crushes whatever stands in its circle, rests and winches back up. The only lit ground is also the danger zone.',
    props: { height: CN('Hang height (m)', 6, 2, 20, 0.5), radius: CN('Radius (m)', 2.5, 1, 6, 0.25, 'Size of the chandelier and of its lit circle'), hang: CN('Hangs for (s)', 3, 0.5, 20, 0.1), rest: CN('Rests for (s)', 1.2, 0.2, 10, 0.1) },
    buildMesh: buildChandelier, create: (part, ctx) => new Chandelier(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.radius, 2.5), 0.1, 0xffd27a) }),
  cw({ id: 'gloom_cw_rocking_chair', label: 'Rocking Chair', touch: 'BPX', structural: true, sizeClass: 'large', role: 'launcher', size: [1.6, 1.8, 2], scaleMode: 'none', tags: ['chair', 'catapult', 'launch', 'rhythm', 'furniture'],
    description: 'A haunted rocking chair rocking by itself. Stand on the seat: at the front of each rock it flings you forward in a long arc (the cushion flashes just before). Board it at the right moment to cross a wide gap. Faces +Z.',
    props: { rock: CN('Rock (s)', 2, 0.6, 10, 0.1, 'Seconds per rock'), power: CN('Fling power', 11, 3, 30, 0.5) },
    colliders: () => [boxCollider(1.3, 0.75, 1.2, [0, 0, 0])], buildMesh: buildRocker, create: (part, ctx) => new RockingChair(part, ctx) }),
  cw({ id: 'gloom_cw_cobweb_shuttle', label: 'Cobweb Shuttle', touch: 'SH', sizeClass: 'tiny', role: 'bridge builder', size: [1.6, 1, 8], scaleMode: 'none', tags: ['spider', 'web', 'bridge', 'thread', 'temporary'],
    description: 'A spider shuttling along a thread between two posts (along +Z). Behind it the web is a walkable bridge that sags away after Decay (s). Chase it across. Stomp it (or burn it) and the bridge never comes back: defeat it only on the far side.',
    props: { length: CN('Thread length (m)', 8, 2, 24, 1), speed: CN('Speed (m/s)', 2.5, 0.3, 10, 0.1), decay: CN('Web decay (s)', 2.5, 0.3, 20, 0.1) },
    colliders: webColliders, buildMesh: buildShuttle, create: (part, ctx) => new CobwebShuttle(part, ctx), editorGizmo: (part) => gLine([[0, 0.3, 0], [0, 0.3, num(part.props?.length, 8)]], 0xeee8ff) }),
  cw({ id: 'gloom_cw_grave_grabbers', label: 'Grave Grabbers', touch: 'S', sizeClass: 'normal', role: 'floor hazard', size: [2, 1.2, 8], scaleMode: 'none', tags: ['hands', 'graves', 'wave', 'zombie', 'grab'],
    description: 'A row of graves (along +Z) whose hands rise one after another in a travelling wave. A raised hand does not hurt: it catches you, holds you a moment and throws you back to the start of the row. Stomp a raised hand to sink it for good; sink them all to clear the row.',
    props: { count: CN('Graves', 5, 2, 10, 1), spacing: CN('Spacing (m)', 1.6, 0.8, 5, 0.1), step: CN('Wave step (s)', 0.45, 0.1, 3, 0.05, 'Delay between neighbouring hands'), up: CN('Hand up (s)', 0.9, 0.2, 5, 0.1), hold: CN('Hold (s)', 0.8, 0.2, 4, 0.1, 'How long a hand holds you') },
    buildMesh: buildGrabbers, create: (part, ctx) => new Grabbers(part, ctx), editorGizmo: (part) => gLine([[0, 0.1, -2], [0, 0.1, (clamp(Math.round(num(part.props?.count, 5)), 2, 10) - 1) * num(part.props?.spacing, 1.6)]], 0x8fb07a) }),
  cw({ id: 'gloom_cw_waltzing_pair', label: 'Waltzing Pair', touch: 'SH', noSync: true, sizeClass: 'normal', role: 'escort / patrol', size: [3.5, 1.6, 3.5], scaleMode: 'none', tags: ['ghosts', 'dance', 'waltz', 'music', 'beat', 'ballroom'],
    description: 'Two ghosts waltzing to the level music: a third of a turn on every beat (one spin per bar of 3/4) while they drift down the ballroom (+Z) and back. The space between them is safe; their skirts are not. Stomp either one and both faint.',
    props: { span: CN('Distance apart (m)', 3, 1.2, 8, 0.1), length: CN('Drift (m)', 8, 0, 40, 0.5, 'How far they drift down the floor'), bars: CN('Bars per drift', 4, 1, 32, 1) },
    buildMesh: buildWaltz, create: (part, ctx) => new Waltz(part, ctx), editorGizmo: (part) => gLine([[0, 0.1, 0], [0, 0.1, num(part.props?.length, 8)]], 0xffe0f0) }),
  cw({ id: 'gloom_cw_portrait_hopper', label: 'Portrait Hopper', touch: 'S', sizeClass: 'normal', role: 'projectile lobber', size: [9, 2.6, 0.5], scaleMode: 'none', tags: ['portrait', 'ghost', 'teleport', 'frames', 'wail', 'light'],
    description: 'A ghost that hops between a row of empty frames (along X) in the order you set, wailing at you from each. While it haunts a frame it cannot be touched, but LIGHT that frame (a candle, your lantern, a moonbeam) and it is trapped there, shaking: stomp or hit it twice.',
    props: { frames: CN('Frames', 3, 2, 6, 1), spacing: CN('Spacing (m)', 4, 1.5, 12, 0.25), order: CT('Order', '0121', 'Frame digits in hopping order'), dwell: CN('Dwell (s)', 1.8, 0.4, 10, 0.1) },
    buildMesh: buildHopper, create: (part, ctx) => new PortraitHopper(part, ctx) }),
  cw({ id: 'gloom_cw_gallery_gazer', label: 'Gallery Gazer', touch: 'S', sizeClass: 'normal', role: 'sentry', size: [1.7, 2.6, 0.4], scaleMode: 'none', tags: ['watcher', 'stealth', 'portrait', 'vision cone', 'sentry', 'alarm', 'light'],
    description: 'A portrait whose painted eyes sweep a vision cone back and forth across the room. It only SEES a hero who stands in light: snuff the candles or close the shutters and walk right past. Spotted, it raises the alarm (its channel, nearby watchers, the mode card\'s spotted rule). Two hits tear it.',
    props: { range: RANGE(12), fov: FOV(50), sweep: CN('Sweep (deg)', 70, 0, 170, 1), period: CN('Sweep time (s)', 4, 0.5, 30, 0.1), alarm: CH('Alarm channel', 'On while it is alarmed') },
    buildMesh: buildGazer, create: (part, ctx) => new Gazer(part, ctx) }),
  cw({ id: 'gloom_cw_night_owl', label: 'Night Owl', touch: 'S', noSync: true, sizeClass: 'tiny', role: 'timing gate', size: [0.9, 1.2, 0.6], scaleMode: 'none', tags: ['watcher', 'stealth', 'owl', 'vision cone', 'beat', 'dark'],
    description: 'A perched owl whose head turns a quarter on every beat of the music, in the compass order you set. Owls see in the DARK: it is blind to a hero standing in light. If it spots you it hoots and every light within Blackout (m) goes out. Stomp it.',
    props: { order: CT('Turn order', 'NESW', 'Letters N E S W: where it looks on each beat (N = the part\'s front)'), range: RANGE(9), fov: FOV(40), blackout: CN('Blackout (m)', 8, 0, 30, 0.5, 'Lights it snuffs when it spots you (0 = none)'), every: CN('Turn every (s)', 1, 0.2, 10, 0.1, 'Used with Timing: time') },
    buildMesh: buildOwl, create: (part, ctx) => new NightOwl(part, ctx) }),
  cw({ id: 'gloom_cw_lantern_warden', label: 'Lantern Warden', touch: 'S', sizeClass: 'large', role: 'shield / needs a trick', size: [1.4, 2.4, 1.4], tags: ['watcher', 'stealth', 'guard', 'lantern', 'patrol', 'vision cone', 'light'],
    description: 'A hooded warden patrolling a route, stopping at each end to sweep its lantern. Its vision cone IS its lantern beam: Dark Floors are solid in it and Shylights freeze in it, but if it sees you it whistles (hurts you, or only raises the alarm). Its glare guards its front: sneak up behind and stomp.',
    props: { ...ROUTE_PROPS(10), speed: CN('Speed (m/s)', 1.6, 0.2, 6, 0.1), pause: CN('Look-around (s)', 1.5, 0, 10, 0.1), range: RANGE(9), fov: FOV(50), onSpot: CS('When it spots you', ['hurt', 'alarm'], 'hurt'), alarm: CH('Alarm channel') },
    buildMesh: buildWarden, create: (part, ctx) => new Warden(part, ctx) }),
  rx({ id: 'gloom_statue_knight', label: 'Statue Knight', touch: 'SH', noSync: true, sizeClass: 'normal', role: 'chaser', size: [1.2, 2, 0.8], tags: ['statue', 'armour', 'knight', 'facing', 'chaser'],
    description: 'A suit of armour that creeps toward you only while your BACK is turned, and freezes to stone the instant you face it (a frozen statue is harmless). Keep it in view while you work, or turn round and stomp it.',
    props: { speed: CN('Speed (m/s)', 3, 0.5, 10, 0.1), wake: CN('Wakes at (m)', 14, 2, 60, 1) },
    buildMesh: buildKnight, create: (part, ctx) => new StatueKnight(part, ctx) }),
  rx({ id: 'gloom_snuffer', label: 'Snuffer', touch: 'S', noSync: true, sizeClass: 'tiny', role: 'saboteur', size: [0.7, 1, 0.7], tags: ['imp', 'candles', 'snuff', 'lights', 'saboteur'],
    description: 'A little imp with a candle-snuffer on a pole. It ignores you: it walks to the nearest lit light (within Range) and puts it out, then the next. Every candle it snuffs turns lit floor back into a pit. Stomp it first, or race it to the candles.',
    props: { speed: CN('Speed (m/s)', 2.2, 0.3, 8, 0.1), range: CN('Range (m)', 16, 2, 60, 1, 'Lights it will walk to') },
    buildMesh: buildSnuffer, create: (part, ctx) => new Snuffer(part, ctx) }),
  rx({ id: 'gloom_dimling', label: 'Dimling', touch: 'SH', noSync: true, sizeClass: 'tiny', role: 'swarm', size: [0.6, 0.7, 0.6], tags: ['shadow', 'swarm', 'breed', 'dark', 'multiply'],
    description: 'A little shadow puff that drifts a small circle. In the DARK it breeds: one more Dimling every Breed (s), up to the Cap. In light it freezes, harmless, and pops at a touch. Light the room before the room fills.',
    props: { breed: CN('Breed every (s)', 6, 1, 60, 0.5), cap: CN('Cap', 12, 1, 40, 1, 'Most Dimlings in the level'), radius: CN('Drift circle (m)', 1.2, 0.2, 6, 0.1) },
    buildMesh: buildDimling, create: (part, ctx) => new Dimling(part, ctx) }),
  rx({ id: 'gloom_glare_bat', label: 'Glare Bat', touch: 'SH', sizeClass: 'tiny', role: 'gap guard', size: [1.2, 1.6, 0.8], tags: ['bat', 'flying', 'light', 'herd', 'gap'],
    description: 'A sunglasses-wearing bat hovering a figure-eight over its spot (put it over a gap, 1.2 m up). It hates light: hold your lantern near, or light a candle beside it, and it backs away from the light by Flee (m), clearing the gap. It drifts back in the dark. Stomp it.',
    props: { width: CN('Figure-eight width (m)', 3, 0.5, 12, 0.25), flee: CN('Flee (m)', 6, 1, 20, 0.5) },
    buildMesh: buildBat, create: (part, ctx) => new GlareBat(part, ctx) }),
  rx({ id: 'gloom_moon_moths', label: 'Moon Moths', touch: 'SH', sizeClass: 'tiny', role: 'area denial', size: [3.6, 1.2, 3.6], scaleMode: 'none', tags: ['moths', 'swarm', 'light', 'orbit', 'guard'],
    description: 'A ring of pale moths orbiting the nearest lit light (within Range of where you put them). Put that light out and they flutter to the next lit one. Each moth stings; stomp or hit them one by one. Light is safety, and also where the moths are.',
    props: { moths: CN('Moths', 5, 1, 10, 1), radius: CN('Orbit radius (m)', 1.8, 0.5, 6, 0.1), lap: CN('Lap (s)', 3, 0.5, 20, 0.1), range: CN('Range (m)', 20, 2, 60, 1) },
    buildMesh: buildMoths, create: (part, ctx) => new MoonMoths(part, ctx), editorGizmo: (part) => gCircle(num(part.props?.radius, 1.8), 1.2, 0xdff4ff) }),
];
export { watcher, blind };
