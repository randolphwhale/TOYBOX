// realm Wave 4B enemies: ten CLOCKWORK course foes + two reactive foes (docs/V3_WAVE4.md, incl. the 2026-12-18 directive for the
// last four franchises). Every clockwork one extends the shared Clockwork base (src/parts/enemies_more.js): kinematic, no dice, its
// pose a pure function of the behaviour clock (+ the hero, for the ones that react to the hero), so a retry plays the same; Timing
// 'beat' locks a cycle to the level music. None is structural: every one here can be defeated.
//
// Emberhold roster (all realm enemies; pattern x size x course role). "Why this one" = why a maker picks it over every other enemy in
// the game (registry checked 2026-12-18: no other enemy changes the course, the hero's place or other enemies this way).
// | Enemy (id realm_*)         | Movement pattern                                   | Size   | Course role                | Why this one                                                     |
// |----------------------------|----------------------------------------------------|--------|----------------------------|------------------------------------------------------------------|
// | Drawbridge Troll  cw       | winches its own bridge up / down on a rhythm        | large  | timing gate                | the only foe whose defeat REWRITES the course: the bridge stays down |
// | Hex Swapper       cw       | hovers; marks your spot, then swaps places with you | normal | needs-a-trick (displacer)  | the only foe that moves the HERO: swap puzzles across walls / gaps |
// | Drill Sergeant    cw       | barks March / Halt / About-face on a cycle          | normal | conductor (support)        | choreographs OTHER enemies (any franchise) into a readable rhythm |
// | Rune Sentinel     cw       | paces a line; chest rune cycles the four elements   | normal | shield / needs-a-trick     | only the element glowing NOW hurts it: an imbue / spell timing test |
// | Pawn              cw       | one square per step down its file, then PROMOTES    | tiny   | escalating chaser          | becomes a bigger foe if you let it reach the end of its march    |
// | Fuse Sprite       cw       | spark burning along a fuse route, bursts at the end | tiny   | terrain changer (timer)    | blows open breakable walls on a timetable: a route that opens itself |
// | Messenger Page    cw       | waits, sprints to its banner, horns, runs back      | normal | escort / patrol (signal)   | its ARRIVAL fires a wired channel: intercept it or the alarm sounds |
// | Grimoire          cw       | hovering spellbook flipping Frost / Flame / Blank   | normal | stepping-stone maker       | freezes water into floes and melts them on a schedule            |
// | Ladder Crew       cw       | march to the wall, plant a ladder, climb over       | large  | wall-scaler (siege escort) | builds a climbable route up a wall that the hero can use too     |
// | Wyvern Courier    cw       | flies a lap, dives at its mark, CARRIES you onward  | large  | carrier / transport        | grabs the hero and drops them where its route says (pit or ledge) |
// | Mirror Knight              | mirrors the hero across its mirror line, live       | normal | chaser (puzzle)            | you steer it with your own moves: lure it off ledges and into traps |
// | Dozing Ogre                | sleeps; noise (running, landings, bounces) wakes it | giant  | bounceable + area denial   | the only foe driven by how much NOISE you make: tiptoe or bounce |
// | Squire Tin                 | patrol walker, shield up front                      | normal | shield / needs-a-trick     | blunt / behind / stomp only (Wave 2)                             |
// | Gobbin                     | pack that rushes once one spots you                 | tiny   | swarm                      | one spotter wakes the whole pack                                  |
// | Bone Rattler               | walker that clatters back together                  | normal | needs-a-trick              | finish the bone pile with blunt / fire / magic                   |
// | Hex Imp                    | flapping flyer lobbing slow-curse bolts             | tiny   | projectile lobber (status) | being hit makes you sluggish                                      |
// | Bog Slime (+ slimelet)     | hopper that splits when popped                      | normal | swarm (splitter)           | pierce-immune, splits in two                                      |
// | Archer Reed                | keeps its distance, arcing arrows                   | normal | projectile lobber          | long-range pressure with a red glint                              |
// | Mimic Chest                | sits still, wakes up close                          | normal | ambush                     | a reward that bites                                               |
// | Stone Gargoyle             | perched, swoops on what passes below                | normal | ceiling dropper            | strike it after it lands                                          |
// | Bat Swarm                  | whirling cloud of five bats                         | tiny   | area denial (swarm)        | fire / magic scatters it all                                      |
// | Troll Bridgekeeper         | guards a spot, club shockwave                       | large  | gap guard                  | jump the ring, stomp the daze                                     |
// | Banner Bearer / Bard Goblin| support walkers that buff nearby foes               | normal | support                    | take them out first                                               |
// | Cursed Armour              | reassembles unless you carry its helm away          | normal | needs-a-trick (carry)      | a foe you defeat by carrying a part of it                         |
// | Hedge Witch                | keeps away, frog hex                                | normal | projectile lobber (status) | frog form: low jumps                                              |
// | Lantern Knight             | tower shield, burning lantern swing                 | large  | shield / needs-a-trick     | only blunt breaks the shield                                      |
// | Tax Collector              | snatches coins and runs                             | tiny   | thief chaser               | catch him to get the coins back                                   |
// Roles covered: timing gate, displacer, conductor, shield, escalating chaser, terrain changer, escort / patrol, stepping stone,
// wall-scaler, carrier, puzzle chaser, bounceable, area denial, swarm, projectile lobber, ambush, ceiling dropper, gap guard, support.
import * as THREE from 'three';
import { Clockwork, routePath, CWD, ROUTE_PROPS } from '../../parts/enemies_more.js';
import { yawOf } from '../../parts/enemies_base.js';
import { Mech, chanColor } from '../../parts/mech_util.js';
import { box, climbVolume } from '../../collision/shapes.js';
import { C, R, glowMat, RealmFoe, addEyes } from './common.js';

const TAU = Math.PI * 2;
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; };
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const _a = new THREE.Vector3();
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const named = (o, n) => { o.name = n; return o; };
const near = (p, x, y, z, r, h = 1.7) => p && p.pos && !p.dead && Math.hypot(p.pos.x - x, p.pos.z - z) < r + (p.radius ?? 0.4) && y > p.pos.y - 0.4 && y < p.pos.y + h;
const CN = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const CT = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const CB = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const CH = (d = 'A') => ({ type: 'select', label: 'Channel', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: d, tip: 'The signal it turns on' });
const elOf = (h) => { const e = h?.element || (h?.kind === 'fire' ? 'fire' : h?.kind === 'ice' ? 'frost' : h?.kind === 'shock' ? 'storm' : null); return e === 'ice' ? 'frost' : e === 'shock' ? 'storm' : e; };
const EL_COL = { fire: C.ember, frost: C.frost, storm: C.storm, bloom: C.bloom };
const cw = (o) => { const d = CWD({ tier: 1, ...o, tags: ['realm', 'castle', o.sizeClass, o.role, ...(o.tags || [])] }); d.franchise = 'realm'; d.sizeClass = o.sizeClass; d.role = o.role; d.why = o.why; return d; };
function decalRing(kit, r, color, opacity = 0.55, inner = 0.74) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * inner, r, 32).rotateX(-Math.PI / 2), kit.mat(color, { transparent: true, opacity, depthWrite: false }).clone()); // own material: callers fade / recolour it
  m.renderOrder = 2; m.castShadow = false; m.receiveShadow = false; return m;
}
const gLine = (pts, color = 0xff7a2a) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }));
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const sig = (ctx, ch, on) => { try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const spawnHelper = (ctx, type, pos, yaw, props) => { try { return ctx.spawn?.(type, { pos, yawRad: yaw, props }) || null; } catch (e) { return null; } };
function goblinBody(kit, F, s = 1) {
  const g = kit.group();
  g.add(at(kit.blob(0.32 * s, F.m(C.skinGob), undefined, 1, 1.1, 0.9), 0, 0.55 * s, 0));
  g.add(at(kit.box(0.5 * s, 0.32 * s, 0.4 * s, F.m(C.leather)), 0, 0.38 * s, 0));
  for (const sx of [-1, 1]) { g.add(at(kit.cone(0.08 * s, 0.32 * s, F.m(C.skinGob), 4), sx * 0.3 * s, 0.72 * s, 0, 0, 0, -sx * 1.2)); g.add(at(kit.cyl(0.06 * s, 0.07 * s, 0.3 * s, F.m(C.woodDark), 6), sx * 0.12 * s, 0.1 * s, 0)); }
  const e = F.eyes('angry'); e.position.set(0, 0.62 * s, 0.26 * s); e.scale.setScalar(0.45 * s); g.add(e);
  return g;
}

// =====================================================================================================================
// helper parts (hidden): the troll's bridge deck, the grimoire's ice floes, the crew's siege ladder. Plain Mechs, so the hero
// stands / climbs on them (an enemy's own colliders are actor colliders, not ground).
// =====================================================================================================================
class TrollDeck extends Mech {
  constructor(part, ctx) { super(part, ctx); this.a = 0; this.locked = false; this.setAngle(0); }
  setAngle(a) { if (this.locked) a = 0; this.a = a; if (this.refs.pivot) this.refs.pivot.rotation.x = -a; this.setColEnabled(0, a < 0.15); }
  lock() { this.locked = true; this.setAngle(0); }
}
const deckL = (part) => clamp(num(part?.props?.length, 8), 3, 30), deckW = (part) => clamp(num(part?.props?.width, 3.2), 1.5, 8);
const trollDeck = { id: 'realm_troll_deck', category: 'contraptions', label: 'Troll Bridge Deck', hidden: true, franchise: 'realm', size: [3.2, 0.4, 8], scaleMode: 'none', tags: ['realm', 'helper'],
  description: 'The plank deck a Drawbridge Troll winches up and down (placed by the troll)', props: { length: CN('Length', 8, 3, 30, 0.5), width: CN('Width', 3.2, 1.5, 8, 0.1) },
  buildMesh: (part, kit) => { const F = R(kit); const L = deckL(part), W = deckW(part); const g = kit.group(); const pv = named(kit.group(), 'pivot'); pv.position.set(0, 0, 0.6); g.add(pv);
    const n = Math.max(3, Math.round(L / 0.9)); for (let i = 0; i < n; i++) pv.add(at(F.panel(W, 0.3, L / n - 0.06, i % 2 ? C.wood : C.woodDark, 0.03), 0, -0.15, (i + 0.5) * (L / n)));
    for (const sx of [-1, 1]) { pv.add(at(kit.box(0.14, 0.14, L, F.m(0x3d3d48)), sx * (W / 2 - 0.1), 0.02, L / 2)); g.add(at(F.panel(0.5, 2.4, 0.5, 'stone', 0.05), sx * (W / 2 + 0.3), -0.6, 0)); }
    g.userData.refs = { pivot: pv }; return g; },
  colliders: (part) => [box(deckW(part), 0.4, deckL(part), [0, -0.4, 0.6 + deckL(part) / 2])], create: (part, ctx) => new TrollDeck(part, ctx) };

class IceFloe extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = false; this.k = 0; this.perm = false; this.apply(); }
  setOn(on) { if (this.perm) return; this.on = !!on; }
  freezeForGood() { this.perm = true; this.on = true; }
  step(dt) { const t = this.on ? 1 : 0; if (this.k === t) return; this.k = t > this.k ? Math.min(1, this.k + dt / 0.35) : Math.max(0, this.k - dt / 0.5); this.apply(); }
  apply() { const s = Math.max(0.001, this.k); this.object3D.scale.set(s, 1, s); this.object3D.visible = this.k > 0.02; this.setColEnabled(0, this.k > 0.85); }
}
const iceFloe = { id: 'realm_ice_floe', category: 'contraptions', label: 'Spell Ice Floe', hidden: true, franchise: 'realm', size: [2.2, 0.5, 2.2], scaleMode: 'none', tags: ['realm', 'helper', 'ice'],
  description: 'A floe of spell ice frozen by a Grimoire (placed by the book)', props: {},
  buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.cyl(1.1, 0.95, 0.5, kit.mat(0xcff4ff, { transparent: true, opacity: 0.85 }), 7), 0, -0.25, 0)); g.add(at(kit.cyl(0.8, 0.8, 0.04, kit.mat(0xffffff, { emissive: 0x9fe3ff, emissiveIntensity: 0.4 }), 7), 0, 0.01, 0)); return g; },
  colliders: () => [box(2, 0.5, 2, [0, -0.5, 0], { ice: true })], create: (part, ctx) => new IceFloe(part, ctx) };

class SiegeLadder extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.apply(); }
  setUp(k) { this.k = clamp(k, 0, 1); this.apply(); }
  apply() { if (this.refs.pivot) this.refs.pivot.rotation.x = -(1 - this.k) * 1.35; this.object3D.visible = this.k > 0.02; this.setColEnabled(0, this.k > 0.95); }
}
const ladderH = (part) => clamp(num(part?.props?.height, 5), 2, 14);
const siegeLadder = { id: 'realm_siege_ladder_fx', category: 'contraptions', label: 'Siege Ladder', hidden: true, franchise: 'realm', size: [1, 5, 0.6], scaleMode: 'none', tags: ['realm', 'helper', 'ladder', 'climb'],
  description: 'A ladder planted against a wall by a Ladder Crew (placed by the crew)', props: { height: CN('Height', 5, 2, 14, 0.5) },
  buildMesh: (part, kit) => { const F = R(kit); const H = ladderH(part); const g = kit.group(); const pv = named(kit.group(), 'pivot'); g.add(pv);
    for (const sx of [-1, 1]) pv.add(at(kit.box(0.1, H + 0.3, 0.1, F.m(C.wood)), sx * 0.42, (H + 0.3) / 2, 0.35));
    for (let y = 0.35; y < H; y += 0.42) pv.add(at(kit.box(0.84, 0.06, 0.07, F.m(C.woodDark)), 0, y, 0.35));
    g.userData.refs = { pivot: pv }; return g; },
  colliders: (part) => [climbVolume('ladder', 0.9, ladderH(part), 0.5, [0, 0, 0.45])], create: (part, ctx) => new SiegeLadder(part, ctx) };

// =====================================================================================================================
// 1. Drawbridge Troll: sits beside its bridge and winches it up and down. Stomp him while the bridge is DOWN: it stays down.
// =====================================================================================================================
class DrawbridgeTroll extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 2.1 }); const pp = this.props; this.L = deckL(part); this.W = deckW(part); this.down = clamp(num(pp.down, 3), 0.5, 30); this.up = clamp(num(pp.up, 2.5), 0.3, 30); this.helm = this.object3D.getObjectByName('spikes'); this.crank = this.object3D.getObjectByName('crank'); }
  cycleLen() { return this.period(this.down + this.up + 2.4, 8); }
  init() { this.deck = spawnHelper(this.ctx, 'realm_troll_deck', [this.home.x, this.home.y, this.home.z], this.homeYaw, { length: this.L, width: this.W }); }
  clockStep(T, dt) {
    const k = this._cycleLen / (this.down + this.up + 2.4), u = cmod(T, this._cycleLen) / k; let a;
    if (u < this.down) a = 0; else if (u < this.down + 1.2) a = smooth((u - this.down) / 1.2) * 1.45; else if (u < this.down + 1.2 + this.up) a = 1.45; else a = (1 - smooth((u - this.down - 1.2 - this.up) / 1.2)) * 1.45;
    this.deck?.setAngle?.(a);
    const [ox, oz] = LOCAL(this.homeYaw, -(this.W / 2 + 1.1), 0.4);
    this.place(this.home.x + ox, this.home.y, this.home.z + oz, this.homeYaw, dt, { turnRate: Infinity });
    const lowered = a < 0.03; this.stompable = lowered; this.telegraph(u < this.down && u > this.down - this.warnT ? 1 - (this.down - u) / this.warnT : 0);
    if (this.helm) this.helm.visible = !lowered; if (this.crank) this.crank.rotation.x = -a * 3;
  }
  onStomp(player, ctx) { if (!this.stompable) { this.clangStomp(3); this.hurtPlayer(1, 1); return; } super.onStomp(player, ctx); }
  onDeath() { this.deck?.lock?.(); try { this.ctx.game?.toast?.('The drawbridge stays down!'); } catch (e) {} }
}
function buildTroll(part, kit) {
  const F = R(kit); const r = F.rigBase(2.1); const I = r.inner;
  I.add(at(kit.blob(0.95, F.m(C.troll), undefined, 1, 0.95, 0.85), 0, 0.9, 0)); I.add(at(kit.box(1.5, 0.35, 0.9, F.m(C.leather)), 0, 0.55, 0));
  I.add(at(kit.blob(0.48, F.m(C.troll), undefined, 1.1, 0.9, 1), 0, 1.75, 0.25)); I.add(at(kit.blob(0.16, F.m(0x5e7a4e), undefined, 1, 0.8, 1.2), 0, 1.68, 0.7));
  for (const sx of [-1, 1]) { I.add(at(kit.cone(0.08, 0.26, F.m(C.bone), 5), sx * 0.22, 1.42, 0.62, -0.4)); I.add(at(kit.cyl(0.24, 0.3, 0.5, F.m(C.troll), 8), sx * 0.5, 0.1, 0.1)); }
  addEyes(F, r, 'angry', 1.88, 0.66, 0.8);
  const helm = named(kit.group(), 'spikes'); helm.add(at(kit.cyl(0.5, 0.52, 0.18, F.m(C.steelDark), 10), 0, 2.15, 0.2)); for (let i = 0; i < 5; i++) helm.add(at(kit.cone(0.09, 0.4, F.m(C.steel), 5), Math.sin(i * 1.26) * 0.3, 2.42, 0.2 + Math.cos(i * 1.26) * 0.3)); I.add(helm);
  const crank = named(kit.group(), 'crank'); crank.position.set(1.1, 1.0, 0.3); crank.add(at(kit.cyl(0.35, 0.35, 0.3, F.m(C.woodDark), 10), 0, 0, 0, 0, 0, Math.PI / 2)); crank.add(at(kit.box(0.08, 0.7, 0.08, F.m(C.steelDark)), 0.18, 0.3, 0)); I.add(crank);
  I.add(at(kit.cyl(0.12, 0.12, 1.6, F.m(0x3d3d48), 6), 1.1, 1.0, -0.4, Math.PI / 2));
  return r.root;
}

// =====================================================================================================================
// 2. Hex Swapper: an imp on a floating rune hovers out of reach. It marks a hex ring at your feet; still inside when the hex
//    completes, you SWAP places with it. After every cast it sinks, dizzy: the only window to stomp or hit it.
// =====================================================================================================================
class HexSwapper extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.1 }); const pp = this.props; this.P = clamp(num(pp.period, 5), 5, 30); this.range = clamp(num(pp.range, 9), 2, 30); this.hover = clamp(num(pp.hover, 2.6), 1.6, 8); this.contactDamage = 1; this.ring = null; this.spot = null; this._k = -1; }
  cycleLen() { return this.period(this.P, 8); }
  init() { const kit = this.ctx.kit; if (!kit) return; this.mark = this.addFx(decalRing(kit, 1.5, 0xb48cff, 0.6)); this.mark.visible = false; this.mark2 = this.addFx(decalRing(kit, 1.1, 0xb48cff, 0.5)); this.mark2.visible = false; }
  clockStep(T, dt) {
    const P = this._cycleLen, k = Math.floor(T / P), u = T - k * P, p = this.ctx.player;
    if (k !== this._k) { // a cycle ends: resolve the cast of the last one
      if (this._k >= 0 && this.ring) {
        const hx = this.home.x, hz = this.home.z; const gy = this.groundY(hx, hz, this.home.y, 0.5, 3) ?? this.home.y;
        if (p && !p.dead && Math.hypot(p.pos.x - this.ring.x, p.pos.z - this.ring.z) < 1.5 && Math.abs(p.pos.y - this.ring.y) < 2.5) {
          this.spot = this.ring.clone(); try { p.teleport?.(new THREE.Vector3(hx, gy + 0.05, hz)); } catch (e) {}
          this.sfx('warp'); this.fx('magic', this.center(), { count: 16, color: 0xb48cff }); this.fx('magic', this.spot.clone().setY(this.spot.y + 1), { count: 16, color: 0xb48cff });
        } else { this.spot = new THREE.Vector3(hx, gy, hz); this.sfx('pop', { pitch: 0.7 }); }
      } else this.spot = null;
      this.ring = null; this._k = k;
    }
    let x = this.home.x, y = this.home.y + this.hover + Math.sin(T * 2.2) * 0.15, z = this.home.z, dizzy = false;
    if (this.spot && u < 1.6) { x = this.spot.x; y = this.spot.y; z = this.spot.z; dizzy = true; }
    else if (this.spot && u < 2.6) { const f = smooth(u - 1.6); x = this.spot.x + (this.home.x - this.spot.x) * f; z = this.spot.z + (this.home.z - this.spot.z) * f; y = this.spot.y + (this.home.y + this.hover - this.spot.y) * f; }
    const castT = P - 1.6;
    if (u >= castT && !this.ring && p && !p.dead && this.plr() && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) < this.range) { this.ring = p.pos.clone(); this.sfx('cast', { pitch: 0.8 }); }
    if (this.mark) { this.mark.visible = !!this.ring; if (this.ring) { this.mark.position.set(this.ring.x, this.ring.y + 0.05, this.ring.z); this.mark.rotation.y = T * 2; } }
    if (this.mark2) { this.mark2.visible = !!this.ring; if (this.ring) { const gy = this.groundY(this.home.x, this.home.z, this.home.y, 0.5, 3) ?? this.home.y; this.mark2.position.set(this.home.x, gy + 0.05, this.home.z); this.mark2.rotation.y = -T * 2; } }
    this.telegraph(this.ring ? clamp((u - castT) / 1.6, 0, 1) : 0);
    const yaw = p ? yawOf(p.pos.x - x, p.pos.z - z) : this.homeYaw;
    this.place(x, y, z, yaw, dt, { air: !dizzy, turnRate: 8 });
    this.dizzy = dizzy; this.stompable = dizzy; this.combat = dizzy; this.contactDamage = dizzy ? 0 : 1;
    if (this.rig.dizzy) this.rig.dizzy.visible = dizzy;
  }
  onStomp(player, ctx) { if (!this.dizzy) { this.hurtPlayer(1, 1); return; } super.onStomp(player, ctx); }
  animate() { const r = this.object3D.getObjectByName('rune'); if (r) r.rotation.y = this.t * 1.5; }
}
function buildSwapper(part, kit) {
  const F = R(kit); const r = F.rigBase(1.1); const I = r.inner;
  const rune = named(kit.group(), 'rune'); rune.add(at(kit.cyl(0.55, 0.55, 0.08, glowMat(F, C.crystal, 0.6), 6), 0, 0, 0)); rune.add(at(kit.torus(0.42, 0.03, glowMat(F, C.purpleLight, 1)), 0, 0.05, 0, Math.PI / 2)); I.add(rune);
  I.add(at(kit.blob(0.3, F.m(C.purple), undefined, 1, 1.2, 0.9), 0, 0.5, 0)); I.add(at(kit.sphere(0.24, F.m(0x8b5ab8)), 0, 0.88, 0.02));
  for (const sx of [-1, 1]) { I.add(at(kit.cone(0.06, 0.28, F.m(C.night), 4), sx * 0.16, 1.12, 0, 0, 0, -sx * 0.4)); I.add(at(kit.box(0.34, 0.04, 0.2, F.m(C.purpleLight)), sx * 0.34, 0.6, -0.1, 0, 0, sx * 0.5)); }
  addEyes(F, r, 'slit', 0.92, 0.2, 0.5);
  const orb = kit.sphere(0.1, glowMat(F, C.purpleLight, 1.2)); orb.position.set(0.36, 0.72, 0.2); I.add(orb);
  return r.root;
}

// =====================================================================================================================
// 3. Drill Sergeant: on his drum podium he barks orders from a pattern. Every enemy in his radius OBEYS: Halt (frozen in place,
//    clockwork clocks paused), About-face (turned round; clockwork run backwards), March (as normal). Stomp him to dismiss them.
// =====================================================================================================================
const ORDER = { M: ['March!', 0x52d06a], H: ['Halt!', 0xff4d4d], A: ['About face!', 0xffd23f] };
const orders = (pp) => { const s = String(pp?.orders ?? 'MMHA').toUpperCase().replace(/[^MHA]/g, ''); return s.length ? s : 'MMHA'; };
class DrillSergeant extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 1.9 }); const pp = this.props; this.seq = orders(pp); this.slot = clamp(num(pp.slot, 1.5), 0.4, 10); this.R = clamp(num(pp.radius, 8), 2, 40); this.contactDamage = 0; this._i = -1; this.halted = new Set(); this.flag = this.object3D.getObjectByName('flag'); this.ringFx = null; }
  cycleLen() { return this.period(this.slot * this.seq.length, this.seq.length); }
  init() { const kit = this.ctx.kit; if (kit) { this.ringFx = this.addFx(decalRing(kit, this.R, 0xff4d4d, 0.22, 0.97)); } }
  foes() { let l = []; try { l = this.ctx.world?.entitiesInRadius?.(this.pos, this.R, (e) => e && e !== this && e.isEnemy && !e.dead && !e.dying && !e.isBoss && !e.isPlayer) || []; } catch (e) {} return l; }
  release() { for (const e of this.halted) { const c = e.ctrl?.clock || e.clock; try { if (e.isClockwork) c?.start?.(); } catch (er) {} } this.halted.clear(); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const sl = this._cycleLen / this.seq.length, i = Math.floor(cmod(T, this._cycleLen) / sl), o = this.seq[i];
    const left = sl - (cmod(T, this._cycleLen) - i * sl); this.telegraph(left < this.warnT ? 1 - left / this.warnT : 0);
    if (i !== this._i) {
      this._i = i; this.release(); const [txt, col] = ORDER[o];
      if (this.flag) { const m = this.flag.material; if (m?.color) m.color.setHex(col); if (m?.emissive) m.emissive.setHex(col); }
      if (this.ringFx) { this.ringFx.material.color.setHex(col); }
      this.sfx(o === 'H' ? 'whistle' : o === 'A' ? 'horn' : 'blip', { pitch: o === 'M' ? 1.2 : 1 }); this.poke(-0.5); this.fx('ring', this.center(), { size: 2, color: col });
      if (o === 'A') for (const e of this.foes()) { if (e.isClockwork) { try { (e.ctrl?.clock || e.clock)?.reverse?.(); } catch (er) {} } else { e.yaw += Math.PI; e.facing = e.yaw; } e.showAlert?.(0.4); }
      void txt;
    }
    if (this.ringFx) { this.ringFx.position.set(this.home.x, this.home.y + 0.06, this.home.z); this.ringFx.material.opacity = o === 'H' ? 0.35 : 0.15; }
    if (o === 'H') for (const e of this.foes()) {
      if (e.isClockwork) { if (!this.halted.has(e)) { this.halted.add(e); try { (e.ctrl?.clock || e.clock)?.stop?.(); } catch (er) {} e.showAlert?.(0.5); } }
      else { e.stopT = Math.max(e.stopT || 0, dt * 2.5); if (e.body?.vel) { e.body.vel.x = 0; e.body.vel.z = 0; } if (!this.halted.has(e)) { this.halted.add(e); e.showAlert?.(0.5); } }
    }
  }
  onTouch(player) { this.gentlePush(player, 6); }
  onDeath() { this.release(); }
  dispose() { this.release(); super.dispose(); }
  animate() { if (this.flag) this.flag.parent.rotation.z = Math.sin(this.t * 6) * 0.15; }
}
function buildSergeant(part, kit) {
  const F = R(kit); const r = F.rigBase(1.9); const I = r.inner;
  I.add(at(kit.cyl(0.6, 0.6, 0.6, F.m(C.red), 14), 0, 0.3, 0)); I.add(at(kit.torus(0.6, 0.05, F.m(C.gold)), 0, 0.58, 0, Math.PI / 2)); I.add(at(kit.torus(0.6, 0.05, F.m(C.gold)), 0, 0.02, 0, Math.PI / 2));
  I.add(at(kit.blob(0.32, F.m(C.skinGob), undefined, 1, 1.15, 0.9), 0, 1.0, 0)); I.add(at(kit.box(0.6, 0.38, 0.42, F.m(C.purple)), 0, 0.95, 0));
  for (const sx of [-1, 1]) I.add(at(kit.box(0.16, 0.06, 0.2, F.m(C.gold)), sx * 0.3, 1.16, 0));
  I.add(at(kit.cyl(0.24, 0.27, 0.32, F.m(C.night), 10), 0, 1.58, 0)); I.add(at(kit.box(0.5, 0.05, 0.22, F.m(C.night)), 0, 1.43, 0.18)); I.add(at(kit.blob(0.1, F.m(C.red), undefined, 0.6, 1.6, 0.6), 0, 1.82, 0));
  addEyes(F, r, 'angry', 1.32, 0.27, 0.5); I.add(at(kit.blob(0.12, F.m(0x3a2a1a), undefined, 2, 0.5, 0.6), 0, 1.2, 0.3));
  const pole = kit.group(); pole.position.set(0.45, 0.95, 0.1); pole.add(at(kit.cyl(0.03, 0.03, 1.1, F.m(C.wood), 6), 0, 0.55, 0));
  const flag = named(kit.box(0.42, 0.3, 0.03, F.m(0x52d06a, { emissive: 0x52d06a, emissiveIntensity: 0.4 })), 'flag'); flag.position.set(0.22, 0.95, 0); pole.add(flag); I.add(pole);
  return r.root;
}

// =====================================================================================================================
// 4. Rune Sentinel: an armoured statue pacing a line. The rune on its chest cycles fire / frost / storm / bloom on the clock:
//    only a hit of the element glowing NOW hurts it (imbued weapon, element spell or arrow). Everything else clangs.
// =====================================================================================================================
const cycleOf = (pp) => { const l = String(pp?.cycle ?? 'fire,frost,storm,bloom').toLowerCase().split(/[ ,|]+/).map((s) => (s === 'ice' ? 'frost' : s === 'shock' ? 'storm' : s)).filter((s) => EL_COL[s]); return l.length ? l : ['fire', 'frost', 'storm', 'bloom']; };
class RuneSentinel extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 2.1 }); const pp = this.props; this.cyc = cycleOf(pp); this.hold = clamp(num(pp.hold, 3), 0.8, 20); this.range = clamp(num(pp.range, 4), 0, 30); this.v = clamp(num(pp.speed, 1.4), 0.2, 6); this.hp = this.maxHp = clamp(Math.round(num(pp.hp, 3)), 1, 20); this.stompable = false; this.contactDamage = 1; this.rune = this.object3D.getObjectByName('rune'); this._el = null; this._hint = 0; }
  cycleLen() { const walk = this.range > 0 ? 2 * this.range / this.v : 0; return this.period(Math.max(this.hold * this.cyc.length, walk), 4 * this.cyc.length); }
  clockStep(T, dt) {
    const L = this._cycleLen, el = this.cyc[Math.floor(cmod(T, L) / (L / this.cyc.length)) % this.cyc.length];
    const left = L / this.cyc.length - cmod(T, L / this.cyc.length); this.telegraph(left < this.warnT ? 1 - left / this.warnT : 0);
    if (el !== this._el) { this._el = el; if (this.rune?.material) { this.rune.material.color.setHex(EL_COL[el]); this.rune.material.emissive?.setHex(EL_COL[el]); } this.fx('sparkle', this.center(), { count: 6, color: EL_COL[el] }); }
    let s = 0, yaw = this.homeYaw;
    if (this.range > 0) { const walkT = 2 * this.range / this.v, w = cmod(T, walkT) * this.v; s = w < this.range ? w : 2 * this.range - w; if (w >= this.range) yaw += Math.PI; }
    const [ox, oz] = LOCAL(this.homeYaw, 0, s); const x = this.home.x + ox, z = this.home.z + oz; const y = this.groundY(x, z, this.pos.y, 0.8, 2) ?? this.home.y;
    this.place(x, y, z, yaw, dt, { turnRate: 6 });
    if (this.rune) this.rune.material.emissiveIntensity = 0.7 + 0.5 * Math.sin(T * 8) * (left < this.warnT ? 1 : 0.2);
  }
  onStomp() { this.clangStomp(3); this.hurtPlayer(1, 1); }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead) return false;
    if (hit?.kind === 'star' || hit?.kind === 'crush') return super.onHit({ ...hit, kind: 'star' }, ctx);
    if (elOf(hit) !== this._el) { this.sfx('clang'); this.fx('sparkle', this.center(), { count: 6, color: EL_COL[this._el] }); this.poke(-0.15);
      if ((ctx?.time ?? 0) > this._hint) { this._hint = (ctx?.time ?? 0) + 6; try { ctx?.game?.toast?.('Only ' + this._el.toUpperCase() + ' hurts the Rune Sentinel right now'); } catch (e) {} } return false; }
    this.hp -= 1; this.hurtFlash(0.4, EL_COL[this._el]); this.poke(-0.4); this.sfx('sword_hit'); this.fx('magic', this.center(), { count: 12, color: EL_COL[this._el] });
    if (this.hp <= 0) this.die('poof', hit); return true;
  }
}
function buildSentinel(part, kit) {
  const F = R(kit); const r = F.rigBase(2.1); const I = r.inner;
  I.add(at(F.panel(0.9, 0.25, 0.7, 'stone', 0.05), 0, 0.12, 0));
  I.add(at(kit.roundedBox(0.8, 0.95, 0.55, 0.12, F.m(C.steel)), 0, 0.85, 0)); I.add(at(kit.roundedBox(0.95, 0.22, 0.62, 0.08, F.m(C.steelDark)), 0, 1.33, 0));
  const rune = named(kit.box(0.32, 0.32, 0.05, F.m(C.ember, { emissive: C.ember, emissiveIntensity: 0.9 })), 'rune'); rune.position.set(0, 0.92, 0.29); rune.rotation.z = Math.PI / 4; I.add(rune);
  I.add(at(kit.cyl(0.27, 0.3, 0.42, F.m(C.steel), 10), 0, 1.65, 0)); I.add(at(kit.box(0.4, 0.05, 0.1, F.m(0x1b1530)), 0, 1.68, 0.26)); I.add(at(kit.cone(0.1, 0.25, F.m(C.gold), 6), 0, 1.98, 0));
  for (const sx of [-1, 1]) { I.add(at(kit.sphere(0.2, F.m(C.steelDark)), sx * 0.52, 1.25, 0)); I.add(at(kit.cyl(0.09, 0.09, 0.4, F.m(C.steelDark), 6), sx * 0.2, 0.35, 0)); }
  const hb = kit.group(); hb.position.set(0.6, 1.0, 0.15); hb.add(at(kit.cyl(0.035, 0.035, 2.0, F.m(C.wood), 6), 0, 0.2, 0)); hb.add(at(kit.box(0.04, 0.45, 0.3, F.m(C.steel)), 0, 1.05, 0.12)); I.add(hb);
  return r.root;
}

// =====================================================================================================================
// 5. Pawn: a tiny chess pawn stepping one square at a time down its file. If it reaches the end it PROMOTES into a big foe
//    (any enemy id) and a new pawn sets out after the rest. Stomp it on the way.
// =====================================================================================================================
class Pawn extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.32, height: 0.75 }); const pp = this.props; this.cells = clamp(Math.round(num(pp.cells, 6)), 1, 30); this.step = clamp(num(pp.step, 2), 0.5, 8); this.per = clamp(num(pp.period, 1.2), 0.3, 10); this.rest = clamp(num(pp.rest, 3), 0, 60); this.becomes = String(pp.becomes || 'realm_lantern_knight'); this.contactDamage = 0; this._k = -1; this.promoted = null; this.crown = this.object3D.getObjectByName('crown'); }
  cycleLen() { return this.period(this.cells * this.per + 1.2 + this.rest, this.cells + 4); }
  clockStep(T, dt) {
    const k0 = this._cycleLen / (this.cells * this.per + 1.2 + this.rest), u = cmod(T, this._cycleLen) / k0, n = Math.floor(T / this._cycleLen);
    if (n !== this._k) { this._k = n; this._spawned = false; this.object3D.visible = true; this.noContact = false; this.rig.base.scale.setScalar(1); if (n > 0) this.fx('poof', this.center(), { count: 6 }); }
    const march = this.cells * this.per; let d = 0, hop = 0, show = true, grow = 0;
    if (u < march) { const i = Math.floor(u / this.per), f = (u - i * this.per) / this.per; const m = f < 0.45 ? 0 : smooth((f - 0.45) / 0.55); d = (i + m) * this.step; hop = Math.sin(m * Math.PI) * 0.45; this.telegraph(f > 0.3 && f < 0.45 ? (f - 0.3) / 0.15 : 0); }
    else if (u < march + 1.2) { d = this.cells * this.step; grow = (u - march) / 1.2; }
    else { d = this.cells * this.step; show = false; }
    if (grow > 0) { this.rig.base.scale.setScalar(1 + grow * 0.8); if (this.crown) this.crown.visible = true; this.glow = grow; if (!this._g) { this._g = 1; this.sfx('charge_up'); } } else { this._g = 0; if (this.crown) this.crown.visible = false; }
    if (!show && !this._spawned) { this._spawned = true; this.promote(); }
    this.object3D.visible = show; this.noContact = !show;
    const [ox, oz] = LOCAL(this.homeYaw, 0, d); const x = this.home.x + ox, z = this.home.z + oz; const gy = this.groundY(x, z, this.pos.y, 0.8, 2) ?? this.home.y;
    this.place(x, gy + hop, z, this.homeYaw, dt, { turnRate: Infinity, air: hop > 0.02 });
  }
  promote() {
    this.rig.base.scale.setScalar(1); this.glow = 0;
    if (this.promoted && this.promoted.alive !== false && !this.promoted.dead) return; // one promoted foe at a time
    this.fx('sparkle', this.center(), { count: 20, color: C.gold }); this.sfx('powerup', { pitch: 0.7 });
    try { this.promoted = this.ctx.spawn?.(this.becomes, { pos: [this.pos.x, this.pos.y, this.pos.z], yawRad: this.homeYaw }) || null; } catch (e) { this.promoted = null; }
  }
}
function buildPawn(part, kit) {
  const F = R(kit); const r = F.rigBase(0.75); const I = r.inner;
  I.add(at(kit.cyl(0.3, 0.34, 0.14, F.m(C.cream), 14), 0, 0.07, 0)); I.add(at(kit.cyl(0.14, 0.24, 0.34, F.m(C.cream), 12), 0, 0.3, 0)); I.add(at(kit.cyl(0.2, 0.2, 0.05, F.m(C.cream), 12), 0, 0.48, 0));
  I.add(at(kit.sphere(0.17, F.m(C.cream)), 0, 0.62, 0)); addEyes(F, r, 'round', 0.64, 0.15, 0.35);
  I.add(at(kit.box(0.04, 0.5, 0.04, F.m(C.wood)), 0.26, 0.4, 0.05)); I.add(at(kit.cone(0.05, 0.12, F.m(C.steel), 4), 0.26, 0.7, 0.05));
  const crown = named(kit.group(), 'crown'); for (let i = 0; i < 5; i++) crown.add(at(kit.cone(0.04, 0.12, glowMat(F, C.gold, 0.6), 4), Math.sin(i * 1.26) * 0.12, 0.83, Math.cos(i * 1.26) * 0.12)); crown.visible = false; I.add(crown);
  return r.root;
}

// =====================================================================================================================
// 6. Fuse Sprite: a spark that burns along a fuse cord (its route). At the end of the cord it BURSTS: it hurts what is near
//    and breaks Emberhold breakable walls, gates and crates in its radius. Then it relights at the start. Stomp it to snuff it.
// =====================================================================================================================
class FuseSprite extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.6 }); const pp = this.props; this.v = clamp(num(pp.speed, 2.5), 0.3, 20); this.rest = clamp(num(pp.rest, 3), 0, 60); this.blastR = clamp(num(pp.blast, 2.5), 0.5, 10); this.dmg = clamp(num(pp.damage, 2), 0, 20); this.contactDamage = 1; this._k = -1; }
  init() {
    this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.Lp = Math.max(0.5, this.path?.length || 1);
    const kit = this.ctx.kit; if (!kit || !this.path) return; const pts = []; const q = {}; for (let s = 0; s <= this.Lp + 1e-6; s += 0.4) { this.path.at(Math.min(s, this.Lp), q); const y = this.groundY(q.x, q.z, q.y, 1, 3) ?? q.y; pts.push([q.x, y + 0.06, q.z]); }
    this.cord = this.addFx(gLine(pts, 0x5e3b1e)); this.cord.material.depthTest = true;
    this.keg = this.addFx(at(kit.cyl(0.32, 0.32, 0.55, kit.mat(0x8a5a2e), 10), pts[pts.length - 1][0], pts[pts.length - 1][1] + 0.27, pts[pts.length - 1][2]));
  }
  cycleLen() { return this.period(this.Lp / this.v + 0.3 + this.rest, 8); }
  clockStep(T, dt) {
    if (!this.path) { this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt); return; }
    const k0 = this._cycleLen / (this.Lp / this.v + 0.3 + this.rest), u = cmod(T, this._cycleLen) / k0, n = Math.floor(T / this._cycleLen), run = this.Lp / this.v;
    if (n !== this._k) { this._k = n; this._boom = false; }
    const s = Math.min(this.Lp, u * this.v), q = this.path.at(s, this._q || (this._q = {})); const y = this.groundY(q.x, q.z, q.y, 1, 3) ?? q.y;
    this.place(q.x, y, q.z, this.homeYaw, dt, { turnRate: Infinity });
    this.telegraph(u > run - this.warnT && u < run ? 1 - (run - u) / this.warnT : 0);
    if (u >= run && !this._boom) { this._boom = true; this.blast(); }
    const show = u < run; this.object3D.visible = show; this.noContact = !show; if (this.keg) this.keg.visible = u < run + 0.05 || u > run + Math.min(1, this.rest);
    if (show && ((T * 10) | 0) !== ((this._tt || 0) | 0)) { this._tt = T * 10; this.fx('ember', this.center(), { count: 1, color: C.flame }); }
  }
  blast() {
    const c = this.pos.clone(); this.fx('explode', c, { count: 18 }); this.sfx('explode'); this.shake(0.25, 300);
    const p = this.ctx.player; if (p && !p.dead && p.pos.distanceTo(c) < this.blastR + 0.5 && this.dmg > 0) this.hurtPlayer(1, 2, c);
    let list = []; try { list = this.ctx.world?.entitiesInRadius?.(c, this.blastR + 1.5, (e) => e && e !== this && !e.isPlayer && typeof e.onHit === 'function') || []; } catch (e) {}
    for (const e of list) { try { e.onHit({ kind: 'explosion', damage: this.dmg, from: this, pos: c, dir: e.pos.clone().sub(c).setY(0).normalize(), realmBlast: true }, this.ctx); } catch (er) {} }
  }
}
function buildFuse(part, kit) {
  const F = R(kit); const r = F.rigBase(0.6); const I = r.inner;
  I.add(at(kit.sphere(0.2, glowMat(F, C.flame, 1.3)), 0, 0.3, 0)); I.add(at(kit.cone(0.16, 0.38, glowMat(F, C.ember, 1), 7), 0, 0.55, 0));
  for (let i = 0; i < 5; i++) I.add(at(kit.cone(0.035, 0.18, glowMat(F, C.storm, 1.2), 4), Math.sin(i * 1.26) * 0.2, 0.32, Math.cos(i * 1.26) * 0.2, Math.cos(i * 1.26) * 1.2, 0, -Math.sin(i * 1.26) * 1.2));
  addEyes(F, r, 'angry', 0.33, 0.17, 0.35);
  return r.root;
}

// =====================================================================================================================
// 7. Messenger Page: waits by its post, sprints its route to the far banner and blows a horn there: its Channel turns ON
//    (shut gates, wake spawners, start a siege). Latched by default. Then it runs home and goes again. Stomp it on the way.
// =====================================================================================================================
class Messenger extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.3 }); const pp = this.props; this.L = clamp(num(pp.length, 12), 1, 80); this.v = clamp(num(pp.speed, 5), 0.5, 14); this.wait = clamp(num(pp.wait, 3), 0, 60); this.ch = String(pp.channel || 'A'); this.latch = pp.latch !== false && pp.latch !== 'false'; this.contactDamage = 0; this._k = -1; }
  init() { const kit = this.ctx.kit; if (!kit) return; const F = R(kit); const [ox, oz] = LOCAL(this.homeYaw, 0, this.L + 0.8); const g = kit.group(); g.add(at(kit.cyl(0.05, 0.05, 2.6, F.m(C.wood), 6), 0, 1.3, 0)); g.add(at(kit.box(0.04, 0.7, 0.9, F.m(chanColor(this.ch), { emissive: chanColor(this.ch), emissiveIntensity: 0.25 })), 0, 2.2, 0.45));
    const gy = this.groundY(this.home.x + ox, this.home.z + oz, this.home.y, 1, 3) ?? this.home.y; g.position.set(this.home.x + ox, gy, this.home.z + oz); g.rotation.y = this.homeYaw; this.banner = this.addFx(g); }
  cycleLen() { return this.period(this.wait + 2 * this.L / this.v + 1, 8); }
  clockStep(T, dt) {
    const run = this.L / this.v, k0 = this._cycleLen / (this.wait + 2 * run + 1), u = cmod(T, this._cycleLen) / k0, n = Math.floor(T / this._cycleLen);
    if (n !== this._k) { this._k = n; this._horn = false; if (!this.latch && n > 0) sig(this.ctx, this.ch, false); }
    let s = 0, yaw = this.homeYaw;
    if (u < this.wait) { s = 0; this.telegraph(u > this.wait - this.warnT ? 1 - (this.wait - u) / this.warnT : 0); }
    else if (u < this.wait + run) s = (u - this.wait) * this.v;
    else if (u < this.wait + run + 1) { s = this.L; if (!this._horn) { this._horn = true; this.sfx('horn'); this.fx('ring', this.center(), { size: 3, color: chanColor(this.ch) }); sig(this.ctx, this.ch, true); try { this.ctx.events?.emit?.('realmAlarm', { entity: this, channel: this.ch }); } catch (e) {} } }
    else { s = this.L - (u - this.wait - run - 1) * this.v; yaw += Math.PI; }
    const [ox, oz] = LOCAL(this.homeYaw, 0, clamp(s, 0, this.L)); const x = this.home.x + ox, z = this.home.z + oz; const y = this.groundY(x, z, this.pos.y, 0.8, 2) ?? this.home.y;
    this.place(x, y, z, yaw, dt, { turnRate: 14 });
  }
  onTouch(player) { this.gentlePush(player, 5); }
  animate() { const sp = Math.hypot(this.body.vel.x, this.body.vel.z); this.rig.inner.rotation.z = Math.sin(this.t * 16) * 0.08 * Math.min(1, sp / 3); }
}
function buildMessenger(part, kit) {
  const F = R(kit); const r = F.rigBase(1.3); const I = r.inner;
  I.add(at(kit.cyl(0.26, 0.3, 0.55, F.m(C.gold), 10), 0, 0.5, 0)); I.add(at(kit.box(0.56, 0.3, 0.06, F.m(C.purple)), 0, 0.55, 0.27));
  I.add(at(kit.sphere(0.25, F.m(0xf2c8a0)), 0, 1.0, 0)); I.add(at(kit.cyl(0.26, 0.2, 0.14, F.m(C.purple), 10), 0, 1.2, 0)); I.add(at(kit.blob(0.08, F.m(C.red), undefined, 0.6, 1.6, 0.6), 0.15, 1.33, -0.05, 0, 0, -0.5));
  addEyes(F, r, 'round', 1.02, 0.22, 0.45);
  for (const sx of [-1, 1]) I.add(at(kit.cyl(0.07, 0.08, 0.28, F.m(C.night), 6), sx * 0.12, 0.12, 0));
  const horn = kit.group(); horn.position.set(-0.3, 0.75, 0.15); horn.add(at(kit.cone(0.1, 0.4, F.m(C.gold), 8), 0, 0, 0.1, Math.PI / 2)); I.add(horn);
  return r.root;
}

// =====================================================================================================================
// 8. Grimoire: a flying spellbook over water. Its pages turn on the clock: FROST freezes a row of ice floes ahead of it (stand on
//    them), FLAME melts them and rings the book with fire, BLANK lets it sink low: the window to stomp or hit it. Beat it and its
//    floes stay frozen for good.
// =====================================================================================================================
const PAGES = { frost: [C.frost, 'frost'], flame: [C.ember, 'flame'], blank: [C.parchment, 'blank'] };
class Grimoire extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.8 }); const pp = this.props; this.n = clamp(Math.round(num(pp.floes, 4)), 1, 12); this.gap = clamp(num(pp.spacing, 2.6), 2, 8); this.tF = clamp(num(pp.frost, 4), 0.5, 30); this.tB = clamp(num(pp.flame, 2), 0.5, 30); this.tN = clamp(num(pp.blank, 2), 0.5, 30); this.hover = clamp(num(pp.hover, 2.6), 1.2, 8); this.floes = []; this.page = this.object3D.getObjectByName('page'); this._p = null; }
  cycleLen() { return this.period(this.tF + this.tB + this.tN, 12); }
  init() { for (let i = 0; i < this.n; i++) { const [ox, oz] = LOCAL(this.homeYaw, 0, 1.8 + i * this.gap); const f = spawnHelper(this.ctx, 'realm_ice_floe', [this.home.x + ox, this.home.y + 0.12, this.home.z + oz], this.homeYaw, {}); if (f) this.floes.push(f); }
    const kit = this.ctx.kit; if (kit) { this.fire = this.addFx(decalRing(kit, 2.2, C.ember, 0.7, 0.55)); this.fire.visible = false; } }
  clockStep(T, dt) {
    const k0 = this._cycleLen / (this.tF + this.tB + this.tN), u = cmod(T, this._cycleLen) / k0;
    const pg = u < this.tF ? 'frost' : u < this.tF + this.tB ? 'flame' : 'blank'; const end = pg === 'frost' ? this.tF : pg === 'flame' ? this.tF + this.tB : this.tF + this.tB + this.tN;
    this.telegraph(end - u < this.warnT ? 1 - (end - u) / this.warnT : 0);
    if (pg !== this._p) { this._p = pg; for (const f of this.floes) f.setOn?.(pg === 'frost'); this.sfx(pg === 'frost' ? 'freeze' : pg === 'flame' ? 'fire' : 'ui_page'); if (this.page?.material) { this.page.material.color.setHex(PAGES[pg][0]); this.page.material.emissive?.setHex(pg === 'blank' ? 0 : PAGES[pg][0]); } }
    if (pg === 'frost' && end - u < this.warnT) for (const f of this.floes) if (f.object3D) f.object3D.position.y = f.pos.y + Math.sin(T * 60) * 0.03;
    const low = pg === 'blank' ? smooth(Math.min(u - this.tF - this.tB, end - u) / 0.5) : 0; const y = this.home.y + this.hover - low * (this.hover - 1.0) + Math.sin(T * 2) * 0.12;
    this.place(this.home.x, y, this.home.z, this.homeYaw, dt, { air: true, turnRate: Infinity });
    this.stompable = pg === 'blank'; this.combat = pg === 'blank'; this.contactDamage = pg === 'flame' ? 1 : 0;
    if (this.fire) { this.fire.visible = pg === 'flame'; this.fire.position.set(this.home.x, this.home.y + 0.08, this.home.z); this.fire.rotation.y = T * 3; }
    if (pg === 'flame') { const p = this.ctx.player; if (p && !p.dead && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) < 2.3 && p.pos.y < y + 1 && p.pos.y > this.home.y - 0.5) this.hurtPlayer(1, 1.5); if (((T * 8) | 0) !== this._ff) { this._ff = (T * 8) | 0; this.fx('ember', _a.set(this.home.x + Math.sin(T * 7) * 2, this.home.y + 0.3, this.home.z + Math.cos(T * 7) * 2), { count: 2, color: C.ember }); } }
  }
  onStomp(player, ctx) { if (!this.stompable) { this.clangStomp(2); if (this.contactDamage) this.hurtPlayer(1, 1); return; } super.onStomp(player, ctx); }
  onDeath() { for (const f of this.floes) f.freezeForGood?.(); }
  animate() { if (this.page) this.page.rotation.z = Math.sin(this.t * 5) * 0.2; }
}
function buildGrimoire(part, kit) {
  const F = R(kit); const r = F.rigBase(0.8); const I = r.inner;
  for (const sx of [-1, 1]) { I.add(at(kit.roundedBox(0.62, 0.1, 0.8, 0.03, F.m(C.purple)), sx * 0.33, 0.35, 0, 0, 0, sx * 0.25)); I.add(at(kit.box(0.56, 0.06, 0.72, F.m(C.cream)), sx * 0.3, 0.42, 0, 0, 0, sx * 0.25)); }
  I.add(at(kit.cyl(0.06, 0.06, 0.82, F.m(C.gold), 8), 0, 0.3, 0, Math.PI / 2));
  const page = named(kit.box(0.5, 0.03, 0.7, F.m(C.frost, { emissive: C.frost, emissiveIntensity: 0.6 })), 'page'); page.position.set(0.05, 0.5, 0); I.add(page);
  I.add(at(kit.box(0.14, 0.14, 0.04, glowMat(F, C.gold, 0.8)), -0.33, 0.35, 0.41)); addEyes(F, r, 'slit', 0.5, 0.42, 0.45);
  return r.root;
}

// =====================================================================================================================
// 9. Ladder Crew: two goblins march a siege ladder to the wall ahead (Reach), plant it, scramble up and over. The planted ladder
//    stays a while: the hero can climb it too. Stomp the crew on the march and the ladder falls with them.
// =====================================================================================================================
class LadderCrew extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.8, height: 1.2 }); const pp = this.props; this.reach = clamp(num(pp.reach, 6), 2, 40); this.H = clamp(num(pp.height, 5), 2, 14); this.v = clamp(num(pp.speed, 1.6), 0.3, 8); this.stay = clamp(num(pp.stay, 6), 0, 60); this.rest = clamp(num(pp.rest, 2), 0, 60); this.carried = this.object3D.getObjectByName('carried'); this.contactDamage = 1; this._k = -1; }
  init() { const [ox, oz] = LOCAL(this.homeYaw, 0, this.reach); const gy = this.groundY(this.home.x + ox * 0.9, this.home.z + oz * 0.9, this.home.y, 1, 3) ?? this.home.y; this.ladder = spawnHelper(this.ctx, 'realm_siege_ladder_fx', [this.home.x + ox, gy, this.home.z + oz], this.homeYaw + Math.PI, { height: this.H }); }
  dur() { return (this.reach - 1) / this.v + 1 + 1.8 + this.stay + 0.6 + this.rest; }
  cycleLen() { return this.period(this.dur(), 16); }
  clockStep(T, dt) {
    const march = (this.reach - 1) / this.v, k0 = this._cycleLen / this.dur(), u = cmod(T, this._cycleLen) / k0, n = Math.floor(T / this._cycleLen);
    if (n !== this._k) { this._k = n; if (n > 0) this.fx('poof', this.center(), { count: 8 }); }
    let s = 0, y = 0, show = true, up = 0;
    if (u < march) s = u * this.v;
    else if (u < march + 1) { s = this.reach - 1; up = smooth(u - march); }
    else if (u < march + 2.8) { s = this.reach - 1; up = 1; y = smooth((u - march - 1) / 1.8) * this.H; }
    else if (u < march + 2.8 + this.stay) { s = this.reach - 1; up = 1; show = false; }
    else if (u < march + 3.4 + this.stay) { s = this.reach - 1; up = 1 - smooth((u - march - 2.8 - this.stay) / 0.6); show = false; }
    else { show = false; }
    this.ladder?.setUp?.(up); if (this.carried) this.carried.visible = up < 0.02;
    const [ox, oz] = LOCAL(this.homeYaw, 0, s); const x = this.home.x + ox, z = this.home.z + oz; const gy = this.groundY(x, z, this.home.y, 0.8, 2) ?? this.home.y;
    this.place(x, gy + y, z, this.homeYaw, dt, { turnRate: Infinity, air: y > 0 });
    this.object3D.visible = show; this.noContact = !show || y > 0.5; this.telegraph(u > march - this.warnT && u < march ? 1 - (march - u) / this.warnT : 0);
  }
  onDeath() { this.ladder?.setUp?.(0); }
  animate() { const w = this.object3D.getObjectByName('crew'); if (w) w.position.y = Math.abs(Math.sin(this.t * 9)) * 0.06; }
}
function buildCrew(part, kit) {
  const F = R(kit); const r = F.rigBase(1.2); const I = r.inner; const crew = named(kit.group(), 'crew'); I.add(crew);
  for (const z of [-0.7, 0.7]) crew.add(at(goblinBody(kit, F, 1.1), 0.35, 0, z));
  const lad = named(kit.group(), 'carried'); lad.position.set(-0.05, 0.95, 0.3);
  for (const sx of [-1, 1]) lad.add(at(kit.box(0.08, 0.08, 4.2, F.m(C.wood)), sx * 0.35, 0, 0)); for (let z = -1.9; z <= 1.9; z += 0.42) lad.add(at(kit.box(0.7, 0.05, 0.06, F.m(C.woodDark)), 0, 0, z));
  crew.add(lad); return r.root;
}

// =====================================================================================================================
// 10. Wyvern Courier: a saddled wyvern flying its lap high overhead. Once a lap it dives at its mark (a shadow ring that darkens
//     first): stand in the ring and it SNATCHES you and carries you along its route, dropping you after Carry of the lap. Low in
//     the dive is the only time it can be stomped or hit.
// =====================================================================================================================
class WyvernCourier extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.9, height: 1.0 }); const pp = this.props; this.alt = clamp(num(pp.alt, 5), 2.5, 30); this.v = clamp(num(pp.speed, 5), 1, 20); this.carryF = clamp(num(pp.carry, 0.5), 0.1, 0.95); this.contactDamage = 0; this.held = false; this._k = -1; this.wings = [this.object3D.getObjectByName('wl'), this.object3D.getObjectByName('wr')]; }
  init() {
    const pp = this.props; this.path = routePath(this.ctx, { ...this.part, props: { shape: 'circle', radius: 7, ...pp } }, this.home, this.homeYaw); this.Lp = Math.max(4, this.path?.length || 40);
    const q = this.path.at(0, {}); this.spot = new THREE.Vector3(q.x, this.groundY(q.x, q.z, q.y, 1, 6) ?? q.y, q.z);
    const kit = this.ctx.kit; if (kit) { this.mark = this.addFx(decalRing(kit, 1.6, 0x1b1530, 0.5, 0)); this.mark.position.set(this.spot.x, this.spot.y + 0.05, this.spot.z); }
  }
  cycleLen() { return this.period(this.Lp / this.v, 16); }
  clockStep(T, dt) {
    if (!this.path) return;
    const L = this._cycleLen, k0 = L / (this.Lp / this.v), u = cmod(T, L) / k0, n = Math.floor(T / L), s = u * this.v, p = this.ctx.player;
    const q = this.path.at(s, this._q || (this._q = {})); const tg = this.path.tangentAt(s, this._tg || (this._tg = {}));
    const dtd = Math.min(s, this.Lp - s) / this.v; const dive = dtd < 1.2 ? smooth(1 - dtd / 1.2) : 0; // 0 high .. 1 at the mark
    const y = this.spot.y + 1.4 + (this.alt - 1.4) * (1 - dive);
    if (n !== this._k) { // the snatch moment
      this._k = n;
      if (p && !p.dead && !p.held && !p._holds?.size && !(this._borrowGrace > this.ctx.time) && !this.held && n > 0 && Math.hypot(p.pos.x - this.spot.x, p.pos.z - this.spot.z) < 1.6 && p.pos.y > this.spot.y - 0.5 && p.pos.y < this.spot.y + 2.6) { this.held = true; try { p.hold?.('realm_wyvern', { hide: false }); } catch (e) {} this.sfx('roar', { pitch: 1.4 }); }
    }
    if (this.held && (s > this.carryF * this.Lp || !p || p.dead)) { this.held = false; try { p?.release?.('realm_wyvern'); if (p?.vel) p.vel.set(tg.x * 3, -2, tg.z * 3); } catch (e) {} this.sfx('whoosh'); }
    this.place(q.x, y, q.z, Math.hypot(tg.x, tg.z) > 1e-4 ? yawOf(tg.x, tg.z) : this.yaw, dt, { air: true, turnRate: 6 });
    if (this.held && p) { p.pos.set(q.x, y - 1.7, q.z); p.vel?.set(0, 0, 0); }
    if (this.mark) { const near = dtd < 1.6 && dtd >= 0; this.mark.material.opacity = near ? 0.2 + 0.5 * (1 - dtd / 1.6) : 0.12; }
    this.telegraph(dtd < 0.8 && s > this.Lp / 2 ? 1 - dtd / 0.8 : 0);
    const low = dive > 0.6 && !this.held; this.stompable = low; this.combat = low; this.noContact = this.held;
  }
  onStomp(player, ctx) { if (!this.stompable) { this.clangStomp(2.5); return; } super.onStomp(player, ctx); }
  onDeath() { if (this.held) { this.held = false; try { this.ctx.player?.release?.('realm_wyvern'); } catch (e) {} } }
  dispose() { if (this.held) { try { this.ctx.player?.release?.('realm_wyvern'); } catch (e) {} } super.dispose(); }
  animate() { const f = Math.sin(this.t * 7) * 0.5; if (this.wings[0]) this.wings[0].rotation.z = f; if (this.wings[1]) this.wings[1].rotation.z = -f; }
}
function buildWyvern(part, kit) {
  const F = R(kit); const r = F.rigBase(1.0); const I = r.inner;
  I.add(at(kit.blob(0.55, F.m(C.green), undefined, 0.8, 0.7, 1.6), 0, 0.5, 0)); I.add(at(kit.blob(0.3, F.m(C.leaf), undefined, 0.9, 0.8, 1.3), 0, 0.75, 1.0));
  I.add(at(kit.cone(0.18, 1.3, F.m(C.green), 6), 0, 0.45, -1.3, -Math.PI / 2)); addEyes(F, r, 'angry', 0.85, 1.3, 0.5);
  for (const sx of [-1, 1]) { I.add(at(kit.cone(0.05, 0.25, F.m(C.bone), 4), sx * 0.14, 1.0, 0.9, -0.6)); const w = named(kit.group(), sx < 0 ? 'wl' : 'wr'); w.position.set(sx * 0.4, 0.7, 0); w.add(at(kit.box(1.6, 0.05, 0.9, F.m(C.moss)), sx * 0.8, 0, 0)); w.add(at(kit.box(1.6, 0.07, 0.07, F.m(C.woodDark)), sx * 0.8, 0.02, 0.42)); I.add(w); }
  I.add(at(kit.box(0.6, 0.12, 0.7, F.m(C.leather)), 0, 0.98, 0)); I.add(at(kit.box(0.5, 0.4, 0.05, F.m(C.purple)), 0, 0.85, -0.38));
  for (const sx of [-1, 1]) I.add(at(kit.cone(0.06, 0.3, F.m(C.bone), 4), sx * 0.25, 0.05, 0.2, Math.PI));
  return r.root;
}

// =====================================================================================================================
// 11. Mirror Knight (reactive): a knight of polished silver standing on the far side of its mirror line (the line through the
//     part, across its facing). It moves as your mirror image, live, and its mirror shield turns every blow. It does not look
//     where it steps: walk it off a ledge, into lava or a pit, or into a Fuse Sprite's blast.
// =====================================================================================================================
class MirrorKnight extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.6, hp: 1 }); const pp = this.props; this.range = clamp(num(pp.range, 12), 3, 40); this.vmax = clamp(num(pp.speed, 6), 1, 12); this.nx = Math.sin(this.homeYaw); this.nz = Math.cos(this.homeYaw); this.heavy = true; this.diveable = false; }
  block(hit) { return !['explosion', 'crush', 'star'].includes(hit?.kind); }
  act(dt) {
    const p = this.plr(); let tx = this.home.x, tz = this.home.z, fy = this.homeYaw + Math.PI;
    if (p && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) < this.range * 1.6) {
      const d = (p.pos.x - this.home.x) * this.nx + (p.pos.z - this.home.z) * this.nz;
      tx = p.pos.x - 2 * d * this.nx; tz = p.pos.z - 2 * d * this.nz;
      const fx = Math.sin(p.yaw ?? 0), fz = Math.cos(p.yaw ?? 0), fd = fx * this.nx + fz * this.nz; fy = yawOf(fx - 2 * fd * this.nx, fz - 2 * fd * this.nz);
      if (!this._mirroring) { this._mirroring = true; this.showAlert(0.5); }
      if ((p.vel?.y ?? 0) > 5 && !p.grounded && this.body.grounded) { this.body.vel.y = p.vel.y; this.body.grounded = false; }
    } else this._mirroring = false;
    let vx = (tx - this.pos.x) * 8, vz = (tz - this.pos.z) * 8; const sp = Math.hypot(vx, vz); if (sp > this.vmax) { vx *= this.vmax / sp; vz *= this.vmax / sp; }
    this.body.vel.x = vx; this.body.vel.z = vz; this.yaw = fy; this.facing = fy;
    if (this.pos.y < this.home.y - 3.5) this.die('launch', { kind: 'crush', dir: new THREE.Vector3(0, -1, 0) });
  }
  animate() { const sp = Math.hypot(this.body.vel.x, this.body.vel.z); this.rig.inner.rotation.z = Math.sin(this.t * 12) * 0.05 * Math.min(1, sp / 3); this.eyeAnim(this.rig.root.userData.eyes); }
}
function buildMirrorKnight(part, kit) {
  const F = R(kit); const r = F.rigBase(1.6); const I = r.inner; const silver = F.m(0xe8eef6, { metalness: 0.6, roughness: 0.25 });
  I.add(at(kit.roundedBox(0.62, 0.7, 0.42, 0.12, silver), 0, 0.75, 0)); I.add(at(kit.cyl(0.25, 0.27, 0.38, silver, 12), 0, 1.33, 0)); I.add(at(kit.box(0.36, 0.05, 0.1, F.m(0x1b1530)), 0, 1.36, 0.23));
  I.add(at(kit.cone(0.06, 0.4, F.m(C.crystal), 6), 0, 1.7, 0)); addEyes(F, r, 'glow', 1.36, 0.25, 0.4);
  for (const sx of [-1, 1]) I.add(at(kit.cyl(0.08, 0.09, 0.42, silver, 8), sx * 0.15, 0.2, 0));
  const sh = kit.group(); sh.position.set(-0.42, 0.8, 0.28); sh.add(at(kit.cyl(0.34, 0.34, 0.05, F.m(0xdfe9ff, { metalness: 0.9, roughness: 0.05, emissive: 0x6070a0, emissiveIntensity: 0.25 }), 16), 0, 0, 0, Math.PI / 2)); sh.add(at(kit.torus(0.34, 0.03, F.m(C.gold)), 0, 0, 0.02)); I.add(sh);
  const sw = kit.group(); sw.position.set(0.42, 0.7, 0.1); sw.add(at(kit.box(0.06, 0.8, 0.03, silver), 0, 0.4, 0)); sw.add(at(kit.box(0.24, 0.05, 0.06, F.m(C.gold)), 0, 0, 0)); I.add(sw);
  return r.root;
}

// =====================================================================================================================
// 12. Dozing Ogre (reactive): a giant asleep in its spot. Its belly is a big springboard, but every NOISE near it fills its sleep
//     meter: running, hard landings, belly bounces, a missed swing. Walk slowly and it never stirs. Full meter: it wakes, roars
//     and spins its club round twice, then yawns back to sleep. A hit on a SLEEPING ogre is a sneak attack (triple damage).
// =====================================================================================================================
class DozingOgre extends RealmFoe {
  constructor(part, ctx) { super(part, ctx, { radius: 1.5, height: 3.2, hp: 6 }); const pp = this.props; this.hear = clamp(num(pp.hearing, 10), 2, 40); this.sens = clamp(num(pp.sensitivity, 1), 0.2, 4); this.noise = 0; this.heavy = true; this.contactDamage = 0; this.awake = 0; this._pAir = false; this._fall = 0;
    this.club = this.object3D.getObjectByName('club'); this.zz = this.object3D.getObjectByName('zz'); this.meter = this.object3D.getObjectByName('meter'); this.meterBar = this.object3D.getObjectByName('meterBar'); }
  add(n) { if (this.awake > 0) return; this.noise = Math.min(1.2, this.noise + n * this.sens); this.poke(-0.12); }
  act(dt) {
    this.stopH(dt, 40); const p = this.plr();
    if (this.awake > 0) {
      this.awake -= dt; const t = 4.2 - this.awake; // 0..0.9 roar, 0.9..2.9 two spins, 2.9..4.2 yawn
      if (t < 0.9) { this.glow = 0.6; if (!this._roar) { this._roar = true; this.sfx('boss_roar', { pitch: 1.2 }); this.shake(0.2, 400); this.showAlert(0.8); } }
      else if (t < 2.9) { const a = (t - 0.9) * Math.PI; this.yaw = this.homeYaw + a * 2; if (this.club) this.club.rotation.z = -1.3;
        if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 4.6 * this.sc && Math.abs(this.playerDY()) < 2.2) this.hurtPlayer(1, 3);
        if (((t * 6) | 0) !== this._sw) { this._sw = (t * 6) | 0; this.sfx('swing', { pitch: 0.6 }); } }
      else { this.yaw = this.homeYaw; if (this.club) this.club.rotation.z = 0; this.glow = 0; }
      if (this.awake <= 0) { this.awake = 0; this.noise = 0; this._roar = false; this.contactDamage = 0; }
      return;
    }
    if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < this.hear * this.sc) {
      const hs = Math.hypot(p.vel?.x || 0, p.vel?.z || 0);
      if (p.grounded && hs > 5.2) this.add(dt * 0.4 * (hs / 7));
      if (!p.grounded) { this._pAir = true; this._fall = Math.min(this._fall, p.vel?.y || 0); }
      else if (this._pAir) { this._pAir = false; if (this._fall < -9) this.add(0.25); this._fall = 0; }
    }
    this.noise = Math.max(0, this.noise - dt * 0.06);
    if (this.noise >= 1) { this.awake = 4.2; this.contactDamage = 1; }
  }
  onStomp(player, ctx) { if (this.awake > 0) { this.hurtPlayer(1, 2); return; } this.bouncePlayer(15); this.sfx('bounce', { pitch: 0.6 }); this.poke(-0.6); this.add(0.4); }
  onTouch(player) { if (this.awake > 0 && this.contactDamage) this.hurtPlayer(1, 2); }
  onHit(hit, ctx = this.ctx) {
    if (this.dying || this.dead || !hit) return;
    if (hit.kind === 'stomp') return;
    const sleeping = this.awake <= 0; if (sleeping && hit.kind !== 'star') { hit = { ...hit, damage: (hit.damage ?? 1) * 3 }; this.fx('star', this.center(), { count: 10, color: C.gold }); this.sfx('crit'); }
    super.onHit(hit, ctx); if (!this.dead && sleeping) { this.noise = 1; this.awake = 4.2; this.contactDamage = 1; }
  }
  animate(dt) {
    const asleep = this.awake <= 0; this.rig.inner.scale.y = 1 + (asleep ? Math.sin(this.t * 1.6) * 0.03 : 0);
    if (this.zz) { this.zz.visible = asleep; this.zz.position.y = 3.3 + ((this.t * 0.5) % 1) * 0.6; }
    if (this.meter) { const k = Math.min(1, this.noise); this.meter.scale.set(Math.max(0.01, k), 1, 1); this.meter.visible = asleep && k > 0.02; this.meterBar?.material?.color?.setHex(k > 0.7 ? 0xff4d4d : k > 0.4 ? 0xffc23a : 0x8fd06a); }
  }
}
function buildOgre(part, kit) {
  const F = R(kit); const r = F.rigBase(3.2); const I = r.inner;
  I.add(at(kit.blob(1.45, F.m(0x9a8a6a), undefined, 1.1, 0.8, 1), 0, 1.15, 0)); I.add(at(kit.blob(1.0, F.m(0xc8b890), undefined, 1.1, 0.75, 0.6), 0, 1.25, 0.55));
  I.add(at(kit.blob(0.7, F.m(0x9a8a6a), undefined, 1.1, 0.95, 1), 0, 2.45, 0.2)); I.add(at(kit.blob(0.22, F.m(0x7a6a4a), undefined, 1.2, 0.8, 1), 0, 2.4, 0.85));
  addEyes(F, r, 'button', 2.62, 0.8, 0.9);
  I.add(at(kit.cone(0.55, 0.9, F.m(C.red), 10), 0, 3.1, 0.05, -0.3)); I.add(at(kit.sphere(0.16, F.m(C.cream)), 0, 3.5, -0.25));
  for (const sx of [-1, 1]) { I.add(at(kit.cyl(0.4, 0.45, 0.8, F.m(0x9a8a6a), 10), sx * 0.8, 0.25, 0)); I.add(at(kit.blob(0.35, F.m(0x9a8a6a), undefined, 0.8, 1.6, 0.8), sx * 1.5, 1.4, 0.1, 0, 0, sx * 0.4)); }
  I.add(at(kit.box(2.5, 0.35, 1.9, F.m(C.leather)), 0, 0.6, 0));
  const club = named(kit.group(), 'club'); club.position.set(1.9, 0.9, 0.3); club.add(at(kit.cyl(0.15, 0.32, 2.2, F.m(C.woodDark), 8), 0, 0.9, 0)); for (let i = 0; i < 4; i++) club.add(at(kit.cone(0.07, 0.25, F.m(C.steel), 4), Math.sin(i * 1.57) * 0.3, 1.7, Math.cos(i * 1.57) * 0.3, Math.cos(i * 1.57) * 1.4, 0, -Math.sin(i * 1.57) * 1.4)); I.add(club);
  const zz = named(kit.group(), 'zz'); for (let i = 0; i < 3; i++) zz.add(at(kit.box(0.22 - i * 0.04, 0.05, 0.03, kit.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.4 })), 0.6 + i * 0.25, i * 0.3, 0.3, 0, 0, 0.6)); I.add(zz);
  const meter = named(kit.group(), 'meter'); meter.position.set(-0.6, 3.9, 0); const bar = named(kit.box(1.2, 0.12, 0.05, kit.mat(0x8fd06a, { emissive: 0x404040 })), 'meterBar'); bar.position.x = 0.6; meter.add(bar); I.add(meter);
  I.add(at(kit.box(1.3, 0.2, 0.03, kit.mat(0x1b1530)), 0, 3.9, -0.03));
  return r.root;
}

// =====================================================================================================================
// defs
// =====================================================================================================================
const RP = ROUTE_PROPS;
const ringGz = (r, c) => () => { const pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([Math.sin(a) * r, 0.1, Math.cos(a) * r]); } return gLine(pts, c); };
const lineGz = (len, c) => () => gLine([[0, 0.1, 0], [0, 0.1, len]], c);
export const ENEMIES2 = [
  cw({ id: 'realm_cw_drawbridge_troll', label: 'Drawbridge Troll', touch: 'SH', size: [2.2, 2.4, 1.8], sizeClass: 'large', role: 'timing gate', tags: ['troll', 'bridge', 'drawbridge', 'moat'],
    why: 'the only foe whose defeat rewrites the course (its bridge stays down)',
    description: 'A troll who winches his own drawbridge up and down on a rhythm (place the part at the near end of a gap: the bridge runs ahead for Length). Cross while it is down. Stomp him while the bridge is DOWN and it stays down for good; while it is up his spiked helm hurts.',
    props: { length: CN('Bridge length (m)', 8, 3, 30, 0.5, 'How far the deck reaches across the gap'), width: CN('Bridge width (m)', 3.2, 1.5, 8, 0.1), down: CN('Down time (s)', 3, 0.5, 30, 0.25, 'How long the bridge lies flat'), up: CN('Up time (s)', 2.5, 0.3, 30, 0.25, 'How long it stays raised') },
    buildMesh: buildTroll, create: (part, ctx) => new DrawbridgeTroll(part, ctx), editorGizmo: (part) => lineGz(deckL(part) + 0.6, 0xffb02e)() }),
  cw({ id: 'realm_cw_hex_swapper', label: 'Hex Swapper', touch: 'SH', size: [1, 1.1, 1], sizeClass: 'normal', role: 'needs a trick', tags: ['imp', 'magic', 'teleport', 'swap'],
    why: 'the only enemy that moves the hero: a hostile (or helpful) teleporter',
    description: 'An imp on a floating rune, out of reach. Near the end of each cycle it marks a purple hex ring at your feet: still inside when the hex completes and you SWAP places with it (across walls, over gaps, into trouble). Then it sinks, dizzy, for a moment: stomp or hit it then.',
    props: { period: CN('Cycle (s)', 5, 5, 30, 0.5, 'One hex every cycle'), range: CN('Range (m)', 9, 2, 30, 0.5, 'It only marks a hero this close to it'), hover: CN('Hover height (m)', 2.6, 1.6, 8, 0.1) },
    buildMesh: buildSwapper, create: (part, ctx) => new HexSwapper(part, ctx), editorGizmo: (part) => ringGz(num(part?.props?.range, 9), 0xb48cff)() }),
  cw({ id: 'realm_cw_drill_sergeant', label: 'Drill Sergeant', touch: 'S', size: [1.3, 1.9, 1.3], sizeClass: 'normal', role: 'conductor', tags: ['goblin', 'commander', 'orders', 'support', 'rhythm'],
    why: 'choreographs other enemies of any world into a readable rhythm',
    description: 'A goblin sergeant on a drum podium barking orders from his pattern (M March, H Halt, A About face), one per slot. Every enemy within Radius obeys: on Halt they freeze in place (clockwork clocks pause), on About face they turn round (clockwork runs backwards). Harmless himself; stomp him to dismiss the squad.',
    props: { orders: CT('Orders', 'MMHA', 'One letter per slot: M march, H halt, A about face'), slot: CN('Seconds per order', 1.5, 0.4, 10, 0.1), radius: CN('Radius (m)', 8, 2, 40, 0.5, 'Enemies this close obey him') },
    buildMesh: buildSergeant, create: (part, ctx) => new DrillSergeant(part, ctx), editorGizmo: (part) => ringGz(num(part?.props?.radius, 8), 0xff4d4d)() }),
  cw({ id: 'realm_cw_rune_sentinel', label: 'Rune Sentinel', touch: 'H', size: [1.2, 2.1, 1], sizeClass: 'normal', role: 'shield', tags: ['statue', 'element', 'rune', 'imbue', 'knight'],
    why: 'only the element glowing on its chest right now hurts it',
    description: 'An armoured statue pacing its line; the rune on its chest cycles through the elements on a clock (fire, frost, storm, bloom). Only a hit of the element glowing NOW hurts it: an imbued weapon (Element Fonts), an element spell or arrow. Everything else clangs off; its halberd hurts.',
    props: { cycle: CT('Element cycle', 'fire,frost,storm,bloom', 'Elements in order (fire, frost, storm, bloom)'), hold: CN('Seconds per element', 3, 0.8, 20, 0.25), range: CN('Pace distance (m)', 4, 0, 30, 0.5, '0 = stands still'), speed: CN('Speed (m/s)', 1.4, 0.2, 6, 0.1), hp: CN('Hits to break', 3, 1, 20, 1) },
    buildMesh: buildSentinel, create: (part, ctx) => new RuneSentinel(part, ctx), editorGizmo: (part) => lineGz(num(part?.props?.range, 4), 0xff7a2a)() }),
  cw({ id: 'realm_cw_pawn', label: 'Pawn', touch: 'S', size: [0.7, 0.8, 0.7], sizeClass: 'tiny', role: 'escalating chaser', tags: ['chess', 'pawn', 'promote', 'march'],
    why: 'becomes a bigger foe if it is allowed to finish its march',
    description: 'A tiny wooden chess pawn hopping one square at a time down its file (Squares x Square size ahead). If it reaches the end it PROMOTES into a big foe (Becomes: any enemy id; one at a time), and a new pawn sets out after the rest. Stomp it on the way.',
    props: { cells: CN('Squares', 6, 1, 30, 1), step: CN('Square size (m)', 2, 0.5, 8, 0.25), period: CN('Seconds per square', 1.2, 0.3, 10, 0.1), rest: CN('Rest before the next pawn (s)', 3, 0, 60, 0.5), becomes: CT('Becomes', 'realm_lantern_knight', 'The enemy part id it promotes into') },
    buildMesh: buildPawn, create: (part, ctx) => new Pawn(part, ctx), editorGizmo: (part) => lineGz(num(part?.props?.cells, 6) * num(part?.props?.step, 2), 0xf2e6c8)() }),
  cw({ id: 'realm_cw_fuse_sprite', label: 'Fuse Sprite', touch: 'SH', size: [0.6, 0.7, 0.6], sizeClass: 'tiny', role: 'terrain changer', tags: ['fuse', 'bomb', 'spark', 'breakable', 'siege', 'timer'],
    why: 'opens (or blows up) the course on a timetable: breaks walls in its blast',
    description: 'A spark burning along its fuse cord (the route). At the end of the cord it BURSTS by the powder keg: it hurts anything in Blast radius and breaks Emberhold breakable walls, gates and crates there (and any foe). Then it relights at the start after Rest. Stomp it to snuff the fuse.',
    props: { ...RP(10), speed: CN('Burn speed (m/s)', 2.5, 0.3, 20, 0.1), blast: CN('Blast radius (m)', 2.5, 0.5, 10, 0.25), damage: CN('Blast damage', 2, 0, 20, 1, 'Damage to walls and foes'), rest: CN('Relight after (s)', 3, 0, 60, 0.5) },
    buildMesh: buildFuse, create: (part, ctx) => new FuseSprite(part, ctx), editorGizmo: (part) => lineGz(num(part?.props?.length, 10), 0xffc23a)() }),
  cw({ id: 'realm_cw_messenger', label: 'Messenger Page', touch: 'S', size: [0.8, 1.3, 0.8], sizeClass: 'normal', role: 'escort / patrol', tags: ['page', 'alarm', 'signal', 'runner', 'siege'],
    why: 'its arrival fires a wired signal: catch it before the alarm sounds',
    description: 'A page with a horn who waits by his post, then sprints his route to the far banner and blows the horn: his Channel turns ON (wire it to shut gates, start Wave Spawners, raise a siege). Latched: the alarm stays on. Then he runs back and goes again. Stomp him on the way; he never hurts.',
    props: { length: CN('Run length (m)', 12, 1, 80, 0.5), speed: CN('Speed (m/s)', 5, 0.5, 14, 0.25), wait: CN('Wait at the post (s)', 3, 0, 60, 0.5), channel: CH('A'), latch: CB('Alarm stays on', true, 'Off: the channel is on only until his next run') },
    buildMesh: buildMessenger, create: (part, ctx) => new Messenger(part, ctx), editorGizmo: (part) => lineGz(num(part?.props?.length, 12), 0xff4d4d)() }),
  cw({ id: 'realm_cw_grimoire', label: 'Grimoire', touch: 'SH', size: [1.2, 0.9, 1], sizeClass: 'normal', role: 'stepping stone maker', tags: ['book', 'spell', 'ice', 'water', 'moat', 'magic'],
    why: 'builds and removes footing on water on a schedule',
    description: 'A flying spellbook over water (place the part on the water surface). Its pages turn on the clock: FROST freezes a row of ice floes ahead of it (stand on them), FLAME melts them and rings the book with fire, BLANK lets it sink low: the only time to stomp or hit it. Beat it and its floes stay frozen for good.',
    props: { floes: CN('Floes', 4, 1, 12, 1), spacing: CN('Floe spacing (m)', 2.6, 2, 8, 0.1), frost: CN('Frost page (s)', 4, 0.5, 30, 0.25), flame: CN('Flame page (s)', 2, 0.5, 30, 0.25), blank: CN('Blank page (s)', 2, 0.5, 30, 0.25), hover: CN('Hover height (m)', 2.6, 1.2, 8, 0.1) },
    buildMesh: buildGrimoire, create: (part, ctx) => new Grimoire(part, ctx), editorGizmo: (part) => lineGz(1.8 + (num(part?.props?.floes, 4) - 0.5) * num(part?.props?.spacing, 2.6), 0x9fe3ff)() }),
  cw({ id: 'realm_cw_ladder_crew', label: 'Ladder Crew', touch: 'SH', size: [1.6, 1.3, 2.2], sizeClass: 'large', role: 'wall scaler', tags: ['goblin', 'ladder', 'siege', 'climb', 'wall'],
    why: 'builds a climbable route up a wall, for the hero too',
    description: 'Two goblins march a siege ladder to the wall ahead (Reach), plant it, scramble up and over. The ladder stays planted for Stays (s): the hero can climb it too. The ladder end hurts on the march; stomp the crew before they plant it and the ladder falls with them.',
    props: { reach: CN('Reach (m)', 6, 2, 40, 0.5, 'Distance to the wall face'), height: CN('Ladder height (m)', 5, 2, 14, 0.5), speed: CN('March speed (m/s)', 1.6, 0.3, 8, 0.1), stay: CN('Ladder stays (s)', 6, 0, 60, 0.5), rest: CN('Next crew after (s)', 2, 0, 60, 0.5) },
    buildMesh: buildCrew, create: (part, ctx) => new LadderCrew(part, ctx), editorGizmo: (part) => lineGz(num(part?.props?.reach, 6), 0x8a5a2e)() }),
  cw({ id: 'realm_cw_wyvern_courier', label: 'Wyvern Courier', touch: 'S', size: [3.4, 1.2, 3], sizeClass: 'large', role: 'carrier', tags: ['wyvern', 'dragon', 'flying', 'carry', 'transport'],
    why: 'grabs the hero and carries them along its route to a drop point',
    description: 'A saddled wyvern flying its lap (Circle round the part, or a Track) high overhead. Once a lap it dives at its mark (the dark ring at the route start, which darkens first): stand in the ring and it SNATCHES you and carries you along its route, dropping you after Carry of the lap (on a ledge... or over a pit). Only low in the dive can it be stomped or hit.',
    props: { shape: { type: 'select', label: 'Route', options: ['circle', 'loop', 'track'], default: 'circle', tip: 'Circle round the part, a rectangle, or a Path Track' }, radius: CN('Circle radius (m)', 7, 2, 40, 0.5), width: CN('Loop width (m)', 12, 2, 64, 0.5), depth: CN('Loop depth (m)', 8, 2, 64, 0.5), track: CT('Track name', '', 'A Path Track to fly (Route = Track)'),
      alt: CN('Flying height (m)', 5, 2.5, 30, 0.5), speed: CN('Speed (m/s)', 5, 1, 20, 0.25), carry: CN('Carry (share of the lap)', 0.5, 0.1, 0.95, 0.05) },
    buildMesh: buildWyvern, create: (part, ctx) => new WyvernCourier(part, ctx), editorGizmo: (part) => ringGz(num(part?.props?.radius, 7), 0x2f7a3a)() }),
];
const reactive = (o) => ({ category: 'enemies', scaleMode: 'uniform', tier: 1, franchise: 'realm', ...o, tags: ['realm', 'castle', o.sizeClass, o.role, ...(o.tags || [])] });
export const REACTIVE = [
  reactive({ id: 'realm_mirror_knight', label: 'Mirror Knight', size: [1, 1.7, 0.8], sizeClass: 'normal', role: 'chaser', tags: ['knight', 'mirror', 'puzzle', 'reflect'],
    why: 'you steer it with your own movement: lure it off ledges and into traps',
    description: 'A silver knight on the far side of its mirror line (the line through the part, across its facing). It moves as your mirror image, live, and even copies your jumps; its mirror shield turns every blow. It never looks where it steps: walk it off a ledge, into a pit or lava, or into a blast. Touching it hurts.',
    props: { range: CN('Range (m)', 12, 3, 40, 0.5, 'It mirrors a hero this close to its line'), speed: CN('Top speed (m/s)', 6, 1, 12, 0.25) },
    buildMesh: buildMirrorKnight, create: (part, ctx) => new MirrorKnight(part, ctx), editorGizmo: () => gGroup(gLine([[-6, 0.1, 0], [6, 0.1, 0]], 0xdfe9ff), gLine([[0, 0.1, 0], [0, 0.1, 1.5]], 0xdfe9ff)) }),
  reactive({ id: 'realm_dozing_ogre', label: 'Dozing Ogre', size: [3.2, 3.6, 2.4], sizeClass: 'giant', role: 'bounceable', tags: ['ogre', 'giant', 'sleep', 'noise', 'stealth', 'bounce'],
    why: 'the only foe driven by how much noise the hero makes',
    description: 'A giant asleep in its spot. Its belly is a big springboard, but noise nearby fills the meter over its head: running, hard landings, belly bounces. Walk slowly and it never stirs. Full meter: it wakes, roars and spins its club round twice, then yawns back to sleep. A hit on a SLEEPING ogre is a sneak attack (triple damage).',
    props: { hearing: CN('Hearing (m)', 10, 2, 40, 0.5), sensitivity: CN('Light sleeper', 1, 0.2, 4, 0.1, 'Higher = wakes sooner') },
    buildMesh: buildOgre, create: (part, ctx) => new DozingOgre(part, ctx), editorGizmo: (part) => ringGz(num(part?.props?.hearing, 10), 0x8fd06a)() }),
];
export const HELPERS = [trollDeck, iceFloe, siegeLadder];
