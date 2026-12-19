// stomp Wave 4: CLOCKWORK obstacle-course enemies (docs/V3_WAVE4.md user directive; franchises_B.md 6.2 "a city runs on timetables").
// Every one extends the shared Clockwork base (src/parts/enemies_more.js): kinematic, positions a pure function of the behaviour
// clock T = ctx.time (+ phase; sync 'beat' locks a cycle to the level music), so retries, replays and frame rates all play the same.
// Rules motionStop / motionStart / motionReverse / setSpeed drive the clock. Structural pieces (def.clockwork + def.structural) are
// course furniture that cannot be defeated; every other one can.
//
// FULL STOMP ENEMY ROSTER (pattern x size x course role; no two share both pattern and role; all four sizes; 15 roles)
// | Enemy                 | Movement pattern                                          | Size   | Course role                     | Touch |
// |-----------------------|-----------------------------------------------------------|--------|---------------------------------|-------|
// | Rush-Hour Convoy  *   | toy cars / buses on a route at fixed gaps; halts on STOP  | large  | platform you ride (bus roofs)   | P H X |
// | Crossing Warden   *   | steps into the road on a period, holds STOP, steps back   | normal | timing gate (stops convoys)     | S     |
// | Searchlight Chopper * | circles a route at altitude, ground spotlight              | normal | spotter (alarm channel, flares) | H, weapons |
// | Wrecking Pendulum *   | crane ball pendulum on a fixed arc                         | giant  | gap guard (ride the ball)       | B H X |
// | Lift-Bot Stack    *   | window-cleaner cradles up / down a facade in counter-phase | normal | stepping stones (vertical)      | P X   |
// | Manhole Mole      *   | drill tank pops from manholes in a pattern order           | normal | floor hazard (pop-up)           | H S   |
// | Steam Roller      *   | ping-pongs a street lane                                   | giant  | shield / needs a trick (Titan)  | H     |
// | Missile Metronome *   | lobs missiles at painted reticles in a fixed order         | large  | projectile lobber               | S     |
// | Pigeon Loop       *   | flock circling a ring of rooftop perches                   | tiny   | swarm (+ ferry for a Tiny hero) | H S   |
// | Semaphore Gantry  *   | signal arms swing down across a lane per pattern           | large  | ceiling crusher                 | H X   |
// | Rumble Rex        *   | giant wind-up dino paces, every footfall a shockwave ring  | giant  | area denial (jump the rings)    | H, Titan stomp |
// | Pocket Rex        *   | tiny wind-up dino waddles a loop route                     | tiny   | patrol (pair of Rumble Rex)     | S     |
// | Shrink Sniper         | turret tracks you with a laser sight, shrink bolt          | normal | sniper (size attacker)          | S     |
// | Rebuild Crew          | hard-hat bots walk to wrecked buildings and rebuild them   | tiny   | undoer / support                | S     |
// | Bubblegum Blob        | chases; pops only to a Big hero, splits into Gum Bits      | large  | chaser (scale twin, bouncy)     | S (size rule) |
// | Grow Gnat             | orbits its post, darts in and stings: hero grows a size    | tiny   | size changer (help or curse)    | S     |
// | Corps Trooper (W2)    | patrols, shoots                                             | normal | escort / patrol (combat)        | S     |
// | Corps Tank (W2)       | trundles, shells you                                        | large  | turret on treads                | weapons |
// | Cone Hopper (W2)      | hops at you                                                 | tiny   | bouncer                         | S     |
// | Krabbadon / Gulpgantua (W2) | kaiju rivals                                          | giant  | brawlers (monster-suit fights)  | weapons |
// (* = clockwork. Rumble Rex and Pocket Rex are the giant / tiny pair: the same wind-up dino at two scales, read differently by a
//  hero at each size; the Bubblegum Blob is a scale twin; Steam Roller and Pigeon Loop also change what they do with your size.)
import * as THREE from 'three';
import { Clockwork, ClockworkRig, routePath } from '../../parts/enemies_more.js';
import { fwd, yawOf } from '../../parts/enemies_base.js';
import { box as boxCollider } from '../../collision/shapes.js';
import { C, S, ball, cylC, coneC, hazardStripes, at, heliMesh } from './models.js';
import { heroSize, sizeRank, shiftHeroSize } from './scale.js';
import { gainRampage } from './rampage.js';

const TAU = Math.PI * 2;
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; };
const smooth = (t) => t * t * (3 - 2 * t);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };
const glowM = (kit, c, i = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: i });
const sigOn = (ctx, ch) => !!(ch && ctx.signals?.get?.(ch));
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const near = (p, x, y, z, r, h = 1.7) => p && p.pos && !p.dead && Math.hypot(p.pos.x - x, p.pos.z - z) < r + (p.radius ?? 0.4) && y > p.pos.y - 0.3 && y < p.pos.y + h * (p.scale || 1);
const pattern = (s, n) => { const t = String(s ?? '').replace(/[^0-9a-zA-Z]/g, ''); const out = []; for (let i = 0; i < n; i++) { const k = t.length ? parseInt(t[i % t.length], 36) : i; out.push(Number.isFinite(k) ? k : i); } return out; };

// ------------------------------------------------------------------ props + def factory
const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const CS = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const CB = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const TOUCH = { S: 'Stomp it.', B: 'Bounce pad: stomping springs you up.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.', T: 'Only a Titan-size hero can stomp it.', W: 'Weapons knock it out of the sky.' };
const ROUTE = (len = 12) => ({
  shape: CS('Route', ['line', 'loop', 'circle', 'track'], 'loop', 'Line: straight ahead. Loop: a rectangle around the part. Circle: around the part. Track: a named Path Track'),
  length: CN('Line length (m)', len, 1, 120, 0.5), width: CN('Loop width (m)', 12, 1, 120, 0.5), depth: CN('Loop depth (m)', 8, 1, 120, 0.5),
  radius: CN('Circle radius (m)', 6, 0.5, 60, 0.25), track: CT('Track name', '', 'Name of a Path Track part (Route = Track)'),
});
function common(o) {
  const p = {
    phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1): give neighbours 0 / 0.5 for alternating patterns'),
    warn: CN('Warning time (s)', 0.5, 0, 1.5, 0.05, 'How long it flashes or rattles before each change'),
    sync: CS('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level music'),
    beats: CN('Beats per cycle', 4, 1, 32, 1, 'Used when Timing is Beat'),
    respawn: CS('Comes back', ['never', 'seconds'], 'never', 'Seconds: returns to its slot after the respawn time'),
    respawnTime: CN('Respawn after (s)', 5, 1, 60, 1),
    combat: CB('Weapons defeat it', !!o.weaponsDefault, 'Off: a pure stomp-and-dodge obstacle that weapons bounce off'),
  };
  if (o.bounce != null) p.bounce = CN('Bounce height (m)', o.bounce, 1, 14, 0.5);
  if (o.noSync) { delete p.sync; delete p.beats; }
  if (o.structural) { delete p.respawn; delete p.respawnTime; delete p.combat; }
  return p;
}
const cw = (o) => {
  const d = {
    category: 'enemies', scaleMode: 'none', hidden: false, clockwork: true, tier: o.tier ?? 1, franchise: 'stomp',
    emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'],
    ...o, description: o.description + ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') + ' Same every attempt.',
    tags: ['stomp', 'clockwork', 'obstacle course', 'course', 'pattern', o.sizeClass, o.role, ...(o.structural ? ['structural'] : []), ...(o.tags || [])],
    props: { ...(o.props || {}), ...common(o) },
  };
  delete d.weaponsDefault; return d;
};
function decalRing(kit, r, color, opacity = 0.5, inner = 0.75) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * inner, r, 28).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false }));
  m.renderOrder = 2; m.castShadow = false; return m;
}
function decalDisc(kit, r, color, opacity = 0.35) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false })); m.renderOrder = 2; m.castShadow = false; return m; }
function gLine(pts, color = 0x7fd3ff, closed = false) { const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false })); }
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const fwdLine = (len, color = 0x7fd3ff) => gLine([[0, 0.1, 0], [0, 0.1, len]], color);
function gRoute(part, color = 0x7fd3ff) {
  const pp = part.props || {}, sh = pp.shape || 'loop';
  if (sh === 'circle') { const R = num(pp.radius, 6), pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, 0.1, -Math.cos(a) * R]); } return gLine(pts, color); }
  if (sh === 'line' || sh === 'track') return fwdLine(num(pp.length, 12), color);
  const w = num(pp.width, 12) / 2, d = num(pp.depth, 8) / 2; return gLine([[-w, 0.1, -d], [-w, 0.1, d], [w, 0.1, d], [w, 0.1, -d]], color, true);
}
function wheelSet(kit, g, w, l, r = 0.2, y = 0.2) { for (const sx of [-1, 1]) for (const z of [-l / 2, l / 2]) { const wh = cylC(kit, r, r, 0.14, C.ink, 12); wh.rotation.z = Math.PI / 2; wh.position.set(sx * w / 2, y, z); g.add(wh); } }
function bot(kit, s = 1, body = C.corps, eye = 'round') { // little toy-city robot (window cleaner, crew, warden)
  const F = S(kit); const g = kit.group(); const b = kit.roundedBox(0.5 * s, 0.55 * s, 0.42 * s, 0.12 * s, body); b.position.y = 0.3 * s; g.add(b);
  const h = kit.roundedBox(0.42 * s, 0.34 * s, 0.38 * s, 0.1 * s, C.white); h.position.y = 0.86 * s; g.add(h); const e = F.eyes(eye); e.scale.setScalar(0.55 * s); e.position.set(0, 1.03 * s, 0.2 * s); g.add(e);
  for (const sx of [-1, 1]) { const leg = kit.cyl(0.06 * s, 0.06 * s, 0.3 * s, C.steelDark, 6); leg.position.set(sx * 0.13 * s, 0, 0); g.add(leg); }
  return g;
}

// =====================================================================================================================
// 1. Rush-Hour Convoy (rig) + its vehicles
// =====================================================================================================================
const MIX = (s) => String(s || 'cb.t').toLowerCase().replace(/[^cbt.]/g, '').slice(0, 16) || 'c';
class RushConvoy extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.speed = clamp(num(pp.speed, 6), 0.5, 30); this.gap = clamp(num(pp.gap, 4.5), 2, 30); this.mix = MIX(pp.mix); }
  spawnAll() {
    this.path = routePath(this.ctx, this.part, this.pos, this.yaw); this.L = Math.max(1, this.path.length); this.clock.T0 = this.phase * this.L / this.speed;
    [...this.mix].forEach((ch, i) => { if (ch === '.') return; const q = this.sAt(this.clock.now(), i); const p = this.path.at(q, _a); const e = this.spawnMember('stomp_convoy_vehicle', p, this.yaw, { kind: ch === 'b' ? 'bus' : ch === 't' ? 'taxi' : 'car' }); if (e) e.slot = i; });
  }
  sAt(T, k) { return cmod(this.speed * T - k * this.gap, this.L); }
  tick() { const ch = this.props.stopChannel; if (!ch) return; const stop = sigOn(this.ctx, ch); if (stop !== this._stop) { this._stop = stop; if (stop) this.clock.stop(); else this.clock.start(); } }
}
class ConvoyVehicle extends Clockwork {
  constructor(part, ctx) {
    const kind = part.props?.kind || 'car'; super(part, ctx, { radius: kind === 'bus' ? 0.9 : 0.6, height: kind === 'bus' ? 1.5 : 0.8 });
    this.kind = kind; this.slot = 0; this.unkillable = true; this.stompable = false; this.diveable = false;
    if (kind === 'bus') { this.noContact = true; this.contactDamage = 0; } else this.contactDamage = 1;
  }
  clockStep(T, dt) {
    const tr = this.ctrl; if (!tr?.path) return; const s = tr.sAt(T, this.slot), p = tr.path.at(s, _a), t = tr.path.tangentAt(s, _b);
    const y = this.groundY(p.x, p.z, p.y) ?? p.y; this.place(p.x, y, p.z, Math.hypot(t.x, t.z) > 1e-3 ? yawOf(t.x, t.z) : this.yaw, dt, { turnRate: 6 });
    const pl = this.ctx.player; if (this.kind !== 'bus' && pl && sizeRank(heroSize(pl)) >= 3 && near(pl, this.pos.x, this.pos.y + 0.3, this.pos.z, 1.2)) { if (!this._sq) { this._sq = 1; this.fx('debris', this.center(), { count: 10, color: C.pink }); this.sfx('crumble', { pitch: 1.4 }); gainRampage(this.ctx, 8, this.center()); this.object3D.visible = false; this.noContact = true; } }
    else if (this._sq && !(pl && near(pl, this.pos.x, this.pos.y + 0.3, this.pos.z, 3))) { this._sq = 0; this.object3D.visible = true; this.noContact = false; }
  }
  onStomp() { this.clangStomp(3); }
  onTouch(player) { if (this.kind === 'bus') return this.gentlePush(player, 4); if (this.playerInFront(0.2) && this.body.vel.lengthSq() > 1) this.hurtPlayer(1, 1.3); else this.gentlePush(player, 3); }
  onHit() { this.sfx('horn', { pitch: 1.4, volume: 0.4 }); return false; }
}
function vehicleMesh(kind, kit) {
  const F = S(kit); const r = F.rigBase(kind === 'bus' ? 1.5 : 0.8); const I = r.inner;
  if (kind === 'bus') { const b = kit.roundedBox(1.6, 1.25, 3.2, 0.25, C.hazard); b.position.y = 0.3; I.add(b); const st = kit.box(1.62, 0.12, 3.22, C.red); st.position.y = 0.95; I.add(st);
    for (const sx of [-1, 1]) { const w = kit.box(0.04, 0.35, 2.4, C.glass); w.position.set(sx * 0.81, 1.1, 0); I.add(w); } const ws = kit.box(1.3, 0.4, 0.04, C.glass); ws.position.set(0, 1.05, 1.61); I.add(ws); const sign = kit.box(1, 0.2, 0.05, C.ink); sign.position.set(0, 1.42, 1.6); I.add(sign); wheelSet(kit, I, 1.6, 2.2, 0.24, 0.24); }
  else { const col = kind === 'taxi' ? C.hazard : C.pink; const b = kit.roundedBox(1.1, 0.45, 1.7, 0.18, col); b.position.y = 0.15; I.add(b); const cab = kit.roundedBox(0.9, 0.38, 0.9, 0.15, C.cream); cab.position.set(0, 0.55, -0.1); I.add(cab); const ws = kit.box(0.8, 0.25, 0.04, C.glass); ws.position.set(0, 0.65, 0.36); I.add(ws);
    if (kind === 'taxi') { const t = kit.roundedBox(0.4, 0.14, 0.2, 0.05, C.ink); t.position.y = 0.95; I.add(t); } for (const sx of [-0.35, 0.35]) I.add(at(ball(kit, 0.07, glowM(kit, C.cream, 0.6)), sx, 0.38, 0.86)); wheelSet(kit, I, 1.1, 1.1, 0.18, 0.18); }
  return r.root;
}
function convoyMesh(part, kit) { const g = kit.group(); const mix = MIX(part?.props?.mix); let z = 0; for (const ch of mix.slice(0, 4)) { if (ch !== '.') { const v = vehicleMesh(ch === 'b' ? 'bus' : ch === 't' ? 'taxi' : 'car', kit); v.position.z = -z; g.add(v); } z += 3.6; } return g; }

// =====================================================================================================================
// 2. Crossing Warden: steps out, holds STOP (channel on), steps back
// =====================================================================================================================
class CrossingWarden extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.3 }); const pp = this.props; this.reach = clamp(num(pp.reach, 3), 0.5, 20); this.hold = clamp(num(pp.hold, 3), 0.5, 30); this.rest = clamp(num(pp.rest, 4), 0.5, 30); this.walk = 1.2; this.sign = this.object3D.getObjectByName('sign'); }
  cycleLen() { return this.period(this.walk * 2 + this.hold + this.rest); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / (this.walk * 2 + this.hold + this.rest), c = cmod(T, L), w = this.walk * k, h = this.hold * k; let u = 0, holding = false;
    if (c < w) u = smooth(c / w); else if (c < w + h) { u = 1; holding = true; } else if (c < 2 * w + h) u = 1 - smooth((c - w - h) / w);
    const f = fwd(this.homeYaw, _a); const x = this.home.x + f.x * this.reach * u, z = this.home.z + f.z * this.reach * u;
    this.place(x, this.groundY(x, z, this.pos.y) ?? this.home.y, z, this.homeYaw + (c > w + h && c < 2 * w + h ? Math.PI : 0), dt, { turnRate: 10 });
    if (holding !== this.holding) { this.holding = holding; setSig(this.ctx, this.props.channel || 'A', holding); if (holding) this.sfx('whistle', { pitch: 1.3, volume: 0.5 }); }
    this.telegraph(!holding && c < w + h && c > w - this.warnT ? 1 : 0); this.raise = holding ? 1 : u > 0 ? 0.4 : 0;
  }
  onDeath() { setSig(this.ctx, this.props.channel || 'A', false); }
  animate(dt) { if (this.sign) this.sign.rotation.z += ((this.raise ? 0 : 1.2) - this.sign.rotation.z) * Math.min(1, dt * 8); }
}
function wardenMesh(part, kit) { const F = S(kit); const r = F.rigBase(1.3); const I = r.inner; I.add(bot(kit, 1, C.hazard, 'round')); const vest = hazardStripes(kit, 0.52, 0.12, 0.44, 4); vest.position.y = 0.45; I.add(vest);
  const sg = named(kit.group(), 'sign'); sg.position.set(0.35, 0.7, 0.1); const pole = kit.cyl(0.03, 0.03, 1, C.steel, 6); pole.position.y = 0.5; sg.add(pole); const disc = kit.cyl(0.3, 0.3, 0.05, C.red, 8); disc.rotation.x = Math.PI / 2; disc.position.y = 1.1; sg.add(disc); const bar = kit.box(0.36, 0.08, 0.06, C.white); bar.position.set(0, 1.1, 0.03); sg.add(bar); I.add(sg); return r.root; }

// =====================================================================================================================
// 3. Searchlight Chopper: circles a route at altitude; a ground spotlight raises the alarm and drops flares
// =====================================================================================================================
class SearchChopper extends Clockwork {
  get borrowAttackName(){return 'Radio alarm'}
  onBorrowAttack(){
    const ch=this.props.channel;
    if(ch&&!this.ctx.signals.get(ch))this.ctx.signals.pulse(ch);
    this.sfx('alarm',{volume:.5});
  }
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1 }); const pp = this.props; this.v = clamp(num(pp.speed, 4), 0.5, 20); this.alt = clamp(num(pp.altitude, 7), 2, 40); this.beam = clamp(num(pp.beam, 2.2), 0.5, 8); this.alarm = 0; this.flare = null; this.rotor = this.object3D.getObjectByName('rotor'); this.contactDamage = 1; }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(1, this.path.length); try { this.spot = this.addFx(decalDisc(this.ctx.kit, this.beam, 0xfff6b0, 0.35)); this.ring = this.addFx(decalRing(this.ctx.kit, 1, C.red, 0.7)); this.ring.visible = false; } catch (e) {} }
  cycleLen() { return this.period(this.L / this.v); }
  clockStep(T, dt) {
    const s = cmod((T / this._cycleLen) * this.L, this.L), p = this.path.at(s, _a), t = this.path.tangentAt(s, _b);
    this.place(p.x, p.y + this.alt, p.z, yawOf(t.x, t.z), dt, { turnRate: 4, air: true });
    const gy = this.groundY(p.x, p.z, p.y + 1, 2, 12) ?? p.y; if (this.spot) this.spot.position.set(p.x, gy + 0.05, p.z);
    const pl = this.ctx.player; const lit = pl && !pl.dead && Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < this.beam && Math.abs(pl.pos.y - gy) < 3 && !(heroSize(pl) === 'tiny' && this.props.tinyHides !== false);
    if (lit && this.alarm <= 0) { this.alarm = clamp(num(this.props.alarmTime, 4), 1, 30); setSig(this.ctx, this.props.channel || '', true); this.sfx('alarm', { volume: 0.5 }); this.flare = { x: pl.pos.x, y: gy, z: pl.pos.z, t: 0 }; if (this.ring) { this.ring.visible = true; this.ring.position.set(this.flare.x, gy + 0.06, this.flare.z); } }
    if (this.alarm > 0) { this.alarm -= dt; if (this.alarm <= 0) setSig(this.ctx, this.props.channel || '', false); }
    if (this.flare) { const f = this.flare; f.t += dt; if (this.ring) this.ring.scale.setScalar(0.4 + f.t); if (f.t >= 0.9) { this.fx('explosion', _a.set(f.x, f.y + 0.4, f.z), { count: 14, size: 0.8 }); this.sfx('explode', { pitch: 1.4, volume: 0.5 }); if (near(pl, f.x, f.y + 0.3, f.z, 1.3)) this.hurtPlayer(1, 1.2, _a.set(f.x, f.y, f.z)); this.flare = null; if (this.ring) this.ring.visible = false; } }
    this.telegraph(this.flare ? 1 : 0);
  }
  onStomp() { this.onHit({ kind: 'stomp' }, this.ctx); }
  onDeath() { setSig(this.ctx, this.props.channel || '', false); if (this.spot) this.spot.visible = false; if (this.ring) this.ring.visible = false; gainRampage(this.ctx, 20, this.center()); }
  animate(dt) { if (this.rotor) this.rotor.rotation.y += dt * 25; }
}
function chopperMesh(part, kit) { const F = S(kit); const r = F.rigBase(1); const I = r.inner; const h = heliMesh(kit, 0.9, C.corps); h.position.y = 0.1; I.add(h); const lamp = coneC(kit, 0.22, 0.35, glowM(kit, 0xfff6b0, 1.2), 12); lamp.rotation.x = Math.PI; lamp.position.set(0, 0.05, 0.6); I.add(lamp);
  const ro = named(kit.group(), 'rotor'); ro.position.y = 1.2; for (let i = 0; i < 2; i++) { const b = kit.box(2.6, 0.04, 0.16, C.ink); b.rotation.y = i * Math.PI / 2; ro.add(b); } I.add(ro); return r.root; }

// =====================================================================================================================
// 4. Wrecking Pendulum: crane ball on a fixed arc (ride the top; the ball smashes toy buildings in its path)
// =====================================================================================================================
class WreckPendulum extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 2.2, bounce: 5 }); const pp = this.props; this.chain = clamp(num(pp.chain, 7), 2, 30); this.arc = (clamp(num(pp.arc, 55), 5, 85) * Math.PI) / 180; this.per = clamp(num(pp.period, 4), 0.8, 30); this.unkillable = true; this.diveable = false; this.links = this.object3D.getObjectByName('links'); }
  init() { const kit = this.ctx.kit; try { const a = this.anchor = new THREE.Group(); const top = kit.box(1.2, 0.4, 1.2, C.hazard); a.add(top); const g = this.addFx(a); g.position.set(this.home.x, this.home.y + this.chain + 1.1, this.home.z); this.chainL = this.addFx(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x2b2b3a }))); } catch (e) {} }
  cycleLen() { return this.period(this.per); }
  clockStep(T, dt) {
    const th = this.arc * Math.sin((T / this._cycleLen) * TAU); const [ox, oz] = LOCAL(this.homeYaw, Math.sin(th) * this.chain, 0);
    const ay = this.home.y + this.chain + 1.1; const x = this.home.x + ox, z = this.home.z + oz, y = ay - Math.cos(th) * this.chain - 1.1;
    this.place(x, y, z, this.homeYaw, dt, { turnRate: Infinity, air: true }); this.rig.spin.rotation.z = -th;
    if (this.chainL) { const a = this.chainL.geometry.attributes.position; a.setXYZ(0, this.home.x, ay, this.home.z); a.setXYZ(1, x, y + 2.1, z); a.needsUpdate = true; this.chainL.geometry.computeBoundingSphere(); }
    if ((this._bk = (this._bk || 0) - dt) <= 0 && this.props.breaks !== false) { this._bk = 0.15; let list = []; try { list = this.ctx.world?.entitiesInRadius?.(this.center(), 3, (e) => e?.isToyBuilding && !e.broken) || []; } catch (e) {} for (const e of list) { try { e.onHit({ kind: 'crush', damage: 99, from: this, pos: this.center() }, this.ctx); } catch (er) {} } }
    this.crushFoes(3, (e) => Math.hypot(e.pos.x - x, e.pos.z - z) < 1.1 * this.sc + (e.body?.radius ?? 0.4) && e.pos.y < y + 1.6 && e.pos.y + (e.body?.height ?? 1) > y - 0.6);
    const sw = Math.abs(Math.cos((T / this._cycleLen) * TAU)); if (sw > 0.97 && !this._gr) { this._gr = 1; this.sfx('rumble', { pitch: 0.6, volume: 0.4 }); } else if (sw < 0.9) this._gr = 0;
  }
  onStomp() { this.springStomp(); }
  onTouch(player) { if (player.pos.y > this.pos.y + 1.6) return; this.crushHero(this.pos.clone().setY(player.pos.y + 0.8)); }
  // a demolition charge (explosion) wrecks it: the city's own answer to a hazard no hero can punch
  onHit(hit, ctx = this.ctx) { if (hit && hit.kind === 'explosion') { const u = this.unkillable; this.unkillable = false; const r = super.onHit({ ...hit, kind: 'explosion', damage: 99 }, ctx); this.unkillable = u; return r; } return false; }
}
function pendulumMesh(part, kit) { const F = S(kit); const r = F.rigBase(2.2); const I = r.inner; const b = ball(kit, 1.05, C.ink); b.position.y = 1.05; I.add(b); const band = kit.torus(1.06, 0.08, C.hazard); band.position.y = 1.05; I.add(band); const lug = kit.torus(0.25, 0.07, C.steel); lug.position.y = 2.15; I.add(lug); const shine = ball(kit, 0.2, C.steel); shine.position.set(-0.4, 1.5, 0.8); I.add(shine); return r.root; }

// =====================================================================================================================
// 5. Lift-Bot Stack (rig): window-cleaner cradles going up and down a facade in counter-phase
// =====================================================================================================================
class LiftBotStack extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.n = clamp(Math.round(num(pp.count, 3)), 1, 8); this.travel = clamp(num(pp.travel, 6), 1, 40); this.per = clamp(num(pp.period, 5), 1, 40); this.gap = clamp(num(pp.spacing, 2.6), 1.6, 10); }
  spawnAll() { this.clock.T0 = this.phase * this.per; for (let i = 0; i < this.n; i++) { const [ox, oz] = LOCAL(this.yaw, (i - (this.n - 1) / 2) * this.gap, 0); const e = this.spawnMember('stomp_liftbot_cradle', _a.set(this.pos.x + ox, this.pos.y + this.yAt(this.clock.now(), i), this.pos.z + oz), this.yaw); if (e) { e.slot = i; e.base = [this.pos.x + ox, this.pos.y, this.pos.z + oz]; } } }
  yAt(T, i) { const q = cmod(T / this.per + (i % 2 ? 0.5 : 0), 1); return this.travel * (0.5 - 0.5 * Math.cos(q * TAU)); }
}
class LiftCradle extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 0.4 }); this.noContact = true; this.contactDamage = 0; this.stompable = false; this.unkillable = true; this.diveable = false; this.brush = this.object3D.getObjectByName('brush'); }
  clockStep(T, dt) { const tr = this.ctrl; if (!tr || !this.base) return; this.place(this.base[0], this.base[1] + tr.yAt(T, this.slot), this.base[2], tr.yaw, dt, { turnRate: Infinity, air: true }); }
  onHit() { return false; }
  animate() { if (this.brush) this.brush.position.x = Math.sin(this.t * 3 + (this.slot || 0)) * 0.5; }
}
function cradleMesh(part, kit) { const F = S(kit); const r = F.rigBase(0.4); const I = r.inner; const deck = kit.roundedBox(2.2, 0.25, 1.1, 0.06, C.steel); I.add(deck); const st = hazardStripes(kit, 2.22, 0.1, 1.12); st.position.y = 0.12; I.add(st);
  for (const sx of [-1, 1]) { const rope = kit.cyl(0.02, 0.02, 3, C.ink, 4); rope.position.set(sx * 1, 0.25, -0.3); I.add(rope); const rail = kit.box(0.05, 0.5, 1.1, C.hazard); rail.position.set(sx * 1.08, 0.25, 0); I.add(rail); }
  const b = bot(kit, 0.7, C.sky, 'round'); b.position.set(0.5, 0.25, -0.2); I.add(b); const br = named(kit.group(), 'brush'); br.position.set(0, 0.9, -0.5); const sq = kit.box(0.6, 0.08, 0.08, C.hazard); br.add(sq); I.add(br); return r.root; }

// =====================================================================================================================
// 6. Manhole Mole: a drill tank surfacing at manholes in a fixed order
// =====================================================================================================================
class ManholeMole extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.2 }); const pp = this.props; this.n = clamp(Math.round(num(pp.holes, 4), 0), 1, 9); this.gap = clamp(num(pp.spacing, 3), 1, 20); this.up = clamp(num(pp.up, 1.6), 0.4, 10); this.down = clamp(num(pp.down, 0.8), 0.2, 10); this.order = pattern(pp.order ?? '0123', this.n); this.covers = []; this.drill = this.object3D.getObjectByName('saw'); }
  holeXZ(i) { const [wx, wz] = LOCAL(this.homeYaw, 0, i * this.gap); return [this.home.x + wx, this.home.z + wz]; }
  init() { const kit = this.ctx.kit; for (let i = 0; i < this.n; i++) { const [x, z] = this.holeXZ(i); try { const c = new THREE.Group(); const lid = kit.cyl(0.75, 0.75, 0.06, C.steelDark, 18); c.add(lid); const r2 = kit.torus(0.6, 0.04, C.ink); r2.rotation.x = Math.PI / 2; r2.position.y = 0.04; c.add(r2); c.position.set(x, this.home.y + 0.02, z); this.covers.push(this.addFx(c)); } catch (e) {} } }
  cycleLen() { return this.period((this.up + this.down) * this.n); }
  clockStep(T, dt) {
    const slot = this._cycleLen / this.n, k = slot / (this.up + this.down), i = Math.floor(cmod(T, this._cycleLen) / slot), u = cmod(T, slot); const hole = this.order[i] % this.n; const [x, z] = this.holeXZ(hole);
    const upT = this.up * k, rise = 0.25 * k; let h; if (u < rise) h = u / rise; else if (u < upT - rise) h = 1; else if (u < upT) h = (upT - u) / rise; else h = 0;
    this.place(x, this.home.y - 1.3 * (1 - h), z, this.homeYaw, dt, { snap: hole !== this._hole });
    this.noContact = h < 0.5; this.stompable = h > 0.95; this._hole = hole;
    const nxt = this.order[(i + 1) % this.n] % this.n; const warn = u > slot - this.warnT; this.covers.forEach((c, j) => { c.position.y = this.home.y + 0.02 + (j === hole ? h * 0.05 : 0) + (warn && j === nxt ? Math.abs(Math.sin(this.t * 40)) * 0.08 : 0); c.rotation.z = j === hole && h > 0 ? 0.5 * h : 0; c.visible = !(j === hole && h > 0.5); });
    if (u < rise && h > 0.2 && !this._popped) { this._popped = 1; this.fx('dust', this.center(), { count: 10 }); this.sfx('saw', { pitch: 1.2, volume: 0.4 }); } if (u >= upT) this._popped = 0;
    this.rising = u < rise; this.telegraph(warn ? 1 : 0);
  }
  onTouch(player) { if (this.rising || this.playerInFront(0.3)) this.hurtPlayer(1, 1.2); }
  animate(dt) { if (this.drill) this.drill.rotation.y += dt * 20; }
}
function moleMesh(part, kit) { const F = S(kit); const r = F.rigBase(1.2); const I = r.inner; const hull = kit.roundedBox(1.1, 0.7, 1.2, 0.2, C.olive); hull.position.y = 0.1; I.add(hull); const st = hazardStripes(kit, 1.12, 0.12, 1.22); st.position.y = 0.6; I.add(st);
  const e = F.eyes('angry'); e.scale.setScalar(0.7); e.position.set(0, 0.55, 0.6); I.add(e); const dr = named(kit.group(), 'saw'); dr.position.y = 0.8; const c = coneC(kit, 0.4, 0.8, C.steel, 8); c.position.y = 0.4; dr.add(c); for (let i = 0; i < 3; i++) { const t = kit.torus(0.3 - i * 0.08, 0.04, C.hazard); t.rotation.x = Math.PI / 2; t.position.y = 0.2 + i * 0.22; dr.add(t); } I.add(dr); return r.root; }

// =====================================================================================================================
// 7. Steam Roller: ping-pongs a street; flattens small heroes, a Titan crushes it
// =====================================================================================================================
class SteamRoller extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.4, height: 2.4, bounce: 3 }); const pp = this.props; this.range = clamp(num(pp.range, 12), 1, 80); this.v = clamp(num(pp.speed, 2.5), 0.3, 12); this.pause = clamp(num(pp.pause, 0.8), 0, 10); this.drum = this.object3D.getObjectByName('drum'); this.contactDamage = 1; this.diveable = false; }
  cycleLen() { return this.period(2 * (this.range / this.v + this.pause)); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / (2 * (this.range / this.v + this.pause)), run = (this.range / this.v) * k, ps = this.pause * k, c = cmod(T, L); let s, dir;
    if (c < run) { s = smooth(c / run) * this.range; dir = 1; } else if (c < run + ps) { s = this.range; dir = 0; } else if (c < 2 * run + ps) { s = (1 - smooth((c - run - ps) / run)) * this.range; dir = -1; } else { s = 0; dir = 0; }
    const f = fwd(this.homeYaw, _a); const x = this.home.x + f.x * s, z = this.home.z + f.z * s; this.place(x, this.groundY(x, z, this.pos.y) ?? this.home.y, z, this.homeYaw, dt, { turnRate: Infinity });
    this.dir = dir; if (this.drum) this.drum.rotation.x = (s / 0.7); const beep = dir === 0 && Math.sin(this.t * 14) > 0; if (beep !== this._beep) { this._beep = beep; if (beep) this.sfx('blip', { pitch: 1.8, volume: 0.25 }); }
    this.telegraph(dir === 0 ? 1 : 0);
  }
  onStomp(player) { if (sizeRank(heroSize(player)) >= 3) return this.onHit({ kind: 'crush', from: player }, this.ctx); this.clangStomp(3); }
  onTouch(player) {
    const cls = heroSize(player); if (cls === 'titan') return this.onHit({ kind: 'crush', from: player }, this.ctx);
    const f = fwd(this.yaw, _a), dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z; const front = (dx * f.x + dz * f.z) * (this.dir || 1) > 0.6;
    if (front && this.dir) { this.hurtPlayer(cls === 'tiny' ? 2 : 1, 1.6); if (cls === 'tiny') this.fx('poof', player.pos, { count: 10 }); } else this.gentlePush(player, 4);
  }
  onHit(hit, ctx) { if (hit?.kind === 'crush' || hit?.kind === 'star' || hit?.kind === 'explosion') { const u = this.unkillable; this.unkillable = false; const r = super.onHit(hit.kind === 'explosion' ? { ...hit, kind: 'crush', damage: 99 } : { ...hit, kind: 'crush' }, ctx); this.unkillable = u; return r; } this.sfx('clang', { pitch: 0.8 }); return false; }
  onDeath() { gainRampage(this.ctx, 40, this.center()); }
}
function rollerMesh(part, kit) { const F = S(kit); const r = F.rigBase(2.4); const I = r.inner; const body = kit.roundedBox(1.8, 1.2, 2, 0.2, C.hazard); body.position.set(0, 0.6, -0.4); I.add(body);
  const cab = kit.roundedBox(1.4, 0.9, 1.1, 0.15, C.cream); cab.position.set(0, 1.8, -0.6); I.add(cab); const roof = kit.roundedBox(1.6, 0.12, 1.3, 0.05, C.red); roof.position.set(0, 2.72, -0.6); I.add(roof);
  const dr = named(kit.group(), 'drum'); dr.position.set(0, 0.7, 1.15); const d = cylC(kit, 0.7, 0.7, 2.2, C.steelDark, 18); d.rotation.z = Math.PI / 2; dr.add(d); for (const sx of [-0.9, 0, 0.9]) { const st = kit.box(0.12, 1.42, 0.12, C.hazard); st.position.x = sx; dr.add(st); } I.add(dr);
  const e = F.eyes('angry'); e.scale.setScalar(0.9); e.position.set(0, 1.9, -0.04); I.add(e); for (const sx of [-1, 1]) { const w = cylC(kit, 0.45, 0.45, 0.3, C.ink, 14); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.95, 0.45, -1); I.add(w); } return r.root; }

// =====================================================================================================================
// 8. Missile Metronome: lobs missiles at painted reticles, in order
// =====================================================================================================================
class MissileMetronome extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.4 }); const pp = this.props; this.n = clamp(Math.round(num(pp.marks, 3)), 1, 8); this.dist = clamp(num(pp.distance, 8), 2, 40); this.gap = clamp(num(pp.spacing, 3), 0.5, 20); this.every = clamp(num(pp.every, 1.4), 0.3, 20); this.flight = clamp(num(pp.flight, 1.2), 0.3, 4); this.blast = clamp(num(pp.blast, 1.2), 0.4, 4); this.order = pattern(pp.order ?? '', this.n); this.tubes = this.object3D.getObjectByName('tubes'); this.ms = []; this.rings = []; }
  markXZ(i) { const [wx, wz] = LOCAL(this.homeYaw, (i - (this.n - 1) / 2) * this.gap, this.dist); return [this.home.x + wx, this.home.z + wz]; }
  init() { const kit = this.ctx.kit; this.my = []; for (let i = 0; i < this.n; i++) { const [x, z] = this.markXZ(i); const y = this.groundY(x, z, this.home.y, 3, 10) ?? this.home.y; this.my.push(y); try { const rg = decalRing(kit, this.blast, C.red, 0.35, 0.6); rg.position.set(x, y + 0.05, z); this.rings.push(this.addFx(rg)); const m = new THREE.Group(); const b = kit.capsule(0.12, 0.5, C.white); b.rotation.x = Math.PI / 2; m.add(b); const tip = coneC(kit, 0.12, 0.22, C.red, 8); tip.rotation.x = Math.PI / 2; tip.position.z = 0.4; m.add(tip); m.visible = false; this.ms.push(this.addFx(m)); } catch (e) {} } }
  cycleLen() { return this.period(this.every * this.n); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const slot = this._cycleLen / this.n, pl = this.ctx.player; let wind = 0;
    for (let i = 0; i < this.n; i++) {
      const tgt = this.order[i] % this.n; const u = cmod(T - i * slot, this._cycleLen), fl = Math.min(this.flight, this._cycleLen * 0.9), m = this.ms[i], [tx, tz] = this.markXZ(tgt), ty = this.my?.[tgt] ?? this.home.y;
      if (u < fl) { const k = u / fl, sx = this.pos.x, sy = this.pos.y + 1.4, sz = this.pos.z, h = Math.max(3, this.dist * 0.5); const px = sx + (tx - sx) * k, py = sy + (ty - sy) * k + h * 4 * k * (1 - k), pz = sz + (tz - sz) * k; if (m) { m.visible = true; m.position.set(px, py, pz); m.lookAt(sx + (tx - sx) * (k + 0.02), sy + (ty - sy) * (k + 0.02) + h * 4 * (k + 0.02) * (0.98 - k), sz + (tz - sz) * (k + 0.02)); }
        if (this.rings[tgt]) this.rings[tgt].material.opacity = 0.35 + 0.55 * k;
        if (m && pl && sizeRank(heroSize(pl)) >= 2 && pl.vel?.y < 0 && near(pl, px, py, pz, 0.7, 1.2 * pl.scale)) { m.visible = false; (this._kill ||= [])[i] = true; this.fx('explosion', _a.set(px, py, pz), { count: 10 }); pl.bounce?.(10); }
        if (u + dt >= fl && !this._land?.[i]) { (this._land ||= [])[i] = true; if (!this._kill?.[i]) { this.fx('explosion', _a.set(tx, ty + 0.3, tz), { count: 16, size: this.blast * 0.6 }); this.sfx('explode', { pitch: 1.3, volume: 0.45 }); if (near(pl, tx, ty + 0.3, tz, this.blast)) this.hurtPlayer(1, 1.3, _a.set(tx, ty, tz)); } }
      } else { if (m) m.visible = false; if (this._land) this._land[i] = false; if (this._kill) this._kill[i] = false; if (this.rings[tgt] && cmod(T - i * slot, this._cycleLen) > fl) this.rings[tgt].material.opacity = Math.min(this.rings[tgt].material.opacity, 0.35); }
      if (cmod(T - i * slot, this._cycleLen) > this._cycleLen - this.warnT) wind = 1;
    }
    this.telegraph(wind); this.wind = wind;
  }
  onDeath() { for (const m of this.ms) m.visible = false; gainRampage(this.ctx, 25, this.center()); }
  animate() { if (this.tubes) this.tubes.rotation.x = -0.5 - 0.15 * (this.wind || 0); }
}
function metronomeMesh(part, kit) { const F = S(kit); const r = F.rigBase(1.4); const I = r.inner; const base = kit.roundedBox(1.6, 0.5, 1.6, 0.15, C.corps); I.add(base); for (const sx of [-1, 1]) wheelSet(kit, I, 1.7, 1.1, 0.22, 0.2);
  const t = named(kit.group(), 'tubes'); t.position.y = 0.8; t.rotation.x = -0.5; for (let i = 0; i < 4; i++) { const tb = cylC(kit, 0.15, 0.15, 0.9, C.olive, 10); tb.rotation.x = Math.PI / 2; tb.position.set((i % 2 - 0.5) * 0.36, Math.floor(i / 2) * 0.34, 0.2); t.add(tb); const tip = ball(kit, 0.1, C.red); tip.position.set((i % 2 - 0.5) * 0.36, Math.floor(i / 2) * 0.34, 0.65); t.add(tip); } I.add(t);
  const pend = kit.box(0.06, 0.8, 0.06, C.hazard); pend.position.set(0.75, 0.8, -0.6); I.add(pend); const e = F.eyes('visor'); e.position.set(0, 0.45, 0.81); I.add(e); return r.root; }

// =====================================================================================================================
// 9. Pigeon Loop: a flock circling rooftop perches; pecks normal heroes, FERRIES a Tiny hero to the next perch
// =====================================================================================================================
class PigeonLoop extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 0.6, bounce: 4 }); const pp = this.props; this.R = clamp(num(pp.radius, 5), 1, 30); this.per = clamp(num(pp.period, 8), 1, 60); this.n = clamp(Math.round(num(pp.perches, 4)), 2, 8); this.alt = clamp(num(pp.altitude, 2.5), 0.5, 12); this.k = 5; this.birds = []; for (let i = 0; i < this.k; i++) this.birds.push(this.object3D.getObjectByName('b' + i)); this.ferry = null; this.noContact = false; }
  init() { const kit = this.ctx.kit; this.perch = []; for (let i = 0; i < this.n; i++) { const a = (i / this.n) * TAU; const x = this.home.x + Math.sin(a) * this.R, z = this.home.z + Math.cos(a) * this.R; this.perch.push([x, this.groundY(x, z, this.home.y + 1, 2, 8) ?? this.home.y, z]); try { const d = decalRing(kit, 0.6, C.lilac, 0.5); d.position.set(x, this.perch[i][1] + 0.05, z); this.addFx(d); } catch (e) {} } }
  cycleLen() { return this.period(this.per); }
  angle(T) { return (cmod(T, this._cycleLen) / this._cycleLen) * TAU; }
  clockStep(T, dt) {
    const a = this.angle(T); const x = this.home.x + Math.sin(a) * this.R, z = this.home.z + Math.cos(a) * this.R; const y = this.home.y + this.alt + 0.4 * Math.sin(a * this.n);
    this.place(x, y, z, a + Math.PI / 2, dt, { turnRate: Infinity, air: true });
    const pl = this.ctx.player;
    if (this.ferry) { const f = this.ferry; pl?.hold?.('stomp_pigeon', { hide: false, pos: _a.set(x, y - 0.7, z) }); const step = TAU / this.n; const cur = Math.floor(cmod(a, TAU) / step); if (cur !== f.from) { const p = this.perch[cur]; pl?.release?.('stomp_pigeon'); pl?.teleport?.(_a.set(p[0], p[1] + 0.2, p[2])); this.ferry = null; this.fx('feather', _a, { count: 6, color: C.white }); this.sfx('whoosh', { pitch: 1.3 }); this._cd = 1.2; } return; }
    this._cd = (this._cd || 0) - dt;
  }
  onTouch(player) {
    if (heroSize(player) === 'tiny' && (this._cd || 0) <= 0 && !player.mounted) { this.ferry = { from: Math.floor(cmod(this.angle(this.T()), TAU) / (TAU / this.n)) }; this.sfx('whoosh', { pitch: 1.6 }); return; }
    if (sizeRank(heroSize(player)) >= 2) { this.onHit({ kind: 'stomp', from: player }, this.ctx); return; }
    this.hurtPlayer(1, 0.8);
  }
  onDeath() { if (this.ferry) { this.ctx.player?.release?.('stomp_pigeon'); this.ferry = null; } this.fx('feather', this.center(), { count: 14, color: C.white }); }
  dispose() { if (this.ferry) this.ctx.player?.release?.('stomp_pigeon'); super.dispose?.(); }
  animate() { this.birds.forEach((b, i) => { if (!b) return; const a = (i / this.k) * TAU + this.t * 0.6; b.position.set(Math.sin(a) * 0.9, Math.sin(this.t * 3 + i) * 0.25, Math.cos(a) * 0.9); const w = b.getObjectByName('w'); if (w) w.rotation.z = Math.sin(this.t * 22 + i) * 0.7; }); }
}
function pigeonMesh(part, kit) { const F = S(kit); const r = F.rigBase(0.6); const I = r.inner; for (let i = 0; i < 5; i++) { const b = named(kit.group(), 'b' + i); const body = kit.blob(0.2, C.concrete, undefined, 1, 0.9, 1.4); b.add(body); const head = ball(kit, 0.11, C.steel); head.position.set(0, 0.28, 0.2); b.add(head); const nk = kit.torus(0.09, 0.03, C.mint); nk.rotation.x = Math.PI / 2; nk.position.set(0, 0.2, 0.17); b.add(nk); const beak = coneC(kit, 0.03, 0.08, C.orange, 5); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.28, 0.33); b.add(beak);
    const w = named(kit.group(), 'w'); for (const sx of [-1, 1]) { const wing = kit.blob(0.14, C.steel, undefined, 1.4, 0.3, 1); wing.position.set(sx * 0.2, 0.15, 0); w.add(wing); } b.add(w); b.position.set(Math.sin(i * 1.26) * 0.9, 0, Math.cos(i * 1.26) * 0.9); I.add(b); } return r.root; }

// =====================================================================================================================
// 10. Semaphore Gantry: railway signal arms swinging down across a lane per a pattern string
// =====================================================================================================================
class SemaphoreGantry extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 4 }); const pp = this.props; this.n = clamp(Math.round(num(pp.arms, 4)), 1, 10); this.gap = clamp(num(pp.spacing, 2.5), 1, 10); this.step = clamp(num(pp.stepTime, 0.8), 0.2, 6); this.order = pattern(pp.pattern ?? '0213', this.n); this.steps = Math.max(...this.order) + 1; this.arms = []; for (let i = 0; i < this.n; i++) this.arms.push(this.object3D.getObjectByName('arm' + i)); this.noContact = true; this.stompable = false; this.unkillable = true; this.reach = clamp(num(pp.reach, 4), 1, 12); }
  cycleLen() { return this.period(this.steps * this.step * 2); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const c = cmod(T, this._cycleLen), st = this._cycleLen / (this.steps * 2), pl = this.ctx.player; let warn = 0;
    for (let i = 0; i < this.n; i++) {
      const t0 = this.order[i] * st, u = c - t0; let k = 0; if (u >= 0 && u < st * this.steps) k = u < 0.25 * st ? smooth(u / (0.25 * st)) : u > st * this.steps - 0.25 * st ? smooth((st * this.steps - u) / (0.25 * st)) : 1; if (u < 0 && u > -this.warnT) warn = 1;
      const arm = this.arms[i]; if (arm) arm.rotation.x = (1 - k) * -1.4;
      if (k > 0.8 && pl) { const [wx, wz] = LOCAL(this.homeYaw, (i - (this.n - 1) / 2) * this.gap, this.reach / 2); const x = this.home.x + wx, z = this.home.z + wz; const l = pl.pos; const [dx, dz] = LOCAL(-this.homeYaw, l.x - x, l.z - z); if (Math.abs(dx) < 0.5 + (pl.radius || 0.4) && Math.abs(dz) < this.reach / 2 && l.y < this.home.y + 1.6 && l.y + (pl.height || 1.6) > this.home.y + 0.9) this.hurtPlayer(1, 1.4, _a.set(x, this.home.y + 1.2, z)); }
      const lamp = arm?.getObjectByName('lamp'); if (lamp) lamp.material.emissiveIntensity = k > 0.5 ? 1.4 : 0.2;
    }
    this.telegraph(warn);
  }
  // a demolition charge (explosion) wrecks it: the city's own answer to a hazard no hero can punch
  onHit(hit, ctx = this.ctx) { if (hit && hit.kind === 'explosion') { const u = this.unkillable; this.unkillable = false; const r = super.onHit({ ...hit, kind: 'explosion', damage: 99 }, ctx); this.unkillable = u; return r; } return false; }
}
function gantryMesh(part, kit) { const pp = part?.props || {}; const n = clamp(Math.round(num(pp.arms, 4)), 1, 10), gap = clamp(num(pp.spacing, 2.5), 1, 10), reach = clamp(num(pp.reach, 4), 1, 12); const F = S(kit); const r = F.rigBase(4); const I = r.inner; const W = (n - 1) * gap + 1;
  for (const sx of [-1, 1]) { const post = kit.box(0.3, 3.4, 0.3, C.steelDark); post.position.set(sx * W / 2, 0, -0.2); I.add(post); } const beam = kit.box(W + 0.4, 0.35, 0.4, C.ink); beam.position.set(0, 3.3, -0.2); I.add(beam);
  for (let i = 0; i < n; i++) { const a = named(kit.group(), 'arm' + i); a.position.set((i - (n - 1) / 2) * gap, 1.3, 0); a.rotation.x = -1.4; const bar = kit.box(0.25, 0.25, reach, C.white); bar.position.z = reach / 2; a.add(bar); const sts = hazardStripes(kit, reach, 0.26, 0.26, Math.max(2, Math.round(reach / 0.6))); sts.rotation.y = Math.PI / 2; sts.position.z = reach / 2; sts.scale.set(1, 1, 0.98); a.add(sts);
    const lamp = named(ball(kit, 0.14, glowM(kit, C.red, 0.2)), 'lamp'); lamp.position.set(0, 0.25, 0.1); a.add(lamp); const pv = kit.cyl(0.12, 0.12, 2, C.steel, 8); pv.position.set((i - (n - 1) / 2) * gap, 0, -0.2); I.add(pv); I.add(a); } return r.root; }

// =====================================================================================================================
// 11-12. Rumble Rex (giant) and Pocket Rex (tiny): the same wind-up dino at two scales
// =====================================================================================================================
function rexMesh(kit, s, body, belly) { const F = S(kit); const r = F.rigBase(1.6 * s); const I = r.inner;
  const b = kit.blob(0.6 * s, body, undefined, 1, 1, 1.3); b.position.y = 0.45 * s; I.add(b); const bl = kit.blob(0.45 * s, belly, undefined, 0.9, 1, 0.5); bl.position.set(0, 0.5 * s, 0.4 * s); I.add(bl);
  const h = kit.blob(0.42 * s, body, undefined, 1, 0.9, 1.2); h.position.set(0, 1.15 * s, 0.55 * s); I.add(h); const e = F.eyes('round'); e.scale.setScalar(0.9 * s); e.position.set(0, 1.4 * s, 0.85 * s); I.add(e);
  for (let i = 0; i < 4; i++) I.add(at(coneC(kit, 0.12 * s, 0.3 * s, C.purple, 5), 0, (1.05 - i * 0.12) * s, (0.2 - i * 0.35) * s, -0.4));
  const tail = coneC(kit, 0.3 * s, 0.9 * s, body, 8); tail.rotation.x = -Math.PI / 2 - 0.3; tail.position.set(0, 0.55 * s, -0.95 * s); I.add(tail);
  for (const sx of [-1, 1]) { const leg = named(kit.group(), sx < 0 ? 'legL' : 'legR'); leg.position.set(sx * 0.32 * s, 0.35 * s, 0); const l = kit.roundedBox(0.28 * s, 0.4 * s, 0.4 * s, 0.08 * s, body); l.position.y = -0.35 * s; leg.add(l); I.add(leg); }
  const key = kit.group(); key.name = 'key'; key.position.set(0, 0.6 * s, -0.75 * s); const sh = kit.cyl(0.04 * s, 0.04 * s, 0.3 * s, C.gold, 6); sh.rotation.x = Math.PI / 2; key.add(sh); for (const sx of [-1, 1]) { const lo = kit.torus(0.1 * s, 0.035 * s, C.gold); lo.position.set(sx * 0.12 * s, 0, -0.18 * s); lo.rotation.y = Math.PI / 2; key.add(lo); } I.add(key);
  return r.root; }
class RumbleRex extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.6, height: 3.6, bounce: 6 }); const pp = this.props; this.range = clamp(num(pp.range, 10), 0, 60); this.stepT = clamp(num(pp.stepTime, 1.2), 0.3, 6); this.ringR = clamp(num(pp.ring, 7), 2, 20); this.ringV = clamp(num(pp.ringSpeed, 6), 1, 20); this.legs = [this.object3D.getObjectByName('legL'), this.object3D.getObjectByName('legR')]; this.key = this.object3D.getObjectByName('key'); this.rings = []; this.contactDamage = 1; this.diveable = false; this.hp = 1; }
  init() { this.steps = Math.max(2, Math.round(this.range / 1.6)); }
  cycleLen() { return this.period(this.stepT * this.steps * 2); }
  clockStep(T, dt) {
    const c = cmod(T, this._cycleLen), n = Math.floor(c / this.stepT), u = (c - n * this.stepT) / this.stepT, half = this.steps; const dir = n < half ? 1 : -1; const pos = n < half ? (n + smooth(u)) / half : (2 * half - n - smooth(u)) / half;
    const f = fwd(this.homeYaw, _a); const x = this.home.x + f.x * this.range * pos, z = this.home.z + f.z * this.range * pos; this.place(x, this.groundY(x, z, this.pos.y) ?? this.home.y, z, this.homeYaw + (dir > 0 ? 0 : Math.PI), dt, { turnRate: 5 });
    const lift = Math.sin(u * Math.PI); if (this.legs[0]) this.legs[0].position.y = 0.35 * 2.2 + (n % 2 ? lift * 0.4 : 0); if (this.legs[1]) this.legs[1].position.y = 0.35 * 2.2 + (n % 2 ? 0 : lift * 0.4);
    if (n !== this._n) { this._n = n; this.stomp(); } this.telegraph(u > 1 - this.warnT / this.stepT ? 1 : 0);
    const pl = this.ctx.player; for (const r of this.rings) { r.t += dt; const R = r.t * this.ringV; if (r.m) { r.m.scale.setScalar(Math.max(0.05, R)); r.m.material.opacity = 0.6 * (1 - R / this.ringR); }
      if (pl && !pl.dead && !r.hit && pl.grounded !== false) { const d = Math.hypot(pl.pos.x - r.x, pl.pos.z - r.z); if (Math.abs(d - R) < 0.45 && Math.abs(pl.pos.y - r.y) < 0.6) { r.hit = 1; if (sizeRank(heroSize(pl)) < 3) this.hurtPlayer(1, 1.2, _a.set(r.x, r.y, r.z)); } } }
    this.rings = this.rings.filter((r) => { if (r.t * this.ringV < this.ringR) return true; r.m?.removeFromParent(); return false; });
  }
  stomp() { this.sfx('pound', { pitch: 0.55, volume: 0.6 }); this.fx('dust', this.pos, { count: 10 }); try { this.ctx.camera?.shake?.(0.08, 120); } catch (e) {} let m = null; try { m = decalRing(this.ctx.kit, 1, C.hazard, 0.6, 0.86); m.position.set(this.pos.x, this.pos.y + 0.06, this.pos.z); this.addFx(m); } catch (e) {} this.rings.push({ x: this.pos.x, y: this.pos.y, z: this.pos.z, t: 0, m }); }
  onStomp(player) { if (sizeRank(heroSize(player)) >= 3) { this.bounceUp(this.bounceH); return this.onHit({ kind: 'crush', from: player }, this.ctx); } this.clangStomp(4); }
  onTouch(player) { if (sizeRank(heroSize(player)) >= 3) return this.gentlePush(player, 2); this.hurtPlayer(1, 1.6); }
  onHit(hit, ctx) { if (hit?.kind === 'crush' || hit?.kind === 'star' || hit?.kind === 'explosion') { const u = this.unkillable; this.unkillable = false; const r = super.onHit(hit.kind === 'explosion' ? { ...hit, kind: 'crush', damage: 99 } : { ...hit, kind: 'crush' }, ctx); this.unkillable = u; return r; } this.sfx('clang', { pitch: 0.6 }); return false; }
  onDeath() { for (const r of this.rings) r.m?.removeFromParent(); this.rings.length = 0; gainRampage(this.ctx, 60, this.center()); }
  animate(dt) { if (this.key) this.key.rotation.z += dt * 3; }
}
class PocketRex extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5 }); this.v = clamp(num(this.props.speed, 1.5), 0.2, 8); this.key = this.object3D.getObjectByName('key'); this.crushable = true; }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.5, this.path.length); }
  cycleLen() { return this.period((this.path?.closed ? 1 : 2) * this.L / this.v); }
  clockStep(T, dt) {
    const q = cmod(T / this._cycleLen, 1); const closed = this.path.closed; const s = closed ? q * this.L : (q < 0.5 ? q * 2 : 2 - q * 2) * this.L; const p = this.path.at(s, _a), t = this.path.tangentAt(s, _b); const dir = closed || q < 0.5 ? 1 : -1;
    this.place(p.x, (this.groundY(p.x, p.z, p.y) ?? p.y) + Math.abs(Math.sin(this.t * 12)) * 0.05, p.z, yawOf(t.x * dir, t.z * dir), dt, { turnRate: 10 });
    const pl = this.ctx.player; if (pl && sizeRank(heroSize(pl)) >= 2 && near(pl, this.pos.x, this.pos.y + 0.2, this.pos.z, 0.5)) this.onHit({ kind: 'crush', from: pl }, this.ctx);
  }
  onStomp(player) { if (heroSize(player) === 'tiny') { this.clangStomp(3); return; } return super.onStomp(player, this.ctx); }
  onTouch(player) { this.hurtPlayer(heroSize(player) === 'tiny' ? 2 : 1, heroSize(player) === 'tiny' ? 2 : 1); }
  animate(dt) { if (this.key) this.key.rotation.z += dt * 6; this.rig.spin.rotation.z = Math.sin(this.t * 12) * 0.12; }
}

// =====================================================================================================================
// part definitions
// =====================================================================================================================
export const CLOCKWORK = [
  cw({ id: 'stomp_rush_convoy', label: 'Rush-Hour Convoy', touch: 'PHX', sizeClass: 'large', role: 'platform', structural: true, size: [1.6, 1.6, 8], tags: ['traffic', 'cars', 'bus', 'convoy', 'road', 'ride', 'timetable'],
    description: 'Toy traffic on a timetable: cars, taxis and buses drive its route at fixed gaps (Mix string: c car, t taxi, b bus, . gap). Bus roofs are moving platforms; car bonnets hurt. While its Stop channel is on (a Signal Box or Crossing Warden) the whole convoy halts. A Titan flattens cars for Rampage points.',
    props: { ...ROUTE(24), mix: CT('Mix', 'cb.tb.', 'One letter per slot in driving order: c car, t taxi, b bus, . empty slot'), gap: CN('Slot gap (m)', 4.5, 2, 30, 0.5), speed: CN('Speed (m/s)', 6, 0.5, 30, 0.5), stopChannel: CT('Stop channel', '', 'Halts while this channel is on (blank = never stops)') },
    buildMesh: convoyMesh, create: (part, ctx) => new RushConvoy(part, ctx), editorGizmo: (part) => gRoute(part, 0xffd23f) }),
  { id: 'stomp_convoy_vehicle', category: 'enemies', hidden: true, clockwork: true, structural: true, franchise: 'stomp', label: 'Convoy Vehicle', size: [1.6, 1.5, 3.2], scaleMode: 'none', tags: ['stomp', 'traffic', 'structural'], props: { kind: CS('Kind', ['car', 'taxi', 'bus'], 'car') },
    description: 'One vehicle of a Rush-Hour Convoy (spawned by it).', buildMesh: (part, kit) => vehicleMesh(part?.props?.kind || 'car', kit),
    colliders: (part) => (part?.props?.kind === 'bus' ? [boxCollider(1.5, 1.55, 3.1)] : []), create: (part, ctx) => new ConvoyVehicle(part, ctx) },
  cw({ id: 'stomp_crossing_warden', label: 'Crossing Warden', touch: 'S', sizeClass: 'normal', role: 'timing gate', size: [0.9, 1.9, 0.9], tags: ['warden', 'crossing', 'stop', 'traffic', 'robot', 'channel'],
    description: 'A lollipop-sign robot at the kerb (facing the road). On its timetable it walks out, raises STOP and holds it: its channel is ON while it holds, so a convoy on that channel halts and the bus roofs make a bridge. Then it walks back.',
    props: { reach: CN('Walks out (m)', 3, 0.5, 20, 0.5), hold: CN('Holds STOP (s)', 3, 0.5, 30, 0.25), rest: CN('Rest at kerb (s)', 4, 0.5, 30, 0.25), channel: CT('Channel while holding', 'A') },
    buildMesh: wardenMesh, create: (part, ctx) => new CrossingWarden(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.reach, 3), 0xff5a5a) }),
  cw({ id: 'stomp_searchlight_chopper', label: 'Searchlight Chopper', touch: 'HW', weaponsDefault: true, sizeClass: 'normal', role: 'spotter', size: [2.6, 1.6, 3], tags: ['helicopter', 'searchlight', 'alarm', 'corps', 'flying', 'stealth', 'detect'],
    description: 'A Defence Corps chopper circling its route high up, its searchlight sweeping the ground. Step into the light and it radios its channel (alarm) and drops a flare where you stood: get out of the red ring. A Tiny hero is too small to spot.',
    props: { ...ROUTE(20), speed: CN('Speed (m/s)', 4, 0.5, 20, 0.25), altitude: CN('Altitude (m)', 7, 2, 40, 0.5), beam: CN('Light radius (m)', 2.2, 0.5, 8, 0.1), channel: CT('Alarm channel', '', 'On for the alarm time when it spots you'), alarmTime: CN('Alarm time (s)', 4, 1, 30, 0.5), tinyHides: CB('Tiny heroes go unseen', true) },
    buildMesh: chopperMesh, create: (part, ctx) => new SearchChopper(part, ctx), editorGizmo: (part) => gRoute(part, 0xfff6b0) }),
  cw({ id: 'stomp_wrecking_pendulum', label: 'Wrecking Pendulum', touch: 'BHX', sizeClass: 'giant', role: 'gap guard', structural: true, bounce: 5, size: [2.2, 9, 2.2], tags: ['wrecking ball', 'pendulum', 'swing', 'crane', 'gap', 'demolition'],
    description: 'A giant wrecking ball on a crane chain swinging across a gap (place it at the low point; the anchor hangs above). The ball smashes any toy building in its arc on every pass, so routes open on a schedule. Its top is a springboard; its side flattens you.',
    props: { chain: CN('Chain length (m)', 7, 2, 30, 0.5), arc: CN('Swing (deg)', 55, 5, 85, 1), period: CN('Period (s)', 4, 0.8, 30, 0.1), breaks: CB('Smashes toy buildings', true) },
    buildMesh: pendulumMesh, create: (part, ctx) => new WreckPendulum(part, ctx),
    editorGizmo: (part) => { const L = num(part.props?.chain, 7), a = (num(part.props?.arc, 55) * Math.PI) / 180, pts = []; for (let i = 0; i <= 24; i++) { const t = -a + (2 * a * i) / 24; pts.push([Math.sin(t) * L, L - Math.cos(t) * L + 1.1, 0]); } return gLine(pts, 0xffd23f); } }),
  cw({ id: 'stomp_liftbot_stack', label: 'Lift-Bot Stack', touch: 'PX', sizeClass: 'normal', role: 'stepping stone', structural: true, size: [8, 1, 1.2], tags: ['lift', 'cradle', 'window cleaner', 'vertical', 'platform', 'facade', 'climb'],
    description: 'A row of window-cleaner cradles on a facade, going up and down in counter-phase (neighbours alternate): a moving vertical ladder of platforms. Hop from one to the next as they pass.',
    props: { count: CN('Cradles', 3, 1, 8, 1), spacing: CN('Spacing (m)', 2.6, 1.6, 10, 0.1), travel: CN('Travel (m)', 6, 1, 40, 0.5), period: CN('Round trip (s)', 5, 1, 40, 0.25) },
    buildMesh: (part, kit) => { const g = kit.group(); const n = clamp(Math.round(num(part?.props?.count, 3)), 1, 8), gap = num(part?.props?.spacing, 2.6); for (let i = 0; i < n; i++) { const c = cradleMesh(part, kit); c.position.set((i - (n - 1) / 2) * gap, i % 2 ? 1.5 : 0, 0); g.add(c); } return g; },
    create: (part, ctx) => new LiftBotStack(part, ctx), editorGizmo: (part) => gLine([[0, 0, 0], [0, num(part.props?.travel, 6), 0]], 0x7fd3ff) }),
  { id: 'stomp_liftbot_cradle', category: 'enemies', hidden: true, clockwork: true, structural: true, franchise: 'stomp', label: 'Lift-Bot Cradle', size: [2.2, 0.5, 1.1], scaleMode: 'none', tags: ['stomp', 'structural'], props: {},
    description: 'One cradle of a Lift-Bot Stack (spawned by it).', buildMesh: cradleMesh, colliders: () => [boxCollider(2.2, 0.28, 1.1)], create: (part, ctx) => new LiftCradle(part, ctx) },
  cw({ id: 'stomp_manhole_mole', label: 'Manhole Mole', touch: 'HS', sizeClass: 'normal', role: 'floor hazard', size: [1.2, 1.4, 1.2], tags: ['mole', 'saw', 'manhole', 'popup', 'street', 'sequence'],
    description: 'A drill tank tunnelling under the street. It bursts up through its manholes (in a line ahead) in its order: the next cover rattles first. Rising, its drill hurts; fully up, stomp its hatch.',
    props: { holes: CN('Manholes', 4, 1, 9, 1), spacing: CN('Spacing (m)', 3, 1, 20, 0.25), order: CT('Order', '0213', 'Manhole digits in popping order (0 = the part spot)'), up: CN('Up (s)', 1.6, 0.4, 10, 0.1), down: CN('Down (s)', 0.8, 0.2, 10, 0.1) },
    buildMesh: moleMesh, create: (part, ctx) => new ManholeMole(part, ctx), editorGizmo: (part) => fwdLine((clamp(Math.round(num(part.props?.holes, 4)), 1, 9) - 1) * num(part.props?.spacing, 3), 0xffd23f) }),
  cw({ id: 'stomp_steam_roller', label: 'Steam Roller', touch: 'HT', sizeClass: 'giant', role: 'shield', tier: 2, bounce: 3, size: [2.2, 2.9, 3.4], tags: ['roller', 'road', 'crush', 'titan', 'trick', 'size'],
    description: 'A road-mending steam roller ping-ponging its street, beeping at each end. Its drum flattens Toy-size and Big heroes (and squishes a Tiny one for two hearts); it shrugs off weapons. Only a TITAN can stomp it flat, or just walk into it.',
    props: { range: CN('Lane length (m)', 12, 1, 80, 0.5), speed: CN('Speed (m/s)', 2.5, 0.3, 12, 0.1), pause: CN('Pause at ends (s)', 0.8, 0, 10, 0.1) },
    colliders: () => [boxCollider(1.8, 1.2, 2, [0, 0, -0.4])], buildMesh: rollerMesh, create: (part, ctx) => new SteamRoller(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 12), 0xff5a5a) }),
  cw({ id: 'stomp_missile_metronome', label: 'Missile Metronome', touch: 'S', sizeClass: 'large', role: 'lobber', size: [1.8, 1.8, 1.8], tags: ['missile', 'artillery', 'corps', 'lob', 'marks', 'reticle'],
    description: 'A Corps missile battery with a ticking metronome. It lobs a missile at one of its painted reticles every beat, in its order (the reticle darkens as the missile flies). A Big or Titan hero can stomp missiles out of the air. Stomp the battery to stop it.',
    props: { marks: CN('Reticles', 3, 1, 8, 1), distance: CN('Distance (m)', 8, 2, 40, 0.5), spacing: CN('Reticle spacing (m)', 3, 0.5, 20, 0.25), order: CT('Order', '', 'Reticle digits in firing order (empty = left to right)'), every: CN('Fire every (s)', 1.4, 0.3, 20, 0.1), flight: CN('Flight time (s)', 1.2, 0.3, 4, 0.1), blast: CN('Blast radius (m)', 1.2, 0.4, 4, 0.1) },
    buildMesh: metronomeMesh, create: (part, ctx) => new MissileMetronome(part, ctx),
    editorGizmo: (part) => { const n = clamp(Math.round(num(part.props?.marks, 3)), 1, 8), d = num(part.props?.distance, 8), g = num(part.props?.spacing, 3), L = []; for (let i = 0; i < n; i++) L.push(gLine([[0, 1.4, 0], [(i - (n - 1) / 2) * g, 0.1, d]], 0xff6b6b)); return gGroup(...L); } }),
  cw({ id: 'stomp_pigeon_loop', label: 'Pigeon Loop', touch: 'HS', sizeClass: 'tiny', role: 'swarm', bounce: 4, size: [2, 1, 2], tags: ['pigeons', 'flock', 'birds', 'rooftop', 'ferry', 'tiny', 'circle'],
    description: 'A flock of city pigeons circling a ring of rooftop perches (lilac rings). Toy-size heroes get pecked; Big heroes scatter the flock. A TINY hero who touches it is carried along and dropped on the next perch: a free ride across rooftop gaps.',
    props: { radius: CN('Circle radius (m)', 5, 1, 30, 0.25), period: CN('Lap time (s)', 8, 1, 60, 0.25), perches: CN('Perches', 4, 2, 8, 1), altitude: CN('Flight height (m)', 2.5, 0.5, 12, 0.25) },
    buildMesh: pigeonMesh, create: (part, ctx) => new PigeonLoop(part, ctx), editorGizmo: (part) => { const R = num(part.props?.radius, 5), pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, num(part.props?.altitude, 2.5), Math.cos(a) * R]); } return gLine(pts, 0xd6c2ff); } }),
  cw({ id: 'stomp_semaphore_gantry', label: 'Semaphore Gantry', touch: 'HX', sizeClass: 'large', role: 'ceiling crusher', structural: true, size: [8, 3.7, 4], tags: ['signal', 'railway', 'arm', 'barrier', 'pattern', 'crusher'],
    description: 'A railway signal gantry over a lane: its striped arms swing down across the lane (toward +Z) in the order of its pattern, their lamps turning red, then rise. A down arm knocks you flat: duck through the raised ones.',
    props: { arms: CN('Arms', 4, 1, 10, 1), spacing: CN('Spacing (m)', 2.5, 1, 10, 0.25), reach: CN('Arm length (m)', 4, 1, 12, 0.5), pattern: CT('Drop order', '0213', 'One digit per arm: same digit = together, 0 first'), stepTime: CN('Step time (s)', 0.8, 0.2, 6, 0.05) },
    buildMesh: gantryMesh, create: (part, ctx) => new SemaphoreGantry(part, ctx) }),
  cw({ id: 'stomp_rumble_rex', label: 'Rumble Rex', touch: 'HT', sizeClass: 'giant', role: 'area denial', tier: 2, bounce: 6, pair: 'stomp_pocket_rex', size: [2.6, 3.6, 3.6], tags: ['dinosaur', 'wind-up', 'giant', 'shockwave', 'titan', 'pair'],
    description: 'A giant wind-up dinosaur pacing its lane. Every footfall sends a yellow shockwave ring rolling outward: jump each ring. It laughs off weapons and small stomps: only a TITAN hero stomps it flat (Titans also ride out the rings). The big twin of the Pocket Rex.',
    props: { range: CN('Lane length (m)', 10, 0, 60, 0.5), stepTime: CN('Step time (s)', 1.2, 0.3, 6, 0.05), ring: CN('Ring reach (m)', 7, 2, 20, 0.5), ringSpeed: CN('Ring speed (m/s)', 6, 1, 20, 0.5) },
    colliders: () => [boxCollider(1.6, 1.6, 2.4, [0, 0, 0])], buildMesh: (part, kit) => rexMesh(kit, 2.2, C.green, C.belly), create: (part, ctx) => new RumbleRex(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 10), 0xffd23f) }),
  cw({ id: 'stomp_pocket_rex', label: 'Pocket Rex', touch: 'S', sizeClass: 'tiny', role: 'patrol', pair: 'stomp_rumble_rex', size: [0.5, 0.6, 0.6], tags: ['dinosaur', 'wind-up', 'tiny', 'toy', 'patrol', 'pair'],
    description: 'A palm-sized wind-up dino waddling its route. A Toy-size hero just stomps it; a Big or Titan hero crushes it underfoot; but to a TINY hero it is a real dinosaur: stomps clang off and its bite costs two hearts. The little twin of the Rumble Rex.',
    props: { ...ROUTE(6), speed: CN('Speed (m/s)', 1.5, 0.2, 8, 0.1) },
    buildMesh: (part, kit) => rexMesh(kit, 0.32, C.mint, C.cream), create: (part, ctx) => new PocketRex(part, ctx), editorGizmo: (part) => gRoute(part, 0x5fd35a) }),
];
export const CLOCKWORK_ROLES = Object.fromEntries(CLOCKWORK.filter((d) => !d.hidden).map((d) => [d.id, { role: d.role, size: d.sizeClass }]));
