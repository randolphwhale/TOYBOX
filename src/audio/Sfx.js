// Procedural Web Audio SFX + the back-compatible audio facade (Stream D, rebuilt by W3-11 Audio). Public API: see
// src/audio/index.js (the documented entry for new code). Everything here keeps its pre-W3 signature:
// sfx.unlock()  (call from a click/keydown handler; safe to call often; audio never starts before a real user gesture)
// sfx.play(name, {pitch=1, volume=1, pos, bus:'sfx'|'ui'})   names in SFX_NAMES (+ SFX_ALIAS); unknown names fall back to 'ui'
// sfx.setMuted(b), sfx.muted, sfx.setVolume(0..1) (master), sfx.volume, sfx.setMusicVolume(0..1), sfx.musicVolume  (persisted)
// sfx.music(on=true)        adaptive procedural music on / off (sfx.musicOn)
// sfx.setMusicStyle(id) / sfx.musicStyle / MUSIC_STYLES [{id,label,group}]: every track (16 franchise themes, 9 moods, classics).
//   Names are forgiving (resolveTrack): 'boss', 'race', 'Starhopper', 'auto' (the level's own track) ...
// sfx.setListener(vec3)     listener position for distance attenuation of play(..., {pos})
// sfx.engine(on, {pitch})   looping soft engine hum for vehicles (engine(false) stops it)
// sfx.note(freqOrSemi, voice='bell', {volume, dur, pos})  musical note (value < 30 = semitones from C4, else Hz); NOTE_VOICES.
// W3-11: sfx.attachWorld(ctx) -> music system (Beat Clock ctx.beat + ctx.music; see director.js), sfx.sting(kind),
//   sfx.mixer (levels / set / onChange), sfx.setLevel('music'|'sfx'|'ui'|'master', v).
import { S, ensure, tone, noise, unhook, N, mixer, markGesture, onRenew } from './core.js';
import { R, SFX_ALIAS, UI_SOUNDS, HEAVY, PRIORITY } from './sfxLib.js';
import { takeOf, fetchFor } from './recorded.js';
import * as E from './musicEngine.js';
import { play as keep, claim, stats } from './player.js';
import { attachWorld, noteSfx, noteListener, directorActive, activeLevelTrack } from './director.js';

const listener = { x: 0, y: 0, z: 0 };

// ---------- notes (Jam Band instruments; not throttled so chords and sequencers work)
export const NOTE_SOUNDS = {
  bell: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 2.2, vol: v * 0.9 }); tone(o, t, { type: 'sine', f: f * 2.76, dur: d * 0.9, vol: v * 0.25 }); tone(o, t, { type: 'sine', f: f * 5.4, dur: d * 0.35, vol: v * 0.12 }); },
  marimba: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 0.9, vol: v, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 4, dur: d * 0.18, vol: v * 0.35, attack: 0.001 }); },
  synth: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.45, filter: 2400 }); tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.35, detune: 12, filter: 2000 }); },
  flute: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.3, vol: v * 0.8, attack: 0.05, vib: f * 0.012, vibRate: 5.5 }); noise(o, t, { dur: 0.08, vol: v * 0.08, type: 'bandpass', f: f * 2, q: 3 }); },
  bass: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f: f / 2, dur: d * 1.2, vol: v * 1.1 }); tone(o, t, { type: 'square', f: f / 2, dur: d * 0.5, vol: v * 0.15, filter: 500 }); },
  pluck: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d * 0.7, vol: v * 0.5, attack: 0.001, filter: Math.min(6000, f * 6) }); tone(o, t, { type: 'triangle', f: f * 2, dur: d * 0.25, vol: v * 0.2, attack: 0.001 }); },
  horn: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d * 1.1, vol: v * 0.5, attack: 0.04, filter: 1300, vib: f * 0.008, vibRate: 5 }); tone(o, t, { type: 'square', f: f / 2, dur: d, vol: v * 0.15, attack: 0.04, filter: 800 }); },
  drum: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f: f * 0.5, f2: f * 0.18, dur: 0.25, vol: v * 1.3 }); noise(o, t, { dur: 0.09, vol: v * 0.4, type: 'bandpass', f: f * 3, q: 1.2 }); },
  organ: (o, t, f, d, v) => { for (const [m, a] of [[1, 0.5], [2, 0.3], [3, 0.15], [4, 0.1]]) tone(o, t, { type: 'sine', f: f * m, dur: d * 1.2, vol: v * a, attack: 0.02, curve: 'lin' }); },
  chip: (o, t, f, d, v) => { tone(o, t, { type: 'square', f, dur: d * 0.8, vol: v * 0.35, filter: 5000 }); tone(o, t + d * 0.25, { type: 'square', f: f * 2, dur: d * 0.3, vol: v * 0.12, filter: 5000 }); },
};
// The Music Room's instruments that note blocks, floor pianos and sequencers can play too. The older ten sounded 14 dB apart: LEVELS evens them.
export const ROOM_NOTES = ['piano', 'guitar', 'electric_guitar', 'violin', 'trumpet', 'music_box', 'kalimba', 'steel_drum', 'wine_glasses', 'cat', 'robot', 'kazoo', 'rubber_duck', 'jaw_harp'];
const LEVELS = { bell: 0.84, marimba: 1.18, synth: 1.98, flute: 1.06, bass: 1.06, pluck: 3.34, horn: 2.22, drum: 1.07, organ: 1.46, chip: 2.53 };
export const noteSound = (voice) => { const k = LEVELS[voice] ?? 1, fn = NOTE_SOUNDS[voice]; return fn ? (o, t, f, d, v) => fn(o, t, f, d, v * k) : ROOM_NOTES.includes(voice) ? (o, t, f, d, v) => E.playVoice(voice, o, t, f, d, v) : NOTE_SOUNDS.bell; };
export const NOTE_VOICES = [...Object.keys(NOTE_SOUNDS), ...ROOM_NOTES];
export const MUSIC_STYLES = E.TRACK_LIST.map((t) => ({ id: t.id, label: t.label, group: t.group }));
export const SFX_NAMES = Object.keys(R);

// ---------- R3-C rate limiting ----------
// per recipe: min gap (30 ms; 90 ms for big booms), at most 4 starts per 250 ms with falling gain (1, .75, .6, .5);
// global: at most 12 starts per 100 ms (player-critical cues are exempt). Returns the gain factor (0 = drop).
// sfx.play('coin') at default pitch climbs a semitone per quick successive coin (streak feel).
const REPEAT_GAIN = [1, 0.75, 0.6, 0.5];
const recent = new Map(); const globalT = new Float64Array(12).fill(-9); let globalI = 0;
function limit(key, now) {
  let r = recent.get(key); if (!r) { r = [-9, -9, -9, -9]; recent.set(key, r); }
  let newest = -9, n = 0, oldestI = 0;
  for (let i = 0; i < 4; i++) { const t = r[i]; if (t > newest) newest = t; if (now - t < 0.25) n++; if (t < r[oldestI]) oldestI = i; }
  if (now - newest < (HEAVY.has(key) ? 0.09 : 0.03) || n >= 4) return 0;
  if (!PRIORITY.has(key) && now - globalT[globalI] < 0.1) return 0;
  r[oldestI] = now; globalT[globalI] = now; globalI = (globalI + 1) % globalT.length;
  return key === 'coin' ? 1 : REPEAT_GAIN[n];
}
const streak = { t: -9, n: 0 };
onRenew(() => { recent.clear(); globalT.fill(-9); streak.t = -9; streak.n = 0; }); // a fresh sound clock starts at 0: old times would mute everything
const atten = (pos) => { const x = pos.x ?? pos[0] ?? 0, y = pos.y ?? pos[1] ?? 0, z = pos.z ?? pos[2] ?? 0; const d = Math.hypot(x - listener.x, y - listener.y, z - listener.z); return Math.max(0, Math.min(1, 1 - (d - 12) / 40)); };
// The sound thread writes about 10 ms at a time. A note asked for less than that ahead can begin in the past: its soft start is lost and it clicks.
const LEAD = 0.012;
const ready = () => { const c = S.ctx; return c && !mixer.muted && c.state === 'running' ? c : null; };

export const sfx = {
  noteSound, NOTE_VOICES,
  get muted() { return mixer.muted; }, set muted(v) { mixer.set('muted', v); },
  get volume() { return mixer.master; }, set volume(v) { mixer.set('master', v); },
  get musicVolume() { return mixer.music; }, set musicVolume(v) { mixer.set('music', v); },
  get musicOn() { return E.engineState.wantPlay; }, set musicOn(v) { /* read-only: use music(on) */ },
  get musicStyle() { return E.currentTrack(); }, set musicStyle(v) { sfx.setMusicStyle(v); },
  mixer,
  note(f, voice = 'bell', opts = {}) {
    const c = ready(); if (!c) return;
    opts = opts || {};
    const hz = typeof f === 'number' && Number.isFinite(f) ? (f < 30 ? N(f) : f) : 440;
    let vol = opts.volume ?? 1;
    if (opts.pos) { vol *= atten(opts.pos); if (vol < 0.02) return; }
    const dur = Math.max(0.05, opts.dur ?? 0.35), bus = claim(S.sfxBus), t = c.currentTime + LEAD;
    try { if (!NOTE_SOUNDS[voice] && ROOM_NOTES.includes(voice)) { E.playVoice(voice, bus, t, hz, dur, 0.28 * vol); return; } // these are kept by the music engine
      const fn = noteSound(voice); keep(`note ${voice} ${hz.toFixed(2)} ${dur.toFixed(3)}`, bus, t, (o, t, g = 1) => fn(o, t, hz, dur, 0.28 * g), { gain: vol }); } catch (e) {}
  },
  // switch the procedural track (any id / alias / label; 'auto' = the level's own track); keeps playing if music is on
  setMusicStyle(id) {
    const s = String(id ?? '').toLowerCase();
    if ((s === 'auto' || s === 'level') && activeLevelTrack()) return E.setTrack(activeLevelTrack());
    return E.setTrack(E.resolveTrack(id) || 'meadow');
  },
  unlock() { markGesture(); const c = ensure(); if (!c) return; try { if (c.state === 'suspended') c.resume(); } catch (e) {} },
  setListener(p) { if (p) { listener.x = p.x ?? p[0] ?? 0; listener.y = p.y ?? p[1] ?? 0; listener.z = p.z ?? p[2] ?? 0; noteListener(listener); } },
  play(name, opts = {}) {
    opts = opts || {};
    noteSfx(name);
    const c = ready(); if (!c) return;
    // a victory while music plays becomes a fanfare in the track's own key and instrument (no clashing double fanfare)
    if (name === 'win' && E.isPlaying() && !opts.plain && E.sting('victory')) return;
    const key = R[name] ? name : R[SFX_ALIAS[name]] ? SFX_ALIAS[name] : 'ui';
    const now = c.currentTime;
    const gate = limit(key, now); if (gate <= 0) return;
    let vol = (opts.volume ?? 1) * gate;
    if (opts.pos) { vol *= atten(opts.pos); if (vol < 0.02) return; }
    let p = (opts.pitch ?? 1) * (1 + (Math.random() - 0.5) * 0.06);
    if (key === 'coin' && (opts.pitch ?? 1) === 1) { streak.n = now - streak.t < 0.7 ? Math.min(5, streak.n + 1) : 0; streak.t = now; p = Math.pow(2, streak.n / 12) * (1 + (Math.random() - 0.5) * 0.02); }
    const take = takeOf(key), fn = take ? take.make : R[key];
    const bus = opts.bus === 'ui' || (opts.bus !== 'sfx' && UI_SOUNDS.has(key)) ? S.uiBus : S.sfxBus;
    // kept per half tone of pitch; the little difference of each single time is made up for by playing it that much faster or slower
    const half = Math.pow(2, Math.round(Math.log2(p) * 12) / 12);
    const make = (o, t, g = 1, r = 1) => { if (g === 1 && r === 1) { fn(o, t, half); return; } const v = c.createGain(); v.gain.value = g; v.connect(o); fn(v, t, half * r); setTimeout(() => v.disconnect(), 3500); };
    try { keep(`fx ${key}${take ? '#' + take.id : ''} ${half.toFixed(3)}`, claim(bus), now + LEAD, make, { gain: vol, rate: p / half, takes: take ? 1 : 3 }); } catch (e) {}
  },
  fetchFor, // recordings behind an effect, asked for ahead of time
  setMuted(b) { mixer.set('muted', !!b); },
  setVolume(v) { mixer.set('master', v); },
  setMusicVolume(v) { mixer.set('music', v); },
  setLevel(k, v) { mixer.set(k === 'volume' ? 'master' : k, v); },
  music(on = true) { if (on) E.play(); else E.stop(); },
  sting(kind, o) { return E.sting(kind, o); },
  attachWorld(ctx) { return attachWorld(ctx); },
  get musicAttached() { return directorActive(); },
  engine(on, { pitch = 1, hold = 0 } = {}) { // hold: seconds after which it fades unless asked again (so a pause silences it)
    const c = S.ctx; if (!c) return;
    if (!on) { if (S.eng) { try { S.eng.g.gain.setTargetAtTime(0, c.currentTime, 0.05); const e = S.eng; setTimeout(() => { try { e.o.stop(); e.g.disconnect(); } catch (x) {} }, 300); } catch (e) {} S.eng = null; } return; }
    if (!S.eng) { const o = c.createOscillator(); o.type = 'sawtooth'; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const g = c.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(S.sfxBus); unhook([o], [f, g]); o.start(); S.eng = { o, g }; g.gain.setTargetAtTime(mixer.muted ? 0 : 0.06, c.currentTime, 0.05); }
    if (hold) { const g = S.eng.g.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(mixer.muted ? 0 : 0.06, t, 0.1); g.setTargetAtTime(0, t + hold, 0.05); }
    S.eng.o.frequency.setTargetAtTime(60 * Math.max(0.3, Math.min(4, +pitch || 1)), c.currentTime, 0.05);
  },
};
// QA handle (dev/qa harnesses read engine state through it; harmless in play)
try { globalThis.__tbAudio = { sfx, S, engine: E, mixer, player: stats }; } catch (e) {}
