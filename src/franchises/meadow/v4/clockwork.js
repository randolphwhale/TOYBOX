// meadow Wave 4B: the challenge canon, part 1: new clockwork obstacle-course critters of Wobble Meadows (docs/V3_WAVE4.md
// directive 1; franchises_A.md 1.3). Every one runs on the shared Clockwork base (src/parts/enemies_more.js): its pattern is a pure
// function of the behaviour clock (ctx.time + phase, no dice), it accepts phase / warn / sync:'beat' / respawn / combat and the
// rule verbs motionStart / motionStop / motionReverse / setSpeed.
//
// Roster table (written before the code; meadow's 16 existing cw_* types already cover pacer, perimeter crawler, grid program,
// conga, side-slider, rail ram, spinning top, boulder chute, bulldozer deck, pogo, leapfrog, drum tower, pop-up pot, timed slam
// crusher (ceiling crusher), rubber bounder and orbit ring, so none of those (pattern, role) pairs is repeated here):
// | id                      | movement pattern                                  | size   | structural role in a course        | touch  |
// | meadow_cw_hedgeroll     | rolls A to B along a lane, dwells at each end     | large  | floor hazard (lane sweeper)        | H X*   |
// | meadow_cw_dandypuff     | bobs up and down in place; pops, regrows          | normal | bounceable stepping stone          | B S    |
// | meadow_cw_snoozecap     | sleeps (springy cap) / wakes (spikes) on a cycle  | large  | timing gate                        | B H    |
// | meadow_cw_gust_goose    | figure-eight flight, honks wind at four marks     | normal | area denial (wind push)            | S      |
// | meadow_cw_bumblebarge   | flies a route; sags if you stand too long         | giant  | platform-enemy you ride            | P X*   |
// | meadow_cw_leafcutters   | ant column walks a route carrying a leaf          | tiny   | escort / patrol (ride the leaf)    | P H S  |
// | meadow_cw_gnat_cloud    | ring of gnats breathing in and out round a point  | tiny   | swarm                              | H      |
// | meadow_cw_nutlob        | sits, lobs acorns to a fixed spot on its period   | normal | projectile lobber                  | S      |
// | meadow_cw_mudnose       | tunnels toward you, surfaces on its period        | normal | chaser                             | S (up) |
// | meadow_cw_shellguard    | slow pacer with a stomp-proof shell               | large  | shield / needs a trick             | S* H   |
// | meadow_cw_skimdragon    | hovers back and forth across a gap at jump height | normal | gap guard                          | S      |
// X* = structural (def.structural): a blast or a power star breaks it. S* = the shell bounces stomps; pound it or hit its face.
// Every (pattern, role) pair differs; sizes cover tiny / normal / large / giant.
import * as THREE from 'three';
import { Clockwork, routePath } from '../../../parts/enemies_more.js';
import { Seed } from '../../../parts/projectiles.js';
import { buildTimeline, evalTimeline } from '../../../systems/behaviors.js';
import { box } from '../../../collision/shapes.js';
import { MW, TAU, clamp, mod, n0, CN, CB, CS, CT, flower, leafPad, mushroom, mound, eyes, windKey, rig, TAGS } from './common.js';

const v1 = new THREE.Vector3();
const TOUCH = { S: 'Stomp it.', B: 'Bounce pad: landing on it springs you up.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'A blast or a power star breaks it.' };
const COMMON = (o) => ({
  phase: CN('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Give neighbours 0, 0.5 or 1/N steps for alternating or wave patterns'),
  warn: CN('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it shakes, glows or ticks before each change'),
  sync: CS('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level music tempo'),
  beats: CN('Beats per cycle', 4, 1, 32, 1, 'Used when Timing is Beat'),
  respawn: CS('Comes back', ['never', 'seconds'], o.respawn || 'never', 'Seconds: returns to its slot after the respawn time (it always comes back on retry)'),
  respawnTime: CN('Respawn after (s)', o.respawnTime || 5, 1, 60, 1, 'Used when Comes back is Seconds'),
  combat: CB('Weapons defeat it', !!o.combat, 'Off: a pure stomp-and-dodge obstacle that weapons bounce off'),
  ...(o.bounce != null ? { bounce: CN('Bounce height (m)', o.bounce, 1, 14, 0.5, 'How high it springs you when you land on it') } : {}),
});
const ROUTE = (len = 10, shape = 'line') => ({
  shape: CS('Route', ['line', 'loop', 'circle', 'track'], shape, 'Line: straight ahead. Loop: a rectangle beside the part. Circle: around a centre beside it. Track: a named Path Track'),
  length: CN('Line length (m)', len, 1, 64, 0.5, 'Route length for the Line shape'),
  width: CN('Loop width (m)', 8, 1, 64, 0.5, 'Rectangle width for the Loop shape'),
  depth: CN('Loop depth (m)', 6, 1, 64, 0.5, 'Rectangle depth for the Loop shape'),
  radius: CN('Circle radius (m)', 5, 0.5, 32, 0.25, 'Radius for the Circle shape'),
  track: CT('Track name', '', 'Name of a Path Track part to follow (Route = Track)'),
});
// machine-readable roster (dev/qa/w4_meadow.mjs checks the table: >= 9 roles, all four sizes, no shared (pattern, role) pair)
export const ROSTER = {
  meadow_cw_hedgeroll: ['lane roll with end dwell', 'large', 'floor hazard'], meadow_cw_dandypuff: ['vertical bob, pop and regrow', 'normal', 'stepping stone'],
  meadow_cw_snoozecap: ['sleep / wake cycle', 'large', 'timing gate'], meadow_cw_gust_goose: ['figure-eight flight', 'normal', 'area denial'],
  meadow_cw_bumblebarge: ['route flight, sags under you', 'giant', 'platform you ride'], meadow_cw_leafcutters: ['column on a route', 'tiny', 'escort / patrol'],
  meadow_cw_gnat_cloud: ['breathing orbit ring', 'tiny', 'swarm'], meadow_cw_nutlob: ['fixed arc lob on a period', 'normal', 'projectile lobber'],
  meadow_cw_mudnose: ['tunnel toward you, surface on a period', 'normal', 'chaser'], meadow_cw_shellguard: ['slow pace, shell up', 'large', 'shield / needs a trick'],
  meadow_cw_skimdragon: ['hover back and forth over a gap', 'normal', 'gap guard'],
};
// fill the def's own prop defaults into a level part that leaves them out (the Clockwork base reads part.props directly)
function own(part, def) { const pr = part.props || {}; let o = null; for (const [k, sp] of Object.entries(def.props || {})) if (pr[k] === undefined && sp?.default !== undefined) (o ||= { ...pr })[k] = sp.default; return o ? { ...part, props: o } : part; }
const DEFS = [];
function CW(o, Cls) {
  const def = {
    category: 'enemies', scaleMode: 'uniform', hidden: false, clockwork: true, franchise: 'meadow', tier: 1,
    emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'setSpeed', 'appear', 'vanish', 'toggle'],
    ...o, coursePattern: ROSTER[o.id]?.[0], courseSize: ROSTER[o.id]?.[1], sizeClass: ROSTER[o.id]?.[1], courseRole: ROSTER[o.id]?.[2],
    description: o.description + ' ' + o.touch.split('').map((t) => TOUCH[t]).join(' ') + ' Same every attempt.',
    tags: TAGS('clockwork', 'obstacle course', 'course', 'pattern', 'challenge canon', ...(o.tags || [])),
    props: { ...(o.props || {}), ...COMMON(o) },
  };
  def.create = (part, ctx) => new Cls(own(part, def), ctx);
  DEFS.push(def); return def;
}
function gizLine(pts, color = 0x7fd3ff, closed = false) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }));
}
const fwdX = (yaw) => Math.sin(yaw), fwdZ = (yaw) => Math.cos(yaw);

// ================================================================== 1. Hedgeroll: spiked hedge ball rolling a lane
function hedgerollMesh(kit) {
  const r = rig(kit, 1.7), I = r.inner; const ball = new THREE.Group(); ball.position.y = 0.85; I.add(ball);
  ball.add(at0(kit.sphere(0.8, MW.deep), 0, -0.8, 0));
  for (let i = 0; i < 26; i++) { const a = i * 2.39996, y = 1 - (i + 0.5) / 13, rr = Math.sqrt(Math.max(0, 1 - y * y)); const sp = kit.cone(0.1, 0.32, i % 3 ? MW.leaf : MW.red, 6); sp.position.set(Math.cos(a) * rr * 0.8, y * 0.8 - 0.05, Math.sin(a) * rr * 0.8); sp.lookAt(sp.position.clone().multiplyScalar(3)); sp.rotateX(Math.PI / 2); ball.add(sp); }
  const face = eyes(kit, 0.12, 0.2); face.position.set(0, 0.25, 0.72); ball.add(face);
  r.ball = ball; r.eyes = face; return r.root;
}
const at0 = (o, x, y, z) => { o.position.set(x, y, z); return o; };
class Hedgeroll extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.85, height: 1.7 }); const p = this.props; this.len = Math.max(1, n0(p.length, 8)); this.speed = Math.max(0.3, n0(p.speed, 2.5)); this.dwell = Math.max(0, n0(p.dwell, 0.8)); this.stompable = false; this.contactDamage = 1; this.diveable = false; this.roll = 0; }
  init() { this.tl = buildTimeline([0, this.len], this.len, { speed: this.speed, endWait: this.dwell }); }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const x = this.home.x + fwdX(this.homeYaw) * r.s, z = this.home.z + fwdZ(this.homeYaw) * r.s;
    const y = this.groundY(x, z, this.pos.y) ?? this.home.y; this.place(x, y, z, this.homeYaw, dt, { turnRate: Infinity });
    this.roll += ((r.s - (this._lastRollDistance ?? r.s)) / 0.8); this._lastRollDistance = r.s;
    this.telegraph(r.dir === 0 && r.waitLeft < this.warnT ? 1 - r.waitLeft / Math.max(1e-3, this.warnT) : 0);
  }
  onStomp() { this.hurtPlayer(1); this.bounceUp(2); this.sfx('kick', { pitch: 0.8 }); }
  animate() { this.rig.ball.rotation.x = this.roll; }
}
CW({ id: 'meadow_cw_hedgeroll', label: 'Hedgeroll', touch: 'HX', structural: true, size: [1.7, 1.7, 1.7], tags: ['hedge', 'roller', 'spikes', 'lane', 'ball'],
  description: 'A trimmed hedge ball bristling with thorns: rolls down its lane, waits at the end (it shivers first), rolls back. Jump it, or time your dash past.',
  props: { length: CN('Lane length (m)', 8, 1, 40, 0.5, 'How far it rolls along its facing'), speed: CN('Speed (m/s)', 2.5, 0.3, 10, 0.1, 'Rolling speed'), dwell: CN('Wait at ends (s)', 0.8, 0, 6, 0.1, 'Rest at each end of the lane') },
  buildMesh: (part, kit) => hedgerollMesh(kit), editorGizmo: (part) => gizLine([[0, 0.1, 0], [0, 0.1, n0(part.props?.length, 8)]], 0xff6b6b) }, Hedgeroll);

// ================================================================== 2. Dandypuff: bobbing dandelion clock, a spring that pops and regrows
function dandyMesh(kit) {
  const r = rig(kit, 1.2), I = r.inner; const head = new THREE.Group(); head.position.y = 0.55; I.add(head);
  head.add(at0(kit.sphere(0.45, 0xf4f8ff, { transparent: true, opacity: 0.92 }), 0, -0.45, 0));
  for (let i = 0; i < 18; i++) { const a = i * 2.39996, y = 1 - (i + 0.5) / 9, rr = Math.sqrt(Math.max(0, 1 - y * y)); const s = kit.sphere(0.09, 0xffffff); s.position.set(Math.cos(a) * rr * 0.5, y * 0.5 - 0.09, Math.sin(a) * rr * 0.5); head.add(s); }
  const face = eyes(kit, 0.08, 0.12); face.position.set(0, 0.1, 0.42); head.add(face);
  I.add(at0(kit.cyl(0.04, 0.05, 0.6, MW.stem, 6), 0, -0.55, 0));
  r.head = head; r.eyes = face; return r.root;
}
class Dandypuff extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.0, bounce: 7 }); const p = this.props; this.amp = n0(p.bob, 1); this.per = Math.max(0.5, n0(p.period, 3)); this.contactDamage = 0; }
  cycleLen() { return this.period(this.per); }
  clockStep(T, dt) { const u = mod(T, this._cycleLen) / this._cycleLen; const y = this.home.y + this.amp * (0.5 - 0.5 * Math.cos(u * TAU)); this.place(this.home.x, y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true }); }
  onTouch() {}
  onStomp(player, ctx) { this.bounceUp(this.bounceH); this.sfx('spring', { pitch: 1.6 }); this.fx('sparkle', this.center(), { count: 10, color: 0xffffff }); this.onHit({ kind: 'stomp', from: player }, ctx); }
  animate(dt) { this.rig.head.rotation.y += dt * 0.6; this.rig.head.scale.setScalar(1 + Math.sin(this.t * 3) * 0.03); }
}
CW({ id: 'meadow_cw_dandypuff', label: 'Dandypuff', touch: 'BS', bounce: 7, respawn: 'seconds', respawnTime: 3, size: [1, 1.2, 1], tags: ['dandelion', 'spring', 'bob', 'stepping stone', 'puff'],
  description: 'A drifting dandelion clock that bobs up and down on its period. Land on it for a high spring: it bursts into seeds and regrows in its slot a few seconds later. Chain several for a sky path.',
  props: { bob: CN('Bob height (m)', 1, 0, 6, 0.25, 'How far it rises and sinks'), period: CN('Bob period (s)', 3, 0.5, 20, 0.25, 'Seconds per up-and-down') },
  buildMesh: (part, kit) => dandyMesh(kit), editorGizmo: (part) => gizLine([[0, 0.6, 0], [0, 0.6 + n0(part.props?.bob, 1), 0]]) }, Dandypuff);

// ================================================================== 3. Snoozecap: mushroom that sleeps (bouncy) and wakes (spikes)
function snoozeMesh(kit) {
  const r = rig(kit, 1.8), I = r.inner; const m = mushroom(kit, 1.1, 1.5, MW.purple, MW.spot); I.add(m);
  const spikes = new THREE.Group(); spikes.position.y = 1.81; for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; const s = kit.cone(0.15, 0.52, 0xfff2b1, 7); s.position.set(Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75); spikes.add(s); } spikes.add(at0(kit.cone(0.17, 0.57, 0xfff2b1, 7), 0, 0.2, 0)); I.add(spikes);
  const face = new THREE.Group(); face.position.set(0, 0.75, 0.38); I.add(face);
  const shut = new THREE.Group(); for (const sx of [-1, 1]) shut.add(at0(kit.box(0.16, 0.035, 0.04, MW.dark), sx * 0.13, 0, 0)); face.add(shut);
  const open = eyes(kit, 0.08, 0.13); open.position.y = 0.07; face.add(open);
  const zz = at0(kit.sphere(0.1, 0xdfefff, { transparent: true, opacity: 0.8 }), 0.4, 1.7, 0.3); I.add(zz);
  Object.assign(r, { spikes, shut, open, zz }); return r.root;
}
class Snoozecap extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.0, height: 1.7, bounce: 6 }); const p = this.props; this.sleepT = Math.max(0.3, n0(p.sleep, 3)); this.wakeT = Math.max(0.3, n0(p.wake, 2)); this.awake = false; }
  cycleLen() { return this.period(this.sleepT + this.wakeT); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / (this.sleepT + this.wakeT), c = mod(T, L), sl = this.sleepT * k; const awake = c >= sl;
    if (awake !== this.awake) { this.awake = awake; this.poke(awake ? 0.8 : -0.5); this.sfx(awake ? 'spring' : 'pop', { pitch: awake ? 0.8 : 1.4, volume: 0.45 }); }
    this.body.height=(awake?2.42:2.02)*this.sc;this.contactDamage = awake ? 1 : 0; this.wakeIn = awake ? 0 : sl - c;
    this.place(this.home.x, this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    this.telegraph(!awake && this.wakeIn < this.warnT ? 1 - this.wakeIn / Math.max(1e-3, this.warnT) : 0);
  }
  onTouch(player) { if (this.awake) this.hurtPlayer(1); else this.gentlePush(player, 3); }
  onStomp(player, ctx) { if (this.awake) { this.hurtPlayer(1); this.bounceUp(2); return; } if (player?.isPounding) return this.onHit({ kind: 'pound', from: player }, ctx); this.springStomp(this.bounceH); }
  animate(dt) { const r = this.rig, w = this.awake ? 1 : Math.max(0, 1 - (this.wakeIn ?? 9) / Math.max(0.05, this.warnT)) * 0.3; r.spikes.scale.y=Math.max(.01,w);r.spikes.visible=w>.02; r.shut.visible = !this.awake; r.open.visible = this.awake; r.zz.visible = !this.awake; r.zz.position.y = 1.7 + mod(this.t * 0.5, 0.6); r.base.scale.y = this.awake ? 1 : 1 + Math.sin(this.t * 2) * 0.04; }
}
CW({ id: 'meadow_cw_snoozecap', label: 'Snoozecap', touch: 'BH', bounce: 6, size: [2.2, 1.8, 2.2], tags: ['mushroom', 'sleep', 'spikes', 'timing', 'bounce', 'gate'],
  description: 'A sleepy purple toadstool. Asleep (eyes shut, snoring) its cap is a springboard; when it wakes, spikes shoot out of the cap for a while. A ground-pound while it sleeps flattens it for good.',
  props: { sleep: CN('Asleep for (s)', 3, 0.3, 20, 0.1, 'Springy, safe phase'), wake: CN('Awake for (s)', 2, 0.3, 20, 0.1, 'Spiky phase') },
  buildMesh: (part, kit) => snoozeMesh(kit) }, Snoozecap);

// ================================================================== 4. Gust Goose: figure-eight flyer that honks wind puffs
function gooseMesh(kit) {
  const r = rig(kit, 1.1), I = r.inner;
  I.add(at0(kit.blob(0.45, 0xffffff, undefined, 1, 0.75, 1.35), 0, 0.2, 0));
  const neck = at0(kit.cyl(0.11, 0.14, 0.6, 0xffffff, 8), 0, 0.6, 0.4); neck.rotation.x = 0.3; I.add(neck);
  const head = new THREE.Group(); head.position.set(0, 1.05, 0.55); I.add(head); head.add(at0(kit.sphere(0.17, 0xffffff), 0, -0.17, 0));
  const beak = kit.cone(0.08, 0.28, MW.orange, 8); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0, 0.18); head.add(beak);
  const face = eyes(kit, 0.05, 0.08); face.position.set(0, 0.06, 0.12); head.add(face);
  const wings = []; for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * 0.4, 0.55, 0); const f = kit.blob(0.35, 0xeef2f6, undefined, 1.6, 0.15, 1); f.position.x = sx * 0.4; w.add(f); I.add(w); wings.push(w); }
  I.add(windKey(kit)); Object.assign(r, { wings, head }); return r.root;
}
class GustGoose extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.1 }); const p = this.props; this.R = Math.max(1, n0(p.radius, 5)); this.per = Math.max(1, n0(p.period, 8)); this.alt = n0(p.altitude, 2.5); this.puff = n0(p.puffForce, 12); this.reach = n0(p.reach, 5); }
  cycleLen() { return this.period(this.per); }
  clockStep(T, dt) {
    const L = this._cycleLen, u = mod(T, L) / L, a = u * TAU, s = Math.sin(a), c = Math.cos(a);
    const lx = this.R * s, lz = this.R * s * c; // lemniscate (figure eight) in part space
    const dx = this.R * c, dz = this.R * (c * c - s * s); const cy = Math.cos(this.homeYaw), sy = Math.sin(this.homeYaw);
    const x = this.home.x + lx * cy + lz * sy, z = this.home.z - lx * sy + lz * cy; const wx = dx * cy + dz * sy, wz = -dx * sy + dz * cy;
    this.place(x, this.home.y + this.alt, z, Math.atan2(wx, wz), dt, { air: true, turnRate: 14 });
    const q = Math.floor(u * 4); if (this._q !== undefined && q !== this._q) this.honk(); this._q = q;
    const into = mod(u * 4, 1) * L / 4; this.telegraph(L / 4 - into < this.warnT ? 1 - (L / 4 - into) / Math.max(1e-3, this.warnT) : 0);
  }
  honk() {
    this.sfx('honk', { pitch: 1.2, volume: 0.6 }); this.poke(0.6); const f = v1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.fx('smoke', this.center(), { count: 6, size: 0.6, speed: 3, color: 0xeaf6ff });
    const p = this.plr(); if (!p?.pos) return; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dy = p.pos.y - this.pos.y, d = Math.hypot(dx, dz);
    if (d > this.reach || Math.abs(dy) > 4 || (dx * f.x + dz * f.z) < 0) return; // a cone in front of the beak
    const k = this.puff * (1 - d / (this.reach + 1)); if (p.vel) { p.vel.x += f.x * k; p.vel.z += f.z * k; p.vel.y = Math.max(p.vel.y, 3); }
  }
  animate() { for (const [i, w] of this.rig.wings.entries()) w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * 9) * 0.6; this.rig.head.rotation.x = Math.sin(this.t * 2) * 0.1; }
}
CW({ id: 'meadow_cw_gust_goose', label: 'Gust Goose', touch: 'S', size: [1.4, 1.1, 1.4], tags: ['goose', 'bird', 'wind', 'honk', 'push', 'figure eight', 'flyer'],
  description: 'A bossy wind-up goose flying a figure eight over its spot. At the four corners of the eight it honks a gust that shoves you along its beak: never stand on a ledge in front of it.',
  props: { radius: CN('Loop size (m)', 5, 1, 24, 0.5, 'Half the width of the figure eight'), period: CN('Lap time (s)', 8, 1, 60, 0.5, 'Seconds per figure eight'), altitude: CN('Flight height (m)', 2.5, 0, 12, 0.25, 'Above the part'), puffForce: CN('Gust strength', 12, 0, 30, 1, 'Push speed at the beak'), reach: CN('Gust reach (m)', 5, 1, 12, 0.5, 'How far the honk carries') },
  buildMesh: (part, kit) => gooseMesh(kit),
  editorGizmo: (part) => { const R = n0(part.props?.radius, 5), h = n0(part.props?.altitude, 2.5), pts = []; for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; pts.push([R * Math.sin(a), h, R * Math.sin(a) * Math.cos(a)]); } return gizLine(pts, 0x7fd3ff, true); } }, GustGoose);

// ================================================================== 5. Bumblebarge: giant bee with a rideable back
function bargeMesh(kit) {
  const r = rig(kit, 2.2), I = r.inner;
  const body = kit.blob(1.3, MW.honey, undefined, 1.1, 0.75, 1.5); I.add(body);
  for (const z of [-0.8, 0, 0.8]) { const s = kit.torus(1.05 - Math.abs(z) * 0.35, 0.12, MW.dark); s.rotation.y = Math.PI / 2; s.rotation.z = Math.PI / 2; s.position.set(0, 0.95 - (1.05 - Math.abs(z) * 0.35) - 0.12, z); I.add(s); }
  I.add(at0(kit.roundedBox(2.2, 0.16, 2.4, 0.08, MW.wood), 0, 1.85, 0)); // saddle deck
  for (const sx of [-1, 1]) I.add(at0(kit.box(0.08, 0.3, 2.4, MW.red), sx * 1.06, 1.9, 0));
  const head = new THREE.Group(); head.position.set(0, 0.7, 1.8); I.add(head); head.add(at0(kit.sphere(0.55, MW.dark), 0, -0.55, 0));
  const face = eyes(kit, 0.15, 0.22); face.position.set(0, 0.18, 0.42); head.add(face);
  const wings = []; for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * 0.9, 1.8, -0.2); const f = kit.blob(0.8, 0xdff4ff, { transparent: true, opacity: 0.55 }, 1.4, 0.08, 0.8); f.position.x = sx * 0.9; w.add(f); I.add(w); wings.push(w); }
  Object.assign(r, { wings, head }); return r.root;
}
class Bumblebarge extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.3, height: 2.0 }); const p = this.props; this.speed = Math.max(0.2, n0(p.speed, 2)); this.wait = Math.max(0, n0(p.wait, 1)); this.patience = Math.max(0.5, n0(p.patience, 3)); this.alt = n0(p.altitude, 0); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.diveable = false; this.sag = 0; this.rideT = 0; }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); const L = this.path.length || 1; this.tl = buildTimeline([0, L], L, { closed: !!this.path.closed, repeat: this.path.closed ? 'loop' : 'pingpong', speed: this.speed, endWait: this.wait }); }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const q = this.path.at(r.s, v1);
    const p = this.ctx.player, riding = !!(p?.grounded && p.groundCollider?.owner === this);
    this.rideT = riding ? this.rideT + dt : Math.max(0, this.rideT - dt * 2);
    const want = this.rideT > this.patience ? Math.min(3, (this.rideT - this.patience) * 1.2) : 0; this.sag += (want - this.sag) * Math.min(1, dt * 3);
    const nx = this.path.at(Math.min(this.path.length, r.s + 0.2), new THREE.Vector3()); const yaw = Math.hypot(nx.x - q.x, nx.z - q.z) > 1e-3 ? Math.atan2(nx.x - q.x, nx.z - q.z) + (r.dir < 0 ? Math.PI : 0) : this.yaw;
    this.place(q.x, q.y + this.alt - this.sag, q.z, yaw, dt, { air: true, turnRate: 2 });
    this.telegraph(this.rideT > this.patience - this.warnT && riding ? 0.8 : 0);
  }
  onStomp() {}
  onTouch(player) { this.gentlePush(player, 2); }
  animate() { for (const [i, w] of this.rig.wings.entries()) w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * 40) * 0.35; this.rig.head.rotation.y = Math.sin(this.t * 0.8) * 0.15; }
}
CW({ id: 'meadow_cw_bumblebarge', label: 'Bumblebarge', touch: 'PX', structural: true, scaleMode: 'none', size: [2.6, 2.2, 3.6], tags: ['bee', 'bumblebee', 'ride', 'platform', 'flying', 'barge', 'giant'],
  description: 'An enormous, gentle bumblebee with a wooden saddle-deck on its back: it flies its route like a ferry. Stand on it too long and it grumbles and sinks under your weight, so hop off in time.',
  props: { ...ROUTE(12), speed: CN('Speed (m/s)', 2, 0.2, 8, 0.1, 'Flying speed'), wait: CN('Wait at ends (s)', 1, 0, 10, 0.1, 'Pause at each end of a Line route'), altitude: CN('Extra height (m)', 0, -2, 12, 0.25, 'Flight height above the route'), patience: CN('Patience (s)', 3, 0.5, 30, 0.5, 'Seconds of riding before it starts to sink') },
  colliders: () => [box(2.2, 0.3, 2.4, [0, 1.75, 0])],
  buildMesh: (part, kit) => bargeMesh(kit), editorGizmo: (part) => gizLine([[0, 1, 0], [0, 1, n0(part.props?.length, 12)]]) }, Bumblebarge);

// ================================================================== 6. Leafcutter Column: ants carry a leaf platform along a route
function leafcutMesh(kit) {
  const r = rig(kit, 0.45), I = r.inner; const ants = [];
  const ant = (z) => { const g = new THREE.Group(); g.position.z = z; for (const [y, zz, s] of [[0.18, -0.18, 0.13], [0.2, 0, 0.1], [0.22, 0.17, 0.12]]) g.add(at0(kit.sphere(s, 0x8a2a1a), 0, y - s, zz)); const f = eyes(kit, 0.04, 0.05); f.position.set(0, 0.28, 0.27); g.add(f);
    for(const side of [-1,1]){
      for(const z of [-.14,0,.14]){
        const leg=kit.cyl(.022,.026,.2,0x54202a,5);leg.position.set(side*.157,.008,z);leg.rotation.z=side*.56;g.add(leg);
      }
      const feel=kit.cyl(.015,.02,.116,0x54202a,5);feel.position.set(side*.05,.29,.21);feel.rotation.z=-side*.38;g.add(feel);
      g.add(at0(kit.sphere(.028,0x54202a),side*.093,.37,.21));
    }
    I.add(g); ants.push(g); return g; };
  ant(0); ant(-1.0); ant(-2.0);
  const leaf = leafPad(kit, 1.1, MW.leaf); leaf.position.set(0, 0.55, -1.49); leaf.scale.z=.76; I.add(leaf);
  const vein = kit.box(0.05, 0.03, 2.42, MW.stem); vein.position.set(0, 0.8, -1.49); I.add(vein);
  for(const z of [-1,-2])for(const side of [-1,1]){
    const arm=kit.cyl(.034,.03,.35,0x69231d,6);arm.position.set(.055*side,.275,z);arm.rotation.z=-side*.49;I.add(arm);
  }
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const len=[.55,.89,.82,.46][i];
    const rib=kit.box(len,.023,.045,0x94d554);
    rib.position.set(side*len*.46,.79,-2.31+i*.52);rib.rotation.y=-side*.33;rib.rotation.z=-side*.083;
    I.add(rib);
  }
  Object.assign(r, { ants, leaf }); return r.root;
}
class Leafcutters extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.45 }); const p = this.props; this.speed = Math.max(0.2, n0(p.speed, 1.5)); this.stunT = 0; }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); const L = this.path.length || 1; this.tl = buildTimeline([0, L], L, { closed: !!this.path.closed, repeat: this.path.closed ? 'loop' : 'pingpong', speed: this.speed, endWait: 0.6 }); }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    if (this.stunT > 0) { this.stunT -= dt; if (this.stunT <= 0) this.clock.start(); }
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const q = this.path.at(r.s, v1); const ahead = this.path.at(clamp(r.s + (r.dir < 0 ? -0.3 : 0.3), 0, this.path.length), new THREE.Vector3());
    const yaw = Math.hypot(ahead.x - q.x, ahead.z - q.z) > 1e-3 ? Math.atan2(ahead.x - q.x, ahead.z - q.z) : this.yaw;
    this.place(q.x, this.groundY(q.x, q.z, this.pos.y) ?? q.y, q.z, yaw, dt, { turnRate: 4 });
  }
  onStomp(player, ctx) { if (player?.isPounding) return this.onHit({ kind: 'pound', from: player }, ctx); this.bounceUp(3); this.poke(-0.8); this.sfx('squeak', { pitch: 1.6 }); this.stunT = this.props.haltTime??2.5; this.clock.stop(); this.fx('star', this.center(), { count: 4 }); }
  onTouch(player) {
    if(this.stunT>0||!player)return;
    const p=player.mounted?.pos||player.pos;
    if((p.x-this.pos.x)*Math.sin(this.yaw)+(p.z-this.pos.z)*Math.cos(this.yaw)>0)this.hurtPlayer(1);
  }
  onDeath(){this.setCollidersEnabled(false)}
  onRespawnHide(){this.setCollidersEnabled(false)}
  revive(){super.revive();this.setCollidersEnabled(true);this.stunT=0;this.clock.start()}
  animate() { this.rig.ants.forEach((a, i) => { a.position.y = Math.abs(Math.sin(this.t * 14 + i)) * 0.04 * (this.stunT > 0 ? 0 : 1); }); }
}
CW({ id: 'meadow_cw_leafcutters', label: 'Leafcutter Column', touch: 'PHS', size: [2.2, 0.9, 3.2], tags: ['ants', 'leaf', 'column', 'escort', 'platform', 'route', 'tiny'],
  description: 'Three tiny ants march their route carrying a big leaf: the leaf is a moving platform, but the lead ant pinches from the front. Stomp the lead ant to halt the column for a moment (a ground-pound sends them home).',
  props: { ...ROUTE(10, 'loop'), haltTime:CN('Stomp pause (s)',2.5,.25,15,.25,'Time before the ants start marching again'),speed: CN('Speed (m/s)', 1.5, 0.2, 6, 0.1, 'Marching speed') },
  colliders: () => [box(1.94,.13,1.54,[0,.68,-1.49],{oneWay:true}),...[-1,1].map(s=>box(1.22,.1,.40,[0,.68,-1.49+s*.97],{oneWay:true}))],
  buildMesh: (part, kit) => leafcutMesh(kit) }, Leafcutters);

// ================================================================== 7. Gnat Cloud: a breathing ring of gnats
function gnatMesh(kit) {
  const r = rig(kit, 1), I = r.inner; const gnats = [];
  for (let i = 0; i < 12; i++) { const g = new THREE.Group(); g.add(at0(kit.sphere(0.1, MW.dark), 0, -0.1, 0)); const w = kit.blob(0.09, 0xdff4ff, { transparent: true, opacity: 0.7 }, 1.5, 0.15, 0.6); w.position.y = 0.06; g.add(w); I.add(g); gnats.push(g); }
  const core = at0(kit.sphere(0.18, MW.sun, { emissive: 0x806010 }), 0, 0.82, 0); I.add(core);
  Object.assign(r, { gnats, core }); return r.root;
}
class GnatCloud extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1 }); const p = this.props; this.rMin = Math.max(0.3, n0(p.inner, 1)); this.rMax = Math.max(this.rMin + 0.2, n0(p.outer, 3.5)); this.per = Math.max(0.5, n0(p.period, 4)); this.count = clamp(Math.round(n0(p.count, 10)), 3, 12); this.stompable = false; this.contactDamage = 0; this.R = this.rMin; this.hp = 2; }
  cycleLen() { return this.period(this.per); }
  clockStep(T, dt) {
    const u = mod(T, this._cycleLen) / this._cycleLen; this.R = this.rMin + (this.rMax - this.rMin) * (0.5 - 0.5 * Math.cos(u * TAU)); this.spinA = T * 1.6;
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { air: true, turnRate: Infinity });
    const p = this.plr(); if (!p?.pos) return; const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), dy = p.pos.y + 0.8 - (this.pos.y + 0.9);
    if (Math.abs(d - this.R) < 0.45 && Math.abs(dy) < 1.0) this.hurtPlayer(1);
  }
  onStomp() {}
  animate() { const n = this.count; this.rig.gnats.forEach((g, i) => { g.visible = i < n; const a = this.spinA + (i / n) * TAU; g.position.set(Math.sin(a) * this.R, 0.85 + Math.sin(this.t * 7 + i) * 0.12, Math.cos(a) * this.R); }); }
}
CW({ id: 'meadow_cw_gnat_cloud', label: 'Gnat Cloud', touch: 'H', combat: true, size: [2, 1.2, 2], tags: ['gnats', 'swarm', 'ring', 'tiny', 'breathing', 'bugs'],
  description: 'A ring of wind-up gnats circling a glowing lure, breathing out wide and in tight on its period. The ring hurts; slip through when it is wide and stand in the middle, or swat the lure (any weapon).',
  props: { inner: CN('Smallest ring (m)', 1, 0.3, 8, 0.25, 'Radius when breathed in'), outer: CN('Largest ring (m)', 3.5, 0.5, 16, 0.25, 'Radius when breathed out'), period: CN('Breath (s)', 4, 0.5, 30, 0.25, 'Seconds per in-and-out'), count: CN('Gnats', 10, 3, 12, 1, 'How many gnats in the ring') },
  buildMesh: (part, kit) => gnatMesh(kit),
  editorGizmo: (part) => { const R = n0(part.props?.outer, 3.5), pts = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; pts.push([Math.sin(a) * R, 0.9, Math.cos(a) * R]); } return gizLine(pts, 0xff6b6b, true); } }, GnatCloud);

// ================================================================== 8. Nutlob: squirrel lobbing acorns to one marked spot
function nutlobMesh(kit) {
  const r = rig(kit, 1.1), I = r.inner;
  I.add(at0(kit.blob(0.38, MW.orange, undefined, 1, 1.1, 0.9), 0, 0, 0));
  const tail = kit.blob(0.32, 0xffb060, undefined, 0.8, 1.7, 0.8); tail.position.set(0, 0.25, -0.45); tail.rotation.x = -0.4; I.add(tail);
  const head = new THREE.Group(); head.position.set(0, 0.8, 0.1); I.add(head); head.add(at0(kit.sphere(0.27, MW.orange), 0, -0.27, 0));
  for (const sx of [-1, 1]) head.add(at0(kit.cone(0.08, 0.2, MW.orange, 6), sx * 0.15, 0.15, 0));
  const face = eyes(kit, 0.07, 0.1); face.position.set(0, 0.08, 0.22); head.add(face);
  const arm = new THREE.Group(); arm.position.set(0.25, 0.55, 0.15); arm.add(at0(kit.cyl(0.05, 0.05, 0.35, MW.orange, 6), 0, 0, 0)); const nut = at0(kit.sphere(0.1, MW.wood), 0, 0.3, 0); arm.add(nut); I.add(arm);
  I.add(windKey(kit)); Object.assign(r, { arm, nut, head }); return r.root;
}
class Nutlob extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.1 }); const p = this.props; this.per = Math.max(0.6, n0(p.period, 2.5)); this.range = Math.max(1, n0(p.range, 6)); this.arc = Math.max(0.3, n0(p.flight, 1.1)); }
  cycleLen() { return this.period(this.per); }
  clockStep(T, dt) {
    const L = this._cycleLen, c = mod(T, L); this.place(this.home.x, this.groundY(this.home.x, this.home.z, this.home.y) ?? this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const n = Math.floor(T / L); if (this._n !== undefined && n !== this._n) this.throwNut(); this._n = n;
    this.wind = L - c < this.warnT ? 1 - (L - c) / Math.max(1e-3, this.warnT) : 0; this.telegraph(this.wind * 0.6);
  }
  throwNut() {
    const g = 20, tf = this.arc, fx = Math.sin(this.homeYaw), fz = Math.cos(this.homeYaw); const from = v1.set(this.pos.x + fx * 0.4, this.pos.y + 1.1, this.pos.z + fz * 0.4);
    const ty = this.groundY(this.home.x + fx * this.range, this.home.z + fz * this.range, this.home.y, 3, 6) ?? this.home.y; const vy = (ty + 0.2 - from.y) / tf + 0.5 * g * tf, vh = this.range / tf;
    try { const e = this.ctx.spawn?.('meadow_acorn_shot', { pos: [from.x, from.y, from.z], rot: 0, yaw: (this.homeYaw * 180) / Math.PI, props: { gravity: g }, vel: [fx * vh, vy, fz * vh] }); if (e) e.owner = this; } catch (e) {}
    this.sfx('throw', { pitch: 1.4, volume: 0.45 }); this.poke(0.5);
  }
  animate() { const a = this.rig.arm; a.rotation.x = -(this.wind || 0) * 1.6 + (this._n !== undefined && this.wind === 0 ? 0.4 : 0); this.rig.nut.visible = (this.wind || 0) > 0.05; }
}
CW({ id: 'meadow_cw_nutlob', label: 'Nutlob', touch: 'S', size: [0.9, 1.1, 0.9], tags: ['squirrel', 'acorn', 'lob', 'thrower', 'projectile', 'arc'],
  description: 'A wind-up squirrel that winds back and lobs an acorn in a high arc on every period, always to the same spot a set distance ahead (the acorn shadow shows it). Never stand on that spot on the beat.',
  props: { period: CN('Throw every (s)', 2.5, 0.6, 20, 0.1, 'Seconds between throws'), range: CN('Throw distance (m)', 6, 1, 20, 0.5, 'Where the acorns land, along its facing'), flight: CN('Flight time (s)', 1.1, 0.3, 3, 0.1, 'Longer = higher arc') },
  buildMesh: (part, kit) => nutlobMesh(kit), editorGizmo: (part) => { const R = n0(part.props?.range, 6), pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push([0, 1.1 + R * 0.5 * 4 * u * (1 - u), u * R]); } return gizLine(pts, 0xffb060); } }, Nutlob);
// the acorn (hidden: spawned by Nutlob). A gravity Seed with an acorn model.
function acornMesh(kit) { const r = rig(kit, 0.4), I = r.inner; I.add(at0(kit.blob(0.16, MW.wood, undefined, 1, 1.2, 1), 0, 0, 0)); I.add(at0(kit.blob(0.17, MW.bark, undefined, 1, 0.5, 1), 0, 0.27, 0)); I.add(at0(kit.cyl(0.02, 0.02, 0.1, MW.bark, 4), 0, 0.42, 0)); return r.root; }
DEFS.push({ id: 'meadow_acorn_shot', category: 'enemies', hidden: true, scaleMode: 'none', franchise: 'meadow', label: 'Lobbed Acorn', description: 'An acorn thrown by a Nutlob: arcs down onto its spot and cracks.', size: [0.4, 0.4, 0.4], tags: TAGS('acorn', 'projectile'), props: {},
  buildMesh: (part, kit) => acornMesh(kit), create: (part, ctx) => new Seed(part, ctx) });

// ================================================================== 9. Mudnose: tunnels toward you, surfaces on its period
function mudMesh(kit) {
  const r = rig(kit, 1), I = r.inner; const hill = mound(kit, 0.6, 0.35); I.add(hill);
  const mole = new THREE.Group(); I.add(mole); mole.add(at0(kit.blob(0.38, 0x6a5a7a, undefined, 1, 1.25, 1), 0, 0, 0));
  const snout = kit.sphere(0.1, MW.pink); snout.position.set(0, 0.55, 0.33); mole.add(snout);
  const face = eyes(kit, 0.05, 0.1); face.position.set(0, 0.8, 0.3); mole.add(face);
  for (const sx of [-1, 1]) mole.add(at0(kit.blob(0.12, MW.pink, undefined, 1.3, 0.4, 1), sx * 0.35, 0.45, 0.2));
  const hat = at0(kit.cyl(0.18, 0.22, 0.12, MW.sun, 10), 0, 0.92, 0); mole.add(hat); mole.add(at0(kit.sphere(0.05, 0xffffff, { emissive: 0xffffaa }), 0, 0.98, 0.18));
  Object.assign(r, { hill, mole }); return r.root;
}
class Mudnose extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 0.95 }); const p = this.props; this.dig = Math.max(0.5, n0(p.dig, 2.5)); this.up = Math.max(0.3, n0(p.up, 1.2)); this.speed = Math.max(0.3, n0(p.speed, 3)); this.leash = Math.max(2, n0(p.leash, 10)); this.surf = false; }
  cycleLen() { return this.period(this.dig + this.up); }
  clockStep(T, dt) {
    const L = this._cycleLen, k = L / (this.dig + this.up), c = mod(T, L), surf = c >= this.dig * k; this.upLeft = surf ? L - c : 0;
    if (surf !== this.surf) { this.surf = surf; if (surf) { this.poke(1); this.sfx('pop', { pitch: 0.8 }); this.fx('dust', this.pos, { count: 8, speed: 3 }); } else this.sfx('dig', { volume: 0.4 }); }
    let x = this.pos.x, z = this.pos.z; const p = this.plr();
    // Integrate only the actual fraction of a step spent underground.
    const digEnd = this.dig*k;
    const buried = t => Math.floor(t/L)*digEnd + Math.min(digEnd,mod(t,L));
    const digDt = Math.min(dt,Math.abs(buried(T)-buried(this._digPrev ?? T-dt)));
    this._digPrev = T;
    if (digDt>0 && p?.pos) { // tunnel toward the hero, never past its leash from home
      const dx = p.pos.x - x, dz = p.pos.z - z, d = Math.hypot(dx, dz); if (d > 0.3) { const s = Math.min(d-.3, this.speed * digDt); x += (dx / d) * s; z += (dz / d) * s; }
      const hx = x - this.home.x, hz = z - this.home.z, hd = Math.hypot(hx, hz); if (hd > this.leash) { x = this.home.x + (hx / hd) * this.leash; z = this.home.z + (hz / hd) * this.leash; }
      if (d > 0.3) this.yawT = Math.atan2(dx, dz);
    }
    const y = this.groundY(x, z, this.pos.y, 1, 3); if (y == null) { x = this.pos.x; z = this.pos.z; }
    this.place(x, y ?? this.pos.y, z, this.yawT ?? this.yaw, dt, { turnRate: 6 });
    this.stompable = surf; this.contactDamage = surf ? 1 : 0; this.noContact = !surf;
    this.telegraph(!surf && L - (c + this.up * k) < this.warnT && c < this.dig * k ? 0.8 : 0);
  }
  animate(dt) { const r = this.rig, up = this.surf ? Math.min(1, (this.up - (this.upLeft || 0)) * 6 + 0.01) : 0; r.mole.position.y = -0.9 + up * 0.9; r.mole.visible = up > 0.02; r.hill.scale.setScalar(this.surf ? 1 : 0.7 + Math.abs(Math.sin(this.t * 10)) * 0.1); }
}
CW({ id: 'meadow_cw_mudnose', label: 'Mudnose', touch: 'S', size: [1.2, 1, 1.2], tags: ['mole', 'burrow', 'chaser', 'tunnel', 'dig', 'under-meadow'],
  description: 'A mole with a miner\'s lamp: while underground it is only a racing molehill that follows you (never further than its leash from home), then it surfaces on its period and snaps. Stomp it while it is up; keep moving while it digs.',
  props: { dig: CN('Digging for (s)', 2.5, 0.5, 20, 0.1, 'Chasing time underground'), up: CN('Surfaced for (s)', 1.2, 0.3, 10, 0.1, 'Time above ground (stompable)'), speed: CN('Dig speed (m/s)', 3, 0.3, 10, 0.1, 'Tunnelling speed'), leash: CN('Leash (m)', 10, 2, 40, 0.5, 'Never strays further than this from its home') },
  buildMesh: (part, kit) => mudMesh(kit),
  editorGizmo: (part) => { const R = n0(part.props?.leash, 10), pts = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; pts.push([Math.sin(a) * R, 0.1, Math.cos(a) * R]); } return gizLine(pts, 0xc98a4b, true); } }, Mudnose);

// ================================================================== 10. Shellguard: snail pacer with a stomp-proof shell
function shellMesh(kit) {
  const r = rig(kit, 1.6), I = r.inner; const foot = kit.blob(0.5, 0x9ad0a0, undefined, 1, 0.45, 2.2); I.add(foot);
  const shell = new THREE.Group(); shell.position.set(0, 0.35, -0.25); I.add(shell);
  shell.add(at0(kit.blob(0.75, MW.orange, undefined, 0.85, 1, 1), 0, 0, 0));
  for (let i = 0; i < 3; i++) { const t = kit.torus(0.55 - i * 0.17, 0.06, 0xffc070); t.rotation.y = Math.PI / 2; t.position.set(0.62, 0.15 - (0.55 - i * 0.17) - 0.06 + 0.6, 0); shell.add(t); const t2 = t.clone(); t2.position.x = -0.62; shell.add(t2); }
  const head = new THREE.Group(); head.position.set(0, 0.35, 0.8); I.add(head); head.add(at0(kit.sphere(0.25, 0x9ad0a0), 0, -0.1, 0));
  const face = eyes(kit, 0.07, 0.11); face.position.set(0, 0.35, 0.18); head.add(face);
  for (const sx of [-1, 1]) { head.add(at0(kit.cyl(0.025, 0.025, 0.35, 0x9ad0a0, 5), sx * 0.1, 0.3, 0)); head.add(at0(kit.sphere(0.05, MW.dark), sx * 0.1, 0.62, 0)); }
  Object.assign(r, { shell, head }); return r.root;
}
class Shellguard extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.7, height: 1.5 }); const p = this.props; this.len = Math.max(0.5, n0(p.range, 6)); this.speed = Math.max(0.1, n0(p.speed, 0.8)); this.hideT = 0; }
  init() { this.tl = buildTimeline([0, this.len], this.len, { speed: this.speed, endWait: 0.8 }); }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    if (this.hideT > 0) { this.hideT -= dt; if (this.hideT <= 0) this.clock.start(); }
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const x = this.home.x + fwdX(this.homeYaw) * r.s, z = this.home.z + fwdZ(this.homeYaw) * r.s;
    const d = r.dir || r.lastDir || 1; this.place(x, this.groundY(x, z, this.pos.y) ?? this.home.y, z, d > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: 3 });
    this.contactDamage = this.hideT > 0 ? 0 : 1;
  }
  onStomp(player, ctx) { if (player?.isPounding) { this.sfx('break', { pitch: 0.9 }); return this.onHit({ kind: 'pound', from: player }, ctx); } this.clangStomp(4); this.hideT = 3; this.clock.stop(); }
  onTouch(player) { if (this.hideT > 0 || !this.playerInFront(0.2)) { this.gentlePush(player, 3); return; } this.hurtPlayer(1); }
  onHit(hit, ctx = this.ctx) { // a hit on the face (from the front) gets through; the shell turns everything else away
    if (hit?.kind !== 'pound' && hit?.kind !== 'explosion' && hit?.kind !== 'star' && hit?.from?.pos) { const p = hit.from.pos; const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dd = Math.hypot(dx, dz) || 1; if ((Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / dd < 0.2) { this.sfx('clang'); this.poke(-0.2); return false; } }
    return super.onHit(hit, ctx);
  }
  animate() { const h = this.hideT > 0 ? 1 : 0; this.rig.head.scale.setScalar(Math.max(0.05, 1 - h)); this.rig.head.visible = h < 1; this.rig.shell.position.y = 0.35 - h * 0.25; }
}
CW({ id: 'meadow_cw_shellguard', label: 'Shellguard Snail', touch: 'SH', combat: true, size: [1.4, 1.6, 2.2], tags: ['snail', 'shell', 'shield', 'trick', 'slow', 'pacer'],
  description: 'A big striped snail pacing its lane. Its shell bounces stomps back (and it hides for a moment, safe to pass); its face bites if you walk into it. Beat it with a ground-pound on the shell or a hit to its face from the front.',
  props: { range: CN('Walk distance (m)', 6, 0.5, 30, 0.5, 'Lane length along its facing'), speed: CN('Speed (m/s)', 0.8, 0.1, 4, 0.05, 'Crawling speed') },
  buildMesh: (part, kit) => shellMesh(kit), editorGizmo: (part) => gizLine([[0, 0.1, 0], [0, 0.1, n0(part.props?.range, 6)]]) }, Shellguard);

// ================================================================== 11. Skimdragon: dragonfly sweeping across a gap at jump height
function dragonMesh(kit) {
  const r = rig(kit, 0.7), I = r.inner;
  for (let i = 0; i < 5; i++) I.add(at0(kit.sphere(0.13 - i * 0.012, i ? MW.blue : 0x2a6ad8), 0, 0.22, 0.35 - i * 0.22));
  const face = eyes(kit, 0.09, 0.09); face.position.set(0, 0.48, 0.42); I.add(face);
  const wings = []; for (const sx of [-1, 1]) for (const z of [0.15, -0.1]) { const w = new THREE.Group(); w.position.set(sx * 0.08, 0.4, z); const f = kit.blob(0.32, 0xdff4ff, { transparent: true, opacity: 0.6 }, 1.8, 0.08, 0.45); f.position.x = sx * 0.55; w.add(f); I.add(w); wings.push(w); }
  I.add(windKey(kit)); Object.assign(r, { wings }); return r.root;
}
class Skimdragon extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.35, height: 0.7 }); const p = this.props; this.span = Math.max(1, n0(p.span, 6)); this.speed = Math.max(0.3, n0(p.speed, 3)); this.alt = n0(p.altitude, 1.4); this.wait = Math.max(0, n0(p.wait, 0.6)); }
  init() { this.tl = buildTimeline([0, this.span], this.span, { speed: this.speed, endWait: this.wait }); }
  cycleLen() { return this.tl.cycle; }
  clockStep(T, dt) {
    const r = evalTimeline(this.tl, T, this._r || (this._r = {})); const lx = r.s - this.span / 2; const [wx, wz] = [lx * Math.cos(this.homeYaw), -lx * Math.sin(this.homeYaw)];
    const d = r.dir || r.lastDir || 1; this.place(this.home.x + wx, this.home.y + this.alt + Math.sin(this.t * 3) * 0.12, this.home.z + wz, this.homeYaw + (d > 0 ? Math.PI / 2 : -Math.PI / 2), dt, { air: true, turnRate: 10 });
    this.telegraph(r.dir === 0 && r.waitLeft < this.warnT ? 0.6 : 0);
  }
  animate() { this.rig.wings.forEach((w, i) => { w.rotation.z = (i < 2 ? 1 : -1) * Math.sin(this.t * 50 + i) * 0.4; }); }
}
CW({ id: 'meadow_cw_skimdragon', label: 'Skimdragon', touch: 'S', size: [1.2, 0.7, 1.2], tags: ['dragonfly', 'gap', 'guard', 'flyer', 'sideways', 'sweep'],
  description: 'A wind-up dragonfly that skims sideways across a gap at exactly jump height, pausing at each side. Time the jump for when it is at the far end, or stomp it on the way over.',
  props: { span: CN('Sweep width (m)', 6, 1, 30, 0.5, 'Left-to-right sweep across the part (centred)'), speed: CN('Speed (m/s)', 3, 0.3, 12, 0.1, 'Flying speed'), altitude: CN('Height (m)', 1.4, 0, 10, 0.1, 'Above the part: 1.4 is a running jump'), wait: CN('Wait at ends (s)', 0.6, 0, 6, 0.1, 'Pause at each side') },
  buildMesh: (part, kit) => dragonMesh(kit), editorGizmo: (part) => { const s = n0(part.props?.span, 6) / 2, h = n0(part.props?.altitude, 1.4); return gizLine([[-s, h, 0], [s, h, 0]]); } }, Skimdragon);

export const CLOCKWORK_DEFS = DEFS;
