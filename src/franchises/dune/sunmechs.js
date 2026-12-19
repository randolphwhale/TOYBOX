// dune Wave 4 SIGNATURE mechanisms: the sun moves, shadows count, sand is a routable floor (franchises_B.md 5.3).
//   Sun Wheel        steps the level clock through set hours (E / hit / channel pulse / auto): every shadow in the level moves,
//                    sky, Shadow Plates, Sun-Sail Skiffs, the Sundial Sentinel and Shade Djinn all follow. Signals time:dawn|day|
//                    dusk|night come from the clock (src/systems/clock.js).
//   Shadow Plate     a plate that is ON while shaded (the inverse of a Glyph Receiver): blockers, moving platforms, the hero,
//                    a Shade Parasol, the sun's angle, night. Sun Seeds light it back up.
//   Sun-Sail Lift    rises only while its sail is lit; a sunbeam lifts it to the top, plain sun two thirds, shade sinks it.
//   Sand Body        a sand floor of any size that rises and drains between height marks (channel, pulse, rules waterLevel /
//                    setLevel): re-floor a room at four heights, bury and reveal paths. Slows you a little while you wade it.
//   Sandfall         a sand curtain on a duty cycle: solid (blocks you and beams, hides alcoves) or soft (pushes you down, karts
//                    pass). Shade Parasol walks you through.
//   Boulder Run      rolls boulders down a fixed lane every period (deterministic); karts spin out, heroes get bowled over.
//   Mirror Cart      a sun mirror on a straight rail: E pushes it to its next stop, or it motors back and forth.
// Also the per-level dune runtime ticker (items with a duration: Hand Mirror, Shade Parasol, Sun Seed).
import * as THREE from 'three';
import { box, cyl, sensor } from '../../collision/shapes.js';
import { Mech, num, bool, str, hurtPlayer } from '../../parts/mech_util.js';
import { MASK } from '../../core/constants.js';
import { D, C, glyph, sunDisc, ball, cylC, coneC, torusC, tombBlock } from './models.js';
import { mech, sig, setSig, toast, CH, CH0, NUM, BOOL, SEL, struckBy, linkInteract, unlinkInteract } from './common.js';
import { inShade, sunDir, sunPhase, lightAt, markBeam, litByBeam, parseSteps, hourLabel, SUN_STEPS_DEFAULT, heroShade, heroLight } from './sun.js';
import { BeamDraw } from './beams.js';

const TAU = Math.PI * 2;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k) => k * k * (3 - 2 * k);
const TXT = (label, d, tip) => ({ type: 'text', label, default: d, tip });

// ---------------------------------------------------------------- dune runtime (one system per World, created on demand)
export function duneRuntime(ctx) {
  let R = ctx._duneRT; if (R) return R;
  R = ctx._duneRT = { parasol: null, seedFx: null };
  const sys = { name: 'duneRuntime', update(dt) {
    const p = ctx.player; if (!p) return;
    if (p._duneMirror > 0) p._duneMirror = Math.max(0, p._duneMirror - dt);
    if (p._duneShadeT > 0) { p._duneShadeT = Math.max(0, p._duneShadeT - dt); if (!p.grounded && p.vel && p.vel.y < -2.6 && ctx.input?.jump?.held) p.vel.y = -2.6; } // parasol glide
    if (p._duneSeedT > 0) p._duneSeedT = Math.max(0, p._duneSeedT - dt);
    syncFollower(R, 'parasol', p._duneShadeT > 0, () => parasolMesh(ctx.kit), p, 2.05);
    syncFollower(R, 'seedFx', p._duneSeedT > 0, () => seedMesh(ctx.kit), p, 2.3);
    syncFollower(R, 'mirrorFx', p._duneMirror > 0, () => mirrorFxMesh(ctx.kit), p, 1.1);
  }, dispose() { for (const k of ['parasol', 'seedFx', 'mirrorFx']) R[k]?.parent?.remove(R[k]); ctx._duneRT = null; } };
  try { ctx.registerSystem?.(sys, { phase: 'post', name: 'duneRuntime', pausable: true }); } catch (e) {}
  return R;
}
function syncFollower(R, key, on, make, p, y) {
  if (!on) { if (R[key]) R[key].visible = false; return; }
  if (!R[key]) { R[key] = make(); (p.ctx?.root || p.ctx?.scene)?.add(R[key]); }
  const m = R[key]; m.visible = true; m.position.set(p.pos.x, p.pos.y + y, p.pos.z); m.rotation.y = p.yaw || 0;
}
function parasolMesh(kit) { const F = D(kit); const g = kit.group(); const c = coneC(kit, 1.1, 0.45, F.m('red'), 12); g.add(c); g.add(at3(cylC(kit, 0.025, 0.025, 1.1, F.m('gold'), 6), 0, -0.5, 0)); const t = torusC(kit, 1.08, 0.04, F.m('gold'), undefined, 24); t.rotation.x = Math.PI / 2; g.add(t); return g; }
function seedMesh(kit) { const g = kit.group(); g.add(ball(kit, 0.22, kit.mat(0xffe28a, { emissive: 0xffc23a, emissiveIntensity: 1.2 }))); const halo = ball(kit, 0.5, kit.glow ? kit.glow(0xffd65a, { opacity: 0.25 }) : kit.mat(0xffd65a, { transparent: true, opacity: 0.25 })); g.add(halo); return g; }
function mirrorFxMesh(kit) { const g = kit.group(); const d = cylC(kit, 0.35, 0.35, 0.04, kit.mat(0xe8f4ff, { emissive: 0x9fd8ff, emissiveIntensity: 0.4, metalness: 0.6 }), 18); d.rotation.x = Math.PI / 2; d.position.z = 0.45; g.add(d); return g; }
const at3 = (o, x, y, z) => { o.position.set(x, y, z); return o; };
// hero-carried light and shade (items): consulted by Shadow Plates and the light queries below
export { heroShade, heroLight };

// ================================================================ SUN WHEEL
class SunWheel extends Mech {
  constructor(part, ctx) { super(part, ctx); this.steps = parseSteps(str(part, 'steps', SUN_STEPS_DEFAULT)); this.i = clamp(Math.round(num(part, 'start', 2)), 0, this.steps.length - 1); this.cd = 0; this.prevCh = false; this.dial = this.object3D.getObjectByName('dial'); this.cur = 0; this.autoT = 0; this.talkRange = 2.2; this.bubbleY = 2.8; this.applied = false; }
  canInteract() { return !bool(this.part, 'locked', false); }
  interact() { this.turn(); }
  apply(instant) {
    const h = this.steps[this.i]; const c = this.ctx.clock; if (!c) return;
    try { if (!c.active) c.configure({ start: h, speed: 0 }); else { c.setSpeed?.(0); c.set(h); } } catch (e) {}
    try { this.ctx.rules?.vars?.set?.('sunStep', this.i + 1); } catch (e) {}
    try { this.ctx.events?.emit?.('sunWheel', { step: this.i, hours: h, phase: hourLabel(h) }); } catch (e) {}
    const out = str(this.part, 'out', ''); if (out && !instant) { setSig(this.ctx, out, true); this._pulseT = 0.3; }
  }
  turn() {
    if (this.cd > 0) return; this.cd = 0.5; this.i = (this.i + 1) % this.steps.length; this.apply(false);
    this.sfx('switch', { pitch: 0.6 }); this.burst('sparkle', this.world(0, 1.6, 0.4), { count: 8, color: 0xffd65a });
    if (bool(this.part, 'announce', true)) toast(this.ctx, `The sun turns: ${hourLabel(this.steps[this.i])}`);
  }
  step(dt, ctx) {
    if (!this.applied) { this.applied = true; this.apply(true); }
    if (this.cd > 0) this.cd -= dt; if (this._pulseT > 0) { this._pulseT -= dt; if (this._pulseT <= 0) setSig(ctx, str(this.part, 'out', ''), false); }
    if (!bool(this.part, 'locked', false)) { linkInteract(this, ctx, dt, `☀ Turn the sun (${hourLabel(this.steps[(this.i + 1) % this.steps.length])})`); if (this.cd <= 0 && struckBy(this, ctx, 1.6, 1.2)) this.turn(); }
    const ch = str(this.part, 'channel', ''); if (ch) { const on = sig(ctx, ch); if (on && !this.prevCh) { this.cd = 0; this.turn(); } this.prevCh = on; }
    const auto = num(this.part, 'auto', 0); if (auto > 0) { this.autoT += dt; if (this.autoT >= auto) { this.autoT = 0; this.cd = 0; this.turn(); } }
    const tgt = (this.i / this.steps.length) * TAU; this.cur += (tgt - this.cur + (tgt < this.cur - 0.01 ? TAU : 0)) * Math.min(1, dt * 6); if (this.cur > TAU) this.cur -= TAU;
    if (this.dial) this.dial.rotation.z = -this.cur;
  }
  dispose() { unlinkInteract(this); }
}
export const sunWheel = mech('dune_sun_wheel', 'Sun Wheel', 'SUN: a great bronze wheel that turns the sun. E (or hit) steps the level clock to its next hour: every shadow moves, the sky follows and time channels (time:dawn, time:day, time:dusk, time:night) switch. Also on a channel pulse or a timer', [2.4, 3, 1.2],
  { tier: 1, tags: ['sun', 'time', 'clock', 'day', 'night', 'shadow', 'puzzle', 'signature', 'wheel'],
    props: { steps: TXT('Hours (in order)', SUN_STEPS_DEFAULT, 'Clock hours it steps through, e.g. 6, 12, 18, 22'), start: NUM('Starting step (0 = first)', 2, 0, 11), channel: { ...CH0, label: 'Steps on channel pulse' }, out: { ...CH0, label: 'Pulses this channel when turned' }, auto: NUM('Auto-turn every (s, 0 = off)', 0, 0, 120, 1), locked: BOOL('Locked (only channel / timer)', false), announce: BOOL('Show the time as it turns', true) } },
  (part, kit) => { const F = D(kit); const g = kit.group();
    const base = tombBlock(kit, 2.4, 0.5, 1.2, { band: false }); g.add(base);
    for (const sx of [-1, 1]) { const post = F.panel(0.3, 2.4, 0.5, 'stone', 0.04); post.position.set(sx * 1.05, 0.5, 0); g.add(post); }
    const dial = kit.group(); dial.name = 'dial'; dial.position.set(0, 1.75, 0); g.add(dial);
    const rim = torusC(kit, 0.95, 0.09, F.m('gold'), undefined, 32); dial.add(rim);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const sp = kit.box(0.08, 0.9, 0.06, F.m('gold')); sp.position.set(Math.sin(a) * 0.45, Math.cos(a) * 0.45, 0); sp.rotation.z = -a; dial.add(sp); const gl = glyph(kit, i === 5 ? 'moon' : 'sun', 0.32, i === 5 ? 'lapis' : 'gold'); gl.position.set(Math.sin(a) * 0.95, Math.cos(a) * 0.95 - 0.16, 0.08); dial.add(gl); }
    const hub = sunDisc(kit, 0.3); hub.position.z = 0.06; dial.add(hub);
    const ptr = coneC(kit, 0.12, 0.35, F.m('lapis'), 4); ptr.rotation.z = Math.PI; ptr.position.set(0, 3.0, 0.1); g.add(ptr);
    return g; },
  () => [box(2.4, 0.5, 1.2), box(0.3, 2.4, 0.5, [-1.05, 0.5, 0]), box(0.3, 2.4, 0.5, [1.05, 0.5, 0])], SunWheel);

// ================================================================ SHADOW PLATE
class ShadowPlate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.acc = 0; this.on = false; this.k = 0; this.glyphM = null; this.object3D.getObjectByName('face')?.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); this.glyphM = o.material; } }); this.latched = false; }
  step(dt, ctx) {
    this.acc -= dt;
    if (this.acc <= 0) {
      this.acc = 0.1; const c = this.world(0, 0.25, 0);
      let shade = heroShade(ctx, c) || inShade(ctx, c, { ignore: this });
      if (heroLight(ctx, c) || litByBeam(this, ctx)) shade = false;
      const want = bool(this.part, 'invert', false) ? !shade : shade;
      if (bool(this.part, 'latch', false) && this.latched) return;
      if (want !== this.on) { this.on = want; this.sfx('switch', { pitch: want ? 0.7 : 1.1, volume: 0.4 }); const ch = str(this.part, 'channel', 'A'); setSig(ctx, ch, want); if (want && bool(this.part, 'latch', false)) this.latched = true; }
    }
    this.k += ((this.on ? 1 : 0) - this.k) * Math.min(1, dt * 6);
    if (this.glyphM) { this.glyphM.emissiveIntensity = 0.15 + this.k * 0.9; this.glyphM.emissive?.setHex?.(this.on ? 0x6a5aff : 0xffc23a); }
  }
  beamHit(b, ctx) { markBeam(this, ctx); return null; }
}
export const shadowPlate = mech('dune_shadow_plate', 'Shadow Plate', 'SUN: a carved plate that turns its channel ON while it lies in SHADOW: under a block, a moving platform, a statue, your own body or a Shade Parasol, or when the sun moves behind something (Sun Wheel). Sunbeams and Sun Seeds light it up again. The inverse of a Glyph Receiver', [2, 0.3, 2],
  { tier: 1, tags: ['sun', 'shadow', 'plate', 'switch', 'puzzle', 'signature', 'light'], props: { channel: CH, invert: BOOL('Invert (on while LIT)', false), latch: BOOL('Stays on once shaded', false) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(2, 0.2, 2, 'stoneDark', 0.04));
    const face = kit.group(); face.name = 'face'; g.add(face);
    const disc = cylC(kit, 0.75, 0.75, 0.06, kit.mat(0x3a2a5a, { emissive: 0xffc23a, emissiveIntensity: 0.15 }), 24); disc.position.y = 0.22; face.add(disc);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const r = kit.box(0.1, 0.05, 0.3, F.m('gold')); r.position.set(Math.sin(a) * 0.86, 0.22, Math.cos(a) * 0.86); r.rotation.y = a; g.add(r); }
    return g; },
  () => [box(2, 0.25, 2)], ShadowPlate);

// ================================================================ SUN-SAIL LIFT
class SunSailLift extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.acc = 0; this.light = 0; this.sail = this.object3D.getObjectByName('sail'); this.sailM = null; this.sail?.traverse((o) => { if (o.isMesh && !this.sailM) { o.material = o.material.clone(); this.sailM = o.material; } }); }
  step(dt, ctx) {
    this.acc -= dt; if (this.acc <= 0) { this.acc = 0.12; const top = this.world(0, 2.6, 0); this.light = litByBeam(this, ctx) || heroLight(ctx, top, 3) ? 1.5 : sunPhase(ctx) === 'night' ? 0 : inShade(ctx, top, { ignore: this, hero: false }) ? 0.5 : 1; }
    const goal = bool(this.part, 'beamOnly', false) ? (this.light >= 1.5 ? 1 : 0) : this.light >= 1.5 ? 1 : this.light >= 1 ? 0.66 : 0;
    const rate = 1 / Math.max(0.5, num(this.part, 'time', 3)); this.k += clamp(goal - this.k, -rate * dt * 1.4, rate * dt);
    const rise = num(this.part, 'rise', 6); this.setPose(_v.set(this.home.x, this.home.y + rise * ease(this.k), this.home.z), this.yaw0);
    if (this.sailM) this.sailM.emissiveIntensity = this.light >= 1.5 ? 0.9 : this.light >= 1 ? 0.35 : 0.05;
  }
  beamHit(b, ctx) { markBeam(this, ctx); return null; }
}
export const sunSailLift = mech('dune_sun_sail_lift', 'Sun-Sail Lift', 'SUN: a platform under a golden sail that rises only while the sail is lit: a sunbeam on the sail lifts it all the way, plain sunlight two thirds, shade (or night) lets it sink', [3, 3.2, 3],
  { tier: 1, tags: ['sun', 'light', 'beam', 'lift', 'elevator', 'platform', 'signature', 'moving platform'], props: { rise: NUM('Rise (m)', 6, 1, 24, 0.5), time: NUM('Seconds to the top', 3, 0.5, 20, 0.5), beamOnly: BOOL('Only a sunbeam lifts it', false) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const deck = tombBlock(kit, 3, 0.4, 3, { band: false }); g.add(deck);
    const mast = kit.cyl(0.08, 0.1, 2.4, F.m('gold'), 8); mast.position.y = 0.4; mast.geometry.translate(0, 1.2, 0); g.add(mast);
    const sail = kit.group(); sail.name = 'sail'; g.add(sail); const s = kit.box(2.2, 1.5, 0.06, kit.mat(0xffe7a8, { emissive: 0xffc23a, emissiveIntensity: 0.3, side: THREE.DoubleSide })); s.position.set(0, 2.0, 0); sail.add(s);
    const d = sunDisc(kit, 0.35); d.position.set(0, 2.0, 0.06); sail.add(d); return g; },
  () => [box(3, 0.4, 3), box(2.2, 1.5, 0.1, [0, 1.25, 0])], SunSailLift);

// ================================================================ SAND BODY
class SandBody extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.marks = String(part.props?.marks ?? '0, 2, 4, 6').split(/[ ,;]+/).map(Number).filter(Number.isFinite); if (!this.marks.length) this.marks = [0];
    this.i = clamp(Math.round(num(part, 'start', this.marks.length - 1)), 0, this.marks.length - 1); this.level = this.marks[this.i]; this.goal = this.level; this.prevCh = false; this.name = str(part, 'name', '');
    this.skirt = this.object3D.getObjectByName('skirt'); this.top = this.object3D.getObjectByName('top'); this.apply(true);
  }
  setMark(i) { i = clamp(Math.round(i), 0, this.marks.length - 1); if (i === this.i) return; this.i = i; this.goal = this.marks[i]; this.sfx('stomp', { pitch: 0.5, volume: 0.4 }); }
  onRuleAction(verb, args) {
    const v = args?.value;
    if (verb === 'setLevel') { this.setMark(+v || 0); return true; }
    if (verb === 'waterLevel' || verb === 'drain') {
      if (verb === 'drain' || v === 'drain') this.setMark(0); else if (v === 'fill') this.setMark(this.marks.length - 1);
      else if (v === 'next') this.setMark((this.i + 1) % this.marks.length); else if (typeof v === 'string' && /^[+-]/.test(v)) this.setMark(this.i + (+v || 0)); else if (Number.isFinite(+v)) this.setMark(+v);
      return true;
    }
    return false;
  }
  apply(force) {
    // The top rides between marks. Keep the lower edge of the sand anchored
    // below the lowest mark and use the same depth for the visible side walls.
    const h=Math.max(.35,this.level-Math.min(...this.marks)+num(this.part,'below',1));
    this.colliderDescs[0].h=h;
    this.colliderDescs[0].offset[1]=-h;
    if(this.skirt){this.skirt.scale.y=h-.3; this.skirt.position.y=-h;}
    this.setPose(_v.set(this.home.x,this.home.y+this.level,this.home.z),this.yaw0);
  }
  step(dt, ctx) {
    const mode = str(this.part, 'mode', 'channel'), ch = str(this.part, 'channel', '');
    if (ch) { const on = sig(ctx, ch); if (mode === 'channel') { const want = on !== bool(this.part, 'invert', false) ? this.marks.length - 1 : 0; if (want !== this.i) this.setMark(want); } else if (on && !this.prevCh) this.setMark((this.i + 1) % this.marks.length); this.prevCh = on; }
    const rate = num(this.part, 'rate', 1); const d = this.goal - this.level;
    if (Math.abs(d) > 1e-4) { this.level += clamp(d, -rate * dt, rate * dt); this.apply(); if (Math.random() < dt * 12) this.burst('dust', this.world((Math.random() - 0.5) * 3, 0.1, (Math.random() - 0.5) * 3), { count: 1, color: 0xedcf8e }); }
    // wading: a little drag while standing on it
    const p = this.player; if (p && this.standing()) { const k = Math.pow(num(this.part, 'drag', 0.8), dt * 6); p.vel.x *= k; p.vel.z *= k; }
  }
}
export const sandBody = mech('dune_sand_body', 'Sand Body', 'FLOWING SAND: a sand floor of any size that rises and drains between height marks: on a channel (low / high), stepping one mark per pulse, or by rules (Water level: drain / fill / next / +1 / mark number). Re-floor a room at several heights, bury and reveal paths; it slows you a little', [4, 1, 4],
  { scaleMode: 'xz', tier: 1, tags: ['sand', 'level', 'fill', 'drain', 'floor', 'lift', 'signature', 'volume'], accepts: ['waterLevel', 'drain', 'setLevel'],
    props: { name: TXT('Name (for rules / bosses)', '', ''), marks: TXT('Height marks (m)', '0, 2, 4, 6', 'Heights above where the part is placed'), start: NUM('Starting mark (0 = lowest)', 3, 0, 11), mode: SEL('Channel', ['channel', 'step'], 'channel'), channel: CH0, invert: BOOL('Invert channel', false), rate: NUM('Speed (m/s)', 1, 0.1, 10, 0.1), drag: NUM('Grip (1 = none, lower = slower wading)', 0.8, 0.3, 1, 0.05), below: NUM('Sand depth below the lowest mark (m)', 1, 0, 20, 0.5) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const top = kit.tiledBox ? kit.tiledBox(4, 0.3, 4, kit.mat(0xffffff, { map: kit.tex?.('ripple') }), { scale: part.scale }) : kit.box(4, 0.3, 4, F.m('sand')); top.name = 'top'; top.position.y = -0.3; recolor(top, C.sand); g.add(top);
    const skirt = kit.box(3.96, 1, 3.96, F.m('sandDark')); skirt.name = 'skirt'; skirt.position.y = -1.31; g.add(skirt); return g; },
  () => [box(4, 0.3, 4, [0, -0.3, 0])], SandBody);
function recolor(o, c) { o?.traverse?.((m) => { if (m.isMesh && m.material?.color) { m.material = m.material.clone(); m.material.color.setHex(c); } }); }

// ================================================================ SANDFALL
class Sandfall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.fall = this.object3D.getObjectByName('fall'); this.k = 1; this.letsLight = false; }
  flowing(ctx) { const ch = str(this.part, 'channel', ''); if (ch) return sig(ctx, ch) !== bool(this.part, 'invert', false); const P = Math.max(0.5, num(this.part, 'period', 4)), duty = clamp(num(this.part, 'duty', 0.6), 0.05, 1); return ((ctx.time || 0) + num(this.part, 'offset', 0)) % P < P * duty; }
  step(dt, ctx) {
    const on = this.flowing(ctx); this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 8);
    if (this.fall) { this.fall.scale.y = Math.max(0.01, this.k); this.fall.visible = this.k > 0.02; this.fall.material && (this.fall.material.map && (this.fall.material.map.offset.y -= dt * 1.5)); }
    const solid = bool(this.part, 'solid', true); this.setColEnabled(0, solid && this.k > 0.5);
    const p = this.player; if (!p || this.k < 0.5) return; const l = this.playerLocal(); const H = num(this.part, 'height', 4);
    if (Math.abs(l.x) < 1.6 && Math.abs(l.z) < 0.6 && l.y < H && l.y > -0.5) {
      if (p._duneShadeT > 0) return; // the parasol parts the sand
      if (!solid) { p.vel.y = Math.min(p.vel.y, -6); p.vel.x -= Math.sin(this.yaw) * 4 * dt * 10; p.vel.z -= Math.cos(this.yaw) * 4 * dt * 10; }
    }
  }
}
export const sandfall = mech('dune_sandfall', 'Sandfall', 'FLOWING SAND: a curtain of pouring sand on a timer (or channel). Solid: it blocks you and sunbeams and hides whatever is behind it while it flows. Soft: you (and karts) can push through, but it shoves you down and back. A Shade Parasol parts it', [3.2, 4, 1],
  { tier: 0, tags: ['sand', 'curtain', 'waterfall', 'secret', 'timer', 'gate', 'beam'], props: { solid: BOOL('Solid while flowing', true), period: NUM('Cycle (s)', 4, 0.5, 30, 0.5), duty: NUM('Flowing share of the cycle', 0.6, 0.05, 1, 0.05), offset: NUM('Offset (s)', 0, 0, 30, 0.1), channel: { ...CH0, label: 'Flows while channel on (empty = timer)' }, invert: BOOL('Invert channel', false), height: NUM('Height (m)', 4, 1, 16, 0.5) } },
  (part, kit) => { const F = D(kit); const H = num(part, 'height', 4); const g = kit.group(); const lip = F.panel(3.4, 0.4, 1, 'stoneDark', 0.05); lip.position.y = H; g.add(lip);
    const fall = kit.box(3.2, H, 0.5, kit.mat(0xedcf8e, { transparent: true, opacity: 0.85 })); fall.geometry.translate(0, -H / 2, 0); fall.position.y = H; fall.name = 'fall'; g.add(fall);
    const pile = kit.blob ? kit.blob(1.6, F.m('sand'), undefined, 1, 0.25, 0.6) : kit.box(3, 0.3, 1, F.m('sand')); g.add(pile); return g; },
  (part) => { const H = num(part, 'height', 4); return [box(3.2, H, 0.5), box(3.4, 0.4, 1, [0, H, 0])]; }, Sandfall);

// ================================================================ BOULDER RUN (+ boulder)
class BoulderRun extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = -1; this.list = []; }
  step(dt, ctx) {
    const P = Math.max(0.8, num(this.part, 'period', 4)); const T = (ctx.time || 0) + num(this.part, 'phase', 0) * P; const k = Math.floor(T / P);
    if (k !== this.n) { this.n = k; const b = spawnB(ctx, this, T - k * P); if (b) this.list.push(b); this.list = this.list.filter((e) => e && e.alive !== false && !e._removed); this.sfx('stomp', { pitch: 0.5, volume: 0.4 }); }
  }
}
function spawnB(ctx, run, age) { try { return ctx.spawn?.('dune_boulder', { pos: [run.home.x, run.home.y, run.home.z], yawRad: run.yaw0, props: { length: num(run.part, 'length', 24), speed: num(run.part, 'speed', 6), size: num(run.part, 'size', 1.6), age } }) || null; } catch (e) { return null; } }
class Boulder extends Mech {
  constructor(part, ctx) { super(part, ctx); this.t = num(part, 'age', 0); this.L = num(part, 'length', 24); this.v = num(part, 'speed', 6); this.r = num(part, 'size', 1.6) / 2; this.rock = this.object3D.getObjectByName('rock'); this.y = this.home.y; }
  step(dt, ctx) {
    const s = this.t * this.v; if (s > this.L) { this.burst('debris', this.pos.clone().setY(this.pos.y + this.r), { count: 10, color: 0xb98a4e }); this.sfx('break', { pitch: 0.6, volume: 0.5 }); try { ctx.despawn?.(this); } catch (e) {} this.t = -1e9; return; }
    const x = this.home.x + Math.sin(this.yaw0) * s, z = this.home.z + Math.cos(this.yaw0) * s; let y = this.y; try { const g = ctx.world?.groundAt?.(x, z, y + 1.5, 4); if (g) y = g.y; } catch (e) {} this.y = y;
    this.setPose(_v.set(x, y, z), this.yaw0); if (this.rock) this.rock.rotation.x = s / this.r;
    const p = this.player; if (p && Math.hypot(p.pos.x - x, p.pos.z - z) < this.r + 0.4 && p.pos.y < y + this.r * 2 && p.pos.y + 1.4 > y) hurtPlayer(ctx, _w.set(x, y, z), { knockback: 10 });
    for (const e of ctx.world?.entitiesInRadius?.(_w.set(x, y + this.r, z), this.r + 1.2, (q) => q.isKart || q.isVehicle) || []) { if ((e._duneBonk || 0) > (ctx.time || 0)) continue; e._duneBonk = (ctx.time || 0) + 1.2; try { e.hitReact?.('spin', { from: this }) ?? e.onHit?.({ kind: 'blunt', damage: 1, from: this }); } catch (err) {} }
  }
}
export const boulderRun = mech('dune_boulder_run', 'Boulder Run', 'A carved chute that releases a rolling boulder down a fixed lane (along +Z) every period, always on the same beat. Heroes get bowled over, karts spin out', [2.4, 2.4, 2.4],
  { tier: 1, tags: ['boulder', 'rock', 'roll', 'hazard', 'timer', 'lane', 'kart', 'trap'], props: { period: NUM('Every (s)', 4, 0.8, 30, 0.1), phase: NUM('Phase (0..1)', 0, 0, 1, 0.05), length: NUM('Lane length (m)', 24, 4, 120, 1), speed: NUM('Speed (m/s)', 6, 1, 30, 0.5), size: NUM('Boulder size (m)', 1.6, 0.6, 4, 0.1) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const arch = tombBlock(kit, 2.4, 0.4, 2.4, { band: false }); arch.position.y = 2.0; g.add(arch); for (const sx of [-1, 1]) { const p = F.panel(0.4, 2.0, 2.4, 'stoneDark', 0.04); p.position.x = sx * 1.0; g.add(p); } const gl = glyph(kit, 'sun', 0.6, 'gold'); gl.position.set(0, 2.05, 1.22); g.add(gl); return g; },
  () => [box(2.4, 0.4, 2.4, [0, 2.0, 0]), box(0.4, 2.0, 2.4, [-1.0, 0, 0]), box(0.4, 2.0, 2.4, [1.0, 0, 0])], BoulderRun);
export const boulder = mech('dune_boulder', 'Rolling Boulder', 'A boulder from a Boulder Run (spawned by it)', [1.6, 1.6, 1.6], { hidden: true },
  (part, kit) => { const F = D(kit); const g = kit.group(); const r = num(part, 'size', 1.6) / 2; const rock = kit.group(); rock.name = 'rock'; rock.position.y = r; g.add(rock); rock.add(kit.blob ? kit.blob(r, F.m('stoneDark'), undefined, 1, 0.95, 1) : ball(kit, r, F.m('stoneDark'))); const band = torusC(kit, r * 0.98, r * 0.08, F.m('gold'), undefined, 20); band.rotation.y = Math.PI / 2; rock.add(band); return g; },
  null, Boulder);

// ================================================================ MIRROR CART
class MirrorCart extends Mech {
  constructor(part, ctx) { super(part, ctx); this.stops = clamp(Math.round(num(part, 'stops', 3)), 2, 8); this.L = num(part, 'length', 8); this.i = 0; this.s = 0; this.talkRange = 2; this.bubbleY = 2.4; this.cd = 0; this.head = this.object3D.getObjectByName('cart'); this.glowT = 0; }
  canInteract() { return str(this.part, 'mode', 'push') === 'push'; }
  interact() { if (this.cd > 0) return; this.cd = 0.4; this.i = (this.i + 1) % this.stops; this.sfx('switch', { pitch: 0.7 }); }
  goal(ctx) { if (str(this.part, 'mode', 'push') === 'motor') { const v = num(this.part, 'speed', 1.5); const u = ((ctx.time || 0) * v) % (2 * this.L); return u <= this.L ? u : 2 * this.L - u; } return (this.i / (this.stops - 1)) * this.L; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; if (this.glowT > 0) this.glowT -= dt;
    if (str(this.part, 'mode', 'push') === 'push') { linkInteract(this, ctx, dt, '⇢ Push the mirror'); if (this.cd <= 0 && struckBy(this, ctx, 1.3, 1.2)) this.interact(); }
    const g = this.goal(ctx); this.s += clamp(g - this.s, -4 * dt, 4 * dt);
    if (this.head) this.head.position.z = this.s;
    this.cartPos = this.world(0, 1.2, this.s);
  }
  beamHit(b) { // mirror plane faces `angle` (deg) from the rail; reflection off it
    const a = this.yaw + (num(this.part, 'angle', 45) * Math.PI) / 180; this.glowT = 0.1;
    const n = _v.set(Math.sin(a), 0, Math.cos(a)); const dn = b.d.dot(n); if (dn >= 0) return null; const r = b.d.clone().addScaledVector(n, -2 * dn);
    return [{ o: b.point.clone().addScaledVector(r, 0.5), d: r }];
  }
  dispose() { unlinkInteract(this); }
}
export const mirrorCart = mech('dune_mirror_cart', 'Mirror Cart', 'A sun mirror on a straight rail (along +Z). Push: E (or hit) rolls it to the next of its stops. Motor: it rolls back and forth by itself, sweeping its reflection across the room', [1.4, 2.4, 9],
  { tier: 1, tags: ['light', 'beam', 'mirror', 'rail', 'cart', 'puzzle', 'moving'], props: { mode: SEL('Moves', ['push', 'motor'], 'push'), stops: NUM('Stops', 3, 2, 8), length: NUM('Rail length (m)', 8, 2, 30, 0.5), speed: NUM('Motor speed (m/s)', 1.5, 0.2, 8, 0.1), angle: NUM('Mirror facing (deg)', 45, -180, 180, 15) } },
  (part, kit) => { const F = D(kit); const L = num(part, 'length', 8); const g = kit.group();
    for (const sx of [-1, 1]) { const r = kit.box(0.08, 0.08, L + 1, F.m('gold')); r.position.set(sx * 0.45, 0.04, L / 2); g.add(r); }
    for (let i = 0; i <= Math.round(L); i++) { const t = kit.box(1.2, 0.06, 0.18, F.m('stoneDark')); t.position.set(0, 0.02, i); g.add(t); }
    const cart = kit.group(); cart.name = 'cart'; g.add(cart);
    cart.add(F.panel(1.1, 0.35, 1.3, 'stone', 0.04)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = cylC(kit, 0.14, 0.14, 0.08, F.m('obsidian'), 10); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.45, 0.14, sz * 0.4); cart.add(w); }
    const head = kit.group(); head.rotation.y = (num(part, 'angle', 45) * Math.PI) / 180; head.position.y = 0.35; cart.add(head);
    const fr = torusC(kit, 0.5, 0.06, F.m('gold'), undefined, 20); fr.position.y = 0.9; head.add(fr);
    const gl = cylC(kit, 0.46, 0.46, 0.05, kit.mat(0xfff4d0, { emissive: 0x8a7a40, metalness: 0.2 }), 22); gl.rotation.x = Math.PI / 2; gl.position.y = 0.9; head.add(gl);
    return g; },
  null, MirrorCart);
// the cart's mirror is a moving collider owned by a tiny follower entity would be heavier; instead the cart keeps one collider that
// slides with it (rebuilt as a sensor-free solid each step through setColEnabled is not possible), so beams are caught by a child:
// see MirrorCartHead below (spawned on demand).
class MirrorCartHead extends Mech { beamHit(b, ctx) { return this.owner?.beamHit?.(b, ctx) ?? null; } }
export const mirrorCartHead = mech('dune_mirror_cart_head', 'Mirror Cart Mirror', 'The moving mirror of a Mirror Cart (spawned by it)', [1, 1.6, 0.3], { hidden: true }, () => new THREE.Group(), () => [cyl(0.5, 1.2, [0, 0.6, 0])], MirrorCartHead);
const _cartStep = MirrorCart.prototype.step;
MirrorCart.prototype.step = function (dt, ctx) {
  _cartStep.call(this, dt, ctx);
  if (this._mh === undefined) { this._mh = null; try { this._mh = ctx.spawn?.('dune_mirror_cart_head', { pos: [this.pos.x, this.pos.y + 0.35, this.pos.z], yawRad: this.yaw }) || null; if (this._mh) this._mh.owner = this; } catch (e) {} }
  if (this._mh && this._mh.alive !== false) { const w = this.world(0, 0.35, this.s); this._mh.setPose?.(w, this.yaw); }
};

export const SUN_MECHS = [sunWheel, shadowPlate, sunSailLift, sandBody, sandfall, boulderRun, boulder, mirrorCart, mirrorCartHead];
