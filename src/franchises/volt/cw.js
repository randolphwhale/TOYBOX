// volt Wave 4: eleven CLOCKWORK obstacle-course enemies for Voltage City (docs/V3_WAVE4.md user directives, incl. the 2026-12-18 one:
// no mechanical repeats of ANY enemy in the game, and a reason to pick each one). Original designs. Every one extends the shared
// Clockwork base (src/parts/enemies_more.js): kinematic, no dice. Poses are pure functions of the behaviour clock T = ctx.time, of the
// MUSIC beat clock (beatClock(ctx).beats: these follow the song, so a level's BPM re-times them), or of where the hero is standing
// (Mirror Mime), so every attempt plays the same.
//
// Roster (pattern x size x course role). Touch: S stomp it, B bounce, P ride it, H harmful, X not defeatable by design (def.structural).
// | Enemy           | Movement pattern                                           | Size   | Course role            | Touch  | Why a maker picks it over every other enemy in the game
// |-----------------|------------------------------------------------------------|--------|------------------------|--------|--------------------------------------------------------
// | Mirror Mime     | stands where YOUR reflection is across its mirror line     | normal | chaser (mirror)        | H, S*  | the only foe the hero steers like a puppet: walk so its reflection is pinned at its stage edge, then stomp it while it glitches
// | Bass Drop       | 16-step drum pattern on the song's bars                    | giant  | ceiling crusher        | X      | the only crusher programmed like a drum machine (x...x.x.) and locked to the music: syncopated drops, count-in lights
// | Laser Jumprope  | beam spins round the axis between two posts, on the beat   | normal | timing gate            | H, S   | the only gate you clear by JUMPING it as it skims the floor or running UNDER it at the top; offset rows make a skipping rhythm
// | Beat Bouncer    | sways in a doorway to the beat; only on-beat hits count    | large  | shield / needs a trick | S x3   | the only foe beaten by rhythm: off-beat hits bounce off and he shoves you out; three hits ON the beat and he dances aside
// | Glitch Swapper  | patrols; every N beats swaps places with a nearby hero     | normal | transporter (swap)     | S      | the only foe that moves YOU: lure it to a high ledge and let it swap you up there, or dodge its ring when it would drop you in a pit
// | Speed Camera    | fixed gantry reading the speed of whoever passes under     | large  | speed gate             | X      | the only hazard that punishes going SLOW: sprint, grind or dash through for Flow; creep through and it zaps
// | Sign Spinner    | four-sided billboard turns a quarter on the beat           | giant  | wall-run gate          | X      | the only enemy that is a wall-run surface: run along it while its arrow face shows; spikes or a blank wall come next
// | Neon Centipede  | crawls a lane and back; a light pulse runs down its back   | large  | platform you ride      | P, S   | the only ride whose danger travels along its own body: hop segment to segment ahead of the pulse; stomp the dark head
// | Courier Swarm   | drones stream across a gap on a timetable, sink under you  | tiny   | stepping stones        | P X    | the only stepping stones that sink while you stand on them: they force a hop rhythm and punish waiting
// | Ping & Pong     | two paddle bots volley a plasma ball over a gap on beats   | normal | gap guard              | B, S   | the only gap guard you can ride (bounce off the ball mid-arc) or defeat with its own shot (hit the ball back with {attack})
// | Pixel Flock     | eight pixels: a solid bridge on even bars, a stinging cloud on odd bars | tiny | swarm         | S each | the only swarm that is a bridge half the time; every pixel you pop leaves a hole in tomorrow's bridge
import { strikeBtn } from '../../input/strike.js';
import * as THREE from 'three';
import { roundContact } from '../../parts/clockworkContacts.js';
import { Clockwork, CWD, ROUTE_PROPS, routePath } from '../../parts/enemies_more.js';
import { levelBpm, pingpong } from '../../systems/behaviors.js';
import { beatClock } from '../../systems/music.js';
import { yawOf } from '../../parts/enemies_base.js';
import { ball, at } from '../../parts/enemies_models.js';
import { box as boxCollider } from '../../collision/shapes.js';
import { VF, C, glowM, ghostM, neonBar, neonRing } from './models.js';
import { addFlow } from './flow.js';

const TAU = Math.PI * 2;
const cmod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; };
const smooth = (t) => t * t * (3 - 2 * t);
const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const TOLOCAL = (yaw, dx, dz) => [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const named = (o, n) => { o.name = n; return o; };
const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const live = (p) => p && p.pos && !p.dead;
const near = (p, x, y, z, r, h = 1.7) => live(p) && Math.hypot(p.pos.x - x, p.pos.z - z) < r + (p.radius ?? 0.4) && y > p.pos.y - 0.3 && y < p.pos.y + h;
// the song position in beats (the level's beat clock; falls back to ctx.time at the level BPM)
export const beatsOf = (ctx) => { try { const b = beatClock(ctx).beats; if (Number.isFinite(b)) return b; } catch (e) { /* no clock */ } return ((ctx?.time || 0) * levelBpm(ctx)) / 60; };
const cw = (o) => {
  const d = CWD({ tier: 1, franchise: 'volt', ...o, tags: ['volt', 'neon', o.sizeClass, o.role, ...(o.tags || [])] });
  d.sizeClass = o.sizeClass; d.role = o.role; d.whyPick = o.why;
  if (o.structural) { d.clockwork = true; d.structural = 'structural clockwork: part of the course (a blast or a power star still breaks it)'; d.tags = [...new Set([...d.tags, 'structural'])]; }
  return d;
};
function gLine(pts, color = 0x2ff3ff, closed = false) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); if (closed && v.length) v.push(v[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }));
}
const gGroup = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const fwdLine = (len, color) => gLine([[0, 0.1, 0], [0, 0.1, len]], color);
const rig = (kit, h) => { const F = VF(kit); const r = F.rigBase(h); return { F, r, I: r.inner }; };
const eyes = (F, I, style, x, y, z, s = 1) => { const e = F.eyes(style); e.position.set(x, y, z); e.scale.setScalar(s); I.add(e); return e; };
const decal = (kit, w, d, c, o = 0.45) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), kit.mat(typeof c === 'number' ? c : C[c], { emissive: typeof c === 'number' ? c : C[c], emissiveIntensity: 0.6, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 2; m.castShadow = false; return m; };
const structuralHit = (self, hit, ctx) => (hit && (hit.kind === 'explosion' || hit.kind === 'star') ? Clockwork.prototype.onHit.call(self, hit, ctx) : (self.sfx('clang', { pitch: 0.7 }), self.poke(-0.1), false));
// player speed: a ride's speed when mounted (grind rails, boards), else the horizontal velocity
const heroSpeed = (p) => { const m = p?.mounted; if (m) { const v = m.vel || m.body?.vel; if (v) return Math.hypot(v.x, v.z); return Math.abs(m.speed ?? m.v ?? 0); } return Math.hypot(p?.vel?.x ?? 0, p?.vel?.z ?? 0); };

// =====================================================================================================================
// 1. Mirror Mime: stands where your reflection is (across its mirror line = the part's local X axis); pin it to glitch it
// =====================================================================================================================
class MirrorMime extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.5 }); const pp = this.props; this.W = clamp(num(pp.width, 8), 2, 40); this.D = clamp(num(pp.depth, 6), 1, 40); this.R = clamp(num(pp.range, 14), 3, 60); this.stunFor = clamp(num(pp.stun, 2.5), 0.5, 10); this.pin = 0; this.stun = 0; this.stompable = false; this.contactDamage = 1; }
  init() { try { const k = this.ctx.kit; const m = decal(k, this.W, this.D, 'violet', 0.18); const [wx, wz] = LOCAL(this.homeYaw, 0, this.D / 2); m.position.set(this.home.x + wx, this.home.y + 0.03, this.home.z + wz); m.rotation.y = this.homeYaw; this.addFx(m);
    const l = decal(k, this.W, 0.12, 'cyan', 0.8); l.position.set(this.home.x, this.home.y + 0.04, this.home.z); l.rotation.y = this.homeYaw; this.addFx(l); } catch (e) { /* headless */ } }
  clockStep(T, dt) {
    const p = this.ctx.player; let lx = 0, lz = this.D / 2, ly = 0, want = false;
    if (live(p)) { const [px, pz] = TOLOCAL(this.homeYaw, p.pos.x - this.home.x, p.pos.z - this.home.z); if (Math.hypot(px, pz) < this.R) { want = true; lx = px; lz = -pz; ly = clamp(p.pos.y - this.home.y, 0, 6); } }
    const cx = clamp(lx, -this.W / 2 + 0.4, this.W / 2 - 0.4), cz = clamp(lz, 0.4, this.D - 0.4); const pinned = want && (Math.abs(cx - lx) > 0.6 || Math.abs(cz - lz) > 0.6);
    if (this.stun > 0) { this.stun -= dt; if (this.stun <= 0) { this.stompable = false; this.contactDamage = 1; this.glow = 0; } return; }
    this.pin = pinned ? this.pin + dt : Math.max(0, this.pin - dt * 2);
    this.telegraph(pinned ? Math.min(1, this.pin / 0.7) : 0);
    if (this.pin > 0.7) { this.pin = 0; this.stun = this.stunFor; this.stompable = true; this.contactDamage = 0; this.glowColor?.setHex?.(C.acid); this.glow = 0.7; this.sfx('error', { pitch: 1.4 }); this.fx('shock', this.center(), { count: 10, color: C.cyan }); return; }
    const [wx, wz] = LOCAL(this.homeYaw, cx, cz); const face = want && live(p) ? yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : this.homeYaw + Math.PI;
    this.place(this.home.x + wx, this.home.y + ly, this.home.z + wz, face, dt, { turnRate: 14, air: ly > 0.05 });
  }
  animate() { const s = this.rig.inner.getObjectByName('static'); if (s) s.visible = this.stun > 0 && Math.floor(this.t * 20) % 2 === 0; }
}
function buildMime(part, kit) {
  const { F, r, I } = rig(kit, 1.5);
  for (const sx of [-1, 1]) I.add(at(kit.cyl(0.08, 0.1, 0.55, C.dark, 8), sx * 0.15, 0, 0));
  const body = kit.roundedBox(0.6, 0.6, 0.4, 0.12, C.dark); body.position.y = 0.5; I.add(body);
  for (let i = 0; i < 3; i++) I.add(at(kit.box(0.62, 0.06, 0.42, C.light), 0, 0.6 + i * 0.16, 0));
  I.add(at(ball(kit, 0.3, C.white), 0, 1.3, 0)); eyes(F, I, 'round', 0, 1.33, 0.25, 0.55);
  I.add(at(kit.box(0.14, 0.03, 0.02, C.magenta), 0, 1.18, 0.29));
  for (const sx of [-1, 1]) { I.add(at(kit.box(0.08, 0.45, 0.08, C.dark), sx * 0.38, 0.55, 0, 0, 0, sx * 0.5)); I.add(at(ball(kit, 0.1, C.white), sx * 0.52, 0.95, 0)); }
  const hat = kit.cyl(0.22, 0.22, 0.32, C.dark, 14); hat.position.y = 1.52; I.add(hat); I.add(at(kit.cyl(0.32, 0.32, 0.04, C.dark, 14), 0, 1.52, 0)); I.add(at(kit.cyl(0.225, 0.225, 0.06, glowM(kit, 'violet'), 14), 0, 1.58, 0));
  const st = named(kit.group(), 'static'); st.add(at(kit.box(0.9, 1.7, 0.02, ghostM(kit, 'cyan', 0.3)), 0, 0, 0.3)); st.visible = false; I.add(st);
  return r.root;
}

// =====================================================================================================================
// 2. Bass Drop: a giant speaker cone hanging on a cable; it slams on every 'x' of its 16-step pattern (steps = beats / stepsPerBeat)
// =====================================================================================================================
const patOf = (s) => { const t = String(s ?? 'x...x...x.x.x...').replace(/[^xX.\-o_ ]/g, '').replace(/[-_ ]/g, '.').replace(/[oX]/g, 'x').slice(0, 32); return t.length ? t : 'x...'; };
class BassDrop extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.6, height: 2 }); const pp = this.props; this.pat = patOf(pp.pattern); this.spb = clamp(Math.round(num(pp.stepsPerBeat, 1)), 1, 4); this.H = clamp(num(pp.lift, 5), 1.5, 16); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.lamps = []; for (let i = 0; i < 4; i++) this.lamps.push(this.object3D.getObjectByName('lamp' + i)); this.was = 0; }
  cycleLen() { return 1; }
  clockStep(T, dt) {
    const s = beatsOf(this.ctx) * this.spb, n = this.pat.length, i = cmod(Math.floor(s), n), f = s - Math.floor(s);
    let h = this.H; if (this.pat[i] === 'x') { if (f < 0.22) h = this.H * (1 - smooth(f / 0.22)); else if (f < 0.55) h = 0; else h = this.H * smooth((f - 0.55) / 0.45); }
    this.place(this.home.x, this.home.y + h, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    let k = 0; for (let j = 1; j <= 4; j++) if (this.pat[(i + j) % n] === 'x') { k = j; break; }
    this.lamps.forEach((m, j) => { if (m) m.visible = k > 0 && j >= 4 - k; });
    this.telegraph(k === 1 ? f : 0);
    const down = h < 0.2 ? 1 : 0; if (down && !this.was) { this.fx('poof', _a.set(this.home.x, this.home.y + 0.2, this.home.z), { count: 14, color: C.violet }); this.sfx('stomp', { pitch: 0.5, volume: 0.6 }); try { this.ctx.camera?.shake?.(0.12, 120); } catch (e) { /* */ } }
    this.was = down;
    const p = this.ctx.player; if (live(p) && h < 1.8 && (this.pat[i] === 'x' && f < 0.3)) { const [lx, lz] = TOLOCAL(this.homeYaw, p.pos.x - this.home.x, p.pos.z - this.home.z); if (Math.abs(lx) < 1.7 && Math.abs(lz) < 1.7 && p.pos.y < this.home.y + h + 0.2 && p.pos.y > this.home.y - 0.5) this.hurtPlayer(1, 1.6, _a.set(this.home.x, p.pos.y, this.home.z)); }
  }
  onStomp() { this.clangStomp(2.5); }
  onHit(hit, ctx) { return structuralHit(this, hit, ctx); }
}
function buildBassDrop(part, kit) {
  const { F, r, I } = rig(kit, 2);
  I.add(F.panel(3.2, 1.6, 3.2, 'asphalt', 0.12)); I.add(at(kit.box(3.25, 0.12, 3.25, glowM(kit, 'violet')), 0, 1.6, 0));
  for (let i = 0; i < 4; i++) { const g = kit.group(); g.rotation.y = (i * Math.PI) / 2; const cone = kit.cyl(0.9, 0.5, 0.12, C.dark, 20); cone.rotation.x = Math.PI / 2; cone.position.set(0, 0.8, 1.6); g.add(cone);
    g.add(at(kit.torus(0.92, 0.06, glowM(kit, 'magenta')), 0, -0.18, 1.68)); g.add(at(ball(kit, 0.22, C.mid), 0, 0.8, 1.72)); I.add(g); }
  const lamps = kit.group(); for (let i = 0; i < 4; i++) { const m = named(kit.box(0.4, 0.4, 0.1, glowM(kit, i === 3 ? 'red' : 'acid', 1.4)), 'lamp' + i); m.position.set(-0.9 + i * 0.6, 1.75, 1.2); m.castShadow = false; lamps.add(m); } I.add(lamps);
  I.add(at(kit.cyl(0.08, 0.08, 18, C.mid, 6), 0, 1.7, 0)); eyes(F, I, 'visor', 0, 1.25, 1.62, 1.6);
  return r.root;
}

// =====================================================================================================================
// 3. Laser Jumprope: two post bots spin a laser round the axis between them; one turn every `beats` beats (phase per rope)
// =====================================================================================================================
class Jumprope extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 1.4 }); const pp = this.props; this.span = clamp(num(pp.span, 6), 2, 20); this.R = clamp(num(pp.reach, 1.35), 0.8, 3); this.beats = clamp(num(pp.beatsPerTurn, 2), 0.5, 16); this.off = num(pp.offset, 0); this.noContact = true; this.stompable = false; this.rope = this.object3D.getObjectByName('rope'); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    const th = ((beatsOf(this.ctx) / this.beats + this.off) % 1) * TAU; const y = this.R + 0.15 - this.R * Math.cos(th), z = this.R * Math.sin(th);
    if (this.rope) { this.rope.position.set(0, y, z); }
    const ph = cmod(th, TAU); this.telegraph(ph > TAU - 0.9 ? (ph - (TAU - 0.9)) / 0.9 : 0);
    const p = this.ctx.player; if (!live(p)) return;
    const [lx, lz] = TOLOCAL(this.homeYaw, p.pos.x - this.home.x, p.pos.z - this.home.z), ly = p.pos.y - this.home.y;
    // stomp a post: the rope goes dead
    for (const sx of [-1, 1]) if (Math.abs(lx - sx * this.span / 2) < 0.55 && Math.abs(lz) < 0.55 && ly > 1.1 && ly < 1.9 && (p.vel?.y ?? 0) < -1) { try { p.bounce?.(10); } catch (e) { /* */ } this.die('squash'); return; }
    if (Math.abs(lx) < this.span / 2 - 0.3 && Math.abs(lz - z) < 0.35 && y > ly - 0.05 && y < ly + 1.6) this.hurtPlayer(1, 1, _a.set(p.pos.x, p.pos.y, p.pos.z).addScaledVector(_b.set(Math.sin(this.homeYaw), 0, Math.cos(this.homeYaw)), Math.sign(z - lz) || 1));
  }
  onHit(hit, ctx) { return Clockwork.prototype.onHit.call(this, hit, ctx); }
}
function buildJumprope(part, kit) {
  const S = clamp(num(part?.props?.span, 6), 2, 20); const { F, r, I } = rig(kit, 1.4);
  for (const sx of [-1, 1]) { const g = kit.group(); g.position.x = sx * S / 2; g.add(kit.cyl(0.18, 0.24, 1.1, C.asphalt, 10)); g.add(at(VF(kit).panel(0.5, 0.36, 0.45, 'asphalt', 0.1), 0, 1.05, 0)); const e = F.eyes('visor'); e.position.set(0, 1.28, 0.23); e.scale.setScalar(0.6); g.add(e); g.add(at(neonRing(kit, 0.28, 0.04, 'magenta'), 0, 0.7, 0)); I.add(g); }
  const rope = named(kit.group(), 'rope'); const beam = neonBar(kit, V(-S / 2 + 0.2, 0, 0), V(S / 2 - 0.2, 0, 0), 'red', 0.07); rope.add(beam); rope.add(neonBar(kit, V(-S / 2 + 0.2, 0, 0), V(S / 2 - 0.2, 0, 0), 'white', 0.025)); rope.position.y = 0.15; I.add(rope);
  return r.root;
}

// =====================================================================================================================
// 4. Beat Bouncer: a club doorman bot swaying in a doorway; hits that land on the beat count (3 to win), off-beat ones bounce off
// =====================================================================================================================
class BeatBouncer extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.1, height: 2.6 }); this.need = clamp(Math.round(num(this.props.hits, 3)), 1, 8); this.win = clamp(num(this.props.window, 0.14), 0.05, 0.3); this.vibe = 0; this.stompable = false; this.contactDamage = 0; this.pips = []; for (let i = 0; i < 8; i++) this.pips.push(this.object3D.getObjectByName('pip' + i)); this._shove = 0; }
  onBeatNow() { const b = beatsOf(this.ctx); const off = ((b - Math.round(b)) * 60) / levelBpm(this.ctx); return Math.abs(off) <= this.win; }
  clockStep(T, dt) {
    const b = beatsOf(this.ctx); const sway = Math.sin(b * Math.PI) * 0.25; const [wx, wz] = LOCAL(this.homeYaw, sway, 0);
    this.place(this.home.x + wx, this.home.y, this.home.z + wz, this.homeYaw, dt, { turnRate: Infinity });
    const f = b - Math.floor(b); this.rig.spin.scale.y = 1 - 0.08 * Math.max(0, 1 - f * 4); this._shove -= dt;
    this.pips.forEach((m, i) => { if (m) { m.visible = i < this.need; if (m.material?.emissive) m.material = i < this.vibe ? this._on || (this._on = glowM(this.ctx.kit, 'acid', 1.4)) : this._off || (this._off = glowM(this.ctx.kit, 'mid', 0.2)); } });
    this.telegraph(f > 0.8 ? (f - 0.8) * 5 * 0.4 : 0);
  }
  groove(hit) {
    if (this.onBeatNow()) { this.vibe++; this.fx('star', this.center(), { count: 6, color: C.acid }); this.sfx('coin', { pitch: 1 + this.vibe * 0.15 }); this.poke(-0.3);
      if (this.vibe >= this.need) { addFlow(this.ctx, 20, 'beat'); this.die('launch', hit); } return true; }
    this.vibe = 0; this.sfx('error', { pitch: 0.8 }); this.fx('sparkle', this.center(), { count: 5, color: C.red }); this.shove(); return false;
  }
  shove() { const p = this.ctx.player; if (!live(p) || this._shove > 0) return; this._shove = 0.6; const f = _a.set(Math.sin(this.homeYaw), 0, Math.cos(this.homeYaw)); const dz = (p.pos.x - this.pos.x) * f.x + (p.pos.z - this.pos.z) * f.z; const s = dz >= 0 ? 1 : -1; try { p.launch?.({ x: f.x * s * 9, y: 6, z: f.z * s * 9 }, { lockMs: 280 }); } catch (e) { /* */ } }
  // a blast (bomb / power star) ignores the rhythm and clears the door outright
  onHit(hit) { if (this.dying || this.dead || !hit) return false; if (hit.kind === 'explosion' || hit.kind === 'star') { this.die('launch', hit); return true; } return this.groove(hit); }
  onStomp(player) { try { player?.bounce?.(11); } catch (e) { /* */ } this.groove({ kind: 'stomp', from: player }); }
  onTouch() { this.shove(); }
}
function buildBouncer(part, kit) {
  const { F, r, I } = rig(kit, 2.6);
  for (const sx of [-1, 1]) I.add(at(kit.cyl(0.2, 0.24, 0.8, C.dark, 10), sx * 0.35, 0, 0));
  I.add(at(F.panel(1.6, 1.4, 0.9, 'asphalt', 0.25), 0, 0.75, 0)); I.add(at(kit.box(1.0, 0.7, 0.02, C.dark), 0, 1.05, 0.46));
  const cone = kit.cyl(0.32, 0.18, 0.08, C.mid, 16); cone.rotation.x = Math.PI / 2; cone.position.set(0, 1.4, 0.47); I.add(cone); I.add(at(ball(kit, 0.1, glowM(kit, 'magenta')), 0, 1.4, 0.52));
  I.add(at(VF(kit).panel(0.9, 0.6, 0.7, 'asphalt', 0.2), 0, 2.1, 0)); const sh = kit.roundedBox(0.8, 0.16, 0.06, 0.05, C.dark); sh.position.set(0, 2.42, 0.36); I.add(sh); I.add(at(kit.box(0.76, 0.05, 0.065, glowM(kit, 'cyan')), 0, 2.47, 0.37));
  for (const sx of [-1, 1]) { I.add(at(kit.roundedBox(0.36, 0.9, 0.36, 0.12, C.asphalt), sx * 1.0, 1.05, 0.1)); I.add(at(ball(kit, 0.24, C.mid), sx * 1.0, 1.0, 0.2)); }
  for (let i = 0; i < 8; i++) { const m = named(kit.box(0.14, 0.14, 0.04, glowM(kit, 'mid', 0.2)), 'pip' + i); m.position.set(-0.42 + (i % 4) * 0.28, 0.85 + Math.floor(i / 4) * 0.2, 0.47); I.add(m); }
  return r.root;
}

// =====================================================================================================================
// 5. Glitch Swapper: patrols a route; every `every` beats, if the hero is within `radius`, you trade places (2-beat warning ring)
// =====================================================================================================================
class GlitchSwapper extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.2, hp: 1 }); const pp = this.props; this.v = clamp(num(pp.speed, 1.6), 0.2, 10); this.every = clamp(Math.round(num(pp.every, 8)), 2, 64); this.rad = clamp(num(pp.radius, 6), 1.5, 30); this.hold = clamp(num(pp.hold, 1.5), 0.2, 8); this.lastSwap = -1; this.away = 0; this.awayPos = new THREE.Vector3(); this.ring = this.object3D.getObjectByName('ring'); }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.5, this.path.length); }
  cycleLen() { return this.period((this.path?.closed ? 1 : 2) * (this.L || 8) / this.v); }
  clockStep(T, dt) {
    const b = beatsOf(this.ctx), slot = Math.floor(b / this.every), f = b / this.every - slot, warn = f > 1 - 2 / this.every;
    if (this.ring) { this.ring.visible = warn; const k = warn ? (f - (1 - 2 / this.every)) * this.every / 2 : 0; this.ring.scale.setScalar(this.rad * (1 - k * 0.85) / 1); }
    this.telegraph(warn ? 0.6 : 0);
    if (this.away > 0) { this.away -= dt; this.place(this.awayPos.x, this.awayPos.y, this.awayPos.z, this.yaw, dt, { snap: false }); if (this.away <= 0) { this.fx('shock', this.center(), { count: 8, color: C.cyan }); this._placed = false; } return; }
    const L = this.L, c = cmod(T, this._cycleLen), s = this.path.closed ? (c / this._cycleLen) * L : pingpong((c / this._cycleLen) * 2 * L, L);
    const q = this.path.at(s, _a), t = this.path.tangentAt(s, _b); const y = this.groundY(q.x, q.z, q.y + 0.2) ?? q.y;
    this.place(q.x, y, q.z, yawOf(t.x, t.z), dt, { turnRate: 10 });
    if (slot !== this.lastSwap && this.lastSwap >= 0) {
      const p = this.ctx.player; if (live(p) && !p.mounted && p.pos.distanceTo(this.pos) < this.rad) {
        const mine = this.pos.clone(), theirs = p.pos.clone(); try { p.teleport?.(mine.add(V(0, 0.05, 0)), p.yaw); } catch (e) { /* */ }
        this.awayPos.copy(theirs); this.away = this.hold; this._placed = false; this.place(theirs.x, theirs.y, theirs.z, this.yaw, dt, { snap: true });
        this.sfx('warp', { pitch: 1.3 }); this.fx('shock', theirs, { count: 14, color: C.magenta }); this.fx('shock', mine, { count: 14, color: C.cyan });
      }
    }
    this.lastSwap = slot;
  }
  animate() { const g = this.rig.inner.getObjectByName('glitch'); if (g) g.position.x = (Math.floor(this.t * 12) % 3 - 1) * 0.04; }
}
function buildSwapper(part, kit) {
  const { F, r, I } = rig(kit, 1.2);
  const g = named(kit.group(), 'glitch'); I.add(g);
  g.add(at(kit.box(0.7, 0.7, 0.7, C.dark), 0, 0.3, 0)); g.add(at(kit.box(0.5, 0.5, 0.72, glowM(kit, 'magenta', 0.8)), -0.12, 0.45, 0)); g.add(at(kit.box(0.4, 0.3, 0.74, glowM(kit, 'cyan', 0.8)), 0.15, 0.32, 0));
  eyes(F, g, 'glow', 0, 0.75, 0.37, 0.55); for (const sx of [-1, 1]) g.add(at(kit.box(0.16, 0.3, 0.16, C.mid), sx * 0.22, 0, 0));
  const ring = named(neonRing(kit, 1, 0.03, 'magenta', 36), 'ring'); ring.position.y = 0.06; ring.visible = false; r.root.add(ring);
  return r.root;
}

// =====================================================================================================================
// 6. Speed Camera: a gantry over the path; pass under slower than `min` m/s and it zaps, faster and it flashes you +Flow
// =====================================================================================================================
class SpeedCamera extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 4 }); const pp = this.props; this.W = clamp(num(pp.width, 6), 2, 20); this.min = clamp(num(pp.min, 7), 2, 30); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.inside = false; this.lamp = this.object3D.getObjectByName('lamp'); this.cd = 0; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); this.cd -= dt;
    const p = this.ctx.player; let inZone = false; if (live(p)) { const [lx, lz] = TOLOCAL(this.homeYaw, p.pos.x - this.home.x, p.pos.z - this.home.z); inZone = Math.abs(lx) < this.W / 2 && Math.abs(lz) < 1 && p.pos.y > this.home.y - 0.5 && p.pos.y < this.home.y + 3.4; }
    const sp = inZone ? heroSpeed(p) : 0;
    if (inZone && this.cd <= 0) {
      if (sp >= this.min) { this.cd = 0.8; addFlow(this.ctx, 10, 'speed'); this.sfx('camera', { pitch: 1.3 }); this.fx('sparkle', _a.copy(p.pos).setY(p.pos.y + 1), { count: 10, color: C.white }); this.flash = 0.2; }
      else { this.cd = 1; this.sfx('zap'); this.fx('shock', _a.copy(p.pos).setY(p.pos.y + 1), { count: 10, color: C.red }); this.hurtPlayer(1, 1.4, _a.set(this.home.x, p.pos.y, this.home.z)); }
    }
    if (this.lamp?.material) { const ok = !inZone || sp >= this.min; this.lamp.material = ok ? this._g || (this._g = glowM(this.ctx.kit, 'acid', 1.3)) : this._r || (this._r = glowM(this.ctx.kit, 'red', 1.5)); }
    this.telegraph(inZone && sp < this.min ? 0.8 : 0);
  }
  onStomp() { this.clangStomp(2); }
  onHit(hit, ctx) { return structuralHit(this, hit, ctx); }
}
function buildCamera(part, kit) {
  const W = clamp(num(part?.props?.width, 6), 2, 20); const { F, r, I } = rig(kit, 4);
  for (const sx of [-1, 1]) { I.add(at(F.panel(0.4, 4, 0.4, 'asphalt', 0.06), sx * (W / 2 + 0.2), 0, 0)); I.add(at(kit.box(0.42, 0.1, 0.42, glowM(kit, 'acid')), sx * (W / 2 + 0.2), 3.2, 0)); }
  I.add(at(F.panel(W + 0.8, 0.4, 0.5, 'asphalt', 0.08), 0, 3.8, 0)); I.add(at(kit.box(W + 0.6, 0.06, 0.06, glowM(kit, 'magenta')), 0, 3.85, 0.27));
  const cam = kit.group(); cam.position.set(0, 3.4, 0.1); cam.add(at(kit.roundedBox(0.8, 0.5, 0.9, 0.1, C.light), 0, 0, 0)); const lens = kit.cyl(0.18, 0.2, 0.2, C.dark, 14); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.25, 0.5); cam.add(lens);
  const lamp = named(ball(kit, 0.1, glowM(kit, 'acid', 1.3)), 'lamp'); lamp.position.set(0.3, 0.55, 0.3); cam.add(lamp); cam.rotation.x = 0.35; I.add(cam);
  eyes(F, I, 'visor', 0, 3.75, 0.3, 0.6);
  return r.root;
}

// =====================================================================================================================
// 7. Sign Spinner: a giant four-sided billboard column; every `beats` beats it turns a quarter. Faces (pattern, default RSBS):
//    R wall-run arrows (jump alongside while running: you run along it), S spikes (hurt), B blank wall
// =====================================================================================================================
const facesOf = (s) => { const t = String(s ?? 'RSBS').toUpperCase().replace(/[^RSB]/g, '').slice(0, 4); return (t + 'RSBS').slice(0, 4); };
class SignSpinner extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.6, height: 6 }); const pp = this.props; this.faces = facesOf(pp.faces); this.beats = clamp(num(pp.beats, 4), 1, 32); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.ext = new THREE.Vector3(); this.cd = 0; this.wasRun = false; }
  clockStep(T, dt) {
    const b = beatsOf(this.ctx) / this.beats, k = Math.floor(b), f = b - k, turn = f > 0.85 ? smooth((f - 0.85) / 0.15) : 0;
    const yaw = this.homeYaw + (k + turn) * (Math.PI / 2); this.place(this.home.x, this.home.y, this.home.z, yaw, dt, { turnRate: Infinity });
    this.telegraph(f > 0.7 && f < 0.85 ? (f - 0.7) / 0.15 : 0); this.cd -= dt;
    const p = this.ctx.player; if (!live(p) || p.mounted) { this.wasRun = false; return; }
    const [lx, lz] = TOLOCAL(yaw, p.pos.x - this.pos.x, p.pos.z - this.pos.z), ly = p.pos.y - this.pos.y; const hw = 1.5 * this.sc;
    if (ly < -0.8 || ly > 6 * this.sc || Math.max(Math.abs(lx), Math.abs(lz)) > hw + 1.1 || Math.min(Math.abs(lx), Math.abs(lz)) > hw + 0.2) { this.wasRun = false; return; }
    // which face is the hero beside? 0 = local +Z, 1 = +X, 2 = -Z, 3 = -X (faces turn with the column)
    const fi = Math.abs(lz) >= Math.abs(lx) ? (lz > 0 ? 0 : 2) : lx > 0 ? 1 : 3; const type = this.faces[fi];
    if (type === 'S' && Math.max(Math.abs(lx), Math.abs(lz)) < hw + 0.7 && this.cd <= 0) { this.cd = 1; this.hurtPlayer(1, 1.3, this.pos); this.sfx('zap'); return; }
    let run = false;
    if (type === 'R' && !p.grounded) {
      const ax = fi % 2 === 0 ? [Math.cos(yaw), -Math.sin(yaw)] : [Math.sin(yaw), Math.cos(yaw)]; const along = (p.vel?.x ?? 0) * ax[0] + (p.vel?.z ?? 0) * ax[1];
      if (Math.abs(along) > 3) { run = true; const s = Math.sign(along); p.addExternalVelocity?.(this.ext.set(ax[0] * s * 4, (p.vel?.y ?? 0) < 0 ? 1.6 : 0.2, ax[1] * s * 4)); if ((this._sp = (this._sp || 0) - dt) <= 0) { this._sp = 0.06; this.fx('sparkle', _a.copy(p.pos).setY(p.pos.y + 0.8), { count: 1, color: C.cyan }); } }
    }
    if (run && !this.wasRun) { addFlow(this.ctx, 10, 'wallrun'); this.sfx('whoosh', { pitch: 1.3 }); }
    this.wasRun = run;
  }
  onStomp() { this.clangStomp(2); }
  onHit(hit, ctx) { return structuralHit(this, hit, ctx); }
}
function buildSpinner(part, kit) {
  const faces = facesOf(part?.props?.faces); const { F, r, I } = rig(kit, 6);
  I.add(at(kit.cyl(0.7, 0.9, 0.4, C.dark, 12), 0, 0, 0)); I.add(F.panel(3, 6, 3, 'asphalt', 0.06));
  const lo = glowM(kit, 'magenta', 0.5), hi = glowM(kit, 'acid', 1.2);
  faces.split('').forEach((t, i) => {
    const g = kit.group(); g.rotation.y = (i * Math.PI) / 2; I.add(g);
    if (t === 'R') { g.add(at(kit.box(2.8, 5.6, 0.04, C.mid), 0, 0.2, 1.51)); for (let j = 0; j < 4; j++) for (const y of [2.2, 3.4]) { g.add(at(kit.box(0.6, 0.14, 0.05, j % 2 ? lo : hi), -1 + j * 0.65, y, 1.53, 0, 0, 0.5)); g.add(at(kit.box(0.6, 0.14, 0.05, j % 2 ? lo : hi), -1 + j * 0.65, y - 0.25, 1.53, 0, 0, -0.5)); } }
    else if (t === 'S') { g.add(at(kit.box(2.8, 5.6, 0.04, C.red), 0, 0.2, 1.51)); for (let x = 0; x < 4; x++) for (let y = 0; y < 6; y++) { const c = kit.cone(0.16, 0.4, C.light, 6); c.rotation.x = Math.PI / 2; c.position.set(-1.05 + x * 0.7, 0.6 + y * 0.9, 1.53); g.add(c); } }
    else { g.add(at(kit.box(2.8, 5.6, 0.04, C.dark), 0, 0.2, 1.51)); g.add(at(kit.box(2.2, 0.12, 0.05, glowM(kit, 'cyan', 0.6)), 0, 3, 1.53)); }
    g.add(neonBar(kit, V(-1.5, 0, 1.52), V(-1.5, 6, 1.52), 'cyan', 0.06));
  });
  return r.root;
}

// =====================================================================================================================
// 8. Neon Centipede: N sign-segments crawl a straight lane and back; a light pulse runs down its back (only the lit segment
//    shocks); ride the dark ones. Stomp the dark HEAD (the end it crawls toward) to short it out.
// =====================================================================================================================
const segN = (pp) => clamp(Math.round(num(pp?.segments, 6)), 3, 12);
class Centipede extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 0.9 }); const pp = this.props; this.n = segN(pp); this.R = clamp(num(pp.range, 10), 1, 60); this.v = clamp(num(pp.speed, 1.8), 0.2, 8); this.pulse = clamp(num(pp.pulse, 1.6), 0.4, 10); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.segs = []; for (let i = 0; i < this.n; i++) this.segs.push(this.object3D.getObjectByName('seg' + i)); this.air = false; this.cd = 0; }
  cycleLen() { return this.period((2 * this.R) / this.v + 1); }
  clockStep(T, dt) {
    const L = this._cycleLen, run = (L - 1) / 2, c = cmod(T, L); let s, dir;
    if (c < run) { s = (c / run) * this.R; dir = 1; } else if (c < run + 0.5) { s = this.R; dir = -1; } else if (c < 2 * run + 0.5) { s = this.R * (1 - (c - run - 0.5) / run); dir = -1; } else { s = 0; dir = 1; }
    const [wx, wz] = LOCAL(this.homeYaw, 0, s); this.place(this.home.x + wx, this.home.y, this.home.z + wz, this.homeYaw, dt, { turnRate: Infinity }); this.dir = dir;
    // the pulse runs from the head (front end in the crawl direction) to the tail
    const q = cmod(T / this.pulse, 1), lit = Math.min(this.n - 1, Math.floor(q * this.n)); const idx = (i) => (dir > 0 ? this.n - 1 - i : i); this.lit = idx(lit); this.head = idx(0);
    this.segs.forEach((m, i) => { if (!m) return; const on = i === this.lit; m.material = on ? this._hi || (this._hi = glowM(this.ctx.kit, 'red', 1.6)) : i === this.head ? this._hd || (this._hd = glowM(this.ctx.kit, 'acid', 0.8)) : this._lo || (this._lo = glowM(this.ctx.kit, 'violet', 0.35)); m.parent.position.y = 0.04 * Math.sin(this.t * 10 + i); });
    const p = this.ctx.player; this.cd -= dt; if (!live(p)) return;
    const [lx, lz] = TOLOCAL(this.homeYaw, p.pos.x - this.pos.x, p.pos.z - this.pos.z), ly = p.pos.y - this.pos.y; const sp = 1.1 * this.sc;
    const i = Math.round(lz / sp + (this.n - 1) / 2); const onTop = i >= 0 && i < this.n && Math.abs(lx) < 0.65 * this.sc && Math.abs(lz - (i - (this.n - 1) / 2) * sp) < 0.6 * this.sc;
    if (onTop && ly > 0.55 * this.sc && ly < 1.2 * this.sc) {
      if (i === this.head && i !== this.lit && this.air && (p.vel?.y ?? 0) <= 0.5) { try { p.bounce?.(11); } catch (e) { /* */ } this.die('squash'); return; }
      if (i === this.lit && this.cd <= 0) { this.cd = 1; this.hurtPlayer(1, 1.2, _a.set(p.pos.x, this.pos.y, p.pos.z - 0.5)); this.sfx('zap'); }
    } else if (onTop && ly > -0.3 && ly <= 0.55 * this.sc && i === this.lit && this.cd <= 0) { this.cd = 1; this.hurtPlayer(1, 1.2, this.pos); }
    this.air = !p.grounded;
  }
  onHit(hit, ctx) { return Clockwork.prototype.onHit.call(this, hit, ctx); }
}
function buildCentipede(part, kit) {
  const n = segN(part?.props); const { F, r, I } = rig(kit, 0.9);
  for (let i = 0; i < n; i++) { const g = kit.group(); g.position.z = (i - (n - 1) / 2) * 1.1; I.add(g);
    g.add(at(VF(kit).panel(1.2, 0.55, 1.0, 'asphalt', 0.12), 0, 0.2, 0)); const top = named(kit.box(1.0, 0.08, 0.8, glowM(kit, 'violet', 0.35)), 'seg' + i); top.position.y = 0.75; top.castShadow = false; g.add(top);
    for (const sx of [-1, 1]) g.add(at(kit.box(0.5, 0.06, 0.08, C.dark), sx * 0.75, 0.12, 0, 0, 0, sx * -0.6)); }
  for (const e of [-1, 1]) { const head = kit.group(); head.position.z = e * ((n - 1) / 2 * 1.1 + 0.55); I.add(head); const f = F.eyes('glow'); f.position.set(0, 0.55, e * 0.05); f.rotation.y = e > 0 ? 0 : Math.PI; f.scale.setScalar(0.6); head.add(f);
    for (const sx of [-1, 1]) head.add(neonBar(kit, V(sx * 0.2, 0.7, 0), V(sx * 0.4, 1.2, e * 0.3), 'cyan', 0.04)); }
  return r.root;
}

// =====================================================================================================================
// 9. Courier Swarm: delivery drones stream across a lane on a timetable (the part spawns its whole flight); each drone sinks
//    while you stand on it and rises again when you hop off. Structural.
// =====================================================================================================================
class CourierDrone extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 0.5 }); const pp = this.props; this.R = clamp(num(pp.range, 12), 2, 80); this.v = clamp(num(pp.speed, 2.5), 0.3, 12); this.n = clamp(Math.round(num(pp.count, 4)), 1, 10); this.slot = Math.round(num(pp.slot, 0)); this.sinkRate = clamp(num(pp.sink, 0.9), 0, 5); this.sink = 0; this.noContact = true; this.stompable = false; this.contactDamage = 0; this.sinkMax = 3; }
  init() {
    if (this.slot === 0 && this.ctx.spawn && !this.props.child) for (let i = 1; i < this.n; i++) try { this.ctx.spawn(this.part.type, { pos: [this.home.x, this.home.y, this.home.z], yaw: (this.homeYaw * 180) / Math.PI, props: { ...this.props, slot: i, child: true } }); } catch (e) { /* editor */ }
  }
  cycleLen() { return this.period(this.R / this.v); }
  clockStep(T, dt) {
    const L = this._cycleLen, u = cmod(T / L + this.slot / this.n, 1), s = u * this.R; const [wx, wz] = LOCAL(this.homeYaw, 0, s);
    const p = this.ctx.player; const on = live(p) && p.grounded && (p.body?.groundCollider?.owner === this || p.groundCollider?.owner === this);
    this.sink = on ? Math.min(this.sinkMax, this.sink + this.sinkRate * dt) : Math.max(0, this.sink - 1.5 * dt);
    const fade = Math.min(1, u * 8, (1 - u) * 8); this.rig.inner.scale.setScalar(Math.max(0.05, fade));
    for (const c of this.colliders || []) c.enabled = fade > 0.6;
    this.place(this.home.x + wx, this.home.y + 1.5 - this.sink + Math.sin(T * 3 + this.slot) * 0.05, this.home.z + wz, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const prop = this.rig.inner.getObjectByName('rotors'); if (prop) prop.rotation.y += dt * 30;
    this.telegraph(on && this.sink > this.sinkMax * 0.5 ? 0.8 : 0);
  }
  onStomp() {}
  onHit(hit, ctx) { return structuralHit(this, hit, ctx); }
}
function buildCourier(part, kit) {
  const { F, r, I } = rig(kit, 0.5);
  I.add(at(VF(kit).panel(1.3, 0.3, 1.3, 'asphalt', 0.08), 0, 0, 0)); I.add(at(kit.box(1.32, 0.05, 1.32, glowM(kit, 'acid', 0.6)), 0, 0.3, 0));
  I.add(at(kit.roundedBox(0.8, 0.4, 0.6, 0.06, 0xd8a050), 0, -0.4, 0)); I.add(at(kit.box(0.82, 0.06, 0.1, C.magenta), 0, -0.22, 0));
  const rot = named(kit.group(), 'rotors'); for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) rot.add(at(kit.box(0.6, 0.02, 0.06, C.light), x, 0.36, z)); I.add(rot);
  eyes(F, I, 'visor', 0, 0.12, 0.66, 0.5);
  return r.root;
}

// =====================================================================================================================
// 10. Ping & Pong: two paddle bots `gap` metres apart (along local +Z) volley a plasma ball on the beat. Bounce off the ball (from
//     above) to cross; hit it back with {attack} when it is close and it knocks out the paddle that sent it.
// =====================================================================================================================
class PingPong extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.3 }); const pp = this.props; this.gap = clamp(num(pp.gap, 8), 3, 30); this.arc = clamp(num(pp.arc, 2.5), 0.5, 10); this.beats = clamp(num(pp.beatsPerShot, 2), 0.5, 8); this.ballM = this.object3D.getObjectByName('ball'); this.padB = this.object3D.getObjectByName('padB'); this.ret = null; this.cd = 0; this.stompable = true; }
  ballAt(u, out) { return out.set(0, 1 + 4 * this.arc * u * (1 - u), u * this.gap); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); this.cd -= dt;
    let u; const b = beatsOf(this.ctx) / this.beats; const leg = Math.floor(b); const f = b - leg;
    if (this.ret) { u = this.ret.u0 + this.ret.dir * (b - this.ret.b0) * 1.4; if (u <= 0 || u >= 1) { this.ret = null; this.die('launch'); return; } }
    else u = leg % 2 === 0 ? f : 1 - f;
    const lb = this.ballAt(u, _b); if (this.ballM) this.ballM.position.copy(lb);
    const [wx, wz] = LOCAL(this.homeYaw, lb.x, lb.z); const bx = this.home.x + wx, by = this.home.y + lb.y, bz = this.home.z + wz;
    const p = this.ctx.player; if (!live(p)) return;
    const d = Math.hypot(p.pos.x - bx, p.pos.z - bz), feet = p.pos.y;
    if (!this.ret && strikeBtn(this.ctx.input)?.pressed && Math.hypot(d, p.pos.y + 0.9 - by) < 2) { const dir = leg % 2 === 0 ? -1 : 1; this.ret = { u0: u, dir, b0: beatsOf(this.ctx) }; this.sfx('kick', { pitch: 1.5 }); this.fx('star', _a.set(bx, by, bz), { count: 6 }); return; }
    if (d < 0.7 && feet > by - 0.1 && feet < by + 0.6 && (p.vel?.y ?? 0) < 0.5 && this.cd <= 0) { this.cd = 0.4; try { p.bounce?.(13); } catch (e) { /* */ } this.sfx('spring', { pitch: 1.4 }); this.fx('sparkle', _a.set(bx, by, bz), { count: 6, color: C.cyan }); return; }
    if (d < 0.6 && feet < by - 0.1 && feet + 1.6 > by - 0.3 && this.cd <= 0) { this.cd = 1; this.hurtPlayer(1, 1, _a.set(bx, by, bz)); }
    // stomp the far paddle too
    const [fx, fz] = LOCAL(this.homeYaw, 0, this.gap); const fd = Math.hypot(p.pos.x - this.home.x - fx, p.pos.z - this.home.z - fz);
    if (fd < 0.55 && feet - this.home.y > 1.0 && feet - this.home.y < 1.8 && (p.vel?.y ?? 0) < -1) { try { p.bounce?.(10); } catch (e) { /* */ } this.die('squash'); }
  }
  onHit(hit, ctx) { return Clockwork.prototype.onHit.call(this, hit, ctx); }
}
function buildPingPong(part, kit) {
  const G = clamp(num(part?.props?.gap, 8), 3, 30); const { F, r, I } = rig(kit, 1.3);
  for (const z of [0, G]) { const g = named(kit.group(), z ? 'padB' : 'padA'); g.position.z = z; g.rotation.y = z ? Math.PI : 0; I.add(g);
    g.add(kit.cyl(0.25, 0.3, 0.8, C.asphalt, 10)); g.add(at(VF(kit).panel(0.6, 0.45, 0.5, 'asphalt', 0.12), 0, 0.75, 0)); const e = F.eyes('round'); e.position.set(0, 1.0, 0.26); e.scale.setScalar(0.5); g.add(e);
    const pad = kit.roundedBox(0.9, 0.9, 0.1, 0.12, glowM(kit, z ? 'magenta' : 'cyan', 0.7)); pad.position.set(0.55, 0.9, 0.35); pad.rotation.y = -0.4; g.add(pad); }
  const b = named(ball(kit, 0.32, glowM(kit, 'acid', 1.5)), 'ball'); b.castShadow = false; b.position.set(0, 1, 0); I.add(b);
  return r.root;
}

// =====================================================================================================================
// 11. Pixel Flock: eight pixel bugs. Even bars: they lock into a solid bridge across the lane (per-pixel tiles); odd bars: they
//     scatter into a stinging cloud. Land on a pixel while it swarms to pop it (its tile is gone from the bridge for good).
// =====================================================================================================================
const PIX = 8;
class PixelFlock extends Clockwork {
  cycleLen() { return 8 * this.bars * 60 / levelBpm(this.ctx); }
  revive() { this.alive8.fill(true); this.cd = 0; super.revive(); }
  constructor(part, ctx) { super(part, ctx, { radius: 0.3, height: 0.4 }); const pp = this.props; this.L = clamp(num(pp.length, 8), 3, 24); this.bars = clamp(Math.round(num(pp.bars, 1)), 1, 8); this.noContact = true; this.stompable = false; this.contactDamage = 0; this.alive8 = new Array(PIX).fill(true); this.px = []; for (let i = 0; i < PIX; i++) this.px.push(this.object3D.getObjectByName('px' + i)); this.cd = 0; this.wp = new THREE.Vector3(); }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); this.cd -= dt;
    const song = beatClock(this.ctx);
    const beats = song.at ? song.at(T) : T * levelBpm(this.ctx) / 60;
    const b = beats / (4 * this.bars), k = Math.floor(b), f = b - k, bridge = k % 2 === 0;
    // blend: 0 = bridge, 1 = cloud; transitions over the last 1/8 of each span
    let m = bridge ? 0 : 1; if (f > 0.875) { const s = smooth((f - 0.875) / 0.125); m = bridge ? s : 1 - s; }
    this.telegraph(bridge && f > 0.75 ? (f - 0.75) * 4 * 0.6 : 0);
    const p = this.ctx.player; const tile = this.L / PIX;
    for (let i = 0; i < PIX; i++) {
      const o = this.px[i]; const alive = this.alive8[i]; const col = this.colliders?.[i]; if (col) col.enabled = alive && m < 0.05;
      if (!o) continue; o.visible = alive; if (!alive) continue;
      const a = T * 2.2 + (i / PIX) * TAU, cz = this.L / 2, R = Math.min(2.4, this.L / 3);
      const bx = 0, by = 0, bz = (i + 0.5) * tile, cx = Math.cos(a) * R, cy = 1.2 + Math.sin(a * 1.7) * 0.6, czz = cz + Math.sin(a) * R;
      o.position.set(bx + (cx - bx) * m, by + (cy - by) * m, bz + (czz - bz) * m); o.scale.set(1 - m * 0.55, 1, 1 - m * 0.55);
      if (m > 0.5 && live(p)) { const [wx, wz] = LOCAL(this.homeYaw, o.position.x, o.position.z); const x = this.home.x + wx, y = this.home.y + o.position.y, z = this.home.z + wz;
        const d = Math.hypot(p.pos.x - x, p.pos.z - z);
        if (!p.mounted && d < 0.6 && p.pos.y > y - 0.1 && p.pos.y < y + 0.7 && (p.vel?.y ?? 0) < -0.5) { this.alive8[i] = false; try { p.bounce?.(9); } catch (e) { /* */ } this.fx('poof', this.wp.set(x, y, z), { count: 8, color: C.cyan }); this.sfx('pop', { pitch: 1.6 }); if (!this.alive8.some(Boolean)) { this.die('poof'); return; } }
        else if (this.cd <= 0 && roundContact(this.ctx, p, this.wp.set(x, y - .15, z), .35)) { this.cd = 1; this.hurtPlayer(1, 0.8, this.wp.set(x, y, z)); } }
    }
  }
  onHit(hit, ctx) { if (hit?.kind === 'explosion' || hit?.kind === 'star') return Clockwork.prototype.onHit.call(this, hit, ctx); return false; }
}
function buildFlock(part, kit) {
  const L = clamp(num(part?.props?.length, 8), 3, 24), t = L / PIX; const { r, I } = rig(kit, 0.4);
  const cols = ['cyan', 'magenta', 'acid', 'violet'];
  for (let i = 0; i < PIX; i++) { const o = named(kit.group(), 'px' + i); o.position.z = (i + 0.5) * t; I.add(o);
    const m = kit.box(1.4, 0.3, t * 0.94, glowM(kit, cols[i % 4], 0.8)); m.position.y = -0.3; o.add(m); const e = kit.box(0.3, 0.08, 0.04, C.dark); e.position.set(0, 0, t * 0.47); o.add(e); }
  for (const e of [0, L]) I.add(at(kit.box(1.6, 0.1, 0.2, glowM(kit, 'mid', 0.3)), 0, -0.35, e));
  return r.root;
}

// ------------------------------------------------------------------ defs
export const ROSTER = [
  ['volt_cw_mirror_mime', 'mirrors the hero across its line', 'normal', 'chaser'],
  ['volt_cw_bass_drop', '16-step drum pattern on the beat', 'giant', 'ceiling crusher'],
  ['volt_cw_laser_jumprope', 'beam spins round a horizontal axis', 'normal', 'timing gate'],
  ['volt_cw_beat_bouncer', 'sways to the beat in a doorway', 'large', 'shield / needs a trick'],
  ['volt_cw_glitch_swapper', 'patrol + swap places on the beat', 'normal', 'transporter'],
  ['volt_cw_speed_camera', 'reads the hero speed', 'large', 'speed gate'],
  ['volt_cw_sign_spinner', 'quarter turns on the beat', 'giant', 'wall-run gate'],
  ['volt_cw_neon_centipede', 'lane crawl + travelling pulse', 'large', 'platform you ride'],
  ['volt_cw_courier_swarm', 'timetable stream, sinks under weight', 'tiny', 'stepping stone'],
  ['volt_cw_ping_pong', 'ball volley on the beat', 'normal', 'gap guard'],
  ['volt_cw_pixel_flock', 'bridge / cloud by the bar', 'tiny', 'swarm'],
];
const BEAT = 'Follows the level music (Level Settings > BPM).';
export const CLOCKWORK = [
  cw({ id: 'volt_cw_mirror_mime', label: 'Mirror Mime', touch: 'H', noSync: true, sizeClass: 'normal', role: 'chaser', size: [0.8, 1.7, 0.6], tags: ['mime', 'mirror', 'puzzle', 'reflection'],
    why: 'The only foe you steer: it stands where your reflection is.',
    description: 'A mime bot that always stands where your REFLECTION would be across the glowing mirror line (it copies your jumps too). It is stuck inside its violet stage: walk so your reflection leaves the stage and it pins against the edge, glitches, and can be stomped for a moment.',
    props: { width: CN('Stage width (m)', 8, 2, 40, 0.5, 'Width of its stage along the mirror line (local X)'), depth: CN('Stage depth (m)', 6, 1, 40, 0.5, 'How far the stage reaches in front of the line (local +Z)'), range: CN('Wakes at (m)', 14, 3, 60, 1, 'It mirrors you while you are this close'), stun: CN('Glitch time (s)', 2.5, 0.5, 10, 0.5, 'How long it stays stompable after being pinned') },
    buildMesh: buildMime, create: (part, ctx) => new MirrorMime(part, ctx),
    editorGizmo: (part) => { const W = num(part.props?.width, 8) / 2, D = num(part.props?.depth, 6); return gGroup(gLine([[-W, 0.1, 0], [W, 0.1, 0]], 0x2ff3ff), gLine([[-W, 0.1, 0], [-W, 0.1, D], [W, 0.1, D], [W, 0.1, 0]], 0x8a4dff)); } }),
  cw({ id: 'volt_cw_bass_drop', label: 'Bass Drop', touch: 'X', structural: true, sizeClass: 'giant', role: 'ceiling crusher', tier: 2, size: [3.4, 2, 3.4], scaleMode: 'none', tags: ['speaker', 'crusher', 'beat', 'music', 'drum'],
    why: 'The only crusher you program like a drum machine, locked to the song.',
    description: `A giant subwoofer on a cable that slams down on every x of its 16-step drum pattern and lifts on every dot. The four count-in lights tick down to the next drop. Its top is a stage you can ride. ${BEAT}`,
    props: { pattern: CT('Pattern', 'x...x...x.x.x...', 'Drum steps: x = slam, . = rest (up to 32 steps, looping)'), stepsPerBeat: CN('Steps per beat', 1, 1, 4, 1, '1 = a step every beat, 2 = eighth notes...'), lift: CN('Lift (m)', 5, 1.5, 16, 0.5, 'How high it hangs between drops') },
    colliders: () => [boxCollider(3.2, 1.6, 3.2)], buildMesh: buildBassDrop, create: (part, ctx) => new BassDrop(part, ctx),
    editorGizmo: () => gLine([[-1.6, 0.05, -1.6], [1.6, 0.05, -1.6], [1.6, 0.05, 1.6], [-1.6, 0.05, 1.6]], 0xff3355, true) }),
  cw({ id: 'volt_cw_laser_jumprope', label: 'Laser Jumprope', touch: 'HS', sizeClass: 'normal', role: 'timing gate', size: [6.6, 2.8, 2.8], scaleMode: 'none', tags: ['laser', 'jump rope', 'beat', 'posts', 'rhythm'],
    why: 'The only gate you clear by jumping its beam as it skims the floor.',
    description: `Two post bots spin a laser beam round the line between them like a skipping rope, one turn every few beats. Jump it as it skims the floor, or run under it at the top. Put several in a row with different offsets for a skipping rhythm. Stomp a post to switch it off. ${BEAT}`,
    props: { span: CN('Span (m)', 6, 2, 20, 0.5, 'Distance between the posts (local X)'), reach: CN('Rope radius (m)', 1.35, 0.8, 3, 0.05, 'Radius of the beam circle'), beatsPerTurn: CN('Beats per turn', 2, 0.5, 16, 0.5, 'Beats for one full turn'), offset: CN('Offset', 0, 0, 1, 0.05, 'Turn offset (0-1): stagger ropes in a row') },
    buildMesh: buildJumprope, create: (part, ctx) => new Jumprope(part, ctx),
    editorGizmo: (part) => { const R = num(part.props?.reach, 1.35), pts = []; for (let i = 0; i <= 32; i++) { const a = (i / 32) * TAU; pts.push([0, R + 0.15 - R * Math.cos(a), R * Math.sin(a)]); } return gLine(pts, 0xff3355); } }),
  cw({ id: 'volt_cw_beat_bouncer', label: 'Beat Bouncer', touch: 'S', sizeClass: 'large', role: 'shield / needs a trick', tier: 2, size: [2.6, 2.8, 1.2], scaleMode: 'none', tags: ['bouncer', 'club', 'rhythm', 'beat', 'door', 'speaker'],
    why: 'The only foe beaten by rhythm: only hits ON the beat count.',
    description: `The club doorman: a speaker-chested bot swaying in a doorway. Off-beat hits and stomps bounce off and he shoves you back out. Land three hits (or stomps) ON the beat (his lights count them) and he dances aside for good (a bomb blast also clears him). ${BEAT}`,
    props: { hits: CN('On-beat hits', 3, 1, 8, 1, 'Hits on the beat needed'), window: CN('Beat window (s)', 0.14, 0.05, 0.3, 0.01, 'How close to the beat a hit must land') },
    colliders: () => [boxCollider(2.4, 2.6, 1.0)], buildMesh: buildBouncer, create: (part, ctx) => new BeatBouncer(part, ctx) }),
  cw({ id: 'volt_cw_glitch_swapper', label: 'Glitch Swapper', touch: 'S', sizeClass: 'normal', role: 'transporter', size: [0.8, 1.2, 0.8], tags: ['glitch', 'teleport', 'swap', 'beat', 'puzzle'],
    why: 'The only foe that moves YOU: it swaps places with the hero.',
    description: `A glitchy cube that patrols its route. Every few beats (its ring closes in first) it swaps places with you if you are inside the ring: lure it up to a ledge and ride the swap, or step out of the ring. Stomp it to stop it. ${BEAT}`,
    props: { ...ROUTE_PROPS(8), speed: CN('Speed (m/s)', 1.6, 0.2, 10, 0.1, 'Patrol speed'), every: CN('Swap every (beats)', 8, 2, 64, 1, 'Beats between swaps'), radius: CN('Swap ring (m)', 6, 1.5, 30, 0.5, 'Heroes inside this ring are swapped'), hold: CN('Stays (s)', 1.5, 0.2, 8, 0.1, 'How long it stays where you were') },
    buildMesh: buildSwapper, create: (part, ctx) => new GlitchSwapper(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.length, 8), 0xff2fa8) }),
  cw({ id: 'volt_cw_speed_camera', label: 'Speed Camera', touch: 'X', structural: true, sizeClass: 'large', role: 'speed gate', size: [6.8, 4.2, 0.6], scaleMode: 'none', tags: ['camera', 'gantry', 'speed', 'flow', 'gate'],
    why: 'The only hazard that punishes going slow.',
    description: 'A traffic-camera gantry over the path. Pass under it FAST (sprinting, grinding, dashing, riding) and it just flashes you a Flow bonus; creep through slower than its limit and it zaps you back. Build run-ups.',
    props: { width: CN('Width (m)', 6, 2, 20, 0.5, 'Width of the gantry (local X)'), min: CN('Speed limit (m/s)', 7, 2, 30, 0.5, 'Slower than this gets zapped (running is 8.5)') },
    colliders: (part) => { const W = clamp(num(part?.props?.width, 6), 2, 20); return [boxCollider(0.4, 4, 0.4, [-(W / 2 + 0.2), 0, 0]), boxCollider(0.4, 4, 0.4, [W / 2 + 0.2, 0, 0]), boxCollider(W + 0.8, 0.4, 0.5, [0, 3.8, 0])]; },
    buildMesh: buildCamera, create: (part, ctx) => new SpeedCamera(part, ctx), editorGizmo: (part) => { const W = num(part.props?.width, 6) / 2; return gLine([[-W, 0.05, -1], [W, 0.05, -1], [W, 0.05, 1], [-W, 0.05, 1]], 0xe8ff3a, true); } }),
  cw({ id: 'volt_cw_sign_spinner', label: 'Sign Spinner', touch: 'X', structural: true, sizeClass: 'giant', role: 'wall-run gate', tier: 2, size: [3.2, 6.2, 3.2], scaleMode: 'uniform', tags: ['billboard', 'wall run', 'beat', 'rotating', 'spikes'],
    why: 'The only enemy that is a wall-run surface: run it while its arrow face shows.',
    description: `A giant four-sided billboard column that turns a quarter every few beats. Arrow faces are wall-run surfaces (jump alongside while running), spike faces hurt, blank faces are plain wall. Time your wall-run for the right face. ${BEAT}`,
    props: { faces: CT('Faces', 'RSBS', 'Four letters, one per face: R wall-run, S spikes, B blank'), beats: CN('Turn every (beats)', 4, 1, 32, 1, 'Beats between quarter turns') },
    colliders: () => [boxCollider(3, 6, 3)], buildMesh: buildSpinner, create: (part, ctx) => new SignSpinner(part, ctx) }),
  cw({ id: 'volt_cw_neon_centipede', label: 'Neon Centipede', touch: 'PS', sizeClass: 'large', role: 'platform you ride', size: [1.4, 1, 7], scaleMode: 'none', tags: ['centipede', 'sign', 'ride', 'platform', 'pulse'],
    why: 'The only ride whose danger travels along its own back.',
    description: 'A centipede made of neon sign segments crawling a lane and back. A red pulse runs down its back from head to tail: only the lit segment shocks, the dark ones are a ride. Stomp its yellow head while the pulse is elsewhere to short it out.',
    props: { segments: CN('Segments', 6, 3, 12, 1, 'Body length'), range: CN('Lane length (m)', 10, 1, 60, 0.5, 'How far it crawls (local +Z)'), speed: CN('Speed (m/s)', 1.8, 0.2, 8, 0.1, 'Crawl speed'), pulse: CN('Pulse (s)', 1.6, 0.4, 10, 0.1, 'Seconds for the pulse to run head to tail') },
    colliders: (part) => { const n = segN(part?.props); const out = []; for (let i = 0; i < n; i++) out.push(boxCollider(1.2, 0.8, 1.0, [0, 0, (i - (n - 1) / 2) * 1.1])); return out; },
    buildMesh: buildCentipede, create: (part, ctx) => new Centipede(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 10), 0x8a4dff) }),
  cw({ id: 'volt_cw_courier_swarm', label: 'Courier Swarm', touch: 'PX', structural: true, sizeClass: 'tiny', role: 'stepping stone', size: [1.4, 1, 1.4], scaleMode: 'none', tags: ['drone', 'delivery', 'stepping stones', 'sink', 'platform'],
    why: 'The only stepping stones that sink while you stand on them.',
    description: 'A flight of delivery drones streaming along a lane (local +Z) at even gaps, on a timetable. Hop from roof to roof: each drone sinks while you stand on it and bobs back up when you leave, so keep hopping.',
    props: { count: CN('Drones', 4, 1, 10, 1, 'Drones in the flight'), range: CN('Lane length (m)', 12, 2, 80, 0.5, 'How far they fly before the next one takes over'), speed: CN('Speed (m/s)', 2.5, 0.3, 12, 0.1, 'Flight speed'), sink: CN('Sink rate (m/s)', 0.9, 0, 5, 0.1, 'How fast a drone sinks under you') },
    colliders: () => [boxCollider(1.3, 0.3, 1.3)], buildMesh: buildCourier, create: (part, ctx) => new CourierDrone(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.range, 12), 0xe8ff3a) }),
  cw({ id: 'volt_cw_ping_pong', label: 'Ping & Pong', touch: 'BS', sizeClass: 'normal', role: 'gap guard', size: [1.2, 1.4, 9], scaleMode: 'none', tags: ['paddle', 'ball', 'volley', 'beat', 'gap', 'bounce'],
    why: 'The only gap guard you ride (bounce off its ball) or beat with its own shot.',
    description: `Two paddle bots on either side of a gap (the far one at local +Z) volley a plasma ball in an arc on the beat. Touching the ball from the side hurts, landing on it bounces you high, and hitting it back with {attack} knocks out the paddle that served it. Stomp either paddle too. ${BEAT}`,
    props: { gap: CN('Gap (m)', 8, 3, 30, 0.5, 'Distance between the paddles'), arc: CN('Arc height (m)', 2.5, 0.5, 10, 0.25, 'Height of the ball arc'), beatsPerShot: CN('Beats per shot', 2, 0.5, 8, 0.5, 'Beats for the ball to cross') },
    buildMesh: buildPingPong, create: (part, ctx) => new PingPong(part, ctx), editorGizmo: (part) => { const G = num(part.props?.gap, 8), A = num(part.props?.arc, 2.5), pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([0, 1 + 4 * A * u * (1 - u), u * G]); } return gLine(pts, 0xe8ff3a); } }),
  cw({ id: 'volt_cw_pixel_flock', label: 'Pixel Flock', touch: 'SH', sizeClass: 'tiny', role: 'swarm', size: [1.6, 0.6, 8], scaleMode: 'none', tags: ['pixels', 'swarm', 'bridge', 'beat', 'bar'],
    why: 'The only swarm that is a bridge half the time.',
    description: `Eight pixel bugs. On even bars they lock into a solid bridge along the lane (local +Z); on odd bars they scatter into a stinging cloud. Land on a pixel while it swarms to pop it, but every pixel you pop leaves a hole in the next bridge. ${BEAT}`,
    props: { length: CN('Bridge length (m)', 8, 3, 24, 0.5, 'Length of the bridge'), bars: CN('Bars per state', 1, 1, 8, 1, 'Bars (4 beats) as a bridge, then as a cloud') },
    colliders: (part) => { const L = clamp(num(part?.props?.length, 8), 3, 24), t = L / PIX; const out = []; for (let i = 0; i < PIX; i++) out.push(boxCollider(1.4, 0.3, t * 0.94, [0, -0.3, (i + 0.5) * t])); return out; },
    buildMesh: buildFlock, create: (part, ctx) => new PixelFlock(part, ctx), editorGizmo: (part) => fwdLine(num(part.props?.length, 8), 0x2ff3ff) }),
];
// the flight members a Courier Swarm spawns reuse its own type (props.slot / child), so nothing else needs registering
