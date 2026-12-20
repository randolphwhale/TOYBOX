// W3-11 Audio core: the one AudioContext, the mixer graph, gesture gating and the synth primitives shared by SFX and music.
// Nothing here touches the DOM or Web Audio until a real user gesture happened (pointerdown / keydown / touchstart, or a
// call made inside one: navigator.userActivation.isActive). Without window / AudioContext (node tests) every entry point is a
// silent no-op and ensure() returns null.
//
// Graph:  stems -> musicSum -(echo send)-> musicFilter (lowpass: underwater / pause) -> musicDuck -> musicVol ┐
//         sfx recipes -> sfxBus (sfx volume) ───────────────────────────────────────────────────────────────┼-> glue comp
//         ui recipes  -> uiBus  (ui volume)  ───────────────────────────────────────────────────────────────┘
//         glue comp -> limiter (-3 dB brickwall-ish) -> soft clip -> master (master volume, mute) -> destination
// Mixer prefs persist in localStorage 'toybox.audio.v1' {muted, volume, music, sfx, ui} (try/catch: sandbox may throw).
import {rememberVoice} from './voiceBank.js';
export const S = { ctx: null, master: null, sfxBus: null, uiBus: null, musicSum: null, musicFilter: null, musicDuck: null, musicVol: null, noise: null, gestured: false, failed: false };
const unlockFns = new Set();
export const onUnlock = (fn) => { unlockFns.add(fn); return () => unlockFns.delete(fn); };

// ---------- mixer state (persisted) ----------
export const mixer = {
  muted: false, master: 0.8, music: 0.7, sfx: 0.9, ui: 0.8,
  levels() { return { muted: this.muted, master: this.master, music: this.music, sfx: this.sfx, ui: this.ui }; },
  set(k, v) {
    if (k === 'muted') this.muted = !!v;
    else if (k === 'master' || k === 'music' || k === 'sfx' || k === 'ui') this[k] = clamp01(v);
    else return;
    applyMixer(); savePrefs(); for (const fn of mixSubs) { try { fn(this.levels()); } catch (e) {} }
  },
  onChange(fn) { mixSubs.add(fn); return () => mixSubs.delete(fn); },
};
const mixSubs = new Set();
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(+v) ? +v : 0));
// perceptual curve: slider 0..1 -> gain (squared; 0.7 = about -6 dB)
const curve = (v) => v * v;
const MUSIC_GAIN = 0.38, SFX_GAIN = 0.6, UI_GAIN = 0.5;
export function applyMixer() {
  const c = S.ctx; if (!c) return;
  const t = c.currentTime;
  try {
    S.master.gain.setTargetAtTime(mixer.muted ? 0 : curve(mixer.master) * 1.25, t, 0.03);
    S.musicVol.gain.setTargetAtTime(curve(mixer.music) * MUSIC_GAIN, t, 0.05);
    S.sfxBus.gain.setTargetAtTime(curve(mixer.sfx) * SFX_GAIN * 1.25, t, 0.03);
    S.uiBus.gain.setTargetAtTime(curve(mixer.ui) * UI_GAIN * 1.5, t, 0.03);
  } catch (e) {}
}
const PREFS_KEY = 'toybox.audio.v1';
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ muted: mixer.muted, volume: mixer.master, music: mixer.music, sfx: mixer.sfx, ui: mixer.ui })); } catch (e) {} }
(function loadPrefs() {
  try {
    const o = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null'); if (!o || typeof o !== 'object') return;
    mixer.muted = !!o.muted;
    if (Number.isFinite(+o.volume)) mixer.master = clamp01(o.volume);
    for (const k of ['music', 'sfx', 'ui']) if (o[k] != null && Number.isFinite(+o[k])) mixer[k] = clamp01(o[k]);
  } catch (e) {}
})();

// ---------- gesture gating ----------
const hasWin = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
const AC = hasWin ? window.AudioContext || window.webkitAudioContext : null;
export const audioAvailable = () => !!AC;
function activeGesture() { try { return !!(typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.isActive); } catch (e) { return false; } }
export function markGesture() {
  if (activeGesture()) S.gestured = true;
  return S.gestured;
}
if (hasWin && AC) {
  const onGesture = (e) => {
    if (e && e.isTrusted === false) return;
    S.gestured = true;
    const c = ensure(); if (c && c.state === 'suspended') { try { c.resume(); } catch (err) {} }
    if (c) for (const fn of [...unlockFns]) { try { fn(c); } catch (err) {} }
  };
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'mousedown']) { try { window.addEventListener(ev, onGesture, { capture: true, passive: true }); } catch (e) {} }
  // a hidden tab stops scheduling cleanly; on return resume the context (some browsers suspend it)
  try { document.addEventListener('visibilitychange', () => { const c = S.ctx; if (c && !document.hidden && S.gestured && c.state === 'suspended') { try { c.resume(); } catch (e) {} } }); } catch (e) {}
}

// ensure() -> AudioContext | null. Never creates one before a user gesture.
export function ensure() {
  if (S.ctx) return S.ctx;
  if (!AC || S.failed) return null;
  if (!S.gestured && !markGesture()) return null;
  try {
    const ctx = new AC();
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -18; glue.knee.value = 8; glue.ratio.value = 3; glue.attack.value = 0.004; glue.release.value = 0.2;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
    const clip = ctx.createWaveShaper(); const n = 1024, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; cv[i] = Math.tanh(1.4 * x) / Math.tanh(1.4); } clip.curve = cv;
    const master = ctx.createGain(); master.gain.value = 0;
    glue.connect(lim); lim.connect(clip); clip.connect(master); master.connect(ctx.destination);
    const sfxBus = ctx.createGain(); sfxBus.connect(glue);
    const uiBus = ctx.createGain(); uiBus.connect(glue);
    const musicSum = ctx.createGain();
    const musicFilter = ctx.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 18000; musicFilter.Q.value = 0.7;
    const musicDuck = ctx.createGain(); const musicVol = ctx.createGain();
    musicSum.connect(musicFilter); musicFilter.connect(musicDuck); musicDuck.connect(musicVol); musicVol.connect(glue);
    const echo=echoSend(ctx,musicSum,musicFilter);
    const len = ctx.sampleRate; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
    let seed = 12345; for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
    Object.assign(S, { ctx, master, sfxBus, uiBus, musicSum, musicFilter, musicDuck, musicVol, noise: buf, echo, glue, lim });
    applyMixer();
  } catch (e) { S.ctx = null; S.failed = true; }
  return S.ctx;
}
function echoSend(c,input,out){
  const dly=c.createDelay(1.5);dly.delayTime.value=.36;
  const fb=c.createGain();fb.gain.value=.28;
  const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=2600;
  const wet=c.createGain();wet.gain.value=.18;
  input.connect(dly);dly.connect(filter);filter.connect(fb);fb.connect(dly);
  filter.connect(wet);wet.connect(out);
  return {dly,fb,wet,dispose(){
    input.disconnect(dly);
    dly.disconnect();filter.disconnect();fb.disconnect();wet.disconnect();
  }};
}
// A delay still holds audio after all oscillators have stopped. On an
// immediate stop or interruption, discard the queued samples without
// changing the SFX, UI, mute or mixer connections.
export function flushMusicEcho(){
  if(!S.echo?.dispose)return;
  S.echo.dispose();
  S.echo=echoSend(S.ctx,S.musicSum,S.musicFilter);
}
export const running = () => !!(S.ctx && S.ctx.state === 'running');
export const now = () => (S.ctx ? S.ctx.currentTime : 0);

// ---------- primitives ----------
// tone: oscillator with pitch glide + AD envelope (attack, then exponential decay to silence over dur)
export function tone(out, t, { type = 'square', f = 440, f2 = null, dur = 0.12, vol = 0.3, attack = 0.005, curve: cv = 'exp', detune = 0, vib = 0, vibRate = 6, filter = 0, q = 0.7, hold = 0, release = 0 }) {
  const c = out.context || S.ctx; const o = c.createOscillator(); o.type = type; o.detune.value = detune;
  f = Math.max(20, Math.min(20000, f));
  o.frequency.setValueAtTime(f, t);
  if (f2 != null) { if (cv === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); else o.frequency.linearRampToValueAtTime(Math.max(20, f2), t + dur); }
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  const end = t + Math.max(attack + 0.01, dur) + release;
  if (hold > 0) { g.gain.setValueAtTime(vol, t + attack + hold); }
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  let node = o;
  if (vib) { const l = c.createOscillator(); l.frequency.value = vibRate; const lg = c.createGain(); lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); rememberVoice(out,l,t); l.start(t); l.stop(end + 0.05); }
  if (filter) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = Math.min(18000, filter); fl.Q.value = q; node.connect(fl); node = fl; }
  node.connect(g); g.connect(out); rememberVoice(out,o,t); o.start(t); o.stop(end + 0.05);
}
// Offline exports share the voice definitions without borrowing the live mixer.
const offlineNoise=new WeakMap();
function noiseFor(c) {
  if(c===S.ctx)return S.noise;
  if(!offlineNoise.has(c)){
    const buf=c.createBuffer(1,c.sampleRate,c.sampleRate),data=buf.getChannelData(0);
    let seed=137;
    for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1}
    offlineNoise.set(c,buf);
  }
  return offlineNoise.get(c);
}
export function noise(out, t, { dur = 0.2, vol = 0.3, type = 'lowpass', f = 1200, f2 = null, q = 0.8, attack = 0.003 }) {
  const c = out.context || S.ctx; const src = c.createBufferSource(); src.buffer = noiseFor(c); src.loop = true;
  const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(Math.min(18000, f), t); if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, Math.min(18000, f2)), t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, dur));
  src.connect(fl); fl.connect(g); g.connect(out); rememberVoice(out,src,t); src.start(t, c===S.ctx ? Math.random() * 0.5 : (t*13)%0.5); src.stop(t + dur + 0.05);
}
export const N = (semi) => 440 * Math.pow(2, (semi - 9) / 12); // semitones from C4 (0 = C4)
export function arp(out, t, notes, { step = 0.06, type = 'square', dur = 0.14, vol = 0.18, p = 1, filter = 0 } = {}) { notes.forEach((n, i) => tone(out, t + i * step, { type, f: N(n) * p, dur, vol, filter })); }
