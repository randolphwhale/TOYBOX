import { strikeBtn } from '../../input/strike.js';
import { awningTop } from "./canopies.js";
// carni Wave 4 mechanisms: the RHYTHM half of the carnival (everything here keys off the level Beat Clock, ctx.beat, so it
// is deterministic and speeds up when the tempo changes: see the Tempo Lever and Maestro Metronome).
//   SIGNATURE: Beat Blocks (two colour sets swap solid/ghost every N beats), Gear Train Cog (wind one cog and every meshing
//   cog turns, alternating direction, riders carried), Mainspring Barrel (a wind battery that powers a channel), Calliope
//   Organ (pipe pads: replay the lit tune to open a channel), Tempo Lever (sets the level BPM), Teeter Board (a brass weight
//   drops on the downbeat: stand on the low end to be flung). Plus the Whack-a-Cog Booth (midway game).
import * as THREE from 'three';
import { Mech, num, bool, str, spawnPart, V3 } from '../../parts/mech_util.js';
import { box, cyl } from '../../collision/shapes.js';
import { levelBpm } from '../../systems/behaviors.js';
import { npcHub } from '../../systems/npc.js';
import { K, C, cylC, ball, windKey, windPips, bulb, bulbRow, stripeCyl, brassGear, awning } from './models.js';
import { Winder, toast, sig, setSig, tellOnce } from './windup.js';

const _v = new THREE.Vector3();
const TAU = Math.PI * 2;
const NUM = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, ...(tip ? { tip } : {}) });
const CH = (d = 'A', label = 'Channel') => ({ type: 'channel', label, default: d });
const named = (o, n) => { o.name = n; return o; };
const mod = (a, n) => ((a % n) + n) % n;
// beats since time 0 (level Beat Clock when there is one, else level bpm)
export const beatsNow = (ctx) => { const b = ctx?.beat; if (b?.beatsAt) return b.beatsAt(); return ((Number.isFinite(ctx?.time) ? ctx.time : 0) * levelBpm(ctx)) / 60; };
export const sigOf = (ctx) => (ctx?.beat?.sig === 3 ? 3 : ctx?.beat?.sig === 4 ? 4 : +ctx?.level?.settings?.timeSig === 3 ? 3 : 4);
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: extra.category || 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0,
  tags: ['carnival', ...(extra.tags || [])], props: extra.props || {}, buildMesh, colliders, create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined, hidden: !!extra.hidden,
});
function keyAssembly(kit, x, y, z, s = 1, yaw = Math.PI) {
  const g = kit.group(); g.position.set(x, y, z); g.rotation.y = yaw;
  const k = windKey(kit, s); g.add(k); const p = windPips(kit, s * 0.9); p.position.set(0, 0.55 * s, 0.15 * s); g.add(p);
  return g;
}

// ============================================================ 1. Beat Blocks
// A row of blocks in two colour sets (pattern string over A/B/-, e.g. "ABAB" or "AABB-A"). Set A is solid for N beats while B is
// a ghost, then they swap. The beat before a swap, the leaving set flashes. Pattern length = block count.
const BB_COL = { A: 'crimson', B: 'teal' };
class BeatBlocks extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.pat = patOf(part); this.every = Math.max(1, Math.round(num(part, 'every', 2))); this.offset = Math.round(num(part, 'offset', 0));
    this.blocks = this.pat.map((s, i) => ({ s, o: this.object3D.getObjectByName('bb' + i) })); this.on = null; this._m = null;
  }
  mats() { if (!this._m && this.ctx.kit) { const F = K(this.ctx.kit); this._m = { A: F.m('crimson'), B: F.m('teal'), Ag: this.ghost(F, 'crimson'), Bg: this.ghost(F, 'teal'), warn: F.g('bulb', 1.2) }; } return this._m; }
  ghost(F, c) { const m = F.m(c).clone(); m.transparent = true; m.opacity = 0.22; m.depthWrite = false; return m; }
  step() {
    const B = beatsNow(this.ctx) + this.offset, k = Math.floor(B / this.every), on = mod(k, 2) === 0 ? 'A' : 'B', warn = B - k * this.every > this.every - 1 + 0.4 && this.every >= 1;
    if (on !== this.on) { this.on = on; this.blocks.forEach((b, i) => this.setColEnabled(i, b.s === on)); if (this.t > 0.1) this.sfx('click', { pitch: on === 'A' ? 1.2 : 0.9, volume: 0.5 }); }
    const m = this.mats(); if (!m) return;
    const blink = warn && Math.floor(B * 4) % 2 === 0;
    for (const b of this.blocks) { if (!b.o || b.s === '-') continue; const solid = b.s === on; const mat = solid ? (blink ? m.warn : m[b.s]) : m[b.s + 'g']; if (b.o.userData.cur !== mat) { b.o.userData.cur = mat; b.o.traverse((x) => { if (x.isMesh && x.name !== 'bbpip') x.material = mat; }); } b.o.scale.y = solid ? 1 : 0.92; }
  }
}
const patOf = (part) => { const s = String(part?.props?.pattern ?? 'ABAB').toUpperCase().replace(/[^AB-]/g, '').slice(0, 16); return (s || 'ABAB').split(''); };
export const beatBlocks = mech('carni_beat_blocks', 'Beat Blocks', 'SIGNATURE: a row of drum-skin blocks in two colours that swap solid/ghost on the beat (every N beats; the leaving set flashes on the last beat). Pattern uses A, B and - (gap)', [8, 1, 2],
  { tags: ['rhythm', 'beat', 'timing', 'platform', 'signature'], props: { pattern: { type: 'string', label: 'Pattern (A/B/-)', default: 'ABAB' }, every: NUM('Beats per swap', 2, 1, 8, 1), offset: NUM('Beat offset', 0, 0, 7, 1), spacing: NUM('Spacing (m)', 2, 1.2, 6, 0.1) } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const P = patOf(part), sp = num(part, 'spacing', 2);
    P.forEach((s, i) => { const x = (i - (P.length - 1) / 2) * sp; if (s === '-') return; const b = named(kit.group(), 'bb' + i); b.position.x = x;
      const drum = kit.cyl(0.85, 0.85, 0.7, F.m(BB_COL[s]), 16); b.add(drum); const skin = kit.cyl(0.8, 0.8, 0.04, F.m('cream'), 16); skin.position.y = 0.7; b.add(skin);
      for (const y of [0.04, 0.62]) { const band = kit.cyl(0.88, 0.88, 0.06, F.m('brass'), 16); band.position.y = y; b.add(band); }
      const pip = named(kit.box(0.24, 0.03, 0.24, F.g(s === 'A' ? 'bulb' : 'mint', 1)), 'bbpip'); pip.position.y = 0.73; b.add(pip); g.add(b); });
    return g; },
  (part) => { const P = patOf(part), sp = num(part, 'spacing', 2); return P.map((s, i) => box(s === '-' ? 0.01 : 1.6, s === '-' ? 0.01 : 0.74, s === '-' ? 0.01 : 1.6, [(i - (P.length - 1) / 2) * sp, s === '-' ? -50 : 0, 0])); },
  BeatBlocks);

// ============================================================ 2. Gear Train Cog
// A flat walkable cog. Wind its key (or feed its belt) and it turns; any carni cog whose rim meshes with a turning cog turns too,
// the other way, at the radius ratio. Riders are carried round. 'Motor' cogs need no winding.
class GearCog extends Mech {
  get hittable() { return true; }
  constructor(part, ctx) {
    super(part, ctx); this.R = Math.max(1, num(part, 'radius', 2.5)); this.motor = bool(part, 'motor', false); this.base = num(part, 'speed', 0.6);
    this.w = this.motor ? null : new Winder(this, { per: num(part, 'per', 10), start: num(part, 'start', 0), belt: str(part, 'belt', ''), label: 'Wind cog', keyAt: [0, 1.3, 0] });
    this.omega = 0; this.ang = this.yaw0; this.drive = 0; this.spin = this.object3D.getObjectByName('cogspin');
    const reg = (ctx._carniCogs ||= new Set()); reg.add(this); this.reg = reg;
  }
  onHit(hit) { return this.w?.tryHit(hit) || false; }
  dispose() { this.w?.dispose(); this.reg?.delete(this); }
  // solve the train once per frame (whoever updates first after time advances)
  solve() {
    const reg = this.reg, t = this.ctx.time; if (reg._t === t) return; reg._t = t;
    const all = [...reg].filter((c) => c.alive !== false); for (const c of all) c.drive = null;
    const q = []; for (const c of all) { const r = c.motor ? 1 : c.w?.rate || 0; if (r > 0) { c.drive = c.base * r * (c.motor && num(c.part, 'dir', 1) < 0 ? -1 : 1); q.push(c); } }
    while (q.length) { const a = q.shift(); for (const b of all) { if (b.drive != null) continue; const d = Math.hypot(a.home.x - b.home.x, a.home.z - b.home.z); if (Math.abs(a.home.y - b.home.y) < 1.2 && d < a.R + b.R + 0.5) { b.drive = (-a.drive * a.R) / b.R; q.push(b); } } }
    for (const c of all) if (c.drive == null) c.drive = 0;
  }
  step(dt) {
    this.w?.step(dt); this.solve();
    this.omega += (this.drive - this.omega) * Math.min(1, dt * 4); this.ang += this.omega * dt;
    this.setPose(this.home, this.ang);
    if (this.spin) this.spin.rotation.y = 0;
  }
}
export const gearCog = mech('carni_gear_cog', 'Gear Train Cog', 'SIGNATURE: a giant flat brass cog you can stand on. Wind one (key, hit or belt) and every cog meshing with it turns, alternating direction at the size ratio. Set Motor for a cog that always turns', [5, 0.8, 5],
  { tags: ['gear', 'cog', 'rotating', 'platform', 'windup', 'chain', 'signature'], props: { radius: NUM('Radius (m)', 2.5, 1, 8, 0.25), speed: NUM('Turn speed (rad/s)', 0.6, 0.1, 3, 0.1), motor: { type: 'boolean', label: 'Motor (always turns)', default: false }, dir: NUM('Motor direction (1 / -1)', 1, -1, 1, 2), per: NUM('Seconds per wind', 10, 2, 30, 1), start: NUM('Starts wound (0-3)', 0, 0, 3, 1), belt: { type: 'channel', label: 'Belt channel', default: '' } } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const R = Math.max(1, num(part, 'radius', 2.5)); const n = Math.max(8, Math.round(R * 5));
    const disc = kit.cyl(R * 0.86, R * 0.86, 0.6, F.m('brass'), Math.max(16, n * 2)); g.add(disc);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const t = kit.box(R * 0.26, 0.56, Math.max(0.3, (TAU * R) / n * 0.45), F.m('brass')); t.position.set(Math.sin(a) * R * 0.94, 0.02, Math.cos(a) * R * 0.94); t.rotation.y = a + Math.PI / 2; g.add(t); }
    const inlay = kit.cyl(R * 0.62, R * 0.62, 0.03, F.m('crimson'), 24); inlay.position.y = 0.6; g.add(inlay);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const sp = kit.box(R * 0.5, 0.04, 0.22, F.m('brassDark')); sp.position.set(Math.sin(a) * R * 0.33, 0.62, Math.cos(a) * R * 0.33); sp.rotation.y = a + Math.PI / 2; g.add(sp); }
    const hub = kit.cyl(0.35, 0.35, 0.12, F.m('brassDark'), 12); hub.position.y = 0.62; g.add(hub);
    const arrow = kit.box(0.2, 0.05, R * 0.5, F.g('bulb', 0.7)); arrow.position.set(0, 0.64, R * 0.62); g.add(arrow);
    const sp = named(kit.group(), 'cogspin'); g.add(sp);
    if (!part?.props?.motor) { const post = kit.cyl(0.1, 0.12, 0.7, F.m('brassDark'), 8); post.position.set(0, 0.6, 0); g.add(post); g.add(keyAssembly(kit, 0, 1.3, 0, 0.8)); }
    return g; },
  (part) => { const R = Math.max(1, num(part, 'radius', 2.5)); return [cyl(R, 0.6)]; },
  GearCog);

// ============================================================ 3. Mainspring Barrel
// A big brass barrel that stores up to 3 winds (each lasts 'Seconds per wind'); while it holds any it powers its channel.
// Overwinding it fires a pulse on the burst channel instead.
class MainspringBarrel extends Mech {
  get hittable() { return true; }
  constructor(part, ctx) { super(part, ctx); this.w = new Winder(this, { per: num(part, 'per', 15), start: num(part, 'start', 0), belt: str(part, 'belt', ''), label: 'Wind barrel', keyAt: [0, 1.2, -1.1], onBurst: () => this.pulse() }); this.ch = str(part, 'channel', 'A'); this.drum = this.object3D.getObjectByName('drum'); this.pT = 0; this.was = false; }
  onHit(hit) { return this.w.tryHit(hit); }
  dispose() { this.w.dispose(); }
  pulse() { const b = str(this.part, 'burst', ''); if (b) { setSig(this.ctx, b, true); this.pT = 0.6; } }
  step(dt) {
    this.w.step(dt); const on = this.w.running;
    if (on !== this.was) { this.was = on; setSig(this.ctx, this.ch, on); if (on) tellOnce(this.ctx, 'barrel', 'The Mainspring Barrel powers its channel while it holds a wind.'); }
    if (this.pT > 0 && (this.pT -= dt) <= 0) setSig(this.ctx, str(this.part, 'burst', ''), false);
    if (this.drum) this.drum.rotation.y += dt * this.w.rate * 1.5;
  }
}
export const mainspringBarrel = mech('carni_mainspring_barrel', 'Mainspring Barrel', 'SIGNATURE: a wind battery. Wind it (up to 3) and it powers its channel while any wind is left; overwound, it also pulses the burst channel when it SPROINGs', [2, 2.2, 2],
  { tags: ['windup', 'battery', 'channel', 'switch', 'timer', 'signature'], props: { channel: CH('A'), burst: { type: 'channel', label: 'Burst channel (on SPROING)', default: '' }, per: NUM('Seconds per wind', 15, 3, 60, 1), start: NUM('Starts wound (0-3)', 0, 0, 3, 1), belt: { type: 'channel', label: 'Belt channel', default: '' } } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const base = F.panel(2, 0.25, 2, 'woodDark', 0.05); g.add(base);
    const drum = named(kit.group(), 'drum'); drum.position.y = 0.25; g.add(drum); const st = stripeCyl(kit, 0.8, 0.8, 1.5, 10, 'crimson', 'cream', 2); drum.add(st);
    for (const y of [0, 0.75, 1.45]) { const r = kit.cyl(0.84, 0.84, 0.08, F.m('brass'), 20); r.position.y = y; drum.add(r); }
    const lid = kit.cyl(0.84, 0.84, 0.1, F.m('brassDark'), 20); lid.position.y = 1.5; drum.add(lid);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 6, 24).rotateX(Math.PI / 2), F.m('brass')); coil.position.y = 1.62; drum.add(coil);
    const coil2 = coil.clone(); coil2.scale.setScalar(0.6); drum.add(coil2);
    g.add(keyAssembly(kit, 0, 1.2, -1.1, 0.9));
    const lamp = bulb(kit, 0.12, 'bulb'); lamp.position.set(0, 2.0, 0); g.add(lamp); return g; },
  () => [box(2, 0.25, 2), cyl(0.85, 1.85, [0, 0, 0])], MainspringBarrel);

// ============================================================ 4. Calliope Organ
// N stomp pads (pipes behind). It plays a tune by lighting pipes on the beat; step on the pads in that order to open the
// channel. A wrong pad replays the tune. Tune is a string of pad numbers (1..N), e.g. "1324".
class Calliope extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.n = Math.max(3, Math.min(6, Math.round(num(part, 'pads', 4)))); this.tune = tuneOf(part, this.n); this.ch = str(part, 'channel', 'A');
    this.pipes = []; this.pads = []; for (let i = 0; i < this.n; i++) { this.pipes.push(this.object3D.getObjectByName('pipe' + i)); this.pads.push(this.object3D.getObjectByName('pad' + i)); }
    this.mode = 'idle'; this.pi = 0; this.got = 0; this.onPad = -1; this.lit = -1; this.litT = 0; this.done = false; this._m = null; this.playFrom = 0;
  }
  mats() { if (!this._m && this.ctx.kit) { const F = K(this.ctx.kit); this._m = { off: F.m('brass'), on: F.g('bulb', 1.4), ok: F.g('mint', 1.2) }; } return this._m; }
  padAt() { const l = this.playerLocal(); if (!l || Math.abs(l.y - 0.25) > 0.5 || l.z < 0.4 || l.z > 2.2) return -1; const i = Math.round(l.x / 1.3 + (this.n - 1) / 2); return i >= 0 && i < this.n && Math.abs(l.x - (i - (this.n - 1) / 2) * 1.3) < 0.6 ? i : -1; }
  light(i, k = 0.5) { this.lit = i; this.litT = k; if (i >= 0) this.sfx('bell', { pitch: 0.7 + i * 0.18, volume: 0.7 }); }
  step(dt) {
    const B = beatsNow(this.ctx); const m = this.mats(); this.litT -= dt;
    const pl = this.playerLocal(); const near = pl && Math.hypot(pl.x, pl.z - 1) < this.n * 1.3;
    if (this.mode === 'idle' && near && !this.done) { this.mode = 'play'; this.pi = -1; this.playFrom = Math.ceil(B); toast(this.ctx, 'The Calliope plays a tune: step on the pads in the same order!'); }
    if (this.mode === 'play') { const k = Math.floor(B - this.playFrom); if (k >= 0 && k !== this.pi) { this.pi = k; if (k < this.tune.length) this.light(this.tune[k], 0.45); else { this.mode = 'listen'; this.got = 0; this.light(-1); } } }
    const pad = this.padAt();
    if (pad !== this.onPad) { this.onPad = pad; if (pad >= 0) { this.light(pad, 0.3); if (this.mode === 'listen') { if (pad === this.tune[this.got]) { this.got++; if (this.got >= this.tune.length) this.win(); } else { this.sfx('buzz', { volume: 0.6 }); this.mode = 'play'; this.pi = -1; this.playFrom = Math.ceil(B + 1); } } } }
    if (this.mode === 'idle' && !near) this.pi = -1;
    if (m) for (let i = 0; i < this.n; i++) { const on = this.done ? Math.floor(B) % this.n === i : i === this.lit && this.litT > 0; const mat = on ? (this.done ? m.ok : m.on) : m.off; const p = this.pipes[i]; if (p && p.userData.cur !== mat) { p.userData.cur = mat; p.traverse((x) => { if (x.isMesh) x.material = mat; }); } const pd = this.pads[i]; if (pd) pd.position.y = i === this.onPad ? -0.08 : 0; }
  }
  win() { this.done = true; this.mode = 'done'; setSig(this.ctx, this.ch, true); this.sfx('cheer'); this.burst('confetti', this.world(0, 3, 0), { count: 30 }); toast(this.ctx, 'Bravo! The Calliope sings its tune.'); }
}
const tuneOf = (part, n) => { const s = String(part?.props?.tune ?? '1324').replace(/[^1-6]/g, '').split('').map((c) => +c - 1).filter((i) => i < n); return s.length ? s.slice(0, 12) : [0, 2, 1, 3].filter((i) => i < n); };
export const calliope = mech('carni_calliope_organ', 'Calliope Organ', 'SIGNATURE: a steam organ with stomp pads. Walk up and it plays a tune on the beat by lighting its pipes: step on the pads in that order to open the channel. A wrong pad replays it', [6, 4.5, 3],
  { tags: ['rhythm', 'music', 'puzzle', 'simon', 'switch', 'signature'], props: { pads: NUM('Pads (3-6)', 4, 3, 6, 1), tune: { type: 'string', label: 'Tune (pad numbers)', default: '1324' }, channel: CH('A') } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const n = Math.max(3, Math.min(6, Math.round(num(part, 'pads', 4)))); const W = n * 1.3 + 0.6;
    const body = F.panel(W, 1.6, 1.2, 'crimson', 0.08); body.position.z = -0.8; g.add(body); const trim = kit.box(W + 0.1, 0.12, 1.3, F.m('brass')); trim.position.set(0, 1.6, -0.8); g.add(trim);
    const aw = awning(kit, W, 0.8); aw.position.set(0, 4.1, -0.5); g.add(aw);
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 1.3; const h = 1.6 + ((i * 7) % 5) * 0.3 + 0.4;
      const p = named(kit.group(), 'pipe' + i); p.position.set(x, 1.7, -0.9); g.add(p); p.add(kit.cyl(0.22, 0.22, h, F.m('brass'), 12)); const mouth = kit.box(0.24, 0.1, 0.05, F.m('brassDark')); mouth.position.set(0, 0.4, 0.22); p.add(mouth); const cap = kit.cyl(0.26, 0.22, 0.1, F.m('brass'), 12); cap.position.y = h; p.add(cap);
      const pad = named(kit.group(), 'pad' + i); pad.position.set(x, 0, 1.2); g.add(pad); pad.add(kit.cyl(0.55, 0.6, 0.22, F.m(i % 2 ? 'teal' : 'cream'), 16)); const num_ = kit.cyl(0.2, 0.2, 0.03, F.m('crimson'), 12); num_.position.y = 0.22; pad.add(num_); }
    const br = bulbRow(kit, W - 0.4, n * 2 + 1, 'bulb', 'crimson', 0.07); br.position.set(0, 1.35, -0.18); g.add(br); return g; },
  (part) => { const n = Math.max(3, Math.min(6, Math.round(num(part, 'pads', 4)))); const W = n * 1.3 + 0.6; return [box(W, 1.7, 1.2, [0, 0, -0.8]), box(W, 0.22, 1.6, [0, 0, 1.2])]; },
  Calliope);

// ============================================================ 5. Tempo Lever
// Press E at it to cycle the level tempo: slow / medium / fast. Every beat-synced thing in the level speeds up or slows down.
class TempoLever extends Mech {
  constructor(part, ctx) { super(part, ctx); this.tempi = [num(part, 'slow', 90), num(part, 'mid', 120), num(part, 'fast', 160)]; this.i = 1; this.arm = this.object3D.getObjectByName('arm'); this.ang = 0; this.ch = str(part, 'channel', ''); this.cd = 0;
    this.proxy = { pos: new THREE.Vector3(), alive: true, talkRange: 1.8, bubbleY: 0.4, bubble: '', canInteract: () => true, interact: () => this.pull() }; }
  pull() { if (this.cd > 0) return; this.cd = 0.4; this.i = (this.i + 1) % 3; const b = this.tempi[this.i]; try { this.ctx.beat?.setBpm?.(b); } catch (e) {} this.sfx('switch', { pitch: 0.8 + this.i * 0.3 }); toast(this.ctx, `Tempo: ${['Slow', 'Steady', 'Fast'][this.i]} (${b} bpm)`); if (this.ch) setSig(this.ctx, this.ch, this.i === 2); }
  step(dt) {
    if (this.cd > 0) this.cd -= dt;
    try { const h = npcHubOf(this.ctx); if (h) { if (h !== this._hub) { this._hub?.remove?.(this.proxy); h.add(this.proxy); this._hub = h; } this.proxy.pos.copy(this.world(0, 1, 0.5)); h.tick(dt); this.proxy.bubble = h.near === this.proxy && !h.panel ? `[E] Tempo lever (${['slow', 'steady', 'fast'][this.i]})` : ''; } } catch (e) {}
    const target = (this.i - 1) * 0.6; this.ang += (target - this.ang) * Math.min(1, dt * 10); if (this.arm) this.arm.rotation.x = this.ang;
    const B = beatsNow(this.ctx); const pend = this.object3D.getObjectByName('tick'); if (pend) pend.rotation.z = Math.sin(B * Math.PI) * 0.5;
  }
  dispose() { try { this._hub?.remove?.(this.proxy); } catch (e) {} this.proxy.alive = false; }
}
const npcHubOf = (ctx) => { try { return npcHub(ctx); } catch (e) { return null; } };
export const tempoLever = mech('carni_tempo_lever', 'Tempo Lever', 'SIGNATURE: a brass lever on a metronome stand. Press Action to cycle the level tempo (slow / steady / fast): beat blocks, clockwork foes and everything on the beat follow. Optional channel is on while Fast', [1.2, 2.2, 1.2],
  { tags: ['rhythm', 'tempo', 'bpm', 'lever', 'switch', 'signature'], props: { slow: NUM('Slow bpm', 90, 60, 200, 1), mid: NUM('Steady bpm', 120, 60, 200, 1), fast: NUM('Fast bpm', 160, 60, 200, 1), channel: { type: 'channel', label: 'On while Fast', default: '' } } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const base = kit.cyl(0.55, 0.65, 0.3, F.m('woodDark'), 12); g.add(base);
    const box_ = kit.cone(0.45, 1.6, F.m('crimson'), 4); box_.position.y = 0.3; box_.rotation.y = Math.PI / 4; g.add(box_);
    const tick = named(kit.group(), 'tick'); tick.position.set(0, 0.5, 0.25); g.add(tick); const rod = kit.box(0.04, 1.0, 0.04, F.m('brass')); tick.add(rod); const wt = kit.box(0.14, 0.14, 0.06, F.m('brass')); wt.position.y = 0.6; tick.add(wt);
    const arm = named(kit.group(), 'arm'); arm.position.set(0.45, 0.6, 0); g.add(arm); const a = kit.box(0.08, 1.1, 0.08, F.m('brass')); arm.add(a); const knob = ball(kit, 0.14, F.m('crimson')); knob.position.y = 1.15; arm.add(knob);
    const plate = F.panel(0.5, 0.18, 0.04, 'cream', 0.02); plate.position.set(0, 0.4, 0.42); g.add(plate); g.userData.refs = { tick, arm }; g.userData.fitSolids = 'replace'; return g; },
  () => [cyl(0.6, 1.9)], TempoLever);

// ============================================================ 6. Teeter Board
// A circus springboard that rocks every bar: on the downbeat a brass weight drops on the high end. Stand on the LOW end when it
// drops and you are flung high (the board telegraphs: the weight rattles on the last beat).
class Teeter extends Mech {
  constructor(part, ctx) { super(part, ctx); this.L = 2.6; this.board = this.object3D.getObjectByName('board'); this.wt = this.object3D.getObjectByName('weight'); this.tilt = 0.12; this.lastBar = null; this.power = num(part, 'power', 24); }
  step(dt) {
    const B = beatsNow(this.ctx), s = sigOf(this.ctx), bar = Math.floor(B / s), inBar = B - bar * s;
    const side = mod(bar, 2) ? 1 : -1; // high end this bar (+1 = +Z end up)
    if (this.lastBar !== null && bar !== this.lastBar) this.drop(-side); // the end that was high slams down
    this.lastBar = bar;
    const target = side * 0.12; this.tilt += (target - this.tilt) * Math.min(1, dt * 18);
    if (this.board) this.board.rotation.x = -this.tilt;
    if (this.wt) { const k = Math.max(0, inBar - (s - 1)); this.wt.position.set(0, 3.2 - k * 2.2 + (inBar > s - 1 ? Math.sin(this.t * 60) * 0.03 : 0), side * this.L); }
  }
  drop(highWas) {
    this.sfx('clang', { pitch: 0.7 }); this.burst('dust', this.world(0, 0.3, highWas * this.L), { count: 6 });
    const l = this.playerLocal(); const p = this.player; if (!l || !p) return;
    if (Math.abs(l.x) < 0.8 && l.z * highWas < -0.8 && Math.abs(l.z) < this.L + 0.6 && l.y < 1.4 && l.y > -0.3) { try { p.bounce(this.power, { source: 'spring' }); } catch (e) {} this.sfx('spring', { pitch: 1.1 }); this.burst('star', p.pos.clone(), { count: 6 }); tellOnce(this.ctx, 'teeter', 'FLUNG! Stand on the low end when the weight drops on the downbeat.'); }
  }
}
export const teeterBoard = mech('carni_teeter_board', 'Teeter Board', 'SIGNATURE: an acrobat\'s springboard that rocks every bar. A brass weight drops on the high end on each downbeat: stand on the LOW end at that moment to be flung sky-high', [1.6, 1.2, 6],
  { tags: ['rhythm', 'launcher', 'spring', 'seesaw', 'timing', 'signature'], props: { power: NUM('Launch power', 24, 10, 40, 1) } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const fulc = kit.cone(0.6, 0.7, F.m('brass'), 3); fulc.rotation.y = Math.PI / 2; g.add(fulc);
    const board = named(kit.group(), 'board'); board.position.y = 0.72; g.add(board); const pl = F.panel(1.2, 0.16, 6, 'wood', 0.04); pl.position.y = -0.08; board.add(pl);
    for (let i = 0; i < 6; i++) { const s = kit.box(1.22, 0.02, 0.5, F.m(i % 2 ? 'crimson' : 'cream')); s.position.set(0, 0.09, -2.5 + i); board.add(s); }
    for (const z of [-2.75, 2.75]) { const pad = kit.box(1.0, 0.05, 0.4, F.m('teal')); pad.position.set(0, 0.11, z); board.add(pad); }
    const wt = named(kit.group(), 'weight'); wt.position.set(0, 3.2, -2.6); g.add(wt); const wb = kit.cyl(0.45, 0.55, 0.6, F.m('iron'), 12); wt.add(wb); const lab = kit.box(0.6, 0.2, 0.02, F.m('bulb')); lab.position.set(0, 0.3, 0.5); wt.add(lab); const hook = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 12), F.m('brass')); hook.position.y = 0.75; wt.add(hook);
    for (const sx of [-1, 1]) { const post = kit.cyl(0.07, 0.07, 4.2, F.m('brass'), 8); post.position.set(sx * 0.95, 0, 0); g.add(post); } const top = kit.box(2, 0.1, 0.1, F.m('brass')); top.position.y = 4.2; g.add(top);
    return g; },
  () => [box(1.2, 0.85, 6, [0, 0, 0])], Teeter);

// ============================================================ 7. Whack-a-Cog booth
// Five cogs pop up from the counter on the beat; whack (attack near / hit) or stomp them while up. Score the target before the
// song ends (props) for channel + tickets. Restart by walking up again.
class WhackACog extends Mech {
  get hittable() { return true; }
  constructor(part, ctx) { super(part, ctx); this.cogs = []; for (let i = 0; i < 5; i++) this.cogs.push({ o: this.object3D.getObjectByName('cog' + i), up: 0, hit: 0 }); this.mode = 'idle'; this.score = 0; this.need = Math.round(num(part, 'target', 8)); this.len = Math.round(num(part, 'beats', 32)); this.lastB = -1; this.seed = 1; }
  onHit(hit) { if (this.mode !== 'run') return false; const pt = hit?.pos || hit?.from?.pos || this.player?.pos; let best = -1, bd = 2.2; this.cogs.forEach((c, i) => { if (c.up <= 0.5 || c.hit) return; c.o.getWorldPosition(_v); const d = pt ? Math.hypot(_v.x - pt.x, _v.z - pt.z) : 0; if (d < bd) { bd = d; best = i; } }); if (best < 0) return false; this.whack(best); return true; }
  whack(i) { const c = this.cogs[i]; c.hit = 1; this.score++; this.sfx('clang', { pitch: 1.4 + i * 0.1 }); c.o.getWorldPosition(_v); this.burst('star', _v.clone(), { count: 5 }); if (this.score === this.need) { this.sfx('cheer'); toast(this.ctx, `${this.score} cogs! Prize!`); setSig(this.ctx, str(this.part, 'channel', 'A'), true); const n = Math.round(num(this.part, 'prize', 3)); for (let k = 0; k < n; k++) spawnPart(this.ctx, 'carni_ticket', this.world((k - (n - 1) / 2) * 0.6, 1.6, 1.4), 0, {}, V3(0, 5, 2)); } }
  step(dt) {
    const B = beatsNow(this.ctx), nb = Math.floor(B); const l = this.playerLocal(); const near = l && Math.abs(l.x) < 3.2 && l.z > 0.4 && l.z < 3.5 && Math.abs(l.y) < 1.5;
    if (this.mode === 'idle' && near) { this.mode = 'run'; this.score = 0; this.start = nb + 1; toast(this.ctx, `Whack-a-Cog! Hit ${this.need} cogs as they pop up on the beat.`); }
    if (this.mode === 'run') {
      if (nb !== this.lastB && nb >= this.start) { this.lastB = nb; const k = nb - this.start; if (k >= this.len) { this.mode = 'cool'; this.coolT = 3; toast(this.ctx, this.score >= this.need ? `Final score ${this.score}!` : `Time! ${this.score}/${this.need}: walk up to try again.`); } else { const i = mod(k * 3 + ((k * k) % 5) + (k >> 2), 5); const c = this.cogs[i]; c.up = 1.0; c.hit = 0; } }
      if (near && ctx_attack(this.ctx)) { let best = -1, bd = 1.7; this.cogs.forEach((c, i) => { if (c.up <= 0.5 || c.hit) return; c.o.getWorldPosition(_v); const d = Math.hypot(_v.x - this.player.pos.x, _v.z - this.player.pos.z); if (d < bd) { bd = d; best = i; } }); if (best >= 0) this.whack(best); }
    }
    if (this.mode === 'cool' && (this.coolT -= dt) <= 0 && !near) { this.mode = 'idle'; if (bool(this.part, 'pulse', false)) setSig(this.ctx, str(this.part, 'channel', 'A'), false); }
    const spb = 60 / Math.max(60, this.ctx.beat?.bpm || levelBpm(this.ctx));
    for (const c of this.cogs) { if (c.up > 0) c.up -= dt / (spb * 1.6); const h = c.hit ? Math.max(0, c.up) * 0.3 : Math.max(0, Math.min(1, c.up * 4)); if (c.o) { c.o.position.y = 0.9 + h * 0.7 - 0.7; c.o.rotation.y += dt * (c.hit ? 12 : 0); } }
  }
}
const ctx_attack = (ctx) => !!strikeBtn(ctx.input)?.pressed;
export const whackACog = mech('carni_whack_a_cog', 'Whack-a-Cog Booth', 'Midway game: walk up and five brass cogs pop out of the counter on the beat. Whack them (attack next to them, or hit them) while they are up; reach the target for channel + tickets', [6, 3.6, 2.4],
  { tags: ['game', 'booth', 'stall', 'rhythm', 'prize', 'switch', 'midway'], props: { target: NUM('Cogs to win', 8, 1, 30, 1), beats: NUM('Beats per round', 32, 8, 96, 1), prize: NUM('Tickets prize', 3, 0, 10, 1), channel: CH('A'), pulse: { type: 'boolean', label: 'Channel off after round', default: false } } },
  (part, kit) => { const F = K(kit); const g = kit.group(); const counter = F.panel(5.6, 0.9, 1.4, 'crimson', 0.06); counter.position.z = -0.3; g.add(counter); const top = kit.box(5.8, 0.1, 1.5, F.m('brass')); top.position.set(0, 0.9, -0.3); g.add(top);
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 1.05; const hole = kit.cyl(0.42, 0.42, 0.02, F.m('ink'), 14); hole.position.set(x, 1.0, -0.3); g.add(hole); const c = named(kit.group(), 'cog' + i); c.position.set(x, 0.2, -0.3); g.add(c); const gr = brassGear(kit, 0.36, 0.14, 9); gr.position.y = 0.36; c.add(gr); const eye = kit.box(0.2, 0.05, 0.02, F.m('ink')); eye.position.set(0, 0.42, 0.08); c.add(eye); }
    const back = F.panel(5.6, 2.6, 0.12, 'cream', 0.04); back.position.set(0, 0.9, -1.0); g.add(back); const aw = awning(kit, 5.8, 1.2); aw.position.set(0, 3.5, -0.4); g.add(aw);
    for (const sx of [-1, 1]) { const p = stripeCyl(kit, 0.08, 0.08, 3.5, 6, 'crimson', 'cream', 1); p.position.set(sx * 2.85, 0, 0.3); g.add(p); }
    const br = bulbRow(kit, 5.2, 11, 'bulb', 'crimson', 0.07); br.position.set(0, 3.3, 0.3); g.add(br); return g; },
  () => [awningTop(5.8,1.2,3.5,-.4),...[-2.85,2.85].map(x=>cyl(.08,3.5,[x,0,.3])), box(5.6, 1.0, 1.4, [0, 0, -0.3]), box(5.6, 3.5, 0.12, [0, 0, -1.0])], WhackACog);

export const MECHS2 = [beatBlocks, gearCog, mainspringBarrel, calliope, tempoLever, teeterBoard, whackACog];
