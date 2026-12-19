// champ Wave 4 mechanisms: the tournament layer (each a verb no other mechanism in the game has).
//   Hype Turnstile  a gate whose bars only turn while your Hype is at N stars or more: earn the crowd, then pass
//   Bracket Gate    opens once the league (Bracket Board) has N of your wins, or when its channel turns on: unlock the next arena
//   Vault Horse     springboard + horse: the faster you hit the board, the further the handspring throws you (a walk is a hop)
//   Slalom Course   pairs of poles: pass through every pair IN ORDER before the time runs out to pulse its channel; miss one, start again
//   Shot Clock      a countdown that starts when you pass under it (or on its start channel); a score on its stop channel beats the
//                   buzzer (pulses "beat"), running out pulses "buzzer" (drop hazards, close gates)
import * as THREE from 'three';
import { Mech, num, str, chan, sfx, burst, toast, chanColor } from '../../parts/mech_util.js';
import { box, sensor } from '../../collision/shapes.js';
import { fillFit } from '../../gfx/signText.js';
import { C, F, pole } from './models.js';
import { hypeOf, hype, hypeTick } from './hype.js';

const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const M = (o) => ({ franchise: 'champ', category: 'contraptions', scaleMode: 'none', tier: 0, w4: true, ...o, tags: ['champ', 'sports', 'mechanism', ...(o.tags || [])] });
const NUM = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const CH = (label, d, tip) => ({ type: 'channel', label, default: d, tip });
const canDraw = () => typeof document !== 'undefined' && !document.__qaStub;
function signTex(kit, mesh, w, h) { if (!canDraw() || !mesh) return null; const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; mesh.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); return { cv, g: cv.getContext('2d'), tex }; }

// ------------------------------------------------------------------ Hype Turnstile
class Turnstile extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = Math.round(num(part, 'stars', 2)); this.open = false; this.spin = 0; }
  step(dt, ctx) {
    hypeTick(ctx, dt); const H = hypeOf(ctx); const st = H?.stars ?? 0; const golden = (H?.golden ?? 0) > 0; const open = golden || st >= this.need;
    if (open !== this.open) { this.open = open; this.setColEnabled(1, !open); this.sfx(open ? 'unlock' : 'clang', { pitch: open ? 1.2 : 0.8 }); if (open) burst(ctx, 'confetti', this.world(0, 2.2, 0), { count: 12 }); }
    const r = this.refs.rotor; if (r) { const l = this.playerLocal(); const near = l && Math.hypot(l.x, l.z) < 1.6; this.spin += dt * (open ? (near ? 6 : 1.2) : 0); r.rotation.y = this.spin; }
    const lamps = this.refs.lamps; if (lamps) lamps.forEach((m, i) => { m.visible = i < st || golden; });
  }
}
export const hypeTurnstile = M({ id: 'champ_hype_turnstile', label: 'Hype Turnstile', description: 'Stadium turnstile: its bars only turn while your Hype Meter shows the number of stars on its sign (or you are Golden). Earn the crowd, then go through.', size: [3, 2.8, 1.4], tier: 1,
  props: { stars: NUM('Stars needed', 2, 1, 5, 1, 'Hype stars needed to pass') }, tags: ['gate', 'hype', 'door', 'signature'],
  buildMesh: (part, kit) => { const g = kit.group(); const n = Math.round(num(part, 'stars', 2)); for (const sx of [-1, 1]) { const p = F(kit).panel(0.5, 2.4, 1.2, 'chalk', 0.08); p.position.x = sx * 1.25; g.add(p); }
    const top = kit.box(3, 0.4, 1.3, C.navy); top.position.y = 2.4; g.add(top); const rotor = kit.group(); rotor.position.y = 0.2; g.add(rotor); const hub = kit.cyl(0.12, 0.12, 2, C.silver, 10); rotor.add(hub);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const a = (k / 3) * Math.PI * 2; const bar = kit.cyl(0.05, 0.05, 0.9, C.silver, 6); bar.rotation.z = Math.PI / 2; bar.position.set(Math.cos(a) * 0.45, 0.4 + j * 0.55, Math.sin(a) * 0.45); bar.rotation.y = -a; rotor.add(bar); }
    const lamps = []; for (let i = 0; i < n; i++) { const off = kit.sphere(0.12, C.black); off.position.set(-((n - 1) * 0.35) / 2 + i * 0.35, 2.45, 0.62); g.add(off); const on = kit.sphere(0.13, C.gold, { emissive: C.gold, emissiveIntensity: 1.2 }); on.position.copy(off.position); on.position.z += 0.01; on.visible = false; g.add(on); lamps.push(on); }
    g.userData.refs = { rotor, lamps }; return g; },
  colliders: () => [box(3, 0.4, 1.3, [0, 2.4, 0]), box(2, 2.4, 0.3, [0, 0, 0]), box(0.5, 2.4, 1.2, [-1.25, 0, 0]), box(0.5, 2.4, 1.2, [1.25, 0, 0])], create: (part, ctx) => new Turnstile(part, ctx) });

// ------------------------------------------------------------------ Bracket Gate
class BracketGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = Math.round(num(part, 'wins', 1)); this.open = false; this.u = 0; }
  step(dt, ctx) {
    const L = ctx.champLeague; const wins = L ? L.round + (L.done && !L.lost ? 0 : 0) : 0; const want = wins >= this.need || safe(() => ctx.signals.get(chan(this.part)));
    if (want && !this.open) { this.open = true; this.sfx('unlock'); toast(ctx, this.need > 1 ? `Round ${this.need} unlocked!` : 'Next arena unlocked!'); burst(ctx, 'confetti', this.world(0, 3, 0), { count: 20 }); hype(ctx, 6, 'Through to the next round'); }
    this.u = Math.min(1, Math.max(0, this.u + (this.open ? dt : -dt) * 0.8)); const d = this.refs.door; if (d) d.position.y = this.u * 3.6;
    this.setColEnabled(2, this.u < 0.6);
  }
}
export const bracketGate = M({ id: 'champ_bracket_gate', label: 'Bracket Gate', description: 'Tournament gate: it rises once you have won the shown number of league rounds at the Bracket Board (or when its channel turns on). Put the next arena behind it.', size: [5, 4.6, 1],
  props: { wins: NUM('League wins needed', 1, 1, 3, 1, 'Rounds you must win at the Bracket Board'), channel: CH('Also opens on channel', 'A') }, tags: ['gate', 'door', 'league', 'tournament', 'signature'],
  buildMesh: (part, kit) => { const g = kit.group(); const n = Math.round(num(part, 'wins', 1)); for (const sx of [-1, 1]) { const p = pole(kit, 4.6, 0.3, C.navy, C.gold, 5); p.position.x = sx * 2.3; g.add(p); }
    const top = kit.box(5.2, 0.6, 0.8, C.navy); top.position.y = 4.3; g.add(top); for (let i = 0; i < 3; i++) { const t = kit.box(0.6, 0.3, 0.05, i < n ? C.gold : C.silver); t.position.set(-0.8 + i * 0.8, 4.45, 0.42); g.add(t); }
    const door = kit.group(); const slab = kit.box(4.1, 3.6, 0.2, C.track); door.add(slab); for (let i = 0; i < 4; i++) { const ln = kit.box(4.12, 0.08, 0.22, C.chalk); ln.position.y = 0.6 + i * 0.8; door.add(ln); } const band = kit.box(1, 0.5, 0.25, chanColor(chan(part))); band.position.y = 3.1; door.add(band); g.add(door);
    g.userData.refs = { door }; return g; },
  colliders: () => [box(0.6, 4.6, 0.6, [-2.3, 0, 0]), box(0.6, 4.6, 0.6, [2.3, 0, 0]), box(4.1, 3.6, 0.3, [0, 0, 0]), box(5.2,0.6,0.8,[0,4.3,0])], create: (part, ctx) => new BracketGate(part, ctx) });

// ------------------------------------------------------------------ Vault Horse
class VaultHorse extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; }
  step(dt, ctx) {
    hypeTick(ctx, dt); if (this.cd > 0) { this.cd -= dt; return; }
    const p = this.player; const l = this.playerLocal(); if (!p || !l) return;
    if (Math.abs(l.x) < 0.8 && l.z > -2.6 && l.z < -1.4 && l.y > -0.1 && l.y < 0.6 && (p.grounded || p.vel.y <= 0)) { // on the springboard
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const along = p.vel.x * fx + p.vel.z * fz; const sp = Math.max(0, along);
      const k = Math.min(1, sp / 9); const fwd = 2 + k * 11; const up = 6 + k * 7;
      p.vel.x = fx * fwd; p.vel.z = fz * fwd; p.vel.y = up; p.grounded = false; if (p.body) p.body.grounded = false; p.coyoteT = 1; p.jumpCutDone = true; p.pos.y += 0.05; safe(() => p.setState(k > 0.6 ? 'jump3' : 'jump'));
      this.cd = 0.6; this.sfx('spring', { pitch: 0.8 + k * 0.5 }); const b = this.refs.board; if (b) b.rotation.x = 0.25;
      if (k > 0.75) { hype(ctx, 8, 'Handspring vault!'); burst(ctx, 'sparkle', this.world(0, 1.5, 0), { count: 12, color: C.gold }); }
    } else { const b = this.refs.board; if (b) b.rotation.x *= 0.9; }
  }
}
export const vaultHorse = M({ id: 'champ_vault_horse', label: 'Vault Horse', description: 'Springboard in front of a padded horse: hit the board at a full run and the handspring throws you far over the horse (and whatever is beyond); walk onto it and you only hop. Run-up decides the distance.', size: [1.6, 1.6, 5.2],
  tags: ['launcher', 'spring', 'gymnastics', 'run-up', 'signature'],
  buildMesh: (part, kit) => { const g = kit.group(); const body = kit.roundedBox(0.7, 0.5, 1.7, 0.2, C.leather); body.position.y = 1.0; g.add(body); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = kit.cyl(0.05, 0.07, 1.0, C.silver, 6); leg.position.set(sx * 0.25, 0, sz * 0.6); g.add(leg); }
    const board = kit.group(); board.position.set(0, 0, -2); const pl = kit.box(1.2, 0.12, 1.2, C.wood); pl.rotation.x = 0; board.add(pl); const st = kit.box(1.2, 0.04, 0.2, C.track); st.position.set(0, 0.12, 0.3); board.add(st); g.add(board);
    const mat = kit.box(2, 0.2, 2.2, C.foam); mat.position.z = 2.3; g.add(mat); g.userData.refs = { board }; return g; },
  colliders: () => [box(0.7, 0.5, 1.7, [0, 1.0, 0]), box(1.2, 0.16, 1.2, [0, 0, -2])], create: (part, ctx) => new VaultHorse(part, ctx) });

// ------------------------------------------------------------------ Slalom Course
class Slalom extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = Math.round(num(part, 'gates', 5)); this.gap = num(part, 'spacing', 7); this.sway = num(part, 'sway', 3); this.limit = num(part, 'time', 12); this.next = 0; this.left = 0; this.prevZ = null; this.done = false; this.offT = 0; }
  gateX(i) { return (i % 2 ? 1 : -1) * this.sway; }
  step(dt, ctx) {
    hypeTick(ctx, dt); if (this.offT > 0) { this.offT -= dt; if (this.offT <= 0) safe(() => ctx.signals.set(chan(this.part), false)); }
    if (this.next > 0 && !this.done) { this.left -= dt; if (this.left <= 0) this.reset(ctx, 'Too slow! Back to gate 1'); }
    const l = this.playerLocal(); if (!l) return; const z = l.z;
    if (this.prevZ != null && !this.done) for (let i = 0; i < this.n; i++) { const gz = (i + 1) * this.gap; if (this.prevZ < gz && z >= gz) { const inside = Math.abs(l.x - this.gateX(i)) < 1.4 && l.y > -0.5 && l.y < 4;
      if (i === this.next && inside) { this.next++; if (i === 0) this.left = this.limit; this.light(i, true); this.sfx('coin', { pitch: 1 + i * 0.1 }); if (this.next >= this.n) this.finish(ctx); }
      else if (i >= this.next || (i === this.next && !inside)) { if (this.next > 0 || inside) this.reset(ctx, 'Missed gate ' + (this.next + 1) + '!'); } } }
    this.prevZ = z;
  }
  light(i, on) { const m = this.refs.flags?.[i]; if (m) m.visible = on; }
  reset(ctx, why) { this.next = 0; for (let i = 0; i < this.n; i++) this.light(i, false); toast(ctx, why); this.sfx('whistle', { pitch: 0.8 }); }
  finish(ctx) { this.done = true; safe(() => ctx.signals.set(chan(this.part), true)); this.offT = 2; toast(ctx, 'Clean slalom!'); hype(ctx, 15, 'Clean slalom'); burst(ctx, 'confetti', this.world(0, 2, this.n * this.gap), { count: 30 }); this.sfx('cheer');
    this._again = this.t + 3; }
  update(dt, ctx) { super.update(dt, ctx); if (this.done && this._again && this.t > this._again) { this.done = false; this._again = 0; this.next = 0; for (let i = 0; i < this.n; i++) this.light(i, false); } }
}
export const slalomCourse = M({ id: 'champ_slalom_course', label: 'Slalom Course', description: 'Pairs of poles weaving forward (+Z): pass between every pair in order before the timer runs out (it starts at the first pair) to pulse its channel. Skip one or run out of time and it resets. Works on foot, on skis or in a kart.', size: [8, 2.5, 36],
  props: { gates: NUM('Gates', 5, 2, 12), spacing: NUM('Spacing (m)', 7, 3, 20, 0.5), sway: NUM('Weave (m)', 3, 0, 8, 0.5), time: NUM('Time limit (s)', 12, 3, 60, 0.5), channel: CH('Pulses channel', 'A') }, tags: ['race', 'challenge', 'skiing', 'timer', 'signature'],
  buildMesh: (part, kit) => { const g = kit.group(); const n = Math.round(num(part, 'gates', 5)), gap = num(part, 'spacing', 7), sw = num(part, 'sway', 3); const flags = [];
    for (let i = 0; i < n; i++) { const x = (i % 2 ? 1 : -1) * sw, z = (i + 1) * gap, c = i % 2 ? C.foam : C.track; for (const s of [-1, 1]) { const p = kit.cyl(0.05, 0.05, 2.2, c, 6); p.position.set(x + s * 1.3, 0, z); g.add(p); const b = kit.box(0.02, 0.5, 0.6, c); b.position.set(x + s * 1.3, 1.7, z + 0.3); g.add(b); }
      const lit = kit.box(2.4, 0.08, 0.08, C.gold, { emissive: C.gold, emissiveIntensity: 1 }); lit.position.set(x, 2.2, z); lit.visible = false; g.add(lit); flags.push(lit); }
    const start = kit.box(3, 0.04, 0.3, C.chalk); start.position.set(-sw, 0.02, 0.5); g.add(start); g.userData.refs = { flags }; return g; },
  colliders: part => Array.from({length: Math.round(num(part,'gates',5))}, (_,i)=>[-1,1].map(side=>box(0.1,2.2,0.1,[(i%2?1:-1)*num(part,'sway',3)+side*1.3,0,(i+1)*num(part,'spacing',7)]))).flat(), create: (part, ctx) => new Slalom(part, ctx) });

// ------------------------------------------------------------------ Shot Clock
class ShotClock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.len = num(part, 'seconds', 24); this.left = this.len; this.run = false; this.res = ''; this.pT = 0; this.sign = signTex(ctx.kit, this.refs.face, 256, 128); this._shown = '';
    this.offs = [safe(() => ctx.signals.on(chan(part, 'start', ''), (on) => { if (on) this.begin(); })), safe(() => ctx.signals.on(chan(part, 'stop', 'S'), (on) => { if (on && this.run) this.beat(); }))].filter(Boolean); }
  begin() { this.run = true; this.left = this.len; this.res = ''; this.sfx('whistle', { pitch: 1.3 }); }
  beat() { this.run = false; this.res = 'BEAT'; this.pulse('beat'); toast(this.ctx, 'Beat the shot clock!'); hype(this.ctx, 12, 'Beat the clock'); }
  pulse(k) { const ch = chan(this.part, k, k === 'beat' ? 'B' : 'C'); safe(() => this.ctx.signals.pulse(ch)); }
  step(dt, ctx) {
    hypeTick(ctx, dt); const l = this.playerLocal();
    if (!this.run && l && Math.abs(l.x) < 2 && Math.abs(l.z) < 1 && l.y > -0.5 && l.y < 3 && !chan(this.part, 'start', '')) { if (this.res === '' || this.t > this.pT + 2) this.begin(); }
    if (this.run) { this.left -= dt; const s = Math.ceil(this.left); if (s !== this._tick && s <= 5 && s > 0) this.sfx('click', { pitch: 1.5 }); this._tick = s; if (this.left <= 0) { this.run = false; this.left = 0; this.res = 'BUZZ'; this.pT = this.t; this.pulse('buzzer'); this.sfx('roar', { pitch: 0.6, volume: 0.6 }); toast(ctx, 'BZZZT! Shot clock!'); } }
    this.draw();
  }
  draw() {
    const S = this.sign; const txt = this.res === 'BEAT' ? 'BEAT!' : this.res === 'BUZZ' ? '0' : String(Math.max(0, Math.ceil(this.run ? this.left : this.len))); if (!S?.g || txt === this._shown) return; this._shown = txt;
    const g = S.g; g.fillStyle = '#120d0a'; g.fillRect(0, 0, 256, 128); g.fillStyle = this.res === 'BEAT' ? '#7dff6a' : this.run && this.left < 5 ? '#ff4d3a' : '#ffb21a'; g.textAlign = 'center'; fillFit(g, txt, 128, 98, 230, { size: 96, min: 30, weight: 900 }); S.tex.needsUpdate = true;
  }
  dispose() { for (const f of this.offs || []) safe(f); super.dispose?.(); }
}
export const shotClock = M({ id: 'champ_shot_clock', label: 'Shot Clock', description: 'A big countdown on a post. It starts when you pass under it (or when its Start channel turns on). Score before it hits zero (the Stop channel, e.g. a goal) and it pulses Beat; run out and it pulses Buzzer (drop hazards, shut gates).', size: [2.4, 4.6, 0.6], tier: 1,
  props: { seconds: NUM('Seconds', 24, 3, 120, 1), start: CH('Start channel (empty: pass under it)', ''), stop: CH('Stop channel (a score)', 'S'), beat: CH('Pulses when beaten', 'B'), buzzer: CH('Pulses at zero', 'C') }, tags: ['timer', 'countdown', 'challenge', 'basketball', 'signal', 'signature'],
  buildMesh: (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.1, 3.4, C.silver, 8); p.position.x = sx * 1.0; g.add(p); } const box2 = kit.roundedBox(2.4, 1.3, 0.5, 0.08, C.black); box2.position.y = 3.3; g.add(box2);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.05), kit.mat(0x120d0a)); face.name = 'face'; face.position.set(0, 3.95, 0.26); g.add(face); const rim = kit.box(2.5, 0.12, 0.55, C.gold); rim.position.y = 4.6; g.add(rim);
    g.userData.refs = { face }; return g; },
  colliders: () => [...[-1,1].map(x=>box(0.16,3.4,0.16,[x,0,0])), box(2.4, 1.3, 0.5, [0, 3.3, 0])], create: (part, ctx) => new ShotClock(part, ctx) });

export const MECHS2 = [hypeTurnstile, bracketGate, vaultHorse, slalomCourse, shotClock];
void sensor; void str; void sfx;
