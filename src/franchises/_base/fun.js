// W3-fun content (stream W3-fun). Arcade cabinets (W3-14), Jam Band music toys (W3-15), Crumble blocks for every
// franchise (W3-10), Shape-Shift tokens (W3-09) and party toys. Ids are prefixed fun_. Shown under 'meadow' unless a def
// sets franchise (crumble blocks carry their franchise).
//   Arcade:   fun_arcade_{brick_bopper,hop_lane,star_shoo,wiggle,beat_tapper,sky_stacker,multi}
//   Music:    fun_note_block, fun_note_pad, fun_floor_piano, fun_sequencer, fun_melody_lock;
//             gear_fun_{ocarina,xylophone,bonk_drum,zap_keytar,brass_honker,plunkulele} (+ projectile fun_note_bolt)
//   Crumble:  fun_crumble_<franchise>_{chunk,block,wall} x 9 franchises
//   Shapes:   fun_shape_{ball,bird,boulder,balloon,ghost}, fun_spirit_screen (ghost wall)
//   Party:    fun_confetti_cannon, fun_bubble_machine, fun_fireworks, fun_jukebox, fun_bonbon_box, fun_domino_run,
//             fun_domino, fun_bowling_lane (+ fun_bowling_pin, fun_bowling_ball), fun_giant_dice, fun_rubber_duck
import * as THREE from 'three';
import { defineWeapon, defineProjectile, defineProp, getProp } from '../../systems/api.js';
import { PhysProp } from '../../systems/props.js';
import { Mech, num, bool, str, chan } from '../../parts/mech_util.js';
import { Collectible } from '../../gfx/partkit.js';
import { box, sensorCyl } from '../../collision/shapes.js';
import { sfx, MUSIC_STYLES } from '../../audio/Sfx.js';
import { playNote, parseMelody, stickDegree, noteColor, NOTE_OPTIONS, VOICE_OPTIONS } from '../../systems/music.js';
import { breakableDef, BREAK_MATS, BREAK_SIZES, registerTarget, unregisterTarget, tickHitScan } from '../../systems/breakables.js';
import { SHAPE_IDS } from '../../systems/shapeshift.js';
import { ARCADE_DEFS } from '../../ui/arcade/cabinet.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const G = new Map();
const geo = (k, make) => { let g = G.get(k); if (!g) { g = make(); g.userData.shared = true; G.set(k, g); } return g; };
const optCh = (part, k) => { const v = part?.props?.[k]; return typeof v === 'string' ? v.trim() : ''; };
const refs = (o, r) => { o.userData.refs = r; return o; };
const ring = (kit, R, r, c) => kit.mesh(new THREE.TorusGeometry(R, r, 8, 28), c); // centred torus in the XY plane
// channel pulses: on now, off after ms (ticked by the owning entity's update via tickPulses)
const pulse = (ctx, ch, ms = 120, ent = null) => { if (!ch) return; try { ctx.signals?.set(ch, true); } catch (e) {} if (ent) (ent._pulses ||= []).push({ ch, t: ms / 1000 }); };
function tickPulses(ent, dt) { const q = ent._pulses; if (!q?.length) return; for (let i = q.length - 1; i >= 0; i--) { if ((q[i].t -= dt) <= 0) { const ch = q[i].ch; q.splice(i, 1); if (!q.some((x) => x.ch === ch)) { try { ent.ctx.signals?.set(ch, false); } catch (e) {} } } } }

// a chunky ♪ glyph (stem + flag + head), bottom at 0
function noteGlyph(kit, c, s = 1) {
  const g = kit.group(), m = kit.mat(c, { emissive: c, emissiveIntensity: 0.35 });
  const head = kit.sphere(0.14 * s, m); head.scale.set(1.25, 0.9, 0.7); head.position.set(-0.06 * s, 0, 0); g.add(head);
  const st = kit.box(0.05 * s, 0.5 * s, 0.05 * s, m); st.position.set(0.08 * s, 0.12 * s, 0); g.add(st);
  const fl = kit.box(0.2 * s, 0.07 * s, 0.05 * s, m); fl.position.set(0.16 * s, 0.56 * s, 0); fl.rotation.z = -0.5; g.add(fl);
  return g;
}

// =====================================================================================================  MUSIC
const noteProps = (def = 0) => ({
  note: { type: 'select', label: 'Note', options: NOTE_OPTIONS, default: def },
  voice: { type: 'select', label: 'Voice', options: VOICE_OPTIONS, default: 'bell' },
  springy: { type: 'bool', label: 'Bouncy top', default: false },
  listen: { type: 'text', label: 'Play when channel turns on', default: '' },
  channel: { type: 'text', label: 'Pulse channel when played', default: '' },
});
class NoteBlock extends Mech {
  constructor(part, ctx, flat) {
    super(part, ctx);
    this.flat = flat; this.deg = num(part, 'note', 0) | 0; this.voice = str(part, 'voice', 'bell'); this.springy = bool(part, 'springy', false);
    this.listen = optCh(part, 'listen'); this.out = optCh(part, 'channel'); this.cd = 0; this.wasOn = false; this.popT = 0;
    this.bodyN = this.refs.body || this.object3D; this.glyph = this.refs.glyph;
    if (!flat) registerTarget(ctx, this);
  }
  dispose() { unregisterTarget(this.ctx, this); }
  hx() { return 0.5 * this.scale.x; } hz() { return 0.5 * this.scale.z; } top() { return this.pos.y + (this.flat ? 0.2 : 1) * this.scale.y; } solid() { return true; } accepts() { return true; }
  play(vol = 1) {
    if (this.cd > 0) return; this.cd = 0.12; this.popT = 0.3;
    const c = this.world(0, this.flat ? 0.4 : 1.2, 0);
    playNote(this.ctx, this.deg, { voice: this.voice, pos: c, volume: vol });
    pulse(this.ctx, this.out, 150, this);
  }
  onHit(hit) { this.play(); if (hit?.kind === 'head') this.popT = 0.4; return true; }
  onSignal(ch, on) { if (on && this.listen && ch === this.listen) this.play(0.8); }
  step(dt, ctx) {
    this.cd -= dt; tickPulses(this, dt); if (!this.flat) tickHitScan(ctx, dt);
    const on = this._gt > 0;
    if (on && !this.wasOn) { this.play(); if (this.springy) { try { ctx.player?.bounce?.(13); } catch (e) {} } }
    this.wasOn = on;
    if (this.popT > 0) this.popT = Math.max(0, this.popT - dt);
    const k = this.popT / 0.3;
    if (this.flat) this.bodyN.position.y = on ? -0.06 : 0;
    else this.bodyN.scale.set(1 + k * 0.12, 1 - k * 0.15, 1 + k * 0.12);
    if (this.glyph) { this.glyph.position.y = (this.flat ? 0.25 : 1.05) + Math.sin(k * Math.PI) * 0.45 + Math.sin(this.t * 2 + this.deg) * 0.04; this.glyph.rotation.y += dt * (0.8 + k * 10); }
  }
}
const noteBlock = {
  id: 'fun_note_block', category: 'contraptions', label: 'Note Block', tier: 0, tags: ['music', 'note', 'block', 'jam', 'sound'],
  description: 'Plays its pentatonic note when you land on it, bonk it or hit it. Line them up to make tunes (melody locks listen!)',
  size: [1, 1, 1], scaleMode: 'none', props: noteProps(0),
  buildMesh: (part, kit) => {
    const d = num(part, 'note', 0), c = noteColor(d); const g = kit.group(); const body = kit.group(); g.add(body);
    body.add(kit.roundedBox(1, 1, 1, 0.1, c));
    const top = kit.roundedBox(0.86, 0.06, 0.86, 0.03, 0xffffff); top.position.y = 0.97; body.add(top);
    for (const [x, z, r] of [[0, 0.501, 0], [0, -0.501, Math.PI], [0.501, 0, Math.PI / 2], [-0.501, 0, -Math.PI / 2]]) { const n = noteGlyph(kit, 0xffffff, 0.8); n.position.set(x, 0.32, z); n.rotation.y = r; n.scale.z = 0.3; body.add(n); }
    const gl = noteGlyph(kit, c, 0.7); gl.position.y = 1.05; g.add(gl);
    return refs(g, { body, glyph: gl });
  },
  colliders: () => [box(1, 1, 1)],
  create: (part, ctx) => new NoteBlock(part, ctx, false),
};
const notePad = {
  id: 'fun_note_pad', category: 'contraptions', label: 'Note Pad', tier: 0, tags: ['music', 'note', 'floor', 'pad', 'jam'],
  description: 'Flat floor tile that plays its note when stepped on', size: [1, 0.2, 1], scaleMode: 'none', props: noteProps(2),
  buildMesh: (part, kit) => {
    const d = num(part, 'note', 2), c = noteColor(d); const g = kit.group(); const body = kit.group(); g.add(body);
    body.add(kit.roundedBox(1, 0.2, 1, 0.05, 0x2a2238)); const t = kit.roundedBox(0.84, 0.06, 0.84, 0.03, kit.mat(c, { emissive: c, emissiveIntensity: 0.4 })); t.position.y = 0.16; body.add(t);
    const gl = noteGlyph(kit, c, 0.5); gl.position.y = 0.25; g.add(gl);
    return refs(g, { body, glyph: gl });
  },
  colliders: () => [box(1, 0.2, 1)],
  create: (part, ctx) => new NoteBlock(part, ctx, true),
};
// ten pads in a row along X: the whole two-octave pentatonic scale
class FloorPiano extends Mech {
  constructor(part, ctx) { super(part, ctx); this.voice = str(part, 'voice', 'marimba'); this.last = -1; this.keys = this.refs.keys || []; this.lit = new Float32Array(10); }
  step(dt) {
    let idx = -1;
    if (this.standing({ x: 0, hx: 5, hz: 1, top: 0.25 })) { const l = this.playerLocal(); if (l) idx = Math.max(0, Math.min(9, Math.floor(l.x + 5))); }
    if (idx >= 0 && idx !== this.last) { playNote(this.ctx, idx, { voice: this.voice, pos: this.world(idx - 4.5, 0.4, 0) }); this.lit[idx] = 1; }
    this.last = idx;
    for (let i = 0; i < 10; i++) { const k = this.keys[i]; if (!k) continue; if (this.lit[i] > 0) this.lit[i] = Math.max(0, this.lit[i] - dt * 3); k.position.y = (i === idx ? -0.06 : 0) + this.lit[i] * 0.04; }
  }
}
const floorPiano = {
  id: 'fun_floor_piano', category: 'contraptions', label: 'Floor Piano', tier: 0, tags: ['music', 'piano', 'floor', 'jam', 'keys'],
  description: 'Ten giant keys: run across them to play the whole scale (C D E G A, twice)', size: [10, 0.25, 2], scaleMode: 'none',
  props: { voice: { type: 'select', label: 'Voice', options: VOICE_OPTIONS, default: 'marimba' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(10.2, 0.12, 2.2, 0.05, 0x241638)); const keys = [];
    for (let i = 0; i < 10; i++) { const k = kit.group(); k.position.x = i - 4.5; const c = noteColor(i); k.add(kit.at(kit.roundedBox(0.92, 0.13, 2, 0.04, kit.mat(c, { emissive: c, emissiveIntensity: 0.25 })), 0, 0.1, 0)); const t = kit.box(0.3, 0.02, 0.3, 0xffffff); t.position.set(0, 0.24, 0.7); k.add(t); g.add(k); keys.push(k); }
    return refs(g, { keys });
  },
  colliders: () => [box(10, 0.25, 2)],
  create: (part, ctx) => new FloorPiano(part, ctx),
};

// 8-step sequencer: step on a pad to cycle its note (rest -> C -> ... -> A2 -> rest)
class Sequencer extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    const pat = parseMelody(str(part, 'pattern', 'C E G E C2 - G -'), 8); while (pat.length < 8) pat.push(null); this.pat = pat;
    this.bpm = Math.max(40, Math.min(240, num(part, 'bpm', 120))); this.voice = str(part, 'voice', 'chip');
    this.out = optCh(part, 'channel'); this.bar = optCh(part, 'barChannel'); this.enable = optCh(part, 'enable');
    this.i = -1; this.acc = 0; this.lastPad = -1; this.pads = this.refs.pads || []; this.pegs = this.refs.pegs || []; this.light = this.refs.light;
    this.kit = ctx.kit; for (let k = 0; k < 8; k++) this.paint(k);
  }
  paint(k) { const p = this.pads[k], d = this.pat[k], kit = this.kit; if (!p || !kit) return; const c = d == null ? 0x4a4058 : noteColor(d); p.material = kit.mat(c, d == null ? undefined : { emissive: c, emissiveIntensity: 0.3 }); const g = this.pegs[k]; if (g) { g.visible = d != null; g.scale.y = 0.4 + (d ?? 0) * 0.18; } }
  running() { return !this.enable || !!this.ctx.signals?.get(this.enable); }
  step(dt, ctx) {
    tickPulses(this, dt);
    // pad editing
    let idx = -1;
    if (this.standing({ x: 0, hx: 2.2, hz: 0.7, top: 0.3 })) { const l = this.playerLocal(); if (l && Math.abs(l.z) < 0.7) idx = Math.max(0, Math.min(7, Math.floor((l.x + 2) / 0.5))); }
    if (idx >= 0 && idx !== this.lastPad) { const d = this.pat[idx]; this.pat[idx] = d == null ? 0 : d >= 9 ? null : d + 1; this.paint(idx); if (this.pat[idx] != null) playNote(ctx, this.pat[idx], { voice: this.voice, pos: this.world(idx * 0.5 - 1.75, 0.5, 0), volume: 0.8 }); else this.sfx('switch', { pitch: 0.7 }); }
    this.lastPad = idx;
    if (!this.running()) { if (this.light) this.light.visible = false; return; }
    this.acc += dt; const spb = 60 / this.bpm / 2;
    if (this.acc >= spb || this.i < 0) {
      this.acc = this.i < 0 ? 0 : this.acc - spb; this.i = (this.i + 1) % 8;
      const d = this.pat[this.i];
      if (this.light) { this.light.visible = true; this.light.position.x = this.i * 0.5 - 1.75; }
      if (d != null) { playNote(ctx, d, { voice: this.voice, pos: this.world(this.i * 0.5 - 1.75, 0.5, 0), volume: 0.7, dur: spb * 1.6, fx: true }); pulse(ctx, this.out, Math.min(150, spb * 900), this); }
      if (this.bar) { try { ctx.signals?.set(this.bar, this.i < 4); } catch (e) {} }
      const p = this.pads[this.i]; if (p) p.position.y = 0.2;
    }
    for (let k = 0; k < 8; k++) { const p = this.pads[k]; if (p && p.position.y > 0.14) p.position.y = Math.max(0.14, p.position.y - dt * 0.8); }
  }
}
const sequencer = {
  id: 'fun_sequencer', category: 'contraptions', label: 'Step Sequencer', tier: 1, tags: ['music', 'sequencer', 'beat', 'logic', 'timer', 'jam'],
  description: '8-step looping tune. Step on a pad to change its note. Pulses a channel on every note (great for rhythm platforms) and can hold a bar channel',
  size: [4.4, 0.3, 1.6], scaleMode: 'none',
  props: {
    pattern: { type: 'text', label: 'Pattern (8 notes, - = rest)', default: 'C E G E C2 - G -' },
    bpm: { type: 'number', label: 'Tempo (bpm)', default: 120, min: 40, max: 240, step: 5 },
    voice: { type: 'select', label: 'Voice', options: VOICE_OPTIONS, default: 'chip' },
    channel: { type: 'text', label: 'Pulse channel per note', default: '' },
    barChannel: { type: 'text', label: 'Channel on for steps 1-4', default: '' },
    enable: { type: 'text', label: 'Runs only while channel on', default: '' },
  },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(4.4, 0.14, 1.6, 0.06, 0x241638)); g.add(kit.at(kit.box(4.3, 0.04, 0.12, kit.mat(0xffd23f, { emissive: 0xffd23f, emissiveIntensity: 0.4 })), 0, 0.14, 0.68));
    const pads = [], pegs = [];
    const pat = parseMelody(str(part, 'pattern', 'C E G E C2 - G -'), 8);
    for (let k = 0; k < 8; k++) {
      const d = pat[k] ?? null, c = d == null ? 0x4a4058 : noteColor(d);
      const p = kit.mesh(geo('seqpad', () => new THREE.BoxGeometry(0.42, 0.1, 0.9).translate(0, 0.05, 0)), kit.mat(c)); p.position.set(k * 0.5 - 1.75, 0.14, -0.05); g.add(p); pads.push(p);
      const peg = kit.mesh(geo('seqpeg', () => new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8).translate(0, 0.15, 0)), kit.mat(0xffffff)); peg.position.set(k * 0.5 - 1.75, 0.24, -0.62); peg.visible = d != null; peg.scale.y = 0.4 + (d ?? 0) * 0.18; g.add(peg); pegs.push(peg);
    }
    const light = kit.mesh(geo('seqlight', () => new THREE.BoxGeometry(0.44, 0.06, 0.12).translate(0, 0.03, 0)), kit.mat(0xffffff, { emissive: 0xffffff })); light.position.set(-1.75, 0.16, 0.68); light.castShadow = false; g.add(light);
    return refs(g, { pads, pegs, light });
  },
  colliders: () => [box(4.4, 0.3, 1.6)],
  create: (part, ctx) => new Sequencer(part, ctx),
};

// An optional series of beat intervals repeats between gems. An empty field
// preserves the original pitch-only puzzle. Every timed action uses sim time.
function lockRhythm(part) {
  return str(part,'rhythm','').slice(0,120).split(/[\s,]+/).map(Number)
    .filter(n=>Number.isFinite(n)&&n>=.125&&n<=16).slice(0,7);
}
class MelodyLock extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.mel = parseMelody(str(part, 'melody', 'C E G A'), 8).filter((d) => d != null); if (!this.mel.length) this.mel = [0, 2, 3, 4];
    this.channel = chan(part, 'channel', 'A'); this.radius = num(part, 'radius', 14); this.hint = bool(part, 'playHint', true);
    this.prog = 0; this.open = false; this.openK = 0; this.hintT = 2; this.hintI = -1; this.wrongT = 0;
    this.door = this.refs.door; this.gems = this.refs.gems || [];
    this.rhythm=lockRhythm(part);
    this.tolerance=Math.max(.04,Math.min(1,num(part,'tolerance',.22)));
    this.lastBeat=-Infinity;
    this.cursor=this.refs.cursor;
    this.hintGlow=0;
    this.off = ctx.events?.on?.('note', (n) => this.onNote(n));
    this.kit = ctx.kit;
  }
  dispose() { try { this.off?.(); } catch (e) {} }
  beat() { return this.ctx.beat?.beats??this.t*2; }
  gap(i) { return this.rhythm[i%this.rhythm.length]; }
  miss(first,beat) {
    if(this.prog>0){
      this.wrongT=.4;
      this.sfx('empty',{pitch:.8,volume:.5});
    }
    this.prog=first?1:0;
    this.lastBeat=beat;
    this.light(this.prog);
  }
  onNote(n) {
    if(this.open||this.hintI>=0||!Number.isFinite(n?.deg))return;
    if(n.pos){
      const dx=n.pos.x-this.pos.x,dz=n.pos.z-this.pos.z;
      if(dx*dx+dz*dz>this.radius*this.radius)return;
    }
    const d=n.deg%5, beat=this.beat();
    const timed=this.rhythm.length&&this.prog;
    const onTime=!timed||Math.abs((beat-this.lastBeat)-this.gap(this.prog-1))<=this.tolerance+1e-6;
    this.hintT=12;
    if(onTime&&d===this.mel[this.prog]%5){
      this.lastBeat=beat;
      this.wrongT=0;
      this.light(++this.prog);
      if(this.prog>=this.mel.length)this.unlock();
    }else this.miss(d===this.mel[0]%5,beat);
  }
  light(n) { for (let i = 0; i < this.gems.length; i++) { const g = this.gems[i]; if (!g) continue; g.scale.setScalar(i < n ? 1.35 : 1); } }
  unlock() {
    this.open = true; const ctx = this.ctx;
    try { ctx.signals?.set(this.channel, true); ctx.audio?.play('unlock', { pos: this.pos }); ctx.particles?.burst('confetti', this.world(0, 3.2, 0.4), { count: 30 }); ctx.game?.toast?.('The melody lock opens!'); } catch (e) {}
    try { ctx.objectives?.report?.('melody', { tag: this.part?.props?.tag || 'melody', n: 1 }); } catch (e) {}
  }
  onSignal(ch, on) { if (ch === this.channel && !on && this.open && !bool(this.part, 'stayOpen', true)) { this.open = false; this.prog = 0; this.light(0); } }
  step(dt, ctx) {
    this.openK += ((this.open ? 1 : 0) - this.openK) * Math.min(1, dt * 2.5);
    if (this.door) { this.door.position.y = -this.openK * 3.3; this.door.visible = this.openK < 0.98; }
    this.setColEnabled(0, this.openK < 0.6);
    for (let i = 0; i < this.gems.length; i++) { const g = this.gems[i]; if (g) g.position.y = 3.25 + (i < this.prog || this.open ? Math.sin(this.t * 6 + i) * 0.05 : 0) + (this.wrongT > 0 ? Math.sin(this.t * 60) * 0.03 : 0); }
    if (this.wrongT > 0) this.wrongT -= dt;
    if(this.hintGlow>0&&(this.hintGlow-=dt)<=0)this.light(this.prog);
    if(this.rhythm.length&&!this.open&&this.prog){
      const gap=this.gap(this.prog-1), passed=this.beat()-this.lastBeat;
      if(passed>gap+this.tolerance+1e-6||passed<-.001)this.miss(false,this.beat());
      else if(this.cursor){
        const a=this.gems[this.prog-1], b=this.gems[this.prog];
        if(a&&b){
          this.cursor.position.x=a.position.x+(b.position.x-a.position.x)*Math.min(1,Math.max(0,passed/gap));
          this.cursor.scale.setScalar(Math.abs(gap-passed)<=this.tolerance?1.55:1);
        }
      }
    }
    if(this.cursor)this.cursor.visible=!!this.prog&&!this.open;
    // hint: play the tune when the player comes close (every 12 s max)
    if (this.open || !this.hint) return;
    this.hintT -= dt;
    if (this.hintI >= 0) {
      if(this.hintT<=0){
        if(this.hintI>=this.mel.length){
          this.hintI=-1;this.hintT=12;this.hintGlow=0;this.light(0);return;
        }
        const i=this.hintI++;
        playNote(ctx,this.mel[i],{voice:'bell',pos:this.world(0,3.4,.3),volume:.7,broadcast:false});
        this.light(0);
        this.gems[i]?.scale.setScalar(1.5);
        this.hintGlow=.25;
        // Preserve the elapsed fraction at the boundary. A slow rendering
        // frame should never progressively lengthen a demonstration.
        this.hintT+=this.hintI<this.mel.length&&this.rhythm.length?
          this.gap(i)*60/(ctx.beat?.bpm||120):.42;
      }
      return;
    }
    if (this.hintT <= 0) { const p = ctx.player; if (p?.pos && p.pos.distanceToSquared(this.pos) < 49) { this.hintI = 0; this.hintT = 0.3; this.prog = 0; this.light(0); } else this.hintT = 0.5; }
  }
}
const melodyLock = {
  id: 'fun_melody_lock', category: 'contraptions', label: 'Melody Lock', tier: 1, tags: ['music', 'door', 'gate', 'puzzle', 'lock', 'jam'],
  description: 'Play the gems from left to right with instruments, note blocks or a piano. Each gem shows a pitch. Set a rhythm to follow the gold light between notes and open the door',
  size: [3.6, 3.8, 0.8], scaleMode: 'none',
  props: {
    melody: { type: 'text', label: 'Melody (C D E G A, C2..A2)', default: 'C E G A' },
    rhythm: {type:'text',label:'Beats between notes (e.g. 1 0.5 1.5)',default:''},
    tolerance: {type:'number',label:'Timing leeway in beats',default:.22,min:.04,max:1,step:.02},
    channel: { type: 'channel', label: 'Channel on open', default: 'A' },
    playHint: { type: 'bool', label: 'Hums the tune', default: true },
    stayOpen: { type: 'bool', label: 'Stays open', default: true },
    radius: { type: 'number', label: 'Listen radius', default: 14, min: 4, max: 40, step: 1 },
  },
  buildMesh: (part, kit) => {
    const g = kit.group(), st = kit.mat(0x6b5aa0), dk = kit.mat(0x2a1850);
    for (const sx of [-1, 1]) { const p = kit.roundedBox(0.5, 3.8, 0.8, 0.06, st); p.position.x = sx * 1.55; g.add(p); const cap = kit.sphere(0.3, 0xffd23f); cap.position.set(sx * 1.55, 3.75, 0); g.add(cap); }
    const lintel = kit.roundedBox(3.6, 0.4, 0.8, 0.06, st); lintel.position.y = 2.95; g.add(lintel);
    const door = kit.group(); g.add(door);
    door.add(kit.at(kit.roundedBox(2.6, 2.95, 0.3, 0.05, dk), 0, 0, 0));
    for (let i = 0; i < 5; i++) door.add(kit.at(kit.box(2.4, 0.03, 0.32, kit.mat(0xc9b8ff)), 0, 0.7 + i * 0.22, 0));
    const big = noteGlyph(kit, 0xffd23f, 1.6); big.position.set(0, 0.6, 0.17); big.scale.z = 0.3; door.add(big);
    const mel = parseMelody(str(part, 'melody', 'C E G A'), 8).filter((d) => d != null); const gems = [];
    if(!mel.length)mel.push(0,2,3,4);
    const n=mel.length, rhythm=lockRhythm(part);
    const gaps=Array.from({length:n-1},(_,i)=>rhythm[i%rhythm.length]||1);
    const avg=gaps.reduce((a,b)=>a+b,0)/(n-1)||1;
    // A minimum gap keeps even the fastest notes individually readable.
    const weights=gaps.map(t=>.63+.37*t/avg);
    const width=Math.min(2.8,(n-1)*(rhythm.length?.75:.55));
    let x=-width/2;
    for(let i=0;i<n;i++){
      const c=noteColor(mel[i]);
      const gm=kit.mesh(geo('gem',()=>new THREE.OctahedronGeometry(.16,0)),kit.mat(c,{emissive:c,emissiveIntensity:.6}));
      gm.position.set(x,3.25,.45);
      gems.push(gm);g.add(gm);
      if(i<n-1)x+=width*weights[i]/(n-1);
    }
    let cursor;
    if(n>1&&rhythm.length){
      g.add(kit.at(kit.box(width,.035,.055,0x33215b),0,2.97,.42));
      const tickMat=kit.mat(0xffefad);
      for(const gm of gems)g.add(kit.at(kit.box(.042,.14,.065,tickMat),gm.position.x,2.92,.44));
      cursor=kit.sphere(.09,kit.mat(0xffd23f,{emissive:0xff9e24,emissiveIntensity:.62}));
      cursor.position.set(-width/2,2.97,.5);
      cursor.visible=false;g.add(cursor);
    }
    return refs(g,{door,gems,cursor});
  },
  colliders: () => [box(2.6, 2.95, 0.5), box(0.5, 3.8, 0.8, [-1.55, 0, 0]), box(0.5, 3.8, 0.8, [1.55, 0, 0]), box(3.6, 0.4, 0.8, [0, 2.95, 0])],
  create: (part, ctx) => new MelodyLock(part, ctx),
};

// ---- instruments (defineWeapon kind 'tool'): attack plays the note picked by the move stick (aim = octave up)
const noteBolt = defineProjectile({ id: 'fun_note_bolt', speed: 20, radius: 0.22, life: 1.3, hit: { kind: 'magic', damage: 1, knock: 5 }, trail: 'sparkle', color: 0xff6ad5,
  buildMesh: (kit) => { const g = noteGlyph(kit, 0xff6ad5, 0.8); g.rotation.y = Math.PI / 2; return kit.group(g); } });
function instrument(id, label, voice, color, buildMesh, extra = {}, effect = null) {
  return defineWeapon({
    id, label, kind: 'tool', tier: extra.tier ?? 0, tags: ['music', 'instrument', 'jam', voice], color, fireRate: extra.fireRate ?? 6,
    description: `${label}: attack plays a note. Hold a direction for different notes, hold Aim for the high octave.${extra.desc ? ' ' + extra.desc : ''}`,
    buildMesh,
    onUse(p, ctx, aim) {
      const deg = stickDegree(ctx.input) + (ctx.input?.aim?.held ? 5 : 0);
      const pos = _w.set(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.y + 1.3, p.pos.z + Math.cos(p.yaw) * 0.6).clone();
      if (extra.chord) { for (const [k, o] of [[0, 0], [2, 60], [4, 120]]) setTimeout(() => playNote(ctx, deg + k, { voice, pos, volume: 0.75, fx: k === 0 }), o); }
      else playNote(ctx, deg, { voice, pos, dur: extra.dur ?? 0.4 });
      try { effect?.(p, ctx, aim, deg, pos); } catch (e) { console.error(e); }
    },
  });
}
const instruments = [
  instrument('fun_ocarina', 'Pocket Ocarina', 'flute', 0x7fd8ff, (kit) => { const g = kit.group(); const b = kit.blob(0.14, 0x7fd8ff, undefined, 1, 0.8, 1.6); g.add(b); const m = kit.cyl(0.04, 0.05, 0.12, 0x5ab0e0, 8); m.position.set(0, 0.1, -0.2); m.rotation.x = -0.6; g.add(m); for (let i = 0; i < 3; i++) { const h = kit.sphere(0.02, 0x1a3050); h.position.set(-0.05 + i * 0.05, i===1?.19:.182, 0.05); g.add(h); } return g; }, { dur: 0.6, desc: 'Soft and sweet.' }),
  instrument('fun_xylophone', 'Toy Xylophone', 'marimba', 0xffd23f, (kit) => { const g = kit.group(); for (let i = 0; i < 5; i++) { const b = kit.box(0.08, 0.04, 0.3 - i * 0.04, noteColor(i)); b.position.set(-0.18 + i * 0.09, 0.05, 0); g.add(b); } for(const z of [-.046,.046])g.add(kit.at(kit.box(.52,.062,.044,0x8a5a2e),0,0,z)); const mallet = kit.cyl(0.015, 0.015, 0.35, 0x8a5a2e, 6); mallet.position.set(0.245, 0, -.046); g.add(mallet); const hd = kit.sphere(0.04, 0xff4d4d); hd.position.set(0.245, 0.33, -.046); g.add(hd); return g; }, { desc: 'The mallet bonks too.' },
    (p, ctx) => { ctx.combat?.meleeArc?.(p.pos.clone().setY(p.pos.y + 0.9), p.yaw, { range: 1.5, arcDeg: 90, hit: { kind: 'blunt', damage: 1, knock: 4 }, owner: p }); }),
  instrument('fun_bonk_drum', 'Bonk Drum', 'drum', 0xff4d4d, (kit) => { const g = kit.group(); g.add(kit.cyl(0.18, 0.18, 0.2, 0xff4d4d, 16)); const t = kit.cyl(0.185, 0.185, 0.02, 0xfff1e0, 16); t.position.y = 0.2; g.add(t); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, r = kit.box(0.015, 0.2, 0.015, 0xffd23f); r.position.set(Math.cos(a) * 0.185, 0, Math.sin(a) * 0.185); g.add(r); } return g; }, { fireRate: 3, desc: 'Every beat sends out a shockwave.' },
    (p, ctx, aim, deg, pos) => { ctx.combat?.meleeArc?.(p.pos.clone().setY(p.pos.y + 0.6), p.yaw, { range: 2.4, arcDeg: 360, hit: { kind: 'blunt', damage: 1, knock: 9 }, owner: p }); ctx.particles?.burst('ring', p.pos.clone().setY(p.pos.y + 0.2), { color: 0xff4d4d, size: 1.6 }); }),
  instrument('fun_zap_keytar', 'Zap Keytar', 'synth', 0xff6ad5, (kit) => { const g = kit.group(); g.add(kit.roundedBox(0.16, 0.06, 0.62, 0.02, 0x2a2a46)); for (let i = 0; i < 6; i++) { const k = kit.box(0.1, 0.02, 0.06, i % 2 ? 0x15152a : 0xffffff); k.position.set(0.02, 0.06, -0.2 + i * 0.07); g.add(k); } const n = kit.box(0.08, 0.05, 0.18, kit.mat(0xff6ad5, { emissive: 0xff6ad5 })); n.position.set(0, 0.01, 0.36); g.add(n); return g; }, { tier: 1, fireRate: 5, desc: 'Fires bouncing music notes.' },
    (p, ctx, aim) => { ctx.combat?.fire?.('fun_note_bolt', { dir: aim?.dir, owner: p }); }),
  instrument('fun_brass_honker', 'Brass Honker', 'horn', 0xd9a53a, (kit) => { const g = kit.group(); const tube = kit.cyl(0.04, 0.04, 0.4, 0xd9a53a, 8); tube.rotation.x = Math.PI / 2; tube.position.z = -0.2; g.add(tube); const bell = kit.cone(0.16, 0.22, 0xffc61a, 14); bell.rotation.x = -Math.PI / 2; bell.position.z = 0.42; g.add(bell); for (let i = 0; i < 3; i++) { const v = kit.cyl(0.025, 0.025, 0.08, 0xffffff, 6); v.position.set(0, 0.04, -0.1 + i * 0.08); g.add(v); } return g; }, { tier: 1, fireRate: 2.5, desc: 'HONK! Blows enemies and props away.' },
    (p, ctx) => {
      const o = p.pos.clone().setY(p.pos.y + 1); ctx.combat?.meleeArc?.(o, p.yaw, { range: 4, arcDeg: 70, hit: { kind: 'blunt', damage: 0.5, knock: 14 }, owner: p });
      const f = _v.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      for (const e of ctx.world?.entitiesInRadius?.(o, 5, (e) => e.isProp && !e.carriedBy) || []) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; if ((dx * f.x + dz * f.z) / d > 0.5) e.impulse?.(new THREE.Vector3((dx / d) * 9, 4, (dz / d) * 9), p); }
      ctx.particles?.burst('poof', o.add(f.multiplyScalar(1.5)), { count: 8, color: 0xfff1c0 });
    }),
  instrument('fun_plunkulele', 'Plunkulele', 'pluck', 0xff9a2e, (kit) => { const g = kit.group(); const b = kit.blob(0.14, 0xff9a2e, undefined, 1, 0.35, 1.3); g.add(b); const h = kit.sphere(0.05, 0x3a1a0a); h.scale.set(1, 0.3, 1); h.position.set(0, 0.09, 0.02); g.add(h); const neck = kit.box(0.06, 0.03, 0.42, 0x8a5a2e); neck.position.set(0, 0.04, -0.34); g.add(neck); return g; }, { fireRate: 3, chord: true, desc: 'Strums a happy three-note chord.' }),
];

// =====================================================================================================  SHAPE-SHIFT TOKENS
const SHAPE_INFO = { shape_ball: ['Ball Token', 0x1fbfae], shape_bird: ['Bird Token', 0xff8a3d], shape_boulder: ['Boulder Token', 0x9a96a8], shape_balloon: ['Balloon Token', 0xff5a8a], shape_ghost: ['Ghost Token', 0xbfd0ff] };
function tokenIcon(kit, id, c) {
  const g = kit.group();
  if (id === 'shape_ball') { const s = kit.sphere(0.2, c); g.add(s); const b = ring(kit, 0.2, 0.03, 0xffd23f); b.rotation.x = Math.PI / 2; b.position.y = 0.2; g.add(b); }
  else if (id === 'shape_bird') { g.add(kit.blob(0.18, c, undefined, 1, 0.9, 1.1)); const bk = kit.cone(0.05, 0.12, 0xffd23f, 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.24, 0.18); g.add(bk); for (const sx of [-1, 1]) { const w = kit.blob(0.1, 0xe8602a, undefined, 1.4, 0.3, 0.9); w.position.set(sx * 0.2, 0.2, 0); w.rotation.z = sx * 0.5; g.add(w); } }
  else if (id === 'shape_boulder') { const r = kit.mesh(geo('ico', () => new THREE.IcosahedronGeometry(0.22, 0)), kit.texMat('stone', c)); r.position.y = 0.22; g.add(r); }
  else if (id === 'shape_balloon') { g.add(kit.blob(0.2, c, undefined, 1, 1.15, 1)); const s = kit.cyl(0.01, 0.01, 0.2, 0xffffff, 4); s.position.y = -0.18; g.add(s); }
  else { const m = kit.mat(c, { transparent: true, opacity: 0.75 }); g.add(kit.blob(0.18, m, undefined, 1, 1.3, 1)); for (const sx of [-1, 1]) { const e = kit.sphere(0.035, 0x15152a); e.position.set(sx * 0.07, 0.3, 0.15); g.add(e); } }
  return g;
}
class ShapeToken extends Collectible {
  constructor(part, ctx, pid) { super(part, ctx, { spinRate: 2.4, bobAmp: 0.15, radius: 0.6, centerY: 0.7 }); this.pid = pid; this.respawn = bool(part, 'respawn', true); this.downT = 0; }
  onCollect(ctx) {
    const p = ctx.player; try { p?.givePowerup?.(this.pid); } catch (e) { console.error(e); }
    try { ctx.particles?.burst('sparkle', this.pos.clone().setY(this.pos.y + 0.7), { count: 16, color: SHAPE_INFO[this.pid][1] }); } catch (e) {}
  }
  afterCollect(dt) {
    if (!this.respawn) { super.afterCollect(dt); return; }
    this.ct += dt; const n = this.spinNode;
    if (this.ct < 0.3) { n.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); return; }
    n.visible = false;
    if (this.ct > 8) { this.collected = false; n.visible = true; n.scale.setScalar(1); try { this.setCollidersEnabled(true); this.ctx.particles?.burst('poof', this.pos.clone().setY(this.pos.y + 0.7), { count: 6 }); } catch (e) {} }
  }
}
const shapeTokens = SHAPE_IDS.map((pid) => {
  const [label, c] = SHAPE_INFO[pid];
  return {
    id: 'fun_' + pid, category: 'powerups', label, tier: pid === 'shape_ball' ? 0 : 1, tags: ['shapeshift', 'transform', 'form', 'powerup', pid.slice(6)],
    description: `Shape-Shift: become a ${pid.slice(6)} for 20 s (a hit turns you back)`, size: [1, 1.3, 1], scaleMode: 'none',
    props: { respawn: { type: 'bool', label: 'Comes back after 8 s', default: true } },
    buildMesh: (part, kit) => {
      const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.5;
      const coin = kit.cyl(0.36, 0.36, 0.1, kit.mat(c, { emissive: c, emissiveIntensity: 0.3 }), 24); coin.rotation.x = Math.PI / 2; coin.position.set(0, 0.2, -0.05); spin.add(coin);
      const rim = ring(kit, 0.36, 0.04, 0xffd23f); rim.position.set(0, 0.2, 0); spin.add(rim);
      const ic = tokenIcon(kit, pid, c); ic.position.set(0, 0.02, 0.06); ic.scale.setScalar(0.85); spin.add(ic);
      const halo = kit.sparkleRing(0.45, c); halo.position.y = 0.06;
      return kit.group(spin, halo);
    },
    colliders: () => [sensorCyl(0.55, 1.3)],
    create: (part, ctx) => new ShapeToken(part, ctx, pid),
  };
});
class Shimmer extends Mech { step() { const r = this.refs.runes; if (r) r.position.y = Math.sin(this.t * 2) * 0.08; } }
const spiritScreen = {
  id: 'fun_spirit_screen', category: 'obstacles', label: 'Spirit Screen', tier: 1, tags: ['ghostwall', 'ghost', 'wall', 'shapeshift', 'door'],
  description: 'Shimmering wall that only Ghost Form can float through', size: [3, 3, 0.3], scaleMode: 'xyz', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(3, 3, 0.3, 0.06, kit.mat(0xb8a8ff, { transparent: true, opacity: 0.45, emissive: 0x6a5aff, emissiveIntensity: 0.3 })));
    for (const sx of [-1, 1]) g.add(kit.at(kit.box(0.14, 3.1, 0.4, 0x4a2d7a), sx * 1.5, 0, 0));
    const runes = kit.group(); for (let i = 0; i < 4; i++) { const r = kit.mesh(geo('rune', () => new THREE.OctahedronGeometry(0.14, 0)), kit.mat(0xffffff, { emissive: 0xbfd0ff })); r.position.set(-0.9 + i * 0.6, 1.5 + (i % 2) * 0.4, 0.18); runes.add(r); } g.add(runes);
    return refs(g, { runes });
  },
  colliders: () => [box(3, 3, 0.3)],
  create: (part, ctx) => new Shimmer(part, ctx),
};

// =====================================================================================================  PARTY TOYS
// ---- confetti cannon
class ConfettiCannon extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = optCh(part, 'channel'); this.interval = num(part, 'interval', 0); this.cd = 0; this.it = this.interval; this.kick = 0; this.barrel = this.refs.barrel; }
  fire() {
    if (this.cd > 0) return; this.cd = 0.8; this.kick = 1;
    const m = this.world(0, 1.75, 0.9), ctx = this.ctx;
    try { for (let i = 0; i < 3; i++) ctx.particles?.burst('confetti', m, { count: 30, speed: 1.4 + i * 0.4, size: 1.2 }); ctx.particles?.burst('sparkle', m, { count: 12, size: 1.2 }); ctx.particles?.burst('ring', m, { size: 1.2 }); ctx.audio?.play('confetti', { pos: m }); } catch (e) {}
  }
  onSignal(ch, on) { if (on && ch === this.ch) this.fire(); }
  onHit() { this.fire(); return true; }
  onContact(p, c) { if (c?.kind !== 'ground') this.fire(); }
  step(dt) { this.cd -= dt; this.kick = Math.max(0, this.kick - dt * 4); if (this.barrel) this.barrel.position.z = -this.kick * 0.25; if (this.interval > 0 && (this.it -= dt) <= 0) { this.it = this.interval; this.fire(); } }
}
const confettiCannon = {
  id: 'fun_confetti_cannon', category: 'sports', label: 'Confetti Cannon', tier: 0, tags: ['party', 'confetti', 'celebrate', 'signal'],
  description: 'Party cannon: fires a huge confetti blast when its channel turns on, when hit or bumped, or on a timer', size: [1.4, 2.2, 1.6], scaleMode: 'none',
  props: { channel: { type: 'text', label: 'Fire when channel turns on', default: 'A' }, interval: { type: 'number', label: 'Auto fire every (s, 0 = off)', default: 0, min: 0, max: 30, step: 0.5 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(1.3, 0.5, 1.3, 0.1, 0x9b6bff));
    for (const sx of [-1, 1]) { const w = kit.cyl(0.32, 0.32, 0.12, 0xffd23f, 16); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.68, 0.1, 0); g.add(w); }
    const tilt = kit.group(); tilt.position.y = 0.55; tilt.rotation.x = 0.7; g.add(tilt);
    const barrel = kit.group(); tilt.add(barrel);
    const tube = kit.cyl(0.34, 0.42, 1.5, 0xff4d8d, 18); barrel.add(tube);
    for (let i = 0; i < 4; i++) { const s = ring(kit, 0.38 - i * 0.02, 0.04, [0xffd23f, 0x52d06a, 0x39c6ff, 0xffffff][i]); s.rotation.x = Math.PI / 2; s.position.y = 0.25 + i * 0.32; barrel.add(s); }
    const mouth = kit.cyl(0.3, 0.3, 0.02, 0x241638, 16); mouth.position.y = 1.5; barrel.add(mouth);
    return refs(g, { barrel });
  },
  colliders: () => [box(1.3, 1.4, 1.3)],
  create: (part, ctx) => new ConfettiCannon(part, ctx),
};

// ---- bubble machine: pooled bubbles you can bounce on
const BUB_MAX = 14;
class BubbleMachine extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.rate = num(part, 'rate', 1.5); this.size = num(part, 'size', 0.45); this.bouncy = bool(part, 'bouncy', true); this.en = optCh(part, 'enable');
    this.acc = 0; this.bubs = []; this.wand = this.refs.wand;
    const kit = ctx.kit, m = kit.mat(0xd8f4ff, { transparent: true, opacity: 0.38, emissive: 0x8fd8ff, emissiveIntensity: 0.25 });
    const g = geo('bubble', () => new THREE.SphereGeometry(1, 20, 14));
    for (let i = 0; i < BUB_MAX; i++) { const s = new THREE.Mesh(g, m); s.visible = false; s.castShadow = false; this.object3D.add(s); this.bubs.push({ m: s, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.5, life: 0, ph: 0 }); }
  }
  pop(b, ctx) { b.on = false; b.m.visible = false; const w = this.world(b.x, b.y, b.z); try { ctx.particles?.burst('sparkle', w, { count: 5, color: 0xcff6ff, size: 0.6 }); ctx.audio?.play('bubble', { pos: w, pitch: 1.6 - b.r * 0.6 }); } catch (e) {} }
  step(dt, ctx) {
    if (this.wand) this.wand.rotation.z += dt * 3;
    const on = !this.en || !!ctx.signals?.get(this.en);
    if (on) { this.acc += dt * this.rate; while (this.acc >= 1) { this.acc -= 1; const b = this.bubs.find((x) => !x.on); if (b) { b.on = true; b.m.visible = true; b.x = (Math.random() - 0.5) * 0.3; b.y = 1.25; b.z = 0.7; b.r = this.size * (0.6 + Math.random() * 0.8); b.vx = (Math.random() - 0.5) * 0.8; b.vy = 0.5 + Math.random() * 0.5; b.vz = 1.2 + Math.random() * 1.2; b.life = 5 + Math.random() * 4; b.ph = Math.random() * 6; } } }
    const p = ctx.player, pl = p ? this.playerLocal() : null;
    for (const b of this.bubs) {
      if (!b.on) continue;
      b.life -= dt; b.vz *= 1 - dt * 0.5; b.vx *= 1 - dt * 0.4;
      b.x += (b.vx + Math.sin(this.t * 1.7 + b.ph) * 0.3) * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.m.position.set(b.x, b.y, b.z); const wob = 1 + Math.sin(this.t * 6 + b.ph) * 0.05; b.m.scale.set(b.r * wob, b.r / wob, b.r * wob);
      if (b.life <= 0 || b.y > 14) { this.pop(b, ctx); continue; }
      if (pl && !p.dead) {
        const dx = pl.x - b.x, dz = pl.z - b.z, h = Math.hypot(dx, dz);
        if (h < b.r + 0.3) {
          const feet = pl.y - (b.y + b.r * 0.6);
          if (this.bouncy && p.vel.y < 0 && feet > -0.4 && feet < 0.25) { this.pop(b, ctx); p.bounce?.(12 + b.r * 4); }
          else if (pl.y < b.y + b.r && pl.y + 1.6 > b.y - b.r) this.pop(b, ctx);
        }
      }
    }
  }
}
const bubbleMachine = {
  id: 'fun_bubble_machine', category: 'sports', label: 'Bubble Machine', tier: 0, tags: ['party', 'bubbles', 'bounce', 'platform'],
  description: 'Blows floating bubbles. Land on one for a springy bounce: chain them to climb!', size: [1.2, 1.6, 1.2], scaleMode: 'none',
  props: { rate: { type: 'number', label: 'Bubbles per second', default: 1.5, min: 0.2, max: 5, step: 0.1 }, size: { type: 'number', label: 'Bubble size', default: 0.45, min: 0.2, max: 1.4, step: 0.05 }, bouncy: { type: 'bool', label: 'Bounce on bubbles', default: true }, enable: { type: 'text', label: 'Runs only while channel on', default: '' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(1.1, 0.9, 1.1, 0.12, 0x39c6ff)); g.add(kit.at(kit.roundedBox(1.15, 0.12, 1.15, 0.05, 0xffffff), 0, 0.88, 0));
    for (let i = 0; i < 3; i++) { const d = kit.sphere(0.08, [0xff7ab8, 0xffd23f, 0x52d06a][i]); d.position.set(-0.3 + i * 0.3, 0.45, 0.55); g.add(d); }
    const fan = kit.cyl(0.08, 0.08, 0.5, 0xb0b8c4, 8); fan.position.set(0, 0.95, 0.2); fan.rotation.x = 0.3; g.add(fan);
    const wand = kit.group(); wand.position.set(0, 1.25, 0.55); wand.add(ring(kit, 0.26, 0.04, 0xff7ab8)); g.add(wand);
    return refs(g, { wand });
  },
  colliders: () => [box(1.1, 1.0, 1.1)],
  create: (part, ctx) => new BubbleMachine(part, ctx),
};

// ---- fireworks launcher (signal-triggered volleys)
const ROCKETS = 6;
const FW_COLS = [0xff4d6d, 0xffd23f, 0x52d06a, 0x39c6ff, 0xb05cff, 0xff9a2e, 0xffffff];
class Fireworks extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.ch = optCh(part, 'channel'); this.style = str(part, 'style', 'mixed'); this.volley = Math.max(1, num(part, 'volley', 3) | 0); this.interval = num(part, 'interval', 0); this.it = this.interval; this.queue = 0; this.qT = 0; this.cd = 0;
    const kit = ctx.kit, g = geo('rocket', () => new THREE.CylinderGeometry(0.06, 0.09, 0.45, 8).translate(0, 0.22, 0));
    this.rk = []; for (let i = 0; i < ROCKETS; i++) { const m = new THREE.Mesh(g, kit.mat(FW_COLS[i % FW_COLS.length])); m.visible = false; m.castShadow = false; this.object3D.add(m); this.rk.push({ m, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, c: 0, trail: 0 }); }
  }
  launch() { this.queue += this.volley; }
  onSignal(ch, on) { if (on && ch === this.ch) this.launch(); }
  onHit() { if (this.cd <= 0) { this.cd = 1; this.launch(); } return true; }
  onContact() { if (this.cd <= 0) { this.cd = 2; this.launch(); } }
  burst(r, ctx) {
    const w = this.world(r.x, r.y, r.z), c = r.c, st = this.style === 'mixed' ? ['ring', 'willow', 'star', 'crackle'][Math.floor(Math.random() * 4)] : this.style;
    try {
      ctx.audio?.play('firework', { pos: w, pitch: 0.8 + Math.random() * 0.4 });
      ctx.particles?.burst('sparkle', w, { count: 16, color: 0xffffff, speed: 1.2, size: 1.4 });
      if (st === 'ring') { ctx.particles?.burst('sparkle', w, { count: 40, color: c, speed: 3.6, size: 2.6 }); ctx.particles?.burst('ring', w, { color: c, size: 1.4, speed: 0.45 }); }
      else if (st === 'willow') { ctx.particles?.burst('sparkle', w, { count: 30, color: 0xffd23f, speed: 2.6, size: 2.2 }); ctx.particles?.burst('confetti', w, { count: 40, color: c, speed: 1.8, size: 1.3 }); }
      else if (st === 'star') { ctx.particles?.burst('star', w, { count: 10, color: c, speed: 2.2, size: 2 }); ctx.particles?.burst('sparkle', w, { count: 18, color: 0xffffff, speed: 2.5, size: 1.6 }); }
      else { ctx.particles?.burst('sparkle', w, { count: 36, color: c, speed: 3.2, size: 2.4 }); setTimeout(() => { try { ctx.particles?.burst('sparkle', w, { count: 16, color: 0xffffff, speed: 1.5, size: 1 }); ctx.audio?.play('crack', { pos: w, pitch: 2 }); } catch (e) {} }, 300); }
    } catch (e) {}
  }
  step(dt, ctx) {
    this.cd -= dt;
    if (this.interval > 0 && (this.it -= dt) <= 0) { this.it = this.interval; this.launch(); }
    if (this.queue > 0 && (this.qT -= dt) <= 0) {
      const r = this.rk.find((x) => !x.on);
      if (r) { this.queue--; this.qT = 0.28; const i = this.rk.indexOf(r) % 3; r.on = true; r.m.visible = true; r.x = (i - 1) * 0.35; r.y = 1.2; r.z = 0; r.vx = (Math.random() - 0.5) * 3 + (i - 1) * 1.5; r.vz = (Math.random() - 0.5) * 3; r.vy = 15 + Math.random() * 5; r.t = 0; r.c = FW_COLS[Math.floor(Math.random() * FW_COLS.length)]; r.m.material = ctx.kit.mat(r.c); this.sfx('rocket', { pitch: 0.9 + Math.random() * 0.3 }); }
    }
    for (const r of this.rk) {
      if (!r.on) continue;
      r.t += dt; r.vy -= 12 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
      r.m.position.set(r.x, r.y, r.z); r.m.rotation.set(r.vz * 0.05, 0, -r.vx * 0.05);
      if ((r.trail -= dt) <= 0) { r.trail = 0.05; try { ctx.particles?.burst('fire', this.world(r.x, r.y, r.z), { count: 1, size: 0.6, speed: 0.3 }); } catch (e) {} }
      if (r.vy < 3 || r.t > 2.5) { r.on = false; r.m.visible = false; this.burst(r, ctx); }
    }
  }
}
const fireworks = {
  id: 'fun_fireworks', category: 'sports', label: 'Fireworks Launcher', tier: 1, tags: ['party', 'fireworks', 'celebrate', 'signal', 'win'],
  description: 'Launches a volley of fireworks when its channel turns on (wire it to a goal, an arcade score or a melody lock!), when hit, or on a timer', size: [1.4, 1.3, 1.2], scaleMode: 'none',
  props: {
    channel: { type: 'text', label: 'Launch when channel turns on', default: 'A' },
    volley: { type: 'number', label: 'Rockets per volley', default: 3, min: 1, max: 12, step: 1 },
    style: { type: 'select', label: 'Burst style', options: ['mixed', 'ring', 'willow', 'star', 'crackle'], default: 'mixed' },
    interval: { type: 'number', label: 'Auto launch every (s, 0 = off)', default: 0, min: 0, max: 30, step: 0.5 },
  },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(1.4, 0.4, 1.1, 0.08, 0x2a1850)); g.add(kit.at(kit.box(1.42, 0.08, 1.12, 0xffd23f), 0, 0.33, 0));
    for (let i = 0; i < 3; i++) { const t = kit.cyl(0.14, 0.16, 0.9, [0xff4d6d, 0x39c6ff, 0x52d06a][i], 12); t.position.set((i - 1) * 0.4, 0.35, 0); g.add(t); const cap = ring(kit, 0.14, 0.03, 0xffffff); cap.rotation.x = Math.PI / 2; cap.position.set((i - 1) * 0.4, 1.25, 0); g.add(cap); }
    const fuse = kit.cyl(0.02, 0.02, 0.3, 0x8a5a2e, 4); fuse.position.set(0.6, 0.4, 0.4); fuse.rotation.z = -0.5; g.add(fuse);
    return g;
  },
  colliders: () => [box(1.4, 1.2, 1.1)],
  create: (part, ctx) => new Fireworks(part, ctx),
};

// ---- jukebox: step on the plate (or hit it, or send its channel) to change the background music style
const STYLE_IDS = MUSIC_STYLES.map((s) => s.id);
class Jukebox extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.style = str(part, 'style', 'disco', STYLE_IDS); this.ch = optCh(part, 'channel'); this.auto = bool(part, 'autoplay', false);
    this.cd = 0; this.mine = false; this.tubes = this.refs.tubes || []; this.disc = this.refs.disc; this.noteT = 0; this.ci = 0; this.kit = ctx.kit; this.wasOn = false; this.started = false;
  }
  apply(id, announce = true) {
    this.style = id; this.mine = true;
    if(this.ctx.music?.claim)this.releaseMusic=this.ctx.music.claim(id);
    else try { sfx.setMusicStyle?.(id); } catch (e) {}
    if (announce) { const lbl = MUSIC_STYLES.find((s) => s.id === id)?.label || id; try { this.ctx.game?.toast?.(`Now playing: ${lbl}`); this.ctx.particles?.burst('sparkle', this.world(0, 2.4, 0.4), { count: 14 }); } catch (e) {} this.sfx('switch', { pitch: 1.3 }); }
  }
  next() { if (this.cd > 0) return; this.cd = 0.6; const i = STYLE_IDS.indexOf(this.mine ? this.style : (sfx.musicStyle || 'meadow')); this.apply(STYLE_IDS[(i + 1) % STYLE_IDS.length]); }
  onSignal(ch, on) { if (on && ch === this.ch) this.next(); }
  onHit() { this.next(); return true; }
  dispose() {
    if(!this.mine)return;
    if(this.releaseMusic){this.releaseMusic();this.releaseMusic=null;this.mine=false;return;}
    const music=this.ctx.music;
    if(music?.source?.().override===this.style)music.auto?.();
    else if(!music&&sfx.musicStyle===this.style)sfx.setMusicStyle?.('meadow');
  }
  step(dt, ctx) {
    this.cd -= dt;
    if (!this.started) { this.started = true; if (this.auto) this.apply(this.style, false); }
    const on = this.standing({ x: 0, z: 0.95, hx: 0.6, hz: 0.35, top: 0.12 }) || (this._gt > 0 && this._gc === this.handle(1));
    if (on && !this.wasOn) this.next(); this.wasOn = on;
    const playing = this.mine && sfx.musicOn;
    if (this.disc) this.disc.rotation.y += dt * (playing ? 5 : 0.4);
    if ((this.noteT -= dt) <= 0) {
      this.noteT = 0.22; this.ci++;
      for (let i = 0; i < this.tubes.length; i++) this.tubes[i].material = this.kit.mat(FW_COLS[(i + this.ci) % 5], { emissive: FW_COLS[(i + this.ci) % 5], emissiveIntensity: playing ? 0.9 : 0.3 });
      if (playing && this.ci % 3 === 0) { try { ctx.particles?.burst('sparkle', this.world((Math.random() - 0.5), 2.3, 0.3), { count: 2, size: 0.8, color: FW_COLS[this.ci % 5] }); } catch (e) {} }
    }
  }
}
const jukebox = {
  id: 'fun_jukebox', category: 'sports', label: 'Jukebox', tier: 0, tags: ['music', 'party', 'radio', 'song', 'track'],
  description: 'Step on its plate (or hit it, or send its channel) to switch the background music: Meadow, Pixel Parade, Velvet Lounge, Creaky Manor, Glitter Groove', size: [1.6, 2.4, 1.6], scaleMode: 'none',
  props: { style: { type: 'select', label: 'Track', options: STYLE_IDS, default: 'disco' }, autoplay: { type: 'bool', label: 'Play this track at level start', default: false }, channel: { type: 'text', label: 'Next track when channel turns on', default: '' } },
  buildMesh: (part, kit) => {
    const g = kit.group(), wood = kit.mat(0x8a3a2e), gold = kit.mat(0xffc61a);
    g.add(kit.roundedBox(1.5, 1.7, 0.9, 0.12, wood));
    const top = kit.cyl(0.75, 0.75, 0.9, wood, 24, undefined); top.rotation.x = Math.PI / 2; top.position.set(0, 1.7, -0.45); top.scale.set(1, 1, 1); g.add(top);
    const win = kit.roundedBox(1.0, 0.5, 0.05, 0.08, kit.mat(0x241638)); win.position.set(0, 1.1, 0.45); g.add(win);
    const disc = kit.cyl(0.22, 0.22, 0.03, 0x15152a, 20); disc.position.set(0, 1.18, 0.3); g.add(disc);
    const lab = kit.cyl(0.07, 0.07, 0.035, 0xff4d6d, 12); lab.position.y = 0; disc.add(lab);
    const grill = kit.group(); for (let i = 0; i < 5; i++) grill.add(kit.at(kit.box(1.0, 0.04, 0.04, gold), 0, 0.25 + i * 0.13, 0.46)); g.add(grill);
    const tubes = [];
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const t = kit.box(0.08, 0.34, 0.08, kit.mat(FW_COLS[i], { emissive: FW_COLS[i] })); t.position.set(sx * (0.62 - i * 0.04), 0.3 + i * 0.4, 0.42); t.castShadow = false; g.add(t); tubes.push(t); }
    const arch = ring(kit, 0.62, 0.06, gold); arch.position.set(0, 1.1, 0.46); g.add(arch);
    const plate = kit.roundedBox(1.2, 0.1, 0.7, 0.04, kit.mat(0xffd23f, { emissive: 0xffd23f, emissiveIntensity: 0.3 })); plate.position.set(0, 0, 0.95); g.add(plate);
    const ng = noteGlyph(kit, 0xff4d6d, 0.5); ng.position.set(0, 0.11, 0.95); ng.rotation.x = -Math.PI / 2; g.add(ng);
    return refs(g, { tubes, disc });
  },
  colliders: () => [box(1.5, 2.3, 0.9), box(1.2, 0.1, 0.7, [0, 0, 0.95])],
  create: (part, ctx) => new Jukebox(part, ctx),
};

// ---- Bonbon Bash-Box: a swinging candy box on a post; whack it until it bursts with coins and confetti
class BonbonBox extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.maxHp = Math.max(1, num(part, 'hits', 5)); this.hp = this.maxHp; this.coins = Math.max(0, num(part, 'coins', 8) | 0); this.prize = str(part, 'prize', 'heart'); this.ch = optCh(part, 'channel');
    this.swing = 0; this.sv = 0; this.swingZ = 0; this.svz = 0; this.cd = 0; this.burstDone = false; this.pend = this.refs.pend; this.boxN = this.refs.box;
    registerTarget(ctx, this);
  }
  dispose() { unregisterTarget(this.ctx, this); }
  hx() { return 0.55; } hz() { return 0.55; } top() { return this.pos.y + 2.6; } solid() { return !this.burstDone; } accepts() { return true; }
  onHit(hit) {
    if (this.burstDone || this.cd > 0) return false; this.cd = 0.25;
    const d = hit?.dir; const [lx, lz] = d ? [d.x * Math.cos(this.yaw) - d.z * Math.sin(this.yaw), d.x * Math.sin(this.yaw) + d.z * Math.cos(this.yaw)] : [1, 0];
    this.sv += -lx * 3; this.svz += lz * 3;
    this.hp -= hit?.kind === 'explosion' || hit?.kind === 'pound' ? 2 : 1;
    const c = this.world(0, 1.9, 0);
    try { this.ctx.audio?.play('kick', { pos: c, pitch: 0.8 + (this.maxHp - this.hp) * 0.08 }); this.ctx.particles?.burst('confetti', c, { count: 8, size: 0.8 }); } catch (e) {}
    if (this.hp <= 0) this.pop();
    return true;
  }
  pop() {
    this.burstDone = true; const ctx = this.ctx, c = this.world(0, 1.9, 0);
    if (this.boxN) this.boxN.visible = false; this.setColEnabled(1, false);
    try { ctx.particles?.burst('confetti', c, { count: 60, speed: 1.6, size: 1.3 }); ctx.particles?.burst('star', c, { count: 8 }); ctx.audio?.play('confetti', { pos: c }); ctx.audio?.play('cheer', { pos: c, volume: 0.6 }); ctx.camera?.shake?.(0.12, 120); } catch (e) {}
    for (let i = 0; i < this.coins; i++) { const a = (i / this.coins) * Math.PI * 2; try { ctx.spawn?.('coin', { pos: [c.x, c.y, c.z], props: {}, vel: [Math.cos(a) * 3.5, 8 + Math.random() * 3, Math.sin(a) * 3.5] }); } catch (e) {} }
    if (this.prize !== 'none') { try { ctx.spawn?.(this.prize, { pos: [c.x, c.y, c.z], props: { pop: true } }); } catch (e) {} }
    pulse(ctx, this.ch, 300, this);
    try { ctx.objectives?.report?.('break', { tag: 'bonbon', n: 1 }); } catch (e) {}
  }
  onContact(p, c) { if (p?.isDiving || (c?.kind === 'side' && Math.hypot(p.vel.x, p.vel.z) > 7)) this.onHit({ kind: 'dive', dir: new THREE.Vector3(p.vel.x, 0, p.vel.z).normalize() }); }
  step(dt, ctx) {
    this.cd -= dt; tickPulses(this, dt); tickHitScan(ctx, dt);
    this.sv += (-this.swing * 14 - this.sv * 1.2) * dt; this.swing += this.sv * dt;
    this.svz += (-this.swingZ * 14 - this.svz * 1.2) * dt; this.swingZ += this.svz * dt;
    if (this.pend) { this.pend.rotation.z = this.swing * 0.5; this.pend.rotation.x = this.swingZ * 0.5; this.pend.rotation.y = Math.sin(this.t * 0.7) * 0.2; }
    if (this.boxN && !this.burstDone) { const k = 1 - this.hp / this.maxHp; this.boxN.scale.set(1 + k * 0.1, 1 - k * 0.08, 1 + k * 0.1); }
  }
}
const bonbonBox = {
  id: 'fun_bonbon_box', category: 'sports', label: 'Bonbon Bash-Box', tier: 0, tags: ['party', 'candy', 'prize', 'coins', 'hit', 'smash'],
  description: 'A grinning candy box swinging from a post. Whack it (attack, bonk, dive, explosions) until it bursts with coins, a prize and confetti', size: [2.2, 3.2, 1.2], scaleMode: 'none',
  props: { hits: { type: 'number', label: 'Hits to burst', default: 5, min: 1, max: 20, step: 1 }, coins: { type: 'number', label: 'Coins inside', default: 8, min: 0, max: 30, step: 1 }, prize: { type: 'select', label: 'Prize', options: ['none', 'heart', 'gem', 'big_coin', 'key', 'pu_wings', 'pu_starshine'], default: 'heart' }, channel: { type: 'text', label: 'Pulse channel on burst', default: '' } },
  buildMesh: (part, kit) => {
    const g = kit.group(), wood = kit.mat(0x8a5a2e);
    g.add(kit.at(kit.box(0.2, 3.2, 0.2, wood), -1.0, 0, 0)); g.add(kit.at(kit.box(1.3, 0.16, 0.16, wood), -0.4, 3.04, 0)); g.add(kit.at(kit.cyl(0.4, 0.45, 0.12, wood, 12), -1.0, 0, 0));
    const pend = kit.group(); pend.position.set(0, 3.04, 0); g.add(pend);
    pend.add(kit.at(kit.cyl(0.02, 0.02, 0.7, 0xfff1e0, 4), 0, -0.7, 0));
    const bx = kit.group(); bx.position.y = -0.7; pend.add(bx);
    const inner = kit.group(); inner.position.y = -0.9; bx.add(inner);
    inner.add(kit.roundedBox(0.9, 0.9, 0.9, 0.12, 0xff7ab8));
    for (let i = 0; i < 3; i++) inner.add(kit.at(kit.box(0.92, 0.12, 0.92, [0xffd23f, 0x39c6ff, 0x52d06a][i]), 0, 0.15 + i * 0.27, 0));
    const ey = kit.eyes(0.13, 0.2); ey.position.set(0, 0.55, 0.46); inner.add(ey);
    const sm = ring(kit, 0.09, 0.03, 0x8a2040); sm.position.set(0, 0.3, 0.46); inner.add(sm);
    for (const sx of [-1, 1]) { const tas = kit.cone(0.1, 0.3, 0xffd23f, 8); tas.rotation.z = sx * 2.2; tas.position.set(sx * 0.5, 0.55, 0); inner.add(tas); }
    return refs(g, { pend, box: bx });
  },
  colliders: () => [box(0.2, 3.2, 0.2, [-1.0, 0, 0]), box(0.9, 0.9, 0.9, [0, 1.44, 0])],
  create: (part, ctx) => new BonbonBox(part, ctx),
};

// ---- domino run: a line (or arc) of dominoes that topple in a chain
class DominoRun extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.d = this.refs.doms || []; this.pos2 = this.refs.locs || []; this.n = this.d.length;
    this.ang = new Float32Array(this.n); this.w = new Float32Array(this.n); this.state = new Uint8Array(this.n); // 0 up, 1 falling, 2 down, 3 rising
    this.inCh = optCh(part, 'channel'); this.outCh = optCh(part, 'channelOut'); this.reset = num(part, 'resetAfter', 6); this.doneT = -1; this.rise = -1; this.cool = 0;
  }
  topple(i) { if (i < 0 || i >= this.n || this.state[i] !== 0) return; this.state[i] = 1; this.w[i] = 1.5; }
  onSignal(ch, on) { if (on && ch === this.inCh) this.topple(0); }
  onHit(hit) { const l = this.nearest(hit?.pos); if (l >= 0) this.topple(l); return true; }
  nearest(wp) { if (!wp) return 0; const lx = wp.x - this.pos.x, lz = wp.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw), x = lx * c + lz * s, z = -lx * s + lz * c; let b = -1, bd = 1.2; for (let i = 0; i < this.n; i++) { const p = this.pos2[i]; const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = i; } } return b; }
  step(dt, ctx) {
    this.cool -= dt;
    const p = ctx.player;
    if (p && this.cool <= 0 && this.rise < 0) { const l = this.playerLocal(); if (l && l.y > -0.5 && l.y < 1.2) { for (let i = 0; i < this.n; i++) { if (this.state[i]) continue; const q = this.pos2[i]; if (Math.hypot(q[0] - l.x, q[1] - l.z) < 0.55) { this.topple(i); this.cool = 0.3; break; } } } }
    let allDown = this.n > 0;
    for (let i = 0; i < this.n; i++) {
      const st = this.state[i];
      if (st === 1) {
        this.w[i] += 14 * dt; this.ang[i] += this.w[i] * dt;
        const max = i === this.n - 1 ? 1.5 : 1.25;
        if (this.ang[i] > 0.42 && i + 1 < this.n && this.state[i + 1] === 0) { this.topple(i + 1); this.sfx('domino', { pitch: 0.9 + (i % 8) * 0.06, volume: 0.7 }); }
        if (this.ang[i] >= max) { this.ang[i] = max; this.state[i] = 2; if (i === this.n - 1) this.sfx('domino', { pitch: 0.7 }); }
      } else if (st === 3) { this.ang[i] = Math.max(0, this.ang[i] - dt * 6); if (this.ang[i] <= 0) this.state[i] = 0; }
      if (this.state[i] !== 2) allDown = false;
      const d = this.d[i]; if (d) d.rotation.x = this.ang[i];
    }
    if (allDown && this.doneT < 0) {
      this.doneT = 0;
      if (this.outCh) { try { ctx.signals?.set(this.outCh, true); } catch (e) {} }
      const last = this.pos2[this.n - 1]; try { const w = this.world(last[0], 1, last[1]); ctx.particles?.burst('confetti', w, { count: 20 }); ctx.audio?.play('cheer', { pos: w, volume: 0.5 }); } catch (e) {}
    }
    if (this.doneT >= 0) { this.doneT += dt; if (this.reset > 0 && this.doneT > this.reset) { this.doneT = -1; this.rise = 0; } }
    if (this.rise >= 0) { this.rise += dt; const k = Math.floor(this.rise / 0.06); for (let i = this.n - 1; i >= 0; i--) if (this.n - 1 - i <= k && this.state[i] === 2) { this.state[i] = 3; } if (this.state.every((s) => s === 0)) { this.rise = -1; this.cool = 1; } }
  }
}
const DOM_COLS = [0xff4d6d, 0xff9a2e, 0xffd23f, 0x52d06a, 0x39c6ff, 0x9b6bff, 0xff7ab8];
const dominoRun = {
  id: 'fun_domino_run', category: 'sports', label: 'Domino Run', tier: 0, tags: ['domino', 'chain', 'party', 'toy', 'signal'],
  description: 'A row of dominoes. Bump one (or hit it, or send its channel) and watch them all topple. Fires a channel when the last one falls, then stands back up', size: [1, 1.1, 8], scaleMode: 'none',
  props: {
    count: { type: 'number', label: 'Dominoes', default: 14, min: 3, max: 40, step: 1 },
    spacing: { type: 'number', label: 'Spacing', default: 0.55, min: 0.35, max: 0.75, step: 0.05 },
    curve: { type: 'number', label: 'Curve (deg per domino)', default: 0, min: -25, max: 25, step: 1 },
    channel: { type: 'text', label: 'Topple when channel turns on', default: '' },
    channelOut: { type: 'text', label: 'Channel when all fall', default: '' },
    resetAfter: { type: 'number', label: 'Stand back up after (s, 0 = never)', default: 6, min: 0, max: 60, step: 1 },
  },
  buildMesh: (part, kit) => {
    const n = Math.max(3, Math.min(40, num(part, 'count', 14) | 0)), sp = num(part, 'spacing', 0.55), cv = (num(part, 'curve', 0) * Math.PI) / 180;
    const g = kit.group(), doms = [], locs = []; let x = 0, z = -((n - 1) * sp) / 2 * (cv === 0 ? 1 : 0), h = 0;
    const dg = geo('domino', () => new THREE.BoxGeometry(0.5, 1.0, 0.14).translate(0, 0.5, -0.07));
    const pip = geo('pip', () => new THREE.CylinderGeometry(0.045, 0.045, 0.02, 8).rotateX(Math.PI / 2));
    for (let i = 0; i < n; i++) {
      const piv = kit.group(); piv.position.set(x, 0, z + 0.07); piv.rotation.order = 'YXZ'; const yaw = kit.group(); yaw.rotation.y = h; yaw.position.copy(piv.position); piv.position.set(0, 0, 0); yaw.add(piv);
      const m = kit.mesh(dg, kit.mat(DOM_COLS[i % DOM_COLS.length])); piv.add(m);
      const line = kit.box(0.44, 0.03, 0.02, 0xffffff); line.position.set(0, 0.5, 0.005); piv.add(line);
      for (const [px, py] of [[-0.12, 0.25], [0.12, 0.25], [0, 0.75], [-0.12, 0.82], [0.12, 0.68]].slice(0, 2 + (i % 4))) { const d = new THREE.Mesh(pip, kit.mat(0xffffff)); d.position.set(px, py, 0.01); piv.add(d); }
      g.add(yaw); doms.push(piv); locs.push([x, z]);
      x += Math.sin(h) * sp; z += Math.cos(h) * sp; h += cv;
    }
    return refs(g, { doms, locs });
  },
  create: (part, ctx) => new DominoRun(part, ctx),
};
const domino = defineProp({ id: 'fun_domino', label: 'Giant Domino', shape: 'box', radius: 0.35, height: 1.2, mass: 1.2, bounce: 0.2, roll: false, carry: 'overhead', category: 'sports', tags: ['domino', 'toy', 'block'],
  description: 'A big domino brick you can carry, stack and throw',
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.add(kit.roundedBox(0.7, 1.2, 0.25, 0.05, 0x15152a)); spin.add(kit.at(kit.box(0.6, 0.03, 0.27, 0xffffff), 0, 0.6, 0)); for (const [x, y] of [[-0.15, 0.3], [0.15, 0.3], [0, 0.9]]) for (const sz of [-1, 1]) { const p = kit.sphere(0.06, 0xffffff); p.scale.z = 0.4; p.position.set(x, y - 0.06, sz * 0.13); spin.add(p); } return kit.group(spin); } });

// ---- bowling
const pin = defineProp({ id: 'fun_bowling_pin', label: 'Toy Bowling Pin', shape: 'oval', radius: 0.17, height: 0.75, mass: 0.5, bounce: 0.35, roll: true, carry: 'hand', throwSpeed: 12, category: 'sports', tags: ['bowling', 'pin', 'toy'],
  description: 'A wobbly bowling pin', hit: { kind: 'ball', damage: 1 },
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.37; const b = kit.group(); b.position.y = -0.37; spin.add(b); const body = kit.blob(0.17, 0xffffff, undefined, 1, 1.15, 1); b.add(body); const neck = kit.cyl(0.07, 0.1, 0.25, 0xffffff, 12); neck.position.y = 0.34; b.add(neck); const head = kit.sphere(0.1, 0xffffff); head.position.y = 0.55; b.add(head); for (const y of [0.42, 0.48]) { const s = kit.cyl(0.085, 0.085, 0.03, 0xff3a3a, 12); s.position.y = y; b.add(s); } return kit.group(spin); } });
const bball = defineProp({ id: 'fun_bowling_ball', label: 'Bowling Ball', shape: 'ball', radius: 0.3, mass: 4, bounce: 0.15, roll: true, carry: 'hand', throwSpeed: 17, kickable: true, category: 'sports', tags: ['bowling', 'ball', 'toy'],
  description: 'Heavy ball: carry it, throw it down a lane',
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.3; const b = kit.sphere(0.3, kit.mat(0x6b2fd0)); b.position.y = -0.3; spin.add(b); for (const [x, y] of [[-0.07, 0.12], [0.07, 0.12], [0, 0.2]]) { const h = kit.sphere(0.04, 0x15152a); h.position.set(x, y - 0.3 + 0.3, 0.26); h.scale.z = 0.4; spin.add(h); } const sw = ring(kit, 0.3, 0.02, 0xff7ab8); sw.rotation.x = 0.6; spin.add(sw); return kit.group(spin); } });
const PIN_SPOTS = [[0, 0], [-0.3, 0.5], [0.3, 0.5], [-0.6, 1], [0, 1], [0.6, 1], [-0.9, 1.5], [-0.3, 1.5], [0.3, 1.5], [0.9, 1.5]];
class BowlingLane extends Mech {
  constructor(part, ctx) { super(part, ctx); this.pins = []; this.ball = null; this.laneReady = false; this.phase = 'ready'; this.pt = 0; this.ch = optCh(part, 'channel'); this.best = 0; }
  spot(i) { const s = PIN_SPOTS[i]; return this.world(s[0], 0.12, 4.5 + s[1]); }
  spawnAll(ctx) {
    if(this.laneReady)return;
    this.laneReady = true;
    for (let i = 0; i < 10; i++) { const w = this.spot(i); try { const e = ctx.spawn?.('fun_bowling_pin', { pos: [w.x, w.y, w.z], props: {} }); if (e) { e.laneHome = w.clone(); this.pins.push(e); } } catch (e) { console.error(e); } }
    const b = this.world(0, 0.12, -5.6); try { this.ball = ctx.spawn?.('fun_bowling_ball', { pos: [b.x, b.y, b.z], props: {} }); if (this.ball) this.ball.laneHome = b.clone(); } catch (e) {}
  }
  knocked() { let n = 0; for (const p of this.pins) { if (!p || p.alive === false || !p.laneHome) { n++; continue; } if (p.pos.distanceTo(p.laneHome) > 0.3 || p.carriedBy) n++; } return n; }
  resetPins() {
    for (const p of this.pins) { if (!p || p.alive === false || p.carriedBy) continue; p.setPose(p.laneHome); p.body?.vel?.set(0, 0, 0); if (p.spinNode) p.spinNode.rotation.set(0, 0, 0); p.wake?.(); }
    const b = this.ball; if (b && b.alive !== false && !b.carriedBy) { b.setPose(b.laneHome); b.body?.vel?.set(0, 0, 0); }
    this.sfx('switch', { pitch: 0.8 });
  }
  dispose() { for (const e of [...this.pins, this.ball]) { try { if (e && e.alive !== false) this.ctx.despawn?.(e); } catch (err) {} } }
  step(dt, ctx) {
    if (!this.laneReady) { this.spawnAll(ctx); return; }
    const k = this.knocked();
    if (this.phase === 'ready' && k > 0) { this.phase = 'rolling'; this.pt = 0; }
    if (this.phase === 'rolling') {
      this.pt += dt;
      if (this.pt > 2.8) {
        this.phase = 'show'; this.pt = 0; const w = this.world(0, 2.2, 6.5);
        const msg = k >= 10 ? 'STRIKE!' : k === 0 ? 'Gutter ball!' : `${k} pin${k > 1 ? 's' : ''}!`;
        try { ctx.game?.toast?.(msg); } catch (e) {}
        if (k >= 10) { try { ctx.particles?.burst('confetti', w, { count: 50 }); ctx.audio?.play('win', { pos: w }); if (this.ch) ctx.signals?.set(this.ch, true); ctx.objectives?.report?.('bowling', { tag: 'strike', n: 1 }); } catch (e) {} }
        else this.sfx('cheer', { volume: 0.4 + k * 0.04 });
      }
    } else if (this.phase === 'show') { this.pt += dt; if (this.pt > 2.5) { this.resetPins(); this.phase = 'ready'; } }
  }
}
const bowlingLane = {
  id: 'fun_bowling_lane', category: 'sports', label: 'Bowling Lane', tier: 1, tags: ['bowling', 'lane', 'pins', 'party', 'sport'],
  description: 'Lane with 10 pins and a ball. Carry the ball, throw (or kick) it down the lane. A strike fires the channel; pins reset by themselves', size: [2.4, 0.3, 14], scaleMode: 'none',
  props: { channel: { type: 'text', label: 'Channel on strike', default: '' } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    g.add(kit.mesh(kit.geo.rounded(2.0, 0.2, 14, 0.03), kit.texMat('planks', 0xe8c590)));
    for (const sx of [-1, 1]) { g.add(kit.at(kit.box(0.2, 0.12, 14, 0x3a3a4a), sx * 1.1, 0, 0)); g.add(kit.at(kit.roundedBox(0.1, 0.4, 14, 0.03, 0x6b2fd0), sx * 1.25, 0, 0)); }
    for (let i = 0; i < 5; i++) { const a = kit.cone(0.08, 0.2, 0xff4d6d, 3); a.rotation.x = Math.PI / 2; a.position.set(-0.6 + i * 0.3, 0.2, -1.5 + Math.abs(i - 2) * 0.3); g.add(a); }
    g.add(kit.at(kit.box(2.0, 0.02, 0.06, 0xff4d6d), 0, 0.2, -4.8));
    const back = kit.roundedBox(2.8, 1.4, 0.3, 0.06, 0x241638); back.position.set(0, 0, 7.1); g.add(back);
    const sign = kit.box(2.0, 0.3, 0.04, kit.mat(0xffd23f, { emissive: 0xffd23f, emissiveIntensity: 0.5 })); sign.position.set(0, 1.0, 6.94); g.add(sign);
    for (const [x, z] of PIN_SPOTS) { const d = kit.cyl(0.08, 0.08, 0.01, 0xff4d6d, 10); d.position.set(x, 0.2, 4.5 + z); g.add(d); }
    return g;
  },
  colliders: () => [box(2.0, 0.2, 14), box(0.1, 0.4, 14, [-1.25, 0, 0]), box(0.1, 0.4, 14, [1.25, 0, 0]), box(2.8, 1.4, 0.3, [0, 0, 7.1])],
  create: (part, ctx) => new BowlingLane(part, ctx),
};

// ---- giant dice (tumbles while moving, lands on a random face)
const FACE_ROT = { 1: [0, 0], 6: [Math.PI, 0], 2: [-Math.PI / 2, 0], 5: [Math.PI / 2, 0], 3: [0, Math.PI / 2], 4: [0, -Math.PI / 2] };
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
class Dice extends PhysProp {
  constructor(part, ctx, rec) { super(part, ctx, rec); this.rolling = false; this.settleT = 0; this.ch = optCh(part, 'channel'); this.want = num(part, 'target', 6); this.tq = null; }
  update(dt, ctx) {
    super.update(dt, ctx); tickPulses(this, dt);
    const n = this.spinNode; if (!n || this.carriedBy) return;
    const v = this.body.vel, sp = Math.hypot(v.x, v.y, v.z);
    if (sp > 1.2) { this.rolling = true; this.tq = null; this.settleT = 0; n.rotation.x += v.z * dt * 2.2; n.rotation.z -= v.x * dt * 2.2; if (this.body.grounded && Math.random() < dt * 6) { try { ctx.audio?.play('dice', { pos: this.pos, volume: 0.5 }); } catch (e) {} } return; }
    if (this.rolling && this.body.grounded) {
      this.settleT += dt;
      if (this.settleT > 0.15 && !this.tq) {
        const f = 1 + Math.floor(Math.random() * 6); this.face = f; const [rx, rz] = FACE_ROT[f];
        _e.set(rx, Math.round(Math.random() * 3) * (Math.PI / 2) + 0.2, rz, 'YXZ'); this.tq = new THREE.Quaternion().setFromEuler(_e);
      }
      if (this.tq) {
        n.quaternion.slerp(this.tq, Math.min(1, dt * 12));
        if (n.quaternion.angleTo(this.tq) < 0.02) {
          n.quaternion.copy(this.tq); this.rolling = false; this.tq = null;
          try { ctx.audio?.play('dice', { pos: this.pos, pitch: 1.2 }); ctx.game?.toast?.(`Rolled a ${this.face}!`); ctx.particles?.burst(this.face === 6 ? 'star' : 'sparkle', this.pos.clone().setY(this.pos.y + 1.2), { count: this.face * 2 }); } catch (e) {}
          if (this.ch && this.face >= this.want) pulse(ctx, this.ch, 400, this);
          try { ctx.objectives?.report?.('dice', { tag: 'roll' + this.face, n: this.face }); } catch (e) {}
        }
      }
    }
  }
}
const diceRec = { id: 'fun_giant_dice', label: 'Giant Dice', shape: 'box', radius: 0.5, height: 1.0, mass: 1.6, bounce: 0.45, roll: false, carry: 'overhead', throwSpeed: 12, category: 'sports', tags: ['dice', 'die', 'random', 'toy', 'party'],
  description: 'Throw or kick it: it tumbles and lands on a random face. Rolling the target number (or more) pulses its channel',
  buildMesh: (kit) => {
    const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.5;
    const b = kit.roundedBox(1, 1, 1, 0.14, 0xfff8ee); b.position.y = -0.5; spin.add(b);
    const pg = geo('dpip', () => new THREE.CylinderGeometry(0.085, 0.085, 0.03, 12)); const red = kit.mat(0xe8434b), dark = kit.mat(0x15152a);
    const L = { 1: [[0, 0]], 2: [[-0.25, -0.25], [0.25, 0.25]], 3: [[-0.25, -0.25], [0, 0], [0.25, 0.25]], 4: [[-0.25, -0.25], [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25]], 5: [[-0.25, -0.25], [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [0, 0]], 6: [[-0.25, -0.27], [-0.25, 0], [-0.25, 0.27], [0.25, -0.27], [0.25, 0], [0.25, 0.27]] };
    const faces = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0] };
    for (const f in faces) { const [nx, ny, nz] = faces[f]; for (const [a, c] of L[f]) { const p = new THREE.Mesh(pg, f === '1' ? red : dark); if (ny) { p.position.set(a, ny * 0.5, c); } else if (nz) { p.rotation.x = Math.PI / 2; p.position.set(a, c, nz * 0.5); } else { p.rotation.z = Math.PI / 2; p.position.set(nx * 0.5, a, c); } spin.add(p); } }
    return kit.group(spin);
  } };
const dice = defineProp(diceRec);
if (dice) { dice.props = { channel: { type: 'text', label: 'Pulse channel on a high roll', default: '' }, target: { type: 'number', label: 'High roll is at least', default: 6, min: 1, max: 6, step: 1 } }; dice.create = (part, ctx) => new Dice(part, ctx, getProp('fun_giant_dice')); }

// ---- rubber duck (floats, squeaks, springy to land on)
class Duck extends PhysProp {
  constructor(part, ctx, rec) { super(part, ctx, rec); this.sq = 0; this.ph = Math.random() * 6; }
  squeak(p = 1) { if (this.sq > 0) return; this.sq = 0.25; try { this.ctx.audio?.play('squeak', { pos: this.pos, pitch: p }); } catch (e) {} if (this.spinNode) this.spinNode.scale.set(1.15, 0.8, 1.15); }
  onHit(hit, ctx) { this.squeak(0.9 + Math.random() * 0.3); return super.onHit(hit, ctx); }
  onPlayerContact(player, c, ctx) { if (c?.kind === 'stomp' && !this.carriedBy) { this.squeak(1.2); player.bounce?.(13); this.impulse?.(_v.set(0, -1, 0), 'player'); return; } if (c?.kind === 'side' && Math.hypot(player.vel?.x ?? 0, player.vel?.z ?? 0) > 3) this.squeak(); super.onPlayerContact(player, c, ctx); }
  update(dt, ctx) {
    super.update(dt, ctx); this.sq -= dt;
    if (this.spinNode) { const s = this.spinNode.scale; s.x += (1 - s.x) * Math.min(1, dt * 10); s.y += (1 - s.y) * Math.min(1, dt * 10); s.z = s.x; }
    if (this.carriedBy) return;
    let w = null; try { w = ctx.world?.waterAt?.(this.pos, 0.6); } catch (e) {}
    if (w && w.surfaceY > this.pos.y - 0.2) {
      this.ph += dt; const target = w.surfaceY - 0.22 + Math.sin(this.ph * 2) * 0.04, v = this.body.vel;
      v.y += ((target - this.pos.y) * 30 - v.y * 4) * dt; v.x *= 1 - dt * 0.6; v.z *= 1 - dt * 0.6;
      this.yaw += Math.sin(this.ph * 0.5) * dt * 0.3; this.asleep = false;
      if (this.spinNode) this.spinNode.rotation.z = Math.sin(this.ph * 1.7) * 0.08;
    }
  }
}
const duckRec = { id: 'fun_rubber_duck', label: 'Rubber Duck', shape: 'oval', radius: 0.4, height: 0.75, mass: 0.6, bounce: 0.55, roll: false, carry: 'overhead', throwSpeed: 13, category: 'sports', tags: ['duck', 'bath', 'float', 'squeak', 'toy'],
  description: 'Squeaky duck: floats on water, squeaks when bumped and makes a springy step',
  buildMesh: (kit) => {
    const spin = kit.group(); spin.name = 'spin'; const y = kit.mat(0xffd23f);
    const body = kit.blob(0.4, y, undefined, 1.0, 0.7, 1.25); spin.add(body);
    const head = kit.sphere(0.25, y); head.position.set(0, 0.42, 0.22); spin.add(head);
    const bill = kit.blob(0.12, 0xff8a1f, undefined, 1.2, 0.45, 1.1); bill.position.set(0, 0.56, 0.5); spin.add(bill);
    for (const sx of [-1, 1]) { const e = kit.sphere(0.05, 0x15152a); e.position.set(sx * 0.12, 0.66, 0.42); spin.add(e); const wg = kit.blob(0.16, 0xffc61a, undefined, 0.5, 0.6, 1.1); wg.position.set(sx * 0.36, 0.2, -0.05); spin.add(wg); }
    const tail = kit.cone(0.12, 0.25, y, 8); tail.rotation.x = -1.1; tail.position.set(0, 0.35, -0.42); spin.add(tail);
    return kit.group(spin);
  } };
const duck = defineProp(duckRec);
if (duck) duck.create = (part, ctx) => new Duck(part, ctx, getProp('fun_rubber_duck'));

// =====================================================================================================  CRUMBLE BLOCKS
const crumble = [];
for (const fr of Object.keys(BREAK_MATS)) for (const sz of Object.keys(BREAK_SIZES)) crumble.push(breakableDef(fr, sz));

// =====================================================================================================  EXPORT
export default [
  ...ARCADE_DEFS(),
  noteBlock, notePad, floorPiano, sequencer, melodyLock, noteBolt, ...instruments,
  ...crumble,
  ...shapeTokens, spiritScreen,
  confettiCannon, bubbleMachine, fireworks, jukebox, bonbonBox, dominoRun, domino, pin, bball, bowlingLane, dice, duck,
].filter(Boolean);
