import {weaponTouches} from '../../play/contactShape.js';
// champ Wave 4B enemies (docs/V3_WAVE4.md directives; franchises_B.md 1.2 "a sports world is the natural home of lane runners, timed
// servers and synchronised teams"). Ten CLOCKWORK course pieces (positions a pure function of the behaviour clock T = ctx.time + phase;
// sync 'beat' locks a cycle to the music; rules motionStop / motionStart / motionReverse / setSpeed drive the clock) and three
// reactive rivals that read the hero's state. Structural pieces (def.clockwork + def.structural) are course furniture; every other
// one can be defeated.
//
// CHAMP ENEMY ROSTER (pattern x size x course role; no two share both pattern and role anywhere in champ; all four sizes; 16 roles)
// | Enemy                 | Movement pattern                                      | Size   | Course role                     | Why a maker picks it over every other enemy in the game          |
// |-----------------------|-------------------------------------------------------|--------|---------------------------------|------------------------------------------------------------------|
// | Relay Four        *   | 4 runners lap a route; the baton is tossed forward    | normal | escort / patrol (moving weak    | the weak point MOVES between bodies on a timetable: only the      |
// |                       | to the next runner every leg                           |        | point)                          | baton holder hurts and can be stomped                            |
// | Rally Serve-Bot   *   | fires foam balls down a lane by a pattern string       | large  | projectile lobber -> bridge     | its shots are the stepping stones: hop across a gap on the volley |
// | Crowd Wave        *   | a row of fans stands up in a travelling wave           | large  | moving staircase (structural)   | terrain that travels: ride the crest of a wave of fans upward     |
// | Hammer Spinner    *   | spins a chain hammer (sweep), then throws it to a mark | giant  | area denial + platform maker    | its attack builds a ledge: the thrown hammer sticks as a block    |
// | Shuttle Rally     *   | two players volley a giant shuttle on a high arc       | large  | ferry over walls                | a ride on a parabola; stomp a player and the ferry stops there   |
// | Barbell Titan     *   | presses its bar up (a lift), holds, then slams it      | giant  | lift that turns crusher         | one object is the elevator AND the hazard: jump off before slam  |
// | Pin Pack          *   | ten pins hop forward in a triangle on the beat         | tiny   | swarm (chain reaction)          | one good hit topples the lot like a bowling strike               |
// | Mascot Balloon    *   | parade balloon floats its route high up                | giant  | platform you ride, you set its  | stomp it to let air out and sink; it reinflates and lifts you    |
// |                       |                                                        |        | height (structural)             |                                                                  |
// | Scrum Pack        *   | a five-body scrum shoves along its lane and back       | giant  | pusher (no damage)              | pushes you AND balls / crates: herd props, get shoved off ledges |
// | Photo-Finish      *   | waits in blocks; your start-line crossing fires the    | normal | racer                           | you defeat it by beating it to the finish tape, not by hitting   |
// |   Sprinter            | pistol, then a fixed-pace sprint down its lane         |        |                                 |                                                                  |
// | Free-Kick Wall        | a row of defenders that JUMP WHEN YOU JUMP (0.25 s)    | normal | reactive gate                   | bait a jump, then run under their feet; tire them to stomp them  |
// | Heckler               | sits in the stands, boos (drains Hype), pelts popcorn  | tiny   | Hype debuffer -> convertible    | attacks your Hype, not your hearts; at 3 Hype stars it turns fan  |
// | Tag-Team Grapplers    | one brawls in the ring, the partner heals on the apron | large  | duo brawler (tag swap)          | knock the active one into its partner to stun both               |
// | Goalie Glove (W2)     | slides side to side, catches balls                     | large  | gap guard (catcher)             |                                                                  |
// | Linebacker Lug (W2)   | crouch, then a straight tackle                          | normal | charger                         |                                                                  |
// | Dodge Baller (W2)     | lobs dodgeballs, backs off                              | normal | kiting lobber                   |                                                                  |
// | Puck Pup (W2)         | zig-zag belly slide                                     | tiny   | chaser                          |                                                                  |
// | Referee Whistle (W2)  | homing whistle notes                                    | normal | homing shooter                  |                                                                  |
// | Tennis Turret (W2)    | bursts of 3 serves, return them to break it             | normal | turret (return-to-break)        |                                                                  |
// | Sumo Bumper (W2)      | belly bump knockback                                    | large  | knockback bruiser               |                                                                  |
// | Hurdle Hopper (W2)    | leaps and rolls hurdles                                 | normal | rolling-hazard maker            |                                                                  |
// | Shuttle Birdie (W2)   | circles, dive-bombs                                     | tiny   | air diver                       |                                                                  |
// | Mascot Mob (W2)       | dance then hop rush, splits in two                      | normal | splitter                        |                                                                  |
// | Cheer Pyramid (W2)    | stacked tiers toss confetti bombs                       | large  | tiered turret                   |                                                                  |
// | Rink Buffer Brute(W2) | plows back and forth on ice                              | giant  | ice plow                        |                                                                  |
// | Ping-Pong Paddle (W2) | hovering volleyer, hit its ball back                    | normal | reflect-to-hurt                 |                                                                  |
// | Rival Striker (W2)    | plays ball: shoots into its team's goal                 | normal | ball thief / scorer             |                                                                  |
// (* = clockwork. Bosses: Coach Klaxon and The Unbeaten Mascot (mini-bosses), The Grand Champion and Maestro Riposte (bosses).)
import * as THREE from 'three';
import { Clockwork, ClockworkRig, routePath } from '../../parts/enemies_more.js';
import { EnemyBase, fwd, yawOf } from '../../parts/enemies_base.js';
import { box as boxCollider } from '../../collision/shapes.js';
import { C, F } from './models.js';
import { hype } from './hype.js';

const TAU = Math.PI * 2;
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; };
const smooth = (t) => t * t * (3 - 2 * t);
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };
const near = (p, x, y, z, r, h = 1.7) => p && p.pos && !p.dead && Math.hypot(p.pos.x - x, p.pos.z - z) < r + (p.radius ?? 0.4) && y > p.pos.y - 0.4 && y < p.pos.y + h;
const LOC = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const hnd = (e, i) => { const d = e.colliderDescs?.[i]; return e.colliders?.find?.((c) => c && c.desc === d) || e.colliders?.[i] || null; };
const hypeAdd = (ctx, n, why) => { try { hype(ctx)?.add?.(n, why); } catch (e) {} };

// ------------------------------------------------------------------ props + def factory (same contract as the shared clockwork kit)
const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const CS = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const TOUCH = { S: 'Stomp it.', B: 'Bouncy: stomping springs you up.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Plain hits bounce off: only a blast or a power star breaks it.', R: 'Beat it in a race.', N: 'Harmless: it shoves.' };
const ROUTE = (len = 12) => ({ shape: CS('Route', ['line', 'loop', 'circle', 'track'], 'loop', 'Line: straight ahead. Loop: a rectangle around the part. Circle: around the part. Track: a named Path Track'),
  length: CN('Line length (m)', len, 1, 120, 0.5), width: CN('Loop width (m)', 12, 1, 120, 0.5), depth: CN('Loop depth (m)', 8, 1, 120, 0.5), radius: CN('Circle radius (m)', 6, 0.5, 60, 0.25), track: CT('Track name', '', 'Name of a Path Track part (Route = Track)') });
function common(o) {
  const p = { phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1)'), warn: CN('Warning time (s)', 0.5, 0, 1.5, 0.05, 'How long it flashes before each change') };
  if (!o.noSync) { p.sync = CS('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level music'); p.beats = CN('Beats per cycle', 4, 1, 32, 1); }
  if (!o.structural) { p.respawn = CS('Comes back', ['never', 'seconds'], 'never'); p.respawnTime = CN('Respawn after (s)', 5, 1, 60, 1); p.combat = { type: 'bool', label: 'Weapons defeat it', default: !!o.weaponsDefault }; }
  if (o.bounce != null) p.bounce = CN('Bounce height (m)', o.bounce, 1, 14, 0.5);
  return p;
}
// structural pieces are not beaten by plain hits, but a blast or a power star still wrecks them (nothing is indestructible)
const BLAST = (hit) => hit?.kind === 'explosion' || hit?.kind === 'star';
const cw = (o) => {
  const d = { category: 'enemies', scaleMode: 'none', hidden: false, clockwork: !o.reactive, tier: o.tier ?? 1, franchise: 'champ', w4: true,
    emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'], ...o,
    description: o.description + ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') + (o.reactive ? '' : ' Same every attempt.'),
    tags: ['champ', 'sports', o.reactive ? 'reactive' : 'clockwork', 'obstacle course', 'course', o.sizeClass, o.role, ...(o.structural ? ['structural'] : []), ...(o.tags || [])],
    props: { ...(o.props || {}), ...(o.reactive ? {} : common(o)) } };
  delete d.weaponsDefault; delete d.reactive; delete d.noSync; return d;
};
const member = (o) => ({ category: 'enemies', hidden: true, scaleMode: 'none', franchise: 'champ', clockwork: true, tags: ['champ', 'member'], props: {}, ...o });
function gLine(pts, color = 0x7fd3ff, closed = false) { const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false })); }
const fwdLine = (len, color = 0x7fd3ff) => gLine([[0, 0.1, 0], [0, 0.1, len]], color);
function gRoute(part, color = 0x7fd3ff) { const pp = part.props || {}, sh = pp.shape || 'loop'; if (sh === 'circle') { const R = num(pp.radius, 6), pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * R, 0.1, -Math.cos(a) * R]); } return gLine(pts, color); } if (sh === 'line' || sh === 'track') return fwdLine(num(pp.length, 12), color); const w = num(pp.width, 12) / 2, d = num(pp.depth, 8) / 2; return gLine([[-w, 0.1, -d], [-w, 0.1, d], [w, 0.1, d], [w, 0.1, -d]], color, true); }

// ------------------------------------------------------------------ models: chunky foam athletes
export function jock(kit, h, jersey, trim, o = {}) {
  const f = F(kit); const g = kit.group(), w = h * 0.36;
  for (const sx of [-1, 1]) { const l = kit.cyl(w * 0.16, w * 0.15, h * 0.3, o.skin ?? C.skin, 8); l.position.set(sx * w * 0.28, 0.06, 0); g.add(l); const s = kit.roundedBox(w * 0.36, h * 0.07, w * 0.55, 0.03, o.shoe ?? C.black); s.position.set(sx * w * 0.28, 0, w * 0.08); g.add(s); }
  const sh = kit.roundedBox(w * 0.95, h * 0.12, w * 0.65, 0.05, o.shorts ?? C.navy); sh.position.y = h * 0.3; g.add(sh);
  const b = kit.roundedBox(w, h * 0.34, w * 0.7, w * 0.2, jersey); b.position.y = h * 0.38; g.add(b);
  const st = kit.box(w * 1.01, h * 0.05, w * 0.71, trim); st.position.y = h * 0.58; g.add(st);
  const arms = named(kit.group(), 'arms'); arms.position.y = h * 0.68; g.add(arms);
  for (const sx of [-1, 1]) { const a = kit.cyl(w * 0.12, w * 0.12, h * 0.3, o.skin ?? C.skin, 8); a.geometry.translate(0, -h * 0.3, 0); a.position.x = sx * w * 0.62; a.rotation.z = sx * 0.2; a.name = sx < 0 ? 'armL' : 'armR'; arms.add(a); }
  const head = named(kit.group(), 'head'); head.position.y = h * 0.74; g.add(head);
  head.add(kit.sphere(h * 0.13, o.skin ?? C.skin)); const e = f.eyes(o.eyes ?? 'angry'); e.scale.setScalar(h * 0.21); e.position.set(0, h * 0.14, h * 0.11); head.add(e);
  if (o.cap) { const c = kit.sphere(h * 0.135, o.cap); c.scale.set(1, 0.6, 1); c.position.y = h * 0.11; head.add(c); }
  if (o.band) { const c = kit.cyl(h * 0.135, h * 0.135, h * 0.04, o.band, 12); c.position.y = h * 0.18; head.add(c); }
  return g;
}
const rigOf = (kit, h, inner) => { const r = F(kit).rigBase(h); r.inner.add(inner); return r.root; };
const glowM = (kit, c, i = 0.9) => kit.mat(c, { emissive: c, emissiveIntensity: i });
function decalRing(kit, r, color, opacity = 0.5, inner = 0.8) { const m = new THREE.Mesh(new THREE.RingGeometry(r * inner, r, 28).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false })); m.renderOrder = 2; m.castShadow = false; return m; }

// =====================================================================================================================
// 1. Relay Four: four runners on a loop; only the baton holder hurts and can be stomped; the baton is tossed forward every leg
// =====================================================================================================================
class RelayFour extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); this.speed = clamp(num(this.props.speed, 4), 0.5, 20); }
  spawnAll() {
    this.path = routePath(this.ctx, this.part, this.pos, this.yaw); this.L = Math.max(2, this.path.length); this.leg = this.L / 4 / this.speed;
    for (let i = 0; i < 4; i++) { const p = this.path.at(this.sOf(0, i), _a); const e = this.spawnMember('champ_relay_runner', p, this.yaw, { slot: i }); if (e) e.slot = i; }
  }
  now() { return this.clock.now() + this.phase * this.leg * 4; }
  sOf(T, i) { return cmod(T * this.speed + (i * this.L) / 4, this.L); }
  holder(T) { // the runner holding the baton (skips fallen runners)
    const live = this.live(); if (!live.length) return null; let j = cmod(Math.floor(T / this.leg), 4);
    for (let k = 0; k < 4; k++) { const m = live.find((e) => e.slot === (j + k) % 4); if (m) return m; } return null;
  }
}
class RelayRunner extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.5 }); this.baton = this.object3D.getObjectByName('baton'); this.stompable = true; }
  cycleLen() { return this.ctrl ? this.ctrl.leg * 4 : 4; }
  clockNow() { return this.ctrl ? this.ctrl.now() : this.clock.now(); }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c?.path) return; const s = c.sOf(T, this.slot), p = c.path.at(s, _a), t = c.path.tangentAt(s, _b);
    this.place(p.x, (this.groundY(p.x, p.z, p.y) ?? p.y) + Math.abs(Math.sin(T * 9 + this.slot)) * 0.08, p.z, yawOf(t.x, t.z), dt, { turnRate: 12 });
    const h = c.holder(T) === this; this.hot = h; this.contactDamage = h ? 1 : 0; if (this.baton) this.baton.visible = h; this.glow = h ? 0.35 + 0.25 * Math.sin(T * 10) : 0;
    const legT = cmod(T, c.leg); this.telegraph(h && legT > c.leg - this.warnT ? 1 : 0);
  }
  onStomp(player, ctx) { if (!this.hot) { this.springStomp(2.6); return; } hypeAdd(this.ctx, 8, 'Baton snatched'); return super.onStomp(player, ctx); }
  onTouch(player) { if (this.hot) this.hurtPlayer(1, 1.2); else this.gentlePush(player, 3); }
  onHit(hit, ctx) { if (!this.hot && hit?.kind !== 'star') { this.sfx('clang', { pitch: 1.4 }); return false; } return super.onHit(hit, ctx); }
  animate() { const a = this.object3D.getObjectByName('arms'); if (a) a.rotation.x = Math.sin(this.t * 14) * 0.5; }
}
function runnerMesh(part, kit) { const j = jock(kit, 1.5, C.track, C.gold, { band: C.gold, eyes: 'happy' }); const b = named(kit.cyl(0.06, 0.06, 0.45, glowM(kit, C.gold), 8), 'baton'); b.rotation.x = Math.PI / 2; b.position.set(0.32, 0.78, 0.2); j.add(b); return rigOf(kit, 1.5, j); }

// =====================================================================================================================
// 2. Rally Serve-Bot: a ball machine firing big foam balls down its lane by pattern; the balls are springy stepping stones
// =====================================================================================================================
class ServeBot extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx); const pp = this.props; this.every = clamp(num(pp.every, 1.2), 0.3, 10); this.range = clamp(num(pp.range, 12), 3, 60); this.flight = clamp(num(pp.flight, 2.4), 0.6, 8); this.apex = clamp(num(pp.apex, 2.2), 0.4, 12); this.pat = String(pp.pattern || 'x').replace(/[^x.]/gi, '').toLowerCase() || 'x'; this.hp = 1; }
  spawnAll() { const n = Math.ceil((this.flight + 0.6) / this.every) + 1; this.N = n; for (let i = 0; i < n; i++) { const e = this.spawnMember('champ_serve_ball', this.pos, this.yaw, {}); if (e) e.slot = i; } this.head = this.object3D.getObjectByName('head'); }
  now() { return this.clock.now() + this.phase * this.every; }
  // the shot a ball slot carries now: shot k = floor(T / every) - ((k0 - slot) mod N)
  shotOf(T, slot) { const k0 = Math.floor(T / this.every); const k = k0 - cmod(k0 - slot, this.N); const fire = this.pat[cmod(k, this.pat.length)] === 'x'; return { k, age: T - k * this.every, fire }; }
  tick() { if (this.head) this.head.rotation.x = -0.4 * smooth(clamp(1 - cmod(this.now(), this.every) / 0.35, 0, 1)); }
}
class ServeBall extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.1, bounce: 3.5 }); this.unkillable = true; this.noContact = false; }
  cycleLen() { return this.ctrl ? this.ctrl.every * this.ctrl.N : 1; }
  clockNow() { return this.ctrl ? this.ctrl.now() : 0; }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c) return; const s = c.shotOf(T, this.slot); const q = s.age / c.flight; const show = s.fire && s.age >= 0 && q <= 1.15;
    this.object3D.visible = show; this.noContact = !show; hnd(this, 0) && (hnd(this, 0).enabled = show);
    const f = fwd(c.yaw, _a), d = c.range * Math.min(1, q) + Math.max(0, q - 1) * c.range * 0.3, y = c.pos.y + 1.1 + 4 * c.apex * Math.min(q, 1) * (1 - Math.min(q, 1)) - (q > 1 ? (q - 1) * 6 : 0);
    this.place(c.pos.x + f.x * d, show ? y : c.pos.y - 50, c.pos.z + f.z * d, c.yaw, dt, { air: true, snap: s.age < 0.03 });
    if (show && s.age < 0.05 && this._fired !== s.k) { this._fired = s.k; this.sfx('kick', { pitch: 1.6, volume: 0.4 }); }
    this.rig.spin.rotation.x += dt * 6;
  }
  onStomp() { this.springStomp(this.bounceH); hypeAdd(this.ctx, 3, 'Ball hop'); }
  onTouch(player) { this.hurtPlayer(1, 1.4); }
}
function serveBotMesh(part, kit) {
  const g = kit.group(); g.add(kit.roundedBox(1.6, 1.0, 1.6, 0.2, C.foam)); const hd = named(kit.group(), 'head'); hd.position.y = 1.0; g.add(hd);
  const barrel = kit.cyl(0.42, 0.5, 1.2, C.chalk, 16); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.45, 0.3); hd.add(barrel);
  const hop = kit.cyl(0.6, 0.35, 0.6, C.track, 14); hop.position.set(0, 0.6, -0.4); hd.add(hop);
  for (let i = 0; i < 3; i++) { const b = kit.sphere(0.18, C.lime); b.position.set(-0.2 + i * 0.2, 1.05, -0.4); hd.add(b); }
  for (const sx of [-1, 1]) { const w = kit.cyl(0.3, 0.3, 0.2, C.black, 12); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.85, 0, 0); g.add(w); }
  const e = F(kit).eyes('angry'); e.scale.setScalar(0.5); e.position.set(0, 0.6, 0.82); g.add(e); return g;
}
function serveBallMesh(part, kit) { const r = F(kit).rigBase(1.1); const b = kit.sphere(0.55, C.lime); b.position.y = -0.55; r.spin.add(b); const s = kit.torus(0.55, 0.04, C.chalk); s.rotation.y = Math.PI / 2; s.position.y = -0.59; r.spin.add(s); return r.root; }

// =====================================================================================================================
// 3. Crowd Wave: a row of seated fans; a wave travels along the row and standing fans are 1 m higher blocks (structural)
// =====================================================================================================================
class CrowdWave extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.5 }); const pp = this.props; this.n = clamp(Math.round(num(pp.count, 8)), 2, 16); this.gap = clamp(num(pp.spacing, 1.2), 0.8, 4); this.v = clamp(num(pp.waveSpeed, 4), 0.5, 20); this.rise = clamp(num(pp.rise, 1.1), 0.3, 3); this.width = clamp(num(pp.width, 2), 1, 5); this.unkillable = true; this.noContact = true; this.fans = [...Array(this.n)].map((_, i) => this.object3D.getObjectByName('fan' + i)); }
  cycleLen() { return this.period((this.n * this.gap + 4 * this.gap) / this.v); }
  clockStep(T, dt) {
    const L = this._cycleLen, crest = (cmod(T, L) / L * (this.n + 4) - 2) * this.gap; // crest position along the row (+X)
    for (let i = 0; i < this.n; i++) {
      const d = Math.abs(i * this.gap - crest), u = d < this.gap * 1.6 ? smooth(1 - d / (this.gap * 1.6)) : 0; const y = 0.45 + u * this.rise;
      const h = hnd(this, i); if (h) { h.desc.offset[1] = y - 0.45; } const m = this.fans[i]; if (m) { m.position.y = u * this.rise; const a = m.getObjectByName('arms'); if (a) a.rotation.x = -u * 2.6; }
    }
    if (!this._placed) this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { snap: true });
  }
  onStomp() { this.springStomp(1.5); } onTouch() {} onHit(hit, ctx) { return BLAST(hit) ? super.onHit({ ...hit, kind: 'star', damage: 99 }, ctx) : false; }
}
function waveMesh(part, kit) {
  const n = clamp(Math.round(num(part?.props?.count, 8)), 2, 16), gap = clamp(num(part?.props?.spacing, 1.2), 0.8, 4), w = clamp(num(part?.props?.width, 2), 1, 5); const g = kit.group();
  const cols = [C.track, C.foam, C.gold, C.teal, C.pink, C.purple];
  for (let i = 0; i < n; i++) { const seat = kit.roundedBox(gap * 0.94, 0.45, w, 0.08, C.navy); seat.position.x = i * gap; g.add(seat); const fan = named(kit.group(), 'fan' + i); fan.position.x = i * gap; const j = jock(kit, 1.0, cols[i % cols.length], C.chalk, { eyes: 'happy' }); j.position.set(0, 0.45, 0); fan.add(j); const top = kit.roundedBox(gap * 0.9, 0.12, w * 0.9, 0.04, cols[i % cols.length]); top.position.y = 1.35; fan.add(top); g.add(fan); }
  return g;
}

// =====================================================================================================================
// 4. Hammer Spinner: spins a chain hammer around (a sweeping hazard), then hurls it to a landing mark where it sticks as a block
// =====================================================================================================================
class HammerSpinner extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 2.6 }); const pp = this.props; this.R = clamp(num(pp.reach, 3.2), 1.5, 8); this.spins = clamp(Math.round(num(pp.spins, 3)), 1, 8); this.w = clamp(num(pp.spinRate, 1.1), 0.3, 3); this.dist = clamp(num(pp.distance, 9), 3, 30); this.stay = clamp(num(pp.stay, 3), 0.5, 20); this.hp = 2; this.hammer = this.object3D.getObjectByName('hammer'); this.body0 = this.object3D.getObjectByName('spinBody'); this.mark = null; }
  cycleLen() { return this.period(this.spins / this.w + 0.9 + this.stay + 1.0); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / (this.spins / this.w + 0.9 + this.stay + 1.0), c = cmod(T, L), tS = this.spins / this.w * k, tF = 0.9 * k, tH = this.stay * k;
    if (!this._placed) this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { snap: true });
    const f = fwd(this.homeYaw, _a); let hx, hy, hz, phase;
    if (c < tS) { phase = 'spin'; const a = (c / tS) * this.spins * TAU; const [ox, oz] = LOC(this.homeYaw, Math.sin(a) * this.R, Math.cos(a) * this.R); hx = this.pos.x + ox; hz = this.pos.z + oz; hy = this.pos.y + 1.0; if (this.body0) this.body0.rotation.y = a; }
    else if (c < tS + tF) { phase = 'fly'; const q = (c - tS) / tF; const d = this.R + (this.dist - this.R) * q; hx = this.pos.x + f.x * d; hz = this.pos.z + f.z * d; hy = this.pos.y + 1.0 + 3 * q * (1 - q) * 2 - q * 1.0; if (this.body0) this.body0.rotation.y = 0; }
    else if (c < tS + tF + tH) { phase = 'stuck'; hx = this.pos.x + f.x * this.dist; hz = this.pos.z + f.z * this.dist; hy = this.pos.y; }
    else { phase = 'reel'; const q = (c - tS - tF - tH) / (L - tS - tF - tH); const d = this.dist + (this.R - this.dist) * smooth(q); hx = this.pos.x + f.x * d; hz = this.pos.z + f.z * d; hy = this.pos.y + 0.2; }
    if (phase !== this.ph) { this.ph = phase; if (phase === 'stuck') { this.sfx('pound', { pitch: 0.7 }); this.fx('dust', _b.set(hx, hy, hz), { count: 10 }); } if (phase === 'fly') this.sfx('whoosh', { pitch: 0.6 }); }
    this.hpos = _b.set(hx, hy, hz).clone();
    // the landed hammer is a block (collider in part space)
    const h = hnd(this, 0); if (h) { h.enabled = phase === 'stuck'; h.desc.offset[0] = 0; h.desc.offset[2] = this.dist; }
    if (this.hammer) { this.hammer.position.set(...this.toLocalXZ(hx, hy, hz)); }
    const pl = this.ctx.player; if ((phase === 'spin' || phase === 'fly') && near(pl, hx, hy, hz, 0.75, 1.6)) this.hurtPlayer(1, 1.6, _a.set(hx, hy, hz));
    this.dizzy = phase === 'stuck' || phase === 'reel'; this.stompable = this.dizzy; this.contactDamage = this.dizzy ? 0 : 1;
    this.telegraph(phase === 'spin' && c > tS - this.warnT ? 1 : 0);
    if (this.rig.dizzy) this.rig.dizzy.visible = this.dizzy;
  }
  toLocalXZ(x, y, z) { const dx = x - this.pos.x, dz = z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); return [dx * c + dz * s, y - this.pos.y, -dx * s + dz * c]; }
  onStomp(player, ctx) { if (!this.dizzy) { this.clangStomp(3); return; } return super.onStomp(player, ctx); }
  onTouch(player) { if (this.dizzy) this.gentlePush(player, 3); else this.hurtPlayer(1, 1.4); }
}
function hammerMesh(part, kit) {
  const r = F(kit).rigBase(2.6); const sb = named(kit.group(), 'spinBody'); sb.add(jock(kit, 2.6, C.purple, C.gold, { band: C.gold })); r.inner.add(sb);
  const hm = named(kit.group(), 'hammer'); hm.add(kit.roundedBox(1.1, 0.9, 1.1, 0.25, 0x4a4f5a)); const cap = kit.roundedBox(1.12, 0.15, 1.12, 0.05, C.gold); cap.position.y = 0.75; hm.add(cap); hm.position.set(0, 1.0, 3.2); r.inner.add(hm);
  const ring = decalRing(kit, 3.2, C.track, 0.35, 0.9); ring.position.y = 0.03; r.inner.add(ring);
  const x = decalRing(kit, 0.8, C.gold, 0.6, 0.6); x.position.set(0, 0.03, num(part?.props?.distance, 9)); r.inner.add(x);
  r.dizzy = r.dizzy || null; return r.root;
}

// =====================================================================================================================
// 5. Shuttle Rally: two players volley a giant shuttlecock back and forth on a high arc; the shuttle is a ride; stomp a player
//    and the shuttle stops at that end
// =====================================================================================================================
class ShuttleRally extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.dist = clamp(num(pp.distance, 12), 4, 40); this.apex = clamp(num(pp.apex, 5), 1, 20); this.flight = clamp(num(pp.flight, 2.6), 0.8, 10); this.hold = clamp(num(pp.hold, 1.2), 0.2, 6); }
  spawnAll() { const f = fwd(this.yaw, _a); this.players = [0, 1].map((i) => { const p = _b.copy(this.pos).addScaledVector(f, i ? this.dist + 1.2 : -1.2); const e = this.spawnMember('champ_rally_player', p, this.yaw + (i ? Math.PI : 0), {}); if (e) e.slot = i; return e; }); this.cock = this.spawnMember('champ_rally_shuttle', this.pos, this.yaw, {}); }
  now() { return this.clock.now() + this.phase * 2 * (this.flight + this.hold); }
  shuttle(T) { // s 0..1 along the court and the height
    const leg = this.flight + this.hold, c = cmod(T, 2 * leg), out = c < leg, q = clamp((c % leg) / this.flight, 0, 1), s = out ? q : 1 - q;
    const alive = (i) => this.players[i] && !this.players[i].dead && this.players[i].alive !== false;
    if (!alive(0) || !alive(1)) { const end = !alive(1) ? 1 : 0; return { s: end, y: 0, stopped: true }; }
    return { s: smooth(s) * 0.15 + s * 0.85, y: 4 * this.apex * q * (1 - q) + 1.4, stopped: false, hitting: (c % leg) > this.flight - 0.25 };
  }
}
class RallyPlayer extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.7 }); this.racket = this.object3D.getObjectByName('armR'); }
  cycleLen() { return 2; } clockNow() { return this.ctrl ? this.ctrl.now() : 0; }
  clockStep(T, dt) { if (!this._placed) this.place(this.pos.x, this.groundY(this.pos.x, this.pos.z, this.pos.y) ?? this.pos.y, this.pos.z, this.yaw, dt, { snap: true }); const sh = this.ctrl?.shuttle(T); const hitMe = sh && !sh.stopped && ((sh.s > 0.9 && this.slot === 1) || (sh.s < 0.1 && this.slot === 0)); if (this.racket) this.racket.rotation.x = hitMe ? -2.2 : -0.3; }
  onDeath() { this.sfx('whistle'); }
}
class RallyShuttle extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.2 }); this.unkillable = true; this.contactDamage = 0; }
  cycleLen() { return 2; } clockNow() { return this.ctrl ? this.ctrl.now() : 0; }
  clockStep(T, dt) { const c = this.ctrl; if (!c) return; const sh = c.shuttle(T), f = fwd(c.yaw, _a); const x = c.pos.x + f.x * sh.s * c.dist, z = c.pos.z + f.z * sh.s * c.dist; const gy = this.groundY(x, z, c.pos.y + 1) ?? c.pos.y; this.place(x, sh.stopped ? gy : c.pos.y + sh.y, z, c.yaw + (sh.s > 0.5 ? Math.PI : 0) * 0, dt, { air: !sh.stopped }); this.rig.spin.rotation.z = sh.stopped ? 0 : Math.sin(T * 3) * 0.15; }
  onStomp() { this.clangStomp(1.2); } onTouch(player) { this.gentlePush(player, 2); } onHit() { return false; }
}
function rallyPlayerMesh(part, kit) { const j = jock(kit, 1.7, C.chalk, C.lime, { cap: C.lime }); const arm = j.getObjectByName('armR'); if (arm) { const rk = kit.torus(0.22, 0.03, C.track); rk.position.set(0, -0.72, 0); arm.add(rk); } return rigOf(kit, 1.7, j); }
function shuttleMesh(part, kit) { const r = F(kit).rigBase(1.2); const s = r.spin; const cork = kit.sphere(0.6, C.chalk); cork.position.y = -0.6; s.add(cork); const top = kit.cyl(0.95, 0.95, 0.12, C.chalk, 20); top.position.y = 0.45; s.add(top); const band = kit.cyl(0.62, 0.62, 0.15, C.track, 18); band.position.y = -0.05; s.add(band); for (let i = 0; i < 10; i++) { const fth = kit.box(0.08, 0.7, 0.3, 0xf4f4f4); const a = (i / 10) * TAU; fth.position.set(Math.sin(a) * 0.75, 0.05, Math.cos(a) * 0.75); fth.rotation.y = a; fth.rotation.x = 0.35; s.add(fth); } return r.root; }

// =====================================================================================================================
// 6. Barbell Titan: presses its bar from the floor to overhead (a lift), holds it, then slams it down (a crusher)
// =====================================================================================================================
class BarbellTitan extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 3.4, bounce: 4 }); const pp = this.props; this.up = clamp(num(pp.liftTime, 2.4), 0.5, 10); this.hold = clamp(num(pp.hold, 2.5), 0.3, 15); this.rest = clamp(num(pp.rest, 2), 0.3, 15); this.topY = clamp(num(pp.height, 3.6), 1.5, 8); this.bar = this.object3D.getObjectByName('bar'); this.hp = 3; }
  cycleLen() { return this.period(this.up + this.hold + 0.35 + this.rest); }
  clockStep(T, dt) {
    if (!this._placed) this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { snap: true });
    const L = this._cycleLen, k = L / (this.up + this.hold + 0.35 + this.rest), c = cmod(T, L), tu = this.up * k, th = this.hold * k, ts = 0.35 * k; let y;
    if (c < tu) y = 0.35 + (this.topY - 0.35) * smooth(c / tu); else if (c < tu + th) y = this.topY; else if (c < tu + th + ts) y = this.topY - (this.topY - 0.35) * ((c - tu - th) / ts) ** 2; else y = 0.35;
    const slamming = c >= tu + th && c < tu + th + ts; if (slamming && !this._sl) { this._sl = true; } if (!slamming && this._sl && c >= tu + th + ts) { this._sl = false; this.slam(); }
    if (this.bar) this.bar.position.y = y; const h = hnd(this, 0); if (h) h.desc.offset[1] = y - 0.15;
    this.telegraph(c > tu + th - this.warnT && c < tu + th ? 1 : 0); this.overhead = c >= tu * 0.9 && c < tu + th;
    if (slamming) {
      // A high bar is still safe to run underneath. Only its swept face can crush.
      const under = actor => {
        const [x, feet, z] = this.local(actor.pos);
        return Math.abs(x) < 2.6 && Math.abs(z - 0.9) < 0.6 && feet > -0.3 &&
          feet < y && feet + (actor.height ?? actor.body?.height ?? 1.6) >= y - 0.15;
      };
      this.crushFoes(4, under);
      if (this.ctx.player && under(this.ctx.player)) this.crushHero();
    }
  }
  local(p) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); return [dx * c + dz * s, p.y - this.pos.y, -dx * s + dz * c]; }
  slam() { this.sfx('pound', { pitch: 0.5, volume: 0.8 }); this.fx('dust', this.pos, { count: 14 }); try { this.ctx.camera?.shake?.(0.1, 160); } catch (e) {} }
  onStomp(player, ctx) { if (!this.overhead) { this.clangStomp(2.5); return; } this.sfx('bonk'); return super.onStomp(player, ctx); } // only reachable from the bar at the top
  onTouch(player) { this.gentlePush(player, 3); }
}
function barbellMesh(part, kit) {
  const r = F(kit).rigBase(3.4); r.inner.add(jock(kit, 3.2, C.track, C.chalk, { band: C.chalk })); const bar = named(kit.group(), 'bar'); bar.position.set(0, 0.35, 0.9);
  const rod = kit.cyl(0.07, 0.07, 5.4, C.silver, 10); rod.geometry.translate(0, -2.7, 0); rod.rotation.z = Math.PI / 2; bar.add(rod);
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) { const pl = kit.cyl(0.62 - i * 0.12, 0.62 - i * 0.12, 0.18, i ? C.track : C.black, 20); pl.geometry.translate(0, -0.09, 0); pl.rotation.z = Math.PI / 2; pl.position.x = sx * (2.0 + i * 0.2); bar.add(pl); }
  r.inner.add(bar); return r.root;
}

// =====================================================================================================================
// 7. Pin Pack: ten bowling pins hop forward in a triangle on the beat and back; a downed pin topples its neighbours (chain)
// =====================================================================================================================
const PIN_SLOTS = (() => { const s = []; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) s.push([(i - row / 2) * 0.75, row * 0.65]); return s; })();
class PinPack extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); const pp = this.props; this.step = clamp(num(pp.step, 1.2), 0.3, 4); this.steps = clamp(Math.round(num(pp.steps, 6)), 1, 30); this.beat = clamp(num(pp.beat, 0.6), 0.2, 4); this.down = 0; }
  spawnAll() { PIN_SLOTS.forEach((s, i) => { const e = this.spawnMember('champ_pin_soldier', this.pos, this.yaw, {}); if (e) { e.slot = i; e.sx = s[0]; e.sz = -s[1]; } }); }
  now() { return this.clock.now() + this.phase * this.beat * this.steps * 2; }
  offset(T) { const n = Math.floor(T / this.beat), u = cmod(T, this.beat) / this.beat, k = cmod(n, this.steps * 2); const a = k < this.steps ? k : this.steps * 2 - k, b = k < this.steps ? k + 1 : this.steps * 2 - k - 1; return { z: (a + (b - a) * smooth(clamp(u * 1.6, 0, 1))) * this.step, hop: Math.sin(clamp(u * 1.6, 0, 1) * Math.PI) * 0.35, dir: k < this.steps ? 1 : -1 }; }
  topple(from, dirX, dirZ) { // chain reaction: neighbours in the fall direction go down after a beat of a domino delay
    for (const m of this.live()) { if (m === from) continue; const dx = m.pos.x - from.pos.x, dz = m.pos.z - from.pos.z, d = Math.hypot(dx, dz); if (d < 1.15 && (dx * dirX + dz * dirZ) / (d || 1) > -0.2) m.fallAt = Math.min(m.fallAt ?? Infinity, (this.ctx.time ?? 0) + 0.12); }
  }
  pinDown() { this.down++; if (this.down === 10) { hypeAdd(this.ctx, 30, 'STRIKE'); try { this.ctx.game?.toast?.('STRIKE!'); } catch (e) {} this.ctx.audio?.play?.('cheer'); } }
}
class PinSoldier extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.24, height: 0.85 }); this.stompable = true; this.diveable = true; }
  cycleLen() { return 1; } clockNow() { return this.ctrl ? this.ctrl.now() : 0; }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c) return; if (this.fallAt != null && (this.ctx.time ?? 0) >= this.fallAt && !this.dying) { this.fallAt = null; this.onHit({ kind: 'crush', damage: 9, dir: fwd(c.yaw, _a).clone() }, this.ctx); return; }
    const o = c.offset(T); const [ox, oz] = LOC(c.yaw, this.sx, this.sz + o.z); const x = c.pos.x + ox, z = c.pos.z + oz; this.place(x, (this.groundY(x, z, c.pos.y) ?? c.pos.y) + o.hop, z, c.yaw + (o.dir < 0 ? Math.PI : 0), dt, { turnRate: 8 });
  }
  onDeath() { const c = this.ctrl, p = this.ctx.player; if (!c) return; let dx = this.pos.x - (p?.pos?.x ?? this.pos.x), dz = this.pos.z - (p?.pos?.z ?? this.pos.z - 1); const d = Math.hypot(dx, dz) || 1; c.topple(this, dx / d, dz / d); c.pinDown(); this.sfx('bonk', { pitch: 1.6 }); }
  onTouch(player) { this.hurtPlayer(1, 1); }
}
function pinMesh(part, kit) { const r = F(kit).rigBase(0.85); const b = kit.blob(0.2, C.chalk, undefined, 1, 1.3, 1); r.inner.add(b); const n = kit.cyl(0.08, 0.12, 0.25, C.chalk, 10); n.position.y = 0.45; r.inner.add(n); const h = kit.sphere(0.12, C.chalk); h.position.y = 0.62; r.inner.add(h); for (const y of [0.5, 0.56]) { const s = kit.cyl(0.095, 0.095, 0.03, C.track, 10); s.position.y = y; r.inner.add(s); } const e = F(kit).eyes('angry'); e.scale.setScalar(0.22); e.position.set(0, 0.76, 0.1); r.inner.add(e); return r.root; }

// =====================================================================================================================
// 8. Mascot Balloon: a giant parade balloon floating its route; stomp it to let air out (it sinks), it reinflates and lifts you
// =====================================================================================================================
class MascotBalloon extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.6, height: 2.6, bounce: 2 }); const pp = this.props; this.v = clamp(num(pp.speed, 2), 0.2, 12); this.alt = clamp(num(pp.altitude, 6), 1, 30); this.drop = clamp(num(pp.drop, 4), 0.5, 20); this.low = clamp(num(pp.lowTime, 3), 0.5, 20); this.unkillable = true; this.contactDamage = 0; this.sink = 0; this.sinkT = 0; }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(1, this.path.length); }
  cycleLen() { return this.period((this.path?.closed ? 1 : 2) * this.L / this.v); }
  clockStep(T, dt) {
    const q = cmod(T / this._cycleLen, 1), closed = this.path.closed, s = closed ? q * this.L : (q < 0.5 ? q * 2 : 2 - q * 2) * this.L; const p = this.path.at(s, _a), t = this.path.tangentAt(s, _b);
    if (this.sinkT > 0) { this.sinkT -= dt; this.sink = Math.min(1, this.sink + dt / 0.6); } else this.sink = Math.max(0, this.sink - dt / 2.2); // deflate fast, reinflate slow (a lift)
    const y = this.home.y + this.alt - this.drop * smooth(this.sink) + Math.sin(T * 1.3) * 0.15;
    this.place(p.x, y, p.z, yawOf(t.x, t.z), dt, { air: true, turnRate: 2 });
    this.rig.inner.scale.set(1 + this.sink * 0.15, 1 - this.sink * 0.3, 1 + this.sink * 0.15);
  }
  onStomp() { this.bounceUp(this.bounceH); this.sinkT = this.low; this.sfx('whoosh', { pitch: 0.5 }); this.fx('poof', this.center(), { count: 8 }); }
  onTouch(player) { this.gentlePush(player, 2); } onHit(hit, ctx) { return BLAST(hit) ? super.onHit({ ...hit, kind: 'star', damage: 99 }, ctx) : false; }
}
function balloonMesh(part, kit) { const r = F(kit).rigBase(2.6); const body = kit.blob(1.6, C.gold, undefined, 1, 0.8, 1.1); r.inner.add(body); const head = kit.sphere(0.9, C.gold); head.position.set(0, 1.6, 0.6); r.inner.add(head); const e = F(kit).eyes('happy'); e.scale.setScalar(1.2); e.position.set(0, 2.2, 1.4); r.inner.add(e); const beak = kit.cone(0.3, 0.6, C.orange, 8); beak.rotation.x = Math.PI / 2; beak.position.set(0, 2.0, 1.6); r.inner.add(beak); for (const sx of [-1, 1]) { const w = kit.blob(0.6, C.track, undefined, 1.6, 0.4, 0.8); w.position.set(sx * 1.7, 0.9, 0); r.inner.add(w); } const top = kit.cyl(1.4, 1.4, 0.1, C.track, 20); top.position.y = 1.35; r.inner.add(top); for (let i = 0; i < 4; i++) { const rope = kit.cyl(0.02, 0.02, 2.2, C.silver, 4); rope.position.set((i % 2 ? 1 : -1) * 0.8, -2.2, (i < 2 ? 1 : -1) * 0.8); r.inner.add(rope); } return r.root; }

// =====================================================================================================================
// 9. Scrum Pack: a five-body scrum shoving along its lane and back; it pushes you and any ball or crate in front (no damage)
// =====================================================================================================================
class ScrumPack extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.4, height: 1.7, bounce: 3 }); const pp = this.props; this.range = clamp(num(pp.range, 10), 1, 60); this.v = clamp(num(pp.speed, 1.2), 0.2, 6); this.pause = clamp(num(pp.pause, 1.5), 0, 10); this.force = clamp(num(pp.force, 7), 1, 20); this.hp = 3; this.contactDamage = 0; this.stompable = true; }
  cycleLen() { return this.period(2 * (this.range / this.v + this.pause)); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / (2 * (this.range / this.v + this.pause)), c = cmod(T, L), run = (this.range / this.v) * k, pz = this.pause * k; let u, dir;
    if (c < run) { u = c / run; dir = 1; } else if (c < run + pz) { u = 1; dir = 0; } else if (c < 2 * run + pz) { u = 1 - (c - run - pz) / run; dir = -1; } else { u = 0; dir = 0; }
    const f = fwd(this.homeYaw, _a); const x = this.home.x + f.x * this.range * u, z = this.home.z + f.z * this.range * u; this.place(x, this.groundY(x, z, this.pos.y) ?? this.home.y, z, this.homeYaw + (dir < 0 ? Math.PI : 0), dt, { turnRate: 3 });
    this.dir = dir; if (!dir) return;
    // shove props (balls, crates) caught in front of the pack
    const fy = this.homeYaw + (dir < 0 ? Math.PI : 0), fx = Math.sin(fy), fz = Math.cos(fy); const cx = this.pos.x + fx * 1.6, cz = this.pos.z + fz * 1.6;
    let list = []; try { list = this.ctx.world?.entitiesInRadius?.(_b.set(cx, this.pos.y + 0.5, cz), 1.6, (e) => e?.isProp) || []; } catch (e) {}
    for (const e of list) { try { e.impulse?.(_a.set(fx * this.v * 2.2, 0.5, fz * this.v * 2.2), this); } catch (er) {} }
  }
  onTouch(player) { const fy = this.homeYaw + (this.dir < 0 ? Math.PI : 0); const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z, ahead = dx * Math.sin(fy) + dz * Math.cos(fy) > 0; if (player.vel) { const k = ahead && this.dir ? this.force : 3; const d = Math.hypot(dx, dz) || 1; player.vel.x += (ahead && this.dir ? Math.sin(fy) : dx / d) * k * 0.25; player.vel.z += (ahead && this.dir ? Math.cos(fy) : dz / d) * k * 0.25; } }
  onStomp(player, ctx) { this.sfx('bonk', { pitch: 0.8 }); this.fx('star', this.center(), { count: 4 }); return super.onStomp(player, ctx); }
}
function scrumMesh(part, kit) { const r = F(kit).rigBase(1.7); const cols = [C.navy, C.navy, C.track, C.navy, C.navy]; [[-1.1, 0], [1.1, 0], [0, 0.1], [-0.55, -1.0], [0.55, -1.0]].forEach(([x, z], i) => { const j = jock(kit, 1.5, cols[i], C.chalk, { eyes: 'angry', cap: i === 2 ? C.gold : undefined }); j.position.set(x, 0, z); j.rotation.x = 0.55; r.inner.add(j); }); return r.root; }

// =====================================================================================================================
// 10. Photo-Finish Sprinter: waits in its blocks; when you cross its start line the pistol fires and it sprints its lane at a fixed
//     pace. Beat it to the finish tape and it is defeated (it drops its medal); lose and it lifts the tape and walks back.
// =====================================================================================================================
class Sprinter extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6 }); const pp = this.props; this.len = clamp(num(pp.length, 30), 5, 200); this.v = clamp(num(pp.speed, 7.5), 2, 25); this.lane = clamp(num(pp.laneWidth, 6), 1, 30); this.state0 = 'blocks'; this.runT = 0; this.unkillable = true; this.contactDamage = 0; this.tape = null; }
  cycleLen() { return 1; }
  local(p) { const dx = p.x - this.home.x, dz = p.z - this.home.z, c = Math.cos(-this.homeYaw), s = Math.sin(-this.homeYaw); return [dx * c + dz * s, -dx * s + dz * c]; }
  clockStep(T, dt) {
    const pl = this.ctx.player, l = pl && !pl.dead ? this.local(pl.pos) : null; const f = fwd(this.homeYaw, _a);
    if (this.state0 === 'blocks') { if (l && Math.abs(l[0]) < this.lane / 2 && l[1] > 0 && this.prevZ != null && this.prevZ <= 0) { this.state0 = 'race'; this.runT = 0; this.sfx('cannon', { pitch: 2, volume: 0.5 }); try { this.ctx.game?.toast?.('And they\'re off!'); } catch (e) {} } this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { snap: !this._placed }); }
    else if (this.state0 === 'race') {
      this.runT += dt; const d = Math.min(this.len, this.v * Math.max(0, this.runT - 0.2)); this.place(this.home.x + f.x * d, this.home.y, this.home.z + f.z * d, this.homeYaw, dt);
      if (l && l[1] >= this.len && Math.abs(l[0]) < this.lane) { this.state0 = 'lost'; this.unkillable = false; hypeAdd(this.ctx, 20, 'Photo finish'); try { this.ctx.game?.toast?.('PHOTO FINISH: you won!'); } catch (e) {} this.onHit({ kind: 'crush', damage: 99 }, this.ctx); return; }
      if (d >= this.len) { this.state0 = 'won'; this.wonT = 0; this.sfx('whistle'); try { this.ctx.game?.toast?.('Beaten to the tape! Back to the blocks...'); } catch (e) {} }
    } else if (this.state0 === 'won') { this.wonT += dt; const back = clamp((this.wonT - 1.2) / 3, 0, 1), d = this.len * (1 - back); this.place(this.home.x + f.x * d, this.home.y, this.home.z + f.z * d, this.homeYaw + (back > 0 && back < 1 ? Math.PI : 0), dt, { turnRate: 6 }); if (back >= 1) this.state0 = 'blocks'; }
    if (l) this.prevZ = l[1];
  }
  onStomp() { this.clangStomp(2); } onTouch(player) { this.gentlePush(player, 3); }
  onHit(hit, ctx) { if (this.unkillable && !BLAST(hit)) { this.sfx('clang'); return false; } return super.onHit(BLAST(hit) ? { ...hit, kind: 'star' } : hit, ctx); }
  animate() { const a = this.object3D.getObjectByName('arms'); if (a) a.rotation.x = this.state0 === 'race' ? Math.sin(this.t * 16) * 0.9 : 0; }
}
function sprinterMesh(part, kit) { const r = F(kit).rigBase(1.6); r.inner.add(jock(kit, 1.6, C.yellow, C.track, { band: C.track })); const g = kit.group(); g.add(r.root); const blocks = kit.box(0.6, 0.25, 0.5, C.silver); blocks.position.z = -0.4; g.add(blocks); return g; }
// the start line + finish tape live in the editor gizmo (and as two chalk decals placed by the maker's track)

// =====================================================================================================================
// 11. Free-Kick Wall (reactive): a row of defenders that jump when you jump (a quarter second later); bait a jump, then run under
// =====================================================================================================================
class FreeKickWall extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.8, gravity: 0, noAI: true }); this.noPhysics = true; this.gravity = 0; const pp = this.props; this.n = clamp(Math.round(num(pp.count, 4)), 1, 8); this.react = clamp(num(pp.react, 0.25), 0.05, 1); this.jumpH = clamp(num(pp.jumpHeight, 1.9), 0.8, 4); this.range = clamp(num(pp.range, 9), 2, 30); this.tire = clamp(Math.round(num(pp.tire, 3)), 1, 10); this.men = [...Array(this.n)].map((_, i) => ({ i, up: 0, t: -9, alive: true, m: this.object3D.getObjectByName('def' + i) })); this.queue = []; this.jumps = 0; this.restT = 0; this.contactDamage = 0; this.hp = this.n; this.stompable = false; }
  think(dt) {
    const p = this.plr(), now = this.ctx.time ?? this.t;
    if (p) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, ahead = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw), d = Math.hypot(dx, dz); const jumping = !p.grounded && (p.vel?.y ?? 0) > 3; if (jumping && !this._pj && d < this.range && ahead > -1 && this.restT <= 0) this.queue.push(now + this.react); this._pj = jumping; }
    if (this.queue.length && now >= this.queue[0]) { this.queue.shift(); for (const m of this.men) if (m.alive && now - m.t > 0.9) m.t = now; this.jumps++; this.sfx('whoosh', { pitch: 1.4, volume: 0.4 }); if (this.jumps >= this.tire) { this.restT = 2.2; this.jumps = 0; } }
    if (this.restT > 0) this.restT -= dt; this.tired = this.restT > 0 && this.restT < 2.0;
    for (const m of this.men) { const q = (now - m.t) / 0.9; m.up = q >= 0 && q <= 1 ? 4 * q * (1 - q) * this.jumpH : 0; if (m.m) { m.m.position.y = m.up; m.m.visible = m.alive; } const h = hnd(this, m.i); if (h) { h.enabled = m.alive; h.desc.offset[1] = m.up; } }
    if (this.rig.dizzy) this.rig.dizzy.visible = this.tired; this.stompable = this.tired;
  }
  nearest(pos) { let best = null, bd = Infinity; for (const m of this.men) { if (!m.alive) continue; const [x, z] = LOC(this.yaw, (m.i - (this.n - 1) / 2) * 0.9, 0); const d = Math.hypot(pos.x - this.pos.x - x, pos.z - this.pos.z - z); if (d < bd) { bd = d; best = m; } } return best; }
  knock(m) { if (!m) return; m.alive = false; this.hp--; this.sfx('bonk', { pitch: 1.2 }); this.fx('star', this.center(), { count: 4 }); hypeAdd(this.ctx, 6, 'Wall breached'); if (this.men.every((x) => !x.alive)) this.die('poof'); }
  onStomp(player) { if (!this.tired) { this.bounceUp(3); return; } this.bounceUp(5); this.knock(this.nearest(player.pos)); }
  onTouch(player) { const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1; if (player.vel) { player.vel.x += (dx / d) * 1.2; player.vel.z += (dz / d) * 1.2; } }
  onHit(hit) { if (['ball', 'shot', 'pierce', 'crush', 'explosion', 'star', 'pound'].includes(hit?.kind)) { this.knock(this.nearest(hit.pos || hit.from?.pos || this.pos)); return true; } this.sfx('clang'); return false; }
}
function wallMesh(part, kit) { const n = clamp(Math.round(num(part?.props?.count, 4)), 1, 8); const r = F(kit).rigBase(1.8); for (let i = 0; i < n; i++) { const d = named(kit.group(), 'def' + i); d.position.x = (i - (n - 1) / 2) * 0.9; const j = jock(kit, 1.8, C.navy, C.gold, { eyes: 'angry' }); const arms = j.getObjectByName('arms'); if (arms) arms.rotation.x = -0.3; d.add(j); r.inner.add(d); } return r.root; }

// =====================================================================================================================
// 12. Heckler (reactive): boos from the stands (drains Hype while you are near), pelts popcorn; at 3 Hype stars it turns fan
// =====================================================================================================================
class Heckler extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.9, noAI: true }); this.range = clamp(num(this.props.range, 14), 3, 40); this.cd = 2; this.fan = false; this.contactDamage = 0; this.pops = []; }
  think(dt) {
    const H = (() => { try { return hype(this.ctx); } catch (e) { return null; } })(), p = this.plr(); this.stopH(dt);
    if (!p) return; const d = this.toPlayer(_a); this.turnToPlayer(6, dt); if (d > this.range) return;
    if (!this.fan && H && H.stars >= 3) { this.fan = true; this.team = 'player'; this.sfx('cheer', { volume: 0.5 }); this.fx('confetti', this.center(), { count: 20 }); try { this.ctx.game?.toast?.('The Heckler is a fan now!'); } catch (e) {} }
    if (this.fan) { if ((this._cheer = (this._cheer || 0) - dt) <= 0) { this._cheer = 1; H?.add?.(2, 'Fan cheer'); } return; }
    if (H && H.value > 0) H.value = Math.max(0, H.value - 7 * dt); // the boos
    if ((this.cd -= dt) <= 0) { this.cd = 2.6; this.pelt(p); }
  }
  pelt(p) { // a popcorn tub lobbed on a fixed arc at where you stand now (a ground mark shows it)
    const kit = this.ctx.kit; if (!kit) return; const m = kit.cyl(0.18, 0.14, 0.3, C.track, 10); const ring = decalRing(kit, 0.7, C.track, 0.55); ring.position.set(p.pos.x, p.pos.y + 0.05, p.pos.z); this.addFx(m); this.addFx(ring);
    this.pops.push({ m, ring, t: 0, T: 1.1, a: this.center().clone(), b: p.pos.clone() }); this.sfx('boing', { pitch: 1.4, volume: 0.4 });
  }
  update(dt, ctx) { super.update(dt, ctx); for (const q of this.pops) { q.t += dt; const u = Math.min(1, q.t / q.T); q.m.position.lerpVectors(q.a, q.b, u); q.m.position.y += Math.sin(u * Math.PI) * 3; if (u >= 1 && !q.done) { q.done = true; const pl = this.ctx.player; if (pl && !pl.dead && pl.pos.distanceTo(q.b) < 0.9) this.hurtPlayer(1, 1, q.b); this.fx('poof', q.b, { count: 6, color: 0xfff4c8 }); } } this.pops = this.pops.filter((q) => { if (q.t < q.T + 0.1) return true; this.removeFx(q.m); this.removeFx(q.ring); return false; }); }
  onStomp(player, ctx) { if (this.fan) { this.bounceUp(2.5); return; } return super.onStomp(player, ctx); }
  onHit(hit, ctx) { if (this.fan) return false; return super.onHit(hit, ctx); }
  animate() { const a = this.object3D.getObjectByName('arms'); if (a) a.rotation.x = this.fan ? -2.6 + Math.sin(this.t * 10) * 0.3 : -1.2 + Math.sin(this.t * 6) * 0.4; }
  onDeath() { for (const q of this.pops) { this.removeFx(q.m); this.removeFx(q.ring); } this.pops.length = 0; }
}
function hecklerMesh(part, kit) { const j = jock(kit, 0.9, C.purple, C.gold, { cap: C.purple, eyes: 'angry' }); const fing = kit.roundedBox(0.16, 0.45, 0.08, 0.04, C.gold); fing.position.set(0.25, 0.95, 0.05); j.add(fing); return rigOf(kit, 0.9, j); }

// =====================================================================================================================
// 13. Tag-Team Grapplers (reactive pair): one brawls in the ring while the partner heals on the apron; low on health it runs to tag.
//     Knock the active one into its partner and both are stunned.
// =====================================================================================================================
class TagTeam extends ClockworkRig {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group() }); this.ring = clamp(num(this.props.ring, 5), 2, 20); }
  spawnAll() { const [ax, az] = LOC(this.yaw, -this.ring * 0.5 - 1.2, 0), [bx, bz] = LOC(this.yaw, this.ring * 0.5 + 1.2, 0); this.apron = [new THREE.Vector3(this.pos.x + ax, this.pos.y, this.pos.z + az), new THREE.Vector3(this.pos.x + bx, this.pos.y, this.pos.z + bz)]; this.pair = [0, 1].map((i) => { const e = this.spawnMember('champ_grappler', this.apron[i], this.yaw, { tint: i }); if (e) { e.slot = i; e.role = i === 0 ? 'active' : 'apron'; } return e; }); }
  partner(e) { return this.pair.find((x) => x && x !== e && !x.dead) || null; }
}
class Grappler extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 2.2 }); this.hp = 3; this.maxHp = 3; this.role = 'active'; this.stunT = 0; this.healT = 0; this.cd = 1; }
  think(dt) {
    const c = this.ctrl; if (!c) return; const mate = c.partner(this); this.stunT -= dt; if (this.rig.dizzy) this.rig.dizzy.visible = this.stunT > 0;
    if (this.stunT > 0) { this.stopH(dt); return; }
    if (this.role === 'apron') { const a = c.apron[this.slot]; this.moveTo(a, 3, dt); if ((this.healT += dt) > 2 && this.hp < this.maxHp) { this.healT = 0; this.hp++; this.fx('sparkle', this.center(), { count: 4 }); } this.turnToPlayer(4, dt); return; }
    if (this.role === 'tagging') { if (!mate) { this.role = 'active'; return; } if (this.moveTo(mate.pos, 6, dt) < 1.4) { this.role = 'apron'; mate.role = 'active'; this.sfx('clap'); try { this.ctx.game?.toast?.('TAG!'); } catch (e) {} } return; }
    if (this.hp <= 1 && mate && mate.hp > 1) { this.role = 'tagging'; return; }
    const p = this.plr(); if (!p) { this.stopH(dt); return; } const d = this.toPlayer(_a); const inRing = p.pos.distanceTo(c.pos) < c.ring + 1;
    if (!inRing) { this.moveTo(c.pos, 3, dt); return; }
    this.turnToPlayer(5, dt); if (d > 1.4) this.walk(3.4); else { this.stopH(dt); if ((this.cd -= dt) <= 0) { this.cd = 1.4; this.poke(-0.5); if(weaponTouches(this,p,0,0,1.05*this.sc,1.1*this.sc,.32*this.sc))this.hurtPlayer(1, 2.2); this.sfx('bonk', { pitch: 0.7 }); } }
  }
  moveTo(tgt, v, dt) { const dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z, d = Math.hypot(dx, dz); if (d > 0.3) { this.turnToward(yawOf(dx, dz), 8, dt); this.walk(v); } else this.stopH(dt); return d; }
  onHit(hit, ctx) {
    const r = super.onHit(hit, ctx); const c = this.ctrl, mate = c?.partner(this);
    if (mate && this.role === 'active' && this.pos.distanceTo(mate.pos) < 2.6 && !this.dead) { this.stunT = mate.stunT = 3.2; this.sfx('crash'); this.fx('star', this.center(), { count: 8 }); hypeAdd(this.ctx, 12, 'Double take-down'); try { this.ctx.game?.toast?.('Both stunned! Pin them!'); } catch (e) {} }
    return r;
  }
  onStomp(player, ctx) { if (this.stunT > 0) { this.bounceUp(4); return this.onHit({ kind: 'stomp', damage: 2, from: player }, ctx); } this.bounceUp(3); this.poke(-0.6); }
  onDeath() { const m = this.ctrl?.partner(this); if (m) m.role = 'active'; }
}
function grapplerMesh(part, kit) { const tint = num(part?.props?.tint, 0); const j = jock(kit, 2.2, tint ? C.teal : C.red, C.gold, { eyes: 'angry', band: C.gold, shorts: C.gold }); j.scale.set(1.25, 1, 1.15); return rigOf(kit, 2.2, j); }

// =====================================================================================================================
// part definitions
// =====================================================================================================================
export const CLOCKWORK = [
  cw({ id: 'champ_relay_four', label: 'Relay Four', touch: 'SH', sizeClass: 'normal', role: 'escort / patrol', size: [1, 1.5, 1], tags: ['relay', 'runners', 'baton', 'team', 'loop', 'track'],
    description: 'Four relay runners lapping a route, evenly spaced. Only the runner holding the glowing baton is dangerous, and only it can be stomped; every leg the baton is tossed forward to the next runner. Stomp the four as the baton comes round.',
    props: { ...ROUTE(16), speed: CN('Speed (m/s)', 4, 0.5, 20, 0.25) }, buildMesh: (part, kit) => { const g = kit.group(); g.add(runnerMesh(part, kit)); return g; }, create: (part, ctx) => new RelayFour(part, ctx), editorGizmo: (part) => gRoute(part, 0xffc61a) }),
  member({ id: 'champ_relay_runner', label: 'Relay Runner', size: [0.8, 1.5, 0.8], buildMesh: runnerMesh, create: (part, ctx) => new RelayRunner(part, ctx), description: 'One runner of a Relay Four (spawned by it).' }),
  cw({ id: 'champ_rally_serve_bot', label: 'Rally Serve-Bot', touch: 'BH', sizeClass: 'large', role: 'projectile lobber', bounce: 3.5, size: [1.8, 2.2, 1.8], tags: ['ball machine', 'serve', 'balls', 'bridge', 'stepping stones', 'pattern'],
    description: 'A ball machine serving big foam balls down its lane (+Z) on a fixed arc, by its pattern (x = serve, . = rest). The balls are springy stepping stones in flight: bounce across a gap on the volley. Running into one knocks you back.',
    props: { pattern: CT('Pattern', 'xx.x', 'x serves, . rests, one per beat of the serve time'), every: CN('Serve every (s)', 1.2, 0.3, 10, 0.1), range: CN('Range (m)', 12, 3, 60, 0.5), flight: CN('Flight time (s)', 2.4, 0.6, 8, 0.1), apex: CN('Arc height (m)', 2.2, 0.4, 12, 0.1) },
    colliders: () => [boxCollider(1.6, 1.0, 1.6)], buildMesh: serveBotMesh, create: (part, ctx) => new ServeBot(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 12), 0xd7f04a) }),
  member({ id: 'champ_serve_ball', label: 'Serve Ball', size: [1.1, 1.1, 1.1], colliders: () => [boxCollider(0.9, 0.2, 0.9, [0, 0.9, 0])], buildMesh: serveBallMesh, create: (part, ctx) => new ServeBall(part, ctx), description: 'A foam ball served by a Rally Serve-Bot.' }),
  cw({ id: 'champ_crowd_wave', label: 'Crowd Wave', touch: 'PX', sizeClass: 'large', role: 'stepping stone', structural: true, size: [10, 1.5, 2], scaleMode: 'none', tags: ['crowd', 'fans', 'stands', 'wave', 'stairs', 'moving', 'terrain'],
    description: 'A row of seated fans (along +X). A Mexican wave travels down the row: standing fans are a block a metre higher, so the crest is a moving staircase. Ride the wave up to a ledge the seats alone cannot reach.',
    props: { count: CN('Fans', 8, 2, 16, 1), spacing: CN('Seat width (m)', 1.2, 0.8, 4, 0.1), width: CN('Row depth (m)', 2, 1, 5, 0.1), rise: CN('Stand up (m)', 1.1, 0.3, 3, 0.1), waveSpeed: CN('Wave speed (m/s)', 4, 0.5, 20, 0.25) },
    colliders: (part) => { const n = clamp(Math.round(num(part?.props?.count, 8)), 2, 16), gap = clamp(num(part?.props?.spacing, 1.2), 0.8, 4), w = clamp(num(part?.props?.width, 2), 1, 5); return [...Array(n)].map((_, i) => boxCollider(gap * 0.94, 1.47, w, [i * gap, 0, 0])); },
    buildMesh: waveMesh, create: (part, ctx) => new CrowdWave(part, ctx) }),
  cw({ id: 'champ_hammer_spinner', label: 'Hammer Spinner', touch: 'HS', sizeClass: 'giant', role: 'area denial', tier: 2, size: [2, 2.8, 2], tags: ['hammer', 'throw', 'spin', 'chain', 'athletics', 'platform maker'],
    description: 'A giant hammer thrower spinning its chain hammer round in a red ring (jump or keep out), then hurling it down +Z to the gold mark, where it sticks as a block you can climb on. While the hammer is away the thrower is dizzy: stomp it twice.',
    props: { reach: CN('Chain (m)', 3.2, 1.5, 8, 0.1), spins: CN('Spins before the throw', 3, 1, 8, 1), spinRate: CN('Spins per second', 1.1, 0.3, 3, 0.05), distance: CN('Throw distance (m)', 9, 3, 30, 0.5), stay: CN('Hammer stays (s)', 3, 0.5, 20, 0.25) },
    colliders: () => [boxCollider(1.1, 0.9, 1.1, [0, 0, 9])], buildMesh: hammerMesh, create: (part, ctx) => new HammerSpinner(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.distance, 9), 0xffc61a) }),
  cw({ id: 'champ_shuttle_rally', label: 'Shuttle Rally', touch: 'PS', sizeClass: 'large', role: 'platform you ride', size: [2, 2, 2], tags: ['badminton', 'shuttlecock', 'rally', 'ferry', 'ride', 'arc'],
    description: 'Two badminton players volley a giant shuttlecock back and forth (+Z) on a high arc. Stand on the shuttle\'s feathers for a ride over walls and gaps. Stomp a player and the rally ends: the shuttle stays on the ground at that end.',
    props: { distance: CN('Court length (m)', 12, 4, 40, 0.5), apex: CN('Arc height (m)', 5, 1, 20, 0.25), flight: CN('Flight time (s)', 2.6, 0.8, 10, 0.1), hold: CN('Pause at each end (s)', 1.2, 0.2, 6, 0.1) },
    buildMesh: (part, kit) => shuttleMesh(part, kit), create: (part, ctx) => new ShuttleRally(part, ctx), editorGizmo: (part) => { const D = num(part.props?.distance, 12), A = num(part.props?.apex, 5), pts = []; for (let i = 0; i <= 20; i++) { const q = i / 20; pts.push([0, 1.4 + 4 * A * q * (1 - q), q * D]); } return gLine(pts, 0xffffff); } }),
  member({ id: 'champ_rally_player', label: 'Rally Player', size: [0.9, 1.7, 0.9], buildMesh: rallyPlayerMesh, create: (part, ctx) => new RallyPlayer(part, ctx), description: 'A player of a Shuttle Rally (spawned by it).' }),
  member({ id: 'champ_rally_shuttle', label: 'Rally Shuttle', structural: true, size: [1.9, 1.2, 1.9], colliders: () => [boxCollider(1.8, 0.15, 1.8, [0, 1.0, 0])], buildMesh: shuttleMesh, create: (part, ctx) => new RallyShuttle(part, ctx), description: 'The shuttlecock of a Shuttle Rally.' }),
  cw({ id: 'champ_barbell_titan', label: 'Barbell Titan', touch: 'PHS', sizeClass: 'giant', role: 'lift then crusher', tier: 2, bounce: 4, size: [5.6, 3.6, 2.4], tags: ['weightlifter', 'barbell', 'lift', 'crusher', 'elevator', 'giant'],
    description: 'A giant weightlifter. It presses its barbell from the floor to overhead (stand on the bar: it is a lift), holds it up, then SLAMS it down in front of it. Ride up, stomp its head from the bar while it holds (three times), and jump off before the slam.',
    props: { liftTime: CN('Press (s)', 2.4, 0.5, 10, 0.1), hold: CN('Hold overhead (s)', 2.5, 0.3, 15, 0.1), rest: CN('Rest on the floor (s)', 2, 0.3, 15, 0.1), height: CN('Bar height (m)', 3.6, 1.5, 8, 0.1) },
    colliders: () => [boxCollider(5.2, 0.3, 0.5, [0, 0.2, 0.9])], buildMesh: barbellMesh, create: (part, ctx) => new BarbellTitan(part, ctx) }),
  cw({ id: 'champ_pin_pack', label: 'Pin Pack', touch: 'SH', sizeClass: 'tiny', role: 'swarm', size: [2.6, 0.9, 2.2], tags: ['bowling', 'pins', 'swarm', 'formation', 'chain', 'strike'],
    description: 'Ten bowling pins in a triangle, hopping forward (+Z) one step per beat and back again. Any pin that goes down topples its neighbours in the direction it falls: knock the front pin from the front for a STRIKE.',
    props: { step: CN('Hop length (m)', 1.2, 0.3, 4, 0.1), steps: CN('Hops each way', 6, 1, 30, 1), beat: CN('Hop every (s)', 0.6, 0.2, 4, 0.05) },
    buildMesh: (part, kit) => { const g = kit.group(); PIN_SLOTS.forEach(([x, z]) => { const p = pinMesh(part, kit); p.position.set(x, 0, -z); g.add(p); }); return g; }, create: (part, ctx) => new PinPack(part, ctx),
    editorGizmo: (part) => fwdLine(num(part.props?.step, 1.2) * num(part.props?.steps, 6), 0xffffff) }),
  member({ id: 'champ_pin_soldier', label: 'Pin', size: [0.4, 0.85, 0.4], buildMesh: pinMesh, create: (part, ctx) => new PinSoldier(part, ctx), description: 'One pin of a Pin Pack.' }),
  cw({ id: 'champ_mascot_balloon', label: 'Mascot Balloon', touch: 'PX', sizeClass: 'giant', role: 'platform you ride', structural: true, bounce: 2, size: [3.4, 2.8, 3.4], tags: ['balloon', 'parade', 'mascot', 'float', 'lift', 'ride'],
    description: 'A giant parade balloon of the team mascot, floating its route high up. Its back is a platform. Stomp it and air hisses out: it sinks by its drop height, waits, then slowly reinflates and lifts whoever is on it back up.',
    props: { ...ROUTE(14), speed: CN('Speed (m/s)', 2, 0.2, 12, 0.1), altitude: CN('Height (m)', 6, 1, 30, 0.25), drop: CN('Sinks by (m)', 4, 0.5, 20, 0.25), lowTime: CN('Stays low (s)', 3, 0.5, 20, 0.25) },
    colliders: () => [boxCollider(2.8, 0.3, 2.8, [0, 1.15, 0])], buildMesh: balloonMesh, create: (part, ctx) => new MascotBalloon(part, ctx), editorGizmo: (part) => gRoute(part, 0xffc61a) }),
  cw({ id: 'champ_scrum_pack', label: 'Scrum Pack', touch: 'NS', sizeClass: 'giant', role: 'pusher', bounce: 3, size: [3.2, 1.8, 2.6], tags: ['rugby', 'scrum', 'push', 'shove', 'props', 'herd'],
    description: 'Five forwards bound in a scrum, shoving down their lane (+Z) and back. It never hurts: it SHOVES you and any ball, crate or prop in front of it (herd a ball into a goal, or get pushed off a ledge). Stomp the pack three times to break it up.',
    props: { range: CN('Lane length (m)', 10, 1, 60, 0.5), speed: CN('Speed (m/s)', 1.2, 0.2, 6, 0.1), pause: CN('Pause at ends (s)', 1.5, 0, 10, 0.1), force: CN('Shove', 7, 1, 20, 0.5) },
    buildMesh: scrumMesh, create: (part, ctx) => new ScrumPack(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 10), 0x7fd3ff) }),
  cw({ id: 'champ_photo_sprinter', label: 'Photo-Finish Sprinter', touch: 'RN', sizeClass: 'normal', role: 'racer', noSync: true, size: [1, 1.6, 1], tags: ['sprint', 'race', 'blocks', 'finish', 'tape', 'athletics'],
    description: 'A sprinter crouched in its blocks. Cross its start line (in its lane, heading +Z) and the pistol fires: it sprints the lane at a fixed pace. Reach the finish line first and it is beaten (a photo finish!); lose and it walks back to the blocks for a rematch.',
    props: { length: CN('Lane length (m)', 30, 5, 200, 1), speed: CN('Sprint speed (m/s)', 7.5, 2, 25, 0.25), laneWidth: CN('Lane width (m)', 6, 1, 30, 0.5) },
    buildMesh: sprinterMesh, create: (part, ctx) => new Sprinter(part, ctx), editorGizmo: (part) => { const L = num(part.props?.length, 30), W = num(part.props?.laneWidth, 6) / 2; const g = new THREE.Group(); g.add(gLine([[-W, 0.1, 0], [W, 0.1, 0]], 0xffffff)); g.add(gLine([[-W, 0.1, L], [W, 0.1, L]], 0xff4d4d)); g.add(fwdLine(L, 0xffe14d)); return g; } }),
  cw({ id: 'champ_free_kick_wall', label: 'Free-Kick Wall', touch: 'NS', reactive: true, sizeClass: 'normal', role: 'reactive gate', size: [3.6, 1.8, 0.8], tags: ['wall', 'defenders', 'free kick', 'jump', 'bait', 'react'],
    description: 'A row of defenders across a lane (along X). They jump when YOU jump, a quarter second later, and land a moment after: bait them up, then run under their feet. After three jumps in a row they are winded for two seconds (stomp one), and a thrown ball knocks one down.',
    props: { count: CN('Defenders', 4, 1, 8, 1), react: CN('Reaction (s)', 0.25, 0.05, 1, 0.05), jumpHeight: CN('Jump height (m)', 1.9, 0.8, 4, 0.1), range: CN('Watches you within (m)', 9, 2, 30, 0.5), tire: CN('Jumps before winded', 3, 1, 10, 1) },
    colliders: (part) => { const n = clamp(Math.round(num(part?.props?.count, 4)), 1, 8); return [...Array(n)].map((_, i) => boxCollider(0.8, 1.8, 0.6, [(i - (n - 1) / 2) * 0.9, 0, 0])); }, buildMesh: wallMesh, create: (part, ctx) => new FreeKickWall(part, ctx) }),
  cw({ id: 'champ_heckler', label: 'Heckler', touch: 'SH', reactive: true, sizeClass: 'tiny', role: 'debuffer', size: [0.7, 0.9, 0.7], tags: ['fan', 'stands', 'hype', 'boo', 'popcorn', 'convert'],
    description: 'A grumpy fan in the stands. While you are near, its boos drain your Hype, and every few seconds it lobs a popcorn tub at the red ring under you. Reach three Hype stars and it changes its mind: it becomes a fan and cheers (giving Hype) instead.',
    props: { range: CN('Boos within (m)', 14, 3, 40, 0.5) }, buildMesh: hecklerMesh, create: (part, ctx) => new Heckler(part, ctx) }),
  cw({ id: 'champ_tag_team', label: 'Tag-Team Grapplers', touch: 'SH', reactive: true, sizeClass: 'large', role: 'duo brawler', size: [7, 2.2, 2], tags: ['wrestlers', 'tag team', 'pair', 'ring', 'swap', 'stun'],
    description: 'Two wrestlers on either side of a ring (along X). One brawls in the ring while its partner waits on the apron and heals; when the brawler is nearly out it runs to TAG its partner in. Hit the brawler while it is next to its partner and both are stunned: stomp them!',
    props: { ring: CN('Ring size (m)', 5, 2, 20, 0.5) }, buildMesh: (part, kit) => { const g = kit.group(); for (const s of [-1, 1]) { const m = grapplerMesh({ props: { tint: s > 0 ? 1 : 0 } }, kit); m.position.x = s * (num(part?.props?.ring, 5) / 2 + 1.2); g.add(m); } return g; }, create: (part, ctx) => new TagTeam(part, ctx) }),
  member({ id: 'champ_grappler', label: 'Grappler', clockwork: false, size: [1.2, 2.2, 1.2], props: { tint: CN('Tint', 0, 0, 1, 1) }, buildMesh: grapplerMesh, create: (part, ctx) => new Grappler(part, ctx), description: 'One wrestler of a Tag-Team pair.' }),
];
export const CLOCKWORK_ROLES = Object.fromEntries(CLOCKWORK.filter((d) => !d.hidden).map((d) => [d.id, { role: d.role, size: d.sizeClass, clockwork: !!d.clockwork }]));
void EnemyBase;
