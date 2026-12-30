// W3-11 Audio core: the one AudioContext, the mixer graph, gesture gating and the synth primitives shared by SFX and music.
// Nothing here touches the DOM or Web Audio until a real user gesture happened (pointerdown / keydown / touchstart, or a
// call made inside one: navigator.userActivation.isActive). Without window / AudioContext (node tests) every entry point is a
// silent no-op and ensure() returns null.
//
// Graph:  stems -> musicSum -> musicFilter (lowpass: underwater / pause) -> musicDuck -> musicVol ┐
//         (each built-in theme has its own echo, in time with it: musicEngine.js air)
//         sfx recipes -> sfxBus (sfx volume) ───────────────────────────────────────────────────────────────┼-> glue comp
//         ui recipes  -> uiBus  (ui volume)  ───────────────────────────────────────────────────────────────┘
//         editor previews -> previewVol (never below its default when the game's music is turned down) -> glue comp
//         glue comp -> limiter (-3 dB brickwall-ish) -> soft clip -> master (master volume, mute) -> gate -> destination
// Long sessions: the sound device can go stale behind a page's back (computer sleep, a lost headset, a starved buffer), and a
// quiet hidden tab gets one timer tick a second. So a hidden tab fades out and suspends, and a heartbeat compares the sound
// clock with the wall clock; when they part, renew() throws the whole context away and builds a fresh one. Anything that keeps
// nodes or context times across frames must listen with onRenew().
// Mixer prefs persist in localStorage 'toybox.audio.v1' {muted, volume, music, sfx, ui} (try/catch: sandbox may throw).
export const S = { ctx: null, master: null, sfxBus: null, uiBus: null, musicSum: null, musicFilter: null, musicDuck: null, musicVol: null, previewVol: null, gate: null, noise: null, renewals: 0, renewedFor: null, latency: 0, gestured: false, failed: false };
const unlockFns = new Set();
const renewFns = new Set();
// fn(newContext): the context was replaced and its clock starts at 0 again
export const onRenew = (fn) => { renewFns.add(fn); return () => renewFns.delete(fn); };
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
const PREVIEW_MIN = 0.7; // Music Room and other editor previews: at least the default music level, whatever the game's slider says
const MUSIC_GAIN = 0.38, SFX_GAIN = 0.6, UI_GAIN = 0.5;
export function applyMixer() {
  const c = S.ctx; if (!c) return;
  const t = c.currentTime;
  try {
    S.master.gain.setTargetAtTime(mixer.muted ? 0 : curve(mixer.master) * 1.25, t, 0.03);
    S.musicVol.gain.setTargetAtTime(curve(mixer.music) * MUSIC_GAIN, t, 0.05);
    S.previewVol.gain.setTargetAtTime(curve(Math.max(PREVIEW_MIN, mixer.music)) * MUSIC_GAIN, t, 0.05);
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
    const c = ensure(); if (c && c.state !== 'running') wake();
    if (c) for (const fn of [...unlockFns]) { try { fn(c); } catch (err) {} }
  };
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'mousedown']) { try { window.addEventListener(ev, onGesture, { capture: true, passive: true }); } catch (e) {} }
  try { document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : back())); } catch (e) {}
}

// ensure() -> AudioContext | null. Never creates one before a user gesture.
export function ensure() {
  if (S.ctx) return S.ctx;
  if (!AC || S.failed) return null;
  if (!S.gestured && !markGesture()) return null;
  try {
    const ctx = S.latency ? new AC({ latencyHint: S.latency }) : new AC();
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -18; glue.knee.value = 8; glue.ratio.value = 3; glue.attack.value = 0.004; glue.release.value = 0.2;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
    const clip = ctx.createWaveShaper(); const n = 1024, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; cv[i] = Math.tanh(1.4 * x) / Math.tanh(1.4); } clip.curve = cv;
    const master = ctx.createGain(); master.gain.value = 0;
    glue.connect(lim); lim.connect(clip); clip.connect(master); const gate = ctx.createGain(); gate.gain.value = 0; gate.gain.setTargetAtTime(isHidden() ? 0 : 1, 0, 0.04); master.connect(gate); gate.connect(ctx.destination);
    const sfxBus = ctx.createGain(); sfxBus.connect(glue);
    const uiBus = ctx.createGain(); uiBus.connect(glue);
    const musicSum = ctx.createGain();
    const musicFilter = ctx.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 18000; musicFilter.Q.value = 0.7;
    const musicDuck = ctx.createGain(); const musicVol = ctx.createGain();
    musicSum.connect(musicFilter); musicFilter.connect(musicDuck); musicDuck.connect(musicVol); musicVol.connect(glue);
    const previewVol = ctx.createGain(); previewVol.connect(glue);
    // A bus nothing plays into is put to sleep by the browser, and a volume changed meanwhile would only start to move at the
    // next note, which would sound at the old volume. A silent source keeps the music's own faders awake.
    const awake = ctx.createConstantSource(); awake.offset.value = 0; awake.connect(musicSum); awake.connect(previewVol); awake.start();
    const len = ctx.sampleRate; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
    let seed = 12345; for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
    Object.assign(S, { ctx, master, sfxBus, uiBus, musicSum, musicFilter, musicDuck, musicVol, previewVol, gate, noise: buf, glue, lim });
    applyMixer(); startHeartbeat();
  } catch (e) { S.ctx = null; S.failed = true; }
  return S.ctx;
}
export const running = () => !!(S.ctx && S.ctx.state === 'running');
export const now = () => (S.ctx ? S.ctx.currentTime : 0);

// ---------- long sessions ----------
const isHidden = () => typeof document !== 'undefined' && !!document.hidden;
const AWAY_RENEW_MS = 60000, BEHIND_S = 3, RENEW_GAP_MS = 30000;
let hiddenAt = 0, sleepT = null, heart = null, mark = null, behind = 0, lastRenew = -Infinity, renewWait = RENEW_GAP_MS, under = null;
function gateTo(v, tc) { try { const p = S.gate.gain, t = S.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); } catch (e) {} }
function wake() {
  const c = S.ctx; if (!c || isHidden()) return;
  try { if (c.state !== 'running') c.resume()?.catch?.(() => {}); } catch (e) {}
  gateTo(1, 0.04);
}
// hidden: the game is frozen too (no frames), so fade out and stop the sound clock instead of stuttering on throttled timers
function sleep() {
  hiddenAt = Date.now(); mark = null; if (!S.ctx) return;
  gateTo(0, 0.02); clearTimeout(sleepT);
  sleepT = setTimeout(() => { if (isHidden()) { try { S.ctx?.suspend()?.catch?.(() => {}); } catch (e) {} } }, 120);
}
function back() {
  clearTimeout(sleepT); mark = null; behind = 0; if (!S.ctx || !S.gestured) return;
  if (hiddenAt && Date.now() - hiddenAt > AWAY_RENEW_MS) renew('away'); else wake();
}
// Replace the context and everything in it. Returns false when a fresh one cannot be made (the old one then stays).
export function renew(why = 'asked') {
  const old = S.ctx; if (!old) return false;
  const keep = { ...S };
  S.ctx = null; S.eng = null; S.failed = false;
  if (!ensure()) { Object.assign(S, keep); return false; }
  S.renewals = keep.renewals + 1; S.renewedFor = why; lastRenew = Date.now(); mark = null; behind = 0; under = null;
  try { keep.gate.gain.value = 0; } catch (e) {}
  try { old.close()?.catch?.(() => {}); } catch (e) {}
  wake();
  for (const fn of [...renewFns]) { try { fn(S.ctx); } catch (e) { console.error('[audio renew]', e); } }
  return true;
}
function startHeartbeat() { if (heart == null && typeof setInterval === 'function') { heart = setInterval(heartbeat, 1000); heart?.unref?.(); } }
export function heartbeat() {
  const c = S.ctx; if (!c || isHidden()) { mark = null; return; }
  if (c.state !== 'running') { mark = null; if (S.gestured) wake(); return; } // the system paused us (a call, another app): ask again
  const at = { c, wall: Date.now(), sound: c.currentTime }, m = mark; mark = at;
  if (!m || m.c !== c) return;
  const wall = (at.wall - m.wall) / 1000, lost = wall - (at.sound - m.sound);
  behind = lost > wall * 0.5 && lost > 0.3 ? behind + lost : 0;
  if (at.wall - lastRenew > renewWait * 4) renewWait = RENEW_GAP_MS; // healthy for a while: react quickly again
  const may = at.wall - lastRenew > renewWait;
  if (behind > BEHIND_S && may) { renewWait = Math.min(600000, renewWait * 2); renew('stalled'); return; }
  // the browser counts the moments it had no sound ready: more than 3 % of ten seconds crackles, so ask for a bigger buffer
  let gone; try { gone = c.playbackStats?.underrunDuration; } catch (e) {}
  if (!Number.isFinite(gone)) return;
  if (!under || under.c !== c) { under = { c, t: at.sound, gone }; return; }
  if (at.sound - under.t < 10) return;
  const bad = (gone - under.gone) / (at.sound - under.t); under = { c, t: at.sound, gone };
  if (bad > 0.03 && may && S.latency < 0.12) { S.latency = S.latency ? 0.12 : 0.06; renewWait = Math.min(600000, renewWait * 2); renew('crackle'); }
}
// Set a level that eases to v. Repeating the same target adds nothing: a level asked for 20 times a second must not queue 20 changes.
const eased = new WeakMap();
export function ease(param, v, t, tc) { if (eased.get(param) === v) return; eased.set(param, v); param.setTargetAtTime(v, t, tc); }

// ---------- primitives ----------
// Takes a note apart when its last source has ended. EVERY source that is ever started must go through here, and
// `onended` must stay set: Firefox lets go of a source soon after its end only while it has its handler. Without one, or with it cleared,
// finished notes pile up in the sound thread and cost a little each, until minutes later it can't keep up and crackles.
export function unhook(sources, nodes = []) {
  let left = sources.length;
  const done = () => { if (--left > 0) return; for (const n of sources) n.disconnect(); for (const n of nodes) n.disconnect(); };
  for (const s of sources) s.onended = done;
}
// tone: oscillator with pitch glide (over `glide` seconds, else the whole note) + AD envelope (attack, then exponential decay to silence over dur)
export function tone(out, t, { type = 'square', f = 440, f2 = null, dur = 0.12, vol = 0.3, attack = 0.005, curve: cv = 'exp', glide = dur, detune = 0, vib = 0, vibRate = 6, filter = 0, q = 0.7, hold = 0, release = 0 }) {
  const c = out.context || S.ctx; const o = c.createOscillator(); o.type = type; o.detune.value = detune;
  f = Math.max(20, Math.min(20000, f));
  o.frequency.setValueAtTime(f, t);
  if (f2 != null) { if (cv === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + Math.min(glide, dur)); else o.frequency.linearRampToValueAtTime(Math.max(20, f2), t + Math.min(glide, dur)); }
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  const end = t + Math.max(attack + 0.01, dur) + release;
  hold = Math.min(hold, end - t - attack - 0.02); // a held level must end before the note does, or the note stops with a click
  if (hold > 0) { g.gain.setValueAtTime(vol, t + attack + hold); }
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  let node = o; const sources = [o], nodes = [g];
  if (vib) { const l = c.createOscillator(); l.frequency.value = vibRate; const lg = c.createGain(); sources.push(l); nodes.push(lg); lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end + 0.05); }
  if (filter) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = Math.min(18000, filter); fl.Q.value = q; node.connect(fl); nodes.push(fl); node = fl; }
  node.connect(g); g.connect(out); unhook(sources, nodes); o.start(t); o.stop(end + 0.05);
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
  src.connect(fl); fl.connect(g); g.connect(out); unhook([src], [fl, g]); src.start(t, c===S.ctx ? Math.random() * 0.5 : (t*13)%0.5); src.stop(t + dur + 0.05);
}
export const N = (semi) => 440 * Math.pow(2, (semi - 9) / 12); // semitones from C4 (0 = C4)
export function arp(out, t, notes, { step = 0.06, type = 'square', dur = 0.14, vol = 0.18, p = 1, filter = 0 } = {}) { notes.forEach((n, i) => tone(out, t + i * step, { type, f: N(n) * p, dur, vol, filter })); }
